// @vitest-environment jsdom
/* oxlint-disable typescript/no-unsafe-assignment -- the spec injects framework-shaped service doubles through `as never`. */
/** FaberLoom surface: identity tokens, brand name, real workspace reads, and panel switching. */
import { readFileSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { SlotTestRuntime } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { en as commonEn } from '@deepseek-ai/dsh-client-locale/src/locales/en.ts'
import { es as commonEs } from '@deepseek-ai/dsh-client-locale/src/locales/es.ts'
import { zh as commonZh } from '@deepseek-ai/dsh-client-locale/src/locales/zh.ts'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { resolveSlotLabel, type PropsRenderSlots, type PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { FaberLoomOverview } from '@deepseek-ai/dsh-faberloom-view/types'
import { apply, inject } from '../src/client/index.ts'
import { LOOK_STORAGE_KEY, lookClassName } from '../src/client/appearance.ts'
import { FABERLOOM_SECTIONS, resolveSectionNav, sectionBadge } from '../src/client/panels.tsx'
import { McpServersSection, type McpServersSectionInjected } from '../src/client/mcp-servers-section.tsx'
import { dayOf } from '../src/client/mesa-date.ts'
import { en as faberloomEn, es as faberloomEs, zh as faberloomZh, type FaberloomKey } from '../src/client/locales.ts'
import css from '../src/client/faberloom.module.css'

const CONVERSAR = 'faberloom-conversar' as MainPanelId
const BOARD = 'faberloom-board' as MainPanelId
const SPACES = 'faberloom-spaces' as MainPanelId
const MEMORY = 'faberloom-memory' as MainPanelId
const EMAIL = 'faberloom-email' as MainPanelId
const WORKFLOWS = 'faberloom-workflows' as MainPanelId
const ROUTINES = 'faberloom-routines' as MainPanelId
const SKILLS = 'faberloom-agents' as MainPanelId
const CONNECTIONS = 'faberloom-connections' as MainPanelId
const CONTEXT = 'faberloom-context' as MainPanelId

const OVERVIEW = {
  spaces: [{ id: 'space-1', title: 'Marluvas', parentId: null, agentId: 'agent-1', agentName: 'Proformas', workspaceId: 'ws-1' }],
  agents: [{ id: 'agent-1', name: 'Proformas', spaceIds: ['space-1'], detached: false, active: true }],
  board: [{
    id: 'item-1', title: 'Preparar proforma', status: 'waiting_approval', state: 'PENDIENTE_CRITERIO',
    column: 'TU_CRITERIO', rowVersion: 2, severity: 'MEDIUM', routineId: null, spaceId: null, accountRef: 'eguisa',
    assigneeId: 'agent-1', actionType: 'mesa.decide',
    artifactType: 'proforma', dueAt: null, valueUsd: null, hasCandidate: false, hasDraft: false,
  }],
  routines: [{ id: 'routine-1', name: 'Pedido a proforma', status: 'active' }],
  memory: [{ id: 'mem-1', kind: 'episodic', text: 'El precio de Eguisa se consulta antes de cotizar.', at: '2026-09-16T00:00:00Z' }],
  canWrite: true,
  boardError: null,
}

const EMPTY = { spaces: [], agents: [], board: [], routines: [], memory: [], canWrite: true, boardError: null }

const DETAIL = {
  id: 'item-1', title: 'Preparar proforma', status: 'waiting_approval', state: 'PENDIENTE_CRITERIO',
  column: 'TU_CRITERIO', version: 1, rowVersion: 2, summary: 'Borrador', evidence: ['oc:505288'], documentRef: null, doubts: [],
  approvedRevision: null, stale: false, staleReason: null, severity: 'MEDIUM', severitySource: 'HUMAN',
  severityConfidence: null, dueAt: null, valueUsd: 1200, dataClass: 'N2', dataClassProvisional: true,
  artifactType: 'proforma', accountRef: 'eguisa', assigneeId: 'agent-1', actionType: 'mesa.decide', autonomyLevel: 'SUPERVISADO', artifactHash: 'h1', runId: 'run-1', supersedesItemId: null,
  pendingCandidate: null, spaceId: null, iterationId: null, iterationDraftKey: null, editDraft: null,
  events: [], effects: [], routineId: null,
  checks: [], missingChecks: [], checksError: null, fieldOrigins: [], transferredDrafts: [], checksDeclared: [],
  proposal: null, revisions: [],
}

const IDLE_ATTEMPT = {
  phase: 'idle', iterationId: null, generation: 0, baseVersion: null, lockUntil: null, lockBy: null,
  renewalSeconds: 30, rounds: 0, roundLimit: 5, suggestRewrite: false,
  draftOutdated: false, candidatePending: false, draft: null, draftLinked: false,
}

const LIVE_ATTEMPT = {
  ...IDLE_ATTEMPT, phase: 'active', iterationId: 'iter-1', generation: 4, baseVersion: 1,
  lockUntil: new Date(Date.now() + 9 * 60_000).toISOString(), draftLinked: true,
  draft: {
    iterationId: 'iter-1', baseVersion: 1, summary: 'Borrador', evidence: [], outdated: false, archived: false,
    superseded: false, retained: true, updatedAt: '2026-10-28T10:00:00Z',
  },
}

const runtimes = new Set<SlotTestRuntime>()

afterEach(async () => {
  try {
    for (const runtime of runtimes) await runtime.dispose()
  } finally {
    runtimes.clear()
    cleanup()
    // The Mesa keeps its view and filters in sessionStorage (V3_08); one spec
    // must not inherit the view another one left.
    window.sessionStorage.clear()
    window.localStorage.clear()
  }
})

async function bench(
  overviewResult: unknown = { ok: true, value: OVERVIEW },
  spaceDetailResult: unknown = { ok: true, value: undefined },
  email: { drafts?: unknown[]; inbox?: unknown[]; folders?: unknown[]; signatures?: unknown[] } = {},
  memoryRows: unknown[] = [],
  panels: { skills?: unknown[]; connections?: unknown[]; mcpServers?: unknown[]; context?: unknown[] } = {},
) {
  const runtime = await SlotTestRuntime.create()
  runtimes.add(runtime)
  const locale = new LocaleRuntime(runtime.ctx)
  locale.setLocale('en')
  const theme = { overrideTokens: vi.fn(() => () => {}) }
  const layout = {
    selectPanel: vi.fn((activePanelId: MainPanelId | null) => { runtime.panelInfo.set({ activePanelId }) }),
    openFloatConversation: vi.fn(),
  }
  const overview = vi.fn(async () => overviewResult)
  const createSpace = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const deleteSpace = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const openSpaceWorkspace = vi.fn(async () => ({ ok: true, value: { registered: true, workspaceId: 'ws-1', title: 'Marluvas', sessions: 0 } }))
  const renameSpace = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const createAgent = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const renameAgent = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const deactivateAgent = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const purgeAgent = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const saveAgent = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const agentDetail = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: {
      id: 'agent-1', name: 'Proformas', responsibility: 'Prepara proformas', skills: ['mwt-admin'],
      tools: [], active: true, spaceId: 'space-1',
    },
  }))
  const deleteWorkflow = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const deleteBoardItem = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const createRoutine = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const setRoutineActive = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const remember = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const spaceMemory = vi.fn(async () => ({ ok: true, value: memoryRows }))
  const deleteSpaceMemory = vi.fn(async () => ({ ok: true, value: memoryRows }))
  const teachings = vi.fn(async () => ({ ok: true, value: [] }))
  const saveTeaching = vi.fn(async () => ({ ok: true, value: [] }))
  const activateTeaching = vi.fn(async () => ({ ok: true, value: [] }))
  const teachingHealth = vi.fn(async () => ({
    ok: true,
    value: { candidates: 0, active: 0, revoked: 0, captureFailures: 0, lastCaptureFailure: null },
  }))
  const editTeaching = vi.fn(async () => ({ ok: true, value: [] }))
  const revokeTeaching = vi.fn(async () => ({ ok: true, value: [] }))
  const discardTeaching = vi.fn(async () => ({ ok: true, value: [] }))
  const mergeTeachings = vi.fn(async () => ({ ok: true, value: [] }))
  const curationReport = vi.fn(async () => ({
    ok: true,
    value: {
      proposals: 0,
      approved: 0,
      discarded: 0,
      revoked: 0,
      superseded: 0,
      used: { teachings: 0, uses: 0 },
      corrections: { total: 0, edit: 0, answerDoubt: 0, iterate: 0 },
      repeated: { cases: 0, withSuggestion: null, withoutSuggestion: null, unknown: null },
    },
  }))
  const mwtWrites = vi.fn(async () => ({ ok: true, value: [] }))
  const mwtAuthorizeWrite = vi.fn(async () => ({ ok: true, value: { id: 'auth-1', proposalId: 'p1', scope: 'x' } }))
  const mwtExecuteWrite = vi.fn(async () => ({ ok: true, value: { id: 'p1', target: { label: 'PO' }, fields: [], ambiguities: [], status: 'written' } }))
  const mwtReconcileWrite = vi.fn(async () => ({ ok: true, value: { id: 'p1', target: { label: 'PO' }, fields: [], ambiguities: [], status: 'written' } }))
  const performance = vi.fn(async () => ({
    ok: true,
    value: { uses: 0, approved: 0, corrected: 0, agentFailures: 0, correctionsByCause: {}, correctionRate: null },
  }))
  const spaceDetail = vi.fn(async () => spaceDetailResult)
  const prepareHarness = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { root: '/work/marluvas', written: ['AGENTS.md'], pruned: [] } }))
  const spaceWorkspace = vi.fn(async () => ({ ok: true, value: { registered: true, workspaceId: 'ws-1', title: 'Marluvas', sessions: 0 } }))
  const spaceTree = vi.fn(async () => ({ ok: true, value: { root: '/work/marluvas', entries: [] } }))
  const readSpaceFile = vi.fn(async () => ({
    ok: true,
    value: { name: 'AGENTS.md', mediaType: 'text/markdown', bytes: 0, text: '', base64: null },
  }))
  const openSpaceFile = vi.fn(async () => ({ ok: true, value: { opened: true } }))
  const spaceLinks = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const linkSpace = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const unlinkSpace = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const searchSpaceSessions = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const setAgentPermission = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: { pausedRoutines: 0, level: 'supervisado' },
  }))
  const renameSpaceEntry = vi.fn(async () => ({ ok: true, value: undefined }))
  const deleteSpaceEntries = vi.fn(async () => ({ ok: true, value: { deleted: 1 } }))
  const archiveSpaceEntries = vi.fn(async () => ({ ok: true, value: { archiveId: 'batch', archived: ['doc.md'] } }))
  const restoreSpaceEntries = vi.fn(async () => ({ ok: true, value: { restored: ['doc.md'] } }))
  const moveSpaceEntry = vi.fn(async () => ({ ok: true, value: { movedTo: 'doc.md' } }))
  const costs = vi.fn(async () => ({
    ok: true,
    value: {
      currency: null, total: 0, records: 0, partial: false, since: null, at: '',
      byModel: [], byAgent: [], byTask: [],
    },
  }))
  const routineDetail = vi.fn(async () => ({
    ok: true,
    value: {
      id: 'routine-1', name: 'Pedido a proforma', status: 'active', version: 1, versions: [1], spaceId: null,
      intent: '', triggerKind: 'manual', triggerMatch: null, triggerTimezone: null, triggerDays: [],
      triggerWindowFrom: null, triggerWindowTo: null, triggerBusinessDays: false, maxConcurrency: null,
      steps: [], expectedResult: '', permissions: [], failurePolicy: 'review',
    },
  }))
  const boardDetail = vi.fn(async () => ({ ok: true, value: undefined }))
  // W3.5: the bench starts without a P13 projection, so every existing detail
  // test keeps reading the legacy zones; a test that wants the frame overrides it.
  const caseP13 = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const boardViews = vi.fn(async () => ({ ok: true, value: [] }))
  const boardClassify = vi.fn(async () => ({ ok: true, value: { classified: 3, failed: 0, remaining: 1 } }))
  const boardAccounts = vi.fn(async () => ({ ok: true, value: ['COMERCIALIZADORA UMMIE, S.A.', 'Sondel S.A.'] }))
  const boardAssignAgent = vi.fn(async () => ({ ok: true, value: undefined }))
  // W3.4: no open notice in the bench, and one flat reassign menu for a card.
  const noticeBanners = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const boardReassignMenu = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: {
      title: 'Reasignar agente · solo esta tarea',
      note: 'No cambia la definición del agente',
      flat: true,
      gestures: 2,
      rows: [],
    },
  }))
  const boardReassignTaskAgent = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const openTaskEntry = vi.fn(async () => ({ ok: true, value: { id: 'task-1', status: 'PREPARADO', origin: 'entry:test' } }))
  const boardArtifactUrl = vi.fn(async () => ({ ok: true, value: { url: 'https://example.test/bl.pdf' } }))
  const boardRouteInstruction = vi.fn(async (_id: string, text: string) => text.startsWith('@summary')
    ? { ok: true, value: [{ field: 'summary', value: text.split('=')[1]?.trim() ?? '' }] }
    : { ok: true, value: null })
  const boardSaveView = vi.fn(async () => ({ ok: true, value: [] }))
  const boardRemoveView = vi.fn(async () => ({ ok: true, value: [] }))
  const boardSetSeverity = vi.fn(async () => ({ ok: true, value: undefined }))
  const boardSetPriorityAdjustment = vi.fn(async () => ({ ok: true, value: undefined }))
  // W3.1's visit comparison: no previous visit in the bench, so counts are null.
  const boardLastVisit = vi.fn(async () => ({
    ok: true,
    value: { at: null, complete: false, newIds: [], resolvedIds: [], priorityChangedIds: [], counts: null },
  }))
  const boardMarkVisit = vi.fn(async () => ({
    ok: true,
    value: { at: '2026-11-26T18:10:00.000Z', complete: true, newIds: [], resolvedIds: [], priorityChangedIds: [], counts: { new: 0, resolved: 0, priority: 0 } },
  }))
  const boardVisitList = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const ARCHIVED_ROW = {
    ...OVERVIEW.board[0], id: 'item-archived', title: 'Pedido archivado',
    archivedAt: '2026-11-20T10:00:00.000Z',
  }
  // Reopening an item removes it from the recovery list, as the board's next
  // read answers; a static list would let a restored row reappear.
  let restored = false
  const boardArchivedItems = vi.fn(async (): Promise<unknown> => ({ ok: true, value: restored ? [] : [ARCHIVED_ROW] }))
  const boardRestoreItem = vi.fn(async (): Promise<unknown> => {
    restored = true
    return { ok: true, value: OVERVIEW.board }
  })
  const boardSaveEdits = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { detail: null, correctionError: null },
  }))
  const boardApprove = vi.fn(async () => ({ ok: true, value: undefined }))
  const boardApproveWithEdits = vi.fn(async () => ({ ok: true, value: undefined }))
  const boardDiscard = vi.fn(async () => ({ ok: true, value: undefined }))
  const boardResolveCandidate = vi.fn(async () => ({ ok: true, value: undefined }))
  const boardAssignWorkspace = vi.fn(async () => ({ ok: true, value: undefined }))
  // W3.6: the three wired gestures read and write through these remotes.
  const boardSetReminder = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { at: null, version: 5, confirmed: true },
  }))
  const boardSpaceLessRows = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { rows: [], destinations: [] },
  }))
  const boardAssignWorkspaceBatch = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { rows: [], applied: 0, conflicted: 0, blocked: 0, stale: 0 },
  }))
  const boardReviewTogether = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: { title: 'Revisar juntos', note: 'Resultado por fila, sin Aprobar todo', summary: { approved: 0, pending: 0, toReview: 0, blocked: 0 }, rows: [], gestures: 0 },
  }))
  const boardDecideReviewRow = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { id: 'item-1', decision: 'skipped', version: null, recordedAt: '2026-12-02T12:00:00.000Z', warningConfirmed: false },
  }))
  const boardEvents = vi.fn(async () => ({ ok: true, value: [] }))
  const boardGetDraft = vi.fn(async (): Promise<unknown> => ({ ok: true, value: null }))
  const boardSaveDraft = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { revision: 1, writerSession: 'tab', changes: {} } }))
  const boardTakeDraft = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { revision: 2, writerSession: 'tab', changes: {} } }))
  const boardDiscardDraft = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const boardRevalidate = vi.fn(async () => ({ ok: true, value: undefined }))
  const boardIteration = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const boardIterationContext = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const boardIterationStart = vi.fn(async (): Promise<unknown> => ({ ok: true, value: LIVE_ATTEMPT }))
  const boardIterationSaveDraft = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { summary: 'Borrador', baseVersion: 1, linked: true },
  }))
  const boardIterationApply = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { iteration: IDLE_ATTEMPT, correctionError: null },
  }))
  const boardIterationRenew = vi.fn(async (): Promise<unknown> => ({ ok: true, value: LIVE_ATTEMPT }))
  const boardIterationPause = vi.fn(async (): Promise<unknown> => ({ ok: true, value: IDLE_ATTEMPT }))
  const boardIterationCancel = vi.fn(async (): Promise<unknown> => ({ ok: true, value: IDLE_ATTEMPT }))
  const boardIterationResume = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { status: 'started', iteration: LIVE_ATTEMPT, differences: [] },
  }))
  const boardIterationRecover = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { status: 'started', iteration: LIVE_ATTEMPT, differences: [] },
  }))
  const boardIterationDraft = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { draft: null, differences: [] },
  }))
  const boardApproveWithExecution = vi.fn(async (): Promise<unknown> => ({ ok: true, value: DETAIL }))
  const boardEffectStatus = vi.fn(async (): Promise<unknown> => ({ ok: true, value: null }))
  const boardEffectAlerts = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const boardEffectPolicy = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { actionTypes: ['mail.send'], reversalWindowMs: { 'mail.send': 900_000 } },
  }))
  const boardEffectRevert = vi.fn(async (): Promise<unknown> => ({ ok: true, value: DETAIL }))
  const boardEffectRetry = vi.fn(async (): Promise<unknown> => ({ ok: true, value: DETAIL }))
  const boardEffectReconcile = vi.fn(async (): Promise<unknown> => ({ ok: true, value: DETAIL }))
  const boardEffectProbe = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: effectStatus({ probe: true, executionOutcome: 'DESCONOCIDO' }),
  }))
  const boardEffectAdminClose = vi.fn(async (): Promise<unknown> => ({
    ok: true, value: { detail: DETAIL, createdId: null },
  }))
  const boardSignatures = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const boardSignatureStatus = vi.fn(async (): Promise<unknown> => ({ ok: true, value: null }))
  const boardSignatureIssue = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const boardSignatureRevoke = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const setBoardRoutine = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const emailDrafts = vi.fn(async () => ({ ok: true, value: email.drafts ?? [] }))
  const saveEmailDraft = vi.fn(async () => ({
    ok: true,
    value: { id: 'draft-1', to: [], cc: [], bcc: [], account: null, attachments: [], references: [], revision: 'rev-1', subject: 'Propuesta', text: 'cuerpo', html: '', status: 'draft', aiText: null, inReplyTo: null, spaceId: null, createdAt: '2026-09-27T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z' },
  }))
  const emailInbox = vi.fn(async () => ({
    ok: true,
    value: {
      rows: email.inbox ?? [],
      failures: [] as { account: string | null; connectionId: string | null; message: string }[],
      total: email.inbox?.length ?? 0,
      page: 1,
      pageSize: 50,
      hasNext: false,
    },
  }))
  const emailFolders = vi.fn(async () => ({ ok: true, value: email.folders ?? [] }))
  const emailRead = vi.fn(async () => ({ ok: true, value: { account: 'alejandro@muitowork.com', text: 'cuerpo', html: null, attachments: [] } }))
  const emailImage = vi.fn(async () => ({ ok: true, value: { mediaType: 'image/png', dataBase64: 'aW1n' } }))
  const emailMarkSeen = vi.fn(async () => ({ ok: true, value: true }))
  const emailTrash = vi.fn(async () => ({ ok: true, value: { movedTo: 'Trash' } }))
  const emailMove = vi.fn(async () => ({ ok: true, value: { movedTo: 'Archive' } }))
  const emailRestore = vi.fn(async () => ({ ok: true, value: { movedTo: 'INBOX' } }))
  const emailVoice = vi.fn(async () => ({ ok: true, value: [] }))
  const emailSignatures = vi.fn(async () => ({ ok: true, value: email.signatures ?? [] }))
  const saveEmailSignature = vi.fn(async () => ({ ok: true, value: null }))
  const deleteEmailSignature = vi.fn(async () => ({ ok: true, value: true }))
  const emailPolicy = vi.fn(async () => ({ ok: true, value: { enabled: false, cleanSends: 0, threshold: 3 } }))
  const saveEmailPolicy = vi.fn(async () => ({ ok: true, value: { enabled: false, cleanSends: 0, threshold: 3 } }))
  const emailDraftWithAi = vi.fn(async () => ({ ok: true, value: undefined }))
  const learnFromEmail = vi.fn(async () => ({ ok: true, value: {} }))
  const sendEmailDraft = vi.fn(async () => ({ ok: true, value: [] }))
  const emailSendIntents = vi.fn(async () => ({ ok: true, value: [] }))
  const emailResolveSend = vi.fn(async () => ({
    ok: true,
    value: {
      draftId: 'draft-1', revision: 'rev', status: 'sent', to: [], cc: [], bcc: [],
      subject: 'Propuesta', messageId: null, error: null, createdAt: '', updatedAt: '',
    },
  }))
  const deleteEmailDraft = vi.fn(async () => ({ ok: true, value: [] }))
  const draftSessionHistory = vi.fn(async () => ({ ok: true, value: [] }))
  const draftRestore = vi.fn(async () => ({ ok: true, value: null }))
  const draftSpaceSuggestion = vi.fn(async () => ({
    ok: true, value: { kind: 'wait', revision: 'rev', evidence: [] },
  }))
  const mwtStatus = vi.fn(async () => ({
    ok: true,
    value: { ownerId: '', role: '', companyId: null, companyIds: [], companies: [], servers: [] },
  }))
  const mwtConnect = vi.fn(async () => ({ ok: true, value: { email: 'operator@example.com', companies: [] } }))
  const mwtDisconnect = vi.fn(async () => ({ ok: true, value: 0 }))
  const saveSpace = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const saveRoutine = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const routineDraft = vi.fn(async () => ({ ok: true, value: undefined }))
  const testRoutineDraft = vi.fn(async () => ({
    ok: true,
    value: { routineId: 'routine-1', hash: 'abc', cases: [{ proposed: { status: 'simulated', steps: [] }, actual: null }] },
  }))
  const discardRoutineDraft = vi.fn(async () => ({ ok: true, value: true }))
  const removeRoutine = vi.fn(async () => ({ ok: true, value: OVERVIEW }))
  const executions = vi.fn(async () => ({ ok: true, value: [] }))
  const spaceAutonomy = vi.fn(async () => ({ ok: true, value: [] }))
  const startRoutine = vi.fn(async () => ({ ok: true, value: [] }))
  const tickRoutine = vi.fn(async () => ({ ok: true, value: [] }))
  const reconcileExecution = vi.fn(async () => ({ ok: true, value: [] }))
  const cancelExecutionEffect = vi.fn(async () => ({ ok: true, value: [] }))
  const connections = vi.fn(async () => ({ ok: true, value: panels.connections ?? [] }))
  const skills = vi.fn(async () => ({ ok: true, value: panels.skills ?? [] }))
  const contextEntries = vi.fn(async () => ({ ok: true, value: panels.context ?? [] }))
  const contextVersions = vi.fn(async () => ({ ok: true, value: [] }))
  const contextAction = vi.fn(async () => ({ ok: true, value: panels.context ?? [] }))
  const saveConnection = vi.fn(async () => ({ ok: true, value: [] }))
  const removeConnection = vi.fn(async () => ({ ok: true, value: [] }))
  const probeConnection = vi.fn(async () => ({ ok: true, value: { ok: true, detail: 'ok' } }))
  const spaceConnections = {
    list: vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] })),
    catalog: vi.fn(async (): Promise<unknown> => ({ ok: true, value: { items: [], total: 0 } })),
    register: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
    request: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
    decide: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
    revoke: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
    history: vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] })),
    version: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
    fingerprint: vi.fn(async (): Promise<unknown> => ({ ok: true, value: 'fingerprint' })),
    provenance: vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] })),
    inheritances: vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] })),
    inheritanceFingerprint: vi.fn(async (): Promise<unknown> => ({ ok: true, value: { fingerprint: 'fingerprint', entry: undefined } })),
    decideInheritance: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
    revokeInheritance: vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined })),
  }
  const workflowOverview = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const workflowDetail = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: {
      id: 'wf1', name: 'flujo', status: 'draft', version: 1, routineId: null,
      valid: true, problems: [], maxConcurrency: null, nodesList: [], edgesList: [],
    },
  }))
  const createWorkflow = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const saveWorkflow = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const addNode = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const updateNode = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const removeNode = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const connectNode = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const disconnectNode = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const setWorkflowStatus = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const workflowRuns = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const spaceTopology = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: { spaces: [], agents: [], connections: [], workspaces: [] },
  }))
  const exportWorkflow = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { format: 'json', content: '{}' } }))
  const routineWorkflowLinks = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const setWorkflowConcurrency = vi.fn(async (): Promise<unknown> => ({ ok: true, value: undefined }))
  const shareWorkflow = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const shareSpace = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const resourceShares = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const revokeShareGrant = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const executionHealth = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { ownerId: '', routines: [], totals: { runs: 0, failures: 0, needsReview: 0, waiting: 0, retries: 0, deadLettered: 0, alerts: 0 } } }))
  const workflowTemplates = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const createWorkflowFromTemplate = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const importWorkflow = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const setMemoryVisibility = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const setWorkflowVisibility = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const saveSkill = vi.fn(async (_name: string, _markdown: string): Promise<unknown> => ({ ok: true, value: panels.skills ?? [] }))
  const skillMarkdown = vi.fn(async (_name: string): Promise<unknown> => ({ ok: true, value: '---\nname: mwt-admin-builder-crear\ndescription: Crea una orden de compra\n---\n\nCuerpo.\n' }))
  const setRoutineVisibility = vi.fn(async (): Promise<unknown> => ({ ok: true, value: OVERVIEW }))
  const captureSpaceSessions = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const spaceSessions = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const spaceSessionContent = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: { sessionId: 's1', ownerId: 'o@x', spaceId: 'sp', title: 't', workspaceId: null, createdAt: 'c', updatedAt: 'u', messageCount: 0, origin: 'owner', content: '' },
  }))
  const removeSpaceSession = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const syncContext = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const workflowPendingChanges = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const acceptWorkflowChange = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const rejectWorkflowChange = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const saveSpaceAttachment = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { files: [] } }))
  const sendSpaceFileByEmail = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { messageId: '<m@x>', accepted: [] } }))
  const exportSpaceViewToFolder = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { path: '/tmp/x', bytes: 1 } }))
  const mcpServers = vi.fn(async (): Promise<unknown> => ({ ok: true, value: panels.mcpServers ?? [] }))
  const mcpTokens = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const saveMcpServer = vi.fn(async (): Promise<unknown> => ({ ok: true, value: panels.mcpServers ?? [] }))
  const removeMcpServer = vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] }))
  const probeMcpServer = vi.fn(async (): Promise<unknown> => ({ ok: true, value: { ok: true, tools: [] } }))
  const proposeWork = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: {
      title: 'Preparar la cotización de Eguisa',
      spaceId: 'space-1',
      suggestedAgents: [{ id: 'agent-1', name: 'Comercial' }],
      suggestedSteps: ['Revisar la OC', 'Preparar la proforma'],
    },
  }))
  const experienceFor = vi.fn(async (): Promise<unknown> => ({
    ok: true,
    value: { kind: 'abstain', sources: [], conflicts: [], missing: [] },
  }))
  const faberloomView = {
    overview, createSpace, deleteSpace, openSpaceWorkspace, renameSpace, createAgent, renameAgent,
    deactivateAgent, deleteBoardItem, createRoutine, setRoutineActive, remember,
    purgeAgent, saveAgent, agentDetail, deleteWorkflow,
    spaceDetail, spaceWorkspace, spaceTree, readSpaceFile, openSpaceFile, renameSpaceEntry, deleteSpaceEntries,
    archiveSpaceEntries, restoreSpaceEntries, moveSpaceEntry, costs,
    spaceLinks, linkSpace, unlinkSpace, searchSpaceSessions, setAgentPermission,
    saveSpace, routineDetail, saveRoutine, routineDraft, testRoutineDraft, discardRoutineDraft, boardDetail, caseP13, boardViews,
    boardSaveView, boardRemoveView, boardRouteInstruction, boardClassify, boardAccounts, boardAssignAgent, openTaskEntry,
    noticeBanners, boardReassignMenu, boardReassignTaskAgent,
    boardArtifactUrl, setBoardRoutine, prepareHarness,
    boardSetSeverity, boardSetPriorityAdjustment, boardLastVisit, boardMarkVisit, boardVisitList,
    boardArchivedItems, boardRestoreItem,
    boardSaveEdits, boardApprove, boardApproveWithEdits, boardDiscard, boardResolveCandidate,
    boardAssignWorkspace, boardEvents, boardGetDraft, boardSaveDraft, boardTakeDraft, boardDiscardDraft, boardRevalidate,
    boardSetReminder, boardSpaceLessRows, boardAssignWorkspaceBatch, boardReviewTogether, boardDecideReviewRow,
    boardIteration, boardIterationContext, boardIterationStart, boardIterationSaveDraft, boardIterationApply,
    boardIterationRenew, boardIterationPause, boardIterationCancel, boardIterationResume, boardIterationRecover,
    boardIterationDraft,
    boardApproveWithExecution, boardEffectStatus, boardEffectAlerts, boardEffectPolicy,
    boardEffectRevert, boardEffectRetry, boardEffectReconcile, boardEffectProbe, boardEffectAdminClose,
    boardSignatures, boardSignatureStatus, boardSignatureIssue, boardSignatureRevoke,
    removeRoutine, executions, spaceAutonomy, startRoutine, tickRoutine, reconcileExecution, cancelExecutionEffect,
    emailDrafts, emailInbox, emailRead, emailImage, emailMarkSeen, emailTrash, emailMove, emailRestore,
    sendEmailDraft, emailSendIntents, emailResolveSend, deleteEmailDraft, saveEmailDraft,
    draftSessionHistory, draftRestore, draftSpaceSuggestion,
    emailFolders,
    mwtStatus, mwtConnect, mwtDisconnect,
    emailVoice, emailPolicy, saveEmailPolicy, emailSignatures, saveEmailSignature, deleteEmailSignature, emailDraftWithAi, learnFromEmail,
    connections, saveConnection, removeConnection, probeConnection,
    connectionRegistry: spaceConnections.list,
    connectionCatalog: spaceConnections.catalog,
    registerSpaceResource: spaceConnections.register,
    requestSpaceConnection: spaceConnections.request,
    decideSpaceConnection: spaceConnections.decide,
    revokeSpaceConnection: spaceConnections.revoke,
    connectionHistory: spaceConnections.history,
    connectionVersion: spaceConnections.version,
    connectionFingerprint: spaceConnections.fingerprint,
    connectionProvenance: spaceConnections.provenance,
    spaceInheritances: spaceConnections.inheritances,
    spaceInheritanceFingerprint: spaceConnections.inheritanceFingerprint,
    decideSpaceInheritance: spaceConnections.decideInheritance,
    revokeSpaceInheritance: spaceConnections.revokeInheritance,
    skills,
    saveSkill,
    skillMarkdown,
    removeSkill: vi.fn(async () => ({ ok: true, value: panels.skills ?? [] })),
    shareSkill: vi.fn(async () => ({ ok: true, value: { outgoing: [] } })),
    shareAgent: vi.fn(async () => ({ ok: true, value: { outgoing: [] } })),
    shares: vi.fn(async () => ({ ok: true, value: { outgoing: [] } })),
    unshareShare: vi.fn(async () => ({ ok: true, value: { outgoing: [] } })),
    pickFolder: vi.fn(async () => null),
    pickArchive: vi.fn(async () => null),
    modelCatalog: vi.fn(async () => ({ ok: true, value: { providers: [] } })),
    mcpTokens,
    mcpTools: vi.fn(async () => ({ ok: true, value: [] })),
    sicopStatus: vi.fn(async () => ({
      ok: true,
      value: { url: 'https://sicop.test/mcp', configured: true, reachable: false, tools: [], failure: null, detail: null },
    })),
    probeSicop: vi.fn(async () => ({
      ok: true,
      value: { url: 'https://sicop.test/mcp', configured: true, reachable: true, tools: ['mcp__sicop__search'], failure: null, detail: null },
    })),
    mcpAuthorizations: vi.fn(async () => ({ ok: true, value: [] })),
    mcpAuthorizationDecide: vi.fn(async () => ({ ok: true, value: [] })),
    mintMcpToken: vi.fn(async () => ({ ok: true, value: { token: 'fbl_test', rows: [] } })),
    revokeMcpToken: vi.fn(async () => ({ ok: true, value: [] })),
    grants: vi.fn(async () => ({ ok: true, value: [] })),
    grant: vi.fn(async () => ({ ok: true, value: [] })),
    revokeGrant: vi.fn(async () => ({ ok: true, value: [] })),
    backups: vi.fn(async () => ({ ok: true, value: [] })),
    createBackup: vi.fn(async () => ({ ok: true, value: [] })),
    verifyBackup: vi.fn(async () => ({ ok: true, value: [] })),
    restoreBackup: vi.fn(async () => ({ ok: true, value: [] })),
    deleteBackup: vi.fn(async () => ({ ok: true, value: [] })),
    contextEntries, createContext: contextAction, updateContext: contextAction, contextVersions,
    restoreContext: contextAction, approveContext: contextAction, rejectContext: contextAction,
    removeContext: contextAction, exportContext: vi.fn(async () => ({ ok: true, value: { filename: 'c.json', content: '{}' } })),
    importContext: contextAction,
    skillInstalls: vi.fn(async () => ({ ok: true, value: [] })),
    installHarness: vi.fn(async () => ({ ok: true, value: { status: 'installed', source: '/fuentes/ECC', root: '/fuentes/ECC', parts: [], outcomes: [] } })),
    uninstallSkill: vi.fn(async () => ({ ok: true, value: [] })),
    spaceMemory, deleteSpaceMemory, teachings, saveTeaching, activateTeaching, teachingHealth, editTeaching, revokeTeaching,
    discardTeaching, mergeTeachings, curationReport, mwtWrites, mwtAuthorizeWrite, mwtExecuteWrite, mwtReconcileWrite,
    performance,
    workflowOverview, workflowDetail, createWorkflow, saveWorkflow, addNode, updateNode, removeNode,
    connect: connectNode, disconnect: disconnectNode, setWorkflowStatus, workflowRuns, spaceTopology, exportWorkflow,
    routineWorkflowLinks, setWorkflowConcurrency,
    shareWorkflow, shareSpace, resourceShares, revokeShareGrant, executionHealth,
    workflowTemplates, createWorkflowFromTemplate, importWorkflow,
    captureSpaceSessions, spaceSessions, spaceSessionContent, removeSpaceSession,
    syncContext, workflowPendingChanges, acceptWorkflowChange, rejectWorkflowChange,
    setMemoryVisibility, setWorkflowVisibility, setRoutineVisibility,
    saveSpaceAttachment, sendSpaceFileByEmail, exportSpaceViewToFolder,
    mcpServers, saveMcpServer, removeMcpServer, probeMcpServer,
    proposeWork, experienceFor,
  }
  const startSession = vi.fn()
  await runtime.mount({
    inject: ['slots'],
    apply(ctx: Context) {
      ctx.provide('theme', theme as never)
      ctx.provide('layout', layout as never)
      ctx.provide('uiWorkspace', { startSession } as never)
      ctx.provide('locale', locale)
      ctx.provide('remote', { faberloomView, $on: vi.fn(() => () => {}) } as never)
      ctx.provide('remote.faberloomView', faberloomView as never)
      ctx.provide('remote.directoryPicker', {
        pick: vi.fn(async (): Promise<unknown> => ({ ok: true, value: null })),
        list: vi.fn(async (): Promise<unknown> => ({ ok: true, value: [] })),
        createDirectory: vi.fn(async (): Promise<unknown> => ({ ok: true, value: '' })),
      } as never)
      // The chat gestures register into these seats; the panel specs stub them
      // (`sessions` is already provided by the slot test runtime).
      ctx.provide('inputTriggers', { registerSource: vi.fn(() => () => {}), sessionOf: vi.fn() } as never)
      ctx.provide('commandUi', { register: vi.fn(() => () => {}), decorate: vi.fn(() => () => {}), dismiss: vi.fn(), popupFor: vi.fn() } as never)
      ctx.effect(() => locale.register('common', { zh: commonZh, en: commonEn, es: commonEs }), 'test: common locale')
      ctx.slots.installLocale(locale)
    },
  })
  function Frame({ usePanelInfo, renderSlot }: PropsRuntime<'root'> & PropsRenderSlots<'sidebar.brand.name' | 'sidebar.panellist' | 'sidebar.footer.action' | 'main'>) {
    const activePanelId = usePanelInfo(info => info.activePanelId)
    return (
      <>
        <header>{renderSlot('sidebar.brand.name', {})}</header>
        <nav>{renderSlot('sidebar.panellist', { size: 16, active: false })}</nav>
        <footer>{renderSlot('sidebar.footer.action', { wide: true })}</footer>
        <main>{renderSlot('main', {}, { entryKey: activePanelId ?? CONVERSAR })}</main>
      </>
    )
  }
  await runtime.root.declare({
    'sidebar.brand.name': { kind: 'single', scope: 'root' },
    'sidebar.brand.mark': { kind: 'single', scope: 'root' },
    'conversation.hero.brand.mark': { kind: 'single', scope: 'root' },
    'sidebar.panellist': { kind: 'list', scope: 'root' },
    'sidebar.footer.action': { kind: 'list', scope: 'root' },
    'settings.section': { kind: 'list', scope: 'root' },
    main: { kind: 'keyed', scope: 'root' },
  }, Frame)
  // Record every registration the surface makes, so the sidebar row metadata
  // (mode, group, badge) can be asserted even before the sidebar projects it.
  const registrations: Record<string, unknown>[] = []
  const originalRegister = runtime.slots.register
  vi.spyOn(runtime.slots, 'register').mockImplementation(((options: unknown, component: unknown) => {
    registrations.push(options as Record<string, unknown>)
    return originalRegister.call(runtime.slots, options as never, component as never)
  }) as never)
  const surface = await runtime.mount({ inject: [...inject], apply: apply as never })
  const view = runtime.renderRoot()
  return {
    runtime, theme, layout, locale, overview, createSpace, deleteSpace, openSpaceWorkspace, spaceDetail,
    startSession,
    spaceTree, readSpaceFile, saveSpace, prepareHarness, archiveSpaceEntries, restoreSpaceEntries,
    deleteBoardItem, boardDetail, caseP13, boardViews, boardSaveView, boardRemoveView, boardRouteInstruction,
    boardClassify, boardAccounts, boardAssignAgent, openTaskEntry, boardArtifactUrl, boardSaveEdits,
    noticeBanners, boardReassignMenu, boardReassignTaskAgent,
    boardTakeDraft, boardRevalidate, boardApprove, boardApproveWithEdits,
    boardSetSeverity, boardSetPriorityAdjustment, boardLastVisit, boardMarkVisit, boardVisitList,
    boardArchivedItems, boardRestoreItem,
    boardSaveDraft, boardAssignWorkspace, boardDiscard, boardResolveCandidate,
    boardSetReminder, boardSpaceLessRows, boardAssignWorkspaceBatch, boardReviewTogether, boardDecideReviewRow,
    boardIteration, boardIterationContext, boardIterationStart, boardIterationSaveDraft, boardIterationApply,
    boardIterationRenew, boardIterationPause, boardIterationCancel, boardIterationResume, boardIterationRecover,
    boardIterationDraft,
    boardApproveWithExecution, boardEffectStatus, boardEffectAlerts, boardEffectPolicy,
    boardEffectRevert, boardEffectRetry, boardEffectReconcile, boardEffectProbe, boardEffectAdminClose,
    boardSignatures, boardSignatureStatus, boardSignatureIssue, boardSignatureRevoke,
    emailDrafts, emailInbox, emailRead, emailImage, emailMarkSeen, emailTrash, emailMove, emailRestore,
    sendEmailDraft, emailSendIntents, emailResolveSend, deleteEmailDraft, saveEmailDraft,
    draftSessionHistory, draftRestore, draftSpaceSuggestion,
    emailSignatures, saveEmailSignature, deleteEmailSignature,
    emailFolders,
    deleteSpaceMemory, remember, spaceMemory, surface, view, registrations,
    spaceAutonomy,
    proposeWork, experienceFor,
    connections, saveConnection, removeConnection, probeConnection, spaceConnections, skills, contextEntries,
    workflowOverview, workflowDetail, createWorkflow, saveWorkflow, addNode, updateNode, removeNode,
    connectNode, disconnectNode, setWorkflowStatus, workflowRuns, spaceTopology, exportWorkflow,
    routineWorkflowLinks, setWorkflowConcurrency,
    shareWorkflow, shareSpace, resourceShares, revokeShareGrant, executionHealth,
    workflowTemplates, createWorkflowFromTemplate, importWorkflow,
    setMemoryVisibility, setWorkflowVisibility, setRoutineVisibility,
    saveRoutine, createRoutine, routineDetail, removeRoutine, setRoutineActive,
    mcpServers, saveMcpServer, removeMcpServer, probeMcpServer, mcpTokens,
    mcpAuthorizations: faberloomView.mcpAuthorizations,
    mcpAuthorizationDecide: faberloomView.mcpAuthorizationDecide,
    sicopStatus: faberloomView.sicopStatus,
    probeSicop: faberloomView.probeSicop,
    saveSkill, skillMarkdown, executions, reconcileExecution,
    spaceLinks, linkSpace, unlinkSpace, searchSpaceSessions, setAgentPermission,
    purgeAgent, saveAgent, agentDetail, deleteWorkflow,
  }
}

