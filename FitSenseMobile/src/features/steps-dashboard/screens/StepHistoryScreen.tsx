import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Calendar, CheckCircle2, Flame, Footprints, Timer } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Card, EmptyState, ErrorState, Loading } from '../../../components/common';
import { formatDistanceByUnit, useSettingsStore } from '../../../stores/useSettingsStore';
import { tabularNums } from '../../../theme';
import { formatCount } from '../../../utils';
import { useGoals } from '../../goals/useGoals';
import { getFitnessLevelSpec } from '../../profile/fitnessLevels';
import { useProfile } from '../../profile/useProfile';
import {
  activityHistoryApi,
  type DailyActivityRecord,
  type StepHistoryRange,
} from '../activityHistoryApi';

const DEFAULT_DAILY_STEP_GOAL = 8000;

const RANGE_OPTIONS: Array<{ key: StepHistoryRange; label: string }> = [
  { key: '7d', label: '7 ngày' },
  { key: '30d', label: '30 ngày' },
  { key: 'all', label: 'Tất cả' },
];

const StepHistoryRow = memo(function StepHistoryRow({
  item,
  distanceUnit,
  dailyStepGoal,
}: {
  item: DailyActivityRecord;
  distanceUnit: 'km' | 'mi';
  dailyStepGoal: number;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const safeGoal = dailyStepGoal > 0 ? dailyStepGoal : DEFAULT_DAILY_STEP_GOAL;
  const pct = Math.min(100, Math.round((item.steps / safeGoal) * 100));
  const goalMet = item.steps >= safeGoal;

  return (
    <Card style={{ marginBottom: spacing.sm }}>
      <View style={styles.rowHeader}>
        <View style={[styles.dateRow, { gap: spacing.xs }]}>
          <Calendar size={15} color={colors.primary} strokeWidth={2.2} />
          <Text style={[typography.label, tabularNums, { color: colors.text }]}>
            {item.activityDate}
          </Text>
          {item.isLocalOnly ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill },
              ]}>
              <Text style={[typography.caption, { color: colors.textMuted, fontSize: 10 }]}>
                Thiết bị
              </Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.dateRow, { gap: 4 }]}>
          {goalMet ? (
            <CheckCircle2 size={15} color={colors.success} strokeWidth={2.2} />
          ) : null}
          <Text
            style={[
              typography.label,
              tabularNums,
              { color: goalMet ? colors.success : colors.primary },
            ]}>
            {pct}% mục tiêu
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.progressTrack,
          { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, marginVertical: spacing.xs },
        ]}>
        <View
          style={[
            styles.progressFill,
            {
              backgroundColor: goalMet ? colors.success : colors.primary,
              borderRadius: radius.pill,
              width: `${pct}%`,
            },
          ]}
        />
      </View>

      <View style={[styles.metricsGrid, { gap: spacing.md, marginTop: spacing.xs }]}>
        <View style={[styles.metricItem, { gap: 4 }]}>
          <Footprints size={14} color={colors.primary} strokeWidth={2} />
          <Text style={[typography.heading, tabularNums, { color: colors.text }]}>
            {formatCount(item.steps)}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>bước</Text>
        </View>

        <View style={[styles.metricItem, { gap: 4 }]}>
          <Flame size={14} color={colors.warning} strokeWidth={2} />
          <Text style={[typography.body, tabularNums, { color: colors.text }]}>
            {Math.round(item.calories)} kcal
          </Text>
        </View>

        <View style={[styles.metricItem, { gap: 4 }]}>
          <Timer size={14} color={colors.textMuted} strokeWidth={2} />
          <Text style={[typography.body, tabularNums, { color: colors.textMuted }]}>
            {formatDistanceByUnit(item.distanceM, distanceUnit)} · {item.activeMinutes}p
          </Text>
        </View>
      </View>
    </Card>
  );
});

