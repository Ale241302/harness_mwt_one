/**
 * The F01 approval read model as the view exposes it over the remote boundary.
 * The rule lives in the board, the operation that approves; this module owns the
 * transport types so the generated client has one public subpath for them.
 * @module @deepseek-ai/dsh-faberloom-view/approval
 */

import {
  APPROVAL_EFFECTS_KEY as BOARD_EFFECTS_KEY,
  DECISION_READS_KEY as BOARD_READS_KEY,
  approvalFingerprint as boardFingerprint,
  buildApprovalPreview as boardPreview,
  effectsOf as boardEffects,
  readsOf as boardReads,
} from '@deepseek-ai/dsh-faberloom-board'

export { approvalItemOf } from '@deepseek-ai/dsh-faberloom-board'

/** Reserved content key holding the piece's planned effects. */
export const APPROVAL_EFFECTS_KEY = BOARD_EFFECTS_KEY
/** Reserved content key holding the reads that fed or contextualized the piece. */
export const DECISION_READS_KEY = BOARD_READS_KEY

/** One effect the piece will produce when approved. */
export interface ApprovalEffect {
  /** Stable effect id inside the piece. */
  readonly id: string
  /** Effect family. */
  readonly kind: string
  /** Human-facing label. */
  readonly label: string
  /** Who receives the effect. */
  readonly recipient: string
  /** Whether the effect can be undone. */
  readonly reversible: boolean
  /** What stays written after the effect. */
  readonly written: string
}

/** One read the piece used to reach its decision. */
export interface DecisionRead {
  /** Stable read id inside the piece. */
  readonly id: string
  /** Human-facing label. */
  readonly label: string
  /** `feeds` blocks approval when it failed; `context` only shows the error. */
  readonly role: 'feeds' | 'context' | 'invalid'
  /** Observed result. */
  readonly status: 'ok' | 'failed' | 'invalid'
  /** System or source the read came from. */
  readonly system: string
  /** ISO-8601 instant of the read. */
  readonly at: string
  /** Failure detail, or the empty string. */
  readonly detail: string
}

/** The board item fields the preview reads. */
export interface ApprovalItem {
  /** Board item id. */
  readonly id: string
  /** Persisted state. */
  readonly state: string
  /** Artifact version. */
  readonly version: number
  /** Artifact hash, or null. */
  readonly artifactHash: string | null
  /** Document reference of the reviewed revision, or null. */
  readonly documentRef: string | null
  /** Whether the board marked the item stale. */
  readonly stale: boolean
  /** Content of the reviewed revision. */
  readonly content: Readonly<Record<string, unknown>>
}

/** The minimum the approval surface renders and enforces. */
export interface ApprovalPreview {
  /** Board item id. */
  readonly itemId: string
  /** Visible stage. */
  readonly stage: string
  /** Artifact version the preview describes. */
  readonly version: number
  /** Artifact hash the board holds, or null. */
  readonly artifactHash: string | null
  /** Document reference the revision names, or null. */
  readonly documentRef: string | null
  /** Whether the board marked the item stale. */
  readonly stale: boolean
  /** Fingerprint over the artifact, its document, its effects, and its reads. */
  readonly fingerprint: string
  /** Whether the piece declared the F01 contract at all. */
  readonly declared: boolean
  /** Planned effects. */
  readonly effects: readonly ApprovalEffect[]
  /** Unique recipients. */
  readonly recipients: readonly string[]
  /** Whether every effect can be undone. */
  readonly reversible: boolean
  /** What stays written after the effects. */
  readonly written: readonly string[]
  /** Decision reads. */
  readonly reads: readonly DecisionRead[]
  /** Whether the surface may offer Approve. */
  readonly canApprove: boolean
  /** Why Approve is blocked, or null. */
  readonly blockReason: string | null
  /** Actions the person can take to unblock. */
  readonly exits: readonly string[]
}

/**
 * Parse the declared effects.
 * @param content - revision content.
 * @returns the effects.
 */
export function effectsOf(content: Readonly<Record<string, unknown>>): ApprovalEffect[] {
  return boardEffects(content) as ApprovalEffect[]
}

/**
 * Parse the declared reads.
 * @param content - revision content.
 * @returns the reads.
 */
export function readsOf(content: Readonly<Record<string, unknown>>): DecisionRead[] {
  return boardReads(content) as DecisionRead[]
}

/**
 * Compute the approval fingerprint.
 * @param artifactHash - artifact hash.
 * @param documentRef - document reference.
 * @param effects - declared effects.
 * @param reads - declared reads.
 * @returns the fingerprint.
 */
export function approvalFingerprint(
  artifactHash: string | null,
  documentRef: string | null,
  effects: readonly ApprovalEffect[],
  reads: readonly DecisionRead[],
): string {
  return boardFingerprint(artifactHash, documentRef, effects as never, reads as never)
}

/**
 * Build the approval preview.
 * @param item - the reviewed item.
 * @returns the minimum and its blockers.
 */
export function buildApprovalPreview(item: ApprovalItem): ApprovalPreview {
  return boardPreview(item as never) as ApprovalPreview
}
