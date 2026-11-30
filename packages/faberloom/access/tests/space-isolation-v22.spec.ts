/**
 * W1.1/T10 negative: a grant authorizes one owner, action, agent, and context.
 * Another agent in another Space cannot borrow it, and a denial exposes no
 * grant id or content.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess, { type Config } from '../src/index.ts'

const OWNER = 'alvaro@muitowork.com'
const CONFIG: Config = { protectedActionTypes: [], signingAuthorities: [], signerIdentityAudience: [] }

/** Boot the access service over an in-memory domain. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess, CONFIG)
  return { access: ctx.faberloomAccess }
}

describe('W1.1 space isolation', () => {
  it('does not let an agent in another Space borrow a grant', async () => {
    const { access } = await harness()
    await access.grant(OWNER, { action: 'mail.read', agentId: 'agent-a1', context: 'space-a' })
    const decision = await access.check({ ownerId: OWNER, action: 'mail.read', agentId: 'agent-b1', context: 'space-b' })
    expect(decision).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
  })

  it('does not let the same agent borrow a grant from another context', async () => {
    const { access } = await harness()
    await access.grant(OWNER, { action: 'mail.read', agentId: 'agent-a1', context: 'space-a' })
    const decision = await access.check({ ownerId: OWNER, action: 'mail.read', agentId: 'agent-a1', context: 'space-b' })
    expect(decision).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
  })

  it('keeps the local positive control: the granted agent reads its own Space', async () => {
    const { access } = await harness()
    const grant = await access.grant(OWNER, { action: 'mail.read', agentId: 'agent-a1', context: 'space-a' })
    const decision = await access.check({ ownerId: OWNER, action: 'mail.read', agentId: 'agent-a1', context: 'space-a' })
    expect(decision).toEqual({ allowed: true, reason: 'GRANTED', grantId: grant.id })
  })

  it('denies after revocation without leaking the revoked grant', async () => {
    const { access } = await harness()
    const grant = await access.grant(OWNER, { action: 'mail.read', agentId: 'agent-a1', context: 'space-a' })
    await access.revokeGrant(OWNER, grant.id)
    const decision = await access.check({ ownerId: OWNER, action: 'mail.read', agentId: 'agent-a1', context: 'space-a' })
    expect(decision).toEqual({ allowed: false, reason: 'REVOKED', grantId: null })
  })

  it('does not let a second Space of the same owner reach the first one', async () => {
    const { access } = await harness()
    await access.grant(OWNER, { action: 'mail.read', agentId: 'agent-a1', context: 'space-a1' })
    const decision = await access.check({ ownerId: OWNER, action: 'mail.read', agentId: 'agent-a2', context: 'space-a2' })
    expect(decision).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
  })

  it('does not let another tenant reach a grant by reusing its agent and context names', async () => {
    const { access } = await harness()
    await access.grant(OWNER, { action: 'mail.send', agentId: 'agent-a1', context: 'space-a1' })
    const decision = await access.check({
      ownerId: 'otro@sonepar.com', action: 'mail.send', agentId: 'agent-a1', context: 'space-a1',
    })
    expect(decision).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
  })

  it('does not widen a read grant to another action', async () => {
    const { access } = await harness()
    await access.grant(OWNER, { action: 'mail.read', agentId: 'agent-a1', context: 'space-a1' })
    const decided = await access.check({ ownerId: OWNER, action: 'mail.send', agentId: 'agent-a1', context: 'space-a1' })
    expect(decided).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
  })
})
