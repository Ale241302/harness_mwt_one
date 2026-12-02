/**
 * Assigning a Space to several items, one result per row (F18).
 *
 * The batch is a per-row operation, never a global boolean: each row reports
 * `applied`, `conflict`, `blocked`, `stale`, or `denied`, with the reason that
 * made it that. A row whose signal contradicts the destination Space is
 * blocked with the two signals named and is not applied; the rest continue. A
 * row the actor may not write is denied and stays outside every count, so an
 * aggregate never implies a row the person cannot see. Applying a row writes
 * the item's Space and nothing else: no rule, no source, and no future
 * assignment are created.
 * @module @deepseek-ai/dsh-faberloom-board/workspace-batch
 */

import type { BoardState, FaberLoomBoardItem } from './types.ts'

/** What happened to one requested row. */
export type WorkspaceBatchStatus = 'applied' | 'conflict' | 'blocked' | 'stale' | 'denied'

/** Why one row was not applied. */
export type WorkspaceBatchBlockCode =
  | 'SPACE_SIGNAL_CONFLICT'
  | 'ITEM_SUSPENDED'
  | 'ITEM_CLOSED'
  | 'ROW_STALE'
  | 'ROW_REFUSED'
  | 'ROW_NOT_VISIBLE'

/** The visible reason one row carries. */
export interface WorkspaceBatchBlock {
  /** Stable reason code. */
  readonly code: WorkspaceBatchBlockCode
  /** The row keeps its place with the lock icon. */
  readonly lock: true
  /** Spanish line the row shows without a click. */
  readonly reason: string
}

/** One Space source the signal check reads. */
export interface WorkspaceSpaceSource {
  /** Source kind; only `mwt-client` names the client a Space serves. */
  readonly kind: string
  /** Source id. */
  readonly id: string
}

/** One destination Space as the batch reads it. */
export interface WorkspaceSignalView {
  /** Commercial sources the Space declares. */
  readonly sources?: readonly WorkspaceSpaceSource[] | undefined
}

/** One requested row: the item, its destination, and the version the person saw. */
export interface WorkspaceBatchRequest {
  /** Item id. */
  readonly id: string
  /** Destination Space id. */
  readonly spaceId: string
  /** Row version the request was written against. */
  readonly expectedVersion: number
}

/** The item fields the per-row rules read. */
export interface WorkspaceRowView {
  /** Item id. */
  readonly id: string
  /** State the item reads as, including a derived `SUSPENDIDO`. */
  readonly state: BoardState
  /** Row version the server holds. */
  readonly rowVersion: number
  /** Row version the caller read. */
  readonly expectedVersion: number
  /** Account/client reference the item declares, or null. */
  readonly accountRef: string | null
}

/** What one row must do before anything is written. */
export type WorkspaceRowVerdict =
  | { readonly status: 'apply' }
  | { readonly status: 'stale'; readonly reason: string }
  | { readonly status: 'blocked'; readonly block: WorkspaceBatchBlock }
  | { readonly status: 'conflict'; readonly block: WorkspaceBatchBlock }

/** One result row. */
export interface WorkspaceBatchRow {
  /** Item the request named. */
  readonly id: string
  /** Destination Space the request named. */
  readonly spaceId: string
  /** What happened. */
  readonly status: WorkspaceBatchStatus
  /** The reason for anything but `applied`, or null. */
  readonly block: WorkspaceBatchBlock | null
  /** Item after the apply, or null when nothing was written. */
  readonly item: FaberLoomBoardItem | null
  /** Row version the server returned, or null when nothing was written. */
  readonly rowVersion: number | null
}

/**
 * The aggregate of one batch. Denied rows appear in `rows` and in no count:
 * a row the actor may not write is absent from the totals the panel shows.
 */
export interface WorkspaceBatchResult {
  /** One result per requested row, in request order. */
  readonly rows: readonly WorkspaceBatchRow[]
  /** Rows whose Space write committed. */
  readonly applied: number
  /** Rows blocked by a signal that contradicts the destination. */
  readonly conflicted: number
  /** Rows the server refused for a state it does not assign from. */
  readonly blocked: number
  /** Rows whose version moved before the write. */
  readonly stale: number
}

/** States a Space assignment never starts from. */
const CLOSED_STATES: readonly BoardState[] = ['APROBADO', 'EJECUTADO', 'DESCARTADO', 'SUSTITUIDO']

/**
 * The clients one destination Space serves, in declaration order.
 * @param space - the destination Space.
 * @returns the `mwt-client` source ids.
 */
export function spaceSignalsOf(space: WorkspaceSignalView): readonly string[] {
  return (space.sources ?? []).filter(source => source.kind === 'mwt-client').map(source => source.id)
}

