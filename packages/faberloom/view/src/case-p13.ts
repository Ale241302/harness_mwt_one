/**
 * The P13 case-frame projection: the six zones the case screen draws, read from
 * the board item, its audit log, its persisted operation aggregates, and the
 * records its content declares under reserved keys.
 *
 * The projection never fills a field from a neighbouring one. A settled stage
 * takes its instant from the audit event or the aggregate that proved it; a
 * quantity addend comes from its billed line and its field origin; a section row
 * comes from a declared effect or an open doubt. Whatever no source answers is
 * null and is named in `coverage`, so the screen can say what is missing instead
 * of drawing an invented number, date, or source.
 *
 * When the content declares no frame record, the projection derives the zones
 * from the item the board holds: the references and chips the item carries, the
 * stage chain from its audit events, the piece and its quantity from the
 * prepared revision content, and the sections from the approval preview. The
 * declaration wins whenever it exists; a zone the item cannot answer stays null
 * with the same named gap.
 *
 * Authority is the caller's: the item arrives already resolved by the board for
 * the reader. Approving is still the E1 single control, so the decision carries
 * one action and no effect.
 * @module @deepseek-ai/dsh-faberloom-view/case-p13
 */

import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { approvalItemOf, buildApprovalPreview } from './approval.ts'
import type { ApprovalPreview } from './approval.ts'
import type { OperationAggregate } from './operations.ts'
import type {
  CaseP13Certainty,
  CaseP13Decision,
  CaseP13Destination,
  CaseP13DrawingStep,
  CaseP13EffectRow,
  CaseP13FactRow,
  CaseP13Gap,
  CaseP13Header,
  CaseP13HistoryRow,
  CaseP13LinkRow,
  CaseP13Piece,
  CaseP13PieceKind,
  CaseP13Projection,
  CaseP13Quantity,
  CaseP13QuantityRow,
  CaseP13ReferenceRow,
  CaseP13SectionRow,
  CaseP13Sections,
  CaseP13StageRow,
  CaseP13Zone,
} from './types.ts'

/** Reserved content key holding the frame the producer declares for this case. */
export const CASE_P13_FRAME_KEY = '_caseP13'
/** Reserved content key holding the certainty record of the proposal. */
export const CASE_P13_CERTAINTY_KEY = '_caseP13Certainty'

/** How many stages the measured screen draws. */
export const CASE_P13_STAGE_COUNT = 5

/** The six zones, in reading order; the quantity breakdown renders inside `current`. */
const ZONES: readonly CaseP13Zone[] = ['header', 'stages', 'current', 'sections', 'side', 'decide']

/** The six pieces a case frame can carry. */
const PIECE_KINDS: readonly CaseP13PieceKind[] = ['email', 'proforma', 'quote', 'awb', 'registry', 'notice']

/**
 * Artifact types that name one of the six variants. The artifact type is read
 * only when the content names no variant, so a producer that declares its piece
 * always wins over this table.
 */
const PIECE_KIND_OF_ARTIFACT: Readonly<Record<string, CaseP13PieceKind>> = {
  correo: 'email',
  email: 'email',
  respuesta: 'email',
  proforma: 'proforma',
  cotizacion: 'quote',
  'cotización': 'quote',
  quote: 'quote',
  awb: 'awb',
  registro: 'registry',
  registry: 'registry',
  aviso: 'notice',
  notice: 'notice',
}

/** One rung of the chain the board records for a case, in reading order. */
interface DerivedStageSpec {
  readonly id: string
  /** Visible stage name. */
  readonly label: string
  /** Audit commands whose event settles this rung. */
  readonly commands: readonly string[]
  /** Mark the rung takes once its event settled it. */
  readonly mark: 'neutral' | 'confirmed'
}

/**
 * The chain a case records, used only when the content declares no frame. The
 * first rung settles on the command that wrote the proposal, the second on the
 * approval, the third on the acceptance of the external effect, and the last two
 * on the close and the archive. A rung whose command never ran stays waiting.
 */
const DERIVED_STAGES: readonly DerivedStageSpec[] = [
  { id: 'preparada', label: 'Propuesta preparada', commands: ['submit', 'submit_revision', 'save_edits', 'iteration.applied'], mark: 'neutral' },
  { id: 'decision', label: 'Decisión registrada', commands: ['approve', 'approve_with_edits'], mark: 'neutral' },
  { id: 'efectos', label: 'Efectos confirmados', commands: ['effect.accepted'], mark: 'confirmed' },
  { id: 'cierre', label: 'Cierre registrado', commands: ['complete'], mark: 'neutral' },
  { id: 'archivo', label: 'Caso archivado', commands: ['archive'], mark: 'neutral' },
]

/** The reader the projection answers for. */
export interface CaseP13ProjectionInput {
  /** Identity the board resolved the item for; it reads the actor's write flag, never a client argument. */
  readonly requester: { readonly id: string; readonly readOnly: boolean }
  /** The item the board returned for that reader. */
  readonly item: FaberLoomBoardItem
  /** Persisted stage aggregates of the item, when the caller read them. */
  readonly aggregates?: readonly OperationAggregate[]
}

/** One decoded object, or the empty record for anything else. */
function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

