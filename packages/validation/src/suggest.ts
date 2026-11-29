import type { ExerciseDto } from './workouts';

/**
 * Rule-based workout suggestion ("what should I do today?"). No AI and no network: it picks
 * exercises from the club catalog by muscle group, skips muscles trained in the last two days
 * when the focus is automatic, and is deterministic for a given seed (e.g. today's date) so the
 * suggestion does not jump around between renders. Used by the member app (solo gym members)
 * and by trainers in the admin as a starting point for a plan day.
 */

export const SUGGEST_FOCUSES = [
  'full_body',
  'upper',
  'lower',
  'push',
  'pull',
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
  'conditioning',
] as const;
export type SuggestFocus = (typeof SUGGEST_FOCUSES)[number];
export const SUGGEST_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type SuggestLevel = (typeof SUGGEST_LEVELS)[number];
export const SUGGEST_MINUTES = [30, 45, 60] as const;

const SLOTS: Record<SuggestFocus, string[]> = {
  full_body: ['quads', 'chest', 'back', 'hamstrings', 'shoulders', 'core', 'glutes'],
  upper: ['chest', 'back', 'shoulders', 'back', 'biceps', 'triceps', 'chest'],
  lower: ['quads', 'hamstrings', 'glutes', 'quads', 'calves', 'core', 'hamstrings'],
  push: ['chest', 'shoulders', 'triceps', 'chest', 'shoulders', 'core', 'triceps'],
  pull: ['back', 'back', 'biceps', 'hamstrings', 'forearms', 'core', 'back'],
  chest: ['chest', 'chest', 'triceps', 'chest', 'shoulders', 'triceps', 'core'],
  back: ['back', 'back', 'biceps', 'back', 'hamstrings', 'biceps', 'core'],
  legs: ['quads', 'hamstrings', 'glutes', 'quads', 'calves', 'hamstrings', 'glutes'],
  shoulders: ['shoulders', 'shoulders', 'triceps', 'back', 'shoulders', 'core', 'triceps'],
  arms: ['biceps', 'triceps', 'biceps', 'triceps', 'forearms', 'chest', 'back'],
  core: ['core', 'core', 'full_body', 'core', 'glutes', 'cardio', 'core'],
  conditioning: ['full_body', 'cardio', 'core', 'full_body', 'cardio', 'core', 'full_body'],
};
const SLOT_COUNT: Record<number, number> = { 30: 4, 45: 5, 60: 6 };
const DOSE: Record<SuggestLevel, { sets: number; reps: string; restS: number }> = {
  beginner: { sets: 3, reps: '10-12', restS: 60 },
  intermediate: { sets: 3, reps: '8-10', restS: 90 },
  advanced: { sets: 4, reps: '6-8', restS: 120 },
};
const TIMED_DOSE: Record<SuggestLevel, string> = {
  beginner: '30 s',
  intermediate: '45 s',
  advanced: '60 s',
};

export interface SuggestOptions {
  focus: SuggestFocus | 'auto';
  level: SuggestLevel;
  minutes: number;
  /** Muscle group key -> days since it was last trained (missing = not recently). */
  recentDays?: Record<string, number>;
  /** Any string; the same seed gives the same suggestion. */
  seed: string;
  /** For a starting weight per exercise (see suggestLoad). */
  load?: LoadContext;
}
export interface SuggestedItem {
  exerciseId: string;
  name: string;
  muscle: string;
  sets: number;
  reps: string;
  restS: number;
  /** Reps to aim for in each set (the low end of the range). */
  targetReps: number | null;
  /** Suggested working weight; null for bodyweight or timed exercises. */
  weightKg: number | null;
}
export interface Suggestion {
  focus: SuggestFocus;
  items: SuggestedItem[];
}

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Focus whose muscles have rested the longest (ties go to full body). */
export function autoFocus(recentDays: Record<string, number> = {}): SuggestFocus {
  const rest = (m: string) => recentDays[m] ?? 99;
  let best: SuggestFocus = 'full_body';
  let bestScore = -1;
  for (const f of ['full_body', 'upper', 'lower', 'push', 'pull'] as const) {
    const muscles = [...new Set(SLOTS[f].slice(0, 4))];
    const score = Math.min(...muscles.map(rest));
    if (score > bestScore) [best, bestScore] = [f, score];
  }
  return best;
}

