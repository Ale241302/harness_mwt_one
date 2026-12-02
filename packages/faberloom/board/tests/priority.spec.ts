import { describe, expect, it } from 'vitest'
import {
  PRIORITY_MAX,
  PRIORITY_MIN,
  compareBoardPriority,
  normaliseAdjustment,
  orderBoardByPriority,
  priorityBlockOf,
  priorityOf,
  sinceLastVisit,
  systemPriorityOf,
  visitListIds,
  visitItemOf,
  visitKeyOf,
  visitSnapshotOf,
} from '../src/priority.ts'
import { orderBoardItems } from '../src/order.ts'
import type { BoardPriorityFields } from '../src/priority.ts'
import type { BoardPriorityAdjustment } from '../src/types.ts'
import { ACTOR_A, bootBoard, seedSpace } from './helpers/harness.ts'

const NOW = Date.parse('2026-11-27T12:00:00.000Z')

/** One item with the fields the priority formula reads. */
function item(overrides: Partial<BoardPriorityFields> = {}): BoardPriorityFields {
  return {
    id: 'item-1',
    severity: 'HIGH',
    spaceId: 'sp-serra',
    dueAt: '2026-11-30T11:00:00.000Z',
    valueUsd: 18_420,
    createdAt: '2026-11-25T10:00:00.000Z',
    state: 'PENDIENTE_CRITERIO',
    archivedAt: null,
    dataClass: 'N2',
    priorityAdjustment: null,
    ...overrides,
  }
}

/** One item whose row carried no state field at all. */
function itemWithoutState(id: string): BoardPriorityFields {
  const { state: _state, ...rest } = item({ id })
  return rest
}

/** One valid adjustment. */
function adjustment(value: number, version = 1, reason: string | null = null): BoardPriorityAdjustment {
  return { value, reason, version, at: '2026-11-27T12:00:00.000Z', by: 'compras2@sondelsa.com' }
}

describe('system priority 1..10', () => {
  it('explains the example of the sheet: high, due in three days, USD 18.420 is 7', () => {
    const score = systemPriorityOf(item(), NOW)

    expect(score.value).toBe(7)
    expect(score.reason).toBe('Prioridad alta, vence en 3 días')
    expect(score.base.used).toEqual(['severity', 'due', 'value'])
    expect(score.base.points).toEqual({ severity: 6, due: 1, value: 0 })
    expect(score.base.dueInDays).toBe(3)
    expect(score.base.valueUsd).toBe(18_420)
    expect(score.coverage).toEqual({ gaps: [], complete: true, detail: '' })
  })

  it('does not invent a value when the item has no system calculation', () => {
    const score = systemPriorityOf(item({ severity: null, dueAt: null, valueUsd: null, spaceId: null }), NOW)

    expect(score.value).toBeNull()
    expect(score.reason).toBe('sin cálculo: la prioridad del sistema no está definida')
    expect(score.coverage.gaps).toEqual(['severity', 'due', 'value', 'space'])
    expect(score.coverage.complete).toBe(false)
    expect(score.coverage.detail).toContain('prioridad del sistema')
  })

  it('adds urgency for an overdue item and exposure for a large amount, clamped to 10', () => {
    const overdue = systemPriorityOf(item({ severity: 'CRITICAL', dueAt: '2026-11-20T12:00:00.000Z', valueUsd: 90_000 }), NOW)
    expect(overdue.value).toBe(PRIORITY_MAX)
    expect(overdue.reason).toBe('Prioridad crítica, venció, USD 90.000')
    expect(overdue.base.points).toEqual({ severity: 8, due: 2, value: 1 })
  })

  it('keeps an N3 amount out of the calculation and says so in the coverage', () => {
    const score = systemPriorityOf(item({ dataClass: 'N3', valueUsd: 90_000 }), NOW)

    expect(score.value).toBe(7)
    expect(score.base.valueUsd).toBeNull()
    expect(score.coverage.gaps).toContain('restricted-value')
    expect(score.coverage.complete).toBe(false)
  })

  it('keeps the scale inside 1..10 even for a low item with nothing else', () => {
    const score = systemPriorityOf(item({ severity: 'LOW', dueAt: null, valueUsd: null }), NOW)
    expect(score.value).toBeGreaterThanOrEqual(PRIORITY_MIN)
    expect(score.value).toBe(2)
  })

  it('reads a due date more than three days out without adding urgency', () => {
    const score = systemPriorityOf(item({ dueAt: '2026-12-10T12:00:00.000Z', valueUsd: null }), NOW)
    expect(score.base.dueInDays).toBe(13)
    expect(score.base.points.due).toBe(0)
    expect(score.reason).toBe('Prioridad alta, vence en 13 días')
  })

  it('reads a deadline inside the day as vence hoy', () => {
    const score = systemPriorityOf(item({ dueAt: '2026-11-28T06:00:00.000Z', valueUsd: null }), NOW)
    expect(score.base.points.due).toBe(2)
    expect(score.reason).toBe('Prioridad alta, vence hoy')
  })

  it('treats an unreadable deadline as a coverage gap', () => {
    const score = systemPriorityOf(item({ dueAt: 'no-es-fecha', valueUsd: null }), NOW)
    expect(score.base.dueInDays).toBeNull()
    expect(score.coverage.gaps).toContain('due')
    expect(score.reason).toBe('Prioridad alta')
  })

  it('ignores a non-finite amount and says the value is missing', () => {
    const score = systemPriorityOf(item({ valueUsd: Number.NaN }), NOW)
    expect(score.base.valueUsd).toBeNull()
    expect(score.coverage.gaps).toContain('value')
  })
})

