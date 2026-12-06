/**
 * The request, approval, rejection, and revocation flow of one cross-Space
 * connection (W6.1). The functions are pure: the service decides under one
 * per-connection write chain, and every state transition states the exact
 * revision it observed. A request freezes its scope with a fingerprint, so an
 * approval can only accept the version the approver saw; a revocation is
 * terminal and always advances the revision.
 * @module @deepseek-ai/dsh-faberloom-connections/src/flow
 */

import { createHash } from 'node:crypto'
import type {
  ConnectionForm,
  ConnectionRegistryEntry,
  ConnectionRegistryInput,
} from './registry.ts'

/** Hard ceiling for one connection's validity, in days. */
export const MAX_CONNECTION_VALIDITY_DAYS = 90

/** Why a connection transition was refused. */
export type ConnectionFlowReason =
  | 'INVALID_SCOPE'
  | 'VALIDITY_TOO_LONG'
  | 'FIELDS_OUTSIDE_PROJECTION'
  | 'NOT_REQUESTED'
  | 'STALE_VERSION'
  | 'FINGERPRINT_MISMATCH'
  | 'SCOPE_WIDENED'
  | 'NOT_ORIGIN_OWNER'
  | 'ALREADY_EXISTS'
  | 'REVOKED'
  | 'ALREADY_DECIDED'

/** A refused connection transition with a stable reason. */
export class ConnectionFlowError extends Error {
  /**
   * @param code - stable reason a surface maps to copy.
   * @param detail - human-readable context, never secret content.
   */
  constructor(readonly code: ConnectionFlowReason, detail: string) {
    super(`faberloom: ${code}: ${detail}`)
    this.name = 'ConnectionFlowError'
  }
}

/** The exact scope one request asks the origin to approve. */
export interface ConnectionScope {
  /** Origin Space. */
  readonly originSpaceId: string
  /** Destination Space. */
  readonly destinationSpaceId: string
  /** Form the connection takes. */
  readonly form: ConnectionForm
  /** Fields the destination asks to receive. */
  readonly fields: readonly string[]
  /** Resources the connection names. */
  readonly resourceIds: readonly string[]
  /** Versions of those resources at request time. */
  readonly resourceVersions: Readonly<Record<string, string>>
  /** Purpose and case the connection is bound to. */
  readonly purpose: string
  /** Case the connection is bound to. */
  readonly caseId: string
  /** Hard expiry, or null while the case closes first. */
  readonly validUntil: string | null
  /** Whether the connection may be delivered once. */
  readonly singleUse: boolean
}

/** Input to open one request. */
export interface ConnectionRequestInput extends ConnectionScope {
  /** Stable connection id chosen by the caller. */
  readonly connectionId: string
  /** Identity that asked; fixed by the server. */
  readonly requesterId: string
}

/** Which decision the approver makes. */
export type ConnectionDecisionKind = 'approve' | 'approve-reduced' | 'reject'

/** Input to decide one request. */
export interface ConnectionDecisionInput {
  /** Decision. */
  readonly kind: ConnectionDecisionKind
  /** Revision the approver saw. */
  readonly expectedRevision: number
  /** Fingerprint the approver saw. */
  readonly expectedFingerprint: string
  /** Reduced field set, only for `approve-reduced`. */
  readonly fields?: readonly string[]
  /** Hard expiry the approver accepts, or null. */
  readonly validUntil?: string | null
  /** Reason the approver rejected, when applicable. */
  readonly reason?: string | null
}

/** Sorted, de-duplicated field names, so the fingerprint does not depend on order. */
export function normalizeFields(fields: readonly string[]): readonly string[] {
  return [...new Set(fields.map(field => field.trim()).filter(field => field.length > 0))].sort()
}

/**
 * The fingerprint of one exact scope. A change to any approved member produces a
 * different fingerprint, so a stale approval cannot describe a newer request.
 * @param scope - the scope to fingerprint.
 * @returns the SHA-256 hex digest.
 */
export function connectionFingerprint(scope: ConnectionScope): string {
  const canonical = {
    originSpaceId: scope.originSpaceId,
    destinationSpaceId: scope.destinationSpaceId,
    form: scope.form,
    fields: normalizeFields(scope.fields),
    resourceIds: [...new Set(scope.resourceIds)].sort(),
    resourceVersions: Object.fromEntries(Object.entries(scope.resourceVersions).sort(([left], [right]) => left.localeCompare(right))),
    purpose: scope.purpose.trim(),
    caseId: scope.caseId.trim(),
    validUntil: scope.validUntil,
    singleUse: scope.singleUse,
  }
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}

/**
 * Check that a request names a different origin and destination, a purpose and
 * a case, at least one field and resource, and a hard expiry no later than the
 * 90-day ceiling.
 * @param input - the request to check.
 * @param now - the requesting instant, ISO-8601.
 * @returns the normalized scope.
 * @throws {ConnectionFlowError} when the scope is invalid.
 */
