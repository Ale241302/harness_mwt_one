/**
 * Shared board test harness: the real storage/domain composition, the real
 * Spaces service the board reads tenant references through, two owners, two
 * companies, the golden proforma fixture, and a raw-row seeder for records
 * written before the key-claim table existed.
 * @module @deepseek-ai/dsh-faberloom-board/tests/helpers/harness
 */

import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { brandString } from '@deepseek-ai/dsh-brand'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomSpaces from '../../../spaces/src/index.ts'
import FaberLoomAccess, { type Config as AccessConfig } from '../../../access/src/index.ts'
import FaberLoomBoard from '../../src/index.ts'
import { declaredChecks, registerProformaChecks } from '../../src/checks.ts'
import { boardDomainSpec, type BoardItemRecord, type BoardIterationDraftRecord } from '../../src/spec.ts'
import type {
  EffectAlertRecord,
  EffectOutboxRecord,
  EffectReservationRecord,
} from '../../src/spec.ts'
import type {
  BoardActor,
  BoardCheckFn,
  BoardCheckSource,
  Config as BoardConfig,
  FaberLoomBoardItem,
  FaberLoomBoardItemId,
} from '../../src/index.ts'

/** Owner and company used by the isolation suites. */
export const OWNER_A = 'compras2@sondelsa.com'
export const OWNER_B = 'otro@sonepar.com'
/** A second owner inside {@link COMPANY_A}, for tenant-wide key uniqueness. */
export const OWNER_A2 = 'ventas@sondelsa.com'
export const COMPANY_A = 'co-sondel'
export const COMPANY_B = 'co-sonepar'
export const ACTOR_A: BoardActor = { id: OWNER_A, companyId: COMPANY_A, kind: 'human' }
export const ACTOR_B: BoardActor = { id: OWNER_B, companyId: COMPANY_B, kind: 'human' }
/** Another identity of the same tenant as {@link ACTOR_A}. */
export const ACTOR_A2: BoardActor = { id: OWNER_A2, companyId: COMPANY_A, kind: 'human' }

/** The synthetic proforma every check suite can reuse. */
export interface ProformaFixture {
  readonly artifactType: string
  readonly accountRef: string
  readonly sourceRef: string
  readonly currency: string
  readonly lines: readonly { readonly sku: string; readonly description: string; readonly quantity: number; readonly unitPrice: number }[]
  readonly total: number
  readonly expected: Record<string, unknown>
}

let cachedProforma: ProformaFixture | undefined

/** Read the golden proforma from disk once per process. */
export function proformaFixture(): ProformaFixture {
  cachedProforma ??= JSON.parse(
    readFileSync(new URL('../fixtures/proforma-eguisa.json', import.meta.url), 'utf8'),
  ) as ProformaFixture
  return cachedProforma
}

/** One booted board, its context, and the Spaces service it shares. */
export interface BoardHarness {
  readonly ctx: Context
  readonly board: FaberLoomBoard
  readonly spaces: FaberLoomSpaces
  readonly pool: MemoryMediaPool
}

/**
 * Boot the storage/domain composition the board package runs on.
 * @param options - a shared media pool, the board configuration row, how the
 * harness mounts the proforma controls (`permissive` registers a passing stub
 * for every declared control so the command suites can approve a proforma that
 * carries no artifact content; `none` leaves the registry empty so a suite can
 * prove a missing adapter rejects the approval), and the access configuration
 * when a suite needs the signature gate W-16 mounts.
 * @returns the context, board, Spaces service, and media pool.
 */
export async function bootBoard(
  options: {
    pool?: MemoryMediaPool
    board?: BoardConfig
    checks?: 'permissive' | 'none'
    access?: AccessConfig
  } = {},
): Promise<BoardHarness> {
  const pool = options.pool ?? new MemoryMediaPool()
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomSpaces)
  if (options.access !== undefined) await ctx.plugin(FaberLoomAccess, options.access)
  await ctx.plugin(FaberLoomBoard, options.board)
  if (options.checks !== 'none') {
    for (const definition of declaredChecks('proforma')) {
      ctx.effect(() => ctx.faberloomBoard.registerCheck('proforma', definition.id, passingCheck, {
        class: definition.class,
      }), `harness.checks.${definition.id}`)
    }
  }
  return { ctx, board: ctx.faberloomBoard, spaces: ctx.faberloomSpaces, pool }
}

/** A check stub that passes without reading any source. */
const passingCheck: BoardCheckFn = () => ({
  status: 'ok', source: 'harness', sourceVersion: null, checkedAt: new Date().toISOString(), fields: [],
})

/**
 * Mount the real proforma controls against one source port, the way an E12
 * adapter mounts them from `ctx.effect`.
 * @param ctx - the booted context.
 * @param harness - the booted board.
 * @param source - source port the controls read.
 */
export function mountProformaChecks(ctx: Context, harness: BoardHarness, source: BoardCheckSource): void {
  ctx.effect(() => registerProformaChecks(harness.board, source), 'harness.checks.real')
}

/** The Spaces identity matching one board actor. */
export function spaceActor(actor: BoardActor): { id: string; role: string; companyId: string | undefined; readOnly: boolean } {
  return { id: actor.id, role: 'client_b2b', companyId: actor.companyId, readOnly: false }
}

/**
 * Create one Space owned by the actor.
 * @param harness - the booted board.
 * @param actor - the owner.
 * @param title - display title.
 * @param clients - `mwt-client` sources the Space serves; they gate account compatibility.
 * @returns the created Space id.
 */
export async function seedSpace(
  harness: BoardHarness,
  actor: BoardActor,
  title: string,
  clients: readonly string[] = [],
): Promise<string> {
  const identity = spaceActor(actor)
  const space = await harness.spaces.create(identity, { title })
  if (clients.length > 0) {
    await harness.spaces.update(identity, space.id, {
      sources: clients.map(id => ({ kind: 'mwt-client' as const, id })),
    })
  }
  return space.id
}

