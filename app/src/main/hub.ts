// Serveur MQTT et registre des cartes vues sur dash/#.
// Deux modes : broker intégré (aedes, port 1883 du PC) ou client d'un serveur externe
// (ex. Mosquitto de Home Assistant sur un Raspberry Pi).
// Suit aussi les annonces Home Assistant (homeassistant/...) et la présence de Home Assistant.
import { EventEmitter } from 'node:events'
import net from 'node:net'
import { Aedes } from 'aedes'
import mqtt from 'mqtt'
import type { MqttClient } from 'mqtt'
import type { Device } from '../shared/types'
import { DEFAULT_BROKER, type BrokerConfig } from './broker'

export const MQTT_PORT = 1883

export class Hub extends EventEmitter {
  private broker?: Aedes
  private server?: net.Server
  private client?: MqttClient
  config: BrokerConfig = { ...DEFAULT_BROKER }
  externalConnected = false
  readonly devices = new Map<string, Device>()
  error?: string
  private haClients = new Set<string>()

  get haConnected(): boolean {
    return this.haClients.size > 0
  }

  async start(config: BrokerConfig = this.config): Promise<void> {
    this.config = config
    this.error = undefined
    this.haClients.clear()
    if (config.mode === 'external') return this.startExternal()
    this.broker = await Aedes.createBroker()
    this.broker.subscribe(
      'dash/#',
      (packet, cb) => {
        try {
          this.onMessage(packet.topic, packet.payload.toString())
        } catch {
          // message mal formé : ignoré
        }
        cb()
      },
      () => {}
    )
    // Annonces de découverte publiées par les cartes : {prefix}/{composant}/{id}/{objet}/config
    this.broker.subscribe(
      'homeassistant/+/+/+/config',
      (packet, cb) => {
        this.onDiscovery(packet.topic, packet.payload.length > 0)
        cb()
      },
      () => {}
    )
    // Home Assistant s'abonne au préfixe de découverte : c'est ainsi qu'on le reconnaît.
    this.broker.on('subscribe', (subs, client) => {
      if (!client || client.id.startsWith('dash-')) return
      if (subs.some((s) => s.topic.startsWith('homeassistant/'))) {
        const was = this.haConnected
        this.haClients.add(client.id)
        if (!was) this.emit('ha', true)
      }
    })
    this.broker.on('clientDisconnect', (client) => {
      if (this.haClients.delete(client.id) && !this.haConnected) this.emit('ha', false)
    })
    this.server = net.createServer(this.broker.handle)
    await new Promise<void>((resolve) => {
      this.server!.once('error', (err: NodeJS.ErrnoException) => {
        this.error =
          err.code === 'EADDRINUSE'
            ? `Le port ${MQTT_PORT} est déjà utilisé (un autre broker MQTT tourne peut-être sur ce PC).`
            : err.message
        resolve()
      })
      this.server!.listen(MQTT_PORT, '0.0.0.0', () => resolve())
    })
  }

  // Client d'un serveur MQTT externe : mêmes abonnements que le broker intégré.
  private startExternal(): Promise<void> {
    const { host, port, user, pass } = this.config
    this.externalConnected = false
    const client = mqtt.connect({
      host,
      port,
      username: user || undefined,
      password: pass || undefined,
      clientId: `dashesp32-app-${Math.random().toString(16).slice(2, 10)}`,
      reconnectPeriod: 5000,
      connectTimeout: 8000
    })
    this.client = client
    client.on('connect', () => {
      this.externalConnected = true
      this.error = undefined
      client.subscribe(['dash/#', 'homeassistant/+/+/+/config', 'homeassistant/status'])
      this.emit('broker')
    })
    client.on('close', () => {
      if (this.externalConnected) {
        this.externalConnected = false
        this.emit('broker')
      }
    })
    client.on('error', (err) => {
      this.error = explainMqttError(err, host, port)
      this.emit('broker')
    })
    client.on('message', (topic, payload) => {
      try {
        if (topic.startsWith('dash/')) this.onMessage(topic, payload.toString())
        else if (topic === 'homeassistant/status') {
          // Message de naissance de Home Assistant (non retenu) : visible seulement à son redémarrage.
          if (payload.toString() === 'online') this.haClients.add('ha')
          else this.haClients.delete('ha')
          this.emit('ha', this.haConnected)
        } else if (topic.endsWith('/config')) this.onDiscovery(topic, payload.length > 0)
      } catch {
        // message mal formé : ignoré
      }
    })
    return Promise.resolve()
  }

  stop(): Promise<void> {
    this.server?.close()
    this.broker?.close()
    this.server = undefined
    this.broker = undefined
    const c = this.client
    this.client = undefined
    this.externalConnected = false
    return new Promise((resolve) => (c ? c.end(true, {}, () => resolve()) : resolve()))
  }

