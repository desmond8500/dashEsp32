// DashEsp32 - firmware de base des modules domotiques.
// Fonctions : portail Wi-Fi, MQTT (topics dash/{site}/{device}/...), sorties et
// entrées locales, mise à jour OTA par HTTP, passerelle Modbus RTU (ESP32),
// découverte MQTT Home Assistant (homeassistant/...).
// Protocole : docs/architecture.md, sections 4 et 5.
#include <Arduino.h>
#include <ArduinoJson.h>
#include <PubSubClient.h>
#include <WiFiManager.h>

#if defined(ESP8266)
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <ESP8266httpUpdate.h>
#include <ESP8266mDNS.h>
using WebServerT = ESP8266WebServer;
#define HTTP_UPDATER ESPhttpUpdate
#else
#include <HTTPUpdate.h>
#include <WebServer.h>
#include <WiFi.h>
#include <ESPmDNS.h>
using WebServerT = WebServer;
#define HTTP_UPDATER httpUpdate
#endif

#include "config.h"
#include "console.h"
#include "display.h"
#include "modbus_gw.h"

#ifndef DASH_RESET_PIN
#define DASH_RESET_PIN 0
#endif
static const uint32_t RESET_HOLD_MS = 5000;
static const uint32_t DEBOUNCE_MS = 50;

// ---------- redémarrages et mode sans écran ----------
// Si la carte plante deux fois de suite, l'écran n'est pas démarré au boot
// suivant (un pilote d'écran qui plante ferait redémarrer la carte en boucle).
#if defined(ESP8266)
static String resetReason() { return ESP.getResetReason(); }
static bool lastBootCrashed() {
  uint32_t r = ESP.getResetInfoPtr()->reason;
  return r == REASON_EXCEPTION_RST || r == REASON_WDT_RST || r == REASON_SOFT_WDT_RST;
}
static uint32_t crashCount = 0;
#else
#include <esp_system.h>
static String resetReason() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "alimentation";
    case ESP_RST_EXT: return "bouton reset";
    case ESP_RST_SW: return "logiciel";
    case ESP_RST_PANIC: return "plantage";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT: return "watchdog";
    case ESP_RST_BROWNOUT: return "tension trop basse";
    case ESP_RST_DEEPSLEEP: return "veille";
    default: return "inconnu";
  }
}
static bool lastBootCrashed() {
  esp_reset_reason_t r = esp_reset_reason();
  return r == ESP_RST_PANIC || r == ESP_RST_INT_WDT || r == ESP_RST_TASK_WDT ||
         r == ESP_RST_WDT || r == ESP_RST_BROWNOUT;
}
RTC_NOINIT_ATTR static uint32_t crashCount;  // conservé à travers les redémarrages à chaud
#endif
static const uint32_t SAFE_MODE_CRASHES = 2;
static const uint32_t STABLE_MS = 30000;
static bool safeMode = false;

static Config cfg;
static String deviceId;  // dash-xxxxxx (fin de l'adresse MAC)
static String base;      // dash/{site}/{deviceId}
static WiFiClient netClient;
static PubSubClient mqtt(netClient);
static WebServerT http(80);
static bool saveRequested = false;
static uint32_t lastMqttTry = 0;
static uint32_t lastState = 0;
static bool stateDirty = true;

struct InputState {
  bool stable = false;
  bool raw = false;
  uint32_t changedAt = 0;
};
static std::vector<InputState> inputs;
static std::vector<bool> outputs;

// ---------- utilitaires ----------

static String topic(const char *leaf) { return base + "/" + leaf; }

static bool publishJson(const String &t, JsonDocument &doc, bool retain = false) {
  String out;
  serializeJson(doc, out);
  return mqtt.publish(t.c_str(), out.c_str(), retain);
}

static void writeOutput(size_t i, bool on) {
  if (i >= cfg.outputs.size()) return;
  outputs[i] = on;
  digitalWrite(cfg.outputs[i], (on != cfg.outputsActiveLow) ? HIGH : LOW);
  stateDirty = true;
}

