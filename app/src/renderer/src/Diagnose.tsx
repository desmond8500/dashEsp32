// Diagnostic de la connexion carte -> hub, lancé par USB depuis le moniteur série.
import { useState } from 'react'
import type { HubInfo, NetworkStatus } from '../../shared/types'
import { explainSerialError, type SerialSession } from './lib/serial'

interface Diag {
  cmd: string
  error?: string
  fw?: string
  portal?: boolean
  wifi?: boolean
  ssid?: string
  ip?: string
  mask?: string
  gateway?: string
  rssi?: number
  host?: string
  port?: number
  mqtt?: boolean
  mqttState?: number
  sameSubnet?: boolean
  tcpMqtt?: 'ok' | 'refused' | 'timeout'
  tcpOta?: 'ok' | 'refused' | 'timeout'
  mdns?: string[]
}

type Action = 'firewall' | 'sendHost' | 'reinstall'
interface Finding { ok: boolean; text: string; action?: Action }

const toInt = (ip: string): number => ip.split('.').reduce((a, b) => (a << 8) + Number(b), 0) >>> 0

function sameNet(a: string, b: string, mask: string): boolean {
  const m = toInt(mask)
  return (toInt(a) & m) === (toInt(b) & m)
}

// Adresse du PC sur le même réseau que la carte.
function pcIpFor(d: Diag, hub: HubInfo): string | undefined {
  if (!d.ip || !d.mask) return hub.ips[0]
  return hub.ips.find((ip) => sameNet(ip, d.ip!, d.mask!))
}

function analyse(d: Diag, hub: HubInfo, net?: NetworkStatus): Finding[] {
  const f: Finding[] = []
  if (d.error) {
    f.push({ ok: false, text: "Le programme de la carte est trop ancien pour le diagnostic. Réinstallez-le (onglet « Installer une carte », « Installer le programme » coché).", action: 'reinstall' })
    return f
  }
  if (!d.wifi) {
    f.push({ ok: false, text: d.portal
      ? `La carte n'est pas connectée au Wi-Fi : son portail « DashEsp32-… » est ouvert. Configurez le Wi-Fi depuis « Installer une carte ».`
      : "La carte n'arrive pas à se connecter au Wi-Fi. Vérifiez le nom et le mot de passe." })
    return f
  }
  f.push({ ok: true, text: `Wi-Fi « ${d.ssid} » connecté, adresse de la carte ${d.ip} (signal ${d.rssi} dBm).` })
  if (hub.broker.mode === 'external') return analyseExternal(d, hub, f)
  const pcIp = pcIpFor(d, hub)
  if (!pcIp) {
    f.push({ ok: false, text: `Ce PC n'a aucune adresse sur le réseau de la carte (${d.ip}). Ses adresses : ${hub.ips.join(', ')}. Le PC et la carte doivent être sur le même Wi-Fi.` })
    return f
  }
  if (!d.host) {
    f.push({ ok: false, text: "La carte n'a pas d'adresse de hub.", action: 'sendHost' })
    return f
  }
  if (d.mqtt) {
    f.push({ ok: true, text: `Connectée au hub ${d.host}:${d.port}. Tout fonctionne.` })
    return f
  }
  if (!hub.ips.includes(d.host)) {
    f.push({ ok: false, text: `La carte cherche le hub à l'adresse ${d.host}, qui n'est pas celle de ce PC (${pcIp}).`, action: 'sendHost' })
    return f
  }
  if (d.sameSubnet === false) {
    f.push({ ok: false, text: `L'adresse ${d.host} n'est pas sur le réseau de la carte (${d.ip}).`, action: 'sendHost' })
    return f
  }
  if (d.tcpMqtt === 'refused') {
    f.push({ ok: false, text: hub.brokerError
      ? `Le PC répond, mais le serveur MQTT de l'application n'a pas pu démarrer : ${hub.brokerError}`
      : "Le PC répond, mais rien n'écoute sur le port MQTT. Redémarrez l'application." })
    return f
  }
  if (d.tcpMqtt === 'timeout') {
    if (net?.firewallOk === false) {
      f.push({ ok: false, text: 'Les connexions de la carte vers ce PC sont bloquées : le pare-feu Windows n\'autorise pas encore DashEsp32.', action: 'firewall' })
    } else {
      f.push({ ok: false, text: "Les connexions de la carte vers ce PC n'aboutissent pas, alors que le pare-feu autorise DashEsp32. Causes possibles : un autre pare-feu ou antivirus (Avast, Kaspersky, Norton…), ou un Wi-Fi qui isole les appareils (réseau invité, partage de connexion d'un téléphone, option « isolation AP » de la box).", action: net?.firewallOk === true ? undefined : 'firewall' })
    }
    return f
  }
  if (d.tcpMqtt === 'ok') f.push({ ok: true, text: 'Le port MQTT du PC est joignable. La carte devrait se connecter dans quelques secondes.' })
  if (d.mdns?.length) f.push({ ok: true, text: `Hub trouvé sur le réseau : ${d.mdns.join(', ')}.` })
  return f
}

