import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { AdminPanelScreen } from '../../features/admin';
import { AiCoachChatScreen, AiInsightsScreen } from '../../features/ai';
import { ChallengeDetailScreen, ChallengesListScreen } from '../../features/challenges';
import { HelpAboutScreen } from '../../features/help';
import {
  setupExerciseFinishedNotification,
  setupForegroundFcmNotification,
  setupPushTokenSync,
} from '../../features/notifications';
import { notificationApi } from '../../features/notifications/notificationApi';
import { NotificationsInboxScreen } from '../../features/notifications/screens/NotificationsInboxScreen';
import { NotificationSettingsScreen } from '../../features/notifications/screens/NotificationSettingsScreen';
import { AnimatedSplashScreen } from '../../features/onboarding';
import { SensorMonitorScreen } from '../../features/sensors/screens/SensorMonitorScreen';
import { SettingsScreen } from '../../features/settings';
import { StepHistoryScreen } from '../../features/steps-dashboard/screens/StepHistoryScreen';
import { SyncGate } from '../../features/sync/SyncGate';
import { useAuthStore } from '../../stores/useAuthStore';
import { useTheme } from '../providers/ThemeProvider';
import { AuthStack } from './AuthStack';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const SPLASH_EXIT_MS = 380;
const SPLASH_BACKDROP_COLOR = '#0B1220';

export function RootNavigator() {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const initializing = useAuthStore(state => state.initializing);
  const [shouldPlayIntro, setShouldPlayIntro] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [splashDismissed, setSplashDismissed] = useState(false);
  const hasResolvedInitialAuthRef = useRef(false);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const splashScale = useRef(new Animated.Value(1)).current;
  const theme = useTheme();

  // Only show the intro video at app launch when the user is not already signed in.
  useEffect(() => {
    if (initializing || hasResolvedInitialAuthRef.current) return;
    hasResolvedInitialAuthRef.current = true;
    if (isAuthenticated) {
      setSplashDismissed(true);
      return;
    }
    setShouldPlayIntro(true);
  }, [initializing, isAuthenticated]);

  const handleIntroFinish = useCallback(() => {
    setIntroFinished(true);
  }, []);

  useEffect(() => {
    if (!introFinished || splashDismissed) return;
    let active = true;
    let exitAnim: Animated.CompositeAnimation | null = null;

    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduceMotion => {
        if (!active) return;
        if (reduceMotion) {
          setSplashDismissed(true);
          return;
        }
        exitAnim = Animated.parallel([
          Animated.timing(splashOpacity, {
            toValue: 0,
            duration: SPLASH_EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(splashScale, {
            toValue: 1.04,
            duration: SPLASH_EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]);
        exitAnim.start(({ finished }) => {
          if (active && finished) {
            setSplashDismissed(true);
          }
        });
      })
      .catch(() => {
        if (active) {
          setSplashDismissed(true);
        }
      });

    return () => {
      active = false;
      exitAnim?.stop();
    };
  }, [introFinished, splashDismissed, splashOpacity, splashScale]);

  const navigationTheme: NavigationTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.text,
        border: theme.colors.border,
        notification: theme.colors.danger,
      },
    };
  }, [theme]);

  // Setup exercise finished + foreground FCM notification listeners once on mount
  useEffect(() => {
    const cleanExercise = setupExerciseFinishedNotification();
    const cleanForegroundFcm = setupForegroundFcmNotification();
    return () => {
      cleanExercise();
      cleanForegroundFcm();
    };
  }, []);

  // Automatically register device FCM token and listen for token refresh while signed in
  useEffect(() => {
    if (!isAuthenticated) return;
    notificationApi.registerDevice().catch(() => {});
    return setupPushTokenSync();
  }, [isAuthenticated]);

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {!initializing ? (
        <NavigationContainer theme={navigationTheme}>
          <SyncGate />
          <Stack.Navigator
            screenOptions={{
              headerShown: false,
              animation: 'fade',
            }}>
            {isAuthenticated ? (
              <Stack.Screen name="Main" component={MainTabs} />
            ) : (
              <Stack.Screen name="Auth" component={AuthStack} />
            )}
            <Stack.Screen
              name="SensorMonitor"
              component={SensorMonitorScreen}
              options={{ headerShown: true, title: 'Sensor Monitor' }}
            />
            <Stack.Screen
              name="AiCoachChat"
              component={AiCoachChatScreen}
              options={{ headerShown: true, title: 'FitSense AI Coach' }}
            />
            <Stack.Screen
              name="AiInsights"
              component={AiInsightsScreen}
              options={{ headerShown: true, title: 'Phân tích AI Thông minh' }}
            />
            <Stack.Screen
              name="StepHistory"
              component={StepHistoryScreen}
              options={{ headerShown: true, title: 'Nhật ký bước chân' }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{ headerShown: true, title: 'Cài đặt ứng dụng' }}
            />
            <Stack.Screen
              name="AdminPanel"
              component={AdminPanelScreen}
              options={{ headerShown: true, title: 'Quản trị hệ thống' }}
            />
            <Stack.Screen
              name="HelpAbout"
              component={HelpAboutScreen}
              options={{ headerShown: true, title: 'Hướng dẫn & Giới thiệu' }}
            />
            <Stack.Screen
              name="NotificationsInbox"
              component={NotificationsInboxScreen}
              options={{ headerShown: true, title: 'Hộp thư thông báo' }}
            />
            <Stack.Screen
              name="NotificationSettings"
              component={NotificationSettingsScreen}
              options={{ headerShown: true, title: 'Cài đặt thông báo' }}
            />
            <Stack.Screen
              name="ChallengesList"
              component={ChallengesListScreen}
              options={{ headerShown: true, title: 'Thử thách cộng đồng' }}
            />
            <Stack.Screen
              name="ChallengeDetail"
              component={ChallengeDetailScreen}
              options={{ headerShown: true, title: 'Chi tiết thử thách' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      ) : null}

      {!splashDismissed ? (
        <Animated.View
          pointerEvents={introFinished ? 'none' : 'auto'}
          style={[
            StyleSheet.absoluteFill,
            styles.splashOverlay,
            {
              backgroundColor: SPLASH_BACKDROP_COLOR,
              opacity: splashOpacity,
              transform: [{ scale: splashScale }],
            },
          ]}>
          {shouldPlayIntro ? (
            <AnimatedSplashScreen
              message="Đang kiểm tra đăng nhập..."
              onFinish={handleIntroFinish}
            />
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  splashOverlay: {
    zIndex: 10,
  },
});
