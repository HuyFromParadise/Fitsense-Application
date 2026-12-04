import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { getFitnessLevelSpec, useProfile } from '../profile';
import { syncManager } from '../../services/sync';
import { toExerciseCreatePayload } from '../../services/sync/exerciseSync';
import { exerciseApi } from './exerciseApi';
import { exerciseNative } from './exerciseNative';
import { calculateCalories } from './exerciseUtils';
import {
  ExerciseActiveSession,
  ExerciseStatus,
  ExerciseSummary,
  ExerciseType,
  NativeExercisePoint,
} from './types';

export interface RouteCoord {
  latitude: number;
  longitude: number;
}

export const useExerciseTracking = () => {
  const queryClient = useQueryClient();
  const { profile } = useProfile();
  const weightKg = profile?.weightKg ?? 70;
  const fitnessLevelSpec = getFitnessLevelSpec(profile?.fitnessLevel);

  const [selectedType, setSelectedTypeState] = useState<ExerciseType>(
    fitnessLevelSpec.recommendedExerciseType,
  );
  const hasManualTypeRef = useRef(false);
  const [status, setStatus] = useState<ExerciseStatus>('IDLE');

  const setSelectedType = useCallback((type: ExerciseType) => {
    hasManualTypeRef.current = true;
    setSelectedTypeState(type);
  }, []);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [pausedTotalMs, setPausedTotalMs] = useState<number>(0);
  const [pauseStartMs, setPauseStartMs] = useState<number | null>(null);

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [distanceM, setDistanceM] = useState<number>(0);
  const [currentSpeedMps, setCurrentSpeedMps] = useState<number>(0);
  const [routeCoords, setRouteCoords] = useState<RouteCoord[]>([]);
  const [rawPoints, setRawPoints] = useState<NativeExercisePoint[]>([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [finishedSummary, setFinishedSummary] = useState<{
    summary: ExerciseSummary;
    syncedToServer: boolean;
  } | null>(null);

  const recoveryCheckedRef = useRef(false);
  const lastPointAtRef = useRef<number>(0);
  const lastPointRef = useRef<NativeExercisePoint | null>(null);

  useEffect(() => {
    if (status === 'IDLE' && !hasManualTypeRef.current) {
      setSelectedTypeState(fitnessLevelSpec.recommendedExerciseType);
    }
  }, [fitnessLevelSpec.recommendedExerciseType, status]);

  const uploadSessionToServer = useCallback(
    async (
      id: string,
      type: ExerciseType,
      startedMs: number,
      endedMs: number,
      pausedMs: number,
      distM: number,
      durSec: number,
      kcal: number,
      points: NativeExercisePoint[]
    ): Promise<boolean> => {
      const payload = toExerciseCreatePayload(
        {
          id,
          type,
          status: 'FINISHED',
          startedAtMs: startedMs,
          endedAtMs: endedMs,
          pausedTotalMs: pausedMs,
          pointCount: points.length,
          distanceM: distM,
          durationSeconds: durSec,
          calories: kcal,
          updatedAtMs: endedMs,
          syncState: 'PENDING',
        },
        points,
      );
      try {
        await exerciseApi.createExercise({
          id: payload.id,
          type: payload.type,
          status: payload.status,
          startedAt: payload.startedAt,
          endedAt: payload.endedAt,
          pausedSeconds: payload.pausedSeconds,
          gpsPoints: payload.gpsPoints,
          metrics: payload.metrics,
        });
        await exerciseNative.markSessionSynced(id);
        queryClient.invalidateQueries({ queryKey: ['exercises'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        queryClient.invalidateQueries({ queryKey: ['goals'] });
        return true;
      } catch (err) {
        console.warn('Offline or upload failed; queueing session in SyncQueue:', err);
        await syncManager.enqueueExercisePayload(payload, false).catch(() => {});
        queryClient.invalidateQueries({ queryKey: ['goals'] });
        return false;
      }
    },
    [queryClient]
  );

  const restoreSessionUI = useCallback(
    async (active: ExerciseActiveSession) => {
      const existingPoints = await exerciseNative.getLocalExercisePoints(active.sessionId);
      setSessionId(active.sessionId);
      setSelectedType(active.type);
      setStatus(active.status);
      setStartedAtMs(active.startedAtMs);
      setPausedTotalMs(active.pausedTotalMs);
      setDistanceM(active.distanceM);
      setRawPoints(existingPoints);
      setRouteCoords(
        existingPoints.map((p) => ({ latitude: p.latitude, longitude: p.longitude }))
      );
      if (active.status === 'PAUSED') {
        setPauseStartMs(Date.now());
      } else {
        setPauseStartMs(null);
      }
      const activeSec = Math.max(
        0,
        Math.floor((Date.now() - active.startedAtMs - active.pausedTotalMs) / 1000)
      );
      setElapsedSeconds(activeSec);
    },
    []
  );

  // Check for killed session recovery on mount (Day 8 edge case)
  useEffect(() => {
    if (recoveryCheckedRef.current) return;
    recoveryCheckedRef.current = true;

    exerciseNative.getActiveSession().then(async (active) => {
      if (!active) return;

      await restoreSessionUI(active);

      Alert.alert(
        'Khôi phục buổi tập',
        `Phát hiện một buổi ${active.type} đang chạy dở (${(
          active.distanceM / 1000
        ).toFixed(2)} km). Bạn muốn tiếp tục hay kết thúc?`,
        [
          {
            text: 'Kết thúc ngay',
            style: 'destructive',
            onPress: async () => {
              const endedMs = Date.now();
              const finished = await exerciseNative.finish();
              const pts = await exerciseNative.getLocalExercisePoints(finished.sessionId);
              const durSec = Math.max(
                0,
                Math.floor((endedMs - finished.startedAtMs - finished.pausedTotalMs) / 1000)
              );
              const kcal = calculateCalories(
                finished.type,
                durSec,
                weightKg,
                finished.distanceM,
              );
              const synced = await uploadSessionToServer(
                finished.sessionId,
                finished.type,
                finished.startedAtMs,
                endedMs,
                finished.pausedTotalMs,
                finished.distanceM,
                durSec,
                kcal,
                pts
              );
              setStatus('IDLE');
              setSessionId(null);
              setFinishedSummary({
                syncedToServer: synced,
                summary: {
                  id: finished.sessionId,
                  type: finished.type,
                  status: 'FINISHED',
                  startedAt: new Date(finished.startedAtMs).toISOString(),
                  endedAt: new Date(endedMs).toISOString(),
                  pausedSeconds: Math.floor(finished.pausedTotalMs / 1000),
                  metrics: {
                    distanceM: finished.distanceM,
                    durationSeconds: durSec,
                    avgPaceSecPerKm:
                      finished.distanceM > 0 ? durSec / (finished.distanceM / 1000) : null,
                    avgSpeedMps: durSec > 0 ? finished.distanceM / durSec : 0,
                    calories: kcal,
                  },
                },
              });
            },
          },
          {
            text: 'Tiếp tục',
            onPress: async () => {
              if (active.status === 'PAUSED') {
                await exerciseNative.resume();
                setStatus('ACTIVE');
                setPauseStartMs(null);
              }
            },
          },
        ]
      );
    });
  }, [restoreSessionUI, uploadSessionToServer, weightKg]);

  // Subscribe to native location updates
  useEffect(() => {
    const unsubscribe = exerciseNative.subscribe((event) => {
      if (event.state === 'POINT_RECORDED') {
        const now = Date.now();
        lastPointAtRef.current = now;
        setDistanceM(event.distanceM);

        let nextSpeed = event.point.speedMps;
        if (nextSpeed === null && lastPointRef.current) {
          const prev = lastPointRef.current;
          const dtSec = Math.max(0.5, (event.point.recordedAtMs - prev.recordedAtMs) / 1000);
          const distDelta = Math.max(0, event.distanceM - distanceMRef.current);
          nextSpeed = distDelta / dtSec;
        }
        lastPointRef.current = event.point;
        if (nextSpeed !== null && Number.isFinite(nextSpeed) && nextSpeed >= 0) {
          setCurrentSpeedMps(nextSpeed);
        }

        setRawPoints((prev) => [...prev, event.point]);
        setRouteCoords((prev) => [
          ...prev,
          { latitude: event.point.latitude, longitude: event.point.longitude },
        ]);
      } else if (
        event.state === 'STARTED' ||
        event.state === 'PAUSED' ||
        event.state === 'RESUMED'
      ) {
        setStatus(event.session.status);
        setPausedTotalMs(event.session.pausedTotalMs);
        setDistanceM(event.session.distanceM);
        if (event.state === 'PAUSED') {
          setCurrentSpeedMps(0);
        }
      }
    });
    return unsubscribe;
  }, []);

  const distanceMRef = useRef(distanceM);
  distanceMRef.current = distanceM;

  // Timer tick (excludes paused duration) + reset speed to 0 when stationary > 5s
  useEffect(() => {
    if (status !== 'ACTIVE' || !startedAtMs) return;

    const timer = setInterval(() => {
      const now = Date.now();
      const activeMs = Math.max(0, now - startedAtMs - pausedTotalMs);
      setElapsedSeconds(Math.floor(activeMs / 1000));
      if (lastPointAtRef.current > 0 && now - lastPointAtRef.current > 5000) {
        setCurrentSpeedMps(0);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [status, startedAtMs, pausedTotalMs]);

  const startWorkout = async () => {
    const granted = await exerciseNative.requestLocationPermission();
    if (!granted) {
      Alert.alert(
        'Thiếu quyền vị trí',
        'Không thể bắt đầu buổi tập GPS khi chưa được cấp quyền truy cập vị trí.'
      );
      return;
    }

    try {
      const session = await exerciseNative.start(selectedType);
      const initialPausedMs = session.pausedTotalMs ?? 0;
      const initialDistM = session.distanceM ?? 0;
      const initialElapsedSec = Math.max(
        0,
        Math.floor((Date.now() - session.startedAtMs - initialPausedMs) / 1000),
      );
      lastPointAtRef.current = 0;
      lastPointRef.current = null;
      setSessionId(session.sessionId);
      setStartedAtMs(session.startedAtMs);
      setPausedTotalMs(initialPausedMs);
      setPauseStartMs(null);
      setElapsedSeconds(initialElapsedSec);
      setDistanceM(initialDistM);
      setCurrentSpeedMps(0);
      if (session.pointCount > 0) {
        const existingPoints = await exerciseNative.getLocalExercisePoints(session.sessionId);
        setRawPoints(existingPoints);
        setRouteCoords(
          existingPoints.map(p => ({ latitude: p.latitude, longitude: p.longitude })),
        );
        lastPointRef.current = existingPoints[existingPoints.length - 1] ?? null;
      } else {
        setRouteCoords([]);
        setRawPoints([]);
      }
      setFinishedSummary(null);
      setStatus('ACTIVE');
    } catch (err: any) {
      Alert.alert('Lỗi khởi tạo GPS', err.message || 'Không thể bắt đầu buổi tập.');
    }
  };

  const pauseWorkout = async () => {
    try {
      await exerciseNative.pause();
      setPauseStartMs(Date.now());
      setStatus('PAUSED');
    } catch (err: any) {
      Alert.alert('Lỗi', err.message);
    }
  };

  const resumeWorkout = async () => {
    try {
      await exerciseNative.resume();
      if (pauseStartMs) {
        setPausedTotalMs((prev) => prev + Math.max(0, Date.now() - pauseStartMs));
      }
      setPauseStartMs(null);
      setStatus('ACTIVE');
    } catch (err: any) {
      Alert.alert('Lỗi', err.message);
    }
  };

  const finishWorkout = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      let currentSessionId = sessionId;
      let currentStartedAtMs = startedAtMs;

      // Fallback to active native session if React state was cleared/desynced
      if (!currentSessionId || !currentStartedAtMs) {
        const active = await exerciseNative.getActiveSession();
        if (active) {
          currentSessionId = active.sessionId;
          currentStartedAtMs = active.startedAtMs;
        } else {
          setStatus('IDLE');
          return;
        }
      }

      const endedMs = Date.now();
      const extraPause = pauseStartMs ? Math.max(0, endedMs - pauseStartMs) : 0;
      const finalPausedMs = pausedTotalMs + extraPause;

      const finished = await exerciseNative.finish();
      const targetId = currentSessionId || finished.sessionId;
      const persistedPoints = await exerciseNative.getLocalExercisePoints(targetId);
      const pointsToSave = persistedPoints.length > 0 ? persistedPoints : rawPoints;
      const finalDist = Math.max(distanceM, finished.distanceM);

      const finalDurationSec = Math.max(
        1,
        Math.floor((endedMs - currentStartedAtMs - finalPausedMs) / 1000)
      );
      const calories = calculateCalories(
        selectedType,
        finalDurationSec,
        weightKg,
        finalDist,
      );
      const avgSpeed = finalDist / finalDurationSec;
      const avgPace = finalDist > 0 ? finalDurationSec / (finalDist / 1000) : null;

      const synced = await uploadSessionToServer(
        targetId,
        selectedType,
        currentStartedAtMs,
        endedMs,
        finalPausedMs,
        finalDist,
        finalDurationSec,
        calories,
        pointsToSave
      );

      setFinishedSummary({
        syncedToServer: synced,
        summary: {
          id: targetId,
          type: selectedType,
          status: 'FINISHED',
          startedAt: new Date(currentStartedAtMs).toISOString(),
          endedAt: new Date(endedMs).toISOString(),
          pausedSeconds: Math.floor(finalPausedMs / 1000),
          metrics: {
            distanceM: Math.round(finalDist * 100) / 100,
            durationSeconds: finalDurationSec,
            avgPaceSecPerKm: avgPace,
            avgSpeedMps: avgSpeed,
            calories,
          },
        },
      });

      setStatus('IDLE');
      setSessionId(null);
      setStartedAtMs(null);
      setPauseStartMs(null);
      queryClient.invalidateQueries({ queryKey: ['goals'] }).catch(() => {});
    } catch (err: any) {
      Alert.alert('Lỗi kết thúc buổi tập', err.message || 'Không thể dừng buổi tập');
    } finally {
      setIsSyncing(false);
    }
  };

  const calories = calculateCalories(
    selectedType,
    elapsedSeconds,
    weightKg,
    distanceM,
  );
  const avgPaceSecPerKm =
    distanceM >= 20 && elapsedSeconds > 0 ? elapsedSeconds / (distanceM / 1000) : null;

  return {
    selectedType,
    setSelectedType,
    fitnessLevelSpec,
    status,
    elapsedSeconds,
    distanceM,
    currentSpeedMps,
    avgPaceSecPerKm,
    calories,
    routeCoords,
    isSyncing,
    finishedSummary,
    dismissSummary: () => setFinishedSummary(null),
    startWorkout,
    pauseWorkout,
    resumeWorkout,
    finishWorkout,
  };
};
