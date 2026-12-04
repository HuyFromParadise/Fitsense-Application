import type { DistanceUnit } from '../../stores/useSettingsStore';
import {
  calculateCalories,
  formatDistanceValue,
  formatPaceForUnit,
} from '../exercise/exerciseUtils';
import type { ExerciseType } from '../exercise/types';
import type { GoalType } from '../goals/types';

export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';

export interface SportTrainingSpec {
  exerciseType: ExerciseType;
  label: string;
  modeTitle: string;
  targetDistanceM: number;
  targetDurationMin: number;
  targetPaceSecPerKmRange: readonly [number, number];
  weeklySessions: number;
  goalPresets: Record<Exclude<GoalType, 'DAILY_STEPS'>, string[]>;
}

export interface FitnessLevelSpec {
  key: FitnessLevel;
  tierNumber: 1 | 2 | 3;
  tierBadge: string;
  label: string;
  intensityLabel: string;
  description: string;
  dailyStepGoal: number;
  dailyCaloriesHint: number;
  weeklySessions: number;
  recommendedExerciseType: ExerciseType;
  recommendedModeTitle: string;
  recommendedDurationMin: number;
  /** Target pace bounds in seconds per km [faster, slower]. */
  targetPaceSecPerKmRange: readonly [number, number];
  weeklyScheduleHint: string;
  goalPresets: Record<GoalType, string[]>;
  sportPlans: Record<ExerciseType, SportTrainingSpec>;
}

export const FITNESS_LEVEL_ORDER: readonly FitnessLevel[] = [
  'beginner',
  'intermediate',
  'advanced',
];

