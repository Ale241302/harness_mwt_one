/**
 * E3/W3.1 acceptance audit: the parts of ESPEC_MESA_ACORDADA §13 that this
 * checkout can exercise end to end through the view read model. Each test
 * asserts a behaviour the Mesa must not lose; a scenario whose capability does
 * not exist is recorded in `evidence/W3/M02-M19.md` instead of faked here.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { businessKeyOf, sinceLastVisit, visitSnapshotOf } from '@deepseek-ai/dsh-faberloom-board'
import type { BoardPriorityFields, BoardVisitSnapshot, FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'
const COMPANY = 'co-sondel'
const SPACE = 'sp-serra'

/** One stored row as the fake board keeps it, mutable so archive changes it. */
type StoredRow = Record<string, unknown> & {
  id: string
  archivedAt: string | null
  archivedReason: string | null
}

/**
 * One board row carrying every field the Mesa projection reads.
 * @param id - item id.
 * @param overrides - fields this case changes.
 * @returns the row the board returns.
 */
function row(id: string, overrides: Record<string, unknown> = {}): StoredRow {
  return {
    id,
    ownerId: OWNER,
    companyId: COMPANY,
    title: `Trabajo ${id}`,
    status: 'waiting_approval',
    state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO',
    rowVersion: 4,
    severity: 'MEDIUM',
    severitySource: 'HUMAN',
    severityConfidence: null,
    priorityAdjustment: null,
    routineId: null,
    spaceId: SPACE,
    accountRef: 'Marluvas',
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
  }
}

/** The three id lists a visit comparison returns. */
interface Comparison {
  readonly at: string | null
  readonly complete: boolean
  readonly newIds: readonly string[]
  readonly resolvedIds: readonly string[]
  readonly priorityChangedIds: readonly string[]
  readonly counts: { readonly new: number; readonly resolved: number; readonly priority: number } | null
}

/** No visit recorded yet: the shape the board answers before any `markVisit`. */
const NO_VISIT: Comparison = {
  at: null,
  complete: false,
  newIds: [],
  resolvedIds: [],
  priorityChangedIds: [],
  counts: null,
}

/**
 * Boot the view over a fake board that stores its rows, archives in place, and
 * answers one configured visit comparison.
 * @param input - stored rows, visible Spaces, and the previous visit.
 * @returns the service and the board double, so a test can assert its calls.
 */
function harness(input: {
  readonly rows?: readonly StoredRow[]
  readonly spaces?: readonly string[]
  readonly lastVisit?: Comparison
  readonly liveComparison?: boolean
  readonly previous?: BoardVisitSnapshot | null
}) {
  const stored = input.rows ?? []
  const spaces = input.spaces ?? [SPACE]
  // When the case gives a previous snapshot the double runs the board's own
  // comparison over the stored rows, so the assertions test the real rule.
  const comparisonOf = (visibleSpaceIds?: ReadonlySet<string>): Comparison =>
    input.liveComparison !== true
      ? input.lastVisit ?? NO_VISIT
      : sinceLastVisit(
        input.previous ?? null,
        stored.filter(item => item.archivedAt === null) as unknown as readonly BoardPriorityFields[],
        { visibleSpaceIds },
      )
  const find = (id: string): StoredRow => {
    const found = stored.find(candidate => candidate.id === id)
    if (found === undefined) throw new Error('faberloom: NO_ACCESS — the item does not exist')
    return found
  }
  const board = {
    list: vi.fn(async (_actor: unknown, filter: { readonly archived?: boolean } = {}) =>
      (filter.archived === true
        ? stored.filter(item => item.archivedAt !== null)
        : stored.filter(item => item.archivedAt === null)) as unknown as readonly FaberLoomBoardItem[]),
    get: vi.fn(async (_actor: unknown, id: string) => find(id) as unknown as FaberLoomBoardItem),
    archiveItem: vi.fn(async (_actor: unknown, id: string, reason?: string) => {
      const item = find(id)
      if (item.archivedAt === null) {
        item.archivedAt = '2026-11-27T08:00:00.000Z'
        item.archivedReason = reason ?? null
      }
      return item as unknown as FaberLoomBoardItem
    }),
    restoreItem: vi.fn(async (_actor: unknown, id: string) => {
      const item = find(id)
      item.archivedAt = null
      item.archivedReason = null
      return item as unknown as FaberLoomBoardItem
    }),
    setPriorityAdjustment: vi.fn(async () => stored[0] as unknown as FaberLoomBoardItem),
    lastVisit: vi.fn(async (_actor: unknown, options?: { readonly visibleSpaceIds?: ReadonlySet<string> }) =>
      comparisonOf(options?.visibleSpaceIds)),
    markVisit: vi.fn(async (_actor: unknown, options?: { readonly visibleSpaceIds?: ReadonlySet<string> }) =>
      comparisonOf(options?.visibleSpaceIds)),
  }
  const ctx = {
    faberloomSpaces: {
      list: vi.fn(async () => spaces.map(id => ({ id, title: `Espacio ${id}`, parentId: null }))),
      get: vi.fn(async (_actor: unknown, id: string) => ({ id, title: `Espacio ${id}`, parentId: null })),
      resolveWorkdir: vi.fn(async () => ({ kind: 'opaque', ref: 'fw_abc123' })),
      update: vi.fn(async (_actor: unknown, id: string, patch: Record<string, unknown>) => ({ id, ...patch })),
      create: vi.fn(async () => ({ id: 'sp-new' })),
      merge: vi.fn(async () => ({ id: SPACE })),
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
    companyId: COMPANY,
    readOnly: false,
  })
  return { view, board, stored }
}

