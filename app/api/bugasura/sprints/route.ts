import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraSprint } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const projectId = requireIntParam(req.nextUrl.searchParams.get('project_id'), 'project_id');
  if (!teamId || !projectId) {
    return NextResponse.json({ error: 'Valid team_id and project_id are required.' }, { status: 400 });
  }

  const res = await bugasuraGet<{ sprintsList?: BugasuraSprint[] }>(session, '/sprints/list', {
    team_id: teamId,
    project_id: projectId,
    start_at: 0,
    max_results: 100,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ sprints: res.data?.sprintsList || [] });
}

export async function POST(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const projectId = requireIntParam(body?.project_id, 'project_id');
  const sprintName = typeof body?.sprint_name === 'string' ? body.sprint_name.trim() : '';

  if (!teamId || !projectId || sprintName.length < 5) {
    return NextResponse.json(
      { error: 'Sprint name must be at least 5 characters.' },
      { status: 400 }
    );
  }

  const res = await bugasuraPostForm<{ sprint_details?: BugasuraSprint }>(session, '/sprints/add', {
    team_id: teamId,
    project_id: projectId,
    sprint_name: sprintName,
    start_date: typeof body?.start_date === 'string' ? body.start_date : undefined,
    end_date: typeof body?.end_date === 'string' ? body.end_date : undefined,
    duration: typeof body?.duration === 'number' ? body.duration : 14,
    sprint_status: typeof body?.sprint_status === 'string' ? body.sprint_status : 'SCHEDULED',
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ sprint: res.data?.sprint_details || null, message: res.data?.message });
}

export async function PATCH(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const teamId = requireIntParam(body?.team_id, 'team_id');
  const sprintId = requireIntParam(body?.sprint_id, 'sprint_id');
  if (!teamId || !sprintId) {
    return NextResponse.json({ error: 'Valid team_id and sprint_id are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/sprints/update', {
    team_id: teamId,
    sprint_id: sprintId,
    sprint_name: typeof body?.sprint_name === 'string' ? body.sprint_name.trim() : undefined,
    start_date: typeof body?.start_date === 'string' ? body.start_date : undefined,
    end_date: typeof body?.end_date === 'string' ? body.end_date : undefined,
    duration: typeof body?.duration === 'number' ? body.duration : undefined,
    sprint_status: typeof body?.sprint_status === 'string' ? body.sprint_status : undefined,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, message: res.data?.message });
}
