import { describe, expect, it, vi } from 'vitest'
import type { SubagentCapabilities } from '@deepseek-ai/dsh-subagent'
import { apply, type Config } from '../src/index.ts'

interface CapturedTool {
  readonly name: string
  readonly execute: (args: never, exec?: never) => Promise<unknown>
  readonly output: { render: (args: never, value: never) => readonly { type: string; text?: string }[] }
  readonly presentCall: (args: never) => unknown
}

const CWD = '/home/space-a'

/** Add the caller's working directory when the case does not name one. */
function withCaller(exec: unknown): unknown {
  const typed = exec as { agent?: { session?: { header?: { cwd?: string } } } } | undefined
  if (typed?.agent === undefined) return exec
  const session = typed.agent.session ?? {}
  const header = session.header ?? { cwd: CWD }
  return { ...typed, agent: { ...typed.agent, session: { ...session, header } } }
}

/** Boot the product tools over a stub registry and capture the definitions. */
function harness(config: Config, services: Record<string, unknown> = {}): Map<string, CapturedTool> {
  const registered = new Map<string, CapturedTool>()
  const merged = { ...DEFAULTS, ...services }
  const ctx = {
    tools: { register: (definition: CapturedTool) => {
      registered.set(definition.name, { ...definition, execute: (args, exec) => definition.execute(args, withCaller(exec) as never) })
      return () => {}
    } },
    get: (name: string) => merged[name],
    effect: (callback: () => unknown) => { callback(); return () => {} },
  }
  apply(ctx as never, config)
  return registered
}

const CONFIG: Config = { ownerId: 'compras2@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }

/** A deterministic space reference the ask tool composes its brief from. */
function fakeReference(agentId: string | undefined) {
  return {
    space: { id: 'space-formats', title: 'Formatos de documentos' },
    context: {
      resolved: { plantilla: 'informe mensual', tono: 'formal' },
      conflicts: [],
      sources: ['space-formats'],
      excluded: [],
      dataSources: [],
      directives: ['Directiva MWT: consulta el MCP de MWT.ONE para la empresa co-sondel.'],
    },
    memory: [{ id: 'm1', spaceIds: ['space-formats'], text: 'usar encabezado institucional', createdAt: '2026-10-03T00:00:00.000Z' }],
    entries: [{ id: 'e1', title: 'Regla de plantilla', body: 'La plantilla mensual manda.', version: 3, authorId: 'compras2@sondelsa.com', updatedAt: '2026-10-03T00:00:00.000Z' }],
    files: [],
    agentId,
    workspaceId: undefined,
  }
}

/** A fake subagents runtime that records the start request and disposes on demand. */
function fakeSubagents(capabilities: SubagentCapabilities = { agentOptions: false, outputSchema: false, depthLimit: false, toolFilter: false, persona: false }, stopReason = 'completed') {
  const dispose = vi.fn(async () => {})
  const run = {
    id: 'child-session-1',
    result: Promise.resolve({
      output: [{ type: 'text', text: 'Usa la plantilla mensual.' }],
      stopReason,
    }),
    dispose,
  }
  const start = vi.fn(async () => run)
  const startContinuable = vi.fn(async () => ({ childId: 'child-cont', messageId: 'msg-cont' }))
  const sendMessage = vi.fn(async () => 'msg-1')
  return { start, dispose, service: { getProvider: vi.fn(() => ({ name: 'spawn', capabilities })), start, startContinuable, sendMessage } }
}

const OWNER = CONFIG.ownerId as string
const GRANT = [{ name: 'Formatos', agentId: 'agent-formatos' }, { name: 'Otro', agentId: 'agent-x' }]

/** The Space's responsible agent. */
const TARGET = {
  id: 'agent-formatos', name: 'Agente de formatos', responsibility: 'Mantener las plantillas de reportes',
  skills: ['reportes'], spaceId: 'space-a', active: true, ownerId: OWNER, subagents: [],
}
/** The caller session's catalog agent, with explicit grants. */
const CALLER = {
  id: 'agent-caller', name: 'Llamante', responsibility: 'Llamar', skills: [],
  spaceId: 'space-a', active: true, ownerId: OWNER, subagents: GRANT,
}
/** An alternate target the override names. */
const ALT = {
  id: 'agent-x', name: 'Otro', responsibility: 'Otra cosa', skills: [],
  spaceId: 'space-a', active: true, ownerId: OWNER, subagents: [],
}

const SPACE_RECORD = { id: 'space-formats', title: 'Formatos de documentos', agentId: 'agent-formatos', ownerId: OWNER }

const SPACES = {
  get: vi.fn(async (_actor: unknown, id: string) => {
    if (id !== 'space-formats') throw new Error('faberloom: space access denied')
    return SPACE_RECORD
  }),
  reference: vi.fn(async () => fakeReference('agent-formatos')),
  list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-1', agentId: 'agent-caller' }]),
}

const AGENTS = {
  getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? CALLER : id === 'agent-x' ? ALT : TARGET),
}

