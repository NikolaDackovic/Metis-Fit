import { createHmac, timingSafeEqual } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import type { Logger } from 'pino';
import type { DB } from '@grit/database';
import { PLATFORM_NAME } from '@grit/design-tokens';
import { formatMoney, INTL_LOCALE, isRtl, normalizeLocale } from '@grit/translations';
import { lookup } from '../notifications/push';

/**
 * Emails to members. Producers only write rows to `email_outbox` (with a dedupe key); this module
 * renders each row in the member's language, with the gym's name, logo and color, and sends it.
 * Rows older than two days are not sent any more (a "7 days left" email a week late is wrong).
 */

export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  headers?: Record<string, string>;
}
export type EmailResult = { ok: true; id: string | null } | { ok: false; error: string };
export interface EmailSender {
  send(messages: EmailMessage[]): Promise<EmailResult[]>;
}

/** Resend (https://resend.com): batch API, up to 100 emails per request. */
export function createResendSender(apiKey: string, logger: Logger): EmailSender {
  return {
    async send(messages) {
      const out: EmailResult[] = [];
      for (let i = 0; i < messages.length; i += 100) {
        const chunk = messages.slice(i, i + 100);
        try {
          const res = await fetch('https://api.resend.com/emails/batch', {
            method: 'POST',
            headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
            body: JSON.stringify(
              chunk.map((m) => ({
                from: m.from,
                to: [m.to],
                subject: m.subject,
                html: m.html,
                text: m.text,
                reply_to: m.replyTo,
                headers: m.headers,
              })),
            ),
          });
          const json = (await res.json().catch(() => ({}))) as {
            data?: Array<{ id: string }>;
            message?: string;
          };
          if (!res.ok) {
            const error = `${res.status} ${json.message ?? ''}`.slice(0, 500);
            logger.warn({ status: res.status, error }, 'email batch rejected');
            chunk.forEach(() => out.push({ ok: false, error }));
          } else {
            chunk.forEach((_, j) => out.push({ ok: true, id: json.data?.[j]?.id ?? null }));
          }
        } catch (err) {
          logger.warn({ err }, 'email send failed');
          chunk.forEach(() => out.push({ ok: false, error: String(err).slice(0, 500) }));
        }
      }
      return out;
    },
  };
}

// ── Configuration (set once by the server) ────────────────────────────────────
export interface EmailConfig {
  sender: EmailSender | null;
  /** "Name <address>" is built from the gym name and this address. */
  fromAddress: string;
  /** Member app, for the buttons (e.g. https://fit.metis.rs). */
  appUrl: string;
  /** This API's public URL, for the unsubscribe link (e.g. https://api.fit.metis.rs). */
  apiUrl: string;
  /** Secret for unsubscribe links. */
  secret: string;
  /** Public URL of an uploaded image (the gym logo). */
  mediaUrl: (path: string) => string;
}
let config: EmailConfig | null = null;
export function configureEmail(c: EmailConfig | null) {
  config = c;
}
export const emailReady = () => Boolean(config?.sender);

/** Set by the server: send queued emails now (after an announcement or a payment). */
let kick: (() => void) | null = null;
export function setEmailNow(fn: (() => void) | null) {
  kick = fn;
}
export function emailNow() {
  kick?.();
}

// ── Unsubscribe links ────────────────────────────────────────────────────────
const sign = (secret: string, memberId: string) =>
  createHmac('sha256', secret)
    .update(`email-unsubscribe:${memberId}`)
    .digest('base64url')
    .slice(0, 32);

export function unsubscribeUrl(memberId: string): string {
  if (!config) return '';
  return `${config.apiUrl}/v1/public/email/unsubscribe?m=${memberId}&t=${sign(config.secret, memberId)}`;
}
export function verifyUnsubscribe(memberId: string, token: string): boolean {
  if (!config) return false;
  const want = Buffer.from(sign(config.secret, memberId));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
}

