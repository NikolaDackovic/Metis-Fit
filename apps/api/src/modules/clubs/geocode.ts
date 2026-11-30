import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';

/**
 * Coordinates for a gym's public address (OpenStreetMap Nominatim, free, no key). Only the gym's
 * address leaves the server, with a generic client name as their usage policy asks. Results are
 * kept on the club row, so each address is looked up once; failures wait a day before a retry.
 */
const UA = 'MetisFit/1.0 (+https://fit.metis.rs)';
let last = 0;

async function lookup(q: string): Promise<{ lat: number; lng: number } | null> {
  // At most one request per second (Nominatim usage policy).
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: { 'user-agent': UA, 'accept-language': 'sr,en' },
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => [])) as Array<{ lat: string; lon: string }>;
  const r = rows[0];
  return r ? { lat: Number(r.lat), lng: Number(r.lon) } : null;
}

/** Finds missing coordinates for a few gyms (keeps a directory request quick). */
export async function geocodeMissing(
  db: Kysely<DB>,
  clubs: Array<{ id: string; name: string; city: string | null; address: string | null }>,
  max = 2,
) {
  if (process.env.NODE_ENV === 'test') return;
  for (const c of clubs.slice(0, max)) {
    const where = [c.address, c.city, 'Srbija'].filter(Boolean).join(', ');
    // The address alone; the city with the gym's name when there is no street.
    const found = (c.address && (await lookup(where))) || (await lookup(`${c.name}, ${where}`));
    await sql`update public.clubs set lat = ${found?.lat ?? null}, lng = ${found?.lng ?? null},
              geocoded_at = now() where id = ${c.id}`.execute(db);
  }
}
