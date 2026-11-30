/**
 * W1.5 — durable session provenance and Space isolation.
 *
 * A session records the Space it resolved to once and reads it before `cwd`. A
 * recorded Space whose workspace is no longer the session's folder quarantines
 * the session: no scope, every product path tool denied, and no silent adoption
 * of the folder's new owner. Mentions only route to agents of the readable
 * Spaces, and a legacy Space-agent assignment from another Space is refused.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import FaberLoomSessionAgent, { spaceScopeProjection } from '../src/index.ts'
import { validateStoredEvents } from '../../../session/session-persistence/src/storage-contract.ts'
import { MockAdapter, textResponse } from '../../../core/agent-loop/tests/mock-adapter.ts'

const OWNER = 'owner@test'

/** One Space record with the fields the scope reads. */
function space(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'sp-marluvas',
    ownerId: OWNER,
    companyId: undefined,
    title: 'Marluvas',
    parentId: undefined,
    inheritContext: true,
    excluded: [],
    members: [],
    context: {},
    prompt: '',
    sources: [],
    agentId: undefined,
    workspaceId: undefined,
    archived: false,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    version: 1,
    ...overrides,
  }
}

const SPACES = [
  space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas' }),
  space({ id: 'sp-costa', workspaceId: 'ws-2', parentId: 'sp-marluvas', title: 'Costa Rica' }),
  space({ id: 'sp-colombia', workspaceId: 'ws-3', parentId: 'sp-marluvas', title: 'Colombia' }),
  space({ id: 'sp-sondel', workspaceId: 'ws-4', parentId: 'sp-costa', title: 'Sondel' }),
]

const WORKSPACES = [
  { id: 'ws-1', path: '/home/SICOP' },
  { id: 'ws-2', path: '/home/CR' },
  { id: 'ws-3', path: '/home/CO' },
  { id: 'ws-4', path: '/home/SD' },
]

/** The install callback the fake agent captures. */
interface Captured {
  readonly ctx: Context
  readonly agent: Agent
  readonly appends: { type: string; data: Record<string, unknown> }[]
  readonly sections: { name: string; text: string | (() => string) }[]
}

/** A prompt/tool scope double; the composition installs into it. */
function scopeDouble() {
  const sections: { name: string; text: string | (() => string) }[] = []
  const restrict = vi.fn(() => vi.fn())
  return {
    systemPrompt: {
      getSectionOrder: () => 0,
      section: (input: { name: string; text: string | (() => string) }) => { sections.push(input); return () => {} },
    },
    tools: { restrict },
    sections,
    restrict,
  }
}

/**
 * Boot the service over fakes, with a session whose projection already records
 * `recorded`, or none.
 * @param options - cwd, recorded provenance, catalog, and service overrides.
 * @returns the context, the fake agent, and the recorded appends.
 */
