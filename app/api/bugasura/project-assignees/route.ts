import { NextRequest, NextResponse } from 'next/server';
import { loadProjectAssigneesMap } from '@/lib/bugasura-operations';
import { requireIntParam } from '@/lib/bugasura-server';
import { getServerSession } from '@/lib/server-session';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const keysRaw = req.nextUrl.searchParams.get('issue_keys') || '';
  const issueKeys = keysRaw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

  if (!teamId) {
    return NextResponse.json({ error: 'Valid team_id is required.' }, { status: 400 });
  }

  if (issueKeys.length === 0) {
    return NextResponse.json({ assigneesByIssue: {} });
  }

  const res = await loadProjectAssigneesMap(session, teamId, issueKeys);
  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || 'Could not hydrate issue assignees.' },
      { status: res.status }
    );
  }

  return NextResponse.json({ assigneesByIssue: res.data || {} });
}