/** One non-empty string, or null. */
function textOf(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length === 0 ? null : trimmed
}

/** One finite number, or null. */
function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** One certainty percentage in 0..100, or null. */
function percentOf(value: unknown): number | null {
  const percent = numberOf(value)
  return percent === null || percent < 0 || percent > 100 ? null : percent
}

/** One declared destination, or null when the record is incomplete. */
function destinationOf(value: unknown): CaseP13Destination | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const entry = value as Record<string, unknown>
  const kind = entry['kind']
  const ref = textOf(entry['ref'])
  if (ref === null) return null
  if (kind !== 'space' && kind !== 'mail' && kind !== 'routine' && kind !== 'revision' && kind !== 'item' && kind !== 'external') return null
  return { kind, ref }
}

/** One of the six variants, or null. */
function pieceKindOf(value: unknown): CaseP13PieceKind | null {
  return PIECE_KINDS.find(candidate => candidate === value) ?? null
}

/** Collect coverage gaps while the projection reads each zone. */
type GapRecorder = (path: string, source: string, reason: string) => void

/** The declared frame record of the item's content, empty when absent. */
function frameOf(content: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return recordOf(content[CASE_P13_FRAME_KEY])
}

/**
 * Whether the content declares a frame record with at least one key. An absent
 * or empty record carries no zone, so the projection derives them from the item.
 * @param content - readable revision content.
 * @returns true when a producer declared the frame.
 */
function declaresFrame(content: Readonly<Record<string, unknown>>): boolean {
  const raw = content[CASE_P13_FRAME_KEY]
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) && Object.keys(raw).length > 0
}

/** The content a derived zone reads, and the source path its rows name. */
interface CaseBody {
  /** Content the piece, its lines, and the references are read from. */
  readonly content: Readonly<Record<string, unknown>>
  /** Source prefix: `content` for the item's current content, or the revision path. */
  readonly source: string
}

/**
 * Find the prepared content. The item's current content wins; without it the
 * newest revision that carries content is the proposal the case prepared. The
 * caller derives zones only for an item whose content may be projected, so a
 * restricted item never reaches this read.
 * @param item - board item.
 * @returns the content and the source path it comes from.
 */
function bodyOf(item: FaberLoomBoardItem): CaseBody {
  if (Object.keys(item.content).length > 0) return { content: item.content, source: 'content' }
  for (let index = item.revisions.length - 1; index >= 0; index -= 1) {
    const revision = item.revisions[index]
    const content = revision === undefined ? null : revision.content
    if (content !== null && Object.keys(content).length > 0) {
      return { content, source: `item.revisions[${String(index)}].content` }
    }
  }
  return { content: {}, source: 'content' }
}

/**
 * Whether a value is an artifact digest instead of a business reference.
 * @param value - declared or derived reference text.
 * @returns true for one raw SHA-256-sized hexadecimal value.
 */
function isArtifactHash(value: string): boolean {
  return /^[0-9a-f]{64}$/iu.test(value.trim())
}

/**
 * Read the reference lines. The declared list is the producer's statement of
 * the case identity; without it the identifiers the item and its content carry
 * are used, and the expediente is named as missing instead of guessed. Artifact
 * hashes stay in their detail fields and never join these business identifiers.
 * @param item - board item.
 * @param content - readable revision content.
 * @param body - content the derived references read.
 * @param derived - whether the zones are derived from the item instead of the frame.
 * @param gap - coverage recorder.
 * @returns the reference lines, in reading order.
 */
function referencesOf(
  item: FaberLoomBoardItem,
  content: Readonly<Record<string, unknown>>,
  body: CaseBody,
  derived: boolean,
  gap: GapRecorder,
): CaseP13ReferenceRow[] {
  const source = `content.${CASE_P13_FRAME_KEY}.references`
  const declared = derived ? undefined : frameOf(content)['references']
  if (Array.isArray(declared)) {
    const rows: CaseP13ReferenceRow[] = []
    declared.forEach((entry, index) => {
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
        gap(`header.references[${String(index)}]`, `${source}[${String(index)}]`, 'la referencia declarada no es un objeto')
        return
      }
      const record = entry as Record<string, unknown>
      const value = textOf(record['value'])
      const id = textOf(record['id']) ?? `reference-${String(index + 1)}`
      if (value === null) {
        gap(`header.references[${String(index)}].value`, `${source}[${String(index)}].value`, 'la referencia declarada no trae texto')
        return
      }
      if (isArtifactHash(value)) return
      rows.push({ id, value, source: `${source}[${String(index)}].value` })
    })
    return rows
  }
  const rows: CaseP13ReferenceRow[] = []
  const pf = textOf(item.businessKey)
  if (pf !== null && !isArtifactHash(pf)) rows.push({ id: 'pf', value: pf, source: 'item.businessKey' })
  const oc = textOf(body.content['orderRef'])
  if (oc !== null && !isArtifactHash(oc)) rows.push({ id: 'oc', value: oc, source: `${body.source}.orderRef` })
  const sourceRef = textOf(item.sourceRef)
  if (sourceRef !== null && sourceRef !== pf && !isArtifactHash(sourceRef)) rows.push({ id: 'source', value: sourceRef, source: 'item.sourceRef' })
  const lastIndex = item.revisions.length - 1
  const documentRef = lastIndex < 0 ? null : textOf(item.revisions[lastIndex]?.documentRef)
  if (documentRef !== null && !isArtifactHash(documentRef)) rows.push({ id: 'document', value: documentRef, source: `item.revisions[${String(lastIndex)}].documentRef` })
  gap('header.references.expediente', source, 'ninguna fuente declara el expediente del caso')
  return rows
}

