/**
 * W3.5 · the six P13 piece variants. One board item per variant declares its
 * piece under the reserved frame key; the projection must return exactly that
 * variant, its title, its facts, and its attachment, and must never use the
 * empty state to hide content the item declared. Each variant also has a
 * declared piece with no title and no facts: the projection names the missing
 * data instead of inventing it from the artifact type, a neighbouring content
 * field, or an older revision.
 */
import { describe, expect, it } from 'vitest'
import type { FaberLoomBoardItem } from '@deepseek-ai/dsh-faberloom-board'
import { CASE_P13_CERTAINTY_KEY, CASE_P13_FRAME_KEY, projectCaseP13 } from '../src/case-p13.ts'
import type { CaseP13PieceKind } from '../src/types.ts'

const OWNER = 'compras@eguisa.example'
const ITEM_ID = 'pf-7512'
/** A digest the projection must never treat as a business reference. */
const ARTIFACT_HASH = 'e6fbbe5fa0ba39755f2293f5a0e7dc4b42457e8fd50081be100d54824433139e'

/** One declared fact, as the producer writes it. */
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

/**
 * The six variants, with the facts each one carries. Email and proforma and
 * AWB leave a file behind; the other three carry their data in the facts only.
 */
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

/** The content a prepared P13 case carries, with the piece a producer declares. */
function caseContent(piece: Record<string, unknown>): Record<string, unknown> {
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
        recipient: 'registro@calzados-serra-alta.example',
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
        { id: 'space-serra', label: 'Calzados Serra Alta', destination: { kind: 'space', ref: 'sp-serra-alta' } },
        { id: 'origin-mail', label: 'Origen: correo de Lucía Prado · 24-nov', destination: { kind: 'mail', ref: 'mail:1' } },
      ],
      chain: [
        { id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1 · 24-nov', destination: { kind: 'revision', ref: 'pf-7512@1' } },
        { id: 'solution-2', label: 'Solución 2 · PF 7512-2026 v2 · 25-nov', destination: { kind: 'revision', ref: 'pf-7512@2' } },
      ],
      stages: [
        { id: 's1', label: 'Aprobar la proforma', word: 'Aprobada', logCommand: 'approve' },
        { id: 's2', label: 'Abrir el expediente', word: 'Hecha', logCommand: 'effect.accepted' },
        { id: 's3', label: 'Pedir el registro al fabricante' },
        { id: 's4', label: 'Confirmar el registro' },
        { id: 's5', label: 'Enviar la proforma al cliente' },
      ],
      currentStage: 3,
      summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
      piece,
      quantity: { unit: 'pares', context: 'Lista de precios 2026 v4', lessons: 2 },
      decision: { what: '1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.' },
    },
    [CASE_P13_CERTAINTY_KEY]: { percent: 82, reasons: 'board:pf-7512/certeza' },
  }
}

/** The declared piece record of one spec, as content carries it. */
function declaredPiece(spec: PieceSpec): Record<string, unknown> {
  return {
    kind: spec.kind,
    title: spec.title,
    facts: spec.facts.map(fact => ({
      id: fact.id,
      value: fact.value,
      ...fact.quoted === true ? { quoted: true } : {},
      ...fact.reference === true ? { reference: true } : {},
    })),
    ...spec.attachment === undefined ? {} : { attachment: spec.attachment },
  }
}

/** The audit log the stages settle from. */
function caseEvents(): FaberLoomBoardItem['events'] {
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
      actor: OWNER,
      fromState: 'PENDIENTE_CRITERIO',
      toState: 'APROBADO',
      revision: 2,
      artifactHash: 'hash-v2',
      reason: null,
      at: '2026-11-25T13:22:00.000Z',
      data: null,
    },
    {
      id: 'ev-3',
      command: 'effect.accepted',
      actor: 'agent:outbox',
      fromState: 'APROBADO',
      toState: 'APROBADO',
      revision: 2,
      artifactHash: 'hash-v2',
      reason: null,
      at: '2026-11-27T09:00:00.000Z',
      data: null,
    },
  ]
}

/**
 * One board item, populated the way the board returns it: identity, title,
 * audit log, revision summaries, row version, state, and the content the
 * producer prepared.
 * @param content - the item's current content.
 * @param overrides - fields this case changes, if any.
 * @returns the item the projection reads.
 */
function boardItem(
  content: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
): FaberLoomBoardItem {
  return {
    id: ITEM_ID,
    ownerId: OWNER,
    companyId: 'co-sondel',
    spaceId: 'sp-serra-alta',
    routineId: 'routine-pedido-proforma',
    assigneeId: 'agent:mesa',
    actionType: 'mesa.decide',
    title: 'Pedido de Calzados Serra Alta → proforma PF 7512-2026',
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
    reminderAt: null,
    reminderConfirmed: false,
    dueAt: '2026-12-04T18:00:00.000Z',
    valueAmount: 12800,
    valueCurrency: 'USD',
    valueUsd: 12800,
    valueFxRate: null,
    valueFxSource: null,
    valueFxDate: null,
    dataClass: 'N2',
    dataClassProvisional: false,
    runId: 'run-1',
    idempotencyKey: null,
    businessKey: 'PF 7512-2026',
    sourceRef: 'mail:eguisa-1',
    origin: { kind: 'mail', ref: 'mail:eguisa-1' },
    evidence: ['mail:eguisa-1', 'oc:900412'],
    supersedesItemId: null,
    artifactType: 'proforma',
    accountRef: 'Eguisa',
    artifactHash: ARTIFACT_HASH,
    content,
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
        evidence: ['mail:eguisa-1'],
        content: null,
        documentRef: null,
        at: '2026-11-24T18:10:00.000Z',
      },
      {
        version: 2,
        summary: 'Propuesta v2 · aprobada por vos',
        evidence: ['mail:eguisa-1', 'pf:7512'],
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
    ...overrides,
  } as unknown as FaberLoomBoardItem
}

