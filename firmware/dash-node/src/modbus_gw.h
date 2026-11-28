#pragma once
// Passerelle Modbus RTU (maître) vers les nœuds Arduino du bus RS485.
// Carte de registres : voir docs/architecture.md, section 3.
#include <Arduino.h>
#include <ArduinoJson.h>
#include <functional>
#include <vector>

namespace gw {

// Appelée quand l'état d'un nœud est lu (ou qu'il ne répond plus).
using StateCallback = std::function<void(uint8_t addr, JsonDocument &state)>;

void begin(StateCallback cb);
void setNodes(const std::vector<uint8_t> &nodes, uint32_t pollMs);
void loop();
// Commande au format {"coil":10,"value":true} ou {"reg":200,"value":50}.
bool command(uint8_t addr, JsonObjectConst cmd);
bool enabled();

}  // namespace gw

namespace gw {
// Parcourt l'état connu des nœuds (pour l'écran).
using NodeVisitor = std::function<void(uint8_t addr, bool online, const bool *coils, size_t n)>;
void forEachNode(NodeVisitor v);
}  // namespace gw
