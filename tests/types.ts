/**
 * Compile-time contract (tsc -p tsconfig.examples.json, exactOptionalPropertyTypes on):
 * required paths/bodies; closed request enums and union discriminators, open
 * response enums ("Enums can grow"); `team` only on collection routes; optional
 * inputs accept undefined and null cursors; every component has a named alias;
 * the error catalogue is typed; `items()` refuses the checkpointed feed.
 */
import { TotemClient, TotemApiError, errorCatalogue, isFeedRemoval } from '../src/index.js'
import type {
  Activity, Booking, ErrorAction, FeedItem, FeedObjectOf, FeedRemoval, FeedUpsert, Health, ItemOf, Lead, LeadAttribution, LeadList,
  LeadResponse, Me, Notification, NotificationList, Operation, OperationCancelBody, OperationId, PublicOperationId, ResponseOf, Stage, TaskCompleteBody, TaskCreateBody, TaskId, TaskReceipt, TotemErrorCode,
  DecisionRequest, DecisionRequestCreateBody, DecisionRequestId, DecisionRequestReceipt,
} from '../src/index.js'

declare const client: TotemClient
declare const feed: FeedItem
declare const lead: Lead
declare const activity: Activity
declare const leadPage: LeadList
declare const maybe: string | undefined
client.knowledge.search({ query: 'Annual plan?', max_results: 4 }, { team: 'team_A', writeContext: maybe })
const knowledgeResult: Promise<ResponseOf<'knowledge.search'>> = client.knowledge.search({ query: 'Annual plan?' })
// @ts-expect-error a knowledge search needs a question
client.knowledge.search({ max_results: 4 })
// @ts-expect-error knowledge is a read and never accepts idempotency headers
client.knowledge.search({ query: 'Annual plan?' }, { idempotencyKey: 'not-a-write' })
// @ts-expect-error provider filters and file identifiers stay private
client.knowledge.search({ query: 'Annual plan?', file_id: 'private-file' })
// @ts-expect-error knowledge results are bounded passages, not a paginated feed
client.items('knowledge.search', { body: { query: 'Annual plan?' } })
void knowledgeResult
type IsAny<T> = 0 extends 1 & T ? true : false

