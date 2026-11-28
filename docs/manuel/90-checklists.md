# Chapitre 90 — Check-lists de mise en service

`MMS-DASH · Rév. 2 · 28/11/2026 · Applicabilité 0.5.0`

Une check-list par opération. Lire chaque ligne, vérifier, cocher. Si une ligne n'est pas conforme : **s'arrêter** et aller à la procédure indiquée.

## 90-1 Préparation du poste

À faire une fois par PC.

- [ ] Application DashEsp32 installée, version ........ **0.4.5 ou plus** (10-2-1)
- [ ] Linux : utilisateur dans `dialout` ........ **FAIT, session rouverte**
- [ ] Windows : bandeau orange pare-feu ........ **ABSENT** (10-3-1)
- [ ] En-tête « Serveur : … · MQTT 1883 » ........ **AFFICHÉ, pas de texte rouge**
- [ ] Adresse IPv4 du PC relevée (`ipconfig`) ........ **PRÉSENTE dans l'en-tête, non virtuelle** (10-4-1)
- [ ] Wi-Fi des cartes ........ **2,4 GHz, pas invité, pas de partage de connexion** (10-5-1)
- [ ] PC sur ce même Wi-Fi ........ **VÉRIFIÉ**
- [ ] Profil d'installation ........ **ENREGISTRÉ** (10-6-1)

## 90-2 Mise en service JC3248W535

**Avant le branchement**

- [ ] Check-list 90-1 ........ **TERMINÉE**
- [ ] Câble USB-C ........ **DONNÉES**
- [ ] Aucun transceiver RS485 câblé ........ **VÉRIFIÉ** (20-2 ATTENTION)
- [ ] Type de carte ........ **JC3248W535**
- [ ] Programme ........ **Module de base, version de l'application**
- [ ] « Installer le programme » ........ **COCHÉ**
- [ ] Wi-Fi, mot de passe, nom de la carte ........ **SAISIS**
- [ ] Site ........ **maison**
- [ ] Adresse de ce PC ........ **= adresse relevée, non virtuelle**

**Installation**

- [ ] Flash ........ **100 %** (sinon : BOOT au branchement, 50-2)
- [ ] Message ........ **« Carte dash-xxxxxx prête »** — identifiant noté et étiqueté : __________

**Vérification**

- [ ] Écran, ligne Wi-Fi ........ **point vert, `Wi-Fi 192.168.x.y`**
- [ ] Écran, ligne hub ........ **point vert, `Hub <IP du PC>`** (sinon S-07)
- [ ] « Appareils » ........ **point vert, v = version de l'application**
- [ ] « Redémarrer » depuis l'application ........ **carte de retour en ligne < 1 min**
- [ ] Écran tactile ........ **réagit à l'endroit touché** (sinon 20-6)

**Si configuration USB en échec : portail (20-4-2)**

- [ ] Écran ........ **`Portail DashEsp32-xxxxxx`**
- [ ] Téléphone connecté à `DashEsp32-xxxxxx`, page 192.168.4.1 ........ **OUVERTE**
- [ ] Wi-Fi 2,4 GHz et mot de passe ........ **SAISIS**
- [ ] Site `maison` · Serveur MQTT = IPv4 du PC · Port `1883` ........ **SAISIS**
- [ ] Utilisateur et mot de passe MQTT ........ **VIDES**
- [ ] « Save », puis vérification ci-dessus ........ **CONFORME**

## 90-3 Mise en service ESP-12F / ESP8266MOD

**Avant le branchement**

- [ ] Check-list 90-1 ........ **TERMINÉE**
- [ ] Module relais ........ **DÉBRANCHÉ DU SECTEUR**
- [ ] Adaptateur USB-série ........ **RÉGLÉ SUR 3,3 V**
- [ ] Alimentation 3,3 V ≥ 500 mA ........ **VÉRIFIÉE** (21-2-1)
- [ ] Module nu : EN et RST à 3,3 V, GPIO15 à GND, TX/RX croisés ........ **VÉRIFIÉ**
- [ ] Type de carte ........ **ESP-12F / ESP8266MOD**
- [ ] Wi-Fi, mot de passe, nom, site `maison`, adresse du PC ........ **SAISIS**

**Installation**

- [ ] Module nu : GPIO0 à GND puis RESET ........ **FAIT**
- [ ] Flash ........ **100 %**
- [ ] Module nu : GPIO0 retiré de GND, RESET ........ **FAIT**
- [ ] Message ........ **« Carte dash-xxxxxx prête »** — identifiant noté et étiqueté : __________

**Vérification**

- [ ] « Appareils » ........ **point vert, v = version de l'application**
- [ ] Signal Wi-Fi ........ **bon ou excellent**
- [ ] Réglages : broches des relais / boutons ........ **DÉCLARÉES** (21-5-1)
- [ ] Clic « Sortie 1 » ........ **le relais colle et décolle**
- [ ] Appui sur le bouton câblé ........ **« Entrée 1 : active »**

## 90-5 Mise en service ESP32 DevKit V1

▌R Check-list nouvelle en révision 2.

**Avant le branchement**

- [ ] Check-list 90-1 ........ **TERMINÉE**
- [ ] Module relais ........ **DÉBRANCHÉ DU SECTEUR**
- [ ] Câble USB de données, pilote CP210x / CH340 ........ **VÉRIFIÉS**
- [ ] Type de carte ........ **ESP32 DevKit V1 (ESP32-WROOM-32)**
- [ ] Wi-Fi, mot de passe, nom, site `maison`, adresse du PC ........ **SAISIS**

**Installation**

- [ ] Flash ........ **100 %** (BOOT maintenu si besoin, 24-3-1 NOTE)
- [ ] Message ........ **« Carte dash-xxxxxx prête »** — identifiant noté et étiqueté : __________

**Vérification**

- [ ] « Appareils » ........ **point vert, v = version de l'application**
- [ ] Réglages : broches des relais / boutons ........ **DÉCLARÉES** (24-4-1)
- [ ] Clic « Sortie 1 » ........ **le relais colle et décolle**
- [ ] Passerelle RS485 : adresses des nœuds ........ **DÉCLARÉES** (24-5) ou sans objet

## 90-4 Après une mise à jour de l'application

- [ ] Points saillants de la nouvelle révision du manuel ........ **LUS**
- [ ] Chaque carte en ligne ........ **« Mettre à jour » fait** (40-3-1)
- [ ] Chaque carte ........ **en ligne à la nouvelle version**
