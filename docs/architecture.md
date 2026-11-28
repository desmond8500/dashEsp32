# Architecture de DashEsp32

Version 0.3, 28 novembre 2026. Les points marqués **[à valider]** sont des propositions à confirmer.

## 1. Vue d'ensemble

```mermaid
flowchart LR
  subgraph Cloud["Cloud (étape 4)"]
    CB[Broker MQTT cloud]
    CA[API / interface distante]
  end
  subgraph Maison["Réseau local"]
    HUB["Hub DashEsp32<br/>(PC, Raspberry Pi)<br/>API + broker MQTT"]
    APP["Application<br/>web / mobile / bureau"]
    G1["Passerelle ESP32<br/>Wi-Fi"]
    G2["Passerelle ESP32<br/>Ethernet"]
    E1["Module ESP32<br/>autonome Wi-Fi"]
  end
  subgraph Bus["Bus RS485 (Modbus RTU)"]
    N1[Arduino Nano]
    N2[Arduino Pro Mini]
    N3[Arduino Nano]
  end
  APP -- HTTP/WebSocket --> HUB
  HUB <-- MQTT --> G1
  HUB <-- MQTT --> G2
  HUB <-- MQTT --> E1
  G1 --- N1
  G1 --- N2
  G2 --- N3
  HUB <-. pont MQTT TLS .-> CB
  CA <-.-> CB
```

Principe : **tout ce qui a une adresse IP parle MQTT au hub**. Les Arduino, qui n'ont pas de réseau, sont des esclaves Modbus RTU sur un bus RS485, derrière une passerelle ESP32 qui traduit Modbus en MQTT.

## 2. Rôles du matériel

