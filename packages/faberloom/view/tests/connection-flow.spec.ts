/**
 * W6.1–W6.2 remote surface: the server fixes the owner, the requester, the
 * connection id, and the approver. The client supplies only the scope and the
 * exact revision/fingerprint it saw, never its own identity or authority.
 */
import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { FaberLoomViewService } from '../src/index.ts'
import type { FaberLoomSpaceConnectionRequest } from '../src/types.ts'

const OWNER = 'owner@muitowork.com'

/** One stored connection row the remote returns. */
function connectionRow(overrides: Record<string, unknown> = {}) {
  return {
    ownerId: OWNER,
    connectionId: 'cn-1',
    originSpaceId: 'sp-origin',
    destinationSpaceId: 'sp-destination',
    form: 'extract',
    fields: ['sku'],
    resourceIds: ['res-1'],
    resourceVersions: { 'res-1': '1' },
    purpose: 'Elegir el repuesto',
    caseId: 'case-1',
    validUntil: null,
    approval: null,
    state: 'requested',
    revision: 1,
    lastEventId: 'request:cn-1:1',
    revokedAt: null,
    revokedBy: null,
    singleUse: false,
    requesterId: OWNER,
    originOwnerId: OWNER,
    rejectedReason: null,
    updatedAt: '2026-12-05T10:00:00.000Z',
    ...overrides,
  }
}

/** One inheritance row the spaces remote returns. */
function inheritanceRow() {
  return {
    ownerId: OWNER,
    id: 'inh-1',
    ancestorSpaceId: 'sp-parent',
    descendantSpaceId: 'sp-child',
    kinds: ['context', 'memory'],
    fields: [],
    purpose: 'Heredar contexto',
    caseId: null,
    validUntil: null,
    state: 'requested',
    revision: 1,
    approval: null,
    requestedBy: OWNER,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    revokedAt: null,
    revokedBy: null,
  }
}

/** Mount the view service over the two services these remotes read. */
function harness(connections: Record<string, unknown>, spaces: Record<string, unknown>) {
  const resolved = { faberloomConnections: connections, faberloomSpaces: spaces }
  const ctx = {
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn() },
    get: (name: string) => (resolved as Record<string, unknown>)[name],
    ...resolved,
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false, companyId: 'marluvas' })
}

const REQUEST: FaberLoomSpaceConnectionRequest = {
  originSpaceId: 'sp-origin',
  destinationSpaceId: 'sp-destination',
  form: 'extract',
  fields: ['sku'],
  resourceIds: ['res-1'],
  resourceVersions: { 'res-1': '1' },
  purpose: 'Elegir el repuesto',
  caseId: 'case-1',
  validUntil: null,
  singleUse: false,
}

describe('W6.1 connection remote surface', () => {
  it('mints the connection id and fixes owner and requester', async () => {
    const connections = { requestConnection: vi.fn(async () => connectionRow()) }
    const view = harness(connections, {})
    await view.requestSpaceConnection(REQUEST)
    expect(connections.requestConnection).toHaveBeenCalledWith(
      OWNER,
      expect.objectContaining({ ownerId: OWNER, actorId: OWNER }),
      expect.objectContaining({
        connectionId: expect.any(String),
        requesterId: OWNER,
        originSpaceId: 'sp-origin',
        destinationSpaceId: 'sp-destination',
        form: 'extract',
        fields: ['sku'],
        resourceIds: ['res-1'],
        resourceVersions: { 'res-1': '1' },
        caseId: 'case-1',
      }),
    )
  })

  it('sends the exact revision and fingerprint the approver saw', async () => {
    const connections = { decideConnection: vi.fn(async () => connectionRow({ state: 'approved', revision: 2 })) }
    const view = harness(connections, {})
    await view.decideSpaceConnection('cn-1', {
      kind: 'approve-reduced',
      expectedRevision: 1,
      expectedFingerprint: 'abc',
      fields: ['sku'],
      validUntil: null,
    })
    expect(connections.decideConnection).toHaveBeenCalledWith(OWNER, OWNER, 'cn-1', {
      kind: 'approve-reduced',
      expectedRevision: 1,
      expectedFingerprint: 'abc',
      fields: ['sku'],
      validUntil: null,
    })
  })

  it('reads an old revision with the current row for the link', async () => {
    const old = connectionRow()
    const current = connectionRow({ state: 'approved', revision: 2 })
    const connections = {
      connectionVersion: vi.fn(async () => ({ entry: old, current, isCurrent: false })),
    }
    const view = harness(connections, {})
    await expect(view.connectionVersion('cn-1', 1)).resolves.toMatchObject({
      entry: { state: 'requested', revision: 1 },
      current: { state: 'approved', revision: 2 },
      isCurrent: false,
    })
  })

  it('reads provenance for one case without content', async () => {
    const connections = {
      provenanceForCase: vi.fn(async () => [{
        ownerId: OWNER,
        receiptId: 'trace-1',
        caseId: 'case-1',
        connectionId: 'cn-1',
        revision: 2,
        originSpaceId: 'sp-origin',
        destinationSpaceId: 'sp-destination',
        resourceId: 'res-1',
        resourceVersion: '1',
        fields: ['sku'],
        state: 'active',
        createdAt: '2026-12-05T10:00:00.000Z',
      }]),
    }
    const view = harness(connections, {})
    const rows = await view.connectionProvenance('case-1')
    expect(rows[0]).toMatchObject({ receiptId: 'trace-1', connectionId: 'cn-1', resourceVersion: '1' })
    expect(JSON.stringify(rows)).not.toContain('SKU-1')
  })

  it('computes the inheritance fingerprint from the stored row and refuses an unknown one', async () => {
    const spaces = { inheritances: vi.fn(async () => [inheritanceRow()]) }
    const view = harness({}, spaces)
    const result = await view.spaceInheritanceFingerprint('inh-1')
    expect(result.entry.id).toBe('inh-1')
    expect(result.fingerprint).toMatch(/^[0-9a-f]{64}$/)
    await expect(view.spaceInheritanceFingerprint('missing')).rejects.toThrow('not found')
  })
})
