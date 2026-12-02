/**
 * W3.6 / F27 · creating one order or one Space from an entry, once.
 *
 * The gesture identity is stored before the write, so a double submit answers
 * the first item instead of a second one. A source without a reference records
 * the origin it has and mints nothing. Creating a Space from a mail writes its
 * title and leaves documents, inheritance, and permissions untouched.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import {
  ACTOR_A,
  COMPANY_A,
  bootBoard,
  durableRows,
  spaceActor,
  type BoardHarness,
} from './helpers/harness.ts'
import { entryGestureKey, entrySourceOf } from '../src/create-from-entry.ts'
import { boardDomainSpec, type EntryGestureRecord } from '../src/spec.ts'
import type { FaberLoomSpaceId } from '../../spaces/src/types.ts'

/** Write one gesture row straight to a durable medium, before the board boots. */
async function seedGesture(pool: MemoryMediaPool, record: EntryGestureRecord): Promise<void> {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const domain = await facility.open(boardDomainSpec)
  await domain.table('entry_gestures').put(`${record.companyId ?? 'sin-empresa'}\u0000${record.gestureId}`, record)
  await domain.close()
  await ctx.fiber.dispose()
}

/** The items one board lists for its owner. */
async function owned(harness: BoardHarness) {
  return await harness.board.list(ACTOR_A)
}

describe('W3.6 · F27 crear desde una entrada, una sola vez', () => {
  it('creates one order from a mail thread and records the origin it has', async () => {
    const harness = await bootBoard()
    const result = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'mail', threadId: 'hilo-7766', subject: 'OC 7766 Marluvas' },
      target: { kind: 'order' },
    })

    expect(result.created).toBe(true)
    expect(result.spaceId).toBeNull()
    expect(result.item).toMatchObject({
      title: 'OC 7766 Marluvas',
      sourceRef: 'hilo-7766',
      state: 'PENDIENTE_CRITERIO',
      spaceId: null,
    })
    expect(result.item?.origin).toMatchObject({ kind: 'mail', ref: 'hilo-7766', gestureId: result.gestureId })
    expect(result.item?.revisions[0]?.evidence).toEqual(['mail:hilo-7766'])
    expect(durableRows(harness.pool, 'entry_gestures').size).toBe(1)
  })

  it('answers the same item on a double submit instead of writing a second one', async () => {
    const harness = await bootBoard()
    const input = {
      source: { kind: 'notice', noticeId: 'aviso-31', title: 'Pedido desde aviso' } as const,
      target: { kind: 'order' } as const,
    }

    const first = await harness.board.createFromEntry(ACTOR_A, input)
    const second = await harness.board.createFromEntry(ACTOR_A, input)

    expect(second.created).toBe(false)
    expect(second.item?.id).toBe(first.item?.id)
    expect(second.gestureId).toBe(first.gestureId)
    const items = await owned(harness)
    expect(items).toHaveLength(1)
    expect(items[0]?.events.filter(event => event.command === 'submit')).toHaveLength(1)
    expect(durableRows(harness.pool, 'entry_gestures').size).toBe(1)
  })

  it('invents no reference for a source that has none, and records the origin it has', async () => {
    const harness = await bootBoard()

    const mail = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'mail', subject: 'Correo sin hilo estable' },
      target: { kind: 'order' },
    })
    expect(mail.item?.sourceRef).toBeNull()
    expect(mail.item?.businessKey).toBeNull()
    expect(mail.item?.origin).toMatchObject({ kind: 'mail', ref: null })

    const manual = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'manual', title: 'Registrar la OC de Marluvas' },
      target: { kind: 'order' },
    })
    expect(manual.item?.sourceRef).toBeNull()
    expect(manual.item?.businessKey).toBeNull()
    expect(manual.item?.origin).toMatchObject({ kind: 'manual', ref: null })
    expect(manual.item?.revisions[0]?.evidence).toEqual(['manual:Registrar la OC de Marluvas'])
    expect(manual.gestureId).not.toBe(mail.gestureId)
  })

  it('creates one item per manual title and one only per repeated submit', async () => {
    const harness = await bootBoard()
    const first = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'manual', title: 'Revisar el embarque 3' },
      target: { kind: 'order' },
    })
    const repeated = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'manual', title: 'Revisar el embarque 3' },
      target: { kind: 'order' },
    })
    const other = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'manual', title: 'Revisar el embarque 4' },
      target: { kind: 'order' },
    })

    expect(repeated.created).toBe(false)
    expect(repeated.item?.id).toBe(first.item?.id)
    expect(other.created).toBe(true)
    expect(other.item?.id).not.toBe(first.item?.id)
    expect(await owned(harness)).toHaveLength(2)
  })

  it('creates a Space from a mail without activating documents, inheritance, or permissions', async () => {
    const harness = await bootBoard()
    const result = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'mail', threadId: 'hilo-9001', subject: 'Marluvas' },
      target: { kind: 'space' },
    })

    expect(result.created).toBe(true)
    expect(result.item).toBeNull()
    expect(result.spaceId).not.toBeNull()
    const space = await harness.spaces.get(spaceActor(ACTOR_A), result.spaceId! as FaberLoomSpaceId)
    expect(space).toMatchObject({ title: 'Marluvas', inheritContext: false, members: [], sources: [], parentId: undefined })
    expect(space.agentPermissions).toEqual({})
    expect(space.agentPermissionHistory).toEqual([])
    expect(await harness.spaces.listFiles(spaceActor(ACTOR_A), result.spaceId! as FaberLoomSpaceId)).toEqual([])
    expect(await owned(harness)).toHaveLength(0)

    const again = await harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'mail', threadId: 'hilo-9001', subject: 'Marluvas' },
      target: { kind: 'space' },
    })
    expect(again.created).toBe(false)
    expect(again.spaceId).toBe(result.spaceId)
    expect(await harness.spaces.list(spaceActor(ACTOR_A))).toHaveLength(1)
  })

  it('refuses an entry with neither a reference nor a title and writes nothing', async () => {
    const harness = await bootBoard()

    await expect(harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'manual' },
      target: { kind: 'order' },
    })).rejects.toThrow(/ENTRY_SOURCE_MISSING/u)
    await expect(harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'mail', threadId: '   ' },
      target: { kind: 'order' },
    })).rejects.toThrow(/ENTRY_SOURCE_MISSING/u)
    expect(await owned(harness)).toHaveLength(0)
    expect(durableRows(harness.pool, 'entry_gestures').size).toBe(0)
  })

  it('consults a stored gesture whose write did not finish instead of creating again', async () => {
    const pool = new MemoryMediaPool()
    const source = entrySourceOf({ source: { kind: 'mail', threadId: 'hilo-4040' }, target: { kind: 'order' } })
    const gestureId = entryGestureKey(ACTOR_A.id, 'order', source)
    await seedGesture(pool, {
      companyId: COMPANY_A,
      actor: ACTOR_A.id,
      gestureId,
      target: 'order',
      sourceKind: 'mail',
      sourceRef: 'hilo-4040',
      itemId: null,
      spaceId: null,
      at: '2026-12-02T10:00:00.000Z',
    })
    const harness = await bootBoard({ pool })

    await expect(harness.board.createFromEntry(ACTOR_A, {
      source: { kind: 'mail', threadId: 'hilo-4040' },
      target: { kind: 'order' },
    })).rejects.toThrow(/ENTRY_IN_PROGRESS/u)
    expect(await owned(harness)).toHaveLength(0)
  })
})
