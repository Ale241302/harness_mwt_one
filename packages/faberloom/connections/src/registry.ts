/**
 * The connection registry (W2.2): one durable row per connection, with a
 * revision counter that only goes up. Each write names an event id, so a
 * repeated delivery of the same fact leaves one row and one revision; a stale
 * revision never lowers the stored one, and a revoked connection never becomes
 * active again through a later write.
 * @module @deepseek-ai/dsh-faberloom-connections/src/registry
 */

/** The form a connection takes, in the order the plan builds them. */
export type ConnectionForm = 'extract' | 'reference' | 'copy'

/** Lifecycle of one registered connection. */
export type ConnectionState = 'requested' | 'approved' | 'revoked' | 'rejected' | 'expired'

/** What the origin approved, with the version and fingerprint it saw. */
export interface ConnectionApproval {
  /** Identity that approved the connection. */
  readonly approvedBy: string
  /** Approval instant, ISO-8601. */
  readonly approvedAt: string
  /** Version the approver saw. */
  readonly version: string
  /** Fingerprint of the exact scope the approver saw. */
  readonly fingerprint: string
}

/** One fact a caller records about one connection. */
export interface ConnectionRegistryInput {
  /** Idempotency key: the same fact delivered twice keeps one row. */
  readonly eventId: string
  /** Stable connection id. */
  readonly connectionId: string
  /** Origin space. */
  readonly originSpaceId: string
  /** Destination space. */
  readonly destinationSpaceId: string
  /** Form the connection takes. */
  readonly form: ConnectionForm
  /** Fields the connection covers. */
  readonly fields: readonly string[]
  /** Resources the connection names. */
  readonly resourceIds?: readonly string[]
  /** Versions of those resources at approval time. */
  readonly resourceVersions?: Readonly<Record<string, string>>
  /** Purpose and case the connection is bound to. */
  readonly purpose: string
  /** Case the connection is bound to. */
  readonly caseId: string
  /** Hard expiry, or null when the case closes first. */
  readonly validUntil?: string | null
  /** Origin approval, when the fact carries one. */
  readonly approval?: ConnectionApproval | null
  /** State the fact moves the connection to. */
  readonly state: ConnectionState
  /** Revision the fact declares; it must be higher than the stored one to advance. */
  readonly revision: number
  /** Revocation instant, when the fact revokes. */
  readonly revokedAt?: string | null
  /** Identity that revoked, when the fact revokes. */
  readonly revokedBy?: string | null
  /** Whether one successful delivery consumes the connection. */
  readonly singleUse?: boolean
  /** Identity that asked for the connection, when the fact records it. */
  readonly requesterId?: string | null
  /** Identity that owns the origin Space and may approve. */
  readonly originOwnerId?: string | null
  /** Reason the approver rejected, when the fact rejects. */
  readonly rejectedReason?: string | null
}

/** One stored connection, as the origin keeps it. */
export interface ConnectionRegistryEntry {
  /** Owning identity. */
  readonly ownerId: string
  /** Stable connection id. */
  readonly connectionId: string
  /** Origin space. */
  readonly originSpaceId: string
  /** Destination space. */
  readonly destinationSpaceId: string
  /** Form the connection takes. */
  readonly form: ConnectionForm
  /** Fields the connection covers. */
  readonly fields: readonly string[]
  /** Resources the connection names. */
  readonly resourceIds: readonly string[]
  /** Versions of those resources at approval time. */
  readonly resourceVersions: Readonly<Record<string, string>>
  /** Purpose the connection is bound to. */
  readonly purpose: string
  /** Case the connection is bound to. */
  readonly caseId: string
  /** Hard expiry, or null when the case closes first. */
  readonly validUntil: string | null
  /** Origin approval, when one was recorded. */
  readonly approval: ConnectionApproval | null
  /** Current state. */
  readonly state: ConnectionState
  /** Monotonic revision. */
  readonly revision: number
  /** Last event applied, for idempotent delivery. */
  readonly lastEventId: string
  /** Revocation instant, when revoked. */
  readonly revokedAt: string | null
  /** Identity that revoked, when revoked. */
  readonly revokedBy: string | null
  /** Whether one successful delivery consumes the connection. */
  readonly singleUse: boolean
  /** Identity that asked for the connection, or null when not recorded. */
  readonly requesterId: string | null
  /** Identity that owns the origin Space and may approve, or null. */
  readonly originOwnerId: string | null
  /** Reason the approver rejected, or null. */
  readonly rejectedReason: string | null
  /** Last update instant, ISO-8601. */
  readonly updatedAt: string
}

