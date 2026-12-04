/**
 * F05 · Recordarme un pedido. A sheet opened from the card's "⋯" with the date
 * already chosen, three preset rows, a 44 px date and time row, and the removal
 * that appears only when a reminder exists.
 *
 * The sheet never paints a saved reminder green on its own: a chosen instant is
 * amber "por confirmar" until the caller's write resolves with the version the
 * server committed. A suspended or archived order opens the sheet blocked, with
 * the lock, the lavender chip, and the reason visible without a click; `Esc`
 * closes without saving and the focus returns to the control that opened it.
 */
import { useRef, useState } from 'react'
import clsx from 'clsx'
import type { FaberloomKey } from '../locales.ts'
import { LockGlyph } from './icons.tsx'
import { V3Sheet } from './sheet.tsx'
import css from './reminder-sheet.module.css'

/** Copy seat: every visible word comes from the locale dictionary. */
export type ReminderCopy = (key: FaberloomKey, params?: Readonly<Record<string, string | number>>) => string

/** The preset row the card menu chose before opening the sheet. */
export type ReminderPreset = 'tomorrow' | 'three-days' | 'pick'

/** The block the reminder write reports, as the board answers it. */
export interface ReminderBlock {
  readonly code: 'REMINDER_BLOCKED'
  readonly lock: true
  readonly reason: string
}

/** Everything the sheet renders. */
export interface ReminderData {
  readonly itemId: string
  readonly title: string
  /** Row version the sheet read with the order; the write names it back. */
  readonly rowVersion: number
  /** Stored reminder and whether the server confirmed it, or null. */
  readonly reminder: { readonly at: string; readonly confirmed: boolean } | null
  /** Block the server reported, or null. */
  readonly block: ReminderBlock | null
  /** Item state, so a blocked order still explains itself without a server line. */
  readonly state?: 'open' | 'suspended' | 'archived'
  /** Instant the sheet treats as "now"; tests pass a fixed one. */
  readonly now?: string
  /** Time zone the sheet prints first, "America/Costa_Rica" by default. */
  readonly timeZone?: string
  /** Locale the day and time words are formatted in. */
  readonly locale?: string
  /** Preset the card menu already chose. */
  readonly preset?: ReminderPreset | null
  /**
   * Instant the preset row resolved to when the menu was opened. The sheet
   * writes exactly this, so a sheet left open past midnight cannot move the day
   * the person chose.
   */
  readonly presetAt?: string | null
}

/** What the write committed. */
export interface ReminderSave {
  readonly at: string | null
  /** Row version the server wrote with the reminder. */
  readonly version: number
}

/** What the caller does when the reader acts. */
export interface ReminderActions {
  /**
   * Save or remove the reminder for this order.
   * @param at - instant to remember, or null to remove it.
   * @param expectedVersion - row version the sheet read.
   * @returns the committed instant and version; rejects with the server reason.
   */
  readonly save: (at: string | null, expectedVersion: number) => Promise<ReminderSave>
  /** Close the sheet; focus returns to the opener. */
  readonly close: () => void
}

/** Props of the sheet. */
export interface ReminderSheetProps {
  readonly t: ReminderCopy
  readonly data: ReminderData
  readonly actions: ReminderActions
}

/** The write phase the row shows. */
type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'pending'; readonly at: string | null }
  | { readonly kind: 'confirmed'; readonly version: number }
  | { readonly kind: 'failed'; readonly reason: string }

/** Two digits, zero padded. */
function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * The instant a preset row names: the next day (or the third day) at 08:00,
 * read in the device's own zone.
 * @param preset - the row the person chose.
 * @param now - the instant the sheet opened.
 * @returns the ISO-8601 instant.
 */
export function reminderPresetInstant(preset: Exclude<ReminderPreset, 'pick'>, now: Date): string {
  const day = new Date(now.getTime())
  day.setDate(day.getDate() + (preset === 'tomorrow' ? 1 : 3))
  day.setHours(8, 0, 0, 0)
  return day.toISOString()
}

/**
 * The date and time inputs' value for one instant, in the device's zone.
 * @param at - ISO-8601 instant.
 * @returns the `YYYY-MM-DD` date and `HH:mm` time the inputs take.
 */
export function reminderInputParts(at: string): { readonly date: string; readonly time: string } {
  const value = new Date(at)
  return {
    date: `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`,
    time: `${pad(value.getHours())}:${pad(value.getMinutes())}`,
  }
}

/**
 * The instant a date and a time row name, or null while one is missing or the
 * pair is not a real instant.
 * @param date - `YYYY-MM-DD` from the date input.
 * @param time - `HH:mm` from the time input.
 * @returns the ISO-8601 instant, or null.
 */
export function reminderInstantOf(date: string, time: string): string | null {
  if (date.length === 0 || time.length === 0) return null
  const instant = new Date(`${date}T${time}:00`)
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString()
}

/**
 * The day a chosen instant falls on, printed in the named zone.
 * @param at - ISO-8601 instant.
 * @param timeZone - zone the sheet prints first.
 * @param locale - locale of the words.
 * @returns the short weekday, day and month.
 */
