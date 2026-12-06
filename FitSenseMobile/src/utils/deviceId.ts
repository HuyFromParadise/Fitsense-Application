import { NativeModules, Platform } from 'react-native';

let cachedDeviceId: string | null = null;

function readNativeAndroidId(): string | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  const syncModule = NativeModules.Sync as
    | { deviceId?: string; getConstants?: () => { deviceId?: string } }
    | undefined;
  const nativeId = syncModule?.deviceId ?? syncModule?.getConstants?.().deviceId;
  return typeof nativeId === 'string' && nativeId.trim().length > 0
    ? nativeId.trim()
    : null;
}

/** Id thiết bị ổn định qua `Settings.Secure.ANDROID_ID` trên Android; fallback random cho iOS/test. */
export function getDeviceId(): string {
  if (!cachedDeviceId) {
    cachedDeviceId =
      readNativeAndroidId() ??
      `${Platform.OS}-${Math.random().toString(36).substring(2, 10)}`;
  }
  return cachedDeviceId;
}
