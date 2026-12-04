import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from '@react-native-firebase/firestore';

import { apiClient } from '../../services/api/client';
import type { ApiResponse } from '../../services/api/types';
import { LocalDb } from '../../services/native';
import { traceAsync } from '../../services/perf';
import { formatDistanceByUnit, useSettingsStore } from '../../stores/useSettingsStore';
import { useTodayActivity } from '../../stores/useTodayActivity';
import { deviceTimeZone, formatCount } from '../../utils';
import { analyticsApi } from '../analytics/analyticsApi';
import { exerciseNative } from '../exercise/exerciseNative';
import type { AiChatMessage, AiChatResponse, AiInsightsResponse } from './types';

function toMillis(raw: any): number {
  if (!raw) return Date.now();
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw === 'number') return raw;
  return Date.now();
}

async function buildLocalChatFallback(message: string): Promise<AiChatResponse> {
  const stored = useTodayActivity.getState();
  const distanceUnit = useSettingsStore.getState().distanceUnit;
  const roomToday = await LocalDb.getTodayActivity().catch(() => null);
  const steps = roomToday?.steps ?? stored.steps ?? 0;
  const distanceM = roomToday?.distanceM ?? stored.distanceM ?? 0;
  const distanceKm = Number((distanceM / 1000).toFixed(2));
  const distanceLabel = formatDistanceByUnit(distanceM, distanceUnit);
  const calories = Math.round(roomToday?.calories ?? stored.calories ?? 0);
  const target = 8000;
  const remaining = Math.max(0, target - steps);
  const lower = message.toLowerCase();

  let reply: string;
  if (lower.includes('bmi')) {
    reply = `Hôm nay bạn đã ghi nhận ${formatCount(steps)} bước (${distanceLabel}). Hãy cập nhật chiều cao & cân nặng ở tab Cá nhân để đồng bộ tư vấn BMI chuẩn hơn.`;
  } else if (remaining === 0) {
    reply = `Xuất sắc! Bạn đã hoàn thành ${formatCount(steps)} bước hôm nay (${formatCount(calories)} kcal). Hãy giãn cơ nhẹ 10 phút và bổ sung nước nhé.`;
  } else {
    const mins = Math.max(5, Math.ceil(remaining / 100));
    reply = `Dữ liệu cục bộ ghi nhận ${formatCount(steps)} / ${formatCount(target)} bước hôm nay (${distanceLabel}, ${formatCount(calories)} kcal). Bạn chỉ cần khoảng ${formatCount(remaining)} bước (~${mins} phút đi bộ nhanh) để đạt mục tiêu!`;
  }

  return {
    reply,
    suggestions: [
      'Hôm nay tôi cần đi thêm bao nhiêu bước?',
      'Gợi ý bài tập phù hợp cho buổi chiều',
      'Đánh giá chỉ số BMI của tôi',
    ],
    source: 'local-telemetry',
    metricsSnapshot: {
      todaySteps: steps,
      todayDistanceKm: distanceKm,
      todayCalories: calories,
      bmi: null,
      fitnessLevel: null,
    },
    generatedAt: new Date().toISOString(),
  };
}