const version: number = lead.version
const birthday: string | null = lead.date_of_birth
const birthdayInFeed: string | null = ({} as FeedObjectOf<'lead'>).date_of_birth
const birthdayInDetail: string | null = ({} as ResponseOf<'leads.get'>).date_of_birth
const knownBirthday: Lead['date_of_birth'] = '2000-02-29'
const noBirthday: Lead['date_of_birth'] = null
// @ts-expect-error birthdays are required nullable calendar strings
const omittedBirthday: Lead['date_of_birth'] = undefined
// @ts-expect-error birthdays are not timestamp numbers
const timestampBirthday: Lead['date_of_birth'] = 951782400000
// @ts-expect-error birthdays are not JavaScript Date objects
const dateObjectBirthday: Lead['date_of_birth'] = new Date('2000-02-29')
void version; void birthday; void birthdayInFeed; void birthdayInDetail; void knownBirthday; void noBirthday
void omittedBirthday; void timestampBirthday; void dateObjectBirthday
client.leads.search({ email: 'sdk@example.invalid' })
client.leads.upsert({ origin: 'import', email: 'ada@example.com', external_id: 'crm-123', note: 'Requested a repair proposal.' }, { idempotencyKey: 'request-123' })
client.leads.upsert({ origin: 'import', email: 'ada@example.com', initial_custom_values: [{ name: 'Rol', label: 'Role', value: 'Owner' }] })
// @ts-expect-error custom-value provenance is server-owned
client.leads.upsert({ origin: 'import', email: 'ada@example.com', initial_custom_values: [{ name: 'Rol', label: 'Role', value: 'Owner', source: 'form' }] })
// @ts-expect-error initial values are exact-name string values, never removal instructions
client.leads.upsert({ origin: 'import', email: 'ada@example.com', initial_custom_values: { remove: ['Rol'] } })
// @ts-expect-error initial custom-value values must be strings
client.leads.upsert({ origin: 'import', email: 'ada@example.com', initial_custom_values: [{ name: 'Rol', label: 'Role', value: 5 }] })
// @ts-expect-error qualification notes are text, never an authority object
client.leads.upsert({ origin: 'import', email: 'ada@example.com', note: { actor: 'caller-chosen' } })
client.leads.update('lead_ABC', { do_not_contact: true }, { ifMatch: '"lead_ABC:7"' })
client.leads.archive('lead_ABC', { reason: 'not_interested' }, { ifMatch: '"lead_ABC:7"' })
client.leads.addNote('lead_ABC', { body: 'Asked for a proposal.' })
client.leads.notes('lead_ABC', { cursor: null, limit: 25 })
client.items('leads.notes', { path: { id: 'lead_ABC' } })
client.leads.updateNote('lead_ABC', 'note_DEF', { body: 'Updated.' }, { ifMatch: '"note_DEF:3"' })
const deletion: Promise<ResponseOf<'leads.deleteNote'>> = client.leads.deleteNote('lead_ABC', 'note_DEF', { ifMatch: '"note_DEF:3"' })
void deletion
const taskBody: TaskCreateBody = { title: 'Call Ada', priority: 'high', lead_id: 'lead_ABC', assigned_to_ids: ['mem_DEF'], owner_id: null, due_at: null, reminders: { enabled: true, offsets_minutes: [15] } }
const taskId: TaskId = 'task_ABC'
const operationId: PublicOperationId = 'op_DEF'
const catalogueId: OperationId = 'tasks.create'
const emptyCompletion: TaskCompleteBody = {}
const emptyCancellation: OperationCancelBody = {}
const taskOperation: Promise<Operation> = client.tasks.create(taskBody, { team: 'team_A', idempotencyKey: 'task-call-ada' })
client.tasks.complete(taskId, { team: 'team_A', idempotencyKey: 'complete-ada' })
client.operations.get(operationId, { team: 'team_A' })
client.operations.cancel(operationId, { team: 'team_A' })
client.tasks.create({ title: 'Call Ada' }, { writeContext: maybe })
// @ts-expect-error execution authority is request-scoped, never client-wide
void new TotemClient({ apiKey: 'tsk_live_fictitious', writeContext: 'taw2.opaque.signature' })
const receiptTaskId: TaskId = ({} as TaskReceipt).id
const returnedOperationId: PublicOperationId = ({} as Operation).id
client.tasks.complete(receiptTaskId)
client.operations.get(returnedOperationId)
const decisionBody: DecisionRequestCreateBody = { preset: 'assignment', title: 'No power in the hall', responders: { department_id: 'electricians' },
  routing: { mode: 'one_by_one', step_minutes: 15, escalate_to_admins: true }, metadata: { incident: 'INC-7' } }
