/**
 * W3.6 / F18 · confirming Spaces in a together review.
 *
 * The batch answers one result per row — applied, conflict, blocked, stale, or
 * denied — and never one global boolean. A row whose signal contradicts the
 * destination is blocked with both signals named while the rest continue; a
 * foreign row is denied and stays out of every count; each row checks its own
 * version. Applying a row writes its Space and creates no rule.
 */
import { describe, expect, it } from 'vitest'
import {
  ACTOR_A,
  ACTOR_B,
  bootBoard,
  seedSpace,
  spaceActor,
  type BoardHarness,
} from './helpers/harness.ts'
import type { FaberLoomBoardItem } from '../src/types.ts'
import type { FaberLoomSpaceId } from '../../spaces/src/types.ts'

let counter = 0

/** Create one order that names the client it belongs to. */
async function order(
  harness: BoardHarness,
  accountRef: string | null,
  actor = ACTOR_A,
): Promise<FaberLoomBoardItem> {
  counter += 1
  return await harness.board.create(actor, {
    title: `Pedido ${counter}`,
    summary: `Pedido ${counter} sin espacio`,
    evidence: [`oc:${1000 + counter}`],
    artifactType: 'tarea',
    ...accountRef === null ? {} : { accountRef },
  })
}

/** The Space assignments one item records. */
function assignEvents(item: FaberLoomBoardItem) {
  return item.events.filter(event => event.command === 'assign_workspace')
}

