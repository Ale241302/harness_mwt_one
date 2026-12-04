// @vitest-environment jsdom
/**
 * The P13 case frame keeps the promises a screenshot cannot show: one click
 * decides, the recorded decision and the system confirmation read differently
 * without relying on color, the detail panel never moves or covers Decidir, the
 * quantity breakdown opens in place with every source whole, and the header and
 * piece menus carry only the rows the brief names.
 *
 * The integration block at the end mounts the product's own Mesa screen over the
 * generated Remote doubles, so the frame is proven where it ships: reading
 * `caseP13`, drawing the six zones from that projection, keeping the one filled
 * control on the existing approve path, and falling back to the existing detail
 * when the projection is absent or hollow.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CaseP13Projection, FaberLoomBoardDetail } from '@deepseek-ai/dsh-faberloom-view/types'
import { es } from '../src/client/locales.ts'
import { FABERLOOM_SECTIONS } from '../src/client/panels.tsx'
import { CaseP13 } from '../src/client/v3/case-p13.tsx'
import { caseP13DataOf } from '../src/client/v3/case-p13-data.ts'
import type { CaseP13Actions, CaseP13Copy, CaseP13Data } from '../src/client/v3/case-p13.tsx'
import referenceCss from '../src/client/v3/reference.module.css'

afterEach(cleanup)

/** Localize one key the way the screen seat does. */
const t: CaseP13Copy = (key, params = {}) => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match: string, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

