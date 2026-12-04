// @vitest-environment jsdom
/**
 * W3.2 view and filter: one "Vista: …" button opens the 420 px popover with the
 * seven views, the checkbox and the three selects; choosing a view closes it and
 * returns focus to the button; changing a filter keeps it open; removing a
 * filter keeps the view and hands focus back to the open card; the record
 * survives a remount.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useRef, useState, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MesaFilterTags, MesaViewControl, type MesaViewOption } from '../src/client/mesa-view.tsx'
import {
  clearMesaFilter, mesaFilterIds, MESA_VIEW_DEFAULT, MESA_VIEW_HINTS, MESA_VIEW_LABELS, MESA_VIEWS,
  parseMesaView, readMesaView, writeMesaView, type MesaFilterId, type MesaViewState,
  type MesaViewStorage,
} from '../src/client/mesa-view-state.ts'
import { es as locale, type FaberloomKey } from '../src/client/locales.ts'

afterEach(cleanup)

/** Interpolate one Spanish locale value. */
function t(key: FaberloomKey, params: Readonly<Record<string, string>> = {}): string {
  const raw = (locale as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/gu, (_match, name: string) => params[name] ?? `{${name}}`)
}

/** The seven radio rows, with the grey hint the brief prints. */
const OPTIONS: readonly MesaViewOption[] = MESA_VIEWS.map(id => ({
  id,
  label: t(MESA_VIEW_LABELS[id]),
  ...MESA_VIEW_HINTS[id] === undefined ? {} : { hint: t(MESA_VIEW_HINTS[id] as FaberloomKey) },
}))

/** One in-memory storage, so the record round-trips without a browser. */
function memoryStorage(): MesaViewStorage {
  const entries = new Map<string, string>()
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, value) },
  }
}

/** Render the control over the three filters and report the calls. */
function Control({
  view = 'prioridad',
  onView = vi.fn(),
  onFilter = vi.fn(),
}: {
  readonly view?: MesaViewState['view']
  readonly onView?: (view: MesaViewState['view']) => void
  readonly onFilter?: (id: MesaFilterId, value: string) => void
}): ReactElement {
  const [includeResolved, setIncludeResolved] = useState(false)
  return (
    <MesaViewControl
      label={t('mesa.view.button', { view: t(MESA_VIEW_LABELS[view]) })}
      view={view}
      options={OPTIONS}
      onView={onView}
      includeResolved={includeResolved}
      includeLabel={t('mesa.view.includeResolved')}
      onIncludeResolved={setIncludeResolved}
      groupLabel={t('mesa.view.group')}
      filtersLabel={t('mesa.view.filters')}
      fields={[
        {
          id: 'space',
          label: t('mesa.space'),
          value: '',
          options: [{ value: '', label: t('mesa.allSpaces') }, { value: 'space-1', label: 'Calzados Serra Alta' }],
          onChange: (value) => { onFilter('space', value) },
        },
        {
          id: 'account',
          label: t('mesa.account'),
          value: '',
          options: [{ value: '', label: t('mesa.filter.accountAll') }],
          onChange: (value) => { onFilter('account', value) },
        },
        {
          id: 'severity',
          label: t('mesa.severity'),
          value: '',
          options: [{ value: '', label: t('mesa.allSeverities') }],
          onChange: (value) => { onFilter('severity', value) },
        },
      ]}
    />
  )
}

