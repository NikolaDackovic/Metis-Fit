import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;

/** One workout `weeksAgo` weeks back. */
const workout = (u: TestUser, weeksAgo: number) =>
  h.db
    .insertInto('workout_sessions')
    .values({
      id: randomUUID(),
      user_id: u.userId,
      started_at: sql<Date>`now() - make_interval(weeks => ${weeksAgo})`,
    } as never)
    .execute();
const badges = async (u: TestUser) =>
  Object.fromEntries(
    (
      (await h.http.get('/v1/me/badges').set(u.auth)).body.data as Array<{
        kind: string;
        value: number;
      }>
    ).map((b) => [b.kind, b.value]),
  );

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => h?.close());

describe('badges', () => {
  it('counts workouts and the best run of weeks in a row', async () => {
    const u = await h.user({ member: true });
    // Weeks 0,1,2 in a row, a gap, then 5,6: best run is 3. Two workouts in week 0.
    for (const w of [0, 0, 1, 2, 5, 6]) await workout(u, w);
    await h.db
      .insertInto('attendance_attempts')
      .values({ member_id: u.memberId, source: 'manual', result: 'granted', reason_code: 'OK' })
      .execute();
    expect(await badges(u)).toEqual({ workouts: 6, streak: 3, visits: 1, classes: 0 });
  });

  it('an account without a gym gets only the personal badges', async () => {
    const u = await h.user();
    expect(await badges(u)).toEqual({ workouts: 0, streak: 0 });
  });
});
