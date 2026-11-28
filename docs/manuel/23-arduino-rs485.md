# Chapitre 23 — Nœuds Arduino Nano / Pro Mini sur RS485 — RÉSERVÉ

`MMS-DASH · Rév. 1 · 28/11/2026 · Applicabilité 0.4.5`

**Statut : non applicable.** Le programme des nœuds Arduino (`firmware/arduino-node`) n'existe pas encore, et les broches RS485 de la JC3248W535 sont provisoires.

## 23-1 Règles de câblage du bus (pour préparation)

Ces règles, tirées de [docs/architecture.md](../architecture.md), serviront au chapitre complet :

- Transceiver côté passerelle (3,3 V) : MAX3485 ou SP3485. Côté Arduino (5 V) : MAX485.
- Topologie **en chaîne**, jamais en étoile. Câble paire torsadée : A, B et un GND commun.
- Résistance de terminaison 120 Ω **aux deux extrémités** du bus. Résistances de polarisation sur la passerelle.
- Jusqu'à 32 nœuds, environ 1 200 m à 9 600 bauds. Vitesse prévue : 19 200 bauds, 8N1.
- Chaque nœud a une adresse Modbus unique de 1 à 247, à déclarer dans les **« Réglages »** de la passerelle (**« Adresses des nœuds RS485 »**).

> **ATTENTION**
> Ne pas relier le bus à la JC3248W535 avant la révision du manuel qui confirmera ses broches RS485.
