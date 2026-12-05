/**
 * W6.1–W6.3: delivery, reference, and copy. Every operation revalidates the
 * connection and the exact resource version, writes its trace before values
 * leave, and keeps provenance without copying the content into the audit.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomConnections from '../src/index.ts'
import { connectionFingerprint, type ConnectionRequestInput } from '../src/flow.ts'
import type { CatalogRequester } from '../src/catalog.ts'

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
function resource(version = '1', fields: readonly string[] = ['sku', 'description']) {
  return {
    id: 'res-1',
    version,
    provenance: 'erp',
    companyId: 'marluvas',
    spaceId: 'sp-origin',
    audiences: ['owner'],
    dataClass: 'N2' as const,
    reviewed: true,
    exportableFields: [...fields],
    descriptor: { alias: 'Ficha técnica', purpose: 'Elegir el repuesto', audiences: ['owner'] },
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
    fields: ['sku', 'description'],
    resourceIds: ['res-1'],
    resourceVersions: { 'res-1': '1' },
    purpose: 'Elegir el repuesto correcto',
    caseId: 'case-1',
    validUntil: null,
    singleUse: false,
    ...overrides,
  }
}

/** Register the resource, store the request, and approve the exact scope. */
async function approved(
  connections: Awaited<ReturnType<typeof harness>>,
  overrides: Partial<ConnectionRequestInput> = {},
) {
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
    expectedRevision: 1,
    expectedFingerprint: fingerprint,
  })
}

/** One delivery request. */
function delivery(overrides: Partial<{ traceId: string; caseId: string; fields: string[]; resourceVersion: string }> = {}) {
  return {
    traceId: 'trace-1',
    caseId: 'case-1',
    resourceId: 'res-1',
    resourceVersion: '1',
    fields: ['sku', 'description'],
    ...overrides,
  }
}

describe('W6.1–W6.2 delivery and provenance', () => {
  it('delivers only the approved fields with their provenance', async () => {
    const connections = await harness()
    await approved(connections)
    await connections.registerResourceValues(OWNER, {
      resourceId: 'res-1',
      version: '1',
      values: { sku: 'SKU-1', description: 'Rodamiento', margin: '40' },
    })
    const result = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery())
    expect(result.decision).toMatchObject({ allowed: true, reason: 'ALLOWED' })
    expect(result.values).toEqual({ sku: 'SKU-1', description: 'Rodamiento' })
    expect(result.missing).toEqual([])
    const provenance = await connections.provenanceForCase(OWNER, 'case-1')
    expect(provenance).toHaveLength(1)
    expect(provenance[0]).toMatchObject({
      receiptId: 'trace-1',
      connectionId: 'cn-1',
      revision: 2,
      resourceId: 'res-1',
      resourceVersion: '1',
      fields: ['sku', 'description'],
      state: 'active',
    })
    expect(JSON.stringify(provenance)).not.toContain('Rodamiento')
  })

  it('refuses a field outside the approved set', async () => {
    const connections = await harness()
    await approved(connections, { fields: ['sku'] })
    const result = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ fields: ['sku', 'description'] }))
    expect(result.decision).toMatchObject({ allowed: false, reason: 'FIELD_NOT_APPROVED' })
    expect(result.values).toEqual({})
  })

  it('reports an unregistered field as missing instead of inventing it', async () => {
    const connections = await harness()
    await approved(connections)
    await connections.registerResourceValues(OWNER, { resourceId: 'res-1', version: '1', values: { sku: 'SKU-1' } })
    const result = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery())
    expect(result.values).toEqual({ sku: 'SKU-1' })
    expect(result.missing).toEqual(['description'])
  })

  it('refuses a resource version that changed after approval', async () => {
    const connections = await harness()
    await approved(connections)
    await connections.registerCatalogResource(OWNER, resource('2'))
    const result = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery())
    expect(result.decision).toMatchObject({ allowed: false, reason: 'STALE_RESOURCE_VERSION' })
  })

  it('refuses a delivery after revocation and marks the receipt', async () => {
    const connections = await harness()
    await approved(connections)
    await connections.registerResourceValues(OWNER, { resourceId: 'res-1', version: '1', values: { sku: 'SKU-1' } })
    await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery())
    await connections.revokeConnection(OWNER, OWNER, 'cn-1')
    const after = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'trace-2' }))
    expect(after.decision).toMatchObject({ allowed: false, reason: 'REVOKED' })
    const provenance = await connections.provenanceForCase(OWNER, 'case-1')
    expect(provenance[0]?.state).toBe('revoked')
  })

  it('serializes revocation against delivery', async () => {
    const connections = await harness()
    await approved(connections)
    await connections.registerResourceValues(OWNER, { resourceId: 'res-1', version: '1', values: { sku: 'SKU-1' } })
    const [delivered, revoked] = await Promise.all([
      connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'trace-race' })),
      connections.revokeConnection(OWNER, OWNER, 'cn-1'),
    ])
    expect(revoked.state).toBe('revoked')
    if (delivered.decision.allowed) {
      // The delivery won the slot; the revocation still stands afterwards.
      expect((await connections.connectionRegistry(OWNER))[0]?.state).toBe('revoked')
    } else {
      expect(delivered.decision.reason).toBe('REVOKED')
    }
  })

  it('keeps one trace for a repeated trace id', async () => {
    const connections = await harness()
    await approved(connections)
    await connections.registerResourceValues(OWNER, { resourceId: 'res-1', version: '1', values: { sku: 'SKU-1' } })
    const first = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery())
    const second = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery())
    expect(second.decision).toEqual(first.decision)
    await expect(connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ fields: ['sku'] })))
      .resolves.toMatchObject({ decision: { allowed: false, reason: 'TRACE_CONFLICT' } })
  })

  it('consumes a single-use connection exactly once', async () => {
    const connections = await harness()
    await approved(connections, { singleUse: true })
    await connections.registerResourceValues(OWNER, { resourceId: 'res-1', version: '1', values: { sku: 'SKU-1', description: 'Uno' } })
    const first = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'one' }))
    expect(first.decision.allowed).toBe(true)
    const second = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'two' }))
    expect(second.decision).toMatchObject({ allowed: false, reason: 'SINGLE_USE_CONSUMED' })
  })

  it('refuses a delivery outside the case', async () => {
    const connections = await harness()
    await approved(connections)
    const result = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ caseId: 'case-2' }))
    expect(result.decision).toMatchObject({ allowed: false, reason: 'CASE_MISMATCH' })
  })
})