describe('Vista control · V3_08', () => {
  it('is one button that opens the seven named views with their hints, the checkbox and the three selects', () => {
    render(<Control />)
    const trigger = screen.getByRole('button', { name: t('mesa.view.button', { view: 'Por prioridad' }) })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const popover = screen.getByRole('dialog', { name: t('mesa.view.button', { view: 'Por prioridad' }) })
    const radios = within(popover).getAllByRole('radio')
    expect(radios.map(radio => (radio as HTMLInputElement).value)).toEqual([
      'foco', 'prioridad', 'espacio', 'kanban', 'lista', 'revisar', 'archivados',
    ])
    expect((radios[1] as HTMLInputElement).checked).toBe(true)
    expect(within(popover).getByText('la de siempre')).toBeTruthy()
    expect(within(popover).getByText('arrastrar cambia la severidad')).toBeTruthy()
    expect(within(popover).getByRole('checkbox', { name: t('mesa.view.includeResolved') })).toBeTruthy()
    const selects = within(popover).getAllByRole('combobox')
    expect(selects.map(select => select.getAttribute('aria-label'))).toEqual([
      t('mesa.space'), t('mesa.account'), t('mesa.severity'),
    ])
    expect(within(popover).getByText(t('mesa.view.group'))).toBeTruthy()
    expect(within(popover).getByText(t('mesa.view.filters'))).toBeTruthy()
  })

  it('applies a view in two gestures, closes, and returns focus to the button', () => {
    const onView = vi.fn()
    render(<Control onView={onView} />)
    const trigger = screen.getByRole('button', { name: t('mesa.view.button', { view: 'Por prioridad' }) })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('radio', { name: /Foco/u }))
    expect(onView).toHaveBeenCalledWith('foco')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('keeps the popover open while a filter changes', () => {
    const onFilter = vi.fn()
    render(<Control onFilter={onFilter} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.view.button', { view: 'Por prioridad' }) }))
    const select = screen.getByRole('combobox', { name: t('mesa.space') })
    fireEvent.change(select, { target: { value: 'space-1' } })
    expect(onFilter).toHaveBeenCalledWith('space', 'space-1')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('closes on Escape and returns focus to the button', () => {
    render(<Control />)
    const trigger = screen.getByRole('button', { name: t('mesa.view.button', { view: 'Por prioridad' }) })
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})

describe('view and filter record', () => {
  it('persists the view and every filter across a remount', () => {
    const storage = memoryStorage()
    const chosen: MesaViewState = { view: 'kanban', includeResolved: true, space: 'space-1', account: 'UMMIE', severity: 'HIGH', unclassified: false, overdue: false }
    writeMesaView(storage, chosen)
    expect(readMesaView(storage)).toEqual(chosen)
    expect(readMesaView(memoryStorage())).toEqual(MESA_VIEW_DEFAULT)
  })

  it('falls back field by field, never failing the screen', () => {
    expect(parseMesaView('not json')).toEqual(MESA_VIEW_DEFAULT)
    expect(parseMesaView(JSON.stringify({ view: 'nope', includeResolved: 'yes', space: 4 }))).toEqual(MESA_VIEW_DEFAULT)
    expect(parseMesaView(JSON.stringify({ view: 'lista', includeResolved: true })).view).toBe('lista')
  })

  it('keeps the view and the other filters when one filter is cleared', () => {
    const before: MesaViewState = { view: 'foco', includeResolved: false, space: 'space-1', account: 'UMMIE', severity: 'HIGH', unclassified: false, overdue: false }
    expect(clearMesaFilter(before, 'space')).toEqual({
      view: 'foco', includeResolved: false, space: '', account: 'UMMIE', severity: 'HIGH', unclassified: false, overdue: false,
    })
    expect(mesaFilterIds(before)).toEqual(['space', 'account', 'severity'])
    expect(mesaFilterIds(clearMesaFilter(before, 'space'))).toEqual(['account', 'severity'])
  })

  it('carries the scope chips as filters and clears each one', () => {
    const state: MesaViewState = { ...MESA_VIEW_DEFAULT, unclassified: true, overdue: true }
    expect(mesaFilterIds(state)).toEqual(['unclassified', 'overdue'])
    expect(clearMesaFilter(state, 'unclassified')).toMatchObject({ unclassified: false, overdue: true })
    expect(clearMesaFilter(state, 'overdue')).toMatchObject({ unclassified: true, overdue: false })
    expect(readMesaView({ getItem: () => JSON.stringify(state), setItem: () => undefined })).toEqual(state)
  })
})

/** The tags beside the button, and the card the removed filter hands focus to. */
function FilterTags({ initial }: { readonly initial: MesaViewState }): ReactElement {
  const [state, setState] = useState(initial)
  const cardRef = useRef<HTMLButtonElement>(null)
  const tags = mesaFilterIds(state).map((id) => {
    const label = id === 'space' ? 'Calzados Serra Alta' : id === 'account' ? state.account : t('mesa.severity')
    return { id, label, removeLabel: t('mesa.view.remove', { filter: label }) }
  })
  return (
    <div>
      <MesaFilterTags
        tags={tags}
        onRemove={(id) => {
          setState(current => clearMesaFilter(current, id))
          cardRef.current?.focus()
        }}
      />
      <button ref={cardRef} type="button" aria-current="true">{'PF 7512-2026 v2'}</button>
      <output data-testid="view">{state.view}</output>
    </div>
  )
}

describe('removing a filter', () => {
  it('keeps the view, clears one filter and returns focus to the open card', () => {
    const initial: MesaViewState = { view: 'foco', includeResolved: false, space: 'space-1', account: 'UMMIE', severity: '', unclassified: false, overdue: false }
    render(<FilterTags initial={initial} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.view.remove', { filter: 'Calzados Serra Alta' }) }))
    expect(screen.getByTestId('view').textContent).toBe('foco')
    expect(screen.queryByRole('button', { name: t('mesa.view.remove', { filter: 'Calzados Serra Alta' }) })).toBeNull()
    expect(screen.getByRole('button', { name: t('mesa.view.remove', { filter: 'UMMIE' }) })).toBeTruthy()
    expect(document.activeElement?.textContent).toBe('PF 7512-2026 v2')
  })

  it('removing the last filter keeps the view and still lands on the card', () => {
    const initial: MesaViewState = { view: 'prioridad', includeResolved: false, space: 'space-1', account: '', severity: '', unclassified: false, overdue: false }
    render(<FilterTags initial={initial} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.view.remove', { filter: 'Calzados Serra Alta' }) }))
    expect(screen.getByTestId('view').textContent).toBe('prioridad')
    expect(screen.queryAllByRole('button')).toHaveLength(1)
    expect(document.activeElement?.textContent).toBe('PF 7512-2026 v2')
  })
})
