/**
 * The Mesa queue rail (V3_01): one card per pending item, a body the reader
 * opens and a "⋯" menu beside it, never nested inside each other. The rail
 * renders one block of rows and appends another block on request, so a backlog
 * of thousands never builds the whole list.
 */
import type { ReactNode } from 'react'
import clsx from 'clsx'
import css from './mesa-queue.module.css'

/** Props of the queue rail. */
export interface MesaQueueProps<Row> {
  /** Every row the filters left visible, in priority order. */
  readonly rows: readonly Row[]
  /** How many rows this block renders. */
  readonly limit: number
  /** Selected row id, or null. */
  readonly selectedId: string | null
  /** Accessible name of the rail. */
  readonly label: string
  /** Rail heading copy. */
  readonly headLabel: string
  /** Count printed beside the heading. */
  readonly countLabel: string
  /** Copy of the block button, before its remaining count. */
  readonly moreLabel: string
  /** Append one more block. */
  readonly onMore: () => void
  /** Open one row. */
  readonly onSelect: (row: Row) => void
  /** Stable id of one row. */
  readonly keyOf: (row: Row) => string
  /** Left cell of one card: the certainty gauge and the effective priority. */
  readonly leading?: (row: Row) => ReactNode
  /** Card kind for the left accent border, or undefined for a neutral card. */
  readonly kindOf?: (row: Row) => 'decidir' | 'grave' | undefined
  /** Body of one card; `active` marks the selected row. */
  readonly body: (row: Row, active: boolean) => ReactNode
  /** The card's one filled action, rendered beside the body and never inside it. */
  readonly action?: (row: Row) => ReactNode
  /** Menu of one card, rendered beside the body and never inside it. */
  readonly menu: (row: Row) => ReactNode
}

/**
 * Render the queue rail for one block of rows.
 * @param props - rows, block size, selection, copy and the body, action and menu renders.
 * @returns the rail, its cards, and the block button when rows remain.
 */
export function MesaQueue<Row>({
  rows, limit, selectedId, label, headLabel, countLabel, moreLabel, onMore, onSelect, keyOf, leading, kindOf, body, action, menu,
}: MesaQueueProps<Row>) {
  const shown = rows.slice(0, limit)
  const left = rows.length - shown.length
  return (
    <nav className={css.queue} aria-label={label}>
      <div className={css.head}>
        <span>{headLabel}</span>
        <span>{countLabel}</span>
      </div>
      <ol className={css.list}>
        {shown.map((row) => {
          const id = keyOf(row)
          const active = id === selectedId
          return (
            <li key={id}>
              <div className={clsx(css.card, active && css.active)} data-kind={kindOf?.(row)}>
                {leading === undefined ? null : <div className={css.leading}>{leading(row)}</div>}
                <button
                  type="button"
                  className={css.bodyButton}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => { onSelect(row) }}
                >
                  {body(row, active)}
                </button>
                <div className={css.acts}>
                  {action === undefined ? null : action(row)}
                  <div className={css.menuSlot}>{menu(row)}</div>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {left === 0 ? null : (
        <button className={css.more} type="button" onClick={onMore}>
          {`${moreLabel} · ${String(left)}`}
        </button>
      )}
    </nav>
  )
}
