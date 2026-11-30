/**
 * W1.4b · the operation ledger is durable and a repeated key never creates a
 * second identity or repeats a confirmation.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomBoard, { MemoryOperationStore, OperationLedger } from '../src/index.ts'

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
})
