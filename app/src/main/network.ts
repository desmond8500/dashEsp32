// Réseau du PC : adresses IP utiles, pare-feu Windows, annonce mDNS du hub.
import { app } from 'electron'
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { Bonjour } from 'bonjour-service'
import type { LocalIp, NetworkStatus } from '../shared/types'

// Cartes réseau virtuelles : les cartes ESP ne peuvent pas les joindre.
const VIRTUAL = /vethernet|virtualbox|vmware|vbox|hyper-v|wsl|docker|loopback|tailscale|zerotier|tap|tun|bluetooth|npcap/i

function score(ip: LocalIp): number {
  let s = 0
  if (!VIRTUAL.test(ip.iface)) s += 100
  if (/wi-?fi|wlan|wireless|sans fil/i.test(ip.iface)) s += 20
  if (/ethernet|^eth|^en/i.test(ip.iface)) s += 10
  if (ip.address.startsWith('192.168.')) s += 5
  else if (ip.address.startsWith('10.')) s += 3
  else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip.address)) s += 1
  if (ip.address.startsWith('169.254.')) s -= 200 // adresse automatique, pas de réseau
  return s
}

// Adresses IPv4 du PC, la plus probable en premier.
export function localIpDetails(): LocalIp[] {
  const out: LocalIp[] = []
  for (const [iface, list] of Object.entries(os.networkInterfaces()))
    for (const a of list ?? [])
      if (a.family === 'IPv4' && !a.internal) out.push({ address: a.address, iface, virtual: VIRTUAL.test(iface) })
  return out.sort((a, b) => score(b) - score(a))
}

export function localIps(): string[] {
  return localIpDetails().map((i) => i.address)
}

// ---- pare-feu Windows ----

const RULE = 'DashEsp32'

function run(cmd: string, args: string[]): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true }, (err, stdout, stderr) =>
      resolve({ code: err ? 1 : 0, out: String(stdout) + String(stderr) })
    )
  })
}

export async function firewallOk(): Promise<boolean | null> {
  if (process.platform !== 'win32') return null
  const r = await run('netsh', ['advfirewall', 'firewall', 'show', 'rule', `name=${RULE}`, 'verbose'])
  if (r.code !== 0) return false
  // La règle doit autoriser ce programme précis (le chemin change si l'app est déplacée)
  return r.out.toLowerCase().includes(app.getPath('exe').toLowerCase())
}

// Supprime les règles de blocage créées par Windows pour l'application, puis
// ajoute une règle d'autorisation sur tous les profils réseau. Demande les droits
// administrateur (une fenêtre de confirmation Windows).
export async function fixFirewall(): Promise<boolean> {
  if (process.platform !== 'win32') return true
  const exe = app.getPath('exe')
  // Script exécuté en administrateur (une seule confirmation Windows)
  const script = join(app.getPath('temp'), 'dashesp32-firewall.cmd')
  writeFileSync(
    script,
    [
      '@echo off',
      `netsh advfirewall firewall delete rule name=all program="${exe}"`,
      `netsh advfirewall firewall delete rule name="${RULE}"`,
      `netsh advfirewall firewall add rule name="${RULE}" dir=in action=allow program="${exe}" enable=yes profile=any`
    ].join('\r\n')
  )
  const ps = `Start-Process -FilePath cmd.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '/c','""${script.replace(/'/g, "''")}""'`
  await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps])
  return (await firewallOk()) === true
}

export async function networkStatus(): Promise<NetworkStatus> {
  return { platform: process.platform, firewallOk: await firewallOk(), ips: localIpDetails() }
}

// ---- annonce mDNS : les cartes retrouvent le hub même si l'adresse a changé ----

let bonjour: Bonjour | null = null

export function advertiseHub(mqttPort: number): void {
  try {
    bonjour = new Bonjour()
    bonjour.publish({
      name: `DashEsp32 hub ${os.hostname()}`,
      type: 'dashhub',
      protocol: 'tcp',
      port: mqttPort,
      txt: { v: app.getVersion() }
    })
  } catch {
    // mDNS indisponible : les cartes gardent l'adresse configurée
  }
}

export function stopAdvertising(): void {
  bonjour?.unpublishAll()
  bonjour?.destroy()
}
