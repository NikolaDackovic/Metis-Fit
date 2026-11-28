import { API_URL } from './api';

let sent = 0;
const seen = new Set<string>();

/**
 * Tells the platform owner that a page crashed (Platform > Errors). Only the error text, where it
 * happened (path without query) and the browser are sent. At most 5 different errors per tab.
 */
export function reportCrash(error: unknown) {
  if (import.meta.env.DEV || sent >= 5) return;
  const e = error instanceof Error ? error : new Error(String(error));
  const message = (e.message || 'Unknown error').slice(0, 500);
  if (seen.has(message) || /ResizeObserver loop|^Script error.?$/.test(message)) return;
  seen.add(message);
  sent += 1;
  void fetch(`${API_URL}/public/client-errors`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      app: 'admin',
      message,
      stack: e.stack?.slice(0, 4000),
      path: window.location.pathname.slice(0, 300),
      release: 'web',
    }),
  }).catch(() => undefined);
}

/** Errors outside React (event handlers, promises) are reported too. */
export function watchGlobalErrors() {
  window.addEventListener('error', (ev) => reportCrash(ev.error ?? ev.message));
  window.addEventListener('unhandledrejection', (ev) => reportCrash(ev.reason));
}
