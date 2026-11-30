import { describe, expect, it, vi } from 'vitest'
import { apply, type Config } from '../src/index.ts'

interface CapturedTool {
  readonly name: string
  readonly execute: (args: never, exec?: never) => Promise<unknown>
  readonly output: { render: (args: never, value: never) => readonly { type: string; text?: string }[] }
  readonly presentCall: (args: never) => unknown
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

const OWNER = 'compras2@sondelsa.com'
const CONFIG: Config = { ownerId: OWNER, role: 'client_b2b', companyId: 'co-sondel', readOnly: false, contextTools: true }

/** One context entry the fake service returns. */
function entry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1', spaceId: 'sp-1', title: 'Regla', body: 'x', version: 1, visibility: 'shared',
    authorId: OWNER, ownerId: OWNER, createdAt: 'c', updatedAt: 'u',
    ...overrides,
  }
}

/** A fake context service exposing the methods the tools call. */
function fakeContext() {
  return {
    list: vi.fn(async () => [entry()]),
    create: vi.fn(async () => entry({ visibility: 'pending' })),
    update: vi.fn(async () => entry({ version: 2 })),
    versions: vi.fn(async () => [{ version: 1, title: 'Regla', body: 'x', authorId: OWNER, createdAt: 'c' }]),
    restore: vi.fn(async () => entry({ version: 3 })),
    approve: vi.fn(async () => entry({ visibility: 'shared' })),
    reject: vi.fn(async () => entry({ visibility: 'local' })),
    remove: vi.fn(async () => true),
    export: vi.fn(async () => ({ filename: 'f.json', content: '{"schemaVersion":1}', entries: 1 })),
    import: vi.fn(async () => ({ created: 1, skipped: 0 })),
  }
}

const render = (tool: CapturedTool, value: Record<string, unknown>): string =>
  tool.output.render({} as never, value as never)[0]?.text ?? ''