/**
 * Read the chips. A declared list wins; otherwise the chips are the objects the
 * item carries: its space, its routine, the mail it came from, and its account.
 * The visible label is the stored identity of each object, because no source in
 * the item names it in other words.
 * @param item - board item.
 * @param content - readable revision content.
 * @param derived - whether the zones are derived from the item instead of the frame.
 * @param gap - coverage recorder.
 * @returns the chip rows, each with its destination.
 */
function chipsOf(
  item: FaberLoomBoardItem,
  content: Readonly<Record<string, unknown>>,
  derived: boolean,
  gap: GapRecorder,
): CaseP13LinkRow[] {
  if (!derived) return linkRowsOf(content, 'chips', gap)
  const rows: CaseP13LinkRow[] = []
  const spaceId = textOf(item.spaceId)
  if (spaceId !== null) {
    rows.push({ id: 'space', label: spaceId, destination: { kind: 'space', ref: spaceId }, source: 'item.spaceId' })
  }
  const routineId = textOf(item.routineId)
  if (routineId !== null) {
    rows.push({ id: 'routine', label: routineId, destination: { kind: 'routine', ref: routineId }, source: 'item.routineId' })
  }
  const origin = item.origin ?? null
  const originRef = origin === null ? null : textOf(origin.ref)
  if (origin !== null && origin.kind === 'mail' && originRef !== null) {
    rows.push({ id: 'origin', label: originRef, destination: { kind: 'mail', ref: originRef }, source: 'item.origin.ref' })
  }
  const account = textOf(item.accountRef)
  if (account !== null) {
    rows.push({ id: 'account', label: account, destination: { kind: 'external', ref: account }, source: 'item.accountRef' })
  }
  if (rows.length === 0) {
    gap('header.chips', `content.${CASE_P13_FRAME_KEY}.chips`, 'el ítem no declara espacio, rutina, cuenta ni origen que abrir')
  }
  return rows
}

/**
 * Read one declared list of clickable objects (chips or chain).
 * @param content - readable revision content.
 * @param key - `chips` or `chain`.
 * @param gap - coverage recorder.
 * @returns the rows, with a gap per row that names no label or no destination.
 */
function linkRowsOf(
  content: Readonly<Record<string, unknown>>,
  key: 'chips' | 'chain',
  gap: GapRecorder,
): CaseP13LinkRow[] {
  const source = `content.${CASE_P13_FRAME_KEY}.${key}`
  const declared = frameOf(content)[key]
  if (!Array.isArray(declared)) return []
  const rows: CaseP13LinkRow[] = []
  declared.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      gap(`header.${key}[${String(index)}]`, `${source}[${String(index)}]`, 'la fila declarada no es un objeto')
      return
    }
    const record = entry as Record<string, unknown>
    const id = textOf(record['id']) ?? `${key}-${String(index + 1)}`
    const label = textOf(record['label'])
    const destination = destinationOf(record['destination'])
    if (label === null) gap(`header.${key}[${String(index)}].label`, `${source}[${String(index)}].label`, 'la fila no declara etiqueta')
    if (destination === null) gap(`header.${key}[${String(index)}].destination`, `${source}[${String(index)}].destination`, 'la fila no declara destino')
    rows.push({ id, label, destination, source: `${source}[${String(index)}]` })
  })
  return rows
}

/**
 * Read the chain of solutions. Without a declared chain the item's revisions
 * are the solutions: each one is a proposal that existed, and its revision is a
 * real destination.
 * @param item - board item.
 * @param content - readable revision content.
 * @param gap - coverage recorder.
 * @returns the chain rows.
 */
function chainOf(
  item: FaberLoomBoardItem,
  content: Readonly<Record<string, unknown>>,
  gap: GapRecorder,
): CaseP13LinkRow[] {
  const declared = linkRowsOf(content, 'chain', gap)
  if (declared.length > 0) return declared
  if (item.revisions.length === 0) {
    gap('header.chain', `content.${CASE_P13_FRAME_KEY}.chain`, 'la pieza no declara soluciones ni tiene revisiones')
    return []
  }
  return item.revisions.map((revision, index) => {
    const label = textOf(revision.summary)
    if (label === null) gap(`header.chain[${String(index)}].label`, `item.revisions[${String(index)}].summary`, 'la revisión no declara resumen')
    return {
      id: `revision-${String(revision.version)}`,
      label,
      destination: { kind: 'revision', ref: `${item.id}@${String(revision.version)}` },
      source: `item.revisions[${String(index)}]`,
    }
  })
}

