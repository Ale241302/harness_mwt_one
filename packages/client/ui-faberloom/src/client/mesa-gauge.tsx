/**
 * The Mesa card's left cell: the certainty arc with the effective priority
 * beneath it, or "sin puntaje" when the board has no calculation. The score
 * never renders as a standalone badge beside the title.
 */
import css from './mesa-queue.module.css'

/** Props of the card gauge. */
export interface MesaGaugeProps {
  /** Effective priority 1..10, or null when the item has no calculation. */
  readonly score: number | null
  /** Copy shown when there is no calculation. */
  readonly emptyLabel: string
  /** Accessible name of a scored gauge, with the value already interpolated. */
  readonly scoreLabel: string
}

/**
 * Render the arc and its single label.
 * @param props - score, empty copy and the accessible name of a scored gauge.
 * @returns the left cell of one Mesa card.
 */
export function MesaGauge({ score, emptyLabel, scoreLabel }: MesaGaugeProps) {
  return (
    <span className={css.gauge} aria-label={score === null ? undefined : scoreLabel}>
      <svg width="40" height="26" viewBox="0 0 84 52" aria-hidden="true" focusable="false">
        <path className={css.arc} d="M8 46 A34 34 0 0 1 76 46" fill="none" strokeWidth="10" strokeLinecap="round" />
      </svg>
      {score === null
        ? <span className={css.gaugeEmpty}>{emptyLabel}</span>
        : <span className={css.gaugeScore}>{score}</span>}
    </span>
  )
}
