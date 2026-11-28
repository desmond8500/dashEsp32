# DashEsp32

Application pour configurer et gérer des modules domotiques à base d'ESP32 et d'Arduino (Pro Mini, Nano), reliés en Wi-Fi, en Ethernet et sur un bus RS485.

## Fonctions visées

- Configurer le Wi-Fi des cartes.
- Charger des programmes prédéfinis sur les cartes (premier flash par USB, puis mises à jour à distance).
- Voir l'état des modules et les piloter.
- Fonctionner en local et à distance via le cloud.
- Cibles : web, mobile, bureau Windows et Linux.

## Documentation

- [Architecture](docs/architecture.md)

## Feuille de route

1. Architecture et protocole (ce document) ✅
2. Firmware de base des modules ([firmware/dash-node](firmware/dash-node)) 🚧
3. Application (hub local + interface web, mobile et bureau)
4. Cloud, accès à distance et extension du réseau

## Organisation prévue du dépôt

```
firmware/
  esp32-gateway/    PlatformIO, passerelle Wi-Fi/Ethernet + maître RS485
  arduino-node/     PlatformIO, esclave Modbus RTU (Nano, Pro Mini)
  catalog/          programmes prédéfinis + manifestes
hub/                serveur local (API, découverte, flash, MQTT)
app/                interface (web/PWA, empaquetée bureau et mobile)
docs/
```
