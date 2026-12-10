import type {
  CourseResponse,
  JobResponse,
  JudgeResult,
  LessonMeta,
  LessonResponse,
  MeResponse,
  Progress,
} from '../../src/shared';
import { ApiFailure, api } from './api';
import { createEditor, type EditorHandle } from './editor';
import { beltFor, colorizeDiagnostics, esc, inlineCode, seconds } from './format';
import './styles.css';

// ------------------------------------------------------------------ state

const GUEST_KEY = 'ld:progress:v1';
const LAST_KEY = 'ld:last';
const codeKey = (id: string) => `ld:code:${id}`;

/** Judging runs in GitHub Actions: poll every 2 s, give up after 5 minutes. */
const POLL_MS = 2000;
const JOB_TIMEOUT_MS = 5 * 60 * 1000;

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage can be unavailable (private mode); the app still works */
    }
  },
};

function loadGuest(): Progress {
  try {
    const parsed = JSON.parse(store.get(GUEST_KEY) ?? '{}') as Progress;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface LastRun {
  lessonId: string;
  mode: 'run' | 'submit';
  result: JudgeResult;
  saved: boolean | null;
  saveError?: string;
}

interface RunningJob {
  lessonId: string;
  mode: 'run' | 'submit';
  /** null until POST /api/run|submit answered. */
  jobId: string | null;
  startedAt: number;
  /** Seconds, from the server when it last answered, otherwise counted locally. */
  elapsed: number;
}

const state = {
  course: null as CourseResponse | null,
  lessons: new Map<string, LessonResponse>(),
  currentId: '',
  me: { user: null, progress: {}, folderUrl: null } as MeResponse,
  guest: loadGuest(),
  job: null as RunningJob | null,
  hintsShown: new Map<string, number>(),
  last: null as LastRun | null,
  error: null as string | null,
};

const progress = (): Progress => (state.me.user ? state.me.progress : state.guest);
const isDone = (id: string) => Object.hasOwn(progress(), id);

// ------------------------------------------------------------------ course helpers

const DIFFICULTY: Record<LessonMeta['difficulty'], string> = { easy: 'Mudah', medium: 'Sedang', hard: 'Sulit' };

function flatLessons(): LessonMeta[] {
  return state.course?.modules.flatMap((m) => m.lessons) ?? [];
}
function moduleIndexOf(id: string): number {
  return state.course?.modules.findIndex((m) => m.lessons.some((l) => l.id === id)) ?? 0;
}
function nextLessonId(id: string): string | null {
  const all = flatLessons();
  const i = all.findIndex((l) => l.id === id);
  return i >= 0 ? (all[i + 1]?.id ?? null) : null;
}
function doneXp(lessons: LessonMeta[]): number {
  return lessons.reduce((sum, l) => sum + (isDone(l.id) ? l.xp : 0), 0);
}

// ------------------------------------------------------------------ DOM

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const app = $('app');
const el = {
  belt: $('belt'),
  xp: $('xp'),
  account: $('account'),
  sidebar: $('sidebar'),
  problem: $('problem'),
  console: $('console'),
  fileName: $('fileName'),
  run: $<HTMLButtonElement>('runBtn'),
  submit: $<HTMLButtonElement>('submitBtn'),
  reset: $<HTMLButtonElement>('resetBtn'),
  menu: $<HTMLButtonElement>('menuBtn'),
  toast: $('toast'),
};

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl';
el.run.title = `Jalankan tes contoh (${mod}+Enter)`;
el.submit.title = `Kirim untuk dinilai dengan tes contoh dan tes tersembunyi (${mod}+Shift+Enter)`;

let toastTimer = 0;
function toast(message: string): void {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), 4800);
}

// ------------------------------------------------------------------ editor

let saveTimer = 0;
const editor: EditorHandle = createEditor($('editor'), {
  onChange(code) {
    window.clearTimeout(saveTimer);
    const id = state.currentId;
    saveTimer = window.setTimeout(() => id && store.set(codeKey(id), code), 300);
  },
  onRun: () => void execute('run'),
  onSubmit: () => void execute('submit'),
});

// ------------------------------------------------------------------ header: belt + account

function buildBelt(): void {
  if (!state.course) return;
  el.belt.innerHTML = '';
  state.course.modules.forEach((m, i) => {
    const xp = m.lessons.reduce((s, l) => s + l.xp, 0);
    const seg = document.createElement('div');
    seg.className = 'belt-seg';
    seg.style.flexGrow = String(xp);
    seg.title = `Sabuk ${beltFor(i).name}: ${m.title}`;
    const fill = document.createElement('div');
    fill.className = 'belt-fill';
    fill.style.setProperty('--c', beltFor(i).color);
    fill.dataset.module = m.id;
    seg.append(fill);
    el.belt.append(seg);
  });
}

