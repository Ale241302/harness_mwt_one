/**
 * Client-safe FaberLoom workspace rows. Every field is plain JSON: the browser
 * consumes these through the generated Remote client, so no host entity,
 * branded id, or Date crosses the boundary.
 */

// The explorer's directory rows: plain JSON, one level per read, plus the
// whole-tree read search and session grouping use.
export type {
  SpaceFileEntry as FaberLoomSpaceFileEntry,
  SpaceFileKind as FaberLoomSpaceFileKind,
  SpaceTreeEntry as FaberLoomSpaceTreeEntry,
} from './space-files.ts'

/** One action a notice banner offers as the panel reads it (V3_09). */
export interface FaberLoomNoticeBannerAction {
  /** Stable action identity. */
  readonly id: string
  /** Text the panel shows. */
  readonly label: string
  /** True only for the one action the brief marks `[F]`. */
  readonly filled: boolean
  /** Set when the state blocks a known action; null when it can run. */
  readonly blocked: { readonly lock: true; readonly reason: string } | null
  /** Where choosing the action goes; always a navigation, never a send effect. */
  readonly destination: { readonly kind: 'navigate'; readonly to: string; readonly decision?: true }
}

/** One one-line notice banner as the panel reads it (V3_09). */
export interface FaberLoomNoticeBanner {
  /** Notice identity, when the host projected one. */
  readonly id?: string
  /** State identity. */
  readonly state: string
  /** Icon role the banner paints. */
  readonly icon: 'grave' | 'warning' | 'verify' | 'amber' | 'success' | 'error' | 'neutral'
  /** One line the panel shows. */
  readonly text: string
  /** Grey line saying where the notice appears. */
  readonly where: string
  /** Exactly the actions valid in this state. */
  readonly actions: readonly FaberLoomNoticeBannerAction[]
  /** Board item a case-shaped action focuses, or null when it names none. */
  readonly itemId?: string | null
}

/** One row of the flat reassign menu (B11). */
export interface FaberLoomReassignMenuRow {
  /** Catalog agent id. */
  readonly agentId: string
  /** Label the row shows; the current row adds `(actual)`. */
  readonly label: string
  /** True for the agent currently responsible for the task. */
  readonly current: boolean
  /** Neutral check on the current row; null on every other row. */
  readonly check: 'neutral' | null
  /** Gestures from the closed menu to the assignment. */
  readonly gestures: number
  /** Set when the row stays but cannot be chosen. */
  readonly blocked: { readonly code: 'AGENT_REVOKED' | 'AGENT_RESTRICTED'; readonly lock: true; readonly reason: string } | null
}

/** The flat two-gesture reassign menu as the panel reads it (B11). */
export interface FaberLoomReassignMenu {
  /** Menu title. */
  readonly title: string
  /** The note that the agent definition does not change. */
  readonly note: string
  /** True: there is no nested submenu. */
  readonly flat: true
  /** Gestures from the open task to the assignment: two. */
  readonly gestures: number
  /** Flat rows: the current agent first, then the catalog. */
  readonly rows: readonly FaberLoomReassignMenuRow[]
}

/** One unread incident notice as the panel reads it. */
export interface FaberLoomIncidentNotice {
  /** Stable notice id. */
  readonly id: string
  /** Owning identity. */
  readonly ownerId: string
  /** Machine kind (`incident`). */
  readonly kind: string
  /** One line the panel shows. */
  readonly title: string
  /** Body text: the reason the item was suspended. */
  readonly body: string
  /** Source reference, when the notice has one. */
  readonly source: string | null
  /** Incident identity. */
  readonly incidentKey: string | null
  /** Board item the incident suspended. */
  readonly itemId: string | null
  /** Actions the panel may offer; an incident carries only `view-details`. */
  readonly actions: readonly { readonly id: 'view-details'; readonly label: string }[]
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 read instant, or null while unread. */
  readonly readAt: string | null
}

/**
 * One Space document as the browser opens it. Text arrives decoded and binary
 * arrives as base64, so the panel can paint Markdown, JSON, PDF, images, and
 * video without a native opener.
 */
export interface FaberLoomSpaceFileContent {
  /** Last path segment. */
  readonly name: string
  /** Media type the extension declares, or application/octet-stream. */
  readonly mediaType: string
  /** Size in bytes. */
  readonly bytes: number
  /** Decoded UTF-8 text for a text document; null for binary. */
  readonly text: string | null
  /** Base64 bytes for a binary document; null for text. */
  readonly base64: string | null
}

/** One knowledge proposal as the review card reads it. */
export interface FaberLoomKnowledgeProposal {
  /** Repository-relative file the change targets. */
  readonly archivo: string
  /** Revision the proposal was prepared against. */
  readonly versionBase: string
  /** Proposed change, as text or a unified diff. */
  readonly cambio: string
  /** Why the change is proposed. */
  readonly motivo: string
  /** Evidence references that support it. */
  readonly evidencia: readonly string[]
  /** Client key that made the submission idempotent. */
  readonly claveCliente: string
}

/** One revision in the item's history as the panel lists it. */
export interface FaberLoomBoardRevisionRow {
  /** Revision number. */
  readonly version: number
  /** Instant the revision was written. */
  readonly at: string
  /** Summary, empty for a restricted item. */
  readonly summary: string
}

/** One workspace space as the sidebar and Espacios panel render it. */
export interface FaberLoomSpaceRow {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** Parent space id, or null for a root space. */
  readonly parentId: string | null
  /** The agent in charge of the space (first agent whose owning space is this one), or null. */
  readonly agentId: string | null
  /** Display name of {@link FaberLoomSpaceRow.agentId}, or null. */
  readonly agentName: string | null
  /** The registered Workspace for the space's conversation area, or null when none is registered. */
  readonly workspaceId: string | null
  /** Absolute folder backing the space on this host. */
  readonly folderPath: string
  /** True when another identity owns the Space and shared it with this reader. */
  readonly shared: boolean
}

/** One Space in the connectivity map: its responsible agent and mirrored workspace. */
export interface FaberLoomSpaceMapSpace {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** Responsible agent id, or null. */
  readonly agentId: string | null
  /** Mirrored Workspace id, or null. */
  readonly workspaceId: string | null
  /** The Space's own context key/values. */
  readonly context: Readonly<Record<string, string>>
}

/** One agent in the connectivity map, with its skills and MCP access. */
export interface FaberLoomSpaceMapAgent {
  /** Agent id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Owning Space id, or null. */
  readonly spaceId: string | null
  /** Skill names the agent declares. */
  readonly skills: readonly string[]
  /** Which MCP servers the agent may query. */
  readonly mcp: { readonly mwt: boolean; readonly sicop: boolean }
  /** Whether the agent may browse the open web. */
  readonly webAccess: boolean
}

/** One mail connection in the connectivity map. */
export interface FaberLoomSpaceMapConnection {
  /** Connection id. */
  readonly id: string
  /** Connection kind (`imap` or `smtp`). */
  readonly kind: string
  /** Display label. */
  readonly label: string
}

/** One registered Workspace in the connectivity map. */
export interface FaberLoomSpaceMapWorkspace {
  /** Workspace id. */
  readonly id: string
  /** Filesystem path. */
  readonly path: string
  /** Display title. */
  readonly title: string
}

/** The Space connectivity map the palette and canvas read. */
export interface FaberLoomSpaceMap {
  /** Spaces with their agent and workspace links. */
  readonly spaces: readonly FaberLoomSpaceMapSpace[]
  /** Catalog agents with their skills and MCP access. */
  readonly agents: readonly FaberLoomSpaceMapAgent[]
  /** The owner's mail connections. */
  readonly connections: readonly FaberLoomSpaceMapConnection[]
  /** The registered Workspaces. */
  readonly workspaces: readonly FaberLoomSpaceMapWorkspace[]
}

/** One catalog agent as the Agentes panel renders it. */
export interface FaberLoomAgentRow {  /** Agent id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Spaces this agent leads, in catalog order; empty for an unscoped agent. */
  readonly spaceIds: readonly string[]
  /** Whether a Space deletion left this agent unassigned. */
  readonly detached: boolean
  /** Whether the agent is still active in the catalog. */
  readonly active: boolean
  /** Whether the actor may edit or delete it (owns it, or is Admin/CEO). */
  readonly editable: boolean
  /** Publisher email when another user shared this agent; absent for a local one. */
  readonly sharedBy?: string
}

/** Portable definition of a shared resource, as it travels through the console. */
export interface FaberLoomSharePayload {
  /** What the resource does. */
  readonly responsibility?: string
  /** Skill names the resource uses. */
  readonly skills?: readonly string[]
  /** Tool names the resource uses. */
  readonly tools?: readonly string[]
  /** Skill body, when the shared resource is a skill. */
  readonly markdown?: string
  /** Provider the publisher chose, when set. */
  readonly provider?: string | null
  /** Model the publisher chose, when set. */
  readonly model?: string | null
}

/** One agent or skill another user shared, or the owner published, through the console. */
export interface FaberLoomShareRow {
  /** Console-side share id. */
  readonly id: string
  /** What was shared. */
  readonly kind: 'agent' | 'skill'
  /** Console email of the identity that published it. */
  readonly owner_email: string
  /** Display name of the resource. */
  readonly name: string
  /** Portable definition the recipient materializes (never the provider key). */
  readonly payload: FaberLoomSharePayload
  /** Whether it is offered to every user of the owner's company. */
  readonly share_all: boolean
  /** Emails it is offered to, when not offered to the whole company. */
  readonly shared_emails: readonly string[]
}

/** What the owner published, and what others shared with them. */
export interface FaberLoomShares {
  /** Whether the deployment wired the console, so sharing is available. */
  readonly configured: boolean
  /** Resources the owner is sharing. */
  readonly outgoing: readonly FaberLoomShareRow[]
  /** Resources others shared with the owner. */
  readonly incoming: readonly FaberLoomShareRow[]
}

/**
 * The priority reading the Mesa card and its scale render (F06). The system
 * value comes from the board's calculation and is never edited by hand; the
 * adjustment is the person's own value stored beside it.
 */
export interface FaberLoomBoardPriorityRow {
  /** System value 1..10, or null when the item has no calculation. */
  readonly system: number | null
  /** One-line reason of the system value, or null without a calculation. */
  readonly reason: string | null
  /** What the calculation read. */
  readonly base: {
    /** Signals that carried a usable value. */
    readonly used: readonly string[]
    /** Severity the item declares, or null. */
    readonly severity: string | null
    /** Deadline, or null. */
    readonly dueAt: string | null
    /** Whole days until the deadline, or null. */
    readonly dueInDays: number | null
    /** USD amount the formula could read, or null. */
    readonly valueUsd: number | null
    /** Points each signal contributed. */
    readonly points: {
      readonly severity: number
      readonly due: number
      readonly value: number
    }
  }
  /** What the calculation could not see. */
  readonly coverage: {
    /** Fields that carried no usable value. */
    readonly gaps: readonly string[]
    /** True when every field the formula reads was available. */
    readonly complete: boolean
    /** One operator line naming the gaps, or empty. */
    readonly detail: string
  }
  /** The person's adjustment, or null. */
  readonly adjustment: {
    readonly value: number
    readonly reason: string | null
    readonly version: number
    readonly at: string
    readonly by: string
  } | null
  /** Adjustment when present, otherwise the system value. */
  readonly effective: number | null
  /** Why the scale cannot open: suspended, archived, or null. */
  readonly blocked: 'suspended' | 'archived' | null
}

/** One board item as the Mesa de trabajo panel renders it. */
export interface FaberLoomBoardRow {
  /** Board item id. */
  readonly id: string
  /** Identity that owns the item; a mail item's mailbox is its account. */
  readonly ownerId: string
  /** Item title. */
  readonly title: string
  /** Current status token. */
  readonly status: string
  /** Persisted WorkLoom state. */
  readonly state: string
  /** Visible column. */
  readonly column: string
  /** Optimistic token the row was read with. */
  readonly rowVersion: number
  /** Severity, or null while unclassified. */
  readonly severity: string | null
  /**
   * The explainable priority reading (F06): system value, reason, base,
   * coverage, human adjustment, effective value, and block. Absent on a row
   * served before the surface projected it.
   */
  readonly priority?: FaberLoomBoardPriorityRow
  /** Routine this task feeds, or null when it is standalone. */
  readonly routineId: string | null
  /** Owning space, or null. */
  readonly spaceId: string | null
  /** Account/client reference, or null. */
  readonly accountRef: string | null
  /** Catalog agent responsible for the item, or null. */
  readonly assigneeId: string | null
  /** Action type the item decides or executes. */
  readonly actionType: string
  /** Artifact type. */
  readonly artifactType: string
  /** Deadline in UTC, or null. */
  readonly dueAt: string | null
  /** Amount in USD, or null. An N3/N4 row reports none (W-54). */
  readonly valueUsd: number | null
  /** Data class the row carries; the panel redacts what the class forbids. */
  readonly dataClass: string
  /** Whether a candidate is waiting for a choice. */
  readonly hasCandidate: boolean
  /** Whether an unapplied edit draft exists. */
  readonly hasDraft: boolean
  /**
   * Channel the item came from, read off the evidence it cites: a mail thread,
   * an MWT.ONE lookup, a SICOP listing, or the routine that raised it. Null when
   * the evidence names none of them.
   */
  readonly origin: FaberLoomBoardOrigin | null
  /**
   * True when the item carries no Space yet, so the panel asks «por confirmar»
   * instead of naming one. Absent reads as confirmed (W1.6).
   */
  readonly spacePending?: boolean
  /** When the item was archived, or null while it stays on the Mesa. */
  readonly archivedAt?: string | null
}

/** Channel a Mesa item cites as its source. */
export type FaberLoomBoardOrigin = 'mail' | 'mwt' | 'sicop' | 'routine'

/** Where a routine or Work Flow can run, as the panel and the chat report it. */
export interface FaberLoomCloudProfile {
  /** `cloud` when every step runs on the VPS, `local` when every step needs the PC, `mixed` otherwise. */
  readonly scope: 'cloud' | 'local' | 'mixed'
  /** True when the whole definition can run on the VPS with the PC off. */
  readonly cloudReady: boolean
  /** True when at least one step needs the owner's computer powered on. */
  readonly requiresPc: boolean
  /** Steps that need the PC, by label. */
  readonly localSteps: readonly string[]
  /** Why those steps need the PC. */
  readonly reasons: readonly string[]
  /** One sentence the chat can repeat to the user. */
  readonly note: string
}

/** One routine as the Rutinas panel renders it. */
export interface FaberLoomRoutineRow {
  /** Routine id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Current status token. */
  readonly status: string
  /** `shared` or `private`; a private routine stays to its owner. */
  readonly visibility?: string
  /** Space the routine belongs to, or null for the personal scope. */
  readonly spaceId?: string | null
  /** True when another member shared the routine; it is read-only here. */
  readonly shared?: boolean
  /** True when the actor holds the module permission to remove this shared item. */
  readonly canDelete?: boolean
  /** Cloud or local execution, computed from the definition and its steps. */
  readonly cloud?: FaberLoomCloudProfile
}

/** One space-scoped memory entry the Memoria panel renders. */
export interface FaberLoomSpaceMemoryRow {
  /** Entry id. */
  readonly id: string
  /** Remembered text. */
  readonly text: string
  /** Spaces the entry is attached to. */
  readonly spaceIds: readonly string[]
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /**
   * Session that captured the entry, when a finished turn wrote it. The row's
   * text is that turn distilled, so this is the conversation behind it.
   */
  readonly sessionId: string | null
  /** `shared` or `private`; a private entry stays to its owner. */
  readonly visibility?: string
  /** True when another member shared the entry; it is read-only here. */
  readonly shared?: boolean
  /** True when the actor holds the module permission to remove this shared item. */
  readonly canDelete?: boolean
}

/** Where one mailbox group, envelope, or failure came from. */
export type FaberLoomMailSource = 'imap' | 'mcp'

/** One mailbox envelope the Email panel lists. */
export interface FaberLoomInboxRow {
  /** Mailbox address encoded as `<connection-id>:<uid>`, or the plain UID for the primary mailbox. */
  readonly id: string
  /** IMAP connection this envelope belongs to, or null for the legacy primary mailbox. */
  readonly connectionId: string | null
  /** Account that received the message, or null when the connection exposes none. */
  readonly account: string | null
  /** Where the envelope came from; omitted reads as IMAP. */
  readonly source?: FaberLoomMailSource
  /** MCP server that served this envelope, when `source` is `mcp`. */
  readonly server?: string | null
  /** Mailbox address the MCP server reported, when `source` is `mcp`. */
  readonly address?: string | null
  /** `Message-ID` header, or null. */
  readonly messageId: string | null
  /** `From` header, or null. */
  readonly from: string | null
  /** `To` header, or null. Reply-all prefills from it. */
  readonly to: string | null
  /** `Cc` header, or null. Reply-all keeps these recipients. */
  readonly cc: string | null
  /** `Subject` header, or null. */
  readonly subject: string | null
  /** `Date` header, or null. */
  readonly date: string | null
  /** `References` header, or null. A reply extends this chain. */
  readonly references: string | null
  /** Whether the mailbox already carries the `\Seen` flag, so the list can tell read from unread. */
  readonly seen: boolean
}

/** One account this pass could not read, with the reason the owner sees. */
export interface FaberLoomInboxFailure {
  /** Account that failed, or null when the row exposes none. */
  readonly account: string | null
  /** Connection that failed. */
  readonly connectionId: string | null
  /** Why the account could not be read. */
  readonly message: string
  /** Where the failed account came from; omitted reads as IMAP. */
  readonly source?: FaberLoomMailSource
  /** MCP server that failed, when `source` is `mcp`. */
  readonly server?: string | null
  /** Mailbox address that failed, when the MCP server reported one before failing. */
  readonly address?: string | null
}

/** The owner's inbox across every connected account. */
export interface FaberLoomInboxPage {
  /** Envelopes from the accounts that answered, newest first. */
  readonly rows: readonly FaberLoomInboxRow[]
  /** Accounts that failed: one broken mailbox never hides the others. */
  readonly failures: readonly FaberLoomInboxFailure[]
  /** Messages the selected mailbox or criterion holds. */
  readonly total: number
  /** The page that was returned. */
  readonly page: number
  /** The page size. */
  readonly pageSize: number
  /** Whether an older page exists. */
  readonly hasNext: boolean
}

/** One mailbox the server advertised, with the role the panel can shortcut. */
export interface FaberLoomMailboxFolder {
  /** The mailbox name as the server spells it, for example `INBOX.Sent`. */
  readonly name: string
  /** Well-known role. */
  readonly specialUse: 'inbox' | 'sent' | 'drafts' | 'trash' | 'junk' | null
}

