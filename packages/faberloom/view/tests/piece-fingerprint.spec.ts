/**
 * W1.4a: the fingerprint covers the artifact, its effects, and its reads.
 * Changing the document or the shell changes it, and an approval that names
 * the old shell is refused.
 */
import { describe, expect, it, vi } from 'vitest'
import { buildApprovalPreview } from '../src/approval.ts'
import { approveInput, EFFECTS, fingerprintOf, harness, item } from './approval-fixtures.ts'

describe('W1.4a piece fingerprint', () => {
  it('changes when the document changes', () => {
    const first = item()
    const second = item({ artifactHash: 'hash-2', content: { summary: 'Otra prosa', _approvalEffects: first.content['_approvalEffects'] } })
    expect(fingerprintOf(first)).not.toBe(fingerprintOf(second))
  })

  it('changes when an effect changes', () => {
    const first = item()
    const second = item({ effects: [{ ...EFFECTS[0]!, recipient: 'otro@example.com' }] })
    expect(fingerprintOf(first)).not.toBe(fingerprintOf(second))
  })

  it('refuses an approval that names a stale fingerprint and requires one', async () => {
    const current = item()
    const approve = vi.fn()
    const view = harness({ get: async () => current, saveEdits: vi.fn(), approve })
    const reviewed = approveInput(current)

    await expect(view.boardApprove('item-1', { ...reviewed, expectedFingerprint: 'fingerprint-vieja' }))
      .rejects.toThrow('APPROVAL_FINGERPRINT_STALE')
    await expect(view.boardApprove('item-1', {
      expectedRowVersion: reviewed.expectedRowVersion,
      expectedArtifactVersion: reviewed.expectedArtifactVersion,
      expectedArtifactHash: reviewed.expectedArtifactHash,
    })).rejects.toThrow('APPROVAL_FINGERPRINT_REQUIRED')
    expect(approve).not.toHaveBeenCalled()
  })

  it('keeps a legacy piece without the F01 contract on its existing path', () => {
    const legacy = item({ content: { summary: 'sin contrato' } })
    const preview = buildApprovalPreview(legacy)
    expect(preview.declared).toBe(false)
    expect(preview.canApprove).toBe(true)
  })
})
