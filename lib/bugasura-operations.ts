import { bugasuraGet, bugasuraPostForm, requireIntParam } from './bugasura-server.ts';
import { mergeMembers, parseStatusList, validateIssueInput } from './bugasura-utils.ts';
import type { ServerSession } from './server-session.ts';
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
} from './types.ts';
import type { WsActionName } from './ws-protocol.ts';

const ASSIGNEE_HYDRATE_CONCURRENCY = 8;
const MAX_BATCH_ASSIGNEE_KEYS = 60;

export interface OpResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export interface MembersPayload {
  members: BugasuraUser[];
  teamMembers: BugasuraUser[];
}

/**
 * Pure response normalizers that match Bugasura's actual REST response shapes
 * while tolerating alternate field names returned across API versions.
 */
export function extractTeamsList(data?: Record<string, unknown> | null): BugasuraTeam[] {
  const raw =
    (Array.isArray(data?.team_list) ? data.team_list : null) ||
    (Array.isArray(data?.teams) ? data.teams : null) ||
    [];
  return (raw as BugasuraTeam[]).map((team) => ({
    ...team,
    team_id: Number(team.team_id),
    statuses: parseStatusList(team.standard_status_list),
  }));
}

export function extractProjectsList(data?: Record<string, unknown> | null): BugasuraProject[] {
  const raw =
    (Array.isArray(data?.project_list) ? data.project_list : null) ||
    (Array.isArray(data?.projects) ? data.projects : null) ||
    [];
  return (raw as BugasuraProject[]).map((project) => ({
    ...project,
    project_id: Number(project.project_id),
    team_id: project.team_id !== undefined ? Number(project.team_id) : project.team_id,
  }));
}

export function extractIssuesList(data?: Record<string, unknown> | null): BugasuraIssue[] {
  const raw =
    (Array.isArray(data?.issue_list) ? data.issue_list : null) ||
    (Array.isArray(data?.issues) ? data.issues : null) ||
    [];
  return (raw as BugasuraIssue[]).map((issue) => ({
    ...issue,
    issue_key: Number(issue.issue_key),
    sprint_id: issue.sprint_id !== undefined ? Number(issue.sprint_id) : issue.sprint_id,
    project_id: issue.project_id !== undefined ? Number(issue.project_id) : issue.project_id,
  }));
}

export function extractSprintsList(data?: Record<string, unknown> | null): BugasuraSprint[] {
  const raw =
    (Array.isArray(data?.sprintsList) ? data.sprintsList : null) ||
    (Array.isArray(data?.sprint_list) ? data.sprint_list : null) ||
    (Array.isArray(data?.sprints) ? data.sprints : null) ||
    [];
  return (raw as BugasuraSprint[]).map((sprint) => ({
    ...sprint,
    sprint_id: Number(sprint.sprint_id),
    project_id: sprint.project_id !== undefined ? Number(sprint.project_id) : sprint.project_id,
    team_id: sprint.team_id !== undefined ? Number(sprint.team_id) : sprint.team_id,
  }));
}

export function extractRequirementsList(data?: Record<string, unknown> | null): BugasuraRequirement[] {
  const reqList = data?.requirementsList as
    | { parents?: BugasuraRequirement[]; others?: BugasuraRequirement[] }
    | undefined;
  const combined =
    reqList && (Array.isArray(reqList.parents) || Array.isArray(reqList.others))
      ? [...(reqList.parents || []), ...(reqList.others || [])]
      : ((Array.isArray(data?.requirement_details) ? data.requirement_details : null) ||
          (Array.isArray(data?.requirements) ? data.requirements : null) ||
          []) as BugasuraRequirement[];

  return combined.map((req) => ({
    ...req,
    requirement_id: Number(req.requirement_id),
    folder_id: req.folder_id !== undefined ? Number(req.folder_id) : req.folder_id,
    app_id: req.app_id !== undefined ? Number(req.app_id) : req.app_id,
  }));
}