describe('M05 · 2478 and 2478B keep separate identities', () => {
  it('does not collapse the two fiscal references and archives each one on its own', async () => {
    // The suffix is part of the identity: normalising must not erase the B.
    const key2478 = businessKeyOf({
      companyId: COMPANY, spaceId: SPACE, accountRef: 'Marluvas', sourceRef: 'PF 2478-2026', artifactType: 'proforma',
    })
    const key2478b = businessKeyOf({
      companyId: COMPANY, spaceId: SPACE, accountRef: 'Marluvas', sourceRef: 'PF 2478B-2026', artifactType: 'proforma',
    })
    expect(key2478).not.toBe(key2478b)

    const { view, board } = harness({
      rows: [
        row('pf-2478', { businessKey: key2478, evidence: ['PF 2478-2026'] }),
        row('pf-2478b', { businessKey: key2478b, evidence: ['PF 2478B-2026'] }),
      ],
    })

    const overview = await view.overview()
    expect(overview.board.map(entry => entry.id).sort()).toEqual(['pf-2478', 'pf-2478b'])

    // Resolving one entity never moves the sibling.
    const afterArchive = await view.boardArchiveItem('pf-2478')
    expect(afterArchive.map(entry => entry.id)).toEqual(['pf-2478b'])
    expect(afterArchive[0]?.state).toBe('PENDIENTE_CRITERIO')
    expect((await view.boardArchivedItems()).map(entry => entry.id)).toEqual(['pf-2478'])

    const afterRestore = await view.boardRestoreItem('pf-2478')
    expect(afterRestore.map(entry => entry.id).sort()).toEqual(['pf-2478', 'pf-2478b'])
    expect(board.archiveItem).toHaveBeenCalledWith(expect.objectContaining({ id: OWNER }), 'pf-2478', undefined)
  })
})

