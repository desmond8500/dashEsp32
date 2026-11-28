// Installer une carte : flash du programme prédéfini puis configuration Wi-Fi par USB.
import { useEffect, useState } from 'react'
import type { HubInfo, Profile } from '../../../shared/types'
import { SerialSession, explainSerialError, flash, isNativeUsb, pickPort, waitForPort } from '../lib/serial'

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
  const external = hub.broker.mode === 'external'
  const [phase, setPhase] = useState<Phase>('form')
  const [progress, setProgress] = useState(0)
  const [logs, setLogs] = useState<string[]>([])
  const [error, setError] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [silent, setSilent] = useState(false) // aucune ligne reçue de la carte
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [encrypted, setEncrypted] = useState(true)
  const [profileId, setProfileId] = useState('')
  const [profileName, setProfileName] = useState('')
  const [profileMsg, setProfileMsg] = useState('')

  const reloadProfiles = async (): Promise<Profile[]> => {
    const r = await window.dash.listProfiles()
    setProfiles(r.profiles)
    setEncrypted(r.encrypted)
    return r.profiles
  }

  function applyProfile(p: Profile | undefined): void {
    setProfileId(p?.id ?? '')
    setProfileName(p?.name ?? '')
    setProfileMsg('')
    if (!p) return
    if (boards.some((b) => b.id === p.board)) setBoard(p.board)
    if (programs.some((x) => x.id === p.programId)) setProgramId(p.programId)
    setSsid(p.ssid)
    setPass(p.pass)
    setSite(p.site || 'maison')
    try { localStorage.setItem('lastProfile', p.id) } catch { /* stockage indisponible */ }
  }

  useEffect(() => {
    void reloadProfiles().then((list) => {
      let last: string | null = null
      try { last = localStorage.getItem('lastProfile') } catch { /* stockage indisponible */ }
      applyProfile(list.find((p) => p.id === last))
    })
  }, [])

  async function saveCurrentProfile(): Promise<void> {
    const pname = profileName.trim()
    if (!pname) { setProfileMsg('Donnez un nom au profil'); return }
    const current = profiles.find((p) => p.id === profileId)
    const id = current && current.name === pname ? current.id : ''
    const saved = await window.dash.saveProfile({ id, name: pname, board, programId, ssid, pass, site })
    await reloadProfiles()
    setProfileId(saved.id)
    try { localStorage.setItem('lastProfile', saved.id) } catch { /* stockage indisponible */ }
    setProfileMsg(`Profil « ${pname} » enregistré`)
  }

  async function deleteCurrentProfile(): Promise<void> {
    if (!profileId) return
    await window.dash.deleteProfile(profileId)
    await reloadProfiles()
    setProfileMsg('Profil supprimé')
    setProfileId('')
  }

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
        // Serveur externe : adresse, utilisateur et mot de passe fournis par l'application.
        mqtt: external ? await window.dash.boardMqtt() : { host, port: hub.mqttPort, user: '', pass: '' }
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
      setError(explainSerialError(e))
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
      setError(explainSerialError(e))
      setPhase('error')
    }
  }

  const busy = phase === 'flashing' || phase === 'configuring'

  return (
    <div className="page install">
      <section className="card">
        <h2>Profil enregistré</h2>
        <div className="toolbar wrap">
          <select value={profileId} onChange={(e) => applyProfile(profiles.find((p) => p.id === e.target.value))} disabled={busy}>
            <option value="">{profiles.length ? '— Choisir un profil —' : 'Aucun profil enregistré'}</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.ssid || 'sans Wi-Fi'})</option>)}
          </select>
          <input
            value={profileName}
            placeholder="Nom du profil, ex. Maison - relais"
            onChange={(e) => setProfileName(e.target.value)}
            disabled={busy}
          />
          <button className="secondary" onClick={saveCurrentProfile} disabled={busy}>Enregistrer</button>
          {profileId && <button className="secondary" onClick={deleteCurrentProfile} disabled={busy}>Supprimer</button>}
        </div>
        <p className="muted small">
          Un profil retient la carte, le programme, le Wi-Fi (nom et mot de passe) et le site, pour les recharger en un clic.
          {encrypted ? ' Le mot de passe est chiffré par le système.' : ' Attention : ce système ne permet pas de chiffrer le mot de passe, il est enregistré sans chiffrement sur ce PC.'}
        </p>
        {profileMsg && <p className="muted small">{profileMsg}</p>}
      </section>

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
          {external ? (
            <label>
              Serveur MQTT
              <input value={`${hub.broker.host}:${hub.broker.port} (serveur externe)`} disabled />
            </label>
          ) : (
          <label>
            Adresse de ce PC (vue par la carte)
            <select value={host} onChange={(e) => setHost(e.target.value)} disabled={busy}>
              {hub.ipDetails.map((ip) => (
                <option key={ip.address} value={ip.address}>
                  {ip.address} ({ip.iface}{ip.virtual ? ', virtuelle' : ''})
                </option>
              ))}
            </select>
            {hub.ipDetails.find((i) => i.address === host)?.virtual && (
              <span className="err">Carte réseau virtuelle : les cartes ne pourront pas joindre cette adresse.</span>
            )}
          </label>
          )}
        </div>
      </section>

      <section className="card">
        <h2>3. Brancher et installer</h2>
        <p className="muted">
          Branchez la carte en USB puis cliquez. Si le flash ne démarre pas, maintenez le bouton BOOT
          de la carte pendant la connexion.
        </p>
        <button className="primary" onClick={start} disabled={busy || !site || (!external && !host) || (doFlash && missing)}>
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
            <p className="muted small">Si la carte est configurée mais affiche « Hub absent », utilisez le bouton « Diagnostiquer » de l'onglet Moniteur série.</p>
          </div>
        )}
        {logs.length > 0 && <pre className="log">{logs.join('\n')}</pre>}
      </section>
    </div>
  )
}
