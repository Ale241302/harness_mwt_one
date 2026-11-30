/**
 * Incident suspension: one board suspension and one durable notice per incident
 * key. Both sides are idempotent, so a repeated incident leaves the same
 * suspension and the same unread notice. The notice offers "Ver qué pasó" and
 * never a "Contener" button; containing the incident is the person's decision.
 * @module @deepseek-ai/dsh-faberloom-view/src/incident
 */

import type { BoardActor, BoardWriter, FaberLoomBoardItemId } from '@deepseek-ai/dsh-faberloom-board'
import type { FaberLoomNotice, FaberLoomNotices } from '@deepseek-ai/dsh-faberloom-notices'

/** The item fields the incident path reads; a board item carries them. */
export interface IncidentBoardItem {
  /** Persisted state; a suspended item reads `SUSPENDIDO`. */
  readonly state: string
  /** Incident that suspended the item, or null while no incident did. */
  readonly incidentKey: string | null
  /** Identity that owns the work; the notice goes to this owner, not the actor. */
  readonly ownerId: string
}

/** The board capability the incident path needs. */
export interface IncidentBoard {
  /**
   * Read one item before the suspension, to report whether the incident is new.
   * @param actor - the reading identity.
   * @param id - the item to read.
   * @returns the stored item.
   */
  get(actor: BoardActor, id: FaberLoomBoardItemId): Promise<IncidentBoardItem>

  /**
   * Suspend one item once per incident key; the same key keeps the first instant.
   * @param writer - the identity suspending the item.
   * @param id - the item to suspend; suspension never removes it.
   * @param incidentKey - idempotency key of the incident.
   * @param reason - why the item is suspended.
   * @returns the item after the command.
   */
  suspendForIncident(
    writer: BoardWriter,
    id: FaberLoomBoardItemId,
    incidentKey: string,
    reason: string,
  ): Promise<IncidentBoardItem>
}

/** What one incident path returns to its caller. */
export interface IncidentSuspensionResult {
  /** The durable notice, reused while unread; null when no suspension happened. */
  readonly notice: FaberLoomNotice | null
  /** True when this call suspended the item (it was not already suspended by this key). */
  readonly suspensionIsNew: boolean
}

/** The state one incident suspension leaves on the item. */
const SUSPENDED = 'SUSPENDIDO'

/**
 * Suspend one item for a serious incident and raise its notice, each once per key.
 * @param board - the board that owns the durable suspension.
 * @param notices - the notices service that owns the durable notice.
 * @param actor - the identity suspending the item and owning the notice.
 * @param itemId - the board item to suspend.
 * @param incidentKey - idempotency key of the incident.
 * @param reason - why the item is suspended; becomes the notice body.
 * @returns the notice and whether this call added the suspension.
 * @throws when the incident key is empty; nothing is suspended or written.
 */
export async function suspendForIncident(
  board: IncidentBoard,
  notices: FaberLoomNotices,
  actor: BoardWriter,
  itemId: FaberLoomBoardItemId,
  incidentKey: string,
  reason: string,
): Promise<IncidentSuspensionResult> {
  const key = incidentKey.trim()
  if (key === '') throw new Error('faberloom: an incident needs an incident key')
  const reader: BoardActor = typeof actor === 'string' ? { id: actor } : actor
  const before = await board.get(reader, itemId)
  const after = await board.suspendForIncident(actor, itemId, key, reason)
  const suspended = after.state === SUSPENDED && after.incidentKey === key
  // Only a real suspension raises a notice: an old key whose item was released
  // must not tell the owner that the work was suspended again.
  if (!suspended) return { notice: null, suspensionIsNew: false }
  const notice = await notices.raiseIncident({
    ownerId: before.ownerId,
    incidentKey: key,
    itemId,
    title: 'Un incidente grave suspendió un trabajo',
    body: reason,
  })
  return {
    notice,
    suspensionIsNew: !(before.state === SUSPENDED && before.incidentKey === key),
  }
}
