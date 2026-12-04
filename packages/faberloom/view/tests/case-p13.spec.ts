/**
 * E3 · W3.5 · the P13 projection: the six zones of the case screen, each row
 * traced to the board item, its audit log, its operation aggregates, or a
 * declared content record. No field is filled from a neighbour, a missing source
 * returns null with a named coverage gap, a foreign item is absent, and every
 * read revalidates the item so a revocation reaches an open screen.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { approvalItemOf, buildApprovalPreview } from '@deepseek-ai/dsh-faberloom-board'
import { FaberLoomViewService } from '../src/index.ts'
import { CASE_P13_CERTAINTY_KEY, CASE_P13_FRAME_KEY, projectCaseP13 } from '../src/case-p13.ts'
import type { OperationAggregate } from '../src/operations.ts'
import type { CaseP13PieceKind, CaseP13Projection } from '../src/types.ts'

const OWNER = 'compras2@sondelsa.com'
const ITEM_ID = 'pf-7512'
const ARTIFACT_HASH = 'e6fbbe5fa0ba39755f2293f5a0e7dc4b42457e8fd50081be100d54824433139e'

/** The content a prepared P13 case carries, as the producer writes it. */
function caseContent(): Record<string, unknown> {
  return {
    orderRef: 'OC 900412',
    lines: [
      { sku: 'SA-4410', quantity: 320, unitPrice: 10 },
      { sku: 'SA-4415', quantity: 200, unitPrice: 10 },
      { sku: 'SA-5020', quantity: 120, unitPrice: 10 },
    ],
    _approvalEffects: [
      {
        id: 'mail-out',
        kind: 'mail',
        label: 'Correo a Calzados Serra Alta',
        recipient: 'registro@serra.example',
        reversible: false,
        written: 'Renglón en el log del expediente 7412-2026',
      },
      {
        id: 'task',
        kind: 'task',
        label: 'Tarea: recordatorio a los 3 días hábiles',
        recipient: 'mesa',
        reversible: true,
        written: 'Tarea en la Mesa',
      },
    ],
    [CASE_P13_FRAME_KEY]: {
      references: [
        { id: 'expediente', value: 'Expediente 7412-2026' },
        { id: 'pf', value: 'PF 7512-2026 v2' },
        { id: 'oc', value: 'OC 900412' },
      ],
      chips: [
        { id: 'space-serra', label: 'Calzados Serra Alta', destination: { kind: 'space', ref: 'sp-serra' } },
        { id: 'origin-mail', label: 'Origen: correo de Lucía Prado · 24-nov', destination: { kind: 'mail', ref: 'mail:1' } },
      ],
      chain: [
        { id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1 · 24-nov', destination: { kind: 'revision', ref: 'pf-7512@1' } },
        { id: 'solution-2', label: 'Solución 2 · PF 7512-2026 v2 · 25-nov', destination: { kind: 'revision', ref: 'pf-7512@2' } },
      ],
      stages: [
        { id: 's1', label: 'Aprobar la proforma', word: 'Aprobada', logCommand: 'approve' },
        { id: 's2', label: 'Abrir el expediente', word: 'Hecha', stage: 'abrir-expediente' },
        { id: 's3', label: 'Pedir el registro al fabricante' },
        { id: 's4', label: 'Confirmar el registro' },
        { id: 's5', label: 'Enviar la proforma al cliente' },
      ],
      currentStage: 3,
      summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
      piece: {
        kind: 'email',
        title: 'Correo a Calzados Serra Alta',
        facts: [
          { id: 'from', value: 'tomas@tallernorte.example', reference: true },
          { id: 'subject', value: 'Registro PF 7512-2026 v2 / OC 900412', quoted: true },
          { id: 'language', value: 'Portugués' },
        ],
        attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB' },
      },
      quantity: { unit: 'pares', context: 'Lista de precios 2026 v4', lessons: 2 },
      decision: { what: '1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.' },
    },
    [CASE_P13_CERTAINTY_KEY]: { percent: 82, reasons: 'board:pf-7512/certeza' },
  }
}

/** The audit log the stages settle from. */
function caseEvents(approveActor: string = OWNER): FaberLoomBoardItem['events'] {
  return [
    {
      id: 'ev-1',
      command: 'submit',
      actor: OWNER,
      fromState: null,
      toState: 'PENDIENTE_CRITERIO',
      revision: 1,
      artifactHash: 'hash-v1',
      reason: null,
      at: '2026-11-24T18:10:00.000Z',
      data: null,
    },
    {
      id: 'ev-2',
      command: 'approve',
      actor: approveActor,
      fromState: 'PENDIENTE_CRITERIO',
      toState: 'APROBADO',
      revision: 2,
      artifactHash: 'hash-v2',
      reason: null,
      at: '2026-11-25T13:22:00.000Z',
      data: null,
    },
  ]
}

/** The confirmed aggregate of the second stage. */
const CONFIRMED_STAGE: OperationAggregate = {
  itemId: ITEM_ID,
  stage: 'abrir-expediente',
  itemVersion: 2,
  total: 3,
  toRun: 0,
  confirmed: 3,
  failed: 0,
  toVerify: 0,
  inProgress: 0,
  toReconcile: 0,
  cancelled: 0,
  updatedAt: '2026-11-26T15:05:00.000Z',
}

/** One board item carrying what the projection reads. */
function boardItem(input: {
  readonly content?: Record<string, unknown>
  readonly overrides?: Record<string, unknown>
} = {}): FaberLoomBoardItem {
  return {
    id: ITEM_ID,
    ownerId: OWNER,
    companyId: 'co-sondel',
    spaceId: 'sp-serra',
    routineId: null,
    assigneeId: null,
    actionType: 'mesa.decide',
    title: 'Pedido de Distribuidora Pacífico → proforma registrada',
    status: 'waiting_approval',
    state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO',
    archivedAt: null,
    archivedReason: null,
    incidentKey: null,
    suspendedAt: null,
    suspensions: [],
    version: 2,
    rowVersion: 9,
    severity: 'HIGH',
    severitySource: 'HUMAN',
    severityConfidence: null,
    priorityAdjustment: null,
    dueAt: null,
    valueAmount: null,
    valueCurrency: null,
    valueUsd: 12800,
    valueFxRate: null,
    valueFxSource: null,
    valueFxDate: null,
    dataClass: 'N2',
    dataClassProvisional: false,
    runId: 'run-1',
    idempotencyKey: null,
    businessKey: 'PF 7512-2026',
    sourceRef: null,
    supersedesItemId: null,
    artifactType: 'proforma',
    accountRef: 'Distribuidora Pacífico',
    artifactHash: 'hash-v2',
    content: input.content ?? caseContent(),
    fieldOrigins: [
      { field: 'lines[0].quantity', source: 'mwt.order_lines', ref: 'OC_900412.pdf, p. 1, línea 1', at: '2026-11-24T18:00:00.000Z' },
      { field: 'lines[1].quantity', source: 'mwt.order_lines', ref: 'OC_900412.pdf, p. 1, línea 2', at: '2026-11-24T18:00:00.000Z' },
      { field: 'lines[2].quantity', source: 'mwt.order_lines', ref: 'OC_900412.pdf, p. 1, línea 3', at: '2026-11-24T18:00:00.000Z' },
    ],
    doubts: ['Se espera a Calzados Serra Alta el número de registro'],
    pendingCandidate: null,
    events: caseEvents(),
    discardReason: null,
    discardNote: null,
    iterationId: null,
    iterationDraftKey: null,
    iterationLockUntil: null,
    iterationLockGeneration: 0,
    iterationBaseVersion: null,
    iterationLockBy: null,
    iterationRoundCount: 0,
    revisions: [
      {
        version: 1,
        summary: 'Propuesta v1 · borrador del agente',
        evidence: ['mail:1'],
        content: null,
        documentRef: null,
        at: '2026-11-24T18:10:00.000Z',
      },
      {
        version: 2,
        summary: 'Propuesta v2 · aprobada por vos',
        evidence: ['mail:1', 'pf:7512'],
        content: null,
        documentRef: null,
        at: '2026-11-25T13:22:00.000Z',
      },
    ],
    approvedRevision: 2,
    stale: false,
    staleReason: null,
    effects: [],
    reviews: [],
    executionId: null,
    effectKey: null,
    reversalDeadline: null,
    executionOutcome: null,
    createdAt: '2026-11-24T18:10:00.000Z',
    updatedAt: '2026-11-25T13:22:00.000Z',
    ...input.overrides,
  } as unknown as FaberLoomBoardItem
}

/** Boot the view over a fake board and operation ledger. */
function harness(input: {
  readonly item?: FaberLoomBoardItem
  readonly aggregates?: readonly OperationAggregate[]
  readonly readOnly?: boolean
  readonly foreign?: boolean
} = {}) {
  const state = { item: input.item ?? boardItem() }
  const get = vi.fn(async (_actor: unknown, id: string) => {
    if (input.foreign === true || id !== ITEM_ID) throw new Error('faberloom: NO_ACCESS, the item is not this reader\'s')
    return state.item
  })
  const aggregates = vi.fn(async () => input.aggregates ?? [CONFIRMED_STAGE])
  const board = {
    get,
    operationLedger: vi.fn(async () => ({ list: vi.fn(async () => []), aggregates })),
  }
  const ctx = {
    faberloomSpaces: { list: vi.fn(async () => [{ id: 'sp-serra', title: 'Espacio sp-serra', parentId: null }]) },
    faberloomAgents: { listAgents: vi.fn(async () => []) },
    faberloomRoutines: { listRoutines: vi.fn(async () => []) },
    faberloomBoard: board,
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    get: () => undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, {
    ownerId: OWNER,
    role: 'client_b2b',
    companyId: 'co-sondel',
    readOnly: input.readOnly ?? false,
  })
  return { view, board, get, state }
}

/** Every row that carries a `source`, for the traceability assertion. */
function sourcedRows(projection: NonNullable<Awaited<ReturnType<FaberLoomViewService['caseP13']>>>): { readonly path: string; readonly source: string }[] {
  const rows: { readonly path: string; readonly source: string }[] = []
  projection.header.references.forEach((row, index) => { rows.push({ path: `header.references[${String(index)}]`, source: row.source }) })
  projection.header.chips.forEach((row, index) => { rows.push({ path: `header.chips[${String(index)}]`, source: row.source }) })
  projection.header.chain.forEach((row, index) => { rows.push({ path: `header.chain[${String(index)}]`, source: row.source }) })
  projection.stages.forEach((row, index) => { rows.push({ path: `stages[${String(index)}]`, source: row.source }) })
  projection.piece.facts.forEach((row, index) => { rows.push({ path: `piece.facts[${String(index)}]`, source: row.source }) })
  projection.quantity.rows.forEach((row, index) => { rows.push({ path: `quantity.rows[${String(index)}]`, source: row.source }) })
  for (const zone of ['leaves', 'written', 'open'] as const) {
    projection.sections[zone].forEach((row, index) => { rows.push({ path: `sections.${zone}[${String(index)}]`, source: row.source }) })
  }
  projection.history.forEach((row, index) => { rows.push({ path: `history[${String(index)}]`, source: row.source }) })
  projection.drawing.forEach((row, index) => { rows.push({ path: `drawing[${String(index)}]`, source: row.source }) })
  projection.decision.effects.forEach((row, index) => { rows.push({ path: `decision.effects[${String(index)}]`, source: row.source }) })
  rows.push({ path: 'certainty', source: projection.certainty.source })
  rows.push({ path: 'decision', source: projection.decision.source })
  return rows
}

describe('the six zones and their sources', () => {
  it('draws the six zones and traces every row to the record it comes from', async () => {
    const { view } = harness()
    const projection = await view.caseP13(ITEM_ID)
    expect(projection).toBeDefined()
    if (projection === undefined) return

    expect(projection.zones).toEqual(['header', 'stages', 'current', 'sections', 'side', 'decide'])
    expect(projection.header.title).toBe('Pedido de Distribuidora Pacífico → proforma registrada')
    expect(projection.header.references.map(row => [row.id, row.value, row.source])).toEqual([
      ['expediente', 'Expediente 7412-2026', `content.${CASE_P13_FRAME_KEY}.references[0].value`],
      ['pf', 'PF 7512-2026 v2', `content.${CASE_P13_FRAME_KEY}.references[1].value`],
      ['oc', 'OC 900412', `content.${CASE_P13_FRAME_KEY}.references[2].value`],
    ])
    expect(projection.header.chips.map(row => [row.id, row.label, row.destination])).toEqual([
      ['space-serra', 'Calzados Serra Alta', { kind: 'space', ref: 'sp-serra' }],
      ['origin-mail', 'Origen: correo de Lucía Prado · 24-nov', { kind: 'mail', ref: 'mail:1' }],
    ])
    expect(projection.header.chain).toHaveLength(2)
    expect(projection.summary).toBe('Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412')

    expect(projection.sections.leaves[0]).toMatchObject({
      id: 'mail-out',
      label: 'Correo a Calzados Serra Alta',
      detail: 'registro@serra.example',
      source: 'content._approvalEffects[0].recipient',
    })
    expect(projection.sections.written.map(row => [row.label, row.pending, row.source])).toEqual([
      ['Renglón en el log del expediente 7412-2026', true, 'content._approvalEffects[0].written'],
      ['Tarea en la Mesa', true, 'content._approvalEffects[1].written'],
    ])
    expect(projection.sections.open.map(row => [row.label, row.source])).toEqual([
      ['Se espera a Calzados Serra Alta el número de registro', 'item.doubts[0]'],
    ])
    expect(projection.history.map(row => [row.id, row.at, row.source])).toEqual([
      ['revision-1', '2026-11-24T18:10:00.000Z', 'item.revisions[0]'],
      ['revision-2', '2026-11-25T13:22:00.000Z', 'item.revisions[1]'],
    ])
    expect(projection.drawing.map(row => [row.effectId, row.destination, row.source])).toEqual([
      ['mail-out', 'registro@serra.example', 'content._approvalEffects[0]'],
      ['task', 'mesa', 'content._approvalEffects[1]'],
    ])
    expect(projection.certainty.source).toBe(`content.${CASE_P13_CERTAINTY_KEY}`)

    for (const row of sourcedRows(projection)) {
      expect(row.source.length, `${row.path} has no source`).toBeGreaterThan(0)
    }
  })
})

describe('references', () => {
  it('excludes artifact hashes from declared and derived reference lines', async () => {
    const content = caseContent()
    const frame = content[CASE_P13_FRAME_KEY] as Record<string, unknown>
    frame['references'] = [
      { id: 'artifact', value: ARTIFACT_HASH },
      { id: 'expediente', value: 'Expediente 7412-2026' },
      { id: 'pf', value: 'PF 7512-2026 v2' },
      { id: 'oc', value: 'OC 900412' },
      { id: 'sap', value: 'SAP 208300' },
    ]
    const declared = await harness({ item: boardItem({ content }) }).view.caseP13(ITEM_ID)
    expect(declared?.header.references.map(row => row.value)).toEqual([
      'Expediente 7412-2026',
      'PF 7512-2026 v2',
      'OC 900412',
      'SAP 208300',
    ])

    const derivedItem = boardItem({
      content: liveContent(),
      overrides: {
        sourceRef: ARTIFACT_HASH,
        revisions: [
          { version: 2, summary: 'Propuesta v2', evidence: [], content: null, documentRef: ARTIFACT_HASH, at: '2026-11-25T13:22:00.000Z' },
        ],
      },
    })
    const derived = await harness({ item: derivedItem }).view.caseP13(ITEM_ID)
    expect(derived?.header.references.map(row => row.value)).toEqual(['PF 7512-2026', 'OC 900412'])
    for (const projection of [declared, derived]) {
      expect(projection?.header.references.every(row => !/^[0-9a-f]{64}$/iu.test(row.value))).toBe(true)
    }
  })
})

describe('stages: a recorded decision is neutral, a system confirmation is green', () => {
  it('reads stage 1 neutral from the owner event and stage 2 confirmed from the aggregate', async () => {
    const { view } = harness()
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.stages.map(stage => stage.state)).toEqual(['neutral', 'confirmed', 'selected', 'later', 'later'])
    expect(projection.currentStage).toBe(3)
    expect(projection.stages[0]?.settledAt).toBe('2026-11-25T13:22:00.000Z')
    expect(projection.stages[0]?.source).toBe('item.events:approve')
    expect(projection.stages[0]?.word).toBe('Aprobada')
    expect(projection.stages[1]?.settledAt).toBe('2026-11-26T15:05:00.000Z')
    expect(projection.stages[1]?.source).toBe('operations.aggregates:abrir-expediente')
    expect(projection.stages[1]?.word).toBe('Hecha')
    expect(projection.stages[2]?.settledAt).toBeNull()
  })

  it('marks an event written by anything but the owner as the system confirmation', async () => {
    const { view } = harness({ item: boardItem({ overrides: { events: caseEvents('agent:mesa') } }) })
    const projection = await view.caseP13(ITEM_ID)
    expect(projection?.stages[0]?.state).toBe('confirmed')
  })

  it('never invents a date for a stage whose command never ran', async () => {
    const content = caseContent()
    const frame = content[CASE_P13_FRAME_KEY] as Record<string, unknown>
    frame['stages'] = [
      { id: 's1', label: 'Aprobar la proforma', word: 'Aprobada', logCommand: 'approve' },
      { id: 's2', label: 'Abrir el expediente', word: 'Hecha', logCommand: 'effect.accepted' },
      { id: 's3', label: 'Pedir el registro', word: 'Ahora' },
      { id: 's4', label: 'Confirmar el registro' },
      { id: 's5', label: 'Enviar la proforma' },
    ]
    const { view } = harness({ item: boardItem({ content }), aggregates: [] })
    const projection = await view.caseP13(ITEM_ID)
    expect(projection?.stages[1]?.state).toBe('later')
    expect(projection?.stages[1]?.settledAt).toBeNull()
  })
})

