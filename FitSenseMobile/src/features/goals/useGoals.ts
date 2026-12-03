import { useContext, useEffect } from 'react';
import {
  QueryClient,
  QueryClientContext,
  useMutation,
  useQuery,
} from '@tanstack/react-query';

import { LocalDb, Notification } from '../../services/native';
import type { LocalExerciseRow } from '../../types/native-interface';
import { goalsApi } from './goalsApi';
import {
  createEmptySportMap,
  sumWeeklyExercises,
  todayStartMs,
  weekEndMs,
  weekStartMs,
  type WeeklyExerciseTotals,
} from './goalProgress';
import type { GoalUpsertRequest } from './types';

const PAGE_SIZE = 100;

/** Đọc `local_exercise` theo trang (chỉ đọc), dừng khi tới trước tuần hiện tại. */
async function loadWeeklyExercises(weekStart: number): Promise<LocalExerciseRow[]> {
  const rows: LocalExerciseRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await LocalDb.getLocalExercises(PAGE_SIZE, offset);
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
    if (page[page.length - 1].startedAtMs < weekStart) break;
  }
  return rows;
}

export function useWeeklyExerciseTotals(enabled: boolean): WeeklyExerciseTotals {
  const weekStart = weekStartMs();
  const query = useQuery({
    queryKey: ['goals', 'weekly-exercises', weekStart],
    queryFn: () => loadWeeklyExercises(weekStart),
    enabled,
    staleTime: 60_000,
  });

  if (!query.data) {
    return {
      count: 0,
      durationSeconds: 0,
      bySport: createEmptySportMap(),
      todayBySport: createEmptySportMap(),
    };
  }

  return sumWeeklyExercises(query.data, weekStart, weekEndMs(), todayStartMs());
}

const fallbackQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export function useGoals() {
  const contextClient = useContext(QueryClientContext);
  const queryClient = contextClient ?? fallbackQueryClient;
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['goals'] });

  const list = useQuery(
    {
      queryKey: ['goals', 'list'],
      queryFn: goalsApi.listGoals,
      enabled: Boolean(contextClient),
    },
    queryClient,
  );

  useEffect(() => {
    const dailyStepGoal = list.data?.find(g => g.type === 'DAILY_STEPS' && g.enabled);
    if (dailyStepGoal && dailyStepGoal.targetValue > 0) {
      Notification.setDailyStepGoal?.(dailyStepGoal.targetValue).catch(() => {});
    }
  }, [list.data]);

  const create = useMutation(
    {
      mutationFn: (request: GoalUpsertRequest) => goalsApi.createGoal(request),
      onSuccess: invalidate,
    },
    queryClient,
  );
  const update = useMutation(
    {
      mutationFn: ({ id, request }: { id: string; request: GoalUpsertRequest }) =>
        goalsApi.updateGoal(id, request),
      onSuccess: invalidate,
    },
    queryClient,
  );
  const remove = useMutation(
    {
      mutationFn: (id: string) => goalsApi.deleteGoal(id),
      onSuccess: invalidate,
    },
    queryClient,
  );

  return { list, create, update, remove };
}
