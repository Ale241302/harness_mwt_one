/**
 * W1.4a: the minimum an F01 piece must show before it can be approved. The
 * contract lives in the piece's content under reserved keys, so any edit that
 * changes an effect or a decision read produces a new version and a new
 * fingerprint; the previous approval no longer names the current shell.
 * @module @deepseek-ai/dsh-faberloom-view/approval
 */

import { createHash } from 'node:crypto'

/** Reserved content key holding the piece's planned effects. */
export const APPROVAL_EFFECTS_KEY = '_approvalEffects'
/** Reserved content key holding the reads that fed or contextualized the piece. */
export const DECISION_READS_KEY = '_decisionReads'

/** One effect the piece will produce when approved. */
export interface ApprovalEffect {
  /** Stable effect id inside the piece. */
  readonly id: string
  /** Effect family, for grouping in the panel. */
  readonly kind: string
  /** Human-facing label. */
  readonly label: string
  /** Who receives the effect; empty blocks approval. */
  readonly recipient: string
  /** Whether the effect can be undone. */
  readonly reversible: boolean
  /** What stays written after the effect; empty blocks approval. */
  readonly written: string
}

/** One read the piece used to reach its decision. */
export interface DecisionRead {
  /** Stable read id inside the piece. */
  readonly id: string
  /** Human-facing label. */
  readonly label: string
  /** `feeds` blocks approval when it failed; `context` only shows the error. */
  readonly role: 'feeds' | 'context'
  /** Observed result. */
  readonly status: 'ok' | 'failed'
  /** System or source the read came from. */
  readonly system: string
  /** ISO-8601 instant of the read. */
  readonly at: string
  /** Failure detail, or the empty string. */
  readonly detail: string
}

/** Approval input for a declared F01 piece: it also names the fingerprint it reviewed. */
export interface ApprovalApproveInput {
  /** Expected row version. */
  readonly expectedRowVersion: number
  /** Expected artifact version. */
  readonly expectedArtifactVersion: number
  /** Expected artifact hash. */
  readonly expectedArtifactHash: string
  /** Optional control confirmations. */
  readonly confirmations?: readonly string[]
  /** Fingerprint over the artifact, its effects, and its reads. */
  readonly expectedFingerprint?: string
}

/** The minimum the approval surface renders and enforces. */
export interface ApprovalPreview {
  /** Board item id. */
  readonly itemId: string
  /** Visible stage. */
  readonly stage: string
  /** Artifact version the preview describes. */
  readonly version: number
  /** Artifact hash the board holds, or null. */
  readonly artifactHash: string | null
  /** Fingerprint over the artifact, its effects, and its reads. */
  readonly fingerprint: string
  /** Whether the piece declared the F01 contract at all. */
  readonly declared: boolean
  /** Planned effects. */
  readonly effects: readonly ApprovalEffect[]
  /** Unique recipients. */
  readonly recipients: readonly string[]
  /** Whether every effect can be undone. */
  readonly reversible: boolean
  /** What stays written after the effects. */
  readonly written: readonly string[]
  /** Decision reads, feeding and contextual. */
  readonly reads: readonly DecisionRead[]
  /** Whether the surface may offer Approve. */
  readonly canApprove: boolean
  /** Why Approve is blocked, or null. */
  readonly blockReason: string | null
  /** Actions the person can take to unblock. */
  readonly exits: readonly string[]
}

/** The board item fields the preview reads. */
export interface ApprovalItem {
  readonly id: string
  readonly state: string
  readonly version: number
  readonly artifactHash: string | null
  readonly stale: boolean
  readonly content: Readonly<Record<string, unknown>>
}

/** Read one string field, or the empty string. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/** Parse the declared effects, keeping malformed entries so the preview names them. */
export function effectsOf(content: Readonly<Record<string, unknown>>): ApprovalEffect[] {
  const raw = content[APPROVAL_EFFECTS_KEY]
  if (!Array.isArray(raw)) return []
  return raw.map((entry) => {
    const record = typeof entry === 'object' && entry !== null ? entry as Record<string, unknown> : {}
    return {
      id: text(record['id']),
      kind: text(record['kind']),
      label: text(record['label']),
      recipient: text(record['recipient']),
      reversible: record['reversible'] === true,
      written: text(record['written']),
    }
  })
}

