/**
 * W1.3: in single-user mode the server refuses every new share, while revoking
 * an existing grant stays available. The screen hides the controls; the server
 * is the actual defense.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'owner@muitowork.com'

/** The service graph the share writes would touch. */
function harness(options: { readonly singleUserMode?: boolean } = {}) {
  const space = { id: 'sp-1', ownerId: OWNER, title: 'Marluvas', agentId: 'agent-1' }
  const shares = {
    create: vi.fn(async () => ({})),
    updatePermissions: vi.fn(async () => ({})),
    revoke: vi.fn(async () => ({})),
    list: vi.fn(async () => ({ outgoing: [], incoming: [] })),
    can: vi.fn(async () => true),
  }
  const ctx = {
    faberloomSpaces: { get: vi.fn(async () => space), list: vi.fn(async () => [space]) },
    faberloomShares: shares,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn() },
    get: (name: string) => name === 'faberloomShares' ? shares : undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false, ...options })
  return { view, shares }
}

describe('W1.3 single-user sharing', () => {
  it('denies sharing a Space and creates no grant', async () => {
    const { view, shares } = harness()
    await expect(view.shareSpace('sp-1', ['guest@example.com'], ['view'])).rejects.toThrow('modo de usuario único')
    expect(shares.create).not.toHaveBeenCalled()
  })

  it('denies changing permissions and sharing workflows, agents, or skills', async () => {
    const { view, shares } = harness()
    await expect(view.setSpacePermissions('sp-1', 'guest@example.com', ['view'])).rejects.toThrow('modo de usuario único')
    await expect(view.shareWorkflow('wf-1', ['guest@example.com'], ['view'])).rejects.toThrow('modo de usuario único')
    await expect(view.shareAgent('agent-1', ['guest@example.com'], false)).rejects.toThrow('modo de usuario único')
    await expect(view.shareSkill('skill-1', ['guest@example.com'], false)).rejects.toThrow('modo de usuario único')
    expect(shares.create).not.toHaveBeenCalled()
    expect(shares.updatePermissions).not.toHaveBeenCalled()
  })

  it('keeps revoking an existing grant available', async () => {
    const { view, shares } = harness()
    await expect(view.revokeShareGrant('grant-1')).resolves.toEqual([])
    expect(shares.revoke).toHaveBeenCalledWith(OWNER, 'grant-1')
  })

  it('allows sharing only when the deployment explicitly enables it', async () => {
    const { view, shares } = harness({ singleUserMode: false })
    await expect(view.setSpacePermissions('sp-1', 'guest@example.com', ['view'])).resolves.toEqual([])
    expect(shares.updatePermissions).toHaveBeenCalled()
  })

  it('constructing the service with sharing enabled writes no grant', () => {
    // Leaving single-user mode is a boot-time config change, not a durable
    // write. The guard is that building the service calls no share mutation;
    // the only authority writer is an explicit share operation or a restore.
    const { shares } = harness({ singleUserMode: false })
    expect(shares.create).not.toHaveBeenCalled()
    expect(shares.updatePermissions).not.toHaveBeenCalled()
    expect(shares.revoke).not.toHaveBeenCalled()
  })
})
