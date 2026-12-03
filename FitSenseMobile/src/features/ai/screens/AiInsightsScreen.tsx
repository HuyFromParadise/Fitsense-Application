import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Brain,
  CheckCircle2,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import {
  Button,
  Card,
  ErrorState,
  SkeletonLoader,
} from '../../../components/common';
import { useAuthStore } from '../../../stores/useAuthStore';
import { type DistanceUnit, useSettingsStore } from '../../../stores/useSettingsStore';
import { tabularNums } from '../../../theme';
import { formatCount, todayIsoDate } from '../../../utils';
import { EXERCISE_TYPE_META, formatDistanceValue } from '../../exercise/exerciseUtils';
import type { ExerciseType } from '../../exercise/types';
import { goalsApi } from '../../goals/goalsApi';
import type { GoalType } from '../../goals/types';
import { aiApi } from '../aiApi';

const SPORT_SCOPE_OPTIONS: Array<{ key: ExerciseType | null; label: string }> = [
  { key: null, label: 'Tất cả môn' },
  { key: 'WALKING', label: EXERCISE_TYPE_META.WALKING.label },
  { key: 'RUNNING', label: EXERCISE_TYPE_META.RUNNING.label },
  { key: 'CYCLING', label: EXERCISE_TYPE_META.CYCLING.label },
];

function inferSportFromRecommendation(
  recommended?: { type: GoalType; exerciseType?: ExerciseType | null; reason: string } | null,
): ExerciseType | null {
  if (!recommended || recommended.type === 'DAILY_STEPS') return null;
  if (recommended.exerciseType) return recommended.exerciseType;
  const lower = recommended.reason.toLowerCase();
  if (lower.includes('đạp xe')) return 'CYCLING';
  if (lower.includes('chạy')) return 'RUNNING';
  if (lower.includes('đi bộ')) return 'WALKING';
  return null;
}

function formatGoalValueLabel(
  type: GoalType,
  targetValue: number,
  distanceUnit: DistanceUnit = 'km',
  exerciseType?: ExerciseType | null,
): string {
  const num = formatCount(targetValue);
  let base: string;
  switch (type) {
    case 'DAILY_DISTANCE':
      base = `${formatDistanceValue(targetValue, distanceUnit)} ${distanceUnit} / ngày`;
      break;
    case 'DAILY_CALORIES':
      base = `${num} kcal / ngày`;
      break;
    case 'WEEKLY_EXERCISE_DURATION':
      base = `${num} phút / tuần`;
      break;
    case 'WEEKLY_EXERCISE_COUNT':
      base = `${num} buổi / tuần`;
      break;
    case 'DAILY_STEPS':
    default:
      base = `${num} bước / ngày`;
      break;
  }
  if (exerciseType && type !== 'DAILY_STEPS') {
    return `${base} · ${EXERCISE_TYPE_META[exerciseType].label}`;
  }
  return base;
}