static void setupPins() {
  outputs.assign(cfg.outputs.size(), false);
  for (size_t i = 0; i < cfg.outputs.size(); i++) {
    pinMode(cfg.outputs[i], OUTPUT);
    writeOutput(i, false);
  }
  inputs.assign(cfg.inputs.size(), InputState());
  for (size_t i = 0; i < cfg.inputs.size(); i++) {
    pinMode(cfg.inputs[i], INPUT_PULLUP);
    bool v = digitalRead(cfg.inputs[i]) == LOW;  // actif = contact fermé
    inputs[i].stable = inputs[i].raw = v;
  }
}

static void fillInfo(JsonDocument &doc) {
  doc["id"] = deviceId;
  doc["name"] = cfg.name.length() ? cfg.name : deviceId;
  doc["board"] = DASH_BOARD;
  doc["fw"] = DASH_FW_VERSION;
  doc["ip"] = WiFi.localIP().toString();
  doc["mac"] = WiFi.macAddress();
  doc["rssi"] = WiFi.RSSI();
  doc["link"] = "wifi";
  doc["rs485"] = gw::enabled();
  doc["display"] = ui::enabled();
  doc["reset"] = resetReason();
  doc["safeMode"] = safeMode;
  doc["ha"] = cfg.haDiscovery;
  doc["outputs"] = cfg.outputs.size();
  doc["inputs"] = cfg.inputs.size();
  JsonArray op = doc["outPins"].to<JsonArray>();
  for (auto p : cfg.outputs) op.add(p);
  JsonArray ip = doc["inPins"].to<JsonArray>();
  for (auto p : cfg.inputs) ip.add(p);
  doc["activeLow"] = cfg.outputsActiveLow;
  JsonArray n = doc["nodes"].to<JsonArray>();
  for (auto a : cfg.nodes) n.add(a);
  doc["uptime"] = millis() / 1000;
}

static void publishInfo() {
  JsonDocument doc;
  fillInfo(doc);
  publishJson(topic("info"), doc, true);
}

static void publishState() {
  JsonDocument doc;
  JsonArray o = doc["outputs"].to<JsonArray>();
  for (bool v : outputs) o.add(v);
  JsonArray in = doc["inputs"].to<JsonArray>();
  for (auto &s : inputs) in.add(s.stable);
  doc["rssi"] = WiFi.RSSI();
  publishJson(topic("state"), doc, true);
  stateDirty = false;
  lastState = millis();
}

// ---------- Home Assistant (découverte MQTT) ----------
// Annonce chaque relais, entrée et mesure dans {prefix}/{composant}/{id}/{objet}/config.
// Home Assistant crée alors les entités tout seul, sans YAML.

static bool haAnnounce = false;  // annonce à (re)faire depuis loop(), hors du callback MQTT
static const uint8_t HA_MAX = 8;  // nombre d'emplacements nettoyés quand des broches disparaissent

static void haDevice(JsonObject dev) {
  dev["identifiers"].to<JsonArray>().add(deviceId);
  dev["name"] = cfg.name.length() ? cfg.name : deviceId;
  dev["manufacturer"] = "DashEsp32";
  dev["model"] = DASH_BOARD;
  dev["sw_version"] = DASH_FW_VERSION;
  dev["configuration_url"] = "http://" + WiFi.localIP().toString() + "/";
}

static String haTopic(const char *component, const String &object) {
  return cfg.haPrefix + "/" + component + "/" + deviceId + "/" + object + "/config";
}

static bool haPublish(const char *component, const String &object, JsonDocument &doc) {
  doc["unique_id"] = deviceId + "_" + object;
  doc["object_id"] = deviceId + "_" + object;
  doc["availability_topic"] = topic("status");
  haDevice(doc["device"].to<JsonObject>());
  bool ok = publishJson(haTopic(component, object), doc, true);
  if (!ok) Con.printf("Home Assistant : échec de l'annonce %s (%u octets max)\n", object.c_str(), (unsigned)MQTT_MAX_PACKET_SIZE);
  yield();
  return ok;
}

