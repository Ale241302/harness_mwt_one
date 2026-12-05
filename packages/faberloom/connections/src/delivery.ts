/**
 * Delivery, reference, copy, and provenance of one cross-Space connection
 * (W6.1–W6.3). Every operation re-checks the connection, the resource, and the
 * approved projection at the instant it runs; a trace is reserved before values
 * leave, and the content itself never enters the trace or the audit record.
 * @module @deepseek-ai/dsh-faberloom-connections/src/delivery
 */

import { createHash } from 'node:crypto'
import { projectableFields, type CatalogRequester, type CatalogResource } from './catalog.ts'
import { connectionStateAt } from './flow.ts'
import type { ConnectionForm, ConnectionRegistryEntry } from './registry.ts'

/** Why one delivery, reference read, or copy was refused. */
export type DeliveryReason =
  | 'ALLOWED'
  | 'NOT_APPROVED'
  | 'REJECTED'
  | 'REVOKED'
  | 'EXPIRED'
  | 'CASE_MISMATCH'
  | 'FORM_MISMATCH'
  | 'RESOURCE_NOT_IN_SCOPE'
  | 'STALE_RESOURCE_VERSION'
  | 'FIELD_NOT_APPROVED'
  | 'SINGLE_USE_CONSUMED'
  | 'TRACE_CONFLICT'
  | 'COPY_NOT_APPROVED'

/** One request to deliver approved fields to the destination. */
export interface DeliveryRequest {
  /** Idempotency key that appears at both ends. */
  readonly traceId: string
  /** Case the delivery serves. */
  readonly caseId: string
  /** Resource being delivered. */
  readonly resourceId: string
  /** Exact resource version the caller read. */
  readonly resourceVersion: string
  /** Fields the caller asks for. */
  readonly fields: readonly string[]
}

/** One reserved trace. It carries no field values. */
export interface DeliveryTrace {
  /** Idempotency key. */
  readonly traceId: string
  /** Decision the trace recorded. */
  readonly reason: DeliveryReason
  /** Whether the delivery was authorized. */
  readonly allowed: boolean
  /** Fields authorized. */
  readonly fields: readonly string[]
  /** Resource delivered. */
  readonly resourceId: string
  /** Resource version delivered. */
  readonly resourceVersion: string
  /** Case served. */
  readonly caseId: string
  /** Connection revision at delivery. */
  readonly revision: number
  /** Delivery instant, ISO-8601. */
  readonly at: string
}

/** The provenance one destination line keeps after receiving data. */
export interface ProvenanceRecord {
  /** Owning identity. */
  readonly ownerId: string
  /** Stable receipt id, equal to the delivery trace id. */
  readonly receiptId: string
  /** Case the received data belongs to. */
  readonly caseId: string
  /** Connection that authorized it. */
  readonly connectionId: string
  /** Connection revision that authorized it. */
  readonly revision: number
  /** Origin Space. */
  readonly originSpaceId: string
  /** Destination Space. */
  readonly destinationSpaceId: string
  /** Resource received. */
  readonly resourceId: string
  /** Resource version received. */
  readonly resourceVersion: string
  /** Fields received. */
  readonly fields: readonly string[]
  /** `active` while the connection stands, `revoked` after revocation. */
  readonly state: 'active' | 'revoked'
  /** Delivery instant, ISO-8601. */
  readonly createdAt: string
}

/** One materialized copy of one resource version. */
export interface CopyRecord {
  /** Owning identity. */
  readonly ownerId: string
  /** Stable copy id. */
  readonly copyId: string
  /** Connection that authorized it. */
  readonly connectionId: string
  /** Connection revision that authorized it. */
  readonly revision: number
  /** Case the copy serves. */
  readonly caseId: string
  /** Origin Space. */
  readonly originSpaceId: string
  /** Destination Space. */
  readonly destinationSpaceId: string
  /** Resource copied. */
  readonly resourceId: string
  /** Exact resource version copied. */
  readonly resourceVersion: string
  /** Content digest, hex. */
  readonly sha256: string
  /** Exact byte length of the content. */
  readonly bytes: number
  /** `active` while readable, `revoked` after revocation. */
  readonly state: 'active' | 'revoked'
  /** Materialization instant, ISO-8601. */
  readonly createdAt: string
  /** Content as UTF-8 text, kept only in the copy row. */
  readonly content: string
}

/** The refusal or approval one delivery produced. */
export interface DeliveryDecision {
  /** Whether the caller may receive the values. */
  readonly allowed: boolean
  /** Stable reason. */
  readonly reason: DeliveryReason
  /** Fields authorized; empty on refusal. */
  readonly fields: readonly string[]
}

/** Whether a stored trace is the same request. */
function sameTrace(trace: DeliveryTrace, request: DeliveryRequest): boolean {
  return trace.resourceId === request.resourceId
    && trace.resourceVersion === request.resourceVersion
    && trace.caseId === request.caseId
    && trace.fields.length === request.fields.length
    && trace.fields.every(field => request.fields.includes(field))
}

