// Moniteur série, comme dans l'IDE Arduino.
import { useEffect, useRef, useState } from 'react'
import { SerialSession, explainSerialError, pickPort } from '../lib/serial'
import type { HubInfo } from '../../../shared/types'
import Diagnose from '../Diagnose'

const BAUDS = [9600, 19200, 57600, 74880, 115200, 230400, 460800]

export default function Monitor({ hub }: { hub?: HubInfo }) {
  const [session, setSession] = useState<SerialSession | null>(null)
  const [baud, setBaud] = useState(115200)
  const [lines, setLines] = useState<string[]>([])
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const logRef = useRef<HTMLPreElement>(null)

  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight)
  }, [lines])
  useEffect(() => () => void session?.close(), [session])

  async function connect(): Promise<void> {
    setError('')
    try {
      const port = await pickPort()
      const s = new SerialSession(port)
      await s.open(baud)
      s.onLine((l) => setLines((all) => [...all.slice(-2000), l]))
      setSession(s)
    } catch (e) {
      if (e instanceof Error && e.name !== 'NotFoundError') setError(explainSerialError(e))
    }
  }

  async function disconnect(): Promise<void> {
    await session?.close()
    setSession(null)
  }

  async function send(): Promise<void> {
    if (!session || !input) return
    await session.write(input + '\n')
    setLines((all) => [...all, '> ' + input])
    setInput('')
  }

  return (
    <div className="page monitor">
      <div className="toolbar">
        <select value={baud} onChange={(e) => setBaud(Number(e.target.value))} disabled={!!session}>
          {BAUDS.map((b) => <option key={b} value={b}>{b} bauds</option>)}
        </select>
        {session ? (
          <button className="secondary" onClick={disconnect}>Déconnecter</button>
        ) : (
          <button className="primary" onClick={connect}>Connecter</button>
        )}
        <button className="secondary" onClick={() => setLines([])}>Effacer</button>
        <button
          className="secondary"
          disabled={!session}
          onClick={() => void session?.write('{"cmd":"info"}\n')}
        >
          Infos de la carte
        </button>
        {error && <span className="err">{error}</span>}
      </div>
      {session && hub && <Diagnose session={session} hub={hub} />}
      <pre className="log big" ref={logRef}>{lines.join('\n')}</pre>
      <div className="toolbar">
        <input
          className="grow"
          value={input}
          placeholder="Texte à envoyer (Entrée)"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void send()}
          disabled={!session}
        />
        <button onClick={send} disabled={!session}>Envoyer</button>
      </div>
    </div>
  )
}
