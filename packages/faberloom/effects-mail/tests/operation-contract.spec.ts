/**
 * W1.4b · the five acceptances of ANATOMIA §9.3, by engine: attempt before the
 * effect, confirmed never resent, uncertain verified, partial aggregate, and
 * cancel only what has not run.
 */
import { describe, expect, it, vi } from 'vitest'
import { MemoryOperationStore, OperationLedger } from '@deepseek-ai/dsh-faberloom-board'
import { sendMailOperations } from '../src/operation.ts'

const OWNER = 'compras2@sondelsa.com'
const IDENTITY = { itemId: 'item-1', stage: 'ETAPA-3', itemVersion: 4, pieceId: 'mail-1' }

/** One ledger over the in-memory store. */
function harness() {
  const store = new MemoryOperationStore()
  return { store, ledger: new OperationLedger(store) }
}

describe('W1.4b mail operation contract', () => {
  it('does not resend a confirmed operation when the same key is planned again', async () => {
    const { ledger } = harness()
    const send = vi.fn(async () => ({ messageId: 'm-1' }))
    const input = { ledger, ownerId: OWNER, ...IDENTITY, recipients: ['a@example.com'], send }
    const [first] = await sendMailOperations(input)
    const [again] = await sendMailOperations(input)
    expect(first?.status).toBe('CONFIRMADA')
    expect(again?.status).toBe('CONFIRMADA')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does not execute when the attempt cannot be written', async () => {
    const { store, ledger } = harness()
    const operation = await ledger.plan(OWNER, { ...IDENTITY, recipient: 'a@example.com', actionType: 'mail.send' })
    store.failWrites = 'disk unavailable'
    const send = vi.fn(async () => ({ messageId: 'm1' }))
    const [outcome] = await sendMailOperations({ ledger, ownerId: OWNER, ...IDENTITY, recipients: ['a@example.com'], send })
    expect(outcome?.status).toBe('BLOQUEADA')
    expect(outcome?.reason).toContain('OPERATION_ATTEMPT_NOT_WRITTEN')
    expect(send).not.toHaveBeenCalled()
    expect(operation.status).toBe('POR_EJECUTAR')
  })

  it('does not send while an operation is already in progress or cancelled', async () => {
    const { ledger } = harness()
    const inFlight = await ledger.plan(OWNER, { ...IDENTITY, recipient: 'a@example.com', actionType: 'mail.send' })
    await ledger.begin(OWNER, inFlight.id, 'first')
    const send = vi.fn(async () => ({ messageId: 'm1' }))
    const [running] = await sendMailOperations({ ledger, ownerId: OWNER, ...IDENTITY, recipients: ['a@example.com'], send })
    expect(running?.status).toBe('POR_VERIFICAR')
    expect(send).not.toHaveBeenCalled()

    const cancelledOp = await ledger.plan(OWNER, { ...IDENTITY, recipient: 'b@example.com', actionType: 'mail.send' })
    await ledger.cancel(OWNER, cancelledOp.id, 'removed')
    const [cancelled] = await sendMailOperations({ ledger, ownerId: OWNER, ...IDENTITY, recipients: ['b@example.com'], send })
    expect(cancelled?.status).toBe('BLOQUEADA')
    expect(send).not.toHaveBeenCalled()
  })

  it('keeps a confirmed message pending reconciliation and repairs it without resending', async () => {
    const { store, ledger } = harness()
    const send = vi.fn(async () => {
      // The attempt is already written; the provider confirms, then the result
      // write fails.
      const inFlight = await ledger.list('item-1')
      expect(inFlight[0]?.status).toBe('EN_CURSO')
      store.failWrites = 'disk full'
      return { messageId: 'm-confirmed' }
    })
    const [outcome] = await sendMailOperations({ ledger, ownerId: OWNER, ...IDENTITY, recipients: ['a@example.com'], send })
    expect(outcome?.status).toBe('PENDIENTE_DE_RECONCILIAR')
    const pending = await ledger.list('item-1')
    expect(pending[0]?.status).toBe('PENDIENTE_DE_RECONCILIAR')
    expect(pending[0]?.result?.status).toBe('CONFIRMADA')
    expect((await ledger.aggregates('item-1'))[0]).toMatchObject({ total: 1, toReconcile: 1 })

    store.failWrites = null
    const reconciled = await ledger.reconcile(OWNER, pending[0]!.id)
    expect(reconciled.status).toBe('CONFIRMADA')
    expect(send).toHaveBeenCalledTimes(1)
    expect((await ledger.aggregates('item-1'))[0]).toMatchObject({ confirmed: 1, toReconcile: 0 })
  })

  it('leaves an uncertain send for verification and does not retry it', async () => {
    const { ledger } = harness()
    const send = vi.fn(async () => { throw new Error('socket closed after write') })
    const [outcome] = await sendMailOperations({ ledger, ownerId: OWNER, ...IDENTITY, recipients: ['a@example.com'], send })
    expect(outcome?.status).toBe('POR_VERIFICAR')
    const rows = await ledger.list('item-1')
    expect(rows[0]?.status).toBe('POR_VERIFICAR')
    expect(rows[0]?.attempt).not.toBeNull()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('records 2 of 3 confirmed with the third pending verification', async () => {
    const { ledger } = harness()
    const send = vi.fn(async (recipient: string) => {
      if (recipient === 'c@example.com') throw new Error('timeout')
      return { messageId: `m-${recipient}` }
    })
    const outcomes = await sendMailOperations({
      ledger, ownerId: OWNER, ...IDENTITY, recipients: ['a@example.com', 'b@example.com', 'c@example.com'], send,
    })
    expect(outcomes.map(outcome => outcome.status)).toEqual(['CONFIRMADA', 'CONFIRMADA', 'POR_VERIFICAR'])
    expect(await ledger.aggregates('item-1')).toEqual([expect.objectContaining({
      total: 3, confirmed: 2, toVerify: 1, failed: 0, cancelled: 0,
    })])
    expect(send).toHaveBeenCalledTimes(3)
  })

  it('cancels only what has not run; the confirmed one stays confirmed', async () => {
    const { ledger } = harness()
    const first = await ledger.plan(OWNER, { ...IDENTITY, recipient: 'a@example.com', actionType: 'mail.send' })
    const second = await ledger.plan(OWNER, { ...IDENTITY, recipient: 'b@example.com', actionType: 'mail.send' })
    await ledger.begin(OWNER, first.id, 'mail.send to a@example.com')
    const confirmed = await ledger.record(OWNER, first.id, { status: 'CONFIRMADA', proof: 'm-a' })
    const cancelled = await ledger.cancel(OWNER, second.id, 'the operator removed the recipient')

    expect(confirmed.status).toBe('CONFIRMADA')
    expect(cancelled.status).toBe('CANCELADA')
    expect(cancelled.reason).toBe('the operator removed the recipient')
    expect(await ledger.aggregates('item-1')).toEqual([expect.objectContaining({
      total: 2, confirmed: 1, cancelled: 1, failed: 0, toVerify: 0,
    })])
  })
})