/** The mailbox actions one MCP server advertises for the owner's panel. */
export interface FaberLoomMailActions {
  /** The server can add or clear the seen flag. */
  readonly markSeen: boolean
  /** The server can move one message between folders. */
  readonly move: boolean
  /** The server advertises a Trash folder and the panel can move there. */
  readonly trash: boolean
  /** The server advertises an Inbox folder and the panel can restore there. */
  readonly restore: boolean
  /** The server advertises a send tool, so a draft composed here leaves through it. */
  readonly send: boolean
}

/** The folders of one account, or the reason they could not be read. */
export interface FaberLoomMailboxGroup {
  /** The connection this group belongs to, or the synthetic MCP account id. */
  readonly connectionId: string
  /** Account label or address; for MCP it is the synthetic account id. */
  readonly account: string | null
  /** Where the group came from; omitted reads as IMAP. */
  readonly source?: FaberLoomMailSource
  /** MCP server that serves this mailbox, when `source` is `mcp`. */
  readonly server?: string | null
  /** Mailbox address the MCP server reported, when `source` is `mcp`. */
  readonly address?: string | null
  /**
   * True for the connection the product sends from when a draft names no
   * account. A draft stored with `account: null` leaves from this mailbox, so
   * the panel names it instead of the generic "primary account".
   */
  readonly primary?: boolean
  /** The folders the server advertised. */
  readonly folders: readonly FaberLoomMailboxFolder[]
  /** The actions an MCP server advertises; absent for IMAP. */
  readonly capabilities?: FaberLoomMailActions | null
  /** The failure that kept them from being listed, or null. */
  readonly error: string | null
}

/** One email draft as the Email panel reads it. */
export interface FaberLoomEmailDraftRow {
  /** Draft id. */
  readonly id: string
  /** Recipients. */
  readonly to: readonly string[]
  /** Carbon-copy recipients. */
  readonly cc: readonly string[]
  /** Blind carbon-copy recipients. */
  readonly bcc: readonly string[]
  /** Subject line. */
  readonly subject: string
  /** Plain-text body. */
  readonly text: string
  /** Authored markup; empty when the body carries none. */
  readonly html: string
  /** Mailbox the draft is sent from, or null when the primary one applies. */
  readonly account: string | null
  /** Files carried by the draft, without their bytes. */
  readonly attachments: readonly { name: string; mediaType: string; size: number }[]
  /** SHA-256 of the exact message a send approves. */
  readonly revision: string
  /** `Message-ID` chain the reply belongs to. */
  readonly references: readonly string[]
  /** Lifecycle status. */
  readonly status: string
  /** The AI's original text, when machine-written; otherwise null. */
  readonly aiText: string | null
  /** `Message-ID` this draft replies to, or null. */
  readonly inReplyTo: string | null
  /** Space the draft belongs to, or null. */
  readonly spaceId: string | null
  /** UID of the originating mailbox message, or null for a standalone draft. */
  readonly originUid: string | null
  /** Folder holding the originating message, or null when unavailable. */
  readonly originMailbox: string | null
  /** Why the originating message produced this draft, or null. */
  readonly originReason: string | null
  /** Durable agent session bound to this draft, or null while unbound. */
  readonly agentSessionId: string | null
  /** Creation instant, ISO-8601. */
  readonly createdAt: string
  /** Last update instant, ISO-8601. */
  readonly updatedAt: string
  /** Send instant, or null while unsent. */
  readonly sentAt: string | null
}

/** Attachment metadata in a revision projection; bytes remain in connections storage. */
export interface FaberLoomDraftAttachmentMetadata {
  /** File name. */
  readonly name: string
  /** Media type. */
  readonly mediaType: string
  /** Decoded byte length. */
  readonly size: number
}

/** Complete restorable message fields with attachment bytes removed for Remote readers. */
export interface FaberLoomDraftSnapshotRow {
  /** Recipients. */
  readonly to: readonly string[]
  /** Carbon-copy recipients. */
  readonly cc: readonly string[]
  /** Blind carbon-copy recipients. */
  readonly bcc: readonly string[]
  /** Subject line. */
  readonly subject: string
  /** Plain-text body. */
  readonly text: string
  /** Authored markup captured in this revision; empty when the body carries none. */
  readonly html: string
  /** Outgoing account, or null for the primary one. */
  readonly account: string | null
  /** Attachment metadata in message order. */
  readonly attachments: readonly FaberLoomDraftAttachmentMetadata[]
  /** Original AI text, including any host-applied signature, or null. */
  readonly aiText: string | null
  /** Replied-to Message-ID, or null. */
  readonly inReplyTo: string | null
  /** Reply References chain. */
  readonly references: readonly string[]
  /** Linked Space, or null. */
  readonly spaceId: string | null
  /** Originating message UID, or null. */
  readonly originUid: string | null
  /** Originating mailbox folder, or null. */
  readonly originMailbox: string | null
  /** Originating reason, or null. */
  readonly originReason: string | null
}

/** One ordered draft revision without attachment bytes. */
export interface FaberLoomDraftRevisionRow {
  /** One-based monotonic revision number. */
  readonly revision: number
  /** Actor or operation that captured the snapshot. */
  readonly source: 'initial' | 'human' | 'agent' | 'restore'
  /** Associated instruction, or null. */
  readonly instruction: string | null
  /** Capture instant, ISO-8601. */
  readonly createdAt: string
  /** Restorable message fields with attachment metadata only. */
  readonly snapshot: FaberLoomDraftSnapshotRow
}

/** Automatic signature applicable to a draft's outgoing account. */
export interface FaberLoomDraftSignature {
  /** Draft account; null selects the primary account. */
  readonly account: string | null
  /** Signature text. */
  readonly text: string
}

/** Space recommendation for a draft; no variant creates or links anything. */
export type FaberLoomDraftSpaceSuggestion =
  | { readonly kind: 'linked'; readonly revision: string; readonly spaceId: string }
  | {
    readonly kind: 'existing'
    readonly revision: string
    readonly spaceId: string
    readonly title: string
    readonly score: number
    readonly evidence: readonly string[]
  }
  | { readonly kind: 'wait'; readonly revision: string; readonly evidence: readonly string[] }
  | { readonly kind: 'create'; readonly revision: string; readonly title: string; readonly evidence: readonly string[] }

/** Everything needed to open or resume a draft-agent conversation. */
export interface FaberLoomDraftSessionOpen {
  /** Current draft projection. */
  readonly draft: FaberLoomEmailDraftRow
  /** Bound durable session, or null. */
  readonly sessionId: string | null
  /** Ordered history without attachment bytes. */
  readonly revisions: readonly FaberLoomDraftRevisionRow[]
  /** Applicable automatic signature, or null. */
  readonly signature: FaberLoomDraftSignature | null
  /** Current Space suggestion without side effects. */
  readonly spaceSuggestion: FaberLoomDraftSpaceSuggestion
}

/** Host-owned first draft session, seeded and bound before the Client opens it. */
export interface FaberLoomDraftSessionStart {
  /** Draft after the first binding. */
  readonly draft: FaberLoomEmailDraftRow
  /** Dedicated draft-restricted Session. */
  readonly sessionId: string
}

/** Explicit Space attachment input. */
export interface DraftSpaceAttachInput {
  /** Exact draft revision the owner confirmed; required before any destination effect. */
  readonly expectedRevision: string
  /** Existing Space id; takes precedence over title. */
  readonly spaceId?: string
  /** Exact title to reuse, or the title to create when absent. */
  readonly title?: string
}

/** Result of explicitly attaching a draft to a Space and Workspace. */
export interface FaberLoomDraftSpaceAttach {
  /** Draft after the Space link and any session transfer. */
  readonly draft: FaberLoomEmailDraftRow
  /** Destination Space id. */
  readonly spaceId: string
  /** Destination Workspace id. */
  readonly workspaceId: string
  /** Whether this call created the Space. */
  readonly created: boolean
  /** Session now bound to the draft, or null when none existed. */
  readonly sessionId: string | null
  /** Whether a different-cwd predecessor was preserved and a new session created. */
  readonly transferred: boolean
  /** `partial` means some confirmed effects committed; inspect `draft` and `failure` before retrying. */
  readonly completion: 'complete' | 'partial'
  /** Failure after the commit point, or null when every step completed. */
  readonly failure: string | null
}

/** Restored draft and its new restore revision. */
export interface FaberLoomDraftRestore {
  /** Restored draft. */
  readonly draft: FaberLoomEmailDraftRow
  /** Appended restore revision without attachment bytes. */
  readonly revision: FaberLoomDraftRevisionRow
}

/** One email signature the panel edits, per outgoing account. */
export interface FaberLoomEmailSignatureRow {
  /** Outgoing mailbox; null is the primary account. */
  readonly account: string | null
  /** Plain-text body. */
  readonly text: string
  /** HTML body rendered in HTML-capable clients; empty sends no HTML part. */
  readonly html: string
  /** Whether a new mail starts with it. */
  readonly auto: boolean
  /** Instant of the last change, ISO-8601. */
  readonly updatedAt: string
}

/** One expediente revision proposed for preparation, before any destination write. */
export interface FaberLoomMwtPrepareInput {
  /** Board item requesting the write, when one exists. */
  readonly itemId?: string | null
  /** Exact destination and its display label. */
  readonly target: { readonly expedienteId: string; readonly label: string; readonly collection: string }
  /** Header fields to set, with units where the value needs one. */
  readonly fields: readonly { readonly field: string; readonly label: string; readonly value: string; readonly unit?: string | null }[]
  /** Documents to add or replace; the MCP header writer rejects them. */
  readonly documents?: readonly {
    readonly name: string
    readonly mediaType: string
    readonly contentBase64: string
    readonly operation?: 'add' | 'replace'
    readonly replaces?: string | null
  }[]
  /** Why the operation is proposed. */
  readonly reason: string
  /** Evidence references the proposal rests on. */
  readonly sources: readonly string[]
}

/** One expediente write proposal as the board panel lists it. */
export interface FaberLoomMwtProposalRow {
  /** Proposal id. */
  readonly id: string
  /** Board item that requested it, or null. */
  readonly itemId: string | null
  /** Expediente it targets. */
  readonly target: { readonly expedienteId: string; readonly label: string; readonly collection: string }
  /** SHA-256 of the exact write. */
  readonly revision: string
  /** Destination version read before preparing. */
  readonly versionBefore: string
  /** Fields with their before and after values. */
  readonly fields: readonly {
    readonly field: string
    readonly label: string
    readonly before: string | null
    readonly after: string
    readonly unit: string | null
  }[]
  /** Documents with their digests. */
  readonly documents: readonly {
    readonly name: string
    readonly mediaType: string
    readonly sha256: string
    readonly bytes: number
    readonly operation: 'add' | 'replace'
    readonly replaces: string | null
  }[]
  /** What blocks authorization. */
  readonly ambiguities: readonly string[]
  /** Sources the proposal rests on. */
  readonly sources: readonly string[]
  /** Why the change is proposed. */
  readonly reason: string
  /** Where the proposal is. */
  readonly status: 'proposed' | 'executing' | 'written' | 'unknown' | 'failed' | 'discarded'
  /** Destination reference, when the write returned one. */
  readonly ref: string | null
  /** Failure or unknown reason. */
  readonly error: string | null
  /** Creation instant, ISO-8601. */
  readonly createdAt: string
  /** Last change, ISO-8601. */
  readonly updatedAt: string
}

/** One per-operation write authorization as the board panel records it. */
export interface FaberLoomMwtAuthorizationRow {
  /** Authorization id. */
  readonly id: string
  /** Proposal it covers. */
  readonly proposalId: string
  /** Revision it covers. */
  readonly revision: string
  /** Scope the owner stated. */
  readonly scope: string
  /** Instant it stops being usable. */
  readonly expiresAt: string
  /** Instant it was consumed, or null. */
  readonly usedAt: string | null
  /** Creation instant. */
  readonly createdAt: string
}

/** Curation numbers as the memory panel reads them. */
export interface FaberLoomCurationReportRow {
  /** Teachings still waiting for a person. */
  readonly proposals: number
  /** Teachings a person activated. */
  readonly approved: number
  /** Teachings a person discarded without approving. */
  readonly discarded: number
  /** Teachings a person revoked after approving. */
  readonly revoked: number
  /** Teachings replaced by a newer version. */
  readonly superseded: number
  /** Teachings a case used, and the case references they carry. */
  readonly used: { readonly teachings: number; readonly uses: number }
  /** Corrections recorded from edits, answered doubts and iterations. */
  readonly corrections: { readonly total: number; readonly edit: number; readonly answerDoubt: number; readonly iterate: number }
  /** Repeated cases and whether the rows can separate suggestion from no suggestion. */
  readonly repeated: {
    readonly cases: number
    readonly withSuggestion: number | null
    readonly withoutSuggestion: number | null
    readonly unknown: string | null
  }
}

/** One send attempt as the panel reads it for conciliation. */
export interface FaberLoomSendIntentRow {
  /** Draft the attempt belongs to. */
  readonly draftId: string
  /** Exact message revision the attempt approved. */
  readonly revision: string
  /** Attempt state. */
  readonly status: 'prepared' | 'sending' | 'sent' | 'failed' | 'unknown'
  /** Envelope recipients, including Bcc. */
  readonly to: readonly string[]
  /** Carbon-copy recipients. */
  readonly cc: readonly string[]
  /** Blind carbon-copy recipients. */
  readonly bcc: readonly string[]
  /** Subject line. */
  readonly subject: string
  /** Transport `Message-ID`, once accepted. */
  readonly messageId: string | null
  /** Failure text, when failed or unknown. */
  readonly error: string | null
  /** Attempt start instant, ISO-8601. */
  readonly createdAt: string
  /** Last state change, ISO-8601. */
  readonly updatedAt: string
}

/** Create or replace input for one email draft. */
export interface EmailDraftSaveInput {
  /** Draft id, when updating. */
  readonly id?: string
  /** Recipients. */
  readonly to: readonly string[]
  /** Carbon-copy recipients. */
  readonly cc?: readonly string[]
  /** Blind carbon-copy recipients. */
  readonly bcc?: readonly string[]
  /** Subject line. */
  readonly subject: string
  /** Plain-text body. */
  readonly text: string
  /** Authored markup; omitted keeps the stored value, and empty sends no alternative of its own. */
  readonly html?: string
  /** Mailbox to send from; omitted keeps the stored one. */
  readonly account?: string | null
  /** Files to add or keep; omitted keeps the stored list. */
  readonly attachments?: readonly { name: string; mediaType: string; contentBase64?: string; size?: number }[]
  /** `Message-ID` chain the reply belongs to. */
  readonly references?: readonly string[]
  /** The AI's original text, when the draft is machine-written. */
  readonly aiText?: string | null
  /** `Message-ID` this draft replies to. */
  readonly inReplyTo?: string | null
  /** Space the draft belongs to. */
  readonly spaceId?: string | null
  /** Exact message hash being edited; with `id`, selects compare-and-swap update. */
  readonly expectedRevision?: string
  /** Originating message UID; omitted on update preserves it. */
  readonly originUid?: string | null
  /** Originating mailbox folder; omitted on update preserves it. */
  readonly originMailbox?: string | null
  /** Why the origin produced the draft; omitted on update preserves it. */
  readonly originReason?: string | null
}

/** One attachment of a message as the Email panel reads it. */
export interface FaberLoomEmailAttachment {
  /** File name. */
  readonly name: string
  /** Media type. */
  readonly mediaType: string
  /** Byte length. */
  readonly size: number
  /** Inline `Content-ID`, when the part is embedded in the HTML body. */
  readonly contentId?: string
}

/** One message in the routine-designer chat. */
export interface FaberLoomRoutineChatMessage {
  /** Speaker role: `user` or `assistant`. */
  readonly role: string
  /** Message text. */
  readonly content: string
}

/** One created routine, as the Email panel reports it. */
export interface FaberLoomRoutineCreated {
  /** Routine id. */
  readonly id: string
  /** Display name. */
  readonly name: string
}

/** Expediente facts learned from one email, for the Space memory. */
export interface FaberLoomEmailFacts {
  /** Purchase order (OC) reference, or empty. */
  readonly oc: string
  /** Production order (PO) reference, or empty. */
  readonly po: string
  /** Client name, or empty. */
  readonly cliente: string
  /** SKU or style, or empty. */
  readonly sku: string
  /** Sizes, or empty. */
  readonly tallas: string
  /** Quantities, or empty. */
  readonly cantidad: string
  /** Prices, or empty. */
  readonly precio: string
  /** One-line summary, or empty. */
  readonly resumen: string
}

/** Result of turning one email into a space. */
export interface FaberLoomSpaceFromEmail {
  /** The created space id. */
  readonly spaceId: string
  /** The space's Workspace id, or null when none could be registered. */
  readonly workspaceId: string | null
  /** The email as a first-message seed: sender, subject, body, and extracted attachment text. */
  readonly context: string
}

/** One email attached to a Space, with the workspace the owner is sent to. */
export interface FaberLoomMailSpaceAttach {
  /** Space that received the email. */
  readonly spaceId: string
  /** Workspace of that Space, where the chat session lives. */
  readonly workspaceId: string
  /** Whether this call created the Space instead of reusing one. */
  readonly created: boolean
  /** Conversation now living in the Space, or null when the call carried none. */
  readonly sessionId: string | null
  /**
   * Whether the conversation was re-created inside the Space because its
   * session belonged to another working directory. The handed session is then
   * left readable and unchanged; `sessionId` names the continuation.
   */
  readonly transferred: boolean
}

/** One decoded message as the Email panel reads it. */
export interface FaberLoomEmailContent {
  /** Account that received the message, or null when unknown. */
  readonly account: string | null
  /** Plain-text body, empty when the message carried none. */
  readonly text: string
  /** HTML body, or null when the message carried none. */
  readonly html: string | null
  /** Attachment metadata, in order. */
  readonly attachments: readonly FaberLoomEmailAttachment[]
}

/** One attachment's bytes, base64-encoded, for download. */
export interface FaberLoomEmailAttachmentContent {
  /** File name. */
  readonly name: string
  /** Media type. */
  readonly mediaType: string
  /** Decoded bytes, base64-encoded. */
  readonly contentBase64: string
}

/** One remote image the Host fetched so the reader can paint it without the browser requesting the sender. */
export interface FaberLoomEmailImage {
  /** Media type the server declared, always `image/*`. */
  readonly mediaType: string
  /** Image bytes, base64-encoded. */
  readonly dataBase64: string
}

/** One Space the mail assistant may name for an open message. */
export interface FaberLoomMailSpaceCandidate {
  /** Space identity the panel attaches the mail to. */
  readonly id: string
  /** Space title as the owner wrote it. */
  readonly title: string
  /** Title of the parent Space when this one is a sub-space, else null. */
  readonly parentTitle: string | null
  /** Ranking strength for this message; higher is a closer match. */
  readonly score: number
  /** What the ranking matched, in the owner's terms. */
  readonly reasons: readonly string[]
  /** Bounded memory lines that belong to this Space. */
  readonly memory: readonly string[]
  /** Bounded names of the files the Space holds. */
  readonly files: readonly string[]
}