static bool haRemove(const char *component, const String &object) {
  bool ok = mqtt.publish(haTopic(component, object).c_str(), "", true);
  yield();
  return ok;
}

// Renvoie false si un message n'a pas pu partir : loop() réessaiera.
static bool publishDiscovery() {
  bool ok = true;
  if (!cfg.haDiscovery) {
    // Désactivée : on retire les annonces pour que Home Assistant oublie le module.
    for (uint8_t i = 0; i < HA_MAX; i++) {
      ok &= haRemove("switch", "out" + String(i));
      ok &= haRemove("binary_sensor", "in" + String(i));
    }
    ok &= haRemove("sensor", "rssi");
    ok &= haRemove("button", "restart");
    return ok;
  }
  for (uint8_t i = 0; i < HA_MAX; i++) {
    String obj = "out" + String(i);
    if (i >= cfg.outputs.size()) { ok &= haRemove("switch", obj); continue; }
    JsonDocument doc;
    doc["name"] = "Relais " + String(i + 1);
    doc["command_topic"] = topic("cmd");
    doc["payload_on"] = "{\"out\":" + String(i) + ",\"value\":true}";
    doc["payload_off"] = "{\"out\":" + String(i) + ",\"value\":false}";
    doc["state_topic"] = topic("state");
    doc["value_template"] = "{{ 'ON' if value_json.outputs[" + String(i) + "] else 'OFF' }}";
    doc["state_on"] = "ON";
    doc["state_off"] = "OFF";
    ok &= haPublish("switch", obj, doc);
  }
  for (uint8_t i = 0; i < HA_MAX; i++) {
    String obj = "in" + String(i);
    if (i >= cfg.inputs.size()) { ok &= haRemove("binary_sensor", obj); continue; }
    JsonDocument doc;
    doc["name"] = "Entrée " + String(i + 1);
    doc["state_topic"] = topic("state");
    doc["value_template"] = "{{ 'ON' if value_json.inputs[" + String(i) + "] else 'OFF' }}";
    ok &= haPublish("binary_sensor", obj, doc);
  }
  {
    JsonDocument doc;
    doc["name"] = "Signal Wi-Fi";
    doc["state_topic"] = topic("state");
    doc["value_template"] = "{{ value_json.rssi }}";
    doc["unit_of_measurement"] = "dBm";
    doc["device_class"] = "signal_strength";
    doc["state_class"] = "measurement";
    doc["entity_category"] = "diagnostic";
    ok &= haPublish("sensor", "rssi", doc);
  }
  {
    JsonDocument doc;
    doc["name"] = "Redémarrer";
    doc["command_topic"] = topic("cmd");
    doc["payload_press"] = "{\"restart\":true}";
    doc["device_class"] = "restart";
    doc["entity_category"] = "config";
    ok &= haPublish("button", "restart", doc);
  }
  if (ok) Con.println("Home Assistant : module annoncé");
  return ok;
}

// ---------- commandes MQTT ----------

static void applyConfig(JsonObjectConst obj) {
  String oldSite = cfg.site;
  String oldHost = cfg.mqttHost;
  uint16_t oldPort = cfg.mqttPort;
  configApply(cfg, obj);
  configSave(cfg);
  setupPins();
  gw::setNodes(cfg.nodes, cfg.pollMs);
  mqtt.setServer(cfg.mqttHost.c_str(), cfg.mqttPort);  // c_str() a pu changer
  if (cfg.site != oldSite || cfg.mqttHost != oldHost || cfg.mqttPort != oldPort) {
    // Les topics ou le broker changent : on se reconnecte proprement.
    mqtt.disconnect();
    base = "dash/" + cfg.site + "/" + deviceId;
    lastMqttTry = 0;
  } else {
    publishInfo();
    haAnnounce = true;  // broches, nom ou préfixe ont pu changer
    stateDirty = true;
  }
}

