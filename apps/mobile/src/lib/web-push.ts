import { Platform } from 'react-native';
import { api } from './api';

/**
 * Push on the web: the app added to a phone's home screen (iPhone: iOS 16.4 or newer) or open in
 * a browser. The browser asks for permission once; the subscription is sent to the API.
 */
export type WebPushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const standalone = () =>
  isWeb &&
  (window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
const isIos = () => isWeb && /iPhone|iPad|iPod/.test(navigator.userAgent);
const supported = () =>
  isWeb && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function registration() {
  return navigator.serviceWorker.register('/sw.js');
}

export async function webPushState(): Promise<WebPushState> {
  if (!isWeb) return 'unsupported';
  // iPhone allows push only for apps added to the home screen.
  if (isIos() && !standalone()) return 'install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

const toKey = (b64: string) => {
  const s = atob(
    (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'),
  );
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Must run from a tap (iPhone shows the permission question only then). */
export async function enableWebPush(): Promise<WebPushState> {
  if (!supported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const { key } = await api.get<{ key: string | null }>('/public/push-key');
  if (!key) return 'unsupported';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }));
  await api.post('/me/push-web', sub.toJSON());
  return 'on';
}

export async function disableWebPush(): Promise<void> {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api.post('/me/push-web/remove', { endpoint: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}

/**
 * At sign-in: keep the service worker current and tell the API this phone belongs to the account
 * now signed in (when push was already allowed). Quiet if anything is missing.
 */
export async function refreshWebPush(): Promise<void> {
  try {
    if (!supported()) return;
    const reg = await registration();
    if (Notification.permission !== 'granted') return;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await api.post('/me/push-web', sub.toJSON());
  } catch {
    /* push stays off; the inbox still works */
  }
}

/** On sign-out: this phone stops receiving the previous account's notifications. */
export async function forgetWebPush(): Promise<void> {
  try {
    if (!supported()) return;
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await api.post('/me/push-web/remove', { endpoint: sub.endpoint });
  } catch {
    /* ignore */
  }
}
