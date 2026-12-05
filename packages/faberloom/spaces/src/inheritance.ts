/**
 * Approved inheritance between a parent Space and one child (W6.2). Creating a
 * child requests at most one inactive inheritance; only the parent owner
 * approves the exact version and fingerprint it saw, for no more than 90 days.
 * The child consumes the parent's own material, never what the parent received
 * from an ancestor or another connection.
 * @module @deepseek-ai/dsh-faberloom-spaces/src/inheritance
 */

import { createHash } from 'node:crypto'
import type { FaberLoomSpaceId } from './types.ts'

/** Kinds of material one inheritance may cover. */
export type InheritanceKind = 'rule' | 'document' | 'skill' | 'context' | 'memory'

/** Hard ceiling for one inheritance, in days. */
export const MAX_INHERITANCE_DAYS = 90

/** Lifecycle of one inheritance. */
export type InheritanceState = 'requested' | 'approved' | 'revoked' | 'rejected' | 'expired'

/** What one approval saw. */
export interface InheritanceApproval {
  /** Parent owner that approved. */
  readonly approvedBy: string
  /** Approval instant, ISO-8601. */
  readonly approvedAt: string
  /** Revision the approver saw. */
  readonly version: string
  /** Fingerprint of the exact scope. */
  readonly fingerprint: string
}

/** The exact scope one inheritance request freezes. */
export interface InheritanceScope {
  /** Parent Space. */
  readonly ancestorSpaceId: FaberLoomSpaceId
  /** Child Space. */
  readonly descendantSpaceId: FaberLoomSpaceId
  /** Kinds of material the child may consume. */
  readonly kinds: readonly InheritanceKind[]
  /** Named fields or keys, empty for every field of the chosen kinds. */
  readonly fields: readonly string[]
  /** Why the child needs the parent's material. */
  readonly purpose: string
  /** Case the inheritance serves, or null for the explicitly approved all-case scope. */
  readonly caseId: string | null
  /** Hard expiry, or null while the case closes first. */
  readonly validUntil: string | null
}

/** One stored inheritance. */
export interface InheritanceRecord extends InheritanceScope {
  /** Owning identity. */
  readonly ownerId: string
  /** Stable inheritance id. */
  readonly id: string
  /** Current state. */
  readonly state: InheritanceState
  /** Monotonic revision. */
  readonly revision: number
  /** Approval, when one was recorded. */
  readonly approval: InheritanceApproval | null
  /** Identity that requested it. */
  readonly requestedBy: string
  /** Creation instant, ISO-8601. */
  readonly createdAt: string
  /** Last update instant, ISO-8601. */
  readonly updatedAt: string
  /** Revocation instant, or null. */
  readonly revokedAt: string | null
  /** Identity that revoked, or null. */
  readonly revokedBy: string | null
}

/** Why an inheritance transition was refused. */
export type InheritanceReason =
  | 'INVALID_SCOPE'
  | 'VALIDITY_TOO_LONG'
  | 'STALE_VERSION'
  | 'FINGERPRINT_MISMATCH'
  | 'SCOPE_WIDENED'
  | 'NOT_PARENT_OWNER'
  | 'REVOKED'
  | 'NOT_REQUESTED'

/** A refused inheritance transition with a stable reason. */
export class InheritanceError extends Error {
  /**
   * @param code - stable reason.
   * @param detail - human-readable context.
   */
  constructor(readonly code: InheritanceReason, detail: string) {
    super(`faberloom: ${code}: ${detail}`)
    this.name = 'InheritanceError'
  }
}

/** Sorted, de-duplicated kinds. */
export function normalizeKinds(kinds: readonly InheritanceKind[]): readonly InheritanceKind[] {
  return [...new Set(kinds)].sort()
}

/** Sorted, de-duplicated field names. */
export function normalizeFields(fields: readonly string[]): readonly string[] {
  return [...new Set(fields.map(field => field.trim()).filter(field => field.length > 0))].sort()
}

/**
 * Fingerprint the exact inheritance scope.
 * @param scope - the scope.
 * @returns the SHA-256 hex digest.
 */
export function inheritanceFingerprint(scope: InheritanceScope): string {
  return createHash('sha256').update(JSON.stringify({
    ancestorSpaceId: scope.ancestorSpaceId,
    descendantSpaceId: scope.descendantSpaceId,
    kinds: normalizeKinds(scope.kinds),
    fields: normalizeFields(scope.fields),
    purpose: scope.purpose.trim(),
    caseId: scope.caseId,
    validUntil: scope.validUntil,
  })).digest('hex')
}

/**
 * Validate one inheritance scope against the 90-day ceiling.
 * @param scope - the requested scope.
 * @param now - the request instant.
 * @returns the normalized scope.
 * @throws {InheritanceError} when invalid.
 */
