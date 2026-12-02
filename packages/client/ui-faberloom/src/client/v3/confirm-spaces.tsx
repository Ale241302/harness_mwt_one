/**
 * F18 · Confirmar espacios. The list the "212 sin espacio" notice opens: one row
 * per order without a Space, the signal it carries, the destination chosen for
 * it, and one result per row after applying.
 *
 * A row whose signal contradicts the destination Space keeps its place with the
 * lock, the lavender chip and "revisión específica", and is never sent: a signal
 * conflict is not resolved in a batch. A row the reader may not write never
 * arrives in this list, so no count implies it. Applying reports
 * `applied`, `conflict`, `blocked`, `stale`, and `pending` per row; there is no
 * global boolean.
 */
import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import clsx from 'clsx'
import type { FaberloomKey } from '../locales.ts'
import { V3Reference } from './reference.tsx'
import { V3Sheet } from './sheet.tsx'
import { V3Status } from './status.tsx'
import css from './confirm-spaces.module.css'

/** Copy seat: every visible word comes from the locale dictionary. */
export type ConfirmCopy = (key: FaberloomKey, params?: Readonly<Record<string, string | number>>) => string

/**
 * What happened to one requested row. `pending` is client-only: it is the state
 * of a row whose answer has not arrived yet.
 */
export type ConfirmSpaceStatus = 'applied' | 'conflict' | 'blocked' | 'stale' | 'denied' | 'pending'

/** One destination Space as the panel offers it. */
export interface ConfirmSpaceDestination {
  readonly id: string
  readonly title: string
  /** Commercial sources the Space declares; only `mwt-client` ids name a signal. */
  readonly signals: readonly string[]
}

/** One result the caller returns for a requested row. */
export interface ConfirmSpaceResult {
  readonly id: string
  readonly status: ConfirmSpaceStatus
  /** Why the row was not applied, or null. */
  readonly block: { readonly code: string; readonly reason: string } | null
  /** Row version the server returned, or null when nothing was written. */
  readonly rowVersion: number | null
}

/** One row the panel asks the caller to apply. */
export interface ConfirmSpaceRequest {
  readonly id: string
  readonly spaceId: string
  /** Row version the reader saw; the server refuses a moved row. */
  readonly expectedVersion: number
}

/** One order without a Space, as the Mesa reads it. */
export interface ConfirmSpaceRow {
  readonly id: string
  readonly title: string
  /** Client the order declares, or null when it names none. */
  readonly signal: string | null
  /** Space the read proposes, or null. */
  readonly proposedSpaceId: string | null
  readonly rowVersion: number
  /** Result recorded before this screen was opened, when the caller reopens it. */
  readonly result?: ConfirmSpaceResult
}

/** What the caller does when the reader acts. */
export interface ConfirmSpacesActions {
  /**
   * Apply one Space per row.
   * @param rows - the rows to apply, each with its destination and version.
   * @returns one result per requested row; a missing row stays unverified.
   */
  readonly apply: (rows: readonly ConfirmSpaceRequest[]) => Promise<readonly ConfirmSpaceResult[]>
  /** Leave the list; focus returns to where it opened. */
  readonly close: () => void
}

/** Props of the list. */
export interface ConfirmSpacesProps {
  readonly t: ConfirmCopy
  readonly rows: readonly ConfirmSpaceRow[]
  readonly destinations: readonly ConfirmSpaceDestination[]
  readonly actions: ConfirmSpacesActions
  /** True while the signals are still being read. */
  readonly loading?: boolean
}

/** The contradiction between a row's signal and its destination Space. */
export interface SpaceConflict {
  readonly signal: string
  readonly served: readonly string[]
}

/**
 * The contradiction between the signal an order carries and the one its
 * destination Space serves. A Space that declares no client accepts any order; a
 * Space that declares clients accepts only an order that names one of them.
 * @param signal - client the order declares, or null.
 * @param destination - destination Space, or null while none is chosen.
 * @returns the two signals, or null when there is no contradiction.
 */
export function spaceConflictOf(
  signal: string | null,
  destination: ConfirmSpaceDestination | null,
): SpaceConflict | null {
  if (destination === null) return null
  const served = destination.signals
  if (served.length === 0) return null
  const declared = signal?.trim() ?? ''
  if (declared.length === 0 || served.includes(declared)) return null
  return { signal: declared, served }
}

