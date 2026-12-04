/**
 * The contextual menu of the v3 surfaces that outgrow the shared `V3Menu`: the
 * card menu carries a click range and the mail row menu carries a footnote and a
 * hover-revealed trigger. The row anatomy, the 320 px popover, the keyboard walk,
 * the blocked row and the focus return match `v3/menu.tsx`; only the three
 * differences above live here.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { KeyboardEvent, ReactNode } from 'react'
import clsx from 'clsx'
import { CheckGlyph, LockGlyph } from './v3/icons.tsx'
import css from './surface-menu.module.css'

/** One selectable row of the menu. */
export interface SurfaceMenuRow {
  readonly kind?: 'row'
  readonly id: string
  readonly label: string
  /** Clicks the action costs; a range or a suffix is spelled by the locale. */
  readonly count?: number | string
  /** Neutral check drawn in the text color for a choice already recorded. */
  readonly check?: 'neutral'
  /** When present the row keeps its place, cannot run, and shows this line. */
  readonly blockedReason?: string
  readonly onSelect: () => void
}

/** A visual separator between groups. */
export interface SurfaceMenuDivider {
  readonly kind: 'divider'
  readonly id: string
}

/**
 * A flat group such as the reassign submenu: one label and its rows in the same
 * popover. A group row may be a disclosure that hides a long catalogue until
 * the reader opens it.
 */
export interface SurfaceMenuGroup {
  readonly kind: 'group'
  readonly id: string
  readonly label: string
  /** Muted line under the group's rows, as B11 requires. */
  readonly note?: string
  readonly rows: readonly (SurfaceMenuRow | SurfaceMenuDisclosure)[]
}

/** A row that reveals its rows in place, collapsed until the reader opens it. */
export interface SurfaceMenuDisclosure {
  readonly kind: 'disclosure'
  readonly id: string
  readonly label: string
  /** Count printed on the right; defaults to the number of rows. */
  readonly count?: number | string
  readonly rows: readonly SurfaceMenuRow[]
}

/** Everything the menu can contain. */
export type SurfaceMenuEntry = SurfaceMenuRow | SurfaceMenuDivider | SurfaceMenuGroup

/** One visible keyboard stop, in render order. */
type MenuItem =
  | { readonly kind: 'row'; readonly row: SurfaceMenuRow }
  | { readonly kind: 'disclosure'; readonly disclosure: SurfaceMenuDisclosure }

/** Props of the menu. */
export interface SurfaceMenuProps {
  /** Accessible name of the trigger, for example "Más acciones de la tarea". */
  readonly label: string
  /** Rows and dividers, in render order. */
  readonly entries: readonly SurfaceMenuEntry[]
  /** Which edge the popover aligns to; the queue uses the right edge. */
  readonly align?: 'left' | 'right'
  /** Muted line under the rows, as the mail row menu requires. */
  readonly note?: string
  /** Title of the phone bottom sheet, as V3_10 draws it; hidden on desktop. */
  readonly sheetTitle?: string
  /** Whether the trigger is painted; false keeps it in the tab order but hidden. */
  readonly revealed?: boolean
  /** Increment to open the menu from outside, as a long press does. */
  readonly openSignal?: number
  /** Called with the new open state. */
  readonly onOpenChange?: (open: boolean) => void
  /** Called with the row id after it runs, before the menu closes. */
  readonly onSelect?: (id: string) => void
}

/** The visible stops in keyboard order: a disclosure's rows follow it when open. */
function itemsInOrder(
  entries: readonly SurfaceMenuEntry[],
  expanded: ReadonlySet<string>,
): readonly MenuItem[] {
  const items: MenuItem[] = []
  for (const entry of entries) {
    if (entry.kind === 'divider') continue
    if (entry.kind === 'group') {
      for (const child of entry.rows) {
        if (child.kind === 'disclosure') {
          items.push({ kind: 'disclosure', disclosure: child })
          if (expanded.has(child.id)) {
            for (const row of child.rows) items.push({ kind: 'row', row })
          }
        } else {
          items.push({ kind: 'row', row: child })
        }
      }
      continue
    }
    items.push({ kind: 'row', row: entry })
  }
  return items
}

/**
 * Render a contextual menu.
 * @param props.label - accessible name of the trigger.
 * @param props.entries - rows and dividers.
 * @param props.align - edge the popover aligns to.
 * @param props.note - muted line under the rows.
 * @param props.revealed - whether the trigger is painted.
 * @param props.openSignal - outside request to open.
 * @param props.onOpenChange - notified on every open and close.
 * @param props.onSelect - called with the row id after it runs.
 * @returns the trigger and, when open, the popover.
 */
