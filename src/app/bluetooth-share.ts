import { InjectionToken } from '@angular/core';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface SharedSimulation {
  monto: number;
  plazo: number;
  frecuencia: 'Quincenal' | 'Mensual';
}

export interface PairedDevice {
  address: string;
  name: string;
}

export interface BluetoothSharePlugin {
  requestAccess(): Promise<{ granted: boolean }>;
  pairedDevices(): Promise<{ devices: PairedDevice[] }>;
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  sendSimulation(value: SharedSimulation & { address: string }): Promise<void>;
  addListener(event: 'simulationReceived', listener: (value: SharedSimulation) => void): Promise<PluginListenerHandle>;
  addListener(event: 'receiveError', listener: (value: { message: string }) => void): Promise<PluginListenerHandle>;
}

export const BluetoothShare = registerPlugin<BluetoothSharePlugin>('BluetoothShare');
export const BLUETOOTH_SHARE = new InjectionToken<BluetoothSharePlugin>('BluetoothShare', {
  providedIn: 'root',
  factory: () => BluetoothShare,
});