  // Change de serveur : les cartes sont marquées hors ligne jusqu'à leurs nouveaux messages.
  async restart(config: BrokerConfig): Promise<void> {
    await this.stop()
    for (const d of this.devices.values()) {
      d.online = false
      d.ha = undefined
      this.emit('update', d)
    }
    await this.start(config)
  }

  private device(site: string, id: string): Device {
    let d = this.devices.get(id)
    if (!d) {
      d = { id, site, online: false, nodes: {}, lastSeen: Date.now() }
      this.devices.set(id, d)
    }
    d.site = site
    d.lastSeen = Date.now()
    return d
  }

  private onDiscovery(topic: string, present: boolean): void {
    const [, , id, object] = topic.split('/')
    const d = this.devices.get(id)
    if (!d) return
    const set = new Set(d.ha ?? [])
    if (present) set.add(object)
    else set.delete(object)
    d.ha = [...set].sort()
    this.emit('update', d)
  }

  private onMessage(topic: string, payload: string): void {
    // dash/{site}/{id}/{reste}
    const parts = topic.split('/')
    if (parts.length < 4 || parts[0] !== 'dash') return
    const [, site, id, ...rest] = parts
    const leaf = rest.join('/')
    // Les commandes que nous envoyons repassent ici : on les ignore.
    if (leaf === 'cmd' || leaf === 'config' || leaf === 'ota' || leaf.endsWith('/cmd')) return
    if (!payload.length) return

    const d = this.device(site, id)
    if (leaf === 'status') d.online = payload === 'online'
    else if (leaf === 'info') { d.info = JSON.parse(payload); d.online = true }
    else if (leaf === 'state') { d.state = JSON.parse(payload); d.online = true }
    else if (leaf === 'ota/status') d.ota = JSON.parse(payload)
    else if (rest[0] === 'node' && rest[2] === 'state') {
      const n = JSON.parse(payload)
      d.nodes[Number(rest[1])] = n
    } else return
    this.emit('update', d)
  }

  publish(topic: string, payload: unknown): Promise<void> {
    if (this.config.mode === 'external') {
      return new Promise((resolve, reject) => {
        if (!this.client?.connected) return reject(new Error(`Serveur MQTT ${this.config.host} non connecté`))
        this.client.publish(topic, JSON.stringify(payload), { qos: 0, retain: false }, (err) => (err ? reject(err) : resolve()))
      })
    }
    return new Promise((resolve, reject) => {
      if (!this.broker) return reject(new Error('Broker non démarré'))
      this.broker.publish(
        {
          cmd: 'publish',
          topic,
          payload: Buffer.from(JSON.stringify(payload)),
          qos: 0,
          retain: false,
          dup: false
        } as Parameters<Aedes['publish']>[0],
        (err) => (err ? reject(err) : resolve())
      )
    })
  }

  send(id: string, leaf: string, payload: unknown): Promise<void> {
    const d = this.devices.get(id)
    if (!d) return Promise.reject(new Error(`Carte inconnue : ${id}`))
    return this.publish(`dash/${d.site}/${id}/${leaf}`, payload)
  }

  forget(id: string): void {
    this.devices.delete(id)
  }
}

// Messages d'erreur du client MQTT, en clair.
export function explainMqttError(err: Error & { code?: string | number }, host: string, port: number): string {
  const code = err.code
  if (code === 4 || code === 5 || code === 134 || code === 135 || /not authori|bad user/i.test(err.message))
    return `Le serveur MQTT ${host} refuse l'utilisateur ou le mot de passe.`
  if (code === 'ECONNREFUSED') return `Rien n'écoute sur ${host}:${port} (Mosquitto est-il démarré ?).`
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `Adresse ${host} introuvable.`
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH' || code === 'ETIMEDOUT') return `${host} ne répond pas (mauvaise adresse ou appareil éteint).`
  return `Serveur MQTT ${host}:${port} : ${err.message}`
}

// Essaie une connexion sans rien changer (bouton « Tester »).
export function testBroker(c: BrokerConfig): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const client = mqtt.connect({
      host: c.host, port: c.port, username: c.user || undefined, password: c.pass || undefined,
      clientId: `dashesp32-test-${Math.random().toString(16).slice(2, 8)}`, reconnectPeriod: 0, connectTimeout: 6000
    })
    const done = (r: { ok: boolean; error?: string }): void => {
      client.end(true)
      resolve(r)
    }
    const timer = setTimeout(() => done({ ok: false, error: `${c.host} ne répond pas (mauvaise adresse ou appareil éteint).` }), 7000)
    client.on('connect', () => { clearTimeout(timer); done({ ok: true }) })
    client.on('error', (err) => { clearTimeout(timer); done({ ok: false, error: explainMqttError(err, c.host, c.port) }) })
  })
}
