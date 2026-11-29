/**
 * Contract: every public method sends the documented verb, URL, team binding,
 * content type, User-Agent and server-only credentials. A per-request team
 * wins over the client default on collection routes and is never sent on
 * detail routes. Configuration and input guards refuse before any request.
 * Server-minted write context stays on its explicit request and its retries;
 * it never replaces the bearer credential or becomes client-wide state.
 * The fetch, default or custom, is called unbound and may answer synchronously.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TotemClient, TotemApiError, SDK_VERSION } from '../dist/index.js';
import { KEY, problem, serve } from './helpers.mjs';

const routes = [
  ['integration', client => client.me.get(), 'GET', '/v1/me', false],
  ['teams', client => client.teams.list(), 'GET', '/v1/teams', false],
  ['team', client => client.teams.get('team_ABC'), 'GET', '/v1/teams/team_ABC', false],
  ['boards', client => client.boards.list({ limit: 2 }), 'GET', '/v1/boards?limit=2', true],
  ['members', client => client.members.list(), 'GET', '/v1/members', true],
  ['services', client => client.bookingServices.list(), 'GET', '/v1/booking_services', true],
  ['knowledge', client => client.knowledge.search({ query: 'What is included?', max_results: 2 }), 'POST', '/v1/knowledge/search', true, '{"query":"What is included?","max_results":2}'],
  ['leads', client => client.leads.list({ status: 'new' }), 'GET', '/v1/leads?status=new', true],
  ['lead', client => client.leads.get('lead_ABC'), 'GET', '/v1/leads/lead_ABC', false],
  ['search', client => client.leads.search({ email: 'alice+crm@example.invalid' }), 'POST', '/v1/leads/search', true, '{"email":"alice+crm@example.invalid"}'],
  ['activities', client => client.leads.activities('lead_ABC', { limit: 1 }), 'GET', '/v1/leads/lead_ABC/activities?limit=1', false],
  ['upsert', client => client.leads.upsert({ origin: 'import', email: 'ada@example.com', note: 'Requested a repair proposal.', initial_custom_values: [{ name: 'Rol', label: 'Role', value: 'Owner' }] }), 'POST', '/v1/leads', true, '{"origin":"import","email":"ada@example.com","note":"Requested a repair proposal.","initial_custom_values":[{"name":"Rol","label":"Role","value":"Owner"}]}', 201],
  ['update', client => client.leads.update('lead_ABC', { name: 'Ada' }, { ifMatch: '"lead_ABC:7"' }), 'PATCH', '/v1/leads/lead_ABC', false, '{"name":"Ada"}'],
  ['add note', client => client.leads.addNote('lead_ABC', { body: 'Asked for a proposal.' }), 'POST', '/v1/leads/lead_ABC/notes', false, '{"body":"Asked for a proposal."}', 201],
  ['archive', client => client.leads.archive('lead_ABC', { reason: 'not_interested' }, { ifMatch: '"lead_ABC:7"' }), 'POST', '/v1/leads/lead_ABC/archive', false, '{"reason":"not_interested"}'],
  ['notes', client => client.leads.notes('lead_ABC', { limit: 2 }), 'GET', '/v1/leads/lead_ABC/notes?limit=2', false],
  ['update note', client => client.leads.updateNote('lead_ABC', 'note_DEF', { body: 'Updated.' }, { ifMatch: '"note_DEF:3"' }), 'PATCH', '/v1/leads/lead_ABC/notes/note_DEF', false, '{"body":"Updated."}'],
  ['delete note', client => client.leads.deleteNote('lead_ABC', 'note_DEF', { ifMatch: '"note_DEF:3"' }), 'DELETE', '/v1/leads/lead_ABC/notes/note_DEF', false, '', 204],
  ['calls', client => client.calls.list(), 'GET', '/v1/calls', true],
  ['call', client => client.calls.get('call_ABC'), 'GET', '/v1/calls/call_ABC', false],
  ['conversations', client => client.conversations.list(), 'GET', '/v1/conversations', true],
  ['conversation', client => client.conversations.get('conv_ABC'), 'GET', '/v1/conversations/conv_ABC', false],
  ['bookings', client => client.bookings.list(), 'GET', '/v1/bookings', true],
  ['booking', client => client.bookings.get('bkg_ABC'), 'GET', '/v1/bookings/bkg_ABC', false],
  ['notifications', client => client.notifications.list({ limit: 2, status: 'new' }), 'GET', '/v1/notifications?limit=2&status=new', true],
  ['lead notifications', client => client.notifications.list({ lead: 'lead_ABC' }), 'GET', '/v1/notifications?lead=lead_ABC', true],
  ['notification', client => client.notifications.get('ntf_ABC'), 'GET', '/v1/notifications/ntf_ABC', false],
  ['create task', client => client.tasks.create({ title: 'Call Ada', lead_id: 'lead_ABC' }), 'POST', '/v1/tasks', true, '{"title":"Call Ada","lead_id":"lead_ABC"}', 202],
  ['complete task', client => client.tasks.complete('task_ABC'), 'POST', '/v1/tasks/task_ABC/complete', true, '{}', 202],
  ['create decision request', client => client.decisionRequests.create({ title: 'Approve the quote', preset: 'approval' }), 'POST', '/v1/decision-requests', true, '{"title":"Approve the quote","preset":"approval"}', 202],
  ['decision request', client => client.decisionRequests.get('drq_ABC'), 'GET', '/v1/decision-requests/drq_ABC', true],
  ['cancel decision request', client => client.decisionRequests.cancel('drq_ABC'), 'POST', '/v1/decision-requests/drq_ABC/cancel', true, '{}', 202],
  ['operation', client => client.operations.get('op_ABC'), 'GET', '/v1/operations/op_ABC', true],
  ['cancel operation', client => client.operations.cancel('op_ABC'), 'POST', '/v1/operations/op_ABC/cancel', true, '{}'],
  ['changes', client => client.sync.changes({ limit: 1 }), 'GET', '/v1/sync/changes?limit=1', true],
  ['health', client => client.health(), 'GET', '/v1/health', false],
];
for (const [label, call, method, url, team, body = '', status = 200] of routes) {
  test(`wire route: ${label}`, async context => {
    const requests = [];
    const response = label === 'knowledge' ? { object: 'knowledge_search', status: 'ready', passages: [] }
      : ['create task', 'complete task', 'operation', 'cancel operation', 'create decision request', 'cancel decision request'].includes(label)
      ? { object: 'operation', id: 'op_ABC', status: 'queued', endpoint: label === 'complete task' ? 'tasks.complete'
        : label === 'create decision request' ? 'decision_requests.create' : label === 'cancel decision request' ? 'decision_requests.cancel' : 'tasks.create',
        created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-02T10:00:00Z', result: null, error: null } : { result: 'accepted' };
    const baseUrl = await serve(context, request => { requests.push(request); return { status, body: response }; });
    const client = new TotemClient({ apiKey: KEY, team: 'team_SDK', baseUrl, maxRetries: 0 });
    assert.deepEqual(await call(client), status === 204 ? undefined : response);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, method);
    assert.equal(requests[0].url, url);
    assert.equal(requests[0].body, body);
    // The edge refuses a POST body without exactly one application/json Content-Type.
    assert.equal(requests[0].headers['content-type'], body ? 'application/json' : undefined);
    assert.equal(requests[0].headers.authorization, label === 'health' ? undefined : `Bearer ${KEY}`);
    assert.equal(requests[0].headers['totem-team'], team ? 'team_SDK' : undefined);
  });
}
test('knowledge search is a team-bound retryable read without an idempotency key', async context => {
  const requests = [];
  const result = { object: 'knowledge_search', status: 'ready', passages: [
    { text: 'The annual plan includes support.', title: 'Plans', section: 'Annual', page: 2, score: 0.875 },
  ] };
  const baseUrl = await serve(context, request => {
    requests.push(request);
    if (request.headers['totem-team'] !== 'team_SELECTED') return { status: 404, body: problem(404, 'team_not_accessible') };
    return requests.length === 1 ? { status: 503, headers: { 'Retry-After': '0' }, body: problem(503, 'service_unavailable') } : { body: result };
  });
  const client = new TotemClient({ apiKey: KEY, baseUrl, team: 'team_DEFAULT', maxRetries: 1 });
  assert.deepEqual(await client.knowledge.search({ query: 'What is included?' }, { team: 'team_SELECTED' }), result);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/v1/knowledge/search');
    assert.equal(request.body, '{"query":"What is included?"}');
    assert.equal(request.headers['idempotency-key'], undefined);
    assert.equal(request.headers.authorization, `Bearer ${KEY}`);
  }
  const wrongTeam = (url, init) => { const headers = new Headers(init.headers); headers.set('Totem-Team', 'team_FOREIGN'); return fetch(url, { ...init, headers }); };
  const successOracle = async fetch => assert.deepEqual(await new TotemClient({ apiKey: KEY, baseUrl, fetch }).knowledge.search({ query: 'What is included?' }, { team: 'team_SELECTED' }), result);
  await successOracle();
  await assert.rejects(successOracle(wrongTeam), error => error instanceof TotemApiError && error.code === 'team_not_accessible');
});
test('accepted task operation preserves 202, its opaque result and support headers without polling', async context => {
  const requests = [];
  const operation = { object: 'operation', id: 'op_ABC', status: 'queued', endpoint: 'tasks.create', created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-02T10:00:00Z', result: null, error: null };
  const baseUrl = await serve(context, request => { requests.push(request); return { status: 202, body: operation }; });
  const client = new TotemClient({ apiKey: KEY, team: 'team_DEFAULT', baseUrl });
  const response = await client.requestWithResponse('tasks.create', { body: { title: 'Call Ada' }, team: 'team_SELECTED', idempotencyKey: 'task-call-ada' });
  assert.deepEqual(response.data, operation);
  assert.equal(response.status, 202);
  assert.equal(response.requestId, 'req_fixture_01');
  assert.equal(response.headers.get('Totem-Request-Id'), 'req_fixture_01');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].headers['totem-team'], 'team_SELECTED');
  assert.equal(requests[0].headers['idempotency-key'], 'task-call-ada');
});
test('notification creation preserves its accepted operation, team and stable retry key', async context => {
  const requests = [];
  const operation = { object: 'operation', id: 'op_Notice', status: 'queued', endpoint: 'notifications.create',
    created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-02T10:00:00Z', result: null, error: null };
  const baseUrl = await serve(context, request => {
    requests.push(request);
    if (request.headers['totem-team'] !== 'team_SELECTED') return { status: 404, body: problem(404, 'team_not_accessible') };
    return requests.length === 1 ? { status: 503, headers: { 'Retry-After': '0' }, body: problem(503, 'service_unavailable') } : { status: 202, body: operation };
  });
  const client = new TotemClient({ apiKey: KEY, team: 'team_DEFAULT', baseUrl, maxRetries: 1 });
  const body = { note: 'Please review this request', department_id: 'sales', notify: false };
  assert.deepEqual(await client.notifications.create(body, { team: 'team_SELECTED', idempotencyKey: 'notice-one' }), operation);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/v1/notifications');
    assert.equal(request.headers['idempotency-key'], 'notice-one');
    assert.equal(request.body, '{"note":"Please review this request","department_id":"sales","notify":false}');
  }
  const wrongTeam = (url, init) => { const headers = new Headers(init.headers); headers.set('Totem-Team', 'team_FOREIGN'); return fetch(url, { ...init, headers }); };
  await assert.rejects(new TotemClient({ apiKey: KEY, baseUrl, fetch: wrongTeam }).notifications.create(body, { team: 'team_SELECTED' }),
    error => error instanceof TotemApiError && error.code === 'team_not_accessible');
});
test('custom values retain a separate snapshot validator and write-only receipt over HTTP', async context => {
  const etag = '"lcv_' + 'a'.repeat(64) + '"';
  const requests = [];
  const receipt = { object: 'lead_custom_values_receipt', lead: 'lead_ABC', changed: true, set_count: 1, removed_count: 0 };
  const baseUrl = await serve(context, request => {
    requests.push(request);
    return { headers: { ETag: etag }, body: request.method === 'GET'
      ? { object: 'lead_custom_values', lead: 'lead_ABC', values: [{ name: 'service', label: 'Service', value: 'Repair' }] } : receipt };
  });
  const client = new TotemClient({ apiKey: KEY, baseUrl, team: 'team_DEFAULT' });
  const read = await client.requestWithResponse('leads.customValues', { path: { id: 'lead_ABC' } });
  assert.equal(read.headers.get('ETag'), etag);
  assert.deepEqual(await client.leads.customValues('lead_ABC'), read.data);
  assert.deepEqual(await client.leads.updateCustomValues('lead_ABC', { set: [{ name: 'service', label: 'Service', value: 'Repair' }] },
    { ifMatch: etag, idempotencyKey: 'custom-values-one' }), receipt);
  assert.equal(requests[2].url, '/v1/leads/lead_ABC/custom-values');
  assert.equal(requests[2].method, 'PATCH');
  assert.equal(requests[2].headers['if-match'], etag);
  assert.equal(requests[2].headers['idempotency-key'], 'custom-values-one');
  assert.equal(requests[2].headers['totem-team'], undefined);
  assert.equal(requests[2].body, '{"set":[{"name":"service","label":"Service","value":"Repair"}]}');
  for (const ifMatch of ['"lead_ABC:7"', 'W/' + etag, '*']) {
    await assert.rejects(client.leads.updateCustomValues('lead_ABC', { remove: ['service'] }, { ifMatch }), TypeError);
  }
  assert.equal(requests.length, 3);
});
for (const prefix of ['taw2', 'tsa2']) {
  test(`${prefix} context stays on its task request and retries, with a dropped-proof negative control`, async context => {
    const writeContext = `${prefix}.ZmljdGl0aW91cw.${'s'.repeat(43)}`;
    const requests = [];
    const operation = { object: 'operation', id: 'op_ABC', status: 'queued', endpoint: 'tasks.create', created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-02T10:00:00Z', result: null, error: null };
    const baseUrl = await serve(context, request => {
      requests.push(request);
      if (request.url !== '/v1/tasks') return { body: request.url.startsWith('/v1/operations/') ? operation : { identity: 'service' } };
      if (request.headers['x-totem-write-context'] !== writeContext || request.headers.authorization !== `Bearer ${KEY}`) return { status: 401, body: problem(401, 'invalid_credentials') };
      return requests.length === 1 ? { status: 503, headers: { 'Retry-After': '0' }, body: problem(503, 'service_unavailable') } : { status: 202, body: operation };
    });
    const verify = async client => {
      assert.deepEqual(await client.tasks.create({ title: 'Call Ada' }, { writeContext, idempotencyKey: 'context-call-ada' }), operation);
      assert.equal(requests.length, 2);
      assert.deepEqual(requests.map(request => request.headers['idempotency-key']), ['context-call-ada', 'context-call-ada']);
      assert.deepEqual(requests.map(request => request.body), ['{"title":"Call Ada"}', '{"title":"Call Ada"}']);
    };
    const client = new TotemClient({ apiKey: KEY, team: 'team_SELECTED', baseUrl, maxRetries: 1 });
    await verify(client);
    await client.me.get();
    await client.operations.get('op_ABC');
    assert.deepEqual(requests.slice(2).map(request => request.headers['x-totem-write-context']), [undefined, undefined]);
    assert.deepEqual(requests.slice(2).map(request => request.headers.authorization), [`Bearer ${KEY}`, `Bearer ${KEY}`]);
    requests.length = 0;
    const droppedProof = (url, init) => { const headers = new Headers(init.headers); headers.delete('X-Totem-Write-Context'); return fetch(url, { ...init, headers }); };
    await assert.rejects(verify(new TotemClient({ apiKey: KEY, team: 'team_SELECTED', baseUrl, maxRetries: 1, fetch: droppedProof })), error => error instanceof TotemApiError && error.code === 'invalid_credentials');
    assert.equal(requests.length, 1);
  });
}
for (const [label, writeContext] of [
  ['empty', ''], ['blank', ' '], ['wrong version', `taw1.e30.${'s'.repeat(43)}`],
  ['missing payload', `tsa2..${'s'.repeat(43)}`], ['short signature', `taw2.e30.${'s'.repeat(42)}`],
  ['extra component', `taw2.e30.${'s'.repeat(43)}.extra`], ['line break', `taw2.e30.${'s'.repeat(43)}\n`],
  ['oversized', `tsa2.${'a'.repeat(23_952)}.${'s'.repeat(43)}`], ['null', null], ['non-string', 123],
]) {
  test(`malformed ${label} write context is refused before fetch without exposing it`, async () => {
    let requests = 0;
    const client = new TotemClient({ apiKey: KEY, fetch: () => { requests++; return Response.json({}); } });
    await assert.rejects(client.tasks.create({ title: 'Call Ada' }, { writeContext }), error => error instanceof TypeError && error.message === 'writeContext must be a bounded opaque taw2/tsa2 server context');
    assert.equal(requests, 0);
  });
}
test('a 24,000-character write context is forwarded unchanged only when explicitly supplied', async context => {
  const writeContext = `taw2.${'a'.repeat(23_951)}.${'s'.repeat(43)}`;
  const requests = [];
  const baseUrl = await serve(context, request => { requests.push(request); return { status: 202, body: {
    object: 'operation', id: 'op_ABC', status: 'queued', endpoint: 'tasks.create', created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-02T10:00:00Z', result: null, error: null,
  } }; });
  const client = new TotemClient({ apiKey: KEY, baseUrl, writeContext });
  await client.tasks.create({ title: 'Call Ada' }, { writeContext });
  await client.tasks.create({ title: 'Call Ada' });
  assert.equal(writeContext.length, 24_000);
  assert.equal(requests[0].headers['x-totem-write-context'], writeContext);
  assert.equal(requests[1].headers['x-totem-write-context'], undefined);
});
for (const [label, options] of [
  ['missing validator', {}],
  ['weak validator', { ifMatch: 'W/"lead_ABC:7"' }],
  ['wildcard', { ifMatch: '*' }],
  ['multiple validators', { ifMatch: '"lead_ABC:7", "lead_ABC:8"' }],
  ['wrong resource kind', { ifMatch: '"note_DEF:3"' }],
  ['unsafe idempotency whitespace', { ifMatch: '"lead_ABC:7"', idempotencyKey: 'has space' }],
  ['oversized idempotency key', { ifMatch: '"lead_ABC:7"', idempotencyKey: 'x'.repeat(256) }],
]) {
  test(`conditional write refuses ${label} before I/O`, async () => {
    let requests = 0;
    const client = new TotemClient({ apiKey: KEY, fetch: async () => { requests++; return Response.json({}); } });
    await assert.rejects(client.leads.update('lead_ABC', { name: 'Ada' }, options), TypeError);
    assert.equal(requests, 0);
  });
}
test('read operations refuse undeclared write headers before I/O', async () => {
  let requests = 0;
  const client = new TotemClient({ apiKey: KEY, fetch: async () => { requests++; return Response.json({}); } });
  await assert.rejects(client.leads.get('lead_ABC', { ifMatch: '"lead_ABC:7"' }), /does not accept If-Match/);
  await assert.rejects(client.leads.list({}, { idempotencyKey: 'request-1' }), /does not accept Idempotency-Key/);
  assert.equal(requests, 0);
});
test('User-Agent names the package version, which SDK_VERSION exports', async context => {
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const requests = [];
  const baseUrl = await serve(context, request => { requests.push(request); return { body: {} }; });
  await new TotemClient({ apiKey: KEY, baseUrl }).me.get();
  assert.equal(requests[0].headers['user-agent'], `@totemstudioai/sdk/${version}`);
  assert.equal(SDK_VERSION, version);
});
test('resource ids and cursors remain encoded URL data', async context => {
  const requests = [];
  const baseUrl = await serve(context, request => { requests.push(request); return {}; });
  const client = new TotemClient({ apiKey: KEY, baseUrl });
  await client.leads.get('lead_a/b?x=#é');
  await client.leads.list({ cursor: 'https://outside.invalid/a?token=x&z=+/#' });
  assert.equal(requests[0].url, '/v1/leads/lead_a%2Fb%3Fx%3D%23%C3%A9');
  assert.equal(requests[1].url, '/v1/leads?cursor=https%3A%2F%2Foutside.invalid%2Fa%3Ftoken%3Dx%26z%3D%2B%2F%23');
});
for (const id of ['', '.', '..']) {
  test(`refuses resource id ${JSON.stringify(id)} before sending`, async () => {
    let count = 0;
    const client = new TotemClient({ apiKey: KEY, fetch: async () => { count++; return Response.json({}); } });
    // '.' would normalise /v1/leads/. to the list route.
    await assert.rejects(client.leads.get(id), /resource id/);
    assert.equal(count, 0);
  });
}
for (const [label, query, url] of [
  ['undefined', { cursor: undefined, limit: 2 }, '/v1/leads?limit=2'],
  ['null, as next_cursor is on a last page', { cursor: null }, '/v1/leads'],
]) {
  test(`a ${label} query value is omitted`, async context => {
    const requests = [];
    const baseUrl = await serve(context, request => { requests.push(request); return {}; });
    await new TotemClient({ apiKey: KEY, baseUrl }).leads.list(query);
    assert.equal(requests[0].url, url);
  });
}
test('server auth boundary detects a dropped Authorization header (negative control)', async context => {
  const baseUrl = await serve(context, request => request.headers.authorization === `Bearer ${KEY}` ? { body: { name: 'authorized' } } : { status: 401, body: problem(401, 'invalid_credentials') });
  const verify = async client => assert.deepEqual(await client.me.get(), { name: 'authorized' });
  await verify(new TotemClient({ apiKey: KEY, baseUrl }));
  const droppedAuth = async (url, init) => { const headers = new Headers(init.headers); headers.delete('Authorization'); return fetch(url, { ...init, headers }); };
  await assert.rejects(verify(new TotemClient({ apiKey: KEY, baseUrl, fetch: droppedAuth })), error => error instanceof TotemApiError && error.status === 401);
});
test('tenant selection reaches server and its isolation oracle rejects an injected wrong tenant', async context => {
  const baseUrl = await serve(context, request => request.headers['totem-team'] === 'team_A' ? { body: { object: 'list', data: [{ id: 'lead_A' }], has_more: false, next_cursor: null } } : { status: 404, body: problem(404, 'team_not_accessible') });
  const verify = async client => assert.deepEqual((await client.leads.list()).data, [{ id: 'lead_A' }]);
  await verify(new TotemClient({ apiKey: KEY, team: 'team_A', baseUrl }));
  const wrongTenant = async (url, init) => { const headers = new Headers(init.headers); headers.set('Totem-Team', 'team_B'); return fetch(url, { ...init, headers }); };
  await assert.rejects(verify(new TotemClient({ apiKey: KEY, team: 'team_A', baseUrl, fetch: wrongTenant })), error => error instanceof TotemApiError && error.status === 404);
});
test('a per-request team overrides the client default, and the oracle rejects the default (negative control)', async context => {
  const requests = [];
  const baseUrl = await serve(context, request => {
    requests.push(request);
    return request.headers['totem-team'] === 'team_B' ? { body: { object: 'list', data: [{ id: 'lead_B' }], has_more: false, next_cursor: null } } : { status: 404, body: problem(404, 'team_not_accessible') };
  });
  const client = new TotemClient({ apiKey: KEY, team: 'team_A', baseUrl });
  assert.deepEqual((await client.leads.list({}, { team: 'team_B' })).data, [{ id: 'lead_B' }]);
  await assert.rejects(client.leads.list(), error => error instanceof TotemApiError && error.code === 'team_not_accessible');
  // Detail routes take the team from the id: a team passed by a generic wrapper is not sent.
  await assert.rejects(client.leads.get('lead_X', { team: 'team_B' }), TotemApiError);
  assert.equal(requests.at(-1).url, '/v1/leads/lead_X');
  assert.equal(requests.at(-1).headers['totem-team'], undefined);
});
test('credentials remain private during ordinary serialization', () => {
  const client = new TotemClient({ apiKey: KEY });
  assert.equal(JSON.stringify(client).includes(KEY), false);
});
for (const baseUrl of ['http://api.totemstudio.ai/v1', 'https://user:pass@api.totemstudio.ai/v1', 'https://api.totemstudio.ai/v1?key=x', 'https://api.totemstudio.ai/v1#x', 'https://api.totemstudio.ai', 'https://api.totemstudio.ai/v2']) {
  test(`refuses unsafe or misrouted base URL: ${baseUrl}`, () => assert.throws(() => new TotemClient({ apiKey: KEY, baseUrl }), /baseUrl/));
}
for (const baseUrl of ['https://api.totemstudio.ai/v1/', 'https://staging.example.invalid', 'http://127.0.0.1:8787/api']) {
  test(`accepts base URL ${baseUrl}`, () => assert.ok(new TotemClient({ apiKey: KEY, baseUrl })));
}
for (const [label, options] of [
  ['timeoutMs 0', { timeoutMs: 0 }],
  ['timeoutMs Infinity', { timeoutMs: Infinity }],
  ['timeoutMs 1.5', { timeoutMs: 1.5 }],
  ['maxRetries 6', { maxRetries: 6 }],
  ['maxRetries -1', { maxRetries: -1 }],
  ['maxRetryDelayMs -1', { maxRetryDelayMs: -1 }],
  ['apiKey with a line break', { apiKey: `${KEY}\nInjected: 1` }],
  ['empty apiKey', { apiKey: ' ' }],
  ['fetch that is not a function', { fetch: 'x' }],
  ['empty team', { team: '' }],
  ['whitespace team, as from an empty env var', { team: '  ' }],
]) {
  test(`client configuration refuses ${label}`, () => {
    assert.throws(() => new TotemClient({ apiKey: KEY, fetch: async () => Response.json({}), ...options }), TypeError);
  });
}
const NonNativeSignal = { aborted: false, reason: undefined, addEventListener() {}, removeEventListener() {}, throwIfAborted() {} };
for (const [label, options] of [
  ['timeoutMs 0', { timeoutMs: 0 }],
  ['timeoutMs Infinity', { timeoutMs: Infinity }],
  ['empty team', { team: '' }],
  ['a signal that is not an AbortSignal', { signal: NonNativeSignal }],
]) {
  test(`request options refuse ${label} before sending`, async () => {
    let count = 0;
    const client = new TotemClient({ apiKey: KEY, fetch: async () => { count++; return Response.json({ object: 'list', data: [], has_more: false, next_cursor: null }); } });
    await assert.rejects(client.leads.list({}, options), TypeError);
    assert.equal(count, 0);
  });
}
test('a refused signal leaves no deadline timer holding the process open', async () => {
  const timers = () => process.getActiveResourcesInfo().filter(resource => resource === 'Timeout').length;
  const before = timers();
  const client = new TotemClient({ apiKey: KEY, timeoutMs: 60_000, fetch: async () => Response.json({}) });
  await assert.rejects(client.me.get({ signal: NonNativeSignal }), /AbortSignal/);
  assert.equal(timers(), before);
});
for (const [label, globals, refused] of [
  ['a window', { window: {} }, true],
  ['a document', { document: {} }, true],
  ['a classic worker (importScripts)', { importScripts: () => {} }, true],
  ['a dedicated worker', { DedicatedWorkerGlobalScope: class {} }, true],
  ['a shared worker', { SharedWorkerGlobalScope: class {} }, true],
  ['a browser service worker', { ServiceWorkerGlobalScope: class {}, registration: {}, clients: {} }, true],
  ['an edge runtime with WorkerGlobalScope', { WorkerGlobalScope: class {} }, false],
  ['an edge runtime with ServiceWorkerGlobalScope only', { ServiceWorkerGlobalScope: class {} }, false],
]) {
  test(`${refused ? 'refuses' : 'allows'} ${label}`, context => {
    for (const [name, value] of Object.entries(globals)) globalThis[name] = value;
    context.after(() => { for (const name of Object.keys(globals)) delete globalThis[name]; });
    if (refused) assert.throws(() => new TotemClient({ apiKey: KEY }), /only be used on a server/);
    else assert.ok(new TotemClient({ apiKey: KEY }));
  });
}
test('the default fetch is called unbound, as workerd requires', async context => {
  const native = globalThis.fetch;
  context.mock.method(globalThis, 'fetch', function (input, init) {
    // workerd's fetch throws when `this` is any other object.
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
    return native(input, init);
  });
  const baseUrl = await serve(context, () => ({ body: { name: 'reached' } }));
  assert.deepEqual(await new TotemClient({ apiKey: KEY, baseUrl, maxRetries: 0 }).me.get(), { name: 'reached' });
});
test('a custom fetch may return its Response synchronously', async () => {
  const client = new TotemClient({ apiKey: KEY, maxRetries: 0, fetch: () => Response.json({ name: 'synchronous' }) });
  assert.deepEqual(await client.me.get(), { name: 'synchronous' });
});
test('JavaScript callers cannot attach a body to a read route', async () => {
  let count = 0;
  const client = new TotemClient({ apiKey: KEY, fetch: async () => { count++; return Response.json({}); } });
  await assert.rejects(client.request('me.get', { body: { unexpected: true } }), /does not accept a request body/);
  assert.equal(count, 0);
});

/** Lead birthday strings pass through HTTP list/detail/search/feed unchanged; no Date conversion. */
const birthdayDocument = JSON.parse(await readFile(new URL('../openapi.json', import.meta.url), 'utf8'));
const operationExample = (path, method = 'get') => structuredClone(birthdayDocument.paths[path][method].responses['200'].content['application/json'].example);
for (const [label, getBirthday] of [
  ['list', async client => (await client.leads.list()).data[0].date_of_birth],
  ['detail', async client => (await client.leads.get('lead_BIRTHDAY')).date_of_birth],
  ['search', async client => (await client.leads.search({ email: 'birthday@example.invalid' })).data[0].date_of_birth],
  ['changes feed', async client => (await client.sync.changes()).data[0].object.date_of_birth],
]) {
  for (const dateOfBirth of ['2000-02-29', null]) {
    test(`lead ${label} preserves ${dateOfBirth === null ? 'null' : 'the calendar birthday'} over HTTP`, async context => {
      const lead = { ...operationExample('/leads').data[0], id: 'lead_BIRTHDAY', date_of_birth: dateOfBirth };
      const feed = operationExample('/sync/changes');
      const item = feed.data.find(item => item.kind === 'lead' && item.object);
      assert.ok(item, 'Published feed example includes a lead upsert');
      const baseUrl = await serve(context, request => ({ body: request.url === '/v1/leads/lead_BIRTHDAY'
        ? { ...operationExample('/leads/{id}'), ...lead }
        : request.url === '/v1/sync/changes' ? { ...feed, data: [{ ...item, id: lead.id, object: lead }] }
          : { object: 'list', data: [lead], has_more: false, next_cursor: null } }));
      const client = new TotemClient({ apiKey: KEY, baseUrl, team: 'team_SDK', maxRetries: 0 });
      assert.equal(await getBirthday(client), dateOfBirth);
    });
  }
}
