/**
 * W1.4a: the approval surface shows the minimum and refuses to approve without
 * it. S11.1 uses three effects; removing one advances the piece to N+1.
 */
import { describe, expect, it, vi } from 'vitest'
import { buildApprovalPreview } from '../src/approval.ts'
import { approveInput, EFFECTS, fingerprintOf, harness, item } from './approval-fixtures.ts'

describe('W1.4a approval minimum', () => {
  it('shows stage, version, three effects, recipients, undo, and what stays written', () => {
    const preview = buildApprovalPreview(item())
    expect(preview).toMatchObject({
      itemId: 'item-1',
      stage: 'PENDIENTE_CRITERIO',
      version: 1,
      declared: true,
      canApprove: true,
      blockReason: null,
      reversible: false,
    })
    expect(preview.effects).toHaveLength(3)
    expect(preview.recipients).toEqual(['compras@serra.example', 'MWT.ONE'])
    expect(preview.written).toHaveLength(3)
  })

  it('removes one effect as N+1 and invalidates the fingerprint of N', async () => {
    const before = item()
    const after = item({ version: 2, artifactHash: 'hash-2', effects: EFFECTS.filter(effect => effect.id !== 'e-order') })
    let current = before
    const get = vi.fn(async () => current)
    const saveEdits = vi.fn(async () => { current = after; return after })
    const approve = vi.fn()
    const view = harness({ get, saveEdits, approve })

    const removed = await view.boardRemoveApprovalEffect('item-1', 'e-order', 1, 1)
    expect(removed.version).toBe(2)
    expect(removed.effects.map(effect => effect.id)).toEqual(['e-mail', 'e-file'])
    expect(saveEdits).toHaveBeenCalledWith(expect.anything(), 'item-1', {
      expectedRowVersion: 1,
      baseVersion: 1,
      changes: { _approvalEffects: [EFFECTS[0], EFFECTS[2]] },
    })

    await expect(view.boardApprove('item-1', approveInput(after, fingerprintOf(before))))
      .rejects.toThrow('APPROVAL_FINGERPRINT_STALE')
    expect(approve).not.toHaveBeenCalled()
  })

  it('refuses an effect without a recipient or without what stays written', async () => {
    const noRecipient = item({ effects: [{ ...EFFECTS[0]!, recipient: '' }] })
    const preview = buildApprovalPreview(noRecipient)
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('destinatario')

    const approve = vi.fn()
    const view = harness({ get: async () => noRecipient, saveEdits: vi.fn(), approve })
    await expect(view.boardApprove('item-1', approveInput(noRecipient)))
      .rejects.toThrow('APPROVAL_MINIMUM')
    expect(approve).not.toHaveBeenCalled()

    const noWritten = item({ effects: [{ ...EFFECTS[0]!, written: '' }] })
    expect(buildApprovalPreview(noWritten).blockReason).toContain('queda escrito')
  })

  it('refuses a piece that declares no effect at all', async () => {
    const empty = item({ effects: [] })
    const preview = buildApprovalPreview(empty)
    expect(preview.declared).toBe(true)
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('no declara ningún efecto')
  })
})
