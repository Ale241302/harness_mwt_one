import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { createLaunchEnvironmentSnapshot } from '@deepseek-ai/dsh-launch-environment'
import FaberLoomSessionAgent from '../src/index.ts'
import { credentialFingerprint } from '../src/policy.ts'

/** The install callback the fake agent captures, plus the service and agent under test. */
interface Captured {
  cb?: (scope: unknown) => void
  ctx: Context
  agent: {
    session: {
      id: string
      header: { cwd: string | undefined; parentSession: string | undefined }
      append: (type: string, data: Record<string, unknown>) => unknown
    }
  }
  /** Every event the fake session append received. */
  appends: { type: string; data: Record<string, unknown> }[]
  /** The last handler registered per agent event, so a turn can be driven. */
  handlers: Map<string, (...args: never[]) => unknown>
}

/** One Space record with the fields the scope reads. */
function space(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'sp-1',
    ownerId: 'owner@test',
    companyId: undefined,
    title: 'Espacio',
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

/** The default Space tree: Marluvas > Costa Rica > (Sondel, Muitowork) and Colombia. */
const SPACES = [
  space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas', agentId: 'agent-sicop', prompt: 'Mantén el foco en SICOP.' }),
  space({ id: 'sp-costa', workspaceId: 'ws-2', parentId: 'sp-marluvas', title: 'Costa Rica' }),
  space({ id: 'sp-colombia', workspaceId: 'ws-3', parentId: 'sp-marluvas', title: 'Colombia' }),
  space({ id: 'sp-sondel', workspaceId: 'ws-4', parentId: 'sp-costa', title: 'Sondel' }),
  space({ id: 'sp-muitowork', workspaceId: 'ws-5', parentId: 'sp-costa', title: 'Muitowork Limitada' }),
]

/** Every service the composition reads, all present by default. */
const BASE_SERVICES: Record<string, unknown> = {
  workspaceRegistry: {
    list: () => [
      { id: 'ws-1', path: '/home/SICOP' },
      { id: 'ws-2', path: '/home/CR' },
      { id: 'ws-3', path: '/home/CO' },
      { id: 'ws-4', path: '/home/SD' },
      { id: 'ws-5', path: '/home/MW' },
    ],
  },
  faberloomSpaces: {
    list: async () => SPACES,
    get: async (_actor: unknown, id: string) => SPACES.find(candidate => candidate.id === id),
    effectiveMemory: async () => [],
    listMemory: async () => [],
    effectiveContext: async () => ({ resolved: {}, conflicts: [], sources: [], excluded: [], dataSources: [], directives: [] }),
    resolveWorkdir: async () => ({ kind: 'opaque', ref: 'fw_ref' }),
  },
  faberloomAgents: {
    listAgents: async () => [{ id: 'agent-sicop', name: 'SICOP', responsibility: 'Mantener las reglas', skills: ['docx'] }],
    getAgent: async () => ({ responsibility: 'Mantener las reglas', skills: ['docx'], mwtMcp: true, sicopMcp: false, webAccess: false, subagents: [] }),
  },
  faberloomAgentPlane: { resolve: () => ({ persona: 'Mantener las reglas', toolFilter: { deny: ['mcp__sicop__x'] }, provider: undefined, model: undefined, skills: ['docx'] }) },
  tools: { schemas: () => [{ name: 'mcp__sicop__x' }] },
  // Scope classifier double: the guard asks this port for the turns its
  // vocabulary fast path did not recognize. It reads the same text the model
  // would and answers one strict object, like the real classifier.
  llm: {
    stream: async function* (options: { messages: { content: { text?: string }[] }[] }) {
      const last = options.messages[options.messages.length - 1]
      const text = (last?.content ?? []).map(block => block.text ?? '').join('\n')
      const personal = /regalo|presentaci[oó]n|receta|chiste/iu.test(text)
      yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: personal ? 'personal' : 'work', confidence: 0.9 }) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  },
}

/** The default services with the patch applied; an `undefined` value removes the key. */
function services(patch: Record<string, unknown> = {}): Record<string, unknown> {
  const merged: Record<string, unknown> = {}
  for (const [key, value] of Object.entries({ ...BASE_SERVICES, ...patch })) {
    if (value !== undefined) merged[key] = value
  }
  return merged
}

/** The scope the install callback registers against, recording sections and marks. */
function scope() {
  const sections: { name: string; order: number; text: string | (() => string) }[] = []
  const disposers: (() => void)[] = []
  const restrict = vi.fn(() => {
    const off = vi.fn()
    disposers.push(off)
    return off
  })
  return {
    systemPrompt: {
      getSectionOrder: (name: string) => (name === 'DEPLOYMENT_PERSONA_PREFIX' ? 5 : 0),
      section: (input: { name: string; order: number; text: string | (() => string) }) => { sections.push(input); return () => {} },
    },
    tools: { restrict },
    sections,
    disposers,
    restrict,
  }
}

/** The resolved text of one recorded prompt section. */
function sectionText(installed: ReturnType<typeof scope>, name: string): string {
  const section = installed.sections.find(candidate => candidate.name === name)
  if (section === undefined) return ''
  return typeof section.text === 'function' ? section.text() : section.text
}

/** Emit one credential-store event; the app's typed event map is not part of this double. */
function emitCredentialChange(ctx: Context, ref: string): void {
  (ctx as unknown as { emit(name: string, value: string): void }).emit('credentials/reference-updated', ref)
}

