import i18next, { type i18n, type InitOptions } from 'i18next';
import { baseI18nOptions, FALLBACK_LNG, normalizeLocale } from './core';
import ar from './locales/ar.json';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import it from './locales/it.json';
import ru from './locales/ru.json';
import sr from './locales/sr.json';
import zh from './locales/zh.json';

export * from './core';

/** All languages, loaded up front (admin, website, tests). The member app uses ./lazy instead. */
export const resources = {
  sr: { translation: sr },
  ru: { translation: ru },
  en: { translation: en },
  ar: { translation: ar },
  es: { translation: es },
  de: { translation: de },
  fr: { translation: fr },
  it: { translation: it },
  zh: { translation: zh },
} as const;

/** Creates an isolated i18next instance shared by admin, website and mobile (plugins added by each app). */
export async function createI18n(
  locale: string,
  extra: Partial<InitOptions> = {},
  plugins: Parameters<i18n['use']>[0][] = [],
): Promise<i18n> {
  const instance = i18next.createInstance();
  for (const plugin of plugins) instance.use(plugin);
  await instance.init({
    resources,
    lng: normalizeLocale(locale),
    fallbackLng: FALLBACK_LNG,
    ...baseI18nOptions(),
    ...extra,
  });
  return instance;
}
