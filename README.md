# Totem Studio TypeScript SDK · v1

The official server-side SDK for the [Totem API](https://totemstudio.ai/developers).
It covers all 70 API operations: CRM, authorized messaging and calls, bookings and
payments, tasks, notifications, published assistant runs, Library, Catalog,
knowledge, events and the changes feed. Private content requires its own grant.

Requires **Node.js 22.12 or later** (the first release line where `require()`
of an ES module works without a flag). Built and checked with **TypeScript
7.0.2**. Zero runtime dependencies. ESM, with `require()` supported.

## Install

Version **1.1.0** targets the stable Totem API v1 contract. Pin the exact
SDK version on your server:

```sh
npm install @totemstudioai/sdk@1.1.0
```

Version 1.1.0 retains the same 70 operation ids and permissions. It adds an
optional `note` to `leads.upsert`: qualification text is saved in the same
idempotent intent as a new or authorized existing lead. Replaying that intent
does not append another note. The receipt contains no note content, and existing
keys receive no additional access. Ordinary integrations can also supply
`initial_custom_values` for new leads, subject to the additional current
`crm:custom_values:write` permission.

GitHub release downloads contain the built package and checksum, so the
archive needs no Git, build step or install scripts and works with
`ignore-scripts`. Download and check the versioned archive before installing:

```sh
curl -fLO https://github.com/totem-studio/totem-studio-typescript/releases/download/v1.1.0/totemstudioai-sdk-1.1.0.tgz
curl -fLO https://github.com/totem-studio/totem-studio-typescript/releases/download/v1.1.0/totemstudioai-sdk-1.1.0.tgz.sha256
shasum -a 256 -c totemstudioai-sdk-1.1.0.tgz.sha256
npm install ./totemstudioai-sdk-1.1.0.tgz
```

`sha256sum -c` works as well as `shasum -a 256 -c`. The checksum shows that
your download is complete and unchanged. It does not prove who built the file,
because it is published on the same
[GitHub release](https://github.com/totem-studio/totem-studio-typescript/releases)
as the tarball. npm records the dependency as a `file:` path to that tarball,
so keep the tarball where you installed it from: later installs such as
`npm ci` read it from there. Import the package by its name,
`@totemstudioai/sdk`.

You may also install the versioned source from Git. This builds the package with TypeScript
through its `prepare` script, so it **needs lifecycle scripts**: with
`ignore-scripts=true`, pnpm's build-script allowlist or npm's `allowScripts`,
allow `@totemstudioai/sdk`, or the install succeeds without a `dist/` and the
import fails.

```sh
npm install github:totem-studio/totem-studio-typescript#v1.1.0
```

TypeScript projects need `module`/`moduleResolution` `nodenext` (or
`bundler`). A CommonJS project compiled with `nodenext` can import the SDK;
`node16` cannot, so use `nodenext` or a dynamic `import()`.

## First request

Create an API integration in Totem Settings → Developers. Keep the secret on
**your server**, in a secret manager or environment variable. Never put it in
frontend code, mobile bundles, public runtime configuration, logs or source control.
The SDK refuses to construct a client in a browser page or browser worker.

The examples are ES modules and use `await` at the top level. In a CommonJS
project, put them inside an `async` function.

```ts
import { TotemClient, TotemApiError } from '@totemstudioai/sdk';

const client = new TotemClient({
  apiKey: process.env.TOTEM_API_KEY!,
  // Required for collection routes only when the key grants multiple teams:
  team: process.env.TOTEM_TEAM_ID,
});

const integration = await client.me.get();
const teams = await client.teams.list();
const leads = await client.leads.list({ limit: 100, status: 'new' });
const matches = await client.leads.search({ email: 'example@example.com' });
```

Search takes exactly one of `email` or `phone` in the JSON body. Collection
filters support at most one of `board`, `stage` and `status`. The server remains
the authority for request validation and access control. A `baseUrl` on
`api.totemstudio.ai` must end in `/v1`, and an empty `team` is refused.

## Every endpoint

| SDK method | HTTP endpoint |
|---|---|
| `client.me.get()` | `GET /me` |
| `client.teams.list()` | `GET /teams` |
| `client.teams.get(id)` | `GET /teams/{id}` |
| `client.boards.list(query?)` | `GET /boards` |
| `client.members.list()` | `GET /members` |
| `client.bookingServices.list()` | `GET /booking_services` |
| `client.bookingServices.options(body?, options?)` | `POST /booking_services/options` |
| `client.knowledge.search(body, options?)` | `POST /knowledge/search` |
| `client.crm.context(body?, options?)` | `POST /crm/context` |
| `client.messages.channels(options?)`, `client.messages.send(body, options?)` | `POST /messages/channels`, `POST /messages/send` |
| `client.messages.requestInfo(body, options?)` | `POST /messages/requested-info` |
| `client.messages.prepareReply(body?, options?)` | `POST /messages/prepare-reply` |
| `client.conversations.messages(body?, options?)` | `POST /conversations/messages` |
| `client.bookings.availability(body, options?)`, `client.bookings.forLead(body, options?)` | `POST /bookings/availability`, `POST /bookings/for-lead` |
| `client.bookings.inspect(id, options?)` | `GET /bookings/{id}/management` |
| `client.bookings.create(body, options?)` | `POST /bookings` |
| `client.bookings.cancel(id, options)`, `client.bookings.reschedule(id, body, options)` | `POST /bookings/{id}/cancel`, `POST /bookings/{id}/reschedule` |
| `client.bookingPayments.get(body, options?)`, `client.bookingPayments.sendLink(body, options?)` | `POST /booking-payments/get`, `POST /booking-payments/send-link` |
| `client.library.list(body?, options?)`, `client.library.get(reference, options?)` | `POST /library/list`, `POST /library/get` |
| `client.library.prepared(reference, options?)`, `client.library.send(body, options?)` | `POST /library/prepared`, `POST /library/send` |
| `client.attachments.resolve(reference, options?)` | `POST /attachments/resolve` |
| `client.catalog.search(body?, options?)`, `client.catalog.send(body, options?)` | `POST /catalog/search`, `POST /catalog/send` |
| `client.assistants.options(options?)`, `client.assistants.run(body, options?)` | `POST /assistants/options`, `POST /assistants/runs` |
| `client.quotes.recordOutcome(body, options?)` | `POST /crm/quote-outcomes` |
| `client.referrals.create(body, options?)` | `POST /referrals/totem` |
| `client.events.list(query?, options?)` | `GET /events` |
| `client.leads.list(query?)` | `GET /leads` |
| `client.leads.get(id)` | `GET /leads/{id}` |
| `client.leads.search({ email })` or `({ phone })` | `POST /leads/search` |
| `client.leads.activities(id, query?)` | `GET /leads/{id}/activities` |
| `client.leads.upsert(body, options?)` | `POST /leads` |
| `client.leads.update(id, body, options)` | `PATCH /leads/{id}` |
| `client.leads.archive(id, body, options)` | `POST /leads/{id}/archive` |
| `client.leads.notes(id, query?)` | `GET /leads/{id}/notes` |
| `client.leads.addNote(id, body, options?)` | `POST /leads/{id}/notes` |
| `client.leads.updateNote(id, note, body, options)` | `PATCH /leads/{id}/notes/{note}` |
| `client.leads.deleteNote(id, note, options)` | `DELETE /leads/{id}/notes/{note}` |
| `client.leads.customValues(id, options?)`, `client.leads.updateCustomValues(id, body, options)` | `GET /leads/{id}/custom-values`, `PATCH /leads/{id}/custom-values` |
| `client.leads.scheduleContact(body, options?)`, `client.leads.handoff(body, options?)` | `POST /crm/scheduled-contact`, `POST /crm/handoff` |
| `client.calls.list(query?)`, `client.calls.get(id)` | `GET /calls`, `GET /calls/{id}` |
| `client.calls.options(body, options?)`, `client.calls.start(body, options?)` | `POST /calls/options`, `POST /calls` |
| `client.calls.transcript(id, options?)`, `client.calls.recording(id, options?)` | `GET /calls/{id}/transcript`, `GET /calls/{id}/recording` |
| `client.calls.updateAnalysis(id, body, options?)` | `PATCH /calls/{id}/analysis` (source-bound system analyzer only) |
| `client.conversations.list(query?)`, `client.conversations.get(id)` | `GET /conversations`, `GET /conversations/{id}` |
| `client.bookings.list(query?)`, `client.bookings.get(id)` | `GET /bookings`, `GET /bookings/{id}` |
| `client.bookings.updateAnalysis(id, body, options?)` | `PATCH /bookings/{id}/analysis` (source-bound system analyzer only) |
| `client.notifications.create(body, options?)` | `POST /notifications` |
| `client.notifications.list(query?)`, `client.notifications.get(id)` | `GET /notifications`, `GET /notifications/{id}` |
| `client.tasks.create(body, options?)`, `client.tasks.complete(id, options?)` | `POST /tasks`, `POST /tasks/{id}/complete` |
| `client.decisionRequests.create(body, options?)`, `client.decisionRequests.get(id, options?)`, `client.decisionRequests.cancel(id, options?)` | `POST /decision-requests`, `GET /decision-requests/{id}`, `POST /decision-requests/{id}/cancel` |
| `client.operations.get(id, options?)`, `client.operations.cancel(id, options?)` | `GET /operations/{id}`, `POST /operations/{id}/cancel` |
| `client.sync.changes(query?)` | `GET /sync/changes` |
| `client.health()` | `GET /health` |

Read methods take optional request settings as their final argument:
`{ signal, timeoutMs }`, plus `team` on collection routes (the ones that read
the `Totem-Team` header). Detail routes such as `client.leads.get(id)` take the
team from the record's id, so they do not accept `team`: when you expect a
record of a particular team, compare its `team` field with the one you expect.
Optional settings and query values accept `undefined`, and a cursor accepts
`null`, so `client.leads.list({ cursor: page.next_cursor })` works as written.

## Knowledge search

The v1 client includes knowledge search.
`knowledge:read` requires its own explicit knowledge-content grant; CRM, note
and custom-value permissions do not grant it. Existing keys gain no access.

```ts
const result = await client.knowledge.search(
  { query: 'What does the annual plan include?', max_results: 4 },
  { team: 'team_...' },
);
```

The question is at most 1,000 characters. `max_results` accepts 1–8 and defaults
to 4. The response contains bounded passages with text, title, nullable section
and page, and a score. `ready` with no passages means no retained match;
`indexing` with no passages means the index is still being prepared. Provider
identifiers, source URLs and private lead files are excluded. Provider deletion
discovery is eventual. This POST is a read: normal read retries apply and no
idempotency key is sent. Service integrations may forward their request-scoped
server context using the existing `writeContext` option.

## Current-source business methods

The context, messaging, calendar, Library, Catalog and lifecycle-event methods
above use the same public API v1 contract.

`crm.context` reads the actual authorized source without waiting for a CRM
inventory capture. Request note bodies, custom values, messages, calls, payments,
recordings or attachments explicitly; each content class has its own permission.
Historical `messages:read` grants metadata, while message bodies require the new
`messages:content:read` grant. A successful write does not grant a content read.

Current-source CRM mutations return metadata receipts. Select
`response_view: 'source'` when the operation supports it and preserve the current
quoted `"lrs1_…"` lead or `"lns1_…"` note validator. `leads.notes` supports
`{ view: 'source' }`. Never substitute an inventory version validator for a
source validator. Source-mode note deletion returns metadata; legacy inventory
deletion returns 204 and resolves to `undefined`.

`messages.requestInfo({ lead_id, info })` queues the staff-configured information
request, limited to 500 characters. Staff choose its approved WhatsApp template
or email design. The queued receipt states the actual configured channel and
`delivery_confirmed: false`; the existing dispatcher owns provider delivery, cap and billing.
Hosted voice execution derives its exact source contact without accepting a
caller-selected recipient or template.

Message sending uses an authorized conversation, or a lead plus an opaque
configured sender from `messages.channels`. It accepts no arbitrary raw recipient
or provider identity. Booking availability returns reviewed opaque offers;
booking management uses its separate `"bka_…"` validator. Library and Catalog
send operations require current content references and reviewed revisions.
Their independent permissions and channel rules still apply.

These sends and calendar writes return asynchronous operations. Inspect them
with `operations.get` using the original logical idempotency key; keep
`outcome_unknown` for reconciliation instead of submitting another effect.
`payment_required` does not confirm a booking. A `prepared` Library delivery is
persisted visitor output, not provider acceptance: read its ordered messages
with `library.prepared`, then resolve only the required attachment references
with `attachments.resolve` under the separate attachment permission.

`events.list` returns integration-owned lifecycle transitions with stable event
IDs. Apply a page and deduplicate those IDs before durably saving `next_cursor`;
save the cursor even for an empty page. An accepted start is distinct from an
actual completion event. The SDK does not poll or schedule consumers itself.
See [`examples/business-operations.ts`](examples/business-operations.ts).

`messages.prepareReply` accepts first-reply preparation on the same operation
rail. Its final receipt may suppress an AI reply or provide a prepared-content
reference; it never implies provider delivery. Reporting a missed team
appointment with `notifications.create({ handoff_reason: 'missed_team_appointment',
... })` additionally requires `notifications:incidents:write`. Existing keys
gain neither this scope nor any content permission automatically.

## CRM writes and notes

Existing read keys remain read-only. An administrator must grant `crm:write`;
reading note bodies also requires the separate explicit note-content grant and
`crm:notes:read`. Import uses `origin: 'import'` and never arms outreach.
`origin: 'inbound'` needs its separate intake capability and a phone supplied by
the person. Declaring inbound never implies WhatsApp consent. Automatic
intake accepts ordinary mobile/fixed-line destinations in the team’s
stored default country; unknown, special-rate or foreign destinations remain
saved and withheld. The durable recipient fence allows one armed intake per
billing family/phone in seven days, with an additional 500/day principal cap.

Upsert applies supplied pipeline fields when creating a lead. An existing
identity keeps every nonempty human contact value and only fills missing
contact details; import never revives it or re-arms outreach. To change its
board, stage, tags, priority, value or assignees, use conditional PATCH. A
conflicting existing pipeline value returns 400 instead of being ignored.

`initial_custom_values` accepts 1–50 distinct exact-name `{ name, label, value }`
rows on an ordinary integration upsert with both current `crm:write` and
`crm:custom_values:write`. Values are set only on new leads, before the inbound
intake snapshot; existing and revived leads ignore them. The server owns their
provenance, hosted assistant/source and model requests cannot supply the field,
and editing existing values still uses the independent custom-values `If-Match`.

```ts
const result = await client.requestWithResponse('leads.upsert', {
  body: { origin: 'import', email: 'ada@example.com', external_id: 'crm-123' },
  idempotencyKey: 'source-event-456',
});
if (result.data.object === 'lead_mutation') {
  const ifMatch = result.headers.get('ETag');
  if (!ifMatch) throw new Error('Missing lead ETag');
  await client.leads.update(result.data.lead.id, { name: 'Ada' }, { ifMatch });
}
```

Every declared write automatically gets one UUID **per logical SDK call** and
reuses it for all retries. Supply and persist `idempotencyKey` when the same
source event can run across calls or process restarts. Upsert may return 201
(created), 200 (existing) or a 200 `lead_validation` result for `validate_only`.
The SDK never retries `outcome_unknown`, even if a proxy gives it a transient
HTTP status; reconcile that write before proceeding.

Update/archive require the current strong lead ETag in `ifMatch`; note
update/delete require the note’s own strong ETag. Preserve the surrounding
quotes. A stale validator returns 412: re-read and reconcile rather than
blindly replacing the validator. Opt-outs can only be added by this API.
Note writes return **metadata only**; `leads.notes` is the granted content
read. Read bodies may contain 0–50,000 characters for existing attachment-only
or long product notes; API note writes accept 1–20,000. Legacy inventory deletion returns 204 and
resolves to `undefined`; current-source deletion returns its metadata receipt. Granted notes also appear as `lead_note` feed upserts
and removals; existing read keys never receive that kind. Exhaustive feed
switches must add it. See [`examples/crm.ts`](examples/crm.ts).

Custom values use separate `crm:custom_values:read` and
`crm:custom_values:write` scopes. Reading values needs its own explicit content
grant; note permission does not grant access. `leads.customValues(id)` reads
exact field names and strings. To update them, retain the **custom-values**
ETag from `requestWithResponse('leads.customValues', { path: { id } })`, then
call `leads.updateCustomValues(id, { set: [{ name, label, value }], remove: [] },
{ ifMatch })`. The ordinary lead ETag cannot authorize this update. Omitted
fields remain unchanged; empty strings are values and `remove` deletes the
exact named value, including legacy copies. The write receipt contains counts,
without values; duplicate or ambiguous stored names require review.

`notifications.create({ note, notify: false })` accepts an ordinary team
notification under `notifications:write`. It returns a durable operation,
like task creation. Observe it with `operations.get`; the final result is a
minimal `notification_receipt`, without the note or recipient details. Acceptance
does not promise delivery. Source identity and recipients are selected by Totem.

## Decision requests

`decisionRequests.create(body)` asks named people on the team for an approval
or to take a job, with a deadline, under `decisions:write` (new `operations`
integrations; older keys do not gain it). It returns a durable operation whose
receipt is a `decision_request_receipt` with the opaque `drq_` id, its `state`
and its `resolution`. One idempotency key creates at most one request. When the
request ends, `events.list()` carries `decision_request.resolved` with that id
and the resolution as `status`; then `decisionRequests.get(id)` (under
`decisions:read`) returns who decided, the final values and email when approved
or accepted, the effects and your `metadata`. Only the integration that created
a request can read or cancel it. Files travel inline as base64 inside the
128 KiB body, so about 90 KB of files in practice.

```ts
const accepted = await client.decisionRequests.create({
  preset: 'approval', type_name: 'Quote', title: 'Approve the quote for 120 m²',
  fields: [{ key: 'total', label: 'Total (EUR)', value: '2350', kind: 'money', editable: true }],
  metadata: { quote_id: 'Q-1042' },
}, { idempotencyKey: 'quote-Q-1042' })
```

## Types

All wire types are generated from the checked-in `openapi.json`, with each
field's documentation. Every schema has a named type: `Lead`, `LeadDetail`,
`LeadAttribution`, `LeadResponse`, `Team`, `Board`, `Member`, `BookingService`,
`Activity`, `Call`, `Conversation`, `Booking`, `Notification`, `Me`, `Health`, `Problem`, the
`…List` envelopes, `FeedItem` and `FeedPage`. `Schemas` is the full catalogue.
The SDK adds `Stage` (one board stage), `FeedUpsert`, `FeedRemoval`,
`FeedObjectOf<'lead'>` (the record a feed kind carries) and `isFeedRemoval`.

`Lead.date_of_birth` is a `YYYY-MM-DD` calendar string, or `null` when no valid
birthday is stored. It is included in lead lists, detail, search and lead
changes. Keep it as a date-only string; converting it to a timestamp can shift
the birthday across time zones. CRM-write keys may update date_of_birth with a YYYY-MM-DD string or clear it with null; birthday greeting settings remain private.

**Enums can grow.** Totem can add a value to any response field with a fixed
set of values, such as `Lead['status']` or `Call['outcome']`, in any version.
Their types are open (`'new' | 'contacted' | … | (string & {})`): your editor
still completes the known values, and your code must keep a default branch.
The fields that tell union variants apart (`FeedItem['kind']`,
`Activity['type']`) stay closed so narrowing works, and so do request filters
such as the `status` query, where an unknown value is a mistake.

Generic operations are fully typed too:

```ts
const result = await client.requestWithResponse('leads.get', {
  path: { id: 'lead_...' },
});
console.log(result.requestId, result.status);
const lead = result.data;
```

## Notifications in an external CRM

Read team notifications just like leads. `notifications.list` accepts `limit`,
`cursor`, and at most one of `lead` or `status` (`new`, `read`, `archived`):

```ts
for await (const notification of client.items('notifications.list', {
  query: { limit: 100, status: 'new' },
})) {
  await upsertCrmAlert(notification.id, notification.summary, notification.lead);
}
const notification = await client.notifications.get('ntf_...');
```

The notification's public `ntf_…` id is a stable external deduplication key;
store its `version` to apply later updates. Use the changes feed's
`kind: 'notification'` records for incremental polling alongside leads, and
apply notification removals to your copy too. `status` is Totem's team-wide
state; reading the API does not mark it read or acknowledge the alert in Totem.
An external CRM tracks its own acknowledgement state.

When a lead, call or conversation is removed, immediately delete its linked
notification copies and summaries too. Retain a removal fence for that source
id: a later notification upsert that still links it must not restore the
summary. Reset those fences with the team's versions when a full resync starts.

[`examples/notifications.ts`](examples/notifications.ts) shows a typed snapshot
import. Use [`examples/sync.ts`](examples/sync.ts) for subsequent status changes
and removals too.

`summary` is notification text intended for the team, including a request to
call a lead. It can contain personal information. The API excludes personal
notes and technical error alerts; it does not export conversation messages or
call transcripts. Notification links (`lead`, `call`, `conversation`) are public
ids when the related record can be exported, otherwise `null`.

## Pagination and synchronization

```ts
for await (const lead of client.items('leads.list', {
  query: { limit: 100, status: 'new' },
})) {
  await saveLead(lead);
}
```

`pages` and `items` stop when `has_more` is false. A missing or repeated cursor
raises `TotemProtocolError`. `timeoutMs` applies to each page request; to bound
a whole traversal, pass `signal: AbortSignal.timeout(ms)`.

The changes feed must be read with `pages`, never `items`, so you can save each
page's `next_cursor` together with its changes (`items('sync.changes')` does not
compile). A feed page always carries `next_cursor`, including the final empty
page: save it and resume on your next poll (typically every 1–5 minutes). The
SDK does not poll in the background.

```ts
import { TotemApiError, isFeedRemoval } from '@totemstudioai/sdk';

// Each team has its own cursor and copy: sync one team at a time.
const team = 'team_...';
try {
  for await (const page of client.pages('sync.changes', {
    team,
    query: { limit: 100, cursor: await loadCursor(team) },
  })) {
    for (const item of page.data) {
      // The feed can deliver a record more than once: apply only a newer version.
      if (item.version <= (await heldVersion(team, item.kind, item.id) ?? 0)) continue;
      // Check for a removal before reading `object`.
      if (isFeedRemoval(item)) await deleteCopy(team, item.kind, item.id, item.version);
      else if (item.kind === 'lead') await saveLead(team, item.object, item.version); // item.object is a Lead
      else await saveRecord(team, item.kind, item.object, item.version);
    }
    // Atomically save the cursor AFTER applying the whole page.
    await saveCursor(team, page.next_cursor);
  }
} catch (error) {
  if (!(error instanceof TotemApiError)) throw error;
  switch (error.action) {
    case 'resync': await fullResync(team); break;     // resync_required, sync_cursor_expired
    case 'wait_capture':                               // capture_not_ready
    case 'keep_and_retry': break;                      // e.g. 403 team_state_restricted: keep data and cursor, retry later
    case 'drop_team': await recheckTeams(team); break; // team_not_accessible
    default: throw error;
  }
}
```

- `409 resync_required` and `410 sync_cursor_expired` (`action: 'resync'`)
  both need the documented full resync: forget the team's stored versions and
  cursor (keep the records), re-read the feed without a cursor while marking
  every record it delivers, then delete the team's records that were not
  marked. Forgetting the versions matters: after a restore the feed can deliver
  lower versions than the ones you held, and the version check above would
  skip them.
- `409 capture_not_ready` (`action: 'wait_capture'`) means Totem is still
  preparing the team: keep your data and cursor and retry in a few minutes.
  Never resync for it. A `403` with `action: 'keep_and_retry'` (for example
  `team_state_restricted`) is handled the same way.
- `404 team_not_accessible` (`action: 'drop_team'`): re-read `GET /teams`, and
  delete the team's copy and cursor only if the team is no longer listed.

The [full synchronization guide](https://totemstudio.ai/developers/sync) explains
versions, removals and mark-and-sweep. [`examples/sync.ts`](examples/sync.ts)
is a minimal typed feed loop for one team: it leaves the full resync to your
store. The guide's
[tested reference client](https://totemstudio.ai/developers/sync#tested-reference-client)
does every step, including the full resync, the board, member and service
lists, and every team of a key.

Cursors are opaque strings. They are encoded as query data, never followed as
URLs. HTTP redirects are refused, so credentials never follow redirect targets.

## Errors, retries and cancellation

```ts
try {
  await client.calls.list({}, { signal: AbortSignal.timeout(5_000) });
} catch (error) {
  if (error instanceof TotemApiError) {
    console.error(error.status, error.code, error.action, error.param, error.requestId);
  }
  throw error;
}
```

Every error the SDK raises extends `TotemError`:

- `TotemApiError`: a non-success response. `status`; `code` (a `TotemErrorCode`,
  or a newer code you handle by `status`); `action`, what to do, from the
  contract's catalogue (`fix_request`, `check_credentials`, `resync`,
  `wait_capture`, `drop_team`, `keep_and_retry`, `retry_after`, `backoff`,
  `contact_support`), or `null` for an unknown code or a response with no
  problem document; `param`, the parameter, header or field at fault; `title`;
  `requestId`; `retryAfterMs`; and `problem`, the RFC 9457 document. Its message
  is `Totem API request failed (400, invalid_request, param=limit)`: status,
  code and parameter name only, never a value or response text.
- `TotemProtocolError`: a response the contract does not allow, such as
  invalid JSON (with the parse error as `cause`) or a repeated cursor.
- `TotemUnknownOutcomeError`: a durable write returned a malformed or unrelated
  operation receipt. It extends `TotemProtocolError`, has `code: 'outcome_unknown'`,
  and keeps the original `idempotencyKey` and `requestId` for reconciliation.
  It carries no response body or parse cause and is never retried automatically.
- `TotemTimeoutError`: the request's own `timeoutMs` deadline passed.
- `TotemConnectionError`: the network failed and retries could not recover;
  `cause` holds the last failure. A connection reset in the middle of a
  response body counts as a network failure and is retried.

When you cancel through `signal`, the SDK rethrows your signal's own reason
unchanged (for `AbortSignal.timeout`, its `TimeoutError`), never a `TotemError`.
`errorCatalogue` exposes `{ status, action, docUrl }` for every documented code.

Each request has a **30 second deadline** by default (`timeoutMs`, on the client
or per request). It covers every attempt, retry wait and body read, and holds
even when a custom `fetch` ignores its signal.

Read operations (including POST search) and writes declaring idempotency retry network failures and HTTP `408`, `429`, `500`, `502`, `503`
and `504` up to **two times** by default (`maxRetries`, 0–5). Its own backoff
doubles from 250 ms with jitter: 125–250 ms before the first retry, 250–500 ms
before the second. It waits out a server's `Retry-After` (whole seconds or an
HTTP date) exactly, and ignores a malformed one. `maxRetryDelayMs` (default
30 seconds) caps only the server's `Retry-After`: a longer one is returned to
you at once in `retryAfterMs`, never shortened. Whenever a wait would not
finish before the deadline, the SDK skips it and returns the error that caused
it at once, so you can reschedule. Authorization, validation, missing
resources, feed-state errors (`409`, `410`) and other `4xx` responses are never
retried. Set `maxRetries: 0` to manage retries yourself.

`baseUrl` can target another HTTPS API deployment. HTTP is accepted only on
loopback for local tests. A custom `fetch` is available for trusted server
instrumentation and HTTP boundary tests; it receives the secret and must be
trusted accordingly. Successful responses are typed at compile time; durable
operations additionally validate receipt identity, and knowledge searches validate
bounded passage shapes, without rejecting additive fields or future string enums.
A success whose receipt was withdrawn for privacy
can legitimately return `result: null`. Live
response validation is performed by the smoke script rather than added to each
production request for the other response types.

## Development and verification

```sh
nvm use
npm ci --ignore-scripts
npm run health
```

`health` checks reproducible generation, compiles the SDK, examples and type
assertions, builds, runs the generator and HTTP-boundary tests serially, packs
the actual npm artifact, installs it in isolated ESM and CommonJS consumers and
verifies TypeScript, ESM, `require()` and the `package.json` export. During
development, `npm run test:file -- tests/resilience.test.mjs` rebuilds and runs
one file. `npm run test:git-install` installs a commit of the working tree the
documented Git way, with `prepare`; it needs npm registry access, and CI runs
it on Node 22.12, 24.18 and the newest 24.x. Tests include negative controls
that deliberately drop authentication or swap tenant headers at the HTTP
boundary; the shared success oracle rejects both faults.

To update the contract, copy the authoritative API's generated
`public-api/kit/openapi.json` into `openapi.json`, then run `npm run generate`
and `npm run health`. The generator has no compiler-library peer dependency. It
fails with a named error instead of silently weakening types on any construct
it cannot translate: unknown keywords, type arrays combined with structure,
`required` names that are not properties, path-level or cookie parameters,
undeclared header kinds (only `Totem-Team`, `Idempotency-Key` and `If-Match` are supported), non-scalar query values, optional or `$ref`
request bodies, missing effect metadata, and success responses outside JSON 200/201/202 or bodyless 204.
`CONTRACT_SHA256` identifies the exact contract, and `SDK_VERSION` the package
version, used to generate this release.

Releases: pushing a `v*` tag that matches `package.json` runs the release
workflow, which runs `health`, packs the tarball and publishes it with its
SHA-256 as a GitHub release (a prerelease for versions with a `-`). It stops
before the release when this README's download links name other files, and
fails when they do not resolve once the release exists. See
[CHANGELOG.md](CHANGELOG.md).

### Live test

Use a **Totem-owned test team with fictitious contacts** and a dedicated API
key. The default `read` profile performs read-only requests and lists excluded
CRM/content and task/operation routes explicitly in its receipt. The script never creates,
revokes or rotates credentials.
Notification creation and custom-value routes are also explicitly excluded
from these existing profiles; their new runtime acceptance is a separate release check.

```sh
chmod 600 /secure/path/sdk-smoke.key
TOTEM_API_KEY_FILE=/secure/path/sdk-smoke.key \
TOTEM_TEAM_ID=team_... \
TOTEM_LIVE_FIXTURES_FILE=/secure/path/fixtures.json \
TOTEM_SMOKE_RECEIPT=/secure/path/receipt.json \
npm run test:live
```

To exercise the 27 CRM-profile operations, set `TOTEM_SMOKE_PROFILE=crm` with a dedicated
CRM-write key that also has the explicit note-content grant. Add unique
`crmEmail` (ending in `@example.invalid`) and `crmExternalId` fixtures for that
run. This mode validates a dry run, creates an inert import, updates the lead,
creates/reads/updates/deletes a note, proves stale validators fail and archives
the disposable lead. Never point it at customer fixtures. It fails rather
than reusing an existing import identity; choose fresh fixtures for each run.

For task acceptance, use `TOTEM_SMOKE_PROFILE=tasks` with the base read scopes
and explicit `tasks:write`. Set an explicit `TOTEM_TEAM_ID` (or fixture `teamId`)
for a **Totem-owned disposable team**, and add `taskCreateKey` to the fixture
JSON, for example `"taskCreateKey": "sdk-task-acceptance-001"`. This profile
creates one fixed fictitious task, replays the identical create key/body, checks
the same operation ID, completes the task and verifies that cancelling completed
work does not claim to undo it. It leaves that completed task in the test team.
Reusing the fixture key resumes the same intent; never replace it to recover an
uncertain outcome. Each create/completion is observed through at most 20 GETs,
500 ms apart. Failed, unknown or unconfirmed outcomes fail the run without
submitting another effect. The tasks profile excludes CRM writes and note content.

The key file contains only the key. `TOTEM_API_KEY` is supported when a secret
manager injects it as an environment variable. Never pass keys on command lines.
A key that is not a well-formed `tsk_live_` key stops the run with `key_invalid`
before any request. The `invalid credentials` check sends a key with your key's
lookup id and a different, random secret, so only the API's secret check can
refuse it. That counts as one failed attempt for your key and address on the
[failed-attempt limit](https://totemstudio.ai/developers/authentication#failed-attempts).
The script never prints or records that key.

The fixture JSON may contain `teamId`, `leadId`, `callId`, `conversationId`,
`bookingId`, `notificationId`, `searchEmail`, `foreignLeadId` and `foreignTeamId`
(plus the selected write profile's fixtures described above); otherwise the
script selects the first captured record in each collection, and it needs
representative records for complete route coverage. `foreignLeadId` (a lead of
a team the key does not read) adds the cross-team `404 resource_missing` check;
`foreignTeamId` adds the `Totem-Team` isolation check (`404
team_not_accessible`). When the key reads more than one team, the script also
checks that a collection without `Totem-Team` answers `400 team_required`.
`TOTEM_API_BASE_URL` optionally selects another deployment.

Responses are validated against their OpenAPI schemas in closed-world mode: a
field the contract does not declare fails the run. The changes feed is walked
for up to five pages and resumed once from its saved cursor; a repeated page or
cursor fails. A run missing a tenant-isolation fixture lists it in
`skippedChecks` and fails, unless `TOTEM_SMOKE_ALLOW_PARTIAL=1` accepts a
partial run (recorded as `allowPartial`). A configuration problem prints
`FAIL smoke_configuration_failed <reason>` (for example `key_file_mode`) and
still writes a receipt when it can.

The receipt records the SDK version, contract hash, server release
(`Totem-Release`), selected profile, excluded operations, covered operations, checks with HTTP status and request IDs,
skipped checks, the feed variants seen and, on failure, the failing operation
or check, schema rule and schema path, and request ID. It never contains the
key or record content. A failed or incomplete run exits nonzero. Local green
tests do not constitute live API verification.

The v1 client also exposes `leads.scheduleContact`, `leads.handoff` and
`referrals.create` through the canonical CRM engines. Saved callback and handoff
receipts never claim provider delivery. Use the same idempotency key when reconciling
retries; `scheduleContact` also accepts a reviewed source `ifMatch`.
`calls.options` supplies an opaque current calling binding for `calls.start`;
the resulting operation attests initiation acceptance, while `events.list` reports
actual lifecycle completion. `calls.transcript` and `calls.recording` require their
own content grants. Call metadata permission alone grants neither.

Use `messages.send` for a WhatsApp call invitation too: `content: { kind: 'whatsapp_call', action: 'send_call_button', body_text: 'Call our team', display_text: 'Call', ttl_minutes: 60 }`, or `{ kind: 'whatsapp_call', action: 'request_permission' }`. The selected conversation binds the configured line and actual recipient. Current WhatsApp calling setup, reply window and permission limits apply. The operation acknowledges an invitation message, never a started or answered call.
