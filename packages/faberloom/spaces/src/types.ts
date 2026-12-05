/**
 * Public type vocabulary of the native product spaces: the `FaberLoomSpaceId`
 * brand, the acting identity, and the service-facing records and results.
 * Types only — the id factory and the service live in `index.ts`.
 * @module @deepseek-ai/dsh-faberloom-spaces/src/types
 */

import type { Branded } from '@deepseek-ai/dsh-brand'
import type { InheritanceKind } from './inheritance.ts'

/** Identifies one space record. A generated uuid, never a path. */
export type FaberLoomSpaceId = Branded<'FaberLoomSpaceId'>

/** Free-text context entries a space contributes, keyed by topic. */
export type SpaceContext = Record<string, string>

/**
 * What one Space declares an agent may do on its own:
 * - `propone` — the agent proposes and the owner decides; nothing runs unattended,
 * - `supervisado` — routines of the Space may run, each case waits for approval,
 * - `automatico` — internal work runs unattended; anything that leaves the
 *   product still waits for its own grant and the owner's approval.
 */
export type FaberLoomAgentPermission = 'propone' | 'supervisado' | 'automatico'

/** Declared permission per agent id. An absent agent is treated as `propone`. */
export type SpaceAgentPermissions = Readonly<Record<string, FaberLoomAgentPermission>>

/**
 * A reference to a commercial source in MWT.ONE. It is a directive, not a
 * copy: the agent resolves the current value through the user's MWT MCP tools,
 * and the console stays the source of truth.
 */
export type SpaceSource =
  | { readonly kind: 'mwt-company'; readonly id: string }
  | { readonly kind: 'mwt-client'; readonly id: string }
  | { readonly kind: 'mwt-product'; readonly id: string }

/**
 * The acting identity for one operation, taken from the console login: the
 * owner id, the console role, the single company when the user has exactly one
 * (`undefined` otherwise), and whether the role is read-only.
 */
export interface SpaceActor {
  /** The authenticated identity (user email). */
  readonly id: string
  /** Console role (`admin`, `client_b2b`, `viewer`, …). */
  readonly role: string
  /** The user's single company id, or `undefined` when they have several. */
  readonly companyId: string | undefined
  /** True when the console marks the role read-only; the owner still manages its own spaces. */
  readonly readOnly: boolean
}

/** One stored space: ownership, company scope, hierarchy, inheritance, audience, and context. */
/** One recorded declaration of an agent's level in a Space. */
export interface AgentPermissionHistoryEntry {
  /** Agent whose level was declared. */
  readonly agentId: string
  /** Declared level. */
  readonly level: FaberLoomAgentPermission
  /** ISO-8601 instant of the declaration. */
  readonly at: string
  /** Identity that declared it. */
  readonly by: string
}

export interface FaberLoomSpace {
  /** Stable record id (generated uuid). */
  readonly id: FaberLoomSpaceId
  /** Owning identity (the account the space belongs to). */
  readonly ownerId: string
  /** Company this space is scoped to, or `undefined` for a global/admin space. */
  readonly companyId: string | undefined
  /** Display title. */
  readonly title: string
  /** Parent space id, or `undefined` for a root space. */
  readonly parentId: FaberLoomSpaceId | undefined
  /** Whether this space inherits its ancestors' context. */
  readonly inheritContext: boolean
  /** Ancestor space ids whose context this space explicitly excludes. */
  readonly excluded: readonly FaberLoomSpaceId[]
  /** Additional identities allowed to read this space. */
  readonly members: readonly string[]
  /** Context this space contributes. */
  readonly context: SpaceContext
  /** The owner's directive for this Space's agent; empty keeps the agent's own persona. */
  readonly prompt: string
  /** Commercial sources in MWT.ONE this space refers to (directives, not copies). */
  readonly sources: readonly SpaceSource[]
  /** The agent in charge of this space, or `undefined` when none is assigned. */
  readonly agentId: string | undefined
  /**
   * The harness workspace this space mirrors, or `undefined` for a space whose
   * area is the deterministic `<DSH_HOME>/spaces/<ref>` directory. A workspace
   * adopted as a space stores its id here so both views name the same directory.
   */
  readonly workspaceId: string | undefined
  /** Declared permission per agent id; an absent agent means `propone`. */
  readonly agentPermissions: SpaceAgentPermissions
  /** Append-only history of declared levels, oldest first. */
  readonly agentPermissionHistory: readonly AgentPermissionHistoryEntry[]
  /** Whether the space is archived (kept, out of the active list). */
  readonly archived: boolean
  /** ISO-8601 creation instant. */
  readonly createdAt: string
  /** ISO-8601 instant of the last durable mutation. */
  readonly updatedAt: string
  /** Monotonic revision; every accepted mutation increments it. */
  readonly version: number
}

