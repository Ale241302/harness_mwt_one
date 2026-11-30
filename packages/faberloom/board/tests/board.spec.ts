import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomBoard from '../src/index.ts'
import type { FaberLoomBoardItemId } from '../src/index.ts'

/** Boot the storage/domain composition plus the board service. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomBoard)
  return { ctx, board: ctx.faberloomBoard }
}

const OWNER = 'compras2@sondelsa.com'
const ACTOR = { id: OWNER, kind: 'human' as const }
const OTHER = { id: 'otro@sonepar.com' }

describe('FaberLoomBoard', () => {
  it('W-13 / F16 Â· approving prepares nothing; an effect needs an explicit authorization', async () => {
    const { board } = await harness()
    const item = await board.create(OWNER, { title: 'Proforma Eguisa', summary: 'borrador', evidence: ['mw:price:701414'] })
    expect(item).toMatchObject({ status: 'waiting_approval', version: 1 })
    await board.setSeverity(OWNER, item.id, 'MEDIUM', 'HUMAN')
    const current = await board.get(ACTOR, item.id)
    const approved = await board.approve(ACTOR, item.id, {
      expectedRowVersion: current.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })
    expect(approved.status).toBe('approved')
    expect(approved.approvedRevision).toBe(1)
    expect(approved.effects).toEqual([])

    await expect(board.recordEffect(OWNER, item.id, { ref: 'mail:1' })).rejects.toThrow('NO_AUTHORIZATION')
    const effected = await board.recordEffect(OWNER, item.id, { ref: 'mail:1', authorization: 'user-approved-send', detail: 'enviado' })
    expect(effected.effects).toEqual([{ ref: 'mail:1', detail: 'enviado', authorization: 'user-approved-send', at: expect.any(String) as string }])
    expect((await board.complete(OWNER, item.id)).status).toBe('completed')
  })

  it('requires real evidence on every revision', async () => {
    const { board } = await harness()
    await expect(board.create(OWNER, { title: 'x', summary: 's', evidence: [] })).rejects.toThrow('NO_EVIDENCE')
    await expect(board.create(OWNER, { title: 'x', summary: 's', evidence: ['  '] })).rejects.toThrow('NO_EVIDENCE')
    const item = await board.create(OWNER, { title: 'x', summary: 's', evidence: ['ev'] })
    await expect(board.submitRevision(OWNER, item.id, { summary: 'v2', evidence: [] })).rejects.toThrow('NO_EVIDENCE')
    await expect(board.submitRevision(OWNER, item.id, { summary: 'v2', evidence: ['ev2'] })).resolves.toMatchObject({ version: 2 })
  })

  it('F05 Â· approval binds to the exact revision and survives a correction as history', async () => {
    const { board } = await harness()
    const item = await board.create(OWNER, { title: 'x', summary: 'v1', evidence: ['ev'] })
    const withSeverity = await board.setSeverity(OWNER, item.id, 'MEDIUM', 'HUMAN')
    await board.approve(ACTOR, item.id, {
      expectedRowVersion: withSeverity.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })
    const corrected = await board.submitRevision(OWNER, item.id, { summary: 'v2', evidence: ['ev2'] })
    expect(corrected).toMatchObject({ version: 2, status: 'waiting_approval', approvedRevision: 1 })
    await expect(board.approve(ACTOR, item.id, {
      expectedRowVersion: corrected.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })).rejects.toThrow('STALE_REVISION')
    const approved = await board.approve(ACTOR, item.id, {
      expectedRowVersion: corrected.rowVersion, expectedArtifactVersion: 2, expectedArtifactHash: corrected.artifactHash ?? '',
    })
    expect(approved.approvedRevision).toBe(2)
  })

  it('clears the approval on reopen so a publisher cannot apply the old diff', async () => {
    const { board } = await harness()
    const item = await board.create(OWNER, { title: 'x', summary: 'v1', evidence: ['ev'] })
    const withSeverity = await board.setSeverity(OWNER, item.id, 'MEDIUM', 'HUMAN')
    const approved = await board.approve(ACTOR, item.id, {
      expectedRowVersion: withSeverity.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })
    expect(approved.approvedRevision).toBe(1)
    const reopened = await board.reopen(OWNER, item.id)
    expect(reopened).toMatchObject({ state: 'PENDIENTE_CRITERIO', status: 'reopened', approvedRevision: null })
  })

  it('F09 Â· a change after approval goes stale and blocks approval and effects until revalidated', async () => {
    const { board } = await harness()
    const item = await board.create(OWNER, { title: 'x', summary: 'v1', evidence: ['ev'] })
    const withSeverity = await board.setSeverity(OWNER, item.id, 'MEDIUM', 'HUMAN')
    await board.approve(ACTOR, item.id, {
      expectedRowVersion: withSeverity.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })
    const stale = await board.markStale(OWNER, item.id, 'price changed')
    expect(stale).toMatchObject({ stale: true, status: 'needs_review', approvedRevision: null })
    await expect(board.approve(ACTOR, item.id, {
      expectedRowVersion: stale.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })).rejects.toThrow('REVALIDATION_REQUIRED')
    await expect(board.recordEffect(OWNER, item.id, { ref: 'mail:1', authorization: 'a' })).rejects.toThrow('REVALIDATION_REQUIRED')
    const revalidated = await board.revalidate(OWNER, item.id, false)
    expect(revalidated).toMatchObject({ stale: false, staleReason: null, status: 'needs_review' })
    const approved = await board.approve(ACTOR, item.id, {
      expectedRowVersion: revalidated.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '',
    })
    expect(approved.status).toBe('approved')
  })

  it('walks the exception states and enforces owner-only mutations', async () => {
    const { board } = await harness()
    const item = await board.create(OWNER, { title: 'x', summary: 's', evidence: ['ev'] })
    expect((await board.requestData(OWNER, item.id)).status).toBe('waiting_data')
    expect((await board.fail(OWNER, item.id)).status).toBe('failed')
    expect((await board.reopen(OWNER, item.id)).status).toBe('reopened')

    await expect(board.approve('otro', item.id, { expectedRowVersion: item.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: item.artifactHash ?? '' })).rejects.toThrow('NO_ACCESS')
    await expect(board.submitRevision('otro', item.id, { summary: 's', evidence: ['e'] })).rejects.toThrow('NO_ACCESS')
    await expect(board.recordEffect('otro', item.id, { ref: 'r', authorization: 'a' })).rejects.toThrow('NO_ACCESS')
    await expect(board.markStale('otro', item.id, 'x')).rejects.toThrow('NO_ACCESS')
    await expect(board.revalidate('otro', item.id, false)).rejects.toThrow('NO_ACCESS')
    await expect(board.requestData('otro', item.id)).rejects.toThrow('NO_ACCESS')
    await expect(board.complete(OWNER, item.id)).rejects.toThrow('not approved')
    await expect(board.get(ACTOR, 'missing' as FaberLoomBoardItemId)).rejects.toThrow('not found')
  })

  it('lists items by owner and status', async () => {
    const { board } = await harness()
    const first = await board.create(OWNER, { title: 'a', summary: 's', evidence: ['e'] })
    await board.create(OTHER.id, { title: 'b', summary: 's', evidence: ['e'] })
    expect((await board.list(ACTOR)).map(item => item.id)).toEqual([first.id])
    expect(await board.list(OTHER)).toHaveLength(1)
    expect(await board.list(ACTOR, { status: 'waiting_approval' })).toHaveLength(1)
    expect(await board.list(ACTOR, { status: 'approved' })).toEqual([])
  })

  it('archives one item instead of destroying it, owner-only', async () => {
    const { board } = await harness()
    const item = await board.create(OWNER, { title: 'x', summary: 's', evidence: ['e'] })
    await expect(board.remove('otro', item.id)).rejects.toThrow('NO_ACCESS')
    expect(await board.remove(OWNER, item.id)).toBe(true)
    expect((await board.get(ACTOR, item.id)).archivedAt).not.toBeNull()
    expect(await board.list(ACTOR)).toEqual([])
    expect(await board.listArchived(ACTOR)).toHaveLength(1)
  })

  it('D-05 Â· a submission that names no artifact type is a task, never untyped', async () => {
    const { board } = await harness()
    const blank = await board.create(OWNER, { title: 'x', summary: 's', evidence: ['e'], artifactType: '  ' })
    expect(blank.artifactType).toBe('tarea')
    const named = await board.create(OWNER, { title: 'y', summary: 's', evidence: ['e2'], artifactType: 'proforma' })
    expect(named.artifactType).toBe('proforma')
  })

  it('links a task to a routine, owner-only, and creates with one', async () => {
    const { board } = await harness()
    const linked = await board.create(OWNER, { title: 'x', summary: 's', evidence: ['e'], routineId: 'routine-1' })
    expect(linked.routineId).toBe('routine-1')
    await expect(board.setRoutine('otro', linked.id, 'routine-2')).rejects.toThrow('NO_ACCESS')
    expect((await board.setRoutine(OWNER, linked.id, 'routine-2')).routineId).toBe('routine-2')
    expect((await board.setRoutine(OWNER, linked.id, null)).routineId).toBeNull()
  })
})
