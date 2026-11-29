import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness, type TestUser } from './harness';

let h: Harness;
let manager: TestUser;

const profile = {
  name: 'GRIT Fitness Center',
  shortName: 'GRIT',
  tagline: { sr: 'Više od teretane', de: 'Mehr als ein Studio' },
};
const menuName = async (locale: string, id: string) => {
  const r = await h.http.get(`/v1/public/cafe/menu?locale=${locale}`);
  const items = r.body.data.categories.flatMap(
    (c: { items: Array<{ id: string; name: string }> }) => c.items,
  );
  return items.find((i: { id: string }) => i.id === id)?.name;
};

beforeAll(async () => {
  h = await createHarness();
  manager = await h.user({ role: 'manager', aal: 'aal2' });
});
afterAll(async () => h?.close());

describe('gym content in every app language', () => {
  it('the gym picks its languages; Serbian is always one of them', async () => {
    const r = await h.http
      .put('/v1/admin/club')
      .set(manager.auth)
      .send({ ...profile, contentLocales: ['de', 'it'] });
    expect(r.status).toBe(200);
    expect(r.body.data.profile.contentLocales).toEqual(['sr', 'de', 'it']);
    expect(r.body.data.profile.tagline).toMatchObject({ de: 'Mehr als ein Studio' });
  });

  it('members read the gym language, else English (if written), else Serbian', async () => {
    const menu = await h.http.get('/v1/admin/cafe/menu').set(manager.auth);
    const categoryId = menu.body.data[0].id;
    const item = await h.http
      .post('/v1/admin/cafe/items')
      .set(manager.auth)
      .send({
        categoryId,
        priceAmount: 20000,
        translations: { sr: { name: 'Kafa' }, de: { name: 'Kaffee' }, en: { name: 'Coffee' } },
      });
    expect(item.status).toBe(201);
    // The answer is the whole menu: find the new item by its German name.
    const id = item.body.data
      .flatMap(
        (c: { items: Array<{ id: string; translations: Record<string, { name: string }> }> }) =>
          c.items,
      )
      .find(
        (i: { translations: Record<string, { name: string }> }) =>
          i.translations.de?.name === 'Kaffee',
      ).id;
    expect(await menuName('de', id)).toBe('Kaffee');
    // French is not one of the gym's languages and neither is English: Serbian.
    expect(await menuName('fr', id)).toBe('Kafa');
    await h.http
      .put('/v1/admin/club')
      .set(manager.auth)
      .send({ ...profile, contentLocales: ['de', 'en'] });
    expect(await menuName('fr', id)).toBe('Coffee');
    expect(await menuName('sr', id)).toBe('Kafa');
  });
});
