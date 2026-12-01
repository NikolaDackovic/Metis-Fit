import { sql } from 'kysely';
import { z } from 'zod';
import { emailSettingsBody, emailSettingsDto, type EmailSettingsDto } from '@grit/validation';
import { withStaffTx } from '../../database/tx';
import { writeAudit } from '../../shared/audit';
import { access, defineRoute } from '../../shared/route';
import { emailReady, unsubscribePage, verifyUnsubscribe } from './email';

const TAG = ['Email'];
const KEYS = {
  membershipExpiring: 'email.membership_expiring',
  paymentReceipt: 'email.payment_receipt',
} as const;

const unsubscribeQuery = z.object({
  m: z.uuid().optional(),
  t: z.string().max(64).optional(),
  lang: z.string().max(10).optional(),
});

/** The unsubscribe link: GET shows a button (mail scanners open links), POST unsubscribes. */
async function unsubscribe(
  db: Parameters<typeof withStaffTx>[0],
  q: z.infer<typeof unsubscribeQuery>,
  confirm: boolean,
) {
  const valid = Boolean(q.m && q.t && verifyUnsubscribe(q.m, q.t));
  const member = valid
    ? await sql<{ club: string; locale: string | null }>`
        select coalesce(nullif(s.value #>> '{}', ''), c.name) as club, p.locale
        from public.members m
        join public.clubs c on c.id = m.club_id
        left join public.settings s on s.club_id = m.club_id and s.key = 'club.name'
        left join public.profiles p on p.id = m.user_id
        where m.id = ${q.m!}`
        .execute(db)
        .then((r) => r.rows[0])
    : undefined;
  const locale = q.lang ?? member?.locale ?? 'sr';
  if (!member) return unsubscribePage(locale, 'bad', '');
  if (!confirm) return unsubscribePage(locale, 'ask', member.club, { m: q.m!, t: q.t! });
  await sql`update public.members set email_opt_out_at = coalesce(email_opt_out_at, now())
            where id = ${q.m!}`.execute(db);
  return unsubscribePage(locale, 'done', member.club);
}

export const emailRoutes = [
  defineRoute({
    method: 'get',
    path: '/admin/email-settings',
    access: access.can('notifications.send'),
    summary: 'Automatic emails of the gym and what was sent in the last 30 days',
    tags: TAG,
    response: emailSettingsDto,
    handler: async ({ deps }) => ({
      data: await withStaffTx(deps.db, async (tx): Promise<EmailSettingsDto> => {
        const flags = await sql<{ key: string; on: boolean }>`
          select s.key, (s.value #>> '{}')::boolean as on from public.settings s
          where s.club_id = public.current_club_id() and s.key in (${KEYS.membershipExpiring}, ${KEYS.paymentReceipt})`
          .execute(tx)
          .then((r) => new Map(r.rows.map((x) => [x.key, x.on])));
        const stats = await sql<{ status: string; n: number }>`
          select status, count(*)::int as n from public.email_outbox
          where created_at > now() - interval '30 days' group by status`
          .execute(tx)
          .then((r) => new Map(r.rows.map((x) => [x.status, x.n])));
        const recent = await sql<{
          id: string;
          kind: EmailSettingsDto['recent'][number]['kind'];
          status: EmailSettingsDto['recent'][number]['status'];
          skip_reason: string | null;
          created_at: Date;
          name: string;
        }>`
          select o.id, o.kind, o.status, o.skip_reason, o.created_at,
                 trim(m.first_name || ' ' || m.last_name) as name
          from public.email_outbox o join public.members m on m.id = o.member_id
          order by o.created_at desc limit 30`
          .execute(tx)
          .then((r) => r.rows);
        return {
          membershipExpiring: flags.get(KEYS.membershipExpiring) ?? true,
          paymentReceipt: flags.get(KEYS.paymentReceipt) ?? true,
          sendingReady: emailReady(),
          stats: {
            sent: stats.get('sent') ?? 0,
            pending: stats.get('pending') ?? 0,
            failed: stats.get('failed') ?? 0,
            skipped: (stats.get('skipped') ?? 0) + (stats.get('expired') ?? 0),
          },
          recent: recent.map((r) => ({
            id: r.id,
            kind: r.kind,
            memberName: r.name,
            status: r.status,
            skipReason: r.skip_reason,
            createdAt: new Date(r.created_at).toISOString(),
          })),
        };
      }),
    }),
  }),
  defineRoute({
    method: 'put',
    path: '/admin/email-settings',
    access: access.can('settings.manage'),
    summary: 'Turn the automatic emails on or off',
    tags: TAG,
    body: emailSettingsBody,
    response: z.object({ ok: z.boolean() }),
    handler: async ({ actor, req, body, deps }) => ({
      data: await withStaffTx(deps.db, async (tx) => {
        for (const [field, key] of Object.entries(KEYS)) {
          const v = JSON.stringify(body[field as keyof typeof KEYS]);
          await tx
            .insertInto('settings')
            .values({ key, value: v, updated_by: actor!.userId })
            .onConflict((oc) =>
              oc.columns(['club_id', 'key']).doUpdateSet({ value: v, updated_by: actor!.userId }),
            )
            .execute();
        }
        await writeAudit(tx, actor!, req, {
          action: 'email_settings.update',
          entityType: 'settings',
          entityId: null,
          diff: { after: body },
        });
        return { ok: true };
      }),
    }),
  }),
  defineRoute({
    method: 'get',
    path: '/public/email/unsubscribe',
    access: access.public,
    summary: 'Unsubscribe page from the link in a gym email (asks for one tap)',
    tags: TAG,
    query: unsubscribeQuery,
    handler: async ({ query, deps, res }) => {
      res.setHeader('cache-control', 'no-store');
      return {
        data: null,
        raw: {
          contentType: 'text/html; charset=utf-8',
          body: await unsubscribe(deps.db, query, false),
        },
      };
    },
  }),
  defineRoute({
    method: 'post',
    path: '/public/email/unsubscribe',
    access: access.public,
    summary: 'Unsubscribe from gym emails (also the one-click List-Unsubscribe POST)',
    tags: TAG,
    query: unsubscribeQuery,
    handler: async ({ query, deps, res }) => {
      res.setHeader('cache-control', 'no-store');
      return {
        data: null,
        raw: {
          contentType: 'text/html; charset=utf-8',
          body: await unsubscribe(deps.db, query, true),
        },
      };
    },
  }),
];
