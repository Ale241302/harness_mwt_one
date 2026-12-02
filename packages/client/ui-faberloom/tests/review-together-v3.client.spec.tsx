// @vitest-environment jsdom
/**
 * F09 · Revisar juntos. The list holds one result per row, never an aggregate:
 * there is no "Aprobar todo", a warning is refused until its box is ticked, a
 * blocked row cannot be approved, a failed row keeps its place with the reason,
 * `Esc` collapses the open row and returns focus to the first reviewed row, and
 * the summary counts what the screen actually did.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FaberLoomReviewProjection } from '@deepseek-ai/dsh-faberloom-view/types'
import * as reviewModule from '../src/client/v3/review-together.tsx'
import { ReviewTogether, reviewSummaryLine, reviewSummaryOf } from '../src/client/v3/review-together.tsx'
import type { ReviewActions, ReviewCopy, ReviewResult, ReviewRow } from '../src/client/v3/review-together.tsx'
import { MesaViewControl } from '../src/client/mesa-view.tsx'
import { reviewDecisionActionsOf, reviewRowsOf } from '../src/client/w36-wiring.ts'
import { es } from '../src/client/locales.ts'

afterEach(cleanup)

/** Localize one key the way the screen seat does. */
const t: ReviewCopy = (key, params = {}) => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match: string, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

/** A ready row. */
function ready(id: string, title: string): ReviewRow {
  return {
    id,
    title,
    where: 'Calzados Serra Alta · embarque 3',
    state: 'ready',
    block: null,
    warning: null,
    decision: 'allow',
    expected: { rowVersion: 2, artifactVersion: 1, artifactHash: 'h1' },
    version: 'v1',
  }
}

/** The four rows the summary is measured over: 1 approved, 1 to verify, 2 to review. */
function summaryRows(): readonly ReviewRow[] {
  return [
    {
      ...ready('approved', 'Embarque 1 · propuesta v1'),
      version: 'v1',
      result: { kind: 'approved', version: 'v1' },
    },
    {
      ...ready('pending', 'Embarque 2 · propuesta v1'),
      state: 'pending-verification',
    },
    ready('third', 'Embarque 3 · propuesta v1'),
    {
      ...ready('warned', 'Embarque 4 · propuesta v1'),
      state: 'warning',
      warning: { code: 'DOUBT', text: 'El plazo del embarque 3 no está confirmado.', confirmation: 'el plazo del embarque 3' },
    },
  ]
}

/** The blocked row. */
function blockedRow(): ReviewRow {
  return {
    ...ready('blocked', 'Embarque 5 · propuesta v1'),
    state: 'blocked',
    block: { code: 'ROW_SUSPENDED', lock: true, reason: 'El pedido está suspendido; no se aprueba.' },
    decision: 'skip',
    expected: null,
  }
}

/** The actions with both decisions stubbed. */
function actionsWith(
  approve: ReviewActions['approve'] = () => Promise.resolve({ version: 'v2' }),
  skip: ReviewActions['skip'] = () => Promise.resolve(),
): ReviewActions {
  return { approve, skip, close: vi.fn() }
}

/** Open one row by its accessible name. */
function openRow(title: string): void {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(title, 'u') }))
}

