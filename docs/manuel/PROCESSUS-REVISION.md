# Processus de révision du manuel MMS-DASH

`MMS-DASH · Rév. 1 · 28/11/2026`

Le manuel suit le logiciel comme une documentation de maintenance aéronautique suit l'appareil : **chaque version publiée de l'application ou du firmware a une révision du manuel qui lui correspond**, et la page de garde dit toujours pour quelle version le manuel est valable.

## 1. Déclencheurs

Une révision est obligatoire quand :

1. le numéro de version change (`app/package.json`, `catalog.json`, `DASH_FW_VERSION`) et que le changement touche une procédure, un libellé de l'application, un message de la carte ou de l'écran, une broche, un port ou un réglage ;
2. un retour terrain révèle une erreur, une étape manquante ou un nouveau symptôme ;
3. une nouvelle carte est prise en charge (un chapitre réservé devient applicable).

Si une version ne change rien pour l'utilisateur, on fait quand même une révision minimale : nouvelle *Applicabilité*, ligne au registre « Aucun changement de procédure ».

## 2. Étapes d'une révision

1. **Relire le changement** dans le code (commits depuis la dernière révision : `git log vA..HEAD`) et repérer les procédures touchées.
2. **Modifier les chapitres** concernés. Marquer chaque passage modifié par **▌R** en début de ligne. Retirer les marques **▌R** de la révision précédente.
3. **Mettre à jour l'en-tête** de chaque fichier modifié : numéro de révision, date, applicabilité.
4. **Page de garde ([README.md](README.md))** :
   - *Révision*, *Date de révision*, *Applicabilité* ;
   - nouvelle ligne au **registre des révisions** (numéro, date, version, motif, chapitres touchés) ;
   - **Points saillants** : une ligne par changement, avec le numéro de procédure ;
   - **LEP** : révision et date de chaque fichier.
5. **Vérifier** : liens entre chapitres, numéros de procédure, et que tous les libellés cités (« … ») existent dans l'application.
6. **Pousser avec la version** : même commit (ou même push sur `main`) que le changement de version, message du type `Manuel rév. N (0.x.y) : …`.

La CI (`.github/workflows/build.yml`, étape « Manuel à jour ») affiche un avertissement quand l'*Applicabilité* du manuel ne correspond pas à la version de `app/package.json`.

## 3. Numérotation

- Révisions numérotées 1, 2, 3… sans saut. Une révision ne couvre qu'une version.
- Procédures `chapitre-section-procédure`. Un numéro supprimé n'est **jamais réutilisé** pour autre chose.
- Codes de symptômes du chapitre 50 (`S-xx`) : même règle.
- Chapitres : 00 généralités, 01 système, 10 poste, 20–29 une carte par chapitre, 30 exploitation, 40 maintenance, 50 dépannage, 90 check-lists.

## 4. Retours terrain

Chaque compte rendu d'anomalie (50-9) est examiné à la révision suivante : correction de procédure, nouvelle NOTE / ATTENTION, ou nouveau symptôme au chapitre 50, avec la date du retour dans le motif du registre.
