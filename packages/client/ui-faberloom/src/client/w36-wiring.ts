/**
 * The wire between the three W3.6 surfaces and the Host projection: one
 * mapping per surface, so the panel names a field the projection really
 * returned and never fills a gap the server left.
 *
 * F05 reads the stored reminder and its confirmation from the item detail; F18
 * reads the space-less rows with the signals each destination serves; F09 reads
 * one row per selected item. None of them invents a value: a missing instant
 * stays null, a missing version stays empty, and a row that names no account
 * says so.
 */
import type {
  FaberLoomBoardDetail, FaberLoomReviewProjection, FaberLoomReviewRow, FaberLoomSpaceBatchResult,
  FaberLoomSpaceLessProjection, FaberLoomBoardReminder, FaberLoomSpaceBatchRequest, FaberLoomReviewDecision,
} from '@deepseek-ai/dsh-faberloom-view/types'
import type {
  ConfirmSpaceDestination, ConfirmSpaceResult, ConfirmSpaceRequest, ConfirmSpaceRow,
} from './v3/confirm-spaces.tsx'
import type { ReminderData, ReminderPreset, ReminderSave } from './v3/reminder-sheet.tsx'
import { reminderPresetInstant } from './v3/reminder-sheet.tsx'
import type { ReviewRow } from './v3/review-together.tsx'

/** One Remote answer as the generated client returns it. */
type BridgeResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } }

/**
 * The reminder sheet's data for one item (F05). The stored instant and its
 * confirmation come from the detail; a suspended item opens the sheet blocked
 * with the reason the locale owns, and no other state is invented.
 * @param detail - the item the panel just read.
 * @param preset - the row the card menu already chose, or null.
 * @param now - the instant the preset resolves against; the caller passes the same clock it showed.
 * @returns the sheet data.
 */
export function reminderDataOf(
  detail: FaberLoomBoardDetail,
  preset: ReminderPreset | null,
  now: Date = new Date(),
): ReminderData {
  const at = detail.reminderAt ?? null
  return {
    itemId: detail.id,
    title: detail.title,
    rowVersion: detail.rowVersion,
    reminder: at === null
      ? null
      : { at, confirmed: detail.reminderConfirmed === true },
    block: null,
    state: detail.state === 'SUSPENDIDO' ? 'suspended' : 'open',
    preset,
    presetAt: preset === 'tomorrow' || preset === 'three-days'
      ? reminderPresetInstant(preset, now)
      : null,
  }
}

/**
 * The confirmation list's rows (F18). A row names the signal the order
 * declares, or null when it names none, and the row version the batch names
 * back.
 * @param projection - the host read.
 * @returns the rows the list renders.
 */
export function confirmSpaceRowsOf(projection: FaberLoomSpaceLessProjection): readonly ConfirmSpaceRow[] {
  return projection.rows.map(row => ({
    id: row.id,
    title: row.title,
    signal: row.signal,
    proposedSpaceId: null,
    rowVersion: row.rowVersion,
  }))
}

/**
 * The destinations the confirmation list offers (F18). Only the signals the
 * Space really serves travel; a Space that declares none accepts any order.
 * @param projection - the host read.
 * @returns the destinations.
 */
export function confirmSpaceDestinationsOf(
  projection: FaberLoomSpaceLessProjection,
): readonly ConfirmSpaceDestination[] {
  return projection.destinations.map(destination => ({
    id: destination.id,
    title: destination.title,
    signals: [...destination.signals],
  }))
}

/**
 * The per-row answers of one batch (F18). A row the answer omits keeps no
 * result, so the list says "por verificar" instead of inventing an outcome.
 * @param batch - the host answer.
 * @returns one result per answered row.
 */
export function confirmSpaceResultsOf(batch: FaberLoomSpaceBatchResult): readonly ConfirmSpaceResult[] {
  return batch.rows.map(row => ({
    id: row.id,
    status: row.status,
    block: row.block === null ? null : { code: row.block.code, reason: row.block.reason },
    rowVersion: row.rowVersion,
  }))
}