describe('F09 · revisar juntos', () => {
  it('prints the four counts and has no Aprobar todo anywhere', () => {
    render(<ReviewTogether t={t} rows={summaryRows()} actions={actionsWith()} />)

    expect(screen.getByRole('dialog').textContent).toContain('1 aprobado · 1 por verificar · 2 por revisar')
    expect(screen.queryByRole('button', { name: /aprobar todo/iu })).toBeNull()
    expect(screen.getByText('Resultado por fila, sin Aprobar todo')).toBeTruthy()
    expect(Object.keys(reviewModule).filter(name => /approveall/iu.test(name))).toEqual([])
  })

  it('approves one row: amber while the write runs, green only with its version', async () => {
    let settle: (value: { version: string }) => void = () => {}
    const approve = vi.fn<ReviewActions['approve']>(() => new Promise((resolve) => { settle = resolve }))
    render(<ReviewTogether t={t} rows={[ready('a', 'Embarque 3 · propuesta v1')]} actions={actionsWith(approve)} />)

    openRow('Embarque 3')
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar v1' }))

    await waitFor(() => { expect(screen.getByText('por confirmar')).toBeTruthy() })
    expect(approve).toHaveBeenCalledWith('a', {
      expected: { rowVersion: 2, artifactVersion: 1, artifactHash: 'h1' },
      confirmWarning: false,
    })

    settle({ version: 'v2' })
    await waitFor(() => { expect(screen.getByText('aprobado · v2')).toBeTruthy() })
  })

  it('refuses a warning until its box is ticked, then approves with the confirmation', () => {
    const approve = vi.fn<ReviewActions['approve']>(() => Promise.resolve({ version: 'v1' }))
    const warned = summaryRows()[3]
    render(<ReviewTogether t={t} rows={[warned as ReviewRow]} actions={actionsWith(approve)} />)

    openRow('Embarque 4')
    const button = screen.getByRole('button', { name: 'Aprobar v1' })
    expect(button).toHaveProperty('disabled', true)
    expect(screen.getByText('El plazo del embarque 3 no está confirmado.')).toBeTruthy()

    fireEvent.click(screen.getByRole('checkbox', { name: /Confirmo el plazo del embarque 3/u }))
    expect(button).toHaveProperty('disabled', false)
    fireEvent.click(button)
    expect(approve).toHaveBeenCalledWith('warned', expect.objectContaining({ confirmWarning: true }))
  })

  it('keeps a blocked row in place with its lock, chip and reason and never approves it', () => {
    render(<ReviewTogether t={t} rows={[ready('a', 'Embarque 1'), blockedRow(), ready('c', 'Embarque 6')]} actions={actionsWith()} />)

    openRow('Embarque 5')
    expect(screen.getByText('El pedido está suspendido; no se aprueba.')).toBeTruthy()
    expect(screen.getByText('Bloqueado')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Aprobar/u })).toBeNull()
    expect(screen.getByRole('button', { name: 'Saltar' })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  it('skips one row, records the result and leaves the order untouched', async () => {
    const skip = vi.fn<ReviewActions['skip']>(() => Promise.resolve())
    render(<ReviewTogether t={t} rows={[ready('a', 'Embarque 1'), ready('b', 'Embarque 2')]} actions={actionsWith(undefined, skip)} />)

    openRow('Embarque 2')
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }))
    await waitFor(() => { expect(screen.getByText('saltado')).toBeTruthy() })
    expect(skip).toHaveBeenCalledWith('b')
    // The skipped row keeps its place after the first one.
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual([
      expect.stringContaining('Embarque 1'),
      expect.stringContaining('Embarque 2'),
    ])
  })

  it('keeps a failed row in its place with the reason and lets the rest continue', async () => {
    const approve = vi.fn<ReviewActions['approve']>(() => Promise.reject(new Error('ROW_STALE')))
    render(<ReviewTogether t={t} rows={[ready('a', 'Embarque 1'), ready('b', 'Embarque 2')]} actions={actionsWith(approve)} />)

    openRow('Embarque 2')
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar v1' }))
    await waitFor(() => { expect(screen.getByText('no se pudo: ROW_STALE')).toBeTruthy() })
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText(/Embarque 1/u)).toBeTruthy()
  })

  it('moves with the arrows and skips the focused row with S', async () => {
    const skip = vi.fn<ReviewActions['skip']>(() => Promise.resolve())
    render(<ReviewTogether t={t} rows={[ready('a', 'Embarque 1'), ready('b', 'Embarque 2')]} actions={actionsWith(undefined, skip)} />)

    const first = screen.getByRole('button', { name: /Fila 1/u })
    const second = screen.getByRole('button', { name: /Fila 2/u })
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(second)

    fireEvent.keyDown(second, { key: 's' })
    await waitFor(() => { expect(skip).toHaveBeenCalledWith('b') })
  })

  it('collapses the open row on Esc and returns focus to the first reviewed row', async () => {
    const approve = vi.fn<ReviewActions['approve']>(() => Promise.resolve({ version: 'v2' }))
    render(<ReviewTogether t={t} rows={[ready('a', 'Embarque 1'), ready('b', 'Embarque 2')]} actions={actionsWith(approve)} />)

    openRow('Embarque 1')
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar v1' }))
    await waitFor(() => { expect(screen.getByText('aprobado · v2')).toBeTruthy() })
    openRow('Embarque 2')

    fireEvent.keyDown(screen.getByRole('button', { name: /Fila 2/u }), { key: 'Escape' })

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Fila 1/u }))
    expect(screen.getByRole('button', { name: /Fila 2/u }).getAttribute('aria-expanded')).toBe('false')
  })

  it('says elegí pedidos para revisar without drawing a button', () => {
    render(<ReviewTogether t={t} rows={[]} actions={actionsWith()} />)
    expect(screen.getByText('elegí pedidos para revisar')).toBeTruthy()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Cerrar')
  })

  it('says preparando while the selection is still being read', () => {
    render(<ReviewTogether t={t} rows={[]} loading actions={actionsWith()} />)
    expect(screen.getByText('preparando')).toBeTruthy()
  })

  it('counts a blocked row in the summary without inventing a decision', () => {
    const results: Record<string, ReviewResult> = {}
    const summary = reviewSummaryOf([blockedRow()], results)
    expect(reviewSummaryLine(summary, t)).toBe('0 aprobado · 0 por verificar · 0 por revisar · 1 bloqueada')
  })

  it('docks to a bottom sheet on a phone with the summary before the rows', () => {
    const original = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    try {
      render(<ReviewTogether t={t} rows={summaryRows()} actions={actionsWith()} />)
      const docked = document.querySelector('[data-layout="phone"]')
      expect(docked).not.toBeNull()
      const summaryZone = document.querySelector('[data-zone="summary"]')
      const list = screen.getByRole('list')
      expect(summaryZone).not.toBeNull()
      expect(summaryZone?.compareDocumentPosition(list as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: original })
    }
  })
})

