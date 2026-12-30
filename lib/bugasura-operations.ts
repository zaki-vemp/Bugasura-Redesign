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
  BugasuraTeam,
  BugasuraUser,
} from './types.ts';
import type { WsActionName } from './ws-protocol.ts';

const ASSIGNEE_HYDRATE_CONCURRENCY = 10;

export interface OpResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export async function hydrateIssueAssignees(
  session: ServerSession,
  teamId: number,
  issues: BugasuraIssue[]
): Promise<BugasuraIssue[]> {
  const results: BugasuraIssue[] = new Array(issues.length);

  for (let i = 0; i < issues.length; i += ASSIGNEE_HYDRATE_CONCURRENCY) {
    const batch = issues.slice(i, i + ASSIGNEE_HYDRATE_CONCURRENCY);
    const hydratedBatch = await Promise.all(
      batch.map(async (issue) => {
        if (Array.isArray(issue.assignees) && issue.assignees.length > 0) {
          return issue;
        }
        const res = await bugasuraGet<{
          issue_assignees?: BugasuraUser[];
          assignees_details?: BugasuraUser[];
          assignees?: BugasuraUser[];
        }>(session, '/issues/assignees/get', {
          team_id: teamId,
          issue_key: issue.issue_key,
        });

        const assignees = res.ok
          ? res.data?.issue_assignees ||
            res.data?.assignees_details ||
            res.data?.assignees ||
            []
          : [];
        return { ...issue, assignees };
      })
    );
    for (let j = 0; j < hydratedBatch.length; j++) {
      results[i + j] = hydratedBatch[j];
    }
  }

  return results;
}

export async function loadWorkspaceData(
  session: ServerSession,
  preferredTeamId?: number | null
): Promise<OpResult> {
  const teamsRes = await bugasuraGet<{ teams?: BugasuraTeam[] }>(session, '/teams/list');
  if (!teamsRes.ok) {
    return { ok: false, status: teamsRes.status, error: teamsRes.error };
  }

  const teams = (teamsRes.data?.teams || []).map((t) => ({
    ...t,
    statuses: parseStatusList(t.standard_status_list),
  }));
  const activeTeamId =
    preferredTeamId && teams.some((t) => Number(t.team_id) === Number(preferredTeamId))
      ? Number(preferredTeamId)
      : teams[0]?.team_id ?? null;

  let projects: BugasuraProject[] = [];
  if (activeTeamId) {
    const projRes = await bugasuraGet<{ projects?: BugasuraProject[] }>(session, '/projects/list', {
      team_id: activeTeamId,
    });
    if (projRes.ok) {
      projects = projRes.data?.projects || [];
    }
  }

  return { ok: true, status: 200, data: { teams, activeTeamId, projects } };
}

