import { describe, expect, it } from 'vitest';
import type { ExerciseDto } from '../src';
import { autoFocus, recentMuscleDays, roundLoad, suggestLoad, suggestWorkout } from '../src';

const ex = (
  id: string,
  muscle: string,
  category: ExerciseDto['category'] = 'strength',
): ExerciseDto => ({
  id,
  key: id,
  category,
  tracking: 'weight_reps',
  name: id,
  instructions: null,
  videoUrl: null,
  images: [],
  equipmentCategoryKey: null,
  muscles: [{ key: muscle, name: muscle, primary: true }],
  isActive: true,
});
const library = [
  ex('squat', 'quads'),
  ex('bench', 'chest'),
  ex('row', 'back'),
  ex('pulldown', 'back'),
  ex('rdl', 'hamstrings'),
  ex('press', 'shoulders'),
  ex('plank', 'core'),
  ex('curl', 'biceps'),
  ex('pushdown', 'triceps'),
  ex('burpee', 'full_body', 'crossfit'),
];

describe('workout suggestion', () => {
  it('is deterministic per seed, never repeats an exercise and respects the time budget', () => {
    const a = suggestWorkout(library, {
      focus: 'full_body',
      level: 'beginner',
      minutes: 45,
      seed: '2026-11-17',
    });
    const b = suggestWorkout(library, {
      focus: 'full_body',
      level: 'beginner',
      minutes: 45,
      seed: '2026-11-17',
    });
    expect(a).toEqual(b);
    expect(a.items).toHaveLength(5);
    expect(new Set(a.items.map((i) => i.exerciseId)).size).toBe(a.items.length);
    expect(a.items[0]).toMatchObject({ sets: 3, reps: '10-12', restS: 60 });
  });

  it('auto focus avoids muscles trained recently', () => {
    const recent = recentMuscleDays(
      [
        {
          startedAt: new Date(Date.now() - 86_400_000).toISOString(),
          exerciseIds: ['bench', 'press', 'squat'],
        },
      ],
      library,
    );
    expect(recent).toMatchObject({ chest: 1, shoulders: 1, quads: 1 });
    expect(autoFocus(recent)).toBe('pull');
    expect(autoFocus({})).toBe('full_body');
  });

  it('skips inactive exercises and slots without a match', () => {
    const lib = library.map((e) => (e.id === 'curl' ? { ...e, isActive: false } : e));
    const s = suggestWorkout(lib, { focus: 'upper', level: 'advanced', minutes: 60, seed: 'x' });
    expect(s.items.some((i) => i.exerciseId === 'curl')).toBe(false);
    expect(s.items.every((i) => i.sets === 4)).toBe(true);
  });
});

describe('circuit training', () => {
  const lib = [
    ...library,
    { ...ex('back_squat', 'quads'), equipmentCategoryKey: 'racks_benches' },
    ex('treadmill_walk', 'cardio', 'cardio'),
  ];
  it('gives rounds with short breaks, a warm-up, and no heavy rack lifts', () => {
    const s = suggestWorkout(lib, {
      focus: 'full_body',
      level: 'intermediate',
      minutes: 45,
      seed: 'c',
      circuit: true,
    });
    expect(s.circuit).toEqual({ rounds: 3, restBetweenRoundsS: 90 });
    expect(s.warmUp?.name).toBe('treadmill_walk');
    expect(s.items.every((i) => i.sets === 3 && i.restS === 15)).toBe(true);
    expect(s.items.some((i) => i.name === 'back_squat' || i.name === 'treadmill_walk')).toBe(false);
    const normal = suggestWorkout(lib, {
      focus: 'full_body',
      level: 'intermediate',
      minutes: 45,
      seed: 'c',
    });
    expect(normal.circuit).toBeNull();
    expect(normal.warmUp).toBeNull();
  });
});

describe('suggested weights', () => {
  const bench = { id: 'b', key: 'bench_press', tracking: 'weight_reps' as const };
  it('starts cautiously from body weight, gender, age and experience', () => {
    expect(suggestLoad(bench, { level: 'beginner', gender: 'male', bodyWeightKg: 80 })).toEqual({
      weightKg: 35,
      reps: 10,
    });
    const woman = suggestLoad(bench, { level: 'beginner', gender: 'female', bodyWeightKg: 60 });
    expect(woman.weightKg).toBe(15); // upper body: 60%
    // Legs and glutes: 80% (women are relatively stronger in the lower body).
    const legPress = { id: 'lp', key: 'leg_press', tracking: 'weight_reps' as const };
    expect(
      suggestLoad(legPress, { level: 'beginner', gender: 'female', bodyWeightKg: 60 }).weightKg,
    ).toBe(47.5);
    const older = suggestLoad(bench, {
      level: 'beginner',
      gender: 'male',
      bodyWeightKg: 80,
      age: 60,
    });
    expect(older.weightKg).toBeLessThan(35);
    expect(suggestLoad(bench, { level: 'advanced', gender: 'male', bodyWeightKg: 80 })).toEqual({
      weightKg: 62.5,
      reps: 6,
    });
  });
  it('works from logged history once there is some, so it grows with progress', () => {
    const r = suggestLoad(bench, { level: 'beginner', bests: { b: { e1rm: 100 } } });
    // 100 / (1 + 10/30) * 0.85 = 63.75 -> down to 62.5
    expect(r.weightKg).toBe(62.5);
  });
  it('gives no weight for bodyweight or timed exercises', () => {
    expect(
      suggestLoad({ id: 'p', key: 'push_up', tracking: 'reps' }, { level: 'beginner' }),
    ).toEqual({
      weightKg: null,
      reps: 10,
    });
  });
  it('rounds to plates (2.5 kg) and dumbbells (1 kg)', () => {
    expect(roundLoad(33.4)).toBe(32.5);
    expect(roundLoad(7.6)).toBe(7);
    expect(roundLoad(0.2)).toBe(1);
  });
});

describe('every lift starts with a weight', () => {
  it('an exercise without its own share uses one for its equipment', () => {
    const machine = {
      id: 'm',
      key: 'some_new_machine',
      tracking: 'weight_reps' as const,
      equipmentCategoryKey: 'strength_machines',
    };
    expect(
      suggestLoad(machine, { level: 'beginner', gender: 'male', bodyWeightKg: 80 }).weightKg,
    ).toBe(22.5);
    const unknown = { id: 'u', key: 'mystery', tracking: 'weight_reps' as const };
    expect(suggestLoad(unknown, { level: 'beginner', bodyWeightKg: 80 }).weightKg).toBe(8);
  });
});
