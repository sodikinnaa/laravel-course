import { describe, expect, it } from 'vitest';
import { openSession, sealSession, type Session } from '../src/auth';
import type { Bundle } from '../src/content-types';
import { decryptPayload, encryptPayload, sign, verifySignature } from '../src/dispatch';
import bundle from '../src/generated/content.json';
import { createApp, type Env } from '../src/index';
import type { JobRecord, JobStore } from '../src/jobs';
import type { JobResponse, JudgeResult, MeResponse, StartResponse } from '../src/shared';

const lessons = Object.values((bundle as unknown as Bundle).lessons);
const LESSON = lessons[0]!;
const ORIGIN = 'https://dojo.example';
const KEY = 'judge-key-judge-key-judge-key-123';
const SECRET = 'session-secret-session-secret-1234';

// ---------- fakes ----------

function memoryJobs() {
  const map = new Map<string, JobRecord>();
  const store = (_env: Env, id: string): JobStore => ({
    async create(rec) {
      map.set(id, rec);
    },
    async get() {
      return map.get(id) ?? null;
    },
    async complete(result) {
      const rec = map.get(id);
      if (!rec || rec.result) return false;
      map.set(id, { ...rec, result });
      return true;
    },
    async markSaved(u) {
      const rec = map.get(id);
      if (rec) map.set(id, { ...rec, ...u });
    },
  });
  return { map, store };
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  content: string;
}

function fakeInternet(opts: { dispatchStatus?: number; tokenValid?: boolean } = {}) {
  const dispatched: { inputs: Record<string, string>; ref: string }[] = [];
  const files = new Map<string, DriveFile>();
  let nextId = 1;
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? 'GET';
    if (url.host === 'api.github.com' && url.pathname.endsWith('/actions/workflows/judge.yml/dispatches')) {
      const b = JSON.parse(String(init?.body)) as { inputs: Record<string, string>; ref: string };
      dispatched.push(b);
      return new Response(null, { status: opts.dispatchStatus ?? 204 });
    }
    if (url.host === 'oauth2.googleapis.com') {
      const p = new URLSearchParams(String(init?.body));
      if (p.get('grant_type') === 'authorization_code') {
        return p.get('code') === 'good' ? json({ access_token: 'ya29.access', refresh_token: '1//refresh', expires_in: 3600 }) : json({ error: 'invalid_grant' }, 400);
      }
      return json({ access_token: 'ya29.refreshed', expires_in: 3600 });
    }
    const auth = new Headers(init?.headers).get('authorization') ?? '';
    if (opts.tokenValid === false || !auth.startsWith('Bearer ya29.')) return json({ error: 'unauthorized' }, 401);
    if (url.host === 'openidconnect.googleapis.com') return json({ sub: '1234', email: 'siswa@example.com', name: 'Siswa', picture: null });
    if (url.host === 'www.googleapis.com') {
      const path = url.pathname;
      if (path === '/drive/v3/files' && method === 'GET') {
        const q = url.searchParams.get('q') ?? '';
        const name = /name='([^']+)'/.exec(q)?.[1];
        const parent = /'([^']+)' in parents/.exec(q)?.[1];
        const hit = [...files.values()].find((f) => f.name === name && (!parent || f.parents.includes(parent)));
        return json({ files: hit ? [{ id: hit.id }] : [] });
      }
      if (path === '/drive/v3/files' && method === 'POST') {
        const b = JSON.parse(String(init?.body)) as { name: string; mimeType: string };
        const f: DriveFile = { id: `f${nextId++}`, name: b.name, mimeType: b.mimeType, parents: [], content: '' };
        files.set(f.id, f);
        return json({ id: f.id });
      }
      const m = /^\/(upload\/)?drive\/v3\/files\/?([^/]*)$/.exec(path);
      if (m && path.startsWith('/upload') && method === 'POST') {
        const body = String(init?.body);
        const meta = JSON.parse(/\r\n\r\n(\{.*?\})\r\n--/s.exec(body)?.[1] ?? '{}') as { name: string; parents: string[] };
        const content = /\r\n\r\n(?!\{"name")([\s\S]*?)\r\n--[^\r\n]*--$/.exec(body)?.[1] ?? '';
        const f: DriveFile = { id: `f${nextId++}`, name: meta.name, mimeType: '', parents: meta.parents, content };
        files.set(f.id, f);
        return json({ id: f.id });
      }
      if (m && m[2]) {
        const f = files.get(decodeURIComponent(m[2]));
        if (!f) return json({ error: 'not found' }, 404);
        if (method === 'PATCH') {
          f.content = String(init?.body);
          return json({ id: f.id });
        }
        if (url.searchParams.get('alt') === 'media') return new Response(f.content);
        return json({ id: f.id, trashed: false });
      }
    }
    return json({ error: `unexpected ${method} ${url}` }, 500);
  };
  return { fetchImpl, dispatched, files };
}

