/**
 * A serious incident suspends the work once and leaves one notice that offers
 * only "Ver qué pasó". Repeating the incident key returns the same suspension
 * and the same unread notice; a new key is a new incident. Suspension archives
 * nothing: the item stays in the board.
 */
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import type { BoardActor, BoardWriter, FaberLoomBoardItemId } from '@deepseek-ai/dsh-faberloom-board'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomNotices from '../../notices/src/index.ts'
import { FaberLoomViewService } from '../src/index.ts'
import { suspendForIncident } from '../src/incident.ts'
import type { IncidentBoardItem } from '../src/incident.ts'

const OWNER = 'alvaro@muitowork.com'
const ITEM = 'item-1' as FaberLoomBoardItemId
const SECOND_ITEM = 'item-2' as FaberLoomBoardItemId
const FIRST_KEY = 'incident:2026-11-30:authority'
const SECOND_KEY = 'incident:2026-11-30:balance'
const REASON = 'la verificación de autoridad falló dos veces'
const STAMP = '2026-11-30T10:00:00.000Z'

/** One item the board double keeps, so the spec can prove suspension keeps it. */
interface FakeItem {
  readonly id: string
  readonly ownerId: string
  state: string
  suspendedAt: string | null
  incidentKey: string | null
}

/** Boot the notices service over in-memory storage. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomNotices)
  return { notices: ctx.faberloomNotices }
}

/** Board double that records one suspension per incident key and keeps every item. */
function boardDouble() {
  const items = new Map<string, FakeItem>([[
    ITEM,
    { id: ITEM, ownerId: OWNER, state: 'PENDIENTE_CRITERIO', suspendedAt: null, incidentKey: null },
  ], [
    SECOND_ITEM,
    { id: SECOND_ITEM, ownerId: OWNER, state: 'PENDIENTE_CRITERIO', suspendedAt: null, incidentKey: null },
  ]])
  const suspensions: { readonly key: string; readonly at: string }[] = []
  const history = new Map<string, string[]>()
  const get = vi.fn(async (_actor: BoardActor, id: FaberLoomBoardItemId): Promise<IncidentBoardItem> => {
    const item = items.get(id)
    if (item === undefined) throw new Error('board item missing')
    return { state: item.state, incidentKey: item.incidentKey, ownerId: item.ownerId }
  })
  const suspendForIncident = vi.fn(async (
    _writer: BoardWriter,
    id: FaberLoomBoardItemId,
    incidentKey: string,
    _reason: string,
  ): Promise<IncidentBoardItem> => {
    const current = items.get(id)
    if (current === undefined) throw new Error('board item missing')
    if (!(current.state === 'SUSPENDIDO' && current.incidentKey === incidentKey)
      && !(current.state === 'SUSPENDIDO' && (history.get(id) ?? []).includes(incidentKey))) {
      suspensions.push({ key: `${id}\u0000${incidentKey}`, at: STAMP })
      items.set(id, { ...current, state: 'SUSPENDIDO', suspendedAt: STAMP, incidentKey })
      history.set(id, [...history.get(id) ?? [], incidentKey])
    }
    const next = items.get(id)
    if (next === undefined) throw new Error('board item missing')
    return { state: next.state, incidentKey: next.incidentKey, ownerId: next.ownerId }
  })
  const releaseIncident = vi.fn(async (_writer: BoardWriter, id: FaberLoomBoardItemId): Promise<void> => {
    const current = items.get(id)
    if (current === undefined) throw new Error('board item missing')
    items.set(id, { ...current, state: 'PENDIENTE_CRITERIO', suspendedAt: null, incidentKey: null })
  })
  return { get, suspendForIncident, releaseIncident, items, suspensions }
}

