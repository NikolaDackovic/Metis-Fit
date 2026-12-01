import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addMonths, platformToday } from '../src/modules/platform/platform.service';
import { createHarness, type Harness, type TestUser } from './harness';

/** The platform owner's admin: gyms, subscription, payments to the platform, overview. */
let h: Harness;
let platform: TestUser;
let gymId: string;

const addDays = (d: string, n: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  h = await createHarness();
  platform = await h.user({ aal: 'aal2' });
  await h.db.insertInto('platform_admins').values({ user_id: platform.userId }).execute();
  // A gym of its own (gets a 30-day trial automatically).
  gymId = await sql<{ id: string }>`
    insert into public.clubs (slug, name, city, status)
    values (${`plat-${Date.now()}`}, 'Platforma Test', 'Niš', 'active') returning id`
    .execute(h.db)
    .then((r) => r.rows[0]!.id);
});
afterAll(async () => h?.close());

describe('platform admin', () => {
  it('only the platform owner, and only with a second factor', async () => {
    const owner = await h.user({ role: 'owner', aal: 'aal2' });
    expect((await h.http.get('/v1/platform/gyms').set(owner.auth)).status).toBe(403);
    const noMfa = await h.user();
    await h.db.insertInto('platform_admins').values({ user_id: noMfa.userId }).execute();
    const r = await h.http.get('/v1/platform/gyms').set(noMfa.auth);
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('MFA_REQUIRED');
  });

  it('a new gym starts on a 30-day trial', async () => {
    const gyms = (await h.http.get('/v1/platform/gyms').set(platform.auth)).body.data;
    const g = gyms.find((x: { id: string }) => x.id === gymId);
    expect(g).toMatchObject({
      billingStatus: 'trial',
      plan: 'Trial',
      trialUntil: addDays(platformToday(), 30),
      daysLeft: 30,
      members: 0,
    });
  });

  it('a payment extends the subscription; voiding it takes the days back', async () => {
    await h.http
      .put(`/v1/platform/gyms/${gymId}/account`)
      .set(platform.auth)
      .send({
        plan: 'Pro',
        monthlyPrice: 590000,
        trialUntil: null,
        paidUntil: null,
        pib: '123456789',
      })
      .expect(200);
    let g = (await h.http.get(`/v1/platform/gyms/${gymId}`).set(platform.auth)).body.data;
    expect(g).toMatchObject({ billingStatus: 'expired', plan: 'Pro', pib: '123456789' });

    const today = platformToday();
    const pay = await h.http
      .post(`/v1/platform/gyms/${gymId}/payments`)
      .set(platform.auth)
      .send({ amount: 1180000, paidOn: today, months: 2, note: 'Uplata na račun' });
    expect(pay.status).toBe(201);
    const until = addDays(addMonths(today, 2), -1);
    expect(pay.body.data.paidUntil).toBe(until);
    g = (await h.http.get(`/v1/platform/gyms/${gymId}`).set(platform.auth)).body.data;
    expect(g).toMatchObject({ billingStatus: 'paid', paidUntil: until });
    expect(g.payments).toHaveLength(1);

    // Paying again early continues from the current end (no days lost).
    const again = await h.http
      .post(`/v1/platform/gyms/${gymId}/payments`)
      .set(platform.auth)
      .send({ amount: 590000, paidOn: today, months: 1 });
    expect(again.body.data.paidUntil).toBe(addDays(addMonths(addDays(until, 1), 1), -1));

    await h.http
      .post(`/v1/platform/payments/${again.body.data.id}/void`)
      .set(platform.auth)
      .send({ reason: 'Greška u unosu' })
      .expect(200);
    g = (await h.http.get(`/v1/platform/gyms/${gymId}`).set(platform.auth)).body.data;
    expect(g.paidUntil).toBe(until);

    const overview = (await h.http.get('/v1/platform/overview').set(platform.auth)).body.data;
    expect(overview.gyms.paid).toBeGreaterThanOrEqual(1);
    expect(overview.mrr).toBeGreaterThanOrEqual(590000);
    expect(overview.revenueMonth).toBeGreaterThanOrEqual(1180000);
    expect(overview.revenueByMonth).toHaveLength(12);
  });

  it('checks billing data', async () => {
    const r = await h.http
      .put(`/v1/platform/gyms/${gymId}/account`)
      .set(platform.auth)
      .send({ plan: 'Pro', monthlyPrice: 0, trialUntil: null, paidUntil: null, pib: '12' });
    expect(r.status).toBe(400);
  });

  it('shows system health', async () => {
    const r = await h.http.get('/v1/platform/system').set(platform.auth);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ emailReady: false });
    expect(r.body.data.dbSizeMb).toBeGreaterThan(0);
  });

  it('adds months like a calendar', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 2)).toBe('2027-02-15');
  });
});
