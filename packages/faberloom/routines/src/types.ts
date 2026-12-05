/**
 * Public type vocabulary of the native product routines and their persistent
 * execution: versioned routine definitions, triggers, step handlers, execution
 * and effect state, waits, idempotency evidence, per-user event sources, and
 * migration. Authoring inputs use optional fields; stored and consumer types
 * use `null` so they match the durable records exactly.
 * @module @deepseek-ai/dsh-faberloom-routines/src/types
 */

import type { Branded } from '@deepseek-ai/dsh-brand'

/** Identifies one routine. */
export type FaberLoomRoutineId = Branded<'FaberLoomRoutineId'>

/** Identifies one execution. */
export type FaberLoomExecutionId = Branded<'FaberLoomExecutionId'>

/** Routine lifecycle. */
export type RoutineStatus = 'draft' | 'active' | 'paused'

/**
 * Who may see one routine:
 * - `shared` — published to its Space's members,
 * - `private` — kept to its owner; never published, so no other member, or
 *   their agent, reads or edits it even while holding every module permission.
 */
export type RoutineVisibility = 'shared' | 'private'

/** Execution lifecycle. */
export type ExecutionStatus = 'running' | 'waiting' | 'completed' | 'failed' | 'needs_review'

/** One declared way a routine starts (stored shape). */
export interface RoutineTrigger {
  /** Trigger kind. */
  readonly kind: 'manual' | 'event' | 'email' | 'date' | 'recurrence'
  /** Case-insensitive subject pattern, cadence, cron expression, or `null`. */
  readonly match: string | null
  /**
   * IANA timezone the recurrence and cron cadence are evaluated in, or `null`
   * for UTC. A `date` trigger keeps UTC.
   */
  readonly timezone: string | null
  /** Allowed local weekdays (0 = Sunday … 6 = Saturday); empty allows every day. */
  readonly days: readonly number[]
  /** First local hour (inclusive, 0..24) the trigger may fire, or `null` for 00:00. */
  readonly windowFrom: number | null
  /** Last local hour (exclusive, 0..24) the trigger may fire, or `null` for 24. */
  readonly windowTo: number | null
  /** When true, local Saturday and Sunday are skipped. */
  readonly businessDays: boolean
}

/** Trigger authoring input. */
export interface RoutineTriggerInput {
  readonly kind: 'manual' | 'event' | 'email' | 'date' | 'recurrence'
  readonly match?: string
  /** IANA timezone the cadence is evaluated in; omitted means UTC. */
  readonly timezone?: string
  /** Allowed local weekdays (0 = Sunday … 6 = Saturday); omitted allows every day. */
  readonly days?: readonly number[]
  /** Allowed local hour window; omitted allows the whole day. */
  readonly window?: { readonly from: number; readonly to: number }
  /** When true, local Saturday and Sunday are skipped. */
  readonly businessDays?: boolean
}

/** One declared step of a routine (stored shape). */
export interface RoutineStep {
  /** Stable step id within the routine. */
  readonly id: string
  /** Human instruction for the step. */
  readonly instruction: string
  /** Registered handler that performs the step. */
  readonly handler: string
  /** Steps that must complete first. */
  readonly dependsOn: readonly string[]
  /** Kind-specific configuration the compiled routine carries; `{}` when none. */
  readonly config: Readonly<Record<string, unknown>>
  /**
   * A gate step whose completed `{passed}` result decides this step: the step
   * runs only when `passed` equals the gate expectation, and is skipped
   * otherwise. `null` runs unconditionally.
   */
  readonly gateStepId: string | null
  /** Expected `passed` value of {@link gateStepId}`s result, or `null` with no gate. */
  readonly gateExpect: boolean | null
  /** Event key or `/regex/` pattern the step waits for, or `null`. */
  readonly waitFor: string | null
  /** Whether the step performs a ledgered external effect. */
  readonly effect: boolean
  /** Event data key compared on resume, or `null`. */
  readonly revalidateKey: string | null
  /** Expected value for {@link revalidateKey}, or `null`. */
  readonly revalidateExpect: string | null
  /** Attempts the handler may make before the step is failed; at least 1. */
  readonly maxAttempts: number
}

