// @vitest-environment jsdom
/**
 * W3.3 · Ctrl+K · buscar y llegar (V3_06).
 *
 * The dialog opens from anywhere with `Ctrl+K`, closes with `Esc` and returns
 * focus to where it was, prints the five groups in order with the selected row
 * raised, and keeps a blocked row in place with its lock, chip, and reason. A
 * phrase is never queried before the surface attaches its authorized source;
 * Enter only navigates, and never approves or sends.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CtrlKHost, type CtrlKSource } from '../src/client/v3/ctrl-k.tsx'
import { es as locale, type FaberloomKey } from '../src/client/locales.ts'

afterEach(cleanup)

/** Interpolate one Spanish locale value, as the panel translator does. */
function t(key: FaberloomKey, params: Readonly<Record<string, string>> = {}): string {
  const raw = (locale as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/gu, (_match, name: string) => params[name] ?? `{${name}}`)
}

/** One row of a fixture page. */
function row(
  id: string,
  group: 'ACCIONES' | 'TAREAS' | 'ARCHIVOS' | 'SESIONES' | 'CONFIGURAR',
  title: string,
  where: string,
  blockedReason: string | null = null,
) {
  return { id, group, title, fragment: null, where, blockedReason }
}

/** A search answer with every group present, in presentation order. */
function page(query: string, rows: readonly ReturnType<typeof row>[]) {
  const groups = (['ACCIONES', 'TAREAS', 'ARCHIVOS', 'SESIONES', 'CONFIGURAR'] as const).map((group) => {
    const results = rows.filter(candidate => candidate.group === group)
    return { group, label: group, count: results.length, truncated: false, results }
  })
  return { query, groups }
}

/** The default fixture: one blocked action, one task, one mail, one file, one session, one Configurar row. */
const PROFORMA = page('proforma 7512', [
  row('action:1', 'ACCIONES', 'Aprobar la etapa 3 · PF 7512-2026', 'Abre el caso con Decidir'),
  row('action:2', 'ACCIONES', 'Pausar «Vigía de Bitácora»', 'Abre el control de la rutina', 'Se habilita al corregir la pausa'),
  row('task:1', 'TAREAS', 'Proforma PF 7512-2026 v2 · Distribuidora Pacífico', 'Mesa · Calzados Serra Alta'),
  row('mail:1', 'TAREAS', 'RE: OC 900412 CALZADOS SERRA ALTA', 'Correo · Lucía Prado · mar 24-nov'),
  row('file:1', 'ARCHIVOS', 'PF_7512-2026_v2.pdf', 'Calzados Serra Alta › Documentos'),
  row('session:1', 'SESIONES', '«Ya pediste esto otras veces.»', 'Frase en la conversación del espacio'),
  row('config:1', 'CONFIGURAR', 'Plantilla de proforma · Calzados Serra Alta', 'Configurar › Lo que sabe el espacio'),
])

/** One fake source that records every call it receives. */
function fakeSource(answer: ReturnType<typeof page> = PROFORMA) {
  const search = vi.fn(async (_phrase: string) => answer)
  const open = vi.fn(async (_id: string, _group: string) => ({
    status: 'OPENED' as const,
    control: 'P13',
    mode: 'control' as const,
    label: 'Abre el caso con Decidir',
    resourceId: 'item-1',
    spaceId: 'sp-own',
    reason: null as string | null,
    code: null as string | null,
  }))
  const recent = vi.fn(async () => [{ query: 'proforma 7512', at: '2026-11-28T10:49:00Z', count: 2 }])
  const source: CtrlKSource = { search, open, recent }
  return { source, search, open, recent }
}

/** Type one phrase into the dialog field. */
function type(value: string): void {
  fireEvent.change(screen.getByRole('combobox', { name: t('ctrlK.title') }), { target: { value } })
}

