/**
 * E3 · W3.1 · the Mesa projects the explainable priority and the three lists of
 * "since your last visit" with the same authority as the queue: a row of a
 * Space the reader cannot open never travels, and the priority write touches
 * only the person's adjustment.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'

/**
 * One board row carrying the fields the priority projection reads.
 * @param id - item id.
 * @param overrides - fields this case changes.
 * @returns the row the read model consumes.
 */
function row(id: string, overrides: Partial<FaberLoomBoardItem> = {}): FaberLoomBoardItem {
  return {
    id,
    ownerId: OWNER,
    companyId: 'co-sondel',
    title: `Trabajo ${id}`,
    status: 'waiting_approval',
    state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO',
    rowVersion: 4,
    severity: 'HIGH',
    severitySource: 'HUMAN',
    severityConfidence: null,
    priorityAdjustment: null,
    routineId: null,
    spaceId: 'sp-serra',
    accountRef: 'Distribuidora Pacífico',
    assigneeId: null,
    actionType: 'mesa.decide',
    artifactType: 'proforma',
    dueAt: null,
    valueUsd: null,
    dataClass: 'N2',
    pendingCandidate: null,
    runId: 'run-1',
    executionId: null,
    evidence: ['PF 7512-2026 v2'],
    revisions: [{ evidence: ['PF 7512-2026 v2'] }],
    businessKey: null,
    idempotencyKey: null,
    archivedAt: null,
    archivedReason: null,
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
    ...overrides,
  } as unknown as FaberLoomBoardItem
}

/** Boot the view over a fake board and Spaces scope. */
function harness(input: {
  readonly rows?: readonly FaberLoomBoardItem[]
  readonly archived?: readonly FaberLoomBoardItem[]
  readonly spaces?: readonly string[]
  readonly readOnly?: boolean
  readonly lastVisit?: {
    readonly at: string | null
    readonly complete: boolean
    readonly newIds: readonly string[]
    readonly resolvedIds: readonly string[]
    readonly priorityChangedIds: readonly string[]
    readonly counts: { readonly new: number; readonly resolved: number; readonly priority: number } | null
  }
}) {
  const list = vi.fn(async (_actor: unknown, filter?: { readonly archived?: boolean }) =>
    filter?.archived === true ? [...input.archived ?? []] : [...input.rows ?? []])
  const setPriorityAdjustment = vi.fn(async () => row('ajustado'))
  const spaces = input.spaces ?? ['sp-serra']
  const board = {
    list,
    get: vi.fn(async () => input.rows?.[0]),
    lastVisit: vi.fn(async () => input.lastVisit ?? {
      at: null, complete: false, newIds: [], resolvedIds: [], priorityChangedIds: [], counts: null,
    }),
    markVisit: vi.fn(async () => input.lastVisit ?? {
      at: null, complete: false, newIds: [], resolvedIds: [], priorityChangedIds: [], counts: null,
    }),
    setPriorityAdjustment,
    archiveItem: vi.fn(),
    restoreItem: vi.fn(),
  }
  const ctx = {
    faberloomSpaces: {
      list: vi.fn(async () => spaces.map(id => ({ id, title: `Espacio ${id}`, parentId: null }))),
      get: vi.fn(async (_actor: unknown, id: string) => ({ id, title: `Espacio ${id}`, parentId: null })),
      resolveWorkdir: vi.fn(async () => ({ kind: 'opaque', ref: 'fw_abc123' })),
      update: vi.fn(async (_actor: unknown, id: string, patch: Record<string, unknown>) => ({ id, ...patch })),
      create: vi.fn(async () => ({ id: 'sp-new' })),
      merge: vi.fn(async () => ({ id: 'sp-1' })),
    },
    faberloomAgents: { listAgents: vi.fn(async () => []), updateAgent: vi.fn(async () => ({})) },
    faberloomRoutines: {
      listRoutines: vi.fn(async () => []),
      getRoutine: vi.fn(async () => undefined),
      createRoutine: vi.fn(async () => ({})),
      updateRoutine: vi.fn(async () => ({})),
      pauseRoutine: vi.fn(async () => ({})),
    },
    faberloomBoard: board,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    get: () => undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, {
    ownerId: OWNER,
    role: 'client_b2b',
    companyId: 'co-sondel',
    readOnly: input.readOnly ?? false,
  })
  return { view, board, list, setPriorityAdjustment }
}

