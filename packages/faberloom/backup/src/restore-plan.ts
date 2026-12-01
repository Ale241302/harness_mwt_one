/**
 * The safe daily-state restore plan: a snapshot comes back with its history,
 * access inventory, and pending work, but nothing restarts by itself. Routines
 * return paused, in-flight executions return for human review, and lessons
 * return as proposals. The plan also states that restoring a backup never
 * creates or replicates another copy.
 * @module @deepseek-ai/dsh-faberloom-backup/restore-plan
 */

/** Canonical payload of one backup, as captured from the storage domains. */
export type RestorePayload = Record<string, Record<string, Record<string, unknown>>>

/** Why a restored item needs a person before it takes effect again. */
export type RestoreReviewReason =
  | 'ROUTINES_PAUSED'
  | 'EXECUTIONS_DETACHED'
  | 'TEACHINGS_REQUIRE_APPROVAL'
  | 'ACCESS_RESTORED'
  | 'COPIES_NOT_REPLICATED'
  | 'AUTHORITY_PRESERVED'

/** Why a live authority record beat the snapshot during a restore. */
export type RestorePreservationReason =
  | 'CONNECTION_REVOKED'
  | 'REVISION_HIGHER'
  | 'REVISION_EQUAL'
  | 'GRANT_REVOKED'
  | 'GRANT_EXPIRED'
  | 'GRANT_EXPIRY_NOT_EXTENDED'
  | 'ROUTINE_PAUSED'

/** One live record the restore kept instead of writing the snapshot value. */
export interface RestorePreservation {
  /** Storage domain. */
  readonly domain: string
  /** Table inside the domain. */
  readonly table: string
  /** Record key. */
  readonly key: string
  /** Field that carried the authority. */
  readonly field: string
  /** Value the snapshot wanted to write. */
  readonly snapshot: unknown
  /** Value the live store already had. */
  readonly live: unknown
  /** Why the live value won. */
  readonly reason: RestorePreservationReason
}

/** One field the plan changed, with the original value kept for the report. */
export interface RestorePlanChange {
  /** Storage domain. */
  readonly domain: string
  /** Table inside the domain. */
  readonly table: string
  /** Record key. */
  readonly key: string
  /** Field the plan rewrote. */
  readonly field: string
  /** Original value. */
  readonly from: unknown
  /** Written value. */
  readonly to: unknown
  /** Why it changed. */
  readonly reason: RestoreReviewReason
}

/** What the restored state contains and what still waits for a person. */
export interface FaberLoomRestorePlan {
  /** True when at least one item returned in a non-effective state. */
  readonly degraded: boolean
  /** How the product must run until the review happens. */
  readonly mode: 'read-only-until-review'
  /** Reasons the state is not fully effective. */
  readonly review: readonly RestoreReviewReason[]
  /** Field-level changes the plan applied. */
  readonly changes: readonly RestorePlanChange[]
  /** Counts for the operator report. */
  readonly counts: {
    readonly routinesPaused: number
    readonly executionsDetached: number
    readonly teachingsProposed: number
    readonly accessRestored: number
    readonly copiesWithheld: number
    readonly authorityPreserved: number
  }
  /** Live authority rows the restore kept instead of the snapshot value. */
  readonly preservations: readonly RestorePreservation[]
}

/** Read one record field without trusting the JSON. */
function field(record: unknown, name: string): unknown {
  if (record === null || typeof record !== 'object') return undefined
  return (record as Record<string, unknown>)[name]
}

/** Replace one record inside the copied payload. */
function write(payload: RestorePayload, domain: string, table: string, key: string, next: Record<string, unknown>): void {
  const tableRecords = payload[domain]?.[table]
  if (tableRecords === undefined) return
  tableRecords[key] = next
}

/**
 * Build the payload a daily-state restore writes and the plan that explains it.
 *
 * The input payload is never mutated. Domains the product does not back up are
 * ignored; a payload that carries the backup domain itself has it withheld, so
 * a restore can never duplicate the copies.
 * @param original - the verified payload read from the backup.
 * @returns the safe payload and its plan.
 */
