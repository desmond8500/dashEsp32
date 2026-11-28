// Choix du serveur MQTT : intégré à l'application, ou externe (Mosquitto de Home Assistant
// sur un Raspberry Pi, toujours allumé). Peut basculer les cartes en ligne vers le nouveau serveur.
import { useState } from 'react'
import type { BrokerStatus } from '../../shared/types'

export default function BrokerSettings({ status, close }: { status: BrokerStatus; close: () => void }) {
  const [mode, setMode] = useState(status.mode)
  const [host, setHost] = useState(status.host)
  const [port, setPort] = useState(String(status.port || 1883))
  const [user, setUser] = useState(status.user)
  const [pass, setPass] = useState('')
  const [move, setMove] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()

  const settings = (): Parameters<typeof window.dash.applyBroker>[0] => ({
    mode, host: host.trim(), port: Number(port) || 1883, user: user.trim(), pass
  })
  const external = mode === 'external'
  const changed = mode !== status.mode || (external && (host.trim() !== status.host || Number(port) !== status.port || user.trim() !== status.user || pass !== ''))

  async function test(): Promise<void> {
    setBusy(true)
    setMsg({ ok: true, text: 'Test de la connexion…' })
    const r = await window.dash.testBroker(settings())
    setMsg(r.ok ? { ok: true, text: `Connexion réussie à ${host}:${port}.` } : { ok: false, text: r.error ?? 'Échec' })
    setBusy(false)
  }

  async function save(): Promise<void> {
    setBusy(true)
    setMsg({ ok: true, text: external ? 'Test puis bascule vers le serveur externe…' : 'Retour au serveur intégré…' })
    try {
      const r = await window.dash.applyBroker(settings(), move)
      setMsg({
        ok: true,
        text: move
          ? `Serveur enregistré. ${r.moved} carte(s) en ligne basculée(s) ; elles réapparaissent dans « Appareils » d'ici une minute.`
          : 'Serveur enregistré.'
      })
      setTimeout(close, 2500)
    } catch (e) {
      const text = e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e)
      setMsg({ ok: false, text })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-bg" onClick={busy ? undefined : close}>
      <div className="modal broker" onClick={(e) => e.stopPropagation()}>
        <h3>Serveur MQTT</h3>
        <label className="check">
          <input type="radio" checked={!external} onChange={() => setMode('internal')} disabled={busy} />
          Serveur intégré à cette application (le PC doit rester allumé)
        </label>
        <label className="check">
          <input type="radio" checked={external} onChange={() => setMode('external')} disabled={busy} />
          Serveur externe (Mosquitto de Home Assistant, Raspberry Pi…)
        </label>
        {external && (
          <div className="grid2">
            <label>Adresse<input value={host} placeholder="ex. 192.168.2.50" onChange={(e) => setHost(e.target.value)} disabled={busy} /></label>
            <label>Port<input value={port} onChange={(e) => setPort(e.target.value)} disabled={busy} /></label>
            <label>Utilisateur<input value={user} onChange={(e) => setUser(e.target.value)} disabled={busy} /></label>
            <label>
              Mot de passe
              <input type="password" value={pass} placeholder={status.hasPass ? 'inchangé' : ''} onChange={(e) => setPass(e.target.value)} disabled={busy} />
            </label>
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} disabled={busy} />
          Basculer aussi les cartes en ligne vers ce serveur
        </label>
        {msg && <p className={msg.ok ? 'muted small' : 'err small'}>{msg.text}</p>}
        <div className="actions">
          {external && <button className="secondary" onClick={test} disabled={busy || !host.trim()}>Tester</button>}
          <button className="secondary" onClick={close} disabled={busy}>Fermer</button>
          <button className="primary" onClick={save} disabled={busy || !changed || (external && !host.trim())}>Enregistrer</button>
        </div>
      </div>
    </div>
  )
}
