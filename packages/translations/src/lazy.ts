import i18next, { type i18n, type InitOptions } from 'i18next';
import { baseI18nOptions, FALLBACK_LNG, normalizeLocale, type SupportedLocale } from './core';

export * from './core';

/**
 * Member app: each language is a separate file fetched when needed, so a phone downloads only the
 * language in use (and the one it falls back to), not all nine.
 */
const LOADERS: Record<SupportedLocale, () => Promise<{ default: Record<string, unknown> }>> = {
  sr: () => import('./locales/sr.json'),
  en: () => import('./locales/en.json'),
  ru: () => import('./locales/ru.json'),
  ar: () => import('./locales/ar.json'),
  es: () => import('./locales/es.json'),
  de: () => import('./locales/de.json'),
  fr: () => import('./locales/fr.json'),
  it: () => import('./locales/it.json'),
  zh: () => import('./locales/zh.json'),
};

const needed = (lng: SupportedLocale) => [
  lng,
  ...(FALLBACK_LNG[lng] ?? FALLBACK_LNG.default ?? []),
];

/** Makes sure `lng` and its fallback are loaded into the instance (call before changeLanguage). */
export async function loadLocale(instance: i18n, locale: string) {
  const lng = normalizeLocale(locale);
  await Promise.all(
    needed(lng)
      .filter((l) => !instance.hasResourceBundle(l, 'translation'))
      .map(async (l) => {
        const mod = await LOADERS[l]();
        instance.addResourceBundle(l, 'translation', mod.default, true, true);
      }),
  );
}

/** Like createI18n, but loads only the languages in use. */
export async function createLazyI18n(
  locale: string,
  extra: Partial<InitOptions> = {},
  plugins: Parameters<i18n['use']>[0][] = [],
): Promise<i18n> {
  const lng = normalizeLocale(locale);
  const instance = i18next.createInstance();
  for (const plugin of plugins) instance.use(plugin);
  const resources: Record<string, { translation: Record<string, unknown> }> = {};
  await Promise.all(
    needed(lng).map(async (l) => {
      resources[l] = { translation: (await LOADERS[l]()).default };
    }),
  );
  await instance.init({
    resources,
    partialBundledLanguages: true,
    lng,
    fallbackLng: FALLBACK_LNG,
    ...baseI18nOptions(),
    ...extra,
  });
  return instance;
}
