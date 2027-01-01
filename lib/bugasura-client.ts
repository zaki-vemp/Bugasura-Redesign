import { DEFAULT_STATUSES } from './bugasura-utils';
import { wsClient } from './ws-client';
import type { WsActionName } from './ws-protocol';
import type {
  AuthScheme,
  BugasuraAttachment,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraTeam,
  BugasuraUser,
} from './types';
import type { MembersData, ProjectData, SessionData, WorkspaceData } from './query-keys';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const CSRF_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'bugasura-board',
};

const HTTP_TIMEOUT_MS = 15_000;

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer =
    typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS)
      : null;

  try {
    const res = await fetch(url, {
      ...init,
      signal: init?.signal ?? controller.signal,
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      throw new ApiError(json.error || `Request failed (${res.status}).`, res.status);
    }
    return json;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out while contacting Bugasura.', 504);
    }
    throw new ApiError(
      err instanceof Error && err.message ? err.message : 'Unable to reach server.',
      502
    );
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

/**
 * Prefers the persistent /ws WebSocket connection to our backend server.
 * Falls back cleanly to the matching /api/bugasura/* HTTP endpoint whenever
 * the socket is closed, disconnected mid-flight, or times out.
 */
async function callViaWsOrHttp<T>(
  action: WsActionName,
  params: Record<string, unknown>,
  httpFallback: () => Promise<T>,
  wsTimeoutMs = 15_000
): Promise<T> {
  if (typeof window !== 'undefined' && wsClient.isOpen()) {
    try {
      return await wsClient.request<T>(action, params, wsTimeoutMs);
    } catch (err) {
      if (err && typeof err === 'object' && 'wsFallback' in err && err.wsFallback) {
        return httpFallback();
      }
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status: unknown }).status) || 400
          : 400;
      const message = err instanceof Error ? err.message : 'Request failed.';
      throw new ApiError(message, status);
    }
  }
  return httpFallback();
}

