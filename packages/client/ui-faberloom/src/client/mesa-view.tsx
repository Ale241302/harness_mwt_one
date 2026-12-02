/**
 * The single Mesa "Vista: …" control (V3_08): one button that opens a 420 px
 * popover holding the seven views, the "Incluir resueltas" checkbox and the
 * three filter selects. Choosing a view applies it and closes the popover;
 * changing a filter keeps the popover open so the reader can add another.
 * Removing a filter is the caller's gesture: the tags beside the button clear
 * one filter and hand the focus back to the card.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { MesaFilterId, MesaView } from './mesa-view-state.ts'
import css from './mesa-view.module.css'

/** One radio row of the view group. */
export interface MesaViewOption {
  readonly id: MesaView
  readonly label: string
  /** Grey hint under the label, as V3_08 prints it. */
  readonly hint?: string
}

/** One option of a filter select. */
export interface MesaViewSelectOption {
  readonly value: string
  readonly label: string
}

/** One filter select. */
export interface MesaViewField {
  readonly id: MesaFilterId
  readonly label: string
  readonly value: string
  readonly options: readonly MesaViewSelectOption[]
  readonly onChange: (value: string) => void
}

/** Props of the view and filter control. */
export interface MesaViewProps {
  /** Trigger text, already localized: "Vista: Por prioridad". */
  readonly label: string
  /** The view in force. */
  readonly view: MesaView
  readonly options: readonly MesaViewOption[]
  readonly onView: (view: MesaView) => void
  readonly includeResolved: boolean
  readonly includeLabel: string
  readonly onIncludeResolved: (value: boolean) => void
  readonly groupLabel: string
  readonly filtersLabel: string
  readonly fields: readonly MesaViewField[]
}

/** Props of the removable filter tags beside the control. */
export interface MesaFilterTagsProps {
  readonly tags: readonly { readonly id: MesaFilterId; readonly label: string; readonly removeLabel: string }[]
  readonly onRemove: (id: MesaFilterId) => void
}

/**
 * Render the view and filter control.
 * @param props.label - trigger text.
 * @param props.view - the view in force.
 * @param props.options - the seven radio rows.
 * @param props.onView - applied when a radio is chosen.
 * @param props.includeResolved - whether closed orders stay listed.
 * @param props.includeLabel - copy of the checkbox.
 * @param props.onIncludeResolved - applied when the checkbox moves.
 * @param props.groupLabel - legend of the view group.
 * @param props.filtersLabel - legend of the filter group.
 * @param props.fields - the three selects.
 * @returns the button and, when open, the popover.
 */
export function MesaViewControl({
  label, view, options, onView, includeResolved, includeLabel, onIncludeResolved,
  groupLabel, filtersLabel, fields,
}: MesaViewProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const groupName = useId()
  const popoverId = useId()

  const close = (): void => { setOpen(false) }

  useEffect(() => {
    if (!open) return
    // Opening lands on the view in force, so the arrows start from there.
    popoverRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (popoverRef.current?.contains(target) === true) return
      if (triggerRef.current?.contains(target) === true) return
      close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown) }
  }, [open])

  const onPopoverKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    close()
    triggerRef.current?.focus()
  }

  return (
    <div className={css.wrap}>
      <button
        ref={triggerRef}
        type="button"
        className={css.trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => { setOpen(value => !value) }}
      >
        <span>{label}</span>
        <span className={css.caret} aria-hidden="true">▾</span>
      </button>
      {!open ? null : (
        <div
          ref={popoverRef}
          id={popoverId}
          className={css.popover}
          role="dialog"
          aria-label={label}
          onKeyDown={onPopoverKeyDown}
        >
          <fieldset className={css.group}>
            <legend className={css.legend}>{groupLabel}</legend>
            {options.map(option => (
              <label key={option.id} className={css.radioRow}>
                <input
                  type="radio"
                  name={groupName}
                  value={option.id}
                  checked={view === option.id}
                  onChange={() => {
                    onView(option.id)
                    close()
                    triggerRef.current?.focus()
                  }}
                />
                <span className={css.radioLabel}>
                  <span>{option.label}</span>
                  {option.hint === undefined ? null : <span className={css.hint}>{option.hint}</span>}
                </span>
              </label>
            ))}
          </fieldset>
          <label className={css.checkRow}>
            <input
              type="checkbox"
              checked={includeResolved}
              onChange={(event) => { onIncludeResolved(event.target.checked) }}
            />
            <span>{includeLabel}</span>
          </label>
          <fieldset className={css.group}>
            <legend className={css.legend}>{filtersLabel}</legend>
            {fields.map(field => (
              <label key={field.id} className={css.selectRow}>
                <span className={css.selectLabel}>{field.label}</span>
                <select
                  className={css.select}
                  aria-label={field.label}
                  value={field.value}
                  onChange={(event) => { field.onChange(event.target.value) }}
                >
                  {field.options.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  )
}

/**
 * Render the filters in force as removable tags.
 * @param props.tags - one tag per filter, each already localized.
 * @param props.onRemove - clears the filter the tag names.
 * @returns the tag row, or null when no filter is set.
 */
export function MesaFilterTags({ tags, onRemove }: MesaFilterTagsProps) {
  if (tags.length === 0) return null
  return (
    <div className={css.tags}>
      {tags.map(tag => (
        <span key={tag.id} className={css.tag}>
          <span>{tag.label}</span>
          <button
            type="button"
            className={css.tagRemove}
            aria-label={tag.removeLabel}
            onClick={() => { onRemove(tag.id) }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </span>
      ))}
    </div>
  )
}
