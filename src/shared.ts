// Types shared by the Worker (src/) and the browser app (web/).

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface LessonMeta {
  id: string;
  title: string;
  summary: string;
  difficulty: Difficulty;
  xp: number;
}

export interface CourseModule {
  id: string;
  title: string;
  lessons: LessonMeta[];
}

export interface CourseResponse {
  title: string;
  tagline: string;
  totalXp: number;
  modules: CourseModule[];
}

export interface LessonResponse extends LessonMeta {
  html: string;
  /** Path of the student's file inside the Laravel app, e.g. app/Models/Post.php */
  file: string;
  starter: string;
  hints: string[];
  samplesHtml: string;
  counts: { sample: number; hidden: number };
}

export type Verdict =
  | 'accepted'
  | 'wrong_answer'
  | 'compile_error'
  | 'runtime_error'
  | 'time_limit'
  | 'service_error';

export interface CaseResult {
  label: string;
  kind: 'sample' | 'hidden';
  passed: boolean;
  message?: string;
}

export interface JudgeResult {
  verdict: Verdict;
  mode: 'run' | 'submit';
  cases: CaseResult[];
  stdout?: string;
  stderr?: string;
  note?: string;
  durationMs: number;
}

export interface ProgressEntry {
  at: string;
  xp: number;
}
export type Progress = Record<string, ProgressEntry>;

export interface StartResponse {
  jobId: string;
}

export interface JobResponse {
  status: 'queued' | 'done';
  /** Seconds since the job was created. */
  elapsed: number;
  result?: JudgeResult;
  /** true = saved to Google Drive, false = tried and failed, null = not applicable. */
  saved?: boolean | null;
  saveError?: string;
  progress?: Progress;
}

export interface MeResponse {
  user: { email: string; name: string | null; picture: string | null } | null;
  progress: Progress;
  folderUrl: string | null;
}

export interface ApiError {
  error: string;
}