export function validateInheritanceScope(scope: InheritanceScope, now: string): InheritanceScope {
  if (scope.ancestorSpaceId === scope.descendantSpaceId) {
    throw new InheritanceError('INVALID_SCOPE', 'ancestor and descendant must differ')
  }
  if (scope.ancestorSpaceId.trim().length === 0 || scope.descendantSpaceId.trim().length === 0) {
    throw new InheritanceError('INVALID_SCOPE', 'ancestor and descendant are required')
  }
  const kinds = normalizeKinds(scope.kinds)
  if (kinds.length === 0) throw new InheritanceError('INVALID_SCOPE', 'at least one kind is required')
  if (scope.purpose.trim().length === 0) throw new InheritanceError('INVALID_SCOPE', 'purpose is required')
  if (scope.validUntil !== null && !Number.isFinite(Date.parse(scope.validUntil))) {
    throw new InheritanceError('INVALID_SCOPE', 'validUntil must be an ISO instant')
  }
  const ceiling = Date.parse(now) + MAX_INHERITANCE_DAYS * 24 * 60 * 60 * 1000
  if (scope.validUntil !== null && Date.parse(scope.validUntil) > ceiling) {
    throw new InheritanceError('VALIDITY_TOO_LONG', `an inheritance cannot outlive ${String(MAX_INHERITANCE_DAYS)} days`)
  }
  return {
    ...scope,
    kinds,
    fields: normalizeFields(scope.fields),
    purpose: scope.purpose.trim(),
    // No hard date means the 90-day ceiling, never an indefinite inheritance.
    validUntil: scope.validUntil ?? new Date(ceiling).toISOString(),
  }
}

/**
 * Decide one request against the revision and fingerprint the approver saw.
 * @param current - the stored request.
 * @param decision - the decision.
 * @param approverId - the parent owner.
 * @param now - the decision instant.
 * @returns the row to store.
 * @throws {InheritanceError} when the decision cannot apply.
 */
export function decideInheritance(
  current: InheritanceRecord,
  decision: { readonly kind: 'approve' | 'reject'; readonly expectedRevision: number; readonly expectedFingerprint: string; readonly kinds?: readonly InheritanceKind[]; readonly fields?: readonly string[]; readonly validUntil?: string | null },
  approverId: string,
  now: string,
): InheritanceRecord {
  if (current.state === 'revoked') throw new InheritanceError('REVOKED', 'a revoked inheritance is terminal')
  if (current.state !== 'requested') throw new InheritanceError('NOT_REQUESTED', `state is ${current.state}`)
  if (current.revision !== decision.expectedRevision) {
    throw new InheritanceError('STALE_VERSION', `current revision is ${String(current.revision)}`)
  }
  if (inheritanceFingerprint(current) !== decision.expectedFingerprint) {
    throw new InheritanceError('FINGERPRINT_MISMATCH', 'the approved scope is not the stored scope')
  }
  if (decision.kind === 'reject') {
    return { ...current, state: 'rejected', revision: current.revision + 1, updatedAt: now, approval: null }
  }
  const kinds = decision.kinds === undefined ? current.kinds : normalizeKinds(decision.kinds)
  if (kinds.some(kind => !current.kinds.includes(kind))) {
    throw new InheritanceError('SCOPE_WIDENED', 'approval cannot add a kind the request did not name')
  }
  const fields = decision.fields === undefined ? current.fields : normalizeFields(decision.fields)
  // An empty request field list means every key of the approved kinds; the
  // approver may still narrow it. A non-empty list cannot be widened.
  if (current.fields.length > 0 && fields.some(field => !current.fields.includes(field))) {
    throw new InheritanceError('SCOPE_WIDENED', 'approval cannot add a field the request did not name')
  }
  // The approver accepts the validity the request froze; it cannot extend or
  // remove the date the approver saw.
  if (decision.validUntil !== undefined && decision.validUntil !== current.validUntil) {
    throw new InheritanceError('SCOPE_WIDENED', 'approval cannot change the validity the request froze')
  }
  const validUntil = current.validUntil
  return {
    ...current,
    kinds,
    fields,
    validUntil,
    state: 'approved',
    revision: current.revision + 1,
    approval: {
      approvedBy: approverId,
      approvedAt: now,
      version: String(current.revision),
      fingerprint: inheritanceFingerprint(current),
    },
    updatedAt: now,
  }
}

/**
 * Whether an inheritance is active and covers one kind.
 * @param record - the stored inheritance.
 * @param kind - the material kind.
 * @param now - the instant.
 * @returns whether the child may consume that kind.
 */
export function inheritanceCovers(record: InheritanceRecord, kind: InheritanceKind, now: string): boolean {
  if (record.state !== 'approved') return false
  if (record.validUntil !== null && Date.parse(record.validUntil) <= Date.parse(now)) return false
  return record.kinds.includes(kind)
}