describe('human adjustment stored apart', () => {
  it('takes the adjusted value as effective and leaves the system value intact', () => {
    const score = priorityOf(item({ priorityAdjustment: adjustment(9, 3, 'lo pidió el cliente') }), NOW)

    expect(score.system).toBe(7)
    expect(score.adjustment).toEqual(adjustment(9, 3, 'lo pidió el cliente'))
    expect(score.effective).toBe(9)
    expect(score.reason).toBe('Prioridad alta, vence en 3 días')
  })

  it('rejects an adjustment outside 1..10 or without a version', () => {
    expect(normaliseAdjustment(adjustment(0))).toBeNull()
    expect(normaliseAdjustment(adjustment(11))).toBeNull()
    expect(normaliseAdjustment(adjustment(7.5))).toBeNull()
    expect(normaliseAdjustment({ ...adjustment(7), version: 0 })).toBeNull()
    expect(normaliseAdjustment(null)).toBeNull()
    expect(normaliseAdjustment(undefined)).toBeNull()
    expect(normaliseAdjustment(adjustment(7))).toEqual(adjustment(7))
  })

  it('accepts an archived mark that is not an instant as live', () => {
    expect(priorityBlockOf(item({ archivedAt: '' }))).toBeNull()
  })

  it('reports a suspended item and an archived item as blocked', () => {
    expect(priorityBlockOf(item({ state: 'SUSPENDIDO' }))).toBe('suspended')
    expect(priorityBlockOf(item({ archivedAt: '2026-11-27T00:00:00.000Z' }))).toBe('archived')
    expect(priorityBlockOf(item())).toBeNull()
  })

  it('still reads the effective value of a blocked item', () => {
    const score = priorityOf(item({ state: 'SUSPENDIDO', priorityAdjustment: adjustment(8) }), NOW)
    expect(score.blocked).toBe('suspended')
    expect(score.effective).toBe(8)
  })
})

describe('total deterministic priority order', () => {
  it('orders by effective value and then by due date, value, creation, and id', () => {
    const tie = { dueAt: null, valueUsd: null, createdAt: '2026-10-01T00:00:00.000Z' }
    const ordered = orderBoardByPriority([
      item({ id: 'low', priorityAdjustment: adjustment(2), ...tie }),
      item({ id: 'high-b', priorityAdjustment: adjustment(10), ...tie }),
      item({ id: 'high-a', priorityAdjustment: adjustment(10), ...tie }),
      item({ id: 'due', priorityAdjustment: adjustment(5), dueAt: '2026-10-02T00:00:00.000Z', valueUsd: null, createdAt: tie.createdAt }),
      item({ id: 'rich', priorityAdjustment: adjustment(5), dueAt: null, valueUsd: 500, createdAt: tie.createdAt }),
    ])

    expect(ordered.ordered.map(entry => entry.id)).toEqual(['high-a', 'high-b', 'due', 'rich', 'low'])
    expect(ordered.complete).toBe(true)
    expect(ordered.unscored).toEqual([])
  })

  it('declares an incomplete order and leaves the unscored item after the scored ones', () => {
    const ordered = orderBoardByPriority([
      item({ id: 'scored', priorityAdjustment: adjustment(3) }),
      item({ id: 'unscored', severity: null, dueAt: null, valueUsd: null }),
    ])

    expect(ordered.complete).toBe(false)
    expect(ordered.unscored).toEqual(['unscored'])
    expect(ordered.ordered.map(entry => entry.id)).toEqual(['scored', 'unscored'])
  })

  it('is antisymmetric on the same pair', () => {
    const left = item({ id: 'a', priorityAdjustment: adjustment(9) })
    const right = item({ id: 'b', priorityAdjustment: adjustment(9), dueAt: null })
    expect(compareBoardPriority(left, right, NOW)).toBeLessThan(0)
    expect(compareBoardPriority(right, left, NOW)).toBeGreaterThan(0)
  })

  it('sorts a scored item before an unscored one from either side', () => {
    const scored = item({ id: 'scored', priorityAdjustment: adjustment(3) })
    const unscored = item({ id: 'unscored', severity: null, dueAt: null, valueUsd: null })
    expect(compareBoardPriority(scored, unscored, NOW)).toBeLessThan(0)
    expect(compareBoardPriority(unscored, scored, NOW)).toBeGreaterThan(0)
  })

  it('does not disturb the canonical severity order used by the queue', () => {
    const severityOrder = orderBoardItems([
      { id: 'b', severity: 'HIGH', spaceId: 'sp', dueAt: null, valueUsd: null, createdAt: '2026-10-01T00:00:00.000Z' },
      { id: 'a', severity: 'CRITICAL', spaceId: 'sp', dueAt: null, valueUsd: null, createdAt: '2026-10-01T00:00:00.000Z' },
    ])
    expect(severityOrder.map(entry => entry.id)).toEqual(['a', 'b'])
  })
})

