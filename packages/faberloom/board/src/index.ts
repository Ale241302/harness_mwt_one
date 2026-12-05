/**
 * Native product board (`ctx.faberloomBoard`): the WorkLoom work table. Items
 * carry a persisted state, an optimistic `rowVersion`, an audit event per
 * command, a version-bound artifact hash, candidates, and the tenant company.
 * Reads and writes require a `BoardActor`; there is no unfiltered listing.
 * Commands mutate through `KvTable.update`, so state and audit commit in one
 * record. Records are durable through `ctx.storageDomain`.
 *
 * Iteration (§9.7.1) adds one attempt with its lock, its generation, its base
 * version, and a working draft stored apart from the item, so an exit or an
 * expiry ends the attempt without touching the artifact. `iteration.ts` holds
 * the machine; this service authorizes the actor and commits each step.
 * @module @deepseek-ai/dsh-faberloom-board
 */

import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { Context, Service } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { buildApprovalPreview, approvalItemOf, declaresApproval, type ApprovalItem } from './approval.ts'
import { DurableOperationStore, OperationLedger, operationsDomainSpec } from './operations.ts'
import {
  boardDomainSpec,
  boardItemRecord,
  type BoardDraftRecord,
  type BoardIterationDraftRecord,
  type BoardItemRecord,
  type BoardKeyRecord,
  type BoardReferenceRecord,
  type BoardViewRecord,
  type BoardVisitRecord,
  type SeverityLearningRecord,
  type ShadowEvaluationRecord,
  type EffectAlertRecord,
  type EffectEventRecord,
  type EffectOutboxRecord,
  type EffectReservationRecord,
  type EntryGestureRecord,
  type IterationChatRecord,
  type ReviewResultRecord,
} from './spec.ts'
import { routeFieldInstruction, type BoardFieldChange } from './router.ts'
import { businessKeyOf, sourceRefOf, proposalItemId, proposalKeyHash, proposalSourceRef, canonicalIdentityField } from './keys.ts'
import { autonomyOutcomesOf } from './autonomy-outcomes.ts'
import {
  PROPOSAL_ARTIFACT_TYPE,
  parseProposalInput,
  proposalContentHash,
  type BoardProposalReceipt,
} from './proposal.ts'
import { submittedSeverity, classifyDataClass, resolveSeverity, DATA_CLASS_POLICY_VERSION, CLASSIFY_RULES_VERSION } from './classify.ts'
import { reviewQuestion } from './criteria.ts'
import { orderBoardItems } from './order.ts'
import { priorityOf, sinceLastVisit, visitKeyOf, visitSnapshotOf, type BoardSinceLastVisit } from './priority.ts'
import { approvalEvidence, verifiedItemsTable } from './knowledge-approval.ts'
import { CHECKS_VERSION, artifactOf, checkClass, checkKey, declaredChecks } from './checks.ts'
import { fieldOriginsOf, mergeOrigins, revisionContent } from './projection.ts'
import {
  alertKeyOf,
  effectCommandFor,
  effectEventKeyOf,
  effectKeyOf,
  legacyStatusOf,
  messageIsDispatchable,
  messageStatusFor,
  normaliseDestination,
  outboxKeyOf,
  reservationIsLive,
  reservationIsSettled,
  reservationKeyOf,
  reservationLeaseExpired,
  retainUntilOf,
  reversalDeadlineOf,
  reversalWindowMs,
  stateForOutcome,
  type EffectIdentity,
  type EffectPolicy,
} from './effects.ts'
import {
  attemptFields,
  attemptRejection,
  draftDifferences,
  draftIsRetained,
  draftOf,
  draftRecordFor,
  iterationDraftKeyOf,
  iterationStatusOf,
  lockDeadline,
  releasedFields,
  requireAttemptBase,
  requireAttemptHolder,
  requireBaseVersion,
  requireCandidateChoice,
  requireLiveAttempt,
  requirePausableAttempt,
  requirePending,
  retainUntil,
  stateAfterExpiry,
  type IterationPolicy,
} from './iteration.ts'
import { boardRemoteConfigFromEnv } from './remote-port.ts'
import { createBoardRemoteAdapter } from './remote-adapter.ts'
import {
  REMINDER_COMMAND,
  reminderBlockOf,
  reminderEventDataOf,
  reminderInstantOf,
  reminderProjectionOf,
} from './reminder.ts'
import {
  workspaceBatchDenial,
  workspaceBatchRefusal,
  workspaceBatchStatusOf,
  workspaceBatchSummary,
  workspaceRowVerdictOf,
  type WorkspaceBatchRequest,
  type WorkspaceBatchResult,
  type WorkspaceBatchRow,
} from './workspace-batch.ts'
import {
  reviewItemViewOf,
  reviewRefusedRow,
  reviewRowOf,
  reviewTogetherModelOf,
  type ReviewDecisionInput,
  type ReviewDecisionResult,
  type ReviewRowExpectation,
  type ReviewSkipRecord,
  type ReviewTogetherModel,
  type ReviewTogetherRow,
} from './review-together.ts'
import {
  ENTRY_ORDER_ARTIFACT_TYPE,
  entryGestureKey,
  entryGestureRowKey,
  entryOriginOf,
  entrySourceOf,
  type BoardEntryResult,
  type CreateFromEntryInput,
  type EntrySource,
} from './create-from-entry.ts'
import {
  buildReassignMenu,
  reassignBlockOf,
  reassignChangeOf,
  type ReassignAgentView,
  type ReassignMenu,
  type ReassignOutcome,
} from './reassign.ts'
import type {
  BoardRemoteAdapter,
  BoardRemoteAdapterFactory,
  BoardRemoteConfig,
  BoardRemoteDivergence,
  BoardRemoteFieldDivergence,
  BoardRemoteMode,
} from './remote-port.ts'
import type { Domain, KvTable } from '@deepseek-ai/dsh-storage-domain'
import type {
  BoardActor,
  BoardAdminCloseInput,
  BoardAdminCloseResult,
  BoardApplyIterationInput,
  BoardApproveInput,
  BoardArtifact,
  BoardAssignment,
  BoardCandidate,
  BoardCancelIterationInput,
  BoardCheckFn,
  BoardCheckOptions,
  BoardCheckOutcome,
  BoardCheckReport,
  BoardCheckResult,
  BoardCheckSource,
  BoardCheckStatusEntry,
  BoardClassifierPort,
  BoardClassifierResult,
  BoardClassificationCacheEntry,
  BoardColumn,
  BoardCreateInput,
  BoardDataClass,
  BoardDiscardInput,
  BoardDispatchCode,
  BoardDispatchOutcome,
  BoardEditDraft,
  BoardEditValue,
  BoardEditsInput,
  BoardFxPort,
  BoardEffectAdapter,
  BoardEffectAdapterStatus,
  BoardEffectAlert,
  BoardEffectAlertKind,
  BoardEffectDispatch,
  BoardEffectEvent,
  BoardEffectExecution,
  BoardEffectInput,
  BoardEffectOutcome,
  BoardEffectReservation,
  BoardEffectResult,
  BoardEffectRevalidation,
  BoardEffectStatus,
  BoardEvent,
  BoardExecutionInput,
  BoardFieldOriginEntry,
  BoardInstructionOutcome,
  BoardIterateInput,
  BoardIterateWithEditsInput,
  BoardIterationDraft,
  BoardIterationContext,
  BoardIterationChat,
  BoardIterationDraftInput,
  BoardIterationDraftOutcome,
  BoardIterationLockInput,
  BoardIterationResult,
  BoardIterationStatus,
  BoardListFilter,
  BoardOrphanRecovery,
  BoardOutboxMessage,
  BoardOutboxStatus,
  BoardPauseIterationInput,
  BoardReconcileInput,
  BoardRecoverDraftInput,
  BoardRecoverDraftResult,
  BoardResumeIterationInput,
  BoardResumeIterationResult,
  BoardRetryInput,
  BoardRekeyEntry,
  BoardRekeyPlan,
  BoardRekeyPlanEntry,
  BoardRekeyReport,
  BoardRevertInput,
  BoardSeverity,
  BoardBulkApproveInput,
  BoardBulkApproveResult,
  BoardBulkRejection,
  BoardShadowEvaluation,
  BoardShadowReport,
  BoardSeverityDecision,
  BoardState,
  BoardStatus,
  BoardSubmitInput,
  BoardSubmitRequest,
  BoardTransferredDraft,
  BoardView,
  BoardViewFilters,
  BoardWriter,
  FaberLoomBoardItem,
  FaberLoomBoardItemId,
} from './types.ts'

export type * from './types.ts'
export type * from './approval.ts'
export * from './operations.ts'
export {
  APPROVAL_EFFECTS_KEY, DECISION_READS_KEY, approvalFingerprint, approvalItemOf, buildApprovalPreview, declaresApproval, effectsOf, readsOf,
} from './approval.ts'
export * from './router.ts'
export * from './keys.ts'
export * from './autonomy-outcomes.ts'
export * from './checks.ts'
export * from './projection.ts'
export * from './classify.ts'
export * from './order.ts'
export * from './priority.ts'
export * from './iteration.ts'
export * from './effects.ts'
export * from './remote-port.ts'
export * from './proposal.ts'
export * from './reassign.ts'
export * from './reminder.ts'
export * from './workspace-batch.ts'
export * from './review-together.ts'
export * from './create-from-entry.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomBoard: FaberLoomBoard
  }
}

/** Board configuration accepted by the plugin row. */
export interface Config {
  /** Maximum inline audit events kept per item. */
  readonly eventCap?: number
  /**
   * Minimum classifier confidence accepted as a severity. A proposal below it
   * leaves the item unclassified; the signed pilot value is 0.80 (D-08).
   */
  readonly classifierConfidenceThreshold?: number
  /**
   * Seconds a client waits between iteration lock renewals. D-09 signs 30; the
   * board exposes it so the panel schedules from one value.
   */
  readonly iterationRenewalSeconds?: number
  /** Seconds an iteration attempt lives without activity. D-09 signs 15 minutes. */
  readonly iterationLockSeconds?: number
  /** Days an iteration draft stays recoverable. D-09 signs 30. */
  readonly iterationDraftRetentionDays?: number
  /**
   * Applied iteration rounds after which the panel suggests rewriting or
   * discarding. D-10 signs 5; the counter only suggests and never blocks.
   */
  readonly iterationRoundLimit?: number
  /**
   * Reversal window per action type, in milliseconds (D-12). The signed values
   * are 15 minutes for `mail.send` and none for money, inventory, and shipments;
   * a deployment maps `FABERLOOM_REVERSAL_WINDOW_MS` onto this field for mail.
   */
  readonly effectReversalWindowMs?: Record<string, number>
  /**
   * Action types an acceptance may name. D-12 signs the three defaults, so a
   * deployment extends the list instead of letting `Mail Send` and `mail.send`
   * become two effects; an unlisted type is refused with `EFFECT_ACTION_UNKNOWN`.
   */
  readonly effectActionTypes?: readonly string[]
  /** Days a settled effect record stays stored before `pruneEffects` may delete it. */
  readonly effectRetentionDays?: number
  /** Milliseconds one dispatch attempt may take before the outcome is `DESCONOCIDO`. */
  readonly effectDispatchTimeoutMs?: number
  /**
   * Milliseconds a `RESERVADA` row may sit unreachable before
   * `recoverOrphanedReservations` releases it. It must outlast the three writes
   * one acceptance makes, so a row younger than the lease is never swept.
   */
  readonly effectReservationLeaseMs?: number
  /**
   * Milliseconds between outbox sweeps. Zero keeps the consumer idle, which is
   * what a deployment with no effect adapter wants; the acceptance still records
   * its intention and an operator can dispatch it by hand.
   */
  readonly effectDispatchIntervalMs?: number
  /** Milliseconds a refused dispatch waits before the consumer retries it. */
  readonly effectDispatchBackoffMs?: number
  /** Milliseconds the classifier port may take before its answer is a timeout (W-37). */
  readonly classifierTimeoutMs?: number
  /**
   * Whether `approveBulk` is offered. D-11 keeps the batch outside the pilot;
   * a deployment enables it explicitly when volume justifies it.
   */
  readonly bulkApprovalEnabled?: boolean
  /**
   * Milliseconds between live classification sweeps. Zero keeps the sweep idle;
   * a deployment sets it so the agent reapplies human corrections and picks up
   * items without priority while nobody is looking at them.
   */
  readonly reclassifyIntervalMs?: number
  /** Items one sweep classifies before it stops, so a large backlog stays bounded. */
  readonly reclassifyBatchSize?: number
  /**
   * Whether an acceptance of a protected action type needs a CEO signature
   * (W-16). The default keeps the obligation; a deployment that does not
   * require signatures turns it off here instead of hiding the refusal in the UI.
   * Every acceptance records the outcome in its audit event, so an exempt
   * deployment stays visible instead of silently skipping the gate.
   */
  readonly ceoSignatureRequired?: boolean
  /**
   * Action types the deployment exempts from the CEO signature while
   * `ceoSignatureRequired` stays true (A-35). The exemption is per action type
   * and recorded in the audit: a deployment that only trusts `mail.send` does
   * not need to switch the gate off for money, inventory, or shipments.
   */
  readonly ceoSignatureExemptActionTypes?: readonly string[]
  /**
   * Decision deadline per severity, in milliseconds from creation (A-44). The
   * pilot signs four hours for CRITICAL, one day for HIGH, three for MEDIUM,
   * and one week for LOW; a deployment recalibrates them with data.
   */
  readonly slaBySeverityMs?: Readonly<Record<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL', number>>
  /**
   * Whether reads and writes stay local, are compared with the central board,
   * or move to it. The default is `off`, so a deployment that says nothing
   * keeps every request inside the process. `shadow` compares `list` and `get`
   * with the remote and reports what diverges, returning the local answer and
   * writing nothing remote; `on` delegates reads and the six write commands to
   * the remote and refuses with `REMOTE_UNAVAILABLE` instead of falling back.
   *
   * The adapter itself is mounted with {@link FaberLoomBoard.useRemote}, because
   * a transport is a capability and not a configuration value. A deployment
   * maps `FABERLOOM_BOARD_REMOTE`, `FABERLOOM_BOARD_REMOTE_URL`,
   * `FABERLOOM_BOARD_REMOTE_TOKEN`, and `FABERLOOM_BOARD_REMOTE_TOKEN_FILE` onto
   * these fields when it configures the board from the environment; an explicit
   * `remote` object wins. Naming the token file alone is enough: its contents
   * seed the adapter and every later request re-reads the file.
   */
  readonly remote?: BoardRemoteConfig
}

/** Validated board configuration. */
export const Config = z.object({
  eventCap: z.number().int().positive().default(200),
  classifierConfidenceThreshold: z.number().min(0).max(1).default(0.8),
  iterationRenewalSeconds: z.number().int().positive().default(30),
  iterationLockSeconds: z.number().int().positive().default(900),
  iterationDraftRetentionDays: z.number().int().positive().default(30),
  iterationRoundLimit: z.number().int().positive().default(5),
  effectReversalWindowMs: z.record(z.string(), z.number().int().min(0)).default({ 'mail.send': 900_000 }),
  effectActionTypes: z.array(z.string().min(1)).default(['mail.send', 'inventory.reserve', 'shipment.create']),
  effectRetentionDays: z.number().int().positive().default(90),
  effectDispatchTimeoutMs: z.number().int().positive().default(30_000),
  effectReservationLeaseMs: z.number().int().positive().default(300_000),
  effectDispatchIntervalMs: z.number().int().min(0).default(0),
  effectDispatchBackoffMs: z.number().int().positive().default(60_000),
  classifierTimeoutMs: z.number().int().positive().default(3_000),
  /**
   * Whether `approveBulk` is offered. D-11 keeps the batch outside the pilot, so
   * the default is false; W-15's behavior is implemented and tested behind it.
   */
  bulkApprovalEnabled: z.boolean().default(false),
  reclassifyIntervalMs: z.number().int().min(0).default(0),
  reclassifyBatchSize: z.number().int().positive().default(25),
  ceoSignatureRequired: z.boolean().default(true),
  ceoSignatureExemptActionTypes: z.array(z.string().min(1)).default([]),
  /**
   * Time from creation to the decision deadline per severity (A-44). The pilot
   * signs four hours for CRITICAL, one day for HIGH, three for MEDIUM, and one
   * week for LOW; a deployment recalibrates them with data.
   */
  slaBySeverityMs: z.record(
    z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    z.number().int().positive(),
  ).default({
    CRITICAL: 4 * 3_600_000,
    HIGH: 24 * 3_600_000,
    MEDIUM: 72 * 3_600_000,
    LOW: 168 * 3_600_000,
  }),
  /**
   * Remote-board routing. `off` keeps every read and write local; `shadow`
   * compares `list`/`get` with the remote and reports divergences; `on` reads
   * the remote row, runs the local state machine and controls, and persists the
   * resulting record. The adapter is mounted separately with `useRemote`,
   * because a transport is not a YAML value.
   */
  remote: z.object({
    mode: z.enum(['off', 'shadow', 'on']).default('off'),
    /** Base URL of the central board API, without the `/board` prefix. */
    baseUrl: z.string().min(1).optional(),
    /** Bearer credential the adapter sends; the board never logs it. */
    token: z.string().min(1).optional(),
    /** Entity this process selects among the actor's entities. */
    tenant: z.string().min(1).optional(),
    /** File the gateway rewrites with a fresh token; read before every request. */
    tokenFile: z.string().min(1).optional(),
  }).optional(),
})

/** Discard reasons signed in the specification. */
export const DISCARD_REASONS = [
  'CLIENTE_CANCELO', 'DUPLICADO', 'ERROR_ORIGEN', 'NO_CORRESPONDE', 'RESUELTO_FUERA', 'OTRA',
] as const

const TERMINAL: readonly BoardState[] = ['APROBADO', 'EJECUTADO', 'DESCARTADO', 'SUSTITUIDO']

/**
 * The catalog the reassign gesture reads, structurally. A deployment without
 * the agents service still reassigns: there is no definition to check.
 */
interface AgentCatalogView {
  listAgents(): Promise<readonly ReassignAgentView[]>
}
/** Identity the outbox consumer writes into the audit and the alerts. */
const EFFECT_CONSUMER = 'faberloom-effect-consumer'
/**
 * States that accept a new artifact as a candidate instead of being replaced
 * (W-03, W-40, W-55, W-76). `DESCONOCIDO` belongs here: the effect may already
 * have happened, so the item must stay traceable.
 */
const NOT_SUBSTITUTABLE: readonly BoardState[] = ['ITERANDO', 'EJECUCION_PENDIENTE', 'DESCONOCIDO', 'SUSPENDIDO']

/** Reference kinds the board records a tenant claim for. */
type ReferenceKind = 'run' | 'execution' | 'account'

/** References one create or submit carries, as the caller supplied them. */
interface BoardReferences {
  readonly spaceId?: string | undefined
  readonly runId?: string | undefined
  readonly executionId?: string | undefined
  readonly accountRef?: string | undefined
}

/** One commercial source a Space declares. */
interface BoardSpaceSource {
  readonly kind: string
  readonly id: string
}

/** The Space fields the board reads to verify a tenant reference. */
interface BoardSpace {
  readonly companyId?: string | undefined
  readonly sources?: readonly BoardSpaceSource[] | undefined
}

/** The `faberloomSpaces` surface the board reads through `ctx.get`. */
interface BoardSpaces {
  get(actor: { id: string; companyId?: string | undefined; role: string; readOnly: boolean }, id: string): Promise<BoardSpace>
}

/**
 * The `faberloomSpaces` surface that can create a Space (F27). The board only
 * names the title and the inheritance switch; documents, members, and agent
 * permissions stay at their defaults because reading a mail decides none of
 * them.
 */
interface BoardSpacesWriter {
  create(
    actor: { id: string; companyId?: string | undefined; role: string; readOnly: boolean },
    input: {
      readonly title: string
      readonly parentId?: string | undefined
      readonly inheritContext?: boolean | undefined
    },
  ): Promise<{ readonly id: string }>
}

/**
 * The `faberloomAccess` surface the board reads through `ctx.get` (T5.7). The
 * board declares the obligation W-16 puts on an acceptance and lets the access
 * service decide which action types are protected and whether a signature covers
 * one; a refusal propagates unchanged.
 */
interface BoardAccess {
  requireSignature(
    actor: { id: string; companyId?: string | undefined },
    actionType: string,
  ): Promise<unknown>
}

/** One registered check implementation and the source port it reads. */
interface RegisteredCheck {
  /** The implementation. */
  readonly fn: BoardCheckFn
  /** Source port the registration supplied, or undefined when it supplied none. */
  readonly source: BoardCheckSource | undefined
}

/**
 * The identity of one accepted effect, resolved from the item and the caller's
 * input: the five signed components, the key they hash to, and the execution
 * identity that owns the reservation.
 */
interface ResolvedEffect extends EffectIdentity {
  /** The signed effect key. */
  readonly effectKey: string
  /** Execution that owns the reservation. */
  readonly executionId: string
  /** Idempotency key the destination receives. */
  readonly idempotencyKey: string
  /** Explicit authorization recorded with the acceptance, or null. */
  readonly authorization: string | null
}

/** The revision one edit produces, before it is appended to the item. */
interface BoardEdit {
  /** Version of the new revision. */
  readonly version: number
  /** The revision record to append. */
  readonly revision: BoardItemRecord['revisions'][number]
  /** Editable content the revision fixes. */
  readonly content: Record<string, unknown>
  /** Origins to persist with the revision. */
  readonly fieldOrigins: BoardFieldOriginEntry[]
  /** Hash that binds the content the caller reviewed. */
  readonly artifactHash: string
}

/**
 * Audit detail of one command: a literal record, nothing, or a callback over the
 * record at its queue slot and the transformed one. The callback exists so an
 * iteration event names the generation and draft the commit actually wrote.
 */
type MutateData =
  | Record<string, unknown>
  | null
  | ((current: BoardItemRecord, next: BoardItemRecord) => Record<string, unknown> | null)

const LEGACY_STATE: Record<BoardStatus, BoardState> = {
  in_progress: 'PENDIENTE_CRITERIO',
  waiting_data: 'PENDIENTE_CRITERIO',
  waiting_approval: 'PENDIENTE_CRITERIO',
  approved: 'APROBADO',
  completed: 'EJECUTADO',
  failed: 'ERROR_RECUPERABLE',
  reopened: 'PENDIENTE_CRITERIO',
  needs_review: 'PENDIENTE_CRITERIO',
}

/** Cap on the incident key a caller may send; the key lives in a durable row. */
const MAX_INCIDENT_KEY = 200

/** Cap on the incident reason a caller may send; the text reaches the notice. */
const MAX_INCIDENT_REASON = 2_000

/** Cap on the suspension history one item keeps; the latest incidents survive. */
const MAX_INCIDENT_HISTORY = 50

/**
 * The persisted state, falling back to the legacy status for old records. An
 * attempt whose lock deadline passed already ended, so the item reads as
 * `PENDIENTE_CRITERIO` (W-44); the expiry is derived, never written by a read.
 *
 * A recorded incident owns the state: while `incidentKey` and `suspendedAt` are
 * both present the item reads `SUSPENDIDO`, so a command that writes another
 * state cannot release a suspended item by accident (W1.6). Only a write that
 * clears both fields ends the suspension.
 */
function stateOf(record: BoardItemRecord): BoardState {
  if (record.incidentKey !== null && record.suspendedAt !== null) return 'SUSPENDIDO'
  const state = (record.state as BoardState | null) ?? LEGACY_STATE[record.status]
  return stateAfterExpiry(state, record, new Date())
}

/** The visible column, derived from the state. */
function columnOf(state: BoardState): BoardColumn {
  switch (state) {
    case 'PENDIENTE_CRITERIO':
    case 'ITERANDO':
      return 'TU_CRITERIO'
    case 'ESPERANDO_OTRO':
      return 'ESPERANDO_CRITERIO'
    case 'DELEGADO_EN_VENTANA':
    case 'EJECUCION_PENDIENTE':
      return 'DELEGADO'
    case 'ERROR_RECUPERABLE':
    case 'ERROR_SIN_SALIDA':
    case 'DESCONOCIDO':
      return 'ERROR_ACCIONABLE'
    case 'SUSPENDIDO':
      // A suspended item waits for a human to read the incident, so it stays in
      // the actionable column instead of disappearing into the closed one.
      return 'ERROR_ACCIONABLE'
    case 'APROBADO':
    case 'EJECUTADO':
    case 'DESCARTADO':
    case 'SUSTITUIDO':
      return 'CERRADO'
    default:
      return 'TU_CRITERIO'
  }
}

