/**
 * Contract: generate(document, { version, sha256 }) translates each supported
 * OpenAPI construct faithfully (docs, open response enums, closed request
 * enums and discriminators, nullable cursors, security, tenant binding, error
 * catalogue) and throws a GeneratorError for every construct it cannot
 * translate, instead of emitting a weaker type. Fixtures are minimal
 * documents, one per construct.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneratorError, generate } from '../scripts/generate.mjs';

const options = { version: '1.2.3-beta.4', sha256: 'a'.repeat(64) };
const ok200 = schema => ({ '200': { description: 'OK', content: { 'application/json': { schema } } } });
function fixture() {
  return {
    openapi: '3.1.0',
    info: { title: 'Fixture', version: 'test' },
    servers: [{ url: 'https://api.example.invalid/v1' }],
    security: [{ secretKey: [] }],
    'x-totem-errors': {
      invalid_request: { status: 400, action: 'fix_request', doc_url: 'https://docs.example.invalid/errors#invalid_request', description: 'Something in the request is wrong.' },
      resync_required: { status: 409, action: 'resync', doc_url: 'https://docs.example.invalid/errors#resync_required' },
    },
    components: {
      parameters: { Team: { name: 'Totem-Team', in: 'header', schema: { type: 'string' } } },
      schemas: {
        Thing: { type: 'object', description: 'A thing.', properties: { id: { type: 'string', description: 'The id.' }, state: { type: 'string', enum: ['a', 'b'] }, note: { type: ['string', 'null'] } }, required: ['id', 'state'] },
      },
    },
    paths: {
      '/things': {
        get: {
          operationId: 'things.list', summary: 'List things', description: 'Lists every thing.', 'x-totem-tenant-binding': 'team_header', 'x-totem-effect': 'read',
          parameters: [{ name: 'limit', in: 'query', description: 'Items per page', schema: { type: 'integer' } }, { name: 'state', in: 'query', schema: { type: 'string', enum: ['a', 'b'] } }, { $ref: '#/components/parameters/Team' }],
          responses: ok200({ $ref: '#/components/schemas/Thing' }),
        },
      },
      '/things/{id}': { get: { operationId: 'things.get', 'x-totem-tenant-binding': 'resource_id', 'x-totem-effect': 'read', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: ok200({ $ref: '#/components/schemas/Thing' }) } },
      '/health': { get: { operationId: 'health', 'x-totem-tenant-binding': 'none', 'x-totem-effect': 'read', security: [], responses: ok200({ type: 'object', properties: { status: { const: 'ok' } } }) } },
    },
  };
}
const thing = document => document.components.schemas.Thing;
const list = document => document.paths['/things'].get;

test('exclusive numeric bounds keep their numeric TypeScript representation', () => {
  const document = fixture();
  thing(document).properties.page = { type: 'integer', exclusiveMinimum: 0 };
  thing(document).properties.score = { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1 };
  const { 'schema.ts': schema } = generate(document, options);
  assert.ok(schema.includes('"page"?: number'));
  assert.ok(schema.includes('"score"?: number'));
});

test('bounded string map keys preserve their value type while unsupported finite key schemas fail closed', () => {
  const document = fixture();
  thing(document).properties.variables = { type: 'object', propertyNames: { type: 'string', minLength: 1, maxLength: 100 }, additionalProperties: { type: 'string' } };
  const { 'schema.ts': schema } = generate(document, options);
  assert.ok(schema.includes('[key: string]: string'));
  for (const propertyNames of [{ type: 'string', enum: ['only'] }, { type: 'number' }, { anyOf: [{ type: 'string' }] }, false]) {
    thing(document).properties.variables.propertyNames = propertyNames;
    assert.throws(() => generate(document, options), /Unsupported propertyNames/);
  }
});

for (const [label, mutate, message] of [
  ['a type array with properties', document => { thing(document).type = ['object', 'null']; }, /type array cannot be combined with properties/],
  ['required naming an absent property', document => { thing(document).required.push('missing'); }, /required names missing/],
  ['an unsupported keyword', document => { thing(document).properties.id.multipleOf = 2; }, /Unsupported JSON Schema keyword multipleOf/],
  ['boolean exclusive minimum', document => { thing(document).properties.page = { type: 'integer', exclusiveMinimum: true }; }, /exclusiveMinimum must be a finite number/],
  ['nonfinite exclusive maximum', document => { thing(document).properties.score = { type: 'number', exclusiveMaximum: Infinity }; }, /exclusiveMaximum must be a finite number/],
  ['an unresolved reference', document => { list(document).responses = ok200({ $ref: '#/components/schemas/Missing' }); }, /Unresolved ref/],
  ['path-item parameters', document => { document.paths['/things'].parameters = [{ name: 'q', in: 'query', schema: { type: 'string' } }]; }, /Path-level parameters/],
  ['a path-item $ref', document => { document.paths['/things'].$ref = '#/paths/~1other'; }, /Path item \$ref/],
  ['an operation without operationId', document => { delete list(document).operationId; }, /has no operationId/],
  ['a cookie parameter', document => { list(document).parameters.push({ name: 'session', in: 'cookie', schema: { type: 'string' } }); }, /cookie parameters/],
  ['a header other than Totem-Team', document => { list(document).parameters.push({ name: 'X-Trace', in: 'header', schema: { type: 'string' } }); }, /only Totem-Team/],
  ['Totem-Team on an operation not bound to it', document => { list(document)['x-totem-tenant-binding'] = 'resource_id'; }, /Totem-Team is only supported/],
  ['a missing effect', document => { delete list(document)['x-totem-effect']; }, /x-totem-effect must be read or write/],
  ['an unsupported effect', document => { list(document)['x-totem-effect'] = 'outbound'; }, /x-totem-effect must be read or write/],
  ['write headers on a read operation', document => { list(document).parameters.push({ name: 'Idempotency-Key', in: 'header', schema: { type: 'string' } }); }, /write headers require/],
  ['duplicate header names with different casing', document => { list(document).parameters.push({ name: 'totem-team', in: 'header', schema: { type: 'string' } }); }, /is declared twice/],
  ['an unknown tenant binding', document => { document.paths['/things/{id}'].get['x-totem-tenant-binding'] = 'team_query'; }, /x-totem-tenant-binding "team_query" is not one of/],
  ['a missing tenant binding', document => { delete document.paths['/things/{id}'].get['x-totem-tenant-binding']; }, /x-totem-tenant-binding undefined is not one of/],
  ['a team_header operation without the Totem-Team header', document => { list(document).parameters.pop(); }, /must declare the Totem-Team header/],
  ['an array query parameter', document => { list(document).parameters.push({ name: 'ids', in: 'query', schema: { type: 'array', items: { type: 'string' } } }); }, /only scalar query values/],
  ['an optional path parameter', document => { document.paths['/things/{id}'].get.parameters[0].required = false; }, /must be required/],
  ['a path template with no parameter', document => { document.paths['/things/{id}'].get.parameters = []; }, /names \{id\} with no path parameter/],
  ['a missing success response', document => { list(document).responses = { default: { description: 'Error' } }; }, /needs a declared success response/],
  ['a non-JSON 200 response', document => { list(document).responses = { '200': { description: 'CSV', content: { 'text/csv': { schema: { type: 'string' } } } } }; }, /one application\/json schema/],
  ['an unsupported success status', document => { list(document).responses['206'] = { description: 'Partial' }; }, /success status 206/],
  ['a body on a no-content response', document => { list(document).responses['204'] = { description: 'No Content', content: { 'application/json': { schema: { type: 'string' } } } }; }, /204 response must not declare a body/],
  ['an optional request body', document => { list(document).requestBody = { content: { 'application/json': { schema: { type: 'object', properties: { q: { type: 'string' } } } } } }; }, /optional requestBody/],
  ['a request body behind a $ref', document => { list(document).requestBody = { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Thing' } } } }; }, /Request schemas must be inline/],
  ['a component named like an SDK export', document => { document.components.schemas.TotemClient = { type: 'string' }; }, /collides with an SDK export/],
  ['a numeric response enum, which cannot be opened', document => { thing(document).properties.state = { type: 'integer', enum: [1, 2] }; }, /only strings/],
  ['no error catalogue', document => { delete document['x-totem-errors']; }, /x-totem-errors/],
  ['pending components', document => { document.info['x-totem-pending-components'] = ['Thing']; }, /incomplete API/],
]) {
  test(`refuses ${label}`, () => {
    const document = fixture();
    mutate(document);
    assert.throws(() => generate(document, options), error => error instanceof GeneratorError && message.test(error.message));
  });
}

test('emits parameter, component and operation descriptions as JSDoc', () => {
  const { 'schema.ts': schema } = generate(fixture(), options);
  assert.ok(schema.includes('/** Items per page */\n"limit"?: number | null | undefined'));
  assert.ok(schema.includes('/** A thing. */\n"Thing": {'));
  assert.ok(schema.includes('/** The id. */\n"id": string'));
  assert.ok(schema.includes('/**\n * List things\n *\n * Lists every thing.\n */\n"things.list": {'));
  assert.ok(schema.includes('/** A thing. */\nexport type Thing = Schemas["Thing"]'));
});
test('response enums are open, request enums closed, nullable type arrays kept', () => {
  const { 'schema.ts': schema } = generate(fixture(), options);
  assert.ok(schema.includes('"state": (("a" | "b") | (string & {}))'));
  assert.ok(schema.includes('"state"?: ("a" | "b") | null | undefined'));
  assert.ok(schema.includes('"note"?: (string | null)'));
});
test('referenced union branches preserve closed discriminants without closing ordinary component enums', () => {
  const document = fixture();
  list(document).responses = ok200({ oneOf: [{ $ref: '#/components/schemas/Thing' }, { type: 'object', properties: { state: { const: 'c' } } }] });
  const { 'schema.ts': schema } = generate(document, options);
  assert.ok(schema.includes('"state": ("a" | "b")'));
  assert.ok(schema.includes('"state": ((')); // The standalone component remains open.
  assert.ok(schema.includes('"state"?: "c"'));
});
const definitions = output => JSON.parse(output.slice(output.indexOf('operationDefinitions = ') + 23, output.indexOf(' as const\n')));
const write = document => {
  const operation = { ...list(document), operationId: 'things.write', 'x-totem-effect': 'write', parameters: [{ $ref: '#/components/parameters/Team' }] };
  document.paths['/things'].post = operation;
  return operation;
};
test('declared write headers, effect and JSON/no-content success statuses reach the generated contract', () => {
  const document = fixture(), operation = write(document);
  operation.parameters.push(
    { name: 'idempotency-key', in: 'header', schema: { type: 'string', minLength: 1, maxLength: 255 } },
    { name: 'If-Match', in: 'header', required: true, schema: { type: 'string', pattern: '^"[0-9]+"$' } },
  );
  operation.responses = {
    '200': { description: 'Existing', content: { 'application/json': { schema: { type: 'string' } } } },
    '201': { description: 'Created', content: { 'application/json': { schema: { type: 'integer' } } } },
    '202': { description: 'Accepted', content: { 'application/json': { schema: { type: 'boolean' } } } },
    '204': { description: 'No content' },
  };
  const generated = generate(document, options), metadata = definitions(generated['operations.ts'])['things.write'];
  assert.equal(metadata.method, 'POST');
  assert.equal(metadata.effect, 'write');
  assert.deepEqual(metadata.headers, [
    { name: 'Idempotency-Key', required: false, schema: { type: 'string', minLength: 1, maxLength: 255 } },
    { name: 'If-Match', required: true, schema: { type: 'string', pattern: '^"[0-9]+"$' } },
  ]);
  assert.deepEqual(metadata.successResponses, [{ status: 200, body: true }, { status: 201, body: true }, { status: 202, body: true }, { status: 204, body: false }]);
  assert.ok(generated['schema.ts'].includes('"things.write": { response: string | number | boolean | void;'));
  const readPost = { ...operation, operationId: 'things.search', 'x-totem-effect': 'read', parameters: [{ $ref: '#/components/parameters/Team' }] };
  document.paths['/search'] = { post: readPost };
  assert.equal(definitions(generate(document, options)['operations.ts'])['things.search'].effect, 'read');
});
for (const [label, parameter, message] of [
  ['a non-string write header', { name: 'If-Match', in: 'header', schema: { type: 'integer' } }, /plain string schema/],
  ['a union write header', { name: 'If-Match', in: 'header', schema: { type: 'string', anyOf: [{ type: 'string' }] } }, /plain string schema/],
  ['a malformed pattern', { name: 'If-Match', in: 'header', schema: { type: 'string', pattern: '[' } }, /invalid pattern/],
  ['a negative header length', { name: 'Idempotency-Key', in: 'header', schema: { type: 'string', minLength: -1 } }, /invalid minLength/],
  ['an inverted header range', { name: 'Idempotency-Key', in: 'header', schema: { type: 'string', minLength: 256, maxLength: 255 } }, /invalid length range/],
]) {
  test(`refuses ${label}`, () => {
    const document = fixture(); write(document).parameters.push(parameter);
    assert.throws(() => generate(document, options), error => error instanceof GeneratorError && message.test(error.message));
  });
}
test('authentication follows operation security, else document security; only team_header sends Totem-Team', () => {
  const document = fixture();
  const generated = definitions(generate(document, options)['operations.ts']);
  assert.deepEqual([generated['things.list'].authenticated, generated['things.list'].team, generated['things.get'].team, generated.health.authenticated], [true, true, false, false]);
  document.security = [];
  assert.equal(definitions(generate(document, options)['operations.ts'])['things.get'].authenticated, false);
});
test('emits the version, contract hash and error catalogue', () => {
  const { 'schema.ts': schema, 'operations.ts': operations } = generate(fixture(), options);
  assert.ok(operations.includes(`export const SDK_VERSION = '1.2.3-beta.4'`));
  assert.ok(operations.includes(`export const CONTRACT_SHA256 = '${'a'.repeat(64)}'`));
  assert.ok(operations.includes('"resync_required": { status: 409, action: "resync", docUrl: "https://docs.example.invalid/errors#resync_required" }'));
  assert.ok(schema.includes('export type TotemErrorCode = "invalid_request" | "resync_required"'));
  assert.ok(schema.includes('export type ErrorAction = "fix_request" | "resync"'));
});
test('the real contract generates, with Problem.code open over the catalogue', async () => {
  const document = JSON.parse(await readFile(new URL('../openapi.json', import.meta.url), 'utf8'));
  const { 'schema.ts': schema, 'operations.ts': operations } = generate(document, options);
  assert.ok(schema.includes('"code": (TotemErrorCode | (string & {}))'));
  assert.ok(operations.includes('"capture_not_ready": { status: 409, action: "wait_capture", docUrl: "https://totemstudio.ai/developers/errors#capture_not_ready" }'));
});
test('generated types compile and behave: open responses, closed discriminators and requests', async context => {
  const document = fixture();
  const emptyWrite = write(document);
  emptyWrite.requestBody = { required: true, content: { 'application/json': { schema: { type: 'object', properties: {}, additionalProperties: false } } } };
  document.components.schemas.Event = { oneOf: [
    { type: 'object', properties: { type: { type: 'string', enum: ['created', 'deleted'] }, actor: { type: 'string', enum: ['human', 'ai'] } }, required: ['type', 'actor'] },
    { type: 'object', properties: { type: { const: 'moved' }, actor: { type: 'string', enum: ['human', 'ai'] }, to: { type: 'string' } }, required: ['type', 'actor', 'to'] },
  ] };
  document.components.schemas.OpaqueIds = { type: 'object', properties: { task: { type: 'string', pattern: '^task_[0-9A-Za-z]+$' }, operation: { type: 'string', pattern: '^op_[0-9A-Za-z]+$' }, decision: { type: 'string', pattern: '^drq_[0-9A-Za-z]+$' }, ordinary: { type: 'string', pattern: '^other_[0-9A-Za-z]+$' } }, required: ['task', 'operation', 'decision', 'ordinary'] };
  const directory = await mkdtemp(join(tmpdir(), 'totem-sdk-generator-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(generate(document, options))) await writeFile(join(directory, file), content);
  await writeFile(join(directory, 'probe.ts'), `import type { Event, OpaqueIds, OperationContracts, Thing } from './schema.js'
declare const event: Event
const future: Thing['state'] = 'grown_later'
const actor: Event['actor'] = 'robot'
if (event.type === 'moved') { const to: string = event.to; void to }
// @ts-expect-error discriminators stay closed
const unknownType: Event['type'] = 'grown_later'
// @ts-expect-error request enums stay closed
const filter: OperationContracts['things.list']['query']['state'] = 'grown_later'
const cursor: OperationContracts['things.list']['query'] = { limit: null, state: undefined }
const emptyBody: OperationContracts['things.write']['body'] = {}
// @ts-expect-error an empty closed JSON object refuses extra fields
const extraBody: OperationContracts['things.write']['body'] = { actor: 'self' }
// @ts-expect-error an empty closed JSON object is not a primitive
const primitiveBody: OperationContracts['things.write']['body'] = 1
const opaqueIds: OpaqueIds = { task: 'task_ABC123', operation: 'op_DEF456', decision: 'drq_GHI789', ordinary: 'any string' }
// @ts-expect-error decision request ids cannot be task ids
const wrongDecisionId: OpaqueIds['decision'] = 'task_GHI789'
// @ts-expect-error task ids cannot be operation ids
const wrongTaskId: OpaqueIds['task'] = 'op_ABC123'
// @ts-expect-error operation ids cannot be task ids
const wrongOperationId: OpaqueIds['operation'] = 'task_DEF456'
void future; void actor; void unknownType; void filter; void cursor; void emptyBody; void extraBody; void primitiveBody; void opaqueIds; void wrongTaskId; void wrongOperationId; void wrongDecisionId
`);
  await writeFile(join(directory, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, noEmit: true, module: 'NodeNext', moduleResolution: 'NodeNext', target: 'ES2023', skipLibCheck: true }, include: ['*.ts'] }));
  const tsc = new URL('../node_modules/typescript/bin/tsc', import.meta.url);
  try { execFileSync(process.execPath, [tsc.pathname.replaceAll('%20', ' '), '-p', directory], { stdio: 'pipe' }); }
  catch (error) { assert.fail(String(error.stdout)); }
});
