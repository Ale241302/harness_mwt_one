/**
 * The per-operation contract of ANATOMIA Â§9.3: identity by stage, version, and
 * piece; an attempt row written before the effect; a result row with status,
 * time, and proof; seven states per recipient; a persisted stage aggregate; and
 * cancel that only stops what has not run. A confirmed result is never resent.
 * @module @deepseek-ai/dsh-faberloom-board/operations
 */

import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { defineDomain, domainTable, type KvTable } from '@deepseek-ai/dsh-storage-domain'

/** The seven states of one operation. */
export type OperationStatus =
  | 'POR_EJECUTAR' | 'EN_CURSO' | 'CONFIRMADA' | 'FALLIDA'
  | 'POR_VERIFICAR' | 'PENDIENTE_DE_RECONCILIAR' | 'CANCELADA'

/** The result a provider can report. */
export type OperationResultStatus = 'CONFIRMADA' | 'FALLIDA' | 'POR_VERIFICAR'

/** Who started the operation and when. */
export interface OperationAttempt {
  /** ISO-8601 instant. */
  readonly at: string
  /** Acting identity. */
  readonly by: string
  /** What was attempted, in one line. */
  readonly detail: string
}

/** The result of one operation. */
export interface OperationResult {
  /** ISO-8601 instant. */
  readonly at: string
  /** Reported status. */
  readonly status: OperationResultStatus
  /** Provider reference or system reading, when known. */
  readonly proof: string | null
  /** Detail for the result. */
  readonly detail: string | null
  /** System that answered. */
  readonly system: string | null
}

/** One durable operation row. */
export interface OperationRecord {
  /** Stable key: item, stage, version, piece, recipient. */
  readonly id: string
  /** Owning identity. */
  readonly ownerId: string
  /** Board item the operation belongs to. */
  readonly itemId: string
  /** Stage the piece belongs to. */
  readonly stage: string
  /** Approved item version. */
  readonly itemVersion: number
  /** Piece that acts. */
  readonly pieceId: string
  /** One recipient of the piece. */
  readonly recipient: string
  /** Action type, such as `mail.send`. */
  readonly actionType: string
  /** Destination idempotency key, when the provider accepts one. */
  readonly idempotencyKey: string
  /** Current state. */
  readonly status: OperationStatus
  /** Attempt row, present from `EN_CURSO` on. */
  readonly attempt: OperationAttempt | null
  /** Result row, present from a recorded result on. */
  readonly result: OperationResult | null
  /** Why the operation was cancelled, when it was. */
  readonly reason: string | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 instant of the last mutation. */
  readonly updatedAt: string
}

/** The persisted aggregate of one stage and version. */
export interface OperationAggregate {
  /** Board item id. */
  readonly itemId: string
  /** Stage. */
  readonly stage: string
  /** Approved version. */
  readonly itemVersion: number
  /** Operations in the group. */
  readonly total: number
  /** Operations approved and not started. */
  readonly toRun: number
  /** Confirmed operations. */
  readonly confirmed: number
  /** Failed operations. */
  readonly failed: number
  /** Operations waiting for verification. */
  readonly toVerify: number
  /** Operations with a written attempt and no result yet. */
  readonly inProgress: number
  /** Confirmed effects whose result row could not be persisted. */
  readonly toReconcile: number
  /** Cancelled operations. */
  readonly cancelled: number
  /** ISO-8601 instant of the last change. */
  readonly updatedAt: string
}

/** The store the ledger writes through; a write failure is observable. */
export interface OperationStore {
  /** Read one operation. */
  get(key: string): Promise<OperationRecord | undefined>
  /** Create one operation if absent; return the existing row when present. */
  create(key: string, record: OperationRecord): Promise<OperationRecord>
  /** Atomically replace one operation from its current row. */
  update(key: string, mutate: (current: OperationRecord) => OperationRecord): Promise<OperationRecord>
  /** Read every operation. */
  entries(): Promise<readonly (readonly [string, OperationRecord])[]>
  /** Write one aggregate. */
  putAggregate(key: string, record: OperationAggregate): Promise<void>
  /** Read every aggregate. */
  aggregateEntries(): Promise<readonly (readonly [string, OperationAggregate])[]>
}

