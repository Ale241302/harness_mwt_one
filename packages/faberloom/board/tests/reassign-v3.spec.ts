/**
 * W3.4 / CA-36 · reassigning one task's agent.
 *
 * The gesture changes only the item's assignee. The agent definition and every
 * other task stay as they were, one change is recorded per row version, the
 * menu is flat and two gestures deep, and a revoked or restricted agent keeps
 * its row with a lock and a reason.
 */
import { describe, expect, it } from 'vitest'
import {
  ACTOR_A,
  bootBoard,
  seedSpace,
  type BoardHarness,
} from './helpers/harness.ts'
import type { FaberLoomBoardItem } from '../src/types.ts'

/** One catalog agent the fake catalog serves. */
interface CatalogAgent {
  readonly id: string
  readonly name: string
  readonly active: boolean
  readonly spaceId?: string | undefined
  readonly version: number
  readonly skills: readonly string[]
}

/** Mount a fake agent catalog and return it, so a test can read the definition back. */
function mountAgents(
  harness: BoardHarness,
  agents: readonly CatalogAgent[],
): { readonly listAgents: () => Promise<readonly CatalogAgent[]> } {
  const catalog = { listAgents: async () => agents }
  harness.ctx.provide('faberloomAgents', catalog)
  return catalog
}

/** Create one task assigned to `agentId`. */
async function task(harness: BoardHarness, title: string, agentId: string, spaceId?: string) {
  return await harness.board.create(ACTOR_A, {
    title,
    summary: `${title}: resumen`,
    evidence: [`mail:${title}`],
    artifactType: 'task',
    assigneeId: agentId,
    ...spaceId === undefined ? {} : { spaceId },
  })
}

/** The assign events one item carries. */
function assignEvents(item: FaberLoomBoardItem) {
  return item.events.filter(event => event.command === 'assign_agent')
}

const AGENT_A = 'agent-calzados'
const AGENT_B = 'agent-embarques'
const AGENT_C = 'agent-revocado'

const CATALOG: readonly CatalogAgent[] = [
  { id: AGENT_A, name: 'Agente de Calzados Serra Alta', active: true, version: 7, skills: ['listing'] },
  { id: AGENT_B, name: 'Agente de embarques de Calzados Serra Alta', active: true, version: 3, skills: ['logistica'] },
  { id: AGENT_C, name: 'Agente revocado', active: false, version: 2, skills: [] },
]