/**
 * Open one mail row by its subject. The Correo list is a list of message
 * buttons, not a table: the row is the first button inside its list item.
 * @param view - the rendered surface.
 * @param subject - subject the row must show.
 */
function openMailRow(view: Awaited<ReturnType<typeof bench>>['view'], subject: string): void {
  const surface = within(view.container)
  const list = surface.getByRole('list', { name: faberloomEn['email.inbox'] })
  const item = within(list).getAllByRole('listitem').find(row => row.textContent?.includes(subject))
  if (item === undefined) throw new Error(`no mail row shows ${subject}`)
  const toggle = within(item).getAllByRole('button')[0]
  if (toggle === undefined) throw new Error(`the mail row for ${subject} has no toggle`)
  fireEvent.click(toggle)
}

/**
 * Open one mail row's "⋯" menu. V3_03 keeps every row action inside it, so the
 * row carries no fixed control beside its body.
 * @param view - the rendered surface.
 * @param subject - subject the row must show.
 */
function openMailRowMenu(view: Awaited<ReturnType<typeof bench>>['view'], subject: string): void {
  const surface = within(view.container)
  const list = surface.getByRole('list', { name: faberloomEn['email.inbox'] })
  const item = within(list).getAllByRole('listitem').find(row => row.textContent?.includes(subject))
  if (item === undefined) throw new Error(`no mail row shows ${subject}`)
  fireEvent.click(within(item).getByRole('button', { name: faberloomEn['mail.row.more'] }))
}

/**
 * Open the Mesa "Vista" popover. V3_08 replaced the view tabs and the inline
 * filter selects with this one button, so every view and filter gesture starts
 * here.
 * @param view - the rendered surface.
 * @returns the open popover.
 */
function openViewPopover(view: Awaited<ReturnType<typeof bench>>['view']): HTMLElement {
  // Two benches can be mounted at once in this file, so every query is scoped
  // to the surface the caller named.
  const surface = within(view.container)
  fireEvent.click(surface.getByRole('button', { name: new RegExp(`^${faberloomEn['mesa.view.button'].replace('{view}', '')}`, 'u') }))
  return surface.getByRole('dialog')
}

/**
 * Choose one Mesa view from the "Vista" popover.
 * @param view - the rendered surface.
 * @param label - the view name the radio prints.
 */
function chooseView(view: Awaited<ReturnType<typeof bench>>['view'], label: string): void {
  const popover = openViewPopover(view)
  fireEvent.click(within(popover).getByRole('radio', { name: new RegExp(`^${label}`, 'u') }))
}

/**
 * Change one Mesa filter from its select inside the "Vista" popover, then close
 * the popover so the queue is read again.
 * @param view - the rendered surface.
 * @param label - accessible name of the select.
 * @param value - option value to pick.
 */
function changeFilter(
  view: Awaited<ReturnType<typeof bench>>['view'],
  label: string,
  value: string,
): void {
  const popover = openViewPopover(view)
  fireEvent.change(within(popover).getByRole('combobox', { name: label }), { target: { value } })
  fireEvent.keyDown(popover, { key: 'Escape' })
}

/**
 * Open a queue card through its body and wait for the case navigation.
 * @param view - the rendered surface.
 * @param title - optional item title; without it, open the first visible card.
 */
async function openItemFromQueue(view: Awaited<ReturnType<typeof bench>>['view'], title?: string): Promise<void> {
  const surface = within(view.container)
  const queue = await surface.findByRole('navigation', { name: faberloomEn['mesa.queue'] })
  const cards = await within(queue).findAllByRole('listitem')
  const card = title === undefined ? cards[0] : cards.find(item => item.textContent?.includes(title))
  if (card === undefined) throw new Error(`no queue card shows ${title ?? 'an item'}`)
  const body = within(card).getAllByRole('button')[0]
  if (body === undefined) throw new Error('the queue card has no body button')
  fireEvent.click(body)
  await surface.findByRole('button', { name: faberloomEn['mesa.backToQueue'] })
}