async function harness(options: {
  readonly cwd: string | undefined
  readonly recorded?: { spaceId: string | null; agentId: string | null }
  readonly spaces?: readonly Record<string, unknown>[]
  readonly catalog?: readonly Record<string, unknown>[]
  readonly getAgent?: (id: string) => Promise<Record<string, unknown>>
  readonly effectiveMemory?: () => Promise<readonly never[]>
  readonly workspaces?: readonly { readonly id: string; readonly path: string }[]
}): Promise<Captured> {
  const installed = scopeDouble()
  const appends: { type: string; data: Record<string, unknown> }[] = []
  const grants: string[] = []
  let state = options.recorded ?? { spaceId: null, agentId: null }
  const agent = {
    session: {
      id: 'session-scope',
      header: { cwd: options.cwd, parentSession: undefined },
      append: (type: string, data: Record<string, unknown>) => {
        appends.push({ type, data })
        if (type === 'faberloom/session-scope') {
          state = { spaceId: data.spaceId as string, agentId: data.agentId as string | null }
        }
        if (type === 'faberloom/space-read-grant' && typeof data.spaceId === 'string' && !grants.includes(data.spaceId)) {
          grants.push(data.spaceId)
        }
        return { type, data }
      },
    },
    ctx: {
      on: vi.fn(() => vi.fn()),
      inject: vi.fn((_names: string[], cb: (scope: unknown) => void) => {
        cb(installed)
        return { dispose: vi.fn(async () => {}) }
      }),
    },
  }
  const ctx = new Context()
  const provide = (name: string, value: unknown): void => { (ctx.provide as (n: string, v: unknown) => void)(name, value) }
  const spaces = options.spaces ?? SPACES
  provide('workspaceRegistry', { list: () => options.workspaces ?? WORKSPACES })
  provide('faberloomSpaces', {
    list: async () => spaces,
    get: async (_actor: unknown, id: string) => {
      const found = spaces.find(candidate => candidate['id'] === id)
      if (found === undefined) throw new Error(`space ${id} not found`)
      return found
    },
    effectiveMemory: options.effectiveMemory ?? (async () => []),
    listMemory: async () => [],
    effectiveContext: async () => ({ resolved: {}, conflicts: [], sources: [], excluded: [], dataSources: [], directives: [] }),
    resolveWorkdir: async () => ({ kind: 'opaque', ref: 'fw_ref' }),
  })
  provide('faberloomAgents', {
    listAgents: async () => options.catalog ?? [],
    getAgent: options.getAgent ?? (async () => ({})),
  })
  provide('faberloomAgentPlane', {
    resolve: () => ({ persona: 'P', toolFilter: undefined, provider: undefined, model: undefined, skills: [] }),
  })
  provide('sessionProjections', {
    register: () => () => {},
    stateOf: (_session: unknown, key: string) => key === 'faberloomSessionScope'
      ? state
      : key === 'faberloomSpaceReads' ? { spaces: grants } : undefined,
  })
  provide('agents', { list: () => [agent] })
  provide('tools', { schemas: () => [] })
  await ctx.plugin(FaberLoomSessionAgent as never, { ownerId: OWNER, role: 'admin' } as never)
  await new Promise<void>((resolve) => { setTimeout(resolve, 400) })
  return { ctx, agent: agent as unknown as Agent, appends, sections: installed.sections }
}

const ownedContexts = new Set<Context>()
afterEach(async () => {
  await Promise.all([...ownedContexts].map(ctx => ctx.fiber.dispose()))
  ownedContexts.clear()
})