describe('F09 · integración con el puente', () => {
  /** The model the Host projects for the three selected items. */
  const projection: FaberLoomReviewProjection = {
    title: 'Revisar juntos',
    note: 'Resultado por fila, sin Aprobar todo',
    summary: { approved: 0, pending: 0, toReview: 2, blocked: 1 },
    rows: [
      {
        id: 'a',
        title: 'Embarque 1 · propuesta v1',
        where: 'Serra Alta',
        state: 'ready',
        block: null,
        warning: null,
        decision: 'allow',
        expected: { rowVersion: 2, artifactVersion: 1, artifactHash: 'h1' },
        version: 'v1',
        gestures: 1,
      },
      {
        id: 'b',
        title: 'Embarque 2 · propuesta v1',
        where: 'Serra Alta',
        state: 'ready',
        block: null,
        warning: null,
        decision: 'allow',
        expected: { rowVersion: 4, artifactVersion: 1, artifactHash: 'h2' },
        version: 'v1',
        gestures: 1,
      },
      {
        id: 'c',
        title: 'Embarque 5 · propuesta v1',
        where: 'Serra Alta',
        state: 'blocked',
        block: { code: 'ROW_SUSPENDED', lock: true, reason: 'El pedido está suspendido; no se aprueba.' },
        warning: null,
        decision: 'skip',
        expected: null,
        version: '',
        gestures: 1,
      },
    ],
    gestures: 3,
  }

  it('opens the review from the view control and approves one row, leaving the others', async () => {
    const boardReviewTogether = vi.fn(async () => ({ ok: true as const, value: projection }))
    const boardDecideReviewRow = vi.fn(async (id: string) => ({
      ok: true as const,
      value: {
        id,
        decision: 'approved' as const,
        version: 'v2',
        recordedAt: '2026-12-02T12:00:00.000Z',
        warningConfirmed: false,
      },
    }))

    /** The view switch and the list, wired as the Mesa wires them. */
    function Bridge(): ReactNode {
      const [rows, setRows] = useState<readonly ReviewRow[] | null>(null)
      return (
        <>
          <MesaViewControl
            label="Vista: Por prioridad"
            view="prioridad"
            options={[{ id: 'revisar', label: 'Revisar juntos' }]}
            onView={(next) => {
              if (next !== 'revisar') return
              void boardReviewTogether().then((result) => {
                if (result.ok) setRows(reviewRowsOf(result.value))
              })
            }}
            includeResolved={false}
            includeLabel="Incluir resueltas"
            onIncludeResolved={vi.fn()}
            groupLabel="Vista"
            filtersLabel="Filtros"
            fields={[]}
          />
          {rows === null
            ? null
            : (
              <ReviewTogether
                t={t}
                rows={rows}
                actions={{ ...reviewDecisionActionsOf(boardDecideReviewRow), close: vi.fn() }}
              />
            )}
        </>
      )
    }

    render(<Bridge />)
    fireEvent.click(screen.getByRole('button', { name: 'Vista: Por prioridad' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Revisar juntos' }))

    // The list opened with the rows the board returned, one per selected item.
    expect(await screen.findByText('Embarque 1 · propuesta v1')).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(boardReviewTogether).toHaveBeenCalledTimes(1)

    // Approving names one row and only that row answers.
    fireEvent.click(screen.getByRole('button', { name: /Embarque 1/u }))
    fireEvent.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', { name: 'Aprobar v1' }))
    await waitFor(() => { expect(boardDecideReviewRow).toHaveBeenCalledTimes(1) })
    expect(boardDecideReviewRow).toHaveBeenCalledWith('a', { decision: 'approve', confirmWarning: false })
    await waitFor(() => {
      expect(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByText('aprobado · v2')).toBeTruthy()
    })
    // The sibling keeps its ready state and no result of its own.
    const second = within(screen.getAllByRole('listitem')[1] as HTMLElement)
    expect(second.getByText('lista')).toBeTruthy()
    expect(second.queryByText(/aprobado/u)).toBeNull()
    expect(boardReviewTogether).toHaveBeenCalledTimes(1)
  })
})