function updateBelt(): void {
  const course = state.course;
  if (!course) return;
  course.modules.forEach((m) => {
    const total = m.lessons.reduce((s, l) => s + l.xp, 0);
    const fill = el.belt.querySelector<HTMLElement>(`[data-module="${CSS.escape(m.id)}"]`);
    if (fill) fill.style.width = `${total ? (doneXp(m.lessons) / total) * 100 : 0}%`;
  });
  const done = doneXp(flatLessons());
  el.belt.setAttribute('aria-valuenow', String(done));
  el.belt.setAttribute('aria-valuemax', String(course.totalXp));
  // Rank = the highest belt whose module is fully complete.
  let earned = -1;
  course.modules.forEach((m, i) => {
    if (earned === i - 1 && m.lessons.every((l) => isDone(l.id))) earned = i;
  });
  const rank = `Sabuk ${earned >= 0 ? beltFor(earned).name : 'putih'}`;
  el.xp.innerHTML = `<strong>${rank}</strong><span>${done} dari ${course.totalXp} XP</span>`;
  el.belt.setAttribute('aria-valuetext', `${rank}, ${done} dari ${course.totalXp} XP`);
}

const GOOGLE_MARK =
  '<svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function initials(name: string | null, email: string): string {
  const source = name?.trim() || email.split('@')[0] || '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase() || '?';
}

function renderAccount(): void {
  const user = state.me.user;
  if (!user) {
    el.account.innerHTML = `<a class="btn btn-ink" href="/api/auth/login" aria-label="Masuk dengan Google">${GOOGLE_MARK}<span class="label">Masuk dengan Google</span></a>`;
    return;
  }
  const avatar = user.picture
    ? `<img src="${esc(user.picture)}" alt="" width="28" height="28" referrerpolicy="no-referrer" />`
    : `<span class="avatar-initials" aria-hidden="true">${esc(initials(user.name, user.email))}</span>`;
  const folder = state.me.folderUrl
    ? `<a href="${esc(state.me.folderUrl)}" target="_blank" rel="noopener noreferrer">Buka folder progres di Google Drive</a>`
    : '<p class="user-pop-note">Folder progres di Google Drive dibuat setelah jawaban pertamamu diterima.</p>';
  el.account.innerHTML = `
    <details class="user-menu">
      <summary aria-label="Menu akun ${esc(user.email)}">${avatar}<span class="label">${esc(user.name ?? user.email)}</span></summary>
      <div class="user-pop">
        <p class="user-pop-email">${esc(user.email)}</p>
        ${folder}
        <button type="button" id="logoutBtn">Keluar</button>
      </div>
    </details>`;
  $('logoutBtn').addEventListener('click', async () => {
    try {
      await api.logout();
    } catch {
      /* the cookie is cleared server-side; if the request failed we still reset the UI */
    }
    state.me = { user: null, progress: {}, folderUrl: null };
    renderAll();
    toast('Kamu sudah keluar. Progres di perangkat ini tetap tersimpan.');
  });
}

// ------------------------------------------------------------------ sidebar

function renderSidebar(): void {
  const course = state.course;
  if (!course) return;
  let n = 0;
  const modules = course.modules
    .map((m, i) => {
      const belt = beltFor(i);
      const done = m.lessons.filter((l) => isDone(l.id)).length;
      const items = m.lessons
        .map((l) => {
          n++;
          return `
          <button type="button" class="lesson-btn ${isDone(l.id) ? 'is-done' : ''}" data-lesson="${esc(l.id)}"
            style="--c:${belt.color}" ${l.id === state.currentId ? 'aria-current="true"' : ''}
            title="${esc(l.summary)}">
            <span class="num" aria-hidden="true">${String(n).padStart(2, '0')}</span>
            <span>${esc(l.title)}<span class="sr-only">${isDone(l.id) ? ' (selesai)' : ''}</span></span>
          </button>`;
        })
        .join('');
      return `
        <section class="mod">
          <h2 class="mod-head" style="--c:${belt.color}">
            <span class="swatch" aria-hidden="true"></span>${esc(m.title)}
            <span class="count">${done} dari ${m.lessons.length}</span>
          </h2>
          ${items}
        </section>`;
    })
    .join('');

  const note = state.me.user
    ? ''
    : `<p class="side-note">Progresmu tersimpan di browser ini. <a href="/api/auth/login">Masuk dengan Google</a> agar progres dan jawabanmu tersimpan di Google Drive milikmu sendiri.</p>`;
  el.sidebar.innerHTML = modules + note;
}

