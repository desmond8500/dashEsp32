#include "modbus_gw.h"

#ifndef DASH_RS485

namespace gw {
void begin(StateCallback) {}
void setNodes(const std::vector<uint8_t> &, uint32_t) {}
void loop() {}
bool command(uint8_t, JsonObjectConst) { return false; }
bool enabled() { return false; }
void forEachNode(NodeVisitor) {}
}  // namespace gw

#else

#include <ModbusRTU.h>

namespace gw {

// Plages lues à chaque cycle (offsets de la carte de registres commune).
static const uint16_t REG_INFO = 0, N_INFO = 3;
static const uint16_t REG_COILS = 10, N_COILS = 8;
static const uint16_t REG_ISTS = 30, N_ISTS = 8;
static const uint16_t REG_IREGS = 100, N_IREGS = 8;
static const uint8_t MAX_FAILS = 3;
static const size_t MAX_QUEUE = 16;

enum Step : uint8_t { S_INFO, S_COILS, S_ISTS, S_IREGS, S_DONE };

struct Node {
  uint8_t addr;
  uint8_t fails = 0;
  bool online = false;
  uint16_t info[N_INFO] = {0};
  bool coils[N_COILS] = {false};
  bool ists[N_ISTS] = {false};
  uint16_t iregs[N_IREGS] = {0};
};

struct Cmd {
  uint8_t addr;
  bool isCoil;
  uint16_t reg;
  uint16_t value;
};

static ModbusRTU mb;
static StateCallback onState;
static std::vector<Node> nodes;
static std::vector<Cmd> queue;
static uint32_t pollMs = 500;
static uint32_t lastCycle = 0;
static size_t cur = 0;
static Step step = S_DONE;
static volatile bool inFlight = false;
static volatile Modbus::ResultCode lastResult = Modbus::EX_SUCCESS;
enum Pending : uint8_t { P_NONE, P_POLL, P_CMD };
static Pending pending = P_NONE;

static bool onDone(Modbus::ResultCode ev, uint16_t, void *) {
  lastResult = ev;
  inFlight = false;
  return true;
}

static void publish(Node &n) {
  if (!onState) return;
  JsonDocument doc;
  doc["addr"] = n.addr;
  doc["online"] = n.online;
  if (n.online) {
    doc["type"] = n.info[0];
    doc["fw"] = n.info[1];
    doc["status"] = n.info[2];
    JsonArray c = doc["coils"].to<JsonArray>();
    for (auto v : n.coils) c.add(v);
    JsonArray d = doc["inputs"].to<JsonArray>();
    for (auto v : n.ists) d.add(v);
    JsonArray r = doc["iregs"].to<JsonArray>();
    for (auto v : n.iregs) r.add(v);
  }
  onState(n.addr, doc);
}

static void issue(Node &n, Step s) {
  inFlight = true;
  pending = P_POLL;
  bool ok = false;
  switch (s) {
    case S_INFO:  ok = mb.readIreg(n.addr, REG_INFO, n.info, N_INFO, onDone); break;
    case S_COILS: ok = mb.readCoil(n.addr, REG_COILS, n.coils, N_COILS, onDone); break;
    case S_ISTS:  ok = mb.readIsts(n.addr, REG_ISTS, n.ists, N_ISTS, onDone); break;
    case S_IREGS: ok = mb.readIreg(n.addr, REG_IREGS, n.iregs, N_IREGS, onDone); break;
    default: break;
  }
  if (!ok) {
    inFlight = false;
    lastResult = Modbus::EX_GENERAL_FAILURE;
  }
}

// Traite la fin d'une lecture de cycle et passe à l'étape suivante.
static void advance() {
  if (cur >= nodes.size()) { step = S_DONE; return; }
  Node &n = nodes[cur];
  if (lastResult == Modbus::EX_SUCCESS) {
    n.fails = 0;
    step = Step(step + 1);
    if (step == S_DONE) {
      n.online = true;
      publish(n);
    }
  } else {
    if (n.fails < 255) n.fails++;
    if (n.fails == MAX_FAILS) {  // passage hors ligne, signalé une fois
      n.online = false;
      publish(n);
    }
    step = S_DONE;  // on abandonne ce nœud pour ce cycle
  }
  if (step == S_DONE) {
    cur++;
    if (cur < nodes.size()) step = S_INFO;
  }
}

void begin(StateCallback cb) {
  onState = cb;
  Serial1.begin(DASH_RS485_BAUD, SERIAL_8N1, DASH_RS485_RX, DASH_RS485_TX);
  mb.begin(&Serial1, DASH_RS485_DE);
  mb.master();
}

void setNodes(const std::vector<uint8_t> &addrs, uint32_t period) {
  nodes.clear();
  for (auto a : addrs)
    if (a >= 1 && a <= 247) { Node n; n.addr = a; nodes.push_back(n); }
  pollMs = period;
  cur = 0;
  step = S_DONE;
  if (pending == P_POLL) pending = P_NONE;  // le résultat en cours est ignoré
}

bool command(uint8_t addr, JsonObjectConst cmd) {
  if (queue.size() >= MAX_QUEUE) return false;
  Cmd c{addr, false, 0, 0};
  if (cmd["coil"].is<uint16_t>()) {
    c.isCoil = true;
    c.reg = cmd["coil"];
    c.value = cmd["value"].as<bool>() ? 1 : 0;
  } else if (cmd["reg"].is<uint16_t>()) {
    c.reg = cmd["reg"];
    c.value = cmd["value"].as<uint16_t>();
  } else {
    return false;
  }
  queue.push_back(c);
  return true;
}

bool enabled() { return true; }

void forEachNode(NodeVisitor v) {
  for (auto &n : nodes) v(n.addr, n.online, n.coils, N_COILS);
}

void loop() {
  mb.task();
  if (inFlight || mb.slave()) return;

  // Fin de la transaction précédente
  if (pending == P_POLL) advance();
  else if (pending == P_CMD) lastCycle = 0;  // relit vite l'état après une commande
  pending = P_NONE;

  // Les commandes passent avant l'interrogation
  if (!queue.empty()) {
    Cmd c = queue.front();
    queue.erase(queue.begin());
    inFlight = true;
    pending = P_CMD;
    bool ok = c.isCoil ? mb.writeCoil(c.addr, c.reg, c.value != 0, onDone)
                       : mb.writeHreg(c.addr, c.reg, c.value, onDone);
    if (!ok) inFlight = false;
    return;
  }

  if (step == S_DONE) {
    if (nodes.empty() || millis() - lastCycle < pollMs) return;
    lastCycle = millis();
    cur = 0;
    step = S_INFO;
  }
  if (cur < nodes.size()) issue(nodes[cur], step);
}

}  // namespace gw

#endif
