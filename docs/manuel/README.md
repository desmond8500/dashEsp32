# MMS-DASH — Manuel de mise en service des cartes DashEsp32

| | |
|---|---|
| **Référence** | MMS-DASH |
| **Révision** | 1 |
| **Date de révision** | 28/11/2026 |
| **Applicabilité** | Application DashEsp32 **0.4.5** · firmware dash-node **0.4.5** |
| **Matériel couvert** | JC3248W535 (ESP32-S3), ESP-12F / ESP8266MOD (ESP8266) |
| **Matériel réservé** | WT32-ETH01, Arduino Nano / Pro Mini sur RS485 (chapitres réservés) |

Ce manuel décrit, à la manière d'un manuel de maintenance aéronautique, comment préparer le PC, installer le programme sur une carte, la configurer, la mettre en service, l'exploiter et la dépanner. Il est révisé à chaque nouvelle version de l'application ou du firmware (voir [Processus de révision](PROCESSUS-REVISION.md)).

> **AVERTISSEMENT**
> Ce manuel ne s'applique qu'aux versions indiquées en *Applicabilité*. Avec une autre version de l'application, vérifiez d'abord que vous lisez la révision correspondante (registre ci-dessous).

---

## Registre des révisions

| Rév. | Date | Applicabilité | Motif | Chapitres touchés |
|---|---|---|---|---|
| 1 | 28/11/2026 | 0.4.5 | Édition initiale. Intègre les retours du premier essai sur JC3248W535 (BOOT au branchement, portail Wi-Fi sur mobile, IP du PC, pare-feu, « Hub absent », Diagnostiquer). | Tous |

## Points saillants de la révision (Highlights)

Révision 1 : édition initiale, pas de barre de révision.

## Liste des pages en vigueur (LEP)

| Chapitre | Fichier | Rév. | Date |
|---|---|---|---|
| Page de garde, registre, LEP | [README.md](README.md) | 1 | 28/11/2026 |
| 00 Généralités et conventions | [00-generalites.md](00-generalites.md) | 1 | 28/11/2026 |
| 01 Description du système | [01-description-systeme.md](01-description-systeme.md) | 1 | 28/11/2026 |
| 10 Préparation du poste (PC hub) | [10-preparation-poste.md](10-preparation-poste.md) | 1 | 28/11/2026 |
| 20 Carte JC3248W535 | [20-jc3248w535.md](20-jc3248w535.md) | 1 | 28/11/2026 |
| 21 Module ESP-12F / ESP8266MOD | [21-esp8266.md](21-esp8266.md) | 1 | 28/11/2026 |
| 22 WT32-ETH01 (réservé) | [22-wt32-eth01.md](22-wt32-eth01.md) | 1 | 28/11/2026 |
| 23 Nœuds Arduino RS485 (réservé) | [23-arduino-rs485.md](23-arduino-rs485.md) | 1 | 28/11/2026 |
| 30 Exploitation | [30-exploitation.md](30-exploitation.md) | 1 | 28/11/2026 |
| 40 Maintenance et mises à jour | [40-maintenance.md](40-maintenance.md) | 1 | 28/11/2026 |
| 50 Dépannage | [50-depannage.md](50-depannage.md) | 1 | 28/11/2026 |
| 90 Check-lists de mise en service | [90-checklists.md](90-checklists.md) | 1 | 28/11/2026 |
| Processus de révision | [PROCESSUS-REVISION.md](PROCESSUS-REVISION.md) | 1 | 28/11/2026 |

## Comment utiliser ce manuel

1. Première fois : lire le chapitre [00](00-generalites.md) (conventions), puis faire le chapitre [10](10-preparation-poste.md) une seule fois par PC.
2. Pour chaque carte : suivre son chapitre (20 ou 21), en cochant la check-list correspondante du chapitre [90](90-checklists.md).
3. En cas d'écart : chapitre [50 Dépannage](50-depannage.md), en partant du symptôme observé.
