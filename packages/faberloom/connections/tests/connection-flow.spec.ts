/**
 * W6.1: a cross-Space connection is requested with an exact scope, approved
 * only against the revision and fingerprint the approver saw, and revoked
 * terminally. An old revision shows its own state and leads to the current one.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomConnections from '../src/index.ts'
import { ConnectionFlowError, connectionFingerprint, type ConnectionRequestInput } from '../src/flow.ts'
import type { CatalogRequester } from '../src/catalog.ts'

const OWNER = 'owner@muitowork.com'
const OTHER = 'other@muitowork.com'

/** Boot storage plus the connections service. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomConnections)
  return ctx.faberloomConnections
}

/** The owner acting for one company. */
const REQUESTER: CatalogRequester = {
  ownerId: OWNER,
  actorId: OWNER,
  companyId: 'marluvas',
  audiences: ['owner'],
}

/** One exportable N2 resource in the origin Space. */
function resource(id = 'res-1', version = '1') {
  return {
    id,
    version,
    provenance: 'erp',
    companyId: 'marluvas',
    spaceId: 'sp-origin',
    audiences: ['owner'],
    dataClass: 'N2' as const,
    reviewed: true,
    exportableFields: ['sku', 'description'],
    descriptor: { alias: 'Ficha tÃ©cnica', purpose: 'Elegir el repuesto', audiences: ['owner'] },
  }
}

/** One complete request. */
function request(overrides: Partial<ConnectionRequestInput> = {}): ConnectionRequestInput {
  return {
    connectionId: 'cn-1',
    requesterId: OWNER,
    originSpaceId: 'sp-origin',
    destinationSpaceId: 'sp-destination',
    form: 'extract',
    fields: ['description', 'sku'],
    resourceIds: ['res-1'],
    resourceVersions: { 'res-1': '1' },
    purpose: 'Elegir el repuesto correcto',
    caseId: 'case-1',
    validUntil: null,
    singleUse: false,
    ...overrides,
  }
}

/** A request stored and approved, ready to deliver. */
async function approveRequest(connections: Awaited<ReturnType<typeof harness>>, overrides: Partial<ConnectionRequestInput> = {}) {
  await connections.registerCatalogResource(OWNER, resource())
  const requested = await connections.requestConnection(OWNER, REQUESTER, request(overrides))
  const fingerprint = connectionFingerprint({
    originSpaceId: requested.originSpaceId,
    destinationSpaceId: requested.destinationSpaceId,
    form: requested.form,
    fields: requested.fields,
    resourceIds: requested.resourceIds,
    resourceVersions: requested.resourceVersions,
    purpose: requested.purpose,
    caseId: requested.caseId,
    validUntil: requested.validUntil,
    singleUse: requested.singleUse,
  })
  return await connections.decideConnection(OWNER, OWNER, requested.connectionId, {
    kind: 'approve',
    expectedRevision: requested.revision,
    expectedFingerprint: fingerprint,
  })
}