static void runOta(JsonObjectConst obj) {
  const char *url = obj["url"] | "";
  if (!strlen(url)) return;
  mqtt.publish(topic("ota/status").c_str(), "{\"status\":\"updating\"}");
  mqtt.loop();
  WiFiClient client;
  HTTP_UPDATER.rebootOnUpdate(true);
  t_httpUpdate_return r = HTTP_UPDATER.update(client, url);
  // On ne revient ici qu'en cas d'échec ou s'il n'y a pas de mise à jour.
  JsonDocument doc;
  doc["status"] = r == HTTP_UPDATE_NO_UPDATES ? "no_update" : "failed";
  doc["error"] = HTTP_UPDATER.getLastErrorString();
  publishJson(topic("ota/status"), doc);
}

static void onMessage(char *t, byte *payload, unsigned int len) {
  String tp(t);
  if (tp == cfg.haPrefix + "/status") {
    if (len == 6 && memcmp(payload, "online", 6) == 0) haAnnounce = true;
    return;
  }
  JsonDocument doc;
  if (deserializeJson(doc, payload, len)) return;
  JsonObjectConst obj = doc.as<JsonObjectConst>();
  String rel = tp.substring(base.length() + 1);

  if (rel == "cmd") {
    // {"out":0,"value":true} ou {"out":0,"toggle":true} ou {"restart":true}
    if (obj["restart"] | false) ESP.restart();
    if (obj["out"].is<int>()) {
      size_t i = obj["out"];
      if (i < outputs.size()) writeOutput(i, obj["toggle"] | false ? !outputs[i] : (obj["value"] | false));
    }
  } else if (rel == "config") {
    applyConfig(obj);
  } else if (rel == "ota") {
    runOta(obj);
  } else if (rel.startsWith("node/") && rel.endsWith("/cmd")) {
    int addr = rel.substring(5, rel.length() - 4).toInt();
    if (addr >= 1 && addr <= 247) gw::command(addr, obj);
  }
}

// Cherche l'application DashEsp32 sur le réseau local (annonce mDNS _dashhub._tcp).
// Utile si l'adresse du PC a changé ou si une mauvaise adresse a été saisie.
static uint8_t mqttFails = 0;
static uint32_t lastDiscovery = 0;

static bool discoverHub() {
  if (lastDiscovery && millis() - lastDiscovery < 60000) return false;
  lastDiscovery = millis();
  Con.println("Recherche du hub sur le réseau (mDNS)...");
  int n = MDNS.queryService("dashhub", "tcp");
  if (n <= 0) {
    Con.println("Hub introuvable");
    return false;
  }
  String ip = MDNS.IP(0).toString();
  uint16_t port = MDNS.port(0);
  if (ip == cfg.mqttHost && port == cfg.mqttPort) return false;
  Con.printf("Hub trouvé : %s:%u\n", ip.c_str(), port);
  cfg.mqttHost = ip;
  cfg.mqttPort = port;
  configSave(cfg);
  mqtt.setServer(cfg.mqttHost.c_str(), cfg.mqttPort);
  return true;
}