export function validateRequestScope(input: ConnectionRequestInput, now: string): ConnectionScope {
  const origin = input.originSpaceId.trim()
  const destination = input.destinationSpaceId.trim()
  if (origin.length === 0 || destination.length === 0) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'origin and destination are required')
  }
  if (origin === destination) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'origin and destination must differ')
  }
  if (input.purpose.trim().length === 0) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'purpose is required')
  }
  if (input.caseId.trim().length === 0) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'case is required')
  }
  const fields = normalizeFields(input.fields)
  if (fields.length === 0) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'at least one field is required')
  }
  const resourceIds = [...new Set(input.resourceIds.map(id => id.trim()).filter(id => id.length > 0))].sort()
  if (resourceIds.length === 0) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'at least one resource is required')
  }
  // A copy is approved per element: one resource and one version.
  if (input.form === 'copy' && resourceIds.length !== 1) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'a copy names exactly one element')
  }
  if (resourceIds.some(id => input.resourceVersions[id] === undefined)) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'every resource needs the version the request saw')
  }
  if (input.validUntil !== null && !Number.isFinite(Date.parse(input.validUntil))) {
    throw new ConnectionFlowError('INVALID_SCOPE', 'validUntil must be an ISO instant')
  }
  const ceiling = Date.parse(now) + MAX_CONNECTION_VALIDITY_DAYS * 24 * 60 * 60 * 1000
  if (input.validUntil !== null && Date.parse(input.validUntil) > ceiling) {
    throw new ConnectionFlowError('VALIDITY_TOO_LONG', `a connection cannot outlive ${String(MAX_CONNECTION_VALIDITY_DAYS)} days`)
  }
  // No hard date means the 90-day ceiling, never an indefinite connection. A
  // case close can end it earlier once the board hook is wired.
  const validUntil = input.validUntil ?? new Date(ceiling).toISOString()
  return {
    originSpaceId: origin,
    destinationSpaceId: destination,
    form: input.form,
    fields,
    resourceIds,
    resourceVersions: { ...input.resourceVersions },
    purpose: input.purpose.trim(),
    caseId: input.caseId.trim(),
    validUntil,
    singleUse: input.singleUse,
  }
}

/**
 * Refuse fields the catalog projection does not allow. The request may name the
 * intersection of every named resource's projection; it never widens it.
 * @param scope - the requested scope.
 * @param projectable - per-resource fields the origin may export.
 * @throws {ConnectionFlowError} when a field is outside every projection.
 */
export function validateProjection(
  scope: ConnectionScope,
  projectable: Readonly<Record<string, readonly string[]>>,
): void {
  for (const field of scope.fields) {
    const covered = scope.resourceIds.some(id => (projectable[id] ?? []).includes(field))
    if (!covered) {
      throw new ConnectionFlowError('FIELDS_OUTSIDE_PROJECTION', `field ${field} is not in the approved projection`)
    }
  }
}

/** The registry fact that opens one request. */
export interface ConnectionRequestFact {
  /** The registry input to apply. */
  readonly input: ConnectionRegistryInput
  /** Fingerprint of the frozen scope. */
  readonly fingerprint: string
}

/**
 * Build the first registry fact for one request.
 * @param ownerId - the owning identity.
 * @param input - the validated request.
 * @param now - the requesting instant, ISO-8601.
 * @returns the fact to write.
 */
export function connectionRequestFact(input: ConnectionRequestInput, now: string): ConnectionRequestFact {
  const scope = validateRequestScope(input, now)
  return {
    fingerprint: connectionFingerprint(scope),
    input: {
      eventId: `request:${input.connectionId}:1`,
      connectionId: input.connectionId,
      originSpaceId: scope.originSpaceId,
      destinationSpaceId: scope.destinationSpaceId,
      form: scope.form,
      fields: scope.fields,
      resourceIds: scope.resourceIds,
      resourceVersions: scope.resourceVersions,
      purpose: scope.purpose,
      caseId: scope.caseId,
      validUntil: scope.validUntil,
      state: 'requested',
      revision: 1,
      singleUse: scope.singleUse,
      requesterId: input.requesterId,
    },
  }
}

/**
 * Decide one request against the exact revision and fingerprint the approver
 * saw. A stale revision, a different fingerprint, or a field outside the
 * request is refused before anything is written.
 * @param current - the stored request.
 * @param decision - the approver's decision.
 * @param approverId - the identity that approved or rejected.
 * @param now - the decision instant, ISO-8601.
 * @returns the registry fact that advances the connection.
 * @throws {ConnectionFlowError} when the decision cannot be applied.
 */
