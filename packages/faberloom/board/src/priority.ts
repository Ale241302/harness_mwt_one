/**
 * Explainable priority for one Mesa item (F06): the system value from 1 to 10,
 * the one-line reason, the base it read, the coverage it could not see, and the
 * human adjustment stored apart from it.
 *
 * The system value is a pure function of fields the item already carries, so a
 * read never invents a value and a write never edits it by hand. The human
 * adjustment lives in `priorityAdjustment` and only this module normalises it;
 * the board command that persists it touches no other field.
 *
 * This module also holds the deterministic priority order and the comparison
 * against the previous visit (F19). Both are pure: no clock, no storage, and no
 * authority decision lives here.
 * @module @deepseek-ai/dsh-faberloom-board/src/priority
 */

import { compareBoardTiebreak } from './order.ts'
import type {
  BoardDataClass,
  BoardPriorityAdjustment,
  BoardSeverity,
} from './types.ts'

/** Lowest value of the scale. */
export const PRIORITY_MIN = 1

/** Highest value of the scale. */
export const PRIORITY_MAX = 10

/** USD value from which an item earns one extra point. */
export const PRIORITY_VALUE_THRESHOLD_USD = 25_000

/** Milliseconds in one day. */
const DAY_MS = 86_400_000

/** Base points each severity contributes to the system value. */
const SEVERITY_BASE: Readonly<Record<BoardSeverity, number>> = {
  CRITICAL: 8,
  HIGH: 6,
  MEDIUM: 4,
  LOW: 2,
}

/** Severity as the reason line names it. */
const SEVERITY_WORD: Readonly<Record<BoardSeverity, string>> = {
  CRITICAL: 'crítica',
  HIGH: 'alta',
  MEDIUM: 'media',
  LOW: 'baja',
}

/** States that mean the work no longer needs a decision. */
const RESOLVED_STATES: ReadonlySet<string> = new Set([
  'APROBADO',
  'EJECUTADO',
  'DESCARTADO',
  'SUSTITUIDO',
])

/**
 * One signal the calculation read. `severity` drives the base, `due` adds
 * urgency, and `value` adds exposure.
 */
export type BoardPrioritySignal = 'severity' | 'due' | 'value'

/**
 * A field the calculation could not read, so the score is visibly partial.
 * `restricted-value` is an N3/N4 amount the card may not show or order by.
 */
export type BoardPriorityGap =
  | 'severity'
  | 'due'
  | 'value'
  | 'restricted-value'
  | 'space'

/** The inputs the system value read, with the points each one contributed. */
export interface BoardPriorityBase {
  /** Signals that carried a usable value. */
  readonly used: readonly BoardPrioritySignal[]
  /** Severity the item declares, or null. */
  readonly severity: BoardSeverity | null
  /** Deadline the item declares, or null. */
  readonly dueAt: string | null
  /** Whole days until the deadline at the instant the score was computed, or null. */
  readonly dueInDays: number | null
  /** USD amount the order could read, or null. */
  readonly valueUsd: number | null
  /** Creation instant, part of the identity of the score. */
  readonly createdAt: string
  /** Points each signal contributed, before the 1..10 clamp. */
  readonly points: {
    readonly severity: number
    readonly due: number
    readonly value: number
  }
}

/** What the calculation could not see, stated so the number is not overstated. */
export interface BoardPriorityCoverage {
  /** Fields that carried no usable value. */
  readonly gaps: readonly BoardPriorityGap[]
  /** True when every field the formula reads was available. */
  readonly complete: boolean
  /** One operator line naming the gaps; empty when the coverage is complete. */
  readonly detail: string
}

/** Why an item cannot accept a human adjustment right now, or null. */
export type BoardPriorityBlock = 'suspended' | 'archived'

/** The system value with its reason, base, and coverage. */
export interface BoardPrioritySystem {
  /** 1..10, or null when the item has no system calculation. */
  readonly value: number | null
  /** One-line reason, or null when there is no calculation. */
  readonly reason: string | null
  /** Signals the value read. */
  readonly base: BoardPriorityBase
  /** Signals it could not read. */
  readonly coverage: BoardPriorityCoverage
}

