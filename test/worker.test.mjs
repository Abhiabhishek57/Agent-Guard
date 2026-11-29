import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { localBinding } from '../scripts/local-db.mjs';
import worker from '../worker/index.js';

const origin = 'https://agentguard.example';
const email = { tool: 'send_email', arguments: { to: 'user@example.org', subject: 'Meeting', body: 'Sample message' } };
const list = { tool: 'list_files', arguments: {} };

function workspace(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec('PRAGMA foreign_keys = ON');
  const migrationDir = new URL('../drizzle/', import.meta.url);
  const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', migrationDir)));
  for (const entry of journal.entries) sqlite.exec(readFileSync(new URL(entry.tag + '.sql', migrationDir), 'utf8'));
  const DB = localBinding(sqlite);
  async function call(path, body, owner = 'alice', requestOrigin = origin) {
    const headers = { 'content-type': 'application/json', origin: requestOrigin };
    if (owner) headers['oai-authenticated-user-id'] = owner;
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body),
    }), { DB });
    return { status: response.status, data: await response.json() };
  }
  async function evaluate(payload, owner) {
    const response = await call('evaluate', payload, owner);
    assert.equal(response.status, 201);
    return response.data.request;
  }
  return { sqlite, call, evaluate };
}

test('older approvals remain reachable through unrelated activity and same-timestamp page boundaries', async t => {
  const { call, evaluate, sqlite } = workspace(t);
  const ids = [];
  for (let i = 0; i < 52; i++) ids.push((await evaluate(email)).id);
  ids.sort();
  sqlite.prepare('UPDATE requests SET created_at = ?').run('2020-01-01T00:00:00.000Z');
  for (let i = 0; i < 250; i++) await evaluate(list);
  const other = await evaluate(email, 'bob');

  const state = (await call('state')).data;
  assert.equal(state.requests.length, 250);
  assert.ok(state.requests.every(row => row.tool === 'list_files'));
  assert.equal(state.approvals.total, ids.length);
  assert.deepEqual(state.approvals.requests.map(row => row.id), ids.slice(0, 50));
  const cursor = state.approvals.next;
  assert.equal(cursor, ids[49]);
  assert.equal((await call('requests/' + cursor + '/reject', {})).status, 200);
  const tail = (await call('approvals?after=' + cursor)).data;
  assert.deepEqual(tail.requests.map(row => row.id), ids.slice(50));
  assert.equal(tail.next, null);
  assert.equal((await call('state')).data.approvals.total, 51);
  assert.deepEqual((await call('approvals', undefined, 'bob')).data.requests.map(row => row.id), [other.id]);
  assert.deepEqual((await call('approvals?after=' + other.id)).data.requests, []);
  assert.equal((await call('approvals?after=bad')).status, 400);
});

test('competing approvals and executions produce one transition and audit event each', async t => {
  const { call, evaluate } = workspace(t);
  const row = await evaluate(email);
  const action = name => call('requests/' + row.id + '/' + name, {});
  assert.equal((await action('execute')).status, 409);
  for (const name of ['approve', 'execute']) {
    const pair = await Promise.all([action(name), action(name)]);
    assert.deepEqual(pair.map(response => response.status).sort(), [200, 409]);
  }
  assert.equal((await action('reject')).status, 409);
  const audit = (await call('export')).data;
  assert.deepEqual(audit.events.map(event => event.action).sort(), ['APPROVE', 'EVALUATED', 'EXECUTE']);
  assert.equal(audit.requests[0].result.simulated, true);
  assert.deepEqual(audit.requests[0].arguments, { to: '[redacted]', subject: '[redacted]', body: '[redacted]' });
});

test('failed audit writes roll back evaluations and approval decisions', async t => {
  const { sqlite, call, evaluate } = workspace(t);
  const row = await evaluate(email);
  sqlite.exec("CREATE TRIGGER stop_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END");
  assert.equal((await call('evaluate', list)).status, 503);
  assert.equal((await call('requests/' + row.id + '/approve', {})).status, 503);
  const audit = (await call('export')).data;
  assert.equal(audit.events.length, 1);
  assert.equal(audit.requests.length, 1);
  assert.equal(audit.requests[0].status, 'PENDING_APPROVAL');
});

test('owner, origin, immutable arguments and policy decisions are enforced at the API', async t => {
  const { call, evaluate } = workspace(t);
  assert.equal((await call('state', undefined, null)).status, 401);
  assert.equal((await call('evaluate', list, 'alice', 'https://other.example')).status, 403);
  const pending = await evaluate(email);
  const approve = 'requests/' + pending.id + '/approve';
  assert.equal((await call(approve, {}, 'bob')).status, 404);
  assert.equal((await call(approve, { arguments: {} })).status, 400);
  assert.deepEqual((await call('export', undefined, 'bob')).data.events, []);
  assert.equal((await call('requests/' + pending.id + '/reject', {})).status, 200);
  assert.equal((await call('requests/' + pending.id + '/execute', {})).status, 409);
  const blocked = await evaluate({ tool: 'read_file', arguments: { path: '/workspace/.env' } });
  assert.equal(blocked.arguments.path, '[restricted path]');
  assert.equal((await call('requests/' + blocked.id + '/execute', {})).status, 409);
  const ready = await evaluate(list);
  const execution = await call('requests/' + ready.id + '/execute', {});
  assert.equal(execution.status, 200);
  assert.ok(execution.data.request.result.files.includes('/workspace/README.md'));
});
