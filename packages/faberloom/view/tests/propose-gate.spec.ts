/**
 * W1.8 (A25): the proposal surfaces what the work would need and never creates
 * anything by itself. The door that is still blocked says so instead of hiding
 * the block: the negative control is a Convertir-in-routine path that creates or
 * activates a routine while the versioned draft path does not exist.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'owner@muitowork.com'

/** The view over a stub agent catalog; the routine service is absent on purpose. */
function view(): FaberLoomViewService {
  const ctx = {
    faberloomAgents: {
      listAgents: vi.fn(async () => [
        { id: 'agent-1', name: 'Compras', active: true },
        { id: 'agent-2', name: 'Retirado', active: false },
      ]),
    },
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: () => () => {},
    logger: { warn: () => {}, info: () => {} },
    get: (name: string) => {
      if (name === 'faberloomRoutines') throw new Error('SENTINEL: routines must not be reached')
      return undefined
    },
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
}

describe('W1.8 propose gate', () => {
  it('builds an editable proposal with active agents and no write', async () => {
    const proposal = await view().proposeWork('Preparar la proforma de Serra Alta')
    expect(proposal.title).toBe('Preparar la proforma de Serra Alta')
    expect(proposal.spaceId).toBeNull()
    expect(proposal.suggestedAgents).toEqual([{ id: 'agent-1', name: 'Compras' }])
    expect(proposal.suggestedSteps.length).toBeGreaterThan(0)
    expect(proposal.blocked).toEqual([])
  })

  it('refuses an empty request instead of proposing a blank piece', async () => {
    await expect(view().proposeWork('   ')).rejects.toThrow('describe the work first')
  })

  it('converts the work into an inactive draft and never activates it', async () => {
    const createRoutine = vi.fn(async () => ({ id: 'routine-1', name: 'Rutina' }))
    const activateRoutine = vi.fn(async () => ({ id: 'routine-1', name: 'Rutina', version: 1 }))
    const ctx = {
      faberloomAgents: { listAgents: vi.fn(async () => []) },
      faberloomRoutines: { createRoutine, activateRoutine },
      provide: () => {},
      reflect: { provide: () => {} },
      effect: (run: () => unknown) => { run(); return () => {} },
      on: () => () => {},
      logger: { warn: () => {}, info: () => {} },
      get: () => undefined,
    } as unknown as Context
    const service = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
    vi.spyOn(service, 'overview').mockResolvedValue({} as never)

    await service.createRoutineFromWork('Preparar la proforma', 'Pedido a proforma')

    expect(createRoutine).toHaveBeenCalledOnce()
    expect(activateRoutine).not.toHaveBeenCalled()
    const [firstCall] = createRoutine.mock.calls as unknown as readonly (readonly unknown[])[]
    expect(firstCall?.[1]).toMatchObject({ name: 'Pedido a proforma' })
  })
})