export function extractIssueCommentsList(data?: Record<string, unknown> | null): BugasuraComment[] {
  const raw =
    (Array.isArray(data?.comment_list) ? data.comment_list : null) ||
    (Array.isArray(data?.comments_list) ? data.comments_list : null) ||
    (Array.isArray(data?.comments_details) ? data.comments_details : null) ||
    (Array.isArray(data?.comments) ? data.comments : null) ||
    [];
  return raw as BugasuraComment[];
}

export function extractAttachmentsList(data?: Record<string, unknown> | null): BugasuraAttachment[] {
  const raw =
    (Array.isArray(data?.issue_attachments) ? data.issue_attachments : null) ||
    (Array.isArray(data?.attachment_details) ? data.attachment_details : null) ||
    (Array.isArray(data?.attachments) ? data.attachments : null) ||
    [];
  return raw as BugasuraAttachment[];
}

export function extractAssigneesList(data?: Record<string, unknown> | null): BugasuraUser[] {
  const raw =
    (Array.isArray(data?.issue_assignees) ? data.issue_assignees : null) ||
    (Array.isArray(data?.assignees_details) ? data.assignees_details : null) ||
    (Array.isArray(data?.assignees) ? data.assignees : null) ||
    [];
  return raw as BugasuraUser[];
}

export function extractRequirementCommentsList(
  data?: Record<string, unknown> | null
): BugasuraComment[] {
  const raw =
    (Array.isArray(data?.commentsList) ? data.commentsList : null) ||
    (Array.isArray(data?.comments_details) ? data.comments_details : null) ||
    (Array.isArray(data?.comments) ? data.comments : null) ||
    [];
  return raw as BugasuraComment[];
}

/**
 * Loads only the authenticated user's teams (does not wait on projects or tasks).
 */
export async function loadTeamsData(session: ServerSession): Promise<OpResult<BugasuraTeam[]>> {
  const teamsRes = await bugasuraGet<Record<string, unknown>>(session, '/teams/list', {
    get_invite_accepted_teams_only: 1,
    start_at: 0,
    max_results: 50,
  });

  if (!teamsRes.ok) {
    return {
      ok: false,
      status: teamsRes.status,
      error: teamsRes.error || 'Could not load teams.',
    };
  }

  let teams = extractTeamsList(teamsRes.data);
  // If user just joined/was invited to a team and accepted list is empty, fall back to all teams
  if (teams.length === 0) {
    const allTeamsRes = await bugasuraGet<Record<string, unknown>>(session, '/teams/list', {
      get_invite_accepted_teams_only: 0,
      start_at: 0,
      max_results: 50,
    });
    if (allTeamsRes.ok) {
      teams = extractTeamsList(allTeamsRes.data);
    }
  }

  return { ok: true, status: 200, data: teams };
}

/**
 * Loads only the projects for a specific team (asynchronous from teams, issues, sprints, etc.).
 */
export async function loadProjectsData(
  session: ServerSession,
  teamId: number
): Promise<OpResult<BugasuraProject[]>> {
  const projRes = await bugasuraGet<Record<string, unknown>>(session, '/projects/list', {
    team_id: teamId,
    start_at: 0,
    max_results: 100,
  });

  if (!projRes.ok) {
    return {
      ok: false,
      status: projRes.status,
      error: projRes.error || 'Could not load projects for this team.',
    };
  }

  return { ok: true, status: 200, data: extractProjectsList(projRes.data) };
}

/**
 * Loads only the issues for a project — returns immediately without blocking on
 * sprints, members, folders, requirements, or per-issue assignee lookups.
 */
export async function loadIssuesData(
  session: ServerSession,
  teamId: number,
  projectId: number,
  sprintId?: number
): Promise<OpResult<BugasuraIssue[]>> {
  const issuesRes = await bugasuraGet<Record<string, unknown>>(session, '/issues/list', {
    team_id: teamId,
    project_id: projectId,
    sprint_id: sprintId && Number.isInteger(sprintId) ? sprintId : undefined,
    start_at: 0,
    max_results: 100,
  });

  if (!issuesRes.ok) {
    return {
      ok: false,
      status: issuesRes.status,
      error: issuesRes.error || 'Could not load project issues.',
    };
  }

  return { ok: true, status: 200, data: extractIssuesList(issuesRes.data) };
}