/** Step authoring input. */
export interface RoutineStepInput {
  readonly id: string
  readonly instruction: string
  readonly handler: string
  readonly dependsOn?: readonly string[]
  /** Kind-specific configuration; defaults to `{}`. */
  readonly config?: Readonly<Record<string, unknown>>
  /** Gate step and expected `passed` value; omission runs unconditionally. */
  readonly gate?: { readonly stepId: string; readonly expect: boolean } | undefined
  readonly waitFor?: string
  readonly effect?: boolean
  readonly revalidateKey?: string
  readonly revalidateExpect?: string
  /** Attempts the handler may make before the step is failed; defaults to 1. */
  readonly maxAttempts?: number
}

/** The stored procedure of one routine version. */
export interface RoutineDefinition {
  /** What the routine is for. */
  readonly intent: string
  /** Declared triggers. */
  readonly triggers: readonly RoutineTrigger[]
  /** Declared steps. */
  readonly steps: readonly RoutineStep[]
  /** Expected outcome. */
  readonly expectedResult: string
  /** Permissions the routine may use. */
  readonly permissions: readonly string[]
  /** What to do when a step fails. */
  readonly failurePolicy: 'stop' | 'continue' | 'review'
  /**
   * Most executions of this routine the dispatcher lets run (or wait at the
   * same time; a scheduled slot is skipped while the limit is reached), or
   * `null` for no limit.
   */
  readonly maxConcurrency: number | null
}

/** Definition authoring input. */
export interface RoutineDefinitionInput {
  readonly intent: string
  readonly triggers: readonly RoutineTriggerInput[]
  readonly steps: readonly RoutineStepInput[]
  readonly expectedResult: string
  readonly permissions: readonly string[]
  readonly failurePolicy: 'stop' | 'continue' | 'review'
  /** Concurrency cap; omitted means no limit. */
  readonly maxConcurrency?: number
}

/** One versioned routine as consumers read it. */
export interface FaberLoomRoutine {
  /** Stable routine id. */
  readonly id: FaberLoomRoutineId
  /** Owning identity. */
  readonly ownerId: string
  /** Display name. */
  readonly name: string
  /** Lifecycle status. */
  readonly status: RoutineStatus
  /** Current version. */
  readonly version: number
  /** Current definition. */
  readonly definition: RoutineDefinition
  /** Every stored version, ascending. */
  readonly versions: readonly number[]
  /** Space the routine belongs to, or `null` for the personal scope. */
  readonly spaceId: string | null
  /** Who may see the routine. */
  readonly visibility: RoutineVisibility
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 instant of the last durable mutation. */
  readonly updatedAt: string
}

/** Routine creation or edit input. */
export interface RoutineInput {
  /** Display name. */
  readonly name: string
  /** The procedure. */
  readonly definition: RoutineDefinitionInput
  /** Space the routine belongs to; omit to keep the current one (null when new). */
  readonly spaceId?: string | null
}

/**
 * One saved edit of an active routine. The draft names the definition a
 * candidate would run, while the active version keeps running unchanged.
 */
export interface RoutineDraft {
  /** Display name the activated version would carry. */
  readonly name: string
  /** The proposed procedure. */
  readonly definition: RoutineDefinition
  /** Version the running routine had when the draft was saved. */
  readonly baseVersion: number
  /** SHA-256 of the stored definition, so a test result is invalidated when the definition changes. */
  readonly hash: string
  /** ISO-8601 instant the current draft was saved. */
  readonly createdAt: string
  /** ISO-8601 instant of the last edit of the draft. */
  readonly updatedAt: string
}

/** One case a draft test simulates. */
export interface RoutineDraftCase {
  /** Execution input the simulated steps would receive. */
  readonly input?: unknown
  /** Event the simulated run would see; a step waiting for another event parks. */
  readonly event?: IngestEvent
}