/** Days since each muscle group was last trained, from finished workouts. */
export function recentMuscleDays(
  workouts: Array<{ startedAt: string; exerciseIds: string[] }>,
  library: ExerciseDto[],
  now = new Date(),
): Record<string, number> {
  const byId = new Map(library.map((e) => [e.id, e]));
  const out: Record<string, number> = {};
  for (const w of workouts) {
    const days = Math.max(
      0,
      Math.floor((now.getTime() - new Date(w.startedAt).getTime()) / 86_400_000),
    );
    for (const id of w.exerciseIds) {
      for (const m of byId.get(id)?.muscles ?? []) {
        if (!m.primary) continue;
        out[m.key] = Math.min(out[m.key] ?? 99, days);
      }
    }
  }
  return out;
}

export function suggestWorkout(library: ExerciseDto[], opts: SuggestOptions): Suggestion {
  const focus = opts.focus === 'auto' ? autoFocus(opts.recentDays) : opts.focus;
  const random = rng(`${opts.seed}|${focus}|${opts.level}|${opts.minutes}`);
  const allowed = new Set(
    focus === 'conditioning'
      ? ['crossfit', 'cardio', 'strength', 'boxing']
      : focus === 'core'
        ? ['strength', 'crossfit', 'mobility', 'cardio']
        : ['strength', 'crossfit', 'mobility'],
  );
  const pool = library.filter((e) => e.isActive && allowed.has(e.category));
  const used = new Set<string>();
  const items: SuggestedItem[] = [];
  const count = SLOT_COUNT[opts.minutes] ?? 5;
  const dose = DOSE[opts.level];

  for (const muscle of SLOTS[focus]) {
    if (items.length >= count) break;
    const primary = pool.filter(
      (e) => !used.has(e.id) && e.muscles.some((m) => m.key === muscle && m.primary),
    );
    const candidates = primary.length
      ? primary
      : pool.filter((e) => !used.has(e.id) && e.muscles.some((m) => m.key === muscle));
    if (!candidates.length) continue;
    const pick = candidates[Math.floor(random() * candidates.length)]!;
    used.add(pick.id);
    const timed = pick.tracking !== 'weight_reps' && pick.tracking !== 'reps';
    const load = opts.load ? suggestLoad(pick, opts.load) : null;
    items.push({
      exerciseId: pick.id,
      name: pick.name,
      muscle,
      sets: dose.sets,
      reps: timed ? TIMED_DOSE[opts.level] : dose.reps,
      restS: timed ? 60 : dose.restS,
      targetReps: timed ? null : (load?.reps ?? TARGET_REPS[opts.level]),
      weightKg: load?.weightKg ?? null,
    });
  }
  return { focus, items };
}

// ── Starting weights ─────────────────────────────────────────────────────────────────────────
/**
 * Working weight for about 10 reps as a share of body weight, for a man new to the lift. Cautious
 * on purpose: the first workout should feel easy, and the app raises it from what was logged.
 * For dumbbell exercises it is the weight of one dumbbell.
 */