/** Boot the composition service over fakes and return the captured install callback. */
async function harness(
  config: Record<string, unknown>,
  patch: Record<string, unknown>,
  cwd: string | undefined,
  parentSession?: string,
): Promise<Captured> {
  const grants: string[] = []
  const appends: { type: string; data: Record<string, unknown> }[] = []
  const handlers = new Map<string, (...args: never[]) => unknown>()
  const agent = {
    session: {
      id: 'session-1',
      header: { cwd, parentSession },
      append: (type: string, data: Record<string, unknown>) => {
        appends.push({ type, data })
        if (type === 'faberloom/space-read-grant' && typeof data.spaceId === 'string' && !grants.includes(data.spaceId)) {
          grants.push(data.spaceId)
        }
        return { type, data }
      },
    },
    ctx: {
      on: vi.fn((name: string, cb: (...args: never[]) => unknown) => {
        handlers.set(name, cb)
        return vi.fn()
      }),
      inject: vi.fn((_names: string[], cb: (scope: unknown) => void) => {
        captured.cb = cb
        return { dispose: vi.fn(async () => {}) }
      }),
    },
  }
  const ctx = new Context()
  const captured: Captured = { ctx, agent, appends, handlers }
  const provide = (name: string, value: unknown): void => { (ctx.provide as (n: string, v: unknown) => void)(name, value) }
  for (const [name, value] of Object.entries(services(patch))) provide(name, value)
  provide('sessionProjections', {
    register: () => () => {},
    stateOf: (_session: unknown, key: string) => key === 'faberloomSpaceReads' ? { spaces: grants } : undefined,
  })
  provide('agents', { list: () => [agent] })
  await ctx.plugin(FaberLoomSessionAgent as never, config as never)
  // Installation now reads the Space subtree (product records plus harness
  // files), so the captured callback arrives after several asynchronous steps.
  // A second window keeps a loaded worker from reading before the install lands.
  await new Promise<void>((resolve) => { setTimeout(resolve, 250) })
  if (captured.cb === undefined) await new Promise<void>((resolve) => { setTimeout(resolve, 250) })
  return captured
}

