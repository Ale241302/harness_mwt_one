/**
 * `Ctrl+K` · buscar y llegar (V3_06). A 760 px dialog over the dimmed Mesa that
 * searches the surface's authorized catalogs and only navigates: opening a row
 * revalidates authority on the host and hands the client a destination, never an
 * approval, a send, or an execution.
 *
 * The dialog queries nothing until the surface hands it an authorized source, so
 * a phrase typed before the authority resolves produces no request at all. A
 * blocked row keeps its place with a lock, the lavender chip, and its reason; a
 * row the requester cannot reach is absent from the answer and the counts.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import clsx from 'clsx'
import type {
  FaberLoomSearchGroupId, FaberLoomSearchOpenResult, FaberLoomSearchPage, FaberLoomSearchRecentRow,
  FaberLoomSearchRow,
} from '@deepseek-ai/dsh-faberloom-view/types'
import type { FaberloomKey } from '../locales.ts'
import { LockGlyph } from './icons.tsx'
import css from './ctrl-k.module.css'

/** Localized copy resolver, as the registered slot hands it over. */
export type CtrlKTranslate = (key: FaberloomKey, params?: Readonly<Record<string, string>>) => string

/** The authorized search capability the surface injects. */
export interface CtrlKSource {
  /**
   * Search one phrase under the surface's current authority.
   * @param phrase - the phrase typed in the dialog.
   * @returns the five groups, or null when the read failed.
   */
  search(phrase: string): Promise<FaberLoomSearchPage | null>
  /**
   * Revalidate one row and answer where it goes.
   * @param id - row id within its group.
   * @param group - group the row belongs to.
   * @returns the destination, the lock reason, or the typed revocation.
   */
  open(id: string, group: string): Promise<FaberLoomSearchOpenResult | null>
  /**
   * List the recent phrases the requester still has results for.
   * @returns usable phrases, newest first.
   */
  recent(): Promise<readonly FaberLoomSearchRecentRow[]>
}

/** Where choosing a row moves the reader. There is no effect destination. */
export interface CtrlKNavigateTarget {
  /** Canonical control or read-only view the surface routes to. */
  readonly control: string
  /** Whether the destination is a canonical control or a read-only view. */
  readonly mode: 'control' | 'view'
  /** Resource the destination focuses, or null. */
  readonly resourceId: string | null
  /** Space the destination opens in, or null. */
  readonly spaceId: string | null
  /** Spanish destination label, or null. */
  readonly label: string | null
}

/** The five groups, in the order the dialog prints them. */
const GROUP_ORDER: readonly FaberLoomSearchGroupId[] = ['ACCIONES', 'TAREAS', 'ARCHIVOS', 'SESIONES', 'CONFIGURAR']

/** Localized label key per group. */
const GROUP_LABEL_KEY: Readonly<Record<FaberLoomSearchGroupId, FaberloomKey>> = {
  ACCIONES: 'ctrlK.group.ACCIONES',
  TAREAS: 'ctrlK.group.TAREAS',
  ARCHIVOS: 'ctrlK.group.ARCHIVOS',
  SESIONES: 'ctrlK.group.SESIONES',
  CONFIGURAR: 'ctrlK.group.CONFIGURAR',
}

/** One row flattened out of its group, in reading order. */
interface FlatRow {
  readonly group: FaberLoomSearchGroupId
  readonly row: FaberLoomSearchRow
}

/** Props of the dialog itself. */
export interface CtrlKDialogProps {
  /** Whether the dialog is on screen. */
  readonly open: boolean
  /** Closes the dialog and returns focus to where it was. */
  readonly onClose: () => void
  /** The authorized source, or null before the surface can search at all. */
  readonly source: CtrlKSource | null
  /** Receives the destination a row opened. */
  readonly onNavigate: (target: CtrlKNavigateTarget) => void
  /** Localized copy. */
  readonly t: CtrlKTranslate
}

/** Props of the host that owns the shortcut and the open state. */
export interface CtrlKHostProps {
  /** The authorized source, or null before the surface can search at all. */
  readonly source: CtrlKSource | null
  /** Receives the destination a row opened. */
  readonly onNavigate: (target: CtrlKNavigateTarget) => void
  /** Localized copy. */
  readonly t: CtrlKTranslate
}

/**
 * The glyph one group draws before its rows.
 * @param props.group - the row's group.
 * @returns the glyph.
 */
