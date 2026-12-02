/**
 * W1.6 · the Mesa shows one card per work. Rows that share a business key — or
 * an idempotency key when they carry no business key — collapse to the newest
 * live row, an archived row never takes the card, a row without a Space stays
 * marked «por confirmar», and a row from another Space does not travel.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'
import { mesaCards } from '../src/mesa.ts'

const OWNER = 'owner@muitowork.com'

/**
 * One board row carrying every field the Mesa projection reads. The cast keeps
 * the helper from restating the board's whole item type, which grows by wave.
 * @param id - item id.
 * @param overrides - fields this case changes.
 * @returns the row the read model consumes.
 */
function row(id: string, overrides: Partial<FaberLoomBoardItem> = {}): FaberLoomBoardItem {
  return {
    id,
    ownerId: OWNER,
    title: `Trabajo ${id}`,
    status: 'waiting_approval',
    state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO',
    rowVersion: 1,
    severity: 'MEDIUM',
    routineId: null,
    spaceId: 'sp-1',
    accountRef: 'Eguisa',
    assigneeId: null,
    actionType: 'proforma',
    artifactType: 'proforma',
    dueAt: null,
    valueUsd: 100,
    dataClass: 'N2',
    pendingCandidate: null,
    runId: 'run-1',
    executionId: null,
    evidence: ['PF 2520-2026'],
    revisions: [{ evidence: ['PF 2520-2026'] }],
    businessKey: null,
    idempotencyKey: null,
    archivedAt: null,
    archivedReason: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  } as unknown as FaberLoomBoardItem
}

const SPACES = new Set(['sp-1'])

describe('W1.6 Mesa deduplication', () => {
  it('collapses two rows that share a business key into the newest card', () => {
    const cards = mesaCards([
      row('viejo', { businessKey: 'OC-505288', createdAt: '2026-11-01T10:00:00.000Z' }),
      row('nuevo', { businessKey: 'OC-505288', createdAt: '2026-11-02T10:00:00.000Z' }),
    ], SPACES)

    expect(cards.map(card => card.item.id)).toEqual(['nuevo'])
  })

  it('keeps two cards for the same business key when they belong to different Spaces', () => {
    const cards = mesaCards([
      row('uno', { businessKey: 'OC-505288', spaceId: 'sp-1' }),
      row('dos', { businessKey: 'OC-505288', spaceId: 'sp-2' }),
    ], new Set(['sp-1', 'sp-2']))

    expect(cards.map(card => card.item.id).sort()).toEqual(['dos', 'uno'])
  })

  it('keeps two cards for the same business key in different companies', () => {
    const cards = mesaCards([
      row('uno', { businessKey: 'OC-505288', spaceId: null, companyId: 'co-1' }),
      row('dos', { businessKey: 'OC-505288', spaceId: null, companyId: 'co-2' }),
    ], SPACES)

    expect(cards.map(card => card.item.id).sort()).toEqual(['dos', 'uno'])
  })

  it('never lets an archived row take the card from a live duplicate', () => {
    const cards = mesaCards([
      row('vivo', { businessKey: 'OC-505288', createdAt: '2026-11-01T10:00:00.000Z' }),
      row('archivado', {
        businessKey: 'OC-505288',
        createdAt: '2026-11-02T10:00:00.000Z',
        archivedAt: '2026-11-03T10:00:00.000Z',
      }),
    ], SPACES)

    expect(cards.map(card => card.item.id)).toEqual(['vivo'])
  })

  it('shows no card for a work whose only row is archived', () => {
    const cards = mesaCards([
      row('archivado', { archivedAt: '2026-11-03T10:00:00.000Z' }),
    ], SPACES)

    expect(cards).toEqual([])
  })

  it('marks a row without a Space as pending confirmation and keeps it', () => {
    const cards = mesaCards([
      row('sin-espacio', { spaceId: null }),
      row('con-espacio', { spaceId: 'sp-1' }),
    ], SPACES)

    expect(cards.map(card => [card.item.id, card.spacePending])).toEqual([
      ['sin-espacio', true],
      ['con-espacio', false],
    ])
  })

  it('drops a row whose Space is not among the reader Spaces', () => {
    const cards = mesaCards([
      row('propio', { spaceId: 'sp-1' }),
      row('ajeno', { spaceId: 'sp-2' }),
    ], SPACES)

    expect(cards.map(card => card.item.id)).toEqual(['propio'])
  })

  it('falls back to the idempotency key when the row carries no business key', () => {
    const cards = mesaCards([
      row('paso-1', { idempotencyKey: 'run-1:paso-1', createdAt: '2026-11-01T10:00:00.000Z' }),
      row('paso-1-repetido', { idempotencyKey: 'run-1:paso-1', createdAt: '2026-11-02T10:00:00.000Z' }),
      row('otro-trabajo', { idempotencyKey: 'run-1:paso-2' }),
    ], SPACES)

    expect(cards.map(card => card.item.id)).toEqual(['paso-1-repetido', 'otro-trabajo'])
  })

  it('treats two rows without any key as two works and keeps the queue order', () => {
    const cards = mesaCards([
      row('a', { createdAt: '2026-11-03T10:00:00.000Z' }),
      row('b', { businessKey: 'OC-1', createdAt: '2026-11-04T10:00:00.000Z' }),
      row('b-repetido', { businessKey: 'OC-1', createdAt: '2026-11-05T10:00:00.000Z' }),
    ], SPACES)

    expect(cards.map(card => card.item.id)).toEqual(['a', 'b-repetido'])
  })
})

/** Boot the view over a fake board that returns the rows in stored order. */
function harness(rows: readonly FaberLoomBoardItem[], spaces: readonly string[] = ['sp-1']) {
  const board = {
    list: vi.fn(async () => [...rows]),
    get: vi.fn(async () => rows[0]),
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
    logger: { warn: vi.fn(), info: vi.fn() },
    get: () => undefined,
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
}

describe('W1.6 overview serves the deduplicated Mesa', () => {
  it('serves one row per work, marks the Space-less one, and drops the foreign one', async () => {
    const view = harness([
      row('viejo', { businessKey: 'OC-505288', createdAt: '2026-11-01T10:00:00.000Z' }),
      row('nuevo', { businessKey: 'OC-505288', createdAt: '2026-11-02T10:00:00.000Z' }),
      row('sin-espacio', { spaceId: null }),
      row('ajeno', { spaceId: 'sp-2' }),
    ])

    const overview = await view.overview()

    expect(overview.board.map(card => [card.id, card.spacePending])).toEqual([
      // A Space-less item ranks above any severity (priorityRank 5, M03), so the
      // row that still needs routing leads the queue.
      ['sin-espacio', true],
      ['nuevo', false],
    ])
  })

  it('keeps a suspended item on the Mesa with its state visible', async () => {
    const view = harness([row('suspendido', { state: 'SUSPENDIDO' })])
    const overview = await view.overview()
    expect(overview.board.map(card => [card.id, card.state])).toEqual([['suspendido', 'SUSPENDIDO']])
  })
})