const PLANE = {
  resolve: vi.fn(() => ({ persona: 'x', toolFilter: undefined, provider: undefined, model: undefined, skills: [] })),
  allowsSubagent: vi.fn((caller: { subagents: readonly { agentId: string }[] }, id: string) =>
    caller.subagents.some(entry => entry.agentId === id)),
}

const REGISTRY = { list: () => [{ id: 'ws-1', path: CWD }] }

const DEFAULTS: Record<string, unknown> = {
  faberloomSpaces: SPACES,
  faberloomAgents: AGENTS,
  faberloomAgentPlane: PLANE,
  workspaceRegistry: REGISTRY,
}

/** A caller session in the mirrored Space. */
function exec(overrides: {
  readonly session?: { readonly id?: string; readonly header?: { readonly cwd?: string } }
  readonly agent?: unknown
} = {}) {
  return {
    agent: overrides.agent ?? { id: 'parent', session: overrides.session ?? { header: { cwd: CWD } } },
    signal: new AbortController().signal,
  }
}

describe('faberloom_spaces_ask', () => {
  it('briefs and delegates to the responsible agent, then returns its answer', async () => {
    const subs = fakeSubagents()
    const tools = harness(CONFIG, { subagents: subs.service })
    const ask = tools.get('faberloom_spaces_ask')!
    const caller = exec()

    const result = await ask.execute({ spaceId: 'space-formats', question: '¿qué plantilla uso?' } as never, caller as never)

    expect(subs.start).toHaveBeenCalledTimes(1)
    const call = subs.start.mock.calls[0] as unknown as [string, { prompt: { text: string }[]; parent: unknown; signal: unknown }]
    expect(call[0]).toBe('spawn')
    expect(call[1].parent).toMatchObject({ id: 'parent' })
    expect(call[1].signal).toBe(caller.signal)
    const brief = call[1].prompt[0]!.text
    expect(brief).toContain('Mantener las plantillas de reportes')
    expect(brief).toContain('reportes')
    expect(brief).toContain('plantilla=informe mensual')
    expect(brief).toContain('usar encabezado institucional')
    expect(brief).toContain('Contexto curado: Regla de plantilla: La plantilla mensual manda.')
    expect(brief).toContain('Otro agente te consulta: ¿qué plantilla uso?')
    expect(subs.dispose).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      spaceId: 'space-formats',
      agentId: 'agent-formatos',
      answer: 'Usa la plantilla mensual.',
      childSessionId: 'child-session-1',
      stopReason: 'completed',
    })

    const text = ask.output.render({} as never, result as never)[0]?.text ?? ''
    expect(text).toContain('agent-formatos')
    expect(text).toContain('Usa la plantilla mensual.')
  })

  it('fails loud when the delegated run does not complete', async () => {
    const subs = fakeSubagents(undefined, 'aborted')
    const tools = harness(CONFIG, { subagents: subs.service })
    await expect(tools.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('no completó la respuesta')
    expect(subs.dispose).toHaveBeenCalledTimes(1)
  })

  it('uses an explicit agent override when the space has none responsible', async () => {
    const subs = fakeSubagents()
    const spaces = {
      get: vi.fn(async () => ({ ...SPACE_RECORD, agentId: undefined })),
      reference: vi.fn(async () => fakeReference(undefined)),
      list: SPACES.list,
    }
    const tools = harness(CONFIG, { faberloomSpaces: spaces, subagents: subs.service })

    const result = await tools.get('faberloom_spaces_ask')!.execute(
      { spaceId: 'space-formats', question: 'x', agentId: 'agent-x' } as never,
      exec() as never,
    ) as { agentId: string }
    expect(AGENTS.getAgent).toHaveBeenCalledWith('agent-x')
    expect(result.agentId).toBe('agent-x')
  })

  it('fails loud when the space has no responsible agent', async () => {
    const subs = fakeSubagents()
    const spaces = {
      get: vi.fn(async () => ({ ...SPACE_RECORD, agentId: undefined })),
      reference: vi.fn(async () => fakeReference(undefined)),
      list: SPACES.list,
    }
    const tools = harness(CONFIG, { faberloomSpaces: spaces, subagents: subs.service })
    await expect(tools.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('no tiene un agente responsable')
    expect(subs.start).not.toHaveBeenCalled()
  })

  it('surfaces the space access denial before delegating', async () => {
    const subs = fakeSubagents()
    const spaces = {
      get: vi.fn(async () => { throw new Error('faberloom: space access denied') }),
      reference: vi.fn(),
      list: SPACES.list,
    }
    const tools = harness(CONFIG, { faberloomSpaces: spaces, subagents: subs.service })
    await expect(tools.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-x', question: 'x' } as never, exec() as never))
      .rejects.toThrow('space access denied')
    expect(subs.start).not.toHaveBeenCalled()
  })

  it('fails loud when the configured provider is not registered', async () => {
    const subs = { getProvider: vi.fn(() => undefined), start: vi.fn() }
    const tools = harness(Object.assign({}, CONFIG, { askProvider: 'acp' }), { subagents: subs })
    await expect(tools.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('"acp" is not registered')
  })

  it('starts a durable consultation and records it', async () => {
    const subs = fakeSubagents({ agentOptions: true, outputSchema: true, depthLimit: true, toolFilter: true, persona: true })
    const runtime = { record: vi.fn(async () => ({})) }
    const tools = harness(CONFIG, { subagents: subs.service, faberloomAgentRuntime: runtime })
    const result = await tools.get('faberloom_spaces_ask')!.execute(
      { spaceId: 'space-formats', question: 'x', continuable: true } as never,
      exec({ session: { id: 'sess-1', header: { cwd: CWD } } }) as never,
    ) as { childSessionId: string; stopReason: string }
    expect(result).toMatchObject({ childSessionId: 'child-cont', stopReason: 'continuable' })
    expect(runtime.record).toHaveBeenCalledWith(OWNER, expect.objectContaining({
      spaceId: 'space-formats', callerSessionId: 'sess-1', childSessionId: 'child-cont',
    }))
    expect(subs.start).not.toHaveBeenCalled()
  })

  it('continues a recorded durable consultation after revalidating authority', async () => {
    const subs = fakeSubagents()
    const runtime = { consultation: vi.fn(async () => ({ spaceId: 'space-formats', callerSessionId: 'sess-1', childSessionId: 'child-cont', label: 'L', createdAt: 'c', updatedAt: 'u' })) }
    const tools = harness(CONFIG, { subagents: subs.service, faberloomAgentRuntime: runtime })
    const result = await tools.get('faberloom_spaces_followup')!.execute(
      { spaceId: 'space-formats', question: 'y' } as never,
      exec({ session: { header: { cwd: CWD } } }) as never,
    )
    expect(result).toMatchObject({ childSessionId: 'child-cont', status: 'sent' })
    expect(subs.service.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('refuses a follow-up with no recorded consultation', async () => {
    const subs = fakeSubagents()
    const runtime = { consultation: vi.fn(async () => undefined) }
    const tools = harness(CONFIG, { subagents: subs.service, faberloomAgentRuntime: runtime })
    await expect(tools.get('faberloom_spaces_followup')!.execute({ spaceId: 'space-formats', question: 'y' } as never, exec() as never))
      .rejects.toThrow('no hay una consulta continuable')
  })

  it('revalidates a follow-up and denies without identity or with an inactive target', async () => {
    const subs = fakeSubagents()
    const runtime = { consultation: vi.fn(async () => ({ spaceId: 'space-formats', callerSessionId: 'sess-1', childSessionId: 'child-cont' })) }
    const tools = harness(CONFIG, { subagents: subs.service, faberloomAgentRuntime: runtime })
    await expect(tools.get('faberloom_spaces_followup')!.execute(
      { spaceId: 'space-formats', question: 'y' } as never,
      exec({ session: { header: {} } }) as never,
    )).rejects.toThrow('no se pudo verificar el espacio')
    expect(runtime.consultation).not.toHaveBeenCalled()
    expect(subs.service.sendMessage).not.toHaveBeenCalled()

    const inactive = harness(CONFIG, {
      subagents: subs.service,
      faberloomAgentRuntime: runtime,
      faberloomAgents: { getAgent: vi.fn(async () => ({ ...TARGET, active: false })) },
    })
    await expect(inactive.get('faberloom_spaces_followup')!.execute(
      { spaceId: 'space-formats', question: 'y' } as never,
      exec() as never,
    )).rejects.toThrow('inactivo')
    expect(subs.service.sendMessage).not.toHaveBeenCalled()
  })

  it('enforces the responsible agent capability plane on the child', async () => {
    const subs = fakeSubagents({ agentOptions: true, outputSchema: true, depthLimit: true, toolFilter: true, persona: true })
    const plane = {
      resolve: vi.fn(() => ({
        persona: 'Mantener las plantillas',
        toolFilter: { deny: ['mcp__sicop__licitaciones'] },
        provider: 'deepseek',
        model: 'deepseek-v4-pro',
        skills: [],
      })),
      allowsSubagent: vi.fn(() => true),
    }
    const toolsService = { schemas: () => [{ name: 'mcp__sicop__licitaciones' }, { name: 'web_search' }, { name: 'read' }] }
    const registry = harness(CONFIG, { subagents: subs.service, faberloomAgentPlane: plane, tools: toolsService })
    await registry.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never)

    expect(plane.resolve).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'agent-formatos' }),
      { mcp: { sicop: ['mcp__sicop__licitaciones'] }, web: ['web_search'] },
    )
    const call = subs.start.mock.calls[0] as unknown as [string, { toolFilter?: unknown; persona?: unknown; agentOptions?: unknown }]
    expect(call[1].toolFilter).toEqual({ deny: ['mcp__sicop__licitaciones'] })
    expect(call[1].persona).toBe('Mantener las plantillas')
    expect(call[1].agentOptions).toEqual({ provider: 'deepseek', model: 'deepseek-v4-pro' })
  })

  it('carries the consulted agent credential reference, and none for an unkeyed agent', async () => {
    const subs = fakeSubagents({ agentOptions: true, outputSchema: true, depthLimit: true, toolFilter: true, persona: true })
    const plane = {
      resolve: () => ({
        persona: 'Mantener las plantillas', toolFilter: undefined, provider: 'openai', model: 'gpt-4o',
        credentialRef: 'FABERLOOM_AGENT_API_KEY_41', skills: [],
      }),
      allowsSubagent: () => true,
    }
    const registry = harness(CONFIG, { subagents: subs.service, faberloomAgentPlane: plane })
    await registry.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never)
    const keyed = subs.start.mock.calls[0] as unknown as [string, { agentOptions?: unknown }]
    expect(keyed[1].agentOptions).toEqual({
      provider: 'openai', model: 'gpt-4o', credentialRef: 'FABERLOOM_AGENT_API_KEY_41',
    })

    const unkeyed = fakeSubagents({ agentOptions: true, outputSchema: true, depthLimit: true, toolFilter: true, persona: true })
    const planeNoKey = {
      resolve: () => ({
        persona: 'Mantener las plantillas', toolFilter: undefined, provider: 'openai', model: 'gpt-4o',
        credentialRef: undefined, skills: [],
      }),
      allowsSubagent: () => true,
    }
    const unkeyedTools = harness(CONFIG, { subagents: unkeyed.service, faberloomAgentPlane: planeNoKey })
    await unkeyedTools.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never)
    const withoutKey = unkeyed.start.mock.calls[0] as unknown as [string, { agentOptions?: unknown }]
    expect(withoutKey[1].agentOptions).toEqual({ provider: 'openai', model: 'gpt-4o' })
  })

  it('fails loud when the provider cannot enforce a needed tool mask', async () => {
    const subs = fakeSubagents({ agentOptions: false, outputSchema: false, depthLimit: false, toolFilter: false, persona: false })
    const plane = {
      resolve: () => ({ persona: 'x', toolFilter: { deny: ['mcp__sicop__licitaciones'] }, provider: undefined, model: undefined, skills: [] }),
      allowsSubagent: () => true,
    }
    const toolsService = { schemas: () => [{ name: 'mcp__sicop__licitaciones' }] }
    const registry = harness(CONFIG, { subagents: subs.service, faberloomAgentPlane: plane, tools: toolsService })
    await expect(registry.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('cannot enforce the agent capability plane')
    expect(subs.start).not.toHaveBeenCalled()
  })

  it('refuses a consultation the caller agent does not allow', async () => {
    const subs = fakeSubagents({ agentOptions: true, outputSchema: true, depthLimit: true, toolFilter: true, persona: true })
    const plane = {
      resolve: vi.fn(() => ({ persona: 'x', toolFilter: undefined, provider: undefined, model: undefined, skills: [] })),
      allowsSubagent: vi.fn(() => false),
    }
    const ask = harness(CONFIG, { subagents: subs.service, faberloomAgentPlane: plane })
    await expect(ask.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('no tiene permitido consultar')
    expect(plane.allowsSubagent).toHaveBeenCalledWith(expect.objectContaining({ id: 'agent-caller' }), 'agent-formatos')
    expect(subs.start).not.toHaveBeenCalled()
  })

  it('allows a consultation the caller lists and denies one whose Space cannot be verified', async () => {
    const subs = fakeSubagents({ agentOptions: true, outputSchema: true, depthLimit: true, toolFilter: true, persona: true })
    const plane = {
      resolve: vi.fn(() => ({ persona: 'x', toolFilter: undefined, provider: undefined, model: undefined, skills: [] })),
      allowsSubagent: vi.fn(() => true),
    }
    const ask = harness(CONFIG, { subagents: subs.service, faberloomAgentPlane: plane })
    await ask.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never)
    expect(plane.allowsSubagent).toHaveBeenCalledWith(expect.objectContaining({ id: 'agent-caller' }), 'agent-formatos')
    expect(subs.start).toHaveBeenCalledTimes(1)

    // A session whose cwd is not a mirrored workspace has no verifiable identity.
    const outsideSubs = fakeSubagents()
    const outside = harness(CONFIG, {
      subagents: outsideSubs.service,
      faberloomAgentPlane: plane,
      workspaceRegistry: { list: () => [{ id: 'ws-2', path: '/home/OTRO' }] },
    })
    await expect(outside.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('no se pudo verificar el espacio del llamador')
    expect(outsideSubs.start).not.toHaveBeenCalled()
  })

  it('denies a caller without a working directory and a target that is inactive', async () => {
    const subs = fakeSubagents()
    const noCwd = harness(CONFIG, { subagents: subs.service })
    await expect(noCwd.get('faberloom_spaces_ask')!.execute(
      { spaceId: 'space-formats', question: 'x' } as never,
      exec({ session: { header: {} } }) as never,
    )).rejects.toThrow('no se pudo verificar el espacio del llamador')

    const inactive = harness(CONFIG, {
      subagents: subs.service,
      faberloomAgents: { getAgent: vi.fn(async () => ({ ...TARGET, active: false })) },
    })
    await expect(inactive.get('faberloom_spaces_ask')!.execute({ spaceId: 'space-formats', question: 'x' } as never, exec() as never))
      .rejects.toThrow('inactivo')
    expect(subs.start).not.toHaveBeenCalled()
  })

  it('fails loud without a calling agent or a mounted subagents service', async () => {
    const subs = fakeSubagents()
    const tools = harness(CONFIG, { subagents: subs.service })
    await expect(tools.get('faberloom_spaces_ask')!.execute(
      { spaceId: 'space-formats', question: 'x' } as never,
      { agent: undefined, signal: new AbortController().signal } as never,
    )).rejects.toThrow('requires a calling agent')

    const noSubs = harness(CONFIG)
    await expect(noSubs.get('faberloom_spaces_ask')!.execute(
      { spaceId: 'space-formats', question: 'x' } as never,
      exec() as never,
    )).rejects.toThrow('subagents service is not mounted')
  })
})