function RowGlyph({ group }: { readonly group: FaberLoomSearchGroupId }): ReactNode {
  const path = group === 'ACCIONES'
    ? 'M3 8.5 6 11.5 13 4.5'
    : group === 'TAREAS'
      ? 'M2.5 4.5h11M2.5 8h11M2.5 11.5h7'
      : group === 'ARCHIVOS'
        ? 'M3 3.5h4l1.5 2H13v7H3z'
        : group === 'SESIONES'
          ? 'M3 4h10v6H7.5L4.5 12.5V10H3z'
          : 'M8 2.5v11M2.5 8h11'
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * The dialog: input, grouped results, blocked rows, recents, and the footer.
 * @param props - open state, source, navigation, close, and copy.
 * @returns the dialog, or null while closed.
 */
export function CtrlKDialog({ open, onClose, source, onNavigate, t }: CtrlKDialogProps): ReactNode {
  const [phrase, setPhrase] = useState('')
  const [page, setPage] = useState<FaberLoomSearchPage | null>(null)
  const [recents, setRecents] = useState<readonly FaberLoomSearchRecentRow[]>([])
  const [selected, setSelected] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const requestRef = useRef(0)
  const baseId = useId()

  // Remember where the person was, clear the last visit, and put the caret in
  // the field; on closing, focus goes back to that same control.
  useEffect(() => {
    if (!open) return
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPhrase('')
    setPage(null)
    setNotice(null)
    setSelected(0)
    inputRef.current?.focus()
    return () => {
      const opener = openerRef.current
      if (opener !== null && opener.isConnected) opener.focus()
    }
  }, [open])

  // Recents come from the authority-filtered read, never from a local cache.
  useEffect(() => {
    if (!open || source === null) return
    let live = true
    void source.recent().then((rows) => {
      if (live) setRecents(rows)
    }).catch(() => {
      if (live) setRecents([])
    })
    return () => { live = false }
  }, [open, source])

  // A phrase is only queried through the authorized source; a later answer never
  // overwrites a newer one.
  useEffect(() => {
    if (!open) return
    const text = phrase.trim()
    const request = requestRef.current + 1
    requestRef.current = request
    setNotice(null)
    if (text.length === 0 || source === null) {
      setPage(null)
      setSelected(0)
      return
    }
    void source.search(text).then((answer) => {
      if (requestRef.current !== request) return
      setPage(answer)
      setSelected(0)
    }).catch(() => {
      if (requestRef.current === request) setPage(null)
    })
  }, [phrase, open, source])

  const rows = useMemo<readonly FlatRow[]>(() => {
    if (page === null) return []
    return GROUP_ORDER.flatMap((group) => {
      const found = page.groups.find(entry => entry.group === group)
      return found === undefined ? [] : found.results.map(row => ({ group, row }))
    })
  }, [page])

  const showingRecents = phrase.trim().length === 0
  const count = showingRecents ? recents.length : rows.length
  const activeId = count === 0 ? undefined : `${baseId}-row-${String(selected)}`

  /**
   * Open one row: the host revalidates it and answers a destination, a lock, or
   * a revocation. Nothing else runs.
   * @param entry - the row being opened.
   */
  const openRow = (entry: FlatRow): void => {
    if (source === null) return
    const identity = entry
    void source.open(identity.row.id, identity.group).then((answer) => {
      if (answer === null) return
      if (answer.status !== 'OPENED' || answer.control === null) {
        setNotice(answer.reason ?? t('ctrlK.blocked'))
        return
      }
      onNavigate({
        control: answer.control,
        mode: answer.mode ?? 'view',
        resourceId: answer.resourceId,
        spaceId: answer.spaceId,
        label: answer.label,
      })
      onClose()
    }).catch(() => {
      setNotice(t('ctrlK.blocked'))
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key === 'Tab') {
      // The field is the only focusable control; the rows are driven from it, so
      // Tab stays inside the modal instead of leaving an open dialog behind.
      event.preventDefault()
      inputRef.current?.focus()
      return
    }
    if (count === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelected(current => (current + 1) % count)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelected(current => (current <= 0 ? count - 1 : current - 1))
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setSelected(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      setSelected(count - 1)
      return
    }
    if (event.key !== 'Enter') return
    if (showingRecents) {
      const recent = recents[selected]
      if (recent === undefined) return
      event.preventDefault()
      setPhrase(recent.query)
      return
    }
    const entry = rows[selected]
    if (entry === undefined || entry.row.blockedReason !== null) return
    event.preventDefault()
    openRow(entry)
  }

  if (!open) return null

  let body: ReactNode
  if (showingRecents) {
    body = (
      <section className={css.group} role="group" aria-label={t('ctrlK.recents')}>
        <p className={css.groupLabel}>{t('ctrlK.recents')}</p>
        {recents.length === 0
          ? <p className={css.hint}>{t('ctrlK.recents.empty')}</p>
          : recents.map((recent, index) => (
            <div
              key={`${recent.at}-${recent.query}`}
              id={`${baseId}-row-${String(index)}`}
              role="option"
              aria-selected={selected === index}
              className={clsx(css.row, selected === index && css.selected)}
              onMouseEnter={() => { setSelected(index) }}
              onClick={() => { setPhrase(recent.query) }}
            >
              <span className={css.rowIcon}><RowGlyph group="ACCIONES" /></span>
              <span className={css.rowText}>
                <span className={css.rowLabel}>{recent.query}</span>
                <span className={css.rowWhere}>{t('ctrlK.recentWhere', { count: String(recent.count) })}</span>
              </span>
            </div>
          ))}
      </section>
    )
  } else if (page === null && phrase.trim().length > 0) {
    body = <p className={css.hint} aria-busy="true">{t('ctrlK.loading')}</p>
  } else if (rows.length === 0) {
    body = <p className={css.hint}>{t('ctrlK.empty')}</p>
  } else {
    body = GROUP_ORDER.map((group) => {
      const found = page?.groups.find(entry => entry.group === group)
      if (found === undefined || found.results.length === 0) return null
      return (
        <section
          key={group}
          className={css.group}
          role="group"
          aria-label={t(GROUP_LABEL_KEY[group])}
          data-group={group}
        >
          <p className={css.groupLabel}>{t(GROUP_LABEL_KEY[group])}</p>
          {found.results.map((row) => {
            const index = rows.findIndex(candidate => candidate.group === group && candidate.row.id === row.id)
            const blocked = row.blockedReason !== null
            return (
              <div
                key={row.id}
                id={`${baseId}-row-${String(index)}`}
                role="option"
                aria-selected={selected === index}
                aria-disabled={blocked}
                className={clsx(css.row, selected === index && css.selected, blocked && css.blocked)}
                onMouseEnter={() => { setSelected(index) }}
                onClick={() => {
                  setSelected(index)
                  if (!blocked) openRow({ group, row })
                }}
              >
                <span className={css.rowIcon} data-lock={blocked ? 'true' : undefined}>
                  {blocked ? <LockGlyph className={css.lock} /> : <RowGlyph group={group} />}
                </span>
                <span className={css.rowText}>
                  <span className={css.rowLabel}>
                    {row.title}
                    {blocked ? <span className={css.chip}>{t('ctrlK.blocked')}</span> : null}
                  </span>
                  {row.fragment === null ? null : <span className={css.rowFragment}>{row.fragment}</span>}
                  <span className={css.rowWhere}>{row.where}</span>
                  {row.blockedReason === null ? null : <span className={css.reason}>{row.blockedReason}</span>}
                </span>
              </div>
            )
          })}
        </section>
      )
    })
  }

  return (
    <div
      className={css.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={css.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={t('ctrlK.title')}
        onKeyDown={onKeyDown}
      >
        <div className={css.field}>
          <span className={css.fieldIcon} aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16" focusable="false">
              <circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="m10.2 10.2 3 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </span>
          <input
            ref={inputRef}
            className={css.input}
            type="text"
            role="combobox"
            aria-expanded={count > 0}
            aria-controls={`${baseId}-list`}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label={t('ctrlK.title')}
            placeholder={t('ctrlK.placeholder')}
            value={phrase}
            onChange={(event) => { setPhrase(event.target.value) }}
          />
          <kbd className={css.esc}>{t('ctrlK.esc')}</kbd>
        </div>
        <div className={css.results} id={`${baseId}-list`} role="listbox" aria-label={t('ctrlK.results')}>
          {body}
        </div>
        {notice === null ? null : <p className={css.notice} role="status">{notice}</p>}
        <footer className={css.footer}>{t('ctrlK.footer')}</footer>
      </div>
    </div>
  )
}

/**
 * The surface host: it listens for `Ctrl+K` anywhere on the page, renders the
 * dialog, and routes the destination a row opened.
 * @param props - source, navigation, and copy.
 * @returns the dialog contribution; nothing is rendered while closed.
 */
export function CtrlKHost({ source, onNavigate, t }: CtrlKHostProps): ReactNode {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
        return
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <CtrlKDialog
      open={open}
      source={source}
      onNavigate={onNavigate}
      onClose={() => { setOpen(false) }}
      t={t}
    />
  )
}
