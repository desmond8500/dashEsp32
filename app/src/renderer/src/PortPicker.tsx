// Fenêtre de choix du port USB, affichée quand l'application demande un port.
import { useEffect, useState } from 'react'
import type { SerialPortChoice } from '../../shared/types'

// Puces USB-série courantes sur les cartes ESP
const KNOWN: Record<string, string> = {
  '1a86': 'CH340',
  '10c4': 'CP210x',
  '0403': 'FTDI',
  '303a': 'ESP32 USB natif'
}

export default function PortPicker() {
  const [ports, setPorts] = useState<SerialPortChoice[] | null>(null)

  useEffect(() => window.dash.onChooseSerialPort(setPorts), [])
  if (!ports) return null

  const choose = (id: string): void => {
    window.dash.chooseSerialPort(id)
    setPorts(null)
  }

  return (
    <div className="modal-bg" onClick={() => choose('')}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Choisir le port USB de la carte</h3>
        {ports.length === 0 && (
          <p className="muted">
            Aucun port détecté. Branchez la carte avec un câble USB de données, puis réessayez.
            Sous Windows, le pilote CH340 ou CP210x peut être nécessaire.
          </p>
        )}
        <ul className="ports">
          {ports.map((p) => (
            <li key={p.portId}>
              <button onClick={() => choose(p.portId)}>
                <strong>{p.portName}</strong>
                <span className="muted">
                  {p.displayName ?? ''} {p.vendorId && KNOWN[p.vendorId.toLowerCase()] ? `(${KNOWN[p.vendorId.toLowerCase()]})` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="actions">
          <button className="secondary" onClick={() => choose('')}>Annuler</button>
        </div>
      </div>
    </div>
  )
}
