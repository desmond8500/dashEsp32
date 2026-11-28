// Catalogue des programmes prédéfinis et serveur HTTP pour les mises à jour OTA.
import { app } from 'electron'
import { existsSync, readFileSync, createReadStream } from 'node:fs'
import http from 'node:http'
import { join, basename } from 'node:path'
import os from 'node:os'
import type { Catalog } from '../shared/types'

export const OTA_PORT = 8070

export function firmwareDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'firmware')
    : join(app.getAppPath(), 'resources', 'firmware')
}

export function loadCatalog(): Catalog {
  return JSON.parse(readFileSync(join(firmwareDir(), 'catalog.json'), 'utf8'))
}

export function missingFiles(catalog: Catalog): string[] {
  const files = new Set<string>()
  for (const p of catalog.programs)
    for (const b of Object.values(p.builds)) { files.add(b.flash); files.add(b.ota) }
  return [...files].filter((f) => !existsSync(join(firmwareDir(), f)))
}

export function readFirmware(file: string): Uint8Array {
  return readFileSync(join(firmwareDir(), basename(file)))
}

export function startOtaServer(): http.Server {
  const server = http.createServer((req, res) => {
    const name = basename(decodeURIComponent((req.url ?? '/').split('?')[0]))
    const path = join(firmwareDir(), name)
    if (!name.endsWith('.bin') || !existsSync(path)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
    createReadStream(path).pipe(res)
  })
  server.on('error', () => {})
  server.listen(OTA_PORT, '0.0.0.0')
  return server
}

// Adresses IPv4 locales du PC (les cartes s'y connectent).
export function localIps(): string[] {
  const out: string[] = []
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address)
  return out
}

// Choisit l'IP du PC dans le même sous-réseau /24 que la carte.
export function ipFor(deviceIp: string | undefined): string {
  const ips = localIps()
  if (deviceIp) {
    const prefix = deviceIp.split('.').slice(0, 3).join('.')
    const match = ips.find((ip) => ip.startsWith(prefix + '.'))
    if (match) return match
  }
  return ips[0] ?? '127.0.0.1'
}