export function AiInsightsScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const uid = useAuthStore(state => state.user?.uid ?? 'guest');
  const distanceUnit = useSettingsStore(state => state.distanceUnit);

  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [applyingGoal, setApplyingGoal] = useState(false);
  const [selectedSport, setSelectedSport] = useState<ExerciseType | null>(null);

  const { data, isLoading, isRefetching, isError, refetch } = useQuery({
    queryKey: ['ai', 'insights', uid, period],
    queryFn: () => aiApi.getInsights(period),
    staleTime: 60_000,
  });

  useEffect(() => {
    setSelectedSport(inferSportFromRecommendation(data?.recommendedGoal));
  }, [data?.recommendedGoal]);

  const appliedSport =
    data?.recommendedGoal?.type === 'DAILY_STEPS' ? null : selectedSport;

  const handleApplyGoal = async () => {
    if (!data?.recommendedGoal) return;
    setApplyingGoal(true);
    try {
      await goalsApi.createGoal({
        type: data.recommendedGoal.type,
        exerciseType: appliedSport,
        targetValue: data.recommendedGoal.targetValue,
        startsOn: todayIsoDate(),
        enabled: true,
      });
      await queryClient.invalidateQueries({ queryKey: ['goals'] });
      Alert.alert(
        'Đã áp dụng mục tiêu AI',
        `Mục tiêu ${formatGoalValueLabel(
          data.recommendedGoal.type,
          data.recommendedGoal.targetValue,
          distanceUnit,
          appliedSport,
        )} đã được tạo.`,
      );
    } catch (err: any) {
      Alert.alert('Chưa thể tạo mục tiêu', err?.message || 'Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setApplyingGoal(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{
        padding: spacing.lg,
        paddingBottom: Math.max(insets.bottom, spacing.xl),
        gap: spacing.md,
      }}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => {
            refetch();
          }}
          tintColor={colors.primary}
        />
      }>
      {/* Mode Switch */}
      <View
        style={[
          styles.modeRow,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radius.md,
          },
        ]}>
        {(
          [
            { key: 'weekly', label: 'Phân tích tuần' },
            { key: 'monthly', label: 'Phân tích tháng' },
          ] as const
        ).map(tab => {
          const active = period === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setPeriod(tab.key)}
              style={[
                styles.modeBtn,
                {
                  backgroundColor: active ? colors.primary : 'transparent',
                  borderRadius: radius.sm,
                },
              ]}>
              <Text
                style={[
                  typography.label,
                  { color: active ? colors.onPrimary : colors.textMuted },
                ]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading && !data ? (
        <View style={{ gap: spacing.md }}>
          <SkeletonLoader width="100%" height={130} />
          <SkeletonLoader width="100%" height={140} />
          <SkeletonLoader width="100%" height={160} />
        </View>
      ) : isError || !data ? (
        <ErrorState
          message="Không thể tạo phân tích AI lúc này."
          onRetry={() => refetch()}
        />
      ) : (
        <>
          {/* Goal Completion Prediction */}
          <Card style={{ gap: spacing.sm }}>
            <View style={[styles.rowBetween, { gap: spacing.sm }]}>
              <View style={[styles.badgeRow, { gap: spacing.xs }]}>
                <Brain size={18} color={colors.primary} strokeWidth={2.2} />
                <Text style={[typography.heading, styles.badgeText, { color: colors.text }]}>
                  Dự đoán Hoàn thành Mục tiêu
                </Text>
              </View>
              <View
                style={[
                  styles.sourcePill,
                  {
                    backgroundColor: colors.primaryMuted,
                    borderRadius: radius.pill,
                  },
                ]}>
                <Text style={[typography.caption, { color: colors.primary, fontWeight: '700' }]}>
                  {data.source === 'gemini' ? 'Gemini AI' : 'Smart Engine'}
                </Text>
              </View>
            </View>

            <View style={styles.predictionHero}>
              <Text style={[typography.hero, tabularNums, { color: colors.primary }]}>
                {data.goalPredictionPercent}%
              </Text>
              <View style={styles.flex}>
                <Text style={[typography.label, { color: colors.text }]}>
                  Dự kiến cuối kỳ: {formatCount(data.projectedTotalSteps)} bước
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  {data.trendAssessment}
                </Text>
              </View>
            </View>

            <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.max(4, Math.min(100, data.goalPredictionPercent))}%`,
                    backgroundColor:
                      data.goalPredictionPercent >= 80 ? colors.success : colors.primary,
                    borderRadius: radius.pill,
                  },
                ]}
              />
            </View>
          </Card>

          {/* AI Executive Summary */}
          <Card style={{ gap: spacing.xs }}>
            <View style={[styles.badgeRow, { gap: spacing.xs }]}>
              <TrendingUp size={18} color={colors.success} strokeWidth={2.2} />
              <Text style={[typography.heading, { color: colors.text }]}>
                Nhận định Tổng quan
              </Text>
            </View>
            <Text style={[typography.body, { color: colors.text, lineHeight: 22 }]}>
              {data.summary}
            </Text>
          </Card>

          {/* Recommended Adaptive Goal */}
          <Card style={{ gap: spacing.sm }}>
            <View style={[styles.badgeRow, { gap: spacing.xs }]}>
              <Target size={18} color={colors.primary} strokeWidth={2.2} />
              <Text style={[typography.heading, { color: colors.text }]}>
                Mục tiêu AI Đề xuất
              </Text>
            </View>
            <Text style={[typography.title, tabularNums, { color: colors.primary }]}>
              {formatGoalValueLabel(
                data.recommendedGoal.type,
                data.recommendedGoal.targetValue,
                distanceUnit,
                appliedSport,
              )}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {data.recommendedGoal.reason}
            </Text>
            {data.recommendedGoal.type !== 'DAILY_STEPS' ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  Áp dụng cho môn tập
                </Text>
                <View style={[styles.sportRow, { gap: spacing.xs }]}>
                  {SPORT_SCOPE_OPTIONS.map(opt => {
                    const active = selectedSport === opt.key;
                    return (
                      <Pressable
                        key={opt.key ?? 'ALL'}
                        accessibilityRole="button"
                        accessibilityLabel={`Áp dụng cho ${opt.label}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => setSelectedSport(opt.key)}
                        style={({ pressed }) => [
                          styles.sportChip,
                          {
                            backgroundColor: active
                              ? colors.primaryMuted
                              : colors.surfaceAlt,
                            borderColor: active ? colors.primary : colors.border,
                            borderRadius: radius.pill,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}>
                        <Text
                          style={[
                            typography.caption,
                            {
                              color: active ? colors.primary : colors.textMuted,
                              fontWeight: active ? '700' : '500',
                            },
                          ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            <Button
              title="Áp dụng mục tiêu này"
              loading={applyingGoal}
              onPress={handleApplyGoal}
            />
          </Card>

          {/* Actionable Tips */}
          <Card style={{ gap: spacing.sm }}>
            <View style={[styles.badgeRow, { gap: spacing.xs }]}>
              <Sparkles size={18} color={colors.warning} strokeWidth={2.2} />
              <Text style={[typography.heading, { color: colors.text }]}>
                Khuyến nghị Hành động
              </Text>
            </View>
            {data.actionTips.map((tip, idx) => (
              <View key={idx} style={[styles.tipRow, { gap: spacing.sm }]}>
                <CheckCircle2 size={16} color={colors.success} strokeWidth={2.2} />
                <Text style={[typography.body, styles.flex, { color: colors.text }]}>
                  {tip}
                </Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  modeRow: {
    flexDirection: 'row',
    padding: 4,
    borderWidth: 1,
  },
  modeBtn: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  badgeText: {
    flexShrink: 1,
  },
  sportRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  sportChip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  sourcePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  predictionHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  progressTrack: {
    height: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: 10,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
});
