import { useEffect, useState } from 'react'
import type { Device, HubInfo, NetworkStatus, UpdateStatus } from '../../shared/types'
import PortPicker from './PortPicker'
import BrokerSettings from './BrokerSettings'
import Devices from './pages/Devices'
import Install from './pages/Install'
import Monitor from './pages/Monitor'

type Tab = 'devices' | 'install' | 'monitor'

export default function App() {
  const [tab, setTab] = useState<Tab>('devices')
  const [hub, setHub] = useState<HubInfo>()
  const [devices, setDevices] = useState<Record<string, Device>>({})
  const [updates, setUpdates] = useState<UpdateStatus>()
  const [net, setNet] = useState<NetworkStatus>()
  const [fwMsg, setFwMsg] = useState('')
  const [brokerOpen, setBrokerOpen] = useState(false)

  useEffect(() => {
    void window.dash.networkStatus().then(setNet)
  }, [])

  async function allowFirewall(): Promise<void> {
    setFwMsg('Confirmez la demande de Windows…')
    const ok = await window.dash.fixFirewall()
    setFwMsg(ok ? '' : "Le pare-feu n'a pas été modifié (demande refusée ?). Réessayez.")
    setNet(await window.dash.networkStatus())
  }

  useEffect(() => {
    void window.dash.hubInfo().then(setHub)
    void window.dash.listDevices().then((list) =>
      setDevices(Object.fromEntries(list.map((d) => [d.id, d])))
    )
    const offHa = window.dash.onHaChange((on) => setHub((h) => (h ? { ...h, haConnected: on } : h)))
    const offBroker = window.dash.onBrokerChange((b) => setHub((h) => (h ? { ...h, broker: b } : h)))
    const offDev = window.dash.onDeviceUpdate((d) => setDevices((all) => ({ ...all, [d.id]: d })))
    return () => { offHa(); offBroker(); offDev() }
  }, [])

  useEffect(() => {
    void window.dash.updateStatus().then(setUpdates)
    return window.dash.onUpdateStatus((st) => {
      setUpdates((prev) => {
        // Nouveaux programmes téléchargés : on recharge le catalogue
        if (prev && prev.firmware.version !== st.firmware.version) void window.dash.hubInfo().then(setHub)
        return st
      })
    })
  }, [])

  const fw = updates?.firmware
  const appUp = updates?.app
  const checking = fw?.state === 'checking' || appUp?.state === 'checking'
  const fwLabel = !fw
    ? ''
    : fw.state === 'checking'
      ? 'recherche…'
      : fw.state === 'updated'
        ? `mis à jour en v${fw.version}`
        : fw.state === 'error'
          ? `v${fw.version} (pas de connexion à GitHub)`
          : `v${fw.version}`

  const list = Object.values(devices).sort((a, b) =>
    (a.info?.name ?? a.id).localeCompare(b.info?.name ?? b.id)
  )
  const online = list.filter((d) => d.online).length

  return (
    <div className="app">
      <header>
        <div className="brand">DashEsp32</div>
        <nav>
          <button className={tab === 'devices' ? 'active' : ''} onClick={() => setTab('devices')}>
            Appareils <span className="badge">{online}/{list.length}</span>
          </button>
          <button className={tab === 'install' ? 'active' : ''} onClick={() => setTab('install')}>
            Installer une carte
          </button>
          <button className={tab === 'monitor' ? 'active' : ''} onClick={() => setTab('monitor')}>
            Moniteur série
          </button>
        </nav>
        <div className="hubinfo">
          {hub?.broker.mode === 'external' ? (
            <span className={hub.broker.connected ? '' : 'err'} title={hub.broker.error ?? ''}>
              Serveur MQTT externe : {hub.broker.host}:{hub.broker.port} · {hub.broker.connected ? 'connecté' : hub.broker.error ?? 'connexion…'}
            </span>
          ) : hub?.brokerError ? (
            <span className="err">{hub.brokerError}</span>
          ) : (
            <span>
              Serveur : {hub?.ips.join(', ') || '…'} · MQTT {hub?.mqttPort}
              {hub && ` · Home Assistant ${hub.haConnected ? 'connecté' : 'non connecté'}`}
            </span>
          )}
          {hub && (
            <button className="secondary small-btn" onClick={() => setBrokerOpen(true)}>Serveur MQTT</button>
          )}
        </div>
        <div className="updates">
          <span title={fw?.error ?? ''}>Programmes {fwLabel}</span>
          <button className="secondary small-btn" disabled={checking} onClick={() => void window.dash.checkUpdates()}>
            {checking ? 'Recherche…' : 'Mises à jour'}
          </button>
        </div>
      </header>
      {net?.firewallOk === false && (
        <div className="banner warn">
          Le pare-feu Windows peut empêcher les cartes de joindre ce PC (« Hub absent » sur l'écran).
          <button className="primary small-btn" onClick={allowFirewall}>Autoriser DashEsp32 dans le pare-feu</button>
          {fwMsg && <span className="small">{fwMsg}</span>}
        </div>
      )}
      {appUp?.state === 'downloading' && (
        <div className="banner">Téléchargement de la nouvelle version de l'application ({appUp.progress ?? 0} %)…</div>
      )}
      {appUp?.state === 'ready' && (
        <div className="banner">
          La version {appUp.latest} de l'application est prête.
          <button className="primary small-btn" onClick={() => void window.dash.installAppUpdate()}>
            Redémarrer et installer
          </button>
          <span className="muted small">Sinon, elle s'installera à la fermeture.</span>
        </div>
      )}
      <main>
        {hub && tab === 'devices' && (
          <Devices devices={list} hub={hub} onInstall={() => setTab('install')} />
        )}
        {hub && tab === 'install' && <Install hub={hub} onDone={() => setTab('devices')} />}
        {tab === 'monitor' && <Monitor hub={hub} />}
      </main>
      <PortPicker />
      {brokerOpen && hub && <BrokerSettings status={hub.broker} close={() => setBrokerOpen(false)} />}
    </div>
  )
}
