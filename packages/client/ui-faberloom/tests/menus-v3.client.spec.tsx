// @vitest-environment jsdom
/**
 * The W3.2 menus: the card, mail row, thread and Space menus carry the rows the
 * V3 briefs name that this build can run, in their order, with their click
 * counts. A row the build cannot run is not advertised; a row the item itself
 * blocks (a mail already in the trash) keeps its place with a lock and a visible
 * reason. The row menu appears from hover, long press and keyboard with no fixed
 * control beside it, two gestures reach an action, and Escape returns focus to
 * the opener.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SurfaceMenu, type SurfaceMenuEntry, type SurfaceMenuRow } from '../src/client/surface-menu.tsx'
import {
  cardMenuEntriesOf, mailRowMenuEntriesOf, spaceMenuEntriesOf, threadHeaderMenuEntriesOf,
  type CardMenuActions, type MailMenuActions, type SpaceMenuActions, type ThreadMenuActions,
} from '../src/client/panels.tsx'
import { es as locale, type FaberloomKey } from '../src/client/locales.ts'

afterEach(cleanup)

/** Interpolate one Spanish locale value, as the panel translator does. */
function t(key: FaberloomKey, params: Readonly<Record<string, string>> = {}): string {
  const raw = (locale as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/gu, (_match, name: string) => params[name] ?? `{${name}}`)
}

/** Narrow entries to the selectable rows. */
function rowsOf(entries: readonly SurfaceMenuEntry[]): readonly SurfaceMenuRow[] {
  return entries.filter((entry): entry is SurfaceMenuRow => entry.kind === undefined || entry.kind === 'row')
}

/** Every card action, each one a spy. */
function cardActions(): CardMenuActions {
  return {
    openPriority: vi.fn(),
    openAgent: vi.fn(),
    archive: vi.fn(),
    pauseRoutine: vi.fn(),
    remind: vi.fn(),
    toRoutine: vi.fn(),
  }
}

/** Every mail row action, each one a spy. */
function mailActions(): MailMenuActions {
  return {
    markRead: vi.fn(),
    assign: vi.fn(),
    createTask: vi.fn(),
    createSpace: vi.fn(),
    toRoutine: vi.fn(),
    moveFolder: vi.fn(),
    forward: vi.fn(),
    trash: vi.fn(),
  }
}

/** Both Space header actions. */
function spaceActions(): SpaceMenuActions {
  return { chat: vi.fn(), configure: vi.fn() }
}

/** Both usable thread actions. */
function threadActions(): ThreadMenuActions {
  return { forward: vi.fn(), assignSpace: vi.fn(), createTask: vi.fn(), toRoutine: vi.fn() }
}

/** A mail row as the Correo pane draws it: one body button and the menu slot. */
function MailRow(
  { entries, openSignal }: {
    readonly entries: readonly SurfaceMenuEntry[]
    readonly openSignal?: number
  },
): ReactElement {
  return (
    <ul>
      <li data-testid="mail-row">
        <button type="button">Rafael Moura · RES: RECLAMO DEL CALZADO C-48 - lote NF 004821</button>
        <span>
          <SurfaceMenu
            label={t('mail.row.more')}
            entries={entries}
            note={t('mail.row.note')}
            revealed={false}
            {...openSignal === undefined ? {} : { openSignal }}
          />
        </span>
      </li>
    </ul>
  )
}