describe('faberloom surface', () => {
  it('registers the identity tokens and one sidebar row per section', async () => {
    const { runtime, theme, surface, view } = await bench()
    expect(theme.overrideTokens).toHaveBeenCalledOnce()
    const [source, tokens] = theme.overrideTokens.mock.calls[0] as unknown as [string, Record<string, { light: string; dark: string }>]
    expect(source).toBe('@deepseek-ai/dsh-client-ui-faberloom')
    expect(Object.keys(tokens)).toEqual(['--dsw-alias-brand-primary-new-colorprimary-new-color'])

    expect(runtime.slots.entries('sidebar.panellist').map(row => row.options.id)).toEqual([
      'faberloom-conversar',
      'faberloom-board',
      'faberloom-spaces',
      'faberloom-files',
      'faberloom-routines',
      'faberloom-workflows',
      'faberloom-memory',
      'faberloom-context',
      'faberloom-approvals',
      'faberloom-agents',
      'faberloom-email',
      'faberloom-connections',
    ])
    expect(runtime.slots.entries('main').map(entry => entry.options.key)).toEqual([
      'faberloom-conversar',
      'faberloom-board',
      'faberloom-spaces',
      'faberloom-files',
      'faberloom-agents',
      'faberloom-routines',
      'faberloom-workflows',
      'faberloom-memory',
      'faberloom-context',
      'faberloom-approvals',
      'faberloom-connections',
      'faberloom-email',
    ])
    expect(view.getByText('Faber').style.color).toBe('var(--dsw-alias-brand-primary-new-colorprimary-new-color)')
    expect(view.getByText('Loom').style.color).toBe('var(--dsw-alias-label-primary)')
    await surface.dispose()
  })

  it('adds the web sign-out action beside the Settings control', async () => {
    const { runtime, registrations, surface } = await bench()
    expect(registrations.filter(options => options.name === 'sidebar.footer.action')).toHaveLength(1)
    expect(runtime.slots.entries('sidebar.footer.action')).toHaveLength(1)
    await surface.dispose()
  })

  it('shadows the official brand cells instead of colliding with them', async () => {
    // A stock Host fills both single brand cells at the default priority; the
    // FaberLoom occupant has to rank lower or the registration throws.
    const { runtime, surface } = await bench()
    const priorityOf = (name: Parameters<typeof runtime.slots.entries>[0]): number | undefined =>
      runtime.slots.entries(name)[0]?.options.priority
    for (const name of ['sidebar.brand.name', 'sidebar.brand.mark', 'conversation.hero.brand.mark'] as const) {
      expect(priorityOf(name)).toBeLessThan(0)
    }
    await surface.dispose()
  })

  it('contributes the MCP-servers page to Settings, reading through the product Remote', async () => {
    const { runtime, mcpServers, saveMcpServer, removeMcpServer, probeMcpServer } = await bench()
    const section = runtime.slots.entries('settings.section')[0]
    if (section === undefined) throw new Error('the MCP servers section is not registered')
    expect(section.component).toBe(McpServersSection)
    expect(section.options).toMatchObject({ id: 'faberloom-mcp-servers', order: 30 })
    expect(section.locale).toBe('faberloom')
    expect(resolveSlotLabel(section.options.label)).toBe('MCP servers')

    // The section reaches the host registry only through the product's own view
    // Remote; its face carries the four calls the page needs and nothing else.
    const injected = (section.inject as unknown as () => McpServersSectionInjected)()
    await injected.load()
    await injected.save({ name: 'docs', transport: 'stdio', command: 'npx' })
    await injected.remove('docs')
    await injected.test({ name: 'docs', transport: 'stdio', command: 'npx' })
    expect(mcpServers).toHaveBeenCalledOnce()
    expect(saveMcpServer).toHaveBeenCalledWith({ name: 'docs', transport: 'stdio', command: 'npx' })
    expect(removeMcpServer).toHaveBeenCalledWith('docs')
    expect(probeMcpServer).toHaveBeenCalledWith({ name: 'docs', transport: 'stdio', command: 'npx' })
  })

  it('renders the two-tone wordmark: coral on "Faber", the ground ink on "Loom"', async () => {
    const { view } = await bench()
    const faber = view.getByText('Faber')
    const loom = view.getByText('Loom')
    // The first half keeps the coral alias; the second takes the label alias,
    // which resolves to ink on the light palettes and cream on the dark ones.
    // A palette edit can never collapse the wordmark back to a single ink.
    expect(faber.style.color).toBe('var(--dsw-alias-brand-primary-new-colorprimary-new-color)')
    expect(loom.style.color).toBe('var(--dsw-alias-label-primary)')
    // The two halves are one lockup, rendered in the sidebar brand slot.
    expect(faber.parentElement).toBe(loom.parentElement)
    expect(faber.closest('header')).not.toBeNull()
  })

  it('labels each sidebar row with its group and live overview badge', async () => {
    const { registrations, runtime, locale, view } = await bench()
    type NavRow = { id: string; group: () => string; badge?: () => string }
    const rows = registrations.filter(options => options.name === 'sidebar.panellist')
    const byId = new Map(rows.map(options => [String(options.id), options as unknown as NavRow]))

    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    await view.findByRole('button', { name: 'Marluvas' })

    // Two groups: the daily work and every other tool, so the column stays short.
    expect(byId.get('faberloom-board')?.group?.()).toBe('Work')
    expect(byId.get('faberloom-spaces')?.group?.()).toBe('Work')
    expect(byId.get('faberloom-files')?.group?.()).toBe('Work')
    expect(byId.get('faberloom-agents')?.group?.()).toBe('Tools')
    expect(byId.get('faberloom-memory')?.group?.()).toBe('Tools')
    expect(byId.get('faberloom-approvals')?.group?.()).toBe('Tools')
    expect(byId.get('faberloom-board')?.badge?.()).toBe('1')
    expect(byId.get('faberloom-spaces')?.badge?.()).toBe('1')
    // A section without an overview count carries no badge at all.
    expect(byId.get('faberloom-approvals')?.badge).toBeUndefined()
    expect(byId.get('faberloom-workflows')?.badge).toBeUndefined()

    // The copy seat follows the active locale, so the same row re-labels in place.
    act(() => { locale.setLocale('zh') })
    await waitFor(() => { expect(byId.get('faberloom-board')?.group?.()).toBe('工作') })
  })

  it('keeps the Spaces list and asks for a new session when the remote Mesa refuses the read', async () => {
    const { runtime, view } = await bench({
      ok: true,
      value: { ...OVERVIEW, board: [], boardError: 'faberloom: UNAUTHENTICATED — la sesión no identifica email y tenant' },
    })

    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })

    expect(await view.findByRole('button', { name: 'Marluvas' })).toBeTruthy()
    expect(await view.findByText('The remote session expired or is not valid. Sign in again to read the Mesa.')).toBeTruthy()
  })

  it('names a Mesa failure that is not an expired session without claiming the session expired', async () => {
    const { runtime, view } = await bench({
      ok: true,
      value: { ...OVERVIEW, board: [], boardError: 'faberloom: UNAVAILABLE — the board API answered HTTP 504' },
    })

    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })

    expect(await view.findByRole('button', { name: 'Marluvas' })).toBeTruthy()
    expect(await view.findByText('The remote Mesa could not be read. The other Spaces are still available; try again in a moment.')).toBeTruthy()
  })

  it('resolves mode, group, and badge copy from the dictionaries without inventing a count', () => {
    const board = FABERLOOM_SECTIONS.find(section => section.id === 'faberloom-board')
    const workflows = FABERLOOM_SECTIONS.find(section => section.id === 'faberloom-workflows')
    if (board === undefined || workflows === undefined) throw new Error('sections missing')
    const overview = { board: [{}, {}] } as unknown as FaberLoomOverview
    const t = (key: FaberloomKey): string => faberloomEn[key]

    // No read yet, no count, or a zero count renders no badge.
    expect(sectionBadge(board, null)).toBe('')
    expect(sectionBadge(workflows, overview)).toBe('')
    expect(sectionBadge(board, { board: [] } as unknown as FaberLoomOverview)).toBe('')
    // The real overview count is the only badge source.
    expect(sectionBadge(board, overview)).toBe('2')

    expect(resolveSectionNav(board, t, overview)).toEqual({ mode: 'Operate', group: 'Work', badge: '2' })
    expect(resolveSectionNav(board, key => faberloomEs[key], overview).mode).toBe('Operar')
    expect(resolveSectionNav(board, key => faberloomZh[key], null)).toEqual({ mode: '操作', group: '工作', badge: '' })
  })

  it('keeps the mail panel in its own Emails group, apart from the tooling rows', () => {
    const mail = FABERLOOM_SECTIONS.find(section => section.id === 'faberloom-email')
    if (mail === undefined) throw new Error('the mail section is missing')
    const t = (key: FaberloomKey): string => faberloomEn[key]
    expect(resolveSectionNav(mail, t, null)).toEqual({ mode: 'Operate', group: 'Emails', badge: '' })
    // Nothing else may claim the group: it holds the mail engine's own screens.
    expect(FABERLOOM_SECTIONS.filter(section => section.groupKey === 'nav.group.emails')).toHaveLength(1)
  })

  it('opens the tablero from a row and returns to the list', async () => {
    const { runtime, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    await view.findByRole('button', { name: 'Marluvas' })

    const rows = await view.findAllByRole('row')
    fireEvent.click(rows[1] as HTMLTableRowElement)
    expect(await view.findByRole('heading', { name: 'Marluvas' })).toBeTruthy()

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.back'] }))
    expect(await view.findByRole('button', { name: 'Marluvas' })).toBeTruthy()
  })

  it('keeps the Space page controls at the 44px touch target with a visible focus', () => {
    const css = readFileSync('packages/client/ui-faberloom/src/client/faberloom.module.css', 'utf8')
    expect(css).toMatch(/\.tableroBtn\s*\{[^}]*min-height:\s*44px/u)
    expect(css).toMatch(/\.tableroLinkBtn\s*\{[^}]*min-height:\s*44px/u)
    expect(css).toMatch(/\.tableroLinkBtn:focus-visible/u)
    expect(css).toMatch(/\.homeFileAction\s*\{[^}]*width:\s*44px/u)
  })

  it('paints a failed Space read as no data, not as zero', async () => {
    const { runtime, view, spaceLinks } = await bench()
    spaceLinks.mockResolvedValue({ ok: false, error: { message: 'links offline' } } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    expect(await view.findByText('No data: links offline')).toBeTruthy()
    expect(view.queryByText('This Space is not connected to another one.')).toBeNull()
  })

  it('shows the nine Space sections with no filled button and one Configurar entry', async () => {
    const { runtime, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    await view.findByRole('button', { name: 'Marluvas' })
    const rows = await view.findAllByRole('row')
    fireEvent.click(rows[1] as HTMLTableRowElement)
    await view.findByRole('heading', { name: 'Marluvas' })

    const sections = view.container.querySelectorAll('[data-space-section]')
    expect([...sections].map(section => section.getAttribute('data-space-section'))).toEqual([
      'rutinas', 'contexto', 'documentos', 'controles', 'conexiones', 'agente', 'permisos', 'aprendio', 'trabaja',
    ])
    const home = view.container.querySelector('[data-space-sections="nine"]')
    expect(home).not.toBeNull()
    expect([...(home?.querySelectorAll('button') ?? [])].filter(button => button.className.includes('primary'))).toHaveLength(0)
    const sources = [...view.container.querySelectorAll('[data-card-source]')]
    expect(sources).toHaveLength(9)
    expect(sources.every(source => source.textContent?.includes('Source:'))).toBe(true)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))
    expect(await view.findByRole('heading', { name: /Configure · Marluvas/u })).toBeTruthy()
    expect(view.container.querySelector('[data-space-section="permisos"]')).toBeNull()

    // Going back from Configurar restores the same nine-section page, not a
    // reloaded list or a different Space.
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.backToSpace'] }))
    expect(await view.findByRole('heading', { name: 'Marluvas' })).toBeTruthy()
    expect(view.container.querySelectorAll('[data-space-section]')).toHaveLength(9)
  })

  it('renders real workspace rows from the host view and opens a new session from Conversar', async () => {
    const { runtime, overview, startSession, surface, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    expect(await view.findByRole('button', { name: 'Marluvas' })).toBeTruthy()
    expect(overview).toHaveBeenCalledOnce()

    // Conversar is a shortcut, not a form: it starts the same blank session the
    // sidebar's New Session button opens.
    act(() => { runtime.panelInfo.set({ activePanelId: CONVERSAR }) })
    await waitFor(() => { expect(startSession).toHaveBeenCalled() })
    expect(view.queryByRole('button', { name: 'Start a conversation' })).toBeNull()

    await surface.dispose()
    expect(runtime.slots.entries('sidebar.panellist')).toEqual([])
    expect(runtime.slots.entries('main')).toEqual([])
    expect(view.queryByText('faberloom')).toBeNull()
  })

  it('shows the empty state when the workspace has no rows', async () => {
    const { runtime, view } = await bench({ ok: true, value: EMPTY })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    expect(await view.findByText('No data yet')).toBeTruthy()
  })

  it('creates a space from the dialog and republishes the refreshed overview', async () => {
    const { runtime, createSpace, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'New space' }))
    fireEvent.change(await view.findByPlaceholderText('Space name'), { target: { value: 'Marluvas' } })
    fireEvent.click(view.getByRole('button', { name: 'Create' }))
    await waitFor(() => { expect(createSpace).toHaveBeenCalledWith('Marluvas', undefined, undefined, true) })
  })

  it('creates a space with a default name when the field is empty', async () => {
    const { runtime, createSpace, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'New space' }))
    fireEvent.click(view.getByRole('button', { name: 'Create' }))
    await waitFor(() => { expect(createSpace).toHaveBeenCalledWith('New space', undefined, undefined, true) })
  })

  it('creates a sub-space under the chosen parent space', async () => {
    const { runtime, createSpace, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'New space' }))
    fireEvent.change(await view.findByPlaceholderText('Space name'), { target: { value: 'Hijo' } })
    fireEvent.change(view.getByRole('combobox', { name: 'Parent space' }), { target: { value: 'space-1' } })
    fireEvent.click(view.getByRole('button', { name: 'Create' }))
    await waitFor(() => { expect(createSpace).toHaveBeenCalledWith('Hijo', undefined, 'space-1', true) })
  })

  it('creates a space in charge of the chosen agent', async () => {
    const { runtime, createSpace, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'New space' }))
    fireEvent.change(await view.findByPlaceholderText('Space name'), { target: { value: 'Marluvas' } })
    fireEvent.change(view.getByRole('combobox', { name: 'Agent' }), { target: { value: 'agent-1' } })
    fireEvent.click(view.getByRole('button', { name: 'Create' }))
    await waitFor(() => { expect(createSpace).toHaveBeenCalledWith('Marluvas', 'agent-1', undefined, true) })
  })

  it('opens the space tablero from its table link', async () => {
    const { runtime, spaceDetail, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    await waitFor(() => { expect(spaceDetail).toHaveBeenCalledWith('space-1') })
    expect(await view.findByRole('heading', { name: 'Marluvas' })).toBeTruthy()
  })

  it('asks for a responsible agent when the Space declares none', async () => {
    const overview = {
      ...OVERVIEW,
      spaces: [{ ...OVERVIEW.spaces[0], agentId: null, agentName: null }],
    }
    const { runtime, view } = await bench({ ok: true, value: overview })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    // The card names the Space's gap instead of listing every catalog agent.
    expect(await view.findByText('This Space declares no responsible agent')).toBeTruthy()
    expect(view.getByRole('button', { name: 'Pick an agent' })).toBeTruthy()
    const card = view.container.ownerDocument.getElementById('permisos') as HTMLElement
    expect(within(card).queryByRole('button', { name: 'Supervised' })).toBeNull()
  })

  it('lists the Space to-dos with their real counts', async () => {
    const { runtime, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const head = await view.findByText(/Needs your attention/u)
    expect(head.textContent).toBe('Needs your attention · 4')
    // Each card names what to do instead of hiding the pending ones.
    expect(view.getByText('Unclassified Mesa')).toBeTruthy()
    expect(view.getByText('Routines ready to configure')).toBeTruthy()
    expect(view.getByText('No documents yet')).toBeTruthy()
    expect(view.getByText('Proformas only proposes')).toBeTruthy()
  })

  it('splits the Space board into one card per priority', async () => {
    const overview = {
      ...OVERVIEW,
      board: [
        { ...OVERVIEW.board[0], id: 'item-1', severity: 'HIGH', spaceId: 'space-1', title: 'Preparar proforma' },
        { ...OVERVIEW.board[0], id: 'item-2', severity: 'CRITICAL', spaceId: 'space-1', status: 'reopened', title: 'OC vencida' },
      ],
    }
    const { runtime, view } = await bench({ ok: true, value: overview })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('avisos') as HTMLElement
    const cards = section.querySelectorAll('[data-severity]')
    expect(cards).toHaveLength(4)
    expect((cards[0] as HTMLElement).textContent).toContain('Low')
    expect((cards[0] as HTMLElement).textContent).toContain('Nothing waiting for your approval')
    expect((cards[2] as HTMLElement).textContent).toContain('High')
    expect((cards[2] as HTMLElement).textContent).toContain('1 waiting for your approval')
    expect((cards[2] as HTMLElement).textContent).toContain('Preparar proforma')
    expect((cards[3] as HTMLElement).textContent).toContain('Critical')
    expect((cards[3] as HTMLElement).textContent).toContain('OC vencida')
    // The old channel paragraph is gone; only the mail counts remain.
    expect(section.textContent).not.toContain('No external channel configured')
    expect(within(section).getByText('Mail in the Mesa')).toBeTruthy()
  })

  it('reads a Space mail in the same reader Correo uses', async () => {
    const message = {
      id: '1', connectionId: null, account: null, messageId: '<a@b>', from: 'Compras <compras@eguisa.example>',
      to: 'yo@muitowork.com', cc: null, subject: 'Marluvas OC 700', date: '2026-09-27',
      references: null, seen: true,
    }
    const { runtime, view, emailRead } = await bench(
      { ok: true, value: OVERVIEW },
      undefined,
      { inbox: [message], drafts: [] },
    )
    emailRead.mockResolvedValue({
      ok: true,
      value: {
        account: null,
        text: '',
        html: '<p>hola</p>',
        attachments: [{ name: 'OC.pdf', size: 1200, mediaType: 'application/pdf' }],
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))
    fireEvent.click(await view.findByText('Marluvas OC 700'))

    // The reader, not the old plain-text block: sender, attachment and body frame.
    await waitFor(() => { expect(emailRead).toHaveBeenCalledWith('1', undefined) })
    expect(await view.findByText('OC.pdf')).toBeTruthy()
    expect(view.getByTitle(faberloomEn['field.body'])).toBeTruthy()
    expect(view.queryByText(/^From:/u)).toBeNull()
  })

  it('shows the autonomy level the engine holds for the Space units', async () => {
    const { runtime, view, spaceAutonomy } = await bench()
    spaceAutonomy.mockResolvedValue({
      ok: true,
      value: [{
        id: 'unit-1', agentId: 'Proformas', actionType: 'mail.send',
        level: 'SUPERVISADO', suspended: false, suspensionCause: null,
      }],
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    await waitFor(() => { expect(spaceAutonomy).toHaveBeenCalledWith('space-1') })
    expect(await view.findByText('Supervised · Proformas')).toBeTruthy()
  })

  it('opens a Space document inline and shows its text', async () => {
    const { runtime, spaceTree, readSpaceFile, view } = await bench()
    spaceTree.mockResolvedValue({
      ok: true,
      value: {
        root: '/work/marluvas',
        entries: [{
          name: 'AGENTS.md', path: 'AGENTS.md', kind: 'file', bytes: 21,
          modifiedAt: '2026-11-26T10:00:00.000Z', createdAt: '2026-11-26T09:00:00.000Z',
        }],
      },
    } as never)
    readSpaceFile.mockResolvedValue({
      ok: true,
      value: { name: 'AGENTS.md', mediaType: 'text/markdown', bytes: 21, text: 'hola desde el espacio', base64: null },
    })

    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: 'Open: AGENTS.md' }))

    await waitFor(() => { expect(readSpaceFile).toHaveBeenCalledWith('space-1', 'AGENTS.md') })
    expect(await view.findByText('hola desde el espacio')).toBeTruthy()
  })

  it('archives a Space document from its row menu instead of deleting it', async () => {
    const { runtime, spaceTree, archiveSpaceEntries, restoreSpaceEntries, view } = await bench()
    spaceTree.mockResolvedValue({
      ok: true,
      value: {
        root: '/work/marluvas',
        entries: [{
          name: 'AGENTS.md', path: 'AGENTS.md', kind: 'file', bytes: 21,
          modifiedAt: '2026-11-26T10:00:00.000Z', createdAt: '2026-11-26T09:00:00.000Z',
        }],
      },
    } as never)

    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    const section = view.container.ownerDocument.getElementById('documentos') as HTMLElement
    fireEvent.click(await within(section).findByLabelText('More actions: AGENTS.md'))
    fireEvent.click(await within(section).findByRole('button', { name: 'Archive (recoverable)' }))
    const confirms = await view.findAllByRole('button', { name: 'Archive (recoverable)' })
    fireEvent.click(confirms[confirms.length - 1] as HTMLButtonElement)

    await waitFor(() => { expect(archiveSpaceEntries).toHaveBeenCalledWith('space-1', ['AGENTS.md']) })
    fireEvent.click(await view.findByRole('button', { name: 'Restore archive' }))
    await waitFor(() => { expect(restoreSpaceEntries).toHaveBeenCalledWith('space-1', 'batch', ['doc.md']) })
  })

  it('pages the routine table five rows at a time', async () => {
    const routines = Array.from({ length: 6 }, (_, index) => ({
      id: `routine-${index + 1}`, name: `Routine ${index + 1}`, status: 'active', spaceId: 'space-1',
    }))
    const { runtime, view } = await bench({ ok: true, value: { ...OVERVIEW, routines } })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('rutinas') as HTMLElement
    const table = within(section)
    expect(table.getByText('Routine 1')).toBeTruthy()
    expect(table.getByText('Routine 5')).toBeTruthy()
    expect(table.queryByText('Routine 6')).toBeNull()
    fireEvent.click(table.getByRole('button', { name: 'Next' }))
    expect(await table.findByText('Routine 6')).toBeTruthy()
    expect(table.queryByText('Routine 1')).toBeNull()
  })

  it('raises an agent permission from the tablero', async () => {
    const detail = {
      id: 'space-1', title: 'Marluvas', parentId: null, inheritContext: true, excluded: [], members: [],
      sources: [], contextKeys: [], prompt: '', agentId: 'agent-1', agentPermissions: {},
    }
    const { runtime, view, setAgentPermission } = await bench({ ok: true, value: OVERVIEW }, { ok: true, value: detail })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const card = view.container.ownerDocument.getElementById('permisos') as HTMLElement
    fireEvent.click(await within(card).findByRole('button', { name: 'Supervised' }))
    await waitFor(() => { expect(setAgentPermission).toHaveBeenCalledWith('space-1', 'agent-1', 'supervisado') })
    // The three levels are offered, automatic included.
    const automatic = within(card).getAllByRole('button', { name: 'Automatic' })
    expect(automatic).toHaveLength(1)
    expect(automatic[0]?.hasAttribute('disabled')).toBe(false)
    fireEvent.click(automatic[0] as HTMLButtonElement)
    await waitFor(() => { expect(setAgentPermission).toHaveBeenCalledWith('space-1', 'agent-1', 'automatico') })
  })

  it('sets an agent permission from the agents table', async () => {
    const detail = {
      id: 'space-1', title: 'Marluvas', parentId: null, inheritContext: true, excluded: [], members: [],
      sources: [], contextKeys: [], prompt: '', agentId: 'agent-1', agentPermissions: {},
    }
    const { runtime, view, setAgentPermission } = await bench({ ok: true, value: OVERVIEW }, { ok: true, value: detail })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('agentes') as HTMLElement
    const row = (await within(section).findByText('Proformas')).closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Automatic' }))
    await waitFor(() => { expect(setAgentPermission).toHaveBeenCalledWith('space-1', 'agent-1', 'automatico') })
  })

  it('finds a chat session by something written in it', async () => {
    const { runtime, view, searchSpaceSessions } = await bench()
    searchSpaceSessions.mockResolvedValue({
      ok: true,
      value: [{
        sessionId: 'ses-9', spaceId: 'space-1', title: 'Proforma Eguisa',
        snippet: 'flete DDP pendiente', at: '2026-11-26T10:00:00.000Z',
      }],
    })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    fireEvent.change(await view.findByPlaceholderText('Search something written in a session'), { target: { value: 'flete' } })
    fireEvent.click(view.getByRole('button', { name: 'Search' }))
    expect(await view.findByText('flete DDP pendiente')).toBeTruthy()
    expect(view.getByRole('button', { name: /Proforma Eguisa/u })).toBeTruthy()
    await waitFor(() => { expect(searchSpaceSessions).toHaveBeenCalledWith(['space-1'], 'flete', undefined) })
  })

  it('lists every visible Space and connects one from its checkbox', async () => {
    const overview = {
      ...OVERVIEW,
      spaces: [
        ...OVERVIEW.spaces,
        { id: 'space-2', title: 'Tecmater', parentId: null, agentId: null, agentName: null, workspaceId: null, shared: false },
      ],
    }
    const { runtime, view, linkSpace } = await bench({ ok: true, value: overview })
    linkSpace.mockResolvedValue({
      ok: true,
      value: [{ id: 'link-1', spaceId: 'space-2', title: 'Tecmater', parentId: null, createdAt: '2026-11-26T10:00:00.000Z' }],
    })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const checkbox = await view.findByRole('checkbox', { name: /Tecmater/u })
    expect((checkbox as HTMLInputElement).checked).toBe(false)
    fireEvent.click(checkbox)
    await waitFor(() => { expect(linkSpace).toHaveBeenCalledWith('space-1', 'space-2') })
    await waitFor(() => { expect((view.getByRole('checkbox', { name: /Tecmater/u }) as HTMLInputElement).checked).toBe(true) })
  })

  it('disconnects a connected Space from its checkbox', async () => {
    const overview = {
      ...OVERVIEW,
      spaces: [
        ...OVERVIEW.spaces,
        { id: 'space-2', title: 'Tecmater', parentId: null, agentId: null, agentName: null, workspaceId: null, shared: true },
      ],
    }
    const { runtime, view, spaceLinks, unlinkSpace } = await bench({ ok: true, value: overview })
    spaceLinks.mockResolvedValue({
      ok: true,
      value: [{ id: 'link-1', spaceId: 'space-2', title: 'Tecmater', parentId: null, createdAt: '2026-11-26T10:00:00.000Z' }],
    })
    unlinkSpace.mockResolvedValue({ ok: true, value: [] })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const checkbox = await view.findByRole('checkbox', { name: /Tecmater/u })
    expect((checkbox as HTMLInputElement).checked).toBe(true)
    fireEvent.click(checkbox)
    await waitFor(() => { expect(unlinkSpace).toHaveBeenCalledWith('space-1', 'space-2') })
  })

  it('opens a Space workflow in the workflows panel from its row', async () => {
    const flow = {
      id: 'flow-1', name: 'Alerta SICOP', status: 'draft', version: 3, nodes: 2, edges: 1, routineId: null, spaceId: 'space-1',
    }
    const { runtime, view, workflowOverview, layout } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [flow] })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('workflows') as HTMLElement
    fireEvent.click(await within(section).findByRole('button', { name: 'Edit' }))
    await waitFor(() => { expect(layout.selectPanel).toHaveBeenCalledWith('faberloom-workflows') })
  })

  it('edits a skill from the merged agent-and-skill catalog', async () => {
    const skill = {
      name: 'mwt-admin', description: 'Crea una OC', module: null, action: null, origin: 'owner',
      assignedTo: ['agent-1'], assignedNames: ['Proformas'], replacesCatalog: false, editsGlobally: false,
    }
    const { runtime, view, skillMarkdown } = await bench(
      { ok: true, value: OVERVIEW }, undefined, {}, [], { skills: [skill] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('agentes') as HTMLElement
    const row = (await within(section).findByText('mwt-admin')).closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Edit: mwt-admin' }))
    await waitFor(() => { expect(skillMarkdown).toHaveBeenCalledWith('mwt-admin') })
    expect(await view.findByDisplayValue(/name: mwt-admin-builder-crear/u)).toBeTruthy()
  })

  it('splits the catalog into one agents card and one skills card', async () => {
    const skill = {
      name: 'mwt-admin', description: 'Crea una OC', module: null, action: null, origin: 'owner',
      assignedTo: ['agent-1'], assignedNames: ['Proformas'], replacesCatalog: false, editsGlobally: false,
    }
    const { runtime, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, {}, [], { skills: [skill] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('agentes') as HTMLElement
    const cards = section.querySelectorAll('article')
    expect(cards).toHaveLength(2)
    expect(within(cards[0] as HTMLElement).getByText('Agents')).toBeTruthy()
    expect(within(cards[0] as HTMLElement).getByText('Proformas')).toBeTruthy()
    expect(within(cards[1] as HTMLElement).getByText('Skills')).toBeTruthy()
    expect(await within(cards[1] as HTMLElement).findByText('mwt-admin')).toBeTruthy()
  })

  it('remembers something from the Space memory section', async () => {
    const { runtime, view, remember } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    fireEvent.change(await view.findByPlaceholderText('Write something the agent must remember'), {
      target: { value: 'Usar DDP' },
    })
    fireEvent.click(view.getByRole('button', { name: 'Remember' }))
    await waitFor(() => { expect(remember).toHaveBeenCalledWith('Usar DDP', 'space-1') })
  })

  it('opens one memory entry from its eye and removes it from the trash icon', async () => {
    const entry = {
      id: 'm1', spaceIds: ['space-1'], createdAt: '2026-11-26T12:27:22Z', sessionId: 'sess-1',
      shared: true, canDelete: true, text: `Correo «OC 505433»: ${'detalle '.repeat(40)}`,
    }
    const { runtime, view, deleteSpaceMemory } = await bench(
      { ok: true, value: OVERVIEW }, undefined, {}, [entry],
    )
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    fireEvent.click(await view.findByRole('button', { name: 'View the full memory: OC 505433' }))
    expect(await view.findByText(/^Correo «OC 505433»/u)).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: 'Delete: OC 505433' }))
    await waitFor(() => { expect(deleteSpaceMemory).toHaveBeenCalledWith('m1') })
  })

  it('pages five memory entries at a time', async () => {
    const entries = Array.from({ length: 6 }, (_, index) => ({
      id: `m${index}`, spaceIds: ['space-1'], createdAt: '2026-11-26T12:00:00Z', sessionId: null,
      shared: false, canDelete: true, text: `Memoria ${index + 1}`,
    }))
    const { runtime, view } = await bench({ ok: true, value: OVERVIEW }, undefined, {}, entries)
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'Marluvas' }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))

    const section = view.container.ownerDocument.getElementById('memoria') as HTMLElement
    expect(await within(section).findAllByRole('button', { name: /^View the full memory:/u })).toHaveLength(5)
    fireEvent.click(within(section).getByRole('button', { name: 'Next' }))
    expect(await within(section).findByRole('button', { name: 'View the full memory: Memoria 6' })).toBeTruthy()
  })

  it('removes the selected space from its tablero', async () => {
    const { runtime, deleteSpace, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    const rows = await view.findAllByRole('row')
    fireEvent.click(rows[1] as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))
    // The file toolbar also carries a Delete control; the last one is the
    // Space's own action at the end of the configuration card.
    const actions = await view.findAllByRole('button', { name: 'Delete' })
    fireEvent.click(actions[actions.length - 1] as HTMLButtonElement)
    const confirm = await view.findAllByRole('button', { name: 'Delete' })
    fireEvent.click(confirm[confirm.length - 1] as HTMLButtonElement)
    await waitFor(() => { expect(deleteSpace).toHaveBeenCalledWith('space-1') })
  })

  it('offers a retry when the detail fails and does not claim the content loaded', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({ ok: false, error: { message: 'remote unavailable' } } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText('remote unavailable')).toBeTruthy()
    expect(view.getByRole('button', { name: faberloomEn['action.retry'] })).toBeTruthy()

    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.retry'] }))
    await waitFor(() => { expect(boardDetail).toHaveBeenCalledTimes(2) })
    expect(await view.findByRole('heading', { name: DETAIL.title })).toBeTruthy()
  })

  it('renders a knowledge proposal as text, never HTML, and offers the real decision', async () => {
    const detail = {
      ...DETAIL,
      artifactType: 'propuesta-conocimiento',
      proposal: {
        archivo: 'knowledge/procedimiento.md',
        versionBase: 'rev-7',
        cambio: '+ añadir verificación\n- quitar el paso viejo\ncontexto',
        motivo: 'Motivo <script>alert(1)</script> <a href="https://ejemplo.invalid/robo">abrir</a> ![x](https://ejemplo.invalid/a.png)',
        evidencia: ['oc:505288'],
        claveCliente: 'clave-1',
      },
      revisions: [{ version: 1, at: '2026-11-06T00:00:00.000Z', summary: 'borrador' }],
    }
    const { runtime, view, boardDetail, boardApprove } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: detail } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    const card = await view.findByRole('region', { name: faberloomEn['mesa.proposal.title'] })
    expect(card.textContent).toContain('knowledge/procedimiento.md')
    expect(card.textContent).toContain('Motivo <script>alert(1)</script>')
    expect(card.textContent).toContain('https://ejemplo.invalid/robo')
    expect(card.textContent).toContain('+ añadir verificación')
    expect(card.textContent).toContain(faberloomEn['mesa.proposal.addedCount'].replace('{count}', '1'))
    expect(card.textContent).toContain(faberloomEn['mesa.proposal.removedCount'].replace('{count}', '1'))
    expect(card.querySelector('li[title="2026-11-06T00:00:00.000Z"]')).not.toBeNull()
    expect(card.textContent).toContain('oc:505288')
    expect(card.textContent).toContain(faberloomEn['mesa.proposal.revision'].replace('{version}', '1'))
    expect(card.textContent).toContain(faberloomEn['mesa.proposal.preparedFrom'].replace('{base}', 'rev-7'))
    expect(card.textContent).toContain(faberloomEn['mesa.proposal.diffLegend'])
    expect(card.textContent).toContain('borrador')
    // Untrusted text never becomes a control or a remote request (PROP-10).
    expect(card.querySelector('script, iframe, img, a')).toBeNull()

    // Approve opens the existing confirmation and the server call really happens.
    fireEvent.click(view.getAllByRole('button', { name: faberloomEn['action.approve'] })[0]!)
    const approveDialog = await view.findByRole('dialog')
    fireEvent.click(within(approveDialog).getByRole('button', { name: faberloomEn['action.confirm'] }))
    await waitFor(() => {
      expect(boardApprove).toHaveBeenCalledWith('item-1', expect.objectContaining({
        expectedArtifactVersion: 1,
        expectedArtifactHash: 'h1',
      }))
    })
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })

    await openItemFromQueue(view)
    fireEvent.click(view.getAllByRole('button', { name: faberloomEn['action.reject'] })[0]!)
    expect(view.getByRole('combobox', { name: faberloomEn['mesa.discardReason'] })).toBeTruthy()
  })

  it('locks the editor to one tab and hands over control', async () => {
    const detail = {
      ...DETAIL,
      editDraft: { revision: 3, writerSession: 'other-tab', changes: { summary: 'borrador ajeno' } },
    }
    const { runtime, view, boardDetail, boardTakeDraft } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: detail } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.foreignDraft'])).toBeTruthy()
    expect((view.getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true)

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.takeControl'] }))
    await waitFor(() => { expect(boardTakeDraft).toHaveBeenCalledWith('item-1', expect.stringMatching(/^tab-/)) })
  })

  it('announces the retained draft and offers to resume it', async () => {
    const { runtime, view, boardDetail, boardIteration } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, iterationDraftKey: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: { ...IDLE_ATTEMPT, draft: LIVE_ATTEMPT.draft } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iterationDraft'])).toBeTruthy()
    expect(view.getByRole('button', { name: faberloomEn['mesa.iterationOpen'] })).toBeTruthy()
  })

  it('offers the work a collision moved here and compares it on request', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationDraft, boardIterationResume } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        transferredDrafts: [{ kind: 'iteration', iterationId: 'iter-0', baseVersion: 1, transferredFrom: 'item-0' }],
      },
    } as never)
    boardIteration.mockResolvedValue({ ok: true, value: IDLE_ATTEMPT })
    boardIterationDraft.mockResolvedValue({
      ok: true,
      value: {
        draft: { ...LIVE_ATTEMPT.draft, summary: null },
        differences: [{ field: 'total', draftValue: '1200', currentValue: '1000' }],
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iteration.diffTitle'])).toBeTruthy()
    expect(view.getByText(faberloomEn['mesa.iteration.transferredText'])).toBeTruthy()
    expect(boardIterationResume).not.toHaveBeenCalled()
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iteration.transferredReview'] }))
    await waitFor(() => { expect(boardIterationDraft).toHaveBeenCalledWith('item-1', 'iter-0') })
    expect(await view.findByText('1200')).toBeTruthy()
  })

  it('offers the retained work of a dead attempt the item never linked', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationResume } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, spaceId: 'space-1', iterationDraftKey: null } } as never)
    boardIteration.mockResolvedValue({
      ok: true,
      value: {
        ...IDLE_ATTEMPT,
        draft: {
          ...LIVE_ATTEMPT.draft, iterationId: 'iter-0', summary: 'Residuo', archived: true,
        },
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iterationDraft'])).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iterationOpen'] }))

    await waitFor(() => {
      expect(boardIterationResume).toHaveBeenCalledWith('item-1', 1, expect.stringMatching(/^tab-/))
    })
  })

  it('recovers the transferred work as the live draft and never applies it', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationRecover, boardIterationApply } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        transferredDrafts: [
          { kind: 'iteration', key: 'item-1:iter-0', iterationId: 'iter-0', baseVersion: 1, transferredFrom: 'item-0' },
        ],
      },
    } as never)
    boardIteration.mockResolvedValue({ ok: true, value: IDLE_ATTEMPT })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText(faberloomEn['mesa.iteration.transferredText'])

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iteration.transferredRecover'] }))

    await waitFor(() => {
      expect(boardIterationRecover).toHaveBeenCalledWith('item-1', 'item-1:iter-0', expect.stringMatching(/^tab-/))
    })
    // Recovery links the draft; the work only reaches the item through Apply.
    expect(boardIterationApply).not.toHaveBeenCalled()
  })

  it('shows the differences of a transferred draft written on an older version', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationRecover } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        transferredDrafts: [
          { kind: 'iteration', key: 'item-1:iter-0', iterationId: 'iter-0', baseVersion: 1, transferredFrom: 'item-0' },
        ],
      },
    } as never)
    boardIteration.mockResolvedValue({ ok: true, value: IDLE_ATTEMPT })
    boardIterationRecover.mockResolvedValue({
      ok: true,
      value: {
        status: 'outdated',
        iteration: IDLE_ATTEMPT,
        differences: [{ field: 'total', draftValue: '1200', currentValue: '1000' }],
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText(faberloomEn['mesa.iteration.transferredText'])

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iteration.transferredRecover'] }))

    expect(await view.findByText('1200')).toBeTruthy()
  })

  it('follows the live item a space assignment kept instead of the closed one', async () => {
    const { runtime, view, boardDetail, boardAssignWorkspace } = await bench()
    boardDetail.mockImplementation((async (id: string) => ({
      ok: true,
      value: id === 'item-2' ? { ...DETAIL, id: 'item-2', title: 'Vigente' } : DETAIL,
    })) as never)
    boardAssignWorkspace.mockResolvedValue({ ok: true, value: { ...DETAIL, id: 'item-2', title: 'Vigente' } } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')
    const space = within(view.getByRole('article')).getByRole('combobox', { name: faberloomEn['mesa.space'] }) as HTMLSelectElement
    fireEvent.change(space, { target: { value: 'space-1' } })
    await waitFor(() => { expect(boardAssignWorkspace).toHaveBeenCalledWith('item-1', 'space-1') })
    expect(await view.findByText('Vigente')).toBeTruthy()
    await waitFor(() => { expect(boardDetail).toHaveBeenCalledWith('item-2') })
  })

  it('says a task carries no verifications instead of looking unverified', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, artifactType: 'tarea', checks: [], checksDeclared: [], missingChecks: [] },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.checks.notApplicable'])).toBeTruthy()
    expect(view.queryByText(faberloomEn['mesa.checks.missing'])).toBeNull()
  })

  it('opens the chat without a space instead of refusing the gesture', async () => {
    const { runtime, view, boardDetail, boardIterationStart, boardIterationContext } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    boardIterationContext.mockResolvedValue({
      ok: true,
      value: {
        itemId: 'item-1', title: 'Preparar proforma', accountRef: 'eguisa', spaceId: null, spaceTitle: null,
        version: 1, summary: 'Borrador', draftSummary: null, rounds: 0,
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iterate'] }))
    expect(await view.findByText(faberloomEn['mesa.iteration.noSpaceChat'])).toBeTruthy()
    await waitFor(() => { expect(boardIterationContext).toHaveBeenCalled() })
    expect(boardIterationStart).not.toHaveBeenCalled()
  })

  it('W-32 · starts the iteration over the shown version and pins the chat context', async () => {
    const { runtime, view, boardDetail, boardIterationStart, boardIterationContext } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, spaceId: 'space-1' } } as never)
    boardIterationContext.mockResolvedValue({
      ok: true,
      value: {
        itemId: 'item-1', title: 'Preparar proforma', accountRef: 'eguisa', spaceId: null, spaceTitle: null,
        version: 1, summary: 'Borrador', draftSummary: null, rounds: 0,
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iterate'] }))
    await waitFor(() => {
      expect(boardIterationStart).toHaveBeenCalledWith('item-1', 1, expect.stringMatching(/^tab-/))
    })
    await waitFor(() => { expect(boardIterationContext).toHaveBeenCalledWith('item-1', '') })
  })

  it('edits the iteration draft and applies it with the default scope', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationApply } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: LIVE_ATTEMPT })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(new RegExp(faberloomEn['mesa.iteration.live']))).toBeTruthy()
    expect((view.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Borrador')

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.iteration.apply'] }))
    const dialog = view.getByRole('dialog')
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- the role query widens to HTMLElement.
    expect((within(dialog).getByRole('combobox') as HTMLInputElement).value).toBe('puntual')
    fireEvent.click(within(dialog).getAllByRole('button', { name: faberloomEn['mesa.iteration.apply'] })[0] as HTMLElement)
    await waitFor(() => {
      expect(boardIterationApply).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1',
        generation: 4,
        actorSession: expect.stringMatching(/^tab-/u),
        baseVersion: 1,
        scope: 'puntual',
      })
    })
  })

  it('applies with the scope the selector names', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationApply } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: LIVE_ATTEMPT })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.iteration.apply'] }))
    const dialog = view.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'cuenta' } })
    fireEvent.click(within(dialog).getAllByRole('button', { name: faberloomEn['mesa.iteration.apply'] })[0] as HTMLElement)
    await waitFor(() => {
      expect(boardIterationApply).toHaveBeenCalledWith('item-1', expect.objectContaining({ scope: 'cuenta' }))
    })
  })

  it('asks which version wins before applying over a pending candidate', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationApply } = await bench()
    const candidate = { id: 'c1', hash: 'h1', summary: 'Versión nueva', at: '2026-10-28T09:00:00Z' }
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1', pendingCandidate: candidate },
    } as never)
    boardIteration.mockResolvedValue({
      ok: true,
      value: { ...LIVE_ATTEMPT, candidatePending: true },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.iteration.apply'] }))
    const dialog = view.getByRole('dialog')
    const confirm = within(dialog).getAllByRole('button', { name: faberloomEn['mesa.iteration.apply'] })[0] as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.click(within(dialog).getByRole('button', { name: faberloomEn['mesa.adopt'] }))
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await waitFor(() => {
      expect(boardIterationApply).toHaveBeenCalledWith('item-1', expect.objectContaining({
        scope: 'puntual',
        candidate: { id: 'c1', hash: 'h1', decision: 'adopt' },
      }))
    })
  })

  it('W-33 · keeps the draft when saving and exiting', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationPause, boardIterationCancel, boardIterationApply } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: LIVE_ATTEMPT })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.iteration.saveExit'] }))
    await waitFor(() => {
      expect(boardIterationPause).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1', generation: 4, actorSession: expect.stringMatching(/^tab-/u), reason: 'guardar-y-salir',
      })
    })
    expect(boardIterationCancel).not.toHaveBeenCalled()
    expect(boardIterationApply).not.toHaveBeenCalled()
  })

  it('W-11 · discards the changes without applying them', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationCancel, boardIterationApply, boardIterationPause } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: LIVE_ATTEMPT })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.iteration.discardChanges'] }))
    const dialog = view.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: faberloomEn['mesa.iteration.discardChanges'] }))
    await waitFor(() => {
      expect(boardIterationCancel).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1', generation: 4, actorSession: expect.stringMatching(/^tab-/u),
      })
    })
    expect(boardIterationApply).not.toHaveBeenCalled()
    expect(boardIterationPause).not.toHaveBeenCalled()
  })

  it('shows the differences of a stale draft and never overwrites', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationDraft, boardIterationResume, boardSaveEdits } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, version: 2, summary: 'Versión nueva', iterationDraftKey: 'iter-1' },
    } as never)
    boardIteration.mockResolvedValue({
      ok: true,
      value: { ...IDLE_ATTEMPT, baseVersion: 1, draft: { ...LIVE_ATTEMPT.draft, outdated: true }, draftOutdated: true },
    })
    boardIterationDraft.mockResolvedValue({
      ok: true,
      value: {
        draft: { ...LIVE_ATTEMPT.draft, baseVersion: 1 },
        differences: [{ field: 'total', draftValue: '1200', currentValue: '1000' }],
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iteration.diffTitle'])).toBeTruthy()
    expect(view.getByText('1200')).toBeTruthy()
    expect(view.getByText('1000')).toBeTruthy()
    expect(boardSaveEdits).not.toHaveBeenCalled()
    expect(boardIterationResume).not.toHaveBeenCalled()
  })

  it('W-71 · keeps the Ctrl shortcuts inert inside the draft field', async () => {
    const { runtime, view, boardDetail, boardSaveEdits, boardIteration } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    boardIteration.mockResolvedValue({ ok: true, value: undefined })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    const editor = await view.findByRole('textbox')
    fireEvent.change(editor, { target: { value: 'Corregido' } })
    fireEvent.keyDown(editor, { key: 's', ctrlKey: true })
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })
    expect(boardSaveEdits).not.toHaveBeenCalled()
    expect(await view.findByText('③ Draft')).toBeTruthy()
  })

  it('stores the draft area on the attempt instead of the item summary', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationSaveDraft, boardSaveDraft } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: LIVE_ATTEMPT })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    const editor = await view.findByRole('textbox')
    fireEvent.change(editor, { target: { value: 'Precio 1200' } })
    await waitFor(() => {
      expect(boardIterationSaveDraft).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1', generation: 4, actorSession: expect.stringMatching(/^tab-/u),
        baseVersion: 1, summary: 'Precio 1200',
      })
    }, { timeout: 3_000 })
    expect(boardSaveDraft).not.toHaveBeenCalled()
  })

  it('never renders a late answer for a dead attempt as the item data', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationSaveDraft, boardSaveEdits } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration
      .mockResolvedValueOnce({ ok: true, value: LIVE_ATTEMPT })
      .mockResolvedValue({ ok: true, value: IDLE_ATTEMPT })
    boardIterationSaveDraft.mockResolvedValue({
      ok: true, value: { summary: 'Tarde', baseVersion: 1, linked: false },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    const editor = await view.findByRole('textbox')
    fireEvent.change(editor, { target: { value: 'Tarde' } })
    await waitFor(() => { expect(boardIterationSaveDraft).toHaveBeenCalled() }, { timeout: 3_000 })
    await waitFor(() => { expect((view.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Borrador') })
    expect(boardSaveEdits).not.toHaveBeenCalled()
    expect(view.getByRole('button', { name: faberloomEn['mesa.iterate'] })).toBeTruthy()
  })

  it('renews the attempt this tab holds on the cadence the host projects', async () => {
    const { runtime, boardDetail, boardIteration, boardIterationRenew } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: { ...LIVE_ATTEMPT, renewalSeconds: 0.05 } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await waitFor(() => {
      expect(boardIterationRenew).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1', generation: 4, actorSession: expect.stringMatching(/^tab-/u),
      })
    }, { timeout: 3_000 })
  })

  it('returns to the paused state with its draft when the renewal loses the lock', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationRenew, boardIterationSaveDraft, boardSaveEdits } = await bench()
    boardDetail
      .mockResolvedValueOnce({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
      .mockResolvedValue({ ok: true, value: DETAIL } as never)
    let releasePaused: (value: unknown) => void = () => {}
    const pausedRead = new Promise<unknown>((resolve) => { releasePaused = resolve })
    boardIteration
      .mockResolvedValueOnce({ ok: true, value: { ...LIVE_ATTEMPT, renewalSeconds: 0.05 } })
      .mockImplementationOnce(() => pausedRead)
      .mockResolvedValue({ ok: true, value: { ...IDLE_ATTEMPT, draft: LIVE_ATTEMPT.draft } })
    boardIterationRenew
      .mockResolvedValueOnce({
        ok: false,
        error: { code: 'LOCK_LOST', message: 'faberloom: LOCK_LOST — the item is not iterating or its lock expired' },
      })
      .mockImplementation(() => new Promise(() => {}))
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await waitFor(() => { expect(boardIterationRenew).toHaveBeenCalled() })
    expect(await view.findByText(faberloomEn['mesa.iteration.lockLost'], undefined, { timeout: 3_000 })).toBeTruthy()
    // The last text reaches the dead attempt before the panel drops its mirror,
    // so the retained draft still offers it (W-43, W-57).
    await waitFor(() => {
      expect(boardIterationSaveDraft).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1', generation: 4, actorSession: expect.stringMatching(/^tab-/u),
        baseVersion: 1, summary: 'Borrador',
      })
    })
    await waitFor(() => { expect(boardIteration).toHaveBeenCalledTimes(2) })
    await act(async () => {
      releasePaused({ ok: true, value: { ...IDLE_ATTEMPT, draft: LIVE_ATTEMPT.draft } })
      await pausedRead
    })
    expect(await view.findByText(faberloomEn['mesa.iterationDraft'])).toBeTruthy()
    expect(view.queryByRole('button', { name: faberloomEn['mesa.iteration.saveExit'] })).toBeNull()
    expect(boardSaveEdits).not.toHaveBeenCalled()
  })

  it('keeps the last text in the panel when another tab holds the attempt', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationRenew, boardIterationSaveDraft } = await bench()
    boardDetail
      .mockResolvedValueOnce({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
      .mockResolvedValue({ ok: true, value: DETAIL } as never)
    const held = {
      ...LIVE_ATTEMPT, renewalSeconds: 0.05, draft: { ...LIVE_ATTEMPT.draft, summary: 'Borrador' },
    }
    boardIteration
      .mockResolvedValueOnce({ ok: true, value: held })
      .mockResolvedValue({ ok: true, value: { ...held, lockBy: 'tab-other' } })
    // The attempt reads as this tab's when the timer starts and as the other
    // tab's after the refusal; the late draft write meets the same held lock.
    boardIterationSaveDraft.mockResolvedValue({
      ok: false,
      error: { code: 'LOCK_HELD', message: 'faberloom: LOCK_HELD — another tab session holds the attempt' },
    })
    boardIterationRenew.mockResolvedValue({
      ok: false,
      error: { code: 'LOCK_HELD', message: 'faberloom: LOCK_HELD — another tab session holds the attempt' },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iteration.residueKept'], undefined, { timeout: 3_000 })).toBeTruthy()
    await waitFor(() => {
      expect(boardIterationSaveDraft).toHaveBeenCalledWith('item-1', {
        iterationId: 'iter-1', generation: 4, actorSession: expect.stringMatching(/^tab-/u),
        baseVersion: 1, summary: 'Borrador',
      })
    })
    expect(await view.findByText(faberloomEn['mesa.iteration.otherTab'])).toBeTruthy()
    expect((view.getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true)
    expect(view.queryByRole('button', { name: faberloomEn['mesa.iteration.saveExit'] })).toBeNull()
  })

  it('reads the item and offers no exit while another tab iterates it', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationRenew, boardIterationApply, boardSaveEdits } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({
      ok: true, value: { ...LIVE_ATTEMPT, lockBy: 'tab-other', renewalSeconds: 0.05 },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iteration.otherTab'])).toBeTruthy()
    expect((view.getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true)
    const exits = ['mesa.iteration.apply', 'mesa.iteration.discardChanges', 'mesa.iteration.saveExit', 'mesa.iteration.toSpaceloom'] as const
    for (const key of exits) expect(view.queryByRole('button', { name: faberloomEn[key] })).toBeNull()
    // The exits stay shut for the keyboard too: neither the apply dialog nor a
    // save may start from a tab that does not hold the attempt.
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    expect(view.queryByRole('dialog')).toBeNull()
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(boardIterationRenew).not.toHaveBeenCalled()
    expect(boardIterationApply).not.toHaveBeenCalled()
    expect(boardSaveEdits).not.toHaveBeenCalled()
  })

  it('reports a correction that could not be recorded after the apply commits', async () => {
    const { runtime, view, boardDetail, boardIteration, boardIterationApply } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: LIVE_ATTEMPT })
    boardIterationApply.mockResolvedValue({
      ok: true,
      value: { iteration: IDLE_ATTEMPT, correctionError: 'faberloom: NO_DATA_CLASS — a correction carries the data classes' },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.iteration.apply'] }))
    const dialog = view.getByRole('dialog')
    fireEvent.click(within(dialog).getAllByRole('button', { name: faberloomEn['mesa.iteration.apply'] })[0] as HTMLElement)
    expect(await view.findByText(/NO_DATA_CLASS/u)).toBeTruthy()
  })

  it('reports a correction that could not be recorded after the edit is saved', async () => {
    const { runtime, view, boardDetail, boardSaveEdits } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    boardSaveEdits.mockResolvedValue({
      ok: true,
      value: { detail: DETAIL, correctionError: 'faberloom: NO_ACCESS — the correction origin is outside the actor scope' },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')
    ;(view.getByRole('article')).focus()
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'Corregido' } })
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    expect(await view.findByText(/NO_ACCESS/u)).toBeTruthy()
  })

  it('saves with Ctrl+S, toggles Lista with V, and refuses R when not stale', async () => {
    const { runtime, view, boardDetail, boardSaveEdits } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    ;(view.getByRole('article')).focus()
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'Corregido' } })
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await waitFor(() => {
      expect(boardSaveEdits).toHaveBeenCalledWith('item-1', expect.objectContaining({ changes: { summary: 'Corregido' } }))
    })

    fireEvent.keyDown(window, { key: 'v' })
    expect(await view.findByText(faberloomEn['mesa.account'])).toBeTruthy()

    // Shortcuts are card commands: the List offers no card, so R waits until the
    // reader is back in Foco with the card focused (§9.9).
    chooseView(view, faberloomEn['mesa.tab.foco'])
    await view.findByText('③ Draft')
    ;(view.getByRole('article')).focus()
    fireEvent.keyDown(window, { key: 'r' })
    expect(await view.findByText(faberloomEn['mesa.notStale'])).toBeTruthy()
  })

  it('queues the visible items with a localized priority', async () => {
    const row = OVERVIEW.board[0]
    const overview = {
      ...OVERVIEW,
      board: [
        { ...row, id: 'item-a', title: 'PF 2520-2026', severity: 'CRITICAL' },
        { ...row, id: 'item-b', title: 'PF 2487-2026', severity: 'HIGH' },
      ],
    }
    const { runtime, view, boardDetail } = await bench({ ok: true, value: overview })
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, id: 'item-a', title: 'PF 2520-2026' } } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect((await view.findAllByText('PF 2520-2026')).length).toBeGreaterThan(0)
    expect(view.getAllByText(faberloomEn['mesa.severity.critical']).length).toBeGreaterThan(0)
    expect(view.getByText(faberloomEn['mesa.queue'])).toBeTruthy()
  })

  it('opens the reminder sheet from the card menu and writes once with the row version', async () => {
    const { runtime, view, boardDetail, boardSetReminder } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, reminderAt: null, reminderConfirmed: false },
    } as never)
    boardSetReminder.mockResolvedValue({
      ok: true,
      value: { at: '2026-12-03T14:00:00.000Z', version: 3, confirmed: true },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await view.findByText('Preparar proforma')

    fireEvent.click(view.getAllByRole('button', { name: faberloomEn['mesa.card.more'] })[0] as HTMLElement)
    fireEvent.click(view.getByRole('menuitem', { name: new RegExp(faberloomEn['mesa.card.remindTomorrow'], 'u') }))
    const sheet = await view.findByRole('dialog')

    fireEvent.click(within(sheet).getByRole('button', { name: faberloomEn['w36.reminder.save'] }))
    await waitFor(() => { expect(boardSetReminder).toHaveBeenCalledTimes(1) })
    expect(boardSetReminder).toHaveBeenCalledWith('item-1', expect.any(String), 2)
    expect(await within(sheet).findByText(faberloomEn['w36.reminder.confirmed'])).toBeTruthy()
  })

  it('opens the space-less list from the notice and shows the per-row result', async () => {
    const { runtime, view, noticeBanners, boardSpaceLessRows, boardAssignWorkspaceBatch } = await bench()
    noticeBanners.mockResolvedValue({
      ok: true,
      value: [{
        state: 'no-space',
        icon: 'neutral',
        text: '212 sin espacio',
        where: 'Mesa · pedidos',
        actions: [{
          id: 'confirm-spaces',
          label: 'Confirm spaces',
          filled: false,
          blocked: null,
          destination: { kind: 'navigate', to: 'mesa' },
        }],
      }],
    })
    boardSpaceLessRows.mockResolvedValue({
      ok: true,
      value: {
        rows: [{ id: 'item-9', title: 'Pedido sin espacio', signal: 'marluvas', rowVersion: 4 }],
        destinations: [{ id: 'space-1', title: 'Marluvas', signals: ['marluvas'] }],
      },
    })
    boardAssignWorkspaceBatch.mockResolvedValue({
      ok: true,
      value: {
        rows: [{ id: 'item-9', spaceId: 'space-1', status: 'applied', block: null, rowVersion: 5 }],
        applied: 1, conflicted: 0, blocked: 0, stale: 0,
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })

    fireEvent.click(await view.findByRole('button', { name: 'Confirm spaces' }))
    await view.findByText('Pedido sin espacio')
    const list = view.getByRole('dialog')
    fireEvent.change(within(list).getByRole('combobox'), { target: { value: 'space-1' } })
    fireEvent.click(within(list).getByRole('button', { name: faberloomEn['w36.spaces.applyOne'] }))
    await waitFor(() => { expect(boardAssignWorkspaceBatch).toHaveBeenCalledTimes(1) })
    expect(boardAssignWorkspaceBatch).toHaveBeenCalledWith([
      { id: 'item-9', spaceId: 'space-1', expectedVersion: 4 },
    ])
    expect(await within(list).findByText(faberloomEn['w36.spaces.result.applied'])).toBeTruthy()
  })

  it('opens the case an incident notice names, and leaves the Mesa when it names none', async () => {
    const { runtime, view, noticeBanners, boardDetail } = await bench()
    const incident = (itemId: string | null, text: string) => ({
      state: 'incident',
      icon: 'grave',
      text,
      where: 'Mesa, siempre visible · la contención es automática',
      itemId,
      actions: [{
        id: 'view-details',
        label: 'Ver qué pasó',
        filled: true,
        blocked: null,
        destination: { kind: 'navigate', to: 'case' },
      }],
    })
    noticeBanners.mockResolvedValue({
      ok: true,
      value: [
        incident('item-1', 'Se suspendió la rutina «Vigía de correo»'),
        incident(null, 'Se suspendió una rutina sin pedido asociado'),
      ],
    })
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })

    fireEvent.click((await view.findAllByRole('button', { name: 'Ver qué pasó' }))[0] as HTMLElement)
    await view.findByRole('button', { name: faberloomEn['mesa.backToQueue'] })
    expect(boardDetail).toHaveBeenCalledWith('item-1')

    // A notice with no item cannot open a case: it only moves to the Mesa.
    fireEvent.click(within(view.container).getByRole('button', { name: faberloomEn['mesa.backToQueue'] }))
    fireEvent.click((await view.findAllByRole('button', { name: 'Ver qué pasó' }))[1] as HTMLElement)
    expect(view.queryByRole('button', { name: faberloomEn['mesa.backToQueue'] })).toBeNull()
    expect(view.getByRole('navigation', { name: faberloomEn['mesa.queue'] })).toBeTruthy()
  })

  it('names the channel an item arrived through instead of an uninformative account', async () => {
    const row = OVERVIEW.board[0]
    const overview = { ...OVERVIEW, board: [{ ...row, accountRef: null, origin: 'mail' }] }
    const { runtime, view, boardDetail } = await bench({ ok: true, value: overview })
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, accountRef: null, origin: 'mail' } } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect((await view.findAllByText(faberloomEn['mesa.origin.mail'])).length).toBeGreaterThan(0)
  })

  it('walks the whole queue when the operator asks for more', async () => {
    const rows = Array.from({ length: 70 }, (_, index) => ({
      ...OVERVIEW.board[0],
      id: `item-${String(index)}`,
      title: `Tarea ${String(index)}`,
    }))
    const { runtime, view } = await bench({ ok: true, value: { ...OVERVIEW, board: rows } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await view.findByText('Tarea 0')).toBeTruthy()
    expect(view.queryByText('Tarea 69')).toBeNull()
    fireEvent.click(view.getByRole('button', { name: new RegExp(faberloomEn['mesa.showMore'], 'u') }))
    expect(view.getByText('Tarea 69')).toBeTruthy()
  })

  it('shows one notice and folds the rest behind a counter', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, stale: true, staleReason: 'El pedido cambio', pendingCandidate: { id: 'cand-1', hash: 'h2' } },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.candidate'])).toBeTruthy()
    expect(view.getByText('1 more notice')).toBeTruthy()
    expect(view.getByRole('button', { name: faberloomEn['mesa.adopt'] })).toBeTruthy()
  })

  it('blocks approval and explains why when a blocking control failed', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        checks: [{
          id: 'proforma.price', class: 'bloqueante', status: 'fail', source: 'mwt.price',
          sourceVersion: '7', checkedAt: '2026-10-28T10:00:00Z', fields: ['lines[0].unitPrice'], reason: 'PRICE_MISSING',
        }],
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.check.price'])).toBeTruthy()
    // A control that found no price to compare reports the gap, not a failure.
    expect(view.getByText(faberloomEn['mesa.status.nodata'])).toBeTruthy()
    // The gate stays: there is nothing to approve without the artifact.
    expect(view.getByText(faberloomEn['mesa.checks.blockedNoData'])).toBeTruthy()
    expect((view.getByRole('button', { name: faberloomEn['action.approve'] }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('marks a real mismatch as a failure', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        checks: [{
          id: 'proforma.price', class: 'bloqueante', status: 'fail', source: 'mwt.price',
          sourceVersion: '7', checkedAt: '2026-10-28T10:00:00Z', fields: ['lines[0].unitPrice'], reason: 'PRICE_MISMATCH',
        }],
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.check.price'])).toBeTruthy()
    expect(view.getByText(faberloomEn['mesa.status.fail'])).toBeTruthy()
    expect(view.getByText(faberloomEn['mesa.check.why.pricemismatch'])).toBeTruthy()
  })

  it('requires accepting a failing confirmation control before approving', async () => {
    const { runtime, view, boardDetail, boardApprove } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        checks: [{
          id: 'proforma.stock', class: 'confirmacion', status: 'warning', source: 'mwt.stock',
          sourceVersion: '3', checkedAt: '2026-10-28T10:00:00Z', fields: [], reason: null,
        }],
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.approve'] }))
    const confirm = view.getByRole('button', { name: faberloomEn['action.confirm'] }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.click(within(view.getByRole('dialog')).getByRole('checkbox'))
    expect((view.getByRole('button', { name: faberloomEn['action.confirm'] }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.confirm'] }))
    await waitFor(() => {
      expect(boardApprove).toHaveBeenCalledWith('item-1', expect.objectContaining({ confirmations: ['proforma.stock'] }))
    })
  })

  it('W-72 · closes the approval dialog with Escape while focus is inside it', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: {
        ...DETAIL,
        checks: [{
          id: 'proforma.stock', class: 'confirmacion', status: 'warning', source: 'mwt.stock',
          sourceVersion: '3', checkedAt: '2026-10-28T10:00:00Z', fields: [], reason: null,
        }],
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.approve'] }))
    const checkbox = within(view.getByRole('dialog')).getByRole('checkbox')
    checkbox.focus()
    fireEvent.keyDown(checkbox, { key: 'Escape' })
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })
  })

  it('keeps a priority column with no cards and explains it', async () => {
    const { runtime, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    chooseView(view, faberloomEn['mesa.tab.kanban'])
    for (const key of ['mesa.severity.low', 'mesa.severity.medium', 'mesa.severity.high', 'mesa.severity.critical'] as const) {
      expect(await view.findByRole('heading', { name: new RegExp(faberloomEn[key], 'u') })).toBeTruthy()
    }
    expect(view.getAllByText(faberloomEn['mesa.column.empty'])).toHaveLength(3)
  })

  it('routes a candidate through the attempt instead of adopting it standalone', async () => {
    const { runtime, view, boardDetail, boardIteration } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, pendingCandidate: { id: 'cand-1', hash: 'h2', summary: 'nueva', at: '2026-10-28T10:00:00Z' } },
    } as never)
    boardIteration.mockResolvedValue({
      ok: true,
      value: { ...LIVE_ATTEMPT, candidatePending: true, lockBy: null },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText(faberloomEn['mesa.iteration.candidateInAttempt'])).toBeTruthy()
    expect(view.queryByRole('button', { name: faberloomEn['mesa.adopt'] })).toBeNull()
  })

  it('opens the selected task in the Foco detail', async () => {
    const { runtime, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await view.findByText('Preparar proforma')).toBeTruthy()
    expect(view.getByRole('button', { name: new RegExp(`^${faberloomEn['mesa.view.button'].replace('{view}', '')}`, 'u') })).toBeTruthy()
  })

  it('adds recipients as chips with suggestions, removes them, and starts with the account signature', async () => {
    const message = {
      id: '1', connectionId: null, account: null, messageId: '<a@b>', from: 'Compras <compras@eguisa.example>',
      to: 'yo@muitowork.com', cc: 'logistica@eguisa.example', subject: 'OC 700', date: '2026-09-27',
      references: null, seen: true,
    }
    const { runtime, view, emailSignatures, saveEmailSignature } = await bench(
      { ok: true, value: OVERVIEW },
      undefined,
      {
        drafts: [],
        inbox: [message],
        signatures: [{ account: null, text: 'Álvaro Alfaro\nCEO', html: '', auto: true, updatedAt: '2026-11-20T00:00:00Z' }],
      },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 700')
    await waitFor(() => { expect(emailSignatures).toHaveBeenCalled() })

    fireEvent.click(view.getByRole('button', { name: faberloomEn['email.newDraft'] }))
    // The signature of the sending account opens the body.
    const body = await view.findByRole('textbox', { name: faberloomEn['field.body'] })
    expect(body.textContent).toContain('Álvaro Alfaro')

    // Typing offers the addresses the mailbox already knows.
    const input = await view.findByRole('textbox', { name: faberloomEn['field.to'] })
    fireEvent.change(input, { target: { value: 'comp' } })
    fireEvent.mouseDown(await view.findByRole('option', { name: 'compras@eguisa.example' }))
    const group = view.getByRole('group', { name: faberloomEn['field.to'] })
    expect(within(group).getByText('compras@eguisa.example')).toBeTruthy()
    // A second address joins as its own chip, and each chip is removable.
    fireEvent.change(input, { target: { value: 'logistica@eguisa.example' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(within(group).getByText('logistica@eguisa.example')).toBeTruthy()
    fireEvent.click(within(group).getByRole('button', { name: `${faberloomEn['action.remove']} logistica@eguisa.example` }))
    expect(within(group).queryByText('logistica@eguisa.example')).toBeNull()

    // The signature editor stores both bodies for the chosen account.
    fireEvent.click(view.getByRole('button', { name: faberloomEn['email.signature'] }))
    const editor = await view.findByRole('textbox', { name: faberloomEn['email.signatureText'] }) as HTMLTextAreaElement
    expect(editor.value).toBe('Álvaro Alfaro\nCEO')
    fireEvent.change(editor, { target: { value: 'Álvaro Alfaro\nCEO\nMuito Work' } })
    const markup = await view.findByRole('textbox', { name: faberloomEn['email.signatureHtml'] }) as HTMLTextAreaElement
    fireEvent.change(markup, { target: { value: '<p><strong>Álvaro Alfaro</strong><br>CEO · Muito Work</p>' } })
    // The preview renders the markup in its own sandboxed document.
    fireEvent.click(view.getByRole('button', { name: faberloomEn['email.signaturePreviewShow'] }))
    const preview = await view.findByTitle(faberloomEn['email.signaturePreview'])
    expect(preview.getAttribute('srcDoc')).toContain('<strong>Álvaro Alfaro</strong>')
    const editorForm = await view.findByRole('form', { name: faberloomEn['email.signature'] })
    fireEvent.click(within(editorForm).getByRole('button', { name: faberloomEn['action.save'] }))
    await waitFor(() => {
      expect(saveEmailSignature).toHaveBeenCalledWith(
        null,
        'Álvaro Alfaro\nCEO\nMuito Work',
        true,
        '<p><strong>Álvaro Alfaro</strong><br>CEO · Muito Work</p>',
      )
    })
  })

  it('lists a read-only MCP account in the signature editor and embeds an uploaded image', async () => {
    const mcpAccount = 'mcp-account-1'
    const folders = [{
      connectionId: 'mcp-1', account: mcpAccount, source: 'mcp',
      address: 'alvaro@muitowork.com', server: 'correo', folders: [], error: null,
    }]
    const { runtime, view, saveEmailSignature } = await bench(
      { ok: true, value: OVERVIEW },
      undefined,
      { drafts: [], inbox: [], signatures: [], folders },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.signature'] }))
    const select = (await view.findByRole('combobox')) as HTMLSelectElement
    const option = [...select.options].find(entry => entry.value === mcpAccount)
    expect(option?.textContent).toBe(
      faberloomEn['email.signatureAccountReadOnly'].replace('{account}', 'alvaro@muitowork.com'),
    )
    // Choosing the MCP account loads (and later saves) the signature for it.
    fireEvent.change(select, { target: { value: mcpAccount } })

    const upload = view.getByLabelText(faberloomEn['email.signatureImage']) as HTMLInputElement
    const image = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' })
    fireEvent.change(upload, { target: { files: [image] } })
    const markup = await view.findByRole('textbox', { name: faberloomEn['email.signatureHtml'] }) as HTMLTextAreaElement
    await waitFor(() => { expect(markup.value).toContain('data:image/png;base64,') })
    const editor = await view.findByRole('form', { name: faberloomEn['email.signature'] })
    fireEvent.submit(editor)
    await waitFor(() => {
      expect(saveEmailSignature).toHaveBeenCalledWith(mcpAccount, expect.any(String), true, expect.stringContaining('<img src="data:image/png;base64,'))
    })
  })

  it('sends an email draft from the Correo panel', async () => {
    const draft = {
      id: 'draft-1', to: ['cliente@mwt.one'], cc: [], bcc: [], account: null, attachments: [], references: [],
      revision: 'rev-1', subject: 'Propuesta', text: 'cuerpo',
      html: '',
      status: 'draft', aiText: null, inReplyTo: null, spaceId: null, createdAt: '2026-09-27T00:00:00Z',
      updatedAt: '2026-09-27T00:00:00Z',
    }
    const { runtime, sendEmailDraft, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [draft], inbox: [] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    fireEvent.click(await view.findByRole('button', { name: new RegExp(faberloomEn['email.drafts'], 'u') }))
    await view.findByText('Propuesta')
    fireEvent.click(view.getByText('Propuesta').closest('button') as HTMLButtonElement)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.send'] }))
    await waitFor(() => { expect(sendEmailDraft).toHaveBeenCalledWith('draft-1', '2026-09-27T00:00:00Z', 'rev-1') })
  })

  it('lists drafts as mail rows with their recipient, account, and attachments', async () => {
    const draft = {
      id: 'draft-2', to: ['cliente@mwt.one', 'copia@mwt.one'], cc: [], bcc: [], account: null,
      attachments: [{ name: 'factura.pdf', mediaType: 'application/pdf', size: 4 }],
      references: [], revision: 'rev-2', subject: 'Factura 2494-2026', text: 'cuerpo',
      html: '',
      status: 'draft', aiText: null, inReplyTo: null, spaceId: null,
      createdAt: '2026-11-23T10:00:00Z', updatedAt: '2026-11-23T11:00:00Z',
    }
    const { runtime, view, deleteEmailDraft } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [draft], inbox: [] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    fireEvent.click(await view.findByRole('button', { name: new RegExp(faberloomEn['email.drafts'], 'u') }))
    await view.findByText('Factura 2494-2026')

    const list = view.getByRole('list', { name: faberloomEn['email.drafts'] })
    expect(within(list).getByText('cliente@mwt.one')).toBeTruthy()
    expect(within(list).getByText('+1')).toBeTruthy()
    expect(within(list).getByText(faberloomEn['email.attachmentCount'].replace('{count}', '1'))).toBeTruthy()
    expect(view.queryByRole('row')).toBeNull()

    fireEvent.click(within(list).getByRole('button', {
      name: `${faberloomEn['action.delete']} Factura 2494-2026`,
    }))
    await waitFor(() => { expect(deleteEmailDraft).toHaveBeenCalledWith('draft-2', undefined) })
  })

  it('asks the owner to settle a send whose transport result is unknown', async () => {
    const draft = {
      id: 'draft-1', to: ['cliente@mwt.one'], cc: [], bcc: [], account: null, attachments: [], references: [],
      revision: 'rev-1', subject: 'Propuesta', text: 'cuerpo',
      html: '',
      status: 'draft', aiText: null, inReplyTo: null, spaceId: null, createdAt: '2026-09-27T00:00:00Z',
      updatedAt: '2026-09-27T00:00:00Z',
    }
    const { runtime, sendEmailDraft, emailSendIntents, emailResolveSend, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [draft], inbox: [] },
    )
    sendEmailDraft.mockResolvedValue({ ok: false, error: { message: 'faberloom: el transporte no confirmó el envío (conexión cerrada)' } } as never)
    emailSendIntents.mockResolvedValue({ ok: true, value: [{ draftId: 'draft-1', status: 'unknown' }] } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    fireEvent.click(await view.findByRole('button', { name: new RegExp(faberloomEn['email.drafts'], 'u') }))
    await view.findByText('Propuesta')
    fireEvent.click(view.getByText('Propuesta').closest('button') as HTMLButtonElement)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.send'] }))
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.sendUnknownYes'] }))
    await waitFor(() => { expect(emailResolveSend).toHaveBeenCalledWith('draft-1', 'sent') })
  })

  it('does not offer reconciliation while the first send is still in flight', async () => {
    const draft = {
      id: 'draft-1', to: ['cliente@mwt.one'], cc: [], bcc: [], account: null, attachments: [], references: [],
      revision: 'rev-1', subject: 'Propuesta', text: 'cuerpo',
      html: '',
      status: 'draft', aiText: null, inReplyTo: null, spaceId: null, createdAt: '2026-09-27T00:00:00Z',
      updatedAt: '2026-09-27T00:00:00Z',
    }
    const { runtime, sendEmailDraft, emailSendIntents, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [draft], inbox: [] },
    )
    sendEmailDraft.mockResolvedValue({ ok: false, error: { message: 'faberloom: ya hay un envío en curso para este borrador' } } as never)
    emailSendIntents.mockResolvedValue({ ok: true, value: [{ draftId: 'draft-1', status: 'sending' }] } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    fireEvent.click(await view.findByRole('button', { name: new RegExp(faberloomEn['email.drafts'], 'u') }))
    await view.findByText('Propuesta')
    fireEvent.click(view.getByText('Propuesta').closest('button') as HTMLButtonElement)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.send'] }))

    await waitFor(() => { expect(emailSendIntents).toHaveBeenCalledWith('draft-1') })
    expect(view.queryByRole('button', { name: faberloomEn['email.sendUnknownYes'] })).toBeNull()
    expect(view.queryByRole('button', { name: faberloomEn['email.sendUnknownNo'] })).toBeNull()
  })

  it('opens the selected mail in the reading pane with only Responder and the row menu', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, view } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] })
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')

    openMailRow(view, 'OC 505433')

    const pane = await view.findByRole('complementary', { name: faberloomEn['email.read'] })
    expect(within(pane).getByRole('heading', { name: 'OC 505433' })).toBeTruthy()
    expect(within(pane).getByText('proveedor@mwt.one')).toBeTruthy()
    // V3_03: the thread header keeps only Responder and the "⋯" menu.
    expect(within(pane).queryByRole('button', { name: faberloomEn['action.close'] })).toBeNull()
    expect(within(pane).getByRole('button', { name: faberloomEn['email.reply'] })).toBeTruthy()
    expect(within(pane).getByRole('button', { name: faberloomEn['mail.thread.more'] })).toBeTruthy()
  })

  it('shows the loading and error states inside the reading pane', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, emailRead, view } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] })
    emailRead.mockResolvedValue({ ok: false, error: { message: 'buzón no disponible' } } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')

    const pane = await view.findByRole('complementary', { name: faberloomEn['email.read'] })
    expect(within(pane).getByText('buzón no disponible')).toBeTruthy()
  })

  it('paints sender HTML inert: no scripts, no remote requests, a CSP inside the frame', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, emailRead, emailImage, view } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] })
    emailRead.mockResolvedValue({
      ok: true,
      value: {
        account: 'proveedor@mwt.one',
        text: '',
        html: '<p>Hola</p><script>alert(1)</script><img src="https://tracker.example/p.png" alt="logo"><form action="https://evil.example"><button>Aprobar</button></form>',
        attachments: [],
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')

    const frame = await view.findByTitle(faberloomEn['field.body']) as HTMLIFrameElement
    // The Host fetches the image, so the frame paints it from data: and never
    // hands the sender's address to the browser.
    await waitFor(() => {
      expect(frame.getAttribute('srcdoc') ?? '').toContain('data:image/png;base64,aW1n')
    })
    const srcdoc = frame.getAttribute('srcdoc') ?? ''
    expect(emailImage).toHaveBeenCalledWith('https://tracker.example/p.png')
    expect(srcdoc).toContain('Content-Security-Policy')
    expect(srcdoc).toContain('default-src \'none\'')
    expect(srcdoc).toContain('Hola')
    expect(srcdoc).not.toContain('<script')
    expect(srcdoc).not.toContain('tracker.example')
    expect(srcdoc).not.toContain('<form')
    expect(frame.getAttribute('sandbox')).toBe('')
  })

  it('switches the surface look and remembers it', async () => {
    const { runtime, view } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [] })
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText(faberloomEn['email.newDraft'])

    const surface = view.container.querySelector(`.${lookClassName('a')}`)
    expect(surface).not.toBeNull()
    fireEvent.click(view.getByRole('button', { name: faberloomEn['email.look'] }))
    await waitFor(() => { expect(view.container.querySelector(`.${lookClassName('b')}`)).not.toBeNull() })
    expect(window.localStorage.getItem(LOOK_STORAGE_KEY)).toBe('b')
  })

  it('O5-04 · keeps only the mail gestures; Space, Routine, Learn and Task live in the chat', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, view } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] })
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')

    for (const label of [
      faberloomEn['task.createEmail'],
      faberloomEn['email.toSpace'],
      faberloomEn['routine.title'],
      faberloomEn['learn.button'],
    ]) {
      expect(view.queryByRole('button', { name: label })).toBeNull()
    }
    for (const label of [faberloomEn['email.markRead'], faberloomEn['email.trash'], faberloomEn['email.reply']]) {
      expect(view.getByRole('button', { name: label })).toBeTruthy()
    }
  })

  it('O5-04 · opens a task from an item and from zero', async () => {
    const { runtime, view, boardDetail, openTaskEntry } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    fireEvent.click(view.getByRole('button', { name: faberloomEn['task.createItem'] }))
    await waitFor(() => {
      expect(openTaskEntry).toHaveBeenCalledWith(expect.objectContaining({ kind: 'item', ref: 'item-1', title: 'Preparar proforma' }))
    })

    fireEvent.click(view.getByRole('button', { name: faberloomEn['task.new'] }))
    fireEvent.change(await view.findByRole('textbox', { name: faberloomEn['w36.create.titleField'] }), { target: { value: 'Revisar precios' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['w36.create.create'] }))
    await waitFor(() => {
      expect(openTaskEntry).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'scratch', title: 'Revisar precios' }))
    })
  })

  it('O5-04 · creates a task from a mail through the F27 form, once', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, view, openTaskEntry } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] })
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')

    openMailRowMenu(view, 'OC 505433')
    fireEvent.click(view.getByRole('menuitem', { name: new RegExp(`^${faberloomEn['mail.row.task']}`, 'u') }))

    // The form names the origin with the mail's own reference.
    const dialog = await view.findByRole('dialog', { name: faberloomEn['w36.create.title'] })
    expect(within(dialog).getByText('42').tagName).toBe('CODE')
    const create = within(dialog).getByRole('button', { name: faberloomEn['w36.create.create'] }) as HTMLButtonElement
    fireEvent.click(create)
    fireEvent.click(create)
    await waitFor(() => {
      expect(openTaskEntry).toHaveBeenCalledTimes(1)
      expect(openTaskEntry).toHaveBeenCalledWith(expect.objectContaining({ kind: 'email', ref: '42', title: 'OC 505433' }))
    })
  })

  it('offers reply, mark-read and trash on an unread email in Correo', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, emailMarkSeen, emailTrash, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')
    expect(await view.findByRole('button', { name: faberloomEn['email.reply'] })).toBeTruthy()
    openMailRowMenu(view, 'OC 505433')
    fireEvent.click(view.getByRole('menuitem', { name: new RegExp(`^${faberloomEn['mail.row.markRead']}`, 'u') }))
    await waitFor(() => { expect(emailMarkSeen).toHaveBeenCalledWith('42', true, undefined) })
    openMailRowMenu(view, 'OC 505433')
    fireEvent.click(view.getByRole('menuitem', { name: new RegExp(`^${faberloomEn['mail.row.trash']}`, 'u') }))
    await waitFor(() => { expect(emailTrash).toHaveBeenCalledWith('42', 'proveedor@mwt.one', 'OC 505433', undefined) })
  })

  it('replies to all, forwards, moves to a folder and restores from Trash', async () => {
    const message = {
      id: 'c1:42', connectionId: 'c1', account: 'mwt@muitowork.com',
      messageId: '<x@y>', from: 'Compras <compras@eguisa.example>',
      to: 'mwt@muitowork.com, ventas@eguisa.example',
      cc: 'logistica@eguisa.example', subject: 'OC 505433', date: '2026-09-27',
      references: '<prev@y>', seen: false,
    }
    const folders = [
      { name: 'INBOX', specialUse: 'inbox' },
      { name: 'Archive', specialUse: null },
      { name: 'Trash', specialUse: 'trash' },
    ]
    const { runtime, emailMove, emailRestore, view } = await bench(
      { ok: true, value: OVERVIEW },
      undefined,
      {
        drafts: [],
        inbox: [message],
        folders: [{ connectionId: 'c1', account: 'mwt@muitowork.com', folders, error: null }],
      },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')

    // Reply all keeps the sender and the other recipients, drops the owner, and keeps Cc.
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.replyAll'] }))
    const toGroup = await view.findByRole('group', { name: faberloomEn['field.to'] })
    expect(within(toGroup).getByText('compras@eguisa.example')).toBeTruthy()
    expect(within(toGroup).getByText('ventas@eguisa.example')).toBeTruthy()
    // The owner's own address never joins the reply.
    expect(within(toGroup).queryByText('mwt@muitowork.com')).toBeNull()
    const ccGroup = await view.findByRole('group', { name: faberloomEn['field.cc'] })
    expect(within(ccGroup).getByText('logistica@eguisa.example')).toBeTruthy()
    const subject = await view.findByRole('textbox', { name: faberloomEn['field.subject'] }) as HTMLInputElement
    expect(subject.value).toBe(`${faberloomEn['email.replyPrefix']} OC 505433`)

    // Forward starts with no recipient and names the mail it forwards.
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.close'] }))
    openMailRow(view, 'OC 505433')
    openMailRowMenu(view, 'OC 505433')
    fireEvent.click(view.getByRole('menuitem', { name: new RegExp(`^${faberloomEn['mail.row.forward']}`, 'u') }))
    expect((await view.findByRole('textbox', { name: faberloomEn['field.subject'] }) as HTMLInputElement).value)
      .toBe(`${faberloomEn['email.forwardPrefix']} OC 505433`)
    const forwardTo = await view.findByRole('group', { name: faberloomEn['field.to'] })
    expect(within(forwardTo).queryByText('compras@eguisa.example')).toBeNull()

    // The reader moves the open message to a named folder of its own account.
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.close'] }))
    openMailRow(view, 'OC 505433')
    const move = await view.findByRole('combobox', { name: faberloomEn['email.move'] }) as HTMLSelectElement
    fireEvent.change(move, { target: { value: 'Archive' } })
    await waitFor(() => { expect(emailMove).toHaveBeenCalledWith('c1:42', 'Archive', undefined) })

    // Inside Trash the same control becomes Restore, which returns the mail to the inbox.
    const rail = await view.findByRole('navigation', { name: faberloomEn['email.views'] })
    fireEvent.click(within(rail).getAllByRole('button', { name: /mwt@muitowork\.com/u })[0] as HTMLButtonElement)
    fireEvent.click(await within(rail).findByRole('button', { name: new RegExp(faberloomEn['email.folders'], 'u') }))
    fireEvent.click(await within(rail).findByRole('button', { name: 'Trash' }))
    openMailRow(view, 'OC 505433')
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.restore'] }))
    await waitFor(() => { expect(emailRestore).toHaveBeenCalledWith('c1:42', 'Trash') })
    expect(await view.findByText(faberloomEn['email.restored'])).toBeTruthy()
    expect(view.queryByText(faberloomEn['state.writeError'])).toBeNull()
  })

  it('shows the space name and a snippet, toggles visibility, and deletes the memory from a modal', async () => {
    const named = { id: 'm1', spaceIds: ['space-1'], createdAt: '2026-09-25T00:00:00Z', visibility: 'private', text: `Correo «PO 505433»: ${'x'.repeat(400)}` }
    const orphan = { id: 'm2', spaceIds: ['gone'], createdAt: '2026-09-26T00:00:00Z', visibility: 'shared', text: 'Documento «PF 1.pdf»: resumen' }
    const { runtime, deleteSpaceMemory, setMemoryVisibility, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, {}, [named, orphan],
    )
    act(() => { runtime.panelInfo.set({ activePanelId: MEMORY }) })

    expect((await view.findAllByText('Marluvas')).length).toBeGreaterThan(0)
    expect(await view.findByText('(deleted space)')).toBeTruthy()

    const target = view.getAllByRole('row').find(row => row.textContent?.includes('Correo «PO 505433»'))
    fireEvent.click(target as HTMLTableRowElement)
    // A private entry offers to become shared again.
    fireEvent.click(await view.findByRole('button', { name: 'Make shared' }))
    await waitFor(() => { expect(setMemoryVisibility).toHaveBeenCalledWith('m1', 'shared') })

    const other = view.getAllByRole('row').find(row => row.textContent?.includes('Documento «PF 1.pdf»'))
    fireEvent.click(other as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: 'Make private' }))
    await waitFor(() => { expect(setMemoryVisibility).toHaveBeenCalledWith('m2', 'private') })

    fireEvent.click(target as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: 'Delete memory' }))
    await waitFor(() => { expect(deleteSpaceMemory).toHaveBeenCalledWith('m1') })
  })

  it('names the conversation a memory came from, opens it, and admits when it is gone', async () => {
    const captured = { id: 'm1', spaceIds: ['space-1'], createdAt: '2026-09-25T00:00:00Z', sessionId: 'sess-chat', text: 'Resultado: el usuario saludó' }
    const orphaned = { id: 'm2', spaceIds: [], createdAt: '2026-09-26T00:00:00Z', sessionId: 'sess-gone', text: 'Resultado: otra conversación' }
    const { runtime, layout, view } = await bench({ ok: true, value: OVERVIEW }, undefined, {}, [captured, orphaned])
    await runtime.sessions.add({ id: 'sess-chat', summary: { displayTitle: 'Saludo inicial' } }, { current: false })
    act(() => { runtime.panelInfo.set({ activePanelId: MEMORY }) })
    await view.findByText('Resultado: el usuario saludó')

    const row = (text: string): HTMLTableRowElement =>
      view.getAllByRole('row').find(candidate => candidate.textContent?.includes(text)) as HTMLTableRowElement

    // The distilled line names the conversation that produced it, and the modal
    // is how the operator reads that conversation instead of the summary alone.
    fireEvent.click(row('Resultado: el usuario saludó'))
    expect(await view.findByText('Saludo inicial')).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: 'Open conversation' }))
    await waitFor(() => { expect(layout.selectPanel).toHaveBeenCalledWith(null) })
    expect(runtime.sessions.calls.some(call => call.method === 'open' && call.args[0] === 'sess-chat')).toBe(true)

    // A Session this host no longer lists reads as gone: no action that cannot run.
    act(() => { runtime.panelInfo.set({ activePanelId: MEMORY }) })
    await view.findByText('Resultado: otra conversación')
    fireEvent.click(row('Resultado: otra conversación'))
    expect(await view.findByText('That conversation is no longer on this computer.')).toBeTruthy()
    expect(view.queryByRole('button', { name: 'Open conversation' })).toBeNull()
  })

  it('surfaces a memory visibility failure, resolved and rejected', async () => {
    const entry = { id: 'm1', spaceIds: ['space-1'], createdAt: '2026-09-25T00:00:00Z', text: 'Correo «PO 1»' }
    const { runtime, view, setMemoryVisibility } = await bench({ ok: true, value: OVERVIEW }, undefined, {}, [entry])
    setMemoryVisibility.mockResolvedValueOnce({ ok: false, error: { message: 'vis-down' } })
    act(() => { runtime.panelInfo.set({ activePanelId: MEMORY }) })
    const target = (await view.findAllByRole('row')).find(row => row.textContent?.includes('Correo «PO 1»'))
    fireEvent.click(target as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: 'Make private' }))
    expect(await view.findByText('vis-down')).toBeTruthy()

    setMemoryVisibility.mockRejectedValueOnce(new Error('vis-boom'))
    fireEvent.click(view.getByRole('button', { name: 'Make private' }))
    expect(await view.findByText(/vis-boom/)).toBeTruthy()
  })

  it('renders a date in the data role and a prose cell in the UI-body role', async () => {
    const entry = { id: 'm1', spaceIds: ['space-1'], createdAt: '2026-09-25T00:00:00Z', text: 'El precio se consulta antes de cotizar.' }
    const { runtime, view } = await bench({ ok: true, value: OVERVIEW }, undefined, {}, [entry])
    act(() => { runtime.panelInfo.set({ activePanelId: MEMORY }) })

    // A date is an exact value: it carries the data-role class, not the prose one.
    const date = await view.findByText('2026-09-25T00:00:00Z')
    expect(date.className).toBe(css.cellData)
    // The text beside it is prose and keeps the UI-body role.
    const prose = await view.findByText('El precio se consulta antes de cotizar.')
    expect(prose.className).toBe(css.cellName)
    expect(prose.className).not.toBe(css.cellData)
  })

  it('marks read and trashes a message from the Email panel', async () => {
    const message = { id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', subject: 'OC 505433', date: '2026-09-27' }
    const { runtime, emailMarkSeen, emailTrash, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')
    fireEvent.click(await view.findByRole('button', { name: 'Mark as read' }))
    await waitFor(() => { expect(emailMarkSeen).toHaveBeenCalledWith('42', true, undefined) })
    fireEvent.click(await view.findByRole('button', { name: 'Trash' }))
    await waitFor(() => { expect(emailTrash).toHaveBeenCalledWith('42', 'proveedor@mwt.one', 'OC 505433', undefined) })
  })

  it('assigns the responsible agent from the space detail', async () => {
    const detail = {
      ok: true,
      value: {
        id: 'space-1', title: 'Marluvas', parentId: null, inheritContext: true,
        excluded: [], members: [], sources: [], contextKeys: [], agentId: null, agentPermissions: {},
      },
    }
    const { runtime, saveSpace, view } = await bench({ ok: true, value: OVERVIEW }, detail)
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    const rows = await view.findAllByRole('row')
    fireEvent.click(rows[1] as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['spaces.home.openPermissions'] }))
    fireEvent.change(await view.findByRole('combobox', { name: 'Agent' }), { target: { value: 'agent-1' } })
    fireEvent.click(await view.findByRole('button', { name: 'Save' }))
    await waitFor(() => { expect(saveSpace).toHaveBeenCalledWith('space-1', expect.objectContaining({ agentId: 'agent-1' })) })
  })

  it('filters and remembers space-scoped memory', async () => {
    const { runtime, remember, spaceMemory, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: MEMORY }) })
    await waitFor(() => { expect(spaceMemory).toHaveBeenCalledWith(undefined) })
    fireEvent.change(view.getByRole('combobox', { name: 'Space' }), { target: { value: 'space-1' } })
    await waitFor(() => { expect(spaceMemory).toHaveBeenLastCalledWith('space-1') })
    fireEvent.change(view.getByPlaceholderText('Write what the agent must remember'), { target: { value: 'nota' } })
    fireEvent.click(view.getByRole('button', { name: 'Remember' }))
    await waitFor(() => { expect(remember).toHaveBeenCalledWith('nota', 'space-1') })
  })

  it('keeps the space form usable for a read-only identity (own spaces)', async () => {    const { runtime, createSpace, view } = await bench({ ok: true, value: { ...OVERVIEW, canWrite: false } })
    act(() => { runtime.panelInfo.set({ activePanelId: SPACES }) })
    fireEvent.click(await view.findByRole('button', { name: 'New space' }))
    const input = await view.findByPlaceholderText('Space name')
    expect(input).toHaveProperty('disabled', false)
    fireEvent.change(input, { target: { value: 'Propio' } })
    fireEvent.click(view.getByRole('button', { name: 'Create' }))
    await waitFor(() => { expect(createSpace).toHaveBeenCalledWith('Propio', undefined, undefined, true) })
  })
})

