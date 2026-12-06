import { NativeModules, Platform } from 'react-native';

describe('getDeviceId', () => {
  const originalPlatform = Platform.OS;
  const originalSync = NativeModules.Sync;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform });
    NativeModules.Sync = originalSync;
    jest.resetModules();
  });

  it('uses NativeModules.Sync.deviceId on Android when available', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    NativeModules.Sync = { deviceId: 'android-abc123def456' };

    const { getDeviceId } = require('../deviceId');
    expect(getDeviceId()).toBe('android-abc123def456');
  });

  it('falls back to getConstants().deviceId on Android when deviceId property is absent', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    NativeModules.Sync = {
      getConstants: () => ({ deviceId: 'android-const789' }),
    };

    const { getDeviceId } = require('../deviceId');
    expect(getDeviceId()).toBe('android-const789');
  });

  it('falls back to random id when native module is unavailable', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android' });
    NativeModules.Sync = undefined;

    const { getDeviceId } = require('../deviceId');
    const id1 = getDeviceId();
    const id2 = getDeviceId();
    expect(id1).toMatch(/^android-[a-z0-9]+$/);
    expect(id1).toBe(id2);
  });
});
