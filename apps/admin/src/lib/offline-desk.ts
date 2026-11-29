import type { OfflineKeyDto, OfflineSyncDto } from '@grit/validation';
import { useSyncExternalStore } from 'react';
import { api, ApiError } from './api';
import { currentClub } from './current-club';

/**
 * Reception without the server (docs/SECURITY.md §5b). While online the desk keeps the gym's
 * public key. When the server or the internet is down, a member's spare QR (g2, signed by the
 * server) is checked here: signature, gym, expiry, membership date, and not already used on this
 * computer. The entry is queued and sent as soon as the server answers again.
 * Only the public key and the queued codes are stored; no member list is kept on the desk.
 */
export interface PassPayload {
  j: string;
  i: string;
  c: string;
  m: string;
  n: string;
  p: string | null;
  u: string | null;
  r: number | null;
  e: number;
}
export type OfflineCheck =
  | { ok: true; pass: PassPayload }
  | {
      ok: false;
      reason:
        | 'TOKEN_INVALID'
        | 'TOKEN_EXPIRED'
        | 'TOKEN_REUSED'
        | 'NO_ACTIVE_MEMBERSHIP'
        | 'OFFLINE_NO_KEY'
        | 'OFFLINE_LIVE_QR';
      pass?: PassPayload;
    };
interface Queued {
  token: string;
  scannedAt: string;
  terminalId: string;
}

const scope = () => currentClub() ?? 'default';
const keyName = () => `metis.desk.key.${scope()}`;
const usedName = () => `metis.desk.used.${scope()}`;
const queueName = () => `metis.desk.queue.${scope()}`;

const read = <T>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage unavailable: the entry still shows, it just is not kept */
  }
};

/** No answer from the server: no internet, or the system is down. */
export const isUnreachable = (e: unknown) =>
  e instanceof ApiError && (e.status === 0 || e.status >= 500);

/** Called while online (reception page): keeps the gym's public key on this computer. */
export async function refreshDeskKey(): Promise<void> {
  try {
    write(keyName(), await api.get<OfflineKeyDto>('/admin/access/offline-key'));
  } catch {
    /* keep the one we have */
  }
}

const b64urlBytes = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Checks a scanned code on this computer (no server). */
export async function checkOffline(token: string, today: string): Promise<OfflineCheck> {
  const t = token.trim();
  if (!t.startsWith('g2.')) return { ok: false, reason: 'OFFLINE_LIVE_QR' };
  const key = read<OfflineKeyDto | null>(keyName(), null);
  if (!key) return { ok: false, reason: 'OFFLINE_NO_KEY' };
  const [, body, sig] = t.split('.');
  if (!body || !sig) return { ok: false, reason: 'TOKEN_INVALID' };
  let pass: PassPayload;
  try {
    const pub = await crypto.subtle.importKey(
      'jwk',
      key.publicKey as JsonWebKey,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pub,
      b64urlBytes(sig),
      new TextEncoder().encode(`g2.${body}`),
    );
    if (!ok) return { ok: false, reason: 'TOKEN_INVALID' };
    pass = JSON.parse(new TextDecoder().decode(b64urlBytes(body))) as PassPayload;
  } catch {
    return { ok: false, reason: 'TOKEN_INVALID' };
  }
  if (pass.c !== key.clubId) return { ok: false, reason: 'TOKEN_INVALID' };
  if (pass.e * 1000 < Date.now()) return { ok: false, reason: 'TOKEN_EXPIRED', pass };
  if (pass.u && pass.u < today) return { ok: false, reason: 'NO_ACTIVE_MEMBERSHIP', pass };
  if (read<string[]>(usedName(), []).includes(pass.j))
    return { ok: false, reason: 'TOKEN_REUSED', pass };
  return { ok: true, pass };
}

// Queue (with a tiny store so the page shows how many entries wait).
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Lets the member in on this computer: remembered as used and queued for the server. */
export function recordOfflineEntry(token: string, pass: PassPayload, terminalId: string) {
  write(usedName(), [...read<string[]>(usedName(), []), pass.j].slice(-500));
  write(queueName(), [
    ...read<Queued[]>(queueName(), []),
    { token: token.trim(), scannedAt: new Date().toISOString(), terminalId },
  ]);
  notify();
}

let syncing = false;
/** Sends queued entries; those the server took (or refused as invalid) leave the queue. */
export async function syncOfflineEntries(): Promise<OfflineSyncDto | null> {
  const queue = read<Queued[]>(queueName(), []);
  if (!queue.length || syncing) return null;
  syncing = true;
  try {
    const batch = queue.slice(0, 200);
    const res = await api.post<OfflineSyncDto>('/admin/access/offline-sync', { items: batch });
    const sent = new Set(batch.map((b) => b.token + b.scannedAt));
    write(
      queueName(),
      read<Queued[]>(queueName(), []).filter((q) => !sent.has(q.token + q.scannedAt)),
    );
    notify();
    return res;
  } catch {
    return null;
  } finally {
    syncing = false;
  }
}

export function useOfflineQueueSize(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const onStorage = () => cb();
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(cb);
        window.removeEventListener('storage', onStorage);
      };
    },
    () => read<Queued[]>(queueName(), []).length,
  );
}
