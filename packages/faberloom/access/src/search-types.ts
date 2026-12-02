/**
 * Public type vocabulary of the authority-first `Ctrl+K` search: the requester
 * whose authority every candidate must pass before it is materialized or
 * counted, the candidate a surface contributes, and the grouped rows a search
 * returns. Types only — the search lives in `search.ts`.
 * @module @deepseek-ai/dsh-faberloom-access/src/search-types
 */

import type { GrantCheck, GrantDecision } from './types.ts'

/**
 * Result groups `Ctrl+K` returns, in presentation order. `TAREAS` is labelled
 * "Tareas y correos" and `CONFIGURAR` is labelled "Configurar".
 */
export type SearchGroup = 'ACCIONES' | 'TAREAS' | 'ARCHIVOS' | 'SESIONES' | 'CONFIGURAR'

/**
 * The identity a search runs for. `spaces` is the set of Spaces the caller
 * resolved as openable through `ctx.faberloomSpaces`; the search never widens
 * it, so a resource outside the set is unreachable even when its id is known.
 */
export interface SearchRequester {
  /** Authenticated identity whose grants answer a blocked action. */
  readonly ownerId: string
  /** Company the identity acts for, or `undefined` when it holds none. */
  readonly companyId: string | undefined
  /** Space ids the identity may open; the only spatial authority a search consults. */
  readonly spaces: readonly string[]
  /** Agent acting for the identity, or `null` when the owner acts directly. */
  readonly agentId: string | null
  /** Whether the identity holds the administration role. */
  readonly admin: boolean
}

/**
 * Where one candidate lives and who may see it. Every field is metadata the
 * search can read without touching the resource, so the authority decision
 * never needs the title.
 */
export interface SearchScope {
  /** Space the resource belongs to, or absent for a resource outside every Space. */
  readonly spaceId?: string | null
  /** Company the resource belongs to, or absent when it belongs to no company. */
  readonly companyId?: string | null
  /** Whether the row is reserved for the administration role. */
  readonly adminOnly?: boolean
  /** Agent the row belongs to; an acting agent reaches only its own rows. */
  readonly agentId?: string | null
}

/**
 * The control or view a row opens. `Ctrl+K` only carries this descriptor: it
 * never runs the action, so a search result cannot produce an effect on its own.
 */
export interface SearchDestination {
  /** Whether the destination is a canonical control or a read-only view. */
  readonly mode: 'control' | 'view'
  /** Stable control or view id the caller routes to (`P13`, `P03`, `sesion`, `archivo`). */
  readonly control: string
  /** Spanish label shown next to the destination. */
  readonly label: string
  /** Space the destination opens in, or `null` when it is not space-bound. */
  readonly spaceId: string | null
  /** Resource the destination focuses, or `null` when it focuses the control itself. */
  readonly resourceId: string | null
}

/**
 * The smallest object that names a result: what `open` revalidates and what a
 * recent entry keeps. It carries no title, so a stored target cannot leak text
 * after authority is withdrawn.
 */
export interface SearchTarget {
  /** Stable id within its group. */
  readonly id: string
  /** Result group the row belongs to. */
  readonly group: SearchGroup
  /** Ownership metadata the authority decision reads. */
  readonly scope: SearchScope
  /** Control or view the row opens. */
  readonly destination: SearchDestination
  /** Grant action the row needs to stay openable, or absent when it needs none. */
  readonly requiresGrant?: string | null
}

/** Text one candidate contributes once the authority accepts it. */
export interface SearchCandidateText {
  /** Row title the dialog prints and the phrase matches. */
  readonly title: string
  /** Optional second line (context, sender, excerpt) the phrase also matches. */
  readonly fragment?: string
}

/**
 * One row a surface offers to `Ctrl+K`. `materialize` is called only after the
 * candidate passes the authority check, so a foreign or restricted candidate
 * never yields its title, fragment, or count.
 */
export interface SearchCandidate extends SearchTarget {
  /**
   * Read the row text. Called once per search, after authorization; a candidate
   * that must read a service (a Session title, for example) does it here.
   * @returns the title and optional fragment the phrase matches.
   */
  readonly materialize: () => SearchCandidateText | Promise<SearchCandidateText>
  /** Extra terms the phrase may match besides title and fragment. */
  readonly keywords?: readonly string[]
}

/**
 * One surface's candidate source. The search authorizes every candidate itself,
 * so a catalog may list rows without filtering and still leak nothing.
 */
export interface SearchCatalog {
  /** Stable catalog id; a later registration under the same id replaces this one. */
  readonly id: string
  /**
   * List the candidates this surface offers the requester.
   * @param requester - the identity the search runs for.
   * @returns candidates in presentation order.
   */
  list(requester: SearchRequester): readonly SearchCandidate[] | Promise<readonly SearchCandidate[]>
}

/** Why a row stays in place without opening. */
export interface SearchBlock {
  /** Spanish line the dialog prints under the locked row, visible without a click. */
  readonly reason: string
}

/** One grouped result row. A blocked row is present here; an invisible resource is not. */
export interface SearchResultRow extends SearchTarget {
  /** Row title. */
  readonly title: string
  /** Second line, or `null` when the candidate contributes none. */
  readonly fragment: string | null
  /** Lock and reason when the row is visible but cannot open, otherwise `null`. */
  readonly blocked: SearchBlock | null
}

