import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { removeOldestQuery } from '@tanstack/react-query-persist-client';
import type { Query } from '@tanstack/react-query';
import { Platform } from 'react-native';

/**
 * Saved data for use without internet (in the gym basement, or when the server is down): what
 * the member last saw (membership, schedule, plans, exercises, progress) is kept on the phone for
 * a week and shown at once on the next opening, then refreshed when the connection is back.
 *
 * Never saved: the live 60 s QR code (it expires) and chats. Everything is wiped on sign-out and
 * when the member switches gym (the cache is cleared, and an empty cache is saved).
 */
const KEY = 'metis.cache';
/** Raise when the shape of saved data changes, so an old copy is ignored. */
export const CACHE_BUSTER = '1';
export const CACHE_MAX_AGE = 7 * 24 * 3600_000;

const NEVER = new Set(['access-token', 'chat', 'conversations']);

export const shouldSaveQuery = (q: Query) =>
  q.state.status === 'success' && !NEVER.has(String(q.queryKey[0]));

const webStorage =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? (() => {
        try {
          return window.localStorage;
        } catch {
          return undefined;
        }
      })()
    : undefined;

/** Web (the app on the home screen) keeps it in browser storage; null where there is none. */
export const queryPersister = webStorage
  ? createSyncStoragePersister({
      storage: webStorage,
      key: KEY,
      throttleTime: 1500,
      // Storage full: drop the oldest saved screen instead of saving nothing.
      retry: removeOldestQuery,
    })
  : null;

export function forgetSavedData() {
  try {
    webStorage?.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}
