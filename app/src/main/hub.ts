// Broker MQTT intégré (aedes) et registre des cartes vues sur dash/#.
// Suit aussi les annonces Home Assistant (homeassistant/...) et la présence de Home Assistant.
import { EventEmitter } from 'node:events'
import net from 'node:net'
import { Aedes } from 'aedes'
import type { Device } from '../shared/types'

export const MQTT_PORT = 1883

export class Hub extends EventEmitter {
  private broker?: Aedes
  private server?: net.Server
  readonly devices = new Map<string, Device>()
  error?: string
  private haClients = new Set<string>()

  get haConnected(): boolean {
    return this.haClients.size > 0
  }

  async start(): Promise<void> {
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

  stop(): void {
    this.server?.close()
    this.broker?.close()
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
