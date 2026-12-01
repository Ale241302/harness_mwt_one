/**
 * W1.6: the board archives instead of deleting, and a grave incident suspends
 * an item once per incident key. Every case proves one behavior the Mesa relies
 * on, and none of them reaches the UI package.
 */
import { describe, expect, it } from 'vitest'
import { ACTOR_A, ACTOR_B, COMPANY_A, bootBoard, rawBoardItem, seedRawItem } from './helpers/harness.ts'
import { MemoryMediaPool } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import type { FaberLoomBoard, FaberLoomBoardItem } from '../src/index.ts'

/**
 * Create one item for `ACTOR_A` and nothing else, so a listing assertion counts
 * exactly the row under test.
 * @param board - the booted board.
 * @returns the created item.
 */
async function oneItem(board: FaberLoomBoard): Promise<FaberLoomBoardItem> {
  return await board.create(ACTOR_A, {
    title: 'Proforma PF 9001-2026',
    summary: 'Borrador listo para revisión',
    evidence: ['oc:9001-2026'],
    companyId: COMPANY_A,
  })
}

describe('FaberLoomBoard W1.6 archivar en lugar de borrar', () => {
  it('hides an archived item from the list and returns it through the archive query', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    await harness.board.archiveItem(ACTOR_A, item.id, 'duplicada')

    expect(await harness.board.list(ACTOR_A)).toEqual([])
    const archived = await harness.board.listArchived(ACTOR_A)
    expect(archived).toHaveLength(1)
    expect(archived[0]).toMatchObject({
      id: item.id,
      archivedAt: expect.any(String) as string,
      archivedReason: 'duplicada',
    })
    // The row and its history survive: archiving is not deleting.
    const stored = await harness.board.get(ACTOR_A, item.id)
    expect(stored.revisions).toHaveLength(1)
    expect(stored.events.map(event => event.command)).toEqual(['submit', 'archive'])
  })

  it('restores an item twice without breaking the second call', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)
    await harness.board.archiveItem(ACTOR_A, item.id, 'duplicada')

    const first = await harness.board.restoreItem(ACTOR_A, item.id)
    const second = await harness.board.restoreItem(ACTOR_A, item.id)

    expect(first.archivedAt).toBeNull()
    expect(second).toMatchObject({ archivedAt: null, archivedReason: null })
    // The repeated restore wrote nothing: same row token, no extra event.
    expect(second.rowVersion).toBe(first.rowVersion)
    expect(second.events.map(event => event.command)).toEqual(['submit', 'archive', 'restore'])
    expect((await harness.board.list(ACTOR_A)).map(row => row.id)).toEqual([item.id])
    expect(await harness.board.listArchived(ACTOR_A)).toEqual([])
  })
})