describe('suspendForIncident', () => {
  it('suspends once and raises one notice for a repeated incident key', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    const first = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    const second = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)

    expect(first.suspensionIsNew).toBe(true)
    expect(second.suspensionIsNew).toBe(false)
    expect(board.suspensions).toHaveLength(1)
    expect(board.suspendForIncident).toHaveBeenCalledTimes(2)
    if (first.notice === null || second.notice === null) throw new Error('expected notices')
    expect(second.notice.id).toBe(first.notice.id)
    expect(await notices.list(OWNER)).toHaveLength(1)
  })

  it('raises a second notice for a different incident key', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    const first = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    const second = await suspendForIncident(board, notices, OWNER, ITEM, SECOND_KEY, REASON)

    expect(second.suspensionIsNew).toBe(true)
    if (first.notice === null || second.notice === null) throw new Error('expected notices')
    expect(second.notice.id).not.toBe(first.notice.id)
    expect(board.suspensions).toHaveLength(2)
    expect(await notices.list(OWNER)).toHaveLength(2)
  })

  it('raises one notice per item for the same incident key', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    const first = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    const second = await suspendForIncident(board, notices, OWNER, SECOND_ITEM, FIRST_KEY, REASON)

    if (first.notice === null || second.notice === null) throw new Error('expected notices')
    expect(second.notice.id).not.toBe(first.notice.id)
    expect(first.notice.itemId).toBe(ITEM)
    expect(second.notice.itemId).toBe(SECOND_ITEM)
    expect(await notices.list(OWNER)).toHaveLength(2)
  })

  it('re-suspends after a release and ignores an older key while another incident is active', async () => {
    const { notices } = await harness()
    const board = boardDouble()
    const first = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    expect(first.notice).not.toBeNull()
    if (first.notice !== null) await notices.markRead(OWNER, first.notice.id)
    const released = board.items.get(ITEM)
    if (released === undefined) throw new Error('missing item')
    board.items.set(ITEM, { ...released, state: 'PENDIENTE_CRITERIO', incidentKey: null, suspendedAt: null })

    // A key whose item is live again is a real incident and suspends it; the
    // notice is new because the previous one was read.
    const again = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    expect(again.suspensionIsNew).toBe(true)
    expect(again.notice).not.toBeNull()

    // When the item is already suspended by another key, an old key writes
    // nothing and must not raise a notice.
    const other = await suspendForIncident(board, notices, OWNER, ITEM, SECOND_KEY, REASON)
    expect(other.notice).not.toBeNull()
    if (other.notice !== null) await notices.markRead(OWNER, other.notice.id)
    const stale = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    expect(stale.suspensionIsNew).toBe(false)
    expect(stale.notice).toBeNull()
  })

  it('attributes the notice to the item owner, not to the actor who suspended it', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    await suspendForIncident(board, notices, 'admin@muitowork.com', ITEM, FIRST_KEY, REASON)

    expect(await notices.list(OWNER)).toHaveLength(1)
    expect(await notices.list('admin@muitowork.com')).toEqual([])
  })

  it('offers only view-details on the incident notice', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    const { notice } = await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    if (notice === null) throw new Error('expected an incident notice')

    expect(notice.kind).toBe('incident')
    expect(notice.incidentKey).toBe(FIRST_KEY)
    expect(notice.itemId).toBe(ITEM)
    expect(notice.body).toBe(REASON)
    expect(notice.actions).toEqual([{ id: 'view-details', label: 'Ver qué pasó' }])
    expect(notice.actions.map(action => action.id)).toEqual(['view-details'])
    expect(JSON.stringify(notice).toLowerCase()).not.toContain('contain')
  })

  it('keeps the suspended item in the board', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)
    await suspendForIncident(board, notices, OWNER, ITEM, FIRST_KEY, REASON)

    const item = board.items.get(ITEM)
    expect(item).toBeDefined()
    expect(item?.state).toBe('SUSPENDIDO')
    expect(item?.suspendedAt).toBe(STAMP)
    expect(item?.incidentKey).toBe(FIRST_KEY)
  })

  it('rejects an incident with no key before suspending or writing', async () => {
    const { notices } = await harness()
    const board = boardDouble()

    await expect(suspendForIncident(board, notices, OWNER, ITEM, '   ', REASON))
      .rejects.toThrow(/incident key/u)
    expect(board.get).not.toHaveBeenCalled()
    expect(board.suspendForIncident).not.toHaveBeenCalled()
    expect(await notices.list(OWNER)).toEqual([])
  })

  it('wires the suspension and the incident notices through the view', async () => {
    const { notices } = await harness()
    const board = boardDouble()
    const ledger = { list: async () => [], aggregates: async () => [] }
    const ctx = {
      faberloomBoard: { ...board, operationLedger: async () => ledger },
      faberloomNotices: notices,
      provide: () => {},
      reflect: { provide: () => {} },
      effect: (run: () => unknown) => { run(); return () => {} },
      on: () => () => {},
      logger: { warn: () => {}, info: () => {} },
      get: (name: string) => name === 'faberloomNotices' ? notices : undefined,
    } as unknown as Context
    const view = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })

    const first = await view.boardSuspendForIncident(ITEM, FIRST_KEY, REASON)
    if (first.notice === null) throw new Error('expected an incident notice')
    expect(first.notice.actions.map(action => action.id)).toEqual(['view-details'])
    expect((await view.boardIncidentNotices()).map(notice => notice.id)).toEqual([first.notice.id])

    const second = await view.boardSuspendForIncident(ITEM, FIRST_KEY, REASON)
    if (second.notice === null) throw new Error('expected the reused notice')
    expect(second.notice.id).toBe(first.notice.id)
    expect(await view.boardIncidentNotices()).toHaveLength(1)

    await view.boardReleaseIncident(ITEM)
    expect(await view.boardIncidentNotices()).toEqual([])
  })
})
