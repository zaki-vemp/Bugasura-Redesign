import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraComment } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const issueKey = requireIntParam(req.nextUrl.searchParams.get('issue_key'), 'issue_key');
  const userOnly = req.nextUrl.searchParams.get('user_only') === '1' ? 1 : 0;

  if (!teamId || !issueKey) {
    return NextResponse.json({ error: 'Valid team_id and issue_key are required.' }, { status: 400 });
  }

  const res = await bugasuraGet<{
    comment_list?: BugasuraComment[];
    comments_list?: BugasuraComment[];
  }>(session, '/issues/comments/list', {
    team_id: teamId,
    issue_key: issueKey,
    get_user_comments_only: userOnly,
    start_at: 0,
    max_results: 100,
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  const comments = res.data?.comment_list || res.data?.comments_list || [];
  return NextResponse.json({ comments });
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
  const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';

  if (!teamId || !issueKey || !comment) {
    return NextResponse.json({ error: 'Valid team_id, issue_key, and comment are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm<{ comment_details?: BugasuraComment }>(
    session,
    '/issues/comments/add',
    {
      team_id: teamId,
      issue_key: issueKey,
      comment,
      is_public_comment: body?.is_public_comment === 0 ? 0 : 1,
    }
  );

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ comment: res.data?.comment_details || null, message: res.data?.message });
}

export async function PATCH(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const commentId = requireIntParam(body?.comment_id, 'comment_id');
  const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';

  if (!teamId || !commentId || !comment) {
    return NextResponse.json({ error: 'Valid team_id, comment_id, and comment are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/issues/comments/update', {
    team_id: teamId,
    comment_id: commentId,
    comment,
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
  const commentId = requireIntParam(body?.comment_id, 'comment_id');

  if (!teamId || !commentId) {
    return NextResponse.json({ error: 'Valid team_id and comment_id are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/issues/comments/delete', {
    team_id: teamId,
    comment_id: commentId,
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, message: res.data?.message });
}
