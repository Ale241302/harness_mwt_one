// @vitest-environment jsdom
/**
 * F05 · Recordarme un pedido. The sheet is opened from the card's "⋯", so the
 * preset rows arrive with the date already chosen and the save is the second
 * gesture; a chosen instant is amber until the write answers with the version
 * the server committed; a suspended order opens blocked with the lock, the chip
 * and the reason; `Esc` closes without saving and focus returns to the "⋯".
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FaberLoomBoardDetail } from '@deepseek-ai/dsh-faberloom-view/types'
import { es } from '../src/client/locales.ts'
import { cardMenuEntriesOf, type CardMenuActions } from '../src/client/panels.tsx'
import { SurfaceMenu } from '../src/client/surface-menu.tsx'
import { reminderDataOf, reminderSaveOf } from '../src/client/w36-wiring.ts'
import { ReminderSheet, reminderPresetInstant } from '../src/client/v3/reminder-sheet.tsx'
import type { ReminderActions, ReminderCopy, ReminderData, ReminderSave } from '../src/client/v3/reminder-sheet.tsx'

afterEach(cleanup)

/** Localize one key the way the screen seat does. */
const t: ReminderCopy = (key, params = {}) => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match: string, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

/** The instant the sheet opens with; fixed so the preset math is deterministic. */
const NOW = '2026-12-02T12:00:00.000Z'

/** The text one node carries, for the plain assertions this suite uses. */
function text(node: HTMLElement): string {
  return node.textContent ?? ''
}

/** The order the sheet is opened over. */
function reminderData(overrides: Partial<ReminderData> = {}): ReminderData {
  return {
    itemId: 'item-1',
    title: 'Confirmar cantidades con Eguisa',
    rowVersion: 4,
    reminder: null,
    block: null,
    state: 'open',
    now: NOW,
    preset: null,
    ...overrides,
  }
}

/** A trigger plus the sheet, so focus return and the two gestures are real. */
function Harness({ data, actions }: { readonly data: ReminderData; readonly actions: ReminderActions }): ReactNode {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label="Más acciones de la tarea" onClick={() => { setOpen(true) }}>⋯</button>
      {open
        ? <ReminderSheet t={t} data={data} actions={{ ...actions, close: () => { actions.close(); setOpen(false) } }} />
        : null}
    </>
  )
}

/** Mount the trigger and open the sheet with the first gesture. */
function openSheet(data: ReminderData, actions: ReminderActions): HTMLElement {
  render(<Harness data={data} actions={actions} />)
  const trigger = screen.getByRole('button', { name: 'Más acciones de la tarea' })
  // A real pointer press focuses the control that opened the sheet.
  trigger.focus()
  fireEvent.click(trigger)
  return trigger
}

/** The actions with the write stubbed for inspection. */
function actionsWith(save: ReminderActions['save']): ReminderActions {
  return { save, close: vi.fn() }
}