// Serveur MQTT externe (ex. Mosquitto du Raspberry Pi) : la carte doit viser ce serveur.
function analyseExternal(d: Diag, hub: HubInfo, f: Finding[]): Finding[] {
  const { host, port } = hub.broker
  if (d.mqtt && d.host === host) {
    f.push({ ok: true, text: `Connectée au serveur MQTT externe ${host}:${port}. Tout fonctionne.` })
    return f
  }
  if (d.host !== host || d.port !== port) {
    f.push({ ok: false, text: `La carte vise ${d.host || '(aucune adresse)'}:${d.port}, pas le serveur externe ${host}:${port}.`, action: 'sendHost' })
    return f
  }
  if (d.mqttState === 4 || d.mqttState === 5) {
    f.push({ ok: false, text: `Le serveur ${host} refuse l'utilisateur ou le mot de passe de la carte. Renvoyez les identifiants (vérifiez-les d'abord dans « Serveur MQTT »).`, action: 'sendHost' })
    return f
  }
  if (d.tcpMqtt === 'refused') {
    f.push({ ok: false, text: `${host} répond, mais rien n'écoute sur le port ${port}. Vérifiez que le module complémentaire Mosquitto est démarré dans Home Assistant.` })
    return f
  }
  if (d.tcpMqtt === 'timeout') {
    f.push({ ok: false, text: `La carte ne joint pas ${host} : adresse erronée, Raspberry Pi éteint ou sur un autre réseau.` })
    return f
  }
  f.push({ ok: true, text: `Le serveur ${host}:${port} est joignable. La carte devrait se connecter dans quelques secondes.` })
  return f
}

export default function Diagnose({ session, hub }: { session: SerialSession; hub: HubInfo }) {
  const [diag, setDiag] = useState<Diag>()
  const [net, setNet] = useState<NetworkStatus>()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function run(): Promise<void> {
    setBusy(true)
    setMsg('Test en cours (jusqu\'à 15 s)…')
    try {
      const [d, n] = await Promise.all([
        session.command({ cmd: 'diag' }, 20000) as unknown as Promise<Diag>,
        window.dash.networkStatus()
      ])
      setDiag(d)
      setNet(n)
      setMsg('')
    } catch (e) {
      setMsg(explainSerialError(e))
    } finally {
      setBusy(false)
    }
  }

  async function act(a: Action): Promise<void> {
    if (a === 'firewall') {
      setMsg('Confirmez la demande de Windows…')
      const ok = await window.dash.fixFirewall()
      setMsg(ok ? 'Pare-feu autorisé. Relancez le diagnostic dans quelques secondes.' : "Le pare-feu n'a pas été modifié.")
    } else if (a === 'sendHost' && diag) {
      if (hub.broker.mode === 'external') {
        setMsg(`Envoi du serveur ${hub.broker.host} à la carte…`)
        try {
          await session.command({ cmd: 'setup', mqtt: await window.dash.boardMqtt() })
          setMsg('Serveur envoyé, la carte redémarre. Relancez le diagnostic dans 15 s.')
        } catch (e) {
          setMsg(explainSerialError(e))
        }
        return
      }
      const ip = pcIpFor(diag, hub)
      if (!ip) return
      setMsg(`Envoi de l'adresse ${ip} à la carte…`)
      try {
        await session.command({ cmd: 'setup', mqtt: { host: ip, port: hub.mqttPort } })
        setMsg(`Adresse ${ip} envoyée, la carte redémarre. Relancez le diagnostic dans 15 s.`)
      } catch (e) {
        setMsg(explainSerialError(e))
      }
    }
  }

  const findings = diag ? analyse(diag, hub, net) : []
  return (
    <section className="card diag">
      <div className="toolbar">
        <strong className="grow">Diagnostic de la connexion au hub</strong>
        <button className="primary" onClick={run} disabled={busy}>Diagnostiquer</button>
      </div>
      {msg && <p className="muted small">{msg}</p>}
      {findings.map((f, i) => (
        <div key={i} className={`finding ${f.ok ? 'good' : 'bad'}`}>
          <span>{f.ok ? '✓' : '✗'} {f.text}</span>
          {f.action === 'firewall' && <button className="secondary small-btn" onClick={() => act('firewall')}>Autoriser dans le pare-feu</button>}
          {f.action === 'sendHost' && <button className="secondary small-btn" onClick={() => act('sendHost')}>{hub.broker.mode === 'external' ? 'Envoyer le serveur externe' : "Envoyer l'adresse de ce PC"}</button>}
        </div>
      ))}
      {diag && !diag.error && (
        <p className="muted small">
          Carte : {diag.ip} / {diag.mask}, passerelle {diag.gateway} · hub essayé {diag.host || '—'}:{diag.port} · MQTT {diag.tcpMqtt ?? '—'} · port 8070 {diag.tcpOta ?? '—'} · PC : {hub.ips.join(', ')}
        </p>
      )}
    </section>
  )
}
