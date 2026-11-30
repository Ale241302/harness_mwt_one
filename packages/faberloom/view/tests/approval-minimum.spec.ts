/**
 * W1.4a: the approval surface shows the minimum; removing an effect advances
 * the piece to N+1. The board enforces the approval itself (see
 * `board/tests/approval-minimum.spec.ts`).
 */
import { describe, expect, it, vi } from 'vitest'
import { approvalFingerprint, buildApprovalPreview } from '../src/approval.ts'
import { approveInput, EFFECTS, harness, item } from './approval-fixtures.ts'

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

  it('removes one effect as N+1', async () => {
    const before = item()
    const after = item({ version: 2, artifactHash: 'hash-2', effects: EFFECTS.filter(effect => effect.id !== 'e-order') })
    const saveEdits = vi.fn(async () => after)
    const view = harness({ get: async () => before, saveEdits, approve: vi.fn() })

    const removed = await view.boardRemoveApprovalEffect('item-1', 'e-order', 1, 1)
    expect(removed.version).toBe(2)
    expect(removed.effects.map(effect => effect.id)).toEqual(['e-mail', 'e-file'])
    expect(saveEdits).toHaveBeenCalledWith(expect.anything(), 'item-1', {
      expectedRowVersion: 1,
      baseVersion: 1,
      changes: { _approvalEffects: [EFFECTS[0], EFFECTS[2]] },
    })
  })

  it('writes the declared effects as N+1 and refuses a read-only identity', async () => {
    const before = item({ effects: [] })
    const after = item({ version: 2, artifactHash: 'hash-2' })
    const saveEdits = vi.fn(async () => after)
    const view = harness({ get: async () => before, saveEdits, approve: vi.fn() })
    const preview = await view.boardSetApprovalEffects('item-1', EFFECTS, 1, 1)
    expect(preview.version).toBe(2)
    expect(saveEdits).toHaveBeenCalledWith(expect.anything(), 'item-1', {
      expectedRowVersion: 1,
      baseVersion: 1,
      changes: { _approvalEffects: EFFECTS },
    })

    const readOnly = harness({ get: async () => before, saveEdits: vi.fn(), approve: vi.fn() }, { readOnly: true })
    await expect(readOnly.boardSetApprovalEffects('item-1', EFFECTS, 1, 1))
      .rejects.toThrow('read-only')
  })

  it('reports a missing effect instead of silently accepting the removal', async () => {
    const view = harness({ get: async () => item(), saveEdits: vi.fn(), approve: vi.fn() })
    await expect(view.boardRemoveApprovalEffect('item-1', 'nope', 1, 1))
      .rejects.toThrow('APPROVAL_EFFECT_NOT_FOUND')
  })

  it('refuses an effect without a recipient or without what stays written', () => {
    const noRecipient = item({ effects: [{ ...EFFECTS[0]!, recipient: '' }] })
    const preview = buildApprovalPreview(noRecipient)
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('destinatario')

    const noWritten = item({ effects: [{ ...EFFECTS[0]!, written: '' }] })
    expect(buildApprovalPreview(noWritten).canApprove).toBe(false)
    expect(buildApprovalPreview(noWritten).blockReason).toContain('queda escrito')
  })

  it('blocks a piece that is not waiting or that changed after review', () => {
    expect(buildApprovalPreview(item({ state: 'ESPERANDO_OTRO' })).blockReason).toContain('no está esperando')
    expect(buildApprovalPreview(item({ stale: true })).blockReason).toContain('cambió después')
  })

  it('refuses a piece that declares no effect at all', () => {
    const preview = buildApprovalPreview(item({ effects: [] }))
    expect(preview.declared).toBe(true)
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('no declara ningún efecto')
  })

  it('forwards the reviewed fingerprint through the view boundary', async () => {
    const current = item()
    const approve = vi.fn(async () => { throw new Error('STOP') })
    const view = harness({ get: async () => current, saveEdits: vi.fn(), approve })
    const input = approveInput(current, 'fp-review')
    await expect(view.boardApprove('item-1', input)).rejects.toThrow('STOP')
    expect(approve).toHaveBeenCalledWith(expect.anything(), 'item-1', expect.objectContaining({ expectedFingerprint: 'fp-review' }))
  })

  it('forwards the reviewed fingerprint through the execution boundary', async () => {
    const approveWithExecution = vi.fn(async () => { throw new Error('STOP') })
    const view = harness({ get: async () => item(), saveEdits: vi.fn(), approve: vi.fn(), approveWithExecution })
    await expect(view.boardApproveWithExecution('item-1', {
      expectedRowVersion: 1,
      expectedArtifactVersion: 1,
      expectedArtifactHash: 'hash-1',
      expectedFingerprint: 'fp-review',
      executionId: 'exec-1',
      actionType: 'mail.send',
      destination: 'compras@serra.example',
    })).rejects.toThrow('STOP')
    expect(approveWithExecution).toHaveBeenCalledWith(
      expect.anything(), 'item-1', expect.objectContaining({ expectedFingerprint: 'fp-review' }),
    )
  })

  it('forwards the reviewed fingerprint through the edits boundary', async () => {
    const approveWithEdits = vi.fn(async () => { throw new Error('STOP') })
    const view = harness({ get: async () => item(), saveEdits: vi.fn(), approve: vi.fn(), approveWithEdits })
    await expect(view.boardApproveWithEdits('item-1', {
      expectedRowVersion: 1,
      expectedArtifactVersion: 1,
      expectedArtifactHash: 'hash-1',
      expectedFingerprint: 'fp-review',
      baseVersion: 1,
      changes: { summary: 'otro' },
    })).rejects.toThrow('STOP')
    expect(approveWithEdits).toHaveBeenCalledWith(
      expect.anything(), 'item-1', expect.objectContaining({ expectedFingerprint: 'fp-review' }),
    )
  })

  it('reads the preview and treats a missing item as undefined', async () => {
    const view = harness({ get: async () => item(), saveEdits: vi.fn(), approve: vi.fn() })
    await expect(view.boardApprovalPreview('item-1')).resolves.toMatchObject({ itemId: 'item-1', canApprove: true })
    const missing = harness({ get: async () => { throw new Error('not found') }, saveEdits: vi.fn(), approve: vi.fn() })
    await expect(missing.boardApprovalPreview('missing')).resolves.toBeUndefined()
  })

  it('exposes the fingerprint helper with the same value as the preview', () => {
    const value = item()
    const preview = buildApprovalPreview(value)
    expect(approvalFingerprint(value.artifactHash, value.documentRef, preview.effects, preview.reads))
      .toBe(preview.fingerprint)
  })
})
