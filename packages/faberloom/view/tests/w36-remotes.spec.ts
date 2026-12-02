/**
 * W3.6 · the five remotes that let the four surfaces reach the product.
 *
 * Each remote authorizes first and names the deployment's actor, never an
 * identity the client sent; a foreign item is absent instead of empty; a
 * reminder over a moved row rejects; the batch answers one result per row and
 * counts only the rows the reader may write; and the together review carries no
 * aggregate decision anywhere.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'
const ITEM_ID = 'item-1'
const REMINDER_AT = '2026-12-03T14:00:00.000Z'

/**
 * One board item the W3.6 projections read.
 * @param id - item id.
 * @param overrides - fields this case changes.
 * @returns the item the fake board serves.
 */
function item(id: string, overrides: Partial<FaberLoomBoardItem> = {}): FaberLoomBoardItem {
  return {
    id,
    ownerId: OWNER,
    companyId: 'co-sondel',
    title: `Pedido ${id}`,
    status: 'waiting_approval',
    state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO',
    version: 1,
    rowVersion: 4,
    severity: 'HIGH',
    severitySource: 'HUMAN',
    severityConfidence: null,
    priorityAdjustment: null,
    routineId: null,
    spaceId: null,
    accountRef: 'marluvas',
    assigneeId: null,
    actionType: 'mesa.decide',
    artifactType: 'tarea',
    dueAt: null,
    reminderAt: null,
    reminderConfirmed: false,
    valueUsd: null,
    dataClass: 'N2',
    dataClassProvisional: false,
    pendingCandidate: null,
    runId: 'run-1',
    executionId: null,
    evidence: ['PF 7512-2026'],
    revisions: [{ version: 1, summary: 'lista', evidence: ['PF 7512-2026'], documentRef: null }],
    businessKey: null,
    idempotencyKey: null,
    archivedAt: null,
    archivedReason: null,
    doubts: [],
    approvedRevision: null,
    stale: false,
    staleReason: null,
    artifactHash: 'h1',
    supersedesItemId: null,
    iterationId: null,
    iterationDraftKey: null,
    fieldOrigins: [],
    events: [],
    effects: [],
    origin: null,
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
    ...overrides,
  } as unknown as FaberLoomBoardItem
}

/**
 * Boot the view over a fake board and Spaces service. Every write is a spy, so
 * the case can prove the actor the remote named and that a refusal wrote
 * nothing.
 * @param input - the items the board serves and the view's identity.
 * @returns the view and the board spies.
 */
