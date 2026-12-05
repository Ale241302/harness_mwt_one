import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomMemory from '../../learning/src/index.ts'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras@sondelsa.test'
const COMPANY = 'co-sondel'
const ITEM = 'case-1'

async function memoryOf() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomMemory)
  return ctx.faberloomMemory
}

function itemOf(): Record<string, unknown> {
  const at = '2026-11-24T18:10:00.000Z'
  return {
    id: ITEM, ownerId: OWNER, companyId: COMPANY, spaceId: 'sp-1', routineId: 'proveedores',
    routineVersion: 3, assigneeId: 'agent-proforma', actionType: 'board.decide',
    title: 'Caso de prueba', status: 'waiting_approval', state: 'PENDIENTE_CRITERIO', column: 'TU_CRITERIO',
    archivedAt: null, archivedReason: null, incidentKey: null, suspendedAt: null, suspensions: [], suspendedFrom: null,
    version: 1, rowVersion: 1, severity: 'MEDIUM', severitySource: 'HUMAN', severityConfidence: null,
    priorityAdjustment: null, reminderAt: null, reminderConfirmed: false, dueAt: null, valueAmount: null,
    valueCurrency: null, valueUsd: null, valueFxRate: null, valueFxSource: null, valueFxDate: null,
    dataClass: 'N2', dataClassProvisional: true, runId: null, idempotencyKey: null, businessKey: null,
    sourceRef: null, origin: null, supersedesItemId: null, artifactType: 'tarea', accountRef: null,
    artifactHash: 'hash', content: {}, fieldOrigins: [], doubts: [], pendingCandidate: null, events: [],
    discardReason: null, discardNote: null, iterationId: null, iterationDraftKey: null, iterationLockUntil: null,
    iterationLockGeneration: 0, iterationBaseVersion: null, iterationLockBy: null, iterationRoundCount: 0,
    revisions: [{ version: 1, summary: 'borrador', evidence: ['oc:1'], content: null, documentRef: null, at }],
    approvedRevision: null, approvalEvidence: null, stale: false, staleReason: null, effects: [], reviews: [],
    executionId: null, effectKey: null, reversalDeadline: null, executionOutcome: null, createdAt: at, updatedAt: at,
  }
}

function harness(memory: Awaited<ReturnType<typeof memoryOf>>, notices?: unknown, autonomy?: unknown) {
  const board = {
    get: vi.fn(async () => itemOf()),
    operationLedger: vi.fn(async () => ({ list: vi.fn(async () => []), aggregates: vi.fn(async () => []) })),
  }
  const ctx = {
    faberloomSpaces: { list: vi.fn(async () => []) },
    faberloomAgents: { listAgents: vi.fn(async () => []) },
    faberloomRoutines: { listRoutines: vi.fn(async () => []) },
    faberloomBoard: board,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    get: (name: string) => name === 'faberloomMemory'
      ? memory
      : name === 'faberloomNotices' ? notices : name === 'faberloomAutonomy' ? autonomy : undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, {
    ownerId: OWNER, role: 'client_b2b', companyId: COMPANY, readOnly: false,
  })
  return { view, board }
}

describe('A19 · remotos de certeza', () => {
  it('escribe una vez, no recalcula al abrir y conserva el ajuste aparte', async () => {
    const memory = await memoryOf()
    const { view } = harness(memory, undefined, { report: async () => ({ realRuns: 10 }) })
    // The caller lies about the history; the server derives it and keeps 10.
    const written = await view.recordCaseCertainty(ITEM, { decisions: 99, editSize: 0.4, coverage: 0.6, agreement: 0.6 })
    expect(written.percent).toBe(60)
    expect(written.tone).toBe('measured')

    const adjusted = await view.adjustCaseCertainty(ITEM, 80, 'ya cumplió')
    expect(adjusted.percent).toBe(60)
    expect(adjusted.adjustment?.value).toBe(80)

    const read = await view.caseCertainty(ITEM)
    expect(read?.percent).toBe(60)
    expect(read?.adjustment?.value).toBe(80)
  })

  it('con 9 decisiones la lectura es gris y explica el cálculo', async () => {
    const memory = await memoryOf()
    const { view } = harness(memory, undefined, { report: async () => ({ realRuns: 9 }) })
    const written = await view.recordCaseCertainty(ITEM, { decisions: 99, editSize: 0.4, coverage: 0.6, agreement: 0.6 })
    expect(written.percent).toBeNull()
    expect(written.tone).toBe('grey')
    expect(written.reasons).toContain('sin historia')
  })
})

describe('A16 · remoto de costo', () => {
  it('devuelve el reporte medido con su límite o su ausencia', async () => {
    const memory = await memoryOf()
    const usage = vi.fn(async () => ({
      availability: 'partial', entries: 2, measured: 1, missing: 1, cost: 0.5, currency: 'USD',
      limit: null, spaceId: 'sp-1', routineId: 'proveedores', routineVersion: 3,
      groups: [{ key: 'proveedores@3', cost: 0.5, entries: 2, partial: true }],
    }))
    const { view } = harness(memory, undefined, { usage })
    const report = await view.spaceAutonomyUsage('sp-1', 'proveedores', 3)
    expect(report.availability).toBe('partial')
    expect(report.cost).toBe(0.5)
    expect(report.limit).toBeNull()
    expect(report.groups[0]?.partial).toBe(true)
  })
})

describe('CA-34 · pedir corrección', () => {
  it('registra un pedido sobre la propuesta retenida sin reanudar ni ejecutar', async () => {
    const memory = await memoryOf()
    const createTeaching = vi.spyOn(memory, 'createTeaching')
    const notices = {
      list: vi.fn(async () => [{
        id: 'notice-1', kind: 'routine-contained', source: 'item-1', itemId: ITEM,
        body: 'Tres propuestas retenidas',
      }]),
    }
    const { view } = harness(memory, notices)
    const result = await view.requestCorrection('notice-1', 'corregir el precio de la segunda fila')
    expect(result.recorded).toBe(true)
    expect(createTeaching).toHaveBeenCalledWith(OWNER, expect.objectContaining({
      scope: 'case',
      source: 'correction-request:notice-1',
    }))
  })

  it('rechaza un aviso que no retiene propuestas', async () => {
    const memory = await memoryOf()
    const notices = { list: vi.fn(async () => [{ id: 'n', kind: 'since-last-visit', source: null, itemId: null, body: '' }]) }
    const { view } = harness(memory, notices)
    await expect(view.requestCorrection('n', 'algo')).rejects.toThrow('CORRECTION_NOT_APPLICABLE')
  })
})
