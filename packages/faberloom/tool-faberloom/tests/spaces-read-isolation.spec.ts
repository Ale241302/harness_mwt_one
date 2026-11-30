/**
 * W1.5 — Space read isolation at the product tools.
 *
 * A session bound to one Space only reads that Space, its descendants, and the
 * subtrees granted for the session. The actor's ownership is not enough: the
 * owner-wide surface stays only for a session outside every Space. Listing,
 * search and memory without an id filter by the session's readable set instead
 * of returning every owned record.
 */
import { describe, expect, it, vi } from 'vitest'
import { apply, type Config } from '../src/index.ts'

interface CapturedTool {
  readonly name: string
  readonly execute: (args: never, exec?: never) => Promise<unknown>
}

/** Boot the product tools over a stub registry and capture the definitions. */
function harness(services: Record<string, unknown> = {}): Map<string, CapturedTool> {
  const registered = new Map<string, CapturedTool>()
  const ctx = {
    tools: { register: (definition: CapturedTool) => { registered.set(definition.name, definition); return () => {} } },
    get: (name: string) => services[name],
    effect: (callback: () => unknown) => { callback(); return () => {} },
  }
  apply(ctx as never, { ownerId: 'owner@test', role: 'admin', readOnly: false } satisfies Config)
  return registered
}

const SPACES = [
  { id: 'sp-a', title: 'Space A', archived: false },
  { id: 'sp-b', title: 'Space B', archived: false },
]

/** A spaces service covering the reads and writes this spec exercises. */
function fakeSpaces() {
  return {
    list: vi.fn(async () => SPACES),
    get: vi.fn(async (_actor: unknown, id: string) => SPACES.find(space => space.id === id)),
    find: vi.fn(async () => [
      { id: 'sp-a', title: 'Space A', score: 3, reasons: ['title'] },
      { id: 'sp-b', title: 'Space B', score: 2, reasons: ['title'] },
    ]),
    effectiveContext: vi.fn(async () => ({ resolved: {}, conflicts: [], sources: [], excluded: [], dataSources: [], directives: [] })),
    listFiles: vi.fn(async () => []),
    effectiveMemory: vi.fn(async () => []),
    listMemory: vi.fn(async () => [
      { id: 'm-a', text: 'memoria A', spaceIds: ['sp-a'] },
      { id: 'm-b', text: 'memoria B', spaceIds: ['sp-b'] },
      { id: 'm-g', text: 'memoria global', spaceIds: [] },
    ]),
    remember: vi.fn(async () => ({ id: 'm-new', text: 'x' })),
    forgetMemory: vi.fn(async () => true),
    archive: vi.fn(async (_actor: unknown, id: string) => ({ id, archived: true })),
    update: vi.fn(async (_actor: unknown, id: string) => ({ id, title: id })),
    attachFile: vi.fn(async (_actor: unknown, id: string) => ({ id: 'f-1', spaceId: id, name: 'x', mediaType: 'text/plain', size: 1 })),
    previewLink: vi.fn(async () => ({ newlyVisibleTo: [], sharedContextKeys: [] })),
    reference: vi.fn(async (_actor: unknown, id: string) => ({
      space: { id, title: id },
      context: { resolved: {}, conflicts: [], sources: [], excluded: [], dataSources: [], directives: [] },
      memory: [],
      entries: [],
      files: [],
    })),
  }
}

/** Versioned teachings owned by the actor, two of them scoped to different Spaces. */
const TEACHINGS = [
  { id: 't-a', ownerId: 'owner@test', scope: 'space', spaceId: 'sp-a', agentId: null, skill: null, task: null, text: 'regla A', source: 'user', author: 'owner@test', status: 'active', version: 1, updatedAt: '2026-11-01T00:00:00.000Z' },
  { id: 't-b', ownerId: 'owner@test', scope: 'space', spaceId: 'sp-b', agentId: null, skill: null, task: null, text: 'regla B', source: 'user', author: 'owner@test', status: 'active', version: 1, updatedAt: '2026-11-01T00:00:00.000Z' },
  { id: 't-g', ownerId: 'owner@test', scope: 'global', spaceId: null, agentId: null, skill: null, task: null, text: 'regla global', source: 'user', author: 'owner@test', status: 'active', version: 1, updatedAt: '2026-11-01T00:00:00.000Z' },
]