describe('F05 · recordatorio', () => {
  it('opens from the card menu with the preset date chosen and saves in two gestures', async () => {
    const expected = reminderPresetInstant('tomorrow', new Date(NOW))
    const save = vi.fn<ReminderActions['save']>(() => Promise.resolve({ at: expected, version: 5 }))
    openSheet(reminderData({ preset: 'tomorrow' }), actionsWith(save))

    // The first gesture opened the sheet; the date is already chosen.
    expect(text(screen.getByRole('status'))).toContain('sin recordatorio')
    expect(screen.getByText('Fecha elegida')).toBeTruthy()
    expect(screen.getAllByText(/hora CR/u).length).toBeGreaterThan(0)

    // The second gesture saves.
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => { expect(save).toHaveBeenCalledTimes(1) })
    expect(save).toHaveBeenCalledWith(expected, 4)
    await waitFor(() => {
      expect(text(screen.getByRole('status'))).toContain('recordatorio guardado · aparece en Todo con su fecha')
    })
    expect(screen.getByRole('status').getAttribute('data-state')).toBe('confirmed')
  })

  it('uses the committed version for a second write in the same sheet', async () => {
    const first = reminderPresetInstant('three-days', new Date(NOW))
    const save = vi.fn<ReminderActions['save']>()
      .mockResolvedValueOnce({ at: first, version: 9 })
      .mockResolvedValueOnce({ at: null, version: 10 })
    openSheet(reminderData({ preset: 'three-days' }), actionsWith(save))

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => { expect(save).toHaveBeenCalledWith(first, 4) })
    fireEvent.click(screen.getByRole('button', { name: 'Quitar recordatorio' }))
    await waitFor(() => { expect(save).toHaveBeenCalledTimes(2) })
    // The row moved with the first write: the removal must send the new version.
    expect(save).toHaveBeenLastCalledWith(null, 9)
  })

  it('paints the chosen instant amber until the version returns, then green', async () => {
    const expected = reminderPresetInstant('three-days', new Date(NOW))
    let settle: (value: ReminderSave) => void = () => {}
    const save = vi.fn<ReminderActions['save']>(() => new Promise<ReminderSave>((resolve) => { settle = resolve }))
    openSheet(reminderData({ preset: 'three-days' }), actionsWith(save))

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => { expect(text(screen.getByRole('status'))).toContain('por confirmar') })
    expect(screen.getByRole('status').getAttribute('data-state')).toBe('pending')

    settle({ at: expected, version: 9 })
    await waitFor(() => { expect(screen.getByRole('status').getAttribute('data-state')).toBe('confirmed') })
  })

  it('keeps the previous reminder and shows the reason when the write fails', async () => {
    const previous = reminderPresetInstant('tomorrow', new Date(NOW))
    const save = vi.fn<ReminderActions['save']>(() => Promise.reject(new Error('STALE_ROW')))
    openSheet(reminderData({ reminder: { at: previous, confirmed: true } }), actionsWith(save))

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => { expect(text(screen.getByRole('alert'))).toContain('no se guardó: STALE_ROW') })
    // Nothing green was invented for a write that did not commit.
    expect(text(screen.getByRole('status'))).toContain('recordatorio guardado · aparece en Todo con su fecha')
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('opens a suspended order blocked, with the lock, the chip and the reason', () => {
    const save = vi.fn<ReminderActions['save']>(() => Promise.resolve({ at: null, version: 5 }))
    openSheet(reminderData({ state: 'suspended' }), actionsWith(save))

    expect(screen.getByText('no se recuerda un pedido suspendido')).toBeTruthy()
    expect(screen.getByText('Bloqueado')).toBeTruthy()
    const presets = screen.getAllByRole('button', { name: /Recordarme/u })
    expect(presets.every(row => row.getAttribute('aria-disabled') === 'true')).toBe(true)
    const saveButton = screen.getByRole('button', { name: 'Guardar' })
    expect(saveButton).toHaveProperty('disabled', true)
    fireEvent.click(saveButton)
    expect(save).not.toHaveBeenCalled()
  })

  it('offers Quitar recordatorio only when a reminder exists, and removes it', async () => {
    const first = reminderPresetInstant('tomorrow', new Date(NOW))
    const save = vi.fn<ReminderActions['save']>(() => Promise.resolve({ at: null, version: 6 }))
    openSheet(reminderData({ reminder: { at: first, confirmed: true } }), actionsWith(save))

    fireEvent.click(screen.getByRole('button', { name: 'Quitar recordatorio' }))
    await waitFor(() => { expect(save).toHaveBeenCalledWith(null, 4) })
    await waitFor(() => { expect(text(screen.getByRole('status'))).toContain('sin recordatorio') })
  })

  it('says sin recordatorio and hides the removal when the order carries none', () => {
    const save = vi.fn<ReminderActions['save']>(() => Promise.resolve({ at: null, version: 5 }))
    openSheet(reminderData(), actionsWith(save))
    expect(text(screen.getByRole('status'))).toContain('sin recordatorio')
    expect(screen.queryByRole('button', { name: 'Quitar recordatorio' })).toBeNull()
  })

  it('closes on Esc without saving and returns focus to the "⋯"', () => {
    const save = vi.fn<ReminderActions['save']>(() => Promise.resolve({ at: null, version: 5 }))
    const close = vi.fn()
    const trigger = openSheet(reminderData({ preset: 'pick' }), { save, close })

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    expect(close).toHaveBeenCalledTimes(1)
    expect(save).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('docks to a bottom sheet on a phone without losing the rows', () => {
    const original = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    try {
      const save = vi.fn<ReminderActions['save']>(() => Promise.resolve({ at: null, version: 5 }))
      openSheet(reminderData({ preset: 'tomorrow' }), actionsWith(save))
      const docked = document.querySelector('[data-layout="phone"]')
      expect(docked).not.toBeNull()
      expect(docked?.contains(screen.getByRole('dialog'))).toBe(true)
      expect(screen.getAllByRole('button', { name: /Recordarme/u })).toHaveLength(2)
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: original })
    }
  })
})

