import crypto from 'node:crypto';
import http from 'node:http';
import { parse } from 'node:url';
import next from 'next';
import { WebSocket, WebSocketServer } from 'ws';
import {
  executeWsAction,
  loadIssueMetaSnapshot,
  loadIssuesData,
  loadMembersData,
  loadProjectData,
  loadRequirementCommentsData,
  loadRequirementsData,
  loadSprintsData,
} from './lib/bugasura-operations.ts';
import {
  decryptSessionPayload,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifyWsOrigin,
  type ServerSession,
} from './lib/server-session.ts';
import {
  buildChannelKey,
  parseWsClientMessage,
  type WsActionName,
  type WsChannel,
  type WsServerMessage,
} from './lib/ws-protocol.ts';

const PORT = Number(process.env.PORT || 3000);
const HOSTNAME = '0.0.0.0';
const DEV = process.env.NODE_ENV !== 'production';

const ROOM_INTERVAL_MS: Record<WsChannel['scope'], number> = {
  issues: 10_000,
  sprints: 20_000,
  members: 30_000,
  project: 15_000,
  requirements: 15_000,
  issue_meta: 5_000,
  req_comments: 5_000,
};

interface AuthedSocket extends WebSocket {
  isAlive: boolean;
  session: ServerSession;
  sessionHash: string;
  rooms: Set<string>;
}

interface RoomState {
  fullKey: string;
  sessionHash: string;
  session: ServerSession;
  channel: WsChannel;
  sockets: Set<AuthedSocket>;
  timer: NodeJS.Timeout | null;
  inFlight: boolean;
  lastHash: string | null;
  lastData: unknown;
}

const rooms = new Map<string, RoomState>();

function hashValue(input: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
}

