/**
 * W3.6 / F05 · remember one item at an instant the person chooses.
 *
 * The reminder is its own instant beside `dueAt`: saving one changes no
 * deadline, severity, state, Space, approval, or effect, and the projection
 * reports it confirmed only with the version the server committed. A suspended
 * or archived item opens nothing, a stale version is refused, and `null`
 * removes the reminder it stored.
 */
import { describe, expect, it } from 'vitest'
import { ACTOR_A, bootBoard, type BoardHarness } from './helpers/harness.ts'
import type { FaberLoomBoardItem } from '../src/types.ts'

/** Submit one task with a deadline, so `dueAt` and the reminder can be compared. */
async function orderWithDueDate(harness: BoardHarness): Promise<FaberLoomBoardItem> {
  return await harness.board.submit(ACTOR_A, {
    runId: 'run-recordatorio',
    idempotencyKey: 'idem-recordatorio',
    businessKey: 'oc-recordatorio',
    title: 'Pedido con plazo',
    summary: 'Pedido con plazo y recordatorio',
    evidence: ['oc:990011'],
    artifactType: 'tarea',
    dueAt: '2026-12-10T12:00:00.000Z',
  })
}

/** The reminder events one item carries. */
function reminderEvents(item: FaberLoomBoardItem) {
  return item.events.filter(event => event.command === 'set_reminder')
}

describe('W3.6 · F05 recordatorio con versión', () => {
  it('stores the reminder beside the deadline and confirms it with the version the server wrote', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)
    expect(item.dueAt).toBe('2026-12-10T12:00:00.000Z')
    expect(item.reminderAt ?? null).toBeNull()
    expect(item.reminderConfirmed ?? false).toBe(false)

    const saved = await harness.board.setReminder(ACTOR_A, item.id, '2026-12-03T08:00:00-06:00', item.rowVersion)

    // The instant is stored in one spelling, so two clients naming the same
    // moment compare equal.
    expect(saved.reminderAt).toBe('2026-12-03T14:00:00.000Z')
    expect(saved.reminderConfirmed).toBe(true)
    expect(saved.dueAt).toBe(item.dueAt)
    expect(saved.rowVersion).toBe(item.rowVersion + 1)
    // Nothing else moved: severity, state, Space, approval, and effects.
    expect(saved.severity).toBe(item.severity)
    expect(saved.severitySource).toBe(item.severitySource)
    expect(saved.state).toBe(item.state)
    expect(saved.spaceId).toBe(item.spaceId)
    expect(saved.approvedRevision).toBe(item.approvedRevision)
    expect(saved.effects).toEqual(item.effects)
    expect(saved.version).toBe(item.version)

    const events = reminderEvents(saved)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ command: 'set_reminder', actor: ACTOR_A.id })
    expect(events[0]?.data).toMatchObject({ previous: null, reminderAt: '2026-12-03T14:00:00.000Z', by: ACTOR_A.id })
  })

  it('removes the reminder with null and records the previous value it replaced', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)
    const saved = await harness.board.setReminder(ACTOR_A, item.id, '2026-12-04T09:00:00.000Z', item.rowVersion)

    const removed = await harness.board.setReminder(ACTOR_A, item.id, null, saved.rowVersion)

    expect(removed.reminderAt ?? null).toBeNull()
    expect(removed.reminderConfirmed ?? false).toBe(false)
    expect(removed.dueAt).toBe(item.dueAt)
    const events = reminderEvents(removed)
    expect(events).toHaveLength(2)
    expect(events[1]?.data).toMatchObject({ previous: '2026-12-04T09:00:00.000Z', reminderAt: null })
    expect(await harness.board.get(ACTOR_A, item.id)).toMatchObject({ reminderAt: null, reminderConfirmed: false })
  })

  it('refuses a suspended item and leaves its reminder and audit untouched', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)
    const suspended = await harness.board.suspendForIncident(ACTOR_A, item.id, 'inc-recordatorio', 'El proveedor no confirmó')

    await expect(harness.board.setReminder(ACTOR_A, item.id, '2026-12-05T08:00:00.000Z', suspended.rowVersion))
      .rejects.toThrow(/REMINDER_BLOCKED/u)

    const unchanged = await harness.board.get(ACTOR_A, item.id)
    expect(unchanged.state).toBe('SUSPENDIDO')
    expect(unchanged.reminderAt ?? null).toBeNull()
    expect(unchanged.rowVersion).toBe(suspended.rowVersion)
    expect(reminderEvents(unchanged)).toHaveLength(0)
  })

  it('refuses an archived item, because the Mesa no longer shows it', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)
    const archived = await harness.board.archiveItem(ACTOR_A, item.id, 'duplicado')

    await expect(harness.board.setReminder(ACTOR_A, item.id, '2026-12-05T08:00:00.000Z', archived.rowVersion))
      .rejects.toThrow(/REMINDER_BLOCKED/u)
    const stored = await harness.board.get(ACTOR_A, item.id)
    expect(stored.reminderAt ?? null).toBeNull()
    expect(reminderEvents(stored)).toHaveLength(0)
  })

  it('refuses a stale version instead of overwriting the newer reminder', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)
    const first = await harness.board.setReminder(ACTOR_A, item.id, '2026-12-04T09:00:00.000Z', item.rowVersion)

    await expect(harness.board.setReminder(ACTOR_A, item.id, '2026-12-09T09:00:00.000Z', item.rowVersion))
      .rejects.toThrow(/STALE_ROW/u)

    const stored = await harness.board.get(ACTOR_A, item.id)
    expect(stored.reminderAt).toBe('2026-12-04T09:00:00.000Z')
    expect(stored.rowVersion).toBe(first.rowVersion)
    expect(reminderEvents(stored)).toHaveLength(1)
  })

  it('refuses an instant that is not a date rather than storing text', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)

    await expect(harness.board.setReminder(ACTOR_A, item.id, 'mañana temprano', item.rowVersion))
      .rejects.toThrow(/REMINDER_INVALID/u)
    expect((await harness.board.get(ACTOR_A, item.id)).reminderAt ?? null).toBeNull()
  })

  it('refuses the write of another owner', async () => {
    const harness = await bootBoard()
    const item = await orderWithDueDate(harness)

    await expect(harness.board.setReminder({ id: 'otra@sonepar.com', companyId: 'co-sonepar' }, item.id, '2026-12-04T09:00:00.000Z', item.rowVersion))
      .rejects.toThrow(/NO_ACCESS/u)
    expect((await harness.board.get(ACTOR_A, item.id)).reminderAt ?? null).toBeNull()
  })
})
