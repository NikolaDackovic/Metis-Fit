import { describe, expect, it } from 'vitest';
import { buildMealPlan } from '../src/modules/nutrition/meal-library';

const plan = (restrictions: Parameters<typeof buildMealPlan>[0]['restrictions'], kcal = 2200) =>
  buildMealPlan({ kcal, restrictions, locale: 'sr', seed: 'member:2026-11-29' });
const text = (p: ReturnType<typeof plan>) =>
  p.meals.flatMap((m) => m.options.flatMap((o) => [o.title, ...o.ingredients])).join(' | ');

describe('meal library plans', () => {
  it('four meals with three options each', () => {
    const p = plan([]);
    expect(p.meals.map((m) => m.key)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
    for (const m of p.meals) expect(m.options).toHaveLength(3);
  });

  it('no fish in any meal when the member does not eat fish', () => {
    for (let d = 1; d <= 20; d += 1) {
      const p = buildMealPlan({
        kcal: 2000,
        restrictions: ['no_fish'],
        locale: 'sr',
        seed: `x:${d}`,
      });
      expect(text(p)).not.toMatch(/losos|tunjevin|riba/i);
    }
  });

  it('vegan days have no meat, fish, dairy or eggs', () => {
    const t = text(plan(['vegan']));
    expect(t).not.toMatch(
      /piletin|ćuretin|junetin|svinj|losos|tunjevin|riba|(?<!biljno )mleko ·|jogurt|sir ·|jaja|kefir|protein \(surutka\)/i,
    );
  });

  it('portions follow the calorie goal', () => {
    const day = (p: ReturnType<typeof plan>) =>
      p.meals.reduce((s, m) => s + m.options.reduce((a, o) => a + o.kcal, 0) / m.options.length, 0);
    const small = day(plan([], 1600));
    const big = day(plan([], 3000));
    expect(big).toBeGreaterThan(small * 1.4);
    expect(Math.abs(day(plan([], 2200)) - 2200)).toBeLessThan(500);
  });

  it('is written in the member language', () => {
    const de = buildMealPlan({ kcal: 2000, restrictions: [], locale: 'de', seed: 's' });
    expect(de.meals[0]!.name).toBe('Frühstück');
  });
});
