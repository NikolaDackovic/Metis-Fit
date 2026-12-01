import { expect, test } from '@playwright/test';
import { adminPage, apiAs, appPage, memberWithMembership, OWNER, tr, URLS } from './helpers';

/**
 * Sign-in and entry: the member opens the entry card in the app, the front desk reads the QR code
 * (here the scanner "types" the code into the field, as a USB scanner does) and the door opens.
 */
test('member shows the QR card, reception lets them in', async ({ browser }) => {
  const owner = await apiAs(OWNER);
  await memberWithMembership(owner);

  const app = await appPage(browser);
  const tokenResponse = app.waitForResponse(
    (r) => r.url().endsWith('/me/access-token') && r.request().method() === 'POST',
  );
  await app.getByLabel(tr('app.tabs.qr_label')).last().click();
  const { data } = (await (await tokenResponse).json()) as { data: { token: string } };
  await expect(app.getByLabel(tr('app.qr.a11y')).first()).toBeVisible();

  const admin = await adminPage(browser);
  await admin.goto(`${URLS.admin}/checkin`);
  const field = admin.getByPlaceholder(tr('admin.checkin.scan_placeholder'));
  await field.fill(data.token);
  await field.press('Enter');
  await expect(admin.getByText(tr('admin.checkin.granted')).first()).toBeVisible();
});
