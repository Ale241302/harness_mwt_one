/**
 * W1.4b · the operation ledger is durable and a repeated key never creates a
 * second identity or repeats a confirmation.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomBoard from '../src/index.ts'
import { MemoryOperationStore, OperationLedger, sendWithOperation, type OperationAggregate } from '../src/operations.ts'

const OWNER = 'compras2@sondelsa.com'
const INPUT = {
  itemId: 'item-1', stage: 'ETAPA-3', itemVersion: 4, pieceId: 'mail-1',
  recipient: 'a@example.com', actionType: 'mail.send',
}

/** Boot the board over one storage pool. */
async function boot(pool: MemoryMediaPool) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomBoard)
  return ctx.faberloomBoard
}

describe('W1.4b durable operation ledger', () => {
  it('survives a restart with its result and persisted aggregate', async () => {
    const pool = new MemoryMediaPool()
    const first = await boot(pool)
    const ledger = await first.operationLedger()
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    await ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' })

    const second = await boot(pool)
    const reopened = await second.operationLedger()
    expect((await reopened.list('item-1'))[0]).toMatchObject({
      status: 'CONFIRMADA',
      recipient: 'a@example.com',
      result: { status: 'CONFIRMADA', proof: 'm-1' },
    })
    expect((await reopened.aggregates('item-1'))[0]).toMatchObject({ total: 1, confirmed: 1, inProgress: 0 })
  })

  it('returns the existing operation for a repeated key and refuses to start it again', async () => {
    const ledger = await (await boot(new MemoryMediaPool())).operationLedger()
    const first = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, first.id, 'mail.send to a@example.com')
    await ledger.record(OWNER, first.id, { status: 'CONFIRMADA', proof: 'm-1' })

    const again = await ledger.plan(OWNER, INPUT)
    expect(again.id).toBe(first.id)
    expect(again.status).toBe('CONFIRMADA')
    await expect(ledger.begin(OWNER, first.id, 'again')).rejects.toThrow('OPERATION_ALREADY_STARTED')
  })

  it('refuses another owner, an unwritten attempt, a record before running, and cancel after running', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    await expect(ledger.begin('otro@test', operation.id, 'x')).rejects.toThrow('OPERATION_NOT_OWNER')
    await expect(ledger.record(OWNER, operation.id, { status: 'CONFIRMADA' })).rejects.toThrow('OPERATION_NOT_RUNNING')

    store.failWrites = 'disk unavailable'
    await expect(ledger.begin(OWNER, operation.id, 'x')).rejects.toThrow('OPERATION_ATTEMPT_NOT_WRITTEN')
    store.failWrites = null

    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    await ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' })
    const cancelled = await ledger.cancel(OWNER, operation.id, 'late')
    expect(cancelled.status).toBe('CONFIRMADA')
  })

  it('reopens a failed operation for exactly one retry', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'first')
    await ledger.record(OWNER, operation.id, { status: 'FALLIDA', detail: 'refused' })
    const reopened = await ledger.plan(OWNER, INPUT)
    expect(reopened.status).toBe('POR_EJECUTAR')
    await ledger.begin(OWNER, reopened.id, 'second')
    const confirmed = await ledger.record(OWNER, reopened.id, { status: 'CONFIRMADA', proof: 'm-2' })
    expect(confirmed.status).toBe('CONFIRMADA')
  })

  it('reconciles an in-flight row with a verified result and lists only its item', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    const verified = await ledger.reconcile(OWNER, operation.id, { status: 'POR_VERIFICAR', detail: 'crash' })
    expect(verified.status).toBe('POR_VERIFICAR')
    expect((await ledger.list('item-1')).map(row => row.id)).toEqual([operation.id])
    expect(await ledger.list('other')).toEqual([])
  })

  it('resolves a row pending verification with the operator result', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    await ledger.record(OWNER, operation.id, { status: 'POR_VERIFICAR', detail: 'timeout' })
    const verified = await ledger.reconcile(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' })
    expect(verified.status).toBe('CONFIRMADA')
    expect(verified.result?.proof).toBe('m-1')
  })

  it('uses the operator result over a pending uncertain write', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'POR_VERIFICAR', detail: 'timeout' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    store.failWrites = null
    const verified = await ledger.reconcile(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' })
    expect(verified.status).toBe('CONFIRMADA')
  })

  it('repairs a definitive pending result without letting the operator rewrite it', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    store.failWrites = null
    const repaired = await ledger.reconcile(OWNER, operation.id, { status: 'FALLIDA', detail: 'operator doubt' })
    expect(repaired.status).toBe('CONFIRMADA')
    expect(repaired.result?.proof).toBe('m-1')
    expect((await ledger.list('item-1'))[0]?.status).toBe('CONFIRMADA')
  })

  it('returns the durable row when reconciling without a result and no pending write', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    await ledger.record(OWNER, operation.id, { status: 'POR_VERIFICAR', detail: 'timeout' })
    const unchanged = await ledger.reconcile(OWNER, operation.id)
    expect(unchanged.status).toBe('POR_VERIFICAR')
  })

  it('persists an uncertain pending result when reconciling without a new status', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'mail.send to a@example.com')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'POR_VERIFICAR', detail: 'timeout' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    await expect(ledger.reconcile(OWNER, operation.id)).rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    store.failWrites = null
    const persisted = await ledger.reconcile(OWNER, operation.id)
    expect(persisted.status).toBe('POR_VERIFICAR')
    expect((await ledger.list('item-1'))[0]?.status).toBe('POR_VERIFICAR')
  })

  it('reports a cancel that cannot be written', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    store.failWrites = 'disk full'
    await expect(ledger.cancel(OWNER, operation.id, 'removed')).rejects.toMatchObject({ code: 'OPERATION_NOT_PERSISTED' })
  })

  it('reports a missing key as not found when beginning or cancelling', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    await expect(ledger.begin(OWNER, 'missing', 'x')).rejects.toMatchObject({ code: 'OPERATION_NOT_FOUND' })
    await expect(ledger.cancel(OWNER, 'missing', 'x')).rejects.toMatchObject({ code: 'OPERATION_NOT_FOUND' })
  })

  it('returns the existing row when create races with another plan', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    const duplicate = await store.create(operation.id, { ...operation, status: 'CONFIRMADA' })
    expect(duplicate.status).toBe('POR_EJECUTAR')
  })

  it('refuses a plan, record, reconcile, and cancel from another owner', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    const operation = await ledger.plan(OWNER, INPUT)
    await expect(ledger.plan('otro@test', INPUT)).rejects.toThrow('OPERATION_NOT_OWNER')
    await expect(ledger.record('otro@test', operation.id, { status: 'CONFIRMADA' })).rejects.toThrow('OPERATION_NOT_OWNER')
    await expect(ledger.reconcile('otro@test', operation.id)).rejects.toThrow('OPERATION_NOT_OWNER')
    await expect(ledger.cancel('otro@test', operation.id, 'x')).rejects.toThrow('OPERATION_NOT_OWNER')
  })

  it('refuses an unknown key and a reconcile over something that is not running', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    await expect(ledger.begin(OWNER, 'missing', 'x')).rejects.toThrow('OPERATION_NOT_FOUND')
    const operation = await ledger.plan(OWNER, INPUT)
    await expect(ledger.reconcile(OWNER, operation.id, { status: 'CONFIRMADA' })).rejects.toThrow('OPERATION_NOT_RUNNING')
  })

  it('refuses to plan when the store cannot write the attempt', async () => {
    const store = new MemoryOperationStore()
    store.failWrites = 'disk unavailable'
    const ledger = new OperationLedger(store)
    await expect(ledger.plan(OWNER, INPUT)).rejects.toThrow('OPERATION_ATTEMPT_NOT_WRITTEN')
    const outcome = await sendWithOperation(ledger, {
      ...INPUT, ownerId: OWNER, send: async () => ({ status: 'CONFIRMADO' }),
    })
    expect(outcome.status).toBe('BLOQUEADA')
  })

  it('reads the persisted aggregate of one item', async () => {
    const ledger = new OperationLedger(new MemoryOperationStore())
    await ledger.plan(OWNER, INPUT)
    expect(await ledger.aggregates('item-1')).toHaveLength(1)
    expect(await ledger.aggregates('other')).toEqual([])
  })

  it('reports a failed aggregate write without failing the operation', async () => {
    class FailingAggregateStore extends MemoryOperationStore {
      override async putAggregate(): Promise<void> { throw new Error('aggregate disk full') }
    }
    const errors: string[] = []
    const ledger = new OperationLedger(new FailingAggregateStore(), undefined, undefined, message => errors.push(message))
    const operation = await ledger.plan(OWNER, INPUT)
    expect(operation.status).toBe('POR_EJECUTAR')
    expect(errors[0]).toContain('aggregate disk full')
  })

  it('synthesizes an aggregate when the persisted row is missing', async () => {
    class NoAggregatesStore extends MemoryOperationStore {
      override async aggregateEntries(): Promise<readonly (readonly [string, OperationAggregate])[]> { return [] }
    }
    const store = new NoAggregatesStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'first')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    expect((await ledger.aggregates('item-1'))[0]).toMatchObject({ total: 1, toReconcile: 1 })
  })

  it('keeps the pending result when the reconcile write also fails', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const operation = await ledger.plan(OWNER, INPUT)
    await ledger.begin(OWNER, operation.id, 'first')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, operation.id, { status: 'CONFIRMADA', proof: 'm-1' }))
      .rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    await expect(ledger.reconcile(OWNER, operation.id)).rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    store.failWrites = null
    const reconciled = await ledger.reconcile(OWNER, operation.id)
    expect(reconciled.status).toBe('CONFIRMADA')
  })

  it('excludes a pending result that belongs to another item', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const first = await ledger.plan(OWNER, INPUT)
    const second = await ledger.plan(OWNER, { ...INPUT, itemId: 'item-2' })
    await ledger.begin(OWNER, first.id, 'first')
    await ledger.begin(OWNER, second.id, 'second')
    store.failWrites = 'disk full'
    await expect(ledger.record(OWNER, second.id, { status: 'CONFIRMADA', proof: 'm-2' })).rejects.toThrow('OPERATION_RESULT_NOT_PERSISTED')
    expect((await ledger.list('item-1')).map(row => row.id)).toEqual([first.id])
    expect((await ledger.list('item-2'))[0]?.status).toBe('PENDIENTE_DE_RECONCILIAR')
  })

  it('maps every send outcome and never sends a confirmed, running, or cancelled operation', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    const base = { ownerId: OWNER, itemId: 'item-send', stage: 'ETAPA-3', itemVersion: 1, pieceId: 'p-1', actionType: 'mail.send' }
    const send = (recipient: string, result: { status: 'CONFIRMADO' | 'FALLIDO'; proof?: string; detail?: string }) => ({
      ...base, recipient, send: async () => result,
    })

    expect((await sendWithOperation(ledger, send('a@example.com', { status: 'CONFIRMADO', proof: 'm-a' }))).status).toBe('CONFIRMADA')
    expect((await sendWithOperation(ledger, send('b@example.com', { status: 'FALLIDO', detail: 'refused' }))).status).toBe('FALLIDA')
    const lost = await sendWithOperation(ledger, {
      ...base, recipient: 'c@example.com', send: async () => { throw new Error('lost') },
    })
    expect(lost.status).toBe('POR_VERIFICAR')

    const confirmed = await sendWithOperation(ledger, send('a@example.com', { status: 'CONFIRMADO' }))
    expect(confirmed.status).toBe('CONFIRMADA')

    const running = await ledger.plan(OWNER, { ...base, recipient: 'd@example.com' })
    await ledger.begin(OWNER, running.id, 'x')
    expect((await sendWithOperation(ledger, send('d@example.com', { status: 'CONFIRMADO' }))).status).toBe('POR_VERIFICAR')

    const cancelledOp = await ledger.plan(OWNER, { ...base, recipient: 'e@example.com' })
    await ledger.cancel(OWNER, cancelledOp.id, 'removed')
    expect((await sendWithOperation(ledger, send('e@example.com', { status: 'CONFIRMADO' }))).status).toBe('BLOQUEADA')

    const pendingOp = await ledger.plan(OWNER, { ...base, recipient: 'f@example.com' })
    const pending = await sendWithOperation(ledger, {
      ...base, recipient: 'f@example.com', send: async () => { store.failWrites = 'disk full'; return { status: 'CONFIRMADO', proof: 'm-f' } },
    })
    expect(pending.status).toBe('PENDIENTE_DE_RECONCILIAR')
    expect(pendingOp.id).toBeDefined()
  })

  it('refuses to start when the attempt update fails', async () => {
    const store = new MemoryOperationStore()
    const ledger = new OperationLedger(store)
    await ledger.plan(OWNER, INPUT)
    store.failWrites = 'disk unavailable'
    const send = async () => ({ status: 'CONFIRMADO' as const })
    const outcome = await sendWithOperation(ledger, { ...INPUT, ownerId: OWNER, send })
    expect(outcome.status).toBe('BLOQUEADA')
  })
})
