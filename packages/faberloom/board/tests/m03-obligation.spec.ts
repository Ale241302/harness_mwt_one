import { describe, expect, it } from 'vitest'
import { MemoryMediaPool } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import {
  ACTOR_A,
  COMPANY_A,
  bootBoard,
  rawBoardItem,
  seedRawItem,
  seedSpace,
} from './helpers/harness.ts'

describe('M03 · obligaciones del mismo caso y versión', () => {
  it('dos obligaciones del mismo caso se conservan separadas y resolver una no resuelve la otra', async () => {
    const pool = new MemoryMediaPool()
    const harness = await bootBoard({ pool })
    const space = await seedSpace(harness, ACTOR_A, 'Compras')
    const base = {
      title: 'OC 2548',
      summary: 'La OC tiene dos obligaciones: precio y fecha',
      evidence: ['oc:2548'],
      sourceRef: 'oc-2548',
      artifactType: 'tarea',
      spaceId: space,
      assigneeId: 'agent-proforma',
      actionType: 'board.decide',
      routineId: 'proveedores',
      routineVersion: 3,
    }
    const price = await harness.board.create(ACTOR_A, {
      ...base,
      obligationId: 'oc-2548:precio',
      obligationResource: 'oc:2548',
      obligationPredicate: 'precio acordado',
      obligationEpisode: 'mail:2026-10-01',
    })
    const date = await harness.board.create(ACTOR_A, {
      ...base,
      obligationId: 'oc-2548:fecha',
      obligationResource: 'oc:2548',
      obligationPredicate: 'fecha comprometida',
      obligationEpisode: 'mail:2026-10-01',
    })

    expect(price.id).not.toBe(date.id)
    expect(price.obligationId).toBe('oc-2548:precio')
    expect(date.obligationId).toBe('oc-2548:fecha')
    expect(price.routineVersion).toBe(3)

    const priced = await harness.board.setSeverity(ACTOR_A, price.id, 'LOW')
    await harness.board.discard(ACTOR_A, price.id, { reason: 'RESUELTO_FUERA', expectedRowVersion: priced.rowVersion })

    expect((await harness.board.get(ACTOR_A, price.id)).state).toBe('DESCARTADO')
    expect((await harness.board.get(ACTOR_A, date.id)).state).toBe('PENDIENTE_CRITERIO')
  })

  it('el mismo sourceRef sin obligación sigue siendo un duplicado', async () => {
    const pool = new MemoryMediaPool()
    const harness = await bootBoard({ pool })
    const space = await seedSpace(harness, ACTOR_A, 'Compras')
    const base = {
      title: 'OC 2549', summary: 's', evidence: ['oc:2549'], sourceRef: 'oc-2549',
      artifactType: 'tarea', spaceId: space,
    }
    await harness.board.create(ACTOR_A, base)
    await expect(harness.board.create(ACTOR_A, base)).rejects.toThrow('DUPLICATE')
  })

  it('la fila cruda conserva la obligación sin romper las filas anteriores', async () => {
    const pool = new MemoryMediaPool()
    const id = await seedRawItem(pool, rawBoardItem({
      companyId: COMPANY_A,
      obligationId: 'oc-2550:precio',
      obligationResource: 'oc:2550',
      obligationPredicate: 'precio',
      obligationEpisode: 'mail:1',
    }))
    const harness = await bootBoard({ pool })
    const item = await harness.board.get(ACTOR_A, id)
    expect(item).toMatchObject({
      obligationId: 'oc-2550:precio',
      obligationResource: 'oc:2550',
      obligationPredicate: 'precio',
      obligationEpisode: 'mail:1',
    })
  })
})
