import { useEffect, useState } from 'react'
import type { Device, HubInfo } from '../../shared/types'
import PortPicker from './PortPicker'
import Devices from './pages/Devices'
import Install from './pages/Install'
import Monitor from './pages/Monitor'

type Tab = 'devices' | 'install' | 'monitor'

export default function App() {
  const [tab, setTab] = useState<Tab>('devices')
  const [hub, setHub] = useState<HubInfo>()
  const [devices, setDevices] = useState<Record<string, Device>>({})

  useEffect(() => {
    void window.dash.hubInfo().then(setHub)
    void window.dash.listDevices().then((list) =>
      setDevices(Object.fromEntries(list.map((d) => [d.id, d])))
    )
    return window.dash.onDeviceUpdate((d) => setDevices((all) => ({ ...all, [d.id]: d })))
  }, [])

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
          {hub?.brokerError ? (
            <span className="err">{hub.brokerError}</span>
          ) : (
            <span>
              Serveur : {hub?.ips.join(', ') || '…'} · MQTT {hub?.mqttPort}
            </span>
          )}
        </div>
      </header>
      <main>
        {hub && tab === 'devices' && (
          <Devices devices={list} hub={hub} onInstall={() => setTab('install')} />
        )}
        {hub && tab === 'install' && <Install hub={hub} onDone={() => setTab('devices')} />}
        {tab === 'monitor' && <Monitor />}
      </main>
      <PortPicker />
    </div>
  )
}
