/**
 * Creating one order or one Space from an entry, once (F27).
 *
 * An entry is a mail thread with a stable reference, a notice, or a manual
 * title the person typed. The gesture identity is derived from what the source
 * actually carries, stored before the write, and read back before a retry: a
 * double submit answers the item the first submit created instead of a second
 * one. A source without a reference does not invent one; the item records the
 * origin it has, and its `sourceRef` stays empty.
 *
 * Creating a Space from a mail writes the title and nothing else: no document,
 * no inherited context, and no permission is activated by reading the message.
 * Those decisions belong to their own surfaces.
 * @module @deepseek-ai/dsh-faberloom-board/create-from-entry
 */

import { createHash } from 'node:crypto'
import type { BoardEntryOrigin, FaberLoomBoardItem } from './types.ts'

/** Artifact type a create-from-entry order carries. */
export const ENTRY_ORDER_ARTIFACT_TYPE = 'tarea'

/** Where the entry came from, as the caller names it. */
export type EntrySourceInput =
  | {
    /** A mail thread; `threadId` is the stable reference of the message. */
    readonly kind: 'mail'
    /** Stable thread reference the source really has, when it has one. */
    readonly threadId?: string
    /** Subject the row shows, when the caller read one. */
    readonly subject?: string
  }
  | {
    /** A notice; `noticeId` is its stable reference. */
    readonly kind: 'notice'
    /** Stable notice reference the source really has, when it has one. */
    readonly noticeId?: string
    /** Title the row shows, when the notice carries one. */
    readonly title?: string
  }
  | {
    /** A manual entry the person typed; it has no reference at all. */
    readonly kind: 'manual'
    /** What the person wrote. */
    readonly title?: string
  }

/** What the entry becomes. */
export type EntryTargetInput =
  | {
    /** One board order. */
    readonly kind: 'order'
    /** Title to use when the source names none. */
    readonly title?: string
    /** Space the order joins, when the caller already chose one. */
    readonly spaceId?: string
    /** Account/client reference the order declares. */
    readonly accountRef?: string
    /** Short summary; the source title when absent. */
    readonly summary?: string
  }
  | {
    /** One Space. */
    readonly kind: 'space'
    /** Title to use when the source names none. */
    readonly title?: string
    /** Parent the Space joins, when the caller named one. */
    readonly parentId?: string
  }

/** Input of `createFromEntry`. */
export interface CreateFromEntryInput {
  /** Source the entry came from. */
  readonly source: EntrySourceInput
  /** What to create. */
  readonly target: EntryTargetInput
  /**
   * Identity the panel already carries for this submit. When present it is the
   * gesture identity; when absent, the source reference is, and a source without
   * one falls back to its own title instead of a minted reference.
   */
  readonly gestureId?: string
}

/** The source after normalisation: what it has, never what it lacks. */
export interface EntrySource {
  /** Source kind. */
  readonly kind: 'mail' | 'notice' | 'manual'
  /** Stable reference the source carries, or null. */
  readonly ref: string | null
  /** Title the item shows. */
  readonly title: string
  /** Evidence reference the item records. */
  readonly evidence: string
}

/** What one create-from-entry gesture produced. */
export interface BoardEntryResult {
  /** Origin recorded on the item, or the one the Space was created from. */
  readonly origin: BoardEntryOrigin
  /** Gesture identity the server stored before writing. */
  readonly gestureId: string
  /** True only when this call wrote the item or the Space. */
  readonly created: boolean
  /** The order, or null when the target was a Space. */
  readonly item: FaberLoomBoardItem | null
  /** The Space, or null when the target was an order without one. */
  readonly spaceId: string | null
}

/**
 * Read the source as it is. A mail or a notice without a reference keeps
 * `ref: null` and records its title as evidence; a manual entry has no
 * reference at all, because typing a title is not one.
 * @param input - the caller's source and target.
 * @returns the normalised source.
 * @throws {Error} `ENTRY_SOURCE_MISSING` when neither a reference nor a title exists.
 */
export function entrySourceOf(input: CreateFromEntryInput): EntrySource {
  const targetTitle = input.target.title?.trim() ?? ''
  if (input.source.kind === 'manual') {
    const title = input.source.title?.trim() || targetTitle
    if (title.length === 0) {
      throw new Error('faberloom: ENTRY_SOURCE_MISSING — a manual entry needs a title')
    }
    return { kind: 'manual', ref: null, title, evidence: `manual:${title}` }
  }
  const reference = (input.source.kind === 'mail' ? input.source.threadId : input.source.noticeId)?.trim() ?? ''
  const ref = reference.length === 0 ? null : reference
  const label = (input.source.kind === 'mail' ? input.source.subject : input.source.title)?.trim() ?? ''
  const fallback = ref === null ? '' : `${input.source.kind === 'mail' ? 'Correo' : 'Aviso'} ${ref}`
  const title = label.length > 0 ? label : targetTitle.length > 0 ? targetTitle : fallback
  if (title.length === 0) {
    throw new Error('faberloom: ENTRY_SOURCE_MISSING — the entry needs a reference or a title')
  }
  return {
    kind: input.source.kind,
    ref,
    title,
    evidence: ref === null ? `${input.source.kind}:${title}` : `${input.source.kind}:${ref}`,
  }
}

/**
 * The identity of one create gesture: actor, target kind, and the source's own
 * identity. An explicit gesture id wins; then the source reference; then the
 * source title, which is what a reference-less entry actually has. No reference
 * is minted from a subject, a timestamp, or a counter.
 * @param actorId - identity making the gesture.
 * @param targetKind - `order` or `space`.
 * @param source - the normalised source.
 * @param explicit - gesture id the panel already carries, when it does.
 * @returns the hex gesture identity.
 */
export function entryGestureKey(
  actorId: string,
  targetKind: 'order' | 'space',
  source: EntrySource,
  explicit?: string,
): string {
  const named = explicit?.trim() ?? ''
  const identity = named.length > 0
    ? `gesture:${named}`
    : source.ref !== null ? `${source.kind}:${source.ref}` : `${source.kind}:titulo:${source.title}`
  return createHash('sha256').update([actorId, targetKind, identity].join('\u0000')).digest('hex')
}

/**
 * The origin one item records: the kind, the reference it has, and the gesture
 * that created it.
 * @param source - the normalised source.
 * @param gestureId - the stored gesture identity.
 * @returns the origin.
 */
export function entryOriginOf(source: EntrySource, gestureId: string): BoardEntryOrigin {
  return { kind: source.kind, ref: source.ref, gestureId }
}

/**
 * Storage key of one gesture row: the tenant and the gesture identity.
 * @param companyId - tenant the gesture belongs to, or null.
 * @param gestureId - the stored gesture identity.
 * @returns the row key.
 */
export function entryGestureRowKey(companyId: string | null, gestureId: string): string {
  return `${companyId ?? 'sin-empresa'}\u0000${gestureId}`
}