describe('faberloom work-flow canvas', () => {
  // jsdom omits PointerEvent; the panel listens to pointer events for dragging.
  beforeAll(() => {
    if (window.PointerEvent === undefined) {
      Object.defineProperty(window, 'PointerEvent', { value: window.MouseEvent, configurable: true })
    }
  })

  const row = { id: 'wf1', name: 'Anti-spam', status: 'draft', version: 1, nodes: 2, edges: 1, routineId: null, spaceId: 's1' }

  it('lists, selects, edits, connects, drags, and removes graph nodes', async () => {
    const {
      runtime, view, workflowOverview, workflowDetail, workflowRuns,
      addNode, updateNode, removeNode, connectNode, disconnectNode,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    const detailValue = {
      ...row, valid: true, problems: [],
      nodesList: [
        { id: 'n1', kind: 'trigger.email', title: 'correo', x: 0, y: 0, config: {} },
        { id: 'n2', kind: 'agent', title: 'clasifica', x: 260, y: 0, config: { agentId: 'agent-1' } },
      ],
      edgesList: [{ id: 'e1', from: 'n1', to: 'n2', condition: 'spam == true' }],
    }
    const refreshed = { ok: true, value: detailValue }
    workflowDetail.mockResolvedValue(refreshed)
    addNode.mockResolvedValue(refreshed)
    updateNode.mockResolvedValue(refreshed)
    removeNode.mockResolvedValue(refreshed)
    connectNode.mockResolvedValue(refreshed)
    disconnectNode.mockResolvedValue(refreshed)
    workflowRuns.mockResolvedValue({
      ok: true,
      value: [{ id: 'ex1', status: 'completed', routineVersion: 1, createdAt: 'now', updatedAt: 'now' }],
    })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(await view.findByText(/Anti-spam/))
    expect(await view.findByText('correo')).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: 'Logs' }))
    expect(await view.findByText('completed')).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: 'Close' }))

    fireEvent.click(view.getByText('correo'))
    fireEvent.change(view.getByPlaceholderText('Title'), { target: { value: 'nuevo' } })
    fireEvent.click(view.getByRole('button', { name: 'Save' }))
    await waitFor(() => { expect(updateNode).toHaveBeenCalledWith('wf1', 'n1', 'nuevo', 'trigger.email', '{"match":""}') })

    fireEvent.change(view.getByRole('combobox', { name: 'Node kind' }), { target: { value: 'imap.action' } })
    fireEvent.click(view.getByRole('button', { name: 'Add node' }))
    await waitFor(() => { expect(addNode).toHaveBeenCalledWith('wf1', 'imap.action', 'nuevo', '{"op":"search"}', undefined) })
    fireEvent.click(view.getByRole('button', { name: 'Remove node' }))
    await waitFor(() => { expect(removeNode).toHaveBeenCalledWith('wf1', 'n1') })

    fireEvent.keyDown(window, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'Enter' })
    await waitFor(() => { expect(removeNode).toHaveBeenCalledTimes(2) })

    fireEvent.click(view.getByRole('button', { name: 'Connections' }))
    fireEvent.click(view.getByRole('button', { name: /Disconnect/ }))
    await waitFor(() => { expect(disconnectNode).toHaveBeenCalledWith('wf1', 'e1') })

    fireEvent.click(view.getByText('correo'))
    fireEvent.click(view.getByRole('button', { name: 'Connect' }))
    fireEvent.click(view.getByText('clasifica'))
    await waitFor(() => { expect(connectNode).toHaveBeenCalledWith('wf1', 'n1', 'n2', undefined) })

    const svg = view.container.querySelector('svg[viewBox="0 0 900 320"]') as SVGSVGElement
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: 900, height: 320, right: 900, bottom: 320, x: 0, y: 0, toJSON: () => ({}),
    })
    fireEvent.pointerDown(view.getByText('correo'))
    fireEvent.pointerMove(svg, { clientX: 300, clientY: 160 })
    fireEvent.pointerUp(svg)
    fireEvent.pointerMove(svg, { clientX: 400, clientY: 160 })
    await waitFor(() => { expect(svg.textContent).toContain('correo') })
  })

  it('auto-selects a flow created from a template so its graph appears', async () => {
    const {
      runtime, view, workflowOverview, workflowDetail, workflowTemplates, createWorkflowFromTemplate,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [] })
    workflowTemplates.mockResolvedValue({
      ok: true,
      value: [{ id: 'anti-spam', name: 'Anti-spam', description: 'clasifica', nodes: 1, edges: 0 }],
    })
    createWorkflowFromTemplate.mockResolvedValue({
      ok: true,
      value: [{ id: 'wf2', name: 'Anti-spam', status: 'draft', version: 1, nodes: 1, edges: 0, routineId: null }],
    })
    workflowDetail.mockResolvedValue({
      ok: true,
      value: {
        id: 'wf2', name: 'Anti-spam', status: 'draft', version: 1, routineId: null,
        valid: true, problems: [], maxConcurrency: null,
        nodesList: [{ id: 'n1', kind: 'trigger.email', title: 'correo', x: 0, y: 0, config: {} }],
        edgesList: [],
      },
    })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(view.getByRole('button', { name: 'Templates' }))
    await view.findByRole('option', { name: 'Anti-spam' })
    fireEvent.change(view.getByRole('combobox', { name: 'Templates' }), { target: { value: 'anti-spam' } })
    await waitFor(() => {
      expect((view.getByRole('combobox', { name: 'Templates' }) as HTMLSelectElement).value).toBe('anti-spam')
    })
    fireEvent.click(view.getByRole('button', { name: 'Use template' }))

    await waitFor(() => { expect(workflowDetail).toHaveBeenCalledWith('wf2') })
    expect(await view.findByText('correo')).toBeTruthy()
  })

  it('creates, activates, exports, and points nodes at an agent and a connection', async () => {
    const {
      runtime, view, workflowOverview, workflowDetail, createWorkflow,
      setWorkflowStatus, exportWorkflow, updateNode, spaceTopology,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    const detailValue = {
      ...row, valid: true, problems: [], edgesList: [],
      nodesList: [
        { id: 'n1', kind: 'agent', title: 'clasifica', x: 0, y: 0, config: {} },
        { id: 'n2', kind: 'imap.action', title: 'borra', x: 260, y: 0, config: {} },
      ],
    }
    const refreshed = { ok: true, value: detailValue }
    workflowDetail.mockResolvedValue(refreshed)
    setWorkflowStatus.mockResolvedValue(refreshed)
    updateNode.mockResolvedValue(refreshed)
    spaceTopology.mockResolvedValue({
      ok: true,
      value: {
        spaces: [{ id: 's1', title: 'Marluvas' }],
        agents: [{ id: 'agent-1', name: 'Proformas' }],
        connections: [{ id: 'c1', label: 'IMAP' }],
        workspaces: [],
      },
    })
    createWorkflow.mockResolvedValue({ ok: true, value: [{ ...row, nodes: 2, edges: 0 }] })
    exportWorkflow.mockResolvedValue({ ok: true, value: { format: 'json', content: '{}' } })
    const open = vi.fn(() => null)
    const originalOpen = window.open
    window.open = open
    const urlAny = URL as unknown as { createObjectURL?: (blob: Blob) => string }
    const originalCreate = urlAny.createObjectURL
    urlAny.createObjectURL = vi.fn(() => 'blob:x')
    try {
      act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
      // The first flow is selected on load, so its graph is on screen.
      expect(await view.findByText(/Anti-spam/)).toBeTruthy()
      expect(await view.findByText('clasifica')).toBeTruthy()

      fireEvent.click(view.getByRole('button', { name: 'New flow' }))
      expect(createWorkflow).not.toHaveBeenCalled()
      fireEvent.change(view.getByPlaceholderText('Flow name'), { target: { value: 'Anti-spam' } })
      fireEvent.click(view.getByRole('button', { name: 'New flow' }))
      await waitFor(() => { expect(createWorkflow).toHaveBeenCalledWith('Anti-spam', 's1') })

      fireEvent.click(await view.findByText(/Anti-spam/))
      fireEvent.click(await view.findByRole('button', { name: 'Activate' }))
      await waitFor(() => { expect(setWorkflowStatus).toHaveBeenCalledWith('wf1', 'active') })
      fireEvent.click(view.getByRole('button', { name: 'Pause' }))
      await waitFor(() => { expect(setWorkflowStatus).toHaveBeenCalledWith('wf1', 'paused') })
      fireEvent.click(view.getByRole('button', { name: 'Export JSON' }))
      await waitFor(() => { expect(exportWorkflow).toHaveBeenCalledWith('wf1', 'json') })
      expect(open).toHaveBeenCalled()

      fireEvent.click(view.getByText('clasifica'))
      fireEvent.change(view.getByRole('combobox', { name: 'Agent' }), { target: { value: 'agent-1' } })
      await waitFor(() => {
        expect(updateNode).toHaveBeenCalledWith('wf1', 'n1', 'clasifica', 'agent', JSON.stringify({ agentId: 'agent-1' }))
      })

      fireEvent.click(view.getByText('borra'))
      fireEvent.change(view.getByRole('combobox', { name: 'Connection' }), { target: { value: 'c1' } })
      await waitFor(() => {
        expect(updateNode).toHaveBeenCalledWith('wf1', 'n2', 'borra', 'imap.action', JSON.stringify({ connectionId: 'c1' }))
      })
      expect(view.getAllByText(/Marluvas/).length).toBeGreaterThan(0)
    } finally {
      window.open = originalOpen
      if (originalCreate === undefined) delete urlAny.createObjectURL
      else urlAny.createObjectURL = originalCreate
    }
  })

  it('surfaces detail, create, export, and rejected-action failures', async () => {
    const {
      runtime, view, workflowOverview, workflowDetail, createWorkflow, exportWorkflow, addNode,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    workflowDetail.mockResolvedValue({ ok: false, error: { message: 'detail-down' } })
    createWorkflow.mockResolvedValue({ ok: false, error: { message: 'create-down' } })
    exportWorkflow.mockResolvedValue({ ok: false, error: { message: 'export-down' } })
    addNode.mockRejectedValueOnce(new Error('boom'))

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(await view.findByText(/Anti-spam/))
    expect(await view.findByText('detail-down')).toBeTruthy()

    fireEvent.change(view.getByPlaceholderText('Flow name'), { target: { value: 'X' } })
    fireEvent.click(view.getByRole('button', { name: 'New flow' }))
    expect(await view.findByText('create-down')).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: 'Add node' }))
    expect(await view.findByText(/boom/)).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: 'Export JSON' }))
    await waitFor(() => { expect(exportWorkflow).toHaveBeenCalledWith('wf1', 'json') })
  })

  it('creates a flow from the template gallery and imports a JSON export', async () => {
    const {
      runtime, view, workflowOverview, workflowTemplates, createWorkflowFromTemplate, importWorkflow,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    workflowTemplates.mockResolvedValue({
      ok: true,
      value: [{ id: 'anti-spam', name: 'Anti-spam', description: 'clasifica', nodes: 5, edges: 5 }],
    })
    createWorkflowFromTemplate.mockResolvedValue({ ok: true, value: [row] })
    importWorkflow.mockResolvedValue({ ok: true, value: [row] })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    await waitFor(() => { expect(workflowTemplates).toHaveBeenCalled() })

    fireEvent.click(view.getByRole('button', { name: 'Templates' }))
    // Using the gallery without picking a template does nothing.
    fireEvent.click(view.getByRole('button', { name: 'Use template' }))
    expect(createWorkflowFromTemplate).not.toHaveBeenCalled()
    await view.findByRole('option', { name: 'Anti-spam' })
    fireEvent.change(view.getByRole('combobox', { name: 'Templates' }), { target: { value: 'anti-spam' } })
    await waitFor(() => {
      expect((view.getByRole('combobox', { name: 'Templates' }) as HTMLSelectElement).value).toBe('anti-spam')
    })
    fireEvent.click(view.getByRole('button', { name: 'Use template' }))
    await waitFor(() => { expect(createWorkflowFromTemplate).toHaveBeenCalledWith('anti-spam', undefined) })

    fireEvent.click(view.getByRole('button', { name: 'Templates' }))
    const file = { text: async () => '{"format":"faberloom-workflow"}' } as unknown as File
    fireEvent.change(view.getByLabelText('Import JSON'), { target: { files: [file] } })
    await waitFor(() => { expect(importWorkflow).toHaveBeenCalledWith('{"format":"faberloom-workflow"}', undefined) })
  })

  it('stays usable when the overview and topology reads fail', async () => {
    const { runtime, view, workflowOverview, spaceTopology } = await bench()
    workflowOverview.mockRejectedValueOnce(new Error('down'))
    spaceTopology.mockRejectedValueOnce(new Error('down'))
    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    expect(await view.findByText('No flows yet')).toBeTruthy()
  })

  it('edits a schedule trigger, the concurrency cap, and shows routine links', async () => {
    const {
      runtime, view, workflowOverview, workflowDetail, updateNode,
      setWorkflowConcurrency, routineWorkflowLinks,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    const detail = {
      ...row, valid: true, problems: [], maxConcurrency: 2, edgesList: [],
      nodesList: [{
        id: 'n1', kind: 'trigger.schedule', title: 'cada 12 h', x: 0, y: 0,
        config: { recurrence: 'every:12h', timezone: 'Europe/Madrid', window: { from: 8, to: 18 }, days: [1, 2, 3], businessDays: true },
      }],
    }
    const refreshed = { ok: true, value: detail }
    workflowDetail.mockResolvedValue(refreshed)
    updateNode.mockResolvedValue(refreshed)
    setWorkflowConcurrency.mockResolvedValue(refreshed)
    routineWorkflowLinks.mockResolvedValue({
      ok: true,
      value: [{ routineId: 'r1', routineName: 'Vigía', workflowId: 'wf1', workflowName: 'Anti-spam', direction: 'routine-to-workflow' }],
    })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(await view.findByRole('button', { name: /Anti-spam · draft/ }))
    fireEvent.click(await view.findByText('cada 12 h'))
    fireEvent.click(view.getByRole('button', { name: 'Routines' }))
    expect(await view.findByText('Vigía → Anti-spam')).toBeTruthy()

    const concurrencyBox = view.getByRole('textbox', { name: 'Max concurrency' }) as HTMLInputElement
    expect(concurrencyBox.value).toBe('2')
    fireEvent.change(concurrencyBox, { target: { value: '3' } })
    fireEvent.click(view.getByRole('button', { name: 'Save concurrency' }))
    await waitFor(() => { expect(setWorkflowConcurrency).toHaveBeenCalledWith('wf1', 3) })

    fireEvent.click(view.getByText('cada 12 h'))
    fireEvent.change(view.getByRole('textbox', { name: 'Cadence or cron' }), { target: { value: '0 7 * * *' } })
    fireEvent.click(view.getByRole('button', { name: 'Save schedule' }))
    await waitFor(() => {
      expect(updateNode).toHaveBeenCalledWith('wf1', 'n1', 'cada 12 h', 'trigger.schedule', expect.stringContaining('0 7 * * *'))
    })
  })

  it('shares the selected flow with an email and revokes the grant', async () => {
    const {
      runtime, view, workflowOverview, workflowDetail, resourceShares, shareWorkflow, revokeShareGrant,
    } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    const detailValue = { ...row, valid: true, problems: [], maxConcurrency: null, nodesList: [], edgesList: [] }
    workflowDetail.mockResolvedValue({ ok: true, value: detailValue })
    const grant = {
      id: 'g1', resourceKind: 'workflow', resourceId: 'wf1', resourceName: 'Anti-spam', ownerId: 'owner@muitowork.com',
      granteeEmail: 'guest@proveedor.com', permissions: ['view'], permissionLabel: 'view', status: 'pending',
      createdAt: 'now', acceptedAt: null,
    }
    resourceShares.mockResolvedValue({ ok: true, value: [grant] })
    shareWorkflow.mockResolvedValue({ ok: true, value: [{ ...grant, id: 'g2', granteeEmail: 'nuevo@proveedor.com' }] })
    revokeShareGrant.mockResolvedValue({ ok: true, value: [] })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(await view.findByText(/Anti-spam/))
    fireEvent.click(view.getByRole('button', { name: 'Share' }))
    expect(await view.findByText('guest@proveedor.com')).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: 'Revoke' }))
    await waitFor(() => { expect(revokeShareGrant).toHaveBeenCalledWith('g1') })

    fireEvent.change(view.getByRole('textbox', { name: 'Guest email' }), { target: { value: 'nuevo@proveedor.com' } })
    fireEvent.click(view.getByRole('button', { name: 'Send invite' }))
    await waitFor(() => { expect(shareWorkflow).toHaveBeenCalledWith('wf1', ['nuevo@proveedor.com'], ['view']) })
    expect(await view.findByText('nuevo@proveedor.com')).toBeTruthy()
  })

  it('sets a flow private and back to shared from the toolbar', async () => {
    const { runtime, view, workflowOverview, workflowDetail, setWorkflowVisibility } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    const detailValue = { ...row, valid: true, problems: [], maxConcurrency: null, nodesList: [], edgesList: [] }
    workflowDetail.mockResolvedValue({ ok: true, value: detailValue })
    setWorkflowVisibility.mockResolvedValue({ ok: true, value: [{ ...row, visibility: 'private' }] })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(await view.findByText(/Anti-spam/))
    fireEvent.click(await view.findByRole('button', { name: 'Make private' }))
    await waitFor(() => { expect(setWorkflowVisibility).toHaveBeenCalledWith('wf1', 'private') })

    // The refreshed row is private, so the toolbar offers the opposite toggle.
    fireEvent.click(await view.findByRole('button', { name: 'Make shared' }))
    await waitFor(() => { expect(setWorkflowVisibility).toHaveBeenLastCalledWith('wf1', 'shared') })
  })

  it('surfaces a flow visibility failure, resolved and rejected', async () => {
    const { runtime, view, workflowOverview, workflowDetail, setWorkflowVisibility } = await bench()
    workflowOverview.mockResolvedValue({ ok: true, value: [row] })
    workflowDetail.mockResolvedValue({
      ok: true, value: { ...row, valid: true, problems: [], maxConcurrency: null, nodesList: [], edgesList: [] },
    })
    setWorkflowVisibility.mockResolvedValueOnce({ ok: false, error: { message: 'wf-vis-down' } })

    act(() => { runtime.panelInfo.set({ activePanelId: WORKFLOWS }) })
    fireEvent.click(await view.findByText(/Anti-spam/))
    fireEvent.click(await view.findByRole('button', { name: 'Make private' }))
    expect(await view.findByText('wf-vis-down')).toBeTruthy()

    setWorkflowVisibility.mockRejectedValueOnce(new Error('wf-vis-boom'))
    fireEvent.click(view.getByRole('button', { name: 'Make private' }))
    expect(await view.findByText(/wf-vis-boom/)).toBeTruthy()
  })
})

