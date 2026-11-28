Application de bureau DashEsp32. Cette release est mise à jour automatiquement à chaque modification sur `main`.

**Installation**
- Windows : téléchargez `DashEsp32-Setup-x.y.z.exe` et lancez-le. Autorisez l'application dans le pare-feu au premier lancement.
- Linux : téléchargez `DashEsp32-x.y.z.AppImage`, puis rendez-le exécutable (`chmod +x`). Ajoutez votre utilisateur au groupe `dialout` pour l'accès USB.

**Mode d'emploi** : [manuel de mise en service des cartes](https://github.com/desmond8500/dashesp32/blob/main/docs/manuel/README.md) (check-lists et dépannage).

**Contenu**
- Installer une carte (ESP-12F / ESP8266MOD, JC3248W535) : flash du programme « Module de base » et configuration du Wi-Fi par USB.
- Appareils : état des cartes, relais et boutons, nœuds RS485, réglages, mises à jour à distance.
- Moniteur série.
- Serveur MQTT intégré (port 1883), serveur de mises à jour (port 8070).

Version de test : pas encore essayée sur de vraies cartes.
