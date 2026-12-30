import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet } from '@/lib/bugasura-server';
import { parseStatusList } from '@/lib/bugasura-utils';
import { getServerSession } from '@/lib/server-session';
import type { BugasuraProject, BugasuraTeam } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const teamsRes = await bugasuraGet<{ team_list?: BugasuraTeam[] }>(session, '/teams/list', {
    get_invite_accepted_teams_only: 1,
    start_at: 0,
    max_results: 50,
  });

  if (!teamsRes.ok) {
    return NextResponse.json(
      { error: teamsRes.error || 'Could not load teams.' },
      { status: teamsRes.status }
    );
  }

  const rawTeams = teamsRes.data?.team_list || [];
  const teams = rawTeams.map((team) => ({
    ...team,
    statuses: parseStatusList(team.standard_status_list),
  }));

  const requestedTeamId = req.nextUrl.searchParams.get('team_id');
  const activeTeamId = requestedTeamId ? Number(requestedTeamId) : teams[0]?.team_id;

  let projects: BugasuraProject[] = [];
  if (activeTeamId && Number.isInteger(activeTeamId)) {
    const projectsRes = await bugasuraGet<{ project_list?: BugasuraProject[] }>(
      session,
      '/projects/list',
      {
        team_id: activeTeamId,
        start_at: 0,
        max_results: 100,
      }
    );
    if (projectsRes.ok) {
      projects = projectsRes.data?.project_list || [];
    }
  }

  return NextResponse.json({
    teams,
    activeTeamId: activeTeamId || null,
    projects,
  });
}
