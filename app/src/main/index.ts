import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
import { join } from 'node:path'
import { Hub, MQTT_PORT, testBroker } from './hub'
import { loadBroker, publicBroker, saveBroker, type BrokerConfig } from './broker'
import {
  OTA_PORT, ipFor, loadCatalog, localIps, missingFiles, readFirmware, startOtaServer
} from './firmware'
import { Updater } from './updater'
import { advertiseHub, fixFirewall, localIpDetails, networkStatus, stopAdvertising } from './network'
import { deleteProfile, encryptionAvailable, listProfiles, saveProfile } from './profiles'
import type { BrokerSettings, BrokerStatus, HubInfo, Profile, SerialPortChoice } from '../shared/types'

const hub = new Hub()
const updater = new Updater()
let win: BrowserWindow | null = null
let pendingPortCallback: ((portId: string) => void) | null = null

function brokerStatus(): BrokerStatus {
  const c = hub.config
  return {
    ...publicBroker(c),
    connected: c.mode === 'external' ? hub.externalConnected : !hub.error,
    error: hub.error
  }
}

// Réglage MQTT à envoyer à une carte pour le serveur choisi.
function boardMqtt(c: BrokerConfig, deviceIp?: string): { host: string; port: number; user: string; pass: string } {
  return c.mode === 'external'
    ? { host: c.host, port: c.port, user: c.user, pass: c.pass }
    : { host: ipFor(deviceIp), port: MQTT_PORT, user: '', pass: '' }
}

// Réglages saisis dans l'interface : un mot de passe vide garde celui enregistré.
function mergeBroker(s: BrokerSettings & { pass?: string }): BrokerConfig {
  const old = loadBroker()
  return {
    mode: s.mode,
    host: (s.host ?? '').trim(),
    port: Number(s.port) || 1883,
    user: s.user ?? '',
    pass: s.pass ? s.pass : s.mode === 'external' && s.host === old.host && s.user === old.user ? old.pass : ''
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function createWindow(): void {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'DashEsp32',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

// ---- Accès USB (Web Serial) : l'interface choisit le port dans sa propre fenêtre ----
function setupSerial(): void {
  const ses = session.defaultSession
  ses.setPermissionCheckHandler((_wc, permission) => permission === 'serial' || permission === 'media')
  ses.setDevicePermissionHandler((details) => details.deviceType === 'serial')
  ses.on('select-serial-port', (event, portList, _wc, callback) => {
    event.preventDefault()
    pendingPortCallback?.('') // annule une demande précédente
    pendingPortCallback = callback
    const ports: SerialPortChoice[] = portList.map((p) => ({
      portId: p.portId,
      portName: p.portName,
      displayName: p.displayName,
      vendorId: p.vendorId,
      productId: p.productId
    }))
    win?.webContents.send('serial:choose', ports)
  })
  ipcMain.on('serial:chosen', (_e, portId: string) => {
    pendingPortCallback?.(portId)
    pendingPortCallback = null
  })
}

function setupIpc(): void {
  ipcMain.handle('hub:info', (): HubInfo => {
    const catalog = loadCatalog()
    return {
      ips: localIps(),
      ipDetails: localIpDetails(),
      mqttPort: MQTT_PORT,
      otaPort: OTA_PORT,
      brokerError: hub.config.mode === 'internal' ? hub.error : undefined,
      haConnected: hub.haConnected,
      broker: brokerStatus(),
      catalog,
      missingFiles: missingFiles(catalog)
    }
  })
  ipcMain.handle('devices:list', () => [...hub.devices.values()])
  ipcMain.handle('device:send', (_e, id: string, leaf: string, payload: unknown) =>
    hub.send(id, leaf, payload)
  )
  ipcMain.handle('device:forget', (_e, id: string) => hub.forget(id))
  ipcMain.handle('device:ota', async (_e, id: string, programId: string) => {
    const d = hub.devices.get(id)
    if (!d?.info) throw new Error('Carte inconnue ou jamais vue en ligne')
    const program = loadCatalog().programs.find((p) => p.id === programId)
    const build = program?.builds[d.info.board]
    if (!build) throw new Error(`Pas de programme « ${programId} » pour la carte ${d.info.board}`)
    const url = `http://${ipFor(d.info.ip)}:${OTA_PORT}/${build.ota}`
    d.ota = { status: 'requested' }
    await hub.send(id, 'ota', { url })
    return url
  })
  ipcMain.handle('firmware:read', (_e, file: string) => readFirmware(file))
  ipcMain.handle('network:status', () => networkStatus())
  ipcMain.handle('network:fixFirewall', () => fixFirewall())
  ipcMain.handle('profiles:list', () => ({ profiles: listProfiles(), encrypted: encryptionAvailable() }))
  ipcMain.handle('profiles:save', (_e, p: Profile) => saveProfile(p))
  ipcMain.handle('profiles:delete', (_e, id: string) => deleteProfile(id))
  ipcMain.handle('broker:status', () => brokerStatus())
  ipcMain.handle('broker:test', (_e, s: BrokerSettings & { pass?: string }) => testBroker(mergeBroker(s)))
  // Les cartes du réseau ne reçoivent pas le mot de passe par l'interface : la configuration
  // USB demande ici le réglage complet.
  ipcMain.handle('broker:boardMqtt', (_e, deviceIp?: string) => boardMqtt(hub.config, deviceIp))
  ipcMain.handle('broker:apply', async (_e, s: BrokerSettings & { pass?: string }, moveBoards: boolean) => {
    const target = mergeBroker(s)
    if (target.mode === 'external') {
      if (!target.host) throw new Error("Indiquez l'adresse du serveur MQTT")
      const t = await testBroker(target)
      if (!t.ok) throw new Error(t.error)
    }
    // On prévient d'abord les cartes, par le serveur actuel, de changer de serveur.
    let moved = 0
    if (moveBoards) {
      for (const d of hub.devices.values()) {
        if (!d.online) continue
        try {
          await hub.send(d.id, 'config', { mqtt: boardMqtt(target, d.info?.ip) })
          moved++
        } catch {
          // carte injoignable : elle sera reconfigurée plus tard
        }
      }
      await sleep(1500)
    }
    saveBroker(target)
    await hub.restart(target)
    if (target.mode === 'internal' && !hub.error) advertiseHub(MQTT_PORT)
    else stopAdvertising()
    win?.webContents.send('broker:changed', brokerStatus())
    return { moved }
  })
  ipcMain.handle('updates:status', () => updater.status)
  ipcMain.handle('updates:check', () => updater.checkAll())
  ipcMain.handle('updates:install', () => updater.installApp())
}

app.whenReady().then(async () => {
  setupSerial()
  setupIpc()
  await hub.start(loadBroker())
  // En mode externe, le PC ne s'annonce pas : les cartes ne doivent pas revenir vers lui.
  if (hub.config.mode === 'internal' && !hub.error) advertiseHub(MQTT_PORT)
  startOtaServer()
  hub.on('update', (d) => win?.webContents.send('devices:update', d))
  hub.on('ha', (on: boolean) => win?.webContents.send('hub:ha', on))
  hub.on('broker', () => win?.webContents.send('broker:changed', brokerStatus()))
  updater.on('changed', (st) => win?.webContents.send('updates:changed', st))
  createWindow()
  updater.start()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  void hub.stop()
  stopAdvertising()
  if (process.platform !== 'darwin') app.quit()
})