const env: Env = {
  ASSETS: { fetch: async () => new Response('asset') } as unknown as Fetcher,
  JOBS: {} as DurableObjectNamespace,
  JUDGE_REPO: 'owner/laravel-course',
  JUDGE_REF: 'main',
  GITHUB_DISPATCH_TOKEN: 'github_pat_x',
  JUDGE_KEY: KEY,
  GOOGLE_CLIENT_ID: 'cid',
  GOOGLE_CLIENT_SECRET: 'csecret',
  SESSION_SECRET: SECRET,
};

function cookieFrom(res: Response, name: string): string | undefined {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';');
    if (pair?.startsWith(`${name}=`)) return pair;
  }
  return undefined;
}
function mergeCookies(base: string | undefined, res: Response): string {
  const jar = new Map<string, string>();
  for (const part of (base ?? '').split(';').map((s) => s.trim()).filter(Boolean)) jar.set(part.split('=')[0]!, part);
  for (const c of res.headers.getSetCookie()) {
    const pair = c.split(';')[0]!;
    jar.set(pair.split('=')[0]!, pair);
  }
  return [...jar.values()].join('; ');
}
const post = (path: string, body: unknown, cookie?: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, ...(cookie ? { cookie } : {}), ...headers },
    body: JSON.stringify(body),
  });
const get = (path: string, cookie?: string) => new Request(`${ORIGIN}${path}`, { headers: cookie ? { cookie } : {} });

async function judgeReplies(app: ReturnType<typeof createApp>, job: string, result: JudgeResult) {
  const body = JSON.stringify({ job, result });
  return app.fetch(new Request(`${ORIGIN}/api/judge/callback`, { method: 'POST', headers: { 'x-dojo-signature': await sign(body, KEY) }, body }), env);
}
const accepted = (mode: 'run' | 'submit'): JudgeResult => ({ verdict: 'accepted', mode, cases: [{ label: 'Tes contoh 1', kind: 'sample', passed: true }], durationMs: 900 });

async function login(app: ReturnType<typeof createApp>): Promise<string> {
  const start = await app.fetch(get('/api/auth/login'), env);
  const state = cookieFrom(start, 'ld_state')!;
  const cb = await app.fetch(get(`/api/auth/callback?code=good&state=${state.split('=')[1]}`, state), env);
  expect(cb.headers.get('location')).toBe('/');
  return cookieFrom(cb, 'ld_session')!;
}

// ---------- tests ----------

describe('content', () => {
  const app = createApp({ jobStore: memoryJobs().store });
  it('serves the course and lessons without hidden tests', async () => {
    const course = (await (await app.fetch(get('/api/course'), env)).json()) as { modules: { lessons: unknown[] }[] };
    expect(course.modules.flatMap((m) => m.lessons)).toHaveLength(lessons.length);
    for (const l of lessons) {
      const text = await (await app.fetch(get(`/api/lessons/${l.id}`), env)).text();
      expect(text).not.toContain('test_hidden_');
      expect(Object.keys(JSON.parse(text)).sort()).toEqual(['counts', 'difficulty', 'file', 'hints', 'html', 'id', 'samplesHtml', 'starter', 'summary', 'title', 'xp']);
    }
    expect((await app.fetch(get('/api/lessons/__proto__'), env)).status).toBe(404);
  });
});

describe('payload crypto (must match judge/ci.mjs)', () => {
  it('round-trips and rejects a wrong key', async () => {
    const p = { job: 'a'.repeat(20), lesson: LESSON.id, mode: 'submit' as const, code: '<?php echo 1;', exp: 1 };
    const enc = await encryptPayload(p, KEY);
    expect(enc).not.toContain('echo');
    expect(await decryptPayload(enc, KEY)).toEqual(p);
    await expect(decryptPayload(enc, 'wrong')).rejects.toThrow();
  });
  it('verifies HMAC signatures', async () => {
    const s = await sign('hello', KEY);
    expect(await verifySignature('hello', s, KEY)).toBe(true);
    expect(await verifySignature('hellO', s, KEY)).toBe(false);
    expect(await verifySignature('hello', null, KEY)).toBe(false);
  });
});

