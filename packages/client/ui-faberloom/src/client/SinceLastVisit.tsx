/**
 * "Since your last visit" (F19): the three counts of the previous visit and the
 * link that opens each list. The band decides nothing and changes no permission;
 * returning from a list gives focus back to the group that opened it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { dayOf, MESA_TIME_ZONE } from './mesa-date.ts'
import styles from './since-last-visit.module.css'

/** One of the three lists the band opens. */
export type LastVisitKind = 'new' | 'resolved' | 'priority'

/** Counts of the previous visit, or null when there is none to compare with. */
export interface LastVisitCounts {
  /** Items that did not exist at the previous visit. */
  readonly new: number
  /** Items that were open then and are resolved at the source now. */
  readonly resolved: number
  /** Items whose effective priority changed. */
  readonly priority: number
}

/** Props of the last-visit band. */
export interface SinceLastVisitProps {
  /** Instant of the previous visit, or null when there is none. */
  readonly at: string | null
  /** Counts per group, or null when there is no visit to compare with. */
  readonly counts: LastVisitCounts | null
  /** True when a source that feeds the counts did not answer. */
  readonly partial?: boolean | undefined
  /** Open one list. The returned promise settles when the list closes. */
  readonly onOpen: (kind: LastVisitKind) => Promise<void> | void
  /** Locale seat. */
  readonly t: PropsLocale<'faberloom'>['t']
}

/**
 * The label the band shows for the previous visit: "hoy 18:10", "ayer 18:10", or
 * a short date. A value that is already a label is returned unchanged, so the
 * component accepts both the stored ISO instant and a prepared label.
 * @param at - ISO instant or an already formatted label.
 * @param t - locale seat.
 * @returns the display label.
 */
function visitLabel(at: string, t: PropsLocale<'faberloom'>['t']): string {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return at
  const time = new Intl.DateTimeFormat(undefined, {
    timeZone: MESA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
  const day = dayOf(at)
  const today = dayOf(new Date().toISOString())
  const yesterday = dayOf(new Date(Date.now() - 86_400_000).toISOString())
  if (day === today) return t('mesa.since.today', { time })
  if (day === yesterday) return t('mesa.since.yesterday', { time })
  const short = new Intl.DateTimeFormat(undefined, {
    timeZone: MESA_TIME_ZONE,
    day: 'numeric',
    month: 'short',
  }).format(date)
  return t('mesa.since.date', { date: short, time })
}

/**
 * Render the three counts of the previous visit.
 * @param props - visit instant, counts, partial flag, open callback, and locale seat.
 * @returns the band, or the state line when there is no visit to compare with.
 */
export function SinceLastVisit({ at, counts, partial = false, onOpen, t }: SinceLastVisitProps): ReactNode {
  const [pending, setPending] = useState<LastVisitKind | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)

  // The list is the surface that owns Escape; while it is open this band keeps
  // the opener so the return lands on the group the person left from.
  useEffect(() => {
    if (pending === null) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      setPending(null)
      opener.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [pending])

  if (at === null || counts === null) {
    return <p className={styles.empty} role="status">{t('mesa.since.none')}</p>
  }

  const open = (kind: LastVisitKind, element: HTMLButtonElement): void => {
    opener.current = element
    setPending(kind)
    void Promise.resolve(onOpen(kind)).catch(() => {}).finally(() => {
      setPending(null)
      element.focus()
    })
  }

  const label = visitLabel(at, t)
  return (
    <section className={styles.band} aria-label={t('mesa.since.title', { at: label })}>
      <p className={styles.title}>{t('mesa.since.title', { at: label })}</p>
      <div className={styles.groups}>
        <button
          className={styles.group}
          type="button"
          aria-label={t('mesa.since.see', { count: counts.new })}
          aria-busy={pending === 'new'}
          onClick={(event) => { open('new', event.currentTarget) }}
        >
          {t('mesa.since.new', { count: counts.new })}
        </button>
        <button
          className={styles.group}
          type="button"
          aria-label={t('mesa.since.review', { count: counts.resolved })}
          aria-busy={pending === 'resolved'}
          onClick={(event) => { open('resolved', event.currentTarget) }}
        >
          {t('mesa.since.resolved', { count: counts.resolved })}
        </button>
        <button
          className={styles.group}
          type="button"
          aria-label={t('mesa.since.seePriority', { count: counts.priority })}
          aria-busy={pending === 'priority'}
          onClick={(event) => { open('priority', event.currentTarget) }}
        >
          {t('mesa.since.priority', { count: counts.priority })}
        </button>
      </div>
      {partial ? <p className={styles.partial} role="status">{t('mesa.since.partial')}</p> : null}
    </section>
  )
}
