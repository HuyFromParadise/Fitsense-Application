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
  ownerUid: string | null;
  isHydrated: boolean;
  isLoading: boolean;
  error: string | null;
  setActivity: (activity: TodayActivity) => void;
  reset: () => void;
  refresh: () => Promise<void>;
}

const initial: TodayActivity = {
  date: '',
  steps: 0,
  distanceM: 0,
  calories: 0,
  activeMinutes: 0,
};

export const useTodayActivity = create<TodayActivityState>((set, get) => ({
  ...initial,
  ownerUid: null,
  isHydrated: false,
  isLoading: false,
  error: null,
  setActivity: activity => set({ ...activity, isHydrated: true, error: null }),
  reset: () =>
    set({
      ...initial,
      ownerUid: null,
      isHydrated: false,
      isLoading: false,
      error: null,
    }),
  refresh: async () => {
    const auth = useAuthStore.getState();
    const currentUid = auth.user?.uid ?? null;
    if (get().ownerUid !== currentUid) {
      set({
        ...initial,
        ownerUid: currentUid,
        isHydrated: false,
        isLoading: true,
        error: null,
      });
    } else {
      set({ isLoading: true, error: null });
    }

    try {
      const row = await LocalDb.getTodayActivity();
      if (row && row.steps > 0) {
        set({
          ownerUid: currentUid,
          isLoading: false,
          date: row.date,
          steps: row.steps,
          distanceM: row.distanceM,
          calories: row.calories,
          activeMinutes: row.activeMinutes,
        });
      }

      if (auth.isAuthenticated) {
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

        const localSteps = row?.steps ?? 0;
        if (remote && remote.steps > localSteps) {
          set({
            ownerUid: currentUid,
            isHydrated: true,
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

      if (row && row.steps > 0) {
        set({ ownerUid: currentUid, isHydrated: true, isLoading: false });
        return;
      }

      set({
        ownerUid: currentUid,
        isHydrated: true,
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
        isHydrated: true,
        isLoading: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
}));