static void ensureMqtt() {
  if (mqtt.connected()) return;
  if (cfg.mqttHost.isEmpty()) {
    discoverHub();
    if (cfg.mqttHost.isEmpty()) return;
  }
  if (lastMqttTry && millis() - lastMqttTry < 5000) return;
  lastMqttTry = millis();
  String will = topic("status");
  bool ok = cfg.mqttUser.length()
                ? mqtt.connect(deviceId.c_str(), cfg.mqttUser.c_str(), cfg.mqttPass.c_str(),
                               will.c_str(), 1, true, "offline")
                : mqtt.connect(deviceId.c_str(), will.c_str(), 1, true, "offline");
  if (!ok) {
    Con.printf("MQTT: échec (%d) vers %s:%u\n", mqtt.state(), cfg.mqttHost.c_str(), cfg.mqttPort);
    if (++mqttFails >= 3 && discoverHub()) {
      mqttFails = 0;
      lastMqttTry = 0;  // nouvelle adresse : on réessaie tout de suite
    }
    return;
  }
  mqttFails = 0;
  Con.println("MQTT: connecté");
  mqtt.publish(will.c_str(), "online", true);
  mqtt.subscribe(topic("cmd").c_str());
  mqtt.subscribe(topic("config").c_str());
  mqtt.subscribe(topic("ota").c_str());
  if (gw::enabled()) mqtt.subscribe(topic("node/+/cmd").c_str());
  // Home Assistant republie son statut « online » à chaque redémarrage :
  // on se réannonce alors pour qu'il retrouve les entités.
  if (cfg.haDiscovery) mqtt.subscribe((cfg.haPrefix + "/status").c_str());
  publishInfo();
  haAnnounce = true;
  stateDirty = true;
}

// ---------- Wi-Fi et portail (non bloquant) ----------

static WiFiManager wm;
static String apName;  // point d'accès du portail
static WiFiManagerParameter *pSite, *pHost, *pPort, *pUser, *pPass;
static bool netReady = false;  // HTTP + mDNS démarrés

static void startWifi(bool forcePortal) {
  static char port[6];
  snprintf(port, sizeof(port), "%u", cfg.mqttPort);
  pSite = new WiFiManagerParameter("site", "Site (maison)", cfg.site.c_str(), 32);
  pHost = new WiFiManagerParameter("mqtt_host", "Serveur MQTT (IP du PC)", cfg.mqttHost.c_str(), 64);
  pPort = new WiFiManagerParameter("mqtt_port", "Port MQTT", port, 6);
  pUser = new WiFiManagerParameter("mqtt_user", "Utilisateur MQTT", cfg.mqttUser.c_str(), 32);
  pPass = new WiFiManagerParameter("mqtt_pass", "Mot de passe MQTT", cfg.mqttPass.c_str(), 64,
                                   "type='password'");
  wm.addParameter(pSite);
  wm.addParameter(pHost);
  wm.addParameter(pPort);
  wm.addParameter(pUser);
  wm.addParameter(pPass);
  wm.setSaveParamsCallback([] { saveRequested = true; });
  wm.setSaveConfigCallback([] { saveRequested = true; });
  wm.setConfigPortalBlocking(false);  // la liaison USB reste disponible pendant le portail
  wm.setConnectTimeout(15);           // ne bloque pas longtemps si le Wi-Fi mémorisé est absent
  wm.setHostname(deviceId.c_str());

  apName = "DashEsp32-" + deviceId.substring(5);
  if (forcePortal) {
    wm.startConfigPortal(apName.c_str());
    return;
  }
  // Wi-Fi envoyé par l'application en USB : connexion directe, sans passer
  // par les identifiants mémorisés de WiFiManager.
  if (cfg.wifiSsid.length()) {
    Con.printf("Wi-Fi : connexion à « %s »...\n", cfg.wifiSsid.c_str());
    WiFi.mode(WIFI_STA);
#if defined(ESP8266)
    WiFi.hostname(deviceId.c_str());
#else
    WiFi.setHostname(deviceId.c_str());
#endif
    WiFi.begin(cfg.wifiSsid.c_str(), cfg.wifiPass.c_str());
    uint32_t t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < 20000) {
      delay(100);
      ui::loop();
    }
    if (WiFi.status() == WL_CONNECTED) return;
    Con.printf("Wi-Fi : échec (statut %d), ouverture du portail si besoin\n", (int)WiFi.status());
  }
  wm.autoConnect(apName.c_str());
}

