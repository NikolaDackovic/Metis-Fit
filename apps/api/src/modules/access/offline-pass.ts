import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import type { DB } from '@grit/database';

/**
 * Spare entry QR that the desk can check without the server (docs/SECURITY.md §5b):
 *   g2.<payload>.<signature>
 *  - payload: base64url JSON with the member's name, number and membership (what the desk shows),
 *    the gym and the expiry; jti is the same single-use id as in access_tokens.
 *  - signature: ECDSA P-256 / SHA-256 (IEEE P1363) by the platform's private key. The desk keeps
 *    only the public key, so it can check a code but never make one.
 * Online, the desk validates it like any QR (signature, expiry, single use on the server).
 * Offline, the desk checks signature, gym and expiry, refuses a code it has already seen, and
 * sends the entry later (POST /admin/access/offline-sync).
 */
export interface PassPayload {
  /** jti (access_tokens) */
  j: string;
  /** member id */
  i: string;
  /** gym (club id) */
  c: string;
  /** member number */
  m: string;
  /** full name */
  n: string;
  /** plan name */
  p: string | null;
  /** membership valid until (date) */
  u: string | null;
  /** visits left (visit-limited plans) */
  r: number | null;
  /** expires (unix seconds) */
  e: number;
}

const PATTERN = /^g2\.([A-Za-z0-9_-]{20,900})\.([A-Za-z0-9_-]{86})$/;

interface PassKeys {
  privateKey: KeyObject;
  publicKey: KeyObject;
  publicJwk: Record<string, unknown>;
}
let cached: Promise<PassKeys> | null = null;

/** The key pair, made once and kept in app_secrets (safe if two instances start together). */
export function passKeys(db: Kysely<DB>): Promise<PassKeys> {
  cached ??= (async () => {
    const read = () =>
      db
        .selectFrom('app_secrets')
        .select(['key', 'value'])
        .where('key', 'in', ['pass_private', 'pass_public'])
        .execute();
    let rows = await read();
    if (rows.length < 2) {
      const k = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      const priv = k.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
      const pub = JSON.stringify(k.publicKey.export({ format: 'jwk' }));
      await sql`insert into public.app_secrets (key, value)
                values ('pass_private', ${priv}), ('pass_public', ${pub})
                on conflict (key) do nothing`.execute(db);
      rows = await read();
    }
    const get = (key: string) => rows.find((r) => r.key === key)!.value;
    const publicJwk = JSON.parse(get('pass_public')) as Record<string, unknown>;
    return {
      privateKey: createPrivateKey(get('pass_private')),
      publicKey: createPublicKey({ key: publicJwk as never, format: 'jwk' }),
      publicJwk,
    };
  })().catch((e: unknown) => {
    cached = null;
    throw e;
  });
  return cached;
}

export function signPass(keys: PassKeys, payload: PassPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = sign('sha256', Buffer.from(`g2.${body}`), {
    key: keys.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `g2.${body}.${sig.toString('base64url')}`;
}

/** The payload when the format and signature are valid (expiry is checked by the caller). */
export function verifyPass(keys: PassKeys, token: string): PassPayload | null {
  const m = PATTERN.exec(token.trim());
  if (!m) return null;
  const [, body, sig] = m as unknown as [string, string, string];
  const ok = verify(
    'sha256',
    Buffer.from(`g2.${body}`),
    { key: keys.publicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(sig, 'base64url'),
  );
  if (!ok) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as PassPayload;
    return typeof p.j === 'string' && typeof p.i === 'string' && typeof p.e === 'number' ? p : null;
  } catch {
    return null;
  }
}

export const isPass = (token: string) => token.trim().startsWith('g2.');