/**
 * The together-review rows (F09). The projection already carries the row state,
 * its doubt, its versions, and where the order lives; this only drops the
 * fields the surface does not render.
 * @param projection - the host model.
 * @returns the rows the list renders.
 */
export function reviewRowsOf(projection: FaberLoomReviewProjection): readonly ReviewRow[] {
  return projection.rows.map((row: FaberLoomReviewRow) => ({
    id: row.id,
    title: row.title,
    where: row.where,
    state: row.state,
    block: row.block,
    warning: row.warning,
    decision: row.decision,
    expected: row.expected,
    version: row.version,
  }))
}

/**
 * The reminder write the sheet calls (F05). The answer keeps the committed
 * instant and version unchanged, so a value the server did not confirm never
 * paints green; a refusal rejects with the server's own message.
 * @param boardSetReminder - the Remote write.
 * @param itemId - the item the sheet is open on.
 * @param onWritten - called only after a committed write.
 * @returns the sheet's save action.
 */
export function reminderSaveOf(
  boardSetReminder: (
    itemId: string,
    at: string | null,
    expectedVersion: number,
  ) => Promise<BridgeResult<FaberLoomBoardReminder>>,
  itemId: string,
  onWritten?: () => void,
): (at: string | null, expectedVersion: number) => Promise<ReminderSave> {
  return async (at, expectedVersion) => {
    const result = await boardSetReminder(itemId, at, expectedVersion)
    if (!result.ok) throw new Error(result.error.message)
    onWritten?.()
    return { at: result.value.at, version: result.value.version }
  }
}

/**
 * The batch the confirmation list calls (F18). A failed batch rejects, so the
 * list leaves every sent row without an answer instead of claiming one.
 * @param boardAssignWorkspaceBatch - the Remote batch.
 * @param onWritten - called only after the batch answers.
 * @returns the list's apply action.
 */
export function spaceBatchApplyOf(
  boardAssignWorkspaceBatch: (
    rows: readonly FaberLoomSpaceBatchRequest[],
  ) => Promise<BridgeResult<FaberLoomSpaceBatchResult>>,
  onWritten?: () => void,
): (rows: readonly ConfirmSpaceRequest[]) => Promise<readonly ConfirmSpaceResult[]> {
  return async (rows) => {
    const result = await boardAssignWorkspaceBatch(rows)
    if (!result.ok) throw new Error(result.error.message)
    onWritten?.()
    return confirmSpaceResultsOf(result.value)
  }
}

/**
 * What one approval names: the row and artifact versions the list was built
 * from, and whether its warning was confirmed.
 */
export interface ReviewApproveInput {
  /** Versions the approval names. */
  readonly expected: {
    readonly rowVersion: number
    readonly artifactVersion: number
    readonly artifactHash: string | null
  }
  /** Whether the person confirmed this row's warning. */
  readonly confirmWarning: boolean
}

/**
 * The per-row decisions the review list calls (F09). Each action names one item;
 * there is no action that decides the selection.
 * @param boardDecideReviewRow - the Remote decision.
 * @param onWritten - called only after the board answered.
 * @returns the approve and skip actions.
 */
export function reviewDecisionActionsOf(
  boardDecideReviewRow: (
    id: string,
    input: { readonly decision: 'approve' | 'skip'; readonly confirmWarning?: boolean; readonly reason?: string },
  ) => Promise<BridgeResult<FaberLoomReviewDecision>>,
  onWritten?: () => void,
): {
  readonly approve: (id: string, input: ReviewApproveInput) => Promise<{ readonly version: string }>
  readonly skip: (id: string) => Promise<void>
} {
  return {
    approve: async (id, input) => {
      const result = await boardDecideReviewRow(id, { decision: 'approve', confirmWarning: input.confirmWarning })
      if (!result.ok) throw new Error(result.error.message)
      onWritten?.()
      return { version: result.value.version ?? '' }
    },
    skip: async (id) => {
      const result = await boardDecideReviewRow(id, { decision: 'skip' })
      if (!result.ok) throw new Error(result.error.message)
      onWritten?.()
    },
  }
}