export function planDailyRestore(original: RestorePayload): { payload: RestorePayload; plan: FaberLoomRestorePlan } {
  const payload = structuredClone(original)
  const changes: RestorePlanChange[] = []
  const counts = {
    routinesPaused: 0,
    executionsDetached: 0,
    teachingsProposed: 0,
    accessRestored: 0,
    copiesWithheld: 0,
    authorityPreserved: 0,
  }

  const routines = payload['faberloom_routines']?.['routines'] ?? {}
  for (const [key, record] of Object.entries(routines)) {
    if (field(record, 'status') !== 'active') continue
    write(payload, 'faberloom_routines', 'routines', key, { ...record as Record<string, unknown>, status: 'paused' })
    changes.push({ domain: 'faberloom_routines', table: 'routines', key, field: 'status', from: 'active', to: 'paused', reason: 'ROUTINES_PAUSED' })
    counts.routinesPaused += 1
  }

  const executions = payload['faberloom_routines']?.['executions'] ?? {}
  for (const [key, record] of Object.entries(executions)) {
    const status = field(record, 'status')
    if (status !== 'running' && status !== 'waiting') continue
    write(payload, 'faberloom_routines', 'executions', key, {
      ...record as Record<string, unknown>,
      status: 'needs_review',
      waitingFor: null,
      deadlineAt: null,
    })
    changes.push({ domain: 'faberloom_routines', table: 'executions', key, field: 'status', from: status, to: 'needs_review', reason: 'EXECUTIONS_DETACHED' })
    counts.executionsDetached += 1
  }

  const teachings = payload['faberloom_memory']?.['teachings'] ?? {}
  for (const [key, record] of Object.entries(teachings)) {
    if (field(record, 'status') !== 'active') continue
    write(payload, 'faberloom_memory', 'teachings', key, { ...record as Record<string, unknown>, status: 'candidate' })
    changes.push({ domain: 'faberloom_memory', table: 'teachings', key, field: 'status', from: 'active', to: 'candidate', reason: 'TEACHINGS_REQUIRE_APPROVAL' })
    counts.teachingsProposed += 1
  }

  const grants = payload['faberloom_grants']?.['grants'] ?? {}
  for (const record of Object.values(grants)) if (field(record, 'revoked') !== true) counts.accessRestored += 1

  if (payload['faberloom_backup'] !== undefined) {
    counts.copiesWithheld = Object.values(payload['faberloom_backup']).reduce((total, table) => total + Object.keys(table).length, 0)
    delete payload['faberloom_backup']
  }

  const review: RestoreReviewReason[] = []
  if (counts.routinesPaused > 0) review.push('ROUTINES_PAUSED')
  if (counts.executionsDetached > 0) review.push('EXECUTIONS_DETACHED')
  if (counts.teachingsProposed > 0) review.push('TEACHINGS_REQUIRE_APPROVAL')
  if (counts.accessRestored > 0) review.push('ACCESS_RESTORED')
  review.push('COPIES_NOT_REPLICATED')

  return {
    payload,
    plan: { degraded: changes.length > 0, mode: 'read-only-until-review', review, changes, counts, preservations: [] },
  }
}

/** One table's processed count, enough to adjust it after a late preservation. */
export interface RestoreTableCount {
  /** Storage domain. */
  readonly domain: string
  /** Table inside the domain. */
  readonly table: string
  /** Records written or counted. */
  written: number
}

/**
 * Fold write-time preservations into the plan the restore returns. A revoke
 * that lands between the decision pass and the write is not in the first plan;
 * it is recorded here so `plan.preservations`, the review code, and the per-table
 * count all agree with what the store kept.
 * @param plan - the plan from the decision pass.
 * @param tables - the per-table counts from the decision pass.
 * @param late - preservations observed inside the write chain.
 * @returns the updated plan and table counts.
 */
export function withPreservations(
  plan: FaberLoomRestorePlan,
  tables: readonly RestoreTableCount[],
  late: readonly RestorePreservation[],
): { plan: FaberLoomRestorePlan; tables: RestoreTableCount[] } {
  if (late.length === 0) return { plan, tables: [...tables] }
  for (const preservation of late) {
    const row = tables.find(entry => entry.domain === preservation.domain && entry.table === preservation.table)
    if (row !== undefined) row.written = Math.max(0, row.written - 1)
  }
  return {
    plan: {
      ...plan,
      degraded: true,
      review: [...new Set([...plan.review, 'AUTHORITY_PRESERVED' as const])],
      counts: { ...plan.counts, authorityPreserved: plan.counts.authorityPreserved + late.length },
      preservations: [...plan.preservations, ...late],
    },
    tables: [...tables],
  }
}