/** One result group. */
export interface SearchGroupResult {
  /** Group the rows belong to. */
  readonly group: SearchGroup
  /** Spanish group label the dialog prints. */
  readonly label: string
  /** Rows returned in this group; never counts a resource the requester cannot open. */
  readonly count: number
  /** Whether the group had more matching rows than the per-group limit returned. */
  readonly truncated: boolean
  /** Rows, in catalog order. */
  readonly results: readonly SearchResultRow[]
}

/** One search answer: the five groups in fixed order. */
export interface SearchResults {
  /** Phrase as received, trimmed. */
  readonly query: string
  /** All five groups, always present and in presentation order. */
  readonly groups: readonly SearchGroupResult[]
}

/** Typed reason an invisible resource or a withdrawn result denies at open. */
export type SearchDenialCode =
  | 'SEARCH_SPACE_FOREIGN'
  | 'SEARCH_FILE_UNAUTHORIZED'
  | 'SEARCH_AGENT_RESTRICTED'
  | 'SEARCH_ADMIN_REQUIRED'
  | 'SEARCH_COMPANY_FOREIGN'

/** What opening one target answers. Only `OPENED` carries a destination to route to. */
export type SearchOpenOutcome =
  | { readonly status: 'OPENED'; readonly destination: SearchDestination }
  | { readonly status: 'BLOCKED'; readonly reason: string }
  | { readonly status: 'REVOKED'; readonly code: SearchDenialCode; readonly reason: string }

/** One recent query, already filtered against the requester's current authority. */
export interface SearchRecentQuery {
  /** Phrase that produced results. */
  readonly query: string
  /** ISO-8601 instant it was searched. */
  readonly at: string
  /** Targets that still pass the authority check. */
  readonly count: number
  /** The surviving targets, with no title. */
  readonly targets: readonly SearchTarget[]
}

/**
 * The grant check the search consults for a row that needs an action. It is the
 * product access service (`FaberLoomAccess`), which answers before any effect.
 */
export interface SearchGrantChecker {
  /**
   * Check one action for one owner, agent, and context.
   * @param request - the action about to run and the scopes it runs under.
   * @returns whether the action is authorized and the reason it decided.
   */
  check(request: GrantCheck): Promise<GrantDecision>
}

/** Search construction options. */
export interface FaberLoomSearchOptions {
  /** The access service that answers grant checks. */
  readonly grants: SearchGrantChecker
  /** Catalogs mounted at construction; more may be registered later. */
  readonly catalogs?: readonly SearchCatalog[]
  /** Most rows one group returns; defaults to 20. */
  readonly groupLimit?: number
  /** Most recent queries kept per requester; defaults to 8. */
  readonly recentLimit?: number
}

/** Per-search options. */
export interface SearchRunOptions {
  /** Overrides the configured per-group row limit for this search. */
  readonly groupLimit?: number
}

/** The part of a logical Session listing a title search needs. */
export interface SessionListing {
  /** Cloned session header; only identity and work directory are read. */
  readonly header: {
    /** Logical session id. */
    readonly id: string
    /** Work directory that binds the session to a Space, when it has one. */
    readonly cwd?: string
    /** Creation instant in Unix epoch milliseconds. */
    readonly createdAt: number
  }
}

/** The part of a folded Session title a search needs. */
export interface SessionTitleSnapshotLike {
  /** Latest log-backed title. */
  readonly title: string
}

/**
 * The two session-query reads the session catalog uses. `ctx.sessionQuery`
 * satisfies it as is, so the catalog composes the engine without access
 * depending on the engine package.
 */
export interface SessionTitleSource {
  /**
   * List the logical corpus with the headers the catalog maps to Spaces.
   * @param signal - optional cancellation for the persistence listing.
   * @returns cloned session records.
   */
  listSessions(signal?: AbortSignal): Promise<readonly SessionListing[]>
  /**
   * Fold the latest title of one session.
   * @param sessionId - live or persisted session id.
   * @param signal - optional cancellation for source resolution and folding.
   * @returns the latest title snapshot, or `undefined` when the log has no title.
   */
  readTitle(sessionId: string, signal?: AbortSignal): Promise<SessionTitleSnapshotLike | undefined>
}

/** Session catalog options. */
export interface SessionSearchCatalogOptions {
  /** Stable catalog id; defaults to `faberloom.sessions`. */
  readonly id?: string
  /** The session-query engine reads. */
  readonly sessions: SessionTitleSource
  /**
   * Map one session to the Space it belongs to, or `null` to leave it out. A
   * session with no resolvable Space is dropped: a search never offers a row it
   * cannot attach to the requester's authority.
   * @param session - one listed session.
   * @returns the Space id, or `null` to drop the row.
   */
  readonly spaceOf: (session: SessionListing) => string | null
}

/** One attached-file listing a Space file search needs. */
export interface SpaceFileListing {
  /** Stable file id. */
  readonly id: string
  /** Original file name. */
  readonly name: string
}

/**
 * The Space file read the file catalog uses. `ctx.faberloomSpaces.listFiles`
 * takes an actor as well; the caller adapts it to the requester's identity.
 */
export interface SpaceFileSource {
  /**
   * List the files attached to one Space.
   * @param spaceId - the Space to list.
   * @returns file metadata without bytes.
   */
  listFiles(spaceId: string): Promise<readonly SpaceFileListing[]>
}

/** Space file catalog options. */
export interface SpaceFileCatalogOptions {
  /** Stable catalog id; defaults to `faberloom.files`. */
  readonly id?: string
  /** The Space file source reads. */
  readonly files: SpaceFileSource
  /** Spaces to consider; defaults to every Space the requester may open. */
  readonly spaces?: readonly string[]
}
