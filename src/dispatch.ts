// Talking to the judge workflow on GitHub Actions.
//   - encryptPayload(): what goes into the (public) workflow inputs
//   - dispatchJudge(): POST .../actions/workflows/judge.yml/dispatches
//   - verifySignature(): checks the signed verdict the workflow posts back
// The key derivation matches judge/ci.mjs exactly.

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function aesKey(secret: string, usage: ("encrypt" | "decrypt")[]): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`aes:${secret}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, usage);
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(`hmac:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export interface Payload {
  job: string;
  lesson: string;
  mode: 'run' | 'submit';
  code: string;
  /** Expiry, ms since epoch: a payload can't be replayed later. */
  exp: number;
}

export async function encryptPayload(p: Payload, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret, ['encrypt']), enc.encode(JSON.stringify(p))));
  return `${b64url(iv)}.${b64url(ct)}`;
}

/** Test helper / symmetric counterpart of judge/ci.mjs decrypt. */
export async function decryptPayload(payload: string, secret: string): Promise<Payload> {
  const [iv, ct] = payload.split('.');
  const dec = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dec(iv ?? '') }, await aesKey(secret, ['decrypt']), dec(ct ?? ''));
  return JSON.parse(new TextDecoder().decode(plain)) as Payload;
}

export async function sign(body: string, secret: string): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifySignature(body: string, signatureHex: string | null, secret: string): Promise<boolean> {
  if (!signatureHex || !/^[0-9a-f]{64}$/.test(signatureHex)) return false;
  const bytes = Uint8Array.from(signatureHex.match(/../g) ?? [], (h) => parseInt(h, 16));
  return crypto.subtle.verify('HMAC', await hmacKey(secret), bytes, enc.encode(body));
}

export class DispatchError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function dispatchJudge(
  f: typeof fetch,
  args: { repo: string; ref: string; token: string; job: string; payload: string; callback: string },
): Promise<void> {
  const res = await f(`https://api.github.com/repos/${args.repo}/actions/workflows/judge.yml/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${args.token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'laravel-dojo',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ref: args.ref, inputs: { job: args.job, payload: args.payload, callback: args.callback } }),
  });
  if (!res.ok) throw new DispatchError(res.status, `dispatch failed: HTTP ${res.status} ${await res.text().catch(() => '')}`);
}
