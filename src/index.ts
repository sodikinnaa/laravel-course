import {
  ANON_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  STATE_COOKIE,
  openSession,
  parseCookies,
  randomState,
  safeEqual,
  sealSession,
  serializeCookie,
  type Session,
} from './auth';
import { courseResponse, getLesson, lessonResponse } from './content';
import { DispatchError, dispatchJudge, encryptPayload, verifySignature } from './dispatch';
import { Drive, GOOGLE_SCOPES, GoogleError, exchangeCode, folderUrl, getUserInfo, withFreshAccess } from './google';
import type { JobRecord, JobStore } from './jobs';
import { RateLimiter } from './ratelimit';
import type { ApiError, JobResponse, JudgeResult, MeResponse, Progress, StartResponse } from './shared';

export { Jobs } from './jobs';

export interface Env {
  ASSETS: Fetcher;
  JOBS: DurableObjectNamespace;
  /** "owner/repo" that holds .github/workflows/judge.yml, and the branch to run it on. */
  JUDGE_REPO: string;
  JUDGE_REF: string;
  /** Secrets */
  GITHUB_DISPATCH_TOKEN?: string;
  JUDGE_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
}

export interface Deps {
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Lets tests replace the Durable Object with an in-memory store. */
  jobStore?: (env: Env, id: string) => JobStore;
}

const MAX_BODY_CHARS = 64_000;
const MAX_CODE_CHARS = 20_000;
const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const JOB_ID = /^[a-z0-9]{20}$/;
/** After this long without a verdict the job is reported as failed. */
const JOB_TIMEOUT_MS = 5 * 60 * 1000;

interface Req {
  request: Request;
  env: Env;
  url: URL;
  secure: boolean;
  session: Session | null;
  anon: string | null;
  cookies: string[];
}

function newJobId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

