# MMS-DASH — Manuel de mise en service des cartes DashEsp32

| | |
|---|---|
| **Référence** | MMS-DASH |
| **Révision** | 9 |
| **Date de révision** | 28/11/2026 |
| **Applicabilité** | Application DashEsp32 **0.7.0** · firmware dash-node **0.7.0** |
| **Matériel couvert** | JC3248W535 (ESP32-S3), ESP-12F / ESP8266MOD (ESP8266), ESP32 DevKit V1 (ESP32-WROOM-32) |
| **Matériel réservé** | WT32-ETH01, Arduino Nano / Pro Mini sur RS485 (chapitres réservés) |

Ce manuel décrit, à la manière d'un manuel de maintenance aéronautique, comment préparer le PC, installer le programme sur une carte, la configurer, la mettre en service, l'exploiter et la dépanner. Il est révisé à chaque nouvelle version de l'application ou du firmware (voir [Processus de révision](PROCESSUS-REVISION.md)).

> **AVERTISSEMENT**
> Ce manuel ne s'applique qu'aux versions indiquées en *Applicabilité*. Avec une autre version de l'application, vérifiez d'abord que vous lisez la révision correspondante (registre ci-dessous).

---

## Registre des révisions

| Rév. | Date | Applicabilité | Motif | Chapitres touchés |
|---|---|---|---|---|
| 9 | 28/11/2026 | 0.7.0 | Décision du 28/11/2026 : serveur MQTT externe (Mosquitto de Home Assistant sur Raspberry Pi). Nouveau bouton « Serveur MQTT », nouvel en-tête, nouveaux messages de connexion et de diagnostic. | 30, 50, page de garde |
| 8 | 28/11/2026 | 0.6.2 | Retour terrain du 28/11/2026 : intégration MQTT impossible à ajouter dans Home Assistant. Procédure 30-5-1 détaillée (Mosquitto à refuser, erreurs de connexion). Révision documentaire seule, sans changement de version. | 30, 50, page de garde |
| 7 | 28/11/2026 | 0.6.2 | Demande du 28/11/2026 : schéma des broches par module avec état en direct. Nouveau bouton « Schéma » et nouveaux messages de contrôle des broches. | 30, 50 (marques retirées), page de garde |
| 6 | 28/11/2026 | 0.6.1 | Retour terrain du 28/11/2026 : seul le DevKit apparaissait dans Home Assistant (autres cartes pas en 0.6.0). Nouveaux libellés « Home Assistant connecté / non connecté » et « Home Assistant : … » sur les fiches, nouveau message « Home Assistant : échec de l'annonce ». | 30, 50, page de garde |
| 5 | 28/11/2026 | 0.6.0 | Intégration à Home Assistant par découverte MQTT (demande du 28/11/2026). Nouvelle case « Visible dans Home Assistant » dans « Réglages », nouveau message « Home Assistant : module annoncé ». | 30, 50, page de garde |
| 4 | 28/11/2026 | 0.5.2 | Retour terrain du 28/11/2026 : moniteur série du DevKit, « Failed to open serial port ». Message d'erreur de l'application rendu explicite, nouveau symptôme S-13. | 50, page de garde |
| 3 | 28/11/2026 | 0.5.1 | Retour terrain du 28/11/2026 : mise à jour OTA de l'ESP8266 refusée (« Server Did Not Report Size »), corrigée dans l'application. Aucun changement de procédure. | 50, page de garde |
| 2 | 28/11/2026 | 0.5.0 | Prise en charge de la carte ESP32 DevKit V1. Libellé du programme « Module de base (0.5.0) ». | 01, 10, 20, 21, 24 (nouveau), 40, 90, page de garde |
| 1 | 28/11/2026 | 0.4.5 | Édition initiale. Intègre les retours du premier essai sur JC3248W535 (BOOT au branchement, portail Wi-Fi sur mobile, IP du PC, pare-feu, « Hub absent », Diagnostiquer). | Tous |

## Points saillants de la révision (Highlights)

Révision 9 :

- **30-1** : bouton « Serveur MQTT » et en-tête « Serveur MQTT externe : … ».
- **30-5** : deux montages pour Home Assistant ; le montage A (Mosquitto) est recommandé.
- **30-6** (nouveau) : serveur MQTT externe. Procédures 30-6-1 (préparer Mosquitto), 30-6-2 (basculer l'application et les cartes), 30-6-3 (revenir au serveur intégré).
- **50-1, 50-11** (nouveau) : symptôme S-15, serveur MQTT externe injoignable ou identifiants refusés.

## Liste des pages en vigueur (LEP)

| Chapitre | Fichier | Rév. | Date |
|---|---|---|---|
| Page de garde, registre, LEP | [README.md](README.md) | 9 | 28/11/2026 |
| 00 Généralités et conventions | [00-generalites.md](00-generalites.md) | 1 | 28/11/2026 |
| 01 Description du système | [01-description-systeme.md](01-description-systeme.md) | 2 | 28/11/2026 |
| 10 Préparation du poste (PC hub) | [10-preparation-poste.md](10-preparation-poste.md) | 2 | 28/11/2026 |
| 20 Carte JC3248W535 | [20-jc3248w535.md](20-jc3248w535.md) | 2 | 28/11/2026 |
| 21 Module ESP-12F / ESP8266MOD | [21-esp8266.md](21-esp8266.md) | 2 | 28/11/2026 |
| 22 WT32-ETH01 (réservé) | [22-wt32-eth01.md](22-wt32-eth01.md) | 1 | 28/11/2026 |
| 23 Nœuds Arduino RS485 (réservé) | [23-arduino-rs485.md](23-arduino-rs485.md) | 1 | 28/11/2026 |
| 24 Carte ESP32 DevKit V1 | [24-esp32-devkit.md](24-esp32-devkit.md) | 2 | 28/11/2026 |
| 30 Exploitation | [30-exploitation.md](30-exploitation.md) | 9 | 28/11/2026 |
| 40 Maintenance et mises à jour | [40-maintenance.md](40-maintenance.md) | 2 | 28/11/2026 |
| 50 Dépannage | [50-depannage.md](50-depannage.md) | 9 | 28/11/2026 |
| 90 Check-lists de mise en service | [90-checklists.md](90-checklists.md) | 2 | 28/11/2026 |
| Processus de révision | [PROCESSUS-REVISION.md](PROCESSUS-REVISION.md) | 1 | 28/11/2026 |

## Comment utiliser ce manuel

1. Première fois : lire le chapitre [00](00-generalites.md) (conventions), puis faire le chapitre [10](10-preparation-poste.md) une seule fois par PC.
2. Pour chaque carte : suivre son chapitre (20, 21 ou 24), en cochant la check-list correspondante du chapitre [90](90-checklists.md).
3. En cas d'écart : chapitre [50 Dépannage](50-depannage.md), en partant du symptôme observé.