/** The case the brief draws, with its six zones filled. */
function caseData(): CaseP13Data {
  return {
    title: 'Pedido de Distribuidora Pacífico → proforma registrada',
    references: ['Expediente 7412-2026', 'PF 7512-2026 v2', 'OC 900412'],
    chips: [
      { id: 'space-serra', label: 'Calzados Serra Alta' },
      { id: 'origin-mail', label: 'Origen: correo de Lucía Prado · 24-nov' },
      { id: 'routine', label: 'Rutina · Pedido a proforma v2' },
    ],
    chain: [
      { id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1 · 24-nov' },
      { id: 'solution-2', label: 'Solución 2 · PF 7512-2026 v2 · 25-nov' },
    ],
    stages: [
      { id: 's1', label: 'Aprobar la proforma', state: 'approved', stateWord: 'Aprobada · mié 25-nov' },
      { id: 's2', label: 'Abrir el expediente', state: 'done', stateWord: 'Hecha · confirmada jue 26-nov' },
      { id: 's3', label: 'Pedir el registro al fabricante', state: 'now' },
      { id: 's4', label: 'Confirmar el registro', state: 'later' },
      { id: 's5', label: 'Enviar la proforma al cliente', state: 'later' },
    ],
    currentStage: 3,
    summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
    piece: {
      kind: 'email',
      title: 'Correo a Calzados Serra Alta',
      facts: [
        { id: 'from', label: 'case.piece.from', value: 'tomas@tallernorte.example', reference: true },
        { id: 'subject', label: 'case.piece.subject', value: 'Registro PF 7512-2026 v2 / OC 900412', quoted: true },
        { id: 'language', label: 'case.piece.language', value: 'Portugués' },
      ],
      attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB' },
    },
    quantity: {
      total: '640 pares',
      parts: '320 + 200 + 120',
      rows: [
        { id: 'sa-4410', amount: '320', reference: 'SA-4410', source: 'OC_900412.pdf, p. 1, línea 1' },
        { id: 'sa-4415', amount: '200', reference: 'SA-4415', source: 'p. 1, línea 2' },
        { id: 'sa-5020', amount: '120', reference: 'SA-5020', source: 'p. 1, línea 3' },
      ],
      version: 'v2',
      context: 'Lista de precios 2026 v4',
      lessons: 2,
    },
    leaves: [{ id: 'mail-out', label: 'Correo a Calzados Serra Alta' }],
    written: [
      { id: 'log', label: 'Renglón en el log del expediente 7412-2026', pending: true },
      { id: 'task', label: 'Tarea: recordatorio a los 3 días hábiles', pending: true },
    ],
    open: [
      { id: 'registration', label: 'Se espera a Calzados Serra Alta', detail: 'número de registro · recordatorio lun 1-dic 9:00' },
    ],
    certainty: {
      percent: 82,
      drawing: ['Correo → Calzados Serra Alta', 'Log → expediente 7412-2026', 'Tarea → recordatorio a 3 días hábiles'],
      history: [
        { id: 'v1', at: 'mar 24-nov 18:10', label: 'Propuesta v1 · borrador del agente' },
        { id: 'v2', at: 'mié 25-nov 10:22', label: 'Propuesta v2 · aprobada por vos' },
      ],
    },
    decision: {
      what: '1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.',
      noUndo: 'un correo que salió no se recupera',
      canApprove: true,
      fingerprint: 'fp-fixture',
    },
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
    onOpenDecisionDetail: vi.fn(),
    onIterate: vi.fn(),
    onApprove: vi.fn(),
  }
}

/** Mount the frame over the fixture. */
function mount(data: CaseP13Data = caseData()) {
  const actions = makeActions()
  render(<CaseP13 t={t} data={data} actions={actions} />)
  return actions
}

describe('P13 · decisión', () => {
  it('decides with one click and reaches the approve path once', () => {
    const actions = mount()
    const approve = screen.getByRole('button', { name: 'Aprobar la etapa 3' })
    fireEvent.click(approve)
    expect(actions.onApprove).toHaveBeenCalledTimes(1)
    // Nothing else opened: the single control is the decision.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('keeps an attachment-only piece visible instead of declaring it empty', () => {
    const data = caseData()
    mount({
      ...data,
      piece: { ...data.piece, title: null, facts: [], attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB' } },
    })
    // A piece with only a file is still content: the file and its actions stay.
    expect(screen.getByText('PF_7512-2026_v2.pdf')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver completo' })).toBeTruthy()
  })

  it('replaces three empty sections with one honest line and the iterate action', () => {
    const data = caseData()
    const actions = mount({
      ...data,
      piece: { kind: null, title: null, facts: [], attachment: null, empty: 'sin pieza' },
      leaves: [],
      written: [],
      open: [],
    })
    expect(screen.getByText(t('case.sections.empty'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: t('case.iterate') }))
    expect(actions.onIterate).toHaveBeenCalledOnce()
    // The three headings are gone: the reader is not asked to interpret blanks.
    expect(screen.queryByText(t('case.section.written'))).toBeNull()
    expect(screen.queryByText(t('case.section.open'))).toBeNull()
  })

  it('carries exactly one filled control in Decidir and none elsewhere', () => {
    mount()
    const decide = screen.getByRole('group', { name: 'Decidir' })
    const decideButtons = within(decide).getAllByRole('button')
    const primary = decideButtons.filter(button => button.dataset.variant === 'primary')
    expect(primary).toHaveLength(1)
    expect(primary[0]?.textContent).toBe('Aprobar la etapa 3')
    expect(decideButtons.filter(button => button.dataset.variant !== 'primary').every(button => button.dataset.variant === 'link')).toBe(true)
    // The whole frame carries no second filled control.
    expect(screen.getAllByRole('button').filter(button => button.dataset.variant === 'primary')).toHaveLength(1)
  })
})

describe('P13 · etapas', () => {
  it('reads the recorded decision as neutral and the system confirmation as confirmed', () => {
    mount()
    const recorded = screen.getByRole('listitem', { name: 'Etapa 1: Aprobar la proforma, Aprobada · mié 25-nov' })
    const confirmed = screen.getByRole('listitem', { name: 'Etapa 2: Abrir el expediente, Hecha · confirmada jue 26-nov' })

    // The word carries the state; the mark only repeats it.
    expect(recorded.textContent).toContain('Aprobada')
    expect(confirmed.textContent).toContain('Hecha')
    expect(within(recorded).getByText('Aprobada · mié 25-nov').closest('[data-state]')?.getAttribute('data-state')).toBe('neutral')
    expect(within(confirmed).getByText('Hecha · confirmada jue 26-nov').closest('[data-state]')?.getAttribute('data-state')).toBe('confirmed')
    // A recorded decision is never announced as the current step, and the
    // selected stage announces itself as such.
    expect(recorded.getAttribute('aria-current')).toBeNull()
    expect(confirmed.getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('listitem', { name: 'Etapa 3: Pedir el registro al fabricante, Ahora' }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByRole('listitem', { name: 'Etapa 4: Confirmar el registro, Después' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: 'Etapa 5: Enviar la proforma al cliente, Después' })).toBeTruthy()
    expect(screen.getAllByRole('listitem').filter(item => item.hasAttribute('aria-current'))).toHaveLength(1)
  })
})

describe('P13 · panel de detalle', () => {
  it('keeps Decidir in place and reachable when Historial or Dibujo opens', () => {
    const actions = mount()
    const decide = screen.getByRole('group', { name: 'Decidir' })
    // Decidir closes the right column: nothing renders after it.
    expect(decide.parentElement?.lastElementChild).toBe(decide)

    fireEvent.click(screen.getByRole('tab', { name: 'Historial' }))
    const historyPanel = screen.getByRole('tabpanel')
    expect(historyPanel.contains(decide)).toBe(false)
    expect(historyPanel.compareDocumentPosition(decide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(decide.parentElement?.lastElementChild).toBe(decide)
    expect(decide.closest('[aria-hidden="true"]')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    // The control still decides while Historial is open.
    fireEvent.click(within(decide).getByRole('button', { name: 'Aprobar la etapa 3' }))
    expect(actions.onApprove).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('tab', { name: 'Respaldo' }))
    fireEvent.click(screen.getByText('Dibujo'))
    expect(screen.getByText('Correo → Calzados Serra Alta')).toBeTruthy()
    const supportPanel = screen.getByRole('tabpanel')
    expect(supportPanel.contains(decide)).toBe(false)
    expect(decide.parentElement?.lastElementChild).toBe(decide)
    expect(decide.closest('[aria-hidden="true"]')).toBeNull()
    fireEvent.click(within(decide).getByRole('button', { name: 'Aprobar la etapa 3' }))
    expect(actions.onApprove).toHaveBeenCalledTimes(2)
  })

  it('moves between the panel tabs with the keyboard', () => {
    mount()
    const support = screen.getByRole('tab', { name: 'Respaldo' })
    support.focus()
    fireEvent.keyDown(support, { key: 'ArrowRight' })
    const history = screen.getByRole('tab', { name: 'Historial' })
    expect(history.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(history)
    fireEvent.keyDown(history, { key: 'ArrowLeft' })
    expect(support.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(support)
    fireEvent.keyDown(support, { key: 'End' })
    expect(history.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(history, { key: 'Home' })
    expect(support.getAttribute('aria-selected')).toBe('true')
  })

  it('shows the certainty with its reasons link and the two controls still to build', () => {
    mount()
    expect(screen.getByText('CERTEZA DE LA PROPUESTA')).toBeTruthy()
    expect(screen.getByText('82 %')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver razones y casos parecidos' })).toBeTruthy()
    const tune = screen.getByRole('button', { name: 'Afinar certeza' })
    const clear = screen.getByRole('button', { name: 'Quitar mi ajuste' })
    expect((tune as HTMLButtonElement).disabled).toBe(true)
    expect((clear as HTMLButtonElement).disabled).toBe(true)
    // One visible tag explains both controls, and each control points at it.
    expect(screen.getAllByText('por construir · E4')).toHaveLength(1)
    expect(tune.getAttribute('aria-describedby')).toBe(clear.getAttribute('aria-describedby'))
  })
})

describe('P13 · cantidades', () => {
  it('opens the breakdown in place and gives every row its whole source', () => {
    const actions = mount()
    const toggle = screen.getByRole('button', { name: 'Cantidades: 640 pares' })
    const panelId = toggle.getAttribute('aria-controls') ?? ''
    const breakdown = document.getElementById(panelId)
    if (breakdown === null) throw new Error('missing breakdown')

    // The capture draws it expanded; the control announces that state.
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(breakdown.hasAttribute('hidden')).toBe(false)
    expect(screen.getByText('640 pares = 320 + 200 + 120')).toBeTruthy()
    expect(screen.getByText('En la versión que usó esta propuesta (v2) · Contexto: Lista de precios 2026 v4 · Usó 2 lecciones')).toBeTruthy()

    const expected = [
      ['SA-4410', '320 · SA-4410 · OC_900412.pdf, p. 1, línea 1'],
      ['SA-4415', '200 · SA-4415 · p. 1, línea 2'],
      ['SA-5020', '120 · SA-5020 · p. 1, línea 3'],
    ] as const
    for (const [reference, line] of expected) {
      const row = screen.getByRole('button', { name: new RegExp(reference, 'u') })
      // The source reference is not cut: the row renders the whole line.
      expect(row.textContent).toBe(line)
      expect(row.textContent).not.toContain('…')
    }

    fireEvent.click(screen.getByRole('button', { name: /SA-4415/u }))
    expect(actions.onOpenSource).toHaveBeenCalledTimes(1)
    expect(actions.onOpenSource).toHaveBeenCalledWith('sa-4415')

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(breakdown.hasAttribute('hidden')).toBe(true)
  })
})

describe('P13 · referencias', () => {
  it('renders every reference as one whole data unit', () => {
    mount()
    for (const value of ['Expediente 7412-2026', 'PF 7512-2026 v2', 'OC 900412', 'SA-4410', 'tomas@tallernorte.example', 'PF_7512-2026_v2.pdf']) {
      const reference = screen.getByText(value)
      expect(reference.tagName).toBe('CODE')
      expect(reference.getAttribute('dir')).toBe('ltr')
      // The data font and the unbreakable rule come from the shared primitive.
      expect(reference.className).toContain(referenceCss.ref)
      expect(reference.textContent).toBe(value)
      expect(reference.textContent).not.toContain('…')
    }
    // The three header references stay separated and complete.
    expect(screen.getAllByText('·').length).toBeGreaterThanOrEqual(2)
  })
})

describe('P13 · menús', () => {
  it('offers only the named rows in the header menu and in the piece menu', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones del caso' }))
    const headerRows = screen.getAllByRole('menuitem').map(row => row.textContent)
    expect(headerRows).toEqual([
      'Solución 1 · PF 7512-2026 v1 · 24-nov',
      'Solución 2 · PF 7512-2026 v2 · 25-nov',
    ])
    for (const row of screen.getAllByRole('menuitem')) expect((row.textContent ?? '').trim().length).toBeGreaterThan(0)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de la pieza' }))
    expect(screen.getAllByRole('menuitem').map(row => row.textContent)).toEqual(['Editar', 'Quitar de esta etapa'])
  })
})

describe('P13 · teléfono', () => {
  it('shows the short summary and Approve at 390 px without expanding anything', () => {
    const original = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    try {
      mount()
      const summary = screen.getByText('Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412')
      expect(summary.closest('details')).toBeNull()
      expect(summary.closest('[hidden]')).toBeNull()
      const approve = screen.getByRole('button', { name: 'Aprobar la etapa 3' })
      expect(approve.closest('details')).toBeNull()
      expect(approve.closest('[aria-hidden="true"]')).toBeNull()
      expect(approve.closest('[data-zone="decide"]')).toBe(screen.getByRole('group', { name: 'Decidir' }))
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: original })
    }
  })
})

/* Integration: the product's own Mesa screen, over the Remote doubles it reads. */

/** The Mesa panel the product registers for the board. */
const MESA_PAGE = FABERLOOM_SECTIONS.find(section => section.id === 'faberloom-board')?.Page as unknown as
  ((props: Record<string, unknown>) => ReactNode) | undefined

/** The board detail the Mesa reads for item-1. */
const MESA_DETAIL = {
  id: 'item-1', ownerId: 'owner@example.com', title: 'Preparar proforma', status: 'waiting_approval',
  state: 'PENDIENTE_CRITERIO', column: 'TU_CRITERIO', version: 1, rowVersion: 2, summary: 'Borrador',
  evidence: ['oc:505288'], origin: 'mail', documentRef: null, doubts: [], approvedRevision: null,
  stale: false, staleReason: null, severity: 'MEDIUM', severitySource: 'HUMAN', severityConfidence: null,
  dueAt: null, valueUsd: 1200, dataClass: 'N2', dataClassProvisional: true, artifactType: 'proforma',
  accountRef: 'eguisa', assigneeId: 'agent-1', actionType: 'mesa.decide', autonomyLevel: 'SUPERVISADO',
  artifactHash: 'h1', runId: 'run-1', supersedesItemId: null, pendingCandidate: null, spaceId: null,
  assignment: null, events: [], iterationId: null, iterationDraftKey: null, editDraft: null, effects: [],
  routineId: null, checks: [], checksDeclared: [], missingChecks: [], checksError: null, fieldOrigins: [],
  proposal: null, revisions: [], transferredDrafts: [],
} as unknown as FaberLoomBoardDetail

/** The overview the Mesa queue reads: one item, so the screen selects it. */
const MESA_OVERVIEW = {
  spaces: [], agents: [], routines: [], memory: [], canWrite: true, boardError: null,
  board: [{
    id: 'item-1', title: 'Preparar proforma', status: 'waiting_approval', state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO', rowVersion: 2, severity: 'MEDIUM', routineId: null, spaceId: null,
    accountRef: 'eguisa', assigneeId: 'agent-1', actionType: 'mesa.decide', artifactType: 'proforma',
    dueAt: null, valueUsd: null, hasCandidate: false, hasDraft: false,
  }],
}

/** The P13 projection the board answers for item-1, as the brief draws it. */
function projectionFixture(): CaseP13Projection {
  return {
    itemId: 'item-1',
    zones: ['header', 'stages', 'current', 'sections', 'side', 'decide'],
    header: {
      title: 'Pedido de Distribuidora Pacífico → proforma registrada',
      references: [
        { id: 'pf', value: 'PF 7512-2026 v2', source: 'item.businessKey' },
        { id: 'oc', value: 'OC 900412', source: 'content.orderRef' },
      ],
      chips: [{ id: 'space-serra', label: 'Calzados Serra Alta', destination: { kind: 'space', ref: 'space-1' }, source: 'content._caseP13.chips[0]' }],
      chain: [{ id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1', destination: { kind: 'revision', ref: 'item-1@1' }, source: 'content._caseP13.chain[0]' }],
    },
    stages: [
      { id: 's1', label: 'Aprobar la proforma', state: 'neutral', word: 'Aprobada', settledAt: '2026-11-25T15:00:00.000Z', source: 'item.events[0]' },
      { id: 's2', label: 'Abrir el expediente', state: 'confirmed', word: 'Hecha', settledAt: '2026-11-26T15:00:00.000Z', source: 'operations.aggregates' },
      { id: 's3', label: 'Pedir el registro al fabricante', state: 'selected', word: null, settledAt: null, source: 'content._caseP13.currentStage' },
      { id: 's4', label: 'Confirmar el registro', state: 'later', word: null, settledAt: null, source: 'content._caseP13.stages[3]' },
      { id: 's5', label: 'Enviar la proforma al cliente', state: 'later', word: null, settledAt: null, source: 'content._caseP13.stages[4]' },
    ],
    currentStage: 3,
    summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
    piece: {
      kind: 'email',
      title: 'Correo a Calzados Serra Alta',
      facts: [
        { id: 'from', value: 'tomas@tallernorte.example', quoted: false, reference: true, source: 'content._caseP13.piece.facts[0].value' },
        { id: 'subject', value: 'Registro PF 7512-2026 v2 / OC 900412', quoted: true, reference: false, source: 'content._caseP13.piece.facts[1].value' },
        { id: 'language', value: 'Portugués', quoted: false, reference: false, source: 'content._caseP13.piece.facts[2].value' },
      ],
      attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB', source: 'content._caseP13.piece.attachment' },
      empty: null,
      source: 'content._caseP13.piece',
    },
    quantity: {
      total: 640,
      unit: 'pares',
      parts: [320, 200, 120],
      rows: [
        { id: 'line-1', amount: 320, reference: 'SA-4410', source: 'content.lines[0].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 1' },
        { id: 'line-2', amount: 200, reference: 'SA-4415', source: 'content.lines[1].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 2' },
        { id: 'line-3', amount: 120, reference: 'SA-5020', source: 'content.lines[2].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 3' },
      ],
      version: 'v2',
      context: 'Lista de precios 2026 v4',
      lessons: 2,
      source: 'content.lines',
    },
    sections: {
      leaves: [{ id: 'mail-out', label: 'Correo a Calzados Serra Alta', detail: null, pending: true, source: 'content._approvalEffects[0].recipient' }],
      written: [{ id: 'log', label: 'Renglón en el log del expediente 7412-2026', detail: null, pending: true, source: 'content._approvalEffects[0].written' }],
      open: [{ id: 'registration', label: 'Se espera a Calzados Serra Alta', detail: 'número de registro · recordatorio lun 1-dic 9:00', pending: null, source: 'item.doubts[0]' }],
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
      detail: { kind: 'item', ref: 'item-1' },
      source: 'buildApprovalPreview',
    },
    coverage: [],
  }
}

/** Mount the Mesa over the doubles it reads; the returned spies are the proof. */
async function mountMesa(input: {
  readonly projection?: CaseP13Projection | undefined
  readonly detail?: unknown
  readonly overview?: Record<string, unknown>
  readonly open?: boolean
  readonly defer?: boolean
} = {}) {
  const page = MESA_PAGE
  if (page === undefined) throw new Error('the board panel is not registered')
  window.sessionStorage.clear()
  const state = { status: 'ready', overview: { ...MESA_OVERVIEW, ...input.overview }, lastError: null, workflowTarget: null }
  const visited = { at: null, complete: false, newIds: [], resolvedIds: [], priorityChangedIds: [], counts: null }
  const boardApprove = vi.fn(async () => ({ ok: true, value: MESA_DETAIL }))
  const caseP13 = vi.fn(async () => {
    if (input.defer === true) await new Promise(resolve => { setTimeout(resolve, 60) })
    return { ok: true, value: input.projection }
  })
  const boardDetail = vi.fn(async () => {
    if (input.defer === true) await new Promise(resolve => { setTimeout(resolve, 60) })
    return { ok: true, value: input.detail ?? MESA_DETAIL }
  })
  const base: Record<string, unknown> = {
    t,
    useStore: (selector: (value: typeof state) => unknown) => selector(state),
    usePanelInfo: (selector: (info: { activePanelId: string }) => unknown) => selector({ activePanelId: 'faberloom-board' }),
    load: vi.fn(),
    boardAccounts: vi.fn(async () => ({ ok: true, value: [] })),
    noticeBanners: vi.fn(async () => ({ ok: true, value: [] })),
    boardLastVisit: vi.fn(async () => ({ ok: true, value: visited })),
    boardMarkVisit: vi.fn(async () => ({ ok: true, value: visited })),
    boardDetail,
    caseP13,
    boardApprove,
    boardIteration: vi.fn(async () => ({ ok: true, value: undefined })),
    boardEffectStatus: vi.fn(async () => ({ ok: true, value: null })),
    boardEffectAlerts: vi.fn(async () => ({ ok: true, value: [] })),
    boardEffectPolicy: vi.fn(async () => ({ ok: true, value: { actionTypes: [], reversalWindowMs: {} } })),
    // The card menu reads the reassign menu on open. A refused read is the
    // honest fixture: JSX spreads the props, so an unnamed command is absent.
    boardReassignMenu: vi.fn(async () => ({ ok: false, error: { message: 'sin menú de reasignación' } })),
    goToWorkspace: vi.fn(),
    openEmail: vi.fn(),
    openSurface: vi.fn(),
  }
  // Every other injected command is a double the test does not exercise; the
  // proxy keeps the fixture to the calls this screen actually makes.
  const props = new Proxy(base, {
    get(target, key) {
      if (!(key in target)) target[key as string] = vi.fn(async () => ({ ok: true, value: undefined }))
      return target[key as string]
    },
  })
  const Page = page
  const view = render(<Page {...props} />)
  // The Mesa list is one column and the case is a screen you open. Tests about
  // P13 open it with the same gesture a reader uses; the Mesa tests opt out.
  if (input.open !== false) {
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Revisar' })).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
  }
  return { ...view, boardApprove, caseP13 }
}

/** The frame the screen drew, or null for the legacy detail. */
function frameOf(container: HTMLElement): HTMLElement | null {
  return container.querySelector('[data-case-frame]')
}

describe('P13 · pantalla real', () => {
  it('opens the task detail when the projection has stages but no piece', async () => {
    const projection = projectionFixture()
    const { container, caseP13 } = await mountMesa({
      projection: {
        ...projection,
        piece: { kind: null, title: null, facts: [], attachment: null, empty: { reason: 'sin-pieza' }, source: 'content._caseP13.piece' },
        sections: { leaves: [], written: [], open: [] },
        decision: { ...projection.decision, effects: [], actions: [] },
      },
    })
    await waitFor(() => { expect(caseP13).toHaveBeenCalled() })
    await waitFor(() => { expect(container.querySelector('[data-zone="1"]')).not.toBeNull() })
    // A task without a prepared piece is not a hollow proposal frame.
    expect(frameOf(container)).toBeNull()
  })

  it('draws the six zones from caseP13 and keeps one filled control', async () => {
    const { container, caseP13 } = await mountMesa({ projection: projectionFixture() })
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    await waitFor(() => { expect(caseP13).toHaveBeenCalledWith('item-1') })

    const frame = frameOf(container) as HTMLElement
    const panel = within(frame)
    // The header, the five stages, the current piece, the three sections, the
    // certainty panel, and Decidir all come from the projection.
    expect(panel.getByRole('heading', { name: 'Pedido de Distribuidora Pacífico → proforma registrada' })).toBeTruthy()
    expect(panel.getByText('PF 7512-2026 v2')).toBeTruthy()
    expect(panel.getByRole('list', { name: 'Etapas del caso' }).children).toHaveLength(5)
    expect(panel.getByText('Pedir el registro al fabricante')).toBeTruthy()
    expect(panel.getByRole('heading', { name: 'Correo a Calzados Serra Alta' })).toBeTruthy()
    expect(panel.getByText('tomas@tallernorte.example')).toBeTruthy()
    expect(panel.getByRole('button', { name: 'Cantidades: 640 pares' })).toBeTruthy()
    expect(panel.getByText('640 pares = 320 + 200 + 120')).toBeTruthy()
    expect(panel.getByText('SA-4410')).toBeTruthy()
    expect(panel.getByText('82 %')).toBeTruthy()
    expect(panel.getByText('Se espera a Calzados Serra Alta')).toBeTruthy()

    const primary = panel.getAllByRole('button').filter(button => button.dataset.variant === 'primary')
    expect(primary).toHaveLength(1)
    expect(primary[0]?.textContent).toBe('Aprobar la etapa 3')
  })

  it('runs the existing approve command exactly once from the filled control', async () => {
    const { container, boardApprove } = await mountMesa({ projection: projectionFixture() })
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    const frame = frameOf(container) as HTMLElement
    fireEvent.click(within(frame).getByRole('button', { name: 'Aprobar la etapa 3' }))

    // One gesture: the filled control approves with the version and hash the
    // detail captured, without an intermediate confirmation panel.
    await waitFor(() => { expect(boardApprove).toHaveBeenCalledTimes(1) })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(boardApprove).toHaveBeenCalledWith('item-1', expect.objectContaining({
      artifactVersion: 1,
      artifactHash: 'h1',
      rowVersion: 2,
    }))
    // One filled control before and after; no second send.
    expect(within(frame).getAllByRole('button').filter(button => button.dataset.variant === 'primary')).toHaveLength(1)
  })

  it.each(['REVOKED', 'BLOCKED'] as const)('shows only the state line for a %s decision', async (state) => {
    const projection = projectionFixture()
    const blockReason = state === 'REVOKED'
      ? 'La etapa se descartó: la decisión ya no existe.'
      : 'La pieza no puede aprobarse.'
    const { container, boardApprove } = await mountMesa({
      projection: {
        ...projection,
        decision: {
          ...projection.decision,
          state,
          what: null,
          undoable: null,
          blockReason,
          effects: [],
          actions: [],
        },
      },
    })
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    const decide = within(frameOf(container) as HTMLElement).getByRole('group', { name: 'Decidir' })

    expect(decide.textContent).toBe(blockReason)
    expect(within(decide).queryAllByRole('button')).toHaveLength(0)
    expect(decide.querySelectorAll('[data-variant="primary"]')).toHaveLength(0)
    expect(decide.textContent).not.toContain('no disponible')
    expect(boardApprove).not.toHaveBeenCalled()
  })

  it('does not invent approval when an OFFERED projection carries no approve action', async () => {
    const projection = projectionFixture()
    const { container } = await mountMesa({
      projection: {
        ...projection,
        decision: { ...projection.decision, actions: [], blockReason: 'La aprobación no está disponible.' },
      },
    })
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    const decide = within(frameOf(container) as HTMLElement).getByRole('group', { name: 'Decidir' })

    expect(decide.textContent).toBe('La aprobación no está disponible.')
    expect(within(decide).queryAllByRole('button')).toHaveLength(0)
  })

  it('prints one reason per empty zone in the frame component', () => {
    const projection = projectionFixture()
    const pieceReason = 'el contenido no declara la pieza de la etapa'
    const quantityReason = 'la pieza no declara líneas con cantidad'
    const certaintyReason = 'no hay registro de certeza para esta propuesta'
    const decisionReason = 'La pieza no declara sus efectos: no hay nada que aprobar.'
    const hollow: CaseP13Projection = {
      ...projection,
      piece: { kind: null, title: null, facts: [], attachment: null, empty: { reason: 'sin-pieza' }, source: 'content._caseP13.piece' },
      quantity: { total: null, unit: null, parts: null, rows: [], version: 'v2', context: null, lessons: null, source: 'content.lines' },
      certainty: { ...projection.certainty, percent: null, reasons: null },
      decision: { ...projection.decision, state: 'BLOCKED', what: null, undoable: null, blockReason: decisionReason, effects: [], actions: [] },
      coverage: [
        { path: 'piece', source: 'content._caseP13.piece', reason: pieceReason },
        { path: 'quantity.rows', source: 'content.lines', reason: quantityReason },
        { path: 'quantity.context', source: 'content._caseP13.quantity.context', reason: 'ninguna fuente declara el contexto que leyó la propuesta' },
        { path: 'quantity.lessons', source: 'content._caseP13.quantity.lessons', reason: 'ninguna fuente declara cuántas lecciones usó la propuesta' },
        { path: 'certainty.percent', source: 'content._caseP13Certainty.percent', reason: certaintyReason },
        { path: 'decision.what', source: 'content._caseP13.decision.what', reason: 'ninguna fuente declara qué va a pasar' },
      ],
    }
    const data = caseP13DataOf(hollow, t)
    expect(data).not.toBeNull()
    // The component still prints one reason per empty zone; the Mesa is what
    // routes a task with no piece to its detail instead of this hollow frame.
    const { container } = render(<CaseP13 t={t} data={data as CaseP13Data} actions={makeActions()} />)
    const frame = container.querySelector('article') as HTMLElement
    const current = frame.querySelector('[data-zone="current"]') as HTMLElement
    const piece = current.querySelector('[data-piece]') as HTMLElement
    const quantity = current.lastElementChild as HTMLElement
    const support = within(frame).getByRole('tabpanel')
    const decide = within(frame).getByRole('group', { name: 'Decidir' })

    expect(piece.textContent).toBe(pieceReason)
    expect(quantity.textContent).toBe(quantityReason)
    expect(current.querySelectorAll('[data-missing="true"]')).toHaveLength(0)
    expect(current.textContent).not.toContain('no disponible')
    expect(support.querySelectorAll('[data-missing="true"]')).toHaveLength(1)
    expect(support.textContent).toContain(certaintyReason)
    expect(decide.textContent).toBe(decisionReason)
    expect(decide.querySelectorAll('[data-missing="true"]')).toHaveLength(0)
    expect(within(decide).queryAllByRole('button')).toHaveLength(0)
  })

  it('prints a missing certainty and a missing quantity as not available, never as zero', async () => {
    const projection = projectionFixture()
    const missing: CaseP13Projection = {
      ...projection,
      certainty: { ...projection.certainty, percent: null, reasons: null },
      quantity: {
        ...projection.quantity,
        total: null,
        parts: null,
        version: null,
        context: null,
        lessons: null,
        rows: [{ id: 'line-1', amount: null, reference: null, source: 'content.lines[0].quantity', sourceRef: null }],
      },
      coverage: [
        { path: 'certainty.percent', source: 'content._caseP13Certainty.percent', reason: 'no hay registro de certeza para esta propuesta' },
        { path: 'quantity.total', source: 'content.lines[].quantity', reason: 'falta un sumando: el total no se calcula' },
        { path: 'quantity.rows[0].amount', source: 'content.lines[0].quantity', reason: 'la línea no declara cantidad' },
      ],
    }
    const { container } = await mountMesa({ projection: missing })
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    const frame = frameOf(container) as HTMLElement

    // The certainty keeps its label, prints "not available", and names the gap.
    const support = within(frame).getByRole('tabpanel')
    expect(support.textContent).toContain('CERTEZA DE LA PROPUESTA')
    expect(support.textContent).toContain('no disponible')
    expect(support.textContent).toContain('no hay registro de certeza para esta propuesta')
    expect(support.textContent).not.toContain('0 %')

    // The quantity check has no total: the gap is printed and no zero appears as
    // an addend, a total, or a sum.
    expect(within(frame).getByRole('button', { name: 'Cantidades: no disponible' })).toBeTruthy()
    const current = frame.querySelector('[data-zone="current"]') as HTMLElement
    expect(current.textContent).toContain('falta un sumando: el total no se calcula')
    expect(current.textContent).toContain('la línea no declara cantidad')
    expect(current.textContent).not.toMatch(/(?:^|\s)0(?:\s|$)/u)
    expect(current.textContent).not.toContain('= 0')
  })

  it('keeps Decidir reachable when Historial or Dibujo opens', async () => {
    const { container } = await mountMesa({ projection: projectionFixture() })
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    const frame = frameOf(container) as HTMLElement
    const decide = within(frame).getByRole('group', { name: 'Decidir' })

    fireEvent.click(within(frame).getByRole('tab', { name: 'Historial' }))
    const history = within(frame).getByRole('tabpanel')
    expect(history.contains(decide)).toBe(false)
    expect(decide.parentElement?.lastElementChild).toBe(decide)
    expect(decide.closest('[aria-hidden="true"]')).toBeNull()

    fireEvent.click(within(frame).getByRole('tab', { name: 'Respaldo' }))
    fireEvent.click(within(frame).getByText('Dibujo'))
    expect(frame.textContent).toContain('Correo → Calzados Serra Alta')
    expect(decide.parentElement?.lastElementChild).toBe(decide)
    expect(within(decide).getByRole('button', { name: 'Aprobar la etapa 3' })).toBeTruthy()
  })

  it('falls back to the existing detail when the projection is absent', async () => {
    const { container } = await mountMesa({ projection: undefined })
    expect(await within(container).findByRole('heading', { name: 'Preparar proforma' })).toBeTruthy()
    expect(frameOf(container)).toBeNull()
    // The legacy detail keeps its own approve control.
    expect(within(container).getByRole('button', { name: es['action.approve'] })).toBeTruthy()
  })

  it('falls back when every zone is empty and only coverage gaps remain', async () => {
    const empty: CaseP13Projection = {
      ...projectionFixture(),
      header: { title: 'Preparar proforma', references: [], chips: [], chain: [] },
      stages: [],
      currentStage: null,
      summary: null,
      piece: { kind: null, title: null, facts: [], attachment: null, empty: { reason: 'sin-pieza' }, source: 'content._caseP13.piece' },
      quantity: { total: null, unit: null, parts: null, rows: [], version: null, context: null, lessons: null, source: 'content.lines' },
      sections: { leaves: [], written: [], open: [] },
      certainty: { percent: null, reasons: null, adjustment: { state: 'building', tag: 'por construir · E4' }, source: 'content._caseP13Certainty' },
      history: [],
      drawing: [],
      decision: { state: 'BLOCKED', what: null, undoable: null, blockReason: 'no hay pieza', effects: [], actions: [], detail: { kind: 'item', ref: 'item-1' }, source: 'buildApprovalPreview' },
      coverage: [{ path: 'stages', source: 'content._caseP13.stages', reason: 'ninguna fuente declara la cadena de etapas' }],
    }
    const { container } = await mountMesa({ projection: empty })
    expect(await within(container).findByRole('heading', { name: 'Preparar proforma' })).toBeTruthy()
    expect(frameOf(container)).toBeNull()
  })
})

describe('Mesa · lista de una columna y caso como pantalla', () => {
  it('keeps the order notice inside the rail and shows no case until a card opens', async () => {
    const { container } = await mountMesa({ open: false,
      projection: projectionFixture(),
      overview: { orderComplete: false, unscored: ['item-1'] },
    })
    await waitFor(() => { expect(screen.getByRole('note')).toBeTruthy() })

    const nav = screen.getByRole('navigation', { name: 'Cola' })
    // The notice and the queue travel in one rail: no sibling steals a grid
    // cell, and no detail renders beside or below the list before a gesture.
    expect(nav.parentElement?.contains(screen.getByRole('note'))).toBe(true)
    expect(frameOf(container)).toBeNull()
    expect(screen.getByText('Preparar proforma')).toBeTruthy()
  })

  it('prints the priority reason as the card why-line and never as a standalone badge', async () => {
    const { container } = await mountMesa({ open: false,
      projection: projectionFixture(),
      overview: {
        board: [{ ...MESA_OVERVIEW.board[0], priority: { effective: 8, reason: 'Vence mañana' } }],
      },
    })
    await waitFor(() => { expect(screen.getByText('Vence mañana')).toBeTruthy() })
    expect(container.querySelector('[class*="mesaPriorityScore"]')).toBeNull()
    // The v3 card reads meta, title and reason, in that DOM order.
    const nav = screen.getByRole('navigation', { name: 'Cola' })
    const body = within(nav).getByText('Preparar proforma').closest('button') as HTMLElement
    const parts = [...body.children].map(child => child.textContent)
    expect(parts[0]).toContain('Media')
    expect(parts[1]).toBe('Preparar proforma')
    expect(parts[2]).toBe('Vence mañana')
  })

  it('opens the case as its own screen when the card body is clicked', async () => {
    const { container } = await mountMesa({ open: false, projection: projectionFixture() })
    const nav = screen.getByRole('navigation', { name: 'Cola' })
    expect(frameOf(container)).toBeNull()
    const body = within(nav).getByText('Preparar proforma').closest('button') as HTMLElement
    fireEvent.click(body)
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    await waitFor(() => { expect(document.activeElement?.hasAttribute('data-case-frame')).toBe(true) })
    expect(screen.queryByRole('navigation', { name: 'Cola' })).toBeNull()
  })

  it('lands on Decidir when Revisar is clicked', async () => {
    const { container } = await mountMesa({ open: false, projection: projectionFixture() })
    await waitFor(() => { expect(screen.getByRole('navigation', { name: 'Cola' })).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    await waitFor(() => { expect(document.activeElement?.hasAttribute('data-case-decide')).toBe(true) })
  })

  it('returns to the queue from the case and hands focus back to the card', async () => {
    const { container } = await mountMesa({ open: false, projection: projectionFixture() })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    fireEvent.click(screen.getByRole('button', { name: '← Lo mío' }))
    await waitFor(() => { expect(frameOf(container)).toBeNull() })
    expect(screen.getByRole('navigation', { name: 'Cola' })).toBeTruthy()
    // The back control unmounts, so focus must land on the card that opened the
    // case, never on the document body.
    await waitFor(() => { expect(document.activeElement?.getAttribute('aria-current')).toBe('true') })
  })

  it('opens the case from the card menu priority row and focuses its control', async () => {
    await mountMesa({
      open: false,
      // A real projection exists, but the priority scale lives in the full
      // detail: the menu gesture must open that detail, not the P13 frame.
      projection: projectionFixture(),
      detail: {
        ...MESA_DETAIL,
        priority: {
          system: 5,
          effective: 5,
          reason: 'Vence mañana',
          base: { used: ['severity'], severity: 'MEDIUM', dueAt: null, dueInDays: null },
          coverage: { gaps: [], complete: true },
          adjustment: null,
          blocked: null,
        },
      },
    })
    await waitFor(() => { expect(screen.getByRole('navigation', { name: 'Cola' })).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de la tarea' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Prioridad/u }))
    // The menu names a control of the case, so the case opens instead of
    // leaving the reader on a queue with no priority control in it.
    await waitFor(() => { expect(screen.queryByRole('navigation', { name: 'Cola' })).toBeNull() })
    // The menu names the priority control of the case it opens: focus lands on
    // that control, not on the article and not on the queue it replaced.
    // The priority scale is the control the menu names, so the case opens in
    // the full detail and focus lands on that control, not on the article.
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Ajustar prioridad')
    })
  })

  it('keeps the Revisar destination when the detail and the projection are slow', async () => {
    const { container } = await mountMesa({ open: false, projection: projectionFixture(), defer: true })
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    await waitFor(() => { expect(document.activeElement?.hasAttribute('data-case-decide')).toBe(true) })
  })

  it('restores the case frame when the same item is reopened after a priority visit', async () => {
    const { container } = await mountMesa({
      open: false,
      projection: projectionFixture(),
      detail: {
        ...MESA_DETAIL,
        priority: {
          system: 5,
          effective: 5,
          reason: 'Vence mañana',
          base: { used: ['severity'], severity: 'MEDIUM', dueAt: null, dueInDays: null },
          coverage: { gaps: [], complete: true },
          adjustment: null,
          blocked: null,
        },
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de la tarea' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Prioridad/u }))
    await waitFor(() => { expect(document.activeElement?.getAttribute('aria-label')).toBe('Ajustar prioridad') })

    fireEvent.click(screen.getByRole('button', { name: '← Lo mío' }))
    await waitFor(() => { expect(screen.getByRole('navigation', { name: 'Cola' })).toBeTruthy() })

    // Reopening the same item must show the case frame again, and Revisar must
    // land on Decidir instead of the full detail the priority visit left open.
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }))
    await waitFor(() => { expect(frameOf(container)).not.toBeNull() })
    await waitFor(() => { expect(document.activeElement?.hasAttribute('data-case-decide')).toBe(true) })
  })
})
