/*
 * Metis Fit service worker.
 * 1) Keeps the app on the phone so it opens without internet (gym basement, system down):
 *    the app files are saved at install, pages fall back to the saved app, images from the API
 *    are kept once seen. The member's data is saved by the app itself (lib/query-cache).
 * 2) Shows push notifications and opens the right screen when tapped.
 * The build (scripts/sw-precache.cjs) fills in VERSION and PRECACHE.
 */
const VERSION = 'dev';
const PRECACHE = [];

const SHELL = 'metis-shell-' + VERSION;
const MEDIA = 'metis-media-v1';
const MEDIA_MAX = 200;
const PAGE_TIMEOUT_MS = 3500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      // One by one: a single missing file must not stop the rest from being saved.
      .then((c) =>
        Promise.all([
          savePage(c),
          ...PRECACHE.map((u) => c.add(u).catch(() => undefined)),
        ]),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('metis-shell-') && k !== SHELL)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const isMedia = (url) => /\/media\//.test(url.pathname) && url.origin !== self.location.origin;

async function trimMedia() {
  const c = await caches.open(MEDIA);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MEDIA_MAX))) await c.delete(k);
}

/**
 * Every address of the app is the same page (index.html). It is saved under "/" as a plain
 * response: a redirected one (e.g. /index.html -> /) may not be used to answer a page request.
 */
const PAGE_KEY = '/';
const plain = async (res) =>
  new Response(await res.blob(), { status: 200, headers: res.headers });

async function savePage(c) {
  try {
    const res = await fetch(PAGE_KEY, { cache: 'no-cache' });
    if (res.ok) await c.put(PAGE_KEY, await plain(res));
  } catch {
    /* saved on the next page load */
  }
}

/** Pages: the newest app when online (fast enough), otherwise the saved one. */
async function page(request) {
  const c = await caches.open(SHELL);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), PAGE_TIMEOUT_MS)),
    ]);
    if (!res.ok) return res;
    const clean = await plain(res);
    await c.put(PAGE_KEY, clean.clone());
    return clean;
  } catch {
    return (await c.match(PAGE_KEY)) || Response.error();
  }
}

/** App files (names carry a content hash, so they never change): saved copy first. */
async function appFile(request) {
  const c = await caches.open(SHELL);
  const hit = await c.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) c.put(request, res.clone());
  return res;
}

/** Images from the API (logos, exercises, trainers): saved copy first, kept up to MEDIA_MAX. */
async function media(request) {
  const c = await caches.open(MEDIA);
  const hit = await c.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    await c.put(request, res.clone());
    void trimMedia();
  }
  return res;
}

/** Other files of this site (icons, manifest): network, saved copy without internet. */
async function other(request) {
  const c = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    if (res.ok) c.put(request, res.clone());
    return res;
  } catch {
    return (await c.match(request)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(page(req));
    return;
  }
  if (isMedia(url)) {
    event.respondWith(media(req));
    return;
  }
  if (url.origin !== self.location.origin) return; // API data: handled by the app
  if (url.pathname === '/sw.js') return;
  if (url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/')) {
    event.respondWith(appFile(req));
    return;
  }
  event.respondWith(other(req));
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Metis Fit', body: event.data ? event.data.text() : '' };
  }
  const link =
    typeof data.link === 'string' && data.link.startsWith('/') ? data.link : '/notifications';
  event.waitUntil(
    self.registration.showNotification(data.title || 'Metis Fit', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.id || undefined,
      data: { link },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || '/notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ('focus' in w) {
          w.navigate(link).catch(() => undefined);
          return w.focus();
        }
      }
      return self.clients.openWindow(link);
    }),
  );
});
