/**
 * The approval minimum for an F01 piece. The contract lives in the piece's
 * content under reserved keys, so any edit that changes an effect, a read, or
 * the document produces a new version and a new fingerprint; the previous
 * approval no longer names the current shell. The board enforces this in the
 * operations that approve, not in a caller facade.
 * @module @deepseek-ai/dsh-faberloom-board/approval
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
  readonly role: 'feeds' | 'context' | 'invalid'
  /** Observed result. */
  readonly status: 'ok' | 'failed' | 'invalid'
  /** System or source the read came from. */
  readonly system: string
  /** ISO-8601 instant of the read. */
  readonly at: string
  /** Failure detail, or the empty string. */
  readonly detail: string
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
  /** Document reference the revision names, or null. */
  readonly documentRef: string | null
  /** Whether the board marked the item stale. */
  readonly stale: boolean
  /** Fingerprint over the artifact, its document, its effects, and its reads. */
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
  /** Board item id. */
  readonly id: string
  /** Persisted state. */
  readonly state: string
  /** Artifact version. */
  readonly version: number
  /** Artifact hash, or null. */
  readonly artifactHash: string | null
  /** Document reference of the reviewed revision, or null. */
  readonly documentRef: string | null
  /** Whether the board marked the item stale. */
  readonly stale: boolean
  /** Content of the reviewed revision. */
  readonly content: Readonly<Record<string, unknown>>
}

/** The item fields a projection needs to build the approval view. */
export interface ApprovalItemSource {
  /** Board item id. */
  readonly id: string
  /** Persisted state. */
  readonly state: string
  /** Artifact version. */
  readonly version: number
  /** Artifact hash, or null. */
  readonly artifactHash: string | null
  /** Whether the board marked the item stale. */
  readonly stale: boolean
  /** Content of the reviewed revision. */
  readonly content: Readonly<Record<string, unknown>>
  /** Revisions of the item, oldest first. */
  readonly revisions: readonly { readonly documentRef: string | null }[]
}

/**
 * Project one board item into the approval view. The document reference comes
 * from the last revision, so the preview and the board hash read the same field.
 * @param item - the board item.
 * @returns the approval item.
 */
export function approvalItemOf(item: ApprovalItemSource): ApprovalItem {
  const last = item.revisions[item.revisions.length - 1]
  return {
    id: item.id,
    state: item.state,
    version: item.version,
    artifactHash: item.artifactHash,
    documentRef: last?.documentRef ?? null,
    stale: item.stale,
    content: item.content,
  }
}

/** Read one string field, or the empty string. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/**
 * Parse the declared effects, keeping malformed entries so the preview names
 * them.
 * @param content - revision content.
 * @returns the effects, including malformed entries.
 */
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

/**
 * Parse the declared reads. An unknown role or status becomes `invalid` and
 * blocks approval instead of silently degrading to a successful context read.
 * @param content - revision content.
 * @returns the reads, including invalid entries.
 */
export function readsOf(content: Readonly<Record<string, unknown>>): DecisionRead[] {
  const raw = content[DECISION_READS_KEY]
  if (!Array.isArray(raw)) return []
  return raw.map((entry) => {
    const record = typeof entry === 'object' && entry !== null ? entry as Record<string, unknown> : {}
    return {
      id: text(record['id']),
      label: text(record['label']),
      role: record['role'] === 'feeds' ? 'feeds' : record['role'] === 'context' ? 'context' : 'invalid',
      status: record['status'] === 'ok' ? 'ok' : record['status'] === 'failed' ? 'failed' : 'invalid',
      system: text(record['system']),
      at: text(record['at']),
      detail: text(record['detail']),
    }
  })
}

/**
 * Whether the piece opted into the F01 minimum at all.
 * @param content - revision content.
 * @returns true when either reserved key is present.
 */
export function declaresApproval(content: Readonly<Record<string, unknown>>): boolean {
  return Object.hasOwn(content, APPROVAL_EFFECTS_KEY) || Object.hasOwn(content, DECISION_READS_KEY)
}

/**
 * Compute the fingerprint over the artifact hash, the document reference, the
 * planned effects, and the decision reads.
 * @param artifactHash - artifact hash the board holds.
 * @param documentRef - document reference of the revision.
 * @param effects - declared effects.
 * @param reads - declared reads.
 * @returns the SHA-256 fingerprint.
 */
export function approvalFingerprint(
  artifactHash: string | null,
  documentRef: string | null,
  effects: readonly ApprovalEffect[],
  reads: readonly DecisionRead[],
): string {
  return createHash('sha256').update(JSON.stringify({ artifactHash, documentRef, effects, reads })).digest('hex')
}

/**
 * Build the preview and decide whether Approve is offered.
 * @param item - the reviewed item.
 * @returns the minimum, its blockers, and the exits.
 */
export function buildApprovalPreview(item: ApprovalItem): ApprovalPreview {
  const effects = effectsOf(item.content)
  const reads = readsOf(item.content)
  const declared = declaresApproval(item.content)
  const fingerprint = approvalFingerprint(item.artifactHash, item.documentRef, effects, reads)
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
      if (read.role === 'invalid' || read.status === 'invalid') {
        blockers.push(`La lectura «${read.label || read.id}» no declara un rol o estado válido.`)
        exits.add('Corregir la lectura')
      } else if (read.role === 'feeds' && read.status === 'failed') {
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
    documentRef: item.documentRef,
    stale: item.stale,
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
