/**
 * FaberLoom module screens. Each screen is the same shape: a toolbar, a dense
 * table of records, and a right-hand inspector that edits the selected record.
 * Agentes and Skills have full editors; the remaining modules read the shared
 * overview and expose their own row actions. The Conversar panel hands the user
 * to the harness conversation, which owns the composer.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import clsx from 'clsx'
import type { InjectFace, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
// Type-only: declares the sidebar shell's `sidebar.panellist` owner props.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
// Self-contained UI: the plugin draws its own glyphs and controls instead of
// importing the host's primitives, whose export set differs between releases.
import {
  FlIconAdmin,
  FlIconCriterio,
  FlIconCuration,
  FlIconExternal,
  FlIconKnowledgeIndex,
  FlIconBrandLoom,
  FlIconMail,
  FlIconRefresh,
  FlIconSpaceloom,
  FlIconStackloom,
  FlIconWorkspace,
  FlIconWorkloom,
} from './ui/faberloom-icons.tsx'
import { createPortal } from 'react-dom'
import { Modal } from './ui/modal.tsx'
import { SecretInput } from './ui/secret-input.tsx'
import { FileKindIcon, fileKindOf, type FileKind } from './ui/file-kind.tsx'
import { IconAgentPresetOutline16, IconArchiveOutline20, IconArrowUpOutline16, IconCheckOutline16, IconChevronDownOutline14, IconChevronRightOutline14, IconCloseOutline16, IconCopyOutline16, IconEditOutline16, IconEyeOutline16, IconFolderClose16, IconFolderOpen16, IconFolderOpenOutline16, IconFullscreenOutline16, IconPlusOutline16, IconRightUpOutline16, IconShieldOutline16, IconSkillOutline16, IconThinkOutline14, IconTrashOutline16 } from './ui/glyphs.tsx'
import { lookClassName, nextLook, readStoredLook, writeStoredLook, type LookId } from './appearance.ts'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { alternateImageHost, emailBaseUrl, emailRemoteImages, resolveEmailImages, sanitizeEmailHtml } from './safe-email.ts'
import { EmailBodyEditor } from './email-body-editor.tsx'
import { PriorityScale } from './PriorityScale.tsx'
import { routineDrawing } from './routine-drawing.ts'
import { SinceLastVisit } from './SinceLastVisit.tsx'
import {
  SurfaceMenu, type SurfaceMenuDisclosure, type SurfaceMenuEntry, type SurfaceMenuGroup, type SurfaceMenuRow,
} from './surface-menu.tsx'
import { MesaFilterTags, MesaViewControl, type MesaViewOption } from './mesa-view.tsx'
import { MesaQueue, MesaQueueSkeleton } from './mesa-queue.tsx'
import { MesaOrderNotice } from './MesaOrderNotice.tsx'
import { V3NoticeBanners, type NoticeBannerLabels, type NoticeRoute } from './v3/notice-banners.tsx'
import { CreateEntry } from './v3/create-entry.tsx'
import type { CreateEntryInput, CreateEntryResult } from './v3/create-entry.tsx'
import { ReminderSheet } from './v3/reminder-sheet.tsx'
import type { ReminderData, ReminderPreset } from './v3/reminder-sheet.tsx'
import { ConfirmSpaces } from './v3/confirm-spaces.tsx'
import {
  confirmSpaceDestinationsOf, confirmSpaceRowsOf, reminderDataOf, reminderSaveOf, spaceBatchApplyOf,
} from './w36-wiring.ts'
import { CaseP13 } from './v3/case-p13.tsx'
import type { CaseP13Actions } from './v3/case-p13.tsx'
import { caseHasPreparedPiece, caseP13FrameOf } from './v3/case-p13-data.ts'
import { CASE_VERB_KEYS, caseVerbOf } from './case-verb.ts'
import {
  clearMesaFilter, mesaFilterIds, MESA_VIEWS, MESA_VIEW_HINTS, MESA_VIEW_LABELS,
  readMesaView, writeMesaView, type MesaFilterId, type MesaView, type MesaViewState,
} from './mesa-view-state.ts'
import { forwardQuoteHtml, replyQuoteHtml, textHtml } from './mail-compose-html.ts'
import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type {
  AgentSaveInput, FaberLoomAgentDetail, FaberLoomBoardDetail, FaberLoomBoardDraftRow, FaberLoomBoardRow,
  FaberLoomBoardReminder, FaberLoomSpaceLessProjection, FaberLoomSpaceBatchRequest, FaberLoomSpaceBatchResult,
  FaberLoomReviewProjection, FaberLoomReviewDecision,
  FaberLoomSinceLastVisit,
  CaseP13Projection,
  FaberLoomConnection, FaberLoomExecutionRow,
  FaberLoomGrantRow, FaberLoomAutonomyRow, FaberLoomCertaintyRow, FaberLoomAutonomyUsageRow,
  FaberLoomCorrectionRequestResult, FaberLoomMcpTokenRow, FaberLoomModelRecommendation, FaberLoomModelRow,
  FaberLoomModelCatalog, FaberLoomOverview,
  FaberLoomPerformanceRow, FaberLoomRoutineDetail, FaberLoomSkillRow,
  FaberLoomCostSummary,
  FaberLoomTeachingRow, GrantSaveInput, McpTokenInput, McpTokenMintResult, TeachingSaveInput,
  FaberLoomTeachingHealthRow,
  FaberLoomMcpAuthorizationRow, FaberLoomKnowledgeProposal, FaberLoomBoardRevisionRow, FaberLoomSicopStatus,
  FaberLoomMcpProbeResult, FaberLoomMcpProbeTool, FaberLoomMcpServerInput, FaberLoomMcpServerRow,
  FaberLoomBackupRow,
  FaberLoomWorkProposal, FaberLoomLinkPreview, FaberLoomMwtStatus, FaberLoomMwtConnectResult, FaberLoomSpaceWorkspace,
  FaberLoomSpaceDetail, RoutineSaveInput, SpaceSaveInput, FaberLoomRoutineStepRow, FaberLoomSpaceMemoryRow,
  FaberLoomSpaceFileContent, FaberLoomSpaceLinkRow, FaberLoomSpaceSessionHit, FaberLoomAgentPermissionChange,
  FaberLoomInboxRow, FaberLoomInboxPage, FaberLoomInboxFailure, FaberLoomEmailDraftRow, FaberLoomSendIntentRow,
  FaberLoomEmailSignatureRow,
  FaberLoomCurationReportRow,
  EmailDraftSaveInput, EmailDraftAiInput, FaberLoomDraftRevisionRow, FaberLoomDraftSpaceSuggestion,
  FaberLoomDraftRestore,
  FaberLoomTaskEntryInput, FaberLoomTaskEntryResult,
  FaberLoomEmailContent, FaberLoomEmailAttachmentContent, FaberLoomEmailImage, FaberLoomEmailChatOptions, FaberLoomEmailChatReply,
  FaberLoomEmailChatUsage, FaberLoomProviderModels,
  FaberLoomRoutineChatMessage, FaberLoomRoutineCreated, FaberLoomEmailFacts, FaberLoomShares, FaberLoomShareRow,
  FaberLoomWorkflowRow, FaberLoomWorkflowDetail, FaberLoomWorkflowRunRow, FaberLoomWorkflowExport, FaberLoomWorkflowLink, FaberLoomSpaceMap,
  FaberLoomJsonValue, FaberLoomShareGrantRow, FaberLoomHealth, FaberLoomWorkflowTemplateRow,
  FaberLoomContextRow, FaberLoomContextVersionRow, FaberLoomContextExportRow, FaberLoomWorkflowVersionRow,
  FaberLoomSharedSessionRow, FaberLoomSharedSessionContentRow,
  FaberLoomWorkflowPendingRow, FaberLoomWorkflowGraph,
  FaberLoomSkillInstallDestination, FaberLoomSkillInstallRow, FaberLoomHarnessReport,
  FaberLoomSpaceTreeEntry,
  FaberLoomBoardIteration, FaberLoomBoardIterationApplyInput, FaberLoomBoardIterationApplyResult,
  FaberLoomBoardIterationCancelInput,
  FaberLoomBoardIterationContext, FaberLoomBoardIterationDifference, FaberLoomBoardIterationDraftRead,
  FaberLoomBoardIterationDraftRow, FaberLoomBoardEditResult,
  FaberLoomBoardIterationExit, FaberLoomBoardIterationPauseInput, FaberLoomBoardIterationRecover,
  FaberLoomBoardIterationResume, FaberLoomBoardTransferredDraft,
  FaberLoomBoardIterationLockInput,
  FaberLoomBoardIterationSaveInput, FaberLoomBoardIterationChoice, FaberLoomBoardCorrectionScope,
  FaberLoomBoardEffectStatus, FaberLoomBoardEffectAlertRow, FaberLoomBoardEffectPolicy,
  FaberLoomBoardExecutionInput, FaberLoomBoardRevertInput, FaberLoomBoardRetryInput,
  FaberLoomBoardReconcileInput, FaberLoomBoardAdminCloseInput, FaberLoomBoardAdminCloseResult,
  FaberLoomBoardEffectOutcome, FaberLoomSignatureRow, SignatureIssueInput,
  FaberLoomBoardView, FaberLoomBoardViewFilters, FaberLoomBoardFieldChange,
  FaberLoomMailboxGroup,
  FaberLoomExperienceAnswer,
  DondeQuedoRow,
  FaberLoomNoticeBanner, FaberLoomReassignMenu,
  ConnectionRegistryEntry, FaberLoomSpaceConnectionRequest, FaberLoomConnectionDecision,
  FaberLoomConnectionVersion, ProvenanceRecord, InheritanceRecord, CatalogItem, CatalogResourceInput,
} from '@deepseek-ai/dsh-faberloom-view/types'
import { Block, Chip, DataTable, Field, Inspector, SearchBox, SkillTransfer, StateBlock, StatusDot, tableLabels, Toolbar, type Column } from './components.tsx'
import { SpaceConnectionsSection } from './space-connections.tsx'
import { isDesktopApplication } from './desktop-app.ts'
import { draftAccountOf } from './drafts.ts'
import { HarnessInstallWizard } from './harness-install.tsx'
import { defaultConfigFor, edgeLine, kindIsTrigger, layoutNodes, NODE_HEIGHT, NODE_WIDTH, statusTone } from './workflow-logic.ts'
import { uniqueSpaces } from './space-options.ts'
import { evidenceText } from './evidence.ts'
import { dayOf as mesaDayOf } from './mesa-date.ts'
import type { createWorkspaceStore } from './store.ts'
import type { FaberloomKey } from './locales.ts'
import {
  bearerCredential, isHttpUrl, MCP_ROW_PREFIX, MCP_TOOL_LIST_LIMIT, mcpDraftProblem, mcpServerId, mcpToolLabel,
  mcpToolSummary,
  type ConnectionRow,
} from './connections.ts'
import styles from './faberloom.module.css'

/** One Remote result, as the generated client returns it. */
type Result<T> = { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } }

/**
 * Adopt a local folder as a root Space, the gesture both file panels offer. * @param pickFolder - native folder picker.
 * @param createSpaceFromFolder - creates the Space and its Workspace.
 * @param untitled - fallback title when the path has no last segment.
 * @param setMessage - surfaces the failure in the panel.
 * @returns the click handler.
 */
function adoptFolderAsSpace(
  pickFolder: () => Promise<string | null>,
  createSpaceFromFolder: (title: string, path: string, parentId: string | null) => Promise<Result<FaberLoomOverview>>,
  untitled: string,
  setMessage: (message: string | null) => void,
): () => void {
  return () => {
    setMessage(null)
    void pickFolder().then(async (path) => {
      if (path === null) return
      const name = path.split(/[\\/]/u).filter(part => part.length > 0).pop() ?? untitled
      const result = await createSpaceFromFolder(name, path, null)
      if (!result.ok) setMessage(result.error.message)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }
}

/**
 * The version one approval names, captured when its panel opens (G9). The
 * approval never reads the item live, so a newer version under the panel cannot
 * be approved by accident.
 */
interface Acceptance {
  /** Board item the acceptance belongs to. */
  readonly itemId: string
  /** Artifact version the approval names. */
  readonly version: number
  /** Artifact hash that version carries. */
  readonly hash: string
  /** Row version the command expects. */
  readonly rowVersion: number
  /** True when the panel committed the pending edits before it opened. */
  readonly saved: boolean
}

/** Model providers an agent may use, each with its own API key. */
const MODEL_PROVIDERS = ['anthropic', 'openai', 'kimi', 'deepseek'] as const

/** The business face every panel shares: reads, writes, and the lazy detail reads. */
/** One email handed to the native conversation. */
export interface MailChatInput {
  /** Message UID the session starts from. */
  readonly uid: string
  /** Subject line. */
  readonly subject: string | null
  /** Sender line. */
  readonly from: string | null
  /** Plain body, used by the card's download action. */
  readonly body: string
  /** Attachment names, when they are already loaded. */
  readonly attachments: readonly string[]
  /** Matching Space, so the session is born in its workspace. */
  readonly spaceId: string | null
  /** Matching Space title. */
  readonly spaceTitle: string | null
}

/** What the floating card shows for one open mail. */
export interface MailSuggestionPayload {
  /** Message UID. */
  readonly uid: string
  /** Subject line. */
  readonly subject: string | null
  /** Sender line. */
  readonly from: string | null
  /** Plain body, for the download action. */
  readonly body: string
  /** Attachment names. */
  readonly attachments: readonly string[]
  /** Matching Space id, or null when none was found. */
  readonly spaceId: string | null
  /** Matching Space title, or the proposed title for a new Space. */
  readonly spaceName: string | null
}

/** What the floating card shows for one open draft. */
export interface DraftSuggestionPayload {
  /** Draft the card links to a Space. */
  readonly kind: 'draft'
  /** Draft identity; the card reads its current revision before writing. */
  readonly draftId: string
  /** Space recommendation the Host produced for this draft. */
  readonly suggestion: FaberLoomDraftSpaceSuggestion
}

export interface FaberloomPanelInjected {
  /** Re-read the workspace overview. */
  load: () => void
  /** Open the Mesa de trabajo panel. */
  openBoard?: () => void
  /** Open the Memoria panel. */
  openMemory?: () => void
  /** Open the Conexiones panel. */
  openConnections?: () => void
  /** Open the Correo panel. */
  openEmail?: () => void
  /** Open the Files panel, which owns the whole document tree. */
  openFiles?: () => void
  /** Open one Work Flow in the Workflows panel, on the Space it belongs to. */
  openWorkflow: (workflowId: string, spaceId: string | null) => void
  /** Leave the panel and open the harness conversation (its composer). */
  startConversation: () => void
  /** Open the native agent session seeded with one email. */
  openMailChat: (input: MailChatInput) => void
  /** Save the visible draft, then open its durable agent conversation with a localized title. */
  openDraftChat: (
    draftId: string,
    sessionTitle: string,
    options?: { float?: boolean; prompt?: string },
  ) => Promise<boolean>
  /** Read one draft's durable revisions without attachment bytes. */
  draftSessionHistory: (draftId: string) => Promise<Result<readonly FaberLoomDraftRevisionRow[]>>
  /** Restore one numbered revision only over the exact state open in the editor. */
  draftRestore: (draftId: string, revision: number, expectedRevision: string) => Promise<Result<FaberLoomDraftRestore>>
  /** Attach the open mail (and its session) to a Space, then show that chat. */
  attachMailSuggestion: (input: MailSuggestionPayload) => void
  /** Open one task from a mail, an item or notice, or from zero (O5-04). */
  openTaskEntry: (input: FaberLoomTaskEntryInput) => Promise<Result<FaberLoomTaskEntryResult>>
  /** Create a space (root or sub-space) in charge of an optional agent, and refresh. */
  createSpace: (title: string, agentId: string | null, parentId: string | null, inheritContext: boolean) => void
  /** Adopt an existing folder as a new space (or sub-space) and refresh. */
  createSpaceFromFolder: (title: string, path: string, parentId: string | null) => Promise<Result<FaberLoomOverview>>
  /** Remove one space, its Workspace, and its conversation area. */
  deleteSpace: (id: string) => void
  /** Open the space's Workspace in the sidebar conversation area. */
  goToWorkspace: (spaceId: string) => void
  /** Adopt an existing folder as this space's Workspace, chosen with the directory picker. */
  adoptSpaceWorkspace: (spaceId: string) => void
  /** Write this space's context export into its folder. */
  exportContextToFolder: (spaceId: string) => Promise<Result<{ path: string; bytes: number }>>
  /** Rename one space and refresh. */
  renameSpace: (id: string, title: string) => void
  /** Create an agent with its initial configuration, and refresh. */
  createAgent: (input: {
    readonly name: string
    readonly responsibility: string
    readonly provider: string | null
    readonly model: string | null
    readonly apiKey: string
    readonly webAccess: boolean
    readonly mwtMcp: boolean
    readonly sicopMcp: boolean
    readonly mailConnectionIds: readonly string[]
    readonly subagentIds: readonly string[]
  }) => void
  /** Deactivate one agent and refresh. */
  deactivateAgent: (id: string) => void
  /** Remove one agent from the catalog permanently. */
  purgeAgent: (id: string) => void
  /** Approve or reject the current board revision, with an optional review note. */
  /** Reopen one reviewed board item for correction. */
  reopenBoardItem: (id: string) => Promise<Result<FaberLoomOverview>>
  /** Submit a prepared result as a new revision awaiting review. */
  submitBoardRevision: (id: string, input: { summary: string; evidence: readonly string[] }) => Promise<Result<FaberLoomOverview>>
  /** Move a board item into an exception state: request_data, fail, or complete. */
  boardException: (id: string, action: 'request_data' | 'fail' | 'complete') => Promise<Result<FaberLoomOverview>>
  /** Set or correct the human severity. */
  boardSetSeverity: (id: string, severity: string, rowVersion: number, source?: 'RULE' | 'LLM' | 'HUMAN', confidence?: number | null) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Save or remove the person's priority adjustment; the system value is never edited. */
  boardSetPriorityAdjustment: (
    id: string, value: number | null, reason: string | null, rowVersion: number,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Read what changed since the owner's previous visit without recording a new one. */
  boardLastVisit: () => Promise<Result<FaberLoomSinceLastVisit>>
  /** Record the current Mesa as the owner's visit. */
  boardMarkVisit: () => Promise<Result<FaberLoomSinceLastVisit>>
  /** Open one of the three visit lists, already scoped to the reader's Spaces. */
  boardVisitList: (kind: 'new' | 'resolved' | 'priority') => Promise<Result<readonly FaberLoomBoardRow[]>>
  /** Read the archived items this reader can reopen (F08). */
  boardArchivedItems: () => Promise<Result<readonly FaberLoomBoardRow[]>>
  /** Put one archived item back on the Mesa. */
  boardRestoreItem: (itemId: string) => Promise<Result<readonly FaberLoomBoardRow[]>>
  /** Assign the catalog agent responsible for one item. */
  boardAssignAgent: (
    id: string,
    agentId: string | null,
    rowVersion: number,
    remember?: boolean,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Read the owner's open notice banners, one line each (V3_09). */
  noticeBanners: () => Promise<Result<readonly FaberLoomNoticeBanner[]>>
  /** Read the flat two-gesture reassign menu of one item (B11). */
  boardReassignMenu: (id: string) => Promise<Result<FaberLoomReassignMenu>>
  /** Reassign one item's agent, once per version, without touching the definition. */
  boardReassignTaskAgent: (
    id: string,
    agentId: string,
    rowVersion: number,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Save or remove the person's reminder; green only with the version it returns (F05). */
  boardSetReminder: (
    itemId: string,
    at: string | null,
    expectedVersion: number,
  ) => Promise<Result<FaberLoomBoardReminder>>
  /** Read the orders without a Space and the Spaces the reader may assign (F18). */
  boardSpaceLessRows: () => Promise<Result<FaberLoomSpaceLessProjection>>
  /** Apply one Space per row and answer with one result per requested row (F18). */
  boardAssignWorkspaceBatch: (
    rows: readonly FaberLoomSpaceBatchRequest[],
  ) => Promise<Result<FaberLoomSpaceBatchResult>>
  /** Read the together-review model for the selected items (F09). */
  boardReviewTogether: (ids: readonly string[]) => Promise<Result<FaberLoomReviewProjection>>
  /** Approve or skip one reviewed row; no input decides several (F09). */
  boardDecideReviewRow: (
    id: string,
    input: { decision: 'approve' | 'skip'; confirmWarning?: boolean; reason?: string },
  ) => Promise<Result<FaberLoomReviewDecision>>
  /** Move the reader to the panel a notice names; the notice itself never acts. */
  openSurface?: (surface: 'board' | 'routines' | 'spaces' | 'connections') => void
  /** Resolve a stored document key into a temporary URL. */
  boardArtifactUrl: (key: string) => Promise<Result<{ url: string } | null>>
  /** Save inline edits as a new version and report a correction that could not be recorded. */
  boardSaveEdits: (
    id: string,
    input: { rowVersion: number; baseVersion: number; changes: Record<string, string | number | boolean | null> },
  ) => Promise<Result<FaberLoomBoardEditResult>>
  /** Approve the exact version and hash. */
  boardApprove: (
    id: string,
    input: {
      rowVersion: number
      artifactVersion: number
      artifactHash: string
      expectedFingerprint?: string
      confirmations?: readonly string[]
    },
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Save edits and approve the resulting version atomically. */
  boardApproveWithEdits: (
    id: string,
    input: {
      rowVersion: number
      baseVersion: number
      artifactVersion: number
      artifactHash: string
      changes: Record<string, string | number | boolean | null>
      confirmations?: readonly string[]
    },
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Discard with a closed-list reason. */
  boardDiscard: (
    id: string,
    input: { rowVersion: number; reason: string; note?: string },
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Adopt or keep the pending candidate. */
  boardResolveCandidate: (
    id: string,
    candidateId: string,
    candidateHash: string,
    decision: 'adopt' | 'keep',
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Assign a space to an item. */
  boardAssignWorkspace: (id: string, workspaceId: string) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Read the audit history. */
  boardEvents: (id: string) => Promise<Result<readonly { command: string; at: string; reason: string | null }[]>>
  /** Read the caller's inline draft. */
  boardGetDraft: (id: string) => Promise<Result<FaberLoomBoardDraftRow | null>>
  /** Save one inline draft write. */
  boardSaveDraft: (
    id: string,
    input: { baseVersion: number; revision: number; writerSession: string; changes: Record<string, string | number | boolean | null> },
  ) => Promise<Result<FaberLoomBoardDraftRow>>
  /** Take the writer seat for this tab. */
  boardTakeDraft: (id: string, writerSession: string) => Promise<Result<FaberLoomBoardDraftRow>>
  /** Discard the caller's draft. */
  boardDiscardDraft: (id: string) => Promise<Result<void>>
  /** Clear staleness after checking the changed condition. */
  boardRevalidate: (id: string, changed: boolean) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Read one item's iteration attempt, already filtered by the host. */
  boardIteration: (id: string) => Promise<Result<FaberLoomBoardIteration | undefined>>
  /**
   * Read the pinned chat context, minimised to the item and capped by the
   * provider's data-class ceiling. The panel names no provider, so the host
   * assumes the deployment's default (§8.5, W-48).
   */
  boardIterationContext: (id: string) => Promise<Result<FaberLoomBoardIterationContext | undefined>>
  /** Start an attempt over the version the panel shows. */
  boardIterationStart: (id: string, baseVersion: number, actorSession: string) => Promise<Result<FaberLoomBoardIteration>>
  /** Store one write of the attempt's working draft. */
  boardIterationSaveDraft: (
    id: string,
    input: FaberLoomBoardIterationSaveInput,
  ) => Promise<Result<FaberLoomBoardIterationDraftRow>>
  /** Apply the attempt with the scope its correction teaches. */
  boardIterationApply: (
    id: string,
    input: FaberLoomBoardIterationApplyInput,
  ) => Promise<Result<FaberLoomBoardIterationApplyResult>>
  /** Extend the live attempt's lock while this tab works it. */
  boardIterationRenew: (
    id: string,
    input: FaberLoomBoardIterationLockInput,
  ) => Promise<Result<FaberLoomBoardIteration>>
  /** Save and exit, carry to SpaceLoom, or return without resolving. */
  boardIterationPause: (
    id: string,
    input: FaberLoomBoardIterationPauseInput,
  ) => Promise<Result<FaberLoomBoardIteration>>
  /** Discard the attempt's work; the version does not change. */
  boardIterationCancel: (
    id: string,
    input: FaberLoomBoardIterationCancelInput,
  ) => Promise<Result<FaberLoomBoardIteration>>
  /** Reopen the retained draft, or receive its differences when stale. */
  boardIterationResume: (id: string, baseVersion: number, actorSession: string) => Promise<Result<FaberLoomBoardIterationResume>>
  /** Recover a transferred draft as the live attempt's draft, or receive its differences when stale. */
  boardIterationRecover: (
    id: string,
    draftKey: string,
    actorSession: string,
  ) => Promise<Result<FaberLoomBoardIterationRecover>>
  /** Read the retained draft and, when stale, where it disagrees. */
  boardIterationDraft: (id: string, iterationId?: string) => Promise<Result<FaberLoomBoardIterationDraftRead>>
  /** Approve the exact artifact and accept one execution for it. */
  boardApproveWithExecution: (
    id: string,
    input: FaberLoomBoardExecutionInput,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Read one item's external effect, or null when it authorized none. */
  boardEffectStatus: (id: string) => Promise<Result<FaberLoomBoardEffectStatus | null>>
  /** Read the tenant's visible effect alerts, newest first. */
  boardEffectAlerts: () => Promise<Result<readonly FaberLoomBoardEffectAlertRow[]>>
  /** Read the action types an acceptance may name and their reversal windows. */
  boardEffectPolicy: () => Promise<Result<FaberLoomBoardEffectPolicy>>
  /** Revert a delegated execution inside its window. */
  boardEffectRevert: (
    id: string,
    input: FaberLoomBoardRevertInput,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Retry a failed execution with its original identity. */
  boardEffectRetry: (
    id: string,
    input: FaberLoomBoardRetryInput,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Record what the destination reported about a dispatched effect. */
  boardEffectReconcile: (
    id: string,
    input: FaberLoomBoardReconcileInput,
  ) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Ask the destination what became of a dispatched effect. */
  boardEffectProbe: (id: string, input: FaberLoomBoardRetryInput) => Promise<Result<FaberLoomBoardEffectStatus | null>>
  /** Close an item administratively, leaving its reconciliation open. */
  boardEffectAdminClose: (id: string, input: FaberLoomBoardAdminCloseInput) => Promise<Result<FaberLoomBoardAdminCloseResult>>
  /** List every protected action type and the signature state that covers it. */
  boardSignatures: () => Promise<Result<readonly FaberLoomSignatureRow[]>>
  /** Read the signature state covering one action type. */
  boardSignatureStatus: (actionType: string) => Promise<Result<FaberLoomSignatureRow>>
  /** Issue one CEO signature for the acting identity's tenant. */
  boardSignatureIssue: (input: SignatureIssueInput) => Promise<Result<readonly FaberLoomSignatureRow[]>>
  /** Revoke one CEO signature. */
  boardSignatureRevoke: (signatureId: string) => Promise<Result<readonly FaberLoomSignatureRow[]>>
  /** Create a draft routine, optionally scoped to a Space. */
  createRoutine: (name: string, spaceId: string | null, source?: string) => void
  /** Activate or pause one routine. */
  setRoutineActive: (id: string, active: boolean) => Promise<Result<FaberLoomOverview>>
  /** Remember one statement, attached to a space or to no space. */
  remember: (text: string, spaceId: string | null) => void
  /** Read the space-scoped memory, resolved for one space when given. */
  spaceMemory: (spaceId?: string) => Promise<Result<readonly FaberLoomSpaceMemoryRow[]>>
  /** Delete one space-memory entry and return the refreshed list. */
  deleteSpaceMemory: (id: string) => Promise<Result<readonly FaberLoomSpaceMemoryRow[]>>
  /** Set who may see one memory entry (owner only). */
  setMemoryVisibility: (id: string, visibility: string) => Promise<Result<readonly FaberLoomSpaceMemoryRow[]>>
  /** Set who may see one work flow (owner only). */
  setWorkflowVisibility: (id: string, visibility: string) => Promise<Result<readonly FaberLoomWorkflowRow[]>>
  /** Set who may see one routine (owner only). */
  setRoutineVisibility: (id: string, visibility: string) => void
  /** Read one agent's full editable configuration. */
  agentDetail: (id: string) => Promise<Result<FaberLoomAgentDetail | undefined>>
  /** List the model pool the panels assign from. */
  models: () => Promise<Result<readonly FaberLoomModelRow[]>>
  /** Live provider/model catalog so the panels offer what this deployment can run. */
  modelCatalog: () => Promise<Result<FaberLoomModelCatalog>>
  /** Ask the recommender which model suits one agent. */
  recommendModel: (agentId: string) => Promise<Result<FaberLoomModelRecommendation | undefined>>
  /** List the owner's versioned teachings, optionally filtered by space, agent, or task. */
  teachings: (spaceId?: string, agentId?: string, task?: string) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Record one teaching from a correction or a direct instruction. */
  saveTeaching: (input: TeachingSaveInput) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Approve one exact proposal version; the person read it before approving. */
  activateTeaching: (id: string, proposalVersion: number) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Read proposals waiting, active lessons, revocations, and failed captures. */
  teachingHealth: () => Promise<Result<FaberLoomTeachingHealthRow>>
  /** Edit one teaching, producing a new version. */
  editTeaching: (id: string, text: string, reason: string) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Revoke one teaching. */
  revokeTeaching: (id: string) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Discard one teaching without approving it. */
  discardTeaching: (id: string, reason: string) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Merge several active teachings into one version. */
  mergeTeachings: (ids: readonly string[], text: string, reason: string) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Curation numbers with independent denominators. */
  curationReport: () => Promise<Result<FaberLoomCurationReportRow>>
  /** Expediente write proposals of one board item. */
  mwtWrites: (itemId?: string) => Promise<Result<readonly MwtProposalRow[]>>
  /** Record the owner's per-operation authorization for one proposal. */
  mwtAuthorizeWrite: (id: string, scope: string) => Promise<Result<MwtAuthorizationRow>>
  /** Execute one authorized proposal revision. */
  mwtExecuteWrite: (id: string, authorizationId: string) => Promise<Result<MwtProposalRow>>
  /** Settle a write whose answer was lost. */
  mwtReconcileWrite: (id: string, resolution: 'written' | 'not-written', ref?: string) => Promise<Result<MwtProposalRow>>
  /** Read the owner's contextual performance evidence. */
  performance: (agentId?: string, task?: string) => Promise<Result<FaberLoomPerformanceRow>>
  /** Read the owner's recorded spend, grouped by model, agent, and task. */
  costs: (agentId?: string, task?: string) => Promise<Result<FaberLoomCostSummary>>
  /** List the owner's autonomy grants. */
  grants: () => Promise<Result<readonly FaberLoomGrantRow[]>>
  /** Grant one action. */
  grant: (input: GrantSaveInput) => Promise<Result<readonly FaberLoomGrantRow[]>>
  /** Revoke one grant. */
  revokeGrant: (id: string) => Promise<Result<readonly FaberLoomGrantRow[]>>
  /** Read the owner's MWT.ONE access: identity, company, and connected MCP servers. */
  mwtStatus: () => Promise<Result<FaberLoomMwtStatus>>
  /** Sign in to MWT.ONE and mount the MCP servers the console issues for this account. */
  mwtConnect: (usuario: string, password: string) => Promise<Result<FaberLoomMwtConnectResult>>
  /** Remove the MWT.ONE MCP servers this installation mounted. */
  mwtDisconnect: () => Promise<Result<number>>
  /** Read SICOP's configured endpoint without probing it. */
  sicopStatus: () => Promise<Result<FaberLoomSicopStatus>>
  /** Probe SICOP independently of the model provider. */
  probeSicop: () => Promise<Result<FaberLoomSicopStatus>>
  /** List the MCP client tokens. */
  mcpTokens: () => Promise<Result<readonly FaberLoomMcpTokenRow[]>>
  /** List the tools a token may be scoped to. */
  mcpTools: () => Promise<Result<readonly string[]>>
  /** List the pending OAuth authorizations. */
  mcpAuthorizations: () => Promise<Result<readonly FaberLoomMcpAuthorizationRow[]>>
  /** Approve or deny one pending OAuth authorization. */
  mcpAuthorizationDecide: (id: string, decision: 'approve' | 'deny') => Promise<Result<readonly FaberLoomMcpAuthorizationRow[]>>
  /** Mint one MCP client token; the secret is returned once. */
  mintMcpToken: (input: McpTokenInput) => Promise<Result<McpTokenMintResult>>
  /** Revoke one MCP client token by fingerprint. */
  revokeMcpToken: (id: string) => Promise<Result<readonly FaberLoomMcpTokenRow[]>>
  /** Save one agent's editable configuration. */
  saveAgent: (id: string, input: AgentSaveInput) => Promise<Result<FaberLoomOverview>>
  /** Share one managed agent with named emails, the whole company, or both. */
  shareAgent: (id: string, emails: readonly string[], allUsers: boolean) => Promise<Result<FaberLoomShares>>
  /** Share one uploaded skill with named emails, the whole company, or both. */
  shareSkill: (name: string, emails: readonly string[], allUsers: boolean) => Promise<Result<FaberLoomShares>>
  /** List what the owner shares and what others share with them. */
  shares: () => Promise<Result<FaberLoomShares>>
  /** Stop sharing one published resource. */
  unshareShare: (id: string) => Promise<Result<FaberLoomShares>>
  /** List the skills available to this owner. */
  skills: () => Promise<Result<readonly FaberLoomSkillRow[]>>
  /** Read a space's whole folder once, for search and session grouping. */
  spaceTree: (spaceId: string) => Promise<Result<{ root: string; entries: readonly FaberLoomSpaceTreeEntry[] }>>
  /** Rename one entry of a space's folder. */
  renameSpaceEntry: (spaceId: string, path: string, name: string) => Promise<Result<void>>
  /** Delete one or more entries of a space's folder. */
  deleteSpaceEntries: (spaceId: string, paths: readonly string[]) => Promise<Result<{ deleted: number }>>
  /** Move documents into the Space's recoverable archive. */
  archiveSpaceEntries: (spaceId: string, paths: readonly string[]) => Promise<Result<{ archiveId: string; archived: readonly string[] }>>
  /** Restore one archived batch. */
  restoreSpaceEntries: (spaceId: string, archiveId: string, paths: readonly string[]) => Promise<Result<{ restored: readonly string[] }>>
  /** Move one entry of a space's folder into another space or subfolder. */
  moveSpaceEntry: (spaceId: string, path: string, targetSpaceId: string, targetDir?: string) => Promise<Result<{ movedTo: string }>>
  /** Open the floating chat anchored to a space, optionally over one selected file. */
  openSpaceChat: (spaceId: string, path: string | null, seed: string) => void
  /** Open one file of a space's area with the operating system's application. */
  openSpaceFile: (spaceId: string, path: string) => Promise<Result<{ opened: boolean }>>
  /** Read one file of a space's area for the tablero's in-app viewer. */
  readSpaceFile: (spaceId: string, path: string) => Promise<Result<FaberLoomSpaceFileContent>>
  /** Declare one agent's permission in a Space; `propone` pauses the Space's routines. */
  setAgentPermission: (spaceId: string, agentId: string, level: string) => Promise<Result<FaberLoomAgentPermissionChange>>
  /** List the Spaces linked to one Space. */
  spaceLinks: (spaceId: string) => Promise<Result<readonly FaberLoomSpaceLinkRow[]>>
  /** Connect another Space to this one. */
  linkSpace: (spaceId: string, otherSpaceId: string) => Promise<Result<readonly FaberLoomSpaceLinkRow[]>>
  /** Disconnect another Space from this one. */
  unlinkSpace: (spaceId: string, otherSpaceId: string) => Promise<Result<readonly FaberLoomSpaceLinkRow[]>>
  /** Find a chat Session of these Spaces by text written in it. */
  searchSpaceSessions: (spaceIds: readonly string[], query: string, limit?: number) => Promise<Result<readonly FaberLoomSpaceSessionHit[]>>
  /** Add or replace one uploaded skill. */
  saveSkill: (name: string, markdown: string) => Promise<Result<readonly FaberLoomSkillRow[]>>
  /** Read the full Markdown of one skill for editing. */
  skillMarkdown: (name: string) => Promise<Result<string>>
  /** Remove one uploaded skill. */
  removeSkill: (name: string) => Promise<Result<readonly FaberLoomSkillRow[]>>
  /** List this identity's recorded skill installs. */
  skillInstalls: () => Promise<Result<readonly FaberLoomSkillInstallRow[]>>
  /** Install one harness (a folder or a `.zip`) into the user's own Harness home. */
  installHarness: (
    source: string,
    replace: boolean,
  ) => Promise<Result<FaberLoomHarnessReport>>
  /** Remove one recorded skill install. */
  uninstallSkill: (
    name: string,
    destination: FaberLoomSkillInstallDestination,
  ) => Promise<Result<readonly FaberLoomSkillInstallRow[]>>
  /** Open the directory picker for one harness folder. */
  pickFolder: () => Promise<string | null>
  /** Open the file picker for one harness archive. */
  pickArchive: () => Promise<string | null>
  /** List the owner's own connections (IMAP, SMTP, backup). */
  connections: () => Promise<Result<readonly FaberLoomConnection[]>>
  /** Create or replace one connection. */
  saveConnection: (input: { id?: string; kind: 'imap' | 'smtp' | 'backup'; label: string; host?: string; port?: number; secure?: boolean; starttls?: boolean; primary?: boolean; username?: string; secret?: string; destination?: string; retentionDays?: number }) => Promise<Result<readonly FaberLoomConnection[]>>
  /** Remove one connection. */
  removeConnection: (id: string) => Promise<Result<readonly FaberLoomConnection[]>>
  /** Check one connection for real. */
  probeConnection: (id: string) => Promise<Result<{ ok: boolean; detail: string }>>
  /** Cross-Space connections: request, decide, revoke, versions, and provenance. */
  spaceConnections: {
    /** List every registered connection with its state at this instant. */
    list: () => Promise<Result<readonly ConnectionRegistryEntry[]>>
    /** The origin's discoverable catalog. */
    catalog: () => Promise<Result<{ readonly items: readonly CatalogItem[]; readonly total: number }>>
    /** Register or replace one exportable resource. */
    register: (input: CatalogResourceInput) => Promise<Result<CatalogResourceInput>>
    /** Open one request; the server mints its id and fixes the requester. */
    request: (input: FaberLoomSpaceConnectionRequest) => Promise<Result<ConnectionRegistryEntry>>
    /** Approve, reduce, or reject one request. */
    decide: (id: string, decision: FaberLoomConnectionDecision) => Promise<Result<ConnectionRegistryEntry>>
    /** Revoke one connection. */
    revoke: (id: string) => Promise<Result<ConnectionRegistryEntry>>
    /** List every stored revision of one connection. */
    history: (id: string) => Promise<Result<readonly ConnectionRegistryEntry[]>>
    /** Read one revision plus the current row. */
    version: (id: string, revision: number) => Promise<Result<FaberLoomConnectionVersion>>
    /** The exact fingerprint of one stored scope. */
    fingerprint: (id: string) => Promise<Result<string>>
    /** The provenance receipts of one case. */
    provenance: (caseId: string) => Promise<Result<readonly ProvenanceRecord[]>>
    /** The inheritance rows of one owner, optionally for one Space. */
    inheritances: (spaceId?: string) => Promise<Result<readonly InheritanceRecord[]>>
    /** Compute the fingerprint an inheritance approver must present. */
    inheritanceFingerprint: (id: string) => Promise<Result<{ readonly fingerprint: string; readonly entry: InheritanceRecord }>>
    /** Approve one inheritance with the exact revision and fingerprint seen. */
    decideInheritance: (id: string, expectedRevision: number, expectedFingerprint: string) => Promise<Result<InheritanceRecord>>
    /** Revoke one inheritance. */
    revokeInheritance: (id: string) => Promise<Result<InheritanceRecord>>
  }
  /** List the owner's installed MCP servers, for the merged connections table. */
  mcpServers: () => Promise<Result<readonly FaberLoomMcpServerRow[]>>
  /** Install or replace one MCP server; every credential value goes to the secure store. */
  saveMcpServer: (input: FaberLoomMcpServerInput) => Promise<Result<readonly FaberLoomMcpServerRow[]>>
  /** Remove one MCP server by its name. */
  removeMcpServer: (name: string) => Promise<Result<readonly FaberLoomMcpServerRow[]>>
  /** Test one candidate MCP server and report the tools it registered. */
  probeMcpServer: (input: FaberLoomMcpServerInput) => Promise<Result<FaberLoomMcpProbeResult>>
  /** List one page of a mailbox: position, folder, criterion and query. */
  emailInbox: (
    limit?: number, page?: number, connectionId?: string | null, mailbox?: string, filter?: string, query?: string,
  ) => Promise<Result<FaberLoomInboxPage>>
  /** The mailboxes of every IMAP account, for the folder rail. */
  emailFolders: () => Promise<Result<readonly FaberLoomMailboxGroup[]>>
  /** Read one mailbox message, read-only: text, HTML, and attachments. */
  emailRead: (uid: string, mailbox?: string) => Promise<Result<FaberLoomEmailContent>>
  /** Mark one mailbox message read or unread. */
  emailMarkSeen: (uid: string, seen?: boolean, mailbox?: string) => Promise<Result<boolean>>
  /** Move one mailbox message to the Trash mailbox. */
  emailTrash: (uid: string, sender?: string, subject?: string, mailbox?: string) => Promise<Result<{ movedTo: string }>>
  /** Move one mailbox message to another folder of the same account. */
  emailMove: (uid: string, destination: string, mailbox?: string) => Promise<Result<{ movedTo: string }>>
  /** Restore one message from Trash back to the inbox. */
  emailRestore: (uid: string, mailbox?: string) => Promise<Result<{ movedTo: string }>>
  /** Read one attachment's bytes for download. */
  emailAttachment: (uid: string, index: number) => Promise<Result<FaberLoomEmailAttachmentContent | undefined>>
  /** Fetch one remote image of a message body through the Host, so the frame never asks the sender. */
  emailImage: (source: string) => Promise<Result<FaberLoomEmailImage>>
  /** Save one mailbox attachment into a space's folder as a real file. */
  saveAttachmentToSpace: (
    spaceId: string,
    uid: string,
    name: string,
  ) => Promise<Result<{ files: readonly { name: string; path: string; bytes: number }[] }>>
  /** Prepare a draft that carries one file from a space's folder. */
  sendSpaceFileByEmail: (
    spaceId: string,
    path: string,
    to: string,
    subject: string,
    text: string,
  ) => Promise<Result<FaberLoomEmailDraftRow>>
  /** Turn one email into a Space with its Workspace, memory, and files. */
  spaceFromEmail: (uid: string, name: string, agentId: string | null, from: string | null, spaceId?: string) => void
  /** Answer one message in the routine-designer chat. */
  routineChat: (
    uid: string, messages: readonly FaberLoomRoutineChatMessage[], subject: string | null, from: string | null,
  ) => Promise<Result<string>>
  /** Answer one question about the open mail in the floating assistant. */
  emailChat: (
    uid: string,
    messages: readonly FaberLoomRoutineChatMessage[],
    subject: string | null,
    from: string | null,
    options?: FaberLoomEmailChatOptions,
  ) => Promise<Result<FaberLoomEmailChatReply>>
  /** Create a routine from a described workflow. */
  routineFromEmail: (
    uid: string, name: string, instruction: string, subject: string | null, from: string | null,
  ) => Promise<Result<FaberLoomRoutineCreated>>
  /** Jump to the Routines panel. */
  openRoutines: () => void
  /** Read the E1 control inventory behind «¿Dónde quedó?». */
  whereItWent: () => Promise<Result<readonly DondeQuedoRow[]>>
  /** Extract expediente facts from one email into Space memory. */
  learnFromEmail: (uid: string) => Promise<Result<FaberLoomEmailFacts>>
  /** List the email drafts awaiting approval. */
  emailDrafts: () => Promise<Result<readonly FaberLoomEmailDraftRow[]>>
  /** Create or replace one email draft. */
  saveEmailDraft: (input: EmailDraftSaveInput) => Promise<Result<FaberLoomEmailDraftRow>>
  /** Discard one email draft. */
  deleteEmailDraft: (id: string, reason?: string) => Promise<Result<boolean>>
  /** Send one email draft through the owner's SMTP connection. */
  sendEmailDraft: (id: string, seenUpdatedAt: string, seenRevision: string) => Promise<Result<FaberLoomEmailDraftRow>>
  /** Read the send attempts of one draft. */
  emailSendIntents: (draftId?: string) => Promise<Result<readonly FaberLoomSendIntentRow[]>>
  /** Settle an attempt whose transport result was lost. */
  emailResolveSend: (draftId: string, resolution: 'sent' | 'failed') => Promise<Result<FaberLoomSendIntentRow>>
  /** Read the email voice profile captured from sent mail. */
  emailVoice: (spaceId?: string) => Promise<Result<readonly FaberLoomTeachingRow[]>>
  /** Read the signatures, one per outgoing account. */
  emailSignatures: () => Promise<Result<readonly FaberLoomEmailSignatureRow[]>>
  /** Save one account's signature; an empty body deletes it. */
  saveEmailSignature: (
    account: string | null,
    text: string,
    auto: boolean,
    html: string,
  ) => Promise<Result<FaberLoomEmailSignatureRow | null>>
  /** Remove one account's signature. */
  deleteEmailSignature: (account: string | null) => Promise<Result<boolean>>
  /** Draft one email with the model, in the owner's voice, and enqueue it. */
  emailDraftWithAi: (input: EmailDraftAiInput) => Promise<Result<FaberLoomEmailDraftRow>>
  /** List the owner's knowledge backups, newest first. */
  backups: () => Promise<Result<readonly FaberLoomBackupRow[]>>
  /** Capture a new knowledge backup. */
  createBackup: (note?: string) => Promise<Result<readonly FaberLoomBackupRow[]>>
  /** Verify one backup's integrity. */
  verifyBackup: (id: string) => Promise<Result<{ ok: boolean; tables: number; badTables: number }>>
  /** Restore one backup; `dryRun` previews without writing. */
  restoreBackup: (id: string, dryRun: boolean) => Promise<Result<{ dryRun: boolean; tables: number; written: number; skipped: number }>>
  /** Delete one backup record. */
  deleteBackup: (id: string) => Promise<Result<readonly FaberLoomBackupRow[]>>
  /** Build an editable proposal from a fresh request. */
  proposeWork: (text: string) => Promise<Result<FaberLoomWorkProposal>>
  /** Explain what the Space's approved experience supports for one request (O5-05). */
  experienceFor: (spaceId: string, query: string) => Promise<Result<FaberLoomExperienceAnswer>>
  /** Create a specialist from a proposal, preserving its origin. */
  createAgentFromWork: (text: string, name: string, spaceId: string | null) => Promise<Result<FaberLoomOverview>>
  /** Create a routine draft from a proposal. */
  createRoutineFromWork: (text: string, name: string) => Promise<Result<FaberLoomOverview>>
  /** Preview the audience and material before linking work to a space. */
  linkPreview: (spaceId: string) => Promise<Result<FaberLoomLinkPreview>>
  /** Read one space's editable configuration. */
  spaceDetail: (id: string) => Promise<Result<FaberLoomSpaceDetail | undefined>>
  /** Write one space's harness into its folder: its agents, skills, flows, routines, memory, and context. */
  prepareHarness: (
    id: string,
    title: string,
  ) => Promise<Result<{ root: string; written: readonly string[]; pruned: readonly string[] } | null>>
  /** Save one space's editable configuration. */
  saveSpace: (id: string, input: SpaceSaveInput) => Promise<Result<FaberLoomOverview>>
  /** Read a space's conversation area (its workspace, when registered). */
  spaceWorkspace: (id: string) => Promise<Result<FaberLoomSpaceWorkspace>>
  /** Start a new conversation in a space's own area. */
  startSpaceSession: (spaceId: string) => void
  /** Open one chat session (a local or mirrored Session) in the conversation view. */
  openSession: (sessionId: string) => void
  /** Replace the permissions one grantee holds on a Space, keeping it active. */
  setSpacePermissions: (
    id: string,
    email: string,
    permissions: readonly string[],
  ) => Promise<Result<readonly FaberLoomShareGrantRow[]>>
  /** Read one routine's editable definition. */
  routineDetail: (id: string) => Promise<Result<FaberLoomRoutineDetail | undefined>>
  /** Save one routine's editable definition as a draft. */
  saveRoutine: (id: string, input: RoutineSaveInput) => Promise<Result<FaberLoomOverview>>
  /** Read the draft saved over the running version. */
  routineDraft: (id: string) => Promise<Result<RoutineDraftView | undefined>>
  /** Simulate the draft without effects. */
  testRoutineDraft: (id: string) => Promise<Result<RoutineDraftTestView>>
  /** Discard the draft and keep the running version. */
  discardRoutineDraft: (id: string) => Promise<Result<boolean>>
  /** Remove one routine definition. */
  removeRoutine: (id: string) => Promise<Result<FaberLoomOverview>>
  /** Read one board item's review state. */
  boardDetail: (id: string) => Promise<Result<FaberLoomBoardDetail | undefined>>
  /** Read one board item's P13 case frame: six zones, or absent when the item is not the actor's. */
  caseP13: (itemId: string) => Promise<Result<CaseP13Projection | undefined>>
  /** Move the certainty needle, keeping the estimate apart. */
  adjustCaseCertainty: (itemId: string, value: number, reason: string | null) => Promise<Result<FaberLoomCertaintyRow>>
  /** Remove the certainty needle, keeping the estimate. */
  clearCaseCertainty: (itemId: string) => Promise<Result<FaberLoomCertaintyRow>>
  /** Record a correction request over the proposals retained after an incident. */
  requestCorrection: (noticeId: string, reason: string) => Promise<Result<FaberLoomCorrectionRequestResult>>
  /** The saved views of the signed-in owner. */
  boardViews: () => Promise<Result<readonly FaberLoomBoardView[]>>
  /** Route one field instruction against the item's declared fields (§9.7). */
  boardRouteInstruction: (
    id: string,
    text: string,
  ) => Promise<Result<readonly FaberLoomBoardFieldChange[] | null>>
  /** Classify the items that carry no severity. */
  boardClassify: (limit: number) => Promise<Result<{ classified: number; failed: number; remaining: number }>>
  /** Client names from the MWT.ONE catalog, for the account filter. */
  boardAccounts: () => Promise<Result<readonly string[]>>
  /** Save or replace one named view. */
  boardSaveView: (name: string, filters: FaberLoomBoardViewFilters) => Promise<Result<readonly FaberLoomBoardView[]>>
  /** Remove one named view. */
  boardRemoveView: (name: string) => Promise<Result<readonly FaberLoomBoardView[]>>
  /** Permanently remove one board item from the work table. */
  deleteBoardItem: (id: string) => Promise<Result<FaberLoomOverview>>
  /** Link one board task to the routine that runs it, or unlink it with null. */
  setBoardRoutine: (id: string, routineId: string | null) => Promise<Result<FaberLoomOverview>>
  /** Open a chat session seeded with the work-bench task's context and the assigned agent. */
  openTaskChat: (
    kind: string,
    title: string,
    detail: string,
    agentName?: string | null,
    iteration?: FaberLoomBoardIterationContext,
    cwd?: string,
    options?: { readonly float?: boolean; readonly originId?: string },
  ) => void
  /** List one routine's executions. */
  executions: (routineId?: string) => Promise<Result<readonly FaberLoomExecutionRow[]>>
  spaceAutonomy: (spaceId: string) => Promise<Result<readonly FaberLoomAutonomyRow[]>>
  /** Read the measured cost of one Space, routine and version. */
  spaceAutonomyUsage: (spaceId: string, routineId?: string, routineVersion?: number) => Promise<Result<FaberLoomAutonomyUsageRow>>
  /** Start a manual run of one routine. */
  startRoutine: (routineId: string) => Promise<Result<readonly FaberLoomExecutionRow[]>>
  /** Advance the owner's runnable steps. */
  tickRoutine: (routineId: string) => Promise<Result<readonly FaberLoomExecutionRow[]>>
  /** Reconcile one execution's pending effect. */
  reconcileExecution: (id: string) => Promise<Result<readonly FaberLoomExecutionRow[]>>
  /** Cancel one step's recorded effect. */
  cancelExecutionEffect: (id: string, stepId: string) => Promise<Result<readonly FaberLoomExecutionRow[]>>
  /** The Work Flow editor surface: graph CRUD, runs, topology, and export. */
  workflows: {
    overview: () => Promise<Result<readonly FaberLoomWorkflowRow[]>>
    detail: (id: string) => Promise<Result<FaberLoomWorkflowDetail>>
    create: (name: string, spaceId?: string) => Promise<Result<readonly FaberLoomWorkflowRow[]>>
    remove: (id: string) => Promise<Result<readonly FaberLoomWorkflowRow[]>>
    save: (id: string, name: string) => Promise<Result<readonly FaberLoomWorkflowRow[]>>
    addNode: (id: string, kind: string, title: string, configJson: string, nodeId?: string) => Promise<Result<FaberLoomWorkflowDetail>>
    updateNode: (id: string, nodeId: string, title: string, kind: string, configJson: string) => Promise<Result<FaberLoomWorkflowDetail>>
    removeNode: (id: string, nodeId: string) => Promise<Result<FaberLoomWorkflowDetail>>
    connect: (id: string, from: string, to: string, condition?: string) => Promise<Result<FaberLoomWorkflowDetail>>
    disconnect: (id: string, edgeId: string) => Promise<Result<FaberLoomWorkflowDetail>>
    setStatus: (id: string, status: string) => Promise<Result<FaberLoomWorkflowDetail>>
    setConcurrency: (id: string, maxConcurrency: number | null) => Promise<Result<FaberLoomWorkflowDetail>>
    runs: (id: string) => Promise<Result<readonly FaberLoomWorkflowRunRow[]>>
    topology: () => Promise<Result<FaberLoomSpaceMap>>
    links: () => Promise<Result<readonly FaberLoomWorkflowLink[]>>
    shareWorkflow: (
      id: string,
      emails: readonly string[],
      permissions: readonly string[],
    ) => Promise<Result<readonly FaberLoomShareGrantRow[]>>
    shareSpace: (
      id: string,
      emails: readonly string[],
      permissions: readonly string[],
    ) => Promise<Result<readonly FaberLoomShareGrantRow[]>>
    resourceShares: (kind: string, id: string) => Promise<Result<readonly FaberLoomShareGrantRow[]>>
    revokeShareGrant: (grantId: string) => Promise<Result<readonly FaberLoomShareGrantRow[]>>
    health: () => Promise<Result<FaberLoomHealth>>
    exportFlow: (id: string, format: string) => Promise<Result<FaberLoomWorkflowExport>>
    templates: () => Promise<Result<readonly FaberLoomWorkflowTemplateRow[]>>
    createFromTemplate: (templateId: string, name?: string) => Promise<Result<readonly FaberLoomWorkflowRow[]>>
    importFlow: (json: string, name?: string) => Promise<Result<readonly FaberLoomWorkflowRow[]>>
    workflowVersions: (id: string) => Promise<Result<readonly FaberLoomWorkflowVersionRow[]>>
    restoreWorkflow: (id: string, version: number) => Promise<Result<FaberLoomWorkflowDetail>>
  }
  /** The Workspace/Space Context surface. */
  context: {
    entries: () => Promise<Result<readonly FaberLoomContextRow[]>>
    create: (title: string, body: string, spaceId?: string) => Promise<Result<readonly FaberLoomContextRow[]>>
    update: (id: string, title: string, body: string) => Promise<Result<readonly FaberLoomContextRow[]>>
    versions: (id: string) => Promise<Result<readonly FaberLoomContextVersionRow[]>>
    restore: (id: string, version: number) => Promise<Result<readonly FaberLoomContextRow[]>>
    approve: (id: string) => Promise<Result<readonly FaberLoomContextRow[]>>
    reject: (id: string) => Promise<Result<readonly FaberLoomContextRow[]>>
    remove: (id: string) => Promise<Result<readonly FaberLoomContextRow[]>>
    export: (spaceId?: string, format?: string) => Promise<Result<FaberLoomContextExportRow>>
    import: (payload: string) => Promise<Result<readonly FaberLoomContextRow[]>>
    replace: (spaceId: string, entriesJson: string) => Promise<Result<readonly FaberLoomContextRow[]>>
  }
  /** The shared Session catalog surface. */
  sessionsShare: {
    list: (spaceId: string) => Promise<Result<readonly FaberLoomSharedSessionRow[]>>
    content: (spaceId: string, ownerId: string, sessionId: string) => Promise<Result<FaberLoomSharedSessionContentRow>>
    remove: (spaceId: string, ownerId: string, sessionId: string) => Promise<Result<readonly FaberLoomSharedSessionRow[]>>
  }
  /** The approval inbox surface. */
  approvals: {
    contextEntries: () => Promise<Result<readonly FaberLoomContextRow[]>>
    syncContext: () => Promise<Result<readonly FaberLoomContextRow[]>>
    workflowChanges: () => Promise<Result<readonly FaberLoomWorkflowPendingRow[]>>
    acceptWorkflow: (id: string) => Promise<Result<readonly FaberLoomWorkflowPendingRow[]>>
    rejectWorkflow: (id: string) => Promise<Result<readonly FaberLoomWorkflowPendingRow[]>>
  }
}

/** Binds one glyph to the sidebar panellist owner props. */
function panelIcon(Glyph: ComponentType<{ size: number }>) {
  return function FaberloomPanelIcon({ size, active }: PropsRuntime<'sidebar.panellist'>) {
    return (
      <span className={styles.navIcon} data-active={active}>
        <Glyph size={size} />
      </span>
    )
  }
}

/** Component props shared by every module screen. */
/** The saved draft the routines inspector shows over the running version. */
interface RoutineDraftView {
  /** Name the activated version would carry. */
  readonly name: string
  /** Version the running routine had when the draft was saved. */
  readonly baseVersion: number
  /** Hash of the proposed definition. */
  readonly hash: string
  /** What the draft is for. */
  readonly intent: string
  /** Declared trigger kind. */
  readonly triggerKind: string
  /** Declared trigger match, or null. */
  readonly triggerMatch: string | null
  /** Declared steps. */
  readonly steps: readonly FaberLoomRoutineStepRow[]
  /** Expected result. */
  readonly expectedResult: string
  /** Declared permissions. */
  readonly permissions: readonly string[]
  /** Failure policy. */
  readonly failurePolicy: string
}

/** One simulated step. */
interface RoutineDraftStepView {
  /** Step id. */
  readonly stepId: string
  /** `simulated`, `waiting`, or `pending`. */
  readonly status: string
  /** Whether a real run would perform an external effect here. */
  readonly wouldEffect: boolean
}

/** One simulated case and its comparable real run. */
interface RoutineDraftCaseResultView {
  /** What the draft would do. */
  readonly proposed: { readonly status: string; readonly steps: readonly RoutineDraftStepView[] }
  /** Latest comparable real execution, or null. */
  readonly actual: { readonly status: string; readonly routineVersion: number } | null
}

/** The report of one draft test. */
interface RoutineDraftTestView {
  /** Routine tested. */
  readonly routineId: string
  /** Hash of the tested draft. */
  readonly hash: string
  /** One result per case. */
  readonly cases: readonly RoutineDraftCaseResultView[]
}

type ScreenProps = PropsLocale<'faberloom'>
  & PropsRuntime<'main'>
  & PropsStore<ReturnType<typeof createWorkspaceStore>>
  & InjectFace<FaberloomPanelInjected>

/** Runs one lazy read once per mount, surfacing the failure message. */
function useLazy<T>(run: () => Promise<Result<T>>, deps: readonly unknown[]) {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'ready'; value: T } | { kind: 'error'; message: string }>({ kind: 'loading' })
  // The subject the rendered value belongs to: a refresh of the same subject
  // keeps the card on screen instead of flashing the loading block, while a
  // different subject (another item) starts from loading again.
  const settled = useRef<{ readonly key: unknown }>({ key: undefined })
  useEffect(() => {
    let live = true
    const key = deps[0]
    if (settled.current.key !== key) setState({ kind: 'loading' })
    run()
      .then((result) => {
        if (!live) return
        const next = result.ok
          ? { kind: 'ready' as const, value: result.value }
          : { kind: 'error' as const, message: result.error.message }
        settled.current = { key }
        setState(next)
      })
      .catch((error: unknown) => {
        if (!live) return
        settled.current = { key }
        setState({ kind: 'error', message: String(error) })
      })
    return () => { live = false }
  }, deps)
  return state
}

/** Reads the shared overview and triggers the first load when a screen mounts. */
function useOverview(props: ScreenProps) {
  const { useStore, load, usePanelInfo } = props
  const overview = useStore(state => state.overview)
  const status = useStore(state => state.status)
  const error = useStore(state => state.lastError)
  const active = usePanelInfo(info => info.activePanelId !== null)
  useEffect(() => { if (overview === null) load() }, [overview, load])
  // A Workspace added from the sidebar is adopted by the host when the overview
  // is read. Keep the active panel's copy fresh without a full restart.
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => { load() }, 5_000)
    return () => { clearInterval(timer) }
  }, [active, load])
  return { overview, status, error }
}

/** Screen wrapper: keeps the scroll container and the split consistent. */
function Screen({ title, subtitle, trailing, dense, children }: {
  title: string
  subtitle?: string | undefined
  trailing?: ReactNode | undefined
  /** Tighter horizontal padding for screens whose own rail already separates content. */
  dense?: boolean | undefined
  children: ReactNode
}) {
  return (
    <section className={dense === true ? `${styles.screen} ${styles.screenDense}` : styles.screen}>
      <Toolbar title={title} subtitle={subtitle} trailing={trailing} />
      {children}
    </section>
  )
}

/** The Agents/Skills tab switch both screens share, so one sidebar row covers both. */
function AgentsSkillsTabs({ t, active, onSelect }: {
  t: ScreenProps['t']
  active: 'agents' | 'skills'
  onSelect: (tab: 'agents' | 'skills') => void
}) {
  return (
    <span className={styles.tools}>
      <button className={active === 'agents' ? styles.primary : styles.secondary} type="button"
        onClick={() => { onSelect('agents') }}>{t('panel.agents.title')}</button>
      <button className={active === 'skills' ? styles.primary : styles.secondary} type="button"
        onClick={() => { onSelect('skills') }}>{t('panel.skills.title')}</button>
    </span>
  )
}

/** Write feedback line, shared by the editors. */
function Feedback({ t, message }: { t: ScreenProps['t']; message: string | null }) {
  if (message === null) return null
  return <StateBlock kind="error" title={t('state.writeError')} text={serverUnavailable(message) ? t('state.serverUnavailable') : message} />
}

/**
 * Whether a failure means the server did not answer the call: a restarting
 * gateway serves an HTML page where the client expects JSON, and a dropped
 * network rejects the request outright. Neither carries a reason worth showing.
 * @param message - the failure text.
 * @returns true for an unavailable server.
 */
function serverUnavailable(message: string): boolean {
  return /Unexpected token '<'|<!DOCTYPE|is not valid JSON|Failed to fetch|NetworkError|ERR_QUIC_PROTOCOL_ERROR/i.test(message)
}

/** One Espacios row with its computed tree position. */
type SpaceTableRow = FaberLoomOverview['spaces'][number] & {
  readonly depth: number
  readonly childCount: number
  /** Another Space of this owner has the same title, so the folder disambiguates it. */
  readonly duplicateTitle: boolean
}

/** Every descendant id under one space, using the already-built child index. */
function descendantSpaceIds(children: ReadonlyMap<string, readonly string[]>, id: string): Set<string> {
  const out = new Set<string>()
  const walk = (parent: string): void => {
    for (const child of children.get(parent) ?? []) {
      if (out.has(child)) continue
      out.add(child)
      walk(child)
    }
  }
  walk(id)
  return out
}

/**
 * Human-readable folder label for a Space: hides auto-generated `fw_<hex>` ids
 * behind the Space title while preserving explicit paths.
 */
function cleanFolderLabel(folderPath: string, spaceTitle: string): string {
  const tail = folderTail(folderPath)
  const segments = tail.split('/')
  const last = segments[segments.length - 1] ?? ''
  if (/^fw_[0-9a-f]{10,}$/iu.test(last) && spaceTitle.trim().length > 0) {
    const prefix = segments.slice(0, -1).join('/')
    return prefix.length > 0 ? `${prefix}/${spaceTitle.trim()}` : spaceTitle.trim()
  }
  return tail
}

/**
 * Espacios: the list of Spaces. A row does not open a side editor; it opens the
 * Space's own tablero, where its configuration, members, permissions, files,
 * agents, routines, and Mesa work live together.
 */
function spacesScreen() {
  return function FaberloomSpaces(props: ScreenProps) {
    const { t, createSpace, createSpaceFromFolder, pickFolder, openBoard } = props
    const { overview, status, error } = useOverview(props)
    const boardNotice = overview?.boardError == null
      ? null
      : overview.boardError.includes('UNAUTHENTICATED')
        ? t('spaces.sessionExpired')
        : t('spaces.boardUnavailable')
    const [draft, setDraft] = useState('')
    const [agentId, setAgentId] = useState('')
    const [query, setQuery] = useState('')
    const [parentId, setParentId] = useState('')
    const [newInherit, setNewInherit] = useState(true)
    const [creating, setCreating] = useState(false)
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
    const [homeId, setHomeId] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    const agents = useMemo(() => (overview?.agents ?? []).filter(agent => agent.active), [overview])
    const spaceList = useMemo(() => uniqueSpaces(overview?.spaces ?? []), [overview])
    const byId = useMemo(() => new Map(spaceList.map(space => [space.id, space])), [spaceList])
    const children = useMemo(() => {
      const map = new Map<string, string[]>()
      for (const space of spaceList) {
        if (space.parentId === null || !byId.has(space.parentId)) continue
        const list = map.get(space.parentId) ?? []
        list.push(space.id)
        map.set(space.parentId, list)
      }
      return map
    }, [spaceList, byId])
    const rootSpacesCount = useMemo(
      () => spaceList.filter(space => space.parentId === null || !byId.has(space.parentId)).length,
      [spaceList, byId],
    )
    const activeRoutinesCount = useMemo(
      () => (overview?.routines ?? []).filter(routine => routine.status === 'active').length,
      [overview],
    )
    const waitingBoardCount = useMemo(
      () => (overview?.board ?? []).filter(item => item.status === 'waiting_approval' || item.status === 'reopened').length,
      [overview],
    )
    const rows = useMemo(() => {
      const needle = query.trim().toLowerCase()
      const titleCounts = new Map<string, number>()
      for (const space of spaceList) {
        const key = space.title.trim().toLowerCase()
        titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1)
      }
      const keep = new Set<string>()
      if (needle.length > 0) {
        const mark = (id: string): void => {
          if (keep.has(id)) return
          keep.add(id)
          const space = byId.get(id)
          if (space?.parentId !== null && space?.parentId !== undefined) mark(space.parentId)
        }
        for (const space of spaceList) {
          if (!space.title.toLowerCase().includes(needle)) continue
          mark(space.id)
          for (const child of descendantSpaceIds(children, space.id)) keep.add(child)
        }
      }
      const out: SpaceTableRow[] = []
      const visit = (id: string, depth: number): void => {
        const space = byId.get(id)
        if (space === undefined) return
        const childIds = children.get(id) ?? []
        if (needle.length > 0 && !keep.has(id)) return
        out.push({
          ...space,
          depth,
          childCount: childIds.length,
          duplicateTitle: (titleCounts.get(space.title.trim().toLowerCase()) ?? 0) > 1,
        })
        if (needle.length > 0 || expanded.has(id)) {
          for (const child of childIds) visit(child, depth + 1)
        }
      }
      for (const space of spaceList) {
        if (space.parentId === null || !byId.has(space.parentId)) visit(space.id, 0)
      }
      return out
    }, [query, spaceList, byId, children, expanded])

    const columns: readonly Column<SpaceTableRow>[] = [
      {
        key: 'title',
        header: t('col.name'),
        cell: space => (
          <span className={styles.spaceTitle} style={{ paddingLeft: `${space.depth * 20}px` }}>
            {space.childCount === 0
              ? <span className={styles.spaceToggleSpacer} aria-hidden="true" />
              : (
                <button
                  className={styles.spaceToggle}
                  type="button"
                  aria-label={t('spaces.toggleChildren')}
                  aria-expanded={expanded.has(space.id)}
                  onClick={(event) => {
                    event.stopPropagation()
                    setExpanded((current) => {
                      const next = new Set(current)
                      if (next.has(space.id)) next.delete(space.id)
                      else next.add(space.id)
                      return next
                    })
                  }}
                >
                  <IconChevronRightOutline14 className={expanded.has(space.id) ? styles.caretOpen : undefined} />
                </button>
              )}
            {space.depth > 0 && <span className={styles.spaceBranch} aria-hidden="true">·</span>}
            <button className={styles.spaceRowLink} type="button" title={space.folderPath}
              onClick={(event) => { event.stopPropagation(); setHomeId(space.id) }}>{space.title}</button>
            {space.childCount > 0 && (
              <span className={styles.spaceChildBadge} title={`${String(space.childCount)} ${t('spaces.home.subLabel')}`}>
                {space.childCount}
              </span>
            )}
            {space.duplicateTitle && (
              <span className={styles.cellMuted}> · {cleanFolderLabel(space.folderPath, space.title)}</span>
            )}
          </span>
        ),
      },
      {
        key: 'files',
        header: t('spaces.home.files'),
        cell: space => (
          <span className={styles.spaceFolderCell} title={space.folderPath}>
            <span>{cleanFolderLabel(space.folderPath, space.title)}</span>
            <span className={styles.spaceOpenHint} aria-hidden="true">{t('spaces.home.openBoard')} →</span>
          </span>
        ),
      },
    ]

    const create = (): void => {
      setMessage(null)
      const name = draft.trim().length === 0 ? t('spaces.untitled') : draft.trim()
      createSpace(name, agentId.length === 0 ? null : agentId, parentId.length === 0 ? null : parentId, newInherit)
      setDraft('')
      setAgentId('')
      setParentId('')
      setNewInherit(true)
      setCreating(false)
    }

    const createFromFolder = adoptFolderAsSpace(pickFolder, createSpaceFromFolder, t('spaces.untitled'), setMessage)

    if (homeId !== null && byId.has(homeId)) {
      return (
        <SpaceHome
          {...props}
          spaceId={homeId}
          onBack={() => { setHomeId(null) }}
          onOpenSpace={(id) => { setHomeId(id) }}
        />
      )
    }

    return (
      <Screen title={t('panel.spaces.title')} subtitle={t('panel.spaces.intro')}
        trailing={(
          <>
            <SearchBox value={query} onChange={setQuery} placeholder={t('action.search')} label={t('action.search')} />
            <button className={styles.secondary} type="button" onClick={createFromFolder}>{t('spaces.fromFolderNew')}</button>
            <button className={styles.primary} type="button" onClick={() => { setMessage(null); setDraft(''); setParentId(''); setAgentId(''); setNewInherit(true); setCreating(true) }}>{t('spaces.createTitle')}</button>
          </>
        )}>
        <Feedback t={t} message={error ?? message} />
        {boardNotice === null ? null : <StateBlock kind="error" title={t('spaces.boardTitle')} text={boardNotice} />}
        {spaceList.length > 0 && (
          <div className={styles.spacesSummaryStrip}>
            <div className={styles.spacesSummaryCard}>
              <span className={styles.spacesSummaryLabel}>{t('panel.spaces.title')}</span>
              <strong className={styles.spacesSummaryValue}>{spaceList.length}</strong>
              <span className={styles.spacesSummaryMeta}>
                {rootSpacesCount} {t('spaces.home.linksRoot').toLowerCase()} · {spaceList.length - rootSpacesCount} {t('spaces.home.subLabel')}
              </span>
            </div>
            <div className={styles.spacesSummaryCard}>
              <span className={styles.spacesSummaryLabel}>{t('panel.routines.title')}</span>
              <strong className={styles.spacesSummaryValue}>{activeRoutinesCount}</strong>
              <span className={styles.spacesSummaryMeta}>
                {t('spaces.home.active')} · {agents.length} {t('spaces.home.agentsLabel')}
              </span>
            </div>
            <div className={styles.spacesSummaryCard}>
              <span className={styles.spacesSummaryLabel}>{t('nav.board')}</span>
              <strong className={styles.spacesSummaryValue}>{waitingBoardCount}</strong>
              <span className={styles.spacesSummaryMeta}>
                {t('spaces.home.noticesBoardFigure')}
                {openBoard !== undefined && (
                  <>
                    {' · '}
                    <button type="button" className={styles.tableroLinkBtn} onClick={openBoard}>
                      {t('nav.board')} →
                    </button>
                  </>
                )}
              </span>
            </div>
          </div>
        )}
        {overview === null && status === 'loading'
          ? <StateBlock kind="loading" title={t('state.loading')} />
          : <DataTable columns={columns} rows={rows} selectedId={homeId} onSelect={(id) => { setHomeId(id) }} emptyTitle={t('state.empty.title')} emptyText={t('state.empty.text')} labels={tableLabels(t)} />}
        <Modal open={creating} onClose={() => { setCreating(false) }} title={t('spaces.createTitle')} closeLabel={t('action.close')}
          footer={(
            <>
              <button className={styles.ghost} type="button" onClick={() => { setCreating(false) }}>{t('action.cancel')}</button>
              <button className={styles.primary} type="button" onClick={create}>{t('action.create')}</button>
            </>
          )}>
          <Field label={t('field.name')}>
            <input type="text" value={draft} placeholder={t('panel.spaces.newPlaceholder')}
              onChange={(event) => { setDraft(event.target.value) }}
              onKeyDown={(event) => { if (event.key === 'Enter') create() }} />
          </Field>
          <Field label={t('col.parent')}>
            <select value={parentId} onChange={(event) => { setParentId(event.target.value) }}>
              <option value="">{t('spaces.noParent')}</option>
              {spaceList.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
            </select>
          </Field>
          <Field label={t('col.agent')}>
            <select value={agentId} onChange={(event) => { setAgentId(event.target.value) }}>
              <option value="">{t('spaces.noAgent')}</option>
              {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
          </Field>
          <Field label={t('field.inherit')} hint={t('spaces.inheritHint')}>
            <select value={newInherit ? 'yes' : 'no'} onChange={(event) => { setNewInherit(event.target.value === 'yes') }}>
              <option value="yes">{t('spaces.inheritYes')}</option>
              <option value="no">{t('spaces.inheritNo')}</option>
            </select>
          </Field>
        </Modal>
      </Screen>
    )
  }
}

/** One document of a Space subtree, as the tablero's file list carries it. */
interface SpaceHomeFile {
  /** Space that owns the folder. */
  readonly spaceId: string
  /** Space title, so a subtree file names where it lives. */
  readonly spaceTitle: string
  /** Path relative to that Space's folder. */
  readonly path: string
  /** Last path segment. */
  readonly name: string
  /** Size in bytes. */
  readonly bytes: number
  /** ISO-8601 modification instant. */
  readonly modifiedAt: string
}

/** Props of the Space tablero; the screen keeps navigation outside the panel. */
type SpaceHomeProps = ScreenProps & {
  /** Space whose tablero is open. */
  readonly spaceId: string
  /** Return to the Espacios list. */
  readonly onBack: () => void
  /** Open another Space or sub-space tablero without leaving the panel. */
  readonly onOpenSpace: (id: string) => void
}

/** One Space offered by the connect checklist. */
type SpaceLinkChoice = {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** True when another identity shared the Space. */
  readonly shared: boolean
  /** True when this Space is already connected. */
  readonly connected: boolean
  /** Parent title, for the hierarchy hint. */
  readonly parentTitle: string | null
}

/** One row of the merged agent-and-skill catalog table. */
type CatalogRow = {
  /** Which catalog the row belongs to. */
  readonly kind: 'agent' | 'skill'
  /** Stable id: the agent id or the skill name. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Origin or scope line under the name. */
  readonly detail: string
  /** Whether the row is still active. */
  readonly active: boolean
}

/** One card of the Space attention strip; its tone sets the border and number. */
type AttentionItem = {
  /** Whether the card blocks work (`urgent`) or only waits (`pending`). */
  readonly tone: 'urgent' | 'pending'
  /** Headline naming what to do. */
  readonly title: string
  /** Why it matters, with the real count when there is one. */
  readonly body: string
  /** Label of the action that resolves it. */
  readonly actionLabel: string
  /** Moves the owner to the section that resolves it. */
  readonly onAction: () => void
}

/** Rows one tablero table shows per page. */
const TABLERO_PAGE_SIZE = 5

/** Severities the Mesa assigns, in the order the Space notices read them. */
const BOARD_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const

/** The panel translator, as every screen receives it. */
type TableroTranslate = (key: FaberloomKey, params?: Readonly<Record<string, string>>) => string

/**
 * One row that keeps its place but cannot run, with the line that says why.
 * @param id - stable row id.
 * @param label - localized label.
 * @param count - clicks the action would cost, when the brief prints one.
 * @param reason - localized reason the row is unavailable.
 * @returns the blocked row.
 */
function heldMenuRow(
  id: string,
  label: string,
  count: number | string | undefined,
  reason: string,
): SurfaceMenuEntry {
  return {
    id,
    label,
    ...count === undefined ? {} : { count },
    blockedReason: reason,
    onSelect: () => { /* a blocked row never runs */ },
  }
}

/** One assignment change per item version, as the panel enforces it. */
export interface ReassignGate {
  /** True when this item version may still record its one change. */
  readonly claim: (itemId: string, rowVersion: number) => boolean
  /** Free the claim after a write that recorded nothing. */
  readonly release: (itemId: string, rowVersion: number) => void
}

/**
 * A gate over `itemId:rowVersion` pairs: the first claim of a version wins, a
 * repeated gesture on the same version claims nothing, and a write that recorded
 * no change releases the claim so the same version may be tried again.
 * @returns the gate.
 */
export function createReassignGate(): ReassignGate {
  const claimed = new Set<string>()
  const keyOf = (itemId: string, rowVersion: number): string => `${itemId}:${String(rowVersion)}`
  return {
    claim: (itemId, rowVersion) => {
      const key = keyOf(itemId, rowVersion)
      if (claimed.has(key)) return false
      claimed.add(key)
      return true
    },
    release: (itemId, rowVersion) => { claimed.delete(keyOf(itemId, rowVersion)) },
  }
}

/** What the card menu asks the Mesa to do. */
export interface CardMenuActions {
  /** Reveal the priority control of the open item. */
  readonly openPriority: () => void
  /** Reveal the agent control of the open item. */
  readonly openAgent: () => void
  /** Archive the item, recoverable with its history. */
  readonly archive: () => void
  /** Pause the routine that created the item. */
  readonly pauseRoutine: (routineId: string) => void
  /**
   * Open a reminder sheet for the item with the row already chosen (F05).
   * Absent when the caller cannot write the reminder, so the three rows keep
   * their place locked instead of offering a gesture with no server.
   */
  readonly remind?: (preset: ReminderPreset) => void
  /**
   * Create a routine from this item and open Rutinas. Absent when the panel
   * cannot create one.
   */
  readonly toRoutine?: () => void
}

/** The reassign rows the card menu embeds once the host read for that item is known. */
export interface CardReassignMenu {
  /** The flat two-gesture menu the board built for this item. */
  readonly menu: FaberLoomReassignMenu
  /** Called with the chosen agent id; the current row never calls it. */
  readonly choose: (agentId: string) => void
}

/**
 * The flat reassign group of one card: the host title, the current agent with a
 * neutral check and "(actual)", the other agents in the same popover, and the
 * B11 note. No nested menu, so a choice costs the two gestures the brief prints.
 * @param reassign - the host menu and what choosing one agent does.
 * @returns the group entry.
 */
export function reassignGroupOf(reassign: CardReassignMenu, t: TableroTranslate): SurfaceMenuGroup {
  const toRow = (row: FaberLoomReassignMenu['rows'][number]): SurfaceMenuRow => ({
    id: `reassign-${row.agentId}`,
    label: row.label,
    ...row.current ? { check: 'neutral' as const } : { count: row.gestures },
    ...row.blocked === null ? {} : { blockedReason: row.blocked.reason },
    onSelect: () => { if (!row.current) reassign.choose(row.agentId) },
  })
  const current = reassign.menu.rows.filter(row => row.current)
  const available = reassign.menu.rows.filter(row => !row.current && row.blocked === null)
  const unavailable = reassign.menu.rows.filter(row => row.blocked !== null)
  // The common choice stays at two gestures; the long tail and the agents the
  // reader cannot pick wait behind their own disclosure instead of a 50-row wall.
  const shown = available.slice(0, 3)
  const rest = available.slice(3)
  const rows: (SurfaceMenuRow | SurfaceMenuDisclosure)[] = [
    ...current.map(toRow),
    ...shown.map(toRow),
    ...rest.length === 0 ? [] : [{
      kind: 'disclosure' as const,
      id: 'reassign-more',
      label: t('mesa.reassign.more'),
      rows: rest.map(toRow),
    }],
    ...unavailable.length === 0 ? [] : [{
      kind: 'disclosure' as const,
      id: 'reassign-unavailable',
      label: t('mesa.reassign.unavailable'),
      rows: unavailable.map(toRow),
    }],
  ]
  return {
    kind: 'group',
    id: 'reassign',
    label: reassign.menu.title,
    note: reassign.menu.note,
    rows,
  }
}

/**
 * The rows V3_01 gives a card's "⋯", in the brief's order, limited to the ones
 * this build can actually run: a working menu offers actions, not the roadmap.
 * The reminder rows keep their place locked only when the panel cannot write one
 * (F05); "Pausar la rutina" appears when the item names its routine, and
 * "Convertir en rutina" when the panel can create one. When the reassign read for
 * the item is known, its flat rows replace the plain row in the same popover
 * (B11).
 * @param t - the panel translator.
 * @param routineId - routine that created the item, when it names one.
 * @param actions - what the available rows do.
 * @param reassign - the flat reassign menu for this item, when it was read.
 * @returns rows, groups and the two dividers, in render order.
 */
export function cardMenuEntriesOf(
  t: TableroTranslate,
  routineId: string | null,
  actions: CardMenuActions,
  reassign?: CardReassignMenu,
): readonly SurfaceMenuEntry[] {
  // The reminder rows open the sheet with the preset already chosen when the
  // caller can write one; without that write they keep their place locked (F05).
  const remind = actions.remind
  const reminderRows: readonly SurfaceMenuEntry[] = remind === undefined
    ? [
      heldMenuRow('remindTomorrow', t('mesa.card.remindTomorrow'), 2, t('mesa.card.why.reminder')),
      heldMenuRow('remindInThree', t('mesa.card.remindInThree'), 2, t('mesa.card.why.reminder')),
      heldMenuRow('remindPick', t('mesa.card.remindPick'), t('mesa.card.pickCount'), t('mesa.card.why.reminder')),
    ]
    : [
      { id: 'remindTomorrow', label: t('mesa.card.remindTomorrow'), count: 2, onSelect: () => { remind('tomorrow') } },
      { id: 'remindInThree', label: t('mesa.card.remindInThree'), count: 2, onSelect: () => { remind('three-days') } },
      { id: 'remindPick', label: t('mesa.card.remindPick'), count: t('mesa.card.pickCount'), onSelect: () => { remind('pick') } },
    ]
  return [
    ...reminderRows,
    { kind: 'divider', id: 'card-d1' },
    { id: 'priority', label: t('mesa.card.priority'), count: 2, onSelect: actions.openPriority },
    reassign === undefined
      ? { id: 'reassign', label: t('mesa.card.reassign'), count: 2, onSelect: actions.openAgent }
      : reassignGroupOf(reassign, t),
    { kind: 'divider', id: 'card-d2' },
    { id: 'archive', label: t('mesa.card.archive'), count: 2, onSelect: actions.archive },
    ...routineId === null
      ? []
      : [{ id: 'pause', label: t('mesa.card.pauseRoutine'), count: 2, onSelect: () => { actions.pauseRoutine(routineId) } }],
    ...actions.toRoutine === undefined
      ? []
      : [{ id: 'routine', label: t('mesa.card.toRoutine'), count: 2, onSelect: actions.toRoutine }],
  ]
}

/** What the mail row menu reads before it builds its rows. */
export interface MailMenuFacts {
  /** Space the mail repeats, or null when none matches. */
  readonly space: { readonly id: string; readonly title: string } | null
  /** Whether the account declares another folder to move the mail into. */
  readonly canMoveFolder: boolean
  /** Whether the mail already sits in the trash. */
  readonly alreadyInTrash: boolean
}

/** What the mail row menu asks the Correo screen to do. */
export interface MailMenuActions {
  readonly markRead: () => void
  readonly assign: () => void
  readonly createTask: () => void
  readonly createSpace: () => void
  readonly toRoutine: () => void
  readonly moveFolder: () => void
  readonly forward: () => void
  readonly trash: () => void
}

/**
 * The eight rows and one divider V3_03 names for a mail row's "⋯". The row
 * prints "2 + aprobar" as Reenviar's count because sending waits for the
 * approval; a blocked row keeps its place with the reason.
 * @param t - the panel translator.
 * @param facts - the Space match, the folder availability, the trash state.
 * @param actions - what each row does.
 * @returns rows and the divider, in render order.
 */
export function mailRowMenuEntriesOf(
  t: TableroTranslate,
  facts: MailMenuFacts,
  actions: MailMenuActions,
): readonly SurfaceMenuEntry[] {
  return [
    { id: 'markRead', label: t('mail.row.markRead'), count: 2, onSelect: actions.markRead },
    facts.space === null
      ? heldMenuRow('assign', t('mail.row.assignNone'), 2, t('mail.row.why.noSpace'))
      : { id: 'assign', label: t('mail.row.assign', { space: facts.space.title }), count: 2, onSelect: actions.assign },
    { id: 'task', label: t('mail.row.task'), count: 3, onSelect: actions.createTask },
    { id: 'space', label: t('mail.row.space'), count: 3, onSelect: actions.createSpace },
    { id: 'routine', label: t('mail.row.routine'), count: 2, onSelect: actions.toRoutine },
    facts.canMoveFolder
      ? { id: 'folder', label: t('mail.row.folder'), count: 3, onSelect: actions.moveFolder }
      : heldMenuRow('folder', t('mail.row.folder'), 3, t('mail.row.why.noFolder')),
    {
      id: 'forward',
      label: t('mail.row.forward'),
      count: t('mail.row.forwardCount'),
      onSelect: actions.forward,
    },
    { kind: 'divider', id: 'mail-d1' },
    facts.alreadyInTrash
      ? heldMenuRow('trash', t('mail.row.trash'), 2, t('mail.row.why.inTrash'))
      : { id: 'trash', label: t('mail.row.trash'), count: 2, onSelect: actions.trash },
  ]
}

/** What the mail thread header menu asks the Correo screen to do. */
export interface ThreadMenuActions {
  readonly forward: () => void
  readonly assignSpace: () => void
  readonly createTask: () => void
  readonly toRoutine: () => void
}

/**
 * The rows V3_03 names for the open thread's "⋯" that this build can run.
 * Traducir todo is not advertised: no translation capability exists yet.
 * @param t - the panel translator.
 * @param actions - what the available rows do.
 * @returns rows in render order.
 */
export function threadHeaderMenuEntriesOf(
  t: TableroTranslate,
  actions: ThreadMenuActions,
): readonly SurfaceMenuEntry[] {
  return [
    { id: 'forward', label: t('mail.thread.forward'), onSelect: actions.forward },
    { id: 'space', label: t('mail.thread.space'), onSelect: actions.assignSpace },
    { id: 'task', label: t('mail.thread.task'), onSelect: actions.createTask },
    { id: 'routine', label: t('mail.thread.routine'), onSelect: actions.toRoutine },
  ]
}

/** What the Space header menu asks the Space tablero to do. */
export interface SpaceMenuActions {
  /** Open this Space's conversation. */
  readonly chat: () => void
  /** Scroll to the Space's configuration sections. */
  readonly configure: () => void
}

/**
 * The rows V3_04 names for a Space header's "⋯" that this build can run. A task
 * belongs to the Mesa, a rule to Memoria and archiving to Decidir, so those
 * three are not advertised until each has its own gesture.
 * @param t - the panel translator.
 * @param actions - what the available rows do.
 * @returns rows in render order.
 */
export function spaceMenuEntriesOf(
  t: TableroTranslate,
  actions: SpaceMenuActions,
): readonly SurfaceMenuEntry[] {
  return [
    { id: 'chat', label: t('spaces.menu.chat'), count: 2, onSelect: actions.chat },
    { id: 'configure', label: t('spaces.menu.configure'), count: 2, onSelect: actions.configure },
  ]
}

/**
 * Subject of a mail the Space stores as a memory entry, or its first line.
 * @param text - the stored entry.
 * @returns the subject the card prints.
 */
function mailSubject(text: string): string {
  const match = /^Correo «([^»]+)»/u.exec(text)
  return match === null ? text.split('\n')[0] ?? text : match[1] ?? text
}

/**
 * Label of one declared agent permission.
 * @param t - the panel translator.
 * @param level - declared level.
 * @returns the localized label.
 */
function permissionLabel(t: TableroTranslate, level: string): string {
  const key: FaberloomKey = level === 'supervisado'
    ? 'spaces.home.permissionSupervised'
    : level === 'automatico' ? 'spaces.home.permissionAutomatic' : 'spaces.home.permissionPropone'
  return t(key)
}

/**
 * One line stating what one permission level allows in this Space.
 * @param t - the panel translator.
 * @param level - declared level.
 * @returns the localized meaning.
 */
function permissionHint(t: TableroTranslate, level: string): string {
  const key: FaberloomKey = level === 'supervisado'
    ? 'spaces.home.permissionHintSupervised'
    : level === 'automatico' ? 'spaces.home.permissionHintAutomatic' : 'spaces.home.permissionHintPropone'
  return t(key)
}

/**
 * Number of pages a row count needs; an empty table still has one page.
 * @param rows - total rows.
 * @param size - rows per page.
 * @returns the page count, at least one.
 */
function pageCount(rows: number, size: number): number {
  return Math.max(1, Math.ceil(rows / size))
}

/**
 * One page of rows, clamped to the last page that exists so a shorter list
 * after a refresh never renders an empty table.
 * @param rows - all rows.
 * @param page - requested page index.
 * @param size - rows per page.
 * @returns the rows of that page.
 */
function slicePage<T>(rows: readonly T[], page: number, size: number): readonly T[] {
  const start = Math.min(page, pageCount(rows.length, size) - 1) * size
  return rows.slice(start, start + size)
}

/**
 * Page controls for one tablero card. Hidden on single-page or empty lists so
 * cards are never cluttered with disabled 1/1 pagination bars.
 */
function TablePager({ page, pages, onChange, previous, next, of }: {
  /** Current page index. */
  readonly page: number
  /** Total pages. */
  readonly pages: number
  /** Moves to another page. */
  readonly onChange: (page: number) => void
  /** Label of the backward control. */
  readonly previous: string
  /** Label of the forward control. */
  readonly next: string
  /** Suffix naming what the pages hold. */
  readonly of: string
}) {
  if (pages <= 1) return null
  const current = Math.min(page, pages - 1)
  return (
    <div className={styles.homePager}>
      <button className={styles.homePagerButton} type="button" disabled={current === 0}
        onClick={() => { onChange(current - 1) }}>{previous}</button>
      <span className={styles.homePagerInfo}>{current + 1} / {pages} · {of}</span>
      <button className={styles.homePagerButton} type="button" disabled={current >= pages - 1}
        onClick={() => { onChange(current + 1) }}>{next}</button>
    </div>
  )
}

/**
 * Whether an email or draft text matches any Space in the active Space subtree
 * (by full title, distinct client/company token, or 4+ digit PO/OC number).
 */
const SPACE_GENERIC_TOKENS = new Set([
  'cliente', 'clientes', 'correo', 'correos', 'pedido', 'pedidos', 'factura', 'facturas',
  'proforma', 'proformas', 'orden', 'compra', 'compras', 'tallas', 'precio', 'precios', 'monto',
  'prueba', 'test', 'user', 'muito', 'work', 'carpeta', 'raiz', 'archivos', 'compania',
  'tecnica', 'comercial', 'electronica', 'logistica', 'espacio', 'space',
])

function matchesSpaceMailText(
  haystackRaw: string,
  memberSpaces: readonly { readonly id: string; readonly title: string }[],
): boolean {
  const haystack = haystackRaw.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  if (haystack.trim().length === 0) return false
  for (const space of memberSpaces) {
    const title = space.title.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
    if (title.length >= 3 && haystack.includes(title)) return true
    const numbers = title.match(/\b\d{4,}\b/gu) ?? []
    for (const num of numbers) {
      if (haystack.includes(num)) return true
    }
    const tokens = title.split(/[^a-z0-9]+/u).filter(token => token.length >= 4 && !SPACE_GENERIC_TOKENS.has(token))
    for (const token of tokens) {
      if (haystack.includes(token)) return true
    }
  }
  return false
}

/** The tablero of one Space: configuration, access, work, agents, and files. */
function SpaceHome({ spaceId, onBack, onOpenSpace, ...props }: SpaceHomeProps) {
  const {
    t, spaceDetail, spaceTree, openSpaceFile, readSpaceFile, renameSpaceEntry, archiveSpaceEntries,
    restoreSpaceEntries, moveSpaceEntry, openSpaceChat,
    saveSpace, deleteSpace, createSpace, spaceWorkspace, sessionsShare, setSpacePermissions, workflows,
    spaceMemory, emailDrafts, emailInbox, emailRead, emailAttachment, emailImage, emailMarkSeen, emailTrash,
    openMailChat, openDraftChat, openEmail, executions, spaceAutonomy, spaceAutonomyUsage, routineDetail, costs,
    openSession, setRoutineActive, skills,
    spaceLinks, linkSpace, unlinkSpace, searchSpaceSessions, setAgentPermission,
    agentDetail, saveAgent, deactivateAgent, purgeAgent, skillMarkdown, saveSkill, removeSkill,
    remember, deleteSpaceMemory, openWorkflow, load,
    useSessions, useWorkspaces, whereItWent, openBoard, openRoutines, openFiles, boardDetail,
  } = props
  const { overview, error: overviewError } = useOverview(props)
  const spaces = useMemo(() => uniqueSpaces(overview?.spaces ?? []), [overview])
  const byId = useMemo(() => new Map(spaces.map(space => [space.id, space])), [spaces])
  const children = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const space of spaces) {
      if (space.parentId === null || !byId.has(space.parentId)) continue
      const list = map.get(space.parentId) ?? []
      list.push(space.id)
      map.set(space.parentId, list)
    }
    return map
  }, [spaces, byId])
  const descendants = useMemo(() => descendantSpaceIds(children, spaceId), [children, spaceId])
  const subtree = useMemo(() => new Set<string>([spaceId, ...descendants]), [spaceId, descendants])
  // Spaces connected to this one are read together: their routines, workflows,
  // agents, skills, files, memory, and context appear in the same tablero.
  const [links, setLinks] = useState<readonly FaberLoomSpaceLinkRow[]>([])
  const [linksError, setLinksError] = useState<string | null>(null)
  const [whereRows, setWhereRows] = useState<readonly DondeQuedoRow[] | null>(null)
  const [whereError, setWhereError] = useState(false)
  const [showWhere, setShowWhere] = useState(false)
  const openWhereItWent = (): void => {
    setShowWhere(true)
    setWhereError(false)
    if (whereRows !== null) return
    void whereItWent().then((result) => {
      if (result.ok) setWhereRows(result.value)
      else setWhereError(true)
    }).catch(() => { setWhereError(true) })
  }
  const followWhereAnchor = (kind: NonNullable<DondeQuedoRow['anchor']>['kind']): void => {
    setShowWhere(false)
    switch (kind) {
      case 'routines':
        openRoutines()
        break
      case 'board':
        openBoard?.()
        break
      case 'spaces':
        onBack()
        break
      case 'settings':
      case 'permissions':
        setConfigure(true)
        window.setTimeout(() => {
          document.getElementById(kind === 'settings' ? 'ajustes' : 'permisos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 0)
        break
      case 'mail':
        openEmail?.()
        break
      case 'files':
        openFiles?.()
        break
      case 'ctrlK':
      case 'menu':
        break
    }
  }
  const relatedIds = useMemo(() => {
    const ids = new Set<string>(subtree)
    for (const link of links) ids.add(link.spaceId)
    return ids
  }, [subtree, links])
  const members = useMemo(() => spaces.filter(space => relatedIds.has(space.id)), [spaces, relatedIds])
  const directChildren = useMemo(
    () => (children.get(spaceId) ?? [])
      .map(id => byId.get(id))
      .filter((space): space is FaberLoomOverview['spaces'][number] => space !== undefined),
    [children, byId, spaceId],
  )
  const membersKey = useMemo(
    () => members.map(space => `${space.id}:${space.folderPath}:${space.workspaceId ?? ''}`).join('|'),
    [members],
  )

  const self = byId.get(spaceId)
  const breadcrumb = useMemo(() => {
    const chain: FaberLoomOverview['spaces'][number][] = []
    const seen = new Set<string>()
    let current = self
    while (current !== undefined && !seen.has(current.id)) {
      seen.add(current.id)
      chain.unshift(current)
      current = current.parentId === null ? undefined : byId.get(current.parentId)
    }
    return chain
  }, [self, byId])
  const agents = useMemo(() => (overview?.agents ?? []).filter(agent => agent.active), [overview])
  const sessionsById = useSessions(state => state.byId)
  const workspaceItems = useWorkspaces(state => state.items)

  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [parentDraft, setParentDraft] = useState('')
  const [inherit, setInherit] = useState(true)
  const [agentId, setAgentId] = useState('')
  const [prompt, setPrompt] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [subOpen, setSubOpen] = useState(false)
  const [subName, setSubName] = useState('')
  const [subAgent, setSubAgent] = useState('')
  const [subInherit, setSubInherit] = useState(true)
  const [trees, setTrees] = useState<Record<string, { readonly root: string; readonly entries: readonly FaberLoomSpaceTreeEntry[] }>>({})
  const [filesError, setFilesError] = useState<string | null>(null)
  const [fileQuery, setFileQuery] = useState('')
  const [selected, setSelected] = useState<SpaceHomeFile | null>(null)
  const [reload, setReload] = useState(0)
  // Configurar is the one place that owns this Space's settings and permissions;
  // the tablero reads them and links here instead of editing them in place (D8).
  const [configure, setConfigure] = useState(false)
  const [lastArchive, setLastArchive] = useState<{ readonly archiveId: string; readonly paths: readonly string[] } | null>(null)
  // The first approval-ready pieces of this Space, read only to show which
  // controls their artifact type declares; the Mesa owns the decision itself.
  const [controlChecks, setControlChecks] = useState<readonly { title: string; declared: readonly string[] }[]>([])
  const [controlError, setControlError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ readonly file: SpaceHomeFile; readonly name: string } | null>(null)
  const [moving, setMoving] = useState<SpaceHomeFile | null>(null)
  const [moveTarget, setMoveTarget] = useState(spaceId)
  const [moveDir, setMoveDir] = useState('')
  const [removing, setRemoving] = useState<SpaceHomeFile | null>(null)
  const [grants, setGrants] = useState<readonly FaberLoomShareGrantRow[]>([])
  const [shared, setShared] = useState<readonly FaberLoomSharedSessionRow[]>([])
  const [grantOpen, setGrantOpen] = useState(false)
  const [grantEmail, setGrantEmail] = useState('')
  const [grantPermissions, setGrantPermissions] = useState<readonly string[]>(['view'])
  const [routineDetails, setRoutineDetails] = useState<Record<string, FaberLoomRoutineDetail>>({})
  const [routineDetailError, setRoutineDetailError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<SpaceHomeFile | null>(null)
  const [viewerContent, setViewerContent] = useState<FaberLoomSpaceFileContent | null>(null)
  const [viewerError, setViewerError] = useState<string | null>(null)
  const [viewerLoading, setViewerLoading] = useState(false)
  const [viewerUrl, setViewerUrl] = useState<string | null>(null)
  // One page per tablero card: five rows, so a long catalog stays readable.
  const [routinePage, setRoutinePage] = useState(0)
  const [workflowPage, setWorkflowPage] = useState(0)
  const [agentPage, setAgentPage] = useState(0)
  const [skillPage, setSkillPage] = useState(0)
  const [memoryPage, setMemoryPage] = useState(0)
  const [filePage, setFilePage] = useState(0)
  const [subPage, setSubPage] = useState(0)
  const [sessionPage, setSessionPage] = useState(0)
  // Routine whose steps the flow card draws.
  const [flowRoutineId, setFlowRoutineId] = useState<string | null>(null)
  const [linkQuery, setLinkQuery] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  // Chat search over this Space and everything connected to it.
  const [sessionSearch, setSessionSearch] = useState('')
  const [sessionHits, setSessionHits] = useState<readonly FaberLoomSpaceSessionHit[] | null>(null)
  const [sessionSearching, setSessionSearching] = useState(false)
  const [sessionSearchError, setSessionSearchError] = useState<string | null>(null)
  // Bumped after a permission write so the level chips read the stored value.
  const [detailReload, setDetailReload] = useState(0)
  // Rows refreshed by a catalog write, plus their editors and confirmations.
  const [workflowOverride, setWorkflowOverride] = useState<readonly FaberLoomWorkflowRow[] | null>(null)
  const [workflowRemoving, setWorkflowRemoving] = useState<FaberLoomWorkflowRow | null>(null)
  const [skillReload, setSkillReload] = useState(0)
  const [agentDraft, setAgentDraft] = useState<{
    readonly id: string
    readonly name: string
    readonly responsibility: string
    readonly skills: string
  } | null>(null)
  const [skillDraft, setSkillDraft] = useState<{ readonly name: string; readonly markdown: string } | null>(null)
  const [catalogRemoving, setCatalogRemoving] = useState<{ readonly kind: 'agent' | 'skill'; readonly id: string; readonly name: string } | null>(null)
  const [memoryDraft, setMemoryDraft] = useState('')
  const [memoryReload, setMemoryReload] = useState(0)
  const [memoryViewing, setMemoryViewing] = useState<FaberLoomSpaceMemoryRow | null>(null)
  const [mailPage, setMailPage] = useState(0)
  const [draftPage, setDraftPage] = useState(0)
  const [showAllInbox, setShowAllInbox] = useState(false)
  const [showAllDrafts, setShowAllDrafts] = useState(false)
  const [previewMail, setPreviewMail] = useState<FaberLoomInboxRow | null>(null)
  const [inboxReload, setInboxReload] = useState(0)
  const [previewDraft, setPreviewDraft] = useState<FaberLoomEmailDraftRow | null>(null)

  const detail = useLazy<FaberLoomSpaceDetail | undefined>(() => spaceDetail(spaceId), [spaceId, detailReload])
  const workspace = useLazy<FaberLoomSpaceWorkspace>(() => spaceWorkspace(spaceId), [spaceId])
  const spend = useLazy(() => costs(), [spaceId])
  const runs = useLazy(() => executions(), [spaceId])
  const workflowList = useLazy(() => workflows.overview(), [spaceId])
  const skillList = useLazy(() => skills(), [spaceId, skillReload])
  // Memory covers the open Space, its sub-spaces, and every connected Space:
  // the tablero shows the memory the owner actually shares with it.
  const scopeIds = useMemo(() => [spaceId, ...links.map(link => link.spaceId)], [spaceId, links])
  const scopeKey = scopeIds.join('|')
  const memory = useLazy(async () => {
    const results = await Promise.all(scopeIds.map(id => spaceMemory(id)))
    for (const result of results) if (!result.ok) return result
    const rows = new Map<string, FaberLoomSpaceMemoryRow>()
    for (const result of results) {
      if (!result.ok) continue
      for (const row of result.value) rows.set(row.id, row)
    }
    return { ok: true as const, value: [...rows.values()] }
  }, [scopeKey, memoryReload])
  const drafts = useLazy(() => emailDrafts(), [spaceId])
  const inboxPage = useLazy<FaberLoomInboxPage>(() => emailInbox(50, 1), [spaceId, inboxReload])
  const previewBody = useMailBody({
    uid: previewMail?.id ?? null,
    mailbox: undefined,
    from: previewMail?.from ?? null,
    read: emailRead,
    readAttachment: emailAttachment,
    readImage: emailImage,
    onError: setMessage,
  })

  const scopedBoard = useMemo(
    () => (overview?.board ?? []).filter(item => item.spaceId !== null && relatedIds.has(item.spaceId)),
    [overview, relatedIds],
  )
  const waiting = useMemo(
    () => scopedBoard.filter(item => item.status === 'waiting_approval' || item.status === 'reopened'),
    [scopedBoard],
  )
  const controlItemIds = waiting.slice(0, 5).map(item => item.id).join('|')
  useEffect(() => {
    if (controlItemIds.length === 0) {
      setControlChecks([])
      setControlError(null)
      return
    }
    let live = true
    const rows = controlItemIds.split('|')
    const errors: string[] = []
    void Promise.all(rows.map(async (id) => {
      const detail = await boardDetail(id)
      if (!detail.ok) { errors.push(detail.error.message); return undefined }
      if (detail.value === undefined) return undefined
      return { title: detail.value.title, declared: detail.value.checksDeclared }
    })).then((values) => {
      if (!live) return
      setControlChecks(values.filter((value): value is { title: string; declared: readonly string[] } => value !== undefined))
      setControlError(errors[0] ?? null)
    }).catch((cause: unknown) => { if (live) { setControlChecks([]); setControlError(String(cause)) } })
    return () => { live = false }
  }, [controlItemIds, boardDetail])
  const scopedRoutines = useMemo(
    () => (overview?.routines ?? []).filter(routine =>
      routine.spaceId !== null && routine.spaceId !== undefined && relatedIds.has(routine.spaceId)),
    [overview, relatedIds],
  )
  const routineIdsKey = useMemo(() => scopedRoutines.map(routine => routine.id).sort().join('|'), [scopedRoutines])
  const allDraftRows = useMemo(() => (drafts.kind === 'ready' ? drafts.value : []), [drafts])
  const scopedDrafts = useMemo(
    () => allDraftRows.filter(draft =>
      (draft.spaceId !== null && relatedIds.has(draft.spaceId))
      || matchesSpaceMailText(`${draft.subject} ${draft.to.join(' ')} ${draft.text.slice(0, 400)}`, members)),
    [allDraftRows, relatedIds, members],
  )
  const allInboxRows = useMemo(
    () => inboxPage.kind === 'ready' ? inboxPage.value.rows : emailInboxCache.rows,
    [inboxPage],
  )
  const scopedInboxMails = useMemo(
    () => allInboxRows.filter((mail) => {
      const directMatch = spaceMatchFor(mail, spaces)
      if (directMatch !== null && relatedIds.has(directMatch.id)) return true
      return matchesSpaceMailText(`${mail.subject ?? ''} ${mail.from ?? ''}`, members)
    }),
    [allInboxRows, spaces, relatedIds, members],
  )
  const scopedRuns = useMemo(() => {
    if (runs.kind !== 'ready') return []
    const ids = new Set(scopedRoutines.map(routine => routine.id))
    // A shadow observation never advances the measured promotion counter.
    return runs.value.filter(run => ids.has(run.routineId) && run.shadow !== true)
  }, [runs, scopedRoutines])
  // Autonomy levels the engine holds for this Space's units, read from the
  // service that promotes and suspends them instead of from a decoration.
  const autonomy = useLazy<readonly FaberLoomAutonomyRow[]>(() => spaceAutonomy(spaceId), [spaceId])
  const autonomyRows = autonomy.kind === 'ready' ? autonomy.value : []
  const autonomyUsage = useLazy<FaberLoomAutonomyUsageRow>(() => spaceAutonomyUsage(spaceId), [spaceId])
  const usage = autonomyUsage.kind === 'ready' ? autonomyUsage.value : undefined
  const memberAgentNames = useMemo(
    () => new Set(members.map(space => space.agentName).filter((name): name is string => name !== null)),
    [members],
  )
  const scopedAgents = useMemo(
    () => agents.filter(agent => agent.spaceIds.some(id => relatedIds.has(id)) || memberAgentNames.has(agent.name)),
    [agents, relatedIds, memberAgentNames],
  )
  const sessionRows = useMemo(() => members.map((space) => {
    const workspaceRow = (space.workspaceId === null
      ? undefined
      : workspaceItems.find(candidate => String(candidate.workspaceId) === space.workspaceId))
      ?? workspaceItems.find(candidate => sameDirectory(candidate.path, space.folderPath))
    const ids = workspaceRow?.sessionIds.map(String) ?? []
    const recent = ids
      .map(id => sessionsById[id as keyof typeof sessionsById])
      .filter((session): session is SessionSummary => session !== undefined)
      .sort((left, right) => right.updatedAt - left.updatedAt)
    return { space, count: ids.length, recent: recent.slice(0, 3) }
  }), [members, workspaceItems, sessionsById])
  const sessionTotal = sessionRows.reduce((total, row) => total + row.count, 0)
  const files = useMemo(() => {
    // A sub-space folder is physically inside its parent's folder. When the
    // child tree is loaded, the child's own section already lists those files,
    // so the parent section skips them instead of naming each file twice.
    const childPrefixes = new Map<string, readonly string[]>()
    for (const space of members) {
      const prefixes: string[] = []
      const parentPath = folderKey(space.folderPath)
      if (parentPath.length === 0) { childPrefixes.set(space.id, prefixes); continue }
      const parent = `${parentPath}/`
      for (const childId of children.get(space.id) ?? []) {
        const child = byId.get(childId)
        if (child === undefined || trees[childId] === undefined) continue
        const childFolder = folderKey(child.folderPath)
        if (childFolder.startsWith(parent)) prefixes.push(childFolder.slice(parent.length))
      }
      childPrefixes.set(space.id, prefixes)
    }
    const out: SpaceHomeFile[] = []
    for (const space of members) {
      const tree = trees[space.id]
      if (tree === undefined) continue
      const prefixes = childPrefixes.get(space.id) ?? []
      for (const entry of tree.entries) {
        if (entry.kind === 'directory') continue
        if (prefixes.some(prefix => entry.path === prefix || entry.path.startsWith(`${prefix}/`))) continue
        // The harness projection writes its own skills and personas into the
        // folder; the tablero lists the owner's documents, not that scaffolding.
        if (entry.path.startsWith('.')) continue
        if (!matchesQuery(entry.path, fileQuery)) continue
        out.push({
          spaceId: space.id,
          spaceTitle: space.title,
          path: entry.path,
          name: entry.name,
          bytes: entry.bytes,
          modifiedAt: entry.modifiedAt,
        })
      }
    }
    return out.sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt)).slice(0, 150)
  }, [members, trees, fileQuery, children, byId])
  const moveDirs = useMemo(() => {
    const tree = trees[moveTarget]
    return tree === undefined ? [] : tree.entries.filter(entry => entry.kind === 'directory').map(entry => entry.path)
  }, [trees, moveTarget])

  // Moving between a Space and one of its sub-spaces reuses this component, so
  // the state that names one file or one folder starts clean on every change.
  useEffect(() => {
    setSelected(null)
    setFileQuery('')
    setTrees({})
    setMessage(null)
    setNotice(null)
    setRenaming(null)
    setMoving(null)
    setRemoving(null)
    setViewing(null)
    setViewerContent(null)
    setViewerError(null)
    setRoutinePage(0)
    setWorkflowPage(0)
    setAgentPage(0)
    setSkillPage(0)
    setFlowRoutineId(null)
    setLinkQuery('')
    setSessionSearch('')
    setSessionHits(null)
    setSessionSearchError(null)
    setWorkflowOverride(null)
    setWorkflowRemoving(null)
    setAgentDraft(null)
    setSkillDraft(null)
    setCatalogRemoving(null)
    setMemoryDraft('')
    setSkillReload(0)
    setMemoryReload(0)
    setMailPage(0)
    setDraftPage(0)
    setShowAllInbox(false)
    setShowAllDrafts(false)
    setPreviewMail(null)
    setPreviewDraft(null)
  }, [spaceId])

  // Links belong to the Space, so the tablero re-reads them when it changes.
  useEffect(() => {
    let live = true
    void spaceLinks(spaceId).then((result) => {
      if (!live) return
      if (!result.ok) { setLinksError(result.error.message); return }
      setLinksError(null)
      setLinks(result.value)
    }).catch((cause: unknown) => { if (live) setLinksError(String(cause)) })
    return () => { live = false }
  }, [spaceId, spaceLinks])

  // Load the editable configuration of the Space whose tablero is open.
  useEffect(() => {
    if (detail.kind !== 'ready' || detail.value === undefined) return
    setTitle(detail.value.title)
    setParentDraft(detail.value.parentId ?? '')
    setInherit(detail.value.inheritContext)
    setAgentId(detail.value.agentId ?? '')
    setPrompt(detail.value.prompt)
    setMessage(null)
  }, [detail])

  // Keep the outgoing grants and shared Sessions fresh with the Space.
  useEffect(() => {
    void workflows.resourceShares('space', spaceId).then((result) => {
      if (result.ok) setGrants(result.value)
    })
    void sessionsShare.list(spaceId).then((result) => {
      if (result.ok) setShared(result.value)
    })
  }, [spaceId, workflows, sessionsShare])

  // One whole-tree read per Space of the subtree, so the file list names the
  // files of the Space and its sub-spaces together. Bounded to the first 16
  // Spaces: a tablero that reads a huge tree would spend the panel's budget.
  useEffect(() => {
    let live = true
    const targets = members.slice(0, 16)
    setFilesError(null)
    void Promise.all(targets.map(async space => [space.id, await spaceTree(space.id)] as const))
      .then((entries) => {
        if (!live) return
        const next: Record<string, { readonly root: string; readonly entries: readonly FaberLoomSpaceTreeEntry[] }> = {}
        for (const [id, result] of entries) {
          if (result.ok) next[id] = result.value
        }
        setTrees(next)
        const failed = entries.find(([, result]) => !result.ok)
        setFilesError(failed !== undefined && !failed[1].ok ? failed[1].error.message : null)
      })
      .catch((cause: unknown) => { if (live) setFilesError(String(cause)) })
    return () => { live = false }
  }, [membersKey, spaceTree, reload])

  // Routine details carry the trigger text the tablero shows next to each
  // routine; load the first few, and keep the section useful when one fails.
  useEffect(() => {
    let live = true
    for (const routine of scopedRoutines.slice(0, 8)) {
      if (routineDetails[routine.id] !== undefined) continue
      void routineDetail(routine.id).then((result) => {
        if (!live) return
        if (!result.ok) { setRoutineDetailError(result.error.message); return }
        if (result.value === undefined) return
        setRoutineDetailError(null)
        setRoutineDetails(current => ({ ...current, [routine.id]: result.value as FaberLoomRoutineDetail }))
      })
    }
    return () => { live = false }
  }, [routineIdsKey, scopedRoutines, routineDetail, routineDetails])

  // The destination tree feeds the "move to folder" select once a destination
  // Space is chosen.
  useEffect(() => {
    if (moving === null || trees[moveTarget] !== undefined) return
    void spaceTree(moveTarget).then((result) => {
      if (result.ok) setTrees(current => ({ ...current, [moveTarget]: result.value }))
    })
  }, [moving, moveTarget, trees, spaceTree])

  const boardNullSpace = (overview?.board ?? []).filter(item => item.spaceId === null).length
  void spend

  const save = (): void => {
    setMessage(null)
    setNotice(null)
    setSaving(true)
    void saveSpace(spaceId, {
      title,
      parentId: parentDraft.length === 0 ? null : parentDraft,
      inheritContext: inherit,
      agentId: agentId.length === 0 ? null : agentId,
      prompt,
    })
      .then((result) => {
        if (result.ok) setNotice(t('spaces.home.saved'))
        else setMessage(result.error.message)
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
      .finally(() => { setSaving(false) })
  }

  /**
   * Open one document in the tablero's own viewer: text and Markdown paint
   * inline, PDF, images, audio, and video play from a blob URL, and a format the
   * browser cannot paint still offers its bytes as a download.
   * @param file - the document to read.
   */
  const openFile = (file: SpaceHomeFile): void => {
    setMessage(null)
    setNotice(null)
    setViewing(file)
    setViewerContent(null)
    setViewerError(null)
    setViewerLoading(true)
    void readSpaceFile(file.spaceId, file.path)
      .then((result) => {
        if (!result.ok) setViewerError(result.error.message)
        else setViewerContent(result.value)
      })
      .catch((cause: unknown) => { setViewerError(String(cause)) })
      .finally(() => { setViewerLoading(false) })
  }

  /** Hand one Space document to the desktop application the system associates. */
  const openNativeFile = (file: SpaceHomeFile): void => {
    setNotice(null)
    void openSpaceFile(file.spaceId, file.path).then((result) => {
      if (!result.ok) setMessage(result.error.message)
      else if (!result.value.opened) setNotice(t('panel.files.noOpener'))
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  /** Save the open document through the browser's download path. */
  const downloadViewer = (): void => {
    if (viewerContent === null || viewerUrl === null) return
    const anchor = document.createElement('a')
    anchor.href = viewerUrl
    anchor.download = viewerContent.name
    anchor.rel = 'noopener'
    anchor.click()
  }

  /** The seed the floating conversation receives before the owner's first message. */
  const seedFor = (anchorId: string, file: SpaceHomeFile | null): string => {
    const anchor = byId.get(anchorId)
    const lines = [
      `Estás en el chat del Space «${anchor?.title ?? title}».`,
      anchor === undefined ? '' : `Su carpeta de trabajo es ${anchor.folderPath}.`,
      'El chat alcanza este Space, sus subespacios y los Spaces conectados:',
      ...members.map(space => `- ${space.title} (${space.id})`),
      file === null
        ? 'No hay un archivo seleccionado: puedo pedirte trabajo sobre cualquier archivo de estas carpetas.'
        : [
          `El usuario seleccionó el documento «${file.path}» del Space «${file.spaceTitle}».`,
          'Leelo antes de responder y, si te pido cambios, guardalos en esa misma carpeta.',
        ].join(' '),
      'Respondé en español, citá rutas relativas y no toques archivos fuera de estas carpetas.',
    ].filter(line => line.length > 0)
    return lines.join('\n')
  }

  const chat = (anchorId: string, file: SpaceHomeFile | null): void => {
    openSpaceChat(anchorId, file === null ? null : file.path, seedFor(anchorId, file))
  }

  const beginMove = (file: SpaceHomeFile): void => {
    // A file selected inside a sub-space is most often going up to the Space
    // whose tablero is open; any other destination stays one select away.
    setMoving(file)
    setMoveTarget(file.spaceId === spaceId ? (spaces.find(space => space.id !== file.spaceId)?.id ?? spaceId) : spaceId)
    setMoveDir('')
  }

  const submitMove = (): void => {
    if (moving === null) return
    const target = moving
    setMessage(null)
    setNotice(null)
    void moveSpaceEntry(target.spaceId, target.path, moveTarget, moveDir)
      .then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setMoving(null)
        setSelected(null)
        setReload(current => current + 1)
        setNotice(`${t('spaces.home.moved')} ${result.value.movedTo}`)
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const submitRename = (): void => {
    if (renaming === null || renaming.name.trim().length === 0) return
    const target = renaming
    setMessage(null)
    void renameSpaceEntry(target.file.spaceId, target.file.path, target.name.trim())
      .then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setRenaming(null)
        setSelected(null)
        setReload(current => current + 1)
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const submitArchive = (): void => {
    if (removing === null) return
    const target = removing
    setMessage(null)
    void archiveSpaceEntries(target.spaceId, [target.path])
      .then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setRemoving(null)
        setSelected(null)
        setLastArchive({ archiveId: result.value.archiveId, paths: result.value.archived })
        setReload(current => current + 1)
        setNotice(t('spaces.home.archive'))
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const toggleGrantPermission = (permission: string): void => {
    setGrantPermissions(current => current.includes(permission)
      ? current.filter(value => value !== permission)
      : [...current, permission])
  }

  const beginGrant = (grant?: FaberLoomShareGrantRow): void => {
    setGrantEmail(grant?.granteeEmail ?? '')
    setGrantPermissions(grant?.permissions ?? ['view'])
    setGrantOpen(true)
  }

  const saveGrant = (): void => {
    const email = grantEmail.trim()
    if (email.length === 0) return
    setMessage(null)
    const existing = grants.some(grant => grant.granteeEmail === email)
    const run = existing
      ? setSpacePermissions(spaceId, email, grantPermissions)
      : workflows.shareSpace(spaceId, [email], grantPermissions)
    void run.then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setGrants(result.value)
      setGrantOpen(false)
      setGrantEmail('')
      setGrantPermissions(['view'])
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const removeGrant = (grantId: string): void => {
    void workflows.revokeShareGrant(grantId).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setGrants(current => current.filter(grant => grant.id !== grantId))
    })
  }

  const spaceAgentName = (space: FaberLoomOverview['spaces'][number]): string => {
    const direct = agents.filter(agent => agent.spaceIds.includes(space.id))
    return direct.length === 0 ? t('spaces.noAgent') : direct.map(agent => agent.name).join(', ')
  }

  // A binary document becomes a blob URL once and is revoked when the viewer
  // moves to another file, so a PDF or a video paints from local bytes.
  useEffect(() => {
    if (viewerContent === null || typeof URL.createObjectURL !== 'function') {
      setViewerUrl(null)
      return
    }
    const bytes = viewerContent.base64 === null
      ? new TextEncoder().encode(viewerContent.text ?? '')
      : Uint8Array.from(atob(viewerContent.base64), character => character.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: viewerContent.mediaType }))
    setViewerUrl(url)
    return () => { URL.revokeObjectURL(url) }
  }, [viewerContent])

  const parentOptions = spaces.filter(space => space.id !== spaceId && !descendants.has(space.id))
  const runCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const run of scopedRuns) counts.set(run.routineId, (counts.get(run.routineId) ?? 0) + 1)
    return counts
  }, [scopedRuns])
  const featuredRoutine = scopedRoutines.find(routine => routine.id === flowRoutineId) ?? scopedRoutines[0]
  // Connected Spaces, and every other Space the reader can see, as the connect
  // checklist. A Space that belongs to this board (itself or a sub-space) is
  // not offered: its material is already read here.
  const linkedSpaces = links.flatMap((link) => {
    const space = byId.get(link.spaceId)
    return space === undefined ? [] : [{ link, space }]
  })
  const linkCandidates = useMemo(() => {
    const connected = new Set(links.map(link => link.spaceId))
    const query = linkQuery.trim().toLocaleLowerCase('es')
    return spaces
      .filter(space => space.id !== spaceId && !descendants.has(space.id))
      .filter(space => query.length === 0 || space.title.toLocaleLowerCase('es').includes(query))
      .map((space): SpaceLinkChoice => {
        const parent = space.parentId === null ? undefined : byId.get(space.parentId)
        return {
          id: space.id,
          title: space.title,
          shared: space.shared,
          connected: connected.has(space.id),
          parentTitle: parent?.title ?? null,
        }
      })
      .sort((left, right) => left.title.localeCompare(right.title, 'es'))
  }, [spaces, spaceId, descendants, links, byId, linkQuery])
  const linkGroups = useMemo(() => {
    const groups = new Map<string, { readonly title: string; readonly rows: SpaceLinkChoice[] }>()
    for (const row of linkCandidates) {
      const space = byId.get(row.id)
      let root = space
      const seen = new Set<string>()
      while (root !== undefined && root.parentId !== null && !seen.has(root.id)) {
        seen.add(root.id)
        root = byId.get(root.parentId)
      }
      const key = root?.id ?? row.id
      const group = groups.get(key) ?? { title: root?.title ?? row.title, rows: [] }
      group.rows.push(row)
      groups.set(key, group)
    }
    return [...groups.values()].sort((left, right) => left.title.localeCompare(right.title, 'es'))
  }, [linkCandidates, byId])
  // Workflows and skills belong to the owner; the tablero keeps the ones this
  // Space subtree or its connected Spaces actually use.
  const workflowRows = useMemo(() => {
    const rows = workflowOverride ?? (workflowList.kind === 'ready' ? workflowList.value : [])
    return rows.filter(row => row.spaceId !== null && relatedIds.has(row.spaceId))
  }, [workflowList, workflowOverride, relatedIds])
  const scopedAgentIds = useMemo(() => new Set(scopedAgents.map(agent => agent.id)), [scopedAgents])
  const skillRows = useMemo(() => {
    const rows = skillList.kind === 'ready' ? skillList.value : []
    return rows.filter(row => row.assignedTo.some(id => scopedAgentIds.has(id)))
  }, [skillList, scopedAgentIds])
  // Agents and skills are two catalogs: each card lists one kind with the
  // lifecycle actions that kind supports.
  const agentCatalogRows = useMemo<CatalogRow[]>(
    () => scopedAgents.map(agent => ({
      kind: 'agent',
      id: agent.id,
      name: agent.name,
      detail: agent.spaceIds.includes(spaceId) ? t('spaces.home.agentsSourceOwn') : t('spaces.home.agentsSourceShared'),
      active: agent.active,
    })),
    [scopedAgents, spaceId, t],
  )
  const skillCatalogRows = useMemo<CatalogRow[]>(
    () => skillRows.map(skill => ({
      kind: 'skill',
      id: skill.name,
      name: skill.name,
      detail: skill.origin,
      active: true,
    })),
    [skillRows],
  )
  const memoryRows = memory.kind === 'ready' ? memory.value : []
  const agentPermissionOf = (agent: string): string => detail.kind === 'ready' && detail.value !== undefined
    ? detail.value.agentPermissions[agent] ?? 'propone'
    : 'propone'
  const inheritedFrom = self?.parentId === null || self?.parentId === undefined
    ? null
    : byId.get(self.parentId)?.title ?? null
  const boardSubtitle = [
    ...breadcrumb.length > 1 ? [breadcrumb.map(space => space.title).join(' / ')] : [],
    t('spaces.home.boardTitle'),
    inherit && inheritedFrom !== null ? `${t('spaces.home.inherits')} ${inheritedFrom}` : t('spaces.home.contextCardOwn'),
    `${t('spaces.home.readAt')} ${new Date().toLocaleString()}`,
  ].join(' · ')
  const viewerText = viewerContent !== null && viewerContent.text !== null
  const viewerMarkdown = viewerContent !== null && viewerContent.mediaType === 'text/markdown'
  const viewerImage = viewerContent !== null && viewerContent.mediaType.startsWith('image/')
  const viewerPdf = viewerContent !== null && viewerContent.mediaType === 'application/pdf'
  const viewerVideo = viewerContent !== null && viewerContent.mediaType.startsWith('video/')
  const viewerAudio = viewerContent !== null && viewerContent.mediaType.startsWith('audio/')
  const viewerPreviewable = viewerText || viewerImage || viewerPdf || viewerVideo || viewerAudio
  const viewerMarkdownLabels = useMemo(() => ({
    code: { copyLabel: t('email.assistantCopy'), copiedLabel: t('email.assistantCopied') },
    footnotes: t('email.assistantFootnotes'),
  }), [t])

  // One page of five rows per tablero card.
  const routinePages = pageCount(scopedRoutines.length, TABLERO_PAGE_SIZE)
  const routinePageRows = slicePage(scopedRoutines, routinePage, TABLERO_PAGE_SIZE)
  const workflowPages = pageCount(workflowRows.length, TABLERO_PAGE_SIZE)
  const workflowPageRows = slicePage(workflowRows, workflowPage, TABLERO_PAGE_SIZE)
  const agentPages = pageCount(agentCatalogRows.length, TABLERO_PAGE_SIZE)
  const agentPageRows = slicePage(agentCatalogRows, agentPage, TABLERO_PAGE_SIZE)
  const skillPages = pageCount(skillCatalogRows.length, TABLERO_PAGE_SIZE)
  const skillPageRows = slicePage(skillCatalogRows, skillPage, TABLERO_PAGE_SIZE)
  const memoryPages = pageCount(memoryRows.length, TABLERO_PAGE_SIZE)
  const memoryPageRows = slicePage(memoryRows, memoryPage, TABLERO_PAGE_SIZE)
  const filePages = pageCount(files.length, TABLERO_PAGE_SIZE)
  const filePageRows = slicePage(files, filePage, TABLERO_PAGE_SIZE)
  const subPages = pageCount(directChildren.length, TABLERO_PAGE_SIZE)
  const subPageRows = slicePage(directChildren, subPage, TABLERO_PAGE_SIZE)
  const sessionBoardRows = sessionRows.filter(row => row.count > 0)
  const sessionPages = pageCount(sessionBoardRows.length, TABLERO_PAGE_SIZE)
  const sessionPageRows = slicePage(sessionBoardRows, sessionPage, TABLERO_PAGE_SIZE)
  // Avisos: only mail that reached the Mesa, not every waiting item.
  const mailWaiting = waiting.filter(item => item.origin === 'mail')
  // The board counts by priority for this Space and its sub-spaces; an item
  // without a severity is reported apart instead of folded into a bucket.
  const noticesBySeverity = useMemo(() => BOARD_SEVERITIES.map((level) => {
    const rows = scopedBoard.filter(item => (item.severity ?? '').toUpperCase() === level)
    return {
      level,
      rows,
      waiting: rows.filter(item => item.status === 'waiting_approval' || item.status === 'reopened').length,
    }
  }), [scopedBoard])
  const unclassifiedBoard = scopedBoard.length
    - noticesBySeverity.reduce((total, bucket) => total + bucket.rows.length, 0)
  // A mail attached to a Space is stored as a memory entry titled by its subject.
  const mailNotes = memory.kind === 'ready' ? memory.value.filter(entry => entry.text.startsWith('Correo «')) : []
  const searchSpaceIds = members.map(space => space.id)

  const runSessionSearch = (): void => {
    const text = sessionSearch.trim()
    if (text.length === 0) {
      setSessionHits(null)
      setSessionSearchError(null)
      return
    }
    setSessionSearching(true)
    setSessionSearchError(null)
    void searchSpaceSessions(searchSpaceIds, text)
      .then((result) => {
        if (!result.ok) {
          setSessionHits(null)
          setSessionSearchError(result.error.message)
          return
        }
        setSessionHits(result.value)
      })
      .catch((cause: unknown) => {
        setSessionHits(null)
        setSessionSearchError(String(cause))
      })
      .finally(() => { setSessionSearching(false) })
  }

  const changePermission = (agent: string, level: string): void => {
    setMessage(null)
    setNotice(null)
    void setAgentPermission(spaceId, agent, level)
      .then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setDetailReload(current => current + 1)
        setNotice(result.value.pausedRoutines > 0
          ? `${t('spaces.home.permissionSaved')} ${result.value.pausedRoutines} ${t('spaces.home.permissionPaused')}`
          : t('spaces.home.permissionSaved'))
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const connectSpace = (otherId: string): void => {
    if (otherId.length === 0) return
    setLinkBusy(true)
    setMessage(null)
    void linkSpace(spaceId, otherId)
      .then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setLinks(result.value)
        setNotice(t('spaces.home.linkSaved'))
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
      .finally(() => { setLinkBusy(false) })
  }

  const disconnectSpace = (otherId: string): void => {
    setLinkBusy(true)
    setMessage(null)
    void unlinkSpace(spaceId, otherId)
      .then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setLinks(result.value)
        setNotice(t('spaces.home.linkRemoved'))
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
      .finally(() => { setLinkBusy(false) })
  }

  const toggleLink = (choice: SpaceLinkChoice): void => {
    if (choice.connected) disconnectSpace(choice.id)
    else connectSpace(choice.id)
  }

  const editAgent = (id: string): void => {
    setMessage(null)
    void agentDetail(id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      const found = result.value
      if (found === undefined) { setMessage(t('spaces.home.catalogMissing')); return }
      setAgentDraft({
        id: found.id,
        name: found.name,
        responsibility: found.responsibility,
        skills: found.skills.join(', '),
      })
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const saveAgentDraft = (): void => {
    if (agentDraft === null) return
    const draft = agentDraft
    setMessage(null)
    void saveAgent(draft.id, {
      name: draft.name.trim(),
      responsibility: draft.responsibility,
      skills: draft.skills.split(',').map(part => part.trim()).filter(part => part.length > 0),
    }).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setAgentDraft(null)
      setNotice(t('spaces.home.catalogSaved'))
      load()
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const editSkill = (name: string): void => {
    setMessage(null)
    void skillMarkdown(name).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setSkillDraft({ name, markdown: result.value })
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const saveSkillDraft = (): void => {
    if (skillDraft === null) return
    const draft = skillDraft
    setMessage(null)
    void saveSkill(draft.name, draft.markdown).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setSkillDraft(null)
      setSkillReload(current => current + 1)
      setNotice(t('spaces.home.catalogSaved'))
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const toggleWorkflow = (flow: FaberLoomWorkflowRow): void => {
    const nextStatus = flow.status === 'active' ? 'paused' : 'active'
    setMessage(null)
    void workflows.setStatus(flow.id, nextStatus).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setWorkflowOverride(current => (current ?? workflowRows).map(row =>
        row.id === flow.id ? { ...row, status: nextStatus } : row))
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const removeWorkflowRow = (): void => {
    if (workflowRemoving === null) return
    const id = workflowRemoving.id
    setWorkflowRemoving(null)
    setMessage(null)
    void workflows.remove(id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setWorkflowOverride(result.value)
      setNotice(t('spaces.home.workflowRemoved'))
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const confirmCatalogRemove = (): void => {
    if (catalogRemoving === null) return
    const target = catalogRemoving
    setCatalogRemoving(null)
    setMessage(null)
    if (target.kind === 'agent') {
      purgeAgent(target.id)
      load()
      return
    }
    void removeSkill(target.id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setSkillReload(current => current + 1)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const deactivateCatalogAgent = (id: string): void => {
    setMessage(null)
    deactivateAgent(id)
    load()
  }

  /**
   * Date, Space, and chat session behind one memory entry, as its row says.
   * @param entry - the memory row.
   * @returns the one-line origin of the entry.
   */
  const memoryOrigin = (entry: FaberLoomSpaceMemoryRow): string => {
    const summary = entry.sessionId === null
      ? undefined
      : sessionsById[entry.sessionId as keyof typeof sessionsById]
    const session = entry.sessionId === null
      ? t('spaces.home.memoryNoSession')
      : `${t('spaces.home.memorySession')} ${summary === undefined || summary.displayTitle.length === 0 ? entry.sessionId : summary.displayTitle}`
    const owner = entry.spaceIds[0] === undefined ? null : byId.get(entry.spaceIds[0])?.title ?? null
    return [new Date(entry.createdAt).toLocaleString(), ...owner === null ? [] : [owner], session].join(' · ')
  }

  const removeMemoryEntry = (id: string): void => {
    setMessage(null)
    void deleteSpaceMemory(id).then((result) => {
      if (!result.ok) { setMessage(result.error.message); return }
      setMemoryViewing(current => (current?.id === id ? null : current))
      setMemoryReload(current => current + 1)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  const spaceTitle = self?.title ?? t('spaces.detail')
  const crumbText = breadcrumb.length > 1
    ? breadcrumb.map(space => space.title).join(' > ')
    : t('spaces.home.crumbRoot', { space: spaceTitle })
  const activeRoutineCount = scopedRoutines.filter(routine => routine.status === 'active').length
  // The permission lives on the Space, not on the catalog agent: the same agent
  // can be Propone here and Supervisado in another Space.
  const responsibleAgent = useMemo(() => {
    if (self?.agentId === null || self?.agentId === undefined) return null
    const known = scopedAgents.find(agent => agent.id === self.agentId)
    return { id: self.agentId, name: known?.name ?? self.agentName ?? self.agentId }
  }, [self, scopedAgents])
  const responsibleLevel = responsibleAgent === null ? 'propone' : agentPermissionOf(responsibleAgent.id)
  // The strip is the owner's to-do list: only cards that name something to do
  // are built, and the tone says whether it blocks work or only waits.
  const attentionCards: AttentionItem[] = [
    waiting.length > 0
      ? {
        tone: 'urgent',
        title: t('spaces.home.attentionCases', { count: String(waiting.length) }),
        body: t('spaces.home.attentionWaitingBody'),
        actionLabel: t('spaces.home.attentionGoBoard'),
        onAction: () => {
          if (props.openBoard !== undefined) props.openBoard()
        },
      }
      : boardNullSpace > 0
        ? {
          tone: 'pending',
          title: t('spaces.home.attentionBoardNullTitle'),
          body: t('spaces.home.attentionBoardNull', { count: String(boardNullSpace) }),
          actionLabel: t('spaces.home.attentionGoBoard'),
          onAction: () => {
            if (props.openBoard !== undefined) props.openBoard()
          },
        }
        : null,
    scopedRoutines.length === 0
      ? {
        tone: 'urgent',
        title: t('spaces.home.attentionRoutinesReady'),
        body: t('spaces.home.attentionRoutinesBody'),
        actionLabel: t('spaces.home.attentionConfigureRoutine'),
        onAction: () => {
          if (props.openRoutines !== undefined) {
            props.openRoutines()
            return
          }
          document.getElementById('rutinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        },
      }
      : activeRoutineCount === 0
        ? {
          tone: 'pending',
          title: t('spaces.home.attentionRoutinesPaused', { count: String(scopedRoutines.length) }),
          body: t('spaces.home.attentionRoutinesPausedBody'),
          actionLabel: t('spaces.home.attentionSeeRoutines'),
          onAction: () => {
            document.getElementById('rutinas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          },
        }
        : null,
    files.length === 0
      ? {
        tone: 'pending',
        title: t('spaces.home.attentionDocsEmpty'),
        body: t('spaces.home.attentionDocsEmptyBody'),
        actionLabel: t('spaces.home.attentionDocsLoad'),
        onAction: () => {
          document.getElementById('archivos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        },
      }
      : null,
    responsibleAgent === null
      ? {
        tone: 'urgent',
        title: t('spaces.home.attentionAgentMissingTitle'),
        body: t('spaces.home.attentionAgentMissingBody'),
        actionLabel: t('spaces.home.attentionSeePermissions'),
        onAction: () => {
          document.getElementById('permisos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        },
      }
      : responsibleLevel === 'propone'
        ? {
          tone: 'pending',
          title: t('spaces.home.attentionAgentPropone', { name: responsibleAgent.name }),
          body: t('spaces.home.attentionAgentProponeBody'),
          actionLabel: t('spaces.home.attentionSeePermissions'),
          onAction: () => {
            document.getElementById('permisos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          },
        }
        : scopedRuns.length < 10
          ? {
            tone: 'pending',
            title: t('spaces.home.attentionUnmeasured'),
            body: scopedRuns.length === 0
              ? t('spaces.home.attentionNoRuns')
              : t('spaces.home.attentionRuns', { count: String(scopedRuns.length) }),
            actionLabel: t('spaces.home.attentionSeePermissions'),
            onAction: () => {
              document.getElementById('permisos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            },
          }
          : null,
  ].filter((item): item is AttentionItem => item !== null)

  const visibleInboxMails = showAllInbox ? allInboxRows : scopedInboxMails
  const visibleDraftRows = showAllDrafts ? allDraftRows : scopedDrafts
  const mailPages = pageCount(visibleInboxMails.length, TABLERO_PAGE_SIZE)
  const mailPageRows = slicePage(visibleInboxMails, mailPage, TABLERO_PAGE_SIZE)
  const draftPages = pageCount(visibleDraftRows.length, TABLERO_PAGE_SIZE)
  const draftPageRows = slicePage(visibleDraftRows, draftPage, TABLERO_PAGE_SIZE)

  const openMailPreview = (mail: FaberLoomInboxRow): void => {
    setPreviewMail(mail)
  }
  // The two lazy reads the summary cards share; an unread value stays absent
  // instead of rendering as an empty list.
  const spaceDetailValue = detail.kind === 'ready' ? detail.value : undefined
  const executionRows = runs.kind === 'ready' ? runs.value : undefined
  /** The read line every summary card carries: source, coverage, and read date. */
  const cardSource = (source: string, scope: string, coverage: string, date: string, error?: string | null): ReactNode => (
    <div className={styles.tableroWhy} data-card-source>
      {error === undefined || error === null
        ? t('spaces.home.cardSource', { source, scope, coverage, date })
        : t('spaces.home.cardUnavailable', { reason: error })}
    </div>
  )

  return (
    <section className={styles.screen}>
      <div className={styles.tableroPage}>
        <header className={styles.tableroHeader}>
          <div className={styles.tableroHeaderTop}>
            <div className={styles.tableroCrumb}>{crumbText}</div>
            <div className={styles.tableroHeaderActions}>
              <button className={styles.tableroBtn} type="button" onClick={() => { if (configure) setConfigure(false); else onBack() }}>
                {configure ? t('spaces.home.backToSpace') : t('spaces.home.back')}
              </button>
              {configure
                ? null
                : (
                  <>
                    <button className={styles.tableroBtn} type="button" onClick={() => { if (props.openBoard !== undefined) props.openBoard() }}>
                      {t('spaces.home.mesaSpace', { count: String(scopedBoard.length) })}
                    </button>
                    {openEmail === undefined
                      ? null
                      : (
                        <button className={styles.tableroBtn} type="button" onClick={openEmail}>
                          {t('spaces.home.mailSpace', { count: String(scopedInboxMails.length) })}
                        </button>
                      )}
                    <SurfaceMenu
                      label={t('spaces.menu.more')}
                      entries={spaceMenuEntriesOf(t, {
                        chat: () => { chat(spaceId, null) },
                        configure: () => { setConfigure(true) },
                      })}
                    />
                  </>
                )}
            </div>
          </div>
          <div className={styles.tableroHeaderInfo}>
            <h1 className={styles.tableroTitle}>{configure ? `${t('spaces.home.configureTitle')} · ${spaceTitle}` : spaceTitle}</h1>
            <div className={styles.tableroSub}>
              {configure ? t('spaces.home.permissionsSummary') : t('spaces.home.headerSubtitle', { board: boardSubtitle })}
            </div>
          </div>
        </header>

        <Feedback t={t} message={message} />
        {notice === null ? null : (
          <div className={styles.tableroBtns}>
            <p className={styles.treeNotice} role="status">{notice}</p>
            {lastArchive === null ? null : (
              <button className={styles.tableroBtn} type="button" onClick={() => {
                const batch = lastArchive
                setMessage(null)
                void restoreSpaceEntries(spaceId, batch.archiveId, batch.paths).then((result) => {
                  if (!result.ok) { setMessage(result.error.message); return }
                  setLastArchive(null)
                  setNotice(null)
                  setReload(current => current + 1)
                }).catch((cause: unknown) => { setMessage(String(cause)) })
              }}>{t('spaces.home.restoreArchive')}</button>
            )}
          </div>
        )}

        {configure
          ? null
          : (
            <div className={styles.tableroGrid2} data-space-sections="nine">
              <section id="rutinas" className={styles.tableroCard} data-space-section="rutinas">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.routinesTitle')}</h2>
                  <button className={styles.tableroLinkBtn} type="button" onClick={() => { if (openRoutines !== undefined) openRoutines() }}>
                    {t('spaces.home.seeFlow')}
                  </button>
                </div>
                {overviewError === null ? null : <StateBlock kind="error" title={t('spaces.home.routinesTitle')} text={overviewError} />}
                {overviewError === null ? (scopedRoutines.length === 0
                  ? <p className={styles.tableroSub}>{t('spaces.home.noRoutines')}</p>
                  : (
                    <div className={styles.homeFileList}>
                      {scopedRoutines.slice(0, 3).map((routine) => {
                        const detailRow = routineDetails[routine.id]
                        return (
                          <div className={styles.tableroRow} key={routine.id}>
                            <div>
                              <strong>{routine.name}</strong>
                              <div className={styles.tableroSub}>
                                {routine.status === 'active' ? t('spaces.home.routineActive') : t('spaces.home.routineDraft')}
                                {detailRow === undefined ? null : ` · ${String(detailRow.steps.length)} ${t('spaces.home.steps')}`}
                              </div>
                            </div>
                            <span className={`${styles.tableroChip} ${routine.status === 'active' ? '' : styles.tableroChipMute}`}>
                              {routine.status === 'active' ? t('spaces.home.active') : t('spaces.home.routineDraft')}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )) : null}
                {cardSource(t('spaces.home.routinesTitle'), spaceTitle, `${String(scopedRoutines.length)}`, t('spaces.home.cardNoDate'), overviewError)}
              </section>

              <section id="contexto" className={styles.tableroCard} data-space-section="contexto">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.contextCardTitle')}</h2>
                  <button className={styles.tableroLinkBtn} type="button" onClick={() => { setConfigure(true) }}>
                    {t('spaces.home.configureTitle')}
                  </button>
                  <span className={styles.tableroWhy}>
                    {t('spaces.home.contextCardKeys', { count: String(spaceDetailValue?.contextKeys.length ?? 0) })}
                  </span>
                </div>
                {detail.kind === 'error' ? null : (
                  <>
                    <p className={styles.tableroSub}>
                      {spaceDetailValue?.inheritContext === true && inheritedFrom !== null
                        ? t('spaces.home.contextCardInherited', { space: inheritedFrom })
                        : t('spaces.home.contextCardOwn')}
                    </p>
                    {(spaceDetailValue?.contextKeys.length ?? 0) === 0
                      ? <p className={styles.tableroSub}>{t('spaces.home.contextCardEmpty')}</p>
                      : (
                        <div className={styles.tableroBtns}>
                          {spaceDetailValue?.contextKeys.slice(0, 6).map(key => (
                            <span className={styles.tableroChip} key={key}>{key}</span>
                          ))}
                        </div>
                      )}
                  </>
                )}
                {cardSource(
                  t('spaces.home.contextCardTitle'),
                  spaceTitle,
                  `${String(spaceDetailValue?.contextKeys.length ?? 0)}`,
                  t('spaces.home.cardNoDate'),
                  detail.kind === 'error' ? detail.message : null,
                )}
              </section>

              <section id="documentos" className={styles.tableroCard} data-space-section="documentos">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.docsCardTitle')}</h2>
                  <span className={styles.tableroWhy}>
                    {files.length} {t('spaces.home.filesCount')}
                    {openFiles === undefined ? null : (
                      <button className={styles.tableroLinkBtn} type="button" onClick={openFiles}>
                        {t('spaces.home.seeAll')}
                      </button>
                    )}
                  </span>
                </div>
                {filesError === null ? null : <StateBlock kind="error" title={t('panel.files.loadError')} text={filesError} />}
                {filesError !== null ? null : (
                  <>
                <div className={styles.tableroRow}>
                  <span className={styles.tableroSub}>{t('spaces.home.filesAvailable')}</span>
                  <SearchBox value={fileQuery} onChange={setFileQuery} placeholder={t('panel.files.search')} label={t('panel.files.search')} />
                </div>
                {filePageRows.length === 0
                  ? <p className={styles.tableroSub}>{files.length === 0 ? t('spaces.home.noFiles') : t('panel.files.searchEmpty')}</p>
                  : (
                    <div className={styles.homeFileList}>
                      {filePageRows.map((file) => (
                        <div className={styles.homeFileLine} key={`${file.spaceId}\u0000${file.path}`}>
                          <button className={styles.homeFilePick} type="button" title={file.path}
                            aria-label={`${t('spaces.home.open')}: ${file.name}`} onClick={() => { openFile(file) }}>
                            <FileKindIcon kind={fileIconKind(file.name)} size={16} />
                            <span className={styles.homeFileName}>
                              {file.name}
                              <span className={styles.homeFileMeta}>{file.spaceId === spaceId ? file.path : `${file.spaceTitle} · ${file.path}`}</span>
                            </span>
                          </button>
                          <span className={styles.homeFileDate}>
                            {new Date(file.modifiedAt).toLocaleDateString()} · {sizeLabel(file.bytes)}
                          </span>
                          <details className={styles.homeFileMenu}>
                            <summary className={styles.homeFileAction} aria-label={`${t('spaces.home.moreActions')}: ${file.name}`}>⋯</summary>
                            <div className={styles.homeFileMenuBody}>
                              <button className={styles.tableroBtn} type="button" onClick={() => { openFile(file) }}>{t('spaces.home.open')}</button>
                              <button className={styles.tableroBtn} type="button" onClick={() => { chat(file.spaceId, file) }}>{t('spaces.home.iterate')}</button>
                              <button className={styles.tableroBtn} type="button" onClick={() => { setRenaming({ file, name: file.name }) }}>{t('panel.files.rename')}</button>
                              <button className={styles.tableroBtn} type="button" onClick={() => { beginMove(file) }}>{t('spaces.home.move')}</button>
                              <button className={styles.tableroBtn} type="button" onClick={() => { setRemoving(file) }}>{t('spaces.home.archive')}</button>
                            </div>
                          </details>
                        </div>
                      ))}
                    </div>
                  )}
                <TablePager page={filePage} pages={filePages} onChange={setFilePage}
                  previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.docsLabel')} />
                  </>
                )}
                {cardSource(
                  t('spaces.home.docsCardTitle'),
                  spaceTitle,
                  `${String(files.length)}`,
                  files[0] === undefined ? t('spaces.home.cardNoDate') : new Date(files[0].modifiedAt).toLocaleDateString(),
                  filesError,
                )}
              </section>

              <section id="controles" className={styles.tableroCard} data-space-section="controles">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.controlsTitle')}</h2>
                  <button className={styles.tableroLinkBtn} type="button" onClick={() => { openBoard?.() }}>
                    {t('spaces.home.openBoardCta')}
                  </button>
                  <span className={styles.tableroWhy}>{String(controlChecks.length)}</span>
                </div>
                {controlError === null ? (controlChecks.length === 0
                  ? <p className={styles.tableroSub}>{t('spaces.home.controlsEmpty')}</p>
                  : controlChecks.map(entry => (
                    <div className={styles.tableroRow} key={entry.title}>
                      <div>
                        <strong>{t('spaces.home.controlsFrom', { title: entry.title })}</strong>
                        <div className={styles.tableroBtns}>
                          {entry.declared.length === 0
                            ? <span className={styles.tableroSub}>{t('mesa.checks.notApplicable')}</span>
                            : entry.declared.map(check => <span className={styles.tableroChip} key={check}>{checkName(t, check)}</span>)}
                        </div>
                      </div>
                    </div>
                  ))) : null}
                {controlError === null ? null : <StateBlock kind="error" title={t('spaces.home.controlsTitle')} text={controlError} />}
                {cardSource(
                  t('spaces.home.controlsTitle'),
                  spaceTitle,
                  `${String(controlChecks.length)}`,
                  t('spaces.home.cardNoDate'),
                  controlError,
                )}
              </section>

              <section id="conexiones" className={styles.tableroCard} data-space-section="conexiones">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.linksTitle')}</h2>
                  <button className={styles.tableroLinkBtn} type="button" onClick={() => { setConfigure(true) }}>
                    {t('spaces.home.configureTitle')}
                  </button>
                </div>
                {linksError !== null ? null : (links.length === 0
                  ? <p className={styles.tableroSub}>{t('spaces.home.linksEmpty')}</p>
                  : (
                    <div className={styles.homeFileList}>
                      {links.slice(0, 4).map(link => (
                        <div className={styles.tableroRow} key={link.id}>
                          <strong>{link.title}</strong>
                          <span className={`${styles.tableroChip} ${styles.tableroChipMute}`}>{t('spaces.home.linkConnected')}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                {linksError === null ? null : <StateBlock kind="error" title={t('spaces.home.linksTitle')} text={linksError} />}
                {cardSource(
                  t('spaces.home.linksTitle'),
                  spaceTitle,
                  `${String(links.length)}`,
                  links[0] === undefined ? t('spaces.home.cardNoDate') : new Date(links[0].createdAt).toLocaleDateString(),
                  linksError,
                )}
              </section>

              <section id="agentes" className={styles.tableroCard} data-space-section="agente">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.catalogTitle')}</h2>
                  <button className={styles.tableroLinkBtn} type="button" onClick={() => { setConfigure(true) }}>
                    {t('spaces.home.configureTitle')}
                  </button>
                </div>
                {overviewError === null ? null : <StateBlock kind="error" title={t('spaces.home.catalogTitle')} text={overviewError} />}
                {skillList.kind === 'error' ? <StateBlock kind="error" title={t('spaces.home.skillsLabel')} text={skillList.message} /> : null}
                {overviewError !== null || skillList.kind === 'error' ? null : (
                  <>
                    <p className={styles.tableroSub}>
                      {responsibleAgent === null
                        ? t('spaces.home.noResponsibleAgent')
                        : `${responsibleAgent.name} · ${permissionLabel(t, spaceDetailValue?.agentPermissions[responsibleAgent.id] ?? 'propone')}`}
                    </p>
                    <div className={styles.tableroBtns}>
                      <span className={styles.tableroChip}>{agentCatalogRows.length} {t('spaces.home.agentsLabel')}</span>
                      <span className={styles.tableroChip}>{skillCatalogRows.length} {t('spaces.home.skillsLabel')}</span>
                    </div>
                  </>
                )}
                {cardSource(
                  t('spaces.home.catalogTitle'),
                  spaceTitle,
                  `${String(agentCatalogRows.length)} · ${String(skillCatalogRows.length)}`,
                  t('spaces.home.cardNoDate'),
                  overviewError ?? (skillList.kind === 'error' ? skillList.message : null),
                )}
              </section>

              <section id="permisos" className={styles.tableroCard} data-space-section="permisos">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.permissionsTitle')}</h2>
                  <span className={styles.tableroWhy}>{t('spaces.home.permissionsSummary')}</span>
                </div>
                {detail.kind === 'error' ? <StateBlock kind="error" title={t('spaces.home.permissionsTitle')} text={detail.message} /> : null}
                {detail.kind === 'error' ? null : (
                  <>
                    <p className={styles.tableroSub}>
                      {responsibleAgent === null
                        ? t('spaces.home.noResponsibleAgent')
                        : `${responsibleAgent.name} · ${permissionLabel(t, spaceDetailValue?.agentPermissions[responsibleAgent.id] ?? 'propone')}`}
                    </p>
                    <button className={styles.tableroLinkBtn} type="button" onClick={() => { setConfigure(true) }}>
                      {t('spaces.home.openPermissions')}
                    </button>
                  </>
                )}
                {cardSource(
                  t('spaces.home.permissionsTitle'),
                  spaceTitle,
                  `${String(grants.length)}`,
                  t('spaces.home.cardNoDate'),
                  detail.kind === 'error' ? detail.message : null,
                )}
              </section>

              <section id="memoria" className={styles.tableroCard} data-space-section="aprendio">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.rulesTitle')}</h2>
                  <button className={styles.tableroLinkBtn} type="button" onClick={() => { setConfigure(true) }}>
                    {t('spaces.home.configureTitle')}
                  </button>
                </div>
                {memory.kind === 'error' ? <StateBlock kind="error" title={t('spaces.home.rulesTitle')} text={memory.message} /> : null}
                {memory.kind === 'error' ? null : (memoryRows.length === 0
                  ? <p className={styles.tableroSub}>{t('spaces.home.memoryEmpty')}</p>
                  : (
                    <div className={styles.homeFileList}>
                      {memoryRows.slice(0, 3).map(entry => (
                        <div className={styles.tableroSub} key={entry.id}>{entry.text}</div>
                      ))}
                    </div>
                  ))}
                {cardSource(
                  t('spaces.home.rulesTitle'),
                  spaceTitle,
                  `${String(memoryRows.length)}`,
                  memoryRows[0] === undefined ? t('spaces.home.cardNoDate') : new Date(memoryRows[0].createdAt).toLocaleDateString(),
                  memory.kind === 'error' ? memory.message : null,
                )}
              </section>

              <section id="proceso" className={styles.tableroCard} data-space-section="trabaja">
                <div className={styles.tableroCardHead}>
                  <h2>{t('spaces.home.flowTitleSpace', { space: spaceTitle })}</h2>
                  <span className={styles.tableroWhy}>{t('spaces.home.flowReadOnly')}</span>
                </div>
                {routineDetailError === null ? null : <StateBlock kind="error" title={t('spaces.home.flowTitleSpace', { space: spaceTitle })} text={routineDetailError} />}
                {routineDetailError !== null ? null : (featuredRoutine === undefined
                  ? <p className={styles.tableroSub}>{t('spaces.home.noRoutines')}</p>
                  : (() => {
                    const detailRow = routineDetails[featuredRoutine.id]
                    if (detailRow === undefined) return <p className={styles.tableroSub}>{t('spaces.home.flowNoSteps')}</p>
                    const run = executionRows
                      ?.filter(row => row.routineId === featuredRoutine.id && row.routineVersion === detailRow.version && row.shadow !== true)
                      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0]
                    const drawing = routineDrawing(
                      {
                        id: featuredRoutine.id,
                        version: detailRow.version,
                        triggerKind: detailRow.triggerKind,
                        steps: detailRow.steps,
                      },
                      run === undefined
                        ? undefined
                        : { routineVersion: run.routineVersion, status: run.status, steps: run.steps },
                    )
                    return (
                      <div className={styles.harnessRoutine}>
                        <div className={styles.harnessRoutineHead}>
                          <span className={styles.harnessRoutineName}>{featuredRoutine.name}</span>
                          <span className={styles.harnessRoutineState}>
                            {t('spaces.home.versionShort', { version: String(drawing.version) })} · {drawing.steps.length} {t('spaces.home.steps')}
                            {drawing.hasRun ? ` · ${drawing.runStatus}` : ` · ${t('spaces.home.gaugeNoRuns')}`}
                          </span>
                        </div>
                        <div className={styles.harnessChain}>
                          <div className={`${styles.harnessBox} ${styles.harnessBoxTrigger}`}>
                            <div className={styles.harnessRole}>{t('spaces.home.flowTrigger')}</div>
                            <div className={styles.harnessName}>{drawing.trigger}</div>
                          </div>
                          {drawing.steps.map((step, index) => (
                            <Fragment key={step.id}>
                              <svg className={styles.harnessArrow} viewBox="0 0 28 16" aria-hidden="true">
                                <path d="M0 8 H22 M17 3 L23 8 L17 13" fill="none" stroke="#6e665c" strokeWidth="1.5" />
                              </svg>
                              <div className={styles.harnessBox} data-step-status={step.status}>
                                <div className={styles.harnessRole}>
                                  {t('spaces.home.flowAgent')} · {index + 1}{step.effect ? ` · ${t('spaces.home.flowOutput')}` : ''}
                                </div>
                                <div className={styles.harnessName}>{step.label}</div>
                                <div className={styles.harnessTask}>
                                  {step.handler}
                                  {step.waitFor === null ? '' : ` · ${t('spaces.home.flowLegendFail')}: ${step.waitFor}`}
                                  {step.status === 'not-run' ? '' : ` · ${step.status}`}
                                </div>
                              </div>
                            </Fragment>
                          ))}
                          {drawing.undeclared.length === 0
                            ? null
                            : (
                              <div className={styles.tableroWhy}>
                                {t('spaces.home.undeclared')}: {drawing.undeclared.map(step => `${step.id} (${step.status})`).join(', ')}
                              </div>
                            )}
                        </div>
                      </div>
                    )
                  })())}
                {cardSource(
                  t('spaces.home.flowTitleSpace', { space: spaceTitle }),
                  spaceTitle,
                  `${String(routineDetails[featuredRoutine?.id ?? '']?.version ?? 0)}`,
                  t('spaces.home.cardNoDate'),
                  routineDetailError,
                )}
              </section>
            </div>
          )}

        {configure ? (<>
        <div>
          <div className={styles.tableroAttHead}>{t('spaces.home.attentionHeader')} · {attentionCards.length}</div>
          {attentionCards.length === 0
            ? (
              <div className={styles.tableroAttStrip}>
                <div className={styles.tableroAtt}>
                  <div className={styles.tableroAttBody}>
                    <strong>{t('spaces.home.attentionCalmTitle')}</strong>
                    <div className={styles.tableroSub}>{t('spaces.home.attentionCalmBody')}</div>
                  </div>
                </div>
              </div>
            )
            : (
              <div className={styles.tableroAttStrip}>
                {attentionCards.map((item, idx) => (
                  <div
                    key={item.title}
                    className={`${styles.tableroAtt} ${item.tone === 'urgent' ? styles.tableroAttAlert : styles.tableroAttPending}`}
                  >
                    <span className={styles.tableroNum}>{idx + 1}</span>
                    <div className={styles.tableroAttBody}>
                      <strong>{item.title}</strong>
                      <div className={styles.tableroSub}>{item.body}</div>
                      <button type="button" className={styles.tableroLinkBtn} onClick={item.onAction}>
                        {item.actionLabel}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>

        <section id="rutinas" className={styles.tableroCard}>
          <div className={styles.tableroCardHead}>
            <h2>{t('spaces.home.routinesTitle')}</h2>
            <button
              type="button"
              className={styles.tableroLinkBtn}
              onClick={() => {
                if (scopedRoutines.length > 0) {
                  document.getElementById('proceso')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                } else if (props.openRoutines !== undefined) {
                  props.openRoutines()
                } else {
                  chat(spaceId, null)
                }
              }}
            >
              {t('spaces.home.seeFlowDrawing')}
            </button>
          </div>

          {routinePageRows.length === 0
            ? (
              <div className={styles.tableroRow}>
                <div className={styles.tableroRLeft}>
                  <div className={styles.tableroGauge} title={t('spaces.home.gaugeNoRunsTitle')}>
                    <svg width="56" height="30" viewBox="0 0 56 30" aria-hidden="true">
                      <path d="M 5 26 A 23 23 0 0 1 51 26" fill="none" stroke="#3a352f" strokeWidth="5" strokeLinecap="round" />
                    </svg>
                    <span>{t('spaces.home.gaugeNoRuns')}</span>
                  </div>
                  <div className={styles.tableroRInfo}>
                    <div className={styles.tableroRTitle}>
                      <strong>{t('spaces.home.noRoutines')}</strong>
                      <span className={`${styles.tableroChip} ${styles.tableroChipMute}`}>{t('spaces.home.workflowNoRoutine')}</span>
                    </div>
                    <div className={styles.tableroSub}>
                      {t('spaces.home.routineIdleLong')}
                    </div>
                  </div>
                </div>
                <div className={styles.tableroRRight}>
                  <div className={styles.tableroBtns}>
                    <button
                      className={`${styles.tableroBtn} ${styles.tableroBtnApr}`}
                      type="button"
                      onClick={() => {
                        if (props.openRoutines !== undefined) props.openRoutines()
                        else chat(spaceId, null)
                      }}
                    >
                      {t('spaces.home.attentionConfigureRoutine')}
                    </button>
                  </div>
                </div>
              </div>
            )
            : routinePageRows.map((routine) => {
              const row = routineDetails[routine.id]
              const trigger = row === undefined
                ? t('spaces.home.noTrigger')
                : row.triggerMatch === null ? row.triggerKind : `${row.triggerKind} · ${row.triggerMatch}`
              const active = routine.status === 'active'
              const owner = routine.spaceId === null || routine.spaceId === undefined || routine.spaceId === spaceId
                ? ''
                : byId.get(routine.spaceId)?.title ?? ''
              const runCount = runCounts.get(routine.id) ?? 0
              const stepCount = row === undefined ? 0 : row.steps.length
              // The gauge is the progress to the ten measured runs promotion
              // needs, so its arc is the real share and not a fixed drawing.
              const measured = Math.min(runCount, 10)
              const gaugeAngle = Math.PI * (1 - measured / 10)
              const gaugeX = 28 + 23 * Math.cos(gaugeAngle)
              const gaugeY = 26 - 23 * Math.sin(gaugeAngle)
              const routineOwner = routine.spaceId === null || routine.spaceId === undefined
                ? self
                : byId.get(routine.spaceId)
              const routineLevel = routineOwner?.agentId === null || routineOwner?.agentId === undefined
                ? 'propone'
                : agentPermissionOf(routineOwner.agentId)
              return (
                <div className={styles.tableroRow} key={routine.id}>
                  <div className={styles.tableroRLeft}>
                    <div className={styles.tableroGauge} title={t('spaces.home.certaintyCol')}>
                      <svg width="56" height="30" viewBox="0 0 56 30" aria-hidden="true">
                        <path d="M 5 26 A 23 23 0 0 1 51 26" fill="none" stroke="#3a352f" strokeWidth="5" strokeLinecap="round" />
                        {runCount > 0 && (
                          <path d={`M 5 26 A 23 23 0 0 1 ${gaugeX.toFixed(2)} ${gaugeY.toFixed(2)}`} fill="none" stroke="#5aa9e6" strokeWidth="5" strokeLinecap="round" />
                        )}
                      </svg>
                      <span>{runCount > 0 ? `${String(Math.min(runCount, 10))}/10` : active ? t('spaces.home.gaugeNoHistory') : t('spaces.home.gaugeNoRuns')}</span>
                    </div>
                    <div className={styles.tableroRInfo}>
                      <div className={styles.tableroRTitle}>
                        <strong>{routine.name}</strong>
                        <span className={styles.tableroSub}>
                          · {trigger}
                          {stepCount > 0 ? ` · ${String(stepCount)} ${t('spaces.home.steps')}` : ''}
                          {owner.length === 0 ? '' : ` · ${owner}`}
                        </span>
                        <span className={`${styles.tableroChip} ${active ? styles.tableroChipOk : styles.tableroChipMute}`}>
                          {active ? t('spaces.home.routineActive') : routine.status}
                        </span>
                      </div>
                      <div className={styles.tableroSub}>
                        <span className={`${styles.tableroChip} ${routineLevel === 'propone' ? styles.tableroChipProp : styles.tableroChipOk}`}>
                          {permissionLabel(t, routineLevel)}
                        </span>
                        {' '}
                        {t('spaces.home.routineRuns', { count: String(runCount) })} · {active ? t('spaces.home.routineRunsActive') : t('spaces.home.routineRunsIdle')}
                      </div>
                    </div>
                  </div>
                  <div className={styles.tableroRRight}>
                    <div className={styles.tableroBtns}>
                      <button
                        className={styles.tableroBtn}
                        type="button"
                        onClick={() => {
                          setFlowRoutineId(routine.id)
                          document.getElementById('proceso')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                      >
                        {t('spaces.home.seeFlow')}
                      </button>
                      <button
                        className={`${styles.tableroBtn} ${styles.tableroBtnApr}`}
                        type="button"
                        onClick={() => { setRoutineActive(routine.id, !active) }}
                      >
                        {active ? t('spaces.home.pause') : t('spaces.home.activate')}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}

          <TablePager page={routinePage} pages={routinePages} onChange={setRoutinePage}
            previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.routines')} />

          <details className={styles.tableroDetails}>
            <summary>{t('spaces.home.gaugeHelp')}</summary>
            <div className={styles.tableroDetailsBody}>
              <div className={styles.tableroGaugeSample}>
                <svg width="72" height="38" viewBox="0 0 72 38" aria-hidden="true">
                  <path d="M 6 33 A 30 30 0 0 1 66 33" fill="none" stroke="#3a352f" strokeWidth="6" strokeLinecap="round" />
                  <path d="M 6 33 A 30 30 0 0 1 45 6" fill="none" stroke="#5aa9e6" strokeWidth="6" strokeLinecap="round" />
                  <path d="M 45 6 A 30 30 0 0 1 58 16" fill="none" stroke="#c9a24a" strokeWidth="6" strokeLinecap="round" />
                  <path d="M 58 16 A 30 30 0 0 1 64 26" fill="none" stroke="#7d766b" strokeWidth="6" strokeLinecap="round" />
                </svg>
                <div className={styles.tableroSub}>{t('spaces.home.gaugeSample')}</div>
              </div>
              <div className={styles.tableroSub}>
                <div><strong className={styles.tableroInkBlue}>{t('spaces.home.gaugeBlue')}</strong>{t('spaces.home.gaugeBlueText')}</div>
                <div><strong className={styles.tableroInkAmber}>{t('spaces.home.gaugeAmber')}</strong>{t('spaces.home.gaugeAmberText')}</div>
                <div><strong className={styles.tableroInkMuted}>{t('spaces.home.gaugeMuted')}</strong>{t('spaces.home.gaugeMutedText')}</div>
                <div className={styles.tableroWhy}>{t('spaces.home.gaugeRule')}</div>
              </div>
            </div>
          </details>
        </section>

        {featuredRoutine === undefined
          ? null
          : (
            <section id="proceso" className={styles.tableroCard}>
              <div className={styles.tableroCardHead}>
                <div>
                  <h2>{t('spaces.home.flowTitleSpace', { space: spaceTitle })}</h2>
                  <div className={styles.tableroSub}>
                    {t('spaces.home.flowIntro')}
                  </div>
                </div>
                <span className={styles.tableroWhy}>{t('spaces.home.flowReadOnly')}</span>
              </div>
              <div className={styles.harnessGrid}>
                <div className={styles.harnessRoutines}>
                  {(flowRoutineId !== null
                    ? [featuredRoutine]
                    : routinePageRows.length > 0 ? routinePageRows : [featuredRoutine]
                  ).map((routine) => {
                    const detailRow = routineDetails[routine.id]
                    const steps = detailRow === undefined ? [] : detailRow.steps.slice(0, 4)
                    const trig = detailRow === undefined
                      ? t('spaces.home.noTrigger')
                      : detailRow.triggerMatch === null
                        ? detailRow.triggerKind
                        : `${detailRow.triggerKind} · ${detailRow.triggerMatch}`
                    const isActive = routine.status === 'active'
                    return (
                      <div className={styles.harnessRoutine} key={routine.id}>
                        <div className={styles.harnessRoutineHead}>
                          <span className={styles.harnessRoutineName}>{routine.name}</span>
                          <span className={styles.harnessRoutineState}>
                            {isActive ? t('spaces.home.routineActive') : t('spaces.home.routineDraft')} · {String(steps.length)} {t('spaces.home.steps')}
                          </span>
                        </div>
                        <div className={styles.harnessChain}>
                          <div className={`${styles.harnessBox} ${styles.harnessBoxTrigger}`}>
                            <div className={styles.harnessRole}>{t('spaces.home.flowTrigger')}</div>
                            <div className={styles.harnessName}>{trig}</div>
                            <div className={styles.harnessTask}>{isActive ? t('spaces.home.triggerActive') : t('spaces.home.triggerDeclared')}</div>
                          </div>
                          {steps.length === 0
                            ? (
                              <>
                                <svg className={styles.harnessArrow} viewBox="0 0 28 16" aria-hidden="true">
                                  <path d="M0 8 H22 M17 3 L23 8 L17 13" fill="none" stroke="#6e665c" strokeWidth="1.5" />
                                </svg>
                                <div className={styles.harnessBox}>
                                  <div className={styles.harnessRole}>{t('spaces.home.flowStep')}</div>
                                  <div className={styles.harnessName}>{t('spaces.home.flowNoSteps')}</div>
                                  <div className={styles.harnessTask}>{t('spaces.home.stepPending')}</div>
                                </div>
                              </>
                            )
                            : steps.map((step, index) => (
                              <Fragment key={step.id}>
                                <svg className={styles.harnessArrow} viewBox="0 0 28 16" aria-hidden="true">
                                  <path d="M0 8 H22 M17 3 L23 8 L17 13" fill="none" stroke="#6e665c" strokeWidth="1.5" />
                                </svg>
                                <div className={styles.harnessBox}>
                                  <div className={styles.harnessRole}>{t('spaces.home.flowAgent')} · {index + 1}</div>
                                  <div className={styles.harnessName}>{step.instruction}</div>
                                  <div className={styles.harnessTask}>{step.handler}</div>
                                </div>
                              </Fragment>
                            ))}
                          <svg className={styles.harnessArrow} viewBox="0 0 28 16" aria-hidden="true">
                            <path d="M0 8 H22 M17 3 L23 8 L17 13" fill="none" stroke="#6e665c" strokeWidth="1.5" />
                          </svg>
                          <div className={`${styles.harnessBox} ${styles.harnessBoxOut}`}>
                            <div className={styles.harnessRole}>{t('spaces.home.flowOutput')}</div>
                            <div className={styles.harnessName}>{t('spaces.home.boardShort')}</div>
                            <div className={styles.harnessTask}>{t('spaces.home.flowOutputWaiting')}</div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <aside className={styles.harnessLegend}>
                  <strong>{t('spaces.home.flowLegendTitle')}</strong>
                  <div><i className={styles.harnessSwatchTrigger} aria-hidden="true" /> {t('spaces.home.flowLegendTrigger')}</div>
                  <div><i className={styles.harnessSwatchOut} aria-hidden="true" /> {t('spaces.home.flowLegendOutput')}</div>
                  <div><i className={styles.harnessSwatchFail} aria-hidden="true" /> {t('spaces.home.flowLegendFail')}</div>
                  <div><i className={styles.harnessSwatchStep} aria-hidden="true" /> {t('spaces.home.flowLegendStep')}</div>
                  <div className={styles.harnessLegendNote}>{t('spaces.home.flowLegendNote')}</div>
                </aside>
              </div>
            </section>
          )}

        <div className={styles.tableroGrid2}>
          <section id="permisos" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.permissionsTitle')}</h2>
              <span className={styles.tableroWhy}>{t('spaces.home.permissionsMeta')}</span>
            </div>

            {responsibleAgent === null
              ? (
                <div className={`${styles.tableroRow} ${styles.tableroRowCol}`}>
                  <strong>{t('spaces.home.noResponsibleAgent')}</strong>
                  <div className={styles.tableroSub}>{t('spaces.home.noResponsibleAgentBody')}</div>
                  <button
                    className={styles.tableroBtn}
                    type="button"
                    onClick={() => { document.getElementById('ajustes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
                  >
                    {t('spaces.home.pickAgent')}
                  </button>
                </div>
              )
              : (
                <div className={styles.tableroRow}>
                  <div className={styles.homePermissionWho}>
                    <strong>{responsibleAgent.name}</strong>
                    <div className={styles.tableroSub}>{permissionHint(t, responsibleLevel)}</div>
                  </div>
                  <div className={styles.homeSegmented} role="group" aria-label={`${t('spaces.home.permissionsTitle')}: ${responsibleAgent.name}`}>
                    {(['propone', 'supervisado', 'automatico'] as const).map(option => (
                      <button className={`${styles.homeSegment} ${option === responsibleLevel ? styles.homeSegmentOn : ''}`}
                        type="button" key={option} aria-pressed={option === responsibleLevel}
                        onClick={() => { if (option !== responsibleLevel) changePermission(responsibleAgent.id, option) }}>
                        {permissionLabel(t, option)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            <div className={styles.tableroSub}>
              <strong>{t('spaces.home.autonomyCardTitle')}</strong>{' '}
              {scopedRuns.length === 0
                ? t('spaces.home.autonomyCardNone')
                : t('spaces.home.autonomyCardRuns', { count: String(scopedRuns.length) })}
            </div>
            {autonomyRows.length === 0
              ? null
              : (
                <div className={styles.tableroChipRow}>
                  {autonomyRows.map(unit => (
                    <span
                      key={unit.id}
                      className={`${styles.tableroChip} ${unit.suspended ? styles.tableroChipProp : styles.tableroChipMute}`}
                      title={unit.suspensionCause ?? unit.actionType}
                    >
                      {t(autonomyKey(unit.level))} · {unit.agentId}
                      {typeof unit.realRuns === 'number'
                        ? ` · ${String(unit.approvedWithoutIntervention ?? 0)}/${String(unit.realRuns)} ${t('spaces.home.autonomyEvidence')}`
                        : null}
                      {typeof unit.technicalFailures === 'number' && unit.technicalFailures > 0
                        ? ` · ${String(unit.technicalFailures)} ${t('spaces.home.autonomyTechnical')}`
                        : null}
                      {unit.coverage === null || unit.coverage === undefined ? null : ` · ${t('spaces.home.autonomyCoverage')} ${String(unit.coverage.read)}`}
                      {unit.period === null || unit.period === undefined
                        ? null
                        : ` · ${unit.period.label ?? `${unit.period.from.slice(0, 10)}..${unit.period.until.slice(0, 10)}`}`}
                    </span>
                  ))}
                </div>
              )}

            {usage === undefined ? null : (
              <div className={styles.tableroWhy} data-autonomy-cost={usage.availability}>
                <strong>{t('spaces.home.autonomyCostTitle')}</strong>{' '}
                {usage.availability === 'unavailable'
                  ? t('spaces.home.autonomyCostUnavailable')
                  : usage.availability === 'partial'
                    ? t('spaces.home.autonomyCostPartial', {
                      cost: usage.cost === null ? '' : usage.cost.toFixed(2),
                      currency: usage.currency ?? '',
                      missing: String(usage.missing),
                    })
                    : t('spaces.home.autonomyCostMeasured', {
                      cost: usage.cost === null ? '' : usage.cost.toFixed(2),
                      currency: usage.currency ?? '',
                      count: String(usage.measured),
                    })}
                {' '}
                {usage.limit === null
                  ? t('spaces.home.autonomyCostNoLimit')
                  : t('spaces.home.autonomyCostLimit', {
                    amount: usage.limit.amount.toFixed(2),
                    currency: usage.limit.currency,
                  })}
              </div>
            )}

            <div className={styles.tableroWhy}>{t('spaces.home.permissionRulesShort')}</div>
            <div className={styles.tableroWhy}>{t('spaces.home.permissionRule')}</div>
          </section>

          <section id="avisos" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.noticesTitle')}</h2>
              <span className={styles.tableroWhy}>{t('spaces.home.noticesMeta')}</span>
            </div>

            <div className={styles.tableroNoticeGrid}>
              {noticesBySeverity.map(bucket => (
                <div className={styles.tableroNoticeCard} key={bucket.level} data-severity={bucket.level}>
                  <div className={styles.tableroNoticeCardHead}>
                    <span>{t(severityKey(bucket.level))}</span>
                    <strong className={bucket.rows.length > 0 ? undefined : styles.tableroInkMuted}>
                      {bucket.rows.length}
                    </strong>
                  </div>
                  <div className={styles.tableroNoticeCardMeta}>
                    {bucket.waiting === 0
                      ? t('spaces.home.severityWaitingNone')
                      : t('spaces.home.severityWaiting', { count: String(bucket.waiting) })}
                  </div>
                  {bucket.rows.slice(0, 2).map(item => (
                    <div className={styles.tableroNoticeItem} key={item.id} title={item.title}>{item.title}</div>
                  ))}
                  {bucket.rows.length > 2 && (
                    <div className={styles.tableroNoticeMore}>
                      {t('spaces.home.severityMore', { count: String(bucket.rows.length - 2) })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {unclassifiedBoard > 0 && (
              <div className={styles.tableroWhy}>
                {t('spaces.home.severityUnclassified', { count: String(unclassifiedBoard) })}
              </div>
            )}

            <div className={styles.tableroNoticeSummary}>
              <div className={styles.tableroNoticePill}>
                <span>{t('spaces.home.noticesBoard')}</span>
                <strong className={mailWaiting.length > 0 ? styles.tableroInkAmber : undefined}>{mailWaiting.length}</strong>
              </div>
              <div className={styles.tableroNoticePill}>
                <span>{t('spaces.home.noticesMail')}</span>
                <strong>{mailNotes.length}</strong>
              </div>
              <div className={styles.tableroNoticePill}>
                <span>{t('spaces.home.noticesDrafts')}</span>
                <strong>{scopedDrafts.length}</strong>
              </div>
            </div>
          </section>

          <section id="correos" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <div>
                <h2>{t('spaces.home.mailTitle')}</h2>
                <div className={styles.tableroSub}>
                  {showAllInbox
                    ? t('spaces.home.mailGeneral', { count: String(allInboxRows.length) })
                    : t('spaces.home.mailScoped', {
                      count: String(scopedInboxMails.length),
                      notes: String(mailNotes.length),
                    })}
                </div>
              </div>
              <div className={styles.tableroBtns}>
                {allInboxRows.length > 0 && (
                  <button
                    type="button"
                    className={styles.tableroLinkBtn}
                    onClick={() => { setShowAllInbox(current => !current); setMailPage(0) }}
                  >
                    {showAllInbox
                      ? t('spaces.home.onlySpace', { space: spaceTitle })
                      : t('spaces.home.mailSeeInbox', { count: String(allInboxRows.length) })}
                  </button>
                )}
                {openEmail !== undefined && (
                  <button type="button" className={styles.tableroLinkBtn} onClick={openEmail}>
                    {t('spaces.home.mailOpen')}
                  </button>
                )}
              </div>
            </div>

            {mailPageRows.length === 0 && mailNotes.length === 0
              ? (
                <div className={`${styles.tableroRow} ${styles.tableroRowCol}`}>
                  <strong>{t('spaces.home.mailEmptyTitle')}</strong>
                  <div className={styles.tableroSub}>
                    {t('spaces.home.mailEmptyBody', { space: spaceTitle })}
                  </div>
                </div>
              )
              : (
                <>
                  <div className={styles.tableroMailList}>
                    {mailPageRows.map((mail) => {
                      const sender = senderOf(mail.from)
                      const senderLabel = sender.name.length > 0 ? sender.name : (mail.from ?? t('cell.none'))
                      return (
                        <div className={styles.tableroMailItem} key={mail.id}>
                          <button
                            type="button"
                            className={styles.tableroMailPick}
                            onClick={() => { openMailPreview(mail) }}
                            title={mail.from ?? undefined}
                          >
                            <span className={styles.mailAvatar} aria-hidden="true">
                              {initialsOf(senderLabel.split('@')[0] ?? senderLabel)}
                            </span>
                            <span className={styles.tableroMailBody}>
                              <span className={styles.tableroMailTop}>
                                {!mail.seen && <span className={styles.mailListDot} aria-hidden="true" />}
                                <strong className={styles.tableroMailFrom}>{senderLabel}</strong>
                                <span className={styles.tableroMailDate}>{mail.date === null ? '' : new Date(mail.date).toLocaleString()}</span>
                              </span>
                              <span className={styles.tableroMailSubject}>{mail.subject ?? t('spaces.home.noSubject')}</span>
                              <span className={styles.tableroMailMeta}>
                                {sender.address.length > 0 && sender.address !== senderLabel ? `${sender.address} · ` : ''}
                                {mail.account ?? ''}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            className={styles.homeFileAction}
                            title={t('spaces.home.iterate')}
                            aria-label={`${t('spaces.home.iterate')}: ${mail.subject ?? mail.id}`}
                            onClick={() => {
                              openMailChat({
                                uid: mail.id,
                                subject: mail.subject,
                                from: mail.from,
                                body: '',
                                attachments: [],
                                spaceId,
                                spaceTitle,
                              })
                            }}
                          >
                            <FlIconBrandLoom size={15} />
                          </button>
                        </div>
                      )
                    })}
                    {mailPageRows.length === 0 && mailNotes.map(entry => (
                      <div className={styles.tableroMailItem} key={entry.id}>
                        <button
                          type="button"
                          className={styles.tableroMailPick}
                          onClick={() => { setMemoryViewing(entry) }}
                        >
                          <span className={styles.mailAvatar} aria-hidden="true">
                            {initialsOf(mailSubject(entry.text))}
                          </span>
                          <span className={styles.tableroMailBody}>
                            <span className={styles.tableroMailTop}>
                              <strong className={styles.tableroMailFrom}>{mailSubject(entry.text)}</strong>
                              <span className={styles.tableroMailDate}>{new Date(entry.createdAt).toLocaleString()}</span>
                            </span>
                            <span className={styles.tableroMailMeta}>{t('spaces.home.noticesMailFigure')}</span>
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                  <TablePager page={mailPage} pages={mailPages} onChange={setMailPage}
                    previous={t('spaces.home.previous')} next={t('spaces.home.next')} of="correos" />
                </>
              )}
          </section>

          <section id="borradores" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <div>
                <h2>{t('spaces.home.draftsCardTitle')}</h2>
                <div className={styles.tableroSub}>
                  {showAllDrafts
                    ? t('spaces.home.draftsAllCount', { count: String(allDraftRows.length) })
                    : t('spaces.home.draftsScoped', { count: String(scopedDrafts.length) })}
                </div>
              </div>
              <div className={styles.tableroBtns}>
                {allDraftRows.length > 0 && (
                  <button
                    type="button"
                    className={styles.tableroLinkBtn}
                    onClick={() => { setShowAllDrafts(current => !current); setDraftPage(0) }}
                  >
                    {showAllDrafts
                      ? t('spaces.home.onlySpace', { space: spaceTitle })
                      : t('spaces.home.draftsSeeAll', { count: String(allDraftRows.length) })}
                  </button>
                )}
                {openEmail !== undefined && (
                  <button type="button" className={styles.tableroLinkBtn} onClick={openEmail}>
                    {t('spaces.home.draftsOpen')}
                  </button>
                )}
              </div>
            </div>

            {draftPageRows.length === 0
              ? (
                <div className={`${styles.tableroRow} ${styles.tableroRowCol}`}>
                  <strong>{t('spaces.home.noDrafts')}</strong>
                  <div className={styles.tableroSub}>
                    {allDraftRows.length > 0
                      ? t('spaces.home.draftsElsewhere', { count: String(allDraftRows.length) })
                      : t('spaces.home.noticesDraftsHint')}
                  </div>
                </div>
              )
              : (
                <>
                  <div className={styles.tableroMailList}>
                    {draftPageRows.map((draft) => {
                      const recipient = senderOf(draft.to[0] ?? null)
                      const shownRecipient = recipient.name.length > 0
                        ? recipient.name
                        : (draft.to[0] ?? t('cell.none'))
                      const snippet = draft.text.replace(/\s+/gu, ' ').trim().slice(0, 120)
                      return (
                        <div className={styles.tableroMailItem} key={draft.id}>
                          <button
                            type="button"
                            className={styles.tableroMailPick}
                            onClick={() => { setPreviewDraft(draft) }}
                            title={draft.to.join(', ')}
                          >
                            <span className={styles.mailAvatar} aria-hidden="true">
                              {initialsOf(shownRecipient.split('@')[0] ?? shownRecipient)}
                            </span>
                            <span className={styles.tableroMailBody}>
                              <span className={styles.tableroMailTop}>
                                <strong className={styles.tableroMailFrom}>{shownRecipient}</strong>
                                {draft.to.length > 1 && (
                                  <span className={`${styles.tableroChip} ${styles.tableroChipMute}`}>
                                    +{draft.to.length - 1}
                                  </span>
                                )}
                                <span className={`${styles.tableroChip} ${styles.tableroChipProp}`}>
                                  {draft.aiText !== null ? t('spaces.home.draftBadgeAi') : t('spaces.home.draftBadgeDraft')}
                                </span>
                                <span className={styles.tableroMailDate}>{new Date(draft.updatedAt).toLocaleString()}</span>
                              </span>
                              <span className={styles.tableroMailSubject}>
                                {draft.subject.length === 0 ? t('spaces.home.noSubject') : draft.subject}
                              </span>
                              {snippet.length > 0 && (
                                <span className={styles.tableroMailSnippet}>{snippet}</span>
                              )}
                              <span className={styles.tableroMailMeta}>
                                {draft.account ?? t('email.primaryAccount')}
                                {draft.attachments.length > 0
                                  ? ` · ${t('email.attachmentCount', { count: String(draft.attachments.length) })}`
                                  : ''}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            className={styles.homeFileAction}
                            title={t('spaces.home.iterate')}
                            aria-label={`${t('spaces.home.iterate')}: ${draft.subject}`}
                            onClick={() => {
                              void openDraftChat(
                                draft.id,
                                t('email.draftSessionTitle', { subject: draft.subject }),
                                { float: true, prompt: t('email.draftSummaryPrompt') },
                              )
                            }}
                          >
                            <FlIconBrandLoom size={15} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                  <TablePager page={draftPage} pages={draftPages} onChange={setDraftPage}
                    previous={t('spaces.home.previous')} next={t('spaces.home.next')} of="borradores" />
                </>
              )}
          </section>

          <section id="archivos" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.docsCardTitle')}</h2>
              <span className={styles.tableroWhy}>
                {files.length} {t('spaces.home.filesCount')} · {members.length} {t('spaces.home.spacesCount')}
              </span>
            </div>

            <div className={styles.tableroRow}>
              <div>
                <strong>{t('spaces.home.filesAvailable')}</strong>
                <div className={styles.tableroSub}>
                  {files.length === 0
                    ? t('spaces.home.noFiles')
                    : `${String(files.length)} ${t('spaces.home.filesCount')} ${t('spaces.home.filesForAgent')}`}
                </div>
              </div>
              <div className={styles.homeFileBar}>
                <SearchBox value={fileQuery} onChange={setFileQuery} placeholder={t('panel.files.search')} label={t('panel.files.search')} />
                {selected !== null && (
                  <button className={styles.tableroBtn} type="button" onClick={() => { setSelected(null) }}>
                    {t('spaces.home.clearSelection')}
                  </button>
                )}
              </div>
            </div>

            {filesError === null ? null : <StateBlock kind="error" title={t('panel.files.loadError')} text={filesError} />}

            {filePageRows.length > 0 && (
              <div className={styles.homeFileList}>
                {filePageRows.map((file) => {
                  const key = `${file.spaceId}\u0000${file.path}`
                  const checked = selected?.spaceId === file.spaceId && selected.path === file.path
                  const metaLine = file.spaceId === spaceId ? file.path : `${file.spaceTitle} · ${file.path}`
                  const stamp = new Date(file.modifiedAt).toLocaleDateString()
                  return (
                    <div className={`${styles.homeFileLine} ${checked ? styles.homeFileLineOn : ''}`} key={key}>
                      <button className={styles.homeFilePick} type="button" aria-pressed={checked}
                        onClick={() => { setSelected(checked ? null : file) }} title={file.path}>
                        <FileKindIcon kind={fileIconKind(file.name)} size={16} />
                        <span className={styles.homeFileName}>
                          {file.name}
                          <span className={styles.homeFileMeta} title={metaLine}>{metaLine}</span>
                        </span>
                      </button>
                      <span className={styles.homeFileDate}>{stamp} · {sizeLabel(file.bytes)}</span>
                      <span className={styles.homeFileTools}>
                        <button className={styles.homeFileAction} type="button" title={t('spaces.home.open')}
                          aria-label={`${t('spaces.home.open')}: ${file.name}`} onClick={() => { openFile(file) }}>
                          <IconRightUpOutline16 size={15} />
                        </button>
                        <button className={styles.homeFileAction} type="button" title={t('panel.files.rename')}
                          aria-label={`${t('panel.files.rename')}: ${file.name}`} onClick={() => { setRenaming({ file, name: file.name }) }}>
                          <IconEditOutline16 size={15} />
                        </button>
                        <button className={styles.homeFileAction} type="button" title={t('spaces.home.move')}
                          aria-label={`${t('spaces.home.move')}: ${file.name}`} onClick={() => { beginMove(file) }}>
                          <IconFolderOpenOutline16 size={15} />
                        </button>
                        <button className={styles.homeFileAction} type="button" title={t('spaces.home.archive')}
                          aria-label={`${t('spaces.home.archive')}: ${file.name}`} onClick={() => { setRemoving(file) }}>
                          <IconArchiveOutline20 size={15} />
                        </button>
                        <button className={styles.homeFileAction} type="button" title={t('spaces.home.iterate')}
                          aria-label={`${t('spaces.home.iterate')}: ${file.name}`} onClick={() => { chat(file.spaceId, file) }}>
                          <FlIconSpaceloom size={15} />
                        </button>
                      </span>
                    </div>
                  )
                })}
              </div>
            )}

            {files.length === 0 && fileQuery.length > 0 && (
              <p className={styles.tableroSub}>{t('panel.files.searchEmpty')}</p>
            )}

            <TablePager page={filePage} pages={filePages} onChange={setFilePage}
              previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.docsLabel')} />

            <div className={styles.tableroWhy}>
              {inherit && inheritedFrom !== null
                ? t('spaces.home.inheritFrom', { space: inheritedFrom })
                : t('spaces.home.ownContext')}{' '}
              {t('spaces.home.independentContext')}
            </div>
          </section>

          <section id="memoria" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.rulesTitle')}</h2>
              <span className={styles.tableroWhy}>{memoryRows.length} · {t('spaces.home.memoryBlockMeta')}</span>
            </div>

            <div className={styles.homeFileBar}>
              <input type="text" value={memoryDraft} placeholder={t('spaces.home.memoryPlaceholder')}
                aria-label={t('spaces.home.memoryPlaceholder')} onChange={(event) => { setMemoryDraft(event.target.value) }} />
              <button className={`${styles.tableroBtn} ${styles.tableroBtnDir}`} type="button" disabled={memoryDraft.trim().length === 0}
                onClick={() => {
                  const text = memoryDraft.trim()
                  if (text.length === 0) return
                  remember(text, spaceId)
                  setMemoryDraft('')
                  setMemoryReload(current => current + 1)
                }}>
                {t('spaces.home.memoryAdd')}
              </button>
            </div>

            {memoryRows.length === 0
              ? (
                <div className={`${styles.tableroRow} ${styles.tableroRowCol}`}>
                  <strong>{t('spaces.home.memoryEmpty')}</strong>
                  <div className={styles.tableroSub}>{t('spaces.home.memoryHint')}</div>
                </div>
              )
              : (
                <>
                  <div className={styles.homeMemoryList}>
                    {memoryPageRows.map(entry => (
                      <div className={styles.homeMemoryRow} key={entry.id}>
                        <span className={styles.homeMemoryText} title={entry.text}>«{mailSubject(entry.text)}»</span>
                        <span className={styles.homeMemoryOrigin} title={memoryOrigin(entry)}>{memoryOrigin(entry)}</span>
                        <span className={styles.homeMemoryActions}>
                          <button className={styles.homeFileAction} type="button" title={t('spaces.home.memoryOpen')}
                            aria-label={`${t('spaces.home.memoryOpen')}: ${mailSubject(entry.text)}`}
                            onClick={() => { setMemoryViewing(entry) }}>
                            <IconEyeOutline16 size={15} />
                          </button>
                          {entry.shared === true && entry.canDelete !== true
                            ? null
                            : (
                              <button className={styles.homeFileAction} type="button" title={t('action.delete')}
                                aria-label={`${t('action.delete')}: ${mailSubject(entry.text)}`}
                                onClick={() => { removeMemoryEntry(entry.id) }}>
                                <IconTrashOutline16 size={15} />
                              </button>
                            )}
                        </span>
                      </div>
                    ))}
                  </div>
                  <TablePager page={memoryPage} pages={memoryPages} onChange={setMemoryPage}
                    previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.memoryLabel')} />
                </>
              )}

            <div className={styles.tableroRow}>
              <div>
                <strong>{t('spaces.home.agentProposals')}</strong>
                <div className={styles.tableroSub}>{t('spaces.home.agentProposalsHint')}</div>
              </div>
              <button
                type="button"
                className={`${styles.tableroBtn} ${styles.tableroBtnApr}`}
                onClick={() => {
                  if (props.openMemory !== undefined) props.openMemory()
                  else chat(spaceId, null)
                }}
              >
                {t('spaces.home.reviewProposals')}
              </button>
            </div>
          </section>
        </div>

        <section id="agentes" className={styles.tableroSectionBlock}>
          <div className={styles.tableroCardHead}>
            <h2>{t('spaces.home.catalogTitle')}</h2>
            <span className={styles.tableroWhy}>{t('spaces.home.catalogHint')}</span>
          </div>
          <div className={styles.tableroGrid2}>
            <article className={`${styles.tableroCard} ${styles.tableroCardScroll}`}>
              <header className={styles.tableroCardHead}>
                <h3 className={styles.homeCardTitle}>{t('spaces.home.agentsCardTitle')}</h3>
                <span className={styles.tableroChipMute}>{agentCatalogRows.length}</span>
              </header>
              {agentPageRows.length === 0
                ? <p className={styles.tableroSub}>{t('spaces.home.agentsEmpty')}</p>
                : (
                  <table className={`${styles.homeTable} ${styles.homeTableCompact}`}>
                    <thead>
                      <tr>
                        <th scope="col">{t('spaces.home.colName')}</th>
                        <th scope="col">{t('spaces.home.colPermission')}</th>
                        <th scope="col">{t('spaces.home.colActions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {agentPageRows.map((row) => {
                        const level = agentPermissionOf(row.id)
                        return (
                          <tr key={row.id}>
                            <td>
                              <div className={styles.homeListItemMain}>{row.name}</div>
                              <div className={styles.homeListItemMeta}>{row.detail}</div>
                            </td>
                            <td>
                              <div className={`${styles.homeSegmented} ${styles.homeSegmentedTight}`}
                                role="group" aria-label={`${t('spaces.home.colPermission')}: ${row.name}`}>
                                {(['propone', 'supervisado', 'automatico'] as const).map(option => (
                                  <button className={`${styles.homeSegment} ${option === level ? styles.homeSegmentOn : ''}`}
                                    type="button" key={option} aria-pressed={option === level}
                                    onClick={() => { if (option !== level) changePermission(row.id, option) }}>
                                    {permissionLabel(t, option)}
                                  </button>
                                ))}
                              </div>
                            </td>
                            <td>
                              <div className={styles.homeFileTools}>
                                <button className={styles.homeFileAction} type="button" title={t('action.edit')}
                                  aria-label={`${t('action.edit')}: ${row.name}`} onClick={() => { editAgent(row.id) }}>
                                  <IconEditOutline16 size={15} />
                                </button>
                                <button className={`${styles.homeSwitch} ${row.active ? styles.homeSwitchOn : ''}`}
                                  type="button" role="switch" aria-checked={row.active} disabled={!row.active}
                                  title={row.active ? t('spaces.home.deactivate') : t('spaces.home.agentInactive')}
                                  aria-label={`${t('spaces.home.deactivate')}: ${row.name}`}
                                  onClick={() => { deactivateCatalogAgent(row.id) }}>
                                  <span className={styles.homeSwitchThumb} aria-hidden="true" />
                                </button>
                                <button className={styles.homeFileAction} type="button" title={t('action.delete')}
                                  aria-label={`${t('action.delete')}: ${row.name}`}
                                  onClick={() => { setCatalogRemoving({ kind: 'agent', id: row.id, name: row.name }) }}>
                                  <IconTrashOutline16 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              <TablePager page={agentPage} pages={agentPages} onChange={setAgentPage}
                previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.agentsLabel')} />
            </article>

            <article className={`${styles.tableroCard} ${styles.tableroCardScroll}`}>
              <header className={styles.tableroCardHead}>
                <h3 className={styles.homeCardTitle}>{t('spaces.home.skillsCardTitle')}</h3>
                <span className={styles.tableroChipMute}>{skillCatalogRows.length}</span>
              </header>
              {skillPageRows.length === 0
                ? <p className={styles.tableroSub}>{t('spaces.home.skillsCatalogEmpty')}</p>
                : (
                  <table className={`${styles.homeTable} ${styles.homeTableCompact}`}>
                    <thead>
                      <tr>
                        <th scope="col">{t('spaces.home.colName')}</th>
                        <th scope="col">{t('spaces.home.skillOriginCol')}</th>
                        <th scope="col">{t('spaces.home.colActions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {skillPageRows.map(row => (
                        <tr key={row.id}>
                          <td>
                            <div className={styles.homeListItemMain}>{row.name}</div>
                          </td>
                          <td>
                            <span className={`${styles.tableroChip} ${styles.tableroChipMute}`}>{row.detail}</span>
                          </td>
                          <td>
                            <div className={styles.homeFileTools}>
                              <button className={styles.homeFileAction} type="button" title={t('action.edit')}
                                aria-label={`${t('action.edit')}: ${row.name}`} onClick={() => { editSkill(row.id) }}>
                                <IconEditOutline16 size={15} />
                              </button>
                              <button className={styles.homeFileAction} type="button" title={t('action.delete')}
                                aria-label={`${t('action.delete')}: ${row.name}`}
                                onClick={() => { setCatalogRemoving({ kind: 'skill', id: row.id, name: row.name }) }}>
                                <IconTrashOutline16 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              <TablePager page={skillPage} pages={skillPages} onChange={setSkillPage}
                previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.skillsLabel')} />
            </article>
          </div>
        </section>

        <div className={styles.tableroGrid2}>
          <section id="workflows" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.workflowsTitle')}</h2>
              <span className={styles.tableroChipMute}>{workflowRows.length}</span>
            </div>
            {workflowPageRows.length === 0
              ? (
                <div className={styles.tableroRow}>
                  <div>
                    <strong>{t('spaces.home.workflowsEmpty')}</strong>
                    <div className={styles.tableroSub}>{t('spaces.home.workflowsNote')}</div>
                  </div>
                </div>
              )
              : workflowPageRows.map(flow => (
                <div className={styles.tableroRow} key={flow.id}>
                  <div>
                    <strong>{flow.name}</strong>
                    <div className={styles.tableroSub}>
                      {flow.spaceId === null
                        ? t('spaces.home.workflowPersonal')
                        : byId.get(flow.spaceId)?.title ?? t('spaces.home.workflowPersonal')}
                      {' · '}
                      {flow.version}
                      {' · '}
                      <span className={`${styles.tableroChip} ${flow.status === 'active' ? styles.tableroChipOk : styles.tableroChipMute}`}>
                        {flow.status}
                      </span>
                    </div>
                  </div>
                  <div className={styles.tableroBtns}>
                    <button className={styles.tableroBtn} type="button" onClick={() => { toggleWorkflow(flow) }}>
                      {flow.status === 'active' ? t('spaces.home.pause') : t('spaces.home.activate')}
                    </button>
                    <button className={styles.tableroBtn} type="button"
                      onClick={() => { openWorkflow(flow.id, flow.spaceId) }}>
                      {t('action.edit')}
                    </button>
                    <button className={styles.danger} type="button" onClick={() => { setWorkflowRemoving(flow) }}>
                      {t('action.delete')}
                    </button>
                  </div>
                </div>
              ))}
            <TablePager page={workflowPage} pages={workflowPages} onChange={setWorkflowPage}
              previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.workflows')} />
          </section>

          <section id="sesiones" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.sessionsTitle')}</h2>
              <span className={styles.tableroWhy}>{sessionTotal} · {t('spaces.home.sessionsMeta')}</span>
            </div>
            <div className={styles.homeFileBar}>
              <SearchBox value={sessionSearch} onChange={(value) => { setSessionSearch(value); setSessionHits(null) }}
                placeholder={t('spaces.home.sessionsSearchPlaceholder')} label={t('spaces.home.sessionsSearchPlaceholder')} />
              <button className={styles.tableroBtn} type="button" disabled={sessionSearching || sessionSearch.trim().length === 0}
                onClick={runSessionSearch}>
                {sessionSearching ? t('state.loading') : t('spaces.home.sessionsSearch')}
              </button>
            </div>
            {sessionSearchError === null
              ? null
              : <StateBlock kind="error" title={t('spaces.home.sessionsSearchError')} text={sessionSearchError} />}
            {sessionHits === null
              ? null
              : sessionHits.length === 0
                ? <p className={styles.tableroSub}>{t('spaces.home.sessionsNoResults')}</p>
                : sessionHits.map(hit => (
                  <button className={styles.homeSessionHit} type="button" key={`${hit.spaceId}:${hit.sessionId}`}
                    onClick={() => { openSession(hit.sessionId) }}>
                    <span className={styles.homeListItemMain}>{hit.title.length === 0 ? hit.sessionId : hit.title}</span>
                    <span className={styles.homeSnippet}>{hit.snippet}</span>
                    <span className={styles.homeListItemMeta}>
                      {byId.get(hit.spaceId)?.title ?? ''} · {new Date(hit.at).toLocaleString()}
                    </span>
                  </button>
                ))}
            <div className={styles.tableroCardHead}>
              <strong className={styles.tableroSub}>{t('spaces.home.sessionsRecent')}</strong>
              <span className={styles.tableroWhy}>{t('spaces.home.sessionsOpen')}</span>
            </div>
            {sessionTotal === 0
              ? <p className={styles.tableroSub}>{t('spaces.home.noSessions')}</p>
              : (
                <>
                  <div className={styles.homeScrollList}>
                    {sessionPageRows.map(row => (
                      <div className={`${styles.tableroRow} ${styles.tableroRowCol}`} key={row.space.id}>
                        <div className={styles.tableroWhy}>
                          {row.space.id === spaceId ? t('spaces.home.inThisSpace') : row.space.title} · {row.count}
                        </div>
                        {row.recent.length === 0
                          ? <div className={styles.tableroSub}>{t('spaces.home.noRecent')}</div>
                          : row.recent.map(session => (
                            <button className={styles.homeSessionLink} type="button" key={session.id}
                              title={session.displayTitle}
                              onClick={() => { openSession(session.id) }}>
                              {session.displayTitle}
                            </button>
                          ))}
                      </div>
                    ))}
                  </div>
                  <TablePager page={sessionPage} pages={sessionPages} onChange={setSessionPage}
                    previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.sessionsLabel')} />
                </>
              )}
          </section>
        </div>

        <div className={styles.tableroGrid2}>
          <section id="conectados" className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.linksTitle')}</h2>
              <span className={styles.tableroWhy}>
                {linkedSpaces.length} / {linkCandidates.length}
              </span>
            </div>
            <div className={styles.homeFileBar}>
              <SearchBox value={linkQuery} onChange={setLinkQuery}
                placeholder={t('spaces.home.linksFilter')} label={t('spaces.home.linksFilter')} />
              <span className={styles.tableroWhy}>{t('spaces.home.linksLegend')}</span>
            </div>
            {linkCandidates.length === 0
              ? (
                <p className={styles.tableroSub}>
                  {linkQuery.trim().length === 0 ? t('spaces.home.linksEmpty') : t('panel.files.searchEmpty')}
                </p>
              )
              : (
                <div className={styles.homeScroll}>
                  {linkGroups.map(group => (
                    <div className={styles.homeLinkGroup} key={group.title}>
                      <div className={styles.homeLinkGroupTitle}>{group.title}</div>
                      {group.rows.map(choice => (
                        <label className={`${styles.homeLinkRow} ${choice.connected ? styles.homeLinkRowOn : ''}`} key={choice.id}>
                          <input type="checkbox" checked={choice.connected} disabled={linkBusy}
                            onChange={() => { toggleLink(choice) }} />
                          <span className={styles.homeLinkName}>
                            {choice.title}
                            <span className={styles.homeListItemMeta}>
                              {choice.parentTitle === null
                                ? t('spaces.home.linksRoot')
                                : `${t('spaces.home.linksInside')} ${choice.parentTitle}`}
                            </span>
                          </span>
                          {choice.shared ? <span className={`${styles.tableroChip} ${styles.tableroChipMute}`}>{t('spaces.home.linkShared')}</span> : null}
                          <span className={`${styles.tableroChip} ${choice.connected ? styles.tableroChipOk : styles.tableroChipMute}`}>
                            {choice.connected ? t('spaces.home.linkConnected') : t('spaces.home.linkDisconnected')}
                          </span>
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            <div className={styles.tableroWhy}>{t('spaces.home.linksEffect')}</div>
          </section>

          <section className={styles.tableroCard}>
            <div className={styles.tableroCardHead}>
              <h2>{t('spaces.home.subspaces')}</h2>
              <div className={styles.tableroBtns}>
                <span className={styles.tableroChipMute}>{directChildren.length}</span>
                <button
                  className={styles.tableroBtn}
                  type="button"
                  onClick={() => { setSubName(''); setSubAgent(agentId); setSubInherit(true); setSubOpen(true) }}
                >
                  {t('spaces.newSubspace')}
                </button>
              </div>
            </div>
            {directChildren.length === 0
              ? <p className={styles.tableroSub}>{t('spaces.home.noSubspaces')}</p>
              : (
                <>
                  <div className={styles.homeSubGrid}>
                    {subPageRows.map(space => (
                      <button className={styles.homeSubCard} type="button" key={space.id} onClick={() => { onOpenSpace(space.id) }}>
                        <span className={styles.homeSubTitle}>{space.title}</span>
                        <span className={styles.tableroSub}>{spaceAgentName(space)}</span>
                        <span className={styles.tableroWhy}>{cleanFolderLabel(space.folderPath, space.title)}</span>
                        <span className={styles.homeSubOpen}>{t('spaces.home.openBoard')} →</span>
                      </button>
                    ))}
                  </div>
                  <TablePager page={subPage} pages={subPages} onChange={setSubPage}
                    previous={t('spaces.home.previous')} next={t('spaces.home.next')} of={t('spaces.home.subLabel')} />
                </>
              )}
          </section>
        </div>

        <section id="ajustes" className={styles.tableroSectionBlock}>
          <div className={styles.tableroCardHead}>
            <h2>{t('spaces.home.settingsTitle')}</h2>
            <span className={styles.tableroWhy} title={self?.folderPath ?? ''}>
              {cleanFolderLabel(self?.folderPath ?? '', spaceTitle)}
            </span>
          </div>
          <div className={styles.tableroGrid2}>
            <article className={styles.tableroCard}>
              <header className={styles.tableroCardHead}>
                <h3 className={styles.homeCardTitle}>{t('where.title')}</h3>
                <span className={styles.tableroWhy}>{t('where.subtitle')}</span>
              </header>
              <p className={styles.tableroWhy}>{t('where.text')}</p>
              <div className={styles.tableroBtns}>
                <button className={styles.primary} type="button" onClick={openWhereItWent}>{t('where.open')}</button>
              </div>
            </article>
            <article className={styles.tableroCard}>
              <header className={styles.tableroCardHead}>
                <h3 className={styles.homeCardTitle}>{t('spaces.home.config')}</h3>
                <span className={styles.tableroWhy}>
                  {workspace.kind === 'ready' && workspace.value.registered
                    ? `${workspace.value.title ?? ''} · ${String(workspace.value.sessions)} ${t('spaces.home.conversations')}`
                    : t('spaces.noWorkspace')}
                </span>
              </header>
              <Field label={t('field.name')}><input type="text" value={title} onChange={(event) => { setTitle(event.target.value) }} /></Field>
              <Field label={t('field.parent')} hint={t('spaces.moveHint')}>
                <select value={parentDraft} onChange={(event) => { setParentDraft(event.target.value) }}>
                  <option value="">{t('spaces.noParent')}</option>
                  {parentOptions.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
                </select>
              </Field>
              <Field label={t('spaces.folder')}><span className={styles.cellMuted}>{self?.folderPath ?? ''}</span></Field>
              <Field label={t('col.agent')}>
                <select value={agentId} onChange={(event) => { setAgentId(event.target.value) }}>
                  <option value="">{t('spaces.noAgent')}</option>
                  {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
                </select>
              </Field>
              <Field label={t('field.inherit')} hint={t('spaces.inheritHint')}>
                <select value={inherit ? 'yes' : 'no'} onChange={(event) => { setInherit(event.target.value === 'yes') }}>
                  <option value="yes">{t('spaces.inheritYes')}</option>
                  <option value="no">{t('spaces.inheritNo')}</option>
                </select>
              </Field>
              <Field label={t('field.prompt')} hint={t('spaces.promptHint')}>
                <textarea value={prompt} onChange={(event) => { setPrompt(event.target.value) }} />
              </Field>
              <div className={styles.tableroBtns}>
                <button className={`${styles.tableroBtn} ${styles.tableroBtnPri}`} type="button" disabled={saving} onClick={save}>
                  {saving ? t('state.loading') : t('action.save')}
                </button>
                <button className={styles.tableroBtn} type="button" onClick={() => { setSubName(''); setSubAgent(agentId); setSubInherit(true); setSubOpen(true) }}>
                  {t('spaces.newSubspace')}
                </button>
                <button className={styles.danger} type="button" onClick={() => { setConfirmDelete(true) }}>
                  {t('action.delete')}
                </button>
              </div>
            </article>

            <article className={styles.tableroCard}>
              <header className={styles.tableroCardHead}>
                <h3 className={styles.homeCardTitle}>{t('spaces.sharedWith')}</h3>
                <button className={styles.tableroBtn} type="button" onClick={() => { beginGrant() }}>{t('spaces.home.share')}</button>
              </header>
              {grants.length === 0
                ? <p className={styles.tableroSub}>{t('spaces.noSharedWith')}</p>
                : grants.map(grant => (
                  <div className={styles.tableroRow} key={grant.id}>
                    <div>
                      <strong>{grant.granteeEmail}</strong>
                      <div className={styles.tableroSub}>{grant.permissions.map(permission => sharePermissionLabel(t, permission)).join(', ')}</div>
                    </div>
                    <div className={styles.tableroBtns}>
                      <button className={styles.tableroBtn} type="button" onClick={() => { beginGrant(grant) }}>{t('spaces.editPermissions')}</button>
                      <button className={styles.tableroBtn} type="button" onClick={() => { removeGrant(grant.id) }}>{t('action.delete')}</button>
                    </div>
                  </div>
                ))}
              <div className={styles.tableroWhy}>{t('spaces.sharedWithHint')}</div>
              <header className={styles.tableroCardHead}>
                <h4 className={styles.homeCardTitle}>{t('spaces.sharedSessions')}</h4>
                <span className={styles.tableroWhy}>{t('spaces.sharedSessionsHint')}</span>
              </header>
              {shared.length === 0
                ? <p className={styles.tableroSub}>{t('spaces.noSharedSessions')}</p>
                : shared.map(session => (
                  <div className={styles.tableroRow} key={`${session.ownerId}:${session.sessionId}`}>
                    <div>
                      <strong>{session.title}</strong>
                      <div className={styles.tableroSub}>{session.ownerId} · {String(session.messageCount)}</div>
                    </div>
                    <div className={styles.tableroBtns}>
                      <button className={styles.tableroBtn} type="button" onClick={() => { openSession(session.sessionId) }}>{t('spaces.viewSession')}</button>
                      <button className={styles.tableroBtn} type="button" onClick={() => {
                        void sessionsShare.remove(session.spaceId, session.ownerId, session.sessionId).then((result) => {
                          if (result.ok) setShared(result.value)
                        })
                      }}>{t('action.delete')}</button>
                    </div>
                  </div>
                ))}
            </article>
          </div>
        </section>

        <footer className={styles.tableroLegend}>
          <span><i className={`${styles.tableroSwatch} ${styles.tableroSwatchDir}`} aria-hidden="true" /> {t('spaces.home.legendDirect')}</span>
          <span><i className={`${styles.tableroSwatch} ${styles.tableroSwatchApr}`} aria-hidden="true" /> {t('spaces.home.legendApprove')}</span>
          <span>{t('spaces.home.legendBlocked')}</span>
        </footer>
        </>) : null}
        {configure
          ? null
          : <p className={styles.tableroLegend}>{t('spaces.home.footer')}</p>}
      </div>

      <Modal
        open={previewMail !== null}
        onClose={() => { setPreviewMail(null) }}
        title={previewMail?.subject ?? t('email.read')}
        closeLabel={t('action.close')}
        className={styles.homeViewerDialog ?? ''}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setPreviewMail(null) }}>
              {t('action.close')}
            </button>
            {previewMail !== null && previewMail.source !== 'mcp' && (
              <button
                className={styles.secondary}
                type="button"
                onClick={() => {
                  const target = previewMail
                  void emailMarkSeen(target.id, target.seen !== true).then((result) => {
                    if (!result.ok) { setMessage(result.error.message); return }
                    setPreviewMail(current => current === null ? null : { ...current, seen: current.seen !== true })
                    setInboxReload(current => current + 1)
                  }).catch((cause: unknown) => { setMessage(String(cause)) })
                }}
              >
                {previewMail.seen === true ? t('email.markUnread') : t('email.markRead')}
              </button>
            )}
            {previewMail !== null && previewMail.source !== 'mcp' && (
              <button
                className={styles.secondary}
                type="button"
                onClick={() => {
                  const target = previewMail
                  void emailTrash(target.id, target.from ?? undefined, target.subject ?? undefined).then((result) => {
                    if (!result.ok) { setMessage(result.error.message); return }
                    setPreviewMail(null)
                    setInboxReload(current => current + 1)
                    setNotice(t('email.trashed'))
                  }).catch((cause: unknown) => { setMessage(String(cause)) })
                }}
              >
                {t('email.trash')}
              </button>
            )}
            {openEmail !== undefined && (
              <button className={styles.secondary} type="button" onClick={() => { setPreviewMail(null); openEmail() }}>
                {t('spaces.home.openInMail')}
              </button>
            )}
            {previewMail !== null && (
              <button
                className={styles.primary}
                type="button"
                onClick={() => {
                  const target = previewMail
                  const content = previewBody.content
                  setPreviewMail(null)
                  openMailChat({
                    uid: target.id,
                    subject: target.subject,
                    from: target.from,
                    body: content.kind === 'ready' ? content.value.text : '',
                    attachments: content.kind === 'ready' ? content.value.attachments.map(att => att.name) : [],
                    spaceId,
                    spaceTitle,
                  })
                }}
              >
                {t('spaces.home.iterate')}
              </button>
            )}
          </>
        )}
      >
        {previewMail === null ? null : <MailBodyView mail={previewMail} body={previewBody} t={t} />}
      </Modal>

      <Modal
        open={previewDraft !== null}
        onClose={() => { setPreviewDraft(null) }}
        title={previewDraft === null || previewDraft.subject.length === 0 ? t('email.draft') : previewDraft.subject}
        closeLabel={t('action.close')}
        className={styles.homeViewerDialog ?? ''}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setPreviewDraft(null) }}>
              {t('action.close')}
            </button>
            {openEmail !== undefined && (
              <button className={styles.secondary} type="button" onClick={() => { setPreviewDraft(null); openEmail() }}>
                {t('spaces.home.editSendInMail')}
              </button>
            )}
            {previewDraft !== null && (
              <button
                className={styles.primary}
                type="button"
                onClick={() => {
                  const target = previewDraft
                  setPreviewDraft(null)
                  void openDraftChat(
                    target.id,
                    t('email.draftSessionTitle', { subject: target.subject }),
                    { float: true, prompt: t('email.draftSummaryPrompt') },
                  )
                }}
              >
                {t('spaces.home.iterate')}
              </button>
            )}
          </>
        )}
      >
        {previewDraft !== null && (
          <>
            <div className={styles.tableroPreviewMeta}>
              <div><strong>{t('email.from')}:</strong> {previewDraft.account ?? t('email.primaryAccount')}</div>
              <div><strong>{t('field.to')}:</strong> {previewDraft.to.join(', ') || t('cell.none')}</div>
              {previewDraft.cc.length > 0 && <div><strong>{t('field.cc')}:</strong> {previewDraft.cc.join(', ')}</div>}
              <div><strong>{t('email.date')}:</strong> {new Date(previewDraft.updatedAt).toLocaleString()}</div>
            </div>
            <pre className={styles.homeViewerText}>{previewDraft.text}</pre>
          </>
        )}
      </Modal>

      <Modal open={workflowRemoving !== null} onClose={() => { setWorkflowRemoving(null) }}
        title={t('spaces.home.removeWorkflowTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setWorkflowRemoving(null) }}>{t('action.cancel')}</button>
            <button className={styles.danger} type="button" onClick={removeWorkflowRow}>{t('action.delete')}</button>
          </>
        )}>
        <p>{workflowRemoving?.name ?? ''} · {t('spaces.home.removeWorkflowQuestion')}</p>
      </Modal>

      <Modal open={memoryViewing !== null} onClose={() => { setMemoryViewing(null) }}
        title={t('spaces.home.memoryViewTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setMemoryViewing(null) }}>{t('action.close')}</button>
            {memoryViewing === null || (memoryViewing.shared === true && memoryViewing.canDelete !== true)
              ? null
              : (
                <button className={styles.danger} type="button" onClick={() => { removeMemoryEntry(memoryViewing.id) }}>
                  {t('action.delete')}
                </button>
              )}
          </>
        )}>
        {memoryViewing === null
          ? null
          : (
            <>
              <p className={styles.homeMemoryFull}>{memoryViewing.text}</p>
              <p className={styles.homeMeta}>{memoryOrigin(memoryViewing)}</p>
            </>
          )}
      </Modal>

      <Modal open={agentDraft !== null} onClose={() => { setAgentDraft(null) }}
        title={t('spaces.home.agentModalTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setAgentDraft(null) }}>{t('action.cancel')}</button>
            <button className={styles.primary} type="button" onClick={saveAgentDraft}>{t('action.save')}</button>
          </>
        )}>
        <Field label={t('field.name')}>
          <input type="text" value={agentDraft?.name ?? ''}
            onChange={(event) => { setAgentDraft(current => current === null ? null : { ...current, name: event.target.value }) }} />
        </Field>
        <Field label={t('spaces.home.agentResponsibility')} hint={t('spaces.home.agentResponsibilityHint')}>
          <textarea value={agentDraft?.responsibility ?? ''}
            onChange={(event) => {
              setAgentDraft(current => current === null ? null : { ...current, responsibility: event.target.value })
            }} />
        </Field>
        <Field label={t('spaces.home.agentSkills')} hint={t('spaces.home.agentSkillsHint')}>
          <input type="text" value={agentDraft?.skills ?? ''}
            onChange={(event) => { setAgentDraft(current => current === null ? null : { ...current, skills: event.target.value }) }} />
        </Field>
      </Modal>

      <Modal open={skillDraft !== null} onClose={() => { setSkillDraft(null) }}
        title={t('spaces.home.skillModalTitle')} closeLabel={t('action.close')}
        className={styles.homeViewerDialog ?? ''}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setSkillDraft(null) }}>{t('action.cancel')}</button>
            <button className={styles.primary} type="button" onClick={saveSkillDraft}>{t('action.save')}</button>
          </>
        )}>
        <p className={styles.homeNote}>{skillDraft?.name ?? ''} · {t('spaces.home.skillFile')}</p>
        <Field label={t('spaces.home.skillFileLabel')}>
          <textarea className={styles.homeSkillEditor} value={skillDraft?.markdown ?? ''}
            onChange={(event) => { setSkillDraft(current => current === null ? null : { ...current, markdown: event.target.value }) }} />
        </Field>
      </Modal>

      <Modal open={catalogRemoving !== null} onClose={() => { setCatalogRemoving(null) }}
        title={t('spaces.home.removeCatalogTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setCatalogRemoving(null) }}>{t('action.cancel')}</button>
            <button className={styles.danger} type="button" onClick={confirmCatalogRemove}>{t('action.delete')}</button>
          </>
        )}>
        <p>{catalogRemoving === null ? '' : catalogRemoving.name} · {t('spaces.home.removeCatalogQuestion')}</p>
      </Modal>

      <Modal open={viewing !== null} onClose={() => { setViewing(null) }} title={t('spaces.home.viewerTitle')} closeLabel={t('action.close')}
        className={styles.homeViewerDialog ?? ''}
        footer={(
          <>
            {viewing === null || !isDesktopApplication()
              ? null
              : <button className={styles.ghost} type="button" onClick={() => { openNativeFile(viewing) }}>{t('spaces.home.openOnComputer')}</button>}
            <button className={styles.ghost} type="button" onClick={() => { setViewing(null) }}>{t('action.close')}</button>
            {viewerContent === null || viewerUrl === null
              ? null
              : (
                <button className={viewerPreviewable ? styles.secondary : styles.primary} type="button" onClick={downloadViewer}>
                  {t('spaces.home.download')}
                </button>
              )}
            {viewing === null
              ? null
              : <button className={styles.primary} type="button" onClick={() => { chat(viewing.spaceId, viewing); setViewing(null) }}>
                {t('spaces.home.iterate')}
              </button>}
          </>
        )}>
        {viewing === null ? null : <p className={styles.homeViewerPath}>{viewing.spaceTitle} / {viewing.path}</p>}
        {viewerLoading && <StateBlock kind="loading" title={t('spaces.home.viewerLoading')} />}
        {viewerError === null
          ? null
          : (
            <div className={styles.homeViewerError}>
              <StateBlock kind="error" title={t('panel.files.loadError')} text={viewerError} />
              <button className={styles.secondary} type="button" onClick={() => { if (viewing !== null) openFile(viewing) }}>
                {t('action.retry')}
              </button>
            </div>
          )}
        {viewerContent === null || viewerLoading || viewerError !== null
          ? null
          : viewerText
            ? (viewerMarkdown
              ? (
                <div className={styles.homeViewerMarkdown}>
                  <MarkdownText text={viewerContent.text} labels={viewerMarkdownLabels} />
                </div>
              )
              : <pre className={styles.homeViewerText}>{viewerContent.text}</pre>)
            : viewerImage
              ? <img className={styles.homeViewerImage} src={viewerUrl ?? undefined} alt={viewerContent.name} />
              : viewerPdf
                ? <iframe className={styles.homeViewerFrame} src={viewerUrl ?? undefined} title={viewerContent.name} />
                : viewerVideo
                  ? <video className={styles.homeViewerMedia} src={viewerUrl ?? undefined} controls />
                  : viewerAudio
                    ? <audio className={styles.homeViewerMedia} src={viewerUrl ?? undefined} controls />
                    : <p className={styles.homeAlertBox}>{t('spaces.home.viewerNoPreview')}</p>}
      </Modal>

      <Modal open={renaming !== null} onClose={() => { setRenaming(null) }} title={t('panel.files.renameTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setRenaming(null) }}>{t('action.cancel')}</button>
            <button className={styles.primary} type="button" onClick={submitRename}>{t('action.save')}</button>
          </>
        )}>
        <Field label={t('field.name')}>
          <input type="text" value={renaming?.name ?? ''}
            onChange={(event) => { setRenaming(current => current === null ? null : { ...current, name: event.target.value }) }} />
        </Field>
      </Modal>

      <Modal open={moving !== null} onClose={() => { setMoving(null) }} title={t('spaces.home.moveTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setMoving(null) }}>{t('action.cancel')}</button>
            <button className={styles.primary} type="button" onClick={submitMove}>{t('spaces.home.move')}</button>
          </>
        )}>
        <p className={styles.homeNote}>{moving === null ? '' : `${moving.spaceTitle} / ${moving.path}`}</p>
        <Field label={t('spaces.home.destination')}>
          <select value={moveTarget} onChange={(event) => { setMoveTarget(event.target.value); setMoveDir('') }}>
            {spaces.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
          </select>
        </Field>
        <Field label={t('spaces.home.destinationFolder')}>
          <select value={moveDir} onChange={(event) => { setMoveDir(event.target.value) }}>
            <option value="">{t('spaces.home.rootFolder')}</option>
            {moveDirs.map(dir => <option key={dir} value={dir}>{dir}</option>)}
          </select>
        </Field>
      </Modal>

      <Modal open={removing !== null} onClose={() => { setRemoving(null) }} title={t('spaces.home.archiveTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setRemoving(null) }}>{t('action.cancel')}</button>
            <button className={styles.tableroBtn} type="button" onClick={submitArchive}>{t('spaces.home.archive')}</button>
          </>
        )}>
        <p>{removing === null ? '' : `${removing.spaceTitle} / ${removing.path}`} · {t('spaces.home.archiveQuestion')}</p>
      </Modal>

      <Modal open={confirmDelete} onClose={() => { setConfirmDelete(false) }} title={t('spaces.home.deleteTitle')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setConfirmDelete(false) }}>{t('action.cancel')}</button>
            <button className={styles.danger} type="button" onClick={() => { deleteSpace(spaceId); setConfirmDelete(false); onBack() }}>{t('action.delete')}</button>
          </>
        )}>
        <p>{t('spaces.home.deleteQuestion')}</p>
      </Modal>

      <Modal open={subOpen} onClose={() => { setSubOpen(false) }} title={t('spaces.newSubspace')} closeLabel={t('action.close')}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setSubOpen(false) }}>{t('action.cancel')}</button>
            <button className={styles.primary} type="button" onClick={() => {
              const name = subName.trim().length === 0 ? t('spaces.untitled') : subName.trim()
              createSpace(name, subAgent.length === 0 ? null : subAgent, spaceId, subInherit)
              setSubOpen(false)
              setNotice(t('spaces.home.subCreated'))
            }}>{t('action.create')}</button>
          </>
        )}>
        <Field label={t('field.name')}>
          <input type="text" value={subName} onChange={(event) => { setSubName(event.target.value) }} />
        </Field>
        <Field label={t('col.agent')}>
          <select value={subAgent} onChange={(event) => { setSubAgent(event.target.value) }}>
            <option value="">{t('spaces.noAgent')}</option>
            {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
        </Field>
        <Field label={t('field.inherit')} hint={t('spaces.inheritHint')}>
          <select value={subInherit ? 'yes' : 'no'} onChange={(event) => { setSubInherit(event.target.value === 'yes') }}>
            <option value="yes">{t('spaces.inheritYes')}</option>
            <option value="no">{t('spaces.inheritNo')}</option>
          </select>
        </Field>
      </Modal>

      <Modal open={grantOpen} onClose={() => { setGrantOpen(false) }} title={t('spaces.editPermissions')} closeLabel={t('action.close')}
        className={styles.shareDialogWide ?? ''}
        footer={(
          <>
            <button className={styles.ghost} type="button" onClick={() => { setGrantOpen(false) }}>{t('action.cancel')}</button>
            <button className={styles.primary} type="button" onClick={saveGrant}>{t('action.save')}</button>
          </>
        )}>
        <Field label={t('wf.share.email')}>
          <input type="email" value={grantEmail} readOnly={grants.some(grant => grant.granteeEmail === grantEmail)}
            onChange={(event) => { setGrantEmail(event.target.value) }} />
        </Field>
        <Field label={t('wf.share.permissions')}>
          <div className={styles.workflowPermissions}>
            {SPACE_SHARE_PERMISSION_OPTIONS.map(permission => (
              <label key={permission} className={`${styles.workflowPermission} ${grantPermissions.includes(permission) ? styles.workflowPermissionOn : ''}`}>
                <input type="checkbox" checked={grantPermissions.includes(permission)}
                  onChange={() => { toggleGrantPermission(permission) }} />
                {sharePermissionLabel(t, permission)}
              </label>
            ))}
          </div>
        </Field>
      </Modal>
      <Modal open={showWhere} onClose={() => { setShowWhere(false) }} title={t('where.title')} closeLabel={t('action.close')}
        footer={<button className={styles.ghost} type="button" onClick={() => { setShowWhere(false) }}>{t('action.close')}</button>}>
        {whereError
          ? (
            <div className={styles.tableroBtns}>
              <span className={styles.tableroSub}>{t('where.error')}</span>
              <button className={styles.tableroBtn} type="button" onClick={openWhereItWent}>{t('where.retry')}</button>
            </div>
          )
          : whereRows === null
            ? <p className={styles.tableroSub}>{t('where.loading')}</p>
            : whereRows.map((row) => {
              const anchor = row.anchor
              return (
                <article className={styles.tableroCard} key={row.id}>
                  <header className={styles.tableroCardHead}>
                    <h3 className={styles.homeCardTitle}>{row.control}</h3>
                    <span className={styles.tableroWhy}>{row.wave}</span>
                  </header>
                  <p><strong>{t('where.before')}:</strong> {row.before}</p>
                  <p><strong>{t('where.now')}:</strong> {row.now}</p>
                  <p><strong>{t('where.happened')}:</strong> {row.happened}</p>
                  <div className={styles.tableroBtns}>
                    {anchor === undefined
                      ? <span className={styles.tableroWhy}>{row.reason}</span>
                      : (
                        <button className={styles.tableroBtn} type="button" onClick={() => { followWhereAnchor(anchor.kind) }}>
                          {anchor.label}
                        </button>
                      )}
                  </div>
                </article>
              )
            })}
      </Modal>
      <div className={styles.homeSpacer} aria-hidden="true" />
    </section>
  )
}


/** Agentes: table plus the full editor. */
function agentsScreen() {
  return function FaberloomAgents(props: ScreenProps & { tabs?: ReactNode }) {
    const {
      t, agentDetail, saveAgent, deactivateAgent, purgeAgent, createAgent, connections,
      shareAgent, shares, unshareShare, modelCatalog,
    } = props
    const { overview, error } = useOverview(props)
    const [selected, setSelected] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [message, setMessage] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [drafting, setDrafting] = useState(false)
    const [name, setName] = useState('')
    const [responsibility, setResponsibility] = useState('')
    const [assigned, setAssigned] = useState<readonly string[]>([])
    const [provider, setProvider] = useState('')
    const [modelId, setModelId] = useState('')
    const [apiKey, setApiKey] = useState('')
    const [hasApiKey, setHasApiKey] = useState(false)
    const [webAccess, setWebAccess] = useState(false)
    const [mwtMcp, setMwtMcp] = useState(true)
    const [sicopMcp, setSicopMcp] = useState(true)
    const [mailIds, setMailIds] = useState<readonly string[]>([])
    const [subagentIds, setSubagentIds] = useState<readonly string[]>([])
    const [apiKeyTail, setApiKeyTail] = useState<string | null>(null)
    const [shareEmails, setShareEmails] = useState('')
    const [shareAll, setShareAll] = useState(false)
    const [shareMsg, setShareMsg] = useState<string | null>(null)
    const [outShares, setOutShares] = useState<readonly FaberLoomShareRow[]>([])

    const agents = useMemo(
      () => (overview?.agents ?? []).filter(agent => agent.name.toLowerCase().includes(query.trim().toLowerCase())),
      [overview, query],
    )
    const spaceTitles = useMemo(
      () => new Map((overview?.spaces ?? []).map(space => [space.id, space.title])),
      [overview],
    )
    const detail = useLazy<FaberLoomAgentDetail | undefined>(
      () => selected === null ? Promise.resolve({ ok: true, value: undefined }) : agentDetail(selected),
      [selected],
    )
    const catalog = useLazy<readonly FaberLoomSkillRow[]>(() => props.skills(), [])
    const connectionsList = useLazy<readonly FaberLoomConnection[]>(() => connections(), [])
    const liveCatalog = useLazy<FaberLoomModelCatalog>(() => modelCatalog(), [])
    const liveProviders = useMemo(
      () => liveCatalog.kind === 'ready' ? liveCatalog.value.providers : [],
      [liveCatalog],
    )
    const providerOptions = useMemo(
      () => liveProviders.length > 0 ? liveProviders.map(entry => entry.id) : [...MODEL_PROVIDERS],
      [liveProviders],
    )
    const modelOptions = useMemo(
      () => liveProviders.find(entry => entry.id === provider)?.models ?? [],
      [liveProviders, provider],
    )

    // Load the selected agent's configuration into the editable fields.
    useEffect(() => {
      if (detail.kind !== 'ready' || detail.value === undefined) return
      setName(detail.value.name)
      setResponsibility(detail.value.responsibility)
      setAssigned(detail.value.skills)
      setProvider(detail.value.provider ?? '')
      setModelId(detail.value.model ?? '')
      setApiKey('')
      setHasApiKey(detail.value.hasApiKey)
      setApiKeyTail(detail.value.apiKeyTail ?? null)
      setWebAccess(detail.value.webAccess)
      setMwtMcp(detail.value.mwtMcp)
      setSicopMcp(detail.value.sicopMcp)
      setMailIds(detail.value.mailConnectionIds)
      setSubagentIds(detail.value.subagentIds)
      setShareEmails('')
      setShareAll(false)
      setShareMsg(null)
      setMessage(null)
    }, [detail])

    // What the owner already shares, so the panel can list and retract it.
    useEffect(() => {
      void shares()
        .then((result) => { if (result.ok) setOutShares(result.value.outgoing) })
        .catch(() => {})
    }, [shares, selected])

    const columns: readonly Column<FaberLoomOverview['agents'][number]>[] = [
      { key: 'name', header: t('col.name'), cell: agent => (
        <span className={styles.cellName}>
          {agent.name}
          {agent.sharedBy === undefined
            ? null
            : <span className={styles.cellMuted}>{t('agents.sharedBy')}{' '}{agent.sharedBy}</span>}
        </span>
      ) },
      { key: 'status', header: t('col.status'), cell: agent => <StatusDot on={agent.active} label={agent.active ? t('status.active') : t('status.inactive')} /> },
      { key: 'space', header: t('col.space'), cell: agent => agent.detached
        ? <Chip tone="muted">{t('agents.unassigned')}</Chip>
        : <span className={styles.cellMuted}>{agent.spaceIds.length === 0 ? t('spaces.root') : agent.spaceIds.map(id => spaceTitles.get(id) ?? id).join(', ')}</span> },
    ]

    /** Open the inspector in create mode with empty fields. */
    const openDraft = (): void => {
      setDrafting(true)
      setSelected(null)
      setName('')
      setResponsibility('')
      setAssigned([])
      setProvider('')
      setModelId('')
      setApiKey('')
      setHasApiKey(false)
      setWebAccess(false)
      setMwtMcp(true)
      setSicopMcp(true)
      setMailIds([])
      setSubagentIds([])
      setMessage(null)
    }

    const save = (): void => {
      if (drafting) {
        setMessage(null)
        createAgent({
          name: name.trim().length === 0 ? t('agents.untitled') : name.trim(),
          responsibility,
          provider: provider.length === 0 ? null : provider,
          model: modelId.length === 0 ? null : modelId,
          apiKey,
          webAccess,
          mwtMcp,
          sicopMcp,
          mailConnectionIds: mailIds,
          subagentIds,
        })
        setDrafting(false)
        return
      }
      if (selected === null) return
      setSaving(true)
      setMessage(null)
      /* jscpd:ignore-start -- the save handler chain mirrors the routines panel; the two editors own separate state */
      void saveAgent(selected, {
        name,
        responsibility,
        skills: assigned,
        provider: provider.length === 0 ? null : provider,
        model: modelId.length === 0 ? null : modelId,
        webAccess,
        mwtMcp,
        sicopMcp,
        mailConnectionIds: mailIds,
        subagentIds,
        ...apiKey.length === 0 ? {} : { apiKey },
      })
        .then((result) => { if (!result.ok) setMessage(result.error.message) })
        .catch((cause: unknown) => { setMessage(String(cause)) })
        .finally(() => { setSaving(false) })
      /* jscpd:ignore-end */
    }

    const editTitle = drafting
      ? t('agents.createTitle')
      : detail.kind === 'ready' && detail.value !== undefined
        ? detail.value.name
        : t('agents.editor')

    // A seeded/global agent belongs to the deployment: only Admin/CEO may edit
    // or delete it, and its API key is never revealable. A user-created agent is
    // editable by its owner.
    const selectedRow = (overview?.agents ?? []).find(agent => agent.id === selected) ?? null
    const canEdit = drafting || selectedRow?.editable === true

    return (
      <Screen title={t('panel.agents.title')} subtitle={t('panel.agents.intro')}
        trailing={(
          <>
            {props.tabs}
            <SearchBox value={query} onChange={setQuery} placeholder={t('action.search')} label={t('action.search')} />
            <button className={styles.primary} type="button" onClick={openDraft}>{t('agents.createTitle')}</button>
          </>
        )}>
        <Feedback t={t} message={error ?? message} />
        <div className={styles.split}>
          <DataTable columns={columns} rows={agents} selectedId={selected} onSelect={(id) => { setDrafting(false); setSelected(id) }}
            emptyTitle={t('state.empty.title')} emptyText={t('state.empty.text')} labels={tableLabels(t)} />
          <Inspector
            title={editTitle}
            status={drafting
              ? <StatusDot on label={t('status.active')} />
              : detail.kind === 'ready' && detail.value !== undefined
                ? <StatusDot on={detail.value.active} label={detail.value.active ? t('status.active') : t('status.inactive')} />
                : undefined}
            footer={selected === null && !drafting ? undefined : (
              <>
                <span className={styles.tools}>
                  {drafting || !canEdit ? null : (
                    <>
                      <button className={styles.danger} type="button" onClick={() => { purgeAgent(selected ?? ''); setSelected(null) }}>{t('action.delete')}</button>
                      {detail.kind === 'ready' && detail.value?.active === true
                        ? <button className={styles.ghost} type="button" onClick={() => { if (selected !== null) deactivateAgent(selected) }}>{t('action.deactivate')}</button>
                        : null}
                    </>
                  )}
                </span>
                {/* jscpd:ignore-start -- the footer cancel/save pair mirrors the routines editor; agents adds its canEdit gate */}
                <span className={styles.tools}>
                  <button className={styles.ghost} type="button" onClick={() => { if (drafting) setDrafting(false); else setSelected(null) }}>{t('action.cancel')}</button>
                  <button className={styles.primary} type="button" disabled={saving || !canEdit} onClick={save}>{drafting ? t('action.create') : t('action.save')}</button>
                </span>
                {/* jscpd:ignore-end */}
              </>
            )}
          >
            {selected === null && !drafting
              ? <StateBlock kind="empty" title={t('agents.selectTitle')} text={t('agents.selectText')} />
              : !drafting && detail.kind === 'loading'
                ? <StateBlock kind="loading" title={t('state.loading')} />
                : !drafting && detail.kind === 'error'
                  ? <StateBlock kind="error" title={t('state.error')} text={detail.message} />
                  : (
                    <>
                      <Field label={t('field.name')}>
                        <input type="text" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value) }} />
                      </Field>
                      <Field label={t('field.responsibility')} hint={t('agents.promptHint')}>
                        <textarea value={responsibility} onChange={(event) => { setResponsibility(event.target.value) }} />
                      </Field>
                      <Field label={t('field.skills')}>
                        {catalog.kind === 'loading'
                          ? <StateBlock kind="loading" title={t('state.loading')} />
                          : catalog.kind === 'error'
                            ? <StateBlock kind="error" title={t('state.error')} text={catalog.message} />
                            : (
                              <SkillTransfer
                                t={t}
                                labels={{ available: t('skills.available'), assigned: t('skills.assigned'), search: t('action.search'), add: t('action.add'), remove: t('action.remove') }}
                                available={catalog.value.map(skill => ({
                                  id: skill.name, name: skill.name, meta: skill.module ?? skill.description,
                                }))}
                                assigned={assigned}
                                onChange={setAssigned}
                              />
                            )}
                      </Field>
                      <Field label={t('field.connectedAgents')} hint={t('agents.connectedHint')}>
                        <SkillTransfer
                          t={t}
                          labels={{ available: t('agents.connectedAvailable'), assigned: t('agents.connectedAssigned'), search: t('action.search'), add: t('action.add'), remove: t('action.remove') }}
                          available={(overview?.agents ?? []).filter(agent => agent.id !== selected).map(agent => ({ id: agent.id, name: agent.name, meta: agent.spaceIds.length === 0 ? t('agents.unassigned') : '' }))}
                          assigned={subagentIds}
                          onChange={setSubagentIds}
                        />
                      </Field>
                      <Field label={t('field.provider')}>
                        <select value={provider} onChange={(event) => { setProvider(event.target.value); setModelId('') }}>
                          <option value="">{t('agents.providerUnset')}</option>
                          {provider !== '' && !providerOptions.includes(provider) ? <option value={provider}>{provider}</option> : null}
                          {providerOptions.map(item => <option key={item} value={item}>{item}</option>)}
                        </select>
                      </Field>
                      <Field label={t('field.modelId')} hint={t('agents.modelIdHint')}>
                        {modelOptions.length === 0
                          ? <input type="text" autoComplete="off" value={modelId} placeholder={t('agents.modelIdPlaceholder')} onChange={(event) => { setModelId(event.target.value) }} />
                          : (
                            <select value={modelId} onChange={(event) => { setModelId(event.target.value) }}>
                              <option value="">{t('agents.modelUnset')}</option>
                              {modelId !== '' && !modelOptions.includes(modelId) ? <option value={modelId}>{modelId}</option> : null}
                              {modelOptions.map(item => <option key={item} value={item}>{item}</option>)}
                            </select>
                          )}
                      </Field>
                      <Field label={t('field.apiKey')} hint={t('agents.apiKeyHint')}>
                        <div className={styles.grid2}>
                          <SecretInput
                            showLabel={t('agents.apiKeyShow')}
                            hideLabel={t('agents.apiKeyHide')}
                            revealable={canEdit}
                            disabled={!canEdit}
                            value={apiKey}
                            placeholder={hasApiKey ? '••••••••' : t('agents.apiKeyPlaceholder')}
                            autoComplete="new-password"
                            onChange={(event) => { setApiKey(event.target.value) }}
                          />
                          {hasApiKey && canEdit ? (
                            <button className={styles.ghost} type="button" onClick={() => {
                              setMessage(null)
                              void saveAgent(selected ?? '', { apiKey: '' })
                                .then((result) => { if (!result.ok) setMessage(result.error.message); else setHasApiKey(false) })
                                .catch((cause: unknown) => { setMessage(String(cause)) })
                            }}>{t('agents.apiKeyClear')}</button>
                          ) : null}
                        </div>
                        {hasApiKey && apiKeyTail !== null ? (
                          <p className={styles.hint}>{t('agents.apiKeyStored')}{' '}{apiKeyTail}</p>
                        ) : null}
                      </Field>
                      {drafting || canEdit ? null : (
                        <p className={styles.hint}>{t('agents.adminOnly')}</p>
                      )}
                      {drafting || !canEdit ? null : (
                        <Field label={t('agents.share')} hint={t('agents.shareHint')}>
                          <input type="text" value={shareEmails} placeholder={t('agents.sharePlaceholder')}
                            onChange={(event) => { setShareEmails(event.target.value) }} />
                          <label className={styles.stepFlag}>
                            <input type="checkbox" checked={shareAll} onChange={(event) => { setShareAll(event.target.checked) }} />
                            <span>{t('agents.shareAll')}</span>
                          </label>
                          <div className={styles.grid2}>
                            <button className={styles.ghost} type="button" disabled={saving}
                              onClick={() => {
                                const emails = shareEmails.split(',').map(value => value.trim()).filter(value => value.length > 0)
                                if (!shareAll && emails.length === 0) { setShareMsg(t('agents.shareNeedTarget')); return }
                                setSaving(true)
                                /* jscpd:ignore-start -- the share call mirrors the skills panel; agents also clears saving */
                                void shareAgent(selected ?? '', emails, shareAll)
                                  .then((result) => {
                                    if (!result.ok) setShareMsg(result.error.message)
                                    else { setShareMsg(t('agents.shareDone')); setShareEmails(''); setShareAll(false); setOutShares(result.value.outgoing) }
                                  })
                                  .catch((cause: unknown) => { setShareMsg(String(cause)) })
                                  .finally(() => { setSaving(false) })
                                /* jscpd:ignore-end */
                              }}>{t('agents.share')}</button>
                            {shareMsg === null ? null : <span className={styles.cellMuted}>{shareMsg}</span>}
                          </div>
                          {outShares.filter(share => share.kind === 'agent' && share.name === name).map(share => (
                            <div key={share.id} className={styles.grid2}>
                              <span className={styles.cellMuted}>{share.share_all ? t('agents.shareAllShort') : share.shared_emails.join(', ')}</span>
                              <button className={styles.ghost} type="button" onClick={() => {
                                void unshareShare(share.id)
                                  .then((result) => { if (result.ok) setOutShares(result.value.outgoing) })
                                  .catch(() => {})
                              }}>{t('agents.unshare')}</button>
                            </div>
                          ))}
                        </Field>
                      )}
                      <Field label={t('field.webAccess')} hint={t('agents.webAccessHint')}>
                        <label className={styles.stepFlag}>
                          <input type="checkbox" checked={webAccess} onChange={(event) => { setWebAccess(event.target.checked) }} />
                          {t('agents.webAccessAllow')}
                        </label>
                      </Field>
                      <Field label={t('field.mwtMcp')} hint={t('agents.mwtMcpHint')}>
                        <label className={styles.stepFlag}>
                          <input type="checkbox" checked={mwtMcp} onChange={(event) => { setMwtMcp(event.target.checked) }} />
                          {t('agents.mwtMcpAllow')}
                        </label>
                      </Field>
                      <Field label={t('field.sicopMcp')} hint={t('agents.sicopMcpHint')}>
                        <label className={styles.stepFlag}>
                          <input type="checkbox" checked={sicopMcp} onChange={(event) => { setSicopMcp(event.target.checked) }} />
                          {t('agents.sicopMcpAllow')}
                        </label>
                      </Field>
                      <Field label={t('field.mail')} hint={t('agents.mailHint')}>
                        <div className={styles.steps}>
                          {(connectionsList.kind === 'ready' ? connectionsList.value : []).filter(conn => conn.kind === 'imap' || conn.kind === 'smtp').map(conn => (
                            <label className={styles.stepFlag} key={conn.id}>
                              <input type="checkbox" checked={mailIds.includes(conn.id)}
                                onChange={(event) => {
                                  setMailIds(event.target.checked ? [...mailIds, conn.id] : mailIds.filter(id => id !== conn.id))
                                }} />
                              {`${conn.kind}: ${conn.label}`}
                            </label>
                          ))}
                        </div>
                      </Field>
                    </>
                  )}
          </Inspector>
        </div>
      </Screen>
    )
  }
}

/** Compact mailbox date: `21/10/2026 1:19 pm`. */
/** One file in the composer: bytes for a new file, name only for a stored one. */
/** One expediente write proposal, as the board panel lists it. */
interface MwtProposalRow {
  readonly id: string
  readonly target: { readonly label: string }
  readonly fields: readonly unknown[]
  readonly ambiguities: readonly string[]
  readonly status: string
}

/** One per-operation authorization as the board panel records it. */
interface MwtAuthorizationRow {
  readonly id: string
  readonly proposalId: string
  readonly scope: string
}

interface ComposerAttachment {
  readonly name: string
  readonly mediaType: string
  readonly size: number
  readonly contentBase64?: string
}

/** Keep the composer within the draft service's attachment limits. */
const MAX_ATTACHMENT_BYTES = 15_000_000
const MAX_DRAFT_ATTACHMENT_BYTES = 30_000_000

function emailDate(value: string | null): string {
  if (value === null || value.length === 0) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const datePart = date.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' })
  const timePart = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .replace('AM', 'am')
    .replace('PM', 'pm')
  return `${datePart} ${timePart}`
}

/**
 * Extract the addresses of one `To`/`Cc` header, in order and without names.
 * @param value - the raw header value.
 * @returns the addresses it carries.
 */
function addressesIn(value: string | null | undefined): string[] {
  if (value === null || value === undefined || value.trim().length === 0) return []
  return [...value.matchAll(/[^\s,;<>"()]+@[^\s,;<>"()]+/gu)].map(match => match[0])
}

/** One recipient row: the addresses already chosen, plus the field that adds more. */
function RecipientField({ label, value, placeholder, suggestions, removeLabel, onChange }: {
  readonly label: string
  readonly value: string
  readonly placeholder: string
  readonly suggestions: readonly string[]
  readonly removeLabel: string
  readonly onChange: (value: string) => void
}): ReactNode {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const emails = addressesIn(value)
  const matches = text.trim().length === 0
    ? []
    : suggestions
      .filter(entry => !emails.includes(entry) && entry.toLowerCase().includes(text.trim().toLowerCase()))
      .slice(0, 6)
  /** Add every address the typed or pasted text carries, once. */
  const commit = (raw: string): void => {
    const added = addressesIn(raw)
    if (added.length === 0) return
    const next = [...emails]
    for (const entry of added) if (!next.includes(entry)) next.push(entry)
    onChange(next.join(', '))
  }
  const add = (email: string): void => {
    if (emails.includes(email)) return
    onChange([...emails, email].join(', '))
    setText('')
    setOpen(false)
  }
  const remove = (email: string): void => {
    onChange(emails.filter(entry => entry !== email).join(', '))
  }
  return (
    <div className={styles.recipientField}>
      <span className={styles.emailComposeInlineLabel}>{label}</span>
      <div className={styles.recipientChips} role="group" aria-label={label}>
        {emails.map(email => (
          <span key={email} className={styles.recipientChip}>
            <span className={styles.recipientChipText}>{email}</span>
            <button className={styles.recipientChipRemove} type="button" aria-label={`${removeLabel} ${email}`}
              onClick={() => { remove(email) }}>
              <IconCloseOutline16 size={11} />
            </button>
          </span>
        ))}
        <input className={styles.recipientInput} type="text" autoComplete="off" spellCheck={false}
          aria-label={label} placeholder={emails.length === 0 ? placeholder : ''} value={text}
          onFocus={() => { setOpen(true) }}
          onChange={(event) => { setText(event.target.value); setOpen(true) }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',' || event.key === ';' || event.key === 'Tab') {
              if (text.trim().length === 0) return
              event.preventDefault()
              commit(text)
              setText('')
              return
            }
            if (event.key === 'Backspace' && text.length === 0 && emails.length > 0) {
              remove(emails[emails.length - 1] ?? '')
            }
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData('text')
            if (!/[,\s;]/u.test(pasted)) return
            event.preventDefault()
            commit(`${text} ${pasted}`)
            setText('')
          }}
          onBlur={() => {
            commit(text)
            setText('')
            setOpen(false)
          }} />
      </div>
      {open && matches.length > 0
        ? (
          <ul className={styles.recipientSuggestions} role="listbox" aria-label={label}>
            {matches.map(email => (
              <li key={email}>
                <button type="button" role="option" aria-selected="false"
                  onMouseDown={(event) => { event.preventDefault(); add(email) }}>
                  {email}
                </button>
              </li>
            ))}
          </ul>
        )
        : null}
    </div>
  )
}

/** Split a `From` header into the parts a mail row shows. */
function senderOf(from: string | null): { name: string; address: string } {
  if (from === null || from.trim().length === 0) return { name: '', address: '' }
  const bracket = /^\s*(?:"([^"]*)"|([^<]*?))\s*<([^>]*)>\s*$/u.exec(from)
  if (bracket !== null) {
    const name = (bracket[1] ?? bracket[2] ?? '').trim()
    const address = (bracket[3] ?? '').trim()
    return { name: name.length > 0 ? name : address, address }
  }
  return { name: from.trim(), address: from.trim() }
}

/** At most two initials, the way a mailbox avatar reads. */
function initialsOf(name: string): string {
  const words = name.split(/[\s._-]+/u).filter(word => word.length > 0)
  if (words.length === 0) return '?'
  const letters = words.length === 1
    ? (words[0] ?? '').slice(0, 2)
    : `${words[0]?.[0] ?? ''}${words[words.length - 1]?.[0] ?? ''}`
  return letters.toUpperCase()
}

/** Last inbox page kept across panel mounts, so re-entering Correo is instant. */
let emailInboxCache: {
  readonly rows: readonly FaberLoomInboxRow[]
  readonly failures: readonly FaberLoomInboxFailure[]
  /** The selection the page belongs to: account, folder, criterion, page, query. */
  readonly key: string
  readonly total: number
  readonly hasNext: boolean
  readonly at: number
  /** Reader the rows came from; a different runtime never reuses them. */
  readonly source: unknown
} = { rows: [], failures: [], key: '', total: 0, hasNext: false, at: 0, source: null }

const EMAIL_INBOX_CACHE_MS = 60_000
/** Page size the panel asks for; the pager moves by whole pages. */
const EMAIL_PAGE_SIZE = 50
/** Most remote images one opened message fetches; the rest keep their alt text. */
const EMAIL_IMAGE_LIMIT = 30
/** Largest signature image accepted, before base64 inflation. */
const SIGNATURE_IMAGE_MAX_BYTES = 400_000
/** Fetched images keyed by address, so re-opening a mail does not refetch them. */
const imageCache = new Map<string, string>()

/**
 * Best-effort absolute base for a mail's relative addresses: the sender's own
 * domain. A relative image in a message has no other origin to resolve against.
 * @param from - the sender header.
 * @returns the base address, or null when the sender carries no usable domain.
 */
function mailBase(from: string | null): string | null {
  const address = senderOf(from).address
  const at = address.lastIndexOf('@')
  const domain = at < 0 ? '' : address.slice(at + 1).trim().toLowerCase()
  return domain.includes('.') ? `https://${domain}/` : null
}

/**
 * Fetches one remote image, retrying once on the alternate host when the first
 * address answers with a page instead of the image.
 * @param read - the Host image reader.
 * @param source - absolute image address.
 * @returns the fetched image, or null when neither host answered with one.
 */
async function readImageWithHostFallback(
  read: (source: string) => Promise<Result<FaberLoomEmailImage>>,
  source: string,
): Promise<FaberLoomEmailImage | null> {
  const first = await read(source)
  if (first.ok) return first.value
  const alternate = alternateImageHost(source)
  if (alternate === null) return null
  const second = await read(alternate)
  return second.ok ? second.value : null
}

/** Everything one mail reading surface derives from the stored message. */
interface MailBodyState {
  /** Body read: loading, the parsed content, or the failure message. */
  readonly content: { kind: 'loading' } | { kind: 'ready'; value: FaberLoomEmailContent } | { kind: 'error'; message: string }
  /** Sanitized HTML with inline and remote images resolved, or null for text mail. */
  readonly safeBody: string | null
  /** Local preview URLs keyed by attachment index. */
  readonly previews: Readonly<Record<number, string>>
  /** Saves one attachment by index. */
  readonly download: (index: number, name: string) => void
  /** Attachment strip, so a surface can page it. */
  readonly track: { readonly current: HTMLDivElement | null }
  /** Moves the attachment strip one card at a time. */
  readonly scroll: (direction: -1 | 1) => void
}

/**
 * Reads one mail and resolves everything its reader shows: the body, the images
 * inline in the HTML, the remote images fetched through the Host, and the
 * attachment previews. Correo and the Space tablero share this pipeline so both
 * read the same message the same way.
 * @param input - the message, its mailbox, the readers, and the error sink.
 * @returns the body state one reader renders.
 */
function useMailBody(input: {
  readonly uid: string | null
  readonly mailbox: string | undefined
  readonly from: string | null
  readonly read: (uid: string, mailbox?: string) => Promise<Result<FaberLoomEmailContent>>
  readonly readAttachment: (uid: string, index: number) => Promise<Result<FaberLoomEmailAttachmentContent | undefined>>
  readonly readImage: (source: string) => Promise<Result<FaberLoomEmailImage>>
  readonly onError: (message: string) => void
}): MailBodyState {
  const { uid, mailbox, from, read, readAttachment, readImage, onError } = input
  const content = useLazy<FaberLoomEmailContent>(
    () => uid === null
      ? Promise.resolve({ ok: true as const, value: { account: null, text: '', html: null, attachments: [] } })
      : read(uid, mailbox),
    [uid, mailbox],
  )
  // Relative image addresses resolve against the document's own base, or the
  // sender's domain when it declares none. A relative base such as `/app/`
  // resolves against that domain.
  const base = useMemo(() => {
    if (content.kind !== 'ready' || content.value.html === null) return null
    const fallback = mailBase(from)
    return emailBaseUrl(content.value.html, fallback) ?? fallback
  }, [content, from])
  const attachmentRead = useRef(readAttachment)
  attachmentRead.current = readAttachment
  const imageRead = useRef(readImage)
  imageRead.current = readImage
  const errorRead = useRef(onError)
  errorRead.current = onError
  const [inlineHtml, setInlineHtml] = useState<string | null>(null)
  useEffect(() => {
    if (content.kind !== 'ready' || content.value.html === null || uid === null) {
      setInlineHtml(null)
      return
    }
    let live = true
    const html = content.value.html
    const inline = content.value.attachments
      .map((attachment, index) => ({ attachment, index }))
      .filter(entry => entry.attachment.contentId !== undefined)
    if (inline.length === 0) {
      setInlineHtml(html)
      return
    }
    void Promise.all(inline.map(async ({ attachment, index }) => {
      const result = await attachmentRead.current(uid, index)
      return result.ok && result.value !== undefined && attachment.contentId !== undefined
        ? { id: attachment.contentId, url: `data:${result.value.mediaType};base64,${result.value.contentBase64}` }
        : undefined
    })).then((images) => {
      if (!live) return
      let next = html
      for (const image of images) {
        if (image === undefined) continue
        next = next.replaceAll(`cid:${image.id}`, image.url).replaceAll(`CID:${image.id}`, image.url)
      }
      setInlineHtml(/<meta[^>]+charset=/iu.test(next) ? next : `<meta charset="utf-8">${next}`)
    }).catch(() => { if (live) setInlineHtml(html) })
    return () => { live = false }
  }, [content, uid])
  // Remote images travel through the Host once per address: the frame never
  // asks the sender's server, and a cache keeps a re-opened mail instant.
  const [remoteImages, setRemoteImages] = useState<Readonly<Record<string, string>>>({})
  useEffect(() => {
    if (content.kind !== 'ready' || content.value.html === null || uid === null) {
      setRemoteImages({})
      return
    }
    const sources = emailRemoteImages(inlineHtml ?? content.value.html, base).slice(0, EMAIL_IMAGE_LIMIT)
    if (sources.length === 0) { setRemoteImages({}); return }
    let live = true
    const known = sources.flatMap((source) => {
      const cached = imageCache.get(source)
      return cached === undefined ? [] : [[source, cached] as const]
    })
    if (known.length > 0) setRemoteImages(Object.fromEntries(known))
    const missing = sources.filter(source => imageCache.get(source) === undefined)
    if (missing.length === 0) return
    void Promise.all(missing.map(async (source) => {
      const result = await readImageWithHostFallback(imageRead.current, source)
      if (result === null) return
      const url = `data:${result.mediaType};base64,${result.dataBase64}`
      imageCache.set(source, url)
      // Publish each image as it arrives: a newsletter with a dozen images
      // must not wait for the slowest CDN before the first one shows.
      if (live) setRemoteImages(current => ({ ...current, [source]: url }))
    })).catch(() => { /* a missing image leaves its alt text */ })
    return () => { live = false }
  }, [content, uid, inlineHtml, base])
  // The sender's HTML is data: the frame gets an inert document, not their code.
  const safeBody = useMemo(
    () => content.kind === 'ready' && content.value.html !== null
      ? sanitizeEmailHtml(resolveEmailImages(
        inlineHtml ?? content.value.html,
        new Map(Object.entries(remoteImages)),
        base,
      ))
      : null,
    [content, inlineHtml, remoteImages, base],
  )
  const [previews, setPreviews] = useState<Readonly<Record<number, string>>>({})
  const track = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (content.kind !== 'ready' || uid === null) { setPreviews({}); return }
    let live = true
    const candidates = content.value.attachments
      .map((attachment, index) => ({ attachment, index }))
      .filter(({ attachment }) => attachment.size <= 8_000_000 && /^(image|video)\/|application\/pdf/iu.test(attachment.mediaType))
    void Promise.all(candidates.map(async ({ index }) => {
      const result = await attachmentRead.current(uid, index)
      if (!result.ok || result.value === undefined) return undefined
      const url = `data:${result.value.mediaType};base64,${result.value.contentBase64}`
      return [index, url] as const
    })).then((entries) => {
      if (!live) return
      setPreviews(Object.fromEntries(entries.filter((entry): entry is readonly [number, string] => entry !== undefined)))
    }).catch(() => { if (live) setPreviews({}) })
    return () => { live = false }
  }, [content, uid])
  /** Fetch one attachment's bytes and save it through a temporary link. */
  const download = (index: number, name: string): void => {
    if (uid === null) return
    void attachmentRead.current(uid, index).then((result) => {
      if (!result.ok) { errorRead.current(result.error.message); return }
      if (result.value === undefined) { errorRead.current('faberloom: attachment unavailable'); return }
      const bytes = Uint8Array.from(atob(result.value.contentBase64), char => char.charCodeAt(0))
      const url = URL.createObjectURL(new Blob([bytes], { type: result.value.mediaType }))
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.click()
      URL.revokeObjectURL(url)
    }).catch((cause: unknown) => { errorRead.current(String(cause)) })
  }
  const scroll = (direction: -1 | 1): void => {
    track.current?.scrollBy({ left: direction * 236, behavior: 'smooth' })
  }
  return { content, safeBody, previews, download, track, scroll }
}

/**
 * The reading surface both Correo and the Space tablero render: who sent the
 * mail, its attachments, and its body.
 * @param input - the message, its body state, and the translator.
 * @returns the reader markup.
 */
function MailBodyView(input: {
  readonly mail: FaberLoomInboxRow | null
  readonly body: MailBodyState
  readonly t: TableroTranslate
  readonly accountLabel?: (account: string) => string
}) {
  const { mail, body, t } = input
  const accountName = input.accountLabel ?? ((account: string) => account)
  const sender = senderOf(mail?.from ?? null)
  return (
    <>
      {mail === null
        ? null
        : (
          <div className={styles.mailReaderHeader}>
            <span className={styles.mailAvatar} aria-hidden="true">{initialsOf(sender.name)}</span>
            <span className={styles.mailReaderWho}>
              <span className={styles.mailReaderName}>{sender.name || t('cell.none')}</span>
              {sender.address !== sender.name
                ? <span className={styles.mailReaderAddress}>{sender.address}</span>
                : null}
            </span>
            <span className={styles.mailReaderWhen}>
              {mail.account === null ? null : <span className={styles.mailListAccount}>{accountName(mail.account)}</span>}
              <span className={styles.mailListDate}>{emailDate(mail.date)}</span>
            </span>
          </div>
        )}
      {body.content.kind === 'ready' && body.content.value.attachments.length > 0
        ? (
          <Field label={t('field.attachments')} hint={t('email.saveHint')}>
            <div className={styles.mailAttachmentCarousel}>
              <button className={styles.mailCarouselArrow} type="button" aria-label={t('email.previousAttachment')} onClick={() => { body.scroll(-1) }}>‹</button>
              <div className={styles.mailAttachmentTrack} ref={body.track}>
                {body.content.value.attachments.map((attachment, index) => {
                  const url = body.previews[index]
                  const image = attachment.mediaType.startsWith('image/')
                  const video = attachment.mediaType.startsWith('video/')
                  const pdf = attachment.mediaType === 'application/pdf'
                  return (
                    <div className={styles.mailAttachmentCard} key={`${attachment.name}-${String(index)}`}>
                      <button className={styles.mailAttachmentPreview} type="button" title={attachment.name}
                        onClick={() => { body.download(index, attachment.name) }}>
                        {url !== undefined && image
                          ? <img src={url} alt={attachment.name} />
                          : url !== undefined && video
                            ? <video src={url} muted preload="metadata" />
                            : url !== undefined && pdf
                              ? <embed src={url} type="application/pdf" />
                              : (
                                <span className={styles.mailAttachmentIcon}>
                                  <FileKindIcon kind={fileIconKind(attachment.name)} size={30} />
                                  <span>{attachment.name.split('.').pop()?.toUpperCase() ?? ''}</span>
                                </span>
                              )}
                      </button>
                      <span className={styles.mailAttachmentName} title={attachment.name}>{attachment.name}</span>
                      <span className={styles.mailAttachmentMeta}>{sizeLabel(attachment.size)}</span>
                    </div>
                  )
                })}
              </div>
              <button className={styles.mailCarouselArrow} type="button" aria-label={t('email.nextAttachment')} onClick={() => { body.scroll(1) }}>›</button>
            </div>
          </Field>
        )
        : null}
      <div className={styles.mailReaderBody}>
        {body.content.kind === 'loading'
          ? <span className={styles.cellMuted}>{t('state.loading')}</span>
          : body.content.kind === 'error'
            ? <span className={styles.cellMuted}>{body.content.message}</span>
            : body.content.value.html !== null
              ? <iframe className={styles.emailHtml} sandbox="" referrerPolicy="no-referrer" srcDoc={body.safeBody ?? ''} title={t('field.body')} />
              : <p className={styles.mailReaderText}>{body.content.value.text.length === 0 ? t('email.noBody') : body.content.value.text}</p>}
      </div>
    </>
  )
}

/** Words a Space title shares with almost every business mail, so they never match alone. */
const SPACE_STOP_WORDS = new Set([
  'cliente', 'clientes', 'correo', 'correos', 'pedido', 'pedidos', 'factura', 'facturas',
  'proforma', 'proformas', 'orden', 'compra', 'compras', 'tallas', 'precio', 'precios', 'monto',
])

/** Normalized words of a subject, sender, or Space title. */
function spaceWords(value: string): string[] {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .split(/[^a-z0-9]+/u).filter(word => word.length >= 4)
}

/** The Space a mail most likely belongs to, by title or sender words. */
interface MailSpaceMatch {
  readonly id: string
  readonly title: string
}

/**
 * Choose the owner's Space whose title the mail repeats in its subject or
 * sender. A whole-title hit wins; otherwise two meaningful title words must
 * meet, so a shared "cliente" never links the wrong Space.
 * @param mail - the open mail's subject and sender.
 * @param spaces - the owner's Spaces.
 * @returns the best match, or null when no title really overlaps.
 */
function spaceMatchFor(
  mail: { readonly subject: string | null; readonly from: string | null },
  spaces: readonly { readonly id: string; readonly title: string }[],
): MailSpaceMatch | null {
  const subject = (mail.subject ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const sender = (mail.from ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const subjectWords = new Set(spaceWords(subject))
  const senderWords = new Set(spaceWords(sender.replace(/[^\s@]+@/gu, '')))
  let best: { readonly score: number; readonly space: MailSpaceMatch } | null = null
  for (const space of spaces) {
    const title = space.title.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
    if (title.length < 3) continue
    let score = 0
    if (subject.includes(title)) score += 8
    if (sender.includes(title)) score += 8
    for (const word of new Set(spaceWords(title))) {
      if (SPACE_STOP_WORDS.has(word)) continue
      if (subjectWords.has(word)) score += 2
      if (senderWords.has(word)) score += 2
    }
    if (score >= 2 && score > (best?.score ?? 0)) best = { score, space: { id: space.id, title: space.title } }
  }
  return best?.space ?? null
}

/** One smart next step the assistant offers after reading a mail. */
interface MailSuggestion {
  readonly id: 'thread' | 'space' | 'amounts' | 'quote' | 'task' | 'reply' | 'spaceNew'
  readonly title: string
  readonly detail: string
  /** Question the card asks the assistant, when it is a chat step. */
  readonly prompt: string | null
  /** Space the card links, when the mail already matches one. */
  readonly spaceId: string | null
}

/**
 * Derive the next steps a mail supports from its own subject and body. The
 * cards stay deterministic: no extra model call, and no step the text cannot
 * justify.
 * @param t - locale lookup.
 * @param input - the mail's subject, sender, body, thread size, and Space match.
 * @returns up to four cards, most specific first.
 */
function mailSuggestions(
  t: (key: FaberloomKey, params?: Readonly<Record<string, string>>) => string,
  input: {
    readonly subject: string | null
    readonly from: string | null
    readonly body: string
    readonly threadCount: number
    readonly space: MailSpaceMatch | null
  },
): readonly MailSuggestion[] {
  const text = `${input.subject ?? ''}\n${input.body}`.toLowerCase()
  const cards: MailSuggestion[] = []
  if (input.threadCount > 1) {
    cards.push({
      id: 'thread',
      title: t('email.cardThread'),
      detail: t('email.cardThreadDetail', { count: String(input.threadCount) }),
      prompt: t('email.promptThread'),
      spaceId: null,
    })
  }
  if (input.space !== null) {
    cards.push({
      id: 'space',
      title: t('email.cardSpace', { space: input.space.title }),
      detail: t('email.cardSpaceDetail'),
      prompt: null,
      spaceId: input.space.id,
    })
  } else {
    cards.push({
      id: 'spaceNew',
      title: t('email.cardSpaceNew'),
      detail: t('email.cardSpaceNewDetail'),
      prompt: null,
      spaceId: null,
    })
  }
  if (/factura|invoice|pagar|payment|monto|importe|total|saldo|precio|amount/u.test(text)) {
    cards.push({
      id: 'amounts',
      title: t('email.cardAmounts'),
      detail: t('email.cardAmountsDetail'),
      prompt: t('email.promptAmounts'),
      spaceId: null,
    })
  }
  if (/cotizaci|proforma|orden de compra|purchase order|\bpo\b|\boc\b|quote/u.test(text)) {
    cards.push({
      id: 'quote',
      title: t('email.cardQuote'),
      detail: t('email.cardQuoteDetail'),
      prompt: t('email.promptQuote'),
      spaceId: null,
    })
  }
  if (/vence|vencimiento|fecha l[ií]mite|deadline|antes del|hasta el/u.test(text)) {
    cards.push({
      id: 'task',
      title: t('email.cardTask'),
      detail: t('email.cardTaskDetail'),
      prompt: null,
      spaceId: null,
    })
  }
  cards.push({
    id: 'reply',
    title: t('email.cardReply'),
    detail: t('email.cardReplyDetail'),
    prompt: t('email.promptReply'),
    spaceId: null,
  })
  return cards.slice(0, 4)
}

/** Folder names servers spell as ordinary folders but every client treats as system. */
const SYSTEM_FOLDER_NAME = /^(inbox|sent|enviados|drafts|borradores|trash|papelera|junk|spam|correo no deseado|deleted items)$/iu

/** Compact token counts for the answer footer (1.2k, 268K, 2.4M). */
function compactCount(value: number): string {
  if (value < 1000) return String(value)
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0).replace(/\.0$/u, '')}K`
  return `${(value / 1_000_000).toFixed(1).replace(/\.0$/u, '')}M`
}

/** Copy key for each reasoning level the composer offers. */
const EFFORT_LABEL: Readonly<Record<string, FaberloomKey>> = {
  off: 'email.assistantEffortOff',
  low: 'email.assistantEffortLow',
  high: 'email.assistantEffortHigh',
  max: 'email.assistantEffortMax',
}

/** Subject without its reply/forward prefixes, so a thread groups itself. */
function threadKey(subject: string | null): string {
  return (subject ?? '')
    .replace(/^\s*((re|fw|fwd|rv|aw|sv)\s*:\s*)+/iu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase()
}

/** Correo: the mailbox envelopes and the drafts awaiting approval. */
function emailScreen() {
  return function FaberloomEmail(props: ScreenProps) {
    const {
      t, emailInbox, emailRead, emailImage, emailAttachment, emailMarkSeen, emailTrash, emailMove, emailRestore, emailDrafts,
      emailFolders,
      saveEmailDraft, deleteEmailDraft, sendEmailDraft, emailSendIntents, emailResolveSend,
      emailVoice, emailSignatures, saveEmailSignature, deleteEmailSignature, emailDraftWithAi, spaceFromEmail, createSpace,
      routineChat, emailChat, routineFromEmail,
      openRoutines, openTaskEntry, openSession, modelCatalog,
      openMailChat, openDraftChat, draftSessionHistory, draftRestore,
      skills,
    } = props
    const { overview } = useOverview(props)
    const [mode, setMode] = useState<'inbox' | 'drafts'>('inbox')
    const [accountFilter, setAccountFilter] = useState<string | null>(null)
    const [folder, setFolder] = useState<string | null>(null)
    const [criterion, setCriterion] = useState<'all' | 'unread' | 'flagged' | 'important' | 'awaiting'>('all')
    const [categoriesOpen, setCategoriesOpen] = useState<Readonly<Record<string, boolean>>>({})
    const [foldersOpen, setFoldersOpen] = useState<Readonly<Record<string, boolean>>>({})
    const [openAccounts, setOpenAccounts] = useState<Readonly<Record<string, boolean>>>({})
    const [assistantOpen, setAssistantOpen] = useState(false)
    const [assistantMessages, setAssistantMessages] = useState<readonly FaberLoomRoutineChatMessage[]>([])
    const [assistantInput, setAssistantInput] = useState('')
    const [assistantBusy, setAssistantBusy] = useState(false)
    const [assistantExpanded, setAssistantExpanded] = useState(false)
    const [assistantCatalog, setAssistantCatalog] = useState<readonly FaberLoomProviderModels[]>([])
    const [assistantModel, setAssistantModel] = useState<string | null>(null)
    const [assistantEffort, setAssistantEffort] = useState('')
    const [assistantModelMenu, setAssistantModelMenu] = useState<'closed' | 'root' | 'models' | 'effort'>('closed')
    const [assistantAgent, setAssistantAgent] = useState<string | null>(null)
    const [assistantSkills, setAssistantSkills] = useState<readonly string[]>([])
    const [assistantSkillRows, setAssistantSkillRows] = useState<readonly FaberLoomSkillRow[]>([])
    const [assistantThought, setAssistantThought] = useState<{ seconds: number; steps: readonly string[] } | null>(null)
    const [assistantThoughtOpen, setAssistantThoughtOpen] = useState(false)
    const [assistantCopied, setAssistantCopied] = useState(false)
    const [assistantError, setAssistantError] = useState<string | null>(null)
    const [assistantLinkedSpace, setAssistantLinkedSpace] = useState<string | null>(null)
    const [assistantToolCalls, setAssistantToolCalls] = useState<readonly string[]>([])
    const [assistantToolsOpen, setAssistantToolsOpen] = useState(false)
    const [assistantSessionId, setAssistantSessionId] = useState<string | null>(null)
    const [assistantUsage, setAssistantUsage] = useState<FaberLoomEmailChatUsage | null>(null)
    const [assistantReasoning, setAssistantReasoning] = useState('')
    const [assistantElapsed, setAssistantElapsed] = useState(0)
    const assistantStarted = useRef<number | null>(null)
    const assistantLog = useRef<HTMLDivElement | null>(null)
    const assistantField = useRef<HTMLTextAreaElement | null>(null)
    const [page, setPage] = useState(1)
    const [query, setQuery] = useState('')
    const [inboxTotal, setInboxTotal] = useState(0)
    const [inboxHasNext, setInboxHasNext] = useState(false)
    const [mailboxes, setMailboxes] = useState<readonly FaberLoomMailboxGroup[]>([])
    const [look, setLook] = useState<LookId>(() => readStoredLook(typeof localStorage === 'undefined' ? undefined : localStorage))
    const [selected, setSelected] = useState<string | null>(null)
    // The v3 row menu: which row the pointer or the keyboard revealed, and the
    // signal a long press sends to that row's menu (CA-07).
    const [hoverMail, setHoverMail] = useState<string | null>(null)
    const [mailMenuSignal, setMailMenuSignal] = useState<{ readonly id: string; readonly count: number }>({ id: '', count: 0 })
    const mailPress = useRef<number | undefined>(undefined)
    const mailLongPressed = useRef(false)
    const [moveFocusPending, setMoveFocusPending] = useState(false)
    const moveSelectRef = useRef<HTMLSelectElement>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [undoTrash, setUndoTrash] = useState<{ readonly id: string; readonly mailbox: string } | null>(null)
    /** A completed gesture is status, not a failed operation. */
    const showNotice = (text: string): void => {
      setMessage(null)
      setNotice(text)
    }
    const [reload, setReload] = useState(0)
    const [composing, setComposing] = useState(false)
    const [draftId, setDraftId] = useState<string | null>(null)
    const [fromAccount, setFromAccount] = useState('')
    const [draftAgentBusy, setDraftAgentBusy] = useState(false)
    const [autoReply, setAutoReply] = useState(false)
    const [unknownSend, setUnknownSend] = useState<{ draftId: string; message: string } | null>(null)
    const [savedRevision, setSavedRevision] = useState<string | null>(null)
    const [baseRevision, setBaseRevision] = useState<string | null>(null)
    const [spaceId, setSpaceId] = useState<string | null>(null)
    const [draftHistory, setDraftHistory] = useState<readonly FaberLoomDraftRevisionRow[]>([])
    const [draftHistoryLoading, setDraftHistoryLoading] = useState(false)
    const [draftRevisionChoice, setDraftRevisionChoice] = useState('')
    const [draftRestoreBusy, setDraftRestoreBusy] = useState(false)
    const [composeMail, setComposeMail] = useState<FaberLoomInboxRow | null>(null)
    const attachInput = useRef<HTMLInputElement | null>(null)
    const signatureImageInput = useRef<HTMLInputElement | null>(null)
    const draftMetadataOwner = useRef<string | null>(null)
    // Whether the open reply already carries the original it answers.
    const quoteSettled = useRef(false)
    const [originalOpen, setOriginalOpen] = useState(false)
    const [to, setTo] = useState('')
    const [cc, setCc] = useState('')
    const [subject, setSubject] = useState('')
    const [body, setBody] = useState('')
    // The markup the body editor produces; `body` stays its plain-text part.
    const [bodyHtml, setBodyHtml] = useState('')
    // Set when the composed mail belongs to a mailbox that cannot send over MCP.
    const [mcpSendBlocked, setMcpSendBlocked] = useState(false)
    const [inReplyTo, setInReplyTo] = useState<string | null>(null)
    const [draftReferences, setDraftReferences] = useState<readonly string[]>([])
    const [composeKind, setComposeKind] = useState<'new' | 'reply' | 'replyAll' | 'forward'>('new')
    const [aiText, setAiText] = useState<string | null>(null)
    const [replyBody, setReplyBody] = useState<string | null>(null)
    const [attachments, setAttachments] = useState<readonly ComposerAttachment[]>([])
    const [bcc, setBcc] = useState('')
    const [signatureOpen, setSignatureOpen] = useState(false)
    const [signatureAccount, setSignatureAccount] = useState('')
    const [signatureText, setSignatureText] = useState('')
    const [signatureHtml, setSignatureHtml] = useState('')
    const [signaturePreview, setSignaturePreview] = useState(false)
    const [signatureAuto, setSignatureAuto] = useState(true)
    const [spaceOpen, setSpaceOpen] = useState(false)
    const [spaceName, setSpaceName] = useState('')
    const [spaceTarget, setSpaceTarget] = useState('__new__')
    // F27 · the entry sheet one mail opens: it creates the order or the Space and
    // shows what the gesture created, once.
    const [entryMail, setEntryMail] = useState<FaberLoomInboxRow | null>(null)
    const [routineOpen, setRoutineOpen] = useState(false)
    const [routineMessages, setRoutineMessages] = useState<readonly FaberLoomRoutineChatMessage[]>([])
    const [routineInput, setRoutineInput] = useState('')
    const [routineBusy, setRoutineBusy] = useState(false)
    const [routineCreated, setRoutineCreated] = useState<FaberLoomRoutineCreated | null>(null)
    const [inboxRows, setInboxRows] = useState<readonly FaberLoomInboxRow[]>(() => emailInboxCache.rows)
    const [inboxFailures, setInboxFailures] = useState<readonly FaberLoomInboxFailure[]>(() => emailInboxCache.failures)
    const [inboxState, setInboxState] = useState<'loading' | 'ready' | 'error'>(() => emailInboxCache.rows.length > 0 ? 'ready' : 'loading')
    const [inboxError, setInboxError] = useState<string | null>(null)
    const inboxRead = useRef(emailInbox)
    inboxRead.current = emailInbox
    // One selection, one key: the page that belongs to a different folder,
    // account or criterion must never be shown as if it were this one.
    const inboxKey = `${accountFilter ?? ''}|${folder ?? ''}|${criterion}|${String(page)}|${query}`
    useEffect(() => {
      const cached = emailInboxCache.source === inboxRead.current
        && emailInboxCache.key === inboxKey
        && Date.now() - emailInboxCache.at < EMAIL_INBOX_CACHE_MS
      if (reload === 0 && cached) {
        setInboxRows(emailInboxCache.rows)
        setInboxFailures(emailInboxCache.failures)
        setInboxTotal(emailInboxCache.total)
        setInboxHasNext(emailInboxCache.hasNext)
        setInboxState('ready')
        return
      }
      let live = true
      if (inboxRows.length === 0) setInboxState('loading')
      setInboxError(null)
      void inboxRead.current(
        EMAIL_PAGE_SIZE, page, accountFilter, folder ?? undefined, criterion, query.length > 0 ? query : undefined,
      ).then((result) => {
        if (!live) return
        if (!result.ok) {
          setInboxState(inboxRows.length === 0 ? 'error' : 'ready')
          setInboxError(result.error.message)
          return
        }
        emailInboxCache = {
          rows: result.value.rows,
          failures: result.value.failures,
          key: inboxKey,
          total: result.value.total,
          hasNext: result.value.hasNext,
          at: Date.now(),
          source: inboxRead.current,
        }
        setInboxRows(result.value.rows)
        setInboxFailures(result.value.failures)
        setInboxTotal(result.value.total)
        setInboxHasNext(result.value.hasNext)
        setInboxState('ready')
      }).catch((cause: unknown) => {
        if (!live) return
        setInboxState(inboxRows.length === 0 ? 'error' : 'ready')
        setInboxError(cause instanceof Error ? cause.message : String(cause))
      })
      return () => { live = false }
    }, [reload, inboxKey])
    useEffect(() => {
      let live = true
      void emailFolders().then((result) => {
        if (live && result.ok) setMailboxes(result.value)
      }).catch(() => { if (live) setMailboxes([]) })
      return () => { live = false }
    }, [reload])
    const drafts = useLazy<readonly FaberLoomEmailDraftRow[]>(() => emailDrafts(), [reload])
    const voice = useLazy<readonly FaberLoomTeachingRow[]>(() => emailVoice(), [reload])
    const signatures = useLazy<readonly FaberLoomEmailSignatureRow[]>(() => emailSignatures(), [reload])
    const reader = useMailBody({
      uid: selected === null || mode !== 'inbox' ? null : selected,
      mailbox: folder ?? undefined,
      from: selected === null ? null : (inboxRows.find(row => row.id === selected)?.from ?? null),
      read: emailRead,
      readAttachment: emailAttachment,
      readImage: emailImage,
      onError: setMessage,
    })
    const mailBody = reader.content
    const draftRows = drafts.kind === 'ready' ? drafts.value : []
    // The rail lists the accounts the inbox actually answered for, so a filter
    // never names an account whose mail could not be read.
    // Every account is visible, including one that failed: hiding it would make
    // the mailbox look healthy when it is not.
    const accounts = [...new Set<string>([
      ...mailboxes.flatMap(group => typeof group.account === 'string' ? [group.account] : []),
      ...inboxRows.flatMap(row => typeof row.account === 'string' ? [row.account] : []),
      ...inboxFailures.flatMap(failure => typeof failure.account === 'string' ? [failure.account] : []),
    ])].sort()
    // Suggestions come from the mail already read: senders, recipients, copies
    // and the accounts themselves. No external address book is invented.
    const knownAddresses = [...new Set<string>([
      ...accounts,
      ...inboxRows.flatMap(row => [
        ...addressesIn(row.from),
        ...addressesIn(row.to),
        ...addressesIn(row.cc),
      ]),
      ...draftRows.flatMap(draft => [...draft.to, ...draft.cc, ...draft.bcc]),
    ])].filter((entry): entry is string => typeof entry === 'string' && entry.includes('@'))
      .sort((left, right) => left.localeCompare(right))
    /** Whether one account key is served over MCP, so its actions stay read-only. */
    const isMcpAccount = (account: string | null): boolean => account !== null
      && (mailboxes.some(group => group.account === account && group.source === 'mcp')
        || inboxRows.some(row => row.account === account && row.source === 'mcp'))
    /** The label the rail and the reader show for one account key. */
    const accountLabel = (account: string | null): string => {
      if (account === null) return t('email.primaryAccount')
      const group = mailboxes.find(entry => entry.account === account)
      const row = inboxRows.find(entry => entry.account === account)
      if (group?.source === 'mcp' || row?.source === 'mcp') {
        const server = group?.server ?? row?.server ?? account
        const address = group?.address ?? row?.address ?? null
        return address === null || address.length === 0
          ? t('email.mcpServer', { server })
          : t('email.mcpAccount', { server, address })
      }
      return account
    }
    const signatureRows = signatures.kind === 'ready' ? signatures.value : []
    /** The signature a send from this account starts with, if any. */
    const accountSignature = (account: string | null): { readonly text: string; readonly html: string } | null => {
      const own = signatureRows.find(row => (row.account ?? null) === account)
      if (own !== undefined && own.auto) return { text: own.text, html: own.html }
      if (account === null) return null
      const primary = signatureRows.find(row => row.account === null)
      return primary !== undefined && primary.auto ? { text: primary.text, html: primary.html } : null
    }
    /** The signature as the markup the body editor carries, so both parts describe one message. */
    const signatureMarkup = (signature: { readonly text: string; readonly html: string } | null): string | null =>
      signature === null ? null : signature.html.trim().length > 0 ? signature.html : textHtml(signature.text)
    const visibleRows = inboxRows
    // A count beside a view is the mail waiting to be read; when everything is
    // read it falls back to the total, which is what the row still holds.
    const railCount = (rowsInView: readonly FaberLoomInboxRow[]): string => {
      const unread = rowsInView.filter(row => !row.seen).length
      return String(unread > 0 ? unread : rowsInView.length)
    }
    // Servers under INBOX name their folders `INBOX.Trash`; the rail already
    // sits under the account, so the prefix is noise. The real name still
    // travels to IMAP when the folder is selected.
    const folderLabel = (name: string): string => {
      const stripped = name.replace(/^INBOX[./]/iu, '')
      return stripped.length === 0 ? name : stripped
    }
    const chooseView = (next: 'all' | 'unread' | 'flagged' | 'important' | 'awaiting', account: string | null = null): void => {
      setMode('inbox'); setAccountFilter(account); setFolder(null); setCriterion(next); setPage(1); setSelected(null); setComposing(false)
    }
    const chooseFolder = (account: string, name: string): void => {
      setMode('inbox'); setAccountFilter(account); setFolder(name); setCriterion('all'); setPage(1); setSelected(null); setComposing(false)
    }
    const chooseSent = (account: string | null = null): void => {
      const group = account === null
        ? mailboxes.find(entry => entry.folders.some(folderEntry => folderEntry.specialUse === 'sent'))
        : mailboxes.find(entry => entry.account === account)
      const sent = group?.folders.find(folderEntry => folderEntry.specialUse === 'sent')
      if (group === undefined || sent === undefined) { setMessage(t('email.noSent')); return }
      chooseFolder(group.account ?? '', sent.name)
    }
    const rows: readonly { id: string }[] = mode === 'inbox' ? visibleRows : draftRows
    const chosenMail = mode === 'inbox' ? inboxRows.find(row => row.id === selected) ?? null : null
    /** MCP rows are read-only here: no marks, moves, trash, replies, or assistant. */
    const chosenMailIsMcp = chosenMail?.source === 'mcp'

    /** Ask the floating assistant about the mail the owner opened. */
    const askAssistant = (text?: string, silent = false): void => {
      const prompt = text === undefined ? assistantInput.trim() : text
      if (prompt.length === 0 || selected === null || assistantBusy) return
      // The API always receives the question; a silent turn (the automatic
      // summary) only hides that question from the transcript the owner reads.
      const turn = [...assistantMessages, { role: 'user' as const, content: prompt }]
      const visible = silent ? assistantMessages : turn
      const [provider, model] = assistantModel === null ? [] : assistantModel.split('\u0000')
      const matchedSpace = chosenMail === null ? null : spaceMatchFor(chosenMail, overview?.spaces ?? [])
      const spaceTitles = (overview?.spaces ?? []).map(space => space.title).filter(title => title.trim().length > 0)
      const options: FaberLoomEmailChatOptions = {
        ...provider === undefined || provider.length === 0 ? {} : { provider },
        ...model === undefined || model.length === 0 ? {} : { model },
        ...assistantAgent === null ? {} : { agentId: assistantAgent },
        ...assistantSkills.length === 0 ? {} : { skills: [...assistantSkills] },
        ...assistantEffort.length === 0 ? {} : { reasoningEffort: assistantEffort },
        ...matchedSpace === null ? {} : { spaceId: matchedSpace.id },
        ...spaceTitles.length === 0 ? {} : { spaces: spaceTitles },
      }
      // The trace names what the answer actually read: this mail, the chosen
      // agent and skills, the linked Space, and its memory.
      const agentName = assistantAgent === null
        ? null
        : overview?.agents.find(agent => agent.id === assistantAgent)?.name ?? assistantAgent
      const steps = [
        t('email.assistantTraceMail'),
        ...(agentName === null ? [] : [`${t('email.assistantTraceAgent')} @${agentName}`]),
        ...assistantSkills.map(skill => `${t('email.assistantTraceSkill')} /${skill}`),
        ...matchedSpace === null ? [] : [t('email.assistantTraceSpace', { space: matchedSpace.title })],
        t('email.assistantTraceMemory'),
      ]
      setAssistantMessages(visible)
      setAssistantInput('')
      setAssistantThought(null)
      setAssistantThoughtOpen(false)
      setAssistantCopied(false)
      setAssistantError(null)
      setAssistantElapsed(0)
      setAssistantToolCalls([])
      setAssistantToolsOpen(false)
      setAssistantSessionId(null)
      setAssistantBusy(true)
      assistantStarted.current = Date.now()
      // The draft was cleared, so the field returns to one line.
      if (assistantField.current !== null) assistantField.current.style.height = ''
      void emailChat(selected, turn, chosenMail?.subject ?? null, chosenMail?.from ?? null, options)
        .then((result) => {
          if (!result.ok) { setAssistantError(result.error.message); return }
          setAssistantMessages([...visible, { role: 'assistant', content: result.value.text }])
          setAssistantToolCalls(result.value.toolCalls)
          setAssistantSessionId(result.value.sessionId)
          setAssistantUsage(result.value.usage)
          setAssistantReasoning(result.value.reasoning)
          setAssistantThought({
            seconds: Math.max(1, Math.round((Date.now() - (assistantStarted.current ?? Date.now())) / 1000)),
            steps,
          })
        })
        .catch((cause: unknown) => { setAssistantError(String(cause)) })
        .finally(() => { setAssistantBusy(false); assistantStarted.current = null })
    }

    /** Copy one answer so the owner can paste it into the composer. */
    const copyAssistantAnswer = (text: string): void => {
      const clipboard = (navigator as { clipboard?: Clipboard }).clipboard
      if (clipboard === undefined) { setAssistantError(t('email.assistantCopyFailed')); return }
      void clipboard.writeText(text).then(() => {
        setAssistantCopied(true)
        window.setTimeout(() => { setAssistantCopied(false) }, 1600)
      }).catch(() => { setAssistantError(t('email.assistantCopyFailed')) })
    }

    /** Put one answer into the reply composer for the owner to edit and send. */
    const useAssistantReply = (text: string): void => {
      if (chosenMail === null) return
      openCompose('reply', chosenMail)
      // The answer goes above the quote the reply already carries, so the owner
      // keeps both what they are saying and what they answer.
      setBody(previous => `${text}\n\n${previous}`)
      setBodyHtml(previous => `${textHtml(text)}${previous}`)
      setAssistantOpen(false)
    }

    /** Clear the floating chat without leaving the mail. */
    const newAssistantChat = (): void => {
      setAssistantMessages([])
      setAssistantInput('')
      setAssistantThought(null)
      setAssistantThoughtOpen(false)
      setAssistantCopied(false)
      setAssistantError(null)
      setAssistantToolCalls([])
      setAssistantToolsOpen(false)
      setAssistantSessionId(null)
      setAssistantUsage(null)
      setAssistantReasoning('')
      if (assistantField.current !== null) assistantField.current.style.height = ''
    }

    // The mounted models and skills are the choices the composer can offer.
    useEffect(() => {
      if (!assistantOpen) return
      void modelCatalog().then((result) => {
        if (result.ok) setAssistantCatalog(result.value.providers)
      }).catch(() => { /* the default route remains */ })
      void skills().then((result) => { if (result.ok) setAssistantSkillRows(result.value) }).catch(() => { /* no / menu */ })
    }, [assistantOpen])

    // The thinking row counts the seconds the answer is taking.
    useEffect(() => {
      if (!assistantBusy) return
      const timer = window.setInterval(() => { setAssistantElapsed(seconds => seconds + 1) }, 1000)
      return () => { window.clearInterval(timer) }
    }, [assistantBusy])

    // Each new message or state change keeps the newest line in view.
    useEffect(() => {
      const log = assistantLog.current
      if (log !== null) log.scrollTop = log.scrollHeight
    }, [assistantMessages.length, assistantBusy, assistantThought, assistantThoughtOpen])

    // Opening the assistant on a mail summarizes that mail once, automatically.
    const assistantAuto = useRef<string | null>(null)
    useEffect(() => {
      if (!assistantOpen || selected === null || assistantBusy) return
      if (assistantMessages.length > 0 || assistantAuto.current === selected) return
      assistantAuto.current = selected
      askAssistant(t('email.assistantSummaryPrompt'), true)
    }, [assistantOpen, selected, assistantMessages.length, assistantBusy])

    /** The `@` or `/` token at the end of the composer, if the owner is writing one. */
    const mention = /(?:^|\s)([@/])([^@/\s]*)$/u.exec(assistantInput)
    const mentionOptions = mention === null
      ? []
      : mention[1] === '@'
        ? (overview?.agents ?? []).filter(agent => agent.active).filter(agent => agent.name.toLowerCase().includes((mention[2] ?? '').toLowerCase())).map(agent => ({ id: agent.id, label: agent.name }))
        : assistantSkillRows.filter(skill => skill.name.toLowerCase().includes((mention[2] ?? '').toLowerCase())).map(skill => ({ id: skill.name, label: skill.name }))

    /** Apply one `@agent` or `/skill` mention to the next question. */
    const applyMention = (id: string): void => {
      const marker = mention?.[1]
      if (marker === '@') setAssistantAgent(id)
      else if (marker === '/') setAssistantSkills(current => current.includes(id) ? current : [...current, id])
      setAssistantInput(assistantInput.replace(/(?:^|\s)[@/][^@/\s]*$/u, '').trim())
    }

    // The assistant belongs to one open mail; another mail starts a fresh chat.
    useEffect(() => {
      setAssistantOpen(false)
      setAssistantMessages([])
      setAssistantInput('')
      setAssistantThought(null)
      setAssistantThoughtOpen(false)
      setAssistantCopied(false)
      setAssistantError(null)
      setAssistantLinkedSpace(null)
      setAssistantToolCalls([])
      setAssistantToolsOpen(false)
      setAssistantSessionId(null)
      setAssistantUsage(null)
      setAssistantReasoning('')
    }, [selected])

    const recipients = (value: string): string[] => value.split(',').map(entry => entry.trim()).filter(entry => entry.length > 0)

    /** Any edit invalidates the revision shown as approved. */
    const markEdited = (): void => { setSavedRevision(null) }

    /** Copy the original files into a forwarded draft, byte for byte. */
    const forwardAttachments = (uid: string): void => {
      const listed = mailBody.kind === 'ready' ? mailBody.value.attachments : []
      if (listed.length === 0) return
      void Promise.all(listed.map(async (attachment, index): Promise<ComposerAttachment | undefined> => {
        const result = await emailAttachment(uid, index)
        if (!result.ok || result.value === undefined) return undefined
        return {
          name: result.value.name,
          mediaType: result.value.mediaType,
          size: attachment.size,
          contentBase64: result.value.contentBase64,
        }
      })).then((items) => {
        const accepted = items.filter((item): item is ComposerAttachment => item !== undefined)
        if (accepted.length > 0) setAttachments(accepted)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /**
     * The original a reply or forward carries, in both parts. The body may still
     * be loading when the editor opens, so the caller can fill it later.
     */
    const quoteParts = useCallback((mail: FaberLoomInboxRow, kind: 'new' | 'reply' | 'replyAll' | 'forward'): { html: string; text: string } | null => {
      if (mailBody.kind !== 'ready') return null
      const original = mailBody.value.text
      if (original.trim().length === 0) return null
      const base = mail.subject ?? ''
      const sender = senderOf(mail.from)
      const who = sender.name.length > 0 ? sender.name : sender.address
      const attribution = t('email.replyAttribution', { date: emailDate(mail.date), from: who })
      const envelope = [
        `${t('email.from')}: ${who}`,
        `${t('field.to')}: ${mail.to ?? ''}`,
        `${t('field.subject')}: ${base}`,
        `${t('email.date')}: ${emailDate(mail.date)}`,
      ]
      // The empty line above the attribution is where the owner writes.
      if (kind === 'reply' || kind === 'replyAll') {
        return {
          html: `<p><br></p>${replyQuoteHtml(attribution, original)}`,
          text: `${attribution}\n${original.split('\n').map(line => `> ${line}`).join('\n')}`,
        }
      }
      if (kind === 'forward') {
        return {
          html: `<p><br></p>${forwardQuoteHtml(t('email.forwardHeader'), envelope, original)}`,
          text: [t('email.forwardHeader'), ...envelope, '', original].join('\n'),
        }
      }
      return null
    }, [mailBody, t])

    const openCompose = (kind: 'new' | 'reply' | 'replyAll' | 'forward' = 'new', mail?: FaberLoomInboxRow): void => {
      setComposing(true)
      setSelected(null)
      setDraftId(null)
      setComposeKind(kind)
      draftMetadataOwner.current = null
      setFromAccount(mail?.account ?? accounts[0] ?? '')
      const sender = mail === undefined ? { name: '', address: '' } : senderOf(mail.from)
      // The owner's own addresses never join the reply: writing to yourself is
      // the most common reply-all mistake.
      const own = new Set(accounts.map(entry => entry.trim().toLowerCase()))
      const others = (list: readonly string[]): string[] => [...new Set(list.map(entry => entry.trim()))]
        .filter(entry => entry.length > 0 && !own.has(entry.toLowerCase()))
      const replyTo = sender.address.length > 0 ? [sender.address] : []
      setTo(others(kind === 'replyAll'
        ? [...replyTo, ...addressesIn(mail?.to ?? null)]
        : kind === 'reply' ? replyTo : []).join(', '))
      setCc(kind === 'replyAll' ? others(addressesIn(mail?.cc ?? null)).join(', ') : '')
      setBcc('')
      const base = mail?.subject ?? ''
      setSubject(kind === 'new' || base.length === 0
        ? ''
        : `${kind === 'forward' ? t('email.forwardPrefix') : t('email.replyPrefix')} ${base}`)
      // The original travels with the reply and the forward, so the owner edits a
      // message that already answers what was written instead of retyping it.
      const parts = mail === undefined ? null : quoteParts(mail, kind)
      const quoted = parts?.html ?? ''
      const quotedText = parts?.text ?? ''
      quoteSettled.current = parts !== null || kind === 'new'
      // A send from this account starts with its signature unless the owner
      // turned that off for the account.
      const signature = accountSignature(mail?.account ?? accounts[0] ?? null)
      setBody(signature === null
        ? quotedText
        : quotedText.length === 0 ? signature.text : `${quotedText}\n\n${signature.text}`)
      const signatureBlock = signature === null ? '' : `<div data-email-signature="1">${signatureMarkup(signature) ?? ''}</div>`
      setBodyHtml(`${quoted}${signatureBlock}`)
      // A mailbox read over MCP keeps the draft here and sends only when the
      // server advertises its own send tool.
      setMcpSendBlocked(mail?.source === 'mcp'
        && (mailboxes.find(entry => entry.account === mail.account)?.capabilities?.send !== true))
      setInReplyTo(kind === 'reply' || kind === 'replyAll' ? mail?.messageId ?? null : null)
      setDraftReferences(kind === 'reply' || kind === 'replyAll'
        ? [
          ...(mail?.references ?? '').split(/\s+/u).filter(entry => entry.length > 0),
          ...mail?.messageId === null || mail?.messageId === undefined ? [] : [mail.messageId],
        ]
        : [])
      setAutoReply(kind === 'reply' || kind === 'replyAll')
      setUnknownSend(null)
      setSavedRevision(null)
      setBaseRevision(null)
      setSpaceId(null)
      setDraftHistory([])
      setComposeMail(mail ?? null)
      setOriginalOpen(kind === 'reply' || kind === 'replyAll')
      setAiText(null)
      setReplyBody(mailBody.kind === 'ready' ? (mailBody.value.text.length > 0 ? mailBody.value.text : null) : null)
      setAttachments([])
      if (kind === 'forward' && mail !== undefined) forwardAttachments(mail.id)
      setMessage(null)
    }

    /** Read the durable revisions of the draft that is still open. */
    const loadDraftRevisionHistory = (id: string): void => {
      draftMetadataOwner.current = id
      setDraftHistoryLoading(true)
      void draftSessionHistory(id).then((history) => {
        if (draftMetadataOwner.current !== id) return
        if (!history.ok) {
          setMessage(history.error.message)
          setDraftHistoryLoading(false)
          return
        }
        setDraftHistory(history.value)
        setDraftRevisionChoice(history.value.at(-1)?.revision.toString() ?? '')
        setDraftHistoryLoading(false)
      }).catch((cause: unknown) => {
        if (draftMetadataOwner.current !== id) return
        setDraftHistoryLoading(false)
        setMessage(String(cause))
      })
    }

    const openDraft = (draft: FaberLoomEmailDraftRow): void => {
      setComposing(true)
      setSelected(draft.id)
      setDraftId(draft.id)
      setComposeKind(draft.inReplyTo === null ? 'new' : 'reply')
      setFromAccount(draftAccountOf(draft, mailboxes) ?? accounts[0] ?? '')
      setTo(draft.to.join(', '))
      setCc(draft.cc.join(', '))
      setBcc(draft.bcc.join(', '))
      setSubject(draft.subject)
      setBody(draft.text)
      setBodyHtml(draft.html.length > 0 ? draft.html : textHtml(draft.text))
      setMcpSendBlocked(false)
      setInReplyTo(draft.inReplyTo)
      setDraftReferences(draft.references)
      setAutoReply(false)
      setUnknownSend(null)
      setSavedRevision(draft.revision)
      setBaseRevision(draft.revision)
      setSpaceId(draft.spaceId)
      setDraftHistory([])
      setComposeMail(draft.inReplyTo === null
        ? null
        : inboxRows.find(row => row.messageId === draft.inReplyTo) ?? null)
      // A stored draft keeps exactly the text it was saved with.
      quoteSettled.current = true
      setOriginalOpen(false)
      setAiText(draft.aiText)
      // A stored draft keeps the mail it answers as the AI's reference, so a
      // change request is grounded in the same source the reply read.
      setReplyBody(null)
      setAttachments(draft.attachments.map(attachment => ({
        name: attachment.name,
        mediaType: attachment.mediaType,
        size: attachment.size,
      })))
      setMessage(null)
      loadDraftRevisionHistory(draft.id)
    }

    /** Read the chosen files into the draft, within the service's limits. */
    const onFiles = (files: readonly File[] | null): void => {
      if (files === null) return
      const chosen = [...files]
      if (chosen.length === 0) return
      setMessage(null)
      void Promise.all(chosen.map(async (file): Promise<ComposerAttachment | undefined> => {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setMessage(t('email.attachmentTooLarge', { name: file.name }))
          return undefined
        }
        const bytes = new Uint8Array(await file.arrayBuffer())
        let binary = ''
        const chunk = 0x8000
        for (let index = 0; index < bytes.length; index += chunk) {
          binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
        }
        return {
          name: file.name,
          mediaType: file.type.length > 0 ? file.type : 'application/octet-stream',
          size: file.size,
          contentBase64: btoa(binary),
        }
      })).then((items) => {
        const accepted = items.filter((item): item is ComposerAttachment => item !== undefined)
        if (accepted.length === 0) return
        setAttachments((previous) => {
          const next = [...previous.filter(item => !accepted.some(added => added.name === item.name)), ...accepted]
          const total = next.reduce((sum, item) => sum + item.size, 0)
          if (total > MAX_DRAFT_ATTACHMENT_BYTES) {
            setMessage(t('email.attachmentsTooLarge'))
            return previous
          }
          return next
        })
        markEdited()
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Drop one file from the draft; the next save omits it. */
    const removeAttachment = (name: string): void => {
      setAttachments(previous => previous.filter(item => item.name !== name))
      markEdited()
    }

    /** Persist the exact visible draft against the revision its editor loaded. */
    const persist = async (options: { reload?: boolean } = {}): Promise<FaberLoomEmailDraftRow | null> => {
      setMessage(null)
      const result = await saveEmailDraft({
        ...draftId === null ? {} : { id: draftId },
        ...baseRevision === null || draftId === null ? {} : { expectedRevision: baseRevision },
        to: recipients(to),
        cc: recipients(cc),
        bcc: recipients(bcc),
        subject,
        text: body,
        html: bodyHtml,
        account: fromAccount.length === 0 || isMcpAccount(fromAccount) ? null : fromAccount,
        attachments: attachments.map(item => item.contentBase64 === undefined
          ? { name: item.name, mediaType: item.mediaType, size: item.size }
          : { name: item.name, mediaType: item.mediaType, size: item.size, contentBase64: item.contentBase64 }),
        aiText,
        inReplyTo,
        references: draftReferences,
        spaceId,
        ...composeMail === null ? {} : {
          originUid: composeMail.id,
          ...folder === null ? {} : { originMailbox: folder },
          originReason: composeKind,
        },
      })
      if (!result.ok) { setMessage(result.error.message); return null }
      setDraftId(result.value.id)
      setSavedRevision(result.value.revision)
      setBaseRevision(result.value.revision)
      setSpaceId(result.value.spaceId)
      setAiText(result.value.aiText)
      if (options.reload !== false) setReload(value => value + 1)
      return result.value
    }

    /** Create the initial reply through the durable agent; later edits use its chat. */
    const draftWithAi = (text: string): void => {
      const ask = text.trim()
      if (ask.length === 0) { setMessage(t('state.needsText')); return }
      setMessage(null)
      void emailDraftWithAi({
        to: recipients(to),
        cc: recipients(cc),
        bcc: recipients(bcc),
        account: fromAccount.length === 0 ? null : fromAccount,
        subject,
        instruction: ask,
        replyToBody: replyBody ?? (body.trim().length === 0 ? null : body),
        attachments: attachments.map(item => item.contentBase64 === undefined
          ? { name: item.name, mediaType: item.mediaType, size: item.size }
          : { name: item.name, mediaType: item.mediaType, size: item.size, contentBase64: item.contentBase64 }),
        inReplyTo,
        references: draftReferences,
        spaceId,
        ...composeMail === null ? {} : {
          originUid: composeMail.id,
          ...folder === null ? {} : { originMailbox: folder },
          originReason: composeKind,
        },
      }).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setDraftId(result.value.id)
        setBody(result.value.text)
        setBodyHtml(textHtml(result.value.text))
        setAiText(result.value.aiText)
        setBaseRevision(result.value.revision)
        setSpaceId(result.value.spaceId)
        markEdited()
        setReload(value => value + 1)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Save the visible message before opening its durable agent conversation. */
    const openDraftAgent = async (): Promise<void> => {
      if (draftAgentBusy) return
      setDraftAgentBusy(true)
      setMessage(null)
      try {
        // The FAB opens a conversation, not a mailbox refresh: the saved row is
        // already in hand, so reloading the panel would only re-read the servers.
        const saved = await persist({ reload: false })
        if (saved === null) return
        // The Space link belongs to the conversation, not to the editor: the
        // floating chat reads the card the opening call publishes.
        const opened = await openDraftChat(saved.id, t('email.draftSessionTitle', { subject: saved.subject }), {
          float: true,
          prompt: t('email.draftSummaryPrompt'),
        })
        if (!opened) setMessage(t('email.draftOpenFailed'))
      } catch (cause: unknown) {
        setMessage(String(cause))
      } finally {
        setDraftAgentBusy(false)
      }
    }

    /** Restore only from the explicit button, then reload the still-open draft. */
    const restoreDraftRevision = async (): Promise<void> => {
      if (draftId === null || baseRevision === null || draftRevisionChoice.length === 0 || draftRestoreBusy) return
      const revision = Number(draftRevisionChoice)
      if (!Number.isSafeInteger(revision)) return
      setDraftRestoreBusy(true)
      setMessage(null)
      try {
        const result = await draftRestore(draftId, revision, baseRevision)
        if (!result.ok) { setMessage(result.error.message); return }
        openDraft(result.value.draft)
        setReload(value => value + 1)
      } catch (cause: unknown) {
        setMessage(String(cause))
      } finally {
        setDraftRestoreBusy(false)
      }
    }

    // A reply is only drafted automatically once the owner has a learned voice:
    // with no experience the assistant presents the pending mail and waits.
    useEffect(() => {
      if (!autoReply || !composing) return
      if (voice.kind === 'loading') return
      setAutoReply(false)
      if (voice.kind !== 'ready' || voice.value.length === 0) return
      draftWithAi(t('email.autoReplyInstruction'))
    }, [autoReply, composing, voice])

    // The message body can arrive after the editor opened. Its original joins the
    // draft once, above the signature the composer already carried.
    useEffect(() => {
      if (!composing || composeMail === null || quoteSettled.current) return
      if (mailBody.kind !== 'ready') return
      const parts = quoteParts(composeMail, composeKind)
      quoteSettled.current = true
      if (parts === null) return
      setBodyHtml(previous => `${parts.html}${previous}`)
      setBody(previous => previous.length === 0 ? parts.text : `${parts.text}\n\n${previous}`)
    }, [composing, composeMail, composeKind, mailBody, quoteParts])

    const send = (): void => {
      void (async () => {
        const saved = await persist()
        if (saved === null) return
        const result = await sendEmailDraft(saved.id, saved.updatedAt, saved.revision)
        if (!result.ok) {
          setMessage(result.error.message)
          const attempts = await emailSendIntents(saved.id).catch((cause: unknown) => ({ ok: false as const, cause }))
          const persistedUnknown = attempts.ok && attempts.value.some(intent => intent.status === 'unknown')
          if (persistedUnknown) {
            setUnknownSend({ draftId: saved.id, message: result.error.message })
          }
          return
        }
        setUnknownSend(null)
        setComposing(false)
        setDraftId(null)
        setReload(value => value + 1)
      })()
    }

    /** Settle an attempt whose transport reply was lost. */
    const resolveUnknownSend = (resolution: 'sent' | 'failed'): void => {
      if (unknownSend === null) return
      void emailResolveSend(unknownSend.draftId, resolution).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setUnknownSend(null)
        if (resolution === 'sent') {
          setComposing(false)
          setDraftId(null)
          showNotice(t('email.sendUnknownSent'))
        } else {
          showNotice(t('email.sendUnknownFailed'))
        }
        setReload(value => value + 1)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Open the Space picker for one email, presetting a new Space title. */
    const openSpaceFor = (mail: FaberLoomInboxRow, target = '__new__'): void => {
      setSelected(mail.id)
      setComposing(false)
      setSpaceName(mail.subject ?? '')
      setSpaceTarget(target)
      setSpaceOpen(true)
    }

    /** Open the follow-up task this mail supports; footer and cards share it. */
    const createTaskFor = (mail: FaberLoomInboxRow): void => {
      setMessage(null)
      setSelected(mail.id)
      setEntryMail(mail)
    }

    /**
     * Create what the open entry names: the order through the board's one
     * idempotent task entry, or the Space with `inheritContext: false` so reading
     * a message turns on no document, inheritance or permission.
     * @param input - the target, the origin and the title the form sent.
     * @returns what the write created, for the form's result line.
     */
    const createFromMailEntry = async (input: CreateEntryInput): Promise<CreateEntryResult> => {
      const mail = entryMail
      const accountRef = mail?.account ?? null
      if (input.target === 'space') {
        createSpace(input.title, null, null, false)
        return { created: true, id: null }
      }
      const result = await openTaskEntry({
        kind: input.kind === 'notice' ? 'notice' : input.kind === 'manual' ? 'scratch' : 'email',
        title: input.title,
        ...input.ref === null ? {} : { ref: input.ref },
        ...input.spaceId === null ? {} : { spaceId: input.spaceId },
        ...accountRef === null ? {} : { accountRef },
      })
      if (!result.ok) throw new Error(result.error.message)
      setMessage(t('task.created', { title: input.title }))
      return { created: true, id: result.value.id }
    }

    /** Run one smart card: ask the assistant, create the task, or link the Space. */
    const runSuggestion = (suggestion: MailSuggestion): void => {
      if (suggestion.id === 'space') {
        if (chosenMail !== null && suggestion.spaceId !== null) openSpaceFor(chosenMail, suggestion.spaceId)
        return
      }
      if (suggestion.id === 'spaceNew') {
        if (chosenMail !== null) openSpaceFor(chosenMail)
        return
      }
      if (suggestion.id === 'task') {
        if (chosenMail !== null) createTaskFor(chosenMail)
        return
      }
      if (suggestion.prompt !== null) askAssistant(suggestion.prompt)
    }

    const appendRoutine = (role: string, content: string): void => {
      setRoutineMessages(current => [...current, { role, content }])
    }

    const sendRoutine = (): void => {
      const text = routineInput.trim()
      if (text.length === 0 || routineBusy) return
      const next = [...routineMessages, { role: 'user', content: text }]
      setRoutineMessages(next)
      setRoutineInput('')
      setRoutineBusy(true)
      void routineChat(selected ?? '', next, chosenMail?.subject ?? null, chosenMail?.from ?? null).then((result) => {
        setRoutineBusy(false)
        appendRoutine('assistant', result.ok ? result.value : result.error.message)
      }).catch(() => {
        setRoutineBusy(false)
        appendRoutine('assistant', t('routine.failed'))
      })
    }

    const createRoutine = (): void => {
      const instruction = routineMessages.filter(entry => entry.role === 'user').map(entry => entry.content).join('\n')
      if (instruction.trim().length === 0 || routineBusy) return
      setRoutineBusy(true)
      void routineFromEmail(selected ?? '', chosenMail?.subject ?? '', instruction, chosenMail?.subject ?? null, chosenMail?.from ?? null).then((result) => {
        setRoutineBusy(false)
        if (!result.ok) { appendRoutine('assistant', result.error.message); return }
        setRoutineCreated(result.value)
        appendRoutine('assistant', `${t('routine.created')}: ${result.value.name}`)
      }).catch(() => {
        setRoutineBusy(false)
        appendRoutine('assistant', t('routine.failed'))
      })
    }


    /** Load one account's signature into the editor. */
    const openSignature = (account: string): void => {
      const row = signatureRows.find(entry => (entry.account ?? '') === account)
      setSignatureAccount(account)
      setSignatureText(row?.text ?? '')
      setSignatureHtml(row?.html ?? '')
      setSignaturePreview((row?.html ?? '').length > 0)
      setSignatureAuto(row?.auto ?? true)
      setSignatureOpen(true)
    }

    /** Store the editor's signature; an empty body removes it. */
    const persistSignature = (event: FormEvent): void => {
      event.preventDefault()
      setMessage(null)
      void saveEmailSignature(
        signatureAccount.length === 0 ? null : signatureAccount,
        signatureText,
        signatureAuto,
        signatureHtml,
      )
        .then((result) => {
          if (!result.ok) { setMessage(result.error.message); return }
          showNotice(t('email.signatureSaved'))
          setReload(value => value + 1)
        })
        .catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Remove the signature of the account open in the editor. */
    const removeSignature = (): void => {
      setMessage(null)
      void deleteEmailSignature(signatureAccount.length === 0 ? null : signatureAccount).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setSignatureText('')
        setSignatureHtml('')
        setSignaturePreview(false)
        showNotice(t('email.signatureDeleted'))
        setReload(value => value + 1)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Append one uploaded image to the signature markup as a data URL. */
    const addSignatureImage = (file: File | undefined): void => {
      if (file === undefined) return
      if (!file.type.startsWith('image/')) { setMessage(t('email.signatureImageType')); return }
      if (file.size > SIGNATURE_IMAGE_MAX_BYTES) { setMessage(t('email.signatureImageTooLarge')); return }
      const reader = new FileReader()
      reader.addEventListener('load', () => {
        const source = typeof reader.result === 'string' ? reader.result : ''
        if (source.length === 0) return
        setSignatureHtml(html => `${html}${html.length === 0 ? '' : '\n'}<p><img src="${source}" alt="${file.name.replace(/"/gu, '')}" style="max-width:100%"></p>`)
        setSignaturePreview(true)
      })
      reader.readAsDataURL(file)
    }

    /** Put the current sender's signature at the end of the body, once. */
    const insertSignature = (): void => {
      const signature = accountSignature(fromAccount.length === 0 ? null : fromAccount)
      if (signature === null) { setMessage(t('email.signatureMissing')); return }
      if (bodyHtml.includes('data-email-signature')) return
      setBodyHtml(`${bodyHtml}<div data-email-signature="1">${signatureMarkup(signature) ?? ''}</div>`)
      setBody(body.length === 0 ? signature.text : `${body}\n\n${signature.text}`)
      markEdited()
    }

    const discard = (): void => {
      if (draftId === null) { setComposing(false); return }
      void deleteEmailDraft(draftId)
        .then((result) => {
          if (!result.ok) { setMessage(result.error.message); return }
          setComposing(false)
          setDraftId(null)
          setReload(value => value + 1)
        })
        .catch((cause: unknown) => { setMessage(String(cause)) })
    }

    const markRead = (mail: FaberLoomInboxRow): void => {
      setMessage(null)
      void emailMarkSeen(mail.id, true, folder ?? undefined).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        showNotice(t('email.markedRead'))
        setReload(value => value + 1)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    const trashMail = (mail: FaberLoomInboxRow): void => {
      setMessage(null)
      void emailTrash(mail.id, mail.from ?? undefined, mail.subject ?? undefined, folder ?? undefined).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        const next = inboxRows.filter(row => row.id !== mail.id)
        setInboxRows(next)
        emailInboxCache = { ...emailInboxCache, rows: next, at: Date.now() }
        if (selected === mail.id) setSelected(null)
        setUndoTrash({ id: mail.id, mailbox: result.value.movedTo })
        showNotice(t('email.trashed'))
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Start the long press that opens one row's menu without a fixed control. */
    const beginMailPress = (id: string): void => {
      mailLongPressed.current = false
      window.clearTimeout(mailPress.current)
      mailPress.current = window.setTimeout(() => {
        mailLongPressed.current = true
        setMailMenuSignal(current => ({ id, count: current.count + 1 }))
      }, 450)
    }

    /** End the press timer without opening anything. */
    const endMailPress = (): void => {
      window.clearTimeout(mailPress.current)
      mailPress.current = undefined
    }

    useEffect(() => () => { window.clearTimeout(mailPress.current) }, [])

    // A row menu that moves a mail hands the focus to the reader's own folder
    // control, which is where the destination is chosen (F29, B7).
    useEffect(() => {
      if (!moveFocusPending) return
      setMoveFocusPending(false)
      moveSelectRef.current?.focus()
    }, [moveFocusPending])

    /** Remove one stored draft and leave its editor closed. */
    const removeDraft = (draft: FaberLoomEmailDraftRow): void => {
      setMessage(null)
      void deleteEmailDraft(draft.id).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        if (selected === draft.id) {
          setSelected(null)
          setComposing(false)
          setDraftId(null)
        }
        setReload(value => value + 1)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    const spaceOptions = useMemo(() => uniqueSpaces(overview?.spaces ?? []), [overview])

    const spaceLabel = (space: FaberLoomOverview['spaces'][number]): string => {
      const byId = new Map((overview?.spaces ?? []).map(candidate => [candidate.id, candidate]))
      let depth = 0
      let parent = space.parentId
      while (parent !== null) {
        const parentSpace = byId.get(parent)
        if (parentSpace === undefined) break
        depth += 1
        parent = parentSpace.parentId
      }
      return `${'- '.repeat(depth)}${space.title}`
    }

    // Same-subject messages already in the list form the thread the reader
    // shows under its header; the server exposes no thread id, so the
    // reply/forward prefix is the grouping key.
    const threadRows = useMemo(() => {
      if (chosenMail === null) return []
      const key = threadKey(chosenMail.subject)
      if (key.length === 0) return []
      return inboxRows.filter(row => row.id !== chosenMail.id && threadKey(row.subject) === key)
    }, [chosenMail, inboxRows])

    // The Space this mail repeats in its subject or sender, if any.
    const assistantSpaceMatch = useMemo(
      () => (chosenMail === null ? null : spaceMatchFor(chosenMail, spaceOptions)),
      [chosenMail, spaceOptions],
    )

    // Cards derive from this mail's own words, its thread, and the Space match.
    const assistantSuggestions = useMemo(
      () => (chosenMail === null ? [] : mailSuggestions(t, {
        subject: chosenMail.subject,
        from: chosenMail.from,
        body: mailBody.kind === 'ready' ? mailBody.value.text : '',
        threadCount: threadRows.length + 1,
        space: assistantSpaceMatch,
      })),
      [chosenMail, mailBody, threadRows.length, assistantSpaceMatch, t],
    )

    // Native Markdown chrome (copy button and footnotes) in the panel's locale.
    const markdownLabels = useMemo(() => ({
      code: { copyLabel: t('email.assistantCopy'), copiedLabel: t('email.assistantCopied') },
      footnotes: t('email.assistantFootnotes'),
    }), [t])

    // The mail's Space match can resolve after the card first mounts (overview
    // loading); republish so the same card switches from create to add.
    const chosenModel = assistantModel === null ? [] : assistantModel.split('\u0000')
    const chosenEntry = assistantCatalog
      .flatMap(provider => (provider.entries ?? []).map(entry => ({ provider: provider.id, entry })))
      .find(candidate => candidate.provider === chosenModel[0] && candidate.entry.id === chosenModel[1])
      ?.entry
    const modelLabel = chosenEntry?.name ?? chosenModel[1]
      ?? assistantCatalog[0]?.entries?.[0]?.name ?? assistantCatalog[0]?.models[0]
      ?? t('email.assistantModelDefault')
    const activeEntry = chosenEntry ?? assistantCatalog[0]?.entries?.[0]
    const effortOptions = activeEntry?.reasoning?.efforts ?? []
    const defaultEffort = activeEntry?.reasoning?.defaultEffort ?? null
    const defaultEffortLabel = defaultEffort === null
      ? null
      : effortOptions.find(effort => effort.id === defaultEffort)?.name ?? defaultEffort
    const effortLabel = assistantEffort.length === 0
      ? defaultEffortLabel ?? t('email.assistantEffortDefault')
      : effortOptions.find(effort => effort.id === assistantEffort)?.name
        ?? t(EFFORT_LABEL[assistantEffort] ?? 'email.assistantEffortDefault')

    const tableState = mode === 'inbox'
      ? { kind: inboxState, message: inboxError ?? '' }
      : drafts

    /** The look the owner picked; switching repaints the surface and nothing else. */
    const switchLook = (): void => {
      const next = nextLook(look)
      setLook(next)
      writeStoredLook(typeof localStorage === 'undefined' ? undefined : localStorage, next)
    }
    const reading = composing || (mode === 'inbox' && chosenMail !== null)

    /** Reader fields, shared by the side pane and the narrow single-pane view. */
    const readerFields = (
      <MailBodyView mail={chosenMail} body={reader} t={t} accountLabel={accountLabel} />
    )

    /** Trash folder of the account this mail belongs to, when the server declares one. */
    const trashFolderOf = (mail: FaberLoomInboxRow | null): string | null => {
      if (mail === null) return null
      const group = mailboxes.find(entry => entry.connectionId === mail.connectionId)
        ?? mailboxes.find(entry => entry.account === mail.account)
      return group?.folders.find(entry => entry.specialUse === 'trash')?.name ?? null
    }
    const readingTrash = folder !== null && trashFolderOf(chosenMail) === folder
    const moveTargets = chosenMail === null
      ? []
      : (mailboxes.find(entry => entry.connectionId === chosenMail.connectionId)
        ?? mailboxes.find(entry => entry.account === chosenMail.account))?.folders
        .filter(entry => entry.name !== folder) ?? []

    /** Run one mailbox write and refresh the page it changes. */
    const writeMail = (run: () => Promise<Result<unknown>>, done?: () => void): void => {
      setMessage(null)
      setNotice(null)
      void run().then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        done?.()
        setReload(value => value + 1)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Folders the mail's own account declares, minus the one it sits in. */
    const foldersFor = (mail: FaberLoomInboxRow): readonly string[] => {
      const group = mailboxes.find(entry => entry.connectionId === mail.connectionId)
        ?? mailboxes.find(entry => entry.account === mail.account)
      return (group?.folders ?? []).filter(entry => entry.name !== folder).map(entry => entry.name)
    }

    /**
     * The rows V3_03 names for one mail row's "⋯". A row whose capability is
     * missing keeps its place, blocked with one line of reason.
     * @param mail - the row the menu belongs to.
     * @returns rows and the divider the brief marks.
     */
    const rowMenuEntries = (mail: FaberLoomInboxRow): readonly SurfaceMenuEntry[] => {
      const match = spaceMatchFor(mail, overview?.spaces ?? [])
      const openWith = (run: () => void) => (): void => { setSelected(mail.id); run() }
      return mailRowMenuEntriesOf(
        t,
        {
          space: match === null ? null : { id: match.id, title: match.title },
          canMoveFolder: foldersFor(mail).length > 0,
          // Only a named mailbox can already be the trash one; with no folder
          // selected the row must stay able to trash the mail.
          alreadyInTrash: folder !== null && trashFolderOf(mail) === folder,
        },
        {
          markRead: () => { markRead(mail) },
          assign: openWith(() => { if (match !== null) { setSpaceTarget(match.id); setSpaceName(''); setSpaceOpen(true) } }),
          createTask: openWith(() => {
            setMessage(null)
            setEntryMail(mail)
          }),
          createSpace: openWith(() => { setSpaceTarget('__new__'); setSpaceName(''); setSpaceOpen(true) }),
          toRoutine: openWith(() => { setRoutineOpen(true) }),
          moveFolder: openWith(() => { setMoveFocusPending(true) }),
          forward: () => { openCompose('forward', mail) },
          trash: () => { trashMail(mail) },
        },
      )
    }

    /** The five rows of the thread header menu (V3_03, center thread). */
    const threadMenuEntries = chosenMail === null
      ? []
      : threadHeaderMenuEntriesOf(t, {
        forward: () => { openCompose('forward', chosenMail) },
        assignSpace: () => {
          setSpaceTarget(assistantSpaceMatch?.id ?? '__new__')
          setSpaceName('')
          setSpaceOpen(true)
        },
        createTask: () => {
          setMessage(null)
          setEntryMail(chosenMail)
        },
        toRoutine: () => { setRoutineOpen(true) },
      })

    /** Reader gestures; MCP offers only the actions its server advertises. */
    const chosenMailGroup = chosenMail === null
      ? undefined
      : mailboxes.find(entry => entry.account === chosenMail.account)
    const mcpActions = chosenMailIsMcp ? chosenMailGroup?.capabilities ?? null : null
    const canMarkSeen = !chosenMailIsMcp || mcpActions?.markSeen === true
    const canMove = !chosenMailIsMcp || mcpActions?.move === true
    const canTrash = !chosenMailIsMcp || mcpActions?.trash === true
    const canRestore = !chosenMailIsMcp || mcpActions?.restore === true
    // Replying composes a draft here whatever the source is; the send path picks
    // the channel from where the message came.
    const noMcpActions = chosenMailIsMcp && !canMarkSeen && !canMove && !canTrash && !canRestore
    const readerActions = (
      <>
        {noMcpActions ? <span className={styles.cellMuted}>{t('email.mcpReadOnly')}</span> : null}
        {canMarkSeen
          ? (
            <button className={styles.secondary} type="button"
              title={chosenMail?.seen === true ? t('email.hintMarkUnread') : t('email.hintMarkRead')}
              onClick={() => {
                if (chosenMail === null) return
                writeMail(() => emailMarkSeen(chosenMail.id, ! chosenMail.seen, folder ?? undefined))
              }}>{chosenMail?.seen === true ? t('email.markUnread') : t('email.markRead')}</button>
          )
          : null}
        {canMove
          ? (
            <select ref={moveSelectRef} className={styles.secondary} aria-label={t('email.move')} value=""
              onChange={(event) => {
                const destination = event.target.value
                event.target.value = ''
                if (chosenMail === null || destination.length === 0) return
                writeMail(
                  () => emailMove(chosenMail.id, destination, folder ?? undefined),
                  () => { setSelected(null); showNotice(t('email.movedTo', { folder: folderLabel(destination) })) },
                )
              }}>
              <option value="">{t('email.move')}</option>
              {moveTargets.map(entry => <option key={entry.name} value={entry.name}>{folderLabel(entry.name)}</option>)}
            </select>
          )
          : null}
        {readingTrash
          ? (canRestore
            ? (
              <button className={styles.secondary} type="button" title={t('email.hintRestore')} onClick={() => {
                if (chosenMail === null) return
                writeMail(
                  () => emailRestore(chosenMail.id, folder),
                  () => { setSelected(null); showNotice(t('email.restored')) },
                )
              }}>{t('email.restore')}</button>
            )
            : null)
          : (canTrash
            ? (
              <button className={styles.danger} type="button" title={t('email.hintTrash')} onClick={() => {
                if (chosenMail === null) return
                writeMail(
                  () => emailTrash(chosenMail.id, chosenMail.from ?? undefined, chosenMail.subject ?? undefined, folder ?? undefined),
                  () => { setSelected(null); showNotice(t('email.trashed')) },
                )
              }}>{t('email.trash')}</button>
            )
            : null)}
        <button className={styles.secondary} type="button" title={t('email.hintReplyAll')}
          onClick={() => { if (chosenMail !== null) openCompose('replyAll', chosenMail) }}>{t('email.replyAll')}</button>
      </>
    )

    /** Labels the body editor's toolbar reads, one entry per command. */
    const formatLabels = useMemo(() => ({
      body: t('field.body'),
      placeholder: t('email.composePlaceholder'),
      bold: t('email.format.bold'),
      italic: t('email.format.italic'),
      underline: t('email.format.underline'),
      colour: t('email.format.color'),
      alignLeft: t('email.format.alignLeft'),
      alignCentre: t('email.format.alignCenter'),
      alignRight: t('email.format.alignRight'),
      bulletList: t('email.format.bullets'),
      numberList: t('email.format.numbers'),
      code: t('email.format.code'),
      quote: t('email.format.quote'),
      clear: t('email.format.clear'),
    }), [t])
    /** The signature the open compose carries, and whether the body already holds it. */
    const composeSignature = accountSignature(fromAccount.length === 0 ? null : fromAccount)
    const signatureInBody = bodyHtml.includes('data-email-signature')

    /** The editor, the original it answers, and the actions a draft offers. */
    const composePane = (
      <article className={styles.emailComposeCard}>
        {composeMail === null
          ? null
          : (
            <section className={styles.emailReplyOriginal}>
              <header className={styles.emailReplyOriginalHeader}>
                <span className={styles.mailAvatar} aria-hidden="true">{initialsOf(senderOf(composeMail.from).name)}</span>
                <span className={styles.emailReplyOriginalWho}>
                  <span className={styles.emailReplyOriginalName}>{senderOf(composeMail.from).name || t('cell.none')}</span>
                  <span className={styles.emailReplyOriginalAddress}>{senderOf(composeMail.from).address}</span>
                  <span className={styles.emailReplyOriginalDate}>{emailDate(composeMail.date)}</span>
                </span>
                <button className={styles.ghost} type="button" aria-expanded={originalOpen}
                  onClick={() => { setOriginalOpen(open => !open) }}>{t('email.original')}</button>
              </header>
              {!originalOpen || replyBody === null
                ? null
                : <div className={styles.emailReplyOriginalBody}>{replyBody}</div>}
            </section>
          )}
        <header className={styles.emailComposeHeader}>
          <div className={styles.emailComposeTitleBlock}>
            <h2 className={styles.emailComposeHeading}>{draftId === null
              ? (composeKind === 'forward' ? t('email.forwardTitle') : t('email.newDraft'))
              : t('email.draft')}</h2>
            {composeMail === null
              ? null
              : (
                <p className={styles.emailComposeReplyTo}>
                  {composeKind === 'forward'
                    ? t('email.forwardContext', { subject: composeMail.subject ?? t('email.read') })
                    : t('email.replyContext', { subject: composeMail.subject ?? t('email.read') })}
                </p>
              )}
            <input className={styles.emailComposeSubject} type="text" autoComplete="off"
              aria-label={t('field.subject')} placeholder={t('field.subject')} value={subject}
              onChange={(event) => { setSubject(event.target.value); markEdited() }} />
          </div>
          <button className={styles.ghost} type="button" onClick={() => { setComposing(false) }}>{t('action.close')}</button>
        </header>
        <div className={styles.emailComposeMeta}>
          <div className={styles.emailComposeMetaRow}>
            <span className={styles.emailComposeInlineLabel}>{t('email.from')}</span>
            {isMcpAccount(fromAccount)
              // A reply to MCP mail leaves through that mailbox, so the sender
              // is a fact of the message rather than a choice here.
              ? <span className={styles.emailComposeSourceText}>{accountLabel(fromAccount)}</span>
              : (
                <select className={styles.emailComposeInlineSelect} aria-label={t('email.from')} value={fromAccount}
                  onChange={(event) => {
                    // The body editor swaps the signature block itself when the
                    // sender changes, so the body is never edited twice.
                    setFromAccount(event.target.value)
                    markEdited()
                  }}>
                  <option value="">{t('email.fromPrimary')}</option>
                  {accounts
                    .filter(account => !isMcpAccount(account))
                    .map(account => <option key={account} value={account}>{account}</option>)}
                </select>
              )}
          </div>
          <div className={styles.emailComposeMetaRow}>
            <RecipientField label={t('field.to')} value={to} placeholder={t('email.toPlaceholder')}
              suggestions={knownAddresses} removeLabel={t('action.remove')}
              onChange={(next) => { setTo(next); markEdited() }} />
          </div>
          <div className={styles.emailComposeMetaRow}>
            <RecipientField label={t('field.cc')} value={cc} placeholder={t('email.ccPlaceholder')}
              suggestions={knownAddresses} removeLabel={t('action.remove')}
              onChange={(next) => { setCc(next); markEdited() }} />
          </div>
          <div className={styles.emailComposeMetaRow}>
            <RecipientField label={t('field.bcc')} value={bcc} placeholder={t('email.bccPlaceholder')}
              suggestions={knownAddresses} removeLabel={t('action.remove')}
              onChange={(next) => { setBcc(next); markEdited() }} />
          </div>
        </div>
        <EmailBodyEditor
          html={bodyHtml}
          signatureHtml={signatureMarkup(composeSignature)}
          signatureKey={fromAccount}
          labels={formatLabels}
          onChange={({ html: nextHtml, text: nextText }) => {
            if (nextHtml !== bodyHtml) markEdited()
            setBodyHtml(nextHtml)
            setBody(nextText)
          }}
          onPasteFiles={(files) => {
            if (files.length === 0) return
            onFiles(files)
            showNotice(t('email.pastedFiles', { count: files.length }))
          }}
          autoFocus={composeMail !== null} />
        {attachments.length === 0
          ? null
          : (
            <ul className={styles.emailAttachmentChips}>
              {attachments.map(item => (
                <li key={item.name} className={styles.emailAttachmentChip}>
                  <FileKindIcon kind={fileIconKind(item.name)} size={14} />
                  <span className={styles.emailAttachmentChipName} title={item.name}>{item.name}</span>
                  <span className={styles.cellMuted}>{sizeLabel(item.size)}</span>
                  <button className={styles.emailAttachmentChipRemove} type="button"
                    aria-label={`${t('action.remove')} ${item.name}`} onClick={() => { removeAttachment(item.name) }}>
                    <IconCloseOutline16 size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        {savedRevision === null
          ? null
          : <p className={styles.emailComposeReview}>{t('email.reviewRevision', { revision: savedRevision.slice(0, 12) })}</p>}
        {unknownSend === null
          ? null
          : (
            <section className={styles.emailComposeUnknown} role="alert">
              <p className={styles.emailComposeUnknownTitle}>{t('email.sendUnknownTitle')}</p>
              <p className={styles.emailComposeUnknownText}>{t('email.sendUnknownText')}</p>
              <span className={styles.tools}>
                <button className={styles.primary} type="button" onClick={() => { resolveUnknownSend('sent') }}>{t('email.sendUnknownYes')}</button>
                <button className={styles.secondary} type="button" onClick={() => { resolveUnknownSend('failed') }}>{t('email.sendUnknownNo')}</button>
              </span>
            </section>
          )}
        {draftAgentBusy
          ? <span className={styles.emailAssistantPreparing} role="status">{t('email.draftOpening')}</span>
          : null}
        <button className={`${styles.primary} ${styles.emailAssistantFab} ${styles.emailAssistantFabCompose}`} type="button"
          disabled={draftAgentBusy} aria-label={t('email.assistant')} title={t('email.assistant')}
          onClick={() => { void openDraftAgent() }}><FlIconBrandLoom size={22} /></button>
        <footer className={styles.emailComposeToolbar}>
          <button className={styles.primary} type="button" onClick={send} disabled={mcpSendBlocked}
            title={mcpSendBlocked ? t('email.mcpSendUnavailable') : undefined}>{t('email.send')}</button>
          {mcpSendBlocked
            ? <span className={styles.emailComposeBlocked}>{t('email.mcpSendUnavailable')}</span>
            : null}
          <input ref={attachInput} className={styles.emailComposeFileInput} type="file" multiple
            aria-label={t('field.attachments')} onChange={(event) => {
              onFiles(event.target.files === null ? null : [...event.target.files])
              event.target.value = ''
            }} />
          <button className={styles.emailComposeTool} type="button" title={t('email.attachFile')}
            aria-label={t('email.attachFile')} onClick={() => { attachInput.current?.click() }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m21.4 11.6-8.9 8.9a6 6 0 0 1-8.5-8.5l8.9-8.9a4 4 0 0 1 5.7 5.7l-8.9 8.9a2 2 0 0 1-2.8-2.8l8.2-8.2" />
            </svg>
          </button>
          {composeSignature === null || signatureInBody
            ? null
            : (
              <button className={styles.emailComposeToolText} type="button" title={t('email.insertSignature')}
                onClick={insertSignature}>{t('email.insertSignature')}</button>
            )}
          <span className={styles.emailComposeSpacer} />
          {draftId === null || draftHistory.length === 0
            ? draftId !== null && draftHistoryLoading
              ? <span className={styles.emailComposeReview}>{t('state.loading')}</span>
              : null
            : (
              <>
                <span className={styles.emailComposeInlineLabel}>{t('email.draftRevision')}</span>
                <select className={styles.emailComposeInlineSelect} aria-label={t('email.draftRevision')}
                  value={draftRevisionChoice} onChange={(event) => { setDraftRevisionChoice(event.target.value) }}>
                  {draftHistory.map(revision => (
                    <option key={revision.revision} value={String(revision.revision)}>
                      {`#${String(revision.revision)} · ${t(draftRevisionSourceKey(revision.source))}${revision.instruction === null ? '' : ` · ${revision.instruction}`}`}
                    </option>
                  ))}
                </select>
                <button className={styles.primary} type="button" disabled={draftRestoreBusy}
                  onClick={() => { void restoreDraftRevision() }}>{t('email.draftRestore')}</button>
              </>
            )}
          <button className={styles.ghost} type="button" onClick={() => { void persist() }}>{t('action.save')}</button>
          <button className={styles.danger} type="button" onClick={discard} aria-label={t('action.delete')}>
            <IconTrashOutline16 size={15} />
          </button>
        </footer>
      </article>
    )

    /** One criterion row, global or scoped to the account whose row carries it. */
    const viewRow = (next: 'all' | 'unread' | 'flagged' | 'important' | 'awaiting', label: string, account: string | null = null, count?: string) => {
      const active = mode === 'inbox' && folder === null && criterion === next && accountFilter === account
      return (
        <button type="button" key={`${next}:${account ?? 'all'}`}
          className={active ? styles.emailRailActive : styles.emailRailRow}
          aria-current={active ? 'page' : undefined}
          onClick={() => { chooseView(next, account) }}>
          <span>{label}</span>{count === undefined ? null : <span className={styles.emailRailCount}>{count}</span>}
        </button>
      )
    }

    /** Custom folders are the categories this mailbox actually publishes. */
    const categoriesRow = (key: string, groups: readonly FaberLoomMailboxGroup[]) => {
      const found = groups.flatMap(group => (group.account ?? '').length === 0 ? [] : group.folders
        .filter(entry => entry.specialUse === null && !SYSTEM_FOLDER_NAME.test(folderLabel(entry.name)))
        .map(entry => ({ account: group.account ?? '', name: entry.name })))
      // The global row lists each category once; the per-account rows keep
      // every account's own copy reachable.
      const entries = key === 'all'
        ? [...new Map(found.map(entry => [entry.name, entry])).values()]
        : found
      const open = categoriesOpen[key] === true
      return (
        <div key={`categories:${key}`}>
          <button type="button" className={styles.emailRailRow} aria-expanded={open}
            onClick={() => { setCategoriesOpen(current => ({ ...current, [key]: !open })) }}>
            <span className={styles.emailRailChevron}><IconChevronRightOutline14 size={12} /></span>
            <span className={styles.emailRailLabel}>{t('email.categories')}</span>
            <span className={styles.emailRailCount}>{String(entries.length)}</span>
          </button>
          {open
            ? (
              <div className={styles.emailRailFolders}>
                {entries.length === 0
                  ? <span className={styles.emailRailFolderEmpty}>{t('email.noCategories')}</span>
                  : entries.map(entry => (
                    <button type="button" key={`${entry.account}:${entry.name}`}
                      className={folder === entry.name && accountFilter === entry.account
                        ? styles.emailRailFolderActive
                        : styles.emailRailFolder}
                      onClick={() => { chooseFolder(entry.account, entry.name) }}>
                      {folderLabel(entry.name)}
                    </button>
                  ))}
              </div>
            )
            : null}
        </div>
      )
    }

    /** System folders (trash, junk) stay reachable but out of the categories. */
    const foldersRow = (key: string, groups: readonly FaberLoomMailboxGroup[]) => {
      const entries = groups.flatMap(group => (group.account ?? '').length === 0 ? [] : group.folders
        .filter(entry => entry.specialUse !== 'inbox' && entry.specialUse !== 'sent' && entry.specialUse !== 'drafts')
        .filter(entry => entry.specialUse !== null || SYSTEM_FOLDER_NAME.test(folderLabel(entry.name)))
        .map(entry => ({ account: group.account ?? '', name: entry.name })))
      if (entries.length === 0) return null
      const open = foldersOpen[key] === true
      return (
        <div key={`folders:${key}`}>
          <button type="button" className={styles.emailRailRow} aria-expanded={open}
            onClick={() => { setFoldersOpen(current => ({ ...current, [key]: !open })) }}>
            <span className={styles.emailRailChevron}><IconChevronRightOutline14 size={12} /></span>
            <span className={styles.emailRailLabel}>{t('email.folders')}</span>
            <span className={styles.emailRailCount}>{String(entries.length)}</span>
          </button>
          {open
            ? (
              <div className={styles.emailRailFolders}>
                {entries.map(entry => (
                  <button type="button" key={`${entry.account}:${entry.name}`}
                    className={folder === entry.name && accountFilter === entry.account
                      ? styles.emailRailFolderActive
                      : styles.emailRailFolder}
                    onClick={() => { chooseFolder(entry.account, entry.name) }}>
                    {folderLabel(entry.name)}
                  </button>
                ))}
              </div>
            )
            : null}
        </div>
      )
    }

    /** Sent folder of one account, or of the account that publishes it. */
    const sentRow = (account: string | null = null) => (
      <button type="button" className={styles.emailRailRow} onClick={() => { chooseSent(account) }}>
        <span>{t('email.sent')}</span>
      </button>
    )

    return (
      <Screen title={t('panel.email.title')} dense
        trailing={(
          <>
            <input className={styles.paneSearch} style={{ width: 200, padding: '8px 10px' }}
              aria-label={t('email.search')} placeholder={t('email.search')}
              defaultValue={query}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                setQuery(event.currentTarget.value.trim())
                setPage(1); setSelected(null); setComposing(false)
              }} />
            <button className={styles.secondary} type="button" onClick={switchLook}>{t('email.look')}</button>
            <button className={styles.secondary} type="button"
              onClick={() => { openSignature(fromAccount.length === 0 ? '' : fromAccount) }}>{t('email.signature')}</button>
            <button className={styles.primary} type="button" onClick={() => { openCompose('new') }}>{t('email.newDraft')}</button>
          </>
        )}>
        {signatureOpen
          ? (
            <form className={styles.emailSignatureEditor} aria-label={t('email.signature')} onSubmit={persistSignature}>
              <div className={styles.emailSignatureRow}>
                <Field label={t('email.signatureFor')}>
                  <select value={signatureAccount} onChange={(event) => { openSignature(event.target.value) }}>
                    <option value="">{t('email.fromPrimary')}</option>
                    {accounts.map(account => (
                      <option key={account} value={account}>
                        {isMcpAccount(account)
                          ? t('email.signatureAccountReadOnly', { account: accountLabel(account) })
                          : accountLabel(account)}
                      </option>
                    ))}
                  </select>
                </Field>
                <label className={styles.emailSignatureAuto}>
                  <input type="checkbox" checked={signatureAuto}
                    onChange={(event) => { setSignatureAuto(event.target.checked) }} />
                  <span>{t('email.signatureAuto')}</span>
                </label>
              </div>
              <Field label={t('email.signatureText')} hint={t('email.signatureHint')}>
                <textarea rows={5} value={signatureText} placeholder={t('email.signaturePlaceholder')}
                  aria-label={t('email.signatureText')}
                  onChange={(event) => { setSignatureText(event.target.value) }} />
              </Field>
              <Field label={t('email.signatureHtml')} hint={t('email.signatureHtmlHint')}>
                <textarea rows={5} value={signatureHtml} placeholder={t('email.signatureHtmlPlaceholder')}
                  aria-label={t('email.signatureHtml')} spellCheck={false}
                  onChange={(event) => { setSignatureHtml(event.target.value) }} />
              </Field>
              <span className={styles.tools}>
                <button className={styles.secondary} type="button"
                  onClick={() => { signatureImageInput.current?.click() }}>{t('email.signatureImage')}</button>
                <button className={styles.secondary} type="button" aria-pressed={signaturePreview}
                  onClick={() => { setSignaturePreview(value => !value) }}>
                  {signaturePreview ? t('email.signaturePreviewHide') : t('email.signaturePreviewShow')}
                </button>
                <input ref={signatureImageInput} className={styles.emailComposeFileInput} type="file"
                  accept="image/*" aria-label={t('email.signatureImage')}
                  onChange={(event) => {
                    addSignatureImage(event.target.files?.[0])
                    event.target.value = ''
                  }} />
              </span>
              {signaturePreview
                ? (
                  <iframe className={styles.emailSignaturePreview} sandbox="" title={t('email.signaturePreview')}
                    srcDoc={`<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:12px;background:#fff;color:#111;color-scheme:light;font:14px/1.5 -apple-system,Segoe UI,sans-serif">${signatureHtml}</body></html>`} />
                )
                : null}
              <span className={styles.tools}>
                <button className={styles.primary} type="submit">{t('action.save')}</button>
                <button className={styles.secondary} type="button" onClick={removeSignature}>{t('action.delete')}</button>
                <button className={styles.ghost} type="button" onClick={() => { setSignatureOpen(false) }}>{t('action.close')}</button>
              </span>
            </form>
          )
          : null}
        <div className={`${styles.emailSurface} ${lookClassName(look)}`}>
          <div className={styles.emailLayout}>
            {/* The rail is the webmail's left column: views, accounts and folders. */}
            <nav className={styles.emailRail} aria-label={t('email.views')}>
              <p className={styles.emailRailTitle}>{t('email.views')}</p>
              {viewRow('all', t('email.inbox'), null, railCount(inboxRows))}
              {viewRow('unread', t('email.unread'))}
              {viewRow('important', t('email.important'))}
              {viewRow('flagged', t('email.flagged'))}
              {viewRow('awaiting', t('email.awaiting'))}
              {sentRow()}
              <button type="button"
                className={mode === 'drafts' ? styles.emailRailActive : styles.emailRailRow}
                aria-current={mode === 'drafts' ? 'page' : undefined}
                onClick={() => { setMode('drafts'); setSelected(null); setComposing(false) }}>
                <span>{t('email.drafts')}</span><span className={styles.emailRailCount}>{String(draftRows.length)}</span>
              </button>
              {categoriesRow('all', mailboxes)}
              {accounts.length === 0 ? null : (
                <>
                  <p className={styles.emailRailTitle}>{t('email.accounts')}</p>
                  {accounts.map((account) => {
                    const open = openAccounts[account] === true
                    return (
                      <div key={account}>
                        <button type="button"
                          className={open ? `${styles.emailRailRow} ${styles.emailRailOpen}` : styles.emailRailRow}
                          aria-expanded={open}
                          onClick={() => { setOpenAccounts(current => ({ ...current, [account]: !open })) }}>
                          <span className={styles.emailRailChevron}><IconChevronRightOutline14 size={12} /></span>
                          <span className={styles.emailRailAccount}>{accountLabel(account)}</span>
                          <span className={styles.emailRailCount}>{railCount(inboxRows.filter(row => row.account === account))}</span>
                        </button>
                        {open
                          ? (
                            <div className={styles.emailRailAccountBody}>
                              {viewRow('all', t('email.inbox'), account)}
                              {viewRow('unread', t('email.unread'), account)}
                              {viewRow('important', t('email.important'), account)}
                              {viewRow('flagged', t('email.flagged'), account)}
                              {viewRow('awaiting', t('email.awaiting'), account)}
                              {sentRow(account)}
                              {categoriesRow(account, mailboxes.filter(group => group.account === account))}
                              {foldersRow(account, mailboxes.filter(group => group.account === account))}
                            </div>
                          )
                          : null}
                      </div>
                    )
                  })}
                </>
              )}
            </nav>
            <div className={`${styles.emailSplit} ${reading ? styles.emailSplitReading : ''}`}>
              <div className={styles.emailListPane}>
                <Feedback t={t} message={message} />
                {notice === null ? null : (
                  <div className={styles.tableroBtns}>
                    <StateBlock kind="empty" title={notice} />
                    {undoTrash === null
                      ? null
                      : (
                        <button className={styles.secondary} type="button" onClick={() => {
                          const target = undoTrash
                          setMessage(null)
                          void emailRestore(target.id, target.mailbox).then((result) => {
                            if (!result.ok) { setMessage(result.error.message); return }
                            setUndoTrash(null)
                            setNotice(null)
                            setReload(value => value + 1)
                          }).catch((cause: unknown) => { setMessage(String(cause)) })
                        }}>{t('email.undo')}</button>
                      )}
                  </div>
                )}
                {mode === 'inbox' && inboxFailures.length > 0 && (
                  <div role="status">
                    {inboxFailures.map(failure => (
                      <p key={`${failure.connectionId ?? 'primary'}:${failure.message}`} className={styles.error}>
                        {t('email.accountFailed', {
                          account: accountLabel(failure.account),
                          message: failure.message,
                        })}
                        {' '}
                        <button type="button" className={styles.ghost} onClick={() => { setReload(value => value + 1) }}>{t('email.retry')}</button>
                      </p>
                    ))}
                  </div>
                )}
                {tableState.kind === 'loading' && rows.length === 0
                  ? <StateBlock kind="loading" title={t('state.loading')} />
                  : tableState.kind === 'error'
                    ? <StateBlock kind="error" title={t('state.error')} text={tableState.message} />
                    : mode === 'inbox'
                      ? (visibleRows.length === 0
                        ? <StateBlock kind="empty" title={t('state.empty.title')} text={t('state.empty.email')} />
                        : (
                          <ul className={styles.mailList} aria-label={t('email.inbox')}>
                            {visibleRows.map((mail) => {
                              const sender = senderOf(mail.from)
                              return (
                                <li
                                  key={mail.id}
                                  className={mail.id === selected ? `${styles.mailListItem} ${styles.mailListItemActive}` : styles.mailListItem}
                                  onPointerEnter={() => { setHoverMail(mail.id) }}
                                  onPointerLeave={() => { endMailPress(); setHoverMail(null) }}
                                  onPointerDown={() => { beginMailPress(mail.id) }}
                                  onPointerUp={endMailPress}
                                >
                                  <button type="button" className={styles.mailListRow} title={mail.from ?? undefined}
                                    onClick={() => {
                                      // A long press opened the menu; it must not also open the message.
                                      if (mailLongPressed.current) { mailLongPressed.current = false; return }
                                      setSelected(mail.id); setComposing(false)
                                    }}>
                                    <span className={styles.mailAvatar} aria-hidden="true">{initialsOf(sender.name)}</span>
                                    <span className={styles.mailListBody}>
                                      <span className={styles.mailListLine}>
                                        {mail.seen
                                          ? <span className={styles.mailListDotSpacer} />
                                          : <span className={styles.mailListDot} />}
                                        <span className={mail.seen ? styles.mailListFrom : styles.mailListFromUnread}>
                                          {sender.name.length > 0 ? sender.name : t('cell.none')}
                                        </span>
                                        <span className={styles.mailListDate}>{emailDate(mail.date)}</span>
                                      </span>
                                      <span className={mail.seen ? styles.mailListSubject : styles.mailListSubjectUnread}>
                                        {mail.subject ?? t('cell.none')}
                                      </span>
                                      <span className={styles.mailListMeta}>
                                        {sender.address.length > 0 && sender.address !== sender.name
                                          ? <span className={styles.mailListAddress}>{sender.address}</span>
                                          : null}
                                        {accountFilter !== null || mail.account === null
                                          ? null
                                          : <span className={styles.mailListAccount}>{accountLabel(mail.account)}</span>}
                                      </span>
                                    </span>
                                  </button>
                                  <span className={styles.mailActions}>
                                    <SurfaceMenu
                                      label={t('mail.row.more')}
                                      entries={rowMenuEntries(mail)}
                                      note={t('mail.row.note')}
                                      revealed={hoverMail === mail.id || selected === mail.id}
                                      openSignal={mailMenuSignal.id === mail.id ? mailMenuSignal.count : 0}
                                    />
                                  </span>
                                </li>
                              )
                            })}
                          </ul>
                        ))
                      : (
                        draftRows.length === 0
                          ? <StateBlock kind="empty" title={t('state.empty.title')} text={t('state.empty.email')} />
                          : (
                            <ul className={styles.mailList} aria-label={t('email.drafts')}>
                              {draftRows.map((draft) => {
                                const recipient = senderOf(draft.to[0] ?? null)
                                const shown = recipient.name.length > 0 ? recipient.name : t('cell.none')
                                return (
                                  <li key={draft.id} className={selected === draft.id ? `${styles.mailListItem} ${styles.mailListItemActive}` : styles.mailListItem}>
                                    <button type="button" className={styles.mailListRow} title={draft.to.join(', ')}
                                      onClick={() => { openDraft(draft) }}>
                                      <span className={styles.mailAvatar} aria-hidden="true">{initialsOf(shown.split('@')[0] ?? shown)}</span>
                                      <span className={styles.mailListBody}>
                                        <span className={styles.mailListLine}>
                                          <span className={styles.mailListDotSpacer} />
                                          <span className={styles.mailListFrom}>{shown}</span>
                                          {draft.to.length > 1
                                            ? <span className={styles.mailListAccount}>{`+${String(draft.to.length - 1)}`}</span>
                                            : null}
                                          <span className={styles.mailListDate}>{emailDate(draft.updatedAt)}</span>
                                        </span>
                                        <span className={styles.mailListSubject}>
                                          {draft.subject.length > 0 ? draft.subject : t('cell.none')}
                                        </span>
                                        <span className={styles.mailListMeta}>
                                          <span className={styles.mailListAddress}>{accountLabel(draftAccountOf(draft, mailboxes))}</span>
                                          {draft.attachments.length === 0
                                            ? null
                                            : (
                                              <span className={styles.mailListAccount}>
                                                {t('email.attachmentCount', { count: String(draft.attachments.length) })}
                                              </span>
                                            )}
                                        </span>
                                      </span>
                                    </button>
                                    <span className={styles.mailActions}>
                                      <button type="button" className={styles.mailActionDanger} title={t('action.delete')}
                                        aria-label={`${t('action.delete')} ${draft.subject}`} onClick={() => { removeDraft(draft) }}>
                                        <IconTrashOutline16 size={15} />
                                      </button>
                                    </span>
                                  </li>
                                )
                              })}
                            </ul>
                          )
                      )}
                {mode === 'inbox' && (
                  <div className={styles.mailPager}>
                    <button className={styles.ghost} type="button" disabled={page <= 1}
                      onClick={() => { setPage(value => Math.max(1, value - 1)); setSelected(null) }}>
                      {t('email.previous')}
                    </button>
                    <span className={styles.cellData}>{t('email.page', { page: String(page), pages: String(Math.max(1, Math.ceil(inboxTotal / EMAIL_PAGE_SIZE))) })}</span>
                    <span className={styles.cellData}>{t('email.total', { count: String(inboxTotal) })}</span>
                    <button className={styles.ghost} type="button" disabled={!inboxHasNext}
                      onClick={() => { setPage(value => value + 1); setSelected(null) }}>
                      {t('email.next')}
                    </button>
                  </div>
                )}
              </div>
              <aside className={styles.emailReaderPane} aria-label={t('email.read')}>
                {composing
                  ? composePane
                  : chosenMail === null
                    ? <p className={styles.hint}>{mode === 'drafts' ? t('email.draftHint') : t('email.selectText')}</p>
                    : (
                      <article className={styles.emailReaderCard}>
                        <header className={styles.emailReaderHeader}>
                          <h2 className={styles.emailReaderTitle}>{chosenMail.subject ?? t('email.read')}</h2>
                          <span className={styles.tools}>
                            <button className={styles.secondary} type="button"
                              onClick={() => { openCompose('reply', chosenMail) }}>{t('email.reply')}</button>
                            <SurfaceMenu
                              label={t('mail.thread.more')}
                              entries={threadMenuEntries}
                            />
                          </span>
                        </header>
                        {threadRows.length === 0
                          ? null
                          : (
                            <details className={styles.mailThread}>
                              <summary className={styles.mailThreadSummary}>
                                {t('email.thread', { count: String(threadRows.length + 1) })}
                              </summary>
                              <div className={styles.mailThreadList}>
                                {threadRows.map(row => (
                                  <button key={row.id} className={styles.mailThreadRow} type="button"
                                    onClick={() => { setSelected(row.id); setComposing(false) }}>
                                    <span className={styles.mailThreadFrom}>{senderOf(row.from).name || row.from || t('cell.none')}</span>
                                    <span className={styles.mailThreadDate}>{emailDate(row.date)}</span>
                                  </button>
                                ))}
                              </div>
                            </details>
                          )}
                        {readerFields}
                        <footer className={styles.emailReaderActions}>{readerActions}</footer>
                      </article>
                    )}
              </aside>
            </div>
          </div>
        </div>
        <Modal open={spaceOpen} onClose={() => { setSpaceOpen(false) }} title={t('email.toSpace')} closeLabel={t('action.close')}
          className={String(styles.emailModal)} contentClassName={String(styles.emailModalContent)}
          footer={(
            <>
              <button className={styles.ghost} type="button" onClick={() => { setSpaceOpen(false) }}>{t('action.cancel')}</button>
              <button className={styles.primary} type="button" onClick={() => {
                setMessage(null)
                spaceFromEmail(
                  selected ?? '',
                  spaceTarget === '__new__' ? spaceName.trim() : '',
                  null,
                  chosenMail?.from ?? null,
                  spaceTarget === '__new__' ? undefined : spaceTarget,
                )
                setSpaceOpen(false)
                setSelected(null)
              }}>{spaceTarget === '__new__' ? t('action.create') : t('action.add')}</button>
            </>
          )}>
          <Field label={t('email.spaceTarget')} hint={t('email.spaceTargetHint')}>
            <select value={spaceTarget} onChange={(event) => { setSpaceTarget(event.target.value) }}>
              <option value="__new__">{t('email.newSpace')}</option>
              {spaceOptions.map(space => <option key={space.id} value={space.id}>{spaceLabel(space)}</option>)}
            </select>
          </Field>
          {spaceTarget === '__new__' && (
            <Field label={t('email.spaceName')}>
              <input type="text" autoComplete="off" value={spaceName} onChange={(event) => { setSpaceName(event.target.value) }} />
            </Field>
          )}
        </Modal>
        {entryMail === null ? null : (
          <CreateEntry
            t={t}
            data={{
              origin: { kind: 'email', ref: entryMail.id, label: entryMail.subject ?? null },
              spaces: spaceOptions.map(space => ({ id: space.id, title: spaceLabel(space) })),
              title: entryMail.subject ?? '',
              // A mail names no delivery date until a person sets one.
              dueGap: true,
              needs: null,
              blocked: null,
              spaceId: spaceMatchFor(entryMail, overview?.spaces ?? [])?.id ?? null,
            }}
            actions={{
              create: createFromMailEntry,
              close: () => { setEntryMail(null) },
            }}
          />
        )}
        <Modal open={routineOpen} onClose={() => { setRoutineOpen(false) }} title={t('routine.title')} closeLabel={t('action.close')}
          className={String(styles.emailModal)} contentClassName={String(styles.emailModalContent)}
          footer={(
            <>
              <button className={styles.ghost} type="button" onClick={() => { setRoutineOpen(false) }}>{t('action.close')}</button>
              <button className={styles.secondary} type="button" disabled={routineBusy} onClick={sendRoutine}>{t('routine.send')}</button>
              <button className={styles.primary} type="button" disabled={routineBusy} onClick={createRoutine}>{t('routine.create')}</button>
            </>
          )}>
          <div className={styles.emailBody}>
            {routineMessages.map((entry, index) => <p key={index}>{entry.content}</p>)}
            {routineBusy ? <p>{t('routine.thinking')}</p> : null}
          </div>
          {routineCreated === null ? null : (
            <button className={styles.secondary} type="button" onClick={() => { setRoutineOpen(false); openRoutines() }}>{t('routine.open')}</button>
          )}
          <Field label={t('routine.describe')}>
            <textarea rows={3} value={routineInput} onChange={(event) => { setRoutineInput(event.target.value) }} />
          </Field>
        </Modal>
        <Block title={t('email.voice')} subtitle={t('email.voiceHint')}>
          {voice.kind === 'loading'
            ? <StateBlock kind="loading" title={t('state.loading')} />
            : voice.kind === 'error'
              ? <StateBlock kind="error" title={t('state.error')} text={voice.message} />
              : voice.value.length === 0
                ? <StateBlock kind="empty" title={t('email.voiceEmpty')} text={t('email.voiceEmptyText')} />
                : (
                  <div className={styles.steps}>
                    {voice.value.slice(0, 20).map(entry => (
                      <span className={styles.cellMuted} key={entry.id}>{entry.text.slice(0, 160)}</span>
                    ))}
                  </div>
                )}
        </Block>
        {/* The read-only MCP reader keeps the assistant button: it summarizes the
            message without marking, moving, or replying. */}
        {mode === 'inbox' && selected !== null && !composing
          ? (
            <>
              {assistantOpen
                ? null
                : (
                  <button className={`${styles.primary} ${styles.emailAssistantFab}`} type="button" aria-label={t('email.assistant')}
                    aria-expanded={false} onClick={() => {
                      if (chosenMail === null) return
                      openMailChat({
                        uid: chosenMail.id,
                        subject: chosenMail.subject,
                        from: chosenMail.from,
                        body: mailBody.kind === 'ready' ? mailBody.value.text : '',
                        attachments: mailBody.kind === 'ready'
                          ? mailBody.value.attachments.map(file => file.name)
                          : [],
                        spaceId: assistantSpaceMatch?.id ?? null,
                        spaceTitle: assistantSpaceMatch?.title ?? null,
                      })
                    }}><FlIconBrandLoom size={22} /></button>
                )}
              {assistantOpen
                ? (
                  <section className={assistantExpanded ? `${styles.emailAssistantPanel} ${styles.emailAssistantPanelExpanded}` : styles.emailAssistantPanel} aria-label={t('email.assistant')}>
                    <header className={styles.emailAssistantHeader}>
                      <span className={styles.emailAssistantTitle}>
                        <span className={styles.emailAssistantLogo}><FlIconBrandLoom size={15} /></span>
                        <span className={styles.emailAssistantTitleText}>{t('email.assistant')}</span>
                      </span>
                      <span className={styles.emailAssistantTools}>
                        <button className={styles.emailAssistantIcon} type="button" aria-label={t('email.assistantNew')} title={t('email.assistantNew')}
                          onClick={newAssistantChat}><IconPlusOutline16 size={16} /></button>
                        <button className={styles.emailAssistantIcon} type="button" aria-label={t('email.assistantExpand')} title={t('email.assistantExpand')}
                          aria-pressed={assistantExpanded}
                          onClick={() => { setAssistantExpanded(expanded => !expanded) }}><IconFullscreenOutline16 size={15} /></button>
                        <button className={styles.emailAssistantIcon} type="button" aria-label={t('action.close')} title={t('action.close')}
                          onClick={() => { setAssistantOpen(false) }}><IconCloseOutline16 size={16} /></button>
                      </span>
                    </header>
                    <div className={styles.emailAssistantLog} ref={assistantLog}>
                      {!assistantBusy && assistantSpaceMatch !== null && assistantLinkedSpace !== assistantSpaceMatch.id
                        ? (
                          <button className={styles.emailAssistantSpaceHint} type="button"
                            onClick={() => {
                              setAssistantLinkedSpace(assistantSpaceMatch.id)
                              if (chosenMail !== null) openSpaceFor(chosenMail, assistantSpaceMatch.id)
                            }}>
                            <FlIconSpaceloom size={14} />
                            <span className={styles.emailAssistantSpaceText}>
                              {t('email.assistantSpaceHint', { space: assistantSpaceMatch.title })}
                            </span>
                            <span className={styles.emailAssistantSpaceLink}>{t('email.assistantSpaceLink')}</span>
                          </button>
                        )
                        : null}
                      {assistantMessages.length === 0 && !assistantBusy
                        ? (
                          <div className={styles.emailAssistantHello}>
                            <span className={styles.emailAssistantHelloMark}><FlIconBrandLoom size={24} /></span>
                            <p className={styles.emailAssistantHelloTitle}>{t('email.assistantGreeting')}</p>
                            <p className={styles.emailAssistantHelloText}>{t('email.assistantGreetingText')}</p>
                          </div>
                        )
                        : null}
                      {assistantMessages.map((entry, index) => (entry.role === 'user'
                        ? (
                          <div className={styles.emailAssistantUserRow} key={index}>
                            <p className={styles.emailAssistantUser}>{entry.content}</p>
                          </div>
                        )
                        : (
                          <div className={styles.emailAssistantReply} key={index}>
                            {index === assistantMessages.length - 1 && assistantThought !== null
                              ? (
                                <>
                                  <button className={styles.emailAssistantThought} type="button" aria-expanded={assistantThoughtOpen}
                                    onClick={() => { setAssistantThoughtOpen(open => !open) }}>
                                    <IconThinkOutline14 size={13} />
                                    <span>{t('email.assistantThought', { seconds: assistantThought.seconds })}</span>
                                    <IconChevronRightOutline14 size={11}
                                      className={assistantThoughtOpen ? styles.emailAssistantCaretOpen : undefined} />
                                  </button>
                                  {assistantThoughtOpen
                                    ? (
                                      assistantReasoning.length > 0
                                        ? <p className={styles.emailAssistantThinkText}>{assistantReasoning}</p>
                                        : (
                                          <ul className={styles.emailAssistantSteps}>
                                            {assistantThought.steps.map(step => <li key={step}><IconCheckOutline16 size={12} />{step}</li>)}
                                          </ul>
                                        )
                                    )
                                    : null}
                                </>
                              )
                              : null}
                            {index === assistantMessages.length - 1 && assistantToolCalls.length > 0
                              ? (
                                <>
                                  <button className={styles.emailAssistantThought} type="button"
                                    aria-expanded={assistantToolsOpen}
                                    onClick={() => { setAssistantToolsOpen(open => !open) }}>
                                    <IconSkillOutline16 size={13} />
                                    <span>{t('email.assistantToolCalls', { count: String(assistantToolCalls.length) })}</span>
                                    <IconChevronRightOutline14 size={11}
                                      className={assistantToolsOpen ? styles.emailAssistantCaretOpen : undefined} />
                                  </button>
                                  {assistantToolsOpen
                                    ? (
                                      <ul className={styles.emailAssistantSteps}>
                                        {assistantToolCalls.map((name, at) => (
                                          <li key={`${name}:${String(at)}`}><IconCheckOutline16 size={12} />{name}</li>
                                        ))}
                                      </ul>
                                    )
                                    : null}
                                </>
                              )
                              : null}
                            <div className={styles.emailAssistantAnswer}>
                              <MarkdownText text={entry.content} labels={markdownLabels} />
                            </div>
                            <div className={styles.emailAssistantReplyActions}>
                              <button className={styles.emailAssistantCopy} type="button" onClick={() => { copyAssistantAnswer(entry.content) }}>
                                <IconCopyOutline16 size={13} />{assistantCopied ? t('email.assistantCopied') : t('email.assistantCopy')}
                              </button>
                              <button className={styles.emailAssistantCopy} type="button" onClick={() => { useAssistantReply(entry.content) }}>
                                {t('email.assistantUseReply')}
                              </button>
                              {index === assistantMessages.length - 1 && assistantSessionId !== null
                                ? (
                                  <button className={styles.emailAssistantCopy} type="button"
                                    onClick={() => { openSession(assistantSessionId); setAssistantOpen(false) }}>
                                    {t('email.assistantOpenSession')}
                                  </button>
                                )
                                : null}
                            </div>
                            {index === assistantMessages.length - 1 && assistantUsage !== null
                              ? (
                                <p className={styles.emailAssistantMetrics}>
                                  <span>
                                    {[
                                      t('email.assistantMetricsSteps', { steps: String(assistantUsage.steps) }),
                                      assistantUsage.tokensPerSecond === null
                                        ? ''
                                        : t('email.assistantMetricsSpeed', { speed: String(assistantUsage.tokensPerSecond) }),
                                    ].filter(part => part.length > 0).join(' · ')}
                                  </span>
                                  <span>
                                    {[
                                      t('email.assistantMetricsTokens', { tokens: compactCount(assistantUsage.tokens) }),
                                      assistantUsage.cacheHit === null
                                        ? ''
                                        : t('email.assistantMetricsCache', { percent: String(assistantUsage.cacheHit) }),
                                    ].filter(part => part.length > 0).join(' · ')}
                                  </span>
                                </p>
                              )
                              : null}
                          </div>
                        )))}
                      {!assistantBusy && chosenMail !== null && assistantSuggestions.length > 0
                        ? (
                          <div className={styles.emailAssistantSuggestions}>
                            <p className={styles.emailAssistantSuggestionsTitle}>{t('email.suggestions')}</p>
                            <div className={styles.emailAssistantSuggestionGrid}>
                              {assistantSuggestions.map(suggestion => (
                                <button className={styles.emailAssistantSuggestion} type="button" key={suggestion.id}
                                  onClick={() => { runSuggestion(suggestion) }}>
                                  <span className={styles.emailAssistantSuggestionTitle}>{suggestion.title}</span>
                                  <span className={styles.emailAssistantSuggestionDetail}>{suggestion.detail}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )
                        : null}
                      {assistantError !== null
                        ? <p className={styles.emailAssistantError} role="alert">{assistantError}</p>
                        : null}
                      {assistantBusy
                        ? (
                          <div className={styles.emailAssistantThinking} role="status">
                            <IconThinkOutline14 size={13} />
                            <span className={styles.emailAssistantThinkingText}>{t('email.assistantThinkingNow')}</span>
                            <span className={styles.emailAssistantDots} aria-hidden="true"><i /><i /><i /></span>
                            {assistantElapsed > 0 ? <span className={styles.emailAssistantElapsed}>{t('email.assistantElapsed', { seconds: assistantElapsed })}</span> : null}
                          </div>
                        )
                        : null}
                    </div>
                    {chosenMail === null || chosenMail.subject === null
                      ? null
                      : (
                        <div className={styles.emailAssistantContextBar}>
                          <span className={styles.emailAssistantContext} title={chosenMail.subject}>
                            <FlIconMail size={13} />
                            <span className={styles.emailAssistantContextText}>{chosenMail.subject}</span>
                          </span>
                        </div>
                      )}
                    <form className={styles.emailAssistantForm} onSubmit={(event) => { event.preventDefault(); askAssistant() }}>
                      <div className={styles.emailAssistantCard}>
                        {assistantAgent === null && assistantSkills.length === 0
                          ? null
                          : (
                            <div className={styles.emailAssistantTokens}>
                              {assistantAgent === null
                                ? null
                                : (
                                  <button className={styles.emailAssistantToken} type="button"
                                    aria-label={`${t('action.remove')} @${overview?.agents.find(agent => agent.id === assistantAgent)?.name ?? assistantAgent}`}
                                    onClick={() => { setAssistantAgent(null) }}>
                                    {`@${overview?.agents.find(agent => agent.id === assistantAgent)?.name ?? assistantAgent}`}
                                    <IconCloseOutline16 size={11} />
                                  </button>
                                )}
                              {assistantSkills.map(skill => (
                                <button className={styles.emailAssistantToken} type="button" key={skill}
                                  aria-label={`${t('action.remove')} /${skill}`}
                                  onClick={() => { setAssistantSkills(current => current.filter(entry => entry !== skill)) }}>
                                  {`/${skill}`}
                                  <IconCloseOutline16 size={11} />
                                </button>
                              ))}
                            </div>
                          )}
                        {mention === null || mentionOptions.length === 0
                          ? null
                          : (
                            <div className={styles.emailAssistantMentions} role="group"
                              aria-label={mention[1] === '@' ? t('email.assistantAgents') : t('email.assistantSkillsMenu')}>
                              {mentionOptions.slice(0, 8).map(option => (
                                <button className={styles.emailAssistantMention} type="button"
                                  key={option.id} onClick={() => { applyMention(option.id) }}>
                                  {mention[1] === '@' ? <IconAgentPresetOutline16 size={14} /> : <IconSkillOutline16 size={14} />}
                                  <span className={styles.emailAssistantMentionLabel}>{option.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        <textarea ref={assistantField} rows={1} value={assistantInput}
                          placeholder={t('email.assistantPlaceholder')} aria-label={t('email.assistantPlaceholder')}
                          onChange={(event) => {
                            setAssistantInput(event.target.value)
                            const field = event.target
                            field.style.height = 'auto'
                            field.style.height = `${Math.min(field.scrollHeight, 140)}px`
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                              event.preventDefault()
                              askAssistant()
                            }
                          }} />
                        <div className={styles.emailAssistantFoot}>
                          <span className={styles.emailAssistantReadOnly} title={t('email.assistantReadOnlyHint')}>
                            <IconShieldOutline16 size={13} />{t('email.assistantReadOnly')}
                          </span>
                          <span className={styles.emailAssistantFootRight}>
                            <div className={styles.emailAssistantModelPicker}>
                              <button className={styles.emailAssistantModelTrigger} type="button" aria-haspopup="menu"
                                aria-expanded={assistantModelMenu !== 'closed'} aria-label={t('email.assistantModel')}
                                title={`${modelLabel} · ${effortLabel}`}
                                onClick={() => { setAssistantModelMenu(menu => menu === 'closed' ? 'root' : 'closed') }}>
                                <span className={styles.emailAssistantModelName}>{modelLabel}</span>
                                <span className={styles.emailAssistantModelEffort}>{effortLabel}</span>
                                <IconChevronDownOutline14 size={11} />
                              </button>
                              {assistantModelMenu === 'closed'
                                ? null
                                : (
                                  <div className={styles.emailAssistantModelMenu} role="menu">
                                    {assistantModelMenu === 'root'
                                      ? (
                                        <>
                                          <button className={styles.emailAssistantMenuItem} type="button" role="menuitem"
                                            onClick={() => { setAssistantModelMenu('models') }}>
                                            <span>{t('email.assistantModel')}</span>
                                            <span className={styles.emailAssistantMenuValue}>{modelLabel}</span>
                                            <IconChevronRightOutline14 size={12} />
                                          </button>
                                          <button className={styles.emailAssistantMenuItem} type="button" role="menuitem"
                                            onClick={() => { setAssistantModelMenu('effort') }}>
                                            <span>{t('email.assistantReasoning')}</span>
                                            <span className={styles.emailAssistantMenuValue}>{effortLabel}</span>
                                            <IconChevronRightOutline14 size={12} />
                                          </button>
                                        </>
                                      )
                                      : assistantModelMenu === 'models'
                                        ? (
                                          <>
                                            <button className={styles.emailAssistantMenuBack} type="button"
                                              onClick={() => { setAssistantModelMenu('root') }}>
                                              <span aria-hidden="true">‹</span>{t('email.assistantModel')}
                                            </button>
                                            <div className={styles.emailAssistantMenuScroll}>
                                              <button className={styles.emailAssistantMenuItem} type="button" role="menuitem"
                                                onClick={() => { setAssistantModel(null); setAssistantModelMenu('closed') }}>
                                                <span>{t('email.assistantModelDefault')}</span>
                                                {assistantModel === null ? <IconCheckOutline16 size={13} /> : null}
                                              </button>
                                              {assistantCatalog.map(provider => (
                                                <div key={provider.id}>
                                                  <p className={styles.emailAssistantMenuGroup}>{provider.id}</p>
                                                  {provider.models.map((model) => {
                                                    const value = `${provider.id}\u0000${model}`
                                                    const entry = provider.entries?.find(candidate => candidate.id === model)
                                                    const window = entry?.contextWindow == null
                                                      ? null
                                                      : t('email.assistantContextWindow', { tokens: compactCount(entry.contextWindow) })
                                                    return (
                                                      <button className={styles.emailAssistantMenuItem} type="button" role="menuitem"
                                                        key={value} title={window === null ? model : `${model} · ${window}`}
                                                        onClick={() => { setAssistantModel(value); setAssistantModelMenu('closed') }}>
                                                        <span className={styles.emailAssistantMenuModel}>{entry?.name ?? model}</span>
                                                        {assistantModel === value ? <IconCheckOutline16 size={13} /> : null}
                                                      </button>
                                                    )
                                                  })}
                                                </div>
                                              ))}
                                              {assistantCatalog.length === 0
                                                ? <p className={styles.emailAssistantMenuEmpty}>{t('email.assistantNoModels')}</p>
                                                : null}
                                            </div>
                                          </>
                                        )
                                        : (
                                          <>
                                            <button className={styles.emailAssistantMenuBack} type="button"
                                              onClick={() => { setAssistantModelMenu('root') }}>
                                              <span aria-hidden="true">‹</span>{t('email.assistantReasoning')}
                                            </button>
                                            <button className={styles.emailAssistantMenuItem} type="button" role="menuitem"
                                              onClick={() => { setAssistantEffort(''); setAssistantModelMenu('closed') }}>
                                              <span>{t('email.assistantEffortDefault')}</span>
                                              {assistantEffort.length === 0 ? <IconCheckOutline16 size={13} /> : null}
                                            </button>
                                            {effortOptions.length === 0
                                              ? <p className={styles.emailAssistantMenuEmpty}>{t('email.assistantNoReasoning')}</p>
                                              : effortOptions.map(effort => (
                                                <button className={styles.emailAssistantMenuItem} type="button" role="menuitem"
                                                  key={effort.id}
                                                  onClick={() => { setAssistantEffort(effort.id); setAssistantModelMenu('closed') }}>
                                                  <span>{effort.name}</span>
                                                  {assistantEffort === effort.id ? <IconCheckOutline16 size={13} /> : null}
                                                </button>
                                              ))}
                                          </>
                                        )}
                                  </div>
                                )}
                            </div>
                            <button className={styles.emailAssistantSend} type="submit" aria-label={t('email.assistantSend')}
                              title={t('email.assistantSend')} disabled={assistantInput.trim().length === 0 || assistantBusy}>
                              <IconArrowUpOutline16 size={16} />
                            </button>
                          </span>
                        </div>
                      </div>
                    </form>
                  </section>
                )
                : null}
            </>
          )
          : null}
      </Screen>
    )
  }
}

/** Runs shown before the list asks to show more. */
const RUNS_PAGE = 10

/** The status label key for each execution status token; an unknown token shows verbatim. */
const RUN_STATUS_KEY: Readonly<Record<string, FaberloomKey>> = {
  running: 'runs.status.running',
  waiting: 'runs.status.waiting',
  completed: 'runs.status.completed',
  failed: 'runs.status.failed',
  needs_review: 'runs.status.review',
}

/** The step status label key for each step status token. */
const STEP_STATUS_KEY: Readonly<Record<string, FaberloomKey>> = {
  pending: 'runs.step.pending',
  running: 'runs.status.running',
  waiting: 'runs.status.waiting',
  completed: 'runs.step.done',
  failed: 'runs.status.failed',
  skipped: 'runs.step.skipped',
}

/**
 * Read a run failure in plain language. The engine records the cause as a raw
 * message (an id that no longer resolves, a provider's JSON error); the list
 * names the cause and keeps the raw text behind the details toggle.
 * @param text - the recorded reason or step text.
 * @returns the locale key for the known cause, or null when the text reads as is.
 */
function runProblemKey(text: string | null): FaberloomKey | null {
  if (text === null) return null
  if (/routine\s+\S+\s+version\s+\d+\s+not found/i.test(text)) return 'runs.problem.version'
  if (/agent\s+\S+\s+not found/i.test(text)) return 'runs.problem.agent'
  if (/insufficient balance|RESOURCE_EXHAUSTED|"code":\s*(429|402)|\bQUOTA\b|exceeded your current quota/i.test(text)) return 'runs.problem.quota'
  return null
}

/** One line of a step text: the first non-empty line without Markdown emphasis markers. */
function firstLine(text: string): string {
  const line = text.split('\n').map(value => value.trim()).find(value => value.length > 0) ?? ''
  return line.replace(/^#+\s*/, '').replace(/\*\*/g, '')
}

/**
 * The executions of one routine, newest first: what started each run, when,
 * how far it got, and what it concluded. Steps and the reconcile/cancel actions
 * sit behind a per-run details toggle.
 */
function RoutineRuns(props: {
  readonly t: ScreenProps['t']
  readonly runs: readonly FaberLoomExecutionRow[]
  readonly onReconcile: (runId: string) => void
  readonly onCancelEffect: (runId: string, stepId: string) => void
}) {
  const { t, runs, onReconcile, onCancelEffect } = props
  const [limit, setLimit] = useState(RUNS_PAGE)
  const ordered = useMemo(() => [...runs].sort((left, right) => right.createdAt.localeCompare(left.createdAt)), [runs])
  if (ordered.length === 0) return <span className={styles.cellMuted}>{t('routines.noExecutions')}</span>
  return (
    <div className={styles.runList}>
      {ordered.slice(0, limit).map((run) => {
        const statusKey = RUN_STATUS_KEY[run.status]
        const withText = [...run.steps].reverse().find(step => step.text !== null || step.reason !== null)
        const raw = run.reason ?? withText?.reason ?? withText?.text ?? null
        const problem = runProblemKey(run.reason) ?? runProblemKey(withText?.reason ?? null) ?? runProblemKey(withText?.text ?? null)
        const summary = withText?.text === null || withText?.text === undefined ? null : firstLine(withText.text)
        const when = new Date(run.createdAt)
        const reviewable = run.status === 'needs_review' || run.status === 'failed' || run.status === 'waiting'
        return (
          <article className={styles.runCard} key={run.id} data-status={run.status}>
            <header className={styles.runHead}>
              <span className={styles.runStatus}>{statusKey === undefined ? run.status : t(statusKey)}</span>
              <time className={styles.runMeta} dateTime={run.createdAt} title={run.createdAt}>
                {Number.isNaN(when.getTime()) ? run.createdAt : when.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </time>
              <span className={styles.runMeta}>
                {t('runs.progress').replace('{done}', String(run.doneSteps)).replace('{total}', String(run.totalSteps))}
                {` · ${t('routines.versionShort')}${String(run.routineVersion)}`}
              </span>
            </header>
            {run.event?.subject === null || run.event?.subject === undefined || run.event.subject.length === 0
              ? null
              : <p className={styles.runSubject} title={run.event.subject}>{run.event.subject}</p>}
            {problem !== null
              ? <p className={styles.runProblem}>{t(problem)}</p>
              : run.waitingFor !== null
                ? <p className={styles.runSummary}>{t('runs.waitingFor').replace('{what}', run.waitingFor)}</p>
                : summary === null || summary.length === 0 ? null : <p className={styles.runSummary}>{summary}</p>}
            <details className={styles.runDetails}>
              <summary>{t('runs.details')}</summary>
              <ol className={styles.runSteps}>
                {run.steps.map((step) => {
                  const stepKey = STEP_STATUS_KEY[step.status]
                  const body = step.text ?? step.reason
                  return (
                    <li key={step.id}>
                      <div className={styles.runStepHead}>
                        <span className={styles.runStepId}>{step.id}</span>
                        <span className={styles.runMeta}>{stepKey === undefined ? step.status : t(stepKey)}</span>
                        {step.effect && step.status === 'completed'
                          ? <button className={styles.ghost} type="button" onClick={() => { onCancelEffect(run.id, step.id) }}>{t('routines.cancelEffect')}</button>
                          : null}
                      </div>
                      {body === null ? null : <pre className={styles.runStepText}>{body}</pre>}
                    </li>
                  )
                })}
              </ol>
              {problem !== null && raw !== null && !run.steps.some(step => (step.text ?? step.reason) === raw)
                ? <pre className={styles.runStepText}>{raw}</pre>
                : null}
              {reviewable
                ? <button className={styles.secondary} type="button" onClick={() => { onReconcile(run.id) }}>{t('routines.reconcile')}</button>
                : null}
            </details>
          </article>
        )
      })}
      {ordered.length <= limit ? null : (
        <button className={styles.ghost} type="button" onClick={() => { setLimit(limit + RUNS_PAGE) }}>
          {t('runs.more').replace('{count}', String(ordered.length - limit))}
        </button>
      )}
    </div>
  )
}

/**
 * The origin label of one skill row.
 * @param row - the skill row.
 * @returns the locale key naming where the version the owner sees comes from.
 */
function skillOriginKey(row: FaberLoomSkillRow): FaberloomKey {
  if (row.origin === 'global') return 'skills.global'
  if (row.replacesCatalog) return 'skills.ownCopy'
  if (row.origin === 'owner') return 'skills.own'
  if (row.origin === 'shared') return 'skills.shared'
  if (row.origin === 'incoming') return 'skills.incoming'
  return 'skills.role'
}

/** Skills: the role catalog plus the owner's uploads. */
function skillsScreen() {
  return function FaberloomSkills(props: ScreenProps & { tabs?: ReactNode; refresh?: number }) {
    const { t, skills, saveSkill, skillMarkdown, removeSkill, shareSkill, shares, unshareShare, refresh } = props
    const [list, setList] = useState<readonly FaberLoomSkillRow[] | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [moduleFilter, setModuleFilter] = useState('')
    const [selected, setSelected] = useState<string | null>(null)
    // The skill being edited: null when the modal shows the read-only detail,
    // 'loading' while its Markdown arrives, otherwise the draft text.
    const [draft, setDraft] = useState<string | null>(null)
    const [draftLoading, setDraftLoading] = useState(false)
    const [draftSaving, setDraftSaving] = useState(false)
    const [draftError, setDraftError] = useState<string | null>(null)
    const select = (name: string | null): void => {
      setSelected(name)
      setDraft(null)
      setDraftError(null)
    }
    const startEdit = (name: string): void => {
      setDraftLoading(true)
      setDraftError(null)
      void skillMarkdown(name)
        .then((result) => {
          if (result.ok) setDraft(result.value)
          else setDraftError(result.error.message)
        })
        .catch((cause: unknown) => { setDraftError(String(cause)) })
        .finally(() => { setDraftLoading(false) })
    }
    const saveDraft = (name: string, markdown: string): void => {
      setDraftSaving(true)
      setDraftError(null)
      void saveSkill(name, markdown)
        .then((result) => {
          if (!result.ok) { setDraftError(result.error.message); return }
          setList(result.value)
          setDraft(null)
        })
        .catch((cause: unknown) => { setDraftError(String(cause)) })
        .finally(() => { setDraftSaving(false) })
    }
    const [uploading, setUploading] = useState(false)
    const [shareEmails, setShareEmails] = useState('')
    const [shareAll, setShareAll] = useState(false)
    const [shareMsg, setShareMsg] = useState<string | null>(null)
    const [outShares, setOutShares] = useState<readonly FaberLoomShareRow[]>([])

    const apply = (result: Result<readonly FaberLoomSkillRow[]>): void => {
      if (result.ok) setList(result.value)
      else setMessage(result.error.message)
    }

    useEffect(() => {
      let live = true
      void skills().then((result) => { if (live) apply(result) }).catch((cause: unknown) => { if (live) setMessage(String(cause)) })
      return () => { live = false }
    }, [refresh])

    // What the owner already shares, so the panel can list and retract it.
    useEffect(() => {
      void shares()
        .then((result) => { if (result.ok) setOutShares(result.value.outgoing) })
        .catch(() => {})
    }, [shares])

    const modules = useMemo(
      () => [...new Set((list ?? []).map(skill => skill.module).filter((value): value is string => value !== null))].sort(),
      [list],
    )
    const rows = useMemo(() => (list ?? []).map(skill => ({ ...skill, id: skill.name })).filter(skill =>
      (moduleFilter.length === 0 || skill.module === moduleFilter)
      && (query.trim().length === 0 || skill.name.toLowerCase().includes(query.trim().toLowerCase()))), [list, moduleFilter, query])

    const chosen = rows.find(row => row.name === selected) ?? null

    const onFiles = (files: FileList | null): void => {
      if (files === null || files.length === 0) return
      setUploading(true)
      setMessage(null)
      const items = [...files]
      void (async () => {
        for (const file of items) {
          const text = await file.text()
          const name = file.name.replace(/\.md$/i, '')
          const result = await saveSkill(name, text)
          if (!result.ok) { setMessage(`${file.name}: ${result.error.message}`); break }
          setList(result.value)
        }
      })().finally(() => { setUploading(false) })
    }

    const columns: readonly Column<FaberLoomSkillRow>[] = [
      { key: 'name', header: t('col.name'), cell: skill => <span className={styles.cellName}>{skill.name}</span> },
      { key: 'module', header: t('col.module'), cell: skill => <span className={styles.cellMuted}>{skill.module ?? t('cell.none')}{skill.action === null ? '' : ` · ${skill.action}`}</span> },
    ]

    return (
      <Screen title={t('panel.skills.title')} subtitle={t('panel.skills.intro')}
        trailing={(
          <>
            {props.tabs}
            <SearchBox value={query} onChange={setQuery} placeholder={t('action.search')} label={t('action.search')} />
            <select className={styles.paneSearch} style={{ width: 170, padding: '8px 10px' }} value={moduleFilter} onChange={(event) => { setModuleFilter(event.target.value) }}>
              <option value="">{t('skills.allModules')}</option>
              {modules.map(module => <option key={module} value={module}>{module}</option>)}
            </select>
            <label className={`${styles.secondary} ${styles.fileAction}`}>
              {uploading ? t('skills.uploading') : t('skills.upload')}
              <input type="file" accept=".md,text/markdown" multiple style={{ display: 'none' }} onChange={(event) => { onFiles(event.target.files) }} />
            </label>
          </>
        )}>
        <Feedback t={t} message={message} />
        {/* Installing a whole harness — its skills, agents, rules, commands,
            and scripts — is only meaningful where the folder is the
            operator's own, which is the Desktop running the Host locally. */}
        {list === null
          ? <StateBlock kind="loading" title={t('state.loading')} />
          : <DataTable columns={columns} rows={rows} selectedId={selected} onSelect={select}
            emptyTitle={t('state.empty.title')} emptyText={t('state.empty.text')} labels={tableLabels(t)} />}
        <Modal
          open={chosen !== null}
          onClose={() => { select(null) }}
          title={chosen?.name ?? t('skills.detail')}
          closeLabel={t('action.close')}
          className={styles.panelDialog ?? ''}
          footer={chosen === null ? undefined : draft !== null ? (
            <>
              <button className={styles.ghost} type="button" disabled={draftSaving} onClick={() => { setDraft(null); setDraftError(null) }}>{t('action.cancel')}</button>
              <button className={styles.primary} type="button" disabled={draftSaving || draft.trim().length === 0} onClick={() => { saveDraft(chosen.name, draft) }}>
                {draftSaving ? t('skills.saving') : t('action.save')}
              </button>
            </>
          ) : (
            <>
              <button className={styles.ghost} type="button" onClick={() => { select(null) }}>{t('action.close')}</button>
              {chosen.origin === 'owner' || (chosen.origin === 'global' && chosen.editsGlobally) ? (
                <button className={styles.danger} type="button" onClick={() => {
                  void removeSkill(chosen.name).then((result) => { apply(result); select(null) })
                }}>
                  {chosen.origin === 'global' ? t('skills.restoreCatalogAll') : chosen.replacesCatalog ? t('skills.restoreCatalog') : t('action.delete')}
                </button>
              ) : null}
              {chosen.origin === 'incoming' ? null : (
                <button className={styles.primary} type="button" disabled={draftLoading} onClick={() => { startEdit(chosen.name) }}>
                  {draftLoading ? t('state.loading') : t('action.edit')}
                </button>
              )}
            </>
          )}
        >
          {chosen === null
            ? null
            : draft !== null
              ? (
                <Field label={t('skills.markdown')}
                  hint={chosen.editsGlobally ? t('skills.editGlobalHint') : chosen.origin === 'owner' ? t('skills.editOwnHint') : t('skills.editCatalogHint')}>
                  <textarea className={styles.skillEditor} value={draft} spellCheck={false} aria-label={t('skills.markdown')}
                    onChange={(event) => { setDraft(event.target.value) }} />
                  {draftError === null ? null : <span className={styles.error}>{draftError}</span>}
                </Field>
              )
              : (
                <>
                  {draftError === null ? null : <span className={styles.error}>{draftError}</span>}
                  <Field label={t('field.module')}><span className={styles.cellMuted}>{chosen.module ?? t('cell.none')}{chosen.action === null ? '' : ` · ${chosen.action}`}</span></Field>
                  <Field label={t('field.description')}><span className={styles.cellMuted}>{chosen.description.length === 0 ? t('cell.none') : chosen.description}</span></Field>
                  <Field label={t('field.usedBy')}>
                    {chosen.assignedNames.length === 0
                      ? <span className={styles.cellMuted}>{t('skills.unused')}</span>
                      : (
                        <span className={styles.chips}>
                          {chosen.assignedNames.map((name, index) => <Chip key={chosen.assignedTo[index] ?? name}>{name}</Chip>)}
                        </span>
                      )}
                  </Field>
                  <Field label={t('field.origin')}><Chip tone={chosen.origin === 'owner' ? 'accent' : 'muted'}>{t(skillOriginKey(chosen))}</Chip></Field>
                  {chosen.sharedBy === undefined ? null : <Field label={t('skills.sharedBy')}><span className={styles.cellMuted}>{chosen.sharedBy}</span></Field>}
                  {chosen.origin !== 'owner' ? null : (
                    <Field label={t('skills.share')} hint={t('skills.shareHint')}>
                      <input type="text" value={shareEmails} placeholder={t('agents.sharePlaceholder')} onChange={(event) => { setShareEmails(event.target.value) }} />
                      <label className={styles.stepFlag}>
                        <input type="checkbox" checked={shareAll} onChange={(event) => { setShareAll(event.target.checked) }} />
                        <span>{t('agents.shareAll')}</span>
                      </label>
                      <div className={styles.grid2}>
                        <button className={styles.ghost} type="button" onClick={() => {
                          const emails = shareEmails.split(',').map(value => value.trim()).filter(value => value.length > 0)
                          if (!shareAll && emails.length === 0) { setShareMsg(t('agents.shareNeedTarget')); return }
                          void shareSkill(chosen.name, emails, shareAll)
                            .then((result) => {
                              if (!result.ok) setShareMsg(result.error.message)
                              else { setShareMsg(t('agents.shareDone')); setShareEmails(''); setShareAll(false); setOutShares(result.value.outgoing) }
                            })
                            .catch((cause: unknown) => { setShareMsg(String(cause)) })
                        }}>{t('skills.share')}</button>
                        {shareMsg === null ? null : <span className={styles.cellMuted}>{shareMsg}</span>}
                      </div>
                      {outShares.filter(share => share.kind === 'skill' && share.name === chosen.name).map(share => (
                        <div key={share.id} className={styles.grid2}>
                          <span className={styles.cellMuted}>{share.share_all ? t('agents.shareAllShort') : share.shared_emails.join(', ')}</span>
                          <button className={styles.ghost} type="button" onClick={() => {
                            void unshareShare(share.id)
                              .then((result) => { if (result.ok) setOutShares(result.value.outgoing) })
                              .catch(() => {})
                          }}>{t('agents.unshare')}</button>
                        </div>
                      ))}
                    </Field>
                  )}
                </>
              )}
        </Modal>
      </Screen>
    )
  }
}

/** Locale key of one durable draft revision source. */
function draftRevisionSourceKey(source: FaberLoomDraftRevisionRow['source']): FaberloomKey {
  switch (source) {
    case 'initial': return 'email.draftRevisionSource.initial'
    case 'human': return 'email.draftRevisionSource.human'
    case 'agent': return 'email.draftRevisionSource.agent'
    case 'restore': return 'email.draftRevisionSource.restore'
  }
}

/** Localized evidence for a Space suggestion; unknown producer tokens stay hidden. */
export function draftSpaceEvidenceText(
  reason: string, t: (key: FaberloomKey) => string,
): string | null {
  const key = ((): FaberloomKey | null => {
    switch (reason) {
      case 'title': return 'email.draftSpaceEvidence.title'
      case 'context': return 'email.draftSpaceEvidence.context'
      case 'memory': return 'email.draftSpaceEvidence.memory'
      case 'context-entries': return 'email.draftSpaceEvidence.contextEntries'
      case 'no-match': return 'email.draftSpaceEvidence.noMatch'
      case 'insufficient-revisions': return 'email.draftSpaceEvidence.insufficientRevisions'
      case 'durable-revisions': return 'email.draftSpaceEvidence.durableRevisions'
      default: return null
    }
  })()
  return key === null ? null : t(key)
}

/** Locale key of one severity token; `null` and unknown tokens read as unclassified. */
function severitySourceKey(source: string): FaberloomKey {
  switch (source) {
    case 'LLM': return 'mesa.severity.llm'
    case 'HUMAN': return 'mesa.severity.human'
    default: return 'mesa.severity.rule'
  }
}

function severityKey(severity: string | null): FaberloomKey {
  switch ((severity ?? '').toUpperCase()) {
    case 'LOW': return 'mesa.severity.low'
    case 'MEDIUM': return 'mesa.severity.medium'
    case 'HIGH': return 'mesa.severity.high'
    case 'CRITICAL': return 'mesa.severity.critical'
    default: return 'mesa.unclassified'
  }
}

/** Locale key of one visible Mesa column, so the screen never prints a state token. */
function columnKey(column: string): FaberloomKey {  switch (column) {
    case 'TU_CRITERIO': return 'mesa.column.tu'
    case 'ESPERANDO_CRITERIO': return 'mesa.column.esperando'
    case 'DELEGADO': return 'mesa.column.delegado'
    default: return 'mesa.column.error'
  }
}

/** Screen copy for the autonomy level of an item's unit (§7.1). */
function autonomyKey(level: string): FaberloomKey {
  switch (level) {
    case 'DELEGADO': return 'mesa.autonomy.delegado'
    case 'SUPERVISADO': return 'mesa.autonomy.supervisado'
    default: return 'mesa.autonomy.shadow'
  }
}

/** Calendar day of an ISO instant; the queue never prints a raw timestamp. */
function dayOf(iso: string): string {
  return mesaDayOf(iso)
}


/** Two-decimal money with grouping, shared by the detail and the List. */
const money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Locale key of one verification status. */
function checkStatusKey(status: 'ok' | 'warning' | 'fail'): FaberloomKey {
  return status === 'ok' ? 'mesa.status.ok' : status === 'warning' ? 'mesa.status.warning' : 'mesa.status.fail'
}

/** Human name of a declared control; an unknown id stays readable as is. */
const CHECK_NAMES: Readonly<Record<string, FaberloomKey>> = {
  'proforma.price': 'mesa.check.price',
  'proforma.sku': 'mesa.check.sku',
  'proforma.quantity': 'mesa.check.quantity',
  'proforma.total': 'mesa.check.total',
  'proforma.stock': 'mesa.check.stock',
  'proforma.separation': 'mesa.check.separation',
}

/**
 * Readable name of one control.
 * @param t - locale seat.
 * @param id - declared control id.
 * @returns the localized name, or the id when this build does not know it.
 */
function checkName(t: ScreenProps['t'], id: string): string {
  const key = CHECK_NAMES[id]
  return key === undefined ? id : t(key)
}

/** Why one control failed, as the board reports it; unknown codes stay readable as is. */
const CHECK_REASONS: Readonly<Record<string, FaberloomKey>> = {
  LINES_MISSING: 'mesa.check.why.linesmissing',
  SKU_MISSING: 'mesa.check.why.skumissing',
  PRICE_MISSING: 'mesa.check.why.pricemissing',
  ORDER_REF_MISSING: 'mesa.check.why.orderrefmissing',
  TOTAL_MISSING: 'mesa.check.why.totalmissing',
  PRICE_SOURCE_MISSING: 'mesa.check.why.pricesourcemissing',
  PRICE_MISMATCH: 'mesa.check.why.pricemismatch',
  SKU_UNKNOWN: 'mesa.check.why.skuunknown',
  ORDER_SOURCE_MISSING: 'mesa.check.why.ordersourcemissing',
  QUANTITY_MISSING: 'mesa.check.why.quantitymissing',
  ORDER_LINE_MISSING: 'mesa.check.why.orderlinemissing',
  QUANTITY_MISMATCH: 'mesa.check.why.quantitymismatch',
  TOTAL_MISMATCH: 'mesa.check.why.totalmismatch',
  STOCK_SOURCE_MISSING: 'mesa.check.why.stocksourcemissing',
  STOCK_INSUFFICIENT: 'mesa.check.why.stockinsufficient',
  SEPARATION_UNDECLARED: 'mesa.check.why.separationundeclared',
  ACCOUNT_MISSING: 'mesa.check.why.accountmissing',
  SEPARATION_SOURCE_MISSING: 'mesa.check.why.separationsourcemissing',
  SEPARATION_MISMATCH: 'mesa.check.why.separationmismatch',
}

/**
 * Readable explanation of one failed control.
 * @param t - locale seat.
 * @param reason - stable reason code the board records, or null.
 * @returns the sentence, or null when the control reports no reason.
 */
function checkReason(t: ScreenProps['t'], reason: string | null): string | null {
  if (reason === null || reason.length === 0) return null
  const key = CHECK_REASONS[reason]
  return key === undefined ? reason : t(key)
}

/**
 * Keep Tab inside the open dialog, so a keyboard user cannot tab into the page
 * behind a modal decision.
 * @param event - the keydown of the dialog.
 */
function trapDialogTab(event: ReactKeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab') return
  const focusables = event.currentTarget.querySelectorAll<HTMLElement>('button, input, select, textarea')
  if (focusables.length === 0) return
  const first = focusables[0] as HTMLElement
  const last = focusables[focusables.length - 1] as HTMLElement
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}

/** Storage key of this tab's session, so a remounted panel keeps the seat it took. */
const TAB_SESSION_KEY = 'faberloom.mesa.tab'

/**
 * This browser tab's session. The Mesa remounts when the user visits the chat
 * it opens, so the seat has to outlive the component: one value per tab keeps
 * the attempt this tab opened its own (§9.7.1). A tab whose storage is
 * unavailable takes a fresh seat for the mount.
 * @returns the tab session.
 */
function tabSession(): string {
  const created = `tab-${Math.random().toString(36).slice(2)}`
  try {
    const stored = window.sessionStorage.getItem(TAB_SESSION_KEY)
    if (stored !== null && stored.length > 0) return stored
    window.sessionStorage.setItem(TAB_SESSION_KEY, created)
  } catch {
    // A sandboxed frame can refuse storage; this mount keeps the seat it minted.
  }
  return created
}

/**
 * Whether one refusal means the attempt this tab worked is over: the lock
 * expired, another attempt replaced it, or another tab session holds it
 * (W-43, §9.7.1). The board writes the stable code into the message, and the
 * transported error carries it as its code when it can.
 * @param error - the refusal the Remote answered.
 * @returns true when the panel must return to the paused state.
 */
function attemptIsOver(error: { readonly code: string; readonly message: string }): boolean {
  return /LOCK_LOST|LOCK_HELD|ITERATION_STALE/u.test(`${error.code} ${error.message}`)
}

/**
 * Whether one refusal says the attempt is another tab's, so the item reads
 * read-only there instead of resuming this tab's work (§9.7.1).
 * @param error - the refusal the Remote answered.
 * @returns true when the refusal is a held lock.
 */
function lockIsHeld(error: { readonly code: string; readonly message: string }): boolean {
  return /LOCK_HELD/u.test(`${error.code} ${error.message}`)
}

/** One knowledge proposal as a review card: untrusted text, never HTML. */
function ProposalCard(props: {
  readonly t: ScreenProps['t']
  readonly proposal: FaberLoomKnowledgeProposal
  readonly version: number
  readonly approvedRevision: number | null
  readonly revisions: readonly FaberLoomBoardRevisionRow[]
  readonly canDecide: boolean
  readonly onApprove: () => void
  readonly onReject: () => void
}) {
  const { t } = props
  const lines = props.proposal.cambio.split('\n')
  const added = lines.filter(line => line.startsWith('+')).length
  const removed = lines.filter(line => line.startsWith('-')).length
  return (
    <section className={styles.mesaDraftZone} aria-label={t('mesa.proposal.title')}>
      <div className={styles.mesaZoneHead}>
        <h3>{t('mesa.proposal.title')}</h3>
        <span className={styles.mesaHintLine}>
          {`${t('mesa.proposal.revision').replace('{version}', String(props.version))}${props.approvedRevision === null ? '' : ` · ${t('mesa.proposal.approved')} ${String(props.approvedRevision)}`}`}
        </span>
      </div>
      <p className={styles.mesaProposalReason}>{props.proposal.motivo}</p>
      <p className={styles.mesaProposalMeta}>
        <code>{props.proposal.archivo}</code>
        {` · ${t('mesa.proposal.preparedFrom').replace('{base}', props.proposal.versionBase)} · ${t('mesa.proposal.addedCount').replace('{count}', String(added))} · ${t('mesa.proposal.removedCount').replace('{count}', String(removed))}`}
      </p>
      <h4>{t('mesa.proposal.diff')}</h4>
      <p className={styles.mesaHintLine}>{t('mesa.proposal.diffLegend')}</p>
      <pre className={styles.mesaProposalDiff} aria-label={t('mesa.proposal.diff')}>
        {lines.map((line, index) => {
          const kind = line.startsWith('+') ? 'add' : line.startsWith('-') ? 'del' : 'ctx'
          return (
            <span
              key={index}
              className={kind === 'add' ? styles.mesaProposalAdd : kind === 'del' ? styles.mesaProposalDel : styles.mesaProposalCtx}
            >
              {line.length === 0 ? ' ' : line}{'\n'}
            </span>
          )
        })}
      </pre>
      <h4>{t('mesa.proposal.evidence')}</h4>
      <ul className={styles.mesaEvidenceList}>
        {props.proposal.evidencia.map((entry, index) => <li key={`${String(index)}-${entry}`}>{entry}</li>)}
      </ul>
      <h4>{t('mesa.proposal.versions')}</h4>
      <ul className={styles.mesaEvidenceList}>
        {props.revisions.map(row => (
          <li key={row.version} title={row.at}>{`${t('mesa.proposal.historyRevision').replace('{version}', String(row.version))} · ${dayOf(row.at)}${row.summary.length === 0 ? '' : ` · ${row.summary}`}`}</li>
        ))}
      </ul>
      {props.canDecide ? null : <p className={styles.mesaProposalBlocked} role="status">{t('mesa.proposal.blocked')}</p>}
      <div className={styles.mesaActions}>
        <button className={styles.primary} type="button" disabled={!props.canDecide} onClick={() => { props.onApprove() }}>
          {t('action.approve')}
        </button>
        <button className={styles.danger} type="button" disabled={!props.canDecide} onClick={props.onReject}>
          {t('action.reject')}
        </button>
      </div>
    </section>
  )
}

/** The WorkLoom Mesa: Foco, Kanban, Lista, and the detail zones. */function mesaScreen() {
  const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const
  const REASONS = ['CLIENTE_CANCELO', 'DUPLICADO', 'ERROR_ORIGEN', 'NO_CORRESPONDE', 'RESUELTO_FUERA', 'OTRA'] as const
  // Scope of the correction an applied iteration teaches. `puntual` is the
  // default because it teaches nothing; the other three become candidates.
  const SCOPES = ['puntual', 'cuenta', 'espacio', 'agente'] as const
  // The queue rail shows one window of the queue so a long backlog does not
  // build hundreds of rows; the List keeps the complete set.
  const RAIL_LIMIT = 60
  // Business labels for the action types a deployment may execute. A type the
  // product does not know reads as the deployment declared it, never as an
  // internal token.
  const ACTION_KEYS: Readonly<Record<string, FaberloomKey>> = {
    'mail.send': 'mesa.action.mailSend',
    'inventory.reserve': 'mesa.action.inventoryReserve',
    'shipment.create': 'mesa.action.shipmentCreate',
  }
  // What a destination can report, as the reconciliation panel offers it.
  const OUTCOMES = ['CONFIRMADO', 'FALLIDO', 'DESCONOCIDO'] as const
  // One label per answer a probed destination can give (§9.8). An unknown
  // answer records the attempt and leaves the item in place.
  const PROBE_KEYS: Readonly<Record<FaberLoomBoardEffectOutcome, FaberloomKey>> = {
    CONFIRMADO: 'mesa.effect.probe.confirmado',
    FALLIDO: 'mesa.effect.probe.fallido',
    DESCONOCIDO: 'mesa.effect.probe.desconocido',
  }

  return function FaberloomMesa(props: ScreenProps) {
    const {
      t, boardDetail, caseP13, boardRouteInstruction, boardClassify, boardAccounts, boardAssignAgent, boardArtifactUrl,
      boardSetSeverity, boardSetPriorityAdjustment, boardLastVisit, boardMarkVisit, boardVisitList,
      boardArchivedItems, boardRestoreItem,
      boardSaveEdits, boardApprove, boardApproveWithEdits,
      boardDiscard, boardResolveCandidate, boardAssignWorkspace, boardTakeDraft, boardRevalidate,
      boardSaveDraft, openTaskChat, goToWorkspace, openTaskEntry, openEmail, createSpace,
      load, createRoutine,
      deleteBoardItem, setRoutineActive,
      boardIteration, boardIterationContext, boardIterationStart, boardIterationSaveDraft,
      boardIterationApply, boardIterationRenew, boardIterationPause, boardIterationCancel, boardIterationResume,
      boardIterationRecover, boardIterationDraft,
      boardApproveWithExecution, boardEffectStatus, boardEffectAlerts, boardEffectPolicy,
      boardEffectRevert, boardEffectRetry, boardEffectReconcile, boardEffectProbe, boardEffectAdminClose,
      mwtWrites, mwtAuthorizeWrite,
      noticeBanners, boardReassignMenu, boardReassignTaskAgent, openSurface,
      boardSetReminder, boardSpaceLessRows, boardAssignWorkspaceBatch,
      adjustCaseCertainty, clearCaseCertainty, requestCorrection,
    } = props
    const { overview, status, error } = useOverview(props)
    // The view and the filter live in one record, so a remount, a route or a
    // reopened popover reads what the reader left (CA-27, V3_08).
    const [viewState, setViewState] = useState<MesaViewState>(() =>
      readMesaView(typeof window.sessionStorage === 'undefined' ? undefined : window.sessionStorage))
    const {
      view, includeResolved, space: spaceFilter, account: accountFilter, severity: severityFilter,
      unclassified, overdue,
    } = viewState
    useEffect(() => {
      writeMesaView(typeof window.sessionStorage === 'undefined' ? undefined : window.sessionStorage, viewState)
    }, [viewState])
    /** Apply one view and keep the filters. */
    const showView = (next: MesaView): void => {
      setViewState(state => ({ ...state, view: next }))
    }
    /** Replace the view and the filters in one step. */
    const setFilter = (id: MesaFilterId, value: string): void => {
      setViewState(state => ({ ...state, [id]: value }))
    }
    // The queue window grows on demand: the Foco rail starts at one screen and
    // every "Mostrar más" appends another block, so no item stays unreachable.
    const [railLimit, setRailLimit] = useState(RAIL_LIMIT)
    const [selected, setSelected] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    // The open notices above the queue, one line each (V3_09), and the flat
    // reassign menu the card "⋯" embeds once its read for the row version lands.
    const [openNotices, setOpenNotices] = useState<readonly FaberLoomNoticeBanner[]>([])
    const [mineOnly, setMineOnly] = useState(false)
    const [correctionNotice, setCorrectionNotice] = useState<FaberLoomNoticeBanner | null>(null)
    const [correctionReason, setCorrectionReason] = useState('')
    const [correctionPending, setCorrectionPending] = useState(false)
    const [reassignMenus, setReassignMenus] = useState<Readonly<Record<string, {
      readonly version: number
      readonly menu: FaberLoomReassignMenu
    }>>>({})
    // Row versions that already claimed their one assignment change in this
    // panel, so a repeated gesture never appends a second one (CA-36).
    const reassignGate = useRef(createReassignGate())
    // The comparison against the previous visit and the list one group opens.
    // The list is a modal over the same Mesa, so opening and closing it keeps
    // the view, the filters, the selection, and the focus of the card.
    const [visit, setVisit] = useState<FaberLoomSinceLastVisit | null>(null)
    const [visitList, setVisitList] = useState<{
      readonly kind: 'new' | 'resolved' | 'priority'
      readonly rows: readonly FaberLoomBoardRow[]
    } | null>(null)
    // The archived list is its own read: the Mesa never mixes hidden work into
    // the queue, and the recovery list only loads when its view is in force.
    const [archived, setArchived] = useState<readonly FaberLoomBoardRow[] | null>(null)
    const [archivedError, setArchivedError] = useState<string | null>(null)
    const [archivedLimit, setArchivedLimit] = useState(60)
    const archivedListRef = useRef<HTMLUListElement>(null)
    const visitClose = useRef<(() => void) | null>(null)
    // Whether the next agent assignment also records the account rule (O5-02C).
    const [assignRemember, setAssignRemember] = useState(false)
    // From-zero task entry (O5-04) through the F27 form. The ref is minted once
    // per open form, so a double submit resolves to one task.
    const [entryOpen, setEntryOpen] = useState(false)
    const [entryRef, setEntryRef] = useState<string | null>(null)
    // F05: the reminder sheet the card's "⋯" opens, already holding the row the
    // panel read. F18: the space-less list the notice opens.
    const [reminder, setReminder] = useState<ReminderData | null>(null)
    const [spaceLess, setSpaceLess] = useState<FaberLoomSpaceLessProjection | null>(null)
    const [tick, setTick] = useState(0)
    const [classifying, setClassifying] = useState(false)
    const [catalogAccounts, setCatalogAccounts] = useState<readonly string[]>([])
    useEffect(() => {
      void boardAccounts().then((result) => { if (result.ok) setCatalogAccounts(result.value) })
    }, [])
    // The Mesa is shared: a priority, agent, or approval another reader saved
    // must reach this tab without a reload. The overview already polls; this
    // refreshes the open detail on the same order of magnitude.
    useEffect(() => {
      const timer = setInterval(() => { setTick(count => count + 1) }, 15_000)
      return () => { clearInterval(timer) }
    }, [])
    // The open notices are read from the notice service on the same poll as the
    // detail. A state that resolved is already absent from this read, so the
    // banner leaves the strip without a second dismissal step.
    useEffect(() => {
      let live = true
      void noticeBanners().then((result) => {
        if (live && result.ok) setOpenNotices(result.value)
      })
      return () => { live = false }
    }, [tick])
    // One read compares against the visit stored the last time this owner left
    // the Mesa; leaving records the new visit, so the next open compares with
    // it. Neither step changes what the Mesa shows or who may open it.
    useEffect(() => {
      let live = true
      void boardLastVisit().then((result) => {
        if (live && result.ok) setVisit(result.value)
      })
      return () => {
        live = false
        void boardMarkVisit()
      }
    }, [])
    const closeVisitList = (): void => {
      setVisitList(null)
      const resolve = visitClose.current
      visitClose.current = null
      resolve?.()
    }
    const openVisitList = async (kind: 'new' | 'resolved' | 'priority'): Promise<void> => {
      const result = await boardVisitList(kind)
      if (!result.ok) { setMessage(result.error.message); return }
      setVisitList({ kind, rows: result.value })
      await new Promise<void>((resolve) => { visitClose.current = resolve })
    }
    // The archived view reads the recovery list on its own channel, so the
    // queue's read never has to ask for hidden work (F08).
    useEffect(() => {
      if (view !== 'archivados') return
      let live = true
      setArchivedError(null)
      void boardArchivedItems().then((result) => {
        if (!live) return
        if (result.ok) {
          setArchived(result.value)
          return
        }
        // A failed read is stated, not painted as an empty recovery list.
        setArchivedError(result.error.message)
        setArchived([])
      })
      return () => { live = false }
    }, [view, tick])
    /** Put one archived item back on the Mesa and drop it from the list. */
    const restoreArchived = (row: FaberLoomBoardRow): void => {
      setMessage(null)
      void boardRestoreItem(row.id).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setArchived(rows => rows === null ? null : rows.filter(entry => entry.id !== row.id))
        setMessage(t('mesa.archived.restored', { title: row.title }))
        setTick(count => count + 1)
        // The focused button unmounts with its row; the list takes the focus so
        // the keyboard does not fall back to the document.
        window.setTimeout(() => { archivedListRef.current?.focus() }, 0)
      })
    }
    // Items Saltar and ArrowRight left behind in this round. Skipping never
    // reorders the queue, it only moves the reader on (G7).
    const [skipped, setSkipped] = useState<readonly string[]>([])
    const [roundExhausted, setRoundExhausted] = useState(false)
    const [draft, setDraft] = useState<string | null>(null)
    const [draftRevision, setDraftRevision] = useState(0)
    const [showDiscard, setShowDiscard] = useState(false)
    const [discardReason, setDiscardReason] = useState<string>('DUPLICADO')
    const [discardNote, setDiscardNote] = useState('')
    const [showApprove, setShowApprove] = useState(false)
    // Fingerprint of the piece and effects the reader reviewed. The frame hands
    // it in; the board refuses an approval that names no fingerprint for a
    // piece that declares effects.
    const [approvalFingerprint, setApprovalFingerprint] = useState<string | null>(null)
    const [confirmations, setConfirmations] = useState<readonly string[]>([])
    // E15: the effect-state controls. One panel at a time, like Discard, and
    // every one of them comes from the board's own vocabulary.
    const [showRevert, setShowRevert] = useState(false)
    const [revertReason, setRevertReason] = useState<string>('DUPLICADO')
    const [showReconcile, setShowReconcile] = useState(false)
    const [reconcileOutcome, setReconcileOutcome] = useState<FaberLoomBoardEffectOutcome>('DESCONOCIDO')
    // The answer the destination gave to one Conciliar request, kept with the
    // item it belongs to, so another item never shows it (§9.8).
    const [probeAnswer, setProbeAnswer] = useState<{
      readonly itemId: string
      readonly asked: boolean
      readonly outcome: FaberLoomBoardEffectOutcome | null
    } | null>(null)
    const [showRetry, setShowRetry] = useState(false)
    const [showClose, setShowClose] = useState(false)
    const [closeReason, setCloseReason] = useState('')
    // Action the approval executes, its destination, and the acceptance it
    // belongs to. An empty action approves without executing anything.
    const [execAction, setExecAction] = useState('')
    const [mwtProposals, setMwtProposals] = useState<readonly MwtProposalRow[]>([])
    const [mwtScope, setMwtScope] = useState('')
    const [execDestination, setExecDestination] = useState('')
    const [executionId, setExecutionId] = useState('')
    // The version the open approval panel names; closing the panel drops it so
    // no acceptance survives a later gesture (W-73, G9).
    const [acceptance, setAcceptance] = useState<Acceptance | null>(null)
    // The clock the reversal countdown reads; one tick per second while a
    // delegated item is open.
    const [clock, setClock] = useState(() => Date.now())
    const [iterationDraft, setIterationDraft] = useState<string | null>(null)
    // Text of a draft write the board refused because the attempt was over,
    // kept for this item so the work is never dropped without a trace (W-43).
    const [residue, setResidue] = useState<{ readonly id: string; readonly text: string } | null>(null)
    const [differences, setDifferences] = useState<readonly FaberLoomBoardIterationDifference[]>([])
    const [exitMode, setExitMode] = useState<'apply' | 'discard' | null>(null)
    const [scope, setScope] = useState<FaberLoomBoardCorrectionScope>('puntual')
    const [candidateChoice, setCandidateChoice] = useState<'adopt' | 'keep' | null>(null)
    const [writerSession] = useState(tabSession)
    // The draft area's current text, so a handler created earlier reads the latest
    // one without restarting the renewal timer on every keystroke.
    const draftText = useRef<string | null>(null)
    const hydrated = useRef<string | null>(null)
    const editRef = useRef<HTMLTextAreaElement>(null)
    const severityRef = useRef<HTMLSelectElement>(null)
    const approvePanelRef = useRef<HTMLElement>(null)
    const approveButtonRef = useRef<HTMLButtonElement>(null)
    // The effect panels take focus when they open and hand it back to the
    // control that opened them, like the approval dialog (§9.9).
    const effectPanelRef = useRef<HTMLElement>(null)
    const effectTriggerRef = useRef<HTMLButtonElement | null>(null)
    // The board view an open item came from, remembered while the reader decides
    // inside Foco. A resolved command returns there (W-79); nothing renders it,
    // so it lives in a ref.
    const originView = useRef<MesaView | null>(null)
    // The detail card and the Foco container scope the decision shortcuts: they
    // only act with the reader inside the card, and never while a dialog is open
    // (§9.9, W-71/W-73).
    const detailRef = useRef<HTMLElement | null>(null)
    const cardRef = useRef<HTMLDivElement | null>(null)
    // Which control of the open detail one card-menu row asks for (F06, B11).
    const [focusIntent, setFocusIntent] = useState<'priority' | 'agent' | 'decide' | 'case' | null>(null)
    const agentFieldRef = useRef<HTMLSelectElement>(null)
    // The focus a removed filter hands back to the card (CA-27).
    const cardFocusPending = useRef(false)

    /**
     * Open one row's case as its own screen and remember the board view it came
     * from, so a settled command or the back control returns the reader there
     * (W-79). The queue, the list and the kanban all open the case the same way;
     * "Revisar" also lands on the decision block, where the case is approved.
     * @param id - the board item to open.
     * @param intent - the case control the gesture names; `case` is the whole screen.
     */
    const openCase = (id: string, intent: 'decide' | 'priority' | 'agent' | 'case' = 'case'): void => {
      setSelected(id)
      if (view !== 'foco') {
        originView.current = view
        setViewState(state => ({ ...state, view: 'foco' }))
      }
      // The priority scale and the agent field live in the full detail, so a
      // gesture that names them opens that detail instead of the P13 frame.
      // Every other opening restores the frame, including reopening the item
      // that just showed the full detail.
      setCaseFrameOpen(intent !== 'priority' && intent !== 'agent')
      setFocusIntent(intent)
    }

    /**
     * Open one row from any board view, including the card menu's priority and
     * agent rows, which name a control of the case they open.
     * @param id - the board item to open.
     */
    const openItem = (id: string): void => { openCase(id) }

    /**
     * Leave the case for the view it came from and hand focus back to the card
     * that opened it, so the reader never lands on the document body.
     */
    const closeCase = (): void => {
      const target = originView.current ?? 'prioridad'
      originView.current = null
      setFocusIntent(null)
      cardFocusPending.current = true
      setViewState(state => ({ ...state, view: target }))
    }

    /**
     * Return to the view the item was opened from once a command settled it. The
     * row keeps its selection until the queue no longer holds it (W-79).
     * @param itemId - the item the settled command named.
     */
    const returnToOrigin = (itemId: string): void => {
      const target = originView.current
      if (target === null) return
      originView.current = null
      setViewState(state => ({ ...state, view: target }))
      setSelected(itemId)
    }

    /**
     * Close the approval panel and drop everything the acceptance minted, so no
     * action type, destination, execution id, or confirmed check survives to a
     * later gesture (W-73).
     */
    const resetApproval = (): void => {
      setShowApprove(false)
      setExecAction('')
      setExecDestination('')
      setExecutionId('')
      setAcceptance(null)
      setConfirmations([])
      setApprovalFingerprint(null)
    }

    const rows = (overview?.board ?? []).filter(row => includeResolved || row.column !== 'CERRADO')
    /** Whether one row passes the selectors the filter bar shows (G7). */
    const matchesFilters = (row: FaberLoomBoardRow): boolean =>
      (spaceFilter.length === 0 || row.spaceId === spaceFilter)
      && (accountFilter.length === 0 || row.accountRef === accountFilter)
      && (severityFilter.length === 0 || row.severity === severityFilter)
      && (!unclassified || row.severity === null)
      && (!overdue || (row.dueAt !== null && Date.parse(row.dueAt) < Date.now()))
    const visible = rows
      .filter(matchesFilters)
      .filter(row => !mineOnly || overview?.ownerId === undefined || row.ownerId === overview.ownerId)
    const hidden = rows.filter(row => !matchesFilters(row))
    const queueEmpty = visible.length === 0
    // Identity of the visible queue, so a board view notices a row that left it
    // without re-running on every render (W-79).
    const visibleKey = visible.map(row => row.id).join('|')
    const detail = useLazy<FaberLoomBoardDetail | undefined>(
      () => selected === null ? Promise.resolve({ ok: true, value: undefined }) : boardDetail(selected),
      [selected, tick],
    )
    const value = detail.kind === 'ready' ? detail.value : undefined
    /** The verb the item's own words ask for; it names the screen and the seed. */
    const caseVerb = caseVerbOf(value === undefined
      ? ''
      : `${value.title} ${value.priority?.reason ?? ''} ${value.doubts.join(' ')}`)
    // The P13 case frame reads the board's projection of the six zones. The
    // projection is a separate read: a missing one keeps the existing detail,
    // and the frame becomes the item's screen only when the projection names a
    // stage chain and at least one zone with content.
    const caseRead = useLazy<CaseP13Projection | undefined>(
      () => selected === null ? Promise.resolve({ ok: true, value: undefined }) : caseP13(selected),
      [selected, tick],
    )
    const projection = caseRead.kind === 'ready' ? caseRead.value : undefined
    // The frame is the screen of a prepared proposal. A task whose projection
    // has stages but no piece, quantities or effects opens its detail instead,
    // which carries the task's own summary, evidence and doubts.
    const caseFrame = projection === undefined || !caseHasPreparedPiece(projection)
      ? null
      : caseP13FrameOf(projection, t)
    // The frame is the case screen; "Ver detalle de la decisión" opens the
    // existing detail, which is also the fallback when the projection is absent.
    const [caseFrameOpen, setCaseFrameOpen] = useState(true)
    // One frame command ("Pedir cambios", "Editar") wants the draft field of the
    // full detail once it opens; the intent is spent on the next render.
    const [caseFocus, setCaseFocus] = useState(false)
    useEffect(() => {
      // A gesture that named the priority scale or the agent field keeps the
      // full detail; any other newly opened item shows its case frame.
      setCaseFrameOpen(focusIntent !== 'priority' && focusIntent !== 'agent')
    }, [selected])
    useEffect(() => {
      if (caseFrameOpen || !caseFocus) return
      editRef.current?.focus()
      setCaseFocus(false)
    }, [caseFrameOpen, caseFocus])
    const pending = value?.pendingCandidate ?? null
    // Work a collision moved to this item from the one it closed (§2.3, W-98).
    const transferred = value?.transferredDrafts ?? []
    const foreignDraft = value?.editDraft !== null && value?.editDraft !== undefined && value.editDraft.writerSession !== writerSession
    const editable = value?.state === 'PENDIENTE_CRITERIO' && !foreignDraft
    const draftChanged = draft !== null && value !== undefined && draft !== value.summary
    const restricted = value !== undefined && (value.dataClass === 'N3' || value.dataClass === 'N4')
    const iteration = useLazy<FaberLoomBoardIteration | undefined>(
      () => selected === null ? Promise.resolve({ ok: true, value: undefined }) : boardIteration(selected),
      [selected, tick],
    )
    const attempt = iteration.kind === 'ready' ? iteration.value : undefined
    // An expired attempt already reads as idle; its draft stays offered (W-44).
    const live = attempt?.phase === 'active'
    // The attempt, not the user, is the lock subject: this tab owns the attempt
    // only when the lock names the session it opened it with (§9.7.1).
    const otherTabHolds = attempt !== undefined && attempt.phase === 'active'
      && attempt.lockBy !== null && attempt.lockBy !== writerSession
    const retainedDraft = live ? null : attempt?.draft ?? null
    const candidateBlocked = attempt?.candidatePending === true && candidateChoice === null
    const remaining = attempt?.lockUntil === null || attempt?.lockUntil === undefined
      ? null
      : Math.max(0, Math.ceil((Date.parse(attempt.lockUntil) - Date.now()) / 60_000))
    const outdatedDraft = useLazy<FaberLoomBoardIterationDraftRead | undefined>(
      () => selected === null || attempt?.draftOutdated !== true
        ? Promise.resolve({ ok: true, value: undefined })
        : boardIterationDraft(selected, attempt.draft?.iterationId),
      [selected, tick, attempt?.draftOutdated, attempt?.draft?.iterationId],
    )

    useEffect(() => {
      if (outdatedDraft.kind !== 'ready' || outdatedDraft.value === undefined) return
      setDifferences(outdatedDraft.value.differences)
    }, [outdatedDraft])

    // E15: the item's external effect, the tenant's visible alerts, and the
    // action types an approval may execute. A read that fails leaves the item
    // usable: the effect zone simply shows nothing.
    const effect = useLazy<FaberLoomBoardEffectStatus | null>(
      () => selected === null
        ? Promise.resolve({ ok: true, value: null })
        : boardEffectStatus(selected),
      [selected, tick],
    )
    const effectStatus = effect.kind === 'ready' ? effect.value : null
    const alerts = useLazy<readonly FaberLoomBoardEffectAlertRow[]>(() => boardEffectAlerts(), [tick])
    const policy = useLazy<FaberLoomBoardEffectPolicy>(() => boardEffectPolicy(), [])
    const actionTypes = policy.kind === 'ready' ? policy.value.actionTypes : []
    // The board states the reversal window per action type; the panel says what
    // will happen from it and never keeps a window of its own (D-12).
    const windowMsOf = (actionType: string): number | null =>
      policy.kind === 'ready' ? policy.value.reversalWindowMs[actionType] ?? null : null

    // The effect state the panel is in. Every action below reads one of these,
    // so a state the board adds later simply shows no effect controls.
    const delegated = value?.state === 'DELEGADO_EN_VENTANA'
    const effectRunning = value?.state === 'EJECUCION_PENDIENTE'
    const effectOutcome = effectStatus?.executionOutcome ?? null
    // "No sabemos si se envió": the item's outcome, or its state, is unknown
    // (W-21, W-22). Correct and discard stay closed here (W-76).
    const outcomeUnknown = value?.state === 'DESCONOCIDO'
      || (value?.state === 'ERROR_RECUPERABLE' && effectOutcome === 'DESCONOCIDO')
    const outcomeFailed = value?.state === 'ERROR_RECUPERABLE' && !outcomeUnknown
    const effectZone = delegated || effectRunning || outcomeUnknown || outcomeFailed
    const canAdminClose = effectStatus?.canAdminClose === true
    const mayRetry = effectStatus?.idempotent === true
    // The board says whether its adapter can be asked about the destination
    // (§9.8); without one the operator states the answer.
    const probeAvailable = effectStatus?.probe === true
    const effectDeadline = delegated ? effectStatus?.reversalDeadline ?? null : null
    const remainingMs = effectDeadline === null ? 0 : Math.max(0, Date.parse(effectDeadline) - clock)
    const windowOpen = delegated && remainingMs > 0
    const executing = execAction.length > 0
    const effectActionLabel = effectStatus?.actionType === null || effectStatus?.actionType === undefined
      ? t('mesa.none')
      : actionLabel(effectStatus.actionType)

    // Zone ④ reads the same live report approval runs, so a blocking verdict
    // here is the verdict the command will apply.
    const checks = value?.checks ?? []
    const checksError = value?.checksError ?? null
    const missingChecks = value?.missingChecks ?? []
    const blockingFail = checks.find(check => check.class === 'bloqueante' && check.status === 'fail')
    const pendingConfirmations = checks.filter(check => check.class === 'confirmacion' && check.status !== 'ok')
    const confirmedAll = pendingConfirmations.every(check => confirmations.includes(check.id))

    /** Resolve a space id to its readable title; the queue never shows an id. */
    const spaceName = (id: string | null): string =>
      id === null ? t('mesa.noSpace') : overview?.spaces.find(space => space.id === id)?.title ?? t('mesa.noSpace')

    /** Readable channel for one origin token; an unknown one is reported as none. */
    const originLabel = (origin: string): string => {
      const key = `mesa.origin.${origin}` as FaberloomKey
      return origin === 'mail' || origin === 'mwt' || origin === 'sicop' || origin === 'routine' ? t(key) : t('mesa.origin.none')
    }

    /**
     * Open the floating conversation over this case. The seed carries the facts
     * the board actually declared, the stage in force, and the producer gap, so
     * the agent reads the missing piece instead of inventing it.
     */
    const openCaseChat = (): void => {
      if (value === undefined) return
      const stage = caseFrame === null ? null : caseFrame.stages.find(item => item.state === 'now')?.label ?? null
      const space = spaceName(value.spaceId)
      const folder = value.spaceId === null
        ? undefined
        : overview?.spaces.find(entry => entry.id === value.spaceId)?.folderPath ?? undefined
      const agent = value.assigneeId === null
        ? null
        : overview?.agents.find(entry => entry.id === value.assigneeId)?.name ?? value.assigneeId
      const lines = [
        `Cuenta: ${value.accountRef ?? t('mesa.noAccount')}`,
        `Espacio: ${space}`,
        `Estado: ${t(columnKey(value.column))} · prioridad: ${t(severityKey(value.severity))}`,
        `Acción: ${t(CASE_VERB_KEYS[caseVerb])}`,
        `Vence: ${value.dueAt === null ? t('mesa.noDue') : dayOf(value.dueAt)}`,
        ...value.valueUsd === null ? [] : [`Monto: ${money.format(value.valueUsd)} ${t('mesa.usd')}`],
        `Origen: ${originLabel(value.origin ?? '')}`,
        ...stage === null ? [] : [`Etapa actual: ${stage}`],
        ...value.summary.trim().length === 0 ? [] : [`Resumen del tablero: ${value.summary}`],
        ...value.doubts.length === 0 ? [] : [`Dudas abiertas: ${value.doubts.join(' | ')}`],
        ...value.evidence.length === 0 ? [] : [`Evidencia: ${value.evidence.slice(0, 6).join(' | ')}`],
        'El tablero no declara la pieza ni los efectos de esta etapa: no los inventes; leelos del correo o del expediente con tus herramientas y decime qué falta para poder decidir.',
      ]
      openTaskChat('board', value.title, lines.join('\n'), agent, undefined, folder, { float: true, originId: value.id })
    }

    /**
     * Where the item came from and who owns it, as one line: the channel the
     * evidence names, the account, and the Space. A part with no value is
     * dropped, so a row without an account reads "Correo" instead of the
     * uninformative "Sin cuenta".
     */
    const kickerOf = (
      origin: string | null | undefined,
      account: string | null,
      space: string | null,
      owner: string | null | undefined,
    ): string =>
      [
        origin === null || origin === undefined ? null : originLabel(origin),
        // A mail item carries no client reference: the mailbox that received it
        // is the account the owner signed in with, which is what the reader asks.
        account ?? (origin === 'mail' ? owner ?? null : null),
        space === null ? null : spaceName(space),
      ].filter(part => part !== null).join(' · ') || t('mesa.noAccount')

    // The picker mirrors the sidebar: a Space and its sub-spaces, indented by
    // depth, so the human recognises where the work will live.
    const spaceOptions = (() => {
      const rows = overview?.spaces ?? []
      const byId = new Map(rows.map(space => [space.id, space]))
      const depthOf = (id: string): number => {
        let depth = 0
        let parent = byId.get(id)?.parentId ?? null
        while (parent !== null && depth < 8) {
          depth += 1
          parent = byId.get(parent)?.parentId ?? null
        }
        return depth
      }
      const seenTitles = new Set<string>()
      return rows
        .map(space => ({ id: space.id, title: space.title, depth: depthOf(space.id) }))
        .filter((space) => {
          // The projection can repeat one Space; the picker shows it once.
          const key = space.title.trim().toLocaleLowerCase()
          if (seenTitles.has(key)) return false
          seenTitles.add(key)
          return true
        })
        .sort((left, right) => left.depth - right.depth || left.title.localeCompare(right.title))
    })()

    /** Business label for one action type; an unknown one reads as declared. */
    function actionLabel(actionType: string): string {
      const key = ACTION_KEYS[actionType]
      return key === undefined ? actionType : t(key)
    }
    /** Minutes and seconds left in the reversal window. */
    const countdown = `${String(Math.floor(remainingMs / 60_000))}:${String(Math.floor((remainingMs % 60_000) / 1_000)).padStart(2, '0')}`

    const unclassifiedCount = visible.filter(row => row.severity === null).length
    /** Ask the classifier for the pending items and refresh the overview. */
    const classifyPending = (): void => {
      if (classifying) return
      setClassifying(true)
      void boardClassify(50).then((result) => {
        setClassifying(false)
        if (!result.ok) { setMessage(result.error.message); return }
        setTick(count => count + 1)
        setMessage(`${t('mesa.classify.done')} ${String(result.value.classified)}`
          + (result.value.remaining === 0 ? '' : ` · ${t('mesa.classify.remaining')} ${String(result.value.remaining)}`))
      })
    }
    const criticalCount = visible.filter(row => row.severity === 'CRITICAL').length
    const overdueCount = visible.filter(row => row.dueAt !== null && Date.parse(row.dueAt) < Date.now()).length
    const outsideCount = hidden.length
    // The scope bar names what a filter hides, so clearing it is a decision
    // over the items that matter instead of a guess (G7).
    const outsideUnclassified = hidden.filter(row => row.severity === null).length
    const outsideNoSpace = hidden.filter(row => row.spaceId === null).length
    const outsideCritical = hidden.filter(row => row.severity === 'CRITICAL').length
    // W-52: only a really empty authorized queue says nothing awaits a decision.
    // When a filter hides every item, the empty view names the counts instead, so
    // clearing the filter looks like the decision it is.
    const emptyTitle = rows.length === 0 ? t('mesa.empty') : t('mesa.noSelection')
    const emptyText = rows.length === 0
      ? t('mesa.emptyHint')
      : `${t('mesa.scope.outside')}: ${String(outsideCount)} · ${t('mesa.queue')}: ${String(rows.length)}`
    const emptyBlock = <StateBlock kind="empty" title={emptyTitle} text={emptyText} />
    // A null overview means the first read has not landed yet. The central queue
    // can take seconds, so "nothing awaits your decision" is only honest once a
    // read answered empty; until then the panel paints the rail's placeholder.
    const firstLoad = overview === null
    const loadingBlock = status === 'error'
      ? (
        <StateBlock
          kind="error"
          title={t('state.error')}
          text={error ?? t('state.serverUnavailable')}
          action={(
            <button className={styles.secondary} type="button" onClick={() => { load() }}>
              {t('action.retry')}
            </button>
          )}
        />
      )
      : <MesaQueueSkeleton label={t('mesa.loading')} hint={t('mesa.loadingHint')} />
    // A read that failed is not an empty queue: the overview travels the failure
    // with no rows, and the panel says so instead of claiming nothing awaits.
    const boardFailure = overview?.boardError == null
      ? null
      : overview.boardError.includes('UNAUTHENTICATED')
        ? t('spaces.sessionExpired')
        : t('spaces.boardUnavailable')
    const boardFailed = !firstLoad && boardFailure !== null && visible.length === 0
    const boardErrorBlock = boardFailure === null ? null : (
      <StateBlock
        kind="error"
        title={t('state.error')}
        text={boardFailure}
        action={(
          <button className={styles.secondary} type="button" onClick={() => { load() }}>
            {t('action.retry')}
          </button>
        )}
      />
    )
    // The account filter offers the MWT.ONE client book plus any account an item
    // already names, so a client with no queue yet is still selectable.
    const accountOptions = [...new Set([
      ...catalogAccounts,
      ...rows.map(row => row.accountRef).filter((account): account is string => account !== null),
    ])].sort((left, right) => left.localeCompare(right))
    /**
     * True when every blocking failure reports a gap in the artifact rather than
     * a mismatch: six red rows for a draft with no lines read like data errors,
     * and the honest statement is that there is nothing to compare yet.
     */
    const blockingNoData = blockingFail !== undefined && checks
      .filter(check => check.class === 'bloqueante' && check.status === 'fail')
      .every(check => check.reason !== null && /_(?:SOURCE_)?MISSING$/u.test(check.reason))
    /** The first condition that stops a decision, in the order the spec lists it. */
    const blockedReason = value === undefined ? null
      : pending !== null ? t('mesa.blocked.candidate')
        : value.stale ? t('mesa.blocked.stale')
          : value.severity === null ? t('mesa.blocked.severity')
            : missingChecks.length > 0 ? t('mesa.checks.missing')
              : blockingFail !== undefined ? t(blockingNoData ? 'mesa.checks.blockedNoData' : 'mesa.checks.blocked')
                : null

    /** Report a write and refresh the detail and the queue. */
    function apply<T>(result: Result<T> | Promise<Result<T>>): void {
      void Promise.resolve(result).then((resolved) => {
        if (resolved.ok) { setTick(count => count + 1); setMessage(null) }
        else setMessage(resolved.error.message)
      })
    }

    /**
     * Keep the work of an attempt this tab no longer holds. One last draft
     * write carries the dead attempt's id, generation, session, and the current
     * text, so the board archives it and the retained draft still offers it
     * (W-43, W-57). A board that refuses that write too (another tab holds the
     * attempt) leaves the text in this panel, and the one-line message says so
     * instead of dropping it silently.
     * @param text - the text the draft area held when the refusal arrived.
     * @param held - whether another tab session holds the attempt.
     */
    function endAttempt(text: string | null, held: boolean): void {
      if (value === undefined || attempt === undefined || attempt.iterationId === null) return
      const itemId = value.id
      const iterationId = attempt.iterationId
      const generation = attempt.generation
      const baseVersion = attempt.baseVersion ?? value.version
      setDifferences([])
      setExitMode(null)
      setCandidateChoice(null)
      if (text === null || text.length === 0) {
        setIterationDraft(null)
        draftText.current = null
        if (!held) setMessage(t('mesa.iteration.lockLost'))
        setTick(count => count + 1)
        return
      }
      void boardIterationSaveDraft(itemId, {
        iterationId, generation, actorSession: writerSession, baseVersion, summary: text,
      }).then((result) => {
        if (result.ok) {
          setIterationDraft(null)
          draftText.current = null
          setResidue(null)
          setMessage(t('mesa.iteration.lockLost'))
        } else {
          setIterationDraft(text)
          draftText.current = text
          setResidue({ id: itemId, text })
          setMessage(t('mesa.iteration.residueKept'))
        }
        setTick(count => count + 1)
      })
    }

    useEffect(() => {
      if (view !== 'foco' && view !== 'prioridad') return
      if (selected !== null && visible.some(row => row.id === selected)) return
      setSelected(visible[0]?.id ?? null)
    }, [view, spaceFilter, severityFilter, accountFilter, includeResolved, overview])

    // A different filter set or an empty queue starts a fresh round (G7).
    useEffect(() => {
      setSkipped([])
      setRoundExhausted(false)
    }, [spaceFilter, severityFilter, accountFilter, queueEmpty])

    // A board view keeps the row the reader came back to; when the queue no
    // longer holds it (an approval closed the item), the selection goes with it
    // (W-79). Foco keeps its own queue walk and is left alone.
    useEffect(() => {
      if (view === 'foco' || view === 'prioridad' || selected === null) return
      if (visible.some(row => row.id === selected)) return
      setSelected(null)
    }, [view, selected, visibleKey])

    useEffect(() => {
      if (value === undefined) return
      const key = [
        value.id,
        String(value.version),
        value.editDraft?.writerSession ?? '',
        attempt?.iterationId ?? '',
        attempt?.phase ?? '',
        attempt?.draft?.updatedAt ?? '',
      ].join(':')
      if (hydrated.current === key) return
      hydrated.current = key
      setDraft(value.editDraft !== null && value.editDraft.writerSession === writerSession
        ? (typeof value.editDraft.changes['summary'] === 'string' ? value.editDraft.changes['summary'] : value.summary)
        : value.summary)
      setDraftRevision(value.editDraft?.revision ?? 0)
      // A text the board refused to store survives the re-read and returns to
      // the draft area, so reopening the attempt can still carry it (E7).
      const kept = residue !== null && residue.id === value.id ? residue.text : null
      const attemptText = kept ?? (live ? attempt.draft?.summary ?? value.summary : null)
      setIterationDraft(attemptText)
      draftText.current = attemptText
      setDifferences([])
      // An approval the save just opened names the version it committed, so
      // reading that same version keeps its panel open (G9).
      if (acceptance === null || acceptance.version !== value.version || acceptance.hash !== value.artifactHash) {
        resetApproval()
      }
      setShowDiscard(false)
      setShowRevert(false)
      setShowReconcile(false)
      setShowRetry(false)
      setShowClose(false)
      setCloseReason('')
      setExitMode(null)
      setCandidateChoice(null)
      setMessage(null)
    }, [
      value?.id, value?.version, value?.editDraft?.writerSession,
      attempt?.iterationId, attempt?.phase, attempt?.draft?.updatedAt, residue,
    ])

    // The acceptance names one version and hash: a newer version under the open
    // panel closes it instead of approving work the reader did not see (W-73).
    useEffect(() => {
      if (acceptance === null || value === undefined) return
      if (value.id !== acceptance.itemId) { resetApproval(); return }
      // A live read older than the acceptance is the reload of the save this
      // panel just committed, not a change of the item.
      if (value.version < acceptance.version) return
      if (value.version === acceptance.version && value.artifactHash === acceptance.hash) return
      resetApproval()
    }, [value?.id, value?.version, value?.artifactHash, acceptance])

    // The approval panel is a dialog: it takes focus when it opens and hands it
    // back to the button that opened it, so keyboard users never lose their place.
    useEffect(() => {
      if (!showApprove) return
      approvePanelRef.current?.focus()
      return () => { approveButtonRef.current?.focus() }
    }, [showApprove])

    // One effect control is open at a time; it takes focus when it opens and
    // returns it to the control that opened it (§9.9).
    const effectPanelOpen = showRevert || showReconcile || showRetry || showClose
    useEffect(() => {
      if (!effectPanelOpen) return
      effectPanelRef.current?.focus()
      return () => { effectTriggerRef.current?.focus() }
    }, [effectPanelOpen])

    // The reversal countdown reads the deadline the board recorded, once a
    // second while a delegated item is open (D-04). It stops with the item.
    useEffect(() => {
      if (!delegated) return
      setClock(Date.now())
      const timer = setInterval(() => { setClock(Date.now()) }, 1_000)
      return () => { clearInterval(timer) }
    }, [delegated, effectDeadline, selected])

    useEffect(() => {
      if (draft === null || value === undefined || !editable || restricted) return
      if (draft === value.summary) return
      const timer = setTimeout(() => {
        void boardSaveDraft(value.id, {
          baseVersion: value.version,
          revision: draftRevision,
          writerSession,
          changes: { summary: draft },
        }).then((result) => {
          if (result.ok) setDraftRevision(result.value.revision)
          else setMessage(result.error.message)
        })
      }, 350)
      return () => { clearTimeout(timer) }
    }, [draft, value?.id, value?.version, editable, restricted])

    // While the attempt is live the draft area edits its work, not the item
    // summary; the host stores it under the attempt and a write made after the
    // attempt ended is archived instead of reaching the item (W-57).
    useEffect(() => {
      if (value === undefined || attempt === undefined || !live || otherTabHolds || iterationDraft === null) return
      if (attempt.iterationId === null) return
      if (iterationDraft === (attempt.draft?.summary ?? value.summary)) return
      const iterationId = attempt.iterationId
      const generation = attempt.generation
      const baseVersion = value.version
      const timer = setTimeout(() => {
        void boardIterationSaveDraft(value.id, {
          iterationId, generation, actorSession: writerSession, baseVersion, summary: iterationDraft,
        })
          .then((result) => {
            if (!result.ok) {
              // The attempt ended elsewhere while this tab was typing: the work
              // is kept as a late draft instead of being dropped (W-43, W-57).
              if (attemptIsOver(result.error)) endAttempt(iterationDraft, lockIsHeld(result.error))
              else setMessage(result.error.message)
              return
            }
            if (!result.value.linked) setTick(count => count + 1)
          })
      }, 350)
      return () => { clearTimeout(timer) }
    }, [iterationDraft, live, otherTabHolds, attempt?.iterationId, attempt?.generation, value?.id, value?.version])

    // D-09: a tab that holds the attempt renews it on the cadence the host
    // projects, so work in progress never loses the lock. The timer stops with
    // the attempt or the panel, and a refusal means the attempt ended elsewhere:
    // its last text is archived as a draft of that attempt, the panel returns to
    // the paused state, and the item is never written from here (W-43, W-44).
    useEffect(() => {
      if (value === undefined || attempt === undefined) return
      if (!live || attempt.iterationId === null) return
      if (attempt.lockBy !== null && attempt.lockBy !== writerSession) return
      const itemId = value.id
      const iterationId = attempt.iterationId
      const generation = attempt.generation
      // The board validates the cadence as a positive number of seconds, so the
      // panel schedules it as given and carries no copy of the D-09 value.
      const period = attempt.renewalSeconds * 1_000
      const timer = setInterval(() => {
        if (document.visibilityState !== 'visible') return
        void boardIterationRenew(itemId, { iterationId, generation, actorSession: writerSession }).then((result) => {
          if (result.ok) { setTick(count => count + 1); return }
          if (!attemptIsOver(result.error)) { setMessage(result.error.message); return }
          // The attempt is no longer this tab's: the last text goes to the dead
          // attempt before the panel returns to the paused state (W-43, W-57).
          endAttempt(draftText.current, lockIsHeld(result.error))
        })
      }, period)
      return () => { clearInterval(timer) }
    }, [live, attempt?.iterationId, attempt?.generation, attempt?.lockBy, attempt?.renewalSeconds, value?.id])

    /**
     * Mark the current item skipped and move to the next one this round keeps.
     * When every remaining item is skipped the panel offers a new round instead
     * of cycling silently (G7); skipping never reorders the queue.
     */
    const next = (): void => {
      const index = visible.findIndex(row => row.id === selected)
      const current = visible[index]
      const left = current === undefined || skipped.includes(current.id) ? skipped : [...skipped, current.id]
      const ahead = index < 0
        ? visible
        : [...visible.slice(index + 1), ...visible.slice(0, index + 1)]
      const target = ahead.find(row => !left.includes(row.id))
      if (left !== skipped) setSkipped(left)
      if (target === undefined) { setRoundExhausted(true); return }
      setSelected(target.id)
      setRoundExhausted(false)
      setTick(count => count + 1)
    }

    /** Walk every visible item again after a round left only skipped ones (G7). */
    const restartRound = (): void => {
      setSkipped([])
      setRoundExhausted(false)
      setSelected(visible[0]?.id ?? null)
      setTick(count => count + 1)
    }

    /** Open the iteration chat with the pinned context the host filtered for this actor (§8.5). */
    const openIterationChat = (): void => {
      if (value === undefined) return
      void boardIterationContext(value.id).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        const context = result.value
        if (context === undefined) { setMessage(t('mesa.error')); return }
        // A task with a Space starts its session inside that Space's folder, so
        // the conversation shows up in the sidebar next to the work.
        const folder = value.spaceId === null
          ? undefined
          : overview?.spaces.find(space => space.id === value.spaceId)?.folderPath ?? undefined
        openTaskChat('iteration', value.title, `v${String(value.version)}`, '', context, folder)
      })
    }

    /**
     * Start or reopen the attempt and open the chat. A retained draft is
     * resumed instead of starting over, so the work is never archived by a
     * fresh attempt (E7); an outdated draft reports its differences instead of
     * overwriting the newer version (W-68).
     */
    const iterate = (): void => {
      if (value === undefined) return
      setMessage(null)
      // A task without a Space can still open its conversation: the attempt is
      // what needs a Space, not the gesture. Assigning one starts the attempt.
      if (value.spaceId === null && !live) {
        openIterationChat()
        setMessage(t('mesa.iteration.noSpaceChat'))
        return
      }
      if (live) { openIterationChat(); return }
      const refresh = (): void => { setTick(count => count + 1) }
      if (retainedDraft === null) {
        void boardIterationStart(value.id, value.version, writerSession).then((result) => {
          if (!result.ok) { setMessage(result.error.message); return }
          refresh()
          openIterationChat()
        })
        return
      }
      void boardIterationResume(value.id, retainedDraft.baseVersion, writerSession).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        if (result.value.status === 'outdated') {
          setDifferences(result.value.differences)
          refresh()
          return
        }
        setDifferences([])
        refresh()
        openIterationChat()
      })
    }

    /** Leave the live attempt through the exit the user chose; the draft stays (W-97). */
    const leaveIteration = (reason: FaberLoomBoardIterationExit, then?: () => void): void => {
      if (value === undefined || attempt === undefined || attempt.iterationId === null) return
      const run = boardIterationPause(value.id, {
        iterationId: attempt.iterationId,
        generation: attempt.generation,
        actorSession: writerSession,
        reason,
      })
      void run.then((result) => {
        if (!result.ok) {
          if (attemptIsOver(result.error)) { endAttempt(iterationDraft, lockIsHeld(result.error)); return }
          setMessage(result.error.message)
          return
        }
        setExitMode(null)
        setCandidateChoice(null)
        setIterationDraft(null)
        draftText.current = null
        setResidue(null)
        setDifferences([])
        setTick(count => count + 1)
        then?.()
      })
    }

    /** The candidate choice that must ride along with the exit, when one is pending. */
    const candidatePayload = (): { candidate?: FaberLoomBoardIterationChoice } => {
      if (pending === null || candidateChoice === null) return {}
      return { candidate: { id: pending.id, hash: pending.hash, decision: candidateChoice } }
    }

    /** Apply the attempt: one new version, the chosen scope, and the lock released. */
    const applyIteration = (): void => {
      if (value === undefined || attempt === undefined || attempt.iterationId === null) return
      const run = boardIterationApply(value.id, {
        iterationId: attempt.iterationId,
        generation: attempt.generation,
        actorSession: writerSession,
        baseVersion: value.version,
        scope,
        ...candidatePayload(),
      })
      void run.then((result) => {
        if (!result.ok) {
          if (attemptIsOver(result.error)) { endAttempt(iterationDraft, lockIsHeld(result.error)); return }
          setMessage(result.error.message)
          return
        }
        setExitMode(null)
        setCandidateChoice(null)
        setIterationDraft(null)
        draftText.current = null
        setResidue(null)
        setDifferences([])
        setTick(count => count + 1)
        // The version is committed: a correction that could not be recorded is
        // reported on one line instead of failing or undoing the apply (W-34).
        if (result.value.correctionError !== null) {
          setMessage(`${t('mesa.correctionMissing')} ${result.value.correctionError}`)
        }
      })
    }

    /** Discard the attempt's work: the draft goes and the version does not change. */
    const discardIteration = (): void => {
      if (value === undefined || attempt === undefined || attempt.iterationId === null) return
      const run = boardIterationCancel(value.id, {
        iterationId: attempt.iterationId,
        generation: attempt.generation,
        actorSession: writerSession,
        ...candidatePayload(),
      })
      void run.then((result) => {
        if (!result.ok) {
          if (attemptIsOver(result.error)) { endAttempt(iterationDraft, lockIsHeld(result.error)); return }
          setMessage(result.error.message)
          return
        }
        setExitMode(null)
        setCandidateChoice(null)
        setIterationDraft(null)
        draftText.current = null
        setResidue(null)
        setDifferences([])
        setTick(count => count + 1)
      })
    }

    /**
     * Assign a space and follow the board's answer: a collision can close the
     * item this panel had open and keep a peer live, so the panel selects the
     * live item and reads the drafts the collision moved there (§2.3, W-98).
     * @param spaceId - the space the user chose.
     */
    const assignSpace = (spaceId: string): void => {
      if (value === undefined) return
      const itemId = value.id
      void boardAssignWorkspace(itemId, spaceId).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        if (result.value !== undefined && result.value.id !== itemId) setSelected(result.value.id)
        setTick(count => count + 1)
      })
    }

    /**
     * Open one stored document in a new tab. A URL is opened as it is; a storage
     * key is signed by the deployment's storage tool first, so the panel never
     * holds a credential or a bucket address of its own.
     * @param ref - document URL or storage key.
     */
    const openDocument = (ref: string | null): void => {
      if (ref === null || ref.length === 0) { setMessage(t('mesa.document.none')); return }
      if (/^https?:\/\//u.test(ref)) { window.open(ref, '_blank', 'noopener,noreferrer'); return }
      void boardArtifactUrl(ref).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        if (result.value === null) { setMessage(t('mesa.document.none')); return }
        window.open(result.value.url, '_blank', 'noopener,noreferrer')
      })
    }

    /** The storage key one evidence reference names, or null. */
    const storageKeyOf = (entry: string): string | null => {
      const match = /key\s+([\w./-]+)/iu.exec(entry)
      return match?.[1] ?? null
    }

    /** The first match of a code pattern in the item's own text, or null. */
    const codeOf = (pattern: RegExp): string | null => {
      if (value === undefined) return null
      const text = [value.title, value.summary, ...value.evidence].join(' ')
      return new RegExp(pattern.source, pattern.flags.replace('g', '')).exec(text)?.[0] ?? null
    }

    /**
     * The first iteration draft a collision moved to this item, which is the one
     * Compare and Recover act on (§2.3, W-98). An edit draft has no attempt, so
     * it is never this entry.
     * @returns the transferred iteration draft, or undefined when none moved here.
     */
    const transferredIteration = (): FaberLoomBoardTransferredDraft | undefined =>
      transferred.find(item => item.kind === 'iteration' && item.iterationId !== null)

    /**
     * Show what a draft the assignment moved here changed against the current
     * version, so the reader decides over that work before anything is applied
     * (§2.3, W-98). The draft is read, never resumed or applied by this button.
     */
    const compareTransferred = (): void => {
      if (value === undefined) return
      const entry = transferredIteration()
      if (entry === undefined) {
        setMessage(t('mesa.iteration.transferredEdit'))
        return
      }
      void boardIterationDraft(value.id, entry.iterationId ?? undefined).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        const draft = result.value.draft
        const rows = result.value.differences.length > 0
          ? result.value.differences
          : draft?.summary == null || draft.summary === value.summary
            ? []
            : [{ field: 'summary', draftValue: draft.summary, currentValue: value.summary }]
        if (rows.length === 0) { setMessage(t('mesa.iteration.transferredSame')); return }
        setDifferences(rows)
      })
    }

    /**
     * Recover the work a collision moved here as the live draft of a new attempt
     * (§2.3, W-98). The board links the draft and the attempt starts; it never
     * applies the work, so the panel still needs the normal Apply with a scope.
     * A draft written against an older version comes back with its differences
     * and the item is not written (W-68).
     */
    const recoverTransferred = (): void => {
      if (value === undefined) return
      const entry = transferredIteration()
      if (entry === undefined) {
        setMessage(t('mesa.iteration.transferredEdit'))
        return
      }
      void boardIterationRecover(value.id, entry.key, writerSession).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setTick(count => count + 1)
        if (result.value.status === 'outdated') {
          setDifferences(result.value.differences)
          return
        }
        setDifferences([])
        openIterationChat()
      })
    }

    const [instruction, setInstruction] = useState('')
    const [routing, setRouting] = useState(false)
    const routedFields = [...new Set(['summary', ...(value?.fieldOrigins ?? []).map(origin => origin.field)])]

    /**
     * Apply one deterministic field instruction without a model. The router
     * only owns instructions naming a declared field; anything else is left to
     * the agent (§9.7).
     */
    const applyInstruction = (): void => {
      if (value === undefined) return
      // The board owns the parser, so the detail and the iteration chat cannot
      // disagree about what an instruction means (§9.7).
      void boardRouteInstruction(value.id, instruction).then((routed) => {
        if (!routed.ok) { setMessage(routed.error.message); return }
        const changes = routed.value
        if (changes === null) { setMessage(t('mesa.router.unmatched')); return }
        const payload = Object.fromEntries(changes.map(change => [change.field, change.value]))
        return boardSaveEdits(value.id, {
          rowVersion: value.rowVersion,
          baseVersion: value.version,
          changes: payload,
        }).then((result) => {
          if (!result.ok) { setMessage(result.error.message); return }
          setInstruction('')
          setRouting(false)
          setTick(count => count + 1)
        })
      })
    }

    const save = (): void => {
      if (value === undefined || draft === null) return
      void boardSaveEdits(value.id, {
        rowVersion: value.rowVersion,
        baseVersion: value.version,
        changes: { summary: draft },
      }).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setTick(count => count + 1)
        // The version is committed: a correction that could not be recorded is
        // reported on one line instead of failing or undoing the edit (W-34).
        if (result.value.correctionError !== null) {
          setMessage(`${t('mesa.correctionMissing')} ${result.value.correctionError}`)
        }
      })
    }

    /**
     * Accept the version the open panel captured, or the live version when the
     * shortcut approves without a panel. Edits the panel already committed are
     * never sent twice (W-73, G9).
     */
    const approve = (fingerprint?: string | null): void => {
      const reviewed = fingerprint ?? approvalFingerprint
      if (value === undefined || restricted) return
      const held = acceptance !== null && acceptance.itemId === value.id ? acceptance : null
      const target = held ?? (value.artifactHash === null
        ? null
        : {
          itemId: value.id,
          version: value.version,
          hash: value.artifactHash,
          rowVersion: value.rowVersion,
          saved: false,
        })
      if (target === null) { setMessage(t('mesa.error')); return }
      if (!confirmedAll) return
      const acceptedConfirmations = pendingConfirmations.length === 0
        ? {}
        : { confirmations: pendingConfirmations.map(check => check.id) }
      if (executing) {
        // The acceptance names the effect and its destination. The board decides
        // whether that action type needs anything else; this panel adds nothing.
        if (execDestination.trim().length === 0) { setMessage(t('mesa.approveEffect.destinationRequired')); return }
        acceptExecution(value, target)
        resetApproval()
        return
      }
      const run = draftChanged && !target.saved
        ? boardApproveWithEdits(value.id, {
          rowVersion: target.rowVersion,
          baseVersion: target.version,
          artifactVersion: target.version,
          artifactHash: target.hash,
          changes: { summary: draft },
          ...acceptedConfirmations,
        })
        : boardApprove(value.id, {
          rowVersion: target.rowVersion,
          artifactVersion: target.version,
          artifactHash: target.hash,
          ...reviewed === null ? {} : { expectedFingerprint: reviewed },
          ...acceptedConfirmations,
        })
      apply(run)
      // The board settled the decision: a board view gets its row back (W-79).
      void run.then((result) => { if (result.ok) returnToOrigin(target.itemId) })
      resetApproval()
    }

    /**
     * Approve from the P13 frame in one gesture. A plain decision runs the same
     * approve path the dialog uses; pending confirmations or a delegated effect
     * still open the panel, because those need a choice before the write.
     */
    const approveFrame = (fingerprint?: string | null): void => {
      if (value === undefined || restricted) return
      if (value.artifactHash === null) { setMessage(t('mesa.error')); return }
      if (pendingConfirmations.length > 0 || executing) { openApprove(fingerprint ?? null); return }
      approve(fingerprint)
    }

    const discard = (): void => {
      if (value === undefined) return
      const itemId = value.id
      const run = boardDiscard(itemId, {
        rowVersion: value.rowVersion,
        reason: discardReason,
        ...discardReason === 'OTRA' ? { note: discardNote } : {},
      })
      apply(run)
      void run.then((result) => { if (result.ok) returnToOrigin(itemId) })
      setShowDiscard(false)
    }

    /**
     * Load the expediente proposals of the open item, so the owner sees the
     * exact revision before recording the per-operation authorization.
     */
    const loadMwtProposals = (): void => {
      if (value === undefined) return
      void mwtWrites(value.id).then((result) => { if (result.ok) setMwtProposals(result.value) })
        .catch(() => { /* the panel shows no proposal and the write stays refused */ })
    }

    /** Record the owner's authorization for one proposal revision. */
    const authorizeWrite = (proposalId: string): void => {
      setMessage(null)
      const scope = mwtScope.trim().length === 0 ? t('mwt.defaultScope') : mwtScope.trim()
      void mwtAuthorizeWrite(proposalId, scope)
        .then((result) => {
          if (!result.ok) { setMessage(result.error.message); return }
          setMessage(t('mwt.authorized'))
          loadMwtProposals()
        })
        .catch((cause: unknown) => { setMessage(String(cause)) })
    }

    // Opening the write action lists the proposals the owner may authorize.
    useEffect(() => {
      if (execAction === 'mwt.write') loadMwtProposals()
    }, [execAction, value?.id])

    /**
     * Accept the execution the confirmation panel describes, against the version
     * and hash the panel captured. The acceptance carries the signature that
     * covers its action type, so the audit names what allowed it (§10.1).
     * @param current - the detail whose id the command names.
     * @param target - the captured version, hash, and row version.
     */
    const acceptExecution = (current: FaberLoomBoardDetail, target: Acceptance): void => {
      const accepted = pendingConfirmations.length === 0
        ? {}
        : { confirmations: pendingConfirmations.map(check => check.id) }
      const run = boardApproveWithExecution(current.id, {
        expectedRowVersion: target.rowVersion,
        expectedArtifactVersion: target.version,
        expectedArtifactHash: target.hash,
        executionId,
        actionType: execAction,
        destination: execDestination.trim(),
        ...accepted,
      })
      apply(run)
      void run.then((result) => { if (result.ok) returnToOrigin(current.id) })
    }

    /**
     * Open the single confirmation panel and capture the version it names.
     * Pending edits are committed first when the panel also needs confirmations,
     * so the panel binds to the saved version instead of the one it replaces
     * (G9); a failed save reports the error and leaves the panel closed.
     */
    const openApprove = (fingerprint: string | null = null): void => {
      if (value === undefined || restricted) return
      if (value.artifactHash === null) { setMessage(t('mesa.error')); return }
      setApprovalFingerprint(fingerprint)
      setExecutionId(`exec-${writerSession}-${String(Date.now())}`)
      const open = (target: Acceptance): void => {
        setAcceptance(target)
        setShowApprove(true)
      }
      if (!draftChanged || pendingConfirmations.length === 0) {
        open({
          itemId: value.id,
          version: value.version,
          hash: value.artifactHash,
          rowVersion: value.rowVersion,
          saved: false,
        })
        return
      }
      void boardSaveEdits(value.id, {
        rowVersion: value.rowVersion,
        baseVersion: value.version,
        changes: { summary: draft },
      }).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        const saved = result.value.detail
        if (saved === null || saved.artifactHash === null) { setMessage(t('mesa.error')); return }
        open({
          itemId: saved.id,
          version: saved.version,
          hash: saved.artifactHash,
          rowVersion: saved.rowVersion,
          saved: true,
        })
        setTick(count => count + 1)
        // The version is committed: a correction that could not be recorded is
        // reported on one line instead of undoing the save (W-34).
        if (result.value.correctionError !== null) {
          setMessage(`${t('mesa.correctionMissing')} ${result.value.correctionError}`)
        }
      })
    }

    /** Revert the delegated execution: the reason and the button are two steps (§9.8). */
    const revertExecution = (): void => {
      if (value === undefined) return
      const itemId = value.id
      const run = boardEffectRevert(itemId, { expectedRowVersion: value.rowVersion, reason: revertReason })
      apply(run)
      // Reverting from a delegated item opened in Kanban returns there (W-79).
      void run.then((result) => { if (result.ok) returnToOrigin(itemId) })
      setShowRevert(false)
    }

    /** Record what the destination reported about a dispatched effect (W-21). */
    const reconcileExecution = (): void => {
      if (value === undefined) return
      apply(boardEffectReconcile(value.id, {
        expectedRowVersion: value.rowVersion,
        outcome: reconcileOutcome,
      }))
      setShowReconcile(false)
    }

    /**
     * Ask the destination what became of the effect (§9.8). The board settles
     * the answer it gets and returns the effect projection, so an unknown answer
     * records the attempt and leaves the item where it is, and the panel reports
     * what came back instead of choosing.
     */
    const probeDestination = (): void => {
      if (value === undefined) return
      const id = value.id
      const run = boardEffectProbe(id, { expectedRowVersion: value.rowVersion })
      void run.then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        if (result.value === null) return
        // `probe` is the board's declaration that an adapter could be asked, so
        // the answer below is the destination's, not a default.
        setProbeAnswer({ itemId: id, asked: result.value.probe, outcome: result.value.executionOutcome })
        setTick(count => count + 1)
      })
    }

    /** Open the panel that offers the three answers the destination could not give. */
    const openManualReconcile = (): void => {
      setReconcileOutcome('DESCONOCIDO')
      setShowReconcile(true)
    }

    /** Retry the failed execution with the identity it already holds (W-84). */
    const retryExecution = (): void => {
      if (value === undefined) return
      apply(boardEffectRetry(value.id, { expectedRowVersion: value.rowVersion }))
      setShowRetry(false)
    }

    /**
     * Close the item while its effect stays unconfirmed: the reason is
     * mandatory and the follow-up remains open (D-9, W-65). A pending candidate
     * becomes its own item, which this panel then opens (W-86).
     */
    const closeWithPendingReconciliation = (): void => {
      if (value === undefined || closeReason.trim().length === 0) return
      const run = boardEffectAdminClose(value.id, {
        expectedRowVersion: value.rowVersion,
        reason: closeReason.trim(),
      })
      void run.then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setShowClose(false)
        setCloseReason('')
        setSelected(result.value.createdId)
        setTick(count => count + 1)
      })
    }

    /** Close the innermost open control; false when none is open (§9.9). */
    const closeTopControl = (): boolean => {
      if (exitMode !== null) { setExitMode(null); return true }
      if (showRevert) { setShowRevert(false); return true }
      if (showReconcile) { setShowReconcile(false); return true }
      if (showRetry) { setShowRetry(false); return true }
      if (showClose) { setShowClose(false); return true }
      if (showApprove) { resetApproval(); return true }
      if (showDiscard) { setShowDiscard(false); return true }
      return false
    }

    // Opening an item moves focus into its card, so the decision shortcuts work
    // without a click and are scoped to the card from the first keystroke.
    useEffect(() => {
      if (view !== 'foco' || selected === null) return
      detailRef.current?.focus()
    }, [selected, view])

    useEffect(() => {
      const onKey = (event: KeyboardEvent): void => {
        if (value === undefined) return
        const target = event.target as HTMLElement | null
        const inField = target !== null && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
        const command = event.ctrlKey || event.metaKey
        // Escape closes the innermost control even when focus sits inside it;
        // that is the only shortcut that must reach a focused checkbox or field.
        if (event.key === 'Escape') {
          if (closeTopControl()) return
          if (inField) { (event.target as HTMLElement).blur(); return }
          setSelected(null)
          return
        }
        // Every other shortcut stays inert inside a field, modifiers included,
        // so typing a draft never leaves the item.
        if (inField) return
        // A dialog owns the decision while it is open: its own buttons and
        // Escape handle it, and no letter command can run behind it (§9.9).
        const dialogOpen = showApprove || showDiscard || showRevert || showReconcile
          || showRetry || showClose || exitMode !== null
        if (dialogOpen) return
        // The archived list is a recovery surface, not a card: its rows carry
        // no decision, so the card shortcuts stay off even with focus inside.
        if (view === 'archivados') return
        // Shortcuts are card commands: with focus outside the card they do nothing,
        // so typing in another panel or on the shell never decides an item.
        const card = cardRef.current
        const origin = event.target as Node | null
        const focused = document.activeElement
        const inside = (node: Node | null): boolean => node !== null && node instanceof Node && card !== null && card.contains(node)
        if (!inside(origin) && !inside(focused)) return
        // Another tab owns the attempt: its exits stay shut here, keyboard
        // included, so this tab can never finish or save work it does not hold.
        if (command && event.key === 'Enter') {
          event.preventDefault()
          if (otherTabHolds) return
          if (live) { setExitMode('apply'); setCandidateChoice(null) } else iterate()
          return
        }
        if (command && (event.key === 's' || event.key === 'S')) {
          event.preventDefault()
          if (otherTabHolds) return
          if (live) leaveIteration('guardar-y-salir')
          else save()
          return
        }
        if (live) {
          // The item is frozen while the attempt holds it: only its chat reopens.
          if (event.key === 'i' || event.key === 'I') iterate()
          return
        }
        if (event.key === 'ArrowRight') { event.preventDefault(); next(); return }
        // E15 decision keys: Revertir inside a delegated window, Reintentar
        // after a failed effect, Conciliar while the outcome is unknown. Each
        // opens its panel and none executes by itself (§9.9).
        if (delegated) {
          if (event.key === 'v' || event.key === 'V') {
            event.preventDefault()
            if (windowOpen) setShowRevert(true)
            return
          }
        }
        if (outcomeFailed && (event.key === 'r' || event.key === 'R')) {
          event.preventDefault()
          setShowRetry(true)
          return
        }
        if (outcomeUnknown) {
          if (event.key === 'c' || event.key === 'C') {
            event.preventDefault()
            // Conciliar asks the destination when the board's adapter can be
            // asked, and only otherwise asks the operator for the answer (§9.8).
            if (probeAvailable) probeDestination()
            else openManualReconcile()
            return
          }
          // The effect may already exist: correct and discard stay shut so the
          // follow-up is never lost (W-76).
          if (event.key === 'd' || event.key === 'D' || event.key === 'g' || event.key === 'G') {
            event.preventDefault()
            return
          }
        }
        if (event.key === 'a' || event.key === 'A') {
          // Approving directly is only right when no edit waits and nothing
          // needs confirming; with either, A opens the panel like the button
          // does, so no external effect starts from a shortcut alone (W-73).
          if (pending !== null || value.stale || pendingConfirmations.length > 0 || draftChanged) {
            openApprove()
            return
          }
          if (blockedReason !== null) { setMessage(blockedReason); return }
          approve()
          return
        }
        if (event.key === 'g' || event.key === 'G') { event.preventDefault(); save(); return }
        if (event.key === 'e' || event.key === 'E') { event.preventDefault(); editRef.current?.focus(); return }
        if (event.key === 's' || event.key === 'S') { event.preventDefault(); severityRef.current?.focus(); return }
        if (event.key === 'd' || event.key === 'D') { event.preventDefault(); setShowDiscard(true); return }
        if (event.key === 'i' || event.key === 'I') { iterate(); return }
        if (event.key === 'v' || event.key === 'V') { event.preventDefault(); showView(view === 'lista' ? 'prioridad' : 'lista'); return }
        if (event.key === 'r' || event.key === 'R') {
          event.preventDefault()
          if (!value.stale) { setMessage(t('mesa.notStale')); return }
          apply(boardRevalidate(value.id, true))
          return
        }
        if (event.key === 'c' || event.key === 'C') { event.preventDefault(); setSelected(null); return }
      }
      window.addEventListener('keydown', onKey)
      return () => { window.removeEventListener('keydown', onKey) }
    })

    /**
     * Create what the open entry names. The manual entry keeps the ref minted
     * when the form opened, so the board's idempotent entry resolves a repeated
     * submit to the one task; a Space is created with `inheritContext: false`.
     * @param input - the target, the origin and the title the form sent.
     * @returns what the write created, for the form's result line.
     */
    const createFromEntry = async (input: CreateEntryInput): Promise<CreateEntryResult> => {
      setMessage(null)
      if (input.target === 'space') {
        createSpace(input.title, null, null, false)
        return { created: true, id: null }
      }
      const result = await openTaskEntry({
        kind: 'scratch',
        title: input.title,
        ...entryRef === null ? {} : { ref: entryRef },
        ...input.spaceId === null ? {} : { spaceId: input.spaceId },
      })
      if (!result.ok) throw new Error(result.error.message)
      setSelected(result.value.id)
      setTick(count => count + 1)
      return { created: true, id: result.value.id }
    }

    // Every view is named by the brief; the two whose work belongs to W3.6 say
    // so in place instead of drawing a screen nobody can use yet.
    const viewOptions: readonly MesaViewOption[] = MESA_VIEWS.map(id => ({
      id,
      label: t(MESA_VIEW_LABELS[id]),
      ...MESA_VIEW_HINTS[id] === undefined ? {} : { hint: t(MESA_VIEW_HINTS[id]) },
    }))
    /** One tag per filter in force, so removing one is a single gesture. */
    const filterTags = mesaFilterIds(viewState).map((id) => {
      const label = id === 'space' ? spaceName(spaceFilter)
        : id === 'account' ? accountFilter
          : id === 'unclassified' ? t('mesa.unclassified')
            : id === 'overdue' ? t('mesa.scope.overdue')
              : t(severityKey(severityFilter))
      return { id, label, removeLabel: t('mesa.view.remove', { filter: label }) }
    })

    const tabs = (
      <span className={styles.tools}>
        <MesaViewControl
          label={t('mesa.view.button', { view: t(MESA_VIEW_LABELS[view]) })}
          view={view}
          options={viewOptions}
          onView={(next) => {
            originView.current = null
            showView(next)
          }}
          includeResolved={includeResolved}
          includeLabel={t('mesa.view.includeResolved')}
          onIncludeResolved={(value) => { setViewState(state => ({ ...state, includeResolved: value })) }}
          groupLabel={t('mesa.view.group')}
          filtersLabel={t('mesa.view.filters')}
          fields={view === 'archivados' ? [] : [
            {
              id: 'space',
              label: t('mesa.space'),
              value: spaceFilter,
              options: [
                { value: '', label: t('mesa.allSpaces') },
                ...spaceOptions.map(space => ({
                  value: space.id,
                  label: `${'\u00a0\u00a0'.repeat(space.depth)}${space.title}`,
                })),
              ],
              onChange: (value) => { setFilter('space', value) },
            },
            {
              id: 'account',
              label: t('mesa.account'),
              value: accountFilter,
              options: [
                { value: '', label: t('mesa.filter.accountAll') },
                ...accountOptions.map(account => ({ value: account, label: account })),
              ],
              onChange: (value) => { setFilter('account', value) },
            },
            {
              id: 'severity',
              label: t('mesa.severity'),
              value: severityFilter,
              options: [
                { value: '', label: t('mesa.allSeverities') },
                ...SEVERITIES.map(severity => ({ value: severity, label: t(severityKey(severity)) })),
              ],
              onChange: (value) => { setFilter('severity', value) },
            },
          ]}
        />
        <MesaFilterTags
          tags={filterTags}
          onRemove={(id) => {
            setViewState(state => clearMesaFilter(state, id))
            cardFocusPending.current = true
          }}
        />
        <button
          className={mineOnly ? styles.primary : styles.secondary}
          type="button"
          aria-pressed={mineOnly}
          onClick={() => { setMineOnly(value => !value) }}
        >
          {t('mesa.onlyMine')}
        </button>
        <button className={styles.secondary} type="button" onClick={() => { setEntryRef(randomUUID()); setEntryOpen(true) }}>{t('task.new')}</button>
        {entryOpen ? (
          <CreateEntry
            t={t}
            data={{
              origin: null,
              spaces: (overview?.spaces ?? []).map(space => ({ id: space.id, title: space.title })),
              title: '',
              dueGap: true,
              needs: null,
              blocked: null,
              spaceId: null,
            }}
            actions={{
              create: createFromEntry,
              close: () => { setEntryOpen(false); setEntryRef(null) },
            }}
          />
        ) : null}
      </span>
    )

    // The scope bar replaces a bare count: it says what the queue is made of
    // and how much a filter is hiding, which is what decides whether to clear it.
    const scopeBar = (
      <div className={styles.mesaScope}>
        <span>{`${t('mesa.column.tu')}: ${String(visible.filter(row => row.column === 'TU_CRITERIO').length)}`}</span>
        <button
          type="button"
          className={clsx(styles.mesaScopeChip, unclassified && styles.mesaScopeChipOn)}
          aria-pressed={unclassified}
          onClick={() => {
            setViewState(state => ({ ...state, unclassified: !state.unclassified }))
            cardFocusPending.current = true
          }}
        >{`${t('mesa.unclassified')}: ${String(unclassifiedCount)}`}</button>
        {unclassifiedCount === 0 ? null : (
          <button className={styles.secondary} type="button" onClick={classifyPending} disabled={classifying}>
            {t('mesa.classify.pending')}
          </button>
        )}
        <button
          type="button"
          className={clsx(styles.mesaScopeChip, criticalCount > 0 && styles.mesaScopeAlert)}
          aria-pressed={severityFilter === 'CRITICAL'}
          onClick={() => {
            setViewState(state => ({ ...state, severity: state.severity === 'CRITICAL' ? '' : 'CRITICAL' }))
            cardFocusPending.current = true
          }}
        >{`${t('mesa.scope.critical')}: ${String(criticalCount)}`}</button>
        {overdueCount === 0 ? null : (
          <button
            type="button"
            className={clsx(styles.mesaScopeChip, styles.mesaScopeAlert)}
            aria-pressed={overdue}
            onClick={() => {
              setViewState(state => ({ ...state, overdue: !state.overdue }))
              cardFocusPending.current = true
            }}
          >{`${t('mesa.scope.overdue')}: ${String(overdueCount)}`}</button>
        )}
        {outsideCount === 0 ? null : <span>{`${t('mesa.scope.outside')}: ${String(outsideCount)}`}</span>}
        {outsideUnclassified === 0 ? null : (
          <span className={styles.mesaScopeAlert}>{`${t('mesa.scope.outsideUnclassified')}: ${String(outsideUnclassified)}`}</span>
        )}
        {outsideNoSpace === 0 ? null : <span>{`${t('mesa.scope.outsideNoSpace')}: ${String(outsideNoSpace)}`}</span>}
        {outsideCritical === 0 ? null : (
          <span className={styles.mesaScopeAlert}>{`${t('mesa.scope.outsideCritical')}: ${String(outsideCritical)}`}</span>
        )}
      </div>
    )

    // Any open layer owns focus, not only the approval dialog: an intent that
    // resolves late must never move focus behind a discard, retry, reminder or
    // batch panel.
    const layerOpen = showApprove || showDiscard || showRevert || showReconcile || showRetry || showClose
      || exitMode !== null || reminder !== null || spaceLess !== null || visitList !== null || entryOpen

    // Card-menu focus intents and the filter's focus return (CA-27, F06, B11).
    useEffect(() => {
      if (focusIntent === null) return
      // Only the case screen may consume an intent: leaving it, or opening a
      // dialog, cancels the request so a late read never steals focus elsewhere.
      if (view !== 'foco' || layerOpen) { setFocusIntent(null); return }
      const host = detailRef.current
      // The decision block exists only once the projection answered. Waiting
      // keeps the gesture's destination instead of dropping it on a slow read.
      if (host === null || (focusIntent === 'decide' && caseRead.kind !== 'ready')) return
      const target = focusIntent === 'priority'
        ? host.querySelector<HTMLElement>(`[aria-label="${t('mesa.priority.open')}"]`)
        : focusIntent === 'decide'
          ? host.querySelector<HTMLElement>('[data-case-decide]')
          : focusIntent === 'case'
            ? host
            : agentFieldRef.current
      ;(target ?? host).focus()
      setFocusIntent(null)
    }, [focusIntent, value?.id, view, caseRead.kind, layerOpen, caseFrameOpen])

    useEffect(() => {
      if (!cardFocusPending.current) return
      cardFocusPending.current = false
      const host = cardRef.current
      const target = host === null
        ? null
        : host.querySelector<HTMLElement>('[aria-current="true"], [aria-selected="true"]')
          ?? (host.hasAttribute('data-card-focus') ? host : host.querySelector<HTMLElement>('button'))
      target?.focus()
    })

    /**
     * Read one card's flat reassign menu so its "⋯" can carry the rows in the
     * same popover. The read is kept per row version: reopening the menu on the
     * same version reuses it, and the next version reads again.
     * @param row - the queue card whose menu opened.
     */
    const loadReassignMenu = (row: FaberLoomBoardRow): void => {
      const known = reassignMenus[row.id]
      if (known !== undefined && known.version === row.rowVersion) return
      void boardReassignMenu(row.id).then((result) => {
        if (!result.ok) return
        const menu = result.value
        setReassignMenus(state => ({ ...state, [row.id]: { version: row.rowVersion, menu } }))
      })
    }

    /**
     * Reassign one task's agent through the two-gesture menu. One change per row
     * version: a repeated gesture, or a different agent on the version the person
     * already changed, records nothing and never starts a second write. The
     * agent definition is untouched; only this item's assignee moves.
     * @param row - the queue card the gesture came from.
     * @param agentId - the catalog agent the person chose.
     */
    const reassignAgent = (row: FaberLoomBoardRow, agentId: string): void => {
      if (!reassignGate.current.claim(row.id, row.rowVersion)) return
      void boardReassignTaskAgent(row.id, agentId, row.rowVersion).then((result) => {
        if (!result.ok) {
          // Nothing was recorded, so the same version may be tried again.
          reassignGate.current.release(row.id, row.rowVersion)
          setMessage(result.error.message)
          return
        }
        setMessage(t('mesa.reassign.done'))
        // The row version moved; the next open reads the menu for the new one.
        setReassignMenus(state => Object.fromEntries(
          Object.entries(state).filter(([key]) => key !== row.id),
        ))
        setTick(count => count + 1)
      })
    }

    /**
     * Follow one notice action. A banner only moves the reader to the panel that
     * holds the object: nothing here sends, approves, or executes, and the case
     * surface is the Mesa, where Decidir lives. The space-less notice opens the
     * confirmation list with the rows the board returned; the strip re-reads
     * afterwards, so a state the move resolved leaves it.
     * @param route - the surface the chosen action named.
     */
    const followNotice = (route: NoticeRoute): void => {
      if (route.surface === 'routine') openSurface?.('routines')
      else if (route.surface === 'space') openSurface?.('spaces')
      else if (route.surface === 'connection') openSurface?.('connections')
      else openSurface?.('board')
      setTick(count => count + 1)
    }

    /**
     * Open the reminder sheet for one card (F05). The detail read supplies the
     * stored reminder and its confirmation; an item the reader cannot open
     * shows its reason instead of a sheet with invented state.
     * @param row - the queue card the menu belongs to.
     * @param preset - the row the menu already chose.
     */
    const openReminder = (row: FaberLoomBoardRow, preset: ReminderPreset): void => {
      setMessage(null)
      // The preset resolves against the instant the person chose it, not the
      // instant the detail read answers: a click at 23:59 must keep its day.
      const chosenAt = new Date()
      void boardDetail(row.id).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        if (result.value === undefined) { setMessage(t('mesa.empty')); return }
        setReminder(reminderDataOf(result.value, preset, chosenAt))
      })
    }

    /**
     * Read the orders without a Space and the Spaces the reader may assign
     * (F18). The list opens with the rows the board returned and nothing else.
     */
    const openSpaceLess = (): void => {
      setMessage(null)
      void boardSpaceLessRows().then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setSpaceLess(result.value)
      })
    }

    /**
     * The card menu of one queue row: the rows V3_01 names that this build can
     * run, with the flat reassign group once this item's read is known (B11).
     * A capability that is not in this build is not advertised.
     * @param row - the queue card the menu belongs to.
     * @returns rows, groups and dividers in render order.
     */
    const cardMenuEntries = (row: FaberLoomBoardRow): readonly SurfaceMenuEntry[] => {
      const known = reassignMenus[row.id]
      return cardMenuEntriesOf(t, row.routineId, {
        openPriority: () => { openCase(row.id, 'priority') },
        openAgent: () => { openCase(row.id, 'agent') },
        archive: () => {
          void deleteBoardItem(row.id).then((result) => {
            if (!result.ok) { setMessage(result.error.message); return }
            setMessage(t('mesa.card.archived'))
            setTick(count => count + 1)
          }).catch((cause: unknown) => { setMessage(String(cause)) })
        },
        pauseRoutine: (routineId) => { setRoutineActive(routineId, false) },
        remind: (preset) => { openReminder(row, preset) },
        toRoutine: () => {
          createRoutine(row.title, row.spaceId, `tablero:${row.id}`)
          openSurface?.('routines')
        },
      }, known === undefined ? undefined : {
        menu: known.menu,
        choose: (agentId) => { reassignAgent(row, agentId) },
      })
    }

    /**
     * One queue rail over a set of rows, so the priority views and the
     * space-grouped view share the card, the block size and the menu.
     */
    const unscoredIds = new Set(overview?.unscored ?? [])
    const queueFor = (rowsInView: readonly FaberLoomBoardRow[], heading: string) => (
      <div className={styles.mesaRail}>
        <MesaOrderNotice
          complete={overview?.orderComplete}
          unscored={rowsInView.filter(row => unscoredIds.has(row.id)).length}
          label={t('mesa.order.incomplete')}
        />
        <MesaQueue
          rows={rowsInView}
          limit={railLimit}
          selectedId={selected}
          label={heading}
          headLabel={heading}
          countLabel={String(rowsInView.length)}
          moreLabel={t('mesa.showMore')}
          onMore={() => { setRailLimit(limit => limit + RAIL_LIMIT) }}
          onSelect={(row) => { openCase(row.id) }}
          keyOf={row => row.id}
          body={row => (
            <>
              <span className={styles.mesaCardMeta}>
                <span className={styles.mesaSpaceName}>{spaceName(row.spaceId)}</span>
                <span className={styles.mesaSeverity} data-severity={row.severity ?? 'none'}>{t(severityKey(row.severity))}</span>
                {row.state === 'SUSPENDIDO'
                  ? <span className={styles.mesaSeverity} data-severity="CRITICAL">{t('mesa.suspended')}</span>
                  : null}
                <span>{kickerOf(row.origin, row.accountRef, null, row.ownerId)}</span>
              </span>
              <span className={styles.mesaQueueTitle}>{row.title}</span>
              {row.priority?.reason === null || row.priority?.reason === undefined
                ? null
                : <span className={styles.mesaCardWhy}>{row.priority.reason}</span>}
            </>
          )}
          menu={row => (
            <SurfaceMenu
              label={t('mesa.card.more')}
              entries={cardMenuEntries(row)}
              sheetTitle={row.title}
              onOpenChange={(open) => { if (open) loadReassignMenu(row) }}
            />
          )}
          action={row => {
            const verb = caseVerbOf(`${row.title} ${row.priority?.reason ?? ''}`)
            return (
              <button
                className={styles.primary}
                type="button"
                data-verb={verb}
                onClick={() => { openCase(row.id, 'decide') }}
              >
                {t(CASE_VERB_KEYS[verb])}
              </button>
            )
          }}
        />
      </div>
    )

    const queue = queueFor(visible, t('mesa.queue'))

    // Por espacio: one rail per Space, in the same priority order inside it.
    const spaceGroups = (() => {
      const groups = new Map<string, FaberLoomBoardRow[]>()
      for (const row of visible) {
        const key = row.spaceId ?? ''
        const bucket = groups.get(key)
        if (bucket === undefined) groups.set(key, [row])
        else bucket.push(row)
      }
      return [...groups.entries()]
    })()
    // One notice is visible; the rest fold behind a counter (spec E4).
    const notices: { title: string; body?: string; action?: ReactNode }[] = []
    // Another tab holds the attempt: the item is read here, the draft area stays
    // closed, and this tab offers no exit. One notice says why (§9.7.1).
    if (otherTabHolds) {
      notices.push({ title: t('mesa.iteration.otherTab'), body: t('mesa.iteration.otherTabText') })
    } else {
      if (pending !== null) {
        // During an attempt the choice belongs to Aplicar or Descartar, which
        // resolve the candidate and the attempt in one command; a standalone
        // adoption would move the version out from under the attempt.
        notices.push({
          title: t('mesa.candidate'),
          ...live ? { body: t('mesa.iteration.candidateInAttempt') } : {},
          ...live ? {} : {
            action: (
              <span className={styles.tools}>
                <button className={styles.primary} type="button" onClick={() => { apply(boardResolveCandidate(value?.id ?? '', pending.id, pending.hash, 'adopt')) }}>{t('mesa.adopt')}</button>
                <button className={styles.secondary} type="button" onClick={() => { apply(boardResolveCandidate(value?.id ?? '', pending.id, pending.hash, 'keep')) }}>{t('mesa.keep')}</button>
              </span>
            ),
          },
        })
      }
      if (retainedDraft !== null) {
        notices.push({
          title: t('mesa.iterationDraft'),
          body: t('mesa.iterationDraftText'),
          // Resuming stays shut while a candidate waits: the choice is applied
          // first, then the notices recalculate and the draft can be resumed
          // (W-91). The title says why instead of leaving a dead button.
          action: (
            <button
              className={styles.secondary}
              type="button"
              disabled={pending !== null}
              title={pending === null ? undefined : t('mesa.blocked.candidate')}
              onClick={iterate}
            >
              {t('mesa.iterationOpen')}
            </button>
          ),
        })
      }
      // Work a collision moved here from the item it closed is offered for
      // review or recovery, never applied by itself (§2.3, W-98). One notice
      // covers every transferred draft; the rest of the notices fold behind the
      // counter (E4). Recovering starts an attempt, so a live attempt leaves only
      // the comparison.
      if (transferred.length > 0) {
        notices.push({
          title: t('mesa.iteration.diffTitle'),
          body: t('mesa.iteration.transferredText'),
          action: (
            <span className={styles.tools}>
              {live ? null : (
                <button className={styles.primary} type="button" onClick={recoverTransferred}>
                  {t('mesa.iteration.transferredRecover')}
                </button>
              )}
              <button className={styles.secondary} type="button" onClick={compareTransferred}>
                {t('mesa.iteration.transferredReview')}
              </button>
            </span>
          ),
        })
      }
      if (foreignDraft) {
        notices.push({
          title: t('mesa.foreignDraft'),
          body: t('mesa.foreignDraftText'),
          action: (
            <button className={styles.secondary} type="button" onClick={() => { apply(boardTakeDraft(value.id, writerSession)) }}>{t('mesa.takeControl')}</button>
          ),
        })
      }
      if (value !== undefined && value.stale) {
        notices.push({
          title: value.staleReason === 'APPROVAL_UNVERIFIED'
            ? t('mesa.approvalUnverified')
            : value.staleReason ?? t('mesa.stale'),
        })
      }
    }

    const noticeBlock = notices.length === 0 ? null : (
      <div className={styles.mesaNotice} role="status">
        <div className={styles.mesaNoticeHead}>
          <strong>{notices[0]?.title}</strong>
          {notices[0]?.body === undefined ? null : <span>{notices[0].body}</span>}
        </div>
        {notices[0]?.action}
        {notices.length === 1 ? null : (
          <details className={styles.mesaCollapse}>
            <summary>{`${String(notices.length - 1)} ${notices.length === 2 ? t('mesa.moreNotices') : t('mesa.moreNoticesPlural')}`}</summary>
            <div className={styles.mesaCollapseBody}>
              {notices.slice(1).map((notice, index) => (
                <div key={`${notice.title}-${String(index)}`}>
                  <strong>{notice.title}</strong>
                  {notice.body === undefined ? null : <p className={styles.mesaHintLine}>{notice.body}</p>}
                  {notice.action}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    )

    // A late confirmation raises one visible alert and never reopens its item
    // (W-85). The newest is shown; the rest fold behind a counter.
    const alertRows = alerts.kind === 'ready' ? alerts.value : []
    const alertLine = (alert: FaberLoomBoardEffectAlertRow): string =>
      t(alert.kind === 'LATE_CONFIRMATION' ? 'mesa.effect.alert.late' : 'mesa.effect.alert.orphan')
        .replace('{item}', alert.itemTitle ?? alert.itemId)
    const alertText = (alert: FaberLoomBoardEffectAlertRow): string =>
      t(alert.kind === 'LATE_CONFIRMATION' ? 'mesa.effect.alert.lateText' : 'mesa.effect.alert.orphanText')
    const alertBlock = alertRows.length === 0 ? null : (
      <div className={styles.mesaNotice} role="status">
        <div className={styles.mesaNoticeHead}>
          <strong>{alertLine(alertRows[0] as FaberLoomBoardEffectAlertRow)}</strong>
          <span>{alertText(alertRows[0] as FaberLoomBoardEffectAlertRow)}</span>
        </div>
        {alertRows.length === 1 ? null : (
          <details className={styles.mesaCollapse}>
            <summary>{`${String(alertRows.length - 1)} ${t('mesa.effect.alert.more')}`}</summary>
            <div className={styles.mesaCollapseBody}>
              {alertRows.slice(1).map(alert => (
                <p className={styles.mesaHintLine} key={`${alert.itemId}-${alert.updatedAt}`}>
                  {`${alertLine(alert)} · ${alertText(alert)}`}
                </p>
              ))}
            </div>
          </details>
        )}
      </div>
    )

    /**
     * Follow one frame destination. A Space opens its conversation area, mail and
     * routines open their panel; a revision, an item, or an address with no
     * product surface opens the item's full detail, where the origin, revisions,
     * and evidence live today.
     * @param id - the chip or chain row the reader opened.
     */
    const openCaseDestination = (id: string): void => {
      const row = projection === undefined
        ? undefined
        : [...projection.header.chips, ...projection.header.chain].find(candidate => candidate.id === id)
      const destination = row?.destination ?? null
      if (destination === null) { setCaseFrameOpen(false); return }
      if (destination.kind === 'space') { goToWorkspace(destination.ref); return }
      if (destination.kind === 'mail') { openEmail?.(); return }
      if (destination.kind === 'routine') { openSurface?.('routines'); return }
      setCaseFrameOpen(false)
    }

    /**
     * Every frame command reaches a real product surface: sources, the full
     * piece, certainty reasons, and the decision detail open the item's detail
     * zones, and the one filled control is the existing approve path.
     */
    const caseActions: CaseP13Actions = {
      onOpenChip: openCaseDestination,
      onOpenChain: openCaseDestination,
      onOpenSource: () => { setCaseFrameOpen(false) },
      onOpenFull: () => { setCaseFrameOpen(false) },
      onAskChanges: () => { setCaseFocus(true); setCaseFrameOpen(false) },
      onEditPiece: () => { setCaseFocus(true); setCaseFrameOpen(false) },
      onRemovePiece: () => { setCaseFrameOpen(false) },
      onOpenCertainty: () => { setCaseFrameOpen(false) },
      onTuneCertainty: (value, reason) => {
        if (selected === null) return
        void adjustCaseCertainty(selected, value, reason).then((result) => {
          if (result.ok) {
            setTick(count => count + 1)
            setMessage(null)
          } else {
            setMessage(result.error.message)
          }
        })
      },
      onClearCertainty: () => {
        if (selected === null) return
        void clearCaseCertainty(selected).then((result) => {
          if (result.ok) {
            setTick(count => count + 1)
            setMessage(null)
          } else {
            setMessage(result.error.message)
          }
        })
      },
      onOpenDecisionDetail: () => { setCaseFrameOpen(false) },
      onIterate: () => { openCaseChat() },
      onApprove: (fingerprint) => { approveFrame(fingerprint) },
    }

    const approveDialog = showApprove ? createPortal((
      <div className={styles.mesaOverlay} role="presentation">
        <section
          className={`${styles.mesaNotice} ${styles.mesaDialog}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mesa-approve-title"
          tabIndex={-1}
          ref={approvePanelRef}
          onKeyDown={trapDialogTab}
        >
          <strong id="mesa-approve-title">
            {executing ? t('mesa.approveEffect.title') : t('mesa.confirmApprove')}
          </strong>
          <span>{executing ? t('mesa.approveEffect.text') : t('mesa.approvePanel')}</span>
          <Field label={t('mesa.effect.action')}>
            <select
              value={execAction}
              aria-label={t('mesa.effect.action')}
              onChange={(event) => { setExecAction(event.target.value) }}
            >
              <option value="">{t('mesa.approveEffect.none')}</option>
              {actionTypes.map(actionType => (
                <option key={actionType} value={actionType}>{actionLabel(actionType)}</option>
              ))}
            </select>
          </Field>
          {execAction === 'mwt.write' ? (
            <div className={styles.steps}>
              <Field label={t('mwt.scope')} hint={t('mwt.scopeHint')}>
                <input type="text" value={mwtScope}
                  onChange={(event) => { setMwtScope(event.target.value) }} />
              </Field>
              {mwtProposals.length === 0
                ? <p className={styles.hint}>{t('mwt.noProposal')}</p>
                : mwtProposals.map(proposal => (
                  <div key={proposal.id} className={styles.mesaHintLine}>
                    <span>{`${proposal.target.label} · ${proposal.status} · ${String(proposal.fields.length)} ${t('mwt.fields')} · ${proposal.ambiguities.length === 0 ? t('mwt.ready') : proposal.ambiguities.join(', ')}`}</span>
                    {proposal.status === 'proposed' && proposal.ambiguities.length === 0 ? (
                      <button className={styles.secondary} type="button"
                        onClick={() => { authorizeWrite(proposal.id) }}>{t('mwt.authorize')}</button>
                    ) : null}
                  </div>
                ))}
            </div>
          ) : null}
          {executing ? (
            <>
              <Field label={t('mesa.approveEffect.destination')}>
                <input
                  type="text"
                  aria-label={t('mesa.approveEffect.destination')}
                  value={execDestination}
                  onChange={(event) => { setExecDestination(event.target.value) }}
                />
              </Field>
              <dl className={styles.mesaFacts}>
                <div>
                  <dt>{t('mesa.approveEffect.amount')}</dt>
                  <dd>
                    {restricted || value === undefined || value.valueUsd === null
                      ? t('mesa.approveEffect.restricted')
                      : `${money.format(value.valueUsd)} ${t('mesa.usd')}`}
                  </dd>
                </div>
              </dl>
              {windowMsOf(execAction) === null ? null : (
                <p className={styles.mesaHintLine}>
                  {t('mesa.approveEffect.window')
                    .replace('{minutes}', String(Math.round((windowMsOf(execAction) ?? 0) / 60_000)))}
                </p>
              )}
            </>
          ) : null}
          {pendingConfirmations.length === 0 ? null : (
            <fieldset className={styles.mesaConfirmations}>
              <legend>{t('mesa.checks.confirmTitle')}</legend>
              {pendingConfirmations.map(check => (
                <label className={styles.mesaConfirmation} key={check.id}>
                  <input
                    type="checkbox"
                    checked={confirmations.includes(check.id)}
                    onChange={(event) => {
                      setConfirmations(current => event.target.checked
                        ? [...current, check.id]
                        : current.filter(id => id !== check.id))
                    }}
                  />
                  <span>{`${checkName(t, check.id)}: ${t(checkStatusKey(check.status))}`}</span>
                </label>
              ))}
            </fieldset>
          )}
          <span className={styles.tools}>
            <button
              className={styles.primary}
              type="button"
              disabled={!confirmedAll || (executing && execDestination.trim().length === 0)}
              onClick={() => { approve() }}
            >
              {executing ? t('mesa.approveEffect.confirm') : t('action.confirm')}
            </button>
            <button className={styles.ghost} type="button" onClick={resetApproval}>{t('action.cancel')}</button>
          </span>
        </section>
      </div>
    ), document.body) : null

    const detailBody = detail.kind === 'loading'
      ? <StateBlock kind="loading" title={t('state.loading')} />
      : detail.kind === 'error'
        ? (
          <div>
            <StateBlock kind="error" title={t('state.error')} text={detail.message} />
            <button className={styles.secondary} type="button" onClick={() => { setTick(count => count + 1) }}>
              {t('action.retry')}
            </button>
          </div>
        )
        : value === undefined
          ? <StateBlock kind="empty" title={t('mesa.empty')} text={rows.length === 0 ? t('mesa.emptyHint') : t('mesa.noSelection')} />
          : (
            <article className={styles.mesaMain} ref={detailRef} tabIndex={-1}>
              {caseFrame === null ? null : (
                <button className={styles.secondary} type="button" onClick={() => { setCaseFrameOpen(true) }}>
                  {t('case.detail.back')}
                </button>
              )}
              {noticeBlock}
              <header className={styles.mesaIdentity} data-zone="1">
                <div className={styles.mesaKicker}>
                  <span>{value.proposal === null ? (value.artifactType.length === 0 ? t('mesa.detail.draft') : value.artifactType) : t('mesa.proposal.title')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{value.accountRef ?? t('mesa.noAccount')}</span>
                  <span aria-hidden="true">·</span>
                  <span data-verb={caseVerb}>{t(CASE_VERB_KEYS[caseVerb])}</span>
                </div>
                <h2 className={styles.mesaTitle}>{value.title}</h2>
                <div className={styles.mesaMeta}>
                  {value.column === 'TU_CRITERIO' ? null : <span>{t(columnKey(value.column))}</span>}
                  <span>{value.dueAt === null ? t('mesa.noDue') : dayOf(value.dueAt)}</span>
                  {restricted || value.valueUsd === null ? null : <span>{`${money.format(value.valueUsd)} ${t('mesa.usd')}`}</span>}
                  <span>{`${t('mesa.autonomy')}: ${t(autonomyKey(value.autonomyLevel))}`}</span>
                </div>
                <div className={styles.mesaProperties}>
                  <label className={styles.mesaProperty}>
                    <span className={styles.mesaPropertyLabel}>
                      {t('mesa.severity')}
                      {value.severitySource === null ? null : (
                        <span className={styles.mesaHintLine}>{t(severitySourceKey(value.severitySource))}</span>
                      )}
                    </span>
                    <select
                      ref={severityRef}
                      value={value.severity ?? ''}
                      data-severity={value.severity ?? 'none'}
                      disabled={!editable}
                      aria-label={t('mesa.severity')}
                      onChange={(event) => {
                        if (event.target.value.length === 0) return
                        apply(boardSetSeverity(value.id, event.target.value, value.rowVersion))
                      }}
                    >
                      <option value="">{t('mesa.unclassified')}</option>
                      {SEVERITIES.map(severity => <option key={severity} value={severity}>{t(severityKey(severity))}</option>)}
                    </select>
                  </label>
                  <label className={styles.mesaProperty}>
                    <span>{t('mesa.agent')}</span>
                    <select
                      ref={agentFieldRef}
                      value={value.assigneeId ?? ''}
                      disabled={!editable}
                      aria-label={t('mesa.agent')}
                      onChange={(event) => {
                        const agentId = event.target.value.length === 0 ? null : event.target.value
                        apply(boardAssignAgent(value.id, agentId, value.rowVersion, assignRemember))
                      }}
                    >
                      <option value="">{t('mesa.agent.none')}</option>
                      {(overview?.agents ?? []).map(agent => (
                        <option key={agent.id} value={agent.id}>{agent.name}</option>
                      ))}
                    </select>
                    {value.assignment?.status === 'assigned' && value.assignment.matches.some(match => match.origin !== null) && (
                      <span
                        className={styles.mesaHintLine}
                        title={value.assignment.matches.flatMap(match => match.origin === null ? [] : [`${match.origin.by} · ${match.origin.at}`]).join(' · ')}
                      >
                        {t('mesa.assignedByRule')}
                      </span>
                    )}
                  </label>
                  <label className={styles.mesaProperty}>
                    <span>{t('mesa.assignRemember')}</span>
                    <input
                      type="checkbox"
                      checked={assignRemember}
                      disabled={!editable}
                      onChange={(event) => { setAssignRemember(event.target.checked) }}
                    />
                  </label>
                  <label className={styles.mesaProperty}>
                    <span>{t('mesa.space')}</span>
                    <select
                      value={value.spaceId ?? ''}
                      disabled={!editable}
                      aria-label={t('mesa.space')}
                      onChange={(event) => {
                        if (event.target.value.length === 0) return
                        assignSpace(event.target.value)
                      }}
                    >
                      <option value="">{t('mesa.noSpace')}</option>
                      {spaceOptions.map(space => (
                        <option key={space.id} value={space.id}>{`${'\u00a0\u00a0'.repeat(space.depth)}${space.title}`}</option>
                      ))}
                    </select>
                  </label>
                  <div className={styles.mesaPropertyAction}>
                    <button
                      className={styles.secondary}
                      type="button"
                      onClick={() => {
                        setMessage(null)
                        void openTaskEntry({ kind: 'item', title: value.title, ref: value.id, spaceId: value.spaceId })
                          .then((result) => {
                            if (!result.ok) { setMessage(result.error.message); return }
                            setMessage(t('task.created', { title: value.title }))
                          })
                          .catch((cause: unknown) => { setMessage(String(cause)) })
                      }}
                    >
                      {t('task.createItem')}
                    </button>
                  </div>
                  {assignRemember && value.accountRef !== null && (
                    <span className={styles.mesaPropertyHintWide}>
                      {t('mesa.assignRule', {
                        account: value.accountRef,
                        agent: (overview?.agents ?? []).find(agent => agent.id === value.assigneeId)?.name ?? t('mesa.agent.none'),
                      })}
                    </span>
                  )}
                  {value.priority === undefined ? null : (
                    <div className={styles.mesaPriorityBlock}>
                      <PriorityScale
                        system={value.priority.system}
                        coverage={value.priority.coverage}
                        base={value.priority.base}
                        adjustment={value.priority.adjustment}
                        blocked={value.priority.blocked}
                        disabled={!editable}
                        onSave={async (next, reason) => {
                          const result = await boardSetPriorityAdjustment(value.id, next, reason, value.rowVersion)
                          const item = result.ok ? result.value : undefined
                          const saved = item?.priority?.adjustment
                          return saved === undefined || saved === null ? null : { version: saved.version }
                        }}
                        onClear={async () => {
                          const result = await boardSetPriorityAdjustment(value.id, null, null, value.rowVersion)
                          const item = result.ok ? result.value : undefined
                          // Removing the adjustment has no adjustment version; the
                          // row version the server returned is the confirmation.
                          return item === undefined ? null : { version: item.rowVersion }
                        }}
                        t={t}
                      />
                    </div>
                  )}
                </div>
              </header>

              <details className={styles.mesaCollapse} data-zone="2">
                <summary>{t('mesa.detail.origin')}</summary>
                <div className={styles.mesaCollapseBody}>
                  <dl className={styles.mesaFacts}>
                    <div>
                      <dt>{t('mesa.evidence')}</dt>
                      <dd>
                        {value.evidence.length === 0
                          ? t('cell.none')
                          : (
                            <ul className={styles.mesaEvidenceList}>
                              {value.evidence.map((entry, index) => {
                                const key = storageKeyOf(entry)
                                return (
                                  <li key={`${index}-${entry.slice(0, 24)}`}>
                                    <span>{evidenceText(entry, t)}</span>
                                    {key === null ? null : (
                                      <button className={styles.linkButton} type="button" onClick={() => { openDocument(key) }}>
                                        {t('mesa.document.link')}
                                      </button>
                                    )}
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                        <p className={styles.mesaHintLine}>{t('mesa.evidence.hint')}</p>
                      </dd>
                    </div>
                  </dl>
                  {value.fieldOrigins.length === 0 || value.fieldOrigins.every(origin => origin.source === null) ? null : (
                    <dl className={styles.mesaFacts}>
                      <div>
                        <dt>{t('mesa.detail.origins')}</dt>
                        <dd>
                          {value.fieldOrigins
                            .filter(origin => origin.source !== null)
                            .map(origin => `${origin.field} ← ${origin.source ?? ''}`)
                            .join(' · ')}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              </details>

              {live ? (
                <p className={styles.mesaAttempt} role="status">
                  <span className={styles.mesaAttemptDot} aria-hidden="true" />
                  {remaining === null
                    ? t('mesa.iteration.live')
                    : `${t('mesa.iteration.live')} · ${t('mesa.iteration.remaining')} ${String(remaining)} ${t('mesa.iteration.minutes')}`}
                </p>
              ) : null}

              {live && attempt.rounds >= attempt.roundLimit ? (
                <p className={styles.mesaHintLine}>
                  {t('mesa.iteration.roundLimit').replace('{rounds}', String(attempt.rounds))}
                </p>
              ) : null}

              {effectZone ? (
                <section className={styles.mesaChecksZone} aria-label={t('mesa.effect.title')}>
                  <h3>{t('mesa.effect.title')}</h3>
                  {delegated ? (
                    effectStatus === null ? (
                      <p className={styles.mesaHintLine}>{t('state.loading')}</p>
                    ) : (
                      <>
                        <p className={styles.mesaHintLine}>
                          {t('mesa.effect.delegatedText')
                            .replace('{action}', effectActionLabel)
                            .replace('{destination}', effectStatus.destination ?? t('mesa.none'))}
                        </p>
                        <p className={styles.mesaAttempt} role="timer">
                          <span className={styles.mesaAttemptDot} aria-hidden="true" />
                          {windowOpen
                            ? t('mesa.effect.remaining').replace('{time}', countdown)
                            : t('mesa.effect.windowClosed')}
                        </p>
                      </>
                    )
                  ) : effectRunning ? (
                    <>
                      <p className={styles.mesaAttempt} role="status">
                        <span className={styles.mesaAttemptDot} aria-hidden="true" />
                        {t('mesa.effect.pending')}
                      </p>
                      <p className={styles.mesaHintLine}>
                        {t('mesa.effect.pendingText')
                          .replace('{destination}', effectStatus?.destination ?? t('mesa.none'))}
                      </p>
                    </>
                  ) : outcomeUnknown ? (
                    <>
                      <p className={styles.mesaBlocked}>{t('mesa.effect.unknown')}</p>
                      <p className={styles.mesaHintLine}>{t('mesa.effect.unknownText')}</p>
                    </>
                  ) : (
                    <>
                      <p className={styles.mesaBlocked}>{t('mesa.effect.failed')}</p>
                      <p className={styles.mesaHintLine}>{t('mesa.effect.failedText')}</p>
                    </>
                  )}
                  {probeAnswer === null || probeAnswer.itemId !== value.id ? null : (
                    <p className={styles.mesaHintLine} role="status">
                      {probeAnswer.asked && probeAnswer.outcome !== null
                        ? t(PROBE_KEYS[probeAnswer.outcome])
                        : t('mesa.effect.probe.unavailable')}
                    </p>
                  )}
                  <dl className={styles.mesaFacts}>
                    <div><dt>{t('mesa.effect.action')}</dt><dd>{effectActionLabel}</dd></div>
                    <div>
                      <dt>{t('mesa.effect.destination')}</dt>
                      <dd>{effectStatus?.destination ?? t('mesa.none')}</dd>
                    </div>
                    {effectStatus?.idempotencyKey === null || effectStatus?.idempotencyKey === undefined
                      ? null
                      : (
                        <div>
                          <dt>{t('mesa.effect.idempotency')}</dt>
                          <dd>{effectStatus.idempotencyKey}</dd>
                        </div>
                      )}
                  </dl>
                </section>
              ) : null}


              {value.proposal === null ? null : (
                <ProposalCard
                  t={t}
                  proposal={value.proposal}
                  version={value.version}
                  approvedRevision={value.approvedRevision}
                  revisions={value.revisions}
                  canDecide={editable && !value.stale && value.severity !== null && pending === null
                    && missingChecks.length === 0 && blockingFail === undefined}
                  onApprove={openApprove}
                  onReject={() => { setShowDiscard(true) }}
                />
              )}

              <section className={styles.mesaDraftZone} data-zone="3">
                <div className={styles.mesaZoneHead}>
                  <h3>{t('mesa.detail.draft')}</h3>
                  {live
                    ? <span className={styles.mesaHintLine}>{t('mesa.iteration.draftHint')}</span>
                    : value.editDraft !== null && !foreignDraft
                      ? <span className={styles.mesaHintLine} role="status">{t('mesa.draftSaved')}</span>
                      : null}
                </div>
                {restricted
                  ? <StateBlock kind="empty" title={t('mesa.restricted')} text={t('mesa.restrictedText')} />
                  : (
                    <>
                      <textarea
                        ref={editRef}
                        className={styles.mesaDraft}
                        aria-label={t('mesa.detail.draft')}
                        value={(live ? iterationDraft ?? attempt.draft?.summary ?? value.summary : draft) ?? ''}
                        disabled={otherTabHolds || (!live && !editable)}
                        onChange={(event) => {
                          if (live) {
                            setIterationDraft(event.target.value)
                            draftText.current = event.target.value
                          } else setDraft(event.target.value)
                        }}
                      />
                      {live ? null : routing ? (
                        <div className={styles.tools}>
                          <input
                            type="text"
                            value={instruction}
                            placeholder={t('mesa.router.placeholder')}
                            aria-label={t('mesa.router.label')}
                            onChange={(event) => { setInstruction(event.target.value) }}
                            disabled={!editable}
                          />
                          <button
                            className={styles.secondary}
                            type="button"
                            onClick={applyInstruction}
                            disabled={!editable || instruction.trim().length === 0}
                          >
                            {t('mesa.router.apply')}
                          </button>
                          {routedFields.filter(field => field !== 'summary').map(field => (
                            <button
                              key={field}
                              className={styles.ghost}
                              type="button"
                              onClick={() => { setInstruction(`@${field} = `) }}
                              disabled={!editable}
                            >
                              {`@${field}`}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <button className={styles.mesaRouterToggle} type="button" onClick={() => { setRouting(true) }} disabled={!editable}>
                          {t('mesa.router.label')}
                        </button>
                      )}
                    </>
                  )}
              </section>

              {differences.length === 0 ? null : (
                <section className={styles.mesaDiff} aria-label={t('mesa.iteration.diffTitle')}>
                  <h3>{t('mesa.iteration.diffTitle')}</h3>
                  <p className={styles.mesaHintLine}>{t('mesa.iteration.diffText')}</p>
                  <dl className={styles.mesaDiffList}>
                    {differences.map(difference => (
                      <div key={difference.field}>
                        <dt>{difference.field}</dt>
                        <dd>
                          <span className={styles.mesaDiffOld}>{difference.currentValue}</span>
                          <span aria-hidden="true">→</span>
                          <span className={styles.mesaDiffNew}>{difference.draftValue}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              <section className={styles.mesaChecksZone} data-zone="4">
                <h3>{t('mesa.detail.checks')}</h3>
                {checksError === null ? null : <p className={styles.mesaHintLine}>{`${t('mesa.checks.error')} ${checksError}`}</p>}
                {missingChecks.length === 0 ? null : <p className={styles.mesaBlocked}>{t('mesa.checks.missing')}</p>}
                {checks.length === 0 && missingChecks.length === 0 && checksError === null
                  ? <p className={styles.mesaHintLine}>{value.checksDeclared.length === 0 ? t('mesa.checks.notApplicable') : t('mesa.noChecks')}</p>
                  : checks.map((check) => {
                    // A control that found nothing to compare did not fail the
                    // item, and one that asks for an acknowledgement is not a
                    // failure either: calling both "Fallo" read like data errors.
                    const noData = check.reason !== null && /_(?:SOURCE_)?MISSING$/u.test(check.reason)
                    const confirmation = check.class === 'confirmacion' && check.status !== 'ok'
                    const status = confirmation ? 'confirm' : noData ? 'nodata' : check.status
                    const label = confirmation
                      ? t('mesa.status.confirm')
                      : noData ? t('mesa.status.nodata') : t(checkStatusKey(check.status))
                    return (
                      <div className={styles.mesaCheck} data-status={status} key={check.id}>
                        <span className={styles.mesaCheckStatus}>{label}</span>
                        <span className={styles.mesaCheckName}>
                          {checkName(t, check.id)}
                          {checkReason(t, check.reason) === null
                            ? null
                            : <span className={styles.mesaCheckReason}>{checkReason(t, check.reason) ?? ''}</span>}
                        </span>
                        <span className={styles.mesaCheckSource}>{`${check.source} · ${dayOf(check.checkedAt)}`}</span>
                      </div>
                    )
                  })}
              </section>

              <dl className={styles.mesaFacts} data-zone="5">
                <div>
                  <dt>{t('mesa.detail.doubts')}</dt>
                  <dd>
                    {value.doubts.length === 0
                      ? (
                        <>
                          <span>{t('mesa.doubts.reviewed')}</span>
                          {value.severitySource === null ? null : (
                            <>
                              {' · '}
                              <span className={styles.mesaHintLine}>
                                {t('mesa.doubts.source').replace('{source}', t(severitySourceKey(value.severitySource)))}
                              </span>
                            </>
                          )}
                        </>
                      )
                      : (
                        <ul className={styles.mesaEvidenceList}>
                          {value.doubts.map((doubt, index) => <li key={`${index}-${doubt.slice(0, 24)}`}>{doubt}</li>)}
                        </ul>
                      )}
                  </dd>
                </div>
              </dl>

              <details className={styles.mesaCollapse} data-zone="6">
                <summary>{t('mesa.originContext')}</summary>
                <div className={styles.mesaCollapseBody}>
                  <dl className={styles.mesaFacts}>
                    <div>
                      <dt>{t('mesa.origin.source')}</dt>
                      <dd>{originLabel(value.origin ?? '')}</dd>
                    </div>
                    {value.origin === 'mail' ? (
                      <div><dt>{t('mesa.origin.mailbox')}</dt><dd>{value.ownerId}</dd></div>
                    ) : null}
                    <div><dt>{t('mesa.origin.client')}</dt><dd>{value.accountRef ?? t('mesa.noAccount')}</dd></div>
                    {codeOf(/PF\s*\d{4}-\d{4}/iu) === null ? null : (
                      <div><dt>{t('mesa.origin.proforma')}</dt><dd>{codeOf(/PF\s*\d{4}-\d{4}/iu)}</dd></div>
                    )}
                    {codeOf(/(?:PO|OC)\s*\d{4,}/iu) === null ? null : (
                      <div><dt>{t('mesa.origin.order')}</dt><dd>{codeOf(/(?:PO|OC)\s*\d{4,}/iu)}</dd></div>
                    )}
                    {codeOf(/Expediente\s+[\w-]+/iu) === null ? null : (
                      <div>
                        <dt>{t('mesa.origin.expediente')}</dt>
                        <dd>{(codeOf(/Expediente\s+[\w-]+/iu) ?? '').replace(/^Expediente\s+/iu, '')}</dd>
                      </div>
                    )}
                    <div><dt>{t('mesa.space')}</dt><dd>{spaceName(value.spaceId)}</dd></div>
                    <div>
                      <dt>{t('mesa.origin.documents')}</dt>
                      <dd>
                        {value.documentRef === null
                          ? t('mesa.document.none')
                          : (
                            <button className={styles.linkButton} type="button" onClick={() => { openDocument(value.documentRef) }}>
                              {t('mesa.document.open')}
                            </button>
                          )}
                      </dd>
                    </div>
                  </dl>
                </div>
              </details>

              <footer className={styles.mesaActionBar} data-zone="7">
                <div className={styles.mesaActions}>
                  {live && otherTabHolds ? (
                    <button className={styles.ghost} type="button" onClick={next}>{t('mesa.skip')}</button>
                  ) : live ? (
                    <>
                      <button
                        className={styles.primary}
                        type="button"
                        onClick={() => { setExitMode('apply'); setCandidateChoice(null) }}
                      >
                        {t('mesa.iteration.apply')}
                      </button>
                      <button
                        className={styles.danger}
                        type="button"
                        onClick={() => { setExitMode('discard'); setCandidateChoice(null) }}
                      >
                        {t('mesa.iteration.discardChanges')}
                      </button>
                      <button
                        className={styles.secondary}
                        type="button"
                        onClick={() => { leaveIteration('guardar-y-salir') }}
                      >
                        {t('mesa.iteration.saveExit')}
                      </button>
                      <button
                        className={styles.ghost}
                        type="button"
                        onClick={() => { leaveIteration('llevar-a-spaceloom', () => {
                          if (value.spaceId !== null) goToWorkspace(value.spaceId)
                        }) }}
                      >
                        {t('mesa.iteration.toSpaceloom')}
                      </button>
                    </>
                  ) : effectZone ? (
                    <>
                      {delegated ? (
                        <button
                          ref={effectTriggerRef}
                          className={styles.danger}
                          type="button"
                          disabled={!windowOpen}
                          onClick={() => { setShowRevert(true) }}
                        >
                          {t('mesa.effect.revert')}
                        </button>
                      ) : null}
                      {outcomeUnknown ? (
                        <button
                          ref={effectTriggerRef}
                          className={styles.primary}
                          type="button"
                          onClick={probeAvailable ? probeDestination : openManualReconcile}
                        >
                          {t('mesa.effect.reconcile')}
                        </button>
                      ) : null}
                      {outcomeUnknown ? (
                        <button
                          className={styles.secondary}
                          type="button"
                          disabled={!mayRetry}
                          onClick={() => { setShowRetry(true) }}
                        >
                          {t('mesa.effect.retry')}
                        </button>
                      ) : null}
                      {outcomeFailed ? (
                        <button
                          ref={effectTriggerRef}
                          className={styles.primary}
                          type="button"
                          onClick={() => { setShowRetry(true) }}
                        >
                          {t('mesa.effect.retry')}
                        </button>
                      ) : null}
                      {outcomeFailed ? (
                        <button className={styles.secondary} type="button" onClick={() => editRef.current?.focus()}>
                          {t('mesa.effect.correct')}
                        </button>
                      ) : null}
                      {outcomeUnknown && canAdminClose ? (
                        <button className={styles.danger} type="button" onClick={() => { setShowClose(true) }}>
                          {t('mesa.effect.adminClose')}
                        </button>
                      ) : null}
                      {effectRunning ? <span className={styles.mesaHintLine}>{t('mesa.effect.noDecision')}</span> : null}
                      <button className={styles.ghost} type="button" onClick={next}>{t('mesa.skip')}</button>
                    </>
                  ) : (
                    <>
                      <button
                        ref={approveButtonRef}
                        className={styles.primary}
                        type="button"
                        disabled={!editable || pending !== null || value.stale || value.severity === null
                          || missingChecks.length > 0 || blockingFail !== undefined}
                        onClick={() => { openApprove() }}
                      >
                        {t('action.approve')}
                      </button>
                      <button
                        className={styles.secondary}
                        type="button"
                        disabled={!editable || draft === null || draft === value.summary}
                        onClick={save}
                      >
                        {t('action.save')}
                      </button>
                      <button className={styles.secondary} type="button" disabled={!editable} onClick={iterate}>{t('mesa.iterate')}</button>
                      <button className={styles.ghost} type="button" onClick={next}>{t('mesa.skip')}</button>
                      <button
                        className={styles.danger}
                        type="button"
                        disabled={!editable || pending !== null}
                        onClick={() => { setShowDiscard(true) }}
                      >
                        {t('action.discard')}
                      </button>
                    </>
                  )}
                </div>
                <details
                  className={styles.mesaCollapse}
                  onKeyDown={(event) => {
                    if (event.key !== 'Escape' || !event.currentTarget.open) return
                    event.preventDefault()
                    event.currentTarget.open = false
                    event.currentTarget.querySelector('summary')?.focus()
                  }}
                >
                  <summary>{t('mesa.shortcutsTitle')}</summary>
                  <p className={styles.mesaHintLine}>{t('mesa.shortcuts')}</p>
                </details>
              </footer>
              {blockedReason === null ? null : <p className={styles.mesaBlocked}>{blockedReason}</p>}
              {outcomeUnknown && !mayRetry
                ? <p className={styles.mesaBlocked}>{t('mesa.effect.retryBlocked')}</p>
                : null}



              {showDiscard ? createPortal((
                <div className={styles.mesaOverlay} role="presentation">
                  <section className={styles.mesaNotice} role="dialog" aria-modal="true" aria-label={t('mesa.discardReason')}>
                    <Field label={t('mesa.discardReason')}>
                      <select value={discardReason} onChange={(event) => { setDiscardReason(event.target.value) }}>
                        {REASONS.map(reason => <option key={reason} value={reason}>{t(`mesa.reason.${reason.toLowerCase()}` as FaberloomKey)}</option>)}
                      </select>
                    </Field>
                    {discardReason === 'OTRA' ? <Field label={t('mesa.discardNote')}><input type="text" value={discardNote} onChange={(event) => { setDiscardNote(event.target.value) }} /></Field> : null}
                    <span className={styles.tools}>
                      <button className={styles.danger} type="button" onClick={discard}>{t('action.discard')}</button>
                      <button className={styles.ghost} type="button" onClick={() => { setShowDiscard(false) }}>{t('action.cancel')}</button>
                    </span>
                  </section>
                </div>
              ), document.body) : null}

              {showRevert ? (
                <section
                  className={styles.mesaNotice}
                  role="region"
                  aria-label={t('mesa.effect.revertTitle')}
                  ref={effectPanelRef}
                  tabIndex={-1}
                >
                  <strong>{t('mesa.effect.revertTitle')}</strong>
                  <span>{t('mesa.effect.revertText')}</span>
                  <Field label={t('mesa.effect.reason')}>
                    <select
                      value={revertReason}
                      aria-label={t('mesa.effect.reason')}
                      onChange={(event) => { setRevertReason(event.target.value) }}
                    >
                      {REASONS.map(reason => (
                        <option key={reason} value={reason}>
                          {t(`mesa.reason.${reason.toLowerCase()}` as FaberloomKey)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <span className={styles.tools}>
                    <button
                      className={styles.danger}
                      type="button"
                      disabled={!windowOpen}
                      onClick={revertExecution}
                    >
                      {t('mesa.effect.revert')}
                    </button>
                    <button className={styles.ghost} type="button" onClick={() => { setShowRevert(false) }}>
                      {t('action.cancel')}
                    </button>
                  </span>
                </section>
              ) : null}

              {showReconcile ? (
                <section
                  className={styles.mesaNotice}
                  role="region"
                  aria-label={t('mesa.effect.reconcileTitle')}
                  ref={effectPanelRef}
                  tabIndex={-1}
                >
                  <strong>{t('mesa.effect.reconcileTitle')}</strong>
                  <span>{t('mesa.effect.reconcileText')}</span>
                  {probeAvailable ? null : <p className={styles.mesaHintLine}>{t('mesa.effect.reconcileNoProbe')}</p>}
                  <Field label={t('mesa.effect.reconcileTitle')}>
                    <select
                      value={reconcileOutcome}
                      aria-label={t('mesa.effect.reconcileTitle')}
                      onChange={(event) => { setReconcileOutcome(event.target.value as FaberLoomBoardEffectOutcome) }}
                    >
                      {OUTCOMES.map(outcome => (
                        <option key={outcome} value={outcome}>
                          {t(`mesa.effect.outcome.${outcome.toLowerCase()}` as FaberloomKey)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <span className={styles.tools}>
                    <button className={styles.primary} type="button" onClick={reconcileExecution}>
                      {t('mesa.effect.confirmReconcile')}
                    </button>
                    <button className={styles.ghost} type="button" onClick={() => { setShowReconcile(false) }}>
                      {t('action.cancel')}
                    </button>
                  </span>
                </section>
              ) : null}

              {showRetry ? (
                <section
                  className={`${styles.mesaNotice} ${styles.mesaDialog}`}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="mesa-retry-title"
                  tabIndex={-1}
                  ref={effectPanelRef}
                  onKeyDown={trapDialogTab}
                >
                  <strong id="mesa-retry-title">{t('mesa.effect.retryTitle')}</strong>
                  <span>
                    {t('mesa.effect.retryText').replace('{destination}', effectStatus?.destination ?? t('mesa.none'))}
                  </span>
                  <dl className={styles.mesaFacts}>
                    <div><dt>{t('mesa.effect.action')}</dt><dd>{effectActionLabel}</dd></div>
                    <div>
                      <dt>{t('mesa.effect.idempotency')}</dt>
                      <dd>{effectStatus?.idempotencyKey ?? t('mesa.none')}</dd>
                    </div>
                  </dl>
                  <span className={styles.tools}>
                    <button
                      className={styles.primary}
                      type="button"
                      disabled={outcomeUnknown && !mayRetry}
                      onClick={retryExecution}
                    >
                      {t('mesa.effect.retry')}
                    </button>
                    <button className={styles.ghost} type="button" onClick={() => { setShowRetry(false) }}>
                      {t('action.cancel')}
                    </button>
                  </span>
                </section>
              ) : null}

              {showClose ? (
                <section
                  className={`${styles.mesaNotice} ${styles.mesaDialog}`}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="mesa-close-title"
                  tabIndex={-1}
                  ref={effectPanelRef}
                  onKeyDown={trapDialogTab}
                >
                  <strong id="mesa-close-title">{t('mesa.effect.adminCloseTitle')}</strong>
                  <span>{t('mesa.effect.adminCloseText')}</span>
                  <p className={styles.mesaHintLine}>{t('mesa.effect.closeFollowUp')}</p>
                  <Field label={t('mesa.effect.closeReason')}>
                    <input
                      type="text"
                      aria-label={t('mesa.effect.closeReason')}
                      value={closeReason}
                      onChange={(event) => { setCloseReason(event.target.value) }}
                    />
                  </Field>
                  <span className={styles.tools}>
                    <button
                      className={styles.danger}
                      type="button"
                      disabled={closeReason.trim().length === 0}
                      onClick={closeWithPendingReconciliation}
                    >
                      {t('mesa.effect.close')}
                    </button>
                    <button className={styles.ghost} type="button" onClick={() => { setShowClose(false) }}>
                      {t('action.cancel')}
                    </button>
                  </span>
                </section>
              ) : null}

              {exitMode === null ? null : (
                <section
                  className={`${styles.mesaNotice} ${styles.mesaDialog}`}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="mesa-iteration-exit"
                  tabIndex={-1}
                  onKeyDown={trapDialogTab}
                >
                  <strong id="mesa-iteration-exit">
                    {t(exitMode === 'apply' ? 'mesa.iteration.applyTitle' : 'mesa.iteration.discardTitle')}
                  </strong>
                  <span>{t(exitMode === 'apply' ? 'mesa.iteration.applyText' : 'mesa.iteration.discardText')}</span>
                  {exitMode === 'apply' ? (
                    <Field label={t('mesa.iteration.scope')}>
                      <select
                        value={scope}
                        aria-label={t('mesa.iteration.scope')}
                        onChange={(event) => { setScope(event.target.value as FaberLoomBoardCorrectionScope) }}
                      >
                        {SCOPES.map(option => (
                          <option key={option} value={option}>
                            {t(`mesa.iteration.scope.${option}`)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : null}
                  {attempt?.candidatePending === true && pending !== null ? (
                    <fieldset className={styles.mesaConfirmations}>
                      <legend>{t('mesa.iteration.candidateAsk')}</legend>
                      <span className={styles.tools}>
                        <button
                          className={candidateChoice === 'adopt' ? styles.primary : styles.secondary}
                          type="button"
                          aria-pressed={candidateChoice === 'adopt'}
                          onClick={() => { setCandidateChoice('adopt') }}
                        >
                          {t('mesa.adopt')}
                        </button>
                        <button
                          className={candidateChoice === 'keep' ? styles.primary : styles.secondary}
                          type="button"
                          aria-pressed={candidateChoice === 'keep'}
                          onClick={() => { setCandidateChoice('keep') }}
                        >
                          {t('mesa.keep')}
                        </button>
                      </span>
                    </fieldset>
                  ) : null}
                  <span className={styles.tools}>
                    <button
                      className={exitMode === 'apply' ? styles.primary : styles.danger}
                      type="button"
                      disabled={candidateBlocked}
                      onClick={exitMode === 'apply' ? applyIteration : discardIteration}
                    >
                      {t(exitMode === 'apply' ? 'mesa.iteration.apply' : 'mesa.iteration.discardChanges')}
                    </button>
                    {exitMode === 'apply'
                      ? (
                        <button className={styles.ghost} type="button" onClick={() => { leaveIteration('volver-sin-resolver') }}>
                          {t('mesa.iteration.exitUnresolved')}
                        </button>
                      )
                      : null}
                    <button className={styles.ghost} type="button" onClick={() => { setExitMode(null) }}>{t('action.cancel')}</button>
                  </span>
                </section>
              )}
              {approveDialog}
            </article>
          )

    // The case frame is the item's screen when the projection carries one; the
    // existing detail is both the fallback and the "Ver detalle de la decisión"
    // view, so a projection never hides origin, revisions, or evidence. The
    // frame waits for the detail read too: its approve path uses that version.
    const shownDetail = value !== undefined && caseFrame !== null && caseFrameOpen
      ? (
        <article className={styles.mesaMain} ref={detailRef} tabIndex={-1} data-case-frame>
          {noticeBlock}
          {/* The item's own facts sit above the frame: the projection names the
              stages and the piece, and these fields say whose work it is. */}
          <div className={styles.mesaMeta} data-case-meta>
            <span data-verb={caseVerb}>{t(CASE_VERB_KEYS[caseVerb])}</span>
            <span>{value.accountRef ?? t('mesa.noAccount')}</span>
            <span>{t(severityKey(value.severity))}</span>
            <span>{value.dueAt === null ? t('mesa.noDue') : dayOf(value.dueAt)}</span>
            {restricted || value.valueUsd === null ? null : <span>{`${money.format(value.valueUsd)} ${t('mesa.usd')}`}</span>}
            <span>{`${t('mesa.agent')}: ${value.assigneeId === null ? t('mesa.agent.none') : overview?.agents.find(agent => agent.id === value.assigneeId)?.name ?? value.assigneeId}`}</span>
            <span>{originLabel(value.origin ?? '')}</span>
          </div>
          <CaseP13 t={t} data={caseFrame} actions={caseActions} heading="h2" />
          {approveDialog}
        </article>
      )
      : detailBody

    /** Catalog agent name for one id; an absent agent is its own state. */
    const agentName = (id: string | null): string =>
      id === null ? t('mesa.agent.none') : overview?.agents.find(agent => agent.id === id)?.name ?? id

    // A card is also the drag handle: dropping it on another priority column
    // states the human's priority for that item, which the board learns from.
    const cardOf = (row: FaberLoomBoardRow): ReactNode => (
      <button
        className={styles.mesaCard}
        key={row.id}
        type="button"
        draggable
        aria-current={row.id === selected ? 'true' : undefined}
        title={t('mesa.card.drag')}
        onDragStart={(event) => {
          event.dataTransfer.setData('text/plain', row.id)
          event.dataTransfer.effectAllowed = 'move'
        }}
        onClick={() => { openItem(row.id) }}
      >
        <span className={styles.mesaKicker}>{kickerOf(row.origin, row.accountRef, row.spaceId, row.ownerId)}</span>
        <strong>{row.title}</strong>
        <span className={styles.mesaCardFoot}>
          <span className={styles.mesaSeverity} data-severity={row.severity ?? 'none'}>{t(severityKey(row.severity))}</span>
          <span className={styles.mesaQueueMeta}>{agentName(row.assigneeId)}</span>
        </span>
      </button>
    )

    /**
     * Move one card to another priority. The drop is the human's decision, so it
     * writes the priority as `HUMAN` and the board teaches the pair from it.
     * @param itemId - card that was dropped.
     * @param severity - priority of the column it landed in.
     */
    const dropOnPriority = (itemId: string, severity: string): void => {
      const row = rows.find(entry => entry.id === itemId)
      if (row === undefined || row.severity === severity) return
      apply(boardSetSeverity(row.id, severity, row.rowVersion))
    }

    // Kanban columns are the priority itself: moving a card is how the human
    // states what matters, and the live agent learns that pair from the move.
    const kanban = visible.length === 0
      ? emptyBlock
      : (
        <div className={styles.mesaColumns}>
          {SEVERITIES.map((severity) => {
            const cards = visible.filter(row => row.severity === severity)
            return (
              <section
                className={styles.mesaColumn}
                key={severity}
                data-severity={severity}
                onDragOver={(event) => {
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  dropOnPriority(event.dataTransfer.getData('text/plain'), severity)
                }}
              >
                <h3>{t(severityKey(severity))} <span className={styles.mesaQueueMeta}>{String(cards.length)}</span></h3>
                {cards.length === 0
                  ? <p className={styles.mesaColumnEmpty}>{t('mesa.column.empty')}</p>
                  : cards.map(cardOf)}
              </section>
            )
          })}
          {visible.some(row => row.severity === null) ? (
            <section className={styles.mesaColumn} data-severity="none">
              <h3>
                {t('mesa.unclassified')}
                <span className={styles.mesaQueueMeta}>{String(visible.filter(row => row.severity === null).length)}</span>
              </h3>
              {visible.filter(row => row.severity === null).map(cardOf)}
            </section>
          ) : null}
        </div>
      )

    const columns: readonly Column<{
      id: string
      title: string
      spaceId: string | null
      accountRef: string | null
      assigneeId: string | null
      severity: string | null
      dueAt: string | null
      valueUsd: number | null
    }>[] = [
      {
        key: 'title',
        header: t('col.title'),
        cell: row => <span className={styles.cellName}>{row.title}</span>,
      },
      { key: 'account', header: t('mesa.account'), cell: row => <span className={styles.cellMuted}>{row.accountRef ?? t('mesa.none')}</span> },
      { key: 'agent', header: t('mesa.agent'), cell: row => <span className={styles.cellMuted}>{agentName(row.assigneeId)}</span> },
      { key: 'space', header: t('mesa.space'), cell: row => <span className={styles.cellMuted}>{row.spaceId === null ? t('mesa.none') : spaceName(row.spaceId)}</span> },
      { key: 'severity', header: t('mesa.severity'), cell: row => <span className={styles.mesaSeverity} data-severity={row.severity ?? 'none'}>{t(severityKey(row.severity))}</span> },
      { key: 'due', header: t('mesa.due'), cell: row => <span className={styles.cellMuted}>{row.dueAt === null ? t('mesa.none') : dayOf(row.dueAt)}</span> },
      { key: 'amount', header: t('mesa.amount'), align: 'end', cell: row => <span className={styles.cellMuted}>{row.valueUsd === null ? t('mesa.none') : money.format(row.valueUsd)}</span> },
    ]

    const list = <DataTable columns={columns} rows={visible} selectedId={selected ?? ''} onSelect={openItem} emptyTitle={emptyTitle} emptyText={emptyText} labels={tableLabels(t)} />

    // The words the strip paints beside its icon; the host supplies the notice
    // text, its where line and every action label.
    const noticeLabels: NoticeBannerLabels = {
      grave: t('notice.word.grave'),
      verify: t('notice.word.verify'),
      amber: t('notice.word.amber'),
      blocked: t('notice.blocked'),
      strip: t('notice.strip'),
    }
    const noticeStrip = openNotices.length === 0 ? null : (
      <V3NoticeBanners
        banners={openNotices}
        labels={noticeLabels}
        onChoose={(banner, action, route) => {
          // The space-less notice opens the confirmation list with the rows the
          // board returned; every other action only moves the reader (F18).
          if (action.id === 'confirm-spaces') { openSpaceLess(); return }
          // CA-34: a retained proposal can be corrected without re-activating
          // the routine; the sheet records the request and leaves it in Propone.
          if (action.id === 'request-correction') {
            setCorrectionNotice(banner)
            setCorrectionReason('')
            return
          }
          // A notice that names the item opens that case, so "Lleva a Decidir"
          // lands on the decision instead of the top of the Mesa (CA-34).
          if (route.surface === 'case' && banner.itemId !== null && banner.itemId !== undefined) {
            openCase(banner.itemId, route.decision ? 'decide' : 'case')
            setTick(count => count + 1)
            return
          }
          followNotice(route)
        }}
      />
    )

    // The view body, painted only once a read answered: the first-load
    // placeholder and the failed-read block never share the screen with it.
    const body = view === 'prioridad'
      ? (visible.length === 0
        ? emptyBlock
        : (
          <div className={styles.mesaRail} ref={cardRef}>
            {queue}
          </div>
        ))
      : view === 'foco'
        ? (visible.length === 0 || selected === null
          ? emptyBlock
          : (
            <div className={styles.mesaFocoSingle} ref={cardRef} tabIndex={-1} data-card-focus>
              <div className={styles.mesaBackRow}>
                <button className={styles.mesaBackLink} type="button" onClick={closeCase}>
                  {t('mesa.backToQueue')}
                </button>
              </div>
              {shownDetail}
              <button
                className={`${styles.primary} ${styles.emailAssistantFab} ${styles.emailAssistantFabCompose}`}
                type="button"
                onClick={openCaseChat}
                aria-label={t('mesa.case.chat')}
                title={t('mesa.case.chat')}
              >
                <FlIconBrandLoom size={22} />
              </button>
            </div>
          ))
        : view === 'espacio'
          ? (visible.length === 0
            ? emptyBlock
            : (
              <div className={styles.mesaSpaceGroups} ref={cardRef}>
                {spaceGroups.map(([id, group]) => {
                  const heading = spaceName(id.length === 0 ? null : id)
                  return (
                    <section key={id} className={styles.mesaSpaceGroup} aria-label={heading}>
                      <h3 className={styles.mesaSpaceGroupTitle}>{heading}</h3>
                      {queueFor(group, heading)}
                    </section>
                  )
                })}
              </div>
            ))
          : view === 'kanban'
            ? <div ref={cardRef} className={styles.mesaRail}>{kanban}</div>
            : view === 'lista'
              ? (
                <div ref={cardRef} className={`${styles.mesaRail} ${styles.mesaListTable}`}>
                  {list}
                </div>
              )
              : view === 'archivados'
                ? (archivedError !== null
                  ? <StateBlock kind="error" title={t('state.error')} text={archivedError} />
                  : archived === null
                    ? <StateBlock kind="loading" title={t('state.loading')} />
                    : archived.length === 0
                      ? <StateBlock kind="empty" title={t('mesa.archived.empty')} text={t('mesa.archived.emptyText')} />
                      : (
                        <div className={styles.mesaRail} ref={cardRef}>
                          <ul ref={archivedListRef} tabIndex={-1} className={styles.mesaArchivedList} aria-label={t('mesa.view.archivados')}>
                            {archived.slice(0, archivedLimit).map(row => (
                              <li key={row.id} className={styles.mesaArchivedRow}>
                                <div className={styles.mesaArchivedBody}>
                                  <span className={styles.cellName}>{row.title}</span>
                                  <span className={styles.mesaQueueMeta}>
                                    {`${row.accountRef ?? t('mesa.none')} · ${row.spaceId === null ? t('mesa.noSpace') : spaceName(row.spaceId)}`}
                                    {row.archivedAt === null || row.archivedAt === undefined
                                      ? null
                                      : ` · ${t('mesa.archived.since', { date: dayOf(row.archivedAt) })}`}
                                  </span>
                                </div>
                                <button className={styles.secondary} type="button" onClick={() => { restoreArchived(row) }}>
                                  {t('mesa.archived.restore')}
                                </button>
                              </li>
                            ))}
                          </ul>
                          {archived.length > archivedLimit ? (
                            <button className={styles.more} type="button" onClick={() => { setArchivedLimit(count => count + 60) }}>
                              {`${t('mesa.showMore')} · ${String(archived.length - archivedLimit)}`}
                            </button>
                          ) : null}
                        </div>
                      ))
                : null

    return (
      <Screen title={t('panel.board.title')} subtitle={t('panel.board.intro')} trailing={tabs}>
        <Feedback t={t} message={firstLoad ? null : error ?? message} />
        {firstLoad || view === 'foco' || view === 'archivados' ? null : scopeBar}
        {firstLoad || view === 'foco' || view === 'archivados' || visit === null ? null : (
          <SinceLastVisit
            at={visit.at}
            counts={visit.counts}
            partial={!visit.complete && visit.at !== null}
            onOpen={openVisitList}
            t={t}
          />
        )}
        {roundExhausted && (view === 'foco' || view === 'prioridad') ? (
          <div className={styles.mesaNotice} role="status">
            <div className={styles.mesaNoticeHead}><span>{t('mesa.skippedOnly')}</span></div>
            <span className={styles.tools}>
              <button className={styles.secondary} type="button" onClick={restartRound}>{t('mesa.restartRound')}</button>
            </span>
          </div>
        ) : null}
        {view === 'foco' ? null : alertBlock}
        {view === 'foco' ? null : noticeStrip}
        <Modal
          open={correctionNotice !== null}
          onClose={() => { setCorrectionNotice(null) }}
          title={t('notices.requestCorrection.title')}
          closeLabel={t('action.close')}
        >
          <p className={styles.tableroWhy}>{t('notices.requestCorrection.prompt')}</p>
          <Field label={t('notices.requestCorrection.prompt')}>
            <input
              type="text"
              value={correctionReason}
              onChange={(event) => { setCorrectionReason(event.target.value) }}
              autoFocus
            />
          </Field>
          <div className={styles.mesaDialogActions}>
            <button
              className={styles.secondary}
              type="button"
              disabled={correctionPending || correctionReason.trim().length === 0 || correctionNotice === null || correctionNotice.id === undefined}
              onClick={() => {
                if (correctionNotice === null || correctionNotice.id === undefined) return
                setCorrectionPending(true)
                void requestCorrection(correctionNotice.id ?? '', correctionReason.trim()).then((result) => {
                  setCorrectionPending(false)
                  if (result.ok) {
                    setCorrectionNotice(null)
                    setMessage(t('notices.requestCorrection.done'))
                    setTick(count => count + 1)
                  } else {
                    setMessage(result.error.message)
                  }
                })
              }}
            >
              {t('notices.requestCorrection.send')}
            </button>
            <button className={styles.ghost} type="button" onClick={() => { setCorrectionNotice(null) }}>
              {t('notices.requestCorrection.cancel')}
            </button>
          </div>
        </Modal>
        {reminder === null ? null : (
          <ReminderSheet
            t={t}
            data={reminder}
            actions={{
              save: reminderSaveOf(boardSetReminder, reminder.itemId, () => { setTick(count => count + 1) }),
              close: () => { setReminder(null) },
            }}
          />
        )}
        {spaceLess === null ? null : (
          <ConfirmSpaces
            t={t}
            rows={confirmSpaceRowsOf(spaceLess)}
            destinations={confirmSpaceDestinationsOf(spaceLess)}
            actions={{
              apply: spaceBatchApplyOf(boardAssignWorkspaceBatch, () => { setTick(count => count + 1) }),
              close: () => { setSpaceLess(null) },
            }}
          />
        )}
        {firstLoad ? loadingBlock : boardFailed ? boardErrorBlock : body}
        <Modal
          open={visitList !== null}
          onClose={closeVisitList}
          title={t('mesa.since.more')}
          closeLabel={t('action.cancel')}
        >
          {visitList === null || visitList.rows.length === 0 ? (
            <p className={styles.hint}>{t('mesa.empty')}</p>
          ) : (
            <ul className={styles.mesaEvidenceList}>
              {visitList.rows.map(row => (
                <li key={row.id}>
                  <span>{row.title}</span>
                  <span className={styles.mesaQueueMeta}>{row.spaceId ?? t('mesa.noSpace')}</span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      </Screen>
    )
  }
}

/** Rutinas: routines with the full definition editor. */
function routineStatusKey(status: string): FaberloomKey {
  if (status === 'active') return 'routines.status.active'
  if (status === 'paused') return 'routines.status.paused'
  if (status === 'draft') return 'routines.status.draft'
  return 'routines.status.unknown'
}

function routinesScreen() {
  return function FaberloomRoutines(props: ScreenProps) {
    const {
      t, createRoutine, setRoutineActive, routineDetail, saveRoutine, routineDraft, testRoutineDraft,
      discardRoutineDraft, removeRoutine, executions, startRoutine, tickRoutine, reconcileExecution,
      cancelExecutionEffect, setRoutineVisibility,
    } = props
    const { overview, error } = useOverview(props)
    const [selected, setSelected] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [drafting, setDrafting] = useState(false)
    const [name, setName] = useState('')
    const [intent, setIntent] = useState('')
    const [triggerKind, setTriggerKind] = useState('manual')
    const [triggerMatch, setTriggerMatch] = useState('')
    const [steps, setSteps] = useState<readonly FaberLoomRoutineStepRow[]>([])
    const [expectedResult, setExpectedResult] = useState('')
    const [permissions, setPermissions] = useState('')
    const [failurePolicy, setFailurePolicy] = useState('review')
    const [spaceId, setSpaceId] = useState('')
    const [reload, setReload] = useState(0)
    const [draftReport, setDraftReport] = useState<RoutineDraftTestView | null>(null)
    const rows = overview?.routines ?? []
    const chosen = rows.find(row => row.id === selected) ?? null
    const detail = useLazy<FaberLoomRoutineDetail | undefined>(
      () => selected === null ? Promise.resolve({ ok: true, value: undefined }) : routineDetail(selected),
      [selected, reload],
    )
    const draft = useLazy<RoutineDraftView | undefined>(
      () => selected === null ? Promise.resolve({ ok: true, value: undefined }) : routineDraft(selected),
      [selected, reload],
    )
    const cloud = detail.kind === 'ready' ? detail.value?.cloud : undefined
    const [runs, setRuns] = useState<readonly FaberLoomExecutionRow[]>([])
    const loadedRuns = useLazy<readonly FaberLoomExecutionRow[]>(
      () => selected === null ? Promise.resolve({ ok: true, value: [] }) : executions(selected),
      [selected],
    )

    useEffect(() => {
      if (loadedRuns.kind === 'ready') setRuns(loadedRuns.value)
    }, [loadedRuns])

    const applyRun = (call: Promise<Result<readonly FaberLoomExecutionRow[]>>): void => {
      setMessage(null)
      void call
        .then((result) => { if (result.ok) setRuns(result.value); else setMessage(result.error.message) })
        .catch((cause: unknown) => { setMessage(String(cause)) })
    }

    useEffect(() => {
      // The draft owns the editor when it exists; otherwise the running
      // definition does. Loading the active version over a draft would make the
      // next save silently replace the proposal with the old definition.
      const candidate = draft.kind === 'ready' ? draft.value : undefined
      const active = detail.kind === 'ready' ? detail.value : undefined
      const source = candidate ?? active
      if (source === undefined) return
      setName(source.name)
      setIntent(source.intent)
      setTriggerKind(source.triggerKind)
      setTriggerMatch(source.triggerMatch ?? '')
      setSteps(source.steps)
      setExpectedResult(source.expectedResult)
      setPermissions(source.permissions.join(', '))
      setFailurePolicy(source.failurePolicy)
      setSpaceId(active?.spaceId ?? '')
      setMessage(null)
    }, [detail, draft])

    const columns: readonly Column<FaberLoomOverview['routines'][number]>[] = [
      { key: 'name', header: t('col.name'), cell: routine => <span className={styles.cellName}>{routine.name}</span> },
      { key: 'status', header: t('col.status'), cell: routine => <Chip>{t(routineStatusKey(routine.status))}</Chip> },
      {
        key: 'cloud',
        header: t('routines.cloud'),
        cell: routine => routine.cloud === undefined
          ? null
          : <Chip>{routine.cloud.cloudReady ? t('routines.cloudCloud') : t('routines.cloudPc')}</Chip>,
      },
    ]

    const editStep = (index: number, patch: Partial<FaberLoomRoutineStepRow>): void => {
      setSteps(steps.map((step, at) => at === index ? { ...step, ...patch } : step))
    }

    /** Open the inspector in create mode with empty fields. */
    const openDraft = (): void => {
      setDrafting(true)
      setSelected(null)
      setName('')
      setIntent('')
      setTriggerKind('manual')
      setTriggerMatch('')
      setSteps([])
      setExpectedResult('')
      setPermissions('')
      setFailurePolicy('review')
      setSpaceId('')
      setMessage(null)
    }

    const save = (): void => {
      setMessage(null)
      if (drafting) {
        createRoutine(name.trim().length === 0 ? t('routines.untitled') : name.trim(), spaceId.length === 0 ? null : spaceId)
        setDrafting(false)
        return
      }
      if (selected === null) return
      setSaving(true)
      void saveRoutine(selected, {
        name, intent,
        triggerKind,
        triggerMatch: triggerMatch.trim().length === 0 ? null : triggerMatch,
        steps,
        expectedResult,
        permissions: permissions.split(',').map(entry => entry.trim()).filter(entry => entry.length > 0),
        failurePolicy,
        spaceId: spaceId.length === 0 ? null : spaceId,
      })
        .then((result) => {
          if (!result.ok) { setMessage(result.error.message); return }
          setDraftReport(null)
          setReload(current => current + 1)
          setMessage(t('routines.draftSaved'))
        })
        .catch((cause: unknown) => { setMessage(String(cause)) })
        .finally(() => { setSaving(false) })
    }

    return (
      <Screen title={t('panel.routines.title')} subtitle={t('panel.routines.intro')}
        trailing={(
          <>
            <button className={styles.primary} type="button" onClick={openDraft}>{t('routines.newTitle')}</button>
          </>
        )}>
        <Feedback t={t} message={error ?? message} />
        <div className={styles.split}>
          <DataTable columns={columns} rows={rows} selectedId={selected} onSelect={(id) => { setDrafting(false); setSelected(id) }}
            emptyTitle={t('state.empty.title')} emptyText={t('state.empty.text')} labels={tableLabels(t)} />
          <Inspector title={drafting ? t('routines.newTitle') : detail.kind === 'ready' && detail.value !== undefined ? detail.value.name : t('routines.detail')}
            status={drafting || chosen === null ? undefined : <Chip>{t(routineStatusKey(chosen.status))}</Chip>}
            footer={selected === null && !drafting ? undefined : (
              <>
                <span className={styles.tools}>
                  {drafting ? null : (
                    <>
                      {chosen?.shared === true && chosen.canDelete !== true ? null : (
                        <button className={styles.danger} type="button" onClick={() => {
                          if (selected === null) return
                          setMessage(null)
                          void removeRoutine(selected)
                            .then((result) => { if (!result.ok) setMessage(result.error.message); else setSelected(null) })
                            .catch((cause: unknown) => { setMessage(String(cause)) })
                        }}>{t('action.delete')}</button>
                      )}
                      {chosen?.shared !== true ? (
                        <button className={styles.secondary} type="button" onClick={() => {
                          if (selected !== null) setRoutineVisibility(selected, chosen?.visibility === 'private' ? 'shared' : 'private')
                        }}>{chosen?.visibility === 'private' ? t('action.makeShared') : t('action.makePrivate')}</button>
                      ) : null}
                      {chosen?.status === 'active' ? (
                        <button className={styles.secondary} type="button" onClick={() => { if (selected !== null) setRoutineActive(selected, false) }}>{t('action.pause')}</button>
                      ) : (
                        <button className={styles.primary} type="button" onClick={() => { if (selected !== null) setRoutineActive(selected, true) }}>{t(chosen?.status === 'paused' ? 'action.resume' : 'action.activate')}</button>
                      )}
                      <button className={styles.primary} type="button" onClick={() => { if (selected !== null) applyRun(startRoutine(selected)) }}>{t('routines.start')}</button>
                      <button className={styles.secondary} type="button" onClick={() => { if (selected !== null) applyRun(tickRoutine(selected)) }}>{t('routines.tick')}</button>
                      {draft.kind === 'ready' && draft.value !== undefined ? (
                        <>
                          <button className={styles.secondary} type="button" onClick={() => {
                            if (selected === null) return
                            setMessage(null)
                            void testRoutineDraft(selected)
                              .then((result) => { if (result.ok) setDraftReport(result.value); else setMessage(result.error.message) })
                              .catch((cause: unknown) => { setMessage(String(cause)) })
                          }}>{t('routines.testDraft')}</button>
                          <button className={styles.primary} type="button" onClick={() => {
                            if (selected === null) return
                            setMessage(null)
                            void setRoutineActive(selected, true)
                              .then((result) => {
                                if (!result.ok) { setMessage(result.error.message); return }
                                setDraftReport(null)
                                setReload(current => current + 1)
                              })
                              .catch((cause: unknown) => { setMessage(String(cause)) })
                          }}>{t('routines.activateDraft')}</button>
                          <button className={styles.ghost} type="button" onClick={() => {
                            if (selected === null) return
                            setMessage(null)
                            void discardRoutineDraft(selected)
                              .then((result) => {
                                if (!result.ok) { setMessage(result.error.message); return }
                                setDraftReport(null)
                                setReload(current => current + 1)
                                setMessage(t('routines.draftDiscarded'))
                              })
                              .catch((cause: unknown) => { setMessage(String(cause)) })
                          }}>{t('routines.discardDraft')}</button>
                        </>
                      ) : null}
                    </>
                  )}
                </span>
                <span className={styles.tools}>
                  <button className={styles.ghost} type="button" onClick={() => { if (drafting) setDrafting(false); else setSelected(null) }}>{t('action.cancel')}</button>
                  <button className={styles.primary} type="button" disabled={saving} onClick={save}>{drafting ? t('action.create') : t('action.save')}</button>
                </span>
              </>
            )}>
            {selected === null && !drafting
              ? <StateBlock kind="empty" title={t('routines.selectTitle')} text={t('routines.selectText')} />
              : !drafting && detail.kind === 'loading'
                ? <StateBlock kind="loading" title={t('state.loading')} />
                : !drafting && detail.kind === 'error'
                  ? <StateBlock kind="error" title={t('state.error')} text={detail.message} />
                  : !drafting && detail.kind === 'ready' && detail.value === undefined
                    ? <StateBlock kind="empty" title={t('state.empty.title')} text={t('state.empty.text')} />
                    : (
                      <>
                        {!drafting && draft.kind === 'ready' && draft.value !== undefined ? (
                          <div className={styles.tableroCard} data-routine-draft>
                            <div className={styles.tableroCardHead}>
                              <strong>{t('routines.draftTitle', { version: String(draft.value.baseVersion) })}</strong>
                              <span className={styles.tableroWhy}>{t('routines.testHash', { hash: draft.value.hash.slice(0, 12) })}</span>
                            </div>
                            <p className={styles.tableroSub}>{t('routines.draftHint')}</p>
                            {draftReport === null || draftReport.hash !== draft.value.hash ? null : (
                              <div data-routine-test>
                                <strong>{t('routines.testTitle')}</strong>
                                {draftReport.cases.map((entry, index) => (
                                  <div className={styles.tableroSub} key={`case-${String(index)}`}>
                                    {t('routines.testCase', { index: String(index + 1) })}: {t('routines.testProposed')} {entry.proposed.status}
                                    {entry.actual === null
                                      ? ` · ${t('routines.testNoActual')}`
                                      : ` · ${t('routines.testActual')} ${entry.actual.status}`}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : null}
                        <Field label={t('routines.space')} hint={t('routines.spaceHint')}>
                          <select aria-label={t('routines.space')} value={spaceId} onChange={(event) => { setSpaceId(event.target.value) }}>
                            <option value="">{t('routines.noSpace')}</option>
                            {(overview?.spaces ?? []).map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
                          </select>
                        </Field>
                        {cloud === undefined ? null : (
                          <Field label={t('routines.cloud')} hint={t('routines.cloudHint')}>
                            <div className={styles.steps}>
                              <Chip>{cloud.cloudReady ? t('routines.cloudCloud') : t('routines.cloudPc')}</Chip>
                              <span className={styles.cellMuted}>{cloud.note}</span>
                            </div>
                          </Field>
                        )}
                        <Field label={t('field.name')}><input type="text" value={name} onChange={(event) => { setName(event.target.value) }} /></Field>
                        <Field label={t('field.intent')} hint={t('routines.intentHint')}><textarea value={intent} onChange={(event) => { setIntent(event.target.value) }} /></Field>
                        <Field label={t('field.trigger')}>
                          <div className={styles.grid2}>
                            <select value={triggerKind} onChange={(event) => { setTriggerKind(event.target.value) }}>
                              <option value="manual">{t('routines.triggerManual')}</option>
                              <option value="email">{t('routines.triggerEmail')}</option>
                              <option value="event">{t('routines.triggerEvent')}</option>
                              <option value="date">{t('routines.triggerDate')}</option>
                              <option value="recurrence">{t('routines.triggerRecurrence')}</option>
                            </select>
                            <input type="text" value={triggerMatch} placeholder={t('routines.triggerMatchPlaceholder')} onChange={(event) => { setTriggerMatch(event.target.value) }} />
                          </div>
                        </Field>
                        <Field label={t('field.steps')}>
                          <div className={styles.steps}>
                            {steps.map((step, index) => (
                              <div className={styles.stepRow} key={`${step.id}-${String(index)}`}>
                                <span className={styles.stepIndex}>{index + 1}</span>
                                <input type="text" value={step.instruction} aria-label={t('field.instruction')} onChange={(event) => { editStep(index, { instruction: event.target.value }) }} />
                                <input type="text" value={step.handler} aria-label={t('field.handler')} onChange={(event) => { editStep(index, { handler: event.target.value }) }} />
                                <input type="text" value={step.waitFor ?? ''} aria-label={t('field.waitFor')} placeholder={t('routines.waitPlaceholder')} onChange={(event) => { editStep(index, { waitFor: event.target.value.length === 0 ? null : event.target.value }) }} />
                                <label className={styles.stepFlag}>
                                  <input type="checkbox" checked={step.effect} onChange={(event) => { editStep(index, { effect: event.target.checked }) }} />
                                  {t('field.effect')}
                                </label>
                                <button className={styles.rowAction} type="button" aria-label={t('action.remove')} onClick={() => { setSteps(steps.filter((_, at) => at !== index)) }}>−</button>
                              </div>
                            ))}
                            <button className={styles.secondary} type="button" onClick={() => {
                              const id = `step-${String(Date.now()).slice(-6)}`
                              setSteps([...steps, { id, instruction: '', handler: 'agent', dependsOn: [], waitFor: null, effect: false }])
                            }}>{t('routines.addStep')}</button>
                          </div>
                        </Field>
                        <Field label={t('field.expectedResult')}><textarea value={expectedResult} onChange={(event) => { setExpectedResult(event.target.value) }} /></Field>
                        <Field label={t('field.permissions')} hint={t('routines.permissionsHint')}>
                          <input type="text" value={permissions} onChange={(event) => { setPermissions(event.target.value) }} />
                        </Field>
                        <Field label={t('field.failurePolicy')}>
                          <select value={failurePolicy} onChange={(event) => { setFailurePolicy(event.target.value) }}>
                            <option value="review">{t('routines.failReview')}</option>
                            <option value="stop">{t('routines.failStop')}</option>
                            <option value="continue">{t('routines.failContinue')}</option>
                          </select>
                        </Field>
                        <Field label={t('field.executions')} hint={t('routines.executionsHint')}>
                          <RoutineRuns t={t} runs={runs}
                            onReconcile={(runId) => { applyRun(reconcileExecution(runId)) }}
                            onCancelEffect={(runId, stepId) => { applyRun(cancelExecutionEffect(runId, stepId)) }} />
                        </Field>
                      </>
                    )}
          </Inspector>
        </div>
      </Screen>
    )
  }
}

/** Memoria: the owner's rows from the agent-memory server plus the recall form. */
function memoryScreen() {
  return function FaberloomMemory(props: ScreenProps) {
    const { t, remember, spaceMemory, deleteSpaceMemory, setMemoryVisibility, openSession } = props
    const { overview, error } = useOverview(props)
    const [draft, setDraft] = useState('')
    const [spaceId, setSpaceId] = useState('')
    const [selected, setSelected] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [reload, setReload] = useState(0)
    const memory = useLazy<readonly FaberLoomSpaceMemoryRow[]>(
      () => spaceMemory(spaceId.length === 0 ? undefined : spaceId),
      [spaceId, reload],
    )
    const rows = memory.kind === 'ready' ? memory.value : []
    const chosen = rows.find(row => row.id === selected) ?? null
    // A memory that a finished turn captured carries that Session, and its text
    // is the turn distilled, so the conversation is the evidence behind the row.
    // The list names it; a Session this host no longer lists reads as gone
    // instead of offering an action that cannot run.
    const sourceSessionId = chosen?.sessionId ?? null
    const sourceSession = props.useSessions(state => sourceSessionId === null
      ? null
      : state.byId[sourceSessionId as never] ?? null)
    // A space that no longer exists is named as deleted instead of leaking its
    // id: the memory outlives the space, so its origin must read as history.
    const spaceNames = (ids: readonly string[]): string => ids.length === 0
      ? t('spaces.noSpace')
      : ids.map(id => (overview?.spaces ?? []).find(space => space.id === id)?.title ?? t('memory.deletedSpace')).join(', ')

    /** One-line preview so a row stays a row; the modal carries the full text. */
    const snippet = (text: string): string => {
      const flat = text.replace(/\s+/g, ' ').trim()
      return flat.length <= 120 ? flat : `${flat.slice(0, 120).trimEnd()}…`
    }

    /** Coarse origin of one entry, derived from its own opening words. */
    const kindOf = (text: string): string =>
      text.startsWith('Correo «') ? t('memory.type.email')
        : text.startsWith('Documento «') ? t('memory.type.document')
          : t('memory.type.note')

    const columns: readonly Column<FaberLoomSpaceMemoryRow>[] = [
      { key: 'text', header: t('col.text'), cell: row => <span className={styles.cellName}>{snippet(row.text)}</span> },
      { key: 'type', header: t('col.type'), cell: row => <Chip>{kindOf(row.text)}</Chip> },
      { key: 'space', header: t('col.space'), cell: row => <span className={styles.cellMuted}>{spaceNames(row.spaceIds)}</span> },
      { key: 'at', header: t('col.date'), cell: row => <span className={styles.cellData}>{row.createdAt}</span> },
    ]

    return (
      <Screen title={t('panel.memory.title')} subtitle={t('panel.memory.intro')}
        trailing={(
          <>
            <select className={styles.paneSearch} style={{ width: 220, padding: '8px 10px' }} value={spaceId} aria-label={t('col.space')}
              onChange={(event) => { setSpaceId(event.target.value); setSelected(null) }}>
              <option value="">{t('memory.allSpaces')}</option>
              {(overview?.spaces ?? []).map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
            </select>
            <input className={styles.paneSearch} style={{ width: 240, padding: '8px 10px' }} value={draft} placeholder={t('panel.memory.rememberPlaceholder')} onChange={(event) => { setDraft(event.target.value) }} />
            <button className={styles.primary} type="button" onClick={() => {
              if (draft.trim().length === 0) { setMessage(t('state.needsText')); return }
              setMessage(null)
              remember(draft.trim(), spaceId.length === 0 ? null : spaceId)
              setDraft('')
              setReload(value => value + 1)
            }}>{t('action.remember')}</button>
          </>
        )}>
        <Feedback t={t} message={error ?? message} />
        <p className={styles.hint}>{t('state.memoryPending')}</p>
        {memory.kind === 'loading'
          ? <StateBlock kind="loading" title={t('state.loading')} />
          : memory.kind === 'error'
            ? <StateBlock kind="error" title={t('state.error')} text={memory.message} />
            : <DataTable columns={columns} rows={rows} selectedId={selected} onSelect={setSelected}
              emptyTitle={t('state.empty.title')} emptyText={t('state.empty.memory')} labels={tableLabels(t)} />}
        <Modal open={chosen !== null} onClose={() => { setSelected(null) }} title={t('memory.detailTitle')} closeLabel={t('action.close')}
          footer={(
            <>
              <button className={styles.ghost} type="button" onClick={() => { setSelected(null) }}>{t('action.close')}</button>
              {chosen !== null && chosen.shared !== true ? (
                <button className={styles.secondary} type="button" onClick={() => {
                  setMessage(null)
                  void setMemoryVisibility(chosen.id, chosen.visibility === 'private' ? 'shared' : 'private').then((result) => {
                    if (!result.ok) { setMessage(result.error.message); return }
                    setReload(value => value + 1)
                  }).catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{chosen.visibility === 'private' ? t('action.makeShared') : t('action.makePrivate')}</button>
              ) : null}
              {chosen?.shared === true && chosen.canDelete !== true ? null : (
                <button className={styles.danger} type="button" onClick={() => {
                  if (chosen === null) return
                  setMessage(null)
                  void deleteSpaceMemory(chosen.id).then((result) => {
                    if (!result.ok) { setMessage(result.error.message); return }
                    setSelected(null)
                    setReload(value => value + 1)
                  }).catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{t('memory.delete')}</button>
              )}
            </>
          )}>
          {/* A row rather than a Field: this one can hold a button, and a button
              inside a label takes the whole field as its accessible name. */}
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('field.origin')}</span>
            {sourceSessionId === null
              ? <span className={styles.cellMuted}>{kindOf(chosen?.text ?? '')}</span>
              : sourceSession === null
                ? <span className={styles.cellMuted}>{t('memory.conversationGone')}</span>
                : (
                  <span className={styles.tools}>
                    <span className={styles.cellMuted}>{sourceSession.displayTitle}</span>
                    <button className={styles.secondary} type="button"
                      onClick={() => { openSession(sourceSession.id) }}>{t('memory.openConversation')}</button>
                  </span>
                )}
          </div>
          <Field label={t('memory.fullText')}><span className={styles.cellMuted}>{chosen?.text ?? ''}</span></Field>
          <Field label={t('col.space')}><span className={styles.cellMuted}>{chosen === null ? '' : spaceNames(chosen.spaceIds)}</span></Field>
          <Field label={t('field.date')}><span className={styles.cellMuted}>{chosen?.createdAt ?? ''}</span></Field>
          <p className={styles.hint}>{t('memory.deleteHint')}</p>
        </Modal>
        <TeachingsBlock
          t={t}
          teachings={props.teachings}
          saveTeaching={props.saveTeaching}
          activateTeaching={props.activateTeaching}
          teachingHealth={props.teachingHealth}
          editTeaching={props.editTeaching}
          revokeTeaching={props.revokeTeaching}
          discardTeaching={props.discardTeaching}
          mergeTeachings={props.mergeTeachings}
          curationReport={props.curationReport}
          performance={props.performance}
        />
      </Screen>
    )
  }
}

/** The versioned teachings registry, beside the agent-memory rows. */
function TeachingsBlock(props: {
  readonly t: ScreenProps['t']
  readonly teachings: ScreenProps['teachings']
  readonly saveTeaching: ScreenProps['saveTeaching']
  readonly activateTeaching: ScreenProps['activateTeaching']
  readonly teachingHealth: ScreenProps['teachingHealth']
  readonly editTeaching: ScreenProps['editTeaching']
  readonly revokeTeaching: ScreenProps['revokeTeaching']
  readonly discardTeaching: ScreenProps['discardTeaching']
  readonly mergeTeachings: ScreenProps['mergeTeachings']
  readonly curationReport: ScreenProps['curationReport']
  readonly performance: ScreenProps['performance']
}) {
  const { t, teachings, saveTeaching, activateTeaching, teachingHealth, editTeaching, revokeTeaching, performance } = props
  const { discardTeaching, mergeTeachings, curationReport } = props
  const [rows, setRows] = useState<readonly FaberLoomTeachingRow[]>([])
  const [health, setHealth] = useState<FaberLoomTeachingHealthRow | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [draftScope, setDraftScope] = useState('space')
  const [draftText, setDraftText] = useState('')
  const [draftTask, setDraftTask] = useState('')
  const [editText, setEditText] = useState('')
  const [editReason, setEditReason] = useState('')
  const [evidence, setEvidence] = useState<string | null>(null)
  const [fSpace, setFSpace] = useState('')
  const [fAgent, setFAgent] = useState('')
  const [fTask, setFTask] = useState('')
  const [report, setReport] = useState<FaberLoomCurationReportRow | null>(null)
  const [mergeWith, setMergeWith] = useState('')
  const [mergeText, setMergeText] = useState('')

  const loadHealth = (): void => {
    void teachingHealth().then((result) => { if (result.ok) setHealth(result.value) }).catch(() => { /* health is optional */ })
    void curationReport().then((result) => { if (result.ok) setReport(result.value) }).catch(() => { /* report is optional */ })
  }

  const apply = (result: Result<readonly FaberLoomTeachingRow[]>): void => {
    if (result.ok) { setRows(result.value); loadHealth() } else setMessage(result.error.message)
  }

  // G5 · la vista Memoria filtra por espacio, agente y tarea; las enseñanzas de
  // FaberLoom son la fuente canónica y la memoria externa se muestra aparte.
  const load = (): void => {
    setMessage(null)
    void teachings(fSpace, fAgent, fTask).then(apply).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  useEffect(() => {
    let live = true
    void teachings().then((result) => { if (live) apply(result) }).catch((cause: unknown) => { if (live) setMessage(String(cause)) })
    void teachingHealth().then((result) => { if (live && result.ok) setHealth(result.value) }).catch(() => { /* health is optional */ })
    return () => { live = false }
  }, [])

  const chosen = rows.find(row => row.id === selected) ?? null

  useEffect(() => {
    if (chosen === null) { setEditText(''); setEvidence(null); return }
    setEditText(chosen.text)
    setEditReason('')
    let live = true
    void performance(undefined, chosen.task ?? undefined).then((result) => {
      if (!live || !result.ok) return
      const summary = result.value
      setEvidence(`${t('executions.approved')} ${String(summary.approved)} · ${t('executions.corrected')} ${String(summary.corrected)} · ${t('executions.correctionRate')} ${summary.correctionRate === null ? t('agents.costUnknown') : summary.correctionRate.toFixed(2)}`)
    }).catch(() => { /* evidence is optional */ })
    return () => { live = false }
  }, [selected, rows.length])

  const columns: readonly Column<FaberLoomTeachingRow>[] = [
    { key: 'text', header: t('col.text'), cell: row => <span className={styles.cellName}>{row.text}</span> },
    { key: 'scope', header: t('field.scope'), cell: row => <Chip>{row.scope}</Chip> },
    { key: 'status', header: t('col.status'), cell: row => <span className={styles.cellMuted}>{`${row.status} · ${t('routines.versionShort')}${String(row.version)}`}</span> },
  ]

  return (
    <section className={styles.steps}>
      <Toolbar title={t('teachings.title')} subtitle={t('teachings.intro')} />
      <Feedback t={t} message={message} />
      {health !== null && (
        <p className={styles.hint}>
          {`${t('teachings.candidates')} ${String(health.candidates)} · ${t('teachings.active')} ${String(health.active)} · ${t('teachings.revoked')} ${String(health.revoked)} · ${t('teachings.captureFailures')} ${String(health.captureFailures)}`}
        </p>
      )}
      {health?.lastCaptureFailure !== null && health?.lastCaptureFailure !== undefined && (
        <p className={styles.hint}>{`${t('teachings.captureFailure')} ${health.lastCaptureFailure.source}: ${health.lastCaptureFailure.detail}`}</p>
      )}
      {report !== null && (
        <p className={styles.hint}>
          {`${t('curation.proposals')} ${String(report.proposals)} · ${t('curation.approved')} ${String(report.approved)} · ${t('curation.discarded')} ${String(report.discarded)} · ${t('curation.revoked')} ${String(report.revoked)} · ${t('curation.used')} ${String(report.used.teachings)} · ${t('curation.corrections')} ${String(report.corrections.total)}`}
          {report.repeated.cases > 0 && report.repeated.unknown !== null ? ` · ${t('curation.repeatedUnknown')}` : ''}
        </p>
      )}
      <div className={styles.grid2}>
        <input type="text" value={fSpace} placeholder={t('teachings.filterSpace')} onChange={(event) => { setFSpace(event.target.value) }} />
        <div className={styles.grid2}>
          <input type="text" value={fAgent} placeholder={t('teachings.filterAgent')} onChange={(event) => { setFAgent(event.target.value) }} />
          <input type="text" value={fTask} placeholder={t('teachings.filterTask')} onChange={(event) => { setFTask(event.target.value) }} />
        </div>
        <button className={styles.secondary} type="button" onClick={load}>{t('teachings.filter')}</button>
      </div>
      <div className={styles.grid2}>
        <input type="text" value={draftText} placeholder={t('teachings.newText')} onChange={(event) => { setDraftText(event.target.value) }} />
        <div className={styles.grid2}>
          <select value={draftScope} onChange={(event) => { setDraftScope(event.target.value) }}>
            <option value="space">{t('teachings.scopeSpace')}</option>
            <option value="agent">{t('teachings.scopeAgent')}</option>
            <option value="skill">{t('teachings.scopeSkill')}</option>
            <option value="global">{t('teachings.scopeGlobal')}</option>
          </select>
          <input type="text" value={draftTask} placeholder={t('teachings.task')} onChange={(event) => { setDraftTask(event.target.value) }} />
        </div>
        <button className={styles.primary} type="button" disabled={draftText.trim().length === 0} onClick={() => {
          setMessage(null)
          void saveTeaching({ scope: draftScope, text: draftText.trim(), source: t('teachings.sourceUser'), task: draftTask, activate: true })
            .then((result) => { apply(result); if (result.ok) { setDraftText(''); setDraftTask('') } })
            .catch((cause: unknown) => { setMessage(String(cause)) })
        }}>{t('teachings.record')}</button>
      </div>
      <div className={styles.split}>
        <DataTable columns={columns} rows={rows} selectedId={selected} onSelect={setSelected}
          emptyTitle={t('teachings.empty')} emptyText={t('teachings.emptyText')} labels={tableLabels(t)} />
        <Inspector title={chosen === null ? t('teachings.detail') : chosen.task ?? chosen.scope}
          status={chosen === null ? undefined : <Chip>{chosen.status}</Chip>}
          footer={chosen === null ? undefined : (
            <span className={styles.tools}>
              <button className={styles.secondary} type="button" disabled={chosen.status !== 'candidate'}
                onClick={() => {
                  setMessage(null)
                  void activateTeaching(chosen.id, chosen.version).then(apply).catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{t('teachings.activate')}</button>
              <button className={styles.primary} type="button" disabled={editText.trim().length === 0 || chosen.status === 'revoked'}
                onClick={() => {
                  setMessage(null)
                  void editTeaching(chosen.id, editText.trim(), editReason.trim().length === 0 ? t('teachings.reasonDefault') : editReason.trim())
                    .then(apply)
                    .catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{t('action.save')}</button>
              <button className={styles.danger} type="button" disabled={chosen.status === 'revoked'}
                onClick={() => {
                  setMessage(null)
                  void revokeTeaching(chosen.id).then(apply).catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{t('teachings.revoke')}</button>
              <button className={styles.danger} type="button" disabled={chosen.status === 'discarded'}
                onClick={() => {
                  setMessage(null)
                  void discardTeaching(chosen.id, t('curation.discardReason'))
                    .then(apply).catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{t('curation.discard')}</button>
            </span>
          )}>
          {chosen === null
            ? <StateBlock kind="empty" title={t('teachings.selectTitle')} text={t('teachings.selectText')} />
            : (
              <>
                <Field label={t('field.text')}><textarea value={editText} onChange={(event) => { setEditText(event.target.value) }} /></Field>
                <Field label={t('curation.merge')} hint={t('curation.mergeHint')}>
                  <div className={styles.grid2}>
                    <select value={mergeWith} onChange={(event) => {
                      const id = event.target.value
                      setMergeWith(id)
                      const other = rows.find(row => row.id === id)
                      setMergeText(other === undefined ? '' : `${chosen.text}\n${other.text}`)
                    }}>
                      <option value="">—</option>
                      {rows.filter(row => row.id !== chosen.id && row.status === 'active').map(row => (
                        <option key={row.id} value={row.id}>{row.text.slice(0, 60)}</option>
                      ))}
                    </select>
                    <button className={styles.secondary} type="button"
                      disabled={mergeWith.length === 0 || mergeText.trim().length === 0}
                      onClick={() => {
                        setMessage(null)
                        void mergeTeachings([chosen.id, mergeWith], mergeText, t('curation.mergeReason'))
                          .then((result) => { apply(result); setMergeWith(''); setMergeText('') })
                          .catch((cause: unknown) => { setMessage(String(cause)) })
                      }}>{t('curation.mergeAction')}</button>
                  </div>
                  <textarea rows={2} value={mergeText} onChange={(event) => { setMergeText(event.target.value) }} />
                </Field>
                <Field label={t('teachings.reason')} hint={t('teachings.reasonHint')}>
                  <input type="text" value={editReason} onChange={(event) => { setEditReason(event.target.value) }} />
                </Field>
                <Field label={t('field.scope')}><span className={styles.cellMuted}>{`${chosen.scope} · ${t('routines.versionShort')}${String(chosen.version)}`}</span></Field>
                <Field label={t('teachings.source')}><span className={styles.cellMuted}>{`${chosen.source} · ${chosen.author}`}</span></Field>
                <Field label={t('teachings.uses')}><span className={styles.cellMuted}>{String(chosen.uses.length)}</span></Field>
                <Field label={t('executions.evidenceFor')}><span className={styles.cellMuted}>{evidence ?? t('state.loading')}</span></Field>
              </>
            )}
        </Inspector>
      </div>
    </section>
  )
}

/**
 * The localized chip label of one row's kind.
 * @param t - the locale seat.
 * @param row - the row to label.
 * @returns the localized kind text.
 */
function connectionKindLabel(t: ScreenProps['t'], row: ConnectionRow): string {
  switch (row.kind) {
    case 'imap': return t('connections.imap')
    case 'smtp': return t('connections.smtp')
    case 'backup': return t('connections.backup')
    case 'mcp': return t('connections.mcpChip')
  }
}

/**
 * The security cell of one row: an MCP server is secure exactly when its URL is
 * HTTPS, a backup carries no transport, and a mail row shows its TLS mode.
 * @param t - the locale seat.
 * @param row - the row to project.
 * @returns the chip or muted text the table shows.
 */
function connectionSecurityCell(t: ScreenProps['t'], row: ConnectionRow): ReactNode {
  if (row.kind === 'backup') return <span className={styles.cellMuted}>{t('cell.none')}</span>
  if (row.kind === 'mcp') {
    const secure = (row.mcp.url ?? '').startsWith('https://') && isHttpUrl(row.mcp.url ?? '')
    return <Chip tone={secure ? 'accent' : 'muted'}>{secure ? t('connections.modeTls') : t('connections.modeNone')}</Chip>
  }
  return (
    <Chip tone={row.connection.secure === true || row.connection.starttls ? 'accent' : 'muted'}>
      {row.connection.secure === true
        ? t('connections.modeTls')
        : row.connection.starttls ? t('connections.modeStarttls') : t('connections.modeNone')}
    </Chip>
  )
}

/** Conexiones: per-user integrations, independent of the MWT.ONE MCP. */
function connectionsScreen() {
  return function FaberloomConnections(props: ScreenProps) {
    const {
      t, connections, saveConnection, removeConnection, probeConnection,
      mcpServers, saveMcpServer, removeMcpServer, probeMcpServer, spaceConnections,
    } = props
    const overviewState = useOverview(props)
    const [list, setList] = useState<readonly FaberLoomConnection[] | null>(null)
    const [servers, setServers] = useState<readonly FaberLoomMcpServerRow[] | null>(null)
    const [selected, setSelected] = useState<string | null>(null)
    const [editorOpen, setEditorOpen] = useState(false)
    const [message, setMessage] = useState<string | null>(null)
    const [probe, setProbe] = useState<{
      state: 'probing' | 'ok' | 'fail'
      text: string
      /** The tools a successful MCP probe registered, for the bounded list. */
      tools?: readonly FaberLoomMcpProbeTool[]
    } | null>(null)
    const [kind, setKind] = useState<'imap' | 'smtp' | 'backup' | 'mcp'>('imap')
    const [label, setLabel] = useState('')
    const [host, setHost] = useState('')
    const [port, setPort] = useState('993')
    const [secure, setSecure] = useState(true)
    const [starttls, setStarttls] = useState(false)
    const [username, setUsername] = useState('')
    const [secret, setSecret] = useState('')
    const [mcpUrl, setMcpUrl] = useState('')
    const [credentialName, setCredentialName] = useState('Authorization')
    const [destination, setDestination] = useState('')
    const [retention, setRetention] = useState('30')

    const rows: readonly ConnectionRow[] = useMemo(() => [
      ...(list ?? []).map((row): ConnectionRow => ({ id: row.id, kind: row.kind, connection: row })),
      ...(servers ?? []).map((row): ConnectionRow => ({ id: `${MCP_ROW_PREFIX}${row.name}`, kind: 'mcp', mcp: row })),
    ], [list, servers])
    const chosen = rows.find(row => row.id === selected) ?? null

    useEffect(() => {
      let live = true
      // The MCP registry is a second read of the same table: a deployment without
      // it still lists every connection, and its own failure is reported once.
      void Promise.all([connections(), mcpServers()]).then(([connectionResult, serverResult]) => {
        if (!live) return
        if (connectionResult.ok) setList(connectionResult.value)
        else { setList([]); setMessage(connectionResult.error.message) }
        if (serverResult.ok) setServers(serverResult.value)
        else { setServers([]); setMessage(serverResult.error.message) }
      }).catch((cause: unknown) => {
        if (!live) return
        setList([])
        setServers([])
        setMessage(String(cause))
      })
      return () => { live = false }
    }, [])

    // Load the selected row into the form and verify a mail connection right
    // away: a real login is the only way to know the stored credentials still
    // work, and the user should not have to ask for the test. An MCP row keeps
    // its stored credential in the secure store, so it is never probed unasked.
    useEffect(() => {
      if (chosen === null) return
      setMessage(null)
      setSecret('')
      if (chosen.kind === 'mcp') {
        setKind('mcp')
        setLabel(chosen.mcp.name)
        setMcpUrl(chosen.mcp.url ?? chosen.mcp.target)
        setCredentialName(chosen.mcp.headers[0]?.name ?? 'Authorization')
        setProbe(null)
        return
      }
      setKind(chosen.kind)
      setLabel(chosen.connection.label)
      setHost(chosen.connection.host ?? '')
      setPort(chosen.connection.port === null ? (chosen.kind === 'smtp' ? '465' : '993') : String(chosen.connection.port))
      setSecure(chosen.connection.secure !== false)
      setStarttls(chosen.connection.starttls)
      setUsername(chosen.connection.username ?? '')
      setDestination(chosen.connection.destination ?? '')
      setRetention(chosen.connection.retentionDays === null ? '30' : String(chosen.connection.retentionDays))
      if (chosen.kind === 'imap' || chosen.kind === 'smtp') runProbe(chosen.connection.id)
      else setProbe(null)
    }, [chosen])

    /** Run the real connection test and keep its outcome in the panel. */
    const runProbe = (id: string): void => {
      setProbe({ state: 'probing', text: t('connections.probing') })
      void probeConnection(id).then((result) => {
        // `result.ok` is the Remote call; `result.value.ok` is the probe itself.
        if (!result.ok) { setProbe({ state: 'fail', text: `${t('connections.probeFail')}: ${result.error.message}` }); return }
        setProbe(result.value.ok
          ? { state: 'ok', text: `${t('connections.probeOk')}: ${result.value.detail}` }
          : { state: 'fail', text: `${t('connections.probeFail')}: ${result.value.detail}` })
      }).catch((cause: unknown) => { setProbe({ state: 'fail', text: String(cause) }) })
    }

    /**
     * The header tuple the form's credential produces, or undefined when this
     * edit carries no new value. The value lives only in this call: the registry
     * writes it to the secure store and every read reports its presence only.
     */
    const mcpHeaderValues = (): Record<string, string> | undefined => {
      const value = secret.trim()
      if (value.length === 0) return undefined
      const name = credentialName.trim().length === 0 ? 'Authorization' : credentialName.trim()
      return { [name]: bearerCredential(value) }
    }

    /** Test the MCP candidate in the form and report how many tools it offers. */
    const runMcpProbe = (): void => {
      const name = mcpServerId(label)
      if (name.length === 0) { setMessage(t('connections.mcpInvalidName')); return }
      const headers = mcpHeaderValues()
      setProbe({ state: 'probing', text: t('connections.probing') })
      void probeMcpServer({
        name,
        transport: 'streamable-http',
        url: mcpUrl.trim(),
        ...headers === undefined ? {} : { headers },
      }).then((result) => {
        if (!result.ok) { setProbe({ state: 'fail', text: `${t('connections.probeFail')}: ${result.error.message}` }); return }
        setProbe(result.value.ok
          ? {
            state: 'ok',
            text: t('connections.mcpProbeOk', { count: String(result.value.tools.length) }),
            tools: result.value.toolInfo ?? [],
          }
          : { state: 'fail', text: `${t('connections.probeFail')}: ${result.value.detail}` })
      }).catch((cause: unknown) => { setProbe({ state: 'fail', text: String(cause) }) })
    }

    const apply = (result: Result<readonly FaberLoomConnection[]>): void => {
      if (result.ok) setList(result.value)
      else setMessage(result.error.message)
    }

    /**
     * Save the MCP candidate through the registry. The typed name derives the
     * server's identifier, which is its tool namespace, so a rename produces a
     * different server; the row is selected afterwards so the panel shows its
     * stored state.
     */
    const saveMcp = (): void => {
      const problem = mcpDraftProblem(label, mcpUrl)
      if (problem !== null) { setMessage(t(problem)); return }
      const name = mcpServerId(label)
      const headers = mcpHeaderValues()
      void saveMcpServer({
        name,
        transport: 'streamable-http',
        url: mcpUrl.trim(),
        ...headers === undefined ? {} : { headers },
      }).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setServers(result.value)
        setSecret('')
        setProbe(null)
        setSelected(`${MCP_ROW_PREFIX}${name}`)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Remove one MCP server and its stored credentials. */
    const removeMcp = (name: string): void => {
      setMessage(null)
      void removeMcpServer(name).then((result) => {
        if (!result.ok) { setMessage(result.error.message); return }
        setServers(result.value)
        setSelected(null)
      }).catch((cause: unknown) => { setMessage(String(cause)) })
    }

    /** Open the editor on a fresh record: a new connection must not inherit the last one's values. */
    const startNewConnection = (): void => {
      setSelected(null)
      setMessage(null)
      setProbe(null)
      setKind('imap')
      setLabel('')
      setHost('')
      setPort('993')
      setSecure(true)
      setStarttls(false)
      setUsername('')
      setSecret('')
      setMcpUrl('')
      setCredentialName('Authorization')
      setDestination('')
      setRetention('30')
      setEditorOpen(true)
    }

    const save = (): void => {
      setMessage(null)
      if (kind === 'mcp') { saveMcp(); return }
      const defaultLabel = kind === 'imap' ? t('connections.mailLabel') : kind === 'smtp' ? t('connections.smtpLabel') : t('connections.backupLabel')
      const effectiveLabel = label.trim().length === 0 ? defaultLabel : label.trim()
      void saveConnection({
        ...selected === null ? {} : { id: selected },
        kind,
        label: effectiveLabel,
        ...kind === 'imap' || kind === 'smtp'
          ? { host, port: Number(port), secure, starttls, username, ...secret.length === 0 ? {} : { secret } }
          : { destination, retentionDays: Number(retention) },
      })
        .then((result) => {
          apply(result)
          if (!result.ok || kind === 'backup') return
          // Select what was just saved so the automatic test runs against it.
          const saved = result.value.find(row => row.kind === kind && row.label === effectiveLabel)
          if (saved !== undefined) setSelected(saved.id)
        })
        .catch((cause: unknown) => { setMessage(String(cause)) })
    }

    const mcpProblem = kind === 'mcp' ? mcpDraftProblem(label, mcpUrl) : null
    // The identifier the typed name saves under, shown only when derivation
    // changes it, so the owner sees the namespace its tools will carry.
    const mcpIdentifier = mcpServerId(label)
    const mcpNameHint = kind === 'mcp' && mcpIdentifier.length > 0 && mcpIdentifier !== label.trim()
      ? t('connections.mcpNameHint', { id: mcpIdentifier })
      : undefined

    const columns: readonly Column<ConnectionRow>[] = [
      {
        key: 'label',
        header: t('col.name'),
        cell: (row) => {
          if (row.kind === 'mcp') return <span className={styles.cellName}>{row.mcp.name}</span>
          return (
            <span className={styles.cellName}>
              {row.connection.label}
              {row.kind !== 'backup' && row.connection.primary
                ? <span className={styles.chips}> <Chip tone="accent">{t('connections.primary')}</Chip></span>
                : null}
            </span>
          )
        },
      },
      {
        key: 'kind',
        header: t('col.kind'),
        cell: row => <Chip tone={row.kind === 'backup' ? 'muted' : 'accent'}>{connectionKindLabel(t, row)}</Chip>,
      },
      {
        key: 'security',
        header: t('col.security'),
        cell: row => connectionSecurityCell(t, row),
      },
      {
        key: 'target',
        header: t('col.target'),
        cell: (row) => {
          if (row.kind === 'mcp') return <span className={styles.cellMuted}>{row.mcp.url ?? row.mcp.target}</span>
          if (row.kind === 'backup') return <span className={styles.cellMuted}>{row.connection.destination ?? ''}</span>
          return (
            <span className={styles.cellMuted}>
              {[row.connection.username, row.connection.host].filter(part => part !== null && part.length > 0).join(' · ')}
            </span>
          )
        },
      },
    ]

    return (
      <Screen title={t('panel.connections.title')} subtitle={t('panel.connections.intro')}
        trailing={<button className={styles.primary} type="button" onClick={startNewConnection}>{t('connections.new')}</button>}>
        <Feedback t={t} message={message} />
        {rows.length === 0 && (list === null || servers === null)
          ? <StateBlock kind="loading" title={t('state.loading')} />
          : <DataTable columns={columns} rows={rows} selectedId={selected}
            onSelect={(id) => { setSelected(id); setEditorOpen(true) }}
            emptyTitle={t('connections.emptyTitle')} emptyText={t('connections.emptyText')} labels={tableLabels(t)} />}
        <SpaceConnectionsSection
          t={t}
          spaces={(overviewState.overview?.spaces ?? []).map(space => ({ id: space.id, title: space.title }))}
          spacesLoading={overviewState.overview === null && overviewState.error === null}
          spacesError={overviewState.error}
          api={spaceConnections}
        />
        <Modal
          open={editorOpen}
          onClose={() => { setEditorOpen(false) }}
          title={chosen === null ? t('connections.newTitle') : chosen.kind === 'mcp' ? chosen.mcp.name : chosen.connection.label}
          closeLabel={t('action.close')}
          className={styles.panelDialog ?? ''}
          footer={(
            <>
              {chosen === null ? null : (
                <button className={styles.danger} type="button" onClick={() => {
                  if (chosen.kind === 'mcp') {
                    removeMcp(chosen.mcp.name)
                    setEditorOpen(false)
                    return
                  }
                  void removeConnection(chosen.connection.id).then(apply)
                  setSelected(null)
                  setEditorOpen(false)
                }}>{t('action.delete')}</button>
              )}
              {chosen === null && kind !== 'mcp' ? null : (
                <button className={styles.secondary} type="button" onClick={() => {
                  // A saved mail connection has an id to test; an MCP candidate is
                  // tested from the form, because its credential never comes back.
                  if (chosen !== null && chosen.kind !== 'mcp') { runProbe(chosen.connection.id); return }
                  runMcpProbe()
                }}>{t('connections.probe')}</button>
              )}
              {chosen === null || chosen.kind === 'mcp' || chosen.kind === 'backup' || chosen.connection.primary ? null : (
                <button className={styles.secondary} type="button" onClick={() => {
                  setMessage(null)
                  void saveConnection({ id: chosen.connection.id, kind: chosen.kind, label: chosen.connection.label, primary: true })
                    .then(apply)
                    .catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{t(chosen.kind === 'smtp' ? 'connections.makePrimarySmtp' : 'connections.makePrimary')}</button>
              )}
              <button className={styles.ghost} type="button" onClick={() => { setEditorOpen(false) }}>{t('action.close')}</button>
              <button className={styles.primary} type="button" disabled={mcpProblem !== null} onClick={save}>{t('action.save')}</button>
            </>
          )}>
          <Field label={t('field.kind')}>
            <select value={kind} onChange={(event) => {
              const raw = event.target.value
              const next = raw === 'smtp' ? 'smtp' as const : raw === 'backup' ? 'backup' as const : raw === 'mcp' ? 'mcp' as const : 'imap' as const
              setKind(next)
              // Follow each protocol's usual default port on a kind switch.
              if (next === 'smtp' && (port === '993' || port === '143')) { setPort('465'); setSecure(true); setStarttls(false) }
              if (next === 'imap' && (port === '465' || port === '587' || port === '25')) { setPort('993'); setSecure(true); setStarttls(false) }
            }}>
              <option value="imap">{t('connections.imap')}</option>
              <option value="smtp">{t('connections.smtp')}</option>
              <option value="mcp">{t('connections.mcp')}</option>
              <option value="backup">{t('connections.backup')}</option>
            </select>
          </Field>
          <Field label={t('field.name')} hint={mcpNameHint}>
            <input type="text" value={label} onChange={(event) => { setLabel(event.target.value) }} />
          </Field>
          {kind === 'mcp'
            ? (
              <>
                <Field label={t('connections.mcpUrl')}>
                  <input type="text" value={mcpUrl} placeholder={t('connections.mcpUrlPlaceholder')} onChange={(event) => { setMcpUrl(event.target.value) }} />
                </Field>
                <div className={styles.grid2}>
                  <Field label={t('connections.mcpCredentialName')}>
                    <input type="text" value={credentialName} onChange={(event) => { setCredentialName(event.target.value) }} />
                  </Field>
                  <Field label={t('connections.mcpCredentialValue')} hint={chosen?.kind === 'mcp' ? t('connections.mcpSecretKept') : t('connections.mcpSecretHint')}>
                    <SecretInput value={secret} showLabel={t('field.showSecret')} hideLabel={t('field.hideSecret')} onChange={(event) => { setSecret(event.target.value) }} />
                  </Field>
                </div>
                {mcpProblem === null ? null : <StateBlock kind="error" title={t(mcpProblem)} />}
              </>
            )
            : kind === 'imap' || kind === 'smtp'
              ? (
                <>
                  <div className={styles.grid2}>
                    <Field label={t('field.host')}><input type="text" value={host} placeholder={kind === 'smtp' ? 'smtp.dominio.com' : 'imap.dominio.com'} onChange={(event) => { setHost(event.target.value) }} /></Field>
                    <Field label={t('field.port')}><input type="text" value={port} onChange={(event) => { setPort(event.target.value) }} /></Field>
                  </div>
                  <div className={styles.grid2}>
                    <Field label={t('field.username')}><input type="text" value={username} onChange={(event) => { setUsername(event.target.value) }} /></Field>
                    <Field label={t('field.password')} hint={chosen?.kind !== 'mcp' && chosen?.connection.hasSecret === true ? t('connections.secretKept') : undefined}>
                      <SecretInput value={secret} showLabel={t('field.showSecret')} hideLabel={t('field.hideSecret')} onChange={(event) => { setSecret(event.target.value) }} />
                    </Field>
                  </div>
                  <Field label={t('field.tls')} hint={t('connections.securityHint')}>
                    <select value={secure ? 'tls' : starttls ? 'starttls' : 'none'} onChange={(event) => {
                      const mode = event.target.value
                      setSecure(mode === 'tls')
                      setStarttls(mode === 'starttls')
                      // Follow the protocol's usual port unless a custom one is set.
                      if (kind === 'imap' && (port === '993' || port === '143')) setPort(mode === 'tls' ? '993' : '143')
                      if (kind === 'smtp' && (port === '465' || port === '587' || port === '25')) setPort(mode === 'tls' ? '465' : mode === 'starttls' ? '587' : '25')
                    }}>
                      <option value="tls">{t(kind === 'smtp' ? 'connections.smtpTls' : 'connections.tlsImplicit')}</option>
                      <option value="starttls">{t(kind === 'smtp' ? 'connections.smtpStarttls' : 'connections.tlsStarttls')}</option>
                      <option value="none">{t(kind === 'smtp' ? 'connections.smtpNone' : 'connections.tlsNone')}</option>
                    </select>
                  </Field>
                </>
              )
              : (
                <div className={styles.grid2}>
                  <Field label={t('field.destination')} hint={t('connections.destHint')}>
                    <input type="text" value={destination} placeholder={t('connections.destPlaceholder')} onChange={(event) => { setDestination(event.target.value) }} />
                  </Field>
                  <Field label={t('field.retention')}><input type="text" value={retention} onChange={(event) => { setRetention(event.target.value) }} /></Field>
                </div>
              )}
          {probe === null ? null : (
            <StateBlock
              kind={probe.state === 'ok' ? 'empty' : probe.state === 'fail' ? 'error' : 'loading'}
              title={probe.text}
            />
          )}
          {probe?.tools === undefined || probe.tools.length === 0 ? null : (
            <div className={styles.mcpToolList}>
              <p className={styles.mcpToolListTitle}>{t('connections.mcpToolsTitle')}</p>
              <p className={styles.cellMuted}>{t('connections.mcpToolsHint')}</p>
              <ul aria-label={t('connections.mcpToolsTitle')}>
                {probe.tools.slice(0, MCP_TOOL_LIST_LIMIT).map(tool => (
                  <li key={tool.name}>
                    <code>{mcpToolLabel(mcpIdentifier, tool.name)}</code>
                    <span title={tool.description}>{mcpToolSummary(tool.description)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Modal>
        <MwtBlock t={t} mwtStatus={props.mwtStatus} mwtConnect={props.mwtConnect} mwtDisconnect={props.mwtDisconnect} />
        <McpBlock
          t={t}
          mcpTokens={props.mcpTokens}
          mcpTools={props.mcpTools}
          mcpAuthorizations={props.mcpAuthorizations}
          mcpAuthorizationDecide={props.mcpAuthorizationDecide}
          mintMcpToken={props.mintMcpToken}
          revokeMcpToken={props.revokeMcpToken}
        />
        <SicopBlock t={t} sicopStatus={props.sicopStatus} probeSicop={props.probeSicop} />
        <GrantsBlock t={t} grants={props.grants} grant={props.grant} revokeGrant={props.revokeGrant} />
        <BackupsBlock
          t={t}
          backups={props.backups}
          createBackup={props.createBackup}
          verifyBackup={props.verifyBackup}
          restoreBackup={props.restoreBackup}
          deleteBackup={props.deleteBackup}
        />
      </Screen>
    )
  }
}

/** The knowledge backups: capture, verify, preview, restore, and delete. */
function BackupsBlock(props: {
  readonly t: ScreenProps['t']
  readonly backups: ScreenProps['backups']
  readonly createBackup: ScreenProps['createBackup']
  readonly verifyBackup: ScreenProps['verifyBackup']
  readonly restoreBackup: ScreenProps['restoreBackup']
  readonly deleteBackup: ScreenProps['deleteBackup']
}) {
  const { t, backups, createBackup, verifyBackup, restoreBackup, deleteBackup } = props
  const [rows, setRows] = useState<readonly FaberLoomBackupRow[]>([])
  const [note, setNote] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void backups().then((result) => { if (live && result.ok) setRows(result.value) })
    return () => { live = false }
  }, [])
  const apply = (result: Result<readonly FaberLoomBackupRow[]>): void => {
    if (result.ok) setRows(result.value)
    else setMessage(result.error.message)
  }
  return (
    <Inspector title={t('backup.title')}>
      <Field label={t('backup.intro')}>
        <span className={styles.tools}>
          <input type="text" value={note} placeholder={t('backup.notePlaceholder')} onChange={(event) => { setNote(event.target.value) }} />
          <button className={styles.primary} type="button" onClick={() => {
            void createBackup(note.trim().length === 0 ? undefined : note.trim()).then(apply)
            setNote('')
          }}>{t('backup.create')}</button>
        </span>
      </Field>
      {message === null ? null : <StateBlock kind="error" title={message} />}
      {rows.length === 0
        ? <StateBlock kind="empty" title={t('backup.emptyTitle')} text={t('backup.emptyText')} />
        : rows.map(row => (
          <Field key={row.id} label={`${row.createdAt} · ${row.domains} ${t('backup.domains')} · ${row.records} ${t('backup.records')}`}>
            <span className={styles.tools}>
              <button className={styles.secondary} type="button" onClick={() => {
                void verifyBackup(row.id).then((result) => {
                  setMessage(result.ok
                    ? (result.value.ok ? t('backup.verifyOk') : `${t('backup.verifyBad')}: ${String(result.value.badTables)}`)
                    : result.error.message)
                })
              }}>{t('backup.verify')}</button>
              <button className={styles.secondary} type="button" onClick={() => {
                void restoreBackup(row.id, true).then((result) => {
                  setMessage(result.ok ? `${t('backup.preview')}: ${String(result.value.written)}` : result.error.message)
                })
              }}>{t('backup.preview')}</button>
              <button className={styles.primary} type="button" onClick={() => {
                void restoreBackup(row.id, false).then((result) => {
                  setMessage(result.ok ? `${t('backup.restored')}: ${String(result.value.written)}` : result.error.message)
                })
              }}>{t('backup.restore')}</button>
              <button className={styles.danger} type="button" onClick={() => { void deleteBackup(row.id).then(apply) }}>{t('action.delete')}</button>
            </span>
          </Field>
        ))}
    </Inspector>
  )
}

/** The owner's MWT.ONE access: identity, active company, and the MCP servers the assistant can call. */
function MwtBlock(props: {
  readonly t: ScreenProps['t']
  readonly mwtStatus: ScreenProps['mwtStatus']
  readonly mwtConnect: ScreenProps['mwtConnect']
  readonly mwtDisconnect: ScreenProps['mwtDisconnect']
}) {
  const { t, mwtStatus, mwtConnect, mwtDisconnect } = props
  const status = useLazy<FaberLoomMwtStatus | undefined>(
    () => mwtStatus().then(result => result.ok ? { ok: true as const, value: result.value } : { ok: false as const, error: result.error }),
    [],
  )
  const value = status.kind === 'ready' ? status.value : undefined
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [companies, setCompanies] = useState<readonly { key: string; name: string }[]>([])

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage(null)
    void mwtConnect(usuario, password)
      .then((result) => {
        if (result.ok) {
          setCompanies(result.value.companies)
          setPassword('')
          setMessage(t('mwt.connected', { email: result.value.email }))
        } else {
          setMessage(result.error.message)
        }
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
      .finally(() => { setBusy(false) })
  }

  const disconnect = (): void => {
    if (busy) return
    setBusy(true)
    setMessage(null)
    void mwtDisconnect()
      .then((result) => {
        setCompanies([])
        setMessage(result.ok ? t('mwt.disconnected', { count: String(result.value) }) : result.error.message)
      })
      .catch((cause: unknown) => { setMessage(String(cause)) })
      .finally(() => { setBusy(false) })
  }

  return (
    <Block title={t('mwt.title')} subtitle={t('mwt.intro')}>
      {status.kind === 'loading'
        ? <StateBlock kind="loading" title={t('state.loading')} />
        : status.kind === 'error'
          ? <StateBlock kind="error" title={t('state.error')} text={status.message} />
          : value === undefined
            ? <StateBlock kind="empty" title={t('mwt.noServers')} text={t('mwt.noServersText')} />
            : (
              <>
                <div className={styles.grid2}>
                  <Field label={t('mwt.identity')}><span className={styles.cellMuted}>{`${value.ownerId} · ${value.role}`}</span></Field>
                  <Field label={t('mwt.company')} hint={value.companies.length > 1 ? t('mwt.companiesHint') : undefined}>
                    {value.companies.length === 0
                      ? <span className={styles.cellMuted}>{value.companyId ?? t('mwt.companyUnset')}</span>
                      : (
                        <span className={styles.chips}>
                          {value.companies.map(company => (
                            <Chip key={company.id} tone={value.companyId !== null && company.id.toLowerCase() === value.companyId.toLowerCase() ? 'accent' : 'muted'}>
                              {company.name ?? company.id}
                            </Chip>
                          ))}
                        </span>
                      )}
                  </Field>
                </div>
                <Field label={t('mwt.servers')}>
                  {value.servers.length === 0
                    ? <StateBlock kind="empty" title={t('mwt.noServers')} text={t('mwt.noServersText')} />
                    : (
                      <div className={styles.steps}>
                        {value.servers.map(server => (
                          <details key={server.name}>
                            <summary>{`${server.name} · ${String(server.tools.length)} ${t('mwt.tools')}`}</summary>
                            <div className={styles.toolList}>
                              {server.tools.map(tool => <span className={styles.cellMuted} key={tool}>{tool}</span>)}
                            </div>
                          </details>
                        ))}
                      </div>
                    )}
                </Field>
              </>
            )}
      <form className={styles.steps} onSubmit={submit}>
        <Field label={t('mwt.user')} hint={t('mwt.connectHint')}>
          <input type="text" autoComplete="username" value={usuario} onChange={(event) => { setUsuario(event.target.value) }} />
        </Field>
        <Field label={t('mwt.password')}>
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => { setPassword(event.target.value) }} />
        </Field>
        <span>
          <button className={styles.primary} type="submit" disabled={busy || usuario.trim().length === 0 || password.length === 0}>
            {busy ? t('mwt.connecting') : t('mwt.connect')}
          </button>
          <button className={styles.secondary} type="button" disabled={busy} onClick={disconnect}>{t('mwt.disconnect')}</button>
        </span>
        {companies.length > 0
          ? <span className={styles.chips}>{companies.map(company => <Chip key={company.key} tone="muted">{company.name}</Chip>)}</span>
          : null}
        {message === null ? null : <p className={styles.cellMuted}>{message}</p>}
      </form>
    </Block>
  )
}

/** SICOP's product MCP server: configured state and an explicit, provider-independent probe. */
function SicopBlock(props: {
  readonly t: ScreenProps['t']
  readonly sicopStatus: ScreenProps['sicopStatus']
  readonly probeSicop: ScreenProps['probeSicop']
}) {
  const { t } = props
  const [status, setStatus] = useState<FaberLoomSicopStatus | null>(null)
  const [probing, setProbing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void props.sicopStatus().then((result) => {
      if (!live) return
      if (result.ok) setStatus(result.value)
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { if (live) setMessage(String(cause)) })
    return () => { live = false }
  }, [])
  const probe = (): void => {
    setProbing(true)
    setMessage(null)
    void props.probeSicop().then((result) => {
      if (result.ok) setStatus(result.value)
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { setMessage(String(cause)) }).finally(() => { setProbing(false) })
  }
  const failureKey: FaberloomKey | null = status?.failure === 'unreachable'
    ? 'sicop.failure.unreachable'
    : status?.failure === 'bad-credential'
      ? 'sicop.failure.badCredential'
      : status?.failure === 'protocol'
        ? 'sicop.failure.protocol'
        : null
  return (
    <Block title={t('sicop.title')} subtitle={t('sicop.intro')}>
      <Feedback t={t} message={message} />
      {status === null ? <StateBlock kind="loading" title={t('state.loading')} /> : (
        <Field label={t('sicop.status')} hint={t('sicop.hint')}>
          <div className={styles.toolList}>
            <span className={styles.cellMuted}>{status.url.length === 0 ? t('sicop.notConfigured') : status.url}</span>
            <span className={styles.cellMuted}>
              {status.reachable
                ? t('sicop.reachable').replace('{count}', String(status.tools.length))
                : status.configured ? t('sicop.notProbed') : t('sicop.notConfigured')}
            </span>
            {status.reachable && status.tools.length > 0 ? (
              <details className={styles.mesaCollapse}>
                <summary>{t('sicop.tools').replace('{count}', String(status.tools.length))}</summary>
                <ul className={styles.mesaEvidenceList}>
                  {status.tools.map(tool => <li key={tool}>{tool}</li>)}
                </ul>
              </details>
            ) : null}
            {failureKey === null ? null : <span className={styles.cellMuted}>{`${t(failureKey)}${status.detail === null ? '' : `: ${status.detail}`}`}</span>}
            <button className={styles.secondary} type="button" disabled={!status.configured || probing} onClick={probe}>
              {probing ? t('sicop.probing') : t('sicop.probe')}
            </button>
          </div>
        </Field>
      )}
    </Block>
  )
}

/** The MCP endpoint path the panel shows for token setup; a wire path, not product copy. */
const MCP_ENDPOINT_PATH = '/mcp'

/** Public gateway origin a desktop renderer cannot derive from its `dsh-app:` origin. */
const MCP_PUBLIC_ORIGIN = 'https://harness.mwt.one'

/** The proposal tool is exclusive: a token carrying it may carry nothing else. */
const PROPOSAL_TOOL_NAME = 'faberloom_proposal_submit'

/** The MCP client tokens: who may drive this workspace from another AI. */
function McpBlock(props: {
  readonly t: ScreenProps['t']
  readonly mcpTokens: ScreenProps['mcpTokens']
  readonly mcpTools: ScreenProps['mcpTools']
  readonly mcpAuthorizations: ScreenProps['mcpAuthorizations']
  readonly mcpAuthorizationDecide: ScreenProps['mcpAuthorizationDecide']
  readonly mintMcpToken: ScreenProps['mintMcpToken']
  readonly revokeMcpToken: ScreenProps['revokeMcpToken']
}) {
  const { t, mcpTokens, mcpTools, mcpAuthorizations, mcpAuthorizationDecide, mintMcpToken, revokeMcpToken } = props
  const [rows, setRows] = useState<readonly FaberLoomMcpTokenRow[]>([])
  const [authorizations, setAuthorizations] = useState<readonly FaberLoomMcpAuthorizationRow[]>([])
  const [toolNames, setToolNames] = useState<readonly string[]>([])
  const [label, setLabel] = useState('')
  const [scopes, setScopes] = useState<readonly string[]>([])
  const [spaceId, setSpaceId] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [minted, setMinted] = useState<string | null>(null)

  const apply = (result: Result<readonly FaberLoomMcpTokenRow[]>): void => {
    if (result.ok) setRows(result.value)
    else setMessage(result.error.message)
  }

  useEffect(() => {
    let live = true
    const loadAuthorizations = (): void => {
      void mcpAuthorizations().then((result) => {
        if (live && result.ok) setAuthorizations(result.value)
      }).catch(() => undefined)
    }
    loadAuthorizations()
    const timer = setInterval(loadAuthorizations, 3_000)
    return () => { live = false; clearInterval(timer) }
  }, [])

  useEffect(() => {
    let live = true
    void mcpTokens().then((result) => { if (live) apply(result) }).catch((cause: unknown) => { if (live) setMessage(String(cause)) })
    void mcpTools().then((result) => {
      if (!live) return
      if (result.ok) setToolNames(result.value)
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { if (live) setMessage(String(cause)) })
    return () => { live = false }
  }, [])

  const decide = (id: string, decision: 'approve' | 'deny'): void => {
    setMessage(null)
    void mcpAuthorizationDecide(id, decision).then((result) => {
      if (result.ok) setAuthorizations(result.value)
      else setMessage(result.error.message)
    }).catch((cause: unknown) => { setMessage(String(cause)) })
  }

  // The proposal tool stands alone; every other tool can be combined.
  const selectable = toolNames.filter(name => name !== PROPOSAL_TOOL_NAME)
  const allSelected = selectable.length > 0 && selectable.every(name => scopes.includes(name))
  const toggleScope = (name: string, checked: boolean): void => {
    if (name === PROPOSAL_TOOL_NAME) {
      setScopes(checked ? [name] : [])
      return
    }
    const rest = scopes.filter(entry => entry !== name && entry !== PROPOSAL_TOOL_NAME)
    setScopes(checked ? [...rest, name] : rest)
  }

  const publicationLabel = (row: FaberLoomMcpTokenRow): string => {
    if (row.publicationState === 'activated') return t('mcp.published')
    if (row.publicationState === 'uploaded') return t('mcp.uploaded')
    if (row.publicationState === 'failed') return t('mcp.publishFailed')
    if (row.publicationState === 'retired') return t('mcp.retired')
    if (row.publicationState === 'pending' || row.publicationState === 'committed') return t('mcp.notPublished')
    return t('mcp.notPublished')
  }

  const columns: readonly Column<FaberLoomMcpTokenRow>[] = [
    { key: 'label', header: t('mcp.label'), cell: row => <span className={styles.cellName}>{row.label}</span> },
    { key: 'fingerprint', header: t('mcp.fingerprint'), cell: row => <span className={styles.cellMuted}>{row.id}</span> },
    { key: 'state', header: t('col.status'), cell: row => <Chip>{row.revokedAt === null ? t('grants.active') : t('grants.revoked')}</Chip> },
    { key: 'scopes', header: t('mcp.scopes'), cell: row => <span className={styles.cellMuted}>{row.scopes === null ? t('mcp.allTools') : row.scopes.join(', ')}</span> },
    { key: 'space', header: t('mcp.spaceId'), cell: row => <span className={styles.cellMuted}>{row.spaceId === null ? t('mcp.allSpaces') : row.spaceId}</span> },
    { key: 'revision', header: t('mcp.revision'), cell: row => <span className={styles.cellMuted}>{row.revision ?? t('mcp.revisionNone')}</span> },
    { key: 'publication', header: t('mcp.publication'), cell: row => <Chip>{publicationLabel(row)}</Chip> },
    {
      key: 'load',
      header: t('mcp.load'),
      cell: row => (
        <span className={styles.cellMuted}>
          {row.loadedAt === null ? t('mcp.loadUnconfirmed') : `${t('mcp.loaded')} · ${row.loadRevision ?? ''}`}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('mcp.actions'),
      cell: row => row.revokedAt === null
        ? (
          <button className={styles.danger} type="button" onClick={() => {
            setMessage(null)
            void revokeMcpToken(row.id).then(apply).catch((cause: unknown) => { setMessage(String(cause)) })
          }}>{t('mcp.revoke')}</button>
        )
        : <span className={styles.cellMuted}>{t('grants.revoked')}</span>,
    },
  ]

  return (
    <Block title={t('mcp.title')} subtitle={t('mcp.intro')}>
      <Feedback t={t} message={message} />
      {authorizations.length > 0 && (
        <Field label={t('mcp.pending')} hint={t('mcp.pendingHint')}>
          <div className={styles.toolList}>
            {authorizations.map(row => (
              <div key={row.id} className={styles.mcpScopeHead}>
                <span className={styles.cellName}>{row.spaceTitle ?? row.spaceId ?? t('mcp.allSpaces')}</span>
                {row.companyId === null ? null : <span className={styles.cellMuted}>{row.companyId}</span>}
                <span className={styles.cellMuted}>{row.scopes.join(', ')}</span>
                <span className={styles.cellMuted}>{`${t('mcp.revision')}: ${row.revision ?? t('mcp.revisionNone')}`}</span>
                <button className={styles.primary} type="button" onClick={() => { decide(row.id, 'approve') }}>{t('mcp.approve')}</button>
                <button className={styles.danger} type="button" onClick={() => { decide(row.id, 'deny') }}>{t('mcp.deny')}</button>
              </div>
            ))}
          </div>
        </Field>
      )}
      {minted !== null && (
        <Field label={t('mcp.mintedToken')} hint={t('mcp.mintedHint')}>
          <input className={styles.tokenValue} type="text" readOnly value={minted}
            aria-label={t('mcp.mintedToken')}
            onFocus={(event) => { event.currentTarget.select() }} />
        </Field>
      )}
      <div className={styles.grid2}>
        <input type="text" maxLength={80} value={label} placeholder={t('mcp.labelPlaceholder')} onChange={(event) => { setLabel(event.target.value) }} />
        <button className={styles.primary} type="button" disabled={toolNames.length === 0} onClick={() => {
          setMessage(null)
          if (spaceId.trim().length > 0 && (scopes.length !== 1 || scopes[0] !== PROPOSAL_TOOL_NAME)) {
            setMessage(t('mcp.spaceNeedsProposal'))
            return
          }
          void mintMcpToken({
            label: label.trim(),
            scopes,
            ...spaceId.trim().length === 0 ? {} : { spaceId: spaceId.trim() },
          }).then((result) => {
            if (result.ok) {
              setRows(result.value.rows)
              setMinted(result.value.token)
              setLabel('')
              setScopes([])
              setSpaceId('')
            } else setMessage(result.error.message)
          }).catch((cause: unknown) => { setMessage(String(cause)) })
        }}>{t('mcp.mint')}</button>
      </div>
      <Field label={t('mcp.spaceId')} hint={t('mcp.spaceIdHint')}>
        <input type="text" value={spaceId} placeholder={t('mcp.spaceIdPlaceholder')} onChange={(event) => { setSpaceId(event.target.value) }} />
      </Field>
      <Field label={t('mcp.scopes')} hint={t('mcp.scopesHint')}>
        <div className={styles.mcpScopeHead}>
          <span className={styles.hint}>{allSelected ? t('mcp.allTools') : scopes.length === 0 ? t('mcp.allTools') : `${String(scopes.length)} ${t('mcp.selected')}`}</span>
          <label className={styles.stepFlag}>
            <input type="checkbox" checked={allSelected}
              onChange={(event) => { setScopes(event.target.checked ? [...selectable] : []) }} />
            {t('mcp.selectAll')}
          </label>
          {scopes.length > 0 && (
            <button className={styles.linkButton} type="button" onClick={() => { setScopes([]) }}>{t('mcp.clearSelection')}</button>
          )}
        </div>
        <div className={styles.toolList}>
          {toolNames.map(name => (
            <label className={styles.stepFlag} key={name}>
              <input type="checkbox" checked={scopes.includes(name)}
                onChange={(event) => { toggleScope(name, event.target.checked) }} />
              {name}
              {name === PROPOSAL_TOOL_NAME ? ` · ${t('mcp.proposalExclusive')}` : null}
            </label>
          ))}
        </div>
      </Field>
      <DataTable columns={columns} rows={rows} selectedId={null} onSelect={() => {}}
        emptyTitle={t('mcp.empty')} emptyText={t('mcp.emptyText')} labels={tableLabels(t)} />
      <div className={styles.mcpConnect}>
        <Inspector title={t('mcp.detail')}>
          <Field label={t('mcp.endpoint')}><span className={styles.cellMuted}>{`${typeof window === 'undefined' || !window.location.origin.startsWith('http') ? MCP_PUBLIC_ORIGIN : window.location.origin}${MCP_ENDPOINT_PATH}`}</span></Field>
          <Field label={t('mcp.how')} hint={t('mcp.howHint')}><span className={styles.mcpHowText}>{t('mcp.howText')}</span></Field>
        </Inspector>
      </div>
    </Block>
  )
}

/** The autonomy grants: what an agent may do alone, revocable here. */
function GrantsBlock(props: {
  readonly t: ScreenProps['t']
  readonly grants: ScreenProps['grants']
  readonly grant: ScreenProps['grant']
  readonly revokeGrant: ScreenProps['revokeGrant']
}) {
  const { t, grants, grant, revokeGrant } = props
  const [rows, setRows] = useState<readonly FaberLoomGrantRow[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [action, setAction] = useState('')
  const [agentId, setAgentId] = useState('')
  const [context, setContext] = useState('')
  const [note, setNote] = useState('')
  const [expiresAt, setExpiresAt] = useState('')

  const apply = (result: Result<readonly FaberLoomGrantRow[]>): void => {
    if (result.ok) setRows(result.value)
    else setMessage(result.error.message)
  }

  useEffect(() => {
    let live = true
    void grants().then((result) => { if (live) apply(result) }).catch((cause: unknown) => { if (live) setMessage(String(cause)) })
    return () => { live = false }
  }, [])

  const columns: readonly Column<FaberLoomGrantRow>[] = [
    { key: 'action', header: t('grants.action'), cell: row => <span className={styles.cellName}>{row.action}</span> },
    { key: 'scope', header: t('field.scope'), cell: row => <span className={styles.cellMuted}>{`${row.agentId ?? t('grants.anyAgent')} · ${row.context ?? t('grants.anyContext')}`}</span> },
    { key: 'state', header: t('col.status'), cell: row => <Chip>{row.revoked ? t('grants.revoked') : t('grants.active')}</Chip> },
  ]

  return (
    <Block title={t('grants.title')} subtitle={t('grants.intro')}>
      <Feedback t={t} message={message} />
      <div className={styles.grid2}>
        <input type="text" value={action} placeholder={t('grants.actionPlaceholder')} onChange={(event) => { setAction(event.target.value) }} />
        <input type="text" value={agentId} placeholder={t('grants.agentPlaceholder')} onChange={(event) => { setAgentId(event.target.value) }} />
        <input type="text" value={context} placeholder={t('grants.contextPlaceholder')} onChange={(event) => { setContext(event.target.value) }} />
        <input type="text" value={note} placeholder={t('grants.notePlaceholder')} onChange={(event) => { setNote(event.target.value) }} />
        <input type="text" value={expiresAt} placeholder={t('grants.expiryPlaceholder')} onChange={(event) => { setExpiresAt(event.target.value) }} />
        <button className={styles.primary} type="button" disabled={action.trim().length === 0} onClick={() => {
          setMessage(null)
          void grant({ action: action.trim(), agentId, context, note, expiresAt })
            .then((result) => { apply(result); if (result.ok) { setAction(''); setAgentId(''); setContext(''); setNote(''); setExpiresAt('') } })
            .catch((cause: unknown) => { setMessage(String(cause)) })
        }}>{t('grants.create')}</button>
      </div>
      <div className={styles.split}>
        <DataTable columns={columns} rows={rows} selectedId={null} onSelect={() => {}}
          emptyTitle={t('grants.empty')} emptyText={t('grants.emptyText')} labels={tableLabels(t)} />
        <Inspector title={t('grants.detail')}>
          <Field label={t('grants.how')} hint={t('grants.howHint')}>
            <span className={styles.cellMuted}>{t('grants.howText')}</span>
          </Field>
          <div className={styles.steps}>
            {rows.filter(row => !row.revoked).map(row => (
              <button className={styles.danger} type="button" key={row.id}
                onClick={() => {
                  setMessage(null)
                  void revokeGrant(row.id).then(apply).catch((cause: unknown) => { setMessage(String(cause)) })
                }}>{`${t('teachings.revoke')} ${row.action}`}</button>
            ))}
          </div>
        </Inspector>
      </div>
    </Block>
  )
}

/**
 * Conversar is a shortcut to the host's new-session composer, not a form: it
 * opens the same blank session the sidebar's New Session button does, and the
 * panel closes so the composer takes the stage.
 */
function conversarPanel() {
  return function FaberloomConversar(props: ScreenProps) {
    const { startConversation } = props
    useEffect(() => { startConversation() }, [startConversation])
    return null
  }
}

/**
 * Sidebar brand name beside the mark. Renders the shared two-tone wordmark so
 * "Faber" holds the coral alias and "Loom" takes the ink of its ground, rather
 * than the shell's one-ink text label. The name is a proper noun, so it carries
 * no locale dictionary entry.
 * @returns the FaberLoom wordmark without the separately slotted mark.
 */
export function FaberloomBrandName() {
  return <FaberloomWordmark />
}

/** The two proper-noun halves of the wordmark; fixed identity, never translated. */
const WORDMARK_HALVES = { faber: 'Faber', loom: 'Loom' } as const

/** The 3x3 woven knot on its 48-unit field: three warp and three weft strokes. */
const MARK_WEAVE_PATHS = [
  'M14 7 V19', 'M14 29 V41',
  'M24 7 V9', 'M24 19 V29', 'M24 39 V41',
  'M34 7 V19', 'M34 29 V41',
  'M7 14 H9', 'M19 14 H29', 'M39 14 H41',
  'M7 24 H19', 'M29 24 H41',
  'M7 34 H9', 'M19 34 H29', 'M39 34 H41',
] as const

/** The collapsed knot: one thread crossed by two stubs, used below 24px. */
const MARK_CROSS_PATHS = ['M24 9 V39', 'M9 24 H17', 'M31 24 H39'] as const

/** Below this size the weave is illegible and the mark collapses to the cross. */
const MARK_SIMPLIFY_BELOW = 24

/**
 * Render the FaberLoom two-tone wordmark. Drawn here instead of through the
 * host's wordmark primitive: a primitive is the host's copy, and the stock app
 * ships one that renders the DeepSeek Harness name.
 * @param props.size - wordmark height in px.
 * @returns the wordmark halves with the coral alias on "Faber".
 */
export function FaberloomWordmark({ size = 20 }: { size?: number }) {
  return (
    <span
      className={styles.brandName}
      aria-hidden="true"
      style={{
        fontFamily: "var(--dsw-font-family-serif, 'EB Garamond', Georgia, 'Times New Roman', serif)",
        fontStyle: 'italic',
        fontWeight: 500,
        fontSize: size,
        letterSpacing: '-0.005em',
        lineHeight: 1,
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ color: 'var(--dsw-alias-brand-primary-new-colorprimary-new-color)' }}>{WORDMARK_HALVES.faber}</span>
      <span style={{ color: 'var(--dsw-alias-label-primary)' }}>{WORDMARK_HALVES.loom}</span>
    </span>
  )
}

/**
 * The product brand mark: the FaberLoom 3x3 isotipo, in the label ink of the
 * active theme. It occupies `sidebar.brand.mark` and
 * `conversation.hero.brand.mark`, replacing the harness's own mark. Inline
 * rather than an image path, so it renders on a host that ships no FaberLoom
 * public assets.
 * @param props.size - the pixel height the slot asks for.
 * @returns the theme-appropriate mark.
 */
export function FaberloomBrandMark({ size = 24 }: { size?: number }) {
  const simplified = size < MARK_SIMPLIFY_BELOW
  const paths = simplified ? MARK_CROSS_PATHS : MARK_WEAVE_PATHS
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      {/* The mark carries the product accent, the same coral as "Faber". */}
      <g stroke="var(--dsw-alias-brand-primary-new-colorprimary-new-color)" strokeWidth={simplified ? 6 : 3.5} strokeLinecap="round">
        {paths.map(d => <path key={d} d={d} />)}
      </g>
    </svg>
  )
}

/** Sidebar row occupant type: a function component over the panellist owner props. */
export type FaberloomPanelIconType = (props: PropsRuntime<'sidebar.panellist'>) => ReactNode

/** Main-panel occupant type: a function component over the locale, store, and inject seats. */
export type FaberloomPanelBody = (props: ScreenProps) => ReactNode

/** One FaberLoom global section: sidebar row plus its main panel. */
export interface FaberloomSection {
  /** Sidebar list id and matching main-panel key. */
  id: MainPanelId
  /** Ascending sidebar row order. */
  order: number
  /** Sidebar row label key. */
  labelKey: FaberloomKey
  /** Sidebar mode this row lives under: `nav.mode.*`. */
  modeKey: FaberloomKey
  /** Group inside the mode: `nav.group.*`. */
  groupKey: FaberloomKey
  /** Live overview count for the row badge; omitted when the overview carries no such number. */
  badge?: (overview: FaberLoomOverview) => number
  /** Sidebar row occupant. */
  Icon: FaberloomPanelIconType
  /** Main-panel occupant. */
  Page: FaberloomPanelBody
  /** Whether the sidebar lists a row for the panel (default true). */
  sidebar?: boolean
}

/** Copy seat a section's navigation metadata resolves through. */
export type FaberloomCopy = (key: FaberloomKey) => string

/** One sidebar row's resolved navigation metadata. */
export interface FaberloomSectionNav {
  /** Mode label for the sidebar's three-mode bar. */
  mode: string
  /** Group label inside the mode. */
  group: string
  /** Row badge: the live overview count, or an empty string when there is none. */
  badge: string
}

/**
 * Resolve a section's row badge from the live overview. A section without an
 * overview count, or a zero count, yields no badge — a count is never invented.
 * @param section - the section row.
 * @param overview - the live overview, or null before the first read.
 * @returns the badge text, or an empty string when the row carries none.
 */
export function sectionBadge(section: FaberloomSection, overview: FaberLoomOverview | null): string {
  if (section.badge === undefined || overview === null) return ''
  const count = section.badge(overview)
  return count === 0 ? '' : String(count)
}

/**
 * Resolve a section's localized mode, group, and badge together, for the
 * sidebar row metadata the surface contributes.
 * @param section - the section row.
 * @param t - copy seat bound to the faberloom namespace.
 * @param overview - the live overview, or null before the first read.
 * @returns the resolved mode, group, and badge strings.
 */
export function resolveSectionNav(
  section: FaberloomSection,
  t: FaberloomCopy,
  overview: FaberLoomOverview | null,
): FaberloomSectionNav {
  return {
    mode: t(section.modeKey),
    group: t(section.groupKey),
    badge: sectionBadge(section, overview),
  }
}

/** Every node kind the Work Flow inspector offers. */
const WORKFLOW_KINDS = [
  'trigger.manual', 'trigger.schedule', 'trigger.email', 'trigger.event', 'trigger.board',
  'agent', 'skill', 'mcp.call', 'imap.action', 'smtp.send', 'memory.remember', 'memory.teach',
  'board.create', 'space.reference', 'routine.invoke', 'condition', 'transform', 'wait', 'notify', 'deadletter',
] as const

/** Permission checkboxes a Work Flow share offers. */
export const SHARE_PERMISSION_OPTIONS = [
  'view', 'run', 'edit-graph', 'add-nodes', 'remove-nodes', 'edit-agents', 'manage-triggers', 'share',
  'view-memory', 'create-memory', 'edit-memory', 'delete-memory',
  'view-context', 'create-context', 'edit-context', 'delete-context',
  'view-workflows', 'create-workflows', 'edit-workflows', 'delete-workflows',
  'view-routines', 'create-routines', 'edit-routines', 'delete-routines',
] as const

/** Permission checkboxes a Space share offers, including moving its hierarchy. */
export const SPACE_SHARE_PERMISSION_OPTIONS = [
  ...SHARE_PERMISSION_OPTIONS,
  'create-subspace', 'move-space',
] as const

/**
 * The localized, human-readable label of one share-permission token. The base
 * Work Flow actions have their own names; a `<action>-<module>` token reads as
 * the action followed by the module (for example "Ver memoria").
 * @param t - the panel translator.
 * @param permission - the permission token.
 * @returns the label to show.
 */
export function sharePermissionLabel(t: PropsLocale<'faberloom'>['t'], permission: string): string {
  const base: Readonly<Record<string, FaberloomKey>> = {
    view: 'perm.view',
    run: 'perm.run',
    share: 'perm.share',
    'edit-graph': 'perm.editGraph',
    'add-nodes': 'perm.addNodes',
    'remove-nodes': 'perm.removeNodes',
    'edit-agents': 'perm.editAgents',
    'manage-triggers': 'perm.manageTriggers',
    'create-subspace': 'perm.createSubspace',
    'move-space': 'perm.moveSpace',
  }
  const mapped = base[permission]
  if (mapped !== undefined) return t(mapped)
  const match = /^(view|create|edit|delete)-(memory|context|workflows|routines)$/.exec(permission)
  if (match === null) return permission
  return `${t(`perm.${match[1]}` as FaberloomKey)} ${t(`perm.${match[2]}` as FaberloomKey)}`
}

/** The IMAP operations the mail node offers. */
const WORKFLOW_IMAP_OPS = ['search', 'move', 'delete', 'markRead'] as const

/**
 * The colour category one node kind paints its left accent with, so the canvas
 * tells triggers, control steps, agents, and effects apart at a glance.
 * @param kind - node kind.
 * @returns the tone key.
 */
function workflowKindTone(kind: string): 'trigger' | 'control' | 'agent' | 'effect' {
  if (kind.startsWith('trigger.')) return 'trigger'
  if (kind === 'condition' || kind === 'transform' || kind === 'wait') return 'control'
  if (kind === 'agent' || kind === 'skill' || kind === 'routine.invoke' || kind === 'mcp.call') return 'agent'
  return 'effect'
}

/** The accent colour class each node tone paints its left bar with. */
const WORKFLOW_ACCENT_CLASSES: Readonly<Record<ReturnType<typeof workflowKindTone>, string | undefined>> = {
  trigger: styles.workflowAccentTrigger,
  control: styles.workflowAccentControl,
  agent: styles.workflowAccentAgent,
  effect: styles.workflowAccentEffect,
}

/** Open a read-only export in a new tab. */
function openWorkflowExport(value: FaberLoomWorkflowExport): void {
  const blob = new Blob([value.content], { type: value.format === 'json' ? 'application/json' : 'text/html' })
  window.open(URL.createObjectURL(blob), '_blank')
}

/**
 * Project one node's stored config onto the inspector's named text fields, so the
 * form opens on the node's current values instead of raw JSON.
 * @param kind - node kind.
 * @param config - stored node config.
 * @returns the field values keyed by field name.
 */
function workflowFields(kind: string, config: Readonly<Record<string, FaberLoomJsonValue>>): Record<string, string> {
  const text = (key: string): string => {
    const raw = config[key]
    return typeof raw === 'string' ? raw : ''
  }
  switch (kind) {
    case 'agent': return { agentId: text('agentId'), instruction: text('instruction'), useSpaceContext: config['useSpaceContext'] === false ? '' : 'true' }
    case 'skill': return { skillName: text('skillName'), instruction: text('instruction') }
    case 'routine.invoke': return { routineId: text('routineId'), input: text('input') }
    case 'mcp.call': return { server: text('server'), tool: text('tool') }
    case 'imap.action': return { connectionId: text('connectionId'), op: text('op') || 'search', folder: text('folder') }
    case 'smtp.send': return { connectionId: text('connectionId'), subject: text('subject') }
    case 'memory.remember': return { spaceId: text('spaceId'), text: text('text') }
    case 'memory.teach': return { spaceId: text('spaceId'), text: text('text') }
    case 'board.create': return { title: text('title'), summary: text('summary') }
    case 'space.reference': return { spaceId: text('spaceId') }
    case 'condition': return { expression: text('expression') }
    case 'transform': return { expression: text('expression') }
    case 'wait': {
      const seconds = config['seconds']
      return { seconds: typeof seconds === 'number' ? String(seconds) : '0' }
    }
    case 'notify': return { connectionId: text('connectionId'), text: text('text') }
    case 'trigger.email': return { match: text('match') }
    default: return {}
  }
}

/**
 * Compose the config to store from the inspector's named fields for one kind.
 * @param kind - node kind.
 * @param fields - field values.
 * @returns the config object to persist.
 */
function workflowConfig(kind: string, fields: Readonly<Record<string, string>>): Record<string, unknown> {
  const value = (key: string): string => fields[key] ?? ''
  switch (kind) {
    case 'agent': return { agentId: value('agentId'), instruction: value('instruction'), useSpaceContext: value('useSpaceContext') !== '' }
    case 'skill': return { skillName: value('skillName'), instruction: value('instruction') }
    case 'routine.invoke': return { routineId: value('routineId'), input: value('input') }
    case 'mcp.call': return { server: value('server'), tool: value('tool') }
    case 'imap.action': return { connectionId: value('connectionId'), op: value('op') || 'search', folder: value('folder') }
    case 'smtp.send': return { connectionId: value('connectionId'), subject: value('subject') }
    case 'memory.remember': return { spaceId: value('spaceId'), text: value('text') }
    case 'memory.teach': return { spaceId: value('spaceId'), text: value('text'), scope: 'case', source: '' }
    case 'board.create': return { title: value('title'), summary: value('summary') }
    case 'space.reference': return { spaceId: value('spaceId') }
    case 'condition': return { expression: value('expression') }
    case 'transform': return { expression: value('expression') }
    case 'wait': return { seconds: Number(value('seconds')) || 0 }
    case 'notify': return { connectionId: value('connectionId'), text: value('text') }
    case 'trigger.email': return { match: value('match') }
    default: return defaultConfigFor(kind)
  }
}

/** The minimal config a relationship field writes when the user picks a value. */
const WORKFLOW_RELATION_FIELDS: Readonly<Record<string, (value: string) => Record<string, unknown>>> = {
  agentId: value => ({ agentId: value }),
  skillName: value => ({ skillName: value }),
  routineId: value => ({ routineId: value }),
  connectionId: value => ({ connectionId: value }),
  spaceId: value => ({ spaceId: value }),
}

/** One labeled select bound to a catalog relation (agent, skill, routine, connection, space). */
function RelationSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: readonly { id: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <Field label={label}>
      <select aria-label={label} value={value} onChange={(event) => { onChange(event.target.value) }}>
        <option value="">—</option>
        {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </Field>
  )
}

/** Work Flows: the SVG graph canvas, the node inspector, run history, Space map, and export. */
function workflowsScreen() {
  return function FaberloomWorkflows(props: ScreenProps) {
    const { t, workflows, setWorkflowVisibility } = props
    const { overview } = useOverview(props)
    const skillsState = useLazy(() => props.skills(), [])
    const [flows, setFlows] = useState<readonly FaberLoomWorkflowRow[]>([])
    const [selected, setSelected] = useState<string | null>(null)
    const [detail, setDetail] = useState<FaberLoomWorkflowDetail | null>(null)
    const [runs, setRuns] = useState<readonly FaberLoomWorkflowRunRow[]>([])
    const [topology, setTopology] = useState<FaberLoomSpaceMap | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [nodeId, setNodeId] = useState<string | null>(null)
    const [connectFrom, setConnectFrom] = useState<string | null>(null)
    const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({})
    const [view, setView] = useState({ x: 0, y: 0, k: 1 })
    const panning = useRef<{ x: number; y: number } | null>(null)
    const [kind, setKind] = useState('agent')
    const [title, setTitle] = useState('')
    const [flowName, setFlowName] = useState('')
    const [flowSpaceId, setFlowSpaceId] = useState('')
    const [scheduleRecurrence, setScheduleRecurrence] = useState('')
    const [scheduleTimezone, setScheduleTimezone] = useState('')
    const [scheduleFrom, setScheduleFrom] = useState('')
    const [scheduleTo, setScheduleTo] = useState('')
    const [scheduleDays, setScheduleDays] = useState('')
    const [scheduleBusinessDays, setScheduleBusinessDays] = useState(false)
    const [concurrency, setConcurrency] = useState('')
    const [links, setLinks] = useState<readonly FaberLoomWorkflowLink[]>([])
    const [grants, setGrants] = useState<readonly FaberLoomShareGrantRow[]>([])
    const [health, setHealth] = useState<FaberLoomHealth | null>(null)
    const [templates, setTemplates] = useState<readonly FaberLoomWorkflowTemplateRow[]>([])
    const [templateId, setTemplateId] = useState('')
    const [shareEmail, setShareEmail] = useState('')
    const [sharePermissions, setSharePermissions] = useState<readonly string[]>(['view'])
    const [fields, setFields] = useState<Record<string, string>>({})
    const [logsOpen, setLogsOpen] = useState(false)
    const [shareOpen, setShareOpen] = useState(false)
    const [nodeOpen, setNodeOpen] = useState(false)
    const [templatesOpen, setTemplatesOpen] = useState(false)
    const [nodeTab, setNodeTab] = useState<'node' | 'connections' | 'routines'>('node')
    const [routinePick, setRoutinePick] = useState('')
    const [versionsOpen, setVersionsOpen] = useState(false)
    const [flowVersions, setFlowVersions] = useState<readonly FaberLoomWorkflowVersionRow[]>([])
    const dragging = useRef<string | null>(null)
    const dragged = useRef(false)

    const accept = (result: Result<FaberLoomWorkflowDetail>): void => {
      if (result.ok) {
        setDetail(result.value)
        setMessage(null)
        setConcurrency(result.value.maxConcurrency === null ? '' : String(result.value.maxConcurrency))
      } else setMessage(result.error.message)
    }

    // Refresh the list and select the flow that was just added, so its graph is
    // on screen instead of the "Select a flow" placeholder.
    const acceptFlows = (result: Result<readonly FaberLoomWorkflowRow[]>): void => {
      if (!result.ok) { setMessage(result.error.message); return }
      const created = result.value.find(flow => !flows.some(previous => previous.id === flow.id))
      setFlows(result.value)
      setMessage(null)
      if (created !== undefined) setSelected(created.id)
    }

    useEffect(() => {
      void workflows.overview().then((result) => {
        if (!result.ok) return
        setFlows(result.value)
        const first = result.value[0]
        if (first !== undefined) setSelected(current => current ?? first.id)
      }).catch(() => undefined)
      void workflows.topology().then((result) => { if (result.ok) setTopology(result.value) }).catch(() => undefined)
      void workflows.links().then((result) => { if (result.ok) setLinks(result.value) }).catch(() => undefined)
      void workflows.health().then((result) => { if (result.ok) setHealth(result.value) }).catch(() => undefined)
      void workflows.templates().then((result) => { if (result.ok) setTemplates(result.value) }).catch(() => undefined)
    }, [])
    // The Space tablero asks for one flow to be edited here; open it and clear
    // the request so returning to this panel later keeps the owner's selection.
    const workflowTarget = props.useStore(state => state.workflowTarget)
    useEffect(() => {
      if (workflowTarget === null) return
      setSelected(workflowTarget.workflowId)
      props.actions.clearWorkflowTarget()
    }, [workflowTarget])
    useEffect(() => {
      if (selected === null) { setDetail(null); setRuns([]); return }
      void workflows.detail(selected).then(accept)
      void workflows.runs(selected).then((result) => { if (result.ok) setRuns(result.value) })
      void workflows.links().then((result) => { if (result.ok) setLinks(result.value) })
      void workflows.resourceShares('workflow', selected).then((result) => { if (result.ok) setGrants(result.value) })
    }, [selected])
    useEffect(() => {
      if (detail === null) { setPositions({}); return }
      const laid = layoutNodes(detail.nodesList.map(node => ({ id: node.id, kind: node.kind, title: node.title, x: node.x, y: node.y })))
      const next: Record<string, { x: number; y: number }> = {}
      for (const node of laid) next[node.id] = { x: node.x, y: node.y }
      setPositions(next)
      setNodeId(null)
    }, [detail])
    useEffect(() => {
      const onKey = (event: KeyboardEvent): void => {
        if (event.key === 'Delete' && selected !== null && nodeId !== null) void workflows.removeNode(selected, nodeId).then(accept)
      }
      window.addEventListener('keydown', onKey)
      return () => { window.removeEventListener('keydown', onKey) }
    })

    const base = detail === null
      ? []
      : layoutNodes(detail.nodesList.map(node => ({ id: node.id, kind: node.kind, title: node.title, x: node.x, y: node.y })))
    const nodes = base.map(node => ({ ...node, ...(positions[node.id] ?? {}) }))
    const byId = new Map(nodes.map(node => [node.id, node]))
    const agentOptions = topology?.agents ?? []
    const connectionOptions = topology?.connections ?? []
    const spaceOptions = topology?.spaces ?? []
    // The Space picker lists only real Spaces; default to the first one so a new
    // flow always has a target once the topology arrives.
    useEffect(() => {
      const spaces = topology?.spaces ?? []
      if (spaces.length === 0) return
      setFlowSpaceId(current => spaces.some(space => space.id === current) ? current : spaces[0]?.id ?? '')
    }, [topology])
    const skillOptions = skillsState.kind === 'ready' ? skillsState.value : []
    const routineOptions = overview?.routines ?? []
    const selectedHealth = detail?.routineId === undefined || health === null
      ? null
      : health.routines.find(row => row.routineId === detail.routineId) ?? null
    const selectedSpaceId = flows.find(flow => flow.id === selected)?.spaceId ?? null
    const selectedFlow = flows.find(flow => flow.id === selected)
    const selectedFlowShared = selectedFlow?.shared === true && selectedFlow.canDelete !== true
    const selectedFlowReadOnly = selectedFlow?.shared === true && selectedFlow.canEdit !== true
    const selectedSpaceName = selectedSpaceId === null
      ? null
      : topology?.spaces.find(space => space.id === selectedSpaceId)?.title ?? selectedSpaceId

    const pick = (id: string): void => {
      if (connectFrom !== null && connectFrom !== id) {
        if (selected !== null) void workflows.connect(selected, connectFrom, id).then(accept)
        setConnectFrom(null)
        return
      }
      setNodeId(id)
      const node = detail?.nodesList.find(entry => entry.id === id)
      if (node !== undefined) {
        setKind(node.kind)
        setTitle(node.title)
        setFields(workflowFields(node.kind, node.config))
        const config = node.config
        setScheduleRecurrence(typeof config['recurrence'] === 'string' ? config['recurrence'] : '')
        setScheduleTimezone(typeof config['timezone'] === 'string' ? config['timezone'] : '')
        const window = config['window']
        const windowObject = window !== null && typeof window === 'object' && !Array.isArray(window)
          ? window as Readonly<Record<string, FaberLoomJsonValue>>
          : undefined
        setScheduleFrom(windowObject !== undefined && typeof windowObject['from'] === 'number' ? String(windowObject['from']) : '')
        setScheduleTo(windowObject !== undefined && typeof windowObject['to'] === 'number' ? String(windowObject['to']) : '')
        const days = config['days']
        setScheduleDays(Array.isArray(days) ? days.filter((value): value is number => typeof value === 'number').join(', ') : '')
        setScheduleBusinessDays(config['businessDays'] === true)
      }
      if (!dragged.current) { setNodeTab('node'); setNodeOpen(true) }
    }

    /** Open the node editor modal for one node. */
    const openNode = (id: string): void => {
      pick(id)
      setNodeTab('node')
      setNodeOpen(true)
    }

    const act = (run: () => Promise<Result<FaberLoomWorkflowDetail>>): void => {
      void run().then(accept).catch((error: unknown) => { setMessage(String(error)) })
    }
    /** Append a node of the inspector's kind and select it (disconnected). */
    const addNode = (flowId: string): void => {
      const before = new Set((detail?.nodesList ?? []).map(node => node.id))
      void workflows.addNode(flowId, kind, title.length === 0 ? kind : title, JSON.stringify(defaultConfigFor(kind))).then((result) => {
        accept(result)
        if (!result.ok) return
        const added = result.value.nodesList.find(node => !before.has(node.id))
        if (added !== undefined) {
          setNodeId(added.id)
          setTitle(added.title)
          setKind(added.kind)
          setFields(workflowFields(added.kind, added.config))
          setNodeTab('node')
          setNodeOpen(true)
        }
      }).catch((error: unknown) => { setMessage(String(error)) })
    }
    /** Append a routine.invoke node bound to one existing routine. */
    const addRoutineNode = (flowId: string, routineId: string): void => {
      const routine = routineOptions.find(entry => entry.id === routineId)
      const before = new Set((detail?.nodesList ?? []).map(node => node.id))
      void workflows.addNode(flowId, 'routine.invoke', routine?.name ?? 'routine.invoke', JSON.stringify({ routineId, input: '' })).then((result) => {
        accept(result)
        if (!result.ok) return
        const added = result.value.nodesList.find(node => !before.has(node.id))
        if (added === undefined) return
        setNodeId(added.id)
        setTitle(added.title)
        setKind(added.kind)
        setFields(workflowFields(added.kind, added.config))
        setNodeTab('node')
        setNodeOpen(true)
      }).catch((error: unknown) => { setMessage(String(error)) })
    }
    /** Persist the inspector's form onto the picked node. */
    const saveNode = (flowId: string, id: string): void => {
      act(() => workflows.updateNode(flowId, id, title, kind, JSON.stringify(workflowConfig(kind, fields))))
    }
    /** Change the picked node's kind and apply it, resetting its fields. */
    const changeKind = (flowId: string, id: string, nextKind: string): void => {
      setKind(nextKind)
      setFields(workflowFields(nextKind, {}))
      act(() => workflows.updateNode(flowId, id, title, nextKind, JSON.stringify(defaultConfigFor(nextKind))))
    }
    /** Drop the picked node and its edges. */
    const deleteNode = (flowId: string, id: string): void => {
      act(() => workflows.removeNode(flowId, id))
    }
    /** Remove one edge by id. */
    const dropEdge = (flowId: string, edgeId: string): void => {
      act(() => workflows.disconnect(flowId, edgeId))
    }
    /** Write one relationship field and apply it to the picked node. */
    const setRelation = (flowId: string, id: string, key: string, value: string): void => {
      setFields(current => ({ ...current, [key]: value }))
      const build = WORKFLOW_RELATION_FIELDS[key]
      if (build !== undefined) act(() => workflows.updateNode(flowId, id, title, kind, JSON.stringify(build(value))))
    }
    /** Persist the schedule sub-form onto the picked trigger node. */
    const saveSchedule = (flowId: string, id: string): void => {
      const days = scheduleDays.split(',').map(part => Number(part.trim())).filter(value => Number.isInteger(value) && value >= 0 && value <= 6)
      const from = scheduleFrom.trim().length === 0 ? undefined : Number(scheduleFrom)
      const to = scheduleTo.trim().length === 0 ? undefined : Number(scheduleTo)
      const config: Record<string, unknown> = { recurrence: scheduleRecurrence.trim().length === 0 ? '1h' : scheduleRecurrence.trim() }
      const timezone = scheduleTimezone.trim()
      if (timezone.length > 0) config['timezone'] = timezone
      if (from !== undefined && to !== undefined && !Number.isNaN(from) && !Number.isNaN(to)) config['window'] = { from, to }
      if (days.length > 0) config['days'] = days
      if (scheduleBusinessDays) config['businessDays'] = true
      act(() => workflows.updateNode(flowId, id, title, kind, JSON.stringify(config)))
    }
    /** Persist the flow's concurrency cap. */
    const saveConcurrency = (flowId: string): void => {
      const trimmed = concurrency.trim()
      const value = trimmed.length === 0 ? null : Number(trimmed)
      if (value !== null && (!Number.isSafeInteger(value) || value < 1)) {
        setMessage(t('wf.concurrency.invalid'))
        return
      }
      act(() => workflows.setConcurrency(flowId, value))
    }
    /** Create a flow from the selected gallery template. */
    const useTemplate = (): void => {
      if (templateId.length === 0) return
      void workflows.createFromTemplate(templateId).then((result) => {
        if (result.ok) setTemplateId('')
        acceptFlows(result)
      })
    }
    /** Toggle one permission in the Compartir form. */
    const togglePermission = (permission: string): void => {
      setSharePermissions(current => current.includes(permission)
        ? current.filter(value => value !== permission)
        : [...current, permission])
    }
    /** Share the selected flow with the entered email and checked permissions. */
    const shareFlow = (flowId: string): void => {
      const email = shareEmail.trim()
      if (email.length === 0 || sharePermissions.length === 0) return
      void workflows.shareWorkflow(flowId, [email], sharePermissions).then((result) => {
        if (result.ok) { setGrants(result.value); setShareEmail(''); setMessage(null) } else setMessage(result.error.message)
      })
    }
    /** Revoke one grant and drop its row. */
    const revokeGrant = (grantId: string): void => {
      void workflows.revokeShareGrant(grantId).then((result) => {
        if (result.ok) {
          setGrants(current => current.filter(row => row.id !== grantId))
          setMessage(null)
        } else setMessage(result.error.message)
      })
    }
    /** The localized label of one grant status. */
    const statusLabel = (status: string): string => status === 'active'
      ? t('wf.share.status.active')
      : status === 'revoked' ? t('wf.share.status.revoked') : t('wf.share.status.pending')
    const STATUS_CLASSES: Readonly<Record<ReturnType<typeof statusTone>, string | undefined>> = {
      running: styles.workflowStatusRunning,
      waiting: styles.workflowStatusWaiting,
      completed: styles.workflowStatusCompleted,
      failed: styles.workflowStatusFailed,
      idle: styles.workflowStatusIdle,
    }

    /** One inspector field value. */
    const field = (key: string): string => fields[key] ?? ''
    /** Write one inspector field value. */
    const setField = (key: string, value: string): void => { setFields(current => ({ ...current, [key]: value })) }
    /** The display name of one node id. */
    const nodeName = (id: string): string => detail?.nodesList.find(node => node.id === id)?.title ?? id
    /** The edges incident to the picked node, incoming or outgoing. */
    const incidentEdges = (detail?.edgesList ?? []).filter(edge => edge.from === nodeId || edge.to === nodeId)

    return (
      <div className={styles.workflowScreen}>
        <aside className={styles.workflowSidebar}>
          <h3 className={styles.h2}>{t('wf.title')}</h3>
          <input value={flowName} placeholder={t('wf.namePlaceholder')} onChange={(event) => { setFlowName(event.target.value) }} />
          <select aria-label={t('wf.space')} value={flowSpaceId} onChange={(event) => { setFlowSpaceId(event.target.value) }}>
            {spaceOptions.map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
          </select>
          <button type="button" className={styles.primary} onClick={() => {
            if (flowName.trim().length === 0) return
            void workflows.create(flowName.trim(), flowSpaceId.length === 0 ? undefined : flowSpaceId).then((result) => { acceptFlows(result); if (result.ok) setFlowName('') })
          }}>{t('wf.create')}</button>
          <button type="button" onClick={() => { setTemplatesOpen(true) }}>{t('wf.templates')}</button>
          {flows.length === 0 ? <span className={styles.workflowEmpty}>{t('wf.empty')}</span> : null}
          {flows.map(flow => (
            <button key={flow.id} type="button" className={`${styles.workflowFlowButton} ${selected === flow.id ? styles.workflowFlowButtonActive : ''}`} onClick={() => { setSelected(flow.id) }}>
              {flow.name} · {flow.status} · {flow.nodes}/{flow.edges}{flow.cloud === undefined ? '' : ` · ${flow.cloud.cloudReady ? t('routines.cloudCloud') : t('routines.cloudPc')}`}
            </button>
          ))}
        </aside>
        <main className={styles.workflowMain}>
          {message !== null ? <div className={styles.workflowMessage}>{message}</div> : null}
          {selected === null ? <span>{t('wf.select')}</span> : (
            <>
              <div className={styles.workflowToolbar}>
                {selectedFlowReadOnly ? <span className={styles.cellMuted}>{t('wf.readOnly')}</span> : null}
                {selectedFlow?.cloud === undefined ? null : (
                  <span className={styles.workflowSpaceLabel} title={selectedFlow.cloud.note}>
                    {selectedFlow.cloud.cloudReady ? t('routines.cloudCloud') : t('routines.cloudPc')}
                  </span>
                )}
                <button type="button" className={styles.primary} disabled={selectedFlowReadOnly} onClick={() => { act(() => workflows.setStatus(selected, 'active')) }}>{t('wf.activate')}</button>
                <button type="button" disabled={selectedFlowReadOnly} onClick={() => { act(() => workflows.setStatus(selected, 'paused')) }}>{t('wf.pause')}</button>
                {selectedFlowShared ? null : (
                  <button type="button" className={styles.danger} onClick={() => {
                    void workflows.remove(selected).then((result) => {
                      if (!result.ok) { setMessage(result.error.message); return }
                      setSelected(null)
                      setFlows(result.value)
                      setMessage(null)
                    })
                  }}>{t('action.delete')}</button>
                )}
                {selectedFlowShared ? null : (
                  <button type="button" onClick={() => {
                    // A private flow stops being shared: no other member, and no
                    // other member's agent, reads or edits it.
                    void setWorkflowVisibility(selected, selectedFlow?.visibility === 'private' ? 'shared' : 'private')
                      .then((result) => { if (result.ok) setFlows(result.value); else setMessage(result.error.message) })
                      .catch((error: unknown) => { setMessage(String(error)) })
                  }}>{selectedFlow?.visibility === 'private' ? t('action.makeShared') : t('action.makePrivate')}</button>
                )}
                <button type="button" className={styles.primary} disabled={selectedFlowReadOnly} onClick={() => { addNode(selected) }}>{t('wf.addNode')}</button>
                <button type="button" onClick={() => { setLogsOpen(true) }}>{t('wf.logs')}</button>
                <button type="button" onClick={() => { void workflows.workflowVersions(selected).then((result) => { if (result.ok) { setFlowVersions(result.value); setVersionsOpen(true) } }) }}>{t('wf.versions')}</button>
                <button type="button" onClick={() => { setShareOpen(true) }}>{t('wf.share')}</button>
                <button type="button" onClick={() => { void workflows.exportFlow(selected, 'json').then((result) => { if (result.ok) openWorkflowExport(result.value) }) }}>{t('wf.exportJson')}</button>
                <button type="button" onClick={() => { void workflows.exportFlow(selected, 'archify').then((result) => { if (result.ok) openWorkflowExport(result.value) }) }}>{t('wf.exportArchify')}</button>
                <input aria-label={t('wf.concurrency')} placeholder={t('wf.concurrency')} value={concurrency}
                  onChange={(event) => { setConcurrency(event.target.value) }} />
                <button type="button" disabled={selectedFlowReadOnly} onClick={() => { saveConcurrency(selected) }}>{t('wf.concurrency.save')}</button>
                {selectedSpaceName === null
                  ? <span className={styles.workflowSpaceLabel}>{t('wf.space')}: {t('wf.personal')}</span>
                  : <span className={styles.workflowSpaceLabel}>{t('wf.space')}: {selectedSpaceName}</span>}
              </div>
              {selectedHealth === null ? null : (
                <div className={styles.workflowInspector}>
                  <span>{t('wf.health')}</span>
                  <span>{t('wf.health.runs')}: {selectedHealth.runs}</span>
                  <span>{t('wf.health.failures')}: {selectedHealth.failures}</span>
                  <span>{t('wf.health.review')}: {selectedHealth.needsReview}</span>
                  <span>{t('wf.health.retries')}: {selectedHealth.retries}</span>
                  {selectedHealth.deadlineAt === null ? null : <span>{t('wf.health.deadline')}: {selectedHealth.deadlineAt}</span>}
                </div>
              )}
              <div className={styles.workflowCanvasWrap}>
                <svg className={styles.workflowCanvas} viewBox="0 0 900 320"
                  onPointerDown={(event) => { panning.current = { x: event.clientX, y: event.clientY } }}
                  onPointerMove={(event) => {
                    const id = dragging.current
                    if (id !== null) {
                      dragged.current = true
                      const rect = (event.currentTarget).getBoundingClientRect()
                      const x = ((event.clientX - rect.left) / rect.width) * 900
                      const y = ((event.clientY - rect.top) / rect.height) * 320
                      setPositions(current => ({ ...current, [id]: { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 } }))
                      return
                    }
                    const start = panning.current
                    if (start === null) return
                    const dx = event.clientX - start.x
                    const dy = event.clientY - start.y
                    panning.current = { x: event.clientX, y: event.clientY }
                    setView(current => ({ ...current, x: current.x + dx, y: current.y + dy }))
                  }}
                  onPointerUp={() => { dragging.current = null; panning.current = null }}
                  onPointerLeave={() => { dragging.current = null; panning.current = null }}
                  onWheel={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect()
                    const px = ((event.clientX - rect.left) / rect.width) * 900
                    const py = ((event.clientY - rect.top) / rect.height) * 320
                    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1
                    setView((current) => {
                      const k = Math.min(3, Math.max(0.3, current.k * factor))
                      const scale = k / current.k
                      return { k, x: px - (px - current.x) * scale, y: py - (py - current.y) * scale }
                    })
                  }}>
                  <defs>
                    <marker id="wf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                      <path d="M 0 0 L 10 5 L 0 10 z" className={styles.workflowArrowHead} />
                    </marker>
                    <marker id="wf-arrow-cond" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                      <path d="M 0 0 L 10 5 L 0 10 z" className={styles.workflowArrowHeadConditional} />
                    </marker>
                  </defs>
                  <g transform={`translate(${String(view.x)}, ${String(view.y)}) scale(${String(view.k)})`}>
                    {detail?.edgesList.map((edge) => {
                      const from = byId.get(edge.from)
                      const to = byId.get(edge.to)
                      if (from === undefined || to === undefined) return null
                      const line = edgeLine(from, to)
                      return (
                        <line key={edge.id} className={edge.condition === null ? styles.workflowEdge : styles.workflowEdgeConditional}
                          markerEnd={edge.condition === null ? 'url(#wf-arrow)' : 'url(#wf-arrow-cond)'} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
                      )
                    })}
                    {nodes.map(node => (
                      <g key={node.id} className={styles.workflowNode} transform={`translate(${String(node.x)}, ${String(node.y)})`} onPointerDown={(event) => { event.stopPropagation(); dragging.current = node.id; dragged.current = false }} onClick={() => { pick(node.id) }}>
                        <rect className={`${styles.workflowNodeBody} ${kindIsTrigger(node.kind) ? styles.workflowNodeBodyTrigger : ''} ${nodeId === node.id ? styles.workflowNodeBodySelected : ''} ${connectFrom === node.id ? styles.workflowNodeBodyConnecting : ''}`} width={NODE_WIDTH} height={NODE_HEIGHT} rx={10} />
                        <rect className={`${styles.workflowNodeAccent} ${WORKFLOW_ACCENT_CLASSES[workflowKindTone(node.kind)] ?? ''}`} width={4} height={NODE_HEIGHT} rx={2} />
                        <text className={styles.workflowNodeTitle} x={12} y={24}>{node.title}</text>
                        <text className={styles.workflowNodeKind} x={12} y={42}>{node.kind}</text>
                        <g className={styles.workflowNodeEdit} role="button" aria-label={t('wf.editNode')} transform={`translate(${String(NODE_WIDTH - 28)}, 6)`} onPointerDown={(event) => { event.stopPropagation() }} onClick={(event) => { event.stopPropagation(); openNode(node.id) }}>
                          <rect className={styles.workflowNodeEditBg} width={20} height={18} rx={5} />
                          <path className={styles.workflowNodeEditGlyph} d="M5 12 L5 14.5 L7.5 14.5 L13.5 8.5 L11 6 Z" />
                        </g>
                      </g>
                    ))}
                  </g>
                </svg>
                <div className={styles.workflowZoom}>
                  <button type="button" aria-label={t('wf.zoomOut')} onClick={() => { setView(current => ({ ...current, k: Math.max(0.3, current.k / 1.2) })) }}>{'-'}</button>
                  <span>{`${String(Math.round(view.k * 100))}%`}</span>
                  <button type="button" aria-label={t('wf.zoomIn')} onClick={() => { setView(current => ({ ...current, k: Math.min(3, current.k * 1.2) })) }}>{'+'}</button>
                  <button type="button" onClick={() => { setView({ x: 0, y: 0, k: 1 }) }}>{t('wf.zoomReset')}</button>
                </div>
              </div>
              <Modal open={nodeOpen} onClose={() => { setNodeOpen(false) }} title={t('wf.node')} closeLabel={t('action.close')} className={styles.workflowModal ?? ''} contentClassName={styles.workflowModalContent ?? ''}>
                <div className={styles.workflowTabs}>
                  <button type="button" className={nodeTab === 'node' ? styles.workflowTabActive : styles.workflowTab} onClick={() => { setNodeTab('node') }}>{t('wf.tabNode')}</button>
                  <button type="button" className={nodeTab === 'connections' ? styles.workflowTabActive : styles.workflowTab} onClick={() => { setNodeTab('connections') }}>{t('wf.tabConnections')}</button>
                  <button type="button" className={nodeTab === 'routines' ? styles.workflowTabActive : styles.workflowTab} onClick={() => { setNodeTab('routines') }}>{t('wf.tabRoutines')}</button>
                </div>
                {nodeTab === 'node' ? (
                  <div className={styles.workflowTabPanel}>
                    <Field label={t('wf.kind')}>
                      <select aria-label={t('wf.kind')} value={kind} onChange={(event) => { if (nodeId !== null) changeKind(selected, nodeId, event.target.value); else setKind(event.target.value) }}>
                        {WORKFLOW_KINDS.map(value => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </Field>
                    <Field label={t('wf.nodeTitle')}>
                      <input value={title} placeholder={t('wf.nodeTitle')} onChange={(event) => { setTitle(event.target.value) }} />
                    </Field>
                    {kind === 'agent' ? (
                      <>
                        <RelationSelect label={t('wf.agent')} value={field('agentId')} options={agentOptions.map(agent => ({ id: agent.id, label: agent.name }))} onChange={(value) => { if (nodeId !== null) setRelation(selected, nodeId, 'agentId', value) }} />
                        <Field label={t('wf.instruction')}>
                          <textarea aria-label={t('wf.instruction')} value={field('instruction')} onChange={(event) => { setField('instruction', event.target.value) }} />
                        </Field>
                        <label className={styles.workflowCheck}>
                          <input type="checkbox" checked={field('useSpaceContext') !== ''} onChange={(event) => { setField('useSpaceContext', event.target.checked ? 'true' : '') }} />
                          {t('wf.useSpaceContext')}
                        </label>
                      </>
                    ) : null}
                    {kind === 'skill' ? (
                      <>
                        <RelationSelect label={t('wf.skill')} value={field('skillName')} options={skillOptions.map(skill => ({ id: skill.name, label: skill.name }))} onChange={(value) => { if (nodeId !== null) setRelation(selected, nodeId, 'skillName', value) }} />
                        <Field label={t('wf.instruction')}>
                          <textarea aria-label={t('wf.instruction')} value={field('instruction')} onChange={(event) => { setField('instruction', event.target.value) }} />
                        </Field>
                      </>
                    ) : null}
                    {kind === 'routine.invoke' ? (
                      <>
                        <RelationSelect label={t('wf.routine')} value={field('routineId')} options={routineOptions.map(routine => ({ id: routine.id, label: routine.name }))} onChange={(value) => { if (nodeId !== null) setRelation(selected, nodeId, 'routineId', value) }} />
                        <Field label={t('wf.input')}>
                          <input aria-label={t('wf.input')} value={field('input')} onChange={(event) => { setField('input', event.target.value) }} />
                        </Field>
                      </>
                    ) : null}
                    {kind === 'imap.action' ? (
                      <>
                        <RelationSelect label={t('wf.connection')} value={field('connectionId')} options={connectionOptions.map(connection => ({ id: connection.id, label: connection.label }))} onChange={(value) => { if (nodeId !== null) setRelation(selected, nodeId, 'connectionId', value) }} />
                        <Field label={t('wf.op')}>
                          <select aria-label={t('wf.op')} value={field('op') === '' ? 'search' : field('op')} onChange={(event) => { setField('op', event.target.value) }}>
                            {WORKFLOW_IMAP_OPS.map(op => <option key={op} value={op}>{op}</option>)}
                          </select>
                        </Field>
                        <Field label={t('wf.folder')}>
                          <input aria-label={t('wf.folder')} value={field('folder')} onChange={(event) => { setField('folder', event.target.value) }} />
                        </Field>
                      </>
                    ) : null}
                    {kind === 'smtp.send' || kind === 'notify' ? (
                      <>
                        <RelationSelect label={t('wf.connection')} value={field('connectionId')} options={connectionOptions.map(connection => ({ id: connection.id, label: connection.label }))} onChange={(value) => { if (nodeId !== null) setRelation(selected, nodeId, 'connectionId', value) }} />
                        <Field label={t('wf.text')}>
                          <textarea aria-label={t('wf.text')} value={kind === 'smtp.send' ? field('subject') : field('text')} onChange={(event) => { setField(kind === 'smtp.send' ? 'subject' : 'text', event.target.value) }} />
                        </Field>
                      </>
                    ) : null}
                    {kind === 'memory.remember' || kind === 'memory.teach' || kind === 'space.reference' ? (
                      <>
                        <RelationSelect label={t('wf.space')} value={field('spaceId')} options={spaceOptions.map(space => ({ id: space.id, label: space.title }))} onChange={(value) => { if (nodeId !== null) setRelation(selected, nodeId, 'spaceId', value) }} />
                        {kind === 'space.reference' ? null : (
                          <Field label={t('wf.text')}>
                            <textarea aria-label={t('wf.text')} value={field('text')} onChange={(event) => { setField('text', event.target.value) }} />
                          </Field>
                        )}
                      </>
                    ) : null}
                    {kind === 'mcp.call' ? (
                      <>
                        <Field label={t('wf.server')}>
                          <input aria-label={t('wf.server')} value={field('server')} onChange={(event) => { setField('server', event.target.value) }} />
                        </Field>
                        <Field label={t('wf.tool')}>
                          <input aria-label={t('wf.tool')} value={field('tool')} onChange={(event) => { setField('tool', event.target.value) }} />
                        </Field>
                      </>
                    ) : null}
                    {kind === 'board.create' ? (
                      <>
                        <Field label={t('wf.nodeTitle')}>
                          <input aria-label={t('wf.boardTitle')} value={field('title')} onChange={(event) => { setField('title', event.target.value) }} />
                        </Field>
                        <Field label={t('wf.summary')}>
                          <textarea aria-label={t('wf.summary')} value={field('summary')} onChange={(event) => { setField('summary', event.target.value) }} />
                        </Field>
                      </>
                    ) : null}
                    {kind === 'condition' || kind === 'transform' ? (
                      <Field label={t('wf.expression')}>
                        <input aria-label={t('wf.expression')} value={field('expression')} onChange={(event) => { setField('expression', event.target.value) }} />
                      </Field>
                    ) : null}
                    {kind === 'wait' ? (
                      <Field label={t('wf.seconds')}>
                        <input aria-label={t('wf.seconds')} inputMode="numeric" value={field('seconds')} onChange={(event) => { setField('seconds', event.target.value) }} />
                      </Field>
                    ) : null}
                    {kind === 'trigger.email' ? (
                      <Field label={t('wf.match')}>
                        <input aria-label={t('wf.match')} value={field('match')} onChange={(event) => { setField('match', event.target.value) }} />
                      </Field>
                    ) : null}
                    {kind === 'trigger.schedule' ? (
                      <>
                        <Field label={t('wf.schedule.recurrence')}>
                          <input aria-label={t('wf.schedule.recurrence')} placeholder={t('wf.schedule.recurrence')} value={scheduleRecurrence}
                            onChange={(event) => { setScheduleRecurrence(event.target.value) }} />
                        </Field>
                        <Field label={t('wf.schedule.timezone')}>
                          <input aria-label={t('wf.schedule.timezone')} placeholder={t('wf.schedule.timezone')} value={scheduleTimezone}
                            onChange={(event) => { setScheduleTimezone(event.target.value) }} />
                        </Field>
                        <Field label={t('wf.schedule.from')}>
                          <input aria-label={t('wf.schedule.from')} placeholder={t('wf.schedule.from')} value={scheduleFrom}
                            onChange={(event) => { setScheduleFrom(event.target.value) }} />
                        </Field>
                        <Field label={t('wf.schedule.to')}>
                          <input aria-label={t('wf.schedule.to')} placeholder={t('wf.schedule.to')} value={scheduleTo}
                            onChange={(event) => { setScheduleTo(event.target.value) }} />
                        </Field>
                        <Field label={t('wf.schedule.days')}>
                          <input aria-label={t('wf.schedule.days')} placeholder={t('wf.schedule.days')} value={scheduleDays}
                            onChange={(event) => { setScheduleDays(event.target.value) }} />
                        </Field>
                        <label className={styles.workflowCheck}>
                          <input type="checkbox" checked={scheduleBusinessDays}
                            onChange={(event) => { setScheduleBusinessDays(event.target.checked) }} />
                          {t('wf.schedule.businessDays')}
                        </label>
                      </>
                    ) : null}
                    <div className={styles.workflowActions}>
                      <button type="button" className={styles.primary} disabled={nodeId === null} onClick={() => { if (nodeId !== null) saveNode(selected, nodeId) }}>{t('wf.save')}</button>
                      {kind === 'trigger.schedule' ? (
                        <button type="button" disabled={nodeId === null} onClick={() => { if (nodeId !== null) saveSchedule(selected, nodeId) }}>{t('wf.schedule.save')}</button>
                      ) : null}
                      <button type="button" disabled={nodeId === null} onClick={() => { setConnectFrom(nodeId) }}>{t('wf.connect')}</button>
                      <button type="button" disabled={nodeId === null} onClick={() => { if (nodeId !== null) deleteNode(selected, nodeId) }}>{t('wf.removeNode')}</button>
                    </div>
                    <span className={styles.workflowHint}>
                      {connectFrom === null ? t('wf.hintEdit') : t('wf.hintConnect')}
                    </span>
                  </div>
                ) : null}
                {nodeTab === 'connections' ? (
                  <div className={styles.workflowTabPanel}>
                    {incidentEdges.length > 0 ? incidentEdges.map(edge => (
                      <div key={edge.id} className={styles.workflowRunRow}>
                        <span>{nodeName(edge.from)} → {nodeName(edge.to)}{edge.condition === null ? '' : ` · ${edge.condition}`}</span>
                        <button type="button" onClick={() => { dropEdge(selected, edge.id) }}>{t('wf.disconnect')}</button>
                      </div>
                    )) : <span className={styles.workflowEmpty}>{t('wf.noConnections')}</span>}
                  </div>
                ) : null}
                {nodeTab === 'routines' ? (
                  <div className={styles.workflowTabPanel}>
                    <Field label={t('wf.routine')}>
                      <select aria-label={t('wf.routine')} value={routinePick} onChange={(event) => { setRoutinePick(event.target.value) }}>
                        <option value="">—</option>
                        {routineOptions.map(routine => <option key={routine.id} value={routine.id}>{routine.name}</option>)}
                      </select>
                    </Field>
                    <button type="button" className={styles.primary} disabled={routinePick.length === 0} onClick={() => { addRoutineNode(selected, routinePick) }}>{t('wf.addRoutineNode')}</button>
                    {links.length === 0 ? <span className={styles.workflowEmpty}>{t('wf.links.empty')}</span> : links.map(link => (
                      <div key={`${link.direction}:${link.routineId}:${link.workflowId}`}>
                        {link.direction === 'routine-to-workflow'
                          ? `${link.routineName} → ${link.workflowName}`
                          : `${link.workflowName} → ${link.routineName}`}
                      </div>
                    ))}
                  </div>
                ) : null}
              </Modal>
              <Modal open={versionsOpen} onClose={() => { setVersionsOpen(false) }} title={t('wf.versions')} closeLabel={t('action.close')}>
                {flowVersions.length === 0 ? <span className={styles.workflowEmpty}>{t('wf.noVersions')}</span> : flowVersions.map(version => (
                  <div key={version.version} className={styles.workflowRunRow}>
                    <span>
                      <span className={styles.cellData}>{String(version.version)}</span>
                      {' · '}{version.name}{' · '}
                      <span className={styles.cellData}>{`${String(version.nodes)}/${String(version.edges)}`}</span>
                      {' · '}
                      <span className={styles.cellData}>{version.createdAt}</span>
                    </span>
                    <button type="button" onClick={() => { act(() => workflows.restoreWorkflow(selected, version.version)); setVersionsOpen(false) }}>{t('ctx.restore')}</button>
                  </div>
                ))}
              </Modal>
              {/* Run history and health live in the Logs modal. */}
              <Modal open={logsOpen} onClose={() => { setLogsOpen(false) }} title={t('wf.runs')} closeLabel={t('action.close')}>
                {selectedHealth === null ? null : (
                  <div className={styles.workflowHealthRow}>
                    <span>{t('wf.health.runs')}: {selectedHealth.runs}</span>
                    <span>{t('wf.health.failures')}: {selectedHealth.failures}</span>
                    <span>{t('wf.health.review')}: {selectedHealth.needsReview}</span>
                    <span>{t('wf.health.retries')}: {selectedHealth.retries}</span>
                    {selectedHealth.deadlineAt === null ? null : <span>{t('wf.health.deadline')}: {selectedHealth.deadlineAt}</span>}
                  </div>
                )}
                {runs.length === 0 ? <span className={styles.workflowEmpty}>{t('wf.noRuns')}</span> : runs.map(run => (
                  <div key={run.id} className={styles.workflowRunRow}>
                    <span className={`${styles.workflowStatusDot} ${STATUS_CLASSES[statusTone(run.status)]}`} />
                    <span>{run.status}</span><span className={styles.workflowRunWhen}>{run.createdAt}</span>
                  </div>
                ))}
              </Modal>
              <Modal open={shareOpen} onClose={() => { setShareOpen(false) }} title={t('wf.share')} closeLabel={t('action.close')} className={styles.shareDialogWide ?? ''}>
                <div className={styles.workflowForm}>
                  <Field label={t('wf.share.email')}>
                    <input aria-label={t('wf.share.email')} placeholder={t('wf.share.email')} value={shareEmail}
                      onChange={(event) => { setShareEmail(event.target.value) }} />
                  </Field>
                  <Field label={t('wf.share.permissions')}>
                    <div className={styles.workflowPermissions}>
                      {SHARE_PERMISSION_OPTIONS.map(permission => (
                        <label key={permission} className={`${styles.workflowPermission} ${sharePermissions.includes(permission) ? styles.workflowPermissionOn : ''}`}>
                          <input type="checkbox" checked={sharePermissions.includes(permission)}
                            onChange={() => { togglePermission(permission) }} />
                          {sharePermissionLabel(t, permission)}
                        </label>
                      ))}
                    </div>
                  </Field>
                  <button type="button" className={styles.primary} onClick={() => { shareFlow(selected) }}>{t('wf.share.submit')}</button>
                </div>
                {grants.length === 0 ? <span className={styles.workflowEmpty}>{t('wf.share.none')}</span> : grants.map(grant => (
                  <div key={grant.id} className={styles.workflowRunRow}>
                    <span>{grant.granteeEmail}</span>
                    <span className={styles.workflowRunWhen}>{grant.permissions.map(permission => sharePermissionLabel(t, permission)).join(', ')}</span>
                    <span>{statusLabel(grant.status)}</span>
                    <button type="button" onClick={() => { revokeGrant(grant.id) }}>{t('wf.share.revoke')}</button>
                  </div>
                ))}
              </Modal>
            </>
          )}
          <Modal open={templatesOpen} onClose={() => { setTemplatesOpen(false) }} title={t('wf.templates')} closeLabel={t('action.close')}>
            <div className={styles.workflowForm}>
              <Field label={t('wf.templates')}>
                <select aria-label={t('wf.templates')} value={templateId} onChange={(event) => { setTemplateId(event.target.value) }}>
                  <option value="">{t('wf.templates.pick')}</option>
                  {templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
                </select>
              </Field>
              <button type="button" className={styles.primary} disabled={templateId.length === 0} onClick={() => { useTemplate(); setTemplatesOpen(false) }}>{t('wf.templates.use')}</button>
              <Field label={t('wf.import')}>
                <input type="file" accept="application/json,.json" onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file === undefined) return
                  void file.text().then(text => workflows.importFlow(text)).then((result) => {
                    acceptFlows(result)
                    setTemplatesOpen(false)
                  })
                  event.target.value = ''
                }} />
              </Field>
            </div>
          </Modal>
        </main>
      </div>
    )
  }
}

/** Contexto: the versioned, approvable Workspace/Space context, separate from Memory. */
/** Name one context entry's Space, or the personal scope, without leaking ids. */
function contextSpaceName(t: ScreenProps['t'], spaces: readonly { readonly id: string; readonly title: string }[], id: string | null): string {
  if (id === null) return t('ctx.personal')
  return spaces.find(space => space.id === id)?.title ?? t('memory.deletedSpace')
}

function contextScreen() {
  return function FaberloomContext(props: ScreenProps) {
    const { t } = props
    const { overview } = useOverview(props)
    const [reload, setReload] = useState(0)
    const list = useLazy<readonly FaberLoomContextRow[]>(() => props.context.entries(), [reload])
    const rows = list.kind === 'ready' ? list.value : []
    const [selected, setSelected] = useState<string | null>(null)
    const [title, setTitle] = useState('')
    const [body, setBody] = useState('')
    const [newTitle, setNewTitle] = useState('')
    const [newBody, setNewBody] = useState('')
    const [spaceId, setSpaceId] = useState('')
    const [versions, setVersions] = useState<readonly FaberLoomContextVersionRow[]>([])
    const [message, setMessage] = useState<string | null>(null)
    const chosen = rows.find(row => row.id === selected) ?? null

    const visibilityLabel = (visibility: string): string =>
      visibility === 'shared' ? t('ctx.visibility.shared')
        : visibility === 'pending' ? t('ctx.visibility.pending')
          : t('ctx.visibility.local')

    const versionLabel = (version: number): string => `${t('ctx.versionLabel')}${String(version)}`
    const versionDetail = (version: FaberLoomContextVersionRow): string =>
      `${versionLabel(version.version)} · ${version.authorId} · ${version.createdAt}`

    const refresh = (result: Result<readonly FaberLoomContextRow[]>): void => {
      if (result.ok) { setMessage(null); setReload(value => value + 1) } else setMessage(result.error.message)
    }
    const reloadVersions = (id: string): void => {
      void props.context.versions(id).then((next) => { if (next.ok) setVersions(next.value) })
    }
    const open = (id: string): void => {
      const row = rows.find(candidate => candidate.id === id)
      if (row === undefined) return
      setSelected(id)
      setTitle(row.title)
      setBody(row.body)
      reloadVersions(id)
    }

    const columns: readonly Column<FaberLoomContextRow>[] = [
      { key: 'title', header: t('col.title'), cell: row => <span className={styles.cellName}>{row.title}</span> },
      { key: 'visibility', header: t('ctx.visibility'), cell: row => <Chip>{visibilityLabel(row.visibility)}</Chip> },
      { key: 'space', header: t('col.space'), cell: row => <span className={styles.cellMuted}>{contextSpaceName(t, overview?.spaces ?? [], row.spaceId)}</span> },
      { key: 'version', header: t('ctx.version'), align: 'end', cell: row => <span className={styles.cellMuted}>{versionLabel(row.version)}</span> },
      { key: 'updated', header: t('col.date'), cell: row => <span className={styles.cellData}>{row.updatedAt}</span> },
    ]

    return (
      <Screen title={t('ctx.title')} subtitle={t('ctx.subtitle')}
        trailing={(
          <>
            <select className={styles.paneSearch} style={{ width: 200, padding: '8px 10px' }} value={spaceId} aria-label={t('ctx.space')}
              onChange={(event) => { setSpaceId(event.target.value) }}>
              <option value="">{t('ctx.personal')}</option>
              {(overview?.spaces ?? []).map(space => <option key={space.id} value={space.id}>{space.title}</option>)}
            </select>
            <input className={styles.paneSearch} style={{ width: 180, padding: '8px 10px' }} value={newTitle} placeholder={t('ctx.newPlaceholder')} onChange={(event) => { setNewTitle(event.target.value) }} />
            <input className={styles.paneSearch} style={{ width: 220, padding: '8px 10px' }} value={newBody} placeholder={t('ctx.bodyPlaceholder')} onChange={(event) => { setNewBody(event.target.value) }} />
            <button className={styles.primary} type="button" onClick={() => {
              if (newTitle.trim().length === 0) { setMessage(t('state.needsText')); return }
              setMessage(null)
              void props.context.create(newTitle.trim(), newBody, spaceId.length === 0 ? undefined : spaceId).then((result) => {
                if (result.ok) { setNewTitle(''); setNewBody('') }
                refresh(result)
              })
            }}>{t('ctx.create')}</button>
            <button className={styles.secondary} type="button" onClick={() => {
              void props.context.export(spaceId.length === 0 ? undefined : spaceId, 'json').then((result) => {
                if (!result.ok) { setMessage(result.error.message); return }
                const blob = new Blob([result.value.content], { type: 'application/json' })
                const url = URL.createObjectURL(blob)
                const anchor = document.createElement('a')
                anchor.href = url
                anchor.download = result.value.filename
                anchor.click()
                URL.revokeObjectURL(url)
              })
            }}>{t('ctx.export')}</button>
            <label className={`${styles.secondary} ${styles.fileAction}`} style={{ cursor: 'pointer' }}>
              {t('ctx.import')}
              <input type="file" accept="application/json,.json" style={{ display: 'none' }} aria-label={t('ctx.import')} onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file === undefined) return
                void file.text().then(text => props.context.import(text)).then(refresh)
              }} />
            </label>
          </>
        )}>
        <Feedback t={t} message={list.kind === 'error' ? list.message : message} />
        <DataTable columns={columns} rows={rows} selectedId={selected} onSelect={open}
          emptyTitle={t('state.empty.title')} emptyText={t('ctx.empty')} labels={tableLabels(t)} />
        <Modal
          open={selected !== null}
          onClose={() => { setSelected(null) }}
          title={chosen === null ? t('ctx.detail') : chosen.title}
          closeLabel={t('action.close')}
          className={styles.panelDialog ?? ''}
          footer={selected === null ? undefined : (
            <span className={styles.tools}>
              {chosen?.shared === true && chosen.canDelete !== true ? null : (
                <button className={styles.danger} type="button" onClick={() => {
                  void props.context.remove(selected).then((result) => { if (result.ok) setSelected(null); refresh(result) })
                }}>{t('ctx.remove')}</button>
              )}
              <button className={styles.secondary} type="button" onClick={() => {
                void props.context.approve(selected).then((result) => {
                  refresh(result); reloadVersions(selected)
                })
              }}>{t('ctx.approve')}</button>
              <button className={styles.secondary} type="button" onClick={() => {
                void props.context.reject(selected).then((result) => {
                  refresh(result); reloadVersions(selected)
                })
              }}>{t('ctx.reject')}</button>
              <button className={styles.ghost} type="button" onClick={() => { setSelected(null) }}>{t('action.close')}</button>
              <button className={styles.primary} type="button" onClick={() => {
                void props.context.update(selected, title, body).then((result) => { refresh(result); reloadVersions(selected) })
              }}>{t('ctx.save')}</button>
            </span>
          )}>
          {selected === null
            ? null
            : (
              <>
                <Field label={t('ctx.title')}><input aria-label={t('ctx.title')} value={title} onChange={(event) => { setTitle(event.target.value) }} /></Field>
                <Field label={t('ctx.body')}><textarea aria-label={t('ctx.body')} value={body} onChange={(event) => { setBody(event.target.value) }} /></Field>
                <p className={styles.hint}>{t('ctx.approveHint')}</p>
                <h4>{t('ctx.versions')}</h4>
                {versions.length === 0 ? <span className={styles.workflowEmpty}>{t('ctx.noVersions')}</span> : versions.map(version => (
                  <div key={version.version} className={styles.workflowRunRow}>
                    <span className={styles.cellMuted}>{versionDetail(version)}</span>
                    <button className={styles.ghost} type="button" onClick={() => {
                      void props.context.restore(selected, version.version).then((result) => {
                        refresh(result); reloadVersions(selected)
                      })
                    }}>{t('ctx.restore')}</button>
                  </div>
                ))}
              </>
            )}
        </Modal>
      </Screen>
    )
  }
}

/** One line of the work-flow approval diff. */
interface WorkflowDiffLine {
  readonly id: string
  readonly op: string
  readonly labelKey: 'approvals.nodeAdd' | 'approvals.nodeRemove' | 'approvals.nodeChange' | 'approvals.edgeAdd' | 'approvals.edgeRemove'
  readonly text: string
}

/** Compare a work-flow proposal against its base as labelled diff lines. */
function workflowDiffLines(base: FaberLoomWorkflowGraph, proposed: FaberLoomWorkflowGraph): readonly WorkflowDiffLine[] {
  const lines: WorkflowDiffLine[] = []
  const baseNodes = new Map(base.nodes.map(node => [node.id, node]))
  const proposedNodes = new Map(proposed.nodes.map(node => [node.id, node]))
  for (const node of proposed.nodes) {
    const before = baseNodes.get(node.id)
    if (before === undefined) {
      lines.push({ id: `+n${node.id}`, op: '+', labelKey: 'approvals.nodeAdd', text: `${node.title} (${node.kind})` })
      continue
    }
    if (before.title !== node.title || before.kind !== node.kind) {
      lines.push({ id: `~n${node.id}`, op: '~', labelKey: 'approvals.nodeChange', text: `${node.id}: ${before.title}/${before.kind} → ${node.title}/${node.kind}` })
    }
  }
  for (const node of base.nodes) {
    if (!proposedNodes.has(node.id)) lines.push({ id: `-n${node.id}`, op: '-', labelKey: 'approvals.nodeRemove', text: `${node.title} (${node.kind})` })
  }
  const edgeKey = (edge: { readonly from: string; readonly to: string }): string => `${edge.from} → ${edge.to}`
  const baseEdges = new Set(base.edges.map(edgeKey))
  const proposedEdges = new Set(proposed.edges.map(edgeKey))
  for (const edge of proposed.edges) {
    if (!baseEdges.has(edgeKey(edge))) lines.push({ id: `+e${edge.id}`, op: '+', labelKey: 'approvals.edgeAdd', text: edgeKey(edge) })
  }
  for (const edge of base.edges) {
    if (!proposedEdges.has(edgeKey(edge))) lines.push({ id: `-e${edge.id}`, op: '-', labelKey: 'approvals.edgeRemove', text: edgeKey(edge) })
  }
  return lines
}

/** Aprobaciones: the owner's pending context and staged work-flow changes. */
function approvalsScreen() {
  return function FaberloomApprovals(props: ScreenProps) {
    const { t, context, approvals } = props
    const { overview } = useOverview(props)
    const [contextRows, setContextRows] = useState<readonly FaberLoomContextRow[]>([])
    const [changes, setChanges] = useState<readonly FaberLoomWorkflowPendingRow[]>([])
    const [message, setMessage] = useState<string | null>(null)

    useEffect(() => {
      void approvals.contextEntries().then((result) => { if (result.ok) setContextRows(result.value) })
      void approvals.workflowChanges().then((result) => { if (result.ok) setChanges(result.value) })
    }, [approvals])

    const pendingContext = contextRows.filter(row => row.visibility === 'pending')
    const preview = (text: string): string => {
      const flat = text.replace(/\s+/g, ' ').trim()
      return flat.length <= 120 ? flat : `${flat.slice(0, 120).trimEnd()}…`
    }
    const decide = (row: FaberLoomContextRow, approve: boolean): void => {
      void (approve ? context.approve(row.id) : context.reject(row.id)).then((result) => {
        if (result.ok) setContextRows(result.value)
      })
    }
    const contextColumns: readonly Column<FaberLoomContextRow>[] = [
      { key: 'title', header: t('col.title'), cell: row => <span className={styles.cellName}>{row.title}</span> },
      { key: 'author', header: t('approvals.author'), cell: row => <span className={styles.cellData}>{row.authorId}</span> },
      { key: 'space', header: t('col.space'), cell: row => <span className={styles.cellMuted}>{contextSpaceName(t, overview?.spaces ?? [], row.spaceId)}</span> },
      { key: 'body', header: t('ctx.body'), cell: row => <span className={styles.cellMuted}>{preview(row.body)}</span> },
      {
        key: 'decide', header: t('approvals.decide'), cell: row => (
          <span className={styles.tools}>
            <button className={styles.primary} type="button" onClick={() => { decide(row, true) }}>{t('approvals.accept')}</button>
            <button className={styles.ghost} type="button" onClick={() => { decide(row, false) }}>{t('approvals.reject')}</button>
          </span>
        ),
      },
    ]

    return (
      <Screen title={t('approvals.title')} subtitle={t('approvals.subtitle')}
        trailing={(
          <button className={styles.secondary} type="button" onClick={() => {
            void approvals.syncContext().then((result) => {
              if (result.ok) setContextRows(result.value)
              else setMessage(result.error.message)
            })
          }}>{t('approvals.sync')}</button>
        )}>
        <Feedback t={t} message={message} />
        <section className={styles.workflowSection}>
          <h4>{t('approvals.context')} ({String(pendingContext.length)})</h4>
          <p className={styles.hint}>{t('approvals.pendingHint')}</p>
          <DataTable columns={contextColumns} rows={pendingContext} labels={tableLabels(t)}
            selectedId={null} onSelect={() => undefined}
            emptyTitle={t('state.empty.title')} emptyText={t('approvals.noContext')} />
        </section>
        <section className={styles.workflowSection}>
          <h4>{t('approvals.workflows')} ({String(changes.length)})</h4>
          <p className={styles.hint}>{t('approvals.flowHint')}</p>
          {changes.length === 0
            ? <span className={styles.workflowEmpty}>{t('approvals.noWorkflows')}</span>
            : changes.map(change => (
              <div key={change.workflowId} className={styles.workflowSection}>
                <div className={styles.workflowRunRow}>
                  <span className={styles.cellName}>
                    {change.name}
                    {' · '}{t('approvals.proposedBy')}{' '}
                    <span className={styles.cellData}>{change.proposerId}</span>
                    {' · '}
                    <span className={styles.cellData}>{String(change.baseVersion)}</span>
                  </span>
                  <span className={styles.tools}>
                    <button className={styles.primary} type="button" onClick={() => {
                      void approvals.acceptWorkflow(change.workflowId).then((result) => { if (result.ok) setChanges(result.value) })
                    }}>{t('approvals.accept')}</button>
                    <button className={styles.ghost} type="button" onClick={() => {
                      void approvals.rejectWorkflow(change.workflowId).then((result) => { if (result.ok) setChanges(result.value) })
                    }}>{t('approvals.reject')}</button>
                  </span>
                </div>
                {workflowDiffLines(change.base, change.proposed).map(line => (
                  <div key={line.id} className={styles.workflowRunRow}>
                    <span className={styles.cellMuted}>{line.op} {t(line.labelKey)}: {line.text}</span>
                  </div>
                ))}
              </div>
            ))}
        </section>
      </Screen>
    )
  }
}

/** Agents and Skills in one panel, switched by a tab, so the sidebar lists one row. */
function agentsAndSkillsScreen() {
  const AgentsPage = agentsScreen()
  const SkillsPage = skillsScreen()
  return function FaberloomAgentsAndSkills(props: ScreenProps) {
    const [tab, setTab] = useState<'agents' | 'skills'>('agents')
    const [refresh, setRefresh] = useState(0)
    const tabs = (
      <>
        {isDesktopApplication()
          ? (
            <HarnessInstallWizard
              t={props.t}
              pickSource={props.pickArchive}
              install={props.installHarness}
              onChanged={() => { setRefresh(value => value + 1) }}
            />
          )
          : null}
        <AgentsSkillsTabs t={props.t} active={tab} onSelect={setTab} />
      </>
    )
    return tab === 'agents'
      ? <AgentsPage {...props} tabs={tabs} />
      : <SkillsPage {...props} tabs={tabs} refresh={refresh} />
  }
}

/** The FaberLoom sections in sidebar order. The glyphs are the product's own
 *  icon system (`FlIcon*`, 24×24 / stroke 1.75): the brand set carries the
 *  weaving vocabulary — SpaceLoom for a conversation, WorkLoom for the work
 *  bench, Curation for the pipeline, Criterio for a human approval, StackLoom
 *  for the knowledge layers, KnowledgeIndex for incoming material, Workspace
 *  for a Space — and the standard set covers the rest. */
/** Case-insensitive path equality between the host's root and a session's cwd. */
function sameDirectory(left: string | undefined, right: string | undefined): boolean {
  if (left === undefined || right === undefined) return false
  const normalize = (value: string): string => value.replace(/\\/gu, '/').replace(/\/+$/u, '').toLowerCase()
  return normalize(left) === normalize(right)
}

/** Substring first, then in-order subsequence, so a partial name still matches. */
function matchesQuery(text: string, query: string): boolean {
  const haystack = text.toLowerCase()
  const needle = query.toLowerCase()
  if (haystack.includes(needle)) return true
  let index = 0
  for (const character of haystack) {
    if (character === needle[index]) index += 1
    if (index === needle.length) return true
  }
  return needle.length === 0
}

/** One folder path normalized for prefix comparison, safe for an old row. */
function folderKey(path: unknown): string {
  return typeof path === 'string' ? path.replace(/\\/gu, '/').replace(/\/+$/u, '') : ''
}

/** The last two folder segments, safe for a Space row without a folder. */
function folderTail(path: unknown): string {
  const key = folderKey(path)
  if (key.length === 0) return ''
  return key.split('/').filter(Boolean).slice(-2).join('/')
}

/** Bytes in the reader's own unit notation. */
function sizeLabel(bytes: number): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return new Intl.NumberFormat(undefined, {
    style: 'unit', unit: units[index], unitDisplay: 'short', maximumFractionDigits: 1,
  }).format(value)
}

/** Parent path, empty at the area root. */
function parentOfPath(path: string): string {
  return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
}

/** Pre-order tree order: folders before files at every level, then by name. */
function treeOrder(entries: readonly FaberLoomSpaceTreeEntry[]): readonly FaberLoomSpaceTreeEntry[] {
  const kinds = new Map(entries.map(entry => [entry.path, entry.kind]))
  return [...entries].sort((left, right) => {
    const a = left.path.split('/')
    const b = right.path.split('/')
    const shared = Math.min(a.length, b.length)
    for (let index = 0; index < shared; index += 1) {
      const leftSegment = a[index]
      const rightSegment = b[index]
      if (leftSegment === undefined || rightSegment === undefined || leftSegment === rightSegment) continue
      const prefixA = a.slice(0, index + 1).join('/')
      const prefixB = b.slice(0, index + 1).join('/')
      const rankA = kinds.get(prefixA) === 'directory' ? 0 : 1
      const rankB = kinds.get(prefixB) === 'directory' ? 0 : 1
      return rankA - rankB || leftSegment.localeCompare(rightSegment, 'es', { numeric: true })
    }
    return a.length - b.length
  })
}

/** Whether every folder above one path is expanded. */
function ancestorsExpanded(spaceId: string, path: string, open: ReadonlySet<string>): boolean {
  let parent = parentOfPath(path)
  while (parent !== '') {
    if (!open.has(`${spaceId}\u0000${parent}`)) return false
    parent = parentOfPath(parent)
  }
  return true
}

/** CSV files are spreadsheets to the reader; every other type keeps its own mark. */
function fileIconKind(name: string): FileKind {
  return fileKindOf(name)
}

/** One session (or the no-session bucket) and the entries it wrote. */
interface FileGroup {
  readonly key: string
  readonly title: string
  readonly at: number
  readonly entries: readonly FaberLoomSpaceTreeEntry[]
}

/**
 * Workspaces: the folders this machine registered, the Spaces each one hosts,
 * their sub Spaces, and the Sessions of every Workspace.
 *
 * This is the product's own tree. The stock sidebar browser registers the same
 * hole but reads the platform workspace stream, which a composition that mounts
 * the FaberLoom column does not feed; here the Workspaces come from the
 * framework's `useWorkspaces` snapshot and the Spaces from the plugin overview,
 * so the two sources meet in one place.
 */

/** Files: a Space's folder grouped by the Session that wrote each file, or as a plain tree. */
function filesScreen() {
  return function FaberloomFiles(props: ScreenProps) {
    const { t, spaceTree, openSpaceFile, renameSpaceEntry, archiveSpaceEntries, createSpaceFromFolder, useSessions, useWorkspaces } = props
    const { overview } = useOverview(props)
    const sessionsById = useSessions(state => state.byId)
    const sessions = useMemo(() => Object.values(sessionsById), [sessionsById])
    const workspaceItems = useWorkspaces(state => state.items)
    // Two Spaces can mirror the same folder (one row per machine); the folder,
    // not the title, is the identity: sibling sub-spaces may share a title.
    const spaces = useMemo(() => uniqueSpaces(overview?.spaces ?? []), [overview])
    const spaceById = useMemo(() => new Map(spaces.map(space => [space.id, space])), [spaces])
    const childSpaces = useMemo(() => {
      const map = new Map<string, FaberLoomOverview['spaces'][number][]>()
      for (const space of spaces) {
        if (space.parentId === null || !spaceById.has(space.parentId)) continue
        const list = map.get(space.parentId) ?? []
        list.push(space)
        map.set(space.parentId, list)
      }
      return map
    }, [spaces, spaceById])
    const rootSpaces = useMemo(
      () => spaces.filter(space => space.parentId === null || !spaceById.has(space.parentId)),
      [spaces, spaceById],
    )
    // The parent's folder contains the child's folder. Hide that raw folder from
    // the parent tree: the child Space row below it is the same entry, expanded
    // with its own files and sessions.
    const hiddenChildFolders = useMemo(() => {
      const hidden = new Map<string, ReadonlySet<string>>()
      for (const [parentId, children] of childSpaces) {
        const parent = spaceById.get(parentId)
        if (parent === undefined) continue
        const separator = parent.folderPath.includes('\\') ? '\\' : '/'
        const paths = new Set<string>()
        for (const child of children) {
          if (!child.folderPath.startsWith(`${parent.folderPath}${separator}`)) continue
          paths.add(child.folderPath.slice(parent.folderPath.length + 1).split(separator).join('/'))
        }
        hidden.set(parentId, paths)
      }
      return hidden
    }, [childSpaces, spaceById])
    const [query, setQuery] = useState('')
    const [search, setSearch] = useState('')
    const [mode, setMode] = useState<'session' | 'folder'>('session')
    const [trees, setTrees] = useState<Record<string, { readonly root: string; readonly entries: readonly FaberLoomSpaceTreeEntry[] }>>({})
    const [openSpaces, setOpenSpaces] = useState<ReadonlySet<string>>(new Set())
    const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set())
    const [openFolders, setOpenFolders] = useState<ReadonlySet<string>>(new Set())
    const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [renaming, setRenaming] = useState<{ readonly spaceId: string; readonly path: string; readonly name: string } | null>(null)
    const [removing, setRemoving] = useState<ReadonlyArray<{ readonly spaceId: string; readonly paths: readonly string[] }> | null>(null)

    const reloadSpace = (spaceId: string): void => {
      void spaceTree(spaceId).then((result) => {
        if (result.ok) setTrees(current => ({ ...current, [spaceId]: result.value }))
        else setError(result.error.message)
      }).catch(() => { setError(t('panel.files.loadError')) })
    }

    const loadSpace = (spaceId: string): void => {
      if (trees[spaceId] !== undefined) return
      reloadSpace(spaceId)
    }

    const toggleSpace = (spaceId: string): void => {
      const next = new Set(openSpaces)
      if (next.has(spaceId)) next.delete(spaceId)
      else {
        next.add(spaceId)
        loadSpace(spaceId)
      }
      setOpenSpaces(next)
    }

    const toggle = (setter: typeof setOpenFolders, key: string): void => {
      setter((current) => {
        const next = new Set(current)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      })
    }

    const toggleSelected = (key: string): void => {
      setSelected((current) => {
        const next = new Set(current)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      })
    }

    // A selected folder can become a sub-space of the folder's current Space.
    const selectedFolder = useMemo(() => {
      if (selected.size !== 1) return undefined
      const [key] = [...selected]
      if (key === undefined) return undefined
      const [spaceId, path] = key.split('\u0000')
      if (spaceId === undefined || path === undefined) return undefined
      const tree = trees[spaceId]
      const entry = tree?.entries.find(candidate => candidate.path === path)
      if (tree === undefined || entry === undefined || entry.kind !== 'directory') return undefined
      const separator = tree.root.includes('\\') ? '\\' : '/'
      const absolute = `${tree.root.replace(/[\\/]+$/u, '')}${separator}${path.split('/').join(separator)}`
      return { spaceId, path, name: entry.name, absolute }
    }, [selected, trees])

    const selectedFolderIsSpace = selectedFolder !== undefined
      && (overview?.spaces ?? []).some(space => space.folderPath === selectedFolder.absolute)

    const convertFolder = (): void => {
      if (selectedFolder === undefined) return
      setBusy(`${selectedFolder.spaceId}\u0000${selectedFolder.path}`)
      setError(null)
      setNotice(null)
      void createSpaceFromFolder(selectedFolder.name, selectedFolder.absolute, selectedFolder.spaceId)
        .then((result) => {
          if (!result.ok) { setError(result.error.message); return }
          setNotice(t('spaces.converted'))
          setSelected(new Set())
          reloadSpace(selectedFolder.spaceId)
        })
        .catch((cause: unknown) => { setError(String(cause)) })
        .finally(() => { setBusy(null) })
    }

    const sessionOf = (spaceId: string, root: string, at: string): SessionSummary | undefined => {
      const stamp = Date.parse(at)
      const space = spaceById.get(spaceId)
      const workspace = (space?.workspaceId === null || space?.workspaceId === undefined
        ? undefined
        : workspaceItems.find(candidate => String(candidate.workspaceId) === space.workspaceId))
        ?? workspaceItems.find(candidate => sameDirectory(candidate.path, root))
      const memberIds = new Set(workspace?.sessionIds.map(String) ?? [])
      const candidates = sessions.filter((session) => {
        // A blank session is the workspace's empty slot, not a conversation:
        // attributing files to it would label them with the folder's name.
        if (session.blank) return false
        // Workspace membership is authoritative after a move; cwd is the
        // fallback for a workspace whose session summaries are still loading.
        return memberIds.size > 0 ? memberIds.has(String(session.id)) : sameDirectory(session.cwd, root)
      })
      let best: SessionSummary | undefined
      for (const session of candidates) {
        if (session.updatedAt < stamp) continue
        if (best === undefined || session.updatedAt < best.updatedAt) best = session
      }
      // A file can be written after its turn ended (attachments, extracted
      // text, a user edit). The newest session in the same Workspace still
      // owns it; do not fall back to "Sin sesión" while that session exists.
      return best ?? candidates.sort((left, right) => right.updatedAt - left.updatedAt)[0]
    }

    const withFolders = (
      all: readonly FaberLoomSpaceTreeEntry[],
      files: readonly FaberLoomSpaceTreeEntry[],
    ): readonly FaberLoomSpaceTreeEntry[] => {
      const keep = new Set(files.map(file => file.path))
      for (const file of files) {
        let parent = parentOfPath(file.path)
        while (parent !== '') {
          keep.add(parent)
          parent = parentOfPath(parent)
        }
      }
      return all.filter(entry => keep.has(entry.path))
    }

    const groupsOf = (spaceId: string): ReadonlyArray<FileGroup> => {
      const tree = trees[spaceId]
      if (tree === undefined) return []
      const groups = new Map<string, { key: string; title: string; at: number; files: FaberLoomSpaceTreeEntry[] }>()
      for (const entry of tree.entries) {
        if (entry.kind === 'directory') continue
        const session = sessionOf(spaceId, tree.root, entry.modifiedAt)
        const id = session === undefined ? 'none' : String(session.id)
        const group = groups.get(id) ?? {
          key: `${spaceId}\u0000${id}`,
          title: session?.displayTitle ?? t('panel.files.noSession'),
          at: session?.updatedAt ?? 0,
          files: [],
        }
        group.files.push(entry)
        groups.set(id, group)
      }
      return [...groups.values()]
        .sort((left, right) => right.at - left.at)
        .map(group => ({ key: group.key, title: group.title, at: group.at, entries: withFolders(tree.entries, group.files) }))
    }

    const openFile = (spaceId: string, path: string): void => {
      const key = `${spaceId}\u0000${path}`
      setBusy(key)
      setError(null)
      setNotice(null)
      void openSpaceFile(spaceId, path)
        .then((result) => {
          if (!result.ok) setError(result.error.message)
          else if (!result.value.opened) setNotice(t('panel.files.noOpener'))
        })
        .catch((cause: unknown) => { setError(String(cause)) })
        .finally(() => { setBusy(null) })
    }

    const beginRename = (): void => {
      const [key] = [...selected]
      if (key === undefined) return
      const [spaceId, path] = key.split('\u0000')
      setRenaming({ spaceId: spaceId ?? '', path: path ?? '', name: (path ?? '').split('/').pop() ?? '' })
    }

    const submitRename = (): void => {
      if (renaming === null) return
      const target = renaming
      setBusy(`${target.spaceId}\u0000${target.path}`)
      void renameSpaceEntry(target.spaceId, target.path, target.name.trim())
        .then((result) => {
          if (!result.ok) {
            setError(result.error.message)
            return
          }
          setRenaming(null)
          setSelected(new Set())
          reloadSpace(target.spaceId)
        })
        .catch((cause: unknown) => { setError(String(cause)) })
        .finally(() => { setBusy(null) })
    }

    const beginDelete = (): void => {
      const bySpace = new Map<string, string[]>()
      for (const key of selected) {
        const [spaceId, path] = key.split('\u0000')
        if (spaceId === undefined || path === undefined) continue
        const paths = bySpace.get(spaceId) ?? []
        paths.push(path)
        bySpace.set(spaceId, paths)
      }
      setRemoving([...bySpace.entries()].map(([spaceId, paths]) => ({ spaceId, paths })))
    }

    const submitDelete = (): void => {
      if (removing === null) return
      const groups = removing
      void Promise.all(groups.map(group => archiveSpaceEntries(group.spaceId, group.paths)))
        .then((results) => {
          const failed = results.find(result => !result.ok)
          if (failed !== undefined) {
            setError(failed.error.message)
            return
          }
          setRemoving(null)
          setSelected(new Set())
          for (const group of groups) reloadSpace(group.spaceId)
        })
        .catch((cause: unknown) => { setError(String(cause)) })
    }

    const runSearch = (): void => {
      setSearch(query.trim())
      for (const space of spaces) loadSpace(space.id)
    }

    const tip = (spaceId: string, entry: FaberLoomSpaceTreeEntry): string => {
      const tree = trees[spaceId]
      const session = tree === undefined ? undefined : sessionOf(spaceId, tree.root, entry.modifiedAt)
      const modified = new Date(entry.modifiedAt).toLocaleString()
      const created = new Date(entry.createdAt).toLocaleString()
      return [
        entry.path,
        `${sizeLabel(entry.bytes)} · ${t('panel.files.tip.modified')} ${modified} · ${t('panel.files.tip.created')} ${created}`,
        `${t('panel.files.tip.session')}: ${session?.displayTitle ?? t('panel.files.noSession')}${session === undefined ? '' : ` · ${new Date(session.updatedAt).toLocaleDateString()}`}`,
      ].join('\n')
    }

    const rows = (spaceId: string, list: readonly FaberLoomSpaceTreeEntry[], indent = 0): ReactNode => (
      <>
        {treeOrder(list)
          .filter(entry => ancestorsExpanded(spaceId, entry.path, openFolders))
          .filter(entry => entry.kind !== 'directory' || !(hiddenChildFolders.get(spaceId)?.has(entry.path) ?? false))
          .map((entry) => {
            const key = `${spaceId}\u0000${entry.path}`
            const depth = entry.path.split('/').length - 1
            const directory = entry.kind === 'directory'
            const expanded = openFolders.has(key)
            const busyNow = busy === key
            return (
              <div className={styles.fileRow} key={key}>
                <input
                  type="checkbox"
                  className={styles.fileCheck}
                  checked={selected.has(key)}
                  onChange={() => { toggleSelected(key) }}
                  aria-label={`${t('panel.files.select')} ${entry.name}`}
                />
                <button
                  type="button"
                  className={styles.treeRow}
                  data-kind={entry.kind}
                  style={{ paddingLeft: `${6 + (depth + indent) * 16}px` }}
                  onClick={() => { if (directory) toggle(setOpenFolders, key); else openFile(spaceId, entry.path) }}
                  aria-expanded={directory ? expanded : undefined}
                  disabled={busyNow}
                  title={tip(spaceId, entry)}
                >
                  <span className={styles.treeCaret}>
                    {directory ? <IconChevronRightOutline14 className={expanded ? styles.caretOpen : undefined} /> : null}
                  </span>
                  <span className={styles.treeIcon}>
                    {directory
                      ? (expanded ? <IconFolderOpen16 /> : <IconFolderClose16 />)
                      : <FileKindIcon kind={fileIconKind(entry.name)} size={16} />}
                  </span>
                  <span className={styles.treeName}>{entry.name}</span>
                  <span className={styles.fileMeta}>
                    {new Date(entry.modifiedAt).toLocaleDateString()}
                    {directory ? '' : ` · ${sizeLabel(entry.bytes)}`}
                  </span>
                  {busyNow && <span className={styles.treeBusy}>{t('panel.files.opening')}</span>}
                </button>
              </div>
            )
          })}
      </>
    )

    const searchRows = (): ReactNode => (
      <>
        {spaces.map((space) => {
          const tree = trees[space.id]
          if (tree === undefined) return null
          const found = tree.entries.filter(entry => entry.kind !== 'directory' && matchesQuery(entry.path, search))
          if (found.length === 0) return null
          return (
            <div key={`search-${space.id}`}>
              <p className={styles.fileGroupHint}>{space.title}</p>
              {found.slice(0, 100).map((entry) => {
                const key = `${space.id}\u0000${entry.path}`
                return (
                  <div className={styles.fileRow} key={key}>
                    <input
                      type="checkbox"
                      className={styles.fileCheck}
                      checked={selected.has(key)}
                      onChange={() => { toggleSelected(key) }}
                      aria-label={`${t('panel.files.select')} ${entry.name}`}
                    />
                    <button
                      type="button"
                      className={styles.treeRow}
                      data-kind={entry.kind}
                      onClick={() => { openFile(space.id, entry.path) }}
                      title={tip(space.id, entry)}
                    >
                      <span className={styles.treeCaret} />
                      <span className={styles.treeIcon}><FileKindIcon kind={fileIconKind(entry.name)} size={16} /></span>
                      <span className={styles.treeName}>{entry.path}</span>
                      <span className={styles.fileMeta}>{new Date(entry.modifiedAt).toLocaleDateString()}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </>
    )

    const renderSpace = (space: FaberLoomOverview['spaces'][number], depth: number): ReactNode => {
      const expanded = openSpaces.has(space.id)
      const tree = trees[space.id]
      const children = childSpaces.get(space.id) ?? []
      return (
        <div key={space.id}>
          <button
            type="button"
            className={styles.treeSpace}
            style={{ paddingLeft: `${6 + depth * 16}px` }}
            aria-expanded={expanded}
            onClick={() => { toggleSpace(space.id) }}
            title={space.folderPath}
          >
            <span className={styles.treeCaret}>
              <IconChevronRightOutline14 className={expanded ? styles.caretOpen : undefined} />
            </span>
            <span className={styles.treeIcon}>{expanded ? <IconFolderOpen16 /> : <IconFolderClose16 />}</span>
            {depth > 0 && <span className={styles.spaceBranch} aria-hidden="true">↳</span>}
            <span className={styles.treeName}>{space.title}</span>
          </button>
          {expanded && tree !== undefined && mode === 'folder' && rows(space.id, tree.entries, depth)}
          {expanded && tree !== undefined && mode === 'session' && groupsOf(space.id).map((group) => {
            const open = openGroups.has(group.key)
            return (
              <div key={group.key}>
                <button type="button" className={styles.fileGroup} aria-expanded={open} onClick={() => { toggle(setOpenGroups, group.key) }}>
                  <span className={styles.treeCaret}>
                    <IconChevronRightOutline14 className={open ? styles.caretOpen : undefined} />
                  </span>
                  <span className={styles.treeName}>{group.title}</span>
                  <span className={styles.fileMeta}>
                    {group.at === 0 ? '' : `${new Date(group.at).toLocaleDateString()} · `}
                    {group.entries.filter(entry => entry.kind !== 'directory').length}
                  </span>
                </button>
                {open && rows(space.id, group.entries, depth)}
              </div>
            )
          })}
          {expanded && children.map(child => renderSpace(child, depth + 1))}
        </div>
      )
    }

    return (
      <Screen title={t('panel.files.title')} subtitle={t('panel.files.subtitle')}>
        <div className={styles.fileTools}>
          <div className={styles.fileSearch} onKeyDown={(event) => { if (event.key === 'Enter') runSearch() }}>
            <SearchBox
              value={query}
              onChange={(next) => {
                setQuery(next)
                if (next.trim() === '') setSearch('')
              }}
              placeholder={t('panel.files.search')}
              label={t('panel.files.search')}
            />
          </div>
          <div className={styles.segments}>
            <button type="button" className={mode === 'session' ? styles.segmentActive : styles.segment} onClick={() => { setMode('session') }}>{t('panel.files.bySession')}</button>
            <button type="button" className={mode === 'folder' ? styles.segmentActive : styles.segment} onClick={() => { setMode('folder') }}>{t('panel.files.byFolder')}</button>
          </div>
        </div>
        {selected.size > 0 && (
          <div className={styles.fileSelection}>
            <span>{selected.size} · {t('panel.files.selected')}</span>
            {selected.size === 1 && (
              <button type="button" className={styles.ghost} onClick={beginRename}>{t('panel.files.rename')}</button>
            )}
            {selectedFolder !== undefined && !selectedFolderIsSpace && (
              <button type="button" className={styles.secondary} onClick={convertFolder} disabled={busy !== null}>
                {t('spaces.convertFolder')}
              </button>
            )}
            <button type="button" className={styles.ghost} onClick={beginDelete}>{t('spaces.home.archive')}</button>
            <button type="button" className={styles.ghost} onClick={() => { setSelected(new Set()) }}>{t('panel.files.clearSelection')}</button>
          </div>
        )}
        {error !== null && <StateBlock kind="error" title={t('panel.files.loadError')} text={error} />}
        {notice !== null && <p className={styles.treeNotice} role="status">{notice}</p>}
        {spaces.length === 0 && <StateBlock kind="empty" title={t('panel.files.empty')} />}
        <div className={styles.tree}>
          {search !== '' && searchRows()}
          {search !== '' && spaces.every((space) => {
            const tree = trees[space.id]
            return tree === undefined || !tree.entries.some(entry => entry.kind !== 'directory' && matchesQuery(entry.path, search))
          }) && <StateBlock kind="empty" title={t('panel.files.searchEmpty')} />}
          {search === '' && rootSpaces.map(space => renderSpace(space, 0))}
        </div>
        <Modal
          open={renaming !== null}
          onClose={() => { setRenaming(null) }}
          title={t('panel.files.renameTitle')}
          closeLabel={t('action.close')}
          footer={(
            <>
              <button className={styles.ghost} type="button" onClick={() => { setRenaming(null) }}>{t('action.cancel')}</button>
              <button className={styles.primary} type="button" onClick={submitRename}>{t('action.save')}</button>
            </>
          )}
        >
          <Field label={t('field.name')}>
            <input
              type="text"
              value={renaming?.name ?? ''}
              onChange={(event) => { setRenaming(current => current === null ? null : { ...current, name: event.target.value }) }}
            />
          </Field>
        </Modal>
        <Modal
          open={removing !== null}
          onClose={() => { setRemoving(null) }}
          title={t('spaces.home.archiveTitle')}
          closeLabel={t('action.close')}
          footer={(
            <>
              <button className={styles.ghost} type="button" onClick={() => { setRemoving(null) }}>{t('action.cancel')}</button>
              <button className={styles.tableroBtn} type="button" onClick={submitDelete}>{t('spaces.home.archive')}</button>
            </>
          )}
        >
          <p>{removing?.reduce((total, group) => total + group.paths.length, 0) ?? 0} · {t('spaces.home.archiveQuestion')}</p>
        </Modal>
      </Screen>
    )
  }
}


export const FABERLOOM_SECTIONS: readonly FaberloomSection[] = [
  // The Chat landing owns the "Propose" flow, so it keeps its sidebar row: the
  // New Session button opens a conversation and never this screen.
  { id: 'faberloom-conversar' as MainPanelId, order: 10, labelKey: 'nav.conversar', modeKey: 'nav.mode.operate', groupKey: 'nav.group.work', Icon: panelIcon(FlIconSpaceloom), Page: conversarPanel() },
  { id: 'faberloom-board' as MainPanelId, order: 20, labelKey: 'nav.board', modeKey: 'nav.mode.operate', groupKey: 'nav.group.work', badge: overview => overview.board.length, Icon: panelIcon(FlIconWorkloom), Page: mesaScreen() },
  { id: 'faberloom-spaces' as MainPanelId, order: 30, labelKey: 'nav.spaces', modeKey: 'nav.mode.operate', groupKey: 'nav.group.work', badge: overview => overview.spaces.length, Icon: panelIcon(FlIconWorkspace), Page: spacesScreen() },
  // The files panel reads the same Spaces the platform sidebar groups, so the
  // harness projection and the operator's documents are visible without opening
  // the conversation's right pane.
  { id: 'faberloom-files' as MainPanelId, order: 35, labelKey: 'nav.files', modeKey: 'nav.mode.operate', groupKey: 'nav.group.work', Icon: panelIcon(FlIconKnowledgeIndex), Page: filesScreen() },
  // Agents and Skills share one sidebar row; the panel's own tab switches them.
  { id: 'faberloom-agents' as MainPanelId, order: 70, labelKey: 'nav.agentsAndSkills', modeKey: 'nav.mode.admin', groupKey: 'nav.group.tools', badge: overview => overview.agents.length, Icon: panelIcon(FlIconAdmin), Page: agentsAndSkillsScreen() },
  { id: 'faberloom-routines' as MainPanelId, order: 50, labelKey: 'nav.routines', modeKey: 'nav.mode.operate', groupKey: 'nav.group.tools', badge: overview => overview.routines.length, Icon: panelIcon(FlIconRefresh), Page: routinesScreen() },
  { id: 'faberloom-workflows' as MainPanelId, order: 55, labelKey: 'nav.workflows', modeKey: 'nav.mode.operate', groupKey: 'nav.group.tools', Icon: panelIcon(FlIconCuration), Page: workflowsScreen() },
  { id: 'faberloom-memory' as MainPanelId, order: 60, labelKey: 'nav.memory', modeKey: 'nav.mode.learn', groupKey: 'nav.group.tools', badge: overview => overview.memory.length, Icon: panelIcon(FlIconStackloom), Page: memoryScreen() },
  { id: 'faberloom-context' as MainPanelId, order: 62, labelKey: 'nav.context', modeKey: 'nav.mode.learn', groupKey: 'nav.group.tools', Icon: panelIcon(FlIconKnowledgeIndex), Page: contextScreen() },
  { id: 'faberloom-approvals' as MainPanelId, order: 64, labelKey: 'nav.approvals', modeKey: 'nav.mode.learn', groupKey: 'nav.group.tools', Icon: panelIcon(FlIconCriterio), Page: approvalsScreen() },
  { id: 'faberloom-connections' as MainPanelId, order: 80, labelKey: 'nav.connections', modeKey: 'nav.mode.admin', groupKey: 'nav.group.tools', Icon: panelIcon(FlIconExternal), Page: connectionsScreen() },
  // The mail engine (DaMail) owns its own group: the inbox, the drafts awaiting
  // approval and the account connections are not harness tooling.
  { id: 'faberloom-email' as MainPanelId, order: 75, labelKey: 'nav.email', modeKey: 'nav.mode.operate', groupKey: 'nav.group.emails', Icon: panelIcon(FlIconMail), Page: emailScreen() },
]
