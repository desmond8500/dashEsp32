// Liste des cartes connectées au broker de l'application, avec pilotage et réglages.
import { useState } from 'react'
import type { Device, HubInfo, NodeState } from '../../../shared/types'
import BoardDiagram from '../BoardDiagram'

const parsePins = (s: string): number[] =>
  s.split(/[,; ]+/).map((x) => parseInt(x, 10)).filter((n) => Number.isFinite(n) && n >= 0)

function signal(rssi?: number): string {
  if (rssi === undefined) return ''
  if (rssi > -60) return 'excellent'
  if (rssi > -70) return 'bon'
  if (rssi > -80) return 'faible'
  return 'très faible'
}

export default function Devices({
  devices, hub, onInstall
}: { devices: Device[]; hub: HubInfo; onInstall: () => void }) {
  if (devices.length === 0)
    return (
      <div className="page empty">
        <h2>Aucune carte pour le moment</h2>
        <p className="muted">
          Les cartes installées apparaissent ici dès qu'elles se connectent au Wi-Fi.
          Le PC et les cartes doivent être sur le même réseau.
        </p>
        <button className="primary" onClick={onInstall}>Installer une carte</button>
      </div>
    )
  return (
    <div className="page devices">
      {devices.map((d) => <DeviceCard key={d.id} d={d} hub={hub} />)}
    </div>
  )
}

