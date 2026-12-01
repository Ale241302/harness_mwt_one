/**
 * W1.8 (T10 negative): the access check that guards a media read denies before
 * any metadata exists. A denial carries the reason code and a null grant id, so
 * the caller learns neither another owner's grant, its expiry, nor that the
 * media path resolved the resource at all. The negative control is a denial that
 * returns the grant id or the grant's metadata anyway.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess, { type Config } from '../src/index.ts'

const OWNER = 'alvaro@muitowork.com'
const OTHER = 'otra@muitowork.com'
const AGENT = 'mail-agent'
/** No protected class needs a signature for these decisions. */
const CONFIG: Config = { protectedActionTypes: [], signingAuthorities: [], signerIdentityAudience: [] }

/** Boot the real storage/domain composition plus the access service. */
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

describe('W1.8 media denial', () => {
  it('denies a media read in another context without disclosing the grant', async () => {
    const { access } = await harness()
    const grant = await access.grant(OWNER, { action: 'mail.attachment.read', agentId: AGENT, context: 'space-a' })

    const denied = await access.check({
      ownerId: OWNER,
      action: 'mail.attachment.read',
      agentId: AGENT,
      context: 'space-b',
    })

    expect(denied).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
    expect(JSON.stringify(denied)).not.toContain(grant.id)
    expect(JSON.stringify(denied)).not.toContain('space-a')
  })

  it('denies another owner and reports none of the grant metadata', async () => {
    const { access } = await harness()
    await access.grant(OWNER, { action: 'mail.attachment.read', agentId: AGENT, context: 'space-a' })

    const foreign = await access.check({
      ownerId: OTHER,
      action: 'mail.attachment.read',
      agentId: AGENT,
      context: 'space-a',
    })

    expect(foreign).toEqual({ allowed: false, reason: 'NO_GRANT', grantId: null })
  })

  it('keeps a revoked or expired grant invisible while naming the reason', async () => {
    const { access } = await harness()
    const revoked = await access.grant(OWNER, { action: 'mail.attachment.read', agentId: AGENT, context: 'space-a' })
    await access.revokeGrant(OWNER, revoked.id)
    await access.grant(OWNER, {
      action: 'mail.attachment.read', agentId: AGENT, context: 'space-c', expiresAt: '2026-01-01T00:00:00.000Z',
    })

    const revokedDecision = await access.check({
      ownerId: OWNER, action: 'mail.attachment.read', agentId: AGENT, context: 'space-a', now: '2026-12-01T00:00:00.000Z',
    })
    const expiredDecision = await access.check({
      ownerId: OWNER, action: 'mail.attachment.read', agentId: AGENT, context: 'space-c', now: '2026-12-01T00:00:00.000Z',
    })

    expect(revokedDecision).toEqual({ allowed: false, reason: 'REVOKED', grantId: null })
    expect(expiredDecision).toEqual({ allowed: false, reason: 'EXPIRED', grantId: null })
  })

  it('allows the exact context and returns the grant that decided it', async () => {
    const { access } = await harness()
    const grant = await access.grant(OWNER, { action: 'mail.attachment.read', agentId: AGENT, context: 'space-a' })

    const allowed = await access.check({
      ownerId: OWNER, action: 'mail.attachment.read', agentId: AGENT, context: 'space-a',
    })

    expect(allowed).toEqual({ allowed: true, reason: 'GRANTED', grantId: grant.id })
  })
})
