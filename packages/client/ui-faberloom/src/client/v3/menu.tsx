/**
 * The v3 contextual menu: one "⋯" trigger, a 320 px popover anchored to it, a
 * label on the left and the click count on the right. It implements the
 * keyboard, focus-return and blocked-row rules the v3 briefs require, so a
 * screen composes the menu instead of rebuilding it.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import clsx from 'clsx'
import { LockGlyph } from './icons.tsx'
import css from './menu.module.css'

/** One selectable row of the menu. */
export interface V3MenuRow {
  readonly kind?: 'row'
  readonly id: string
  readonly label: string
  /** Clicks the action costs from the open element; shown in grey on the right. */
  readonly count?: number
  /** When present the row keeps its place, cannot run, and shows this line. */
  readonly blockedReason?: string
  readonly onSelect: () => void
}

/** A visual separator between groups. */
export interface V3MenuDivider {
  readonly kind: 'divider'
  readonly id: string
}

/** A small uppercase group label. */
export interface V3MenuHeading {
  readonly kind: 'heading'
  readonly id: string
  readonly label: string
}

/** Everything a menu can contain. */
export type V3MenuEntry = V3MenuRow | V3MenuDivider | V3MenuHeading

/** Props of the menu. */
export interface V3MenuProps {
  /** Accessible name of the trigger, for example "Más acciones de la tarea". */
  readonly label: string
  /** Visible trigger content; defaults to the "⋯" glyph. */
  readonly triggerContent?: ReactNode
  /** Rows, dividers and headings, in render order. */
  readonly entries: readonly V3MenuEntry[]
  /** Which edge the popover aligns to; the queue uses the right edge. */
  readonly align?: 'left' | 'right'
  /** Optional extra class for the trigger. */
  readonly className?: string
  /** Called after a row runs, before the menu closes. */
  readonly onSelect?: (id: string) => void
}

/** Narrow one entry to a selectable row. */
function isRow(entry: V3MenuEntry): entry is V3MenuRow {
  return entry.kind === undefined || entry.kind === 'row'
}

/**
 * Render a contextual menu.
 * @param props.label - accessible name of the trigger.
 * @param props.triggerContent - visible trigger content.
 * @param props.entries - rows, dividers and headings.
 * @param props.align - edge the popover aligns to.
 * @param props.className - optional trigger class.
 * @param props.onSelect - called with the row id after it runs.
 * @returns the trigger and, when open, the popover.
 */
export function V3Menu({ label, triggerContent, entries, align = 'right', className, onSelect }: V3MenuProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  const menuId = useId()

  const rowIndexes = entries
    .map((entry, index) => isRow(entry) ? index : -1)
    .filter(index => index >= 0)

  const focusRow = (position: number): void => {
    if (rowIndexes.length === 0) return
    const wrapped = (position + rowIndexes.length) % rowIndexes.length
    rowRefs.current[rowIndexes[wrapped] ?? 0]?.focus()
  }

  const close = (): void => {
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (menuRef.current?.contains(target) === true) return
      if (triggerRef.current?.contains(target) === true) return
      close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown) }
  }, [open])

  useEffect(() => {
    if (!open) return
    const first = rowIndexes[0]
    if (first === undefined) return
    rowRefs.current[first]?.focus()
  }, [open])

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
    }
  }

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      triggerRef.current?.focus()
      return
    }
    if (event.key === 'Tab') {
      // Closing unmounts the focused row; hand focus back to the trigger so it
      // never falls to the document body.
      event.preventDefault()
      close()
      triggerRef.current?.focus()
      return
    }
    const active = document.activeElement
    const current = rowRefs.current.findIndex(row => row === active)
    const at = rowIndexes.indexOf(current)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusRow(at + 1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusRow(at <= 0 ? rowIndexes.length - 1 : at - 1)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      focusRow(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      focusRow(rowIndexes.length - 1)
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      const row = active instanceof HTMLButtonElement ? active : null
      if (row === null || row.getAttribute('aria-disabled') === 'true') return
      event.preventDefault()
      row.click()
    }
  }

  return (
    <div className={css.wrap}>
      <button
        ref={triggerRef}
        type="button"
        className={clsx(css.trigger, className)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => { setOpen(value => !value) }}
        onKeyDown={onTriggerKeyDown}
      >
        {triggerContent ?? <span aria-hidden="true">⋯</span>}
      </button>
      {!open ? null : (
        <div
          ref={menuRef}
          id={menuId}
          className={clsx(css.menu, align === 'left' ? css.left : css.right)}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
        >
          {entries.map((entry, index) => {
            if (entry.kind === 'divider') return <div key={entry.id} className={css.divider} role="separator" />
            if (entry.kind === 'heading') return <p key={entry.id} className={css.heading}>{entry.label}</p>
            const blocked = entry.blockedReason !== undefined
            return (
              <button
                key={entry.id}
                ref={(node) => { rowRefs.current[index] = node }}
                type="button"
                role="menuitem"
                className={blocked ? clsx(css.row, css.blocked) : css.row}
                aria-disabled={blocked}
                onClick={() => {
                  if (blocked) return
                  entry.onSelect()
                  onSelect?.(entry.id)
                  close()
                  triggerRef.current?.focus()
                }}
              >
                <span className={css.label}>
                  {blocked ? <LockGlyph className={css.lock} /> : null}
                  {entry.label}
                </span>
                {entry.count === undefined ? null : <span className={css.count}>{entry.count}</span>}
                {entry.blockedReason === undefined ? null : <span className={css.reason}>{entry.blockedReason}</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
