import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomSpaces from '../src/index.ts'
import type { FaberLoomSpaceId, SpaceActor } from '../src/index.ts'
import { approvePendingInheritance } from './helpers/approve-inheritance.ts'

/** Boot the real storage/domain composition plus the spaces service. */
async function harness() {
  const pool = new MemoryMediaPool()
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomSpaces)
  return { ctx, spaces: ctx.faberloomSpaces }
}

const ADMIN: SpaceActor = { id: 'admin@muitowork.com', role: 'admin', companyId: undefined, readOnly: false }
const SONDEL: SpaceActor = { id: 'compras2@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }
const SONDEL_RO: SpaceActor = { ...SONDEL, readOnly: true }
const SONEPAR: SpaceActor = { id: 'otro@sonepar.com', role: 'client_b2b', companyId: 'co-sonepar', readOnly: false }
const COLLEAGUE: SpaceActor = { id: 'logistica2@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }

describe('FaberLoomSpaces', () => {
  it('F01 · creates and lists a client space with no MWT reference', async () => {
    const { spaces } = await harness()
    const studies = await spaces.create(SONDEL, { title: 'Estudios' })
    expect(studies.id).toMatch(/[0-9a-f-]{36}/)
    expect(studies.parentId).toBeUndefined()
    expect(studies.companyId).toBe('co-sondel')
    expect(studies.version).toBe(1)
    expect((await spaces.list(SONDEL)).map(space => space.title)).toEqual(['Estudios'])
    expect(await spaces.list(SONEPAR)).toEqual([])
    expect(await spaces.get(SONDEL, studies.id)).toMatchObject({ title: 'Estudios' })
    await expect(spaces.get(SONDEL, 'missing' as FaberLoomSpaceId)).rejects.toThrow('not found')
  })

  it('declares a per-agent permission, including automatic', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Marluvas' })
    expect(await spaces.agentPermission(SONDEL, space.id, 'agent-1')).toBe('propone')
    const raised = await spaces.setAgentPermission(SONDEL, space.id, 'agent-1', 'supervisado')
    expect(raised.agentPermissions).toEqual({ 'agent-1': 'supervisado' })
    expect(await spaces.agentPermission(SONDEL, space.id, 'agent-1')).toBe('supervisado')
    const automatic = await spaces.setAgentPermission(SONDEL, space.id, 'agent-1', 'automatico')
    expect(automatic.agentPermissions).toEqual({ 'agent-1': 'automatico' })
    expect(await spaces.agentPermission(SONDEL, space.id, 'agent-1')).toBe('automatico')
    expect(automatic.agentPermissionHistory.map(entry => entry.level)).toEqual(['supervisado', 'automatico'])
    expect(automatic.agentPermissionHistory.every(entry => entry.by === SONDEL.id && entry.agentId === 'agent-1')).toBe(true)
    await expect(spaces.setAgentPermission(SONEPAR, space.id, 'agent-1', 'supervisado'))
      .rejects.toThrow('cannot manage this space')
  })

  it('links two spaces symmetrically and drops the link with either side', async () => {
    const { spaces } = await harness()
    const marluvas = await spaces.create(SONDEL, { title: 'Marluvas' })
    const tecmater = await spaces.create(SONDEL, { title: 'Tecmater' })
    const foreign = await spaces.create(ADMIN, { title: 'Global' })
    const shared = await spaces.create(ADMIN, { title: 'Compartido' })
    await spaces.update(ADMIN, shared.id, { members: [SONDEL.id] })
    const links = await spaces.link(SONDEL, marluvas.id, tecmater.id)
    expect(links.map(link => link.spaceIds)).toEqual([[marluvas.id, tecmater.id].sort()])
    expect((await spaces.listLinks(SONDEL, tecmater.id)).length).toBe(1)
    // Repeating the gesture adds nothing.
    expect((await spaces.link(SONDEL, tecmater.id, marluvas.id)).length).toBe(1)
    await expect(spaces.link(SONDEL, marluvas.id, marluvas.id)).rejects.toThrow('linked to itself')
    await expect(spaces.link(SONDEL, marluvas.id, foreign.id)).rejects.toThrow('cannot read the linked space')
    // A Space another member shared is readable, so it can be connected.
    expect((await spaces.link(SONDEL, marluvas.id, shared.id)).length).toBe(2)
    await spaces.unlink(SONDEL, marluvas.id, shared.id)
    await spaces.unlink(SONDEL, tecmater.id, marluvas.id)
    expect(await spaces.listLinks(SONDEL, marluvas.id)).toEqual([])
    await spaces.link(SONDEL, marluvas.id, tecmater.id)
    await spaces.remove(SONDEL, tecmater.id)
    expect(await spaces.listLinks(SONDEL, marluvas.id)).toEqual([])
  })

  it('folds a duplicate into the keeper, moving its memory and files', async () => {
    const { spaces } = await harness()
    const keeper = await spaces.create(SONDEL, { title: 'Prueba', workspaceId: 'ws-local' })
    const duplicate = await spaces.create(SONDEL, { title: 'Prueba', workspaceId: 'ws-remote' })
    const child = await spaces.create(SONDEL, { title: 'Hijo del duplicado', parentId: duplicate.id })
    await spaces.remember(SONDEL, 'nota del duplicado', [duplicate.id])
    const file = await spaces.attachFile(SONDEL, duplicate.id, {
      name: 'nota.txt', mediaType: 'text/plain', contentBase64: Buffer.from('hola').toString('base64'),
    })
    await spaces.update(SONDEL, duplicate.id, { members: ['miembro@cliente.com'], prompt: 'Contexto del duplicado' })

    const merged = await spaces.merge(SONDEL, keeper.id, [duplicate.id])

    expect(merged.id).toBe(keeper.id)
    expect(merged.workspaceId).toBe('ws-local')
    expect(merged.prompt).toBe('Contexto del duplicado')
    expect(merged.members).toEqual(['miembro@cliente.com'])
    expect((await spaces.list(SONDEL)).map(space => space.id).sort()).toEqual([keeper.id, child.id].sort())
    expect((await spaces.listMemory(SONDEL, keeper.id)).map(entry => entry.text)).toEqual(['nota del duplicado'])
    expect((await spaces.listFiles(SONDEL, keeper.id)).map(entry => entry.id)).toEqual([file.id])
    // The child of the folded Space follows the keeper instead of becoming an
    // orphan at the root.
    expect((await spaces.get(SONDEL, child.id)).parentId).toBe(keeper.id)
    // The duplicate's file record now answers through the keeper.
    expect(await spaces.readFile(SONDEL, file.id)).toMatchObject({ spaceId: keeper.id })
    await expect(spaces.merge(SONDEL, keeper.id, ['missing' as FaberLoomSpaceId])).resolves.toMatchObject({ id: keeper.id })
  })

  it('creates a sub-space and rejects a missing or unmanageable parent', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Marluvas' })
    const child = await spaces.create(SONDEL, { title: 'Eguisa', parentId: parent.id })
    expect(child.parentId).toBe(parent.id)
    await expect(spaces.create(SONDEL, { title: 'x', parentId: 'nope' as FaberLoomSpaceId }))
      .rejects.toThrow('parent space nope not found')
    const foreign = await spaces.create(ADMIN, { title: 'Global' })
    await expect(spaces.create(SONDEL, { title: 'y', parentId: foreign.id }))
      .rejects.toThrow('identity cannot create a sub-space here')
  })

  it('moves a space under another and refuses cycles', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Padre' })
    const child = await spaces.create(SONDEL, { title: 'Hijo', parentId: parent.id })
    const other = await spaces.create(SONDEL, { title: 'Otro' })

    await expect(spaces.update(SONDEL, parent.id, { parentId: child.id }))
      .rejects.toThrow('cannot be nested under one of its descendants')
    await expect(spaces.update(SONDEL, parent.id, { parentId: parent.id }))
      .rejects.toThrow('cannot be its own parent')
    expect((await spaces.update(SONDEL, child.id, { parentId: other.id })).parentId).toBe(other.id)
    expect((await spaces.update(SONDEL, child.id, { parentId: null })).parentId).toBeUndefined()
  })

  it('stores the responsible agent on the space and shares it across a parent and its sub-space', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Padre', agentId: 'agent-1' })
    const child = await spaces.create(SONDEL, { title: 'Hijo', parentId: parent.id, agentId: 'agent-1' })
    expect((await spaces.get(SONDEL, parent.id)).agentId).toBe('agent-1')
    expect((await spaces.get(SONDEL, child.id)).agentId).toBe('agent-1')
    expect((await spaces.get(SONDEL, child.id)).parentId).toBe(parent.id)

    expect((await spaces.update(SONDEL, child.id, { agentId: 'agent-2' })).agentId).toBe('agent-2')
    expect((await spaces.update(SONDEL, child.id, { agentId: null })).agentId).toBeUndefined()
  })

  it('mirrors a workspace when a space adopts one', async () => {
    const { spaces } = await harness()
    const adopted = await spaces.create(SONDEL, { title: 'SICOP', workspaceId: 'ws-sicop' })
    expect((await spaces.get(SONDEL, adopted.id)).workspaceId).toBe('ws-sicop')

    const own = await spaces.create(SONDEL, { title: 'Propio' })
    expect(own.workspaceId).toBeUndefined()
    expect((await spaces.update(SONDEL, own.id, { workspaceId: 'ws-1' })).workspaceId).toBe('ws-1')
    expect((await spaces.update(SONDEL, own.id, { workspaceId: null })).workspaceId).toBeUndefined()
  })

  it('remembers space-scoped memory and inherits it into sub-spaces', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Padre' })
    const child = await spaces.create(SONDEL, { title: 'Hijo', parentId: parent.id })
    await approvePendingInheritance(spaces, SONDEL, child.id, parent.id)
    await spaces.remember(SONDEL, 'dato del padre', [parent.id])
    await spaces.remember(SONDEL, 'dato solo hijo', [child.id])
    await spaces.remember(SONDEL, 'en los dos', [parent.id, child.id])

    expect((await spaces.listMemory(SONDEL, parent.id)).map(entry => entry.text)).toEqual(['dato del padre', 'en los dos'])
    expect((await spaces.listMemory(SONDEL)).map(entry => entry.text)).toHaveLength(3)
    expect((await spaces.effectiveMemory(SONDEL, child.id)).map(entry => entry.text))
      .toEqual(['dato del padre', 'dato solo hijo', 'en los dos'])

    await spaces.update(SONDEL, child.id, { inheritContext: false })
    expect((await spaces.effectiveMemory(SONDEL, child.id)).map(entry => entry.text))
      .toEqual(['dato solo hijo', 'en los dos'])

    await expect(spaces.effectiveMemory(SONEPAR, child.id)).rejects.toThrow('access denied')
    await expect(spaces.remember(SONEPAR, 'x', [parent.id])).rejects.toThrow('access denied')
  })

  it('keeps a private memory entry to its owner and hides it from every other reader', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'SICOP' })
    const shared = await spaces.remember(SONDEL, 'dato compartido', [space.id])
    const secret = await spaces.remember(SONDEL, 'dato privado', [space.id])
    expect(shared.visibility).toBe('shared')
    expect(secret.visibility).toBe('shared')

    await spaces.setMemoryVisibility(SONDEL, secret.id, 'private')
    // The owner still reads both of its own entries.
    expect((await spaces.listMemory(SONDEL, space.id)).map(entry => entry.text))
      .toEqual(['dato compartido', 'dato privado'])
    // A reader with access to the Space reads only the shared one.
    expect((await spaces.listMemory(ADMIN, space.id)).map(entry => entry.text)).toEqual(['dato compartido'])

    await expect(spaces.setMemoryVisibility(ADMIN, secret.id, 'shared')).rejects.toThrow('memory access denied')
    await expect(spaces.setMemoryVisibility(SONDEL, 'missing', 'private')).rejects.toThrow('not found')
    expect((await spaces.setMemoryVisibility(SONDEL, secret.id, 'shared')).visibility).toBe('shared')

    // Editing keeps the entry's identity and capture origin while replacing
    // its text and visibility; another identity cannot rewrite it.
    const edited = await spaces.updateMemory(SONDEL, secret.id, { text: 'dato privado corregido', visibility: 'private' })
    expect(edited).toMatchObject({ id: secret.id, text: 'dato privado corregido', visibility: 'private', spaceIds: [space.id] })
    await expect(spaces.updateMemory(ADMIN, secret.id, { text: 'ajeno' })).rejects.toThrow('memory access denied')
    await expect(spaces.updateMemory(SONDEL, 'missing', { text: 'x' })).rejects.toThrow('not found')
    await expect(spaces.updateMemory(SONDEL, secret.id, { text: '   ' })).rejects.toThrow('text is required')
    expect((await spaces.listMemory(SONDEL, space.id)).map(entry => entry.text)).toEqual(['dato compartido', 'dato privado corregido'])
  })

  it('links memory to the Session that captured it and drops it when that Session is deleted', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'SICOP' })
    const captured = await spaces.remember(SONDEL, 'factura 505433', [space.id], 'sess-1')
    expect(captured.sessionId).toBe('sess-1')
    await spaces.remember(SONDEL, 'nota a mano', [space.id])
    await spaces.remember(SONDEL, 'otra sesión', [space.id], 'sess-2')

    // Only the entries captured from that Session go.
    expect(await spaces.forgetMemoryBySession(SONDEL, 'sess-1')).toBe(1)
    expect((await spaces.listMemory(SONDEL, space.id)).map(entry => entry.text)).toEqual(['nota a mano', 'otra sesión'])
    expect(await spaces.forgetMemoryBySession(SONDEL, 'sess-1')).toBe(0)
  })

  it('F02 · inheritance off omits the parent context; on includes it', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Marluvas' })
    await spaces.update(SONDEL, parent.id, { context: { catalog: 'marluvas' } })
    const child = await spaces.create(SONDEL, { title: 'Eguisa', parentId: parent.id })
    await approvePendingInheritance(spaces, SONDEL, child.id, parent.id)

    const inherited = await spaces.effectiveContext(SONDEL, child.id)
    expect(inherited.resolved).toEqual({ catalog: 'marluvas' })
    expect(inherited.sources).toEqual([child.id, parent.id])

    await spaces.update(SONDEL, child.id, { inheritContext: false })
    const isolated = await spaces.effectiveContext(SONDEL, child.id)
    expect(isolated.resolved).toEqual({})
    expect(isolated.sources).toEqual([child.id])
  })

  it('excludes an ancestor explicitly and surfaces conflicts instead of prioritizing', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Parent' })
    await spaces.update(SONDEL, parent.id, { context: { tone: 'formal', catalog: 'p' } })
    const child = await spaces.create(SONDEL, { title: 'Child', parentId: parent.id })
    await approvePendingInheritance(spaces, SONDEL, child.id, parent.id)
    await spaces.update(SONDEL, child.id, { context: { tone: 'informal' }, excluded: [parent.id] })

    const excluded = await spaces.effectiveContext(SONDEL, child.id)
    expect(excluded.resolved).toEqual({ tone: 'informal' })
    expect(excluded.excluded).toEqual([parent.id])

    await spaces.update(SONDEL, child.id, { excluded: [] })
    const conflicted = await spaces.effectiveContext(SONDEL, child.id)
    expect(conflicted.conflicts).toEqual([{
      key: 'tone',
      candidates: [
        { spaceId: child.id, value: 'informal' },
        { spaceId: parent.id, value: 'formal' },
      ],
    }])
    expect(conflicted.resolved).toEqual({ catalog: 'p' })
  })

  it('folds a parent into its child without leaving a dangling parent id', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Padre' })
    const child = await spaces.create(SONDEL, { title: 'Hijo', parentId: parent.id })
    const merged = await spaces.merge(SONDEL, child.id, [parent.id])
    expect(merged.parentId).toBeUndefined()
    expect(await spaces.get(SONDEL, child.id)).toMatchObject({ parentId: undefined })
  })

  it('updates title, members, and context; bumps the version; archives', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Draft' })
    const updated = await spaces.update(SONDEL, space.id, { title: 'Marluvas', members: [SONEPAR.id], context: { currency: 'USD' } })
    expect(updated).toMatchObject({ title: 'Marluvas', members: [SONEPAR.id], context: { currency: 'USD' }, version: 2 })
    const archived = await spaces.archive(SONDEL, space.id)
    expect(archived).toMatchObject({ archived: true, version: 3 })
  })

  it('enforces console-role ACL: own spaces writable, tenant scope, and admin override', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Sondel' })

    // A console read-only role still owns and manages its own spaces.
    const own = await spaces.create(SONDEL_RO, { title: 'Propio' })
    expect(own.ownerId).toBe(SONDEL_RO.id)
    expect((await spaces.update(SONDEL_RO, own.id, { title: 'Editado' })).title).toBe('Editado')
    expect((await spaces.archive(SONDEL_RO, own.id)).archived).toBe(true)
    expect(await spaces.remove(SONDEL_RO, own.id)).toBe(true)

    await expect(spaces.effectiveContext(SONEPAR, space.id)).rejects.toThrow('access denied')
    await expect(spaces.resolveWorkdir(SONEPAR, space.id)).rejects.toThrow('access denied')
    await expect(spaces.previewLink(SONEPAR, space.id)).rejects.toThrow('access denied')
    await expect(spaces.get(SONEPAR, space.id)).rejects.toThrow('access denied')

    const members = await spaces.update(SONDEL, space.id, { members: [COLLEAGUE.id, SONEPAR.id] })
    expect(members.members).toEqual([COLLEAGUE.id, SONEPAR.id])
    expect(await spaces.get(COLLEAGUE, space.id)).toMatchObject({ title: 'Sondel' })

    const adminEdited = await spaces.update(ADMIN, space.id, { title: 'Renamed' })
    expect(adminEdited).toMatchObject({ title: 'Renamed', version: 3 })
  })

  it('F37 · personal scope stays isolated per identity', async () => {
    const { spaces } = await harness()
    expect(spaces.personalScope(SONDEL.id)).toEqual({ kind: 'personal', ownerId: SONDEL.id })
    expect(spaces.personalScope(SONEPAR.id)).not.toEqual(spaces.personalScope(SONDEL.id))
  })

  it('resolves an opaque work-directory reference, never a path', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Work' })
    const reference = await spaces.resolveWorkdir(SONDEL, space.id)
    expect(reference.kind).toBe('opaque')
    expect(reference.ref).toMatch(/^fw_[0-9a-f]{16}$/)
    expect(reference.ref).not.toContain('/')
    expect((await spaces.resolveWorkdir(SONDEL, space.id)).ref).toBe(reference.ref)
  })

  it('F41 · previews audience and shared material before linking', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Shared' })
    await spaces.update(SONDEL, space.id, { members: [COLLEAGUE.id], context: { pricing: 'vip' } })
    expect(await spaces.previewLink(SONDEL, space.id)).toEqual({ newlyVisibleTo: [COLLEAGUE.id], sharedContextKeys: ['pricing'] })
  })

  it('registers MWT sources as directives, inherits them, and enforces company scope', async () => {
    const { spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Marluvas' })
    await spaces.update(SONDEL, parent.id, {
      sources: [{ kind: 'mwt-company', id: 'co-sondel' }, { kind: 'mwt-product', id: 'SKU-1' }],
    })
    const child = await spaces.create(SONDEL, { title: 'Eguisa', parentId: parent.id })
    await approvePendingInheritance(spaces, SONDEL, child.id, parent.id)

    const context = await spaces.effectiveContext(SONDEL, child.id)
    expect(context.dataSources).toEqual([
      { kind: 'mwt-company', id: 'co-sondel' },
      { kind: 'mwt-product', id: 'SKU-1' },
    ])
    expect(context.directives).toHaveLength(2)
    expect(context.directives[0]).toContain('MWT.ONE')

    await expect(spaces.update(SONDEL, child.id, { sources: [{ kind: 'mwt-company', id: 'co-sonepar' }] }))
      .rejects.toThrow('source company outside the identity scope')
    const adminSet = await spaces.update(ADMIN, child.id, { sources: [{ kind: 'mwt-company', id: 'co-any' }] })
    expect(adminSet.sources).toEqual([{ kind: 'mwt-company', id: 'co-any' }])
  })

  it('attaches, lists, and reads a space file, enforcing ACL and the size cap', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Docs' })
    const content = Buffer.from('hola mundo').toString('base64')
    const file = await spaces.attachFile(SONDEL, space.id, { name: 'nota.txt', mediaType: 'text/plain', contentBase64: content })
    expect(file).toMatchObject({ name: 'nota.txt', mediaType: 'text/plain', size: 10 })
    expect(file.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect((await spaces.listFiles(SONDEL, space.id)).map(entry => entry.name)).toEqual(['nota.txt'])
    expect((await spaces.readFile(SONDEL, file.id)).contentBase64).toBe(content)

    await expect(spaces.listFiles(SONEPAR, space.id)).rejects.toThrow('access denied')
    await expect(spaces.readFile(SONEPAR, file.id)).rejects.toThrow('access denied')
    await expect(spaces.attachFile(SONEPAR, space.id, { name: 'x', mediaType: 'text/plain', contentBase64: '' }))
      .rejects.toThrow('cannot manage')
    await expect(spaces.attachFile(SONDEL, space.id, {
      name: 'big', mediaType: 'text/plain', contentBase64: Buffer.alloc(1_000_001).toString('base64'),
    })).rejects.toThrow('inline limit')
    await expect(spaces.readFile(SONDEL, 'missing-file')).rejects.toThrow('not found')
  })

  it('removes a space permanently with its attached files', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Temporal' })
    const doomed = await spaces.attachFile(SONDEL, space.id, { name: 'nota.txt', mediaType: 'text/plain', contentBase64: Buffer.from('hola').toString('base64') })
    const other = await spaces.create(SONDEL, { title: 'Se queda' })
    const kept = await spaces.attachFile(SONDEL, other.id, { name: 'otro.txt', mediaType: 'text/plain', contentBase64: Buffer.from('queda').toString('base64') })

    expect(await spaces.remove(SONDEL, space.id)).toBe(true)
    expect((await spaces.list(SONDEL)).map(entry => entry.title)).toEqual(['Se queda'])
    await expect(spaces.get(SONDEL, space.id)).rejects.toThrow('not found')
    await expect(spaces.readFile(SONDEL, doomed.id)).rejects.toThrow('not found')
    expect((await spaces.readFile(SONDEL, kept.id)).name).toBe('otro.txt')
    await expect(spaces.remove(SONDEL, space.id)).rejects.toThrow('not found')
  })

  it('real console identity: a read-only client_b2b manages only its own spaces', async () => {
    const { spaces } = await harness()
    const adminSpace = await spaces.create(ADMIN, { title: 'Compartido' })
    const actor: SpaceActor = { id: 'compras2@sondelsa.com', role: 'client_b2b', companyId: 'c588c410-468a-4d54-b676-3bec174eb39d', readOnly: true }
    expect((await spaces.create(actor, { title: 'Propio' })).ownerId).toBe(actor.id)
    await expect(spaces.update(actor, adminSpace.id, { title: 'x' })).rejects.toThrow('cannot manage')
    await expect(spaces.archive(actor, adminSpace.id)).rejects.toThrow('cannot manage')
    await expect(spaces.remove(actor, adminSpace.id)).rejects.toThrow('cannot manage')
  })

  it('imports a shared space under the remote id, idempotently, and only the publisher reads it without a grant', async () => {
    const { spaces } = await harness()
    const owner: SpaceActor = { id: 'ana@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }
    const imported = await spaces.importShared({ id: 'sp-remote', ownerId: owner.id, title: 'SICOP', context: { area: 'compras' }, workspaceId: 'ws-sicop' })
    expect(imported).toMatchObject({ id: 'sp-remote', ownerId: owner.id, title: 'SICOP', context: { area: 'compras' }, workspaceId: 'ws-sicop', version: 1 })
    // Idempotent: a second import never overwrites the stored record.
    const again = await spaces.importShared({ id: 'sp-remote', ownerId: owner.id, title: 'Otro' })
    expect(again.title).toBe('SICOP')
    // A later import binds the sidebar Workspace an earlier one lacked.
    const legacy = await spaces.importShared({ id: 'sp-legacy', ownerId: owner.id, title: 'Viejo' })
    expect(legacy.workspaceId).toBeUndefined()
    const bound = await spaces.importShared({ id: 'sp-legacy', ownerId: owner.id, title: 'Viejo', workspaceId: 'ws-late' })
    expect(bound.workspaceId).toBe('ws-late')
    // The publisher reads it; a stranger without a grant does not.
    expect((await spaces.list(owner)).map(space => space.id)).toContain('sp-remote')
    await expect(spaces.get(SONEPAR, 'sp-remote' as FaberLoomSpaceId)).rejects.toThrow('access denied')
  })

  it('denies a company-scoped Space to a member with no company scope', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Eguisa' })
    await spaces.update(SONDEL, space.id, { members: ['sinempresa@example.com'] })
    const noCompany: SpaceActor = { id: 'sinempresa@example.com', role: 'client_b2b', companyId: undefined, readOnly: false }

    await expect(spaces.get(noCompany, space.id)).rejects.toThrow('access denied')
    expect(await spaces.list(noCompany)).toEqual([])
    // An admin without a company keeps the support path.
    expect((await spaces.get(ADMIN, space.id)).id).toBe(space.id)
  })

  it('does not inherit context from a parent in another company', async () => {
    const { ctx, spaces } = await harness()
    const parent = await spaces.create(SONDEL, { title: 'Parent' })
    await spaces.update(SONDEL, parent.id, { context: { secret: 'sondel-only' } })
    const child = await spaces.create(SONEPAR, { title: 'Child' })
    // Forge a cross-company parent link; the service's own update refuses it.
    const table = ctx.storageDomain.get('faberloom_spaces')?.table('spaces')
    await table?.update(child.id, record => ({ ...(record as Record<string, unknown>), parentId: parent.id, inheritContext: true }))

    const effective = await spaces.effectiveContext(SONEPAR, child.id)
    expect(effective.resolved['secret']).toBeUndefined()
  })
})

