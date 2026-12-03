import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useIsFocused, useNavigation, type NavigationProp } from '@react-navigation/native';
import { Activity, Bell, Bot, CalendarDays, ChevronRight, Cpu, Trophy } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MainTabParamList, RootStackParamList } from '../../../app/navigation/types';
import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Card, SyncStatusPill } from '../../../components/common';
import { Exercise } from '../../../services/native';
import { syncManager } from '../../../services/sync';
import { formatDistanceByUnit, useSettingsStore } from '../../../stores/useSettingsStore';
import { useSyncStatus } from '../../../stores/useSyncStatus';
import { useTodayActivity } from '../../../stores/useTodayActivity';
import { tabularNums } from '../../../theme';
import type { ExerciseActiveSession } from '../../../types/native-interface';
import { useGoals } from '../../goals/useGoals';
import { getFitnessLevelSpec } from '../../profile/fitnessLevels';
import { useProfile } from '../../profile/useProfile';
import { StepHeroCounter } from '../components/StepHeroCounter';

const todayDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
});

const SyncErrorBanner = memo(function SyncErrorBanner() {
  const { colors, typography } = useTheme();
  const lastError = useSyncStatus(state => state.lastError);
  const syncing = useSyncStatus(state => state.syncing);

  if (!lastError) {
    return null;
  }

  return (
    <Card style={styles.syncError}>
      <Text
        numberOfLines={2}
        style={[typography.caption, styles.syncErrorText, { color: colors.warning }]}>
        {lastError}
      </Text>
      <Button
        title="Thử lại"
        variant="secondary"
        loading={syncing}
        onPress={() => {
          syncManager.retryFailed().catch(() => {});
        }}
      />
    </Card>
  );
});