/** What the mail assistant reads about the owner's Spaces before it answers. */
export interface FaberLoomMailSpaceBrief {
  /** Spaces the identity may read. */
  readonly total: number
  /** Best candidates for this message, strongest first. */
  readonly candidates: readonly FaberLoomMailSpaceCandidate[]
}

/** Auto-send policy as the Email panel reads it. */
export interface FaberLoomEmailPolicy {
  /** Whether automatic sending is enabled. */
  readonly enabled: boolean
  /** Consecutive clean AI sends required before automatic sending. */
  readonly threshold: number
  /** Consecutive AI drafts currently sent without owner edits. */
  readonly cleanSends: number
}

/** Update input for the auto-send policy. */
export interface EmailPolicySaveInput {
  /** Space the policy applies to; absent is the owner-wide policy. */
  readonly spaceId?: string | null
  /** Whether automatic sending is enabled. */
  readonly enabled: boolean
  /** Consecutive clean sends required. */
  readonly threshold: number
}

/** Input for one AI-written email draft. */
export interface EmailDraftAiInput {
  /** Recipients. */
  readonly to: readonly string[]
  /** Subject line. */
  readonly subject: string
  /** What the email should say, in the owner's words. */
  readonly instruction: string
  /** Body of the email being answered, when replying. */
  readonly replyToBody?: string | null
  /** Space the draft belongs to. */
  readonly spaceId?: string | null
  /** Carbon-copy recipients. */
  readonly cc?: readonly string[]
  /** Blind carbon-copy recipients. */
  readonly bcc?: readonly string[]
  /** Outgoing account, or null for the primary one. */
  readonly account?: string | null
  /** Message-ID this draft replies to. */
  readonly inReplyTo?: string | null
  /** Reply References chain. */
  readonly references?: readonly string[]
  /** Files the initial draft carries. */
  readonly attachments?: readonly { name: string; mediaType: string; contentBase64?: string; size?: number }[]
  /** Originating message UID. */
  readonly originUid?: string | null
  /** Originating mailbox folder. */
  readonly originMailbox?: string | null
  /** Why the origin produced this draft. */
  readonly originReason?: string | null
}

/** One L1 memory row the Memoria panel renders, as the memory server returns it. */
export interface FaberLoomMemoryRow {
  /** Record id. */
  readonly id: string
  /** Memory kind token (episodic, persona, instruction). */
  readonly kind: string
  /** Record text. */
  readonly text: string
  /** Last update time, ISO. */
  readonly at: string
}

/** Consumer-facing types of the product connections service, re-exported so the
 * Remote boundary resolves them from this package's own public type subpath. */
export type { FaberLoomConnection, ConnectionInput, ConnectionProbe } from '@deepseek-ai/dsh-faberloom-connections'
export type { CatalogItem, CatalogPage, CatalogRequester, CatalogResourceInput, ConnectionRegistryEntry, ConnectionRegistryInput } from '@deepseek-ai/dsh-faberloom-connections'

import type {
  ConnectionRegistryEntry as ConnectionRegistryEntryType,
  ProvenanceRecord as ProvenanceRecordType,
  CopyRecord as CopyRecordType,
  DeliveryDecision as DeliveryDecisionType,
  DeliveryReason as DeliveryReasonType,
  ConnectionForm as ConnectionFormType,
  ConnectionState as ConnectionStateType,
} from '@deepseek-ai/dsh-faberloom-connections'
import type {
  InheritanceKind as InheritanceKindType,
  InheritanceRecord as InheritanceRecordType,
} from '@deepseek-ai/dsh-faberloom-spaces'

/** Form a cross-Space connection takes, declared on this package's type subpath. */
export type ConnectionForm = ConnectionFormType
/** Lifecycle of one cross-Space connection. */
export type ConnectionState = ConnectionStateType
/** One provenance receipt on a destination line. */
export type ProvenanceRecord = ProvenanceRecordType
/** One materialized copy of a resource version. */
export type CopyRecord = CopyRecordType
/** The decision one delivery produced. */
export type DeliveryDecision = DeliveryDecisionType
/** Why a delivery, reference, or copy was refused. */
export type DeliveryReason = DeliveryReasonType
/** Kind of material one inheritance covers. */
export type InheritanceKind = InheritanceKindType
/** One stored parent→child inheritance. */
export type InheritanceRecord = InheritanceRecordType

/** One connection request the destination sends; the server mints ids and actor. */
export interface FaberLoomSpaceConnectionRequest {
  /** Origin Space. */
  readonly originSpaceId: string
  /** Destination Space. */
  readonly destinationSpaceId: string
  /** Form the connection takes. */
  readonly form: 'extract' | 'reference' | 'copy'
  /** Fields the destination asks to receive. */
  readonly fields: readonly string[]
  /** Resources the connection names. */
  readonly resourceIds: readonly string[]
  /** Exact versions the request saw, by resource id. */
  readonly resourceVersions: Readonly<Record<string, string>>
  /** Purpose and case the connection is bound to. */
  readonly purpose: string
  /** Case the connection is bound to. */
  readonly caseId: string
  /** Hard expiry, or null while the case closes first. */
  readonly validUntil: string | null
  /** Whether one delivery consumes the connection. */
  readonly singleUse: boolean
}

/** One decision over a stored connection request. */
export interface FaberLoomConnectionDecision {
  /** Decision kind. */
  readonly kind: 'approve' | 'approve-reduced' | 'reject'
  /** Revision the approver saw. */
  readonly expectedRevision: number
  /** Fingerprint the approver saw. */
  readonly expectedFingerprint: string
  /** Reduced fields, only for `approve-reduced`. */
  readonly fields?: readonly string[]
  /** Expiry the approver accepts, or null. */
  readonly validUntil?: string | null
  /** Reason for a rejection. */
  readonly reason?: string | null
}

/** One revision of a connection plus the live row. */
export interface FaberLoomConnectionVersion {
  /** Revision asked for. */
  readonly entry: ConnectionRegistryEntryType
  /** Current stored row. */
  readonly current: ConnectionRegistryEntryType
  /** Whether the requested revision is the current one. */
  readonly isCurrent: boolean
}

/** One routine step as the editor reads it. */
export interface FaberLoomRoutineStepRow {
  /** Step id within the routine. */
  readonly id: string
  /** What the step does. */
  readonly instruction: string
  /** Handler that runs it. */
  readonly handler: string
  /** Steps that must finish first. */
  readonly dependsOn: readonly string[]
  /** Wait key the step waits for, or null. */
  readonly waitFor: string | null
  /** Whether the step performs an external effect. */
  readonly effect: boolean
}

/** One routine with its full editable definition. */
export interface FaberLoomRoutineDetail {
  /** Routine id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Lifecycle status. */
  readonly status: string
  /** Current version number. */
  readonly version: number
  /** Space the routine belongs to, or null for the personal scope. */
  readonly spaceId: string | null
  /** Every stored version, ascending. */
  readonly versions: readonly number[]
  /** The procedure's intent. */
  readonly intent: string
  /** Trigger kind. */
  readonly triggerKind: string
  /** Trigger match, when the kind needs one. */
  readonly triggerMatch: string | null
  /** IANA timezone the cadence is evaluated in, or null for UTC. */
  readonly triggerTimezone: string | null
  /** Allowed local weekdays (0 = Sunday), empty for every day. */
  readonly triggerDays: readonly number[]
  /** First local hour (inclusive) the trigger may fire, or null. */
  readonly triggerWindowFrom: number | null
  /** Last local hour (exclusive) the trigger may fire, or null. */
  readonly triggerWindowTo: number | null
  /** Whether local weekends are skipped. */
  readonly triggerBusinessDays: boolean
  /** Most concurrent executions the dispatcher allows, or null. */
  readonly maxConcurrency: number | null
  /** The steps in order. */
  readonly steps: readonly FaberLoomRoutineStepRow[]
  /** Expected result. */
  readonly expectedResult: string
  /** Permissions the routine requires. */
  readonly permissions: readonly string[]
  /** What happens on failure. */
  readonly failurePolicy: string
  /** Whether it can run on the VPS or needs the PC. */
  readonly cloud: FaberLoomCloudProfile
}

/** Editable routine fields. */
export interface RoutineSaveInput {
  /** Display name. */
  readonly name?: string
  /** The procedure's intent. */
  readonly intent?: string
  /** Trigger kind. */
  readonly triggerKind?: string
  /** Trigger match, or null. */
  readonly triggerMatch?: string | null
  /** IANA timezone for the cadence, or null to clear. */
  readonly triggerTimezone?: string | null
  /** Allowed local weekdays (0 = Sunday). */
  readonly triggerDays?: readonly number[]
  /** Local hour window, or null to clear. */
  readonly triggerWindow?: { readonly from: number; readonly to: number } | null
  /** Whether local weekends are skipped. */
  readonly triggerBusinessDays?: boolean
  /** Concurrency cap, or null to clear. */
  readonly maxConcurrency?: number | null
  /** Replacement steps, in order. */
  readonly steps?: readonly FaberLoomRoutineStepRow[]
  /** Expected result. */
  readonly expectedResult?: string
  /** Permissions, replaced wholesale. */
  readonly permissions?: readonly string[]
  /** Failure policy. */
  readonly failurePolicy?: string
  /** Space the routine belongs to, or null to move it to the personal scope. */
  readonly spaceId?: string | null
}

/** One link between a routine and a work flow, in either direction. */
export interface FaberLoomWorkflowLink {
  /** Routine id. */
  readonly routineId: string
  /** Routine display name, or empty when the routine was removed. */
  readonly routineName: string
  /** Work flow id. */
  readonly workflowId: string
  /** Work flow display name, or empty when the flow was removed. */
  readonly workflowName: string
  /** Which side invokes the other. */
  readonly direction: 'routine-to-workflow' | 'workflow-to-routine'
}

/** One space with its full editable configuration. */
/**
 * One harness projection run, as the browser reads it: where it wrote, what it
 * wrote and pruned, how much of the scope's material it included, and which
 * locations this process could not read. The host's own report carries
 * `undefined` members a Remote boundary cannot encode, so the view restates it
 * as JSON the panel renders.
 */
export interface FaberLoomHarnessProjection {
  /** Absolute scope folder the run wrote into. */
  readonly root: string
  /** ISO-8601 instant the run started. */
  readonly generatedAt: string
  /** Paths written, relative to the scope folder, in write order. */
  readonly written: readonly string[]
  /** Paths the previous run declared and this one does not, removed. */
  readonly pruned: readonly string[]
  /** How many records of each kind the run included. */
  readonly counts: {
    readonly agents: number
    readonly skills: number
    readonly workflows: number
    readonly routines: number
    readonly memory: number
    readonly context: number
  }
  /** Locations this process could not read, so a thin scope names its reason. */
  readonly unreadableDomains: readonly string[]
}

/** One Space with its full editable configuration. */
/** One saved routine draft projected to the Remote boundary without the engine definition. */
export interface FaberLoomRoutineDraftRow {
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
  /** ISO-8601 instant the current draft was saved. */
  readonly createdAt: string
  /** ISO-8601 instant of the last edit of the draft. */
  readonly updatedAt: string
}

/** One draft simulation projected to the Remote boundary without engine internals. */
export interface FaberLoomRoutineDraftTestRow {
  /** Routine tested. */
  readonly routineId: string
  /** Hash of the tested draft. */
  readonly hash: string
  /** One result per case. */
  readonly cases: readonly {
    /** What the draft would do. */
    readonly proposed: {
      /** `simulated` or `waiting`. */
      readonly status: string
      /** One entry per reached step. */
      readonly steps: readonly { readonly stepId: string; readonly status: string; readonly wouldEffect: boolean }[]
    }
    /** Latest comparable real run, or null. */
    readonly actual: { readonly status: string; readonly routineVersion: number } | null
  }[]
}

export interface FaberLoomSpaceDetail {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** Parent space id, or null for a root space. */
  readonly parentId: string | null
  /** Whether the space inherits its parent's context. */
  readonly inheritContext: boolean
  /** Spaces explicitly excluded from inheritance. */
  readonly excluded: readonly string[]
  /** Members with access. */
  readonly members: readonly string[]
  /** Commercial sources the space declares. */
  readonly sources: readonly { readonly kind: string; readonly ref: string }[]
  /** Context keys the space carries. */
  readonly contextKeys: readonly string[]
  /** The owner's directive for this Space's agent; empty when unset. */
  readonly prompt: string
  /** The agent in charge of the space, or null when none is assigned. */
  readonly agentId: string | null
  /** Declared permission per agent id; an absent agent means `propone`. */
  readonly agentPermissions: Readonly<Record<string, string>>
}

/** One Space linked to the open Space, as the tablero lists it. */
export interface FaberLoomSpaceLinkRow {
  /** Link id. */
  readonly id: string
  /** The other Space. */
  readonly spaceId: string
  /** The other Space's title, or empty when it is no longer readable. */
  readonly title: string
  /** The other Space's parent, for the breadcrumb hint. */
  readonly parentId: string | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
}

/** One chat Session of a Space that matched a text search. */
export interface FaberLoomSpaceSessionHit {
  /** Session id. */
  readonly sessionId: string
  /** Space whose folder holds the Session. */
  readonly spaceId: string
  /** Session title, or empty when the title could not be read. */
  readonly title: string
  /** Text around the match. */
  readonly snippet: string
  /** ISO-8601 instant of the matching event. */
  readonly at: string
}

/** Result of moving one agent's declared permission in a Space. */
export interface FaberLoomAgentPermissionChange {
  /** Routines paused because the Space returned to `propone`. */
  readonly pausedRoutines: number
  /** The level now stored. */
  readonly level: string
}

/** Editable space fields; an absent field stays unchanged. */
export interface SpaceSaveInput {
  /** New display title. */
  readonly title?: string
  /** New parent space, or null to promote the space to a root. */
  readonly parentId?: string | null
  /** New inheritance switch. */
  readonly inheritContext?: boolean
  /** New member list, replaced wholesale. */
  readonly members?: readonly string[]
  /** New responsible agent, or null to clear the assignment. */
  readonly agentId?: string | null
  /** New owner directive for the Space's agent; an empty string clears it. */
  readonly prompt?: string
}

/**
 * Data classification of a board artifact, ordered lowest first. §8.4 keeps an
 * N3/N4 item's summary and amount out of the card, and W-48 keeps content at or
 * below the class the deployment cleared for the provider.
 */
export type FaberLoomBoardDataClass = 'N0' | 'N1' | 'N2' | 'N3' | 'N4'

/**
 * One draft an assignment moved from the item a collision closed to the live
 * item (§2.3, W-98). `baseVersion` is the artifact version the draft was
 * written on, and `transferredFrom` names the item the collision closed.
 */
export interface FaberLoomBoardTransferredDraft {
  /** Table that holds the draft: an iteration draft or an inline edit. */
  readonly kind: 'iteration' | 'edit'
  /** Storage key the recover command names. */
  readonly key: string
  /** Attempt that produced an iteration draft, or null for an edit draft. */
  readonly iterationId: string | null
  /** Artifact version the draft was written on. */
  readonly baseVersion: number
  /** Item the draft was made on, which the collision closed. */
  readonly transferredFrom: string
}

/** One board item with its review state. */
export interface FaberLoomBoardDetail {
  /** Board item id. */
  readonly id: string
  /** Identity that owns the item; a mail item's mailbox is its account. */
  readonly ownerId: string
  /** Item title. */
  readonly title: string
  /** Current status token. */
  readonly status: string
  /** Persisted WorkLoom state. */
  readonly state: string
  /** Visible column. */
  readonly column: string
  /** Revision number being reviewed. */
  readonly version: number
  /** Optimistic token. */
  readonly rowVersion: number
  /** Summary of the prepared result. */
  readonly summary: string
  /** Evidence references. */
  readonly evidence: readonly string[]
  /** Channel the evidence names, or null when it names none. */
  readonly origin: FaberLoomBoardOrigin | null
  /** Document reference the artifact names (a storage key or a URL), or null. */
  readonly documentRef: string | null
  /** Questions the classifier left open; empty once a human decides. */
  readonly doubts: readonly string[]
  /** Approved revision number, or null. */
  readonly approvedRevision: number | null
  /** Whether the prepared result went stale. */
  readonly stale: boolean
  /** Why it went stale, or null. */
  readonly staleReason: string | null
  /** Severity, or null. */
  readonly severity: string | null
  /** Who assigned the severity. */
  readonly severitySource: string | null
  /** Classifier confidence, or null. */
  readonly severityConfidence: number | null
  /** The explainable priority reading (F06). */
  readonly priority?: FaberLoomBoardPriorityRow
  /** Deadline, or null. */
  readonly dueAt: string | null
  /**
   * Reminder instant in ISO-8601 UTC, or null when the item carries none (F05).
   * It is its own instant, separate from the deadline.
   */
  readonly reminderAt: string | null
  /**
   * True only when the stored reminder names the version the server wrote. A
   * value a client painted before the answer stays false.
   */
  readonly reminderConfirmed: boolean
  /** Amount in USD, or null. */
  readonly valueUsd: number | null
  /** Data classification. */
  readonly dataClass: string
  /** Whether the classification is provisional. */
  readonly dataClassProvisional: boolean
  /** Artifact type. */
  readonly artifactType: string
  /** Account/client reference, or null. */
  readonly accountRef: string | null
  /** Catalog agent responsible for the item, or null. */
  readonly assigneeId: string | null
  /** Action type the item decides or executes. */
  readonly actionType: string
  /** Autonomy level of the item's unit; `SHADOW` when no unit is registered. */
  readonly autonomyLevel: string
  /** Artifact hash, or null. */
  readonly artifactHash: string | null
  /** Run that created the item, or null. */
  readonly runId: string | null
  /** Item this one replaces, or null. */
  readonly supersedesItemId: string | null
  /** Candidate waiting for an explicit choice, or null. */
  readonly pendingCandidate: {
    readonly id: string
    readonly hash: string
    readonly summary: string
    readonly at: string
  } | null
  /** Owning space, or null. */
  readonly spaceId: string | null
  /** Which assignment rules decide this item, or null without the service. */
  readonly assignment: FaberLoomAssignmentView | null
  /** Audit events, oldest first. */
  readonly events: readonly { readonly command: string; readonly at: string; readonly reason: string | null }[]
  /** Current iteration id, or null. */
  readonly iterationId: string | null
  /** Saved iteration draft key, or null. */
  readonly iterationDraftKey: string | null
  /** Inline edit draft, or null. */
  readonly editDraft: {
    readonly revision: number
    readonly writerSession: string
    readonly changes: Record<string, FaberLoomBoardEditValue>
  } | null
  /** Recorded external effects. */
  readonly effects: readonly { readonly ref: string; readonly detail: string | null; readonly at: string }[]
  /** Routine this task feeds, or null when it is standalone. */
  readonly routineId: string | null
  /** Controls executed for this revision, the way zone ④ renders them. */
  readonly checks: readonly FaberLoomBoardCheckRow[]
  /** Every control this artifact type declares, registered or not. */
  readonly checksDeclared: readonly string[]
  /** Declared controls with no adapter: approval refuses while any remain. */
  readonly missingChecks: readonly string[]
  /** Why the controls could not run, or null when the report is complete. */
  readonly checksError: string | null
  /** Source each editable field came from, or the mark that it has none. */
  readonly fieldOrigins: readonly FaberLoomBoardFieldOriginRow[]
  /** Knowledge proposal fields when this item is a proposal, or null. */
  readonly proposal: FaberLoomKnowledgeProposal | null
  /** Revision history, oldest first; summaries are empty for a restricted item. */
  readonly revisions: readonly FaberLoomBoardRevisionRow[]
  /**
   * Work a collision transferred here from the item it closed (§2.3, W-98). It
   * is offered for review or recovery, never applied by itself and never consumed
   * as the item's current attempt.
   */
  readonly transferredDrafts: readonly FaberLoomBoardTransferredDraft[]
}

