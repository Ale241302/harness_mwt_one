// @vitest-environment jsdom
/**
 * W3.2 queue volume: the rail renders one block of 60 cards, appends another
 * block per request, prints the whole pending count, and never builds 2104
 * cards at once. Cards keep the nested-button rule: the body and the menu
 * trigger are siblings, and one filled action belongs to the card body.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MesaQueue, MesaQueueSkeleton } from '../src/client/mesa-queue.tsx'

afterEach(cleanup)

/** One pending item, with only the fields the rail reads. */
interface Row {
  readonly id: string
  readonly title: string
}

/** 2104 pending items, the volume CA-22 names. */
const ROWS: readonly Row[] = Array.from({ length: 2104 }, (_value, index) => ({
  id: `item-${String(index + 1)}`,
  title: `Pedido ${String(index + 1)}`,
}))

/** The rail as the Mesa drives it: a block size the reader grows. */
function Rail({
  rows = ROWS,
  block = 60,
}: {
  readonly rows?: readonly Row[]
  readonly block?: number
}): ReactElement {
  const [limit, setLimit] = useState(block)
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <MesaQueue
      rows={rows}
      limit={limit}
      selectedId={selected}
      label="Pendientes"
      headLabel="Pendientes"
      countLabel={String(rows.length)}
      moreLabel="Mostrar más"
      onMore={() => { setLimit(current => current + block) }}
      onSelect={(row) => { setSelected(row.id) }}
      keyOf={row => row.id}
      body={row => <span>{row.title}</span>}
      action={row => <button type="button" data-primary="true" onClick={() => { setSelected(row.id) }}>Revisar</button>}
      menu={row => <button type="button" aria-label={`Más acciones de ${row.id}`}>⋯</button>}
    />
  )
}

describe('Mesa queue · CA-22', () => {
  it('renders the first block of 60 cards and prints the 2104 pending', () => {
    render(<Rail />)
    expect(screen.getAllByRole('listitem')).toHaveLength(60)
    expect(screen.getByText('2104')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mostrar más · 2044' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Más acciones de item-/u })).toHaveLength(60)
  })

  it('appends one block per request without rebuilding the grown list', () => {
    render(<Rail />)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más · 2044' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(120)
    expect(screen.getByRole('button', { name: 'Mostrar más · 1984' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más · 1984' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(180)
  })

  it('never mounts the whole backlog on the first screen', () => {
    render(<Rail />)
    expect(screen.getAllByRole('listitem').length).toBeLessThan(2104)
    // No loading gate, no status block: the first block is already usable.
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pedido 1' }))
    expect(screen.getByRole('button', { name: 'Pedido 1' }).getAttribute('aria-current')).toBe('true')
  })

  it('keeps the body, the one filled action and the menu as siblings, with no nested button', () => {
    const { container } = render(<Rail rows={ROWS.slice(0, 3)} block={60} />)
    expect(container.querySelectorAll('button button')).toHaveLength(0)
    const cards = container.querySelectorAll('li')
    expect(cards).toHaveLength(3)
    for (const card of cards) {
      // Body, the card's one filled action, and the "⋯" trigger.
      expect(card.querySelectorAll('button')).toHaveLength(3)
      expect(card.querySelectorAll('[data-primary="true"]')).toHaveLength(1)
      expect(card.querySelector('button[aria-haspopup="menu"], button[aria-label^="Más acciones"]')).toBeTruthy()
    }
  })

  it('offers no block button when the rows fit in one block', () => {
    render(<Rail rows={ROWS.slice(0, 4)} block={60} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Mostrar más/u })).toBeNull()
  })
})

/** Keep the module's callbacks distinct from a global spy in the last check. */
describe('Mesa queue · selection', () => {
  it('reports the selected row so the caller opens it', () => {
    const onSelect = vi.fn()
    render(
      <MesaQueue
        rows={ROWS.slice(0, 2)}
        limit={60}
        selectedId={null}
        label="Pendientes"
        headLabel="Pendientes"
        countLabel="2"
        moreLabel="Mostrar más"
        onMore={vi.fn()}
        onSelect={onSelect}
        keyOf={row => row.id}
        body={row => <span>{row.title}</span>}
        menu={() => null}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Pedido 2' }))
    expect(onSelect).toHaveBeenCalledWith({ id: 'item-2', title: 'Pedido 2' })
  })
})

describe('Mesa queue · first read', () => {
  it('paints a labeled placeholder while the overview is still on its way', () => {
    render(<MesaQueueSkeleton label="Cargando la Mesa…" hint="Leyendo los pendientes de tus espacios." />)
    const status = screen.getByRole('status')
    expect(status.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Cargando la Mesa…')).toBeTruthy()
    expect(screen.getByText('Leyendo los pendientes de tus espacios.')).toBeTruthy()
    // The silhouettes are decoration: nothing announces an empty queue.
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.queryByText('Nada espera tu criterio')).toBeNull()
  })
})