describe('since the last visit', () => {
  const previous = visitSnapshotOf('owner', 'co', [
    item({ id: 'resolved', priorityAdjustment: null }),
    item({ id: 'changed', priorityAdjustment: adjustment(4) }),
    item({ id: 'same', priorityAdjustment: adjustment(6) }),
  ], '2026-11-26T18:10:00.000Z', NOW)

  it('reports new, resolved at the source, and priority changes', () => {
    const comparison = sinceLastVisit(previous, [
      item({ id: 'resolved', archivedAt: '2026-11-27T08:00:00.000Z' }),
      item({ id: 'changed', priorityAdjustment: adjustment(9) }),
      item({ id: 'same', priorityAdjustment: adjustment(6) }),
      item({ id: 'new' }),
    ], { now: NOW })

    expect(comparison.at).toBe('2026-11-26T18:10:00.000Z')
    expect(comparison.complete).toBe(true)
    expect(comparison.counts).toEqual({ new: 1, resolved: 1, priority: 1 })
    expect(visitListIds(comparison, 'new')).toEqual(['new'])
    expect(visitListIds(comparison, 'resolved')).toEqual(['resolved'])
    expect(visitListIds(comparison, 'priority')).toEqual(['changed'])
  })

  it('reports an incomplete comparison instead of zeros when there is no visit', () => {
    const comparison = sinceLastVisit(null, [item()], { now: NOW })
    expect(comparison.complete).toBe(false)
    expect(comparison.at).toBeNull()
    expect(comparison.counts).toBeNull()
    expect(comparison.newIds).toEqual([])
  })

  it('never lists an item of a Space the reader cannot open', () => {
    const comparison = sinceLastVisit(previous, [
      item({ id: 'propio', spaceId: 'sp-serra' }),
      item({ id: 'ajeno', spaceId: 'sp-andina' }),
      item({ id: 'sin-espacio', spaceId: null }),
    ], { now: NOW, visibleSpaceIds: new Set(['sp-serra']) })

    expect(comparison.newIds).toEqual(['propio', 'sin-espacio'])
    expect(comparison.newIds).not.toContain('ajeno')
  })

  it('counts an item that reached a terminal state as resolved at the source', () => {
    const previousVisit = visitSnapshotOf('owner', 'co', [item({ id: 'cerrado' })], '2026-11-26T18:10:00.000Z', NOW)
    const comparison = sinceLastVisit(previousVisit, [item({ id: 'cerrado', state: 'APROBADO' })], { now: NOW })
    expect(comparison.resolvedIds).toEqual(['cerrado'])
  })

  it('reads a missing state as empty and keeps that item open', () => {
    const previousVisit = visitSnapshotOf('owner', 'co', [item({ id: 'sin-estado' })], '2026-11-26T18:10:00.000Z', NOW)
    const comparison = sinceLastVisit(previousVisit, [itemWithoutState('sin-estado')], { now: NOW })
    expect(comparison.resolvedIds).toEqual([])
  })

  it('fingerprints an item without state and keys a visit without company', () => {
    const snapshotItem = visitItemOf(itemWithoutState('sin-estado'), NOW)
    expect(snapshotItem.state).toBe('')
    expect(visitKeyOf('owner', null)).toBe('owner\u0000sin-empresa')
    expect(visitKeyOf('owner', undefined)).toBe('owner\u0000sin-empresa')
  })
})

