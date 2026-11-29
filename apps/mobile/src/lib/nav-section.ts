import { create } from 'zustand';

/**
 * Which place of the bottom menu the person is in. Tab screens set it when they open; a screen
 * opened from there (notifications, food log, an exercise...) keeps the place it was opened from,
 * so the menu always shows where you are, also deeper inside a section.
 */
export type NavKey =
  | 'home'
  | 'training'
  | 'health'
  | 'club'
  | 'profile'
  | 'more'
  | 'coach'
  | 'schedule'
  | 'inbox'
  | 'qr';

export const NAV_ICON = 22;

const TAB: Record<string, NavKey> = {
  index: 'home',
  classes: 'training',
  health: 'health',
  club: 'club',
  more: 'more',
  coach: 'coach',
  schedule: 'schedule',
  inbox: 'inbox',
};

export const useNavSection = create<{ last: NavKey; set: (k: NavKey) => void }>((set) => ({
  last: 'home',
  set: (k) => set({ last: k }),
}));

/** Tab route name → menu place (undefined for routes that are not a place, e.g. the QR slot). */
export const tabKey = (routeName: string): NavKey | undefined => TAB[routeName];

/** The menu place for a screen outside the tabs. */
export function sectionFor(path: string, last: NavKey): NavKey {
  if (/^\/(profile|change-password|delete-account)(\/|$)/.test(path)) return 'profile';
  if (/^\/(card|scan)(\/|$)/.test(path)) return 'qr';
  return last;
}