// ------------------------------------------------------------------ problem panel

function renderProblem(lesson: LessonResponse | null): void {
  if (!lesson) {
    el.problem.innerHTML = state.error
      ? `<p>${esc(state.error)}</p>`
      : '<p class="skeleton">Memuat pelajaran…</p>';
    return;
  }
  const samples = `<details class="section samples" open>
         <summary>Tes contoh</summary>
         <p class="muted">Jalankan menguji kodemu dengan tes ini. Kirim juga menjalankan ${lesson.counts.hidden} tes tersembunyi.</p>
         ${lesson.samplesHtml}
       </details>`;
  const hints = lesson.hints.length
    ? `<section class="section" id="hints">${renderHints(lesson)}</section>`
    : '';

  const all = flatLessons();
  const index = all.findIndex((l) => l.id === lesson.id) + 1;
  const mod = state.course?.modules[moduleIndexOf(lesson.id)];
  const tests = lesson.counts.sample + lesson.counts.hidden;
  el.problem.innerHTML = `
    <p class="kicker">Pelajaran ${index} dari ${all.length}${mod ? `, ${esc(mod.title)}` : ''}. ${DIFFICULTY[lesson.difficulty]}, ${lesson.xp} XP, ${tests} tes.</p>
    <h1>${esc(lesson.title)}</h1>
    <p class="lead">${esc(lesson.summary)}</p>
    <div class="prose">${lesson.html}</div>
    ${samples}
    ${hints}`;
  el.problem.scrollTop = 0;
}

function renderHints(lesson: LessonResponse): string {
  const shown = state.hintsShown.get(lesson.id) ?? 0;
  const list = lesson.hints
    .slice(0, shown)
    .map((h) => `<li>${inlineCode(esc(h))}</li>`)
    .join('');
  const left = lesson.hints.length - shown;
  const more = left
    ? `<p class="hint-more"><button type="button" class="link-btn" id="hintBtn">${shown === 0 ? 'Tampilkan petunjuk' : 'Tampilkan petunjuk berikutnya'}</button> sisa ${left}</p>`
    : '';
  return `<h2>Butuh bantuan?</h2>
    ${list ? `<ol class="hint-list">${list}</ol>` : ''}
    ${more}`;
}

// ------------------------------------------------------------------ console

function renderConsole(): void {
  const lesson = state.lessons.get(state.currentId);
  const job = state.job;
  if (job && job.lessonId === state.currentId) {
    el.console.innerHTML = `<p class="working">Menunggu penilai… <span id="jobElapsed">${job.elapsed}</span> dtk</p>
      <p class="console-empty">${job.mode === 'submit' ? 'Tes contoh dan tes tersembunyi' : 'Tes contoh'} dijalankan dengan PHPUnit di GitHub Actions. Biasanya selesai dalam waktu kurang dari satu menit.</p>`;
    return;
  }
  if (state.error && (!state.last || state.last.lessonId !== state.currentId)) {
    el.console.innerHTML = `<div class="verdict bad"><h3>Ada masalah</h3></div><p class="console-empty">${esc(state.error)}</p>`;
    return;
  }
  const last = state.last;
  if (!last || last.lessonId !== state.currentId || !lesson) {
    const elsewhere = job
      ? `<p class="console-empty">Penilaian untuk pelajaran lain masih berjalan. Jalankan dan Kirim bisa dipakai lagi setelah selesai.</p>`
      : '';
    el.console.innerHTML = `${elsewhere}<p class="console-empty">Jalankan menguji kodemu dengan tes contoh. Kirim juga menjalankan tes tersembunyi. <kbd>${mod}+Enter</kbd> menjalankan, <kbd>${mod}+Shift+Enter</kbd> mengirim.</p>`;
    return;
  }

  const r = last.result;
  let body = '';
  if (r.stderr && (r.verdict === 'compile_error' || r.verdict === 'runtime_error')) {
    body += `<pre class="diag">${colorizeDiagnostics(r.stderr)}</pre>`;
  }
  body += casesHtml(r);
  if (r.stdout) {
    body += `<p class="out-label">Keluaran</p><pre class="out">${esc(r.stdout)}</pre>`;
  }
  el.console.innerHTML = verdictHead(r) + afterAccepted(last, lesson) + body;
  el.console.scrollTop = 0;
}

