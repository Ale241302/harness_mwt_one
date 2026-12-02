/**
 * The v3 sheet the four W3.6 surfaces share: a dialog portaled to the body, one
 * visible close control, `Esc` that closes, a focus trap that stays inside the
 * panel, and focus handed back to the element that opened it. Below 640 px the
 * same panel docks to the bottom edge so a phone gets a bottom sheet with a grab
 * handle instead of a centered card.
 *
 * The sheet owns no copy and no action: the caller passes its title, its close
 * label and the panel body.
 */
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { IconCloseOutline16 } from '../ui/glyphs.tsx'
import css from './sheet.module.css'

/** Props of the sheet. */
export interface V3SheetProps {
  /** Whether the panel is on screen; a closed sheet renders nothing. */
  readonly open: boolean
  /** Accessible name of the dialog. */
  readonly title: string
  /** Localized accessible name of the close control. */
  readonly closeLabel: string
  /** Called by `Esc`, the close control, or a backdrop click. */
  readonly onClose: () => void
  readonly children: ReactNode
  /** Fixed action row under the scrolling body. */
  readonly footer?: ReactNode
  /** Extra class for the panel. */
  readonly className?: string
  /** Element focus returns to; defaults to whatever was focused when it opened. */
  readonly returnFocusTo?: HTMLElement | null
}

/** Width at or below which the sheet docks to the bottom edge. */
const PHONE_EDGE = 640

/**
 * The browser width the panel lays out for. It follows a resize so the docked
 * layout and the fixed footer stay truthful after the window changes.
 * @returns true when the viewport is phone sized.
 */
export function usePhoneLayout(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.innerWidth <= PHONE_EDGE)
  useEffect(() => {
    const onResize = (): void => { setPhone(window.innerWidth <= PHONE_EDGE) }
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize) }
  }, [])
  return phone
}

/** Every control the trap hands focus to, in visual order. */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Render one sheet.
 * @param props.open - whether the panel is on screen.
 * @param props.title - accessible name of the dialog.
 * @param props.closeLabel - accessible name of the close control.
 * @param props.onClose - close request from `Esc`, the control, or the backdrop.
 * @param props.children - the panel body.
 * @param props.footer - the fixed action row.
 * @param props.className - optional panel class.
 * @param props.returnFocusTo - element focus returns to.
 * @returns the dialog, or null while closed.
 */
export function V3Sheet({
  open, title, closeLabel, onClose, children, footer, className, returnFocusTo,
}: V3SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const phone = usePhoneLayout()

  useEffect(() => {
    if (!open) return
    const opener = returnFocusTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    openerRef.current = opener
    const panel = panelRef.current
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel)?.focus()
    return () => {
      const target = openerRef.current
      if (target !== null && target.isConnected) target.focus()
    }
  }, [open, returnFocusTo])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (panel === null) return
    const controls = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .filter(node => node.offsetParent !== null || node === document.activeElement)
    if (controls.length === 0) {
      event.preventDefault()
      panel.focus()
      return
    }
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (first === undefined || last === undefined) return
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      event.preventDefault()
      last.focus()
      return
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  if (!open) return null

  return createPortal((
    <div className={css.backdrop} data-layout={phone ? 'phone' : 'desktop'}>
      <div aria-hidden="true" className={css.mask} onClick={onClose} />
      <div
        ref={panelRef}
        className={clsx(css.panel, className)}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className={css.handle} aria-hidden="true" />
        <div className={css.head}>
          <h2 className={css.title}>{title}</h2>
          <button type="button" className={css.close} aria-label={closeLabel} onClick={onClose}>
            <IconCloseOutline16 size={14} />
          </button>
        </div>
        <div className={css.body}>{children}</div>
        {footer === undefined ? null : <div className={css.footer}>{footer}</div>}
      </div>
    </div>
  ), document.body)
}