describe('run / submit through GitHub Actions', () => {
  it('dispatches an encrypted job, then reports the signed verdict to its owner only', async () => {
    const net = fakeInternet();
    const app = createApp({ fetchImpl: net.fetchImpl, jobStore: memoryJobs().store });
    const start = await app.fetch(post('/api/run', { lessonId: LESSON.id, code: '<?php // jawaban' }), env);
    expect(start.status).toBe(202);
    const { jobId } = (await start.json()) as StartResponse;
    const guest = cookieFrom(start, 'ld_anon')!;

    expect(net.dispatched).toHaveLength(1);
    const d = net.dispatched[0]!;
    expect(d.ref).toBe('main');
    expect(d.inputs.job).toBe(jobId);
    expect(d.inputs.callback).toBe(`${ORIGIN}/api/judge/callback`);
    expect(d.inputs.payload).not.toContain('jawaban');
    const payload = await decryptPayload(d.inputs.payload!, KEY);
    expect(payload).toMatchObject({ job: jobId, lesson: LESSON.id, mode: 'run', code: '<?php // jawaban' });

    const queued = (await (await app.fetch(get(`/api/jobs/${jobId}`, guest), env)).json()) as JobResponse;
    expect(queued.status).toBe('queued');
    expect((await app.fetch(get(`/api/jobs/${jobId}`), env)).status).toBe(404); // someone else

    expect((await judgeReplies(app, jobId, accepted('run'))).status).toBe(200);
    expect((await judgeReplies(app, jobId, accepted('run'))).status).toBe(409); // duplicate
    const done = (await (await app.fetch(get(`/api/jobs/${jobId}`, guest), env)).json()) as JobResponse;
    expect(done.status).toBe('done');
    expect(done.result?.verdict).toBe('accepted');
    expect(done.saved).toBeNull();
  });

  it('rejects unsigned or forged verdicts', async () => {
    const app = createApp({ fetchImpl: fakeInternet().fetchImpl, jobStore: memoryJobs().store });
    const body = JSON.stringify({ job: 'a'.repeat(20), result: accepted('submit') });
    const forged = await app.fetch(new Request(`${ORIGIN}/api/judge/callback`, { method: 'POST', headers: { 'x-dojo-signature': await sign(body, 'not-the-key') }, body }), env);
    expect(forged.status).toBe(401);
    const unsigned = await app.fetch(new Request(`${ORIGIN}/api/judge/callback`, { method: 'POST', body }), env);
    expect(unsigned.status).toBe(401);
  });

  it('turns a failed dispatch into a service error instead of hanging', async () => {
    const app = createApp({ fetchImpl: fakeInternet({ dispatchStatus: 401 }).fetchImpl, jobStore: memoryJobs().store });
    const start = await app.fetch(post('/api/submit', { lessonId: LESSON.id, code: '<?php' }), env);
    const { jobId } = (await start.json()) as StartResponse;
    const res = (await (await app.fetch(get(`/api/jobs/${jobId}`, cookieFrom(start, 'ld_anon')), env)).json()) as JobResponse;
    expect(res.result?.verdict).toBe('service_error');
  });

  it('times out jobs the runner never answered', async () => {
    let t = 1_000_000;
    const app = createApp({ fetchImpl: fakeInternet().fetchImpl, jobStore: memoryJobs().store, now: () => t });
    const start = await app.fetch(post('/api/run', { lessonId: LESSON.id, code: '<?php' }), env);
    const { jobId } = (await start.json()) as StartResponse;
    t += 6 * 60 * 1000;
    const res = (await (await app.fetch(get(`/api/jobs/${jobId}`, cookieFrom(start, 'ld_anon')), env)).json()) as JobResponse;
    expect(res.result?.verdict).toBe('service_error');
  });

  it('validates input, origin and rate', async () => {
    const app = createApp({ fetchImpl: fakeInternet().fetchImpl, jobStore: memoryJobs().store });
    expect((await app.fetch(post('/api/run', { lessonId: LESSON.id }), env)).status).toBe(400);
    expect((await app.fetch(post('/api/run', { lessonId: 'nope', code: 'x' }), env)).status).toBe(404);
    expect((await app.fetch(post('/api/run', { lessonId: LESSON.id, code: 'x'.repeat(20_001) }), env)).status).toBe(413);
    expect((await app.fetch(post('/api/run', { lessonId: LESSON.id, code: 'x' }, undefined, { origin: 'https://evil.example' }), env)).status).toBe(403);
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await app.fetch(post('/api/run', { lessonId: LESSON.id, code: 'x' }, undefined, { 'cf-connecting-ip': '9.9.9.9' }), env)).status;
    expect(last).toBe(429);
    expect((await app.fetch(post('/api/run', { lessonId: LESSON.id, code: 'x' }), { ...env, JUDGE_KEY: undefined })).status).toBe(503);
  });
});

