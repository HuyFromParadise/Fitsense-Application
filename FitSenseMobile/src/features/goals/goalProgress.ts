import type { DistanceUnit } from '../../stores/useSettingsStore';
import type { TodayActivity } from '../../stores/useTodayActivity';
import type { LocalExerciseRow } from '../../types/native-interface';
import { EXERCISE_TYPE_META, formatDistanceValue } from '../exercise/exerciseUtils';
import type { ExerciseType } from '../exercise/types';
import { formatCount } from '../../utils';
import type { Goal } from './types';

export interface SportExerciseTotals {
  count: number;
  durationSeconds: number;
  distanceM: number;
  calories: number;
}

export interface WeeklyExerciseTotals {
  count: number;
  durationSeconds: number;
  bySport?: Record<ExerciseType, SportExerciseTotals>;
  todayBySport?: Record<ExerciseType, SportExerciseTotals>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function emptySportBucket(): SportExerciseTotals {
  return { count: 0, durationSeconds: 0, distanceM: 0, calories: 0 };
}

export function createEmptySportMap(): Record<ExerciseType, SportExerciseTotals> {
  return {
    WALKING: emptySportBucket(),
    RUNNING: emptySportBucket(),
    CYCLING: emptySportBucket(),
  };
}

/** Thứ Hai 00:00 giờ địa phương của tuần hiện tại. */
export function weekStartMs(now: Date = new Date()): number {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  return start.getTime();
}

export function weekEndMs(now: Date = new Date()): number {
  return weekStartMs(now) + 7 * DAY_MS;
}

export function todayStartMs(now: Date = new Date()): number {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start.getTime();
}

/** Chỉ tính buổi đã kết thúc trong tuần hiện tại (và tách riêng theo từng môn & hôm nay). */
export function sumWeeklyExercises(
  rows: LocalExerciseRow[],
  weekStart: number,
  weekEnd: number = weekStart + 7 * DAY_MS,
  dayStart: number = todayStartMs(),
  dayEnd: number = dayStart + DAY_MS,
): WeeklyExerciseTotals {
  const bySport = createEmptySportMap();
  const todayBySport = createEmptySportMap();
  let count = 0;
  let durationSeconds = 0;

  for (const row of rows) {
    if (row.status !== 'FINISHED') continue;
    const sport = row.type;
    if (row.startedAtMs >= weekStart && row.startedAtMs < weekEnd) {
      count += 1;
      durationSeconds += row.durationSeconds;
      const bucket = bySport[sport];
      if (bucket) {
        bucket.count += 1;
        bucket.durationSeconds += row.durationSeconds;
        bucket.distanceM += row.distanceM;
        bucket.calories += row.calories;
      }
    }
    if (row.startedAtMs >= dayStart && row.startedAtMs < dayEnd) {
      const todayBucket = todayBySport[sport];
      if (todayBucket) {
        todayBucket.count += 1;
        todayBucket.durationSeconds += row.durationSeconds;
        todayBucket.distanceM += row.distanceM;
        todayBucket.calories += row.calories;
      }
    }
  }

  return { count, durationSeconds, bySport, todayBySport };
}

/**
 * Tỉ lệ 0..1. Nếu mục tiêu gắn `exerciseType`, chỉ tính theo các buổi tập của đúng môn đó.
 */
export function goalProgress(
  goal: Goal,
  daily: TodayActivity,
  weekly: WeeklyExerciseTotals,
): number {
  if (goal.targetValue <= 0) return 0;

  const sport = goal.exerciseType ?? null;
  const todaySport = sport ? weekly.todayBySport?.[sport] : undefined;
  const weekSport = sport ? weekly.bySport?.[sport] : undefined;

  const current = (() => {
    switch (goal.type) {
      case 'DAILY_STEPS':
        return daily.steps;
      case 'DAILY_DISTANCE':
        return sport ? (todaySport?.distanceM ?? 0) : daily.distanceM;
      case 'DAILY_CALORIES':
        return sport ? (todaySport?.calories ?? 0) : daily.calories;
      case 'WEEKLY_EXERCISE_DURATION':
        return (sport ? (weekSport?.durationSeconds ?? 0) : weekly.durationSeconds) / 60;
      case 'WEEKLY_EXERCISE_COUNT':
        return sport ? (weekSport?.count ?? 0) : weekly.count;
    }
  })();

  return Math.min(Math.max(current / goal.targetValue, 0), 1);
}

export const GOAL_TYPE_LABEL: Record<Goal['type'], string> = {
  DAILY_STEPS: 'Bước chân mỗi ngày',
  DAILY_DISTANCE: 'Quãng đường mỗi ngày',
  DAILY_CALORIES: 'Calo mỗi ngày',
  WEEKLY_EXERCISE_DURATION: 'Thời gian tập mỗi tuần',
  WEEKLY_EXERCISE_COUNT: 'Số buổi tập mỗi tuần',
};

export function formatGoalTitle(goal: Pick<Goal, 'type' | 'exerciseType'>): string {
  const base = GOAL_TYPE_LABEL[goal.type];
  if (!goal.exerciseType || goal.type === 'DAILY_STEPS') {
    return base;
  }
  return `${base} · ${EXERCISE_TYPE_META[goal.exerciseType].label}`;
}

export function formatGoalProgress(
  goal: Goal,
  daily: TodayActivity,
  weekly: WeeklyExerciseTotals,
  unit: DistanceUnit = 'km',
): string {
  const target = goal.targetValue;
  const sport = goal.exerciseType ?? null;
  const todaySport = sport ? weekly.todayBySport?.[sport] : undefined;
  const weekSport = sport ? weekly.bySport?.[sport] : undefined;

  switch (goal.type) {
    case 'DAILY_STEPS':
      return `${formatCount(daily.steps)} / ${formatCount(target)} bước`;
    case 'DAILY_DISTANCE': {
      const distM = sport ? (todaySport?.distanceM ?? 0) : daily.distanceM;
      return `${formatDistanceValue(distM, unit)} / ${formatDistanceValue(target, unit)} ${unit}`;
    }
    case 'DAILY_CALORIES': {
      const cal = sport ? (todaySport?.calories ?? 0) : daily.calories;
      return `${formatCount(cal)} / ${formatCount(target)} kcal`;
    }
    case 'WEEKLY_EXERCISE_DURATION': {
      const durSec = sport ? (weekSport?.durationSeconds ?? 0) : weekly.durationSeconds;
      return `${formatCount(durSec / 60)} / ${formatCount(target)} phút`;
    }
    case 'WEEKLY_EXERCISE_COUNT': {
      const count = sport ? (weekSport?.count ?? 0) : weekly.count;
      return `${formatCount(count)} / ${formatCount(target)} buổi`;
    }
  }
}