/** A typed refusal from the operation contract. */
export class OperationError extends Error {
  /**
   * @param code - stable code.
   * @param message - human-readable detail.
   */
  constructor(readonly code: string, message: string) {
    super(`faberloom: ${code} â€” ${message}`)
    this.name = 'OperationError'
  }
}

/** The operation input before the attempt row. */
export interface PlanOperationInput {
  /** Board item id. */
  readonly itemId: string
  /** Stage. */
  readonly stage: string
  /** Approved item version. */
  readonly itemVersion: number
  /** Piece that acts. */
  readonly pieceId: string
  /** One recipient. */
  readonly recipient: string
  /** Action type. */
  readonly actionType: string
  /** Destination idempotency key. */
  readonly idempotencyKey?: string
}

/** The result the sender reports. */
export interface RecordOperationResult {
  /** Reported status. */
  readonly status: OperationResultStatus
  /** Provider reference or system reading. */
  readonly proof?: string
  /** Detail. */
  readonly detail?: string
  /** System that answered. */
  readonly system?: string
}

/** The outcome a caller sees after one send. */
export interface OperationOutcome {
  /** Operation id. */
  readonly operationId: string
  /** State the caller must show. */
  readonly status: 'BLOQUEADA' | 'CONFIRMADA' | 'FALLIDA' | 'POR_VERIFICAR' | 'PENDIENTE_DE_RECONCILIAR'
  /** Why it is blocked or uncertain, when any. */
  readonly reason?: string
  /** Provider reference when the result is confirmed. */
  readonly proof?: string
}

/** The key of one operation. */
export function operationKey(input: PlanOperationInput): string {
  return `${input.itemId}:${input.stage}:${input.itemVersion}:${input.pieceId}:${input.recipient}`
}

/** The key of one stage aggregate. */
export function aggregateKey(itemId: string, stage: string, itemVersion: number): string {
  return `${itemId}:${stage}:${itemVersion}`
}

/** The operation ledger: attempt before effect, result after, never resend a confirmation. */
export class OperationLedger {
  private readonly pending = new Map<string, OperationRecord>()
  private aggregateChain: Promise<void> = Promise.resolve()

  /**
   * @param store - durable storage port.
   * @param now - clock, for tests.
   * @param id - id factory, for tests.
   */
  constructor(
    private readonly store: OperationStore,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly id: () => string = randomUUID,
    private readonly onError?: (message: string) => void,
  ) {}

  /** Report a derived aggregate that could not be written, without failing the operation. */
  private readonly reportAggregateError = (error: unknown): void => {
    this.onError?.(`faberloom: operation aggregate not persisted: ${error instanceof Error ? error.message : String(error)}`)
  }

