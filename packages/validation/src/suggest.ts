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
/** Women most often start with glutes and legs: same muscles, a different order for full body. */
const FEMALE_FULL_BODY = ['glutes', 'quads', 'back', 'hamstrings', 'shoulders', 'core', 'chest'];
/**
 * Exercises and machines women use most in the gym (glutes, legs, back, light upper body): with a
 * female profile they are three times as likely to be picked, never forced.
 */
const FEMALE_FAVOURITES = new Set([
  'hip_thrust',
  'smith_hip_thrust',
  'glute_bridge',
  'single_leg_glute_bridge',
  'glute_kickback',
  'band_hip_extension',
  'monster_walk',
  'hip_abduction',
  'hip_adduction',
  'cable_pull_through',
  'romanian_deadlift',
  'dumbbell_stiff_leg_deadlift',
  'leg_press',
  'goblet_squat',
  'dumbbell_squat',
  'plie_squat',
  'walking_lunge',
  'reverse_lunge',
  'dumbbell_lunge',
  'step_up',
  'step_up_knee_raise',
  'seated_leg_curl',
  'standing_leg_curl',
  'ball_leg_curl',
  'reverse_hyperextension',
  'lat_pulldown',
  'underhand_pulldown',
  'seated_cable_row',
  'machine_row',
  'lateral_raise',
  'incline_push_up',
  'cable_crunch',
  'exercise_ball_crunch',
  'bodyweight_squat',
]);
/**
 * Circuit: every exercise once in a row with a short break, then a longer rest and the next round.
 * Only moves that are safe to do tired and quick to set up (no heavy barbell on a rack).
 */
const CIRCUIT_ROUNDS: Record<SuggestLevel, number> = { beginner: 2, intermediate: 3, advanced: 4 };
const CIRCUIT_REST_BETWEEN_ROUNDS_S: Record<SuggestLevel, number> = {
  beginner: 120,
  intermediate: 90,
  advanced: 60,
};
const CIRCUIT_SKIP_EQUIPMENT = new Set(['racks_benches']);
const CIRCUIT_SKIP = new Set([
  'back_squat',
  'front_squat',
  'deadlift',
  'sumo_deadlift',
  'rack_pull',
  'power_clean',
  'push_press',
  'good_morning',
  'barbell_row',
  't_bar_row',
  'barbell_shrug',
  'turkish_get_up',
  'hack_squat',
]);
/** Warm-up first in a circuit: a few easy minutes of cardio. */
const WARM_UPS = [
  'treadmill_walk',
  'treadmill_jog',
  'stationary_bike',
  'recumbent_bike',
  'elliptical',
  'rowing',
  'butt_kicks',
  'fast_skipping',
];
const SLOT_COUNT: Record<number, number> = { 30: 4, 45: 5, 60: 6 };
const DOSE: Record<SuggestLevel, { sets: number; reps: string; restS: number }> = {
  beginner: { sets: 3, reps: '10-12', restS: 60 },
  intermediate: { sets: 3, reps: '8-10', restS: 90 },
  advanced: { sets: 4, reps: '6-8', restS: 120 },
};
const TIMED_SECONDS: Record<SuggestLevel, number> = {
  beginner: 30,
  intermediate: 45,
  advanced: 60,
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
  /** Circuit training: rounds of all exercises with short breaks (plus a warm-up). */
  circuit?: boolean;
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
  /** Seconds per set for timed exercises (plank, cardio...); null otherwise. */
  durationS: number | null;
}
export interface Suggestion {
  focus: SuggestFocus;
  items: SuggestedItem[];
  /** Set for a circuit: how many rounds and the rest after each round. */
  circuit: { rounds: number; restBetweenRoundsS: number } | null;
  /** Easy cardio to start with (circuit only); not counted in the rounds. */
  warmUp: { exerciseId: string; name: string; minutes: number } | null;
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
  const circuit = Boolean(opts.circuit);
  if (circuit) allowed.add('cardio');
  const female = opts.load?.gender === 'female';
  const pool = library.filter(
    (e) =>
      e.isActive &&
      allowed.has(e.category) &&
      !(
        circuit &&
        (CIRCUIT_SKIP.has(e.key) ||
          (e.equipmentCategoryKey != null && CIRCUIT_SKIP_EQUIPMENT.has(e.equipmentCategoryKey)) ||
          WARM_UPS.includes(e.key))
      ),
  );
  const used = new Set<string>();
  const items: SuggestedItem[] = [];
  const count = SLOT_COUNT[opts.minutes] ?? 5;
  const dose = DOSE[opts.level];