/** A learning service whose teachings carry their Space. */
function fakeMemory() {
  return {
    listTeachings: vi.fn(async () => [...TEACHINGS]),
    retrieve: vi.fn(async () => [...TEACHINGS]),
    getTeaching: vi.fn(async (id: string) => TEACHINGS.find(teaching => teaching.id === id)),
    revokeTeaching: vi.fn(async (_owner: string, id: string) => ({ ...TEACHINGS.find(teaching => teaching.id === id), status: 'revoked' })),
    createTeaching: vi.fn(async (_owner: string, input: { spaceId?: string }) => ({ id: 't-new', status: 'candidate', version: 1, spaceId: input.spaceId ?? null })),
  }
}

/** The session agent of a Space session that may read and write only Space A. */
const session = {
  spaceIdFor: async () => 'sp-a',
  readableSpaceIds: async () => new Set(['sp-a']),
  writableSpaceIds: async () => new Set(['sp-a']),
}

/** Catalog agents of two Spaces plus a global one. */
const AGENTS = [
  { id: 'agent-a', spaceId: 'sp-a', name: 'A', responsibility: 'a', skills: [], active: true, version: 1 },
  { id: 'agent-b', spaceId: 'sp-b', name: 'B', responsibility: 'b', skills: [], active: true, version: 1 },
  { id: 'agent-g', spaceId: undefined, name: 'G', responsibility: 'g', skills: [], active: true, version: 1 },
]

/** The agent catalog service the agent tools read. */
function fakeAgents() {
  return {
    listAgents: vi.fn(async () => AGENTS),
    getAgent: vi.fn(async (id: string) => AGENTS.find(agent => agent.id === id)),
    resolveModel: vi.fn(async () => ({ modelId: 'm-1', reason: 'r', policyVersion: 1 })),
    recordOutcome: vi.fn(async () => ({ id: 'o-1' })),
    evidence: vi.fn(async () => ({ uses: 0, approved: 0, corrected: 0, correctionRate: 0, costPerUsefulResult: 0 })),
    createAgent: vi.fn(async () => ({ id: 'agent-new', version: 1 })),
    updateAgent: vi.fn(async (id: string) => ({ id, version: 2 })),
    deactivateAgent: vi.fn(async (id: string) => ({ id, active: false })),
    duplicateAgent: vi.fn(async () => ({ id: 'agent-copy' })),
  }
}
const exec = { agent: { session: { header: { cwd: '/home/A' } } } }

