import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';

import { ThemeProvider } from '../../../app/providers';
import { useAuthStore } from '../../../stores/useAuthStore';
import { RootNavigator } from '../../../app/navigation/RootNavigator';
import { AnimatedSplashScreen } from '../screens/AnimatedSplashScreen';

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  const insets = { top: 0, bottom: 0, left: 0, right: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    useSafeAreaInsets: () => insets,
    SafeAreaInsetsContext: ReactActual.createContext(insets),
    SafeAreaFrameContext: ReactActual.createContext(frame),
    initialWindowMetrics: { insets, frame },
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('react-native-geolocation-service', () => ({
  addListener: jest.fn(),
  getCurrentPosition: jest.fn(),
  removeListeners: jest.fn(),
  requestAuthorization: jest.fn(),
  setConfiguration: jest.fn(),
  startObserving: jest.fn(),
  stopObserving: jest.fn(),
}));

jest.mock('@react-native-community/geolocation', () => ({
  addListener: jest.fn(),
  getCurrentPosition: jest.fn(),
  removeListeners: jest.fn(),
  requestAuthorization: jest.fn(),
  setConfiguration: jest.fn(),
  startObserving: jest.fn(),
  stopObserving: jest.fn(),
}));

jest.mock('../../../app/navigation/AuthStack', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    AuthStack: () => ReactActual.createElement(View, { testID: 'auth-stack' }),
  };
});

jest.mock('../../../app/navigation/MainTabs', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    MainTabs: () => ReactActual.createElement(View, { testID: 'main-tabs' }),
  };
});

jest.mock('../../../features/sensors/screens/SensorMonitorScreen', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    SensorMonitorScreen: () =>
      ReactActual.createElement(View, { testID: 'sensor-monitor' }),
  };
});

jest.mock('../../../features/sync/SyncGate', () => ({
  SyncGate: () => null,
}));

describe('AnimatedSplashScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders intro video with sound and triggers onFinish once when video ends', async () => {
    const onFinish = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      renderer = ReactTestRenderer.create(
        <AnimatedSplashScreen
          message="Đang kiểm tra đăng nhập..."
          onFinish={onFinish}
        />,
      );
    });

    const treeJson = JSON.stringify(renderer.toJSON());
    expect(treeJson).toContain('FitSense');
    expect(treeJson).toContain('Move Better. Live Healthier.');
    expect(treeJson).toContain('Đang kiểm tra đăng nhập...');
    expect(treeJson).toContain('Bỏ qua');

    const videoEl = renderer.root.findByProps({ testID: 'intro-video' });
    expect(videoEl.props.muted).toBe(false);
    expect(videoEl.props.resizeMode).toBe('cover');
    expect(videoEl.props.repeat).toBe(false);

    await act(async () => {
      videoEl.props.onEnd();
      videoEl.props.onEnd();
    });
    expect(onFinish).toHaveBeenCalledTimes(1);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('allows skipping intro video immediately via the skip button', async () => {
    const onFinish = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      renderer = ReactTestRenderer.create(
        <AnimatedSplashScreen onFinish={onFinish} />,
      );
    });

    const skipButton = renderer.root.findByProps({
      accessibilityLabel: 'Bỏ qua video giới thiệu',
    });

    await act(async () => {
      skipButton.props.onPress();
    });
    expect(onFinish).toHaveBeenCalledTimes(1);

    await act(async () => {
      renderer.unmount();
    });
  });
});

describe('RootNavigator intro video gating', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    useAuthStore.setState({
      token: null,
      user: null,
      isAuthenticated: false,
      initializing: true,
    });
  });

  it('shows intro video on app launch when unauthenticated', async () => {
    useAuthStore.setState({
      token: null,
      user: null,
      isAuthenticated: false,
      initializing: false,
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>,
      );
    });

    const videos = renderer.root.findAllByProps({ testID: 'intro-video' });
    expect(videos.length).toBeGreaterThan(0);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('skips intro video on app launch when already signed in', async () => {
    useAuthStore.setState({
      token: 'token-123',
      user: { uid: 'u1', email: 'a@b.com', displayName: 'User' },
      isAuthenticated: true,
      initializing: false,
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>,
      );
    });

    const videos = renderer.root.findAllByProps({ testID: 'intro-video' });
    expect(videos).toHaveLength(0);

    await act(async () => {
      renderer.unmount();
    });
  });
});
