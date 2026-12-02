/**
 * Reviewing several items together, one decision per row (F09).
 *
 * The model lists the selected items with their own state: `blocked` when the
 * approve path would refuse, `warning` when a doubt needs an explicit
 * confirmation, `pending-verification` when no human has confirmed the
 * severity, and `ready` otherwise. Each row carries its own allow/skip decision
 * and the versions the decision has to name.
 *
 * There is no aggregate decision anywhere in this module: no `approveAll`, no
 * "approve the selection". A decision always names one item and reuses the
 * board's single approval, so a blocked row cannot be approved and a warning is
 * confirmed row by row. Skipping records a result and leaves the item alone.
 * @module @deepseek-ai/dsh-faberloom-board/review-together
 */

import type { BoardState, FaberLoomBoardItem } from './types.ts'

/** Title the view and the model share. */
export const REVIEW_TOGETHER_TITLE = 'Revisar juntos'

/** The line that states the absence of a batch approval (F09). */
export const REVIEW_TOGETHER_NOTE = 'Resultado por fila, sin Aprobar todo'

/** Why one row accepts no decision. */
export type ReviewBlockCode =
  | 'ROW_NOT_VISIBLE'
  | 'ROW_SUSPENDED'
  | 'ROW_ITERATING'
  | 'ROW_EFFECT_UNKNOWN'
  | 'ROW_NOT_WAITING'
  | 'ROW_ALREADY_APPROVED'
  | 'ROW_CLOSED'
  | 'ROW_CANDIDATE'
  | 'ROW_STALE'
  | 'SEVERITY_REQUIRED'

/** The visible block of one row. */
export interface ReviewBlock {
  /** Stable reason code. */
  readonly code: ReviewBlockCode
  /** The row keeps its place with the lock icon. */
  readonly lock: true
  /** Spanish line the row shows without a click. */
  readonly reason: string
}

/** The doubt one row must be told to confirm before it may be approved. */
export interface ReviewWarning {
  /** Where the warning came from: the item's open doubt. */
  readonly code: 'DOUBT'
  /** The doubt, as the item records it. */
  readonly text: string
  /** The checkbox the person ticks for this row alone. */
  readonly confirmation: string
}

/** The row states the model distinguishes. */
export type ReviewRowState = 'blocked' | 'warning' | 'pending-verification' | 'ready'

/** Which way one row may go right now. */
export type ReviewRowDecision = 'allow' | 'skip'

/** The versions one approval has to name, read when the row was built. */
export interface ReviewRowExpectation {
  /** Row version the server held. */
  readonly rowVersion: number
  /** Artifact version the server held. */
  readonly artifactVersion: number
  /** Artifact hash the server held, or null. */
  readonly artifactHash: string | null
}

/** One row of the together review. */
export interface ReviewTogetherRow {
  /** Item id. */
  readonly id: string
  /** Title the row shows, or the id when the item could not be read. */
  readonly title: string
  /** The row's own state. */
  readonly state: ReviewRowState
  /** Why the row is blocked, or null. */
  readonly block: ReviewBlock | null
  /** The doubt the row must confirm, or null. */
  readonly warning: ReviewWarning | null
  /** What the row allows: a blocked row only skips. */
  readonly decision: ReviewRowDecision
  /** What an approval of this row has to name, or null when the row is blocked. */
  readonly expected: ReviewRowExpectation | null
  /** Gestures this row costs: one to decide, plus one to confirm a warning. */
  readonly gestures: number
}

/** The summary the list keeps fixed above the rows. */
export interface ReviewTogetherSummary {
  /** Rows already approved before this review. */
  readonly approved: number
  /** Rows whose severity no human confirmed. */
  readonly pending: number
  /** Rows waiting for a decision, with or without a warning. */
  readonly toReview: number
  /** Rows that accept no decision. */
  readonly blocked: number
}

/** The model the view renders. */
export interface ReviewTogetherModel {
  /** View title. */
  readonly title: string
  /** The line that says each row decides. */
  readonly note: string
  /** Counts per state. */
  readonly summary: ReviewTogetherSummary
  /** One row per requested id, in request order. */
  readonly rows: readonly ReviewTogetherRow[]
  /** Gestures the whole review costs. */
  readonly gestures: number
}

