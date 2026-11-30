/**
 * W1.2: the screen and the API cannot skip the reactivation gate. A paused
 * routine is resumed only through the explicit resume path, which forwards the
 * exact authority to the engine.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'owner@muitowork.com'

/** The service graph the pause and resume writes touch. */
function harness() {
  const space = { id: 'sp-1', ownerId: OWNER, title: 'Marluvas', agentId: 'agent-1' }
  const routine = { id: 'routine-1', spaceId: 'sp-1', status: 'paused', version: 1 }
  const spaces = {
    get: vi.fn(async () => space),
    list: vi.fn(async () => [space]),
    agentPermission: vi.fn(async () => 'supervisado'),
    setAgentPermission: vi.fn(async () => space),
  }
  const routines = {
    getRoutine: vi.fn(async () => routine),
    listRoutines: vi.fn(async () => [routine]),
    pauseRoutine: vi.fn(async () => ({ ...routine, status: 'paused' })),
    activateRoutine: vi.fn(async () => ({ ...routine, status: 'active' })),
    resumeRoutine: vi.fn(async () => { throw new Error('SENTINEL') }),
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
  return { view, routines }
}

describe('W1.2 pause gate', () => {
  it('refuses to reactivate a paused routine through the plain activation control', async () => {
    const { view, routines } = harness()
    await expect(view.setRoutineActive('routine-1', true)).rejects.toThrow('usá reanudar')
    expect(routines.activateRoutine).not.toHaveBeenCalled()
  })

  it('forwards version, cause, correction, and the exact authority on resume', async () => {
    const { view, routines } = harness()
    await expect(view.resumeRoutine('routine-1', 1, 'the operator paused it', 'the case is reviewed'))
      .rejects.toThrow('SENTINEL')
    expect(routines.resumeRoutine).toHaveBeenCalledWith(OWNER, 'routine-1', {
      version: 1,
      cause: 'the operator paused it',
      correction: 'the case is reviewed',
      authority: OWNER,
    })
  })
})
