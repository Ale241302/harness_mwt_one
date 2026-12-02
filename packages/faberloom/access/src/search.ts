/**
 * Authority-first search for `Ctrl+K`: one entry point authorizes every
 * candidate before its title, fragment, count, or recent entry is materialized.
 *
 * A resource the requester cannot open is absent from the results and from the
 * counts. A known action whose grant is missing stays in place with a lock and a
 * reason, because the lock is a visible state and not a hidden row. Opening a
 * destination revalidates authority and answers `REVOKED` when it was withdrawn
 * after the search.
 * @module @deepseek-ai/dsh-faberloom-access/src/search
 */

import type {
  FaberLoomSearchOptions,
  SearchCandidate,
  SearchCandidateText,
  SearchCatalog,
  SearchDenialCode,
  SearchGroup,
  SearchGroupResult,
  SearchOpenOutcome,
  SearchRecentQuery,
  SearchRequester,
  SearchResultRow,
  SearchResults,
  SearchRunOptions,
  SearchTarget,
  SessionSearchCatalogOptions,
  SpaceFileCatalogOptions,
} from './search-types.ts'
import type { GrantDecision } from './types.ts'

/** Groups in the order the dialog prints them. */
const GROUP_ORDER: readonly SearchGroup[] = ['ACCIONES', 'TAREAS', 'ARCHIVOS', 'SESIONES', 'CONFIGURAR']

/** Spanish label per group; the dialog prints these and never composes its own. */
export const SEARCH_GROUP_LABELS: Readonly<Record<SearchGroup, string>> = Object.freeze({
  ACCIONES: 'Acciones',
  TAREAS: 'Tareas y correos',
  ARCHIVOS: 'Archivos',
  SESIONES: 'Sesiones',
  CONFIGURAR: 'Configurar',
})

/** Most rows one group returns when the caller sets no limit. */
const DEFAULT_GROUP_LIMIT = 20

/** Most recent queries kept for one requester when the caller sets no limit. */
const DEFAULT_RECENT_LIMIT = 8

/** Spanish reason per denial code, printed when a target is opened after the fact. */
const DENIAL_REASONS: Readonly<Record<SearchDenialCode, string>> = {
  SEARCH_SPACE_FOREIGN: 'Ese espacio no está a tu alcance.',
  SEARCH_FILE_UNAUTHORIZED: 'Ese archivo no está a tu alcance.',
  SEARCH_AGENT_RESTRICTED: 'Esa fila pertenece a otro agente.',
  SEARCH_ADMIN_REQUIRED: 'Esa opción es de administración.',
  SEARCH_COMPANY_FOREIGN: 'Ese recurso pertenece a otra empresa.',
}

/** One stored recent query; `count` is recomputed on read, so it is not stored. */
interface RecentEntry {
  readonly query: string
  readonly at: string
  readonly targets: readonly SearchTarget[]
}

/** What the authority decided about one target. */
type Verdict =
  | { readonly kind: 'allowed' }
  | { readonly kind: 'blocked'; readonly reason: string }
  | { readonly kind: 'denied'; readonly code: SearchDenialCode; readonly reason: string }

/**
 * Fold one text for language-tolerant comparison: lowercased in Spanish and
 * stripped of combining diacritics, so `Cartón` and `carton` match.
 * @param value - the text to fold.
 * @returns the folded text.
 */