describe('W1.5 durable session provenance', () => {
  it('records the resolved Space once and reads it before the folder', async () => {
    const captured = await harness({ cwd: '/home/SICOP' })
    expect(captured.appends.filter(entry => entry.type === 'faberloom/session-scope')).toEqual([
      { type: 'faberloom/session-scope', data: { spaceId: 'sp-marluvas', agentId: null } },
    ])
    const scope = await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)
    expect(scope?.space.id).toBe('sp-marluvas')
  })

  it('keeps the recorded Space when another Space also claims the folder', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      recorded: { spaceId: 'sp-marluvas', agentId: null },
      spaces: [
        space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas' }),
        space({ id: 'sp-intruso', workspaceId: 'ws-1', title: 'Intruso en la carpeta' }),
      ],
    })
    const scope = await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)
    expect(scope?.space.id).toBe('sp-marluvas')
  })

  it('closes Space data when the composition fails before resolving', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      spaces: [space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas', agentId: 'agent-borrado' })],
      catalog: [],
      getAgent: async () => { throw new Error('agent record missing') },
    })
    expect(await captured.ctx.faberloomSessionAgent.readableSpaceIds(captured.agent)).toEqual(new Set())
    expect(await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)).toBeUndefined()
    const exec = {
      token: Symbol('tool'), callId: 'call-fail', name: 'read', arguments: { file_path: '/home/CO/nota.txt' },
      agent: captured.agent, signal: new AbortController().signal,
    }
    const decision = await (captured.ctx as unknown as {
      waterfall(context: unknown, name: string, exec: unknown, next: () => Promise<unknown>): Promise<unknown>
    }).waterfall(captured.ctx, 'tools/pre-execute', exec, async () => ({ kind: 'allow' }))
    expect(decision).toMatchObject({ kind: 'deny' })
  })

  it('keeps the owner surface for a registered folder with no Space', async () => {
    const captured = await harness({
      cwd: '/home/SIN-SPACE',
      workspaces: [{ id: 'ws-libre', path: '/home/SIN-SPACE' }],
    })
    expect(await captured.ctx.faberloomSessionAgent.readableSpaceIds(captured.agent)).toBeUndefined()
    expect(await captured.ctx.faberloomSessionAgent.writableSpaceIds(captured.agent)).toBeUndefined()
  })

  it('closes Space data while the session is a Space folder but not resolved yet', async () => {
    const captured = await harness({ cwd: '/home/SICOP' })
    const pending = { session: { id: 'session-pending', header: { cwd: '/home/CR' }, append: () => undefined } }
    expect(await captured.ctx.faberloomSessionAgent.readableSpaceIds(pending as never)).toEqual(new Set())
  })

  it('closes Space data when the scope read fails', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      spaces: [space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas' })],
      effectiveMemory: async () => { throw new Error('storage unavailable') },
    })
    expect(await captured.ctx.faberloomSessionAgent.readableSpaceIds(captured.agent)).toEqual(new Set())
    expect(captured.ctx.faberloomSessionAgent.denyForeignRead(captured.agent, 'read', { file_path: '/home/SICOP/x' }))
      .toContain('no se pudo leer')
  })

  it('builds the scope of the recorded Space even when another one claims the folder first', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      recorded: { spaceId: 'sp-marluvas', agentId: null },
      spaces: [
        space({ id: 'sp-intruso', workspaceId: 'ws-1', title: 'Intruso' }),
        space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas' }),
      ],
    })
    const scope = await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)
    expect(scope?.space.id).toBe('sp-marluvas')
  })

  it('quarantines a session whose recorded Space no longer owns its folder', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      recorded: { spaceId: 'sp-costa', agentId: null },
    })
    const service = captured.ctx.faberloomSessionAgent
    expect(await service.scopeFor(captured.agent)).toBeUndefined()
    expect(service.denyForeignRead(captured.agent, 'read', { file_path: '/home/CO/nota.txt' })).toContain('procedencia')
    expect(service.denyForeignRead(captured.agent, 'read', { file_path: '/home/SICOP/nota.txt' })).toContain('procedencia')
  })

  it('denies every tool through the pre-execute pipeline when quarantined', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      recorded: { spaceId: 'sp-costa', agentId: null },
    })
    const exec = {
      token: Symbol('tool'),
      callId: 'call-1',
      name: 'read',
      arguments: { file_path: '/home/SICOP/nota.txt' },
      agent: captured.agent,
      signal: new AbortController().signal,
    }
    const decision = await (captured.ctx as unknown as {
      waterfall(context: unknown, name: string, exec: unknown, next: () => Promise<unknown>): Promise<unknown>
    }).waterfall(captured.ctx, 'tools/pre-execute', exec, async () => ({ kind: 'allow' }))
    expect(decision).toMatchObject({ kind: 'deny' })
    expect(String((decision as { reason: string }).reason)).toContain('procedencia')
  })

  it('allows tools through the pipeline when the provenance matches', async () => {
    const captured = await harness({ cwd: '/home/SICOP' })
    const exec = {
      token: Symbol('tool'),
      callId: 'call-2',
      name: 'read',
      arguments: { file_path: '/home/SICOP/nota.txt' },
      agent: captured.agent,
      signal: new AbortController().signal,
    }
    const decision = await (captured.ctx as unknown as {
      waterfall(context: unknown, name: string, exec: unknown, next: () => Promise<unknown>): Promise<unknown>
    }).waterfall(captured.ctx, 'tools/pre-execute', exec, async () => ({ kind: 'allow' }))
    expect(decision).toEqual({ kind: 'allow' })
  })

  it('quarantines a session whose recorded Space is no longer readable', async () => {
    const captured = await harness({
      cwd: '/home/SICOP',
      recorded: { spaceId: 'sp-borrado', agentId: null },
    })
    expect(await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)).toBeUndefined()
    expect(captured.ctx.faberloomSessionAgent.denyForeignRead(captured.agent, 'read', { file_path: '/home/SD/x' }))
      .toContain('procedencia')
  })

  it('does not record provenance for a folder outside every Space', async () => {
    const captured = await harness({ cwd: '/tmp/sin-space' })
    expect(await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)).toBeUndefined()
    expect(await captured.ctx.faberloomSessionAgent.readableSpaceIds(captured.agent)).toBeUndefined()
    expect(captured.appends.some(entry => entry.type === 'faberloom/session-scope')).toBe(false)
  })

  it('keeps a read grant out of the writable set', async () => {
    const captured = await harness({ cwd: '/home/CR' })
    const service = captured.ctx.faberloomSessionAgent
    await service.grantRead(captured.agent, 'sp-colombia')
    expect(await service.readableSpaceIds(captured.agent)).toEqual(new Set(['sp-costa', 'sp-sondel', 'sp-colombia']))
    expect(await service.writableSpaceIds(captured.agent)).toEqual(new Set(['sp-costa', 'sp-sondel']))
  })
})