static void wifiLoop() {
  wm.process();
  if (saveRequested) {
    saveRequested = false;
    cfg.site = pSite->getValue();
    cfg.mqttHost = pHost->getValue();
    cfg.mqttPort = atoi(pPort->getValue()) ?: 1883;
    cfg.mqttUser = pUser->getValue();
    cfg.mqttPass = pPass->getValue();
    cfg.wifiSsid = "";  // le Wi-Fi choisi dans le portail est mémorisé par WiFiManager
    cfg.wifiPass = "";
    configSave(cfg);
    base = "dash/" + cfg.site + "/" + deviceId;
    mqtt.setServer(cfg.mqttHost.c_str(), cfg.mqttPort);
  }
}

static void factoryReset() {
  Con.println("Réinitialisation de la configuration");
  configErase();
  wm.resetSettings();
  delay(200);
  ESP.restart();
}

static void checkResetButton() {
  static uint32_t pressedAt = 0;
  if (digitalRead(DASH_RESET_PIN) == LOW) {
    if (!pressedAt) pressedAt = millis();
    if (millis() - pressedAt > RESET_HOLD_MS) factoryReset();
  } else {
    pressedAt = 0;
  }
}

// ---------- liaison USB avec l'application ----------
// Une commande JSON par ligne. Réponses préfixées par "DASH " pour les
// distinguer des logs :
//   {"cmd":"info"}
//   {"cmd":"setup","wifi":{"ssid":"..","pass":".."},"site":"maison",
//    "mqtt":{"host":"192.168.1.10","port":1883},"name":"Salon"}
//   {"cmd":"reset"}   {"cmd":"restart"}

static void serialReply(JsonDocument &doc) {
  Con.print("DASH ");
  serializeJson(doc, Con);
  Con.println();
}

// Teste une connexion TCP : "ok", "refused" (le PC répond mais rien n'écoute),
// "timeout" (paquets bloqués : pare-feu, isolation Wi-Fi, mauvais réseau).
static const char *tcpTest(const IPAddress &ip, uint16_t port) {
  WiFiClient c;
  uint32_t t0 = millis();
#if defined(ESP8266)
  c.setTimeout(4000);
  bool ok = c.connect(ip, port);
#else
  bool ok = c.connect(ip, port, 4000);
#endif
  uint32_t dt = millis() - t0;
  c.stop();
  if (ok) return "ok";
  return dt < 1500 ? "refused" : "timeout";
}

// Diagnostic de la connexion au hub, envoyé à l'application par USB.
static void runDiag(JsonDocument &out) {
  bool wifi = WiFi.status() == WL_CONNECTED;
  out["fw"] = DASH_FW_VERSION;
  out["portal"] = wm.getConfigPortalActive();
  out["wifi"] = wifi;
  out["ssid"] = WiFi.SSID();
  out["ip"] = WiFi.localIP().toString();
  out["mask"] = WiFi.subnetMask().toString();
  out["gateway"] = WiFi.gatewayIP().toString();
  out["rssi"] = WiFi.RSSI();
  out["host"] = cfg.mqttHost;
  out["port"] = cfg.mqttPort;
  out["mqtt"] = mqtt.connected();
  out["mqttState"] = mqtt.state();
  if (!wifi) return;
  IPAddress host;
  if (cfg.mqttHost.length() && host.fromString(cfg.mqttHost)) {
    uint32_t m = (uint32_t)WiFi.subnetMask();
    out["sameSubnet"] = ((uint32_t)host & m) == ((uint32_t)WiFi.localIP() & m);
    out["tcpMqtt"] = mqtt.connected() ? "ok" : tcpTest(host, cfg.mqttPort);
    out["tcpOta"] = tcpTest(host, 8070);
  }
  if (!netReady) return;  // mDNS pas encore démarré
  int n = MDNS.queryService("dashhub", "tcp");
  JsonArray hubs = out["mdns"].to<JsonArray>();
  for (int i = 0; i < n && i < 4; i++) hubs.add(MDNS.IP(i).toString() + ":" + String(MDNS.port(i)));
}