/** Why a registry write did or did not advance the row. */
export type ConnectionRegistryOutcome = 'NEW' | 'ADVANCED' | 'DUPLICATE' | 'STALE_REVISION' | 'REVOKED_STAYS'

/** The decision one registry write produced. */
export interface ConnectionRegistryDecision {
  /** The row to keep after the write. */
  readonly entry: ConnectionRegistryEntry
  /** Whether the write advanced the stored row. */
  readonly accepted: boolean
  /** Stable reason the caller can log. */
  readonly outcome: ConnectionRegistryOutcome
}

/**
 * Apply one registry fact to the current row. The function is pure so the
 * storage write chain can decide under a single slot; it never lowers a
 * revision and never moves a revoked connection back to an active state.
 * @param current - the stored row, or undefined for the first fact.
 * @param ownerId - the owning identity.
 * @param input - the fact to apply.
 * @param now - the instant the fact is recorded, ISO-8601.
 * @returns the row to keep and whether the fact advanced it.
 */
export function applyRegistryEvent(
  current: ConnectionRegistryEntry | undefined,
  ownerId: string,
  input: ConnectionRegistryInput,
  now: string,
): ConnectionRegistryDecision {
  if (current !== undefined && current.lastEventId === input.eventId) {
    return { entry: current, accepted: false, outcome: 'DUPLICATE' }
  }
  if (current === undefined) {
    return {
      entry: {
        ownerId,
        connectionId: input.connectionId,
        originSpaceId: input.originSpaceId,
        destinationSpaceId: input.destinationSpaceId,
        form: input.form,
        fields: [...input.fields],
        resourceIds: [...(input.resourceIds ?? [])],
        resourceVersions: { ...(input.resourceVersions ?? {}) },
        purpose: input.purpose,
        caseId: input.caseId,
        validUntil: input.validUntil ?? null,
        approval: input.approval ?? null,
        state: input.state,
        revision: input.revision,
        lastEventId: input.eventId,
        revokedAt: input.revokedAt ?? null,
        revokedBy: input.revokedBy ?? null,
        singleUse: input.singleUse === true,
        requesterId: input.requesterId ?? null,
        originOwnerId: input.originOwnerId ?? ownerId,
        rejectedReason: input.rejectedReason ?? null,
        updatedAt: now,
      },
      accepted: true,
      outcome: 'NEW',
    }
  }
  if (input.revision < current.revision) {
    return { entry: current, accepted: false, outcome: 'STALE_REVISION' }
  }
  if (input.revision === current.revision) {
    return { entry: current, accepted: false, outcome: 'STALE_REVISION' }
  }
  if (current.state === 'revoked' && input.state !== 'revoked') {
    return { entry: current, accepted: false, outcome: 'REVOKED_STAYS' }
  }
  return {
    entry: {
      ...current,
      originSpaceId: input.originSpaceId,
      destinationSpaceId: input.destinationSpaceId,
      form: input.form,
      fields: [...input.fields],
      resourceIds: input.resourceIds === undefined ? current.resourceIds : [...input.resourceIds],
      resourceVersions: input.resourceVersions === undefined ? current.resourceVersions : { ...input.resourceVersions },
      purpose: input.purpose,
      caseId: input.caseId,
      validUntil: input.validUntil === undefined ? current.validUntil : input.validUntil,
      approval: input.approval === undefined ? current.approval : input.approval,
      state: input.state,
      revision: input.revision,
      lastEventId: input.eventId,
      revokedAt: input.revokedAt === undefined ? current.revokedAt : input.revokedAt,
      revokedBy: input.revokedBy === undefined ? current.revokedBy : input.revokedBy,
      singleUse: input.singleUse === undefined ? current.singleUse : input.singleUse,
      requesterId: input.requesterId === undefined ? current.requesterId : input.requesterId,
      originOwnerId: input.originOwnerId === undefined ? current.originOwnerId : input.originOwnerId,
      rejectedReason: input.rejectedReason === undefined ? current.rejectedReason : input.rejectedReason,
      updatedAt: now,
    },
    accepted: true,
    outcome: 'ADVANCED',
  }
}