describe('W6.3 reference and copy', () => {
  it('revalidates a reference on every read and refuses a new resource version', async () => {
    const connections = await harness()
    await approved(connections, { form: 'reference' })
    await connections.registerResourceValues(OWNER, { resourceId: 'res-1', version: '1', values: { sku: 'SKU-1', description: 'Uno' } })
    const first = await connections.readReference(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'ref-1' }))
    expect(first.decision.allowed).toBe(true)
    expect(first.values).toEqual({ sku: 'SKU-1', description: 'Uno' })
    await connections.registerCatalogResource(OWNER, resource('2'))
    const stale = await connections.readReference(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'ref-2', resourceVersion: '2' }))
    expect(stale.decision).toMatchObject({ allowed: false, reason: 'STALE_RESOURCE_VERSION' })
  })

  it('refuses a reference after revocation', async () => {
    const connections = await harness()
    await approved(connections, { form: 'reference' })
    await connections.revokeConnection(OWNER, OWNER, 'cn-1')
    const result = await connections.readReference(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'ref-3' }))
    expect(result.decision).toMatchObject({ allowed: false, reason: 'REVOKED' })
  })

  it('materializes an exact copy with its bytes and digest', async () => {
    const connections = await harness()
    await approved(connections, { form: 'copy' })
    const content = 'ficha técnica\nversión 1'
    const result = await connections.copyConnection(OWNER, REQUESTER, 'cn-1', {
      ...delivery({ traceId: 'copy-1' }),
      copyId: 'copy-1',
      content,
    })
    expect(result.decision.allowed).toBe(true)
    expect(result.copy).toMatchObject({
      resourceVersion: '1',
      bytes: Buffer.byteLength(content, 'utf8'),
    })
    const read = await connections.readCopy(OWNER, 'copy-1')
    expect(read?.content).toBe(content)
    expect(read?.sha256).toBe(result.copy?.sha256)
    expect(read?.bytes).toBe(result.copy?.bytes)
  })

  it('refuses a copy on an extract connection', async () => {
    const connections = await harness()
    await approved(connections, { form: 'extract' })
    const result = await connections.copyConnection(OWNER, REQUESTER, 'cn-1', {
      ...delivery({ traceId: 'copy-2' }),
      copyId: 'copy-2',
      content: 'x',
    })
    expect(result.decision).toMatchObject({ allowed: false, reason: 'FORM_MISMATCH' })
  })

  it('refuses an extract delivery on a copy connection', async () => {
    const connections = await harness()
    await approved(connections, { form: 'copy' })
    const result = await connections.deliverConnection(OWNER, REQUESTER, 'cn-1', delivery({ traceId: 'extract-1' }))
    expect(result.decision).toMatchObject({ allowed: false, reason: 'FORM_MISMATCH' })
  })

  it('marks a copy unreadable after revocation', async () => {
    const connections = await harness()
    await approved(connections, { form: 'copy' })
    await connections.copyConnection(OWNER, REQUESTER, 'cn-1', {
      ...delivery({ traceId: 'copy-3' }),
      copyId: 'copy-3',
      content: 'x',
    })
    await connections.revokeConnection(OWNER, OWNER, 'cn-1')
    expect(await connections.readCopy(OWNER, 'copy-3')).toBeNull()
  })
})
