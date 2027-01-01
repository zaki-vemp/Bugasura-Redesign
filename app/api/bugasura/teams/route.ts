import { NextRequest, NextResponse } from 'next/server';
import { loadTeamsData } from '@/lib/bugasura-operations';
import { getServerSession } from '@/lib/server-session';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const res = await loadTeamsData(session);
  if (!res.ok) {
    return NextResponse.json({ error: res.error || 'Could not load teams.' }, { status: res.status });
  }

  return NextResponse.json({ teams: res.data || [] });
}