/**
 * Derive the chain from the audit log. Each rung names the commands that settle
 * it; a rung with no such event keeps `settledAt: null`, and the first waiting
 * rung is the one the footer approves. An item with no event at all keeps the
 * whole chain waiting and names the missing log instead of inventing a date.
 * @param item - board item.
 * @param gap - coverage recorder.
 * @returns the stages and the one-based number shown.
 */
function derivedStagesOf(
  item: FaberLoomBoardItem,
  gap: GapRecorder,
): { readonly stages: CaseP13StageRow[]; readonly current: number | null } {
  const stages: CaseP13StageRow[] = DERIVED_STAGES.map((spec) => {
    const settling = [...item.events].reverse().find(event => spec.commands.includes(event.command))
    if (settling === undefined) {
      return { id: spec.id, label: spec.label, state: 'later', word: null, settledAt: null, source: 'item.events' }
    }
    return {
      id: spec.id,
      label: spec.label,
      state: spec.mark,
      word: null,
      settledAt: settling.at,
      source: `item.events:${settling.command}`,
    }
  })
  if (item.events.length === 0) {
    gap('stages.settledAt', 'item.events', 'el ítem no registra eventos: ninguna etapa tiene una fecha registrada')
  }
  const waiting = stages.findIndex(stage => stage.state === 'later')
  const chosen = waiting < 0 ? undefined : stages[waiting]
  if (chosen === undefined) {
    gap('stages.currentStage', 'item.events', 'todas las etapas registradas están resueltas: no hay una etapa que decidir')
    return { stages, current: null }
  }
  stages[waiting] = { ...chosen, state: 'selected' }
  return { stages, current: waiting + 1 }
}

/**
 * Read the five stages. A stage is confirmed when the persisted aggregate of its
 * operation group is fully confirmed on the reviewed version; otherwise the
 * audit event the stage names settles it, and the event's actor decides the
 * mark: the owner's own event is a recorded decision (neutral), any other actor
 * is the system's confirmation. Without a declared chain the chain is derived
 * from the audit log.
 * @param item - board item.
 * @param content - readable revision content.
 * @param derived - whether the zones are derived from the item instead of the frame.
 * @param aggregates - persisted stage aggregates.
 * @param gap - coverage recorder.
 * @returns the stages and the one-based number shown.
 */
function stagesOf(
  item: FaberLoomBoardItem,
  content: Readonly<Record<string, unknown>>,
  derived: boolean,
  aggregates: readonly OperationAggregate[],
  gap: GapRecorder,
): { readonly stages: CaseP13StageRow[]; readonly current: number | null } {
  if (derived) return derivedStagesOf(item, gap)
  const source = `content.${CASE_P13_FRAME_KEY}.stages`
  const declared = frameOf(content)['stages']
  if (!Array.isArray(declared) || declared.length === 0) {
    gap('stages', source, 'ninguna fuente declara la cadena de etapas')
    return { stages: [], current: null }
  }
  if (declared.length !== CASE_P13_STAGE_COUNT) {
    gap('stages', source, `la cadena declara ${String(declared.length)} pasos y la pantalla mide ${String(CASE_P13_STAGE_COUNT)}`)
  }
  const stages: CaseP13StageRow[] = []
  declared.forEach((entry, index) => {
    const rowSource = `${source}[${String(index)}]`
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      gap(`stages[${String(index)}]`, rowSource, 'el paso declarado no es un objeto')
      return
    }
    const record = entry as Record<string, unknown>
    const id = textOf(record['id']) ?? `stage-${String(index + 1)}`
    const label = textOf(record['label'])
    if (label === null) gap(`stages[${String(index)}].label`, `${rowSource}.label`, 'el paso no declara etiqueta')
    const word = textOf(record['word'])
    const logCommand = textOf(record['logCommand'])
    const stageKey = textOf(record['stage'])
    const aggregate = stageKey === null
      ? undefined
      : aggregates.find(candidate => candidate.stage === stageKey && candidate.itemVersion === item.version)
    if (aggregate !== undefined && aggregate.total > 0 && aggregate.confirmed === aggregate.total) {
      stages.push({ id, label: label ?? id, state: 'confirmed', word, settledAt: aggregate.updatedAt, source: `operations.aggregates:${stageKey}` })
      return
    }
    const settling = logCommand === null
      ? undefined
      : [...item.events].reverse().find(event => event.command === logCommand)
    if (settling !== undefined) {
      stages.push({
        id,
        label: label ?? id,
        state: settling.actor === item.ownerId ? 'neutral' : 'confirmed',
        word,
        settledAt: settling.at,
        source: `item.events:${logCommand}`,
      })
      return
    }
    stages.push({ id, label: label ?? id, state: 'later', word, settledAt: null, source: rowSource })
  })

  const declaredCurrent = numberOf(frameOf(content)['currentStage'])
  let current = declaredCurrent !== null && Number.isInteger(declaredCurrent) && declaredCurrent >= 1 && declaredCurrent <= stages.length
    ? declaredCurrent
    : null
  if (current === null) {
    const waiting = stages.findIndex(stage => stage.state === 'later')
    current = waiting >= 0 ? waiting + 1 : null
  }
  const chosen = current === null ? undefined : stages[current - 1]
  if (current !== null && chosen !== undefined && chosen.state === 'later') {
    stages[current - 1] = { ...chosen, state: 'selected' }
  } else if (chosen !== undefined) {
    gap('stages.currentStage', `content.${CASE_P13_FRAME_KEY}.currentStage`, 'la etapa mostrada ya está resuelta')
  }
  stages.forEach((stage, index) => {
    if ((stage.state === 'neutral' || stage.state === 'confirmed') && stage.word === null) {
      gap(`stages[${String(index)}].word`, `${source}[${String(index)}].word`, 'la etapa resuelta no declara su palabra de estado')
    }
  })
  return { stages, current: stages.length === 0 ? null : current }
}

