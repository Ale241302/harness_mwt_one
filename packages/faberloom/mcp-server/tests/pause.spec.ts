/**
 * W1.2: the MCP surface calls the same pause barrier and the same gated resume
 * as the screen. The transport never gets a shortcut.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomToolHost } from '../src/tools.ts'

const OWNER = 'owner@test'

/** Boot the MCP host over a routine service stub. */
function harness() {
  const routine = { id: 'routine-1', status: 'paused', version: 2 }
  const routines = {
    pauseRoutine: vi.fn(async () => routine),
    resumeRoutine: vi.fn(async () => ({ ...routine, status: 'active' })),
  }
  const ctx = {
    faberloomRoutines: routines,
    get: () => undefined,
    faberloomBoard: { bulkApprovalOffered: () => false },
  } as unknown as Context
  return { host: new FaberLoomToolHost(ctx, OWNER), routines }
}

describe('W1.2 MCP pause', () => {
  it('pauses through the routine service', async () => {
    const { host, routines } = harness()
    const result = await host.call('faberloom_routine_pause', { routineId: 'routine-1' })
    const body = JSON.parse(result.content[0]?.text ?? '{}') as { status: string }
    expect(body.status).toBe('paused')
    expect(routines.pauseRoutine).toHaveBeenCalledWith(OWNER, 'routine-1')
  })

  it('resumes with the version, cause, correction, and exact owner identity', async () => {
    const { host, routines } = harness()
    const result = await host.call('faberloom_routine_resume', {
      routineId: 'routine-1', version: 2, cause: 'paused by incident', correction: 'reviewed and safe',
    })
    const body = JSON.parse(result.content[0]?.text ?? '{}') as { status: string }
    expect(body.status).toBe('active')
    expect(routines.resumeRoutine).toHaveBeenCalledWith(OWNER, 'routine-1', {
      version: 2,
      cause: 'paused by incident',
      correction: 'reviewed and safe',
      authority: OWNER,
    })
  })
})
