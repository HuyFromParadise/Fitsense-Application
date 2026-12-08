import NetInfo from '@react-native-community/netinfo';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ReactTestRenderer, { act } from 'react-test-renderer';

import { ThemeProvider } from '../../../app/providers/ThemeProvider';
import { LocalDb } from '../../../services/native';
import { useSyncStatus } from '../../../stores/useSyncStatus';
import { useTodayActivity } from '../../../stores/useTodayActivity';
import { DashboardScreen } from '../screens/DashboardScreen';

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: jest.fn() }),
}));

jest.mock('../../profile/useProfile', () => ({
  useProfile: () => ({ profile: { dailyStepGoal: 10000, weightKg: 70 } }),
}));

let mockStepSnapshot: any = null;

jest.mock('../useStepCounter', () => ({
  useStepCounter: () => ({
    snapshot: mockStepSnapshot,
    status: 'AVAILABLE',
    permission: 'GRANTED',
    requestPermission: jest.fn(),
    isListening: true,
  }),
}));

describe('DashboardScreen offline Room DB rendering', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStepSnapshot = null;
    useTodayActivity.setState({
      ownerUid: null,
      isHydrated: false,
      date: '',
      steps: 0,
      distanceM: 0,
      calories: 0,
      activeMinutes: 0,
      isLoading: false,
      error: null,
    });
    useSyncStatus.setState({
      pending: 2,
      syncing: false,
      lastSyncAtMs: null,
      lastError: null,
    });
    (NetInfo.useNetInfo as jest.Mock).mockReturnValue({
      type: 'none',
      isConnected: false,
      isInternetReachable: false,
    });
    jest.spyOn(LocalDb, 'getTodayActivity').mockResolvedValue({
      date: '2026-11-27',
      timezoneId: 'Asia/Ho_Chi_Minh',
      steps: 4321,
      distanceM: 3100,
      calories: 185,
      activeMinutes: 42,
      updatedAtMs: 1700000000000,
      syncState: 'PENDING',
    });
  });

  it('renders Room DB steps immediately and shows Offline • 2 chờ in SyncStatusPill', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 812 },
            insets: { top: 44, left: 0, right: 0, bottom: 34 },
          }}>
          <ThemeProvider>
            <DashboardScreen />
          </ThemeProvider>
        </SafeAreaProvider>,
      );
    });

    const textContent = renderer.root
      .findAllByType(require('react-native').Text)
      .map(node => node.props.children)
      .flat()
      .join(' ');

    expect(LocalDb.getTodayActivity).toHaveBeenCalled();
    expect(textContent).toContain('4,321');
    expect(textContent).toContain('Offline • 2 chờ');

    await act(async () => {
      renderer.unmount();
    });
  });

  it('preserves stored steps instead of dropping to 1 when native sensor emits a fresh 1-step counter after re-login', async () => {
    mockStepSnapshot = {
      stepsToday: 1,
      stepsSinceBoot: 101,
      baselineCounter: 100,
      date: '2026-11-27',
      bootCount: 1,
      status: 'AVAILABLE',
      updatedAtMs: 1700000010000,
    };

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 812 },
            insets: { top: 44, left: 0, right: 0, bottom: 34 },
          }}>
          <ThemeProvider>
            <DashboardScreen />
          </ThemeProvider>
        </SafeAreaProvider>,
      );
    });

    const textContent = renderer.root
      .findAllByType(require('react-native').Text)
      .map(node => node.props.children)
      .flat()
      .join(' ');

    expect(textContent).toContain('4,321');

    // Now simulate walking 2 more steps (stepsToday: 1 -> 3) -> should increment from 4,321 to 4,323!
    mockStepSnapshot = {
      ...mockStepSnapshot,
      stepsToday: 3,
      stepsSinceBoot: 103,
    };
    await act(async () => {
      renderer.update(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 812 },
            insets: { top: 44, left: 0, right: 0, bottom: 34 },
          }}>
          <ThemeProvider>
            <DashboardScreen />
          </ThemeProvider>
        </SafeAreaProvider>,
      );
    });

    const updatedText = renderer.root
      .findAllByType(require('react-native').Text)
      .map(node => node.props.children)
      .flat()
      .join(' ');

    expect(updatedText).toContain('4,323');

    await act(async () => {
      renderer.unmount();
    });
  });
});