/**
 * Read the main piece. The variant is the one the content declares, or the one
 * the artifact type names; the six variants share this frame and differ only in
 * their `kind` and their facts. Without a declared piece the zone is read from
 * the prepared revision content: its own `from`, `subject`, `language`, title,
 * and attachment, or the named gap when the content carries none.
 * @param item - board item.
 * @param content - readable revision content.
 * @param body - content the derived piece reads.
 * @param derived - whether the zones are derived from the item instead of the frame.
 * @param gap - coverage recorder.
 * @returns the piece of the current stage.
 */
function pieceOf(
  item: FaberLoomBoardItem,
  content: Readonly<Record<string, unknown>>,
  body: CaseBody,
  derived: boolean,
  gap: GapRecorder,
): CaseP13Piece {
  const source = `content.${CASE_P13_FRAME_KEY}.piece`
  if (derived) return derivedPieceOf(item, body, gap)
  const declaredRaw = frameOf(content)['piece']
  const declared = recordOf(declaredRaw)
  const declaredKind = pieceKindOf(declared['kind'])
  const kind = declaredKind ?? pieceKindOf(PIECE_KIND_OF_ARTIFACT[item.artifactType])
  if (kind === null) gap('piece.kind', `${source}.kind`, 'ni el tipo de artefacto ni el contenido nombran una de las seis variantes')
  const facts: CaseP13FactRow[] = []
  const declaredFacts = declared['facts']
  if (Array.isArray(declaredFacts)) {
    declaredFacts.forEach((entry, index) => {
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
        gap(`piece.facts[${String(index)}]`, `${source}.facts[${String(index)}]`, 'el dato declarado no es un objeto')
        return
      }
      const record = entry as Record<string, unknown>
      const id = textOf(record['id'])
      const value = textOf(record['value'])
      if (id === null || value === null) {
        gap(`piece.facts[${String(index)}]`, `${source}.facts[${String(index)}]`, 'el dato declarado no trae identidad ni valor')
        return
      }
      facts.push({
        id,
        value,
        quoted: record['quoted'] === true,
        reference: record['reference'] === true,
        source: `${source}.facts[${String(index)}].value`,
      })
    })
  }
  const attachmentRecord = declared['attachment']
  const attachmentName = textOf(recordOf(attachmentRecord)['name'])
  if (attachmentName === null && attachmentRecord !== undefined) {
    gap('piece.attachment.name', `${source}.attachment.name`, 'el adjunto declarado no trae nombre')
  }
  const attachment = attachmentName === null
    ? null
    : { name: attachmentName, size: textOf(recordOf(attachmentRecord)['size']), source: `${source}.attachment` }
  if (kind === 'email') {
    for (const field of ['from', 'subject']) {
      if (!facts.some(fact => fact.id === field)) {
        gap(`piece.facts.${field}`, `${source}.facts`, `la pieza de correo no declara «${field}»`)
      }
    }
  }
  if (declaredRaw === undefined) gap('piece', source, 'el contenido no declara la pieza de la etapa')
  return {
    kind,
    title: textOf(declared['title']),
    facts,
    attachment,
    empty: facts.length === 0 ? { reason: declaredRaw === undefined ? 'sin-pieza' : 'sin-datos' } : null,
    source,
  }
}

/**
 * Read the piece from the prepared revision content when no producer declared
 * one. Only the fields the content itself carries become facts, and the screen
 * names a sender, a subject, and a language; the title and the attachment are
 * read the same way. The variant comes from the artifact type.
 * @param item - board item.
 * @param body - content the piece is read from.
 * @param gap - coverage recorder.
 * @returns the piece of the current stage.
 */
function derivedPieceOf(item: FaberLoomBoardItem, body: CaseBody, gap: GapRecorder): CaseP13Piece {
  const source = `content.${CASE_P13_FRAME_KEY}.piece`
  const kind = pieceKindOf(PIECE_KIND_OF_ARTIFACT[item.artifactType])
  if (kind === null) gap('piece.kind', `${source}.kind`, 'el tipo de artefacto no nombra una de las seis variantes')
  const facts: CaseP13FactRow[] = []
  for (const id of ['from', 'subject', 'language']) {
    const value = textOf(body.content[id])
    if (value === null) continue
    facts.push({ id, value, quoted: id === 'subject', reference: false, source: `${body.source}.${id}` })
  }
  const attachmentName = textOf(recordOf(body.content['attachment'])['name'])
  const attachment = attachmentName === null
    ? null
    : {
      name: attachmentName,
      size: textOf(recordOf(body.content['attachment'])['size']),
      source: `${body.source}.attachment`,
    }
  const title = textOf(body.content['title'])
  const hasBody = Object.keys(body.content).length > 0
  if (!hasBody) {
    gap('piece', 'item.content + item.revisions[].content', 'ninguna revisión preparada declara el contenido de la pieza')
  } else if (title === null && facts.length === 0) {
    gap('piece', source, 'el contenido no declara el título ni los datos de la pieza')
  }
  return {
    kind,
    title,
    facts,
    attachment,
    empty: facts.length === 0 ? { reason: hasBody ? 'sin-datos' : 'sin-pieza' } : null,
    source: body.source,
  }
}

