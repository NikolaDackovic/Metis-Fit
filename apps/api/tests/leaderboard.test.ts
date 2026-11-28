import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let a: TestUser;
let b: TestUser;
let c: TestUser;

/** `days` different days with an entry this month. */
async function visits(m: TestUser, days: number) {
  for (let i = 0; i < days; i++)
    await h.db
      .insertInto('attendance_attempts')
      .values({
        member_id: m.memberId,
        source: 'manual',
        result: 'granted',
        reason_code: 'OK',
        occurred_at: sql`date_trunc('month', now()) + make_interval(days => ${i}, hours => 12)`,
      })
      .execute();
}
const board = (m: TestUser) => h.http.get('/v1/me/leaderboard').set(m.auth);
const show = (m: TestUser, visible: boolean) =>
  h.http.put('/v1/me/leaderboard').set(m.auth).send({ visible });

beforeAll(async () => {
  h = await createHarness();
  [a, b, c] = [
    await h.user({ member: true }),
    await h.user({ member: true }),
    await h.user({ member: true }),
  ];
  await visits(a, 3);
  await visits(b, 5);
  await visits(c, 4);
});
afterAll(async () => h?.close());

describe('monthly visit ranking', () => {
  it('lists nobody until members turn it on, but shows my own count', async () => {
    const res = await board(a);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ visible: false, me: { days: 3, rank: 1 }, top: [] });
  });

  it('shows opted-in members with a short name, and ranks me among them', async () => {
    expect((await show(b, true)).status).toBe(200);
    expect((await show(a, true)).status).toBe(200);
    const res = await board(a);
    const top = res.body.data.top as Array<{
      rank: number;
      name: string;
      days: number;
      isMe: boolean;
    }>;
    expect(top.map((r) => [r.rank, r.days, r.isMe])).toEqual([
      [1, 5, false],
      [2, 3, true],
    ]);
    expect(top[0]!.name).toMatch(/^Test M\.$/);
    expect(res.body.data.me).toEqual({ days: 3, rank: 2 });
  });

  it('a hidden member sees their place but is not shown to others', async () => {
    const mine = (await board(c)).body.data;
    expect(mine).toMatchObject({ visible: false, me: { days: 4, rank: 2 } });
    expect(mine.top.some((r: { days: number }) => r.days === 4)).toBe(false);
    await show(a, false);
    const others = (await board(b)).body.data.top;
    expect(others).toHaveLength(1);
  });

  it('rejects a bad body', async () => {
    expect((await h.http.put('/v1/me/leaderboard').set(a.auth).send({ visible: 'x' })).status).toBe(
      400,
    );
  });
});
