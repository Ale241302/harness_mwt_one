/**
 * W1.1 limit 4: the Space data surface obeys the caller binding. A Space
 * session cannot write, archive, import, export, or inherit another Space's
 * context, memory, files, or sub-Spaces.
 */
import { describe, expect, it, vi } from 'vitest'
import { apply, type Config } from '../src/index.ts'

interface CapturedTool {
  readonly name: string
  readonly execute: (args: never, exec?: never) => Promise<unknown>
}

const CWD = '/home/space-a'
const OWNER = 'compras2@sondelsa.com'

/** Boot the product tools over a stub registry. */
function harness(services: Record<string, unknown>, config: Config = CONFIG): Map<string, CapturedTool> {
  const registered = new Map<string, CapturedTool>()
  const ctx = {
    tools: { register: (definition: CapturedTool) => { registered.set(definition.name, definition); return () => {} } },
    get: (name: string) => services[name],
    effect: (callback: () => unknown) => { callback(); return () => {} },
    logger: { warn: vi.fn(), info: vi.fn() },
  }
  apply(ctx as never, config)
  return registered
}

const CONFIG: Config = { ownerId: OWNER, role: 'client_b2b', companyId: 'co-sondel', readOnly: false, contextTools: true }

const CALLER = {
  id: 'agent-caller', name: 'Llamante', responsibility: 'r', skills: [],
  spaceId: 'space-a', active: true, ownerId: OWNER, subagents: [],
}
const TARGET = {
  id: 'agent-target', name: 'Destino', responsibility: 'r', skills: [],
  spaceId: 'space-b', active: true, ownerId: OWNER, subagents: [],
}

/** The service graph the data-surface guards read. */
function services() {
  const context = {
    list: vi.fn(async () => [
      { id: 'e-b', title: 'B', body: 'x', spaceId: 'space-b', visibility: 'shared', version: 1, authorId: OWNER, createdAt: 'c', updatedAt: 'u' },
      { id: 'e-a', title: 'A', body: 'y', spaceId: 'space-a', visibility: 'shared', version: 1, authorId: OWNER, createdAt: 'c', updatedAt: 'u' },
    ]),
    create: vi.fn(async (_actor: unknown, input: { spaceId: string | null }) => ({
      id: 'new', title: 'n', body: 'b', spaceId: input.spaceId, visibility: 'shared', version: 1, authorId: OWNER, createdAt: 'c', updatedAt: 'u',
    })),
    update: vi.fn(),
    remove: vi.fn(),
    versions: vi.fn(async () => []),
    restore: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    export: vi.fn(async () => ({ filename: 'f.json', content: '{}', entries: 0 })),
    import: vi.fn(async () => ({ created: 0, skipped: 0 })),
  }
  const spaces = {
    list: vi.fn(async () => [{ id: 'space-a', workspaceId: 'ws-a', agentId: 'agent-caller' }]),
    remember: vi.fn(async () => ({ id: 'm1', text: 't' })),
    archive: vi.fn(async () => ({ id: 'space-a', archived: true })),
    attachFile: vi.fn(async () => ({ id: 'f1', size: 1, sha256: 'h' })),
    create: vi.fn(async (_actor: unknown, input: { title: string; parentId?: string }) => ({ id: 'new-space', title: input.title })),
    update: vi.fn(),
  }
  const agents = {
    getAgent: vi.fn(async (id: string) => id === 'agent-caller' ? CALLER : TARGET),
  }
  return {
    context,
    spaces,
    agents,
    services: {
      faberloomContext: context,
      faberloomSpaces: spaces,
      faberloomAgents: agents,
      workspaceRegistry: { list: () => [{ id: 'ws-a', path: CWD }] },
    },
  }
}

/** A calling session in Space A. */
function exec() {
  return { agent: { id: 'p', session: { header: { cwd: CWD } } }, signal: new AbortController().signal }
}

describe('W1.1 Space data surface', () => {
  it('filters context reads and refuses writes into another Space', async () => {
    const { services: graph, context } = services()
    const tools = harness(graph)
    const listed = await tools.get('faberloom_context_list')!.execute({} as never, exec() as never) as { entries: { entryId: string }[] }
    expect(listed.entries.map(entry => entry.entryId)).toEqual(['e-a'])

    await expect(tools.get('faberloom_context_create')!.execute(
      { title: 'x', body: 'y', spaceId: 'space-b' } as never, exec() as never,
    )).rejects.toThrow('contexto de otro espacio')
    expect(context.create).not.toHaveBeenCalled()

    await tools.get('faberloom_context_create')!.execute(
      { title: 'x', body: 'y' } as never, exec() as never,
    )
    expect(context.create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ spaceId: 'space-a' }))
  })

  it('refuses editing an entry of another Space and importing context', async () => {
    const { services: graph, context } = services()
    const tools = harness(graph)
    await expect(tools.get('faberloom_context_update')!.execute(
      { entryId: 'e-b', title: 'x' } as never, exec() as never,
    )).rejects.toThrow('contexto de otro espacio')
    expect(context.update).not.toHaveBeenCalled()

    await expect(tools.get('faberloom_context_import')!.execute(
      { payload: '{}' } as never, exec() as never,
    )).rejects.toThrow('operación del dueño')
    expect(context.import).not.toHaveBeenCalled()
  })

  it('refuses memory, files, archive, and sub-Space writes in another Space', async () => {
    const { services: graph, spaces } = services()
    const tools = harness(graph)
    await expect(tools.get('faberloom_spaces_remember')!.execute({ id: 'space-b', text: 'x' } as never, exec() as never))
      .rejects.toThrow('datos de otro espacio')
    await expect(tools.get('faberloom_spaces_attach_file')!.execute(
      { id: 'space-b', name: 'a.txt', contentBase64: 'eA==' } as never, exec() as never,
    )).rejects.toThrow('datos de otro espacio')
    await expect(tools.get('faberloom_spaces_archive')!.execute({ id: 'space-b' } as never, exec() as never))
      .rejects.toThrow('datos de otro espacio')
    await expect(tools.get('faberloom_spaces_create')!.execute(
      { title: 'hijo', parentId: 'space-b' } as never, exec() as never,
    )).rejects.toThrow('sub-espacio bajo otro espacio')
    expect(spaces.remember).not.toHaveBeenCalled()
    expect(spaces.attachFile).not.toHaveBeenCalled()
    expect(spaces.archive).not.toHaveBeenCalled()
    expect(spaces.create).not.toHaveBeenCalled()
  })

  it('refuses reparenting the caller Space under another Space', async () => {
    const { services: graph, spaces } = services()
    const tools = harness(graph)
    await expect(tools.get('faberloom_spaces_update')!.execute(
      { id: 'space-a', parentId: 'space-b' } as never, exec() as never,
    )).rejects.toThrow('mover su espacio bajo otro espacio')
    expect(spaces.update).not.toHaveBeenCalled()
  })
})
