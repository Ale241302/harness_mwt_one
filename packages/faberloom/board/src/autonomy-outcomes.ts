/**
 * The board's production outcome port (F1.4): it turns closed board items into
 * the narrow outcomes the autonomy service reads, with routine and version, and
 * never invents a result for an item that is still open. The autonomy package
 * imports nothing from the board; the board provides this port under the name
 * `faberloomAutonomyOutcomes`.
 * @module @deepseek-ai/dsh-faberloom-board/src/autonomy-outcomes
 */

import type { BoardItemRecord } from './spec.ts'

/** One outcome, structurally identical to the autonomy port's. */
export interface BoardAutonomyOutcome {
  readonly itemId: string
  readonly at: string
  readonly kind:
    | 'approved'
    | 'approved-with-intervention'
    | 'discarded'
    | 'delegated-confirmed'
    | 'delegated-reversed'
    | 'delegated-failed'
    | 'delegated-claimed'
    | 'technical-failure'
  readonly reason?: string
  readonly routineId?: string | null
  readonly routineVersion?: number | null
  readonly source?: string
}

/** Query the port answers. */
export interface BoardAutonomyOutcomeQuery {
  readonly tenantId: string
  readonly spaceId: string
  readonly agentId: string
  readonly actionType: string
  readonly routineId?: string | null
  readonly routineVersion?: number | null
  readonly itemId?: string
  readonly from?: string
  readonly until?: string
}

/** One stored board row, with its id, as the port reads it. */
export interface BoardOutcomeEntry {
  readonly id: string
  readonly record: BoardItemRecord
}

/** States that mean the item is closed for the autonomy count. */
const CLOSED = new Set(['APROBADO', 'EJECUTADO', 'DESCARTADO', 'ERROR_SIN_SALIDA'])

/** Commands that mean the effect was reverted or claimed back. */
const REVERSAL = /revert|revers|claim|reclam/iu

/** Whether one item went through a human intervention before approval. */
function hadIntervention(record: BoardItemRecord): boolean {
  return record.iterationRoundCount > 0
    || record.revisions.length > 1
    || record.doubts.length > 0
}

/**
 * Instant the item settled: the last event that closed it, not a later edit.
 * A severity change after the decision must not move the outcome to a new
 * period, so only a closing transition anchors the number.
 */
function settledAt(record: BoardItemRecord): string {
  const closing = record.events.filter(event =>
    CLOSED.has(event.toState)
    || event.command === 'discard'
    || event.command === 'approve'
    || /revert|revers|fail|reconcil/iu.test(event.command),
  )
  const last = closing[closing.length - 1] ?? record.events[record.events.length - 1]
  return last?.at ?? record.updatedAt
}

/** Whether one event reverted or claimed the effect back. */
function reverted(record: BoardItemRecord): boolean {
  return record.events.some(event => REVERSAL.test(event.command))
}

/**
 * Map one closed board row to the outcome the autonomy service reads.
 * @param entry - stored row and its id.
 * @returns the outcome, or null while the row is not closed.
 */
export function autonomyOutcomeOf(entry: BoardOutcomeEntry): BoardAutonomyOutcome | null {
  const { id, record } = entry
  const base = {
    itemId: id,
    at: settledAt(record),
    routineId: record.routineId,
    routineVersion: record.routineVersion,
    source: 'board:item',
  }
  // The current outcome wins over a historical reversal event: an item that
  // was reverted and later confirmed is confirmed, not reversed.
  if (record.executionOutcome === 'CONFIRMADO') return { ...base, kind: 'delegated-confirmed' }
  if (record.executionOutcome === 'FALLIDO') return { ...base, kind: 'delegated-failed' }
  if (record.executionOutcome === 'DESCONOCIDO') return null
  if (reverted(record)) return { ...base, kind: 'delegated-reversed' }
  if (record.state === 'DESCARTADO') return { ...base, kind: 'discarded' }
  if (record.state === 'ERROR_SIN_SALIDA' || record.status === 'failed') {
    return { ...base, kind: 'technical-failure', reason: 'board:failed' }
  }
  if (!CLOSED.has(record.state ?? '')) return null
  return { ...base, kind: hadIntervention(record) ? 'approved-with-intervention' : 'approved' }
}

/**
 * Read the outcomes of one query from stored board rows.
 * @param entries - every stored row and its id.
 * @param query - tenant, space, agent, action, routine, version, item and window.
 * @returns one outcome per closed item that matches the query.
 */
export function autonomyOutcomesOf(
  entries: readonly BoardOutcomeEntry[],
  query: BoardAutonomyOutcomeQuery,
): BoardAutonomyOutcome[] {
  const out: BoardAutonomyOutcome[] = []
  for (const entry of entries) {
    const { record } = entry
    if (record.companyId !== null && record.companyId !== query.tenantId) continue
    if (record.spaceId !== query.spaceId) continue
    if (record.assigneeId !== query.agentId) continue
    if (record.actionType !== query.actionType) continue
    if (query.routineId !== undefined && query.routineId !== null && record.routineId !== query.routineId) continue
    if (query.routineVersion !== undefined && query.routineVersion !== null && record.routineVersion !== query.routineVersion) continue
    if (query.itemId !== undefined && entry.id !== query.itemId) continue
    const at = settledAt(record)
    if (query.from !== undefined && at < query.from) continue
    if (query.until !== undefined && at >= query.until) continue
    const outcome = autonomyOutcomeOf(entry)
    if (outcome !== null) out.push(outcome)
  }
  return out
}
