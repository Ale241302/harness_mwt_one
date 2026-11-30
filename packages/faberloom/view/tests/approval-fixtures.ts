/**
 * W1.4a fixtures: one F01 piece with three effects and a view over a stub board.
 * Tests use the real preview and the real view guard; only the board's storage
 * is stubbed, because the board's own versioning is covered by its suite.
 */
import type { Context } from '@deepseek-ai/cordis'
import { buildApprovalPreview } from '../src/approval.ts'
import type { ApprovalEffect, DecisionRead } from '../src/approval.ts'
import { FaberLoomViewService } from '../src/index.ts'

export const OWNER = 'owner@muitowork.com'

/** The three effects of S11.1: mail, product write, and attachment. */
export const EFFECTS: readonly ApprovalEffect[] = [
  {
    id: 'e-mail', kind: 'mail', label: 'Enviar la proforma', recipient: 'compras@serra.example',
    reversible: false, written: 'Correo enviado y registro en el caso.',
  },
  {
    id: 'e-order', kind: 'mwt', label: 'Crear el pedido', recipient: 'MWT.ONE',
    reversible: true, written: 'Pedido PF-100 creado en MWT.ONE.',
  },
  {
    id: 'e-file', kind: 'file', label: 'Adjuntar el PDF', recipient: 'compras@serra.example',
    reversible: true, written: 'PDF adjunto al correo y al expediente.',
  },
]

/** The failed read that feeds the piece. */
export const FEEDING_FAILURE: DecisionRead = {
  id: 'r-balance', label: 'Saldo del cliente', role: 'feeds', status: 'failed',
  system: 'MWT.ONE', at: '2026-11-30T10:00:00.000Z', detail: 'timeout al consultar el saldo',
}

/** A failed read that only contextualizes the piece. */
export const CONTEXT_FAILURE: DecisionRead = {
  id: 'r-news', label: 'Noticia del sector', role: 'context', status: 'failed',
  system: 'Búsqueda web', at: '2026-11-30T10:05:00.000Z', detail: 'sin respuesta',
}

/** One board item shape the preview reads. */
export interface StubItem {
  readonly id: string
  readonly state: string
  readonly version: number
  readonly artifactHash: string | null
  readonly documentRef: string | null
  readonly stale: boolean
  readonly content: Readonly<Record<string, unknown>>
  readonly revisions: readonly { readonly documentRef: string | null }[]
}

/** Build one F01 item, with optional overrides. */
export function item(patch: Partial<StubItem> & {
  readonly effects?: readonly ApprovalEffect[]
  readonly reads?: readonly DecisionRead[]
} = {}): StubItem {
  const { effects = EFFECTS, reads = [], content, revisions, ...rest } = patch
  const defaultContent: Record<string, unknown> = {
    summary: 'Proforma para Calzados Serra Alta',
    _approvalEffects: effects,
    ...reads.length === 0 ? {} : { _decisionReads: reads },
  }
  return {
    id: 'item-1',
    state: 'PENDIENTE_CRITERIO',
    version: 1,
    artifactHash: 'hash-1',
    documentRef: null,
    stale: false,
    ...rest,
    content: content ?? defaultContent,
    revisions: revisions ?? [{ documentRef: null }],
  }
}

/** The fingerprint of one item. */
export function fingerprintOf(value: StubItem): string {
  const last = value.revisions[value.revisions.length - 1]
  return buildApprovalPreview({
    id: value.id,
    state: value.state,
    version: value.version,
    artifactHash: value.artifactHash,
    documentRef: last?.documentRef ?? null,
    stale: value.stale,
    content: value.content,
  }).fingerprint
}

/** The view over a stub board. */
export function harness(board: {
  get(id: string): Promise<StubItem>
  saveEdits(id: string, input: { expectedRowVersion: number; baseVersion: number; changes: Record<string, unknown> }): Promise<StubItem>
  approve(id: string, input: unknown): Promise<unknown>
  approveWithEdits?(id: string, input: unknown): Promise<unknown>
  approveWithExecution?(id: string, input: unknown): Promise<unknown>
}, options: { readonly readOnly?: boolean } = {}) {
  const ctx = {
    faberloomBoard: board,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: () => () => {},
    logger: { warn: () => {}, info: () => {} },
    get: () => undefined,
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: options.readOnly ?? false })
}

/** The approval input for one item, with its fingerprint. */
export function approveInput(value: StubItem, fingerprint = fingerprintOf(value)) {
  return {
    expectedRowVersion: 1,
    expectedArtifactVersion: value.version,
    expectedArtifactHash: value.artifactHash ?? '',
    expectedFingerprint: fingerprint,
  }
}