export const FITNESS_LEVEL_SPECS: Record<FitnessLevel, FitnessLevelSpec> = {
  beginner: {
    key: 'beginner',
    tierNumber: 1,
    tierBadge: 'Cấp 1 · Khởi động',
    label: 'Mới bắt đầu',
    intensityLabel: 'Nhẹ nhàng',
    description:
      'Ưu tiên xây thói quen vận động đều đặn, ít áp lực lên khớp gối và tim mạch.',
    dailyStepGoal: 6000,
    dailyCaloriesHint: 250,
    weeklySessions: 3,
    recommendedExerciseType: 'WALKING',
    recommendedModeTitle: 'Đi bộ nhịp đều · Khởi động nhẹ',
    recommendedDurationMin: 30,
    targetPaceSecPerKmRange: [600, 720], // 10'00" - 12'00"/km
    weeklyScheduleHint: '3 buổi/tuần · 25–30 phút/buổi · Đi bộ ngoài trời',
    goalPresets: {
      DAILY_STEPS: ['5000', '6000', '7500'],
      DAILY_DISTANCE: ['2500', '4000', '6000'],
      DAILY_CALORIES: ['150', '250', '350'],
      WEEKLY_EXERCISE_DURATION: ['60', '90', '120'],
      WEEKLY_EXERCISE_COUNT: ['2', '3', '4'],
    },
    sportPlans: {
      WALKING: {
        exerciseType: 'WALKING',
        label: 'Đi bộ',
        modeTitle: 'Đi bộ thư giãn · Bảo vệ khớp',
        targetDistanceM: 2500,
        targetDurationMin: 30,
        targetPaceSecPerKmRange: [600, 720],
        weeklySessions: 3,
        goalPresets: {
          DAILY_DISTANCE: ['2000', '2500', '3500'],
          DAILY_CALORIES: ['90', '115', '160'],
          WEEKLY_EXERCISE_DURATION: ['60', '90', '120'],
          WEEKLY_EXERCISE_COUNT: ['3', '4', '5'],
        },
      },
      RUNNING: {
        exerciseType: 'RUNNING',
        label: 'Chạy bộ',
        modeTitle: 'Chạy chậm làm quen · Nhịp nhẹ',
        targetDistanceM: 2000,
        targetDurationMin: 16,
        targetPaceSecPerKmRange: [450, 540],
        weeklySessions: 2,
        goalPresets: {
          DAILY_DISTANCE: ['1500', '2000', '3000'],
          DAILY_CALORIES: ['110', '140', '210'],
          WEEKLY_EXERCISE_DURATION: ['45', '60', '90'],
          WEEKLY_EXERCISE_COUNT: ['2', '3', '4'],
        },
      },
      CYCLING: {
        exerciseType: 'CYCLING',
        label: 'Đạp xe',
        modeTitle: 'Đạp xe vòng quay nhẹ · Phục hồi',
        targetDistanceM: 8000,
        targetDurationMin: 32,
        targetPaceSecPerKmRange: [195, 255],
        weeklySessions: 2,
        goalPresets: {
          DAILY_DISTANCE: ['5000', '8000', '12000'],
          DAILY_CALORIES: ['150', '215', '320'],
          WEEKLY_EXERCISE_DURATION: ['60', '90', '120'],
          WEEKLY_EXERCISE_COUNT: ['2', '3', '4'],
        },
      },
    },
  },
  intermediate: {
    key: 'intermediate',
    tierNumber: 2,
    tierBadge: 'Cấp 2 · Trung cấp',
    label: 'Trung bình',
    intensityLabel: 'Vừa sức · Sức bền',
    description:
      'Tăng dần nhịp tim vùng đốt mỡ (Zone 2), phân tách rõ mục tiêu đi bộ, chạy bộ và đạp xe.',
    dailyStepGoal: 8500,
    dailyCaloriesHint: 400,
    weeklySessions: 4,
    recommendedExerciseType: 'RUNNING',
    recommendedModeTitle: 'Chạy chậm Zone 2 · Đốt mỡ ổn định',
    recommendedDurationMin: 27,
    targetPaceSecPerKmRange: [345, 420], // 5'45" - 7'00"/km
    weeklyScheduleHint: '4 buổi/tuần · 30–42 phút/buổi · Chạy / Đi bộ / Đạp xe',
    goalPresets: {
      DAILY_STEPS: ['7500', '8500', '10000'],
      DAILY_DISTANCE: ['4000', '6000', '10000'],
      DAILY_CALORIES: ['300', '400', '550'],
      WEEKLY_EXERCISE_DURATION: ['120', '150', '180'],
      WEEKLY_EXERCISE_COUNT: ['3', '4', '5'],
    },
    sportPlans: {
      WALKING: {
        exerciseType: 'WALKING',
        label: 'Đi bộ',
        modeTitle: 'Đi bộ nhanh · Đốt mỡ nhịp tim vừa',
        targetDistanceM: 4000,
        targetDurationMin: 38,
        targetPaceSecPerKmRange: [510, 600],
        weeklySessions: 4,
        goalPresets: {
          DAILY_DISTANCE: ['3000', '4000', '6000'],
          DAILY_CALORIES: ['160', '220', '330'],
          WEEKLY_EXERCISE_DURATION: ['100', '140', '180'],
          WEEKLY_EXERCISE_COUNT: ['3', '4', '5'],
        },
      },
      RUNNING: {
        exerciseType: 'RUNNING',
        label: 'Chạy bộ',
        modeTitle: 'Chạy Zone 2 · Sức bền tim mạch',
        targetDistanceM: 5000,
        targetDurationMin: 27,
        targetPaceSecPerKmRange: [345, 420],
        weeklySessions: 3,
        goalPresets: {
          DAILY_DISTANCE: ['3500', '5000', '7000'],
          DAILY_CALORIES: ['260', '380', '520'],
          WEEKLY_EXERCISE_DURATION: ['90', '120', '160'],
          WEEKLY_EXERCISE_COUNT: ['3', '4', '5'],
        },
      },
      CYCLING: {
        exerciseType: 'CYCLING',
        label: 'Đạp xe',
        modeTitle: 'Đạp xe đường trường tốc độ vừa',
        targetDistanceM: 15000,
        targetDurationMin: 42,
        targetPaceSecPerKmRange: [150, 195],
        weeklySessions: 3,
        goalPresets: {
          DAILY_DISTANCE: ['10000', '15000', '22000'],
          DAILY_CALORIES: ['340', '500', '750'],
          WEEKLY_EXERCISE_DURATION: ['120', '160', '210'],
          WEEKLY_EXERCISE_COUNT: ['2', '3', '4'],
        },
      },
    },
  },
  advanced: {
    key: 'advanced',
    tierNumber: 3,
    tierBadge: 'Cấp 3 · Nâng cao',
    label: 'Nâng cao',
    intensityLabel: 'Cường độ cao',
    description:
      'Tối ưu hiệu suất tim mạch với cự ly xa và tốc độ cao riêng biệt cho chạy bộ, đạp xe, đi bộ.',
    dailyStepGoal: 12000,
    dailyCaloriesHint: 600,
    weeklySessions: 5,
    recommendedExerciseType: 'RUNNING',
    recommendedModeTitle: 'Chạy tempo & Sức bền đường dài',
    recommendedDurationMin: 42,
    targetPaceSecPerKmRange: [250, 330], // 4'10" - 5'30"/km
    weeklyScheduleHint: '5–6 buổi/tuần · 42–58 phút/buổi · Cường độ cao',
    goalPresets: {
      DAILY_STEPS: ['10000', '12000', '15000'],
      DAILY_DISTANCE: ['6500', '10000', '20000'],
      DAILY_CALORIES: ['500', '700', '1000'],
      WEEKLY_EXERCISE_DURATION: ['180', '240', '300'],
      WEEKLY_EXERCISE_COUNT: ['5', '6', '7'],
    },
    sportPlans: {
      WALKING: {
        exerciseType: 'WALKING',
        label: 'Đi bộ',
        modeTitle: 'Power Walk tốc độ cao',
        targetDistanceM: 6500,
        targetDurationMin: 55,
        targetPaceSecPerKmRange: [450, 525],
        weeklySessions: 5,
        goalPresets: {
          DAILY_DISTANCE: ['5000', '6500', '8500'],
          DAILY_CALORIES: ['280', '355', '480'],
          WEEKLY_EXERCISE_DURATION: ['150', '210', '270'],
          WEEKLY_EXERCISE_COUNT: ['4', '5', '6'],
        },
      },
      RUNNING: {
        exerciseType: 'RUNNING',
        label: 'Chạy bộ',
        modeTitle: 'Chạy Tempo / Interval tốc độ cao',
        targetDistanceM: 10000,
        targetDurationMin: 42,
        targetPaceSecPerKmRange: [250, 330],
        weeklySessions: 4,
        goalPresets: {
          DAILY_DISTANCE: ['7000', '10000', '15000'],
          DAILY_CALORIES: ['550', '810', '1150'],
          WEEKLY_EXERCISE_DURATION: ['150', '200', '260'],
          WEEKLY_EXERCISE_COUNT: ['4', '5', '6'],
        },
      },
      CYCLING: {
        exerciseType: 'CYCLING',
        label: 'Đạp xe',
        modeTitle: 'Đạp xe tốc độ cao · Đường dài',
        targetDistanceM: 28000,
        targetDurationMin: 58,
        targetPaceSecPerKmRange: [115, 150],
        weeklySessions: 4,
        goalPresets: {
          DAILY_DISTANCE: ['20000', '28000', '40000'],
          DAILY_CALORIES: ['800', '1140', '1600'],
          WEEKLY_EXERCISE_DURATION: ['180', '240', '320'],
          WEEKLY_EXERCISE_COUNT: ['3', '4', '5'],
        },
      },
    },
  },
};

