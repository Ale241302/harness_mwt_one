/**
 * The adapter from the board's P13 projection to the case screen's data model.
 *
 * The projection is authoritative: every value comes from a field the board
 * read, and every field it could not fill arrives as null with a coverage gap
 * that names the source. This module never substitutes a zero, a date, a sum, or
 * a sentence of its own; a missing value keeps its null and its gap so the
 * screen can print "not available" and say why. A projection with no stage or no
 * current stage cannot name the decision, and one whose six zones are all empty
 * would draw a hollow frame: both return null so the caller keeps the existing
 * detail.
 * @module @deepseek-ai/dsh-client-faberloom/src/client/v3/case-p13-data
 */
import type { CaseP13Projection, CaseP13SectionRow } from '@deepseek-ai/dsh-faberloom-view/types'
import type { FaberloomKey } from '../locales.ts'
import { MESA_TIME_ZONE } from '../mesa-date.ts'
import type {
  CaseP13Copy,
  CaseP13Data,
  CaseP13Fact,
  CaseP13Object,
  CaseP13QuantityRow,
  CaseP13Stage,
  CaseP13WrittenRow,
} from './case-p13.tsx'

/** The dictionary seat a fact id uses when the record names a known field. */
const FACT_LABELS: Readonly<Record<string, FaberloomKey>> = {
  from: 'case.piece.from',
  subject: 'case.piece.subject',
  language: 'case.piece.language',
}

const dayFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: MESA_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const timeFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: MESA_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * A visible day for one settled stage.
 * @param iso - the instant the record settled.
 * @returns the day in the pilot's presentation zone, or the ISO date prefix when unparseable.
 */
function dayWord(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso.slice(0, 10) : dayFormat.format(date)
}

/**
 * A visible day and time for one history row.
 * @param iso - the revision instant.
 * @returns the instant in the pilot's presentation zone, or the ISO date prefix when unparseable.
 */
function timeWord(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso.slice(0, 10) : timeFormat.format(date)
}

/**
 * Render one stage, keeping the word the record declares and adding the day it
 * settled. A settled stage with no declared word reads its state name; the mark
 * still says whether a human recorded it or the system confirmed it.
 * @param row - the stage the projection read.
 * @param t - the locale copy seat.
 * @returns the stage the screen draws.
 */
function stageOf(row: CaseP13Projection['stages'][number], t: CaseP13Copy): CaseP13Stage {
  if (row.state === 'neutral' || row.state === 'confirmed') {
    const word = row.word ?? t(row.state === 'neutral' ? 'case.stage.approved' : 'case.stage.confirmed')
    return {
      id: row.id,
      label: row.label,
      state: row.state === 'neutral' ? 'approved' : 'done',
      stateWord: row.settledAt === null ? word : t('case.stage.stamp', { word, date: dayWord(row.settledAt) }),
    }
  }
  return { id: row.id, label: row.label, state: row.state === 'selected' ? 'now' : 'later' }
}

/**
 * Whether the six zones carry nothing a reader could act on. Such a projection
 * still lists coverage gaps, but a frame over it would be a shell: the caller
 * keeps the existing detail instead.
 * @param projection - the board's P13 projection.
 * @returns true when every zone is empty.
 */
function zonesAreEmpty(projection: CaseP13Projection): boolean {
  const { header, piece, quantity, sections, certainty, decision } = projection
  return header.references.length === 0
    && header.chips.length === 0
    && header.chain.length === 0
    && projection.stages.length === 0
    && piece.title === null
    && piece.facts.length === 0
    && piece.attachment === null
    && quantity.rows.length === 0
    && quantity.total === null
    && sections.leaves.length === 0
    && sections.written.length === 0
    && sections.open.length === 0
    && certainty.percent === null
    && projection.history.length === 0
    && projection.drawing.length === 0
    && decision.what === null
    && decision.effects.length === 0
}

/**
 * Convert one projection into the screen's data model.
 * @param projection - the board's P13 projection.
 * @param t - the locale copy seat.
 * @returns every zone the screen renders, or null when the projection cannot name the stage the footer approves.
 */