describe('W3.6 · F18 confirmar espacios en lote', () => {
  it('applies ten rows with one result per row and no global boolean', async () => {
    const harness = await bootBoard()
    const destination = await seedSpace(harness, ACTOR_A, 'Sin señal')
    const items: FaberLoomBoardItem[] = []
    for (let index = 0; index < 10; index += 1) items.push(await order(harness, null))
    const rows = items.map(item => ({ id: item.id, spaceId: destination, expectedVersion: item.rowVersion }))

    const result = await harness.board.assignWorkspaceBatch(ACTOR_A, rows)

    expect(result.rows).toHaveLength(10)
    expect(result.applied).toBe(10)
    expect(result.conflicted).toBe(0)
    expect(result.blocked).toBe(0)
    expect(result.stale).toBe(0)
    expect(result).not.toHaveProperty('ok')
    for (const [index, row] of result.rows.entries()) {
      expect(row).toMatchObject({ id: items[index]?.id, spaceId: destination, status: 'applied', block: null })
      expect(row.item?.spaceId).toBe(destination)
      expect(await harness.board.get(ACTOR_A, items[index]!.id)).toMatchObject({ spaceId: destination, state: 'PENDIENTE_CRITERIO' })
    }
  })

  it('blocks the row whose signal contradicts the destination and applies the rest', async () => {
    const harness = await bootBoard()
    const tecmater = await seedSpace(harness, ACTOR_A, 'Tecmater', ['tecmater'])
    const marluvas = await order(harness, 'marluvas')
    const compatible = await order(harness, 'tecmater')

    const result = await harness.board.assignWorkspaceBatch(ACTOR_A, [
      { id: marluvas.id, spaceId: tecmater, expectedVersion: marluvas.rowVersion },
      { id: compatible.id, spaceId: tecmater, expectedVersion: compatible.rowVersion },
    ])

    const [blockedRow, appliedRow] = result.rows
    expect(blockedRow).toMatchObject({ id: marluvas.id, status: 'conflict' })
    expect(blockedRow?.block).toMatchObject({ code: 'SPACE_SIGNAL_CONFLICT', lock: true })
    expect(blockedRow?.block?.reason).toContain('marluvas')
    expect(blockedRow?.block?.reason).toContain('tecmater')
    expect(blockedRow?.item).toBeNull()

    // The contradictory row is not applied: its Space and its audit stay as
    // they were, while the compatible row of the same batch lands.
    const storedMarluvas = await harness.board.get(ACTOR_A, marluvas.id)
    expect(storedMarluvas.spaceId).toBeNull()
    expect(storedMarluvas.rowVersion).toBe(marluvas.rowVersion)
    expect(assignEvents(storedMarluvas)).toHaveLength(0)
    expect(appliedRow).toMatchObject({ id: compatible.id, status: 'applied' })
    expect((await harness.board.get(ACTOR_A, compatible.id)).spaceId).toBe(tecmater)
    expect(result).toMatchObject({ applied: 1, conflicted: 1, blocked: 0, stale: 0 })
  })

  it('reports a stale row without applying it and still applies the current ones', async () => {
    const harness = await bootBoard()
    const destination = await seedSpace(harness, ACTOR_A, 'Sin señal')
    const moved = await order(harness, null)
    const current = await order(harness, null)
    const staleVersion = moved.rowVersion
    const changed = await harness.board.setPriorityAdjustment(ACTOR_A, moved.id, { value: 7, expectedRowVersion: staleVersion })

    const result = await harness.board.assignWorkspaceBatch(ACTOR_A, [
      { id: moved.id, spaceId: destination, expectedVersion: staleVersion },
      { id: current.id, spaceId: destination, expectedVersion: current.rowVersion },
    ])

    expect(result.rows[0]).toMatchObject({ id: moved.id, status: 'stale' })
    expect(result.rows[0]?.block?.code).toBe('ROW_STALE')
    expect(result.rows[1]).toMatchObject({ id: current.id, status: 'applied' })
    expect(result).toMatchObject({ applied: 1, stale: 1 })

    const storedMoved = await harness.board.get(ACTOR_A, moved.id)
    expect(storedMoved.spaceId).toBeNull()
    expect(storedMoved.rowVersion).toBe(changed.rowVersion)
    expect(storedMoved.priorityAdjustment?.value).toBe(7)
    expect(assignEvents(storedMoved)).toHaveLength(0)
  })

  it('denies a foreign row and leaves it out of every count', async () => {
    const harness = await bootBoard()
    const destination = await seedSpace(harness, ACTOR_A, 'Sin señal')
    const own = await order(harness, null)
    const foreign = await order(harness, null, ACTOR_B)

    const result = await harness.board.assignWorkspaceBatch(ACTOR_A, [
      { id: own.id, spaceId: destination, expectedVersion: own.rowVersion },
      { id: foreign.id, spaceId: destination, expectedVersion: foreign.rowVersion },
    ])

    expect(result.rows).toHaveLength(2)
    expect(result.rows[1]).toMatchObject({ id: foreign.id, status: 'denied' })
    expect(result.rows[1]?.block?.code).toBe('ROW_NOT_VISIBLE')
    expect(result.applied).toBe(1)
    // Denied is a row status, never a count: the visible totals never include
    // a row the actor cannot write.
    expect(result).not.toHaveProperty('denied')
    const counted = result.applied + result.conflicted + result.blocked + result.stale
    expect(counted).toBe(result.rows.length - 1)
    const storedForeign = await harness.board.get(ACTOR_B, foreign.id)
    expect(storedForeign.spaceId).toBeNull()
    expect(assignEvents(storedForeign)).toHaveLength(0)
  })

  it('blocks a suspended row while the other rows of the batch apply', async () => {
    const harness = await bootBoard()
    const destination = await seedSpace(harness, ACTOR_A, 'Sin señal')
    const suspendedItem = await order(harness, null)
    const live = await order(harness, null)
    const suspended = await harness.board.suspendForIncident(ACTOR_A, suspendedItem.id, 'inc-lote', 'Sin confirmar')

    const result = await harness.board.assignWorkspaceBatch(ACTOR_A, [
      { id: suspendedItem.id, spaceId: destination, expectedVersion: suspended.rowVersion },
      { id: live.id, spaceId: destination, expectedVersion: live.rowVersion },
    ])

    expect(result.rows[0]).toMatchObject({ id: suspendedItem.id, status: 'blocked' })
    expect(result.rows[0]?.block?.code).toBe('ITEM_SUSPENDED')
    expect(result.rows[1]).toMatchObject({ id: live.id, status: 'applied' })
    expect((await harness.board.get(ACTOR_A, suspendedItem.id)).spaceId).toBeNull()
    expect((await harness.board.get(ACTOR_A, live.id)).spaceId).toBe(destination)
  })

  it('blocks a closed row and applies the open ones of the same batch', async () => {
    const harness = await bootBoard()
    const destination = await seedSpace(harness, ACTOR_A, 'Sin señal')
    const closedItem = await order(harness, null)
    const open = await order(harness, null)
    const withSeverity = await harness.board.setSeverity(ACTOR_A, closedItem.id, 'LOW', 'HUMAN', 1, closedItem.rowVersion)
    const closed = await harness.board.approve(ACTOR_A, closedItem.id, {
      expectedRowVersion: withSeverity.rowVersion,
      expectedArtifactVersion: withSeverity.version,
      expectedArtifactHash: withSeverity.artifactHash ?? '',
    })
    expect(closed.state).toBe('APROBADO')

    const result = await harness.board.assignWorkspaceBatch(ACTOR_A, [
      { id: closed.id, spaceId: destination, expectedVersion: closed.rowVersion },
      { id: open.id, spaceId: destination, expectedVersion: open.rowVersion },
    ])

    expect(result.rows[0]).toMatchObject({ id: closed.id, status: 'blocked' })
    expect(result.rows[0]?.block?.code).toBe('ITEM_CLOSED')
    expect(result.rows[1]).toMatchObject({ id: open.id, status: 'applied' })
    expect((await harness.board.get(ACTOR_A, closed.id)).spaceId).toBeNull()
  })

  it('creates no rule: the destination Space keeps its signals and its version', async () => {
    const harness = await bootBoard()
    const destination = await seedSpace(harness, ACTOR_A, 'Marluvas', ['marluvas'])
    const before = await harness.spaces.get(spaceActor(ACTOR_A), destination as FaberLoomSpaceId)
    const spacesBefore = await harness.spaces.list(spaceActor(ACTOR_A))
    const one = await order(harness, 'marluvas')
    const two = await order(harness, 'marluvas')

    await harness.board.assignWorkspaceBatch(ACTOR_A, [
      { id: one.id, spaceId: destination, expectedVersion: one.rowVersion },
      { id: two.id, spaceId: destination, expectedVersion: two.rowVersion },
    ])

    const after = await harness.spaces.get(spaceActor(ACTOR_A), destination as FaberLoomSpaceId)
    expect(after).toEqual(before)
    expect(await harness.spaces.list(spaceActor(ACTOR_A))).toHaveLength(spacesBefore.length)
    // Applying is one command per row: nothing follows it.
    for (const item of [one, two]) {
      const stored = await harness.board.get(ACTOR_A, item.id)
      expect(stored.events.map(event => event.command)).toEqual(['submit', 'assign_workspace'])
    }
  })
})
