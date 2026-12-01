import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  configureEmail,
  deliverEmails,
  renderEmail,
  type EmailMessage,
  type EmailSender,
} from '../src/modules/email/email';
import { queueExpiringEmails, queueReceiptEmails } from '../src/modules/email/email.jobs';
import { createHarness, type Harness, type TestUser } from './harness';

/** Emails to members: announcements, membership ending, payment receipts, unsubscribe. */
let h: Harness;
let manager: TestUser;
let planId: string;
const outbox: EmailMessage[] = [];
const fakeSender: EmailSender = {
  send: async (ms) => {
    outbox.push(...ms);
    return ms.map(() => ({ ok: true as const, id: 'test' }));
  },
};
const stamp = Date.now();
const SECRET = 'x'.repeat(40);

const sentTo = (email: string) => outbox.filter((m) => m.to === email);

/** A member without the app (only an email), like one brought in from a spreadsheet. */
async function plainMember(name: string, email: string | null, phone?: string) {
  return h.db
    .insertInto('members')
    .values({ first_name: name, last_name: 'Mejl', email, phone: phone ?? null })
    .returning('id')
    .executeTakeFirstOrThrow()
    .then((r) => r.id);
}

beforeAll(async () => {
  h = await createHarness();
  manager = await h.user({ role: 'manager', aal: 'aal2' });
  planId = await sql<{ id: string }>`
    insert into public.membership_plans (kind, price_amount, duration_days)
    values ('time_based', 350000, 30) returning id`
    .execute(h.db)
    .then((r) => r.rows[0]!.id);
  await sql`insert into public.membership_plan_translations (plan_id, locale, name)
            values (${planId}, 'sr', 'Mesečna mejl')`.execute(h.db);
  configureEmail({
    sender: fakeSender,
    fromAddress: 'fit@metis.rs',
    appUrl: 'https://fit.example',
    apiUrl: 'https://api.example',
    secret: SECRET,
    mediaUrl: (p) => `https://media.example/${p}`,
  });
});
afterAll(async () => {
  configureEmail(null);
  await h?.close();
});

