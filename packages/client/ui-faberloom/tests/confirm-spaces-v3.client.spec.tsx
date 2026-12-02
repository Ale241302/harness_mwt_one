// @vitest-environment jsdom
/**
 * F18 · Confirmar espacios. Applying is per row and never a global boolean: the
 * Marluvas row that lands on a Tecmater space keeps its place with the lock, the
 * chip and its reason and is left out of the batch; every sent row shows its own
 * result, including the ones whose answer never arrived; a list with no
 * unassigned orders draws no button.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  FaberLoomNoticeBanner, FaberLoomSpaceBatchResult, FaberLoomSpaceLessProjection,
} from '@deepseek-ai/dsh-faberloom-view/types'
import {
  ConfirmSpaces, spaceConflictOf,
} from '../src/client/v3/confirm-spaces.tsx'
import type {
  ConfirmCopy, ConfirmSpaceDestination, ConfirmSpaceResult, ConfirmSpaceRow, ConfirmSpacesActions,
} from '../src/client/v3/confirm-spaces.tsx'
import { V3NoticeBanners } from '../src/client/v3/notice-banners.tsx'
import type { NoticeBannerLabels } from '../src/client/v3/notice-banners.tsx'
import { confirmSpaceDestinationsOf, confirmSpaceRowsOf, spaceBatchApplyOf } from '../src/client/w36-wiring.ts'
import { es } from '../src/client/locales.ts'

afterEach(cleanup)

/** Localize one key the way the screen seat does. */
const t: ConfirmCopy = (key, params = {}) => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match: string, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

const DESTINATIONS: readonly ConfirmSpaceDestination[] = [
  { id: 'sp-marluvas', title: 'Marluvas', signals: ['marluvas'] },
  { id: 'sp-tecmater', title: 'Tecmater', signals: ['tecmater'] },
  { id: 'sp-paso-firme', title: 'Paso Firme', signals: [] },
]

/** Ten orders without a Space; the third one carries Marluvas and lands on Tecmater. */
function tenRows(): readonly ConfirmSpaceRow[] {
  return Array.from({ length: 10 }, (_value, index) => {
    const n = index + 1
    return {
      id: `r${String(n)}`,
      title: `Pedido ${String(n)}`,
      signal: 'marluvas',
      proposedSpaceId: n === 3 ? 'sp-tecmater' : 'sp-marluvas',
      rowVersion: n,
    }
  })
}

/** What the caller answers after applying. */
function answersFor(requests: readonly { readonly id: string }[]): readonly ConfirmSpaceResult[] {
  const answers: ConfirmSpaceResult[] = []
  for (const request of requests) {
    if (request.id === 'r4') {
      answers.push({ id: 'r4', status: 'blocked', block: { code: 'ITEM_SUSPENDED', reason: 'El pedido está suspendido.' }, rowVersion: null })
      continue
    }
    if (request.id === 'r6') {
      answers.push({ id: 'r6', status: 'stale', block: null, rowVersion: null })
      continue
    }
    // r5 never answers: it stays "por verificar".
    if (request.id === 'r5') continue
    answers.push({ id: request.id, status: 'applied', block: null, rowVersion: 9 })
  }
  return answers
}

/** The actions with the batch stubbed for inspection. */
function actionsWith(
  apply: ConfirmSpacesActions['apply'] = () => Promise.resolve([]),
): ConfirmSpacesActions {
  return { apply, close: vi.fn() }
}

/** Render the list over the ten rows. */
function mount(actions: ConfirmSpacesActions = actionsWith()): void {
  render(<ConfirmSpaces t={t} rows={tenRows()} destinations={DESTINATIONS} actions={actions} />)
}

