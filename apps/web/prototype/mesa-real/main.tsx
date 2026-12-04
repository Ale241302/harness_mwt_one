/**
 * The product's Mesa page over fixture data. Every control is the shipped one:
 * the queue, the gauge, the card body, Revisar and the P13 case it opens. The
 * Remote reads are doubles so the evidence needs no server and no real mail.
 */
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { FABERLOOM_SECTIONS } from '../../../../packages/client/ui-faberloom/src/client/panels.tsx'
import { es } from '../../../../packages/client/ui-faberloom/src/client/locales.ts'
import { projection } from './projection.ts'
import { paletteById } from '../../../../packages/client/ui-theme/src/theme-palettes.ts'
import '../../../../packages/client/ui-theme/src/styles/fonts.css'
import '../../../../packages/client/ui-theme/src/styles/design-platform.css'
import '../../../../packages/client/ui-theme/src/styles/app-type-scale.css'
import '../../../../packages/client/ui-theme/src/styles/base.css'

const params = new URLSearchParams(window.location.search)
const palette = paletteById(params.get('theme') === 'dark' ? 'dark' : 'light') ?? paletteById('light')
if (palette !== undefined) {
  for (const [name, value] of Object.entries(palette.tokens)) document.body.style.setProperty(name, value)
  document.body.style.backgroundColor = palette.ground
  document.body.toggleAttribute('data-ds-dark-theme', palette.colorScheme === 'dark')
  document.documentElement.style.colorScheme = palette.colorScheme
}

const t = (key: string, params: Record<string, unknown> = {}): string => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

const row = (id: string, title: string, severity: string | null, score: number | null, reason: string | null, spaceId: string) => ({
  id,
  title,
  status: 'waiting_approval',
  state: 'PENDIENTE_CRITERIO',
  column: 'TU_CRITERIO',
  rowVersion: 2,
  severity,
  routineId: null,
  spaceId,
  accountRef: 'eguisa',
  assigneeId: null,
  actionType: 'mesa.decide',
  artifactType: 'proforma',
  dueAt: null,
  valueUsd: null,
  hasCandidate: false,
  hasDraft: false,
  origin: 'mail',
  ...(score === null ? {} : { priority: { effective: score, system: score, reason } }),
})

const overview = {
  spaces: [
    { id: 'space-serra', title: 'Calzados Serra Alta' },
    { id: 'space-taller', title: 'Taller Norte' },
  ],
  agents: [],
  routines: [],
  memory: [],
  canWrite: true,
  boardError: null,
  orderComplete: false,
  unscored: ['item-4', 'item-5'],
  board: [
    row('item-1', 'Proforma PF 7512-2026 v2 · OC 900412 · Distribuidora Pacífico · Exp. 7412-2026', 'HIGH', 9, 'Vence hoy · 640 pares · USD 18.420', 'space-serra'),
    row('item-2', 'RES: FATURAMENTO // Orçamento frete Aéreo PF 7518-2026 B y PF 7519-2026 / Comercial Quetzal Guatemala', 'HIGH', 8, 'Flete aéreo cotizado USD 2.340 · 27 mensajes en el hilo', 'space-serra'),
    row('item-3', 'Llegaron los documentos del embarque AWB 999-1042-7730', 'MEDIUM', 8, 'El agente propone registrar el expediente 7419-2026 en Bitácora', 'space-taller'),
    row('item-4', 'Cierre del mes: falta el estado de cuenta de Banco Horizonte', null, null, null, 'space-taller'),
    row('item-5', 'Distribuidora Pacífico pregunta por la fecha de despacho de OC 900398', null, null, null, 'space-serra'),
  ],
}

const emptyProjection = {
  ...projection,
  piece: { kind: null, title: null, facts: [], attachment: null, empty: { reason: 'sin-pieza' }, source: 'content._caseP13.piece' },
  quantity: { ...projection.quantity, total: null, parts: null, rows: [], context: null, lessons: null },
  certainty: { ...projection.certainty, percent: null, reasons: null },
  decision: {
    ...projection.decision,
    state: 'REVOKED',
    actions: [],
    what: null,
    blockReason: 'La etapa se descartó: la decisión ya no existe.',
  },
}