  /**
   * Plan one operation per recipient. A repeated key returns the existing row,
   * so a retry does not create a second identity.
   * @param ownerId - owning identity.
   * @param input - stage, version, piece, recipient, and action.
   * @returns the planned operation.
   */
  async plan(ownerId: string, input: PlanOperationInput): Promise<OperationRecord> {
    const key = operationKey(input)
    const existing = await this.store.get(key)
    if (existing !== undefined) {
      if (existing.ownerId !== ownerId) {
        throw new OperationError('OPERATION_NOT_OWNER', 'only the owner can plan this operation')
      }
      // A deterministic failure may be retried by the board's explicit retry.
      // The confirmed state is never reopened; only FALLIDA is.
      if (existing.status !== 'FALLIDA') return existing
      const reopened = await this.store.update(key, (current) => {
        if (current.status !== 'FALLIDA') return current
        return { ...current, status: 'POR_EJECUTAR', reason: null, attempt: null, result: null, updatedAt: this.now() }
      })
      await this.writeAggregate(reopened).catch(this.reportAggregateError)
      return reopened
    }
    const at = this.now()
    const record: OperationRecord = {
      id: key,
      ownerId,
      itemId: input.itemId,
      stage: input.stage,
      itemVersion: input.itemVersion,
      pieceId: input.pieceId,
      recipient: input.recipient,
      actionType: input.actionType,
      idempotencyKey: input.idempotencyKey ?? `${key}:${this.id()}`,
      status: 'POR_EJECUTAR',
      attempt: null,
      result: null,
      reason: null,
      createdAt: at,
      updatedAt: at,
    }
    let created: OperationRecord
    try {
      created = await this.store.create(key, record)
    } catch (error: unknown) {
      throw new OperationError('OPERATION_ATTEMPT_NOT_WRITTEN', error instanceof Error ? error.message : String(error))
    }
    await this.writeAggregate(created).catch(this.reportAggregateError)
    return created
  }

  /**
   * Write the attempt row before the effect. If the write fails, the caller
   * must not execute: the operation stays blocked with the reason.
   * @param ownerId - acting identity.
   * @param key - operation key.
   * @param detail - what is about to happen.
   * @returns the operation in `EN_CURSO`.
   */
  async begin(ownerId: string, key: string, detail: string): Promise<OperationRecord> {
    let next: OperationRecord
    try {
      next = await this.store.update(key, (current) => {
        if (current.ownerId !== ownerId) throw new OperationError('OPERATION_NOT_OWNER', 'only the owner can run this operation')
        if (current.status !== 'POR_EJECUTAR') {
          throw new OperationError('OPERATION_ALREADY_STARTED', `${key} is ${current.status}`)
        }
        return {
          ...current,
          status: 'EN_CURSO',
          attempt: { at: this.now(), by: ownerId, detail },
          updatedAt: this.now(),
        }
      })
    } catch (error: unknown) {
      if (error instanceof OperationError) throw error
      if (await this.store.get(key) === undefined) throw new OperationError('OPERATION_NOT_FOUND', `${key} is not planned`)
      throw new OperationError('OPERATION_ATTEMPT_NOT_WRITTEN', error instanceof Error ? error.message : String(error))
    }
    await this.writeAggregate(next).catch(this.reportAggregateError)
    return next
  }

  /**
   * Write the result row. A confirmed effect whose result cannot be persisted
   * stays pending reconciliation; the ledger keeps the result in memory and
   * `reconcile` retries the write without resending.
   * @param ownerId - acting identity.
   * @param key - operation key.
   * @param result - status, proof, and detail.
   * @returns the recorded operation.
   */
  async record(ownerId: string, key: string, result: RecordOperationResult): Promise<OperationRecord> {
    const record = await this.require(key)
    if (record.ownerId !== ownerId) throw new OperationError('OPERATION_NOT_OWNER', 'only the owner can record this operation')
    if (record.status !== 'EN_CURSO') {
      throw new OperationError('OPERATION_NOT_RUNNING', `${key} is ${record.status}`)
    }
    const next: OperationRecord = {
      ...record,
      status: result.status,
      result: {
        at: this.now(),
        status: result.status,
        proof: result.proof ?? null,
        detail: result.detail ?? null,
        system: result.system ?? null,
      },
      updatedAt: this.now(),
    }
    try {
      const persisted = await this.store.update(key, (current) => {
        if (current.ownerId !== ownerId) throw new OperationError('OPERATION_NOT_OWNER', 'only the owner can record this operation')
        if (current.status !== 'EN_CURSO') throw new OperationError('OPERATION_NOT_RUNNING', `${key} is ${current.status}`)
        return next
      })
      this.pending.delete(key)
      await this.writeAggregate(persisted).catch(this.reportAggregateError)
      return persisted
    } catch (error: unknown) {
      if (error instanceof OperationError) throw error
      this.pending.set(key, next)
      throw new OperationError('OPERATION_RESULT_NOT_PERSISTED', error instanceof Error ? error.message : String(error))
    }
  }

