/**
 * W1.4b · the view reads the per-recipient operations and the persisted stage
 * aggregate; it does not recompute the state when the panel opens.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { MemoryOperationStore, OperationLedger } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'

/** Boot the view over a board that exposes the operation ledger. */
function harness(ledger: OperationLedger) {
  const ctx = {
    faberloomBoard: { operationLedger: async () => ledger },
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: () => () => {},
    logger: { warn: () => {}, info: () => {} },
    get: () => undefined,
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
}

describe('W1.4b operation read model', () => {
  it('returns the per-recipient states and the persisted aggregate', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const first = await ledger.plan(OWNER, {
      itemId: 'item-1', stage: 'ETAPA-3', itemVersion: 4, pieceId: 'mail-1', recipient: 'a@example.com', actionType: 'mail.send',
    })
    const second = await ledger.plan(OWNER, {
      itemId: 'item-1', stage: 'ETAPA-3', itemVersion: 4, pieceId: 'mail-1', recipient: 'b@example.com', actionType: 'mail.send',
    })
    await ledger.begin(OWNER, first.id, 'mail.send to a@example.com')
    await ledger.record(OWNER, first.id, { status: 'CONFIRMADA', proof: 'm-a' })
    await ledger.begin(OWNER, second.id, 'mail.send to b@example.com')

    const view = harness(ledger)
    const read = await view.boardOperations('item-1')
    expect(read.operations.map(operation => operation.status)).toEqual(['CONFIRMADA', 'EN_CURSO'])
    expect(read.aggregates).toEqual([expect.objectContaining({
      itemId: 'item-1', stage: 'ETAPA-3', itemVersion: 4, total: 2, confirmed: 1, inProgress: 1,
    })])
  })

  it('shows a confirmed-but-unwritten result as pending reconciliation', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, {
      itemId: 'item-2', stage: 'ETAPA-4', itemVersion: 1, pieceId: 'order-1', recipient: 'OC-1', actionType: 'mwt.write',
    })
    await ledger.begin(OWNER, operation.id, 'mwt.write to OC-1')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'PF-1' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')

    const view = harness(ledger)
    const read = await view.boardOperations('item-2')
    expect(read.operations[0]?.status).toBe('PENDIENTE_DE_RECONCILIAR')
    expect(read.aggregates[0]).toMatchObject({ total: 1, toReconcile: 1 })
  })
})
