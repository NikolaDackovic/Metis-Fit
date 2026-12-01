import { expect, test } from '@playwright/test';
import { adminPage, apiAs, OWNER, tr, URLS } from './helpers';

/** The front desk records a payment on a member; it shows in payments and a receipt is queued. */
test('reception records a payment', async ({ browser }) => {
  const owner = await apiAs(OWNER);
  const stamp = Date.now();
  const member = await owner.post<{ id: string }>('/admin/members', {
    firstName: 'Uplata',
    lastName: `E2E${stamp}`,
    email: `uplata.${stamp}@example.com`,
  });

  const admin = await adminPage(browser);
  await admin.goto(`${URLS.admin}/members/${member.id}`);
  await admin.getByRole('button', { name: tr('admin.payments.record') }).click();
  const dialog = admin.getByRole('dialog');
  await dialog.getByLabel(tr('admin.fields.amount_rsd')).fill('2500');
  await dialog.getByRole('button', { name: tr('common.save') }).click();
  await expect(admin.getByText(tr('admin.payments.recorded')).first()).toBeVisible();

  const payments = await owner.get<Array<{ memberId: string; amount: number; status: string }>>(
    `/admin/payments?memberId=${member.id}`,
  );
  expect(payments).toEqual([
    expect.objectContaining({ memberId: member.id, amount: 250000, status: 'recorded' }),
  ]);
  // The receipt email is queued for the member (sent when the server has an email provider).
  await expect
    .poll(async () => {
      const s = await owner.get<{ recent: Array<{ kind: string; memberName: string }> }>(
        '/admin/email-settings',
      );
      return s.recent.some(
        (r) => r.kind === 'payment_receipt' && r.memberName.endsWith(`E2E${stamp}`),
      );
    })
    .toBe(true);
});