function verdictHead(r: JudgeResult): string {
  const total = r.cases.length;
  const failed = r.cases.filter((c) => !c.passed).length;
  const time = seconds(r.durationMs);
  let cls = 'info';
  let title = '';
  let sub = '';
  switch (r.verdict) {
    case 'accepted':
      cls = 'ok';
      if (r.mode === 'submit') {
        title = 'Diterima';
        sub = `Semua ${total} tes lulus dalam ${time}.`;
      } else {
        title = 'Tes contoh lulus';
        sub = 'Kirim untuk menjalankan tes tersembunyi juga.';
      }
      break;
    case 'wrong_answer':
      cls = 'bad';
      title = r.mode === 'submit' ? 'Belum tepat' : 'Tes contoh gagal';
      sub = r.note ?? `${failed} dari ${total} tes gagal.`;
      break;
    case 'compile_error':
      cls = 'bad';
      title = 'Ada error';
      sub = r.note ?? 'Perbaiki error di bawah, lalu jalankan lagi.';
      break;
    case 'runtime_error':
      cls = 'bad';
      title = 'Berhenti di tengah jalan';
      sub = r.note ?? '';
      break;
    case 'time_limit':
      cls = 'bad';
      title = 'Terlalu lama';
      sub = r.note ?? '';
      break;
    case 'service_error':
      title = 'Penilai tidak tersedia';
      sub = r.note ?? 'Coba lagi sebentar lagi.';
      break;
  }
  return `<div class="verdict ${cls}"><h3>${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
}

/** PHPUnit-style list: one line per test, then the failure messages and a summary. */
function casesHtml(r: JudgeResult): string {
  if (!r.cases.length) return '';
  const failed = r.cases.filter((c) => !c.passed);
  const passed = r.cases.length - failed.length;
  const lines = r.cases
    .map((c) => `<span class="${c.passed ? 'ok' : 'fail'}">${c.passed ? '✓' : '✗'}</span> ${esc(c.label)}`)
    .join('\n');
  const details = failed.filter((c) => c.message);
  const detailText = details.length
    ? `\n\n<span class="dim">Gagal:</span>\n` +
      details.map((c, i) => `\n${i + 1}) ${esc(c.label)}\n${esc(c.message ?? '')}`).join('\n')
    : '';
  const summary = failed.length
    ? `\n\n<span class="fail">GAGAL</span> <span class="dim">Tes: ${r.cases.length}, lulus: ${passed}, gagal: ${failed.length}.</span>`
    : `\n\n<span class="ok">OK</span> <span class="dim">(${r.cases.length} tes)</span>`;
  return `<pre class="cargo"><span class="dim">Menjalankan ${r.cases.length} tes</span>\n\n${lines}${detailText}${summary}</pre>`;
}

function afterAccepted(last: LastRun, lesson: LessonResponse): string {
  if (last.mode !== 'submit' || last.result.verdict !== 'accepted') return '';
  const next = nextLessonId(lesson.id);
  const nextBtn = next ? `<button type="button" class="btn btn-primary" id="nextBtn">Pelajaran berikutnya</button>` : '';
  let note: string;
  if (state.me.user) {
    if (last.saved) {
      note = state.me.folderUrl
        ? `<p>Tersimpan di <a href="${esc(state.me.folderUrl)}" target="_blank" rel="noopener noreferrer">folder Laravel Dojo di Google Drive</a>.</p>`
        : '<p>Tersimpan di Google Drive kamu.</p>';
    } else {
      note = `<p class="warn">${esc(last.saveError ?? 'Jawaban ini belum tersimpan di Google Drive. Kirim lagi untuk mencoba ulang.')}</p>`;
    }
  } else {
    note = '<p>Tersimpan di browser ini. <a href="/api/auth/login">Masuk dengan Google</a> agar tersimpan di Google Drive milikmu.</p>';
  }
  return `<div class="after">${nextBtn}${note}</div>`;
}

// ------------------------------------------------------------------ actions

function setBusy(busy: boolean): void {
  el.run.disabled = busy;
  el.submit.disabled = busy;
  el.console.setAttribute('aria-busy', String(busy));
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

let tickTimer = 0;
function startTicker(job: RunningJob): void {
  window.clearInterval(tickTimer);
  tickTimer = window.setInterval(() => {
    if (state.job !== job) return window.clearInterval(tickTimer);
    job.elapsed = Math.max(job.elapsed, Math.floor((Date.now() - job.startedAt) / 1000));
    const span = document.getElementById('jobElapsed');
    if (span) span.textContent = String(job.elapsed);
  }, 1000);
}

async function execute(mode: 'run' | 'submit'): Promise<void> {
  const lesson = state.lessons.get(state.currentId);
  if (!lesson || state.job) return;
  const code = editor.getCode();
  window.clearTimeout(saveTimer);
  store.set(codeKey(lesson.id), code);

  const job: RunningJob = { lessonId: lesson.id, mode, jobId: null, startedAt: Date.now(), elapsed: 0 };
  state.error = null;
  if (state.last?.lessonId === lesson.id) state.last = null;
  state.job = job;
  setBusy(true);
  renderConsole();
  startTicker(job);
  if (app.dataset.view === 'task') setView('code');

  let res: JobResponse | null = null;
  let error: string | null = null;
  try {
    job.jobId = (await (mode === 'run' ? api.run : api.submit)(lesson.id, code)).jobId;
    for (;;) {
      await sleep(POLL_MS);
      try {
        res = await api.job(job.jobId);
      } catch (err) {
        // A blip while polling should not lose the job; give up only on a real answer from the server.
        if (!(err instanceof ApiFailure) || err.status === 0 || err.status >= 500) {
          if (Date.now() - job.startedAt > JOB_TIMEOUT_MS) throw err;
          continue;
        }
        throw err;
      }
      job.elapsed = Math.max(job.elapsed, Math.floor(res.elapsed));
      if (res.status === 'done') break;
      if (Date.now() - job.startedAt > JOB_TIMEOUT_MS) {
        error =
          'Penilai belum memberi hasil setelah 5 menit. GitHub Actions mungkin sedang sibuk atau bermasalah. Coba jalankan lagi beberapa saat lagi.';
        res = null;
        break;
      }
    }
  } catch (err) {
    error = err instanceof ApiFailure ? err.message : 'Ada masalah. Coba lagi.';
  }

  state.job = null;
  window.clearInterval(tickTimer);
  setBusy(false);
  if (res?.result) {
    state.last = { lessonId: lesson.id, mode, result: res.result, saved: res.saved ?? null, saveError: res.saveError };
    if (mode === 'submit' && res.result.verdict === 'accepted') recordCompletion(lesson, res);
  } else if (error || res) {
    if (state.currentId === lesson.id) state.error = error ?? 'Penilai tidak mengirim hasil. Coba lagi.';
    else toast(error ?? 'Penilai tidak mengirim hasil. Coba lagi.');
  }
  renderConsole();
}

function recordCompletion(lesson: LessonResponse, res: JobResponse): void {
  const first = !isDone(lesson.id);
  if (state.me.user) {
    if (res.progress) {
      state.me.progress = res.progress;
    } else if (first) {
      // Saving to Drive failed: show the win for this session; the console explains it was not saved.
      state.me.progress = { ...state.me.progress, [lesson.id]: { at: new Date().toISOString(), xp: lesson.xp } };
    }
    if (res.saved && !state.me.folderUrl) void refreshMe();
  } else if (first) {
    state.guest = { ...state.guest, [lesson.id]: { at: new Date().toISOString(), xp: lesson.xp } };
    store.set(GUEST_KEY, JSON.stringify(state.guest));
  }
  updateBelt();
  renderSidebar();

  if (!first) return;
  const modIndex = moduleIndexOf(lesson.id);
  const mod = state.course?.modules[modIndex];
  if (mod && mod.lessons.every((l) => isDone(l.id))) {
    toast(`Sabuk ${beltFor(modIndex).name} diraih. Modul ${mod.title} selesai.`);
  } else if (state.currentId !== lesson.id) {
    toast(`${lesson.title} diterima. +${lesson.xp} XP`);
  } else {
    toast(`+${lesson.xp} XP`);
  }
}

async function refreshMe(): Promise<void> {
  try {
    const me = await api.me();
    if (me.user) {
      state.me = me;
      renderAccount();
    }
  } catch {
    /* non-fatal */
  }
}

async function selectLesson(id: string, { push = true }: { push?: boolean } = {}): Promise<void> {
  if (!flatLessons().some((l) => l.id === id)) return;
  state.currentId = id;
  state.error = null;
  store.set(LAST_KEY, id);
  if (push && location.hash !== `#/lesson/${id}`) history.replaceState(null, '', `#/lesson/${id}`);
  closeNav();
  renderSidebar();
  renderConsole();

  let lesson = state.lessons.get(id) ?? null;
  if (!lesson) {
    renderProblem(null);
    try {
      lesson = await api.lesson(id);
      state.lessons.set(id, lesson);
    } catch (err) {
      if (state.currentId !== id) return;
      state.error = err instanceof ApiFailure ? err.message : 'Pelajaran ini gagal dimuat.';
      renderProblem(null);
      renderConsole();
      return;
    }
  }
  if (state.currentId !== id) return; // the student already clicked on to another lesson

  renderProblem(lesson);
  el.fileName.textContent = lesson.file;
  editor.setCode(store.get(codeKey(id)) ?? lesson.starter, { resetHistory: true });
  renderConsole();
  setView('task');
}