describe('priority projection and authority', () => {
  it('projects the system value with its reason, base, and coverage', async () => {
    const { view } = harness({ rows: [row('pf-7512')] })
    const overview = await view.overview()
    const priority = overview.board[0]?.priority

    expect(priority?.system).toBe(6)
    expect(priority?.reason).toBe('Prioridad alta')
    expect(priority?.effective).toBe(6)
    expect(priority?.adjustment).toBeNull()
    expect(priority?.blocked).toBeNull()
    expect(priority?.base.used).toEqual(['severity'])
    expect(priority?.coverage.complete).toBe(false)
  })

  it('orders the Mesa by effective priority, so the score is not decorative', async () => {
    const { view } = harness({
      rows: [
        row('critica', { severity: 'CRITICAL', createdAt: '2026-11-25T10:00:00.000Z' }),
        row('ajustada', {
          severity: 'LOW',
          createdAt: '2026-11-25T11:00:00.000Z',
          priorityAdjustment: { value: 10, reason: null, version: 1, at: '2026-11-27T12:00:00.000Z', by: OWNER },
        }),
      ],
    })
    const overview = await view.overview()
    expect(overview.board.map(entry => entry.id)).toEqual(['ajustada', 'critica'])
  })

  it('shows the adjustment beside the system value and keeps the block visible', async () => {
    const { view } = harness({
      rows: [row('ocs-900412', {
        state: 'SUSPENDIDO',
        priorityAdjustment: { value: 8, reason: null, version: 2, at: '2026-11-27T12:00:00.000Z', by: OWNER },
      })],
    })
    const overview = await view.overview()
    const priority = overview.board[0]?.priority

    expect(priority?.system).toBe(6)
    expect(priority?.adjustment?.value).toBe(8)
    expect(priority?.effective).toBe(8)
    expect(priority?.blocked).toBe('suspended')
  })

  it('never returns a row of a Space the reader cannot open in a visit list', async () => {
    const { view } = harness({
      rows: [row('propio', { spaceId: 'sp-serra' }), row('ajeno', { spaceId: 'sp-andina' })],
      spaces: ['sp-serra'],
      lastVisit: {
        at: '2026-11-26T18:10:00.000Z',
        complete: true,
        newIds: ['propio', 'ajeno'],
        resolvedIds: [],
        priorityChangedIds: [],
        counts: { new: 2, resolved: 0, priority: 0 },
      },
    })

    const rows = await view.boardVisitList('new')
    expect(rows.map(entry => entry.id)).toEqual(['propio'])
  })

  it('opens the resolved list from the archived side without duplicating an id', async () => {
    const archived = row('archivado', { spaceId: 'sp-serra', archivedAt: '2026-11-27T08:00:00.000Z' })
    const { view } = harness({
      rows: [row('archivado', { spaceId: 'sp-serra', archivedAt: '2026-11-27T08:00:00.000Z' })],
      archived: [archived],
      lastVisit: {
        at: '2026-11-26T18:10:00.000Z',
        complete: true,
        newIds: [],
        resolvedIds: ['archivado'],
        priorityChangedIds: [],
        counts: { new: 0, resolved: 1, priority: 0 },
      },
    })

    const rows = await view.boardVisitList('resolved')
    expect(rows.map(entry => entry.id)).toEqual(['archivado'])
  })

  it('forwards the adjustment with the optimistic token and the caller identity', async () => {
    const { view, setPriorityAdjustment } = harness({ rows: [] })

    await view.boardSetPriorityAdjustment('pf-7512', 8, 'lo pidió el cliente', 4)

    expect(setPriorityAdjustment).toHaveBeenCalledWith(
      expect.objectContaining({ id: OWNER }),
      'pf-7512',
      { value: 8, reason: 'lo pidió el cliente', expectedRowVersion: 4 },
    )
  })

  it('reads and records the visit through the board', async () => {
    const comparison = {
      at: '2026-11-26T18:10:00.000Z',
      complete: true,
      newIds: ['nueva'],
      resolvedIds: [],
      priorityChangedIds: [],
      counts: { new: 1, resolved: 0, priority: 0 },
    }
    const { view, board } = harness({ rows: [], lastVisit: comparison })

    expect(await view.boardLastVisit()).toEqual(comparison)
    expect(await view.boardMarkVisit()).toEqual(comparison)
    expect(board.lastVisit).toHaveBeenCalled()
    expect(board.markVisit).toHaveBeenCalled()
  })

  it('opens the priority list and returns nothing when the comparison has no ids', async () => {
    const { view, list } = harness({
      rows: [row('cambio', { spaceId: 'sp-serra' })],
      lastVisit: {
        at: '2026-11-26T18:10:00.000Z',
        complete: true,
        newIds: [],
        resolvedIds: [],
        priorityChangedIds: ['cambio'],
        counts: { new: 0, resolved: 0, priority: 1 },
      },
    })
    expect((await view.boardVisitList('priority')).map(entry => entry.id)).toEqual(['cambio'])

    const empty = harness({ rows: [] })
    expect(await empty.view.boardVisitList('new')).toEqual([])
    expect(empty.list).not.toHaveBeenCalled()
    expect(list).toHaveBeenCalled()
  })

  it('refuses the adjustment from a read-only identity', async () => {
    const { view } = harness({ rows: [], readOnly: true })
    await expect(view.boardSetPriorityAdjustment('pf-7512', 8, null, 4))
      .rejects.toThrow(/read-only/u)
  })
})

describe('incomplete order declaration', () => {
  it('keeps the unscored item last and declares the order incomplete', async () => {
    const { view } = harness({ rows: [row('scored'), row('sin-puntaje', { severity: null })] })
    const overview = await view.overview()
    expect(overview.board.map(card => card.id)).toEqual(['scored', 'sin-puntaje'])
    expect(overview.orderComplete).toBe(false)
    expect(overview.unscored).toEqual(['sin-puntaje'])
  })
})
