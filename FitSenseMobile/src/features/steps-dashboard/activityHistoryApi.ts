import { apiClient } from '../../services/api/client';
import type { ApiResponse } from '../../services/api/types';
import { LocalDb, StepCounter } from '../../services/native';
import { traceAsync } from '../../services/perf';
import { useTodayActivity } from '../../stores/useTodayActivity';
import { todayIsoDate } from '../../utils/date';
import type { PageResponse } from '../exercise/types';

export interface DailyActivityRecord {
  id: string | null;
  activityDate: string;
  timezoneId: string;
  steps: number;
  distanceM: number;
  calories: number;
  activeMinutes: number;
  updatedAt: string;
  isLocalOnly?: boolean;
}

export type StepHistoryRange = '7d' | '30d' | 'all';

function computeDateRange(range: StepHistoryRange): { from?: string; to?: string } {
  const to = todayIsoDate();
  if (range === 'all') {
    return {};
  }
  const daysBack = range === '7d' ? 6 : 29;
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - daysBack);
  return { from: todayIsoDate(fromDate), to };
}

async function loadLocalFallback(
  range: StepHistoryRange,
  page: number,
  size: number,
): Promise<PageResponse<DailyActivityRecord>> {
  const { from, to } = computeDateRange(range);
  const queryFrom = from ?? '2020-01-01';
  const queryTo = to ?? todayIsoDate();

  const [historySnapshots, roomToday] = await Promise.all([
    StepCounter.getHistory(queryFrom, queryTo).catch(() => []),
    LocalDb.getTodayActivity().catch(() => null),
  ]);

  const byDate = new Map<string, DailyActivityRecord>();
  for (const snap of historySnapshots) {
    byDate.set(snap.date, {
      id: `local-${snap.date}`,
      activityDate: snap.date,
      timezoneId: 'local',
      steps: snap.stepsToday,
      distanceM: Math.round(snap.stepsToday * 0.72),
      calories: Number((snap.stepsToday * 0.04).toFixed(1)),
      activeMinutes: Math.round(snap.stepsToday / 95),
      updatedAt: new Date(snap.updatedAtMs || Date.now()).toISOString(),
      isLocalOnly: true,
    });
  }

  const todayState = useTodayActivity.getState();
  const todayStr = roomToday?.date ?? todayState.date ?? todayIsoDate();
  const todaySteps = Math.max(roomToday?.steps ?? 0, todayState.steps ?? 0);
  if (todaySteps > 0 || !byDate.has(todayStr)) {
    byDate.set(todayStr, {
      id: `local-${todayStr}`,
      activityDate: todayStr,
      timezoneId: roomToday?.timezoneId ?? 'local',
      steps: todaySteps,
      distanceM: roomToday?.distanceM ?? todayState.distanceM ?? Math.round(todaySteps * 0.72),
      calories: roomToday?.calories ?? todayState.calories ?? Number((todaySteps * 0.04).toFixed(1)),
      activeMinutes:
        roomToday?.activeMinutes ?? todayState.activeMinutes ?? Math.round(todaySteps / 95),
      updatedAt: new Date(roomToday?.updatedAtMs || Date.now()).toISOString(),
      isLocalOnly: true,
    });
  }

  const sorted = Array.from(byDate.values()).sort((a, b) =>
    b.activityDate.localeCompare(a.activityDate),
  );
  const start = page * size;
  const items = sorted.slice(start, start + size);
  const totalItems = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));

  return {
    items,
    page,
    size,
    totalItems,
    totalPages,
    hasNext: start + items.length < totalItems,
  };
}

export const activityHistoryApi = {
  getHistory: async (
    range: StepHistoryRange,
    page = 0,
    size = 15,
  ): Promise<PageResponse<DailyActivityRecord>> => {
    const { from, to } = computeDateRange(range);
    return traceAsync(
      'step_history_load_trace',
      async () => {
        try {
          const params: Record<string, string | number> = { page, size };
          if (from) params.from = from;
          if (to) params.to = to;

          const res = await apiClient.get<ApiResponse<PageResponse<DailyActivityRecord>>>(
            '/api/activities/history',
            { params },
          );
          if (res.data?.data) {
            return res.data.data;
          }
          return loadLocalFallback(range, page, size);
        } catch {
          return loadLocalFallback(range, page, size);
        }
      },
      { range, page: String(page) },
    );
  },
};
