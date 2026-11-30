import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { api } from './api';
import { BRAND_KEY } from './brand-boot';
import { selectClub } from './club-select';
import { clearOfflinePass } from './offline-pass';
import { forgetSavedData } from './query-cache';
import type { ClubInfo } from './queries';

const colorOf = (v: unknown) =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined;

/**
 * Switches the gym the app works in, all at once: the new gym's colors are saved first, the
 * previous gym's saved screens (offline copy) and its spare entry code are removed, and the app
 * restarts once, already in the new gym's look with its own data. Without this the restored
 * offline copy showed the old gym (its texts, plans and colors) after the switch.
 */
export async function switchGym(slug: string | null, then: '/' | '/join' = '/'): Promise<void> {
  await selectClub(slug);
  // Colors of the new gym (the request already goes to it); defaults when it has none.
  const info = await api.get<ClubInfo>('/public/club').catch(() => null);
  const brand = JSON.stringify({
    accent: colorOf(info?.info.color_accent),
    background: colorOf(info?.info.color_background),
  });
  try {
    if (Platform.OS === 'web') window.localStorage.setItem(BRAND_KEY, brand);
    else SecureStore.setItem(BRAND_KEY, brand);
  } catch {
    /* default colors on the next start */
  }
  forgetSavedData();
  await clearOfflinePass();
  if (Platform.OS === 'web') {
    // A fresh start (no old screens in the history), on Home or straight to joining.
    window.location.replace(then);
    return;
  }
  const { reloadAppAsync } = await import('expo');
  await reloadAppAsync('gym');
}
