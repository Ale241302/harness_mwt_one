// @vitest-environment jsdom
/**
 * The P13 case screen over the six piece variants. Each projection reaches the
 * real CaseP13 through the real adapter, so the test proves the shipped screen
 * draws the variant the board projected: the piece zone names its kind, the
 * title and every fact are visible, and an attachment-only piece keeps its file
 * instead of collapsing into the empty state.
 *
 * Copy is asserted against the shipped Spanish dictionary through the same `t`
 * seat the screen receives in production, never against a literal of the test.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CaseP13PieceKind, CaseP13Projection } from '@deepseek-ai/dsh-faberloom-view/types'
import { es } from '../src/client/locales.ts'
import { CaseP13 } from '../src/client/v3/case-p13.tsx'
import type { CaseP13Actions, CaseP13Copy } from '../src/client/v3/case-p13.tsx'
import { caseP13FrameOf } from '../src/client/v3/case-p13-data.ts'

afterEach(cleanup)

/** Localize one key the way the screen seat does. */
const t: CaseP13Copy = (key, params = {}) => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match: string, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

/** One declared fact, as the projection carries it. */
interface DeclaredFact {
  readonly id: string
  readonly value: string
  readonly quoted?: boolean
  readonly reference?: boolean
}

/** The piece one variant declares. */
interface PieceSpec {
  readonly kind: CaseP13PieceKind
  readonly title: string
  readonly facts: readonly DeclaredFact[]
  readonly attachment?: { readonly name: string; readonly size: string }
}

/** The six variants, with the facts each one carries. */
const PIECES: readonly PieceSpec[] = [
  {
    kind: 'email',
    title: 'Correo a Calzados Serra Alta',
    facts: [
      { id: 'from', value: 'registro@calzados-serra-alta.example', reference: true },
      { id: 'subject', value: 'Registro PF 7512-2026 v2', quoted: true },
      { id: 'language', value: 'Portugués' },
    ],
    attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB' },
  },
  {
    kind: 'proforma',
    title: 'Proforma PF 7512-2026',
    facts: [
      { id: 'reference', value: 'PF 7512-2026 v2', reference: true },
      { id: 'total', value: '640 pares' },
      { id: 'validity', value: '30 días' },
    ],
    attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB' },
  },
  {
    kind: 'quote',
    title: 'Cotización CT 8801-2026',
    facts: [
      { id: 'reference', value: 'CT 8801-2026', reference: true },
      { id: 'validUntil', value: '2026-12-18' },
      { id: 'total', value: '640 pares' },
    ],
  },
  {
    kind: 'awb',
    title: 'Guía aérea 176-12345678',
    facts: [
      { id: 'airWaybill', value: '176-12345678', reference: true },
      { id: 'carrier', value: 'Aerolíneas del Sur' },
      { id: 'pieces', value: '3 bultos' },
    ],
    attachment: { name: 'AWB_176-12345678.pdf', size: '88 KB' },
  },
  {
    kind: 'registry',
    title: 'Registro sanitario REG-4482-2026',
    facts: [
      { id: 'registryNumber', value: 'REG-4482-2026', reference: true },
      { id: 'authority', value: 'Ministerio de Comercio' },
      { id: 'product', value: 'Calzado de seguridad' },
    ],
  },
  {
    kind: 'notice',
    title: 'Aviso de despacho PF 7512-2026',
    facts: [
      { id: 'recipient', value: 'Calzados Serra Alta' },
      { id: 'subject', value: 'Aviso de despacho', quoted: true },
      { id: 'date', value: '2026-12-04' },
    ],
  },
]

/**
 * The projection the board returns for one variant, with its six zones filled.
 * @param spec - the piece the content declares.
 * @returns the projection the adapter and the screen read.
 */
