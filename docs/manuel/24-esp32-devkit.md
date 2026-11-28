# Chapitre 24 — Carte ESP32 DevKit V1 (ESP32-WROOM-32)

`MMS-DASH · Rév. 2 · 28/11/2026 · Applicabilité 0.5.0`

▌R Chapitre nouveau en révision 2.

Check-list associée : [90-5](90-checklists.md#90-5-mise-en-service-esp32-devkit-v1).

## 24-1 Description

- ESP32 classique (module ESP32-WROOM-32), 4 Mo de flash, Wi-Fi 2,4 GHz seulement. Pas d'écran.
- Liaison USB : **puce USB-série intégrée** (CP2102 ou CH340 selon le fabricant) sur le port micro-USB ou USB-C de la carte.
- Boutons : **BOOT** (GPIO0) et **EN** (redémarrage).
- LED bleue sur GPIO2 (non utilisée par le programme).
- Rôle : module Wi-Fi autonome (relais, boutons) **ou** passerelle RS485 vers les nœuds Arduino.

> **AVERTISSEMENT**
> Un module relais branché sur le secteur 230 V est dangereux. Faire la mise en service **hors tension secteur**, module relais débranché du 230 V.

> **ATTENTION**
> Les broches de l'ESP32 fonctionnent en **3,3 V**. Ne jamais appliquer 5 V sur une broche d'entrée. La broche VIN accepte 5 V (alimentation seulement).

## 24-2 Conditions préalables

- Chapitre 10 terminé (application installée, pare-feu autorisé, adresse IP du PC relevée).
- Câble USB de **données** (un câble de charge seul ne fait pas apparaître de port).
- Windows : pilote de la puce USB-série installé (CP210x ou CH340). Si aucun port n'apparaît à l'étape 6 de 24-3-1, voir le chapitre 50, symptôme S-01.
- Nom et mot de passe du Wi-Fi **2,4 GHz**.

## 24-3 Procédure 24-3-1 : installer le programme et configurer (USB)

1. Ouvrir l'onglet **« Installer une carte »**. Si un profil existe, le choisir dans **« Profil enregistré »**, puis vérifier que **Type de carte** vaut bien la DevKit (étape 2).
2. Cadre **« 1. La carte »** : **Type de carte** = « ESP32 DevKit V1 (ESP32-WROOM-32) », **Programme** = « Module de base (0.5.0) ». Laisser coché **« Installer le programme »**.
3. Cadre **« 2. Le réseau »** : comme en 20-3-1 étape 4 (Wi-Fi 2,4 GHz, nom de la carte, site `maison`, adresse du PC non virtuelle).
4. Optionnel : enregistrer ces réglages en profil (10-6-1).
5. Brancher la carte au PC en USB.
6. Cliquer **« Installer sur la carte »**, choisir le port de la carte (COMx « Silicon Labs CP210x » ou « USB-SERIAL CH340 » sous Windows, `/dev/ttyUSB0` sous Linux), valider.
7. **→ vérifier** : la barre de progression avance jusqu'à 100 %.

   > **NOTE**
   > Sur certaines DevKit, le flash ne démarre pas tout seul (« Failed to connect » ou attente sans progression). Relancer en **maintenant BOOT** appuyé pendant que l'application se connecte, et le relâcher dès que la progression commence.

8. L'application redémarre la carte et envoie la configuration (« Configuration en cours, la carte redémarre… », jusqu'à 30 s).
9. **→ vérifier** : message vert « Carte dash-xxxxxx prête ». Noter l'identifiant : ______________
10. Cliquer **« Voir les appareils »**. **→ vérifier** sous 30 s : la carte apparaît avec un point vert, « v0.5.0 » et son adresse IP.

> **NOTE**
> Si la carte ne se connecte pas au Wi-Fi en 20 s, elle ouvre son portail de secours : le réseau **`DashEsp32-xxxxxx`** apparaît sur le téléphone. Suivre alors 20-4-2, étapes 2 à 7 (pas d'écran sur cette carte : vérifier dans **« Appareils »**).

## 24-4 Procédure 24-4-1 : déclarer les relais et boutons

1. **« Appareils »** → carte → **« Réglages »**.
2. **Broches des sorties (relais)** : numéros GPIO séparés par des virgules, ex. `25, 26`.
3. **Broches des entrées (boutons)** : ex. `27`.
4. Cocher **« Relais actifs à l'état bas »** pour la plupart des modules relais du commerce.
5. **« Enregistrer »**. **→ vérifier** : boutons « Sortie 1 », « Entrée 1 » sur la fiche de la carte ; un clic sur « Sortie 1 » fait coller le relais.

| GPIO | Usage conseillé |
|---|---|
| 4, 13, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33 | Relais ou boutons : **à privilégier** |
| 34, 35, 36, 39 | Entrées seulement, **sans résistance de tirage interne** : prévoir une résistance de 10 kΩ vers 3,3 V |
| 16, 17 | Réservées au bus RS485 (24-5) |
| 0, 2, 5, 12, 15 | À éviter (broches de démarrage). GPIO0 sert au bouton de remise à zéro |
| 1, 3 | Non (liaison USB) |
| 6 à 11 | **Jamais** (mémoire flash) |

## 24-5 Passerelle RS485

| Signal | Broche DevKit | Transceiver (MAX3485 / SP3485, 3,3 V) |
|---|---|---|
| Réception | GPIO16 (RX2) | RO |
| Émission | GPIO17 (TX2) | DI |
| Direction | — | module à direction automatique, ou DE et RE reliés au circuit du module |
| Alimentation | 3V3 et GND | VCC et GND |

Vitesse du bus : 19 200 bauds, 8N1. Déclarer les adresses des nœuds dans **« Réglages »** → **« Adresses des nœuds RS485 »** (ex. `1, 2, 3`). Le câblage des nœuds Arduino sera décrit au chapitre 23.

> **ATTENTION**
> Utiliser un transceiver **3,3 V** (MAX3485, SP3485). Un MAX485 alimenté en 5 V renvoie du 5 V sur GPIO16.
