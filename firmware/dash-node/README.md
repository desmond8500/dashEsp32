# dash-node : firmware de base

Firmware commun aux modules DashEsp32, pour l'ESP8266 (ESP-12F, ESP8266MOD) et l'ESP32-S3 (JC3248W535).

## Ce qu'il fait

- **Portail Wi-Fi** : au premier démarrage, la carte crée le point d'accès `DashEsp32-xxxxxx`. On s'y connecte avec un téléphone, on choisit le Wi-Fi et on saisit l'adresse du serveur MQTT (le hub) et le site.
- **MQTT** : topics `dash/{site}/{id}/...` décrits dans [docs/architecture.md](../../docs/architecture.md#4-protocole-réseau--mqtt). Statut `online`/`offline`, infos, état, commandes, configuration, OTA.
- **Sorties et entrées locales** : broches déclarées dans la configuration (relais, boutons avec anti-rebond).
- **Mise à jour OTA** : message sur `.../ota` avec l'URL HTTP du firmware.
- **Passerelle RS485** (ESP32 uniquement) : maître Modbus RTU qui interroge les nœuds Arduino et publie leur état sur `.../node/{addr}/state`.
- **Découverte** : mDNS `_dashesp32._tcp` et `http://<ip>/info`.
- **Réinitialisation** : bouton BOOT (GPIO0) maintenu 5 s pendant le fonctionnement efface la configuration. Maintenu au démarrage, il rouvre le portail.

## Compiler et flasher

Avec [PlatformIO](https://platformio.org/) (extension VS Code ou ligne de commande) :

```
pio run -e esp8266 -t upload        # ESP-12F / ESP8266MOD
pio run -e jc3248w535 -t upload     # JC3248W535
pio device monitor
```

La CI GitHub compile les deux cibles à chaque push et fournit les `.bin` en artefacts.

**JC3248W535** : les broches RS485 (`DASH_RS485_RX`, `DASH_RS485_TX`, `DASH_RS485_DE` dans `platformio.ini`) sont provisoires. Vérifiez sur le schéma de la carte quelles broches du connecteur d'extension sont libres avant de câbler le transceiver (MAX3485/SP3485).

## Configuration à distance

Publier sur `dash/{site}/{id}/config` un JSON partiel, par exemple :

```json
{
  "name": "Salon",
  "outputs": [12, 13],
  "inputs": [14],
  "outputsActiveLow": true,
  "nodes": [1, 2, 3],
  "pollMs": 500
}
```

La configuration est enregistrée dans `/config.json` (LittleFS) et appliquée tout de suite.

## Commandes

| Topic | Exemple |
|---|---|
| `.../cmd` | `{"out":0,"value":true}`, `{"out":1,"toggle":true}`, `{"restart":true}` |
| `.../node/2/cmd` | `{"coil":10,"value":true}`, `{"reg":200,"value":75}` |
| `.../ota` | `{"url":"http://192.168.1.10:8080/fw/relais-4-esp8266.bin"}` |

Résultat de l'OTA sur `.../ota/status`.

## À venir

- Configuration Wi-Fi par Improv (série) juste après le flash depuis l'application.
- Ethernet (WT32-ETH01).
- Vérification SHA-256 et signature des firmwares, MQTT sur TLS.
- Firmware des nœuds Arduino (`firmware/arduino-node`).
