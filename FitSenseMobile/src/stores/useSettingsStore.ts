import { Platform } from 'react-native';
import { create } from 'zustand';

import { API_BASE_URL } from '../services/api/config';

export type DistanceUnit = 'km' | 'mi';
export type ServerEnvironment = 'render' | 'emulator' | 'localhost';

export const SERVER_URLS: Record<ServerEnvironment, string> = {
  render: API_BASE_URL,
  emulator: 'http://10.0.2.2:8080',
  localhost: 'http://localhost:8080',
};

function getDefaultServerEnv(): ServerEnvironment {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS === 'android') {
    const model = String((Platform.constants as any)?.Model ?? '').toLowerCase();
    const fp = String((Platform.constants as any)?.Fingerprint ?? '').toLowerCase();
    if (
      model.includes('sdk') ||
      model.includes('emulator') ||
      fp.includes('generic') ||
      fp.includes('sdk_gphone') ||
      fp.includes('emu64')
    ) {
      return 'emulator';
    }
  }
  return 'render';
}

interface SettingsState {
  distanceUnit: DistanceUnit;
  serverEnv: ServerEnvironment;
  setDistanceUnit: (unit: DistanceUnit) => void;
  setServerEnv: (env: ServerEnvironment) => void;
  getEffectiveBaseUrl: () => string;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  distanceUnit: 'km',
  serverEnv: getDefaultServerEnv(),
  setDistanceUnit: distanceUnit => set({ distanceUnit }),
  setServerEnv: serverEnv => set({ serverEnv }),
  getEffectiveBaseUrl: () => SERVER_URLS[get().serverEnv] ?? API_BASE_URL,
}));

export function formatDistanceByUnit(distanceM: number, unit: DistanceUnit): string {
  const safeMeters = Number.isFinite(distanceM) ? Math.max(0, distanceM) : 0;
  if (unit === 'mi') {
    const miles = safeMeters / 1609.344;
    return `${miles.toFixed(2)} mi`;
  }
  const km = safeMeters / 1000;
  return `${km.toFixed(2)} km`;
}
