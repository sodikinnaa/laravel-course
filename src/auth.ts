// Stateless sessions: the session (including the student's Google tokens) is sealed into an
// AES-GCM encrypted, HttpOnly cookie. No database or KV namespace is needed.

export interface Session {
  /** Google account id (OpenID "sub"). */
  sub: string;
  email: string;
  name: string | null;
  picture: string | null;
  /** Google OAuth access token and its expiry (ms since epoch). */
  access: string;
  accessExp: number;
  refresh: string | null;
  /** Drive folder that holds progress.json and the solutions. */
  folderId: string | null;
  /** Session expiry, ms since epoch. */
  exp: number;
}

export const SESSION_COOKIE = 'ld_session';
export const STATE_COOKIE = 'ld_state';
export const ANON_COOKIE = 'ld_anon';
export const SESSION_TTL_SECONDS = 30 * 24 * 3600;

const keyCache = new Map<string, Promise<CryptoKey>>();

function deriveKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = crypto.subtle
      .digest('SHA-256', new TextEncoder().encode(secret))
      .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
    keyCache.set(secret, k);
  }
  return k;
}

function b64urlEncode(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(text: string): Uint8Array {
  const pad = '='.repeat((4 - (text.length % 4)) % 4);
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function sealSession(session: Session, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(session));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(secret), data));
  return `v1.${b64urlEncode(iv)}.${b64urlEncode(ct)}`;
}

export async function openSession(value: string | undefined, secret: string | undefined, now = Date.now()): Promise<Session | null> {
  if (!value || !secret) return null;
  const [version, ivPart, ctPart] = value.split('.');
  if (version !== 'v1' || !ivPart || !ctPart) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64urlDecode(ivPart) },
      await deriveKey(secret),
      b64urlDecode(ctPart),
    );
    const s = JSON.parse(new TextDecoder().decode(plain)) as Session;
    if (typeof s.sub !== 'string' || typeof s.access !== 'string' || typeof s.exp !== 'number') return null;
    return s.exp > now ? s : null;
  } catch {
    return null; // tampered, wrong secret, or garbage
  }
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function serializeCookie(name: string, value: string, opts: { maxAge: number; secure: boolean }): string {
  return [
    `${name}=${value}`,
    'Path=/',
    `Max-Age=${opts.maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
    opts.secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export function randomState(): string {
  return b64urlEncode(crypto.getRandomValues(new Uint8Array(18)));
}

/** Constant-time-ish comparison for the OAuth state value. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
