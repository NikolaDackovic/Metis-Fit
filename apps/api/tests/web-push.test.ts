import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  combineSenders,
  isPushEndpoint,
  loadWebPushKeys,
  webToken,
} from '../src/modules/notifications/web-push';
import { deliverPending, type PushSender } from '../src/modules/notifications/push';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let u: TestUser;
const endpoint = 'https://web.push.apple.com/QGz-abc123';
const keys = { p256dh: 'BPx'.padEnd(87, 'a'), auth: 'abcdefghijklmnopqrstuv' };

beforeAll(async () => {
  h = await createHarness();
  u = await h.user({ member: true });
});
afterAll(async () => h?.close());

describe('web push', () => {
  it('accepts only real push services', () => {
    expect(isPushEndpoint(endpoint)).toBe(true);
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushEndpoint('https://evil.example.com/push')).toBe(false);
    expect(isPushEndpoint('http://web.push.apple.com/x')).toBe(false);
    expect(isPushEndpoint('https://push.apple.com.evil.com/x')).toBe(false);
  });

  it('subscribes a phone, which then counts as a device, and unsubscribes it', async () => {
    const res = await h.http.post('/v1/me/push-web').set(u.auth).send({ endpoint, keys });
    expect(res.status).toBe(200);
    const token = webToken(endpoint);
    const t = await h.db
      .selectFrom('push_tokens')
      .selectAll()
      .where('token', '=', token)
      .executeTakeFirst();
    expect(t).toMatchObject({ user_id: u.userId, platform: 'web' });
    const s = await h.db
      .selectFrom('web_push_subscriptions')
      .selectAll()
      .where('token', '=', token)
      .executeTakeFirst();
    expect(s).toMatchObject({ endpoint, ...keys });

    await h.http.post('/v1/me/push-web/remove').set(u.auth).send({ endpoint });
    const gone = await h.db
      .selectFrom('web_push_subscriptions')
      .selectAll()
      .where('token', '=', token)
      .execute();
    expect(gone).toHaveLength(0);
  });

  it('refuses an address that is not a push service', async () => {
    const res = await h.http
      .post('/v1/me/push-web')
      .set(u.auth)
      .send({ endpoint: 'https://example.com/hook', keys });
    expect(res.status).toBe(400);
  });

  it('creates the key pair once and reuses it', async () => {
    const a = await loadWebPushKeys(h.db);
    const b = await loadWebPushKeys(h.db);
    expect(a.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    expect(b).toEqual(a);
  });

  it('routes web tokens to web push and the rest to the other sender', async () => {
    const seen: string[] = [];
    const fake = (tag: string): PushSender => ({
      send: async (ms) => ms.map((m) => (seen.push(`${tag}:${m.to}`), 'ok' as const)),
    });
    const msg = (to: string) => ({
      to,
      title: 't',
      body: 'b',
      data: { notificationId: '1', link: null },
    });
    const out = await combineSenders(fake('web'), fake('expo')).send([
      msg('ExponentPushToken[x]'),
      msg('web:abc'),
    ]);
    expect(out).toEqual(['ok', 'ok']);
    expect(seen.sort()).toEqual(['expo:ExponentPushToken[x]', 'web:web:abc']);
    const noOther = await combineSenders(fake('web'), null).send([msg('ExponentPushToken[y]')]);
    expect(noOther).toEqual(['failed']);
  });

  it('two deliveries at the same time send each notification once', async () => {
    const v = await h.user();
    await h.db
      .insertInto('push_tokens')
      .values({ token: 'web:dup-test', user_id: v.userId, platform: 'web' })
      .execute();
    await h.db
      .insertInto('notifications')
      .values({
        user_id: v.userId,
        kind: 'message',
        category: 'club',
        params: JSON.stringify({ name: 'A', preview: 'hi' }),
        push_status: 'pending',
      } as never)
      .execute();
    let sent = 0;
    const slow: PushSender = {
      send: async (ms) => {
        await new Promise((r) => setTimeout(r, 50));
        sent += ms.filter((m) => m.to === 'web:dup-test').length;
        return ms.map(() => 'ok' as const);
      },
    };
    await Promise.all([deliverPending(h.db, slow), deliverPending(h.db, slow)]);
    expect(sent).toBe(1);
  });
});