/**
 * Read the quantity check from the billed lines. Each addend is the quantity the
 * line states and the page and line the field origin names; the total is the sum
 * of the addends and is null when any addend is missing, never a partial sum and
 * never a zero standing in for an absent line.
 * @param item - board item.
 * @param content - readable revision content.
 * @param body - content the lines are read from.
 * @param derived - whether the zones are derived from the item instead of the frame.
 * @param gap - coverage recorder.
 * @returns the quantity check.
 */
function quantityOf(
  item: FaberLoomBoardItem,
  content: Readonly<Record<string, unknown>>,
  body: CaseBody,
  derived: boolean,
  gap: GapRecorder,
): CaseP13Quantity {
  const source = `content.${CASE_P13_FRAME_KEY}.quantity`
  const declared = recordOf(derived ? undefined : frameOf(content)['quantity'])
  const rows: CaseP13QuantityRow[] = []
  const lines = body.content['lines']
  if (!Array.isArray(lines)) {
    gap('quantity.rows', `${body.source}.lines`, 'la pieza no declara líneas con cantidad')
  } else {
    lines.forEach((entry, index) => {
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
        gap(`quantity.rows[${String(index)}]`, `${body.source}.lines[${String(index)}]`, 'la línea no es un objeto')
        return
      }
      const record = entry as Record<string, unknown>
      const amount = numberOf(record['quantity'])
      const reference = textOf(record['sku'])
      const origin = item.fieldOrigins.find(field => field.field === `lines[${String(index)}].quantity`)
      const sourceRef = origin === undefined ? null : textOf(origin.ref)
      if (amount === null) gap(`quantity.rows[${String(index)}].amount`, `${body.source}.lines[${String(index)}].quantity`, 'la línea no declara cantidad')
      if (reference === null) gap(`quantity.rows[${String(index)}].reference`, `${body.source}.lines[${String(index)}].sku`, 'la línea no declara su referencia')
      if (sourceRef === null) gap(`quantity.rows[${String(index)}].sourceRef`, `item.fieldOrigins:lines[${String(index)}].quantity`, 'la cantidad no declara de dónde salió')
      rows.push({
        id: `line-${String(index + 1)}`,
        amount,
        reference,
        source: `${body.source}.lines[${String(index)}].quantity`,
        sourceRef,
      })
    })
  }
  const complete = rows.length > 0 && rows.every(row => row.amount !== null)
  const parts = complete ? rows.map(row => row.amount as number) : null
  const total = parts === null ? null : parts.reduce((sum, amount) => sum + amount, 0)
  if (rows.length > 0 && parts === null) gap('quantity.total', `${body.source}.lines[].quantity`, 'falta un sumando: el total no se calcula')
  const unit = textOf(declared['unit'])
  if (unit === null) gap('quantity.unit', `${source}.unit`, 'ninguna fuente declara la unidad del total')
  const context = textOf(declared['context'])
  if (context === null) gap('quantity.context', `${source}.context`, 'ninguna fuente declara el contexto que leyó la propuesta')
  const lessons = numberOf(declared['lessons'])
  if (lessons === null) gap('quantity.lessons', `${source}.lessons`, 'ninguna fuente declara cuántas lecciones usó la propuesta')
  return {
    total,
    unit,
    parts,
    rows,
    version: `v${String(item.version)}`,
    context,
    lessons,
    source: rows.length > 0 ? `${body.source}.lines` : source,
  }
}

/**
 * Read the three sections from the approval preview and the open doubts.
 * SALE DE LA EMPRESA takes the recipients of the declared effects, QUEDA
 * ESCRITO what each effect leaves written, and QUEDA ABIERTO the doubts plus the
 * reads the preview reports as failed or invalid. A row stays `pending` while
 * the item has not executed, which is the board's own state, not a copy of the
 * screen.
 * @param item - board item.
 * @param preview - approval preview of the piece.
 * @param restricted - whether the data class keeps content out of the payload.
 * @param gap - coverage recorder.
 * @returns the three sections.
 */
