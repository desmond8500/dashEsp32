// DashEsp32 - firmware de base des modules domotiques.
// Fonctions : portail Wi-Fi, MQTT (topics dash/{site}/{device}/...), sorties et
// entrées locales, mise à jour OTA par HTTP, passerelle Modbus RTU (ESP32).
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
#include "modbus_gw.h"

#ifndef DASH_RESET_PIN
#define DASH_RESET_PIN 0
#endif
static const uint32_t RESET_HOLD_MS = 5000;
static const uint32_t DEBOUNCE_MS = 50;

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

static void publishJson(const String &t, JsonDocument &doc, bool retain = false) {
  String out;
  serializeJson(doc, out);
  mqtt.publish(t.c_str(), out.c_str(), retain);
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
  doc["outputs"] = cfg.outputs.size();
  doc["inputs"] = cfg.inputs.size();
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

// ---------- commandes MQTT ----------

static void applyConfig(JsonObjectConst obj) {
  String oldSite = cfg.site;
  String oldHost = cfg.mqttHost;
  uint16_t oldPort = cfg.mqttPort;
  configApply(cfg, obj);
  configSave(cfg);
  setupPins();
  gw::setNodes(cfg.nodes, cfg.pollMs);
  if (cfg.site != oldSite || cfg.mqttHost != oldHost || cfg.mqttPort != oldPort) {
    // Les topics ou le broker changent : on se reconnecte proprement.
    mqtt.disconnect();
    base = "dash/" + cfg.site + "/" + deviceId;
    mqtt.setServer(cfg.mqttHost.c_str(), cfg.mqttPort);
    lastMqttTry = 0;
  } else {
    publishInfo();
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
  JsonDocument doc;
  if (deserializeJson(doc, payload, len)) return;
  JsonObjectConst obj = doc.as<JsonObjectConst>();
  String tp(t);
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

static void ensureMqtt() {
  if (mqtt.connected() || cfg.mqttHost.isEmpty()) return;
  if (lastMqttTry && millis() - lastMqttTry < 5000) return;
  lastMqttTry = millis();
  String will = topic("status");
  bool ok = cfg.mqttUser.length()
                ? mqtt.connect(deviceId.c_str(), cfg.mqttUser.c_str(), cfg.mqttPass.c_str(),
                               will.c_str(), 1, true, "offline")
                : mqtt.connect(deviceId.c_str(), will.c_str(), 1, true, "offline");
  if (!ok) {
    Serial.printf("MQTT: échec (%d)\n", mqtt.state());
    return;
  }
  Serial.println("MQTT: connecté");
  mqtt.publish(will.c_str(), "online", true);
  mqtt.subscribe(topic("cmd").c_str());
  mqtt.subscribe(topic("config").c_str());
  mqtt.subscribe(topic("ota").c_str());
  if (gw::enabled()) mqtt.subscribe(topic("node/+/cmd").c_str());
  publishInfo();
  stateDirty = true;
}

// ---------- Wi-Fi et portail ----------

static void startWifi(bool forcePortal) {
  WiFiManager wm;
  char port[6];
  snprintf(port, sizeof(port), "%u", cfg.mqttPort);
  WiFiManagerParameter pSite("site", "Site (maison)", cfg.site.c_str(), 32);
  WiFiManagerParameter pHost("mqtt_host", "Serveur MQTT (IP du hub)", cfg.mqttHost.c_str(), 64);
  WiFiManagerParameter pPort("mqtt_port", "Port MQTT", port, 6);
  WiFiManagerParameter pUser("mqtt_user", "Utilisateur MQTT", cfg.mqttUser.c_str(), 32);
  WiFiManagerParameter pPass("mqtt_pass", "Mot de passe MQTT", cfg.mqttPass.c_str(), 64,
                             "type='password'");
  wm.addParameter(&pSite);
  wm.addParameter(&pHost);
  wm.addParameter(&pPort);
  wm.addParameter(&pUser);
  wm.addParameter(&pPass);
  wm.setSaveParamsCallback([] { saveRequested = true; });
  wm.setSaveConfigCallback([] { saveRequested = true; });
  wm.setConfigPortalTimeout(300);
  wm.setHostname(deviceId.c_str());

  String ap = "DashEsp32-" + deviceId.substring(5);
  bool ok = forcePortal ? wm.startConfigPortal(ap.c_str()) : wm.autoConnect(ap.c_str());

  if (saveRequested) {
    cfg.site = pSite.getValue();
    cfg.mqttHost = pHost.getValue();
    cfg.mqttPort = atoi(pPort.getValue()) ?: 1883;
    cfg.mqttUser = pUser.getValue();
    cfg.mqttPass = pPass.getValue();
    configSave(cfg);
    saveRequested = false;
  }
  if (!ok) {
    Serial.println("Wi-Fi: pas de connexion, redémarrage");
    delay(1000);
    ESP.restart();
  }
}

static void checkResetButton() {
  static uint32_t pressedAt = 0;
  if (digitalRead(DASH_RESET_PIN) == LOW) {
    if (!pressedAt) pressedAt = millis();
    if (millis() - pressedAt > RESET_HOLD_MS) {
      Serial.println("Réinitialisation de la configuration");
      configErase();
      WiFiManager wm;
      wm.resetSettings();
      delay(200);
      ESP.restart();
    }
  } else {
    pressedAt = 0;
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

// ---------- setup / loop ----------

void setup() {
  Serial.begin(115200);
  delay(100);
  pinMode(DASH_RESET_PIN, INPUT_PULLUP);

  WiFi.mode(WIFI_STA);
  String mac = WiFi.macAddress();
  mac.replace(":", "");
  mac.toLowerCase();
  deviceId = "dash-" + mac.substring(6);
  Serial.printf("\nDashEsp32 %s (%s) %s\n", DASH_FW_VERSION, DASH_BOARD, deviceId.c_str());

  if (!configBegin()) Serial.println("LittleFS: échec du montage");
  configLoad(cfg);

  // Bouton maintenu au démarrage = portail forcé
  bool forcePortal = digitalRead(DASH_RESET_PIN) == LOW || cfg.mqttHost.isEmpty();
  startWifi(forcePortal);
  Serial.printf("Wi-Fi: %s\n", WiFi.localIP().toString().c_str());

  base = "dash/" + cfg.site + "/" + deviceId;
  setupPins();
  setupHttp();

  mqtt.setBufferSize(MQTT_MAX_PACKET_SIZE);
  mqtt.setServer(cfg.mqttHost.c_str(), cfg.mqttPort);
  mqtt.setCallback(onMessage);

  gw::begin([](uint8_t addr, JsonDocument &state) {
    if (mqtt.connected()) publishJson(topic(("node/" + String(addr) + "/state").c_str()), state, true);
  });
  gw::setNodes(cfg.nodes, cfg.pollMs);
}

void loop() {
  checkResetButton();
  http.handleClient();
#if defined(ESP8266)
  MDNS.update();
#endif
  ensureMqtt();
  mqtt.loop();
  scanInputs();
  gw::loop();
  if (mqtt.connected() && (stateDirty || millis() - lastState > cfg.statePeriodMs)) publishState();
}