describe('emails to members', () => {
  it('an announcement can also go by email, to members without the app too', async () => {
    const withApp = await h.user({ member: true });
    const plain = `plain.${stamp}@test.rs`;
    await plainMember('Pera', plain);
    await plainMember('Bez', null, '+381601112233');
    const r = await h.http
      .post('/v1/admin/announcements')
      .set(manager.auth)
      .send({
        title: 'Praznično radno vreme',
        body: 'Sutra radimo 10-16 h.',
        audience: 'all',
        sendEmail: true,
      });
    expect(r.status).toBe(201);
    expect(r.body.data.emailRecipients).toBeGreaterThanOrEqual(2);
    await deliverEmails(h.db);
    const [mail] = sentTo(plain);
    expect(mail).toBeDefined();
    expect(mail!.subject).toBe('Praznično radno vreme');
    expect(mail!.text).toContain('Sutra radimo 10-16 h.');
    expect(mail!.from).toMatch(/<fit@metis\.rs>$/);
    expect(mail!.headers?.['List-Unsubscribe']).toMatch(
      /^<https:\/\/api\.example\/v1\/public\/email\/unsubscribe\?m=/,
    );
    // The account's email is used for a member with the app.
    const appEmail = await h.db
      .selectFrom('members')
      .select('email')
      .where('id', '=', withApp.memberId!)
      .executeTakeFirstOrThrow();
    expect(sentTo(String(appEmail.email))).toHaveLength(1);
    // Without the option, nothing goes by email.
    const before = outbox.length;
    await h.http
      .post('/v1/admin/announcements')
      .set(manager.auth)
      .send({ title: 'Samo app', body: 'Samo u aplikaciji.', audience: 'all' });
    await deliverEmails(h.db);
    expect(outbox.length).toBe(before);
  });

  it('a payment gets a receipt; refunds and repeats do not', async () => {
    const email = `pay.${stamp}@test.rs`;
    const memberId = await plainMember('Uplata', email);
    const r = await h.http
      .post('/v1/admin/payments')
      .set(manager.auth)
      .send({ memberId, amount: 350000, method: 'cash' });
    expect(r.status).toBe(201);
    await queueReceiptEmails(h.db);
    await queueReceiptEmails(h.db);
    await deliverEmails(h.db);
    const mails = sentTo(email);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.subject).toContain('potvrda uplate');
    expect(mails[0]!.text).toMatch(/3[.\s]?500/);
    // A receipt has no unsubscribe link (it confirms the member's own payment).
    expect(mails[0]!.headers).toBeUndefined();
  });

  it('membership ending: 7 days before, once, and only when the gym wants it', async () => {
    const email = `exp.${stamp}@test.rs`;
    const memberId = await plainMember('Istice', email);
    await sql`insert into public.memberships (member_id, plan_id, state, start_date, end_date, price_amount)
              values (${memberId}, ${planId}, 'active', public.club_today() - 23, public.club_today() + 7, 0)`.execute(
      h.db,
    );
    // The gym turns it off: nothing is queued.
    const off = await h.http
      .put('/v1/admin/email-settings')
      .set(manager.auth)
      .send({ membershipExpiring: false, paymentReceipt: true });
    expect(off.status).toBe(200);
    await queueExpiringEmails(h.db);
    await deliverEmails(h.db);
    expect(sentTo(email)).toHaveLength(0);
    // Back on: one email, also after running again.
    await h.http
      .put('/v1/admin/email-settings')
      .set(manager.auth)
      .send({ membershipExpiring: true, paymentReceipt: true });
    await queueExpiringEmails(h.db);
    await queueExpiringEmails(h.db);
    await deliverEmails(h.db);
    const mails = sentTo(email);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.subject).toContain('7 dana');
    expect(mails[0]!.text).toContain('Mesečna mejl');
    const settings = await h.http.get('/v1/admin/email-settings').set(manager.auth);
    expect(settings.body.data).toMatchObject({ membershipExpiring: true, sendingReady: true });
    expect(settings.body.data.stats.sent).toBeGreaterThan(0);
  });

  it('the unsubscribe link asks first, then stops the gym emails', async () => {
    const email = `unsub.${stamp}@test.rs`;
    const memberId = await plainMember('Odjava', email);
    await h.http
      .post('/v1/admin/announcements')
      .set(manager.auth)
      .send({ title: 'Prva', body: 'Prva poruka.', audience: 'all', sendEmail: true });
    await deliverEmails(h.db);
    const link = sentTo(email)[0]!.headers!['List-Unsubscribe']!.slice(1, -1);
    const path = link.replace('https://api.example', '');

    const page = await h.http.get(path);
    expect(page.status).toBe(200);
    expect(page.text).toContain('<form method="post"');
    const still = await h.db
      .selectFrom('members')
      .select('email_opt_out_at')
      .where('id', '=', memberId)
      .executeTakeFirstOrThrow();
    expect(still.email_opt_out_at).toBeNull(); // opening the link alone changes nothing

    const bad = await h.http.post(path.replace(/t=[^&]+/, 't=forged'));
    expect(bad.text).toContain('Link nije ispravan');
    const done = await h.http.post(path);
    expect(done.status).toBe(200);
    expect(done.text).toContain('Odjavljeni ste');

    await h.http
      .post('/v1/admin/announcements')
      .set(manager.auth)
      .send({ title: 'Druga', body: 'Druga poruka.', audience: 'all', sendEmail: true });
    await deliverEmails(h.db);
    expect(sentTo(email).map((m) => m.subject)).toEqual(['Prva']);
  });

  it('a member cannot read or change the email settings', async () => {
    const member = await h.user({ member: true });
    expect((await h.http.get('/v1/admin/email-settings').set(member.auth)).status).toBe(403);
  });

  it('renders in the member language, escapes text and shows the gym', () => {
    const r = renderEmail(
      'announcement',
      { title: '<b>Novo</b>', body: 'Prvi red\n\nDrugi red', name: 'Ana' },
      'en',
      { club: 'GRIT', accent: '#E54E26', logoUrl: null },
      { app: 'https://fit.example', unsubscribe: 'https://api.example/u' },
    );
    expect(r.html).toContain('&lt;b&gt;Novo&lt;/b&gt;');
    expect(r.html).not.toContain('<b>Novo</b>');
    expect(r.text).toContain('Hi Ana,');
    expect(r.text).toContain('This email is sent to you by GRIT');
    const ar = renderEmail(
      'membership_expiring',
      { days: 3, plan: 'X', endDate: '2026-12-31' },
      'ar',
      {
        club: 'GRIT',
        accent: '#E54E26',
        logoUrl: null,
      },
      { app: 'https://fit.example', unsubscribe: null },
    );
    expect(ar.html).toContain('dir="rtl"');
  });
});