describe('Ctrl+K · opening and closing', () => {
  it('opens from anywhere with Ctrl+K and closes with Esc, returning focus where it was', async () => {
    const { source } = fakeSource()
    render(
      <div>
        <button type="button">Aprobar la etapa 3</button>
        <CtrlKHost source={source} onNavigate={vi.fn()} t={t} />
      </div>,
    )
    const opener = screen.getByRole('button', { name: 'Aprobar la etapa 3' })
    opener.focus()

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    const dialog = screen.getByRole('dialog', { name: t('ctrlK.title') })
    expect(dialog).toBeTruthy()
    expect(document.activeElement).toBe(within(dialog).getByRole('combobox', { name: t('ctrlK.title') }))

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('shows the footer with the promise that it never executes on its own', () => {
    const { source } = fakeSource()
    render(<CtrlKHost source={source} onNavigate={vi.fn()} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(screen.getByText(t('ctrlK.footer'))).toBeTruthy()
  })
})

describe('Ctrl+K · results', () => {
  it('prints the five groups in order with small labels and the selected row raised', async () => {
    const { source } = fakeSource()
    render(<CtrlKHost source={source} onNavigate={vi.fn()} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    type('proforma 7512')

    await waitFor(() => { expect(screen.getAllByRole('group')).toHaveLength(5) })
    const groups = screen.getAllByRole('group')
    expect(groups.map(group => group.getAttribute('data-group'))).toEqual([
      'ACCIONES', 'TAREAS', 'ARCHIVOS', 'SESIONES', 'CONFIGURAR',
    ])
    expect(within(groups[0] as HTMLElement).getByText(t('ctrlK.group.ACCIONES'))).toBeTruthy()
    expect(within(groups[1] as HTMLElement).getByText(t('ctrlK.group.TAREAS'))).toBeTruthy()

    const options = screen.getAllByRole('option')
    expect(options[0]?.getAttribute('aria-selected')).toBe('true')
    expect(options[1]?.getAttribute('aria-selected')).toBe('false')
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'End' })
    expect(screen.getAllByRole('option').at(-1)?.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Home' })
    expect(screen.getAllByRole('option')[0]?.getAttribute('aria-selected')).toBe('true')
  })

  it('keeps a blocked row in place with a lock, the blocked chip, and its reason', async () => {
    const { source, open } = fakeSource()
    render(<CtrlKHost source={source} onNavigate={vi.fn()} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    type('pausar')

    await waitFor(() => { expect(screen.getByText('Pausar «Vigía de Bitácora»', { exact: false })).toBeTruthy() })
    const groups = screen.getAllByRole('group')
    const actions = within(groups[0] as HTMLElement)
    // The blocked row keeps its place in the group instead of disappearing.
    expect(actions.getAllByRole('option')).toHaveLength(2)
    const blocked = actions.getByRole('option', { name: /Pausar/u })
    expect(blocked.getAttribute('aria-disabled')).toBe('true')
    // The locked row keeps its glyph and the lavender chip with its reason.
    expect(blocked.querySelector('[data-lock="true"]')).toBeTruthy()
    expect(within(blocked).getByText(t('ctrlK.blocked'))).toBeTruthy()
    expect(within(blocked).getByText('Se habilita al corregir la pausa')).toBeTruthy()

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    expect(open).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('opens a row with Enter and only navigates: the source carries no approve or send', async () => {
    const { source, open } = fakeSource()
    const navigate = vi.fn()
    render(<CtrlKHost source={source} onNavigate={navigate} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    type('proforma 7512')

    await waitFor(() => { expect(screen.getAllByRole('option')).toHaveLength(7) })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })

    await waitFor(() => { expect(navigate).toHaveBeenCalledTimes(1) })
    expect(open).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith('action:1', 'ACCIONES')
    expect(navigate).toHaveBeenCalledWith({
      control: 'P13', mode: 'control', label: 'Abre el caso con Decidir', resourceId: 'item-1', spaceId: 'sp-own',
    })
    // The dialog can only search, open, and read recents; no effect travels with it.
    expect(Object.keys(source).sort()).toEqual(['open', 'recent', 'search'])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('reports a revoked row instead of navigating', async () => {
    const { source } = fakeSource()
    const open = vi.fn(async () => ({
      status: 'REVOKED' as const, control: null, mode: null, label: null, resourceId: null, spaceId: null,
      reason: 'Ese espacio no está a tu alcance.', code: 'SEARCH_SPACE_FOREIGN',
    }))
    const navigate = vi.fn()
    render(<CtrlKHost source={{ ...source, open }} onNavigate={navigate} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    type('proforma 7512')

    await waitFor(() => { expect(screen.getAllByRole('option').length).toBeGreaterThan(0) })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })

    await waitFor(() => { expect(screen.getByRole('status')).toBeTruthy() })
    expect(screen.getByRole('status').textContent).toBe('Ese espacio no está a tu alcance.')
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('Ctrl+K · authority', () => {
  it('never queries a phrase until the surface attaches its authorized source', async () => {
    const { source, search } = fakeSource()
    const { rerender } = render(<CtrlKHost source={null} onNavigate={vi.fn()} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    type('proforma 7512')

    // No source, so nothing is queried and no row is invented locally.
    await waitFor(() => { expect(screen.getByText(t('ctrlK.loading'))).toBeTruthy() })
    expect(search).not.toHaveBeenCalled()
    expect(screen.queryAllByRole('option')).toHaveLength(0)

    rerender(<CtrlKHost source={source} onNavigate={vi.fn()} t={t} />)
    await waitFor(() => { expect(screen.getAllByRole('option').length).toBeGreaterThan(0) })
    // Exactly one query, for the phrase already typed: no replay, no second read.
    expect(search.mock.calls.map(call => call[0])).toEqual(['proforma 7512'])
  })

  it('shows only the recents the authority still answers, and drops rows on close', async () => {
    const { source, recent, search } = fakeSource()
    render(<CtrlKHost source={source} onNavigate={vi.fn()} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })

    await waitFor(() => { expect(screen.getByText('proforma 7512')).toBeTruthy() })
    expect(recent).toHaveBeenCalledTimes(1)
    // A phrase the authority filtered out is absent, not greyed.
    expect(screen.queryByText('proforma de otro espacio')).toBeNull()
    expect(search).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    // Reopening starts from the recents of the fresh read, with no stale rows.
    await waitFor(() => { expect(screen.queryAllByRole('group')).toHaveLength(1) })
    expect(screen.queryAllByRole('option')).toHaveLength(1)
  })

  it('replaces the previous answer so a row of another phrase never leaks through', async () => {
    const { source } = fakeSource()
    const search = vi.fn(async (phrase: string) => phrase === 'proforma 7512'
      ? page(phrase, [row('file:1', 'ARCHIVOS', 'PF_7512-2026_v2.pdf', 'Calzados Serra Alta › Documentos')])
      : page(phrase, []))
    render(<CtrlKHost source={{ ...source, search }} onNavigate={vi.fn()} t={t} />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    type('proforma 7512')
    await waitFor(() => { expect(screen.getByText('PF_7512-2026_v2.pdf')).toBeTruthy() })

    type('botas andina')
    await waitFor(() => { expect(screen.getByText(t('ctrlK.empty'))).toBeTruthy() })
    expect(screen.queryByText('PF_7512-2026_v2.pdf')).toBeNull()
  })
})