function sectionsOf(
  item: FaberLoomBoardItem,
  preview: ApprovalPreview,
  restricted: boolean,
  gap: GapRecorder,
): CaseP13Sections {
  if (restricted) return { leaves: [], written: [], open: [] }
  const leaves: CaseP13SectionRow[] = []
  const written: CaseP13SectionRow[] = []
  preview.effects.forEach((effect, index) => {
    const recipient = textOf(effect.recipient)
    if (recipient !== null) {
      leaves.push({
        id: effect.id,
        label: effect.label.length > 0 ? effect.label : effect.id,
        detail: recipient,
        pending: null,
        source: `content._approvalEffects[${String(index)}].recipient`,
      })
    }
    const staysWritten = textOf(effect.written)
    if (staysWritten === null) {
      gap(`sections.written[${String(index)}]`, `content._approvalEffects[${String(index)}].written`, 'el efecto no declara qué queda escrito')
      return
    }
    written.push({
      id: `${effect.id}:written`,
      label: staysWritten,
      detail: null,
      pending: item.state !== 'EJECUTADO',
      source: `content._approvalEffects[${String(index)}].written`,
    })
  })
  if (preview.effects.length === 0) {
    gap('sections.leaves', 'content._approvalEffects', 'la pieza no declara efectos: no hay nada que salga ni quede escrito')
  }
  const open: CaseP13SectionRow[] = item.doubts.map((doubt, index) => {
    gap(`sections.open[${String(index)}].detail`, `item.doubts[${String(index)}]`, 'la duda no declara qué queda esperando')
    return {
      id: `doubt-${String(index + 1)}`,
      label: doubt,
      detail: null,
      pending: null,
      source: `item.doubts[${String(index)}]`,
    }
  })
  preview.reads.forEach((read, index) => {
    // A read that answered leaves nothing open; a failed or unread one is what
    // the preview still waits for, and it keeps its own label and detail.
    if (read.status === 'ok' && read.role !== 'invalid') return
    const label = textOf(read.label) ?? textOf(read.id)
    const source = `content._decisionReads[${String(index)}]`
    if (label === null) {
      gap(`sections.open[read-${String(index)}].label`, source, 'la lectura pendiente no declara nombre')
      return
    }
    open.push({
      id: `read-${String(index + 1)}`,
      label,
      detail: textOf(read.detail) ?? textOf(read.system),
      pending: true,
      source,
    })
  })
  return { leaves, written, open }
}

/**
 * Read the stored certainty record. The value is never recomputed here: a
 * proposal with no estimate keeps its gap, and one with an estimate shows the
 * published value, its tone and the human adjustment kept apart.
 * @param content - readable revision content.
 * @param gap - coverage recorder.
 * @returns the certainty block.
 */
function certaintyOf(content: Readonly<Record<string, unknown>>, gap: GapRecorder): CaseP13Certainty {
  const source = `content.${CASE_P13_CERTAINTY_KEY}`
  const record = recordOf(content[CASE_P13_CERTAINTY_KEY])
  const percent = percentOf(record['percent'])
  const basePercent = percentOf(record['basePercent'])
  const reasons = textOf(record['reasons'])
  const tone = record['tone'] === 'measured' || record['tone'] === 'grey' ? record['tone'] : null
  const version = textOf(record['version'])
  if (percent === null && tone !== 'grey') {
    gap('certainty.percent', `${source}.percent`, 'no hay registro de certeza para esta propuesta')
  }
  if (reasons === null) gap('certainty.reasons', `${source}.reasons`, 'no hay registro de certeza para esta propuesta')
  const rawAdjustment = recordOf(record['adjustment'])
  const adjustmentValue = percentOf(rawAdjustment['value'])
  return {
    percent,
    basePercent,
    tone,
    reasons,
    version,
    adjustment: adjustmentValue === null
      ? { state: 'building', tag: 'sin ajuste guardado' }
      : {
        state: 'ready',
        value: adjustmentValue,
        reason: textOf(rawAdjustment['reason']),
        estimated: percent,
      },
    source,
  }
}

/**
 * Read the case history from the immutable revisions.
 * @param item - board item.
 * @param restricted - whether the data class keeps content out of the payload.
 * @param gap - coverage recorder.
 * @returns the history rows, oldest first.
 */
function historyOf(item: FaberLoomBoardItem, restricted: boolean, gap: GapRecorder): CaseP13HistoryRow[] {
  if (restricted) {
    if (item.revisions.length > 0) gap('history', 'item.revisions', 'clase de datos N3/N4: el historial no se proyecta')
    return []
  }
  return item.revisions.map((revision, index) => {
    const label = textOf(revision.summary)
    if (label === null) gap(`history[${String(index)}].label`, `item.revisions[${String(index)}].summary`, 'la revisión no declara resumen')
    return { id: `revision-${String(revision.version)}`, at: revision.at, label, source: `item.revisions[${String(index)}]` }
  })
}

/**
 * Project the declared effects for the decision zone.
 * @param preview - approval preview of the piece.
 * @returns one row per declared effect.
 */
function effectRowsOf(preview: ApprovalPreview): CaseP13EffectRow[] {
  return preview.effects.map((effect, index) => ({
    id: effect.id,
    kind: effect.kind,
    label: effect.label.length > 0 ? effect.label : effect.id,
    recipient: effect.recipient,
    reversible: effect.reversible,
    written: effect.written,
    source: `content._approvalEffects[${String(index)}]`,
  }))
}

