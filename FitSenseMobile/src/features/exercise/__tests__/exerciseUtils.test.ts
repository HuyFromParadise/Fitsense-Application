import {
  calculateCalories,
  formatDistanceValue,
  formatPaceForUnit,
  formatSpeedForUnit,
} from '../exerciseUtils';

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

  it('scales calorie coefficient by sport and real speed', () => {
    // 5 km running in 25 min (3.33 m/s -> 1.08 kcal/kg/km), 70kg -> 5 * 70 * 1.08 = 378
    expect(calculateCalories('RUNNING', 1500, 70, 5000)).toBe(378);
    // 5 km fast tempo running in 20 min (4.17 m/s -> 1.16 kcal/kg/km) -> 5 * 70 * 1.16 = 406
    expect(calculateCalories('RUNNING', 1200, 70, 5000)).toBe(406);
    // 2 km casual walking in 30 min (1.11 m/s -> 0.55 kcal/kg/km) -> 2 * 70 * 0.55 = 77
    expect(calculateCalories('WALKING', 1800, 70, 2000)).toBe(77);
    // 2 km brisk walking in 20 min (1.67 m/s -> 0.78 kcal/kg/km) -> 2 * 70 * 0.78 = 109.2
    expect(calculateCalories('WALKING', 1200, 70, 2000)).toBe(109.2);
    // 10 km moderate cycling in 30 min (5.56 m/s -> 0.48 kcal/kg/km) -> 10 * 70 * 0.48 = 336
    expect(calculateCalories('CYCLING', 1800, 70, 10000)).toBe(336);
    // 15 km fast cycling in 30 min (8.33 m/s -> 0.58 kcal/kg/km) -> 15 * 70 * 0.58 = 609
    expect(calculateCalories('CYCLING', 1800, 70, 15000)).toBe(609);
  });

  it('scales down to walking intensity when RUNNING speed is slow walking (< 1.8 m/s)', () => {
    // 1 km in 20 min (0.83 m/s -> 0.65), 70kg -> 1 * 70 * 0.65 = 45.5
    expect(calculateCalories('RUNNING', 1200, 70, 1000)).toBe(45.5);
  });
});

describe('unit conversion helpers', () => {
  it('formats distance in km and miles', () => {
    expect(formatDistanceValue(5000, 'km')).toBe('5.00');
    expect(formatDistanceValue(1609.344, 'mi')).toBe('1.00');
    expect(formatDistanceValue(-10, 'mi')).toBe('0.00');
  });

  it('formats pace per km and per mile', () => {
    expect(formatPaceForUnit(300, 'km')).toBe("5'00\"");
    // 300 sec/km = 5:00/km -> ~8:02/mi
    expect(formatPaceForUnit(300, 'mi')).toBe("8'02\"");
    expect(formatPaceForUnit(null, 'mi')).toBe("--'--\"");
  });

  it('formats speed in km/h and mph', () => {
    expect(formatSpeedForUnit(10, 'km')).toBe('36.0');
    expect(formatSpeedForUnit(10, 'mi')).toBe('22.4');
    expect(formatSpeedForUnit(0, 'mi')).toBe('0.0');
  });
});
