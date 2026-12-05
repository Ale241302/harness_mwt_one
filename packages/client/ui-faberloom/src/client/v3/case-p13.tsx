/**
 * The P13 case screen: a fixed frame with six zones - header, stages, current
 * stage, pieces that leave the company, the right detail panel with tabs, and
 * Decidir fixed at the foot of the right column.
 *
 * The screen is presentation only: every reference, quantity source, log row
 * and decision line arrives as data, every word arrives through the locale
 * dictionary, and the caller owns the actions. Opening a tab or the drawing
 * changes the panel body, never the decision footer.
 */
import { useId, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import clsx from 'clsx'
import type { FaberloomKey } from '../locales.ts'
import { V3Menu } from './menu.tsx'
import type { V3MenuEntry } from './menu.tsx'
import { V3Reference, V3References } from './reference.tsx'
import { V3Status } from './status.tsx'
import css from './case-p13.module.css'

/** Copy seat: every visible word comes from the locale dictionary. */
export type CaseP13Copy = (key: FaberloomKey, params?: Record<string, unknown>) => string

/** The six pieces a case frame can carry. */
export type CaseP13PieceKind = 'email' | 'proforma' | 'quote' | 'awb' | 'registry' | 'notice'

/** One fact of the main piece. */
export interface CaseP13Fact {
  readonly id: string
  /** Dictionary key of the visible label; a fact the record names in its own words shows its id. */
  readonly label?: FaberloomKey
  readonly value: string
  /** Render the value in quotes, as in an email subject. */
  readonly quoted?: boolean
  /** Render the value as one unbreakable data reference. */
  readonly reference?: boolean
}

/** The file that leaves with the piece. */
export interface CaseP13Attachment {
  readonly name: string
  /** Declared size, or null when the source states none. */
  readonly size: string | null
}

/** The main piece of the current stage. */
export interface CaseP13Piece {
  /** Variant the record declares, or null when neither the artifact nor the content names one. */
  readonly kind: CaseP13PieceKind | null
  readonly title: string | null
  readonly facts: readonly CaseP13Fact[]
  readonly attachment: CaseP13Attachment | null
  /** Why the variant carries no facts, when it does not. */
  readonly empty?: string | null
  /** Why the title is missing, when it is. */
  readonly gap?: string | null
}

/** A stage that already settled: a recorded decision or a system confirmation. */
export interface CaseP13SettledStage {
  readonly id: string
  readonly label: string
  readonly state: 'approved' | 'done'
  /** Visible word with its date, for example "Aprobada - mié 25-nov". */
  readonly stateWord: string
}

/** The selected stage or one that still waits. */
export interface CaseP13OpenStage {
  readonly id: string
  readonly label: string
  readonly state: 'now' | 'later'
}

/** One of the five steps. */
export type CaseP13Stage = CaseP13SettledStage | CaseP13OpenStage

/** One source of the quantity check. */
export interface CaseP13QuantityRow {
  readonly id: string
  /** The addend, or null when the line states none: the row prints the gap, never zero. */
  readonly amount: string | null
  /** The unbreakable reference of the source, for example "SA-4410", or null. */
  readonly reference: string | null
  /** Where the row comes from, for example "OC_900412.pdf, p. 1, línea 1", or null. */
  readonly source: string | null
  /** Why the addend is missing, when it is. */
  readonly amountGap?: string | null
  /** Why the reference is missing, when it is. */
  readonly referenceGap?: string | null
  /** Why the source is missing, when it is. */
  readonly sourceGap?: string | null
}

/** The quantity check the current stage reads. */
export interface CaseP13Quantity {
  /** The checked total, for example "640 pares", or null when the check has no total. */
  readonly total: string | null
  /** The addends, for example "320 + 200 + 120", or null. */
  readonly parts: string | null
  readonly rows: readonly CaseP13QuantityRow[]
  /** Version the proposal used, for example "v2", or null. */
  readonly version: string | null
  /** Context the proposal read, for example "Lista de precios 2026 v4", or null. */
  readonly context: string | null
  /** Lessons the proposal used, or null. */
  readonly lessons: number | null
  /** Why the check has no total, when it does not. */
  readonly gap?: string | null
  /** Why the version context or the lesson count is missing, when one is. */
  readonly noteGap?: string | null
}

/** One clickable object of the frame, such as a chip or a chain row. */
export interface CaseP13Object {
  readonly id: string
  readonly label: string
}

/** One row that stays written when the stage runs. */
export interface CaseP13WrittenRow {
  readonly id: string
  readonly label: string
  /** Not run yet: the row shows the visible "Por ejecutar" word. */
  readonly pending: boolean
}

/** One row that stays open after the stage runs. */
export interface CaseP13OpenRow {
  readonly id: string
  readonly label: string
  readonly detail: string | null
}

/** One entry of the case history. */
export interface CaseP13HistoryRow {
  readonly id: string
  /** Visible time, for example "mié 25-nov 10:22". */
  readonly at: string
  readonly label: string | null
}

/** What the right panel shows besides the decision. */
export interface CaseP13Certainty {
  /** Proposal certainty, 0-100, or null while the cohort is grey. */
  readonly percent: number | null
  /** Estimate before calibration, shown while the cohort is grey. */
  readonly basePercent?: number | null
  /** `grey` while fewer than ten decisions exist, `measured` after. */
  readonly tone?: 'grey' | 'measured' | null
  /** Formula version, or null. */
  readonly version?: string | null
  /** Human adjustment, kept apart from the estimate. */
  readonly adjustment?: { readonly value: number; readonly reason: string | null } | null
  /** One line with the factors the system read. */
  readonly reasons?: string | null
  readonly drawing: readonly string[]
  readonly history: readonly CaseP13HistoryRow[]
  /** Why the certainty is missing, when it is. */
  readonly gap?: string | null
}

/** The decision the footer names. */
export interface CaseP13Decision {
  /** What will happen, in one line, or null when no source states it. */
  readonly what: string | null
  /** What cannot be undone, in one line, or null. */
  readonly noUndo: string | null
  /** Why a line is missing, when it is. */
  readonly gap?: string | null
  /** True only when a live decision carries an approve action. */
  readonly canApprove: boolean
  /** Fingerprint of the piece and effects the reader reviewed. */
  readonly fingerprint: string | null
  /** Why the approval is unavailable, when it is. */
  readonly blocked?: string | null
}

/** Everything the case screen renders. */
export interface CaseP13Data {
  readonly title: string
  readonly references: readonly string[]
  readonly chips: readonly CaseP13Object[]
  /** The chain of solutions, shown inside the header menu. */
  readonly chain: readonly CaseP13Object[]
  readonly stages: readonly CaseP13Stage[]
  /** One-based number of the stage the frame shows. */
  readonly currentStage: number
  /** Short current-stage line the phone shows without expanding. */
  readonly summary: string | null
  readonly piece: CaseP13Piece
  readonly quantity: CaseP13Quantity
  readonly leaves: readonly CaseP13Object[]
  readonly written: readonly CaseP13WrittenRow[]
  readonly open: readonly CaseP13OpenRow[]
  readonly certainty: CaseP13Certainty
  readonly decision: CaseP13Decision
}

/** What the caller does when the reader acts. */
export interface CaseP13Actions {
  readonly onOpenChip: (id: string) => void
  readonly onOpenChain: (id: string) => void
  readonly onOpenSource: (id: string) => void
  readonly onOpenFull: () => void
  readonly onAskChanges: () => void
  readonly onEditPiece: () => void
  readonly onRemovePiece: () => void
  readonly onOpenCertainty: () => void
  /** Save the human needle, keeping the system estimate apart. */
  readonly onTuneCertainty: (value: number, reason: string | null) => void
  /** Remove the human needle, keeping the estimate. */
  readonly onClearCertainty: () => void
  readonly onOpenDecisionDetail: () => void
  /** Open the conversation that iterates this case with its declared context. */
  readonly onIterate: () => void
  /** The one filled control: approve the reviewed fingerprint. */
  readonly onApprove: (fingerprint: string | null) => void
}

/** Props of the case screen. */
export interface CaseP13Props {
  readonly t: CaseP13Copy
  readonly data: CaseP13Data
  readonly actions: CaseP13Actions
  /** Heading level of the case title: the assembled Mesa already owns the page `h1`. */
  readonly heading?: 'h1' | 'h2'
}

const TAB_IDS = ['support', 'history'] as const

type CaseP13Tab = (typeof TAB_IDS)[number]

/**
 * Render a value the record does not carry: the visible "not available" word
 * and, when the projection names one, the gap that says why. The screen never
 * fills the slot with a zero, a date, or a sentence of its own.
 * @param props.t - the locale copy seat.
 * @param props.gap - the reason the projection recorded, or null.
 * @returns the missing-value mark.
 */
function Missing({ t, gap }: { readonly t: CaseP13Copy; readonly gap?: string | null | undefined }) {
  return (
    <span className={css.missing} data-missing="true">
      {t('case.missing')}
      {gap === null || gap === undefined || gap.length === 0 ? null : <span className={css.gapReason}>{gap}</span>}
    </span>
  )
}

/** The visible word of one stage. */
function stageWord(stage: CaseP13Stage, t: CaseP13Copy): string {
  if (stage.state === 'approved' || stage.state === 'done') return stage.stateWord
  return stage.state === 'now' ? t('case.stage.now') : t('case.stage.later')
}

/** The mark a stage draws: neutral for a recorded decision, green for a confirmation, none while it waits. */
function stageMark(stage: CaseP13Stage, t: CaseP13Copy): ReactNode {
  if (stage.state === 'approved') return <V3Status kind="neutral">{stage.stateWord}</V3Status>
  if (stage.state === 'done') return <V3Status kind="confirmed">{stage.stateWord}</V3Status>
  return (
    <span className={stage.state === 'now' ? css.stageNow : css.stageLater}>
      {stage.state === 'now' ? t('case.stage.now') : t('case.stage.later')}
    </span>
  )
}

/**
 * Render the P13 case screen.
 * @param props.t - the locale copy seat.
 * @param props.data - the case, its stages, piece and decision.
 * @param props.actions - the caller's commands.
 * @param props.heading - the heading level of the case title, `h1` when the frame is the page.
 * @returns the six-zone frame.
 */
export function CaseP13({ t, data, actions, heading }: CaseP13Props) {
  const uid = useId()
  const [tab, setTab] = useState<CaseP13Tab>('support')
  const [breakdown, setBreakdown] = useState(true)
  const [tuning, setTuning] = useState(false)
  const [needle, setNeedle] = useState(data.certainty.adjustment?.value ?? data.certainty.percent ?? 0)
  const [reason, setReason] = useState(data.certainty.adjustment?.reason ?? '')
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const breakdownId = `${uid}-breakdown`
  const buildingId = `${uid}-building`
  // A piece with only an attachment is still content: the file name and the
  // piece actions stay visible, so an attachment never reads as an empty zone.
  const pieceEmpty = data.piece.title === null && data.piece.facts.length === 0 && data.piece.attachment === null
  const pieceEmptyReason = data.piece.gap ?? data.piece.empty
  const quantityEmpty = data.quantity.total === null
    && data.quantity.parts === null
    && data.quantity.rows.length === 0
    && data.quantity.context === null
    && data.quantity.lessons === null
  const quantityEmptyReason = data.quantity.gap ?? data.quantity.noteGap
  // The needle shows the human adjustment when it exists; the system estimate
  // stays visible beside it, so the two values are never conflated.
  const needlePercent = data.certainty.adjustment?.value
    ?? data.certainty.percent
    ?? data.certainty.basePercent
    ?? 0

  const headerEntries: readonly V3MenuEntry[] = data.chain.map(row => ({
    id: row.id,
    label: row.label,
    onSelect: () => { actions.onOpenChain(row.id) },
  }))
  const pieceEntries: readonly V3MenuEntry[] = [
    { id: 'edit', label: t('case.piece.edit'), onSelect: actions.onEditPiece },
    { id: 'remove', label: t('case.piece.remove'), onSelect: actions.onRemovePiece },
  ]

  const selectTab = (next: CaseP13Tab): void => {
    setTab(next)
    const index = TAB_IDS.indexOf(next)
    if (index >= 0) tabRefs.current[index]?.focus()
  }

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const current = TAB_IDS.indexOf(tab)
    const next = event.key === 'ArrowRight'
      ? TAB_IDS[(current + 1) % TAB_IDS.length]
      : event.key === 'ArrowLeft'
        ? TAB_IDS[(current + TAB_IDS.length - 1) % TAB_IDS.length]
        : event.key === 'Home' ? TAB_IDS[0] : TAB_IDS[TAB_IDS.length - 1]
    if (next !== undefined) selectTab(next)
  }

  return (
    <article className={css.case} aria-labelledby={`${uid}-title`}>
      <header className={css.header} data-zone="header">
        <div className={css.headerMain}>
          {heading === 'h2'
            ? <h2 id={`${uid}-title`} className={css.title}>{data.title}</h2>
            : <h1 id={`${uid}-title`} className={css.title}>{data.title}</h1>}
          <div className={css.refLine}>
            <V3References values={data.references} />
          </div>
          <ul className={css.chips}>
            {data.chips.map(chip => (
              <li key={chip.id}>
                <button type="button" className={css.chip} onClick={() => { actions.onOpenChip(chip.id) }}>
                  {chip.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <V3Menu label={t('case.moreActions')} entries={headerEntries} />
      </header>

      <ol className={css.stages} data-zone="stages" aria-label={t('case.stagesLabel')}>
        {data.stages.map((stage, index) => (
          <li
            key={stage.id}
            className={clsx(css.stage, stage.state === 'now' && css.stageCurrent)}
            data-stage={stage.state}
            aria-current={stage.state === 'now' ? 'step' : undefined}
            aria-label={`${t('case.stage.n', { n: index + 1 })}: ${stage.label}, ${stageWord(stage, t)}`}
          >
            <span className={css.stageIndex}>{index + 1}</span>
            <span className={css.stageLabel}>{stage.label}</span>
            {stageMark(stage, t)}
          </li>
        ))}
      </ol>

      <div className={css.body}>
        <div className={css.left}>
          <section className={css.current} data-zone="current" aria-label={t('case.current.label', { n: data.currentStage })}>
            <p className={css.overline}>{t('case.current.label', { n: data.currentStage })}</p>
            <p className={css.summary} data-case-summary>
              {data.summary === null ? <Missing t={t} /> : data.summary}
            </p>
            <article className={css.piece} data-piece={data.piece.kind ?? 'none'}>
              {pieceEmpty ? (
                <p className={css.gapLine}>
                  {pieceEmptyReason === null || pieceEmptyReason === undefined ? <Missing t={t} /> : pieceEmptyReason}
                </p>
              ) : (
                <>
                  <div className={css.pieceHead}>
                    <h2 className={css.pieceTitle}>
                      {data.piece.title === null ? <Missing t={t} gap={data.piece.gap} /> : data.piece.title}
                    </h2>
                    <V3Menu label={t('case.piece.moreActions')} entries={pieceEntries} />
                  </div>
                  <dl className={css.facts}>
                    {data.piece.facts.map(fact => (
                      <div className={css.fact} key={fact.id}>
                        <dt>{fact.label === undefined ? fact.id : t(fact.label)}</dt>
                        <dd>
                          {fact.reference === true
                            ? <V3Reference>{fact.value}</V3Reference>
                            : fact.quoted === true ? t('case.piece.subjectValue', { value: fact.value }) : fact.value}
                        </dd>
                      </div>
                    ))}
                    {data.piece.attachment === null ? null : (
                      <div className={css.fact}>
                        <dt>{t('case.piece.attachment')}</dt>
                        <dd>
                          <V3Reference>{data.piece.attachment.name}</V3Reference>
                          {data.piece.attachment.size === null
                            ? <> <Missing t={t} /></>
                            : ` ${data.piece.attachment.size}`}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {data.piece.empty === null || data.piece.empty === undefined
                    || data.piece.title !== null || data.piece.attachment !== null
                    ? null
                    : <p className={css.gapLine}>{data.piece.empty}</p>}
                  <div className={css.pieceLinks}>
                    <button type="button" className={css.link} data-variant="link" onClick={actions.onOpenFull}>
                      {t('case.piece.seeFull')}
                    </button>
                    <button type="button" className={css.link} data-variant="link" onClick={actions.onAskChanges}>
                      {t('case.piece.askChanges')}
                    </button>
                  </div>
                </>
              )}
            </article>

            <div className={css.quantity}>
              {quantityEmpty ? (
                <p className={css.gapLine}>
                  {quantityEmptyReason === null || quantityEmptyReason === undefined ? <Missing t={t} /> : quantityEmptyReason}
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    className={css.quantityToggle}
                    aria-expanded={breakdown}
                    aria-controls={breakdownId}
                    onClick={() => { setBreakdown(value => !value) }}
                  >
                    {data.quantity.total === null
                      ? <V3Status kind="pending">{t('case.quantity.missing')}</V3Status>
                      : <V3Status kind="confirmed">{t('case.quantity.label', { total: data.quantity.total })}</V3Status>}
                  </button>
                  <div id={breakdownId} className={css.breakdown} hidden={!breakdown}>
                    {data.quantity.gap === null || data.quantity.gap === undefined ? null : (
                      <p className={css.gapLine}>
                        <Missing t={t} gap={data.quantity.gap} />
                      </p>
                    )}
                    {data.quantity.total === null || data.quantity.parts === null ? null : (
                      <p className={css.breakdownLine}>
                        {t('case.quantity.parts', { total: data.quantity.total, parts: data.quantity.parts })}
                      </p>
                    )}
                    <ul className={css.sources}>
                      {data.quantity.rows.map(row => (
                        <li key={row.id}>
                          <button type="button" className={css.sourceRow} onClick={() => { actions.onOpenSource(row.id) }}>
                            <span className={css.amount}>
                              {row.amount === null ? <Missing t={t} gap={row.amountGap} /> : row.amount}
                            </span>
                            <span className={css.sep} aria-hidden="true">{t('case.quantity.separator')}</span>
                            {row.reference === null
                              ? <Missing t={t} gap={row.referenceGap} />
                              : <V3Reference>{row.reference}</V3Reference>}
                            <span className={css.sep} aria-hidden="true">{t('case.quantity.separator')}</span>
                            {row.source === null
                              ? <Missing t={t} gap={row.sourceGap} />
                              : <span className={css.source}>{row.source}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {data.quantity.version === null && data.quantity.context === null && data.quantity.lessons === null
                      ? null
                      : (
                        <p className={css.note}>
                          {[
                            ...data.quantity.version === null ? [] : [t('case.quantity.noteVersion', { version: data.quantity.version })],
                            ...data.quantity.context === null ? [] : [t('case.quantity.noteContext', { context: data.quantity.context })],
                            ...data.quantity.lessons === null ? [] : [t('case.quantity.noteLessons', { count: data.quantity.lessons })],
                          ].join(t('case.quantity.separator'))}
                        </p>
                      )}
                    {data.quantity.noteGap === null || data.quantity.noteGap === undefined ? null : (
                      <p className={css.gapLine}>
                        <Missing t={t} gap={data.quantity.noteGap} />
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          <div className={css.sections} data-zone="sections">
            {data.leaves.length === 0 && data.written.length === 0 && data.open.length === 0
              ? (
                <div className={css.sectionsEmpty}>
                  <p className={css.gapLine} data-empty="true">{t('case.sections.empty')}</p>
                  <button type="button" className={css.outline} onClick={actions.onIterate}>
                    {t('case.iterate')}
                  </button>
                </div>
              )
              : (
                <>
                  <section className={css.section} aria-label={t('case.section.leaves')}>
                    <h3 className={css.sectionTitle}>{t('case.section.leaves')}</h3>
                    <ul className={css.rows}>
                      {data.leaves.map(row => <li className={css.row} key={row.id}>{row.label}</li>)}
                    </ul>
                  </section>
                  <section className={css.section} aria-label={t('case.section.written')}>
                    <h3 className={css.sectionTitle}>{t('case.section.written')}</h3>
                    <ul className={css.rows}>
                      {data.written.map(row => (
                        <li className={css.row} key={row.id}>
                          <span>{row.label}</span>
                          {row.pending ? <span className={css.pending}>{t('case.state.toRun')}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section className={css.section} aria-label={t('case.section.open')}>
                    <h3 className={css.sectionTitle}>{t('case.section.open')}</h3>
                    <ul className={css.rows}>
                      {data.open.map(row => (
                        <li className={css.row} key={row.id}>
                          <span>{row.label}</span>
                          <span className={css.rowDetail}>
                            {row.detail === null ? <Missing t={t} /> : row.detail}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}
          </div>
        </div>

        <aside className={css.side} data-zone="side">
          <section className={css.panel} aria-label={t('case.tabsLabel')}>
            <div className={css.tabList} role="tablist" aria-label={t('case.tabsLabel')}>
              {TAB_IDS.map((id, index) => (
                <button
                  key={id}
                  ref={(node) => { tabRefs.current[index] = node }}
                  type="button"
                  role="tab"
                  id={`${uid}-${id}-tab`}
                  className={clsx(css.tab, tab === id && css.tabSelected)}
                  aria-selected={tab === id}
                  aria-controls={`${uid}-${id}-panel`}
                  tabIndex={tab === id ? 0 : -1}
                  onClick={() => { setTab(id) }}
                  onKeyDown={onTabKeyDown}
                >
                  {t(id === 'support' ? 'case.tabs.support' : 'case.tabs.history')}
                </button>
              ))}
            </div>
            {TAB_IDS.map(id => (
              <div
                key={id}
                role="tabpanel"
                id={`${uid}-${id}-panel`}
                aria-labelledby={`${uid}-${id}-tab`}
                className={css.panelBody}
                hidden={tab !== id}
                tabIndex={0}
              >
                {id === 'support' ? (
                  <div className={css.support}>
                    <p className={css.certainty}>
                      <span className={css.certaintyLabel}>{t('case.certainty.label')}</span>
                      {t('case.certainty.separator')}
                      {data.certainty.percent !== null
                        ? <strong>{`${String(data.certainty.percent)} %`}</strong>
                        : data.certainty.tone === 'grey'
                          ? <span className={css.certaintyGrey}>{t('case.certainty.grey')}</span>
                          : <Missing t={t} gap={data.certainty.gap} />}
                    </p>
                    {data.certainty.tone === null && data.certainty.percent === null && data.certainty.basePercent === null
                      ? null
                      : (
                        <div
                          className={css.gauge}
                          data-tone={data.certainty.tone ?? 'none'}
                          style={{ '--needle': `${String(needlePercent)}%` } as CSSProperties}
                          aria-hidden="true"
                        >
                          <span className={css.gaugeTrack} />
                          <span className={css.gaugeNeedle} />
                          <ul className={css.gaugeTicks}>
                            {[0, 20, 40, 60, 80, 100].map(tick => <li key={tick}>{tick}</li>)}
                          </ul>
                        </div>
                      )}
                    {data.certainty.tone === 'grey'
                      ? <p className={css.certaintyNote}>{t('case.certainty.greyWhy')}</p>
                      : null}
                    {data.certainty.reasons === null || data.certainty.reasons === undefined
                      ? null
                      : <p className={css.certaintyNote}>{data.certainty.reasons}</p>}
                    {data.certainty.percent === null && data.certainty.tone !== 'grey' ? null : (
                      <button type="button" className={css.link} data-variant="link" onClick={actions.onOpenCertainty}>
                        {t('case.certainty.why')}
                      </button>
                    )}
                    <div className={css.tune}>
                      <button
                        type="button"
                        className={css.outline}
                        disabled={data.certainty.tone === null && data.certainty.percent === null && data.certainty.basePercent === null}
                        onClick={() => { setTuning(value => !value) }}
                      >
                        {t('case.certainty.tune')}
                      </button>
                      {data.certainty.adjustment === null || data.certainty.adjustment === undefined
                        ? null
                        : (
                          <button type="button" className={css.outline} onClick={actions.onClearCertainty}>
                            {t('case.certainty.clear')}
                          </button>
                        )}
                      <span id={buildingId} className={css.building}>
                        {data.certainty.adjustment === null || data.certainty.adjustment === undefined
                          ? t('case.certainty.estimateOnly')
                          : t('case.certainty.adjusted', {
                            value: String(data.certainty.adjustment.value),
                            estimated: String(data.certainty.percent ?? data.certainty.basePercent ?? ''),
                          })}
                      </span>
                    </div>
                    {tuning ? (
                      <div className={css.tuneForm}>
                        <label className={css.tuneLabel}>
                          {t('case.certainty.needle')}
                          <output className={css.tuneValue}>{`${String(needle)} %`}</output>
                          <input
                            className={css.tuneRange}
                            type="range"
                            min={0}
                            max={100}
                            step={20}
                            value={needle}
                            onChange={(event) => { setNeedle(Number(event.target.value)) }}
                          />
                        </label>
                        <label className={css.tuneLabel}>
                          {t('case.certainty.reason')}
                          <input
                            className={css.tuneInput}
                            type="text"
                            value={reason}
                            onChange={(event) => { setReason(event.target.value) }}
                          />
                        </label>
                        <div className={css.tuneActions}>
                          <button
                            type="button"
                            className={css.outline}
                            onClick={() => {
                              actions.onTuneCertainty(needle, reason.trim().length === 0 ? null : reason.trim())
                              setTuning(false)
                            }}
                          >
                            {t('case.certainty.save')}
                          </button>
                          <button type="button" className={css.outline} onClick={() => { setTuning(false) }}>
                            {t('case.certainty.cancel')}
                          </button>
                        </div>
                      </div>
                    ) : null}
                    <details className={css.drawing}>
                      <summary>{t('case.drawing')}</summary>
                      <ul className={css.rows}>
                        {data.certainty.drawing.map((line, index) => <li className={css.row} key={`${String(index)}-${line}`}>{line}</li>)}
                      </ul>
                    </details>
                  </div>
                ) : (
                  <ul className={css.history}>
                    {data.certainty.history.map(row => (
                      <li className={css.historyRow} key={row.id}>
                        <span className={css.historyAt}>{row.at}</span>
                        <span>{row.label === null ? <Missing t={t} /> : row.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>

          <div className={css.decide} data-zone="decide" data-case-decide role="group" tabIndex={-1} aria-label={t('case.decide.label')}>
            {data.decision.canApprove ? (
              <>
                <p className={css.decideLine}>
                  <strong>{t('case.decide.what')}</strong>
                  {': '}
                  {data.decision.what === null ? <Missing t={t} gap={data.decision.gap} /> : data.decision.what}
                </p>
                <p className={css.decideLine}>
                  <strong>{t('case.decide.noUndo')}</strong>
                  {': '}
                  {data.decision.noUndo === null ? <Missing t={t} gap={data.decision.gap} /> : data.decision.noUndo}
                </p>
                <button
                  type="button"
                  className={css.approve}
                  data-variant="primary"
                  onClick={() => { actions.onApprove(data.decision.fingerprint) }}
                >
                  {t('case.decide.approve', { n: data.currentStage })}
                </button>
                <button type="button" className={css.link} data-variant="link" onClick={actions.onOpenDecisionDetail}>
                  {t('case.decide.detail')}
                </button>
              </>
            ) : (
              <p className={css.gapLine}>
                {data.decision.blocked === null || data.decision.blocked === undefined
                  ? <Missing t={t} gap={data.decision.gap} />
                  : data.decision.blocked}
              </p>
            )}
          </div>
        </aside>
      </div>
    </article>
  )
}