/** Input accepted when creating one space; the actor supplies ownership. */
export interface CreateSpaceInput {
  /** Display title. */
  readonly title: string
  /** Parent space id, when the space is a sub-space. */
  readonly parentId?: FaberLoomSpaceId
  /** Agent in charge of the new space; the same agent may lead a parent and a sub-space. */
  readonly agentId?: string
  /** Workspace this space mirrors when a Workspace is adopted as a Space. */
  readonly workspaceId?: string
  /** Owner's directive for this Space's agent; empty keeps the agent's own persona. */
  readonly prompt?: string
  /** Whether the new space asks for its parent's context; defaults to true. It requests, never approves. */
  readonly inheritContext?: boolean
  /** Express approval the parent owner may give while creating the child. */
  readonly inheritApproval?: SpaceInheritanceApprovalInput
}

/** The express approval a parent owner may include when creating a child. */
export interface SpaceInheritanceApprovalInput {
  /** Kinds the child may consume; defaults to context and memory. */
  readonly kinds?: readonly InheritanceKind[]
  /** Named keys or fields; empty means every field of the chosen kinds. */
  readonly fields?: readonly string[]
  /** Why the child needs the parent's material. */
  readonly purpose: string
  /** Case the inheritance serves, or null for the approved all-case scope. */
  readonly caseId?: string | null
  /** Hard expiry, at most 90 days from creation. */
  readonly validUntil?: string | null
}

/**
 * Input accepted when importing a Space another identity shared. The imported
 * record keeps the remote id so the share grant authorizes it, and is owned by
 * the publisher so the member can never manage or delete it.
 */
export interface ImportSharedSpaceInput {
  /** Remote resource id; the imported record keeps it so grants resolve. */
  readonly id: string
  /** Email of the identity that owns the shared Space. */
  readonly ownerId: string
  /** Display title. */
  readonly title: string
  /** Context the owner published with the share, when any. */
  readonly context?: SpaceContext | undefined
  /** Workspace to mirror the imported Space to, so it appears in the sidebar. */
  readonly workspaceId?: string | undefined
}

/** Mutable fields of a space. Absent fields stay unchanged. */
export interface UpdateSpaceInput {
  /** New display title. */
  readonly title?: string
  /** New parent space, or `null` to promote the space to a root. */
  readonly parentId?: FaberLoomSpaceId | null
  /** New inheritance switch. */
  readonly inheritContext?: boolean
  /** New exclusion list. */
  readonly excluded?: readonly FaberLoomSpaceId[]
  /** New member list. */
  readonly members?: readonly string[]
  /** New context, replaced wholesale. */
  readonly context?: SpaceContext
  /** New commercial-source list, replaced wholesale. */
  readonly sources?: readonly SpaceSource[]
  /** New responsible agent, or `null` to clear the assignment. */
  readonly agentId?: string | null
  /** New mirrored workspace id, or `null` to fall back to the deterministic area. */
  readonly workspaceId?: string | null
  /** New owner directive for the Space's agent; `null` clears it. */
  readonly prompt?: string | null
}

