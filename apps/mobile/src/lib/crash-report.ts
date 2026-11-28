import { Platform } from 'react-native';
import { API_URL } from './api';

let sent = 0;
const seen = new Set<string>();

/**
 * Tells the platform owner that a screen crashed (admin: Platform > Errors). Only the error text,
 * the screen path (no query) and the browser are sent. At most 5 different errors per session.
 */
export function reportCrash(error: unknown) {
  if (__DEV__ || sent >= 5) return;
  const e = error instanceof Error ? error : new Error(String(error));
  const message = (e.message || 'Unknown error').slice(0, 500);
  if (seen.has(message) || /ResizeObserver loop|^Script error.?$/.test(message)) return;
  seen.add(message);
  sent += 1;
  const path =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : Platform.OS;
  void fetch(`${API_URL}/public/client-errors`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      app: 'member',
      message,
      stack: e.stack?.slice(0, 4000),
      path: path.slice(0, 300),
      release: Platform.OS,
    }),
  }).catch(() => undefined);
}

/** Web: errors outside React (event handlers, promises) are reported too. */
export function watchGlobalErrors() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  window.addEventListener('error', (ev) => reportCrash(ev.error ?? ev.message));
  window.addEventListener('unhandledrejection', (ev) => reportCrash(ev.reason));
}
