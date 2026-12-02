import { create } from 'zustand';

import { apiClient } from '../services/api/client';
import type { ApiResponse } from '../services/api/types';
import { LocalDb } from '../services/native';
import { deviceTimeZone, todayIsoDate } from '../utils/date';
import { useAuthStore } from './useAuthStore';

export interface TodayActivity {
  date: string;
  steps: number;
  distanceM: number;
  calories: number;
  activeMinutes: number;
}

interface TodayActivityState extends TodayActivity {
  isLoading: boolean;
  error: string | null;
  setActivity: (activity: TodayActivity) => void;
  refresh: () => Promise<void>;
}

const initial: TodayActivity = {
  date: '',
  steps: 0,
  distanceM: 0,
  calories: 0,
  activeMinutes: 0,
};

export const useTodayActivity = create<TodayActivityState>(set => ({
  ...initial,
  isLoading: false,
  error: null,
  setActivity: activity => set({ ...activity, error: null }),
  refresh: async () => {
    set({ isLoading: true, error: null });
    try {
      const row = await LocalDb.getTodayActivity();
      if (row && row.steps > 0) {
        set({
          isLoading: false,
          date: row.date,
          steps: row.steps,
          distanceM: row.distanceM,
          calories: row.calories,
          activeMinutes: row.activeMinutes,
        });
        return;
      }

      if (useAuthStore.getState().isAuthenticated) {
        const tz = deviceTimeZone();
        const today = todayIsoDate();
        const remote = await apiClient
          .get<
            ApiResponse<{
              activityDate: string;
              timezoneId: string;
              steps: number;
              distanceM: number;
              calories: number;
              activeMinutes: number;
              updatedAt: string;
            }>
          >('/api/activities/daily', { params: { date: today, timezoneId: tz } })
          .then(res => res.data?.data)
          .catch(() => null);

        if (remote && remote.steps > 0) {
          set({
            isLoading: false,
            date: remote.activityDate,
            steps: remote.steps,
            distanceM: remote.distanceM,
            calories: remote.calories,
            activeMinutes: remote.activeMinutes,
          });
          LocalDb.upsertTodayActivity({
            date: remote.activityDate,
            timezoneId: remote.timezoneId || tz,
            steps: remote.steps,
            distanceM: remote.distanceM,
            calories: remote.calories,
            activeMinutes: remote.activeMinutes,
            updatedAtMs: Date.now(),
            syncState: 'SYNCED',
          }).catch(() => {});
          return;
        }
      }

      set({
        isLoading: false,
        ...(row
          ? {
              date: row.date,
              steps: row.steps,
              distanceM: row.distanceM,
              calories: row.calories,
              activeMinutes: row.activeMinutes,
            }
          : {}),
      });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
}));