export function reminderDayLabel(at: string, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone })
    .format(new Date(at))
}

/**
 * The clock time a chosen instant shows in the named zone.
 * @param at - ISO-8601 instant.
 * @param timeZone - zone the sheet prints first.
 * @param locale - locale of the digits.
 * @returns `HH:mm` in that zone.
 */
export function reminderTimeLabel(at: string, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })
    .format(new Date(at))
}

/** The state word the header prints. */
function stateWordOf(
  phase: Phase,
  reminder: ReminderData['reminder'],
  removed: boolean,
  t: ReminderCopy,
): string {
  if (phase.kind === 'confirmed') return t('w36.reminder.confirmed')
  if (phase.kind === 'pending') return t('w36.reminder.pending')
  if (removed || reminder === null) return t('w36.reminder.none')
  return reminder.confirmed ? t('w36.reminder.confirmed') : t('w36.reminder.pending')
}

/** The tone the header carries: green only for what the server confirmed. */
function toneOf(
  phase: Phase,
  reminder: ReminderData['reminder'],
  removed: boolean,
): 'none' | 'pending' | 'confirmed' {
  if (phase.kind === 'confirmed') return 'confirmed'
  if (phase.kind === 'pending') return 'pending'
  if (removed || reminder === null) return 'none'
  return reminder.confirmed ? 'confirmed' : 'pending'
}

/** The reason the server or the locale gives for a blocked order. */
function blockReasonOf(data: ReminderData, t: ReminderCopy): string | null {
  if (data.block !== null) return data.block.reason
  if (data.state === 'suspended') return t('w36.reminder.suspended')
  if (data.state === 'archived') return t('w36.reminder.archived')
  return null
}

/** The message a rejected write carries, without inventing one. */
function reasonOf(cause: unknown): string {
  if (cause instanceof Error && cause.message.length > 0) return cause.message
  return String(cause)
}

/**
 * Render the reminder sheet.
 * @param props.t - the locale copy seat.
 * @param props.data - the order, its reminder and its block.
 * @param props.actions - the write and the close.
 * @returns the sheet.
 */
