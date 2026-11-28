# Chapitre 01 — Description du système

`MMS-DASH · Rév. 2 · 28/11/2026 · Applicabilité 0.5.0`

## 01-1 Vue d'ensemble

```
          Wi-Fi 2,4 GHz de la maison
   ┌──────────────┬──────────────┬─────────────┐
   │              │              │             │
 PC hub      JC3248W535      ESP-12F       ESP8266MOD
 (appli      passerelle +    module        module
 DashEsp32)  écran tactile   autonome      autonome
 MQTT 1883       │
 OTA 8070        │ RS485 (Modbus RTU) — rév. ultérieure
             Arduino Nano / Pro Mini
```

- Le **PC hub** fait tourner l'application DashEsp32. Elle contient le serveur MQTT (port **1883**, sans utilisateur ni mot de passe) et le serveur de mises à jour (port **8070**). Rien d'autre à installer.
- Chaque carte se connecte au Wi-Fi, puis au serveur MQTT du PC. Elle apparaît alors dans l'onglet **« Appareils »**.
- Le PC et les cartes doivent être sur **le même réseau local**.

## 01-2 Cartes couvertes

| Carte | Puce | Rôle | Liaison USB | Chapitre |
|---|---|---|---|---|
| JC3248W535 | ESP32-S3, 16 Mo flash, 8 Mo PSRAM, écran tactile 3,5" | Passerelle RS485 + panneau mural | USB natif de l'ESP32-S3 | [20](20-jc3248w535.md) |
| ESP-12F, ESP8266MOD | ESP8266, 4 Mo flash | Module Wi-Fi autonome (relais, boutons) | Adaptateur USB-série 3,3 V | [21](21-esp8266.md) |
| ▌R ESP32 DevKit V1 | ESP32 (ESP32-WROOM-32), 4 Mo flash | Module Wi-Fi autonome ou passerelle RS485 | Puce USB-série intégrée (CP2102 / CH340) | [24](24-esp32-devkit.md) |
| WT32-ETH01 | ESP32 + Ethernet | Passerelle Ethernet (prévu) | Adaptateur USB-série | [22](22-wt32-eth01.md) (réservé) |
| Arduino Nano / Pro Mini | ATmega328P | Nœud sur le bus RS485 (prévu) | USB / adaptateur | [23](23-arduino-rs485.md) (réservé) |

## 01-3 Programme des cartes

▌R Un seul programme pour l'instant : **« Module de base »** (dash-node), version 0.5.0. Il fournit :

- connexion Wi-Fi et MQTT, annonce mDNS ;
- sorties (relais) et entrées (boutons) sur les broches déclarées dans les réglages ;
- mises à jour OTA depuis l'application ;
- ▌R passerelle RS485 maître Modbus (ESP32-S3 et ESP32 DevKit) ;
- écran tactile (JC3248W535) : nom, état Wi-Fi, état du hub, un bouton par relais ;
- configuration par USB depuis l'application, et portail Wi-Fi de secours.

Les programmes sont déjà compilés et inclus dans l'application : l'utilisateur ne compile rien.

## 01-4 Cycle de vie d'une carte

```
Neuve ──flash USB──► Programme installé ──config USB ou portail──► Sur le Wi-Fi
                                                                       │
                     ◄──── remise à zéro (BOOT 5 s) ────               ▼
                                                              Connectée au hub
                                                              (visible dans Appareils)
                                                                       │
                                                         Réglages, pilotage, OTA
```