export function DashboardScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const rootNavigation = useNavigation<NavigationProp<RootStackParamList>>();
  const isFocused = useIsFocused();

  const { profile, refresh: refreshProfile } = useProfile();
  const distanceUnit = useSettingsStore(state => state.distanceUnit);
  const { list: goalsQuery } = useGoals();
  const levelSpec = getFitnessLevelSpec(profile?.fitnessLevel);
  const activeDailyGoal = goalsQuery.data?.find(
    goal => goal.type === 'DAILY_STEPS' && goal.enabled,
  )?.targetValue;
  const dailyStepGoal = activeDailyGoal ?? levelSpec.dailyStepGoal;

  const [refreshing, setRefreshing] = useState(false);
  const [activeSession, setActiveSession] = useState<ExerciseActiveSession | null>(null);
  useEffect(() => {
    if (!isFocused) return;
    Exercise.getActiveSession()
      .then(setActiveSession)
      .catch(() => setActiveSession(null));
  }, [isFocused]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        refreshProfile(),
        useTodayActivity.getState().refresh(),
        goalsQuery.refetch(),
        Exercise.getActiveSession()
          .then(setActiveSession)
          .catch(() => setActiveSession(null)),
        syncManager.retryFailed().catch(() => {}),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshProfile, goalsQuery]);

  const greeting = profile?.displayName
    ? `Xin chào, ${profile.displayName}`
    : 'Hoạt động hôm nay';
  const dateLabel = todayDateFormatter.format(new Date());

  const quickShortcuts: Array<{
    key: string;
    title: string;
    subtitle: string;
    accessibilityLabel: string;
    icon: React.ReactNode;
    onPress: () => void;
  }> = [
    {
      key: 'ai-coach',
      title: 'AI Coach',
      subtitle: 'Hỏi đáp & lộ trình tập Gemini',
      accessibilityLabel: 'Mở FitSense AI Coach',
      icon: <Bot size={16} color={colors.primary} strokeWidth={2} />,
      onPress: () => rootNavigation.navigate('AiCoachChat'),
    },
    {
      key: 'step-history',
      title: 'Nhật ký bước hàng ngày',
      subtitle: 'Số bước, calo và % mục tiêu từng ngày',
      accessibilityLabel: 'Mở nhật ký bước chân',
      icon: <CalendarDays size={16} color={colors.primary} strokeWidth={2} />,
      onPress: () => rootNavigation.navigate('StepHistory'),
    },
    {
      key: 'challenges',
      title: 'Thử thách',
      subtitle: 'Đua top bước chân realtime',
      accessibilityLabel: 'Mở thử thách cộng đồng',
      icon: <Trophy size={16} color={colors.primary} strokeWidth={2} />,
      onPress: () => rootNavigation.navigate('ChallengesList'),
    },
    {
      key: 'sensor-monitor',
      title: 'Sensor Monitor',
      subtitle: 'Cảm biến gia tốc & con quay',
      accessibilityLabel: 'Mở Sensor Monitor',
      icon: <Cpu size={16} color={colors.primary} strokeWidth={2} />,
      onPress: () => rootNavigation.navigate('SensorMonitor'),
    },
  ];

  return (
    <ScrollView
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      contentContainerStyle={{
        padding: spacing.lg,
        paddingTop: insets.top + spacing.lg,
        paddingBottom: Math.max(insets.bottom, spacing.xl),
        gap: spacing.lg,
      }}
      style={{ backgroundColor: colors.background }}>
      <View style={[styles.headerContainer, { gap: spacing.xs }]}>
        <View style={[styles.headerMetaRow, { gap: spacing.sm }]}>
          <Text
            style={[
              typography.caption,
              styles.headerDate,
              { color: colors.textMuted, textTransform: 'capitalize' },
            ]}>
            {dateLabel}
          </Text>
          <View style={[styles.headerActions, { gap: spacing.xs }]}>
            <SyncStatusPill />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mở hộp thư thông báo"
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              onPress={() => rootNavigation.navigate('NotificationsInbox')}
              style={({ pressed }) => [
                styles.bellButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: radius.pill,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              <Bell size={18} color={colors.primary} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>
        <Text style={[typography.title, { color: colors.text }]}>
          {greeting}
        </Text>
      </View>

      <SyncErrorBanner />

      <StepHeroCounter profile={profile} dailyGoalSteps={dailyStepGoal} />

      <Card style={{ gap: spacing.md }}>
        <View style={[styles.cardTitleRow, { gap: spacing.sm }]}>
          <View
            style={[
              styles.iconBadge,
              {
                backgroundColor: colors.primaryMuted,
                borderRadius: radius.md,
              },
            ]}>
            <Activity size={20} color={colors.primary} strokeWidth={2} />
          </View>
          <View style={styles.flex}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Tập luyện GPS
            </Text>
            <Text style={[typography.caption, tabularNums, { color: colors.textMuted }]}>
              {activeSession
                ? `Đang tập ${activeSession.type} · ${formatDistanceByUnit(activeSession.distanceM, distanceUnit)}`
                : `${levelSpec.tierBadge} · ${levelSpec.recommendedModeTitle} (${levelSpec.recommendedDurationMin}p)`}
            </Text>
          </View>
        </View>
        <Button
          title={activeSession ? 'Xem buổi tập' : 'Bắt đầu tập luyện'}
          variant="primary"
          onPress={() => navigation.navigate('Exercise')}
        />
      </Card>

      <Card style={styles.shortcutGroupCard}>
        {quickShortcuts.map((item, index) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={item.accessibilityLabel}
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.shortcutRow,
              {
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                borderTopWidth: index > 0 ? StyleSheet.hairlineWidth : 0,
                borderTopColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <View
              style={[
                styles.iconBadgeSmall,
                {
                  backgroundColor: colors.primaryMuted,
                  borderRadius: radius.sm,
                },
              ]}>
              {item.icon}
            </View>
            <View style={styles.flex}>
              <Text style={[typography.label, { color: colors.text }]}>{item.title}</Text>
              <Text numberOfLines={1} style={[typography.caption, { color: colors.textMuted }]}>
                {item.subtitle}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textMuted} strokeWidth={2} />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  headerContainer: {
    width: '100%',
  },
  headerMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  headerDate: {
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  syncError: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  syncErrorText: {
    flex: 1,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBadge: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutGroupCard: {
    padding: 0,
    overflow: 'hidden',
  },
  shortcutRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadgeSmall: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
