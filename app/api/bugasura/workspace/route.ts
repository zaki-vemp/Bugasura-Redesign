import { NextRequest, NextResponse } from 'next/server';
import { loadWorkspaceData } from '@/lib/bugasura-operations';
import { requireIntParam } from '@/lib/bugasura-server';
import { getServerSession } from '@/lib/server-session';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const requestedTeamId = req.nextUrl.searchParams.get('team_id');
  const teamId = requestedTeamId ? requireIntParam(requestedTeamId, 'team_id') : null;
  const res = await loadWorkspaceData(session, teamId);

  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || 'Could not load workspace.' },
      { status: res.status }
    );
  }

  return NextResponse.json(res.data);
}
