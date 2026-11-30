import { describe, expect, it } from 'vitest';
import { classMet, restingKcalPerDay, trainingKcal } from '../src';

describe('calories burned in a training', () => {
  it('uses weight, height, age and sex (Mifflin-St Jeor resting burn)', () => {
    expect(restingKcalPerDay({ weightKg: 80, heightCm: 180, age: 30, gender: 'male' })).toBe(1780);
    expect(restingKcalPerDay({ weightKg: 60, heightCm: 165, age: 30, gender: 'female' })).toBe(
      1320.25,
    );
  });
  it('a kickboxing hour burns more than yoga, and more for a bigger person', () => {
    const man = { weightKg: 80, heightCm: 180, age: 30, gender: 'male' as const };
    const woman = { weightKg: 60, heightCm: 165, age: 30, gender: 'female' as const };
    expect(trainingKcal(classMet('kickboxing'), 60, man)).toBe(668);
    expect(trainingKcal(classMet('yoga'), 60, man)).toBe(185);
    expect(trainingKcal(classMet('kickboxing'), 60, woman)).toBeLessThan(500);
    expect(classMet('unknown_type')).toBe(6);
  });
  it('falls back to an average adult and never goes negative', () => {
    expect(trainingKcal(5, 45, {})).toBeGreaterThan(200);
    expect(trainingKcal(5, 0, {})).toBe(0);
  });
});
