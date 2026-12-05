import { describe, expect, it, vi } from 'vitest'
import { MemoryMediaPool } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import { bootBoard, rawBoardItem } from './helpers/harness.ts'

describe('A12 · el tablero ejecuta la suspensión sin un humano', () => {
  it('baja el permiso y pausa las rutinas activas del espacio', async () => {
    const harness = await bootBoard({ pool: new MemoryMediaPool() })
    const assess = vi.fn(async () => ({ unit: { level: 'SUPERVISADO' }, suspension: { cause: 'delegation-rate' } }))
    const recordUsage = vi.fn(async () => ({}))
    const ensureUnit = vi.fn(async () => ({}))
    harness.ctx.provide('faberloomAutonomy', { assess, recordUsage, ensureUnit })
    const setAgentPermission = vi.spyOn(harness.spaces, 'setAgentPermission').mockResolvedValue(undefined as never)
    vi.spyOn(harness.spaces, 'agentPermission').mockResolvedValue('automatico')
    const pauseRoutine = vi.fn(async () => ({}))
    harness.ctx.provide('faberloomRoutines', {
      listRoutines: vi.fn(async () => [{ id: 'routine-1', spaceId: 'sp-1', status: 'active' }]),
      pauseRoutine,
    })
    const publish = vi.fn(async () => ({}))
    harness.ctx.provide('faberloomNotices', { publish })
    const item = rawBoardItem({
      companyId: 'co-sondel',
      spaceId: 'sp-1',
      assigneeId: 'agent-proforma',
      actionType: 'board.decide',
      routineId: 'proveedores',
      routineVersion: 3,
    })

    // The effect consumer is not the Space owner; the permission change must
    // run as the item's owner, not as the consumer.
    await (harness.board as unknown as {
      enforceAutonomy(record: typeof item, executionId: string, itemId: string): Promise<void>
    }).enforceAutonomy(item, 'exec-1', 'item-1')

    expect(ensureUnit).toHaveBeenCalledWith(
      { id: 'automatic', companyId: 'co-sondel' },
      expect.objectContaining({ spaceId: 'sp-1', routineVersion: 3 }),
    )
    expect(assess).toHaveBeenCalledWith(
      { id: 'automatic', companyId: 'co-sondel' },
      expect.objectContaining({ spaceId: 'sp-1', agentId: 'agent-proforma', routineVersion: 3 }),
    )
    expect(recordUsage).toHaveBeenCalledWith(
      { id: 'automatic', companyId: 'co-sondel' },
      expect.objectContaining({ routineId: 'proveedores', routineVersion: 3, cost: null, source: 'dispatcher' }),
    )
    expect(setAgentPermission).toHaveBeenCalledWith(
      { id: item.ownerId, companyId: 'co-sondel' },
      'sp-1',
      'agent-proforma',
      'propone',
    )
    expect(pauseRoutine).toHaveBeenCalledWith(item.ownerId, 'routine-1')
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'routine-contained', source: 'item-1',
    }))
  })

  it('sin suspensión no toca el permiso', async () => {
    const harness = await bootBoard({ pool: new MemoryMediaPool() })
    harness.ctx.provide('faberloomAutonomy', { assess: vi.fn(async () => ({ unit: { level: 'DELEGADO' }, suspension: null })) })
    const setAgentPermission = vi.spyOn(harness.spaces, 'setAgentPermission').mockResolvedValue(undefined as never)
    const item = rawBoardItem({
      companyId: 'co-sondel', spaceId: 'sp-1', assigneeId: 'agent-proforma', actionType: 'board.decide',
    })
    await (harness.board as unknown as {
      enforceAutonomy(record: typeof item, executionId: string, itemId: string): Promise<void>
    }).enforceAutonomy(item, 'exec-2', 'item-2')
    expect(setAgentPermission).not.toHaveBeenCalled()
  })
})
