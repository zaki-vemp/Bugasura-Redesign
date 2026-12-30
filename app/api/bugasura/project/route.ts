import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { mergeMembers, parseStatusList } from '@/lib/bugasura-utils';
import { getServerSession, type ServerSession } from '@/lib/server-session';
import type {
  BugasuraFolder,
  BugasuraIssue,
  BugasuraSprint,
  BugasuraTeam,
  BugasuraUser,
} from '@/lib/types';

const ASSIGNEE_HYDRATE_CONCURRENCY = 10;

async function hydrateIssueAssignees(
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

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const projectId = requireIntParam(req.nextUrl.searchParams.get('project_id'), 'project_id');
  const sprintIdRaw = req.nextUrl.searchParams.get('sprint_id');
  const sprintId = sprintIdRaw && sprintIdRaw !== 'all' ? Number(sprintIdRaw) : undefined;

  if (!teamId || !projectId) {
    return NextResponse.json({ error: 'Valid team_id and project_id are required.' }, { status: 400 });
  }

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
    return NextResponse.json(
      { error: issuesRes.error || 'Could not load project issues.' },
      { status: issuesRes.status }
    );
  }

  const statuses = parseStatusList(teamRes.data?.team_details?.standard_status_list);
  const rawIssues = issuesRes.data?.issue_list || [];
  const issues = await hydrateIssueAssignees(session, teamId, rawIssues);
  const sprints = sprintsRes.data?.sprintsList || [];
  const projectMembers = projectUsersRes.data?.projectMembers || [];
  const projectTeamMembers = projectUsersRes.data?.teamMembers || [];
  const teamMembers = teamUsersRes.data?.team_users_details || [];
  const issueAssigneeUsers = issues.flatMap((issue) => issue.assignees || []);

  const allMembers = mergeMembers(
    projectMembers,
    projectTeamMembers,
    teamMembers,
    issueAssigneeUsers
  );

  const folders = foldersRes.data?.tcRepoStructure || [];

  return NextResponse.json({
    statuses,
    sprints,
    issues,
    members: allMembers,
    teamMembers: mergeMembers(teamMembers, projectTeamMembers, projectMembers),
    folders,
  });
}
