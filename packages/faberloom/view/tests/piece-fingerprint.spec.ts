/**
 * W1.4a: the fingerprint covers the artifact, its document, its effects, and
 * its reads. The board refuses an approval that names a different shell.
 */
import { describe, expect, it } from 'vitest'
import { buildApprovalPreview, readsOf } from '../src/approval.ts'
import { EFFECTS, FEEDING_FAILURE, fingerprintOf, item } from './approval-fixtures.ts'

describe('W1.4a piece fingerprint', () => {
  it('changes when the artifact changes', () => {
    const first = item()
    const second = item({ artifactHash: 'hash-2' })
    expect(fingerprintOf(first)).not.toBe(fingerprintOf(second))
  })

  it('changes when an effect changes', () => {
    const first = item()
    const second = item({ effects: [{ ...EFFECTS[0]!, recipient: 'otro@example.com' }] })
    expect(fingerprintOf(first)).not.toBe(fingerprintOf(second))
  })

  it('changes when a read changes', () => {
    const first = item()
    const second = item({ reads: [FEEDING_FAILURE] })
    expect(fingerprintOf(first)).not.toBe(fingerprintOf(second))
  })

  it('covers the document reference carried by the revision', () => {
    const first = item({ revisions: [{ documentRef: 'doc-a' }] })
    const second = item({ revisions: [{ documentRef: 'doc-b' }] })
    expect(fingerprintOf(first)).not.toBe(fingerprintOf(second))
  })

  it('keeps a legacy piece without the F01 contract on its existing path', () => {
    const legacy = item({ content: { summary: 'sin contrato' } })
    const preview = buildApprovalPreview(legacy)
    expect(preview.declared).toBe(false)
    expect(preview.canApprove).toBe(true)
    expect(readsOf(legacy.content)).toEqual([])
  })
})