/** Input accepted when attaching one file to a space. */
export interface SpaceFileInput {
  /** Original file name. */
  readonly name: string
  /** Media type; `text/plain` when unknown. */
  readonly mediaType: string
  /** File bytes, base64-encoded. */
  readonly contentBase64: string
}

/** Metadata of one file attached to a space (no bytes). */
export interface SpaceFile {
  /** Stable file id (generated uuid). */
  readonly id: string
  /** The space the file belongs to. */
  readonly spaceId: FaberLoomSpaceId
  /** Original file name. */
  readonly name: string
  /** Media type. */
  readonly mediaType: string
  /** Byte length. */
  readonly size: number
  /** Lowercase hex SHA-256 of the bytes. */
  readonly sha256: string
  /** ISO-8601 attachment instant. */
  readonly createdAt: string
}

/** One attached file including its base64 bytes. */
export interface SpaceFileContent extends SpaceFile {
  /** The file bytes, base64-encoded. */
  readonly contentBase64: string
}

/**
 * Who may see one memory entry:
 * - `shared` — published to the entry's Spaces, so every member with `view-memory` reads it,
 * - `private` — kept to its owner; never published, never readable by another member or their agent.
 */
export type FaberLoomMemoryVisibility = 'shared' | 'private'

/**
 * One memory entry attached to one or more spaces. A sub-space whose
 * inheritance is on also sees its ancestors' entries.
 */
export interface FaberLoomSpaceMemory {
  /** Stable memory id (generated uuid). */
  readonly id: string
  /** Spaces this entry is attached to. */
  readonly spaceIds: readonly FaberLoomSpaceId[]
  /** The remembered text. */
  readonly text: string
  /** Session that captured the entry, or null when it was written by hand. */
  readonly sessionId: string | null
  /** Who may see the entry. */
  readonly visibility: FaberLoomMemoryVisibility
  /** `legacy` entries stay outside the model's experience until approved. */
  readonly origin: 'live' | 'legacy'
  /** When a person approved an inherited entry, or null. */
  readonly approvedAt: string | null
  /** ISO-8601 creation instant. */
  readonly createdAt: string
}

/** One key for which two or more contributing spaces disagree. */
export interface EffectiveContextConflict {
  /** The contested context key. */
  readonly key: string
  /** Every distinct value offered for the key, with its source space. */
  readonly candidates: readonly { readonly spaceId: FaberLoomSpaceId; readonly value: string }[]
}

/** The resolved context of one space, with its contributing sources and unresolved conflicts. */
export interface EffectiveContext {
  /** Keys with a single distinct value. */
  readonly resolved: SpaceContext
  /** Keys with conflicting values, shown for the user to resolve. */
  readonly conflicts: readonly EffectiveContextConflict[]
  /** Spaces that contributed context, nearest first. */
  readonly sources: readonly FaberLoomSpaceId[]
  /** Excluded ancestor ids that were skipped. */
  readonly excluded: readonly FaberLoomSpaceId[]
  /** Commercial sources gathered from the contributing spaces (directives, not copies). */
  readonly dataSources: readonly SpaceSource[]
  /** Model-facing directives telling the agent to consult MWT.ONE for each source. */
  readonly directives: readonly string[]
}

/**
 * One Space candidate from a lexical lookup. `score` ranks the match and
 * `reasons` names the fields it matched; a zero score with an empty query is
 * the recency order.
 */
export interface SpaceMatch {
  /** Matched space id. */
  readonly id: FaberLoomSpaceId
  /** Display title. */
  readonly title: string
  /** Lexical match score; higher is a better match. */
  readonly score: number
  /** Matched fields (`title`, `context`, `memory`). */
  readonly reasons: readonly string[]
}

/**
 * One curated context entry of a Space, as a cross-Space reference carries it.
 * It is the versioned `ctx.faberloomContext` entry, not an item of the Space's
 * `context` key/value map; the reference reads it through the optional context
 * service so the two layers stay separate.
 */
