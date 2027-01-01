import { NextRequest, NextResponse } from 'next/server';
import { loadProjectsData } from '@/lib/bugasura-operations';
import { requireIntParam } from '@/lib/bugasura-server';
import { getServerSession } from '@/lib/server-session';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  if (!teamId) {
    return NextResponse.json({ error: 'Valid team_id is required.' }, { status: 400 });
  }

  const res = await loadProjectsData(session, teamId);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || 'Could not load projects for this team.' },
      { status: res.status }
    );
  }

  return NextResponse.json({ projects: res.data || [] });
}