export async function loadProjectData(
  session: ServerSession,
  teamId: number,
  projectId: number,
  sprintId?: number
): Promise<OpResult> {
  const [teamRes, sprintsRes, issuesRes, projectUsersRes, teamUsersRes, foldersRes] =
    await Promise.all([
      bugasuraGet<{ team_details?: BugasuraTeam }>(session, '/teams/get', { team_id: teamId }),
      bugasuraGet<{ sprintsList?: BugasuraSprint[] }>(session, '/sprints/list', {
        team_id: teamId,
        project_id: projectId,
        start_at: 0,
        max_results: 100,
      }),
      bugasuraGet<{ issue_list?: BugasuraIssue[] }>(session, '/issues/list', {
        team_id: teamId,
        project_id: projectId,
        sprint_id: sprintId && Number.isInteger(sprintId) ? sprintId : undefined,
        start_at: 0,
        max_results: 100,
      }),
      bugasuraPostForm<{ projectMembers?: BugasuraUser[]; teamMembers?: BugasuraUser[] }>(
        session,
        '/projectUsers/get',
        { teamId, appId: projectId }
      ),
      bugasuraGet<{ team_users_details?: BugasuraUser[] }>(session, '/teamUsers/get', {
        team_id: teamId,
      }),
      bugasuraGet<{ tcRepoStructure?: BugasuraFolder[] }>(session, '/projectFolders/get', {
        team_id: teamId,
        appId: projectId,
        folderType: 'TESTCASES',
      }),
    ]);

  if (!issuesRes.ok) {
    return {
      ok: false,
      status: issuesRes.status,
      error: issuesRes.error || 'Could not load project issues.',
    };
  }

  const statuses = parseStatusList(teamRes.data?.team_details?.standard_status_list);
  const rawIssues = issuesRes.data?.issue_list || [];
  const issues = await hydrateIssueAssignees(session, teamId, rawIssues);
  const sprints = sprintsRes.data?.sprintsList || [];
  const projectMembers = projectUsersRes.data?.projectMembers || [];
  const projectTeamMembers = projectUsersRes.data?.teamMembers || [];
  const teamMembers = teamUsersRes.data?.team_users_details || [];
  const issueAssigneeUsers = issues.flatMap((issue) => issue.assignees || []);

  return {
    ok: true,
    status: 200,
    data: {
      statuses,
      sprints,
      issues,
      members: mergeMembers(projectMembers, projectTeamMembers, teamMembers, issueAssigneeUsers),
      teamMembers: mergeMembers(teamMembers, projectTeamMembers, projectMembers),
      folders: foldersRes.data?.tcRepoStructure || [],
    },
  };
}

export async function loadRequirementsData(
  session: ServerSession,
  teamId: number,
  projectId: number
): Promise<OpResult<BugasuraRequirement[]>> {
  const res = await bugasuraGet<{ requirement_details?: BugasuraRequirement[]; requirements?: BugasuraRequirement[] }>(
    session,
    '/requirements/list',
    {
      team_id: teamId,
      project_id: projectId,
      app_id: projectId,
      start_at: 0,
      max_results: 100,
    }
  );
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return {
    ok: true,
    status: 200,
    data: res.data?.requirement_details || res.data?.requirements || [],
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
    bugasuraGet<{ comments_details?: BugasuraComment[]; comments?: BugasuraComment[] }>(
      session,
      '/issues/comments/list',
      { team_id: teamId, issue_key: issueKey, user_only: 0 }
    ),
    bugasuraGet<{ attachment_details?: BugasuraAttachment[]; attachments?: BugasuraAttachment[] }>(
      session,
      '/issues/attachments/get',
      { team_id: teamId, issue_key: issueKey }
    ),
    bugasuraGet<{
      issue_assignees?: BugasuraUser[];
      assignees_details?: BugasuraUser[];
      assignees?: BugasuraUser[];
    }>(session, '/issues/assignees/get', { team_id: teamId, issue_key: issueKey }),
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
      comments: commentsRes.data?.comments_details || commentsRes.data?.comments || [],
      attachments: attachmentsRes.data?.attachment_details || attachmentsRes.data?.attachments || [],
      assignees:
        assigneesRes.data?.issue_assignees ||
        assigneesRes.data?.assignees_details ||
        assigneesRes.data?.assignees ||
        [],
    },
  };
}

