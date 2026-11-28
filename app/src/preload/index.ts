import { contextBridge, ipcRenderer } from 'electron'
import type { BrokerSettings, BrokerStatus, Device, HubInfo, NetworkStatus, Profile, SerialPortChoice, UpdateStatus } from '../shared/types'

const api = {
  hubInfo: (): Promise<HubInfo> => ipcRenderer.invoke('hub:info'),
  listDevices: (): Promise<Device[]> => ipcRenderer.invoke('devices:list'),
  send: (id: string, leaf: string, payload: unknown): Promise<void> =>
    ipcRenderer.invoke('device:send', id, leaf, payload),
  forget: (id: string): Promise<void> => ipcRenderer.invoke('device:forget', id),
  ota: (id: string, programId: string): Promise<string> =>
    ipcRenderer.invoke('device:ota', id, programId),
  readFirmware: (file: string): Promise<Uint8Array> => ipcRenderer.invoke('firmware:read', file),
  onDeviceUpdate: (cb: (d: Device) => void): (() => void) => {
    const h = (_e: unknown, d: Device): void => cb(d)
    ipcRenderer.on('devices:update', h)
    return () => ipcRenderer.removeListener('devices:update', h)
  },
  onHaChange: (cb: (connected: boolean) => void): (() => void) => {
    const h = (_e: unknown, on: boolean): void => cb(on)
    ipcRenderer.on('hub:ha', h)
    return () => ipcRenderer.removeListener('hub:ha', h)
  },
  brokerStatus: (): Promise<BrokerStatus> => ipcRenderer.invoke('broker:status'),
  testBroker: (s: BrokerSettings & { pass?: string }): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('broker:test', s),
  applyBroker: (s: BrokerSettings & { pass?: string }, moveBoards: boolean): Promise<{ moved: number }> =>
    ipcRenderer.invoke('broker:apply', s, moveBoards),
  boardMqtt: (deviceIp?: string): Promise<{ host: string; port: number; user: string; pass: string }> =>
    ipcRenderer.invoke('broker:boardMqtt', deviceIp),
  onBrokerChange: (cb: (s: BrokerStatus) => void): (() => void) => {
    const h = (_e: unknown, st: BrokerStatus): void => cb(st)
    ipcRenderer.on('broker:changed', h)
    return () => ipcRenderer.removeListener('broker:changed', h)
  },
  onChooseSerialPort: (cb: (ports: SerialPortChoice[]) => void): (() => void) => {
    const h = (_e: unknown, p: SerialPortChoice[]): void => cb(p)
    ipcRenderer.on('serial:choose', h)
    return () => ipcRenderer.removeListener('serial:choose', h)
  },
  chooseSerialPort: (portId: string): void => ipcRenderer.send('serial:chosen', portId),
  networkStatus: (): Promise<NetworkStatus> => ipcRenderer.invoke('network:status'),
  fixFirewall: (): Promise<boolean> => ipcRenderer.invoke('network:fixFirewall'),
  listProfiles: (): Promise<{ profiles: Profile[]; encrypted: boolean }> => ipcRenderer.invoke('profiles:list'),
  saveProfile: (p: Profile): Promise<Profile> => ipcRenderer.invoke('profiles:save', p),
  deleteProfile: (id: string): Promise<void> => ipcRenderer.invoke('profiles:delete', id),
  updateStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke('updates:status'),
  checkUpdates: (): Promise<void> => ipcRenderer.invoke('updates:check'),
  installAppUpdate: (): Promise<void> => ipcRenderer.invoke('updates:install'),
  onUpdateStatus: (cb: (s: UpdateStatus) => void): (() => void) => {
    const h = (_e: unknown, s: UpdateStatus): void => cb(s)
    ipcRenderer.on('updates:changed', h)
    return () => ipcRenderer.removeListener('updates:changed', h)
  }
}

export type DashApi = typeof api
contextBridge.exposeInMainWorld('dash', api)