function DeviceCard({ d, hub }: { d: Device; hub: HubInfo }) {
  const [settings, setSettings] = useState(false)
  const [diagram, setDiagram] = useState(false)
  const [msg, setMsg] = useState('')
  const info = d.info
  const program = hub.catalog.programs.find((p) => info && p.builds[info.board])
  const updatable = program && info && program.version !== info.fw
  const board = hub.catalog.boards.find((b) => b.id === info?.board)

  const run = async (fn: () => Promise<unknown>, ok?: string): Promise<void> => {
    try {
      await fn()
      if (ok) setMsg(ok)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
  }
  const setOut = (i: number, value: boolean): Promise<void> =>
    run(() => window.dash.send(d.id, 'cmd', { out: i, value }))

  return (
    <section className={`card device ${d.online ? '' : 'offline'}`}>
      <div className="device-head">
        <span className={`dot ${d.online ? 'on' : ''}`} />
        <div className="grow">
          <h3>{info?.name ?? d.id}</h3>
          <div className="muted small">
            {d.id} · {board?.name ?? info?.board ?? '?'} · v{info?.fw ?? '?'} · {info?.ip ?? ''}
            {d.state && ` · signal ${signal(d.state.rssi)} (${d.state.rssi} dBm)`}
          </div>
        </div>
        <div className="actions">
          {updatable && d.online && (
            <button
              className="primary"
              onClick={() => run(() => window.dash.ota(d.id, program!.id), 'Mise à jour envoyée, la carte va redémarrer')}
            >
              Mettre à jour (v{program!.version})
            </button>
          )}
          <button className="secondary" onClick={() => setDiagram(!diagram)}>Schéma</button>
          <button className="secondary" onClick={() => setSettings(!settings)}>Réglages</button>
          <button className="secondary" disabled={!d.online}
            onClick={() => run(() => window.dash.send(d.id, 'cmd', { restart: true }), 'Redémarrage demandé')}>
            Redémarrer
          </button>
          {!d.online && (
            <button className="secondary" onClick={() => run(() => window.dash.forget(d.id))}>Oublier</button>
          )}
        </div>
      </div>

      {msg && <p className="muted small">{msg}</p>}
      {info?.safeMode && (
        <p className="err small">
          Mode sans écran : la carte a planté plusieurs fois de suite au démarrage (dernière cause : {info.reset}).
        </p>
      )}
      {info?.reset && !info.safeMode && ['plantage', 'watchdog', 'tension trop basse'].includes(info.reset) && (
        <p className="err small">Dernier redémarrage : {info.reset}.</p>
      )}
      {d.ota && d.ota.status !== 'requested' && (
        <p className={d.ota.status === 'failed' ? 'err small' : 'muted small'}>
          Mise à jour : {d.ota.status} {d.ota.error ?? ''}
        </p>
      )}

      {info && (
        <p className="muted small">
          Home Assistant : {info.ha === undefined
            ? 'non pris en charge par ce programme (mettre la carte à jour en 0.6.0 ou plus)'
            : !info.ha
              ? 'désactivé dans les réglages'
              : d.ha?.length
                ? `annoncée (${d.ha.length} entité${d.ha.length > 1 ? 's' : ''})`
                : 'pas encore annoncée'}
        </p>
      )}
      {d.state && (d.state.outputs.length > 0 || d.state.inputs.length > 0) && (
        <div className="io">
          {d.state.outputs.map((v, i) => (
            <button key={`o${i}`} className={`toggle ${v ? 'on' : ''}`} disabled={!d.online} onClick={() => setOut(i, !v)}>
              Sortie {i + 1} : {v ? 'ON' : 'OFF'}
            </button>
          ))}
          {d.state.inputs.map((v, i) => (
            <span key={`i${i}`} className={`pill ${v ? 'on' : ''}`}>Entrée {i + 1} : {v ? 'active' : 'repos'}</span>
          ))}
        </div>
      )}
      {d.state && d.state.outputs.length === 0 && d.state.inputs.length === 0 && (
        <p className="muted small">Aucune sortie ni entrée déclarée. Ouvrez les réglages pour indiquer les broches.</p>
      )}

      {Object.keys(d.nodes).length > 0 && (
        <div className="nodes">
          <h4>Modules sur le bus RS485</h4>
          {Object.values(d.nodes).map((n) => <NodeRow key={n.addr} d={d} n={n} run={run} />)}
        </div>
      )}

      {diagram && info && <BoardDiagram d={d} onToggle={(i, v) => void setOut(i, v)} />}
      {settings && info && <Settings d={d} close={() => setSettings(false)} run={run} />}
    </section>
  )
}

function NodeRow({ d, n, run }: {
  d: Device; n: NodeState; run: (fn: () => Promise<unknown>) => Promise<void>
}) {
  return (
    <div className="node">
      <span className={`dot ${n.online ? 'on' : ''}`} />
      <strong>Nœud {n.addr}</strong>
      {n.online ? (
        <>
          <span className="muted small">type {n.type} · v{n.fw}</span>
          <div className="io">
            {n.coils?.map((v, i) => (
              <button key={i} className={`toggle small ${v ? 'on' : ''}`} disabled={!d.online}
                onClick={() => run(() => window.dash.send(d.id, `node/${n.addr}/cmd`, { coil: 10 + i, value: !v }))}>
                R{i + 1}
              </button>
            ))}
            {n.inputs?.map((v, i) => <span key={`i${i}`} className={`pill small ${v ? 'on' : ''}`}>E{i + 1}</span>)}
            {n.iregs?.some((v) => v !== 0) && (
              <span className="muted small">Mesures : {n.iregs.join(' · ')}</span>
            )}
          </div>
        </>
      ) : (
        <span className="muted small">ne répond pas</span>
      )}
    </div>
  )
}

function Settings({ d, close, run }: {
  d: Device; close: () => void; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void>
}) {
  const info = d.info!
  const [name, setName] = useState(info.name)
  const [outputs, setOutputs] = useState('')
  const [inputs, setInputs] = useState('')
  const [activeLow, setActiveLow] = useState(false)
  const [nodes, setNodes] = useState(info.nodes.join(', '))
  const [ha, setHa] = useState(info.ha !== false)

  const save = (): Promise<void> =>
    run(async () => {
      const cfg: Record<string, unknown> = { name, nodes: parsePins(nodes).filter((a) => a >= 1 && a <= 247) }
      if (outputs.trim()) { cfg.outputs = parsePins(outputs); cfg.outputsActiveLow = activeLow }
      if (inputs.trim()) cfg.inputs = parsePins(inputs)
      if (info.ha !== undefined) cfg.ha = { discovery: ha }
      await window.dash.send(d.id, 'config', cfg)
      close()
    }, 'Réglages envoyés')

  return (
    <div className="settings">
      <div className="grid2">
        <label>Nom<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>
          Broches des sorties (relais), ex. 12, 13
          <input value={outputs} placeholder={`${info.outputs} déclarée(s), laisser vide pour ne pas changer`} onChange={(e) => setOutputs(e.target.value)} />
        </label>
        <label>
          Broches des entrées (boutons), ex. 14
          <input value={inputs} placeholder={`${info.inputs} déclarée(s), laisser vide pour ne pas changer`} onChange={(e) => setInputs(e.target.value)} />
        </label>
        {info.rs485 && (
          <label>
            Adresses des nœuds RS485, ex. 1, 2, 3
            <input value={nodes} onChange={(e) => setNodes(e.target.value)} />
          </label>
        )}
      </div>
      <label className="check">
        <input type="checkbox" checked={activeLow} onChange={(e) => setActiveLow(e.target.checked)} />
        Relais actifs à l'état bas (cas de la plupart des modules relais)
      </label>
      {info.ha !== undefined && (
        <label className="check">
          <input type="checkbox" checked={ha} onChange={(e) => setHa(e.target.checked)} />
          Visible dans Home Assistant (découverte MQTT)
        </label>
      )}
      <div className="actions">
        <button className="secondary" onClick={close}>Annuler</button>
        <button className="primary" onClick={save}>Enregistrer</button>
      </div>
    </div>
  )
}
