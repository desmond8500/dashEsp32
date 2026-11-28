// Profils d'installation enregistrés : Wi-Fi, carte, programme et site.
// Les mots de passe sont chiffrés avec le trousseau du système (safeStorage).
import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Profile } from '../shared/types'

interface StoredProfile extends Omit<Profile, 'pass'> {
  pass: string // chiffré (base64) si encrypted, sinon en clair base64
  encrypted: boolean
}

const file = (): string => join(app.getPath('userData'), 'profiles.json')

function readAll(): StoredProfile[] {
  if (!existsSync(file())) return []
  try {
    return JSON.parse(readFileSync(file(), 'utf8'))
  } catch {
    return []
  }
}

function writeAll(list: StoredProfile[]): void {
  writeFileSync(file(), JSON.stringify(list, null, 2))
}

function encode(pass: string): { pass: string; encrypted: boolean } {
  if (safeStorage.isEncryptionAvailable())
    return { pass: safeStorage.encryptString(pass).toString('base64'), encrypted: true }
  return { pass: Buffer.from(pass).toString('base64'), encrypted: false }
}

function decode(p: StoredProfile): string {
  try {
    const buf = Buffer.from(p.pass, 'base64')
    return p.encrypted ? safeStorage.decryptString(buf) : buf.toString()
  } catch {
    return ''
  }
}

export function listProfiles(): Profile[] {
  return readAll()
    .map(({ encrypted: _e, ...p }) => ({ ...p, pass: decode({ ...p, encrypted: _e }) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// Crée ou remplace (même id, ou même nom) un profil.
export function saveProfile(p: Profile): Profile {
  const list = readAll()
  const id = p.id || list.find((x) => x.name === p.name)?.id || randomUUID()
  const stored: StoredProfile = { ...p, id, ...encode(p.pass) }
  const i = list.findIndex((x) => x.id === id)
  if (i >= 0) list[i] = stored
  else list.push(stored)
  writeAll(list)
  return { ...p, id }
}

export function deleteProfile(id: string): void {
  writeAll(readAll().filter((p) => p.id !== id))
}

export function encryptionAvailable(): boolean {
  return safeStorage.isEncryptionAvailable()
}
