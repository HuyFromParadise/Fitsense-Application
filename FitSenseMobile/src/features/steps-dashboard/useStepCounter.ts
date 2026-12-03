import { useCallback, useEffect, useState } from 'react';

import { addNativeListener, StepCounter } from '../../services/native';
import type {
  PermissionStatus,
  StepCounterSnapshot,
  StepCounterStatus,
} from '../../types/native-interface';

export function useStepCounter() {
  const [snapshot, setSnapshot] = useState<StepCounterSnapshot | null>(null);
  const [status, setStatus] = useState<StepCounterStatus>('AVAILABLE');
  const [permission, setPermission] = useState<PermissionStatus>('NOT_DETERMINED');
  const [isListening, setIsListening] = useState(false);

  const startTracking = useCallback(async (isActive: () => boolean) => {
    try {
      await StepCounter.start();
      if (!isActive()) return;
      setIsListening(true);
    } catch {
      if (isActive()) setIsListening(false);
      return;
    }

    try {
      const current = await StepCounter.getTodaySteps();
      if (isActive()) setSnapshot(current);
    } catch {
      // Stationary devices may not emit an initial TYPE_STEP_COUNTER event within the read timeout;
      // the native listener is already registered and will emit STEP_UPDATE on the first step.
    }
  }, []);

  const start = useCallback(() => startTracking(() => true), [startTracking]);

  useEffect(() => {
    let active = true;
    const unsubscribe = addNativeListener('STEP_UPDATE', next => {
      if (active) setSnapshot(next);
    });

    (async () => {
      const nextStatus = await StepCounter.getStatus();
      if (!active) return;
      setStatus(nextStatus);
      if (nextStatus === 'PERMISSION_DENIED') {
        setPermission('DENIED');
      } else if (nextStatus === 'AVAILABLE') {
        setPermission('GRANTED');
      }

      if (nextStatus === 'AVAILABLE') {
        await startTracking(() => active);
      }
    })();

    return () => {
      active = false;
      unsubscribe();
      StepCounter.stop().catch(() => {});
    };
  }, [startTracking]);

  const requestPermission = useCallback(async () => {
    const result = await StepCounter.requestPermission();
    setPermission(result);
    if (result === 'GRANTED') {
      const nextStatus = await StepCounter.getStatus();
      setStatus(nextStatus);
      if (nextStatus === 'AVAILABLE') await start();
    }
    return result;
  }, [start]);

  return { snapshot, status, permission, requestPermission, isListening };
}