  const slots = female && focus === 'full_body' ? FEMALE_FULL_BODY : SLOTS[focus];
  for (const muscle of slots) {
    if (items.length >= count) break;
    const primary = pool.filter(
      (e) => !used.has(e.id) && e.muscles.some((m) => m.key === muscle && m.primary),
    );
    const candidates = primary.length
      ? primary
      : pool.filter((e) => !used.has(e.id) && e.muscles.some((m) => m.key === muscle));
    if (!candidates.length) continue;
    // Favourites count three times in the draw for a female profile (still a varied pick).
    const draw = female
      ? candidates.flatMap((e) => (FEMALE_FAVOURITES.has(e.key) ? [e, e, e] : [e]))
      : candidates;
    const pick = draw[Math.floor(random() * draw.length)]!;
    used.add(pick.id);
    const timed = pick.tracking !== 'weight_reps' && pick.tracking !== 'reps';
    const load = opts.load ? suggestLoad(pick, opts.load) : null;
    items.push({
      exerciseId: pick.id,
      name: pick.name,
      muscle,
      sets: circuit ? CIRCUIT_ROUNDS[opts.level] : dose.sets,
      reps: timed ? TIMED_DOSE[opts.level] : circuit ? '12' : dose.reps,
      restS: circuit ? 15 : timed ? 60 : dose.restS,
      targetReps: timed ? null : (load?.reps ?? TARGET_REPS[opts.level]),
      weightKg: load?.weightKg ?? null,
      durationS: timed ? TIMED_SECONDS[opts.level] : null,
    });
  }
  let warmUp: Suggestion['warmUp'] = null;
  if (circuit) {
    const options = library.filter((e) => e.isActive && WARM_UPS.includes(e.key));
    const w = options.length ? options[Math.floor(random() * options.length)]! : null;
    if (w) warmUp = { exerciseId: w.id, name: w.name, minutes: 5 };
  }
  return {
    focus,
    items,
    circuit: circuit
      ? {
          rounds: CIRCUIT_ROUNDS[opts.level],
          restBetweenRoundsS: CIRCUIT_REST_BETWEEN_ROUNDS_S[opts.level],
        }
      : null,
    warmUp,
  };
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
  kettlebell_sumo_high_pull: 0.12,
  kettlebell_row: 0.15,
  kettlebell_press: 0.1,
  kettlebell_front_squat: 0.12,
  renegade_row: 0.08,
  dumbbell_squat: 0.12,
  dumbbell_stiff_leg_deadlift: 0.15,
  standing_dumbbell_press: 0.1,
  dumbbell_side_bend: 0.15,
  dumbbell_calf_raise: 0.15,
  dumbbell_clean: 0.1,
  dumbbell_floor_press: 0.12,
  zottman_curl: 0.07,
  lying_dumbbell_triceps_extension: 0.06,
  standing_leg_curl: 0.1,
  smith_hip_thrust: 0.6,
  underhand_pulldown: 0.45,
  reverse_grip_pushdown: 0.15,
  cable_chest_press: 0.12,
  machine_high_row: 0.4,
  machine_row: 0.4,
  machine_biceps_curl: 0.15,
  machine_triceps_extension: 0.2,
  ab_crunch_machine: 0.25,
};
/** Lower-body lifts: women are relatively stronger here than in the upper body. */
const LOWER_BODY =
  /squat|deadlift|leg_|lunge|hip_|glute|step_up|calf|good_morning|pull_through|hyperextension/;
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
 * otherwise from body weight, gender, age and experience (an exercise without its own share
 * uses one for its equipment). Bodyweight and timed exercises get reps only.
 */
/**
 * No exact share for this exercise: a cautious one from its equipment, so every lift starts with
 * a weight filled in (machines and cables have a stack, free weights are per dumbbell/kettlebell).
 */
const EQUIPMENT_SHARE: Record<string, number> = {
  strength_machines: 0.3,
  racks_benches: 0.35,
  free_weights: 0.1,
  crossfit: 0.12,
  functional: 0.08,
};
const FALLBACK_SHARE = 0.1;

export function suggestLoad(
  e: Pick<ExerciseDto, 'id' | 'key' | 'tracking'> &
    Partial<Pick<ExerciseDto, 'equipmentCategoryKey'>>,
  ctx: LoadContext,
): { weightKg: number | null; reps: number } {
  const reps = TARGET_REPS[ctx.level];
  if (e.tracking !== 'weight_reps') return { weightKg: null, reps };
  const best = ctx.bests?.[e.id];
  if (best?.e1rm && best.e1rm > 0) {
    return { weightKg: roundLoad((best.e1rm / (1 + reps / 30)) * 0.85), reps };
  }
  if (best?.weight) return { weightKg: roundLoad(best.weight), reps };
  const share =
    BW_SHARE[e.key] ??
    (e.equipmentCategoryKey ? EQUIPMENT_SHARE[e.equipmentCategoryKey] : undefined) ??
    FALLBACK_SHARE;
  const body =
    ctx.bodyWeightKg && ctx.bodyWeightKg > 30
      ? ctx.bodyWeightKg
      : ctx.gender === 'female'
        ? 65
        : 80;
  let kg = body * share * LEVEL_FACTOR[ctx.level];
  // Women start lighter: about 80% for legs and glutes, 60% for the upper body.
  if (ctx.gender === 'female') kg *= LOWER_BODY.test(e.key) ? 0.8 : 0.6;
  if (ctx.age && ctx.age >= 50) kg *= 0.85;
  if (ctx.age && ctx.age < 16) kg *= 0.7;
  return { weightKg: roundLoad(kg), reps };
}
