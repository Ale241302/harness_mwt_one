/**
 * W1.3: the three open doors stop granting what they granted. Converting work
 * into a routine creates nothing; declaring "automático" stores a declaration
 * without running or promoting; the caller sees the reason.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'owner@muitowork.com'

/** The service graph the containment writes would touch. */
function harness() {
  const space = { id: 'sp-1', ownerId: OWNER, title: 'Marluvas', agentId: 'agent-1' }
  const routines = {
    createRoutine: vi.fn(async () => ({ id: 'routine-new' })),
    activateRoutine: vi.fn(async () => ({ id: 'routine-new', status: 'active' })),
    pauseRoutine: vi.fn(),
    listRoutines: vi.fn(async () => []),
    getRoutine: vi.fn(async () => ({ id: 'routine-1', spaceId: 'sp-1', status: 'active', version: 1 })),
  }
  const spaces = {
    get: vi.fn(async () => space),
    list: vi.fn(async () => [space]),
    agentPermission: vi.fn(async () => 'supervisado'),
    setAgentPermission: vi.fn(async () => ({ ...space, agentPermissions: { 'agent-1': 'automatico' } })),
  }
  const ctx = {
    faberloomSpaces: spaces,
    faberloomRoutines: routines,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn() },
    get: () => undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
  return { view, routines, spaces }
}

describe('W1.3 containment', () => {
  it('converts work into an inactive draft and creates nothing that runs', async () => {
    const { view, routines } = harness()
    vi.spyOn(view, 'overview').mockResolvedValue({} as never)
    await view.createRoutineFromWork('procedimiento', 'Rutina nueva')
    expect(routines.createRoutine).toHaveBeenCalledOnce()
    expect(routines.activateRoutine).not.toHaveBeenCalled()
  })

  it('declares automatic without creating, activating, or pausing a routine', async () => {
    const { view, routines, spaces } = harness()
    const result = await view.setAgentPermission('sp-1', 'agent-1', 'automatico')
    expect(result).toEqual({ pausedRoutines: 0, level: 'automatico' })
    expect(spaces.setAgentPermission).toHaveBeenCalledWith(
      expect.objectContaining({ id: OWNER }), 'sp-1', 'agent-1', 'automatico',
    )
    expect(routines.createRoutine).not.toHaveBeenCalled()
    expect(routines.activateRoutine).not.toHaveBeenCalled()
    expect(routines.pauseRoutine).not.toHaveBeenCalled()
  })
})