describe('quantity: addends with their exact source', () => {
  it('returns 320 + 200 + 120 with the page and line of each addend', async () => {
    const { view } = harness()
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.quantity.parts).toEqual([320, 200, 120])
    expect(projection.quantity.total).toBe(640)
    expect(projection.quantity.unit).toBe('pares')
    expect(projection.quantity.version).toBe('v2')
    expect(projection.quantity.context).toBe('Lista de precios 2026 v4')
    expect(projection.quantity.lessons).toBe(2)
    expect(projection.quantity.rows.map(row => [row.amount, row.reference, row.sourceRef, row.source])).toEqual([
      [320, 'SA-4410', 'OC_900412.pdf, p. 1, línea 1', 'content.lines[0].quantity'],
      [200, 'SA-4415', 'OC_900412.pdf, p. 1, línea 2', 'content.lines[1].quantity'],
      [120, 'SA-5020', 'OC_900412.pdf, p. 1, línea 3', 'content.lines[2].quantity'],
    ])
  })
})

describe('missing sources are null and named', () => {
  it('returns null for the certainty and the context, with a gap naming each source', async () => {
    const content = caseContent()
    Reflect.deleteProperty(content, CASE_P13_CERTAINTY_KEY)
    const frame = content[CASE_P13_FRAME_KEY] as Record<string, unknown>
    delete frame['quantity']
    const { view } = harness({ item: boardItem({ content }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.certainty.percent).toBeNull()
    expect(projection.certainty.reasons).toBeNull()
    expect(projection.quantity.unit).toBeNull()
    expect(projection.quantity.context).toBeNull()
    expect(projection.quantity.lessons).toBeNull()

    const gaps = projection.coverage.map(gap => [gap.path, gap.source])
    expect(gaps).toContainEqual(['certainty.percent', `content.${CASE_P13_CERTAINTY_KEY}.percent`])
    expect(gaps).toContainEqual(['certainty.reasons', `content.${CASE_P13_CERTAINTY_KEY}.reasons`])
    expect(gaps).toContainEqual(['quantity.unit', `content.${CASE_P13_FRAME_KEY}.quantity.unit`])
    expect(gaps).toContainEqual(['quantity.context', `content.${CASE_P13_FRAME_KEY}.quantity.context`])
    expect(gaps).toContainEqual(['quantity.lessons', `content.${CASE_P13_FRAME_KEY}.quantity.lessons`])
  })

  it('refuses to invent a total from a neighbouring number when a line states no quantity', async () => {
    const content = caseContent()
    content['total'] = 12800
    content['lines'] = [
      { sku: 'SA-4410', quantity: 320 },
      { sku: 'SA-4415' },
      { sku: 'SA-5020', quantity: 120 },
    ]
    const { view } = harness({ item: boardItem({ content }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.quantity.rows[1]?.amount).toBeNull()
    expect(projection.quantity.parts).toBeNull()
    expect(projection.quantity.total).toBeNull()
    expect(projection.quantity.total).not.toBe(12800)
    expect(projection.quantity.total).not.toBe(440)
    expect(projection.coverage).toContainEqual({
      path: 'quantity.total',
      source: 'content.lines[].quantity',
      reason: 'falta un sumando: el total no se calcula',
    })
  })

  it('keeps a restricted item out of the payload and says so', async () => {
    const { view } = harness({ item: boardItem({ overrides: { dataClass: 'N4' } }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.header.title).toBe('Pedido de Distribuidora Pacífico → proforma registrada')
    expect(projection.piece.facts).toEqual([])
    expect(projection.piece.empty?.reason).toBe('sin-pieza')
    expect(projection.quantity.rows).toEqual([])
    expect(projection.quantity.total).toBeNull()
    expect(projection.certainty.percent).toBeNull()
    expect(projection.coverage).toContainEqual({
      path: 'content',
      source: 'item.content',
      reason: 'clase de datos N3/N4: el contenido no se proyecta',
    })
  })
})

describe('authority', () => {
  it('denies a foreign item: it is absent, not an empty frame', async () => {
    const { view, get } = harness({ foreign: true })
    await expect(view.caseP13(ITEM_ID)).resolves.toBeUndefined()
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith(expect.objectContaining({ id: OWNER }), ITEM_ID)
  })

  it('revalidates on open: a revocation after the first read returns REVOKED', async () => {
    const item = boardItem()
    const { view } = harness({ item })
    const first = await view.caseP13(ITEM_ID)
    expect(first?.decision.state).toBe('OFFERED')
    expect(first?.decision.actions).toHaveLength(1)

    const mutable = item as unknown as { archivedAt: string | null }
    mutable.archivedAt = '2026-12-02T09:00:00.000Z'
    const second = await view.caseP13(ITEM_ID)
    expect(second?.decision.state).toBe('REVOKED')
    expect(second?.decision.actions).toEqual([])
    expect(second?.decision.blockReason).toBe('La etapa se descartó: la decisión ya no existe.')
  })
})

describe('the six piece variants', () => {
  const kinds: readonly CaseP13PieceKind[] = ['email', 'proforma', 'quote', 'awb', 'registry', 'notice']

  it('shares the frame across the six variants and declares each empty state', async () => {
    const zonesSeen: string[] = []
    for (const kind of kinds) {
      const content = caseContent()
      const frame = content[CASE_P13_FRAME_KEY] as Record<string, unknown>
      frame['piece'] = { kind, title: `Pieza ${kind}`, facts: [] }
      const { view } = harness({ item: boardItem({ content }) })
      const projection = await view.caseP13(ITEM_ID)
      if (projection === undefined) throw new Error(`the ${kind} variant must project`)

      expect(projection.piece.kind).toBe(kind)
      expect(projection.piece.empty).toEqual({ reason: 'sin-datos' })
      expect(projection.piece.facts).toEqual([])
      expect(projection.header.title.length).toBeGreaterThan(0)
      expect(projection.stages).toHaveLength(5)
      expect(projection.quantity.total).toBe(640)
      expect(projection.decision.actions).toHaveLength(1)
      zonesSeen.push(projection.zones.join(','))
    }
    expect(new Set(zonesSeen).size).toBe(1)
  })

  it('reads the variant from the artifact type when the content names none', async () => {
    const content = caseContent()
    const frame = content[CASE_P13_FRAME_KEY] as Record<string, unknown>
    frame['piece'] = { title: 'Cotización', facts: [{ id: 'subject', value: 'Cotización 900' }] }
    const { view } = harness({ item: boardItem({ content, overrides: { artifactType: 'cotizacion' } }) })
    const projection = await view.caseP13(ITEM_ID)
    expect(projection?.piece.kind).toBe('quote')
    expect(projection?.piece.empty).toBeNull()
  })
})

describe('the decision', () => {
  it('offers exactly one action and that action sends nothing', async () => {
    const { view } = harness()
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.decision.state).toBe('OFFERED')
    expect(projection.decision.actions).toHaveLength(1)
    expect(projection.decision.actions[0]).toEqual({ id: 'approve', kind: 'approve', effect: null })
    expect(projection.decision.actions[0]).not.toHaveProperty('send')
    expect(projection.decision.actions[0]).not.toHaveProperty('recipient')
    expect(projection.decision.effects).toHaveLength(2)
    expect(projection.decision.undoable).toBe(false)
    expect(projection.decision.what).toBe('1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.')
  })

  it('blocks a piece that declares no effects instead of offering a blind approve', async () => {
    const content = caseContent()
    Reflect.deleteProperty(content, '_approvalEffects')
    const { view } = harness({ item: boardItem({ content }) })
    const projection = await view.caseP13(ITEM_ID)
    expect(projection?.decision.state).toBe('BLOCKED')
    expect(projection?.decision.actions).toEqual([])
    expect(projection?.decision.blockReason).toBe('La pieza no declara sus efectos: no hay nada que aprobar.')
  })
})

/** The content a live item carries before any producer writes the frame record. */
function liveContent(): Record<string, unknown> {
  const content = caseContent()
  Reflect.deleteProperty(content, CASE_P13_FRAME_KEY)
  Reflect.deleteProperty(content, CASE_P13_CERTAINTY_KEY)
  return content
}

/** One audit event of the given command. */
function eventOf(command: string, at: string, actor: string = OWNER): FaberLoomBoardItem['events'][number] {
  return {
    id: `ev-${command}`,
    command,
    actor,
    fromState: null,
    toState: 'PENDIENTE_CRITERIO',
    revision: 2,
    artifactHash: 'hash-v2',
    reason: null,
    at,
    data: null,
  }
}

/**
 * Whether the six zones carry nothing a reader could act on, mirroring the
 * client adapter's fallback test without importing the client package.
 * @param projection - the projection under test.
 * @returns true when every zone is empty.
 */
function frameIsEmpty(projection: CaseP13Projection): boolean {
  const { header, piece, quantity, sections, certainty, decision } = projection
  return header.references.length === 0
    && header.chips.length === 0
    && header.chain.length === 0
    && projection.stages.length === 0
    && piece.title === null
    && piece.facts.length === 0
    && piece.attachment === null
    && quantity.rows.length === 0
    && quantity.total === null
    && sections.leaves.length === 0
    && sections.written.length === 0
    && sections.open.length === 0
    && certainty.percent === null
    && projection.history.length === 0
    && projection.drawing.length === 0
    && decision.what === null
    && decision.effects.length === 0
}

describe('the producer: zones derived when no frame record exists', () => {
  it('derives the five stages from the audit log, neutral for the decision and confirmed for the system', async () => {
    const events = [
      eventOf('submit', '2026-11-24T18:10:00.000Z'),
      eventOf('approve', '2026-11-25T13:22:00.000Z', 'agent:mesa'),
      eventOf('effect.accepted', '2026-11-27T09:00:00.000Z', 'agent:outbox'),
    ]
    const { view } = harness({ item: boardItem({ content: liveContent(), overrides: { events } }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.stages.map(stage => stage.id)).toEqual(['preparada', 'decision', 'efectos', 'cierre', 'archivo'])
    expect(projection.stages.map(stage => stage.state)).toEqual(['neutral', 'neutral', 'confirmed', 'selected', 'later'])
    expect(projection.stages.map(stage => stage.settledAt)).toEqual([
      '2026-11-24T18:10:00.000Z',
      '2026-11-25T13:22:00.000Z',
      '2026-11-27T09:00:00.000Z',
      null,
      null,
    ])
    expect(projection.stages[1]?.source).toBe('item.events:approve')
    expect(projection.stages[2]?.source).toBe('item.events:effect.accepted')
    expect(projection.currentStage).toBe(4)
  })

  it('keeps the chain waiting with a named gap when the item records no event', async () => {
    const { view } = harness({ item: boardItem({ content: liveContent(), overrides: { events: [] } }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.stages).toHaveLength(5)
    expect(projection.stages.every(stage => stage.settledAt === null)).toBe(true)
    expect(projection.stages[0]?.state).toBe('selected')
    expect(projection.currentStage).toBe(1)
    expect(projection.coverage).toContainEqual({
      path: 'stages.settledAt',
      source: 'item.events',
      reason: 'el ítem no registra eventos: ninguna etapa tiene una fecha registrada',
    })
  })

  it('derives the references and chips the item carries', async () => {
    const { view } = harness({ item: boardItem({ content: liveContent(), overrides: { sourceRef: 'mail:1' } }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.header.references.map(row => [row.id, row.value, row.source])).toEqual([
      ['pf', 'PF 7512-2026', 'item.businessKey'],
      ['oc', 'OC 900412', 'content.orderRef'],
      ['source', 'mail:1', 'item.sourceRef'],
    ])
    expect(projection.header.chips.map(row => [row.id, row.label, row.destination])).toEqual([
      ['space', 'sp-serra', { kind: 'space', ref: 'sp-serra' }],
      ['account', 'Distribuidora Pacífico', { kind: 'external', ref: 'Distribuidora Pacífico' }],
    ])
    expect(projection.coverage).toContainEqual({
      path: 'header.references.expediente',
      source: `content.${CASE_P13_FRAME_KEY}.references`,
      reason: 'ninguna fuente declara el expediente del caso',
    })
  })

  it('reads the quantity addends from the prepared revision content', async () => {
    const { view } = harness({ item: boardItem({ content: liveContent() }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.quantity.parts).toEqual([320, 200, 120])
    expect(projection.quantity.total).toBe(640)
    expect(projection.quantity.rows.map(row => [row.amount, row.reference, row.sourceRef, row.source])).toEqual([
      [320, 'SA-4410', 'OC_900412.pdf, p. 1, línea 1', 'content.lines[0].quantity'],
      [200, 'SA-4415', 'OC_900412.pdf, p. 1, línea 2', 'content.lines[1].quantity'],
      [120, 'SA-5020', 'OC_900412.pdf, p. 1, línea 3', 'content.lines[2].quantity'],
    ])
  })

  it('returns null and a gap, never a zero, when the content states no line items', async () => {
    const content = liveContent()
    Reflect.deleteProperty(content, 'lines')
    const { view } = harness({ item: boardItem({ content }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.quantity.rows).toEqual([])
    expect(projection.quantity.parts).toBeNull()
    expect(projection.quantity.total).toBeNull()
    expect(projection.quantity.total).not.toBe(0)
    expect(projection.coverage).toContainEqual({
      path: 'quantity.rows',
      source: 'content.lines',
      reason: 'la pieza no declara líneas con cantidad',
    })
  })

  it('reads the piece and its lines from the prepared revision when the current content is empty', async () => {
    const item = boardItem({
      content: {},
      overrides: {
        revisions: [
          { version: 1, summary: 'Propuesta v1', evidence: ['mail:1'], content: null, documentRef: null, at: '2026-11-24T18:10:00.000Z' },
          { version: 2, summary: 'Propuesta v2', evidence: ['mail:1'], content: liveContent(), documentRef: 'PF_7512-2026_v2.pdf', at: '2026-11-25T13:22:00.000Z' },
        ],
      },
    })
    const { view } = harness({ item })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.quantity.rows.map(row => row.source)).toEqual([
      'item.revisions[1].content.lines[0].quantity',
      'item.revisions[1].content.lines[1].quantity',
      'item.revisions[1].content.lines[2].quantity',
    ])
    expect(projection.quantity.total).toBe(640)
    expect(projection.piece.kind).toBe('proforma')
    expect(projection.piece.source).toBe('item.revisions[1].content')
    expect(projection.header.references).toContainEqual({
      id: 'document',
      value: 'PF_7512-2026_v2.pdf',
      source: 'item.revisions[1].documentRef',
    })
  })

  it('takes the decision from the approval preview field by field', async () => {
    const item = boardItem({ content: liveContent() })
    const preview = buildApprovalPreview(approvalItemOf(item))
    const { view } = harness({ item })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(preview.canApprove).toBe(true)
    expect(projection.decision.state).toBe('OFFERED')
    expect(projection.decision.blockReason).toBe(preview.blockReason)
    expect(projection.decision.undoable).toBe(preview.reversible)
    expect(projection.decision.effects.map(row => [row.id, row.kind, row.label, row.recipient, row.reversible, row.written])).toEqual(
      preview.effects.map(effect => [effect.id, effect.kind, effect.label, effect.recipient, effect.reversible, effect.written]),
    )

    const stale = boardItem({ content: liveContent(), overrides: { stale: true } })
    const stalePreview = buildApprovalPreview(approvalItemOf(stale))
    const blocked = await harness({ item: stale }).view.caseP13(ITEM_ID)
    expect(stalePreview.canApprove).toBe(false)
    expect(blocked?.decision.state).toBe('BLOCKED')
    expect(blocked?.decision.blockReason).toBe(stalePreview.blockReason)
    expect(blocked?.decision.actions).toEqual([])
  })

  it('reads no field the item does not carry', () => {
    const item = boardItem({ content: liveContent(), overrides: { origin: null } })
    const allowed = new Set(Object.keys(item))
    const guarded = new Proxy(item, {
      get(target, key, receiver) {
        if (typeof key === 'string' && !allowed.has(key)) {
          throw new Error(`read of a field the item does not carry: ${key}`)
        }
        return Reflect.get(target, key, receiver) as unknown
      },
    })
    expect(() => projectCaseP13({ requester: { id: OWNER, readOnly: false }, item: guarded })).not.toThrow()
    expect(() => (guarded as unknown as Record<string, unknown>)['stageChain']).toThrow('read of a field the item does not carry')
  })

  it('fills the frame of a live item so the screen does not fall back to the legacy detail', async () => {
    const { view } = harness({ item: boardItem({ content: liveContent() }) })
    const projection = await view.caseP13(ITEM_ID)
    if (projection === undefined) throw new Error('the item must project')

    expect(projection.stages.length).toBeGreaterThan(0)
    expect(projection.currentStage).not.toBeNull()
    expect(projection.header.references.length).toBeGreaterThan(0)
    expect(projection.header.chips.length).toBeGreaterThan(0)
    expect(projection.sections.leaves.length).toBeGreaterThan(0)
    expect(projection.sections.written.length).toBeGreaterThan(0)
    expect(projection.decision.effects.length).toBeGreaterThan(0)
    expect(frameIsEmpty(projection)).toBe(false)
    expect(projection.piece.kind).toBe('proforma')
    expect(projection.piece.empty).toEqual({ reason: 'sin-datos' })
    expect(projection.certainty.percent).toBeNull()
    expect(projection.coverage).toContainEqual({
      path: 'certainty.percent',
      source: `content.${CASE_P13_CERTAINTY_KEY}.percent`,
      reason: 'no hay registro de certeza para esta propuesta',
    })
  })
})
