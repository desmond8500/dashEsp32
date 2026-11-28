// Mises à jour sans réinstaller : programmes des cartes et application elle-même.
import { app } from 'electron'
import { EventEmitter } from 'node:events'
import { autoUpdater } from 'electron-updater'
import { firmwareSource, firmwareVersion, updateFirmware } from './firmware'
import type { UpdateStatus } from '../shared/types'

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000 // toutes les 6 heures

export class Updater extends EventEmitter {
  status: UpdateStatus = {
    firmware: { version: firmwareVersion(), source: firmwareSource(), state: 'idle' },
    app: { version: app.getVersion(), state: app.isPackaged ? 'idle' : 'unsupported' }
  }

  private changed(): void {
    this.emit('changed', this.status)
  }

  start(): void {
    if (app.isPackaged) {
      autoUpdater.allowPrerelease = true // nos releases sont publiées en préversion
      autoUpdater.autoDownload = true
      autoUpdater.autoInstallOnAppQuit = true
      autoUpdater.on('checking-for-update', () => this.setApp({ state: 'checking' }))
      autoUpdater.on('update-available', (i) => this.setApp({ state: 'downloading', latest: i.version, progress: 0 }))
      autoUpdater.on('update-not-available', (i) => this.setApp({ state: 'uptodate', latest: i.version }))
      autoUpdater.on('download-progress', (p) => this.setApp({ state: 'downloading', progress: Math.round(p.percent) }))
      autoUpdater.on('update-downloaded', (i) => this.setApp({ state: 'ready', latest: i.version }))
      autoUpdater.on('error', (e) => this.setApp({ state: 'error', error: e.message }))
    }
    void this.checkAll()
    setInterval(() => void this.checkAll(), CHECK_EVERY_MS)
  }

  private setApp(p: Partial<UpdateStatus['app']>): void {
    this.status.app = { ...this.status.app, ...p }
    this.changed()
  }

  private setFw(p: Partial<UpdateStatus['firmware']>): void {
    this.status.firmware = { ...this.status.firmware, ...p }
    this.changed()
  }

  async checkAll(): Promise<void> {
    await Promise.all([this.checkFirmware(), this.checkApp()])
  }

  async checkFirmware(): Promise<void> {
    if (this.status.firmware.state === 'checking' || this.status.firmware.state === 'downloading') return
    this.setFw({ state: 'checking', error: undefined })
    try {
      const { latest, updated } = await updateFirmware()
      this.setFw({
        state: updated ? 'updated' : 'uptodate',
        latest,
        version: firmwareVersion(),
        source: firmwareSource()
      })
      if (updated) this.emit('firmware-updated')
    } catch (e) {
      this.setFw({ state: 'error', error: e instanceof Error ? e.message : String(e) })
    }
  }

  async checkApp(): Promise<void> {
    if (!app.isPackaged) return
    // Linux : seule l'AppImage sait se mettre à jour
    if (process.platform === 'linux' && !process.env.APPIMAGE) {
      this.setApp({ state: 'unsupported' })
      return
    }
    if (this.status.app.state === 'downloading' || this.status.app.state === 'ready') return
    try {
      await autoUpdater.checkForUpdates()
    } catch (e) {
      this.setApp({ state: 'error', error: e instanceof Error ? e.message : String(e) })
    }
  }

  installApp(): void {
    if (this.status.app.state === 'ready') autoUpdater.quitAndInstall()
  }
}