/** The system value plus the human adjustment and the resulting priority. */
export interface BoardPriorityScore {
  /** System value 1..10, or null when the item has no system calculation. */
  readonly system: number | null
  /** One-line reason, or null when there is no calculation. */
  readonly reason: string | null
  /** Signals the system value read. */
  readonly base: BoardPriorityBase
  /** Signals it could not read. */
  readonly coverage: BoardPriorityCoverage
  /** The human adjustment stored apart from the system value, or null. */
  readonly adjustment: BoardPriorityAdjustment | null
  /** The adjustment when present, otherwise the system value. */
  readonly effective: number | null
  /** Why the scale cannot open, or null when the item accepts an adjustment. */
  readonly blocked: BoardPriorityBlock | null
}

/** The item fields the priority functions read. */
export interface BoardPriorityFields {
  /** Item identity, used by the order and the visit comparison. */
  readonly id: string
  /** Severity, or null while unclassified. */
  readonly severity: BoardSeverity | null
  /** Owning space, or null when the item has none. */
  readonly spaceId: string | null
  /** Deadline in UTC, or null. */
  readonly dueAt: string | null
  /** Amount in USD, or null. */
  readonly valueUsd: number | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** Persisted WorkLoom state, read to detect a suspended item. */
  readonly state?: string
  /** Instant the item was archived, or null while it is live. */
  readonly archivedAt?: string | null
  /** Data classification; N3 and N4 hide the amount from the calculation. */
  readonly dataClass?: BoardDataClass
  /** The human adjustment stored on the item, or null. */
  readonly priorityAdjustment?: BoardPriorityAdjustment | null
}

/** One item as the previous visit recorded it. */
export interface BoardVisitItem {
  /** Item id. */
  readonly id: string
  /** Effective priority at the visit, or null when the item had no score. */
  readonly priority: number | null
  /** Persisted state at the visit. */
  readonly state: string
  /** Space the item belonged to, so a later read can re-check authority. */
  readonly spaceId: string | null
}

/** The durable snapshot of one visit, keyed by owner and company. */
export interface BoardVisitSnapshot {
  /** Owner the visit belongs to. */
  readonly ownerId: string
  /** Company scope at the visit. */
  readonly companyId: string | null
  /** ISO-8601 instant the visit was recorded. */
  readonly at: string
  /** Every visible item and its priority at that instant. */
  readonly items: readonly BoardVisitItem[]
}

/** How the current Mesa compares with the previous visit. */
export interface BoardSinceLastVisit {
  /** Instant of the previous visit, or null when there is none to compare. */
  readonly at: string | null
  /** True when a previous visit exists and the comparison covers every visible item. */
  readonly complete: boolean
  /** Items that did not exist at the previous visit. */
  readonly newIds: readonly string[]
  /** Items that were open at the previous visit and are now closed or gone. */
  readonly resolvedIds: readonly string[]
  /** Items whose effective priority differs from the previous visit. */
  readonly priorityChangedIds: readonly string[]
  /** Counts per group, or null when there is no visit to compare with. */
  readonly counts: {
    readonly new: number
    readonly resolved: number
    readonly priority: number
  } | null
}

/** The three lists the visit line opens. */
export type BoardVisitKind = 'new' | 'resolved' | 'priority'

/**
 * Whether a class hides its amount from the card and therefore from the formula.
 * @param value - data class of the item, when it carries one.
 * @returns true for N3 and N4.
 */
function restrictedClass(value: BoardDataClass | undefined): boolean {
  return value === 'N3' || value === 'N4'
}

/**
 * Clamp a candidate to the 1..10 scale.
 * @param value - unclamped points.
 * @returns the value inside the scale.
 */
function clamp(value: number): number {
  return Math.min(PRIORITY_MAX, Math.max(PRIORITY_MIN, value))
}

/**
 * Render one USD amount the way the reason line names it.
 * @param value - amount in USD.
 * @returns the formatted amount.
 */
function usd(value: number): string {
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(value)
}