describe('FaberLoomBoard W1.6 suspensión por incidente', () => {
  it('suspends once for one incident key', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    const first = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')
    const second = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'Otra redacción del mismo incidente')

    expect(first.state).toBe('SUSPENDIDO')
    expect(second.state).toBe('SUSPENDIDO')
    expect(second.incidentKey).toBe('inc-1')
    // One suspension: the instant does not move and no second write is committed.
    expect(second.suspendedAt).toBe(first.suspendedAt)
    expect(second.rowVersion).toBe(first.rowVersion)
    expect(second.events.filter(event => event.command === 'suspend_incident')).toHaveLength(1)
  })

  it('suspends again for a different incident key', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    const first = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')
    const second = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-2', 'El stock quedó reservado')

    expect(second.incidentKey).toBe('inc-2')
    expect(second.rowVersion).toBe(first.rowVersion + 1)
    expect(second.events.filter(event => event.command === 'suspend_incident')).toHaveLength(2)
  })

  it('never rewrites a key that already suspended the item', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    const first = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')
    const second = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-2', 'El stock quedó reservado')
    const again = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'Otra redacción')

    // K1 -> K2 -> K1: the second K1 is the same incident and writes nothing.
    expect(again.rowVersion).toBe(second.rowVersion)
    expect(again.incidentKey).toBe('inc-2')
    expect(again.suspendedAt).toBe(second.suspendedAt)
    expect(again.suspensions[0]?.at).toBe(first.suspendedAt)
    expect(again.suspensions.map(entry => entry.key)).toEqual(['inc-1', 'inc-2'])
    expect(again.events.filter(event => event.command === 'suspend_incident')).toHaveLength(2)
  })

  it('releases a suspended item back to the state it had before', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)
    const suspended = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')

    const released = await harness.board.releaseIncident(ACTOR_A, item.id)
    const again = await harness.board.releaseIncident(ACTOR_A, item.id)

    expect(suspended.state).toBe('SUSPENDIDO')
    expect(released.state).toBe('PENDIENTE_CRITERIO')
    expect(released.incidentKey).toBeNull()
    expect(released.suspendedAt).toBeNull()
    expect(released.suspensions.map(entry => entry.key)).toEqual(['inc-1'])
    // Releasing twice writes nothing and keeps the incident history.
    expect(again.rowVersion).toBe(released.rowVersion)
    expect(released.events.filter(event => event.command === 'suspend_incident')).toHaveLength(1)
  })

  it('refuses to suspend a closed item', async () => {
    const pool = new MemoryMediaPool()
    const ejecutado = await seedRawItem(pool, rawBoardItem({ state: 'EJECUTADO', status: 'completed' }))
    const sustituido = await seedRawItem(pool, rawBoardItem({ state: 'SUSTITUIDO', status: 'completed' }))
    const harness = await bootBoard({ pool })
    const item = await oneItem(harness.board)
    await harness.board.discard(ACTOR_A, item.id, { expectedRowVersion: item.rowVersion, reason: 'ERROR_ORIGEN' })

    for (const closed of [item.id, ejecutado, sustituido]) {
      await expect(harness.board.suspendForIncident(ACTOR_A, closed, 'inc-1', 'El correo salió dos veces'))
        .rejects.toThrow('ITEM_CLOSED')
    }
    expect((await harness.board.get(ACTOR_A, item.id)).state).toBe('DESCARTADO')
  })

  it('restores the approved state after a release', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)
    const approved = await harness.board.approve(ACTOR_A, item.id, {
      expectedRowVersion: item.rowVersion,
      expectedArtifactVersion: item.version,
      expectedArtifactHash: item.artifactHash ?? '',
    })
    expect(approved.state).toBe('APROBADO')

    await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')
    const released = await harness.board.releaseIncident(ACTOR_A, item.id)

    expect(released.state).toBe('APROBADO')
  })

  it('suspends again with the same key after a release', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)
    await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')
    await harness.board.releaseIncident(ACTOR_A, item.id)

    const again = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo volvió a salir dos veces')

    expect(again.state).toBe('SUSPENDIDO')
    expect(again.incidentKey).toBe('inc-1')
    expect(again.suspensions.filter(entry => entry.key === 'inc-1')).toHaveLength(2)
  })

  it('refuses a state write while suspended and releases to the prior state', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)
    const suspended = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-1', 'El correo salió dos veces')

    await expect(harness.board.discard(ACTOR_A, item.id, {
      expectedRowVersion: suspended.rowVersion, reason: 'ERROR_ORIGEN',
    })).rejects.toThrow('ITEM_SUSPENDED')
    await expect(harness.board.requestData(ACTOR_A, item.id)).rejects.toThrow('ITEM_SUSPENDED')
    await expect(harness.board.fail(ACTOR_A, item.id)).rejects.toThrow('ITEM_SUSPENDED')

    const released = await harness.board.releaseIncident(ACTOR_A, item.id)
    expect(released.state).toBe('PENDIENTE_CRITERIO')
    expect(released.incidentKey).toBeNull()
  })

  it('restores the prior state from the history when the wire dropped the field', async () => {
    const pool = new MemoryMediaPool()
    const at = '2026-11-30T10:00:00.000Z'
    const id = await seedRawItem(pool, rawBoardItem({
      state: 'SUSPENDIDO',
      status: 'needs_review',
      incidentKey: 'inc-1',
      suspendedAt: at,
      suspendedFrom: null,
      suspensions: [{ key: 'inc-1', at, from: 'APROBADO' }],
    }))
    const harness = await bootBoard({ pool })

    const released = await harness.board.releaseIncident(ACTOR_A, id)

    expect(released.state).toBe('APROBADO')
    expect(released.incidentKey).toBeNull()
  })
})

describe('FaberLoomBoard W1.6 autorización y camino de borrado', () => {
  it('denies archiving an item that belongs to another owner', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    await expect(harness.board.archiveItem(ACTOR_B, item.id, 'ajena')).rejects.toThrow('NO_ACCESS')
    expect((await harness.board.get(ACTOR_A, item.id)).archivedAt).toBeNull()
    expect(await harness.board.listArchived(ACTOR_A)).toEqual([])
  })

  it('denies suspending an item that belongs to another owner', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    await expect(harness.board.suspendForIncident(ACTOR_B, item.id, 'inc-x', 'ajena')).rejects.toThrow('NO_ACCESS')
    const stored = await harness.board.get(ACTOR_A, item.id)
    expect(stored.state).toBe('PENDIENTE_CRITERIO')
    expect(stored.incidentKey).toBeNull()
  })

  it('archives twice without a second event or a new instant', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    const first = await harness.board.archiveItem(ACTOR_A, item.id, 'duplicada')
    const second = await harness.board.archiveItem(ACTOR_A, item.id, 'duplicada otra vez')

    expect(second.archivedAt).toBe(first.archivedAt)
    expect(second.rowVersion).toBe(first.rowVersion)
    expect(second.events.filter(event => event.command === 'archive')).toHaveLength(1)
  })

  it('removes an item by archiving it, never by destroying the row', async () => {
    const harness = await bootBoard()
    const item = await oneItem(harness.board)

    expect(await harness.board.remove(ACTOR_A, item.id)).toBe(true)

    expect(await harness.board.list(ACTOR_A)).toEqual([])
    expect((await harness.board.listArchived(ACTOR_A)).map(row => row.id)).toEqual([item.id])
    const stored = await harness.board.get(ACTOR_A, item.id)
    expect(stored.archivedAt).not.toBeNull()
    expect(stored.revisions).toHaveLength(1)
  })
})