export interface SpaceEntryRef {
  /** Stable entry id. */
  readonly id: string
  /** Display title. */
  readonly title: string
  /** Context body. */
  readonly body: string
  /** Monotonic version. */
  readonly version: number
  /** Email of the author of the current version. */
  readonly authorId: string
  /** ISO-8601 last-change instant. */
  readonly updatedAt: string
}

/**
 * The resolved context of one referenced Space for cross-Space work: the
 * Space record plus its effective context and memory, its curated context
 * entries, its attached-file metadata, and the responsible agent and mirrored
 * workspace.
 */
export interface SpaceReference {
  /** The resolved Space record. */
  readonly space: FaberLoomSpace
  /** The Space's effective context, inherited and conflict-aware. */
  readonly context: EffectiveContext
  /** The Space's effective memory, inherited from readable ancestors. */
  readonly memory: readonly FaberLoomSpaceMemory[]
  /** The Space's curated context entries visible to the reader, newest first. */
  readonly entries: readonly SpaceEntryRef[]
  /** Attached-file metadata, never bytes. */
  readonly files: readonly SpaceFile[]
  /** The responsible catalog agent, or `undefined` when none is assigned. */
  readonly agentId: string | undefined
  /** The mirrored harness Workspace id, or `undefined`. */
  readonly workspaceId: string | undefined
}

/**
 * One candidate a space index ranks. It carries only the fields a ranker may
 * read, so a provider never touches storage or access control.
 */
export interface SpaceIndexEntry {
  /** Space id. */
  readonly id: FaberLoomSpaceId
  /** Display title. */
  readonly title: string
  /** The space's own context, resolved by the caller. */
  readonly context: SpaceContext
  /** The space's effective memory, joined to one string. */
  readonly memory: string
  /** The Space's curated context entries (title and body), joined to one string. */
  readonly contextEntries: string
  /** The readable text of the Space's attached files, bounded; empty without a mounted index provider. */
  readonly filesText: string
  /** ISO-8601 creation instant, used for the recency tie-break. */
  readonly createdAt: string
}

/**
 * Pluggable ranker over the spaces an actor may read. The built-in lexical
 * ranker is the default provider; an embeddings or knowledge-hub provider may
 * replace it without changing the spaces service.
 */
export interface SpaceIndex {
  /**
   * Rank one query over the actor's readable entries.
   * @param entries - readable, non-archived candidate entries.
   * @param query - free-text query; an empty query lists recent spaces.
   * @param limit - most matches to return.
   * @returns matches, best score first, then most recent first.
   */
  rank(entries: readonly SpaceIndexEntry[], query: string, limit: number): Promise<SpaceMatch[]>
}

/** The isolated personal scope of one identity, used when no space is assigned. */
export interface PersonalScope {  /** Discriminant marking a personal scope. */
  readonly kind: 'personal'
  /** The identity that owns the scope. */
  readonly ownerId: string
}

/** An opaque working-directory reference; never a filesystem path. */
export interface WorkdirReference {
  /** Discriminant marking an opaque reference. */
  readonly kind: 'opaque'
  /** Stable opaque handle derived from owner and space. */
  readonly ref: string
}

/** Audience and material preview before linking private work to a space. */
export interface LinkPreview {
  /** Identities that would gain visibility of the linked material. */
  readonly newlyVisibleTo: readonly string[]
  /** Context keys the space would contribute to the linked material. */
  readonly sharedContextKeys: readonly string[]
}

/**
 * One link between two Spaces the same identity manages. A link is symmetric:
 * both tableros list the other Space and merge what it offers.
 */
export interface FaberLoomSpaceLink {
  /** Stable link id (the sorted pair). */
  readonly id: string
  /** The two linked Space ids, sorted. */
  readonly spaceIds: readonly [FaberLoomSpaceId, FaberLoomSpaceId]
  /** ISO-8601 creation instant. */
  readonly createdAt: string
}