static void handleSerialCommand(const String &line) {
  JsonDocument in;
  JsonDocument out;
  if (deserializeJson(in, line)) return;
  String cmd = in["cmd"] | "";
  out["cmd"] = cmd;
  if (cmd == "info") {
    fillInfo(out);
    out["wifi"] = WiFi.status() == WL_CONNECTED;
    out["mqtt"] = mqtt.connected();
    out["ssid"] = WiFi.SSID();
    serialReply(out);
  } else if (cmd == "setup") {
    configApply(cfg, in.as<JsonObjectConst>());
    bool saved = configSave(cfg);
    out["ok"] = saved;
    out["id"] = deviceId;
    serialReply(out);
    // Le Wi-Fi éventuel est dans cfg (configApply) : utilisé au prochain démarrage
    Con.flush();
    delay(300);
    ESP.restart();
  } else if (cmd == "diag") {
    runDiag(out);
    serialReply(out);
  } else if (cmd == "reset") {
    out["ok"] = true;
    serialReply(out);
    factoryReset();
  } else if (cmd == "restart") {
    out["ok"] = true;
    serialReply(out);
    delay(100);
    ESP.restart();
  } else {
    out["error"] = "commande inconnue";
    serialReply(out);
  }
}

static void serialLoop() {
  static String buf;
  while (Con.available()) {
    char c = Con.read();
    if (c == '\n' || c == '\r') {
      if (buf.length()) handleSerialCommand(buf);
      buf = "";
    } else if (buf.length() < 768) {
      buf += c;
    }
  }
}

// ---------- serveur HTTP local (découverte) ----------

static void setupHttp() {
  http.on("/info", HTTP_GET, [] {
    JsonDocument doc;
    fillInfo(doc);
    String out;
    serializeJson(doc, out);
    http.send(200, "application/json", out);
  });
  http.begin();
  if (MDNS.begin(deviceId.c_str())) {
    MDNS.addService("dashesp32", "tcp", 80);
    MDNS.addServiceTxt("dashesp32", "tcp", "board", DASH_BOARD);
    MDNS.addServiceTxt("dashesp32", "tcp", "fw", DASH_FW_VERSION);
  }
}

// ---------- entrées ----------

static void scanInputs() {
  uint32_t now = millis();
  for (size_t i = 0; i < inputs.size(); i++) {
    bool v = digitalRead(cfg.inputs[i]) == LOW;
    InputState &s = inputs[i];
    if (v != s.raw) { s.raw = v; s.changedAt = now; }
    if (s.raw != s.stable && now - s.changedAt > DEBOUNCE_MS) {
      s.stable = s.raw;
      stateDirty = true;
    }
  }
}

// ---------- écran (JC3248W535) ----------

static const size_t SCREEN_COILS_PER_NODE = 4;

static void fillScreen(ui::Model &m) {
  m.title = cfg.name.length() ? cfg.name : deviceId;
  bool portal = wm.getConfigPortalActive();
  m.wifiOk = WiFi.status() == WL_CONNECTED && !portal;
  if (portal) m.wifi = "Portail " + apName;
  else if (m.wifiOk) m.wifi = "Wi-Fi " + WiFi.localIP().toString();
  else m.wifi = "Wi-Fi deconnecte";
  m.hubOk = mqtt.connected();
  if (cfg.mqttHost.isEmpty()) m.hub = "Recherche du hub...";
  else m.hub = (m.hubOk ? "Hub " : "Hub absent ") + cfg.mqttHost;
  for (size_t i = 0; i < outputs.size(); i++) {
    ui::Item it;
    it.label = "Sortie " + String(i + 1);
    it.on = outputs[i];
    it.index = i;
    m.items.push_back(it);
  }
  gw::forEachNode([&](uint8_t addr, bool online, const bool *coils, size_t n) {
    for (size_t i = 0; i < n && i < SCREEN_COILS_PER_NODE; i++) {
      ui::Item it;
      it.label = "N" + String(addr) + " R" + String(i + 1);
      it.on = coils[i];
      it.enabled = online;
      it.node = addr;
      it.index = i;
      m.items.push_back(it);
    }
  });
  m.footer = deviceId + "  v" + DASH_FW_VERSION;
}