describe('board priority write', () => {
  it('stores the adjustment apart, versions it, and removes it without touching the item', async () => {
    const harness = await bootBoard()
    const { board } = harness
    const spaceId = await seedSpace(harness, ACTOR_A, 'Calzados Serra Alta')
    const created = await board.create(ACTOR_A, {
      title: 'Proforma PF 7512-2026 v2',
      summary: 'Proforma PF 7512-2026 v2 · OC 900412',
      evidence: ['oc:900412'],
      artifactType: 'proforma',
      spaceId,
    })
    const withSeverity = await board.setSeverity(ACTOR_A, created.id, 'HIGH')

    const saved = await board.setPriorityAdjustment(ACTOR_A, withSeverity.id, {
      value: 8,
      reason: 'lo pidió Distribuidora Pacífico',
      expectedRowVersion: withSeverity.rowVersion,
    })
    expect(saved.priorityAdjustment).toEqual({
      value: 8,
      reason: 'lo pidió Distribuidora Pacífico',
      version: 1,
      at: expect.any(String),
      by: ACTOR_A.id,
    })
    expect(saved.severity).toBe('HIGH')
    expect(saved.state).toBe(withSeverity.state)
    expect(saved.spaceId).toBe(spaceId)

    const again = await board.setPriorityAdjustment(ACTOR_A, saved.id, { value: 9 })
    expect(again.priorityAdjustment?.version).toBe(2)

    const cleared = await board.setPriorityAdjustment(ACTOR_A, again.id, { value: null })
    expect(cleared.priorityAdjustment).toBeNull()
    expect(cleared.severity).toBe('HIGH')
    expect(cleared.events.some(event => event.command === 'set_priority_adjustment')).toBe(true)
    // The system calculation is the same before and after the human writes.
    expect(priorityOf(cleared).system).toBe(priorityOf(withSeverity).system)
  })

  it('refuses a value outside 1..10 and a blocked item', async () => {
    const harness = await bootBoard()
    const { board } = harness
    const spaceId = await seedSpace(harness, ACTOR_A, 'Calzados Serra Alta')
    const created = await board.create(ACTOR_A, {
      title: 'Exp. 7412-2026',
      summary: 'Exp. 7412-2026',
      evidence: ['oc:900412'],
      artifactType: 'proforma',
      spaceId,
    })
    const withSeverity = await board.setSeverity(ACTOR_A, created.id, 'MEDIUM')

    await expect(board.setPriorityAdjustment(ACTOR_A, withSeverity.id, { value: 11 }))
      .rejects.toThrow(/PRIORITY_INVALID/u)

    const suspended = await board.suspendForIncident(ACTOR_A, withSeverity.id, 'inc-1', 'la fuente no responde')
    expect(suspended.state).toBe('SUSPENDIDO')
    await expect(board.setPriorityAdjustment(ACTOR_A, suspended.id, { value: 8 }))
      .rejects.toThrow(/PRIORITY_BLOCKED/u)
  })

  it('records the visit durably and reports what changed since it', async () => {
    const harness = await bootBoard()
    const { board } = harness
    const spaceId = await seedSpace(harness, ACTOR_A, 'Calzados Serra Alta')
    const submit = (title: string) => board.create(ACTOR_A, {
      title,
      summary: title,
      evidence: ['oc:900412'],
      artifactType: 'proforma',
      spaceId,
    })
    const resolved = await submit('PF 7512-2026 v2')
    const changed = await submit('OC 900412')
    await submit('Exp. 7412-2026')

    const marked = await board.markVisit(ACTOR_A)
    expect(marked.complete).toBe(false)
    expect(marked.counts).toBeNull()

    await board.archiveItem(ACTOR_A, resolved.id, 'cliente cerró el pedido')
    const withAdjustment = await board.setPriorityAdjustment(ACTOR_A, changed.id, { value: 10 })
    await submit('Distribuidora Pacífico')

    const comparison = await board.lastVisit(ACTOR_A)
    expect(comparison.complete).toBe(true)
    expect(comparison.newIds).toHaveLength(1)
    expect(comparison.resolvedIds).toEqual([resolved.id])
    expect(comparison.priorityChangedIds).toEqual([withAdjustment.id])

    // A second visit replaces the snapshot without losing the first comparison.
    const next = await board.markVisit(ACTOR_A)
    expect(next.at).not.toBeNull()
    const after = await board.lastVisit(ACTOR_A)
    expect(after.counts).toEqual({ new: 0, resolved: 0, priority: 0 })

    // A legacy writer with no company records its visit under the no-company key.
    const bare = await board.markVisit(ACTOR_A.id)
    expect(bare.complete).toBe(false)
    expect(bare.counts).toBeNull()
  })

  it('reads a row written before the adjustment field as no adjustment', async () => {
    const harness = await bootBoard()
    const { board } = harness
    const spaceId = await seedSpace(harness, ACTOR_A, 'Calzados Serra Alta')
    const created = await board.create(ACTOR_A, {
      title: 'OC 900412',
      summary: 'OC 900412',
      evidence: ['oc:900412'],
      artifactType: 'proforma',
      spaceId,
    })
    const read = await board.get(ACTOR_A, created.id)
    expect(read.priorityAdjustment ?? null).toBeNull()
  })
})