/**
 * Decide one delivery. The order matters: existence and state first, then the
 * case and form, then the resource version, then the fields. A denied delivery
 * still reserves a trace so the origin can audit the attempt.
 * @param entry - the stored connection.
 * @param resource - the catalog resource, or null when it is gone.
 * @param request - the delivery requested.
 * @param requester - the actor fixed by the server.
 * @param now - the delivery instant, ISO-8601.
 * @param prior - a stored trace with the same id, when one exists.
 * @param form - the form this operation requires.
 * @returns the decision.
 */
export function decideDelivery(
  entry: ConnectionRegistryEntry,
  resource: CatalogResource | null,
  request: DeliveryRequest,
  requester: CatalogRequester,
  now: string,
  prior: DeliveryTrace | null,
  form: ConnectionForm,
): DeliveryDecision {
  // The live state wins over any stored trace: a replay after revocation,
  // expiry, or rejection must not revive the delivery.
  const state = connectionStateAt(entry, now)
  if (state === 'revoked') return { allowed: false, reason: 'REVOKED', fields: [] }
  if (state === 'rejected') return { allowed: false, reason: 'REJECTED', fields: [] }
  if (state === 'expired') return { allowed: false, reason: 'EXPIRED', fields: [] }
  if (state !== 'approved') return { allowed: false, reason: 'NOT_APPROVED', fields: [] }
  if (entry.form !== form) return { allowed: false, reason: 'FORM_MISMATCH', fields: [] }
  if (prior !== null) {
    if (!sameTrace(prior, request)) return { allowed: false, reason: 'TRACE_CONFLICT', fields: [] }
    return { allowed: prior.allowed, reason: prior.reason, fields: prior.fields }
  }
  if (entry.caseId !== request.caseId.trim()) return { allowed: false, reason: 'CASE_MISMATCH', fields: [] }
  if (resource === null) return { allowed: false, reason: 'RESOURCE_NOT_IN_SCOPE', fields: [] }
  // An empty selector is not a wildcard: a legacy row without a frozen resource
  // and version cannot deliver anything.
  if (!entry.resourceIds.includes(request.resourceId)) {
    return { allowed: false, reason: 'RESOURCE_NOT_IN_SCOPE', fields: [] }
  }
  if (resource.spaceId !== entry.originSpaceId) return { allowed: false, reason: 'RESOURCE_NOT_IN_SCOPE', fields: [] }
  const approvedVersion = entry.resourceVersions[request.resourceId]
  if (approvedVersion === undefined || approvedVersion !== request.resourceVersion || resource.version !== request.resourceVersion) {
    return { allowed: false, reason: 'STALE_RESOURCE_VERSION', fields: [] }
  }
  const projectable = new Set(projectableFields(resource, requester))
  const approved = new Set(entry.fields)
  const fields = request.fields.map(field => field.trim()).filter(field => field.length > 0)
  if (fields.length === 0 || fields.some(field => !approved.has(field) || !projectable.has(field))) {
    return { allowed: false, reason: 'FIELD_NOT_APPROVED', fields: [] }
  }
  return { allowed: true, reason: 'ALLOWED', fields }
}

/**
 * Whether a single-use connection already spent its one delivery.
 * @param prior - successful traces for the same connection, excluding this id.
 * @returns whether a new delivery must be refused.
 */
export function singleUseConsumed(prior: readonly DeliveryTrace[]): boolean {
  return prior.some(trace => trace.allowed)
}

/** The bytes and digest of one copied content. */
export interface CopyDigest {
  /** Byte length, measured on the encoded content. */
  readonly bytes: number
  /** SHA-256 hex digest. */
  readonly sha256: string
}

/**
 * Measure one copy's exact bytes and digest. The caller stores both, so a later
 * read returns the same values without recomputing over a changed body.
 * @param content - the content to measure, UTF-8.
 * @returns the byte length and digest.
 */
export function copyDigest(content: string): CopyDigest {
  return {
    bytes: Buffer.byteLength(content, 'utf8'),
    sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
  }
}

/**
 * Decide whether one copy may be materialized. A copy needs its own approval:
 * the connection form, the exact resource version, and the approved element.
 * @param entry - the stored connection.
 * @param resource - the catalog resource, or null.
 * @param request - the delivery request.
 * @param requester - the actor fixed by the server.
 * @param now - the instant.
 * @param prior - a stored trace with the same id, when one exists.
 * @returns the decision; a copy never reuses an extract or reference approval.
 */
export function decideCopy(
  entry: ConnectionRegistryEntry,
  resource: CatalogResource | null,
  request: DeliveryRequest,
  requester: CatalogRequester,
  now: string,
  prior: DeliveryTrace | null,
): DeliveryDecision {
  const decision = decideDelivery(entry, resource, request, requester, now, prior, 'copy')
  if (!decision.allowed) return decision
  if (entry.fields.length === 0) return { allowed: false, reason: 'COPY_NOT_APPROVED', fields: [] }
  return decision
}