static void onScreenToggle(const ui::Item &it) {
  if (it.node == 0) {
    writeOutput(it.index, !it.on);
  } else {
    JsonDocument cmd;
    cmd["coil"] = 10 + it.index;
    cmd["value"] = !it.on;
    gw::command(it.node, cmd.as<JsonObjectConst>());
  }
}

// ---------- setup / loop ----------

void setup() {
  Con.begin(115200);
  delay(100);
  pinMode(DASH_RESET_PIN, INPUT_PULLUP);

  WiFi.mode(WIFI_STA);
  String mac = WiFi.macAddress();
  mac.replace(":", "");
  mac.toLowerCase();
  deviceId = "dash-" + mac.substring(6);
  Con.printf("\nDashEsp32 %s (%s) %s\n", DASH_FW_VERSION, DASH_BOARD, deviceId.c_str());

  if (!configBegin()) Con.println("LittleFS: échec du montage");
  configLoad(cfg);

  // Bouton maintenu au démarrage = portail forcé
  // Portail forcé seulement si le bouton est maintenu ; sans Wi-Fi mémorisé,
  // autoConnect l'ouvre de lui-même. L'adresse du hub peut être trouvée en mDNS.
  bool forcePortal = digitalRead(DASH_RESET_PIN) == LOW;
  base = "dash/" + cfg.site + "/" + deviceId;
  setupPins();
  if (lastBootCrashed()) crashCount = crashCount < 100 ? crashCount + 1 : 100;
  else crashCount = 0;
  safeMode = crashCount >= SAFE_MODE_CRASHES;
  Con.printf("Redémarrage : %s (plantages de suite : %u)\n", resetReason().c_str(), (unsigned)crashCount);
  if (safeMode) Con.println("Mode sans écran : la carte a planté plusieurs fois de suite");
  else ui::begin(fillScreen, onScreenToggle);
  startWifi(forcePortal);

  mqtt.setBufferSize(MQTT_MAX_PACKET_SIZE);
  mqtt.setServer(cfg.mqttHost.c_str(), cfg.mqttPort);
  mqtt.setCallback(onMessage);

  gw::begin([](uint8_t addr, JsonDocument &state) {
    if (mqtt.connected()) publishJson(topic(("node/" + String(addr) + "/state").c_str()), state, true);
  });
  gw::setNodes(cfg.nodes, cfg.pollMs);

  // Annonce sur l'USB : l'application sait que la carte tourne et l'écoute
  JsonDocument boot;
  boot["cmd"] = "boot";
  boot["id"] = deviceId;
  boot["fw"] = DASH_FW_VERSION;
  boot["board"] = DASH_BOARD;
  boot["reset"] = resetReason();
  boot["safeMode"] = safeMode;
  serialReply(boot);
}

void loop() {
  checkResetButton();
  serialLoop();
  wifiLoop();
  scanInputs();
  gw::loop();
  ui::loop();
  if (crashCount && millis() > STABLE_MS) crashCount = 0;  // fonctionnement stable

  bool online = WiFi.status() == WL_CONNECTED && !wm.getConfigPortalActive();
  if (!online) return;
  if (!netReady) {
    Con.printf("Wi-Fi: %s\n", WiFi.localIP().toString().c_str());
    setupHttp();
    netReady = true;
  }
  http.handleClient();
#if defined(ESP8266)
  MDNS.update();
#endif
  ensureMqtt();
  mqtt.loop();
  static uint32_t haRetryAt = 0;
  if (mqtt.connected() && haAnnounce && (int32_t)(millis() - haRetryAt) >= 0) {
    haAnnounce = !publishDiscovery();
    if (haAnnounce) haRetryAt = millis() + 5000;  // échec partiel : nouvel essai dans 5 s
    stateDirty = true;  // l'état suit l'annonce pour que les entités aient une valeur
  }
  if (mqtt.connected() && (stateDirty || millis() - lastState > cfg.statePeriodMs)) publishState();
}
