import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type AppStateStatus,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Video from 'react-native-video';

import { useTheme } from '../../../app/providers/ThemeProvider';

const INTRO_VIDEO = require('../../../../assets/videos/fitsense_intro.mp4');
const FITSENSE_LOGO = require('../../../../assets/images/fitsense_logo.jpg');
const SPLASH_BACKDROP_COLOR = '#0B1220';
// Slightly longer than the 4.77s video so playback completes naturally, while preventing a hang on decoder stalls.
const VIDEO_FALLBACK_TIMEOUT_MS = 6500;
const ERROR_EXIT_DELAY_MS = 1200;

export interface AnimatedSplashScreenProps {
  message?: string;
  muted?: boolean;
  onFinish?: () => void;
}

/**
 * Full-screen intro video splash shown on app launch when unauthenticated.
 * Falls back cleanly to a branded screen if video playback errors or stalls.
 */
export function AnimatedSplashScreen({
  message = 'Đang khởi tạo FitSense...',
  muted = false,
  onFinish,
}: AnimatedSplashScreenProps) {
  const { colors, spacing, radius, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [appState, setAppState] = useState<AppStateStatus>(
    (AppState.currentState as AppStateStatus) || 'active',
  );
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [hasVideoError, setHasVideoError] = useState(false);
  const hasFinishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const finishOnce = useCallback(() => {
    if (hasFinishedRef.current) {
      return;
    }
    hasFinishedRef.current = true;
    onFinishRef.current?.();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      setAppState(nextState);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const fallbackTimer = setTimeout(finishOnce, VIDEO_FALLBACK_TIMEOUT_MS);
    return () => clearTimeout(fallbackTimer);
  }, [finishOnce]);

  useEffect(() => {
    if (!hasVideoError) {
      return;
    }
    const errTimer = setTimeout(finishOnce, ERROR_EXIT_DELAY_MS);
    return () => clearTimeout(errTimer);
  }, [hasVideoError, finishOnce]);

  const handleVideoReady = useCallback(() => {
    setIsVideoReady(true);
  }, []);

  const handleVideoError = useCallback(() => {
    setHasVideoError(true);
  }, []);

  const showFallback = !isVideoReady || hasVideoError;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`FitSense. Move Better. Live Healthier. ${message}`}
      style={styles.root}>
      <StatusBar barStyle="light-content" />

      {!hasVideoError ? (
        <Video
          testID="intro-video"
          source={INTRO_VIDEO}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          muted={muted}
          volume={1}
          repeat={false}
          controls={false}
          paused={appState !== 'active'}
          playInBackground={false}
          ignoreSilentSwitch="ignore"
          hideShutterView
          shutterColor={SPLASH_BACKDROP_COLOR}
          onReadyForDisplay={handleVideoReady}
          onEnd={finishOnce}
          onError={handleVideoError}
        />
      ) : null}

      {showFallback ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.fallbackContainer,
            {
              paddingTop: insets.top + spacing.xxl,
              paddingBottom: Math.max(insets.bottom, spacing.xl),
              paddingHorizontal: spacing.lg,
            },
          ]}>
          <View style={[styles.brandBlock, { gap: spacing.sm }]}>
            <View
              style={[
                styles.logoBadge,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.primary,
                  borderRadius: radius.lg,
                },
              ]}>
              <Image
                source={FITSENSE_LOGO}
                style={styles.logoImage}
                resizeMode="cover"
                accessibilityLabel="Logo FitSense"
              />
            </View>
            <Text style={[typography.title, styles.brandName]}>FitSense</Text>
            <Text style={[typography.heading, styles.taglineText, { color: colors.primary }]}>
              Move Better. Live Healthier.
            </Text>
          </View>

          <Text style={[typography.caption, styles.statusMessage]}>{message}</Text>
        </View>
      ) : null}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Bỏ qua video giới thiệu"
        activeOpacity={0.8}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        onPress={finishOnce}
        style={[
          styles.skipButton,
          {
            top: insets.top + spacing.sm,
            right: spacing.md,
            borderRadius: radius.pill,
            borderColor: colors.primary,
          },
        ]}>
        <Text style={styles.skipButtonText}>Bỏ qua</Text>
      </TouchableOpacity>
    </View>
  );
}

export { AnimatedSplashScreen as SplashScreen };

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SPLASH_BACKDROP_COLOR,
  },
  fallbackContainer: {
    backgroundColor: SPLASH_BACKDROP_COLOR,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandBlock: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadge: {
    width: 72,
    height: 72,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    fontSize: 34,
    letterSpacing: 0.5,
    textAlign: 'center',
    color: '#FFFFFF',
  },
  taglineText: {
    textAlign: 'center',
  },
  statusMessage: {
    color: '#9CA3AF',
    textAlign: 'center',
  },
  skipButton: {
    position: 'absolute',
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(11, 18, 32, 0.65)',
    borderWidth: 1,
  },
  skipButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