describe('F05 · integración con el puente', () => {
  /** The item detail the menu's item read returns. */
  const detail = {
    id: 'item-1',
    title: 'Confirmar cantidades con Eguisa',
    rowVersion: 4,
    state: 'PENDIENTE_CRITERIO',
    reminderAt: null,
    reminderConfirmed: false,
  } as unknown as FaberLoomBoardDetail

  it('opens the sheet from the card menu and saves through the Remote once', async () => {
    const expected = reminderPresetInstant('tomorrow', new Date(NOW))
    const boardSetReminder = vi.fn(async (_itemId: string, at: string | null, expectedVersion: number) => ({
      ok: true as const,
      value: { at, version: expectedVersion + 1, confirmed: true },
    }))

    /** The card menu and the sheet, wired as the Mesa wires them. */
    function Bridge(): ReactNode {
      const [data, setData] = useState<ReminderData | null>(null)
      const actions: CardMenuActions = {
        openPriority: vi.fn(),
        openAgent: vi.fn(),
        archive: vi.fn(),
        pauseRoutine: vi.fn(),
        remind: (preset) => { setData(reminderDataOf(detail, preset, new Date(NOW))) },
      }
      return (
        <>
          <SurfaceMenu label="Más acciones de la tarea" entries={cardMenuEntriesOf(t, null, actions)} />
          {data === null
            ? null
            : (
              <ReminderSheet
                t={t}
                data={data}
                actions={{
                  save: reminderSaveOf(boardSetReminder, data.itemId),
                  close: () => { setData(null) },
                }}
              />
            )}
        </>
      )
    }

    render(<Bridge />)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de la tarea' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Recordarme mañana 8:00/u }))

    // The first gesture opened the sheet with the date the row names.
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Fecha elegida')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => { expect(boardSetReminder).toHaveBeenCalledTimes(1) })
    // The write names the item, the preset instant, and the row version the sheet read.
    expect(boardSetReminder).toHaveBeenCalledWith('item-1', expected, 4)
    await waitFor(() => {
      expect(text(screen.getByRole('status'))).toContain('recordatorio guardado')
    })
  })

  it('closes the sheet with Esc and calls the Remote zero times', () => {
    const boardSetReminder = vi.fn(async () => ({
      ok: true as const, value: { at: null, version: 5, confirmed: true },
    }))

    /** The sheet over the item the menu already read. */
    function Bridge(): ReactNode {
      const [open, setOpen] = useState(true)
      return open
        ? (
          <ReminderSheet
            t={t}
            data={reminderDataOf(detail, 'pick')}
            actions={{
              save: reminderSaveOf(boardSetReminder, detail.id),
              close: () => { setOpen(false) },
            }}
          />
        )
        : null
    }

    render(<Bridge />)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(boardSetReminder).not.toHaveBeenCalled()
  })
})