/** Create one item from the golden fixture for the given owner and company. */
export async function seedProforma(
  board: FaberLoomBoard,
  ownerId: string,
  companyId: string,
  spaceId?: string,
): Promise<FaberLoomBoardItem> {
  const fixture = proformaFixture()
  const summary = `${fixture.sourceRef}: ${String(fixture.lines.length)} líneas · ${fixture.total.toFixed(2)} ${fixture.currency}`
  return await board.create({ id: ownerId, companyId }, {
    title: `Proforma ${fixture.sourceRef}`,
    summary,
    evidence: [`oc:${fixture.sourceRef}`, `fx:${fixture.currency}`],
    ...spaceId === undefined ? {} : { spaceId },
  })
}

/**
 * A complete durable item record, as a row written before the claim table.
 * @param overrides - fields to replace.
 * @returns the record.
 */
export function rawBoardItem(overrides: Partial<BoardItemRecord> = {}): BoardItemRecord {
  const at = '2026-10-01T00:00:00.000Z'
  return {
    ownerId: OWNER_A,
    companyId: COMPANY_A,
    spaceId: null,
    routineId: null,
    routineVersion: null,
    obligationId: null,
    obligationResource: null,
    obligationPredicate: null,
    obligationEpisode: null,
    assigneeId: null,
    actionType: 'mesa.decide',
    title: 'Proforma heredada',
    status: 'waiting_approval',
    state: 'PENDIENTE_CRITERIO',
    archivedAt: null,
    archivedReason: null,
    incidentKey: null,
    suspendedAt: null,
    suspensions: [],
    suspendedFrom: null,
    rowVersion: 1,
    severity: 'MEDIUM',
    severitySource: 'HUMAN',
    severityConfidence: null,
    dueAt: null,
    valueAmount: null,
    valueCurrency: null,
    valueUsd: null,
    valueFxRate: null,
    valueFxSource: null,
    valueFxDate: null,
    dataClass: 'N2',
    dataClassProvisional: true,
    runId: null,
    idempotencyKey: null,
    businessKey: null,
    sourceRef: null,
    supersedesItemId: null,
    artifactType: 'proforma',
    accountRef: null,
    artifactHash: 'hash-heredado',
    fieldOrigins: [],
    doubts: [],
    pendingCandidate: null,
    events: [],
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
    revisions: [{ version: 1, summary: 'borrador', evidence: ['oc:505288'], content: null, documentRef: null, at }],
    approvedRevision: null,
    approvalEvidence: null,
    stale: false,
    staleReason: null,
    effects: [],
    reviews: [],
    executionId: null,
    effectKey: null,
    reversalDeadline: null,
    executionOutcome: null,
    createdAt: at,
    updatedAt: at,
    ...overrides,
  }
}

/**
 * Write one item record straight to a durable medium, the way a row written
 * before this version of the service looks: no key claim, no events.
 * @param pool - the media pool the board will boot against.
 * @param record - the record to store.
 * @param id - item id to store it under; a fresh uuid by default.
 * @returns the stored item id.
 */
export async function seedRawItem(
  pool: MemoryMediaPool,
  record: BoardItemRecord,
  id: string = randomUUID(),
): Promise<FaberLoomBoardItemId> {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const domain = await facility.open(boardDomainSpec)
  const itemId = brandString<FaberLoomBoardItemId>(id)
  await domain.table('items').put(itemId, record)
  await domain.close()
  await ctx.fiber.dispose()
  return itemId
}

/**
 * Write one iteration draft straight to a durable medium, so a suite can prove
 * recovery and retention against a row the service did not write.
 * @param pool - the media pool the board will boot against.
 * @param record - the draft row to store.
 * @returns the stored draft key.
 */
export async function seedRawIterationDraft(
  pool: MemoryMediaPool,
  record: BoardIterationDraftRecord,
): Promise<string> {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const domain = await facility.open(boardDomainSpec)
  const key = `${record.itemId}:${record.iterationId}`
  await domain.table('iteration_drafts').put(key, record)
  await domain.close()
  await ctx.fiber.dispose()
  return key
}

/**
 * The durable rows of one board table, read through the medium rather than the
 * service, so a check can see what a second process would load.
 * @param pool - the media pool the board booted against.
 * @param table - table name.
 * @returns the stored key to record map.
 */
export function durableRows(pool: MemoryMediaPool, table: string): Map<string, unknown> {
  const medium = pool.media.get('faberloom_board')
  const records: Map<string, unknown> | undefined = medium?.tables.get(table)
  return records ?? new Map<string, unknown>()
}

/**
 * Write one effect row straight to a durable medium, so a suite can prove what
 * the service does with a reservation, a message, or an alert it did not write.
 * @param pool - the media pool the board will boot against.
 * @param table - effect table to write.
 * @param key - row key.
 * @param record - the row to store.
 */
export async function seedRawEffectRow(
  pool: MemoryMediaPool,
  table: 'effect_reservations' | 'effect_outbox' | 'effect_alerts',
  key: string,
  record: EffectReservationRecord | EffectOutboxRecord | EffectAlertRecord,
): Promise<void> {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const domain = await facility.open(boardDomainSpec)
  if (table === 'effect_reservations') {
    await domain.table('effect_reservations').put(key, record as EffectReservationRecord)
  } else if (table === 'effect_outbox') {
    await domain.table('effect_outbox').put(key, record as EffectOutboxRecord)
  } else {
    await domain.table('effect_alerts').put(key, record as EffectAlertRecord)
  }
  await domain.close()
  await ctx.fiber.dispose()
}