/** The word one row result prints. */
function resultWord(status: ConfirmSpaceStatus, t: ConfirmCopy): string {
  if (status === 'applied') return t('w36.spaces.result.applied')
  if (status === 'conflict') return t('w36.spaces.result.conflict')
  if (status === 'blocked') return t('w36.spaces.result.blocked')
  if (status === 'stale') return t('w36.spaces.result.stale')
  if (status === 'denied') return t('w36.spaces.result.denied')
  return t('w36.spaces.result.pending')
}

/** The message a rejected batch carries. */
function reasonOf(cause: unknown): string {
  if (cause instanceof Error && cause.message.length > 0) return cause.message
  return String(cause)
}

/**
 * Render the space confirmation list.
 * @param props.t - the locale copy seat.
 * @param props.rows - the orders without a Space, with their signal.
 * @param props.destinations - the Spaces the reader may assign.
 * @param props.actions - the batch and the close.
 * @param props.loading - true while the signals are still being read.
 * @returns the confirmation sheet.
 */
export function ConfirmSpaces({ t, rows, destinations, actions, loading = false }: ConfirmSpacesProps) {
  const [chosen, setChosen] = useState<Readonly<Record<string, string | null>>>(() => {
    const initial: Record<string, string | null> = {}
    for (const row of rows) initial[row.id] = row.proposedSpaceId
    return initial
  })
  const [excluded, setExcluded] = useState<Readonly<Record<string, boolean>>>({})
  const [results, setResults] = useState<Readonly<Record<string, ConfirmSpaceResult>>>(() => {
    const initial: Record<string, ConfirmSpaceResult> = {}
    for (const row of rows) if (row.result !== undefined) initial[row.id] = row.result
    return initial
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const rowRefs = useRef<(HTMLLIElement | null)[]>([])

  const byId = useMemo(() => new Map(destinations.map(space => [space.id, space])), [destinations])

  const conflictOf = (row: ConfirmSpaceRow): SpaceConflict | null => {
    const spaceId = chosen[row.id] ?? null
    return spaceConflictOf(row.signal, spaceId === null ? null : byId.get(spaceId) ?? null)
  }

  const applicable = rows.filter((row) => {
    const spaceId = chosen[row.id] ?? null
    if (spaceId === null || excluded[row.id] === true) return false
    // A row that already answered is not sent again: a second pass would repeat
    // the same assignment the server already committed.
    if (results[row.id] !== undefined) return false
    return conflictOf(row) === null
  })

  const conflicts = rows.filter(row => conflictOf(row) !== null)
  const conflictSignals = [...new Set(conflicts.flatMap(row => conflictOf(row)?.served ?? []))]

  const apply = (): void => {
    if (busy || applicable.length === 0) return
    setBusy(true)
    setFailure(null)
    const requests: ConfirmSpaceRequest[] = applicable.map(row => ({
      id: row.id,
      spaceId: chosen[row.id] ?? '',
      expectedVersion: row.rowVersion,
    }))
    setResults((current) => {
      const next = { ...current }
      for (const request of requests) next[request.id] = { id: request.id, status: 'pending', block: null, rowVersion: null }
      return next
    })
    void actions.apply(requests).then((answers) => {
      setBusy(false)
      const answered = new Map(answers.map(answer => [answer.id, answer]))
      setResults((current) => {
        const next = { ...current }
        for (const request of requests) {
          next[request.id] = answered.get(request.id)
            ?? { id: request.id, status: 'pending', block: null, rowVersion: null }
        }
        return next
      })
    }).catch((cause: unknown) => {
      setBusy(false)
      // A failed batch leaves no row claiming an answer it never received.
      const sent = new Set(requests.map(request => request.id))
      setResults((current) => {
        const next: Record<string, ConfirmSpaceResult> = {}
        for (const [id, value] of Object.entries(current)) {
          if (!sent.has(id)) next[id] = value
        }
        return next
      })
      setFailure(reasonOf(cause))
    })
  }

  const toggleExcluded = (id: string): void => {
    setExcluded(current => ({ ...current, [id]: current[id] !== true }))
  }

  const acceptProposal = (row: ConfirmSpaceRow): void => {
    const proposal = row.proposedSpaceId ?? (destinations.length === 1 ? destinations[0]?.id ?? null : null)
    if (proposal === null) return
    setChosen(current => ({ ...current, [row.id]: proposal }))
    setExcluded(current => ({ ...current, [row.id]: false }))
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLOListElement>): void => {
    // A control inside the row keeps its own keys: the select needs Enter to
    // open its list and the buttons need it to run.
    const target = event.target
    if (target instanceof HTMLElement && target.closest('select,input,button') !== null) return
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
    if (row === undefined) return
    if (event.key === 'e' || event.key === 'E') {
      event.preventDefault()
      toggleExcluded(row.id)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      acceptProposal(row)
    }
  }

  const applyLabel = applicable.length === 0
    ? t('w36.spaces.nothing')
    : applicable.length === 1
      ? t('w36.spaces.applyOne')
      : t('w36.spaces.apply', { count: applicable.length })

  if (rows.length === 0) {
    return (
      <V3Sheet open title={t('w36.spaces.title')} closeLabel={t('w36.close')} onClose={actions.close}>
        <p className={css.subtitle}>{t('w36.spaces.subtitle')}</p>
        <p className={css.empty} data-empty="true">{loading ? t('w36.spaces.loading') : t('w36.spaces.empty')}</p>
      </V3Sheet>
    )
  }

  return (
    <V3Sheet
      open
      title={t('w36.spaces.title')}
      closeLabel={t('w36.close')}
      onClose={actions.close}
      footer={(
        <button
          type="button"
          className={css.apply}
          data-variant="filled"
          disabled={busy || applicable.length === 0}
          onClick={apply}
        >
          {busy ? t('w36.spaces.loading') : applyLabel}
        </button>
      )}
    >
      <div className={css.summaryZone} data-zone="summary">
        <p className={css.subtitle}>{t('w36.spaces.subtitle')}</p>
        <p className={css.count} data-role="count">{t('w36.spaces.count', { count: rows.length })}</p>
        {conflicts.length === 0 ? null : (
          <p className={css.contradictions} data-role="conflicts">
            {t('w36.spaces.conflicts', { count: conflicts.length, signals: conflictSignals.join(', ') })}
          </p>
        )}
        {loading ? <p className={css.hint} aria-busy="true">{t('w36.spaces.loading')}</p> : null}
      </div>

      {failure === null ? null : <p className={css.failure} role="alert">{failure}</p>}

      <ol className={css.rows} aria-label={t('w36.spaces.title')} onKeyDown={onListKeyDown}>
        {rows.map((row, index) => {
          const spaceId = chosen[row.id] ?? null
          const conflict = conflictOf(row)
          const result = results[row.id]
          const isExcluded = excluded[row.id] === true
          return (
            <li
              key={row.id}
              ref={(node) => { rowRefs.current[index] = node }}
              className={clsx(
                css.row,
                conflict !== null && css.rowConflict,
                isExcluded && css.rowExcluded,
              )}
              data-conflict={conflict === null ? undefined : 'true'}
              tabIndex={0}
            >
              <div className={css.rowMain}>
                <span className={css.rowTitle}>{row.title}</span>
                <span className={css.signal}>
                  <span className={css.signalLabel}>{t('w36.spaces.signal')}</span>
                  {row.signal === null
                    ? <span className={css.noSignal}>{t('w36.spaces.noSignal')}</span>
                    : <V3Reference>{row.signal}</V3Reference>}
                </span>
              </div>

              <div className={css.controls}>
                <label className={css.destination}>
                  <span>{t('w36.spaces.destination')}</span>
                  <select
                    value={spaceId ?? ''}
                    disabled={row.result !== undefined}
                    onChange={(event) => {
                      const value = event.target.value
                      setChosen(current => ({ ...current, [row.id]: value.length === 0 ? null : value }))
                    }}
                  >
                    <option value="">{t('w36.spaces.choose')}</option>
                    {destinations.map(candidate => (
                      <option key={candidate.id} value={candidate.id}>{candidate.title}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={css.exclude}
                  data-variant="link"
                  aria-pressed={isExcluded}
                  onClick={() => { toggleExcluded(row.id) }}
                >
                  {isExcluded ? t('w36.spaces.include') : t('w36.spaces.exclude')}
                </button>
                {result === undefined ? null : (
                  <span className={css.result} data-result={result.status}>
                    <span className={css.resultWord}>{resultWord(result.status, t)}</span>
                    {result.block === null ? null : <span className={css.resultReason}>{result.block.reason}</span>}
                  </span>
                )}
              </div>

              {conflict === null ? null : (
                <V3Status kind="blocked" blockedLabel={t('w36.locked')}>
                  <span className={css.conflictLine}>
                    <span>{t('w36.spaces.conflict')}</span>
                    <span className={css.conflictReason}>
                      {t('w36.spaces.conflictReason', {
                        signal: conflict.signal,
                        served: conflict.served.join(', '),
                      })}
                    </span>
                  </span>
                </V3Status>
              )}
            </li>
          )
        })}
      </ol>
    </V3Sheet>
  )
}
