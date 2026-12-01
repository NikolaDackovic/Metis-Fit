import { expect, test } from '@playwright/test';
import { apiAs, appPage, memberWithMembership, OWNER, tr } from './helpers';

/** Booking a group class in the app; the gym sees the booking on the class. */
test('member books a group class', async ({ browser }) => {
  const owner = await apiAs(OWNER);
  const member = await memberWithMembership(owner);
  // Arrange: a class type of its own (easy to find) and one class tomorrow morning.
  const stamp = Date.now();
  const name = `E2E trening ${stamp}`;
  const type = await owner.post<{ id: string }>('/admin/class-types', {
    key: `e2e_${stamp}`,
    zone: 'gym',
    color: '#E54E26',
    defaultDurationMin: 45,
    defaultCapacity: 8,
    translations: { sr: { name } },
  });
  const tomorrow = new Date(Date.now() + 24 * 3600_000);
  const day = tomorrow.toISOString().slice(0, 10);
  const cls = await owner.post<{ id: string }>('/admin/classes', {
    classTypeId: type.id,
    startsAt: `${day}T09:00:00Z`,
    durationMin: 45,
    capacity: 8,
  });

  const app = await appPage(browser);
  await app.getByRole('tab', { name: tr('app.tabs.training') }).click();
  await app.getByRole('tab', { name: tr('app.training.segments.classes') }).click();
  const dayLabel = new Intl.DateTimeFormat('sr-Latn-RS', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Belgrade',
  }).format(new Date(`${day}T12:00:00Z`));
  await app.getByRole('tab', { name: dayLabel }).click();

  const card = app
    .locator('div')
    .filter({ hasText: name })
    .filter({ has: app.getByRole('button', { name: tr('app.classes.book') }) })
    .last();
  await card.getByRole('button', { name: tr('app.classes.book') }).click();
  await expect(
    app
      .locator('div')
      .filter({ hasText: name })
      .filter({ has: app.getByText(tr('app.classes.booked'), { exact: true }) })
      .last(),
  ).toBeVisible();

  // The gym sees it on the class list, booked from the app.
  const roster = await owner.get<{
    entries: Array<{ memberId: string; status: string; source: string }>;
  }>(`/admin/classes/${cls.id}/roster`);
  expect(roster.entries).toEqual([
    expect.objectContaining({ memberId: member.id, status: 'confirmed', source: 'app' }),
  ]);
});
