/**
 * W1.4b · the MWT.ONE write under the operation contract: attempt first,
 * confirmed result after, and no repeat of a confirmed write.
 */
import { describe, expect, it, vi } from 'vitest'
import { MemoryOperationStore, OperationLedger } from '@deepseek-ai/dsh-faberloom-board'
import { writeMwtOperation } from '../src/operation.ts'

const OWNER = 'compras2@sondelsa.com'
const IDENTITY = { itemId: 'item-2', stage: 'ETAPA-4', itemVersion: 2, pieceId: 'order-1', recipient: 'OC-900412' }

/** One ledger over the in-memory store. */
function harness() {
  const store = new MemoryOperationStore()
  return { store, ledger: new OperationLedger(store) }
}

describe('W1.4b MWT operation contract', () => {
  it('writes the attempt before the tool and the confirmed result after', async () => {
    const { ledger } = harness()
    const write = vi.fn(async () => ({ ref: 'PF-100' }))
    const outcome = await writeMwtOperation({ ledger, ownerId: OWNER, ...IDENTITY, write })
    expect(outcome.status).toBe('CONFIRMADA')
    const rows = await ledger.list('item-2')
    expect(rows[0]).toMatchObject({ status: 'CONFIRMADA', actionType: 'mwt.write', recipient: 'OC-900412' })
    expect(rows[0]?.attempt).not.toBeNull()
    expect(rows[0]?.result).toMatchObject({ status: 'CONFIRMADA', proof: 'PF-100' })
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('records a deterministic refusal as failed', async () => {
    const { ledger } = harness()
    const write = vi.fn(async () => ({ error: 'the portal refused the order' }))
    const outcome = await writeMwtOperation({ ledger, ownerId: OWNER, ...IDENTITY, write })
    expect(outcome.status).toBe('FALLIDA')
    expect((await ledger.list('item-2'))[0]?.status).toBe('FALLIDA')
  })

  it('a lost answer stays pending verification, never confirmed', async () => {
    const { ledger } = harness()
    const write = vi.fn(async () => { throw new Error('connection reset after submit') })
    const outcome = await writeMwtOperation({ ledger, ownerId: OWNER, ...IDENTITY, write })
    expect(outcome.status).toBe('POR_VERIFICAR')
    expect((await ledger.list('item-2'))[0]?.status).toBe('POR_VERIFICAR')
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('does not call the tool when the attempt cannot be written', async () => {
    const { store, ledger } = harness()
    store.failWrites = 'disk unavailable'
    const write = vi.fn(async () => ({ ref: 'PF-100' }))
    const outcome = await writeMwtOperation({ ledger, ownerId: OWNER, ...IDENTITY, write })
    expect(outcome.status).toBe('BLOQUEADA')
    expect(write).not.toHaveBeenCalled()
  })
})