/** One reminder write as the panel paints it (F05). */
export interface FaberLoomBoardReminder {
  /** Instant stored in ISO-8601 UTC, or null when the reminder was removed. */
  readonly at: string | null
  /** Row version the write committed; the panel paints green only with it. */
  readonly version: number
  /** True only when the stored instant names the version the write committed. */
  readonly confirmed: boolean
}

/** One order without a Space, as the confirmation list reads it (F18). */
export interface FaberLoomSpaceLessRow {
  /** Board item id. */
  readonly id: string
  /** Item title. */
  readonly title: string
  /** Client the order declares, or null when it names none. */
  readonly signal: string | null
  /** Row version the reader saw; the batch names it back. */
  readonly rowVersion: number
}

/** One destination Space the confirmation list offers (F18). */
export interface FaberLoomSpaceLessDestination {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** `mwt-client` source ids the Space serves, in declaration order. */
  readonly signals: readonly string[]
}

/**
 * The two lists the "sin espacio" notice opens: the orders without a Space and
 * the Spaces the reader may assign. Neither list implies a row the reader cannot
 * write, so no count names one.
 */
export interface FaberLoomSpaceLessProjection {
  /** Orders without a Space, in the board's order. */
  readonly rows: readonly FaberLoomSpaceLessRow[]
  /** Spaces the reader may assign, with the signals each one serves. */
  readonly destinations: readonly FaberLoomSpaceLessDestination[]
}

/** One requested batch row, as the panel names it (F18). */
export interface FaberLoomSpaceBatchRequest {
  /** Board item id. */
  readonly id: string
  /** Destination Space id. */
  readonly spaceId: string
  /** Row version the reader saw. */
  readonly expectedVersion: number
}

/** The block one refused batch row carries. */
export interface FaberLoomSpaceBatchBlock {
  /** Stable reason code. */
  readonly code: string
  /** The row keeps its place with the lock icon. */
  readonly lock: true
  /** Spanish line the row shows without a click. */
  readonly reason: string
}

/** What happened to one requested batch row. */
export type FaberLoomSpaceBatchStatus = 'applied' | 'conflict' | 'blocked' | 'stale' | 'denied'

/** One batch result. A denied row is listed and counted in no total. */
export interface FaberLoomSpaceBatchRow {
  /** Item the request named. */
  readonly id: string
  /** Destination Space the request named. */
  readonly spaceId: string
  /** What happened. */
  readonly status: FaberLoomSpaceBatchStatus
  /** Why the row was not applied, or null. */
  readonly block: FaberLoomSpaceBatchBlock | null
  /** Row version the server returned, or null when nothing was written. */
  readonly rowVersion: number | null
}

/** One batch, one result per requested row plus the counts of the visible ones. */
export interface FaberLoomSpaceBatchResult {
  /** One result per requested row, in request order. */
  readonly rows: readonly FaberLoomSpaceBatchRow[]
  /** Rows whose Space write committed. */
  readonly applied: number
  /** Rows blocked by a signal that contradicts the destination. */
  readonly conflicted: number
  /** Rows the server refused for a state it does not assign from. */
  readonly blocked: number
  /** Rows whose version moved before the write. */
  readonly stale: number
}

/** The block one reviewed row carries (F09). */
export interface FaberLoomReviewBlock {
  /** Stable reason code. */
  readonly code: string
  /** The row keeps its place with the lock icon. */
  readonly lock: true
  /** Spanish line the row shows without a click. */
  readonly reason: string
}

/** The doubt one reviewed row must be told to confirm (F09). */
export interface FaberLoomReviewWarning {
  /** Where the warning came from. */
  readonly code: 'DOUBT'
  /** The doubt, as the item records it. */
  readonly text: string
  /** The checkbox the person ticks for this row alone. */
  readonly confirmation: string
}

/** The versions one approval has to name. */
export interface FaberLoomReviewExpectation {
  /** Row version the server held. */
  readonly rowVersion: number
  /** Artifact version the server held. */
  readonly artifactVersion: number
  /** Artifact hash the server held, or null. */
  readonly artifactHash: string | null
}

/** One row of the together review, as the view projects it. */
export interface FaberLoomReviewRow {
  /** Item id. */
  readonly id: string
  /** Title the row shows. */
  readonly title: string
  /** Account the order declares, shown as where it lives; empty when it names none. */
  readonly where: string
  /** The row's own state. */
  readonly state: 'blocked' | 'warning' | 'pending-verification' | 'ready'
  /** Why the row is blocked, or null. */
  readonly block: FaberLoomReviewBlock | null
  /** The doubt the row must confirm, or null. */
  readonly warning: FaberLoomReviewWarning | null
  /** What the row allows: a blocked row only skips. */
  readonly decision: 'allow' | 'skip'
  /** What an approval of this row has to name, or null when the row is blocked. */
  readonly expected: FaberLoomReviewExpectation | null
  /** Version label the approval names, or empty when the row names no version. */
  readonly version: string
  /** Gestures this row costs. */
  readonly gestures: number
}

/** The together-review model the view renders. */
export interface FaberLoomReviewProjection {
  /** View title. */
  readonly title: string
  /** The line that says each row decides. */
  readonly note: string
  /** Counts per state. */
  readonly summary: {
    /** Rows already approved before this review. */
    readonly approved: number
    /** Rows whose severity no human confirmed. */
    readonly pending: number
    /** Rows waiting for a decision, with or without a warning. */
    readonly toReview: number
    /** Rows that accept no decision. */
    readonly blocked: number
  }
  /** One row per requested id, in request order. */
  readonly rows: readonly FaberLoomReviewRow[]
  /** Gestures the whole review costs. */
  readonly gestures: number
}

/** What one reviewed row accepted (F09). */
export interface FaberLoomReviewDecision {
  /** Item the decision named. */
  readonly id: string
  /** What the decision did. */
  readonly decision: 'approved' | 'skipped'
  /** Version the approval committed, or null for a skip. */
  readonly version: string | null
  /** ISO-8601 instant the decision was recorded. */
  readonly recordedAt: string
  /** Whether the row's warning was confirmed. */
  readonly warningConfirmed: boolean
}

/** One executed verification control, as the detail projects it. */
export interface FaberLoomBoardCheckRow {
  /** Declared control id. */
  readonly id: string
  /** Signed class: informative, requires confirmation, or blocking. */
  readonly class: 'informativo' | 'confirmacion' | 'bloqueante'
  /** Outcome of the control. */
  readonly status: 'ok' | 'warning' | 'fail'
  /** Source consulted, never empty. */
  readonly source: string
  /** Version or etag the source reported, or null. */
  readonly sourceVersion: string | null
  /** ISO-8601 instant of the read. */
  readonly checkedAt: string
  /** Field paths the result applies to. */
  readonly fields: readonly string[]
  /** Stable reason code when the status is not `ok`, or null. */
  readonly reason: string | null
}

/** Origin of one editable field, or the fact that it has none. */
export interface FaberLoomBoardFieldOriginRow {
  /** Field path inside the artifact content. */
  readonly field: string
  /** Source identifier, or null when the field has no origin. */
  readonly source: string | null
  /** Reference inside that source, or null. */
  readonly ref: string | null
  /** ISO-8601 instant the source was read, or null. */
  readonly at: string | null
}

/** One audit row as the Mesa renders it. */
export interface FaberLoomBoardEventRow {
  /** Command that produced the event. */
  readonly command: string
  /** ISO-8601 instant. */
  readonly at: string
  /** Optional reason. */
  readonly reason: string | null
}

/** Severity a human, rule, or model assigned to a board item. */
export type FaberLoomBoardSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

/** One of the three lists the last-visit line opens. */
export type FaberLoomVisitKind = 'new' | 'resolved' | 'priority'

/**
 * What changed since the owner's previous visit (F19). `complete` is false when
 * no previous visit exists, so the panel says so instead of showing zeros.
 */
export interface FaberLoomSinceLastVisit {
  /** Instant of the previous visit, or null. */
  readonly at: string | null
  /** True when a previous visit exists and the comparison is complete. */
  readonly complete: boolean
  /** Items that did not exist at the previous visit. */
  readonly newIds: readonly string[]
  /** Items that were open then and are resolved at the source now. */
  readonly resolvedIds: readonly string[]
  /** Items whose effective priority changed. */
  readonly priorityChangedIds: readonly string[]
  /** Counts per group, or null without a previous visit. */
  readonly counts: {
    readonly new: number
    readonly resolved: number
    readonly priority: number
  } | null
}

/** Editable fields of one board revision. */
export interface FaberLoomBoardDraftInput {
  /** Version the edit started from. */
  readonly baseVersion: number
  /** Draft revision the writer saw. */
  readonly revision: number
  /** Browser tab holding the writer seat. */
  readonly writerSession: string
  /** Changed fields; a value is a JSON scalar. */
  readonly changes: Record<string, FaberLoomBoardEditValue>
}

/** One inline edit draft as the browser reads it. */
export interface FaberLoomBoardDraftRow {
  /** Monotonic revision. */
  readonly revision: number
  /** Tab holding the writer seat. */
  readonly writerSession: string
  /** Changed fields; a value is a JSON scalar. */
  readonly changes: Record<string, FaberLoomBoardEditValue>
}

/** Editable fields of one board revision. */
export interface FaberLoomBoardEditsInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion: number
  /** Version the edits were made against. */
  readonly baseVersion: number
  /** Changed fields; a value is a JSON scalar. */
  readonly changes: Record<string, FaberLoomBoardEditValue>
}

/**
 * Answer of one inline edit save. The edit is committed before the correction
 * that describes it is recorded, so `correctionError` reports a correction that
 * may be missing while the item is already committed (W-34).
 */
export interface FaberLoomBoardEditResult {
  /** The refreshed detail, or null when the item is gone. */
  readonly detail: FaberLoomBoardDetail | null
  /** Message of the correction write that failed, or null when it was recorded. */
  readonly correctionError: string | null
}

/** Approval expectations for the exact artifact. */
export interface FaberLoomBoardApproveInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion: number
  /** Expected artifact version. */
  readonly expectedArtifactVersion: number
  /** Expected artifact hash. */
  readonly expectedArtifactHash: string
  /** Fingerprint over the artifact, document, effects, and reads; required for a declared piece. */
  readonly expectedFingerprint?: string
  /** Ids of failed confirmation controls the human explicitly accepted. */
  readonly confirmations?: readonly string[]
}

/** Discard input. */
export interface FaberLoomBoardDiscardInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion: number
  /** Closed-list reason. */
  readonly reason: string
  /** Note; required for OTRA. */
  readonly note?: string
}

// ── External effects (E15) ──────────────────────────────────────────

/**
 * What a destination reported about one effect. `CONFIRMADO` is the only
 * outcome that executes the item; `DESCONOCIDO` keeps it recoverable (W-22).
 */
export type FaberLoomBoardEffectOutcome = 'CONFIRMADO' | 'FALLIDO' | 'DESCONOCIDO'

/** State of one effect reservation; the Mesa never prints these tokens. */
export type FaberLoomBoardReservationState = 'RESERVADA' | 'DESPACHADA' | 'CONCILIADA' | 'LIBERADA'

/** State of the durable intention to emit one effect; the Mesa never prints it. */
export type FaberLoomBoardOutboxState = 'PENDIENTE' | 'DESPACHADO' | 'CONFIRMADO' | 'FALLIDO' | 'CANCELADO'

/** The reservation one item's effect holds, as the Mesa reads it (§10.1). */
export interface FaberLoomBoardEffectReservationRow {
  /** Reservation state. */
  readonly status: FaberLoomBoardReservationState
  /** Action type of the effect (`mail.send`, ...). */
  readonly actionType: string
  /** Where the effect goes, already normalised. */
  readonly destination: string
  /** Key the destination dedupes a repeated attempt on. */
  readonly idempotencyKey: string
  /** Instant the reversal window closes, or null when the action type has none. */
  readonly reversalDeadline: string | null
  /** Instant the effect was emitted, or null. */
  readonly dispatchedAt: string | null
  /** Instant the reservation was released, or null. */
  readonly releasedAt: string | null
  /** Why it was released, or null. */
  readonly releaseReason: string | null
  /** Instant the item was closed administratively, or null. */
  readonly closedAt: string | null
  /** Reason of the administrative close, or null. */
  readonly closeReason: string | null
}

/** One visible alert about an effect, with the item it names resolved. */
export interface FaberLoomBoardEffectAlertRow {
  /** Item the alert is about. */
  readonly itemId: string
  /** Title of that item, or null when the reader no longer holds it. */
  readonly itemTitle: string | null
  /** Alert class: a late confirmation, or a reservation no item reached. */
  readonly kind: 'LATE_CONFIRMATION' | 'ORPHAN_RELEASED' | 'DISPATCH_REFUSED'
  /** Outcome the destination reported, or null. */
  readonly outcome: FaberLoomBoardEffectOutcome | null
  /** Detail the reconciliation left, or null. */
  readonly detail: string | null
  /** Identity that reconciled the effect or ran the recovery sweep. */
  readonly actor: string
  /** ISO-8601 instant of the last update. */
  readonly updatedAt: string
}

/** Everything one item's external effect looks like to the Mesa (E15). */
export interface FaberLoomBoardEffectStatus {
  /** Effect the item authorized. */
  readonly effectKey: string
  /** Action type, or null when neither a reservation nor a message is stored. */
  readonly actionType: string | null
  /** Destination the effect goes to, or null. */
  readonly destination: string | null
  /** Instant the reversal window closes, or null. */
  readonly reversalDeadline: string | null
  /** Last reported outcome, or null while none was reported. */
  readonly executionOutcome: FaberLoomBoardEffectOutcome | null
  /** The reservation, or null when none is stored. */
  readonly reservation: FaberLoomBoardEffectReservationRow | null
  /** State of the durable intention, or null when none is stored. */
  readonly outbox: FaberLoomBoardOutboxState | null
  /** Idempotency key the destination receives, or null. */
  readonly idempotencyKey: string | null
  /** Visible alerts this effect raised, oldest first. */
  readonly alerts: readonly FaberLoomBoardEffectAlertRow[]
  /** True while the effect went out and no reconciliation settled it (W-65). */
  readonly reconciliationOpen: boolean
  /**
   * Whether an unknown outcome may be retried: only a destination whose adapter
   * declares it dedupes a repeated idempotency key allows it (W-21).
   */
  readonly idempotent: boolean
  /**
   * Whether the adapter that serves this action type can be asked what the
   * destination holds (§9.8). False leaves the operator to state the outcome.
   */
  readonly probe: boolean
  /** Whether this reader may close the item administratively (D-9, W-65). */
  readonly canAdminClose: boolean
}

/** The effect policy the Mesa offers an executing approval (D-12). */
export interface FaberLoomBoardEffectPolicy {
  /** Action types an acceptance may name. */
  readonly actionTypes: readonly string[]
  /** Reversal window per action type, in milliseconds. */
  readonly reversalWindowMs: Readonly<Record<string, number>>
}

/** Approval of the exact artifact that also accepts one execution (§10.1). */
export interface FaberLoomBoardExecutionInput extends FaberLoomBoardApproveInput {
  /** Execution that owns the reservation; its retries keep it (W-84). */
  readonly executionId: string
  /** Action type of the effect. */
  readonly actionType: string
  /** Destination; an address list is normalised by the board. */
  readonly destination: string
  /** Explicit authorization recorded with the acceptance. */
  readonly authorization?: string
  /** Idempotency key the destination dedupes on; derived when omitted. */
  readonly idempotencyKey?: string
}

/** Input for `boardEffectRevert`: the optimistic token and an optional reason. */
export interface FaberLoomBoardRevertInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion?: number
  /** Why the item was reverted. */
  readonly reason?: string
}

/** Input for `boardEffectRetry`: the optimistic token only. */
export interface FaberLoomBoardRetryInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion?: number
}

/** Input for `boardEffectReconcile`: what the destination reported. */
export interface FaberLoomBoardReconcileInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion?: number
  /** What the destination reported. */
  readonly outcome: FaberLoomBoardEffectOutcome
  /** Destination reference the reconciliation learned, when any. */
  readonly ref?: string
  /** Diagnostic detail for operators. */
  readonly detail?: string
}

/** Input for `boardEffectAdminClose`: the mandatory reason (D-9, W-65). */
export interface FaberLoomBoardAdminCloseInput {
  /** Expected optimistic token. */
  readonly expectedRowVersion?: number
  /** Reason of the administrative close. */
  readonly reason: string
}

/** What one administrative close produced (W-86). */
export interface FaberLoomBoardAdminCloseResult {
  /** The item after the close, or null when it is gone. */
  readonly detail: FaberLoomBoardDetail | null
  /** Item the pending candidate became, or null when none was pending. */
  readonly createdId: string | null
}

/** Whether a protected action type carries an active CEO signature (W-16). */
export type FaberLoomSignatureState = 'NOT_REQUIRED' | 'ACTIVE' | 'MISSING' | 'REVOKED' | 'EXPIRED'

/** One protected action type and the signature state that covers it. */
export interface FaberLoomSignatureRow {
  /** Action type that was checked. */
  readonly actionType: string
  /** Whether the deployment protects this action type. */
  readonly protected: boolean
  /** Signature state for the reader's tenant. */
  readonly state: FaberLoomSignatureState
  /** Signature that decided the state, or null. */
  readonly signatureId: string | null
  /** ISO-8601 instant it was issued, or null. */
  readonly signedAt: string | null
  /** ISO-8601 expiry, or null. */
  readonly expiresAt: string | null
  /** Signer identity when the reader may see it, otherwise null. */
  readonly signedBy: string | null
}

/** Issue one CEO signature for the acting identity's tenant. */
export interface SignatureIssueInput {
  /** Action types the signature covers. */
  readonly actionTypes?: readonly string[]
  /** ISO-8601 expiry; omitted takes the deployment's validity window. */
  readonly expiresAt?: string | null
}