describe('faberloom panel editors', () => {
  const SKILL_ROW = {
    id: 'skill-1', name: 'mwt-admin-builder-crear', module: 'builder', action: 'create',
    description: 'Crea una orden de compra', origin: 'owner', assignedTo: [], assignedNames: [], replacesCatalog: false, editsGlobally: false,
  }
  const ROLE_SKILL_ROW = {
    ...SKILL_ROW, id: 'skill-2', name: 'marluvas-correo', origin: 'role',
    assignedTo: ['052664bf-51a1-4ca4-846c-23728902e75b'], assignedNames: ['Operador Marluvas'],
  }
  const CONNECTION_ROW = {
    id: 'conn-1', kind: 'imap', label: '506@muitowork.com', host: 'imap.hostinger.com', port: 993,
    secure: true, starttls: false, username: '506@muitowork.com', destination: null,
    retentionDays: null, primary: true, hasSecret: true,
  }
  const CONTEXT_ROW = {
    id: 'ctx-1', title: 'Precios Eguisa', body: 'Verificado en MWT', visibility: 'local',
    spaceId: null, version: 1, updatedAt: '2026-10-14', shared: false, canDelete: true,
  }

  it('lists skills in two columns, with no inspector beside the table', async () => {
    const { runtime, view } = await bench(undefined, undefined, {}, [], { skills: [SKILL_ROW] })
    act(() => { runtime.panelInfo.set({ activePanelId: SKILLS }) })
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['panel.skills.title'] }))
    await view.findByText(SKILL_ROW.name)

    expect([...view.container.querySelectorAll('th')].map(head => head.textContent))
      .toEqual([faberloomEn['col.name'], faberloomEn['col.module']])
    // The table is a direct child of the screen: no table+inspector grid wraps it.
    expect(view.container.querySelector(`.${css.tableCard}`)?.parentElement?.className).toBe(css.screen)
    const screen = [...view.container.querySelectorAll(`.${css.screen}`)]
      .find(element => element.textContent?.includes(SKILL_ROW.name))
    expect(screen?.querySelector(`.${css.inspector}`) ?? null).toBeNull()
  })

  it('opens a skill detail in a dialog when its row is clicked', async () => {
    const { runtime, view } = await bench(undefined, undefined, {}, [], { skills: [SKILL_ROW] })
    act(() => { runtime.panelInfo.set({ activePanelId: SKILLS }) })
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['panel.skills.title'] }))
    fireEvent.click(await view.findByText(SKILL_ROW.name))

    const dialog = await view.findByRole('dialog')
    expect(dialog.getAttribute('aria-label')).toBe(SKILL_ROW.name)
    expect(dialog.textContent).toContain(SKILL_ROW.description)
    // The two facts the table no longer carries stay in the detail.
    expect(dialog.textContent).toContain(faberloomEn['field.usedBy'])
    expect(dialog.textContent).toContain(faberloomEn['field.origin'])
    fireEvent.click(view.getAllByRole('button', { name: faberloomEn['action.close'] })[0] as HTMLButtonElement)
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })
  })

  it('names the agents that use a skill and edits a catalog skill into the owner copy', async () => {
    const { runtime, view, saveSkill, skillMarkdown } = await bench(undefined, undefined, {}, [], { skills: [ROLE_SKILL_ROW] })
    act(() => { runtime.panelInfo.set({ activePanelId: SKILLS }) })
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['panel.skills.title'] }))
    fireEvent.click(await view.findByText(ROLE_SKILL_ROW.name))

    const dialog = await view.findByRole('dialog')
    expect(dialog.textContent).toContain('Operador Marluvas')
    expect(dialog.textContent).not.toContain('052664bf')

    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.edit'] }))
    const editor = await view.findByLabelText(faberloomEn['skills.markdown'])
    expect(skillMarkdown).toHaveBeenCalledWith(ROLE_SKILL_ROW.name)
    expect(dialog.textContent).toContain(faberloomEn['skills.editCatalogHint'])
    fireEvent.change(editor, { target: { value: '---\nname: marluvas-correo\ndescription: editada\n---\n' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.save'] }))
    await waitFor(() => { expect(saveSkill).toHaveBeenCalledWith(ROLE_SKILL_ROW.name, '---\nname: marluvas-correo\ndescription: editada\n---\n') })
    await waitFor(() => { expect(view.queryByLabelText(faberloomEn['skills.markdown'])).toBeNull() })
  })

  it('mounts the folder install block only inside the Desktop application', async () => {
    const { runtime, view } = await bench(undefined, undefined, {}, [], { skills: [SKILL_ROW] })
    act(() => { runtime.panelInfo.set({ activePanelId: SKILLS }) })
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['panel.skills.title'] }))
    await view.findByText(SKILL_ROW.name)

    expect(view.queryByText(faberloomEn['harness.installButton'])).toBeNull()
    expect(view.getByText(faberloomEn['skills.upload'])).toBeTruthy()

    Object.defineProperty(globalThis, 'dshDesktop', { value: { protocolVersion: 1 }, configurable: true })
    try {
      // The panel keeps its tab state across a mount; switching tabs is what
      // re-renders the shell and reads the Desktop marker.
      fireEvent.click(await view.findByRole('button', { name: faberloomEn['panel.agents.title'] }))
      expect(await view.findByText(faberloomEn['harness.installButton'])).toBeTruthy()
    } finally {
      Reflect.deleteProperty(globalThis, 'dshDesktop')
    }
  })

  it('opens the connection editor as a dialog from the button and from a row', async () => {
    const { runtime, view, saveConnection } = await bench(undefined, undefined, {}, [], { connections: [CONNECTION_ROW] })
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })
    await view.findByText(CONNECTION_ROW.label)
    // The connections table itself sits directly under the screen; the blocks
    // below it keep their own two-pane layout untouched.
    expect(view.container.querySelector(`.${css.tableCard}`)?.parentElement?.className).toBe(css.screen)

    // A new connection opens on an empty form, never on the last edited record.
    fireEvent.click(view.getByRole('button', { name: faberloomEn['connections.new'] }))
    const editor = await view.findByRole('dialog')
    expect(editor.getAttribute('aria-label')).toBe(faberloomEn['connections.newTitle'])
    expect((view.getByRole('textbox', { name: faberloomEn['field.name'] }) as HTMLInputElement).value).toBe('')
    fireEvent.click(view.getAllByRole('button', { name: faberloomEn['action.close'] })[0] as HTMLButtonElement)
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })

    // A row opens the same editor on that record.
    fireEvent.click(view.getByText(CONNECTION_ROW.label))
    const loaded = await view.findByRole('dialog')
    expect(loaded.getAttribute('aria-label')).toBe(CONNECTION_ROW.label)
    expect((view.getByRole('textbox', { name: faberloomEn['field.name'] }) as HTMLInputElement).value)
      .toBe(CONNECTION_ROW.label)
    expect(view.getByRole('textbox', { name: faberloomEn['field.host'] })).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.save'] }))
    await waitFor(() => { expect(saveConnection).toHaveBeenCalled() })
  })

  it('merges an MCP server into the connections table and drives it through the registry', async () => {
    const MCP_ROW = {
      name: 'hostinger-mail', transport: 'streamable-http',
      target: 'https://mcp.mail.hostinger.com/mcp', url: 'https://mcp.mail.hostinger.com/mcp',
      env: [], headers: [{ name: 'Authorization', present: true }], enabled: true, mounted: true,
      error: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }
    const { runtime, view, saveMcpServer, removeMcpServer, probeMcpServer } = await bench(
      undefined, undefined, {}, [], { connections: [CONNECTION_ROW], mcpServers: [MCP_ROW] },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })
    await view.findByText(MCP_ROW.name)

    // The same table carries the mail connection and the MCP server, with the
    // MCP chip and its URL as the target.
    expect(view.getByText(faberloomEn['connections.mcpChip'])).toBeTruthy()
    expect(view.getByText(MCP_ROW.target)).toBeTruthy()

    fireEvent.click(view.getByText(MCP_ROW.name))
    const dialog = await view.findByRole('dialog')
    expect(dialog.getAttribute('aria-label')).toBe(MCP_ROW.name)
    expect((view.getByRole('textbox', { name: faberloomEn['connections.mcpUrl'] }) as HTMLInputElement).value).toBe(MCP_ROW.url)
    expect((view.getByRole('textbox', { name: faberloomEn['connections.mcpCredentialName'] }) as HTMLInputElement).value)
      .toBe('Authorization')
    // The stored credential never reaches the form.
    const secretInput = dialog.querySelector('input[type="password"]') as HTMLInputElement
    expect(secretInput.value).toBe('')

    // A typed value is the only way to test a server whose credential the
    // browser never receives; it travels as one bearer header.
    fireEvent.change(secretInput, { target: { value: 'tok-1' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['connections.probe'] }))
    await waitFor(() => {
      expect(probeMcpServer).toHaveBeenCalledWith({
        name: MCP_ROW.name,
        transport: 'streamable-http',
        url: MCP_ROW.url,
        headers: { Authorization: 'Bearer tok-1' },
      })
    })

    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.save'] }))
    await waitFor(() => {
      expect(saveMcpServer).toHaveBeenCalledWith({
        name: MCP_ROW.name,
        transport: 'streamable-http',
        url: MCP_ROW.url,
        headers: { Authorization: 'Bearer tok-1' },
      })
    })

    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.delete'] }))
    await waitFor(() => { expect(removeMcpServer).toHaveBeenCalledWith(MCP_ROW.name) })
  })

  it('labels an MCP account and replies from the panel with the send named as missing', async () => {
    const account = 'mcp-mail:hostinger-email:AC1'
    const message = {
      id: 'mcp-mail:hostinger-email:AC1:INBOX:42',
      connectionId: account,
      account,
      source: 'mcp',
      server: 'hostinger-email',
      address: 'alvaro@muitowork.com',
      messageId: '<42@x>',
      from: 'Compras <compras@example.com>',
      to: 'alvaro@muitowork.com',
      cc: null,
      subject: 'Factura MCP',
      date: '2026-11-22T19:05:29Z',
      references: null,
      seen: false,
    }
    const folders = [{
      connectionId: account,
      account,
      source: 'mcp',
      server: 'hostinger-email',
      address: 'alvaro@muitowork.com',
      folders: [{ name: 'INBOX', specialUse: 'inbox' }],
      error: null,
    }]
    const { runtime, view } = await bench({ ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message], folders })
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    const label = faberloomEn['email.mcpAccount']
      .replace('{server}', 'hostinger-email')
      .replace('{address}', 'alvaro@muitowork.com')
    // The rail and the message row both name the account by its address.
    expect((await view.findAllByText(label)).length).toBeGreaterThanOrEqual(1)
    // The transport account key never reaches the screen; only the address does.
    expect(view.queryByText(account)).toBeNull()
    openMailRow(view, 'Factura MCP')

    const pane = await view.findByRole('complementary', { name: faberloomEn['email.read'] })
    expect(within(pane).getByText(faberloomEn['email.mcpReadOnly'])).toBeTruthy()
    expect(within(pane).queryByRole('button', { name: faberloomEn['email.trash'] })).toBeNull()
    // Replying is a draft here; this server advertises no send tool, so the draft
    // stays and the panel says why instead of offering a send that cannot leave.
    fireEvent.click(within(pane).getByRole('button', { name: faberloomEn['email.reply'] }))
    const send = await view.findByRole('button', { name: faberloomEn['email.send'] }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    expect(view.getByText(faberloomEn['email.mcpSendUnavailable'])).toBeTruthy()
    // The mailbox the message arrived in is the sender, not a choice.
    expect(view.queryByRole('combobox', { name: faberloomEn['email.from'] })).toBeNull()
    // Summarizing never mutates, so the assistant stays reachable here.
    expect(view.getByRole('button', { name: faberloomEn['email.assistant'] })).toBeTruthy()
  })

  it('opens a reply with the signature and the original quoted, and saves that markup', async () => {
    const message = {
      id: '42', messageId: '<x@y>', from: 'proveedor@mwt.one', to: 'yo@mwt.one',
      subject: 'OC 505433', date: '2026-09-27', references: null, seen: true,
    }
    const { runtime, saveEmailDraft, view } = await bench(
      { ok: true, value: OVERVIEW },
      undefined,
      {
        drafts: [],
        inbox: [message],
        signatures: [{ account: null, text: 'Álvaro Alfaro', html: '', auto: true, updatedAt: '2026-11-20T00:00:00Z' }],
      },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('OC 505433')
    openMailRow(view, 'OC 505433')
    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.reply'] }))

    const body = await view.findByRole('textbox', { name: faberloomEn['field.body'] })
    // The message body resolves after the editor opens; the original joins it then.
    await waitFor(() => { expect(body.textContent).toContain('proveedor@mwt.one') })
    expect(body.textContent).toContain('wrote:')
    expect(body.textContent).toContain('cuerpo')
    expect(body.textContent).toContain('Álvaro Alfaro')
    expect(body.querySelector('blockquote')).toBeTruthy()
    // The reply opens on an empty line above the quote, ready to type.
    expect(body.firstElementChild?.tagName).toBe('P')
    expect(body.firstElementChild?.textContent).toBe('')

    fireEvent.click(view.getByRole('button', { name: faberloomEn['email.send'] }))
    await waitFor(() => {
      expect(saveEmailDraft).toHaveBeenCalledWith(expect.objectContaining({
        html: expect.stringContaining('<blockquote'),
      }))
    })
  })

  it('offers the owner actions an MCP server advertises', async () => {
    const account = 'mcp-mail:hostinger-email:AC1'
    const message = {
      id: 'mcp-mail:hostinger-email:AC1:INBOX:42',
      connectionId: account,
      account,
      source: 'mcp',
      server: 'hostinger-email',
      address: 'alvaro@muitowork.com',
      messageId: '<42@x>',
      from: 'Compras <compras@example.com>',
      to: 'alvaro@muitowork.com',
      cc: null,
      subject: 'Factura MCP',
      date: '2026-11-22T19:05:29Z',
      references: null,
      seen: false,
    }
    const folders = [{
      connectionId: account,
      account,
      source: 'mcp',
      server: 'hostinger-email',
      address: 'alvaro@muitowork.com',
      folders: [{ name: 'INBOX', specialUse: 'inbox' }],
      capabilities: { markSeen: true, move: true, trash: true, restore: true, send: true },
      error: null,
    }]
    const { runtime, view, emailMarkSeen, emailTrash } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message], folders },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('Factura MCP')
    openMailRow(view, 'Factura MCP')

    const pane = await view.findByRole('complementary', { name: faberloomEn['email.read'] })
    fireEvent.click(within(pane).getByRole('button', { name: faberloomEn['email.markRead'] }))
    await waitFor(() => { expect(emailMarkSeen).toHaveBeenCalledWith(message.id, true, undefined) })
    fireEvent.click(within(pane).getByRole('button', { name: faberloomEn['email.trash'] }))
    await waitFor(() => {
      expect(emailTrash).toHaveBeenCalledWith(message.id, message.from, message.subject, undefined)
    })
  })

  it('keeps the send available when the MCP server advertises its own send tool', async () => {
    const account = 'mcp-mail:hostinger-email:AC1'
    const message = {
      id: 'mcp-mail:hostinger-email:AC1:INBOX:42',
      connectionId: account,
      account,
      source: 'mcp',
      server: 'hostinger-email',
      address: 'alvaro@muitowork.com',
      messageId: '<42@x>',
      from: 'Compras <compras@example.com>',
      to: 'alvaro@muitowork.com',
      cc: null,
      subject: 'Factura MCP',
      date: '2026-11-22T19:05:29Z',
      references: null,
      seen: false,
    }
    const folders = [{
      connectionId: account,
      account,
      source: 'mcp',
      server: 'hostinger-email',
      address: 'alvaro@muitowork.com',
      folders: [{ name: 'INBOX', specialUse: 'inbox' }],
      capabilities: { markSeen: true, move: true, trash: true, restore: true, send: true },
      error: null,
    }]
    const { runtime, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [message], folders },
    )
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    await view.findByText('Factura MCP')
    openMailRow(view, 'Factura MCP')

    const pane = await view.findByRole('complementary', { name: faberloomEn['email.read'] })
    fireEvent.click(within(pane).getByRole('button', { name: faberloomEn['email.reply'] }))

    const send = await view.findByRole('button', { name: faberloomEn['email.send'] }) as HTMLButtonElement
    expect(send.disabled).toBe(false)
    expect(view.queryByText(faberloomEn['email.mcpSendUnavailable'])).toBeNull()
  })

  it('shows the tool names and descriptions an MCP probe returned', async () => {
    const MCP_ROW = {
      name: 'hostinger-mail', transport: 'streamable-http',
      target: 'https://mcp.mail.hostinger.com/mcp', url: 'https://mcp.mail.hostinger.com/mcp',
      env: [], headers: [{ name: 'Authorization', present: true }], enabled: true, mounted: true,
      error: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }
    const { runtime, view, probeMcpServer } = await bench(
      undefined, undefined, {}, [], { connections: [CONNECTION_ROW], mcpServers: [MCP_ROW] },
    )
    probeMcpServer.mockResolvedValue({
      ok: true,
      value: {
        ok: true,
        tools: ['mcp__hostinger-mail__account_current', 'mcp__hostinger-mail__messages_list'],
        toolInfo: [
          { name: 'mcp__hostinger-mail__account_current', description: 'Returns the authenticated account and its mailboxes.' },
          { name: 'mcp__hostinger-mail__messages_list', description: 'Lists messages in a folder.' },
        ],
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })
    await view.findByText(MCP_ROW.name)
    fireEvent.click(view.getByText(MCP_ROW.name))
    const dialog = await view.findByRole('dialog')
    fireEvent.change(dialog.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: 'tok-1' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['connections.probe'] }))

    await view.findByText(faberloomEn['connections.mcpToolsTitle'])
    expect(view.getByText('account_current')).toBeTruthy()
    expect(view.getByText('messages_list')).toBeTruthy()
    expect(view.getByText('Returns the authenticated account and its mailboxes.')).toBeTruthy()
    expect(view.queryByText('mcp__hostinger-mail__account_current')).toBeNull()
  })

  it('creates an MCP connection from the kind select with its credential', async () => {
    const { runtime, view, saveMcpServer } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })
    await view.findByText(faberloomEn['connections.emptyTitle'])

    fireEvent.click(view.getByRole('button', { name: faberloomEn['connections.new'] }))
    const dialog = await view.findByRole('dialog')
    fireEvent.change(view.getByRole('combobox', { name: faberloomEn['field.kind'] }), { target: { value: 'mcp' } })
    fireEvent.change(view.getByRole('textbox', { name: faberloomEn['field.name'] }), { target: { value: 'MCP Hostinger' } })
    // The typed name is natural; the saved server keeps only letters and digits.
    expect(view.getByText('It is saved as “MCPHostinger” and its tools carry that prefix.')).toBeTruthy()
    fireEvent.change(view.getByRole('textbox', { name: faberloomEn['connections.mcpUrl'] }), {
      target: { value: 'https://mcp.example.com/mcp' },
    })
    expect((view.getByRole('textbox', { name: faberloomEn['connections.mcpCredentialName'] }) as HTMLInputElement).value)
      .toBe('Authorization')
    fireEvent.change(dialog.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: 'abc' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.save'] }))

    await waitFor(() => {
      expect(saveMcpServer).toHaveBeenCalledWith({
        name: 'MCPHostinger',
        transport: 'streamable-http',
        url: 'https://mcp.example.com/mcp',
        headers: { Authorization: 'Bearer abc' },
      })
    })
  })

  it('shows a pending connection with its fixed revision and decides it (UX-04)', async () => {
    const { runtime, view, mcpAuthorizations, mcpAuthorizationDecide, mcpTokens } = await bench()
    const revision = 'a'.repeat(40)
    mcpTokens.mockResolvedValue({
      ok: true,
      value: [
        {
          id: 'fp-live', label: 'Claude vivo', createdAt: '2026-11-06T00:00:00.000Z', revokedAt: null,
          scopes: ['faberloom_proposal_submit'], companyId: null, spaceId: 'space-1',
          referenceId: 'ref-1', revision, publicationState: 'activated', published: true,
          loadedAt: null, loadRevision: null, lastReadPath: null,
        },
        {
          id: 'fp-old', label: 'Claude antiguo', createdAt: '2026-10-01T00:00:00.000Z',
          revokedAt: '2026-11-01T00:00:00.000Z', scopes: null, companyId: null, spaceId: null,
          referenceId: null, revision: null, publicationState: 'none', published: false,
          loadedAt: null, loadRevision: null, lastReadPath: null,
        },
      ],
    })
    mcpAuthorizations.mockResolvedValue({
      ok: true,
      value: [{
        id: 'tx-1', spaceId: 'space-1', companyId: null, spaceTitle: 'Proyecto A1',
        scopes: ['faberloom_proposal_submit'], revision,
        createdAt: '2026-11-06T00:00:00.000Z', expiresAt: '2026-11-06T00:10:00.000Z',
      }],
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })

    expect(await view.findByText(faberloomEn['mcp.pending'])).toBeTruthy()
    expect(view.getByText('Proyecto A1')).toBeTruthy()
    expect(view.getAllByText('faberloom_proposal_submit').length).toBeGreaterThan(0)
    expect(view.getByText(`${faberloomEn['mcp.revision']}: ${revision}`)).toBeTruthy()
    // A live client, a disconnected one, and no claim that content loaded (UX-04).
    expect(await view.findByText(faberloomEn['grants.active'])).toBeTruthy()
    expect(view.getAllByText(faberloomEn['grants.revoked']).length).toBeGreaterThan(0)
    expect(view.getByText(faberloomEn['mcp.published'])).toBeTruthy()
    expect(view.getAllByText(faberloomEn['mcp.loadUnconfirmed']).length).toBeGreaterThan(0)
    expect(view.queryByText(/contenido cargado|content loaded/u)).toBeNull()

    const approve = view.getAllByRole('button').find(button => button.textContent === faberloomEn['mcp.approve'])
    if (approve === undefined) throw new Error('the pending connection has no approve control')
    fireEvent.click(approve)
    await waitFor(() => { expect(mcpAuthorizationDecide).toHaveBeenCalledWith('tx-1', 'approve') })
  })

  it('requests, approves, revokes, and shows the provenance of a cross-Space connection', async () => {
    const spaces = [
      { id: 'space-1', title: 'Marluvas', parentId: null, agentId: null, agentName: null, workspaceId: null },
      { id: 'space-2', title: 'Tecmater', parentId: null, agentId: null, agentName: null, workspaceId: null },
    ]
    const { runtime, view, spaceConnections } = await bench({ ok: true, value: { ...OVERVIEW, spaces } })
    const pending = {
      ownerId: 'owner@muitowork.com', connectionId: 'cn-1', originSpaceId: 'space-1', destinationSpaceId: 'space-2',
      form: 'extract', fields: ['sku'], resourceIds: ['res-1'], resourceVersions: { 'res-1': '1' },
      purpose: 'Elegir el repuesto', caseId: 'case-1', validUntil: null, approval: null, state: 'requested',
      revision: 1, lastEventId: 'request:cn-1:1', revokedAt: null, revokedBy: null, singleUse: false,
      requesterId: 'owner@muitowork.com', originOwnerId: 'owner@muitowork.com', rejectedReason: null,
      updatedAt: '2026-12-05T10:00:00.000Z',
    }
    spaceConnections.list
      .mockResolvedValueOnce({ ok: true, value: [pending] })
      .mockResolvedValueOnce({ ok: true, value: [pending] })
      .mockResolvedValue({ ok: true, value: [{ ...pending, state: 'approved', revision: 2 }] })
    spaceConnections.provenance.mockResolvedValue({
      ok: true,
      value: [{
        ownerId: 'owner@muitowork.com', receiptId: 'trace-1', caseId: 'case-1', connectionId: 'cn-1',
        revision: 2, originSpaceId: 'space-1', destinationSpaceId: 'space-2', resourceId: 'res-1',
        resourceVersion: '1', fields: ['sku'], state: 'active', createdAt: '2026-12-05T10:00:00.000Z',
      }],
    })
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })

    expect(await view.findByText(faberloomEn['spaceConnections.title'])).toBeTruthy()
    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.origin']), { target: { value: 'space-1' } })
    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.destination']), { target: { value: 'space-2' } })
    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.resources']), { target: { value: 'res-1@1' } })
    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.fields']), { target: { value: 'sku' } })
    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.purpose']), { target: { value: 'Elegir el repuesto' } })
    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.case']), { target: { value: 'case-1' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['spaceConnections.requestAction'] }))
    await waitFor(() => {
      expect(spaceConnections.request).toHaveBeenCalledWith(expect.objectContaining({
        originSpaceId: 'space-1',
        destinationSpaceId: 'space-2',
        resourceIds: ['res-1'],
        resourceVersions: { 'res-1': '1' },
        fields: ['sku'],
        caseId: 'case-1',
      }))
    })

    expect(await view.findByText(faberloomEn['spaceConnections.state.requested'])).toBeTruthy()
    fireEvent.click(view.getByRole('button', {
      name: faberloomEn['spaceConnections.approveOf'].replace('{id}', 'cn-1'),
    }))
    await waitFor(() => {
      expect(spaceConnections.decide).toHaveBeenCalledWith('cn-1', expect.objectContaining({
        kind: 'approve',
        expectedRevision: 1,
        expectedFingerprint: 'fingerprint',
      }))
    })

    expect(await view.findByText(faberloomEn['spaceConnections.state.approved'])).toBeTruthy()
    const revokeButton = view.getByRole('button', {
      name: faberloomEn['spaceConnections.revokeOf'].replace('{id}', 'cn-1'),
    }) as HTMLButtonElement
    await waitFor(() => { expect(revokeButton.disabled).toBe(false) })
    fireEvent.click(revokeButton)
    fireEvent.click(await view.findByRole('button', {
      name: faberloomEn['spaceConnections.confirmOf'].replace('{id}', 'cn-1'),
    }))
    await waitFor(() => { expect(spaceConnections.revoke).toHaveBeenCalledWith('cn-1') })

    fireEvent.change(view.getByLabelText(faberloomEn['spaceConnections.provenance']), { target: { value: 'case-1' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['spaceConnections.provenanceAction'] }))
    await waitFor(() => { expect(spaceConnections.provenance).toHaveBeenCalledWith('case-1') })
    expect(await view.findByText('res-1@1')).toBeTruthy()
  })

  it('marks old revisions and gives every pending row a unique decision name', async () => {
    const spaces = [
      { id: 'space-1', title: 'Marluvas', parentId: null, agentId: null, agentName: null, workspaceId: null },
      { id: 'space-2', title: 'Tecmater', parentId: null, agentId: null, agentName: null, workspaceId: null },
    ]
    const { runtime, view, spaceConnections } = await bench({ ok: true, value: { ...OVERVIEW, spaces } })
    const base = {
      ownerId: 'owner@muitowork.com', originSpaceId: 'space-1', destinationSpaceId: 'space-2',
      form: 'extract', fields: ['sku'], resourceIds: ['res-1'], resourceVersions: { 'res-1': '1' },
      purpose: 'Elegir el repuesto', caseId: 'case-1', validUntil: null, approval: null, state: 'requested',
      lastEventId: 'request', revokedAt: null, revokedBy: null, singleUse: false,
      requesterId: 'owner@muitowork.com', originOwnerId: 'owner@muitowork.com', rejectedReason: null,
      updatedAt: '2026-12-05T10:00:00.000Z',
    }
    spaceConnections.list
      .mockResolvedValueOnce({
        ok: true,
        value: [
          { ...base, connectionId: 'cn-1', revision: 2, state: 'approved' },
          { ...base, connectionId: 'cn-2', revision: 1 },
          { ...base, connectionId: 'cn-3', revision: 1 },
        ],
      })
      .mockResolvedValue({
        ok: true,
        value: [
          { ...base, connectionId: 'cn-1', revision: 3, state: 'revoked' },
          { ...base, connectionId: 'cn-2', revision: 1 },
          { ...base, connectionId: 'cn-3', revision: 1 },
        ],
      })
    spaceConnections.history.mockResolvedValue({
      ok: true,
      value: [
        { ...base, connectionId: 'cn-1', revision: 2, state: 'approved' },
        { ...base, connectionId: 'cn-1', revision: 3, state: 'revoked' },
      ],
    })
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })

    expect(await view.findByText(faberloomEn['spaceConnections.title'])).toBeTruthy()
    const first = view.getByRole('button', { name: faberloomEn['spaceConnections.approveOf'].replace('{id}', 'cn-2') })
    const second = view.getByRole('button', { name: faberloomEn['spaceConnections.approveOf'].replace('{id}', 'cn-3') })
    expect(first).toBeTruthy()
    expect(second).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: faberloomEn['spaceConnections.versionsOf'].replace('{id}', 'cn-1') }))
    await waitFor(() => { expect(spaceConnections.history).toHaveBeenCalledWith('cn-1') })
    expect(await view.findByText(/v2 · Active · old revision: it only shows its state/u)).toBeTruthy()
    expect(view.getByText(/v3 · Revoked · current/u)).toBeTruthy()
  })

  it('approves with less scope and rejects with an explicit confirmation', async () => {
    const spaces = [
      { id: 'space-1', title: 'Marluvas', parentId: null, agentId: null, agentName: null, workspaceId: null },
      { id: 'space-2', title: 'Tecmater', parentId: null, agentId: null, agentName: null, workspaceId: null },
    ]
    const { runtime, view, spaceConnections } = await bench({ ok: true, value: { ...OVERVIEW, spaces } })
    const base = {
      ownerId: 'owner@muitowork.com', originSpaceId: 'space-1', destinationSpaceId: 'space-2',
      form: 'extract', fields: ['sku', 'description'], resourceIds: ['res-1'], resourceVersions: { 'res-1': '1' },
      purpose: 'Elegir el repuesto', caseId: 'case-1', validUntil: null, approval: null, state: 'requested',
      lastEventId: 'request', revokedAt: null, revokedBy: null, singleUse: false,
      requesterId: 'owner@muitowork.com', originOwnerId: 'owner@muitowork.com', rejectedReason: null,
      updatedAt: '2026-12-05T10:00:00.000Z',
    }
    spaceConnections.list.mockResolvedValue({
      ok: true,
      value: [
        { ...base, connectionId: 'cn-2', revision: 1 },
        { ...base, connectionId: 'cn-3', revision: 1 },
      ],
    })
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })
    expect(await view.findByText(faberloomEn['spaceConnections.title'])).toBeTruthy()

    const reduced = view.getByLabelText(faberloomEn['spaceConnections.reducedFieldsOf'].replace('{id}', 'cn-2'))
    fireEvent.change(reduced, { target: { value: 'sku' } })
    fireEvent.click(view.getByRole('button', {
      name: faberloomEn['spaceConnections.approveReducedOf'].replace('{id}', 'cn-2'),
    }))
    await waitFor(() => {
      expect(spaceConnections.decide).toHaveBeenCalledWith('cn-2', expect.objectContaining({
        kind: 'approve-reduced',
        fields: ['sku'],
        expectedRevision: 1,
      }))
    })

    fireEvent.click(view.getByRole('button', {
      name: faberloomEn['spaceConnections.rejectOf'].replace('{id}', 'cn-3'),
    }))
    fireEvent.click(view.getByRole('button', {
      name: faberloomEn['spaceConnections.confirmOf'].replace('{id}', 'cn-3'),
    }))
    await waitFor(() => {
      expect(spaceConnections.decide).toHaveBeenCalledWith('cn-3', expect.objectContaining({ kind: 'reject' }))
    })
  })

  it('shows SICOP configured but unprobed and only claims availability after a probe', async () => {
    const { runtime, view, probeSicop } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })

    expect(await view.findByText(faberloomEn['sicop.title'])).toBeTruthy()
    expect(await view.findByText(faberloomEn['sicop.notProbed'])).toBeTruthy()
    expect(view.getByText('https://sicop.test/mcp')).toBeTruthy()

    fireEvent.click(view.getByText(faberloomEn['sicop.probe']))
    await waitFor(() => { expect(probeSicop).toHaveBeenCalled() })
    expect(await view.findByText(faberloomEn['sicop.reachable'].replace('{count}', '1'))).toBeTruthy()
    expect(view.getByText('mcp__sicop__search')).toBeTruthy()
  })

  it('reports a SICOP failure without blocking the connections panel', async () => {
    const { runtime, view, probeSicop } = await bench()
    probeSicop.mockResolvedValue({
      ok: true,
      value: {
        url: 'https://sicop.test/mcp',
        configured: true,
        reachable: false,
        tools: [],
        failure: 'unreachable',
        detail: 'ECONNREFUSED',
      },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: CONNECTIONS }) })
    fireEvent.click(await view.findByText(faberloomEn['sicop.probe']))

    expect(await view.findByText(`${faberloomEn['sicop.failure.unreachable']}: ECONNREFUSED`)).toBeTruthy()
    expect(view.getByText(faberloomEn['sicop.probe'])).toBeTruthy()
  })

  it('opens a task detail and a context entry as dialogs', async () => {
    const { runtime, view } = await bench(undefined, undefined, {}, [], { context: [CONTEXT_ROW] })

    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await view.findByText('Preparar proforma')).toBeTruthy()
    expect(view.queryByRole('dialog')).toBeNull()

    act(() => { runtime.panelInfo.set({ activePanelId: CONTEXT }) })
    fireEvent.click(await view.findByText(CONTEXT_ROW.title))
    expect((await view.findByRole('dialog')).getAttribute('aria-label')).toBe(CONTEXT_ROW.title)
    // The panel that shows the row keeps no table+inspector grid.
    const screens = [...view.container.querySelectorAll(`.${css.screen}`)]
    const screen = screens.find(element => element.textContent?.includes(CONTEXT_ROW.title))
    expect(screen?.querySelector(`.${css.inspector}`) ?? null).toBeNull()
    expect(screen?.querySelector(`.${css.tableCard}`)?.parentElement).toBe(screen)
  })
})