export function caseP13DataOf(projection: CaseP13Projection, t: CaseP13Copy): CaseP13Data | null {
  // Without a stage chain and a current stage the footer has no stage number to
  // approve and the frame has no steps to draw; no number is invented.
  if (projection.stages.length === 0 || projection.currentStage === null) return null
  /** Why one projection field is null, as the projection recorded it. */
  const gapReason = (path: string): string | null => {
    const found = projection.coverage.find(gap => gap.path === path)
    return found === undefined ? null : found.reason
  }
  const linkRows = (rows: CaseP13Projection['header']['chips']): CaseP13Object[] =>
    rows.flatMap(row => row.label === null ? [] : [{ id: row.id, label: row.label }])
  const facts: CaseP13Fact[] = projection.piece.facts.map((fact) => {
    const label = FACT_LABELS[fact.id]
    return {
      id: fact.id,
      ...label === undefined ? {} : { label },
      value: fact.value,
      quoted: fact.quoted,
      reference: fact.reference,
    }
  })
  const rows: CaseP13QuantityRow[] = projection.quantity.rows.map((row, index) => ({
    id: row.id,
    amount: row.amount === null ? null : String(row.amount),
    reference: row.reference,
    source: row.sourceRef,
    amountGap: gapReason(`quantity.rows[${String(index)}].amount`),
    referenceGap: gapReason(`quantity.rows[${String(index)}].reference`),
    sourceGap: gapReason(`quantity.rows[${String(index)}].sourceRef`),
  }))
  const quantity = projection.quantity
  const total = quantity.total === null
    ? null
    : quantity.unit === null ? String(quantity.total) : `${String(quantity.total)} ${quantity.unit}`
  const irreversible = projection.decision.effects.filter(effect => !effect.reversible).map(effect => effect.label)
  const sections = projection.sections
  const openRow = (row: CaseP13SectionRow): { readonly id: string; readonly label: string; readonly detail: string | null } =>
    ({ id: row.id, label: row.label, detail: row.detail })
  const writtenRow = (row: CaseP13SectionRow): CaseP13WrittenRow =>
    ({ id: row.id, label: row.label, pending: row.pending === true })
  const canApprove = projection.decision.state === 'OFFERED'
    && projection.decision.actions.some(action => action.kind === 'approve')
  return {
    title: projection.header.title,
    references: projection.header.references.map(row => row.value),
    chips: linkRows(projection.header.chips),
    chain: linkRows(projection.header.chain),
    stages: projection.stages.map(row => stageOf(row, t)),
    currentStage: projection.currentStage,
    summary: projection.summary,
    piece: {
      kind: projection.piece.kind,
      title: projection.piece.title,
      facts,
      attachment: projection.piece.attachment === null
        ? null
        : { name: projection.piece.attachment.name, size: projection.piece.attachment.size },
      empty: projection.piece.empty === null
        ? null
        : t(projection.piece.empty.reason === 'sin-pieza' ? 'case.piece.emptyNone' : 'case.piece.emptyData'),
      gap: gapReason('piece'),
    },
    quantity: {
      total,
      parts: quantity.parts === null ? null : quantity.parts.map(String).join(' + '),
      rows,
      version: quantity.version,
      context: quantity.context,
      lessons: quantity.lessons,
      gap: gapReason('quantity.total') ?? gapReason('quantity.rows') ?? gapReason('quantity.unit'),
      noteGap: [gapReason('quantity.context'), gapReason('quantity.lessons')].filter(reason => reason !== null).join(t('case.quantity.separator')) || null,
    },
    leaves: sections.leaves.map(row => ({ id: row.id, label: row.label })),
    written: sections.written.map(writtenRow),
    open: sections.open.map(openRow),
    certainty: {
      percent: projection.certainty.percent,
      basePercent: projection.certainty.basePercent ?? null,
      tone: projection.certainty.tone ?? null,
      version: projection.certainty.version ?? null,
      reasons: projection.certainty.reasons,
      adjustment: projection.certainty.adjustment.state === 'ready'
        ? { value: projection.certainty.adjustment.value ?? 0, reason: projection.certainty.adjustment.reason }
        : null,
      drawing: projection.drawing.map(step => `${step.label}${t('case.drawing.sep')}${step.destination}`),
      history: projection.history.map(row => ({ id: row.id, at: timeWord(row.at), label: row.label })),
      gap: gapReason('certainty.percent'),
    },
    decision: {
      what: projection.decision.what,
      noUndo: projection.decision.undoable === null
        ? null
        : projection.decision.undoable
          ? t('case.decide.undoable')
          : irreversible.length > 0
            ? irreversible.join(t('case.quantity.separator'))
            : t('case.decide.undoEffect'),
      gap: gapReason('decision.what'),
      canApprove,
      fingerprint: projection.decision.fingerprint ?? null,
      blocked: canApprove
        ? null
        : projection.decision.blockReason
          ?? t(projection.decision.state === 'REVOKED' ? 'case.decide.revoked' : 'case.decide.blocked'),
    },
  }
}

/**
 * Whether the projection carries a prepared piece or its consequences. A frame
 * with only stages describes a task, and the task detail is its screen: the case
 * frame is for a proposal someone prepared (a piece, declared effects, or the
 * sections that say what is written and left open).
 * @param projection - the board's P13 projection.
 * @returns true when the item holds a piece, sections or effects.
 */
export function caseHasPreparedPiece(projection: CaseP13Projection): boolean {
  return projection.piece.title !== null
    || projection.piece.facts.length > 0
    || projection.piece.attachment !== null
    || projection.decision.effects.length > 0
    || projection.sections.leaves.length > 0
    || projection.sections.written.length > 0
    || projection.sections.open.length > 0
}

/**
 * The frame to draw for one projection, or null when the caller must keep the
 * existing detail. A projection with no stage chain cannot name the stage the
 * footer approves, and one whose zones are all empty would draw a hollow frame.
 * @param projection - the board's P13 projection.
 * @param t - the locale copy seat.
 * @returns the screen data, or null for the fallback.
 */
export function caseP13FrameOf(projection: CaseP13Projection, t: CaseP13Copy): CaseP13Data | null {
  if (zonesAreEmpty(projection)) return null
  return caseP13DataOf(projection, t)
}
