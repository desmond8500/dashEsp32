# DashEsp32

Application pour configurer et gérer des modules domotiques à base d'ESP32 et d'Arduino (Pro Mini, Nano), reliés en Wi-Fi, en Ethernet et sur un bus RS485.

## Installer l'application

Téléchargez l'installateur dans les [Releases](https://github.com/desmond8500/dashesp32/releases) : `DashEsp32-Setup-x.y.z.exe` pour Windows, `DashEsp32-x.y.z.AppImage` pour Linux. Les programmes des cartes sont déjà inclus : rien à compiler.

Sous Linux, rendez l'AppImage exécutable (`chmod +x`) et ajoutez votre utilisateur au groupe `dialout` pour accéder aux ports USB. Sous Windows, autorisez l'application dans le pare-feu au premier lancement (les cartes s'y connectent sur les ports 1883 et 8070).

## Ce que fait l'application

- **Installer une carte** : choisir le type de carte et le programme, saisir le Wi-Fi, brancher en USB, cliquer. L'application flashe le programme et configure le Wi-Fi. Les réglages peuvent être enregistrés en profils (mot de passe chiffré) pour les recharger en un clic.
- **Appareils** : les cartes du réseau, leur état, leurs relais et boutons, les modules RS485 derrière une passerelle, les réglages et les mises à jour à distance.
- **Home Assistant** : chaque module s'annonce tout seul par la découverte MQTT (relais, entrées, signal Wi-Fi, redémarrage). Voir le manuel, section 30-5.
- **Moniteur série** : comme dans l'IDE Arduino.

**Mises à jour sans réinstaller** (depuis la 0.4.0) : au démarrage, puis toutes les 6 heures ou avec le bouton « Mises à jour », l'application télécharge les derniers programmes des cartes depuis les releases GitHub. Elle télécharge aussi sa propre nouvelle version et propose de redémarrer pour l'installer. Les cartes déjà installées se mettent à jour par le Wi-Fi depuis l'onglet Appareils.

L'application contient son propre serveur MQTT : le PC sert de hub, rien d'autre à installer. Les versions web et mobile, et l'accès par le cloud, viendront plus tard.

## Documentation

- [Manuel de mise en service des cartes (MMS-DASH)](docs/manuel/README.md) : préparation du PC, installation et configuration de chaque carte, check-lists, dépannage. Révisé à chaque version.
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
- Publier une version : mettre le même numéro dans `app/package.json`, `app/resources/firmware/catalog.json` et `DASH_FW_VERSION` (`firmware/dash-node/platformio.ini`). Chaque push sur `main` construit tout et publie la release `v<version>` avec les installateurs, les fichiers de mise à jour de l'application, les programmes `.bin` et `catalog.json`. Les applications installées la récupèrent seules. Réviser le manuel dans le même push (voir [docs/manuel/PROCESSUS-REVISION.md](docs/manuel/PROCESSUS-REVISION.md)).
