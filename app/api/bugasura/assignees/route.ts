import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraUser } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const issueKey = requireIntParam(req.nextUrl.searchParams.get('issue_key'), 'issue_key');
  if (!teamId || !issueKey) {
    return NextResponse.json({ error: 'Valid team_id and issue_key are required.' }, { status: 400 });
  }

  const res = await bugasuraGet<{
    issue_assignees?: BugasuraUser[];
    assignees_details?: BugasuraUser[];
    assignees?: BugasuraUser[];
  }>(session, '/issues/assignees/get', { team_id: teamId, issue_key: issueKey });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });

  const list =
    res.data?.issue_assignees || res.data?.assignees_details || res.data?.assignees || [];
  return NextResponse.json({ assignees: list });
}

export async function POST(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const issueKey = requireIntParam(body?.issue_key, 'issue_key');
  const userIds = Array.isArray(body?.user_ids)
    ? body.user_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  if (!teamId || !issueKey || userIds.length === 0) {
    return NextResponse.json({ error: 'Valid team_id, issue_key, and user_ids are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/issues/assignees/add', {
    team_id: teamId,
    issue_key: issueKey,
    assignees_list: userIds.join(','),
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, message: res.data?.message });
}

export async function DELETE(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const issueKey = requireIntParam(body?.issue_key, 'issue_key');
  const userIds = Array.isArray(body?.user_ids)
    ? body.user_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  if (!teamId || !issueKey || userIds.length === 0) {
    return NextResponse.json({ error: 'Valid team_id, issue_key, and user_ids are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/issues/assignees/remove', {
    team_id: teamId,
    issue_key: issueKey,
    assignees_list: userIds.join(','),
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, message: res.data?.message });
}