export async function loadRequirementCommentsData(
  session: ServerSession,
  teamId: number,
  projectId: number,
  requirementId: number
): Promise<OpResult<BugasuraComment[]>> {
  const res = await bugasuraGet<{ comments_details?: BugasuraComment[]; comments?: BugasuraComment[] }>(
    session,
    '/requirementcomments/list',
    { team_id: teamId, app_id: projectId, requirement_id: requirementId }
  );
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return {
    ok: true,
    status: 200,
    data: res.data?.comments_details || res.data?.comments || [],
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
      const res = await bugasuraGet<{ comments_details?: BugasuraComment[]; comments?: BugasuraComment[] }>(
        session,
        '/issues/comments/list',
        { team_id: teamId, issue_key: issueKey, user_only: 0 }
      );
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: res.data?.comments_details || res.data?.comments || [],
      };
    }

    case 'issue.attachments.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      if (!teamId || !issueKey) {
        return { ok: false, status: 400, error: 'Valid team_id and issue_key are required.' };
      }
      const res = await bugasuraGet<{ attachment_details?: BugasuraAttachment[]; attachments?: BugasuraAttachment[] }>(
        session,
        '/issues/attachments/get',
        { team_id: teamId, issue_key: issueKey }
      );
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: res.data?.attachment_details || res.data?.attachments || [],
      };
    }

    case 'issue.assignees.get': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const issueKey = requireIntParam(params.issue_key, 'issue_key');
      if (!teamId || !issueKey) {
        return { ok: false, status: 400, error: 'Valid team_id and issue_key are required.' };
      }
      const res = await bugasuraGet<{
        issue_assignees?: BugasuraUser[];
        assignees_details?: BugasuraUser[];
        assignees?: BugasuraUser[];
      }>(session, '/issues/assignees/get', { team_id: teamId, issue_key: issueKey });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data:
          res.data?.issue_assignees || res.data?.assignees_details || res.data?.assignees || [],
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
        tags: typeof params.tags === 'string' ? params.tags : undefined,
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
        file_name: fileName,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'sprint.create': {
      const teamId = requireIntParam(params.team_id, 'team_id');
      const projectId = requireIntParam(params.project_id, 'project_id');
      const sprintName = typeof params.sprint_name === 'string' ? params.sprint_name.trim() : '';
      if (!teamId || !projectId || !sprintName) {
        return {
          ok: false,
          status: 400,
          error: 'Valid team_id, project_id, and sprint_name are required.',
        };
      }
      const res = await bugasuraPostForm(session, '/sprints/add', {
        team_id: teamId,
        project_id: projectId,
        sprint_name: sprintName,
        start_date: typeof params.start_date === 'string' ? params.start_date : undefined,
        end_date: typeof params.end_date === 'string' ? params.end_date : undefined,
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
        team_id: teamId,
        app_id: projectId,
        folder_id: folderId,
        title,
        details: typeof params.details === 'string' ? params.details : '',
        priority: typeof params.priority === 'string' ? params.priority : 'P2',
        severity: typeof params.severity === 'string' ? params.severity : 'MEDIUM',
        tags: typeof params.tags === 'string' ? params.tags : '',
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
        team_id: teamId,
        app_id: projectId,
        requirement_id: requirementId,
        folder_id: folderId,
        title: typeof params.title === 'string' ? params.title.trim() : undefined,
        details: typeof params.details === 'string' ? params.details : undefined,
        priority: typeof params.priority === 'string' ? params.priority : undefined,
        severity: typeof params.severity === 'string' ? params.severity : undefined,
        tags: typeof params.tags === 'string' ? params.tags : undefined,
      });
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return { ok: true, status: 200, data: { ok: true } };
    }

    case 'req.delete': {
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
      const res = await bugasuraPostForm(session, '/requirement/delete', {
        team_id: teamId,
        app_id: projectId,
        requirement_id: requirementId,
        folder_id: folderId,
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
        requirement_id: requirementId,
        comment,
        parent_comment_id:
          params.parent_comment_id ? requireIntParam(params.parent_comment_id, 'parent_comment_id') ?? undefined : undefined,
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
        requirement_id: requirementId,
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
      const res = await bugasuraPostForm<{ comment?: BugasuraComment; updated_comment?: BugasuraComment }>(
        session,
        '/requirementcomments/delete',
        {
          team_id: teamId,
          app_id: projectId,
          requirement_id: requirementId,
          comment_id: commentId,
        }
      );
      if (!res.ok) return { ok: false, status: res.status, error: res.error };
      return {
        ok: true,
        status: 200,
        data: { comment: res.data?.updated_comment || res.data?.comment },
      };
    }
  }
}