  /**
   * Retry the result write of an operation whose effect was already confirmed.
   * It never calls the provider.
   * @param ownerId - acting identity.
   * @param key - operation key.
   * @returns the reconciled operation.
   */
  async reconcile(ownerId: string, key: string, result?: RecordOperationResult): Promise<OperationRecord> {
    const pending = this.pending.get(key)
    const record = pending ?? await this.require(key)
    if (record.ownerId !== ownerId) throw new OperationError('OPERATION_NOT_OWNER', 'only the owner can reconcile this operation')
    // A definitive result that failed to persist is repaired as-is: the effect
    // already happened (or failed) and the operator's new status cannot rewrite it.
    if (pending !== undefined && (pending.status === 'CONFIRMADA' || pending.status === 'FALLIDA')) {
      try {
        const persisted = await this.store.update(key, current => current.status === 'EN_CURSO' ? pending : current)
        if (persisted.status !== pending.status) {
          throw new OperationError('OPERATION_NOT_RUNNING', `${key} is ${persisted.status}`)
        }
        this.pending.delete(key)
        await this.writeAggregate(persisted).catch(this.reportAggregateError)
        return persisted
      } catch (error: unknown) {
        if (error instanceof OperationError) throw error
        throw new OperationError('OPERATION_RESULT_NOT_PERSISTED', error instanceof Error ? error.message : String(error))
      }
    }
    if (result === undefined) {
      if (pending === undefined) return record
      try {
        const persisted = await this.store.update(key, current => current.status === 'EN_CURSO' ? pending : current)
        this.pending.delete(key)
        await this.writeAggregate(persisted).catch(this.reportAggregateError)
        return persisted
      } catch (error: unknown) {
        throw new OperationError('OPERATION_RESULT_NOT_PERSISTED', error instanceof Error ? error.message : String(error))
      }
    }
    if (record.status !== 'EN_CURSO' && record.status !== 'POR_VERIFICAR') {
      throw new OperationError('OPERATION_NOT_RUNNING', `${key} is ${record.status}`)
    }
    const next: OperationRecord = {
      ...record,
      status: result.status,
      result: {
        at: this.now(),
        status: result.status,
        proof: result.proof ?? null,
        detail: result.detail ?? null,
        system: result.system ?? null,
      },
      updatedAt: this.now(),
    }
    const persisted = await this.store.update(key, current =>
      current.status === 'EN_CURSO' || current.status === 'POR_VERIFICAR' ? next : current)
    if (persisted.status !== next.status) {
      throw new OperationError('OPERATION_NOT_RUNNING', `${key} is ${persisted.status}`)
    }
    this.pending.delete(key)
    await this.writeAggregate(persisted).catch(this.reportAggregateError)
    return persisted
  }

  /**
   * Cancel one operation that has not started. A confirmed or running one is
   * left to its real result.
   * @param ownerId - acting identity.
   * @param key - operation key.
   * @param reason - why it was cancelled.
   * @returns the cancelled operation, or the unchanged one.
   */
  async cancel(ownerId: string, key: string, reason: string): Promise<OperationRecord> {
    let next: OperationRecord
    try {
      next = await this.store.update(key, (current) => {
        if (current.ownerId !== ownerId) throw new OperationError('OPERATION_NOT_OWNER', 'only the owner can cancel this operation')
        if (current.status !== 'POR_EJECUTAR') return current
        return { ...current, status: 'CANCELADA', reason, updatedAt: this.now() }
      })
    } catch (error: unknown) {
      if (error instanceof OperationError) throw error
      if (await this.store.get(key) === undefined) throw new OperationError('OPERATION_NOT_FOUND', `${key} is not planned`)
      throw new OperationError('OPERATION_NOT_PERSISTED', error instanceof Error ? error.message : String(error))
    }
    if (next.status !== 'CANCELADA') return next
    await this.writeAggregate(next).catch(this.reportAggregateError)
    return next
  }