/** The item fields the row rules read. */
export interface ReviewItemView {  /** Item id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** State the item reads as, including a derived `SUSPENDIDO`. */
  readonly state: BoardState
  /** Severity, or null while unclassified. */
  readonly severity: string | null
  /** Who assigned the severity, or null. */
  readonly severitySource: string | null
  /** Questions the classifier or the review pass left open. */
  readonly doubts: readonly string[]
  /** Whether a candidate is waiting for a choice. */
  readonly pendingCandidate: boolean
  /** Whether the item changed after its approval. */
  readonly stale: boolean
  /** Optimistic row token. */
  readonly rowVersion: number
  /** Artifact version. */
  readonly version: number
  /** Artifact hash, or null. */
  readonly artifactHash: string | null
  /** Owner the actor must match to decide, read for the blocked reason only. */
  readonly ownerId: string
}

/** A skip already recorded for one row. */
export interface ReviewSkipRecord {
  /** ISO-8601 instant of the skip. */
  readonly at: string
}

/**
 * The block one row carries, or null when the approve path would accept it.
 * Precedence follows the single approval: the state first, then the pending
 * candidate, the stale mark, and the severity, because that is the order in
 * which `approve` refuses them.
 * @param item - the item as stored.
 * @returns the block, or null.
 */
export function reviewBlockOf(item: ReviewItemView): ReviewBlock | null {
  if (item.state === 'SUSPENDIDO') {
    return { code: 'ROW_SUSPENDED', lock: true, reason: 'El pedido está suspendido; no se aprueba.' }
  }
  if (item.state === 'ITERANDO') {
    return { code: 'ROW_ITERATING', lock: true, reason: 'Hay una corrida en curso sobre el pedido.' }
  }
  if (item.state === 'DESCONOCIDO') {
    return { code: 'ROW_EFFECT_UNKNOWN', lock: true, reason: 'El efecto del pedido quedó incierto; primero se aclara.' }
  }
  if (item.state === 'APROBADO') {
    return { code: 'ROW_ALREADY_APPROVED', lock: true, reason: 'El pedido ya está aprobado.' }
  }
  if (item.state === 'EJECUTADO' || item.state === 'DESCARTADO' || item.state === 'SUSTITUIDO') {
    return { code: 'ROW_CLOSED', lock: true, reason: 'El pedido está cerrado; no se aprueba otra vez.' }
  }
  if (item.state !== 'PENDIENTE_CRITERIO') {
    return { code: 'ROW_NOT_WAITING', lock: true, reason: 'El pedido no está esperando una decisión.' }
  }
  if (item.pendingCandidate) {
    return { code: 'ROW_CANDIDATE', lock: true, reason: 'Hay una versión nueva pendiente de elegir.' }
  }
  if (item.stale) {
    return { code: 'ROW_STALE', lock: true, reason: 'El pedido cambió después de la revisión.' }
  }
  if (item.severity === null) {
    return { code: 'SEVERITY_REQUIRED', lock: true, reason: 'Falta confirmar la prioridad.' }
  }
  return null
}

/**
 * The warning one row carries: the first open doubt, which the person answers
 * with a checkbox of that row. A doubt is the board's channel for what a machine
 * could not settle, so it is the text the row shows.
 * @param item - the item as stored.
 * @returns the warning, or null when the row carries none.
 */
export function reviewWarningOf(item: ReviewItemView): ReviewWarning | null {
  const text = item.doubts.map(doubt => doubt.trim()).find(doubt => doubt.length > 0)
  if (text === undefined) return null
  return { code: 'DOUBT', text, confirmation: `Confirmo: ${text}` }
}

/**
 * Build one row. A blocked row reports `skip` because it accepts no approval; a
 * row with a warning reports `allow` and costs one more gesture for the
 * confirmation. A row already skipped keeps its state and reports `skip`, so the
 * person sees the skip they made without the item having moved.
 * @param id - the id the caller requested, used when the item cannot be read.
 * @param item - the item as stored, or null when the actor may not read it.
 * @param skipped - the skip already recorded for this row, when there is one.
 * @returns the row.
 */
