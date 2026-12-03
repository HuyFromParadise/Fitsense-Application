import { addDoc } from '@react-native-firebase/firestore';

import { apiClient } from '../../../services/api/client';
import { useTodayActivity } from '../../../stores/useTodayActivity';
import { aiApi } from '../aiApi';

jest.mock('../../../services/api/client', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

jest.mock('../../../services/native', () => ({
  LocalDb: {
    getTodayActivity: jest.fn(async () => ({
      date: '2026-12-02',
      timezoneId: 'Asia/Ho_Chi_Minh',
      steps: 6400,
      distanceM: 4608,
      calories: 256,
      activeMinutes: 42,
      updatedAtMs: Date.now(),
      syncState: 'PENDING',
    })),
  },
  StepCounter: {
    getHistory: jest.fn(async () => []),
  },
  Exercise: {
    getActiveSession: jest.fn(async () => null),
  },
}));

describe('aiApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useTodayActivity.setState({ steps: 6400, distanceM: 4608, calories: 256 });
  });

  it('calls POST /api/ai/chat when backend succeeds and persists message via persistChatMessage', async () => {
    (apiClient.post as jest.Mock).mockResolvedValueOnce({
      data: {
        data: {
          reply: 'Bạn đã đi 6.400 bước hôm nay!',
          suggestions: ['Đặt mục tiêu 8.000 bước'],
          source: 'gemini',
          metricsSnapshot: {
            todaySteps: 6400,
            todayDistanceKm: 4.61,
            todayCalories: 256,
            bmi: 22.1,
            fitnessLevel: 'intermediate',
          },
          generatedAt: '2026-12-02T08:00:00Z',
        },
      },
    });

    const result = await aiApi.chat('Hôm nay tôi đi thế nào?');
    expect(result.source).toBe('gemini');
    expect(result.reply).toContain('6.400 bước');

    await aiApi.persistChatMessage('user-123', 'assistant', result.reply, result.source);
    expect(addDoc).toHaveBeenCalled();
  });

  it('falls back to local-telemetry reply when backend request fails', async () => {
    (apiClient.post as jest.Mock).mockRejectedValueOnce(new Error('Network Error'));

    const result = await aiApi.chat('Tôi cần đi thêm bao nhiêu bước?');
    expect(result.source).toBe('local-telemetry');
    expect(result.metricsSnapshot.todaySteps).toBe(6400);
    expect(result.reply).toContain('6,400');
  });

  it('falls back to local-telemetry insights when GET /api/ai/insights fails', async () => {
    (apiClient.get as jest.Mock).mockRejectedValueOnce(new Error('Timeout'));

    const insights = await aiApi.getInsights('weekly');
    expect(insights.period).toBe('weekly');
    expect(insights.source).toBe('local-telemetry');
    expect(typeof insights.summary).toBe('string');
    expect(Array.isArray(insights.actionTips)).toBe(true);
    expect(insights.recommendedGoal).toBeDefined();
  });
});
