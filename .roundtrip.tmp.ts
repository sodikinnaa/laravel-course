import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { encryptPayload, verifySignature } from '/home/claude/laravel-course/src/dispatch';

const KEY = 'k-' + Math.random();
const job = 'abcdefghij0123456789';
const payload = await encryptPayload({ job, lesson: 'typed-classes', mode: 'submit', code: '<?php echo "hai";', exp: Date.now() + 60000 }, KEY);
writeFileSync('/tmp/cx/out', '');
execFileSync('node', ['/home/claude/laravel-course/judge/ci.mjs', 'decrypt'], { env: { ...process.env, PAYLOAD: payload, JOB: job, JUDGE_KEY: KEY, RUNNER_TEMP: '/tmp/cx', GITHUB_OUTPUT: '/tmp/cx/out' } });
console.log('decrypted code:', readFileSync('/tmp/cx/student.php', 'utf8'), '| outputs:', readFileSync('/tmp/cx/out', 'utf8').trim().replace('\n', ' '));

let wrongJob = 'ok';
try { execFileSync('node', ['/home/claude/laravel-course/judge/ci.mjs', 'decrypt'], { stdio: 'pipe', env: { ...process.env, PAYLOAD: payload, JOB: 'zzzzzzzzzzzzzzzzzzzz', JUDGE_KEY: KEY, RUNNER_TEMP: '/tmp/cx', GITHUB_OUTPUT: '/tmp/cx/out' } }); wrongJob = 'ACCEPTED (bad)'; } catch { wrongJob = 'rejected (good)'; }
console.log('payload replayed for another job:', wrongJob);

writeFileSync('/tmp/cx/result.json', JSON.stringify({ verdict: 'accepted', mode: 'submit', cases: [], durationMs: 5 }));
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', async () => {
    const ok = await verifySignature(body, req.headers['x-dojo-signature'] as string, KEY);
    console.log('worker verifies signature:', ok, '| body:', body);
    res.writeHead(ok ? 200 : 401).end();
    server.close();
  });
}).listen(8799, () => {
  execFileSync('node', ['/home/claude/laravel-course/judge/ci.mjs', 'callback'], { stdio: 'inherit', env: { ...process.env, CALLBACK: 'http://127.0.0.1:8799/', JOB: job, JUDGE_KEY: KEY, RESULT: '/tmp/cx/result.json', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' } });
});