/** Project one item for the owner. */
function project(item: FaberLoomBoardItem) {
  return projectCaseP13({ requester: { id: OWNER, readOnly: false }, item })
}

describe('the six piece variants project from declared content', () => {
  it.each(PIECES.map(spec => [spec.kind, spec] as const))('projects the %s piece with its title, facts, and attachment', (kind, spec) => {
    const item = boardItem(caseContent(declaredPiece(spec)))
    const projection = project(item)
    const { piece } = projection

    // The variant is the one the content declares, even though the artifact
    // type names another variant.
    expect(item.artifactType).toBe('proforma')
    expect(piece.kind).toBe(kind)
    expect(piece.title).toBe(spec.title)
    expect(piece.facts.map(fact => [fact.id, fact.value, fact.quoted, fact.reference])).toEqual(
      spec.facts.map(fact => [fact.id, fact.value, fact.quoted === true, fact.reference === true]),
    )
    if (spec.attachment === undefined) {
      expect(piece.attachment).toBeNull()
    } else {
      expect(piece.attachment).toEqual({
        name: spec.attachment.name,
        size: spec.attachment.size,
        source: `content.${CASE_P13_FRAME_KEY}.piece.attachment`,
      })
    }

    // Declared content is never hidden behind the empty state or a client gap.
    expect(piece.empty).toBeNull()
    expect((piece as unknown as Record<string, unknown>)['gap']).toBeUndefined()
    expect(piece.source).toBe(`content.${CASE_P13_FRAME_KEY}.piece`)

    // Every field the piece reads was answered: no gap names a missing fact.
    expect(projection.coverage.filter(gap => gap.path === 'piece' || gap.path.startsWith('piece.facts'))).toEqual([])
  })

  it('reads the proforma variant from the artifact type only when the content names none', () => {
    const content = caseContent({ facts: [{ id: 'reference', value: 'PF 7512-2026 v2' }] })
    const projection = project(boardItem(content, { artifactType: 'proforma' }))

    expect(projection.piece.kind).toBe('proforma')
    expect(projection.piece.title).toBeNull()
    expect(projection.piece.facts.map(fact => fact.value)).toEqual(['PF 7512-2026 v2'])
  })
})

describe('a declared piece with no title and no facts names the missing data', () => {
  /**
   * One item whose declared piece names only its variant. The content also
   * carries a top-level title, sender, and subject, and the last revision
   * carries a title and a sender, so a derivation that ignored the declaration
   * would fill the piece from them.
   */
  function emptyDeclaredPiece(kind: CaseP13PieceKind): FaberLoomBoardItem {
    const content = caseContent({ kind })
    content['title'] = 'Título derivado'
    content['from'] = 'no-debe-salir@eguisa.example'
    content['subject'] = 'No debe salir'
    return boardItem(content, {
      revisions: [
        {
          version: 1,
          summary: 'Propuesta v1 · borrador del agente',
          evidence: ['mail:eguisa-1'],
          content: { title: 'Título de la revisión', from: 'revision@eguisa.example' },
          documentRef: null,
          at: '2026-11-24T18:10:00.000Z',
        },
        {
          version: 2,
          summary: 'Propuesta v2 · aprobada por vos',
          evidence: ['mail:eguisa-1', 'pf:7512'],
          content: { title: 'Título de la revisión v2', from: 'revision@eguisa.example' },
          documentRef: null,
          at: '2026-11-25T13:22:00.000Z',
        },
      ],
    })
  }

  it.each(PIECES.map(spec => spec.kind))('names the missing %s data instead of inventing it', (kind) => {
    const projection = project(emptyDeclaredPiece(kind))
    const { piece } = projection

    // The variant is still the declared one; nothing else is fabricated.
    expect(piece.kind).toBe(kind)
    expect(piece.title).toBeNull()
    expect(piece.facts).toEqual([])
    expect(piece.attachment).toBeNull()
    expect(piece.empty).toEqual({ reason: 'sin-datos' })
    expect(piece.source).toBe(`content.${CASE_P13_FRAME_KEY}.piece`)

    // No fact, title, or sender arrives from the artifact type, the top-level
    // content, or a revision.
    expect(piece.title).not.toBe('Título derivado')
    expect(piece.title).not.toBe('Título de la revisión v2')
    expect(piece.facts.some(fact => fact.value === 'no-debe-salir@eguisa.example')).toBe(false)
    expect(piece.facts.some(fact => fact.value === 'revision@eguisa.example')).toBe(false)

    if (kind === 'email') {
      // The email variant names the two facts it is missing, not silence.
      expect(projection.coverage).toContainEqual({
        path: 'piece.facts.from',
        source: `content.${CASE_P13_FRAME_KEY}.piece.facts`,
        reason: 'la pieza de correo no declara «from»',
      })
      expect(projection.coverage).toContainEqual({
        path: 'piece.facts.subject',
        source: `content.${CASE_P13_FRAME_KEY}.piece.facts`,
        reason: 'la pieza de correo no declara «subject»',
      })
    }
  })
})
