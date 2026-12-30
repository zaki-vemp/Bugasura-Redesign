import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraComment } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const appId = requireIntParam(req.nextUrl.searchParams.get('project_id'), 'project_id');
  const requirementId = requireIntParam(req.nextUrl.searchParams.get('requirement_id'), 'requirement_id');
  const reportIdRaw = req.nextUrl.searchParams.get('report_id');

  if (!teamId || !appId || !requirementId) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, and requirement_id are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraGet<{ commentsList?: BugasuraComment[] }>(
    session,
    '/requirementcomments/list',
    {
      team_id: teamId,
      app_id: appId,
      requirementId,
      report_id: reportIdRaw && reportIdRaw !== 'all' ? Number(reportIdRaw) : undefined,
    }
  );

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ comments: res.data?.commentsList || [] });
}

export async function POST(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const appId = requireIntParam(body?.project_id, 'project_id');
  const requirementId = requireIntParam(body?.requirement_id, 'requirement_id');
  const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';

  if (!teamId || !appId || !requirementId || !comment) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, requirement_id, and comment are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm<{ commentDetails?: BugasuraComment }>(
    session,
    '/requirementcomments/add',
    {
      team_id: teamId,
      app_id: appId,
      requirementId,
      comment,
      parentCommentId: body?.parent_comment_id ? Number(body.parent_comment_id) : undefined,
      report_id: body?.report_id ? Number(body.report_id) : undefined,
    }
  );

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({
    comment: res.data?.commentDetails || null,
    message: res.data?.message,
  });
}

export async function PATCH(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const appId = requireIntParam(body?.project_id, 'project_id');
  const requirementId = requireIntParam(body?.requirement_id, 'requirement_id');
  const commentId = requireIntParam(body?.comment_id, 'comment_id');
  const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';

  if (!teamId || !appId || !requirementId || !commentId || !comment) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, requirement_id, comment_id, and comment are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm<{ commentDetails?: BugasuraComment }>(
    session,
    '/requirementcomments/update',
    {
      team_id: teamId,
      app_id: appId,
      requirementId,
      comment_id: commentId,
      comment,
      reportId: body?.report_id ? Number(body.report_id) : undefined,
    }
  );

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({
    comment: res.data?.commentDetails || null,
    message: res.data?.message,
  });
}

export async function DELETE(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const appId = requireIntParam(body?.project_id, 'project_id');
  const requirementId = requireIntParam(body?.requirement_id, 'requirement_id');
  const commentId = requireIntParam(body?.comment_id, 'comment_id');

  if (!teamId || !appId || !requirementId || !commentId) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, requirement_id, and comment_id are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm<{ commentDetails?: BugasuraComment }>(
    session,
    '/requirementcomments/delete',
    {
      team_id: teamId,
      app_id: appId,
      requirementId,
      comment_id: commentId,
      report_id: body?.report_id ? Number(body.report_id) : undefined,
    }
  );

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({
    comment: res.data?.commentDetails || null,
    message: res.data?.message,
  });
}