describe('F18 · confirmar espacios', () => {
  it('draws every row with its signal in monospace and counts the contradictions', () => {
    mount()
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    expect(screen.getByText('10 sin espacio')).toBeTruthy()
    expect(screen.getByText('Contradicciones: 1 con señales de tecmater')).toBeTruthy()
    expect(screen.getAllByText('marluvas')[0]?.tagName).toBe('CODE')
  })

  it('keeps the contradicting row with its lock and reason and leaves it out of the batch', async () => {
    const apply = vi.fn<ConfirmSpacesActions['apply']>(() => Promise.resolve([]))
    mount(actionsWith(apply))

    const conflictRow = screen.getByText('Pedido 3').closest('li')
    expect(conflictRow).not.toBeNull()
    const scope = within(conflictRow as HTMLElement)
    expect(scope.getByText('revisión específica')).toBeTruthy()
    expect(scope.getByText('Bloqueado')).toBeTruthy()
    expect(scope.getByText('señal marluvas contra un espacio que sirve tecmater')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar 9 filas' }))
    await waitFor(() => { expect(apply).toHaveBeenCalledTimes(1) })
    const requests = apply.mock.calls[0]?.[0] ?? []
    expect(requests).toHaveLength(9)
    expect(requests.map(request => request.id)).not.toContain('r3')
  })

  it('shows one result per row: applied, blocked, stale and por verificar', async () => {
    const apply = vi.fn<ConfirmSpacesActions['apply']>(requests => Promise.resolve(answersFor(requests)))
    mount(actionsWith(apply))

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar 9 filas' }))
    await waitFor(() => { expect(apply).toHaveBeenCalledTimes(1) })

    expect(within(screen.getByText('Pedido 1').closest('li') as HTMLElement).getByText('aplicado')).toBeTruthy()
    expect(within(screen.getByText('Pedido 4').closest('li') as HTMLElement).getByText('bloqueado')).toBeTruthy()
    expect(within(screen.getByText('Pedido 6').closest('li') as HTMLElement).getByText('cambió desde que lo leíste')).toBeTruthy()
    expect(within(screen.getByText('Pedido 5').closest('li') as HTMLElement).getByText('por verificar')).toBeTruthy()
  })

  it('sends the destination chosen for one row and nothing else', async () => {
    const apply = vi.fn<ConfirmSpacesActions['apply']>(() => Promise.resolve([]))
    mount(actionsWith(apply))

    const second = within(screen.getByText('Pedido 2').closest('li') as HTMLElement)
    fireEvent.change(second.getByRole('combobox'), { target: { value: 'sp-paso-firme' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar 9 filas' }))
    await waitFor(() => { expect(apply).toHaveBeenCalledTimes(1) })
    expect(apply.mock.calls[0]?.[0]).toContainEqual({ id: 'r2', spaceId: 'sp-paso-firme', expectedVersion: 2 })
  })

  it('excludes the focused row with E and stops counting it', () => {
    mount()
    const row = screen.getByText('Pedido 2').closest('li') as HTMLElement
    row.focus()
    fireEvent.keyDown(row, { key: 'E' })
    expect(within(row).getByRole('button', { name: 'Incluir' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Aplicar 8 filas' })).toBeTruthy()
  })

  it('leaves the rows without an answer when the batch itself fails', async () => {
    const apply = vi.fn<ConfirmSpacesActions['apply']>(() => Promise.reject(new Error('SIN_CONEXION')))
    mount(actionsWith(apply))

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar 9 filas' }))
    await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('SIN_CONEXION') })
    expect(within(screen.getByText('Pedido 1').closest('li') as HTMLElement).queryByText('por verificar')).toBeNull()
    expect(screen.getByRole('button', { name: 'Aplicar 9 filas' })).toBeTruthy()
  })

  it('closes on Esc without applying anything', () => {
    const apply = vi.fn<ConfirmSpacesActions['apply']>(() => Promise.resolve([]))
    const actions = actionsWith(apply)
    mount(actions)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(actions.close).toHaveBeenCalledTimes(1)
    expect(apply).not.toHaveBeenCalled()
  })

  it('says no hay pedidos sin espacio without drawing a button', () => {
    render(<ConfirmSpaces t={t} rows={[]} destinations={DESTINATIONS} actions={actionsWith()} />)
    expect(screen.getByText('no hay pedidos sin espacio')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Aplicar/u })).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('reads a space that declares no client as compatible', () => {
    expect(spaceConflictOf('marluvas', { id: 's', title: 'Paso Firme', signals: [] })).toBeNull()
    expect(spaceConflictOf(null, { id: 's', title: 'Marluvas', signals: ['marluvas'] })).toBeNull()
    expect(spaceConflictOf('marluvas', { id: 's', title: 'Tecmater', signals: ['tecmater'] })).toEqual({
      signal: 'marluvas',
      served: ['tecmater'],
    })
  })

  it('docks to a bottom sheet on a phone with its summary first', () => {
    const original = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    try {
      mount()
      expect(document.querySelector('[data-layout="phone"]')).not.toBeNull()
      const summary = document.querySelector('[data-zone="summary"]')
      const list = screen.getByRole('list')
      expect(summary?.compareDocumentPosition(list as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: original })
    }
  })
})

describe('F18 · integración con el puente', () => {
  /** The three space-less rows and the two Spaces the notice's list receives. */
  const projection: FaberLoomSpaceLessProjection = {
    rows: [
      { id: 'r1', title: 'Pedido 1', signal: 'marluvas', rowVersion: 3 },
      { id: 'r2', title: 'Pedido 2', signal: 'marluvas', rowVersion: 5 },
      { id: 'r3', title: 'Pedido 3', signal: 'marluvas', rowVersion: 7 },
    ],
    destinations: [
      { id: 'sp-marluvas', title: 'Marluvas', signals: ['marluvas'] },
      { id: 'sp-tecmater', title: 'Tecmater', signals: ['tecmater'] },
    ],
  }

  /** The banner the Host projects for the "sin espacio" notice. */
  const noSpaceBanner: FaberLoomNoticeBanner = {
    state: 'no-space',
    icon: 'neutral',
    text: '212 sin espacio',
    where: 'Mesa · pedidos',
    actions: [{
      id: 'confirm-spaces',
      label: 'Confirmar espacios',
      filled: false,
      blocked: null,
      destination: { kind: 'navigate', to: 'mesa' },
    }],
  }

  /** The strip's words, as the panel supplies them. */
  const labels: NoticeBannerLabels = {
    grave: 'grave',
    verify: 'por verificar',
    amber: 'ámbar',
    blocked: 'Bloqueado',
    strip: 'Avisos abiertos',
  }

  it('opens the list from the notice and applies only the rows without a contradiction', async () => {
    const batch: FaberLoomSpaceBatchResult = {
      rows: [
        { id: 'r1', spaceId: 'sp-marluvas', status: 'applied', block: null, rowVersion: 4 },
        {
          id: 'r2',
          spaceId: 'sp-marluvas',
          status: 'blocked',
          block: { code: 'ITEM_SUSPENDED', lock: true, reason: 'El pedido está suspendido; no se asigna a un espacio.' },
          rowVersion: null,
        },
      ],
      applied: 1,
      conflicted: 0,
      blocked: 1,
      stale: 0,
    }
    const boardAssignWorkspaceBatch = vi.fn(async () => ({ ok: true as const, value: batch }))

    /** The notice strip and the list, wired as the Mesa wires them. */
    function Bridge(): ReactNode {
      const [open, setOpen] = useState(false)
      return (
        <>
          <V3NoticeBanners
            banners={[noSpaceBanner]}
            labels={labels}
            onChoose={(_banner, action) => {
              // The one action the space-less notice carries opens the list.
              if (action.id === 'confirm-spaces') setOpen(true)
            }}
          />
          {open
            ? (
              <ConfirmSpaces
                t={t}
                rows={confirmSpaceRowsOf(projection)}
                destinations={confirmSpaceDestinationsOf(projection)}
                actions={{
                  apply: spaceBatchApplyOf(boardAssignWorkspaceBatch),
                  close: () => { setOpen(false) },
                }}
              />
            )
            : null}
        </>
      )
    }

    render(<Bridge />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar espacios' }))

    // The list holds the real rows and their signals, not a count.
    expect(screen.getByText('3 sin espacio')).toBeTruthy()
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getAllByRole('listitem')).toHaveLength(3)
    expect(dialog.getAllByText('marluvas')[0]?.tagName).toBe('CODE')

    // Two rows join a compatible Space; the third is sent to Tecmater and stays locked.
    const rowOf = (title: string): HTMLElement => screen.getByText(title).closest('li') as HTMLElement
    fireEvent.change(within(rowOf('Pedido 1')).getByRole('combobox'), { target: { value: 'sp-marluvas' } })
    fireEvent.change(within(rowOf('Pedido 2')).getByRole('combobox'), { target: { value: 'sp-marluvas' } })
    fireEvent.change(within(rowOf('Pedido 3')).getByRole('combobox'), { target: { value: 'sp-tecmater' } })
    expect(within(rowOf('Pedido 3')).getByText('revisión específica')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar 2 filas' }))
    await waitFor(() => { expect(boardAssignWorkspaceBatch).toHaveBeenCalledTimes(1) })
    // The contradictory row never left the panel, and the batch names only the two versions read.
    expect(boardAssignWorkspaceBatch).toHaveBeenCalledWith([
      { id: 'r1', spaceId: 'sp-marluvas', expectedVersion: 3 },
      { id: 'r2', spaceId: 'sp-marluvas', expectedVersion: 5 },
    ])

    // Each sent row shows the result the board returned for it.
    expect(await within(rowOf('Pedido 1')).findByText('aplicado')).toBeTruthy()
    expect(within(rowOf('Pedido 2')).getByText('bloqueado')).toBeTruthy()
    expect(within(rowOf('Pedido 3')).queryByText('aplicado')).toBeNull()
  })

  it('keeps every row unverified when the batch itself fails', async () => {
    const boardAssignWorkspaceBatch = vi.fn(async () => ({
      ok: false as const,
      error: { code: 'NO_ACCESS', message: 'faberloom: NO_ACCESS — sin conexión con el tablero' },
    }))

    /** The list over two rows, the first already carrying a destination. */
    function Bridge(): ReactNode {
      return (
        <ConfirmSpaces
          t={t}
          rows={[
            { id: 'r1', title: 'Pedido 1', signal: 'marluvas', proposedSpaceId: 'sp-marluvas', rowVersion: 3 },
            { id: 'r2', title: 'Pedido 2', signal: 'marluvas', proposedSpaceId: null, rowVersion: 5 },
          ]}
          destinations={confirmSpaceDestinationsOf(projection)}
          actions={{
            apply: spaceBatchApplyOf(boardAssignWorkspaceBatch),
            close: vi.fn(),
          }}
        />
      )
    }

    render(<Bridge />)
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar 1 fila' }))
    await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('NO_ACCESS') })
    // No row claims an answer the batch never gave.
    expect(screen.queryByText('aplicado')).toBeNull()
    expect(screen.getByRole('button', { name: 'Aplicar 1 fila' })).toBeTruthy()
  })
})
