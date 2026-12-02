/**
 * W3.6 / F09 · reviewing several items together, one decision per row.
 *
 * The model gives every row its own state and its own allow/skip decision. A
 * blocked row cannot be approved, a warning needs its own confirmation, a skip
 * records a result without moving the item, and there is no aggregate approval
 * anywhere in the model or in the exported operations.
 */
import { describe, expect, it } from 'vitest'
import { ACTOR_A, ACTOR_B, bootBoard, durableRows, type BoardHarness } from './helpers/harness.ts'
import * as reviewTogether from '../src/review-together.ts'
import type { FaberLoomBoardItem } from '../src/types.ts'

let counter = 0

/** Create one task with no severity, which the review reads as blocked. */
async function task(harness: BoardHarness, actor = ACTOR_A): Promise<FaberLoomBoardItem> {
  counter += 1
  return await harness.board.create(actor, {
    title: `Pedido ${counter}`,
    summary: `Pedido ${counter} para revisar juntos`,
    evidence: [`oc:${2000 + counter}`],
    artifactType: 'tarea',
  })
}

/** Give one item a severity with the source and doubts the row reads. */
async function severity(
  harness: BoardHarness,
  item: FaberLoomBoardItem,
  source: 'RULE' | 'LLM' | 'HUMAN',
  doubts: readonly string[] = [],
  actor = ACTOR_A,
): Promise<FaberLoomBoardItem> {
  return await harness.board.setSeverity(actor, item.id, 'MEDIUM', source, source === 'HUMAN' ? 1 : 0.9, item.rowVersion, doubts)
}

/** The approval events one item records. */
function approveEvents(item: FaberLoomBoardItem) {
  return item.events.filter(event => event.command === 'approve')
}