describe('O5-01 · inherited memory stays out of the experience', () => {
  it('keeps imported text listed but out of the model until the owner approves it', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Base heredada' })

    const inherited = await spaces.inheritMemory(SONDEL, [space.id], 'regla vieja de la base anterior')
    expect(inherited.origin).toBe('legacy')
    expect(await spaces.listMemory(SONDEL, space.id)).toHaveLength(1)
    expect(await spaces.effectiveMemory(SONDEL, space.id)).toEqual([])

    const approved = await spaces.approveInheritedMemory(SONDEL, inherited.id)
    expect(approved.origin).toBe('live')
    expect(approved.approvedAt).not.toBeNull()
    expect((await spaces.effectiveMemory(SONDEL, space.id)).map(entry => entry.text))
      .toEqual(['regla vieja de la base anterior'])

    await expect(spaces.approveInheritedMemory(SONDEL, inherited.id))
      .rejects.toThrow('already part of the experience')
  })

  it('does not duplicate an inherited entry when the import runs twice', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Base heredada' })

    const first = await spaces.inheritMemory(SONDEL, [space.id], 'dato antiguo')
    const second = await spaces.inheritMemory(SONDEL, [space.id], 'dato antiguo')

    expect(second.id).toBe(first.id)
    expect(await spaces.listMemory(SONDEL, space.id)).toHaveLength(1)
  })

  it('lets only the owner approve, and keeps the entry outside another owner experience', async () => {
    const { spaces } = await harness()
    const space = await spaces.create(SONDEL, { title: 'Base heredada' })
    const inherited = await spaces.inheritMemory(SONDEL, [space.id], 'dato antiguo')

    await expect(spaces.approveInheritedMemory(SONEPAR, inherited.id))
      .rejects.toThrow('only the owner can approve')
    // Another owner cannot even reach the space's experience, let alone the entry.
    await expect(spaces.effectiveMemory(SONEPAR, space.id)).rejects.toThrow('access denied')
  })
})
