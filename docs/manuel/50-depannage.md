# Chapitre 50 — Dépannage

`MMS-DASH · Rév. 9 · 28/11/2026 · Applicabilité 0.7.0`

Partir du **symptôme observé**, appliquer les actions dans l'ordre et revérifier après chacune. Ne passer à l'action suivante que si le symptôme persiste.

## 50-1 Index des symptômes

| Code | Symptôme | Section |
|---|---|---|
| S-01 | La carte n'apparaît pas dans la liste des ports USB | 50-2 |
| S-02 | Le flash ne démarre pas ou échoue | 50-2 |
| S-03 | JC3248W535 : redémarre en boucle, « rst:0x7 TG0WDT_SYS_RST … ets_loader.c 78 » au moniteur série | 50-2 |
| S-13 | « Impossible d'ouvrir le port USB : il est occupé ou le pilote ne répond pas » (avant 0.5.2 : « Failed to execute 'open' on 'SerialPort': Failed to open serial port. ») | 50-2 |
| S-04 | « La carte n'a rien envoyé du tout » après le flash | 50-3 |
| S-05 | « La carte envoie des messages mais ne répond pas à la configuration » | 50-3 |
| S-06 | Écran `Portail DashEsp32-…` ou `Wi-Fi deconnecte` après configuration | 50-4 |
| S-07 | Écran **`Hub absent`** (carte sur le Wi-Fi, mais n'atteint pas le PC) | 50-5 |
| S-08 | Carte absente de « Appareils » alors que tout semble bon | 50-5 |
| S-09 | Texte rouge dans l'en-tête à la place de « Serveur : … » | 50-6 |
| S-10 | « Mode sans écran » ou « Dernier redémarrage : plantage / watchdog / tension trop basse » | 50-7 |
| S-11 | Mise à jour OTA « failed » | 50-8 |
| S-12 | « Ce programme n'est pas inclus dans cette version de l'application » | 50-8 |
| S-14 | Le module n'apparaît pas dans Home Assistant, ou ses entités sont « Indisponible » | 50-10 |
| ▌R S-15 | En-tête « Serveur MQTT externe » en rouge, ou « Tester » échoue (30-6-2) | 50-11 |

## 50-2 Liaison USB et flash (S-01, S-02, S-03, S-13)

| Cause probable | Action |
|---|---|
| Câble de charge seule | Changer de câble (câble de données) |
| Linux : pas d'accès aux ports | 10-2-1 étape 3 (groupe `dialout`, puis se reconnecter) |
| Windows : pilote CH340/CP2102 absent (ESP8266) | Installer le pilote du fabricant de l'adaptateur |
| Carte pas en mode programmation | JC3248W535 : maintenir **BOOT** en branchant (20-3-1 NOTE étape 6). ESP8266 nu : GPIO0 à GND puis RESET |
| Port occupé par le moniteur série | **« Déconnecter »** dans « Moniteur série » |
| ESP8266 : alimentation insuffisante | Régulateur 3,3 V séparé (21-2-1 NOTE) |
| S-03 : image de programme ancienne (< 0.4.1) | Mettre l'application à jour (40-2-1) et réinstaller le programme |
| S-13 : port déjà utilisé par un autre programme (IDE Arduino et son moniteur série, autre fenêtre DashEsp32, PuTTY…) | Fermer ce programme, puis réessayer |
| S-13 : port bloqué après un plantage ou une déconnexion | Débrancher la carte, attendre 5 s, la rebrancher, réessayer |
| S-13 : Windows, pilote CP210x (ESP32 DevKit) ou CH340 (ESP8266) défaillant | Réinstaller le pilote du fabricant de l'adaptateur, puis redémarrer le PC |
| S-13 : Linux, pas d'accès au port | 10-2-1 étape 3 (groupe `dialout`) |

## 50-3 Configuration USB après le flash (S-04, S-05)

| Cause probable | Action |
|---|---|
| S-04 : carte restée en mode programmation | Relâcher BOOT / retirer GPIO0 de GND, appuyer sur RST ou débrancher/rebrancher, puis **« Réessayer la configuration »** |
| S-04 : mauvais port choisi | **« Réessayer la configuration »** en choisissant l'autre port |
| S-05 : la carte n'a pas le programme DashEsp32 | Recommencer avec **« Installer le programme »** coché |
| La configuration USB échoue encore | Configurer par le portail : 20-4-2 / 21-4-2 |

> **NOTE**
> Retour terrain du 28/11/2026 (application 0.4.4) : la configuration USB échouait alors que le portail sur téléphone fonctionnait. La 0.4.5 enregistre correctement le Wi-Fi reçu par USB (correctif à confirmer sur carte). En cas de doute, le portail reste la méthode de secours sûre.

## 50-4 Wi-Fi (S-06)

| Cause probable | Action |
|---|---|
| Wi-Fi en 5 GHz | Utiliser le 2,4 GHz (10-5-1) |
| Nom ou mot de passe erroné (majuscules, espaces) | Reconfigurer (40-5 ou portail) |
| Carte trop loin de la box (signal « très faible ») | Rapprocher la carte ou ajouter un répéteur |
| Après 20 s d'échec, la carte ouvre son portail : c'est normal | Configurer par le portail 20-4-2 / 21-4-2 |

## 50-5 Hub absent (S-07, S-08)

**Première action, toujours :** brancher la carte en USB, **« Moniteur série »** → **« Connecter »** → **« Diagnostiquer »**, puis suivre le premier constat ✗ :

| Constat du diagnostic | Cause | Action |
|---|---|---|
| « Le programme de la carte est trop ancien pour le diagnostic » | Programme < 0.4.4 | Réinstaller le programme (20-3-1 / 21-3-1) |
| « La carte n'est pas connectée au Wi-Fi » | Voir 50-4 | 50-4 |
| « Ce PC n'a aucune adresse sur le réseau de la carte » | PC et carte sur deux réseaux différents (box et répéteur séparés, réseau invité, PC en partage de connexion) | Mettre le PC sur le même Wi-Fi que la carte |
| « La carte n'a pas d'adresse de hub » / « … n'est pas celle de ce PC » / « … n'est pas sur le réseau de la carte » | L'adresse du PC a changé ou une mauvaise adresse a été saisie | Cliquer **« Envoyer l'adresse de ce PC »**, relancer le diagnostic après 15 s. Réserver une IP fixe pour le PC (10-4-1 NOTE) |
| « … le pare-feu Windows n'autorise pas encore DashEsp32 » | Pare-feu Windows | **« Autoriser dans le pare-feu »** (10-3-1), relancer le diagnostic |
| « … n'aboutissent pas, alors que le pare-feu autorise DashEsp32 » | Autre pare-feu / antivirus, ou Wi-Fi qui isole les appareils | Exception dans l'antivirus pour les ports 1883 et 8070 ; désactiver l'isolation AP de la box ; ne pas utiliser de réseau invité ni de partage de connexion |
| « … rien n'écoute sur le port MQTT » | Le serveur MQTT de l'application ne tourne pas | Voir 50-6 ; redémarrer l'application |
| ✓ « Connectée au hub … Tout fonctionne » mais carte absente de la liste | Site différent | Vérifier que le **Site** est `maison` sur toutes les cartes |

## 50-6 Serveur MQTT (S-09)

| Cause probable | Action |
|---|---|
| « Le port 1883 est déjà utilisé » : un autre broker MQTT (Mosquitto…) tourne sur le PC | Arrêter l'autre broker (service Windows « Mosquitto Broker »), redémarrer l'application |
| Deux instances de DashEsp32 ouvertes | Fermer l'une des deux |

## 50-7 Redémarrages (S-10)

| Message | Cause probable | Action |
|---|---|---|
| « tension trop basse » | Alimentation trop faible, câble USB trop long ou hub USB non alimenté | Brancher directement sur le PC ou sur un chargeur 5 V ≥ 1 A ; ESP8266 : régulateur séparé |
| « plantage », « watchdog » | Défaut du programme | Noter le message, mettre à jour le programme (40-3-1), signaler le défaut |
| « Mode sans écran » (JC3248W535) | Deux plantages de suite au démarrage ; l'écran n'est pas démarré pour garder la carte joignable | Mettre à jour le programme ; le mode s'efface après un démarrage stable de 30 s sans plantage |

## 50-8 Mises à jour (S-11, S-12)

| Cause probable | Action |
|---|---|
| S-11 : la carte n'atteint pas le port 8070 du PC | Même traitement que S-07 (pare-feu) |
| S-11 : « failed Server Did Not Report Size » (application 0.5.0 ou antérieure) | Mettre l'application à jour en 0.5.1 ou plus (40-2), puis refaire 40-3-1 |
| S-11 : coupure pendant le téléchargement | Refaire 40-3-1, ou réinstaller par USB |
| S-12 : application de développement sans programmes compilés | Installer l'application publiée dans les Releases (10-2-1) |

## 50-9 Comptes rendus d'anomalie

Pour toute anomalie non résolue, noter : date, version de l'application et du programme, type de carte et identifiant `dash-xxxxxx`, symptôme (code S-xx), résultat du **« Diagnostiquer »**, et les dernières lignes du moniteur série. Ces informations alimentent la révision suivante du manuel.

## 50-10 Home Assistant (S-14)

**Première action :** lire la ligne « Home Assistant : … » de la fiche (30-2) et l'en-tête de l'application.

| Cause probable | Action |
|---|---|
| En-tête « Home Assistant non connecté » | Intégration MQTT absente de Home Assistant, ou reliée à Mosquitto au lieu de l'application : 30-5-1 étapes 2 à 5. Retour terrain du 28/11/2026 : cause réelle des modules « annoncée » mais absents de Home Assistant |
| Programme de la carte antérieur à 0.6.0 (fiche : « non pris en charge par ce programme ») | Mettre la carte à jour (40-3-1). Retour terrain du 28/11/2026 : seul le DevKit, installé directement en 0.6.0, apparaissait |
| Fiche « pas encore annoncée » après 1 minute, moniteur série « Home Assistant : échec de l'annonce … » | Redémarrer la carte. Si le message revient, faire un compte rendu (50-9) |
| L'intégration MQTT de Home Assistant vise un autre serveur | Refaire 30-5-1 étape 4 avec l'adresse affichée dans « Serveur : *IP* » |
| Application DashEsp32 fermée ou PC éteint (entités « Indisponible ») | Démarrer l'application sur le PC hub (30-5 AVERTISSEMENT) |
| Home Assistant n'atteint pas le port 1883 du PC | Pare-feu Windows : 10-3-1 |
| Option décochée dans « Réglages » | 30-5-2 |
| Découverte désactivée dans Home Assistant, ou préfixe différent de `homeassistant` | Intégration MQTT → « Configurer » → options : cocher « Activer la découverte », préfixe `homeassistant` |
| Un relais ou une entrée manque | Déclarer la broche dans « Réglages » (30-2). Au plus 8 relais et 8 entrées sont annoncés |

## ▌R 50-11 Serveur MQTT externe (S-15)

| Message | Cause probable | Action |
|---|---|---|
| ▌R « Le serveur MQTT *adresse* refuse l'utilisateur ou le mot de passe » | Mauvais identifiants, ou personne Home Assistant sans « Autoriser la personne à se connecter » | Vérifier 30-6-1 étape 2, ressaisir le mot de passe dans « Serveur MQTT » |
| ▌R « Rien n'écoute sur *adresse*:1883 (Mosquitto est-il démarré ?) » | Module complémentaire Mosquitto arrêté ou non installé | 30-6-1 étape 1 |
| ▌R « *adresse* ne répond pas (mauvaise adresse ou appareil éteint) » | Mauvaise IP, Raspberry Pi éteint ou sur un autre réseau | Vérifier l'IP (30-6-1 étape 4) et que le PC est sur le même réseau |
| ▌R « Adresse *adresse* introuvable » | Nom (ex. `homeassistant.local`) non résolu par le PC | Saisir l'adresse IP à la place du nom |
| ▌R Diagnostic : « La carte vise …, pas le serveur externe … » | Carte hors ligne pendant la bascule | **« Envoyer le serveur externe »** (30-6-2 NOTE) |
| ▌R Diagnostic : « Le serveur … refuse l'utilisateur ou le mot de passe de la carte » | Identifiants changés depuis la bascule | Corriger dans « Serveur MQTT », puis **« Envoyer le serveur externe »** |
