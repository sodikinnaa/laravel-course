// Helpers for .github/workflows/judge.yml (Node 20+, no dependencies).
//
//   node judge/ci.mjs decrypt   -> reads PAYLOAD, JOB, JUDGE_KEY; writes $RUNNER_TEMP/student.php,
//                                  prints "lesson=..." and "mode=..." to $GITHUB_OUTPUT
//   node judge/ci.mjs callback  -> POSTs result.json (or a service error) to CALLBACK, signed
//                                  with HMAC-SHA256(JUDGE_KEY)
//
// The student's code travels encrypted in the workflow inputs (which are public on a public
// repo) and the result is signed, so the Worker only accepts results produced by this workflow.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const enc = new TextEncoder();
const b64url = (s) => Uint8Array.from(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));

async function aesKey(secret) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`aes:${secret}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
}
async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(`hmac:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function decrypt() {
  const { PAYLOAD, JOB, JUDGE_KEY, RUNNER_TEMP, GITHUB_OUTPUT } = process.env;
  const [iv, ct] = (PAYLOAD ?? '').split('.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64url(iv) }, await aesKey(JUDGE_KEY), b64url(ct));
  const data = JSON.parse(new TextDecoder().decode(plain));
  if (data.job !== JOB) throw new Error('payload does not belong to this job');
  if (Date.now() > data.exp) throw new Error('payload expired');
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(data.lesson)) throw new Error('bad lesson id');
  writeFileSync(join(RUNNER_TEMP, 'student.php'), data.code);
  appendFileSync(GITHUB_OUTPUT, `lesson=${data.lesson}\nmode=${data.mode === 'submit' ? 'submit' : 'run'}\n`);
}

async function callback() {
  const { CALLBACK, JOB, JUDGE_KEY, RESULT } = process.env;
  const result = RESULT && existsSync(RESULT)
    ? JSON.parse(readFileSync(RESULT, 'utf8'))
    : { verdict: 'service_error', mode: 'run', cases: [], note: 'Penilai gagal berjalan. Coba lagi sebentar lagi.', durationMs: 0 };
  const body = JSON.stringify({ job: JOB, result });
  const sig = Buffer.from(await crypto.subtle.sign('HMAC', await hmacKey(JUDGE_KEY), enc.encode(body))).toString('hex');
  const res = await fetch(CALLBACK, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dojo-signature': sig }, body });
  console.log(`callback: HTTP ${res.status}`);
  if (!res.ok) process.exit(1);
}

const cmd = process.argv[2];
await (cmd === 'decrypt' ? decrypt() : cmd === 'callback' ? callback() : Promise.reject(new Error(`unknown command ${cmd}`)));
