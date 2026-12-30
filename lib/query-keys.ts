import type {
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
  WorkspaceMode,
} from './types';

export interface SessionData {
  authenticated: boolean;
  user?: BugasuraUser;
}

export interface WorkspaceData {
  teams: BugasuraTeam[];
  activeTeamId: number | null;
  projects: BugasuraProject[];
}

export interface ProjectData {
  statuses: BugasuraStatus[];
  sprints: BugasuraSprint[];
  issues: BugasuraIssue[];
  members: BugasuraUser[];
  teamMembers: BugasuraUser[];
  folders: BugasuraFolder[];
}

/**
 * Deterministic, mode-scoped TanStack Query keys so sample preview data and
 * live Bugasura API data never collide in cache.
 */
export const queryKeys = {
  all: ['bugasura'] as const,
  session: () => [...queryKeys.all, 'session'] as const,
  workspace: (mode: WorkspaceMode, teamId: number | null) =>
    [...queryKeys.all, mode, 'workspace', teamId ?? 'default'] as const,
  project: (mode: WorkspaceMode, teamId: number | null, projectId: number | null) =>
    [...queryKeys.all, mode, 'project', teamId ?? 0, projectId ?? 0] as const,
  requirements: (mode: WorkspaceMode, teamId: number | null, projectId: number | null) =>
    [...queryKeys.all, mode, 'requirements', teamId ?? 0, projectId ?? 0] as const,
  issueComments: (mode: WorkspaceMode, teamId: number | null, issueKey: number) =>
    [...queryKeys.all, mode, 'issue-comments', teamId ?? 0, issueKey] as const,
  issueAttachments: (mode: WorkspaceMode, teamId: number | null, issueKey: number) =>
    [...queryKeys.all, mode, 'issue-attachments', teamId ?? 0, issueKey] as const,
  issueAssignees: (mode: WorkspaceMode, teamId: number | null, issueKey: number) =>
    [...queryKeys.all, mode, 'issue-assignees', teamId ?? 0, issueKey] as const,
  reqComments: (
    mode: WorkspaceMode,
    teamId: number | null,
    projectId: number | null,
    requirementId: number
  ) =>
    [...queryKeys.all, mode, 'req-comments', teamId ?? 0, projectId ?? 0, requirementId] as const,
};

/** Polling intervals tuned to keep views live without overloading Bugasura's REST API. */
export const SYNC_INTERVALS = {
  workspaceMs: 60_000,
  projectMs: 15_000,
  requirementsMs: 20_000,
  activeDetailMs: 6_000,
} as const;

export function nowSqlTimestamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function upsertIssueInProjectCache(
  data: ProjectData | undefined,
  issue: BugasuraIssue
): ProjectData | undefined {
  if (!data) return data;
  const exists = data.issues.some((i) => Number(i.issue_key) === Number(issue.issue_key));
  return {
    ...data,
    issues: exists
      ? data.issues.map((i) => (Number(i.issue_key) === Number(issue.issue_key) ? issue : i))
      : [issue, ...data.issues],
  };
}

export function patchIssueInProjectCache(
  data: ProjectData | undefined,
  issueKey: number,
  patch: Partial<BugasuraIssue>
): ProjectData | undefined {
  if (!data) return data;
  const sprintName =
    patch.sprint_id !== undefined
      ? data.sprints.find((s) => Number(s.sprint_id) === Number(patch.sprint_id))?.sprint_name
      : undefined;

  return {
    ...data,
    issues: data.issues.map((item) =>
      Number(item.issue_key) === Number(issueKey)
        ? {
            ...item,
            ...patch,
            sprint_name: sprintName !== undefined ? sprintName : item.sprint_name,
            last_modified_date: nowSqlTimestamp(),
          }
        : item
    ),
  };
}

export function removeIssuesFromProjectCache(
  data: ProjectData | undefined,
  issueKeys: number[]
): ProjectData | undefined {
  if (!data) return data;
  const blocked = new Set(issueKeys.map(Number));
  return {
    ...data,
    issues: data.issues.filter((i) => !blocked.has(Number(i.issue_key))),
  };
}

export function setIssueAssigneesInProjectCache(
  data: ProjectData | undefined,
  issueKey: number,
  assignees: BugasuraUser[]
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    issues: data.issues.map((i) =>
      Number(i.issue_key) === Number(issueKey) ? { ...i, assignees } : i
    ),
  };
}

export function patchSprintInProjectCache(
  data: ProjectData | undefined,
  sprintId: number,
  patch: Partial<BugasuraSprint>
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    sprints: data.sprints.map((s) =>
      Number(s.sprint_id) === Number(sprintId) ? { ...s, ...patch } : s
    ),
  };
}

export function upsertSprintInProjectCache(
  data: ProjectData | undefined,
  sprint: BugasuraSprint
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    sprints: [sprint, ...data.sprints],
  };
}

export function patchCommentInList(
  list: BugasuraComment[] | undefined,
  commentId: number,
  patch: Partial<BugasuraComment>
): BugasuraComment[] {
  return (list || []).map((c) =>
    Number(c.comment_id) === Number(commentId) ? { ...c, ...patch } : c
  );
}

export function removeCommentFromList(
  list: BugasuraComment[] | undefined,
  commentId: number
): BugasuraComment[] {
  return (list || []).filter((c) => Number(c.comment_id) !== Number(commentId));
}

export function removeAttachmentFromList(
  list: BugasuraAttachment[] | undefined,
  fileName: string
): BugasuraAttachment[] {
  return (list || []).filter((a) => a.name !== fileName);
}

export function patchRequirementInList(
  list: BugasuraRequirement[] | undefined,
  requirementId: number,
  patch: Partial<BugasuraRequirement>
): BugasuraRequirement[] {
  return (list || []).map((r) =>
    Number(r.requirement_id) === Number(requirementId)
      ? { ...r, ...patch, last_modified: nowSqlTimestamp() }
      : r
  );
}

export function removeRequirementFromList(
  list: BugasuraRequirement[] | undefined,
  requirementId: number
): BugasuraRequirement[] {
  return (list || []).filter((r) => Number(r.requirement_id) !== Number(requirementId));
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (error && typeof error === 'object' && 'status' in error) {
    const status = Number((error as { status: unknown }).status);
    if (status === 400 || status === 401 || status === 403 || status === 404) {
      return false;
    }
  }
  return true;
}
