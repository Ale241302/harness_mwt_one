/**
 * W1.4a at the operation that approves: the board enforces the minimum and the
 * reviewed fingerprint, including the edited version and the execution path.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomBoard, {
  APPROVAL_EFFECTS_KEY, DECISION_READS_KEY, approvalFingerprint, buildApprovalPreview,
} from '../src/index.ts'
import type { ApprovalEffect, DecisionRead } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'
const ACTOR = { id: OWNER, kind: 'human' as const }

const EFFECTS: readonly ApprovalEffect[] = [
  { id: 'e-mail', kind: 'mail', label: 'Enviar la proforma', recipient: 'compras@serra.example', reversible: false, written: 'Correo enviado.' },
  { id: 'e-order', kind: 'mwt', label: 'Crear el pedido', recipient: 'MWT.ONE', reversible: true, written: 'Pedido creado.' },
]

const FAILED_FEED: DecisionRead = {
  id: 'r-balance', label: 'Saldo del cliente', role: 'feeds', status: 'failed',
  system: 'MWT.ONE', at: '2026-11-30T10:00:00.000Z', detail: 'timeout',
}

async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomBoard)
  return ctx.faberloomBoard
}

/** Create one declared piece and return its current row and fingerprint. */
async function declared(reads: readonly DecisionRead[] = []) {
  const board = await harness()
  const item = await board.create(OWNER, {
    title: 'Proforma Serra Alta',
    summary: 'borrador',
    evidence: ['mw:price:701414'],
    content: { [APPROVAL_EFFECTS_KEY]: EFFECTS, ...reads.length === 0 ? {} : { [DECISION_READS_KEY]: reads } },
  })
  const withSeverity = await board.setSeverity(OWNER, item.id, 'MEDIUM', 'HUMAN')
  const current = await board.get(ACTOR, item.id)
  const last = current.revisions[current.revisions.length - 1]
  const preview = buildApprovalPreview({
    id: String(current.id),
    state: current.state,
    version: current.version,
    artifactHash: current.artifactHash,
    documentRef: last?.documentRef ?? null,
    stale: current.stale,
    content: current.content,
  })
  return { board, current, withSeverity, preview }
}

