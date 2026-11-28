#pragma once
// Écran tactile du JC3248W535 (AXS15231B, 320x480, QSPI) : état et boutons des relais.
#include <Arduino.h>
#include <functional>
#include <vector>

namespace ui {

struct Item {
  String label;
  bool on = false;
  bool enabled = true;
  uint8_t node = 0;   // 0 = sortie locale, sinon adresse Modbus du nœud
  uint8_t index = 0;  // numéro de sortie ou de relais
  bool operator==(const Item &o) const {
    return label == o.label && on == o.on && enabled == o.enabled && node == o.node && index == o.index;
  }
};

struct Model {
  String title;
  String wifi;
  bool wifiOk = false;
  String hub;
  bool hubOk = false;
  std::vector<Item> items;
  String footer;
  bool operator==(const Model &o) const {
    return title == o.title && wifi == o.wifi && wifiOk == o.wifiOk && hub == o.hub &&
           hubOk == o.hubOk && items == o.items && footer == o.footer;
  }
};

using FillFn = std::function<void(Model &)>;
using ToggleFn = std::function<void(const Item &)>;

void begin(FillFn fill, ToggleFn toggle);
void loop();
bool enabled();

}  // namespace ui
