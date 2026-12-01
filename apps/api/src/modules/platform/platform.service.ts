import { sql, type Kysely } from 'kysely';
import type { Request } from 'express';
import type { DB } from '@grit/database';
import type {
  BillingStatus,
  PlatformGymDetailDto,
  PlatformGymDto,
  PlatformOverviewDto,
  PlatformPaymentDto,
  RecordPlatformPaymentBody,
  UpdatePlatformAccountBody,
} from '@grit/validation';
import { withStaffTx, type Tx } from '../../database/tx';
import type { Actor } from '../../middleware/auth';
import { writeAudit } from '../../shared/audit';
import { AppError, notFound } from '../../shared/errors';

/**
 * The platform owner's admin: gyms with their subscription, payments to the platform and usage.
 * Everything runs as the API role (RLS applies); numbers across gyms come from the
 * platform_* SQL functions, which return counts only.
 */
const TZ = 'Europe/Belgrade';
export const platformToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
const iso = (d: Date | string | null) => (d == null ? null : new Date(d).toISOString());
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Billing status of a gym, in SQL (shared by the list and the overview). */
const billingStatus = (today: string) => sql<BillingStatus>`
  case when c.status = 'pending' then 'pending'
       when c.status = 'suspended' then 'suspended'
       when c.is_default and a.paid_until is null and a.trial_until is null then 'paid'
       when a.paid_until >= ${today}::date then 'paid'
       when a.trial_until >= ${today}::date then 'trial'
       else 'expired' end`;

interface GymRow {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  is_default: boolean;
  suspended_reason: string | null;
  created_at: Date;
  billing_status: BillingStatus;
  plan: string | null;
  monthly_price: number | null;
  currency: string | null;
  trial_until: string | null;
  paid_until: string | null;
  legal_name: string | null;
  pib: string | null;
  mb: string | null;
  billing_address: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  note: string | null;
  owner_name: string | null;
  owner_email: string | null;
  members: number | null;
  app_users: number | null;
  visits30: number | null;
  visits_today: number | null;
  last_visit: Date | null;
  bookings30: number | null;
  staff: number | null;
  trainers: number | null;
}

async function loadGyms(tx: Tx, today: string, id?: string): Promise<GymRow[]> {
  return sql<GymRow>`
    select c.id, c.slug, c.name, c.city, c.address, c.phone, c.email, c.is_default,
           c.suspended_reason, c.created_at, ${billingStatus(today)} as billing_status,
           a.plan, a.monthly_price, a.currency, a.trial_until::text, a.paid_until::text,
           a.legal_name, a.pib, a.mb, a.billing_address, a.contact_name, a.contact_phone,
           a.contact_email, a.note,
           nullif(trim(p.first_name || ' ' || p.last_name), '') as owner_name,
           public.account_email(c.owner_user_id) as owner_email,
           s.members, s.app_users, s.visits30, s.visits_today, s.last_visit, s.bookings30,
           s.staff, s.trainers
    from public.clubs c
    left join public.platform_club_accounts a on a.club_id = c.id
    left join public.profiles p on p.id = c.owner_user_id
    left join public.platform_gym_stats(${today}::date) s on s.club_id = c.id
    where (${id ?? null}::uuid is null or c.id = ${id ?? null}::uuid)
    order by c.is_default desc, c.created_at desc`
    .execute(tx)
    .then((r) => r.rows);
}

function toGym(r: GymRow, today: string): PlatformGymDto {
  const ends = [r.paid_until, r.trial_until].filter(Boolean) as string[];
  const activeUntil = ends.length ? ends.sort().at(-1)! : null;
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    isDefault: r.is_default,
    billingStatus: r.billing_status,
    suspendedReason: r.suspended_reason,
    plan: r.plan ?? 'Trial',
    monthlyPrice: r.monthly_price ?? 0,
    currency: r.currency ?? 'RSD',
    trialUntil: r.trial_until,
    paidUntil: r.paid_until,
    activeUntil,
    daysLeft: activeUntil ? daysBetween(today, activeUntil) : null,
    ownerName: r.owner_name,
    ownerEmail: r.owner_email,
    phone: r.phone,
    email: r.email,
    members: r.members ?? 0,
    appUsers: r.app_users ?? 0,
    visits30: r.visits30 ?? 0,
    lastVisitAt: iso(r.last_visit),
    createdAt: iso(r.created_at)!,
  };
}

