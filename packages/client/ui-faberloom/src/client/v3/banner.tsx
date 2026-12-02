/**
 * The v3 state banner: one line, an icon and a word so color is never the only
 * signal, only the actions valid in that state, and a blocked action that keeps
 * its place with a lock and its visible reason. The briefs use it above the
 * Mesa list, in the case and in the notices catalog.
 */
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { LockGlyph } from './icons.tsx'
import css from './banner.module.css'

/** The state a banner carries. */
export type V3BannerTone = 'grave' | 'warn' | 'neutral' | 'error' | 'success' | 'verify' | 'amber'

/** One action the banner offers. */
export interface V3BannerAction {
  readonly id: string
  readonly label: string
  /** Only the first filled action is filled; the rest are outline or link. */
  readonly kind?: 'filled' | 'outline' | 'link'
  readonly onClick: () => void
  /** When present the action cannot run and shows this line without a click. */
  readonly blockedReason?: string
  /** Localized chip word beside the reason; the primitive owns no fallback copy. */
  readonly blockedLabel?: string
}

/** Props of the banner. */
export interface V3BannerProps {
  readonly tone: V3BannerTone
  /** The state word, for example "Grave". */
  readonly word?: string
  /** The one-line message. */
  readonly text: ReactNode
  /** Small grey line saying where the banner appears. */
  readonly where?: string
  readonly actions?: readonly V3BannerAction[]
  /** Keeps text and where on one line; the notice strip above the Mesa uses it. */
  readonly dense?: boolean
  readonly className?: string
}

/** The icon each tone draws before the word. */
function toneIcon(tone: V3BannerTone): ReactNode {
  if (tone === 'grave' || tone === 'error') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M8 2.2 14.2 13H1.8L8 2.2Z" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 6v3.2M8 11.2v.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  }
  if (tone === 'success') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="m3.4 8.4 3 3 6.2-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (tone === 'amber') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="8" cy="8" r="2.6" fill="currentColor" />
      </svg>
    )
  }
  if (tone === 'warn' || tone === 'verify') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 2.4a5.6 5.6 0 0 1 0 11.2Z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

/**
 * Render one state banner.
 * @param props.tone - the state the banner carries.
 * @param props.word - the state word shown after the icon.
 * @param props.text - the one-line message.
 * @param props.where - small grey line saying where it appears.
 * @param props.actions - the actions valid in this state.
 * @param props.dense - keeps text and where on one line.
 * @param props.className - optional class.
 * @returns the banner.
 */
export function V3Banner({ tone, word, text, where, actions = [], dense = false, className }: V3BannerProps) {
  return (
    <section className={clsx(css.banner, css[tone], dense ? css.dense : undefined, className)} data-tone={tone}>
      <span className={css.mark}>{toneIcon(tone)}</span>
      <span className={css.body}>
        {word === undefined ? null : <strong className={css.word}>{word}</strong>}
        <span className={css.text}>{text}</span>
        {where === undefined ? null : <span className={css.where}>{where}</span>}
      </span>
      {actions.length === 0 ? null : (
        <span className={css.actions}>
          {actions.map((action, index) => {
            const blocked = action.blockedReason !== undefined
            const kind = action.kind ?? (index === 0 ? 'filled' : 'outline')
            return (
              <span key={action.id} className={css.actionWrap}>
                <button
                  type="button"
                  className={clsx(css.action, css[kind], blocked ? css.blocked : undefined)}
                  data-variant={kind}
                  aria-disabled={blocked}
                  onClick={() => { if (!blocked) action.onClick() }}
                >
                  {blocked ? <LockGlyph className={css.lock} /> : null}
                  {action.label}
                </button>
                {action.blockedReason === undefined ? null : (
                  <span className={css.blockedLine}>
                    <span className={css.reason}>{action.blockedReason}</span>
                    {action.blockedLabel === undefined ? null : <span className={css.chip}>{action.blockedLabel}</span>}
                  </span>
                )}
              </span>
            )
          })}
        </span>
      )}
    </section>
  )
}