/**
 * The contradiction between the signal an item carries and the one its
 * destination Space serves. A Space that declares no client accepts any item; a
 * Space that declares clients accepts only the item that names one of them, and
 * an item that names none is not a contradiction but a missing signal the
 * per-row ACCOUNT_MISMATCH refusal already covers.
 * @param accountRef - client the item declares, or null.
 * @param space - destination Space.
 * @returns the visible block, or null.
 */
export function spaceSignalConflictOf(
  accountRef: string | null,
  space: WorkspaceSignalView,
): WorkspaceBatchBlock | null {
  const served = spaceSignalsOf(space)
  if (served.length === 0) return null
  const declared = accountRef?.trim() ?? ''
  if (declared.length === 0 || served.includes(declared)) return null
  return {
    code: 'SPACE_SIGNAL_CONFLICT',
    lock: true,
    reason: `Señal contradictoria: el pedido llega con ${declared} y el espacio sirve ${served.join(', ')}.`,
  }
}

/**
 * Decide what one row may do before the batch writes anything. The version is
 * compared per row, so a row another gesture moved is reported stale instead of
 * overwriting it.
 * @param row - the item as stored and the version the caller read.
 * @param space - destination Space.
 * @returns apply, stale, blocked, or conflict.
 */
export function workspaceRowVerdictOf(row: WorkspaceRowView, space: WorkspaceSignalView): WorkspaceRowVerdict {
  if (row.rowVersion !== row.expectedVersion) {
    return { status: 'stale', reason: 'La fila cambió desde que se leyó.' }
  }
  if (row.state === 'SUSPENDIDO') {
    return {
      status: 'blocked',
      block: { code: 'ITEM_SUSPENDED', lock: true, reason: 'El pedido está suspendido; no se asigna a un espacio.' },
    }
  }
  if (CLOSED_STATES.includes(row.state)) {
    return {
      status: 'blocked',
      block: { code: 'ITEM_CLOSED', lock: true, reason: 'El pedido está cerrado; no se asigna a un espacio.' },
    }
  }
  const conflict = spaceSignalConflictOf(row.accountRef, space)
  if (conflict !== null) return { status: 'conflict', block: conflict }
  return { status: 'apply' }
}

/**
 * Build one result row that wrote nothing.
 * @param request - the requested row.
 * @param status - what happened.
 * @param block - the reason, or null for a stale row.
 * @returns the row.
 */
export function workspaceBatchRefusal(
  request: WorkspaceBatchRequest,
  status: Exclude<WorkspaceBatchStatus, 'applied'>,
  block: WorkspaceBatchBlock | null,
): WorkspaceBatchRow {
  return { id: request.id, spaceId: request.spaceId, status, block, item: null, rowVersion: null }
}

/**
 * Build the row the actor may not write. It is denied, carries no item, and is
 * left out of every count.
 * @param request - the requested row.
 * @param reason - why the row is invisible to this actor.
 * @returns the row.
 */
export function workspaceBatchDenial(request: WorkspaceBatchRequest, reason: string): WorkspaceBatchRow {
  return workspaceBatchRefusal(request, 'denied', { code: 'ROW_NOT_VISIBLE', lock: true, reason })
}

/**
 * Count one batch. Denied rows are in `rows` and in no total.
 * @param rows - the per-row results.
 * @returns the aggregate.
 */
export function workspaceBatchSummary(rows: readonly WorkspaceBatchRow[]): WorkspaceBatchResult {
  let applied = 0
  let conflicted = 0
  let blocked = 0
  let stale = 0
  for (const row of rows) {
    if (row.status === 'applied') applied += 1
    else if (row.status === 'conflict') conflicted += 1
    else if (row.status === 'blocked') blocked += 1
    else if (row.status === 'stale') stale += 1
  }
  return { rows: [...rows], applied, conflicted, blocked, stale }
}

/**
 * Map one refusal of the single-row command to the status the batch reports.
 * The single-row command is the enforcement point, so a code it raises is read
 * here instead of being turned into a global failure. An unlisted code is a
 * state the row does not assign from, so it reads as blocked.
 * @param code - stable `faberloom:` error code the command raised.
 * @returns the status for that row; never `applied`, because a raised command wrote nothing.
 */
export function workspaceBatchStatusOf(code: string): Exclude<WorkspaceBatchStatus, 'applied'> {
  if (code === 'STALE_ROW') return 'stale'
  if (code === 'ACCOUNT_MISMATCH' || code === 'DUPLICATE') return 'conflict'
  if (code === 'NO_ACCESS' || code === 'NOT_FOUND' || code === 'CROSS_TENANT_REFERENCE') return 'denied'
  return 'blocked'
}
