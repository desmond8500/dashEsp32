#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <vector>

// Configuration persistante du module, stockée dans /config.json (LittleFS).
struct Config {
  String name;                    // nom lisible, vide = identifiant
  String site = "maison";         // segment {site} des topics MQTT
  String wifiSsid;                // Wi-Fi reçu par USB (vide = celui du portail)
  String wifiPass;
  String mqttHost;                // vide = pas encore configuré
  uint16_t mqttPort = 1883;
  String mqttUser;
  String mqttPass;
  std::vector<uint8_t> outputs;   // broches des sorties (relais)
  std::vector<uint8_t> inputs;    // broches des entrées (boutons, contacts)
  bool outputsActiveLow = false;  // relais actifs à l'état bas
  std::vector<uint8_t> nodes;     // adresses Modbus des nœuds RS485
  uint32_t pollMs = 500;          // période d'interrogation du bus
  uint32_t statePeriodMs = 30000; // republication périodique de l'état
  bool haDiscovery = true;        // annonce Home Assistant (découverte MQTT)
  String haPrefix = "homeassistant"; // préfixe de découverte de Home Assistant
};

bool configBegin();
bool configLoad(Config &cfg);
bool configSave(const Config &cfg);
void configErase();

// Fusionne les champs présents dans src (format de /config.json) dans cfg.
void configApply(Config &cfg, JsonObjectConst src);
// Écrit cfg dans dst (sans le mot de passe si withSecrets = false).
void configToJson(const Config &cfg, JsonObject dst, bool withSecrets);
