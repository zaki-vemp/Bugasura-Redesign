import { NextRequest, NextResponse } from 'next/server';
import { loadProjectData } from '@/lib/bugasura-operations';
import { requireIntParam } from '@/lib/bugasura-server';
import { getServerSession } from '@/lib/server-session';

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

  const res = await loadProjectData(session, teamId, projectId, sprintId);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || 'Could not load project.' },
      { status: res.status }
    );
  }

  return NextResponse.json(res.data);
}