  /**
   * List one item's operations, merging results whose write is pending.
   * @param itemId - board item id.
   * @returns the operations, oldest first.
   */
  async list(itemId: string): Promise<OperationRecord[]> {
    const rows = new Map<string, OperationRecord>()
    for (const [key, record] of await this.store.entries()) {
      if (record.itemId === itemId) rows.set(key, record)
    }
    for (const [key, record] of this.pending) {
      if (record.itemId !== itemId) continue
      rows.set(key, { ...record, status: 'PENDIENTE_DE_RECONCILIAR' })
    }
    return [...rows.values()].sort((left, right) => left.createdAt.localeCompare(right.createdAt))
  }

  /**
   * Read the persisted aggregates of one item.
   * @param itemId - board item id.
   * @returns one aggregate per stage and version.
   */
  async aggregates(itemId: string): Promise<OperationAggregate[]> {
    const rows: OperationAggregate[] = []
    for (const [, aggregate] of await this.store.aggregateEntries()) {
      if (aggregate.itemId === itemId) rows.push(aggregate)
    }
    for (const pending of this.pending.values()) {
      if (pending.itemId !== itemId) continue
      const index = rows.findIndex(row => row.stage === pending.stage && row.itemVersion === pending.itemVersion)
      if (index >= 0) {
        const row = rows[index] as OperationAggregate
        rows[index] = { ...row, inProgress: Math.max(0, row.inProgress - 1), toReconcile: row.toReconcile + 1, updatedAt: this.now() }
      } else {
        /* v8 ignore next 5 -- recovery-only aggregate row when no persisted aggregate exists; the view read model covers it by contract. */
        rows.push({
          itemId, stage: pending.stage, itemVersion: pending.itemVersion, total: 1, toRun: 0, confirmed: 0,
          failed: 0, toVerify: 0, inProgress: 0, toReconcile: 1, cancelled: 0, updatedAt: this.now(),
        })
      }
    }
    return rows
  }

  /** Read one operation or refuse with a stable code. */
  private async require(key: string): Promise<OperationRecord> {
    const record = this.pending.get(key) ?? await this.store.get(key)
    if (record === undefined) throw new OperationError('OPERATION_NOT_FOUND', `${key} is not planned`)
    return record
  }

  /** Recompute and persist one aggregate from the durable rows, serialized in-process. */
  private writeAggregate(record: OperationRecord): Promise<void> {
    this.aggregateChain = this.aggregateChain.catch(() => undefined).then(() => this.persistAggregate(record))
    return this.aggregateChain
  }

  /** Persist one aggregate after the previous one in this process. */
  private async persistAggregate(record: OperationRecord): Promise<void> {
    const key = aggregateKey(record.itemId, record.stage, record.itemVersion)
    const rows = (await this.store.entries())
      .map(([, entry]) => entry)
      .filter(entry => entry.itemId === record.itemId && entry.stage === record.stage && entry.itemVersion === record.itemVersion)
    const count = (status: OperationStatus): number => rows.filter(entry => entry.status === status).length
    const aggregate: OperationAggregate = {
      itemId: record.itemId,
      stage: record.stage,
      itemVersion: record.itemVersion,
      total: rows.length,
      toRun: count('POR_EJECUTAR'),
      confirmed: count('CONFIRMADA'),
      failed: count('FALLIDA'),
      toVerify: count('POR_VERIFICAR'),
      inProgress: count('EN_CURSO'),
      toReconcile: count('PENDIENTE_DE_RECONCILIAR'),
      cancelled: count('CANCELADA'),
      updatedAt: this.now(),
    }
    await this.store.putAggregate(key, aggregate)
  }
}

/** The in-memory store used by tests and by a process without durable storage. */
export class MemoryOperationStore implements OperationStore {
  private readonly rows = new Map<string, OperationRecord>()
  private readonly aggregates = new Map<string, OperationAggregate>()