describe('W3.4 · reassign agent for this task only', () => {
  it('changes only that task; the agent definition and the sibling keep their assignment', async () => {
    const harness = await bootBoard()
    const catalog = mountAgents(harness, CATALOG)
    const first = await task(harness, 'Tarea uno', AGENT_A)
    const second = await task(harness, 'Tarea dos', AGENT_A)
    const definitionBefore = (await catalog.listAgents()).find(agent => agent.id === AGENT_A)

    const outcome = await harness.board.reassignTaskAgent(ACTOR_A, first.id, AGENT_B, first.rowVersion)

    expect(outcome.applied).toBe(true)
    expect(outcome.item.assigneeId).toBe(AGENT_B)
    expect(outcome.change).toMatchObject({ fromAgentId: AGENT_A, toAgentId: AGENT_B, baseRowVersion: first.rowVersion })
    const sibling = await harness.board.get(ACTOR_A, second.id)
    expect(sibling.assigneeId).toBe(AGENT_A)
    const definitionAfter = (await catalog.listAgents()).find(agent => agent.id === AGENT_A)
    expect(definitionAfter).toBe(definitionBefore)
    expect(definitionAfter).toMatchObject({ version: 7, active: true, skills: ['listing'] })
  })

  it('records exactly one change per row version and accepts a new change on the next version', async () => {
    const harness = await bootBoard()
    mountAgents(harness, CATALOG)
    const item = await task(harness, 'Tarea con dos gestos', AGENT_A)

    const first = await harness.board.reassignTaskAgent(ACTOR_A, item.id, AGENT_B, item.rowVersion)
    expect(first.applied).toBe(true)
    expect(assignEvents(first.item)).toHaveLength(1)

    // The same gesture, with the same version the person saw, returns the
    // change already recorded instead of appending a second event.
    const repeated = await harness.board.reassignTaskAgent(ACTOR_A, item.id, AGENT_B, item.rowVersion)
    expect(repeated.applied).toBe(false)
    expect(repeated.item.rowVersion).toBe(first.item.rowVersion)
    expect(repeated.change?.eventId).toBe(first.change?.eventId)
    expect(assignEvents(repeated.item)).toHaveLength(1)

    // A different target on the same version is a second change: it is refused
    // instead of silently replacing the one already recorded.
    await expect(harness.board.reassignTaskAgent(ACTOR_A, item.id, AGENT_A, item.rowVersion))
      .rejects.toThrow(/STALE_ROW/u)

    // A new row version accepts a new change.
    const next = await harness.board.reassignTaskAgent(ACTOR_A, item.id, AGENT_A, repeated.item.rowVersion)
    expect(next.applied).toBe(true)
    expect(next.change?.baseRowVersion).toBe(first.item.rowVersion)
    expect(assignEvents(next.item)).toHaveLength(2)
  })

  it('offers a flat two-gesture menu with the current agent checked in neutral and the B11 note', async () => {
    const harness = await bootBoard()
    mountAgents(harness, CATALOG)
    const item = await task(harness, 'Tarea del menú', AGENT_A)

    const menu = await harness.board.reassignMenu(ACTOR_A, item.id)

    expect(menu).toMatchObject({
      title: 'Reasignar agente · solo esta tarea',
      note: 'No cambia la definición del agente',
      flat: true,
      gestures: 2,
    })
    expect(menu.rows[0]).toMatchObject({
      agentId: AGENT_A,
      label: 'Agente de Calzados Serra Alta (actual)',
      current: true,
      check: 'neutral',
      gestures: 0,
      blocked: null,
    })
    expect(menu.rows.slice(1).every(row => !row.current)).toBe(true)
    expect(menu.rows.slice(1).every(row => row.gestures === 2)).toBe(true)
    // Flat: a row has no children, so there is no nested submenu to traverse.
    expect(menu.rows.every(row => !('children' in row))).toBe(true)
  })

  it('keeps a revoked agent in the menu with a lock and refuses the assignment', async () => {
    const harness = await bootBoard()
    mountAgents(harness, CATALOG)
    const item = await task(harness, 'Tarea con agente revocado', AGENT_A)

    const menu = await harness.board.reassignMenu(ACTOR_A, item.id)
    const row = menu.rows.find(candidate => candidate.agentId === AGENT_C)
    expect(row).toMatchObject({
      current: false,
      blocked: { code: 'AGENT_REVOKED', lock: true, reason: 'El agente fue revocado; no se puede asignar.' },
    })
    expect(row?.blocked?.reason.length).toBeGreaterThan(0)

    await expect(harness.board.reassignTaskAgent(ACTOR_A, item.id, AGENT_C, item.rowVersion))
      .rejects.toThrow(/AGENT_REVOKED/u)
    const unchanged = await harness.board.get(ACTOR_A, item.id)
    expect(unchanged.assigneeId).toBe(AGENT_A)
    expect(unchanged.rowVersion).toBe(item.rowVersion)
    expect(assignEvents(unchanged)).toHaveLength(0)
  })

  it('keeps an agent of another space in the menu with a lock and refuses the assignment', async () => {
    const harness = await bootBoard()
    const space = await seedSpace(harness, ACTOR_A, 'Calzados Serra Alta')
    const other = await seedSpace(harness, ACTOR_A, 'Taller Norte')
    mountAgents(harness, [
      ...CATALOG,
      { id: 'agent-taller', name: 'Agente de Taller Norte', active: true, spaceId: other, version: 1, skills: [] },
    ])
    const item = await task(harness, 'Tarea del espacio', AGENT_A, space)

    const menu = await harness.board.reassignMenu(ACTOR_A, item.id)
    const row = menu.rows.find(candidate => candidate.agentId === 'agent-taller')
    expect(row?.blocked).toMatchObject({
      code: 'AGENT_RESTRICTED',
      lock: true,
      reason: 'El agente pertenece a otro espacio.',
    })

    await expect(harness.board.reassignTaskAgent(ACTOR_A, item.id, 'agent-taller', item.rowVersion))
      .rejects.toThrow(/AGENT_RESTRICTED/u)
    expect((await harness.board.get(ACTOR_A, item.id)).assigneeId).toBe(AGENT_A)
  })
})
