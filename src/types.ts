import type { Board, DecisionRequestReceipt, FeedItem, Operation, OperationContracts, TaskReceipt } from './generated/schema.js'
import type { errorCatalogue, operationDefinitions } from './generated/operations.js'

/** Every component schema as a named type (`Lead`, `LeadDetail`, `FeedItem`, …), `Schemas`, `TotemErrorCode` and `ErrorAction`. */
export type * from './generated/schema.js'
export type OperationId = keyof OperationContracts
export type ResponseOf<Id extends OperationId> = OperationContracts[Id]['response']
export type QueryOf<Id extends OperationId> = OperationContracts[Id]['query']
export type BodyOf<Id extends OperationId> = OperationContracts[Id]['body']
/** Opaque task id returned in an operation's result. Pass it unchanged; do not parse it. */
export type TaskId = TaskReceipt['id']
/** Opaque operation resource id, distinct from the operation catalogue's `OperationId`. */
export type PublicOperationId = Operation['id']
/** Create a task with server-controlled provenance and current same-team member and lead ids. */
export type TaskCreateBody = BodyOf<'tasks.create'>
/** The task-completion request is an empty JSON object. */
export type TaskCompleteBody = BodyOf<'tasks.complete'>
/** The cancellation request is an empty JSON object. */
export type OperationCancelBody = BodyOf<'operations.cancel'>
/** Opaque decision request id (`drq_…`) from an operation's receipt or a `decision_request.resolved` event. Pass it unchanged. */
export type DecisionRequestId = DecisionRequestReceipt['id']
/** Ask named team members for an approval or to take a job; source and actor are server-controlled. */
export type DecisionRequestCreateBody = BodyOf<'decision_requests.create'>
/** Source-bound processor callbacks; these grants are excluded from ordinary integration profiles. */
export type CallAnalysisUpdateBody = BodyOf<'call.analysis.update'>
export type MeetingAnalysisUpdateBody = BodyOf<'meeting.analysis.update'>
export type BookingServiceOptionsBody = BodyOf<'booking_services.options'>
export type FirstReplyBody = BodyOf<'messages.prepareReply'>
/** One catalogue entry: `{ status, action, docUrl }`. */
export type ErrorCatalogueEntry = (typeof errorCatalogue)[keyof typeof errorCatalogue]

/** One stage of a board. */
export type Stage = Board['stages'][number]
/** A changes-feed item that removes a record: delete your copy and keep its version. */
export type FeedRemoval = Extract<FeedItem, { removed: object }>
/** A changes-feed item that carries a record's current state. */
export type FeedUpsert = Exclude<FeedItem, FeedRemoval>
/** The record type a feed upsert of kind `K` carries, e.g. `FeedObjectOf<'lead'>` is `Lead`. */
export type FeedObjectOf<K extends FeedUpsert['kind']> = Extract<FeedUpsert, { kind: K }>['object']

export interface RequestOptions {
  /**
   * The team to access, as a `team_…` id. Required on collection routes when the
   * key grants more than one team. Detail routes take the team from the
   * record's id: compare the record's `team` with the one you expect.
   */
  team?: string | undefined
  /** Cancels the request; the signal's own reason is rethrown unchanged. Shared across pages, it also bounds a whole traversal. */
  signal?: AbortSignal | undefined
  /** Deadline of one request, including retries, retry waits and body reading. In `pages()` and `items()` it applies to each page. */
  timeoutMs?: number | undefined
  /** Reuse this key for the same logical write across calls/restarts. A declared write route gets one UUID per SDK call when omitted. */
  idempotencyKey?: string | undefined
  /** A single strong ETag copied unchanged from the resource response. Only offered where the operation declares If-Match. */
  ifMatch?: string | undefined
  /** Server-minted opaque taw2/tsa2 authority (at most 24,000 characters), for this request only. Forward unchanged with a service key; tenant keys cannot use it. */
  writeContext?: string | undefined
}
type DeclaredHeaders<Id extends OperationId> = (typeof operationDefinitions)[Id] extends { headers: ReadonlyArray<infer Header> } ? Header : never
type HeaderOptions<Id extends OperationId> =
  ([Extract<DeclaredHeaders<Id>, { name: 'Idempotency-Key' }>] extends [never] ? { idempotencyKey?: never } : { idempotencyKey?: string | undefined })
  & ([Extract<DeclaredHeaders<Id>, { name: 'If-Match' }>] extends [never] ? { ifMatch?: never }
    : [Extract<DeclaredHeaders<Id>, { name: 'If-Match'; required: true }>] extends [never] ? { ifMatch?: string | undefined } : { ifMatch: string })
/** Request settings of one operation: only headers declared by that operation are offered. */
export type OptionsOf<Id extends OperationId> =
  ((typeof operationDefinitions)[Id]['team'] extends true ? Omit<RequestOptions, 'idempotencyKey' | 'ifMatch'> : Omit<RequestOptions, 'team' | 'idempotencyKey' | 'ifMatch'>)
  & HeaderOptions<Id>
export type RequestInput<Id extends OperationId> = OptionsOf<Id>
  & (keyof OperationContracts[Id]['path'] extends never ? { path?: never } : { path: OperationContracts[Id]['path'] })
  & (keyof QueryOf<Id> extends never ? { query?: never } : { query?: QueryOf<Id> | undefined })
  & ([BodyOf<Id>] extends [never] ? { body?: never } : { body: BodyOf<Id> })
export type RequestArgs<Id extends OperationId> = {} extends RequestInput<Id> ? [input?: RequestInput<Id>] : [input: RequestInput<Id>]
export type ListOperationId = { [Id in OperationId]: ResponseOf<Id> extends { data: unknown[]; has_more: boolean; next_cursor: string | null } ? Id : never }[OperationId]
/**
 * Lists `items()` can traverse. A feed whose every page carries a cursor to
 * save (`sync.changes`) is excluded: use `pages()` and checkpoint each page.
 */
export type ItemsOperationId = { [Id in ListOperationId]: ResponseOf<Id>['next_cursor'] extends string ? never : Id }[ListOperationId]
export type ItemOf<Id extends ListOperationId> = ResponseOf<Id> extends { data: Array<infer Item> } ? Item : never
export interface ResponseInfo<T> {
  data: T
  status: number
  requestId: string | null
  headers: Headers
}
export interface ClientOptions {
  apiKey: string
  /** Default team for collection routes; see `RequestOptions.team`. */
  team?: string | undefined
  /** Defaults to `https://api.totemstudio.ai/v1`. HTTPS only, except on loopback. */
  baseUrl?: string | undefined
  /** Default deadline of one request, in milliseconds. Default 30 s. */
  timeoutMs?: number | undefined
  /** Retries after the first attempt, between 0 and 5. Default 2. */
  maxRetries?: number | undefined
  /** Longest server Retry-After the SDK waits out; a longer one is returned to the caller, never shortened. Default 30 s. */
  maxRetryDelayMs?: number | undefined
  /** A trusted fetch implementation: it receives the secret key. */
  fetch?: typeof globalThis.fetch | undefined
}
