import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraAttachment } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const issueKey = requireIntParam(req.nextUrl.searchParams.get('issue_key'), 'issue_key');
  if (!teamId || !issueKey) {
    return NextResponse.json({ error: 'Valid team_id and issue_key are required.' }, { status: 400 });
  }

  const res = await bugasuraGet<{ issue_attachments?: BugasuraAttachment[] }>(
    session,
    '/issues/attachments/get',
    { team_id: teamId, issue_key: issueKey }
  );
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ attachments: res.data?.issue_attachments || [] });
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
  const fileNames = typeof body?.file_name === 'string' ? body.file_name.trim() : '';

  if (!teamId || !issueKey || !fileNames) {
    return NextResponse.json({ error: 'Valid team_id, issue_key, and file_name are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/issues/attachments/delete', {
    team_id: teamId,
    issue_key: issueKey,
    file_names: fileNames,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, message: res.data?.message });
}
