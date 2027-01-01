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

export interface MembersData {
  members: BugasuraUser[];
  teamMembers: BugasuraUser[];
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
 * live Bugasura API data never collide in cache, and every resource loads
 * asynchronously without blocking sibling resources.
 */
export const queryKeys = {
  all: ['bugasura'] as const,
  session: () => [...queryKeys.all, 'session'] as const,
  teams: (mode: WorkspaceMode) => [...queryKeys.all, mode, 'teams'] as const,
  projects: (mode: WorkspaceMode, teamId: number | null) =>
    [...queryKeys.all, mode, 'projects', teamId ?? 0] as const,
  issues: (mode: WorkspaceMode, teamId: number | null, projectId: number | null) =>
    [...queryKeys.all, mode, 'issues', teamId ?? 0, projectId ?? 0] as const,
  projectAssignees: (
    mode: WorkspaceMode,
    teamId: number | null,
    projectId: number | null,
    keysSignature: string
  ) => [...queryKeys.all, mode, 'project-assignees', teamId ?? 0, projectId ?? 0, keysSignature] as const,
  sprints: (mode: WorkspaceMode, teamId: number | null, projectId: number | null) =>
    [...queryKeys.all, mode, 'sprints', teamId ?? 0, projectId ?? 0] as const,
  members: (mode: WorkspaceMode, teamId: number | null, projectId: number | null) =>
    [...queryKeys.all, mode, 'members', teamId ?? 0, projectId ?? 0] as const,
  folders: (mode: WorkspaceMode, teamId: number | null, projectId: number | null) =>
    [...queryKeys.all, mode, 'folders', teamId ?? 0, projectId ?? 0] as const,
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
  teamsMs: 60_000,
  projectsMs: 45_000,
  workspaceMs: 60_000,
  issuesMs: 15_000,
  sprintsMs: 25_000,
  membersMs: 60_000,
  foldersMs: 60_000,
  projectMs: 15_000,
  requirementsMs: 20_000,
  activeDetailMs: 6_000,
} as const;

export function nowSqlTimestamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function upsertIssueInList(
  list: BugasuraIssue[] | undefined,
  issue: BugasuraIssue
): BugasuraIssue[] {
  const current = list || [];
  const exists = current.some((i) => Number(i.issue_key) === Number(issue.issue_key));
  return exists
    ? current.map((i) => (Number(i.issue_key) === Number(issue.issue_key) ? issue : i))
    : [issue, ...current];
}

export function patchIssueInList(
  list: BugasuraIssue[] | undefined,
  issueKey: number,
  patch: Partial<BugasuraIssue>,
  sprints?: BugasuraSprint[]
): BugasuraIssue[] {
  const current = list || [];
  const sprintName =
    patch.sprint_id !== undefined && sprints
      ? sprints.find((s) => Number(s.sprint_id) === Number(patch.sprint_id))?.sprint_name
      : undefined;

  return current.map((item) =>
    Number(item.issue_key) === Number(issueKey)
      ? {
          ...item,
          ...patch,
          sprint_name: sprintName !== undefined ? sprintName : item.sprint_name,
          last_modified_date: nowSqlTimestamp(),
        }
      : item
  );
}

export function removeIssuesFromList(
  list: BugasuraIssue[] | undefined,
  issueKeys: number[]
): BugasuraIssue[] {
  const blocked = new Set(issueKeys.map(Number));
  return (list || []).filter((i) => !blocked.has(Number(i.issue_key)));
}

export function setIssueAssigneesInList(
  list: BugasuraIssue[] | undefined,
  issueKey: number,
  assignees: BugasuraUser[]
): BugasuraIssue[] {
  return (list || []).map((i) =>
    Number(i.issue_key) === Number(issueKey) ? { ...i, assignees } : i
  );
}

/**
 * Merges asynchronously hydrated assignees into an issues list while preserving
 * any assignees already populated by optimistic updates or individual detail fetches.
 */
export function mergeAssigneesMapIntoIssues(
  issues: BugasuraIssue[],
  assigneesByIssue?: Record<number, BugasuraUser[]>
): BugasuraIssue[] {
  if (!assigneesByIssue || Object.keys(assigneesByIssue).length === 0) {
    return issues;
  }
  return issues.map((issue) => {
    if (Array.isArray(issue.assignees) && issue.assignees.length > 0) {
      return issue;
    }
    const hydrated = assigneesByIssue[issue.issue_key];
    return hydrated ? { ...issue, assignees: hydrated } : issue;
  });
}

/**
 * Preserves already-known assignees when fresh issue lists arrive over WebSocket sync
 * (since /issues/list does not embed assignees).
 */
export function preserveAssigneesAcrossIssueSync(
  previous: BugasuraIssue[] | undefined,
  incoming: BugasuraIssue[]
): BugasuraIssue[] {
  if (!previous || previous.length === 0) return incoming;
  const byKey = new Map<number, BugasuraUser[]>();
  for (const item of previous) {
    if (Array.isArray(item.assignees) && item.assignees.length > 0) {
      byKey.set(Number(item.issue_key), item.assignees);
    }
  }
  if (byKey.size === 0) return incoming;
  return incoming.map((item) => {
    if (Array.isArray(item.assignees) && item.assignees.length > 0) return item;
    const preserved = byKey.get(Number(item.issue_key));
    return preserved ? { ...item, assignees: preserved } : item;
  });
}

export function upsertSprintInList(
  list: BugasuraSprint[] | undefined,
  sprint: BugasuraSprint
): BugasuraSprint[] {
  return [sprint, ...(list || [])];
}

export function patchSprintInList(
  list: BugasuraSprint[] | undefined,
  sprintId: number,
  patch: Partial<BugasuraSprint>
): BugasuraSprint[] {
  return (list || []).map((s) =>
    Number(s.sprint_id) === Number(sprintId) ? { ...s, ...patch } : s
  );
}

export function upsertIssueInProjectCache(
  data: ProjectData | undefined,
  issue: BugasuraIssue
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    issues: upsertIssueInList(data.issues, issue),
  };
}

export function patchIssueInProjectCache(
  data: ProjectData | undefined,
  issueKey: number,
  patch: Partial<BugasuraIssue>
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    issues: patchIssueInList(data.issues, issueKey, patch, data.sprints),
  };
}

export function removeIssuesFromProjectCache(
  data: ProjectData | undefined,
  issueKeys: number[]
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    issues: removeIssuesFromList(data.issues, issueKeys),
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
    issues: setIssueAssigneesInList(data.issues, issueKey, assignees),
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
    sprints: patchSprintInList(data.sprints, sprintId, patch),
  };
}

export function upsertSprintInProjectCache(
  data: ProjectData | undefined,
  sprint: BugasuraSprint
): ProjectData | undefined {
  if (!data) return data;
  return {
    ...data,
    sprints: upsertSprintInList(data.sprints, sprint),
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
