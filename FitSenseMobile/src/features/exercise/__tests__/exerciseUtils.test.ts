import { calculateCalories } from '../exerciseUtils';

describe('calculateCalories', () => {
  it('returns 0 when standing still or within GPS drift (< 10m)', () => {
    expect(calculateCalories('RUNNING', 600, 70, 0)).toBe(0);
    expect(calculateCalories('RUNNING', 1800, 70, 9.5)).toBe(0);
    expect(calculateCalories('WALKING', 1200, 65, 0)).toBe(0);
    expect(calculateCalories('CYCLING', 900, 80, 5)).toBe(0);
  });

  it('returns 0 when duration is 0 or negative', () => {
    expect(calculateCalories('RUNNING', 0, 70, 1000)).toBe(0);
    expect(calculateCalories('WALKING', -10, 70, 500)).toBe(0);
  });

  it('uses running coefficient for real running speed (>= 1.8 m/s)', () => {
    // 5 km in 25 min (3.33 m/s), 70kg -> 5 * 70 * 1.036 = 362.6
    expect(calculateCalories('RUNNING', 1500, 70, 5000)).toBe(362.6);
  });

  it('scales down to walking intensity when RUNNING speed is slow walking (< 1.8 m/s)', () => {
    // 1 km in 20 min (0.83 m/s), 70kg -> 1 * 70 * 0.65 = 45.5
    expect(calculateCalories('RUNNING', 1200, 70, 1000)).toBe(45.5);
  });

  it('calculates distance-based calories for walking and cycling', () => {
    // 2 km walking, 70kg -> 2 * 70 * 0.65 = 91
    expect(calculateCalories('WALKING', 1800, 70, 2000)).toBe(91);
    // 10 km cycling, 70kg -> 10 * 70 * 0.45 = 315
    expect(calculateCalories('CYCLING', 1800, 70, 10000)).toBe(315);
  });
});