/**
 * Hydrates assignees for a bounded set of issue keys in parallel batches,
 * run asynchronously in the background after issues have already rendered.
 */
export async function loadProjectAssigneesMap(
  session: ServerSession,
  teamId: number,
  issueKeys: number[]
): Promise<OpResult<Record<number, BugasuraUser[]>>> {
  const boundedKeys = Array.from(
    new Set(issueKeys.map(Number).filter((k) => Number.isInteger(k) && k > 0))
  ).slice(0, MAX_BATCH_ASSIGNEE_KEYS);

  const assigneesByIssue: Record<number, BugasuraUser[]> = {};

  for (let i = 0; i < boundedKeys.length; i += ASSIGNEE_HYDRATE_CONCURRENCY) {
    const batch = boundedKeys.slice(i, i + ASSIGNEE_HYDRATE_CONCURRENCY);
    const settled = await Promise.all(
      batch.map(async (issueKey) => {
        const res = await bugasuraGet<Record<string, unknown>>(
          session,
          '/issues/assignees/get',
          { team_id: teamId, issue_key: issueKey },
          6_000
        );
        return { issueKey, list: res.ok ? extractAssigneesList(res.data) : null };
      })
    );
    for (const item of settled) {
      if (item.list !== null) {
        assigneesByIssue[item.issueKey] = item.list;
      }
    }
  }

  return { ok: true, status: 200, data: assigneesByIssue };
}

/**
 * Loads only sprints for a project (asynchronous from issues/members/requirements).
 */
export async function loadSprintsData(
  session: ServerSession,
  teamId: number,
  projectId: number
): Promise<OpResult<BugasuraSprint[]>> {
  const sprintsRes = await bugasuraGet<Record<string, unknown>>(session, '/sprints/list', {
    team_id: teamId,
    project_id: projectId,
    start_at: 0,
    max_results: 100,
  });

  if (!sprintsRes.ok) {
    return {
      ok: false,
      status: sprintsRes.status,
      error: sprintsRes.error || 'Could not load sprints.',
    };
  }

  return { ok: true, status: 200, data: extractSprintsList(sprintsRes.data) };
}

/**
 * Loads project & team members independently (tolerant if one of the two endpoints fails).
 */
export async function loadMembersData(
  session: ServerSession,
  teamId: number,
  projectId: number
): Promise<OpResult<MembersPayload>> {
  const [projectUsersRes, teamUsersRes] = await Promise.all([
    bugasuraPostForm<{ projectMembers?: BugasuraUser[]; teamMembers?: BugasuraUser[] }>(
      session,
      '/projectUsers/get',
      { teamId, appId: projectId }
    ),
    bugasuraGet<{ team_users_details?: BugasuraUser[] }>(session, '/teamUsers/get', {
      team_id: teamId,
    }),
  ]);

  if (!projectUsersRes.ok && !teamUsersRes.ok) {
    return {
      ok: false,
      status: teamUsersRes.status || projectUsersRes.status || 502,
      error: teamUsersRes.error || projectUsersRes.error || 'Could not load team members.',
    };
  }

  const projectMembers = projectUsersRes.data?.projectMembers || [];
  const projectTeamMembers = projectUsersRes.data?.teamMembers || [];
  const teamMembers = teamUsersRes.data?.team_users_details || [];

  return {
    ok: true,
    status: 200,
    data: {
      members: mergeMembers(projectMembers, projectTeamMembers, teamMembers),
      teamMembers: mergeMembers(teamMembers, projectTeamMembers, projectMembers),
    },
  };
}

/**
 * Loads project requirement/test-case folders independently.
 */
