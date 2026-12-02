import {
  formatDistanceByUnit,
  SERVER_URLS,
  useSettingsStore,
} from '../useSettingsStore';

describe('useSettingsStore', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      distanceUnit: 'km',
      serverEnv: 'render',
    });
  });

  it('switches distance units and formats distances accurately', () => {
    expect(formatDistanceByUnit(5000, 'km')).toBe('5.00 km');
    expect(formatDistanceByUnit(1609.344, 'mi')).toBe('1.00 mi');
    expect(formatDistanceByUnit(-100, 'km')).toBe('0.00 km');

    useSettingsStore.getState().setDistanceUnit('mi');
    expect(useSettingsStore.getState().distanceUnit).toBe('mi');
  });

  it('switches server environment URL cleanly', () => {
    expect(useSettingsStore.getState().getEffectiveBaseUrl()).toBe(SERVER_URLS.render);

    useSettingsStore.getState().setServerEnv('emulator');
    expect(useSettingsStore.getState().getEffectiveBaseUrl()).toBe('http://10.0.2.2:8080');

    useSettingsStore.getState().setServerEnv('localhost');
    expect(useSettingsStore.getState().getEffectiveBaseUrl()).toBe('http://localhost:8080');
  });
});