describe('Google login and Drive progress', () => {
  it('redirects to Google with drive.file scope and offline access', async () => {
    const app = createApp({ fetchImpl: fakeInternet().fetchImpl, jobStore: memoryJobs().store });
    const res = await app.fetch(get('/api/auth/login'), env);
    const to = new URL(res.headers.get('location')!);
    expect(to.host).toBe('accounts.google.com');
    expect(to.searchParams.get('scope')).toContain('https://www.googleapis.com/auth/drive.file');
    expect(to.searchParams.get('access_type')).toBe('offline');
    expect(to.searchParams.get('state')).toBe(cookieFrom(res, 'ld_state')!.split('=')[1]);
  });

  it('rejects a mismatched state', async () => {
    const app = createApp({ fetchImpl: fakeInternet().fetchImpl, jobStore: memoryJobs().store });
    const res = await app.fetch(get('/api/auth/callback?code=good&state=evil', 'ld_state=legit'), env);
    expect(res.headers.get('location')).toBe('/?login=failed');
  });

  it('saves an accepted submission to a Drive folder and reads it back', async () => {
    const net = fakeInternet();
    const app = createApp({ fetchImpl: net.fetchImpl, jobStore: memoryJobs().store });
    let cookie = await login(app);

    const me0 = (await (await app.fetch(get('/api/me', cookie), env)).json()) as MeResponse;
    expect(me0.user?.email).toBe('siswa@example.com');
    expect(me0.progress).toEqual({});

    const start = await app.fetch(post('/api/submit', { lessonId: LESSON.id, code: '<?php // solusi' }, cookie), env);
    cookie = mergeCookies(cookie, start);
    const { jobId } = (await start.json()) as StartResponse;
    await judgeReplies(app, jobId, accepted('submit'));

    const res = await app.fetch(get(`/api/jobs/${jobId}`, cookie), env);
    cookie = mergeCookies(cookie, res);
    const done = (await res.json()) as JobResponse;
    expect(done.saved).toBe(true);
    expect(done.progress?.[LESSON.id]?.xp).toBe(LESSON.xp);

    const names = [...net.files.values()].map((f) => f.name).sort();
    expect(names).toEqual(['Laravel Dojo', 'progress.json', `solution-${LESSON.id}.php`].sort());
    expect([...net.files.values()].find((f) => f.name.startsWith('solution-'))?.content).toBe('<?php // solusi');

    // polling again doesn't save twice
    await app.fetch(get(`/api/jobs/${jobId}`, cookie), env);
    expect(net.files.size).toBe(3);

    const me1 = (await (await app.fetch(get('/api/me', cookie), env)).json()) as MeResponse;
    expect(Object.keys(me1.progress)).toEqual([LESSON.id]);
    expect(me1.folderUrl).toMatch(/^https:\/\/drive\.google\.com\/drive\/folders\//);
  });

  it('refreshes an expired access token', async () => {
    const net = fakeInternet();
    let t = 1_000_000;
    const app = createApp({ fetchImpl: net.fetchImpl, jobStore: memoryJobs().store, now: () => t });
    const cookie = await login(app);
    t += 2 * 3600 * 1000;
    const res = await app.fetch(get('/api/me', cookie), env);
    const sealed = cookieFrom(res, 'ld_session')!.split('=')[1];
    expect((await openSession(sealed, SECRET, t))?.access).toBe('ya29.refreshed');
  });

  it('treats revoked Google access as signed out', async () => {
    const good = createApp({ fetchImpl: fakeInternet().fetchImpl, jobStore: memoryJobs().store });
    const cookie = await login(good);
    const revoked = createApp({ fetchImpl: fakeInternet({ tokenValid: false }).fetchImpl, jobStore: memoryJobs().store });
    const res = await revoked.fetch(get('/api/me', cookie), env);
    expect(((await res.json()) as MeResponse).user).toBeNull();
  });
});

describe('sealed sessions', () => {
  it('hide the tokens and reject tampering', async () => {
    const s: Session = { sub: '1', email: 'a@b.c', name: null, picture: null, access: 'ya29.secret', accessExp: 9e15, refresh: '1//r', folderId: null, exp: Date.now() + 60_000 };
    const sealed = await sealSession(s, SECRET);
    expect(sealed).not.toContain('ya29');
    expect(await openSession(sealed, SECRET)).toEqual(s);
    expect(await openSession(sealed.slice(0, -2) + 'xx', SECRET)).toBeNull();
  });
});
