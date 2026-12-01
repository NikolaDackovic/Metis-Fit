import type { Request } from 'express';
import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';
import {
  email as emailSchema,
  isoDate,
  personName,
  phone as phoneSchema,
  type ImportMembersBody,
  type ImportReportDto,
  type ImportRowResult,
} from '@grit/validation';
import { withStaffTx, type Tx } from '../../database/tx';
import type { Actor } from '../../middleware/auth';
import { writeAudit } from '../../shared/audit';
import { membersRepository as repo } from './members.repository';

/** Digits only, the country code kept as written: "+381 64 123-456" and "+38164123456" match. */
const phoneKey = (p: string) => p.replace(/[^\d+]/g, '');
const fold = (s: string) =>
  s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

interface Plan {
  id: string;
  duration_days: number | null;
  visit_limit: number | null;
}

async function planIndex(tx: Tx): Promise<Map<string, Plan>> {
  const rows = await sql<Plan & { name: string | null }>`
    select p.id, p.duration_days, p.visit_limit, t.name
    from public.membership_plans p
    left join public.membership_plan_translations t on t.plan_id = p.id`
    .execute(tx)
    .then((r) => r.rows);
  const map = new Map<string, Plan>();
  for (const r of rows) {
    const plan = { id: r.id, duration_days: r.duration_days, visit_limit: r.visit_limit };
    if (r.name) map.set(fold(r.name), plan);
  }
  return map;
}

/**
 * Checks every row (names, contact, dates, duplicates in the gym and in the file, package) and,
 * unless it is a dry run, saves the good ones in one transaction: the member, and with a package
 * and an end date a membership brought in as already paid elsewhere (price 0, so no debt shows).
 */
export async function importMembers(
  db: Kysely<DB>,
  actor: Actor,
  req: Request,
  body: ImportMembersBody,
): Promise<ImportReportDto> {
  return withStaffTx(db, async (tx) => {
    const existing = await tx
      .selectFrom('members')
      .select(['email', 'phone'])
      .where('deactivated_at', 'is', null)
      .execute();
    const emails = new Set(existing.map((m) => m.email?.toLowerCase()).filter(Boolean));
    const phones = new Set(
      existing.map((m) => (m.phone ? phoneKey(m.phone) : null)).filter(Boolean),
    );
    const plans = await planIndex(tx);
    const today = await sql<{ d: string }>`select public.club_today()::text as d`
      .execute(tx)
      .then((r) => r.rows[0]!.d);

    const results: ImportRowResult[] = [];
    const unknownPlans = new Set<string>();
    const toSave: Array<{
      row: number;
      input: {
        firstName: string;
        lastName: string;
        email: string | null;
        phone: string | null;
        dateOfBirth: string | null;
        notesPublic: string | null;
      };
      plan: Plan | null;
      validUntil: string | null;
    }> = [];

    body.rows.forEach((r, i) => {
      const row = i + 1;
      const fail = (reason: string): void => {
        results.push({ row, status: 'error', reason, membership: false });
      };
      const first = personName.safeParse(r.firstName ?? '');
      const last = personName.safeParse(r.lastName ?? '');
      if (!first.success || !last.success) return fail('admin.import.err_name');
      const em = r.email ? emailSchema.safeParse(r.email) : null;
      if (em && !em.success) return fail('admin.import.err_email');
      const ph = r.phone ? phoneSchema.safeParse(r.phone) : null;
      if (ph && !ph.success) return fail('admin.import.err_phone');
      if (!em && !ph) return fail('admin.import.err_contact');
      const dob = r.dateOfBirth ? isoDate.safeParse(r.dateOfBirth) : null;
      if (dob && !dob.success) return fail('admin.import.err_birth');
      const until = r.validUntil ? isoDate.safeParse(r.validUntil) : null;
      if (until && !until.success) return fail('admin.import.err_until');

      const emailValue = em?.success ? em.data : null;
      const phoneValue = ph?.success ? ph.data : null;
      // Already in the gym (or earlier in the same file): skipped, never doubled.
      if (
        (emailValue && emails.has(emailValue.toLowerCase())) ||
        (phoneValue && phones.has(phoneKey(phoneValue)))
      ) {
        results.push({ row, status: 'duplicate', reason: 'admin.import.dup', membership: false });
        return;
      }
      if (emailValue) emails.add(emailValue.toLowerCase());
      if (phoneValue) phones.add(phoneKey(phoneValue));

      let plan: Plan | null = null;
      let warning: string | null = null;
      if (r.plan) {
        plan = plans.get(fold(r.plan)) ?? null;
        if (!plan) {
          unknownPlans.add(r.plan.trim());
          warning = 'admin.import.warn_plan';
        } else if (!until?.success && plan.duration_days) {
          plan = null;
          warning = 'admin.import.warn_until';
        }
      }
      const validUntil = until?.success ? until.data : null;
      results.push({ row, status: 'ok', reason: warning, membership: Boolean(plan) });
      toSave.push({
        row,
        input: {
          firstName: first.data,
          lastName: last.data,
          email: emailValue,
          phone: phoneValue,
          dateOfBirth: dob?.success ? dob.data : null,
          notesPublic: r.note?.trim() || null,
        },
        plan,
        validUntil,
      });
    });

    let created = 0;
    if (!body.dryRun && toSave.length) {
      for (const s of toSave) {
        const m = await repo.insert(tx, s.input, actor.userId);
        if (s.plan) {
          const end = s.validUntil;
          // Started one package length before its end (never after today, never before 2000).
          let start = today;
          if (end && s.plan.duration_days) {
            const d = new Date(`${end}T12:00:00Z`);
            d.setUTCDate(d.getUTCDate() - s.plan.duration_days + 1);
            const iso = d.toISOString().slice(0, 10);
            start = iso < today ? iso : today;
          }
          if (end && start > end) start = end;
          await tx
            .insertInto('memberships')
            .values({
              member_id: m.id,
              plan_id: s.plan.id,
              state: 'active',
              start_date: start,
              end_date: end,
              price_amount: 0,
              visit_limit: s.plan.visit_limit,
              sold_by: actor.userId,
            })
            .execute();
        }
        created += 1;
      }
      await writeAudit(tx, actor, req, {
        action: 'member.import',
        entityType: 'member',
        entityId: null,
        diff: { after: { created, memberships: toSave.filter((s) => s.plan).length } },
      });
    }

    const count = (st: ImportRowResult['status']) => results.filter((x) => x.status === st).length;
    return {
      total: body.rows.length,
      ok: count('ok'),
      duplicates: count('duplicate'),
      errors: count('error'),
      memberships: results.filter((x) => x.membership).length,
      created,
      rows: results,
      unknownPlans: [...unknownPlans],
    };
  });
}
