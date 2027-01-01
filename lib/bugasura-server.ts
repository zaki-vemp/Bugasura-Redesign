import type { ServerSession } from './server-session';

const BUGASURA_API_ORIGIN = 'https://api.bugasura.io';

export const ALLOWED_GET_PATHS = new Set([
  '/users/get',
  '/teams/list',
  '/teams/get',
  '/teamUsers/get',
  '/projects/list',
  '/projects/get',
  '/sprints/list',
  '/issues/list',
  '/issues/get',
  '/issues/assignees/get',
  '/issues/comments/list',
  '/issues/attachments/get',
  '/requirements/list',
  '/requirement/get',
  '/requirementcomments/list',
  '/projectFolders/get',
]);

export const ALLOWED_POST_PATHS = new Set([
  '/projectUsers/get',
  '/sprints/add',
  '/sprints/update',
  '/issues/add',
  '/issues/update',
  '/issues/delete',
  '/issues/assignees/add',
  '/issues/assignees/remove',
  '/issues/comments/add',
  '/issues/comments/update',
  '/issues/comments/delete',
  '/issues/attachments/delete',
  '/requirement/add',
  '/requirement/update',
  '/requirement/delete',
  '/requirementcomments/add',
  '/requirementcomments/update',
  '/requirementcomments/delete',
]);

export interface BugasuraResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data?: T & { message?: string };
  error?: string;
}

function buildAuthHeader(session: Pick<ServerSession, 'scheme' | 'token'>): string {
  return `${session.scheme} ${session.token}`;
}

const UPSTREAM_TIMEOUT_MS = 12_000;

export async function bugasuraGet<T = Record<string, unknown>>(
  session: Pick<ServerSession, 'scheme' | 'token'>,
  path: string,
  params?: Record<string, string | number | undefined | null>,
  timeoutMs = UPSTREAM_TIMEOUT_MS
): Promise<BugasuraResult<T>> {
  if (!ALLOWED_GET_PATHS.has(path)) {
    return { ok: false, status: 400, error: 'Unsupported endpoint.' };
  }

  const url = new URL(path, BUGASURA_API_ORIGIN);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && String(value) !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: buildAuthHeader(session),
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || (body && body.status && body.status !== 'OK')) {
      return {
        ok: false,
        status: res.ok ? 400 : res.status,
        error:
          (typeof body?.message === 'string' && body.message) ||
          `Bugasura request failed (${res.status}).`,
      };
    }

    return { ok: true, status: res.status, data: (body || {}) as T & { message?: string } };
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout ? 'Bugasura API request timed out.' : 'Unable to reach Bugasura API.',
    };
  }
}

export async function bugasuraPostForm<T = Record<string, unknown>>(
  session: Pick<ServerSession, 'scheme' | 'token'>,
  path: string,
  fields: Record<string, string | number | undefined | null>,
  timeoutMs = UPSTREAM_TIMEOUT_MS
): Promise<BugasuraResult<T>> {
  if (!ALLOWED_POST_PATHS.has(path)) {
    return { ok: false, status: 400, error: 'Unsupported endpoint.' };
  }

  const url = new URL(path, BUGASURA_API_ORIGIN);
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null) {
      form.append(key, String(value));
    }
  }

  try {
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(session),
        Accept: 'application/json',
      },
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || (body && body.status && body.status !== 'OK')) {
      return {
        ok: false,
        status: res.ok ? 400 : res.status,
        error:
          (typeof body?.message === 'string' && body.message) ||
          `Bugasura request failed (${res.status}).`,
      };
    }

    return { ok: true, status: res.status, data: (body || {}) as T & { message?: string } };
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout ? 'Bugasura API request timed out.' : 'Unable to reach Bugasura API.',
    };
  }
}

export function requireIntParam(raw: unknown, label: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  void label;
  return num;
}
