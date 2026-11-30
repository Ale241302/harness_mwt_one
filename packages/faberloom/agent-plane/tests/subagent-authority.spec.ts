/**
 * W1.1: delegation authority fails closed. An empty allowlist authorizes
 * nothing, and a grant only covers a resolved, active target in the caller's
 * own Space.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { subagentGranted, type FaberLoomAgent } from '@deepseek-ai/dsh-faberloom-agents'
import FaberLoomAgentPlane from '../src/index.ts'

/** A catalog agent with every field the authority check reads. */
function agent(patch: Partial<FaberLoomAgent> = {}): FaberLoomAgent {
  return {
    id: 'agent-caller' as FaberLoomAgent['id'],
    name: 'Llamante',
    responsibility: 'Mantener las reglas',
    spaceId: 'space-a',
    detached: false,
    ownerId: 'owner@test',
    seeded: false,
    origin: 'scratch',
    originRef: undefined,
    baseAgentId: undefined,
    skills: [],
    tools: [],
    subagents: [],
    provider: undefined,
    model: undefined,
    webAccess: true,
    mwtMcp: true,
    sicopMcp: true,
    hasApiKey: false,
    mailConnectionIds: [],
    policy: { primary: undefined, exclusive: false, fallbacks: [], escalation: undefined, budget: undefined },
    lessons: [],
    active: true,
    version: 1,
    createdAt: '2026-10-08T00:00:00.000Z',
    updatedAt: '2026-10-08T00:00:00.000Z',
    ...patch,
  } as unknown as FaberLoomAgent
}

/** Boot the plane service. */
async function harness(): Promise<FaberLoomAgentPlane> {
  const ctx = new Context()
  await ctx.plugin(FaberLoomAgentPlane, {})
  return ctx.faberloomAgentPlane
}

const GRANT = [{ name: 'Destino', agentId: 'agent-target' as FaberLoomAgent['id'] }]

/** A target the caller explicitly grants. */
const GRANTED: FaberLoomAgent = agent({
  id: 'agent-target' as FaberLoomAgent['id'],
  name: 'Destino',
  spaceId: 'space-a',
})

describe('W1.1 subagent authority', () => {
  it('denies an empty allowlist even when the target resolves', async () => {
    const plane = await harness()
    expect(plane.allowsSubagent(agent(), 'agent-target')).toBe(false)
    expect(subagentGranted(agent(), 'agent-target', GRANTED)).toBe(false)
  })

  it('denies a destination the caller does not list', async () => {
    const caller = agent({ subagents: GRANT })
    expect(subagentGranted(caller, 'agent-desconocido', undefined)).toBe(false)
  })

  it('denies a target whose identity does not match the requested id', async () => {
    const caller = agent({ subagents: GRANT })
    expect(subagentGranted(caller, 'agent-target', agent({ id: 'agent-otro' as FaberLoomAgent['id'] }))).toBe(false)
  })

  it('denies a listed target in another Space', async () => {
    const caller = agent({ subagents: GRANT })
    expect(subagentGranted(caller, 'agent-target', agent({ id: 'agent-target' as FaberLoomAgent['id'], spaceId: 'space-b' }))).toBe(false)
  })

  it('denies an inactive target', async () => {
    const caller = agent({ subagents: GRANT })
    expect(subagentGranted(caller, 'agent-target', agent({ id: 'agent-target' as FaberLoomAgent['id'], active: false }))).toBe(false)
  })

  it('authorizes an explicit, active, same-Space target', async () => {
    const caller = agent({ subagents: GRANT })
    expect(subagentGranted(caller, 'agent-target', GRANTED)).toBe(true)
  })

  it('keeps a detached caller bound to its explicit grant', async () => {
    const caller = agent({ spaceId: undefined, subagents: GRANT })
    expect(subagentGranted(caller, 'agent-target', agent({ id: 'agent-target' as FaberLoomAgent['id'], spaceId: 'space-b' }))).toBe(true)
  })
})
