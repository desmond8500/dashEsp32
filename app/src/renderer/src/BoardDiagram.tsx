// Schéma de la carte : broches déclarées (relais R1…, entrées E1…) et leur état en direct.
// Un clic sur un relais le bascule.
import type { Device } from '../../shared/types'

interface Pin {
  label: string
  gpio?: number // absent = alimentation ou broche non utilisable
}

interface Layout {
  left: Pin[]
  right: Pin[]
  top: string // repère en haut du dessin (antenne, écran)
  bottom: string // repère en bas (prise USB)
  reserved: Record<number, string> // broches prises par la carte (USB, RS485, flash…)
  inputOnly?: number[] // broches qui ne peuvent pas piloter un relais
  strapping?: number[] // broches lues au démarrage : relais possible mais déconseillé
  generic?: boolean // disposition réelle inconnue : liste simple
}

const g = (n: number, label = `D${n}`): Pin => ({ label, gpio: n })
const pwr = (label: string): Pin => ({ label })

const LAYOUTS: Record<string, Layout> = {
  // DOIT ESP32 DevKit V1, 30 broches, vue de dessus, antenne en haut, USB en bas.
  esp32devkit: {
    left: [pwr('EN'), g(36, 'VP'), g(39, 'VN'), g(34), g(35), g(32), g(33), g(25), g(26), g(27), g(14), g(12), g(13), pwr('GND'), pwr('VIN')],
    right: [g(23), g(22), g(1, 'TX0'), g(3, 'RX0'), g(21), g(19), g(18), g(5), g(17, 'TX2'), g(16, 'RX2'), g(4), g(2), g(15), pwr('GND'), pwr('3V3')],
    top: 'antenne',
    bottom: 'USB',
    reserved: { 1: 'USB', 3: 'USB', 16: 'RS485', 17: 'RS485' },
    inputOnly: [34, 35, 36, 39],
    strapping: [0, 2, 5, 12, 15]
  },
  // Module ESP-12F / ESP8266MOD, vue de dessus, antenne en haut.
  esp8266: {
    left: [pwr('RST'), pwr('ADC'), pwr('EN'), g(16, 'IO16'), g(14, 'IO14'), g(12, 'IO12'), g(13, 'IO13'), pwr('VCC')],
    right: [g(1, 'TXD'), g(3, 'RXD'), g(5, 'IO5'), g(4, 'IO4'), g(0, 'IO0'), g(2, 'IO2'), g(15, 'IO15'), pwr('GND')],
    top: 'antenne',
    bottom: '',
    reserved: { 1: 'USB', 3: 'USB' },
    strapping: [0, 2, 15]
  },
  // JC3248W535 : disposition des connecteurs non confirmée, on liste les broches utilisées.
  jc3248w535: {
    left: [],
    right: [],
    top: 'écran 3,5"',
    bottom: 'USB',
    reserved: { 17: 'RS485', 18: 'RS485' },
    strapping: [0, 3, 45, 46],
    generic: true
  }
}

const ROW = 20
const W = 380
const BOARD_X = 130
const BOARD_W = W - 2 * BOARD_X

type Role = { kind: 'out' | 'in'; index: number }