const decisionOperation: Promise<Operation> = client.decisionRequests.create(decisionBody, { team: 'team_A', idempotencyKey: 'incident-INC-7' })
void decisionOperation
const decisionId: DecisionRequestId = ({} as DecisionRequestReceipt).id
const decision: Promise<DecisionRequest> = client.decisionRequests.get(decisionId, { team: 'team_A' })
void decision
client.decisionRequests.cancel('drq_ABC', { team: 'team_A', idempotencyKey: 'cancel-INC-7' })
// @ts-expect-error a decision request needs its title
client.decisionRequests.create({ preset: 'approval' })
// @ts-expect-error the request source is controlled by the server
client.decisionRequests.create({ title: 'Approve', source: { kind: 'app' } })
// @ts-expect-error decision request ids and task ids are distinct
client.decisionRequests.get(taskId)
// @ts-expect-error reading a decision request does not accept write headers
client.decisionRequests.get(decisionId, { idempotencyKey: 'read-once' })
// @ts-expect-error a task needs its title
client.tasks.create({ priority: 'high' })
// @ts-expect-error task provenance is controlled by the server
client.tasks.create({ title: 'Call Ada', source: 'internal' })
// @ts-expect-error task priority is a closed request enum
client.tasks.create({ title: 'Call Ada', priority: 'critical' })
// @ts-expect-error task ids and operation ids are distinct
client.tasks.complete(operationId)
// @ts-expect-error task ids and operation ids are distinct
client.operations.get(taskId)
// @ts-expect-error cancellation does not declare an idempotency header
client.operations.cancel(operationId, { idempotencyKey: 'cancel-ada' })
// @ts-expect-error reading an operation does not accept write headers
client.operations.get(operationId, { idempotencyKey: 'poll-ada' })
// @ts-expect-error task completion only permits an empty JSON body
const extraCompletion: TaskCompleteBody = { actor: 'self' }
// @ts-expect-error operation cancellation only permits an empty JSON body
const extraCancellation: OperationCancelBody = { force: true }
void taskOperation; void catalogueId; void emptyCompletion; void emptyCancellation; void extraCompletion; void extraCancellation
// @ts-expect-error origin is mandatory for every upsert
client.leads.upsert({ email: 'ada@example.com' })
// @ts-expect-error opt-outs cannot be cleared by the public API
client.leads.update('lead_ABC', { do_not_contact: false }, { ifMatch: '"lead_ABC:7"' })
// @ts-expect-error a conditional CRM update requires If-Match
client.leads.update('lead_ABC', { name: 'Ada' })
// @ts-expect-error deletion also requires its note precondition
client.leads.deleteNote('lead_ABC', 'note_DEF', {})
// @ts-expect-error read operations never offer write-only headers
client.leads.get('lead_ABC', { idempotencyKey: 'request-1' })
// @ts-expect-error unknown CRM/system fields are refused
client.leads.update('lead_ABC', { automationEnabled: true }, { ifMatch: '"lead_ABC:7"' })
// @ts-expect-error a write receipt never includes note content
const receiptContent: string = ({} as ResponseOf<'leads.addNote'>).note.body
void receiptContent
client.request('leads.get', { path: { id: 'lead_ABC' } })
client.request('leads.list', { query: { limit: 1, status: 'new' } })
client.notifications.list({ limit: 100, cursor: null }, { team: 'team_A' })
client.notifications.list({ status: 'new' })
client.notifications.list({ status: 'read' })
client.notifications.list({ status: 'archived' })
client.notifications.list({ lead: 'lead_ABC' })
client.notifications.get('ntf_ABC')
client.items('notifications.list', { query: { limit: 100 } })
// @ts-expect-error notification detail routes take the team from the record id
client.notifications.get('ntf_ABC', { team: 'team_A' })
// @ts-expect-error notification paths are required
client.request('notifications.get')
// @ts-expect-error notifications are read-only
client.request('notifications.update', { path: { id: 'ntf_ABC' } })
// @ts-expect-error notification status request enum stays closed
client.notifications.list({ status: 'pending' })
client.notifications.create({ note: 'Please review', department_id: 'sales', notify: false }, { team: 'team_A' })
// @ts-expect-error notification creation requires note, not an invented summary field
client.notifications.create({ summary: 'Call the lead' })
client.leads.customValues('lead_ABC')
client.leads.updateCustomValues('lead_ABC', { set: [{ name: 'service', label: 'Service', value: 'Repair' }], remove: ['obsolete'] }, { ifMatch: '"lcv_snapshot"' })
// @ts-expect-error custom-value writes require their separate If-Match validator
client.leads.updateCustomValues('lead_ABC', { remove: ['obsolete'] })
// @ts-expect-error custom values store exact strings, never implicit numeric coercions
client.leads.updateCustomValues('lead_ABC', { set: [{ name: 'budget', label: 'Budget', value: 100 }] }, { ifMatch: '"lcv_snapshot"' })
// @ts-expect-error public custom value writes cannot select source provenance
client.leads.updateCustomValues('lead_ABC', { set: [{ name: 'service', label: 'Service', value: 'Repair', source: 'form' }] }, { ifMatch: '"lcv_snapshot"' })
// @ts-expect-error resource paths are required
client.request('leads.get')
// @ts-expect-error search bodies are required
client.request('leads.search')
// @ts-expect-error lead erasure is not exposed
client.request('leads.delete', { path: { id: 'lead_ABC' } })
// @ts-expect-error unknown query keys are refused
client.leads.list({ updated_since: '2026-10-17' })
// @ts-expect-error request enums stay closed: invalid status filter
client.leads.list({ status: 'not_a_status' })
// @ts-expect-error search takes exactly one identifier
client.leads.search({ phone: '+12025550123', email: 'sdk@example.invalid' })
// @ts-expect-error one identifier is required
client.leads.search({})
// @ts-expect-error dictionary lists take no pagination parameters
client.request('members.list', { query: { cursor: 'none' } })
client.request('boards.list', { query: { cursor: 'next' } })
// @ts-expect-error detail operations cannot be paginated
client.pages('leads.get', { path: { id: 'lead_ABC' } })
// @ts-expect-error items cannot checkpoint the changes feed: use pages
client.items('sync.changes')
client.pages('sync.changes', { query: { limit: 100 } })

