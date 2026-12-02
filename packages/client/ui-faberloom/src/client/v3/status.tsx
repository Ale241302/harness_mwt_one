/**
 * The v3 state mark: a neutral check for a decision recorded in the system, a
 * green check only for what the system or its evidence confirmed, amber for what
 * the person did or still needs to reconcile, a half circle for "por verificar",
 * and a lock with a lavender chip for what is blocked. Every mark carries its
 * word, so color is never the only signal.
 */
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { LockGlyph } from './icons.tsx'
import css from './status.module.css'

/** The state a mark carries. */
export type V3StatusKind = 'neutral' | 'confirmed' | 'verify' | 'pending' | 'blocked' | 'error'

/** Props of the mark. */
export interface V3StatusProps {
  readonly kind: V3StatusKind
  /** The visible word, for example "Aprobada · mié 25-nov". */
  readonly children: ReactNode
  /** One line why the item is blocked or what is pending; always visible. */
  readonly reason?: string
  /** Localized chip word for a blocked item; the primitive owns no fallback copy. */
  readonly blockedLabel?: string
  readonly className?: string
}

/** The icon each kind draws. */
function markIcon(kind: V3StatusKind): ReactNode {
  if (kind === 'blocked') return <LockGlyph className={css.icon} />
  if (kind === 'error') {
    return (
      <svg className={css.icon} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M8 2.2 14.2 13H1.8L8 2.2Z" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 6v3.2M8 11.2v.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'verify' || kind === 'pending') {
    return (
      <svg className={css.icon} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 2.4a5.6 5.6 0 0 1 0 11.2Z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg className={css.icon} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="m3.4 8.4 3 3 6.2-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Render one state mark.
 * @param props.kind - the state.
 * @param props.children - the visible word.
 * @param props.reason - one line shown beside the mark.
 * @param props.className - optional class.
 * @returns the mark.
 */
export function V3Status({ kind, children, reason, blockedLabel, className }: V3StatusProps) {
  return (
    <span className={clsx(css.status, css[kind], className)} data-state={kind}>
      {markIcon(kind)}
      <span className={css.label}>{children}</span>
      {reason === undefined ? null : <span className={css.reason}>{reason}</span>}
      {kind === 'blocked' && blockedLabel !== undefined ? <span className={css.chip}>{blockedLabel}</span> : null}
    </span>
  )
}
