import { describe, expect, it, vi } from 'vitest'
import { MemoryMediaPool } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import {
  ACTOR_A,
  COMPANY_A,
  OWNER_A,
  OWNER_A2,
  bootBoard,
  rawBoardItem,
  seedSpace,
} from './helpers/harness.ts'

const SPACE_ACTOR = { id: OWNER_A, companyId: COMPANY_A, role: 'owner', readOnly: false }

describe('A12 · el tablero ejecuta la suspensión sin un humano', () => {
  it('baja el permiso del dueño del Space aunque el ítem sea de un miembro', async () => {
    const harness = await bootBoard({ pool: new MemoryMediaPool() })
    const space = (await seedSpace(harness, ACTOR_A, 'Compras')) as never
    await harness.spaces.update(SPACE_ACTOR, space, { members: [OWNER_A2] })
    await harness.spaces.setAgentPermission(SPACE_ACTOR, space, 'agent-proforma', 'automatico')
    const assess = vi.fn(async () => ({ unit: { level: 'SUPERVISADO' }, suspension: { cause: 'delegation-rate' } }))
    const recordUsage = vi.fn(async () => ({}))
    const ensureUnit = vi.fn(async () => ({}))
    harness.ctx.provide('faberloomAutonomy', { assess, recordUsage, ensureUnit })
    const pauseRoutine = vi.fn(async () => ({}))
    harness.ctx.provide('faberloomRoutines', {
      listRoutines: vi.fn(async () => [{ id: 'routine-1', spaceId: space, status: 'active' }]),
      pauseRoutine,
    })
    const publish = vi.fn(async () => ({}))
    harness.ctx.provide('faberloomNotices', { publish })
    // The item belongs to a member; the Space belongs to OWNER_A.
    const item = rawBoardItem({
      ownerId: OWNER_A2,
      companyId: COMPANY_A,
      spaceId: space,
      assigneeId: 'agent-proforma',
      actionType: 'board.decide',
      routineId: 'proveedores',
      routineVersion: 3,
    })

    await (harness.board as unknown as {
      enforceAutonomy(record: typeof item, executionId: string, itemId: string): Promise<void>
    }).enforceAutonomy(item, 'exec-1', 'item-1')

    expect(ensureUnit).toHaveBeenCalledWith(
      { id: 'automatic', companyId: COMPANY_A },
      expect.objectContaining({ spaceId: space, routineVersion: 3 }),
    )
    expect(assess).toHaveBeenCalledWith(
      { id: 'automatic', companyId: COMPANY_A },
      expect.objectContaining({ spaceId: space, agentId: 'agent-proforma', routineVersion: 3 }),
    )
    expect(recordUsage).toHaveBeenCalledWith(
      { id: 'automatic', companyId: COMPANY_A },
      expect.objectContaining({ routineId: 'proveedores', routineVersion: 3, cost: null, source: 'dispatcher' }),
    )
    // The Space owner, not the item owner, ends in Propone and owns the paused routine.
    expect(await harness.spaces.agentPermission(SPACE_ACTOR, space, 'agent-proforma')).toBe('propone')
    expect(pauseRoutine).toHaveBeenCalledWith(OWNER_A, 'routine-1')
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'routine-contained', source: 'item-1',
    }))
  })

  it('sin suspensión no toca el permiso', async () => {
    const harness = await bootBoard({ pool: new MemoryMediaPool() })
    const space = (await seedSpace(harness, ACTOR_A, 'Compras')) as never
    harness.ctx.provide('faberloomAutonomy', { assess: vi.fn(async () => ({ unit: { level: 'DELEGADO' }, suspension: null })) })
    const item = rawBoardItem({
      companyId: COMPANY_A, spaceId: space, assigneeId: 'agent-proforma', actionType: 'board.decide',
    })
    await (harness.board as unknown as {
      enforceAutonomy(record: typeof item, executionId: string, itemId: string): Promise<void>
    }).enforceAutonomy(item, 'exec-2', 'item-2')
    expect(await harness.spaces.agentPermission(SPACE_ACTOR, space, 'agent-proforma')).toBe('propone')
  })
})
