// Turns content/ (Markdown + Rust files in the GitHub repo) into src/generated/content.json,
// which is bundled into the Worker. This is the "build" half of: git push -> CI -> deploy.
//
// The build is strict on purpose: a broken lesson fails CI instead of reaching students.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import hljs from 'highlight.js/lib/core';
import php from 'highlight.js/lib/languages/php';
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import type { Bundle, ServerLesson } from '../src/content-types';
import type { Difficulty } from '../src/shared';

hljs.registerLanguage('php', php);

const extractTestNames = (src: string) => [...src.matchAll(/function\s+(test_(?:sample|hidden)_\w+)\s*\(/g)].map((m) => m[1] as string);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_XP: Record<Difficulty, number> = { easy: 10, medium: 20, hard: 30 };

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const marked = new Marked(
  markedHighlight({
    langPrefix: 'hljs language-',
    highlight(code, lang) {
      return lang === 'php' ? hljs.highlight(code, { language: 'php' }).value : escapeHtml(code);
    },
  }),
);

class ContentError extends Error {}

function read(dir: string, file: string, required: boolean): string | null {
  const p = join(dir, file);
  if (!existsSync(p)) {
    if (required) throw new ContentError(`${dir}: missing ${file}`);
    return null;
  }
  return readFileSync(p, 'utf8');
}

function asString(v: unknown, field: string, where: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new ContentError(`${where}: "${field}" is required`);
  return v.trim();
}

export function buildBundle(root = ROOT): Bundle {
  const contentDir = join(root, 'content');
  const course = JSON.parse(readFileSync(join(contentDir, 'course.json'), 'utf8')) as {
    title: string;
    tagline: string;
    modules: { id: string; title: string; lessons: string[] }[];
  };

  const lessonsDir = join(contentDir, 'lessons');
  const onDisk = new Set(readdirSync(lessonsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name));
  const listed = new Set<string>();
  const lessons: Record<string, ServerLesson> = {};

  for (const mod of course.modules) {
    for (const id of mod.lessons) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new ContentError(`course.json: invalid lesson id "${id}"`);
      if (listed.has(id)) throw new ContentError(`course.json: lesson "${id}" is listed twice`);
      listed.add(id);
      if (!onDisk.has(id)) throw new ContentError(`course.json lists "${id}" but content/lessons/${id}/ does not exist`);
      lessons[id] = buildLesson(join(lessonsDir, id), id, mod.id);
    }
  }
  for (const id of onDisk) {
    if (!listed.has(id)) throw new ContentError(`content/lessons/${id}/ exists but is not listed in course.json`);
  }

  return {
    course: {
      title: course.title,
      tagline: course.tagline,
      modules: course.modules.map((m) => ({ id: m.id, title: m.title, lessonIds: m.lessons })),
    },
    lessons,
  };
}

function buildLesson(dir: string, id: string, moduleId: string): ServerLesson {
  const where = `lesson "${id}"`;
  const parsed = matter(read(dir, 'lesson.md', true) as string);
  const fm = parsed.data as Record<string, unknown>;

  const difficulty = fm.difficulty as Difficulty;
  if (!(difficulty in DEFAULT_XP)) throw new ContentError(`${where}: difficulty must be easy, medium or hard`);
  const xp = fm.xp === undefined ? DEFAULT_XP[difficulty] : Number(fm.xp);
  if (!Number.isInteger(xp) || xp <= 0) throw new ContentError(`${where}: xp must be a positive integer`);
  const file = asString(fm.file, 'file', where);
  if (!/^[A-Za-z0-9_./-]+\.php$/.test(file) || file.includes('..')) throw new ContentError(`${where}: invalid file path "${file}"`);
  const hints = Array.isArray(fm.hints) ? fm.hints.map((h) => String(h)) : [];

  const starter = read(dir, 'starter.php', true) as string;
  read(dir, 'solution.php', true);
  const samples = read(dir, 'samples.php', true) as string;
  const hidden = read(dir, 'hidden.php', true) as string;
  const sampleNames = extractTestNames(samples);
  const hiddenNames = extractTestNames(hidden);
  if (sampleNames.length === 0 || sampleNames.some((n) => !n.startsWith('test_sample_'))) throw new ContentError(`${where}: samples.php needs test_sample_* methods only`);
  if (hiddenNames.length === 0 || hiddenNames.some((n) => !n.startsWith('test_hidden_'))) throw new ContentError(`${where}: hidden.php needs test_hidden_* methods only`);
  const all = [...sampleNames, ...hiddenNames];
  const dup = all.find((n, i) => all.indexOf(n) !== i);
  if (dup) throw new ContentError(`${where}: duplicate test name "${dup}"`);

  const shown = samples.replace(/^<\?php\s*/, '').trim();
  return {
    id,
    moduleId,
    title: asString(fm.title, 'title', where),
    summary: asString(fm.summary, 'summary', where),
    difficulty,
    xp,
    file,
    html: marked.parse(parsed.content, { async: false }) as string,
    starter,
    hints,
    samplesHtml: `<pre><code class="hljs language-php">${hljs.highlight(shown, { language: 'php' }).value}</code></pre>`,
    counts: { sample: sampleNames.length, hidden: hiddenNames.length },
  };
}

function main(): void {
  try {
    const bundle = buildBundle();
    const out = join(ROOT, 'src', 'generated', 'content.json');
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(bundle));
    const lessons = Object.values(bundle.lessons);
    const tests = lessons.reduce((n, l) => n + l.counts.sample + l.counts.hidden, 0); // hidden source stays out of the bundle
    console.log(`content: ${lessons.length} lessons, ${tests} tests -> src/generated/content.json`);
  } catch (err) {
    if (err instanceof ContentError) {
      console.error(`content error: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
