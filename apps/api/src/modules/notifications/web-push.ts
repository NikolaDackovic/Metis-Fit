import { createHash } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import type { Logger } from 'pino';
import webpush from 'web-push';
import type { DB } from '@grit/database';
import type { PushMessage, PushResult, PushSender } from './push';

/**
 * Web push for the app on the web (added to a phone's home screen, or open in a browser).
 * The VAPID key pair is made once by the server and kept in the database (app_secrets), so a new
 * deployment needs no setup. Messages go only to the browser vendors' push services.
 */
export interface WebPushKeys {
  publicKey: string;
  privateKey: string;
}

const SUBJECT = 'https://fit.metis.rs';
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^web\.push\.apple\.com$/,
  /(^|\.)push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
];

/** Only real push services are accepted, so the server never posts to an arbitrary address. */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

/** The push_tokens key for a web subscription. */
export const webToken = (endpoint: string) =>
  `web:${createHash('sha256').update(endpoint).digest('hex').slice(0, 48)}`;

/** Reads the key pair, creating it the first time (safe if two instances start together). */
export async function loadWebPushKeys(db: Kysely<DB>): Promise<WebPushKeys> {
  const read = () =>
    db
      .selectFrom('app_secrets')
      .select(['key', 'value'])
      .where('key', 'in', ['vapid_public', 'vapid_private'])
      .execute();
  let rows = await read();
  if (rows.length < 2) {
    const k = webpush.generateVAPIDKeys();
    await sql`insert into public.app_secrets (key, value)
              values ('vapid_public', ${k.publicKey}), ('vapid_private', ${k.privateKey})
              on conflict (key) do nothing`.execute(db);
    rows = await read();
  }
  const get = (key: string) => rows.find((r) => r.key === key)!.value;
  return { publicKey: get('vapid_public'), privateKey: get('vapid_private') };
}

export function createWebPushSender(db: Kysely<DB>, keys: WebPushKeys, logger: Logger): PushSender {
  return {
    async send(messages: PushMessage[]) {
      const tokens = [...new Set(messages.map((m) => m.to))];
      const subs = tokens.length
        ? await db
            .selectFrom('web_push_subscriptions')
            .selectAll()
            .where('token', 'in', tokens)
            .execute()
        : [];
      const byToken = new Map(subs.map((s) => [s.token, s]));
      return Promise.all(
        messages.map(async (m): Promise<PushResult> => {
          const s = byToken.get(m.to);
          if (!s) return 'unregistered';
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({
                title: m.title,
                body: m.body,
                link: m.data.link,
                id: m.data.notificationId,
              }),
              {
                TTL: 12 * 3600,
                vapidDetails: { subject: SUBJECT, ...keys },
              },
            );
            return 'ok';
          } catch (err) {
            const status = (err as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) return 'unregistered';
            logger.warn({ status }, 'web push failed');
            return 'failed';
          }
        }),
      );
    },
  };
}

/** Web tokens go to web push, the rest to the app stores' sender (if any). */
export function combineSenders(web: PushSender, other: PushSender | null): PushSender {
  return {
    async send(messages) {
      const out: PushResult[] = new Array(messages.length);
      const webIdx: number[] = [];
      const otherIdx: number[] = [];
      messages.forEach((m, i) => (m.to.startsWith('web:') ? webIdx : otherIdx).push(i));
      const [w, o] = await Promise.all([
        web.send(webIdx.map((i) => messages[i]!)),
        other
          ? other.send(otherIdx.map((i) => messages[i]!))
          : Promise.resolve(otherIdx.map((): PushResult => 'failed')),
      ]);
      webIdx.forEach((i, j) => (out[i] = w[j]!));
      otherIdx.forEach((i, j) => (out[i] = o[j]!));
      return out;
    },
  };
}
