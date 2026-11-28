// Catalogue des programmes prédéfinis et serveur HTTP pour les mises à jour OTA.
import { app } from 'electron'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import { join, basename } from 'node:path'
import type { Catalog } from '../shared/types'

export const OTA_PORT = 8070

const REPO = 'desmond8500/dashEsp32'

function bundledDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'firmware')
    : join(app.getAppPath(), 'resources', 'firmware')
}

// Programmes téléchargés depuis GitHub (prioritaires s'ils sont plus récents).
function downloadedDir(): string {
  return join(app.getPath('userData'), 'firmware')
}

function readVersion(dir: string): string | null {
  try {
    return JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')).version ?? null
  } catch {
    return null
  }
}

// Compare deux versions x.y.z : >0 si a est plus récente.
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split('.').map(Number)
  const pb = b.replace(/^v/, '').split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

export function firmwareSource(): 'bundled' | 'downloaded' {
  const d = readVersion(downloadedDir())
  const b = readVersion(bundledDir()) ?? '0.0.0'
  return d && compareVersions(d, b) > 0 ? 'downloaded' : 'bundled'
}

export function firmwareDir(): string {
  return firmwareSource() === 'downloaded' ? downloadedDir() : bundledDir()
}

export function firmwareVersion(): string {
  return readVersion(firmwareDir()) ?? '?'
}

interface ReleaseAsset { name: string; browser_download_url: string }
interface Release { tag_name: string; draft: boolean; assets: ReleaseAsset[] }

// Cherche la release GitHub la plus récente qui contient des programmes, et la
// télécharge si elle est plus récente que les programmes actuels.
// Renvoie la dernière version trouvée et si une mise à jour a été installée.
export async function updateFirmware(): Promise<{ latest: string; updated: boolean }> {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=10`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'DashEsp32' }
  })
  if (!res.ok) throw new Error(`GitHub a répondu ${res.status}`)
  const releases = (await res.json()) as Release[]
  const release = releases.find((r) => !r.draft && r.assets.some((a) => a.name === 'catalog.json'))
  if (!release) throw new Error('Aucune release ne contient de programmes')
  const assets = new Map(release.assets.map((a) => [a.name, a.browser_download_url]))

  const catalogText = await (await fetch(assets.get('catalog.json')!)).text()
  const catalog = JSON.parse(catalogText) as Catalog
  if (compareVersions(catalog.version, firmwareVersion()) <= 0)
    return { latest: catalog.version, updated: false }

  // Téléchargement dans un dossier temporaire, puis remplacement d'un coup
  const tmp = downloadedDir() + '.tmp'
  await rm(tmp, { recursive: true, force: true })
  await mkdir(tmp, { recursive: true })
  const files = new Set<string>()
  for (const p of catalog.programs)
    for (const b of Object.values(p.builds)) { files.add(b.flash); files.add(b.ota) }
  for (const f of files) {
    const url = assets.get(f)
    if (!url) throw new Error(`Fichier absent de la release : ${f}`)
    const r = await fetch(url)
    if (!r.ok) throw new Error(`Téléchargement de ${f} : ${r.status}`)
    await writeFile(join(tmp, f), Buffer.from(await r.arrayBuffer()))
  }
  await writeFile(join(tmp, 'catalog.json'), catalogText)
  await rm(downloadedDir(), { recursive: true, force: true })
  await rename(tmp, downloadedDir())
  return { latest: catalog.version, updated: true }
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
  // Les cartes (ESP8266httpUpdate, HTTPUpdate de l'ESP32) exigent la taille du
  // fichier (Content-Length) et vérifient l'empreinte MD5 si x-MD5 est fourni.
  const server = http.createServer((req, res) => {
    const name = basename(decodeURIComponent((req.url ?? '/').split('?')[0]))
    const path = join(firmwareDir(), name)
    if (!name.endsWith('.bin') || !existsSync(path)) {
      res.writeHead(404).end()
      return
    }
    const data = readFileSync(path)
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': data.length,
      'x-MD5': createHash('md5').update(data).digest('hex')
    })
    if (req.method === 'HEAD') res.end()
    else res.end(data)
  })
  server.on('error', () => {})
  server.listen(OTA_PORT, '0.0.0.0')
  return server
}

export { localIps } from './network'
import { localIps } from './network'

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