/**
 * The due reading of one item at one instant.
 * @param dueAt - deadline, or null.
 * @param now - epoch milliseconds the score is computed at.
 * @returns the points, the whole days, and the phrase the reason uses.
 */
function dueReading(dueAt: string | null, now: number): {
  readonly points: number
  readonly days: number | null
  readonly phrase: string | null
} {
  if (dueAt === null) return { points: 0, days: null, phrase: null }
  const deadline = Date.parse(dueAt)
  if (!Number.isFinite(deadline)) return { points: 0, days: null, phrase: null }
  const remaining = deadline - now
  const days = Math.ceil(remaining / DAY_MS)
  if (remaining <= 0) return { points: 2, days, phrase: 'venció' }
  if (remaining <= DAY_MS) return { points: 2, days: 1, phrase: 'vence hoy' }
  if (remaining <= 3 * DAY_MS) return { points: 1, days, phrase: `vence en ${String(days)} días` }
  return { points: 0, days, phrase: `vence en ${String(days)} días` }}

/**
 * Compute the system value of one item. The formula is base by severity, plus
 * urgency from the deadline, plus exposure from a large USD amount, clamped to
 * 1..10. An item without severity has no calculation: the module returns null
 * instead of inventing a middle value.
 * @param item - item fields the formula reads.
 * @param now - epoch milliseconds the score is computed at.
 * @returns the value, its reason, the base it used, and its coverage.
 */
export function systemPriorityOf(item: BoardPriorityFields, now: number = Date.now()): BoardPrioritySystem {
  const gaps: BoardPriorityGap[] = []
  const due = dueReading(item.dueAt, now)
  const restricted = restrictedClass(item.dataClass)
  const usableValue = item.valueUsd !== null && Number.isFinite(item.valueUsd) && !restricted
    ? item.valueUsd
    : null
  const used: BoardPrioritySignal[] = []
  if (item.severity !== null) used.push('severity')
  if (item.dueAt !== null && due.phrase !== null) used.push('due')
  if (usableValue !== null) used.push('value')

  if (item.severity === null) gaps.push('severity')
  if (item.dueAt === null || due.phrase === null) gaps.push('due')
  if (item.valueUsd === null || !Number.isFinite(item.valueUsd)) gaps.push('value')
  else if (restricted) gaps.push('restricted-value')
  if (item.spaceId === null) gaps.push('space')

  const base: BoardPriorityBase = {
    used,
    severity: item.severity,
    dueAt: item.dueAt,
    dueInDays: due.days,
    valueUsd: usableValue,
    createdAt: item.createdAt,
    points: {
      severity: item.severity === null ? 0 : SEVERITY_BASE[item.severity],
      due: due.points,
      value: usableValue !== null && usableValue >= PRIORITY_VALUE_THRESHOLD_USD ? 1 : 0,
    },
  }
  const coverage: BoardPriorityCoverage = {
    gaps,
    complete: gaps.length === 0,
    detail: gaps.length === 0 ? '' : `No pudo leer: ${gapLabels(gaps).join(', ')}.`,
  }
  if (item.severity === null) {
    return {
      value: null,
      reason: 'sin cálculo: la prioridad del sistema no está definida',
      base,
      coverage,
    }
  }
  const parts = [`Prioridad ${SEVERITY_WORD[item.severity]}`]
  if (due.phrase !== null) parts.push(due.phrase)
  if (base.points.value > 0 && usableValue !== null) parts.push(`USD ${usd(usableValue)}`)
  return {
    value: clamp(base.points.severity + base.points.due + base.points.value),
    reason: parts.join(', '),
    base,
    coverage,
  }
}

/**
 * The operator labels of the coverage gaps, in the order the formula checks
 * them.
 * @param gaps - gaps the calculation reported.
 * @returns one label per gap.
 */
function gapLabels(gaps: readonly BoardPriorityGap[]): string[] {
  const labels: string[] = []
  for (const gap of gaps) {
    switch (gap) {
      case 'severity': labels.push('prioridad del sistema'); break
      case 'due': labels.push('fecha de vencimiento'); break
      case 'value': labels.push('valor en USD'); break
      case 'restricted-value': labels.push('valor por clasificación restringida'); break
      case 'space': labels.push('espacio'); break
    }
  }
  return labels
}

