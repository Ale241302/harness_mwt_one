/**
 * W1.1: every consultation and agent-action route denies on the server. The
 * consultation tools (`faberloom_spaces_ask`, `faberloom_spaces_followup`) and
 * the agent action tools are the runtime entry points, so a denial here covers
 * UI, API, MCP, flows, and routines that reach them.
 */
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { SubagentCapabilities } from '@deepseek-ai/dsh-subagent'
import FaberLoomAgentPlane from '../../agent-plane/src/index.ts'
import { resolveCallerAgentId } from '../src/plane.ts'
import { apply, type Config } from '../src/index.ts'

interface CapturedTool {
  readonly name: string
  readonly execute: (args: never, exec?: never) => Promise<unknown>
}

/** Boot the product tools over a stub registry and capture the definitions. */
function harness(config: Config, services: Record<string, unknown> = {}): Map<string, CapturedTool> {
  const registered = new Map<string, CapturedTool>()
  const ctx = {
    tools: { register: (definition: CapturedTool) => { registered.set(definition.name, definition); return () => {} } },
    get: (name: string) => services[name],
    effect: (callback: () => unknown) => { callback(); return () => {} },
  }
  apply(ctx as never, config)
  return registered
}

const CONFIG: Config = { ownerId: 'compras2@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }

/** A space reference pointing at the requested agent. */
function reference(agentId: string) {
  return {
    space: { id: 'space-a', title: 'Espacio propio' },
    context: { resolved: {}, conflicts: [], sources: ['space-a'], excluded: [], dataSources: [], directives: [] },
    memory: [],
    entries: [],
    files: [],
    agentId,
    workspaceId: undefined,
  }
}

/** A fake subagents runtime that records start attempts. */
function fakeSubagents() {
  const start = vi.fn(async () => ({
    id: 'child',
    result: Promise.resolve({ output: [{ type: 'text', text: 'respuesta' }], stopReason: 'completed' }),
    dispose: vi.fn(async () => {}),
  }))
  return {
    start,
    service: {
      getProvider: vi.fn(() => ({
        name: 'spawn',
        capabilities: {
          agentOptions: false, outputSchema: false, depthLimit: false, toolFilter: false, persona: false,
        } satisfies SubagentCapabilities,
      })),
      start,
      startContinuable: vi.fn(async () => ({ childId: 'c', messageId: 'm' })),
      sendMessage: vi.fn(async () => 'm'),
    },
  }
}

/** A caller agent in Space A with an explicit grant to the target. */
function caller(spaceId: string | undefined) {
  return {
    id: 'agent-caller',
    name: 'Llamante',
    responsibility: 'Llamar',
    spaceId,
    active: true,
    skills: [],
    subagents: [{ name: 'Destino', agentId: 'agent-target' }],
  }
}

/** A target agent in the requested Space. */
function target(spaceId: string | undefined) {
  return {
    id: 'agent-target',
    name: 'Destino confidencial',
    responsibility: 'Responder',
    spaceId,
    active: true,
    skills: [],
    subagents: [],
  }
}

const CWD = '/home/space-a'

/** Boot the tool with the real plane and a caller session inside a mirrored Space. */
async function withPlane(options: {
  readonly callerSpace: string | undefined
  readonly targetSpace: string | undefined
  readonly plane?: boolean
  readonly registry?: boolean
  readonly spacesAgentId?: string
  readonly targetAgentId?: string
}) {
  const plane = new FaberLoomAgentPlane(new Context())
  const subs = fakeSubagents()
  const targetAgentId = options.targetAgentId ?? 'agent-target'
  const agents = {
    getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? caller(options.callerSpace) : target(options.targetSpace)),
  }
  const services: Record<string, unknown> = {
    faberloomSpaces: {
      get: vi.fn(async () => ({ id: 'space-a', title: 'Espacio propio', agentId: targetAgentId, ownerId: 'compras2@sondelsa.com' })),
      reference: vi.fn(async () => reference(targetAgentId)),
      list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: options.spacesAgentId ?? 'agent-caller' }]),
    },
    faberloomAgents: agents,
    subagents: subs.service,
  }
  if (options.plane !== false) services.faberloomAgentPlane = plane
  if (options.registry !== false) services.workspaceRegistry = { list: () => [{ id: 'ws-a', path: CWD }] }
  const tools = harness(CONFIG, services)
  const exec = { agent: { id: 'parent', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
  return { ask: tools.get('faberloom_spaces_ask')!, start: subs.start, exec }
}

describe('W1.1 deny matrix', () => {
  it('denies a cross-Space consultation and does not reveal the target title', async () => {
    const { ask, start, exec } = await withPlane({ callerSpace: 'space-a', targetSpace: 'space-b' })
    const error = await ask.execute({ spaceId: 'space-b', question: 'x' } as never, exec as never).catch((reason: unknown) => reason as Error)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('no tiene permitido consultar')
    expect((error as Error).message).not.toContain('Destino confidencial')
    expect(start).not.toHaveBeenCalled()
  })

  it('denies when the caller authority cannot be verified', async () => {
    const { ask, start, exec } = await withPlane({ callerSpace: 'space-a', targetSpace: 'space-b', plane: false })
    await expect(ask.execute({ spaceId: 'space-b', question: 'x' } as never, exec as never))
      .rejects.toThrow('no se pudo verificar la autoridad')
    expect(start).not.toHaveBeenCalled()
  })

  it('denies when the caller Space cannot be verified', async () => {
    const { ask, start, exec } = await withPlane({ callerSpace: 'space-a', targetSpace: 'space-b', registry: false })
    await expect(ask.execute({ spaceId: 'space-b', question: 'x' } as never, exec as never))
      .rejects.toThrow('no se pudo verificar el espacio')
    expect(start).not.toHaveBeenCalled()
  })

  it('allows the local positive control: the Space agent consults itself', async () => {
    const { ask, start, exec } = await withPlane({
      callerSpace: 'space-a', targetSpace: 'space-a', spacesAgentId: 'agent-target', targetAgentId: 'agent-target',
    })
    await expect(ask.execute({ spaceId: 'space-a', question: 'x' } as never, exec as never)).resolves.toMatchObject({ agentId: 'agent-target' })
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('allows an explicit same-Space grant', async () => {
    const { ask, start, exec } = await withPlane({ callerSpace: 'space-a', targetSpace: 'space-a' })
    await expect(ask.execute({ spaceId: 'space-a', question: 'x' } as never, exec as never)).resolves.toMatchObject({ agentId: 'agent-target' })
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('denies crossing a Space boundary and allows the same Space or a personal detached agent', async () => {
    const delegate = vi.fn(async () => ({ status: 'selected', modelId: 'm', reason: 'r' }))
    const makeAgents = (targetSpace: string | undefined) => ({
      getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? caller('space-a') : {
        ...target(targetSpace), ownerId: 'compras2@sondelsa.com',
      }),
      delegate,
    })
    const services = {
      faberloomSpaces: { list: async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }] },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    }
    const inside = harness(CONFIG, { ...services, faberloomAgents: makeAgents('space-b') })
    await expect(inside.get('faberloom_agents_delegate')!.execute(
      { id: 'agent-target', subagent: 'Destino', task: 't' } as never,
      { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal } as never,
    )).rejects.toThrow('no puede actuar sobre un agente de otro espacio')
    expect(delegate).not.toHaveBeenCalled()

    const sameSpace = harness(CONFIG, { ...services, faberloomAgents: makeAgents('space-a') })
    await expect(sameSpace.get('faberloom_agents_delegate')!.execute(
      { id: 'agent-target', subagent: 'Destino', task: 't' } as never,
      { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal } as never,
    )).resolves.toMatchObject({ status: 'selected' })
    expect(delegate).toHaveBeenCalledTimes(1)

    const detached = {
      getAgent: vi.fn(async () => ({
        ...target(undefined), ownerId: 'compras2@sondelsa.com',
      })),
      delegate,
    }
    const outside = harness(CONFIG, { faberloomAgents: detached })
    await expect(outside.get('faberloom_agents_delegate')!.execute(
      { id: 'agent-target', subagent: 'Destino', task: 't' } as never,
      { agent: { id: 'p' }, signal: new AbortController().signal } as never,
    )).resolves.toMatchObject({ status: 'selected' })
    expect(delegate).toHaveBeenCalledTimes(2)
  })

  it('denies a Space agent expanding its own authority fields', async () => {
    const updateAgent = vi.fn()
    const agents = {
      getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? caller('space-a') : {
        ...target('space-a'), ownerId: 'compras2@sondelsa.com',
      }),
      updateAgent,
    }
    const tools = harness(CONFIG, {
      faberloomAgents: agents,
      faberloomSpaces: { list: async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }] },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    await expect(tools.get('faberloom_agents_update')!.execute(
      { id: 'agent-target', subagents: [{ name: 'Otro', agentId: 'agent-target' }] } as never,
      { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal } as never,
    )).rejects.toThrow('no cambia la autoridad')
    expect(updateAgent).not.toHaveBeenCalled()
  })

  it('denies duplicating into another Space and pins a same-Space copy', async () => {
    const duplicateAgent = vi.fn(async () => ({ id: 'copy' }))
    const agents = {
      getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? caller('space-a') : target('space-a')),
      duplicateAgent,
    }
    const tools = harness(CONFIG, {
      faberloomAgents: agents,
      faberloomSpaces: { list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]) },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    const exec = { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
    await expect(tools.get('faberloom_agents_duplicate')!.execute(
      { id: 'agent-target', name: 'copia', spaceId: 'space-b' } as never, exec as never,
    )).rejects.toThrow('no puede duplicar en otro espacio')
    await expect(tools.get('faberloom_agents_duplicate')!.execute(
      { id: 'agent-target', name: 'copia' } as never, exec as never,
    )).resolves.toMatchObject({ id: 'copy' })
    expect(duplicateAgent).toHaveBeenCalledWith('agent-target', expect.objectContaining({ spaceId: 'space-a' }))
  })

  it('denies editing another Space content, not just its responsible agent', async () => {
    const update = vi.fn()
    const tools = harness(CONFIG, {
      faberloomSpaces: {
        update,
        list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]),
      },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    await expect(tools.get('faberloom_spaces_update')!.execute(
      { id: 'space-b', title: 'otro' } as never,
      { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal } as never,
    )).rejects.toThrow('no puede modificar otro espacio')
    expect(update).not.toHaveBeenCalled()
  })

  it('allows same-Space administration, the declared boundary', async () => {
    const deactivateAgent = vi.fn(async (id: string) => ({ id, active: false }))
    const updateAgent = vi.fn(async (id: string) => ({ id, version: 2 }))
    const agents = {
      getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? caller('space-a') : target('space-a')),
      deactivateAgent,
      updateAgent,
    }
    const tools = harness(CONFIG, {
      faberloomAgents: agents,
      faberloomSpaces: { list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]) },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    const exec = { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
    await expect(tools.get('faberloom_agents_deactivate')!.execute({ id: 'agent-target' } as never, exec as never))
      .resolves.toMatchObject({ active: false })
    await expect(tools.get('faberloom_agents_update')!.execute(
      { id: 'agent-target', responsibility: 'nueva' } as never, exec as never,
    )).resolves.toMatchObject({ version: 2 })
    expect(deactivateAgent).toHaveBeenCalledWith('agent-target')
    expect(updateAgent).toHaveBeenCalledWith('agent-target', expect.objectContaining({ responsibility: 'nueva' }))

    await expect(tools.get('faberloom_agents_update')!.execute(
      { id: 'agent-target', webAccess: true } as never, exec as never,
    )).rejects.toThrow('no cambia la autoridad')
  })

  it('resolves only one unambiguous caller binding, including a subdirectory', () => {
    const spaces = [{ workspaceId: 'ws-1', agentId: 'agent-caller' }]
    expect(resolveCallerAgentId(spaces, [{ id: 'ws-1', path: '/home/space-a' }], '/home/space-a')).toBe('agent-caller')
    expect(resolveCallerAgentId(spaces, [{ id: 'ws-1', path: '/home/space-a/' }], '/home/space-a')).toBe('agent-caller')
    expect(resolveCallerAgentId(spaces, [{ id: 'ws-1', path: '/home/space-a' }], '/home/space-a/proyectos')).toBe('agent-caller')
    expect(resolveCallerAgentId(spaces, [
      { id: 'ws-1', path: '/home/space-a' }, { id: 'ws-2', path: '/home/space-a' },
    ], '/home/space-a')).toBeUndefined()
    expect(resolveCallerAgentId(spaces, [{ id: 'ws-1', path: '/home/space-a' }], '/home/space-b')).toBeUndefined()
    expect(resolveCallerAgentId([
      ...spaces, { workspaceId: 'ws-1', agentId: 'agent-2' },
    ], [{ id: 'ws-1', path: '/home/space-a' }], '/home/space-a')).toBeUndefined()
  })

  it('denies reassigning a responsible agent that belongs to another Space', async () => {
    const update = vi.fn()
    const spaces = {
      get: vi.fn(async () => ({ id: 'space-a', agentId: 'agent-a1' })),
      update,
      list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]),
    }
    const agents = { getAgent: vi.fn(async (id: string) => ({ ...target('space-b'), id })) }
    const tools = harness(CONFIG, {
      faberloomSpaces: spaces,
      faberloomAgents: agents,
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    await expect(tools.get('faberloom_spaces_update')!.execute(
      { id: 'space-a', agentId: 'agent-b1' } as never,
      { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal } as never,
    )).rejects.toThrow('el agente indicado pertenece a otro espacio')
    expect(update).not.toHaveBeenCalled()
  })

  it('denies creating an agent with authority or in another Space', async () => {
    const createAgent = vi.fn()
    const agents = { getAgent: vi.fn(async () => caller('space-a')), createAgent }
    const spaces = {
      list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]),
    }
    const tools = harness(CONFIG, {
      faberloomAgents: agents,
      faberloomSpaces: spaces,
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    const exec = { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
    await expect(tools.get('faberloom_agents_create')!.execute(
      { name: 'Nuevo', responsibility: 'r', spaceId: 'space-b' } as never, exec as never,
    )).rejects.toThrow('no puede crear agentes en otro espacio')
    await expect(tools.get('faberloom_agents_create')!.execute(
      { name: 'Nuevo', responsibility: 'r', webAccess: true } as never, exec as never,
    )).rejects.toThrow('no crea agentes con autoridad')
    expect(createAgent).not.toHaveBeenCalled()
  })

  it('denies moving a Space under a foreign parent when the caller Space has no agent', async () => {
    const update = vi.fn()
    const spaces = {
      get: vi.fn(async (_actor: unknown, id: string) => ({ id, agentId: undefined })),
      update,
      list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', title: 'A' }]),
    }
    const tools = harness(CONFIG, {
      faberloomSpaces: spaces,
      faberloomSessionAgent: {
        spaceIdFor: async () => 'space-a',
        readableSpaceIds: async () => new Set(['space-a', 'space-b']),
        writableSpaceIds: async () => new Set(['space-a']),
      },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    const exec = { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
    await expect(tools.get('faberloom_spaces_update')!.execute(
      { id: 'space-a', parentId: 'space-b' } as never, exec as never,
    )).rejects.toThrow('escribir')
    expect(update).not.toHaveBeenCalled()
  })

  it('denies creating an agent in another Space when the caller Space has no agent', async () => {
    const createAgent = vi.fn()
    const agents = { getAgent: vi.fn(), createAgent }
    const spaces = {
      get: vi.fn(async (_actor: unknown, id: string) => ({ id })),
      list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', title: 'A' }]),
    }
    const tools = harness(CONFIG, {
      faberloomAgents: agents,
      faberloomSpaces: spaces,
      faberloomSessionAgent: {
        spaceIdFor: async () => 'space-a',
        readableSpaceIds: async () => new Set(['space-a', 'space-b']),
        writableSpaceIds: async () => new Set(['space-a']),
      },
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    const exec = { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
    await expect(tools.get('faberloom_agents_create')!.execute(
      { name: 'Sonda', responsibility: 'r', spaceId: 'space-b', tools: ['bash'], webAccess: true } as never, exec as never,
    )).rejects.toThrow('escribir')
    expect(createAgent).not.toHaveBeenCalled()
  })

  it('denies a detached caller assigned to Space A consulting Space B', async () => {
    const plane = new FaberLoomAgentPlane(new Context())
    const subs = fakeSubagents()
    const agents = {
      getAgent: vi.fn(async (id: string) => id === 'agent-caller'
        ? { ...caller(undefined), subagents: [{ name: 'Destino', agentId: 'agent-target' }] }
        : target('space-b')),
    }
    const spaces = {
      get: vi.fn(async () => ({ id: 'space-a', agentId: 'agent-target' })),
      reference: vi.fn(async () => reference('agent-target')),
      list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]),
    }
    const tools = harness(CONFIG, {
      faberloomSpaces: spaces,
      faberloomAgents: agents,
      subagents: subs.service,
      faberloomAgentPlane: plane,
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    })
    await expect(tools.get('faberloom_spaces_ask')!.execute(
      { spaceId: 'space-a', question: 'x' } as never,
      { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal } as never,
    )).rejects.toThrow('no tiene permitido consultar')
    expect(subs.start).not.toHaveBeenCalled()
  })
})
