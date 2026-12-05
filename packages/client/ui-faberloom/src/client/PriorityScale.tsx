/**
 * The 1..10 priority scale of one Mesa item (F06).
 *
 * The row shows the system value and the person's adjustment together, and the
 * system reason stays visible without opening anything. The system value is
 * read-only: the only write this component performs is the person's adjustment,
 * which the board stores apart. The scale is one row that scrolls horizontally,
 * so neither the phone width nor 200 % zoom splits it into two lines.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import styles from './priority-scale.module.css'

/** Why an item refuses an adjustment. */
export type PriorityBlock = 'suspended' | 'archived'

/** The adjustment the card received from the server. */
export interface PriorityAdjustmentView {
  /** Chosen value, 1..10. */
  readonly value: number
  /** Optional reason, or null. */
  readonly reason: string | null
  /** Version the server returned with the save. */
  readonly version: number
}

/** The coverage line the card may show beside the reason. */
export interface PriorityCoverageView {
  /** Fields the calculation could not read. */
  readonly gaps: readonly string[]
  /** True when the calculation read every field. */
  readonly complete: boolean
  /** One operator line naming the gaps; kept for older readers, never printed raw. */
  readonly detail?: string
}

/** What the calculation read, so the number is reproducible. */
export interface PriorityBaseView {
  /** Signals that carried a usable value. */
  readonly used: readonly string[]
  /** Severity the item declares, or null. */
  readonly severity?: string | null
  /** Whole days until the deadline, or null. */
  readonly dueInDays?: number | null
  /** USD amount the formula could read, or null. */
  readonly valueUsd?: number | null
  /** Points each signal contributed. */
  readonly points?: {
    readonly severity: number
    readonly due: number
    readonly value: number
  }
}

/** The save answer: the version the server returned, or null when it did not confirm one. */
export type PrioritySaveResult = { readonly version: number } | null

/** Props of the priority scale. */
export interface PriorityScaleProps {
  /** System value 1..10, or null when the item has no calculation. */
  readonly system: number | null
  /** What the calculation could not see. */
  readonly coverage?: PriorityCoverageView | undefined
  /** What the calculation read. */
  readonly base?: PriorityBaseView | undefined
  /** The person's adjustment, or null. */
  readonly adjustment: PriorityAdjustmentView | null
  /** Why the item cannot accept an adjustment, or null. */
  readonly blocked: PriorityBlock | null
  /** True while the surrounding surface forbids writes. */
  readonly disabled?: boolean | undefined
  /** Save one adjustment; resolves with the version the server returned. */
  readonly onSave: (value: number, reason: string | null) => Promise<PrioritySaveResult>
  /** Remove the adjustment; resolves with the version the server returned. */
  readonly onClear: () => Promise<PrioritySaveResult>
  /** Locale seat. */
  readonly t: PropsLocale<'faberloom'>['t']
}

/** The values the scale offers, 1 through 10. */
const VALUES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** Locale key of each severity, so the reason reads in the active language. */
const SEVERITY_KEYS = {
  LOW: 'mesa.severity.low',
  MEDIUM: 'mesa.severity.medium',
  HIGH: 'mesa.severity.high',
  CRITICAL: 'mesa.severity.critical',
} as const

/** Locale key of each coverage gap. */
const GAP_KEYS = {
  severity: 'mesa.priority.gapSeverity',
  due: 'mesa.priority.gapDue',
  value: 'mesa.priority.gapValue',
  'restricted-value': 'mesa.priority.gapRestricted',
  space: 'mesa.priority.gapSpace',
} as const