function sendFrame(ws: WebSocket, message: WsServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

async function fetchChannelSnapshot(room: RoomState): Promise<{ ok: boolean; data?: unknown }> {
  const { channel, session } = room;
  switch (channel.scope) {
    case 'issues': {
      const res = await loadIssuesData(session, channel.teamId, channel.projectId);
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
    case 'sprints': {
      const res = await loadSprintsData(session, channel.teamId, channel.projectId);
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
    case 'members': {
      const res = await loadMembersData(session, channel.teamId, channel.projectId);
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
    case 'project': {
      const res = await loadProjectData(session, channel.teamId, channel.projectId);
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
    case 'requirements': {
      const res = await loadRequirementsData(session, channel.teamId, channel.projectId);
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
    case 'issue_meta': {
      const res = await loadIssueMetaSnapshot(session, channel.teamId, channel.issueKey);
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
    case 'req_comments': {
      const res = await loadRequirementCommentsData(
        session,
        channel.teamId,
        channel.projectId,
        channel.requirementId
      );
      return res.ok ? { ok: true, data: res.data } : { ok: false };
    }
  }
}

async function syncRoom(room: RoomState, forcePush = false): Promise<void> {
  if (room.inFlight || room.sockets.size === 0) return;
  room.inFlight = true;
  try {
    const res = await fetchChannelSnapshot(room);
    if (!res.ok || room.sockets.size === 0) return;
    const nextHash = hashValue(res.data);
    if (forcePush || nextHash !== room.lastHash) {
      room.lastHash = nextHash;
      room.lastData = res.data;
      const frame: WsServerMessage = {
        type: 'sync',
        channel: room.channel,
        data: res.data,
        ts: Date.now(),
      };
      for (const client of room.sockets) {
        sendFrame(client, frame);
      }
    }
  } finally {
    room.inFlight = false;
  }
}

function subscribeSocket(ws: AuthedSocket, channel: WsChannel): void {
  const channelKey = buildChannelKey(channel);
  const fullKey = `${ws.sessionHash}:${channelKey}`;
  let room = rooms.get(fullKey);

  if (!room) {
    room = {
      fullKey,
      sessionHash: ws.sessionHash,
      session: ws.session,
      channel,
      sockets: new Set(),
      timer: null,
      inFlight: false,
      lastHash: null,
      lastData: undefined,
    };
    rooms.set(fullKey, room);
    const intervalMs = ROOM_INTERVAL_MS[channel.scope];
    room.timer = setInterval(() => {
      void syncRoom(room!);
    }, intervalMs);
  }

  if (!room.sockets.has(ws)) {
    room.sockets.add(ws);
    ws.rooms.add(fullKey);
    if (room.lastData !== undefined) {
      sendFrame(ws, {
        type: 'sync',
        channel: room.channel,
        data: room.lastData,
        ts: Date.now(),
      });
    } else {
      void syncRoom(room, true);
    }
  }
}

function unsubscribeSocket(ws: AuthedSocket, fullKey: string): void {
  const room = rooms.get(fullKey);
  if (!room) return;
  room.sockets.delete(ws);
  ws.rooms.delete(fullKey);
  if (room.sockets.size === 0) {
    if (room.timer) clearInterval(room.timer);
    rooms.delete(fullKey);
  }
}

function cleanupSocket(ws: AuthedSocket): void {
  for (const fullKey of Array.from(ws.rooms)) {
    unsubscribeSocket(ws, fullKey);
  }
}

function triggerAffectedRoomSync(
  sessionHash: string,
  action: WsActionName,
  params: Record<string, unknown> = {}
): void {
  const teamId = Number(params.team_id || 0);
  const projectId = Number(params.project_id || 0);
  const issueKey = Number(params.issue_key || 0);
  const requirementId = Number(params.requirement_id || 0);

  for (const room of rooms.values()) {
    if (room.sessionHash !== sessionHash) continue;
    const ch = room.channel;
    if (teamId && ch.teamId !== teamId) continue;

    if (action === 'issue.create' || action === 'issue.update' || action === 'issue.delete') {
      if (
        (ch.scope === 'issues' || ch.scope === 'project') &&
        (!projectId || ch.projectId === projectId)
      ) {
        void syncRoom(room);
      }
    } else if (action === 'sprint.create' || action === 'sprint.update') {
      if (
        (ch.scope === 'sprints' || ch.scope === 'project') &&
        (!projectId || ch.projectId === projectId)
      ) {
        void syncRoom(room);
      }
    } else if (action === 'assignee.add' || action === 'assignee.remove') {
      if (
        ch.scope === 'issues' ||
        ch.scope === 'project' ||
        (ch.scope === 'issue_meta' && ch.issueKey === issueKey)
      ) {
        void syncRoom(room);
      }
    } else if (
      action === 'issue.comment.add' ||
      action === 'issue.comment.update' ||
      action === 'issue.comment.delete' ||
      action === 'attachment.delete'
    ) {
      if (ch.scope === 'issue_meta' && (!issueKey || ch.issueKey === issueKey)) {
        void syncRoom(room);
      }
    } else if (action === 'req.create' || action === 'req.update' || action === 'req.delete') {
      if (ch.scope === 'requirements' && (!projectId || ch.projectId === projectId)) {
        void syncRoom(room);
      }
    } else if (
      action === 'req.comment.add' ||
      action === 'req.comment.update' ||
      action === 'req.comment.delete'
    ) {
      if (
        ch.scope === 'req_comments' &&
        (!projectId || ch.projectId === projectId) &&
        (!requirementId || ch.requirementId === requirementId)
      ) {
        void syncRoom(room);
      }
    }
  }
}

async function main() {
  const app = next({ dev: DEV, hostname: HOSTNAME, port: PORT });
  const handle = app.getRequestHandler();
  await app.prepare();

  const server = http.createServer((req, res) => {
    const parsedUrl = parse(req.url || '/', true);
    void handle(req, res, parsedUrl);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const { pathname } = parse(req.url || '/', false);
    if (pathname !== '/ws') {
      return;
    }

    const rawHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : undefined) || req.headers.host;
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;

    if (origin && !verifyWsOrigin(origin, rawHost)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const cookieValue = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
    const session = cookieValue ? decryptSessionPayload(cookieValue) : null;
    if (!session) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      const authed = ws as AuthedSocket;
      authed.isAlive = true;
      authed.session = session;
      authed.sessionHash = crypto
        .createHash('sha256')
        .update(`${session.scheme}:${session.token}`)
        .digest('hex')
        .slice(0, 24);
      authed.rooms = new Set();
      wss.emit('connection', authed, req);
    });
  });

  wss.on('connection', (socket: WebSocket) => {
    const ws = socket as AuthedSocket;
    sendFrame(ws, { type: 'connected', ts: Date.now() });

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (rawBuf) => {
      const rawText = typeof rawBuf === 'string' ? rawBuf : rawBuf.toString('utf8');
      const msg = parseWsClientMessage(rawText);
      if (!msg) return;

      if (msg.type === 'ping') {
        sendFrame(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (msg.type === 'subscribe') {
        subscribeSocket(ws, msg.channel);
        return;
      }

      if (msg.type === 'unsubscribe') {
        unsubscribeSocket(ws, `${ws.sessionHash}:${buildChannelKey(msg.channel)}`);
        return;
      }

      if (msg.type === 'rpc') {
        void executeWsAction(ws.session, msg.action, msg.params)
          .then((res) => {
            sendFrame(ws, {
              type: 'rpc_result',
              id: msg.id,
              ok: res.ok,
              data: res.data,
              error: res.error,
              status: res.status,
            });
            if (res.ok) {
              triggerAffectedRoomSync(ws.sessionHash, msg.action, msg.params);
            }
          })
          .catch(() => {
            sendFrame(ws, {
              type: 'rpc_result',
              id: msg.id,
              ok: false,
              error: 'Unexpected server error while contacting Bugasura.',
              status: 500,
            });
          });
      }
    });

    ws.on('close', () => cleanupSocket(ws));
    ws.on('error', () => cleanupSocket(ws));
  });

  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      const ws = client as AuthedSocket;
      if (!ws.isAlive) {
        cleanupSocket(ws);
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30_000);

  wss.on('close', () => clearInterval(heartbeat));

  server.listen(PORT, HOSTNAME, () => {
    console.log(`Bugasura Board ready on http://localhost:${PORT} (WebSocket at /ws)`);
  });
}

void main();
