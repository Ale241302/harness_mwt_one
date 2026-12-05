import { describe, expect, it } from 'vitest'
import { MemoryMediaPool } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import { ACTOR_A, OWNER_A, bootBoard, rawBoardItem, seedRawItem } from './helpers/harness.ts'

describe('M02 · bandejas Decidir, Hacer y Esperando', () => {
  it('cada estado cae en su bandeja y conserva su dueño', async () => {
    const pool = new MemoryMediaPool()
    const decide = await seedRawItem(pool, rawBoardItem({ state: 'PENDIENTE_CRITERIO', ownerId: OWNER_A }))
    const doing = await seedRawItem(pool, rawBoardItem({ state: 'DELEGADO_EN_VENTANA', ownerId: OWNER_A }))
    const waiting = await seedRawItem(pool, rawBoardItem({ state: 'ESPERANDO_OTRO', ownerId: OWNER_A }))
    const harness = await bootBoard({ pool })

    expect((await harness.board.get(ACTOR_A, decide)).column).toBe('TU_CRITERIO')
    expect((await harness.board.get(ACTOR_A, doing)).column).toBe('DELEGADO')
    expect((await harness.board.get(ACTOR_A, waiting)).column).toBe('ESPERANDO_CRITERIO')
    expect((await harness.board.get(ACTOR_A, decide)).ownerId).toBe(OWNER_A)
  })

  it('el recordatorio se lee y se escribe sin mover la bandeja', async () => {
    const pool = new MemoryMediaPool()
    const id = await seedRawItem(pool, rawBoardItem({ state: 'PENDIENTE_CRITERIO' }))
    const harness = await bootBoard({ pool })
    const current = await harness.board.get(ACTOR_A, id)
    const saved = await harness.board.setReminder(ACTOR_A, id, '2026-12-10T12:00:00.000Z', current.rowVersion)
    expect(saved.reminderAt).toBe('2026-12-10T12:00:00.000Z')
    expect(saved.column).toBe('TU_CRITERIO')
  })
})
