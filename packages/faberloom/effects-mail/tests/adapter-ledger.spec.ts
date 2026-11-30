/**
 * W1.4b · when the board exposes the operation ledger, the mail adapter writes
 * the attempt before the provider and records the result after. A blocked
 * attempt never reaches the provider; a confirmed send whose result cannot be
 * written leaves the operation pending reconciliation.
 */
import { describe, expect, it, vi } from 'vitest'
import { MemoryOperationStore, OperationLedger, type FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { mailEffectAdapter } from '../src/index.ts'

const ITEM = {
  id: 'item-1',
  title: 'Proforma PF 2520-2026',
  state: 'EJECUCION_PENDIENTE',
  version: 2,
  approvedRevision: 2,
  revisions: [
    { version: 1, summary: 'borrador', evidence: ['oc:1'], documentRef: null },
    { version: 2, summary: 'Proforma aprobada', evidence: ['oc:505288'], documentRef: null },
  ],
} as unknown as FaberLoomBoardItem

const DISPATCH = {
  effectKey: 'e'.repeat(64),
  executionId: 'exec-1',
  itemId: 'item-1',
  ownerId: 'owner@test',
  companyId: 'co-sonepart',
  actionType: 'mail.send',
  destination: 'a@eguisa.com, b@eguisa.com',
  idempotencyKey: 'idem-1',
  attempt: 1,
  stage: 'ETAPA-3',
  itemVersion: 2,
} as const

/** A board that exposes the ledger and a controllable provider. */
function harness() {
  const store = new MemoryOperationStore()
  const ledger = new OperationLedger(store)
  const sendMail = vi.fn(async () => ({ messageId: '<mail-1@eguisa>' }))
  const board = { get: vi.fn(async () => ITEM), operationLedger: vi.fn(async () => ledger) }
  return { store, ledger, sendMail, adapter: mailEffectAdapter(board, { sendMail }, 'mail.send') }
}

describe('W1.4b mail adapter operation contract', () => {
  it('does not call the provider when the attempt cannot be written', async () => {
    const { store, sendMail, adapter } = harness()
    store.failWrites = 'disk unavailable'
    await expect(adapter.send(DISPATCH, { signal: new AbortController().signal }))
      .resolves.toMatchObject({ status: 'FALLIDO' })
    expect(sendMail).not.toHaveBeenCalled()
  })

  it('sends one operation per recipient and confirms when all answer', async () => {
    const { ledger, sendMail, adapter } = harness()
    const result = await adapter.send(DISPATCH, { signal: new AbortController().signal })
    expect(result.status).toBe('CONFIRMADO')
    expect(sendMail).toHaveBeenCalledTimes(2)
    const rows = await ledger.list('item-1')
    expect(rows.map(row => row.status)).toEqual(['CONFIRMADA', 'CONFIRMADA'])
    expect(rows.map(row => row.recipient)).toEqual(['a@eguisa.com', 'b@eguisa.com'])
  })

  it('leaves the confirmed recipient pending when the result cannot be written', async () => {
    const { store, ledger, sendMail, adapter } = harness()
    sendMail.mockImplementation(async () => {
      store.failWrites = 'disk full'
      return { messageId: '<mail-1@eguisa>' }
    })
    await expect(adapter.send(DISPATCH, { signal: new AbortController().signal })).rejects.toThrow('EFFECT_UNCERTAIN')
    const rows = await ledger.list('item-1')
    expect(rows.every(row => row.status === 'PENDIENTE_DE_RECONCILIAR')).toBe(true)
    expect(sendMail).toHaveBeenCalledTimes(2)
  })

  it('deduplicates repeated recipients before planning', async () => {
    const { ledger, sendMail, adapter } = harness()
    const result = await adapter.send({ ...DISPATCH, destination: 'a@eguisa.com, a@eguisa.com' }, { signal: new AbortController().signal })
    expect(result.status).toBe('CONFIRMADO')
    expect(sendMail).toHaveBeenCalledTimes(1)
    expect(await ledger.list('item-1')).toHaveLength(1)
  })

  it('fails closed when the board does not expose the ledger', async () => {
    const sendMail = vi.fn(async () => ({ messageId: '<mail-1@eguisa>' }))
    const adapter = mailEffectAdapter({ get: async () => ITEM }, { sendMail }, 'mail.send')
    await expect(adapter.send(DISPATCH, { signal: new AbortController().signal }))
      .resolves.toMatchObject({ status: 'FALLIDO', detail: expect.stringContaining('OPERATION_LEDGER_UNAVAILABLE') as string })
    expect(sendMail).not.toHaveBeenCalled()
  })
})
