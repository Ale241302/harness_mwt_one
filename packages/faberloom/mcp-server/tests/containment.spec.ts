/**
 * W1.3: the MCP transport carries the containment. It never toggles a paused
 * routine itself, and it exposes no share or convert-to-routine shortcut.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomToolHost } from '../src/tools.ts'

const OWNER = 'owner@test'

function harness() {
  const view = {
    setRoutineActive: vi.fn(async () => {
      throw new Error('faberloom: una rutina pausada no se reactiva con este control; usá reanudar con versión, causa y corrección')
    }),
  }
  const ctx = {
    get: (name: string) => name === 'faberloomView' ? view : undefined,
    faberloomBoard: { bulkApprovalOffered: () => false },
  } as unknown as Context
  return { host: new FaberLoomToolHost(ctx, OWNER), view }
}

describe('W1.3 MCP containment', () => {
  it('propagates the paused-routine gate instead of toggling it', async () => {
    const { host, view } = harness()
    await expect(host.call('faberloom_routine_active', { id: 'routine-1', active: true }))
      .rejects.toThrow('usá reanudar')
    expect(view.setRoutineActive).toHaveBeenCalledWith('routine-1', true)
  })

  it('exposes no share or convert-to-routine shortcut', () => {
    const { host } = harness()
    const names = host.tools().map(tool => tool.name)
    expect(names.some(name => name.includes('share'))).toBe(false)
    expect(names).not.toContain('faberloom_create_routine_from_work')
  })
})
