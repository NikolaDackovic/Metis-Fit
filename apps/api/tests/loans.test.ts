import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tableOrderLimiter } from '../src/modules/cafe/cafe.routes';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let reception: TestUser;
let member: TestUser;

beforeAll(async () => {
  h = await createHarness();
  reception = await h.user({ role: 'reception' });
  member = await h.user({ member: true });
});
afterAll(async () => h?.close());

describe('loans and open tabs', () => {
  it('the desk lends a towel; it shows on the member tab, the overview and in the app', async () => {
    const lent = await h.http
      .post(`/v1/admin/members/${member.memberId}/loans`)
      .set(reception.auth)
      .send({ item: '  Peškir ', note: 'plavi' });
    expect(lent.status).toBe(201);
    expect(lent.body.data.loans[0]).toMatchObject({
      item: 'Peškir',
      note: 'plavi',
      returnedAt: null,
    });
    const overview = await h.http.get('/v1/admin/loans').set(reception.auth);
    expect(
      overview.body.data.loans.some((l: { memberId: string }) => l.memberId === member.memberId),
    ).toBe(true);
    const mine = await h.http.get('/v1/me/tab').set(member.auth);
    expect(mine.body.data.loans).toHaveLength(1);
  });

  it('returned: off the open lists, kept in the member history', async () => {
    const tab = await h.http.get(`/v1/admin/members/${member.memberId}/tab`).set(reception.auth);
    const id = tab.body.data.loans[0].id;
    const back = await h.http.post(`/v1/admin/loans/${id}/return`).set(reception.auth);
    expect(back.status).toBe(200);
    expect(back.body.data.loans[0].returnedAt).toEqual(expect.any(String));
    expect((await h.http.get('/v1/me/tab').set(member.auth)).body.data.loans).toHaveLength(0);
    expect((await h.http.post(`/v1/admin/loans/${id}/return`).set(reception.auth)).status).toBe(
      404,
    );
  });

  it('an unpaid café order shows as debt until it is paid', async () => {
    tableOrderLimiter.reset();
    const menu = await h.http.get('/v1/admin/cafe/menu').set(reception.auth);
    const itemId = menu.body.data.flatMap((c: { items: Array<{ id: string }> }) => c.items)[0].id;
    const tables = await h.http.get('/v1/admin/cafe/tables').set(reception.auth);
    const order = await h.http
      .post('/v1/me/cafe/orders')
      .set(member.auth)
      .send({ tableCode: tables.body.data[0].code, items: [{ itemId, qty: 2 }] });
    expect(order.status).toBe(201);
    const tab = await h.http.get(`/v1/admin/members/${member.memberId}/tab`).set(reception.auth);
    expect(tab.body.data.unpaidOrders).toHaveLength(1);
    expect(tab.body.data.unpaidTotal).toBeGreaterThan(0);
    const overview = await h.http.get('/v1/admin/loans').set(reception.auth);
    expect(
      overview.body.data.debts.find((d: { memberId: string }) => d.memberId === member.memberId),
    ).toMatchObject({
      orders: 1,
    });
    await h.http
      .post(`/v1/admin/cafe/orders/${order.body.data.id}/pay`)
      .set(reception.auth)
      .send({ method: 'cash' });
    const after = await h.http.get(`/v1/admin/members/${member.memberId}/tab`).set(reception.auth);
    expect(after.body.data.unpaidOrders).toHaveLength(0);
  });

  it('a trainer cannot see or change tabs', async () => {
    const trainer = await h.user({ role: 'trainer' });
    expect((await h.http.get('/v1/admin/loans').set(trainer.auth)).status).toBe(403);
  });
});