/**
 * Lifecycle of one item's iteration attempt, as the Mesa reads it (§9.7.1).
 * `active` holds the lock; `idle` also covers a paused attempt whose working
 * draft is still offered; an expired attempt already reads as idle (W-44).
 */
export type FaberLoomBoardIterationPhase = 'idle' | 'active' | 'expired'

/**
 * Why an attempt ended and returned the item to the pending column. Every
 * reason keeps the working draft and leaves a pending candidate untouched
 * (W-41, W-97); `lock-vencido` is the exit the server applies on expiry.
 */
export type FaberLoomBoardIterationExit =
  | 'guardar-y-salir' | 'llevar-a-spaceloom' | 'volver-sin-resolver' | 'lock-vencido'

/**
 * Scope one applied iteration teaches. `puntual` teaches nothing; the other
 * three become learning candidates (W-34, W-35), so the panel sends the same
 * vocabulary the learning lane consumes.
 */
export type FaberLoomBoardCorrectionScope = 'puntual' | 'cuenta' | 'espacio' | 'agente'

/** The working draft of one attempt, minimised to the fields the panel edits. */
export interface FaberLoomBoardIterationDraft {
  /** Attempt that produced the draft, linked or not. */
  readonly iterationId: string
  /** Artifact version the draft was written against. */
  readonly baseVersion: number
  /** Draft summary, or null when the attempt only changed content. */
  readonly summary: string | null
  /** Evidence references the draft declares. */
  readonly evidence: readonly string[]
  /** True when a resume found the draft written against an older version (W-68). */
  readonly outdated: boolean
  /** True when the attempt that produced the draft is dead (W-57). */
  readonly archived: boolean
  /** True when a newer attempt over the item replaced the draft, so nothing offers it again. */
  readonly superseded: boolean
  /** Whether the draft is still inside its retention window (D-09); the host never offers one that is not. */
  readonly retained: boolean
  /** ISO-8601 instant of the last draft write. */
  readonly updatedAt: string
}

/** What one item's iteration attempt looks like to the panel right now. */
export interface FaberLoomBoardIteration {
  /** Attempt lifecycle; an expired attempt already reads as paused. */
  readonly phase: FaberLoomBoardIterationPhase
  /** Attempt id, or null when the item carries none. */
  readonly iterationId: string | null
  /** Lock generation; every acquisition bumps it. */
  readonly generation: number
  /** Artifact version the attempt started from, or null. */
  readonly baseVersion: number | null
  /** Lock deadline in UTC, or null. */
  readonly lockUntil: string | null
  /**
   * Tab session that opened the attempt, or null. The attempt, not the user, is
   * the lock subject, so a panel compares this with its own session to see
   * whether another tab is iterating the item (§9.7.1).
   */
  readonly lockBy: string | null
  /** Seconds a client waits between renewals (D-09). */
  readonly renewalSeconds: number
  /** Rounds applied to this item so far. */
  readonly rounds: number
  /** Rounds after which the panel suggests rewriting or discarding (D-10). */
  readonly roundLimit: number
  /** True once the item reached the round limit; nothing blocks on it. */
  readonly suggestRewrite: boolean
  /** True when the retained draft was written against an older version (W-68). */
  readonly draftOutdated: boolean
  /** True while a candidate artifact waits for an explicit choice. */
  readonly candidatePending: boolean
  /**
   * Retained draft the item offers: the linked one, or the retained work of an
   * attempt it no longer links, which the panel resumes the same way (W-44, W-57).
   */
  readonly draft: FaberLoomBoardIterationDraft | null
  /** True when the item links `draft`; false means it is retained work of a dead attempt. */
  readonly draftLinked: boolean
}

/** One field where a retained draft and the current version disagree (W-68). */
export interface FaberLoomBoardIterationDifference {
  /** Top-level content key. */
  readonly field: string
  /** Value the draft holds, formatted for display. */
  readonly draftValue: string
  /** Value the current version holds, formatted for display. */
  readonly currentValue: string
}

/** One draft read: the retained draft and, when stale, where it disagrees. */
export interface FaberLoomBoardIterationDraftRead {
  /** The retained draft, or null when the item links none. */
  readonly draft: FaberLoomBoardIterationDraft | null
  /** Differences against the current version; empty while the draft is current. */
  readonly differences: readonly FaberLoomBoardIterationDifference[]
}

/** The explicit choice over a pending candidate (§2.2); never adopted implicitly. */
export interface FaberLoomBoardIterationChoice {
  /** Candidate the user saw. */
  readonly id: string
  /** Hash the user saw; a changed candidate rejects the choice. */
  readonly hash: string
  /** Adopt the candidate or keep the current version. */
  readonly decision: 'adopt' | 'keep'
}

/** Attempt id and lock generation the caller believes current. */
export interface FaberLoomBoardIterationLockInput {
  /** Attempt the panel has open. */
  readonly iterationId: string
  /** Lock generation the panel has open. */
  readonly generation: number
  /**
   * Tab session issuing the write. It must be the session that opened the
   * attempt: another session is refused with `LOCK_HELD` and nothing is stored
   * (§9.7.1).
   */
  readonly actorSession: string
}

/** One draft write from the panel; it edits the summary the draft area shows. */
export interface FaberLoomBoardIterationSaveInput extends FaberLoomBoardIterationLockInput {
  /** Artifact version the caller wrote against. */
  readonly baseVersion: number
  /** Draft summary. */
  readonly summary: string
}

/** One apply, with the scope the correction teaches. */
export interface FaberLoomBoardIterationApplyInput extends FaberLoomBoardIterationLockInput {
  /** Artifact version the attempt started from. */
  readonly baseVersion: number
  /** Scope the correction teaches; every apply names one. */
  readonly scope: FaberLoomBoardCorrectionScope
  /** Required while a candidate is pending. */
  readonly candidate?: FaberLoomBoardIterationChoice
}

/**
 * Answer of one applied iteration. The version is committed before the
 * correction that closes it is recorded, so `correctionError` reports a
 * correction that may be missing while the item is already committed (W-34).
 */
export interface FaberLoomBoardIterationApplyResult {
  /** Attempt state after the commit. */
  readonly iteration: FaberLoomBoardIteration
  /** Message of the correction write that failed, or null when it was recorded. */
  readonly correctionError: string | null
}

/** One pause: the exit the user chose. */
export interface FaberLoomBoardIterationPauseInput extends FaberLoomBoardIterationLockInput {
  /** Exit the user chose. */
  readonly reason: FaberLoomBoardIterationExit
}

/** One cancel: the attempt's work is discarded. */
export interface FaberLoomBoardIterationCancelInput extends FaberLoomBoardIterationLockInput {
  /** Required while a candidate is pending. */
  readonly candidate?: FaberLoomBoardIterationChoice
}

/** One draft save's answer: whether the item still links the draft. */
export interface FaberLoomBoardIterationDraftRow {
  /** Draft summary, or null when the attempt only changed content. */
  readonly summary: string | null
  /** Artifact version the draft was written against. */
  readonly baseVersion: number
  /** Whether the live attempt links this draft; false means it was archived (W-57). */
  readonly linked: boolean
}

/**
 * Reopening a retained draft: `started` means a new attempt holds it;
 * `outdated` means it was written against an older version, so nothing was
 * overwritten and the differences are returned (W-68).
 */
export interface FaberLoomBoardIterationResume {
  /** Whether the new attempt started or the draft is stale. */
  readonly status: 'started' | 'outdated'
  /** Attempt state after the resume. */
  readonly iteration: FaberLoomBoardIteration
  /** Differences against the current version; empty when the attempt started. */
  readonly differences: readonly FaberLoomBoardIterationDifference[]
}

/**
 * Answer of one transferred-draft recovery: the same two outcomes the resume
 * has. `outdated` returns the differences without an item write, and neither
 * outcome applies the work — applying still needs the normal Apply with a scope
 * (W-68, W-98).
 */
export type FaberLoomBoardIterationRecover = FaberLoomBoardIterationResume

/**
 * The pinned context the iteration chat starts from (§9.7, §8.5, W-48). It
 * carries only the item and the space title the actor may see: no account
 * history, no space memory, no other item. The summary and the working draft
 * are null when the item's data class is above the ceiling the deployment
 * cleared for the provider the session runs on, so metadata alone reaches a
 * model that may not receive the content.
 */
export interface FaberLoomBoardIterationContext {
  /** Board item id. */
  readonly itemId: string
  /** Item title. */
  readonly title: string
  /** Account/client reference, or null. */
  readonly accountRef: string | null
  /** Owning space, or null before assignment. */
  readonly spaceId: string | null
  /** Readable space title, or null when the actor may not see it. */
  readonly spaceTitle: string | null
  /** Current artifact version. */
  readonly version: number
  /** Summary of the current revision, or null when the provider may not receive it. */
  readonly summary: string | null
  /** Working draft still to be applied, or null when none exists or none may travel. */
  readonly draftSummary: string | null
  /** Rounds applied to this item so far; a counter, never artifact content. */
  readonly rounds: number
  /** Live attempt id, or null when none holds the item. */
  readonly iterationId: string | null
  /** Lock generation of the attempt. */
  readonly generation: number
  /** Tab session that holds the attempt, so the agent writes through it. */
  readonly holderSession: string | null
  /** Artifact version the attempt started from, or null. */
  readonly baseVersion: number | null
}

/** A value one inline edit may write: a JSON scalar. */
export type FaberLoomBoardEditValue = string | number | boolean | null

/** One field change the deterministic router recognized (§9.7). */
export interface FaberLoomBoardFieldChange {
  /** Field name as the item declares it. */
  readonly field: string
  /** Parsed value. */
  readonly value: FaberLoomBoardEditValue
}

/** The filters a saved board view restores (§9.4). */
export interface FaberLoomBoardViewFilters {
  /** Space filter, or null for all. */
  readonly spaceId: string | null
  /** Account filter, or null for all. */
  readonly accountRef: string | null
  /** Assignee filter, or null for all. */
  readonly assigneeId: string | null
  /** Severity filter, or null for all. */
  readonly severity: string | null
  /** Deadline filter. */
  readonly due: 'all' | 'overdue' | 'none'
}

/** One saved board view of the signed-in owner. */
export interface FaberLoomBoardView {
  /** Name the owner chose. */
  readonly name: string
  /** Filters the view restores. */
  readonly filters: FaberLoomBoardViewFilters
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 last write. */
  readonly updatedAt: string
}
/** Editable fields of a new teaching; the author is the signed-in owner. */
export interface TeachingSaveInput {
  /** Application scope. */
  readonly scope: string
  /** The teaching text. */
  readonly text: string
  /** Where it came from (a case reference, the user, a document). */
  readonly source: string
  /** Owning space, when scoped. */
  readonly spaceId?: string
  /** Owning agent, when scoped. */
  readonly agentId?: string
  /** Owning skill, when scoped. */
  readonly skill?: string
  /** Task label, when scoped. */
  readonly task?: string
  /**
   * Whether the person submitting this form also approves the proposal they
   * just wrote. Only the human panel path passes it; the record itself always
   * starts as a proposal.
   */
  readonly activate?: boolean
}

/** What the floating mail assistant returns for one turn. */
export interface FaberLoomEmailChatReply {
  /** Final answer text, already continued past a max-token cut when needed. */
  readonly text: string
  /** Tools the turn called, in order; empty when the route had no agent session. */
  readonly toolCalls: readonly string[]
  /** Durable agent session the owner can open in the conversation view, or null. */
  readonly sessionId: string | null
  /** Reasoning text the model reported, or an empty string. */
  readonly reasoning: string
  /** Measured turn usage, when the agent path ran. */
  readonly usage: FaberLoomEmailChatUsage | null
}

/** One turn's measured usage, shown under the answer like the native chat. */
export interface FaberLoomEmailChatUsage {
  /** Assistant steps the turn ran. */
  readonly steps: number
  /** Total tokens the provider reported. */
  readonly tokens: number
  /** Share of input tokens served from the provider cache, 0-100, or null. */
  readonly cacheHit: number | null
  /** Output tokens per second over the turn, or null when timing is unknown. */
  readonly tokensPerSecond: number | null
}

/** Options the floating mail assistant sends with one question. */
export interface FaberLoomEmailChatOptions {
  /** Provider id the owner chose; absent uses the mounted default route. */
  readonly provider?: string
  /** Model id the owner chose; absent uses the provider's default. */
  readonly model?: string
  /** Agent whose responsibility becomes the assistant persona. */
  readonly agentId?: string
  /** Skill names invoked with `/`; their Markdown guides the answer. */
  readonly skills?: readonly string[]
  /** Space the mail belongs to; its effective memory grounds the answer. */
  readonly spaceId?: string
  /** Titles of the owner's Spaces, so the answer can propose linking or creating one. */
  readonly spaces?: readonly string[]
  /** Reasoning effort the owner chose: off, low, high, or max. */
  readonly reasoningEffort?: string
}

/** Visible health of the teaching lifecycle and its captures. */
export interface FaberLoomTeachingHealthRow {
  /** Proposals waiting for a person. */
  readonly candidates: number
  /** Teachings a person activated. */
  readonly active: number
  /** Teachings a person revoked. */
  readonly revoked: number
  /** Captures that failed and remain visible. */
  readonly captureFailures: number
  /** Most recent capture failure, or `null`. */
  readonly lastCaptureFailure: {
    readonly id: string
    readonly task: string
    readonly source: string
    readonly detail: string
    readonly at: string
  } | null
}

/** Editable fields of one autonomy grant. */
export interface GrantSaveInput {
  /** The action to authorize. */
  readonly action: string
  /** Optional agent scope. */
  readonly agentId?: string
  /** Optional context scope. */
  readonly context?: string
  /** Optional note. */
  readonly note?: string
  /** Optional ISO-8601 expiry. */
  readonly expiresAt?: string
}

/** Fields for minting one MCP client token. */
export interface McpTokenInput {
  /** Who the token is for. */
  readonly label: string
  /** Tool names the client may call; empty or absent means the full surface. */
  readonly scopes?: readonly string[]
  /**
   * Space the token's proposals are filed in. Absent keeps the legacy
   * owner-wide token; a space requires the proposal tool as the only scope and
   * is revalidated when minted and on every use.
   */
  readonly spaceId?: string
}

/** One MCP client token as the panels read it. The bearer secret is not part of this row. */
export interface FaberLoomMcpTokenRow {
  /** Stable fingerprint, safe to list and to revoke by. */
  readonly id: string
  /** Who the token was minted for. */
  readonly label: string
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 revocation instant, or null while it works. */
  readonly revokedAt: string | null
  /** Tool names the client may call, or null for the full surface. */
  readonly scopes: readonly string[] | null
  /** Company scope the token acts for, or null when the deployment has none. */
  readonly companyId: string | null
  /** Space the token's proposals are filed in; null is the legacy owner-wide token. */
  readonly spaceId: string | null
  /** Work reference this token is bound to, or null for a legacy token. */
  readonly referenceId: string | null
  /** Revision the reference fixed, or null. */
  readonly revision: string | null
  /** Publication stage of the fixed revision, or `none`/`unavailable`. */
  readonly publicationState: 'none' | 'pending' | 'committed' | 'uploaded' | 'activated' | 'retired' | 'failed' | 'unavailable'
  /** Whether the revision is uploaded or activated. */
  readonly published: boolean
  /** ISO-8601 instant a read was observed, or null while load is unconfirmed. */
  readonly loadedAt: string | null
  /** Revision actually read, or null. */
  readonly loadRevision: string | null
  /** Last artifact path read, or null. */
  readonly lastReadPath: string | null
}

/** The token shown once after minting, plus the refreshed listing. */
export interface McpTokenMintResult {
  /** The bearer secret, delivered only in this answer. */
  readonly token: string
  /** The rows the panel lists after the mint. */
  readonly rows: readonly FaberLoomMcpTokenRow[]
}

/** One pending OAuth authorization the panel can approve or deny. */
export interface FaberLoomMcpAuthorizationRow {
  /** Transaction id. */
  readonly id: string
  /** Space the request will file proposals in, or null. */
  readonly spaceId: string | null
  /** Company the request will act for, or null. */
  readonly companyId: string | null
  /** Title of that Space, when the owner can still read it. */
  readonly spaceTitle: string | null
  /** Tool scopes the requester asks for. */
  readonly scopes: readonly string[]
  /** Revision the request will fix as its work reference, or null. */
  readonly revision: string | null
  /** When the request arrived. */
  readonly createdAt: string
  /** When the request stops being decidable. */
  readonly expiresAt: string
}

/** One external MCP server the harness is connected to as a client. */
export interface FaberLoomMcpClientStatus {
  /** Server name from the deployment (e.g. `mwt`). */
  readonly name: string
  /** Tool names this server published, sorted. */
  readonly tools: readonly string[]
}

/** Transport a saved MCP server is reached through. */
export type FaberLoomMcpTransportKind = 'stdio' | 'streamable-http'

/** One saved environment-variable or request-header entry, and whether the credential seam holds a value. */
export interface FaberLoomMcpSecretRow {
  /** Environment-variable or header name. */
  readonly name: string
  /** Whether the credential seam resolves a value for this entry; the value never crosses the boundary. */
  readonly present: boolean
}

/** One saved MCP server as the settings page reads it; no field carries a secret value. */
export interface FaberLoomMcpServerRow {
  /** Local namespace for the server's tool names. */
  readonly name: string
  /** Transport the server is reached through. */
  readonly transport: FaberLoomMcpTransportKind
  /** How the server is reached, as one line: the command with its arguments, or the URL. */
  readonly target: string
  /** Executable a `stdio` server spawns; absent on the HTTP branch. */
  readonly command?: string
  /** Arguments passed to the executable; absent on the HTTP branch. */
  readonly args?: readonly string[]
  /** Working directory of the `stdio` child process; absent on the HTTP branch. */
  readonly cwd?: string
  /** Endpoint a `streamable-http` server is reached at; absent on the stdio branch. */
  readonly url?: string
  /** Environment entries and whether the seam holds a value for each. */
  readonly env: readonly FaberLoomMcpSecretRow[]
  /** Header entries and whether the seam holds a value for each. */
  readonly headers: readonly FaberLoomMcpSecretRow[]
  /** Whether the server mounts while the process runs. */
  readonly enabled: boolean
  /** Whether the server's MCP client is mounted in this process right now. */
  readonly mounted: boolean
  /** The redacted reason the last mount attempt failed, or null when it is mounted or untried. */
  readonly error: string | null
  /** ISO-8601 instant the record was created. */
  readonly createdAt: string
  /** ISO-8601 instant the record was last written. */
  readonly updatedAt: string
}

/**
 * One MCP server the settings page saves or tests. `env` holds the secret
 * values a `stdio` server needs and `headers` those a `streamable-http` server
 * needs; both reach the credential seam and are never returned by a read.
 */