describe('W1.5 Space read isolation in product tools', () => {
  it('refuses a Space by id outside the session readable set', async () => {
    const tools = harness({ faberloomSpaces: fakeSpaces(), faberloomSessionAgent: session })
    for (const name of [
      'faberloom_spaces_get',
      'faberloom_spaces_effective_context',
      'faberloom_spaces_list_files',
      'faberloom_spaces_reference',
    ]) {
      await expect(tools.get(name)!.execute({ id: 'sp-b' } as never, exec as never))
        .rejects.toThrow(/otro espacio/u)
    }
  })

  it('keeps the readable Space available', async () => {
    const tools = harness({ faberloomSpaces: fakeSpaces(), faberloomSessionAgent: session })
    expect(await tools.get('faberloom_spaces_get')!.execute({ id: 'sp-a' } as never, exec as never))
      .toMatchObject({ id: 'sp-a' })
  })

  it('filters lists, search, and memory without an id to the readable set', async () => {
    const tools = harness({ faberloomSpaces: fakeSpaces(), faberloomSessionAgent: session })
    expect(await tools.get('faberloom_spaces_list')!.execute({} as never, exec as never))
      .toEqual({ spaces: [{ id: 'sp-a', title: 'Space A', archived: false }] })
    expect(await tools.get('faberloom_spaces_find')!.execute({ query: 'space' } as never, exec as never))
      .toMatchObject({ matches: [{ id: 'sp-a' }] })
    expect(await tools.get('faberloom_spaces_memory_list')!.execute({} as never, exec as never))
      .toEqual({ entries: [
        { id: 'm-a', text: 'memoria A', spaceIds: ['sp-a'] },
        { id: 'm-g', text: 'memoria global', spaceIds: [] },
      ] })
  })

  it('refuses memory of another Space and keeps the owner surface outside a Space', async () => {
    const tools = harness({ faberloomSpaces: fakeSpaces(), faberloomSessionAgent: session })
    await expect(tools.get('faberloom_spaces_memory_list')!.execute({ id: 'sp-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)

    const owner = harness({ faberloomSpaces: fakeSpaces() })
    expect(await owner.get('faberloom_spaces_list')!.execute({} as never))
      .toMatchObject({ spaces: [{ id: 'sp-a' }, { id: 'sp-b' }] })
  })

  it('fails closed when the session scope could not be read', async () => {
    const tools = harness({
      faberloomSpaces: fakeSpaces(),
      faberloomSessionAgent: { readableSpaceIds: async () => new Set<string>() },
    })
    await expect(tools.get('faberloom_spaces_reference')!.execute({ id: 'sp-a' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
  })

  it('denies writes to another Space without a calling binding', async () => {
    const spaces = fakeSpaces()
    const tools = harness({ faberloomSpaces: spaces, faberloomSessionAgent: session })
    await expect(tools.get('faberloom_spaces_archive')!.execute({ id: 'sp-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_spaces_update')!.execute({ id: 'sp-b', title: 'x' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_spaces_attach_file')!.execute({
      id: 'sp-b', name: 'x.txt', mediaType: 'text/plain', contentBase64: 'aGk=',
    } as never, exec as never)).rejects.toThrow(/otro espacio/u)
    expect(spaces.archive).not.toHaveBeenCalled()
    expect(spaces.update).not.toHaveBeenCalled()
    expect(spaces.attachFile).not.toHaveBeenCalled()
  })

  it('does not let a read grant authorize writing another Space', async () => {
    const spaces = fakeSpaces()
    const memory = fakeMemory()
    const granted = {
      readableSpaceIds: async () => new Set(['sp-a', 'sp-b']),
      writableSpaceIds: async () => new Set(['sp-a']),
    }
    const tools = harness({ faberloomSpaces: spaces, faberloomMemory: memory, faberloomSessionAgent: granted })

    // Reading the granted Space stays available.
    expect(await tools.get('faberloom_spaces_get')!.execute({ id: 'sp-b' } as never, exec as never))
      .toMatchObject({ id: 'sp-b' })
    expect(await tools.get('faberloom_spaces_reference')!.execute({ id: 'sp-b' } as never, exec as never))
      .toMatchObject({ id: 'sp-b' })

    // Writing it does not.
    await expect(tools.get('faberloom_spaces_archive')!.execute({ id: 'sp-b' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_spaces_update')!.execute({ id: 'sp-b', title: 'x' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_spaces_remember')!.execute({ id: 'sp-b', text: 'x' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_spaces_forget')!.execute({ memoryId: 'm-b' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_memory_teach')!.execute({
      scope: 'space', text: 'x', source: 'user', spaceId: 'sp-b',
    } as never, exec as never)).rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_memory_revoke')!.execute({ id: 't-b' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    expect(spaces.archive).not.toHaveBeenCalled()
    expect(spaces.update).not.toHaveBeenCalled()
    expect(spaces.remember).not.toHaveBeenCalled()
  })

  it('denies owner-wide writes from a session bound to a Space', async () => {
    const spaces = fakeSpaces()
    const memory = fakeMemory()
    const tools = harness({ faberloomSpaces: spaces, faberloomMemory: memory, faberloomSessionAgent: session })
    await expect(tools.get('faberloom_spaces_forget')!.execute({ memoryId: 'm-g' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_memory_teach')!.execute({
      scope: 'global', text: 'x', source: 'user',
    } as never, exec as never)).rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_memory_revoke')!.execute({ id: 't-g' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_spaces_update')!.execute({ id: 'sp-a', members: ['x@y.z'] } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    expect(spaces.forgetMemory).not.toHaveBeenCalled()
    expect(spaces.update).not.toHaveBeenCalled()
  })

  it('denies writes from a mixed build without the writable scope', async () => {
    const spaces = fakeSpaces()
    const tools = harness({
      faberloomSpaces: spaces,
      faberloomSessionAgent: { readableSpaceIds: async () => new Set(['sp-a']) },
    })
    await expect(tools.get('faberloom_spaces_archive')!.execute({ id: 'sp-a' } as never, exec as never))
      .rejects.toThrow(/escribir|otro espacio/u)
    expect(spaces.archive).not.toHaveBeenCalled()
  })

  it('confines the agent catalog to the readable Spaces', async () => {
    const agents = fakeAgents()
    const tools = harness({ faberloomSpaces: fakeSpaces(), faberloomAgents: agents, faberloomSessionAgent: session })
    expect(await tools.get('faberloom_agents_list')!.execute({} as never, exec as never))
      .toMatchObject({ agents: [{ id: 'agent-a' }, { id: 'agent-g' }] })
    await expect(tools.get('faberloom_agents_resolve_model')!.execute(
      { id: 'agent-b', task: 't' } as never, exec as never,
    )).rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_agents_record_outcome')!.execute({
      id: 'agent-b', task: 't', modelId: 'm-1', outcome: 'approved',
    } as never, exec as never)).rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_agents_evidence')!.execute({ id: 'agent-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_agents_evidence')!.execute({} as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_agents_create')!.execute({
      name: 'Global', responsibility: 'r',
    } as never, exec as never)).rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_spaces_create')!.execute({ title: 'Raíz' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_agents_update')!.execute({ id: 'agent-g', tools: ['bash'] } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_agents_deactivate')!.execute({ id: 'agent-g' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_agents_duplicate')!.execute({
      id: 'agent-g', name: 'Copia',
    } as never, exec as never)).rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_agents_duplicate')!.execute({
      id: 'agent-a', name: 'Copia', spaceId: 'sp-b',
    } as never, exec as never)).rejects.toThrow(/escribir/u)
    expect(agents.recordOutcome).not.toHaveBeenCalled()
    expect(agents.createAgent).not.toHaveBeenCalled()
    expect(agents.updateAgent).not.toHaveBeenCalled()
    expect(agents.deactivateAgent).not.toHaveBeenCalled()
    expect(agents.duplicateAgent).not.toHaveBeenCalled()
  })

  it('denies operator-wide installs from a Space session', async () => {
    const tools = harness({ faberloomSessionAgent: session })
    await expect(tools.get('faberloom_harness_install')!.execute({ source: '.' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_skill_install')!.execute({ source: '.', destination: 'global' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
    await expect(tools.get('faberloom_mcp_remove')!.execute({ name: 'x' } as never, exec as never))
      .rejects.toThrow(/dueño/u)
  })

  it('denies another Space teaching and filters the unscoped list', async () => {
    const memory = fakeMemory()
    const tools = harness({ faberloomSpaces: fakeSpaces(), faberloomSessionAgent: session, faberloomMemory: memory })
    await expect(tools.get('faberloom_memory_teachings')!.execute({ spaceId: 'sp-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_memory_retrieve')!.execute({ spaceId: 'sp-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    expect(await tools.get('faberloom_memory_teachings')!.execute({} as never, exec as never))
      .toMatchObject({ teachings: [{ id: 't-a' }, { id: 't-g' }] })
    expect(await tools.get('faberloom_memory_retrieve')!.execute({} as never, exec as never))
      .toMatchObject({ teachings: [{ id: 't-a' }, { id: 't-g' }] })
    await expect(tools.get('faberloom_memory_revoke')!.execute({ id: 't-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    expect((await tools.get('faberloom_memory_revoke')!.execute({ id: 't-a' } as never, exec as never)))
      .toMatchObject({ id: 't-a', status: 'revoked' })
  })

  it('denies forgetting memory of another Space and keeps the readable one', async () => {
    const spaces = fakeSpaces()
    const tools = harness({ faberloomSpaces: spaces, faberloomSessionAgent: session })
    await expect(tools.get('faberloom_spaces_forget')!.execute({ memoryId: 'm-b' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    expect(spaces.forgetMemory).not.toHaveBeenCalled()
    expect(await tools.get('faberloom_spaces_forget')!.execute({ memoryId: 'm-a' } as never, exec as never))
      .toEqual({ removed: true })
  })
})
