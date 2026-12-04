import {
  estimateSportTargetCalories,
  FITNESS_LEVEL_ORDER,
  formatPaceRangeForUnit,
  getFitnessLevelSpec,
  getSportGoalPresets,
  getSportTrainingSpec,
  normalizeFitnessLevel,
} from '../fitnessLevels';

describe('fitnessLevels tier differentiation', () => {
  it('defines strictly ascending step, calorie, duration, and session tiers', () => {
    const [beginner, intermediate, advanced] = FITNESS_LEVEL_ORDER.map(level =>
      getFitnessLevelSpec(level),
    );

    expect(beginner.dailyStepGoal).toBe(6000);
    expect(intermediate.dailyStepGoal).toBe(8500);
    expect(advanced.dailyStepGoal).toBe(12000);

    expect(beginner.dailyCaloriesHint).toBeLessThan(intermediate.dailyCaloriesHint);
    expect(intermediate.dailyCaloriesHint).toBeLessThan(advanced.dailyCaloriesHint);

    expect(beginner.weeklySessions).toBeLessThan(intermediate.weeklySessions);
    expect(intermediate.weeklySessions).toBeLessThan(advanced.weeklySessions);

    expect(beginner.recommendedExerciseType).toBe('WALKING');
    expect(advanced.recommendedExerciseType).toBe('RUNNING');
  });

  it('gives WALKING, RUNNING, and CYCLING distinct distances and calorie estimates', () => {
    const walk = getSportTrainingSpec('WALKING', 'intermediate');
    const run = getSportTrainingSpec('RUNNING', 'intermediate');
    const cycle = getSportTrainingSpec('CYCLING', 'intermediate');

    expect(walk.targetDistanceM).toBeLessThan(run.targetDistanceM);
    expect(run.targetDistanceM).toBeLessThan(cycle.targetDistanceM);

    const walkKcal = estimateSportTargetCalories(walk, 70);
    const runKcal = estimateSportTargetCalories(run, 70);
    const cycleKcal = estimateSportTargetCalories(cycle, 70);

    expect(walkKcal).toBeGreaterThan(0);
    expect(runKcal).toBeGreaterThan(walkKcal);
    expect(cycleKcal).toBeGreaterThan(runKcal);

    expect(getSportGoalPresets('DAILY_DISTANCE', 'intermediate', 'CYCLING')).toEqual([
      '10000',
      '15000',
      '22000',
    ]);
    expect(getSportGoalPresets('DAILY_DISTANCE', 'intermediate', 'WALKING')).toEqual([
      '3000',
      '4000',
      '6000',
    ]);
  });

  it('normalizes unknown or null fitness levels safely to intermediate', () => {
    expect(normalizeFitnessLevel(null)).toBe('intermediate');
    expect(normalizeFitnessLevel(undefined)).toBe('intermediate');
    expect(normalizeFitnessLevel('invalid')).toBe('intermediate');
    expect(getFitnessLevelSpec('advanced').tierNumber).toBe(3);
  });

  it('formats pace ranges in both km and mi units', () => {
    const spec = getFitnessLevelSpec('intermediate');
    expect(formatPaceRangeForUnit(spec, 'km')).toBe("5'45\" – 7'00\" /km");
    expect(formatPaceRangeForUnit(spec, 'mi')).toContain('/mi');
  });
});
