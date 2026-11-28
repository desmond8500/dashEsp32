#include "config.h"
#include <LittleFS.h>
#include <algorithm>

static const char *CONFIG_PATH = "/config.json";

bool configBegin() {
#if defined(ESP8266)
  return LittleFS.begin();
#else
  return LittleFS.begin(true);  // formate si le montage échoue
#endif
}

static void readPins(JsonArrayConst arr, std::vector<uint8_t> &out) {
  out.clear();
  for (JsonVariantConst v : arr) out.push_back(v.as<uint8_t>());
}

void configApply(Config &cfg, JsonObjectConst src) {
  if (src["name"].is<const char *>()) cfg.name = src["name"].as<const char *>();
  if (src["site"].is<const char *>()) cfg.site = src["site"].as<const char *>();
  JsonObjectConst wifi = src["wifi"];
  if (!wifi.isNull() && wifi["ssid"].is<const char *>()) {
    cfg.wifiSsid = wifi["ssid"].as<const char *>();
    cfg.wifiPass = wifi["pass"] | "";
  }
  JsonObjectConst mqtt = src["mqtt"];
  if (!mqtt.isNull()) {
    if (mqtt["host"].is<const char *>()) cfg.mqttHost = mqtt["host"].as<const char *>();
    if (mqtt["port"].is<uint16_t>()) cfg.mqttPort = mqtt["port"];
    if (mqtt["user"].is<const char *>()) cfg.mqttUser = mqtt["user"].as<const char *>();
    if (mqtt["pass"].is<const char *>()) cfg.mqttPass = mqtt["pass"].as<const char *>();
  }
  if (src["outputs"].is<JsonArrayConst>()) readPins(src["outputs"], cfg.outputs);
  if (src["inputs"].is<JsonArrayConst>()) readPins(src["inputs"], cfg.inputs);
  if (src["outputsActiveLow"].is<bool>()) cfg.outputsActiveLow = src["outputsActiveLow"];
  if (src["nodes"].is<JsonArrayConst>()) readPins(src["nodes"], cfg.nodes);
  if (src["pollMs"].is<uint32_t>()) cfg.pollMs = std::max<uint32_t>(50, src["pollMs"].as<uint32_t>());
  if (src["statePeriodMs"].is<uint32_t>())
    cfg.statePeriodMs = std::max<uint32_t>(1000, src["statePeriodMs"].as<uint32_t>());
  JsonObjectConst ha = src["ha"];
  if (!ha.isNull()) {
    if (ha["discovery"].is<bool>()) cfg.haDiscovery = ha["discovery"];
    if (ha["prefix"].is<const char *>() && strlen(ha["prefix"].as<const char *>()))
      cfg.haPrefix = ha["prefix"].as<const char *>();
  }
}

void configToJson(const Config &cfg, JsonObject dst, bool withSecrets) {
  dst["name"] = cfg.name;
  dst["site"] = cfg.site;
  JsonObject mqtt = dst["mqtt"].to<JsonObject>();
  mqtt["host"] = cfg.mqttHost;
  mqtt["port"] = cfg.mqttPort;
  mqtt["user"] = cfg.mqttUser;
  if (withSecrets) mqtt["pass"] = cfg.mqttPass;
  if (withSecrets && cfg.wifiSsid.length()) {
    JsonObject wifi = dst["wifi"].to<JsonObject>();
    wifi["ssid"] = cfg.wifiSsid;
    wifi["pass"] = cfg.wifiPass;
  }
  JsonArray o = dst["outputs"].to<JsonArray>();
  for (auto p : cfg.outputs) o.add(p);
  JsonArray i = dst["inputs"].to<JsonArray>();
  for (auto p : cfg.inputs) i.add(p);
  dst["outputsActiveLow"] = cfg.outputsActiveLow;
  JsonArray n = dst["nodes"].to<JsonArray>();
  for (auto a : cfg.nodes) n.add(a);
  dst["pollMs"] = cfg.pollMs;
  dst["statePeriodMs"] = cfg.statePeriodMs;
  JsonObject ha = dst["ha"].to<JsonObject>();
  ha["discovery"] = cfg.haDiscovery;
  ha["prefix"] = cfg.haPrefix;
}

bool configLoad(Config &cfg) {
  File f = LittleFS.open(CONFIG_PATH, "r");
  if (!f) return false;
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, f);
  f.close();
  if (err) return false;
  configApply(cfg, doc.as<JsonObjectConst>());
  return true;
}

bool configSave(const Config &cfg) {
  JsonDocument doc;
  configToJson(cfg, doc.to<JsonObject>(), true);
  File f = LittleFS.open(CONFIG_PATH, "w");
  if (!f) return false;
  serializeJson(doc, f);
  f.close();
  return true;
}

void configErase() { LittleFS.remove(CONFIG_PATH); }
