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
    expect(proposal.blocked).toEqual([
      expect.objectContaining({ id: 'convertir-en-rutina', reason: expect.stringContaining('bloqueado') }),
    ])
  })

  it('refuses an empty request instead of proposing a blank piece', async () => {
    await expect(view().proposeWork('   ')).rejects.toThrow('describe the work first')
  })

  it('shows the Convertir-in-routine block instead of hiding it', async () => {
    await expect(view().createRoutineFromWork('texto', 'Rutina')).rejects.toThrow('bloqueado hasta E5')
  })
})
