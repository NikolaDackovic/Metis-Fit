import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let m: TestUser;

const enter = (u: TestUser) =>
  h.db
    .insertInto('attendance_attempts')
    .values({ member_id: u.memberId, source: 'manual', result: 'granted', reason_code: 'OK' })
    .execute();
const rooms = async (u: TestUser) =>
  ((await h.http.get('/v1/me/lockers').set(u.auth)).body.data as Array<{ key: string }>).map(
    (r) => r.key,
  );

beforeAll(async () => {
  h = await createHarness();
  m = await h.user({ member: true });
});
afterAll(async () => h?.close());

describe('profile details', () => {
  it('saves gender, date of birth and training experience', async () => {
    const res = await h.http
      .patch('/v1/me')
      .set(m.auth)
      .send({ gender: 'male', birthDate: '1995-04-15', trainingLevel: 'beginner' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      gender: 'male',
      birthDate: '1995-04-15',
      trainingLevel: 'beginner',
    });
    const bad = await h.http.patch('/v1/me').set(m.auth).send({ birthDate: '2030-01-01' });
    expect(bad.status).toBe(400);
  });

  it('a man sees and takes lockers only in the men or shared changing room', async () => {
    await enter(m);
    expect(await rooms(m)).toEqual(['men']);
    const room = await h.db
      .selectFrom('changing_rooms')
      .select(['id', 'club_id'])
      .where('key', '=', 'women')
      .executeTakeFirstOrThrow();
    const women = await h.db
      .insertInto('lockers')
      .values({ changing_room_id: room.id, club_id: room.club_id, number: 901 })
      .returning('id')
      .executeTakeFirstOrThrow();
    const pick = await h.http.post('/v1/me/visit/locker').set(m.auth).send({ lockerId: women.id });
    expect(pick.status).toBe(422);
    expect(pick.body.message).toBe('errors.visit.locker_wrong_room');
    // Without a gender every room is offered.
    await h.http.patch('/v1/me').set(m.auth).send({ gender: null });
    expect((await rooms(m)).sort()).toEqual(['men', 'women']);
  });
});
