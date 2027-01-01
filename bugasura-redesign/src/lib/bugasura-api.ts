import type {
  AuthScheme,
  BugasuraAttachment,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraStatus,
  BugasuraTeam,
  BugasuraUser,
  SprintStatus,
} from '../types/bugasura';
import { DEFAULT_STATUSES } from './utils';

const API_BASE = 'https://api.bugasura.io';

export class BugasuraApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'BugasuraApiError';
    this.status = status;
  }
}

function buildAuthHeader(scheme: AuthScheme, token: string): string {
  const clean = token.trim().replace(/^(Basic|Bearer)\s+/i, '');
  return `${scheme} ${clean}`;
}

function extractList<T>(payload: unknown, keys: string[]): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as T[];
    }
    if (obj.data && typeof obj.data === 'object') {
      return extractList<T>(obj.data, keys);
    }
  }
  return [];
}

export class BugasuraMobileClient {
  private scheme: AuthScheme;
  private token: string;

  constructor(scheme: AuthScheme, token: string) {
    this.scheme = scheme;
    this.token = token;
  }

  private async request<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      query?: Record<string, string | number | undefined>;
      body?: Record<string, unknown>;
    } = {}
  ): Promise<T> {
    const url = new URL(`${API_BASE}${path}`);
    if (options.query) {
      for (const [k, v] of Object.entries(options.query)) {
        if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
      }
    }

    const res = await fetch(url.toString(), {
      method: options.method || 'GET',
      headers: {
        Authorization: buildAuthHeader(this.scheme, this.token),
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });

    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { message: text };
    }

    if (!res.ok) {
      const msg =
        (parsed &&
          typeof parsed === 'object' &&
          ('message' in parsed
            ? String((parsed as Record<string, unknown>).message)
            : 'error' in parsed
              ? String((parsed as Record<string, unknown>).error)
              : null)) ||
        `Bugasura API error (${res.status})`;
      throw new BugasuraApiError(msg, res.status);
    }

    return parsed as T;
  }

  async getCurrentUser(): Promise<BugasuraUser> {
    const data = await this.request<Record<string, unknown>>('/user/me');
    const user = (data?.user || data?.data || data) as BugasuraUser;
    if (!user || (!user.user_id && !user.email_id)) {
      throw new BugasuraApiError('Invalid API key or access token.', 401);
    }
    return user;
  }

  async listTeams(): Promise<BugasuraTeam[]> {
    const data = await this.request<unknown>('/teams');
    return extractList<BugasuraTeam>(data, ['teams', 'team_list', 'result']);
  }

  async listProjects(teamId: number): Promise<BugasuraProject[]> {
    const data = await this.request<unknown>('/projects', { query: { team_id: teamId } });
    return extractList<BugasuraProject>(data, ['projects', 'project_list', 'result']);
  }

  async listStatuses(teamId: number): Promise<BugasuraStatus[]> {
    try {
      const data = await this.request<unknown>('/statuses', { query: { team_id: teamId } });
      const raw = extractList<Record<string, unknown>>(data, ['statuses', 'status_list', 'result']);
      if (raw.length === 0) return DEFAULT_STATUSES;
      return raw.map((item, idx) => ({
        name: String(item.status_name || item.name || item.status || `Status ${idx + 1}`),
        type: String(item.status_type || item.type || 'custom'),
        color: String(item.color || item.color_code || '#0C66E4'),
        order: Number(item.order ?? idx + 1),
      }));
    } catch {
      return DEFAULT_STATUSES;
    }
  }

  async listSprints(teamId: number, projectId: number): Promise<BugasuraSprint[]> {
    const data = await this.request<unknown>('/sprints', {
      query: { team_id: teamId, project_id: projectId },
    });
    return extractList<BugasuraSprint>(data, ['sprints', 'sprint_list', 'result']);
  }

  async listIssues(teamId: number, projectId: number): Promise<BugasuraIssue[]> {
    const data = await this.request<unknown>('/issues', {
      query: { team_id: teamId, project_id: projectId, limit: 200 },
    });
    return extractList<BugasuraIssue>(data, ['issues', 'issue_list', 'result']);
  }

  async listMembers(teamId: number, projectId: number): Promise<BugasuraUser[]> {
    try {
      const data = await this.request<unknown>('/project/members', {
        query: { team_id: teamId, project_id: projectId },
      });
      const list = extractList<BugasuraUser>(data, ['members', 'users', 'result']);
      if (list.length > 0) return list;
    } catch {
      // Fall back to team members
    }
    const teamData = await this.request<unknown>('/team/members', { query: { team_id: teamId } });
    return extractList<BugasuraUser>(teamData, ['members', 'users', 'result']);
  }

  async listFolders(teamId: number, projectId: number): Promise<BugasuraFolder[]> {
    try {
      const data = await this.request<unknown>('/folders', {
        query: { team_id: teamId, app_id: projectId },
      });
      return extractList<BugasuraFolder>(data, ['folders', 'folder_list', 'result']);
    } catch {
      return [];
    }
  }

  async listRequirements(teamId: number, projectId: number): Promise<BugasuraRequirement[]> {
    try {
      const data = await this.request<unknown>('/requirements', {
        query: { team_id: teamId, app_id: projectId },
      });
      return extractList<BugasuraRequirement>(data, ['requirements', 'requirement_list', 'result']);
    } catch {
      return [];
    }
  }

  async createIssue(
    teamId: number,
    projectId: number,
    payload: {
      summary: string;
      description: string;
      status: string;
      severity: string;
      issue_type: string;
      sprint_id: number;
      tags?: string;
      assignee_ids?: number[];
      device_name?: string;
      os_name?: string;
      browser_name?: string;
    }
  ): Promise<BugasuraIssue> {
    const data = await this.request<Record<string, unknown>>('/issue', {
      method: 'POST',
      body: {
        team_id: teamId,
        project_id: projectId,
        summary: payload.summary,
        description: payload.description,
        status: payload.status,
        severity: payload.severity,
        issue_type: payload.issue_type,
        sprint_id: payload.sprint_id,
        tags: payload.tags || '',
        ...(payload.device_name ? { device_name: payload.device_name } : {}),
        ...(payload.os_name ? { os_name: payload.os_name } : {}),
        ...(payload.browser_name ? { browser_name: payload.browser_name } : {}),
      },
    });
    const created = (data.issue || data.data || data) as BugasuraIssue;
    if (created?.issue_key && payload.assignee_ids?.length) {
      await Promise.allSettled(
        payload.assignee_ids.map((uid) => this.addAssignee(teamId, created.issue_key, uid))
      );
    }
    return created;
  }

  async updateIssue(
    teamId: number,
    projectId: number,
    issueKey: number,
    patch: Partial<BugasuraIssue>
  ): Promise<void> {
    await this.request('/issue', {
      method: 'PUT',
      body: { team_id: teamId, project_id: projectId, issue_key: issueKey, ...patch },
    });
  }

  async deleteIssues(teamId: number, projectId: number, issueKeys: number[]): Promise<void> {
    await this.request('/issues', {
      method: 'DELETE',
      body: { team_id: teamId, project_id: projectId, issue_keys: issueKeys },
    });
  }

  async listIssueComments(teamId: number, issueKey: number): Promise<BugasuraComment[]> {
    const data = await this.request<unknown>('/issue/comments', {
      query: { team_id: teamId, issue_key: issueKey },
    });
    return extractList<BugasuraComment>(data, ['comments', 'result']);
  }

  async addIssueComment(
    teamId: number,
    issueKey: number,
    comment: string,
    isPublic: boolean
  ): Promise<void> {
    await this.request('/issue/comment', {
      method: 'POST',
      body: {
        team_id: teamId,
        issue_key: issueKey,
        comment,
        is_public_comment: isPublic ? 1 : 0,
      },
    });
  }

  async updateIssueComment(
    teamId: number,
    issueKey: number,
    commentId: number,
    comment: string
  ): Promise<void> {
    await this.request('/issue/comment', {
      method: 'PUT',
      body: { team_id: teamId, issue_key: issueKey, comment_id: commentId, comment },
    });
  }

  async deleteIssueComment(teamId: number, issueKey: number, commentId: number): Promise<void> {
    await this.request('/issue/comment', {
      method: 'DELETE',
      body: { team_id: teamId, issue_key: issueKey, comment_id: commentId },
    });
  }

  async listAttachments(teamId: number, issueKey: number): Promise<BugasuraAttachment[]> {
    const data = await this.request<unknown>('/issue/attachments', {
      query: { team_id: teamId, issue_key: issueKey },
    });
    return extractList<BugasuraAttachment>(data, ['attachments', 'files', 'result']);
  }

  async deleteAttachment(teamId: number, issueKey: number, fileName: string): Promise<void> {
    await this.request('/issue/attachment', {
      method: 'DELETE',
      body: { team_id: teamId, issue_key: issueKey, file_name: fileName },
    });
  }

  async listAssignees(teamId: number, issueKey: number): Promise<BugasuraUser[]> {
    const data = await this.request<unknown>('/issue/assignees', {
      query: { team_id: teamId, issue_key: issueKey },
    });
    return extractList<BugasuraUser>(data, ['assignees', 'users', 'result']);
  }

  async addAssignee(teamId: number, issueKey: number, userId: number): Promise<void> {
    await this.request('/issue/assignee', {
      method: 'POST',
      body: { team_id: teamId, issue_key: issueKey, assignee_id: userId },
    });
  }

  async removeAssignee(teamId: number, issueKey: number, userId: number): Promise<void> {
    await this.request('/issue/assignee', {
      method: 'DELETE',
      body: { team_id: teamId, issue_key: issueKey, assignee_id: userId },
    });
  }

  async createSprint(
    teamId: number,
    projectId: number,
    input: {
      sprint_name: string;
      start_date: string;
      end_date: string;
      sprint_status: SprintStatus;
    }
  ): Promise<void> {
    await this.request('/sprint', {
      method: 'POST',
      body: { team_id: teamId, project_id: projectId, ...input },
    });
  }

  async updateSprint(
    teamId: number,
    projectId: number,
    sprintId: number,
    patch: Partial<Pick<BugasuraSprint, 'sprint_name' | 'start_date' | 'end_date' | 'sprint_status'>>
  ): Promise<void> {
    await this.request('/sprint', {
      method: 'PUT',
      body: { team_id: teamId, project_id: projectId, sprint_id: sprintId, ...patch },
    });
  }

  async createRequirement(
    teamId: number,
    projectId: number,
    input: {
      title: string;
      details: string;
      folder_id: number;
      priority: string;
      severity: string;
      tags: string;
    }
  ): Promise<void> {
    await this.request('/requirement', {
      method: 'POST',
      body: { team_id: teamId, app_id: projectId, ...input },
    });
  }

  async updateRequirement(
    teamId: number,
    projectId: number,
    requirementId: number,
    patch: Partial<BugasuraRequirement>
  ): Promise<void> {
    await this.request('/requirement', {
      method: 'PUT',
      body: { team_id: teamId, app_id: projectId, requirement_id: requirementId, ...patch },
    });
  }

  async deleteRequirement(
    teamId: number,
    projectId: number,
    requirementId: number
  ): Promise<void> {
    await this.request('/requirement', {
      method: 'DELETE',
      body: { team_id: teamId, app_id: projectId, requirement_id: requirementId },
    });
  }

  async listRequirementComments(
    teamId: number,
    projectId: number,
    requirementId: number
  ): Promise<BugasuraComment[]> {
    const data = await this.request<unknown>('/requirement/comments', {
      query: { team_id: teamId, app_id: projectId, requirement_id: requirementId },
    });
    return extractList<BugasuraComment>(data, ['comments', 'result']);
  }

  async addRequirementComment(
    teamId: number,
    projectId: number,
    requirementId: number,
    comment: string,
    parentCommentId?: number | null
  ): Promise<void> {
    await this.request('/requirement/comment', {
      method: 'POST',
      body: {
        team_id: teamId,
        app_id: projectId,
        requirement_id: requirementId,
        comment,
        ...(parentCommentId ? { parent_comment_id: parentCommentId } : {}),
      },
    });
  }

  async updateRequirementComment(
    teamId: number,
    projectId: number,
    requirementId: number,
    commentId: number,
    comment: string
  ): Promise<void> {
    await this.request('/requirement/comment', {
      method: 'PUT',
      body: {
        team_id: teamId,
        app_id: projectId,
        requirement_id: requirementId,
        comment_id: commentId,
        comment,
      },
    });
  }

  async deleteRequirementComment(
    teamId: number,
    projectId: number,
    requirementId: number,
    commentId: number
  ): Promise<void> {
    await this.request('/requirement/comment', {
      method: 'DELETE',
      body: {
        team_id: teamId,
        app_id: projectId,
        requirement_id: requirementId,
        comment_id: commentId,
      },
    });
  }
}