async function loadPayments(
  tx: Tx,
  q: { clubId?: string; from?: string; to?: string },
): Promise<PlatformPaymentDto[]> {
  const rows = await sql<{
    id: string;
    club_id: string;
    club_name: string;
    amount: number;
    currency: string;
    paid_on: string;
    months: number;
    period_from: string | null;
    period_to: string | null;
    note: string | null;
    recorded_by_name: string | null;
    voided_at: Date | null;
    void_reason: string | null;
    created_at: Date;
  }>`
    select pp.id, pp.club_id, c.name as club_name, pp.amount, pp.currency, pp.paid_on::text,
           pp.months, pp.period_from::text, pp.period_to::text, pp.note,
           nullif(trim(p.first_name || ' ' || p.last_name), '') as recorded_by_name,
           pp.voided_at, pp.void_reason, pp.created_at
    from public.platform_payments pp
    join public.clubs c on c.id = pp.club_id
    left join public.profiles p on p.id = pp.recorded_by
    where (${q.clubId ?? null}::uuid is null or pp.club_id = ${q.clubId ?? null}::uuid)
      and (${q.from ?? null}::date is null or pp.paid_on >= ${q.from ?? null}::date)
      and (${q.to ?? null}::date is null or pp.paid_on <= ${q.to ?? null}::date)
    order by pp.paid_on desc, pp.created_at desc
    limit 1000`
    .execute(tx)
    .then((r) => r.rows);
  return rows.map((r) => ({
    id: r.id,
    clubId: r.club_id,
    clubName: r.club_name,
    amount: r.amount,
    currency: r.currency,
    paidOn: r.paid_on,
    months: r.months,
    periodFrom: r.period_from,
    periodTo: r.period_to,
    note: r.note,
    recordedByName: r.recorded_by_name,
    voidedAt: iso(r.voided_at),
    voidReason: r.void_reason,
    createdAt: iso(r.created_at)!,
  }));
}