export const bugasuraClient = {
  // Auth stays HTTP because HttpOnly cookies can only be set/cleared via HTTP responses.
  getSession(): Promise<SessionData> {
    return requestJson<SessionData>('/api/auth/session');
  },

  createSession(scheme: AuthScheme, token: string): Promise<SessionData> {
    return requestJson<SessionData>('/api/auth/session', {
      method: 'POST',
      headers: CSRF_HEADERS,
      body: JSON.stringify({ scheme, token }),
    });
  },

  deleteSession(): Promise<void> {
    return requestJson<Record<string, never>>('/api/auth/session', {
      method: 'DELETE',
      headers: CSRF_HEADERS,
    }).then(() => undefined);
  },

  // --- Independent asynchronous resource loaders ---

  getTeams(): Promise<BugasuraTeam[]> {
    return callViaWsOrHttp<BugasuraTeam[]>('teams.list', {}, () =>
      requestJson<{ teams?: BugasuraTeam[] }>('/api/bugasura/teams').then((j) => j.teams || [])
    );
  },

  getProjects(teamId: number): Promise<BugasuraProject[]> {
    return callViaWsOrHttp<BugasuraProject[]>('projects.list', { team_id: teamId }, () =>
      requestJson<{ projects?: BugasuraProject[] }>(
        `/api/bugasura/projects?team_id=${teamId}`
      ).then((j) => j.projects || [])
    );
  },

  getIssues(teamId: number, projectId: number): Promise<BugasuraIssue[]> {
    return callViaWsOrHttp<BugasuraIssue[]>(
      'issues.list',
      { team_id: teamId, project_id: projectId },
      () =>
        requestJson<{ issues?: BugasuraIssue[] }>(
          `/api/bugasura/issues?team_id=${teamId}&project_id=${projectId}`
        ).then((j) => j.issues || [])
    );
  },

  getProjectAssignees(
    teamId: number,
    issueKeys: number[]
  ): Promise<Record<number, BugasuraUser[]>> {
    if (issueKeys.length === 0) return Promise.resolve({});
    return callViaWsOrHttp<Record<number, BugasuraUser[]>>(
      'issues.assignees.batch',
      { team_id: teamId, issue_keys: issueKeys },
      () =>
        requestJson<{ assigneesByIssue?: Record<number, BugasuraUser[]> }>(
          `/api/bugasura/project-assignees?team_id=${teamId}&issue_keys=${issueKeys.join(',')}`
        ).then((j) => j.assigneesByIssue || {}),
      18_000
    );
  },

  getSprints(teamId: number, projectId: number): Promise<BugasuraSprint[]> {
    return callViaWsOrHttp<BugasuraSprint[]>(
      'sprints.list',
      { team_id: teamId, project_id: projectId },
      () =>
        requestJson<{ sprints?: BugasuraSprint[] }>(
          `/api/bugasura/sprints?team_id=${teamId}&project_id=${projectId}`
        ).then((j) => j.sprints || [])
    );
  },

  getMembers(teamId: number, projectId: number): Promise<MembersData> {
    return callViaWsOrHttp<MembersData>(
      'members.list',
      { team_id: teamId, project_id: projectId },
      () =>
        requestJson<Partial<MembersData>>(
          `/api/bugasura/members?team_id=${teamId}&project_id=${projectId}`
        ).then((j) => ({
          members: j.members || [],
          teamMembers: j.teamMembers || [],
        }))
    );
  },

  getFolders(teamId: number, projectId: number): Promise<BugasuraFolder[]> {
    return callViaWsOrHttp<BugasuraFolder[]>(
      'folders.list',
      { team_id: teamId, project_id: projectId },
      () =>
        requestJson<{ folders?: BugasuraFolder[] }>(
          `/api/bugasura/folders?team_id=${teamId}&project_id=${projectId}`
        ).then((j) => j.folders || [])
    );
  },

  // --- Backwards-compatible combined loaders ---

  getWorkspace(teamId?: number | null): Promise<WorkspaceData> {
    const query = teamId ? `?team_id=${teamId}` : '';
    return callViaWsOrHttp<WorkspaceData>(
      'workspace.get',
      teamId ? { team_id: teamId } : {},
      () =>
        requestJson<{
          teams?: WorkspaceData['teams'];
          activeTeamId?: number | null;
          projects?: WorkspaceData['projects'];
        }>(`/api/bugasura/workspace${query}`).then((json) => ({
          teams: json.teams || [],
          activeTeamId: json.activeTeamId ?? json.teams?.[0]?.team_id ?? null,
          projects: json.projects || [],
        }))
    );
  },

  getProject(teamId: number, projectId: number): Promise<ProjectData> {
    return callViaWsOrHttp<ProjectData>(
      'project.get',
      { team_id: teamId, project_id: projectId },
      () =>
        requestJson<Partial<ProjectData>>(
          `/api/bugasura/project?team_id=${teamId}&project_id=${projectId}`
        ).then((json) => ({
          statuses: json.statuses?.length ? json.statuses : DEFAULT_STATUSES,
          sprints: json.sprints || [],
          issues: json.issues || [],
          members: json.members || [],
          teamMembers: json.teamMembers || [],
          folders: json.folders || [],
        }))
    );
  },

  getRequirements(teamId: number, projectId: number): Promise<BugasuraRequirement[]> {
    return callViaWsOrHttp<BugasuraRequirement[]>(
      'requirements.get',
      { team_id: teamId, project_id: projectId },
      () =>
        requestJson<{ requirements?: BugasuraRequirement[] }>(
          `/api/bugasura/requirements?team_id=${teamId}&project_id=${projectId}`
        ).then((json) => json.requirements || [])
    );
  },

  getIssueComments(teamId: number, issueKey: number): Promise<BugasuraComment[]> {
    return callViaWsOrHttp<BugasuraComment[]>(
      'issue.comments.get',
      { team_id: teamId, issue_key: issueKey },
      () =>
        requestJson<{ comments?: BugasuraComment[] }>(
          `/api/bugasura/comments?team_id=${teamId}&issue_key=${issueKey}&user_only=0`
        ).then((json) => json.comments || [])
    );
  },

  getIssueAttachments(teamId: number, issueKey: number): Promise<BugasuraAttachment[]> {
    return callViaWsOrHttp<BugasuraAttachment[]>(
      'issue.attachments.get',
      { team_id: teamId, issue_key: issueKey },
      () =>
        requestJson<{ attachments?: BugasuraAttachment[] }>(
          `/api/bugasura/attachments?team_id=${teamId}&issue_key=${issueKey}`
        ).then((json) => json.attachments || [])
    );
  },

  getIssueAssignees(teamId: number, issueKey: number): Promise<BugasuraUser[]> {
    return callViaWsOrHttp<BugasuraUser[]>(
      'issue.assignees.get',
      { team_id: teamId, issue_key: issueKey },
      () =>
        requestJson<{ assignees?: BugasuraUser[] }>(
          `/api/bugasura/assignees?team_id=${teamId}&issue_key=${issueKey}`
        ).then((json) => json.assignees || [])
    );
  },

  getRequirementComments(
    teamId: number,
    projectId: number,
    requirementId: number
  ): Promise<BugasuraComment[]> {
    return callViaWsOrHttp<BugasuraComment[]>(
      'req.comments.get',
      { team_id: teamId, project_id: projectId, requirement_id: requirementId },
      () =>
        requestJson<{ comments?: BugasuraComment[] }>(
          `/api/bugasura/requirement-comments?team_id=${teamId}&project_id=${projectId}&requirement_id=${requirementId}`
        ).then((json) => json.comments || [])
    );
  },

  createIssue(payload: Record<string, unknown>): Promise<{ issue?: BugasuraIssue }> {
    return callViaWsOrHttp('issue.create', payload, () =>
      requestJson<{ issue?: BugasuraIssue }>('/api/bugasura/issues', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  updateIssue(payload: Record<string, unknown>): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('issue.update', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/issues', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  deleteIssues(teamId: number, issueKeys: number[]): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('issue.delete', { team_id: teamId, issue_keys: issueKeys }, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/issues', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify({ team_id: teamId, issue_keys: issueKeys }),
      })
    );
  },

  addAssignee(teamId: number, issueKey: number, userIds: number[]): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp(
      'assignee.add',
      { team_id: teamId, issue_key: issueKey, user_ids: userIds },
      () =>
        requestJson<{ ok?: boolean }>('/api/bugasura/assignees', {
          method: 'POST',
          headers: CSRF_HEADERS,
          body: JSON.stringify({ team_id: teamId, issue_key: issueKey, user_ids: userIds }),
        })
    );
  },

  removeAssignee(teamId: number, issueKey: number, userIds: number[]): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp(
      'assignee.remove',
      { team_id: teamId, issue_key: issueKey, user_ids: userIds },
      () =>
        requestJson<{ ok?: boolean }>('/api/bugasura/assignees', {
          method: 'DELETE',
          headers: CSRF_HEADERS,
          body: JSON.stringify({ team_id: teamId, issue_key: issueKey, user_ids: userIds }),
        })
    );
  },

  addIssueComment(payload: {
    team_id: number;
    issue_key: number;
    comment: string;
    is_public_comment: 0 | 1;
  }): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('issue.comment.add', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/comments', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  updateIssueComment(payload: {
    team_id: number;
    comment_id: number;
    comment: string;
  }): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('issue.comment.update', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/comments', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  deleteIssueComment(payload: { team_id: number; comment_id: number }): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('issue.comment.delete', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/comments', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  deleteAttachment(payload: {
    team_id: number;
    issue_key: number;
    file_name: string;
  }): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('attachment.delete', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/attachments', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  createSprint(payload: Record<string, unknown>): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('sprint.create', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/sprints', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  updateSprint(payload: Record<string, unknown>): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('sprint.update', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/sprints', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  createRequirement(payload: Record<string, unknown>): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('req.create', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/requirements', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  updateRequirement(payload: Record<string, unknown>): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('req.update', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/requirements', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  deleteRequirement(payload: Record<string, unknown>): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('req.delete', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/requirements', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  addRequirementComment(payload: {
    team_id: number;
    project_id: number;
    requirement_id: number;
    comment: string;
    parent_comment_id?: number;
  }): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('req.comment.add', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/requirement-comments', {
        method: 'POST',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  updateRequirementComment(payload: {
    team_id: number;
    project_id: number;
    requirement_id: number;
    comment_id: number;
    comment: string;
  }): Promise<{ ok?: boolean }> {
    return callViaWsOrHttp('req.comment.update', payload, () =>
      requestJson<{ ok?: boolean }>('/api/bugasura/requirement-comments', {
        method: 'PATCH',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },

  deleteRequirementComment(payload: {
    team_id: number;
    project_id: number;
    requirement_id: number;
    comment_id: number;
  }): Promise<{ comment?: BugasuraComment }> {
    return callViaWsOrHttp('req.comment.delete', payload, () =>
      requestJson<{ comment?: BugasuraComment }>('/api/bugasura/requirement-comments', {
        method: 'DELETE',
        headers: CSRF_HEADERS,
        body: JSON.stringify(payload),
      })
    );
  },
};
