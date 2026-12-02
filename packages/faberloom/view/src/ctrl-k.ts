/**
 * `Ctrl+K` projection for the view service: it composes the board, mail, file,
 * session, and Configurar catalogs the requester may search, runs the
 * authority-first search of `@deepseek-ai/dsh-faberloom-access`, and projects
 * its typed answer onto the wire rows the dialog prints.
 *
 * The remote accepts only a row reference. The target it revalidates is the one
 * the previous authorized search produced, so a browser cannot widen its scope
 * by echoing different metadata back.
 * @module @deepseek-ai/dsh-faberloom-view/src/ctrl-k
 */
import {
  FaberLoomSearch,
  type SearchCandidate,
  type SearchCatalog,
  type SearchGrantChecker,
  type SearchGroup,
  type SearchGroupResult,
  type SearchRequester,
  type SearchResultRow,
  type SearchTarget,
  type SessionListing,
  type SessionTitleSource,
} from '@deepseek-ai/dsh-faberloom-access'
import type {
  FaberLoomInboxRow,
  FaberLoomSearchGroup,
  FaberLoomSearchOpenResult,
  FaberLoomSearchPage,
  FaberLoomSearchRecentRow,
  FaberLoomSearchRow,
  FaberLoomSearchTargetRef,
} from './types.ts'

/** Groups the dialog asks for; a reference outside this set cannot be opened. */
const GROUP_IDS: ReadonlySet<string> = new Set<SearchGroup>(['ACCIONES', 'TAREAS', 'ARCHIVOS', 'SESIONES', 'CONFIGURAR'])

/** Most requesters whose last results stay openable; oldest leaves first. */
const TARGET_CACHE_LIMIT = 16

/** Most targets cached per requester, so the cache cannot grow with the corpus. */
const TARGETS_PER_REQUESTER = 400

/** Spanish answer for a row the service no longer holds. */
const EXPIRED_REASON = 'Ese resultado ya no está a tu alcance.'

/** One Space the catalogs name in their destination lines. */
export interface CtrlKSpaceName {
  /** Space id. */
  readonly id: string
  /** Display title. */
  readonly title: string
}

/** One file a Space offers to `ARCHIVOS`. */
export interface CtrlKFile {
  /** Stable file id. */
  readonly id: string
  /** Original file name. */
  readonly name: string
}

/** One board item the catalogs read: metadata first, title only after authority. */
export interface CtrlKBoardRow {
  /** Stable item id. */
  readonly id: string
  /** Display title; read inside `materialize`. */
  readonly title: string
  /** Legacy status; `waiting_approval` and `needs_review` wait for a human. */
  readonly status: string
  /** Space the item belongs to, or null. */
  readonly spaceId: string | null
  /** Company the item belongs to, or null. */
  readonly companyId: string | null
  /** Agent responsible for the item, or null. */
  readonly assigneeId: string | null
  /** Instant the item was archived, or null while it is live. */
  readonly archivedAt: string | null
  /** Action type the item decides; a decision row needs its grant. */
  readonly actionType: string
}

/**
 * The per-requester key the target cache is filed under.
 * @param requester - the identity the search runs for.
 * @returns the cache key.
 */
function requesterKey(requester: SearchRequester): string {
  return `${requester.ownerId}\u0000${requester.companyId ?? ''}\u0000${requester.agentId ?? ''}`
}

/**
 * The key one row is cached and opened under.
 * @param ref - the row reference.
 * @returns the cache key.
 */
function targetKey(ref: FaberLoomSearchTargetRef): string {
  return `${ref.group}\u0000${ref.id}`
}

/**
 * Whether one candidate or stored target belongs to a live board item: a view
 * row lives on the Mesa, so an archived item is not offered as work.
 * @param item - the board item the row was built from.
 * @returns true when the item is live.
 */
function liveBoardItem(item: CtrlKBoardRow): boolean {
  return item.archivedAt === null
}

/**
 * Whether one board item waits for a human decision, which is what an ACCIONES
 * row offers. Every other live item is work, not a decision.
 * @param item - the board item.
 * @returns true when the item is pending approval.
 */
function awaitsDecision(item: CtrlKBoardRow): boolean {
  return item.status === 'waiting_approval' || item.status === 'needs_review'
}

/**
 * The board side of `Ctrl+K`: one ACCIONES row per item waiting for a decision
 * and one TAREAS row per live item. The title is read inside `materialize`,
 * which the search calls only after the authority accepts the candidate.
 * @param items - the live board items the requester may read.
 * @param spaceTitles - display title per Space id, for the destination line.
 * @returns the catalog.
 */