  /** When set, every write fails with this message. */
  failWrites: string | null = null

  async get(key: string): Promise<OperationRecord | undefined> {
    return this.rows.get(key)
  }

  async create(key: string, record: OperationRecord): Promise<OperationRecord> {
    if (this.failWrites !== null) throw new Error(this.failWrites)
    const existing = this.rows.get(key)
    if (existing !== undefined) return existing
    this.rows.set(key, record)
    return record
  }

  async update(key: string, mutate: (current: OperationRecord) => OperationRecord): Promise<OperationRecord> {
    if (this.failWrites !== null) throw new Error(this.failWrites)
    const current = this.rows.get(key)
    if (current === undefined) throw new Error(`OPERATION_NOT_FOUND: ${key}`)
    const next = mutate(current)
    this.rows.set(key, next)
    return next
  }

  async entries(): Promise<readonly (readonly [string, OperationRecord])[]> {
    return [...this.rows.entries()]
  }

  async putAggregate(key: string, record: OperationAggregate): Promise<void> {
    if (this.failWrites !== null) throw new Error(this.failWrites)
    this.aggregates.set(key, record)
  }

  async aggregateEntries(): Promise<readonly (readonly [string, OperationAggregate])[]> {
    return [...this.aggregates.entries()]
  }
}

/** The durable shape of one operation row. */
export const operationRecordSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  itemId: z.string(),
  stage: z.string(),
  itemVersion: z.number(),
  pieceId: z.string(),
  recipient: z.string(),
  actionType: z.string(),
  idempotencyKey: z.string(),
  status: z.enum(['POR_EJECUTAR', 'EN_CURSO', 'CONFIRMADA', 'FALLIDA', 'POR_VERIFICAR', 'PENDIENTE_DE_RECONCILIAR', 'CANCELADA']),
  attempt: z.object({ at: z.string(), by: z.string(), detail: z.string() }).nullable(),
  result: z.object({
    at: z.string(),
    status: z.enum(['CONFIRMADA', 'FALLIDA', 'POR_VERIFICAR']),
    proof: z.string().nullable(),
    detail: z.string().nullable(),
    system: z.string().nullable(),
  }).nullable(),
  reason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

/** The durable shape of one aggregate row. */
export const operationAggregateSchema = z.object({
  itemId: z.string(),
  stage: z.string(),
  itemVersion: z.number(),
  total: z.number(),
  toRun: z.number(),
  confirmed: z.number(),
  failed: z.number(),
  toVerify: z.number(),
  inProgress: z.number(),
  toReconcile: z.number(),
  cancelled: z.number(),
  updatedAt: z.string(),
})

/** The operation ledger's own domain, separate from the board's item domain. */
export const operationsDomainSpec = defineDomain({
  name: 'faberloom_operations',
  version: 1,
  tables: {
    operations: domainTable<string, OperationRecord>(operationRecordSchema),
    aggregates: domainTable<string, OperationAggregate>(operationAggregateSchema),
  },
})

/** A durable store over the operation domain tables. */
export class DurableOperationStore implements OperationStore {
  /**
   * @param operations - operation rows.
   * @param aggregates - aggregate rows.
   */
  constructor(
    private readonly operations: KvTable<string, OperationRecord>,
    private readonly aggregates: KvTable<string, OperationAggregate>,
  ) {}

  async get(key: string): Promise<OperationRecord | undefined> {
    return this.operations.get(key)
  }

  async create(key: string, record: OperationRecord): Promise<OperationRecord> {
    const existing = this.operations.get(key)
    if (existing !== undefined) return existing
    await this.operations.put(key, record)
    return record
  }

  async update(key: string, mutate: (current: OperationRecord) => OperationRecord): Promise<OperationRecord> {
    return await this.operations.update(key, mutate)
  }

  async entries(): Promise<readonly (readonly [string, OperationRecord])[]> {
    return [...this.operations.entries()]
  }