export async function loadFoldersData(
  session: ServerSession,
  teamId: number,
  projectId: number
): Promise<OpResult<BugasuraFolder[]>> {
  const foldersRes = await bugasuraGet<{ tcRepoStructure?: BugasuraFolder[] }>(
    session,
    '/projectFolders/get',
    {
      team_id: teamId,
      appId: projectId,
      folderType: 'TESTCASES',
    }
  );

  if (!foldersRes.ok) {
    return {
      ok: false,
      status: foldersRes.status,
      error: foldersRes.error || 'Could not load folders.',
    };
  }

  return { ok: true, status: 200, data: foldersRes.data?.tcRepoStructure || [] };
}

/**
 * Loads team statuses independently (optional refresh on top of team.statuses from /teams/list).
 */
export async function loadTeamStatusesData(
  session: ServerSession,
  teamId: number
): Promise<OpResult<BugasuraStatus[]>> {
  const teamRes = await bugasuraGet<{ team_details?: BugasuraTeam }>(session, '/teams/get', {
    team_id: teamId,
  });
  if (!teamRes.ok) {
    return { ok: false, status: teamRes.status, error: teamRes.error };
  }
  return {
    ok: true,
    status: 200,
    data: parseStatusList(teamRes.data?.team_details?.standard_status_list),
  };
}

/**
 * Backwards-compatible workspace loader (fixed to use real team_list / project_list fields).
 */
export async function loadWorkspaceData(
  session: ServerSession,
  preferredTeamId?: number | null
): Promise<OpResult> {
  const teamsRes = await loadTeamsData(session);
  if (!teamsRes.ok || !teamsRes.data) {
    return { ok: false, status: teamsRes.status, error: teamsRes.error };
  }

  const teams = teamsRes.data;
  const activeTeamId =
    preferredTeamId && teams.some((t) => Number(t.team_id) === Number(preferredTeamId))
      ? Number(preferredTeamId)
      : teams[0]?.team_id ?? null;

  let projects: BugasuraProject[] = [];
  if (activeTeamId) {
    const projRes = await loadProjectsData(session, activeTeamId);
    if (projRes.ok && projRes.data) {
      projects = projRes.data;
    }
  }

  return { ok: true, status: 200, data: { teams, activeTeamId, projects } };
}

/**
 * Backwards-compatible combined project snapshot (never blocks on per-issue assignee hydration).
 */
export async function loadProjectData(
  session: ServerSession,
  teamId: number,
  projectId: number,
  sprintId?: number
): Promise<OpResult> {
  const [statusesRes, sprintsRes, issuesRes, membersRes, foldersRes] = await Promise.all([
    loadTeamStatusesData(session, teamId),
    loadSprintsData(session, teamId, projectId),
    loadIssuesData(session, teamId, projectId, sprintId),
    loadMembersData(session, teamId, projectId),
    loadFoldersData(session, teamId, projectId),
  ]);

  if (!issuesRes.ok) {
    return {
      ok: false,
      status: issuesRes.status,
      error: issuesRes.error || 'Could not load project issues.',
    };
  }

  return {
    ok: true,
    status: 200,
    data: {
      statuses: statusesRes.ok && statusesRes.data?.length ? statusesRes.data : parseStatusList(undefined),
      sprints: sprintsRes.ok && sprintsRes.data ? sprintsRes.data : [],
      issues: issuesRes.data || [],
      members: membersRes.ok && membersRes.data ? membersRes.data.members : [],
      teamMembers: membersRes.ok && membersRes.data ? membersRes.data.teamMembers : [],
      folders: foldersRes.ok && foldersRes.data ? foldersRes.data : [],
    },
  };
}

export async function loadRequirementsData(
  session: ServerSession,
  teamId: number,
  projectId: number,
  sprintId?: number
): Promise<OpResult<BugasuraRequirement[]>> {
  const res = await bugasuraGet<Record<string, unknown>>(session, '/requirements/list', {
    teamId,
    team_id: teamId,
    appId: projectId,
    sprintId: sprintId && Number.isInteger(sprintId) ? sprintId : undefined,
  });
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return {
    ok: true,
    status: 200,
    data: extractRequirementsList(res.data),
  };
}