describe('W1.4a board approval minimum', () => {
  it('requires the reviewed fingerprint and refuses a stale one', async () => {
    const { board, current, withSeverity, preview } = await declared()
    const base = { expectedRowVersion: withSeverity.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: current.artifactHash ?? '' }
    await expect(board.approve(ACTOR, current.id, base)).rejects.toThrow('APPROVAL_FINGERPRINT_REQUIRED')
    await expect(board.approve(ACTOR, current.id, { ...base, expectedFingerprint: 'vieja' }))
      .rejects.toThrow('APPROVAL_FINGERPRINT_STALE')
    const approved = await board.approve(ACTOR, current.id, { ...base, expectedFingerprint: preview.fingerprint })
    expect(approved.approvedRevision).toBe(1)
  })

  it('refuses an effect without a recipient', async () => {
    const board = await harness()
    const item = await board.create(OWNER, {
      title: 'x', summary: 's', evidence: ['ev'],
      content: { [APPROVAL_EFFECTS_KEY]: [{ ...EFFECTS[0]!, recipient: '' }] },
    })
    await board.setSeverity(OWNER, item.id, 'MEDIUM', 'HUMAN')
    const current = await board.get(ACTOR, item.id)
    const last = current.revisions[current.revisions.length - 1]
    const preview = buildApprovalPreview({
      id: String(current.id), state: current.state, version: 1, artifactHash: current.artifactHash,
      documentRef: last?.documentRef ?? null, stale: current.stale, content: current.content,
    })
    await expect(board.approve(ACTOR, item.id, {
      expectedRowVersion: current.rowVersion, expectedArtifactVersion: 1, expectedArtifactHash: current.artifactHash ?? '',
      expectedFingerprint: preview.fingerprint,
    })).rejects.toThrow('APPROVAL_MINIMUM')
  })

  it('approves the edited version, not the shell that was read', async () => {
    const { board, current, withSeverity, preview } = await declared()
    await expect(board.approveWithEdits(ACTOR, current.id, {
      expectedRowVersion: withSeverity.rowVersion,
      expectedArtifactVersion: 1,
      expectedArtifactHash: current.artifactHash ?? '',
      expectedFingerprint: preview.fingerprint,
      baseVersion: 1,
      changes: { [APPROVAL_EFFECTS_KEY]: [] },
    })).rejects.toThrow('APPROVAL_MINIMUM')
    const after = await board.get(ACTOR, current.id)
    expect(after.approvedRevision).toBeNull()
  })

  it('refuses to execute a declared piece whose feeding read failed', async () => {
    const { board, current, withSeverity, preview } = await declared([FAILED_FEED])
    await expect(board.approveWithExecution(ACTOR, current.id, {
      expectedRowVersion: withSeverity.rowVersion,
      expectedArtifactVersion: 1,
      expectedArtifactHash: current.artifactHash ?? '',
      expectedFingerprint: preview.fingerprint,
      executionId: 'exec-1',
      actionType: 'mail.send',
      destination: 'compras@serra.example',
    })).rejects.toThrow('APPROVAL_MINIMUM')
  })

  it('refuses an edited approval whose fingerprint is the pre-edit one', async () => {
    const { board, current, withSeverity, preview } = await declared()
    await expect(board.approveWithEdits(ACTOR, current.id, {
      expectedRowVersion: withSeverity.rowVersion,
      expectedArtifactVersion: 1,
      expectedArtifactHash: current.artifactHash ?? '',
      expectedFingerprint: preview.fingerprint,
      baseVersion: 1,
      changes: { summary: 'otro importe' },
    })).rejects.toThrow('APPROVAL_FINGERPRINT_STALE')
    expect((await board.get(ACTOR, current.id)).approvedRevision).toBeNull()
  })

  it('parses numeric ids and malformed effects without hiding them', () => {
    const preview = buildApprovalPreview({
      id: 'i', state: 'PENDIENTE_CRITERIO', version: 1, artifactHash: 'h', documentRef: null, stale: false,
      content: {
        [APPROVAL_EFFECTS_KEY]: [
          { id: 5, label: 'Enviar', recipient: 'r@example.com', reversible: true, written: 'Queda escrito.' },
          'basura',
        ],
      },
    })
    expect(preview.effects[0]?.id).toBe('5')
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('«»')
  })

  it('refuses to drop the declaration by submitting content without the keys', async () => {
    const { board, current, withSeverity } = await declared()
    await expect(board.submitRevision(OWNER, current.id, {
      summary: 'corrección', evidence: ['ev2'], content: { summary: 'corregido' },
    })).rejects.toThrow('APPROVAL_DECLARATION_DROPPED')
    expect((await board.get(ACTOR, current.id)).version).toBe(withSeverity.version)
  })

  it('changes the fingerprint when the document reference changes', () => {
    expect(approvalFingerprint('hash', 'doc-a', EFFECTS, [])).not.toBe(approvalFingerprint('hash', 'doc-b', EFFECTS, []))
  })

  it('blocks an invalid read role or status instead of treating it as context ok', () => {
    const preview = buildApprovalPreview({
      id: 'i', state: 'PENDIENTE_CRITERIO', version: 1, artifactHash: 'h', documentRef: null, stale: false,
      content: {
        [APPROVAL_EFFECTS_KEY]: EFFECTS,
        [DECISION_READS_KEY]: [{ id: 'r', label: 'r', role: 'otro', status: 'ok', system: 's', at: 't', detail: '' }],
      },
    })
    expect(preview.canApprove).toBe(false)
    expect(preview.blockReason).toContain('rol o estado válido')
  })
})