export function StepHistoryScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const distanceUnit = useSettingsStore(state => state.distanceUnit);
  const { profile } = useProfile();
  const { list: goalsQuery } = useGoals();
  const levelStepFallback = getFitnessLevelSpec(profile?.fitnessLevel).dailyStepGoal;
  const dailyStepGoal = useMemo(() => {
    const activeDaily = goalsQuery.data?.find(g => g.type === 'DAILY_STEPS' && g.enabled);
    return activeDaily && activeDaily.targetValue > 0
      ? activeDaily.targetValue
      : levelStepFallback;
  }, [goalsQuery.data, levelStepFallback]);
  const [range, setRange] = useState<StepHistoryRange>('30d');

  const queryResult = useInfiniteQuery({
    queryKey: ['step-history', range],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => activityHistoryApi.getHistory(range, pageParam, 15),
    getNextPageParam: lastPage => (lastPage.hasNext ? lastPage.page + 1 : undefined),
  });

  const items = useMemo(
    () => queryResult.data?.pages.flatMap(page => page.items) ?? [],
    [queryResult.data],
  );

  const summary = useMemo(() => {
    return items.reduce(
      (acc, row) => ({
        steps: acc.steps + (row.steps || 0),
        distanceM: acc.distanceM + (row.distanceM || 0),
        calories: acc.calories + (row.calories || 0),
      }),
      { steps: 0, distanceM: 0, calories: 0 },
    );
  }, [items]);

  const handleEndReached = useCallback(() => {
    if (queryResult.hasNextPage && !queryResult.isFetchingNextPage) {
      queryResult.fetchNextPage();
    }
  }, [queryResult]);

  if (queryResult.isLoading && items.length === 0) {
    return <Loading message="Đang tải nhật ký bước chân..." />;
  }

  if (queryResult.isError && items.length === 0) {
    return (
      <ErrorState
        message="Không thể tải nhật ký bước chân"
        onRetry={() => queryResult.refetch()}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      <View style={[styles.headerBlock, { paddingHorizontal: spacing.md, paddingTop: spacing.sm }]}>
        <View style={[styles.filterRow, { gap: spacing.xs, marginBottom: spacing.sm }]}>
          {RANGE_OPTIONS.map(opt => {
            const active = range === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="button"
                accessibilityLabel={`Xem lịch sử ${opt.label}`}
                accessibilityState={{ selected: active }}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                onPress={() => setRange(opt.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: radius.pill,
                  },
                ]}>
                <Text
                  style={[
                    typography.label,
                    { color: active ? colors.onPrimary : colors.textMuted },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Card style={{ marginBottom: spacing.sm }}>
          <View style={styles.summaryGrid}>
            <View>
              <Text style={[typography.caption, { color: colors.textMuted }]}>Tổng bước</Text>
              <Text style={[typography.heading, tabularNums, { color: colors.primary }]}>
                {formatCount(summary.steps)}
              </Text>
            </View>
            <View>
              <Text style={[typography.caption, { color: colors.textMuted }]}>Quãng đường</Text>
              <Text style={[typography.heading, tabularNums, { color: colors.text }]}>
                {formatDistanceByUnit(summary.distanceM, distanceUnit)}
              </Text>
            </View>
            <View>
              <Text style={[typography.caption, { color: colors.textMuted }]}>Năng lượng</Text>
              <Text style={[typography.heading, tabularNums, { color: colors.warning }]}>
                {formatCount(summary.calories)} kcal
              </Text>
            </View>
          </View>
        </Card>
      </View>

      <FlashList
        data={items}
        extraData={`${distanceUnit}-${dailyStepGoal}`}
        keyExtractor={item => item.activityDate}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingBottom: spacing.xl,
        }}
        renderItem={({ item }) => (
          <StepHistoryRow
            item={item}
            distanceUnit={distanceUnit}
            dailyStepGoal={dailyStepGoal}
          />
        )}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={queryResult.isRefetching}
            onRefresh={() => {
              queryResult.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title="Chưa có dữ liệu bước chân"
            message="Hãy đi bộ cùng FitSense để hệ thống ghi nhận dữ liệu hàng ngày."
          />
        }
        ListFooterComponent={
          queryResult.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.md }} />
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerBlock: {
    paddingBottom: 2,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterChip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
  },
  summaryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  progressTrack: {
    height: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