export interface FaberLoomMcpServerInput {
  /** Local namespace for the server's tool names; `[A-Za-z0-9_-]{1,32}`. */
  readonly name: string
  /** Transport the server is reached through. */
  readonly transport: FaberLoomMcpTransportKind
  /** Executable a `stdio` server spawns; required for that transport. */
  readonly command?: string
  /** Arguments passed directly to the executable, without shell interpolation. */
  readonly args?: readonly string[]
  /** Working directory for the `stdio` child process; empty means the process default. */
  readonly cwd?: string
  /** Absolute HTTP(S) endpoint a `streamable-http` server is reached at; required for that transport. */
  readonly url?: string
  /** Environment-variable secret values, for a `stdio` server. */
  readonly env?: Readonly<Record<string, string>>
  /** Request-header secret values, for a `streamable-http` server. */
  readonly headers?: Readonly<Record<string, string>>
  /** Whether the server mounts after save; omitted preserves the saved state, and a new server defaults to enabled. */
  readonly enabled?: boolean
}

/** Why testing a candidate MCP server could not establish that it works. */
export type FaberLoomMcpProbeFailure = 'unreachable' | 'bad-credential' | 'protocol'

/** One tool a successful probe registered: its model-facing name and the server's description. */
export interface FaberLoomMcpProbeTool {
  /** Model-facing name, `mcp__<serverName>__<rawName>`. */
  readonly name: string
  /** The server's own description of the tool. */
  readonly description: string
}

/** The verdict of one candidate test: the tools it registered, or a named failure with its redacted detail. */
export type FaberLoomMcpProbeResult =
  | { readonly ok: true; readonly tools: readonly string[]; readonly toolInfo?: readonly FaberLoomMcpProbeTool[] }
  | { readonly ok: false; readonly failure: FaberLoomMcpProbeFailure; readonly detail: string }

/** SICOP's product MCP server as the local UI reports it, independent of the model provider. */
export interface FaberLoomSicopStatus {
  /** Endpoint this process would probe, or empty when SICOP is not mounted. */
  readonly url: string
  /** Whether a URL is resolved; configured is not the same as available. */
  readonly configured: boolean
  /** Whether an explicit probe reached the server and listed its tools. */
  readonly reachable: boolean
  /** Tools the probe registered, empty until a successful probe. */
  readonly tools: readonly string[]
  /** Named probe failure, or null when never probed or healthy. */
  readonly failure: FaberLoomMcpProbeFailure | null
  /** Redacted detail of the failure, or null. */
  readonly detail: string | null
}

/** A space's conversation area as the Spaces panel reads it. */
export interface FaberLoomSpaceWorkspace {
  /** Whether a workspace is already registered for the space's workdir. */
  readonly registered: boolean
  /** Workspace id, when registered (used to start sessions in it). */
  readonly workspaceId: string | null
  /** Workspace display title, when registered. */
  readonly title: string | null
  /** Live sessions currently grouped under the workspace. */
  readonly sessions: number
}

/** Input for one new board revision prepared for review. */
export interface BoardRevisionInput {
  /** What was prepared, in one paragraph. */
  readonly summary: string
  /** Evidence references backing the summary (at least one). */
  readonly evidence: readonly string[]
}

/** The owner's MWT.ONE access as the Connections panel presents it. */
export interface FaberLoomMwtStatus {
  /** The authenticated identity. */
  readonly ownerId: string
  /** The console role. */
  readonly role: string
  /** The active company id, or null when the user has none or several. */
  readonly companyId: string | null
  /** Every company the user belongs to; the chat can query any of them. */
  readonly companyIds: readonly string[]
  /** Every company with its resolved display name (null when unknown). */
  readonly companies: readonly { readonly id: string; readonly name: string | null }[]
  /** External MCP servers connected for this identity, with their tools. */
  readonly servers: readonly FaberLoomMcpClientStatus[]
}

/** One company a console sign-in mounted, as the panel lists it. */
export interface FaberLoomMwtCompany {
  /** Console company key used in the MCP server name. */
  readonly key: string
  /** Company display name. */
  readonly name: string
}

/** Result of one MWT.ONE sign-in and device-token onboarding. */
export interface FaberLoomMwtConnectResult {
  /** Console account email. */
  readonly email: string
  /** Companies whose MCP servers were saved. */
  readonly companies: readonly FaberLoomMwtCompany[]
}

/** One versioned teaching as the panels read it. */
export interface FaberLoomTeachingRow {
  /** Stable teaching id shared by every version. */
  readonly id: string
  /** Application scope. */
  readonly scope: string
  /** Owning space id, or null. */
  readonly spaceId: string | null
  /** Owning agent id, or null. */
  readonly agentId: string | null
  /** Owning skill, or null. */
  readonly skill: string | null
  /** Task label it applies to, or null. */
  readonly task: string | null
  /** The teaching text. */
  readonly text: string
  /** Where it came from. */
  readonly source: string
  /** Who stated it. */
  readonly author: string
  /** Lifecycle status. */
  readonly status: string
  /** Monotonic version. */
  readonly version: number
  /** References where it was recovered and used. */
  readonly uses: readonly string[]
  /** ISO-8601 instant of the last durable mutation. */
  readonly updatedAt: string
}

/** Contextual performance the panel shows as evidence. */
export interface FaberLoomPerformanceRow {
  /** Total recorded outcomes. */
  readonly uses: number
  /** Approved outcomes. */
  readonly approved: number
  /** Corrected outcomes. */
  readonly corrected: number
  /** Corrections caused by an agent error. */
  readonly agentFailures: number
  /** Corrections by cause. */
  readonly correctionsByCause: Readonly<Record<string, number>>
  /** Corrected over uses, or null when there is no sample. */
  readonly correctionRate: number | null
}

/** One spend group of the cost panel. */
export interface FaberLoomCostRow {
  /** Display key: model id, agent id, or task label. */
  readonly key: string
  /** Known spend accumulated in the group. */
  readonly cost: number
  /** Selection records in the group. */
  readonly records: number
  /** True when some record in the group carried no cost. */
  readonly partial: boolean
}

/** Per-user spend summary the cost panel shows. */
export interface FaberLoomCostSummary {
  /** Shared currency, or null when mixed or unknown. */
  readonly currency: string | null
  /** Known spend over every considered selection. */
  readonly total: number
  /** Selection records considered. */
  readonly records: number
  /** True when some considered record carried no cost. */
  readonly partial: boolean
  /** ISO-8601 instant of the oldest considered selection. */
  readonly since: string | null
  /** ISO-8601 instant the summary was computed. */
  readonly at: string
  /** Spend grouped by effective model. */
  readonly byModel: readonly FaberLoomCostRow[]
  /** Spend grouped by agent. */
  readonly byAgent: readonly FaberLoomCostRow[]
  /** Spend grouped by task. */
  readonly byTask: readonly FaberLoomCostRow[]
}

/** One autonomy grant as the panels read it. */
export interface FaberLoomGrantRow {
  /** Stable grant id. */
  readonly id: string
  /** The action it authorizes. */
  readonly action: string
  /** Agent it is scoped to, or null for any agent. */
  readonly agentId: string | null
  /** Context it is scoped to, or null for any context. */
  readonly context: string | null
  /** Optional note. */
  readonly note: string | null
  /** ISO-8601 expiry, or null for no expiry. */
  readonly expiresAt: string | null
  /** Whether it was revoked. */
  readonly revoked: boolean
}

/** One autonomy unit of a Space, as the tablero reads it. */
export interface FaberLoomAutonomyRow {
  /** Unit storage id. */
  readonly id: string
  /** Catalog agent the unit delegates to. */
  readonly agentId: string
  /** Action type the unit runs. */
  readonly actionType: string
  /** Routine the unit measures, or null. */
  readonly routineId: string | null
  /** Exact routine version, or null. */
  readonly routineVersion: number | null
  /** Current level (`SHADOW`, `SUPERVISADO`, `DELEGADO`). */
  readonly level: string
  /** Whether an automatic suspension is in force. */
  readonly suspended: boolean
  /** Why it was suspended, when it is. */
  readonly suspensionCause: string | null
  /** Real runs the unit measured in its window, or null when the report failed. */
  readonly realRuns: number | null
  /** Approved without intervention. */
  readonly approvedWithoutIntervention: number | null
  /** Approved-without-intervention share, or null without runs or on failure. */
  readonly approvalShare: number | null
  /** Technical failures, excluded from the denominator. */
  readonly technicalFailures: number | null
  /** Outcomes the source read, with duplicates and window. */
  readonly coverage: {
    readonly source: string
    readonly read: number
    readonly duplicates: number
    readonly complete: boolean
  } | null
  /** Period the numbers cover, or null. */
  readonly period: { readonly from: string; readonly until: string; readonly label?: string | null } | null
}

/** One certainty record as the case panel reads it (F2.3 / A19). */
export interface FaberLoomCertaintyRow {
  /** Proposal the estimate belongs to. */
  readonly proposalId: string
  /** Published percentage, or null while the cohort is grey. */
  readonly percent: number | null
  /** Percentage before calibration. */
  readonly basePercent: number | null
  /** `grey` or `measured`. */
  readonly tone: 'grey' | 'measured'
  /** Decisions the cohort had. */
  readonly decisions: number
  /** Formula version. */
  readonly version: string
  /** Reasons the system read. */
  readonly reasons: string
  /** Factors, in display order. */
  readonly factors: readonly {
    readonly key: string
    readonly value: number
    readonly weight: number
    readonly explanation: string
  }[]
  /** Human adjustment, kept apart from the estimate. */
  readonly adjustment: {
    readonly value: number
    readonly reason: string | null
    readonly by: string
    readonly at: string
  } | null
}

/** What one usage report states (F1.12 / A16). */
export interface FaberLoomAutonomyUsageRow {
  /** `measured`, `partial` or `unavailable`. */
  readonly availability: 'measured' | 'partial' | 'unavailable'
  /** Entries considered. */
  readonly entries: number
  /** Entries that carried a cost. */
  readonly measured: number
  /** Entries that carried none. */
  readonly missing: number
  /** Known cost, or null. */
  readonly cost: number | null
  /** Currency, or null. */
  readonly currency: string | null
  /** Configured limit, or null when none is configured. */
  readonly limit: { readonly amount: number; readonly currency: string } | null
  /** Space the report covers. */
  readonly spaceId: string | null
  /** Routine the report covers. */
  readonly routineId: string | null
  /** Version the report covers. */
  readonly routineVersion: number | null
  /** One group per routine and version. */
  readonly groups: readonly {
    readonly key: string
    readonly cost: number | null
    readonly entries: number
    readonly partial: boolean
  }[]
}

/** What an autonomy suspension did to the unit and the agent permission (F1.8). */
export interface FaberLoomAutonomySuspensionResult {
  /** Level the unit holds after the command. */
  readonly level: string
  /** Whether a suspension is in force. */
  readonly suspended: boolean
  /** Cause of the suspension, or null. */
  readonly cause: string | null
  /** Routines the lower permission paused. */
  readonly pausedRoutines: number
}

/** What one correction request recorded (CA-34). */
export interface FaberLoomCorrectionRequestResult {
  /** Whether the request was stored. */
  readonly recorded: boolean
  /** Stable request id. */
  readonly id: string
}

/** One execution as the panels render it. */
export interface FaberLoomExecutionRow {
  /** Execution id. */
  readonly id: string
  /** Routine that produced it. */
  readonly routineId: string
  /** Routine name the case belongs to, or the id when it was removed. */
  readonly routineName: string
  /** Routine version the execution started with. */
  readonly routineVersion: number
  /** True when this is an inert shadow observation, never a counted run. */
  readonly shadow?: boolean
  /** Current status token. */
  readonly status: string
  /** Wait pattern the execution is blocked on, or null. */
  readonly waitingFor: string | null
  /** When the wait stops being reasonable, or null when it has no deadline. */
  readonly deadlineAt: string | null
  /** Stable reason code, or null. */
  readonly reason: string | null
  /** Steps already done. */
  readonly doneSteps: number
  /** Steps in the running version. */
  readonly totalSteps: number
  /** Per-step status, in the order the routine declares them. */
  readonly steps: readonly {
    readonly id: string
    readonly status: string
    readonly text: string | null
    readonly reason: string | null
    /** Whether the step records a business effect. */
    readonly effect: boolean
  }[]
  /** Evidence entries gathered. */
  readonly evidenceCount: number
  /** The event that started or resumed the case, or null. */
  readonly event: { readonly key: string; readonly type: string; readonly subject: string | null } | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** Last durable update, ISO-8601. */
  readonly updatedAt: string
}

/** One skill available to the owner. */
export interface FaberLoomSkillRow {
  /** Skill name (its directory), unique within the role catalog and the owner's uploads. */
  readonly name: string
  /** Description from the skill frontmatter. */
  readonly description: string
  /** Module the skill belongs to, when the frontmatter declares one. */
  readonly module: string | null
  /** Action the skill covers, when the frontmatter declares one. */
  readonly action: string | null
  /**
   * Where the skill came from: the role catalog, the deployment's shared catalog,
   * the deployment-wide Admin/CEO edition, the owner's own uploads, or another user.
   */
  readonly origin: 'role' | 'owner' | 'shared' | 'global' | 'incoming'
  /** Ids of the agents that already list this skill. */
  readonly assignedTo: readonly string[]
  /** Names of the agents that already list this skill, in the same order as `assignedTo`. */
  readonly assignedNames: readonly string[]
  /** Whether this owner skill is an edited copy that replaces a role or shared skill of the same name. */
  readonly replacesCatalog: boolean
  /** Whether saving this skill writes the deployment-wide edition every user loads (an Admin/CEO editing a catalogue skill). */
  readonly editsGlobally: boolean
  /** Publisher email when another user shared this skill; absent for a local one. */
  readonly sharedBy?: string
}

/** Where an installed skill lands: a project root under the session workspace, or the deployment's global skills root. */
export type FaberLoomSkillInstallDestination = 'workspace' | 'global'

/** Why one install attempt changed nothing. */
export type FaberLoomSkillInstallRefusal =
  | 'read-only'
  | 'no-workspace'
  | 'source-missing'
  | 'outside-workspace'
  | 'not-a-skill'
  | 'name-missing'
  | 'name-illegal'

/** Why one candidate skill was refused or skipped. */
export type FaberLoomSkillCandidateReason = 'name-missing' | 'name-illegal' | 'exists' | 'agent-invalid'

/** The outcome of one candidate skill in an install call. */
export interface FaberLoomSkillInstallOutcome {
  /** Skill name (the front matter name when legal, otherwise the source directory). */
  readonly name: string
  /** What the call did with this candidate. */
  readonly status: 'installed' | 'replaced' | 'skipped' | 'refused'
  /** Why nothing changed, for a skipped or refused candidate. */
  readonly reason?: FaberLoomSkillCandidateReason
}

/** The result of one install call: the resolved destination root and one outcome per candidate. */
export interface FaberLoomSkillInstallReport {
  /** The destination the call targeted. */
  readonly destination: FaberLoomSkillInstallDestination
  /** Resolved skills root the call wrote into; empty when the call was refused before a root existed. */
  readonly root: string
  /** Why the whole call changed nothing; absent when it ran. */
  readonly refused?: FaberLoomSkillInstallRefusal
  /** One entry per installed, replaced, skipped, or refused candidate, in source order. */
  readonly outcomes: readonly FaberLoomSkillInstallOutcome[]
}

/** The two roots an install may target, resolved for the control that chooses between them. */
export interface FaberLoomSkillInstallTargets {
  /** Workspace skills root, or null when the call has no workspace. */
  readonly workspace: string | null
  /** Global skills root (`$DSH_HOME/skills`). */
  readonly global: string
}


/** One skill this owner installed from a folder. */
export interface FaberLoomSkillInstallRow {
  /** Skill name (its directory under the destination root). */
  readonly name: string
  /** Folder the skill was installed from. */
  readonly sourcePath: string
  /** Which root holds the install. */
  readonly destination: FaberLoomSkillInstallDestination
  /** Skills root the install landed in. */
  readonly destinationRoot: string
  /** ISO-8601 install instant. */
  readonly installedAt: string
}

/** One kind of part a harness carries; each kind lands in a root the product reads. */
export type FaberLoomHarnessPartKind = 'skills' | 'agents' | 'rules' | 'commands' | 'scripts' | 'hooks' | 'mcp-configs'

/** What one harness install did with one part. */
export type FaberLoomHarnessPartStatus = 'installed' | 'replaced' | 'skipped'

/** Why a source the operator named is not an installable harness. */
export type FaberLoomHarnessRefusal = 'read-only' | 'source-missing' | 'not-a-harness' | 'archive-unreadable'

/** One part's result within a harness install. */
export interface FaberLoomHarnessPartOutcome {
  /** Which part the outcome is about. */
  readonly kind: FaberLoomHarnessPartKind
  /** What the install did with it. */
  readonly status: FaberLoomHarnessPartStatus
  /** Pieces written, or always-on rules and groups for the `rules` part. */
  readonly count: number
  /** Absolute destination the part landed in. */
  readonly target: string
}

/** Result of one harness install. */
export interface FaberLoomHarnessReport {
  /** Summarised outcome across every part. */
  readonly status: 'installed' | 'already-installed' | 'skipped' | 'refused'
  /** The folder or archive the call inspected. */
  readonly source: string
  /** Harness root the parts were read from; the extraction directory for an archive. */
  readonly root: string
  /** Why the whole call changed nothing; absent when it ran. */
  readonly refused?: FaberLoomHarnessRefusal
  /** One result per part the source carried. */
  readonly parts: readonly FaberLoomHarnessPartOutcome[]
  /** One result per skill or agent candidate, refusals included. */
  readonly outcomes: readonly FaberLoomSkillInstallOutcome[]
}

/** One agent with its full editable configuration. */
export interface FaberLoomAgentDetail {
  /** Agent id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Responsibility statement; the agent's base instruction. */
  readonly responsibility: string
  /** Assigned skill names. */
  readonly skills: readonly string[]
  /** Executable tools the agent may run. */
  readonly tools: readonly string[]
  /** Whether the agent is active in the catalog. */
  readonly active: boolean
  /** Owning space id, or null. */
  readonly spaceId: string | null
  /** Primary model id from the agent policy, or null when unset. */
  readonly primaryModelId: string | null
  /** Whether the agent must use only its primary model. */
  readonly exclusive: boolean
  /** Ordered fallbacks used when the provider is unavailable. */
  readonly fallbacks: readonly string[]
  /** Authorized escalation, or null when none is configured. */
  readonly escalation: AgentEscalationInput | null
  /** Shared execution budget, or null when none is configured. */
  readonly budget: AgentBudgetInput | null
  /** Model provider id, or null when unset. */
  readonly provider: string | null
  /** Model id within the provider, or null when unset. */
  readonly model: string | null
  /** Whether a provider API key is stored; the key itself is never returned. */
  readonly hasApiKey: boolean
  /** Last four characters of the stored key, so the owner can recognize it; absent when none. */
  readonly apiKeyTail?: string
  /** Whether the agent may browse the open web; otherwise only MWT.ONE MCP. */
  readonly webAccess: boolean
  /** Whether the agent may query the MWT.ONE MCP server. */
  readonly mwtMcp: boolean
  /** Whether the agent may query the SICOP MCP server. */
  readonly sicopMcp: boolean
  /** Mail connection ids the agent may use. */
  readonly mailConnectionIds: readonly string[]
  /** Agent ids this agent may communicate with. */
  readonly subagentIds: readonly string[]
}