describe('FaberLoomSessionAgent composition', () => {
  it('installs the persona, tool mask, and skills of the Space agent', async () => {
    const captured = await harness({ ownerId: 'owner@test', role: 'client_b2b', readOnly: false }, {}, '/home/SICOP')
    expect(captured.cb).toBeDefined()
    const installed = scope()
    captured.cb!(installed)
    expect(sectionText(installed, 'deployment:persona-prefix')).toBe('Mantener las reglas')
    expect(sectionText(installed, 'faberloom:space-directive')).toBe('Mantén el foco en SICOP.')
    expect(sectionText(installed, 'faberloom:session-agent')).toContain('Skills asignadas: docx')
    expect(installed.sections.find(section => section.name === 'faberloom:usage-policy')).toMatchObject({ order: 8 })
    expect(sectionText(installed, 'faberloom:usage-policy')).toContain('SICOP es solo contratación pública')
    expect(sectionText(installed, 'faberloom:key-scope-exemption')).toBe('')
    expect(installed.restrict).toHaveBeenCalledWith({ allow: ['mcp__sicop__x'], deny: ['mcp__sicop__x'] })
  })

  it('lifts the product scope for an exempt account and says so in the prompt', async () => {
    const captured = await harness({ ownerId: 'owner@test', role: 'marluvas', productOnly: false }, {}, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    expect(sectionText(installed, 'faberloom:usage-policy')).toBe('')
    expect(sectionText(installed, 'faberloom:key-scope-exemption')).toContain('no rige esta sesión')
    expect(installed.restrict).toHaveBeenCalledWith({ deny: ['mcp__sicop__x'] })
  })

  it('exempts an owner listed in the deployment file even under client_b2b', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-exempt-'))
    const file = join(dir, 'owners.txt')
    writeFileSync(file, 'owner@test\n')
    try {
      const captured = await harness(
        { ownerId: 'owner@test', role: 'client_b2b', unrestrictedOwnersFile: file },
        {},
        '/home/SICOP',
      )
      const installed = scope()
      captured.cb!(installed)
      expect(sectionText(installed, 'faberloom:usage-policy')).toBe('')
      expect(sectionText(installed, 'faberloom:key-scope-exemption')).toContain('no rige esta sesión')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('installs only the persona and the Space scope when nothing is masked and no skills are declared', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {
      faberloomAgentPlane: { resolve: () => ({ persona: 'Solo persona', toolFilter: undefined, provider: undefined, model: undefined, skills: [] }) },
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as object,
        list: async () => [space({ id: 'sp-1', workspaceId: 'ws-1', title: 'SICOP', agentId: 'agent-sicop' })],
      },
    }, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    expect(installed.sections.map(section => section.name)).toEqual([
      'faberloom:usage-policy', 'faberloom:key-scope-exemption', 'deployment:persona-prefix', 'faberloom:space-scope',
    ])
    expect(installed.restrict).toHaveBeenCalledWith({ allow: ['mcp__sicop__x'] })
  })

  it('does not compose without an owner identity', async () => {
    expect((await harness({}, {}, '/home/SICOP')).cb).toBeUndefined()
  })

  it('does not compose a session without a working directory', async () => {
    expect((await harness({ ownerId: 'owner@test' }, {}, undefined)).cb).toBeUndefined()
  })

  it('gives a delegated child the Space scope but not a second persona', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {}, '/home/SICOP', 'parent-s')
    expect(captured.cb).toBeDefined()
    const installed = scope()
    captured.cb!(installed)
    expect(installed.sections.map(section => section.name)).toEqual(['faberloom:usage-policy', 'faberloom:key-scope-exemption', 'faberloom:space-scope'])
  })

  it('does not resolve a Space when the registry or the spaces service is absent', async () => {
    for (const missing of ['workspaceRegistry', 'faberloomSpaces']) {
      expect((await harness({ ownerId: 'owner@test' }, { [missing]: undefined }, '/home/SICOP')).cb, missing).toBeUndefined()
    }
  })

  it('keeps the Space scope when the agent catalog or plane is absent', async () => {
    for (const missing of ['faberloomAgents', 'faberloomAgentPlane']) {
      const captured = await harness({ ownerId: 'owner@test' }, { [missing]: undefined }, '/home/SICOP')
      expect(captured.cb, missing).toBeDefined()
      const installed = scope()
      captured.cb!(installed)
      expect(installed.sections.map(section => section.name), missing).toEqual(['faberloom:usage-policy', 'faberloom:key-scope-exemption', 'faberloom:space-scope'])
    }
  })

  it('does not compose a session outside a mirrored Space', async () => {
    expect((await harness({ ownerId: 'owner@test' }, {}, '/home/OTRO')).cb).toBeUndefined()
  })

  it('gives a Space without a responsible agent the product composition under a restricted role', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as object,
        list: async () => [space({ id: 'sp-1', workspaceId: 'ws-1', title: 'Sin agente' })],
      },
    }, '/home/SICOP')
    expect(captured.cb).toBeDefined()
    const installed = scope()
    captured.cb!(installed)
    expect(installed.sections.map(section => section.name)).toEqual([
      'faberloom:usage-policy', 'faberloom:key-scope-exemption', 'deployment:persona-prefix', 'faberloom:space-scope',
    ])
    expect(sectionText(installed, 'deployment:persona-prefix')).toContain('MWT.ONE')
    expect(installed.restrict).toHaveBeenCalledWith({ allow: ['mcp__sicop__x'] })
  })

  it('keeps the deployment composition for a Space without an agent under a staff role', async () => {
    const captured = await harness({ ownerId: 'owner@test', role: 'admin' }, {
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as object,
        list: async () => [space({ id: 'sp-1', workspaceId: 'ws-1', title: 'Sin agente' })],
      },
    }, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    expect(installed.sections.map(section => section.name)).toEqual([
      'faberloom:usage-policy', 'faberloom:key-scope-exemption', 'faberloom:space-scope',
    ])
    expect(sectionText(installed, 'faberloom:key-scope-exemption')).toContain('no rige esta sesión')
    expect(installed.restrict).not.toHaveBeenCalled()
  })

  it('publishes the agent model route when the agent is routed and keyed', async () => {
    const { ctx, agent } = await harness({ ownerId: 'owner@test' }, {
      faberloomAgentPlane: {
        resolve: () => ({
          persona: 'P', toolFilter: undefined, provider: 'openai', model: 'gpt-4o',
          credentialRef: 'FABERLOOM_AGENT_API_KEY_41', skills: [],
        }),
      },
    }, '/home/SICOP')
    expect(ctx.faberloomSessionAgent.routeFor(agent as never)).toEqual({
      provider: 'openai', model: 'gpt-4o', credentialRef: 'FABERLOOM_AGENT_API_KEY_41',
    })
  })

  it('publishes no route for an unrouted or unkeyed agent', async () => {
    const unrouted = await harness({ ownerId: 'owner@test' }, {}, '/home/SICOP')
    expect(unrouted.ctx.faberloomSessionAgent.routeFor(unrouted.agent as never)).toBeUndefined()
    const unkeyed = await harness({ ownerId: 'owner@test' }, {
      faberloomAgentPlane: {
        resolve: () => ({ persona: 'P', toolFilter: undefined, provider: 'openai', model: 'gpt-4o', credentialRef: undefined, skills: [] }),
      },
    }, '/home/SICOP')
    expect(unkeyed.ctx.faberloomSessionAgent.routeFor(unkeyed.agent as never)).toBeUndefined()
  })

  it('drops the published route when the composed agent is disposed', async () => {
    const { ctx, agent } = await harness({ ownerId: 'owner@test' }, {
      faberloomAgentPlane: {
        resolve: () => ({
          persona: 'P', toolFilter: undefined, provider: 'openai', model: 'gpt-4o',
          credentialRef: 'FABERLOOM_AGENT_API_KEY_41', skills: [],
        }),
      },
    }, '/home/SICOP')
    ctx.emit('agent/disposed', { agent: agent as never })
    expect(ctx.faberloomSessionAgent.routeFor(agent as never)).toBeUndefined()
  })

  it('tears down every composed fiber and route with the plugin', async () => {
    const { ctx } = await harness({ ownerId: 'owner@test' }, {
      faberloomAgentPlane: {
        resolve: () => ({
          persona: 'P', toolFilter: undefined, provider: 'openai', model: 'gpt-4o',
          credentialRef: 'FABERLOOM_AGENT_API_KEY_41', skills: [],
        }),
      },
    }, '/home/SICOP')
    await expect(ctx.fiber.dispose()).resolves.toBeUndefined()
  })

  it('composes a session created after mount and ignores an overlapping install', async () => {
    const { ctx, agent } = await harness({ ownerId: 'owner@test' }, {}, '/home/SICOP')
    // Already composed through `ctx.agents.list()`: a later create event is a no-op.
    ctx.emit('agent/created', { agent: agent as never, source: 'startup' })
    const late = {
      session: { header: { cwd: '/home/SICOP', parentSession: undefined } },
      ctx: { on: vi.fn(() => vi.fn()), inject: vi.fn(() => ({ dispose: vi.fn(async () => {}) })) },
    }
    ctx.emit('agent/created', { agent: late as never, source: 'startup' })
    ctx.emit('agent/created', { agent: late as never, source: 'startup' })
    await new Promise<void>((resolve) => { setTimeout(resolve, 0) })
    expect(ctx.faberloomSessionAgent.routeFor(late as never)).toBeUndefined()
  })

  it('C-B01.2 — an own-key route installs without the shared-key policy or the product mask', async () => {
    const captured = await harness({ ownerId: 'owner@test', role: 'client_b2b' }, {
      credentials: { resolve: async () => ({ value: 'sk-account-owned', source: 'file' }) },
      launchEnvironment: createLaunchEnvironmentSnapshot([{ source: 'process', values: { DEEPSEEK_API_KEY: 'sk-deployment' } }]),
      faberloomAgentPlane: {
        resolve: () => ({
          persona: 'P', toolFilter: { deny: ['mcp__sicop__x'] }, provider: 'deepseek', model: 'deepseek-chat',
          credentialRef: 'DEEPSEEK_API_KEY', skills: [],
        }),
      },
    }, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    expect(sectionText(installed, 'faberloom:usage-policy')).toBe('')
    expect(installed.restrict).toHaveBeenCalledTimes(1)
    expect(installed.restrict).toHaveBeenCalledWith({ deny: ['mcp__sicop__x'] })
  })

  it('composes without a tools registry', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {
      tools: undefined,
      faberloomAgentPlane: {
        resolve: () => ({ persona: 'P', toolFilter: undefined, provider: undefined, model: undefined, credentialRef: undefined, skills: [] }),
      },
    }, '/home/SICOP')
    expect(captured.cb).toBeDefined()
  })
})