export function createApp(deps: Deps = {}) {
  const f: typeof fetch = deps.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const limiter = new RateLimiter(8, 60_000);
  const jobs =
    deps.jobStore ?? ((env: Env, id: string) => env.JOBS.get(env.JOBS.idFromName(id)) as unknown as JobStore);

  // ---------- helpers ----------

  function respond(data: unknown, status = 200, r?: Req, headers: Record<string, string> = {}): Response {
    const h = new Headers({ 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...headers });
    for (const c of r?.cookies ?? []) h.append('set-cookie', c);
    return new Response(JSON.stringify(data), { status, headers: h });
  }
  const fail = (message: string, status: number, r?: Req, headers?: Record<string, string>) =>
    respond({ error: message } satisfies ApiError, status, r, headers);

  function redirect(location: string, r: Req): Response {
    const h = new Headers({ location, 'cache-control': 'no-store' });
    for (const c of r.cookies) h.append('set-cookie', c);
    return new Response(null, { status: 302, headers: h });
  }

  async function persistSession(r: Req, session: Session): Promise<void> {
    r.session = session;
    r.cookies.push(serializeCookie(SESSION_COOKIE, await sealSession(session, r.env.SESSION_SECRET ?? ''), { maxAge: SESSION_TTL_SECONDS, secure: r.secure }));
  }
  function clearSession(r: Req): void {
    r.session = null;
    r.cookies.push(serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: r.secure }));
  }
  function sameOrigin(request: Request, url: URL): boolean {
    const origin = request.headers.get('origin');
    if (origin) return origin === url.origin;
    const site = request.headers.get('sec-fetch-site');
    return !site || site === 'same-origin' || site === 'none';
  }
  async function readJson(request: Request): Promise<Record<string, unknown> | null> {
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return null;
    try {
      const v = JSON.parse(text) as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  const googleCreds = (env: Env) => ({ clientId: env.GOOGLE_CLIENT_ID ?? '', clientSecret: env.GOOGLE_CLIENT_SECRET ?? '' });

  /** Who owns a job: the Google account, or an anonymous browser id (cookie). */
  function ownerOf(r: Req): string {
    if (r.session) return `g:${r.session.sub}`;
    if (!r.anon) {
      r.anon = newJobId();
      r.cookies.push(serializeCookie(ANON_COOKIE, r.anon, { maxAge: 365 * 24 * 3600, secure: r.secure }));
    }
    return `a:${r.anon}`;
  }

  /** Runs `fn` with a Drive client, refreshing the access token first and persisting it. */
  async function withDrive<T>(r: Req, fn: (drive: Drive, session: Session) => Promise<T>): Promise<T> {
    if (!r.session) throw new GoogleError(401, 'not signed in');
    const fresh = await withFreshAccess(f, r.session, googleCreds(r.env), now());
    if (fresh !== r.session) await persistSession(r, fresh);
    return fn(new Drive(fresh.access, f), fresh);
  }

  // ---------- content ----------

  function handleLesson(id: string): Response {
    const lesson = LESSON_ID.test(id) ? getLesson(id) : undefined;
    if (!lesson) return fail('Pelajaran tidak ditemukan', 404);
    return respond(lessonResponse(lesson), 200, undefined, { 'cache-control': 'public, max-age=60' });
  }

  // ---------- Google login ----------

  function handleLogin(r: Req): Response {
    if (!r.env.GOOGLE_CLIENT_ID || !r.env.GOOGLE_CLIENT_SECRET || !r.env.SESSION_SECRET) {
      return fail('Login Google belum dikonfigurasi di deployment ini.', 503);
    }
    const state = randomState();
    const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    auth.searchParams.set('client_id', r.env.GOOGLE_CLIENT_ID);
    auth.searchParams.set('redirect_uri', `${r.url.origin}/api/auth/callback`);
    auth.searchParams.set('response_type', 'code');
    auth.searchParams.set('scope', GOOGLE_SCOPES);
    auth.searchParams.set('access_type', 'offline');
    auth.searchParams.set('prompt', 'consent');
    auth.searchParams.set('include_granted_scopes', 'true');
    auth.searchParams.set('state', state);
    r.cookies.push(serializeCookie(STATE_COOKIE, state, { maxAge: 600, secure: r.secure }));
    return redirect(auth.toString(), r);
  }

  async function handleCallback(r: Req): Promise<Response> {
    r.cookies.push(serializeCookie(STATE_COOKIE, '', { maxAge: 0, secure: r.secure }));
    const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, SESSION_SECRET: secret } = r.env;
    if (!clientId || !clientSecret || !secret) return fail('Login Google belum dikonfigurasi di deployment ini.', 503, r);

    const code = r.url.searchParams.get('code');
    const state = r.url.searchParams.get('state');
    const expected = parseCookies(r.request.headers.get('cookie'))[STATE_COOKIE];
    if (!code || !state || !expected || !safeEqual(state, expected)) return redirect('/?login=failed', r);
    try {
      const tok = await exchangeCode(f, { clientId, clientSecret, code, redirectUri: `${r.url.origin}/api/auth/callback` });
      const info = await getUserInfo(f, tok.access_token);
      await persistSession(r, {
        sub: info.sub,
        email: info.email,
        name: info.name ?? null,
        picture: info.picture ?? null,
        access: tok.access_token,
        accessExp: now() + (tok.expires_in ?? 3600) * 1000,
        refresh: tok.refresh_token ?? null,
        folderId: null,
        exp: now() + SESSION_TTL_SECONDS * 1000,
      });
      return redirect('/', r);
    } catch (err) {
      console.error('oauth callback failed', err instanceof Error ? err.message : err);
      return redirect('/?login=failed', r);
    }
  }

  // ---------- me + progress ----------

  async function handleMe(r: Req): Promise<Response> {
    const guest: MeResponse = { user: null, progress: {}, folderUrl: null };
    if (!r.session) return respond(guest, 200, r);
    let progress: Progress = {};
    let url: string | null = null;
    try {
      await withDrive(r, async (drive, s) => {
        const folderId = s.folderId ?? (await drive.findFolder());
        if (folderId) {
          progress = await drive.readProgress(folderId);
          url = folderUrl(folderId);
          if (folderId !== s.folderId) await persistSession(r, { ...s, folderId });
        }
      });
    } catch (err) {
      if (err instanceof GoogleError && err.status === 401) {
        clearSession(r);
        return respond(guest, 200, r);
      }
      console.error('me failed', err instanceof Error ? err.message : err);
    }
    const body: MeResponse = r.session ? { user: { email: r.session.email, name: r.session.name, picture: r.session.picture }, progress, folderUrl: url } : guest;
    return respond(body, 200, r);
  }

  async function saveAccepted(r: Req, rec: JobRecord): Promise<{ saved: boolean; progress?: Progress; error?: string }> {
    const lesson = getLesson(rec.lesson);
    if (!lesson) return { saved: false };
    try {
      return await withDrive(r, async (drive, s) => {
        const folderId = await drive.ensureFolder(s.folderId);
        let progress = await drive.readProgress(folderId);
        progress = { ...progress, [lesson.id]: progress[lesson.id] ?? { at: new Date(now()).toISOString(), xp: lesson.xp } };
        await drive.writeFile(folderId, `solution-${lesson.id}.php`, rec.code, 'text/x-php');
        await drive.writeProgress(folderId, progress);
        if (folderId !== s.folderId) await persistSession(r, { ...(r.session ?? s), folderId });
        return { saved: true, progress };
      });
    } catch (err) {
      if (err instanceof GoogleError && err.status === 401) {
        clearSession(r);
        return { saved: false, error: 'Sesi Google kamu sudah habis. Masuk lagi untuk menyimpan progres.' };
      }
      console.error('save failed', err instanceof Error ? err.message : err);
      return { saved: false, error: 'Solusimu lulus, tapi gagal disimpan ke Google Drive. Coba kirim lagi.' };
    }
  }

  // ---------- judging ----------

  async function handleStart(r: Req, mode: 'run' | 'submit'): Promise<Response> {
    if (!sameOrigin(r.request, r.url)) return fail('Permintaan lintas origin tidak diizinkan.', 403, r);
    const { GITHUB_DISPATCH_TOKEN: token, JUDGE_KEY: key } = r.env;
    if (!token || !key) return fail('Penilai belum dikonfigurasi di deployment ini.', 503, r);

    const body = await readJson(r.request);
    const lessonId = body?.lessonId;
    const code = body?.code;
    if (typeof lessonId !== 'string' || typeof code !== 'string') return fail('Format permintaan harus {lessonId, code}.', 400, r);
    if (!code.trim()) return fail('Tulis kodenya dulu.', 400, r);
    if (code.length > MAX_CODE_CHARS) return fail(`Kode terlalu panjang (maksimal ${MAX_CODE_CHARS} karakter).`, 413, r);
    const lesson = LESSON_ID.test(lessonId) ? getLesson(lessonId) : undefined;
    if (!lesson) return fail('Pelajaran tidak ditemukan', 404, r);

    const owner = ownerOf(r);
    const rl = limiter.check(owner === `a:${r.anon}` ? `ip:${r.request.headers.get('cf-connecting-ip') ?? owner}` : owner, now());
    if (!rl.ok) return fail('Pelan-pelan dulu: terlalu banyak percobaan dalam semenit terakhir.', 429, r, { 'retry-after': String(rl.retryAfterSec) });

    const jobId = newJobId();
    const payload = await encryptPayload({ job: jobId, lesson: lesson.id, mode, code, exp: now() + 10 * 60 * 1000 }, key);
    await jobs(r.env, jobId).create({ owner, lesson: lesson.id, mode, code, createdAt: now() });
    try {
      await dispatchJudge(f, {
        repo: r.env.JUDGE_REPO,
        ref: r.env.JUDGE_REF || 'main',
        token,
        job: jobId,
        payload,
        callback: `${r.url.origin}/api/judge/callback`,
      });
    } catch (err) {
      console.error('dispatch failed', err instanceof Error ? err.message : err);
      const status = err instanceof DispatchError ? err.status : 0;
      await jobs(r.env, jobId).complete({
        verdict: 'service_error',
        mode,
        cases: [],
        note: status === 401 || status === 403 || status === 404 ? 'Penilai belum bisa dipicu (token GitHub tidak valid).' : 'Gagal memicu penilai di GitHub Actions. Coba lagi.',
        durationMs: 0,
      });
    }
    return respond({ jobId } satisfies StartResponse, 202, r);
  }

  async function handleJob(r: Req, id: string): Promise<Response> {
    if (!JOB_ID.test(id)) return fail('Job tidak ditemukan', 404, r);
    const store = jobs(r.env, id);
    const rec = await store.get();
    const owner = r.session ? `g:${r.session.sub}` : r.anon ? `a:${r.anon}` : null;
    // a guest who signed in mid-job still owns their anonymous jobs
    const allowed = rec && (rec.owner === owner || (r.anon !== null && rec.owner === `a:${r.anon}`));
    if (!rec || !allowed) return fail('Job tidak ditemukan', 404, r);

    const elapsed = Math.round((now() - rec.createdAt) / 1000);
    let result = rec.result;
    if (!result && now() - rec.createdAt > JOB_TIMEOUT_MS) {
      result = { verdict: 'service_error', mode: rec.mode, cases: [], note: 'Penilai tidak membalas dalam 5 menit. Coba lagi.', durationMs: 0 };
      await store.complete(result);
    }
    if (!result) return respond({ status: 'queued', elapsed } satisfies JobResponse, 200, r);

    const out: JobResponse = { status: 'done', elapsed, result, saved: null };
    if (rec.mode === 'submit' && result.verdict === 'accepted' && r.session && rec.owner === `g:${r.session.sub}`) {
      if (rec.saved === undefined) {
        const s = await saveAccepted(r, rec);
        await store.markSaved({ saved: s.saved, saveError: s.error, progress: s.progress });
        Object.assign(rec, { saved: s.saved, saveError: s.error, progress: s.progress });
      }
      out.saved = rec.saved ?? null;
      if (rec.saveError) out.saveError = rec.saveError;
      if (rec.progress) out.progress = rec.progress;
    }
    return respond(out, 200, r);
  }

  async function handleCallbackFromJudge(r: Req): Promise<Response> {
    const key = r.env.JUDGE_KEY;
    if (!key) return fail('not configured', 503);
    const body = await r.request.text();
    if (body.length > 200_000 || !(await verifySignature(body, r.request.headers.get('x-dojo-signature'), key))) {
      return fail('bad signature', 401);
    }
    let parsed: { job?: unknown; result?: unknown };
    try {
      parsed = JSON.parse(body) as typeof parsed;
    } catch {
      return fail('bad json', 400);
    }
    if (typeof parsed.job !== 'string' || !JOB_ID.test(parsed.job) || !parsed.result || typeof parsed.result !== 'object') {
      return fail('bad payload', 400);
    }
    const ok = await jobs(r.env, parsed.job).complete(parsed.result as JudgeResult);
    return respond({ ok }, ok ? 200 : 409);
  }

  // ---------- router ----------

  return {
    async fetch(request: Request, env: Env, _ctx?: ExecutionContext): Promise<Response> {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
      const cookies = parseCookies(request.headers.get('cookie'));
      const anon = cookies[ANON_COOKIE];
      const r: Req = {
        request,
        env,
        url,
        secure: url.protocol === 'https:',
        session: await openSession(cookies[SESSION_COOKIE], env.SESSION_SECRET, now()),
        anon: anon && JOB_ID.test(anon) ? anon : null,
        cookies: [],
      };
      const { pathname } = url;
      try {
        if (request.method === 'GET') {
          if (pathname === '/api/course') return respond(courseResponse(), 200, undefined, { 'cache-control': 'public, max-age=60' });
          if (pathname.startsWith('/api/lessons/')) return handleLesson(decodeURIComponent(pathname.slice('/api/lessons/'.length)));
          if (pathname.startsWith('/api/jobs/')) return await handleJob(r, pathname.slice('/api/jobs/'.length));
          if (pathname === '/api/me') return await handleMe(r);
          if (pathname === '/api/auth/login') return handleLogin(r);
          if (pathname === '/api/auth/callback') return await handleCallback(r);
        } else if (request.method === 'POST') {
          if (pathname === '/api/run') return await handleStart(r, 'run');
          if (pathname === '/api/submit') return await handleStart(r, 'submit');
          if (pathname === '/api/judge/callback') return await handleCallbackFromJudge(r);
          if (pathname === '/api/auth/logout') {
            if (!sameOrigin(request, url)) return fail('Permintaan lintas origin tidak diizinkan.', 403);
            clearSession(r);
            return respond({ ok: true }, 200, r);
          }
        }
        return fail('Tidak ditemukan', 404);
      } catch (err) {
        console.error('unhandled error', err instanceof Error ? err.stack : err);
        return fail('Terjadi kesalahan di server.', 500);
      }
    },
  };
}

export default createApp();