describe('W6.1 connection flow', () => {
  it('requests a connection with the exact scope and leaves it inert', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    const row = await connections.requestConnection(OWNER, REQUESTER, request())
    expect(row).toMatchObject({
      state: 'requested',
      revision: 1,
      fields: ['description', 'sku'],
      resourceIds: ['res-1'],
      resourceVersions: { 'res-1': '1' },
      caseId: 'case-1',
      originOwnerId: OWNER,
    })
    expect(await connections.connectionRegistry(OWNER)).toHaveLength(1)
    expect((await connections.connectionRegistry(OWNER))[0]?.state).toBe('requested')
  })

  it('refuses a validity beyond the 90-day ceiling', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    const tooLong = new Date(Date.now() + 91 * 24 * 60 * 60 * 1000).toISOString()
    await expect(connections.requestConnection(OWNER, REQUESTER, request({ validUntil: tooLong })))
      .rejects.toMatchObject({ code: 'VALIDITY_TOO_LONG' })
  })

  it('refuses a field the projection does not export', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    await expect(connections.requestConnection(OWNER, REQUESTER, request({ fields: ['sku', 'margin'] })))
      .rejects.toMatchObject({ code: 'FIELDS_OUTSIDE_PROJECTION' })
  })

  it('refuses a copy that names more than one element', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource('res-1', '1'))
    await connections.registerCatalogResource(OWNER, resource('res-2', '2'))
    await expect(connections.requestConnection(OWNER, REQUESTER, request({
      form: 'copy',
      resourceIds: ['res-1', 'res-2'],
      resourceVersions: { 'res-1': '1', 'res-2': '2' },
    }))).rejects.toMatchObject({ code: 'INVALID_SCOPE' })
  })

  it('refuses an origin equal to the destination', async () => {
    const connections = await harness()
    await expect(connections.requestConnection(OWNER, REQUESTER, request({ destinationSpaceId: 'sp-origin' })))
      .rejects.toMatchObject({ code: 'INVALID_SCOPE' })
  })

  it('approves only the revision and fingerprint the approver saw', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    const requested = await connections.requestConnection(OWNER, REQUESTER, request())
    await expect(connections.decideConnection(OWNER, OWNER, requested.connectionId, {
      kind: 'approve',
      expectedRevision: 2,
      expectedFingerprint: 'x',
    })).rejects.toMatchObject({ code: 'STALE_VERSION' })
    await expect(connections.decideConnection(OWNER, OWNER, requested.connectionId, {
      kind: 'approve',
      expectedRevision: 1,
      expectedFingerprint: 'x',
    })).rejects.toMatchObject({ code: 'FINGERPRINT_MISMATCH' })

    const accepted = await connections.decideConnection(OWNER, OWNER, requested.connectionId, {
      kind: 'approve',
      expectedRevision: 1,
      expectedFingerprint: connectionFingerprint({
        originSpaceId: requested.originSpaceId,
        destinationSpaceId: requested.destinationSpaceId,
        form: requested.form,
        fields: requested.fields,
        resourceIds: requested.resourceIds,
        resourceVersions: requested.resourceVersions,
        purpose: requested.purpose,
        caseId: requested.caseId,
        validUntil: requested.validUntil,
        singleUse: requested.singleUse,
      }),
    })
    expect(accepted.state).toBe('approved')
    expect(accepted.revision).toBe(2)
    expect(accepted.approval).toMatchObject({ approvedBy: OWNER, version: '1' })
  })

  it('cannot widen the scope when approving with less', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    const requested = await connections.requestConnection(OWNER, REQUESTER, request({ fields: ['sku'] }))
    const fingerprint = connectionFingerprint({
      originSpaceId: requested.originSpaceId,
      destinationSpaceId: requested.destinationSpaceId,
      form: requested.form,
      fields: requested.fields,
      resourceIds: requested.resourceIds,
      resourceVersions: requested.resourceVersions,
      purpose: requested.purpose,
      caseId: requested.caseId,
      validUntil: requested.validUntil,
      singleUse: requested.singleUse,
    })
    await expect(connections.decideConnection(OWNER, OWNER, requested.connectionId, {
      kind: 'approve-reduced',
      expectedRevision: 1,
      expectedFingerprint: fingerprint,
      fields: ['sku', 'description'],
    })).rejects.toMatchObject({ code: 'SCOPE_WIDENED' })
  })

  it('only the origin owner decides', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    const requested = await connections.requestConnection(OWNER, REQUESTER, request())
    await expect(connections.decideConnection(OWNER, OTHER, requested.connectionId, {
      kind: 'approve',
      expectedRevision: 1,
      expectedFingerprint: 'x',
    })).rejects.toMatchObject({ code: 'NOT_ORIGIN_OWNER' })
  })

  it('makes revocation terminal and advances the revision', async () => {
    const connections = await harness()
    const active = await approveRequest(connections)
    const revoked = await connections.revokeConnection(OWNER, OWNER, active.connectionId)
    expect(revoked).toMatchObject({ state: 'revoked', revision: 3, revokedBy: OWNER })
    await expect(connections.decideConnection(OWNER, OWNER, active.connectionId, {
      kind: 'approve',
      expectedRevision: 3,
      expectedFingerprint: 'x',
    })).rejects.toMatchObject({ code: 'REVOKED' })
    expect((await connections.connectionRegistry(OWNER))[0]?.state).toBe('revoked')
  })

  it('shows an old revision as its own state and marks the current one', async () => {
    const connections = await harness()
    const active = await approveRequest(connections)
    const old = await connections.connectionVersion(OWNER, active.connectionId, 1)
    expect(old.entry.state).toBe('requested')
    expect(old.isCurrent).toBe(false)
    expect(old.current.state).toBe('approved')
    const current = await connections.connectionVersion(OWNER, active.connectionId, active.revision)
    expect(current.entry.state).toBe('approved')
    expect(current.isCurrent).toBe(true)
  })

  it('keeps one row and one revision for a duplicate request', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    await connections.requestConnection(OWNER, REQUESTER, request())
    await expect(connections.requestConnection(OWNER, REQUESTER, request()))
      .rejects.toMatchObject({ code: 'ALREADY_EXISTS' })
    const history = await connections.connectionVersion(OWNER, 'cn-1', 1)
    expect(history.entry.revision).toBe(1)
    expect(await connections.connectionRequests(OWNER)).toHaveLength(1)
  })

  it('reports an approved connection past its date as expired', async () => {
    const connections = await harness()
    const past = new Date(Date.now() - 60_000).toISOString()
    const active = await approveRequest(connections, { validUntil: past })
    expect(active.state).toBe('approved')
    expect((await connections.connectionRegistry(OWNER))[0]?.state).toBe('expired')
  })

  it('refuses a rejection without the fingerprint the approver saw', async () => {
    const connections = await harness()
    await connections.registerCatalogResource(OWNER, resource())
    const requested = await connections.requestConnection(OWNER, REQUESTER, request())
    await expect(connections.decideConnection(OWNER, OWNER, requested.connectionId, {
      kind: 'reject',
      expectedRevision: 1,
      expectedFingerprint: 'not-the-scope',
      reason: 'no aplica',
    })).rejects.toBeInstanceOf(ConnectionFlowError)
  })
})