/**
 * Whether a persisted adjustment is a usable 1..10 value with a version.
 * @param adjustment - candidate stored on the item.
 * @returns the adjustment when valid, otherwise null.
 */
export function normaliseAdjustment(
  adjustment: BoardPriorityAdjustment | null | undefined,
): BoardPriorityAdjustment | null {
  if (adjustment === null || adjustment === undefined) return null
  if (!Number.isInteger(adjustment.value)) return null
  if (adjustment.value < PRIORITY_MIN || adjustment.value > PRIORITY_MAX) return null
  if (!Number.isInteger(adjustment.version) || adjustment.version < 1) return null
  return adjustment
}

/**
 * Why an item refuses a human adjustment right now.
 * @param item - item fields the block reads.
 * @returns `archived`, `suspended`, or null when the scale may open.
 */
export function priorityBlockOf(item: BoardPriorityFields): BoardPriorityBlock | null {
  if (typeof item.archivedAt === 'string' && item.archivedAt.length > 0) return 'archived'
  if (item.state === 'SUSPENDIDO') return 'suspended'
  return null
}

/**
 * The full priority reading of one item: the system value with its evidence,
 * the adjustment stored apart, the effective value, and the block.
 * @param item - item fields the reading needs.
 * @param now - epoch milliseconds the score is computed at.
 * @returns the score the card and the scale render.
 */
export function priorityOf(item: BoardPriorityFields, now: number = Date.now()): BoardPriorityScore {
  const system = systemPriorityOf(item, now)
  const adjustment = normaliseAdjustment(item.priorityAdjustment)
  return {
    system: system.value,
    reason: system.reason,
    base: system.base,
    coverage: system.coverage,
    adjustment,
    effective: adjustment !== null ? adjustment.value : system.value,
    blocked: priorityBlockOf(item),
  }
}

/**
 * Compare two items by effective priority descending, then by the canonical
 * tiebreakers. An item without a score sorts after every scored item so a new
 * arrival never lands in the middle of a declared order.
 * @param left - first item.
 * @param right - second item.
 * @param now - epoch milliseconds both scores are computed at.
 * @returns negative when `left` sorts first, positive when `right` does.
 */
export function compareBoardPriority(
  left: BoardPriorityFields,
  right: BoardPriorityFields,
  now: number = Date.now(),
): number {
  const leftValue = priorityOf(left, now).effective
  const rightValue = priorityOf(right, now).effective
  if (leftValue !== rightValue) {
    if (leftValue === null) return 1
    if (rightValue === null) return -1
    return rightValue - leftValue
  }
  return compareBoardTiebreak(left, right)
}

/**
 * Order items by effective priority and declare whether the order is complete.
 * @param items - items in any input order.
 * @param now - epoch milliseconds the scores are computed at.
 * @returns the ordered items, whether every item has a score, and the unscored ids in canonical order.
 */
export function orderBoardByPriority<T extends BoardPriorityFields>(
  items: readonly T[],
  now: number = Date.now(),
): {
  readonly ordered: T[]
  readonly complete: boolean
  readonly unscored: readonly string[]
} {
  const ordered = [...items].sort((left, right) => compareBoardPriority(left, right, now))
  const unscored = ordered.filter(item => priorityOf(item, now).effective === null).map(item => item.id)
  return { ordered, complete: unscored.length === 0, unscored }
}

/**
 * Fingerprint one item for the visit snapshot.
 * @param item - item fields the snapshot reads.
 * @param now - epoch milliseconds the priority is computed at.
 * @returns the id, its effective priority, and its persisted state.
 */
export function visitItemOf(item: BoardPriorityFields, now: number = Date.now()): BoardVisitItem {
  return {
    id: item.id,
    priority: priorityOf(item, now).effective,
    state: item.state ?? '',
    spaceId: item.spaceId,
  }
}

/**
 * Snapshot the items one owner can see right now.
 * @param ownerId - owner the visit belongs to.
 * @param companyId - company scope at the visit.
 * @param items - visible items.
 * @param at - ISO-8601 instant of the visit.
 * @param now - epoch milliseconds the priorities are computed at.
 * @returns the durable snapshot.
 */
