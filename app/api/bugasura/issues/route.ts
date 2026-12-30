import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet, bugasuraPostForm, requireIntParam } from '@/lib/bugasura-server';
import { validateIssueInput } from '@/lib/bugasura-utils';
import { getServerSession, verifyMutationOrigin } from '@/lib/server-session';
import type { BugasuraIssue } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const teamId = requireIntParam(req.nextUrl.searchParams.get('team_id'), 'team_id');
  const projectId = requireIntParam(req.nextUrl.searchParams.get('project_id'), 'project_id');
  const issueKeyRaw = req.nextUrl.searchParams.get('issue_key');

  if (!teamId || !projectId) {
    return NextResponse.json({ error: 'team_id and project_id are required.' }, { status: 400 });
  }

  if (issueKeyRaw) {
    const issueKey = requireIntParam(issueKeyRaw, 'issue_key');
    if (!issueKey) return NextResponse.json({ error: 'Invalid issue_key.' }, { status: 400 });
    const res = await bugasuraGet<{ issue_details?: BugasuraIssue }>(session, '/issues/get', {
      team_id: teamId,
      project_id: projectId,
      issue_key: issueKey,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ issue: res.data?.issue_details || null });
  }

  const sprintIdRaw = req.nextUrl.searchParams.get('sprint_id');
  const res = await bugasuraGet<{ issue_list?: BugasuraIssue[] }>(session, '/issues/list', {
    team_id: teamId,
    project_id: projectId,
    sprint_id: sprintIdRaw && sprintIdRaw !== 'all' ? Number(sprintIdRaw) : undefined,
    search_by_text: req.nextUrl.searchParams.get('search') || undefined,
    start_at: Number(req.nextUrl.searchParams.get('start_at') || 0),
    max_results: Math.min(Number(req.nextUrl.searchParams.get('max_results') || 100), 100),
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ issues: res.data?.issue_list || [] });
}

export async function POST(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });

  const teamId = requireIntParam(body.team_id, 'team_id');
  const sprintId = requireIntParam(body.sprint_id, 'sprint_id');
  if (!teamId || !sprintId) {
    return NextResponse.json({ error: 'Valid team_id and sprint_id are required.' }, { status: 400 });
  }

  const validationError = validateIssueInput({
    summary: String(body.summary || ''),
    tags: typeof body.tags === 'string' ? body.tags : undefined,
    severity: typeof body.severity === 'string' ? body.severity : undefined,
    issueType: typeof body.issue_type === 'string' ? body.issue_type : undefined,
  });
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const res = await bugasuraPostForm<{ issue_details?: BugasuraIssue }>(session, '/issues/add', {
    team_id: teamId,
    sprint_id: sprintId,
    summary: String(body.summary).trim(),
    description: typeof body.description === 'string' ? body.description : '',
    issue_type: typeof body.issue_type === 'string' ? body.issue_type.toUpperCase() : 'BUG',
    status: typeof body.status === 'string' ? body.status : undefined,
    severity: typeof body.severity === 'string' ? body.severity.toUpperCase() : 'MEDIUM',
    tags: typeof body.tags === 'string' ? body.tags.trim() : undefined,
    device_name: typeof body.device_name === 'string' ? body.device_name : undefined,
    os_name: typeof body.os_name === 'string' ? body.os_name : undefined,
    os_version: typeof body.os_version === 'string' ? body.os_version : undefined,
    browser_name: typeof body.browser_name === 'string' ? body.browser_name : undefined,
    browser_version: typeof body.browser_version === 'string' ? body.browser_version : undefined,
    resolution: typeof body.resolution === 'string' ? body.resolution : undefined,
    network_name: typeof body.network_name === 'string' ? body.network_name : undefined,
  });

  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ issue: res.data?.issue_details || null, message: res.data?.message });
}

export async function PATCH(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });

  const teamId = requireIntParam(body.team_id, 'team_id');
  const sprintId = requireIntParam(body.sprint_id, 'sprint_id');
  const issueKey = requireIntParam(body.issue_key, 'issue_key');
  if (!teamId || !sprintId || !issueKey) {
    return NextResponse.json(
      { error: 'Valid team_id, sprint_id, and issue_key are required.' },
      { status: 400 }
    );
  }

  if (typeof body.summary === 'string') {
    const err = validateIssueInput({
      summary: body.summary,
      tags: typeof body.tags === 'string' ? body.tags : undefined,
      severity: typeof body.severity === 'string' ? body.severity : undefined,
      issueType: typeof body.issue_type === 'string' ? body.issue_type : undefined,
    });
    if (err) return NextResponse.json({ error: err }, { status: 400 });
  }

  const fields: Record<string, string | number | undefined> = {
    team_id: teamId,
    sprint_id: sprintId,
    issue_key: issueKey,
  };
  const optionalKeys = [
    'summary',
    'description',
    'issue_type',
    'status',
    'severity',
    'tags',
    'device_name',
    'os_name',
    'os_version',
    'browser_name',
    'browser_version',
    'resolution',
    'network_name',
  ];
  for (const key of optionalKeys) {
    if (typeof body[key] === 'string') {
      fields[key] =
        key === 'severity' || key === 'issue_type'
          ? (body[key] as string).toUpperCase()
          : (body[key] as string);
    }
  }

  const res = await bugasuraPostForm<{ issue_details?: BugasuraIssue }>(
    session,
    '/issues/update',
    fields
  );
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ issue: res.data?.issue_details || null, message: res.data?.message });
}

export async function DELETE(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const session = getServerSession(req);
  if (!session) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });

  const teamId = requireIntParam(body.team_id, 'team_id');
  const rawKeys = Array.isArray(body.issue_keys)
    ? body.issue_keys.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  if (!teamId || rawKeys.length === 0) {
    return NextResponse.json({ error: 'Valid team_id and issue_keys are required.' }, { status: 400 });
  }

  const res = await bugasuraPostForm(session, '/issues/delete', {
    team_id: teamId,
    issue_key_list: rawKeys.join(','),
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ deleted: rawKeys, message: res.data?.message });
}