// Optional inputs accept undefined (exactOptionalPropertyTypes) and a last page's null cursor.
void new TotemClient({ apiKey: 'tsk_live_fictitious', team: maybe, baseUrl: maybe, timeoutMs: undefined })
client.sync.changes({ cursor: maybe, limit: 100 })
client.leads.list({ cursor: leadPage.next_cursor })
client.leads.get('lead_1', { timeoutMs: undefined, signal: undefined })

// `team` selects the team only where the API reads Totem-Team.
client.leads.list({}, { team: 'team_A' })
client.request('sync.changes', { team: 'team_A' })
// @ts-expect-error detail routes take the team from the record id
client.leads.get('lead_1', { team: 'team_A' })
// @ts-expect-error detail routes take the team from the record id
client.request('calls.get', { path: { id: 'call_ABC' }, team: 'team_X' })

// Response enums can grow; discriminators stay closed so narrowing works.
declare const booking: Booking
const futureStatus: Booking['status'] = 'future_status'
const knownStatus: Booking['status'] = booking.status
void futureStatus; void knownStatus
const futureNotificationStatus: Notification['status'] = 'future_status'
const missingNotificationSummary: Notification['summary'] = null
void futureNotificationStatus; void missingNotificationSummary
if (activity.type === 'stage_changed') {
  const stage: string | null = activity.to.stage
  void stage
}
if (isFeedRemoval(feed)) {
  const kind: FeedUpsert['kind'] = feed.kind
  const removal: FeedRemoval = feed
  void kind; void removal
} else if (feed.kind === 'lead') {
  const object: Lead = feed.object
  void object
} else if (feed.kind === 'lead_attribution') {
  const attribution: LeadAttribution = feed.object
  void attribution
} else if (feed.kind === 'notification') {
  const notification: Notification = feed.object
  void notification
}
const notificationOfKind: FeedObjectOf<'notification'> = {} as Notification
const notificationPage: NotificationList = {} as ResponseOf<'notifications.list'>
const notificationItem: ItemOf<'notifications.list'> = {} as Notification
void notificationOfKind; void notificationPage; void notificationItem
const objectOfKind: FeedObjectOf<'lead_response'> = {} as LeadResponse
const stage: Stage['id'] = 'stg_1'
void objectOfKind; void stage

// Every component has an alias; the generic and named types agree.
const me: Me = {} as ResponseOf<'me.get'>
const health: Health = {} as ResponseOf<'health'>
void me; void health
const itemNotAny: IsAny<ItemOf<'leads.list'>> = false
const feedNotAny: IsAny<FeedItem> = false
void itemNotAny; void feedNotAny

// The error catalogue is typed; unknown codes remain representable.
const code: TotemErrorCode = 'rate_limited'
// @ts-expect-error a misspelt code is not a TotemErrorCode
const misspelt: TotemErrorCode = 'rate_limit'
const action: 'resync' = errorCatalogue.sync_cursor_expired.action
const anyAction: ErrorAction = errorCatalogue.capture_not_ready.action
// @ts-expect-error a misspelt catalogue key does not compile
void errorCatalogue.sync_cursor_exipred
declare const error: TotemApiError
const unknownCode: TotemApiError['code'] = 'brand_new_code'
const errorAction: ErrorAction | null = error.action
void code; void misspelt; void action; void anyAction; void unknownCode; void errorAction

declare const page: ResponseOf<'sync.changes'>
const checkpoint: string = page.next_cursor
void checkpoint

