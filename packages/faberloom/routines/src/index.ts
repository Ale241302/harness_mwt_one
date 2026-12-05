/**
 * Native product routines (`ctx.faberloomRoutines`): versioned routines with
 * validation, candidate drafts that simulate a proposed definition without
 * effects, shadow runs that observe a version without counting, persistent
 * executions that keep their starting version, a persistent dispatcher for
 * waits, an idempotent start with cross-channel evidence, an effect ledger with
 * reconciliation, per-user event sources, and version migration. Records are
 * durable through `ctx.storageDomain`.
 * @module @deepseek-ai/dsh-faberloom-routines
 */

import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { brandString } from '@deepseek-ai/dsh-brand'
import type {} from '@deepseek-ai/dsh-faberloom-access'
import { classifyRoutine } from './cloud.ts'
import {
  routinesDomainSpec,
  type EffectLedgerRecord,
  type EventRecord,
  type ExecutionRecord,
  type RoutineRecord,
} from './spec.ts'
import type { Domain, KvTable } from '@deepseek-ai/dsh-storage-domain'
import type {
  EventSource,
  Execution,
  ExecutionReview,
  ExecutionStatus,
  FaberLoomExecutionId,
  FaberLoomRoutine,
  FaberLoomRoutineId,
  IngestEvent,
  MigrationPlan,
  RoutineDefinition,
  RoutineDefinitionInput,
  RoutineDraft,
  RoutineDraftCase,
  RoutineDraftCaseResult,
  RoutineDraftRun,
  RoutineDraftStepResult,
  RoutineDraftTestReport,
  RoutineInput,
  RoutineStep,
  RoutineVisibility,
  ResumeRoutineRequest,
  StartExecutionRequest,
  StartExecutionResult,
  StepContext,
  StepHandler,
  StepState,
  TickRequest,
  TickResult,
} from './types.ts'

export type * from './types.ts'

/**
 * Handlers E1 refuses to execute. A routine that still names one cannot stay
 * active: it would either send without an approved message or wait forever.
 */
const DENIED_HANDLERS: ReadonlySet<string> = new Set(['smtp', 'email.send'])

/** One routine the transition pass paused, with the reason the owner reads. */
export interface RoutineTransitionEntry {
  /** Routine id. */
  readonly id: FaberLoomRoutineId
  /** Routine name at the moment it was paused. */
  readonly name: string
  /** Why this build cannot execute it. */
  readonly reason: string
}

/** Outcome of {@link FaberLoomRoutines.classifyInherited}. */
export interface RoutineTransitionReport {
  /** Active routines the pass looked at. */
  readonly scanned: number
  /** Routines paused because this build cannot execute them truthfully. */
  readonly paused: readonly RoutineTransitionEntry[]
  /** Active routines that stayed active. */
  readonly kept: number
}
export * from './builtins.ts'
export { routineDefinitionsMatch } from './equality.ts'
import type {} from '@deepseek-ai/dsh-faberloom-notices'
export { classifyCloudSteps, classifyRoutine, vpsOwnsCloudRuns } from './cloud.ts'
export type { CloudExecutionProfile, CloudExecutionScope, CloudStepInput } from './cloud.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomRoutines: FaberLoomRoutines
  }
}

/** Deployment-supplied execution policy. */
export interface Config {
  /**
   * How long a parked step may wait before a pass moves its execution to
   * review, in milliseconds. A deployment shortens it to notice a lost reply
   * sooner; the default is one day.
   */
  waitTimeoutMs?: number
}

/** Schemastery configuration for the routines engine. */
export const Config: z<Config> = z.object({
  waitTimeoutMs: z.number(),
})

/** How long a parked step waits before its execution needs review. */
export const DEFAULT_WAIT_TIMEOUT_MS = 24 * 60 * 60 * 1000

/** Shortest wait policy a deployment may declare. */
export const MIN_WAIT_TIMEOUT_MS = 60_000

/**
 * Coerce an authoring permissions value into the string list the engine stores.
 *
 * Models frequently omit `permissions`, send one string, or repeat entries.
 * The old direct spread threw `input.permissions is not iterable` and left the
 * routine as a draft; accepting the common shapes keeps the authoring path
 * usable while still refusing non-text permissions.
 * @param value - the permissions an author sent (array, string, or absent).
 * @returns the de-duplicated, trimmed permission names.
 */
export function normalizePermissions(value: unknown): string[] {
  if (value === undefined || value === null) return []
  if (typeof value === 'string') {
    const name = value.trim()
    return name.length === 0 ? [] : [name]
  }
  if (Array.isArray(value)) {
    const names = value
      .filter((entry): entry is string => typeof entry === 'string')
      .map(entry => entry.trim())
      .filter(entry => entry.length > 0)
    return [...new Set(names)]
  }
  return []
}

/** Read an unknown object as a record without trusting its prototype. */
function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

/** First non-empty text among the supplied values. */
function firstText(...values: readonly unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  }
  return ''
}

/** Optional text, with empty values stored as null. */
function optionalText(value: unknown): string | null {
  const text = firstText(value)
  return text.length === 0 ? null : text
}

/** Optional positive safe integer. */
function optionalPositiveInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null
}

/** Trigger names models commonly substitute for the canonical kind. */
function triggerKind(value: unknown): RoutineDefinition['triggers'][number]['kind'] {
  const kind = firstText(value).toLowerCase()
  if (kind === 'manual' || kind === 'event' || kind === 'email' || kind === 'date' || kind === 'recurrence') return kind
  if (kind === 'webhook' || kind === 'hook') return 'event'
  if (kind === 'mail' || kind === 'imap') return 'email'
  if (kind === 'schedule' || kind === 'scheduled' || kind === 'interval' || kind === 'cron' || kind === 'hourly' || kind === 'daily') return 'recurrence'
  return 'manual'
}

/** Map the handler words a model invents onto the handlers this product registers. */
function stepHandler(value: unknown): string {
  const handler = firstText(value).toLowerCase()
  const aliases: Readonly<Record<string, string>> = {
    manual: 'agent',
    'manual-step': 'agent',
    manual_step: 'agent',
    human: 'agent',
    approval: 'agent',
    approve: 'agent',
    review: 'agent',
    task: 'agent',
    'mcp.call': 'mcp',
    mcp_call: 'mcp',
    email: 'email.send',
    send: 'email.send',
    'email.send': 'email.send',
    'email.followup': 'email.followup',
    'email.extract-spreadsheet-link': 'email.extract-spreadsheet-link',
    wait: 'wait',
    agent: 'agent',
    mcp: 'mcp',
    backup: 'backup',
  }
  return aliases[handler] ?? (handler.length === 0 ? 'agent' : handler)
}

/** Accept the string or nested-object failure policies a model may send. */
function failurePolicy(value: unknown): RoutineDefinition['failurePolicy'] {
  const direct = firstText(value).toLowerCase()
  if (direct === 'stop' || direct === 'continue' || direct === 'review') return direct
  const nested = asRecord(value)
  const policy = firstText(nested.onStepFailure, nested.onFailure, nested.policy).toLowerCase()
  return policy === 'stop' || policy === 'continue' || policy === 'review' ? policy : 'review'
}

/**
 * Normalize an authoring definition into its stored shape.
 *
 * A model can invent `type` instead of `kind`, a `manual` handler, a nested
 * failure policy, or omit a handler entirely. Those shapes are normalized here
 * so a valid intent is not left as an inactive draft over a vocabulary mistake;
 * the engine still validates ids, dependencies, cycles, and handler names.
 */
