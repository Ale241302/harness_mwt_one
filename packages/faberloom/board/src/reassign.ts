/**
 * Reassigning one task's agent, for that task only (B11, CA-36).
 *
 * The gesture changes the item's `assigneeId`; it never edits the agent
 * definition and never reaches another item. A task accepts one assignment
 * change per row version: repeating the gesture on the version the person saw
 * returns the change already recorded instead of appending a second event.
 *
 * The menu is flat and two gestures deep (open, then choose). The current agent
 * carries a neutral check, never green, with the note that the definition does
 * not change. A revoked or restricted agent keeps its row with a lock and the
 * reason it cannot be chosen.
 * @module @deepseek-ai/dsh-faberloom-board/reassign
 */

import type { BoardEvent, FaberLoomBoardItem } from './types.ts'

/** The note every reassign menu shows (B11). */
export const REASSIGN_MENU_NOTE = 'No cambia la definición del agente'

/** The menu title the brief names. */
export const REASSIGN_MENU_TITLE = 'Reasignar agente · solo esta tarea'

/** Why one catalog agent cannot receive the task. */
export type ReassignBlockCode = 'AGENT_REVOKED' | 'AGENT_RESTRICTED'

/** The visible block on one menu row. */
export interface ReassignBlock {
  /** Stable reason code. */
  readonly code: ReassignBlockCode
  /** The row keeps its place with the lock icon. */
  readonly lock: true
  /** Spanish line the row shows without a click. */
  readonly reason: string
}

/** One catalog agent as the menu and the write read it. */
export interface ReassignAgentView {
  /** Catalog agent id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Whether the agent is active in the catalog; `false` is a revoked agent. */
  readonly active?: boolean | undefined
  /** Space the agent belongs to, when it is bound to one. */
  readonly spaceId?: string | undefined
}

/** The item fields the reassign model reads. */
export interface ReassignItemView {
  /** Item id. */
  readonly id: string
  /** Current assigned agent, or null. */
  readonly assigneeId: string | null
  /** Space the task belongs to, or null. */
  readonly spaceId: string | null
  /** Audit events, oldest first. */
  readonly events: readonly BoardEvent[]
}

/** One row of the flat reassign menu. */
export interface ReassignMenuRow {
  /** Catalog agent id, or the current assignee id when the catalog no longer lists it. */
  readonly agentId: string
  /** Label the row shows; the current row adds `(actual)`. */
  readonly label: string
  /** True for the agent currently responsible for the task. */
  readonly current: boolean
  /** Neutral check on the current row; null on every other row. */
  readonly check: 'neutral' | null
  /** Gestures from the closed menu to the assignment: two for a choosable row, none for the current one. */
  readonly gestures: number
  /** Set when the row stays but cannot be chosen. */
  readonly blocked: ReassignBlock | null
}

/** The flat reassign menu the panel renders. */
export interface ReassignMenu {
  /** Menu title. */
  readonly title: string
  /** The B11 note. */
  readonly note: string
  /** True: there is no nested submenu. */
  readonly flat: true
  /** Gestures from the open task to the assignment: two. */
  readonly gestures: number
  /** Flat rows: the current agent first, then the catalog. */
  readonly rows: readonly ReassignMenuRow[]
}

/** One assignment change already recorded on an item version. */
export interface ReassignChange {
  /** Item the change belongs to. */
  readonly itemId: string
  /** Audit event that recorded it. */
  readonly eventId: string
  /** Agent the task had before the change, or null. */
  readonly fromAgentId: string | null
  /** Agent the change assigned. */
  readonly toAgentId: string
  /** Row version the person was looking at when they chose. */
  readonly baseRowVersion: number
  /** Row version the change produced. */
  readonly rowVersion: number
  /** ISO-8601 instant of the change. */
  readonly at: string
}

/** What one reassign gesture produced. */
export interface ReassignOutcome {
  /** Item after the gesture; unchanged when the change already existed. */
  readonly item: FaberLoomBoardItem
  /** The recorded change, or null when the gesture chose the current agent. */
  readonly change: ReassignChange | null
  /** True only when this call appended the change. */
  readonly applied: boolean
}

/**
 * Whether one catalog agent may receive one task. A revoked agent is inactive;
 * a restricted agent belongs to a Space other than the task's, including when
 * the task has none.
 * @param item - the task receiving the agent.
 * @param agent - the catalog agent.
 * @returns the visible block, or null when the agent can be assigned.
 */
export function reassignBlockOf(
  item: Pick<ReassignItemView, 'spaceId'>,
  agent: ReassignAgentView,
): ReassignBlock | null {
  if (agent.active === false) {
    return { code: 'AGENT_REVOKED', lock: true, reason: 'El agente fue revocado; no se puede asignar.' }
  }
  if (agent.spaceId !== undefined && agent.spaceId !== item.spaceId) {
    return { code: 'AGENT_RESTRICTED', lock: true, reason: 'El agente pertenece a otro espacio.' }
  }
  return null
}

/**
 * Build the flat two-gesture reassign menu: the current agent with a neutral
 * check, then every catalog agent in catalog order, blocked rows included.
 * @param item - the task being reassigned.
 * @param agents - the catalog agents the panel offers.
 * @returns the menu.
 */
export function buildReassignMenu(
  item: Pick<ReassignItemView, 'assigneeId' | 'spaceId'>,
  agents: readonly ReassignAgentView[],
): ReassignMenu {
  const rows: ReassignMenuRow[] = []
  const current = item.assigneeId
  if (current !== null) {
    const known = agents.find(agent => agent.id === current)
    rows.push({
      agentId: current,
      label: known === undefined ? `${current} (actual)` : `${known.name} (actual)`,
      current: true,
      check: 'neutral',
      gestures: 0,
      blocked: null,
    })
  }
  const seen = new Set<string>(current === null ? [] : [current])
  for (const agent of agents) {
    if (seen.has(agent.id)) continue
    seen.add(agent.id)
    rows.push({
      agentId: agent.id,
      label: agent.name,
      current: false,
      check: null,
      gestures: 2,
      blocked: reassignBlockOf(item, agent),
    })
  }
  return {
    title: REASSIGN_MENU_TITLE,
    note: REASSIGN_MENU_NOTE,
    flat: true,
    gestures: 2,
    rows,
  }
}

/** Read a string field out of one event's structured detail. */
function textIn(data: Record<string, unknown> | null, key: string): string | null {
  const value = data?.[key]
  return typeof value === 'string' ? value : null
}

/**
 * The assignment change already recorded for one row version, if any. A
 * repeated gesture passes the same `baseRowVersion` and gets this change back
 * instead of appending a second event.
 * @param item - the task.
 * @param baseRowVersion - row version the person saw.
 * @returns the recorded change, or null when the version has none.
 */
export function reassignChangeOf(
  item: Pick<ReassignItemView, 'id' | 'events'>,
  baseRowVersion: number,
): ReassignChange | null {
  for (let index = item.events.length - 1; index >= 0; index -= 1) {
    const event = item.events[index]
    if (event === undefined || event.command !== 'assign_agent') continue
    if (event.data?.['baseRowVersion'] !== baseRowVersion) continue
    const toAgentId = textIn(event.data, 'assigneeId')
    if (toAgentId === null) continue
    return {
      itemId: item.id,
      eventId: event.id,
      fromAgentId: textIn(event.data, 'fromAgentId'),
      toAgentId,
      baseRowVersion,
      rowVersion: baseRowVersion + 1,
      at: event.at,
    }
  }
  return null
}