describe('faberloom archived view · F08', () => {
  it('states a failed archived read instead of an empty recovery list', async () => {
    const { runtime, view, boardArchivedItems } = await bench()
    boardArchivedItems.mockResolvedValue({ ok: false, error: { code: 'NETWORK', message: 'No se pudo leer lo archivado' } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await view.findByText('Preparar proforma')
    chooseView(view, faberloomEn['mesa.view.archivados'])
    expect(await view.findByText('No se pudo leer lo archivado')).toBeTruthy()
    expect(view.queryByText(faberloomEn['mesa.archived.empty'])).toBeNull()
  })

  it('shows one block of archived rows and appends the rest on request', async () => {
    const { runtime, view, boardArchivedItems } = await bench()
    const rows = Array.from({ length: 65 }, (_, index) => ({
      ...OVERVIEW.board[0], id: `archived-${String(index)}`, title: `Archivado ${String(index)}`,
      archivedAt: '2026-11-20T10:00:00.000Z',
    }))
    boardArchivedItems.mockResolvedValue({ ok: true, value: rows })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await view.findByText('Preparar proforma')
    chooseView(view, faberloomEn['mesa.view.archivados'])
    const list = await view.findByRole('list', { name: faberloomEn['mesa.view.archivados'] })
    expect(within(list).getAllByRole('listitem')).toHaveLength(60)
    fireEvent.click(view.getByRole('button', { name: new RegExp(`^${faberloomEn['mesa.showMore']}`, 'u') }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(65)
  })

  it('does not let a card shortcut act on the item left selected', async () => {
    const { runtime, view, boardApprove } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await view.findByText('Preparar proforma')
    await openItemFromQueue(view, 'Preparar proforma')
    fireEvent.click(within(view.container).getByRole('button', { name: faberloomEn['mesa.backToQueue'] }))
    chooseView(view, faberloomEn['mesa.view.archivados'])
    const list = await view.findByRole('list', { name: faberloomEn['mesa.view.archivados'] })
    const restore = within(list).getAllByRole('button')[0] as HTMLButtonElement
    restore.focus()
    fireEvent.keyDown(window, { key: 'a' })
    expect(boardApprove).not.toHaveBeenCalled()
  })

  it('hides the scope bar and the filters that do not apply to the recovery list', async () => {
    const { runtime, view } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await view.findByText('Preparar proforma')
    chooseView(view, faberloomEn['mesa.view.archivados'])
    await view.findByRole('list', { name: faberloomEn['mesa.view.archivados'] })
    expect(view.queryByText(faberloomEn['mesa.column.tu'])).toBeNull()
    const popover = openViewPopover(view)
    expect(within(popover).queryAllByRole('combobox')).toHaveLength(0)
  })

  it('lists the archived items and reopens one from the list', async () => {
    const { runtime, view, boardRestoreItem } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await view.findByText('Preparar proforma')
    chooseView(view, faberloomEn['mesa.view.archivados'])
    const list = await view.findByRole('list', { name: faberloomEn['mesa.view.archivados'] })
    expect(within(list).getByText('Pedido archivado')).toBeTruthy()
    expect(within(list).getByText(/Archived on/u)).toBeTruthy()
    fireEvent.click(within(list).getByRole('button', { name: faberloomEn['mesa.archived.restore'] }))
    await waitFor(() => { expect(boardRestoreItem).toHaveBeenCalledWith('item-archived') })
    await waitFor(() => { expect(view.queryByText('Pedido archivado')).toBeNull() })
    expect(view.getByText(faberloomEn['mesa.archived.empty'])).toBeTruthy()
    expect(view.getByText(faberloomEn['mesa.archived.restored'].replace('{title}', 'Pedido archivado'))).toBeTruthy()
  })
})

describe('faberloom routines visibility', () => {
  it('marks a routine private from the inspector', async () => {
    const { runtime, view, setRoutineVisibility } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: ROUTINES }) })
    await view.findByText('Pedido a proforma')
    fireEvent.click((await view.findAllByRole('row'))[1] as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: 'Make private' }))
    await waitFor(() => { expect(setRoutineVisibility).toHaveBeenCalledWith('routine-1', 'private') })
  })

  it('offers to share a routine that is already private', async () => {
    const { runtime, view, setRoutineVisibility } = await bench({
      ok: true,
      value: { ...OVERVIEW, routines: [{ ...OVERVIEW.routines[0], visibility: 'private' }] },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: ROUTINES }) })
    await view.findByText('Pedido a proforma')
    fireEvent.click((await view.findAllByRole('row'))[1] as HTMLTableRowElement)
    fireEvent.click(await view.findByRole('button', { name: 'Make shared' }))
    await waitFor(() => { expect(setRoutineVisibility).toHaveBeenCalledWith('routine-1', 'shared') })
  })

  it('lists runs newest first with their trigger and a plain-language failure', async () => {
    const { runtime, view, executions, reconcileExecution } = await bench()
    const step = (id: string, status: string, text: string | null, reason: string | null = null) =>
      ({ id, status, text, reason, effect: false })
    executions.mockResolvedValue({
      ok: true,
      value: [
        {
          id: 'run-old', routineId: 'routine-1', routineName: 'Pedido a proforma', routineVersion: 3, status: 'completed',
          waitingFor: null, deadlineAt: null, reason: null, doneSteps: 1, totalSteps: 1,
          steps: [step('triar', 'completed', '**Resumen:** la OC 20845 queda registrada.\nDetalle largo.')],
          evidenceCount: 0, event: { key: 'k1', type: 'email', subject: 'OC 20845' },
          createdAt: '2026-10-20T10:00:00.000Z', updatedAt: '2026-10-20T10:05:00.000Z',
        },
        {
          id: 'run-new', routineId: 'routine-1', routineName: 'Pedido a proforma', routineVersion: 4, status: 'needs_review',
          waitingFor: null, deadlineAt: null, reason: null, doneSteps: 0, totalSteps: 1,
          steps: [step('triar', 'failed', null, 'faberloom: agent 7945b799-3211-4128-b641-e1e3ab8cd7c1 not found')],
          evidenceCount: 0, event: { key: 'k2', type: 'email', subject: 'PF 2494-2026 - Packing List' },
          createdAt: '2026-10-27T10:00:00.000Z', updatedAt: '2026-10-27T10:01:00.000Z',
        },
      ],
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: ROUTINES }) })
    await view.findByText('Pedido a proforma')
    fireEvent.click((await view.findAllByRole('row'))[1] as HTMLTableRowElement)

    await view.findByText('PF 2494-2026 - Packing List')
    const subjects = [...view.container.querySelectorAll(`.${css.runSubject}`)]
    expect(subjects.map(node => node.textContent)).toEqual(['PF 2494-2026 - Packing List', 'OC 20845'])
    expect(view.getByText(faberloomEn['runs.problem.agent'])).toBeTruthy()
    expect(view.getByText(faberloomEn['runs.status.review'])).toBeTruthy()
    expect(view.getByText('Resumen: la OC 20845 queda registrada.')).toBeTruthy()

    // The steps and actions of each run sit in a collapsed details element.
    const reconcile = view.getAllByText(faberloomEn['routines.reconcile'])
    expect(reconcile).toHaveLength(1)
    fireEvent.click(reconcile[0] as HTMLElement)
    await waitFor(() => { expect(reconcileExecution).toHaveBeenCalledWith('run-new') })
  })

  it('scopes a routine to a Space from the editor', async () => {
    const { runtime, view, saveRoutine } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: ROUTINES }) })
    await view.findByText('Pedido a proforma')
    fireEvent.click((await view.findAllByRole('row'))[1] as HTMLTableRowElement)
    fireEvent.change(await view.findByRole('combobox', { name: 'Space' }), { target: { value: 'space-1' } })
    fireEvent.click(view.getByRole('button', { name: 'Save' }))
    await waitFor(() => { expect(saveRoutine).toHaveBeenCalledWith('routine-1', expect.objectContaining({ spaceId: 'space-1' })) })
  })
})

