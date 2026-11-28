// Types partagés entre le processus principal et l'interface.

export interface Board {
  id: string
  name: string
  chip: string
  rs485: boolean
}

export interface ProgramBuild {
  flash: string // image complète pour le flash USB (adresse 0)
  ota: string // image d'application pour la mise à jour à distance
}

export interface Program {
  id: string
  name: string
  description: string
  version: string
  builds: Record<string, ProgramBuild>
}

export interface Catalog {
  version: string // version de l'ensemble des programmes (= version du firmware)
  boards: Board[]
  programs: Program[]
}

export interface DeviceInfo {
  id: string
  name: string
  board: string
  fw: string
  ip: string
  mac: string
  rssi: number
  link: string
  rs485: boolean
  outputs: number
  inputs: number
  nodes: number[]
  uptime: number
  display?: boolean
  reset?: string // raison du dernier redémarrage
  safeMode?: boolean // écran désactivé après des plantages
  ha?: boolean // annoncée à Home Assistant (découverte MQTT), firmware 0.6.0+
  outPins?: number[] // broches des relais, firmware 0.6.2+
  inPins?: number[] // broches des entrées, firmware 0.6.2+
  activeLow?: boolean
}

export interface DeviceState {
  outputs: boolean[]
  inputs: boolean[]
  rssi: number
}

export interface NodeState {
  addr: number
  online: boolean
  type?: number
  fw?: number
  status?: number
  coils?: boolean[]
  inputs?: boolean[]
  iregs?: number[]
}

export interface Device {
  id: string
  site: string
  online: boolean
  info?: DeviceInfo
  state?: DeviceState
  nodes: Record<number, NodeState>
  ota?: { status: string; error?: string }
  lastSeen: number
  ha?: string[] // objets annoncés à Home Assistant (out0, in0, rssi, restart…)
}

export interface UpdateStatus {
  firmware: {
    version: string // programmes utilisés actuellement
    source: 'bundled' | 'downloaded'
    state: 'idle' | 'checking' | 'downloading' | 'uptodate' | 'updated' | 'error'
    latest?: string
    error?: string
  }
  app: {
    version: string
    state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'error' | 'unsupported'
    latest?: string
    progress?: number
    error?: string
  }
}

// Serveur MQTT utilisé par l'application et les cartes.
export interface BrokerSettings {
  mode: 'internal' | 'external' // intégré au PC ou externe (ex. Mosquitto du Raspberry Pi)
  host: string // externe seulement
  port: number
  user: string
}

export interface BrokerStatus extends BrokerSettings {
  hasPass: boolean
  connected: boolean // externe : connecté au serveur ; intégré : serveur démarré
  error?: string
}

export interface HubInfo {
  ips: string[]
  ipDetails: LocalIp[]
  mqttPort: number
  otaPort: number
  brokerError?: string
  haConnected: boolean // Home Assistant est connecté au serveur MQTT de l'application
  broker: BrokerStatus
  catalog: Catalog
  missingFiles: string[]
}

export interface SerialPortChoice {
  portId: string
  portName: string
  displayName?: string
  vendorId?: string
  productId?: string
}

export interface Profile {
  id: string
  name: string // nom du profil, ex. « Maison - relais »
  board: string
  programId: string
  ssid: string
  pass: string
  site: string
}

export interface LocalIp {
  address: string
  iface: string // nom de la carte réseau
  virtual: boolean
}

export interface NetworkStatus {
  platform: string
  firewallOk: boolean | null // null = sans objet (pas Windows)
  ips: LocalIp[]
}
