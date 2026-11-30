/**
 * W1.6 · archiving hides a card and keeps the work recoverable. Discarding
 * keeps its own decision state and never deletes; neither path accepts a
 * read-only identity or an item the caller does not own.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'owner@muitowork.com'

/** One board row as the fake board stores it, carrying every field the view reads. */
interface FakeItem {
  id: string
  ownerId: string
  title: string
  status: string
  state: string
  column: string
  rowVersion: number
  severity: string | null
  routineId: string | null
  spaceId: string | null
  accountRef: string | null
  assigneeId: string | null
  actionType: string
  artifactType: string
  dueAt: string | null
  valueUsd: number | null
  dataClass: string
  pendingCandidate: unknown
  runId: string | null
  executionId: string | null
  evidence: string[]
  revisions: { evidence: string[] }[]
  businessKey: string | null
  idempotencyKey: string | null
  createdAt: string
  updatedAt: string
  archivedAt: string | null
  archivedReason: string | null
}

/** One stored row, with the test's overrides. */
function item(id: string, overrides: Partial<FakeItem> = {}): FakeItem {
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
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    archivedAt: null,
    archivedReason: null,
    ...overrides,
  }
}

/** Boot the view over a fake board that stores its rows and archives in place. */
function harness(options: { readOnly?: boolean; items?: FakeItem[]; spaces?: readonly string[] } = {}) {
  const stored = options.items ?? []
  const spaceIds = options.spaces ?? ['sp-1']
  const find = (id: string): FakeItem => {
    const found = stored.find(candidate => candidate.id === id)
    if (found === undefined) throw new Error('faberloom: NO_ACCESS — the item does not exist')
    return found
  }
  const board = {
    list: vi.fn(async (_actor: unknown, filter: { archived?: boolean } = {}) =>
      stored.filter(row => (row.archivedAt !== null) === (filter.archived === true))),
    get: vi.fn(async (actor: { id: string }, id: string) => {
      const row = find(id)
      if (row.ownerId !== actor.id) throw new Error('faberloom: NO_ACCESS — the item belongs to another identity')
      return row
    }),
    archiveItem: vi.fn(async (_writer: unknown, id: string, reason?: string) => {
      const row = find(id)
      if (row.archivedAt === null) {
        row.archivedAt = '2026-11-02T10:00:00.000Z'
        row.archivedReason = reason ?? null
      }
      return row
    }),
    restoreItem: vi.fn(async (_writer: unknown, id: string) => {
      const row = find(id)
      row.archivedAt = null
      row.archivedReason = null
      return row
    }),
    discard: vi.fn(async (_actor: unknown, id: string) => ({ id, state: 'DESCARTADO' })),
    getEditDraft: vi.fn(async () => null),
    transferredDrafts: vi.fn(async () => []),
    remove: vi.fn(async () => {
      throw new Error('faberloom: remove must not run — archiving keeps the work')
    }),
  }
  const spaces = {
    list: vi.fn(async () => spaceIds.map(id => ({ id, title: `Espacio ${id}`, parentId: null }))),
    get: vi.fn(async (_actor: unknown, id: string) => ({ id, title: `Espacio ${id}`, parentId: null })),
    resolveWorkdir: vi.fn(async () => ({ kind: 'opaque', ref: 'fw_abc123' })),
    update: vi.fn(async (_actor: unknown, id: string, patch: Record<string, unknown>) => ({ id, ...patch })),
    create: vi.fn(async (_actor: unknown, input: Record<string, unknown>) => ({ id: 'sp-new', ...input })),
    merge: vi.fn(async () => ({ id: 'sp-1' })),
  }
  const ctx = {
    faberloomSpaces: spaces,
    faberloomAgents: {
      listAgents: vi.fn(async () => []),
      updateAgent: vi.fn(async () => ({})),
    },
    faberloomRoutines: {
      listRoutines: vi.fn(async () => []),
      getRoutine: vi.fn(async () => undefined),
      updateRoutine: vi.fn(async () => ({})),
      createRoutine: vi.fn(async () => ({})),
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
  const view = new FaberLoomViewService(ctx, {
    ownerId: OWNER,
    role: 'admin',
    readOnly: options.readOnly === true,
  })
  return { view, board, spaces, stored }
}

describe('W1.6 archiving keeps the work recoverable', () => {
  it('archives a card off the Mesa and restores it back', async () => {
    const { view, board, stored } = harness({ items: [item('item-1')] })
    expect((await view.overview()).board.map(row => row.id)).toEqual(['item-1'])

    const archived = await view.boardArchiveItem('item-1', '  cargado dos veces  ')
    expect(archived).toEqual([])
    expect(board.archiveItem).toHaveBeenCalledWith(expect.objectContaining({ id: OWNER }), 'item-1', 'cargado dos veces')
    expect(board.get).toHaveBeenCalledWith(expect.objectContaining({ id: OWNER }), 'item-1')
    expect(board.remove).not.toHaveBeenCalled()
    // The row keeps its work: archiving writes the flag, not a deletion.
    expect(stored[0]?.revisions).toEqual([{ evidence: ['PF 2520-2026'] }])

    expect((await view.boardArchivedItems()).map(row => row.id)).toEqual(['item-1'])

    const restored = await view.boardRestoreItem('item-1')
    expect(restored.map(row => row.id)).toEqual(['item-1'])
    expect(board.restoreItem).toHaveBeenCalledWith(expect.objectContaining({ id: OWNER }), 'item-1')
    expect((await view.boardArchivedItems()).map(row => row.id)).toEqual([])
  })

  it('keeps discard as a decision and archive as the recoverable action', async () => {
    const { view, board } = harness({ items: [item('item-1')] })
    const detail = vi.spyOn(view as unknown as { boardDetail: (id: string) => Promise<unknown> }, 'boardDetail')
      .mockResolvedValue(undefined)

    const result = await view.boardDiscard('item-1', {
      expectedRowVersion: 4,
      reason: 'ERROR_ORIGEN',
      note: 'el correo traía otra OC',
    })

    expect(result).toBeUndefined()
    expect(detail).toHaveBeenCalledWith('item-1')
    expect(board.discard).toHaveBeenCalledWith(
      expect.objectContaining({ id: OWNER }),
      'item-1',
      expect.objectContaining({ expectedRowVersion: 4, reason: 'ERROR_ORIGEN', note: 'el correo traía otra OC' }),
    )
    expect(board.archiveItem).not.toHaveBeenCalled()
    expect(board.remove).not.toHaveBeenCalled()
  })

  it('refuses every archive path for a read-only identity', async () => {
    const { view, board } = harness({ readOnly: true, items: [item('item-1')] })

    await expect(view.boardArchiveItem('item-1')).rejects.toThrow('read-only')
    await expect(view.boardRestoreItem('item-1')).rejects.toThrow('read-only')
    await expect(view.boardDiscard('item-1', { expectedRowVersion: 1, reason: 'ERROR_ORIGEN' }))
      .rejects.toThrow('read-only')
    expect(board.archiveItem).not.toHaveBeenCalled()
    expect(board.restoreItem).not.toHaveBeenCalled()
    expect(board.discard).not.toHaveBeenCalled()
  })

  it('denies archiving and restoring an item owned by another identity', async () => {
    const { view, board } = harness({ items: [item('ajeno', { ownerId: 'otro@sondelsa.com' })] })

    await expect(view.boardArchiveItem('ajeno')).rejects.toThrow('NO_ACCESS')
    await expect(view.boardRestoreItem('ajeno')).rejects.toThrow('NO_ACCESS')
    expect(board.archiveItem).not.toHaveBeenCalled()
    expect(board.restoreItem).not.toHaveBeenCalled()
  })
})
