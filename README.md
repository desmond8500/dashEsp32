# DashEsp32

Application pour configurer et gérer des modules domotiques à base d'ESP32 et d'Arduino (Pro Mini, Nano), reliés en Wi-Fi, en Ethernet et sur un bus RS485.

## Installer l'application

Téléchargez l'installateur dans les [Releases](https://github.com/desmond8500/dashesp32/releases) : `DashEsp32-Setup-x.y.z.exe` pour Windows, `DashEsp32-x.y.z.AppImage` pour Linux. Les programmes des cartes sont déjà inclus : rien à compiler.

Sous Linux, rendez l'AppImage exécutable (`chmod +x`) et ajoutez votre utilisateur au groupe `dialout` pour accéder aux ports USB. Sous Windows, autorisez l'application dans le pare-feu au premier lancement (les cartes s'y connectent sur les ports 1883 et 8070).

## Ce que fait l'application

- **Installer une carte** : choisir le type de carte et le programme, saisir le Wi-Fi, brancher en USB, cliquer. L'application flashe le programme et configure le Wi-Fi.
- **Appareils** : les cartes du réseau, leur état, leurs relais et boutons, les modules RS485 derrière une passerelle, les réglages et les mises à jour à distance.
- **Moniteur série** : comme dans l'IDE Arduino.

L'application contient son propre serveur MQTT : le PC sert de hub, rien d'autre à installer. Les versions web et mobile, et l'accès par le cloud, viendront plus tard.

## Documentation

- [Architecture](docs/architecture.md)

## Feuille de route

1. Architecture et protocole (ce document) ✅
2. Firmware de base des modules ([firmware/dash-node](firmware/dash-node)) ✅
3. Application de bureau Windows/Linux ([app](app)) 🚧
4. Web, mobile, cloud et extension du réseau

## Organisation prévue du dépôt

```
firmware/
  esp32-gateway/    PlatformIO, passerelle Wi-Fi/Ethernet + maître RS485
  arduino-node/     PlatformIO, esclave Modbus RTU (Nano, Pro Mini)
  catalog/          programmes prédéfinis + manifestes
app/                application de bureau Electron (broker MQTT, flash, pilotage)
docs/
```

## Développer

- Firmware : PlatformIO dans `firmware/dash-node`.
- Application : `cd app && npm install && npm run dev`. Copiez les `.bin` des artefacts de la CI dans `app/resources/firmware` pour tester le flash.
- Publier une version : chaque push sur `main` construit les installateurs et met à jour la release `v<version de app/package.json>`. Changez la version pour créer une nouvelle release.