function harness(input: {
  readonly items?: readonly FaberLoomBoardItem[]
  readonly readOnly?: boolean
  readonly spaces?: readonly { id: string; title: string; sources?: readonly { kind: string; id: string }[] }[]
} = {}) {
  const items = input.items ?? [item(ITEM_ID)]
  const list = vi.fn(async (_actor: unknown) => items)
  const setReminder = vi.fn(async (_actor: unknown, id: string, at: string | null) => {
    const found = items.find(candidate => candidate.id === id)
    if (found === undefined) throw new Error('faberloom: NO_ACCESS — the item is not this reader\'s')
    return item(id, { reminderAt: at, reminderConfirmed: at !== null, rowVersion: found.rowVersion + 1 })
  })
  const assignWorkspaceBatch = vi.fn(async (_actor: unknown) => ({
    rows: [
      { id: ITEM_ID, spaceId: 'sp-marluvas', status: 'applied', block: null, item: item(ITEM_ID, { spaceId: 'sp-marluvas' }), rowVersion: 5 },
      {
        id: 'item-2',
        spaceId: 'sp-tecmater',
        status: 'conflict',
        block: { code: 'SPACE_SIGNAL_CONFLICT', lock: true, reason: 'Señal contradictoria: el pedido llega con marluvas y el espacio sirve tecmater.' },
        item: null,
        rowVersion: null,
      },
      {
        id: 'item-3',
        spaceId: 'sp-marluvas',
        status: 'denied',
        block: { code: 'ROW_NOT_VISIBLE', lock: true, reason: 'El pedido no está entre los que podés confirmar.' },
        item: null,
        rowVersion: null,
      },
    ],
    applied: 1,
    conflicted: 1,
    blocked: 0,
    stale: 0,
  }))
  const reviewTogether = vi.fn(async (_actor: unknown, ids: readonly string[]) => ({
    title: 'Revisar juntos',
    note: 'Resultado por fila, sin Aprobar todo',
    summary: { approved: 0, pending: 0, toReview: 1, blocked: ids.includes('ajeno') ? 1 : 0 },
    rows: ids.map(id => id === 'ajeno'
      ? {
        id,
        title: id,
        state: 'blocked',
        block: { code: 'ROW_NOT_VISIBLE', lock: true, reason: 'El pedido no está entre los que podés revisar.' },
        warning: null,
        decision: 'skip',
        expected: null,
        gestures: 1,
      }
      : {
        id,
        title: `Pedido ${id}`,
        state: 'ready',
        block: null,
        warning: null,
        decision: 'allow',
        expected: { rowVersion: 4, artifactVersion: 1, artifactHash: 'h1' },
        gestures: 1,
      }),
    gestures: ids.length,
  }))
  const decideReviewRow = vi.fn(async (_actor: unknown, id: string, decision: { decision: 'approve' | 'skip' }) => ({
    id,
    decision: decision.decision === 'approve' ? 'approved' : 'skipped',
    item: item(id, { state: 'APROBADO', version: 2 }),
    recordedAt: '2026-12-02T12:00:00.000Z',
    warningConfirmed: false,
  }))
  const board = {
    list,
    getEditDraft: vi.fn(async () => undefined),
    transferredDrafts: vi.fn(async () => []),
    checkStatus: vi.fn(() => []),
    runChecks: vi.fn(async () => ({ checks: [], missing: [] })),
    setReminder,
    assignWorkspaceBatch,
    reviewTogether,
    decideReviewRow,
  }
  const spaces = input.spaces ?? [
    { id: 'sp-marluvas', title: 'Marluvas', sources: [{ kind: 'mwt-client', id: 'marluvas' }] },
    { id: 'sp-paso-firme', title: 'Paso Firme', sources: [] },
  ]
  const ctx = {
    faberloomSpaces: {
      list: vi.fn(async () => spaces.map(space => ({ ...space, parentId: null }))),
    },
    faberloomAgents: { listAgents: vi.fn(async () => []) },
    faberloomRoutines: { listRoutines: vi.fn(async () => []) },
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
  return { view, board, items, spaces }
}

describe('W3.6 · recordatorio', () => {
  it('saves with the deployment actor and answers the committed version', async () => {
    const { view, board, items } = harness()
    const saved = await view.boardSetReminder(items[0]?.id ?? ITEM_ID, REMINDER_AT, 4)

    expect(board.setReminder).toHaveBeenCalledTimes(1)
    // The actor is the deployment's identity; nothing in the call came from the client.
    expect(board.setReminder.mock.calls[0]?.[0]).toMatchObject({ id: OWNER, companyId: 'co-sondel' })
    expect(board.setReminder.mock.calls[0]?.slice(1)).toEqual([ITEM_ID, REMINDER_AT, 4])
    expect(saved).toEqual({ at: REMINDER_AT, version: 5, confirmed: true })
  })

  it('projects the stored reminder and its confirmation in the detail', async () => {
    const { view } = harness({
      items: [item(ITEM_ID, { reminderAt: REMINDER_AT, reminderConfirmed: true })],
    })
    const detail = await view.boardDetail(ITEM_ID)
    expect(detail?.reminderAt).toBe(REMINDER_AT)
    expect(detail?.reminderConfirmed).toBe(true)
  })

  it('rejects a moved row and never overwrites the newer instant', async () => {
    const { view, board } = harness()
    board.setReminder.mockRejectedValueOnce(new Error('faberloom: STALE_ROW — the row moved'))

    await expect(view.boardSetReminder(ITEM_ID, REMINDER_AT, 3)).rejects.toThrow(/STALE_ROW/u)
    expect(board.setReminder).toHaveBeenCalledWith(expect.anything(), ITEM_ID, REMINDER_AT, 3)
  })

  it('leaves a foreign item absent from the detail and refuses its reminder', async () => {
    const { view, board } = harness({
      items: [],
    })
    board.setReminder.mockRejectedValueOnce(new Error('faberloom: NO_ACCESS — the item is not this reader\'s'))

    expect(await view.boardDetail('ajeno')).toBeUndefined()
    await expect(view.boardSetReminder('ajeno', REMINDER_AT, 1)).rejects.toThrow(/NO_ACCESS/u)
  })

  it('refuses a read-only identity before the board is touched', async () => {
    const { view, board } = harness({ readOnly: true })
    await expect(view.boardSetReminder(ITEM_ID, REMINDER_AT, 4)).rejects.toThrow(/read-only/u)
    expect(board.setReminder).not.toHaveBeenCalled()
  })
})

describe('W3.6 · lote de espacios', () => {
  it('answers one result per row and counts only the visible ones', async () => {
    const { view, board } = harness()
    const result = await view.boardAssignWorkspaceBatch([
      { id: ITEM_ID, spaceId: 'sp-marluvas', expectedVersion: 4 },
      { id: 'item-2', spaceId: 'sp-tecmater', expectedVersion: 7 },
      { id: 'item-3', spaceId: 'sp-marluvas', expectedVersion: 2 },
    ])

    expect(board.assignWorkspaceBatch.mock.calls[0]?.[0]).toMatchObject({ id: OWNER })
    expect(result.rows.map(row => row.status)).toEqual(['applied', 'conflict', 'denied'])
    // The single-row item the batch wrote travels without the board's whole item.
    expect(result.rows[0]).not.toHaveProperty('item')
    expect(result.rows[1]?.block).toMatchObject({ code: 'SPACE_SIGNAL_CONFLICT', lock: true })
    // A denied row is listed and counted nowhere: 1 applied + 1 conflicted of 3.
    expect({ applied: result.applied, conflicted: result.conflicted, blocked: result.blocked, stale: result.stale })
      .toEqual({ applied: 1, conflicted: 1, blocked: 0, stale: 0 })
  })

  it('refuses a read-only identity before the batch runs', async () => {
    const { view, board } = harness({ readOnly: true })
    await expect(view.boardAssignWorkspaceBatch([
      { id: ITEM_ID, spaceId: 'sp-marluvas', expectedVersion: 4 },
    ])).rejects.toThrow(/read-only/u)
    expect(board.assignWorkspaceBatch).not.toHaveBeenCalled()
  })
})

describe('W3.6 · filas sin espacio', () => {
  it('lists the rows without a Space with their signal and the destinations they may join', async () => {
    const { view, board } = harness({
      items: [
        item('sin-espacio', { accountRef: 'marluvas' }),
        item('con-espacio', { spaceId: 'sp-marluvas' }),
        item('archivado', { archivedAt: '2026-11-30T00:00:00.000Z' }),
        item('conversacion', { runId: null, revisions: [{ version: 1, summary: '', evidence: ['conversacion:x'], documentRef: null }] as never }),
      ],
    })
    const projection = await view.boardSpaceLessRows()

    // The read is scoped by the deployment's actor, not by a client argument.
    expect(board.list.mock.calls[0]?.[0]).toMatchObject({ id: OWNER, companyId: 'co-sondel' })
    expect(projection.rows).toEqual([
      { id: 'sin-espacio', title: 'Pedido sin-espacio', signal: 'marluvas', rowVersion: 4 },
    ])
    expect(projection.destinations).toEqual([
      { id: 'sp-marluvas', title: 'Marluvas', signals: ['marluvas'] },
      { id: 'sp-paso-firme', title: 'Paso Firme', signals: [] },
    ])
  })
})

describe('W3.6 · revisión conjunta', () => {
  it('projects one row per selected item with no aggregate decision', async () => {
    const { view, board } = harness()
    const model = await view.boardReviewTogether([ITEM_ID, 'ajeno'])

    expect(board.reviewTogether.mock.calls[0]?.[0]).toMatchObject({ id: OWNER })
    expect(model.rows.map(row => row.state)).toEqual(['ready', 'blocked'])
    // The row names where the order lives from the item's own account.
    expect(model.rows[0]).toMatchObject({ where: 'marluvas', version: 'v1' })
    // The foreign row keeps its place, blocked, and names no version to approve.
    expect(model.rows[1]).toMatchObject({ state: 'blocked', expected: null })
    // Nothing anywhere offers to decide the selection at once.
    expect(Object.keys(model).filter(name => /approveall|approveAll/u.test(name))).toEqual([])
    expect(JSON.stringify(model)).not.toMatch(/approveall/iu)
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(view)).filter(name => /approveall/iu.test(name))).toEqual([])
  })

  it('decides one row and leaves its siblings alone', async () => {
    const { view, board } = harness()
    const decided = await view.boardDecideReviewRow(ITEM_ID, { decision: 'approve', confirmWarning: true })

    expect(board.decideReviewRow).toHaveBeenCalledTimes(1)
    expect(board.decideReviewRow.mock.calls[0]?.[1]).toBe(ITEM_ID)
    expect(decided).toMatchObject({ id: ITEM_ID, decision: 'approved', version: 'v2' })
  })

  it('records a skip without a version', async () => {
    const { view } = harness()
    const decided = await view.boardDecideReviewRow(ITEM_ID, { decision: 'skip' })
    expect(decided).toMatchObject({ decision: 'skipped', version: null })
  })

  it('refuses a read-only identity before the decision runs', async () => {
    const { view, board } = harness({ readOnly: true })
    await expect(view.boardDecideReviewRow(ITEM_ID, { decision: 'approve' })).rejects.toThrow(/read-only/u)
    expect(board.decideReviewRow).not.toHaveBeenCalled()
  })
})