function normalizeDefinition(input: RoutineDefinitionInput): RoutineDefinition {
  const raw = input as unknown as Record<string, unknown>
  const rawTriggers = Array.isArray(raw.triggers) ? raw.triggers : []
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : []
  return {
    intent: firstText(raw.intent),
    triggers: rawTriggers.length === 0
      ? [{ kind: 'manual', match: null, timezone: null, days: [], windowFrom: null, windowTo: null, businessDays: false }]
      : rawTriggers.map((entry) => {
        const trigger = asRecord(entry)
        const window = asRecord(trigger.window)
        const days = Array.isArray(trigger.days)
          ? [...new Set(trigger.days.filter((day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6))]
          : []
        return {
          kind: triggerKind(trigger.kind ?? trigger.type),
          match: optionalText(trigger.match),
          timezone: optionalText(trigger.timezone),
          days,
          windowFrom: optionalPositiveInteger(window.from) === null ? null : Number(window.from),
          windowTo: optionalPositiveInteger(window.to) === null ? null : Number(window.to),
          businessDays: trigger.businessDays === true,
        }
      }),
    steps: rawSteps.map((entry, index) => {
      const step = asRecord(entry)
      const gate = asRecord(step.gate)
      const config = asRecord(step.config)
      const dependsOn = Array.isArray(step.dependsOn)
        ? step.dependsOn.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map(id => id.trim())
        : []
      return {
        id: firstText(step.id) || `step-${String(index + 1)}`,
        instruction: firstText(step.instruction, step.title, step.description, step.type),
        handler: stepHandler(step.handler ?? step.type),
        dependsOn: [...new Set(dependsOn)],
        config: { ...config },
        gateStepId: optionalText(gate.stepId),
        gateExpect: typeof gate.expect === 'boolean' ? gate.expect : null,
        waitFor: optionalText(step.waitFor),
        effect: step.effect === true,
        revalidateKey: optionalText(step.revalidateKey),
        revalidateExpect: optionalText(step.revalidateExpect),
        // Only a missing value gets the default; a malformed value must still
        // reach validation so the engine can report BAD_MAX_ATTEMPTS.
        maxAttempts: step.maxAttempts === undefined ? 1 : step.maxAttempts as number,
      }
    }),
    expectedResult: firstText(raw.expectedResult, raw.intent),
    permissions: normalizePermissions(raw.permissions),
    failurePolicy: failurePolicy(raw.failurePolicy),
    // Preserve a malformed value for validation instead of silently clearing it.
    maxConcurrency: raw.maxConcurrency === undefined ? null : raw.maxConcurrency as number,
  }
}

/** Project a definition into the mutable record shape zod stores. */
function toStoredDefinition(definition: RoutineDefinition): RoutineRecord['definition'] {
  return {
    intent: definition.intent,
    triggers: definition.triggers.map(trigger => ({
      kind: trigger.kind,
      match: trigger.match,
      timezone: trigger.timezone,
      days: [...trigger.days],
      windowFrom: trigger.windowFrom,
      windowTo: trigger.windowTo,
      businessDays: trigger.businessDays,
    })),
    steps: definition.steps.map(step => ({
      id: step.id,
      instruction: step.instruction,
      handler: step.handler,
      dependsOn: [...step.dependsOn],
      config: { ...step.config },
      gateStepId: step.gateStepId,
      gateExpect: step.gateExpect,
      waitFor: step.waitFor,
      effect: step.effect,
      revalidateKey: step.revalidateKey,
      revalidateExpect: step.revalidateExpect,
      maxAttempts: step.maxAttempts,
    })),
    expectedResult: definition.expectedResult,
    permissions: normalizePermissions(definition.permissions),
    failurePolicy: definition.failurePolicy,
    maxConcurrency: definition.maxConcurrency,
  }
}

/**
 * Stable hash of a stored definition, so a tested draft is invalidated when the
 * definition it was tested against changes.
 * @param definition - the stored definition.
 * @returns the SHA-256 hex digest.
 */
function definitionHash(definition: RoutineDefinition): string {
  return createHash('sha256').update(JSON.stringify(definition)).digest('hex')
}

/** Validate a routine definition against the registered handlers. */
function validateDefinition(definition: RoutineDefinition, handlers: ReadonlySet<string>): string[] {
  const problems: string[] = []
  if (definition.maxConcurrency !== null && (!Number.isSafeInteger(definition.maxConcurrency) || definition.maxConcurrency < 1)) {
    problems.push(`BAD_MAX_CONCURRENCY:${String(definition.maxConcurrency)}`)
  }
  const known = new Set(definition.steps.map(step => step.id))
  for (const step of definition.steps) {
    if (!handlers.has(step.handler)) problems.push(`MISSING_HANDLER:${step.id}:${step.handler}`)
    if (!Number.isSafeInteger(step.maxAttempts) || step.maxAttempts < 1) problems.push(`BAD_MAX_ATTEMPTS:${step.id}:${String(step.maxAttempts)}`)
    for (const dependency of step.dependsOn) {
      if (!known.has(dependency)) problems.push(`MISSING_DEPENDENCY:${step.id}:${dependency}`)
    }
  }
  const color = new Map<string, number>()
  const byId = new Map(definition.steps.map(step => [step.id, step]))
  const visit = (id: string): boolean => {
    const state = color.get(id) ?? 0
    if (state === 1) return true
    if (state === 2) return false
    color.set(id, 1)
    for (const dependency of byId.get(id)?.dependsOn ?? []) {
      if (visit(dependency)) return true
    }
    color.set(id, 2)
    return false
  }
  for (const step of definition.steps) {
    if (visit(step.id)) {
      problems.push(`CYCLE:${step.id}`)
      break
    }
  }
  return problems
}

/** Whether a gate step's result reported `passed: true`. */
function gatePassed(result: unknown): boolean {
  return result !== null && typeof result === 'object' && (result as { passed?: unknown }).passed === true
}

/** Order steps so every dependency precedes its dependents. */
function orderSteps(steps: readonly RoutineStep[]): RoutineStep[] {
  const done = new Set<string>()
  const out: RoutineStep[] = []
  let remaining = [...steps]
  while (remaining.length > 0) {
    const ready = remaining.filter(step => step.dependsOn.every(dependency => done.has(dependency)))
    if (ready.length === 0) break
    for (const step of ready) {
      out.push(step)
      done.add(step.id)
    }
    remaining = remaining.filter(step => !done.has(step.id))
  }
  return out
}

/**
 * Parse a compiled delay wait (`@delay:<seconds>`) into milliseconds, or null
 * when the pattern is an event key, subject substring, or regex.
 * @param pattern - the step's wait pattern.
 * @returns the delay in milliseconds, or null.
 */
function delayMsOf(pattern: string): number | null {
  const match = /^@delay:(\d+(?:\.\d+)?)$/.exec(pattern)
  return match === null ? null : Number(match[1]) * 1000
}

/** Whether an event satisfies a wait pattern: `/regex/`, an exact key, or a subject substring. */
function eventMatches(pattern: string, event: IngestEvent): boolean {
  if (pattern.startsWith('/') && pattern.endsWith('/') && pattern.length > 2) {
    try {
      return new RegExp(pattern.slice(1, -1), 'i').test(event.subject ?? event.key)
    } catch {
      return false
    }
  }
  if (event.key === pattern) return true
  return (event.subject ?? '').toLowerCase().includes(pattern.toLowerCase())
}

/** Map a durable event to the consumer-facing event. */
function toEvent(record: EventRecord): IngestEvent {
  return {
    key: record.key,
    type: record.type,
    ...record.subject === null ? {} : { subject: record.subject },
    ...record.data === null ? {} : { data: record.data },
  }
}

/** Map one incoming event to its durable record. */
function toEventRecord(event: IngestEvent): EventRecord {
  return {
    key: event.key,
    type: event.type,
    subject: event.subject ?? null,
    data: event.data ?? null,
  }
}

/** Map a durable execution to the consumer-facing execution. */
function toExecution(id: FaberLoomExecutionId, record: ExecutionRecord): Execution {
  return {
    id,
    routineId: record.routineId,
    routineVersion: record.routineVersion,
    ownerId: record.ownerId,
    status: record.status,
    idempotencyKey: record.idempotencyKey,
    steps: record.steps,
    evidence: record.evidence,
    event: record.event === null ? null : toEvent(record.event),
    events: record.events.map(toEvent),
    waitingFor: record.waitingFor,
    deadlineAt: record.deadlineAt ?? null,
    reason: record.reason,
    shadow: record.shadow,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

/** Prepare a fresh step-state map for a definition. */
function initialState(definition: RoutineDefinition): Record<string, StepState> {
  const steps: Record<string, StepState> = {}
  for (const step of definition.steps) steps[step.id] = { status: 'pending', result: null, reason: null, attempts: 0 }
  return steps
}

/**
 * The product routines service: versioned definitions, validated activation,
 * persistent executions, dispatcher, effects ledger, sources, and migration.
 */
export class FaberLoomRoutines extends Service {
  static inject = ['storageDomain', 'faberloomAccess']

  private domainPromise: Promise<Domain<typeof routinesDomainSpec>> | undefined
  private readonly handlers = new Map<string, StepHandler>()

  private readonly reviewListeners = new Set<(review: ExecutionReview) => void>()
  private locked = false

  /**
   * @param ctx - Cordis context owning the service fiber.
   * @param config - the deployment's wait policy.
   */
  constructor(ctx: Context, private readonly config: Config = {}) {
    super(ctx, 'faberloomRoutines')
    const timeout = this.config.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS
    if (!Number.isSafeInteger(timeout) || timeout < MIN_WAIT_TIMEOUT_MS) {
      throw new Error(`faberloom: waitTimeoutMs must be a whole number of at least ${String(MIN_WAIT_TIMEOUT_MS)} ms`)
    }
  }

  /** How long a parked step may wait before the dispatcher moves it to review. */
  private waitTimeoutMs(): number {
    return this.config.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS
  }

  private domain(): Promise<Domain<typeof routinesDomainSpec>> {
    this.domainPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(routinesDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.routinesDomainClose')
      return domain
    })()
    return this.domainPromise
  }

  private async routines(): Promise<KvTable<string, RoutineRecord>> { return (await this.domain()).table('routines') }
  private async versions(): Promise<KvTable<string, { routineId: FaberLoomRoutineId; version: number; definition: RoutineRecord['definition']; createdAt: string }>> {
    return (await this.domain()).table('routine_versions')
  }
  private async executions(): Promise<KvTable<string, ExecutionRecord>> { return (await this.domain()).table('executions') }
  private async effects(): Promise<KvTable<string, EffectLedgerRecord>> { return (await this.domain()).table('effects') }
  private async sources(): Promise<KvTable<string, { ownerId: string; kind: 'email' | 'webhook'; label: string; token: string; createdAt: string }>> {
    return (await this.domain()).table('sources')
  }
  private async eventKeys(): Promise<KvTable<string, { ownerId: string; eventKey: string }>> {
    return (await this.domain()).table('event_keys')
  }

  // ── Handlers ────────────────────────────────────────────────────────

  /**
   * Register one step handler.
   * @param name - handler name referenced by steps.
   * @param handler - the sync or async handler.
   * @returns the disposer removing the handler.
   */
  registerHandler(name: string, handler: StepHandler): () => void {
    this.handlers.set(name, handler)
    return () => {
      if (this.handlers.get(name) === handler) this.handlers.delete(name)
    }
  }

  /**
   * List registered handler names.
   * @returns the names.
   */
  listHandlers(): string[] { return [...this.handlers.keys()] }

  /**
   * Classify the routines inherited from a previous run and pause the ones this
   * build cannot execute truthfully.
   *
   * E1 denies every write: a routine whose steps send mail has no approved
   * message to send, and a step naming a handler this build does not register
   * cannot run at all. Pausing keeps the work visible and reversible instead of
   * reactivating it on boot. The pass is idempotent: a paused routine is not
   * touched again, so a restart neither repeats the notice nor rewrites state.
   * @returns how many routines were scanned, paused, and kept active.
   */
  async classifyInherited(): Promise<RoutineTransitionReport> {
    const table = await this.routines()
    const paused: RoutineTransitionEntry[] = []
    let scanned = 0
    let kept = 0
    for (const [rawId, record] of table.entries()) {
      if (record.status !== 'active') continue
      scanned += 1
      const reason = this.incompatibilityOf(record)
      if (reason === null) {
        kept += 1
        continue
      }
      const next: RoutineRecord = { ...record, status: 'paused', updatedAt: new Date().toISOString() }
      await table.update(rawId, () => next)
      paused.push({ id: rawId as FaberLoomRoutineId, name: record.name, reason })
      const notices = this.ctx.get('faberloomNotices')
      if (notices !== undefined) {
        await notices.publish({
          ownerId: record.ownerId,
          kind: 'routine-transition',
          title: `Rutina "${record.name}" en pausa`,
          body: `${reason}. Queda pausada: revísala antes de activarla otra vez.`,
          source: `routine:${rawId}`,
          dedupeKey: `transition:${rawId}:${reason}`,
        })
      }
    }
    return { scanned, paused, kept }
  }

  /**
   * Why one active routine cannot stay active, or null when it can.
   * @param record - the stored routine.
   * @returns the reason, in the owner's words.
   */
  private incompatibilityOf(record: RoutineRecord): string | null {
    for (const step of record.definition.steps) {
      const handler = step.handler
      if (DENIED_HANDLERS.has(handler)) {
        return `el paso ${step.id} usa ${handler}, que escribe y E1 no envía sin aprobación`
      }
      if (!this.handlers.has(handler)) {
        return `el paso ${step.id} usa ${handler}, que esta versión no registra`
      }
    }
    return null
  }

  // ── Review listeners ────────────────────────────────────────────────

  /**
   * Register a listener the engine calls when an execution reaches review
   * (a failed step, a missing handler, or an expired wait), so a deployment can
   * dead-letter it and alert the owner.
   * @param listener - the callback.
   * @returns the disposer removing the listener.
   */
  registerReviewListener(listener: (review: ExecutionReview) => void): () => void {
    this.reviewListeners.add(listener)
    return () => { this.reviewListeners.delete(listener) }
  }

  /** Notify every registered listener; a listener failure never breaks the run. */
  private review(id: FaberLoomExecutionId, record: ExecutionRecord, stepId: string | null, reason: string, attempts: number): void {
    const review: ExecutionReview = {
      executionId: id,
      routineId: record.routineId,
      ownerId: record.ownerId,
      stepId,
      reason,
      attempts,
      at: new Date().toISOString(),
    }
    for (const listener of this.reviewListeners) {
      try {
        listener(review)
      } catch (error) {
        this.ctx.logger.warn(`faberloom: review listener failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  // ── Definitions ─────────────────────────────────────────────────────

  private async storeVersion(id: FaberLoomRoutineId, version: number, definition: RoutineRecord['definition'], at: string): Promise<void> {
    await (await this.versions()).put(`${id}:${String(version)}`, { routineId: id, version, definition, createdAt: at })
  }

  private async versionsOf(id: FaberLoomRoutineId): Promise<number[]> {
    const out: number[] = []
    for (const [, record] of (await this.versions()).entries()) {
      if (record.routineId === id) out.push(record.version)
    }
    out.sort((left, right) => left - right)
    return out
  }

  private async routineView(id: FaberLoomRoutineId, record: RoutineRecord): Promise<FaberLoomRoutine> {
    return {
      id,
      ownerId: record.ownerId,
      name: record.name,
      status: record.status,
      version: record.version,
      definition: record.definition,
      versions: await this.versionsOf(id),
      spaceId: record.spaceId,
      visibility: record.visibility,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    }
  }

  /**
   * Create one routine as version 1 in draft.
   * @param ownerId - the owning identity.
   * @param input - name and definition.
   * @returns the created routine.
   */
  async createRoutine(ownerId: string, input: RoutineInput): Promise<FaberLoomRoutine> {
    const id = brandString<FaberLoomRoutineId>(randomUUID())
    const now = new Date().toISOString()
    const definition = toStoredDefinition(normalizeDefinition(input.definition))
    const record: RoutineRecord = { ownerId, name: input.name, status: 'draft', version: 1, definition, draft: null, spaceId: input.spaceId ?? null, visibility: 'shared', createdAt: now, updatedAt: now }
    await (await this.routines()).put(id, record)
    await this.storeVersion(id, 1, definition, now)
    return this.routineView(id, record)
  }

  /**
   * Set who may see one routine. Only its owner may change it: a `private`
   * routine stops being published to its Space, so no other member, or their
   * agent, reads or edits it even while holding every module permission. The
   * definition version is untouched.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @param visibility - `shared` or `private`.
   * @returns the updated routine.
   * @throws when the routine is absent or owned by another identity.
   */
  async setRoutineVisibility(ownerId: string, id: FaberLoomRoutineId, visibility: RoutineVisibility): Promise<FaberLoomRoutine> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can edit this routine')
    const next: RoutineRecord = { ...record, visibility, updatedAt: new Date().toISOString() }
    await table.update(id, () => next)
    return this.routineView(id, next)
  }

  /**
   * Read one routine.
   * @param id - routine id.
   * @returns the routine.
   */
  async getRoutine(id: FaberLoomRoutineId): Promise<FaberLoomRoutine> {
    const record = (await this.routines()).get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    return this.routineView(id, record)
  }

  /**
   * List one owner's routines, oldest first.
   * @param ownerId - the owning identity.
   * @returns the routines.
   */
  async listRoutines(ownerId: string): Promise<FaberLoomRoutine[]> {
    const out: FaberLoomRoutine[] = []
    for (const [rawId, record] of (await this.routines()).entries()) {
      if (record.ownerId !== ownerId) continue
      out.push(await this.routineView(rawId as FaberLoomRoutineId, record))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Edit a routine. An edit of an active routine is saved as a draft: the
   * running version, its definition, and its run count stay untouched until
   * {@link activateRoutine} promotes the draft. A draft or paused routine takes
   * the edit as its next version immediately. A changed `spaceId` applies at
   * once, because it scopes who sees the routine and changes no definition.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @param input - the new name and definition.
   * @returns the routine, with the edit held as a draft when it is active.
   */
  async updateRoutine(ownerId: string, id: FaberLoomRoutineId, input: RoutineInput): Promise<FaberLoomRoutine> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can edit this routine')
    const now = new Date().toISOString()
    const definition = toStoredDefinition(normalizeDefinition(input.definition))
    const space = input.spaceId === undefined ? {} : { spaceId: input.spaceId }
    if (record.status === 'active') {
      const draft = {
        name: input.name,
        definition,
        baseVersion: record.version,
        hash: definitionHash(definition),
        createdAt: now,
        updatedAt: now,
      }
      const next: RoutineRecord = { ...record, ...space, draft, updatedAt: now }
      await table.update(id, () => next)
      return this.routineView(id, next)
    }
    const version = record.version + 1
    const next: RoutineRecord = {
      ...record, name: input.name, version, definition,
      ...space,
      updatedAt: now,
    }
    await table.update(id, () => next)
    await this.storeVersion(id, version, definition, now)
    return this.routineView(id, next)
  }

  /**
   * Read the draft a routine holds, without touching its running version.
   * @param id - routine id.
   * @returns the draft, or `undefined` when the routine has none.
   */
  async getRoutineDraft(id: FaberLoomRoutineId): Promise<RoutineDraft | undefined> {
    return (await this.routines()).get(id)?.draft ?? undefined
  }

  /**
   * Discard a draft, leaving the active version and its definition untouched.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @returns whether a draft was removed.
   * @throws when the routine is absent or owned by another identity.
   */
  async discardRoutineDraft(ownerId: string, id: FaberLoomRoutineId): Promise<boolean> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can edit this routine')
    if (record.draft === null) return false
    await table.update(id, current => ({ ...current, draft: null, updatedAt: new Date().toISOString() }))
    return true
  }

  /**
   * Remove one routine and the versions stored for it.
   *
   * Executions and the effect ledger are the run's history and stay: only the
   * definition leaves, so a case that already ran keeps its record.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @returns whether a routine was removed.
   */
  async removeRoutine(ownerId: string, id: FaberLoomRoutineId): Promise<boolean> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) return false
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can remove this routine')
    const removed = await table.delete(id)
    const versions = await this.versions()
    for (const [key, version] of versions.entries()) {
      if (version.routineId === id) await versions.delete(key)
    }
    return removed
  }

  /**
   * Decide whether one effectful step may run.
   *
   * Access to a tool never grants the agent permission to act alone: an effect
   * runs only under an active grant for the action the routine declares, scoped
   * to that routine. The guard is hard — without a grant the step fails with
   * `NOT_AUTHORIZED` and the case goes to review — and it runs before each
   * effect, so a revocation stops the next one. The engine declares the access
   * service, so an effect never runs in a composition that mounts no grants.
   * @param ownerId - the owning identity whose grants are consulted.
   * @param definition - the routine version the execution runs.
   * @param stepId - the effectful step.
   * @param routineId - the routine, used as the grant's context.
   * @returns whether the effect may run, and the stable reason.
   */
  private async authorize(
    ownerId: string,
    definition: RoutineDefinition,
    stepId: string,
    routineId: FaberLoomRoutineId,
  ): Promise<{ allowed: boolean; reason: string }> {
    const action = definition.permissions[0] ?? `faberloom.effect.${stepId}`
    const decision = await this.ctx.faberloomAccess.check({ ownerId, action, context: String(routineId) })
    return { allowed: decision.allowed, reason: decision.reason }
  }

  /**
   * Move every execution whose wait passed its deadline to review.
   *
   * A wait that nobody answers is not a success and not a crash: the case needs
   * a person, so the waiting step is marked failed with `WAIT_TIMEOUT` and the
   * execution keeps its history for the panel. The dispatcher calls this on each
   * pass; calling it by hand is safe, because an execution already past its
   * deadline is the only thing it touches.
   * @param now - the instant this pass considers current.
   * @returns the execution ids it moved.
   */
  async expireWaits(now: Date = new Date()): Promise<FaberLoomExecutionId[]> {
    const expired: FaberLoomExecutionId[] = []
    for (const [rawId, record] of (await this.executions()).entries()) {
      if (record.shadow === true) continue
      if (record.status !== 'waiting' || record.deadlineAt === null) continue
      if (Date.parse(record.deadlineAt) > now.getTime()) continue
      const steps = { ...record.steps }
      for (const [stepId, state] of Object.entries(steps)) {
        if (state.status === 'waiting') steps[stepId] = { status: 'failed', result: null, reason: 'WAIT_TIMEOUT', attempts: state.attempts }
      }
      const id = rawId as FaberLoomExecutionId
      const next: ExecutionRecord = {
        ...record,
        steps,
        status: 'needs_review',
        waitingFor: null,
        deadlineAt: null,
        reason: 'WAIT_TIMEOUT',
        updatedAt: now.toISOString(),
      }
      await this.saveExecution(id, next)
      this.review(id, next, null, 'WAIT_TIMEOUT', 0)
      expired.push(id)
    }
    return expired
  }

  /**
   * Move every execution that has been running since before `now - timeoutMs`
   * to review.
   *
   * An execution starts in `running` and leaves that state when a step
   * completes, parks the run on a wait, or fails. A process that dies mid-step
   * leaves the record running with no one left to advance it, so the case never
   * ends and never counts as a failure. This marks the running steps failed with
   * `RUN_TIMEOUT` and moves the execution to review. It touches no handler and no
   * effect adapter: the effect ledger and every external system stay as they
   * were, so no effect is repeated. Calling it twice is safe, because an
   * execution it moved is no longer running.
   * @param timeoutMs - how long a run may stay running; zero or less does nothing.
   * @param now - the instant this pass considers current.
   * @returns the execution ids it moved.
   */
  async expireRuns(timeoutMs: number, now: Date = new Date()): Promise<FaberLoomExecutionId[]> {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) return []
    const staleBefore = now.getTime() - timeoutMs
    const expired: FaberLoomExecutionId[] = []
    for (const [rawId, record] of (await this.executions()).entries()) {
      // A shadow run is an inert observation: it is never moved to review.
      if (record.shadow === true) continue
      if (record.status !== 'running') continue
      const startedAt = Date.parse(record.createdAt)
      // An unreadable instant is not evidence that the run is abandoned.
      if (Number.isNaN(startedAt) || startedAt >= staleBefore) continue
      const steps = { ...record.steps }
      for (const [stepId, state] of Object.entries(steps)) {
        if (state.status === 'running') steps[stepId] = { status: 'failed', result: null, reason: 'RUN_TIMEOUT', attempts: state.attempts }
      }
      const id = rawId as FaberLoomExecutionId
      const next: ExecutionRecord = {
        ...record,
        steps,
        status: 'needs_review',
        waitingFor: null,
        deadlineAt: null,
        reason: 'RUN_TIMEOUT',
        updatedAt: now.toISOString(),
      }
      await this.saveExecution(id, next)
      expired.push(id)
    }
    return expired
  }

  /**
   * Read one stored routine version.
   * @param id - routine id.
   * @param version - version number.
   * @returns the definition.
   */
  async getRoutineVersion(id: FaberLoomRoutineId, version: number): Promise<RoutineDefinition> {
    const record = (await this.versions()).get(`${id}:${String(version)}`)
    if (record === undefined) throw new Error(`faberloom: routine ${id} version ${String(version)} not found`)
    return record.definition
  }

  /**
   * Count executions that started with a given routine version. Shadow runs are
   * observations of a version, not work done by it, so they never count.
   * @param id - routine id.
   * @param version - routine version.
   * @returns the execution count.
   */
  async countExecutionsAtVersion(id: FaberLoomRoutineId, version: number): Promise<number> {
    let count = 0
    for (const [, record] of (await this.executions()).entries()) {
      if (record.shadow === true) continue
      if (record.routineId === id && record.routineVersion === version) count += 1
    }
    return count
  }

  /**
   * Simulate the draft definition against each case without running a handler,
   * writing an execution or effect, or calling an effect adapter. Each case
   * reports what the draft would do and the latest real execution at the
   * active version it compares against.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @param cases - inputs and events to simulate.
   * @returns the tested draft's hash and one result per case.
   * @throws when the routine has no draft (`NO_ROUTINE_DRAFT`).
   */
  async testRoutineDraft(ownerId: string, id: FaberLoomRoutineId, cases: readonly RoutineDraftCase[]): Promise<RoutineDraftTestReport> {
    const record = (await this.routines()).get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can test this routine')
    const draft = record.draft
    if (draft === null) throw new Error('faberloom: NO_ROUTINE_DRAFT')
    const executions = await this.executions()
    const results: RoutineDraftCaseResult[] = []
    for (const testCase of cases) {
      results.push({
        proposed: this.simulateDefinition(draft.definition, testCase.event),
        actual: this.comparableExecution(id, record, executions, testCase.event),
      })
    }
    return { routineId: id, hash: draft.hash, cases: results }
  }

  /**
   * Describe the steps a draft would reach for one case. No handler runs, so a
   * gate outcome is unknown: an effectful step is reported as `wouldEffect`,
   * and the run parks where the case carries no matching event.
   * @param definition - the draft definition.
   * @param event - the case's event, when it has one.
   * @returns the proposed run.
   */
  private simulateDefinition(definition: RoutineDefinition, event: IngestEvent | undefined): RoutineDraftRun {
    const steps: RoutineDraftStepResult[] = []
    let waiting = false
    for (const step of orderSteps(definition.steps)) {
      if (waiting) {
        steps.push({ stepId: step.id, status: 'pending', wouldEffect: step.effect })
        continue
      }
      if (step.waitFor !== null && (event === undefined || !eventMatches(step.waitFor, event))) {
        waiting = true
        steps.push({ stepId: step.id, status: 'waiting', wouldEffect: step.effect })
        continue
      }
      steps.push({ stepId: step.id, status: 'simulated', wouldEffect: step.effect })
    }
    return { status: waiting ? 'waiting' : 'simulated', steps }
  }

  /**
   * The latest real execution of the active version that a case compares
   * against: shadow runs never qualify, and a case with an event only matches a
   * run that received that event.
   * @param id - routine id.
   * @param record - the routine whose active version is compared.
   * @param executions - the execution table.
   * @param event - the case's event, when it has one.
   * @returns the comparable execution, or `null`.
   */
  private comparableExecution(
    id: FaberLoomRoutineId,
    record: RoutineRecord,
    executions: KvTable<string, ExecutionRecord>,
    event: IngestEvent | undefined,
  ): Execution | null {
    let found: { readonly id: FaberLoomExecutionId; readonly record: ExecutionRecord } | undefined
    for (const [rawId, execution] of executions.entries()) {
      if (execution.routineId !== id || execution.routineVersion !== record.version) continue
      if (execution.shadow === true) continue
      if (event !== undefined && !execution.events.some(entry => entry.key === event.key)) continue
      if (found === undefined || execution.createdAt > found.record.createdAt) {
        found = { id: rawId as FaberLoomExecutionId, record: execution }
      }
    }
    return found === undefined ? null : toExecution(found.id, found.record)
  }

  /**
   * Validate and activate a routine. A draft becomes the next version and the
   * running definition, its run count starts at zero, and the grants scoped to
   * the routine are revoked so no effect keeps the previous version's
   * authorization; without a draft the current definition is activated.
   * Missing handlers, missing dependencies, or cycles refuse activation with
   * the exact problems.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @returns the activated routine.
   */
  async activateRoutine(ownerId: string, id: FaberLoomRoutineId): Promise<FaberLoomRoutine> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can activate this routine')
    const draft = record.draft
    const definition = draft === null ? record.definition : draft.definition
    const problems = validateDefinition(definition, new Set(this.handlers.keys()))
    if (problems.length > 0) throw new Error(`faberloom: routine cannot activate — ${problems.join(', ')}`)
    const now = new Date().toISOString()
    const next: RoutineRecord = draft === null
      ? { ...record, status: 'active', updatedAt: now }
      : {
        ...record,
        name: draft.name,
        status: 'active',
        version: record.version + 1,
        definition: draft.definition,
        draft: null,
        updatedAt: now,
      }
    if (draft !== null) {
      // A candidate version never inherits the previous version's autonomy:
      // each effect of the new definition is authorized again from scratch.
      for (const grant of await this.ctx.faberloomAccess.listGrants(ownerId, { activeOnly: true })) {
        if (grant.context === String(id)) await this.ctx.faberloomAccess.revokeGrant(ownerId, grant.id)
      }
      await this.storeVersion(id, next.version, next.definition, now)
    }
    await table.update(id, () => next)
    return this.routineView(id, next)
  }

  /**
   * Pause a routine; running executions keep going.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @returns the paused routine.
   */
  async pauseRoutine(ownerId: string, id: FaberLoomRoutineId): Promise<FaberLoomRoutine> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can pause this routine')
    const next: RoutineRecord = { ...record, status: 'paused', updatedAt: new Date().toISOString() }
    await table.update(id, () => next)
    return this.routineView(id, next)
  }

  /**
   * Resume a paused routine. Reactivation is a gated act: the caller presents
   * the version it saw, the cause, the correction, and the owner's exact
   * identity. Executions parked between steps continue; executions waiting on
   * their own event keep that wait and resume through {@link tick}.
   * @param ownerId - the acting identity.
   * @param id - routine id.
   * @param request - version, cause, correction, and exact authority.
   * @returns the resumed routine.
   */
  async resumeRoutine(ownerId: string, id: FaberLoomRoutineId, request: ResumeRoutineRequest): Promise<FaberLoomRoutine> {
    const table = await this.routines()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: routine ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can resume this routine')
    if (record.status !== 'paused') throw new Error('faberloom: routine is not paused')
    if (request.authority !== ownerId) throw new Error('faberloom: RESUME_AUTHORITY_MISMATCH')
    if (request.version !== record.version) throw new Error('faberloom: RESUME_VERSION_MISMATCH')
    if (request.cause.trim().length === 0) throw new Error('faberloom: RESUME_CAUSE_REQUIRED')
    if (request.correction.trim().length === 0) throw new Error('faberloom: RESUME_CORRECTION_REQUIRED')
    const next: RoutineRecord = { ...record, status: 'active', updatedAt: new Date().toISOString() }
    await table.update(id, () => next)
    const definition = await this.getRoutineVersion(id, record.version)
    for (const [rawId, execution] of (await this.executions()).entries()) {
      if (execution.routineId !== id || execution.status !== 'waiting' || execution.waitingFor !== null) continue
      if (execution.reason !== 'PAUSED') continue
      const executionId = rawId as FaberLoomExecutionId
      await this.saveExecution(executionId, { ...execution, status: 'running', reason: null, updatedAt: new Date().toISOString() })
      await this.runSteps(executionId, definition, undefined, undefined)
    }
    return this.routineView(id, next)
  }

  // ── Execution ───────────────────────────────────────────────────────

  private async saveExecution(id: FaberLoomExecutionId, record: ExecutionRecord): Promise<void> {
    await (await this.executions()).put(id, record)
  }

  /**
   * Start one execution, deduping by idempotency key: a repeated key appends the
   * new channel's evidence to the same case instead of starting another.
   *
   * A shadow start is an observation of the active version: it writes its own
   * execution, never consumes the idempotency key, simulates every effectful
   * step, and leaves the version's run count untouched.
   * @param request - routine, idempotency key, channel, input, event, and shadow flag.
   * @returns the execution and whether it was deduped.
   */
  async startExecution(request: StartExecutionRequest): Promise<StartExecutionResult> {
    const routine = (await this.routines()).get(request.routineId)
    if (routine === undefined) throw new Error(`faberloom: routine ${request.routineId} not found`)
    if (routine.status !== 'active') throw new Error('faberloom: routine is not active')
    // The VPS cannot reach the owner's files. Refuse a local routine there,
    // even a manual start, instead of running half of it and failing at the
    // first file step. The desktop process has platform `desktop`, so the same
    // routine keeps running where the files live.
    if (process.env['FABERLOOM_MIRROR_PLATFORM'] === 'web') {
      const cloud = classifyRoutine(routine.definition)
      if (cloud.requiresPc) {
        throw new Error(`faberloom: la rutina "${routine.name}" necesita la PC encendida (${cloud.localSteps.join(', ')}); el VPS no tiene acceso a esos archivos`)
      }
    }

    const shadow = request.shadow === true
    const dedupeKey = `${routine.ownerId}:${request.idempotencyKey}`
    const keys = await this.eventKeys()
    if (!shadow && keys.get(dedupeKey) !== undefined) {
      const executions = await this.executions()
      for (const [rawId, record] of executions.entries()) {
        if (record.ownerId !== routine.ownerId || record.idempotencyKey !== request.idempotencyKey) continue
        const id = rawId as FaberLoomExecutionId
        const next: ExecutionRecord = {
          ...record,
          evidence: [...record.evidence, { channel: request.channel, eventKey: request.event?.key ?? null, at: new Date().toISOString() }],
          updatedAt: new Date().toISOString(),
        }
        await this.saveExecution(id, next)
        return { execution: toExecution(id, next), deduped: true }
      }
    }

    const id = brandString<FaberLoomExecutionId>(randomUUID())
    const now = new Date().toISOString()
    const record: ExecutionRecord = {
      routineId: request.routineId,
      routineVersion: routine.version,
      ownerId: routine.ownerId,
      status: 'running',
      idempotencyKey: request.idempotencyKey,
      steps: initialState(routine.definition),
      evidence: [{ channel: request.channel, eventKey: request.event?.key ?? null, at: now }],
      events: request.event === undefined ? [] : [toEventRecord(request.event)],
      event: request.event === undefined
        ? null
        : { key: request.event.key, type: request.event.type, subject: request.event.subject ?? null, data: request.event.data ?? null },
      waitingFor: null,
      deadlineAt: null,
      reason: null,
      shadow,
      createdAt: now,
      updatedAt: now,
    }
    await this.saveExecution(id, record)
    if (!shadow) await keys.put(dedupeKey, { ownerId: routine.ownerId, eventKey: request.idempotencyKey })
    const run = await this.runSteps(id, routine.definition, request.input, request.event)
    return { execution: toExecution(id, run), deduped: false }
  }

  private async runSteps(
    id: FaberLoomExecutionId,
    definition: RoutineDefinition,
    input: unknown,
    event: IngestEvent | undefined,
  ): Promise<ExecutionRecord> {
    const executions = await this.executions()
    let record = executions.get(id)
    if (record === undefined) throw new Error(`faberloom: execution ${id} not found`)
    // A shadow run is an observation: effectful steps are simulated and a
    // failure never reaches the review listeners.
    const shadow = record.shadow === true
    const steps = { ...record.steps }

    for (const step of orderSteps(definition.steps)) {
      const state = steps[step.id]
      if (state !== undefined && state.status === 'completed') continue
      // Pause is a barrier, not a label: re-read the routine before admitting
      // each step so a pause issued during the previous step stops the next.
      const current = (await this.routines()).get(record.routineId)
      if (current === undefined || current.status !== 'active') {
        record = {
          ...record,
          status: 'waiting',
          waitingFor: null,
          deadlineAt: null,
          reason: 'PAUSED',
          updatedAt: new Date().toISOString(),
        }
        await this.saveExecution(id, record)
        return record
      }
      if (step.gateStepId !== null) {
        const gate = steps[step.gateStepId]
        if (gate !== undefined && gate.status === 'completed' && gatePassed(gate.result) !== (step.gateExpect === true)) {
          steps[step.id] = { status: 'skipped', result: null, reason: 'GATED', attempts: 0 }
          record = { ...record, steps, updatedAt: new Date().toISOString() }
          await this.saveExecution(id, record)
          continue
        }
      }
      if (step.waitFor !== null && (event === undefined || !eventMatches(step.waitFor, event))) {
        steps[step.id] = { status: 'waiting', result: null, reason: null, attempts: state?.attempts ?? 0 }
        const at = new Date().toISOString()
        record = {
          ...record,
          steps,
          status: 'waiting',
          waitingFor: step.waitFor,
          deadlineAt: new Date(Date.parse(at) + (delayMsOf(step.waitFor) ?? this.waitTimeoutMs())).toISOString(),
          updatedAt: at,
        }
        await this.saveExecution(id, record)
        return record
      }
      if (step.revalidateKey !== null && event !== undefined) {
        const actual = event.data === undefined ? '' : (event.data[step.revalidateKey] ?? '') as string
        if (actual !== (step.revalidateExpect ?? '')) {
          steps[step.id] = { status: 'failed', result: null, reason: 'REVALIDATION_CHANGED', attempts: state?.attempts ?? 0 }
          record = { ...record, steps, status: 'needs_review', deadlineAt: null, reason: 'REVALIDATION_CHANGED', updatedAt: new Date().toISOString() }
          await this.saveExecution(id, record)
          return record
        }
      }
      if (shadow) {
        // A shadow run observes every step: it records what would run, calls no
        // handler, and writes no effect row. Skipping only the declared effects
        // would trust the declaration; a misdeclared MCP or notify step could
        // still write, so the whole run stays inert (A29).
        steps[step.id] = { status: 'simulated', result: null, reason: 'SHADOW', attempts: 0 }
        record = { ...record, steps, updatedAt: new Date().toISOString() }
        await this.saveExecution(id, record)
        continue
      }
      if (step.effect) {
        const decision = await this.authorize(record.ownerId, definition, step.id, record.routineId)
        if (!decision.allowed) {
          const reason = `NOT_AUTHORIZED:${decision.reason}`
          steps[step.id] = { status: 'failed', result: null, reason, attempts: state?.attempts ?? 0 }
          record = { ...record, steps, status: 'needs_review', deadlineAt: null, reason, updatedAt: new Date().toISOString() }
          await this.saveExecution(id, record)
          return record
        }
      }
      steps[step.id] = { status: 'running', result: null, reason: null, attempts: state?.attempts ?? 0 }
      record = { ...record, steps, updatedAt: new Date().toISOString() }
      await this.saveExecution(id, record)

      if (step.effect) {
        await (await this.effects()).put(`${id}:${step.id}`, { state: 'pending', result: null, at: new Date().toISOString() })
      }
      const handler = this.handlers.get(step.handler)
      if (handler === undefined) {
        steps[step.id] = { status: 'failed', result: null, reason: 'MISSING_HANDLER', attempts: 0 }
        record = { ...record, steps, status: 'needs_review', reason: 'MISSING_HANDLER', updatedAt: new Date().toISOString() }
        await this.saveExecution(id, record)
        if (!shadow) this.review(id, record, step.id, 'MISSING_HANDLER', 0)
        return record
      }
      if (event !== undefined && !record.events.some(entry => entry.key === event.key)) {
        record = { ...record, events: [...record.events, toEventRecord(event)], updatedAt: new Date().toISOString() }
      }
      const results: Record<string, unknown> = {}
      for (const [stepId, state] of Object.entries(steps)) {
        if (state.status === 'completed') results[stepId] = state.result
      }
      const context: StepContext = {
        executionId: id,
        routineId: record.routineId,
        stepId: step.id,
        input,
        event,
        config: step.config,
        results,
        events: record.events.map(toEvent),
      }
      const maxAttempts = Math.max(1, step.maxAttempts)
      let attempts = state?.attempts ?? 0
      for (;;) {
        attempts += 1
        try {
          const result = await handler(context)
          if (step.effect) {
            await (await this.effects()).put(`${id}:${step.id}`, { state: 'applied', result: result ?? null, at: new Date().toISOString() })
          }
          steps[step.id] = { status: 'completed', result: result ?? null, reason: null, attempts }
          break
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          if (attempts < maxAttempts) {
            steps[step.id] = { status: 'running', result: null, reason: message, attempts }
            record = { ...record, steps, updatedAt: new Date().toISOString() }
            await this.saveExecution(id, record)
            continue
          }
          steps[step.id] = { status: 'failed', result: null, reason: message, attempts }
          const reason = step.effect ? 'EFFECT_UNCERTAIN' : message
          const status: ExecutionStatus = step.effect ? 'needs_review' : definition.failurePolicy === 'stop' ? 'failed' : 'needs_review'
          record = { ...record, steps, status, deadlineAt: null, reason, updatedAt: new Date().toISOString() }
          await this.saveExecution(id, record)
          if (!shadow) this.review(id, record, step.id, reason, attempts)
          return record
        }
      }
      record = { ...record, steps, updatedAt: new Date().toISOString() }
      await this.saveExecution(id, record)
    }
    record = { ...record, status: 'completed', waitingFor: null, deadlineAt: null, updatedAt: new Date().toISOString() }
    await this.saveExecution(id, record)
    return record
  }

  /**
   * Deliver events to waiting executions.
   * @param request - events and the current instant.
   * @returns the resumed execution ids.
   */
  async tick(request: TickRequest): Promise<TickResult> {
    const resumed: FaberLoomExecutionId[] = []
    const events = [...request.events]
    if (request.now !== undefined) {
      const now = Date.parse(request.now)
      for (const [, record] of (await this.executions()).entries()) {
        if (record.status !== 'waiting' || record.waitingFor === null) continue
        if (delayMsOf(record.waitingFor) === null) continue
        if (Date.parse(record.deadlineAt as string) > now) continue
        events.push({ key: record.waitingFor, type: 'date' })
      }
    }
    for (const [rawId, record] of (await this.executions()).entries()) {
      if (record.status !== 'waiting' || record.waitingFor === null) continue
      const waitingFor = record.waitingFor
      const match = events.find(candidate => eventMatches(waitingFor, candidate))
      if (match === undefined) continue
      const routine = (await this.routines()).get(record.routineId)
      if (routine === undefined || routine.status !== 'active') continue
      const definition = await this.getRoutineVersion(record.routineId, record.routineVersion)
      const id = rawId as FaberLoomExecutionId
      await this.saveExecution(id, {
        ...record,
        status: 'running',
        waitingFor: null,
        deadlineAt: null,
        event: { key: match.key, type: match.type, subject: match.subject ?? null, data: match.data ?? null },
        evidence: [...record.evidence, { channel: 'tick', eventKey: match.key, at: new Date().toISOString() }],
      })
      await this.runSteps(id, definition, undefined, match)
      resumed.push(id)
    }
    return { resumed }
  }

  /**
   * Read one execution.
   * @param id - execution id.
   * @returns the execution.
   */
  async getExecution(id: FaberLoomExecutionId): Promise<Execution> {
    const record = (await this.executions()).get(id)
    if (record === undefined) throw new Error(`faberloom: execution ${id} not found`)
    return toExecution(id, record)
  }

  /**
   * List executions, optionally filtered by routine and status.
   * @param filter - optional routine and status filters.
   * @returns executions oldest first.
   */
  async listExecutions(filter: { routineId?: FaberLoomRoutineId; status?: ExecutionStatus } = {}): Promise<Execution[]> {
    const out: Execution[] = []
    for (const [rawId, record] of (await this.executions()).entries()) {
      if (filter.routineId !== undefined && record.routineId !== filter.routineId) continue
      if (filter.status !== undefined && record.status !== filter.status) continue
      out.push(toExecution(rawId as FaberLoomExecutionId, record))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Reconcile an execution whose effect stayed pending after a write.
   * @param id - execution id.
   * @returns the reconciled execution.
   */
  async reconcile(id: FaberLoomExecutionId): Promise<Execution> {
    const record = (await this.executions()).get(id)
    if (record === undefined) throw new Error(`faberloom: execution ${id} not found`)
    const pending = [...(await this.effects()).entries()].some(([ref, effect]) => ref.startsWith(`${id}:`) && effect.state === 'pending')
    if (!pending) return toExecution(id, record)
    const next: ExecutionRecord = { ...record, status: 'needs_review', reason: 'RECONCILE_REQUIRED', updatedAt: new Date().toISOString() }
    await this.saveExecution(id, next)
    return toExecution(id, next)
  }

  /**
   * Mark one pending effect as cancelled, so an obsolete draft is not applied.
   * @param id - execution id.
   * @param stepId - the step owning the effect.
   * @returns true when the effect existed and was pending.
   */
  async cancelEffect(id: FaberLoomExecutionId, stepId: string): Promise<boolean> {
    const effects = await this.effects()
    const ref = `${id}:${stepId}`
    const record = effects.get(ref)
    if (record === undefined || record.state !== 'pending') return false
    await effects.update(ref, () => ({ state: 'cancelled', result: record.result, at: new Date().toISOString() }))
    return true
  }

  /**
   * Plan a migration from the execution's version to a target version.
   * @param id - execution id.
   * @param toVersion - target routine version.
   * @returns the preserved and added steps.
   */
  async previewMigration(id: FaberLoomExecutionId, toVersion: number): Promise<MigrationPlan> {
    const execution = await this.getExecution(id)
    const fromDefinition = await this.getRoutineVersion(execution.routineId, execution.routineVersion)
    const target = await this.getRoutineVersion(execution.routineId, toVersion)
    const currentIds = new Set(fromDefinition.steps.map(step => step.id))
    const preserved = Object.entries(execution.steps).filter(([, state]) => state.status === 'completed').map(([stepId]) => stepId)
    const added = target.steps.map(step => step.id).filter(stepId => !currentIds.has(stepId))
    return { executionId: id, fromVersion: execution.routineVersion, toVersion, preserved, added }
  }

  /**
   * Migrate one execution to a target version, preserving completed steps and
   * running the added ones.
   * @param id - execution id.
   * @param toVersion - target routine version.
   * @returns the migrated execution.
   */
  async migrate(id: FaberLoomExecutionId, toVersion: number): Promise<Execution> {
    const record = (await this.executions()).get(id)
    if (record === undefined) throw new Error(`faberloom: execution ${id} not found`)
    const target = await this.getRoutineVersion(record.routineId, toVersion)
    const steps = { ...record.steps }
    for (const step of target.steps) {
      if (steps[step.id] === undefined) steps[step.id] = { status: 'pending', result: null, reason: null, attempts: 0 }
    }
    await this.saveExecution(id, { ...record, routineVersion: toVersion, steps, updatedAt: new Date().toISOString() })
    const run = await this.runSteps(id, target, undefined, undefined)
    return toExecution(id, run)
  }

  // ── Sources and triggers ────────────────────────────────────────────

  /**
   * Register one per-user event source.
   * @param ownerId - the owning identity.
   * @param kind - source kind.
   * @param label - display label.
   * @returns the source with its token.
   */
  async registerSource(ownerId: string, kind: 'email' | 'webhook', label: string): Promise<EventSource> {
    const id = randomUUID()
    const token = randomBytes(24).toString('base64url')
    const record = { ownerId, kind, label, token, createdAt: new Date().toISOString() }
    await (await this.sources()).put(id, record)
    return { id, ...record }
  }

  /**
   * List one owner's event sources.
   * @param ownerId - the owning identity.
   * @returns the sources.
   */
  async listSources(ownerId: string): Promise<EventSource[]> {
    const out: EventSource[] = []
    for (const [id, record] of (await this.sources()).entries()) {
      if (record.ownerId === ownerId) out.push({ id, ...record })
    }
    return out
  }

  /**
   * Remove one event source.
   * @param ownerId - the acting identity.
   * @param id - source id.
   * @returns true when it existed.
   */
  async removeSource(ownerId: string, id: string): Promise<boolean> {
    const table = await this.sources()
    const record = table.get(id)
    if (record === undefined || record.ownerId !== ownerId) return false
    return table.delete(id)
  }

  /**
   * Ingest one event for its owner: every matching active routine starts or
   * dedupes to its case.
   * @param ownerId - the owning identity the event belongs to.
   * @param event - the event.
   * @param options - `skipCloudReady` leaves the routines that can run on the VPS
   *   to the VPS, for a desktop that mirrors to one and reads the same mailbox.
   * @returns the executions started or deduped.
   */
  async ingest(
    ownerId: string,
    event: IngestEvent,
    options: { readonly skipCloudReady?: boolean } = {},
  ): Promise<StartExecutionResult[]> {
    const results: StartExecutionResult[] = []
    for (const [rawId, record] of (await this.routines()).entries()) {
      if (record.ownerId !== ownerId || record.status !== 'active') continue
      if (options.skipCloudReady === true && classifyRoutine(record.definition).cloudReady) continue
      const matches = record.definition.triggers.some(trigger =>
        (trigger.kind === 'event' || trigger.kind === 'email')
        && (trigger.match === null || eventMatches(trigger.match, event)))
      if (!matches) continue
      results.push(await this.startExecution({
        routineId: rawId as FaberLoomRoutineId,
        idempotencyKey: `event:${event.key}`,
        channel: 'ingest',
        event,
      }))
    }
    return results
  }

  /**
   * Whether one event key was already ingested for its owner: the durable
   * dedupe row `ingest` writes, read without side effects.
   *
   * A mailbox sweep asks this before re-ingesting a message it already
   * delivered, so recovering what the poller skipped never appends evidence to
   * a case that already holds it.
   * @param ownerId - the owning identity the event belongs to.
   * @param eventKey - the event key `IngestEvent.key` carries.
   * @returns true when an execution already holds that event.
   */
  async hasEvent(ownerId: string, eventKey: string): Promise<boolean> {
    return (await this.eventKeys()).get(`${ownerId}:event:${eventKey}`) !== undefined
  }

  /**
   * Ingest one event through a source token.
   * @param token - the source token.
   * @param event - the event.
   * @returns the executions started or deduped.
   * @throws when the token matches no source.
   */
  async ingestForToken(token: string, event: IngestEvent): Promise<StartExecutionResult[]> {
    for (const [, record] of (await this.sources()).entries()) {
      if (record.token === token) return this.ingest(record.ownerId, event)
    }
    throw new Error('faberloom: unknown source token')
  }

  // ── Dispatcher lock (in-process) ────────────────────────────────────

  /**
   * Acquire the dispatcher lock for this process.
   * @returns true when the caller now holds it.
   */
  acquireLock(): boolean {
    if (this.locked) return false
    this.locked = true
    return true
  }

  /** Release the dispatcher lock. */
  releaseLock(): void { this.locked = false }
}

export default FaberLoomRoutines