describe('faberloom routine failure · CA-06', () => {
  const pausedOverview = {
    ok: true,
    value: { ...OVERVIEW, routines: [{ ...OVERVIEW.routines[0], status: 'paused' }] },
  }

  it('shows a paused routine as paused and offers Reactivar, not Pausar', async () => {
    const { runtime, view, setRoutineActive } = await bench(pausedOverview)
    act(() => { runtime.panelInfo.set({ activePanelId: ROUTINES }) })
    await view.findByText('Pedido a proforma')
    const row = (await view.findAllByRole('row'))[1] as HTMLTableRowElement
    expect(within(row).getByText(faberloomEn['routines.status.paused'])).toBeTruthy()
    fireEvent.click(row)
    const inspector = view.container.querySelector(`.${css.inspector}`) as HTMLElement
    expect(within(inspector).getByText(faberloomEn['routines.status.paused'])).toBeTruthy()
    const resume = within(inspector).getByRole('button', { name: faberloomEn['action.resume'] })
    expect(within(inspector).queryByRole('button', { name: faberloomEn['action.pause'] })).toBeNull()
    fireEvent.click(resume)
    await waitFor(() => { expect(setRoutineActive).toHaveBeenCalledWith('routine-1', true) })
  })

  it('offers Pausar only while the routine runs', async () => {
    const { runtime, view, setRoutineActive } = await bench()
    act(() => { runtime.panelInfo.set({ activePanelId: ROUTINES }) })
    await view.findByText('Pedido a proforma')
    fireEvent.click((await view.findAllByRole('row'))[1] as HTMLTableRowElement)
    const inspector = view.container.querySelector(`.${css.inspector}`) as HTMLElement
    expect(within(inspector).getByText(faberloomEn['routines.status.active'])).toBeTruthy()
    const pause = within(inspector).getByRole('button', { name: faberloomEn['action.pause'] })
    expect(within(inspector).queryByRole('button', { name: faberloomEn['action.resume'] })).toBeNull()
    fireEvent.click(pause)
    await waitFor(() => { expect(setRoutineActive).toHaveBeenCalledWith('routine-1', false) })
  })
})

/** The effect one accepted execution holds, as the host projects it. */
function effectStatus(overrides: Record<string, unknown> = {}) {
  return {
    effectKey: 'eff-1',
    actionType: 'mail.send',
    destination: 'cliente@demo.test',
    reversalDeadline: null,
    executionOutcome: null,
    reservation: {
      status: 'RESERVADA',
      actionType: 'mail.send',
      destination: 'cliente@demo.test',
      idempotencyKey: 'effect:eff-1',
      reversalDeadline: null,
      dispatchedAt: null,
      releasedAt: null,
      releaseReason: null,
      closedAt: null,
      closeReason: null,
    },
    outbox: 'PENDIENTE',
    idempotencyKey: 'effect:eff-1',
    alerts: [],
    reconciliationOpen: false,
    idempotent: false,
    probe: false,
    canAdminClose: false,
    ...overrides,
  }
}

describe('mesa effect states', () => {
  it('counts down the reversal window and reverts from its own selector', async () => {
    const { runtime, view, boardDetail, boardEffectStatus, boardEffectRevert } = await bench()
    const deadline = new Date(Date.now() + 90_000).toISOString()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'DELEGADO_EN_VENTANA', column: 'DELEGADO' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ reversalDeadline: deadline, reservation: { ...effectStatus().reservation, reversalDeadline: deadline } }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    // What will happen, to whom, and how long is left to stop it (D-04).
    expect(await view.findByText('Send email will be sent to cliente@demo.test.')).toBeTruthy()
    await view.findByText(/You have 1:(29|30) left to revert it\./)

    fireEvent.click(view.getByRole('button', { name: 'Revert' }))
    const panel = await view.findByRole('region', { name: faberloomEn['mesa.effect.revertTitle'] })
    fireEvent.click(within(panel).getByRole('button', { name: 'Revert' }))
    await waitFor(() => {
      expect(boardEffectRevert).toHaveBeenCalledWith('item-1', { expectedRowVersion: 2, reason: 'DUPLICADO' })
    })
  })

  it('closes the window the moment its deadline passes', async () => {
    const { runtime, view, boardDetail, boardEffectStatus } = await bench()
    const deadline = new Date(Date.now() + 1_000).toISOString()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'DELEGADO_EN_VENTANA', column: 'DELEGADO' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ reversalDeadline: deadline }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    await view.findByText(/You have 0:0[01] left to revert it\./)
    // The countdown reads the deadline the board recorded, so the same item
    // stops offering a revert once that instant passes (W-18).
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1_600)) })
    await waitFor(() => { expect(view.getByText(faberloomEn['mesa.effect.windowClosed'])).toBeTruthy() })
    expect((view.getByRole('button', { name: 'Revert' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('reads a pending execution as in progress with no decision buttons', async () => {
    const { runtime, view, boardDetail, boardEffectStatus } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'EJECUCION_PENDIENTE', column: 'DELEGADO' },
    } as never)
    boardEffectStatus.mockResolvedValue({ ok: true, value: effectStatus() })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    expect(await view.findByText(faberloomEn['mesa.effect.pending'])).toBeTruthy()
    expect(view.getByText(faberloomEn['mesa.effect.pendingText'].replace('{destination}', 'cliente@demo.test'))).toBeTruthy()
    expect(view.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(view.queryByRole('button', { name: 'Discard' })).toBeNull()
    expect(view.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(view.getByRole('button', { name: 'Skip' })).toBeTruthy()
  })

  it('records what the destination answered and never offers correct or discard while unknown', async () => {
    const { runtime, view, boardDetail, boardEffectStatus, boardEffectReconcile } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ERROR_RECUPERABLE', column: 'ERROR_ACCIONABLE' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ executionOutcome: 'DESCONOCIDO', reconciliationOpen: true, canAdminClose: true }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    expect(await view.findByText(faberloomEn['mesa.effect.unknown'])).toBeTruthy()
    // W-76: the effect may already exist, so the tracking survives.
    expect(view.queryByRole('button', { name: 'Discard' })).toBeNull()
    expect(view.queryByRole('button', { name: 'Correct' })).toBeNull()
    // W-21: this adapter declares no idempotent destination, so the board's
    // read keeps the retry shut.
    expect((view.getByRole('button', { name: 'Retry' }) as HTMLButtonElement).disabled).toBe(true)
    expect(view.getByText(faberloomEn['mesa.effect.retryBlocked'])).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.effect.reconcile'] }))
    const panel = await view.findByRole('region', { name: faberloomEn['mesa.effect.reconcileTitle'] })
    // No adapter of this action type declares a probe, so the panel says the
    // destination cannot be asked and the operator states the answer (§9.8).
    expect(within(panel).getByText(faberloomEn['mesa.effect.reconcileNoProbe'])).toBeTruthy()
    // The panel starts on the answer that changes nothing; the operator states
    // what the destination reported.
    fireEvent.change(within(panel).getByRole('combobox'), { target: { value: 'CONFIRMADO' } })
    fireEvent.click(within(panel).getByRole('button', { name: faberloomEn['mesa.effect.confirmReconcile'] }))
    await waitFor(() => {
      expect(boardEffectReconcile).toHaveBeenCalledWith('item-1', { expectedRowVersion: 2, outcome: 'CONFIRMADO' })
    })
  })

  it('asks the destination when its adapter declares a probe and shows the answer', async () => {
    const { runtime, view, boardDetail, boardEffectStatus, boardEffectProbe, boardEffectReconcile } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ERROR_RECUPERABLE', column: 'ERROR_ACCIONABLE' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ executionOutcome: 'DESCONOCIDO', reconciliationOpen: true, probe: true }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.effect.reconcile'] }))
    // Conciliar consults the destination: the panel calls the probe and never
    // opens the operator's selector while an adapter can answer (§9.8).
    await waitFor(() => {
      expect(boardEffectProbe).toHaveBeenCalledWith('item-1', { expectedRowVersion: 2 })
    })
    expect(boardEffectReconcile).not.toHaveBeenCalled()
    expect(view.queryByRole('region', { name: faberloomEn['mesa.effect.reconcileTitle'] })).toBeNull()
    // The answer was unknown, so the item stays where it is and the panel shows
    // what the destination answered.
    expect(await view.findByText(faberloomEn['mesa.effect.probe.desconocido'])).toBeTruthy()
  })

  it('enables the retry of an unknown outcome the board reports as idempotent', async () => {
    const { runtime, view, boardDetail, boardEffectStatus, boardEffectRetry } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ERROR_RECUPERABLE', column: 'ERROR_ACCIONABLE' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ executionOutcome: 'DESCONOCIDO', reconciliationOpen: true, idempotent: true }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    const retry = await view.findByRole('button', { name: 'Retry' })
    expect((retry as HTMLButtonElement).disabled).toBe(false)
    expect(view.queryByText(faberloomEn['mesa.effect.retryBlocked'])).toBeNull()

    fireEvent.click(retry)
    fireEvent.click(within(view.getByRole('dialog')).getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(boardEffectRetry).toHaveBeenCalledWith('item-1', { expectedRowVersion: 2 })
    })
  })

  it('offers retry and correct after a failed outcome', async () => {
    const { runtime, view, boardDetail, boardEffectStatus, boardEffectRetry } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ERROR_RECUPERABLE', column: 'ERROR_ACCIONABLE' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ executionOutcome: 'FALLIDO' }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    expect(await view.findByText(faberloomEn['mesa.effect.failed'])).toBeTruthy()
    expect(view.queryByRole('button', { name: faberloomEn['mesa.effect.reconcile'] })).toBeNull()
    expect(view.getByRole('button', { name: 'Correct' })).toBeTruthy()
    expect((view.getByRole('button', { name: 'Retry' }) as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(view.getByRole('button', { name: 'Retry' }))
    const dialog = view.getByRole('dialog')
    // The retry keeps the identity the failed attempt already holds (W-84).
    expect(within(dialog).getByText('effect:eff-1')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(boardEffectRetry).toHaveBeenCalledWith('item-1', { expectedRowVersion: 2 })
    })
  })

  it('closes with a pending check only for the owner or an administrator, with a reason', async () => {
    const gated = await bench()
    gated.boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ERROR_RECUPERABLE', column: 'ERROR_ACCIONABLE' },
    } as never)
    gated.boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ executionOutcome: 'DESCONOCIDO', reconciliationOpen: true, canAdminClose: false }),
    })
    act(() => { gated.runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(gated.view)
    await gated.view.findByText(faberloomEn['mesa.effect.unknown'])
    expect(gated.view.queryByRole('button', { name: faberloomEn['mesa.effect.adminClose'] })).toBeNull()
    fireEvent.click(gated.view.getByRole('button', { name: faberloomEn['mesa.backToQueue'] }))
    await gated.view.findByRole('navigation', { name: faberloomEn['mesa.queue'] })
    await gated.surface.dispose()

    const { runtime, view, boardDetail, boardEffectStatus, boardEffectAdminClose } = await bench()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, state: 'ERROR_RECUPERABLE', column: 'ERROR_ACCIONABLE' },
    } as never)
    boardEffectStatus.mockResolvedValue({
      ok: true,
      value: effectStatus({ executionOutcome: 'DESCONOCIDO', reconciliationOpen: true, canAdminClose: true }),
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.effect.adminClose'] }))
    const dialog = view.getByRole('dialog')
    expect(within(dialog).getByText(faberloomEn['mesa.effect.closeFollowUp'])).toBeTruthy()
    const close = within(dialog).getByRole('button', { name: faberloomEn['mesa.effect.close'] }) as HTMLButtonElement
    expect(close.disabled).toBe(true)

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'el destino no responde' } })
    fireEvent.click(close)
    await waitFor(() => {
      expect(boardEffectAdminClose).toHaveBeenCalledWith('item-1', {
        expectedRowVersion: 2,
        reason: 'el destino no responde',
      })
    })
  })

  it('approves a protected action without a CEO signature', async () => {
    const { runtime, view, boardDetail, boardApproveWithExecution } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: 'Approve' }))
    const dialog = view.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'mail.send' } })
    // No signature control is offered: the board no longer asks for one.
    expect(within(dialog).queryByRole('button', { name: faberloomEn['mesa.approveEffect.openSignatures'] })).toBeNull()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'cliente@demo.test' } })
    const confirm = within(dialog).getByRole('button', { name: faberloomEn['mesa.approveEffect.confirm'] }) as HTMLButtonElement
    await waitFor(() => { expect(confirm.disabled).toBe(false) })
    fireEvent.click(confirm)
    await waitFor(() => {
      expect(boardApproveWithExecution).toHaveBeenCalledWith('item-1', expect.not.objectContaining({
        authorization: expect.anything(),
      }))
    })
  })

  it('approves with execution naming the action, the destination, and the amount', async () => {
    const { runtime, view, boardDetail, boardApproveWithExecution } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: 'Approve' }))
    const dialog = view.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'mail.send' } })
    // The amount the operator is approving is named on the panel.
    const amount = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1200)
    expect(within(dialog).getByText(new RegExp(amount.replace('.', '\\.')))).toBeTruthy()

    const confirm = within(dialog).getByRole('button', { name: faberloomEn['mesa.approveEffect.confirm'] }) as HTMLButtonElement
    // The destination is part of the acceptance, so it is required first.
    expect(confirm.disabled).toBe(true)
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'cliente@demo.test' } })
    await waitFor(() => { expect(confirm.disabled).toBe(false) })
    fireEvent.click(confirm)
    await waitFor(() => {
      expect(boardApproveWithExecution).toHaveBeenCalledWith('item-1', expect.objectContaining({
        expectedRowVersion: 2,
        expectedArtifactVersion: 1,
        expectedArtifactHash: 'h1',
        executionId: expect.stringMatching(/^exec-tab-/),
        actionType: 'mail.send',
        destination: 'cliente@demo.test',
      }))
    })
  })

  it('shows one visible alert for a late confirmation without reopening the item', async () => {
    const { runtime, view, boardDetail, boardEffectAlerts } = await bench()
    boardEffectAlerts.mockResolvedValue({
      ok: true,
      value: [{
        itemId: 'item-9',
        itemTitle: 'PF 9009-2026',
        kind: 'LATE_CONFIRMATION',
        outcome: 'CONFIRMADO',
        detail: null,
        actor: 'owner@muitowork.com',
        updatedAt: '2026-10-28T12:30:00.000Z',
      }],
    })
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })

    expect(await view.findByText('Late confirmation: PF 9009-2026')).toBeTruthy()
    expect(view.getByText(faberloomEn['mesa.effect.alert.lateText'])).toBeTruthy()
    // The alert names the closed item and never opens it.
    expect(boardDetail).toHaveBeenCalledWith('item-1')
  })
})