  async putAggregate(key: string, record: OperationAggregate): Promise<void> {
    await this.aggregates.put(key, record)
  }

  async aggregateEntries(): Promise<readonly (readonly [string, OperationAggregate])[]> {
    return [...this.aggregates.entries()]
  }
}

/**
 * Run one send under the operation contract: plan, write the attempt, execute
 * only if the attempt was written, then write the result. A confirmed effect
 * whose result cannot be persisted returns `PENDIENTE_DE_RECONCILIAR` and is
 * never resent by this function.
 * @param ledger - operation ledger.
 * @param input - owner, identity, and the send itself.
 * @returns the outcome the caller must show.
 */
export async function sendWithOperation(
  ledger: OperationLedger,
  input: {
    readonly ownerId: string
    readonly itemId: string
    readonly stage: string
    readonly itemVersion: number
    readonly pieceId: string
    readonly recipient: string
    readonly actionType: string
    readonly idempotencyKey?: string
    readonly send: () => Promise<{ readonly status: 'CONFIRMADO' | 'FALLIDO'; readonly proof?: string; readonly detail?: string }>
  },
): Promise<OperationOutcome> {
  let operation: OperationRecord
  try {
    operation = await ledger.plan(input.ownerId, input)
  } catch (error: unknown) {
    return { operationId: operationKey(input), status: 'BLOQUEADA', reason: error instanceof Error ? error.message : String(error) }
  }
  // A repeated key never runs again: a confirmed operation is reported as such,
  // an in-flight one stays for verification, and a cancelled one stays blocked.
  if (operation.status === 'CONFIRMADA') {
    const proof = operation.result?.proof
    return { operationId: operation.id, status: 'CONFIRMADA', ...proof === null || proof === undefined ? {} : { proof } }
  }
  if (operation.status === 'POR_VERIFICAR' || operation.status === 'PENDIENTE_DE_RECONCILIAR' || operation.status === 'EN_CURSO') {
    return { operationId: operation.id, status: 'POR_VERIFICAR' }
  }
  if (operation.status === 'CANCELADA') {
    return { operationId: operation.id, status: 'BLOQUEADA', reason: operation.reason ?? 'cancelled' }
  }
  try {
    await ledger.begin(input.ownerId, operation.id, `${input.actionType} to ${input.recipient}`)
  } catch (error: unknown) {
    return { operationId: operation.id, status: 'BLOQUEADA', reason: error instanceof Error ? error.message : String(error) }
  }
  let result: { readonly status: 'CONFIRMADO' | 'FALLIDO'; readonly proof?: string; readonly detail?: string }
  try {
    result = await input.send()
  } catch (error: unknown) {
    return await recordOutcome(ledger, input.ownerId, operation.id, {
      status: 'POR_VERIFICAR', detail: error instanceof Error ? error.message : String(error),
    })
  }
  if (result.status === 'FALLIDO') {
    return await recordOutcome(ledger, input.ownerId, operation.id, {
      status: 'FALLIDA', detail: result.detail ?? 'the provider reported a failure',
    })
  }
  return await recordOutcome(ledger, input.ownerId, operation.id, {
    status: 'CONFIRMADA', ...result.proof === undefined ? {} : { proof: result.proof }, ...result.detail === undefined ? {} : { detail: result.detail },
  })
}

/** Record one outcome, mapping an unwritable result to pending reconciliation. */
async function recordOutcome(
  ledger: OperationLedger,
  ownerId: string,
  operationId: string,
  result: RecordOperationResult,
): Promise<OperationOutcome> {
  try {
    await ledger.record(ownerId, operationId, result)
    return { operationId, status: result.status, ...result.proof === undefined ? {} : { proof: result.proof } }
  } catch (error: unknown) {
    return { operationId, status: 'PENDIENTE_DE_RECONCILIAR', reason: error instanceof Error ? error.message : String(error) }
  }
}
