# Application DashEsp32

Application de bureau (Windows, Linux) pour installer, configurer et piloter les cartes.

- `src/main` : processus principal. Broker MQTT intégré (`hub.ts`), catalogue et serveur OTA (`firmware.ts`), choix du port USB.
- `src/preload` : pont sécurisé entre l'interface et le processus principal.
- `src/renderer` : interface React. Pages Appareils, Installer une carte, Moniteur série. Flash avec esptool-js (`lib/serial.ts`).
- `resources/firmware` : catalogue des programmes prédéfinis. Les `.bin` sont ajoutés par la CI.

```
npm install
npm run dev        # lance l'application en développement
npm run typecheck
npm run dist:win   # ou dist:linux, installateur dans dist/
```