/** One model of the agent model pool, as the panel reads it. */
/** One provider with the models the harness currently mounts for it. */
export interface FaberLoomProviderModels {
  /** Provider id, as the agent's `provider` field stores it. */
  readonly id: string
  /** Provider model ids currently offered. */
  readonly models: readonly string[]
  /** Display names and context windows, when the provider reports them. */
  readonly entries?: readonly {
    readonly id: string
    readonly name: string
    readonly contextWindow: number | null
    /** Selectable reasoning levels the exact route exposes, when any. */
    readonly reasoning?: {
      readonly efforts: readonly { readonly id: string; readonly name: string }[]
      readonly defaultEffort: string | null
    }
  }[]
}

/** The live provider/model catalog the panels offer when configuring an agent. */
export interface FaberLoomModelCatalog {
  /** One entry per mounted provider. */
  readonly providers: readonly FaberLoomProviderModels[]
}

/** One row of the live provider/model catalog, as the model panels render it. */
export interface FaberLoomModelRow {
  /** Pool id used by every policy field. */
  readonly id: string
  /** Provider name. */
  readonly provider: string
  /** Provider model id. */
  readonly model: string
  /** Verified capability tags. */
  readonly capabilities: readonly string[]
  /** Context window in tokens, or null when unknown. */
  readonly contextWindow: number | null
  /** Maximum output tokens, or null when unknown. */
  readonly maxOutput: number | null
  /** Input price per million tokens, or null when no rate is known. */
  readonly inputPerMillion: number | null
  /** Output price per million tokens, or null when no rate is known. */
  readonly outputPerMillion: number | null
  /** Currency of the rates, or null. */
  readonly currency: string | null
  /** Whether the provider is currently reachable. */
  readonly available: boolean
}

/** One ranked model recommendation the panel renders. */
export interface FaberLoomModelCandidate {
  /** Candidate model id. */
  readonly modelId: string
  /** Estimated cost per useful result, or null when it cannot be estimated. */
  readonly estimatedCost: number | null
  /** Evidence uses behind the estimate. */
  readonly uses: number
  /** Whether the model has no evidence for this task yet. */
  readonly provisional: boolean
  /** Why the candidate is suggested or limited. */
  readonly reasons: readonly string[]
}

/** What the recommender answered for one agent. */
export interface FaberLoomModelRecommendation {
  /** Recommended model id, or null when nothing is admissible. */
  readonly recommended: string | null
  /** Ordered alternatives after the recommendation. */
  readonly alternatives: readonly FaberLoomModelCandidate[]
  /** Uncertainty statements (missing rates, no evidence). */
  readonly uncertainty: readonly string[]
}

/** Editable escalation policy; absent fields stay unchanged. */
export interface AgentEscalationInput {
  /** Authorized escalation model ids. */
  readonly authorized: readonly string[]
  /** Conditions that justify escalating. */
  readonly conditions: readonly string[]
  /** Whether escalation proceeds automatically or asks first. */
  readonly mode: string
}

/** Editable budget policy; absent fields stay unchanged. */
export interface AgentBudgetInput {
  /** Maximum estimated cost per execution. */
  readonly perExecution: number
  /** Currency of the budget. */
  readonly currency: string
  /** Maximum provider attempts, including fallbacks. */
  readonly maxAttempts: number
  /** Maximum escalations within one execution. */
  readonly maxEscalations: number
}

/** Editable agent fields; an absent field stays unchanged. */
export interface AgentSaveInput {
  /** New display name. */
  readonly name?: string
  /** New responsibility statement. */
  readonly responsibility?: string
  /** Replacement skill list. */
  readonly skills?: readonly string[]
  /** New primary model id, or null to clear it. */
  readonly primaryModelId?: string | null
  /** New exclusivity flag. */
  readonly exclusive?: boolean
  /** Replacement ordered fallbacks. */
  readonly fallbacks?: readonly string[]
  /** Replacement escalation policy, or null to clear it. */
  readonly escalation?: AgentEscalationInput | null
  /** Replacement budget policy, or null to clear it. */
  readonly budget?: AgentBudgetInput | null
  /** New provider, or null to clear it. */
  readonly provider?: string | null
  /** New model id, or null to clear it. */
  readonly model?: string | null
  /** New provider API key; an empty string clears it. */
  readonly apiKey?: string
  /** New web-access switch. */
  readonly webAccess?: boolean
  /** New MWT.ONE MCP access switch. */
  readonly mwtMcp?: boolean
  /** New SICOP MCP access switch. */
  readonly sicopMcp?: boolean
  /** Replacement mail-connection id list. */
  readonly mailConnectionIds?: readonly string[]
  /** Replacement communicating-agent id list. */
  readonly subagentIds?: readonly string[]
}

/** One read of the signed-in owner's workspace. */export interface FaberLoomOverview {
  /** Identity that owns this read; the Mesa uses it for «Lo mío». */
  readonly ownerId?: string
  /** Spaces the owner may read. */
  readonly spaces: readonly FaberLoomSpaceRow[]
  /** The agent catalog. */
  readonly agents: readonly FaberLoomAgentRow[]
  /** The owner's board items. */
  readonly board: readonly FaberLoomBoardRow[]
  /**
   * False when an item could not be scored, so it waits after the scored ones.
   * Absent when the read predates the declaration.
   */
  readonly orderComplete?: boolean
  /** Ids of the unscored items, in queue order; absent when the read predates it. */
  readonly unscored?: readonly string[]
  /**
   * Why the Mesa could not be read, or null. A failed remote board leaves the
   * rest of the overview intact: `board` is empty and this names the failure so
   * the panel asks for a new session instead of showing a dead screen.
   */
  readonly boardError: string | null
  /** The owner's routines. */
  readonly routines: readonly FaberLoomRoutineRow[]
  /** The owner's rows on the agent-memory server; empty when it is unreachable. */
  readonly memory: readonly FaberLoomMemoryRow[]
  /** Whether this identity may run the panel writes; read-only identities cannot. Spaces stay writable: the owner manages its own. */
  readonly canWrite: boolean
}

/** One product backup row as the panel reads it. */
export interface FaberLoomBackupRow {
  /** Stable backup id. */
  readonly id: string
  /** Capture instant, ISO-8601. */
  readonly createdAt: string
  /** Optional operator note. */
  readonly note: string | null
  /** Number of product domains captured. */
  readonly domains: number
  /** Total records across every captured table. */
  readonly records: number
  /** Integrity digest of the captured payload. */
  readonly digest: string
}

/** Integrity verdict the panel shows for one backup. */
export interface FaberLoomBackupVerify {
  /** Whether every table and the overall digest matched. */
  readonly ok: boolean
  /** Number of tables checked. */
  readonly tables: number
  /** Number of tables that did not match. */
  readonly badTables: number
}

/** Restore result the panel shows for one backup. */
export interface FaberLoomBackupRestore {
  /** True when nothing was written. */
  readonly dryRun: boolean
  /** Number of tables written or counted. */
  readonly tables: number
  /** Total records written or counted. */
  readonly written: number
  /** Number of domains the process did not have open. */
  readonly skipped: number
}

/** One suggested agent in a work proposal. */
export interface FaberLoomProposalAgent {
  /** Agent id. */
  readonly id: string
  /** Agent display name. */
  readonly name: string
}

/** An editable proposal built from a fresh conversation. */
export interface FaberLoomWorkProposal {
  /** Title derived from the first line of the request. */
  readonly title: string
  /** Space the work would belong to, or null for the personal scope. */
  readonly spaceId: string | null
  /** Catalog agents that could take the work. */
  readonly suggestedAgents: readonly FaberLoomProposalAgent[]
  /** Suggested step outline the user may accept or change. */
  readonly suggestedSteps: readonly string[]
  /** Doors the proposal depends on that are still blocked, with the reason; the panel shows them instead of hiding them. */
  readonly blocked: readonly { readonly id: string; readonly reason: string }[]
}

/** Audience and material preview before linking private work to a space (F41). */
export interface FaberLoomLinkPreview {
  /** Identities that would gain visibility of the linked material. */
  readonly newlyVisibleTo: readonly string[]
  /** Context keys the space would contribute to the linked material. */
  readonly sharedContextKeys: readonly string[]
}

/** One work flow row the Workflows panel lists. */
export interface FaberLoomWorkflowRow {
  /** Work flow id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** Lifecycle status. */
  readonly status: string
  /** Monotonic version. */
  readonly version: number
  /** Node count. */
  readonly nodes: number
  /** Edge count. */
  readonly edges: number
  /** Compiled routine id, or null until activated. */
  readonly routineId: string | null
  /** Space the flow belongs to, or null for the personal scope. */
  readonly spaceId: string | null
  /** `shared` or `private`; a private flow stays to its owner. */
  readonly visibility?: string
  /** True when another member shared the flow; it is read-only here. */
  readonly shared?: boolean
  /** True when the actor holds the module permission to remove this shared item. */
  readonly canDelete?: boolean
  /** True when the actor holds the module permission to edit this shared item. */
  readonly canEdit?: boolean
  /** Cloud or local execution, computed from the graph. */
  readonly cloud?: FaberLoomCloudProfile
}

/** A JSON value a Remote boundary may carry. */
export type FaberLoomJsonValue =
  | string
  | number
  | boolean
  | null
  | readonly FaberLoomJsonValue[]
  | { readonly [key: string]: FaberLoomJsonValue }

/** One node in a work flow detail. */
export interface FaberLoomWorkflowNodeRow {
  /** Node id. */
  readonly id: string
  /** Node kind. */
  readonly kind: string
  /** Display title. */
  readonly title: string
  /** Canvas x. */
  readonly x: number
  /** Canvas y. */
  readonly y: number
  /** Kind-specific configuration. */
  readonly config: Readonly<Record<string, FaberLoomJsonValue>>
}

/** One edge in a work flow detail. */
export interface FaberLoomWorkflowEdgeRow {
  /** Edge id. */
  readonly id: string
  /** Source node id. */
  readonly from: string
  /** Target node id. */
  readonly to: string
  /** Branch condition, or null. */
  readonly condition: string | null
}

/** One work flow with its graph and validation verdict. */
export interface FaberLoomWorkflowDetail extends FaberLoomWorkflowRow {
  /** Whether the graph validates. */
  readonly valid: boolean
  /** Validation problems. */
  readonly problems: readonly string[]
  /** Concurrency cap, or null when unlimited. */
  readonly maxConcurrency: number | null
  /** Graph nodes. */
  readonly nodesList: readonly FaberLoomWorkflowNodeRow[]
  /** Graph edges. */
  readonly edgesList: readonly FaberLoomWorkflowEdgeRow[]
}

/** One execution of a work flow, as the run history shows it. */
export interface FaberLoomWorkflowRunRow {
  /** Execution id. */
  readonly id: string
  /** Execution status. */
  readonly status: string
  /** Routine version the run started with. */
  readonly routineVersion: number
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 last mutation instant. */
  readonly updatedAt: string
}

/** A read-only export of one work flow. */
export interface FaberLoomWorkflowExport {
  /** Export format: `archify` or `json`. */
  readonly format: string
  /** Export body: standalone HTML for archify, JSON for json. */
  readonly content: string
}

/** One share grant on a Space or Work Flow, as the Compartir panel renders it. */export interface FaberLoomShareGrantRow {
  /** Grant id. */
  readonly id: string
  /** Resource family. */
  readonly resourceKind: string
  /** Resource id. */
  readonly resourceId: string
  /** Resource display name. */
  readonly resourceName: string
  /** Email of the identity that granted access. */
  readonly ownerId: string
  /** Email the grant is offered to. */
  readonly granteeEmail: string
  /** Granted permissions. */
  readonly permissions: readonly string[]
  /** Granted permissions as one comma-separated label, for the table cell. */
  readonly permissionLabel: string
  /** Grant lifecycle. */
  readonly status: string
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 acceptance instant, or null while pending. */
  readonly acceptedAt: string | null
}

/**
 * One built-in Work Flow template the gallery lists.
 */
export interface FaberLoomWorkflowTemplateRow {
  /** Template id. */
  readonly id: string
  /** Display name. */
  readonly name: string
  /** One-sentence description. */
  readonly description: string
  /** Node count. */
  readonly nodes: number
  /** Edge count. */
  readonly edges: number
}

/**
 * One routine's liveness as the Ejecución panel renders it. The view drops the
 * `waiting` count the dispatcher reports; the panel shows failures and review.
 */
export interface FaberLoomHealthRow {
  /** Routine id. */
  readonly routineId: string
  /** Display name. */
  readonly name: string
  /** Lifecycle status. */
  readonly status: string
  /** Status of the most recent execution, or null. */
  readonly lastStatus: string | null
  /** ISO-8601 instant of the most recent execution, or null. */
  readonly lastAt: string | null
  /** Executions recorded. */
  readonly runs: number
  /** Executions that ended failed. */
  readonly failures: number
  /** Executions awaiting a person. */
  readonly needsReview: number
  /** Handler retries made. */
  readonly retries: number
  /** Earliest wait deadline, or null. */
  readonly deadlineAt: string | null
}

/** The dispatcher's aggregate liveness, as the panel reads it. */
export interface FaberLoomHealth {
  /** Owner the dispatcher drives. */
  readonly ownerId: string
  /** One row per routine. */
  readonly routines: readonly FaberLoomHealthRow[]
  /** Aggregate counters. */
  readonly totals: {
    /** Executions recorded. */
    readonly runs: number
    /** Executions that ended failed. */
    readonly failures: number
    /** Executions awaiting a person. */
    readonly needsReview: number
    /** Handler retries made. */
    readonly retries: number
    /** Executions dead-lettered to the board. */
    readonly deadLettered: number
    /** Owner alerts sent. */
    readonly alerts: number
  }
}

/** One context entry as the Contexto panel renders it. */
export interface FaberLoomContextRow {
  /** Entry id. */
  readonly id: string
  /** Space the entry belongs to, or null for the personal scope. */
  readonly spaceId: string | null
  /** Display title. */
  readonly title: string
  /** Context body. */
  readonly body: string
  /** Monotonic version. */
  readonly version: number
  /** `local`, `pending`, or `shared`. */
  readonly visibility: string
  /** Who wrote it. */
  readonly authorId: string
  /** Space owner the entry indexes to. */
  readonly ownerId: string
  /** ISO-8601 last-change instant. */
  readonly updatedAt: string
  /** True when another member shared the entry; it is read-only here. */
  readonly shared?: boolean
  /** True when the actor holds the module permission to remove this shared item. */
  readonly canDelete?: boolean
}

/** One stored context version as the panel renders it. */
export interface FaberLoomContextVersionRow {
  /** Version number. */
  readonly version: number
  /** Title at that version. */
  readonly title: string
  /** Body at that version. */
  readonly body: string
  /** Who wrote that version. */
  readonly authorId: string
  /** ISO-8601 instant that version was written. */
  readonly createdAt: string
}

/** One exported context record as the panel downloads it. */
export interface FaberLoomContextExportRow {
  /** Suggested file name. */
  readonly filename: string
  /** Export body: JSON or Markdown. */
  readonly content: string
  /** Number of entries exported. */
  readonly entries: number
}

/** One stored work flow version as the panel renders it. */
export interface FaberLoomWorkflowVersionRow {
  /** Version number. */
  readonly version: number
  /** Display name at that version. */
  readonly name: string
  /** Node count. */
  readonly nodes: number
  /** Edge count. */
  readonly edges: number
  /** ISO-8601 instant that version was written. */
  readonly createdAt: string
}

/** One Session a Space shares, as the Espacios panel lists it. */
export interface FaberLoomSharedSessionRow {
  /** Session id on its author's host. */
  readonly sessionId: string
  /** Email of the member whose host holds the Session. */
  readonly ownerId: string
  /** Space the Session is shared in. */
  readonly spaceId: string
  /** Display title. */
  readonly title: string
  /** Workspace the Session ran in, when known. */
  readonly workspaceId: string | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 last-change instant. */
  readonly updatedAt: string
  /** Committed event count. */
  readonly messageCount: number
  /** `owner` for a local capture, `console` for an imported row. */
  readonly origin: string
}

/** One shared Session with its portable content. */
export interface FaberLoomSharedSessionContentRow extends FaberLoomSharedSessionRow {
  /** Portable snapshot JSON the read-only viewer renders. */
  readonly content: string
}

/** One local Session the panel asks the host to capture into its Space. */
export interface FaberLoomSharedSessionRef {
  /** Session id. */
  readonly id: string
  /** Display title the panel already holds. */
  readonly title: string
}

/** One node in a work flow's proposed/base graph, as the approval diff reads it. */
export interface FaberLoomWorkflowGraphNode {
  /** Node id. */
  readonly id: string
  /** Node title. */
  readonly title: string
  /** Node kind. */
  readonly kind: string
}

/** One edge in a work flow's proposed/base graph. */
export interface FaberLoomWorkflowGraphEdge {
  /** Edge id. */
  readonly id: string
  /** Source node id. */
  readonly from: string
  /** Target node id. */
  readonly to: string
}

/** The node/edge view of one work flow graph for the approval diff. */
export interface FaberLoomWorkflowGraph {
  /** Nodes in stored order. */
  readonly nodes: readonly FaberLoomWorkflowGraphNode[]
  /** Edges in stored order. */
  readonly edges: readonly FaberLoomWorkflowGraphEdge[]
}

/** One staged work flow revision as the Aprobaciones panel renders it. */
export interface FaberLoomWorkflowPendingRow {
  /** Work flow the proposal targets. */
  readonly workflowId: string
  /** Owner who decides. */
  readonly ownerId: string
  /** Member who proposed the change. */
  readonly proposerId: string
  /** Proposed display name. */
  readonly name: string
  /** Version the proposal was based on. */
  readonly baseVersion: number
  /** ISO-8601 instant the proposal was staged. */
  readonly createdAt: string
  /** The live graph the proposal is compared against. */
  readonly base: FaberLoomWorkflowGraph
  /** The proposed graph. */
  readonly proposed: FaberLoomWorkflowGraph
}

/** One durable consultation a caller session holds with a Space agent, as the view reports it. */
export interface FaberLoomConsultationRow {
  /** The Space the consulted agent leads. */
  readonly spaceId: string
  /** The caller session that started the consultation. */
  readonly callerSessionId: string
  /** The durable child session answering the consultation. */
  readonly childSessionId: string
  /** Display label recorded at start. */
  readonly label: string
  /** ISO-8601 last-change instant. */
  readonly updatedAt: string
}

