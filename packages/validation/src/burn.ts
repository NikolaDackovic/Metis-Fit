import { z } from 'zod';
import { uuid } from './common';

/**
 * Calories burned in a training, estimated without a watch: intensity of the kind of training
 * (MET) times the person's resting burn per hour (Mifflin-St Jeor, from weight, height, age and
 * sex) times the duration. Using the resting burn instead of body weight alone makes the estimate
 * personal (a small older woman burns less in the same class than a tall young man). Missing
 * details fall back to an average adult. Later a watch with heart rate can replace this.
 */

/** Intensity (MET) per kind of group class, by class type key; unknown types use DEFAULT. */
export const CLASS_MET: Record<string, number> = {
  boxing: 9,
  kickboxing: 9,
  crossfit: 8,
  hiit: 8,
  functional: 6.5,
  olympic: 6,
  strength: 5,
  spinning: 8.5,
  zumba: 6.5,
  pilates: 3,
  yoga: 2.5,
  stretching: 2.3,
  mobility: 2.5,
};
/** A strength workout logged in the app (sets with rests). */
export const WORKOUT_MET = 5;
/** A session with a trainer (mostly strength, more effort than training alone). */
export const APPOINTMENT_MET = 5.5;
const DEFAULT_MET = 6;

export interface BodyFacts {
  weightKg?: number | null;
  heightCm?: number | null;
  age?: number | null;
  gender?: 'male' | 'female' | 'other' | null;
}

/** Resting calories per day (Mifflin-St Jeor); average adult values where a detail is missing. */
export function restingKcalPerDay(b: BodyFacts): number {
  const female = b.gender === 'female';
  const w = b.weightKg && b.weightKg > 25 ? b.weightKg : female ? 65 : 80;
  const h = b.heightCm && b.heightCm > 100 ? b.heightCm : female ? 165 : 178;
  const a = b.age && b.age >= 10 ? b.age : 30;
  const s = b.gender === 'male' ? 5 : female ? -161 : -78;
  return 10 * w + 6.25 * h - 5 * a + s;
}

/** Calories burned: MET × resting burn per hour × hours, rounded. */
export function trainingKcal(met: number, minutes: number, body: BodyFacts): number {
  if (!(minutes > 0) || !(met > 0)) return 0;
  return Math.round(met * (restingKcalPerDay(body) / 24) * (minutes / 60));
}

export const classMet = (classTypeKey: string | null | undefined) =>
  (classTypeKey && CLASS_MET[classTypeKey]) || DEFAULT_MET;

// ── DTOs ─────────────────────────────────────────────────────────────────────────────────────
export const BURN_KINDS = ['workout', 'class', 'appointment', 'activity'] as const;
export const burnItemDto = z.object({
  kind: z.enum(BURN_KINDS),
  /** Class name, trainer's name, activity kind (the app translates activity kinds). */
  title: z.string(),
  minutes: z.number(),
  kcal: z.number(),
});
export type BurnItemDto = z.infer<typeof burnItemDto>;
export const dayBurnDto = z.object({ kcal: z.number(), items: z.array(burnItemDto) });
export type DayBurnDto = z.infer<typeof dayBurnDto>;

/** A booked class or a session with a trainer that has started: "were you there?" */
export const trainingCheckDto = z.object({
  kind: z.enum(['class', 'appointment']),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  /** Estimated calories if attended (for the answer button). */
  kcal: z.number(),
});
export type TrainingCheckDto = z.infer<typeof trainingCheckDto>;
export const trainingCheckBody = z
  .object({ kind: z.enum(['class', 'appointment']), id: uuid, attended: z.boolean() })
  .strict();
export type TrainingCheckBody = z.infer<typeof trainingCheckBody>;
