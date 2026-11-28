// Liaison USB avec les cartes : flash (esptool-js) et commandes JSON du firmware.
import { ESPLoader, Transport } from 'esptool-js'

export type Log = (line: string) => void

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export const isNativeUsb = (port: SerialPort): boolean => port.getInfo().usbVendorId === 0x303a

// Après un redémarrage, une carte en USB natif disparaît puis réapparaît :
// on retrouve son port (même identifiant USB) sans redemander à l'utilisateur.
export async function waitForPort(old: SerialPort, log: Log, timeoutMs = 10000): Promise<SerialPort> {
  const { usbVendorId, usbProductId } = old.getInfo()
  log('La carte redémarre, recherche de son port USB…')
  await sleep(1500)
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const ports = await navigator.serial.getPorts()
    const match = ports.find((p) => {
      const i = p.getInfo()
      return i.usbVendorId === usbVendorId && i.usbProductId === usbProductId
    })
    if (match) {
      // On ne l'ouvre pas ici : ouvrir et refermer le port USB natif peut
      // faire redémarrer la carte. On laisse simplement le temps au port d'être prêt.
      await sleep(1000)
      log('Port retrouvé')
      return match
    }
    await sleep(700)
  }
  log('Port non retrouvé automatiquement')
  return old
}

// Ouvre la fenêtre de choix de port (gérée par PortPicker).
export async function pickPort(): Promise<SerialPort> {
  return navigator.serial.requestPort()
}

export async function flash(
  port: SerialPort,
  image: Uint8Array,
  log: Log,
  onProgress: (pct: number) => void
): Promise<string> {
  const transport = new Transport(port, false)
  const loader = new ESPLoader({
    transport,
    baudrate: 460800,
    terminal: { clean: () => {}, writeLine: log, write: log }
  })
  try {
    const chip = await loader.main()
    log(`Puce détectée : ${chip}`)
    await loader.writeFlash({
      fileArray: [{ data: image, address: 0 }],
      flashMode: 'keep',
      flashFreq: 'keep',
      flashSize: 'keep',
      eraseAll: false,
      compress: true,
      reportProgress: (_i, written, total) => onProgress(Math.round((written / total) * 100))
    })
    log('Écriture terminée, redémarrage de la carte')
    await loader.after('hard_reset')
    return chip
  } finally {
    await transport.disconnect().catch(() => {})
  }
}

// Session série texte : lecture ligne par ligne + envoi.
export class SerialSession {
  private reader?: ReadableStreamDefaultReader<Uint8Array>
  private buffer = ''
  private closed = false
  private listeners = new Set<(line: string) => void>()

  constructor(readonly port: SerialPort) {}

  linesReceived = 0

  async open(baudRate = 115200): Promise<void> {
    if (!this.port.readable) await this.port.open({ baudRate })
    this.closed = false
    void this.readLoop()
  }

  isNativeUsb(): boolean {
    return isNativeUsb(this.port)
  }

  // Redémarre la carte en mode normal par les lignes DTR/RTS (circuit d'auto-reset
  // des cartes de développement). Sans effet sur un module nu.
  async resetToRun(): Promise<void> {
    await this.port.setSignals({ dataTerminalReady: false, requestToSend: true })
    await new Promise((r) => setTimeout(r, 120))
    await this.port.setSignals({ dataTerminalReady: false, requestToSend: false })
  }

  onLine(cb: (line: string) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private async readLoop(): Promise<void> {
    const decoder = new TextDecoder()
    while (!this.closed && this.port.readable) {
      this.reader = this.port.readable.getReader()
      try {
        for (;;) {
          const { value, done } = await this.reader.read()
          if (done) break
          this.buffer += decoder.decode(value, { stream: true })
          let i: number
          while ((i = this.buffer.search(/\r?\n/)) >= 0) {
            const line = this.buffer.slice(0, i)
            this.buffer = this.buffer.slice(i + (this.buffer[i] === '\r' ? 2 : 1))
            this.linesReceived++
            this.listeners.forEach((l) => l(line))
          }
        }
      } catch {
        // erreur de lecture (carte débranchée, reset) : on réessaie si la session est ouverte
      } finally {
        this.reader.releaseLock()
      }
    }
  }

  async write(text: string): Promise<void> {
    const writer = this.port.writable!.getWriter()
    try {
      await writer.write(new TextEncoder().encode(text))
    } finally {
      writer.releaseLock()
    }
  }

  async close(): Promise<void> {
    this.closed = true
    await this.reader?.cancel().catch(() => {})
    await this.port.close().catch(() => {})
  }

  // Envoie une commande JSON au firmware et attend sa réponse "DASH {...}".
  async command(cmd: Record<string, unknown>, timeoutMs = 30000): Promise<Record<string, unknown>> {
    const line = JSON.stringify(cmd) + '\n'
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { stop(); clearInterval(retry); reject(new Error('La carte ne répond pas')) }, timeoutMs)
      const stop = this.onLine((l) => {
        const i = l.indexOf('DASH {')
        if (i < 0) return
        try {
          const reply = JSON.parse(l.slice(i + 5))
          if (reply.cmd !== cmd.cmd) return
          clearTimeout(timer)
          clearInterval(retry)
          stop()
          resolve(reply)
        } catch {
          // ligne incomplète
        }
      })
      // La carte peut être encore en train de démarrer : on renvoie régulièrement.
      const retry = setInterval(() => void this.write(line).catch(() => {}), 1500)
      void this.write(line).catch(() => {})
    })
  }
}

// Traduit les erreurs d'ouverture du port USB en message clair (manuel 50-2, S-13).
export function explainSerialError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  const name = e instanceof Error ? e.name : ''
  if (/already open/i.test(msg) || name === 'InvalidStateError') {
    return 'Ce port USB est déjà ouvert dans l\'application. Cliquez sur « Déconnecter » dans « Moniteur série », puis réessayez.'
  }
  if (/failed to open serial port/i.test(msg) || name === 'NetworkError') {
    return 'Impossible d\'ouvrir le port USB : il est occupé ou le pilote ne répond pas (S-13). ' +
      '1) Fermez tout autre programme qui utilise ce port (IDE Arduino et son moniteur série, une autre fenêtre DashEsp32, PuTTY…). ' +
      '2) Débranchez la carte, attendez 5 s, rebranchez-la et réessayez. ' +
      '3) Si le problème persiste sous Windows, réinstallez le pilote CP210x (ESP32 DevKit) ou CH340 (ESP8266). ' +
      'Sous Linux, vérifiez le groupe « dialout » (10-2-1).'
  }
  if (/device has been lost/i.test(msg)) {
    return 'La carte a été débranchée ou a redémarré pendant l\'échange. Rebranchez-la et réessayez.'
  }
  return msg
}