describe('card menu · V3_01', () => {
  it('keeps the rows this build can run, in order, with their click counts and two dividers', () => {
    const entries = cardMenuEntriesOf(t, null, cardActions())
    expect(rowsOf(entries).map(row => row.label)).toEqual([
      'Recordarme mañana 8:00',
      'Recordarme en 3 días',
      'Elegir fecha y hora…',
      'Prioridad ›',
      'Reasignar agente ›',
      'Archivar',
      'Convertir en rutina',
    ])
    expect(rowsOf(entries).map(row => row.count)).toEqual([
      2, 2, '4–5', 2, 2, 2, 2,
    ])
    expect(entries.filter(entry => entry.kind === 'divider')).toHaveLength(2)
    // The dividers sit after the reminders and after the reassignment rows.
    expect(entries[3]?.kind).toBe('divider')
    expect(entries[6]?.kind).toBe('divider')
  })

  it('offers no row it cannot run: a working menu is not the roadmap', () => {
    const entries = cardMenuEntriesOf(t, 'routine-1', cardActions())
    const rows = rowsOf(entries)
    expect(rows.every(row => row.blockedReason === undefined)).toBe(true)
    expect(rows.map(row => row.label)).toContain('Pausar la rutina que la creó')
    // The build gaps (move/ask another space, save from the card, write a rule)
    // are not advertised until their capability exists.
    const labels = rows.map(row => row.label)
    for (const absent of ['Mover a otro espacio…', 'Guardar sin aprobar', 'Recordar como regla…', 'Pedir a otro espacio…']) {
      expect(labels).not.toContain(absent)
    }
  })

  it('hides the pause row when the item does not name its routine', () => {
    const labels = rowsOf(cardMenuEntriesOf(t, null, cardActions())).map(row => row.label)
    expect(labels).not.toContain('Pausar la rutina que la creó')
  })

  it('reaches Archivar in two gestures and closes the menu', () => {
    const actions = cardActions()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={cardMenuEntriesOf(t, null, actions)} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Archivar/u }))
    expect(actions.archive).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('reaches the same action from the keyboard', () => {
    const actions = cardActions()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={cardMenuEntriesOf(t, 'routine-1', actions)} />)
    fireEvent.keyDown(screen.getByRole('button', { name: t('mesa.card.more') }), { key: 'ArrowDown' })
    const menu = screen.getByRole('menu')
    fireEvent.keyDown(menu, { key: 'End' })
    fireEvent.keyDown(menu, { key: 'Home' })
    // Walk to "Pausar la rutina que la creó" (the seventh selectable row).
    for (let step = 0; step < 6; step += 1) fireEvent.keyDown(menu, { key: 'ArrowDown' })
    fireEvent.keyDown(menu, { key: 'Enter' })
    expect(actions.pauseRoutine).toHaveBeenCalledWith('routine-1')
    expect(actions.archive).not.toHaveBeenCalled()
  })

  it('turns the item into a routine from the card', () => {
    const actions = cardActions()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={cardMenuEntriesOf(t, null, actions)} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') }))
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(t('mesa.card.toRoutine'), 'u') }))
    expect(actions.toRoutine).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('names every row: no empty label and no duplicate id', () => {
    const entries = cardMenuEntriesOf(t, null, cardActions())
    expect(rowsOf(entries).every(row => row.label.trim().length > 0)).toBe(true)
    expect(new Set(entries.map(entry => entry.id)).size).toBe(entries.length)
  })
})

describe('mail row menu · V3_03', () => {
  const entries = (): readonly SurfaceMenuEntry[] => mailRowMenuEntriesOf(
    t,
    { space: { id: 'space-1', title: 'Calzados Serra Alta' }, canMoveFolder: true, alreadyInTrash: false },
    mailActions(),
  )

  it('keeps the eight named rows, the divider and the muted D6 note', () => {
    const built = entries()
    expect(rowsOf(built).map(row => row.label)).toEqual([
      'Marcar como leído',
      'Asignar a Calzados Serra Alta (sugerido)',
      'Crear tarea…',
      'Crear o vincular espacio…',
      'Convertir en rutina',
      'Mover a carpeta…',
      'Reenviar…',
      'Papelera',
    ])
    expect(rowsOf(built).map(row => row.count)).toEqual([2, 2, 3, 3, 2, 3, '2 + aprobar', 2])
    expect(built.filter(entry => entry.kind === 'divider')).toHaveLength(1)
    expect(built[7]?.kind).toBe('divider')

    render(<MailRow entries={built} />)
    fireEvent.click(screen.getByRole('button', { name: t('mail.row.more') }))
    expect(screen.getByText(t('mail.row.note'))).toBeTruthy()
    expect(screen.getAllByRole('menuitem')).toHaveLength(8)
    expect(screen.getAllByRole('separator')).toHaveLength(1)
  })

  it('carries no fixed action control besides the ⋯ trigger', () => {
    render(<MailRow entries={entries()} />)
    const row = screen.getByTestId('mail-row')
    const controls = within(row).getAllByRole('button')
    expect(controls).toHaveLength(2)
    // The body button and the one trigger; the rows live inside the popover.
    expect(controls[1]?.getAttribute('aria-haspopup')).toBe('menu')
    expect(controls[1]?.getAttribute('aria-label')).toBe(t('mail.row.more'))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
  })

  it('opens from the long press signal, the pointer and the keyboard', () => {
    const { rerender } = render(<MailRow entries={entries()} />)
    // Long press: the row hands the menu the signal a 450 ms press raises.
    rerender(<MailRow entries={entries()} openSignal={1} />)
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    // Pointer: the trigger stays in the tab order while the row hides it.
    fireEvent.click(screen.getByRole('button', { name: t('mail.row.more') }))
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    // Keyboard: ArrowDown on the trigger opens the menu on its first row.
    const trigger = screen.getByRole('button', { name: t('mail.row.more') })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(document.activeElement).toBe(trigger)
  })

  it('blocks the Space row when no Space matches, with its visible reason', () => {
    const built = mailRowMenuEntriesOf(
      t,
      { space: null, canMoveFolder: false, alreadyInTrash: true },
      mailActions(),
    )
    const rows = rowsOf(built)
    expect(rows[1]?.label).toBe(t('mail.row.assignNone'))
    expect(rows[1]?.blockedReason).toBe(t('mail.row.why.noSpace'))
    expect(rows[5]?.blockedReason).toBe(t('mail.row.why.noFolder'))
    expect(rows[7]?.blockedReason).toBe(t('mail.row.why.inTrash'))
  })
})