| Rôle | Carte | Liaison | Remarques |
|---|---|---|---|
| Passerelle + panneau tactile | **JC3248W535** (ESP32-S3, écran tactile 3,5", 16 Mo flash, 8 Mo PSRAM) | Wi-Fi + RS485 maître | Panneau mural qui pilote aussi le bus. L'écran viendra plus tard |
| Module autonome Wi-Fi | **ESP-12F, ESP8266MOD** (ESP8266) | Wi-Fi seul | Relais, capteurs, prises. Pas de passerelle RS485 : peu de RAM, un seul vrai port série |
| Module Wi-Fi ou passerelle RS485 | **ESP32 DevKit V1** (ESP32-WROOM-32, 4 Mo) | Wi-Fi + RS485 maître (GPIO16/17) | Ajoutée en 0.5.0 |
| Passerelle Ethernet (plus tard) | ESP32 avec PHY intégré (WT32-ETH01, Olimex ESP32-POE) ou ESP32 + W5500 | Ethernet + RS485 maître | Plus fiable pour le tableau électrique |
| Nœud bus | Arduino Nano, Pro Mini | RS485 esclave | Relais, entrées, capteurs, variateurs |

Cartes disponibles au 28/11/2026 : ESP-12F, ESP8266MOD, JC3248W535. Le firmware `firmware/dash-node` compile pour l'ESP8266 et l'ESP32-S3.

Remarque : un Arduino Nano peut aussi recevoir un module Ethernet (W5500), mais on le garde en nœud RS485 pour rester simple **[à valider]**.

### Câblage RS485

- Transceiver côté ESP32 (3,3 V) : MAX3485 ou SP3485. Côté Arduino (5 V) : MAX485. Les modules « auto-direction » évitent de gérer la broche DE/RE.
- Topologie en chaîne (pas en étoile), câble paire torsadée (A, B, GND commun), résistance de terminaison 120 Ω aux deux extrémités, résistances de polarisation sur la passerelle.
- Jusqu'à 32 nœuds par bus avec des transceivers standards (plus avec des 1/8 de charge), environ 1 200 m à 9 600 baud.
- Vitesse par défaut : **19 200 baud, 8N1** **[à valider]**.

## 3. Protocole sur le bus : Modbus RTU

On utilise Modbus RTU plutôt qu'un protocole maison : il est standard, avec CRC, des bibliothèques existent des deux côtés, et on pourra brancher des modules du commerce.

- La passerelle est le seul maître. Elle interroge chaque nœud (polling) toutes les 100 à 500 ms.
- Adresses esclaves 1 à 247, réglées à la première configuration et stockées en EEPROM.
- Carte de registres commune à tous les nœuds :

| Registre | Type | Contenu |
|---|---|---|
| 0–1 | Input | Type de module, version du firmware |
| 2 | Input | Compteur d'erreurs / état |
| 10–29 | Coils | Sorties tout-ou-rien (relais) |
| 30–49 | Discrete inputs | Entrées (boutons, contacts) |
| 100–149 | Input registers | Mesures (température × 10, humidité, courant…) |
| 200–249 | Holding registers | Consignes (variateur 0–100 %, seuils) |
| 900 | Holding | Adresse Modbus (écriture = changement d'adresse) |

Le type de module (registre 0) permet au hub d'afficher automatiquement les bons contrôles.

## 4. Protocole réseau : MQTT

Broker : intégré à l'application (aedes, port 1883 du PC) ou externe depuis 0.7.0 (ex. Mosquitto de Home Assistant sur Raspberry Pi, avec utilisateur et mot de passe). En mode externe l'application est un simple client et ne s'annonce plus en mDNS ; le serveur OTA (port 8070) reste sur le PC. Messages en JSON.

Arborescence des topics, avec `site` = la maison et `device` = l'identifiant de la carte (adresse MAC) :

| Topic | Sens | Contenu |
|---|---|---|
| `dash/{site}/{device}/status` | carte → hub | `online` / `offline` (message de dernière volonté, retenu) |
| `dash/{site}/{device}/info` | carte → hub | type, firmware, IP, liaison, nœuds RS485 vus (retenu) |
| `dash/{site}/{device}/state` | carte → hub | état des entrées/sorties de la carte |
| `dash/{site}/{device}/node/{addr}/state` | passerelle → hub | état d'un nœud RS485 |
| `dash/{site}/{device}/cmd` | hub → carte | commande (`{"out":1,"value":true}`) |
| `dash/{site}/{device}/node/{addr}/cmd` | hub → passerelle | commande vers un nœud RS485 |
| `dash/{site}/{device}/config` | hub → carte | configuration (nom, polling, nœuds attendus) |
| `dash/{site}/{device}/ota` | hub → carte | URL et somme de contrôle d'un nouveau firmware |
| `homeassistant/{switch,binary_sensor,sensor,button}/{device}/{objet}/config` | carte → Home Assistant | découverte MQTT (retenu) : relais `out0…`, entrées `in0…`, `rssi`, `restart`. Désactivable par `{"ha":{"discovery":false}}` sur `config` |
| `homeassistant/status` | Home Assistant → carte | `online` au démarrage de Home Assistant : la carte se réannonce |

## 5. Mise en service d'une carte

1. **Premier flash par USB** depuis l'application : navigateur Chrome/Edge via Web Serial (esptool-js, ESP Web Tools), ou via `esptool` dans l'application de bureau.
2. **Configuration du Wi-Fi** : portail captif (implémenté dans le firmware), puis plus tard le protocole *Improv Wi-Fi* sur le port série juste après le flash. Portail captif (point d'accès `DashEsp32-XXXX` au premier démarrage). Les cartes Ethernet sautent cette étape.
3. **Découverte** : la carte s'annonce en mDNS (`_dashesp32._tcp`) et se connecte au broker du hub. Elle apparaît dans l'application.
4. **Mises à jour suivantes** par OTA : le hub publie l'URL du firmware sur `.../ota`, la carte le télécharge en HTTP, vérifie l'image (MD5 si fourni) et redémarre sur la nouvelle partition. La vérification SHA-256 et la signature viendront ensuite.

Pour les Arduino : flash par USB avec `avrdude` depuis l'application de bureau dans un premier temps. Le flash à travers la passerelle et le bus RS485 (bootloader dédié) est prévu à l'étape 4.

## 6. Programmes prédéfinis

Un catalogue dans `firmware/catalog/`, un dossier par programme, avec un manifeste :

```json
{
  "id": "relais-4",
  "nom": "Module 4 relais",
  "cibles": ["esp32", "nano"],
  "version": "1.0.0",
  "fichiers": { "esp32": "relais-4-esp32.bin", "nano": "relais-4-nano.hex" },
  "sha256": { "esp32": "…", "nano": "…" },
  "parametres": [{ "cle": "nb_relais", "type": "int", "defaut": 4 }]
}
```

Les programmes sont compilés par la CI (GitHub Actions + PlatformIO) et publiés comme artefacts de release. Les paramètres sont envoyés après le flash par `.../config`, ce qui évite de recompiler pour chaque client.

Premier catalogue proposé **[à valider]** : passerelle RS485, 4 relais, entrées boutons, température/humidité (DHT22 ou SHT31), variateur.

## 7. Application

Décision du 28/11/2026 : **une seule application de bureau** (Windows et Linux) qui fait tout, sur le modèle de l'IDE Arduino. Les versions web et mobile sont reportées. L'utilisateur ne compile rien.

- **Electron + TypeScript + React**, dans `app/`.
- **Broker MQTT intégré** (aedes) sur le port 1883 : le PC qui lance l'application est le hub.
- **Flash USB** avec esptool-js (Web Serial dans Electron). Les programmes prédéfinis sont compilés par la CI et intégrés à l'installateur (`resources/firmware/catalog.json`). Pour l'ESP32, la CI fusionne bootloader, partitions et application en une image flashée à l'adresse 0.
- **Configuration Wi-Fi par USB** juste après le flash : l'application envoie une ligne JSON `{"cmd":"setup",...}` au firmware, qui répond `DASH {...}`. Le portail captif reste disponible en secours.
- **Mises à jour OTA** : l'application sert les firmwares en HTTP sur le port 8070 et envoie l'URL à la carte.
- **Installateurs** NSIS (Windows) et AppImage (Linux), produits par GitHub Actions et publiés en release sur chaque tag `v*`.

Plus tard : la même interface pourra être servie en web, puis empaquetée pour le mobile.

## 8. Local et cloud

- **Local** : tout fonctionne sans Internet. L'application parle au hub, le hub au broker local.
- **Cloud (étape 4)** : le broker local se relie par un pont MQTT chiffré (TLS) à un broker cloud. L'interface distante passe par une API cloud avec comptes utilisateurs. Aucun port à ouvrir sur la box.

## 9. Sécurité

- Identifiants MQTT propres à chaque carte, générés à la mise en service.
- TLS obligatoire pour tout ce qui sort de la maison.
- Firmwares vérifiés par SHA-256 avant installation, signature prévue plus tard.
- Portail captif actif seulement tant que la carte n'est pas configurée, ou après un appui long sur le bouton de réinitialisation.

## 10. Questions ouvertes

1. Quels modules en premier dans le catalogue ?
2. Le hub tourne-t-il sur un PC ou sur un Raspberry Pi ?
3. Quel hébergement pour le cloud (VPS, service MQTT géré) ?
4. Quelles broches du JC3248W535 sont libres pour le transceiver RS485 (à vérifier sur le schéma de la carte) ?

## 11. Étape suivante

Étape 3 (en cours) : application de bureau `app/`. Ensuite : firmware des nœuds Arduino, puis web, mobile et cloud.