function projectionOf(spec: PieceSpec): CaseP13Projection {
  const source = 'content._caseP13.piece'
  return {
    itemId: 'pf-7512',
    zones: ['header', 'stages', 'current', 'sections', 'side', 'decide'],
    header: {
      title: 'Pedido de Calzados Serra Alta → proforma PF 7512-2026',
      references: [
        { id: 'expediente', value: 'Expediente 7412-2026', source: 'content._caseP13.references[0].value' },
        { id: 'pf', value: 'PF 7512-2026 v2', source: 'content._caseP13.references[1].value' },
      ],
      chips: [{ id: 'space-serra', label: 'Calzados Serra Alta', destination: { kind: 'space', ref: 'sp-serra-alta' }, source: 'content._caseP13.chips[0]' }],
      chain: [{ id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1', destination: { kind: 'revision', ref: 'pf-7512@1' }, source: 'content._caseP13.chain[0]' }],
    },
    stages: [
      { id: 's1', label: 'Aprobar la proforma', state: 'neutral', word: 'Aprobada', settledAt: '2026-11-25T13:22:00.000Z', source: 'item.events:approve' },
      { id: 's2', label: 'Abrir el expediente', state: 'confirmed', word: 'Hecha', settledAt: '2026-11-27T09:00:00.000Z', source: 'item.events:effect.accepted' },
      { id: 's3', label: 'Pedir el registro al fabricante', state: 'selected', word: null, settledAt: null, source: 'content._caseP13.currentStage' },
      { id: 's4', label: 'Confirmar el registro', state: 'later', word: null, settledAt: null, source: 'content._caseP13.stages[3]' },
      { id: 's5', label: 'Enviar la proforma al cliente', state: 'later', word: null, settledAt: null, source: 'content._caseP13.stages[4]' },
    ],
    currentStage: 3,
    summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
    piece: {
      kind: spec.kind,
      title: spec.title,
      facts: spec.facts.map((fact, index) => ({
        id: fact.id,
        value: fact.value,
        quoted: fact.quoted === true,
        reference: fact.reference === true,
        source: `${source}.facts[${String(index)}].value`,
      })),
      attachment: spec.attachment === undefined
        ? null
        : { name: spec.attachment.name, size: spec.attachment.size, source: `${source}.attachment` },
      empty: null,
      source,
    },
    quantity: {
      total: 640,
      unit: 'pares',
      parts: [320, 200, 120],
      rows: [
        { id: 'line-1', amount: 320, reference: 'SA-4410', source: 'content.lines[0].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 1' },
      ],
      version: 'v2',
      context: 'Lista de precios 2026 v4',
      lessons: 2,
      source: 'content.lines',
    },
    sections: {
      leaves: [{ id: 'mail-out', label: 'Correo a Calzados Serra Alta', detail: 'registro@calzados-serra-alta.example', pending: true, source: 'content._approvalEffects[0].recipient' }],
      written: [{ id: 'log', label: 'Renglón en el log del expediente 7412-2026', detail: null, pending: true, source: 'content._approvalEffects[0].written' }],
      open: [{ id: 'registration', label: 'Se espera a Calzados Serra Alta', detail: 'número de registro', pending: null, source: 'item.doubts[0]' }],
    },
    certainty: {
      percent: 82,
      reasons: 'board:pf-7512/certeza',
      adjustment: { state: 'building', tag: 'por construir · E4' },
      source: 'content._caseP13Certainty',
    },
    history: [{ id: 'v1', at: '2026-11-24T18:10:00.000Z', label: 'Propuesta v1 · borrador del agente', source: 'item.revisions[0]' }],
    drawing: [{ id: 'd1', effectId: 'mail-out', label: 'Correo', destination: 'Calzados Serra Alta', reversible: false, source: 'content._approvalEffects[0]' }],
    decision: {
      state: 'OFFERED',
      what: '1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.',
      undoable: false,
      blockReason: null,
      effects: [{
        id: 'mail-out', kind: 'mail.send', label: 'Correo a Calzados Serra Alta', recipient: 'Calzados Serra Alta',
        reversible: false, written: 'Renglón en el log', source: 'content._approvalEffects[0]',
      }],
      actions: [{ id: 'approve', kind: 'approve', effect: null }],
      detail: { kind: 'item', ref: 'pf-7512' },
      source: 'buildApprovalPreview',
    },
    coverage: [],
  }
}

/** Every command the screen can run, each a spy. */
function makeActions(): CaseP13Actions {
  return {
    onOpenChip: vi.fn(),
    onOpenChain: vi.fn(),
    onOpenSource: vi.fn(),
    onOpenFull: vi.fn(),
    onAskChanges: vi.fn(),
    onEditPiece: vi.fn(),
    onRemovePiece: vi.fn(),
    onOpenCertainty: vi.fn(),
    onTuneCertainty: vi.fn(),
    onClearCertainty: vi.fn(),
    onOpenDecisionDetail: vi.fn(),
    onIterate: vi.fn(),
    onApprove: vi.fn(),
  }
}

/**
 * Render the real screen over one projection, through the real adapter.
 * @param projection - the board's projection.
 * @returns the piece zone the screen drew.
 */
function mountPiece(projection: CaseP13Projection): HTMLElement {
  const data = caseP13FrameOf(projection, t)
  if (data === null) throw new Error('the projection must draw a case frame')
  const view: ReactNode = <CaseP13 t={t} data={data} actions={makeActions()} />
  render(view)
  const piece = screen.getByRole('article', { name: projection.header.title }).querySelector('[data-piece]')
  if (!(piece instanceof HTMLElement)) throw new Error('the screen drew no piece zone')
  return piece
}

describe('P13 · the six piece variants on screen', () => {
  it.each(PIECES.map(spec => [spec.kind, spec] as const))('draws the %s piece with its title and every fact', (kind, spec) => {
    const piece = mountPiece(projectionOf(spec))

    // The piece zone names the variant the projection declared.
    expect(piece.getAttribute('data-piece')).toBe(kind)
    expect(within(piece).getByRole('heading', { name: spec.title })).toBeTruthy()
    for (const fact of spec.facts) expect(piece.textContent).toContain(fact.value)
    // One row per fact, plus the attachment row when the piece carries a file.
    expect(piece.querySelectorAll('dd')).toHaveLength(spec.facts.length + (spec.attachment === undefined ? 0 : 1))

    // The copy comes from the shipped dictionary through the test's `t` seat.
    expect(within(piece).getByRole('button', { name: es['case.piece.seeFull'] })).toBeTruthy()
    expect(within(piece).getByRole('button', { name: es['case.piece.askChanges'] })).toBeTruthy()
    if (spec.attachment !== undefined) {
      expect(within(piece).getByText(es['case.piece.attachment'])).toBeTruthy()
      expect(piece.textContent).toContain(spec.attachment.name)
    }
    // A declared piece with facts never prints the empty-data marker.
    expect(piece.textContent).not.toContain(es['case.piece.emptyData'])
  })

  it('renders the email facts under their dictionary labels and only those rows', () => {
    const spec = PIECES[0]
    if (spec === undefined) throw new Error('the email variant must be declared')
    const piece = mountPiece(projectionOf(spec))

    for (const label of ['case.piece.from', 'case.piece.subject', 'case.piece.language'] as const) {
      expect(within(piece).getByText(es[label])).toBeTruthy()
    }
    // The subject renders through the quoted locale pattern.
    expect(piece.textContent).toContain(t('case.piece.subjectValue', { value: 'Registro PF 7512-2026 v2' }))
    expect(piece.textContent).toContain('registro@calzados-serra-alta.example')
    expect(piece.textContent).toContain('Portugués')
  })

  it('keeps an attachment-only piece on screen instead of drawing the empty zone', () => {
    const spec = PIECES.find(candidate => candidate.kind === 'proforma')
    if (spec === undefined) throw new Error('the proforma variant must be declared')
    const projection = projectionOf(spec)
    // The board's own projection: an empty facts list leaves the empty record
    // set, while the attachment is the content the piece leaves with.
    const attachment = { name: 'PF_7512-2026_v2.pdf', size: '212 KB', source: 'content._caseP13.piece.attachment' }
    const data = caseP13FrameOf({
      ...projection,
      piece: { ...projection.piece, title: null, facts: [], attachment, empty: { reason: 'sin-datos' }, source: 'content._caseP13.piece' },
    }, t)
    if (data === null) throw new Error('the attachment-only projection must draw a case frame')
    render(<CaseP13 t={t} data={data} actions={makeActions()} />)
    const piece = screen.getByRole('article', { name: projection.header.title }).querySelector('[data-piece]')
    if (!(piece instanceof HTMLElement)) throw new Error('the screen drew no piece zone')

    expect(piece.getAttribute('data-piece')).toBe('proforma')
    // The file is the content: it stays visible with its label, and the piece
    // keeps its own actions instead of showing the empty-zone replacement.
    expect(within(piece).getByText(es['case.piece.attachment'])).toBeTruthy()
    expect(piece.textContent).toContain('PF_7512-2026_v2.pdf')
    expect(within(piece).getByRole('button', { name: es['case.piece.moreActions'] })).toBeTruthy()
    expect(within(piece).getByRole('button', { name: es['case.piece.seeFull'] })).toBeTruthy()
    expect(within(piece).getByRole('button', { name: es['case.piece.askChanges'] })).toBeTruthy()
    // An attachment is content, so the piece never prints the empty marker.
    expect(piece.textContent).not.toContain(es['case.piece.emptyData'])
  })
})