export async function loadIssueMetaSnapshot(
  session: ServerSession,
  teamId: number,
  issueKey: number
): Promise<
  OpResult<{
    comments: BugasuraComment[];
    attachments: BugasuraAttachment[];
    assignees: BugasuraUser[];
  }>
> {
  const [commentsRes, attachmentsRes, assigneesRes] = await Promise.all([
    bugasuraGet<Record<string, unknown>>(session, '/issues/comments/list', {
      team_id: teamId,
      issue_key: issueKey,
      get_user_comments_only: 0,
      start_at: 0,
      max_results: 100,
    }),
    bugasuraGet<Record<string, unknown>>(session, '/issues/attachments/get', {
      team_id: teamId,
      issue_key: issueKey,
    }),
    bugasuraGet<Record<string, unknown>>(session, '/issues/assignees/get', {
      team_id: teamId,
      issue_key: issueKey,
    }),
  ]);

  if (!commentsRes.ok && !attachmentsRes.ok && !assigneesRes.ok) {
    return {
      ok: false,
      status: commentsRes.status || 502,
      error: commentsRes.error || 'Could not load issue details.',
    };
  }

  return {
    ok: true,
    status: 200,
    data: {
      comments: commentsRes.ok ? extractIssueCommentsList(commentsRes.data) : [],
      attachments: attachmentsRes.ok ? extractAttachmentsList(attachmentsRes.data) : [],
      assignees: assigneesRes.ok ? extractAssigneesList(assigneesRes.data) : [],
    },
  };
}

export async function loadRequirementCommentsData(
  session: ServerSession,
  teamId: number,
  projectId: number,
  requirementId: number
): Promise<OpResult<BugasuraComment[]>> {
  const res = await bugasuraGet<Record<string, unknown>>(session, '/requirementcomments/list', {
    team_id: teamId,
    app_id: projectId,
    requirementId,
  });
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return {
    ok: true,
    status: 200,
    data: extractRequirementCommentsList(res.data),
  };
}

/**
 * Executes an allowlisted Bugasura operation for an authenticated WebSocket RPC message.
 */