export function ReminderSheet({ t, data, actions }: ReminderSheetProps) {
  const [now] = useState(() => data.now === undefined ? new Date() : new Date(data.now))
  const timeZone = data.timeZone ?? 'America/Costa_Rica'
  const locale = data.locale ?? 'es-CR'
  const preset = data.preset ?? null
  const blocked = blockReasonOf(data, t)
  const presetInstant = data.presetAt ?? (preset === 'tomorrow' || preset === 'three-days'
    ? reminderPresetInstant(preset, now)
    : data.reminder?.at ?? null)

  const [choice, setChoice] = useState<string | null>(() => {
    if (presetInstant !== null) return presetInstant
    // The picker opens on the current date, not on a slot the record lacks.
    const current = reminderInputParts(now.toISOString())
    return reminderInstantOf(current.date, current.time)
  })
  const [pickOpen, setPickOpen] = useState(blocked === null && (preset === 'pick' || (preset === null && data.reminder === null)))
  const [parts, setParts] = useState(() => reminderInputParts(presetInstant ?? now.toISOString()))
  const [phase, setPhase] = useState<Phase>(
    data.reminder === null
      ? { kind: 'idle' }
      : data.reminder.confirmed ? { kind: 'confirmed', version: data.rowVersion } : { kind: 'pending', at: data.reminder.at },
  )
  const saving = useRef(false)
  const [removed, setRemoved] = useState(false)
  // The version the last write committed. The sheet outlives the write, so the
  // next write must use it instead of the version captured when it opened.
  const [committedVersion, setCommittedVersion] = useState<number | null>(null)

  /**
   * Write the chosen instant, or remove the reminder with null. The row turns
   * amber until the caller resolves with the version the server committed.
   * @param at - instant to store, or null to remove it.
   */
  const write = (at: string | null): void => {
    if (blocked !== null || saving.current) return
    saving.current = true
    setPhase({ kind: 'pending', at })
    void actions.save(at, committedVersion ?? data.rowVersion).then((saved) => {
      saving.current = false
      if (saved.at === null) {
        setChoice(null)
        setRemoved(true)
        setCommittedVersion(saved.version)
        setPhase({ kind: 'idle' })
        return
      }
      setChoice(saved.at)
      setRemoved(false)
      setCommittedVersion(saved.version)
      setPhase({ kind: 'confirmed', version: saved.version })
    }).catch((cause: unknown) => {
      saving.current = false
      // The stored reminder did not move; the draft the person chose stays on
      // screen with the reason, so the next attempt is one gesture.
      setRemoved(false)
      setPhase({ kind: 'failed', reason: reasonOf(cause) })
    })
  }

  /** Choose a preset row without writing yet: the save is the second gesture. */
  const choosePreset = (next: Exclude<ReminderPreset, 'pick'>): void => {
    if (blocked !== null) return
    const instant = reminderPresetInstant(next, now)
    setChoice(instant)
    setParts(reminderInputParts(instant))
    setPickOpen(false)
    if (phase.kind === 'failed') setPhase({ kind: 'idle' })
  }

  const onDate = (value: string): void => {
    setParts(current => ({ ...current, date: value }))
    setChoice(reminderInstantOf(value, parts.time))
  }

  const onTime = (value: string): void => {
    setParts(current => ({ ...current, time: value }))
    setChoice(reminderInstantOf(parts.date, value))
  }

  const dayWord = choice === null ? null : reminderDayLabel(choice, timeZone, locale)
  const timeWord = choice === null ? null : reminderTimeLabel(choice, timeZone, locale)
  const deviceWord = choice === null
    ? null
    : reminderTimeLabel(choice, Intl.DateTimeFormat().resolvedOptions().timeZone, locale)
  const tone = toneOf(phase, data.reminder, removed)
  // Removal is offered only when the order carries a reminder: a chosen date is
  // still a proposal until the write commits.
  const hasReminder = !removed && (data.reminder !== null || phase.kind === 'confirmed')

  return (
    <V3Sheet
      open
      title={t('w36.reminder.title')}
      closeLabel={t('w36.close')}
      onClose={actions.close}
      footer={(
        <>
          {hasReminder ? (
            <button
              type="button"
              className={css.remove}
              data-variant="link"
              aria-disabled={blocked !== null}
              onClick={() => { if (blocked === null) write(null) }}
            >
              {t('w36.reminder.remove')}
            </button>
          ) : null}
          <button
            type="button"
            className={css.save}
            data-variant="filled"
            disabled={blocked !== null || choice === null}
            aria-describedby={choice === null ? 'w36-reminder-nodate' : undefined}
            onClick={() => { write(choice) }}
          >
            {t('w36.reminder.save')}
          </button>
        </>
      )}
    >
      <div className={css.item}>
        <p className={css.itemTitle}>{data.title}</p>
        <p className={css.state} data-state={tone} role="status">
          {stateWordOf(phase, data.reminder, removed, t)}
        </p>
      </div>

      {blocked === null ? null : (
        <p className={css.blocked} data-block="true">
          <LockGlyph className={css.lock} />
          <span>{blocked}</span>
          <span className={css.chip}>{t('w36.locked')}</span>
        </p>
      )}

      {phase.kind === 'failed' ? (
        <p className={css.failure} role="alert">
          {t('w36.reminder.error', { reason: phase.reason })}
        </p>
      ) : null}

      <ul className={css.options} aria-label={t('w36.reminder.title')}>
        {(['tomorrow', 'three-days'] as const).map((id) => {
          const instant = reminderPresetInstant(id, now)
          const chosen = choice === instant
          const label = id === 'tomorrow' ? t('w36.reminder.tomorrow') : t('w36.reminder.threeDays')
          return (
            <li key={id}>
              <button
                type="button"
                className={clsx(css.option, chosen && css.optionChosen)}
                data-option={id}
                aria-pressed={chosen}
                aria-disabled={blocked !== null}
                onClick={() => { choosePreset(id) }}
              >
                <span className={css.optionLabel}>{label}</span>
                <span className={css.optionWhen}>
                  {t('w36.reminder.crTime', {
                    day: reminderDayLabel(instant, timeZone, locale),
                    time: reminderTimeLabel(instant, timeZone, locale),
                  })}
                </span>
              </button>
            </li>
          )
        })}
        <li>
          <button
            type="button"
            className={clsx(css.option, pickOpen && css.optionChosen)}
            data-option="pick"
            aria-expanded={pickOpen}
            aria-disabled={blocked !== null}
            onClick={() => { if (blocked === null) setPickOpen(value => !value) }}
          >
            <span className={css.optionLabel}>{t('w36.reminder.pick')}</span>
          </button>
        </li>
      </ul>

      {blocked === null ? (
        choice === null ? (
          <p id="w36-reminder-nodate" className={css.hintRow}>{t('w36.reminder.noDate')}</p>
        ) : (
          <p className={css.chosenRow} data-row="44">
            <span className={css.overline}>{t('w36.reminder.selected')}</span>
            <span className={css.chosenValue}>
              {t('w36.reminder.crTime', { day: dayWord ?? '', time: timeWord ?? '' })}
              {deviceWord === timeWord ? null : ` · ${t('w36.reminder.deviceTime', { time: deviceWord ?? '' })}`}
            </span>
          </p>
        )
      ) : null}

      {pickOpen ? (
        <div className={css.pick} data-blocked={blocked === null ? undefined : 'true'}>
          <label className={css.field}>
            <span>{t('w36.reminder.date')}</span>
            <input
              type="date"
              value={parts.date}
              disabled={blocked !== null}
              onChange={(event) => { onDate(event.target.value) }}
            />
          </label>
          <label className={css.field}>
            <span>{t('w36.reminder.time')}</span>
            <input
              type="time"
              value={parts.time}
              disabled={blocked !== null}
              onChange={(event) => { onTime(event.target.value) }}
            />
          </label>
        </div>
      ) : null}
    </V3Sheet>
  )
}