export function boardCatalog(
  items: readonly CtrlKBoardRow[],
  spaceTitles: ReadonlyMap<string, string>,
): SearchCatalog {
  return {
    id: 'faberloom.board',
    list(): readonly SearchCandidate[] {
      const candidates: SearchCandidate[] = []
      for (const item of items) {
        if (!liveBoardItem(item)) continue
        const spaceTitle = item.spaceId === null ? undefined : spaceTitles.get(item.spaceId)
        const scope = { spaceId: item.spaceId, companyId: item.companyId, agentId: item.assigneeId }
        if (awaitsDecision(item)) {
          candidates.push({
            id: `action:${item.id}`,
            group: 'ACCIONES',
            scope,
            destination: {
              mode: 'control',
              control: 'P13',
              label: 'Abre el caso con Decidir',
              spaceId: item.spaceId,
              resourceId: item.id,
            },
            requiresGrant: item.actionType,
            keywords: [item.actionType, ...spaceTitle === undefined ? [] : [spaceTitle]],
            materialize: () => ({ title: item.title }),
          })
        }
        candidates.push({
          id: `task:${item.id}`,
          group: 'TAREAS',
          scope,
          destination: {
            mode: 'view',
            control: 'P13',
            label: spaceTitle === undefined ? 'Mesa · Sin espacio' : `Mesa · ${spaceTitle}`,
            spaceId: item.spaceId,
            resourceId: item.id,
          },
          keywords: spaceTitle === undefined ? [] : [spaceTitle],
          materialize: () => ({ title: item.title }),
        })
      }
      return candidates
    },
  }
}

/**
 * The date one mailbox row shows in its destination line. An unparseable header
 * contributes nothing instead of a guess.
 * @param date - the `Date` header.
 * @returns the short Spanish day, or an empty string.
 */
