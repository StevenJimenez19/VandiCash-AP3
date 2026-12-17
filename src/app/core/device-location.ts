import { Capacitor } from '@capacitor/core';
import { Geolocation, PermissionStatus, PositionOptions } from '@capacitor/geolocation';

export function isLocationDisabled(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  return ['OS-PLUG-GLOC-0007', 'OS-PLUG-GLOC-0009', 'OS-PLUG-GLOC-0016', 'OS-PLUG-GLOC-0017'].includes(code ?? '');
}

export function locationError(error: unknown): string {
  const code = (error as { code?: string | number })?.code;
  if (isLocationDisabled(error)) return 'Activa los servicios de ubicación y vuelve a intentar.';
  if (code === 1 || code === 'OS-PLUG-GLOC-0003' || code === 'OS-PLUG-GLOC-0008') {
    return 'Permiso de ubicación denegado. Puedes cambiarlo en los ajustes del dispositivo o del navegador.';
  }
  if (code === 3 || code === 'OS-PLUG-GLOC-0010') {
    return 'Se agotó el tiempo para obtener la ubicación. Vuelve a intentar donde haya mejor señal.';
  }
  if (code === 2) return 'Ubicación no disponible. Activa el GPS y vuelve a intentar en un lugar con mejor señal.';
  return error instanceof Error ? error.message : 'Ubicación no disponible. Comprueba la señal y vuelve a intentar.';
}

export function verifyLocationContext(): void {
  if (!Capacitor.isNativePlatform() && !window.isSecureContext) {
    throw new Error('Abre VandiCash mediante HTTPS o localhost para usar la ubicación en el navegador.');
  }
  if (!Capacitor.isNativePlatform() && !navigator.geolocation) {
    throw new Error('Este navegador no ofrece acceso a la ubicación.');
  }
}

export async function prepareLocation(): Promise<{ permissions?: PermissionStatus; options: PositionOptions }> {
  verifyLocationContext();
  // En la web getCurrentPosition/watchPosition muestran el permiso del navegador.
  let permissions: PermissionStatus | undefined;
  if (Capacitor.isNativePlatform()) {
    permissions = await Geolocation.checkPermissions();
    if ([permissions.location, permissions.coarseLocation].some(value => value.startsWith('prompt'))) {
      permissions = await Geolocation.requestPermissions();
    }
    if (permissions.location !== 'granted' && permissions.coarseLocation !== 'granted') {
      throw new Error('Permiso de ubicación denegado. Puedes cambiarlo en los ajustes del dispositivo.');
    }
  }
  return {
    permissions,
    options: {
      enableHighAccuracy: !permissions || permissions.location === 'granted',
      maximumAge: 0,
      timeout: 20000,
      interval: 3000,
      minimumUpdateInterval: 1500,
    },
  };
}