function foldText(value: string): string {
  return value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

/**
 * Split a phrase into folded, non-empty terms.
 * @param phrase - the raw phrase text.
 * @returns the folded terms.
 */
function splitTerms(phrase: string): string[] {
  return foldText(phrase).split(/[^\p{L}\p{N}]+/u).filter(term => term.length > 0)
}

/**
 * Whether every term appears in the candidate's title, fragment, or keywords.
 * @param text - the materialized candidate text.
 * @param keywords - extra terms the candidate contributes.
 * @param terms - the folded phrase terms.
 * @returns whether the candidate matches the phrase.
 */
function matchesTerms(text: SearchCandidateText, keywords: readonly string[], terms: readonly string[]): boolean {
  const haystack = foldText([text.title, text.fragment ?? '', ...keywords].join(' '))
  return terms.every(term => haystack.includes(term))
}

/**
 * Spanish line explaining why a visible action cannot open, from the grant
 * decision that refused it.
 * @param action - the action type the row needs.
 * @param reason - the grant decision reason.
 * @returns the visible lock reason.
 */
function blockedReason(action: string, reason: GrantDecision['reason']): string {
  if (reason === 'REVOKED') return `Se retiró tu autorización para «${action}».`
  if (reason === 'EXPIRED') return `Tu autorización para «${action}» venció.`
  return `Falta tu autorización para «${action}».`
}

/**
 * The per-requester key recent queries are filed under: owner, company, and the
 * acting agent, so one identity never reads another's phrases.
 * @param requester - the identity the search runs for.
 * @returns the storage key.
 */
function requesterKey(requester: SearchRequester): string {
  return `${requester.ownerId}\u0000${requester.companyId ?? ''}\u0000${requester.agentId ?? ''}`
}

/**
 * Compose the session-query engine into a `SESIONES` catalog.
 *
 * The catalog lists session ids and their Spaces without reading a title; the
 * title is folded inside `materialize`, which the search calls only after the
 * authority accepts the candidate. A session whose Space cannot be resolved is
 * dropped rather than offered unowned.
 * @param options - the engine reads and the session-to-Space mapping.
 * @returns the catalog.
 */
export function sessionSearchCatalog(options: SessionSearchCatalogOptions): SearchCatalog {
  return {
    id: options.id ?? 'faberloom.sessions',
    async list(): Promise<readonly SearchCandidate[]> {
      const candidates: SearchCandidate[] = []
      for (const session of await options.sessions.listSessions()) {
        const spaceId = options.spaceOf(session)
        if (spaceId === null) continue
        const sessionId = session.header.id
        candidates.push({
          id: `session:${sessionId}`,
          group: 'SESIONES',
          scope: { spaceId },
          destination: {
            mode: 'view',
            control: 'sesion',
            label: 'Abrir sesión',
            spaceId,
            resourceId: sessionId,
          },
          materialize: async () => {
            const title = await options.sessions.readTitle(sessionId)
            return { title: title?.title ?? 'Sesión sin título' }
          },
        })
      }
      return candidates
    },
  }
}

/**
 * Compose a Space file source into an `ARCHIVOS` catalog.
 *
 * Only the Spaces the requester may open are listed, so the source is never
 * asked about a foreign Space and a foreign file name is never read.
 * @param options - the file source and the Spaces to consider.
 * @returns the catalog.
 */
export function spaceFileCatalog(options: SpaceFileCatalogOptions): SearchCatalog {
  return {
    id: options.id ?? 'faberloom.files',
    async list(requester: SearchRequester): Promise<readonly SearchCandidate[]> {
      const scope = options.spaces
      const allowed = scope === undefined
        ? requester.spaces
        : requester.spaces.filter(spaceId => scope.includes(spaceId))
      const candidates: SearchCandidate[] = []
      for (const spaceId of allowed) {
        for (const file of await options.files.listFiles(spaceId)) {
          candidates.push({
            id: `file:${file.id}`,
            group: 'ARCHIVOS',
            scope: { spaceId },
            destination: {
              mode: 'view',
              control: 'archivo',
              label: 'Abrir archivo',
              spaceId,
              resourceId: file.id,
            },
            materialize: () => ({ title: file.name }),
          })
        }
      }
      return candidates
    },
  }
}

/**
 * The authority-first search behind `Ctrl+K`. It owns the catalog registry, the
 * authority decision, the five grouped answers, and the per-requester recent
 * queries.
 */
export class FaberLoomSearch {
  private readonly catalogs = new Map<string, SearchCatalog>()
  private readonly recentQueries = new Map<string, RecentEntry[]>()
  private readonly grants: FaberLoomSearchOptions['grants']
  private readonly groupLimit: number
  private readonly recentLimit: number

  /**
   * @param options - the grant check, the catalogs to mount, and the row and
   * recent limits.
   */
  constructor(options: FaberLoomSearchOptions) {
    this.grants = options.grants
    this.groupLimit = options.groupLimit ?? DEFAULT_GROUP_LIMIT
    this.recentLimit = options.recentLimit ?? DEFAULT_RECENT_LIMIT
    for (const catalog of options.catalogs ?? []) this.catalogs.set(catalog.id, catalog)
  }

  /**
   * Mount one catalog; a later catalog with the same id replaces it.
   * @param catalog - the candidate source to mount.
   * @returns the disposer that removes this catalog when it is still the mounted one.
   */
  register(catalog: SearchCatalog): () => void {
    this.catalogs.set(catalog.id, catalog)
    return () => {
      if (this.catalogs.get(catalog.id) === catalog) this.catalogs.delete(catalog.id)
    }
  }

  /**
   * Search every mounted catalog for one phrase, for one requester.
   *
   * Each candidate is authorized before `materialize` runs, so an invisible
   * candidate contributes no title, no count, and no recent entry. An empty
   * phrase returns five empty groups; the dialog shows the recent list instead.
   * @param requester - the identity the search runs for.
   * @param phrase - the phrase typed in `Ctrl+K`.
   * @param options - per-search limits.
   * @returns the five groups in presentation order.
   */
  async search(
    requester: SearchRequester,
    phrase: string,
    options: SearchRunOptions = {},
  ): Promise<SearchResults> {
    const query = phrase.trim()
    const terms = splitTerms(query)
    const limit = options.groupLimit ?? this.groupLimit
    const rows: Record<SearchGroup, SearchResultRow[]> = {
      ACCIONES: [],
      TAREAS: [],
      ARCHIVOS: [],
      SESIONES: [],
      CONFIGURAR: [],
    }
    const targets: SearchTarget[] = []
    const seen = new Set<string>()
    for (const catalog of this.catalogs.values()) {
      for (const candidate of await catalog.list(requester)) {
        const key = `${candidate.group}\u0000${candidate.id}`
        if (seen.has(key)) continue
        const verdict = await this.verdict(requester, candidate)
        if (verdict.kind === 'denied') continue
        seen.add(key)
        if (terms.length === 0) continue
        const text = await candidate.materialize()
        if (!matchesTerms(text, candidate.keywords ?? [], terms)) continue
        rows[candidate.group].push({
          id: candidate.id,
          group: candidate.group,
          scope: candidate.scope,
          destination: candidate.destination,
          requiresGrant: candidate.requiresGrant ?? null,
          title: text.title,
          fragment: text.fragment ?? null,
          blocked: verdict.kind === 'blocked' ? { reason: verdict.reason } : null,
        })
        targets.push({
          id: candidate.id,
          group: candidate.group,
          scope: candidate.scope,
          destination: candidate.destination,
          requiresGrant: candidate.requiresGrant ?? null,
        })
      }
    }
    if (targets.length > 0) this.remember(requester, query, targets)
    return {
      query,
      groups: GROUP_ORDER.map((group): SearchGroupResult => {
        const all = rows[group]
        const results = all.slice(0, Math.max(0, limit))
        return {
          group,
          label: SEARCH_GROUP_LABELS[group],
          count: results.length,
          truncated: all.length > results.length,
          results,
        }
      }),
    }
  }

  /**
   * Revalidate one target and answer where it goes.
   *
   * The check runs again here, so access withdrawn after the search answers
   * `REVOKED` and a revoked grant answers `BLOCKED`; only a target that still
   * passes yields a destination.
   * @param requester - the identity the search ran for.
   * @param target - the row or recent target being opened.
   * @returns the destination, the lock reason, or the typed revocation.
   */
  async open(requester: SearchRequester, target: SearchTarget): Promise<SearchOpenOutcome> {
    const verdict = await this.verdict(requester, target)
    if (verdict.kind === 'denied') {
      return { status: 'REVOKED', code: verdict.code, reason: verdict.reason }
    }
    if (verdict.kind === 'blocked') return { status: 'BLOCKED', reason: verdict.reason }
    return { status: 'OPENED', destination: { ...target.destination } }
  }

  /**
   * List the requester's recent queries, filtered against current authority.
   * An entry with no surviving target is dropped, so a revoked Space disappears
   * from the recent list as well as from the results.
   * @param requester - the identity the search runs for.
   * @returns usable recent queries, newest first.
   */
  async recent(requester: SearchRequester): Promise<readonly SearchRecentQuery[]> {
    const entries = this.recentQueries.get(requesterKey(requester)) ?? []
    const out: SearchRecentQuery[] = []
    for (const entry of entries) {
      const targets: SearchTarget[] = []
      for (const target of entry.targets) {
        if ((await this.verdict(requester, target)).kind !== 'denied') targets.push(target)
      }
      if (targets.length === 0) continue
      out.push({ query: entry.query, at: entry.at, count: targets.length, targets })
    }
    return out
  }

  /** File one query for its requester, replacing an older search of the same phrase. */
  private remember(requester: SearchRequester, query: string, targets: readonly SearchTarget[]): void {
    const key = requesterKey(requester)
    const entry: RecentEntry = { query, at: new Date().toISOString(), targets }
    const kept = (this.recentQueries.get(key) ?? []).filter(previous => previous.query !== query)
    this.recentQueries.set(key, [entry, ...kept].slice(0, this.recentLimit))
  }

  /**
   * Decide whether one target is visible, visible but blocked, or invisible.
   * Only metadata is read here: no title, fragment, or resource body.
   * @param requester - the identity the search runs for.
   * @param target - the candidate or stored target being judged.
   * @returns the verdict and, for a denial, its typed code and reason.
   */
  private async verdict(requester: SearchRequester, target: SearchTarget): Promise<Verdict> {
    const spaceId = target.scope.spaceId ?? null
    const companyId = target.scope.companyId ?? null
    if (companyId !== null && !requester.admin && companyId !== requester.companyId) {
      return this.deny('SEARCH_COMPANY_FOREIGN')
    }
    if (target.scope.adminOnly === true && !requester.admin) {
      return this.deny('SEARCH_ADMIN_REQUIRED')
    }
    if (spaceId !== null && !requester.spaces.includes(spaceId)) {
      return this.deny(target.group === 'ARCHIVOS' ? 'SEARCH_FILE_UNAUTHORIZED' : 'SEARCH_SPACE_FOREIGN')
    }
    const rowAgent = target.scope.agentId ?? null
    if (requester.agentId !== null && rowAgent !== null && rowAgent !== requester.agentId) {
      return this.deny('SEARCH_AGENT_RESTRICTED')
    }
    const action = target.requiresGrant ?? null
    if (action === null) return { kind: 'allowed' }
    const decision = await this.grants.check({
      ownerId: requester.ownerId,
      action,
      ...requester.agentId === null ? {} : { agentId: requester.agentId },
      ...spaceId === null ? {} : { context: spaceId },
    })
    if (decision.allowed) return { kind: 'allowed' }
    return { kind: 'blocked', reason: blockedReason(action, decision.reason) }
  }

  /** Build one typed denial with its Spanish reason. */
  private deny(code: SearchDenialCode): Verdict {
    return { kind: 'denied', code, reason: DENIAL_REASONS[code] }
  }
}
