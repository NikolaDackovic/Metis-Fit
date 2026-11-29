import type { Kysely } from 'kysely';
import type { DB } from '@grit/database';
import type { ContentLang } from '@grit/validation';
import { contentLocalesOf } from '../modules/club/club.service';
import { clubContext } from './club-context';

/**
 * The language the app asked for in this request, before it was narrowed to the gym's content
 * languages. Platform texts written in every language (exercise and muscle names) use this one,
 * so a German member sees German exercise names inside a plan the gym wrote in Serbian.
 */
export const appLocale = (fallback: string): string =>
  clubContext.getStore()?.appLocale ?? fallback;

/**
 * A gym writes its own texts (plans, classes, services, café...) in the languages it chose.
 * A member reading in another language gets English if the gym writes English, else Serbian.
 * The choice is cached for a minute per gym.
 */
const cache = new Map<string, { at: number; locales: ContentLang[] }>();

export async function gymContentLocale(
  db: Kysely<DB>,
  clubId: string,
  wanted: ContentLang,
): Promise<ContentLang> {
  let hit = cache.get(clubId);
  if (!hit || Date.now() - hit.at > 60_000) {
    const row = await db
      .selectFrom('settings')
      .select('value')
      .where('club_id', '=', clubId)
      .where('key', '=', 'club.content_locales')
      .executeTakeFirst();
    hit = { at: Date.now(), locales: contentLocalesOf(row?.value) };
    cache.set(clubId, hit);
  }
  if (hit.locales.includes(wanted)) return wanted;
  return hit.locales.includes('en') ? 'en' : 'sr';
}

/** After the gym changes its languages, the next request sees it at once. */
export const forgetGymContentLocales = (clubId: string) => cache.delete(clubId);
