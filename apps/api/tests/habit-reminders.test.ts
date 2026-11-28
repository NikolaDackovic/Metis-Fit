import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runNotificationJobs } from '../src/modules/notifications/jobs';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let u: TestUser;

// November: Belgrade is UTC+1.
const at = (belgrade: string) => new Date(`2026-11-25T${belgrade}:00+01:00`);
const mine = (kind: string) =>
  h.db
    .selectFrom('notifications')
    .select(['kind', 'params', 'push_status'])
    .where('user_id', '=', u.userId)
    .where('kind', '=', kind)
    .execute();

beforeAll(async () => {
  h = await createHarness();
  u = await h.user();
  await h.db
    .insertInto('push_tokens')
    .values({ token: 'web:test-device-1', user_id: u.userId, platform: 'web' })
    .execute();
});
afterAll(async () => h?.close());

describe('habit reminders', () => {
  it('are saved with the notification settings', async () => {
    const res = await h.http
      .put('/v1/me/notification-preferences')
      .set(u.auth)
      .send({ waterReminder: true, bedtime: '22:30' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ waterReminder: true, bedtime: '22:30' });
    const bad = await h.http
      .put('/v1/me/notification-preferences')
      .set(u.auth)
      .send({ bedtime: '25:00' });
    expect(bad.status).toBe(400);
  });

  it('water: at the set hours, once per hour, only while the goal is not met', async () => {
    await runNotificationJobs(h.db, null, at('13:10'));
    expect(await mine('water_reminder')).toHaveLength(0);
    await runNotificationJobs(h.db, null, at('14:05'));
    await runNotificationJobs(h.db, null, at('14:20'));
    const w = await mine('water_reminder');
    expect(w).toHaveLength(1);
    expect(w[0]!.params).toMatchObject({ ml: 0, goal: 2500 });
    await h.db
      .insertInto('daily_checkins')
      .values({ user_id: u.userId, day: '2026-11-25', water_ml: 3000 })
      .execute();
    await runNotificationJobs(h.db, null, at('17:05'));
    expect(await mine('water_reminder')).toHaveLength(1);
  });

  it('bedtime: 30 minutes before, once a night', async () => {
    await runNotificationJobs(h.db, null, at('21:40'));
    expect(await mine('bedtime_reminder')).toHaveLength(0);
    await runNotificationJobs(h.db, null, at('22:02'));
    await runNotificationJobs(h.db, null, at('22:10'));
    const b = await mine('bedtime_reminder');
    expect(b).toHaveLength(1);
    expect(b[0]!.params).toMatchObject({ time: '22:30' });
  });

  it('turned off: nothing more', async () => {
    await h.http
      .put('/v1/me/notification-preferences')
      .set(u.auth)
      .send({ waterReminder: false, bedtime: null });
    await runNotificationJobs(h.db, null, new Date('2026-11-26T13:05:00+01:00'));
    await runNotificationJobs(h.db, null, new Date('2026-11-26T22:05:00+01:00'));
    expect(await mine('water_reminder')).toHaveLength(1);
    expect(await mine('bedtime_reminder')).toHaveLength(1);
  });
});