/** A small lock glyph; the blocked state never relies on color alone. */
function LockIcon(): ReactNode {
  return (
    <svg className={styles.lock} width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M4 6V4.5a3 3 0 0 1 6 0V6" stroke="currentColor" strokeWidth="1.4" />
      <rect x="2.5" y="6" width="9" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

/**
 * Render the priority score, its reason, and the scale that saves a person's
 * adjustment beside the system value.
 * @param props - score, adjustment, block, save callbacks, and locale seat.
 * @returns the priority row and, when open, its scale.
 */
export function PriorityScale({
  system,
  coverage,
  base,
  adjustment,
  blocked,
  disabled = false,
  onSave,
  onClear,
  t,
}: PriorityScaleProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<number | null>(adjustment?.value ?? system)
  const [reasonText, setReasonText] = useState(adjustment?.reason ?? '')
  const [showReason, setShowReason] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'saving' | 'pending' | 'confirmed' | 'error'>('idle')
  const [confirmedVersion, setConfirmedVersion] = useState<number | null>(null)
  // Version the scale opened with, so a save from another tab is visible here
  // instead of silently overwriting what this person is choosing.
  const [openedVersion, setOpenedVersion] = useState<number | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [lastAdjustment, setLastAdjustment] = useState<PriorityAdjustmentView | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const reasonRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])

  // The chosen value stays visible when the row scrolls, which is what keeps
  // the 1..10 range usable at 390 px and at 200 % zoom.
  useEffect(() => {
    if (!open) return
    const option = optionRefs.current[(draft ?? system ?? 1) - 1]
    option?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [open, draft, system])

  useEffect(() => {
    if (showReason) reasonRef.current?.focus()
  }, [showReason])

  const close = (): void => {
    setOpen(false)
    setShowReason(false)
    setMenuOpen(false)
    triggerRef.current?.focus()
  }

  const select = (value: number): void => {
    setDraft(value)
    setPhase('idle')
    setConfirmedVersion(null)
  }

  const save = async (): Promise<void> => {
    if (draft === null) return
    setPhase('saving')
    try {
      const result = await onSave(draft, reasonText.trim().length === 0 ? null : reasonText.trim())
      if (result !== null && Number.isInteger(result.version)) {
        setConfirmedVersion(result.version)
        setOpenedVersion(result.version)
        setPhase('confirmed')
      } else {
        setPhase('pending')
      }
    } catch {
      // A failed save keeps the previous value visible instead of pretending.
      setPhase('error')
    }
  }

  const clear = async (): Promise<void> => {
    const previous = adjustment
    setMenuOpen(false)
    try {
      const result = await onClear()
      if (result !== null && Number.isInteger(result.version)) {
        setLastAdjustment(previous)
        setPhase('confirmed')
        setConfirmedVersion(result.version)
        setOpenedVersion(result.version)
      } else {
        setPhase('pending')
      }
    } catch {
      setPhase('error')
    }
  }

  const undo = async (): Promise<void> => {
    if (lastAdjustment === null) return
    setMenuOpen(false)
    setDraft(lastAdjustment.value)
    setReasonText(lastAdjustment.reason ?? '')
    try {
      const result = await onSave(lastAdjustment.value, lastAdjustment.reason)
      if (result !== null && Number.isInteger(result.version)) {
        setConfirmedVersion(result.version)
        setOpenedVersion(result.version)
        setPhase('confirmed')
        setLastAdjustment(null)
      } else {
        setPhase('pending')
      }
    } catch {
      setPhase('error')
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    // The optional reason is a text field: its own keystrokes must reach it.
    const target = event.target
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
    if (event.key === 'e' || event.key === 'E') {
      event.preventDefault()
      setShowReason(true)
      return
    }
    if (/^[0-9]$/u.test(event.key)) {
      event.preventDefault()
      select(event.key === '0' ? 10 : Number(event.key))
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const current = draft ?? system ?? 1
    const index = VALUES.indexOf(current)
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? VALUES.length - 1
        : event.key === 'ArrowRight'
          ? Math.min(VALUES.length - 1, index + 1)
          : Math.max(0, index - 1)
    const next = VALUES[nextIndex] as number
    setDraft(next)
    optionRefs.current[nextIndex]?.focus()
  }

  const blockedCopy = blocked === null ? null : blocked === 'suspended' ? t('mesa.priority.blocked') : t('mesa.priority.archived')
  const signalLabel: Readonly<Record<string, string>> = {
    severity: t('mesa.priority.baseSeverity'),
    due: t('mesa.priority.baseDue'),
    value: t('mesa.priority.baseValue'),
  }
  const baseText = base === undefined
    ? null
    : base.used.length === 0
      ? t('mesa.priority.baseNone')
      : t('mesa.priority.base', { signals: base.used.map(signal => signalLabel[signal] ?? signal).join(' · ') })
  // The reason is composed from the structured base, never printed as a server
  // sentence: the same score reads in Spanish, English, and Chinese.
  const severityWord = base?.severity === null || base?.severity === undefined
    ? null
    : SEVERITY_KEYS[base.severity as keyof typeof SEVERITY_KEYS]
  const reasonParts: string[] = []
  if (severityWord !== undefined && severityWord !== null) {
    reasonParts.push(t('mesa.priority.reasonSeverity', { severity: t(severityWord) }))
  }
  const dueDays = base?.dueInDays
  if (dueDays !== null && dueDays !== undefined) {
    reasonParts.push(
      dueDays <= 0
        ? t('mesa.priority.dueOverdue')
        : dueDays === 1
          ? t('mesa.priority.dueToday')
          : t('mesa.priority.dueInDays', { days: dueDays }),
    )
  }
  const valueUsd = base?.valueUsd
  if (valueUsd !== null && valueUsd !== undefined && (base?.points?.value ?? 0) > 0) {
    reasonParts.push(t('mesa.priority.value', {
      value: new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(valueUsd),
    }))
  }
  const systemReason = system === null || reasonParts.length === 0 ? null : reasonParts.join(', ')
  const coverageText = coverage === undefined
    ? null
    : coverage.complete
      ? t('mesa.priority.coverageComplete')
      : t('mesa.priority.coverage', {
        detail: coverage.gaps.map(gap => GAP_KEYS[gap as keyof typeof GAP_KEYS] === undefined ? gap : t(GAP_KEYS[gap as keyof typeof GAP_KEYS])).join(' · '),
      })
  const reconcile = open && adjustment !== null && openedVersion !== null && adjustment.version !== openedVersion
  const stateText = phase === 'confirmed' && confirmedVersion !== null
    ? `${t('mesa.priority.saved')} · ${t('mesa.priority.version', { version: confirmedVersion })}`
    : phase === 'pending' || phase === 'saving'
      ? t('mesa.priority.pending')
      : phase === 'error'
        ? t('mesa.priority.notSaved')
        : null

  return (
    <div className={styles.priority} data-blocked={blocked ?? 'none'}>
      <div className={styles.row}>
        <span className={styles.label}>{t('mesa.priority.title')}</span>
        {system === null ? (
          <span className={styles.none}>{t('mesa.priority.none')}</span>
        ) : (
          <span className={styles.score}>{t('mesa.priority.system', { value: system })}</span>
        )}
        {adjustment === null ? null : (
          <span className={styles.mine}>{t('mesa.priority.mine', { value: adjustment.value })}</span>
        )}
        {blocked === null ? null : (
          <>
            <span className={styles.chip}>
              <LockIcon />
              {blocked === 'suspended' ? t('mesa.suspended') : t('mesa.priority.archivedChip')}
            </span>
            <span className={styles.blockedLine}>{blockedCopy}</span>
          </>
        )}
        {stateText === null ? null : (
          <span className={styles.state} data-state={phase} role="status">{stateText}</span>
        )}
      </div>
      {systemReason === null ? null : <p className={styles.reason}>{systemReason}</p>}
      {baseText === null ? null : <p className={styles.base}>{baseText}</p>}
      {coverageText === null ? null : <p className={styles.coverage}>{coverageText}</p>}
      {blocked !== null ? null : (
        <div className={styles.actions}>
          <button
            ref={triggerRef}
            className={styles.trigger}
            type="button"
            aria-label={t('mesa.priority.open')}
            aria-expanded={open}
            disabled={disabled}
            onClick={() => {
              const next = !open
              setOpen(next)
              setPhase('idle')
              setConfirmedVersion(null)
              if (next) setOpenedVersion(adjustment?.version ?? null)
            }}
          >
            {system === null
              ? t('mesa.priority.adjust')
              : `${String(system)}${adjustment === null ? '' : ` · ${String(adjustment.value)}`}`}
          </button>
          <button
            className={styles.more}
            type="button"
            aria-label={t('mesa.priority.more')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            disabled={disabled}
            onClick={() => { setMenuOpen(value => !value) }}
          >
            ⋯
          </button>
          {menuOpen ? (
            <div className={styles.menu} role="menu">
              <button
                className={styles.menuItem}
                type="button"
                role="menuitem"
                disabled={adjustment === null}
                onClick={() => { void clear() }}
              >
                {t('mesa.priority.clear')}
              </button>
              <button
                className={styles.menuItem}
                type="button"
                role="menuitem"
                disabled={lastAdjustment === null}
                onClick={() => { void undo() }}
              >
                {t('mesa.priority.undo')}
              </button>
            </div>
          ) : null}
        </div>
      )}
      {open && blocked === null ? (
        <div
          className={styles.panel}
          onKeyDown={onKeyDown}
        >
          {reconcile ? <p className={styles.reconcile} role="status">{t('mesa.priority.reconcile')}</p> : null}
          <div className={styles.scale} role="radiogroup" aria-label={t('mesa.priority.scale')}>
            {VALUES.map(value => (
              <button
                key={value}
                ref={(element) => { optionRefs.current[value - 1] = element }}
                className={styles.option}
                type="button"
                role="radio"
                aria-checked={draft === value}
                aria-label={String(value)}
                tabIndex={draft === value ? 0 : -1}
                onClick={() => { select(value) }}
              >
                {String(value)}
              </button>
            ))}
          </div>
          <button
            className={styles.reasonToggle}
            type="button"
            aria-expanded={showReason}
            onClick={() => { setShowReason(value => !value) }}
          >
            {t('mesa.priority.reason')}
          </button>
          {showReason ? (
            <label className={styles.reasonField}>
              <span className={styles.reasonLabel}>{t('mesa.priority.reason')}</span>
              <input
                ref={reasonRef}
                value={reasonText}
                maxLength={280}
                aria-label={t('mesa.priority.reason')}
                onChange={(event) => { setReasonText(event.target.value) }}
              />
              <span className={styles.reasonHint}>{t('mesa.priority.reasonHint')}</span>
            </label>
          ) : null}
          <div className={styles.panelActions}>
            <button
              className={styles.save}
              type="button"
              disabled={draft === null || phase === 'saving' || disabled}
              onClick={() => { void save() }}
            >
              {t('action.save')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
