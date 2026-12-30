import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChannelKey,
  buildWsUrl,
  getReconnectDelayMs,
  parseWsClientMessage,
  parseWsServerMessage,
} from './ws-protocol';
import { parseCookieHeader, verifyWsOrigin } from './server-session';

test('parseWsClientMessage validates allowlisted RPCs and channels safely', () => {
  assert.deepEqual(parseWsClientMessage('{"type":"ping"}'), { type: 'ping' });
  assert.equal(parseWsClientMessage('{"type":"rpc","id":"1","action":"evil.exec"}'), null);
  assert.equal(parseWsClientMessage('not-json'), null);
  assert.deepEqual(
    parseWsClientMessage(
      JSON.stringify({ type: 'rpc', id: 'rpc-1', action: 'project.get', params: { team_id: 1, project_id: 2 } })
    ),
    { type: 'rpc', id: 'rpc-1', action: 'project.get', params: { team_id: 1, project_id: 2 } }
  );
  assert.deepEqual(
    parseWsClientMessage(
      JSON.stringify({ type: 'subscribe', channel: { scope: 'issue_meta', teamId: 1, projectId: 2, issueKey: 99 } })
    ),
    { type: 'subscribe', channel: { scope: 'issue_meta', teamId: 1, projectId: 2, issueKey: 99 } }
  );
  assert.equal(
    parseWsClientMessage(
      JSON.stringify({ type: 'subscribe', channel: { scope: 'issue_meta', teamId: 1, projectId: 2 } })
    ),
    null
  );
});

test('parseWsServerMessage accepts valid sync and rpc_result frames', () => {
  const sync = parseWsServerMessage(
    JSON.stringify({
      type: 'sync',
      channel: { scope: 'project', teamId: 1, projectId: 2 },
      data: { issues: [] },
      ts: 123,
    })
  );
  assert.equal(sync?.type, 'sync');

  const res = parseWsServerMessage(
    JSON.stringify({ type: 'rpc_result', id: 'r1', ok: false, error: 'Unauthorized', status: 401 })
  );
  assert.deepEqual(res, {
    type: 'rpc_result',
    id: 'r1',
    ok: false,
    data: undefined,
    error: 'Unauthorized',
    status: 401,
  });
});

test('channel keys, ws URLs, reconnect backoff, cookie parsing, and origin checks', () => {
  assert.equal(buildChannelKey({ scope: 'project', teamId: 10, projectId: 20 }), 'project:10:20');
  assert.equal(
    buildChannelKey({ scope: 'req_comments', teamId: 10, projectId: 20, requirementId: 30 }),
    'req_comments:10:20:30'
  );
  assert.equal(buildWsUrl({ protocol: 'https:', host: 'app.example.com' }), 'wss://app.example.com/ws');
  assert.equal(buildWsUrl({ protocol: 'http:', host: 'localhost:3000' }), 'ws://localhost:3000/ws');
  assert.equal(getReconnectDelayMs(0), 500);
  assert.equal(getReconnectDelayMs(2), 2000);
  assert.equal(getReconnectDelayMs(10), 8000);

  assert.equal(parseCookieHeader('foo=bar; bb_session=abc.def.ghi; x=1', 'bb_session'), 'abc.def.ghi');
  assert.equal(parseCookieHeader('foo=bar', 'bb_session'), null);
  assert.equal(verifyWsOrigin('https://app.example.com', 'app.example.com'), true);
  assert.equal(verifyWsOrigin('https://evil.example.com', 'app.example.com'), false);
  assert.equal(verifyWsOrigin(undefined, 'app.example.com'), false);
});