/** Adds months to a YYYY-MM-DD date (end of month kept sensible: Jan 31 + 1 → Feb 28/29). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}
const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const ensureAccount = (tx: Tx, clubId: string) =>
  sql`insert into public.platform_club_accounts (club_id) values (${clubId})
      on conflict (club_id) do nothing`.execute(tx);

export function createPlatformService(db: Kysely<DB>) {
  return {
    overview: () =>
      withStaffTx(db, async (tx): Promise<PlatformOverviewDto> => {
        const today = platformToday();
        const gyms = (await loadGyms(tx, today)).map((r) => toGym(r, today));
        const count = (s: BillingStatus) => gyms.filter((g) => g.billingStatus === s).length;
        const months = await sql<{ month: string; amount: number }>`
          select to_char(m, 'YYYY-MM') as month,
                 coalesce((select sum(pp.amount)::int from public.platform_payments pp
                           where pp.voided_at is null and pp.currency = 'RSD'
                             and date_trunc('month', pp.paid_on) = m), 0) as amount
          from generate_series(date_trunc('month', ${today}::date) - interval '11 months',
                               date_trunc('month', ${today}::date), interval '1 month') m
          order by m`
          .execute(tx)
          .then((r) => r.rows);
        const usage = await sql<
          Record<string, number>
        >`select * from public.platform_usage(${today}::date)`
          .execute(tx)
          .then((r) => r.rows[0]!);
        const health = await sql<{
          emails_sent_24h: number;
          emails_failed_24h: number;
          client_errors_24h: number;
          last_notification_at: Date | null;
        }>`select * from public.platform_health()`
          .execute(tx)
          .then((r) => r.rows[0]!);
        return {
          gyms: {
            total: gyms.length,
            paid: count('paid'),
            trial: count('trial'),
            expired: count('expired'),
            expiringSoon: gyms.filter(
              (g) =>
                (g.billingStatus === 'paid' || g.billingStatus === 'trial') &&
                g.daysLeft != null &&
                g.daysLeft <= 7,
            ).length,
            pending: count('pending'),
            suspended: count('suspended'),
          },
          mrr: gyms
            .filter((g) => g.billingStatus === 'paid' && g.currency === 'RSD')
            .reduce((s, g) => s + g.monthlyPrice, 0),
          revenueMonth: months.at(-1)?.amount ?? 0,
          revenueByMonth: months,
          usage: {
            members: usage.members ?? 0,
            appAccounts: usage.app_accounts ?? 0,
            newMembersMonth: usage.new_members_month ?? 0,
            visitsToday: usage.visits_today ?? 0,
            visitsMonth: usage.visits_month ?? 0,
            bookingsToday: usage.bookings_today ?? 0,
            bookingsMonth: usage.bookings_month ?? 0,
            cafeOrdersToday: usage.cafe_orders_today ?? 0,
          },
          health: {
            emailsSent24h: health.emails_sent_24h,
            emailsFailed24h: health.emails_failed_24h,
            clientErrors24h: health.client_errors_24h,
            lastNotificationAt: iso(health.last_notification_at),
          },
        };
      }),

    gyms: () =>
      withStaffTx(db, async (tx) => {
        const today = platformToday();
        return (await loadGyms(tx, today)).map((r) => toGym(r, today));
      }),

    gym: (id: string) =>
      withStaffTx(db, async (tx): Promise<PlatformGymDetailDto> => {
        const today = platformToday();
        const [r] = await loadGyms(tx, today, id);
        if (!r) throw notFound('club');
        return {
          ...toGym(r, today),
          address: r.address,
          legalName: r.legal_name,
          pib: r.pib,
          mb: r.mb,
          billingAddress: r.billing_address,
          contactName: r.contact_name,
          contactPhone: r.contact_phone,
          contactEmail: r.contact_email,
          note: r.note,
          staff: r.staff ?? 0,
          trainers: r.trainers ?? 0,
          visitsToday: r.visits_today ?? 0,
          bookings30: r.bookings30 ?? 0,
          payments: await loadPayments(tx, { clubId: id }),
        };
      }),

    updateAccount: (actor: Actor, req: Request, id: string, b: UpdatePlatformAccountBody) =>
      withStaffTx(db, async (tx) => {
        const club = await tx
          .selectFrom('clubs')
          .select('id')
          .where('id', '=', id)
          .executeTakeFirst();
        if (!club) throw notFound('club');
        await ensureAccount(tx, id);
        const v = {
          plan: b.plan,
          monthly_price: b.monthlyPrice,
          trial_until: b.trialUntil,
          paid_until: b.paidUntil,
          legal_name: b.legalName ?? null,
          pib: b.pib ?? null,
          mb: b.mb ?? null,
          billing_address: b.billingAddress ?? null,
          contact_name: b.contactName ?? null,
          contact_phone: b.contactPhone ?? null,
          contact_email: b.contactEmail ?? null,
          note: b.note ?? null,
          updated_by: actor.userId,
        };
        await tx.updateTable('platform_club_accounts').set(v).where('club_id', '=', id).execute();
        await writeAudit(tx, actor, req, {
          action: 'platform.account_update',
          entityType: 'club',
          entityId: id,
          diff: { after: { ...b } },
        });
        return { ok: true as const };
      }),

    payments: (q: { clubId?: string; from?: string; to?: string }) =>
      withStaffTx(db, (tx) => loadPayments(tx, q)),

    /** Records a payment and extends paid_until by the months paid (from the later of today and
     * the current end, so paying early never loses days). */
    recordPayment: (actor: Actor, req: Request, id: string, b: RecordPlatformPaymentBody) =>
      withStaffTx(db, async (tx) => {
        const club = await tx
          .selectFrom('clubs')
          .select('id')
          .where('id', '=', id)
          .executeTakeFirst();
        if (!club) throw notFound('club');
        await ensureAccount(tx, id);
        const acc = await sql<{ paid_until: string | null }>`
          select paid_until::text from public.platform_club_accounts where club_id = ${id} for update`
          .execute(tx)
          .then((r) => r.rows[0]!);
        const today = platformToday();
        let periodFrom: string | null = null;
        let periodTo: string | null = null;
        if (b.months > 0) {
          periodFrom =
            acc.paid_until && acc.paid_until >= today ? addDays(acc.paid_until, 1) : today;
          periodTo = addDays(addMonths(periodFrom, b.months), -1);
          await tx
            .updateTable('platform_club_accounts')
            .set({ paid_until: periodTo, updated_by: actor.userId })
            .where('club_id', '=', id)
            .execute();
        }
        const row = await tx
          .insertInto('platform_payments')
          .values({
            club_id: id,
            amount: b.amount,
            paid_on: b.paidOn,
            months: b.months,
            period_from: periodFrom,
            period_to: periodTo,
            note: b.note ?? null,
            recorded_by: actor.userId,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        await writeAudit(tx, actor, req, {
          action: 'platform.payment_record',
          entityType: 'platform_payment',
          entityId: row.id,
          diff: { after: { clubId: id, ...b, periodFrom, periodTo } },
        });
        return { id: row.id, paidUntil: periodTo ?? acc.paid_until };
      }),

    /** Voids a payment; when it was the latest extension, paid_until goes back to before it. */
    voidPayment: (actor: Actor, req: Request, paymentId: string, reason: string) =>
      withStaffTx(db, async (tx) => {
        const p = await sql<{
          club_id: string;
          voided_at: Date | null;
          period_from: string | null;
          period_to: string | null;
        }>`select club_id, voided_at, period_from::text, period_to::text
           from public.platform_payments where id = ${paymentId} for update`
          .execute(tx)
          .then((r) => r.rows[0]);
        if (!p) throw notFound('payment');
        if (p.voided_at) throw new AppError('BUSINESS_RULE', 'errors.payment.already_voided');
        await sql`update public.platform_payments set voided_at = now(), void_reason = ${reason}
                  where id = ${paymentId}`.execute(tx);
        if (p.period_to && p.period_from) {
          await sql`update public.platform_club_accounts
                    set paid_until = ${addDays(p.period_from, -1)}::date, updated_by = ${actor.userId}
                    where club_id = ${p.club_id} and paid_until = ${p.period_to}::date`.execute(tx);
        }
        await writeAudit(tx, actor, req, {
          action: 'platform.payment_void',
          entityType: 'platform_payment',
          entityId: paymentId,
          diff: { after: { reason } },
        });
        return { ok: true as const };
      }),

    system: () =>
      withStaffTx(db, async (tx) => {
        const h = await sql<{ db_size_mb: number; last_notification_at: Date | null }>`
          select db_size_mb, last_notification_at from public.platform_health()`
          .execute(tx)
          .then((r) => r.rows[0]!);
        const problems = await sql<{
          id: string;
          created_at: Date;
          gym: string;
          kind: string;
          status: string;
          error: string | null;
        }>`select * from public.platform_email_problems(50)`
          .execute(tx)
          .then((r) => r.rows);
        return {
          dbSizeMb: h.db_size_mb,
          lastNotificationAt: iso(h.last_notification_at),
          emailProblems: problems.map((x) => ({
            id: x.id,
            at: iso(x.created_at)!,
            gym: x.gym,
            kind: x.kind,
            status: x.status,
            error: x.error,
          })),
        };
      }),
  };
}