export function SurfaceMenu({
  label, entries, align = 'right', note, sheetTitle, revealed = true, openSignal, onOpenChange, onSelect,
}: SurfaceMenuProps) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  // The phone layout draws the menu as a bottom sheet. It is portaled to the
  // body so a transformed panel ancestor cannot turn `position: fixed` into a
  // position relative to the card.
  const [sheet, setSheet] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  const menuId = useId()

  const items = itemsInOrder(entries, expanded)

  const toggleDisclosure = (id: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(max-width: 720px)')
    const update = (): void => { setSheet(query.matches) }
    update()
    query.addEventListener('change', update)
    return () => { query.removeEventListener('change', update) }
  }, [])

  const move = (next: boolean): void => {
    setOpen(next)
    onOpenChange?.(next)
  }

  const close = (): void => { move(false) }

  const focusRow = (position: number): void => {
    if (items.length === 0) return
    const wrapped = (position + items.length) % items.length
    rowRefs.current[wrapped]?.focus()
  }

  useEffect(() => {
    if (openSignal === undefined || openSignal === 0) return
    setOpen(true)
    onOpenChange?.(true)
  }, [openSignal])

  useEffect(() => {
    if (!open) return
    if (items.length === 0) return
    rowRefs.current[0]?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (menuRef.current?.contains(target) === true) return
      if (triggerRef.current?.contains(target) === true) return
      move(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown) }
  }, [open])

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(true)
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
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusRow(current + 1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusRow(current <= 0 ? items.length - 1 : current - 1)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      focusRow(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      focusRow(items.length - 1)
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      const row = active instanceof HTMLButtonElement ? active : null
      if (row === null || row.getAttribute('aria-disabled') === 'true') return
      event.preventDefault()
      row.click()
    }
  }

  // Stops are numbered in render order, so disclosures and rows share one
  // roving focus and every arrow lands on the next visible stop.
  const rowNode = (row: SurfaceMenuRow, at: number): ReactNode => {
    const blocked = row.blockedReason !== undefined
    return (
      <button
        key={row.id}
        ref={(node) => { rowRefs.current[at] = node }}
        type="button"
        role="menuitem"
        className={blocked ? clsx(css.row, css.blocked) : css.row}
        aria-disabled={blocked}
        data-check={row.check}
        onClick={() => {
          if (blocked) return
          row.onSelect()
          onSelect?.(row.id)
          close()
          // The row disappears with the popover; the opener keeps the focus the
          // contract requires, and a navigation moves it when the panel renders.
          triggerRef.current?.focus()
        }}
      >
        <span className={css.label}>
          {row.check === 'neutral' ? <CheckGlyph className={css.check} /> : null}
          {blocked ? <LockGlyph className={css.lock} /> : null}
          {row.label}
        </span>
        {row.count === undefined ? null : <span className={css.count}>{row.count}</span>}
        {row.blockedReason === undefined ? null : <span className={css.reason}>{row.blockedReason}</span>}
      </button>
    )
  }

  const disclosureNode = (entry: SurfaceMenuDisclosure, at: number): ReactNode => {
    const isOpen = expanded.has(entry.id)
    return (
      <button
        key={entry.id}
        ref={(node) => { rowRefs.current[at] = node }}
        type="button"
        role="menuitem"
        className={css.row}
        aria-expanded={isOpen}
        onClick={() => { toggleDisclosure(entry.id) }}
      >
        <span className={css.label}>
          {entry.label}
          <span className={clsx(css.caret, isOpen && css.caretOpen)} aria-hidden="true">›</span>
        </span>
        <span className={css.count}>{entry.count ?? entry.rows.length}</span>
      </button>
    )
  }

  const menuBody = (
    <div
      ref={menuRef}
      id={menuId}
      className={clsx(css.menu, align === 'left' ? css.left : css.right)}
      role="menu"
      aria-label={label}
      onKeyDown={onMenuKeyDown}
    >
      <span className={css.handle} aria-hidden="true" />
      {sheetTitle === undefined ? null : <p className={css.sheetTitle}>{sheetTitle}</p>}
      {(() => {
        let cursor = 0
        return entries.map((entry) => {
          if (entry.kind === 'divider') return <div key={entry.id} className={css.divider} role="separator" />
          if (entry.kind === 'group') {
            return (
              <div key={entry.id} className={css.group} role="group" aria-label={entry.label}>
                <p className={css.groupLabel}>{entry.label}</p>
                {entry.rows.map((child) => {
                  if (child.kind === 'disclosure') {
                    const at = cursor
                    cursor += 1
                    const body = expanded.has(child.id)
                      ? child.rows.map((row) => {
                        const rowAt = cursor
                        cursor += 1
                        return rowNode(row, rowAt)
                      })
                      : null
                    return (
                      <div key={child.id} className={css.disclosure}>
                        {disclosureNode(child, at)}
                        {body}
                      </div>
                    )
                  }
                  const at = cursor
                  cursor += 1
                  return rowNode(child, at)
                })}
                {entry.note === undefined ? null : <p className={css.groupNote}>{entry.note}</p>}
              </div>
            )
          }
          const at = cursor
          cursor += 1
          return rowNode(entry, at)
        })
      })()}
      {note === undefined ? null : <p className={css.note}>{note}</p>}
    </div>
  )

  return (
    <div className={css.wrap}>
      <button
        ref={triggerRef}
        type="button"
        className={revealed ? css.trigger : clsx(css.trigger, css.hidden)}
        data-revealed={revealed ? 'true' : 'false'}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => { move(!open) }}
        onKeyDown={onTriggerKeyDown}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {!open ? null : sheet
        ? createPortal(
          <>
            <div className={css.sheetBackdrop} aria-hidden="true" onClick={() => { close() }} />
            {menuBody}
          </>,
          document.body,
        )
        : menuBody}
    </div>
  )
}