/** One step of a simulated draft run. */
export interface RoutineDraftStepResult {
  /** Step id. */
  readonly stepId: string
  /**
   * `simulated` when the step was reached, `waiting` when it parks on an event
   * the case does not carry, `pending` for steps after a parked one.
   */
  readonly status: 'simulated' | 'waiting' | 'pending'
  /** Whether a real run would perform a ledgered external effect here. */
  readonly wouldEffect: boolean
}

/** The simulated run of one draft for one case. */
export interface RoutineDraftRun {
  /** `waiting` when the simulated run parks before its last step. */
  readonly status: 'simulated' | 'waiting'
  /** Steps in dependency order. */
  readonly steps: readonly RoutineDraftStepResult[]
}

/** One simulated case and the real execution it compares against. */
export interface RoutineDraftCaseResult {
  /** What the draft would do; no handler runs and no record is written. */
  readonly proposed: RoutineDraftRun
  /**
   * The latest real execution of the active version that matches the case's
   * event, or `null` when nothing comparable ran.
   */
  readonly actual: Execution | null
}

/** Outcome of testing a draft against several cases. */
export interface RoutineDraftTestReport {
  /** Routine whose draft was tested. */
  readonly routineId: FaberLoomRoutineId
  /** Hash of the tested draft; a later edit changes it. */
  readonly hash: string
  /** One result per supplied case, in order. */
  readonly cases: readonly RoutineDraftCaseResult[]
}

/** One evidence entry attached to an execution. */
export interface ExecutionEvidence {
  /** Channel that produced the evidence. */
  readonly channel: string
  /** External event key, or `null`. */
  readonly eventKey: string | null
  /** ISO-8601 instant. */
  readonly at: string
}

/** Per-step execution state. */
export interface StepState {
  /**
   * Step status. `simulated` is a shadow run's effectful step: it records what
   * would run without calling the handler or writing the effect ledger.
   */
  readonly status: 'pending' | 'running' | 'waiting' | 'completed' | 'failed' | 'skipped' | 'simulated'
  /** Step result. */
  readonly result: unknown
  /** Stable reason code, or `null`. */
  readonly reason: string | null
  /** Handler attempts made so far. */
  readonly attempts: number
}

/** One failed step the engine handed to the dead-letter and alert path. */
export interface ExecutionReview {
  /** Execution that reached review. */
  readonly executionId: string
  /** Routine that produced it. */
  readonly routineId: string
  /** Owning identity. */
  readonly ownerId: string
  /** Step that failed, or `null` for an execution-level failure. */
  readonly stepId: string | null
  /** Stable reason: the handler message, `EFFECT_UNCERTAIN`, `WAIT_TIMEOUT`, or similar. */
  readonly reason: string
  /** Handler attempts the failing step made. */
  readonly attempts: number
  /** ISO-8601 instant of the review. */
  readonly at: string
}

/** One persistent execution of a routine version. */
export interface Execution {
  /** Stable execution id. */
  readonly id: FaberLoomExecutionId
  /** Routine that produced it. */
  readonly routineId: FaberLoomRoutineId
  /** Routine version this execution started with. */
  readonly routineVersion: number
  /** Owning identity. */
  readonly ownerId: string
  /** Current status. */
  readonly status: ExecutionStatus
  /** Idempotency key. */
  readonly idempotencyKey: string
  /** Per-step state. */
  readonly steps: Record<string, StepState>
  /** Evidence from every channel that referenced this case. */
  readonly evidence: readonly ExecutionEvidence[]
  /** The event that produced or resumed the execution, or `null`. */
  readonly event: IngestEvent | null
  /** Every event the execution has received, oldest first. */
  readonly events: readonly IngestEvent[]
  /** The wait pattern the execution is blocked on, or `null`. */
  readonly waitingFor: string | null
  /**
   * When the wait stops being reasonable, as an ISO-8601 instant, or `null`
   * when the execution is not waiting or the wait carries no deadline.
   */
  readonly deadlineAt: string | null
  /** Stable reason code, or `null`. */
  readonly reason: string | null
  /**
   * Whether the run is an observation: its effectful steps are simulated, it
   * never answers a grant, and it does not count as an execution at its version.
   */
  readonly shadow: boolean
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 instant of the last durable mutation. */
  readonly updatedAt: string
}