/** Read one numeric field without trusting the JSON. */
function numberField(record: unknown, name: string): number | null {
  if (record === null || typeof record !== 'object') return null
  const value = (record as Record<string, unknown>)[name]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Read one string field without trusting the JSON. */
function stringField(record: unknown, name: string): string | null {
  if (record === null || typeof record !== 'object') return null
  const value = (record as Record<string, unknown>)[name]
  return typeof value === 'string' ? value : null
}

/** Read one boolean field without trusting the JSON. */
function booleanField(record: unknown, name: string): boolean | null {
  if (record === null || typeof record !== 'object') return null
  const value = (record as Record<string, unknown>)[name]
  return typeof value === 'boolean' ? value : null
}

/** Keep the live record and explain which authority field won. */
function keepLive(
  domain: string,
  table: string,
  key: string,
  live: Record<string, unknown>,
  incoming: Record<string, unknown>,
  fieldName: string,
  reason: RestorePreservationReason,
): { value: Record<string, unknown>; preservation: RestorePreservation } {
  return {
    value: live,
    preservation: {
      domain,
      table,
      key,
      field: fieldName,
      snapshot: field(incoming, fieldName),
      live: field(live, fieldName),
      reason,
    },
  }
}

/**
 * Decide one restored record against the live one. A restore may add records
 * the live store lacks, but it may not revive a revoked connection, a higher
 * connection revision, a revoked or expired grant, a grant whose expiry would
 * be extended, or a paused routine.
 * @param domain - storage domain of the record.
 * @param table - table inside the domain.
 * @param key - record key.
 * @param live - record currently stored, or undefined.
 * @param incoming - record the snapshot wants to write.
 * @param now - instant the decision is made, ISO-8601; used for grant expiry.
 * @returns the value to keep and, when the snapshot lost, why.
 */
export function mergeRestoreRecord(
  domain: string,
  table: string,
  key: string,
  live: Record<string, unknown> | undefined,
  incoming: Record<string, unknown>,
  now: string = new Date().toISOString(),
): { value: Record<string, unknown>; preservation: RestorePreservation | null } {
  if (live === undefined) return { value: incoming, preservation: null }

  if (domain === 'faberloom_connections' && table === 'registry') {
    const liveRevision = numberField(live, 'revision')
    const incomingRevision = numberField(incoming, 'revision')
    const liveState = stringField(live, 'state')
    const incomingState = stringField(incoming, 'state')
    if (liveState === 'revoked' && incomingState !== 'revoked') {
      return keepLive(domain, table, key, live, incoming, 'state', 'CONNECTION_REVOKED')
    }
    if (liveRevision !== null && incomingRevision !== null) {
      if (liveRevision > incomingRevision) {
        return keepLive(domain, table, key, live, incoming, 'revision', 'REVISION_HIGHER')
      }
      if (liveRevision === incomingRevision && liveState !== incomingState) {
        return keepLive(domain, table, key, live, incoming, 'state', 'REVISION_EQUAL')
      }
    }
  }

  if (domain === 'faberloom_grants' && table === 'grants') {
    if (booleanField(live, 'revoked') === true && booleanField(incoming, 'revoked') !== true) {
      return keepLive(domain, table, key, live, incoming, 'revoked', 'GRANT_REVOKED')
    }
    const liveExpires = stringField(live, 'expiresAt')
    const incomingExpires = stringField(incoming, 'expiresAt')
    // A grant that already expired does not come back, and a restore never
    // extends a validity window: renewal is a new approval, not a copy.
    if (liveExpires !== null && liveExpires <= now) {
      return keepLive(domain, table, key, live, incoming, 'expiresAt', 'GRANT_EXPIRED')
    }
    if (liveExpires !== null && (incomingExpires === null || incomingExpires > liveExpires)) {
      return keepLive(domain, table, key, live, incoming, 'expiresAt', 'GRANT_EXPIRY_NOT_EXTENDED')
    }
  }

  if (domain === 'faberloom_routines' && table === 'routines') {
    if (stringField(live, 'status') === 'paused' && stringField(incoming, 'status') !== 'paused') {
      return keepLive(domain, table, key, live, incoming, 'status', 'ROUTINE_PAUSED')
    }
  }

  // A teaching never comes back active: the daily plan already turns an active
  // snapshot into a candidate, and a candidate grants no use until a person
  // approves it again. CEO signatures and share grants are not captured, so a
  // restore cannot revive them.

  return { value: incoming, preservation: null }
}