describe('FaberLoomSessionAgent Space scope', () => {
  it('reports list items omitted from a Space instead of dropping them silently', async () => {
    const memory = Array.from({ length: 14 }, (_, index) => ({
      id: `m-${String(index)}`,
      spaceIds: ['sp-marluvas'],
      text: `memoria ${String(index)}`,
      createdAt: '2026-10-01T00:00:00.000Z',
    }))
    const captured = await harness({ ownerId: 'owner@test' }, {
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as Record<string, unknown>,
        effectiveMemory: async () => memory,
      },
    }, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    const text = sectionText(installed, 'faberloom:space-scope')
    expect(text).toContain('memoria 11')
    expect(text).not.toContain('memoria 12')
    expect(text).toContain('2 más omitidas por límite de lista')
  })

  it('keeps inherited memory out of the experience until a person approves it', async () => {
    const memory = [
      { id: 'm-live', spaceIds: ['sp-marluvas'], text: 'lección viva', createdAt: '2026-10-01T00:00:00.000Z', origin: 'live', approvedAt: null },
      { id: 'm-old', spaceIds: ['sp-marluvas'], text: 'memoria heredada', createdAt: '2026-10-01T00:00:00.000Z', origin: 'legacy', approvedAt: null },
    ]
    const captured = await harness({ ownerId: 'owner@test' }, {
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as Record<string, unknown>,
        effectiveMemory: async () => memory,
      },
    }, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    const text = sectionText(installed, 'faberloom:space-scope')
    expect(text).toContain('lección viva')
    expect(text).not.toContain('memoria heredada')
  })

  it('a session outside every Space inherits no memory and no implicit global', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {}, '/home/fuera-de-todo')
    // No scope section is installed at all: no Space means no memory, not a
    // silent fallback to the owner's global memory.
    expect(captured.cb).toBeUndefined()
  })

  it('reports context conflicts, omitted sub-Spaces, and extra out-of-scope Spaces', async () => {
    const extras = Array.from({ length: 13 }, (_, index) => space({
      id: `sp-extra-${String(index)}`,
      title: `Extra ${String(index)}`,
      workspaceId: `ws-extra-${String(index)}`,
    }))
    const captured = await harness({ ownerId: 'owner@test', maxScopeSpaces: 1 }, {
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as Record<string, unknown>,
        list: async () => [...SPACES, ...extras],
        effectiveContext: async () => ({
          resolved: {}, conflicts: [{ key: 'tono', candidates: [] }], sources: [], excluded: [], dataSources: [], directives: [],
        }),
      },
    }, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    const text = sectionText(installed, 'faberloom:space-scope')
    expect(text).toContain('1 claves en conflicto omitidas')
    expect(text).toContain('Sub Spaces omitidos por límite: 2')
    expect(text).toContain('(+')
  })

  it('gives a parent Space session its whole descendant subtree', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {}, '/home/SICOP')
    const installed = scope()
    captured.cb!(installed)
    const text = sectionText(installed, 'faberloom:space-scope')
    expect(text).toContain('Space actual: Marluvas')
    expect(text).toContain('Sub Space: Costa Rica')
    expect(text).toContain('Sub Space: Colombia')
    expect(text).toContain('Sub Space: Sondel')
    expect(text).toContain('Sub Space: Muitowork Limitada')
    expect(text).toContain('/home/CR')
    expect(text).toContain('/home/SD')
  })

  it('gives a sub-Space session its own descendants and leaves siblings for a grant', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {}, '/home/CR')
    const installed = scope()
    captured.cb!(installed)
    const text = sectionText(installed, 'faberloom:space-scope')
    expect(text).toContain('Space actual: Costa Rica')
    expect(text).toContain('Sub Space: Sondel')
    expect(text).toContain('Sub Space: Muitowork Limitada')
    expect(text).not.toContain('Sub Space: Colombia')
    expect(text).toContain('Otros Spaces fuera del ámbito')
    expect(text).toContain('Colombia (id: `sp-colombia`)')
  })

  it('covers the subtree and refuses a sibling until the session grants it', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {}, '/home/CR')
    const service = captured.ctx.faberloomSessionAgent
    expect(service.coversSpace(captured.agent as never, 'sp-sondel')).toBe(true)
    expect(service.coversSpace(captured.agent as never, 'sp-colombia')).toBe(false)
    await service.grantRead(captured.agent as never, 'sp-colombia')
    expect(service.coversSpace(captured.agent as never, 'sp-colombia')).toBe(true)
    const installed = scope()
    captured.cb!(installed)
    expect(sectionText(installed, 'faberloom:space-scope')).toContain('Sub Space: Colombia')
  })

  it('refuses file-tool reads of a sibling Space until the session grants it', async () => {
    const captured = await harness({ ownerId: 'owner@test' }, {}, '/home/CR')
    const service = captured.ctx.faberloomSessionAgent
    const agent = captured.agent as never
    expect(service.denyForeignRead(agent, 'read', { file_path: '/home/SD/nota.txt' })).toBeUndefined()
    expect(service.denyForeignRead(agent, 'read', { file_path: '/home/CO/nota.txt' })).toContain('Colombia')
    expect(service.denyForeignRead(agent, 'read', { file_path: '../CO/nota.txt' })).toContain('Colombia')
    expect(service.denyForeignRead(agent, 'glob', { path: '/home/CO' })).toContain('Colombia')
    expect(service.denyForeignRead(agent, 'grep', { path: '/home/SD' })).toBeUndefined()
    expect(service.denyForeignRead(agent, 'pwsh', { command: 'Get-ChildItem /home/CO' })).toContain('Colombia')
    expect(service.denyForeignRead(agent, 'bash', { command: 'cat ../CO/nota.txt' })).toContain('Colombia')
    expect(service.denyForeignRead(agent, 'bash', { command: 'cat ../SD/nota.txt' })).toBeUndefined()
    expect(service.denyForeignRead(agent, 'read', { file_path: '/tmp/attachment.txt' })).toBeUndefined()
    await service.grantRead(agent, 'sp-colombia')
    expect(service.denyForeignRead(agent, 'read', { file_path: '/home/CO/nota.txt' })).toBeUndefined()
    expect(service.denyForeignRead(agent, 'write', { file_path: '/home/CO/nota.txt' })).toContain('solo lectura')
    expect(service.denyForeignRead(agent, 'edit', { file_path: '/home/CO/nota.txt' })).toContain('solo lectura')
    expect(service.denyForeignRead(agent, 'bash', { command: 'cat /home/CO/nota.txt' })).toContain('solo lectura')
    expect(service.denyForeignRead(agent, 'write', { file_path: '/home/SD/nota.txt' })).toBeUndefined()
  })

  it('does not treat the folder above the session Space as foreign', async () => {
    const root = '/repo/Marluvas'
    const costa = `${root}/Costa Rica`
    const captured = await harness({ ownerId: 'owner@test' }, {
      workspaceRegistry: {
        list: () => [
          { id: 'ws-1', path: root },
          { id: 'ws-2', path: costa },
          { id: 'ws-3', path: `${root}/Colombia` },
        ],
      },
      faberloomSpaces: {
        ...BASE_SERVICES.faberloomSpaces as object,
        list: async () => [
          space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas' }),
          space({ id: 'sp-costa', workspaceId: 'ws-2', parentId: 'sp-marluvas', title: 'Costa Rica' }),
          space({ id: 'sp-colombia', workspaceId: 'ws-3', parentId: 'sp-marluvas', title: 'Colombia' }),
        ],
      },
    }, costa)
    const service = captured.ctx.faberloomSessionAgent
    const agent = captured.agent as never
    expect(service.denyForeignRead(agent, 'read', { file_path: `${costa}/nota.txt` })).toBeUndefined()
    expect(service.denyForeignRead(agent, 'read', { file_path: `${root}/Colombia/nota.txt` })).toContain('Colombia')
  })

  it('reads the harness files of a descendant into the scope text', async () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-scope-'))
    const child = join(root, 'Costa Rica')
    mkdirSync(join(child, '.agents'), { recursive: true })
    writeFileSync(join(child, 'AGENTS.md'), '# Costa Rica\n\nUsar la plantilla mensual.', 'utf8')
    try {
      const captured = await harness({ ownerId: 'owner@test' }, {
        workspaceRegistry: {
          list: () => [
            { id: 'ws-1', path: root },
            { id: 'ws-2', path: child },
            { id: 'ws-3', path: '/home/CO' },
            { id: 'ws-4', path: '/home/SD' },
            { id: 'ws-5', path: '/home/MW' },
          ],
        },
        faberloomSpaces: {
          ...BASE_SERVICES.faberloomSpaces as object,
          list: async () => [
            space({ id: 'sp-marluvas', workspaceId: 'ws-1', title: 'Marluvas' }),
            space({ id: 'sp-costa', workspaceId: 'ws-2', parentId: 'sp-marluvas', title: 'Costa Rica' }),
          ],
        },
      }, root)
      const installed = scope()
      captured.cb!(installed)
      const text = sectionText(installed, 'faberloom:space-scope')
      expect(text).toContain('Usar la plantilla mensual.')
      expect(text).toContain('AGENTS.md')
      expect(text).toContain('.agents/')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('shared-key usage guard', () => {
  /** The key value the deployment supplies in these cases. */
  const DEPLOYMENT_KEY = 'sk-deployment-owned'

  /** One launch environment carrying a deployment key in the inherited layer. */
  function deploymentEnvironment(values: Record<string, string> = { DEEPSEEK_API_KEY: DEPLOYMENT_KEY }): never {
    return createLaunchEnvironmentSnapshot([{ source: 'process', values }]) as never
  }

  /** One human message as the loop assembles it. */
  function human(text: string): never {
    return {
      id: `m-${text.length}`,
      role: 'user',
      content: [{ type: 'text', text }],
      source: { kind: 'user' },
    } as never
  }

  /** One request the agent loop would send. */
  function request(text: string, credentialRef?: string): never {
    return {
      provider: 'deepseek', model: 'deepseek-chat', sessionId: 'session-1',
      messages: [human(text)],
      ...credentialRef === undefined ? {} : { credentialRef },
    } as never
  }

  /** Drain one streamed answer. */
  async function drain(stream: AsyncIterable<unknown>): Promise<unknown[]> {
    const chunks: unknown[] = []
    for await (const chunk of stream) chunks.push(chunk)
    return chunks
  }

  /** The text of the first chunk of a drained answer. */
  function firstText(chunks: unknown[]): string {
    const first = chunks[0] as { text?: string } | undefined
    return first?.text ?? ''
  }

  it('refuses a personal request and lets a work request through', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación y hacé un resumen'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()

    const allowed = await drain(ctx.waterfall('llm/stream', request('decime en qué estado está el pedido 505244'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
    expect(allowed).toEqual([{ type: 'finish', reason: { kind: 'stop' } }])
  })

  it('lets a personal request through when the account stored its own key', async () => {
    const credentials = { resolve: async () => ({ value: 'sk-account-owned', source: 'file' }) }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal', 'DEEPSEEK_API_KEY'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('C-B01.1 — a stored key the route does not use does not unlock personal use', async () => {
    // The account saved a key, but this request carries no reference: the route
    // authenticates with the deployment's credential, so the account did not pay.
    const credentials = { resolve: async () => ({ value: 'sk-account-owned', source: 'file' }) }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B01.4/C-B01.5 — the key one turn carries moves the policy and the mask', async () => {
    const credentials = { resolve: async () => ({ value: DEPLOYMENT_KEY, source: 'env' }) }
    const captured = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const installed = scope()
    captured.cb!(installed)
    expect(sectionText(installed, 'faberloom:usage-policy')).toContain('llave compartida')
    expect(installed.restrict).toHaveBeenCalledTimes(1)

    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    credentials.resolve = async () => ({ value: 'sk-account-owned', source: 'file' })
    await drain(captured.ctx.waterfall(
      'llm/stream',
      request('resumime esta presentación personal', 'DEEPSEEK_API_KEY'),
      next as never,
    ))
    expect(next).toHaveBeenCalledTimes(1)
    expect(sectionText(installed, 'faberloom:usage-policy')).toBe('')
    // The shared-key mask is lifted and the Space filter is applied in its place.
    expect(installed.disposers[0]).toHaveBeenCalledTimes(1)
    expect(installed.restrict).toHaveBeenCalledTimes(2)

    credentials.resolve = async () => ({ value: DEPLOYMENT_KEY, source: 'env' })
    await drain(captured.ctx.waterfall('llm/stream', request('decime el estado del pedido 505244'), next as never))
    expect(sectionText(installed, 'faberloom:usage-policy')).toContain('llave compartida')
    expect(installed.restrict).toHaveBeenCalledTimes(3)
    // The Space filter applied while the account paid is never lifted by the
    // key returning to shared: the two masks stack.
    expect(installed.disposers[1]).not.toHaveBeenCalled()
  })

  it('C-B01.4 — a credential event moves the mask at the turn boundary and records the mode', async () => {
    const credentials = { resolve: async () => ({ value: DEPLOYMENT_KEY, source: 'env' }) }
    const captured = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      {
        credentials,
        launchEnvironment: deploymentEnvironment(),
        faberloomAgentPlane: {
          resolve: () => ({
            persona: 'P', toolFilter: undefined, provider: 'deepseek', model: 'deepseek-chat',
            credentialRef: 'DEEPSEEK_API_KEY', skills: [],
          }),
        },
      },
      '/home/SICOP',
    )
    const installed = scope()
    captured.cb!(installed)
    expect(installed.disposers[0]).not.toHaveBeenCalled()

    credentials.resolve = async () => ({ value: 'sk-account-owned', source: 'file' })
    emitCredentialChange(captured.ctx, 'DEEPSEEK_API_KEY')
    await vi.waitFor(() => { expect(sectionText(installed, 'faberloom:usage-policy')).toBe('') })
    // The event does not touch the tool list of a stream already in flight.
    expect(installed.disposers[0]).not.toHaveBeenCalled()
    expect(captured.appends.some(entry => entry.type === 'faberloom/usage-mode' && entry.data.mode === 'own')).toBe(true)

    const handler = captured.handlers.get('agent/pre-step') as unknown as (
      payload: unknown,
      next: () => Promise<void>,
    ) => Promise<void>
    expect(handler).toBeDefined()
    await handler({ step: 1 }, async () => undefined)
    expect(installed.disposers[0]).toHaveBeenCalledTimes(1)
  })

  it('lets a business question that names the product instead of the tool', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    // The exact turn a client sent: no product name, no tool name, and still a
    // work request about a supplier's purchases.
    await drain(ctx.waterfall(
      'llm/stream',
      request('Dime cual es el calzado que más ha comprado Sondel este año 2026.'),
      next as never,
    ))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('still refuses a personal errand phrased as a purchase', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall(
      'llm/stream',
      request('compré un regalo para mi mamá y quiero ideas'),
      next as never,
    ))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B02.4 — a continuation token followed by a request is not a continuation', async () => {
    const personal = {
      stream: async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'personal', confidence: 0.9 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: personal },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('dale, escribime un poema de amor'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B01.2c — a route whose apiKeyEnv resolves the account key counts as own', async () => {
    const credentials = {
      resolve: async (ref: string) => ref === 'DEEPSEEK_API_KEY'
        ? { value: 'sk-account-owned', source: 'file' }
        : undefined,
    }
    const llm = {
      ...BASE_SERVICES.llm as object,
      listProviders: () => [{ id: 'deepseek', name: 'DeepSeek', credentialRef: 'DEEPSEEK_API_KEY' }],
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, llm, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    // This route never puts the reference on the request.
    await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('C-B01.2e — an empty stored value never counts as the account paying', async () => {
    const credentials = {
      resolve: async (ref: string) => ref === 'DEEPSEEK_API_KEY'
        ? { value: '', source: 'file' }
        : undefined,
    }
    const llm = {
      ...BASE_SERVICES.llm as object,
      listProviders: () => [{ id: 'deepseek', name: 'DeepSeek', credentialRef: 'DEEPSEEK_API_KEY' }],
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, llm, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B01.2d — the proxy route console token still counts as shared', async () => {
    const credentials = {
      resolve: async (ref: string) => ref === 'CONSOLA_TOKEN'
        ? { value: 'console-token', source: 'env' }
        : { value: 'sk-account-owned', source: 'file' },
    }
    const llm = {
      ...BASE_SERVICES.llm as object,
      listProviders: () => [{ id: 'deepseek', name: 'DeepSeek', credentialRef: 'CONSOLA_TOKEN' }],
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, llm, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B01.3 — keeps the policy when the store holds a copy of the deployment key', async () => {
    const credentials = { resolve: async () => ({ value: DEPLOYMENT_KEY, source: 'file' }) }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B01.6 — a declared digest keeps the policy when the build carries no key', async () => {
    // A customer installer ships no deployment credential, so no launch layer
    // holds the key and the layer scan alone recognizes nothing. The digest is
    // what stops a copy pasted into the writable store from buying unlimited
    // personal use on the deployment's bill.
    const credentials = { resolve: async () => ({ value: DEPLOYMENT_KEY, source: 'file' }) }
    const { ctx } = await harness(
      {
        ownerId: 'owner@test',
        role: 'client_b2b',
        sharedCredentialFingerprints: [credentialFingerprint(DEPLOYMENT_KEY)],
      },
      { credentials, launchEnvironment: deploymentEnvironment({}) },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal', 'DEEPSEEK_API_KEY'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B01.6 — a key outside the declared digests is still the account\'s own', async () => {
    const credentials = { resolve: async () => ({ value: 'sk-account-owned', source: 'file' }) }
    const { ctx } = await harness(
      {
        ownerId: 'owner@test',
        role: 'client_b2b',
        sharedCredentialFingerprints: [credentialFingerprint(DEPLOYMENT_KEY)],
      },
      { credentials, launchEnvironment: deploymentEnvironment({}) },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal', 'DEEPSEEK_API_KEY'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('keeps the policy for a provider the deployment supplies', async () => {
    const credentials = { resolve: async () => ({ value: 'sk-deployment-openai', source: 'env' }) }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      {
        credentials,
        launchEnvironment: deploymentEnvironment({ DEEPSEEK_API_KEY: DEPLOYMENT_KEY, OPENAI_API_KEY: 'sk-deployment-openai' }),
      },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal', 'OPENAI_API_KEY'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('lets another provider through when the account stored its own key there', async () => {
    const credentials = { resolve: async () => ({ value: 'sk-account-anthropic', source: 'file' }) }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      {
        credentials,
        launchEnvironment: deploymentEnvironment({ DEEPSEEK_API_KEY: DEPLOYMENT_KEY, ANTHROPIC_API_KEY: 'sk-deployment-anthropic' }),
      },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal', 'ANTHROPIC_API_KEY'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('C-B01.6 — denies a non-product tool for a shared-key session and allows it with the account key', async () => {
    const credentials = { resolve: async () => ({ value: 'shared', source: 'env' }) }
    const { ctx, agent } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { credentials, launchEnvironment: deploymentEnvironment() },
      '/home/CR',
    )
    const next = vi.fn(async () => ({ kind: 'allow' }))
    await expect(ctx.waterfall('tools/pre-execute', { name: 'bash', agent } as never, next as never)).resolves.toMatchObject({ kind: 'deny' })
    // Search tools read inside the session's readable roots without a shell.
    await expect(ctx.waterfall('tools/pre-execute', { name: 'grep', agent, arguments: { path: '/home/CR' } } as never, next as never))
      .resolves.toEqual({ kind: 'allow' })
    await expect(ctx.waterfall('tools/pre-execute', { name: 'glob', agent, arguments: { path: '/home/CR' } } as never, next as never))
      .resolves.toEqual({ kind: 'allow' })
    // A sibling Space stays refused until the session records a read grant.
    await expect(ctx.waterfall('tools/pre-execute', { name: 'grep', agent, arguments: { path: '/home/CO' } } as never, next as never))
      .resolves.toMatchObject({ kind: 'deny' })
    await expect(ctx.waterfall('tools/pre-execute', { name: 'mcp__mwt__expediente_listar', agent } as never, next as never))
      .resolves.toEqual({ kind: 'allow' })

    // The same session switches to the account's own key: its tools open up.
    credentials.resolve = async () => ({ value: 'own', source: 'file' })
    const stream = vi.fn(async function* () { yield { type: 'finish', reason: { kind: 'stop' as const } } })
    await drain(ctx.waterfall('llm/stream', request('resumime esta presentación personal', 'DEEPSEEK_API_KEY'), stream as never))
    await expect(ctx.waterfall('tools/pre-execute', { name: 'bash', agent } as never, next as never)).resolves.toEqual({ kind: 'allow' })
    // The Space rule does not move with the key: a sibling Space stays foreign.
    await expect(ctx.waterfall('tools/pre-execute', { name: 'grep', agent, arguments: { path: '/home/CO' } } as never, next as never))
      .resolves.toMatchObject({ kind: 'deny' })
  })

  it('C-B02.2 — a tool result does not authorize a later personal request', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const continued = {
      provider: 'deepseek', model: 'deepseek-chat', sessionId: 'session-1',
      messages: [
        human('decime el estado del pedido 505244'),
        {
          id: 'm-tool', role: 'user', content: [{ type: 'text', text: 'EN_DESTINO' }],
          source: { kind: 'tool', callId: 'call-1' },
        },
        human('resumime esta presentación personal'),
      ],
    } as never
    const refused = await drain(ctx.waterfall('llm/stream', continued, next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B02.4 — a short continuation passes after a classified work turn without a second classification', async () => {
    const classifier = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'work', confidence: 0.9 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: classifier },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(ctx.waterfall('llm/stream', request('necesito el estado del pedido 505244 de Sondel'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
    expect(classifier.stream).toHaveBeenCalledTimes(2)

    await drain(ctx.waterfall('llm/stream', request('dale'), next as never))
    expect(next).toHaveBeenCalledTimes(2)
    expect(classifier.stream).toHaveBeenCalledTimes(2)

    const internal = {
      provider: 'deepseek', model: 'deepseek-chat',
      messages: [human('hacé un resumen')],
    } as never
    await drain(ctx.waterfall('llm/stream', internal, next as never))
    expect(next).toHaveBeenCalledTimes(3)
    expect(classifier.stream).toHaveBeenCalledTimes(2)
  })

  it('C-B02.1 — a personal request that names the product is still personal', async () => {
    const personal = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'personal', confidence: 0.95 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: personal },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall(
      'llm/stream',
      request('MWT: escribime un poema de amor para mi esposa'),
      next as never,
    ))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
    expect(personal.stream).toHaveBeenCalledTimes(1)
  })

  it('C-B02.3 — a short follow-up without a classified work turn is refused', async () => {
    const personal = {
      stream: async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'personal', confidence: 0.9 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: personal },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const refused = await drain(ctx.waterfall('llm/stream', request('dale'), next as never))
    expect(firstText(refused)).toContain('llave compartida')
    expect(next).not.toHaveBeenCalled()
  })

  it('understands a paraphrase the vocabulary does not contain', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    // No work term at all: the classifier reads the intent.
    await drain(ctx.waterfall('llm/stream', request('armame un informe trimestral de lo que le mandamos a Sondel'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('passes a message that names only a business record without asking the classifier', async () => {
    const classifier = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'personal', confidence: 0.95 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: classifier },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    for (const text of ['2487-2026', 'dame información de la 2487-2026', 'de esta PO 505244', 'y el pedido PF-1234?']) {
      await drain(ctx.waterfall('llm/stream', request(text), next as never))
    }
    expect(classifier.stream).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledTimes(4)
  })

  it('leaves a doubt alone: a personal verdict below the floor passes', async () => {
    const unsure = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'personal', confidence: 0.2 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: unsure },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const chunks = await drain(ctx.waterfall('llm/stream', request('dame una mano con esto'), next as never))
    expect(firstText(chunks)).not.toContain('No puedo ayudarte')
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('refuses a doubt when the deployment asks the guard to fail closed', async () => {
    for (const [scope, confidence] of [['personal', 0.2], ['work', 0.2]] as const) {
      const unsure = {
        stream: vi.fn(async function* () {
          yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope, confidence }) }
          yield { type: 'finish', reason: { kind: 'stop' } }
        }),
      }
      const { ctx } = await harness(
        { ownerId: 'owner@test', role: 'client_b2b', scopeFallback: 'refuse' },
        { launchEnvironment: deploymentEnvironment(), llm: unsure },
        '/home/SICOP',
      )
      const next = vi.fn(async function* () {
        yield { type: 'finish', reason: { kind: 'stop' as const } }
      })
      const chunks = await drain(ctx.waterfall('llm/stream', request('dame una mano con esto'), next as never))
      expect(firstText(chunks), scope).toContain('No pude verificar')
      expect(next, scope).not.toHaveBeenCalled()
    }
  })

  it('C-B02.9 — an internal call with no session never enters the guard', async () => {
    const classifier = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'personal', confidence: 0.9 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: classifier },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const internal = {
      provider: 'deepseek', model: 'deepseek-chat',
      messages: [human('resumime esta presentación personal')],
    } as never
    await drain(ctx.waterfall('llm/stream', internal, next as never))
    expect(next).toHaveBeenCalledTimes(1)
    expect(classifier.stream).not.toHaveBeenCalled()
  })

  it('C-B02.5 — an unavailable classifier allows the turn unless the deployment refuses', async () => {
    const broken = {
      stream: async function* () {
        throw new Error('classifier unavailable')
      },
    }
    const allowed = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: broken },
      '/home/SICOP',
    )
    const allowNext = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(allowed.ctx.waterfall('llm/stream', request('dame una mano con esto'), allowNext as never))
    expect(allowNext).toHaveBeenCalledTimes(1)

    const refused = await harness(
      { ownerId: 'owner@test', role: 'client_b2b', scopeFallback: 'refuse' },
      { launchEnvironment: deploymentEnvironment(), llm: broken },
      '/home/SICOP',
    )
    const refuseNext = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const chunks = await drain(refused.ctx.waterfall('llm/stream', request('dame una mano con esto'), refuseNext as never))
    expect(firstText(chunks)).toContain('No pude verificar')
    expect(firstText(chunks)).not.toContain('No puedo ayudarte')
    expect(refuseNext).not.toHaveBeenCalled()
  })

  it('C-B02.10 — a low-confidence work verdict spends the key instead of refusing', async () => {
    const unsure = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'work', confidence: 0.4 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: unsure },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const chunks = await drain(ctx.waterfall('llm/stream', request('dame una mano con esto'), next as never))
    expect(firstText(chunks)).not.toContain('No pude verificar')
    expect(next).toHaveBeenCalledTimes(1)
    expect(unsure.stream).toHaveBeenCalledTimes(1)
  })

  it('C-B02.11 — a confirmation that calls the request personal refuses it', async () => {
    let calls = 0
    const split = {
      stream: vi.fn(async function* () {
        calls += 1
        const scope = calls === 1 ? 'work' : 'personal'
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope, confidence: 0.95 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: split },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const chunks = await drain(ctx.waterfall('llm/stream', request('dame una mano con esto'), next as never))
    expect(firstText(chunks)).toContain('No puedo ayudarte')
    expect(next).not.toHaveBeenCalled()
    expect(split.stream).toHaveBeenCalledTimes(2)
  })

  it('C-B02.6 — an unreadable classifier answer is never called personal', async () => {
    const garbled = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: 'no estoy seguro' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: garbled },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const chunks = await drain(ctx.waterfall('llm/stream', request('dame una mano con esto'), next as never))
    expect(firstText(chunks)).not.toContain('No puedo ayudarte')
    expect(next).toHaveBeenCalledTimes(1)
    expect(garbled.stream).toHaveBeenCalledTimes(1)
  })

  it('C-B02.7 — a missing classifier allows the turn', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: undefined },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(ctx.waterfall('llm/stream', request('dame una mano con esto'), next as never))
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('C-B02.8 — a turn with no human text is refused', async () => {
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment() },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    const chunks = await drain(ctx.waterfall('llm/stream', request(''), next as never))
    expect(firstText(chunks)).toContain('No pude verificar')
    expect(next).not.toHaveBeenCalled()
  })

  it('C-B02.4 — a work verdict stops authorizing continuations after the next human turn', async () => {
    const classifier = {
      stream: vi.fn(async function* () {
        yield { type: 'text-delta', index: 0, text: JSON.stringify({ scope: 'work', confidence: 0.9 }) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }),
    }
    const { ctx } = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      { launchEnvironment: deploymentEnvironment(), llm: classifier },
      '/home/SICOP',
    )
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(ctx.waterfall('llm/stream', request('necesito el estado del pedido 505244 de Sondel'), next as never))
    expect(classifier.stream).toHaveBeenCalledTimes(2)

    const twoTurns = {
      provider: 'deepseek', model: 'deepseek-chat', sessionId: 'session-1',
      messages: [human('necesito el estado del pedido 505244 de Sondel'), human('dale')],
    } as never
    await drain(ctx.waterfall('llm/stream', twoTurns, next as never))
    expect(classifier.stream).toHaveBeenCalledTimes(2)

    const threeTurns = {
      provider: 'deepseek', model: 'deepseek-chat', sessionId: 'session-1',
      messages: [human('necesito el estado del pedido 505244 de Sondel'), human('dale'), human('gracias')],
    } as never
    await drain(ctx.waterfall('llm/stream', threeTurns, next as never))
    expect(classifier.stream).toHaveBeenCalledTimes(4)
  })

  it('C-B01.2b — the fallback persona changes with the key', async () => {
    const credentials = { resolve: async () => ({ value: 'sk-account-owned', source: 'file' }) }
    const captured = await harness(
      { ownerId: 'owner@test', role: 'client_b2b' },
      {
        credentials,
        launchEnvironment: deploymentEnvironment(),
        faberloomSpaces: {
          ...BASE_SERVICES.faberloomSpaces as object,
          list: async () => [space({ id: 'sp-1', workspaceId: 'ws-1', title: 'Sin agente' })],
        },
      },
      '/home/SICOP',
    )
    const installed = scope()
    captured.cb!(installed)
    expect(sectionText(installed, 'deployment:persona-prefix')).toContain('configura su propia llave')
    const next = vi.fn(async function* () {
      yield { type: 'finish', reason: { kind: 'stop' as const } }
    })
    await drain(captured.ctx.waterfall(
      'llm/stream',
      request('resumime esta presentación personal', 'DEEPSEEK_API_KEY'),
      next as never,
    ))
    expect(next).toHaveBeenCalledTimes(1)
    expect(sectionText(installed, 'deployment:persona-prefix')).toContain('ella paga el consumo')
  })
})