export function normalizeFitnessLevel(level?: string | null): FitnessLevel {
  if (level === 'beginner' || level === 'intermediate' || level === 'advanced') {
    return level;
  }
  return 'intermediate';
}

export function getFitnessLevelSpec(level?: string | null): FitnessLevelSpec {
  return FITNESS_LEVEL_SPECS[normalizeFitnessLevel(level)];
}

export function getSportTrainingSpec(
  exerciseType: ExerciseType,
  fitnessLevel?: string | null,
): SportTrainingSpec {
  return getFitnessLevelSpec(fitnessLevel).sportPlans[exerciseType];
}

export function estimateSportTargetCalories(
  spec: SportTrainingSpec,
  weightKg?: number | null,
): number {
  return Math.round(
    calculateCalories(
      spec.exerciseType,
      spec.targetDurationMin * 60,
      weightKg ?? 70,
      spec.targetDistanceM,
    ),
  );
}

export function getSportGoalPresets(
  goalType: GoalType,
  fitnessLevel?: string | null,
  exerciseType?: ExerciseType | null,
): string[] {
  const levelSpec = getFitnessLevelSpec(fitnessLevel);
  if (!exerciseType || goalType === 'DAILY_STEPS') {
    return levelSpec.goalPresets[goalType];
  }
  return levelSpec.sportPlans[exerciseType].goalPresets[goalType];
}

export function formatPaceRangeForUnit(
  spec: Pick<FitnessLevelSpec, 'targetPaceSecPerKmRange'>,
  unit: DistanceUnit = 'km',
): string {
  const [fastSecPerKm, slowSecPerKm] = spec.targetPaceSecPerKmRange;
  const fastText = formatPaceForUnit(fastSecPerKm, unit);
  const slowText = formatPaceForUnit(slowSecPerKm, unit);
  return `${fastText} – ${slowText} /${unit}`;
}

export function formatSportDistanceSummary(
  spec: SportTrainingSpec,
  unit: DistanceUnit = 'km',
): string {
  return `${formatDistanceValue(spec.targetDistanceM, unit)} ${unit}`;
}
