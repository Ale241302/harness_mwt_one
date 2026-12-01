/**
 * W1.8 (A26): a piece the board marked stale is reported stale and cannot be
 * approved; a fresh piece is reported fresh. The negative control is a preview
 * that shows an old revision as fresh and offers Approve anyway.
 */
import { describe, expect, it } from 'vitest'
import { buildApprovalPreview } from '../src/approval.ts'
import { harness, item } from './approval-fixtures.ts'

describe('W1.8 freshness', () => {
  it('reports a stale piece as stale and refuses Approve with a revision exit', () => {
    const preview = buildApprovalPreview(item({ stale: true }) as never)
    expect(preview.stale).toBe(true)
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('cambió después de la revisión')
    expect(preview.exits).toContain('Volver a revisar')
  })

  it('does not report a fresh piece as stale or blocked', () => {
    const preview = buildApprovalPreview(item() as never)
    expect(preview.stale).toBe(false)
    expect(preview.canApprove).toBe(true)
    expect(preview.blockReason).toBeNull()
  })

  it('serves the same stale flag through the remote', async () => {
    const view = harness({
      get: async () => item({ stale: true }),
      saveEdits: async () => item({ stale: true }),
      approve: async () => undefined,
    })
    const preview = await view.boardApprovalPreview('item-1')
    expect(preview?.stale).toBe(true)
    expect(preview?.canApprove).toBe(false)
  })
})