function mailDay(date: string | null): string {
  if (date === null || date.length === 0) return ''
  const at = Date.parse(date)
  if (Number.isNaN(at)) return ''
  return new Date(at).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * The mail side of `Ctrl+K`: one TAREAS row per envelope the owner's inbox
 * already listed. The mailbox read happens before the search, by owner, so a
 * thread of another identity is never in this list.
 * @param rows - envelopes the inbox read returned.
 * @returns the catalog.
 */
export function mailCatalog(rows: readonly FaberLoomInboxRow[]): SearchCatalog {
  return {
    id: 'faberloom.mail',
    list(): readonly SearchCandidate[] {
      const candidates: SearchCandidate[] = []
      for (const row of rows) {
        const sender = row.from ?? row.account ?? 'cuenta'
        const day = mailDay(row.date)
        const subject = row.subject ?? '(sin asunto)'
        candidates.push({
          id: `mail:${row.id}`,
          group: 'TAREAS',
          scope: {},
          destination: {
            mode: 'view',
            control: 'correo',
            label: day.length === 0 ? `Correo · ${sender}` : `Correo · ${sender} · ${day}`,
            spaceId: null,
            resourceId: row.id,
          },
          keywords: [sender, ...row.to === null ? [] : [row.to]],
          materialize: () => ({ title: subject }),
        })
      }
      return candidates
    },
  }
}

/**
 * The file side of `Ctrl+K`: one ARCHIVOS row per file of every Space the
 * requester may open. A Space outside that set is never asked for its files.
 * @param spaces - Spaces the requester may open.
 * @param listFiles - reads one Space's file metadata.
 * @returns the catalog.
 */
export function spaceFilesCatalog(
  spaces: readonly CtrlKSpaceName[],
  listFiles: (spaceId: string) => Promise<readonly CtrlKFile[]>,
): SearchCatalog {
  return {
    id: 'faberloom.files',
    async list(): Promise<readonly SearchCandidate[]> {
      const candidates: SearchCandidate[] = []
      for (const space of spaces) {
        for (const file of await listFiles(space.id)) {
          candidates.push({
            id: `file:${file.id}`,
            group: 'ARCHIVOS',
            scope: { spaceId: space.id },
            destination: {
              mode: 'view',
              control: 'archivo',
              label: `${space.title} › Documentos`,
              spaceId: space.id,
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
 * The session side of `Ctrl+K`: one SESIONES row per Session whose work
 * directory belongs to one of the requester's Spaces. The title is folded
 * inside `materialize`, after authority; a Session with no resolvable Space is
 * dropped rather than offered unowned.
 * @param sessions - the session-query engine reads.
 * @param spaceOf - maps one session to its Space id, or null to drop it.
 * @returns the catalog.
 */
export function sessionCatalog(
  sessions: SessionTitleSource,
  spaceOf: (session: SessionListing) => string | null,
): SearchCatalog {
  return {
    id: 'faberloom.sessions',
    async list(): Promise<readonly SearchCandidate[]> {
      const candidates: SearchCandidate[] = []
      for (const session of await sessions.listSessions()) {
        const spaceId = spaceOf(session)
        if (spaceId === null) continue
        const sessionId = session.header.id
        candidates.push({
          id: `session:${sessionId}`,
          group: 'SESIONES',
          scope: { spaceId },
          destination: {
            mode: 'view',
            control: 'sesion',
            label: 'Frase en la conversación del espacio',
            spaceId,
            resourceId: sessionId,
          },
          materialize: async () => {
            const title = await sessions.readTitle(sessionId)
            return { title: title?.title ?? 'Sesión sin título' }
          },
        })
      }
      return candidates
    },
  }
}

/** One Configurar destination every Space carries. */
interface CtrlKConfigSection {
  /** Row label without the Space name. */
  readonly title: string
  /** Grey destination line. */
  readonly where: string
  /** Whether the row needs the administration role. */
  readonly adminOnly: boolean
}

/** The Configurar destinations the surface opens, in the brief's order. */
const CONFIG_SECTIONS: readonly CtrlKConfigSection[] = [
  { title: 'Plantilla de proforma', where: 'Configurar › Lo que sabe el espacio', adminOnly: false },
  { title: 'Permisos del espacio', where: 'Configurar › Permisos', adminOnly: false },
  { title: 'Conexiones', where: 'Configurar › Conexiones', adminOnly: true },
  { title: 'Agentes y skills', where: 'Configurar › Agentes y skills', adminOnly: true },
]

/**
 * The Configurar side of `Ctrl+K`: the Space sections every member reaches and
 * the administration sections only an administrator receives.
 * @param spaces - Spaces the requester may open.
 * @returns the catalog.
 */
export function configCatalog(spaces: readonly CtrlKSpaceName[]): SearchCatalog {
  return {
    id: 'faberloom.config',
    list(): readonly SearchCandidate[] {
      const candidates: SearchCandidate[] = []
      for (const section of CONFIG_SECTIONS) {
        if (section.adminOnly) {
          candidates.push({
            id: `config:${section.title}`,
            group: 'CONFIGURAR',
            scope: { adminOnly: true },
            destination: {
              mode: 'view',
              control: 'configurar',
              label: section.where,
              spaceId: null,
              resourceId: section.title,
            },
            materialize: () => ({ title: section.title }),
          })
          continue
        }
        for (const space of spaces) {
          candidates.push({
            id: `config:${space.id}:${section.title}`,
            group: 'CONFIGURAR',
            scope: { spaceId: space.id },
            destination: {
              mode: 'view',
              control: 'configurar',
              label: section.where,
              spaceId: space.id,
              resourceId: section.title,
            },
            materialize: () => ({ title: `${section.title} · ${space.title}` }),
          })
        }
      }
      return candidates
    },
  }
}

/**
 * Project one authorized row onto the wire row the dialog prints.
 * @param row - the row the search returned.
 * @returns the wire row.
 */
function wireRow(row: SearchResultRow): FaberLoomSearchRow {
  return {
    id: row.id,
    group: row.group,
    title: row.title,
    fragment: row.fragment,
    where: row.destination.label,
    blockedReason: row.blocked?.reason ?? null,
  }
}

/**
 * Project the search answer onto the wire groups, preserving presentation order.
 * @param groups - the five groups the search returned.
 * @returns the wire groups.
 */
function wireGroups(groups: readonly SearchGroupResult[]): readonly FaberLoomSearchGroup[] {
  return groups.map(group => ({
    group: group.group,
    label: group.label,
    count: group.count,
    truncated: group.truncated,
    results: group.results.map(wireRow),
  }))
}

/** The answer for a reference the service does not hold. */
function expiredAnswer(): FaberLoomSearchOpenResult {
  return {
    status: 'REVOKED',
    control: null,
    mode: null,
    label: null,
    resourceId: null,
    spaceId: null,
    reason: EXPIRED_REASON,
    code: 'SEARCH_RESULT_EXPIRED',
  }
}

/**
 * The catalogs one search runs over. The view resolves the board, mail, file,
 * session, and Configurar sources from the requester's own authority, so the
 * set is built per call and never rests between requests.
 * @param requester - the identity the search runs for.
 * @returns the mounted catalogs.
 */
export type CtrlKCatalogSource = (requester: SearchRequester) => readonly SearchCatalog[] | Promise<readonly SearchCatalog[]>

/** Construction options of the projection. */
export interface CtrlKSearchOptions {
  /** The access service that answers grant checks. */
  readonly grants: SearchGrantChecker
  /** The catalogs one search runs over, resolved per requester. */
  readonly catalogs: CtrlKCatalogSource
  /** Most rows one group returns. */
  readonly groupLimit?: number
}

/**
 * The `Ctrl+K` half of the view service: it searches for one requester, keeps
 * the targets that search authorized, and revalidates one of them when the
 * person opens it.
 */
export class CtrlKSearch {
  private readonly engine: FaberLoomSearch
  private readonly catalogs: CtrlKCatalogSource
  private readonly targets = new Map<string, Map<string, SearchTarget>>()
  private pending: Promise<unknown> = Promise.resolve()

  /**
   * @param options - the grant check and the catalogs to mount per search.
   */
  constructor(options: CtrlKSearchOptions) {
    this.engine = new FaberLoomSearch({
      grants: options.grants,
      ...options.groupLimit === undefined ? {} : { groupLimit: options.groupLimit },
    })
    this.catalogs = options.catalogs
  }

  /**
   * Search every catalog for one phrase and one requester.
   *
   * One engine owns the recent phrases, so the catalogs of one search are
   * mounted only for that search and removed afterwards; searches run in
   * sequence, so one phrase never sees another's catalogs.
   * @param requester - the identity the search runs for.
   * @param phrase - the phrase typed in the dialog.
   * @returns the five wire groups, with nothing the requester cannot open.
   */
  async search(requester: SearchRequester, phrase: string): Promise<FaberLoomSearchPage> {
    return await this.serialize(async () => {
      const catalogs = await this.catalogs(requester)
      const disposers = catalogs.map(catalog => this.engine.register(catalog))
      try {
        const results = await this.engine.search(requester, phrase)
        this.remember(requester, results.groups.flatMap(group => group.results))
        return { query: results.query, groups: wireGroups(results.groups) }
      } finally {
        for (const dispose of disposers) dispose()
      }
    })
  }

  /**
   * Revalidate one row against the requester's current authority and answer
   * where it goes.
   * @param requester - the identity the search ran for.
   * @param ref - the row or recent target being opened.
   * @returns the destination, the lock reason, or the typed revocation.
   */
  async open(requester: SearchRequester, ref: FaberLoomSearchTargetRef): Promise<FaberLoomSearchOpenResult> {
    if (!GROUP_IDS.has(ref.group)) return expiredAnswer()
    const target = this.targets.get(requesterKey(requester))?.get(targetKey(ref))
    if (target === undefined) return expiredAnswer()
    const outcome = await this.engine.open(requester, target)
    if (outcome.status === 'OPENED') {
      return {
        status: 'OPENED',
        control: outcome.destination.control,
        mode: outcome.destination.mode,
        label: outcome.destination.label,
        resourceId: outcome.destination.resourceId,
        spaceId: outcome.destination.spaceId,
        reason: null,
        code: null,
      }
    }
    if (outcome.status === 'BLOCKED') {
      return {
        status: 'BLOCKED',
        control: null,
        mode: null,
        label: null,
        resourceId: null,
        spaceId: null,
        reason: outcome.reason,
        code: null,
      }
    }
    return {
      status: 'REVOKED',
      control: null,
      mode: null,
      label: null,
      resourceId: null,
      spaceId: null,
      reason: outcome.reason,
      code: outcome.code,
    }
  }

  /**
   * List the requester's recent phrases, filtered against current authority.
   * @param requester - the identity the search runs for.
   * @returns usable phrases, newest first.
   */
  async recent(requester: SearchRequester): Promise<readonly FaberLoomSearchRecentRow[]> {
    const entries = await this.engine.recent(requester)
    this.remember(requester, entries.flatMap(entry => entry.targets))
    return entries.map(entry => ({ query: entry.query, at: entry.at, count: entry.count }))
  }

  /**
   * Run one operation after the previous one finished, so the catalogs mounted
   * for one phrase are removed before the next phrase mounts its own.
   * @param run - the operation.
   * @returns the operation's result.
   */
  private serialize<T>(run: () => Promise<T>): Promise<T> {
    const next = this.pending.then(run, run)
    this.pending = next.then(() => undefined, () => undefined)
    return next
  }

  /**
   * Keep the targets one authorized answer produced, so opening a row can only
   * reference a target this service already decided about.
   * @param requester - the identity the answer was produced for.
   * @param rows - the rows or targets the answer carries.
   */
  private remember(requester: SearchRequester, rows: readonly SearchTarget[]): void {
    const key = requesterKey(requester)
    const cache = this.targets.get(key) ?? new Map<string, SearchTarget>()
    for (const row of rows) cache.set(targetKey(row), row)
    while (cache.size > TARGETS_PER_REQUESTER) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) break
      cache.delete(oldest)
    }
    this.targets.delete(key)
    this.targets.set(key, cache)
    while (this.targets.size > TARGET_CACHE_LIMIT) {
      const oldest = this.targets.keys().next().value
      if (oldest === undefined) break
      this.targets.delete(oldest)
    }
  }
}