async function buildLocalInsightsFallback(period: 'weekly' | 'monthly'): Promise<AiInsightsResponse> {
  const tz = deviceTimeZone();
  let totalSteps = 0;
  let totalDistanceM = 0;
  let totalCalories = 0;
  let exerciseCount = 0;

  try {
    const remoteAnalytics =
      period === 'monthly'
        ? await analyticsApi.getMonthly(undefined, tz)
        : await analyticsApi.getWeekly(undefined, tz);
    totalSteps = remoteAnalytics.totalSteps;
    totalDistanceM = remoteAnalytics.totalDistanceM;
    totalCalories = remoteAnalytics.totalCalories;
    exerciseCount = remoteAnalytics.totalExerciseCount;
  } catch {
    const [today, exercises] = await Promise.all([
      LocalDb.getTodayActivity().catch(() => null),
      exerciseNative.getLocalExercises(50, 0).catch(() => []),
    ]);
    totalSteps = today?.steps ?? useTodayActivity.getState().steps ?? 0;
    totalDistanceM = today?.distanceM ?? useTodayActivity.getState().distanceM ?? 0;
    totalCalories = today?.calories ?? useTodayActivity.getState().calories ?? 0;
    exerciseCount = exercises.filter(e => e.status === 'FINISHED').length;
  }

  const distanceUnit = useSettingsStore.getState().distanceUnit;
  const periodDays = period === 'monthly' ? 30 : 7;
  const elapsedDays = period === 'monthly' ? Math.max(1, new Date().getDate()) : Math.max(1, new Date().getDay() || 7);
  const dailyPace = totalSteps / elapsedDays;
  const projectedTotalSteps = Math.round(dailyPace * periodDays);
  const targetTotal = 8000 * periodDays;
  const goalPredictionPercent = Math.min(100, Math.round((projectedTotalSteps * 100) / Math.max(1, targetTotal)));
  const recTarget = dailyPace >= 8000 ? 9000 : Math.max(5000, Math.round((dailyPace * 1.15) / 500) * 500);

  return {
    period,
    summary: `Tổng hợp trên thiết bị ghi nhận ${formatCount(totalSteps)} bước (${formatDistanceByUnit(totalDistanceM, distanceUnit)}, ${formatCount(totalCalories)} kcal) cùng ${exerciseCount} buổi tập. Theo nhịp hiện tại, dự đoán hoàn thành ${goalPredictionPercent}% mục tiêu.`,
    trendAssessment:
      goalPredictionPercent >= 80
        ? 'Nhịp vận động ổn định — bạn đang đi đúng hướng để đạt mục tiêu kỳ này.'
        : 'Tốc độ bước hiện hơi chậm so với mục tiêu; nên tăng thêm 1–2 buổi đi bộ ngắn trong tuần.',
    goalPredictionPercent,
    projectedTotalSteps,
    recommendedGoal: {
      type: 'DAILY_STEPS',
      targetValue: recTarget,
      reason: `Mục tiêu ${formatCount(recTarget)} bước/ngày cân bằng theo nhịp vận động thực tế hiện tại.`,
    },
    actionTips: [
      'Đi bộ nhanh 15 phút sau bữa trưa giúp tăng đều 1,500–2,000 bước.',
      'Kết hợp 2–3 buổi GPS Tracking mỗi tuần ở tab Tập luyện.',
      'Bật nhắc nhở ít vận động ở Cài đặt thông báo.',
    ],
    source: 'local-telemetry',
    generatedAt: new Date().toISOString(),
  };
}

export const aiApi = {
  chat: async (message: string): Promise<AiChatResponse> => {
    return traceAsync(
      'ai_coach_chat_trace',
      async () => {
        try {
          const res = await apiClient.post<ApiResponse<AiChatResponse>>('/api/ai/chat', {
            message,
            timezoneId: deviceTimeZone(),
          });
          return res.data.data;
        } catch {
          return buildLocalChatFallback(message);
        }
      },
      { msg_len: String(message.length) },
    );
  },

  getInsights: async (period: 'weekly' | 'monthly'): Promise<AiInsightsResponse> => {
    return traceAsync(
      'ai_insights_trace',
      async () => {
        try {
          const res = await apiClient.get<ApiResponse<AiInsightsResponse>>('/api/ai/insights', {
            params: { period, timezoneId: deviceTimeZone() },
          });
          return res.data.data;
        } catch {
          return buildLocalInsightsFallback(period);
        }
      },
      { period },
    );
  },

  subscribeChatMessages: (
    uid: string,
    onChange: (messages: AiChatMessage[]) => void,
    onError?: (err: Error) => void,
  ): (() => void) => {
    try {
      const colRef = collection(getFirestore(), 'users', uid, 'ai_chats', 'default', 'messages');
      const q = query(colRef, orderBy('createdAt', 'asc'), limit(50));
      return onSnapshot(
        q,
        snapshot => {
          const items: AiChatMessage[] = snapshot.docs.map(d => {
            const data = d.data() as any;
            return {
              id: d.id,
              role: data.role === 'user' ? 'user' : 'assistant',
              text: String(data.text || ''),
              source: data.source ? String(data.source) : undefined,
              createdAtMs: toMillis(data.createdAt),
            };
          });
          onChange(items);
        },
        err => onError?.(err),
      );
    } catch {
      return () => {};
    }
  },

  persistChatMessage: async (
    uid: string,
    role: 'user' | 'assistant',
    text: string,
    source?: string,
  ): Promise<void> => {
    try {
      const colRef = collection(getFirestore(), 'users', uid, 'ai_chats', 'default', 'messages');
      await addDoc(colRef, {
        role,
        text: text.slice(0, 4000),
        ...(source ? { source: source.slice(0, 40) } : {}),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Best-effort Firestore chat sync (chat UI also keeps immediate local state)
    }
  },

  clearChatHistory: async (uid: string): Promise<void> => {
    try {
      const colRef = collection(getFirestore(), 'users', uid, 'ai_chats', 'default', 'messages');
      const snap = await getDocs(query(colRef, limit(100)));
      await Promise.all(
        snap.docs.map(d =>
          deleteDoc(doc(getFirestore(), 'users', uid, 'ai_chats', 'default', 'messages', d.id)),
        ),
      );
    } catch {
      // Ignore clear failures offline
    }
  },
};
