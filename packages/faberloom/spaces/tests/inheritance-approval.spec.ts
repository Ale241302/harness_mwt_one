/**
 * W6.2: a child only consumes its parent's own material under an exact
 * approval. Creating a child requests; turning inheritance on requests; the
 * parent owner approves the revision and fingerprint it saw, within 90 days.
 * Q02 and Q03 live here: no grandparent re-export, no cycle, exclusions win.
 */
import { describe, expect, it } from 'vitest'
import { inheritanceFingerprint } from '../src/inheritance.ts'
import type { FaberLoomSpaceId } from '../src/types.ts'
import {
  COMPANY_A,
  OWNER_A,
  OWNER_A2,
  bootBoard,
} from '../../board/tests/helpers/harness.ts'

const OWNER = { id: OWNER_A, role: 'admin', companyId: COMPANY_A, readOnly: false }
const OTHER = { id: OWNER_A2, role: 'client_b2b', companyId: COMPANY_A, readOnly: false }

/** Approve the pending request for one pair with the exact stored revision. */
async function approve(
  harness: Awaited<ReturnType<typeof bootBoard>>,
  childId: FaberLoomSpaceId,
  parentId: FaberLoomSpaceId,
  overrides: { readonly kinds?: readonly ('context' | 'memory' | 'rule' | 'document')[]; readonly fields?: readonly string[]; readonly validUntil?: string | null } = {},
) {
  const pending = (await harness.spaces.inheritances(OWNER, childId))
    .find(row => row.ancestorSpaceId === parentId && row.descendantSpaceId === childId && row.state === 'requested')
  if (pending === undefined) throw new Error('no pending inheritance')
  return await harness.spaces.approveInheritance(OWNER, pending.id, {
    kind: 'approve',
    expectedRevision: pending.revision,
    expectedFingerprint: inheritanceFingerprint(pending),
    ...overrides,
  })
}

