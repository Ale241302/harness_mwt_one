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

  it('keeps a Space-scoped token inside its Space for agent mutations', async () => {
    const deactivateAgent = vi.fn(async (id: string) => ({ id, active: false }))
    const agents = { getAgent: vi.fn(async (id: string) => ({ id, spaceId: 'space-b' })), deactivateAgent }
    const ctx = {
      get: () => undefined,
      faberloomAgents: agents,
      faberloomBoard: { bulkApprovalOffered: () => false },
    } as unknown as Context
    const host = new FaberLoomToolHost(ctx, OWNER, null, undefined, 'space-a')
    await expect(host.call('faberloom_agent_deactivate', { id: 'agent-b1' }))
      .rejects.toThrow('scoped to another Space')
    expect(deactivateAgent).not.toHaveBeenCalled()
  })

  it('denies authority fields to a Space-scoped token', async () => {
    const updateAgent = vi.fn()
    const agents = { getAgent: vi.fn(async (id: string) => ({ id, spaceId: 'space-a' })), updateAgent }
    const ctx = {
      get: () => undefined,
      faberloomAgents: agents,
      faberloomBoard: { bulkApprovalOffered: () => false },
    } as unknown as Context
    const host = new FaberLoomToolHost(ctx, OWNER, null, 'co-1', 'space-a')
    await expect(host.call('faberloom_agent_update', { id: 'agent-a1', webAccess: true }))
      .rejects.toThrow('cannot change agent authority')
    expect(updateAgent).not.toHaveBeenCalled()
  })

  it('keeps a Space-scoped session inside its workspace', async () => {
    const create = vi.fn(async () => ({ sessionId: 's1' }))
    const list = vi.fn(async () => ({ items: [{ sessionId: 's1', cwd: '/home/space-a/proyectos', updatedAt: 1, running: false, blank: false }] }))
    const prompt = vi.fn(async () => ({ accepted: true }))
    const spaces = { list: async () => [{ id: 'space-a', workspaceId: 'ws-a' }] }
    const ctx = {
      get: (name: string) => name === 'workspaceRegistry'
        ? { list: () => [{ id: 'ws-a', path: '/home/space-a' }, { id: 'ws-b', path: '/home/space-b' }] }
        : name === 'sessionController'
          ? { create, list, prompt }
          : name === 'faberloomSpaces' ? spaces : undefined,
      faberloomSpaces: spaces,
      faberloomBoard: { bulkApprovalOffered: () => false },
    } as unknown as Context
    const host = new FaberLoomToolHost(ctx, OWNER, null, 'co-1', 'space-a')

    await expect(host.call('faberloom_session_create', { workspaceId: 'ws-b' }))
      .rejects.toThrow('scoped to another Space')
    await expect(host.call('faberloom_session_create', { cwd: '/home/space-b' }))
      .rejects.toThrow('scoped to another Space')
    await expect(host.call('faberloom_session_create', {})).resolves.toBeDefined()
    expect(create).toHaveBeenCalledWith({ workspaceId: 'ws-a' })
    await expect(host.call('faberloom_session_send', { sessionId: 's1', text: 'hola' })).resolves.toBeDefined()
    expect(prompt).toHaveBeenCalledTimes(1)
  })
})