/** Parse the declared reads. */
export function readsOf(content: Readonly<Record<string, unknown>>): DecisionRead[] {
  const raw = content[DECISION_READS_KEY]
  if (!Array.isArray(raw)) return []
  return raw.map((entry) => {
    const record = typeof entry === 'object' && entry !== null ? entry as Record<string, unknown> : {}
    return {
      id: text(record['id']),
      label: text(record['label']),
      role: record['role'] === 'feeds' ? 'feeds' : 'context',
      status: record['status'] === 'failed' ? 'failed' : 'ok',
      system: text(record['system']),
      at: text(record['at']),
      detail: text(record['detail']),
    }
  })
}

/** Whether the piece opted into the F01 minimum at all. */
export function declaresApproval(content: Readonly<Record<string, unknown>>): boolean {
  return Object.hasOwn(content, APPROVAL_EFFECTS_KEY) || Object.hasOwn(content, DECISION_READS_KEY)
}

/**
 * Compute the fingerprint over the artifact hash, the planned effects, and the
 * decision reads. Any change to a piece, an effect, or a read changes it.
 */
export function approvalFingerprint(
  artifactHash: string | null,
  effects: readonly ApprovalEffect[],
  reads: readonly DecisionRead[],
): string {
  return createHash('sha256').update(JSON.stringify({ artifactHash, effects, reads })).digest('hex')
}

/** Build the preview and decide whether Approve is offered. */
export function buildApprovalPreview(item: ApprovalItem): ApprovalPreview {
  const effects = effectsOf(item.content)
  const reads = readsOf(item.content)
  const declared = declaresApproval(item.content)
  const fingerprint = approvalFingerprint(item.artifactHash, effects, reads)
  const blockers: string[] = []
  const exits = new Set<string>()

  if (declared) {
    if (item.state !== 'PENDIENTE_CRITERIO') {
      blockers.push('La pieza no está esperando una decisión.')
      exits.add('Volver a la Mesa')
    }
    if (item.stale) {
      blockers.push('La pieza cambió después de la revisión.')
      exits.add('Volver a revisar')
    }
    if (effects.length === 0) {
      blockers.push('La pieza no declara ningún efecto: no hay nada que aprobar.')
      exits.add('Agregar el efecto que falta')
      exits.add('Volver al borrador')
    }
    for (const effect of effects) {
      if (effect.recipient.trim().length === 0) {
        blockers.push(`El efecto «${effect.label || effect.id}» no declara destinatario.`)
        exits.add('Completar el efecto')
      }
      if (effect.written.trim().length === 0) {
        blockers.push(`El efecto «${effect.label || effect.id}» no declara qué queda escrito.`)
        exits.add('Completar el efecto')
      }
    }
    for (const read of reads) {
      if (read.role === 'feeds' && read.status === 'failed') {
        blockers.push(`La lectura «${read.label}» alimenta la pieza y falló en ${read.system} a las ${read.at}: ${read.detail}`)
        exits.add('Corregir la lectura')
        exits.add('Reemplazar la pieza')
      }
    }
  }

  const recipients = [...new Set(effects.map(effect => effect.recipient.trim()).filter(value => value.length > 0))]
  const written = [...new Set(effects.map(effect => effect.written.trim()).filter(value => value.length > 0))]
  return {
    itemId: item.id,
    stage: item.state,
    version: item.version,
    artifactHash: item.artifactHash,
    fingerprint,
    declared,
    effects,
    recipients,
    reversible: effects.length > 0 && effects.every(effect => effect.reversible),
    written,
    reads,
    canApprove: blockers.length === 0,
    blockReason: blockers[0] ?? null,
    exits: [...exits],
  }
}