export function visitSnapshotOf(
  ownerId: string,
  companyId: string | null,
  items: readonly BoardPriorityFields[],
  at: string,
  now: number = Date.now(),
): BoardVisitSnapshot {
  return { ownerId, companyId, at, items: items.map(item => visitItemOf(item, now)) }
}

/**
 * Storage key of one visit: owner and company, so two companies never share a
 * comparison.
 * @param ownerId - owner the visit belongs to.
 * @param companyId - company scope, or null.
 * @returns the table key.
 */
export function visitKeyOf(ownerId: string, companyId: string | null | undefined): string {
  return `${ownerId}\u0000${companyId ?? 'sin-empresa'}`
}

/**
 * Whether one item of the previous visit is resolved at the source: it left the
 * list, or it reached a terminal state, or it was archived.
 * @param current - the item now, or undefined when it left the list.
 * @returns true when the work no longer waits for a decision.
 */
function isResolved(current: BoardPriorityFields | undefined): boolean {
  if (current === undefined) return true
  if (RESOLVED_STATES.has(current.state ?? '')) return true
  return typeof current.archivedAt === 'string' && current.archivedAt.length > 0
}

/**
 * Compare the current Mesa with the previous visit. Three lists come back: items
 * that did not exist before, items resolved at the source, and items whose
 * effective priority changed. Without a previous visit the comparison is
 * incomplete and the caller must say so instead of showing zeros.
 *
 * `visibleSpaceIds` filters both sides when the caller passes it, so an item of
 * a Space the reader cannot open never reaches a list even if a stale snapshot
 * holds its id.
 * @param previous - the stored visit, or null when there is none.
 * @param current - items the reader can see now.
 * @param options - visible Spaces and the instant the comparison is computed at.
 * @returns the three id lists and their counts.
 */
export function sinceLastVisit(
  previous: BoardVisitSnapshot | null,
  current: readonly BoardPriorityFields[],
  options: {
    readonly visibleSpaceIds?: ReadonlySet<string> | undefined
    readonly now?: number | undefined
  } = {},
): BoardSinceLastVisit {
  if (previous === null) {
    return {
      at: null,
      complete: false,
      newIds: [],
      resolvedIds: [],
      priorityChangedIds: [],
      counts: null,
    }
  }
  const now = options.now ?? Date.now()
  const visible = (spaceId: string | null): boolean => options.visibleSpaceIds === undefined
    || spaceId === null
    || options.visibleSpaceIds.has(spaceId)
  const currentVisible = current.filter(item => visible(item.spaceId))
  const currentById = new Map(currentVisible.map(item => [item.id, item]))
  const previousVisible = previous.items.filter(item => visible(item.spaceId))
  const previousById = new Map(previousVisible.map(item => [item.id, item]))
  const newIds: string[] = []
  const resolvedIds: string[] = []
  const priorityChangedIds: string[] = []
  for (const item of currentVisible) {
    const before = previousById.get(item.id)
    if (before === undefined) {
      newIds.push(item.id)
      continue
    }
    if (before.priority !== priorityOf(item, now).effective) priorityChangedIds.push(item.id)
  }
  for (const before of previousVisible) {
    if (isResolved(currentById.get(before.id))) resolvedIds.push(before.id)
  }
  return {
    at: previous.at,
    complete: true,
    newIds,
    resolvedIds,
    priorityChangedIds,
    counts: {
      new: newIds.length,
      resolved: resolvedIds.length,
      priority: priorityChangedIds.length,
    },
  }
}

/**
 * The ids one visit list shows.
 * @param comparison - the comparison against the previous visit.
 * @param kind - which of the three lists to open.
 * @returns the ids of that list.
 */
export function visitListIds(comparison: BoardSinceLastVisit, kind: BoardVisitKind): readonly string[] {
  switch (kind) {
    case 'new': return comparison.newIds
    case 'resolved': return comparison.resolvedIds
    case 'priority': return comparison.priorityChangedIds
  }
}
