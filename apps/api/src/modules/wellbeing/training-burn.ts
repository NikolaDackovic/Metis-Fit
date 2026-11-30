import { sql, type RawBuilder } from 'kysely';
import {
  APPOINTMENT_MET,
  classMet,
  trainingKcal,
  WORKOUT_MET,
  type BodyFacts,
  type BurnItemDto,
  type DayBurnDto,
  type TrainingCheckBody,
  type TrainingCheckDto,
} from '@grit/validation';
import type { Tx } from '../../database/tx';
import { AppError, notFound } from '../../shared/errors';

/**
 * Calories burned in trainings, per day, for "My day": workouts logged in the app (alone, from a
 * plan or a suggestion), group classes and sessions with a trainer that happened, and activities
 * outside the gym. A class or session counts when the trainer marked it attended or the member
 * answered "I was there"; a "no show" mark or "I was not there" answer never counts.
 * A workout logged in the app during a class that already counts is not counted twice.
 */
const TZ = 'Europe/Belgrade';
const minutesBetween = (a: Date | string, b: Date | string) =>
  Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000));

export async function bodyFacts(tx: Tx, userId: string): Promise<BodyFacts> {
  const r = await sql<{
    gender: string | null;
    birth_date: string | null;
    weight: string | null;
    height: string | null;
  }>`
    select p.gender, p.birth_date::text as birth_date,
      (select weight_kg from public.body_measurements where user_id = p.id and weight_kg is not null
       order by measured_on desc, created_at desc limit 1) as weight,
      (select height_cm from public.body_measurements where user_id = p.id and height_cm is not null
       order by measured_on desc, created_at desc limit 1) as height
    from public.profiles p where p.id = ${userId}`
    .execute(tx)
    .then((x) => x.rows[0]);
  if (!r) return {};
  let age: number | null = null;
  if (r.birth_date) {
    const b = new Date(r.birth_date);
    const n = new Date();
    age =
      n.getFullYear() -
      b.getFullYear() -
      (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  }
  return {
    gender: (r.gender as BodyFacts['gender']) ?? null,
    weightKg: r.weight != null ? Number(r.weight) : null,
    heightCm: r.height != null ? Number(r.height) : null,
    age,
  };
}

type Booked = {
  kind: 'class' | 'appointment';
  id: string;
  title: string;
  starts_at: Date;
  ends_at: Date;
  status: string;
  attended: boolean | null;
  met: number;
};

/** My booked classes and trainer sessions in a time window (bookings of every gym I am in here). */
async function booked(tx: Tx, userId: string, where: RawBuilder<unknown>): Promise<Booked[]> {
  const rows = await sql<Omit<Booked, 'met'> & { type_key: string | null }>`
    select * from (
      select 'class' as kind, b.id, coalesce(tl.name, ts.name, ct.key) as title, c.starts_at, c.ends_at,
             b.status, tc.attended, ct.key as type_key
      from public.bookings b
      join public.members m on m.id = b.member_id and m.user_id = ${userId}
      join public.classes c on c.id = b.class_id and c.status = 'scheduled'
      join public.class_types ct on ct.id = c.class_type_id
      join public.profiles p on p.id = m.user_id
      left join public.class_type_translations tl on tl.class_type_id = ct.id and tl.locale = p.locale
      left join public.class_type_translations ts on ts.class_type_id = ct.id and ts.locale = 'sr'
      left join public.training_checks tc on tc.user_id = m.user_id and tc.kind = 'class' and tc.ref_id = b.id
      where b.status in ('confirmed', 'attended', 'no_show')
      union all
      select 'appointment', a.id, coalesce(a.title, t.first_name || ' ' || t.last_name), a.starts_at, a.ends_at,
             a.status, tc.attended, null
      from public.trainer_appointments a
      join public.members m on m.id = a.member_id and m.user_id = ${userId}
      join public.trainers t on t.id = a.trainer_id
      left join public.training_checks tc on tc.user_id = m.user_id and tc.kind = 'appointment' and tc.ref_id = a.id
      where a.status in ('scheduled', 'done', 'no_show') and a.kind in ('pt', 'assessment')
    ) x where ${where}
    order by starts_at`
    .execute(tx)
    .then((r) => r.rows);
  return rows.map((r) => ({
    ...r,
    met: r.kind === 'class' ? classMet(r.type_key) : APPOINTMENT_MET,
  }));
}

/** Happened: the trainer's mark first, otherwise the member's own answer. */
const happened = (b: Booked) =>
  b.status === 'attended' || b.status === 'done'
    ? true
    : b.status === 'no_show'
      ? false
      : b.attended === true;

export async function burnedOn(tx: Tx, userId: string, date: string): Promise<DayBurnDto> {
  const body = await bodyFacts(tx, userId);
  const items: BurnItemDto[] = [];
  const day = sql`(starts_at at time zone ${TZ})::date = ${date}::date`;
  const done = (await booked(tx, userId, day)).filter(happened);
  for (const b of done) {
    const minutes = minutesBetween(b.starts_at, b.ends_at);
    items.push({ kind: b.kind, title: b.title, minutes, kcal: trainingKcal(b.met, minutes, body) });
  }
  const sessions = await tx
    .selectFrom('workout_sessions')
    .select(['started_at', 'ended_at'])
    .where('user_id', '=', userId)
    .where('deleted_at', 'is', null)
    .where('ended_at', 'is not', null)
    .where(sql<boolean>`(started_at at time zone ${TZ})::date = ${date}::date`)
    .execute();
  for (const s of sessions) {
    const start = new Date(s.started_at as unknown as string);
    const end = new Date(s.ended_at as unknown as string);
    // Logged during a class or session that already counts: once is enough.
    const overlaps = done.some((b) => start < new Date(b.ends_at) && end > new Date(b.starts_at));
    if (overlaps) continue;
    const minutes = Math.min(240, minutesBetween(start, end));
    if (minutes < 5) continue;
    items.push({
      kind: 'workout',
      title: 'workout',
      minutes,
      kcal: trainingKcal(WORKOUT_MET, minutes, body),
    });
  }
  const acts = await tx
    .selectFrom('activities')
    .select(['kind', 'duration_min', 'kcal'])
    .where('user_id', '=', userId)
    .where('done_on', '=', date as never)
    .execute();
  for (const a of acts)
    items.push({ kind: 'activity', title: a.kind, minutes: a.duration_min, kcal: a.kcal ?? 0 });
  return { kcal: items.reduce((n, i) => n + i.kcal, 0), items };
}

/**
 * Booked trainings that have started (up to a day after the end) and are not answered or marked
 * yet: the app asks "were you there?".
 */
export async function pendingChecks(tx: Tx, userId: string): Promise<TrainingCheckDto[]> {
  const body = await bodyFacts(tx, userId);
  const rows = await booked(
    tx,
    userId,
    sql`starts_at <= now() and ends_at > now() - interval '24 hours'
        and status in ('confirmed', 'scheduled') and attended is null`,
  );
  return rows.map((b) => ({
    kind: b.kind,
    id: b.id,
    title: b.title,
    startsAt: new Date(b.starts_at).toISOString(),
    endsAt: new Date(b.ends_at).toISOString(),
    kcal: trainingKcal(b.met, minutesBetween(b.starts_at, b.ends_at), body),
  }));
}

export async function answerCheck(tx: Tx, userId: string, b: TrainingCheckBody) {
  const found = await booked(tx, userId, sql`kind = ${b.kind} and id = ${b.id}::uuid`);
  const t = found[0];
  if (!t) throw notFound(b.kind === 'class' ? 'booking' : 'appointment');
  if (new Date(t.starts_at).getTime() > Date.now())
    throw new AppError('BUSINESS_RULE', 'errors.training_check.not_started');
  await tx
    .insertInto('training_checks')
    .values({ user_id: userId, kind: b.kind, ref_id: b.id, attended: b.attended })
    .onConflict((oc) =>
      oc
        .columns(['user_id', 'kind', 'ref_id'])
        .doUpdateSet({ attended: b.attended, answered_at: new Date() }),
    )
    .execute();
  return pendingChecks(tx, userId);
}
