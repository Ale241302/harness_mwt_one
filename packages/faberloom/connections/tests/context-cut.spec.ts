/**
 * W1.5 — context cut for drafts.
 *
 * A draft's Space is provenance: an update that omits it keeps it, a policy saved
 * for one Space never authorizes a draft of another, and a draft with no Space
 * uses only the owner-wide policy. Before this wave an update without `spaceId`
 * erased it, silently moving the draft to the owner-wide policy.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomConnections from '../src/index.ts'

const OWNER = 'owner@muitowork.com'

/** Boot storage plus the connections service. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomConnections)
  return { ctx, connections: ctx.faberloomConnections }
}

const open: Context[] = []
afterEach(async () => {
  await Promise.all(open.splice(0).map(ctx => ctx.fiber.dispose()))
})

describe('W1.5 draft context cut', () => {
  it('keeps the draft Space when an update omits it', async () => {
    const { ctx, connections } = await harness()
    open.push(ctx)
    const draft = await connections.saveDraft(OWNER, {
      to: ['a@b.c'], subject: 'Proforma', text: 'Cuerpo', spaceId: 'sp-a',
    })
    expect(draft.spaceId).toBe('sp-a')
    const updated = await connections.updateDraft(OWNER, draft.id, draft.revision, {
      to: ['a@b.c'], subject: 'Proforma editada', text: 'Cuerpo editado',
    })
    expect(updated.spaceId).toBe('sp-a')
    const current = (await connections.listDrafts(OWNER)).find(entry => entry.id === draft.id)
    expect(current?.spaceId).toBe('sp-a')
  })

  it('lets an explicit Space change the provenance', async () => {
    const { ctx, connections } = await harness()
    open.push(ctx)
    const draft = await connections.saveDraft(OWNER, {
      to: ['a@b.c'], subject: 'Proforma', text: 'Cuerpo', spaceId: 'sp-a',
    })
    const updated = await connections.updateDraft(OWNER, draft.id, draft.revision, {
      to: ['a@b.c'], subject: 'Proforma', text: 'Cuerpo', spaceId: 'sp-b',
    })
    expect(updated.spaceId).toBe('sp-b')
  })

  it('does not let the policy of one Space authorize a draft of another', async () => {
    const { ctx, connections } = await harness()
    open.push(ctx)
    await connections.saveEmailPolicy(OWNER, { spaceId: 'sp-a', enabled: true, threshold: 0 })
    expect(await connections.emailPolicy(OWNER, 'sp-a')).toMatchObject({ enabled: true, threshold: 0 })
    expect(await connections.emailPolicy(OWNER, 'sp-b')).toMatchObject({ enabled: false })
    expect(await connections.emailPolicy(OWNER)).toMatchObject({ enabled: false })
    const draft = await connections.saveDraft(OWNER, {
      to: ['a@b.c'], subject: 'Proforma', text: 'Cuerpo', spaceId: 'sp-b',
    })
    expect(draft.spaceId).toBe('sp-b')
    expect(await connections.emailPolicy(OWNER, draft.spaceId)).toMatchObject({ enabled: false })
  })

  it('keeps a draft with no Space on the owner-wide policy only', async () => {
    const { ctx, connections } = await harness()
    open.push(ctx)
    await connections.saveEmailPolicy(OWNER, { spaceId: 'sp-a', enabled: true, threshold: 0 })
    const draft = await connections.saveDraft(OWNER, { to: ['a@b.c'], subject: 'Proforma', text: 'Cuerpo' })
    expect(draft.spaceId).toBeNull()
    expect(await connections.emailPolicy(OWNER, draft.spaceId)).toMatchObject({ enabled: false })
  })
})
