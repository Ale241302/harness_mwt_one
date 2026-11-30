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

/** A spaces service covering the reads this spec exercises. */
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
    ]),
    reference: vi.fn(async (_actor: unknown, id: string) => ({
      space: { id, title: id },
      context: { resolved: {}, conflicts: [], sources: [], excluded: [], dataSources: [], directives: [] },
      memory: [],
      entries: [],
      files: [],
    })),
  }
}

/** The session agent of a Space session that may read only Space A. */
const session = { readableSpaceIds: async () => new Set(['sp-a']) }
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
      .toEqual({ entries: [{ id: 'm-a', text: 'memoria A', spaceIds: ['sp-a'] }] })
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
})
