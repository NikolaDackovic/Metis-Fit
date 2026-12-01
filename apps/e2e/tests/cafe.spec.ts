import { expect, test } from '@playwright/test';
import { adminPage, apiAs, appPage, OWNER, tr, URLS } from './helpers';

/** Café: the member orders in the app, the bar sees the order and charges it. */
test('member orders at the café, the bar charges it', async ({ browser }) => {
  const owner = await apiAs(OWNER);
  // Arrange: an item of its own on the menu.
  const stamp = Date.now();
  const itemName = `E2E kafa ${stamp}`;
  const [category] = await owner.get<Array<{ id: string }>>('/admin/cafe/menu');
  if (!category) throw new Error('no café category');
  await owner.post('/admin/cafe/items', {
    categoryId: category.id,
    translations: { sr: { name: itemName } },
    priceAmount: 15000,
  });

  const app = await appPage(browser);
  await app.getByRole('tab', { name: tr('app.tabs.club') }).click();
  await app.getByText(tr('app.hub.cafe'), { exact: true }).first().click();
  await app
    .getByLabel(`${tr('app.cafe.add')} ${itemName}`)
    .first()
    .click();
  const placed = app.waitForResponse(
    (r) => r.url().includes('/me/cafe/orders') && r.request().method() === 'POST',
  );
  await app.getByRole('button', { name: tr('app.cafe.order') }).click();
  const order = ((await (await placed).json()) as { data: { number: number } }).data;
  await expect(app.getByText(`#${order.number}`).first()).toBeVisible();

  const admin = await adminPage(browser);
  await admin.goto(`${URLS.admin}/cafe`);
  const card = admin
    .locator('div')
    .filter({ hasText: `#${order.number}` })
    .filter({ hasText: itemName })
    .filter({ has: admin.getByRole('button', { name: tr('admin.cafe.charge') }) })
    .last();
  await card.getByRole('button', { name: tr('admin.cafe.charge') }).click();
  await expect(
    admin
      .locator('div')
      .filter({ hasText: `#${order.number}` })
      .filter({ has: admin.getByText(tr('admin.cafe.paid'), { exact: true }) })
      .last(),
  ).toBeVisible();
});
