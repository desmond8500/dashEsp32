# Chapitre 00 — Généralités et conventions

`MMS-DASH · Rév. 1 · 28/11/2026 · Applicabilité 0.4.5`

## 00-1 Objet

Ce manuel donne les procédures pour mettre en service les cartes DashEsp32 avec l'application de bureau du même nom : installation du programme (flash), configuration du Wi-Fi et du hub, vérifications, exploitation courante, maintenance et dépannage.

## 00-2 Mentions de sécurité

Les procédures utilisent trois niveaux de mention, toujours placés **avant** l'étape concernée :

> **AVERTISSEMENT**
> Risque pour les personnes (électrocution, incendie). Ne pas passer outre.

> **ATTENTION**
> Risque de détruire ou d'endommager le matériel, ou de perdre la configuration.

> **NOTE**
> Information utile pour réussir l'étape.

## 00-3 Présentation des procédures

- Chaque procédure porte un numéro `chapitre-section-procédure` (exemple : **20-3-1**).
- Chaque procédure commence par : *conditions préalables*, *matériel nécessaire*, puis des étapes numérotées. On exécute les étapes dans l'ordre, une seule action par étape.
- Une étape qui se termine par **→ vérifier** contient un résultat attendu. Si le résultat n'est pas obtenu, s'arrêter et aller au chapitre 50 avec le symptôme.
- Les libellés de l'application sont écrits entre guillemets, en gras : **« Installer sur la carte »**.
- Les check-lists du chapitre 90 suivent le format *élément ........ état attendu*, à cocher une par une.

## 00-4 Barres de révision et en-têtes de page

- Chaque fichier commence par une ligne d'en-tête : référence, numéro de révision, date, applicabilité.
- Un passage modifié par la révision en cours est signalé en début de ligne par la marque **▌R** (l'équivalent Markdown de la barre de révision dans la marge). Les marques de la révision précédente sont retirées à chaque nouvelle révision.
- Une section supprimée est remplacée par la mention *« Supprimé en rév. N »* pendant une révision, puis disparaît.
- Le détail des changements est donné dans les *Points saillants* de la page de garde ([README](README.md)).

## 00-5 Abréviations

| Abréviation | Signification |
|---|---|
| AP | Point d'accès Wi-Fi (Access Point) |
| BOOT | Bouton relié à GPIO0. Maintenu au branchement : mode programmation. Maintenu 5 s en marche : remise à zéro |
| Flash | Écriture du programme dans la mémoire de la carte |
| GPIO | Broche d'entrée/sortie du microcontrôleur |
| Hub | Le PC qui fait tourner l'application DashEsp32 (serveur MQTT intégré) |
| LEP | Liste des pages en vigueur |
| mDNS | Découverte automatique sur le réseau local (`_dashesp32._tcp`) |
| MQTT | Protocole de messages entre les cartes et le hub (port 1883) |
| OTA | Mise à jour du programme par le Wi-Fi (Over The Air, port 8070) |
| Portail | Page de configuration servie par la carte sur son propre Wi-Fi `DashEsp32-xxxxxx` (192.168.4.1) |
| RS485 | Bus filaire vers les nœuds Arduino (Modbus RTU) |
| Site | Nom du lieu dans les topics MQTT, par défaut `maison` |

## 00-6 Identifiant d'une carte

Chaque carte a un identifiant `dash-xxxxxx` (les 6 derniers chiffres hexadécimaux de son adresse MAC). Le portail Wi-Fi porte le même suffixe : `DashEsp32-xxxxxx`. Notez-le sur une étiquette collée sur la carte.
