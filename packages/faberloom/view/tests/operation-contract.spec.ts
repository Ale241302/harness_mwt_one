/**
 * W1.4b · the view reads the per-recipient operations and the persisted stage
 * aggregate; it does not recompute the state when the panel opens.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { MemoryOperationStore, OperationLedger } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'

/** Boot the view over a board that exposes the operation ledger. */
function harness(
  ledger: OperationLedger,
  options: { readonly readOnly?: boolean; readonly get?: () => Promise<unknown> } = {},
) {
  const ctx = {
    faberloomBoard: {
      get: options.get ?? (async () => ({})),
      operationLedger: async () => ledger,
    },
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: () => () => {},
    logger: { warn: () => {}, info: () => {} },
    get: () => undefined,
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: options.readOnly ?? false })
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

  it('refuses the ledger of an item the caller cannot read', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operationLedger = vi.fn(async () => ledger)
    const ctx = {
      faberloomBoard: { get: async () => { throw new Error('NO_ACCESS') }, operationLedger },
      provide: () => {}, reflect: { provide: () => {} },
      effect: (run: () => unknown) => { run(); return () => {} },
      on: () => () => {}, logger: { warn: () => {}, info: () => {} }, get: () => undefined,
    } as unknown as Context
    const view = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
    await expect(view.boardOperations('other-item')).rejects.toThrow('NO_ACCESS')
    expect(operationLedger).not.toHaveBeenCalled()
  })

  it('reconciles a confirmed-but-unwritten result from the view without resending', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, {
      itemId: 'item-4', stage: 'ETAPA-6', itemVersion: 2, pieceId: 'mail-2', recipient: 'b@example.com', actionType: 'mail.send',
    })
    await ledger.begin(OWNER, operation.id, 'mail.send to b@example.com')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-2' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    store.failWrites = null
    const view = harness(ledger)
    expect((await view.boardOperations('item-4')).operations[0]?.status).toBe('PENDIENTE_DE_RECONCILIAR')
    const read = await view.boardReconcileOperation('item-4', operation.id, 'CONFIRMADA', 'm-2')
    expect(read.operations[0]?.status).toBe('CONFIRMADA')
    expect(read.operations[0]?.result?.proof).toBe('m-2')
    expect(read.aggregates[0]).toMatchObject({ total: 1, confirmed: 1, toReconcile: 0 })
  })

  it('reconciles an in-flight operation with a result and refuses a read-only identity', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operation = await ledger.plan(OWNER, {
      itemId: 'item-3', stage: 'ETAPA-5', itemVersion: 1, pieceId: 'mail-1', recipient: 'a@example.com', actionType: 'mail.send',
    })
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    const view = harness(ledger)
    const read = await view.boardReconcileOperation('item-3', operation.id, 'CONFIRMADA', 'm-1')
    expect(read.operations[0]?.status).toBe('CONFIRMADA')

    const readOnly = harness(ledger, { readOnly: true })
    await expect(readOnly.boardReconcileOperation('item-3', operation.id, 'CONFIRMADA'))
      .rejects.toThrow('read-only')
  })
})