export async function executeWsAction(
  session: ServerSession,
  action: WsActionName,
  params: Record<string, unknown> = {}
): Promise<OpResult> {
  switch (action) {
    case 'teams.list': {
      return loadTeamsData(session);
    }

    case 'projects.list': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      if (!teamId) {
        return { ok: false, status: 400, error: 'Valid team_id is required.' };
      }
      return loadProjectsData(session, teamId);
    }

    case 'issues.list': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      if (!teamId || !projectId) {
        return { ok: false, status: 400, error: 'Valid team_id and project_id are required.' };
      }
      return loadIssuesData(session, teamId, projectId);
    }

    case 'issues.assignees.batch': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKeys = Array.isArray(params.issue_keys)
        ? params.issue_keys.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      if (!teamId) {
        return { ok: false, status: 400, error: 'Valid team_id is required.' };
      }
      if (issueKeys.length === 0) {
        return { ok: true, status: 200, data: {} };
      }
      return loadProjectAssigneesMap(session, teamId, issueKeys);
    }

    case 'sprints.list': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      if (!teamId || !projectId) {
        return { ok: false, status: 400, error: 'Valid team_id and project_id are required.' };
      }
      return loadSprintsData(session, teamId, projectId);
    }

    case 'members.list': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      if (!teamId || !projectId) {
        return { ok: false, status: 400, error: 'Valid team_id and project_id are required.' };
      }
      return loadMembersData(session, teamId, projectId);
    }

    case 'folders.list': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      if (!teamId || !projectId) {
        return { ok: false, status: 400, error: 'Valid team_id and project_id are required.' };
      }
      return loadFoldersData(session, teamId, projectId);
    }

    case 'workspace.get': {
      const teamId = params.team_id ? requireIntParam(params.team_id, 'team_id') : null;
      return loadWorkspaceData(session, teamId);
    }

    case 'project.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      if (!teamId || !projectId) {
        return { ok: false, status: 400, error: 'Valid team_id and project_id are required.' };
      }
      return loadProjectData(session, teamId, projectId);
    }

    case 'requirements.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      if (!teamId || !projectId) {
        return { ok: false, status: 400, error: 'Valid team_id and project_id are required.' };
      }
      return loadRequirementsData(session, teamId, projectId);
    }

    case 'issue.comments.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      if (!teamId || !issueKey) {
        return { ok: false, status: 400, error: 'Valid team_id and issue_key are required.' };
      }
      const res = await bugasuraGet<Record<string, unknown>>(session, '/issues/comments/list', {
        team_id: teamId,
        issue_key: issueKey,
        get_user_comments_only: 0,
        start_at: 0,
        max_results: 100,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: extractIssueCommentsList(res.data),
      };
    }

    case 'issue.attachments.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      if (!teamId || !issueKey) {
        return { ok: false, status: 400, error: 'Valid team_id and issue_key are required.' };
      }
      const res = await bugasuraGet<Record<string, unknown>>(session, '/issues/attachments/get', {
        team_id: teamId,
        issue_key: issueKey,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: extractAttachmentsList(res.data),
      };
    }

    case 'issue.assignees.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      if (!teamId || !issueKey) {
        return { ok: false, status: 400, error: 'Valid team_id and issue_key are required.' };
      }
      const res = await bugasuraGet<Record<string, unknown>>(session, '/issues/assignees/get', {
        team_id: teamId,
        issue_key: issueKey,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: extractAssigneesList(res.data),
      };
    }

    case 'req.comments.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const requirementId = requireIntParam(params.requirement_id, 'requirement_id');
      if (!teamId || !projectId || !requirementId) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, and requirement_id are required.',
        };
      }
      return loadRequirementCommentsData(session, teamId, projectId, requirementId);
    }

    case 'issue.create': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const sprintId = requireIntParam(params.sprint_id, 'sprint_id');
      const summary = typeof params.summary === 'string' ? params.summary.trim() : '';
      const validationError = validateIssueInput({
        summary,
        tags: typeof params.tags === 'string' ? params.tags : undefined,
        severity: typeof params.severity === 'string' ? params.severity : undefined,
        issueType: typeof params.issue_type === 'string' ? params.issue_type : undefined,
      });
      if (!teamId || !sprintId || validationError) {
        return {
          ok: false,
          status: 400,
          error: validationError || 'Valid team_id and sprint_id are required.',
        };
      }
      const res = await bugasuraPostForm<{ issue_details?: BugasuraIssue }>(session, '/issues/add', {
        team_id: teamId,
        sprint_id: sprintId,
        summary,
        description: typeof params.description === 'string' ? params.description : '',
        status: typeof params.status === 'string' ? params.status : undefined,
        severity: typeof params.severity === 'string' ? params.severity.toUpperCase() : 'MEDIUM',
        issue_type: typeof params.issue_type === 'string' ? params.issue_type.toUpperCase() : 'BUG',
        tags: typeof params.tags === 'string' ? params.tags.trim() : undefined,
        browser_name: typeof params.browser_name === 'string' ? params.browser_name : undefined,
        os_name: typeof params.os_name === 'string' ? params.os_name : undefined,
        device_name: typeof params.device_name === 'string' ? params.device_name : undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { issue: res.data?.issue_details } };
    }

    case 'issue.update': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const sprintId = requireIntParam(params.sprint_id, 'sprint_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      if (!teamId || !sprintId || !issueKey) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, sprint_id, and issue_key are required.',
        };
      }
      const fields: Record<string, string | number | undefined> = {
        team_id: teamId,
        sprint_id: sprintId,
        issue_key: issueKey,
      };
      if (typeof params.summary === 'string') fields.summary = params.summary.trim();
      if (typeof params.description === 'string') fields.description = params.description;
      if (typeof params.status === 'string') fields.status = params.status;
      if (typeof params.severity === 'string') fields.severity = params.severity.toUpperCase();
      if (typeof params.issue_type === 'string') fields.issue_type = params.issue_type.toUpperCase();
      if (typeof params.tags === 'string') fields.tags = params.tags;
      const res = await bugasuraPostForm(session, '/issues/update', fields);
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'issue.delete': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKeys = Array.isArray(params.issue_keys)
        ? params.issue_keys.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      if (!teamId || issueKeys.length === 0) {
        return { ok: false, status: 400, error: 'Valid team_id and issue_keys are required.' };
      }
      const res = await bugasuraPostForm(session, '/issues/delete', {
        team_id: teamId,
        issue_key_list: issueKeys.join(','),
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'assignee.add':
    case 'assignee.remove': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      const userIds = Array.isArray(params.user_ids)
        ? params.user_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      if (!teamId || !issueKey || userIds.length === 0) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, issue_key, and user_ids are required.',
        };
      }
      const path = action === 'assignee.add' ? '/issues/assignees/add' : '/issues/assignees/remove';
      const res = await bugasuraPostForm(session, path, {
        team_id: teamId,
        issue_key: issueKey,
        assignees_list: userIds.join(','),
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'issue.comment.add': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      const comment = typeof params.comment === 'string' ? params.comment.trim() : '';
      if (!teamId || !issueKey || !comment) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, issue_key, and comment are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/issues/comments/add', {
        team_id: teamId,
        issue_key: issueKey,
        comment,
        is_public_comment: params.is_public_comment === 0 ? 0 : 1,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'issue.comment.update': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const commentId = requireIntParam(params.comment_id, 'comment_id');
      const comment = typeof params.comment === 'string' ? params.comment.trim() : '';
      if (!teamId || !commentId || !comment) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, comment_id, and comment are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/issues/comments/update', {
        team_id: teamId,
        comment_id: commentId,
        comment,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'issue.comment.delete': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const commentId = requireIntParam(params.comment_id, 'comment_id');
      if (!teamId || !commentId) {
        return { ok: false, status: 400, error: 'Valid team_id and comment_id are required.' };
      }
      const res = await bugasuraPostForm(session, '/issues/comments/delete', {
        team_id: teamId,
        comment_id: commentId,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'attachment.delete': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      const fileName = typeof params.file_name === 'string' ? params.file_name.trim() : '';
      if (!teamId || !issueKey || !fileName) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, issue_key, and file_name are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/issues/attachments/delete', {
        team_id: teamId,
        issue_key: issueKey,
        file_names: fileName,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'sprint.create': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const sprintName = typeof params.sprint_name === 'string' ? params.sprint_name.trim() : '';
      if (!teamId || !projectId || sprintName.length < 5) {
        return {
          ok: false,
          status: 400,
          error: 'Sprint name must be at least 5 characters.',
        };
      }
      const res = await bugasuraPostForm(session, '/sprints/add', {
        team_id: teamId,
        project_id: projectId,
        sprint_name: sprintName,
        start_date: typeof params.start_date === 'string' ? params.start_date : undefined,
        end_date: typeof params.end_date === 'string' ? params.end_date : undefined,
        duration: typeof params.duration === 'number' ? params.duration : 14,
        sprint_status:
          typeof params.sprint_status === 'string' ? params.sprint_status : 'SCHEDULED',
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'sprint.update': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const sprintId = requireIntParam(params.sprint_id, 'sprint_id');
      if (!teamId || !sprintId) {
        return { ok: false, status: 400, error: 'Valid team_id and sprint_id are required.' };
      }
      const res = await bugasuraPostForm(session, '/sprints/update', {
        team_id: teamId,
        sprint_id: sprintId,
        sprint_name: typeof params.sprint_name === 'string' ? params.sprint_name.trim() : undefined,
        start_date: typeof params.start_date === 'string' ? params.start_date : undefined,
        end_date: typeof params.end_date === 'string' ? params.end_date : undefined,
        duration: typeof params.duration === 'number' ? params.duration : undefined,
        sprint_status:
          typeof params.sprint_status === 'string' ? params.sprint_status : undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.create': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const folderId = requireIntParam(params.folder_id, 'folder_id');
      const title = typeof params.title === 'string' ? params.title.trim() : '';
      if (!teamId || !projectId || !folderId || !title) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, folder_id, and title are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/requirement/add', {
        teamId,
        appId: projectId,
        folderId,
        isQuickAdd: 0,
        title,
        details: typeof params.details === 'string' ? params.details : undefined,
        priority: typeof params.priority === 'string' ? params.priority.toUpperCase() : 'P2',
        severity: typeof params.severity === 'string' ? params.severity.toUpperCase() : 'MEDIUM',
        source: 'CUSTOM',
        tags: typeof params.tags === 'string' ? params.tags.trim() : undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.update': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const requirementId = requireIntParam(params.requirement_id, 'requirement_id');
      const folderId = requireIntParam(params.folder_id, 'folder_id');
      if (!teamId || !projectId || !requirementId || !folderId) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, requirement_id, and folder_id are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/requirement/update', {
        teamId,
        appId: projectId,
        requirementId,
        folderId,
        title: typeof params.title === 'string' ? params.title.trim() : undefined,
        details: typeof params.details === 'string' ? params.details : undefined,
        priority: typeof params.priority === 'string' ? params.priority.toUpperCase() : undefined,
        severity: typeof params.severity === 'string' ? params.severity.toUpperCase() : undefined,
        tags: typeof params.tags === 'string' ? params.tags.trim() : undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.delete': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const requirementId = requireIntParam(params.requirement_id, 'requirement_id');
      const folderId = params.folder_id ? requireIntParam(params.folder_id, 'folder_id') : null;
      if (!teamId || !projectId || !requirementId) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, and requirement_id are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/requirement/delete', {
        teamId,
        appId: projectId,
        requirementId,
        folder_id: folderId ?? undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.comment.add': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const requirementId = requireIntParam(params.requirement_id, 'requirement_id');
      const comment = typeof params.comment === 'string' ? params.comment.trim() : '';
      if (!teamId || !projectId || !requirementId || !comment) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, requirement_id, and comment are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/requirementcomments/add', {
        team_id: teamId,
        app_id: projectId,
        requirementId,
        comment,
        parentCommentId: params.parent_comment_id
          ? requireIntParam(params.parent_comment_id, 'parent_comment_id') ?? undefined
          : undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.comment.update': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const requirementId = requireIntParam(params.requirement_id, 'requirement_id');
      const commentId = requireIntParam(params.comment_id, 'comment_id');
      const comment = typeof params.comment === 'string' ? params.comment.trim() : '';
      if (!teamId || !projectId || !requirementId || !commentId || !comment) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, requirement_id, comment_id, and comment are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/requirementcomments/update', {
        team_id: teamId,
        app_id: projectId,
        requirementId,
        comment_id: commentId,
        comment,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.comment.delete': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const requirementId = requireIntParam(params.requirement_id, 'requirement_id');
      const commentId = requireIntParam(params.comment_id, 'comment_id');
      if (!teamId || !projectId || !requirementId || !commentId) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, requirement_id, and comment_id are required.',
        };
      }
      const res = await bugasuraPostForm<{
        commentDetails?: BugasuraComment;
        comment?: BugasuraComment;
        updated_comment?: BugasuraComment;
      }>(session, '/requirementcomments/delete', {
        team_id: teamId,
        app_id: projectId,
        requirementId,
        comment_id: commentId,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: {
          comment: res.data?.commentDetails || res.data?.updated_comment || res.data?.comment,
        },
      };
    }
  }
}
