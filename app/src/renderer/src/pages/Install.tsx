// Installer une carte : flash du programme prédéfini puis configuration Wi-Fi par USB.
import { useState } from 'react'
import type { HubInfo } from '../../../shared/types'
import { SerialSession, flash, isNativeUsb, pickPort, waitForPort } from '../lib/serial'

type Phase = 'form' | 'flashing' | 'configuring' | 'done' | 'error'

export default function Install({ hub, onDone }: { hub: HubInfo; onDone: () => void }) {
  const { boards, programs } = hub.catalog
  const [board, setBoard] = useState(boards[0]?.id ?? '')
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const [doFlash, setDoFlash] = useState(true)
  const [ssid, setSsid] = useState('')
  const [pass, setPass] = useState('')
  const [name, setName] = useState('')
  const [site, setSite] = useState('maison')
  const [host, setHost] = useState(hub.ips[0] ?? '')
  const [phase, setPhase] = useState<Phase>('form')
  const [progress, setProgress] = useState(0)
  const [logs, setLogs] = useState<string[]>([])
  const [error, setError] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [silent, setSilent] = useState(false) // aucune ligne reçue de la carte

  const program = programs.find((p) => p.id === programId)
  const build = program?.builds[board]
  const missing = build ? hub.missingFiles.includes(build.flash) : true
  const log = (l: string): void => setLogs((all) => [...all.slice(-300), l])

  // Envoie le Wi-Fi et l'adresse du hub à la carte par USB.
  async function configure(port: SerialPort): Promise<void> {
    log('Configuration du Wi-Fi par USB…')
    const s = new SerialSession(port)
    await s.open(115200)
    s.onLine((l) => log(l))
    try {
      if (!s.isNativeUsb()) {
        log('Redémarrage de la carte en mode normal')
        await s.resetToRun().catch(() => {})
      }
      log('En attente de la carte (jusqu\'à 30 s)…')
      const reply = await s.command({
        cmd: 'setup',
        name,
        site,
        wifi: ssid ? { ssid, pass } : undefined,
        mqtt: { host, port: hub.mqttPort }
      })
      if (!reply.ok) throw new Error("La carte n'a pas pu enregistrer la configuration")
      setDeviceId(String(reply.id ?? ''))
    } catch (e) {
      setSilent(s.linesReceived === 0)
      throw e
    } finally {
      await s.close()
    }
  }

  async function retryConfig(): Promise<void> {
    setError('')
    let port: SerialPort
    try {
      port = await pickPort()
    } catch {
      return
    }
    try {
      setPhase('configuring')
      await configure(port)
      setPhase('done')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPhase('error')
    }
  }

  async function start(): Promise<void> {
    setError('')
    setLogs([])
    setProgress(0)
    let port: SerialPort
    try {
      port = await pickPort()
    } catch {
      return // choix annulé
    }
    try {
      if (doFlash && build) {
        setPhase('flashing')
        log(`Lecture du programme ${build.flash}`)
        const image = await window.dash.readFirmware(build.flash)
        await flash(port, image, log, setProgress)
        if (isNativeUsb(port)) port = await waitForPort(port, log)
      }
      setPhase('configuring')
      await configure(port)
      setPhase('done')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPhase('error')
    }
  }

  const busy = phase === 'flashing' || phase === 'configuring'

  return (
    <div className="page install">
      <section className="card">
        <h2>1. La carte</h2>
        <div className="grid2">
          <label>
            Type de carte
            <select value={board} onChange={(e) => setBoard(e.target.value)} disabled={busy}>
              {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>
            Programme
            <select value={programId} onChange={(e) => setProgramId(e.target.value)} disabled={busy}>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.version})</option>)}
            </select>
          </label>
        </div>
        {program && <p className="muted">{program.description}</p>}
        <label className="check">
          <input type="checkbox" checked={doFlash} onChange={(e) => setDoFlash(e.target.checked)} disabled={busy} />
          Installer le programme (décocher pour seulement changer le Wi-Fi d'une carte déjà installée)
        </label>
        {doFlash && missing && (
          <p className="err">
            Ce programme n'est pas inclus dans cette version de l'application. Installez la version
            publiée sur GitHub (Releases), qui contient les programmes compilés.
          </p>
        )}
      </section>

      <section className="card">
        <h2>2. Le réseau</h2>
        <div className="grid2">
          <label>Nom du Wi-Fi<input value={ssid} onChange={(e) => setSsid(e.target.value)} disabled={busy} /></label>
          <label>Mot de passe<input type="password" value={pass} onChange={(e) => setPass(e.target.value)} disabled={busy} /></label>
          <label>Nom de la carte<input value={name} placeholder="ex. Salon" onChange={(e) => setName(e.target.value)} disabled={busy} /></label>
          <label>Site<input value={site} onChange={(e) => setSite(e.target.value)} disabled={busy} /></label>
          <label>
            Adresse de ce PC (vue par la carte)
            <select value={host} onChange={(e) => setHost(e.target.value)} disabled={busy}>
              {hub.ips.map((ip) => <option key={ip}>{ip}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="card">
        <h2>3. Brancher et installer</h2>
        <p className="muted">
          Branchez la carte en USB puis cliquez. Si le flash ne démarre pas, maintenez le bouton BOOT
          de la carte pendant la connexion.
        </p>
        <button className="primary" onClick={start} disabled={busy || !site || !host || (doFlash && missing)}>
          {doFlash ? 'Installer sur la carte' : 'Configurer la carte'}
        </button>
        {phase === 'flashing' && (
          <div className="progress"><div style={{ width: `${progress}%` }} /><span>{progress} %</span></div>
        )}
        {phase === 'configuring' && <p>Configuration en cours, la carte redémarre…</p>}
        {phase === 'done' && (
          <div className="ok">
            Carte {deviceId} prête. Elle va se connecter au Wi-Fi et apparaître dans les appareils.
            <button className="secondary" onClick={onDone}>Voir les appareils</button>
          </div>
        )}
        {phase === 'error' && (
          <div className="err">
            <p>{error}.</p>
            {silent ? (
              <p>
                La carte n'a rien envoyé du tout. Elle est sans doute restée en mode programmation :
                relâchez le bouton BOOT (ou retirez le fil GPIO0 de la masse sur un module nu), appuyez
                sur RESET ou débranchez puis rebranchez la carte, puis cliquez « Réessayer la configuration ».
                Vérifiez aussi que c'est le bon port.
              </p>
            ) : (
              <p>
                La carte envoie des messages mais ne répond pas à la configuration. Vérifiez qu'elle a bien
                reçu le programme DashEsp32 (cochez « Installer le programme » et recommencez).
              </p>
            )}
            <button className="secondary" onClick={retryConfig}>Réessayer la configuration</button>
          </div>
        )}
        {logs.length > 0 && <pre className="log">{logs.join('\n')}</pre>}
      </section>
    </div>
  )
}