const BW_SHARE: Record<string, number> = {
  back_squat: 0.5,
  front_squat: 0.4,
  deadlift: 0.6,
  romanian_deadlift: 0.45,
  bench_press: 0.45,
  incline_dumbbell_press: 0.12,
  overhead_press: 0.3,
  barbell_row: 0.4,
  lat_pulldown: 0.45,
  seated_cable_row: 0.45,
  leg_press: 1.0,
  leg_curl: 0.25,
  leg_extension: 0.3,
  hip_thrust: 0.6,
  calf_raise: 0.5,
  biceps_curl: 0.2,
  triceps_pushdown: 0.2,
  kettlebell_swing: 0.16,
  thruster: 0.2,
  power_clean: 0.35,
  walking_lunge: 0.1,
  dumbbell_bench_press: 0.12,
  incline_bench_press: 0.4,
  cable_crossover: 0.08,
  dumbbell_fly: 0.07,
  pec_deck: 0.25,
  close_grip_bench_press: 0.35,
  chest_press_machine: 0.35,
  seated_dumbbell_press: 0.1,
  arnold_press: 0.08,
  lateral_raise: 0.05,
  front_raise: 0.05,
  reverse_fly: 0.04,
  face_pull: 0.15,
  upright_row: 0.25,
  barbell_shrug: 0.5,
  dumbbell_shrug: 0.15,
  one_arm_dumbbell_row: 0.15,
  t_bar_row: 0.35,
  close_grip_pulldown: 0.4,
  hammer_curl: 0.08,
  preacher_curl: 0.15,
  incline_dumbbell_curl: 0.06,
  overhead_triceps_extension: 0.12,
  skullcrusher: 0.18,
  goblet_squat: 0.15,
  dumbbell_lunge: 0.08,
  split_squat: 0.08,
  glute_bridge: 0.6,
  sumo_deadlift: 0.6,
  hack_squat: 0.6,
  smith_squat: 0.45,
  seated_calf_raise: 0.4,
  seated_leg_curl: 0.25,
  hip_abduction: 0.4,
  hip_adduction: 0.4,
  step_up: 0.08,
  cable_crunch: 0.25,
};
const LEVEL_FACTOR: Record<SuggestLevel, number> = {
  beginner: 1,
  intermediate: 1.4,
  advanced: 1.8,
};
const TARGET_REPS: Record<SuggestLevel, number> = { beginner: 10, intermediate: 8, advanced: 6 };

export interface LoadContext {
  level: SuggestLevel;
  gender?: 'male' | 'female' | 'other' | null;
  bodyWeightKg?: number | null;
  age?: number | null;
  /** Best logged results per exercise id (estimated 1RM and heaviest weight). */
  bests?: Record<string, { e1rm?: number | null; weight?: number | null }>;
}

/** Down to 2.5 kg steps (1 kg under 10 kg, e.g. dumbbells): never heavier than the estimate. */
export function roundLoad(kg: number): number {
  if (kg < 10) return Math.max(1, Math.floor(kg));
  return Math.max(2.5, Math.floor(kg / 2.5) * 2.5);
}

/**
 * Suggested weight and reps for one exercise. With logged history it works from the estimated
 * one-rep max (Epley, at about 85% of what the formula allows, so the last reps are not a grind);
 * otherwise from body weight, gender, age and experience. Bodyweight and timed exercises get
 * reps only.
 */
export function suggestLoad(
  e: Pick<ExerciseDto, 'id' | 'key' | 'tracking'>,
  ctx: LoadContext,
): { weightKg: number | null; reps: number } {
  const reps = TARGET_REPS[ctx.level];
  if (e.tracking !== 'weight_reps') return { weightKg: null, reps };
  const best = ctx.bests?.[e.id];
  if (best?.e1rm && best.e1rm > 0) {
    return { weightKg: roundLoad((best.e1rm / (1 + reps / 30)) * 0.85), reps };
  }
  const share = BW_SHARE[e.key];
  if (!share) return { weightKg: best?.weight ? roundLoad(best.weight) : null, reps };
  const body =
    ctx.bodyWeightKg && ctx.bodyWeightKg > 30
      ? ctx.bodyWeightKg
      : ctx.gender === 'female'
        ? 65
        : 80;
  let kg = body * share * LEVEL_FACTOR[ctx.level];
  if (ctx.gender === 'female') kg *= 0.7;
  if (ctx.age && ctx.age >= 50) kg *= 0.85;
  if (ctx.age && ctx.age < 16) kg *= 0.7;
  return { weightKg: roundLoad(kg), reps };
}
