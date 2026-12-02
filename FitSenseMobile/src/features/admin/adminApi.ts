import { apiClient } from '../../services/api/client';
import type { ApiResponse } from '../../services/api/types';

export interface AdminOverviewResponse {
  totalUsers: number;
  totalDailyActivities: number;
  totalExerciseSessions: number;
  totalGoals: number;
  activeGoals: number;
  firebaseActive: boolean;
  aiMode: string;
  serverTime: string;
}

export interface WeeklyReportTriggerResponse {
  reportsSent: number;
}

export const adminApi = {
  getOverview: async (adminKey: string): Promise<AdminOverviewResponse> => {
    const res = await apiClient.get<ApiResponse<AdminOverviewResponse>>('/api/admin/overview', {
      headers: {
        'X-Admin-Key': adminKey.trim(),
      },
    });
    return res.data.data;
  },

  triggerWeeklyReport: async (adminKey: string): Promise<WeeklyReportTriggerResponse> => {
    const res = await apiClient.post<ApiResponse<WeeklyReportTriggerResponse>>(
      '/api/notifications/weekly-report/trigger',
      {},
      {
        headers: {
          'X-Admin-Key': adminKey.trim(),
        },
      },
    );
    return res.data.data;
  },
};