export function connectionDecisionFact(
  current: ConnectionRegistryEntry,
  decision: ConnectionDecisionInput,
  approverId: string,
  now: string,
): ConnectionRegistryInput {
  if (current.state === 'revoked') throw new ConnectionFlowError('REVOKED', 'a revoked connection is terminal')
  if (current.state !== 'requested') throw new ConnectionFlowError('NOT_REQUESTED', `state is ${current.state}`)
  if (current.revision !== decision.expectedRevision) {
    throw new ConnectionFlowError('STALE_VERSION', `current revision is ${String(current.revision)}`)
  }
  const fingerprint = fingerprintOf(current)
  if (fingerprint !== decision.expectedFingerprint) {
    throw new ConnectionFlowError('FINGERPRINT_MISMATCH', 'the approved scope is not the stored scope')
  }
  const base = {
    eventId: `decide:${current.connectionId}:${String(current.revision + 1)}`,
    connectionId: current.connectionId,
    originSpaceId: current.originSpaceId,
    destinationSpaceId: current.destinationSpaceId,
    form: current.form,
    resourceIds: current.resourceIds,
    resourceVersions: current.resourceVersions,
    purpose: current.purpose,
    caseId: current.caseId,
    revision: current.revision + 1,
    singleUse: current.singleUse,
    requesterId: current.requesterId,
    originOwnerId: current.originOwnerId,
  } as const
  if (decision.kind === 'reject') {
    return {
      ...base,
      fields: current.fields,
      validUntil: current.validUntil,
      approval: null,
      state: 'rejected',
      rejectedReason: decision.reason ?? null,
    }
  }
  const fields = normalizeFields(decision.fields ?? current.fields)
  if (fields.some(field => !current.fields.includes(field))) {
    throw new ConnectionFlowError('SCOPE_WIDENED', 'approval cannot add a field the request did not name')
  }
  // The approver accepts the validity the request froze. It can never extend
  // it or remove a date the approver saw.
  if (decision.validUntil !== undefined && decision.validUntil !== current.validUntil) {
    throw new ConnectionFlowError('SCOPE_WIDENED', 'approval cannot change the validity the request froze')
  }
  const validUntil = current.validUntil
  return {
    ...base,
    fields,
    validUntil,
    approval: {
      approvedBy: approverId,
      approvedAt: now,
      version: String(current.revision),
      fingerprint,
    },
    state: 'approved',
    rejectedReason: null,
  }
}

/**
 * The registry fact that revokes one connection. Revocation advances the
 * revision and is the only fact accepted after a revocation.
 * @param current - the stored connection.
 * @param revokedBy - the identity that revoked.
 * @param now - the revocation instant, ISO-8601.
 * @returns the registry fact.
 * @throws {ConnectionFlowError} when the connection is already revoked.
 */
export function connectionRevocationFact(
  current: ConnectionRegistryEntry,
  revokedBy: string,
  now: string,
): ConnectionRegistryInput {
  if (current.state === 'revoked') throw new ConnectionFlowError('ALREADY_DECIDED', 'already revoked')
  return {
    eventId: `revoke:${current.connectionId}:${String(current.revision + 1)}`,
    connectionId: current.connectionId,
    originSpaceId: current.originSpaceId,
    destinationSpaceId: current.destinationSpaceId,
    form: current.form,
    fields: current.fields,
    resourceIds: current.resourceIds,
    resourceVersions: current.resourceVersions,
    purpose: current.purpose,
    caseId: current.caseId,
    validUntil: current.validUntil,
    approval: current.approval,
    state: 'revoked',
    revision: current.revision + 1,
    revokedAt: now,
    revokedBy,
    singleUse: current.singleUse,
    requesterId: current.requesterId,
    originOwnerId: current.originOwnerId,
  }
}

/**
 * Recompute the fingerprint of a stored entry. The entry stores the exact
 * members the request froze, so the same canonical form reproduces it.
 * @param entry - the stored connection.
 * @returns the fingerprint.
 */
export function fingerprintOf(entry: ConnectionRegistryEntry): string {
  return connectionFingerprint({
    originSpaceId: entry.originSpaceId,
    destinationSpaceId: entry.destinationSpaceId,
    form: entry.form,
    fields: entry.fields,
    resourceIds: entry.resourceIds,
    resourceVersions: entry.resourceVersions,
    purpose: entry.purpose,
    caseId: entry.caseId,
    validUntil: entry.validUntil,
    singleUse: entry.singleUse,
  })
}

/**
 * Whether a connection is active at one instant: approved, not revoked, not
 * rejected, and not past its hard expiry.
 * @param entry - the stored connection.
 * @param now - the instant to evaluate.
 * @returns the stable state, `expired` when the date passed.
 */
export function connectionStateAt(entry: ConnectionRegistryEntry, now: string): ConnectionRegistryEntry['state'] {
  if (entry.state !== 'approved') return entry.state
  if (entry.validUntil !== null && Date.parse(entry.validUntil) <= Date.parse(now)) return 'expired'
  return 'approved'
}
