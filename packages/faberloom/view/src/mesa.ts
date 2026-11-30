/**
 * The Mesa read model: one card per work, scoped to the Spaces the reader can
 * open. The board keeps every item it filed and can hold two rows for the same
 * work after a retry or a re-import; the panel must show neither both cards nor
 * a card the reader cannot open (W1.6).
 */
import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'

/** One Mesa card: the item that represents the work and whether its Space is confirmed. */
export interface MesaCard {
  /** The newest live item of this work. */
  readonly item: FaberLoomBoardItem
  /** True when the item carries no Space, so the panel asks «por confirmar». */
  readonly spacePending: boolean
}

/**
 * A non-empty string value, or null for anything else. A row that arrived from
 * another host may omit a field this host's type declares, so the read model
 * narrows instead of trusting the shape.
 * @param value - the value to read.
 * @returns the text, or null when the value carries none.
 */
function textOf(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

/**
 * What identifies the work behind one item: the business key it shares with its
 * duplicates, the idempotency key of the run step that filed it, or the item
 * itself when it carries neither.
 * @param item - one board row.
 * @returns the grouping key.
 */
function workKeyOf(item: FaberLoomBoardItem): string {
  const business = textOf(item.businessKey)
  const space = textOf(item.spaceId) ?? ''
  const company = textOf(item.companyId) ?? ''
  // A business key is unique per company; the Space and the company are part of
  // the identity, so two companies or two Spaces never collapse into one card.
  if (business !== null) return `business\u0000${company}\u0000${space}\u0000${business}`
  const idempotency = textOf(item.idempotencyKey)
  if (idempotency !== null) return `idempotency\u0000${company}\u0000${space}\u0000${idempotency}`
  return `item\u0000${String(item.id)}`
}

/**
 * Whether the first row is the newer copy of the same work: the latest filing
 * wins, then the latest mutation, then the higher id, so two hosts pick the same
 * card from the same rows.
 * @param candidate - row being considered.
 * @param current - row currently representing the work.
 * @returns true when the candidate replaces the current row.
 */
function isNewer(candidate: FaberLoomBoardItem, current: FaberLoomBoardItem): boolean {
  if (candidate.createdAt !== current.createdAt) return candidate.createdAt > current.createdAt
  if (candidate.updatedAt !== current.updatedAt) return candidate.updatedAt > current.updatedAt
  return String(candidate.id) > String(current.id)
}

/**
 * Whether the row left the Mesa. Only a recorded archive instant counts: a row
 * written before the field existed carries none and stays live.
 * @param item - one board row.
 * @returns true when the row is archived.
 */
function isArchived(item: FaberLoomBoardItem): boolean {
  return typeof item.archivedAt === 'string' && item.archivedAt.length > 0
}

/**
 * Whether the item still needs its Space confirmed. A row without a Space — or
 * one whose Space field did not survive the wire — reads as pending.
 * @param item - one board row.
 * @returns true when the panel asks «por confirmar».
 */
export function spacePendingOf(item: FaberLoomBoardItem): boolean {
  return textOf(item.spaceId) === null
}

/**
 * Build the Mesa cards for one reader.
 *
 * A card represents one work: rows sharing a business key, or failing that an
 * idempotency key, collapse to the newest live row. An archived row never
 * represents work — it waits in the recovery list — and a row whose Space is not
 * among the reader's Spaces does not travel at all. A row without a Space stays,
 * marked so the panel can ask which Space the work belongs to. The result keeps
 * the caller's order, which is the board's queue order.
 * @param items - the rows the board returned for this reader.
 * @param visibleSpaceIds - Spaces this reader can open.
 * @returns one card per work, in the caller's order.
 */
export function mesaCards(
  items: readonly FaberLoomBoardItem[],
  visibleSpaceIds: ReadonlySet<string>,
): readonly MesaCard[] {
  const winners = new Map<string, FaberLoomBoardItem>()
  for (const item of items) {
    if (isArchived(item)) continue
    const spaceId = textOf(item.spaceId)
    if (spaceId !== null && !visibleSpaceIds.has(spaceId)) continue
    const key = workKeyOf(item)
    const current = winners.get(key)
    if (current === undefined || isNewer(item, current)) winners.set(key, item)
  }
  const cardById = new Map<string, MesaCard>()
  for (const item of winners.values()) {
    cardById.set(String(item.id), { item, spacePending: spacePendingOf(item) })
  }
  const cards: MesaCard[] = []
  for (const item of items) {
    const card = cardById.get(String(item.id))
    if (card !== undefined) cards.push(card)
  }
  return cards
}
