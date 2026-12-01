import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let platform: TestUser;
let member: TestUser;

beforeAll(async () => {
  h = await createHarness();
  platform = await h.user({ aal: 'aal2' });
  member = await h.user({ member: true });
  await h.db.insertInto('platform_admins').values({ user_id: platform.userId }).execute();
});
afterAll(async () => h?.close());

describe('client crash reports', () => {
  it('accepts a report without signing in and keeps only the path of the page', async () => {
    const res = await h.http
      .post('/v1/public/client-errors')
      .set('user-agent', 'TestBrowser/1.0')
      .send({
        app: 'member',
        message: 'x'.repeat(900),
        stack: 'at Home (index.js:1:1)',
        path: '/reset?token=secret#access_token=abc',
        release: 'web',
      });
    expect(res.status).toBe(201);
    const row = await h.db
      .selectFrom('client_errors')
      .selectAll()
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow();
    expect(row.path).toBe('/reset');
    expect(row.message).toHaveLength(500);
    expect(row.user_agent).toBe('TestBrowser/1.0');
  });

  it('rejects an unknown app', async () => {
    const res = await h.http.post('/v1/public/client-errors').send({ app: 'x', message: 'm' });
    expect(res.status).toBe(400);
  });

  it('is listed for the platform owner only', async () => {
    const list = await h.http.get('/v1/platform/client-errors').set(platform.auth);
    expect(list.status).toBe(200);
    expect(list.body.data[0]).toMatchObject({ app: 'member', path: '/reset' });
    const denied = await h.http.get('/v1/platform/client-errors').set(member.auth);
    expect(denied.status).toBe(403);
  });
});