describe('faberloom context tools', () => {
  it('registers the context tools even when an old profile sets contextTools false', () => {
    const tools = harness(Object.assign({}, CONFIG, { contextTools: false }), { faberloomContext: fakeContext() })
    expect(tools.get('faberloom_context_list')).toBeDefined()
    expect(tools.get('faberloom_context_create')).toBeDefined()
  })

  it('scopes context tools to the session readable Spaces', async () => {
    const context = fakeContext()
    context.list.mockResolvedValue([
      entry({ id: 'c1', spaceId: 'sp-1' }),
      entry({ id: 'c2', spaceId: 'sp-2' }),
      entry({ id: 'c3', spaceId: '' }),
    ])
    const tools = harness(CONFIG, {
      faberloomContext: context,
      faberloomSessionAgent: { spaceIdFor: async () => 'sp-1', readableSpaceIds: async () => new Set(['sp-1']) },
    })
    const exec = { agent: { session: { id: 's' } } }
    const listed = await tools.get('faberloom_context_list')!.execute({} as never, exec as never)
    expect(listed).toMatchObject({ entries: [{ spaceId: 'sp-1' }, { spaceId: '' }] })
    await expect(tools.get('faberloom_context_create')!.execute({ title: 't', body: 'b', spaceId: 'sp-2' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_context_export')!.execute({ spaceId: 'sp-2' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_context_export')!.execute({} as never, exec as never))
      .rejects.toThrow(/especific/u)
    await expect(tools.get('faberloom_context_update')!.execute({ entryId: 'c2' } as never, exec as never))
      .rejects.toThrow(/otro espacio/u)
    await expect(tools.get('faberloom_context_update')!.execute({ entryId: 'c3' } as never, exec as never))
      .rejects.toThrow(/personal/u)
  })

  it('lets a read grant read curated context but not edit it', async () => {
    const context = fakeContext()
    context.list.mockResolvedValue([
      entry({ id: 'c1', spaceId: 'sp-1' }),
      entry({ id: 'c2', spaceId: 'sp-2' }),
    ])
    const tools = harness(CONFIG, {
      faberloomContext: context,
      faberloomSessionAgent: {
        spaceIdFor: async () => 'sp-1',
        readableSpaceIds: async () => new Set(['sp-1', 'sp-2']),
        writableSpaceIds: async () => new Set(['sp-1']),
      },
    })
    const exec = { agent: { session: { id: 's' } } }
    const listed = await tools.get('faberloom_context_list')!.execute({} as never, exec as never)
    expect(listed).toMatchObject({ entries: [{ spaceId: 'sp-1' }, { spaceId: 'sp-2' }] })
    expect(await tools.get('faberloom_context_export')!.execute({ spaceId: 'sp-2' } as never, exec as never))
      .toMatchObject({ filename: 'f.json' })
    await expect(tools.get('faberloom_context_create')!.execute({ title: 't', body: 'b', spaceId: 'sp-2' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_context_update')!.execute({ entryId: 'c2' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
    await expect(tools.get('faberloom_context_remove')!.execute({ entryId: 'c2' } as never, exec as never))
      .rejects.toThrow(/escribir/u)
  })

  it('refuses to create context while the session Space is still unresolved', async () => {
    const tools = harness(CONFIG, {
      faberloomContext: fakeContext(),
      faberloomSessionAgent: {
        spaceIdFor: async () => undefined,
        readableSpaceIds: async () => new Set<string>(),
        writableSpaceIds: async () => new Set<string>(),
      },
    })
    const exec = { agent: { session: { id: 's' } } }
    await expect(tools.get('faberloom_context_create')!.execute({ title: 't', body: 'b' } as never, exec as never))
      .rejects.toThrow(/no se pudo resolver/u)
  })

  it('lists, creates, edits, versions, restores, approves, rejects, and removes context', async () => {
    const service = fakeContext()
    const tools = harness(CONFIG, { faberloomContext: service })
    const actor = { id: OWNER }

    const listed = await tools.get('faberloom_context_list')!.execute({} as never)
    expect(service.list).toHaveBeenCalledWith(actor)
    expect(render(tools.get('faberloom_context_list')!, listed as Record<string, unknown>)).toContain('1 context entry')

    const created = await tools.get('faberloom_context_create')!.execute({ title: 'Regla', body: 'x', spaceId: 'sp-1' } as never)
    expect(service.create).toHaveBeenCalledWith(actor, { title: 'Regla', body: 'x', spaceId: 'sp-1' })
    expect(created).toMatchObject({ entryId: 'c1', visibility: 'pending' })

    await tools.get('faberloom_context_update')!.execute({ entryId: 'c1', body: 'y' } as never)
    expect(service.update).toHaveBeenCalledWith(actor, 'c1', { body: 'y' })
    await tools.get('faberloom_context_update')!.execute({ entryId: 'c1', title: 'Otra' } as never)
    expect(service.update).toHaveBeenLastCalledWith(actor, 'c1', { title: 'Otra' })

    const versions = await tools.get('faberloom_context_versions')!.execute({ entryId: 'c1' } as never)
    expect(service.versions).toHaveBeenCalledWith(actor, 'c1')
    expect(render(tools.get('faberloom_context_versions')!, versions as Record<string, unknown>)).toContain('1 context entry')

    await tools.get('faberloom_context_restore')!.execute({ entryId: 'c1', version: 1 } as never)
    expect(service.restore).toHaveBeenCalledWith(actor, 'c1', 1)
    expect((await tools.get('faberloom_context_approve')!.execute({ entryId: 'c1' } as never))).toMatchObject({ visibility: 'shared' })
    expect((await tools.get('faberloom_context_reject')!.execute({ entryId: 'c1' } as never))).toMatchObject({ visibility: 'local' })
    expect(await tools.get('faberloom_context_remove')!.execute({ entryId: 'c1' } as never)).toMatchObject({ visibility: 'removed' })
    expect(service.remove).toHaveBeenCalledWith(actor, 'c1')
  })

  it('exports and imports the context record', async () => {
    const service = fakeContext()
    const tools = harness(CONFIG, { faberloomContext: service })
    const actor = { id: OWNER }

    const exported = await tools.get('faberloom_context_export')!.execute({ spaceId: 'sp-1', format: 'markdown' } as never)
    expect(service.export).toHaveBeenCalledWith(actor, { spaceId: 'sp-1', format: 'markdown' })
    expect(render(tools.get('faberloom_context_export')!, exported as Record<string, unknown>)).toContain('Contexto exportado')

    const imported = await tools.get('faberloom_context_import')!.execute({ payload: '{"schemaVersion":1,"entries":[]}' } as never)
    expect(service.import).toHaveBeenCalledWith(actor, '{"schemaVersion":1,"entries":[]}')
    expect(imported).toMatchObject({ created: 1, skipped: 0 })
    expect(render(tools.get('faberloom_context_import')!, imported as Record<string, unknown>)).toContain('Contexto importado')
  })

  it('fails loud when the context service is not mounted', async () => {
    const tools = harness(CONFIG, {})
    await expect(tools.get('faberloom_context_list')!.execute({} as never)).rejects.toThrow('not mounted')
  })

  it('renders an empty list without entries', async () => {
    const service = fakeContext()
    service.list.mockResolvedValueOnce([])
    const tools = harness(CONFIG, { faberloomContext: service })
    const listed = await tools.get('faberloom_context_list')!.execute({} as never)
    expect(render(tools.get('faberloom_context_list')!, listed as Record<string, unknown>)).toBe('No context entries.')
  })
})
