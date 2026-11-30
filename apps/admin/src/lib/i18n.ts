import {
  INTL_LOCALE,
  isRtl,
  normalizeLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '@grit/translations/core';
// Only the language in use (and its fallback) is downloaded, not all of them.
import { createLazyI18n, loadLocale } from '@grit/translations/lazy';
import type { i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

const KEY = 'grit.admin.locale';

/** Admin languages: Arabic is switched off for now (the admin is not translated into it yet). */
export const ADMIN_LOCALES = SUPPORTED_LOCALES.filter((l) => l !== 'ar');

function storedLocale(): string {
  let l: string;
  try {
    l = localStorage.getItem(KEY) ?? navigator.language;
  } catch {
    return 'sr';
  }
  return (ADMIN_LOCALES as readonly string[]).includes(l.toLowerCase().slice(0, 2)) ? l : 'sr';
}

export async function setupI18n(): Promise<i18n> {
  const instance = await createLazyI18n(storedLocale(), {}, [initReactI18next]);
  applyDocumentLocale(instance.language);
  return instance;
}

export function applyDocumentLocale(lng: string) {
  document.documentElement.lang = lng;
  document.documentElement.dir = isRtl(lng) ? 'rtl' : 'ltr';
}

export async function changeLocale(instance: i18n, lng: SupportedLocale) {
  await loadLocale(instance, lng);
  await instance.changeLanguage(lng);
  applyDocumentLocale(lng);
  try {
    localStorage.setItem(KEY, lng);
  } catch {
    /* preference not persisted */
  }
}

export const intlLocale = (lng: string) => INTL_LOCALE[normalizeLocale(lng)];
