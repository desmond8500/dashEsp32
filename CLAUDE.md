# Règles du dépôt DashEsp32

- Langue : français (code commenté, docs, messages de commit).
- Push direct sur `main` autorisé. Chaque version publiée : même numéro dans `app/package.json`, `app/resources/firmware/catalog.json` (version + programme) et `DASH_FW_VERSION` (`firmware/dash-node/platformio.ini`).
- **Manuel `docs/manuel/` (MMS-DASH)** : chaque changement de version qui touche une procédure, un libellé de l'application, un message de la carte ou de l'écran, une broche, un port ou un réglage doit s'accompagner, dans le même push, d'une révision du manuel selon `docs/manuel/PROCESSUS-REVISION.md` (marques ▌R, en-têtes, registre des révisions, points saillants, LEP, Applicabilité = nouvelle version). Sans changement visible : révision minimale (Applicabilité + ligne au registre). La CI avertit si l'Applicabilité ne correspond pas à `app/package.json`.