describe('W1.5 Space-agent consistency', () => {
  it('refuses to compose an agent that belongs to another Space', async () => {
    const captured = await harness({
      cwd: '/home/CR',
      spaces: [space({ id: 'sp-costa', workspaceId: 'ws-2', title: 'Costa Rica', agentId: 'agent-colombia' })],
      catalog: [{ id: 'agent-colombia', name: 'Colombia', responsibility: 'C', skills: [] }],
      getAgent: async () => ({ id: 'agent-colombia', name: 'Colombia', responsibility: 'C', skills: [], spaceId: 'sp-colombia' }),
    })
    // The session keeps the deployment composition: no Space-agent persona section.
    expect(captured.sections.some(section => section.name === 'deployment:persona-prefix')).toBe(false)
    const scope = await captured.ctx.faberloomSessionAgent.scopeFor(captured.agent)
    expect(scope?.space.id).toBe('sp-costa')
  })
})

describe('W1.5 mention isolation', () => {
  const catalog = [
    { id: 'agent-sondel', name: 'Sondel', responsibility: 'A', skills: [], spaceId: 'sp-sondel' },
    { id: 'agent-colombia', name: 'Colombia', responsibility: 'B', skills: [], spaceId: 'sp-colombia' },
  ]

  async function host(): Promise<{ ctx: Context; adapter: MockAdapter; create: (id: string) => Promise<Agent> }> {
    const ctx = new Context()
    ownedContexts.add(ctx)
    await mountAgentLoopTestDependencies(ctx)
    const adapter = new MockAdapter([textResponse('ok'), textResponse('ok')])
    ctx.llm.registerAdapter(['deployment', 'openai', 'anthropic'], adapter)
    const provide = (name: string, value: unknown): void => { (ctx.provide as (n: string, v: unknown) => void)(name, value) }
    provide('faberloomAgents', {
      listAgents: async () => catalog,
      getAgent: async (id: string) => catalog.find(candidate => candidate.id === id),
    })
    provide('faberloomAgentPlane', {
      resolve: (agent: { id: string }) => ({
        persona: 'P', toolFilter: undefined, provider: 'openai', model: agent.id,
        credentialRef: `KEY_${agent.id}`, skills: [],
      }),
    })
    provide('workspaceRegistry', { list: () => WORKSPACES })
    provide('faberloomSpaces', {
      list: async () => SPACES,
      get: async (_actor: unknown, id: string) => SPACES.find(candidate => candidate['id'] === id),
      effectiveMemory: async () => [],
      listMemory: async () => [],
      effectiveContext: async () => ({ resolved: {}, conflicts: [], sources: [], excluded: [], dataSources: [], directives: [] }),
      resolveWorkdir: async () => ({ kind: 'opaque', ref: 'fw_ref' }),
    })
    await ctx.plugin(FaberLoomSessionAgent as never, { ownerId: OWNER, role: 'admin' } as never)
    const loop = await mountAgentLoopTestHarness(ctx)
    return {
      ctx,
      adapter,
      create: id => loop.create(SessionId(id), { provider: 'deployment', model: 'default-model' }, { cwd: '/home/CR' }),
    }
  }

  /** Send one prompt and wait for the turn to settle. */
  async function drive(agent: Agent, text: string): Promise<void> {
    agent.followup(createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } }))
    await agent.whenIdle()
  }

  /** The route fields of the most recent request. */
  function lastRequest(adapter: MockAdapter) {
    const request = adapter.requests.at(-1)
    if (request === undefined) throw new Error('no request recorded')
    return { provider: request.provider, model: request.model, credentialRef: request.credentialRef }
  }

  it('routes a mention of a readable descendant Space', async () => {
    const { adapter, create } = await host()
    const agent = await create('mention-own')
    await drive(agent, '@Sondel hola')
    expect(lastRequest(adapter)).toEqual({ provider: 'openai', model: 'agent-sondel', credentialRef: 'KEY_agent-sondel' })
  })

  it('ignores a mention of an agent from another Space', async () => {
    const { adapter, create } = await host()
    const agent = await create('mention-foreign')
    await drive(agent, '@Colombia hola')
    expect(lastRequest(adapter)).toEqual({ provider: 'deployment', model: 'default-model', credentialRef: undefined })
  })

  it('routes a mention of a Space granted to the session', async () => {
    const { ctx, adapter, create } = await host()
    const agent = await create('mention-granted')
    await ctx.faberloomSessionAgent.grantRead(agent, 'sp-colombia')
    await drive(agent, '@Colombia hola')
    expect(lastRequest(adapter)).toEqual({ provider: 'openai', model: 'agent-colombia', credentialRef: 'KEY_agent-colombia' })
  })

  it('writes a scope event the persistence validator accepts on reopen', async () => {
    const { create } = await host()
    const agent = await create('persist-scope')
    await drive(agent, 'hola')
    const events = [...agent.session.snapshotEvents()]
    expect(events.some(event => event.type === 'faberloom/session-scope')).toBe(true)
    expect(() => validateStoredEvents(agent.session.header, events)).not.toThrow()
    // The validator is really running: an unknown type still refuses the log.
    expect(() => validateStoredEvents(agent.session.header, [
      { type: 'faberloom/unknown-probe', seq: 0, time: 1, data: {} } as never,
    ])).toThrow(/unknown to this harness/u)
  })

  it('folds the first recorded scope and ignores a later one', async () => {
    const init = spaceScopeProjection.init()
    const first = spaceScopeProjection.apply(init, {
      type: 'faberloom/session-scope', data: { spaceId: 'sp-a', agentId: 'agent-a' },
    } as never)
    const second = spaceScopeProjection.apply(first, {
      type: 'faberloom/session-scope', data: { spaceId: 'sp-b', agentId: 'agent-b' },
    } as never)
    expect(first).toEqual({ spaceId: 'sp-a', agentId: 'agent-a' })
    expect(second).toEqual({ spaceId: 'sp-a', agentId: 'agent-a' })
  })
})

// The host harness in `W1.5 mention isolation` covers the readable-agent route
// end to end: own descendant, foreign, and granted.