function resetCode(): void {
  const lesson = state.lessons.get(state.currentId);
  if (!lesson) return;
  editor.setCode(lesson.starter);
  store.set(codeKey(lesson.id), lesson.starter);
  toast(`Kode kembali ke versi awal. Undo (${mod}+Z) mengembalikan versimu.`);
}

// ------------------------------------------------------------------ small-screen navigation

function setView(view: 'task' | 'code'): void {
  app.dataset.view = view;
  $('tabTask').setAttribute('aria-selected', String(view === 'task'));
  $('tabCode').setAttribute('aria-selected', String(view === 'code'));
}
function closeNav(): void {
  app.classList.remove('nav-open');
  el.menu.setAttribute('aria-expanded', 'false');
}

// ------------------------------------------------------------------ events

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const lessonBtn = target.closest<HTMLElement>('[data-lesson]');
  if (lessonBtn?.dataset.lesson) return void selectLesson(lessonBtn.dataset.lesson);
  const tab = target.closest<HTMLElement>('.tabs [data-view]');
  if (tab) return setView(tab.dataset.view === 'code' ? 'code' : 'task');
  if (target.closest('#hintBtn')) {
    const lesson = state.lessons.get(state.currentId);
    if (lesson) {
      state.hintsShown.set(lesson.id, (state.hintsShown.get(lesson.id) ?? 0) + 1);
      const box = document.getElementById('hints');
      if (box) box.innerHTML = renderHints(lesson);
    }
    return;
  }
  if (target.closest('#nextBtn')) {
    const next = nextLessonId(state.currentId);
    if (next) void selectLesson(next);
    return;
  }
  // click outside the sidebar drawer closes it; click outside the account menu closes it
  if (app.classList.contains('nav-open') && !target.closest('#sidebar') && !target.closest('#menuBtn')) closeNav();
  const menu = document.querySelector<HTMLDetailsElement>('.user-menu');
  if (menu?.open && !target.closest('.user-menu')) menu.open = false;
});