describe('W6.2 approved inheritance', () => {
  it('creation requests but never activates', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { regla: 'del padre' } })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })

    const rows = await harness.spaces.inheritances(OWNER, child.id)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.state).toBe('requested')
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({})

    await approve(harness, child.id, parent.id)
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({ regla: 'del padre' })
  })

  it('activates in one step only when the parent owner includes the express approval', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { regla: 'del padre' } })
    const child = await harness.spaces.create(OWNER, {
      title: 'Hijo',
      parentId: parent.id,
      inheritApproval: { purpose: 'Trabajar el mismo caso', kinds: ['context'] },
    })
    const rows = await harness.spaces.inheritances(OWNER, child.id)
    expect(rows[0]?.state).toBe('approved')
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({ regla: 'del padre' })
  })

  it('refuses a validity beyond the 90-day ceiling and a different approval date', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    const tooLong = new Date(Date.now() + 91 * 24 * 60 * 60 * 1000).toISOString()
    await expect(harness.spaces.requestInheritance(OWNER, child.id, {
      purpose: 'Fuera del techo', kinds: ['context'], validUntil: tooLong,
    })).rejects.toMatchObject({ code: 'VALIDITY_TOO_LONG' })
    // The request froze 90 days; an approval cannot replace that date.
    await expect(approve(harness, child.id, parent.id, { validUntil: tooLong }))
      .rejects.toMatchObject({ code: 'SCOPE_WIDENED' })
  })

  it('only the parent owner approves', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    const pending = (await harness.spaces.inheritances(OWNER, child.id))[0]
    expect(pending).toBeDefined()
    await expect(harness.spaces.approveInheritance(OTHER, pending!.id, {
      kind: 'approve',
      expectedRevision: pending!.revision,
      expectedFingerprint: inheritanceFingerprint(pending!),
    })).rejects.toMatchObject({ code: 'NOT_PARENT_OWNER' })
  })

  it('refuses a stale revision or a different fingerprint', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    const pending = (await harness.spaces.inheritances(OWNER, child.id))[0]!
    await expect(harness.spaces.approveInheritance(OWNER, pending.id, {
      kind: 'approve',
      expectedRevision: 2,
      expectedFingerprint: inheritanceFingerprint(pending),
    })).rejects.toMatchObject({ code: 'STALE_VERSION' })
    await expect(harness.spaces.approveInheritance(OWNER, pending.id, {
      kind: 'approve',
      expectedRevision: 1,
      expectedFingerprint: 'otra',
    })).rejects.toMatchObject({ code: 'FINGERPRINT_MISMATCH' })
  })

  it('cannot add a kind the request did not name', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    const child = await harness.spaces.create(OWNER, {
      title: 'Hijo',
      parentId: parent.id,
    })
    // The stored request covers context and memory; adding document is a widening.
    const pending = (await harness.spaces.inheritances(OWNER, child.id))[0]!
    await expect(harness.spaces.approveInheritance(OWNER, pending.id, {
      kind: 'approve',
      expectedRevision: pending.revision,
      expectedFingerprint: inheritanceFingerprint(pending),
      kinds: ['context', 'memory', 'document'],
    })).rejects.toMatchObject({ code: 'SCOPE_WIDENED' })
  })

  it('does not re-export the grandparent through the parent (Q02)', async () => {
    const harness = await bootBoard()
    const grandparent = await harness.spaces.create(OWNER, { title: 'Abuelo' })
    await harness.spaces.update(OWNER, grandparent.id, { context: { abuelo: 'dato del abuelo' } })
    const parent = await harness.spaces.create(OWNER, { title: 'Padre', parentId: grandparent.id })
    await approve(harness, parent.id, grandparent.id)
    await harness.spaces.update(OWNER, parent.id, { context: { padre: 'dato del padre' } })
    const child = await harness.spaces.create(OWNER, { title: 'Nieto', parentId: parent.id })
    await approve(harness, child.id, parent.id)

    const context = await harness.spaces.effectiveContext(OWNER, child.id)
    expect(context.resolved).toHaveProperty('padre')
    expect(context.resolved).not.toHaveProperty('abuelo')
    expect(context.sources).toEqual([child.id, parent.id])
  })

  it('rejects a cycle and moving suspends the old inheritance (Q03)', async () => {
    const harness = await bootBoard()
    const first = await harness.spaces.create(OWNER, { title: 'A' })
    const second = await harness.spaces.create(OWNER, { title: 'B', parentId: first.id })
    await expect(harness.spaces.update(OWNER, first.id, { parentId: second.id }))
      .rejects.toThrow('descendants')
    await expect(harness.spaces.update(OWNER, first.id, { parentId: first.id }))
      .rejects.toThrow('own parent')

    await harness.spaces.update(OWNER, first.id, { context: { origen: 'A' } })
    await approve(harness, second.id, first.id)
    expect((await harness.spaces.effectiveContext(OWNER, second.id)).resolved).toEqual({ origen: 'A' })

    const third = await harness.spaces.create(OWNER, { title: 'C' })
    await harness.spaces.update(OWNER, third.id, { context: { origen: 'C' } })
    await harness.spaces.update(OWNER, second.id, { parentId: third.id })
    expect((await harness.spaces.effectiveContext(OWNER, second.id)).resolved).toEqual({})
    const rows = await harness.spaces.inheritances(OWNER, second.id)
    expect(rows.some(row => row.ancestorSpaceId === third.id && row.state === 'requested')).toBe(true)
    await approve(harness, second.id, third.id)
    expect((await harness.spaces.effectiveContext(OWNER, second.id)).resolved).toEqual({ origen: 'C' })
  })

  it('an exclusion prevails over the approved inheritance and its memory', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { regla: 'del padre' } })
    await harness.spaces.remember(OWNER, 'memoria del padre', [parent.id])
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    await approve(harness, child.id, parent.id)
    await harness.spaces.update(OWNER, child.id, { excluded: [parent.id] })
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({})
    expect(await harness.spaces.effectiveMemory(OWNER, child.id)).toEqual([])
  })

  it('a narrowed field approval only delivers the named key', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { allowed: 'A', secret: 'S' } })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    await approve(harness, child.id, parent.id, { fields: ['allowed'] })
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({ allowed: 'A' })
    const resolution = await harness.spaces.resolveContributions(OWNER, child.id)
    expect(resolution.contributions.map(entry => entry.id)).toContain('rule:allowed')
    expect(resolution.contributions.map(entry => entry.id)).not.toContain('rule:secret')
  })

  it('excludes one memory contribution while keeping the rest', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    const kept = await harness.spaces.remember(OWNER, 'memoria que queda', [parent.id])
    const dropped = await harness.spaces.remember(OWNER, 'memoria que se excluye', [parent.id])
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    await approve(harness, child.id, parent.id)
    await harness.spaces.update(OWNER, child.id, { excluded: [`memory:${dropped.id}` as FaberLoomSpaceId] })
    expect((await harness.spaces.effectiveMemory(OWNER, child.id)).map(entry => entry.id)).toEqual([kept.id])
  })

  it('a memory-only approval delivers memory but not context', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { regla: 'del padre' } })
    await harness.spaces.remember(OWNER, 'memoria del padre', [parent.id])
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    await approve(harness, child.id, parent.id, { kinds: ['memory'] })
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({})
    expect((await harness.spaces.effectiveMemory(OWNER, child.id)).map(entry => entry.text)).toEqual(['memoria del padre'])
    const resolution = await harness.spaces.resolveContributions(OWNER, child.id)
    expect(resolution.contributions.some(entry => entry.kind === 'memory')).toBe(true)
    expect(resolution.contributions.some(entry => entry.kind === 'rule')).toBe(false)
  })

  it('a revoked inheritance does not reactivate when inheritance is turned off and on', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { regla: 'del padre' } })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    const approved = await approve(harness, child.id, parent.id)
    await harness.spaces.revokeInheritance(OWNER, approved.id)
    await harness.spaces.update(OWNER, child.id, { inheritContext: false })
    await harness.spaces.update(OWNER, child.id, { inheritContext: true })
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({})
  })

  it('an expired inheritance does not deliver', async () => {
    const harness = await bootBoard()
    const parent = await harness.spaces.create(OWNER, { title: 'Padre' })
    await harness.spaces.update(OWNER, parent.id, { context: { regla: 'del padre' } })
    const child = await harness.spaces.create(OWNER, { title: 'Hijo', parentId: parent.id })
    const pending = (await harness.spaces.inheritances(OWNER, child.id))[0]!
    await harness.spaces.revokeInheritance(OWNER, pending.id)
    const expired = await harness.spaces.requestInheritance(OWNER, child.id, {
      purpose: 'Vence ya', kinds: ['context'], validUntil: new Date(Date.now() - 60_000).toISOString(),
    })
    await harness.spaces.approveInheritance(OWNER, expired.id, {
      kind: 'approve',
      expectedRevision: expired.revision,
      expectedFingerprint: inheritanceFingerprint(expired),
    })
    expect((await harness.spaces.effectiveContext(OWNER, child.id)).resolved).toEqual({})
  })
})
