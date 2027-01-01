export type WsActionName =
  | 'teams.list'
  | 'projects.list'
  | 'issues.list'
  | 'issues.assignees.batch'
  | 'sprints.list'
  | 'members.list'
  | 'folders.list'
  | 'workspace.get'
  | 'project.get'
  | 'requirements.get'
  | 'issue.comments.get'
  | 'issue.attachments.get'
  | 'issue.assignees.get'
  | 'req.comments.get'
  | 'issue.create'
  | 'issue.update'
  | 'issue.delete'
  | 'assignee.add'
  | 'assignee.remove'
  | 'issue.comment.add'
  | 'issue.comment.update'
  | 'issue.comment.delete'
  | 'attachment.delete'
  | 'sprint.create'
  | 'sprint.update'
  | 'req.create'
  | 'req.update'
  | 'req.delete'
  | 'req.comment.add'
  | 'req.comment.update'
  | 'req.comment.delete';

export type WsChannel =
  | { scope: 'issues'; teamId: number; projectId: number }
  | { scope: 'sprints'; teamId: number; projectId: number }
  | { scope: 'members'; teamId: number; projectId: number }
  | { scope: 'project'; teamId: number; projectId: number }
  | { scope: 'requirements'; teamId: number; projectId: number }
  | { scope: 'issue_meta'; teamId: number; projectId: number; issueKey: number }
  | { scope: 'req_comments'; teamId: number; projectId: number; requirementId: number };

export type WsClientMessage =
  | { type: 'rpc'; id: string; action: WsActionName; params?: Record<string, unknown> }
  | { type: 'subscribe'; channel: WsChannel }
  | { type: 'unsubscribe'; channel: WsChannel }
  | { type: 'ping' };

export type WsServerMessage =
  | { type: 'connected'; ts: number }
  | { type: 'rpc_result'; id: string; ok: boolean; data?: unknown; error?: string; status?: number }
  | { type: 'sync'; channel: WsChannel; data: unknown; ts: number }
  | { type: 'pong'; ts: number };

const ALLOWED_ACTIONS = new Set<WsActionName>([
  'teams.list',
  'projects.list',
  'issues.list',
  'issues.assignees.batch',
  'sprints.list',
  'members.list',
  'folders.list',
  'workspace.get',
  'project.get',
  'requirements.get',
  'issue.comments.get',
  'issue.attachments.get',
  'issue.assignees.get',
  'req.comments.get',
  'issue.create',
  'issue.update',
  'issue.delete',
  'assignee.add',
  'assignee.remove',
  'issue.comment.add',
  'issue.comment.update',
  'issue.comment.delete',
  'attachment.delete',
  'sprint.create',
  'sprint.update',
  'req.create',
  'req.update',
  'req.delete',
  'req.comment.add',
  'req.comment.update',
  'req.comment.delete',
]);

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function isValidChannel(raw: unknown): raw is WsChannel {
  if (!raw || typeof raw !== 'object') return false;
  const ch = raw as Record<string, unknown>;
  if (!isPositiveInt(ch.teamId) || !isPositiveInt(ch.projectId)) return false;

  switch (ch.scope) {
    case 'issues':
    case 'sprints':
    case 'members':
    case 'project':
    case 'requirements':
      return true;
    case 'issue_meta':
      return isPositiveInt(ch.issueKey);
    case 'req_comments':
      return isPositiveInt(ch.requirementId);
    default:
      return false;
  }
}

export function buildChannelKey(channel: WsChannel): string {
  switch (channel.scope) {
    case 'issues':
      return `issues:${channel.teamId}:${channel.projectId}`;
    case 'sprints':
      return `sprints:${channel.teamId}:${channel.projectId}`;
    case 'members':
      return `members:${channel.teamId}:${channel.projectId}`;
    case 'project':
      return `project:${channel.teamId}:${channel.projectId}`;
    case 'requirements':
      return `requirements:${channel.teamId}:${channel.projectId}`;
    case 'issue_meta':
      return `issue_meta:${channel.teamId}:${channel.projectId}:${channel.issueKey}`;
    case 'req_comments':
      return `req_comments:${channel.teamId}:${channel.projectId}:${channel.requirementId}`;
  }
}

export function parseWsClientMessage(raw: string): WsClientMessage | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    if (parsed.type === 'ping') {
      return { type: 'ping' };
    }

    if (parsed.type === 'subscribe' || parsed.type === 'unsubscribe') {
      if (!isValidChannel(parsed.channel)) return null;
      return { type: parsed.type, channel: parsed.channel };
    }

    if (parsed.type === 'rpc') {
      if (typeof parsed.id !== 'string' || parsed.id.length === 0 || parsed.id.length > 100) {
        return null;
      }
      if (typeof parsed.action !== 'string' || !ALLOWED_ACTIONS.has(parsed.action as WsActionName)) {
        return null;
      }
      const params =
        parsed.params && typeof parsed.params === 'object' && !Array.isArray(parsed.params)
          ? (parsed.params as Record<string, unknown>)
          : undefined;
      return {
        type: 'rpc',
        id: parsed.id,
        action: parsed.action as WsActionName,
        params,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function parseWsServerMessage(raw: string): WsServerMessage | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    if (parsed.type === 'connected' && typeof parsed.ts === 'number') {
      return { type: 'connected', ts: parsed.ts };
    }
    if (parsed.type === 'pong' && typeof parsed.ts === 'number') {
      return { type: 'pong', ts: parsed.ts };
    }
    if (parsed.type === 'rpc_result' && typeof parsed.id === 'string' && typeof parsed.ok === 'boolean') {
      return {
        type: 'rpc_result',
        id: parsed.id,
        ok: parsed.ok,
        data: parsed.data,
        error: typeof parsed.error === 'string' ? parsed.error : undefined,
        status: typeof parsed.status === 'number' ? parsed.status : undefined,
      };
    }
    if (parsed.type === 'sync' && isValidChannel(parsed.channel) && typeof parsed.ts === 'number') {
      return {
        type: 'sync',
        channel: parsed.channel,
        data: parsed.data,
        ts: parsed.ts,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function buildWsUrl(locationLike: { protocol: string; host: string }): string {
  const wsProto = locationLike.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${locationLike.host}/ws`;
}

export function getReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(500 * 2 ** safeAttempt, 8_000);
}
