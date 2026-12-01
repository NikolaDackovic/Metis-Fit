import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness';

/** Bringing a gym's existing members in from a spreadsheet. */
let h: Harness;
let manager: TestUser;
let planName: string;

beforeAll(async () => {
  h = await createHarness();
  manager = await h.user({ role: 'manager', aal: 'aal2' });
  // A monthly package of the gym (the file names it in Serbian).
  planName = 'Mesečna uvoz';
  const planId = await sql<{ id: string }>`
    insert into public.membership_plans (kind, price_amount, duration_days)
    values ('time_based', 300000, 30) returning id`
    .execute(h.db)
    .then((r) => r.rows[0]!.id);
  await sql`insert into public.membership_plan_translations (plan_id, locale, name)
            values (${planId}, 'sr', ${planName})`.execute(h.db);
});
afterAll(async () => h?.close());

const send = (rows: object[], dryRun: boolean, who = manager) =>
  h.http.post('/v1/admin/members/import').set(who.auth).send({ rows, dryRun });

describe('member import', () => {
  const stamp = Date.now();
  const rows = () => [
    {
      firstName: 'Ana',
      lastName: 'Uvoz',
      email: `ana.${stamp}@test.rs`,
      plan: planName,
      validUntil: '2099-01-31',
    },
    { firstName: 'Bojan', lastName: 'Uvoz', phone: `+381 64 ${String(stamp).slice(-6)}` },
    { firstName: 'Bez', lastName: 'Kontakta' },
    { firstName: 'Cica', lastName: 'Uvoz', email: `ana.${stamp}@test.rs` },
    {
      firstName: 'Dule',
      lastName: 'Uvoz',
      email: `dule.${stamp}@test.rs`,
      plan: 'Paket koji ne postoji',
      validUntil: '2099-01-31',
    },
    { firstName: 'Eva', lastName: 'Uvoz', email: 'nije-mejl', phone: '+381601234567' },
  ];

  it('a dry run checks every row and saves nothing', async () => {
    const r = await send(rows(), true);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      total: 6,
      ok: 3,
      duplicates: 1,
      errors: 2,
      memberships: 1,
      created: 0,
    });
    expect(r.body.data.unknownPlans).toEqual(['Paket koji ne postoji']);
    const byRow = Object.fromEntries(
      r.body.data.rows.map((x: { row: number; status: string; reason: string | null }) => [
        x.row,
        x,
      ]),
    );
    expect(byRow[3]).toMatchObject({ status: 'error', reason: 'admin.import.err_contact' });
    expect(byRow[4]).toMatchObject({ status: 'duplicate' });
    expect(byRow[5]).toMatchObject({
      status: 'ok',
      reason: 'admin.import.warn_plan',
      membership: false,
    });
    expect(byRow[6]).toMatchObject({ status: 'error', reason: 'admin.import.err_email' });
    const n = await sql<{
      n: number;
    }>`select count(*)::int as n from public.members where last_name = 'Uvoz' and email like ${`%${stamp}%`}`
      .execute(h.db)
      .then((x) => x.rows[0]!.n);
    expect(n).toBe(0);
  });

  it('saves the good rows, with a paid membership, and never doubles them', async () => {
    const r = await send(rows(), false);
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ created: 3, memberships: 1 });
    const ms = await sql<{ state: string; price_amount: number; end_date: string }>`
      select ms.state, ms.price_amount, ms.end_date::text as end_date from public.memberships ms
      join public.members m on m.id = ms.member_id where m.email = ${`ana.${stamp}@test.rs`}`
      .execute(h.db)
      .then((x) => x.rows);
    expect(ms).toEqual([{ state: 'active', price_amount: 0, end_date: '2099-01-31' }]);
    const again = await send(rows(), false);
    expect(again.body.data).toMatchObject({ created: 0, duplicates: 4 });
  });

  it('needs the right to add members', async () => {
    const member = await h.user({ member: true });
    expect((await send(rows(), true, member)).status).toBe(403);
  });
});
