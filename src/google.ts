// Google sign-in and per-student storage in the student's own Google Drive.
//
// Scope `drive.file` only lets the app see files it created itself. The app keeps one visible
// folder, "Laravel Dojo", in the student's Drive with progress.json and solution-<lesson>.php.

import type { Session } from './auth';
import type { Progress } from './shared';

export const GOOGLE_SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'Laravel Dojo';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const PROGRESS_FILE = 'progress.json';

export class GoogleError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
}

export async function exchangeCode(
  f: typeof fetch,
  args: { clientId: string; clientSecret: string; code: string; redirectUri: string },
): Promise<TokenResponse & { access_token: string }> {
  const res = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: args.clientId,
      client_secret: args.clientSecret,
      code: args.code,
      redirect_uri: args.redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const body = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !body.access_token) throw new GoogleError(res.status, body.error ?? 'token exchange failed');
  return body as TokenResponse & { access_token: string };
}

export async function refreshAccess(
  f: typeof fetch,
  args: { clientId: string; clientSecret: string; refresh: string },
): Promise<{ access: string; expiresIn: number }> {
  const res = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: args.clientId,
      client_secret: args.clientSecret,
      refresh_token: args.refresh,
      grant_type: 'refresh_token',
    }),
  });
  const body = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !body.access_token) throw new GoogleError(401, body.error ?? 'refresh failed');
  return { access: body.access_token, expiresIn: body.expires_in ?? 3600 };
}

export async function getUserInfo(f: typeof fetch, access: string) {
  const res = await f('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${access}` } });
  if (!res.ok) throw new GoogleError(res.status, 'userinfo failed');
  return (await res.json()) as { sub: string; email: string; name?: string; picture?: string };
}

export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;

export class Drive {
  constructor(
    private readonly access: string,
    private readonly f: typeof fetch,
  ) {}

  private async call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await this.f(url, { ...init, headers: { authorization: `Bearer ${this.access}`, ...init.headers } });
    if (!res.ok) throw new GoogleError(res.status, `Drive ${res.status} for ${init.method ?? 'GET'} ${new URL(url).pathname}`);
    return (await res.json()) as T;
  }

  private async findOne(q: string): Promise<string | null> {
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', `${q} and trashed=false`);
    url.searchParams.set('fields', 'files(id)');
    url.searchParams.set('pageSize', '1');
    const r = await this.call<{ files: { id: string }[] }>(url.toString());
    return r.files[0]?.id ?? null;
  }

  findFolder(): Promise<string | null> {
    return this.findOne(`name='${FOLDER_NAME}' and mimeType='${FOLDER_MIME}'`);
  }

  async ensureFolder(known: string | null): Promise<string> {
    if (known) {
      try {
        const r = await this.call<{ id: string; trashed?: boolean }>(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(known)}?fields=id,trashed`,
        );
        if (!r.trashed) return r.id;
      } catch (e) {
        if (!(e instanceof GoogleError && e.status === 404)) throw e;
      }
    }
    const found = await this.findFolder();
    if (found) return found;
    const r = await this.call<{ id: string }>('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
    });
    return r.id;
  }

  async readProgress(folderId: string): Promise<Progress> {
    const id = await this.findOne(`name='${PROGRESS_FILE}' and '${folderId}' in parents`);
    if (!id) return {};
    const res = await this.f(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, {
      headers: { authorization: `Bearer ${this.access}` },
    });
    if (!res.ok) throw new GoogleError(res.status, 'Drive read failed');
    return parseProgress(await res.text());
  }

  /** Create or overwrite a file by name inside the folder. */
  async writeFile(folderId: string, name: string, content: string, mime: string): Promise<void> {
    const existing = await this.findOne(`name='${name.replace(/'/g, "\\'")}' and '${folderId}' in parents`);
    if (existing) {
      await this.call(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing)}?uploadType=media&fields=id`, {
        method: 'PATCH',
        headers: { 'content-type': mime },
        body: content,
      });
      return;
    }
    const boundary = `dojo${crypto.randomUUID()}`;
    const body =
      `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify({ name, parents: [folderId] }) +
      `\r\n--${boundary}\r\ncontent-type: ${mime}\r\n\r\n${content}\r\n--${boundary}--`;
    await this.call('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST',
      headers: { 'content-type': `multipart/related; boundary=${boundary}` },
      body,
    });
  }

  writeProgress(folderId: string, progress: Progress): Promise<void> {
    return this.writeFile(folderId, PROGRESS_FILE, JSON.stringify({ version: 1, completed: progress }, null, 2), 'application/json');
  }
}

export function parseProgress(content: string | undefined): Progress {
  if (!content) return {};
  try {
    const parsed = JSON.parse(content) as { completed?: Record<string, { at?: unknown; xp?: unknown }> };
    const out: Progress = {};
    for (const [id, v] of Object.entries(parsed.completed ?? {})) {
      if (v && typeof v.at === 'string' && typeof v.xp === 'number') out[id] = { at: v.at, xp: v.xp };
    }
    return out;
  } catch {
    return {};
  }
}

/** Returns a session with a fresh access token, refreshing it if it is about to expire. */
export async function withFreshAccess(
  f: typeof fetch,
  session: Session,
  creds: { clientId: string; clientSecret: string },
  now: number,
): Promise<Session> {
  if (session.accessExp - 60_000 > now) return session;
  if (!session.refresh) throw new GoogleError(401, 'no refresh token');
  const r = await refreshAccess(f, { ...creds, refresh: session.refresh });
  return { ...session, access: r.access, accessExp: now + r.expiresIn * 1000 };
}