describe('mesa decision safety, filters, rounds, and grouping', () => {
  const CONFIRMATION = {
    id: 'proforma.stock', class: 'confirmacion', status: 'warning', source: 'mwt.stock',
    sourceVersion: '3', checkedAt: '2026-10-28T10:00:00Z', fields: [], reason: null,
  }
  const BASE = OVERVIEW.board[0]
  const BOARD_ROWS = [
    { ...BASE, id: 'item-1', title: 'PF 1000', accountRef: 'eguisa', spaceId: null, severity: null, dueAt: '2020-01-01T00:00:00.000Z' },
    { ...BASE, id: 'item-2', title: 'PF 2000', accountRef: 'eguisa', spaceId: 'space-1', severity: 'CRITICAL', dueAt: null },
    { ...BASE, id: 'item-3', title: 'PF 3000', accountRef: 'otra', spaceId: 'space-1', severity: 'MEDIUM', dueAt: null },
  ]

  it('W-73 · opens the approval panel from A instead of approving over pending edits', async () => {
    const { runtime, view, boardDetail, boardApprove } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    ;(view.getByRole('article')).focus()
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'Corregido' } })
    fireEvent.keyDown(window, { key: 'a' })
    expect(await view.findByRole('dialog')).toBeTruthy()
    expect(boardApprove).not.toHaveBeenCalled()
  })

  it('W-73 · never approves with the action a closed panel chose', async () => {
    const { runtime, view, boardDetail, boardApprove, boardApproveWithExecution } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.approve'] }))
    const dialog = view.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'mail.send' } })
    fireEvent.click(within(dialog).getByRole('button', { name: faberloomEn['action.cancel'] }))
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })

    // A approves the item, and the action the cancelled panel chose is gone.
    fireEvent.keyDown(window, { key: 'a' })
    await waitFor(() => {
      expect(boardApprove).toHaveBeenCalledWith('item-1', expect.objectContaining({
        expectedArtifactVersion: 1,
        expectedArtifactHash: 'h1',
      }))
    })
    expect(boardApproveWithExecution).not.toHaveBeenCalled()
  })

  it('W-83 · commits pending edits before a panel that needs a confirmation opens', async () => {
    const { runtime, view, boardDetail, boardSaveEdits, boardApprove, boardApproveWithEdits } = await bench()
    const saved = { ...DETAIL, version: 2, artifactHash: 'h2', rowVersion: 3, checks: [CONFIRMATION] }
    // The re-read after the save returns the version the save committed, and the
    // open panel stays bound to it (G9).
    boardDetail.mockResolvedValueOnce({ ok: true, value: { ...DETAIL, checks: [CONFIRMATION] } } as never)
      .mockResolvedValue({ ok: true, value: saved } as never)
    boardSaveEdits.mockResolvedValue({ ok: true, value: { detail: saved, correctionError: null } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    fireEvent.change(view.getByRole('textbox'), { target: { value: 'Corregido' } })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.approve'] }))
    await waitFor(() => {
      expect(boardSaveEdits).toHaveBeenCalledWith('item-1', expect.objectContaining({ changes: { summary: 'Corregido' } }))
    })

    const dialog = await view.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('checkbox'))
    fireEvent.click(within(dialog).getByRole('button', { name: faberloomEn['action.confirm'] }))
    await waitFor(() => {
      expect(boardApprove).toHaveBeenCalledWith('item-1', expect.objectContaining({
        expectedRowVersion: 3,
        expectedArtifactVersion: 2,
        expectedArtifactHash: 'h2',
        confirmations: ['proforma.stock'],
      }))
    })
    expect(boardApproveWithEdits).not.toHaveBeenCalled()
  })

  it('W-27 · filters by account and priority and names what stays outside', async () => {
    const { runtime, view } = await bench({ ok: true, value: { ...OVERVIEW, board: BOARD_ROWS } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await view.findByText('PF 1000')).toBeTruthy()

    changeFilter(view, faberloomEn['mesa.account'], 'otra')
    await waitFor(() => { expect(view.queryByText('PF 1000')).toBeNull() })
    expect(view.getByText(`${faberloomEn['mesa.scope.outside']}: 2`)).toBeTruthy()
    expect(view.getByText('unclassified: 1')).toBeTruthy()
    expect(view.getByText('no space: 1')).toBeTruthy()
    expect(view.getByText('critical: 1')).toBeTruthy()

    changeFilter(view, faberloomEn['mesa.account'], '')
    changeFilter(view, faberloomEn['mesa.severity'], 'MEDIUM')
    await waitFor(() => { expect(view.queryByText('PF 1000')).toBeNull() })
    expect(await view.findByText('PF 3000')).toBeTruthy()
  })

  it('W-29 · offers a new round when every item was skipped', async () => {
    const { runtime, view, boardDetail } = await bench({ ok: true, value: { ...OVERVIEW, board: BOARD_ROWS } })
    boardDetail.mockImplementation((async (id: string) => ({
      ok: true,
      value: { ...DETAIL, id, title: BOARD_ROWS.find(row => row.id === id)?.title ?? DETAIL.title, severity: null },
    })) as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    expect(await view.findByText('PF 1000')).toBeTruthy()

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.skip'] }))
    await waitFor(() => { expect(boardDetail).toHaveBeenLastCalledWith('item-2') })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.skip'] }))
    await waitFor(() => { expect(boardDetail).toHaveBeenLastCalledWith('item-3') })
    // Every remaining item was skipped: the panel offers a new round instead
    // of cycling silently over the same three.
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.skip'] }))
    expect(await view.findByText('Only skipped items remain')).toBeTruthy()

    fireEvent.click(view.getByRole('button', { name: 'Walk them again' }))
    await waitFor(() => { expect(view.queryByText('Only skipped items remain')).toBeNull() })
    expect(boardDetail).toHaveBeenLastCalledWith('item-1')
  })

  it('D-10 · suggests discarding once the iteration reached its round limit', async () => {
    const { runtime, view, boardDetail, boardIteration } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: { ...DETAIL, state: 'ITERANDO', iterationId: 'iter-1' } } as never)
    boardIteration.mockResolvedValue({ ok: true, value: { ...LIVE_ATTEMPT, rounds: 5, roundLimit: 5 } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    const hint = '5 rounds so far; consider discarding or redoing'
    expect(await view.findByText(hint)).toBeTruthy()
  })
})

describe('mesa traceability (W criteria)', () => {
  const BASE = OVERVIEW.board[0]
  const CONFIRMATION = {
    id: 'proforma.stock', class: 'confirmacion', status: 'warning', source: 'mwt.stock',
    sourceVersion: '3', checkedAt: '2026-10-28T10:00:00Z', fields: [], reason: null,
  }
  const TWO_ROWS = [
    { ...BASE, id: 'item-1', title: 'PF 1000', accountRef: 'eguisa', severity: 'MEDIUM', dueAt: null },
    { ...BASE, id: 'item-2', title: 'PF 2000', accountRef: 'eguisa', severity: 'HIGH', dueAt: null },
  ]

  it('W-52 · an empty queue names what a filter hides instead of claiming nothing awaits', async () => {
    const filtered = await bench({ ok: true, value: { ...OVERVIEW, board: TWO_ROWS } })
    act(() => { filtered.runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await filtered.view.findByText('PF 1000')).toBeTruthy()

    // Only CRITICAL passes, so a HIGH filter hides the whole authorized queue.
    changeFilter(filtered.view, faberloomEn['mesa.severity'], 'CRITICAL')
    await waitFor(() => { expect(filtered.view.queryByText('PF 1000')).toBeNull() })
    expect(filtered.view.queryByText(faberloomEn['mesa.empty'])).toBeNull()
    expect(filtered.view.getByText('outside the filter: 2 · Queue: 2')).toBeTruthy()

    // Only a really empty authorized queue says nothing awaits the reader.
    const empty = await bench({ ok: true, value: EMPTY })
    act(() => { empty.runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await empty.view.findByText(faberloomEn['mesa.empty'])).toBeTruthy()
  })

  it('W-62 · severity, edit, and approval stay on one item with a single submit', async () => {
    const { runtime, view, boardDetail, boardSetSeverity, boardSaveEdits, boardApproveWithEdits } = await bench({
      ok: true,
      value: { ...OVERVIEW, board: TWO_ROWS },
    })
    boardDetail.mockImplementation((async (id: string) => ({
      ok: true,
      value: { ...DETAIL, id, title: id === 'item-1' ? 'PF 1000' : 'PF 2000' },
    })) as never)
    let resolveApprove: (value: unknown) => void = () => {}
    boardApproveWithEdits.mockImplementation((() => new Promise((resolve) => { resolveApprove = resolve })) as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    fireEvent.change(
      within(view.getByRole('article')).getByRole('combobox', { name: faberloomEn['mesa.severity'] }),
      { target: { value: 'HIGH' } },
    )
    await waitFor(() => { expect(boardSetSeverity).toHaveBeenCalledWith('item-1', 'HIGH', 2, 'HUMAN', null) })

    ;(view.getByRole('article')).focus()
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'Corregido' } })
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await waitFor(() => {
      expect(boardSaveEdits).toHaveBeenCalledWith('item-1', expect.objectContaining({ changes: { summary: 'Corregido' } }))
    })

    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.approve'] }))
    fireEvent.click(within(view.getByRole('dialog')).getByRole('button', { name: faberloomEn['action.confirm'] }))
    // The panel goes with its one submission, so there is no second surface to
    // press and the reader is still on the item while the server answers.
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })
    expect(boardApproveWithEdits).toHaveBeenCalledTimes(1)
    expect(boardDetail).toHaveBeenLastCalledWith('item-1')
    expect(view.getAllByText('PF 1000').length).toBeGreaterThan(0)

    await act(async () => { resolveApprove({ ok: true, value: undefined }) })
    expect(boardApproveWithEdits).toHaveBeenCalledTimes(1)
    expect(view.getAllByText('PF 1000').length).toBeGreaterThan(0)
  })

  it('W-74 · one panel carries the action and its confirmation, and a version change drops it', async () => {
    const { runtime, view, boardDetail, boardSetSeverity, boardApprove, boardApproveWithEdits, boardApproveWithExecution } = await bench()
    boardDetail.mockResolvedValueOnce({ ok: true, value: { ...DETAIL, checks: [CONFIRMATION] } } as never)
      .mockResolvedValue({
        ok: true,
        value: { ...DETAIL, version: 2, artifactHash: 'h2', rowVersion: 3, checks: [CONFIRMATION] },
      } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.approve'] }))
    const dialog = view.getByRole('dialog')
    // One panel holds both controls: the effect action and the failing check.
    expect(view.getAllByRole('dialog')).toHaveLength(1)
    expect(within(dialog).getByRole('combobox')).toBeTruthy()
    expect(within(dialog).getByRole('checkbox')).toBeTruthy()

    // The item moves to another version while the panel is still open.
    fireEvent.change(
      within(view.getByRole('article')).getByRole('combobox', { name: faberloomEn['mesa.severity'] }),
      { target: { value: 'HIGH' } },
    )
    await waitFor(() => { expect(boardSetSeverity).toHaveBeenCalled() })
    await waitFor(() => { expect(view.queryByRole('dialog')).toBeNull() })
    expect(boardApprove).not.toHaveBeenCalled()
    expect(boardApproveWithEdits).not.toHaveBeenCalled()
    expect(boardApproveWithExecution).not.toHaveBeenCalled()
  })

  it('W-78 · a refused approval keeps the item and its actions; a confirmed one advances', async () => {
    const { runtime, view, overview, boardDetail, boardApprove } = await bench({
      ok: true,
      value: { ...OVERVIEW, board: TWO_ROWS },
    })
    boardDetail.mockImplementation((async (id: string) => ({
      ok: true,
      value: { ...DETAIL, id, title: id === 'item-1' ? 'PF 1000' : 'PF 2000' },
    })) as never)
    boardApprove.mockResolvedValueOnce({
      ok: false,
      error: { code: 'CONFLICT', message: 'No se pudo aprobar' },
    } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.approve'] }))
    fireEvent.click(within(view.getByRole('dialog')).getByRole('button', { name: faberloomEn['action.confirm'] }))
    expect(await view.findByText('No se pudo aprobar')).toBeTruthy()
    expect(view.getAllByText('PF 1000').length).toBeGreaterThan(0)
    expect(boardDetail).toHaveBeenLastCalledWith('item-1')
    expect((view.getByRole('button', { name: faberloomEn['action.approve'] }) as HTMLButtonElement).disabled).toBe(false)
    expect((view.getByRole('button', { name: faberloomEn['action.discard'] }) as HTMLButtonElement).disabled).toBe(false)

    // The board confirms and no longer lists the item: the panel moves on.
    overview.mockResolvedValue({ ok: true, value: { ...OVERVIEW, board: [TWO_ROWS[1]] } })
    boardApprove.mockResolvedValue({ ok: true, value: undefined })
    fireEvent.click(view.getByRole('button', { name: faberloomEn['action.approve'] }))
    fireEvent.click(within(view.getByRole('dialog')).getByRole('button', { name: faberloomEn['action.confirm'] }))
    await waitFor(() => { expect(boardDetail).toHaveBeenLastCalledWith('item-2') })
  })

  it('W-81 · choosing a discard reason never sends the command', async () => {
    const { runtime, view, boardDetail, boardDiscard } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.discard'] }))
    const select = view.getByRole('combobox', { name: faberloomEn['mesa.discardReason'] })
    fireEvent.change(select, { target: { value: 'OTRA' } })
    expect(boardDiscard).not.toHaveBeenCalled()

    const panel = select.closest('section') as HTMLElement
    fireEvent.click(within(panel).getByRole('button', { name: faberloomEn['action.discard'] }))
    await waitFor(() => { expect(boardDiscard).toHaveBeenCalledTimes(1) })
  })

  it('W-90 · Enter over a discard reason selects it and never executes', async () => {
    const { runtime, view, boardDetail, boardDiscard } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.discard'] }))
    const select = view.getByRole('combobox', { name: faberloomEn['mesa.discardReason'] }) as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'ERROR_ORIGEN' } })
    fireEvent.keyDown(select, { key: 'Enter' })

    expect(select.value).toBe('ERROR_ORIGEN')
    expect(boardDiscard).not.toHaveBeenCalled()
    // The command button is a native, enabled button, which is what puts it in
    // the tab order after the reason.
    const button = within(select.closest('section') as HTMLElement)
      .getByRole('button', { name: faberloomEn['action.discard'] }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
    expect(button.tabIndex).toBe(0)
  })

  it('W-91 · adopting a candidate recalculates the notices before approval opens', async () => {
    const { runtime, view, boardDetail, boardResolveCandidate, boardIteration } = await bench()
    boardDetail.mockResolvedValueOnce({
      ok: true,
      value: { ...DETAIL, pendingCandidate: { id: 'cand-1', hash: 'h2', summary: 'nueva', at: '2026-10-28T10:00:00Z' } },
    } as never)
      .mockResolvedValue({ ok: true, value: DETAIL } as never)
    // A retained draft offers Resumir in the same notice stack.
    boardIteration.mockResolvedValue({
      ok: true,
      value: {
        ...IDLE_ATTEMPT,
        draft: {
          iterationId: 'iter-1', baseVersion: 1, summary: 'Retomable', evidence: [], outdated: false,
          archived: false, superseded: false, retained: true, updatedAt: '2026-10-28T10:00:00Z',
        },
      },
    })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    // The resume button lives in the folded notice, so it is read by its copy.
    const resume = (): HTMLButtonElement =>
      view.getByText(faberloomEn['mesa.iterationOpen']).closest('button') as HTMLButtonElement

    expect(await view.findByText(faberloomEn['mesa.candidate'])).toBeTruthy()
    expect((view.getByRole('button', { name: faberloomEn['action.approve'] }) as HTMLButtonElement).disabled).toBe(true)
    // A waiting candidate keeps Resumir shut, and says why.
    expect(resume().disabled).toBe(true)
    expect(resume().title).toBe(faberloomEn['mesa.blocked.candidate'])

    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.adopt'] }))
    await waitFor(() => {
      expect(boardResolveCandidate).toHaveBeenCalledWith('item-1', 'cand-1', 'h2', 'adopt')
    })
    // The notice and the action come from the same re-read: the candidate notice
    // is gone before Approve and Resumir become available again.
    await waitFor(() => { expect(view.queryByText(faberloomEn['mesa.candidate'])).toBeNull() })
    expect((view.getByRole('button', { name: faberloomEn['action.approve'] }) as HTMLButtonElement).disabled).toBe(false)
    expect(resume().disabled).toBe(false)
    expect(resume().title).toBe('')
  })

  it('W-101 · the approval panel names no version, hash, or internal state token', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['action.approve'] }))
    const text = view.getByRole('dialog').textContent ?? ''
    // Business language only: no version or hash vocabulary, no identifiers and
    // none of the values behind them.
    expect(text).not.toMatch(/version|versión|hash/iu)
    for (const token of ['rowVersion', 'artifactHash', 'artifactVersion', 'PENDIENTE_CRITERIO', 'h1', 'v1']) {
      expect(text).not.toContain(token)
    }
    // The same rule holds in the three dictionaries the panel can read.
    for (const copy of [faberloomEs['mesa.approvePanel'], faberloomEn['mesa.approvePanel'], faberloomZh['mesa.approvePanel']]) {
      expect(copy).not.toMatch(/version|versión|hash/iu)
    }
    expect(faberloomZh['mesa.approvePanel']).not.toContain('版本')

    // And once the panel names an effect to execute, which adds its own lines.
    const dialog = view.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'mail.send' } })
    expect(dialog.textContent ?? '').not.toMatch(/version|versión|hash/iu)
  })

  it('W-79 · approving from the List returns to the List, and reverting from Kanban returns to Kanban', async () => {
    // Approving an item opened from the List hands the reader back to the List.
    const list = await bench({ ok: true, value: { ...OVERVIEW, board: TWO_ROWS } })
    list.boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    const listScreen = within(list.view.container)
    act(() => { list.runtime.panelInfo.set({ activePanelId: BOARD }) })
    // The queue loads from the store; wait for it before switching the view.
    expect(await listScreen.findByText('PF 1000')).toBeTruthy()
    chooseView(list.view, faberloomEn['mesa.tab.lista'])
    expect(listScreen.getByRole('table')).toBeTruthy()

    fireEvent.click((await listScreen.findByText('PF 1000')).closest('tr') as HTMLElement)
    expect(await listScreen.findByText('③ Draft')).toBeTruthy()

    // A refused approval keeps the reader on the item and restores nothing.
    list.boardApprove.mockResolvedValueOnce({ ok: false, error: { code: 'CONFLICT', message: 'No se pudo aprobar' } } as never)
    fireEvent.click(listScreen.getByRole('button', { name: faberloomEn['action.approve'] }))
    fireEvent.click(within(within(document.body).getByRole('dialog')).getByRole('button', { name: faberloomEn['action.confirm'] }))
    expect(await listScreen.findByText('No se pudo aprobar')).toBeTruthy()
    expect(listScreen.queryByRole('table')).toBeNull()

    // A confirmed approval hands the reader back to the List, on the same row.
    fireEvent.click(listScreen.getByRole('button', { name: faberloomEn['action.approve'] }))
    fireEvent.click(within(within(document.body).getByRole('dialog')).getByRole('button', { name: faberloomEn['action.confirm'] }))

    await waitFor(() => { expect(listScreen.getByRole('table')).toBeTruthy() })
    expect(listScreen.queryByText('③ Draft')).toBeNull()
    // The row the reader came from keeps the selection.
    expect((listScreen.getByText('PF 1000').closest('tr') as HTMLElement).getAttribute('aria-selected')).toBe('true')

    // Reverting a delegated item opened from the Kanban returns to the Kanban.
    const kanban = await bench({ ok: true, value: { ...OVERVIEW, board: [{ ...BASE, id: 'item-1', title: 'PF 1000', column: 'DELEGADO' }] } })
    const deadline = new Date(Date.now() + 90_000).toISOString()
    kanban.boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, column: 'DELEGADO', state: 'DELEGADO_EN_VENTANA' },
    } as never)
    kanban.boardEffectStatus.mockResolvedValue({ ok: true, value: effectStatus({ reversalDeadline: deadline }) })
    const kanbanScreen = within(kanban.view.container)
    act(() => { kanban.runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await kanbanScreen.findByText('PF 1000')).toBeTruthy()
    chooseView(kanban.view, faberloomEn['mesa.tab.kanban'])
    fireEvent.click(kanbanScreen.getByRole('button', { name: /PF 1000/u }))
    expect(await kanbanScreen.findByText('③ Draft')).toBeTruthy()

    fireEvent.click(await kanbanScreen.findByRole('button', { name: faberloomEn['mesa.effect.revert'] }))
    const panel = await kanbanScreen.findByRole('region', { name: faberloomEn['mesa.effect.revertTitle'] })
    fireEvent.click(within(panel).getByRole('button', { name: faberloomEn['mesa.effect.revert'] }))

    await waitFor(() => {
      expect(kanbanScreen.getByRole('heading', { name: new RegExp(faberloomEn['mesa.severity.medium'], 'u') })).toBeTruthy()
    })
    expect(kanbanScreen.queryByText('③ Draft')).toBeNull()
  })

  it('W-79 · My items restores focus to the selected List row', async () => {
    const { runtime, view, boardDetail } = await bench({ ok: true, value: { ...OVERVIEW, board: TWO_ROWS } })
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await view.findByText('PF 1000')).toBeTruthy()
    chooseView(view, faberloomEn['mesa.tab.lista'])

    fireEvent.click((await view.findByText('PF 1000')).closest('tr') as HTMLTableRowElement)
    expect(await view.findByText('③ Draft')).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.backToQueue'] }))

    expect(await view.findByRole('table')).toBeTruthy()
    const row = view.getByText('PF 1000').closest('tr') as HTMLTableRowElement
    expect(row.getAttribute('aria-selected')).toBe('true')
    await waitFor(() => { expect(row.contains(document.activeElement)).toBe(true) })
    expect(document.activeElement).not.toBe(document.body)
  })

  it('W-79 · My items restores focus to the non-first Kanban card that opened the case', async () => {
    const { runtime, view, boardDetail } = await bench({ ok: true, value: { ...OVERVIEW, board: TWO_ROWS } })
    boardDetail.mockImplementation((async (id: string) => ({
      ok: true,
      value: { ...DETAIL, id, title: id === 'item-1' ? 'PF 1000' : 'PF 2000' },
    })) as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    expect(await view.findByText('PF 1000')).toBeTruthy()
    chooseView(view, faberloomEn['mesa.tab.kanban'])

    fireEvent.click(await view.findByRole('button', { name: /PF 2000/u }))
    expect(await view.findByText('③ Draft')).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.backToQueue'] }))

    expect(await view.findByRole('heading', { name: new RegExp(faberloomEn['mesa.severity.high'], 'u') })).toBeTruthy()
    const cards = view.getAllByRole('button', { name: /PF [12]000/u })
    const firstCard = cards[0] as HTMLButtonElement
    const selectedCard = cards[1] as HTMLButtonElement
    expect(firstCard.textContent).toContain('PF 1000')
    expect(selectedCard.textContent).toContain('PF 2000')
    expect(selectedCard.getAttribute('aria-current')).toBe('true')
    await waitFor(() => { expect(document.activeElement).toBe(selectedCard) })
    expect(document.activeElement).not.toBe(firstCard)
    expect(document.activeElement).not.toBe(document.body)
  })

  it('carries the floating task chat on the case screen', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')

    // One floating control, named for the item it iterates; the conversation
    // itself is covered by the task-chat suite.
    const fab = await view.findByRole('button', { name: faberloomEn['mesa.case.chat'] })
    expect(fab.getAttribute('title')).toBe(faberloomEn['mesa.case.chat'])
  })

  it('names the card action from the item it asks for', async () => {
    const row = OVERVIEW.board[0]
    const upload = { ...row, id: 'upload-1', title: 'Falta subir la OC/PO: PF 2505-2026' }
    const { runtime, view } = await bench({ ok: true, value: { ...OVERVIEW, board: [upload] } })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })

    const action = await view.findByRole('button', { name: faberloomEn['mesa.verb.upload'] })
    expect(action.getAttribute('data-verb')).toBe('upload')
  })

  it('A-49 · the Mesa shows the Costa Rica day, not the UTC day', () => {
    expect(dayOf('2026-11-03T02:00:00.000Z')).toBe('2026-11-02')
    expect(dayOf('2026-11-02T18:00:00.000Z')).toBe('2026-11-02')
  })

  it('W-90 / §9.9 · the detail exposes its zones in the order the keyboard walks them', async () => {
    const { runtime, view, boardDetail } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    await view.findByText('③ Draft')
    const zones = [...view.container.querySelectorAll('[data-zone]')].map(node => node.getAttribute('data-zone'))
    expect(zones).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  })

  it('W-71 / §9.9 · a shortcut acts only inside the card and never behind a dialog', async () => {
    const { runtime, view, boardDetail, boardApprove } = await bench()
    boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
    await openItemFromQueue(view)
    const article = await waitFor(() => {
      const node = view.container.querySelector('article')
      if (node === null) throw new Error('detail not rendered')
      return node
    })

    // Outside the card the letter command does nothing.
    const viewButton = view.getByRole('button', { name: new RegExp(`^${faberloomEn['mesa.view.button'].replace('{view}', '')}`, 'u') })
    viewButton.focus()
    fireEvent.keyDown(viewButton, { key: 'd' })
    expect(view.queryByRole('dialog')).toBeNull()

    // Inside the card it opens its own panel.
    article.focus()
    fireEvent.keyDown(article, { key: 'd' })
    const dialog = await view.findByRole('dialog')

    // With the panel open, no letter command runs behind it.
    fireEvent.keyDown(dialog, { key: 'a' })
    expect(boardApprove).not.toHaveBeenCalled()
    expect(view.getAllByRole('dialog')).toHaveLength(1)
  })

  it('W-30 · a delegated item opened from Kanban offers Revert, and only its button reverts', async () => {
    const { runtime, view, boardDetail, boardEffectStatus, boardEffectRevert } = await bench({
      ok: true,
      value: { ...OVERVIEW, board: [{ ...BASE, id: 'item-1', title: 'PF 1000', column: 'DELEGADO' }] },
    })
    const deadline = new Date(Date.now() + 90_000).toISOString()
    boardDetail.mockResolvedValue({
      ok: true,
      value: { ...DETAIL, column: 'DELEGADO', state: 'DELEGADO_EN_VENTANA' },
    } as never)
    boardEffectStatus.mockResolvedValue({ ok: true, value: effectStatus({ reversalDeadline: deadline }) })
    act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })

    expect(await view.findByText('PF 1000')).toBeTruthy()
    chooseView(view, faberloomEn['mesa.tab.kanban'])
    const column = view.getByRole('heading', { name: new RegExp(faberloomEn['mesa.severity.medium'], 'u') }).closest('section') as HTMLElement
    fireEvent.click(within(column).getByRole('button', { name: /PF 1000/u }))
    chooseView(view, faberloomEn['mesa.tab.foco'])

    expect(await view.findByRole('button', { name: faberloomEn['mesa.effect.revert'] })).toBeTruthy()
    fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.effect.revert'] }))
    const panel = await view.findByRole('region', { name: faberloomEn['mesa.effect.revertTitle'] })
    fireEvent.change(within(panel).getByRole('combobox'), { target: { value: 'ERROR_ORIGEN' } })
    expect(boardEffectRevert).not.toHaveBeenCalled()

    fireEvent.click(within(panel).getByRole('button', { name: faberloomEn['mesa.effect.revert'] }))
    await waitFor(() => {
      expect(boardEffectRevert).toHaveBeenCalledWith('item-1', { expectedRowVersion: 2, reason: 'ERROR_ORIGEN' })
    })
  })

  it('shows the account that failed and loads a bigger window on request', async () => {
    const rows = Array.from({ length: 50 }, (_, index) => ({
      id: `conn-a:${String(index + 1)}`,
      connectionId: 'conn-a',
      account: 'cuenta-a@x',
      messageId: `<${String(index + 1)}@x>`,
      from: 'proveedor@mwt.one',
      subject: `Correo ${String(index + 1)}`,
      date: '2026-09-27',
    }))
    const { runtime, emailInbox, view } = await bench(
      { ok: true, value: OVERVIEW }, undefined, { drafts: [], inbox: [] },
    )
    emailInbox.mockImplementation(async () => ({
      ok: true,
      value: {
        rows,
        failures: [{ account: 'cuenta-b@x', connectionId: 'conn-b', message: 'ECONNRESET' }],
        total: 100,
        page: 1,
        pageSize: 50,
        hasNext: true,
      },
    }))
    act(() => { runtime.panelInfo.set({ activePanelId: EMAIL }) })
    expect(await view.findAllByText(/cuenta-b@x/u)).not.toHaveLength(0)
    expect(view.getByText(/ECONNRESET/u)).toBeTruthy()

    fireEvent.click(await view.findByRole('button', { name: faberloomEn['email.next'] }))
    await waitFor(() => { expect(emailInbox).toHaveBeenLastCalledWith(50, 2, null, undefined, 'all', undefined) })
  })
})

it('§9.6 / §7.1 · the detail assigns the agent and names the autonomy level', async () => {
  const { runtime, view, boardDetail, boardAssignAgent } = await bench()
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await openItemFromQueue(view)
  await view.findByText('③ Draft')
  const agent = view.getByRole('combobox', { name: faberloomEn['mesa.agent'] }) as HTMLSelectElement
  expect(agent.value).toBe('agent-1')
  fireEvent.change(agent, { target: { value: '' } })
  await waitFor(() => { expect(boardAssignAgent).toHaveBeenCalledWith('item-1', null, 2, false) })
  expect(view.getByText('Autonomy: Supervised')).toBeTruthy()
})

it('O5-02C · records the account rule only when the person asks to remember', async () => {
  const { runtime, view, boardDetail, boardAssignAgent } = await bench()
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await openItemFromQueue(view)
  await view.findByText('③ Draft')

  fireEvent.click(view.getByRole('checkbox', { name: faberloomEn['mesa.assignRemember'] }))
  expect(view.getAllByText(/Mail from eguisa/u).length).toBeGreaterThan(0)
  fireEvent.change(view.getByRole('combobox', { name: faberloomEn['mesa.agent'] }), { target: { value: 'agent-1' } })

  await waitFor(() => { expect(boardAssignAgent).toHaveBeenCalledWith('item-1', 'agent-1', 2, true) })
})

it('O5-02C · labels an item the rules decide and names the origin', async () => {
  const { runtime, view, boardDetail } = await bench()
  boardDetail.mockResolvedValue({
    ok: true,
    value: {
      ...DETAIL,
      assignment: {
        status: 'assigned',
        target: { spaceId: null, agentId: 'agent-1' },
        matches: [{
          ruleId: 'rule-1',
          version: 3,
          target: { spaceId: null, agentId: 'agent-1' },
          origin: { kind: 'human', by: 'compras2@sondelsa.com', at: '2026-11-17T09:00:00Z', itemId: null },
        }],
        conflicts: [],
      },
    },
  } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await openItemFromQueue(view)
  await view.findByText('③ Draft')

  const label = view.getByText(faberloomEn['mesa.assignedByRule'])
  expect(label.getAttribute('title')).toContain('compras2@sondelsa.com')
})

it('§9.4 · filters the queue by the account', async () => {
  const row = OVERVIEW.board[0]
  const overview = {
    ...OVERVIEW,
    board: [
      { ...row, id: 'item-a', title: 'PF 1000', accountRef: 'Sondel S.A.' },
      { ...row, id: 'item-b', title: 'PF 2000', accountRef: 'SONEPAR COLOMBIA S.A.S.' },
    ],
  }
  const { runtime, view, boardDetail } = await bench({ ok: true, value: overview })
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await view.findByText('PF 1000')

  changeFilter(view, faberloomEn['mesa.account'], 'Sondel S.A.')
  await waitFor(() => {
    expect(view.queryAllByRole('button', { name: /PF 2000/u })).toHaveLength(0)
    expect(view.getAllByRole('button', { name: /PF 1000/u }).length).toBeGreaterThan(0)
  })
})

it('§9.7 · applies a deterministic field instruction without the agent', async () => {
  const { runtime, view, boardDetail, boardSaveEdits } = await bench()
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await openItemFromQueue(view)
  await view.findByText('③ Draft')

  fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.router.label'] }))
  fireEvent.change(view.getByRole('textbox', { name: faberloomEn['mesa.router.label'] }), {
    target: { value: '@summary = Listo' },
  })
  fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.router.apply'] }))
  await waitFor(() => {
    expect(boardSaveEdits).toHaveBeenCalledWith('item-1', expect.objectContaining({ changes: { summary: 'Listo' } }))
  })

  // A sentence the router does not own is not written; it stays for the agent.
  fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.router.label'] }))
  fireEvent.change(view.getByRole('textbox', { name: faberloomEn['mesa.router.label'] }), {
    target: { value: 'hacé lo que puedas' },
  })
  fireEvent.click(view.getByRole('button', { name: faberloomEn['mesa.router.apply'] }))
  expect(await view.findByText(faberloomEn['mesa.router.unmatched'])).toBeTruthy()
})

it('§9.2 · Kanban shows the four priorities even when a column is empty', async () => {
  const { runtime, view } = await bench()
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  expect(await view.findByText('Preparar proforma')).toBeTruthy()
  chooseView(view, faberloomEn['mesa.tab.kanban'])
  for (const key of ['mesa.severity.low', 'mesa.severity.medium', 'mesa.severity.high', 'mesa.severity.critical'] as const) {
    expect(await view.findByRole('heading', { name: new RegExp(faberloomEn[key], 'u') })).toBeTruthy()
  }
  expect(view.getAllByText(faberloomEn['mesa.column.empty']).length).toBeGreaterThan(0)
})

it('moves a card to another priority and writes the human priority', async () => {
  const { runtime, view, boardSetSeverity } = await bench()
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  expect(await view.findByText('Preparar proforma')).toBeTruthy()
  chooseView(view, faberloomEn['mesa.tab.kanban'])
  const card = await view.findByRole('button', { name: /Preparar proforma/u })
  const critical = view.getByRole('heading', { name: new RegExp(faberloomEn['mesa.severity.critical'], 'u') }).closest('section') as HTMLElement
  fireEvent.dragStart(card, { dataTransfer: { setData: () => {}, effectAllowed: '' } })
  fireEvent.drop(critical, { dataTransfer: { getData: () => 'item-1' } })
  await waitFor(() => { expect(boardSetSeverity).toHaveBeenCalledWith('item-1', 'CRITICAL', 2, 'HUMAN', null) })
})

it('offers to classify the pending items and calls the classifier', async () => {
  const pending = { ...OVERVIEW, board: [{ ...OVERVIEW.board[0], severity: null, severitySource: null }] }
  const { runtime, view, boardDetail, boardClassify } = await bench({ ok: true, value: pending })
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await view.findByText('Preparar proforma')

  fireEvent.click(await view.findByRole('button', { name: faberloomEn['mesa.classify.pending'] }))
  await waitFor(() => { expect(boardClassify).toHaveBeenCalledWith(50) })
})

it('offers the MWT client book in the account filter, not only the accounts with items', async () => {
  const { runtime, view, boardDetail } = await bench()
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  // V3_08 keeps the three selects inside the "Vista" popover, so the filter
  // opens from its one button before the accounts are read.
  await view.findByRole('button', { name: new RegExp(`^${faberloomEn['mesa.view.button'].replace('{view}', '')}`, 'u') })
  const accounts = within(openViewPopover(view)).getByRole('combobox', { name: faberloomEn['mesa.account'] })
  await waitFor(() => { expect(within(accounts).getByRole('option', { name: 'COMERCIALIZADORA UMMIE, S.A.' })).toBeTruthy() })
  // An account the queue already names stays selectable next to the catalog.
  expect(within(accounts).getByRole('option', { name: 'eguisa' })).toBeTruthy()
})

it('offers no agent filter, only the item agent field', async () => {
  const { runtime, view, boardDetail } = await bench()
  boardDetail.mockResolvedValue({ ok: true, value: DETAIL } as never)
  act(() => { runtime.panelInfo.set({ activePanelId: BOARD }) })
  await openItemFromQueue(view)
  await view.findByRole('button', { name: new RegExp(`^${faberloomEn['mesa.view.button'].replace('{view}', '')}`, 'u') })
  openViewPopover(view)
  // The only agent combobox is the detail's responsibility field.
  await waitFor(() => { expect(view.getAllByRole('combobox', { name: faberloomEn['mesa.agent'] })).toHaveLength(1) })
})