describe('M12 · the human adjustment and an incomplete order', () => {
  it('never lifts a space-less item above a critical and shows the unscored one last', async () => {
    const { view } = harness({
      rows: [
        row('critica', { severity: 'CRITICAL', createdAt: '2026-11-25T10:00:00.000Z' }),
        row('sin-espacio', { severity: 'HIGH', spaceId: null, createdAt: '2026-11-25T09:00:00.000Z' }),
        row('sin-puntaje', {
          severity: null,
          spaceId: null,
          createdAt: '2026-11-25T08:00:00.000Z',
        }),
        row('ajustada', {
          severity: 'LOW',
          createdAt: '2026-11-25T11:00:00.000Z',
          priorityAdjustment: { value: 10, reason: null, version: 2, at: '2026-11-27T12:00:00.000Z', by: OWNER },
        }),
      ],
    })

    const overview = await view.overview()
    expect(overview.board.map(entry => entry.id)).toEqual(['ajustada', 'critica', 'sin-espacio', 'sin-puntaje'])

    const byId = new Map(overview.board.map(entry => [entry.id, entry]))
    // The human value orders the card without rewriting the system calculation.
    expect(byId.get('ajustada')?.priority?.system).toBe(2)
    expect(byId.get('ajustada')?.priority?.adjustment).toMatchObject({ value: 10, version: 2 })
    expect(byId.get('ajustada')?.priority?.effective).toBe(10)

    // A missing Space is a coverage gap, not a rank above CRITICAL.
    expect(byId.get('critica')?.priority?.system).toBe(8)
    expect(byId.get('sin-espacio')?.priority?.system).toBe(6)
    expect(byId.get('sin-espacio')?.priority?.coverage.gaps).toContain('space')
    expect(byId.get('sin-espacio')?.priority?.coverage.complete).toBe(false)

    // No severity means no invented value, and the card waits after the scored.
    expect(byId.get('sin-puntaje')?.priority?.system).toBeNull()
    expect(byId.get('sin-puntaje')?.priority?.effective).toBeNull()
    expect(byId.get('sin-puntaje')?.priority?.coverage.gaps).toContain('severity')
  })
})

describe('M16 · executing states stay visible', () => {
  it('keeps iterating, window, execution pending, and unknown on the Mesa with their candidate', async () => {
    const { view } = harness({
      rows: [
        row('iterando', { state: 'ITERANDO', column: 'TU_CRITERIO' }),
        row('ventana', { state: 'DELEGADO_EN_VENTANA', column: 'EN_VENTANA' }),
        row('ejecucion', { state: 'EJECUCION_PENDIENTE', column: 'EJECUCION' }),
        row('desconocido', { state: 'DESCONOCIDO', column: 'DESCONOCIDO', pendingCandidate: { id: 'cand-1' } }),
      ],
    })

    const overview = await view.overview()
    const projected = Object.fromEntries(overview.board.map(entry => [entry.id, entry]))

    expect(projected['iterando']).toMatchObject({ state: 'ITERANDO', column: 'TU_CRITERIO', hasCandidate: false })
    expect(projected['ventana']).toMatchObject({ state: 'DELEGADO_EN_VENTANA', column: 'EN_VENTANA', hasCandidate: false })
    expect(projected['ejecucion']).toMatchObject({ state: 'EJECUCION_PENDIENTE', column: 'EJECUCION', hasCandidate: false })
    expect(projected['desconocido']).toMatchObject({ state: 'DESCONOCIDO', column: 'DESCONOCIDO', hasCandidate: true })
    // No state hides the card or its priority reading.
    for (const entry of overview.board) expect(entry.priority?.system).toBe(4)
  })
})

describe('M19 · since the last visit', () => {
  it('shows the Mesa without zeros when there is no previous visit to compare with', async () => {
    const { view } = harness({ rows: [row('nueva')], liveComparison: true, previous: null })

    const comparison = await view.boardLastVisit()
    expect(comparison.complete).toBe(false)
    expect(comparison.at).toBeNull()
    expect(comparison.counts).toBeNull()
    expect(await view.boardVisitList('new')).toEqual([])
    // The card is still there: no base means no comparison, not an empty queue.
    expect((await view.overview()).board.map(entry => entry.id)).toEqual(['nueva'])
  })

  it('lists a resolution at the source without turning it into an archive', async () => {
    const previous = visitSnapshotOf(OWNER, COMPANY, [row('aprobado')] as unknown as readonly BoardPriorityFields[], '2026-11-26T18:10:00.000Z')
    const { view } = harness({
      rows: [row('aprobado', { state: 'APROBADO' })],
      liveComparison: true,
      previous,
    })

    const comparison = await view.boardLastVisit()
    expect(comparison).toMatchObject({
      complete: true,
      resolvedIds: ['aprobado'],
      priorityChangedIds: [],
      counts: { new: 0, resolved: 1, priority: 0 },
    })

    const rows = await view.boardVisitList('resolved')
    expect(rows.map(entry => entry.id)).toEqual(['aprobado'])
    expect(rows[0]?.state).toBe('APROBADO')
    expect(rows[0]?.priority?.blocked).toBeNull()
    // Resolved at the source is not archived: the recovery list stays empty.
    expect(await view.boardArchivedItems()).toEqual([])
  })
})