el.run.addEventListener('click', () => void execute('run'));
el.submit.addEventListener('click', () => void execute('submit'));
el.reset.addEventListener('click', resetCode);
el.menu.addEventListener('click', () => {
  const open = app.classList.toggle('nav-open');
  el.menu.setAttribute('aria-expanded', String(open));
});
window.addEventListener('hashchange', () => {
  const id = /^#\/lesson\/([a-z0-9-]+)$/.exec(location.hash)?.[1];
  if (id && id !== state.currentId) void selectLesson(id, { push: false });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeNav();
});

// ------------------------------------------------------------------ boot

function renderAll(): void {
  renderAccount();
  updateBelt();
  renderSidebar();
  renderConsole();
}

function pickStartLesson(): string {
  const all = flatLessons();
  const fromHash = /^#\/lesson\/([a-z0-9-]+)$/.exec(location.hash)?.[1];
  const last = store.get(LAST_KEY);
  const candidates = [fromHash, last, all.find((l) => !isDone(l.id))?.id, all[0]?.id];
  return candidates.find((id): id is string => !!id && all.some((l) => l.id === id)) ?? '';
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const loginFailed = params.get('login') === 'failed';
  if (loginFailed) history.replaceState(null, '', location.pathname + location.hash);

  try {
    const [course, me] = await Promise.all([api.course(), api.me().catch(() => state.me)]);
    state.course = course;
    state.me = me;
  } catch (err) {
    state.error = err instanceof ApiFailure ? err.message : 'Kursus gagal dimuat.';
    renderProblem(null);
    return;
  }
  buildBelt();
  renderAll();
  if (loginFailed) toast('Masuk dengan Google belum berhasil. Coba lagi.');
  const start = pickStartLesson();
  if (start) await selectLesson(start, { push: !!location.hash });
}

void boot();
