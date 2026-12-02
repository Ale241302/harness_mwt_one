/**
 * The remind-me-later write of one item (F05).
 *
 * A reminder is its own instant, stored in `reminderAt` beside `dueAt`: setting
 * one changes neither the deadline, the severity, the state, the Space, an
 * approval, nor an effect. A suspended or archived item cannot be remembered,
 * because the person would be told to return to something the Mesa already
 * stopped showing. The write returns the version the server committed, and a
 * projection only reports the reminder as confirmed when the stored instant
 * names that version; a value a client painted before the answer stays
 * unconfirmed.
 * @module @deepseek-ai/dsh-faberloom-board/reminder
 */

import type { BoardState } from './types.ts'

/** Audit command the reminder write records. */
export const REMINDER_COMMAND = 'set_reminder'

/** The item fields the reminder rules read. */
export interface ReminderItemView {
  /** State the item reads as, including a derived `SUSPENDIDO`. */
  readonly state: BoardState
  /** Instant the item was archived, or null while it is live. */
  readonly archivedAt: string | null
}

/** Why one item accepts no reminder. */
export interface ReminderBlock {
  /** Stable reason code the panel and the refusal share. */
  readonly code: 'REMINDER_BLOCKED'
  /** The item keeps its place with the lock icon. */
  readonly lock: true
  /** Spanish line the row shows without a click. */
  readonly reason: string
}

/** The stored reminder fields the projection reads. */
export interface ReminderRecordView {
  /** Reminder instant, or null while the item has none. */
  readonly reminderAt?: string | null | undefined
  /** Row version the server committed with the reminder, or null when none was confirmed. */
  readonly reminderWrittenVersion?: number | null | undefined
}

/** What a reader sees: the instant and whether the server confirmed it. */
export interface ReminderProjection {
  /** Reminder instant in ISO-8601 UTC, or null. */
  readonly at: string | null
  /** True only when the stored instant names the version the server wrote. */
  readonly confirmed: boolean
}

/** The structured detail one `set_reminder` event carries. */
export interface ReminderEventData {
  /** Instant stored before the write, or null. */
  readonly previous: string | null
  /** Instant the write stored, or null when it removed the reminder. */
  readonly reminderAt: string | null
  /** Identity that wrote it. */
  readonly by: string
  /** Whether the stored reminder names the version this write committed. */
  readonly confirmed: boolean
}

/**
 * Why one item accepts no reminder, or null when it does.
 * @param item - the state and archive mark of the item.
 * @returns the visible block, or null.
 */
export function reminderBlockOf(item: ReminderItemView): ReminderBlock | null {
  if (item.state === 'SUSPENDIDO') {
    return { code: 'REMINDER_BLOCKED', lock: true, reason: 'No se recuerda un pedido suspendido.' }
  }
  if (item.archivedAt !== null) {
    return { code: 'REMINDER_BLOCKED', lock: true, reason: 'No se recuerda un pedido archivado.' }
  }
  return null
}

/**
 * Normalise the instant a reminder stores. The board keeps one spelling of an
 * instant, so two clients that name the same moment compare equal, and a value
 * that is not a date is refused instead of stored as text.
 * @param at - ISO-8601 instant the caller chose.
 * @returns the same moment in ISO-8601 UTC.
 * @throws {Error} `REMINDER_INVALID` when the value is not a date.
 */
export function reminderInstantOf(at: string): string {
  const parsed = new Date(at)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('faberloom: REMINDER_INVALID — the reminder needs an ISO-8601 instant')
  }
  return parsed.toISOString()
}

/**
 * Project the stored reminder. A stored instant without the version that
 * committed it is "por confirmar": the item was written by another process, or
 * the value is the client's optimistic painting, and neither is a server
 * confirmation.
 * @param record - the stored reminder fields.
 * @returns the instant and its confirmation.
 */
export function reminderProjectionOf(record: ReminderRecordView): ReminderProjection {
  const at = record.reminderAt ?? null
  const written = record.reminderWrittenVersion ?? null
  return { at, confirmed: at !== null && written !== null }
}

/**
 * The audit detail of one reminder write: the previous value, the new one, the
 * actor, and whether the write confirmed it.
 * @param previous - instant stored before the write, or null.
 * @param reminderAt - instant the write stored, or null when it removed it.
 * @param by - identity that wrote it.
 * @param writtenVersion - row version the commit produced.
 * @returns the event detail.
 */
export function reminderEventDataOf(
  previous: string | null,
  reminderAt: string | null,
  by: string,
  writtenVersion: number,
): ReminderEventData {
  return { previous, reminderAt, by, confirmed: reminderAt !== null && writtenVersion > 0 }
}
