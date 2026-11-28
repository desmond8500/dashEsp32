# Chapitre 10 — Préparation du poste (PC hub)

`MMS-DASH · Rév. 2 · 28/11/2026 · Applicabilité 0.5.0`

À faire **une seule fois par PC**. Check-list associée : [90-1](90-checklists.md#90-1-préparation-du-poste).

## 10-1 Conditions préalables

- PC Windows 10/11 ou Linux, sur le **même Wi-Fi** que celui où les cartes travailleront (ou relié par câble à la même box).
- Accès Internet pour télécharger l'application et ses mises à jour.
- Un câble USB **de données** (pas un câble de charge seule).

## 10-2 Procédure 10-2-1 : installer l'application

**Windows**

1. ▌R Ouvrir la page [Releases](https://github.com/desmond8500/dashesp32/releases) et télécharger `DashEsp32-Setup-0.5.0.exe` (ou la version la plus récente).
2. Lancer l'installateur. Si Windows SmartScreen bloque, cliquer **« Informations complémentaires »** puis **« Exécuter quand même »**.
3. ▌R Lancer DashEsp32. **→ vérifier** : l'en-tête affiche « Serveur : *adresse IP* · MQTT 1883 » et « Programmes v0.5.0 ».

**Linux**

1. ▌R Télécharger `DashEsp32-0.5.0.AppImage`.
2. Rendre le fichier exécutable : `chmod +x DashEsp32-*.AppImage`.
3. Donner l'accès aux ports USB : `sudo usermod -aG dialout $USER`, puis **fermer la session et se reconnecter**.
4. Lancer l'AppImage. **→ vérifier** : même résultat qu'à l'étape 3 Windows.

> **NOTE**
> Une fois installée, l'application se met à jour seule (chapitre [40](40-maintenance.md)). Il n'est pas nécessaire de la réinstaller à chaque version.

## 10-3 Procédure 10-3-1 : autoriser l'application dans le pare-feu (Windows)

> **ATTENTION**
> Sans cette autorisation, les cartes se connectent au Wi-Fi mais n'atteignent pas le PC : l'écran de la JC3248W535 affiche « Hub absent ».

1. Au premier lancement, si Windows propose d'autoriser DashEsp32, cocher **réseaux privés et publics**, puis **« Autoriser »**.
2. Si un **bandeau orange** apparaît sous l'en-tête (« Le pare-feu Windows peut empêcher les cartes de joindre ce PC »), cliquer **« Autoriser DashEsp32 dans le pare-feu »**.
3. Confirmer la fenêtre d'administration de Windows (Oui). **→ vérifier** : le bandeau orange disparaît.

> **NOTE**
> Un antivirus avec son propre pare-feu (Avast, Kaspersky, Norton…) peut aussi bloquer les ports 1883 et 8070. Y ajouter une exception pour DashEsp32 si le diagnostic l'indique.

## 10-4 Procédure 10-4-1 : relever l'adresse IP du PC

L'application choisit d'elle-même l'adresse la plus probable, mais il faut la connaître pour le portail Wi-Fi (procédure 20-4-2 / 21-4-2).

1. **Windows** : ouvrir l'invite de commandes, taper `ipconfig`. Relever « **Adresse IPv4** » de la carte « **Carte réseau sans fil Wi-Fi** » (ou « Ethernet » si le PC est câblé). Exemple : `192.168.1.25`.
   **Linux** : `hostname -I` ou `ip -4 addr`.
2. Comparer avec l'adresse affichée dans l'en-tête de l'application (« Serveur : … »). **→ vérifier** : l'adresse relevée y figure.
3. Noter l'adresse : ______________________

> **ATTENTION**
> Ne pas utiliser une adresse de carte virtuelle (vEthernet, WSL, VirtualBox, VMware, Docker, Tailscale) ni une adresse en `169.254.x.x`. Les cartes ne peuvent pas les joindre. L'application les signale « virtuelle ».

> **NOTE**
> L'adresse du PC peut changer après un redémarrage de la box. Pour l'éviter, réserver une adresse fixe (bail DHCP statique) pour le PC dans l'interface de la box. Les cartes savent aussi retrouver le hub par mDNS après 3 échecs de connexion.

## 10-5 Procédure 10-5-1 : vérifier le Wi-Fi

1. Vérifier que le Wi-Fi utilisé par les cartes est en **2,4 GHz**. Les ESP8266 et ESP32-S3 ne voient pas le 5 GHz.
2. Si la box diffuse un seul nom pour 2,4 et 5 GHz et que la carte n'arrive pas à se connecter, activer un nom séparé pour le 2,4 GHz.
3. Ne pas utiliser un **réseau invité**, ni le **partage de connexion d'un téléphone**, ni une box avec l'option « isolation AP / isolation des clients » : les appareils ne s'y voient pas entre eux.
4. Noter le nom du Wi-Fi (respecter majuscules et espaces) et son mot de passe.

## 10-6 Procédure 10-6-1 : créer un profil d'installation (recommandé)

Un profil retient la carte, le programme, le Wi-Fi (nom et mot de passe) et le site, pour les recharger en un clic.

1. Onglet **« Installer une carte »**, cadre **« Profil enregistré »**.
2. Remplir les cadres **« 1. La carte »** et **« 2. Le réseau »** (voir chapitres 20 et 21).
3. Saisir un nom de profil, par exemple `Maison - JC3248`, cliquer **« Enregistrer »**. **→ vérifier** : message « Profil « … » enregistré ».

> **NOTE**
> Le mot de passe est chiffré par le système. Si l'application affiche qu'elle ne peut pas le chiffrer (certains Linux sans trousseau), il est enregistré en clair sur ce PC.
