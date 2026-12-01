/**
 * W2.2: the connection registry is durable, idempotent, and only advances its
 * revision. Two deliveries of one fact leave one row; a restart keeps it; a
 * stale revision never lowers it; a revoked connection never becomes active.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomConnections from '../src/index.ts'
import { applyRegistryEvent, type ConnectionRegistryInput } from '../src/registry.ts'

const OWNER = 'owner@muitowork.com'
const OTHER = 'other@muitowork.com'
const NOW = '2026-12-01T10:00:00.000Z'

/** Boot storage plus the connections service over one medium. */
async function harness(pool = new MemoryMediaPool()) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomConnections)
  return { pool, connections: ctx.faberloomConnections }
}

/** One fact about one connection. */
function event(overrides: Partial<ConnectionRegistryInput> = {}): ConnectionRegistryInput {
  return {
    eventId: 'evt-1',
    connectionId: 'cn-1',
    originSpaceId: 'sp-a',
    destinationSpaceId: 'sp-b',
    form: 'extract',
    fields: ['sku', 'description'],
    purpose: 'Elegir el repuesto correcto',
    caseId: 'case-1',
    state: 'requested',
    revision: 1,
    ...overrides,
  }
}

describe('W2.2 connection registry', () => {
  it('leaves one row and one revision when the same fact is delivered twice', async () => {
    const { connections } = await harness()
    await connections.recordConnectionEvent(OWNER, event())
    await connections.recordConnectionEvent(OWNER, event())
    const rows = await connections.connectionRegistry(OWNER)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ connectionId: 'cn-1', revision: 1, state: 'requested' })
  })

  it('advances the revision and never lowers it with a stale event', async () => {
    const { connections } = await harness()
    await connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-1', revision: 1 }))
    await connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-2', revision: 2, state: 'approved' }))
    const stale = await connections.recordConnectionEvent(OWNER, event({
      eventId: 'evt-3',
      revision: 1,
      state: 'requested',
    }))
    expect(stale).toMatchObject({ revision: 2, state: 'approved' })
    expect(await connections.connectionRegistry(OWNER)).toHaveLength(1)
  })

  it('never returns a revoked connection to an active state', async () => {
    const { connections } = await harness()
    await connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-1', revision: 1 }))
    await connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-2', revision: 2, state: 'approved' }))
    await connections.recordConnectionEvent(OWNER, event({
      eventId: 'evt-3',
      revision: 3,
      state: 'revoked',
      revokedAt: '2026-12-01T10:00:00.000Z',
      revokedBy: OWNER,
    }))
    const revived = await connections.recordConnectionEvent(OWNER, event({
      eventId: 'evt-4',
      revision: 4,
      state: 'approved',
    }))
    expect(revived).toMatchObject({ revision: 3, state: 'revoked', revokedBy: OWNER })
  })

  it('keeps one row and the highest revision under two concurrent facts', async () => {
    const { connections } = await harness()
    await Promise.all([
      connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-2', revision: 2, state: 'approved' })),
      connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-3', revision: 3, state: 'approved' })),
    ])
    const rows = await connections.connectionRegistry(OWNER)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.revision).toBe(3)
  })

  it('keeps the highest revision across a burst of concurrent facts', async () => {
    const { connections } = await harness()
    const facts = Array.from({ length: 20 }, (_, index) => {
      const revision = 20 - index
      return connections.recordConnectionEvent(
        OWNER,
        event({
          eventId: `evt-${revision}`,
          revision,
          state: index === 0 ? 'revoked' : 'requested',
        }),
      )
    })
    await Promise.all(facts)
    const rows = await connections.connectionRegistry(OWNER)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.revision).toBe(20)
    expect(rows[0]?.state).toBe('revoked')
  })

  it('decides a stale revision and a duplicate without a storage write', () => {
    const first = applyRegistryEvent(undefined, OWNER, event({ eventId: 'evt-1', revision: 2 }), NOW)
    const duplicate = applyRegistryEvent(first.entry, OWNER, event({ eventId: 'evt-1', revision: 2 }), NOW)
    expect(duplicate).toMatchObject({ accepted: false, outcome: 'DUPLICATE' })
    const stale = applyRegistryEvent(first.entry, OWNER, event({ eventId: 'evt-2', revision: 1 }), NOW)
    expect(stale).toMatchObject({ accepted: false, outcome: 'STALE_REVISION' })
    expect(stale.entry.revision).toBe(2)
    const revoked = applyRegistryEvent(
      { ...first.entry, state: 'revoked', revision: 3 },
      OWNER,
      event({ eventId: 'evt-3', revision: 4, state: 'approved' }),
      NOW,
    )
    expect(revoked).toMatchObject({ accepted: false, outcome: 'REVOKED_STAYS' })
    expect(revoked.entry.state).toBe('revoked')
  })

  it('keeps the trace across a restart over the same medium', async () => {
    const pool = new MemoryMediaPool()
    const first = await harness(pool)
    await first.connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-1', revision: 1 }))
    await first.connections.recordConnectionEvent(OWNER, event({ eventId: 'evt-2', revision: 2, state: 'approved' }))

    const second = await harness(pool)
    const rows = await second.connections.connectionRegistry(OWNER)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ state: 'approved', revision: 2, fields: ['sku', 'description'] })
  })

  it('keeps each owner to its own registry', async () => {
    const { connections } = await harness()
    await connections.recordConnectionEvent(OWNER, event())
    await connections.recordConnectionEvent(OTHER, event({ connectionId: 'cn-2' }))
    expect(await connections.connectionRegistry(OWNER)).toHaveLength(1)
    expect(await connections.connectionRegistry(OTHER)).toHaveLength(1)
    expect((await connections.connectionRegistry(OTHER))[0]?.connectionId).toBe('cn-2')
  })
})