/** A stable hash of one artifact payload. */
function hashOf(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

/** Require at least one real evidence reference. */
function requireEvidence(evidence: readonly string[] | undefined): string[] {
  const list = evidence !== undefined ? [...evidence].filter(entry => entry.trim().length > 0) : []
  if (list.length === 0) throw new Error('faberloom: NO_EVIDENCE — a prepared result requires real evidence')
  return list
}

/**
 * The opaque references one command carries, skipping empty values.
 * @param refs - the references the caller supplied.
 * @returns kind and value pairs.
 */
function opaqueReferences(refs: BoardReferences): [ReferenceKind, string][] {
  const pairs: [ReferenceKind, string | undefined][] = [
    ['run', refs.runId],
    ['execution', refs.executionId],
    ['account', refs.accountRef],
  ]
  return pairs.filter((pair): pair is [ReferenceKind, string] => pair[1] !== undefined && pair[1].trim().length > 0)
}

/** One durable reservation, as the panel reads it. */
function toReservation(record: EffectReservationRecord): BoardEffectReservation {
  return { ...record }
}

/** One durable outbox message, as the panel reads it. */
function toMessage(record: EffectOutboxRecord): BoardOutboxMessage {
  return { ...record }
}

/** One durable alert, as the panel reads it. */
function toAlert(record: EffectAlertRecord): BoardEffectAlert {
  return { ...record }
}

/** A consumer attempt that emitted nothing. */
function refusal(code: BoardDispatchCode, item: FaberLoomBoardItem | null, detail: string | null): BoardDispatchOutcome {
  return { dispatched: false, code, item, outcome: null, detail }
}

/** The stable code of one board refusal, or `UNKNOWN` for an unexpected error. */
function errorCodeOf(error: unknown): string {
  const match = /^faberloom: ([A-Z0-9_]+)/u.exec(error instanceof Error ? error.message : String(error))
  return match?.[1] ?? 'UNKNOWN'
}

/** The operator detail of one refusal. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Whether a read failed because the row does not exist. The adapter reports a
 * gateway `NOT_FOUND` as a typed error whose code is on the cause, so a missing
 * item is told apart from a transport failure that must not be swallowed.
 * @param error - the thrown value.
 * @returns true when the item is absent in the remote store.
 */
function isNotFoundError(error: unknown): boolean {
  if (error instanceof Error && error.message.startsWith('faberloom: NOT_FOUND')) return true
  const cause = error instanceof Error ? error.cause : undefined
  return typeof cause === 'object' && cause !== null && (cause as { code?: unknown }).code === 'NOT_FOUND'
}

/**
 * Compare one shadow answer with the human label. A confidence below the floor
 * is an abstention, not a disagreement; a failed answer is an error, not a match.
 * @param item - the item whose severity the human confirmed.
 * @param result - what the shadow evaluator answered.
 * @param modelVersion - the shadow model identity.
 * @param threshold - the board's confidence floor.
 * @returns the evaluation to store.
 */
function shadowEvaluationOf(
  item: FaberLoomBoardItem,
  result: BoardClassifierResult,
  modelVersion: string,
  threshold: number,
): BoardShadowEvaluation {
  const base = {
    itemId: item.id,
    humanSeverity: item.severity as BoardSeverity,
    shadowSeverity: null,
    modelVersion,
    at: new Date().toISOString(),
  }
  if (result.status === 'timeout') return { ...base, status: 'timeout' }
  if (result.status === 'invalid') return { ...base, status: 'invalid' }
  if (result.confidence < threshold) return { ...base, status: 'abstained' }
  return {
    ...base,
    shadowSeverity: result.severity,
    status: result.severity === item.severity ? 'matched' : 'mismatched',
  }
}

/** Stable key of one severity lesson: tenant, artifact type, and account. */
function severityLessonKey(companyId: string | null, artifactType: string, accountRef: string | null): string {
  return [companyId ?? 'sin-empresa', artifactType, accountRef ?? 'sin-cuenta'].join('\u0000')
}

/**
 * The questions the classifier left open. A confident answer leaves none; a
 * failure, a low confidence, or no answer at all becomes one visible doubt the
 * panel shows next to the item, so the human knows what the agent could not
 * decide instead of reading a bare severity token.
 * @param result - the classifier answer, or undefined when no port was mounted.
 * @param decision - what the rules and the answer resolved.
 * @param threshold - the confidence floor the deployment accepts.
 * @returns the doubts to record on the item.
 */
function doubtsOf(
  result: BoardClassifierResult | undefined,
  decision: BoardSeverityDecision,
  threshold: number,
): readonly string[] {
  if (result?.status === 'timeout') {
    return ['El agente no respondió a tiempo; la prioridad salió de las reglas.']
  }
  if (result?.status === 'invalid') {
    return ['El agente no pudo justificar la prioridad; salió de las reglas.']
  }
  if (result?.status === 'classified' && result.confidence < threshold) {
    return [`El agente dudó (confianza ${result.confidence.toFixed(2)}); la prioridad salió de las reglas.`]
  }
  if (decision.severity === null) {
    return [result === undefined
      ? 'No hay regla ni agente para este tipo de artefacto; asigná una prioridad.'
      : 'El agente no pudo clasificar este tipo de artefacto; asigná una prioridad.']
  }
  return []
}

/** The fields one item declares: its summary, its artifact content, and its origins. */
function declaredItemFields(record: BoardItemRecord): readonly string[] {  const last = record.revisions[record.revisions.length - 1]
  return [...new Set([
    'summary',
    ...Object.keys(last?.content ?? {}),
    ...record.fieldOrigins.map(origin => origin.field),
  ])]
}

/** Map one durable record to the consumer-facing item. */

/** Storage key of one saved view, scoped to its owner. */
function viewKeyOf(ownerId: string, name: string): string {
  return `${ownerId}\u0000${name}`
}

/** Project one stored view into the surface the panel reads. */
function toView(record: BoardViewRecord): BoardView {
  return {
    name: record.name,
    filters: {
      spaceId: record.filters.spaceId,
      accountRef: record.filters.accountRef,
      assigneeId: record.filters.assigneeId,
      severity: record.filters.severity,
      due: record.filters.due === 'overdue' || record.filters.due === 'none' ? record.filters.due : 'all',
    },
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}
function toItem(id: FaberLoomBoardItemId, record: BoardItemRecord): FaberLoomBoardItem {
  const state = stateOf(record)
  const content = revisionContent(record.revisions[record.revisions.length - 1])
  const reminder = reminderProjectionOf(record)
  // The approval evidence stays internal: the public item already exposes the
  // decision through `state`, and the evidence names the approving actor.
  const { approvalEvidence: _approvalEvidence, suspendedFrom: _suspendedFrom, ...rest } = record
  return {
    id,
    ...rest,
    priorityAdjustment: record.priorityAdjustment ?? null,
    reminderAt: reminder.at,
    reminderConfirmed: reminder.confirmed,
    origin: record.origin ?? null,
    state,
    column: columnOf(state),
    content,
    fieldOrigins: fieldOriginsOf(content, record.fieldOrigins),
    events: eventsOf(record),
  }
}

/**
 * Narrow the stored event rows to the public event shape. A row written by an
 * older process carries plain strings for its states; the public event keeps the
 * closed `BoardState` union.
 * @param record - stored row whose events are read.
 * @returns the same events with their state fields narrowed.
 */
function eventsOf(record: BoardItemRecord): readonly BoardEvent[] {
  return record.events.map(event => ({
    ...event,
    fromState: event.fromState as BoardState | null,
    toState: event.toState as BoardState,
  }))
}

/**
 * Project one remote row back onto the stored record. The columns own the
 * fields they persist, so a row written by another process or migrated from the
 * old JSON storage parses here; `column` and `content` are projections, never
 * stored state.
 * @param item - item the adapter read.
 * @returns the record the local state machine validates and transforms.
 */
function fromRemoteItem(item: FaberLoomBoardItem): BoardItemRecord {
  const rest: Record<string, unknown> = { ...item }
  delete rest['column']
  delete rest['content']
  return boardItemRecord.parse({
    ...rest,
    ownerId: item.ownerId,
    spaceId: item.spaceId,
    title: item.title,
    businessKey: typeof item.businessKey === 'string' && item.businessKey.length > 0 ? item.businessKey : null,
    state: item.state,
    rowVersion: item.rowVersion,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  })
}

/**
 * Hash the proposal stored in one record: the last revision's content plus the
 * item title. A row written by this service validates; a row with missing or
 * extra content returns null and therefore conflicts on replay.
 * @param record - stored item.
 * @returns the content hash, or null when the row is not a proposal this service wrote.
 */
function storedProposalHash(record: BoardItemRecord): string | null {
  // The first revision is the proposal as received; a later saveEdits or
  // approval appends revisions and must not invalidate a client retry.
  const content = record.revisions[0]?.content
  if (content === null || content === undefined) return null
  try {
    return proposalContentHash(parseProposalInput({
      archivo: content['archivo'],
      versionBase: content['versionBase'],
      cambio: content['cambio'],
      motivo: content['motivo'],
      evidencia: content['evidencia'],
      claveCliente: content['claveCliente'],
      title: content['title'],
    }))
  } catch {
    // A row this parser cannot read is not a proposal this service wrote, so a
    // retry conflicts instead of treating it as an identical replay.
    return null
  }
}

/**
 * Reference tokens a legacy row may carry in its document or evidence. Only a
 * single distinct token counts: two different references mean the row mixes two
 * sources, and a human must say which one owns it.
 */
const SOURCE_REF_PATTERN = /\b(?:OC|PF|PED|EXP|COT)[-_ ]?\d{4,}(?:\s*[-_]\s*(?:19|20)\d{2})?\b/giu

/**
 * Propose the source reference of one legacy item from what it records (A-47).
 * A recorded `sourceRef` wins; then a token in `documentRef`; then a single
 * distinct token across the evidence. Nothing is derived from free text, so a
 * row without a recognizable reference is reported instead of invented.
 * @param record - stored item.
 * @returns the proposal and why the plan made it.
 */
function proposeSourceRef(record: BoardItemRecord): {
  readonly proposal: string | null
  readonly reason: BoardRekeyPlanEntry['reason']
} {
  const recorded = record.sourceRef?.trim() ?? ''
  if (recorded.length > 0) return { proposal: recorded, reason: 'recorded' }
  const last = record.revisions[record.revisions.length - 1]
  const document = (last?.documentRef ?? '').trim()
  const fromDocument = document.match(SOURCE_REF_PATTERN)?.[0]
  if (fromDocument !== undefined) return { proposal: fromDocument.toUpperCase(), reason: 'document' }
  const found = new Set<string>()
  for (const reference of last?.evidence ?? []) {
    for (const match of reference.match(SOURCE_REF_PATTERN) ?? []) found.add(match.toUpperCase())
  }
  if (found.size === 0) return { proposal: null, reason: 'missing' }
  if (found.size > 1) return { proposal: null, reason: 'ambiguous' }
  return { proposal: [...found][0] ?? null, reason: 'evidence' }
}

/** Roles that act across every company of the installation (A-58). */
const CROSS_TENANT_ROLES = new Set(['admin', 'superadmin', 'ceo'])

/**
 * Whether one actor may read and write every company. The console grants these
 * roles the whole installation; a company-scoped role stays inside its tenant.
 * @param actor - authenticated identity and role.
 * @returns true when the role crosses tenant boundaries.
 */
function actsAcrossTenants(actor: BoardActor): boolean {
  return actor.role !== undefined && CROSS_TENANT_ROLES.has(actor.role.toLowerCase())
}

/**
 * Read the bearer the deployment keeps on disk, when it configured no value.
 *
 * A Desktop installation signs in with the console and receives a board token
 * the gateway rewrites before it expires; naming only the file is what keeps
 * that installation signed in without editing configuration again each month.
 * An unreadable or empty file leaves the adapter unmounted, so the board stays
 * local instead of calling the central API without credentials.
 * @param file - path the gateway rewrites, when the deployment named one.
 * @returns the stored token, or undefined when absent, empty, or unreadable.
 */
function readBoardTokenFile(file: string | undefined): string | undefined {
  if (file === undefined) return undefined
  try {
    const value = readFileSync(file, 'utf8').trim()
    return value.length === 0 ? undefined : value
  } catch {
    // Sin archivo todavía (primera sesión) o ilegible: la cola sigue local.
    return undefined
  }
}

/**
 * The product board service: WorkLoom states, commands, audit, candidates, and
 * optimistic concurrency over one key-value aggregate per item.
 */
export class FaberLoomBoard extends Service {
  static inject = ['storageDomain']

  private domainPromise: Promise<Domain<typeof boardDomainSpec>> | undefined
  private operationsPromise: Promise<OperationLedger> | undefined
  private readonly eventCap: number
  private readonly confidenceThreshold: number
  private readonly iterationConfig: IterationPolicy
  private readonly effectConfig: EffectPolicy
  /** Milliseconds the classifier port may take before the answer counts as a timeout. */
  private readonly classifierTimeoutMs: number
  private readonly bulkApprovalEnabled: boolean
  /** Live classification sweep cadence; zero keeps it idle. */
  private readonly reclassifyIntervalMs: number
  /** Items one sweep classifies. */
  private readonly reclassifyBatchSize: number
  /** Whether a protected acceptance needs a CEO signature. */
  private readonly ceoSignatureRequired: boolean
  /** Action types exempted from the signature while the gate stays on (A-35). */
  private readonly ceoSignatureExemptActionTypes: ReadonlySet<string>
  /** Decision deadline per severity (A-44). */
  private readonly slaBySeverityMs: Readonly<Record<string, number>>
  /** Outbox sweep cadence; zero keeps the consumer idle. */
  private readonly dispatchIntervalMs: number
  /** How long a refused dispatch waits before the consumer retries it. */
  private readonly dispatchBackoffMs: number
  /** Action types this deployment accepts for an acceptance (D-12). */
  private readonly effectActionTypes: ReadonlySet<string>
  /** Where reads and writes go; `off` never calls a remote adapter. */
  private readonly remoteModeSetting: BoardRemoteMode
  /** Base URL handed to the adapter factory. */
  private readonly remoteBaseUrl: string | undefined
  /** Bearer credential handed to the adapter factory; never logged. */
  private readonly remoteToken: string | undefined
  /** File the gateway rewrites with a fresh token, when the deployment provides one. */
  private readonly remoteTokenFile: string | undefined
  /** Entity the process selected among the actor's entities, when the deployment names one. */
  private readonly remoteTenant: string | undefined
  /** Adapter factory mounted by the composition, and its memoized instance. */
  private remoteFactory: BoardRemoteAdapterFactory | undefined
  private remoteInstance: BoardRemoteAdapter | undefined
  /** Listeners a deployment mounts to watch shadow divergences. */
  private readonly divergenceListeners = new Set<(divergence: BoardRemoteDivergence) => void>()
  private readonly claims = new Map<string, Promise<unknown>>()
  /**
   * Registered check implementations, keyed by artifact type and check id. The
   * map is empty until an adapter mounts its controls, so a deployment without
   * adapters never runs a control it did not ask for; a declared control with
   * no entry refuses approval with `CHECK_UNAVAILABLE`.
   */
  private readonly checks = new Map<string, RegisteredCheck>()
  /**
   * Effect adapters, one per action type. The board owns no mail, inventory, or
   * shipment client: a deployment mounts the adapter from `ctx.effect`, and a
   * dispatch of an action type with no adapter is refused with
   * `EFFECT_NO_ADAPTER` instead of being silently dropped.
   */
  private readonly adapters = new Map<string, BoardEffectAdapter>()

  /**
   * @param ctx - Cordis context owning the service fiber.
   * @param config - inline audit cap, classifier threshold, iteration policy, and effect policy.
   */
  constructor(ctx: Context, config: Config = {}) {
    super(ctx, 'faberloomBoard')
    const resolved = Config.parse(config)
    const remote = resolved.remote ?? boardRemoteConfigFromEnv()
    this.remoteModeSetting = remote?.mode ?? 'off'
    this.remoteBaseUrl = remote?.baseUrl
    // A deployment that stays signed in with the console has no bearer to put
    // in the configuration: it writes the token into a file the gateway rewrites
    // before expiry. The file is the credential, so the first value seeds the
    // adapter and every later request re-reads the file (see `BoardRemote`).
    this.remoteToken = remote?.token ?? readBoardTokenFile(remote?.tokenFile)
    this.remoteTokenFile = remote?.tokenFile
    this.remoteTenant = remote?.tenant
    // A deployment that names a mode also mounts the HTTP adapter; `off` never
    // builds it, so the default path is byte-for-byte local.
    if (this.remoteModeSetting !== 'off' && this.remoteBaseUrl !== undefined && this.remoteToken !== undefined) {
      this.useRemote(settings => createBoardRemoteAdapter(settings))
    }
    this.eventCap = resolved.eventCap
    this.confidenceThreshold = resolved.classifierConfidenceThreshold
    this.iterationConfig = {
      renewalSeconds: resolved.iterationRenewalSeconds,
      lockSeconds: resolved.iterationLockSeconds,
      retentionDays: resolved.iterationDraftRetentionDays,
      roundLimit: resolved.iterationRoundLimit,
    }
    this.effectConfig = {
      actionTypes: [...resolved.effectActionTypes],
      reversalWindowMs: { ...resolved.effectReversalWindowMs },
      retentionDays: resolved.effectRetentionDays,
      dispatchTimeoutMs: resolved.effectDispatchTimeoutMs,
      reservationLeaseMs: resolved.effectReservationLeaseMs,
    }
    this.effectActionTypes = new Set(resolved.effectActionTypes)
    this.classifierTimeoutMs = resolved.classifierTimeoutMs
    this.bulkApprovalEnabled = resolved.bulkApprovalEnabled
    this.reclassifyIntervalMs = resolved.reclassifyIntervalMs
    this.reclassifyBatchSize = resolved.reclassifyBatchSize
    this.ceoSignatureRequired = resolved.ceoSignatureRequired
    this.ceoSignatureExemptActionTypes = new Set(resolved.ceoSignatureExemptActionTypes.map(value => value.trim()))
    this.slaBySeverityMs = { ...resolved.slaBySeverityMs }
    this.dispatchIntervalMs = resolved.effectDispatchIntervalMs
    this.dispatchBackoffMs = resolved.effectDispatchBackoffMs
    // F1.4: the board is the production provider of the autonomy outcome port.
    // A test or another composition that already provided one keeps its own.
    if (this.ctx.get('faberloomAutonomyOutcomes') === undefined) {
      this.ctx.provide('faberloomAutonomyOutcomes', {
        readOutcomes: async (query: {
          readonly tenantId: string
          readonly spaceId: string
          readonly agentId: string
          readonly actionType: string
          readonly routineId?: string | null
          readonly routineVersion?: number | null
          readonly itemId?: string
          readonly from?: string
          readonly until?: string
        }) => {
          const entries: { id: string; record: BoardItemRecord }[] = []
          for (const [id, record] of (await this.items()).entries()) entries.push({ id, record })
          return autonomyOutcomesOf(entries, query)
        },
      })
    }
    this.startEffectConsumer()
    this.startClassificationSweep()
  }

  /**
   * Run the outbox consumer on the configured cadence. The timer is part of the
   * service fiber, so disposing the plugin stops it; `unref` keeps a host that
   * forgot to dispose from being held open by it.
   */
  private startEffectConsumer(): void {
    if (this.dispatchIntervalMs === 0) return
    const timer: ReturnType<typeof setInterval> = setInterval(() => {
      void this.sweepEffects().catch((error: unknown) => {
        this.ctx.logger.warn(`faberloom: outbox sweep failed: ${error instanceof Error ? error.message : String(error)}`)
      })
    }, this.dispatchIntervalMs)
    if (typeof timer === 'object') timer.unref()
    this.ctx.effect(() => () => { clearInterval(timer) }, 'faberloom.boardEffectConsumer')
  }

  /**
   * Run the live classification sweep on the configured cadence. The timer
   * belongs to the service fiber, so disposing the plugin stops it, and `unref`
   * keeps a forgot-to-dispose host from being held open.
   */
  private startClassificationSweep(): void {
    if (this.reclassifyIntervalMs === 0) return
    const timer: ReturnType<typeof setInterval> = setInterval(() => {
      void this.sweepClassifications().catch((error: unknown) => {
        this.ctx.logger.warn(`faberloom: classification sweep failed: ${error instanceof Error ? error.message : String(error)}`)
      })
    }, this.reclassifyIntervalMs)
    if (typeof timer === 'object') timer.unref()
    this.ctx.effect(() => () => { clearInterval(timer) }, 'faberloom.classificationSweep')
  }

  // ── Remote board ────────────────────────────────────────────────────

  /**
   * Where this deployment reads and writes.
   * @returns `off`, `shadow`, or `on`.
   */
  remoteMode(): BoardRemoteMode {
    return this.remoteModeSetting
  }

  /**
   * Mount the remote adapter. The board calls the factory on the first remote
   * operation and keeps the instance until the registration is disposed. A
   * composition builds the adapter from the `/board` client in `remote.ts` (or
   * any other transport) and mounts it with
   * `ctx.effect(() => board.useRemote(createBoardAdapter), 'board.remote')`.
   *
   * Mounting an adapter in `off` mode is allowed and inert: the mode decides
   * whether the board ever calls it, which is what lets a deployment stage the
   * adapter before switching the flag.
   * @param factory - builds the adapter from the resolved base URL and token.
   * @returns the disposer that detaches this factory.
   */
  useRemote(factory: BoardRemoteAdapterFactory): () => void {
    this.remoteFactory = factory
    this.remoteInstance = undefined
    // El desmontaje limpia el adaptador vigente. La composición monta uno solo;
    // si un despliegue registrara dos, el último montaje es el que manda.
    return () => {
      this.remoteFactory = undefined
      this.remoteInstance = undefined
    }
  }

  /**
   * Subscribe to shadow divergences. `shadow` also writes every divergence to
   * the board logger; a deployment that needs an alert channel (a metrics
   * counter, an operator mailbox) mounts a listener here instead of parsing
   * logs. A listener that throws is reported and never interrupts the read.
   * @param listener - receives each divergence after the comparison.
   * @returns the disposer that removes this listener.
   */
  onRemoteDivergence(listener: (divergence: BoardRemoteDivergence) => void): () => void {
    this.divergenceListeners.add(listener)
    return () => { this.divergenceListeners.delete(listener) }
  }

  /**
   * The mounted adapter, built from the resolved settings on first use.
   * @returns the adapter.
   * @throws `REMOTE_UNAVAILABLE` when the mode needs a remote and no factory is mounted.
   */
  private remote(): BoardRemoteAdapter {
    if (this.remoteInstance !== undefined) return this.remoteInstance
    if (this.remoteFactory === undefined) {
      throw new Error('faberloom: REMOTE_UNAVAILABLE — no remote board adapter is mounted; mount a BoardRemoteAdapter with useRemote()')
    }
    this.remoteInstance = this.remoteFactory({
      baseUrl: this.remoteBaseUrl,
      token: this.remoteToken,
      tenant: this.remoteTenant,
      tokenFile: this.remoteTokenFile,
    })
    return this.remoteInstance
  }

  /**
   * Mirror one freshly created item into the central store when `on`. Failure
   * is not swallowed: a create that did not reach the remote would leave the
   * process believing in an item the shared Mesa does not have. A duplicate
   * means the row is already there (a replayed submit after the local claim was
   * restored), so the local answer is returned and the next list reconciles.
   * @param item - item the local state machine just committed.
   * @returns the remote item, or the local one when it was already mirrored.
   */
  private async mirrorCreate(item: FaberLoomBoardItem): Promise<FaberLoomBoardItem> {
    if (this.remoteModeSetting !== 'on') return item
    try {
      return await this.remoteCall('create', () => this.remote().create(undefined, item))
    } catch (error: unknown) {
      if (error instanceof Error && error.message.startsWith('faberloom: DUPLICATE')) {
        this.ctx.logger.warn(`faberloom: create ${item.businessKey ?? item.id} already exists in the central board`)
        return item
      }
      throw error
    }
  }

  /**
   * Run one remote operation in `on` mode. A refusal the adapter already
   * expressed with a stable `faberloom:` code propagates unchanged; anything
   * else is a transport failure and becomes `REMOTE_UNAVAILABLE`, so `on` never
   * silently answers from local storage.
   * @param operation - command name for the operator message.
   * @param call - the remote request.
   * @returns the remote answer.
   */
  private async remoteCall<T>(operation: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call()
    } catch (error) {
      if (error instanceof Error && /^faberloom: [A-Z0-9_]+/u.test(error.message)) throw error
      throw new Error(
        `faberloom: REMOTE_UNAVAILABLE — ${operation} failed on the remote board: ${messageOf(error)}`,
        { cause: error },
      )
    }
  }

  /**
   * Compare one local list with the remote answer and report what diverges.
   * A remote read that fails never fails the caller's read: shadow exists to
   * observe the migration, not to take the panel down with it.
   * @param actor - the reader both stores answer for.
   * @param filter - the same filters the local read applied.
   * @param local - the items local storage returned.
   */
  private async shadowCompare(
    actor: BoardActor,
    filter: { readonly status?: BoardStatus; readonly state?: BoardState; readonly spaceId?: string },
    local: readonly FaberLoomBoardItem[],
  ): Promise<void> {
    // A missing adapter is a misconfiguration, not a remote outage: it fails
    // loud so a deployment never believes it is comparing two stores.
    const remotePort = this.remote()
    let remote: FaberLoomBoardItem[]
    try {
      remote = await remotePort.list(actor, filter)
    } catch (error) {
      this.ctx.logger.warn(`faberloom: remote shadow list failed: ${messageOf(error)}`)
      return
    }
    this.reportDivergences(local, remote)
  }

  /**
   * Compare one local item with the remote row and report what diverges. A
   * remote `NOT_FOUND` is itself a divergence: the row exists on one side only.
   * @param actor - the reader both stores answer for.
   * @param id - item id.
   * @param local - the item local storage returned.
   */
  private async shadowCompareOne(actor: BoardActor, id: FaberLoomBoardItemId, local: FaberLoomBoardItem): Promise<void> {
    const remotePort = this.remote()
    try {
      this.reportDivergences([local], [await remotePort.get(actor, id)])
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('faberloom: NOT_FOUND')) {
        this.emitDivergence({
          itemId: id,
          fields: [{ field: 'id', local: id, remote: null }],
          at: new Date().toISOString(),
        })
        return
      }
      this.ctx.logger.warn(`faberloom: remote shadow get failed for ${id}: ${messageOf(error)}`)
    }
  }

  /**
   * Compare `id`, `state`, `rowVersion`, and `artifactHash` between two item
   * sets and emit one divergence per item that disagrees. Items are keyed by
   * id, so a row present on one side only reports presence through `id`.
   * @param local - items local storage returned.
   * @param remote - items the remote board returned.
   */
  private reportDivergences(
    local: readonly FaberLoomBoardItem[],
    remote: readonly FaberLoomBoardItem[],
  ): void {
    const remoteById = new Map(remote.map(item => [item.id as string, item]))
    const localById = new Map(local.map(item => [item.id as string, item]))
    const at = new Date().toISOString()
    for (const item of local) {
      const other = remoteById.get(item.id)
      if (other === undefined) {
        this.emitDivergence({ itemId: item.id, fields: [{ field: 'id', local: item.id, remote: null }], at })
        continue
      }
      const fields: BoardRemoteFieldDivergence[] = []
      if (item.state !== other.state) {
        fields.push({ field: 'state', local: item.state, remote: other.state })
      }
      if (item.rowVersion !== other.rowVersion) {
        fields.push({ field: 'rowVersion', local: item.rowVersion, remote: other.rowVersion })
      }
      if ((item.artifactHash ?? null) !== (other.artifactHash ?? null)) {
        fields.push({ field: 'artifactHash', local: item.artifactHash ?? null, remote: other.artifactHash ?? null })
      }
      if (fields.length > 0) this.emitDivergence({ itemId: item.id, fields, at })
    }
    for (const item of remote) {
      if (localById.has(item.id)) continue
      this.emitDivergence({ itemId: item.id, fields: [{ field: 'id', local: null, remote: item.id }], at })
    }
  }

  /**
   * Publish one divergence to the log and to every subscriber.
   * @param divergence - the difference to publish.
   */
  private emitDivergence(divergence: BoardRemoteDivergence): void {
    const detail = divergence.fields
      .map(field => `${field.field} local=${field.local === null ? 'none' : String(field.local)} remote=${field.remote === null ? 'none' : String(field.remote)}`)
      .join(', ')
    this.ctx.logger.warn(`faberloom: remote shadow divergence — item ${divergence.itemId}: ${detail}`)
    for (const listener of this.divergenceListeners) {
      try {
        listener(divergence)
      } catch (error) {
        this.ctx.logger.warn(`faberloom: remote divergence listener failed: ${messageOf(error)}`)
      }
    }
  }

  private domain(): Promise<Domain<typeof boardDomainSpec>> {
    this.domainPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(boardDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.boardDomainClose')
      return domain
    })()
    return this.domainPromise
  }

  /**
   * The operation ledger of ANATOMIA §9.3, durable in its own domain. The
   * board's item domain is not migrated: the ledger is a separate record set.
   * @returns the operation ledger.
   */
  async operationLedger(): Promise<OperationLedger> {
    this.operationsPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(operationsDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.boardOperationsClose')
      return new OperationLedger(
        new DurableOperationStore(domain.table('operations'), domain.table('aggregates')),
        undefined,
        undefined,
        message => this.ctx.logger.warn(message),
      )
    })()
    return this.operationsPromise
  }

  /**
   * The items table every command reads. A replicated or restored row whose
   * approval evidence does not match its current revision reads as pending here,
   * so no caller can act on an unverified approval by reading storage directly.
   * @returns the items table with verified approvals.
   */
  private async items(): Promise<KvTable<FaberLoomBoardItemId, BoardItemRecord>> {
    return verifiedItemsTable((await this.domain()).table('items'))
  }

  private async keys(): Promise<KvTable<string, BoardKeyRecord>> {
    return (await this.domain()).table('keys')
  }

  private async drafts(): Promise<KvTable<string, BoardDraftRecord>> {
    return (await this.domain()).table('drafts')
  }

  private async references(): Promise<KvTable<string, BoardReferenceRecord>> {
    return (await this.domain()).table('references')
  }

  private async iterationDrafts(): Promise<KvTable<string, BoardIterationDraftRecord>> {
    return (await this.domain()).table('iteration_drafts')
  }

  private async effectReservations(): Promise<KvTable<string, EffectReservationRecord>> {
    return (await this.domain()).table('effect_reservations')
  }

  private async effectMessages(): Promise<KvTable<string, EffectOutboxRecord>> {
    return (await this.domain()).table('effect_outbox')
  }

  private async effectAlerts(): Promise<KvTable<string, EffectAlertRecord>> {
    return (await this.domain()).table('effect_alerts')
  }

  private async effectEvents(): Promise<KvTable<string, EffectEventRecord>> {
    return (await this.domain()).table('effect_events')
  }

  /** The saved-view table of this domain. */
  private async views(): Promise<KvTable<string, BoardViewRecord>> {
    return (await this.domain()).table('views')
  }

  /** The iteration-chat attachments, keyed by session id. */
  private async iterationChats(): Promise<KvTable<string, IterationChatRecord>> {
    return (await this.domain()).table('iteration_chats')
  }

  /** The shadow evaluations that measure a classifier without deciding anything. */
  private async shadowEvaluations(): Promise<KvTable<string, ShadowEvaluationRecord>> {
    return (await this.domain()).table('severity_shadow')
  }

  /** The severity lessons a human has taught. */
  private async severityLearning(): Promise<KvTable<string, SeverityLearningRecord>> {
    return (await this.domain()).table('severity_learning')
  }

  /** The skips the together review recorded; a skip never writes the item (F09). */
  private async reviewResults(): Promise<KvTable<string, ReviewResultRecord>> {
    return (await this.domain()).table('review_results')
  }

  /** The gesture identities create-from-entry claims before writing (F27). */
  private async entryGestures(): Promise<KvTable<string, EntryGestureRecord>> {
    return (await this.domain()).table('entry_gestures')
  }

  private draftId(itemId: FaberLoomBoardItemId | string, userId: string): string {
    return `${itemId}:${userId}`
  }

  private keyId(companyId: string | null, kind: string, key: string): string {
    return `${companyId ?? 'sin-empresa'}:${kind}:${key}`
  }

  private referenceKey(companyId: string | null, kind: ReferenceKind, value: string): string {
    return `${companyId ?? 'sin-empresa'}:${kind}:${value}`
  }

  /**
   * Claim one key for an item before its record exists, so a crash leaves a
   * claim without an item rather than two live items on the same key. A claim
   * held by another non-terminal item is a duplicate.
   * @param companyId - the tenant that owns the key space.
   * @param kind - `idem` or `bkey`.
   * @param key - the caller's key.
   * @param itemId - the item the claim names.
   */
  private async claimKey(companyId: string | null, kind: string, key: string, itemId: string): Promise<void> {
    const claimed = (await this.keys()).get(this.keyId(companyId, kind, key))
    if (claimed !== undefined && claimed.itemId !== itemId) {
      const holder = (await this.items()).get(claimed.itemId as FaberLoomBoardItemId)
      if (holder !== undefined && !TERMINAL.includes(stateOf(holder))) {
        throw new Error('faberloom: DUPLICATE — the key already owns a non-terminal item')
      }
    }
    await (await this.keys()).put(this.keyId(companyId, kind, key), { itemId, kind, at: new Date().toISOString() })
  }

  private async release(companyId: string | null, kind: string, key: string | null): Promise<void> {
    if (key === null) return
    await (await this.keys()).delete(this.keyId(companyId, kind, key))
  }

  /**
   * Release a claim only when it still names this item. A failed proposal must
   * not delete the claim another live item wrote for the same key.
   * @param companyId - the tenant that owns the key space.
   * @param kind - `idem` or `bkey`.
   * @param key - the caller's key.
   * @param itemId - the item that must still own the claim.
   */
  private async releaseOwned(companyId: string | null, kind: string, key: string, itemId: string): Promise<void> {
    const table = await this.keys()
    const id = this.keyId(companyId, kind, key)
    if (table.get(id)?.itemId !== itemId) return
    await table.delete(id)
  }

  private async claimedItem(companyId: string | null, kind: string, key: string): Promise<FaberLoomBoardItemId | undefined> {
    const claim = (await this.keys()).get(this.keyId(companyId, kind, key))
    return claim === undefined ? undefined : claim.itemId as FaberLoomBoardItemId
  }

  /**
   * Refuse an item that names an object of another tenant (W-24). A Space is
   * resolved through the mounted Spaces service, which owns its tenant. The
   * board owns no run, execution, or account registry, so an opaque reference
   * is compared with the tenant that already stored it; a reference whose
   * tenant cannot be established is refused rather than stored.
   * @param actor - the acting identity.
   * @param companyId - the tenant the item will carry.
   * @param refs - the references the caller supplied.
   */
  private async verifyReferences(actor: BoardActor, companyId: string | null, refs: BoardReferences): Promise<void> {
    if (refs.spaceId !== undefined) await this.requireTenantSpace(actor, companyId, refs.spaceId, 'CROSS_TENANT_REFERENCE')
    for (const [kind, value] of opaqueReferences(refs)) {
      const claim = await this.referenceClaim(kind, value)
      if (claim !== undefined && claim.companyId !== companyId) {
        throw new Error(`faberloom: CROSS_TENANT_REFERENCE — the ${kind} reference belongs to another tenant`)
      }
    }
  }

  /** The claim already stored for one opaque reference, when any. */
  private async referenceClaim(kind: ReferenceKind, value: string): Promise<BoardReferenceRecord | undefined> {
    for (const [, record] of (await this.references()).entries()) {
      if (record.kind === kind && record.value === value) return record
    }
    return undefined
  }

  /**
   * Record the tenant of every opaque reference the item now stores.
   * @param companyId - the tenant the item carries.
   * @param itemId - the item that stored the references.
   * @param refs - the references the caller supplied.
   */
  private async claimReferences(companyId: string | null, itemId: string, refs: BoardReferences): Promise<void> {
    const table = await this.references()
    const at = new Date().toISOString()
    for (const [kind, value] of opaqueReferences(refs)) {
      const key = this.referenceKey(companyId, kind, value)
      if (table.get(key) !== undefined) continue
      await table.put(key, { companyId, kind, value, itemId, at })
    }
  }

  /**
   * Resolve one Space inside the actor's tenant. Without a mounted Spaces
   * service the reference cannot be verified, so it is refused.
   * @param actor - the acting identity.
   * @param companyId - the tenant the item carries.
   * @param spaceId - the referenced Space.
   * @param code - contract error code: a stored reference crosses tenants, a destination space is out of scope.
   * @returns the resolved Space.
   */
  private async requireTenantSpace(
    actor: BoardActor,
    companyId: string | null,
    spaceId: string,
    code: 'CROSS_TENANT_REFERENCE' | 'NO_ACCESS',
  ): Promise<BoardSpace> {
    const spaces = this.ctx.get('faberloomSpaces') as BoardSpaces | undefined
    if (spaces === undefined) {
      throw new Error(`faberloom: ${code} — no Spaces service can verify the space ${spaceId}`)
    }
    let space: BoardSpace
    try {
      space = await spaces.get({ id: actor.id, companyId: actor.companyId, role: 'client_b2b', readOnly: false }, spaceId)
    } catch (error) {
      throw new Error(`faberloom: ${code} — the space ${spaceId} is not readable by the actor`, { cause: error })
    }
    const spaceCompany = space.companyId ?? null
    if (spaceCompany !== null && spaceCompany !== companyId) {
      throw new Error(`faberloom: ${code} — the space ${spaceId} belongs to another tenant`)
    }
    return space
  }

  private async serial<T>(companyId: string | null, task: () => Promise<T>): Promise<T> {
    const id = companyId ?? 'sin-empresa'
    const previous = this.claims.get(id) ?? Promise.resolve()
    const run = previous.then(task, task)
    this.claims.set(id, run.catch(() => undefined))
    return run
  }

  // ── Checks (E12) ────────────────────────────────────────────────────

  /**
   * Register one check implementation for a declared control. The registry is
   * mounted from outside the board (ADR-003): an adapter calls this from
   * `ctx.effect`, exactly like the handlers package mounts its handlers.
   *
   * A pair the board does not declare is refused, so a typo in an artifact type
   * or a check id fails at load instead of silently never running. The class is
   * signed by D-8, and a registration that disagrees is refused.
   * @param artifactType - artifact type the check applies to.
   * @param checkId - declared check id.
   * @param fn - the implementation.
   * @param options - signed class and the source port the check reads.
   * @returns the disposer that removes this registration.
   */
  registerCheck(artifactType: string, checkId: string, fn: BoardCheckFn, options: BoardCheckOptions): () => void {
    const signed = checkClass(artifactType, checkId)
    if (signed === undefined) {
      throw new Error(`faberloom: CHECK_UNKNOWN — ${checkId} is not a declared control of ${artifactType}`)
    }
    if (signed !== options.class) {
      throw new Error(`faberloom: CHECK_CLASS_MISMATCH — ${checkId} is ${signed}, not ${options.class}`)
    }
    const key = checkKey(artifactType, checkId)
    const registration: RegisteredCheck = { fn, source: options.source }
    this.checks.set(key, registration)
    return () => {
      if (this.checks.get(key) === registration) this.checks.delete(key)
    }
  }

  /**
   * Which declared controls of one artifact type have an adapter.
   * @param artifactType - artifact type to inspect.
   * @returns the declared controls with their registration state.
   */
  checkStatus(artifactType: string): readonly BoardCheckStatusEntry[] {
    return declaredChecks(artifactType).map(definition => ({
      id: definition.id,
      class: definition.class,
      registered: this.checks.has(checkKey(artifactType, definition.id)),
    }))
  }

  /**
   * Run every declared control of one item without persisting anything. The
   * panel reads this for its verification zone; approval calls the same path
   * immediately before the transition, with no cache (W-50).
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the executed controls and the declared ones with no adapter.
   */
  async runChecks(actor: BoardActor, id: FaberLoomBoardItemId): Promise<BoardCheckReport> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    return await this.evaluateChecks(record, id)
  }

  /**
   * Execute the declared controls of one item against its current revision.
   * @param record - the stored item.
   * @param id - item id.
   * @returns the results and the declared controls with no adapter.
   */
  private async evaluateChecks(record: BoardItemRecord, id: FaberLoomBoardItemId): Promise<BoardCheckReport> {
    const item = toItem(id, record)
    const artifact = artifactOf(item)
    const outcomes: BoardCheckOutcome[] = []
    const missing: string[] = []
    for (const definition of declaredChecks(item.artifactType)) {
      const registration = this.checks.get(checkKey(item.artifactType, definition.id))
      if (registration === undefined) {
        missing.push(definition.id)
        continue
      }
      const result = await this.runCheck(registration, item, artifact)
      outcomes.push({ id: definition.id, class: definition.class, result })
    }
    return { checks: outcomes, missing }
  }

  /**
   * Run one check. A check that throws — a source timeout, a broken adapter, a
   * registration with no source port — reports `fail`, because an unavailable
   * source counts as a failed control and never as a skipped one (W-50, ADR-003).
   * @param registration - the implementation and its source port.
   * @param item - the item under review.
   * @param artifact - the exact revision under review.
   * @returns the control result.
   */
  private async runCheck(
    registration: RegisteredCheck,
    item: FaberLoomBoardItem,
    artifact: BoardArtifact,
  ): Promise<BoardCheckResult> {
    try {
      return await registration.fn({ item, artifact, source: registration.source })
    } catch (error) {
      return {
        status: 'fail',
        source: 'unavailable',
        sourceVersion: null,
        checkedAt: new Date().toISOString(),
        fields: [],
        reason: 'SOURCE_UNAVAILABLE',
        detail: error instanceof Error ? error.message : null,
      }
    }
  }

  /**
   * Refuse an approval the controls do not allow: a declared control with no
   * adapter, a blocking control in failure, or a confirmation control in
   * failure the caller did not confirm (D-01, D-02, W-49).
   * @param report - the fresh control report of the item.
   * @param confirmations - control ids the caller explicitly confirmed.
   */
  private requireChecksPassable(report: BoardCheckReport, confirmations: readonly string[]): void {
    if (report.missing.length > 0) {
      throw new Error(`faberloom: CHECK_UNAVAILABLE — no adapter registered for ${report.missing.join(', ')}`)
    }
    const blocked = report.checks.filter(outcome => outcome.class === 'bloqueante' && outcome.result.status === 'fail')
    if (blocked.length > 0) {
      const detail = blocked.map(outcome => `${outcome.id} ${outcome.result.reason ?? 'fail'}`).join(', ')
      throw new Error(`faberloom: BLOCKING_CHECK — ${detail}`)
    }
    const confirmed = new Set(confirmations)
    const pending = report.checks.filter(outcome => outcome.class === 'confirmacion'
      && outcome.result.status === 'fail'
      && !confirmed.has(outcome.id))
    if (pending.length > 0) {
      throw new Error(`faberloom: CHECK_CONFIRMATION_REQUIRED — confirm ${pending.map(outcome => outcome.id).join(', ')}`)
    }
  }

  /**
   * The audit detail of one approval: which controls ran, what they answered,
   * from which source and when, and which failures the human confirmed.
   * @param report - the control report the approval used.
   * @param confirmations - control ids the caller confirmed.
   * @returns the event detail, or null when the artifact type declares no control.
   */
  private checkEventData(report: BoardCheckReport, confirmations: readonly string[]): Record<string, unknown> | null {
    if (report.checks.length === 0) return null
    return {
      checksVersion: CHECKS_VERSION,
      checks: report.checks.map(outcome => ({
        id: outcome.id,
        class: outcome.class,
        status: outcome.result.status,
        reason: outcome.result.reason ?? null,
        source: outcome.result.source,
        sourceVersion: outcome.result.sourceVersion,
        checkedAt: outcome.result.checkedAt,
      })),
      confirmed: [...confirmations],
    }
  }

  /**
   * Refuse a write whose row token is not the current one.
   * @param current - the stored record.
   * @param expected - the token the caller read, or undefined when the command carries none.
   */
  private requireRowVersion(current: BoardItemRecord, expected: number | undefined): void {
    if (expected !== undefined && current.rowVersion !== expected) {
      throw new Error('faberloom: STALE_ROW — the item changed since it was read')
    }
  }

  /** The editable content of one record's current revision. */
  private contentOf(record: BoardItemRecord): Record<string, unknown> {
    return revisionContent(record.revisions[record.revisions.length - 1])
  }

  /**
   * The revision one edit produces: content merged over the current revision,
   * the hash that binds it, and the origins the edit invalidates.
   * @param current - the stored record.
   * @param changes - fields the caller wrote.
   * @returns the version, revision record, content, origins, and hash.
   */
  private editRevision(current: BoardItemRecord, changes: Record<string, unknown>): BoardEdit {
    const previous = current.revisions[current.revisions.length - 1]
    const content: Record<string, unknown> = { ...this.contentOf(current), ...changes }
    const summary = typeof content['summary'] === 'string' ? content['summary'] : previous?.summary ?? ''
    const evidence = previous?.evidence ?? []
    const version = current.version + 1
    return {
      version,
      content,
      fieldOrigins: mergeOrigins(current.fieldOrigins, Object.keys(changes)),
      artifactHash: hashOf({ summary, evidence, content }),
      revision: {
        version,
        summary,
        evidence: [...evidence],
        content,
        documentRef: previous?.documentRef ?? null,
        at: new Date().toISOString(),
      },
    }
  }

  private async requireItem(id: FaberLoomBoardItemId): Promise<BoardItemRecord> {
    // En `on` la fila autoritativa es la remota: leer la copia local validaría
    // una versión que otro usuario ya movió.
    if (this.remoteModeSetting === 'on') {
      return fromRemoteItem(await this.remoteCall('get', () => this.remote().get(undefined, id)))
    }
    const record = (await this.items()).get(id)
    if (record === undefined) throw new Error(`faberloom: NOT_FOUND — board item ${id} not found`)
    return record
  }

  /**
   * Read one item, or undefined when neither store has it. In `on` the Mesa is
   * the only authority: a missing or stale local backup says nothing about the
   * item, and the outbox consumer must not cancel an effect because the process
   * that holds the queue never wrote its copy.
   * @param id - item id.
   * @returns the record, or undefined when the item does not exist.
   */
  private async readItemRecord(id: FaberLoomBoardItemId): Promise<BoardItemRecord | undefined> {
    if (this.remoteModeSetting !== 'on') return (await this.items()).get(id)
    try {
      return fromRemoteItem(await this.remoteCall('get', () => this.remote().get(undefined, id)))
    } catch (error) {
      if (isNotFoundError(error)) return undefined
      throw error
    }
  }

  private event(input: {
    command: string
    actor: string
    fromState: BoardState | null
    toState: BoardState
    revision: number | null
    artifactHash: string | null
    reason?: string | null | undefined
    data?: Record<string, unknown> | null | undefined
  }): BoardEvent {
    return {
      id: randomUUID(),
      command: input.command,
      actor: input.actor,
      fromState: input.fromState,
      toState: input.toState,
      revision: input.revision,
      artifactHash: input.artifactHash,
      reason: input.reason ?? null,
      at: new Date().toISOString(),
      data: input.data ?? null,
    }
  }

  /**
   * Apply one command inside a single `update` transform: optimistic check,
   * state change, and appended event commit together. A `data` callback receives
   * the record at its queue slot and the transformed one, so an audit event
   * names the values the command actually wrote.
   *
   * Authorization stays in the caller: {@link mutate} derives it from the owner,
   * while an administrative close and the outbox consumer check a role or the
   * tenant before they commit.
   * @param id - item id.
   * @param command - audit command name.
   * @param actorId - identity the audit event names.
   * @param transform - the transition, re-validated at its queue slot.
   * @param options - expected row token, reason, and audit detail.
   * @returns the item after the commit.
   */
  private async commitItem(
    id: FaberLoomBoardItemId,
    command: string,
    actorId: string,
    transform: (current: BoardItemRecord) => BoardItemRecord,
    options: {
      expectedRowVersion?: number | undefined
      reason?: string | null | undefined
      data?: MutateData
    } = {},
  ): Promise<FaberLoomBoardItem> {
    if (this.remoteModeSetting === 'on') {
      const current = await this.requireItem(id)
      const next = this.applyCommand(current, command, actorId, transform, options)
      const item = await this.remoteCall(command, () => this.remote().commit(undefined, id, {
        expectedRowVersion: current.rowVersion,
        command,
        record: toItem(id, next),
      }))
      // La fila remota manda. El respaldo local recibe el mismo registro para
      // que los flujos operativos que leen SQLite (auditoría de acceso, outbox)
      // vean el estado vigente; un fallo del respaldo no revierte el commit.
      try {
        await (await this.items()).put(id, fromRemoteItem(item))
      } catch (error: unknown) {
        this.ctx.logger.warn(`faberloom: local backup of ${id} failed: ${messageOf(error)}`)
      }
      return item
    }
    const table = await this.items()
    let next: BoardItemRecord | undefined
    await table.update(id, (current) => {
      next = this.applyCommand(current, command, actorId, transform, options)
      return next
    })
    if (next === undefined) throw new Error(`faberloom: NOT_FOUND — board item ${id} disappeared during the command`)
    return toItem(id, next)
  }

  /**
   * Apply one command to one record: optimistic check, transition, and the
   * audit event with the token and timestamp the commit writes. Both stores
   * share it so `off` and `on` cannot drift.
   * @param current - record the caller read.
   * @param command - audit command name.
   * @param actorId - identity the audit event names.
   * @param transform - the transition.
   * @param options - expected row token, reason, and audit detail.
   * @returns the record to persist.
   */
  private applyCommand(
    current: BoardItemRecord,
    command: string,
    actorId: string,
    transform: (current: BoardItemRecord) => BoardItemRecord,
    options: {
      expectedRowVersion?: number | undefined
      reason?: string | null | undefined
      data?: MutateData
    },
  ): BoardItemRecord {
    this.requireRowVersion(current, options.expectedRowVersion)
    const candidate = transform(current)
    // A suspension owns the persisted state until a person releases it: any
    // command that would write another state is refused here, in the one step
    // both stores share. Releasing and re-suspending are the only exceptions.
    if (stateOf(current) === 'SUSPENDIDO'
      && command !== 'release_incident' && command !== 'suspend_incident'
      && candidate.state !== current.state) {
      throw new Error('faberloom: ITEM_SUSPENDED — release the incident before writing another state')
    }
    const event = this.event({
      command,
      actor: actorId,
      fromState: stateOf(current),
      toState: stateOf(candidate),
      revision: candidate.version,
      artifactHash: candidate.artifactHash,
      reason: options.reason,
      data: typeof options.data === 'function' ? options.data(current, candidate) : options.data,
    })
    return {
      ...candidate,
      rowVersion: current.rowVersion + 1,
      events: [...current.events, event].slice(-this.eventCap),
      updatedAt: event.at,
    }
  }

  /**
   * Apply one command on behalf of the item's owner: authorization, optimistic
   * check, state change, and the appended event commit in one `update`.
   */
  private async mutate(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    command: string,
    transform: (current: BoardItemRecord, actor: BoardActor) => BoardItemRecord,
    options: {
      expectedRowVersion?: number | undefined
      reason?: string | null | undefined
      data?: MutateData
    } = {},
  ): Promise<FaberLoomBoardItem> {
    const actor = this.actorOf(writer)
    return await this.commitItem(id, command, actor.id, (current) => {
      this.authorizeWrite(current, writer)
      return transform(current, actor)
    }, options)
  }

  /**
   * Convert an amount to USD at the rate the producer names, and keep the rate,
   * source, and date beside it (D-3). The board never invents a rate: an amount
   * in another currency without one is refused, so the queue never orders by a
   * converted value nobody can reproduce.
   * @param input - amount, currency, and the rate the producer used.
   * @returns the USD amount and the source to persist.
   */
  private async convertAmount(input: {
    valueAmount?: number | undefined
    valueCurrency?: string | undefined
    valueFxRate?: number | undefined
    valueFxSource?: string | undefined
    valueFxDate?: string | undefined
  }): Promise<{ usd: number | null; rate: number | null; source: string | null; date: string | null }> {
    if (input.valueAmount === undefined) return { usd: null, rate: null, source: null, date: null }
    const currency = input.valueCurrency?.trim().toUpperCase()
    if (currency === undefined || currency.length === 0) {
      throw new Error('faberloom: CURRENCY_REQUIRED — an amount needs the currency it is quoted in')
    }
    if (currency === 'USD') {
      return {
        usd: Math.round(input.valueAmount * 100) / 100,
        rate: 1,
        source: input.valueFxSource ?? 'identity',
        date: input.valueFxDate ?? new Date().toISOString().slice(0, 10),
      }
    }
    // The deployment may quote the rate itself (MWT ONE); the producer's rate
    // still wins, and an unquoted currency is refused instead of converted at
    // an invented value (D-3).
    let rate = input.valueFxRate
    let source = input.valueFxSource
    let date = input.valueFxDate
    if (rate === undefined) {
      const fx = this.ctx.get('faberloomBoardFx') as BoardFxPort | undefined
      const quote = fx === undefined ? undefined : await fx.usdRate(currency).catch(() => undefined)
      if (quote !== undefined) {
        rate = quote.rate
        source = quote.source
        date = quote.date
      }
    }
    if (rate === undefined || !Number.isFinite(rate) || rate <= 0) {
      throw new Error(
        `faberloom: FX_RATE_REQUIRED — ${currency} needs the MWT ONE rate that converts it to USD (D-3)`,
      )
    }
    if (source === undefined || source.trim().length === 0) {
      throw new Error('faberloom: FX_SOURCE_REQUIRED — the rate must name the source it came from (D-3)')
    }
    if (date === undefined || date.trim().length === 0) {
      throw new Error('faberloom: FX_DATE_REQUIRED — the rate must name the date it was quoted (D-3)')
    }
    return {
      usd: Math.round(input.valueAmount * rate * 100) / 100,
      rate,
      source,
      date,
    }
  }

  /**
   * Severity for an item whose run reported none: deterministic rules first,
   * then the classifier port, with the answer cached under the full §5.1 key.
   * Without a mounted port nothing resolves and the item stays unclassified
   * (W-37), which is why the board imports no model.
   * @param companyId - tenant that owns the item.
   * @param spaceId - space of the item, or null.
   * @param artifactType - type the rules match.
   * @param accountRef - account the rules match.
   * @param summary - text the classifier may read.
   * @param contentHash - artifact hash, part of the cache key.
   * @returns the severity to persist.
   */
  private async resolveEntrySeverity(
    companyId: string | null,
    spaceId: string | null,
    artifactType: string,
    accountRef: string | null,
    summary: string,
    contentHash: string,
    maySendSummary: boolean,
  ): Promise<BoardSeverityDecision & { readonly doubts: readonly string[] }> {
    // A human correction outranks the shipped rule: the next item of this type
    // and account starts from what the human taught.
    const lesson = (await this.severityLearning()).get(severityLessonKey(companyId, artifactType, accountRef))
    if (lesson !== undefined) {
      return { severity: lesson.severity as BoardSeverity, source: 'HUMAN', confidence: 1, doubts: [] }
    }
    const rules = resolveSeverity({ artifactType, accountRef }, { confidenceThreshold: this.confidenceThreshold })
    if (rules.severity !== null) return { ...rules, doubts: [] }
    // A provisional class permits no field to leave (D-05): the port still
    // receives the type, account, and hash, but an empty summary.
    const readable = maySendSummary ? summary : ''
    const classifier = this.ctx.get('faberloomBoardClassifier') as BoardClassifierPort | undefined
    const modelVersion = classifier?.modelVersion ?? ''
    const key = [
      companyId ?? 'sin-empresa', spaceId ?? 'sin-espacio', accountRef ?? 'sin-cuenta',
      artifactType, 'severity', contentHash, CLASSIFY_RULES_VERSION, DATA_CLASS_POLICY_VERSION,
      modelVersion.length === 0 ? 'sin-modelo' : modelVersion,
    ].join('\u0000')
    const table = (await this.domain()).table('classification_cache')
    const cached = table.get(key)
    if (cached !== undefined) {
      return {
        severity: cached.severity,
        source: cached.source,
        confidence: cached.confidence,
        doubts: cached.severity === null
          ? ['El agente no pudo clasificar este tipo de artefacto; asigná una prioridad.']
          : [],
      }
    }
    let result: BoardClassifierResult | undefined
    if (classifier !== undefined) {
      const controller = new AbortController()
      const timer = setTimeout(() => { controller.abort() }, this.classifierTimeoutMs)
      try {
        result = await classifier.classifySeverity(
          { artifactType, accountRef, contentHash, summary: readable },
          { signal: controller.signal, confidenceThreshold: this.confidenceThreshold },
        )
      } catch (error) {
        // A port that throws counts as a failure, not as a pass (W-37).
        result = controller.signal.aborted
          ? { status: 'timeout' }
          : { status: 'invalid', detail: error instanceof Error ? error.message : String(error) }
      } finally {
        clearTimeout(timer)
      }
    }
    const decision = resolveSeverity(
      { artifactType, accountRef },
      {
        confidenceThreshold: this.confidenceThreshold,
        ...result === undefined ? {} : { classifier: result },
      },
    )
    const entry: BoardClassificationCacheEntry = {
      key,
      field: 'severity',
      companyId,
      severity: decision.severity,
      source: decision.source,
      confidence: decision.confidence,
      at: new Date().toISOString(),
    }
    // A timeout or a pre-mount answer is not a classification: not caching it
    // lets the next submit ask again instead of pinning the item to null.
    if (modelVersion.length > 0 && result?.status !== 'timeout') {
      await table.put(key, entry).catch((error: unknown) => {
        this.ctx.logger.warn(`faberloom: classification cache write failed: ${String(error)}`)
      })
    }
    return { ...decision, doubts: doubtsOf(result, decision, this.confidenceThreshold) }
  }

  private async buildRecord(
    actor: BoardActor,
    input: BoardCreateInput & {
      runId?: string
      idempotencyKey?: string
      businessKey?: string
      sourceRef?: string | null
      state?: BoardState
      supersedesItemId?: string | null
      valueAmount?: number
      valueCurrency?: string
      valueFxRate?: number
      valueFxSource?: string
      valueFxDate?: string
      dueAt?: string
      severity?: BoardSeverity
      severityConfidence?: number
      assigneeId?: string
      actionType?: string
    },
  ): Promise<BoardItemRecord> {
    const now = new Date().toISOString()
    const evidence = requireEvidence(input.evidence)
    const content = input.content === undefined ? null : { ...input.content }
    const fieldOrigins = input.fieldOrigins === undefined ? [] : [...input.fieldOrigins]
    const artifactHash = hashOf({ summary: input.summary, evidence, content })
    // A caller that names no artifact type submitted a task: there is no
    // priced commitment behind it, and D-05 needs a deterministic type
    // before any field may leave for a provider.
    const artifactType = input.artifactType?.trim() || 'tarea'
    const accountRef = input.accountRef ?? null
    // The class is the server's: a caller describes the artifact, never its
    // sensitivity (D-05, D-07).
    const classification = classifyDataClass({ artifactType, accountRef })
    const fx = await this.convertAmount(input)
    // A run that reports a severity is measured against the confidence floor;
    // one that reports none falls to the deterministic rules and then, only if
    // a deployment mounted the port, to the classifier (W-37, W-51).
    const severity: BoardSeverityDecision & { readonly doubts?: readonly string[] } = input.severity === undefined
      ? await this.resolveEntrySeverity(
        input.companyId ?? actor.companyId ?? null,
        input.spaceId ?? null,
        artifactType,
        accountRef,
        input.summary,
        artifactHash,
        classification.permittedFields.includes('summary'),
      )
      : submittedSeverity(input.severity, input.severityConfidence ?? null, this.confidenceThreshold)
    return {
      ownerId: actor.id,
      companyId: input.companyId ?? actor.companyId ?? null,
      spaceId: input.spaceId ?? null,
      routineId: input.routineId ?? null,
      routineVersion: input.routineVersion ?? null,
      obligationId: input.obligationId ?? null,
      obligationResource: input.obligationResource ?? null,
      obligationPredicate: input.obligationPredicate ?? null,
      obligationEpisode: input.obligationEpisode ?? null,
      assigneeId: input.assigneeId ?? null,
      actionType: input.actionType?.trim() || 'mesa.decide',
      title: input.title,
      status: 'waiting_approval',
      state: input.state ?? 'PENDIENTE_CRITERIO',
      archivedAt: null,
      archivedReason: null,
      incidentKey: null,
      suspendedAt: null,
      suspensions: [],
      suspendedFrom: null,
      rowVersion: 1,
      severity: severity.severity,
      severitySource: severity.source,
      severityConfidence: severity.confidence,
      doubts: [...severity.doubts ?? []],
      reminderAt: null,
      reminderWrittenVersion: null,
      reminderBy: null,
      dueAt: input.dueAt ?? null,
      valueAmount: input.valueAmount ?? null,
      valueCurrency: input.valueCurrency ?? null,
      valueUsd: fx.usd,
      valueFxRate: fx.rate,
      valueFxSource: fx.source,
      valueFxDate: fx.date,
      dataClass: classification.dataClass,
      dataClassProvisional: classification.provisional,
      runId: input.runId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      businessKey: input.businessKey ?? null,
      sourceRef: input.sourceRef ?? null,
      origin: input.origin ?? null,
      supersedesItemId: input.supersedesItemId ?? null,
      artifactType,
      accountRef,
      artifactHash,
      fieldOrigins,
      pendingCandidate: null,
      events: [this.event({
        command: 'submit', actor: actor.id, fromState: null, toState: input.state ?? 'PENDIENTE_CRITERIO',
        revision: 1, artifactHash,
      })],
      discardReason: null,
      discardNote: null,
      iterationId: null,
      iterationDraftKey: null,
      iterationLockUntil: null,
      iterationLockGeneration: 0,
      iterationBaseVersion: null,
      iterationLockBy: null,
      iterationRoundCount: 0,
      version: 1,
      revisions: [{ version: 1, summary: input.summary, evidence, content, documentRef: input.documentRef ?? null, at: now }],
      approvedRevision: null,
      approvalEvidence: null,
      stale: false,
      staleReason: null,
      effects: [],
      reviews: [],
      executionId: input.executionId ?? null,
      effectKey: null,
      reversalDeadline: null,
      executionOutcome: null,
      createdAt: now,
      updatedAt: now,
    }
  }

  /**
   * Create one prepared item awaiting review; evidence is mandatory.
   * @param writer - the owning identity; a bare id is a legacy single-tenant actor.
   * @param input - title, summary, evidence, optional space, document, execution.
   * @returns the created item.
   */
  async create(writer: BoardWriter, input: BoardCreateInput): Promise<FaberLoomBoardItem> {
    const actor = this.actorOf(writer)
    if (!actsAcrossTenants(actor) && input.companyId !== undefined && input.companyId !== actor.companyId) {
      throw new Error('faberloom: NO_ACCESS — the item company is not the actor company')
    }
    const companyId = input.companyId ?? actor.companyId ?? null
    await this.verifyReferences(actor, companyId, {
      spaceId: input.spaceId,
      executionId: input.executionId,
      accountRef: input.accountRef,
    })
    const id = brandString<FaberLoomBoardItemId>(randomUUID())
    requireEvidence(input.evidence)
    // A manual item joins the canonical identity only when the caller names a
    // sourceRef. The deprecated `businessKey` is stored as given and does not
    // claim the canonical table; a keyed create checks and claims the key.
    const sourceRef = (input.sourceRef ?? '').trim()
    const legacyKey = (input.businessKey ?? '').trim()
    const keyed = sourceRef.length > 0
    const businessKey = keyed
      ? businessKeyOf({
        companyId,
        spaceId: input.spaceId ?? null,
        accountRef: input.accountRef ?? null,
        sourceRef,
        artifactType: input.artifactType?.trim() || 'tarea',
        obligationId: input.obligationId ?? null,
      })
      : legacyKey.length === 0 ? null : legacyKey
    const record = await this.buildRecord(actor, {
      ...input,
      ...sourceRef.length === 0 ? {} : { sourceRef },
      ...businessKey === null ? {} : { businessKey },
    })
    if (!keyed) {
      await (await this.items()).put(id, record)
      await this.claimReferences(companyId, id, { executionId: input.executionId, accountRef: input.accountRef })
      return await this.mirrorCreate(toItem(id, record))
    }
    const canonicalKey = businessKey as string
    return await this.serial(companyId, async () => {
      // The key is unique per tenant: a live item already holding it makes this
      // a duplicate, so one identity never has two live items (§2.1).
      const existing = await this.findNonTerminal(companyId, canonicalKey)
      if (existing !== undefined) {
        throw new Error('faberloom: DUPLICATE — the business key already owns a non-terminal item')
      }
      await this.claimKey(companyId, 'bkey', canonicalKey, id)
      try {
        await (await this.items()).put(id, record)
      } catch (error: unknown) {
        await this.release(companyId, 'bkey', canonicalKey)
        throw error
      }
      await this.claimReferences(companyId, id, { executionId: input.executionId, accountRef: input.accountRef })
      return await this.mirrorCreate(toItem(id, record))
    })
  }

  /**
   * Create one item from an Action Engine run. `runId`, `idempotencyKey`, and
   * `businessKey` are mandatory; a repeated key returns the existing item.
   * @param writer - the acting identity.
   * @param input - run identity, artifact identity, title, summary, and evidence.
   * @returns the created or deduplicated item.
   */
  async submit(writer: BoardWriter, input: BoardSubmitRequest): Promise<FaberLoomBoardItem> {
    const actor = this.actorOf(writer)
    if (input.runId.trim().length === 0) throw new Error('faberloom: NO_RUN — an item requires a run id')
    if (input.idempotencyKey.trim().length === 0) throw new Error('faberloom: NO_RUN — an item requires an idempotency key')
    if (input.companyId !== undefined && input.companyId !== actor.companyId) {
      throw new Error('faberloom: NO_ACCESS — the item company is not the actor company')
    }
    const companyId = input.companyId ?? actor.companyId ?? null
    requireEvidence(input.evidence)
    const sourceRef = sourceRefOf(input)
    const businessKey = businessKeyOf({
      companyId,
      spaceId: input.spaceId ?? null,
      accountRef: input.accountRef ?? null,
      sourceRef,
      artifactType: input.artifactType?.trim() || 'tarea',
      obligationId: input.obligationId ?? null,
    })
    const references: BoardReferences = {
      spaceId: input.spaceId,
      runId: input.runId,
      executionId: input.executionId,
      accountRef: input.accountRef,
    }
    await this.verifyReferences(actor, companyId, references)

    return await this.serial(companyId, async () => {
      const existingId = await this.claimedItem(companyId, 'idem', input.idempotencyKey)
      if (existingId !== undefined) {
        // An idempotency key is tenant-scoped, so a replay must still prove the
        // caller may read the item it would return.
        const existing = await this.requireItem(existingId)
        await this.authorizeRead(existing, actor)
        return toItem(existingId, existing)
      }

      const existing = await this.findNonTerminal(companyId, businessKey)
      let supersedes: string | null = null
      if (existing !== undefined) {
        // Uniqueness is per tenant, not per owner: another owner's live item on
        // the same key cannot be superseded by this actor.
        if (existing.record.ownerId !== actor.id) {
          throw new Error('faberloom: DUPLICATE — the business key already owns a non-terminal item')
        }
        const existingState = stateOf(existing.record)
        if (NOT_SUBSTITUTABLE.includes(existingState) || existingState === 'ERROR_RECUPERABLE') {
          const candidate: BoardCandidate = {
            id: randomUUID(),
            hash: hashOf({ summary: input.summary, evidence: input.evidence }),
            summary: input.summary,
            evidence: requireEvidence(input.evidence),
            at: new Date().toISOString(),
          }
          await this.mutate(actor, existing.id, 'candidate_arrived', current => ({ ...current, pendingCandidate: candidate }))
          await this.claimKey(companyId, 'idem', input.idempotencyKey, existing.id)
          return toItem(existing.id, await this.requireItem(existing.id))
        }
        await this.mutate(actor, existing.id, 'superseded', current => ({
          ...current, state: 'SUSTITUIDO', status: 'completed', reversalDeadline: null,
        }), { reason: 'new-artifact' })
        // A substituted item no longer holds an execution: the scheduled effect
        // is cancelled and its reservation released (W-56).
        await this.releaseScheduledExecution(companyId, existing.record.effectKey, 'substituted')
        await this.release(companyId, 'bkey', existing.record.businessKey)
        supersedes = existing.id
      }

      const id = brandString<FaberLoomBoardItemId>(randomUUID())
      const record = await this.buildRecord(actor, {
        ...input,
        sourceRef,
        businessKey,
        title: input.title ?? input.summary.slice(0, 80),
        companyId: companyId ?? undefined,
        supersedesItemId: supersedes,
      })
      // Both keys are claimed before the record exists: a crash between the
      // claim and the put leaves a claim, never a second live item.
      await this.claimKey(companyId, 'idem', input.idempotencyKey, id)
      try {
        await this.claimKey(companyId, 'bkey', businessKey, id)
        await (await this.items()).put(id, record)
      } catch (error) {
        await this.release(companyId, 'idem', input.idempotencyKey)
        await this.release(companyId, 'bkey', businessKey)
        throw error
      }
      await this.claimReferences(companyId, id, references)
      return await this.mirrorCreate(toItem(id, record))
    })
  }

  /**
   * Receive one knowledge proposal from an external agent.
   *
   * The namespace is tenant, owner, space, and client key; the deterministic
   * item id and the durable `idem`/`bkey` claims make a retry resolve to the
   * same row. A retry with identical content returns its receipt; a different
   * content under the same key is a conflict and never replaces the first
   * proposal. A non-terminal item that already holds the business key, such as a
   * scheduled effect, is left untouched.
   * @param writer - the acting identity; the server derives company and owner.
   * @param raw - the seven business fields, untrusted.
   * @param spaceId - space the trusted caller confines this proposal to, or null.
   * @returns the exact receipt of the pending proposal.
   * @throws {Error} `PROPOSAL_CONFLICT` when the key holds another proposal.
   */
  async submitProposal(writer: BoardWriter, raw: unknown, spaceId: string | null = null): Promise<BoardProposalReceipt> {
    const input = parseProposalInput(raw)
    const actor = this.actorOf(writer)
    const companyId = actor.companyId ?? null
    const space = spaceId ?? null
    if (space !== null) await this.requireTenantSpace(actor, companyId, space, 'NO_ACCESS')
    const identity = { companyId, ownerId: actor.id, spaceId: space, claveCliente: input.claveCliente }
    const sourceRef = proposalSourceRef(identity)
    const businessKey = businessKeyOf({
      companyId,
      spaceId: null,
      accountRef: null,
      sourceRef,
      artifactType: PROPOSAL_ARTIFACT_TYPE,
    })
    const idempotencyKey = `propuesta:${proposalKeyHash(identity)}`
    const id = proposalItemId(identity)
    const contentHash = proposalContentHash(input)

    return await this.serial(canonicalIdentityField(companyId) ?? null, async () => {
      const existing = (await this.items()).get(id)
      if (existing !== undefined) return await this.replayProposal(existing, actor, contentHash, id)

      // A live item may already hold the business key under another id (a
      // scheduled effect, or a row written before this method existed). A
      // proposal never supersedes it and never exposes it.
      const collision = await this.findNonTerminal(companyId, businessKey)
      if (collision !== undefined && collision.id !== id) {
        throw new Error('faberloom: PROPOSAL_CONFLICT — the client key already holds a different proposal')
      }

      const record = await this.buildRecord(actor, {
        runId: `propuesta:${contentHash.slice(0, 16)}`,
        idempotencyKey,
        businessKey,
        sourceRef,
        artifactType: PROPOSAL_ARTIFACT_TYPE,
        title: input.title,
        summary: input.title,
        evidence: input.evidencia,
        content: {
          archivo: input.archivo,
          versionBase: input.versionBase,
          cambio: input.cambio,
          motivo: input.motivo,
          evidencia: input.evidencia,
          claveCliente: input.claveCliente,
          title: input.title,
        },
        actionType: 'mesa.decide',
        companyId: companyId ?? undefined,
        ...space === null ? {} : { spaceId: space },
      })
      // Both claims are durable before the row exists, the same order `submit`
      // uses: a crash leaves a claim, never a second live proposal.
      await this.claimKey(companyId, 'idem', idempotencyKey, id)
      try {
        await this.claimKey(companyId, 'bkey', businessKey, id)
        await (await this.items()).put(id, record)
      } catch (error) {
        await this.releaseOwned(companyId, 'idem', idempotencyKey, id)
        await this.releaseOwned(companyId, 'bkey', businessKey, id)
        throw error
      }
      const stored = (await this.items()).get(id)
      if (stored === undefined || storedProposalHash(stored) !== contentHash) {
        throw new Error('faberloom: PROPOSAL_CONFLICT — the client key already holds a different proposal')
      }
      await this.mirrorCreate(toItem(id, stored))
      return { recibida: true, id }
    })
  }

  /**
   * Resolve a retry against the row its namespace already owns. The retry never
   * mutates the first proposal, and a foreign owner or different content is a
   * conflict rather than a partial answer. A retry after a human decision still
   * returns the same receipt; the item's state, not the receipt, is the
   * authority on whether it is still pending.
   * @param existing - stored row under the deterministic id.
   * @param actor - the calling identity.
   * @param contentHash - hash of the retried proposal.
   * @param id - deterministic item id.
   * @returns the same receipt as the first accepted call.
   */
  private async replayProposal(
    existing: BoardItemRecord,
    actor: BoardActor,
    contentHash: string,
    id: FaberLoomBoardItemId,
  ): Promise<BoardProposalReceipt> {
    if (canonicalIdentityField(existing.ownerId) !== canonicalIdentityField(actor.id)
      || existing.artifactType !== PROPOSAL_ARTIFACT_TYPE) {
      throw new Error('faberloom: PROPOSAL_CONFLICT — the client key already holds a different proposal')
    }
    if (storedProposalHash(existing) !== contentHash) {
      throw new Error('faberloom: PROPOSAL_CONFLICT — the client key already holds a different proposal')
    }
    await this.mirrorCreate(toItem(id, existing))
    return { recibida: true, id }
  }

  /**
   * The non-terminal item of this tenant holding one business key (W-39).
   * @param companyId - the tenant that owns the key space.
   * @param businessKey - the business identity.
   * @param excludeId - an item to skip, typically the one the caller is acting on.
   * @returns the item and its record, or undefined.
   */
  private async findNonTerminal(
    companyId: string | null,
    businessKey: string,
    excludeId?: FaberLoomBoardItemId,
  ): Promise<{ id: FaberLoomBoardItemId; record: BoardItemRecord } | undefined> {
    for (const [id, record] of (await this.items()).entries()) {
      if (id === excludeId) continue
      if (record.companyId !== companyId) continue
      if (record.businessKey !== businessKey) continue
      if (TERMINAL.includes(stateOf(record))) continue
      return { id, record }
    }
    return undefined
  }

  /**
   * Record the human severity and its source.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param severity - the chosen severity.
   * @param source - who assigned it.
   * @param confidence - original classifier confidence, when known.
   * @param expectedRowVersion - optimistic token.
   * @param doubts - questions the machine proposal left open; a human correction clears them.
   * @returns the updated item.
   */
  async setSeverity(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    severity: BoardSeverity,
    source: 'RULE' | 'LLM' | 'HUMAN' = 'HUMAN',
    confidence: number | null = null,
    expectedRowVersion?: number,
    doubts?: readonly string[],
  ): Promise<FaberLoomBoardItem> {
    const previous = (await this.requireItem(id)).severity
    const updated = await this.mutate(writer, id, 'set_severity', current => ({
      ...current,
      severity,
      severitySource: source,
      severityConfidence: confidence,
      // A human decision answers the agent's question; a machine proposal
      // carries the doubts it could not settle.
      doubts: source === 'HUMAN' ? [] : [...doubts ?? current.doubts],
    }), {
      expectedRowVersion,
      data: { previous, source, confidence },
    })
    // A human confirmation is the label the shadow evaluator is measured
    // against (W-63); the evaluation never changes the item.
    if (source === 'HUMAN') {
      await this.evaluateShadow(updated)
      await this.learnSeverity(updated)
    }
    return updated
  }

  /**
   * Save or remove the person's priority adjustment (F06).
   *
   * The adjustment is written to `priorityAdjustment` and nowhere else: the
   * command does not change `severity`, `state`, `spaceId`, approvals, or
   * permissions. A suspended or archived item refuses the write, and a value
   * outside 1..10 is rejected instead of clamped, so the caller sees the
   * mistake. Passing `value: null` removes the adjustment and leaves the system
   * value untouched.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - value (or null to remove), optional reason, and optimistic token.
   * @returns the updated item, with the adjustment version the server stored.
   */
  async setPriorityAdjustment(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: {
      readonly value: number | null
      readonly reason?: string | null
      readonly expectedRowVersion?: number
    },
  ): Promise<FaberLoomBoardItem> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    const actor = this.actorOf(writer)
    const blocked = priorityOf({
      id: String(id),
      severity: record.severity,
      spaceId: record.spaceId,
      dueAt: record.dueAt,
      valueUsd: record.valueUsd,
      createdAt: record.createdAt,
      state: stateOf(record),
      archivedAt: record.archivedAt,
      dataClass: record.dataClass,
    }).blocked
    if (blocked !== null) {
      throw new Error(`faberloom: PRIORITY_BLOCKED — a ${blocked} item does not accept a priority adjustment`)
    }
    if (input.value !== null && (!Number.isInteger(input.value) || input.value < 1 || input.value > 10)) {
      throw new Error('faberloom: PRIORITY_INVALID — the priority must be a whole number from 1 to 10')
    }
    const previous = record.priorityAdjustment ?? null
    const reason = input.reason?.trim() ?? ''
    const adjustment = input.value === null
      ? null
      : {
        value: input.value,
        reason: reason.length > 0 ? reason : null,
        version: (previous?.version ?? 0) + 1,
        at: new Date().toISOString(),
        by: actor.id,
      }
    return await this.mutate(writer, id, 'set_priority_adjustment', current => ({
      ...current,
      priorityAdjustment: adjustment,
    }), {
      expectedRowVersion: input.expectedRowVersion,
      data: {
        previous,
        value: input.value,
        reason: adjustment?.reason ?? null,
        version: adjustment?.version ?? null,
      },
    })
  }

  /**
   * The stored visit of one owner and company, or undefined when they have none.
   * @param actor - the reader whose visit is read.
   * @returns the durable snapshot.
   */
  private async visitRecordOf(actor: BoardActor): Promise<BoardVisitRecord | null> {
    const record = (await this.domain()).table('visits').get(visitKeyOf(actor.id, actor.companyId))
    return record ?? null
  }

  /**
   * Compare the current Mesa with the previous visit (F19) without recording a
   * new one. The read is scoped to the actor by `list`, so the comparison only
   * counts what the person can open.
   * @param writer - the acting identity.
   * @param options - Spaces the reader can still open; absent reads every Space.
   * @returns the three id lists, or an incomplete comparison when no visit exists.
   */
  async lastVisit(
    writer: BoardWriter,
    options: { readonly visibleSpaceIds?: ReadonlySet<string> | undefined } = {},
  ): Promise<BoardSinceLastVisit> {
    const actor = this.actorOf(writer)
    const previous = await this.visitRecordOf(actor)
    const items = await this.list(actor)
    return sinceLastVisit(previous, items, { visibleSpaceIds: options.visibleSpaceIds })
  }

  /**
   * Record the current Mesa as this owner's visit and answer what changed since
   * the previous one. The snapshot is written to the independent `visits` table,
   * so it survives an item being archived or removed and is durable per owner.
   *
   * In `on` mode the items come from the central board while the snapshot stays
   * local to this process; the comparison is therefore per process until the
   * central board exposes a visit row. The limitation is recorded in the
   * package README.
   * @param writer - the acting identity.
   * @param options - Spaces the reader can still open; absent reads every Space.
   * @returns what changed since the previous visit.
   */
  async markVisit(
    writer: BoardWriter,
    options: { readonly visibleSpaceIds?: ReadonlySet<string> | undefined } = {},
  ): Promise<BoardSinceLastVisit> {
    const actor = this.actorOf(writer)
    const previous = await this.visitRecordOf(actor)
    const items = await this.list(actor)
    // A Space the reader lost is not a resolved item: it leaves both sides of
    // the comparison and the snapshot, so its ids never inflate a count.
    const visible = options.visibleSpaceIds === undefined
      ? items
      : items.filter(item => item.spaceId === null || options.visibleSpaceIds?.has(item.spaceId) === true)
    const now = Date.now()
    const comparison = sinceLastVisit(previous, items, { now, visibleSpaceIds: options.visibleSpaceIds })
    const at = new Date(now).toISOString()
    const snapshot = visitSnapshotOf(actor.id, actor.companyId ?? null, visible, at, now)
    await (await this.domain()).table('visits').put(visitKeyOf(actor.id, actor.companyId), {
      ...snapshot,
      items: [...snapshot.items],
    })
    return comparison
  }

  /**
   * Ask every pending item the question its defect names, so the panel offers a
   * criterion instead of a bare severity.
   *
   * The severity a classifier wrote says how urgent an item is; it does not say
   * what the account should do. This pass records the question from
   * `reviewQuestion` as the item's doubt, which is the board's channel for a
   * machine proposal a human has to answer; the answer is a correction with its
   * scope, and that is what the learning side reads. An item that already asks
   * something is left alone, and so is one whose title no rule recognizes or
   * whose severity a human already set.
   * @param writer - the acting identity.
   * @param options - batch ceiling, from 1 to 200.
   * @returns how many items were asked, and how many recognized items still have no question.
   */
  async reviewPending(
    writer: BoardWriter,
    options: { readonly limit?: number } = {},
  ): Promise<{ readonly asked: number; readonly remaining: number }> {
    const actor: BoardActor = typeof writer === 'string' ? { id: writer } : writer
    const limit = Math.max(1, Math.min(options.limit ?? 50, 200))
    const open = (await this.list(actor, { state: 'PENDIENTE_CRITERIO' }))
      .filter(item => item.doubts.length === 0 && item.severitySource !== 'HUMAN')
    const recognized = open.filter(item => reviewQuestion(item.title) !== undefined)
    let asked = 0
    for (const item of recognized.slice(0, limit)) {
      const criterion = reviewQuestion(item.title)
      if (criterion === undefined) continue
      await this.setSeverity(
        writer,
        item.id,
        item.severity ?? 'LOW',
        item.severitySource ?? 'RULE',
        item.severityConfidence,
        item.rowVersion,
        [criterion.question],
      )
      asked += 1
    }
    return { asked, remaining: Math.max(0, recognized.length - asked) }
  }

  /**
   * Assign the catalog agent responsible for one item. The item's agent is who
   * the panel names, not who classified it: classification belongs to the
   * deployment's live classifier, and this write only changes responsibility.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param agentId - catalog agent id, or null to leave the item unassigned.
   * @param expectedRowVersion - optimistic token.
   * @returns the updated item.
   */
  async assignAgent(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    agentId: string | null,
    expectedRowVersion?: number,
  ): Promise<FaberLoomBoardItem> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    if (TERMINAL.includes(stateOf(record))) {
      throw new Error('faberloom: NO_ACCESS — a closed item cannot change its agent')
    }
    const updated = await this.mutate(writer, id, 'assign_agent', current => ({
      ...current, assigneeId: agentId,
    }), {
      expectedRowVersion,
      data: { assigneeId: agentId },
    })
    return updated
  }

  /**
   * The flat two-gesture menu that reassigns one task's agent, and that task
   * only. The current agent carries a neutral check; a revoked or restricted
   * agent keeps its row with a lock and the reason.
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns the menu, built from the item and the mounted agent catalog.
   */
  async reassignMenu(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<ReassignMenu> {
    const actor = this.actorOf(writer)
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    return buildReassignMenu(
      { assigneeId: record.assigneeId, spaceId: record.spaceId },
      await this.agentsForAssign(),
    )
  }

  /**
   * Reassign one task's agent, for that task alone. The item's `assigneeId`
   * changes; the agent definition and every other item stay as they were.
   *
   * Exactly one change is recorded per row version: a repeated gesture on the
   * version the person saw returns the change already stored and appends no
   * second event. A new row version accepts a new change.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param agentId - catalog agent to assign.
   * @param expectedRowVersion - row version the person saw.
   * @returns the item, the recorded change, and whether this call appended it.
   * @throws when the row moved, the agent is absent, revoked, or restricted, or the item is closed.
   */
  async reassignTaskAgent(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    agentId: string,
    expectedRowVersion: number,
  ): Promise<ReassignOutcome> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    if (TERMINAL.includes(stateOf(record))) {
      throw new Error('faberloom: NO_ACCESS — a closed item cannot change its agent')
    }
    // The stored event row carries plain strings for its states; the public item
    // narrows them, so the change reader takes the projected item.
    const projected = toItem(id, record)
    const existing = reassignChangeOf({ id: String(id), events: projected.events }, expectedRowVersion)
    if (existing !== null) {
      if (existing.toAgentId === agentId) return { item: projected, change: existing, applied: false }
      throw new Error('faberloom: STALE_ROW — the assignment already changed on this row version')
    }
    if (record.rowVersion !== expectedRowVersion) {
      throw new Error('faberloom: STALE_ROW — the item changed since it was read')
    }
    if (record.assigneeId === agentId) return { item: projected, change: null, applied: false }
    const target = (await this.agentsForAssign()).find(agent => agent.id === agentId)
    if (target !== undefined) {
      const block = reassignBlockOf(record, target)
      if (block !== null) throw new Error(`faberloom: ${block.code} — ${block.reason}`)
    }
    let updated: FaberLoomBoardItem
    try {
      updated = await this.mutate(writer, id, 'assign_agent', current => ({
        ...current, assigneeId: agentId,
      }), {
        expectedRowVersion,
        data: { assigneeId: agentId, fromAgentId: record.assigneeId, baseRowVersion: expectedRowVersion },
      })
    } catch (error: unknown) {
      // Two clicks of the same gesture can race: the second commit sees the
      // row moved. If the first one recorded this version's change, return it
      // instead of failing the person with a stale row.
      const raced = toItem(id, await this.requireItem(id))
      const recorded = reassignChangeOf({ id: String(id), events: raced.events }, expectedRowVersion)
      if (recorded !== null && recorded.toAgentId === agentId) {
        return { item: raced, change: recorded, applied: false }
      }
      throw error
    }
    return {
      item: updated,
      change: reassignChangeOf({ id: String(id), events: updated.events }, expectedRowVersion),
      applied: true,
    }
  }

  /** The catalog agents the reassign menu offers, or none when the service is not mounted. */
  private async agentsForAssign(): Promise<readonly ReassignAgentView[]> {
    const catalog = this.ctx.get('faberloomAgents') as AgentCatalogView | undefined
    if (catalog === undefined) return []
    const agents = await catalog.listAgents()
    return agents.map(agent => ({
      id: agent.id,
      name: agent.name,
      active: agent.active,
      spaceId: agent.spaceId,
    }))
  }

  /**
   * Record what a human chose for one artifact type and account, so the next
   * item of that pair starts from the correction. The count records agreement
   * and the latest severity wins.
   * @param item - the item whose severity a human just set.
   */
  private async learnSeverity(item: FaberLoomBoardItem): Promise<void> {
    const key = severityLessonKey(item.companyId, item.artifactType, item.accountRef)
    const table = await this.severityLearning()
    const previous = table.get(key)
    await table.put(key, {
      companyId: item.companyId,
      artifactType: item.artifactType,
      accountRef: item.accountRef,
      severity: item.severity ?? 'LOW',
      count: (previous?.count ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    })
  }

  /**
   * Classify the items that carry no severity. A one-time backfill for rows
   * written before the rules existed: it asks the mounted classifier first
   * (metadata only when the class permits no summary) and falls back to the
   * deterministic rules, so a deployment without a provider still classifies.
   * New submissions keep the rules-first order (A-04).
   * @param actor - the tenant whose items are classified.
   * @param options - how many items this pass handles; repeat until remaining is zero.
   * @returns how many were classified, how many failed, and how many remain.
   */
  async classifyUnclassified(
    actor: BoardActor,
    options: { readonly limit?: number } = {},
  ): Promise<{ readonly classified: number; readonly failed: number; readonly remaining: number }> {
    const limit = Math.max(1, Math.min(options.limit ?? 50, 200))
    const pending = [...(await this.items()).entries()]
      .filter(([, record]) => (record.companyId === null || record.companyId === actor.companyId))
      .filter(([, record]) => record.severity === null && !TERMINAL.includes(stateOf(record)))
      .slice(0, limit)
    let classified = 0
    let failed = 0
    for (const [id, record] of pending) {
      if (await this.classifyOne(id, record)) classified += 1
      else failed += 1
    }
    const remaining = [...(await this.items()).entries()]
      .filter(([, record]) => record.companyId === null || record.companyId === actor.companyId)
      .filter(([, record]) => record.severity === null && !TERMINAL.includes(stateOf(record)))
      .length
    return { classified, failed, remaining }
  }

  /**
   * Ask the classifier (and then the rules) for one item without severity and
   * record the answer with the doubts it left. The write runs as the row's own
   * owner, so a tenant-wide sweep passes the owner rule.
   * @param id - item id.
   * @param record - the stored item.
   * @returns whether the item left the pending set.
   */
  private async classifyOne(id: FaberLoomBoardItemId, record: BoardItemRecord): Promise<boolean> {
    const classifier = this.ctx.get('faberloomBoardClassifier') as BoardClassifierPort | undefined
    try {
      const classification = classifyDataClass({ artifactType: record.artifactType, accountRef: record.accountRef })
      const last = record.revisions[record.revisions.length - 1]
      const summary = classification.permittedFields.includes('summary') ? last?.summary ?? '' : ''
      let decision: BoardSeverityDecision | undefined
      let answer: BoardClassifierResult | undefined
      if (classifier !== undefined) {
        const controller = new AbortController()
        const timer = setTimeout(() => { controller.abort() }, this.classifierTimeoutMs)
        try {
          answer = await classifier.classifySeverity(
            { artifactType: record.artifactType, accountRef: record.accountRef, contentHash: record.artifactHash ?? '', summary },
            { signal: controller.signal, confidenceThreshold: this.confidenceThreshold },
          )
          if (answer.status === 'classified' && answer.confidence >= this.confidenceThreshold) {
            decision = { severity: answer.severity, source: 'LLM', confidence: answer.confidence }
          }
        } catch {
          // A provider failure falls back to the deterministic rules below.
          answer = controller.signal.aborted ? { status: 'timeout' } : undefined
        } finally {
          clearTimeout(timer)
        }
      }
      decision ??= resolveSeverity(
        { artifactType: record.artifactType, accountRef: record.accountRef },
        { confidenceThreshold: this.confidenceThreshold },
      )
      if (decision.severity === null) return false
      const writer: BoardActor = record.companyId === null
        ? { id: record.ownerId }
        : { id: record.ownerId, companyId: record.companyId }
      await this.setSeverity(
        writer, id, decision.severity, decision.source ?? 'RULE', decision.confidence, undefined,
        doubtsOf(answer, decision, this.confidenceThreshold),
      )
      return true
    } catch (error: unknown) {
      this.ctx.logger.warn(`faberloom: classification failed for ${id}: ${String(error)}`)
      return false
    }
  }

  /**
   * Run one classification pass without a reader: classify the items that still
   * carry no priority and apply every lesson a human taught to the items still
   * classified by a rule or a model. This is what makes the live agent learn
   * from a correction instead of only from the next item.
   * @returns how many lessons were applied, how many items were classified, and how many remain pending.
   */
  async sweepClassifications(): Promise<{ readonly reclassified: number; readonly classified: number; readonly remaining: number }> {
    const reclassified = await this.reapplyLessons()
    const pending = [...(await this.items()).entries()]
      .filter(([, record]) => record.severity === null && !TERMINAL.includes(stateOf(record)))
      .slice(0, this.reclassifyBatchSize)
    let classified = 0
    for (const [id, record] of pending) {
      if (await this.classifyOne(id, record)) classified += 1
    }
    const remaining = [...(await this.items()).entries()]
      .filter(([, record]) => record.severity === null && !TERMINAL.includes(stateOf(record)))
      .length
    return { reclassified, classified, remaining }
  }

  /**
   * Apply every human lesson to the open items of its artifact type and account
   * that a rule or a model classified. The lesson is written as `HUMAN` without
   * counting as a new correction, so repeating the sweep changes nothing.
   * @returns how many items the lessons changed.
   */
  private async reapplyLessons(): Promise<number> {
    const lessons = new Map<string, SeverityLearningRecord>()
    for (const [key, lesson] of (await this.severityLearning()).entries()) lessons.set(key, lesson)
    if (lessons.size === 0) return 0
    let changed = 0
    for (const [id, record] of (await this.items()).entries()) {
      if (TERMINAL.includes(stateOf(record))) continue
      if (record.severitySource === 'HUMAN') continue
      const lesson = lessons.get(severityLessonKey(record.companyId, record.artifactType, record.accountRef))
      if (lesson === undefined || lesson.severity === record.severity) continue
      const writer: BoardActor = record.companyId === null
        ? { id: record.ownerId }
        : { id: record.ownerId, companyId: record.companyId }
      await this.mutate(writer, id, 'reclassify', current => ({
        ...current,
        severity: lesson.severity as BoardSeverity,
        severitySource: 'HUMAN',
        severityConfidence: 1,
        doubts: [],
      }), { data: { previous: record.severity, lesson: lesson.severity } })
      changed += 1
    }
    return changed
  }

  /**
   * Run one shadow evaluation of a human severity confirmation (W-63). The
   * result is stored for the report and never applied: the human severity stays
   * the item's severity. N2+ items are skipped because DPA, ZDR, and SOC 2 are
   * not in place for them; no content leaves for a shadow provider.
   * @param item - the item whose severity a human just confirmed.
   */
  private async evaluateShadow(item: FaberLoomBoardItem): Promise<void> {
    const shadow = this.ctx.get('faberloomBoardShadow') as BoardClassifierPort | undefined
    if (shadow === undefined) return
    const record = await this.requireItem(item.id)
    if (record.dataClass !== 'N0' && record.dataClass !== 'N1') return
    const last = record.revisions[record.revisions.length - 1]
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort() }, this.classifierTimeoutMs)
    let result: BoardClassifierResult
    try {
      result = await shadow.classifySeverity({
        artifactType: record.artifactType,
        accountRef: record.accountRef,
        contentHash: record.artifactHash ?? '',
        summary: last?.summary ?? '',
      }, { signal: controller.signal, confidenceThreshold: this.confidenceThreshold })
    } catch (error: unknown) {
      result = controller.signal.aborted
        ? { status: 'timeout' }
        : { status: 'invalid', detail: error instanceof Error ? error.message : String(error) }
    } finally {
      clearTimeout(timer)
    }
    const evaluation: BoardShadowEvaluation = shadowEvaluationOf(item, result, shadow.modelVersion, this.confidenceThreshold)
    await (await this.shadowEvaluations()).put(
      `${item.id}\u0000${evaluation.at}`,
      {
        companyId: record.companyId,
        itemId: item.id,
        humanSeverity: evaluation.humanSeverity,
        shadowSeverity: evaluation.shadowSeverity,
        status: evaluation.status,
        modelVersion: evaluation.modelVersion,
        at: evaluation.at,
      },
    ).catch(() => undefined)
  }

  /**
   * The shadow report of one tenant's window (W-63): agreement, abstentions,
   * errors, and the case that matters, a CRITICAL the shadow ranked lower.
   * @param actor - the tenant whose evaluations are read.
   * @param filter - inclusive ISO-8601 window; omitted reads every stored row.
   * @returns the aggregate.
   */
  async shadowReport(
    actor: BoardActor,
    filter: { readonly from?: string; readonly to?: string } = {},
  ): Promise<BoardShadowReport> {
    const byHuman: Record<BoardSeverity, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 }
    const report = { evaluated: 0, matched: 0, mismatched: 0, abstained: 0, invalid: 0, timeout: 0, criticalLowered: 0 }
    for (const [, row] of (await this.shadowEvaluations()).entries()) {
      if (row.companyId !== (actor.companyId ?? null)) continue
      if (filter.from !== undefined && row.at < filter.from) continue
      if (filter.to !== undefined && row.at > filter.to) continue
      const human = row.humanSeverity as BoardSeverity
      report.evaluated += 1
      byHuman[human] += 1
      if (row.status === 'matched') report.matched += 1
      else if (row.status === 'mismatched') report.mismatched += 1
      else if (row.status === 'abstained') report.abstained += 1
      else if (row.status === 'timeout') report.timeout += 1
      else report.invalid += 1
      if (human === 'CRITICAL' && row.shadowSeverity !== null && row.shadowSeverity !== 'CRITICAL') report.criticalLowered += 1
    }
    return { ...report, byHuman }
  }

  /**
   * Refuse an edit while the item is iterating or already closed (W-10). The
   * panel hides the controls; the service is the enforcement point for MCP and
   * agent callers.
   * @param current - the stored record.
   */
  private requireEditable(current: BoardItemRecord): void {
    const state = stateOf(current)
    if (state === 'ITERANDO') throw new Error('faberloom: NO_ACCESS - the item is iterating and cannot be edited')
    if (state === 'DELEGADO_EN_VENTANA' || state === 'EJECUCION_PENDIENTE') {
      throw new Error('faberloom: NO_ACCESS - the item is already approved and cannot be edited')
    }
    if (TERMINAL.includes(state)) throw new Error('faberloom: NO_ACCESS - the item is closed and cannot be edited')
  }

  /** Build the minimum view of one item, optionally over an edited revision. */
  private approvalItem(
    id: FaberLoomBoardItemId,
    record: BoardItemRecord,
    edited?: {
      readonly version: number
      readonly artifactHash: string
      readonly content: Record<string, unknown>
      readonly documentRef: string | null
    },
  ): ApprovalItem {
    const base = approvalItemOf({
      id: String(id),
      state: stateOf(record),
      version: record.version,
      artifactHash: record.artifactHash,
      stale: record.stale,
      content: this.contentOf(record),
      revisions: record.revisions,
    })
    if (edited === undefined) return base
    return {
      ...base,
      version: edited.version,
      artifactHash: edited.artifactHash,
      content: edited.content,
      documentRef: edited.documentRef,
      stale: false,
    }
  }

  /** Enforce the F01 minimum and the reviewed fingerprint before approving. */
  private requireApprovalPreview(item: ApprovalItem, expectedFingerprint: string | undefined): void {
    const preview = buildApprovalPreview(item)
    if (!preview.declared) return
    if (!preview.canApprove) {
      throw new Error(`faberloom: APPROVAL_MINIMUM - ${preview.blockReason ?? 'the piece does not meet the minimum'}; exits: ${preview.exits.join(' / ')}`)
    }
    if (expectedFingerprint === undefined) {
      throw new Error('faberloom: APPROVAL_FINGERPRINT_REQUIRED - the piece declares effects; approve the fingerprint you reviewed')
    }
    if (expectedFingerprint !== preview.fingerprint) {
      throw new Error('faberloom: APPROVAL_FINGERPRINT_STALE - the piece, its document, its effects, or its reads changed since the review')
    }
  }

  /**
   * Save inline edits as a new revision and hash.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - base version, expected row version, and changes.
   * @returns the updated item.
   */
  async saveEdits(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardEditsInput): Promise<FaberLoomBoardItem> {
    const updated = await this.mutate(writer, id, 'save_edits', (current) => {
      this.requireEditable(current)
      if (current.version !== input.baseVersion) {
        throw new Error('faberloom: STALE_REVISION — the edits were made against an older version')
      }
      const edit = this.editRevision(current, input.changes)
      return {
        ...current,
        version: edit.version,
        artifactHash: edit.artifactHash,
        fieldOrigins: edit.fieldOrigins,
        stale: false,
        staleReason: null,
        revisions: [...current.revisions, edit.revision],
      }
    }, { expectedRowVersion: input.expectedRowVersion })
    await this.clearEditDraft(this.actorOf(writer), id)
    return updated
  }

  /**
   * Approve the exact artifact version. It never sends anything, and the
   * blocking and source-changing controls run again immediately before the
   * transition, with no cache (W-49, W-50).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - expected row, artifact version and hash, and confirmed controls.
   * @returns the approved item.
   */
  async approve(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardApproveInput): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    this.requireHumanWriter(writer)
    this.requireRowVersion(current, input.expectedRowVersion)
    this.requireApprovable(current, input)
    this.requireApprovalPreview(this.approvalItem(id, current), input.expectedFingerprint)
    const confirmations = input.confirmations ?? []
    const report = await this.evaluateChecks(current, id)
    this.requireChecksPassable(report, confirmations)
    const updated = await this.mutate(writer, id, 'approve', (item) => {
      this.requireApprovable(item, input)
      return {
        ...item,
        state: 'APROBADO',
        status: 'approved',
        approvedRevision: item.version,
        approvalEvidence: approvalEvidence(this.actorOf(writer).id, item.version, input.expectedArtifactHash),
        stale: false,
        staleReason: null,
      }
    }, { expectedRowVersion: input.expectedRowVersion, data: this.checkEventData(report, confirmations) })
    await this.clearEditDraft(this.actorOf(writer), id)
    return updated
  }

  /**
   * Approve a batch under §6.4. Every item is revalidated on the server — state,
   * row, artifact hash, and controls — and the answer names what was
   * approved and what was refused with its own code. A refusal on one item never
   * rolls back the others.
   *
   * The batch stays off until a deployment enables it (D-11); W-14 records that
   * absence, and this method is the W-15 behavior behind the flag.
   * @param writer - the acting identity.
   * @param input - the items the reviewer saw and the controls they confirmed.
   * @returns approved items and refused items with their reasons.
   */
  async approveBulk(writer: BoardWriter, input: BoardBulkApproveInput): Promise<BoardBulkApproveResult> {
    if (!this.bulkApprovalEnabled) {
      throw new Error('faberloom: BULK_DISABLED — this deployment keeps the batch outside the pilot (D-11)')
    }
    const actor = this.actorOf(writer)
    const approved: { id: string; version: number }[] = []
    const rejected: BoardBulkRejection[] = []
    let first: BoardItemRecord | undefined
    for (const entry of input.items) {
      const id = entry.id as FaberLoomBoardItemId
      let record: BoardItemRecord
      try {
        record = await this.requireItem(id)
        this.authorizeWrite(record, actor)
      } catch (error: unknown) {
        rejected.push({ id: entry.id, code: errorCodeOf(error), detail: messageOf(error) })
        continue
      }
      const ineligible = this.bulkEligibility(record, first)
      if (ineligible !== null) {
        rejected.push({ id: entry.id, code: ineligible, detail: 'the item is not eligible for a batch (§6.4)' })
        continue
      }
      first ??= record
      try {
        const item = await this.approve(writer, id, {
          expectedRowVersion: entry.expectedRowVersion,
          expectedArtifactVersion: entry.expectedArtifactVersion,
          expectedArtifactHash: entry.expectedArtifactHash,
          ...entry.confirmations === undefined ? {} : { confirmations: entry.confirmations },
          ...entry.expectedFingerprint === undefined ? {} : { expectedFingerprint: entry.expectedFingerprint },
        })
        approved.push({ id: entry.id, version: item.approvedRevision ?? item.version })
      } catch (error: unknown) {
        rejected.push({ id: entry.id, code: errorCodeOf(error), detail: messageOf(error) })
      }
    }
    return { approved, rejected }
  }

  /**
   * Why one item may not join the batch, or null when it may.
   * @param record - the stored item.
   * @param first - the first eligible item, which fixes the batch's scope.
   * @returns the refusal code, or null.
   */
  private bulkEligibility(record: BoardItemRecord, first: BoardItemRecord | undefined): string | null {
    if (record.severity !== 'LOW' || record.severitySource === null) return 'BULK_SEVERITY'
    // §6.4 excludes any action that touches money, inventory, or external
    // shipments: a priced item or an effect type is reviewed one at a time.
    if (record.valueUsd !== null) return 'BULK_MONEY'
    if (record.actionType !== 'mesa.decide') return 'BULK_ACTION'
    if (first === undefined) return null
    const sameScope = record.companyId === first.companyId
      && record.spaceId === first.spaceId
      && record.assigneeId === first.assigneeId
      && record.actionType === first.actionType
      && record.artifactType === first.artifactType
    return sameScope ? null : 'BULK_MIXED'
  }

  /**
   * Save edits and approve the resulting version in one command. The controls
   * run against the edited content, because that is the version being approved.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - approval expectations plus the edits.
   * @returns the approved item.
   */
  async approveWithEdits(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardApproveInput & BoardEditsInput,
  ): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    this.requireHumanWriter(writer)
    this.requireRowVersion(current, input.expectedRowVersion)
    this.requireApprovable(current, input)
    if (current.version !== input.baseVersion) {
      throw new Error('faberloom: STALE_REVISION — the edits were made against an older version')
    }
    const confirmations = input.confirmations ?? []
    const preview = this.editRevision(current, input.changes)
    this.requireApprovalPreview(this.approvalItem(id, current, {
      version: preview.version,
      artifactHash: preview.artifactHash,
      content: preview.content,
      documentRef: preview.revision.documentRef,
    }), input.expectedFingerprint)
    const report = await this.evaluateChecks({
      ...current,
      version: preview.version,
      artifactHash: preview.artifactHash,
      fieldOrigins: preview.fieldOrigins,
      revisions: [...current.revisions, preview.revision],
    }, id)
    this.requireChecksPassable(report, confirmations)

    const updated = await this.mutate(writer, id, 'approve_with_edits', (item) => {
      this.requireApprovable(item, input)
      if (item.version !== input.baseVersion) {
        throw new Error('faberloom: STALE_REVISION — the edits were made against an older version')
      }
      const edit = this.editRevision(item, input.changes)
      return {
        ...item,
        version: edit.version,
        artifactHash: edit.artifactHash,
        fieldOrigins: edit.fieldOrigins,
        state: 'APROBADO',
        status: 'approved',
        approvedRevision: edit.version,
        approvalEvidence: approvalEvidence(this.actorOf(writer).id, edit.version, edit.artifactHash),
        stale: false,
        staleReason: null,
        revisions: [...item.revisions, edit.revision],
      }
    }, { expectedRowVersion: input.expectedRowVersion, data: this.checkEventData(report, confirmations) })
    await this.clearEditDraft(this.actorOf(writer), id)
    return updated
  }

  private requireApprovable(current: BoardItemRecord, input: BoardApproveInput): void {
    if (stateOf(current) !== 'PENDIENTE_CRITERIO') {
      throw new Error('faberloom: NO_ACCESS — the item is not waiting for a decision')
    }
    if (current.severity === null) throw new Error('faberloom: SEVERITY_REQUIRED — confirm the severity first')
    if (current.pendingCandidate !== null) throw new Error('faberloom: CANDIDATE_PENDING — resolve the new version first')
    if (current.stale) throw new Error('faberloom: REVALIDATION_REQUIRED — the item changed after approval')
    if (current.version !== input.expectedArtifactVersion) {
      throw new Error('faberloom: STALE_REVISION — the reviewed revision is not current')
    }
    if (current.artifactHash !== input.expectedArtifactHash) {
      throw new Error('faberloom: STALE_REVISION — the reviewed artifact hash is not current')
    }
  }

  /**
   * Discard an item with a signed reason.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - expected row, reason, and optional note.
   * @returns the discarded item.
   */
  async discard(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardDiscardInput): Promise<FaberLoomBoardItem> {
    if (!DISCARD_REASONS.includes(input.reason as typeof DISCARD_REASONS[number])) {
      throw new Error('faberloom: REASON_INVALID — the discard reason is not in the closed list')
    }
    if (input.reason === 'OTRA' && (input.note === undefined || input.note.trim().length === 0)) {
      throw new Error('faberloom: REASON_REQUIRED — OTRA requires a note')
    }
    const updated = await this.mutate(writer, id, 'discard', (current) => {
      const state = stateOf(current)
      if (state === 'ITERANDO') throw new Error('faberloom: NO_ACCESS — the item is iterating and cannot be discarded')
      if (state === 'DESCONOCIDO') throw new Error('faberloom: NO_ACCESS — the item result is unknown and cannot be discarded')
      if (TERMINAL.includes(state)) throw new Error('faberloom: NO_ACCESS — the item is closed and cannot be discarded')
      if (current.severity === null) throw new Error('faberloom: SEVERITY_REQUIRED — confirm the severity first')
      if (current.pendingCandidate !== null) throw new Error('faberloom: CANDIDATE_PENDING — resolve the new version first')
      return {
        ...current,
        state: 'DESCARTADO',
        status: 'completed',
        discardReason: input.reason,
        discardNote: input.note ?? null,
      }
    }, { expectedRowVersion: input.expectedRowVersion, reason: input.reason })
    await this.clearEditDraft(this.actorOf(writer), id)
    return updated
  }

  /**
   * Adopt or keep the pending candidate.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param candidateId - candidate the user saw.
   * @param candidateHash - hash the user saw.
   * @param decision - adopt or keep.
   * @returns the updated item.
   */
  async resolveCandidate(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    candidateId: string,
    candidateHash: string,
    decision: 'adopt' | 'keep',
  ): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'resolve_candidate', (current) => {
      const candidate = current.pendingCandidate
      if (candidate === null || candidate.id !== candidateId || candidate.hash !== candidateHash) {
        throw new Error('faberloom: CANDIDATE_STALE — the candidate is no longer the last one')
      }
      if (decision === 'keep') return { ...current, pendingCandidate: null }
      const version = current.version + 1
      return {
        ...current,
        version,
        artifactHash: candidate.hash,
        pendingCandidate: null,
        fieldOrigins: [],
        revisions: [...current.revisions, {
          version, summary: candidate.summary, evidence: candidate.evidence, content: null,
          documentRef: null, at: candidate.at,
        }],
      }
    }, { data: { choice: decision } })
  }

  /**
   * Assign a space (and its root workspace) to an item. A collision with
   * another live item on the same business key resolves by the §2.3 rule: a
   * substitutable item closes, a non-substitutable one receives the artifact as
   * a candidate and stays open. The drafts of the item that closes move to the
   * live one, marked with their base version and origin (W-98).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param workspaceId - target space/workspace id.
   * @param options - row version the caller read; a moved row is refused with `STALE_ROW`.
   * @returns the live item and the drafts the collision moved to it.
   */
  async assignWorkspace(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    workspaceId: string,
    options: { readonly expectedRowVersion?: number | undefined } = {},
  ): Promise<BoardAssignment> {
    const actor = this.actorOf(writer)
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    if (stateOf(record) === 'SUSPENDIDO') {
      throw new Error('faberloom: ITEM_SUSPENDED — release the incident before assigning the item to a space')
    }
    if (TERMINAL.includes(stateOf(record))) {
      throw new Error('faberloom: NO_ACCESS — a closed item cannot be assigned to a space')
    }
    const companyId = record.companyId
    const space = await this.requireTenantSpace(actor, companyId, workspaceId, 'NO_ACCESS')
    this.requireCompatibleAccount(record, space)

    return await this.serial(companyId, async () => {
      const current = await this.requireItem(id)
      this.authorizeWrite(current, writer)
      // The version is compared inside the section that writes, so a batch row
      // moved by another gesture is refused instead of overwriting it.
      this.requireRowVersion(current, options.expectedRowVersion)
      if (stateOf(current) === 'SUSPENDIDO') {
        throw new Error('faberloom: ITEM_SUSPENDED — release the incident before assigning the item to a space')
      }
      if (TERMINAL.includes(stateOf(current))) {
        throw new Error('faberloom: NO_ACCESS — a closed item cannot be assigned to a space')
      }
      // The key binds the space (§2.1): assigning one recomputes the identity,
      // and a collision with another live item resolves per §2.3.
      const previousKey = current.businessKey
      const key = businessKeyOf({
        companyId,
        spaceId: workspaceId,
        accountRef: current.accountRef,
        sourceRef: sourceRefOf(current),
        artifactType: current.artifactType,
      })
      const other = await this.findNonTerminal(companyId, key, id)
      let superseded: string | null = null
      let transferredDrafts: readonly BoardTransferredDraft[] = []
      if (other !== undefined && other.id !== id) {
        if (other.record.ownerId !== current.ownerId) {
          throw new Error('faberloom: DUPLICATE — the business key already owns a non-terminal item')
        }
        if (NOT_SUBSTITUTABLE.includes(stateOf(other.record))) {
          const candidate = this.candidateOf(current)
          await this.mutate(writer, other.id, 'candidate_arrived', item => ({
            ...item, pendingCandidate: candidate,
          }))
          await this.mutate(writer, id, 'superseded', item => ({
            ...item, state: 'SUSTITUIDO', status: 'completed', iterationDraftKey: null,
          }), { reason: 'transferred-as-candidate' })
          transferredDrafts = await this.transferDrafts(current, id, other.id)
          await this.claimKey(companyId, 'bkey', key, other.id)
          if (previousKey !== null && previousKey !== key) await this.release(companyId, 'bkey', previousKey)
          return { item: toItem(other.id, await this.requireItem(other.id)), transferredDrafts }
        }
        await this.mutate(writer, other.id, 'superseded', item => ({
          ...item, state: 'SUSTITUIDO', status: 'completed', iterationDraftKey: null, reversalDeadline: null,
        }), { reason: 'workspace-collision' })
        await this.releaseScheduledExecution(companyId, other.record.effectKey, 'substituted')
        transferredDrafts = await this.transferDrafts(other.record, other.id, id)
        await this.release(companyId, 'bkey', key)
        superseded = other.id
      }
      await this.claimKey(companyId, 'bkey', key, id)
      const item = await this.mutate(writer, id, 'assign_workspace', entry => ({
        ...entry,
        spaceId: workspaceId,
        businessKey: key,
        supersedesItemId: superseded ?? entry.supersedesItemId,
      }))
      if (previousKey !== null && previousKey !== key) await this.release(companyId, 'bkey', previousKey)
      return { item, transferredDrafts }
    })
  }

  // ── W3.6 · the surfaces outside the original scope ──────────────────

  /**
   * Save or remove the person's reminder for one item (F05).
   *
   * The reminder is written to `reminderAt` and nothing else: the command does
   * not touch `dueAt`, `severity`, the state, the Space, an approval, or an
   * effect. A suspended or archived item refuses the write with
   * `REMINDER_BLOCKED`, and `null` removes the reminder. The row version the
   * caller read is required, so a save over a moved row is refused with
   * `STALE_ROW` instead of overwriting the newer instant. One `set_reminder`
   * event records the previous value, the new one, and the actor; the returned
   * item reports the instant as confirmed because the write committed it.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param at - ISO-8601 instant to remember, or null to remove it.
   * @param expectedVersion - row version the caller read.
   * @returns the item with its reminder and its confirmation.
   * @throws {Error} `REMINDER_BLOCKED`, `REMINDER_INVALID`, or `STALE_ROW`.
   */
  async setReminder(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    at: string | null,
    expectedVersion: number,
  ): Promise<FaberLoomBoardItem> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    const blocked = reminderBlockOf({ state: stateOf(record), archivedAt: record.archivedAt })
    if (blocked !== null) throw new Error(`faberloom: ${blocked.code} — ${blocked.reason}`)
    const reminderAt = at === null ? null : reminderInstantOf(at)
    const actor = this.actorOf(writer)
    return await this.mutate(writer, id, REMINDER_COMMAND, current => ({
      ...current,
      reminderAt,
      // The instant is confirmed only by the version this commit writes.
      reminderWrittenVersion: reminderAt === null ? null : current.rowVersion + 1,
      reminderBy: actor.id,
    }), {
      expectedRowVersion: expectedVersion,
      data: current => ({
        ...reminderEventDataOf(current.reminderAt ?? null, reminderAt, actor.id, current.rowVersion + 1),
      }),
    })
  }

  /**
   * Assign a Space to several items, reporting one result per row (F18).
   *
   * Every row checks its own version, its own authority, and its own signal, so
   * one stale or contradictory row never stops the rest. A row whose signal
   * contradicts the destination is blocked with both signals named and is not
   * applied; a row the actor may not write is denied and stays out of every
   * count. Applying writes the rows' Space and creates no rule, source, or
   * future assignment.
   * @param writer - the acting identity.
   * @param rows - the items, destinations, and row versions the person confirmed.
   * @returns one result per requested row plus the counts of the visible ones.
   */
  async assignWorkspaceBatch(
    writer: BoardWriter,
    rows: readonly WorkspaceBatchRequest[],
  ): Promise<WorkspaceBatchResult> {
    const actor = this.actorOf(writer)
    const results: WorkspaceBatchRow[] = []
    for (const row of rows) results.push(await this.assignWorkspaceRow(writer, actor, row))
    return workspaceBatchSummary(results)
  }

  /**
   * Apply one batch row through the single-row command, turning its refusal
   * into that row's result instead of failing the batch.
   * @param writer - the acting identity.
   * @param actor - the same identity, read once.
   * @param request - the row the person confirmed.
   * @returns the row result.
   */
  private async assignWorkspaceRow(
    writer: BoardWriter,
    actor: BoardActor,
    request: WorkspaceBatchRequest,
  ): Promise<WorkspaceBatchRow> {
    const id = brandString<FaberLoomBoardItemId>(request.id)
    let record: BoardItemRecord
    try {
      record = await this.requireItem(id)
    } catch {
      return workspaceBatchDenial(request, 'El pedido no está entre los que podés confirmar.')
    }
    try {
      this.authorizeWrite(record, writer)
    } catch {
      return workspaceBatchDenial(request, 'El pedido no está entre los que podés confirmar.')
    }
    let space: BoardSpace
    try {
      space = await this.requireTenantSpace(actor, record.companyId, request.spaceId, 'NO_ACCESS')
    } catch {
      return workspaceBatchDenial(request, `El espacio ${request.spaceId} no está entre los que podés confirmar.`)
    }
    const verdict = workspaceRowVerdictOf({
      id: request.id,
      state: stateOf(record),
      rowVersion: record.rowVersion,
      expectedVersion: request.expectedVersion,
      accountRef: record.accountRef,
    }, space)
    if (verdict.status === 'stale') {
      return workspaceBatchRefusal(request, 'stale', {
        code: 'ROW_STALE', lock: true, reason: 'La fila cambió desde que se leyó.',
      })
    }
    if (verdict.status !== 'apply') return workspaceBatchRefusal(request, verdict.status, verdict.block)
    try {
      const assigned = await this.assignWorkspace(writer, id, request.spaceId, {
        expectedRowVersion: request.expectedVersion,
      })
      return {
        id: request.id,
        spaceId: request.spaceId,
        status: 'applied',
        block: null,
        item: assigned.item,
        rowVersion: assigned.item.rowVersion,
      }
    } catch (error: unknown) {
      const status = workspaceBatchStatusOf(errorCodeOf(error))
      const detail = messageOf(error).replace(/^faberloom: [A-Z0-9_]+ — /u, '')
      if (status === 'denied') return workspaceBatchDenial(request, detail)
      return workspaceBatchRefusal(request, status, { code: 'ROW_REFUSED', lock: true, reason: detail })
    }
  }

  /**
   * Build the together-review model for the items a person selected (F09).
   *
   * Each row carries its own state and its own decision: a blocked row accepts
   * no approval, a warning names the doubt that must be confirmed for that row,
   * and a severity no human confirmed reads as pending verification. The model
   * offers no aggregate decision: every approval names one item and reuses
   * {@link approve}.
   * @param writer - the acting identity.
   * @param ids - the items the person selected.
   * @returns the rows, their states, and the fixed summary.
   */
  async reviewTogether(writer: BoardWriter, ids: readonly string[]): Promise<ReviewTogetherModel> {
    const actor = this.actorOf(writer)
    const rows: ReviewTogetherRow[] = []
    for (const raw of ids) {
      const id = brandString<FaberLoomBoardItemId>(raw)
      let record: BoardItemRecord
      try {
        record = await this.requireItem(id)
        await this.authorizeRead(record, actor)
      } catch {
        rows.push(reviewRowOf(raw, null))
        continue
      }
      const item = toItem(id, record)
      try {
        this.authorizeWrite(record, writer)
      } catch {
        rows.push(reviewRefusedRow(raw, item.title, 'El pedido no está entre los que podés decidir.'))
        continue
      }
      rows.push(reviewRowOf(raw, reviewItemViewOf(item), await this.reviewSkipOf(actor, raw)))
    }
    return reviewTogetherModelOf(rows)
  }

  /**
   * Decide one reviewed row. An approval reuses {@link approve} with the
   * versions the row was built from, so a row that moved is refused; a blocked
   * row is refused with `REVIEW_ROW_BLOCKED`, and a warning needs
   * `confirmWarning` for that row alone. A skip records its result in
   * `review_results` and leaves the item untouched.
   * @param writer - the acting identity.
   * @param id - the item the person decided.
   * @param input - approve or skip, the row's confirmation, and an optional reason.
   * @returns what the decision did.
   * @throws {Error} `REVIEW_ROW_BLOCKED`, `REVIEW_WARNING_UNCONFIRMED`, or the approval's refusal.
   */
  async decideReviewRow(writer: BoardWriter, id: string, input: ReviewDecisionInput): Promise<ReviewDecisionResult> {
    const actor = this.actorOf(writer)
    const itemId = brandString<FaberLoomBoardItemId>(id)
    const record = await this.requireItem(itemId)
    this.authorizeWrite(record, writer)
    const row = reviewRowOf(id, reviewItemViewOf(toItem(itemId, record)))
    if (input.decision === 'skip') {
      const at = new Date().toISOString()
      await (await this.reviewResults()).put(this.reviewResultKey(actor, id), {
        companyId: record.companyId,
        itemId: id,
        actor: actor.id,
        decision: 'skipped',
        reason: input.reason?.trim() || null,
        rowVersion: record.rowVersion,
        at,
      })
      return { id, decision: 'skipped', item: toItem(itemId, record), recordedAt: at, warningConfirmed: false }
    }
    if (row.state === 'blocked') {
      throw new Error(`faberloom: REVIEW_ROW_BLOCKED — ${row.block?.reason ?? 'the row accepts no decision'}`)
    }
    if (row.warning !== null && input.confirmWarning !== true) {
      throw new Error(`faberloom: REVIEW_WARNING_UNCONFIRMED — ${row.warning.text}`)
    }
    const expected: ReviewRowExpectation | null = row.expected
    if (expected === null) throw new Error('faberloom: REVIEW_ROW_BLOCKED — the row names no version to approve')
    const approved = await this.approve(writer, itemId, {
      expectedRowVersion: expected.rowVersion,
      expectedArtifactVersion: expected.artifactVersion,
      expectedArtifactHash: expected.artifactHash ?? '',
    })
    return {
      id,
      decision: 'approved',
      item: approved,
      recordedAt: approved.updatedAt,
      warningConfirmed: row.warning !== null,
    }
  }

  /**
   * Create one order or one Space from an entry, once (F27).
   *
   * The gesture identity is derived from what the source actually carries and
   * stored before the write, so a double submit reads it back and answers the
   * item or the Space the first submit created. A source without a reference
   * records `ref: null` and mints no reference. Creating a Space from a mail
   * writes its title and nothing else: no document, no inherited context, and
   * no permission is activated by reading the message.
   * @param writer - the acting identity.
   * @param input - the source, the target, and an optional gesture id.
   * @returns the created (or already created) result and whether this call wrote it.
   * @throws {Error} `ENTRY_SOURCE_MISSING`, `ENTRY_IN_PROGRESS`, or the create's refusal.
   */
  async createFromEntry(writer: BoardWriter, input: CreateFromEntryInput): Promise<BoardEntryResult> {
    const actor = this.actorOf(writer)
    const source = entrySourceOf(input)
    const companyId = actor.companyId ?? null
    const gestureId = entryGestureKey(actor.id, input.target.kind, source, input.gestureId)
    const key = entryGestureRowKey(companyId, gestureId)
    // The gesture lane is its own section: `create` takes the tenant section,
    // so sharing it would wait on the call that is already inside this one.
    return await this.serial(`entrada:${companyId ?? 'sin-empresa'}`, async () => {
      const table = await this.entryGestures()
      const existing = table.get(key)
      if (existing !== undefined) {
        if (existing.itemId === null && existing.spaceId === null) {
          throw new Error('faberloom: ENTRY_IN_PROGRESS — the gesture was stored and its write did not finish; consult it before repeating')
        }
        return await this.entryResultOf(existing, actor, source, gestureId)
      }
      const claim: EntryGestureRecord = {
        companyId,
        actor: actor.id,
        gestureId,
        target: input.target.kind,
        sourceKind: source.kind,
        sourceRef: source.ref,
        itemId: null,
        spaceId: null,
        at: new Date().toISOString(),
      }
      // The identity is durable before anything is created: two submits of the
      // same gesture meet on this row instead of on two items.
      await table.put(key, claim)
      const origin = entryOriginOf(source, gestureId)
      try {
        if (input.target.kind === 'order') {
          const item = await this.create(writer, {
            title: source.title,
            summary: input.target.summary?.trim() || source.title,
            evidence: [source.evidence],
            artifactType: ENTRY_ORDER_ARTIFACT_TYPE,
            origin,
            ...source.ref === null ? {} : { sourceRef: source.ref },
            ...input.target.spaceId === undefined ? {} : { spaceId: input.target.spaceId },
            ...input.target.accountRef === undefined ? {} : { accountRef: input.target.accountRef },
            ...actor.companyId === undefined ? {} : { companyId: actor.companyId },
          })
          await table.put(key, { ...claim, itemId: item.id, spaceId: item.spaceId })
          return { origin, gestureId, created: true, item, spaceId: item.spaceId }
        }
        const space = await this.requireSpaceWriter().create(
          { id: actor.id, companyId: actor.companyId, role: actor.role ?? 'client_b2b', readOnly: false },
          {
            title: source.title,
            // Reading a mail activates nothing: no inherited context, no member,
            // no document, and no permission.
            inheritContext: false,
            ...input.target.parentId === undefined ? {} : { parentId: input.target.parentId },
          },
        )
        await table.put(key, { ...claim, spaceId: space.id })
        return { origin, gestureId, created: true, item: null, spaceId: space.id }
      } catch (error: unknown) {
        // A write that never happened must not keep the gesture taken: the next
        // submit retries instead of reading a claim with no item.
        await table.delete(key).catch(() => false)
        throw error
      }
    })
  }

  /**
   * Resolve a stored gesture to what it created, without writing.
   * @param row - the stored gesture.
   * @param actor - the reader the result is authorized for.
   * @param source - the normalised source of this submit.
   * @param gestureId - the stored gesture identity.
   * @returns the same result the first submit returned, with `created: false`.
   */
  private async entryResultOf(
    row: EntryGestureRecord,
    actor: BoardActor,
    source: EntrySource,
    gestureId: string,
  ): Promise<BoardEntryResult> {
    const origin = entryOriginOf(source, gestureId)
    if (row.itemId === null) return { origin, gestureId, created: false, item: null, spaceId: row.spaceId }
    const id = brandString<FaberLoomBoardItemId>(row.itemId)
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    return { origin, gestureId, created: false, item: toItem(id, record), spaceId: row.spaceId }
  }

  /** The skip already recorded by one actor for one item, or undefined. */
  private async reviewSkipOf(actor: BoardActor, itemId: string): Promise<ReviewSkipRecord | undefined> {
    const row = (await this.reviewResults()).get(this.reviewResultKey(actor, itemId))
    return row === undefined ? undefined : { at: row.at }
  }

  private reviewResultKey(actor: BoardActor, itemId: string): string {
    return `${actor.companyId ?? 'sin-empresa'}\u0000${actor.id}\u0000${itemId}`
  }

  /**
   * The Spaces service that can create the space a mail becomes. Without it the
   * reference cannot be honored, so the call is refused instead of dropped.
   */
  private requireSpaceWriter(): BoardSpacesWriter {
    const spaces = this.ctx.get('faberloomSpaces') as BoardSpacesWriter | undefined
    if (spaces === undefined || typeof spaces.create !== 'function') {
      throw new Error('faberloom: NO_ACCESS — no Spaces service can create the space')
    }
    return spaces
  }

  /**
   * Undo a key migration that wrote canonical keys from a source that was not a
   * real identity (for example, the first evidence reference). It only touches a
   * row whose own audit shows a `rekey` command, releases the claim, and records
   * the rollback with the key it removed; a row submitted normally is never
   * touched.
   * @param actor - the identity running the rollback; its company bounds it.
   * @returns how many rows were rolled back.
   */
  async rollbackRekey(actor: BoardActor): Promise<{ readonly rolledBack: number }> {
    let rolledBack = 0
    for (const [id, record] of (await this.items()).entries()) {
      if (record.companyId !== null && record.companyId !== actor.companyId) continue
      const key = record.businessKey
      if (key === null || !/^[0-9a-f]{64}$/u.test(key)) continue
      if (!record.events.some(event => event.command === 'rekey')) continue
      const writer: BoardActor = record.companyId === null
        ? { id: record.ownerId }
        : { id: record.ownerId, companyId: record.companyId }
      await this.serial(record.companyId, async () => {
        await this.release(record.companyId, 'bkey', key)
        await this.mutate(writer, id, 'rekey.rollback', item => ({
          ...item, businessKey: null, sourceRef: null,
        }), { data: { removedKey: key, sourceRef: record.sourceRef } })
      })
      rolledBack += 1
    }
    return { rolledBack }
  }

  /**
   * Restore the items a key migration closed because their derived key
   * collided. A row with no real source reference was collapsed by a key that
   * hashed its first evidence, which is not an identity; this command returns
   * it to `PENDIENTE_CRITERIO`, drops the invented key and source, and records
   * the restoration.
   * @param actor - the identity running the recovery.
   * @returns how many items were restored.
   */
  async restoreRekeyCollisions(actor: BoardActor): Promise<{ readonly restored: number }> {
    let restored = 0
    for (const [id, record] of (await this.items()).entries()) {
      if (record.companyId !== null && record.companyId !== actor.companyId) continue
      const last = record.events[record.events.length - 1]
      if (last?.command !== 'superseded' || last.reason !== 'rekey-collision') continue
      const writer: BoardActor = record.companyId === null
        ? { id: record.ownerId }
        : { id: record.ownerId, companyId: record.companyId }
      await this.serial(record.companyId, async () => {
        if (record.businessKey !== null) await this.release(record.companyId, 'bkey', record.businessKey)
        await this.mutate(writer, id, 'rekey.restore', item => ({
          ...item,
          state: 'PENDIENTE_CRITERIO',
          status: 'waiting_approval',
          businessKey: null,
          sourceRef: null,
        }))
      })
      restored += 1
    }
    return { restored }
  }

  /**
   * Plan the migration of the legacy rows that carry no `sourceRef` (A-47).
   * Nothing is written: the plan names, per row, the reference the evidence
   * supports or the reason a human must declare it. Running it first is the
   * guard against the 313-artifact collapse of the first production attempt.
   * @param actor - the identity planning the migration; its company bounds the run.
   * @returns the rows, the proposed references, and how many need a human.
   */
  async rekeyPlan(actor: BoardActor): Promise<BoardRekeyPlan> {
    const rows = [...(await this.items()).entries()]
      .filter(([, record]) => record.companyId === null || record.companyId === actor.companyId)
      .sort((left, right) => left[1].updatedAt.localeCompare(right[1].updatedAt) || left[0].localeCompare(right[0]))
    const entries: BoardRekeyPlanEntry[] = []
    let withSource = 0
    let proposed = 0
    let needsHuman = 0
    for (const [id, record] of rows) {
      const { proposal, reason } = proposeSourceRef(record)
      if (reason === 'recorded') withSource += 1
      if (proposal === null) needsHuman += 1
      else proposed += 1
      entries.push({ id, from: record.businessKey, proposal, reason })
    }
    return { scanned: rows.length, withSource, proposed, needsHuman, entries }
  }

  /**
   * Recompute every item's business key from §2.1. Only a row that names a real
   * source reference is migrated: its producer key or its recorded `sourceRef`.
   * A row with neither has no identity to dedupe by, so it is reported as
   * skipped instead of being collapsed by its first evidence. A row of another
   * company is not read at all. A dry run reports what it would do and writes
   * nothing.
   * @param actor - the identity running the migration; its company bounds the run.
   * @param options - `dryRun` reports without writing.
   * @returns what changed, what stayed, and what collided.
   */
  async rekeyAll(actor: BoardActor, options: { readonly dryRun?: boolean } = {}): Promise<BoardRekeyReport> {
    const rows = [...(await this.items()).entries()]
      .filter(([, record]) => record.companyId === null || record.companyId === actor.companyId)
      .sort((left, right) => left[1].updatedAt.localeCompare(right[1].updatedAt) || left[0].localeCompare(right[0]))
    const report = { scanned: rows.length, rekeyed: 0, unchanged: 0, collisions: 0, skipped: 0, entries: [] as BoardRekeyEntry[] }
    for (const [id, record] of rows) {
      // Only an explicit source migrates; evidence is not an identity.
      // `legacy:<uuid>` is the canonical identity for a row the producer never
      // named (A-58/P1): it is not a source reference, so re-running the rekey
      // must not rehash it into a different key.
      const currentKey = record.businessKey?.trim() ?? ''
      const declared = record.sourceRef?.trim() ?? ''
      const provisional = currentKey.startsWith('legacy:')
      const sourceRef = declared.length > 0 ? declared : provisional ? '' : currentKey
      const to = sourceRef.length === 0
        ? record.businessKey ?? ''
        : businessKeyOf({
          companyId: record.companyId,
          spaceId: record.spaceId,
          accountRef: record.accountRef,
          sourceRef,
          artifactType: record.artifactType,
        })
      if (sourceRef.length === 0) {
        report.skipped += 1
        report.entries.push({ id, from: record.businessKey, to, sourceRef, action: 'skipped' })
        continue
      }
      if (record.businessKey === to && record.sourceRef === sourceRef) {
        report.unchanged += 1
        report.entries.push({ id, from: record.businessKey, to, sourceRef, action: 'unchanged' })
        continue
      }
      if (options.dryRun === true) {
        report.rekeyed += 1
        report.entries.push({ id, from: record.businessKey, to, sourceRef, action: 'rekeyed' })
        continue
      }
      try {
        const outcome = await this.serial(record.companyId, async () => await this.rekeyOne(actor, id, to, sourceRef))
        report.rekeyed += 1
        if (outcome === 'collision') report.collisions += 1
        report.entries.push({ id, from: record.businessKey, to, sourceRef, action: outcome })
      } catch (error: unknown) {
        // A conflict found after the claim is a skip, not a half-applied run.
        report.skipped += 1
        report.entries.push({ id, from: record.businessKey, to, sourceRef, action: 'skipped' })
        this.ctx.logger.warn(`faberloom: rekey skipped ${id}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return report
  }

  /**
   * Write one canonical key, resolving a §2.3 collision the way a workspace
   * assignment does: a substitutable holder is superseded, a holder inside an
   * attempt or an execution receives the artifact as a candidate. The claim is
   * taken before the row is rewritten, so a taken key leaves the row untouched.
   * @param actor - the identity that requested the migration, recorded in the audit.
   * @param id - item being rekeyed.
   * @param to - canonical key.
   * @param sourceRef - source reference the key hashes.
   * @returns `rekeyed`, or `collision` when another live item held the key.
   */
  private async rekeyOne(
    actor: BoardActor,
    id: FaberLoomBoardItemId,
    to: string,
    sourceRef: string,
  ): Promise<'rekeyed' | 'collision'> {
    const current = await this.requireItem(id)
    if (stateOf(current) === 'SUSPENDIDO') {
      throw new Error('faberloom: ITEM_SUSPENDED — release the incident before rekeying the item')
    }
    const ownerOf = (record: BoardItemRecord): BoardActor => record.companyId === null
      ? { id: record.ownerId }
      : { id: record.ownerId, companyId: record.companyId }
    const from = current.businessKey
    let action: 'rekeyed' | 'collision' = 'rekeyed'
    if (!TERMINAL.includes(stateOf(current))) {
      const other = await this.findNonTerminal(current.companyId, to, id)
      if (other !== undefined) {
        action = 'collision'
        if (NOT_SUBSTITUTABLE.includes(stateOf(other.record))) {
          await this.mutate(ownerOf(other.record), other.id, 'candidate_arrived', item => ({
            ...item, pendingCandidate: this.candidateOf(current),
          }), { data: { requestedBy: actor.id } })
          await this.mutate(ownerOf(current), id, 'superseded', item => ({
            ...item, state: 'SUSTITUIDO', status: 'completed', iterationDraftKey: null,
          }), { reason: 'rekey-collision', data: { requestedBy: actor.id } })
          await this.transferDrafts(current, id, other.id)
          await this.claimKey(current.companyId, 'bkey', to, other.id)
          if (from !== null && from !== to) await this.release(current.companyId, 'bkey', from)
          return action
        }
        await this.mutate(ownerOf(other.record), other.id, 'superseded', item => ({
          ...item, state: 'SUSTITUIDO', status: 'completed', iterationDraftKey: null, reversalDeadline: null,
        }), { reason: 'rekey-collision', data: { requestedBy: actor.id } })
        await this.releaseScheduledExecution(current.companyId, other.record.effectKey, 'substituted')
        await this.transferDrafts(other.record, other.id, id)
        await this.release(current.companyId, 'bkey', to)
      }
    }
    await this.claimKey(current.companyId, 'bkey', to, id)
    await this.mutate(ownerOf(current), id, 'rekey', item => ({ ...item, businessKey: to, sourceRef }), {
      data: { requestedBy: actor.id, from, to, sourceRef },
    })
    if (from !== null && from !== to) await this.release(current.companyId, 'bkey', from)
    return action
  }

  /**
   * Move the drafts of the item a collision closed to the item that stays live,
   * marked with the version they were written on and the item they came from
   * (§2.3, W-98). A row the source key does not attribute to that item, and a
   * destination key already taken, stay where they are instead of being
   * guessed. The source links no draft afterwards.
   * @param source - record of the item that closed.
   * @param sourceId - its id.
   * @param receivingId - live item that lists the drafts.
   * @returns one reference per moved draft.
   */
  private async transferDrafts(
    source: BoardItemRecord,
    sourceId: FaberLoomBoardItemId,
    receivingId: FaberLoomBoardItemId,
  ): Promise<BoardTransferredDraft[]> {
    const moved: BoardTransferredDraft[] = []
    const iterationDrafts = await this.iterationDrafts()
    const iterationKey = source.iterationDraftKey
    const prefix = `${sourceId}:`
    if (iterationKey !== null && iterationKey.startsWith(prefix)) {
      const iterationId = iterationKey.slice(prefix.length)
      const row = iterationDrafts.get(iterationKey)
      const targetKey = iterationDraftKeyOf(receivingId, iterationId)
      if (row !== undefined && iterationId.length > 0 && row.itemId === sourceId
        && row.iterationId === iterationId && iterationDrafts.get(targetKey) === undefined) {
        const origin = row.transferredFrom === null
          ? sourceId
          : brandString<FaberLoomBoardItemId>(row.transferredFrom)
        await iterationDrafts.put(targetKey, { ...row, itemId: receivingId, transferredFrom: origin })
        await iterationDrafts.delete(iterationKey)
        moved.push({
          kind: 'iteration',
          itemId: receivingId,
          key: targetKey,
          iterationId,
          userId: null,
          baseVersion: row.baseVersion,
          transferredFrom: origin,
        })
      }
    }
    const edits = await this.drafts()
    for (const [key, row] of [...edits.entries()]) {
      if (!key.startsWith(prefix)) continue
      const userId = key.slice(prefix.length)
      const targetKey = this.draftId(receivingId, userId)
      if (userId.length === 0 || row.itemId !== sourceId || row.userId !== userId
        || edits.get(targetKey) !== undefined) continue
      const origin = row.transferredFrom === null
        ? sourceId
        : brandString<FaberLoomBoardItemId>(row.transferredFrom)
      await edits.put(targetKey, { ...row, itemId: receivingId, transferredFrom: origin })
      await edits.delete(key)
      moved.push({
        kind: 'edit',
        itemId: receivingId,
        key: targetKey,
        iterationId: null,
        userId,
        baseVersion: row.baseVersion,
        transferredFrom: origin,
      })
    }
    return moved
  }

  /**
   * Drafts a collision moved to one item from the item it closed (§2.3, W-98).
   * Iteration drafts are listed for every reader of the item; edit drafts only
   * for the caller's own seat, because another user's edits are not theirs to
   * read. Each entry carries the version the draft was written on.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the transferred draft references, empty when none moved here.
   */
  async transferredDrafts(actor: BoardActor, id: FaberLoomBoardItemId): Promise<readonly BoardTransferredDraft[]> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    const now = new Date()
    const drafts = await this.iterationDrafts()
    const listed: BoardTransferredDraft[] = []
    for (const [key, row] of [...drafts.entries()].sort(([left], [right]) => left.localeCompare(right))) {
      if (row.itemId !== id || row.transferredFrom === null || !draftIsRetained(row, now)) continue
      listed.push({
        kind: 'iteration',
        itemId: id,
        key,
        iterationId: row.iterationId,
        userId: null,
        baseVersion: row.baseVersion,
        transferredFrom: brandString<FaberLoomBoardItemId>(row.transferredFrom),
      })
    }
    const own = (await this.drafts()).get(this.draftId(id, actor.id))
    if (own !== undefined && own.transferredFrom !== null) {
      listed.push({
        kind: 'edit',
        itemId: id,
        key: this.draftId(id, actor.id),
        iterationId: null,
        userId: own.userId,
        baseVersion: own.baseVersion,
        transferredFrom: brandString<FaberLoomBoardItemId>(own.transferredFrom),
      })
    }
    return listed
  }

  /** The candidate one item transfers when it cannot replace another (§2.2). */
  private candidateOf(record: BoardItemRecord): BoardCandidate {
    const revision = record.revisions[record.revisions.length - 1]
    return {
      id: randomUUID(),
      hash: record.artifactHash ?? hashOf({ title: record.title }),
      summary: revision?.summary ?? record.title,
      evidence: revision !== undefined ? [...revision.evidence] : [],
      at: new Date().toISOString(),
    }
  }

  /**
   * Refuse an assignment when the destination Space names the accounts it
   * serves and the item belongs to another one (W-59).
   * @param record - the item being assigned.
   * @param space - the resolved destination Space.
   */
  private requireCompatibleAccount(record: BoardItemRecord, space: BoardSpace): void {
    const clients = (space.sources ?? []).filter(source => source.kind === 'mwt-client').map(source => source.id)
    if (clients.length === 0) return
    if (record.accountRef !== null && clients.includes(record.accountRef)) return
    throw new Error('faberloom: ACCOUNT_MISMATCH — the item account is not served by the destination space')
  }

  /**
   * Read the caller's inline-edit draft for one item.
   * @param actor - the authenticated editor.
   * @param id - item id.
   * @returns the draft, or undefined.
   */
  async getEditDraft(actor: BoardActor, id: FaberLoomBoardItemId): Promise<BoardEditDraft | undefined> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    const draft = (await this.drafts()).get(this.draftId(id, actor.id))
    return draft === undefined ? undefined : { ...draft }
  }

  /**
   * Save one draft write, conditional on its revision and writer tab.
   * @param actor - the authenticated editor.
   * @param id - item id.
   * @param input - base version, revision, tab, and changes.
   * @returns the stored draft.
   */
  async saveEditDraft(
    actor: BoardActor,
    id: FaberLoomBoardItemId,
    input: { baseVersion: number; revision: number; writerSession: string; changes: Record<string, BoardEditValue> },
  ): Promise<BoardEditDraft> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, actor)
    if (input.baseVersion !== record.version) {
      throw new Error('faberloom: STALE_REVISION — the draft was made against an older version')
    }
    const table = await this.drafts()
    const key = this.draftId(id, actor.id)
    const existing = table.get(key)
    if (existing !== undefined && existing.writerSession !== input.writerSession) {
      throw new Error('faberloom: WRITER_TAKEN — another tab holds the editor')
    }
    if (existing !== undefined && existing.revision !== input.revision) {
      throw new Error('faberloom: STALE_DRAFT — the draft revision is not current')
    }
    const next: BoardDraftRecord = {
      itemId: id,
      transferredFrom: existing?.transferredFrom ?? null,
      userId: actor.id,
      baseVersion: input.baseVersion,
      revision: (existing?.revision ?? 0) + 1,
      writerSession: input.writerSession,
      changes: { ...input.changes },
      updatedAt: new Date().toISOString(),
    }
    await table.put(key, next)
    return { ...next }
  }

  /**
   * Take the writer seat for one item. A second tab becomes read-only until
   * this call succeeds.
   * @param actor - the authenticated editor.
   * @param id - item id.
   * @param writerSession - the requesting tab.
   * @returns the draft with this tab as writer.
   */
  async takeEditDraft(actor: BoardActor, id: FaberLoomBoardItemId, writerSession: string): Promise<BoardEditDraft> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, actor)
    const table = await this.drafts()
    const key = this.draftId(id, actor.id)
    const existing = table.get(key)
    const next: BoardDraftRecord = {
      itemId: id,
      transferredFrom: existing?.transferredFrom ?? null,
      userId: actor.id,
      baseVersion: existing?.baseVersion ?? record.version,
      revision: (existing?.revision ?? 0) + 1,
      writerSession,
      changes: existing?.changes ?? {},
      updatedAt: new Date().toISOString(),
    }
    await table.put(key, next)
    return { ...next }
  }

  /**
   * Drop the caller's draft.
   * @param actor - the authenticated editor.
   * @param id - item id.
   */
  async discardEditDraft(actor: BoardActor, id: FaberLoomBoardItemId): Promise<void> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, actor)
    await (await this.drafts()).delete(this.draftId(id, actor.id))
  }

  private async clearEditDraft(actor: BoardActor, id: FaberLoomBoardItemId): Promise<void> {
    await (await this.drafts()).delete(this.draftId(id, actor.id))
  }

  // ── Iteration (E14) ─────────────────────────────────────────────────

  /**
   * The validated iteration policy this deployment runs with (D-09, D-10). The
   * panel reads the renewal cadence and the round limit from here instead of
   * carrying its own copy.
   * @returns a copy of the resolved policy.
   */
  iterationPolicy(): IterationPolicy {
    return { ...this.iterationConfig }
  }

  /**
   * Iteration status of one item: attempt phase, lock, rounds, and the retained
   * draft. An expired attempt already reports as paused, which is how the panel
   * offers the draft for recovery (W-44).
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the attempt projection.
   */
  async iterationStatus(actor: BoardActor, id: FaberLoomBoardItemId): Promise<BoardIterationStatus> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    return await this.statusOf(id, record)
  }

  /**
   * What one iteration chat pins above the conversation, filtered by the
   * item's class. The panel already holds this in memory; the chat agent reads
   * it through the MCP tool so it never has to ask the user to repeat the item.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the pinned context, or undefined when the item is gone.
   */
  async iterationContext(actor: BoardActor, id: FaberLoomBoardItemId): Promise<BoardIterationContext | undefined> {
    const record = (await this.items()).get(id)
    if (record === undefined) return undefined
    await this.authorizeRead(record, actor)
    const item = toItem(id, record)
    const restricted = item.dataClassProvisional || item.dataClass === 'N3' || item.dataClass === 'N4'
    const revision = item.revisions[item.revisions.length - 1]
    const draft = await this.getIterationDraft(actor, id).catch(() => undefined)
    return {
      itemId: item.id,
      title: item.title,
      accountRef: item.accountRef,
      spaceId: item.spaceId,
      version: item.version,
      iterationId: item.iterationId,
      generation: item.iterationLockGeneration,
      holderSession: item.iterationLockBy,
      baseVersion: item.iterationBaseVersion,
      rounds: item.iterationRoundCount,
      summary: restricted ? null : revision?.summary ?? '',
      draftSummary: restricted ? null : draft?.summary ?? null,
      evidence: restricted || revision === undefined ? [] : [...revision.evidence],
    }
  }

  /**
   * Start an iteration attempt over the current artifact version (§9.7.1). The
   * attempt needs a space (W-31), mints a new `iterationId`, bumps the lock
   * generation, records the base version and the deadline, and leaves the
   * artifact version untouched (W-11).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - artifact version the caller saw and the tab session.
   * @returns the item and the new attempt.
   */
  async iterate(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardIterateInput): Promise<BoardIterationResult> {
    const now = new Date()
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    requirePending(stateOf(current))
    requireBaseVersion(current, input.baseVersion)
    this.requireIterationSpace(current)
    const iterationId = randomUUID()
    const previousDraftKey = current.iterationDraftKey
    const item = await this.mutate(writer, id, 'iteration.started', (record) => {
      requirePending(stateOf(record))
      requireBaseVersion(record, input.baseVersion)
      this.requireIterationSpace(record)
      return {
        ...record,
        ...attemptFields(record, this.iterationConfig, now, {
          iterationId,
          baseVersion: record.version,
          session: input.actorSession,
        }),
        iterationDraftKey: null,
      }
    }, {
      data: (previous, next) => ({
        iterationId: next.iterationId,
        generation: next.iterationLockGeneration,
        baseVersion: next.iterationBaseVersion,
        session: input.actorSession,
        lockUntil: next.iterationLockUntil,
        previousIterationId: previous.iterationId,
      }),
    })
    await this.archiveIterationDraft(previousDraftKey)
    return { item, status: await this.statusOf(id, await this.requireItem(id)) }
  }

  /**
   * Save the caller's edits as a new version and start the iteration over it.
   * The edits, the version, and the attempt commit in one transform, so a
   * conflict creates no version, applies no transition, and keeps the caller's
   * edits outside the item (W-69).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - expected row and base version, the changes, and the tab session.
   * @returns the item and the new attempt.
   */
  async iterateWithEdits(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardIterateWithEditsInput,
  ): Promise<BoardIterationResult> {
    const now = new Date()
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    requirePending(stateOf(current))
    requireBaseVersion(current, input.baseVersion)
    this.requireIterationSpace(current)
    const iterationId = randomUUID()
    const previousDraftKey = current.iterationDraftKey
    const item = await this.mutate(writer, id, 'iterate_with_edits', (record) => {
      requirePending(stateOf(record))
      requireBaseVersion(record, input.baseVersion)
      this.requireIterationSpace(record)
      const edit = this.editRevision(record, input.changes)
      return {
        ...record,
        ...attemptFields(record, this.iterationConfig, now, {
          iterationId,
          baseVersion: edit.version,
          session: input.actorSession,
        }),
        version: edit.version,
        artifactHash: edit.artifactHash,
        fieldOrigins: edit.fieldOrigins,
        stale: false,
        staleReason: null,
        revisions: [...record.revisions, edit.revision],
        iterationDraftKey: null,
      }
    }, {
      expectedRowVersion: input.expectedRowVersion,
      data: (previous, next) => ({
        iterationId: next.iterationId,
        generation: next.iterationLockGeneration,
        baseVersion: next.iterationBaseVersion,
        version: next.version,
        previousVersion: previous.version,
        session: input.actorSession,
      }),
    })
    await this.archiveIterationDraft(previousDraftKey)
    return { item, status: await this.statusOf(id, await this.requireItem(id)) }
  }

  /**
   * Store one write of the attempt's work as its working draft. A write that no
   * longer matches the live attempt stores the draft of that dead attempt and
   * leaves the item untouched, which is how a late agent answer is kept without
   * reaching the item (W-57). A write from another tab session is refused with
   * `LOCK_HELD` before anything is stored.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - attempt, session, base version, and the fields the caller wrote.
   * @returns the stored draft and whether the item links it.
   */
  async saveIterationDraft(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardIterationDraftInput,
  ): Promise<BoardIterationDraftOutcome> {
    const now = new Date()
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    const drafts = await this.iterationDrafts()
    const key = iterationDraftKeyOf(id, input.iterationId)
    const rejection = attemptRejection(current, input, now)
    const row = (archived: boolean) => draftRecordFor(drafts.get(key), {
      itemId: id,
      iterationId: input.iterationId,
      baseVersion: input.baseVersion,
      summary: input.summary,
      evidence: input.evidence,
      content: input.content,
    }, now, this.iterationConfig, archived)
    if (rejection === 'LOCK_HELD') {
      // Another tab session has no effect: it neither stores a draft nor writes
      // the item, so only the holder's attempt progresses.
      requireAttemptHolder(current, input)
    } else if (rejection !== null) {
      // A dead attempt that the item still links (paused or expired) keeps its
      // draft offered; one the item no longer owns is archived (W-57).
      const stored = row(current.iterationDraftKey !== key)
      await drafts.put(key, stored)
      return { draft: draftOf(key, stored, now), linked: false, code: rejection }
    }
    requireAttemptBase(current, input.baseVersion)
    const stored = row(false)
    await drafts.put(key, stored)
    await this.mutate(writer, id, 'iteration.draft', (record) => {
      requireLiveAttempt(record, input, now)
      requireAttemptBase(record, input.baseVersion)
      return { ...record, iterationDraftKey: key }
    }, { data: { iterationId: input.iterationId, generation: input.generation, draftKey: key } })
    return { draft: draftOf(key, stored, now), linked: true, code: null }
  }

  /**
   * Read one attempt's draft, or the draft the item offers.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @param iterationId - attempt to read; omitted reads the draft the item offers.
   * @returns the draft, or undefined when none is stored or retained.
   */
  async getIterationDraft(
    actor: BoardActor,
    id: FaberLoomBoardItemId,
    iterationId?: string,
  ): Promise<BoardIterationDraft | undefined> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    const now = new Date()
    const drafts = await this.iterationDrafts()
    if (iterationId !== undefined) {
      const key = iterationDraftKeyOf(id, iterationId)
      const storedRow = drafts.get(key)
      return storedRow === undefined || !draftIsRetained(storedRow, now) ? undefined : draftOf(key, storedRow, now)
    }
    return (await this.offeredDraft(id, record, now)) ?? undefined
  }

  /**
   * Route one instruction against the fields an item declares, without writing
   * anything. The detail's instruction box and the iteration chat share this
   * parser, so an instruction that works in one works in the other (§9.7).
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @param text - the instruction the user typed.
   * @returns the changes, or null when the router does not own the sentence.
   */
  async routeInstruction(
    actor: BoardActor,
    id: FaberLoomBoardItemId,
    text: string,
  ): Promise<readonly BoardFieldChange[] | null> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    return routeFieldInstruction(text, declaredItemFields(record))
  }

  /**
   * Attach one chat session to the item's live attempt. The panel calls this
   * when it opens the iteration chat, so the host reaches this exact attempt
   * instead of inferring it from the conversation text (§9.7).
   * @param writer - the acting identity that opened the chat.
   * @param id - item id.
   * @param sessionId - chat session the host reads the attachment by.
   * @returns the attachment written.
   */
  async attachIterationChat(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    sessionId: string,
  ): Promise<BoardIterationChat> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    if (current.iterationId === null
      || current.iterationLockBy === null
      || current.iterationLockUntil === null
      || current.iterationBaseVersion === null) {
      throw new Error('faberloom: NO_ITERATION — the item has no live attempt to attach a chat to')
    }
    if (Date.parse(current.iterationLockUntil) <= Date.now()) {
      throw new Error('faberloom: NO_ITERATION — the attempt lock already expired')
    }
    const actor = this.actorOf(writer)
    const chat: BoardIterationChat = {
      ownerId: actor.id,
      companyId: actor.companyId ?? null,
      itemId: id,
      iterationId: current.iterationId,
      generation: current.iterationLockGeneration,
      holderSession: current.iterationLockBy,
      baseVersion: current.iterationBaseVersion,
    }
    await (await this.iterationChats()).put(sessionId, { ...chat, createdAt: new Date().toISOString() })
    return chat
  }

  /**
   * Apply one deterministic field instruction to the draft of the attempt a
   * chat session is attached to. The host calls this before a model step, so a
   * recognized instruction never reaches the provider.
   * @param sessionId - chat session that typed the instruction.
   * @param text - the instruction.
   * @returns what changed, or undefined when the session holds no attempt or the
   * router does not own the sentence.
   */
  async applyIterationInstruction(sessionId: string, text: string): Promise<BoardInstructionOutcome | undefined> {
    const chat = (await this.iterationChats()).get(sessionId)
    if (chat === undefined) return undefined
    const id = chat.itemId as FaberLoomBoardItemId
    const current = await this.requireItem(id)
    // The attempt moved on (applied, cancelled, or replaced): the attachment no
    // longer names a live draft, so the sentence belongs to the agent.
    if (current.iterationId !== chat.iterationId) return undefined
    const writer: BoardActor = chat.companyId === null
      ? { id: chat.ownerId }
      : { id: chat.ownerId, companyId: chat.companyId }
    this.authorizeWrite(current, writer)
    const draft = await this.getIterationDraft(writer, id, chat.iterationId)
    // What the item declares plus what the draft already carries: an instruction
    // may fix a field of the artifact the draft has not touched yet.
    const fields = [...new Set([...declaredItemFields(current), ...Object.keys(draft?.content ?? {})])]
    const changes = routeFieldInstruction(text, fields)
    if (changes === null) return undefined
    const summary = changes.find(change => change.field === 'summary')
    if (summary !== undefined && typeof summary.value !== 'string') return undefined
    const content = Object.fromEntries(
      changes.filter(change => change.field !== 'summary').map(change => [change.field, change.value]),
    )
    const outcome = await this.saveIterationDraft(writer, id, {
      iterationId: chat.iterationId,
      generation: chat.generation,
      actorSession: chat.holderSession,
      baseVersion: chat.baseVersion,
      ...summary === undefined ? {} : { summary: summary.value as string },
      ...Object.keys(content).length === 0 ? {} : { content },
    })
    return { changes, applied: outcome.linked }
  }

  /**
   * Extend the lock of the live attempt. A stale attempt id, a stale generation,
   * an expired deadline, or another tab session is refused without effects
   * (W-43).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - attempt id, generation, and tab session.
   * @returns the item and the renewed attempt.
   */
  async renewIteration(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardIterationLockInput,
  ): Promise<BoardIterationResult> {
    const now = new Date()
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    requireLiveAttempt(current, input, now)
    const until = lockDeadline(this.iterationConfig, now)
    const item = await this.mutate(writer, id, 'iteration.renewed', (record) => {
      requireLiveAttempt(record, input, now)
      return { ...record, iterationLockUntil: until }
    }, {
      data: { iterationId: input.iterationId, generation: input.generation, lockUntil: until },
    })
    return { item, status: await this.statusOf(id, await this.requireItem(id)) }
  }

  /**
   * Save and exit, carry to SpaceLoom, return without resolving, or record the
   * expiry: the attempt releases its lock and the item returns to the pending
   * column with its draft and any pending candidate untouched (W-67, W-97).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - attempt, generation, session, and the exit the user chose.
   * @returns the item and the released attempt.
   */
  async pauseIteration(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardPauseIterationInput,
  ): Promise<BoardIterationResult> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    requirePausableAttempt(current, input)
    const item = await this.mutate(writer, id, 'iteration.paused', (record) => {
      requirePausableAttempt(record, input)
      return { ...record, ...releasedFields() }
    }, {
      reason: input.reason,
      data: (previous, next) => ({
        iterationId: previous.iterationId,
        generation: previous.iterationLockGeneration,
        draftKey: next.iterationDraftKey,
        lockUntil: previous.iterationLockUntil,
        candidatePending: next.pendingCandidate !== null,
      }),
    })
    return { item, status: await this.statusOf(id, await this.requireItem(id)) }
  }

  /**
   * Discard the attempt's work and release the lock. It requires no pending
   * candidate, or the adopt/keep choice that resolves it in the same commit; it
   * deletes the draft and never changes the version except through adoption
   * (W-41).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - attempt, generation, session, and the optional candidate choice.
   * @returns the item and the released attempt.
   */
  async cancelIteration(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardCancelIterationInput,
  ): Promise<BoardIterationResult> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    requirePausableAttempt(current, input)
    requireCandidateChoice(current, input.candidate)
    const draftKey = current.iterationDraftKey
    const item = await this.mutate(writer, id, 'iteration.cancelled', (record) => {
      requirePausableAttempt(record, input)
      requireCandidateChoice(record, input.candidate)
      const released: BoardItemRecord = { ...record, ...releasedFields(), iterationDraftKey: null }
      const candidate = record.pendingCandidate
      if (candidate !== null && input.candidate?.decision === 'adopt') {
        const version = record.version + 1
        return {
          ...released,
          version,
          artifactHash: candidate.hash,
          pendingCandidate: null,
          fieldOrigins: [],
          revisions: [...record.revisions, {
            version, summary: candidate.summary, evidence: [...candidate.evidence], content: null,
            documentRef: null, at: candidate.at,
          }],
        }
      }
      return { ...released, pendingCandidate: null }
    }, {
      data: (previous, next) => ({
        iterationId: previous.iterationId,
        generation: previous.iterationLockGeneration,
        draftKey: previous.iterationDraftKey,
        choice: input.candidate?.decision ?? null,
        candidateId: previous.pendingCandidate?.id ?? null,
        candidateHash: previous.pendingCandidate?.hash ?? null,
        version: next.version,
      }),
    })
    await this.deleteIterationDraft(draftKey)
    return { item, status: await this.statusOf(id, await this.requireItem(id)) }
  }

  /**
   * Take a new attempt over the draft the item offers: the linked one, or the
   * retained draft of a dead attempt the item never linked, which is otherwise
   * text no command reaches (W-57). When the draft was written against an older
   * version, it is marked outdated and the differences are returned instead of
   * overwriting the newer content (W-68). Starting an attempt never writes the
   * artifact version, so the draft reaches the item only through `applyIteration`.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - base version of the draft the caller saw and the tab session.
   * @returns the item with `started`, or with `outdated` and the differences.
   */
  async resumeIteration(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardResumeIterationInput,
  ): Promise<BoardResumeIterationResult> {
    const now = new Date()
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    requirePending(stateOf(record))
    const offered = await this.offeredRow(id, record, now)
    if (offered === null) throw new Error('faberloom: NO_DRAFT — the item has no retained iteration draft')
    const draftKey = offered.key
    const drafts = await this.iterationDrafts()
    const draft = draftOf(draftKey, offered.row, now)
    if (draft.baseVersion !== input.baseVersion) {
      throw new Error('faberloom: STALE_REVISION — the draft was not written against the version the caller saw')
    }
    if (draft.baseVersion !== record.version) {
      await drafts.put(draftKey, { ...offered.row, outdated: true, updatedAt: now.toISOString() })
      return {
        item: toItem(id, record),
        status: 'outdated',
        differences: draftDifferences(draft, this.contentOf(record)),
      }
    }
    const iterationId = randomUUID()
    const nextKey = iterationDraftKeyOf(id, iterationId)
    await drafts.put(nextKey, {
      ...offered.row,
      iterationId,
      outdated: false,
      archived: false,
      superseded: false,
      updatedAt: now.toISOString(),
      retainUntil: retainUntil(this.iterationConfig, now),
    })
    const linkedKey = record.iterationDraftKey
    const item = await this.mutate(writer, id, 'iteration.resumed', (current) => {
      requirePending(stateOf(current))
      requireBaseVersion(current, input.baseVersion)
      if (current.iterationDraftKey !== linkedKey) {
        throw new Error('faberloom: ITERATION_STALE — the retained draft is not the one the caller resumed')
      }
      return {
        ...current,
        ...attemptFields(current, this.iterationConfig, now, {
          iterationId,
          baseVersion: current.version,
          session: input.actorSession,
        }),
        iterationDraftKey: nextKey,
      }
    }, {
      data: (previous, next) => ({
        iterationId: next.iterationId,
        generation: next.iterationLockGeneration,
        baseVersion: next.iterationBaseVersion,
        previousIterationId: previous.iterationId,
      }),
    })
    await this.deleteIterationDraft(draftKey)
    return { item, status: 'started' }
  }

  /**
   * Take a new attempt over one draft a collision moved to this item (§2.3,
   * W-98). The key must be a draft `transferredDrafts` listed here and inside its
   * retention window, because a key of another item, or one already past D-09, is
   * not work this item may turn into an attempt. When the draft's base version is
   * still current the item links it under the new attempt's key and the attempt
   * starts; otherwise the draft is marked outdated, the differing fields come
   * back, and the item is not written (W-68). Neither outcome writes the artifact
   * version, so the work reaches the item only through `applyIteration`.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - the transferred draft key and the tab opening the attempt.
   * @returns the item with `started`, or with `outdated` and the differences.
   */
  async recoverTransferredDraft(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardRecoverDraftInput,
  ): Promise<BoardRecoverDraftResult> {
    const now = new Date()
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    requirePending(stateOf(record))
    const drafts = await this.iterationDrafts()
    const stored = drafts.get(input.draftKey)
    if (stored === undefined || stored.itemId !== id || stored.transferredFrom === null) {
      throw new Error('faberloom: NO_DRAFT — the draft is not transferred to this item')
    }
    if (!draftIsRetained(stored, now)) {
      throw new Error('faberloom: DRAFT_EXPIRED — the transferred draft is past its retention window')
    }
    const draft = draftOf(input.draftKey, stored, now)
    if (draft.baseVersion !== record.version) {
      await drafts.put(input.draftKey, { ...stored, outdated: true, updatedAt: now.toISOString() })
      return {
        item: toItem(id, record),
        status: 'outdated',
        differences: draftDifferences(draft, this.contentOf(record)),
      }
    }
    const iterationId = randomUUID()
    const nextKey = iterationDraftKeyOf(id, iterationId)
    // The recovered row stops being transferred work: it is the live attempt's
    // draft from here on, and the audit event keeps the item it came from.
    await drafts.put(nextKey, {
      ...stored,
      transferredFrom: null,
      iterationId,
      outdated: false,
      archived: false,
      superseded: false,
      updatedAt: now.toISOString(),
      retainUntil: retainUntil(this.iterationConfig, now),
    })
    const linkedKey = record.iterationDraftKey
    const item = await this.mutate(writer, id, 'iteration.recovered', (current) => {
      requirePending(stateOf(current))
      requireBaseVersion(current, draft.baseVersion)
      if (current.iterationDraftKey !== linkedKey) {
        throw new Error('faberloom: ITERATION_STALE — the item draft changed while the transferred one was recovered')
      }
      return {
        ...current,
        ...attemptFields(current, this.iterationConfig, now, {
          iterationId,
          baseVersion: current.version,
          session: input.actorSession,
        }),
        iterationDraftKey: nextKey,
      }
    }, {
      data: (previous, next) => ({
        iterationId: next.iterationId,
        generation: next.iterationLockGeneration,
        baseVersion: next.iterationBaseVersion,
        session: input.actorSession,
        transferredFrom: stored.transferredFrom,
        transferredKey: input.draftKey,
        previousIterationId: previous.iterationId,
      }),
    })
    await this.deleteIterationDraft(input.draftKey)
    return { item, status: 'started' }
  }

  /**
   * Apply the live attempt: write a new version and hash, count the round,
   * record the learning scope, release the lock, and return to
   * `PENDIENTE_CRITERIO`. A pending candidate must be resolved in the same call,
   * and only the current attempt applies (W-40, W-57).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - attempt, generation, session, base version, optional summary and
   * evidence, the scope, and the choice.
   * @returns the item and the released attempt.
   */
  async applyIteration(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardApplyIterationInput,
  ): Promise<BoardIterationResult> {
    const now = new Date()
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    requireLiveAttempt(current, input, now)
    requireAttemptBase(current, input.baseVersion)
    requireCandidateChoice(current, input.candidate)
    const draftKey = current.iterationDraftKey
    const drafts = await this.iterationDrafts()
    const stored = draftKey === null ? undefined : drafts.get(draftKey)
    const draft = draftKey !== null && stored !== undefined && draftIsRetained(stored, now)
      ? draftOf(draftKey, stored, now)
      : null
    const item = await this.mutate(writer, id, 'iteration.applied', (record) => {
      requireLiveAttempt(record, input, now)
      requireAttemptBase(record, input.baseVersion)
      requireCandidateChoice(record, input.candidate)
      if (record.iterationDraftKey !== draftKey) {
        throw new Error('faberloom: ITERATION_STALE — the attempt draft changed since it was read')
      }
      const released: BoardItemRecord = {
        ...record,
        ...releasedFields(),
        iterationDraftKey: null,
        iterationRoundCount: record.iterationRoundCount + 1,
      }
      const candidate = record.pendingCandidate
      if (candidate !== null && input.candidate?.decision === 'adopt') {
        const adoptedVersion = record.version + 1
        return {
          ...released,
          version: adoptedVersion,
          artifactHash: candidate.hash,
          pendingCandidate: null,
          fieldOrigins: [],
          revisions: [...record.revisions, {
            version: adoptedVersion, summary: candidate.summary, evidence: [...candidate.evidence], content: null,
            documentRef: null, at: candidate.at,
          }],
        }
      }
      const previous = record.revisions[record.revisions.length - 1]
      const currentContent = this.contentOf(record)
      const content = draft === null || draft.content === null ? currentContent : { ...draft.content }
      const summary = input.summary ?? draft?.summary ?? previous?.summary ?? ''
      const evidence = this.iterationEvidence(record, draft, input.evidence)
      const changed = Object.keys(content).filter(key => JSON.stringify(content[key]) !== JSON.stringify(currentContent[key]))
      const version = record.version + 1
      return {
        ...released,
        version,
        artifactHash: hashOf({ summary, evidence, content }),
        pendingCandidate: null,
        fieldOrigins: mergeOrigins(record.fieldOrigins, changed),
        revisions: [...record.revisions, {
          version, summary, evidence, content, documentRef: previous?.documentRef ?? null, at: now.toISOString(),
        }],
      }
    }, {
      data: (previous, next) => ({
        iterationId: previous.iterationId,
        generation: previous.iterationLockGeneration,
        baseVersion: input.baseVersion,
        scope: input.scope,
        choice: input.candidate?.decision ?? null,
        candidateId: previous.pendingCandidate?.id ?? null,
        candidateHash: previous.pendingCandidate?.hash ?? null,
        rounds: next.iterationRoundCount,
        version: next.version,
      }),
    })
    await this.deleteIterationDraft(draftKey)
    return { item, status: await this.statusOf(id, await this.requireItem(id)) }
  }

  /** Refuse to open the chat of an item with no space: the space is assigned first (W-31). */
  private requireIterationSpace(record: BoardItemRecord): void {
    if (record.spaceId === null) {
      throw new Error('faberloom: NO_SPACE — assign the item to a space before iterating')
    }
  }

  /**
   * The evidence one applied version carries: what the caller supplied, else the
   * draft's, else the current revision's, which a version cannot go without.
   */
  private iterationEvidence(
    record: BoardItemRecord,
    draft: BoardIterationDraft | null,
    submitted?: readonly string[],
  ): string[] {
    if (submitted !== undefined) return requireEvidence(submitted)
    if (draft !== null && draft.evidence.length > 0) return [...draft.evidence]
    return requireEvidence(record.revisions[record.revisions.length - 1]?.evidence)
  }

  /** The attempt status of one stored record. */
  private async statusOf(id: FaberLoomBoardItemId, record: BoardItemRecord): Promise<BoardIterationStatus> {
    const now = new Date()
    const offered = await this.offeredRow(id, record, now)
    return iterationStatusOf(
      record,
      offered === null ? null : draftOf(offered.key, offered.row, now),
      this.iterationConfig,
      now,
    )
  }

  /** The draft the item offers, projected for consumers, or null. */
  private async offeredDraft(
    id: FaberLoomBoardItemId,
    record: BoardItemRecord,
    now: Date,
  ): Promise<BoardIterationDraft | null> {
    const offered = await this.offeredRow(id, record, now)
    return offered === null ? null : draftOf(offered.key, offered.row, now)
  }

  /**
   * The stored row of the draft the item offers: the linked one while it is
   * retained, else the most recently written retained draft of the item that no
   * newer attempt replaced and no collision transferred. A draft the item never
   * linked stays reachable this way, so a late answer for a dead attempt is not
   * stranded (W-57); one past its retention window is not offered (D-09).
   * @param id - item id.
   * @param record - the stored item.
   * @param now - the server clock.
   * @returns the draft key and row, or null when the item offers none.
   */
  private async offeredRow(
    id: FaberLoomBoardItemId,
    record: BoardItemRecord,
    now: Date,
  ): Promise<{ readonly key: string; readonly row: BoardIterationDraftRecord } | null> {
    const drafts = await this.iterationDrafts()
    const linkedKey = record.iterationDraftKey
    if (linkedKey !== null) {
      const linked = drafts.get(linkedKey)
      if (linked !== undefined && linked.itemId === id && draftIsRetained(linked, now)) {
        return { key: linkedKey, row: linked }
      }
    }
    let offered: { readonly key: string; readonly row: BoardIterationDraftRecord } | null = null
    for (const [key, row] of drafts.entries()) {
      if (row.itemId !== id || row.superseded || row.transferredFrom !== null) continue
      if (!draftIsRetained(row, now)) continue
      if (offered !== null && Date.parse(row.updatedAt) < Date.parse(offered.row.updatedAt)) continue
      if (offered !== null && Date.parse(row.updatedAt) === Date.parse(offered.row.updatedAt)
        && key.localeCompare(offered.key) >= 0) continue
      offered = { key, row }
    }
    return offered
  }

  private async deleteIterationDraft(key: string | null): Promise<void> {
    if (key === null) return
    await (await this.iterationDrafts()).delete(key)
  }

  /**
   * Mark the draft of an attempt the item no longer owns, so a fresh attempt does
   * not resurface work written against another version (W-57). `superseded` is
   * what keeps it out of the drafts the item offers; it stays stored for its own
   * attempt id.
   * @param key - draft key the item used to link, or null.
   */
  private async archiveIterationDraft(key: string | null): Promise<void> {
    if (key === null) return
    const drafts = await this.iterationDrafts()
    const stored = drafts.get(key)
    if (stored === undefined || stored.superseded) return
    await drafts.put(key, {
      ...stored, archived: true, superseded: true, updatedAt: new Date().toISOString(),
    })
  }

  // ── Execution (E15) ─────────────────────────────────────────────────

  /**
   * The resolved effect policy (D-12): the action types this deployment accepts,
   * the reversal window per action type, the retention of a settled effect
   * record, the timeout one dispatch attempt gets from its adapter, and the lease
   * a crashed acceptance is given.
   * @returns a copy of the resolved policy.
   */
  effectPolicy(): EffectPolicy {
    return {
      actionTypes: [...this.effectConfig.actionTypes],
      reversalWindowMs: { ...this.effectConfig.reversalWindowMs },
      retentionDays: this.effectConfig.retentionDays,
      dispatchTimeoutMs: this.effectConfig.dispatchTimeoutMs,
      reservationLeaseMs: this.effectConfig.reservationLeaseMs,
    }
  }

  /**
   * Whether this deployment offers the §6.4 batch. D-11 keeps it outside the
   * pilot, so the panel hides the selection and the MCP surface does not
   * advertise the tool while it answers false (W-14).
   * @returns whether `approveBulk` is offered.
   */
  bulkApprovalOffered(): boolean {
    return this.bulkApprovalEnabled
  }

  /**
   * Decision deadline of one item under the signed SLA (A-44). The deadline is
   * counted from creation and depends on the severity a human or the classifier
   * assigned; an unclassified item has no deadline, because the queue already
   * ranks it first and inventing one would hide that it was never triaged.
   * @param item - item to evaluate.
   * @param now - evaluation instant; defaults to the server clock.
   * @returns the deadline, its state, and the remaining time, or `null` when the item has no severity.
   */
  slaOf(
    item: FaberLoomBoardItem,
    now: Date = new Date(),
  ): { readonly dueAt: string; readonly state: 'OK' | 'DUE_SOON' | 'OVERDUE'; readonly remainingMs: number } | null {
    if (item.severity === null) return null
    const window = this.slaBySeverityMs[item.severity]
    const created = Date.parse(item.createdAt)
    if (window === undefined || Number.isNaN(created)) return null
    const due = created + window
    const remainingMs = due - now.getTime()
    const state = remainingMs <= 0 ? 'OVERDUE' : remainingMs <= window / 5 ? 'DUE_SOON' : 'OK'
    return { dueAt: new Date(due).toISOString(), state, remainingMs }
  }

  /**
   * The adapters this deployment mounted, one per accepted action type, so an
   * operator can see whether execution is operable before accepting an effect.
   * @returns the registered adapters with their declaration.
   */
  effectAdapters(): readonly { actionType: string; idempotent: boolean; probe: boolean }[] {
    return [...this.adapters.entries()]
      .map(([actionType, adapter]) => ({
        actionType,
        idempotent: adapter.idempotent,
        probe: adapter.probe !== undefined,
      }))
      .sort((left, right) => left.actionType.localeCompare(right.actionType))
  }

  /**
   * Register the adapter of one action type. The registry is mounted from
   * outside the board, the way `registerCheck` mounts a control: a deployment
   * owns the mail, inventory, or shipment client, and the board only decides
   * when to call it. A second adapter for one action type replaces the first.
   * @param actionType - action type the adapter emits (`mail.send`, ...).
   * @param adapter - the implementation.
   * @returns the disposer that removes this registration.
   */
  registerEffectAdapter(actionType: string, adapter: BoardEffectAdapter): () => void {
    const key = this.requireAcceptedActionType(actionType)
    this.adapters.set(key, adapter)
    return () => {
      if (this.adapters.get(key) === adapter) this.adapters.delete(key)
    }
  }

  /**
   * Refuse an action type this deployment does not accept. The accepted set is
   * a Config field whose defaults D-12 signs, so an adapter or an acceptance
   * cannot mint a second spelling of one effect.
   * @param actionType - the caller's action type.
   * @returns the trimmed action type.
   */
  private requireAcceptedActionType(actionType: string): string {
    const key = actionType.trim()
    if (!this.effectActionTypes.has(key)) {
      throw new Error(
        `faberloom: EFFECT_ACTION_UNKNOWN — ${key.length === 0 ? '(empty)' : key} is not an accepted action type,`
        + ` accepted: ${[...this.effectActionTypes].join(', ')}`,
      )
    }
    return key
  }

  /**
   * Ask the mounted access service for the CEO signature W-16 requires before a
   * protected action type leaves. A refusal — missing, revoked, or expired —
   * propagates unchanged, and nothing is written.
   *
   * A deployment that switched the gate off, or that exempted this action type
   * (A-35), records `EXEMPT` instead of skipping silently; a composition without
   * `faberloomAccess` records `UNENFORCED`, because the board does not know
   * which action types are protected there.
   * @param writer - the acting identity; its company scopes the signature.
   * @param actionType - the action type the acceptance names.
   * @returns how the acceptance satisfied W-16.
   */
  private async requireActionSignature(
    writer: BoardWriter,
    actionType: string,
  ): Promise<'SIGNED' | 'EXEMPT' | 'UNENFORCED'> {
    if (!this.ceoSignatureRequired) return 'EXEMPT'
    if (this.ceoSignatureExemptActionTypes.has(actionType)) return 'EXEMPT'
    const access = this.ctx.get('faberloomAccess') as BoardAccess | undefined
    if (access === undefined) return 'UNENFORCED'
    const actor = this.actorOf(writer)
    await access.requireSignature({ id: actor.id, companyId: actor.companyId }, actionType)
    return 'SIGNED'
  }

  /**
   * Approve the exact artifact version and accept one execution for it: the
   * approval, the reservation, and the outbox message are acquired in one
   * command, so a crash cannot leave an authorized item without its intention
   * (§10.1). The reservation is per tenant and `effect_key`, so a competing
   * execution of the same effect is refused with `EFFECT_TAKEN` while it is
   * `RESERVADA` or `DESPACHADA`.
   *
   * When the `faberloomAccess` service is mounted and the gate is on, the
   * acceptance asks it for the CEO signature W-16 requires and lets its refusal
   * propagate unchanged. A deployment that switched the gate off, or exempted
   * this action type (A-35), records `signature: 'EXEMPT'` in the acceptance
   * event; a composition without that service records `UNENFORCED`.
   *
   * The item lands in `DELEGADO_EN_VENTANA` when the action type has a reversal
   * window, and in `EJECUCION_PENDIENTE` when it has none (D-12). The controls
   * run again immediately before the transition, exactly as `approve` does.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - approval expectations, execution identity, and destination.
   * @returns the item, its reservation, and its outbox message.
   */
  async approveWithExecution(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardExecutionInput,
  ): Promise<BoardEffectExecution> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    this.requireHumanWriter(writer)
    this.requireRowVersion(current, input.expectedRowVersion)
    this.requireApprovable(current, input)
    this.requireApprovalPreview(this.approvalItem(id, current), input.expectedFingerprint)
    const identity = this.requireEffectIdentity(current, input)
    const signature = await this.requireActionSignature(writer, identity.actionType)
    const confirmations = input.confirmations ?? []
    const report = await this.evaluateChecks(current, id)
    this.requireChecksPassable(report, confirmations)

    return await this.serial(current.companyId, async () => {
      const latest = await this.requireItem(id)
      this.authorizeWrite(latest, writer)
      this.requireRowVersion(latest, input.expectedRowVersion)
      this.requireApprovable(latest, input)
      const reservations = await this.effectReservations()
      const key = reservationKeyOf(latest.companyId, identity.effectKey)
      const held = reservations.get(key)
      if (held !== undefined && reservationIsLive(held.status) && held.executionId !== identity.executionId) {
        throw new Error(
          `faberloom: EFFECT_TAKEN — the effect ${identity.effectKey} is held by execution ${held.executionId}`,
        )
      }

      const now = new Date()
      const windowMs = reversalWindowMs(this.effectConfig, identity.actionType)
      const deadline = reversalDeadlineOf(this.effectConfig, identity.actionType, now)
      const at = now.toISOString()
      const reservation: EffectReservationRecord = {
        companyId: latest.companyId,
        effectKey: identity.effectKey,
        actionType: identity.actionType,
        destination: identity.destination,
        businessKey: identity.businessKey,
        artifactHash: identity.artifactHash,
        executionId: identity.executionId,
        itemId: id,
        idempotencyKey: identity.idempotencyKey,
        authorization: identity.authorization,
        status: 'RESERVADA',
        outcome: null,
        reversalDeadline: deadline,
        dispatchedAt: null,
        releasedAt: null,
        releaseReason: null,
        closedAt: null,
        closedBy: null,
        closeReason: null,
        settledAt: null,
        createdAt: held?.createdAt ?? at,
        updatedAt: at,
        retainUntil: retainUntilOf(this.effectConfig, now),
      }
      if (held === undefined) await reservations.put(key, reservation)
      else await reservations.update(key, () => reservation)

      const messages = await this.effectMessages()
      const messageKey = outboxKeyOf(latest.companyId, identity.effectKey)
      const previousMessage = messages.get(messageKey)
      const message: EffectOutboxRecord = {
        companyId: latest.companyId,
        effectKey: identity.effectKey,
        executionId: identity.executionId,
        itemId: id,
        actionType: identity.actionType,
        destination: identity.destination,
        idempotencyKey: identity.idempotencyKey,
        status: 'PENDIENTE',
        dispatchable: true,
        attempts: previousMessage?.attempts ?? 0,
        backoffUntil: null,
        reason: null,
        ref: null,
        createdAt: previousMessage?.createdAt ?? at,
        updatedAt: at,
        dispatchedAt: null,
        settledAt: null,
        retainUntil: retainUntilOf(this.effectConfig, now),
      }
      if (previousMessage === undefined) await messages.put(messageKey, message)
      else await messages.update(messageKey, () => message)

      try {
        const item = await this.mutate(writer, id, 'effect.accepted', (record) => {
          this.requireApprovable(record, input)
          return {
            ...record,
            state: deadline === null ? 'EJECUCION_PENDIENTE' : 'DELEGADO_EN_VENTANA',
            status: 'in_progress',
            approvedRevision: record.version,
            approvalEvidence: approvalEvidence(this.actorOf(writer).id, record.version, input.expectedArtifactHash),
            stale: false,
            staleReason: null,
            executionId: identity.executionId,
            effectKey: identity.effectKey,
            actionType: identity.actionType,
            reversalDeadline: deadline,
            executionOutcome: null,
          }
        }, {
          expectedRowVersion: input.expectedRowVersion,
          data: {
            ...this.checkEventData(report, confirmations) ?? {},
            effectKey: identity.effectKey,
            executionId: identity.executionId,
            actionType: identity.actionType,
            destination: identity.destination,
            idempotencyKey: identity.idempotencyKey,
            windowMs,
            reversalDeadline: deadline,
            authorization: identity.authorization,
            signature,
          },
        })
        return { item, reservation: toReservation(reservation), message: toMessage(message) }
      } catch (error) {
        // The acceptance did not commit, so neither row may outlive it.
        await this.cancelMessage(latest.companyId, identity.effectKey, 'ACCEPTANCE_FAILED')
        await this.releaseReservation(latest.companyId, identity.effectKey, 'acceptance-failed')
        throw error
      }
    })
  }

  /**
   * Revert a delegated execution inside its window. The effect has not happened
   * and cannot have happened, so the reservation is released and the outbox
   * message cancelled; a revert at or after the deadline is refused (W-18) and
   * a delegated item with no recorded deadline is refused outright (W-17).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - optimistic token and optional reason.
   * @returns the item back in `PENDIENTE_CRITERIO`.
   */
  async revert(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardRevertInput = {}): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    const effectKey = current.effectKey
    return await this.serial(current.companyId, async () => {
      const latest = await this.requireItem(id)
      this.authorizeWrite(latest, writer)
      const now = new Date()
      const deadline = this.requireDelegatedDeadline(latest)
      if (now.getTime() >= Date.parse(deadline)) {
        throw new Error('faberloom: WINDOW_EXPIRED — the reversal window closed; only expiry applies')
      }
      if (effectKey !== null) {
        const held = (await this.effectReservations()).get(reservationKeyOf(latest.companyId, effectKey))
        if (held !== undefined && held.status === 'DESPACHADA') {
          throw new Error('faberloom: EFFECT_DISPATCHED — only reconciliation settles a dispatched effect')
        }
      }
      const item = await this.mutate(writer, id, 'revert', (record) => {
        const recordDeadline = this.requireDelegatedDeadline(record)
        if (now.getTime() >= Date.parse(recordDeadline)) {
          throw new Error('faberloom: WINDOW_EXPIRED — the reversal window closed; only expiry applies')
        }
        return {
          ...record,
          state: 'PENDIENTE_CRITERIO',
          status: 'waiting_approval',
          approvedRevision: null,
          effectKey: null,
          reversalDeadline: null,
          executionOutcome: null,
        }
      }, {
        expectedRowVersion: input.expectedRowVersion,
        reason: input.reason ?? null,
        data: { effectKey, reversalDeadline: deadline },
      })
      await this.cancelMessage(latest.companyId, effectKey, 'REVERTED')
      await this.releaseReservation(latest.companyId, effectKey, 'reverted')
      return item
    })
  }

  /**
   * Expire the reversal window: the item moves to `EJECUCION_PENDIENTE` and the
   * effect becomes dispatchable. An item whose window is still open is refused
   * with `WINDOW_OPEN`, and one that is not delegated with `NOT_DELEGATED`, so a
   * revert and an expiry produce exactly one transition (W-18).
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns the item in `EJECUCION_PENDIENTE`.
   */
  async expireWindow(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    const actor = this.actorOf(writer)
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    return await this.serial(current.companyId, async () => {
      const latest = await this.requireItem(id)
      this.authorizeWrite(latest, writer)
      const now = new Date()
      return await this.commitItem(id, 'window.expired', actor.id, (record) => {
        const deadline = this.requireClosedWindow(record, now)
        return this.expiredRecord(record, deadline, actor.id)
      }, { data: { effectKey: latest.effectKey, reversalDeadline: latest.reversalDeadline } })
    })
  }

  /**
   * Run the controls again before the effect leaves (W-50, W-75). A blocking
   * failure, a declared control with no adapter, or a confirmation failure the
   * approval never accepted invalidates the acceptance: the item returns to
   * `PENDIENTE_CRITERIO`, the reservation is released, and the message is
   * cancelled, so a fresh approval of the same effect is accepted (W-95).
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns whether the effect may still leave, and the item after the attempt.
   */
  async revalidateEffect(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<BoardEffectRevalidation> {
    const actor = this.actorOf(writer)
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    this.requireAcceptedExecution(current)
    const failure = await this.revalidateForDispatch(current, id)
    if (failure === null) return { ok: true, item: toItem(id, current) }
    return await this.serial(current.companyId, async () => {
      const latest = await this.requireItem(id)
      this.authorizeWrite(latest, writer)
      const item = await this.invalidateAcceptance(latest, id, actor.id, failure, current.rowVersion)
      await this.cancelMessage(latest.companyId, latest.effectKey, 'REVALIDATION_FAILED')
      await this.releaseReservation(latest.companyId, latest.effectKey, 'revalidation-failed')
      return { ok: false, item }
    })
  }

  /**
   * Consent to emit one effect: the outbox consumer. Before it calls the
   * adapter it verifies, inside one tenant section, that the message is
   * dispatchable, that the reservation is still `RESERVADA` for this execution,
   * that the item still authorizes the effect, and that the controls still
   * pass. Any failed check emits nothing, releases the reservation, and marks
   * the message non-dispatchable (W-95, W-102).
   *
   * An item still inside its reversal window keeps the message `PENDIENTE` and
   * reports `WINDOW_OPEN`: nothing leaves before `reversal_deadline` (W-19).
   * @param actor - the tenant the consumer acts for.
   * @param effectKey - effect to emit.
   * @returns what the attempt produced.
   */
  async dispatchEffect(actor: BoardActor, effectKey: string): Promise<BoardDispatchOutcome> {
    const messageKey = outboxKeyOf(actor.companyId ?? null, effectKey)
    const message = (await this.effectMessages()).get(messageKey)
    if (message === undefined || message.companyId !== (actor.companyId ?? null)) {
      throw new Error(`faberloom: NOT_FOUND — outbox message ${effectKey} not found`)
    }
    return await this.serial(message.companyId, async () => await this.dispatchOne(actor, messageKey, effectKey))
  }

  /**
   * The messages this tenant may still emit, oldest first. A cancelled,
   * dispatched, or failed message is not listed: it is not dispatchable.
   * @param actor - the tenant the consumer acts for.
   * @returns the dispatchable messages.
   */
  async pendingEffects(actor: BoardActor): Promise<readonly BoardOutboxMessage[]> {
    const tenant = actor.companyId ?? null
    const pending: BoardOutboxMessage[] = []
    for (const [, row] of (await this.effectMessages()).entries()) {
      if (row.companyId !== tenant) continue
      if (!messageIsDispatchable(row.status, row.dispatchable)) continue
      pending.push(toMessage(row))
    }
    return pending.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
  }

  /**
   * One outbox pass: try every pending message the backoff allows, oldest
   * first. A refusal raises one visible alert for a missing adapter and waits
   * out the backoff, so a misconfigured deployment is visible instead of
   * retrying in a hot loop. Emitting never crosses tenants: each message is
   * dispatched under the tenant that owns it.
   * @returns how many messages were attempted and how they ended.
   */
  async sweepEffects(): Promise<{ attempted: number; dispatched: number; refused: number }> {
    const messages = await this.effectMessages()
    const now = Date.now()
    const result = { attempted: 0, dispatched: 0, refused: 0 }
    for (const [, row] of messages.entries()) {
      if (!messageIsDispatchable(row.status, row.dispatchable)) continue
      // The first attempt is immediate. A row the consumer already refused keeps
      // quiet until its backoff expires, so a missing adapter cannot spin.
      if (row.backoffUntil !== null && Date.parse(row.backoffUntil) > now) continue
      result.attempted += 1
      const actor: BoardActor = { id: EFFECT_CONSUMER, companyId: row.companyId ?? undefined }
      try {
        const outcome = await this.dispatchEffect(actor, row.effectKey)
        if (outcome.dispatched) {
          result.dispatched += 1
          continue
        }
        result.refused += 1
        await this.recordRefusal(row, outcome)
      } catch (error) {
        result.refused += 1
        await this.recordRefusal(row, {
          dispatched: false,
          code: 'NOT_AUTHORIZED',
          item: null,
          outcome: null,
          detail: error instanceof Error ? error.message : String(error),
        })
      }
    }
    return result
  }

  /**
   * Keep a refused message pending but quiet for one backoff window, and make a
   * missing adapter visible once.
   * @param message - the outbox row that was refused.
   * @param outcome - what the dispatch attempt answered.
   */
  private async recordRefusal(message: EffectOutboxRecord, outcome: BoardDispatchOutcome): Promise<void> {
    if (outcome.code === 'EFFECT_NO_ADAPTER') {
      await this.raiseAlert({
        companyId: message.companyId,
        effectKey: message.effectKey,
        itemId: message.itemId,
        executionId: message.executionId,
        kind: 'DISPATCH_REFUSED',
        outcome: null,
        detail: outcome.detail ?? 'no adapter serves this action type',
        actorId: EFFECT_CONSUMER,
      }).catch(() => undefined)
    }
    const messages = await this.effectMessages()
    await messages
      .update(outboxKeyOf(message.companyId, message.effectKey), current => ({
        ...current,
        backoffUntil: new Date(Date.now() + this.dispatchBackoffMs).toISOString(),
        updatedAt: new Date().toISOString(),
      }))
      .catch(() => undefined)
  }

  /**
   * Record that an actor opened a restricted item (N3/N4). The audit trail is
   * the requirement, but a panel re-reading the same item must not flood it, so
   * one event per actor, item, and hour is kept. The row version does not move:
   * a read is not a command, and moving it would make every open tab stale.
   *
   * In `on` the event belongs to `mesa_events`: the board asks the Mesa to
   * append it and sends no identity, so the API derives the actor from the
   * credential and enforces the hourly window under the item lock. The local
   * copy is not written by this path: it is a backup, never the audit trail.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @param detail - what the read was for (the panel's zone, if known).
   */
  async noteAccess(actor: BoardActor, id: FaberLoomBoardItemId, detail: string): Promise<void> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    if (record.dataClass !== 'N3' && record.dataClass !== 'N4') return
    if (this.remoteModeSetting === 'on') {
      // Sin escritor: el actor viaja en la credencial del adaptador. La ruta de
      // la Mesa deduplica por actor e hora, así que dos procesos no inflan la
      // auditoría aunque los dos pregunten.
      await this.remoteCall('noteAccess', () => this.remote().noteAccess(undefined, id, detail))
      return
    }
    const hourAgo = Date.now() - 3_600_000
    const recent = record.events.some(event =>
      event.command === 'access'
      && event.actor === actor.id
      && Date.parse(event.at) >= hourAgo,
    )
    if (recent) return
    await this.serial(record.companyId, async () => {
      await (await this.items()).update(id, (current) => {
        const event = this.event({
          command: 'access',
          actor: actor.id,
          fromState: stateOf(current),
          toState: stateOf(current),
          revision: current.version,
          artifactHash: current.artifactHash,
          data: { detail },
        })
        return { ...current, events: [...current.events, event].slice(-this.eventCap) }
      })
    })
  }

  /**
   * The saved views of one identity, by name. A view stores only filters: it
   * never stores items or counts, so a shared item cannot leak through it.
   * @param actor - the owner whose views are read.
   * @returns the views, sorted by name.
   */
  async listViews(actor: BoardActor): Promise<readonly BoardView[]> {
    const table = await this.views()
    const views: BoardView[] = []
    for (const [, record] of table.entries()) {
      if (record.ownerId !== actor.id) continue
      views.push(toView(record))
    }
    return views.sort((left, right) => left.name.localeCompare(right.name))
  }

  /**
   * Save or replace one named view of the identity.
   * @param actor - the owner saving the view.
   * @param name - name the owner chose; empty names are refused.
   * @param filters - filters the view restores.
   * @returns the owner's views after the write.
   */
  async saveView(actor: BoardActor, name: string, filters: BoardViewFilters): Promise<readonly BoardView[]> {
    const trimmed = name.trim()
    if (trimmed.length === 0) throw new Error('faberloom: NAME_REQUIRED — a saved view needs a name')
    if (trimmed.length > 64) throw new Error('faberloom: NAME_INVALID — a saved view name is at most 64 characters')
    const table = await this.views()
    const key = viewKeyOf(actor.id, trimmed)
    const previous = table.get(key)
    const at = new Date().toISOString()
    await table.put(key, {
      ownerId: actor.id,
      name: trimmed,
      filters: {
        spaceId: filters.spaceId,
        accountRef: filters.accountRef,
        assigneeId: filters.assigneeId,
        severity: filters.severity,
        due: filters.due,
      },
      createdAt: previous?.createdAt ?? at,
      updatedAt: at,
    })
    return await this.listViews(actor)
  }

  /**
   * Remove one named view of the identity.
   * @param actor - the owner removing the view.
   * @param name - name to remove.
   * @returns the owner's views after the write.
   */
  async removeView(actor: BoardActor, name: string): Promise<readonly BoardView[]> {
    await (await this.views()).delete(viewKeyOf(actor.id, name.trim()))
    return await this.listViews(actor)
  }

  /**
   * Everything one item's external effect looks like to the panel: the
   * reservation, the outbox message, the visible alerts, whether a dispatched
   * effect still awaits reconciliation, the action type, and the declaration of
   * the adapter that serves it.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the effect projection, or null when the item authorized none.
   */
  async effectStatus(actor: BoardActor, id: FaberLoomBoardItemId): Promise<BoardEffectStatus | null> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    const effectKey = record.effectKey
    if (effectKey === null) return null
    return await this.projectEffect(record, effectKey)
  }

  /**
   * The effect projection of one item whose key is known. A probe answers with
   * the same projection as a read, so the panel refreshes from one value.
   * @param record - the stored item.
   * @param effectKey - the effect the item authorized.
   * @returns the effect projection.
   */
  private async projectEffect(record: BoardItemRecord, effectKey: string): Promise<BoardEffectStatus> {
    const reservation = (await this.effectReservations()).get(reservationKeyOf(record.companyId, effectKey))
    const message = (await this.effectMessages()).get(outboxKeyOf(record.companyId, effectKey))
    const alerts: BoardEffectAlert[] = []
    for (const [, row] of (await this.effectAlerts()).entries()) {
      if (row.companyId !== record.companyId || row.effectKey !== effectKey) continue
      alerts.push(toAlert(row))
    }
    const actionType = reservation?.actionType ?? message?.actionType ?? null
    return {
      effectKey,
      actionType,
      reversalDeadline: record.reversalDeadline,
      executionOutcome: record.executionOutcome,
      reservation: reservation === undefined ? null : toReservation(reservation),
      message: message === undefined ? null : toMessage(message),
      alerts: alerts.sort((left, right) => left.updatedAt.localeCompare(right.updatedAt)),
      reconciliationOpen: reservation !== undefined && reservation.status === 'DESPACHADA',
      adapter: this.adapterStatusOf(actionType),
    }
  }

  /**
   * The declaration of the adapter that serves one action type, read from the
   * registry the dispatcher itself reads. A client therefore states the
   * destination's idempotency and probe support from the board instead of
   * keeping a list of its own (W-21).
   * @param actionType - action type of the effect, or null when none is known.
   * @returns the adapter status, or null when no adapter serves the type.
   */
  private adapterStatusOf(actionType: string | null): BoardEffectAdapterStatus | null {
    if (actionType === null) return null
    const adapter = this.adapters.get(actionType)
    if (adapter === undefined) return null
    return { actionType, idempotent: adapter.idempotent, probe: adapter.probe !== undefined }
  }

  /**
   * Reconcile a dispatched effect with what the destination reports.
   * `CONFIRMADO` closes the item as `EJECUTADO`; `FALLIDO` moves it to
   * `ERROR_RECUPERABLE` with that outcome, which is what makes a retry legal;
   * `DESCONOCIDO` records the attempt and leaves the item in its unknown state
   * (W-21, W-76).
   *
   * A reconciliation after an administrative close updates the outcome, raises
   * a visible alert, writes an audit event, and never reopens the item (W-85).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - the outcome the destination reported.
   * @returns the item after the reconciliation.
   */
  async reconcile(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardReconcileInput): Promise<FaberLoomBoardItem> {
    const actor = this.actorOf(writer)
    const current = await this.requireItem(id)
    this.authorizeOwnerOrAdmin(current, writer, 'settle the item')
    const effectKey = current.effectKey
    if (effectKey === null) throw new Error('faberloom: NO_EFFECT — the item holds no reserved effect')
    const held = (await this.effectReservations()).get(reservationKeyOf(current.companyId, effectKey))
    if (held === undefined) throw new Error('faberloom: NO_EFFECT — the item holds no reserved effect')
    const message = (await this.effectMessages()).get(outboxKeyOf(current.companyId, effectKey))
    const dispatched = held.status === 'DESPACHADA' || message?.status === 'DESPACHADO'
    if (!dispatched) throw new Error('faberloom: NO_EFFECT — the effect was never dispatched')
    const closed = held.closedAt !== null
    const late = closed && input.outcome !== 'DESCONOCIDO'
    const command = late ? 'effect.late_confirmation' : 'effect.reconciled'
    return await this.serial(current.companyId, async () => {
      const item = await this.commitItem(id, command, actor.id, record => this.outcomeRecord(record, {
        command,
        actorId: actor.id,
        outcome: input.outcome,
        detail: input.detail ?? null,
      }), {
        expectedRowVersion: input.expectedRowVersion,
        data: {
          effectKey,
          executionId: held.executionId,
          outcome: input.outcome,
          ref: input.ref ?? null,
          detail: input.detail ?? null,
          closed,
        },
      })
      await this.settleMessage(
        outboxKeyOf(current.companyId, effectKey),
        messageStatusFor(input.outcome),
        input.outcome === 'DESCONOCIDO' ? 'OUTCOME_UNKNOWN' : null,
        input.ref ?? null,
      )
      await this.settleReservation(reservationKeyOf(current.companyId, effectKey), input.outcome)
      if (late) {
        await this.raiseAlert({
          companyId: current.companyId,
          effectKey,
          itemId: id,
          executionId: held.executionId,
          kind: 'LATE_CONFIRMATION',
          outcome: input.outcome,
          detail: input.detail ?? null,
          actorId: actor.id,
        })
      }
      await this.enforceAutonomy(item, held.executionId, id)
      return item
    })
  }

  /**
   * After a settled effect, ask autonomy whether the unit lost its delegation
   * and, when a rate or sample suspension is in force, return the agent to
   * «propone» and pause its active routines. The board owns no scheduler; this
   * is the production caller that makes the suspension happen without a human.
   * @param item - the item whose effect settled.
   */
  private async enforceAutonomy(
    item: {
      readonly ownerId: string
      readonly companyId: string | null
      readonly spaceId: string | null
      readonly assigneeId: string | null
      readonly actionType: string
      readonly routineId: string | null
      readonly routineVersion: number | null
      readonly title: string
      readonly origin?: { readonly kind: string } | null
    },
    executionId: string,
    itemId: FaberLoomBoardItemId,
  ): Promise<void> {
    if (item.spaceId === null || item.assigneeId === null || item.companyId === null) return
    const autonomy = this.ctx.get('faberloomAutonomy') as {
      ensureUnit?: (
        actor: { readonly id: string; readonly companyId?: string },
        ref: {
          readonly tenantId: string
          readonly spaceId: string
          readonly agentId: string
          readonly actionType: string
          readonly routineId?: string | null
          readonly routineVersion?: number | null
        },
      ) => Promise<unknown>
      recordUsage?: (
        actor: { readonly id: string; readonly companyId?: string },
        input: {
          readonly tenantId: string
          readonly spaceId: string
          readonly routineId: string
          readonly routineVersion: number
          readonly executionId: string
          readonly stepId: string
          readonly agentId: string
          readonly actionType: string
          readonly source: 'dispatcher' | 'inbound' | 'manual' | 'shadow'
          readonly cost: number | null
          readonly currency: string | null
        },
      ) => Promise<unknown>
      assess(
        actor: { readonly id: string; readonly companyId?: string },
        ref: {
          readonly tenantId: string
          readonly spaceId: string
          readonly agentId: string
          readonly actionType: string
          readonly routineId?: string | null
          readonly routineVersion?: number | null
        },
      ): Promise<{ readonly suspension: { readonly cause?: string | null } | null }>
    } | undefined
    if (autonomy === undefined) return
    // A normal item has no registered unit yet; registration is idempotent and
    // makes the assessment below find the unit instead of swallowing UNIT_NOT_FOUND.
    await autonomy.ensureUnit?.(
      { id: 'automatic', companyId: item.companyId },
      {
        tenantId: item.companyId,
        spaceId: item.spaceId,
        agentId: item.assigneeId,
        actionType: item.actionType,
        routineId: item.routineId,
        routineVersion: item.routineVersion,
      },
    ).catch(() => undefined)
    // The settled effect is one measured unit of work. The board has no real
    // cost from the destination, so it records the absence instead of a zero.
    if (autonomy.recordUsage !== undefined && item.routineId !== null && item.routineVersion !== null) {
      await autonomy.recordUsage(
        { id: 'automatic', companyId: item.companyId },
        {
          tenantId: item.companyId,
          spaceId: item.spaceId,
          routineId: item.routineId,
          routineVersion: item.routineVersion,
          executionId,
          // One effect per item: two items of the same execution are two rows.
          stepId: `item:${itemId}`,
          agentId: item.assigneeId,
          actionType: item.actionType,
          source: item.origin !== null && item.origin !== undefined && item.origin.kind === 'manual'
            ? 'manual'
            : item.origin !== null && item.origin !== undefined ? 'inbound' : 'dispatcher',
          cost: null,
          currency: null,
        },
      ).catch(() => undefined)
    }
    const report = await autonomy.assess(
      { id: 'automatic', companyId: item.companyId },
      {
        tenantId: item.companyId,
        spaceId: item.spaceId,
        agentId: item.assigneeId,
        actionType: item.actionType,
        routineId: item.routineId,
        routineVersion: item.routineVersion,
      },
    ).catch(() => undefined)
    if (report === undefined || report.suspension === null) return
    // The retained proposals are visible in the Mesa: publish the one notice
    // state that offers «Pedir corrección» (CA-34).
    const notices = this.ctx.get('faberloomNotices') as {
      publish?: (input: {
        readonly ownerId: string
        readonly kind: string
        readonly title: string
        readonly body: string
        readonly source?: string
        readonly dedupeKey?: string
      }) => Promise<unknown>
    } | undefined
    if (notices?.publish !== undefined) {
      await notices.publish({
        ownerId: item.ownerId,
        kind: 'routine-contained',
        title: 'Una rutina quedó contenida',
        body: `El efecto de «${item.title}» volvió a Propone; revisá las propuestas retenidas.`,
        source: itemId,
        dedupeKey: `routine-contained:${itemId}`,
      }).catch(() => undefined)
    }
    const spaces = this.ctx.get('faberloomSpaces') as {
      get?: (
        actor: BoardActor,
        spaceId: string,
      ) => Promise<{ readonly ownerId: string; readonly companyId: string | undefined }>
      agentPermission?: (
        actor: BoardActor,
        spaceId: string,
        agentId: string,
      ) => Promise<string>
      setAgentPermission?: (
        actor: BoardActor,
        spaceId: string,
        agentId: string,
        level: string,
      ) => Promise<unknown>
    } | undefined
    if (spaces?.agentPermission === undefined || spaces.setAgentPermission === undefined) return
    // The item may belong to a member; the permission and the routines belong to
    // the Space owner, so resolve it before changing anything.
    const reader = { id: item.ownerId, companyId: item.companyId }
    const space = await spaces.get?.(reader, item.spaceId).catch(() => undefined)
    const owner = {
      id: space?.ownerId ?? item.ownerId,
      companyId: space?.companyId ?? item.companyId,
    }
    const current = await spaces.agentPermission(owner, item.spaceId, item.assigneeId).catch(() => undefined)
    if (current === 'propone') return
    await spaces.setAgentPermission(owner, item.spaceId, item.assigneeId, 'propone').catch(() => undefined)
    const routines = this.ctx.get('faberloomRoutines') as {
      listRoutines?: (ownerId: string) => Promise<readonly { readonly id: string; readonly spaceId: string | null; readonly status: string }[]>
      pauseRoutine?: (ownerId: string, id: string) => Promise<unknown>
    } | undefined
    if (routines?.listRoutines === undefined || routines.pauseRoutine === undefined) return
    const list = await routines.listRoutines(owner.id).catch(() => [])
    for (const routine of list) {
      if (routine.spaceId !== item.spaceId || routine.status !== 'active') continue
      await routines.pauseRoutine(owner.id, routine.id).catch(() => undefined)
    }
  }

  /**
   * Ask the destination what became of a dispatched effect and settle the
   * answer (§9.8). Only an adapter that declares `probe` can be asked; without
   * one the command writes nothing, so the operator keeps stating the outcome,
   * and the returned projection says so through `adapter.probe`. The answer is
   * one of the three outcomes the contract names: `CONFIRMADO` and `FALLIDO`
   * settle the effect, and `DESCONOCIDO` — including a throw, an abort, or the
   * dispatch timeout — records the attempt and leaves the item where it is
   * (W-21, W-76).
   *
   * The answer is settled through {@link reconcile}, so a probed outcome takes
   * the same audit event, alert, and reservation transition as an operator's.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - optimistic token.
   * @returns the effect projection after the answer.
   */
  async probeEffect(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardRetryInput = {}): Promise<BoardEffectStatus> {
    const current = await this.requireItem(id)
    this.authorizeOwnerOrAdmin(current, writer, 'settle the item')
    const effectKey = current.effectKey
    if (effectKey === null) throw new Error('faberloom: NO_EFFECT — the item holds no reserved effect')
    const held = (await this.effectReservations()).get(reservationKeyOf(current.companyId, effectKey))
    if (held === undefined) throw new Error('faberloom: NO_EFFECT — the item holds no reserved effect')
    const adapter = this.adapters.get(held.actionType)
    const probe = adapter?.probe?.bind(adapter)
    if (probe !== undefined) {
      const message = (await this.effectMessages()).get(outboxKeyOf(current.companyId, effectKey))
      // A dispatched effect keeps its message; a reservation that outlived its
      // message still names the effect the destination deduped on.
      const dispatch: BoardEffectDispatch = message === undefined
        ? {
          effectKey,
          executionId: held.executionId,
          itemId: id,
          ownerId: current.ownerId,
          companyId: current.companyId,
          actionType: held.actionType,
          destination: held.destination,
          idempotencyKey: held.idempotencyKey,
          attempt: 0,
        }
        : this.dispatchOf(message, message.attempts, current.ownerId)
      const answer = await this.callAdapter((asked, options) => probe(asked, options), dispatch)
      await this.reconcile(writer, id, {
        ...input.expectedRowVersion === undefined ? {} : { expectedRowVersion: input.expectedRowVersion },
        outcome: answer.status,
        ...answer.ref === undefined ? {} : { ref: answer.ref },
        ...answer.detail === undefined ? {} : { detail: answer.detail },
      })
    }
    const item = await this.requireItem(id)
    return await this.projectEffect(item, effectKey)
  }

  /**
   * Retry a failed execution. The retry keeps the original `executionId`, the
   * same reservation, and the same idempotency key (W-84, W-77); it moves the
   * item back to `EJECUCION_PENDIENTE` so the consumer may emit it again.
   *
   * An unknown outcome is refused with `OUTCOME_UNKNOWN` unless the adapter of
   * that action type declares the destination idempotent, because a destination
   * that may already have the effect cannot be sent twice (W-21).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - optimistic token.
   * @returns the item in `EJECUCION_PENDIENTE`.
   */
  async retry(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardRetryInput = {}): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    const effectKey = current.effectKey
    if (effectKey === null) throw new Error('faberloom: NO_EFFECT — the item holds no effect to retry')
    const reservations = await this.effectReservations()
    const reservationKey = reservationKeyOf(current.companyId, effectKey)
    const held = reservations.get(reservationKey)
    if (held === undefined) throw new Error('faberloom: NO_EFFECT — the item holds no effect to retry')
    const state = stateOf(current)
    if (state !== 'ERROR_RECUPERABLE' && state !== 'DESCONOCIDO') {
      throw new Error('faberloom: NOT_RETRYABLE — only a failed execution can be retried')
    }
    const unknown = state === 'DESCONOCIDO'
      || current.executionOutcome === 'DESCONOCIDO'
      || held.outcome === 'DESCONOCIDO'
    const adapter = this.adapters.get(held.actionType)
    if (unknown && adapter?.idempotent !== true) {
      throw new Error(
        'faberloom: OUTCOME_UNKNOWN — the destination may hold the effect; reconcile it or declare it idempotent',
      )
    }
    return await this.serial(current.companyId, async () => {
      const now = new Date()
      const at = now.toISOString()
      const item = await this.mutate(writer, id, 'effect.retried', (record) => {
        const currentState = stateOf(record)
        if (currentState !== 'ERROR_RECUPERABLE' && currentState !== 'DESCONOCIDO') {
          throw new Error('faberloom: NOT_RETRYABLE — only a failed execution can be retried')
        }
        return {
          ...record,
          state: 'EJECUCION_PENDIENTE',
          status: 'in_progress',
          reversalDeadline: null,
          executionOutcome: null,
          stale: false,
          staleReason: null,
        }
      }, {
        expectedRowVersion: input.expectedRowVersion,
        data: { effectKey, executionId: held.executionId, idempotencyKey: held.idempotencyKey },
      })
      await reservations.update(reservationKey, record => ({
        ...record,
        status: 'RESERVADA',
        outcome: null,
        reversalDeadline: null,
        dispatchedAt: null,
        settledAt: null,
        updatedAt: at,
        retainUntil: retainUntilOf(this.effectConfig, now),
      }))
      const messageKey = outboxKeyOf(current.companyId, effectKey)
      const messages = await this.effectMessages()
      const previous = messages.get(messageKey)
      if (previous === undefined) {
        await messages.put(messageKey, {
          companyId: current.companyId,
          effectKey,
          executionId: held.executionId,
          itemId: id,
          actionType: held.actionType,
          destination: held.destination,
          idempotencyKey: held.idempotencyKey,
          status: 'PENDIENTE',
          dispatchable: true,
          attempts: 0,
          backoffUntil: null,
          reason: null,
          ref: null,
          createdAt: at,
          updatedAt: at,
          dispatchedAt: null,
          settledAt: null,
          retainUntil: retainUntilOf(this.effectConfig, now),
        })
      } else {
        await messages.update(messageKey, record => ({
          ...record,
          status: 'PENDIENTE',
          dispatchable: true,
          reason: null,
          ref: null,
          dispatchedAt: null,
          settledAt: null,
          updatedAt: at,
        }))
      }
      return item
    })
  }

  /**
   * Close an item administratively while its effect outcome is unknown: Owner
   * or Admin of the tenant, with a reason, and the reservation stays
   * `DESPACHADA` so the reconciliation remains open (D-9, W-65). A pending
   * candidate becomes a new linked item in the same command (W-86).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - optimistic token and the mandatory reason.
   * @returns the closed item and the item the candidate became.
   */
  async adminClose(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    input: BoardAdminCloseInput,
  ): Promise<BoardAdminCloseResult> {
    const actor = this.actorOf(writer)
    const current = await this.requireItem(id)
    this.requireAdminClose(current, actor)
    const reason = input.reason.trim()
    if (reason.length === 0) {
      throw new Error('faberloom: REASON_REQUIRED — an administrative close needs a reason')
    }
    this.requireUnknownOutcome(current)
    return await this.serial(current.companyId, async () => {
      const latest = await this.requireItem(id)
      this.requireAdminClose(latest, actor)
      const candidate = latest.pendingCandidate
      const item = await this.commitItem(id, 'admin_close', actor.id, (record) => {
        this.requireAdminClose(record, actor)
        this.requireUnknownOutcome(record)
        return { ...record, state: 'DESCARTADO', status: 'completed', pendingCandidate: null }
      }, {
        expectedRowVersion: input.expectedRowVersion,
        reason,
        data: {
          effectKey: latest.effectKey,
          executionOutcome: latest.executionOutcome,
          candidateId: candidate?.id ?? null,
          candidateHash: candidate?.hash ?? null,
        },
      })
      await this.markReservationClosed(latest.companyId, latest.effectKey, actor.id, reason)
      const created = candidate === null ? null : await this.createFromCandidate(actor, id, latest, candidate)
      return { item, created }
    })
  }

  /**
   * The visible alerts of this tenant, newest first. A late confirmation after
   * an administrative close raises one, and the panel reads it here (W-85).
   * @param actor - the tenant the reader acts for.
   * @returns the alerts.
   */
  async alerts(actor: BoardActor): Promise<readonly BoardEffectAlert[]> {
    const tenant = actor.companyId ?? null
    const alerts: BoardEffectAlert[] = []
    for (const [, row] of (await this.effectAlerts()).entries()) {
      if (row.companyId !== tenant) continue
      alerts.push(toAlert(row))
    }
    return alerts.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  }

  /**
   * Delete settled effect records past their retention window. A reservation
   * that is still live and a message that was never settled are never pruned:
   * they carry a decision that a human may still need to see. Audit events of
   * effects no item names are pruned by the same window.
   * @param actor - the tenant the operator acts for.
   * @returns how many rows were removed.
   */
  async pruneEffects(actor: BoardActor): Promise<number> {
    const tenant = actor.companyId ?? null
    const now = Date.now()
    const expired = (retainUntil: string | null): boolean =>
      retainUntil !== null && Date.parse(retainUntil) <= now
    let removed = 0
    const reservations = await this.effectReservations()
    for (const [key, row] of [...reservations.entries()]) {
      if (row.companyId !== tenant || !reservationIsSettled(row.status) || !expired(row.retainUntil)) continue
      if (await reservations.delete(key)) removed += 1
    }
    const messages = await this.effectMessages()
    for (const [key, row] of [...messages.entries()]) {
      if (row.companyId !== tenant || row.status === 'PENDIENTE' || row.status === 'DESPACHADO') continue
      if (!expired(row.retainUntil)) continue
      if (await messages.delete(key)) removed += 1
    }
    const alerts = await this.effectAlerts()
    for (const [key, row] of [...alerts.entries()]) {
      if (row.companyId !== tenant) continue
      const limit = Date.parse(row.updatedAt) + this.effectConfig.retentionDays * 86_400_000
      if (limit > now) continue
      if (await alerts.delete(key)) removed += 1
    }
    const events = await this.effectEvents()
    for (const [key, row] of [...events.entries()]) {
      if (row.companyId !== tenant) continue
      const limit = Date.parse(row.at) + this.effectConfig.retentionDays * 86_400_000
      if (limit > now) continue
      if (await events.delete(key)) removed += 1
    }
    return removed
  }

  /**
   * Release the reservations no item reaches and no consumer can emit.
   *
   * An acceptance writes the reservation and its message before it commits the
   * item. A crash in between leaves a `RESERVADA` row whose key no item records:
   * `revert`, `reconcile`, and `pruneEffects` all need an item for it, so the key
   * would stay taken and every other execution of that effect would be refused
   * with `EFFECT_TAKEN`. A row older than `effectReservationLeaseMs` is released,
   * its message cancelled, an audit event stored, and an alert raised (D-12).
   *
   * A row whose key an item records is never swept, in whatever state: a failed
   * execution still needs its reservation to retry (W-84). A row younger than the
   * lease is left alone, because its acceptance may still be committing.
   * @param actor - the tenant the operator acts for.
   * @returns the released keys and the rows the sweep wrote.
   */
  async recoverOrphanedReservations(actor: BoardActor): Promise<BoardOrphanRecovery> {
    const tenant = actor.companyId ?? null
    return await this.serial(tenant, async () => {
      const now = new Date()
      const recorded = await this.recordedEffectKeys(tenant, actor)
      const reservations = await this.effectReservations()
      const audit = await this.effectEvents()
      const released: string[] = []
      const events: BoardEffectEvent[] = []
      let alerts = 0
      for (const [, row] of [...reservations.entries()]) {
        if (row.companyId !== tenant || row.status !== 'RESERVADA') continue
        if (recorded.has(row.effectKey)) continue
        if (!reservationLeaseExpired(row.createdAt, this.effectConfig, now)) continue
        await this.cancelMessage(tenant, row.effectKey, 'ORPHANED_RESERVATION')
        if (!await this.releaseReservation(tenant, row.effectKey, 'orphaned-reservation')) continue
        const at = new Date().toISOString()
        const event: EffectEventRecord = {
          companyId: tenant,
          effectKey: row.effectKey,
          command: 'effect.orphaned',
          actor: actor.id,
          itemId: row.itemId,
          executionId: row.executionId,
          detail: { leaseMs: this.effectConfig.reservationLeaseMs, createdAt: row.createdAt },
          at,
        }
        await audit.put(effectEventKeyOf(tenant, row.effectKey, randomUUID()), event)
        await this.raiseAlert({
          companyId: tenant,
          effectKey: row.effectKey,
          itemId: row.itemId,
          executionId: row.executionId,
          kind: 'ORPHAN_RELEASED',
          outcome: null,
          detail: `the reservation outlived its ${this.effectConfig.reservationLeaseMs} ms lease`
            + ' and no item records its key',
          actorId: actor.id,
        })
        released.push(row.effectKey)
        events.push(event)
        alerts += 1
      }
      return { released, events, alerts }
    })
  }

  /**
   * Every effect key an item of one tenant records. An item keeps its key after
   * a failed or unknown outcome, so only a key no item records is unreachable.
   * In `on` the scan reads the Mesa; a stale local backup must not mark a live
   * reservation as orphaned.
   * @param companyId - the tenant to scan.
   * @param actor - the identity whose visible items the remote read returns.
   * @returns the effect keys the tenant's items name.
   */
  private async recordedEffectKeys(companyId: string | null, actor: BoardActor): Promise<Set<string>> {
    const keys = new Set<string>()
    if (this.remoteModeSetting === 'on') {
      for (const item of await this.remoteCall('list', () => this.remote().list(actor))) {
        if (item.companyId !== companyId || item.effectKey === null) continue
        keys.add(item.effectKey)
      }
      return keys
    }
    for (const [, record] of (await this.items()).entries()) {
      if (record.companyId !== companyId || record.effectKey === null) continue
      keys.add(record.effectKey)
    }
    return keys
  }

  /**
   * Whether the reservation of one effect reached `CONCILIADA`, the only state in
   * which a confirmation settled the effect (contract §2).
   * @param companyId - tenant of the effect.
   * @param effectKey - the effect identity.
   * @returns true when a stored reservation of the key is conciliated.
   */
  private async reservationIsConciliated(companyId: string | null, effectKey: string): Promise<boolean> {
    const held = (await this.effectReservations()).get(reservationKeyOf(companyId, effectKey))
    return held !== undefined && held.status === 'CONCILIADA'
  }

  /**
   * Resolve the five components of the effect identity from the item and the
   * acceptance. The contract never omits the tenant, the business key, or the
   * artifact hash, so an item missing either of the last two is refused here
   * instead of producing a key over a hole; an action type outside the accepted
   * set is refused with `EFFECT_ACTION_UNKNOWN` before anything is hashed.
   * @param record - the item being accepted.
   * @param input - the execution identity the caller supplied.
   * @returns the resolved identity, including the derived idempotency key.
   */
  private requireEffectIdentity(
    record: BoardItemRecord,
    input: BoardExecutionInput,
  ): ResolvedEffect {
    if (input.actionType.trim().length === 0) {
      throw new Error('faberloom: EFFECT_IDENTITY_INCOMPLETE — the execution needs an action type')
    }
    const actionType = this.requireAcceptedActionType(input.actionType)
    const executionId = input.executionId.trim()
    if (executionId.length === 0) {
      throw new Error('faberloom: EFFECT_IDENTITY_INCOMPLETE — the execution needs an execution id')
    }
    if (record.businessKey === null || record.businessKey.trim().length === 0) {
      throw new Error('faberloom: EFFECT_IDENTITY_INCOMPLETE — the item has no business key')
    }
    if (record.artifactHash === null || record.artifactHash.trim().length === 0) {
      throw new Error('faberloom: EFFECT_IDENTITY_INCOMPLETE — the item has no artifact hash')
    }
    const destination = normaliseDestination(actionType, input.destination)
    const effectKey = effectKeyOf({
      tenantId: record.companyId,
      actionType,
      destination,
      businessKey: record.businessKey,
      artifactHash: record.artifactHash,
    })
    const submittedKey = (input.idempotencyKey ?? '').trim()
    const authorization = (input.authorization ?? '').trim()
    return {
      tenantId: record.companyId,
      actionType,
      destination,
      businessKey: record.businessKey,
      artifactHash: record.artifactHash,
      effectKey,
      executionId,
      idempotencyKey: submittedKey.length > 0 ? submittedKey : `effect:${effectKey}`,
      authorization: authorization.length > 0 ? authorization : null,
    }
  }

  /**
   * The recorded deadline of a delegated item. An item that is not delegated
   * carries no window (`NOT_DELEGATED`), and one delegated without a deadline is
   * refused outright (W-17).
   * @param record - the stored item.
   * @returns the ISO-8601 deadline.
   */
  private requireDelegatedDeadline(record: BoardItemRecord): string {
    if (stateOf(record) !== 'DELEGADO_EN_VENTANA') {
      throw new Error('faberloom: NOT_DELEGATED — only a delegated item carries a reversal window')
    }
    const deadline = record.reversalDeadline
    if (deadline === null) {
      throw new Error('faberloom: EFFECT_NO_DEADLINE — the delegated item records no reversal deadline')
    }
    return deadline
  }

  /**
   * The deadline of a delegated item whose window is over, so the effect may
   * leave. A window still ahead of the clock is refused with `WINDOW_OPEN`: the
   * window postpones the effect (D-4, W-19).
   * @param record - the stored item.
   * @param now - the server clock.
   * @returns the ISO-8601 deadline the window closed on.
   */
  private requireClosedWindow(record: BoardItemRecord, now: Date): string {
    const deadline = this.requireDelegatedDeadline(record)
    if (now.getTime() < Date.parse(deadline)) {
      throw new Error('faberloom: WINDOW_OPEN — the effect waits until its reversal deadline')
    }
    return deadline
  }

  /**
   * The record of one window expiry: the single transition revert and expiry
   * share, appended once (§3.2, W-18).
   * @param record - the delegated record.
   * @param deadline - the deadline it closed on.
   * @param actorId - identity the audit event names.
   * @returns the record in `EJECUCION_PENDIENTE`.
   */
  private expiredRecord(record: BoardItemRecord, deadline: string, actorId: string): BoardItemRecord {
    const event = this.event({
      command: 'window.expired',
      actor: actorId,
      fromState: 'DELEGADO_EN_VENTANA',
      toState: 'EJECUCION_PENDIENTE',
      revision: record.version,
      artifactHash: record.artifactHash,
      data: { effectKey: record.effectKey, reversalDeadline: deadline },
    })
    return {
      ...record,
      state: 'EJECUCION_PENDIENTE',
      status: 'in_progress',
      rowVersion: record.rowVersion + 1,
      events: [...record.events, event].slice(-this.eventCap),
      updatedAt: event.at,
    }
  }

  /**
   * The record of one reported outcome. A closed item keeps its state and only
   * gains the outcome, which is how a late confirmation never reopens it
   * (W-85); every other state follows the outcome (W-22).
   * @param record - the record at its queue slot.
   * @param input - the command, the actor, the outcome, and the detail.
   * @returns the record after the outcome.
   */
  private outcomeRecord(
    record: BoardItemRecord,
    input: {
      readonly command: string
      readonly actorId: string
      readonly outcome: BoardEffectOutcome
      readonly detail: string | null
    },
  ): BoardItemRecord {
    const state = stateOf(record)
    const closed = state === 'DESCARTADO' || state === 'SUSTITUIDO' || state === 'EJECUTADO'
    const target = stateForOutcome(input.outcome)
    const toState = closed ? state : target
    const event = this.event({
      command: input.command,
      actor: input.actorId,
      fromState: state,
      toState,
      revision: record.version,
      artifactHash: record.artifactHash,
      data: { outcome: input.outcome, detail: input.detail, closed },
    })
    return {
      ...record,
      state: toState,
      status: legacyStatusOf(toState),
      executionOutcome: input.outcome,
      rowVersion: record.rowVersion + 1,
      events: [...record.events, event].slice(-this.eventCap),
      updatedAt: event.at,
    }
  }

  /**
   * Refuse a command that needs an accepted, still-executing item.
   * @param record - the stored item.
   */
  private requireAcceptedExecution(record: BoardItemRecord): void {
    const state = stateOf(record)
    if (state !== 'EJECUCION_PENDIENTE' && state !== 'DELEGADO_EN_VENTANA') {
      throw new Error('faberloom: NO_EFFECT — the item holds no accepted execution')
    }
    if (record.effectKey === null) {
      throw new Error('faberloom: NO_EFFECT — the item holds no effect key')
    }
  }

  /**
   * The control verdict of a dispatch revalidation: null when the effect may
   * leave, or the stable reason it may not.
   * @param record - the record under review.
   * @param id - item id.
   * @returns the failure detail, or null.
   */
  private async revalidateForDispatch(record: BoardItemRecord, id: FaberLoomBoardItemId): Promise<string | null> {
    const report = await this.evaluateChecks(record, id)
    try {
      this.requireChecksPassable(report, this.confirmationsOf(record))
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }

  /**
   * The confirmations the last acceptance recorded, so a revalidation does not
   * count a `confirmacion` failure the human already accepted as new (W-75).
   * @param record - the stored item.
   * @returns the control ids the acceptance confirmed.
   */
  private confirmationsOf(record: BoardItemRecord): string[] {
    for (let index = record.events.length - 1; index >= 0; index -= 1) {
      const event = record.events[index]
      if (event === undefined) continue
      if (event.command !== 'approve' && event.command !== 'approve_with_edits' && event.command !== 'effect.accepted') {
        continue
      }
      const confirmed = event.data?.['confirmed']
      if (!Array.isArray(confirmed)) return []
      return confirmed.filter((entry): entry is string => typeof entry === 'string')
    }
    return []
  }

  /**
   * Invalidate one acceptance because its controls no longer pass: the item
   * returns to the pending column with no effect key, and the caller releases
   * the reservation and cancels the message (W-75, W-95).
   * @param record - the item as the revalidation read it.
   * @param id - item id.
   * @param actorId - identity the audit event names.
   * @param detail - the failed control.
   * @param expectedRowVersion - the row the controls evaluated.
   * @returns the item back in `PENDIENTE_CRITERIO`.
   */
  private async invalidateAcceptance(
    record: BoardItemRecord,
    id: FaberLoomBoardItemId,
    actorId: string,
    detail: string,
    expectedRowVersion: number,
  ): Promise<FaberLoomBoardItem> {
    return await this.commitItem(id, 'effect.revalidation_failed', actorId, (current) => {
      this.requireAcceptedExecution(current)
      return {
        ...current,
        state: 'PENDIENTE_CRITERIO',
        status: 'waiting_approval',
        approvedRevision: null,
        effectKey: null,
        reversalDeadline: null,
        executionOutcome: null,
        stale: false,
        staleReason: null,
      }
    }, {
      expectedRowVersion,
      data: { effectKey: record.effectKey, detail },
    })
  }

  /**
   * Emit one effect for its tenant. Everything up to the claim runs inside the
   * tenant section; the adapter call does not, because it is the external
   * boundary the outbox exists for.
   * @param actor - the tenant the consumer acts for.
   * @param messageKey - outbox row key.
   * @param effectKey - the effect identity.
   * @returns what the attempt produced.
   */
  private async dispatchOne(
    actor: BoardActor,
    messageKey: string,
    effectKey: string,
  ): Promise<BoardDispatchOutcome> {
    const messages = await this.effectMessages()
    const message = messages.get(messageKey)
    if (message === undefined) throw new Error(`faberloom: NOT_FOUND — outbox message ${effectKey} not found`)
    if (!messageIsDispatchable(message.status, message.dispatchable)) {
      return refusal('OUTBOX_NOT_PENDING', null, `the message is ${message.status}`)
    }
    const id = brandString<FaberLoomBoardItemId>(message.itemId)
    let record = await this.readItemRecord(id)
    if (record === undefined) {
      await this.settleMessage(messageKey, 'CANCELADO', 'ITEM_MISSING')
      return refusal('ITEM_MISSING', null, `board item ${message.itemId} is gone`)
    }
    const now = new Date()
    if (stateOf(record) === 'DELEGADO_EN_VENTANA') {
      const deadline = record.reversalDeadline
      if (deadline === null) {
        await this.settleMessage(messageKey, 'CANCELADO', 'EFFECT_NO_DEADLINE')
        await this.releaseReservation(message.companyId, effectKey, 'no-deadline')
        return refusal('NOT_AUTHORIZED', toItem(id, record), 'the delegated item records no reversal deadline')
      }
      if (now.getTime() < Date.parse(deadline)) {
        return refusal('WINDOW_OPEN', toItem(id, record), 'the reversal window postpones the effect')
      }
      const expired = await this.expireForDispatch(id, actor.id, now).catch(() => undefined)
      const latest = expired ?? await this.readItemRecord(id)
      if (latest === undefined) {
        await this.settleMessage(messageKey, 'CANCELADO', 'ITEM_MISSING')
        return refusal('ITEM_MISSING', null, `board item ${message.itemId} is gone`)
      }
      record = latest
    }
    const state = stateOf(record)
    if (state !== 'EJECUCION_PENDIENTE') {
      await this.settleMessage(messageKey, 'CANCELADO', 'NOT_AUTHORIZED')
      await this.releaseReservation(message.companyId, effectKey, 'not-authorized')
      return refusal('NOT_AUTHORIZED', toItem(id, record), `the item is ${state}`)
    }
    const reservations = await this.effectReservations()
    const reservationKey = reservationKeyOf(message.companyId, effectKey)
    const reservation = reservations.get(reservationKey)
    if (reservation === undefined
      || reservation.status !== 'RESERVADA'
      || reservation.executionId !== message.executionId
      || reservation.itemId !== message.itemId) {
      await this.settleMessage(messageKey, 'CANCELADO', 'RESERVATION_RELEASED')
      return refusal('NOT_AUTHORIZED', toItem(id, record), 'the reservation is not RESERVADA for this execution')
    }
    const failure = await this.revalidateForDispatch(record, id)
    const latest = await this.readItemRecord(id)
    if (latest === undefined || latest.rowVersion !== record.rowVersion) {
      return refusal(
        'STALE_REVALIDATION',
        latest === undefined ? null : toItem(id, latest),
        'the item moved while its controls ran',
      )
    }
    if (failure !== null) {
      const item = await this.invalidateAcceptance(record, id, actor.id, failure, record.rowVersion)
      await this.cancelMessage(message.companyId, effectKey, 'REVALIDATION_FAILED')
      await this.releaseReservation(message.companyId, effectKey, 'revalidation-failed')
      return refusal('REVALIDATION_FAILED', item, failure)
    }
    // The signature that authorized the acceptance may have expired or been
    // revoked while the message waited; nothing leaves on a stale signature.
    const signer = record.companyId === null
      ? { id: record.ownerId }
      : { id: record.ownerId, companyId: record.companyId }
    await this.requireActionSignature(signer, reservation.actionType)
    const adapter = this.adapters.get(reservation.actionType)
    if (adapter === undefined) {
      return refusal('EFFECT_NO_ADAPTER', toItem(id, record), `no adapter for ${reservation.actionType}`)
    }

    const at = new Date().toISOString()
    const attempt = message.attempts + 1
    // The message is the dispatch gate: claiming it first means a crash after
    // the claim can never emit the effect twice. The reservation follows it.
    await messages.update(messageKey, (current) => {
      if (!messageIsDispatchable(current.status, current.dispatchable)) {
        throw new Error('faberloom: OUTBOX_NOT_PENDING — the message stopped being dispatchable')
      }
      return {
        ...current,
        status: 'DESPACHADO',
        dispatchable: false,
        attempts: current.attempts + 1,
        reason: null,
        dispatchedAt: at,
        updatedAt: at,
      }
    })
    await reservations.update(reservationKey, (current) => {
      if (current.status !== 'RESERVADA') {
        throw new Error('faberloom: NOT_AUTHORIZED — the reservation is no longer live')
      }
      return { ...current, status: 'DESPACHADA', dispatchedAt: at, updatedAt: at }
    })

    const result = await this.sendEffect(adapter, message, attempt, record.ownerId)
    const item = await this.commitItem(id, effectCommandFor(result.status), actor.id, current =>
      this.outcomeRecord(current, {
        command: effectCommandFor(result.status),
        actorId: actor.id,
        outcome: result.status,
        detail: result.detail ?? null,
      }))
    await this.settleMessage(
      messageKey,
      messageStatusFor(result.status),
      result.status === 'DESCONOCIDO' ? 'OUTCOME_UNKNOWN' : null,
      result.ref ?? null,
    )
    await this.settleReservation(reservationKey, result.status)
    // The normal settlement path is dispatch, not only reconcile: a delegated
    // failure or reversal here must also return the agent to «propone».
    await this.enforceAutonomy(item, message.executionId, id)
    return {
      dispatched: true,
      code: 'DISPATCHED',
      item,
      outcome: result.status,
      detail: result.detail ?? null,
    }
  }

  /**
   * The dispatch identity one outbox row names.
   * @param message - the stored message.
   * @param attempt - one-based attempt count.
   * @returns the message an adapter receives.
   */
  private dispatchOf(message: EffectOutboxRecord, attempt: number, ownerId: string): BoardEffectDispatch {
    return {
      effectKey: message.effectKey,
      executionId: message.executionId,
      itemId: message.itemId,
      ownerId,
      companyId: message.companyId,
      actionType: message.actionType,
      destination: message.destination,
      idempotencyKey: message.idempotencyKey,
      attempt,
    }
  }

  /**
   * Call one adapter under the configured dispatch timeout. A throw, an aborted
   * signal, or an expired timeout is `DESCONOCIDO`: the board cannot claim an
   * effect it did not confirm (W-22).
   * @param call - the adapter method, sent or probed.
   * @param dispatch - the message identity it receives.
   * @returns what the destination reported.
   */
  private async callAdapter(
    call: (dispatch: BoardEffectDispatch, options: { readonly signal: AbortSignal }) => Promise<BoardEffectResult>,
    dispatch: BoardEffectDispatch,
  ): Promise<BoardEffectResult> {
    const controller = new AbortController()
    const timeoutMs = this.effectConfig.dispatchTimeoutMs
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<BoardEffectResult>((resolve) => {
      timer = setTimeout(() => {
        controller.abort()
        resolve({ status: 'DESCONOCIDO', detail: 'TIMEOUT' })
      }, timeoutMs)
    })
    const answered = call(dispatch, { signal: controller.signal }).catch((error: unknown): BoardEffectResult => ({
      status: 'DESCONOCIDO',
      detail: error instanceof Error ? error.message : String(error),
    }))
    try {
      return await Promise.race([answered, timeout])
    } finally {
      if (timer !== undefined) clearTimeout(timer)
    }
  }

  /**
   * Emit one effect through its adapter.
   * @param adapter - the registered adapter.
   * @param message - the stored message.
   * @param attempt - one-based attempt count.
   * @returns what the destination reported.
   */
  private async sendEffect(
    adapter: BoardEffectAdapter,
    message: EffectOutboxRecord,
    attempt: number,
    ownerId: string,
  ): Promise<BoardEffectResult> {
    return await this.callAdapter((dispatch, options) => adapter.send(dispatch, options), this.dispatchOf(message, attempt, ownerId))
  }

  /**
   * Commit the window expiry the consumer needs before it may emit. In `on` the
   * transition is persisted on the Mesa through the same command path as
   * `expireWindow`, so the shared row decides and the local copy only mirrors
   * it. A concurrent revert or expiry makes the commit refuse; the caller
   * re-reads the item.
   * @param id - item id.
   * @param actorId - identity the audit event names.
   * @param now - the server clock.
   * @returns the record in `EJECUCION_PENDIENTE`.
   */
  private async expireForDispatch(
    id: FaberLoomBoardItemId,
    actorId: string,
    now: Date,
  ): Promise<BoardItemRecord> {
    const item = await this.commitItem(id, 'window.expired', actorId, (current) => {
      const deadline = this.requireClosedWindow(current, now)
      return this.expiredRecord(current, deadline, actorId)
    }, {
      data: current => ({ effectKey: current.effectKey, reversalDeadline: current.reversalDeadline }),
    })
    return fromRemoteItem(item)
  }

  /**
   * Cancel one message before the effect leaves: the reservation is released in
   * the same command, so a CANCELADO message is never dispatchable (W-56, W-102).
   * A message that already left is left alone.
   * @param companyId - tenant of the effect.
   * @param effectKey - the effect identity, or null when the item holds none.
   * @param reason - stable reason the message stopped being dispatchable.
   * @returns whether a message was cancelled.
   */
  private async cancelMessage(companyId: string | null, effectKey: string | null, reason: string): Promise<boolean> {
    if (effectKey === null) return false
    const key = outboxKeyOf(companyId, effectKey)
    const table = await this.effectMessages()
    const record = table.get(key)
    if (record === undefined || record.status !== 'PENDIENTE') return false
    const at = new Date().toISOString()
    await table.update(key, current => ({
      ...current,
      status: 'CANCELADO',
      dispatchable: false,
      reason,
      updatedAt: at,
      settledAt: at,
    }))
    return true
  }

  /**
   * Release one reservation that has not been dispatched. A synthetic release
   * of an already dispatched effect is refused by returning false: only
   * reconciliation settles that one.
   * @param companyId - tenant of the effect.
   * @param effectKey - the effect identity, or null when the item holds none.
   * @param reason - stable reason of the release.
   * @returns whether a reservation was released.
   */
  private async releaseReservation(companyId: string | null, effectKey: string | null, reason: string): Promise<boolean> {
    if (effectKey === null) return false
    const key = reservationKeyOf(companyId, effectKey)
    const table = await this.effectReservations()
    const record = table.get(key)
    if (record === undefined || record.status !== 'RESERVADA') return false
    const at = new Date().toISOString()
    await table.update(key, current => ({
      ...current,
      status: 'LIBERADA',
      releasedAt: at,
      releaseReason: reason,
      settledAt: at,
      updatedAt: at,
    }))
    return true
  }

  /**
   * Cancel the scheduled execution of an item that stops being the live one:
   * the message first, then the reservation (W-56).
   * @param companyId - tenant of the effect.
   * @param effectKey - the effect identity, or null.
   * @param reason - stable reason of the release.
   */
  private async releaseScheduledExecution(
    companyId: string | null,
    effectKey: string | null,
    reason: string,
  ): Promise<void> {
    if (effectKey === null) return
    await this.cancelMessage(companyId, effectKey, reason)
    await this.releaseReservation(companyId, effectKey, reason)
  }

  /**
   * Move one message to its reported state.
   * @param key - outbox row key.
   * @param status - the state to store.
   * @param reason - stable reason, or null when none applies.
   * @param ref - destination reference, or null.
   */
  private async settleMessage(
    key: string,
    status: BoardOutboxStatus,
    reason: string | null,
    ref: string | null = null,
  ): Promise<void> {
    const table = await this.effectMessages()
    if (table.get(key) === undefined) return
    const at = new Date().toISOString()
    await table.update(key, current => ({
      ...current,
      status,
      dispatchable: status === 'PENDIENTE',
      reason,
      ref,
      updatedAt: at,
      settledAt: status === 'PENDIENTE' || status === 'DESPACHADO' ? current.settledAt : at,
    }))
  }

  /**
   * Record the outcome one reservation settles on. `DESCONOCIDO` keeps the
   * reservation dispatched, so the effect stays open for reconciliation.
   * @param key - reservation row key.
   * @param outcome - the reported outcome.
   */
  private async settleReservation(key: string, outcome: BoardEffectOutcome): Promise<void> {
    const table = await this.effectReservations()
    if (table.get(key) === undefined) return
    const at = new Date().toISOString()
    await table.update(key, current => outcome === 'DESCONOCIDO'
      ? { ...current, outcome, updatedAt: at }
      : { ...current, status: 'CONCILIADA', outcome, settledAt: at, updatedAt: at })
  }

  /**
   * Record that a human closed the item administratively: the reservation keeps
   * its state, so the reconciliation stays open and a competing execution keeps
   * being refused (W-65, W-84).
   * @param companyId - tenant of the effect.
   * @param effectKey - the effect identity, or null.
   * @param actorId - identity that closed the item.
   * @param reason - the reason it recorded.
   */
  private async markReservationClosed(
    companyId: string | null,
    effectKey: string | null,
    actorId: string,
    reason: string,
  ): Promise<void> {
    if (effectKey === null) return
    const key = reservationKeyOf(companyId, effectKey)
    const table = await this.effectReservations()
    if (table.get(key) === undefined) return
    const at = new Date().toISOString()
    await table.update(key, current => ({
      ...current, closedAt: at, closedBy: actorId, closeReason: reason, updatedAt: at,
    }))
  }

  /**
   * Raise one visible alert for an effect, or update the one it already holds.
   * A late confirmation after an administrative close raises
   * `LATE_CONFIRMATION` (W-85); the recovery sweep raises `ORPHAN_RELEASED`.
   * @param input - the effect, the alert class, its outcome, and the identity that acted.
   */
  private async raiseAlert(input: {
    readonly companyId: string | null
    readonly effectKey: string
    readonly itemId: string
    readonly executionId: string
    readonly kind: BoardEffectAlertKind
    readonly outcome: BoardEffectOutcome | null
    readonly detail: string | null
    readonly actorId: string
  }): Promise<void> {
    const key = alertKeyOf(input.companyId, input.effectKey)
    const table = await this.effectAlerts()
    const previous = table.get(key)
    const at = new Date().toISOString()
    const record: EffectAlertRecord = {
      companyId: input.companyId,
      effectKey: input.effectKey,
      itemId: input.itemId,
      executionId: input.executionId,
      kind: input.kind,
      outcome: input.outcome,
      detail: input.detail,
      actor: input.actorId,
      createdAt: previous?.createdAt ?? at,
      updatedAt: at,
    }
    if (previous === undefined) await table.put(key, record)
    else await table.update(key, () => record)
  }

  /**
   * Refuse a write unless the actor owns the item or administers its tenant.
   * The administrative close and the reconciliation that settles a closed
   * effect accept both (D-9, W-65); the tenant must match in every case.
   * @param record - the stored item.
   * @param writer - the acting identity.
   * @param action - what the caller is about to do, for the refusal message.
   */
  private authorizeOwnerOrAdmin(record: BoardItemRecord, writer: BoardWriter, action: string): void {
    const actor = this.actorOf(writer)
    if ((actor.companyId ?? null) !== record.companyId) {
      throw new Error('faberloom: NO_ACCESS — the item belongs to another company')
    }
    if (record.ownerId === actor.id || actor.role === 'admin') return
    throw new Error(`faberloom: NO_ACCESS — only the owner or an administrator of the tenant may ${action}`)
  }

  /**
   * Refuse an administrative close by anyone but the owner or a tenant
   * administrator, or across tenants.
   * @param record - the stored item.
   * @param actor - the acting identity.
   */
  private requireAdminClose(record: BoardItemRecord, actor: BoardActor): void {
    this.authorizeOwnerOrAdmin(record, actor, 'close the item')
  }

  /**
   * Refuse an administrative close of an item whose outcome is known: only an
   * unknown effect needs it (D-9, W-65).
   * @param record - the stored item.
   */
  private requireUnknownOutcome(record: BoardItemRecord): void {
    const unknown = stateOf(record) === 'DESCONOCIDO'
      || (stateOf(record) === 'ERROR_RECUPERABLE' && record.executionOutcome === 'DESCONOCIDO')
    if (!unknown) {
      throw new Error('faberloom: OUTCOME_KNOWN — only an item with an unknown effect outcome can be closed')
    }
  }

  /**
   * Turn the pending candidate of an administratively closed item into a new
   * item linked to it, claiming the business key the closed item released
   * (W-86). The candidate carries the artifact hash the user saw.
   * @param actor - identity that closes the item.
   * @param closed - record of the item being closed.
   * @param candidate - the candidate it held.
   * @returns the new item.
   */
  private async createFromCandidate(
    actor: BoardActor,
    closedId: FaberLoomBoardItemId,
    closed: BoardItemRecord,
    candidate: BoardCandidate,
  ): Promise<FaberLoomBoardItem> {
    const evidence = candidate.evidence.length > 0
      ? [...candidate.evidence]
      : requireEvidence(closed.revisions[closed.revisions.length - 1]?.evidence)
    const id = brandString<FaberLoomBoardItemId>(randomUUID())
    const base = await this.buildRecord(actor, {
      title: candidate.summary.slice(0, 80),
      summary: candidate.summary,
      evidence,
      artifactType: closed.artifactType,
      supersedesItemId: closedId,
      ...closed.companyId === null ? {} : { companyId: closed.companyId },
      ...closed.spaceId === null ? {} : { spaceId: closed.spaceId },
      ...closed.businessKey === null ? {} : { businessKey: closed.businessKey },
      ...closed.sourceRef === null ? {} : { sourceRef: closed.sourceRef },
      ...closed.accountRef === null ? {} : { accountRef: closed.accountRef },
    })
    // The successor is the same artifact, so it keeps the class settled for the
    // closed item instead of re-deriving it from a type alone.
    const record: BoardItemRecord = {
      ...base,
      dataClass: closed.dataClass,
      dataClassProvisional: closed.dataClassProvisional,
      severity: closed.severity,
      severitySource: closed.severitySource,
      severityConfidence: closed.severityConfidence,
      artifactHash: candidate.hash,
    }
    const businessKey = record.businessKey
    if (businessKey !== null) await this.claimKey(closed.companyId, 'bkey', businessKey, id)
    try {
      await (await this.items()).put(id, record)
    } catch (error) {
      if (businessKey !== null) await this.release(closed.companyId, 'bkey', businessKey)
      throw error
    }
    return toItem(id, record)
  }

  /**
   * Read the audit history of one item.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the events, oldest first.
   */
  async events(actor: BoardActor, id: FaberLoomBoardItemId): Promise<readonly BoardEvent[]> {
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    return record.events.map(event => ({
      ...event,
      fromState: event.fromState as BoardState | null,
      toState: event.toState as BoardState,
    }))
  }

  /**
   * Submit a correction as the next revision, awaiting a fresh review. The
   * revision carries the content the caller supplies, so the controls of the
   * next approval evaluate the corrected artifact.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - summary, evidence, optional document reference, content, and origins.
   * @returns the updated item.
   */
  async submitRevision(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardSubmitInput): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'submit_revision', (current) => {
      // W-76: an unconfirmed effect keeps its item traceable; reconciling it,
      // not correcting the artifact, is what resolves DESCONOCIDO.
      if (stateOf(current) === 'DESCONOCIDO') {
        throw new Error('faberloom: NO_ACCESS — the item result is unknown and cannot be corrected')
      }
      if (stateOf(current) === 'EJECUCION_PENDIENTE' || stateOf(current) === 'DELEGADO_EN_VENTANA') {
        throw new Error('faberloom: NO_ACCESS — the item is already approved and cannot be corrected')
      }
      const version = current.version + 1
      const evidence = requireEvidence(input.evidence)
      const content = input.content === undefined ? this.contentOf(current) : { ...input.content }
      if (declaresApproval(this.contentOf(current)) && !declaresApproval(content)) {
        throw new Error('faberloom: APPROVAL_DECLARATION_DROPPED — a declared piece cannot become legacy by submitting content without its effects and reads')
      }
      const fieldOrigins = input.fieldOrigins === undefined
        ? mergeOrigins(current.fieldOrigins, input.content === undefined ? [] : Object.keys(input.content))
        : [...input.fieldOrigins]
      return {
        ...current,
        state: 'PENDIENTE_CRITERIO',
        status: 'waiting_approval',
        version,
        artifactHash: hashOf({ summary: input.summary, evidence, content }),
        fieldOrigins,
        stale: false,
        staleReason: null,
        revisions: [...current.revisions, {
          version, summary: input.summary, evidence, content, documentRef: input.documentRef ?? null,
          at: new Date().toISOString(),
        }],
      }
    })
  }

  /**
   * Record that the item waits for data.
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns the updated item.
   */
  async requestData(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'request_data', current => ({
      ...current, state: 'PENDIENTE_CRITERIO', status: 'waiting_data',
    }))
  }

  /**
   * Mark the item failed. `DESCONOCIDO` records an effect that may or may not
   * have happened: the item stays recoverable and verifiable, and it is never
   * `EJECUTADO` without confirmation (W-22).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param outcome - `FALLIDO` when the destination refused the effect, `DESCONOCIDO` when it did not answer.
   * @returns the updated item.
   */
  async fail(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    outcome: 'FALLIDO' | 'DESCONOCIDO' = 'FALLIDO',
  ): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'fail', current => ({
      ...current,
      state: outcome === 'DESCONOCIDO' ? 'DESCONOCIDO' : 'ERROR_RECUPERABLE',
      status: 'failed',
    }), { data: { outcome } })
  }

  /**
   * Reopen the item for another attempt.
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns the updated item.
   */
  async reopen(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'reopen', current => ({
      ...current,
      state: 'PENDIENTE_CRITERIO',
      status: 'reopened',
      // A reopened item no longer carries the approval that let a publisher
      // apply its old diff.
      approvedRevision: null,
      approvalEvidence: null,
    }))
  }

  /**
   * Complete an approved item that carries no live effect.
   *
   * An item that accepted an execution closes through its reconciliation, never
   * through this command: it is refused with `EFFECT_NOT_CONCILIATED` unless the
   * reservation of its `effectKey` is `CONCILIADA` (W-84). An item that never had
   * an effect keeps the legacy path around `complete`.
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns the updated item.
   */
  async complete(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    const record = await this.requireItem(id)
    this.authorizeWrite(record, writer)
    const effectKey = record.effectKey
    if (effectKey !== null && !await this.reservationIsConciliated(record.companyId, effectKey)) {
      throw new Error(
        'faberloom: EFFECT_NOT_CONCILIATED — an item with a reserved effect closes through its reconciliation',
      )
    }
    return await this.mutate(writer, id, 'complete', (current) => {
      if (stateOf(current) !== 'APROBADO') throw new Error('faberloom: NO_ACCESS — item is not approved')
      if (current.effectKey !== effectKey) {
        throw new Error('faberloom: STALE_ROW — the item effect changed since it was read')
      }
      return { ...current, state: 'EJECUTADO', status: 'completed' }
    })
  }

  /**
   * Archive one item: it leaves the Mesa without losing its row, its revisions,
   * its audit, or its key claims. The item keeps its WorkLoom state, so a
   * restore returns it to the column it left. Archiving an archived item writes
   * nothing and returns it as it stands.
   * @param writer - the acting identity; the owner or a cross-tenant role.
   * @param id - item id.
   * @param reason - why the item was archived, recorded with the command.
   * @returns the item after the command.
   */
  async archiveItem(writer: BoardWriter, id: FaberLoomBoardItemId, reason?: string): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    // M16: an item whose effect may have left but whose result is unknown keeps
    // its place until a person reconciles it; archiving would hide the doubt.
    if (stateOf(current) === 'DESCONOCIDO' || current.executionOutcome === 'DESCONOCIDO') {
      throw new Error('faberloom: EFFECT_UNCERTAIN - an unknown effect cannot be archived before it is reconciled')
    }
    if (current.archivedAt !== null) return toItem(id, current)
    const note = reason?.trim() ?? ''
    return await this.mutate(writer, id, 'archive', record => record.archivedAt === null
      ? { ...record, archivedAt: new Date().toISOString(), archivedReason: note.length === 0 ? null : note }
      : record, { reason: note.length === 0 ? null : note })
  }

  /**
   * Return an archived item to the Mesa. Restoring a live item writes nothing,
   * so a repeated restore is harmless.
   * @param writer - the acting identity; the owner or a cross-tenant role.
   * @param id - item id.
   * @returns the item after the command.
   */
  async restoreItem(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    if (current.archivedAt === null && current.archivedReason === null) return toItem(id, current)
    return await this.mutate(writer, id, 'restore', record => ({ ...record, archivedAt: null, archivedReason: null }))
  }

  /**
   * Suspend one item for a grave incident: the item moves to `SUSPENDIDO` and
   * waits for a human, and the incident key and instant are recorded on it. The
   * command is idempotent by `incidentKey`: applying the same incident again
   * keeps the first instant and records no second suspension, while a different
   * key is a new incident and suspends again.
   * @param writer - the acting identity; the owner or a cross-tenant role.
   * @param id - item id.
   * @param incidentKey - stable identity of the grave incident.
   * @param reason - what happened, shown with the notice; it is required.
   * @returns the item after the command.
   */
  async suspendForIncident(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    incidentKey: string,
    reason: string,
  ): Promise<FaberLoomBoardItem> {
    const key = incidentKey.trim()
    if (key.length === 0) {
      throw new Error('faberloom: INCIDENT_KEY_REQUIRED — a suspension is idempotent by its incident key')
    }
    if (key.length > MAX_INCIDENT_KEY) {
      throw new Error(`faberloom: INCIDENT_KEY_TOO_LONG — the incident key is capped at ${String(MAX_INCIDENT_KEY)} characters`)
    }
    if (/[\u0000-\u001f]/u.test(key)) {
      throw new Error('faberloom: INCIDENT_KEY_INVALID — the incident key cannot contain control characters')
    }
    const detail = reason.trim()
    if (detail.length === 0) {
      throw new Error('faberloom: REASON_REQUIRED — a suspension records what happened')
    }
    if (detail.length > MAX_INCIDENT_REASON) {
      throw new Error(`faberloom: REASON_TOO_LONG — the reason is capped at ${String(MAX_INCIDENT_REASON)} characters`)
    }
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    const currentState = stateOf(current)
    // A closed work has nothing to stop: suspending it would reopen it and block
    // its business key until a person released it.
    if (currentState === 'EJECUTADO' || currentState === 'DESCARTADO' || currentState === 'SUSTITUIDO') {
      throw new Error(`faberloom: ITEM_CLOSED — ${currentState} does not accept an incident`)
    }
    const suspended = currentState === 'SUSPENDIDO'
    if (suspended && current.incidentKey === key) return toItem(id, current)
    // While another incident is active, an older key is already recorded and
    // must not rewrite the item. After a release the work is live again, so the
    // same key suspends it once more and the history keeps both instants.
    if (suspended && current.suspensions.some(entry => entry.key === key)) return toItem(id, current)
    return await this.mutate(writer, id, 'suspend_incident', (record) => {
      if (stateOf(record) === 'SUSPENDIDO' && record.suspensions.some(entry => entry.key === key)) return record
      const recordState = stateOf(record)
      if (recordState === 'EJECUTADO' || recordState === 'DESCARTADO' || recordState === 'SUSTITUIDO') {
        throw new Error(`faberloom: ITEM_CLOSED — ${recordState} does not accept an incident`)
      }
      const at = new Date().toISOString()
      const before = stateOf(record)
      return {
        ...record,
        state: 'SUSPENDIDO',
        status: legacyStatusOf('SUSPENDIDO'),
        incidentKey: key,
        suspendedAt: at,
        suspensions: [...record.suspensions, { key, at, from: before === 'SUSPENDIDO' ? null : before }].slice(-MAX_INCIDENT_HISTORY),
        suspendedFrom: record.suspendedFrom ?? (before === 'SUSPENDIDO' ? 'PENDIENTE_CRITERIO' : before),
      }
    }, { reason: detail })
  }

  /**
   * Release one suspended item after a person contained the incident. The item
   * returns to the state it had before its first suspension; the incident
   * history stays. Only a person's write reaches this path: the state cannot be
   * cleared by a command that writes another state.
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns the item after the command, unchanged when it was not suspended.
   */
  async releaseIncident(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    this.requireHumanWriter(writer)
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    if (current.incidentKey === null && current.suspendedAt === null) return toItem(id, current)
    return await this.mutate(writer, id, 'release_incident', (record) => {
      // Another command may have written the work while it was suspended; the
      // release clears the incident but keeps that later decision.
      const persisted = record.state as BoardState | null
      // The wire projection drops `suspendedFrom`; the suspension history keeps
      // the prior state per entry, so a release in remote mode restores it too.
      const fromHistory = [...record.suspensions].reverse().find(entry => entry.from !== null && entry.from !== 'SUSPENDIDO')?.from
      const prior: BoardState | null = (record.suspendedFrom as BoardState | null) ?? (fromHistory as BoardState | undefined) ?? null
      const restored = record.state === 'SUSPENDIDO' || persisted === null
        ? (prior === null ? 'PENDIENTE_CRITERIO' : prior)
        : persisted
      return {
        ...record,
        state: restored,
        status: legacyStatusOf(restored),
        incidentKey: null,
        suspendedAt: null,
        suspendedFrom: null,
      }
    })
  }

  /**
   * Archive one item. The name stays for the callers that used to delete: no
   * public path destroys an item, its revisions, its audit, or its key claims
   * (W1.6), and the archived item is recoverable through {@link restoreItem}.
   * The key claims stay because the row still owns its business identity.
   * @param writer - the acting identity.
   * @param id - item id.
   * @returns true once the item is archived; a missing id refuses with `NOT_FOUND`.
   */
  async remove(writer: BoardWriter, id: FaberLoomBoardItemId): Promise<boolean> {
    await this.archiveItem(writer, id)
    return true
  }

  /**
   * Link the item to the routine that will run it, or unlink it with `null`.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param routineId - routine id to attach, or null to detach.
   * @returns the updated item.
   */
  async setRoutine(writer: BoardWriter, id: FaberLoomBoardItemId, routineId: string | null): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    // A closed item's routine attribution is part of the evidence the autonomy
    // count already read; changing it later would move a result between cohorts.
    if (TERMINAL.includes(stateOf(current)) || current.archivedAt !== null) {
      throw new Error('faberloom: NO_ACCESS - a closed item cannot change its routine')
    }
    return await this.mutate(writer, id, 'set_routine', record => ({ ...record, routineId }))
  }

  /**
   * Set the definitive data class of an item, for governance. Raising the class
   * invalidates the tenant's classification cache, because an answer computed
   * under the old class context must not be reused (W-94); the projections are
   * derived live, so they redact on the next read without another write.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param dataClass - class to settle.
   * @returns the item with its definitive class.
   */
  async reclassify(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    dataClass: BoardDataClass,
  ): Promise<FaberLoomBoardItem> {
    const current = await this.requireItem(id)
    this.authorizeWrite(current, writer)
    if (TERMINAL.includes(stateOf(current))) {
      throw new Error('faberloom: NO_ACCESS — a closed item cannot be reclassified')
    }
    const order: readonly BoardDataClass[] = ['N0', 'N1', 'N2', 'N3', 'N4']
    const raised = order.indexOf(dataClass) > order.indexOf(current.dataClass)
    const item = await this.mutate(writer, id, 'reclassify', record => ({
      ...record,
      dataClass,
      dataClassProvisional: false,
    }), { data: { from: current.dataClass, to: dataClass, raised } })
    if (raised) await this.purgeClassificationCache(current.companyId)
    return item
  }

  /**
   * Drop the classification answers of one tenant. Used when a definitive class
   * changes the context an answer was computed in (W-94).
   * @param companyId - tenant whose entries go, or null for the single-tenant store.
   */
  private async purgeClassificationCache(companyId: string | null): Promise<void> {
    const table = (await this.domain()).table('classification_cache')
    for (const [key, entry] of [...table.entries()]) {
      if (entry.companyId !== companyId) continue
      await table.delete(key)
    }
  }

  /**
   * Invalidate a current approval: the item must be revalidated before approval
   * or effects.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param reason - why the item went stale.
   * @returns the updated item.
   */
  async markStale(writer: BoardWriter, id: FaberLoomBoardItemId, reason: string): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'mark_stale', current => ({
      ...current,
      stale: true,
      staleReason: reason,
      approvedRevision: null,
      state: 'PENDIENTE_CRITERIO',
      status: 'needs_review',
    }), { reason })
  }

  /**
   * Clear staleness after checking the changed condition.
   * @param writer - the acting identity.
   * @param id - item id.
   * @param changed - whether the underlying condition actually changed.
   * @returns the updated item.
   */
  async revalidate(writer: BoardWriter, id: FaberLoomBoardItemId, changed: boolean): Promise<FaberLoomBoardItem> {
    return await this.mutate(writer, id, 'revalidate', current => ({
      ...current,
      stale: false,
      staleReason: null,
      state: changed ? 'PENDIENTE_CRITERIO' : stateOf(current),
      status: changed ? 'needs_review' : current.status,
    }))
  }

  /**
   * Record an effect on an item that never had a reserved one. Approval never
   * sends: an explicit authorization is required, and a stale or unapproved item
   * refuses.
   *
   * An item that carries an `effectKey` is refused with `EFFECT_VIA_OUTBOX`: its
   * effect has a reservation and a message, so it is recorded by the consumer's
   * outcome, and this path would bypass `EFFECT_TAKEN` (W-84).
   * @param writer - the acting identity.
   * @param id - item id.
   * @param input - external reference, authorization, and optional detail.
   * @returns the updated item.
   */
  async recordEffect(writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardEffectInput): Promise<FaberLoomBoardItem> {
    if (input.authorization === undefined || input.authorization.trim().length === 0) {
      throw new Error('faberloom: NO_AUTHORIZATION — recording an effect requires an explicit authorization')
    }
    return await this.mutate(writer, id, 'effect', (current) => {
      if (current.stale) throw new Error('faberloom: REVALIDATION_REQUIRED — the item changed after approval')
      if (current.effectKey !== null) {
        throw new Error(
          'faberloom: EFFECT_VIA_OUTBOX — an item with a reserved effect records it through the outbox',
        )
      }
      if (stateOf(current) !== 'APROBADO') throw new Error('faberloom: NO_ACCESS — item is not approved')
      return {
        ...current,
        effects: [...current.effects, {
          ref: input.ref, detail: input.detail ?? null, authorization: input.authorization ?? null,
          at: new Date().toISOString(),
        }],
      }
    })
  }

  /** Normalize a writer identity: a bare id is a legacy single-tenant actor. */
  private actorOf(writer: BoardActor | string): BoardActor {
    return typeof writer === 'string' ? { id: writer } : writer
  }

  /**
   * Refuse an editorial decision that did not come from a session-backed person.
   * An approval, an approval with edits, and an approval with execution change
   * knowledge or send an effect; a tool, an MCP client, or a bare id writes
   * `kind: 'agent'` and reaches this refusal (PROP-09).
   * @param writer - the acting identity.
   * @throws {Error} `HUMAN_ACTION_REQUIRED` when the writer is not a human session.
   */
  private requireHumanWriter(writer: BoardWriter): void {
    if (this.actorOf(writer).kind !== 'human') {
      throw new Error(
        'faberloom: HUMAN_ACTION_REQUIRED — an approval must come from a person in the Mesa, not from a tool or agent',
      )
    }
  }

  /**
   * Refuse a read the actor may not make. The tenant rule comes first; an item
   * without a space stays owner-only, and an item inside a space is readable by
   * whoever the Spaces service lets read that space (owner, member, admin, or a
   * `view` grant). That is W-23: no scope, no read, no count, no list.
   * @param record - the stored item.
   * @param actor - the authenticated reader.
   */
  private async authorizeRead(record: BoardItemRecord, actor: BoardActor): Promise<void> {
    if (!actsAcrossTenants(actor) && record.companyId !== null && record.companyId !== actor.companyId) {
      throw new Error('faberloom: NO_ACCESS — the item belongs to another company')
    }
    if (actsAcrossTenants(actor)) return
    if (record.ownerId === actor.id) return
    if (record.spaceId === null || !await this.spaceReadable(record.spaceId, actor)) {
      throw new Error('faberloom: NO_ACCESS — the item belongs to another owner')
    }
  }

  /**
   * Whether the actor may read one Space. The Spaces service owns the rule
   * (owner, member, admin, or a `view` grant); a composition without that
   * service grants nothing, so no read widens by accident.
   * @param spaceId - the space the item belongs to.
   * @param actor - the authenticated reader.
   * @returns true when the space is readable.
   */
  private async spaceReadable(spaceId: string, actor: BoardActor): Promise<boolean> {
    const spaces = this.ctx.get('faberloomSpaces') as {
      get(actor: { id: string; companyId?: string | undefined; role?: string; readOnly?: boolean }, id: string): Promise<unknown>
    } | undefined
    if (spaces === undefined) return false
    try {
      await spaces.get({ id: actor.id, companyId: actor.companyId, role: actor.role ?? 'client_b2b', readOnly: true }, spaceId)
      return true
    } catch {
      return false
    }
  }

  /**
   * Refuse a write with the same owner+company rule as a read. A bare string
   * writer carries no company, so it cannot mutate a company-scoped item.
   * @param record - the stored item.
   * @param writer - the authenticated writer.
   */
  private authorizeWrite(record: BoardItemRecord, writer: BoardWriter): void {
    const actor = this.actorOf(writer)
    if (actsAcrossTenants(actor)) return
    if (record.ownerId !== actor.id) {
      throw new Error('faberloom: NO_ACCESS — the item belongs to another owner')
    }
    if (record.companyId !== null && record.companyId !== actor.companyId) {
      throw new Error('faberloom: NO_ACCESS — the item belongs to another company')
    }
  }

  /**
   * Read one item the actor is allowed to see.
   * @param actor - the authenticated reader.
   * @param id - item id.
   * @returns the item.
   */
  async get(actor: BoardActor, id: FaberLoomBoardItemId): Promise<FaberLoomBoardItem> {
    if (this.remoteModeSetting === 'on') {
      return await this.remoteCall('get', () => this.remote().get(actor, id))
    }
    const record = await this.requireItem(id)
    await this.authorizeRead(record, actor)
    const item = toItem(id, record)
    if (this.remoteModeSetting === 'shadow') await this.shadowCompareOne(actor, id, item)
    return item
  }

  /**
   * List the actor's items. There is no unfiltered listing: every read is
   * scoped to one identity and, when the deployment knows it, one company.
   * Archived items stay out unless the filter asks for them, which is how the
   * Mesa shows a live table while the work stays recoverable (W1.6).
   * @param actor - the authenticated reader.
   * @param filter - optional state, status, space, and archive filters.
   * @returns items in the canonical queue order (§4): unclassified and
   * space-less first, then the severity, due date, value, creation, and id tuple.
   */
  async list(actor: BoardActor, filter: BoardListFilter = {}): Promise<FaberLoomBoardItem[]> {
    const archived = filter.archived === true
    if (this.remoteModeSetting === 'on') {
      // `archived` is this service's filter, not a field of the central list
      // API: the remote rows are read whole and the side is chosen here.
      const { archived: _archived, ...remoteFilter } = filter
      const remote = await this.remoteCall('list', () => this.remote().list(actor, remoteFilter))
      return remote.filter(item => (item.archivedAt != null) === archived)
    }
    const out: FaberLoomBoardItem[] = []
    // One Space lookup per distinct space: a member's queue may hold hundreds of
    // items from the same space, and W-23 asks for scope, not per-row calls.
    const readable = new Map<string, boolean>()
    const crossTenant = actsAcrossTenants(actor)
    for (const [id, record] of (await this.items()).entries()) {
      if (!crossTenant && record.companyId !== null && record.companyId !== actor.companyId) continue
      if (!crossTenant && record.ownerId !== actor.id) {
        if (record.spaceId === null) continue
        let allowed = readable.get(record.spaceId)
        if (allowed === undefined) {
          allowed = await this.spaceReadable(record.spaceId, actor)
          readable.set(record.spaceId, allowed)
        }
        if (!allowed) continue
      }
      if ((record.archivedAt !== null) !== archived) continue
      if (filter.status !== undefined && record.status !== filter.status) continue
      if (filter.state !== undefined && stateOf(record) !== filter.state) continue
      if (filter.spaceId !== undefined && record.spaceId !== filter.spaceId) continue
      out.push(toItem(id, record))
    }
    const ordered = orderBoardItems(out)
    if (this.remoteModeSetting === 'shadow') await this.shadowCompare(actor, filter, ordered)
    return ordered
  }

  /**
   * List the actor's archived items. A shortcut for
   * `list(actor, { ...filter, archived: true })`.
   * @param actor - the authenticated reader.
   * @param filter - optional state, status, and space filters.
   * @returns the archived items in the canonical queue order.
   */
  async listArchived(
    actor: BoardActor,
    filter: Omit<BoardListFilter, 'archived'> = {},
  ): Promise<FaberLoomBoardItem[]> {
    return await this.list(actor, { ...filter, archived: true })
  }
}

export default FaberLoomBoard
