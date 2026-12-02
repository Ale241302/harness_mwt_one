/**
 * F09 · Revisar juntos. The list the selection opens: one row per chosen order,
 * its own state (ready, warning with the doubt it must confirm, pending
 * verification, or blocked with the lock and the reason), its own result, and
 * its own Approve and Skip.
 *
 * There is no "Aprobar todo": a decision always names one row, a blocked row
 * keeps its place and cannot be approved, a warning is refused until its box is
 * ticked, and a failed row keeps its place with the reason the server gave. A
 * green word appears only when the caller resolves with the version the server
 * committed. `Esc` collapses the open row and returns focus to the first
 * reviewed row; the close control leaves the list.
 */
import { useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import clsx from 'clsx'
import type { FaberloomKey } from '../locales.ts'
import { LockGlyph } from './icons.tsx'
import { V3Sheet } from './sheet.tsx'
import { V3Status } from './status.tsx'
import css from './review-together.module.css'

/** Copy seat: every visible word comes from the locale dictionary. */
export type ReviewCopy = (key: FaberloomKey, params?: Readonly<Record<string, string | number>>) => string

/** The row states the together review distinguishes. */
export type ReviewRowState = 'blocked' | 'warning' | 'pending-verification' | 'ready'

/** Why one row accepts no approval. */
export interface ReviewBlock {
  readonly code: string
  readonly lock: true
  readonly reason: string
}

/** The doubt one row must be told to confirm. */
export interface ReviewWarning {
  readonly code: 'DOUBT'
  readonly text: string
  readonly confirmation: string
}

/** The versions one approval has to name. */
export interface ReviewExpectation {
  readonly rowVersion: number
  readonly artifactVersion: number
  readonly artifactHash: string | null
}

/** One row of the together review, as the model projects it. */
export interface ReviewRow {
  readonly id: string
  readonly title: string
  /** Where the order lives, for example "Calzados Serra Alta · embarque 3". */
  readonly where: string
  readonly state: ReviewRowState
  readonly block: ReviewBlock | null
  readonly warning: ReviewWarning | null
  readonly decision: 'allow' | 'skip'
  readonly expected: ReviewExpectation | null
  /** Version label the row prints and the approval names, for example "v1". */
  readonly version: string
  /** True when approving also registers the artifact. */
  readonly register?: boolean
  /** Result already recorded before this review, when the caller reopens it. */
  readonly result?: ReviewResult
}

/** What one row did. */
export type ReviewResult =
  | { readonly kind: 'approved'; readonly version: string }
  | { readonly kind: 'skipped' }
  | { readonly kind: 'pending' }
  | { readonly kind: 'failed'; readonly reason: string }

/** What the caller does when the reader acts. */
export interface ReviewActions {
  /**
   * Approve one row with the versions it was read with.
   * @param id - row id.
   * @param input - the expectation and whether the warning was confirmed.
   * @returns the version the server committed; rejects with its reason.
   */
  readonly approve: (id: string, input: {
    readonly expected: ReviewExpectation
    readonly confirmWarning: boolean
  }) => Promise<{ readonly version: string }>
  /**
   * Skip one row without touching the order.
   * @param id - row id.
   * @returns nothing; rejects with the server reason.
   */
  readonly skip: (id: string) => Promise<void>
  /** Leave the list; focus returns to where it opened. */
  readonly close: () => void
}

/** Props of the review. */
export interface ReviewTogetherProps {
  readonly t: ReviewCopy
  readonly rows: readonly ReviewRow[]
  readonly actions: ReviewActions
  /** True while the selection is still being prepared. */
  readonly loading?: boolean
}

/** The counts the summary prints. */
export interface ReviewSummary {
  readonly approved: number
  readonly pending: number
  readonly review: number
  readonly blocked: number
}

/**
 * Count the rows for the fixed summary: approved results, rows whose severity no
 * human confirmed, rows still waiting, and rows that accept no decision.
 * @param rows - the rows on screen.
 * @param results - the results recorded in this review.
 * @returns the four counts.
 */
export function reviewSummaryOf(
  rows: readonly ReviewRow[],
  results: Readonly<Record<string, ReviewResult>>,
): ReviewSummary {
  let approved = 0
  let pending = 0
  let review = 0
  let blocked = 0
  for (const row of rows) {
    const result = results[row.id] ?? row.result
    if (result?.kind === 'approved') {
      approved += 1
      continue
    }
    if (result?.kind === 'skipped') continue
    if (row.state === 'blocked') {
      blocked += 1
      continue
    }
    if (row.state === 'pending-verification' || result?.kind === 'pending') {
      pending += 1
      continue
    }
    review += 1
  }
  return { approved, pending, review, blocked }
}

/**
 * The summary line the list keeps fixed above its rows.
 * @param summary - the four counts.
 * @param t - the locale copy seat.
 * @returns the localized line.
 */
export function reviewSummaryLine(summary: ReviewSummary, t: ReviewCopy): string {
  const base = t('w36.review.summary', {
    approved: summary.approved,
    pending: summary.pending,
    review: summary.review,
  })
  return summary.blocked === 0 ? base : t('w36.review.summaryBlocked', { base, blocked: summary.blocked })
}

/** The message a rejected decision carries. */
function reasonOf(cause: unknown): string {
  if (cause instanceof Error && cause.message.length > 0) return cause.message
  return String(cause)
}

/** The state word and mark of one row before any decision. */
function stateMark(row: ReviewRow, t: ReviewCopy): ReactNode {
  if (row.state === 'blocked') {
    return (
      <span className={css.blockedMark}>
        <LockGlyph className={css.lock} />
        <span className={css.chip}>{t('w36.locked')}</span>
      </span>
    )
  }
  if (row.state === 'warning') return <V3Status kind="pending">{t('w36.review.state.warning')}</V3Status>
  if (row.state === 'pending-verification') return <V3Status kind="verify">{t('w36.review.state.pending')}</V3Status>
  return <span className={css.ready}>{t('w36.review.state.ready')}</span>
}

/** The mark of a recorded result. */
function resultMark(result: ReviewResult, t: ReviewCopy): ReactNode {
  if (result.kind === 'approved') {
    return <V3Status kind="confirmed">{t('w36.review.result.approved', { version: result.version })}</V3Status>
  }
  if (result.kind === 'skipped') return <V3Status kind="neutral">{t('w36.review.result.skipped')}</V3Status>
  if (result.kind === 'pending') return <V3Status kind="pending">{t('w36.review.result.pending')}</V3Status>
  return (
    <V3Status kind="error">
      {t('w36.review.result.failed', { reason: result.reason })}
    </V3Status>
  )
}

/**
 * Render the together review.
 * @param props.t - the locale copy seat.
 * @param props.rows - the selected orders with their state.
 * @param props.actions - the per-row decision and the close.
 * @param props.loading - true while the selection is still being prepared.
 * @returns the review sheet.
 */
export function ReviewTogether({ t, rows, actions, loading = false }: ReviewTogetherProps) {
  const [results, setResults] = useState<Readonly<Record<string, ReviewResult>>>(() => {
    const initial: Record<string, ReviewResult> = {}
    for (const row of rows) if (row.result !== undefined) initial[row.id] = row.result
    return initial
  })
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState<Readonly<Record<string, boolean>>>({})
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])

  const summary = reviewSummaryOf(rows, results)

  const settle = (id: string, result: ReviewResult): void => {
    setResults(current => ({ ...current, [id]: result }))
  }

  const focusRow = (id: string | undefined): void => {
    if (id === undefined) return
    const index = rows.findIndex(row => row.id === id)
    if (index >= 0) rowRefs.current[index]?.focus()
  }

  const approve = (row: ReviewRow): void => {
    if (row.state === 'blocked' || row.expected === null || row.decision !== 'allow') return
    settle(row.id, { kind: 'pending' })
    void actions.approve(row.id, { expected: row.expected, confirmWarning: confirmed[row.id] === true }).then((answer) => {
      settle(row.id, { kind: 'approved', version: answer.version })
    }).catch((cause: unknown) => {
      settle(row.id, { kind: 'failed', reason: reasonOf(cause) })
    })
  }

  const skip = (row: ReviewRow): void => {
    // A decided row is not re-decided by a skip; the skip changes what nobody decided.
    if (results[row.id]?.kind === 'pending' || results[row.id]?.kind === 'approved') return
    settle(row.id, { kind: 'pending' })
    void actions.skip(row.id).then(() => {
      settle(row.id, { kind: 'skipped' })
    }).catch((cause: unknown) => {
      settle(row.id, { kind: 'failed', reason: reasonOf(cause) })
    })
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLOListElement>): void => {
    const index = rowRefs.current.findIndex(node => node === document.activeElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      rowRefs.current[Math.min(index + 1, rows.length - 1)]?.focus()
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      rowRefs.current[Math.max(index - 1, 0)]?.focus()
      return
    }
    const row = rows[index]
    if (event.key === 's' || event.key === 'S') {
      if (row === undefined) return
      event.preventDefault()
      skip(row)
      return
    }
    if (event.key !== 'Escape' || openId === null) return
    // Esc goes back to the list, not out of it: the sheet keeps its open state.
    event.preventDefault()
    event.stopPropagation()
    setOpenId(null)
    const firstReviewed = rows.find(candidate => (results[candidate.id] ?? candidate.result) !== undefined)
    focusRow((firstReviewed ?? row ?? rows[0])?.id)
  }

  if (rows.length === 0) {
    return (
      <V3Sheet open title={t('w36.review.title')} closeLabel={t('w36.close')} onClose={actions.close}>
        <p className={css.subtitle}>{t('w36.review.subtitle')}</p>
        <p className={css.empty} data-empty="true">{loading ? t('w36.review.loading') : t('w36.review.empty')}</p>
        <p className={css.note}>{t('w36.review.note')}</p>
      </V3Sheet>
    )
  }

  return (
    <V3Sheet
      open
      title={t('w36.review.title')}
      closeLabel={t('w36.close')}
      onClose={actions.close}
    >
      <div className={css.summaryZone} data-zone="summary">
        <p className={css.subtitle}>{t('w36.review.subtitle')}</p>
        <p className={css.summary} data-role="summary" aria-live="polite">{reviewSummaryLine(summary, t)}</p>
        {loading ? <p className={css.hint} aria-busy="true">{t('w36.review.loading')}</p> : null}
      </div>

      <ol className={css.rows} aria-label={t('w36.review.title')} onKeyDown={onListKeyDown}>
        {rows.map((row, index) => {
          const result = results[row.id] ?? row.result
          const open = openId === row.id
          const bodyId = `w36-review-${row.id}`
          const canApprove = row.state !== 'blocked' && row.decision === 'allow' && row.expected !== null
          const needsConfirm = row.warning !== null && confirmed[row.id] !== true
          const approveLabel = row.register === true
            ? t('w36.review.approveAndRegister', { version: row.version })
            : t('w36.review.approve', { version: row.version })
          return (
            <li key={row.id} className={clsx(css.row, open && css.rowOpen)} data-state={row.state}>
              <button
                ref={(node) => { rowRefs.current[index] = node }}
                type="button"
                className={css.rowHead}
                aria-expanded={open}
                aria-controls={open ? bodyId : undefined}
                aria-label={`${t('w36.review.rowLabel', { n: index + 1 })}: ${row.title}`}
                onClick={() => { setOpenId(current => current === row.id ? null : row.id) }}
              >
                <span className={css.rowText}>
                  <span className={css.rowTitle}>{row.title}</span>
                  <span className={css.rowWhere}>{row.where}</span>
                </span>
                {result === undefined ? stateMark(row, t) : resultMark(result, t)}
              </button>

              {row.state === 'blocked' && row.block !== null ? (
                <p className={css.blockLine}>{row.block.reason}</p>
              ) : null}

              <div id={bodyId} className={css.rowBody} hidden={!open}>
                {!open ? null : (
                  <>
                    {row.warning === null ? null : (
                      <p id={`${bodyId}-warning`} className={css.warningText}>{row.warning.text}</p>
                    )}
                    {row.state === 'blocked' || row.warning === null ? null : (
                      <label className={css.confirm}>
                        <input
                          type="checkbox"
                          checked={confirmed[row.id] === true}
                          onChange={(event) => {
                            const checked = event.target.checked
                            setConfirmed(current => ({ ...current, [row.id]: checked }))
                          }}
                        />
                        <span>{t('w36.review.confirm', { warning: row.warning.confirmation })}</span>
                      </label>
                    )}
                    <div className={css.rowActions}>
                      {canApprove ? (
                        <button
                          type="button"
                          className={css.approve}
                          data-variant="filled"
                          disabled={needsConfirm || result?.kind === 'pending'}
                          aria-describedby={needsConfirm ? `${bodyId}-warning` : undefined}
                          onClick={() => { approve(row) }}
                        >
                          {approveLabel}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={css.skip}
                        data-variant="outline"
                        disabled={result?.kind === 'pending'}
                        onClick={() => { skip(row) }}
                      >
                        {t('w36.review.skip')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <p className={css.note}>{t('w36.review.note')}</p>
    </V3Sheet>
  )
}
