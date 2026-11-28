// Choix du serveur MQTT : intégré à l'application (aedes) ou externe (ex. Mosquitto
// de Home Assistant sur un Raspberry Pi). Le mot de passe est chiffré (safeStorage).
import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrokerSettings } from '../shared/types'

export interface BrokerConfig extends BrokerSettings {
  pass: string
}

interface Stored extends BrokerSettings {
  pass: string // base64, chiffré si encrypted
  encrypted: boolean
}

const file = (): string => join(app.getPath('userData'), 'broker.json')

export const DEFAULT_BROKER: BrokerConfig = { mode: 'internal', host: '', port: 1883, user: '', pass: '' }

export function loadBroker(): BrokerConfig {
  if (!existsSync(file())) return { ...DEFAULT_BROKER }
  try {
    const s: Stored = JSON.parse(readFileSync(file(), 'utf8'))
    let pass = ''
    try {
      const buf = Buffer.from(s.pass ?? '', 'base64')
      pass = s.encrypted ? safeStorage.decryptString(buf) : buf.toString()
    } catch {
      pass = ''
    }
    return {
      mode: s.mode === 'external' ? 'external' : 'internal',
      host: s.host ?? '',
      port: Number(s.port) || 1883,
      user: s.user ?? '',
      pass
    }
  } catch {
    return { ...DEFAULT_BROKER }
  }
}

export function saveBroker(c: BrokerConfig): void {
  const enc = safeStorage.isEncryptionAvailable()
  const stored: Stored = {
    mode: c.mode,
    host: c.host.trim(),
    port: c.port,
    user: c.user,
    pass: enc ? safeStorage.encryptString(c.pass).toString('base64') : Buffer.from(c.pass).toString('base64'),
    encrypted: enc
  }
  writeFileSync(file(), JSON.stringify(stored, null, 2))
}

// Vue sans mot de passe, pour l'interface.
export const publicBroker = (c: BrokerConfig): BrokerSettings & { hasPass: boolean } => ({
  mode: c.mode, host: c.host, port: c.port, user: c.user, hasPass: c.pass.length > 0
})
