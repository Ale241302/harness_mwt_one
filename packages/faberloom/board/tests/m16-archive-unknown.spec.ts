import { describe, expect, it } from 'vitest'
import { MemoryMediaPool } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import { ACTOR_A, bootBoard, rawBoardItem, seedRawItem } from './helpers/harness.ts'

describe('M16 · archivo bloqueado con efecto desconocido', () => {
  it('rechaza archivar un ítem cuyo efecto puede haber salido y conserva su lugar', async () => {
    const pool = new MemoryMediaPool()
    const id = await seedRawItem(pool, rawBoardItem({
      state: 'DESCONOCIDO',
      executionOutcome: 'DESCONOCIDO',
    }))
    const harness = await bootBoard({ pool })
    await expect(harness.board.archiveItem(ACTOR_A, id)).rejects.toThrow('EFFECT_UNCERTAIN')
    expect(await harness.board.get(ACTOR_A, id)).toMatchObject({ state: 'DESCONOCIDO', archivedAt: null })
  })

  it('archivar un ítem con efecto confirmado sigue permitido', async () => {
    const pool = new MemoryMediaPool()
    const id = await seedRawItem(pool, rawBoardItem({
      state: 'EJECUTADO',
      executionOutcome: 'CONFIRMADO',
    }))
    const harness = await bootBoard({ pool })
    const archived = await harness.board.archiveItem(ACTOR_A, id, 'resuelto')
    expect(archived.archivedAt).not.toBeNull()
    expect(archived.archivedReason).toBe('resuelto')
  })
})