/** One assignment rule as the panel reads it (O5-02C). */
export interface FaberLoomAssignmentRuleRow {
  /** Rule id. */
  readonly id: string
  /** Exact criterion. */
  readonly criterion: { readonly field: string; readonly operator: string; readonly value: string }
  /** Space and agent the rule assigns. */
  readonly target: { readonly spaceId: string | null; readonly agentId: string | null }
  /** Who wrote it and from where. */
  readonly origin: { readonly kind: string; readonly by: string; readonly at: string; readonly itemId: string | null }
  /** Monotonic version. */
  readonly version: number
  /** When it was revoked, or null while active. */
  readonly revokedAt: string | null
}

/** The decision the rules give for one board item. */
export interface FaberLoomAssignmentView {
  /** none, assigned or conflict. */
  readonly status: 'none' | 'assigned' | 'conflict'
  /** Agreed target, or null when nothing matched or the rules conflict. */
  readonly target: { readonly spaceId: string | null; readonly agentId: string | null } | null
  /** Matching rules with the origin the label shows. */
  readonly matches: readonly {
    readonly ruleId: string
    readonly version: number
    readonly target: { readonly spaceId: string | null; readonly agentId: string | null }
    readonly origin: FaberLoomAssignmentRuleRow['origin'] | null
  }[]
  /** Distinct targets offered by conflicting rules. */
  readonly conflicts: readonly { readonly spaceId: string | null; readonly agentId: string | null }[]
}

/** One of the three ways a task enters the Mesa (O5-04). */
export interface FaberLoomTaskEntryInput {
  /** Where the task comes from: a mail, a board item, a notice, or from zero. */
  readonly kind: 'email' | 'item' | 'notice' | 'scratch'
  /** Task title. */
  readonly title: string
  /** Source reference: account+uid, item id, notice id, or a scratch client id. */
  readonly ref?: string
  /** Space the task belongs to, or null. */
  readonly spaceId?: string | null
  /** Account the mail came from, when the entry is a mail. */
  readonly accountRef?: string | null
  /** Priority the person set, or null for unclassified. */
  readonly priority?: 'low' | 'medium' | 'high' | 'critical' | null
  /** Short summary of what the task is. */
  readonly summary?: string
}

/** What one task entry returned. */
export interface FaberLoomTaskEntryResult {
  /** The single board item the entry resolves to. */
  readonly id: string
  /** Current status token. */
  readonly status: string
  /** Stable origin key, so a repeated gesture lands on the same item. */
  readonly origin: string
}

/** The shared experience filter's answer, as the panel reads it (O5-05). */
export type FaberLoomExperienceAnswer = import('@deepseek-ai/dsh-faberloom-learning').ExperienceAnswer

/** Where one E1 control went: the panel anchor a reader opens to see it. */
export type DondeQuedoAnchor = 'settings' | 'permissions' | 'spaces' | 'routines' | 'board' | 'mail' | 'files' | 'ctrlK' | 'menu'

/** The control inventory revision that changed a row. */
export type DondeQuedoWave = 'W1.1' | 'W1.2' | 'W1.3' | 'W1.4a' | 'W1.4b' | 'W1.5' | 'W1.6' | 'W1.7' | 'V1'

/** One row of «¿Dónde quedó?»: what changed and where the control lives now. */
export interface DondeQuedoRow {
  /** Stable row id. */
  readonly id: string
  /** Wave or inventory revision that changed the control. */
  readonly wave: DondeQuedoWave
  /** The control or door the person knew. */
  readonly control: string
  /** What happened before the wave. */
  readonly before: string
  /** What happens now. */
  readonly now: string
  /** One line explaining the change. */
  readonly happened: string
  /**
   * Where to open the control now; `settings` is this table. A row that has no
   * single destination carries {@link reason} instead, so no cell ships empty.
   */
  readonly anchor?: {
    /** Panel the anchor opens. */
    readonly kind: DondeQuedoAnchor
    /** Text the panel shows for the anchor. */
    readonly label: string
  }
  /** Why a row has no anchor: removed, hidden, folded into a menu, or Ctrl+K. */
  readonly reason?: string
}

/**
 * The six pieces the P13 case frame can carry. The discriminator is the
 * artifact type the piece was prepared as, or the variant its content declares.
 */
export type CaseP13PieceKind = 'email' | 'proforma' | 'quote' | 'awb' | 'registry' | 'notice'

/**
 * The six zones the frame draws. `quantity` is not a seventh zone: the
 * breakdown renders inside the current-stage zone, as the measured screen does.
 */
export type CaseP13Zone = 'header' | 'stages' | 'current' | 'sections' | 'side' | 'decide'

/**
 * The mark of one stage. `neutral` is a recorded decision (a human said yes),
 * `confirmed` is the system's confirmation, `selected` is the stage shown now,
 * and `later` is a step that still waits.
 */
export type CaseP13StageState = 'neutral' | 'confirmed' | 'selected' | 'later'

/** Whether the footer may offer the single approve action. */
export type CaseP13DecisionState = 'OFFERED' | 'BLOCKED' | 'REVOKED'

/** Where a chip, a chain row, or the decision detail takes the reader. */
export interface CaseP13Destination {
  /** Object the destination opens. */
  readonly kind: 'space' | 'mail' | 'routine' | 'revision' | 'item' | 'external'
  /** Identity inside that kind of object. */
  readonly ref: string
}

/**
 * One field the projection could not fill. `path` is the field of the
 * projection and `source` is the source that would fill it, so a reader can
 * tell a missing record from a missing value.
 */
export interface CaseP13Gap {
  /** Field of the projection, e.g. `quantity.context`. */
  readonly path: string
  /** Source that would answer, e.g. `content._caseP13.quantity.context`. */
  readonly source: string
  /** Why the field is null. */
  readonly reason: string
}

/** One reference line of the header, for example `PF 7512-2026 v2`. */
export interface CaseP13ReferenceRow {
  /** Stable identity inside the reference line. */
  readonly id: string
  /** Text the reference primitive renders. */
  readonly value: string
  /** Source the value comes from. */
  readonly source: string
}

/** One clickable object of the frame: a chip or a solution in the chain. */
export interface CaseP13LinkRow {
  /** Stable row identity. */
  readonly id: string
  /** Visible label, or null when no source names the object. */
  readonly label: string | null
  /** Where opening the row goes, or null when the source names no destination. */
  readonly destination: CaseP13Destination | null
  /** Source the row comes from. */
  readonly source: string
}

/** One of the five stages, with the mark and the instant the log recorded. */
export interface CaseP13StageRow {
  /** Stable stage identity. */
  readonly id: string
  /** Visible stage name. */
  readonly label: string
  /** The mark the screen draws. */
  readonly state: CaseP13StageState
  /** Visible state word the record declares, or null. */
  readonly word: string | null
  /** ISO-8601 instant the stage settled, or null while it waits. */
  readonly settledAt: string | null
  /** Source of the state: the audit event or the operation aggregate that proved it. */
  readonly source: string
}

/** One fact of the main piece. */
export interface CaseP13FactRow {
  /** Stable fact identity the caller maps to its label: `from`, `subject`, `language`. */
  readonly id: string
  /** Value the piece carries. */
  readonly value: string
  /** Render the value quoted, as an email subject. */
  readonly quoted: boolean
  /** Render the value as one unbreakable data reference. */
  readonly reference: boolean
  /** Source the value comes from. */
  readonly source: string
}

/** The file that leaves with the piece. */
export interface CaseP13AttachmentRow {
  /** File name. */
  readonly name: string
  /** Declared size, or null when the source states none. */
  readonly size: string | null
  /** Source the attachment comes from. */
  readonly source: string
}

/** The main piece of the current stage, in any of the six variants. */
export interface CaseP13Piece {
  /** Variant the frame draws, or null when neither the artifact nor the content names one. */
  readonly kind: CaseP13PieceKind | null
  /** Visible piece title, or null. */
  readonly title: string | null
  /** Facts the piece carries; empty is a declared empty state, not an error. */
  readonly facts: readonly CaseP13FactRow[]
  /** Attachment that leaves with the piece, or null. */
  readonly attachment: CaseP13AttachmentRow | null
  /** Why the variant carries no data, or null when it does. */
  readonly empty: { readonly reason: string } | null
  /** Source the piece comes from. */
  readonly source: string
}

/** One addend of the quantity check. */
export interface CaseP13QuantityRow {
  /** Stable row identity. */
  readonly id: string
  /** Quantity the line bills, or null when the line states none. */
  readonly amount: number | null
  /** SKU or reference of the line, or null. */
  readonly reference: string | null
  /** Content field the amount comes from. */
  readonly source: string
  /** Where inside the source document the line sits, from the field origin, or null. */
  readonly sourceRef: string | null
}

/** The quantity check the current stage reads. */
export interface CaseP13Quantity {
  /** Sum of the addends, or null when any addend is missing. */
  readonly total: number | null
  /** Unit the total counts, or null when no source names it. */
  readonly unit: string | null
  /** Addends in line order, or null when the check has no rows. */
  readonly parts: readonly number[] | null
  /** One row per billed line. */
  readonly rows: readonly CaseP13QuantityRow[]
  /** Artifact version the proposal used, as `v2`, or null. */
  readonly version: string | null
  /** Context the proposal read, or null. */
  readonly context: string | null
  /** Lessons the proposal used, or null. */
  readonly lessons: number | null
  /** Source of the addends. */
  readonly source: string
}

/** One row of the three sections that close the stage. */
export interface CaseP13SectionRow {
  /** Stable row identity. */
  readonly id: string
  /** Visible row text. */
  readonly label: string
  /** Second line of the row, or null when the source states none. */
  readonly detail: string | null
  /** Whether the row still waits to run, or null when the row is not an execution. */
  readonly pending: boolean | null
  /** Source the row comes from. */
  readonly source: string
}

/** The three sections of the current stage. */
export interface CaseP13Sections {
  /** SALE DE LA EMPRESA: what leaves with the stage. */
  readonly leaves: readonly CaseP13SectionRow[]
  /** QUEDA ESCRITO: what stays written after the stage runs. */
  readonly written: readonly CaseP13SectionRow[]
  /** QUEDA ABIERTO: what stays open after the stage runs. */
  readonly open: readonly CaseP13SectionRow[]
}

/** One declared effect of the piece, as the decision and drawing read it. */
export interface CaseP13EffectRow {
  /** Stable effect identity. */
  readonly id: string
  /** Effect family. */
  readonly kind: string
  /** Visible label. */
  readonly label: string
  /** Recipient the effect reaches. */
  readonly recipient: string
  /** Whether the effect can be undone. */
  readonly reversible: boolean
  /** What stays written after the effect. */
  readonly written: string
  /** Source the effect comes from. */
  readonly source: string
}

/** One entry of the case history. */
export interface CaseP13HistoryRow {
  /** Stable row identity. */
  readonly id: string
  /** ISO-8601 instant of the revision. */
  readonly at: string
  /** Visible summary, or null when the revision states none. */
  readonly label: string | null
  /** Source the row comes from. */
  readonly source: string
}

/** One step the drawing unfolds: an effect and where it lands. */
export interface CaseP13DrawingStep {
  /** Stable step identity. */
  readonly id: string
  /** Effect the step draws. */
  readonly effectId: string
  /** Visible label. */
  readonly label: string
  /** Destination the effect reaches. */
  readonly destination: string
  /** Whether the step can be undone. */
  readonly reversible: boolean
  /** Source the step comes from. */
  readonly source: string
}

/**
 * Certainty of the proposal and the adjustment that is not built yet. The
 * adjustment carries the visible `por construir · E4` tag so the caller never
 * offers a control that would do nothing.
 */
export interface CaseP13Certainty {
  /** Certainty 0-100, or null while the cohort is grey. */
  readonly percent: number | null
  /** Percentage before calibration, or null. */
  readonly basePercent?: number | null
  /** `grey` while the cohort has fewer than ten decisions, `measured` after. */
  readonly tone?: 'grey' | 'measured' | null
  /** Destination of the reasons link, or null. */
  readonly reasons: string | null
  /** Version of the formula that produced the estimate. */
  readonly version?: string | null
  /** State of the adjustment control. */
  readonly adjustment:
    | {
      readonly state: 'building'
      readonly tag: string
    }
    | {
      readonly state: 'ready'
      /** Human value, or null when nobody moved the needle. */
      readonly value: number | null
      /** Why the person moved it. */
      readonly reason: string | null
      /** Published estimate, kept apart. */
      readonly estimated: number | null
    }
  /** Source of the number. */
  readonly source: string
}

/**
 * The single action Decidir offers. `effect` is always null: approving is a
 * recorded decision, and the effects run in the operation ledger after E1, never
 * from the projection.
 */
export interface CaseP13DecisionAction {
  /** Stable action identity. */
  readonly id: 'approve'
  /** The one kind of action the footer carries. */
  readonly kind: 'approve'
  /** Always null: the action itself sends nothing. */
  readonly effect: null
}

/** The decision the footer names. */
export interface CaseP13Decision {
  /** Whether the footer offers, blocks, or has lost the item. */
  readonly state: CaseP13DecisionState
  /** What will happen, in one line, or null when no source states it. */
  readonly what: string | null
  /** Whether every effect can be undone, or null when the piece declares no effects. */
  readonly undoable: boolean | null
  /** Why the action is blocked, or null when it is offered. */
  readonly blockReason: string | null
  /** Declared effects, empty when the piece declares none. */
  readonly effects: readonly CaseP13EffectRow[]
  /** Exactly one action while offered; none when blocked or revoked. */
  readonly actions: readonly CaseP13DecisionAction[]
  /**
   * Fingerprint over the artifact, document, effects, and reads the reader
   * reviewed. The board requires it to approve a piece that declares effects.
   */
  readonly fingerprint?: string | null
  /** Where the decision detail opens, or null. */
  readonly detail: CaseP13Destination | null
  /** Sources the state was read from. */
  readonly source: string
}

/** The header of the case frame. */
export interface CaseP13Header {
  /** Case title. */
  readonly title: string
  /** Reference lines, in reading order. */
  readonly references: readonly CaseP13ReferenceRow[]
  /** Chips that open their object. */
  readonly chips: readonly CaseP13LinkRow[]
  /** Chain of solutions, shown inside the header menu. */
  readonly chain: readonly CaseP13LinkRow[]
}

/**
 * The six-zone read model the P13 screen renders. Every value comes from the
 * board item, its audit log, its operation aggregates, or a declared record in
 * its content; every field that no source fills is null and appears in
 * `coverage` with the source that would fill it.
 */
export interface CaseP13Projection {
  /** Board item id. */
  readonly itemId: string
  /** Zones this projection fills; a zone with no source is still present, empty. */
  readonly zones: readonly CaseP13Zone[]
  /** Title, references, chips, and the chain of solutions. */
  readonly header: CaseP13Header
  /** The five stages. */
  readonly stages: readonly CaseP13StageRow[]
  /** One-based number of the stage shown, or null without a chain. */
  readonly currentStage: number | null
  /** Short current-stage line, or null. */
  readonly summary: string | null
  /** The main piece of the current stage. */
  readonly piece: CaseP13Piece
  /** The quantity check of the current stage. */
  readonly quantity: CaseP13Quantity
  /** The three sections that close the stage. */
  readonly sections: CaseP13Sections
  /** Certainty, reasons, and the unbuilt adjustment. */
  readonly certainty: CaseP13Certainty
  /** Case history, oldest first. */
  readonly history: readonly CaseP13HistoryRow[]
  /** Drawing steps, one per declared effect. */
  readonly drawing: readonly CaseP13DrawingStep[]
  /** The decision the footer names. */
  readonly decision: CaseP13Decision
  /** Every field no source filled. */
  readonly coverage: readonly CaseP13Gap[]
}

/** Result groups `Ctrl+K` returns, in presentation order. */
export type FaberLoomSearchGroupId = 'ACCIONES' | 'TAREAS' | 'ARCHIVOS' | 'SESIONES' | 'CONFIGURAR'

/**
 * One `Ctrl+K` row the search authorized. A row the requester cannot open is
 * absent; a row that needs a grant it lacks stays with `blockedReason`.
 */
export interface FaberLoomSearchRow {
  /** Stable id within its group. */
  readonly id: string
  /** Group the row belongs to. */
  readonly group: FaberLoomSearchGroupId
  /** Row title. */
  readonly title: string
  /** Second line (sender, excerpt), or null. */
  readonly fragment: string | null
  /** Grey destination line under the title. */
  readonly where: string
  /** Lock reason when the row cannot open, otherwise null. */
  readonly blockedReason: string | null
}

/** One result group; `count` never includes a resource the requester cannot open. */
export interface FaberLoomSearchGroup {
  /** Group the rows belong to. */
  readonly group: FaberLoomSearchGroupId
  /** Spanish label the dialog prints. */
  readonly label: string
  /** Rows in this group. */
  readonly count: number
  /** Whether more matching rows existed than `results` carries. */
  readonly truncated: boolean
  /** Authorized rows, in catalog order. */
  readonly results: readonly FaberLoomSearchRow[]
}

/** One `Ctrl+K` answer: the five groups in presentation order. */
export interface FaberLoomSearchPage {
  /** Phrase as received, trimmed. */
  readonly query: string
  /** All five groups, always present. */
  readonly groups: readonly FaberLoomSearchGroup[]
}

/** One recent phrase, already filtered against the requester's current authority. */
export interface FaberLoomSearchRecentRow {
  /** Phrase that produced results. */
  readonly query: string
  /** ISO-8601 instant it was searched. */
  readonly at: string
  /** Targets that still pass the authority check. */
  readonly count: number
}

/** The row or recent target `searchOpen` revalidates. */
export interface FaberLoomSearchTargetRef {
  /** Row id within its group. */
  readonly id: string
  /** Group the row belongs to. */
  readonly group: string
}

/**
 * What opening one search row answers. Only `OPENED` carries a destination the
 * client routes to; `Ctrl+K` itself never approves, sends, or executes.
 */
export interface FaberLoomSearchOpenResult {
  /** Outcome of the revalidation. */
  readonly status: 'OPENED' | 'BLOCKED' | 'REVOKED'
  /** Control or view id to route to, or null when the row did not open. */
  readonly control: string | null
  /** Whether the control is canonical (`control`) or read-only (`view`), or null. */
  readonly mode: 'control' | 'view' | null
  /** Spanish destination label, or null. */
  readonly label: string | null
  /** Resource the destination focuses, or null. */
  readonly resourceId: string | null
  /** Space the destination opens in, or null. */
  readonly spaceId: string | null
  /** Lock or revocation reason, or null when the row opened. */
  readonly reason: string | null
  /** Typed revocation code, or null when the row opened or is merely blocked. */
  readonly code: string | null
}