/** One event delivered into a routine. */
export interface IngestEvent {
  /** Stable event key used for dedupe. */
  readonly key: string
  /** Event kind. */
  readonly type: 'event' | 'email' | 'date' | 'recurrence'
  /** Subject matched by routine triggers. */
  readonly subject?: string
  /** Free event data steps read. */
  readonly data?: Record<string, unknown>
}

/** One per-user event source with its token. */
export interface EventSource {
  /** Stable source id. */
  readonly id: string
  /** Owning identity. */
  readonly ownerId: string
  /** Source kind. */
  readonly kind: 'email' | 'webhook'
  /** Display label. */
  readonly label: string
  /** Bearer token for `ingestForToken`. */
  readonly token: string
  /** ISO-8601 creation instant. */
  readonly createdAt: string
}

/** Handler context passed to a step handler. */
export interface StepContext {
  /** Execution id. */
  readonly executionId: string
  /** Routine id. */
  readonly routineId: FaberLoomRoutineId
  /** Step id. */
  readonly stepId: string
  /** The execution input. */
  readonly input: unknown
  /** The event that resumed the step, when any. */
  readonly event: IngestEvent | undefined
  /** The running step's kind-specific configuration. */
  readonly config: Readonly<Record<string, unknown>>
  /** Results of completed steps, keyed by step id. */
  readonly results: Readonly<Record<string, unknown>>
  /** Every event the execution has received, oldest first. */
  readonly events: readonly IngestEvent[]
}

/** A registered step handler. */
export type StepHandler = (context: StepContext) => unknown

/** Start request for one execution. */
export interface StartExecutionRequest {
  /** Routine to run. */
  readonly routineId: FaberLoomRoutineId
  /** Idempotency key; a repeated key dedupes to the same case. */
  readonly idempotencyKey: string
  /** Starting channel label. */
  readonly channel: string
  /** Execution input. */
  readonly input?: unknown
  /** Event that triggered the start, when any. */
  readonly event?: IngestEvent
  /**
   * Run as an observation: effectful steps are simulated, no effect, notice, or
   * review is produced, and the run does not consume the idempotency key or
   * count toward its version.
   */
  readonly shadow?: boolean
}

/** Start result. */
export interface StartExecutionResult {
  /** The execution (existing when deduped). */
  readonly execution: Execution
  /** True when an existing execution was reused instead of creating one. */
  readonly deduped: boolean
}

/** Dispatcher tick request. */
export interface TickRequest {
  /** Events to deliver to waiting executions. */
  readonly events: readonly IngestEvent[]
  /** Current instant; defaults to now. */
  readonly now?: string
}

/** Dispatcher tick result. */
export interface TickResult {
  /** Executions resumed this tick. */
  readonly resumed: readonly FaberLoomExecutionId[]
}

/** Reactivation evidence for a paused routine. */
export interface ResumeRoutineRequest {
  /** Routine version the caller saw when it paused or reviewed the routine. */
  readonly version: number
  /** What caused the pause or the failure that led to it (A14). */
  readonly cause: string
  /** What changes so the routine may run again (A15). */
  readonly correction: string
  /** Exact identity authorized to reactivate; must equal the routine owner. */
  readonly authority: string
}

/** Planned step changes for a version migration. */
export interface MigrationPlan {
  /** Execution being migrated. */
  readonly executionId: FaberLoomExecutionId
  /** Version the execution runs now. */
  readonly fromVersion: number
  /** Version it would move to. */
  readonly toVersion: number
  /** Steps that already completed and are preserved. */
  readonly preserved: readonly string[]
  /** Steps the target version adds and the execution still has to run. */
  readonly added: readonly string[]
}