// Current source consumers keep their real generated request/response types.
const calendarReference = 'tcal1.' + 'a'.repeat(64)
const contentReference = 'tcnt1.' + 'b'.repeat(64)
const currentContext: Promise<ResponseOf<'crm.context'>> = client.crm.context({ lead_id: 'lead_ABC', representation: 'model', include_messages: true })
client.leads.notes('lead_ABC', { view: 'source' })
client.leads.upsert({ origin: 'import', response_view: 'source' }, { idempotencyKey: 'source-create-one' })
client.leads.update('lead_ABC', { name: 'Reviewed name' }, { ifMatch: '"lrs1_' + 'a'.repeat(64) + '"', idempotencyKey: 'reviewed-source-update' })
const messageOperation: Promise<Operation> = client.messages.send({ target: { kind: 'conversation', conversation_id: 'conv_ABC' }, content: { kind: 'text', text: 'Fictional response' } })
const currentMessages: Promise<ResponseOf<'conversations.messages'>> = client.conversations.messages({ conversation_id: 'conv_ABC', limit: 20 })
client.messages.channels()
client.bookings.availability({ lead_id: 'lead_ABC', service_id: 'svc_ABC' })
client.bookings.inspect('bkg_ABC')
client.bookings.forLead({ lead_id: 'lead_ABC' })
client.bookings.create({ lead_id: 'lead_ABC', offer: calendarReference, customer_name: 'Fictional client' })
client.bookings.cancel('bkg_ABC', { ifMatch: '"bka_' + 'a'.repeat(64) + '"' })
client.bookings.reschedule('bkg_ABC', { starts_at: '2026-11-04T10:00:00Z' }, { ifMatch: '"bka_' + 'a'.repeat(64) + '"' })
client.bookingPayments.get({ lead_id: 'lead_ABC' })
client.bookingPayments.sendLink({ lead_id: 'lead_ABC', reference: calendarReference, consent_confirmed: true })
client.library.list({ type: 'sequence', limit: 10 })
client.library.get(contentReference)
client.library.prepared(contentReference)
client.library.send({ reference: contentReference, expected_revision: 3, conversation_id: 'conv_ABC' })
client.attachments.resolve(contentReference)
client.catalog.search({ query: 'Fictional product' })
client.catalog.send({ catalog: contentReference, variants: [contentReference], expected_revision: 3, conversation_id: 'conv_ABC' })
client.events.list({ limit: 10 })
// @ts-expect-error provider accounts and raw destinations are not public message targets
client.messages.send({ target: { kind: 'lead', to: '+34600111222' }, content: { kind: 'text', text: 'No raw recipient' } })
// @ts-expect-error a current booking management validator is required
client.bookings.cancel('bkg_ABC')
// @ts-expect-error payment-link intent needs an explicit true attestation
client.bookingPayments.sendLink({ lead_id: 'lead_ABC', reference: calendarReference, consent_confirmed: false })
// @ts-expect-error a library send needs the reviewed revision
client.library.send({ reference: contentReference, conversation_id: 'conv_ABC' })
// @ts-expect-error body reads do not accept mutation idempotency headers
client.conversations.messages({}, { idempotencyKey: 'not-a-write' })
void currentContext; void messageOperation; void currentMessages

const contextNotAny: IsAny<ResponseOf<'crm.context'>> = false
const preparedNotAny: IsAny<ResponseOf<'library.prepared'>> = false
void contextNotAny; void preparedNotAny

void client.messages.requestInfo({ lead_id: 'lead_Example', info: 'The requested address' }, { idempotencyKey: 'original-info' })
// @ts-expect-error staff configuration chooses the recipient; a raw destination is not an input
void client.messages.requestInfo({ info: 'The requested address', phone: '+34600111222' })
// @ts-expect-error the configured information detail is required
void client.messages.requestInfo({ lead_id: 'lead_Example' })

void client.leads.scheduleContact({ lead_id: 'lead_Current', contact_at: '2026-11-04T10:00:00Z', channel: 'call', customer_confirmed: true }, { idempotencyKey: 'same-callback' })
void client.leads.handoff({ lead_id: 'lead_Current', office: 'north', summary: 'Reviewed need' }, { idempotencyKey: 'same-handoff' })
void client.referrals.create({ name: 'Fictional person', phone: '+34600111222', note: 'Requested AI information', consent: true }, { idempotencyKey: 'same-referral' })
void client.calls.options({ lead_id: 'lead_Current' })
void client.calls.start({ lead_id: 'lead_Current', binding_reference: 'tcall1.' + 'a'.repeat(64), consent_confirmed: true }, { idempotencyKey: 'same-call' })
void client.calls.transcript('call_Current'); void client.calls.recording('call_Current')
// @ts-expect-error explicit confirmed contact time is required
void client.leads.scheduleContact({ lead_id: 'lead_Current', contact_at: '2026-11-04T10:00:00Z', channel: 'call' })
// @ts-expect-error a family handoff never accepts an arbitrary destination team
void client.leads.handoff({ summary: 'Reviewed need', destination_team_id: 'private-team' })
// @ts-expect-error outgoing calls select a reviewed opaque binding, never a raw phone
void client.calls.start({ phone: '+34600111222', consent_confirmed: true })
// @ts-expect-error content reads do not accept mutation idempotency headers
void client.calls.transcript('call_Current', { idempotencyKey: 'not-a-write' })
