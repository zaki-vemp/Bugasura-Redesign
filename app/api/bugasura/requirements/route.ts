import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraRequirement } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const appId = requireIntParam(req.nextUrl.searchParams.get('project_id'), 'project_id');
  if (!teamId || !appId) {
    return NextResponse.json({ error: 'Valid team_id and project_id are required.' }, { status: 400 });
  }

  const sprintIdRaw = req.nextUrl.searchParams.get('sprint_id');
  const res = await bugasuraGet<{
    requirementsList?: {
      parents?: BugasuraRequirement[];
      others?: BugasuraRequirement[];
    };
  }>(session, '/requirements/list', {
    teamId,
    team_id: teamId,
    appId,
    sprintId: sprintIdRaw && sprintIdRaw !== 'all' ? Number(sprintIdRaw) : undefined,
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  const parents = res.data?.requirementsList?.parents || [];
  const others = res.data?.requirementsList?.others || [];
  return NextResponse.json({ requirements: [...parents, ...others] });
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
  const folderId = requireIntParam(body?.folder_id, 'folder_id');
  const title = typeof body?.title === 'string' ? body.title.trim() : '';

  if (!teamId || !appId || !folderId || !title) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, folder_id, and title are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm<{ requirement_id?: number }>(session, '/requirement/add', {
    teamId,
    appId,
    folderId,
    isQuickAdd: 0,
    title,
    details: typeof body?.details === 'string' ? body.details : undefined,
    severity: typeof body?.severity === 'string' ? body.severity.toUpperCase() : 'MEDIUM',
    priority: typeof body?.priority === 'string' ? body.priority.toUpperCase() : 'P2',
    source: 'CUSTOM',
    tags: typeof body?.tags === 'string' ? body.tags.trim() : undefined,
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({
    requirement_id: res.data?.requirement_id || null,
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
  const folderId = requireIntParam(body?.folder_id, 'folder_id');

  if (!teamId || !appId || !requirementId || !folderId) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, requirement_id, and folder_id are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm(session, '/requirement/update', {
    teamId,
    appId,
    requirementId,
    folderId,
    title: typeof body?.title === 'string' ? body.title.trim() : undefined,
    details: typeof body?.details === 'string' ? body.details : undefined,
    priority: typeof body?.priority === 'string' ? body.priority.toUpperCase() : undefined,
    severity: typeof body?.severity === 'string' ? body.severity.toUpperCase() : undefined,
    tags: typeof body?.tags === 'string' ? body.tags.trim() : undefined,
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
  const appId = requireIntParam(body?.project_id, 'project_id');
  const requirementId = requireIntParam(body?.requirement_id, 'requirement_id');

  if (!teamId || !appId || !requirementId) {
    return NextResponse.json(
      { error: 'Valid team_id, project_id, and requirement_id are required.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm(session, '/requirement/delete', {
    teamId,
    appId,
    requirementId,
    folder_id: body?.folder_id ? Number(body.folder_id) : undefined,
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, message: res.data?.message });
}
