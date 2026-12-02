/**
 * The Mesa declares when its order is incomplete: an item without a system
 * score has no rank, so it waits after the scored ones instead of disappearing.
 * One muted line above the queue names how many did not get a score.
 */
import type { ReactNode } from 'react'
import css from './mesa-order-notice.module.css'

/** Props of the declaration. */
export interface MesaOrderNoticeProps {
  /** False when at least one visible item could not be scored. */
  readonly complete: boolean | undefined
  /** How many visible items wait without a score. */
  readonly unscored: number
  /** Localized sentence with `{count}`. */
  readonly label: string
}

/**
 * Render the incomplete-order line, or nothing when the order is complete.
 * @param props.complete - whether every item got a score.
 * @param props.unscored - how many items wait without one.
 * @param props.label - localized sentence.
 * @returns the line, or null.
 */
export function MesaOrderNotice({ complete, unscored, label }: MesaOrderNoticeProps): ReactNode {
  if (complete !== false || unscored <= 0) return null
  return (
    <p className={css.notice} role="note">
      {label.replace('{count}', String(unscored))}
    </p>
  )
}
