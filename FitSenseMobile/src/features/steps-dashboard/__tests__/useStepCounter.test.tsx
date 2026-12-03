import React from 'react';
import { DeviceEventEmitter } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';

import { StepCounter } from '../../../services/native';
import type { StepCounterSnapshot } from '../../../types/native-interface';
import { useStepCounter } from '../useStepCounter';

function HookHarness({
  onValue,
}: {
  onValue: (value: ReturnType<typeof useStepCounter>) => void;
}) {
  const value = useStepCounter();
  onValue(value);
  return null;
}

describe('useStepCounter', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps listening and receives STEP_UPDATE when getTodaySteps times out on a stationary device', async () => {
    jest.spyOn(StepCounter, 'getStatus').mockResolvedValue('AVAILABLE');
    jest.spyOn(StepCounter, 'start').mockResolvedValue();
    jest.spyOn(StepCounter, 'stop').mockResolvedValue();
    jest
      .spyOn(StepCounter, 'getTodaySteps')
      .mockRejectedValue(new Error('Step counter sensor did not report a value'));

    let latest!: ReturnType<typeof useStepCounter>;
    await act(async () => {
      ReactTestRenderer.create(
        <HookHarness
          onValue={value => {
            latest = value;
          }}
        />,
      );
    });

    expect(StepCounter.start).toHaveBeenCalledTimes(1);
    expect(latest.isListening).toBe(true);
    expect(latest.snapshot).toBeNull();

    const update: StepCounterSnapshot = {
      stepsToday: 12,
      stepsSinceBoot: 1012,
      baselineCounter: 1000,
      date: '2026-12-01',
      bootCount: 1,
      status: 'AVAILABLE',
      updatedAtMs: 1700000000000,
    };

    await act(async () => {
      DeviceEventEmitter.emit('STEP_UPDATE', update);
    });

    expect(latest.isListening).toBe(true);
    expect(latest.snapshot).toEqual(update);
  });

  it('sets isListening to false and skips getTodaySteps if StepCounter.start fails', async () => {
    jest.spyOn(StepCounter, 'getStatus').mockResolvedValue('AVAILABLE');
    jest.spyOn(StepCounter, 'start').mockRejectedValue(new Error('UNAVAILABLE'));
    jest.spyOn(StepCounter, 'stop').mockResolvedValue();
    const getTodaySpy = jest.spyOn(StepCounter, 'getTodaySteps');

    let latest!: ReturnType<typeof useStepCounter>;
    await act(async () => {
      ReactTestRenderer.create(
        <HookHarness
          onValue={value => {
            latest = value;
          }}
        />,
      );
    });

    expect(latest.isListening).toBe(false);
    expect(getTodaySpy).not.toHaveBeenCalled();
  });
});
