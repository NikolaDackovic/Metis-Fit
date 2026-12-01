import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';

/**
 * Automatic emails, queued by the 5-minute job (set-based, deduplicated like notifications).
 * Each gym can turn them off in the admin (settings `email.membership_expiring` and
 * `email.payment_receipt`, on unless set to false).
 */
export const emailOn = (club: ReturnType<typeof sql>, key: string) =>
  sql<boolean>`coalesce((select (s.value #>> '{}')::boolean from public.settings s
                         where s.club_id = ${club} and s.key = ${key}), true)`;

/** 7 and 3 days before the end, unless a following membership is already there. */
export async function queueExpiringEmails(db: Kysely<DB>) {
  return sql`
    insert into public.email_outbox (club_id, member_id, kind, params, dedupe_key)
    select m.club_id, m.id, 'membership_expiring',
           jsonb_build_object('days', o.days_left, 'plan', coalesce(tl.name, ts.name), 'endDate', o.end_date),
           'expiring:' || o.id || ':' || o.days_left
    from public.membership_overview o
    join public.members m on m.id = o.member_id and m.deactivated_at is null
    left join public.profiles p on p.id = m.user_id
    left join public.membership_plan_translations tl
      on tl.plan_id = o.plan_id and tl.locale = coalesce(p.locale, 'sr')
    left join public.membership_plan_translations ts on ts.plan_id = o.plan_id and ts.locale = 'sr'
    where o.state = 'active' and o.days_left in (7, 3)
      and m.email_opt_out_at is null
      and not exists (select 1 from public.memberships n
                      where n.member_id = o.member_id and n.state <> 'cancelled' and n.id <> o.id
                        and n.start_date > o.start_date)
      and ${emailOn(sql`m.club_id`, 'email.membership_expiring')}
    on conflict (member_id, dedupe_key) do nothing
  `.execute(db);
}

/**
 * A receipt for every payment recorded in the last hour (desk, membership sale, online join).
 * Refunds (negative amounts) and voided payments get none.
 */
export async function queueReceiptEmails(db: Kysely<DB>) {
  return sql`
    insert into public.email_outbox (club_id, member_id, kind, params, dedupe_key)
    select pay.club_id, pay.member_id, 'payment_receipt',
           jsonb_build_object('amount', pay.amount, 'currency', pay.currency,
                              'date', (pay.created_at at time zone 'Europe/Belgrade')::date,
                              'plan', coalesce(tl.name, ts.name), 'endDate', ms.end_date),
           'payment:' || pay.id
    from public.payments pay
    join public.members m on m.id = pay.member_id and m.deactivated_at is null
    left join public.profiles p on p.id = m.user_id
    left join public.memberships ms on ms.id = pay.membership_id
    left join public.membership_plan_translations tl
      on tl.plan_id = ms.plan_id and tl.locale = coalesce(p.locale, 'sr')
    left join public.membership_plan_translations ts on ts.plan_id = ms.plan_id and ts.locale = 'sr'
    where pay.status = 'recorded' and pay.amount > 0 and pay.refund_of is null
      and pay.created_at > now() - interval '1 hour'
      and ${emailOn(sql`pay.club_id`, 'email.payment_receipt')}
    on conflict (member_id, dedupe_key) do nothing
  `.execute(db);
}
