import type { ExerciseType } from '../exercise/types';
import { GoalType } from '../goals/types';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: string;
  createdAtMs: number;
}

export interface AiMetricsSnapshot {
  todaySteps: number;
  todayDistanceKm: number;
  todayCalories: number;
  bmi: number | null;
  fitnessLevel: string | null;
}

export interface AiChatResponse {
  reply: string;
  suggestions: string[];
  source: string;
  metricsSnapshot: AiMetricsSnapshot;
  generatedAt: string;
}

export interface AiRecommendedGoal {
  type: GoalType;
  exerciseType?: ExerciseType | null;
  targetValue: number;
  reason: string;
}

export interface AiInsightsResponse {
  period: 'weekly' | 'monthly';
  summary: string;
  trendAssessment: string;
  goalPredictionPercent: number;
  projectedTotalSteps: number;
  recommendedGoal: AiRecommendedGoal;
  actionTips: string[];
  source: string;
  generatedAt: string;
}