describe('thread header menu · V3_03', () => {
  it('keeps the five named rows and blocks Traducir todo with its reason', () => {
    const built = threadHeaderMenuEntriesOf(t, threadActions())
    expect(rowsOf(built).map(row => row.label)).toEqual([
      'Reenviar',
      'Asignar a espacio',
      'Crear tarea',
      'Convertir en rutina',
      'Traducir todo',
    ])
    expect(built.some(entry => entry.kind === 'divider')).toBe(false)
    expect(rowsOf(built)[4]?.blockedReason).toBe(t('mail.thread.why.translate'))
  })
})

describe('Space header menu · V3_04', () => {
  it('keeps the five named rows and the divider, and runs Conversar aquí', () => {
    const actions = spaceActions()
    const built = spaceMenuEntriesOf(t, actions)
    expect(rowsOf(built).map(row => row.label)).toEqual([
      'Conversar aquí',
      'Nueva tarea en este espacio',
      'Recordar como regla…',
      'Configurar este espacio',
      'Archivar espacio…',
    ])
    expect(rowsOf(built).map(row => row.count)).toEqual([2, 2, 3, 2, 3])
    expect(built.filter(entry => entry.kind === 'divider')).toHaveLength(1)
    expect(rowsOf(built)[4]?.blockedReason).toBe(t('spaces.menu.why.archive'))

    render(<SurfaceMenu label={t('spaces.menu.more')} entries={built} />)
    fireEvent.click(screen.getByRole('button', { name: t('spaces.menu.more') }))
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(t('spaces.menu.chat'), 'u') }))
    expect(actions.chat).toHaveBeenCalledTimes(1)
  })
})

describe('focus and keyboard', () => {
  it('closes on Escape and returns focus to the opener', () => {
    render(<SurfaceMenu label={t('spaces.menu.more')} entries={spaceMenuEntriesOf(t, spaceActions())} />)
    const trigger = screen.getByRole('button', { name: t('spaces.menu.more') })
    fireEvent.click(trigger)
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('walks rows with Home, End and the arrows, and activates with Space', () => {
    const actions = spaceActions()
    render(<SurfaceMenu label={t('spaces.menu.more')} entries={spaceMenuEntriesOf(t, actions)} />)
    const trigger = screen.getByRole('button', { name: t('spaces.menu.more') })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const menu = screen.getByRole('menu')
    const rows = screen.getAllByRole('menuitem')
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(menu, { key: 'End' })
    expect(document.activeElement).toBe(rows[4])
    fireEvent.keyDown(menu, { key: 'Home' })
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[1])
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(menu, { key: ' ' })
    expect(actions.chat).toHaveBeenCalledTimes(1)
    // The row unmounts with the popover: the opener keeps the focus.
    expect(document.activeElement).toBe(trigger)
  })

  it('returns focus to the opener when Tab leaves the menu', () => {
    render(<SurfaceMenu label={t('spaces.menu.more')} entries={spaceMenuEntriesOf(t, spaceActions())} />)
    const trigger = screen.getByRole('button', { name: t('spaces.menu.more') })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})
