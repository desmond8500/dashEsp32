# Chapitre 40 — Maintenance et mises à jour

`MMS-DASH · Rév. 2 · 28/11/2026 · Applicabilité 0.5.0`

## 40-1 Principe des versions

L'application, le programme des cartes et ce manuel portent **le même numéro de version** (actuellement ▌R 0.5.0). Après une mise à jour de l'application, lire les *Points saillants* de la révision du manuel correspondante ([README](README.md)).

## 40-2 Procédure 40-2-1 : mettre à jour l'application

L'application cherche les mises à jour au démarrage, puis toutes les 6 heures.

1. Pour forcer la recherche : cliquer **« Mises à jour »** dans l'en-tête.
2. **→ vérifier** : bandeau « Téléchargement de la nouvelle version… » puis « La version x.y.z de l'application est prête ».
3. Cliquer **« Redémarrer et installer »** (sinon elle s'installe à la fermeture).
4. **→ vérifier** : après redémarrage, l'en-tête affiche « Programmes v*x.y.z* » à la nouvelle version.

## 40-3 Procédure 40-3-1 : mettre à jour une carte par le Wi-Fi (OTA)

Conditions : carte **en ligne**, pare-feu autorisé (le port 8070 du PC doit être joignable).

1. Onglet **« Appareils »**. Les cartes en retard affichent **« Mettre à jour (v*x.y.z*) »**.
2. Cliquer ce bouton. **→ vérifier** : « Mise à jour envoyée, la carte va redémarrer ».

   > **ATTENTION**
   > Ne pas couper l'alimentation de la carte pendant la mise à jour (environ 1 minute).

3. **→ vérifier** : la carte repasse en ligne avec la nouvelle version. En cas d'échec, la ligne « Mise à jour : failed … » donne la cause ; la carte reste sur l'ancienne version et fonctionne. Refaire, ou réinstaller par USB (20-3-1 / 21-3-1).

## 40-4 Remise à zéro (retour configuration usine)

> **ATTENTION**
> La remise à zéro efface le Wi-Fi, l'adresse du hub, le nom, les broches et les nœuds RS485. Le programme reste installé. Le portail `DashEsp32-xxxxxx` s'ouvre ensuite.

### Procédure 40-4-1 : par le bouton BOOT

1. Carte **en fonctionnement** (démarrée depuis plus de quelques secondes).
2. Maintenir **BOOT** (ou relier GPIO0 à GND sur un module nu) pendant **plus de 5 secondes**.
3. **→ vérifier** : la carte redémarre et ouvre son portail (`Portail DashEsp32-xxxxxx` à l'écran, ou réseau visible sur le téléphone).
4. Reconfigurer : 20-3-1 en décochant **« Installer le programme »** (bouton **« Configurer la carte »**), ou portail 20-4-2 / 21-4-2.

### Procédure 40-4-2 : par l'USB

1. **« Moniteur série »**, 115200 bauds, **« Connecter »**.
2. Envoyer `{"cmd":"reset"}`.
3. **→ vérifier** comme en 40-4-1 étape 3.

## 40-5 Changer seulement le Wi-Fi d'une carte installée

1. **« Installer une carte »**, choisir la carte, **décocher « Installer le programme »**.
2. Saisir le nouveau Wi-Fi, brancher en USB, cliquer **« Configurer la carte »**.
3. **→ vérifier** : la carte réapparaît en ligne dans **« Appareils »**.

## 40-6 Retirer une carte

1. Débrancher la carte. **→ vérifier** : point gris dans **« Appareils »**.
2. Cliquer **« Oublier »**.
