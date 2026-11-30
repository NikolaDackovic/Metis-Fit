import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APPOINTMENT_MET, classMet, trainingKcal, WORKOUT_MET } from '@grit/validation';
import { runNotificationJobs } from '../src/modules/notifications/jobs';
import { createHarness, type Harness, type TestUser } from './harness';

/** Calories burned in trainings (My day) and "did the training happen?" for booked ones. */
let h: Harness;
let trainerId: string;
let classTypeId: string;
let today: string;
const body = { weightKg: 80, heightCm: 180, age: 30, gender: 'male' as const };

/** A class that started `startedMinAgo` minutes ago and lasts an hour, with the member booked. */
async function bookedClass(m: TestUser, startedMinAgo: number, status = 'confirmed') {
  const c = await sql<{ id: string }>`
    insert into classes (class_type_id, trainer_id, starts_at, ends_at, capacity)
    values (${classTypeId}, ${trainerId}, now() - make_interval(mins => ${startedMinAgo}),
            now() - make_interval(mins => ${startedMinAgo - 60}), 10)
    returning id`
    .execute(h.db)
    .then((r) => r.rows[0]!.id);
  return sql<{ id: string }>`
    insert into bookings (class_id, member_id, status) values (${c}, ${m.memberId}, ${status})
    returning id`
    .execute(h.db)
    .then((r) => r.rows[0]!.id);
}
async function member() {
  const m = await h.user({ member: true });
  await h.http.patch('/v1/me').set(m.auth).send({ gender: 'male', birthDate: birth30() });
  await h.http
    .post('/v1/me/measurements')
    .set(m.auth)
    .send({ id: randomUUID(), measuredOn: today, weightKg: 80, heightCm: 180 });
  return m;
}
/** Born 30 years and a few days ago, so the age is 30 whatever the date. */
function birth30() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 30);
  d.setDate(d.getDate() - 10);
  return d.toISOString().slice(0, 10);
}
const burned = async (m: TestUser) =>
  (await h.http.get('/v1/me/food-log').query({ date: today }).set(m.auth)).body.data.burned;
const checks = async (m: TestUser) =>
  (await h.http.get('/v1/me/training-checks').set(m.auth)).body.data as Array<{
    id: string;
    kcal: number;
  }>;
const answer = (m: TestUser, id: string, attended: boolean, kind = 'class') =>
  h.http.post('/v1/me/training-checks').set(m.auth).send({ kind, id, attended });

beforeAll(async () => {
  h = await createHarness();
  trainerId = (
    await h.db
      .insertInto('trainers')
      .values({ first_name: 'Iva', last_name: 'Trener', is_public: true })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  classTypeId = await sql<{ id: string }>`
    insert into class_types (key, zone_id) values ('kickboxing', (select id from zones limit 1))
    on conflict do nothing returning id`
    .execute(h.db)
    .then(async (r) =>
      r.rows[0]
        ? r.rows[0].id
        : (
            await sql<{ id: string }>`select id from class_types where key = 'kickboxing'`.execute(
              h.db,
            )
          ).rows[0]!.id,
    );
  await sql`insert into class_type_translations (class_type_id, locale, name)
            values (${classTypeId}, 'sr', 'Kikboks') on conflict do nothing`.execute(h.db);
  // Classes start a bit earlier "now"; the test date is the Belgrade day of that moment.
  today = await sql<{
    d: string;
  }>`select ((now() - interval '45 minutes') at time zone 'Europe/Belgrade')::date::text as d`
    .execute(h.db)
    .then((r) => r.rows[0]!.d);
});
afterAll(async () => h?.close());

describe('calories burned in trainings', () => {
  const classKcal = () => trainingKcal(classMet('kickboxing'), 60, body);

  it('a booked class asks "did it happen?"; a yes counts its calories in My day', async () => {
    const m = await member();
    const booking = await bookedClass(m, 45);
    expect((await burned(m)).kcal).toBe(0);
    const pending = await checks(m);
    expect(pending).toEqual([expect.objectContaining({ id: booking, kcal: classKcal() })]);
    const r = await answer(m, booking, true);
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([]);
    const b = await burned(m);
    expect(b.kcal).toBe(classKcal());
    expect(b.items).toEqual([{ kind: 'class', title: 'Kikboks', minutes: 60, kcal: classKcal() }]);
  });

  it('"I was not there" and a no-show mark never count; the trainer mark needs no answer', async () => {
    const m = await member();
    const skipped = await bookedClass(m, 45);
    await answer(m, skipped, false);
    await bookedClass(m, 50, 'no_show');
    expect((await burned(m)).kcal).toBe(0);
    expect(await checks(m)).toEqual([]);
    await bookedClass(m, 55, 'attended');
    expect((await burned(m)).kcal).toBe(classKcal());
  });

  it('cannot answer before the start or for someone else', async () => {
    const m = await member();
    const other = await member();
    const later = await bookedClass(m, -60);
    expect((await answer(m, later, true)).body.message).toBe('errors.training_check.not_started');
    const theirs = await bookedClass(other, 45);
    expect((await answer(m, theirs, true)).status).toBe(404);
  });

  it('a workout logged in the app counts, but not twice during a class that counts', async () => {
    const m = await member();
    await bookedClass(m, 45, 'attended');
    const insert = (startMinAgo: number, minutes: number) =>
      sql`
      insert into workout_sessions (id, user_id, started_at, ended_at)
      values (${randomUUID()}, ${m.userId}, now() - make_interval(mins => ${startMinAgo}),
              now() - make_interval(mins => ${startMinAgo - minutes}))`.execute(h.db);
    await insert(40, 30); // during the class
    await insert(44, 40); // also during the class
    const b = await burned(m);
    expect(b.items.map((i: { kind: string }) => i.kind)).toEqual(['class']);
    expect(APPOINTMENT_MET).toBeGreaterThan(WORKOUT_MET);
  });

  it('when a booked class starts the member gets one "did it happen?" notification', async () => {
    const m = await member();
    await bookedClass(m, 10);
    await runNotificationJobs(h.db, null, new Date('2030-01-08T02:00:00Z'));
    await runNotificationJobs(h.db, null, new Date('2030-01-08T02:00:00Z'));
    const inbox = await h.http.get('/v1/me/notifications').set(m.auth);
    const asks = inbox.body.data.items.filter((n: { kind: string }) => n.kind === 'training_check');
    expect(asks).toHaveLength(1);
    expect(asks[0].params).toMatchObject({ class: 'Kikboks' });
  });
});