export default function BoardDiagram({ d, onToggle }: { d: Device; onToggle: (i: number, v: boolean) => void }) {
  const info = d.info
  if (!info) return null
  if (!info.outPins || !info.inPins)
    return <p className="muted small">Schéma disponible avec le programme 0.6.2 ou plus : mettez la carte à jour.</p>

  const base = LAYOUTS[info.board] ?? { left: [], right: [], top: '', bottom: '', reserved: {}, generic: true }
  const roles = new Map<number, Role>()
  info.outPins.forEach((p, i) => roles.set(p, { kind: 'out', index: i }))
  info.inPins.forEach((p, i) => roles.set(p, { kind: 'in', index: i }))

  // Disposition générique : une rangée par broche utilisée.
  let layout = base
  if (base.generic) {
    const used = [...new Set([...info.outPins, ...info.inPins, ...(info.rs485 ? Object.keys(base.reserved).map(Number) : [])])].sort((a, b) => a - b)
    const pins = used.map((n) => g(n, `IO${n}`))
    const half = Math.ceil(pins.length / 2)
    layout = { ...base, left: pins.slice(0, half), right: pins.slice(half) }
  }

  const known = new Set([...layout.left, ...layout.right].map((p) => p.gpio).filter((n) => n !== undefined))
  const warnings: string[] = []
  for (const [pin, r] of roles) {
    const name = r.kind === 'out' ? `R${r.index + 1}` : `E${r.index + 1}`
    if (!known.has(pin)) warnings.push(`${name} : la broche ${pin} n'existe pas sur cette carte.`)
    else if (layout.reserved[pin] && (layout.reserved[pin] !== 'RS485' || info.rs485))
      warnings.push(`${name} : la broche ${pin} est déjà utilisée (${layout.reserved[pin]}).`)
    else if (r.kind === 'out' && layout.inputOnly?.includes(pin))
      warnings.push(`${name} : la broche ${pin} est une entrée seule, elle ne peut pas piloter un relais.`)
    else if (layout.strapping?.includes(pin))
      warnings.push(`${name} : la broche ${pin} est lue au démarrage de la carte, un relais ou un bouton branché dessus peut l'empêcher de démarrer.`)
  }

  const rows = Math.max(layout.left.length, layout.right.length, 4)
  const H = rows * ROW + 64
  const outs = d.state?.outputs ?? []
  const ins = d.state?.inputs ?? []

  const pinRow = (p: Pin, i: number, side: 'left' | 'right') => {
    const y = 38 + i * ROW + ROW / 2
    const edge = side === 'left' ? BOARD_X : BOARD_X + BOARD_W
    const dir = side === 'left' ? -1 : 1
    const role = p.gpio !== undefined ? roles.get(p.gpio) : undefined
    const reserved = p.gpio !== undefined && !role ? base.reserved[p.gpio] : undefined
    const on = role ? (role.kind === 'out' ? outs[role.index] : ins[role.index]) : false
    const cls = role ? `pin ${role.kind} ${on ? 'active' : ''}` : reserved ? 'pin reserved' : p.gpio === undefined ? 'pin power' : 'pin'
    const clickable = role?.kind === 'out' && d.online
    const badgeX = edge + dir * 92
    return (
      <g key={`${side}${i}`} className={cls}>
        <rect className="pad" x={edge - 5} y={y - 5} width={10} height={10} rx={2} />
        <text className="label" x={edge + dir * 10} y={y + 4} textAnchor={side === 'left' ? 'end' : 'start'}>
          {p.label}{p.gpio !== undefined && !p.label.endsWith(String(p.gpio)) ? ` (${p.gpio})` : ''}
        </text>
        {role && (
          <g
            className={clickable ? 'badge-g clickable' : 'badge-g'}
            onClick={clickable ? () => onToggle(role.index, !on) : undefined}
          >
            <title>
              {role.kind === 'out'
                ? `Relais ${role.index + 1} : ${on ? 'ON' : 'OFF'}${clickable ? ' (clic pour basculer)' : ''}`
                : `Entrée ${role.index + 1} : ${on ? 'active' : 'repos'}`}
            </title>
            <rect className="badge" x={badgeX - 17} y={y - 8} width={34} height={16} rx={8} />
            <text className="badge-t" x={badgeX} y={y + 4} textAnchor="middle">
              {role.kind === 'out' ? 'R' : 'E'}{role.index + 1}
            </text>
          </g>
        )}
        {reserved && (
          <text className="reserved-t" x={badgeX} y={y + 4} textAnchor="middle">{reserved}</text>
        )}
      </g>
    )
  }

  return (
    <div className="board-diagram">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Schéma des broches de la carte">
        <rect className="board" x={BOARD_X} y={14} width={BOARD_W} height={H - 28} rx={8} />
        <text className="board-t" x={W / 2} y={30} textAnchor="middle">{layout.top}</text>
        <text className="board-t" x={W / 2} y={H / 2 + 4} textAnchor="middle">{info.board}</text>
        <text className="board-t" x={W / 2} y={H - 22} textAnchor="middle">{layout.bottom}</text>
        {layout.left.map((p, i) => pinRow(p, i, 'left'))}
        {layout.right.map((p, i) => pinRow(p, i, 'right'))}
      </svg>
      <div className="legend small">
        <span><i className="sw out" /> relais (clic pour basculer)</span>
        <span><i className="sw in" /> entrée</span>
        <span><i className="sw active" /> allumé / active</span>
        {base.generic && <span className="muted">Disposition indicative : seules les broches utilisées sont dessinées.</span>}
      </div>
      {info.outPins.length + info.inPins.length === 0 && (
        <p className="muted small">Aucune broche déclarée : indiquez-les dans « Réglages ».</p>
      )}
      {warnings.map((w) => <p key={w} className="err small">{w}</p>)}
    </div>
  )
}
