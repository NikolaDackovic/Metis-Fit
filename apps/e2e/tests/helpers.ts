import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Browser, type Page } from '@playwright/test';

/**
 * Shared pieces for the end-to-end tests. They run against a local stack started with DEV login
 * (the API refuses it outside development), so the dev accounts sign in without a password:
 * vlasnik@grit.local (owner, admin) and clan@grit.local (member, app). Data a test needs is set up
 * through the API first ("arrange"), and the flow itself is done in the browser like a person.
 */
export const URLS = {
  api: process.env.E2E_API_URL ?? 'http://localhost:4000/v1',
  admin: process.env.E2E_ADMIN_URL ?? 'http://localhost:5180',
  app: process.env.E2E_APP_URL ?? 'http://localhost:8081',
};
export const OWNER = 'vlasnik@grit.local';
export const MEMBER = 'clan@grit.local';

// ── Texts (Serbian, the default language) so a reworded label does not break a test ──
const here = path.dirname(fileURLToPath(import.meta.url));
const sr = JSON.parse(
  readFileSync(path.join(here, '../../../packages/translations/src/locales/sr.json'), 'utf8'),
) as Record<string, unknown>;
export function tr(key: string, values: Record<string, string | number> = {}): string {
  const v = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], sr);
  if (typeof v !== 'string') throw new Error(`missing text ${key}`);
  return v.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => String(values[k] ?? ''));
}

// ── API (arrange) ──────────────────────────────────────────────────────────────
export interface Api {
  token: string;
  get<T>(p: string): Promise<T>;
  post<T>(p: string, body?: unknown): Promise<T>;
}
export async function apiAs(email: string): Promise<Api> {
  const res = await fetch(`${URLS.api}/dev/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  expect(res.ok, `dev login ${email}`).toBeTruthy();
  const token = ((await res.json()) as { data: { accessToken: string } }).data.accessToken;
  const call = async <T>(method: string, p: string, body?: unknown): Promise<T> => {
    const r = await fetch(`${URLS.api}${p}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await r.json().catch(() => ({}))) as { data: T; error?: unknown };
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(json.error)}`);
    return json.data;
  };
  return {
    token,
    get: (p) => call('GET', p),
    post: (p, b) => call('POST', p, b ?? {}),
  };
}

const today = () => new Date().toISOString().slice(0, 10);

/** The dev member, with a current membership (the seeded one may have ended on an old database). */
export async function memberWithMembership(owner: Api) {
  const found = await owner.get<Array<{ id: string; email: string | null }>>(
    `/admin/members?q=${encodeURIComponent(MEMBER)}`,
  );
  const member = found.find((m) => m.email === MEMBER);
  if (!member) throw new Error('dev member missing (run db:dev)');
  const list = await owner.get<Array<{ state: string; startDate: string; endDate: string | null }>>(
    `/admin/members/${member.id}/memberships`,
  );
  const current = list.some(
    (m) => m.state === 'active' && m.startDate <= today() && (!m.endDate || m.endDate >= today()),
  );
  if (!current) {
    const plans = await owner.get<
      Array<{
        id: string;
        durationDays: number | null;
        translations: Record<string, { name: string }>;
      }>
    >('/admin/plans');
    // The seeded monthly gym membership (gym zone, no visit limit).
    const plan =
      plans.find((p) => p.translations.sr?.name === 'Teretana - mesečna') ??
      plans.find((p) => p.durationDays);
    if (!plan) throw new Error('no membership plan');
    await owner.post(`/admin/members/${member.id}/memberships`, { planId: plan.id });
  }
  return member;
}

// ── Browser (act) ──────────────────────────────────────────────────────────────
/** Admin as the dev owner (the dev sign-in is one button). */
export async function adminPage(browser: Browser, width = 1366): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'sr-RS' });
  const page = await ctx.newPage();
  await page.goto(URLS.admin);
  await page.getByRole('button', { name: tr('admin.login.submit') }).click();
  // The dev owner is also the platform owner, so the first stop may be the platform overview.
  await expect(
    page
      .getByRole('link', { name: tr('admin.nav.members') })
      .or(page.getByRole('link', { name: tr('admin.pf.nav.gyms') }))
      .first(),
  ).toBeVisible();
  return page;
}

/** Member app (iPhone 13 mini size) as the dev member; skips the first-run guide. */
export async function appPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: 'sr-RS',
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  await page.goto(URLS.app);
  await page.getByRole('button', { name: tr('admin.login.submit') }).click();
  const skip = page.getByRole('button', { name: tr('app.guide.skip') });
  await expect(skip.or(page.getByRole('tab').first())).toBeVisible({ timeout: 20_000 });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByRole('tab').first()).toBeVisible({ timeout: 20_000 });
  return page;
}