const detail = {
  id: 'item-1', ownerId: 'owner@example.com', title: 'Proforma PF 7512-2026 v2', status: 'waiting_approval',
  state: 'PENDIENTE_CRITERIO', column: 'TU_CRITERIO', version: 1, rowVersion: 2, summary: 'Borrador',
  evidence: ['oc:505288'], origin: 'mail', documentRef: null, doubts: [], approvedRevision: null,
  stale: false, staleReason: null, severity: 'HIGH', severitySource: 'HUMAN', severityConfidence: null,
  dueAt: null, valueUsd: 18420, dataClass: 'N2', dataClassProvisional: false, artifactType: 'proforma',
  accountRef: 'eguisa', assigneeId: null, actionType: 'mesa.decide', autonomyLevel: 'SUPERVISADO',
  artifactHash: 'h1', runId: 'run-1', supersedesItemId: null, pendingCandidate: null, spaceId: 'space-serra',
  assignment: null, events: [], iterationId: null, iterationDraftKey: null, editDraft: null, effects: [],
  routineId: null, checks: [], checksDeclared: [], missingChecks: [], checksError: null, fieldOrigins: [],
  proposal: null, revisions: [], transferredDrafts: [],
}

const state = {
  status: params.get('cargando') === '1' ? 'loading' : 'ready',
  overview: params.get('cargando') === '1' ? null : overview,
  lastError: null,
  workflowTarget: null,
}
const visited = { at: null, complete: false, newIds: [], resolvedIds: [], priorityChangedIds: [], counts: null }
const ok = (value: unknown) => async () => ({ ok: true, value })

const base: Record<string, unknown> = {
  t,
  useStore: (selector: (value: typeof state) => unknown) => selector(state),
  usePanelInfo: (selector: (info: { activePanelId: string }) => unknown) => selector({ activePanelId: 'faberloom-board' }),
  load: async () => undefined,
  // Long real-shaped account names: the Vista selects must ellipsize, never
  // open a horizontal scrollbar in the popover.
  boardAccounts: ok([
    'eguisa',
    'Importaciones y Compras S. de R.L. (IMPORCOMP) · Honduras',
    'Jorge Alejandro Casierra Casanova — alejandro@muitowork.com (comprador del pedido de tienda MWT-0028-2025)',
  ]),
  noticeBanners: ok([]),
  boardLastVisit: ok(visited),
  boardMarkVisit: ok(visited),
  boardDetail: ok(detail),
  // ?vacia=1 draws the case of an item whose decision no longer exists: the
  // state the user reported as unreadable, with no live approval to offer.
  caseP13: ok(params.get('vacia') === '1' ? emptyProjection : projection),
  boardApprove: ok(detail),
  boardIteration: ok(undefined),
boardReviewTogether: ok({
  title: 'Revisar juntos',
  note: 'Cada fila decide una propuesta.',
  summary: { approved: 0, pending: 0, toReview: 0, blocked: 0 },
  rows: [],
  gestures: 0,
}),
  boardEffectStatus: ok(null),
  boardEffectAlerts: ok([]),
  boardEffectPolicy: ok({ actionTypes: [], reversalWindowMs: {} }),
  boardReassignMenu: ok({
    title: 'Reasignar agente · solo esta tarea',
    note: 'No cambia la definición del agente',
    rows: [
      { agentId: 'proformas', label: 'Proformas (actual)', current: true, check: null, gestures: 2, blocked: null },
      { agentId: 'recepcion', label: 'Recepción', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'pedidos', label: 'Revisión de pedidos', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'architect', label: 'Architect', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'reviewer', label: 'Code Reviewer', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'planner', label: 'Planner', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'e2e', label: 'E2e Runner', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'security', label: 'Security Reviewer', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'docs', label: 'Doc Updater', current: false, check: null, gestures: 2, blocked: null },
      { agentId: 'optimizer', label: 'Performance Optimizer', current: false, check: null, gestures: 2, blocked: null },
      {
        agentId: 'eguisa-revoked',
        label: 'Proformas Eguisa',
        current: false,
        check: null,
        gestures: 2,
        blocked: { code: 'AGENT_REVOKED', lock: true, reason: 'El agente fue revocado; no se puede asignar.' },
      },
      {
        agentId: 'other-space',
        label: 'Operador Marluvas',
        current: false,
        check: null,
        gestures: 2,
        blocked: { code: 'AGENT_OTHER_SPACE', lock: true, reason: 'El agente pertenece a otro espacio.' },
      },
    ],
  }),
  goToWorkspace: () => undefined,
  openEmail: () => undefined,
  openSurface: () => undefined,
}
const props = new Proxy(base, {
  get(target, key) {
    if (!(key in target)) target[key as string] = async () => ({ ok: true, value: undefined })
    return target[key as string]
  },
})

const Page = FABERLOOM_SECTIONS.find(section => section.id === 'faberloom-board')?.Page as
  ((props: Record<string, unknown>) => ReactElement) | undefined
if (Page === undefined) throw new Error('the Mesa page is not registered')
createRoot(document.getElementById('root') as HTMLElement).render(<Page {...props} />)