/**
 * Read the decision. A revoked item offers nothing; a blocked one states why;
 * an offered one carries exactly the single approve action, and approving sends
 * nothing by itself. The state, the block reason, the effects, and the
 * reversibility are the approval preview's own answers; the only conditions the
 * preview cannot see are the item's revocation and the reader's write flag.
 * @param item - board item.
 * @param requester - the reader the projection answers for.
 * @param preview - approval preview of the piece.
 * @param content - readable revision content.
 * @param restricted - whether the data class keeps content out of the payload.
 * @param gap - coverage recorder.
 * @returns the decision block.
 */
function decisionOf(
  item: FaberLoomBoardItem,
  requester: { readonly id: string; readonly readOnly: boolean },
  preview: ApprovalPreview,
  content: Readonly<Record<string, unknown>>,
  restricted: boolean,
  gap: GapRecorder,
): CaseP13Decision {
  const revoked = item.archivedAt !== null || item.state === 'DESCARTADO' || item.state === 'SUSTITUIDO'
  let blockReason: string | null = null
  if (revoked) blockReason = 'La etapa se descartó: la decisión ya no existe.'
  else if (item.state !== 'PENDIENTE_CRITERIO') blockReason = preview.blockReason ?? 'La etapa no está esperando una decisión.'
  else if (item.stale) blockReason = preview.blockReason ?? 'La pieza cambió después de la revisión.'
  else if (!restricted && !preview.declared) blockReason = 'La pieza no declara sus efectos: no hay nada que aprobar.'
  else if (!restricted && !preview.canApprove) blockReason = preview.blockReason ?? 'La pieza no puede aprobarse.'
  else if (requester.readOnly) blockReason = 'La sesión no puede aprobar.'
  const state = revoked ? 'REVOKED' : blockReason === null ? 'OFFERED' : 'BLOCKED'
  const what = textOf(recordOf(frameOf(content)['decision'])['what'])
  if (what === null) gap('decision.what', `content.${CASE_P13_FRAME_KEY}.decision.what`, 'ninguna fuente declara qué va a pasar')
  const effects = restricted ? [] : effectRowsOf(preview)
  return {
    state,
    what,
    undoable: restricted || preview.effects.length === 0 ? null : preview.reversible,
    blockReason,
    effects,
    actions: state === 'OFFERED' ? [{ id: 'approve', kind: 'approve', effect: null }] : [],
    fingerprint: restricted ? null : preview.fingerprint,
    detail: { kind: 'item', ref: item.id },
    source: restricted ? 'item.state' : 'content._approvalEffects + item.state',
  }
}

/**
 * Build the six-zone projection of one case.
 * @param input - the reader, the item the board resolved for it, and its aggregates.
 * @returns the projection, with a gap per field no source filled.
 */
export function projectCaseP13(input: CaseP13ProjectionInput): CaseP13Projection {
  const { item, requester } = input
  const coverage: CaseP13Gap[] = []
  const gap: GapRecorder = (path, source, reason) => { coverage.push({ path, source, reason }) }
  // A restricted item keeps its content out of every payload (§8.4), as the
  // board detail already does with its summary and amount.
  const restricted = item.dataClass === 'N3' || item.dataClass === 'N4'
  const content: Readonly<Record<string, unknown>> = restricted ? {} : item.content
  if (restricted) gap('content', 'item.content', 'clase de datos N3/N4: el contenido no se proyecta')
  const preview = buildApprovalPreview(approvalItemOf(item))
  // A declared frame wins; without one the body is the prepared revision content.
  // A restricted item never derives, because its content stays out of the payload.
  const derived = !restricted && !declaresFrame(content)
  const body: CaseBody = derived ? bodyOf(item) : { content, source: 'content' }
  const stages = stagesOf(item, content, derived, input.aggregates ?? [], gap)
  const declaredSummary = textOf(frameOf(content)['summary'])
  const lastRevision = item.revisions[item.revisions.length - 1]
  const summary = restricted ? null : declaredSummary ?? (lastRevision === undefined ? null : textOf(lastRevision.summary))
  if (!restricted && summary === null) gap('summary', `content.${CASE_P13_FRAME_KEY}.summary`, 'ninguna fuente declara el resumen corto de la etapa')
  const header: CaseP13Header = {
    title: item.title,
    references: referencesOf(item, content, body, derived, gap),
    chips: chipsOf(item, content, derived, gap),
    chain: chainOf(item, content, gap),
  }
  const drawing: CaseP13DrawingStep[] = restricted
    ? []
    : preview.effects.map((effect, index) => ({
      id: `${effect.id}:draw`,
      effectId: effect.id,
      label: effect.label.length > 0 ? effect.label : effect.id,
      destination: effect.recipient,
      reversible: effect.reversible,
      source: `content._approvalEffects[${String(index)}]`,
    }))
  return {
    itemId: item.id,
    zones: ZONES,
    header,
    stages: stages.stages,
    currentStage: stages.current,
    summary,
    piece: pieceOf(item, content, body, derived, gap),
    quantity: quantityOf(item, content, body, derived, gap),
    sections: sectionsOf(item, preview, restricted, gap),
    certainty: certaintyOf(content, gap),
    history: historyOf(item, restricted, gap),
    drawing,
    decision: decisionOf(item, requester, preview, content, restricted, gap),
    coverage,
  }
}