// ── Rendering ────────────────────────────────────────────────────────────────
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

type Values = Record<string, string | number | null | undefined>;
const fill = (s: string, v: Values) =>
  s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => String(v[k] ?? ''));
const t = (locale: string, key: string, v: Values = {}) =>
  fill(lookup(locale, `email.${key}`) ?? lookup('sr', `email.${key}`) ?? '', v);

export interface Brand {
  club: string;
  accent: string;
  logoUrl: string | null;
}
export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

/** Text of one email: subject, heading, paragraphs, a button (link into the app). */
function content(
  kind: string,
  params: Record<string, unknown>,
  locale: string,
  brand: Brand,
): {
  subject: string;
  heading: string;
  paragraphs: string[];
  note?: string;
  button: string;
  link: string;
} {
  const loc = normalizeLocale(locale);
  const day = (iso: unknown) =>
    typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(iso)
      ? new Intl.DateTimeFormat(INTL_LOCALE[loc], {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
      : '';
  const v: Values = { club: brand.club, name: String(params.name ?? '') };
  if (kind === 'announcement') {
    const title = String(params.title ?? '');
    return {
      subject: title,
      heading: title,
      paragraphs: String(params.body ?? '').split(/\n{2,}/),
      button: t(loc, 'common.open_app', v),
      link: '/',
    };
  }
  if (kind === 'membership_expiring') {
    Object.assign(v, {
      plan: String(params.plan ?? ''),
      days: Number(params.days ?? 0),
      endDate: day(params.endDate),
    });
    return {
      subject: t(loc, 'membership_expiring.subject', v),
      heading: t(loc, 'membership_expiring.heading', v),
      paragraphs: [t(loc, 'membership_expiring.body', v)],
      button: t(loc, 'membership_expiring.button', v),
      link: '/membership',
    };
  }
  // payment_receipt
  Object.assign(v, {
    amount: formatMoney(Number(params.amount ?? 0), String(params.currency ?? 'RSD'), loc),
    date: day(params.date),
    plan: params.plan ? String(params.plan) : '',
    endDate: day(params.endDate),
  });
  const paragraphs = [t(loc, 'payment_receipt.body', v)];
  if (v.plan)
    paragraphs.push(t(loc, v.endDate ? 'payment_receipt.plan_until' : 'payment_receipt.plan', v));
  return {
    subject: t(loc, 'payment_receipt.subject', v),
    heading: t(loc, 'payment_receipt.heading', v),
    paragraphs,
    note: t(loc, 'payment_receipt.note', v),
    button: t(loc, 'common.open_app', v),
    link: '/membership',
  };
}

export function renderEmail(
  kind: string,
  params: Record<string, unknown>,
  locale: string,
  brand: Brand,
  urls: { app: string; unsubscribe: string | null },
): Rendered {
  const loc = normalizeLocale(locale);
  const c = content(kind, params, loc, brand);
  const v: Values = { club: brand.club, name: String(params.name ?? '') };
  const href = `${urls.app}${c.link}`;
  const dir = isRtl(loc) ? 'rtl' : 'ltr';
  const greet = v.name ? t(loc, 'common.greeting', v) : '';
  const p = (s: string, style: string) =>
    `<p style="margin:0 0 14px;font-size:15px;line-height:23px;color:${style}">${esc(s).replace(/\n/g, '<br>')}</p>`;
  const logo = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" width="40" height="40" alt="" style="vertical-align:middle;border-radius:10px;object-fit:cover">`
    : '';
  const html = `<!doctype html>
<html lang="${loc}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#F2F2F2;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F2F2;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:16px;overflow:hidden">
<tr><td style="background:#0A0A0A;padding:22px 32px">${logo}<span style="vertical-align:middle;margin:0 10px;color:#FFFFFF;font-size:18px;font-weight:700">${esc(brand.club)}</span></td></tr>
<tr><td style="padding:28px 32px 4px">
<h1 style="margin:0 0 14px;font-size:22px;line-height:28px;color:#111111">${esc(c.heading)}</h1>
${greet ? p(greet, '#444444') : ''}${c.paragraphs.map((x) => p(x, '#444444')).join('')}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 4px"><tr><td align="center" bgcolor="${esc(brand.accent)}" style="border-radius:10px;background:${esc(brand.accent)}"><a href="${esc(href)}" target="_blank" style="display:block;padding:14px 26px;font-size:16px;font-weight:700;line-height:20px;color:#0A0A0A;text-decoration:none;border-radius:10px">${esc(c.button)}</a></td></tr></table>
${c.note ? `<p style="margin:18px 0 0;font-size:12px;line-height:18px;color:#888888">${esc(c.note)}</p>` : ''}
</td></tr>
<tr><td style="height:24px"></td></tr>
<tr><td style="padding:16px 32px;border-top:1px solid #EEEEEE;font-size:12px;line-height:18px;color:#999999">${esc(t(loc, 'common.footer', v))}${
    urls.unsubscribe
      ? `<br><a href="${esc(urls.unsubscribe)}" style="color:#999999">${esc(t(loc, 'common.unsubscribe', v))}</a>`
      : ''
  }</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    c.heading,
    '',
    ...(greet ? [greet, ''] : []),
    ...c.paragraphs.flatMap((x) => [x, '']),
    `${c.button}: ${href}`,
    ...(c.note ? ['', c.note] : []),
    '',
    '--',
    t(loc, 'common.footer', v),
    ...(urls.unsubscribe ? [`${t(loc, 'common.unsubscribe', v)}: ${urls.unsubscribe}`] : []),
  ].join('\n');
  return { subject: c.subject, html, text };
}

/** Simple page shown after the unsubscribe link (also answers the one-click POST). */
export function unsubscribePage(
  locale: string,
  state: 'ask' | 'done' | 'bad',
  club: string,
  form?: { m: string; t: string },
): string {
  const loc = normalizeLocale(locale);
  const title = t(loc, `unsubscribe.${state}_title`, { club });
  const body = t(loc, `unsubscribe.${state}_text`, { club });
  const button =
    state === 'ask' && form
      ? `<form method="post" action="?m=${esc(form.m)}&amp;t=${esc(form.t)}&amp;lang=${loc}" style="margin-top:24px"><button type="submit" style="font:inherit;font-size:16px;font-weight:700;padding:14px 26px;border:0;border-radius:10px;background:#E54E26;color:#0A0A0A;cursor:pointer">${esc(t(loc, 'unsubscribe.confirm', { club }))}</button></form>`
      : '';
  return `<!doctype html><html lang="${loc}" dir="${isRtl(loc) ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head>
<body style="margin:0;background:#0A0A0A;color:#F2F2F2;font-family:Helvetica,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center">
<main style="max-width:420px;padding:32px 20px;text-align:center"><h1 style="font-size:22px;margin:0 0 12px">${esc(title)}</h1><p style="font-size:15px;line-height:23px;color:#BBBBBB;margin:0">${esc(body)}</p>${button}<p style="margin-top:28px;font-size:12px;color:#777777">${esc(PLATFORM_NAME)}</p></main></body></html>`;
}

// ── Delivery ─────────────────────────────────────────────────────────────────
interface Row {
  id: string;
  kind: string;
  params: Record<string, unknown>;
  member_id: string;
  first_name: string;
  email: string | null;
  opted_out: boolean;
  locale: string | null;
  club: string;
  accent: string | null;
  logo: string | null;
  reply_to: string | null;
  attempts: number;
}

let running: Promise<number> | null = null;
let again = false;
/** Sends queued emails (one run at a time in this process). Returns how many were sent. */
export function deliverEmails(db: Kysely<DB>): Promise<number> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let total = 0;
    do {
      again = false;
      total += await deliverOnce(db);
    } while (again);
    return total;
  })().finally(() => {
    running = null;
  });
  return running;
}

const setting = (key: string) =>
  sql`(select nullif(s.value #>> '{}', '') from public.settings s where s.club_id = o.club_id and s.key = ${key})`;

async function deliverOnce(db: Kysely<DB>): Promise<number> {
  // Too old to be useful: not sent (also while no provider is configured).
  await sql`update public.email_outbox set status = 'expired'
            where status = 'pending' and created_at < now() - interval '2 days'`.execute(db);
  const cfg = config;
  if (!cfg?.sender) return 0;
  const rows = await sql<Row>`
    select o.id, o.kind, o.params, o.member_id, m.first_name,
           coalesce(m.email::text, u.email::text) as email,
           m.email_opt_out_at is not null as opted_out,
           p.locale,
           coalesce(${setting('club.short_name')}, ${setting('club.name')}, c.name) as club,
           ${setting('club.color_accent')} as accent,
           ${setting('club.logo')} as logo,
           ${setting('club.email')} as reply_to,
           o.attempts
    from (select * from public.email_outbox where status = 'pending'
          order by created_at limit 200) o
    join public.members m on m.id = o.member_id
    join public.clubs c on c.id = o.club_id
    left join public.profiles p on p.id = m.user_id
    left join auth.users u on u.id = m.user_id
  `
    .execute(db)
    .then((r) => r.rows);
  if (!rows.length) return 0;

  const skip = async (ids: string[], reason: string) => {
    if (ids.length)
      await sql`update public.email_outbox set status = 'skipped', skip_reason = ${reason}
                where id = any(${ids}::uuid[])`.execute(db);
  };
  await skip(
    rows.filter((r) => !r.email).map((r) => r.id),
    'no_email',
  );
  await skip(
    rows.filter((r) => r.email && r.opted_out && r.kind !== 'payment_receipt').map((r) => r.id),
    'unsubscribed',
  );
  const send = rows.filter((r) => r.email && (!r.opted_out || r.kind === 'payment_receipt'));
  if (!send.length) return 0;

  const results = await cfg.sender.send(
    send.map((r) => {
      const unsub = r.kind === 'payment_receipt' ? null : unsubscribeUrl(r.member_id);
      const out = renderEmail(
        r.kind,
        { ...r.params, name: r.first_name },
        r.locale ?? 'sr',
        {
          club: r.club,
          accent: /^#[0-9a-f]{6}$/i.test(r.accent ?? '') ? r.accent! : '#E54E26',
          logoUrl: r.logo ? cfg.mediaUrl(r.logo) : null,
        },
        { app: cfg.appUrl, unsubscribe: unsub },
      );
      const fromName = r.club.replace(/["<>]/g, '').slice(0, 60) || PLATFORM_NAME;
      return {
        from: `${fromName} <${cfg.fromAddress}>`,
        to: r.email!,
        ...out,
        replyTo:
          r.reply_to && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.reply_to) ? r.reply_to : undefined,
        headers: unsub
          ? {
              'List-Unsubscribe': `<${unsub}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            }
          : undefined,
      };
    }),
  );
  let sent = 0;
  for (const [i, r] of send.entries()) {
    const res = results[i];
    if (res?.ok) {
      sent++;
      await sql`update public.email_outbox set status = 'sent', sent_at = now(), provider_id = ${res.id},
                attempts = attempts + 1, last_error = null where id = ${r.id}`.execute(db);
    } else {
      // Three tries (5 minutes apart), then it stays failed in the log.
      await sql`update public.email_outbox
                set attempts = attempts + 1, last_error = ${res?.error ?? 'unknown'},
                    status = case when attempts + 1 >= 3 then 'failed' else 'pending' end
                where id = ${r.id}`.execute(db);
    }
  }
  return sent;
}
