import { Platform } from 'react-native';

/**
 * Web: registers the service worker (public/sw.js), which keeps the app itself on the phone so it
 * opens without internet (with the data saved by lib/query-cache). Same worker as web push.
 * Not in local development, where files change all the time.
 */
export function registerOfflineApp() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  if (location.hostname === 'localhost' && !location.search.includes('sw=1')) return;
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