export function reviewRowOf(
  id: string,
  item: ReviewItemView | null,
  skipped?: ReviewSkipRecord,
): ReviewTogetherRow {
  if (item === null) {
    return {
      id,
      title: id,
      state: 'blocked',
      block: { code: 'ROW_NOT_VISIBLE', lock: true, reason: 'El pedido no está entre los que podés revisar.' },
      warning: null,
      decision: 'skip',
      expected: null,
      gestures: 1,
    }
  }
  const block = reviewBlockOf(item)
  if (block !== null) {
    return {
      id: item.id,
      title: item.title,
      state: 'blocked',
      block,
      warning: null,
      decision: 'skip',
      expected: null,
      gestures: 1,
    }
  }
  const warning = reviewWarningOf(item)
  const state: ReviewRowState = warning !== null
    ? 'warning'
    : item.severitySource === 'HUMAN' ? 'ready' : 'pending-verification'
  return {
    id: item.id,
    title: item.title,
    state,
    block: null,
    warning,
    decision: skipped === undefined ? 'allow' : 'skip',
    expected: { rowVersion: item.rowVersion, artifactVersion: item.version, artifactHash: item.artifactHash },
    gestures: warning !== null ? 2 : 1,
  }
}

/**
 * Build the row the actor may read but not decide. It keeps its title and its
 * place, and reports `skip` because it accepts no approval from this actor.
 * @param id - item id.
 * @param title - title the row shows.
 * @param reason - why this actor cannot decide it.
 * @returns the row.
 */
export function reviewRefusedRow(id: string, title: string, reason: string): ReviewTogetherRow {
  return {
    id,
    title,
    state: 'blocked',
    block: { code: 'ROW_NOT_VISIBLE', lock: true, reason },
    warning: null,
    decision: 'skip',
    expected: null,
    gestures: 1,
  }
}

/**
 * Build the review model from the rows. The summary counts what the list keeps
 * fixed above the table; a skipped row still counts as waiting for a decision,
 * because the item did not move.
 * @param rows - the rows, in request order.
 * @returns the model.
 */
export function reviewTogetherModelOf(rows: readonly ReviewTogetherRow[]): ReviewTogetherModel {
  const summary: { approved: number; pending: number; toReview: number; blocked: number } = {
    approved: 0,
    pending: 0,
    toReview: 0,
    blocked: 0,
  }
  for (const row of rows) {
    if (row.state === 'blocked') {
      if (row.block?.code === 'ROW_ALREADY_APPROVED') summary.approved += 1
      else summary.blocked += 1
      continue
    }
    if (row.state === 'pending-verification') summary.pending += 1
    summary.toReview += 1
  }
  return {
    title: REVIEW_TOGETHER_TITLE,
    note: REVIEW_TOGETHER_NOTE,
    summary,
    rows: [...rows],
    gestures: rows.reduce((total, row) => total + row.gestures, 0),
  }
}

/**
 * What the person decided for one row.
 *
 * There is no variant that decides several rows: an approval names one item and
 * reuses the board's single approval, and a skip names one item too.
 */
export interface ReviewDecisionInput {
  /** Approve the row, or skip it. */
  readonly decision: 'approve' | 'skip'
  /**
   * Whether the person confirmed this row's warning. A row with a warning is
   * refused with `REVIEW_WARNING_UNCONFIRMED` until this is true.
   */
  readonly confirmWarning?: boolean | undefined
  /** Optional note a skip records. */
  readonly reason?: string | undefined
}

/** What one row decision produced. */
export interface ReviewDecisionResult {
  /** Item the decision named. */
  readonly id: string
  /** What the decision did. */
  readonly decision: 'approved' | 'skipped'
  /** The item after the decision; unchanged by a skip. */
  readonly item: FaberLoomBoardItem
  /** ISO-8601 instant the decision was recorded. */
  readonly recordedAt: string
  /** Whether the row's warning was confirmed. */
  readonly warningConfirmed: boolean
}

/**
 * The item view the row rules read, from a projected item.
 * @param item - the item a reader opened.
 * @returns the fields the rules need.
 */
export function reviewItemViewOf(item: FaberLoomBoardItem): ReviewItemView {
  return {
    id: item.id,
    title: item.title,
    state: item.state,
    severity: item.severity,
    severitySource: item.severitySource,
    doubts: item.doubts,
    pendingCandidate: item.pendingCandidate !== null,
    stale: item.stale,
    rowVersion: item.rowVersion,
    version: item.version,
    artifactHash: item.artifactHash,
    ownerId: item.ownerId,
  }
}
