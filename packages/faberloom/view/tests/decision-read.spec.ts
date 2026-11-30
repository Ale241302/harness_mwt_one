/**
 * W1.4a: a read that feeds the piece blocks approval with its system, time, and
 * detail; a contextual read leaves the error visible without blocking.
 */
import { describe, expect, it, vi } from 'vitest'
import { buildApprovalPreview } from '../src/approval.ts'
import { CONTEXT_FAILURE, FEEDING_FAILURE, harness, item } from './approval-fixtures.ts'

describe('W1.4a decision reads', () => {
  it('blocks approval when a feeding read failed and names the exits', () => {
    const preview = buildApprovalPreview(item({ reads: [FEEDING_FAILURE] }))
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('Saldo del cliente')
    expect(preview.blockReason).toContain('MWT.ONE')
    expect(preview.blockReason).toContain('timeout al consultar el saldo')
    expect(preview.exits).toContain('Corregir la lectura')
  })

  it('allows approval with a failed contextual read visible', () => {
    const preview = buildApprovalPreview(item({ reads: [CONTEXT_FAILURE] }))
    expect(preview.canApprove).toBe(true)
    expect(preview.blockReason).toBeNull()
    expect(preview.reads).toEqual([CONTEXT_FAILURE])
  })

  it('blocks an invalid role or status instead of degrading it to context ok', () => {
    const invalid = { ...FEEDING_FAILURE, role: 'otro' as never }
    const preview = buildApprovalPreview(item({ reads: [invalid] }))
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('rol o estado válido')
    const badStatus = { ...FEEDING_FAILURE, status: 'otro' as never }
    expect(buildApprovalPreview(item({ reads: [badStatus] })).canApprove).toBe(false)
  })

  it('marks a non-object read as invalid instead of reading it as a success', () => {
    const preview = buildApprovalPreview(item({ content: { _approvalEffects: [], _decisionReads: ['basura', null] } }))
    expect(preview.reads.every(read => read.role === 'invalid' && read.status === 'invalid')).toBe(true)
    expect(preview.canApprove).toBe(false)
  })

  it('records a read as the next version', async () => {
    const before = item()
    const after = item({ version: 2, artifactHash: 'hash-2', reads: [FEEDING_FAILURE] })
    const saveEdits = vi.fn(async () => after)
    const view = harness({ get: async () => before, saveEdits, approve: vi.fn() })
    const preview = await view.boardRecordDecisionRead('item-1', FEEDING_FAILURE, 1, 1)
    expect(preview.version).toBe(2)
    expect(preview.reads).toEqual([FEEDING_FAILURE])
    expect(saveEdits).toHaveBeenCalledWith(expect.anything(), 'item-1', {
      expectedRowVersion: 1,
      baseVersion: 1,
      changes: { _decisionReads: [FEEDING_FAILURE] },
    })
  })
})