describe('W3.6 · F09 revisar juntos', () => {
  it('returns each row with its own state, its own warning, and no aggregate decision', async () => {
    const harness = await bootBoard()
    const ready = await severity(harness, await task(harness), 'HUMAN')
    const warning = await severity(harness, await task(harness), 'RULE', ['El plazo del embarque 3 no está confirmado.'])
    const pending = await severity(harness, await task(harness), 'RULE')
    const stopped = await task(harness)
    const blocked = await harness.board.suspendForIncident(ACTOR_A, stopped.id, 'inc-revision', 'Sin confirmar')

    const model = await harness.board.reviewTogether(ACTOR_A, [
      ready.id,
      warning.id,
      pending.id,
      blocked.id,
    ])

    expect(model.title).toBe('Revisar juntos')
    expect(model.note).toBe('Resultado por fila, sin Aprobar todo')
    expect(model.rows.map(row => row.state)).toEqual(['ready', 'warning', 'pending-verification', 'blocked'])
    expect(model.rows[0]).toMatchObject({ id: ready.id, decision: 'allow', warning: null })
    expect(model.rows[1]?.warning).toMatchObject({ code: 'DOUBT', text: 'El plazo del embarque 3 no está confirmado.' })
    expect(model.rows[1]?.warning?.confirmation).toMatch(/^Confirmo:/u)
    expect(model.rows[1]?.gestures).toBe(2)
    expect(model.rows[2]).toMatchObject({ id: pending.id, decision: 'allow' })
    expect(model.rows[3]).toMatchObject({ id: blocked.id, state: 'blocked', decision: 'skip', expected: null })
    expect(model.rows[3]?.block?.code).toBe('ROW_SUSPENDED')
    expect(model.summary).toEqual({ approved: 0, pending: 1, toReview: 3, blocked: 1 })
    // There is no batch decision to find, in the model or in the operations.
    expect('approveAll' in model).toBe(false)
    expect(Object.keys(reviewTogether).filter(name => /approveall/iu.test(name))).toEqual([])
    expect((harness.board as unknown as Record<string, unknown>)['approveAll']).toBeUndefined()
  })

  it('approves one row through the existing approval and leaves the sibling where it was', async () => {
    const harness = await bootBoard()
    const first = await severity(harness, await task(harness), 'HUMAN')
    const second = await severity(harness, await task(harness), 'HUMAN')

    const result = await harness.board.decideReviewRow(ACTOR_A, first.id, { decision: 'approve' })

    expect(result).toMatchObject({ id: first.id, decision: 'approved', warningConfirmed: false })
    expect(result.item.state).toBe('APROBADO')
    expect(approveEvents(result.item)).toHaveLength(1)
    const sibling = await harness.board.get(ACTOR_A, second.id)
    expect(sibling.state).toBe('PENDIENTE_CRITERIO')
    expect(sibling.approvedRevision).toBeNull()
    expect(approveEvents(sibling)).toHaveLength(0)

    // The next read of the same selection reports the decided row as approved
    // and keeps the sibling waiting, so no read implies a batch decision.
    const model = await harness.board.reviewTogether(ACTOR_A, [first.id, second.id])
    expect(model.rows[0]).toMatchObject({ state: 'blocked', decision: 'skip' })
    expect(model.rows[0]?.block?.code).toBe('ROW_ALREADY_APPROVED')
    expect(model.rows[1]?.state).toBe('ready')
    expect(model.summary).toMatchObject({ approved: 1, toReview: 1 })
  })

  it('refuses to approve a blocked row and writes nothing', async () => {
    const harness = await bootBoard()
    const stopped = await severity(harness, await task(harness), 'HUMAN')
    const blocked = await harness.board.suspendForIncident(ACTOR_A, stopped.id, 'inc-bloqueada', 'Sin confirmar')

    await expect(harness.board.decideReviewRow(ACTOR_A, blocked.id, { decision: 'approve' }))
      .rejects.toThrow(/REVIEW_ROW_BLOCKED/u)

    const stored = await harness.board.get(ACTOR_A, blocked.id)
    expect(stored.state).toBe('SUSPENDIDO')
    expect(stored.rowVersion).toBe(blocked.rowVersion)
    expect(approveEvents(stored)).toHaveLength(0)
  })

  it('requires the warning confirmation of that row before it may be approved', async () => {
    const harness = await bootBoard()
    const warned = await severity(harness, await task(harness), 'RULE', ['El plazo del embarque 3 no está confirmado.'])

    await expect(harness.board.decideReviewRow(ACTOR_A, warned.id, { decision: 'approve' }))
      .rejects.toThrow(/REVIEW_WARNING_UNCONFIRMED/u)
    const untouched = await harness.board.get(ACTOR_A, warned.id)
    expect(untouched.state).toBe('PENDIENTE_CRITERIO')
    expect(approveEvents(untouched)).toHaveLength(0)

    const approved = await harness.board.decideReviewRow(ACTOR_A, warned.id, {
      decision: 'approve',
      confirmWarning: true,
    })
    expect(approved.decision).toBe('approved')
    expect(approved.warningConfirmed).toBe(true)
    expect(approved.item.state).toBe('APROBADO')
  })

  it('records a skip and leaves the item exactly as it was', async () => {
    const harness = await bootBoard()
    const item = await severity(harness, await task(harness), 'HUMAN')

    const result = await harness.board.decideReviewRow(ACTOR_A, item.id, {
      decision: 'skip',
      reason: 'Lo veo mañana',
    })

    expect(result.decision).toBe('skipped')
    expect(result.item).toMatchObject({
      state: item.state,
      rowVersion: item.rowVersion,
      version: item.version,
      artifactHash: item.artifactHash,
      approvedRevision: null,
    })
    expect(result.item.events).toEqual(item.events)
    expect(approveEvents(result.item)).toHaveLength(0)
    expect(durableRows(harness.pool, 'review_results').size).toBe(1)

    // The skip is visible in the model as that row's own decision, and the row
    // still waits for a decision because the item did not move.
    const first = await harness.board.reviewTogether(ACTOR_A, [item.id])
    expect(first.rows[0]).toMatchObject({ id: item.id, state: 'ready', decision: 'skip' })

    // A skip is not a refusal: the person may still approve that row later.
    const approved = await harness.board.decideReviewRow(ACTOR_A, item.id, { decision: 'approve' })
    expect(approved.decision).toBe('approved')
    expect(approved.item.state).toBe('APROBADO')
    expect(durableRows(harness.pool, 'review_results').size).toBe(1)
  })

  it('reports a foreign item as a blocked row and refuses its decision', async () => {
    const harness = await bootBoard()
    const foreign = await severity(harness, await task(harness, ACTOR_B), 'HUMAN', [], ACTOR_B)

    const model = await harness.board.reviewTogether(ACTOR_A, [foreign.id])
    expect(model.rows[0]).toMatchObject({ id: foreign.id, state: 'blocked', decision: 'skip' })
    expect(model.rows[0]?.block?.code).toBe('ROW_NOT_VISIBLE')

    await expect(harness.board.decideReviewRow(ACTOR_A, foreign.id, { decision: 'skip' }))
      .rejects.toThrow(/NO_ACCESS/u)
    expect(durableRows(harness.pool, 'review_results').size).toBe(0)
  })
})
