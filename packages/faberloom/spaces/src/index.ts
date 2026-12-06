/**
 * Native product spaces (`ctx.faberloomSpaces`): thematic spaces, sub-spaces,
 * configurable inheritance with explicit exclusions, the isolated personal
 * scope, opaque work-directory references, audience preview, and console-role
 * access control. Records are durable through `ctx.storageDomain`; reads are
 * synchronous from memory and writes resolve after durability.
 * @module @deepseek-ai/dsh-faberloom-spaces
 */

import { createHash, randomUUID } from 'node:crypto'
import { Context, Service } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { spacesDomainSpec, type InheritanceRecordShape, type SpaceFileRecord, type SpaceLinkRecord, type SpaceMemoryRecord, type SpaceRecord } from './spec.ts'
import {
  decideInheritance,
  inheritanceCovers,
  inheritanceFingerprint,
  validateInheritanceScope,
  InheritanceError,
  type InheritanceKind,
  type InheritanceRecord,
} from './inheritance.ts'
import type { Domain, KvTable } from '@deepseek-ai/dsh-storage-domain'
// Type-only: pulls the shares service's Context merge for the access check.
import type {} from '@deepseek-ai/dsh-faberloom-shares'
import {
  resolveSpaceContributions,
  type ContributionResolution,
  type ParentChangeImpact,
  type SpaceContribution,
} from './resolve.ts'
import type {
  CreateSpaceInput,
  FaberLoomAgentPermission,
  FaberLoomSpaceLink,
  FaberLoomSpaceMemory,
  FaberLoomMemoryVisibility,
  EffectiveContext,
  EffectiveContextConflict,
  FaberLoomSpace,
  FaberLoomSpaceId,
  ImportSharedSpaceInput,
  LinkPreview,
  PersonalScope,
  SpaceActor,
  SpaceContext,
  SpaceFile,
  SpaceEntryRef,
  SpaceFileContent,
  SpaceFileInput,
  SpaceIndex,
  SpaceIndexEntry,
  SpaceMatch,
  SpaceReference,
  SpaceSource,
  SpaceInheritanceApprovalInput,
  UpdateSpaceInput,
  WorkdirReference,
} from './types.ts'

export * from './inheritance.ts'

/** Largest file this slice stores inline in the domain (1 MiB). */
const MAX_FILE_BYTES = 1_000_000

/** Largest total text read out of a Space's attached files for the index. */
const MAX_INDEX_FILE_BYTES = 50_000

/** Media types whose bytes are read as ranking text. */
const INDEX_TEXT_MEDIA = /^text\/|^application\/(json|xml)$|\+json$|\+xml$/

/** Score added when a query token matches the space title. */
const TITLE_WEIGHT = 3

/** Score added when a query token matches a space context value or memory entry. */
const CONTEXT_WEIGHT = 2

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
 * Split a query into folded, non-empty terms.
 * @param query - the raw query text.
 * @returns the folded terms.
 */
function normalizeTerms(query: string): string[] {
  return foldText(query).split(/[^\p{L}\p{N}]+/u).filter(token => token.length > 0)
}

/** The space fields the lexical ranker scores. */
type SpaceScoreTarget = { title: string; context: SpaceContext }

/**
 * The subset of the optional `ctx.faberloomContext` service the spaces service
 * reads to enrich cross-Space results. Declared structurally so spaces stays
 * independent of the context package; when the service is absent, no curated
 * entries contribute and every result keeps its map-and-memory behavior.
 */
interface ContextEntriesSource {
  /**
   * List the Space's curated entries the actor may read, newest first.
   * @param actor - the acting identity.
   * @param spaceId - the Space whose entries are read.
   * @returns the visible entries of that Space.
   */
  listForSpace(actor: SpaceActor, spaceId: string): Promise<readonly SpaceEntryRef[]>
  /**
   * List every curated entry the actor may read, each carrying its Space id, so
   * a search reads the actor's entries once instead of once per Space.
   * @param actor - the acting identity.
   * @returns the visible entries across Spaces.
   */
  list(actor: SpaceActor): Promise<readonly (SpaceEntryRef & { readonly spaceId: string | null })[]>
}

/**
 * Score one space against the query terms: each term contributes the title
 * weight for a title hit and the context weight for a context-map, curated
 * context-entry, or memory hit.
 * @param target - the space title and context map to score.
 * @param memoryText - the folded text of the space's effective memory.
 * @param entriesText - the folded text of the space's curated context entries.
 * @param tokens - the folded query terms.
 * @returns the total score and the matched field names.
 */
function scoreSpace(
  target: SpaceScoreTarget,
  memoryText: string,
  entriesText: string,
  tokens: readonly string[],
): { score: number; reasons: string[] } {
  const title = foldText(target.title)
  const context = foldText(Object.values(target.context).join(' '))
  const memory = foldText(memoryText)
  const entries = foldText(entriesText)
  let score = 0
  const reasons = new Set<string>()
  for (const token of tokens) {
    if (title.includes(token)) { score += TITLE_WEIGHT; reasons.add('title') }
    if (context.includes(token)) { score += CONTEXT_WEIGHT; reasons.add('context') }
    if (memory.includes(token)) { score += CONTEXT_WEIGHT; reasons.add('memory') }
    if (entries.includes(token)) { score += CONTEXT_WEIGHT; reasons.add('context-entries') }
  }
  return { score, reasons: [...reasons] }
}

/**
 * The built-in lexical ranker, used when no `ctx.spaceIndex` provider is
 * mounted. It scores each entry and orders by score, then most recent first.
 * @param entries - readable candidate entries.
 * @param query - free-text query; an empty query lists recent entries.
 * @param limit - most matches to return.
 * @returns matches, best score first, then most recent first.
 */
function rankLexically(entries: readonly SpaceIndexEntry[], query: string, limit: number): SpaceMatch[] {
  const tokens = normalizeTerms(query)
  const scored: { match: SpaceMatch; createdAt: string }[] = entries.map((entry) => {
    const { score, reasons } = scoreSpace(entry, entry.memory, entry.contextEntries, tokens)
    return { match: { id: entry.id, title: entry.title, score, reasons }, createdAt: entry.createdAt }
  })
  const matches = tokens.length > 0 ? scored.filter(entry => entry.match.score > 0) : scored
  matches.sort((left, right) => right.match.score - left.match.score || right.createdAt.localeCompare(left.createdAt))
  return matches.slice(0, Math.max(0, limit)).map(entry => entry.match)
}

export type * from './types.ts'
export * from './resolve.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomSpaces: FaberLoomSpaces
    /**
     * Optional ranker a deployment may mount to replace the built-in lexical
     * ranking. The spaces service reads it through `ctx.get`; when absent it
     * falls back to the lexical ranker.
     */
    spaceIndex: SpaceIndex
  }
}

/** Map one durable record to the consumer-facing space. */
function toSpace(id: FaberLoomSpaceId, record: SpaceRecord): FaberLoomSpace {
  return {
    id,
    ownerId: record.ownerId,
    companyId: record.companyId ?? undefined,
    title: record.title,
    parentId: record.parentId ?? undefined,
    inheritContext: record.inheritContext,
    excluded: record.excluded,
    members: record.members,
    context: record.context,
    prompt: record.prompt,
    sources: record.sources,
    agentId: record.agentId ?? undefined,
    workspaceId: record.workspaceId ?? undefined,
    agentPermissions: record.agentPermissions,
    agentPermissionHistory: [...record.agentPermissionHistory],
    archived: record.archived,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    version: record.version,
  }
}

/** Map one durable memory record to the consumer-facing entry. */
function toMemory(id: string, record: SpaceMemoryRecord): FaberLoomSpaceMemory {
  return {
    id,
    spaceIds: record.spaceIds,
    text: record.text,
    sessionId: record.sessionId,
    visibility: record.visibility,
    origin: record.origin,
    approvedAt: record.approvedAt,
    createdAt: record.createdAt,
  }
}

/** Map one durable file record to its metadata. */
function toFile(id: string, record: SpaceFileRecord): SpaceFile {
  return {
    id,
    spaceId: record.spaceId,
    name: record.name,
    mediaType: record.mediaType,
    size: record.size,
    sha256: record.sha256,
    createdAt: record.createdAt,
  }
}

/** Build the model-facing directive for one commercial source. */
function directiveFor(source: SpaceSource): string {
  if (source.kind === 'mwt-company') {
    return `Directiva MWT: consulta el MCP de MWT.ONE para la empresa ${source.id} y usa precios y condiciones vigentes; no uses valores copiados ni en cache.`
  }
  if (source.kind === 'mwt-client') {
    return `Directiva MWT: consulta el MCP de MWT.ONE para el cliente ${source.id} (pedidos, condiciones y permisos) antes de actuar.`
  }
  return `Directiva MWT: consulta el MCP de MWT.ONE para el SKU ${source.id} (precio y disponibilidad vigentes).`
}

/** Reject a company source outside a non-admin actor's company scope. */
function assertSourcesAllowed(actor: SpaceActor, sources: readonly SpaceSource[]): SpaceSource[] {
  for (const source of sources) {
    if (source.kind !== 'mwt-company' || actor.role === 'admin') continue
    if (actor.companyId === undefined || source.id !== actor.companyId) {
      throw new Error('faberloom: source company outside the identity scope')
    }
  }
  return sources.map(source => ({ ...source }))
}

/** Whether the actor's company scope admits the record's company. */
function tenantAdmits(record: SpaceRecord, actor: SpaceActor): boolean {
  if (record.companyId === null) return true
  if (actor.role === 'admin') return true
  // A caller with no company scope cannot prove it belongs to a company-scoped
  // Space. Single-tenant deployments create their Spaces with `companyId: null`,
  // so this denies only a record that was explicitly scoped to another company.
  if (actor.companyId === undefined) return false
  return record.companyId === actor.companyId
}

/** Whether one identity may read a space: tenant scope, then admin/owner/member. */
function canRead(record: SpaceRecord, actor: SpaceActor): boolean {
  if (!tenantAdmits(record, actor)) return false
  if (actor.role === 'admin') return true
  return record.ownerId === actor.id || record.members.includes(actor.id)
}

/**
 * Whether one identity may mutate a space: tenant scope, then admin or owner.
 * A console read-only role still manages its own spaces: a space is the user's
 * own container, not company data.
 */
function canManage(record: SpaceRecord, actor: SpaceActor): boolean {
  if (!tenantAdmits(record, actor)) return false
  return actor.role === 'admin' || record.ownerId === actor.id
}

/**
 * The product spaces service. It owns the durable space records, the effective
 * context resolution, the personal scope, the opaque work-directory
 * references, and console-role access control; every operation carries the
 * authenticated actor.
 */
export class FaberLoomSpaces extends Service {
  static inject = ['storageDomain']

  private domainPromise: Promise<Domain<typeof spacesDomainSpec>> | undefined

  /**
   * @param ctx - Cordis context owning the service fiber.
   */
  constructor(ctx: Context) {
    super(ctx, 'faberloomSpaces')
  }

  /** Open the spaces domain once and keep its handle. */
  private domain(): Promise<Domain<typeof spacesDomainSpec>> {
    this.domainPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(spacesDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.spacesDomainClose')
      return domain
    })()
    return this.domainPromise
  }

  /** The spaces table handle. */
  private async table(): Promise<KvTable<FaberLoomSpaceId, SpaceRecord>> {
    return (await this.domain()).table('spaces')
  }

  /** The attached-files table handle. */
  private async files(): Promise<KvTable<string, SpaceFileRecord>> {
    return (await this.domain()).table('files')
  }

  /** The space-scoped memory table handle. */
  private async memory(): Promise<KvTable<string, SpaceMemoryRecord>> {
    return (await this.domain()).table('memory')
  }

  /** The Space-link table handle. */
  private async linkTable(): Promise<KvTable<string, SpaceLinkRecord>> {
    return (await this.domain()).table('links')
  }

  /** The parent→child inheritance table handle. */
  private async inheritanceTable(): Promise<KvTable<string, InheritanceRecordShape>> {
    return (await this.domain()).table('inheritances')
  }

  /** Read a record or fail loud. */
  private async requireRecord(id: FaberLoomSpaceId): Promise<{ table: KvTable<FaberLoomSpaceId, SpaceRecord>; record: SpaceRecord }> {
    const table = await this.table()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: space ${id} not found`)
    return { table, record }
  }

  /** Whether the actor may read a space: tenant scope first, then owner/member/admin or a `view` grant. */
  private async mayRead(id: FaberLoomSpaceId, record: SpaceRecord, actor: SpaceActor): Promise<boolean> {
    if (!tenantAdmits(record, actor)) return false
    if (canRead(record, actor)) return true
    const shares = this.ctx.get('faberloomShares')
    return shares !== undefined && await shares.can(actor.id, record.ownerId, { kind: 'space', id }, 'view')
  }

  /** Whether the actor may manage a space: tenant scope first, then owner/admin or a `manage-members` grant. */
  private async mayManage(id: FaberLoomSpaceId, record: SpaceRecord, actor: SpaceActor): Promise<boolean> {
    if (!tenantAdmits(record, actor)) return false
    if (canManage(record, actor)) return true
    const shares = this.ctx.get('faberloomShares')
    return shares !== undefined && await shares.can(actor.id, record.ownerId, { kind: 'space', id }, 'manage-members')
  }

  /** Whether the actor holds one explicit Space grant on this record. */
  private async hasGrant(
    id: FaberLoomSpaceId,
    record: SpaceRecord,
    actor: SpaceActor,
    permission: 'create-subspace' | 'move-space',
  ): Promise<boolean> {
    if (!tenantAdmits(record, actor)) return false
    const shares = this.ctx.get('faberloomShares')
    return shares !== undefined && await shares.can(actor.id, record.ownerId, { kind: 'space', id }, permission)
  }

  /**
   * Create one space owned by the actor, scoped to its company, under an
   * optional parent the actor manages or holds `create-subspace` on. Every
   * identity may create its own root space, including a console read-only role.
   * @param actor - the acting identity.
   * @param input - title and optional parent.
   * @returns the created space.
   */
  async create(actor: SpaceActor, input: CreateSpaceInput): Promise<FaberLoomSpace> {
    const table = await this.table()
    if (input.parentId !== undefined) {
      const parent = table.get(input.parentId)
      if (parent === undefined) throw new Error(`faberloom: parent space ${input.parentId} not found`)
      const allowed = await this.mayManage(input.parentId, parent, actor)
        || await this.hasGrant(input.parentId, parent, actor, 'create-subspace')
      if (!allowed) throw new Error('faberloom: identity cannot create a sub-space here')
    }
    const now = new Date().toISOString()
    const id = brandString<FaberLoomSpaceId>(randomUUID())
    const record: SpaceRecord = {
      ownerId: actor.id,
      companyId: actor.companyId ?? null,
      title: input.title,
      parentId: input.parentId ?? null,
      inheritContext: input.inheritContext ?? true,
      excluded: [],
      members: [],
      context: {},
      prompt: input.prompt ?? '',
      sources: [],
      agentId: input.agentId ?? null,
      workspaceId: input.workspaceId ?? null,
      agentPermissions: {},
      agentPermissionHistory: [],
      archived: false,
      createdAt: now,
      updatedAt: now,
      version: 1,
    }
    if (input.inheritApproval !== undefined && record.parentId !== null) {
      if (table.get(record.parentId)?.ownerId !== actor.id) {
        throw new Error('faberloom: only the parent owner approves inheritance')
      }
    }
    await table.put(id, record)
    if (record.parentId !== null && record.inheritContext) {
      const requested = await this.requestInheritance(actor, id, input.inheritApproval ?? {
        purpose: 'Heredar contexto y memoria del padre',
        kinds: ['context', 'memory'],
      })
      if (input.inheritApproval !== undefined) {
        await this.approveInheritance(actor, requested.id, {
          kind: 'approve',
          expectedRevision: requested.revision,
          expectedFingerprint: inheritanceFingerprint(requested),
          ...(input.inheritApproval.kinds === undefined ? {} : { kinds: input.inheritApproval.kinds }),
          ...(input.inheritApproval.fields === undefined ? {} : { fields: input.inheritApproval.fields }),
          ...(input.inheritApproval.validUntil === undefined ? {} : { validUntil: input.inheritApproval.validUntil }),
        })
      }
    }
    return toSpace(id, record)
  }

  /**
   * Materialize a Space another identity shared, under the remote id so the
   * imported record resolves the same `view`/`manage-members` grants. Idempotent:
   * an existing record is returned untouched, so a repeated sync never clobbers
   * the member's own state. The record is owned by the publisher, so the member
   * can never manage or delete it, and it is never a sub-space of a local parent.
   * @param input - remote id, publisher email, title, and the shared context.
   * @returns the imported (or already present) space.
   */
  async importShared(input: ImportSharedSpaceInput): Promise<FaberLoomSpace> {
    const table = await this.table()
    const id = brandString<FaberLoomSpaceId>(input.id)
    const existing = table.get(id)
    if (existing !== undefined) {
      // A later sync may carry the sidebar Workspace the earlier import lacked;
      // bind it without touching the rest of the member's record.
      if (input.workspaceId !== undefined && existing.workspaceId === null) {
        const bound: SpaceRecord = {
          ...existing,
          workspaceId: input.workspaceId,
          updatedAt: new Date().toISOString(),
          version: existing.version + 1,
        }
        await table.update(id, () => bound)
        return toSpace(id, bound)
      }
      return toSpace(id, existing)
    }
    const now = new Date().toISOString()
    const record: SpaceRecord = {
      ownerId: input.ownerId,
      companyId: null,
      title: input.title,
      parentId: null,
      inheritContext: false,
      excluded: [],
      members: [],
      context: { ...(input.context ?? {}) },
      prompt: '',
      sources: [],
      agentId: null,
      workspaceId: input.workspaceId ?? null,
      agentPermissions: {},
      agentPermissionHistory: [],
      archived: false,
      createdAt: now,
      updatedAt: now,
      version: 1,
    }
    await table.put(id, record)
    return toSpace(id, record)
  }

  /**
   * List the spaces the actor may read, oldest first.
   * @param actor - the acting identity.
   * @returns the readable spaces.
   */
  async list(actor: SpaceActor): Promise<FaberLoomSpace[]> {
    const table = await this.table()
    const out: FaberLoomSpace[] = []
    for (const [id, record] of table.entries()) {
      if (await this.mayRead(id, record, actor)) out.push(toSpace(id, record))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Read one space the actor may see.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns the space.
   * @throws when the space is absent or not readable.
   */
  async get(actor: SpaceActor, id: FaberLoomSpaceId): Promise<FaberLoomSpace> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    return toSpace(id, record)
  }

  /**
   * Report whether the actor may manage one readable space. Reading is not
   * enough to rename, delete, or publish into it.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns true when the actor owns the space or holds a managing grant.
   * @throws when the space is absent or not readable.
   */
  async canManage(actor: SpaceActor, id: FaberLoomSpaceId): Promise<boolean> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    return await this.mayManage(id, record, actor)
  }

  /**
   * Read what one Space declares for one agent. An agent without a declaration
   * is `propone`: the Space asks before acting.
   * @param actor - the acting identity.
   * @param id - space id.
   * @param agentId - agent whose level is read.
   * @returns the declared level.
   */
  async agentPermission(actor: SpaceActor, id: FaberLoomSpaceId, agentId: string): Promise<FaberLoomAgentPermission> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    return record.agentPermissions[agentId] ?? 'propone'
  }

  /**
   * Declare what one agent may do in one Space. `automatico` lets the agent run
   * the Space's internal work unattended; an effect that leaves the product
   * still needs its own grant, so the declaration never widens an outside
   * action. Lowering the level to `propone` removes the Space's authority to run
   * its routines; the caller pauses them and reports how many.
   * @param actor - the acting identity.
   * @param id - space id.
   * @param agentId - agent whose level changes.
   * @param level - the new level.
   * @returns the updated space.
   */
  async setAgentPermission(
    actor: SpaceActor,
    id: FaberLoomSpaceId,
    agentId: string,
    level: FaberLoomAgentPermission,
  ): Promise<FaberLoomSpace> {
    const { table, record } = await this.requireRecord(id)
    if (!await this.mayManage(id, record, actor)) throw new Error('faberloom: identity cannot manage this space')
    if (agentId.trim().length === 0) throw new Error('faberloom: an agent permission needs an agent')
    const next: SpaceRecord = {
      ...record,
      agentPermissions: { ...record.agentPermissions, [agentId]: level },
      agentPermissionHistory: [
        ...record.agentPermissionHistory,
        { agentId, level, at: new Date().toISOString(), by: actor.id },
      ],
      updatedAt: new Date().toISOString(),
      version: record.version + 1,
    }
    await table.update(id, () => next)
    return toSpace(id, next)
  }

  /**
   * List the Spaces linked to this one, in both directions, keeping only links
   * whose other side this identity may still read.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns the links of this Space.
   */
  async listLinks(actor: SpaceActor, id: FaberLoomSpaceId): Promise<readonly FaberLoomSpaceLink[]> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    const table = await this.linkTable()
    const spaces = await this.table()
    const out: FaberLoomSpaceLink[] = []
    for (const [linkId, link] of table.entries()) {
      if (!link.spaceIds.includes(id)) continue
      const otherId = link.spaceIds[0] === id ? link.spaceIds[1] : link.spaceIds[0]
      const other = spaces.get(otherId)
      if (other === undefined || !await this.mayRead(otherId, other, actor)) continue
      out.push({ id: linkId, spaceIds: link.spaceIds, createdAt: link.createdAt })
    }
    return out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
  }

  /**
   * Link this Space to another one this identity can read, so both tableros
   * list what the other offers. The initiating Space must be manageable; the
   * other side may be a Space another member shared, and is only readable when
   * the actor already holds that access. Repeating the same link changes
   * nothing.
   * @param actor - the acting identity.
   * @param id - the Space whose tablero initiates the link.
   * @param otherId - the Space to connect.
   * @returns the links of `id`.
   */
  async link(actor: SpaceActor, id: FaberLoomSpaceId, otherId: FaberLoomSpaceId): Promise<readonly FaberLoomSpaceLink[]> {
    if (id === otherId) throw new Error('faberloom: a space cannot be linked to itself')
    const { record } = await this.requireRecord(id)
    const other = await this.requireRecord(otherId)
    if (!await this.mayManage(id, record, actor)) throw new Error('faberloom: identity cannot manage this space')
    if (!await this.mayRead(otherId, other.record, actor)) throw new Error('faberloom: identity cannot read the linked space')
    const table = await this.linkTable()
    const pair = [id, otherId].sort() as [FaberLoomSpaceId, FaberLoomSpaceId]
    const linkId = pair.join('|')
    if (table.get(linkId) === undefined) {
      await table.put(linkId, { ownerId: record.ownerId, spaceIds: pair, createdAt: new Date().toISOString() })
    }
    return await this.listLinks(actor, id)
  }

  /**
   * Remove one link between two Spaces the actor manages. Removing a link that
   * does not exist changes nothing.
   * @param actor - the acting identity.
   * @param id - one space.
   * @param otherId - the other space.
   * @returns the remaining links of `id`.
   */
  async unlink(actor: SpaceActor, id: FaberLoomSpaceId, otherId: FaberLoomSpaceId): Promise<readonly FaberLoomSpaceLink[]> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayManage(id, record, actor)) throw new Error('faberloom: identity cannot manage this space')
    const table = await this.linkTable()
    await table.delete([id, otherId].sort().join('|'))
    return await this.listLinks(actor, id)
  }

  /**
   * Apply a mutable patch to one space the actor may manage. A grantee without
   * `manage-members` may change only `parentId`, and only with `move-space` on
   * this Space plus `create-subspace` on the destination.
   * @param actor - the acting identity.
   * @param id - space id.
   * @param patch - fields to change.
   * @returns the updated space.
   */
  async update(actor: SpaceActor, id: FaberLoomSpaceId, patch: UpdateSpaceInput): Promise<FaberLoomSpace> {
    const { table, record } = await this.requireRecord(id)
    const managing = await this.mayManage(id, record, actor)
    const moving = patch.parentId !== undefined && patch.parentId !== record.parentId
    if (!managing) {
      const requested = Object.entries(patch).filter(([, value]) => value !== undefined).map(([key]) => key)
      if (requested.length === 0) return toSpace(id, record)
      if (!moving || requested.some(key => key !== 'parentId')) {
        throw new Error('faberloom: identity cannot manage this space')
      }
      if (!await this.hasGrant(id, record, actor, 'move-space')) {
        throw new Error('faberloom: identity cannot move this space')
      }
    }
    if (patch.parentId !== undefined && patch.parentId !== null) {
      if (patch.parentId === id) throw new Error('faberloom: a space cannot be its own parent')
      const parent = table.get(patch.parentId)
      if (parent === undefined) throw new Error(`faberloom: parent space ${patch.parentId} not found`)
      const targetAllowed = await this.mayManage(patch.parentId, parent, actor)
        || await this.hasGrant(patch.parentId, parent, actor, 'create-subspace')
      if (!targetAllowed) throw new Error('faberloom: identity cannot create a sub-space here')
      let cursorId: FaberLoomSpaceId | undefined = patch.parentId
      while (cursorId !== undefined) {
        if (cursorId === id) throw new Error('faberloom: a space cannot be nested under one of its descendants')
        const cursor = table.get(cursorId)
        cursorId = cursor?.parentId ?? undefined
      }
    }
    const next: SpaceRecord = {
      ...record,
      title: patch.title ?? record.title,
      parentId: patch.parentId === undefined ? record.parentId : patch.parentId,
      inheritContext: patch.inheritContext ?? record.inheritContext,
      excluded: patch.excluded !== undefined ? [...patch.excluded] : record.excluded,
      members: patch.members !== undefined ? [...patch.members] : record.members,
      context: patch.context !== undefined ? { ...patch.context } : record.context,
      sources: patch.sources !== undefined ? assertSourcesAllowed(actor, patch.sources) : record.sources,
      prompt: patch.prompt === undefined ? record.prompt : patch.prompt ?? '',
      agentId: patch.agentId !== undefined ? patch.agentId : record.agentId,
      workspaceId: patch.workspaceId !== undefined ? patch.workspaceId : record.workspaceId,
      updatedAt: new Date().toISOString(),
      version: record.version + 1,
    }
    await table.update(id, () => next)
    if (moving || patch.inheritContext === false) await this.revokeChildInheritances(id, actor)
    if (managing && next.parentId !== null && next.inheritContext
      && (moving || (patch.inheritContext === true && !record.inheritContext))) {
      await this.requestInheritance(actor, id, {
        purpose: 'Heredar contexto y memoria del padre',
        kinds: ['context', 'memory'],
      })
    }
    return toSpace(id, next)
  }

  /** Suspend every inheritance of one child; a later enable creates a new request. */
  private async revokeChildInheritances(descendantId: FaberLoomSpaceId, actor: SpaceActor): Promise<void> {
    const table = await this.inheritanceTable()
    const now = new Date().toISOString()
    for (const [key, row] of [...table.entries()]) {
      if (row.descendantSpaceId !== descendantId || row.state === 'revoked' || row.state === 'rejected') continue
      await table.put(key, {
        ...row,
        kinds: [...row.kinds],
        fields: [...row.fields],
        state: 'revoked',
        revision: row.revision + 1,
        revokedAt: now,
        revokedBy: actor.id,
        updatedAt: now,
      })
    }
  }

  /**
   * Archive one space the actor may manage; the record is kept, out of the active list.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns the archived space.
   */
  async archive(actor: SpaceActor, id: FaberLoomSpaceId): Promise<FaberLoomSpace> {
    const { table, record } = await this.requireRecord(id)
    if (!await this.mayManage(id, record, actor)) throw new Error('faberloom: identity cannot manage this space')
    const next: SpaceRecord = { ...record, archived: true, updatedAt: new Date().toISOString(), version: record.version + 1 }
    await table.update(id, () => next)
    return toSpace(id, next)
  }

  /**
   * Remove one space the actor may manage, together with every file attached to
   * it. Deletion is permanent: the caller removes the space's conversation area.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns `true` when the stored record was deleted.
   * @throws when the space is absent or not manageable.
   */
  async remove(actor: SpaceActor, id: FaberLoomSpaceId): Promise<boolean> {
    const { table, record } = await this.requireRecord(id)
    if (!await this.mayManage(id, record, actor)) throw new Error('faberloom: identity cannot manage this space')
    const files = await this.files()
    for (const [fileId, file] of files.entries()) {
      if (file.spaceId === id) await files.delete(fileId)
    }
    const links = await this.linkTable()
    for (const [linkId, link] of links.entries()) {
      if (link.spaceIds.includes(id)) await links.delete(linkId)
    }
    return await table.delete(id)
  }

  /**
   * Fold duplicate Spaces into one keeper.
   *
   * The keeper keeps its identity and Workspace binding and absorbs the
   * duplicates' members, exclusions, sources, context, prompt, and agent. Memory
   * entries that were attached to a duplicate are re-pointed at the keeper, and
   * its files move with them, so nothing the owner captured becomes invisible.
   * Curated context entries and shared Sessions are not handled here: the caller
   * checks them before merging, because a record keyed to the duplicate would be
   * lost with it.
   * @param actor - the acting identity.
   * @param keeperId - Space that survives.
   * @param duplicates - Spaces to fold into the keeper.
   * @returns the updated keeper.
   * @throws when either side is absent or the actor cannot manage it.
   */
  async merge(
    actor: SpaceActor,
    keeperId: FaberLoomSpaceId,
    duplicates: readonly FaberLoomSpaceId[],
  ): Promise<FaberLoomSpace> {
    const table = await this.table()
    const keeper = table.get(keeperId)
    if (keeper === undefined) throw new Error(`faberloom: space ${keeperId} not found`)
    if (!await this.mayManage(keeperId, keeper, actor)) throw new Error('faberloom: identity cannot manage this space')
    const folded: SpaceRecord[] = []
    for (const id of duplicates) {
      if (id === keeperId) continue
      const record = table.get(id)
      if (record === undefined) continue
      if (!await this.mayManage(id, record, actor)) throw new Error('faberloom: identity cannot manage this space')
      folded.push(record)
    }
    if (folded.length === 0) return toSpace(keeperId, keeper)
    const memory = await this.memory()
    for (const [entryId, record] of memory.entries()) {
      if (!record.spaceIds.some(spaceId => duplicates.includes(spaceId))) continue
      const spaceIds = [...new Set(record.spaceIds.map(spaceId => duplicates.includes(spaceId) ? keeperId : spaceId))]
      await memory.update(entryId, () => ({ ...record, spaceIds }))
    }
    const files = await this.files()
    for (const [fileId, file] of files.entries()) {
      if (!duplicates.includes(file.spaceId)) continue
      await files.update(fileId, () => ({ ...file, spaceId: keeperId }))
    }
    // A link to a folded Space would disappear with it; move it to the keeper
    // so the owner keeps the connection it declared.
    const links = await this.linkTable()
    for (const [linkId, link] of links.entries()) {
      if (!link.spaceIds.some(spaceId => duplicates.includes(spaceId))) continue
      await links.delete(linkId)
      const pair = [...new Set(link.spaceIds.map(spaceId => duplicates.includes(spaceId) ? keeperId : spaceId))]
      if (pair.length < 2) continue
      const mergedPair = pair.sort() as [FaberLoomSpaceId, FaberLoomSpaceId]
      await links.put(mergedPair.join('|'), { ...link, spaceIds: mergedPair })
    }
    // Children of a folded Space follow the keeper; otherwise they become
    // orphans at the root and the sidebar loses their nesting.
    const now = new Date().toISOString()
    // If the keeper itself hangs from a folded Space, it inherits that Space's
    // parent; it must never point at itself or at a deleted row.
    let keeperParentId = keeper.parentId
    const seenParents = new Set<FaberLoomSpaceId>()
    while (keeperParentId !== null && duplicates.includes(keeperParentId) && !seenParents.has(keeperParentId)) {
      seenParents.add(keeperParentId)
      keeperParentId = table.get(keeperParentId)?.parentId ?? null
    }
    for (const [id, record] of table.entries()) {
      if (id === keeperId || record.parentId === null || !duplicates.includes(record.parentId)) continue
      await table.update(id, () => ({
        ...record,
        parentId: keeperId,
        updatedAt: now,
        version: record.version + 1,
      }))
    }
    const context: SpaceContext = {}
    for (const record of folded) Object.assign(context, record.context)
    Object.assign(context, keeper.context)
    const merged: SpaceRecord = {
      ...keeper,
      parentId: keeperParentId,
      members: [...new Set([...keeper.members, ...folded.flatMap(record => record.members)])],
      excluded: [...new Set([...keeper.excluded, ...folded.flatMap(record => record.excluded)])],
      sources: [...new Map([...keeper.sources, ...folded.flatMap(record => record.sources)]
        .map(source => [`${source.kind}:${source.id}`, source])).values()],
      context,
      prompt: keeper.prompt.length > 0 ? keeper.prompt : folded.find(record => record.prompt.length > 0)?.prompt ?? '',
      agentId: keeper.agentId ?? folded.find(record => record.agentId !== null)?.agentId ?? null,
      updatedAt: new Date().toISOString(),
      version: keeper.version + 1,
    }
    await table.update(keeperId, () => merged)
    for (const id of duplicates) {
      if (id !== keeperId) await table.delete(id)
    }
    return toSpace(keeperId, merged)
  }

  /**
   * Attach one memory entry to one or more spaces the actor may read. A
   * sub-space with inheritance on later reads its ancestors' entries too.
   * @param actor - the acting identity.
   * @param text - the remembered text.
   * @param spaceIds - the spaces the entry is attached to.
   * @param sessionId - the Session that captured the entry, when it came from one.
   * @returns the created entry.
   */
  async remember(
    actor: SpaceActor, text: string, spaceIds: readonly FaberLoomSpaceId[], sessionId?: string,
  ): Promise<FaberLoomSpaceMemory> {
    for (const spaceId of spaceIds) {
      const { record } = await this.requireRecord(spaceId)
      if (!await this.mayRead(spaceId, record, actor)) throw new Error('faberloom: space access denied')
    }
    const id = randomUUID()
    const record: SpaceMemoryRecord = {
      ownerId: actor.id,
      spaceIds: [...spaceIds],
      text,
      sessionId: sessionId ?? null,
      visibility: 'shared',
      origin: 'live',
      approvedAt: null,
      createdAt: new Date().toISOString(),
    }
    await (await this.memory()).put(id, record)
    return toMemory(id, record)
  }

  /**
   * Record inherited memory without putting it into the model's experience.
   *
   * The migration that inventories a previous knowledge base keeps the text so
   * a person can curate it, but the model does not read it until that entry is
   * approved. Idempotent per owner, spaces and text, so re-running the import
   * never duplicates a row.
   * @param actor - the acting identity.
   * @param spaceIds - spaces the inherited entry belongs to.
   * @param text - the inherited text.
   * @returns the stored entry, or the one already imported.
   * @throws when the actor cannot read a space, or the text is empty.
   */
  async inheritMemory(
    actor: SpaceActor,
    spaceIds: readonly FaberLoomSpaceId[],
    text: string,
  ): Promise<FaberLoomSpaceMemory> {
    const trimmed = text.trim()
    if (trimmed.length === 0) throw new Error('faberloom: memory text is empty')
    for (const spaceId of spaceIds) {
      const { record } = await this.requireRecord(spaceId)
      if (!await this.mayRead(spaceId, record, actor)) throw new Error('faberloom: space access denied')
    }
    const table = await this.memory()
    for (const [id, record] of table.entries()) {
      if (record.ownerId !== actor.id || record.origin !== 'legacy' || record.text !== trimmed) continue
      if (record.spaceIds.length !== spaceIds.length) continue
      if (!spaceIds.every(spaceId => record.spaceIds.includes(spaceId))) continue
      return toMemory(id, record)
    }
    const id = randomUUID()
    const record: SpaceMemoryRecord = {
      ownerId: actor.id,
      spaceIds: [...spaceIds],
      text: trimmed,
      sessionId: null,
      visibility: 'shared',
      origin: 'legacy',
      approvedAt: null,
      createdAt: new Date().toISOString(),
    }
    await table.put(id, record)
    return toMemory(id, record)
  }

  /**
   * Move one inherited entry into the model's experience.
   *
   * Only the owner approves, and the instant is recorded, so the inherited data
   * stops being invisible because a person said so, not because time passed.
   * @param actor - the acting identity.
   * @param id - memory entry id.
   * @returns the approved entry.
   * @throws when the entry is absent, owned by another identity, or already live.
   */
  async approveInheritedMemory(actor: SpaceActor, id: string): Promise<FaberLoomSpaceMemory> {
    const table = await this.memory()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: memory ${id} not found`)
    if (record.ownerId !== actor.id) throw new Error('faberloom: only the owner can approve this memory')
    if (record.origin !== 'legacy') throw new Error('faberloom: this memory is already part of the experience')
    const next: SpaceMemoryRecord = { ...record, origin: 'live', approvedAt: new Date().toISOString() }
    await table.update(id, () => next)
    return toMemory(id, next)
  }

  /**
   * Edit one memory entry the actor owns, keeping its identity, placement, and
   * capture origin. A member cannot rewrite the owner's entry, exactly as with
   * visibility: memory that one identity captured stays that identity's fact.
   * @param actor - the acting identity.
   * @param id - memory entry id.
   * @param patch - the text and/or visibility to replace.
   * @returns the updated entry.
   * @throws when the entry is absent, owned by another identity, or the text is empty.
   */
  async updateMemory(
    actor: SpaceActor,
    id: string,
    patch: { readonly text?: string; readonly visibility?: FaberLoomMemoryVisibility },
  ): Promise<FaberLoomSpaceMemory> {
    const table = await this.memory()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: memory ${id} not found`)
    if (record.ownerId !== actor.id) throw new Error('faberloom: memory access denied')
    const text = patch.text ?? record.text
    if (text.trim().length === 0) throw new Error('faberloom: memory text is required')
    const next: SpaceMemoryRecord = {
      ...record,
      text,
      ...patch.visibility === undefined ? {} : { visibility: patch.visibility },
    }
    await table.update(id, () => next)
    return toMemory(id, next)
  }

  /**
   * Set who may see one memory entry. Only its owner may change it: a `private`
   * entry stops being published to its Spaces, so no other member, or their
   * agent, reads or edits it even while holding every module permission.
   * @param actor - the acting identity.
   * @param id - memory entry id.
   * @param visibility - `shared` or `private`.
   * @returns the updated entry.
   * @throws when the entry is absent or owned by another identity.
   */
  async setMemoryVisibility(
    actor: SpaceActor, id: string, visibility: FaberLoomMemoryVisibility,
  ): Promise<FaberLoomSpaceMemory> {
    const table = await this.memory()
    const record = table.get(id)
    if (record === undefined) throw new Error(`faberloom: memory ${id} not found`)
    if (record.ownerId !== actor.id) throw new Error('faberloom: memory access denied')
    const next: SpaceMemoryRecord = { ...record, visibility }
    await table.update(id, () => next)
    return toMemory(id, next)
  }

  /**
   * Delete every memory entry the actor captured from one Session, so deleting
   * a Session also removes the facts it left behind and the shared-content
   * catalog can propagate the removal to every member.
   * @param actor - the acting identity.
   * @param sessionId - the Session whose captured entries are removed.
   * @returns the removed entry count.
   */
  async forgetMemoryBySession(actor: SpaceActor, sessionId: string): Promise<number> {
    const table = await this.memory()
    let removed = 0
    for (const [id, record] of table.entries()) {
      if (record.ownerId !== actor.id || record.sessionId !== sessionId) continue
      if (await table.delete(id)) removed += 1
    }
    return removed
  }

  /**
   * Delete one memory entry the actor owns. Deleting a space deliberately does
   * not go through here: removing a space keeps its memory, which retains the
   * space id as the recorded origin of a space that no longer exists.
   * @param actor - the acting identity.
   * @param id - memory entry id.
   * @returns whether the entry existed and was removed.
   * @throws when the entry belongs to another owner.
   */
  async forgetMemory(actor: SpaceActor, id: string): Promise<boolean> {
    const table = await this.memory()
    const record = table.get(id)
    if (record === undefined) return false
    if (record.ownerId !== actor.id) throw new Error('faberloom: memory access denied')
    return await table.delete(id)
  }

  /**
   * List the actor's memory entries, optionally only those attached to one space.
   * @param actor - the acting identity.
   * @param spaceId - when set, only entries attached to this space.
   * @returns entries oldest first.
   */
  async listMemory(actor: SpaceActor, spaceId?: FaberLoomSpaceId): Promise<FaberLoomSpaceMemory[]> {
    // For one Space, a member that may read it also reads the owner's entries,
    // so a shared Space's memory is visible without copying it.
    const shared = spaceId === undefined
      ? false
      : await this.requireRecord(spaceId).then(({ record }) => this.mayRead(spaceId, record, actor)).catch(() => false)
    const out: FaberLoomSpaceMemory[] = []
    for (const [id, record] of (await this.memory()).entries()) {
      if (spaceId === undefined) {
        if (record.ownerId !== actor.id) continue
      } else {
        if (!record.spaceIds.includes(spaceId)) continue
        // A member reads the owner's entries for a Space it may read, except the
        // owner's `private` ones, which stay to their owner.
        if (record.ownerId !== actor.id && (!shared || record.visibility === 'private')) continue
      }
      out.push(toMemory(id, record))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Request one parent→child inheritance. The row is inert until the parent
   * owner approves the exact version and fingerprint.
   * @param actor - the acting identity.
   * @param descendantId - the child Space.
   * @param input - kinds, fields, purpose, case, and optional expiry.
   * @returns the stored request.
   */
  async requestInheritance(
    actor: SpaceActor,
    descendantId: FaberLoomSpaceId,
    input: SpaceInheritanceApprovalInput,
  ): Promise<InheritanceRecord> {
    const { record } = await this.requireRecord(descendantId)
    // The owner of the child may request; anyone else needs `manage-members`.
    // A grantee that only created or moved a shared child does not request.
    if (record.ownerId !== actor.id && !await this.mayManage(descendantId, record, actor)) {
      throw new Error('faberloom: space access denied')
    }
    const parentId = record.parentId
    if (parentId === null) throw new InheritanceError('INVALID_SCOPE', 'a root Space has no parent to inherit from')
    const parent = (await this.table()).get(parentId)
    if (parent === undefined || !tenantAdmits(parent, actor)) {
      throw new InheritanceError('INVALID_SCOPE', 'the parent Space is not available')
    }
    const now = new Date().toISOString()
    const scope = validateInheritanceScope({
      ancestorSpaceId: parentId,
      descendantSpaceId: descendantId,
      kinds: input.kinds ?? ['context', 'memory'],
      fields: input.fields ?? [],
      purpose: input.purpose,
      caseId: input.caseId ?? null,
      validUntil: input.validUntil ?? null,
    }, now)
    const table = await this.inheritanceTable()
    // One open inheritance per pair. An identical request is idempotent; a
    // different scope needs the previous one revoked instead of silently
    // reusing an approval the owner gave for another scope.
    for (const [, existing] of table.entries()) {
      if (existing.ancestorSpaceId !== parentId || existing.descendantSpaceId !== descendantId) continue
      if (existing.state === 'requested' || existing.state === 'approved') {
        // The default expiry depends on the instant, so compare the scope the
        // caller named, not the generated date: an identical request stays
        // idempotent; another scope needs the previous one revoked.
        const sameScope = existing.purpose === scope.purpose
          && existing.caseId === scope.caseId
          && JSON.stringify([...existing.kinds].sort()) === JSON.stringify([...scope.kinds].sort())
          && JSON.stringify([...existing.fields].sort()) === JSON.stringify([...scope.fields].sort())
        const sameDate = input.validUntil === undefined || input.validUntil === null || input.validUntil === existing.validUntil
        if (sameScope && sameDate) return existing
        throw new InheritanceError('INVALID_SCOPE', 'an inheritance with another scope is already open')
      }
    }
    const id = randomUUID()
    const row: InheritanceRecord = {
      ownerId: record.ownerId,
      id,
      ...scope,
      state: 'requested',
      revision: 1,
      approval: null,
      requestedBy: actor.id,
      createdAt: now,
      updatedAt: now,
      revokedAt: null,
      revokedBy: null,
    }
    await table.put(`${record.ownerId}|${id}`, { ...row, kinds: [...row.kinds], fields: [...row.fields] })
    return row
  }

  /**
   * Approve, reduce, or reject one inheritance. Only the parent owner decides,
   * and only against the revision and fingerprint it saw.
   * @param actor - the parent owner.
   * @param id - the inheritance.
   * @param decision - decision with the observed revision and fingerprint.
   * @returns the advanced row.
   */
  async approveInheritance(
    actor: SpaceActor,
    id: string,
    decision: {
      readonly kind: 'approve' | 'reject'
      readonly expectedRevision: number
      readonly expectedFingerprint: string
      readonly kinds?: readonly InheritanceKind[]
      readonly fields?: readonly string[]
      readonly validUntil?: string | null
    },
  ): Promise<InheritanceRecord> {
    const table = await this.inheritanceTable()
    const found = [...table.entries()].find(([, row]) => row.id === id)
    if (found === undefined) throw new InheritanceError('INVALID_SCOPE', 'inheritance was not found')
    const [key, current] = found
    const ancestor = (await this.table()).get(current.ancestorSpaceId)
    if (ancestor === undefined) throw new InheritanceError('INVALID_SCOPE', 'the parent Space is gone')
    if (ancestor.ownerId !== actor.id) {
      throw new InheritanceError('NOT_PARENT_OWNER', 'only the parent owner approves inheritance')
    }
    const now = new Date().toISOString()
    const next = decideInheritance(current as InheritanceRecord, decision, actor.id, now)
    await table.put(key, { ...next, kinds: [...next.kinds], fields: [...next.fields] })
    if (next.state === 'approved') {
      const childKey = current.descendantSpaceId
      const child = (await this.table()).get(childKey)
      if (child !== undefined && !child.inheritContext) {
        await (await this.table()).update(childKey, record => ({
          ...record,
          inheritContext: true,
          updatedAt: now,
          version: record.version + 1,
        }))
      }
    }
    return next
  }

  /**
   * Revoke one inheritance. Only the parent owner or the child owner may revoke;
   * a revoked inheritance never reactivates through a later read or restore.
   * @param actor - the acting identity.
   * @param id - the inheritance.
   * @returns the revoked row.
   */
  async revokeInheritance(actor: SpaceActor, id: string): Promise<InheritanceRecord> {
    const table = await this.inheritanceTable()
    const found = [...table.entries()].find(([, row]) => row.id === id)
    if (found === undefined) throw new InheritanceError('INVALID_SCOPE', 'inheritance was not found')
    const [key, current] = found
    const ancestor = (await this.table()).get(current.ancestorSpaceId)
    const descendant = (await this.table()).get(current.descendantSpaceId)
    if (ancestor?.ownerId !== actor.id && descendant?.ownerId !== actor.id) {
      throw new InheritanceError('NOT_PARENT_OWNER', 'only an owner revokes inheritance')
    }
    if (current.state === 'revoked') throw new InheritanceError('REVOKED', 'already revoked')
    const now = new Date().toISOString()
    const next: InheritanceRecord = {
      ...current as InheritanceRecord,
      state: 'revoked',
      revision: current.revision + 1,
      revokedAt: now,
      revokedBy: actor.id,
      updatedAt: now,
    }
    await table.put(key, { ...next, kinds: [...next.kinds], fields: [...next.fields] })
    return next
  }

  /**
   * List the inheritances of one owner, optionally for one Space.
   * @param actor - the acting identity.
   * @param spaceId - optional ancestor or descendant filter.
   * @returns the rows, oldest first.
   */
  async inheritances(actor: SpaceActor, spaceId?: FaberLoomSpaceId): Promise<readonly InheritanceRecord[]> {
    const spaces = await this.table()
    const out: InheritanceRecord[] = []
    for (const [, row] of (await this.inheritanceTable()).entries()) {
      if (spaceId !== undefined && row.ancestorSpaceId !== spaceId && row.descendantSpaceId !== spaceId) continue
      // The child owner asks; the parent owner approves. Both must see the row,
      // and nobody else does.
      const ancestorOwner = spaces.get(row.ancestorSpaceId)?.ownerId
      const descendantOwner = spaces.get(row.descendantSpaceId)?.ownerId
      if (row.ownerId !== actor.id && ancestorOwner !== actor.id && descendantOwner !== actor.id) continue
      out.push(row as InheritanceRecord)
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
    return out
  }

  /** Whether an approved inheritance names one key, or every key of its kinds. */
  private fieldAllowed(record: InheritanceRecord, key: string): boolean {
    return record.fields.length === 0 || record.fields.includes(key)
  }

  /** The latest active inheritance for one child and one kind. */
  private async activeInheritance(
    childId: FaberLoomSpaceId,
    parentId: FaberLoomSpaceId,
    kind: InheritanceKind,
  ): Promise<InheritanceRecord | null> {
    const now = new Date().toISOString()
    let best: InheritanceRecord | null = null
    for (const [, row] of (await this.inheritanceTable()).entries()) {
      if (row.ancestorSpaceId !== parentId || row.descendantSpaceId !== childId) continue
      if (!inheritanceCovers(row as InheritanceRecord, kind, now)) continue
      if (best === null || row.revision > best.revision) best = row as InheritanceRecord
    }
    return best
  }

  /**
   * Resolve the memory one space sees: its own entries plus the parent's own
   * entries while an exact approval covers memory. The parent's inherited
   * entries never travel again.
   * @param actor - the acting identity.
   * @param spaceId - the space to resolve for.
   * @returns entries from the approved pair, oldest first.
   * @throws when the space is absent or not readable.
   */
  async effectiveMemory(actor: SpaceActor, spaceId: FaberLoomSpaceId): Promise<FaberLoomSpaceMemory[]> {
    const { table, record } = await this.requireRecord(spaceId)
    if (!await this.mayRead(spaceId, record, actor)) throw new Error('faberloom: space access denied')
    const chain = new Set<FaberLoomSpaceId>([spaceId])
    let memoryApproval: InheritanceRecord | null = null
    if (record.inheritContext && record.parentId !== null && !record.excluded.includes(record.parentId)) {
      const parent = table.get(record.parentId)
      memoryApproval = await this.activeInheritance(spaceId, record.parentId, 'memory')
      if (parent !== undefined && memoryApproval !== null && tenantAdmits(parent, actor) && await this.mayRead(record.parentId, parent, actor)) {
        chain.add(record.parentId)
      }
    }
    const excluded = new Set<string>(record.excluded)
    const out: FaberLoomSpaceMemory[] = []
    for (const [id, entry] of (await this.memory()).entries()) {
      // A shared entry from an owner the actor may read is inherited; a private
      // entry stays with its owner.
      if (entry.ownerId !== actor.id && entry.visibility === 'private') continue
      // Legacy entries stay outside the experience until a person approves them.
      if (entry.origin === 'legacy') continue
      // An explicit exclusion of the entry or its Space prevails over memory.
      if (excluded.has(id) || excluded.has(`memory:${id}`)) continue
      if (!entry.spaceIds.some(space => chain.has(space))) continue
      // A narrowed approval only delivers the memory it names.
      if (memoryApproval !== null && !entry.spaceIds.includes(spaceId) && record.parentId !== null && entry.spaceIds.includes(record.parentId)) {
        if (!this.fieldAllowed(memoryApproval, `memory:${id}`) && !this.fieldAllowed(memoryApproval, id)) continue
      }
      out.push(toMemory(id, entry))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * The isolated personal scope of one identity, used when no space is assigned.
   * @param ownerId - the owning identity.
   * @returns the personal scope descriptor (never a shared space).
   */
  personalScope(ownerId: string): PersonalScope {
    return { kind: 'personal', ownerId }
  }

  /**
   * Resolve an opaque working-directory reference for one space; never a path.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns the opaque reference.
   */
  async resolveWorkdir(actor: SpaceActor, id: FaberLoomSpaceId): Promise<WorkdirReference> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    const digest = createHash('sha256').update(`${record.ownerId}:${id}`).digest('hex').slice(0, 16)
    return { kind: 'opaque', ref: `fw_${digest}` }
  }

  /**
   * Preview audience and material before linking private work to one space.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns identities that would gain visibility and the context keys shared.
   */
  async previewLink(actor: SpaceActor, id: FaberLoomSpaceId): Promise<LinkPreview> {
    const { record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    return { newlyVisibleTo: [...record.members], sharedContextKeys: Object.keys(record.context) }
  }

  /**
   * Resolve the effective context of one space: the space's own context plus,
   * when it inherits, its ancestors' context, minus explicit exclusions, with
   * unresolved key conflicts surfaced instead of silently prioritized.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns resolved values, conflicts, contributing sources, and exclusions.
   */
  async effectiveContext(actor: SpaceActor, id: FaberLoomSpaceId): Promise<EffectiveContext> {
    const { table, record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')

    const excluded = new Set<FaberLoomSpaceId>(record.excluded)
    const sources: FaberLoomSpaceId[] = []
    const order: string[] = []
    const candidates = new Map<string, { spaceId: FaberLoomSpaceId; value: string }[]>()
    const dataSources: SpaceSource[] = []
    const seenSource = new Set<string>()

    /** Add one Space's own context, never its inherited context. */
    const addOwn = (spaceId: FaberLoomSpaceId, space: SpaceRecord, allowed?: readonly string[]): void => {
      if (excluded.has(spaceId)) return
      sources.push(spaceId)
      for (const source of space.sources) {
        const sourceKey = `${source.kind}:${source.id}`
        if (seenSource.has(sourceKey)) continue
        seenSource.add(sourceKey)
        dataSources.push(source)
      }
      for (const [key, value] of Object.entries(space.context)) {
        if (allowed !== undefined && allowed.length > 0 && !allowed.includes(key)) continue
        const list = candidates.get(key)
        if (list === undefined) {
          candidates.set(key, [{ spaceId, value }])
          order.push(key)
        } else {
          list.push({ spaceId, value })
        }
      }
    }

    addOwn(id, record)
    if (record.inheritContext && record.parentId !== null) {
      const parent = table.get(record.parentId)
      const approved = await this.activeInheritance(id, record.parentId, 'context')
      // One level only: the parent's own context, and only under an active
      // approval. What the parent inherited from an ancestor never travels.
      if (parent !== undefined && approved !== null && tenantAdmits(parent, actor) && await this.mayRead(record.parentId, parent, actor)) {
        for (const excludedId of parent.excluded) excluded.add(excludedId)
        addOwn(record.parentId, parent, approved.fields)
      }
    }

    const resolved: SpaceContext = {}
    const conflicts: EffectiveContextConflict[] = []
    for (const key of order) {
      const list = candidates.get(key)
      if (list === undefined) continue
      const distinct = [...new Set(list.map(candidate => candidate.value))]
      const only = distinct[0]
      if (distinct.length === 1 && only !== undefined) resolved[key] = only
      else if (distinct.length > 1) conflicts.push({ key, candidates: list })
    }
    return {
      resolved,
      conflicts,
      sources,
      excluded: [...excluded],
      dataSources,
      directives: dataSources.map(directiveFor),
    }
  }

  /**
   * Resolve the contributions one actor may inherit into one Space. Candidates
   * are built only from Spaces the actor may read; a private parent never enters
   * the list, so its title or body cannot reach the result or an issue name.
   * @param actor - the acting identity.
   * @param id - root Space.
   * @param maxBytes - optional context budget for the resolved bodies.
   * @returns contributions, issues, cycles, exclusions, and sources.
   */
  async resolveContributions(
    actor: SpaceActor,
    id: FaberLoomSpaceId,
    maxBytes?: number,
  ): Promise<ContributionResolution> {
    const { table, record } = await this.requireRecord(id)
    if (!await this.mayRead(id, record, actor)) throw new Error('faberloom: space access denied')
    const candidates: SpaceContribution[] = []
    const excluded = new Set<string>(record.excluded)

    for (const [key, value] of Object.entries(record.context)) {
      candidates.push({
        id: `rule:${key}`,
        kind: 'rule',
        title: key,
        body: value,
        spaceId: id,
        inheritable: false,
        granted: true,
      })
    }
    for (const entry of await this.contextEntries(actor, id)) {
      candidates.push({
        id: `document:${entry.id}`,
        kind: 'document',
        title: entry.title,
        body: entry.body,
        spaceId: id,
        inheritable: false,
        granted: true,
      })
    }
    for (const memory of await this.listMemory(actor, id)) {
      candidates.push({
        id: `memory:${memory.id}`,
        kind: 'memory',
        title: memory.id,
        body: memory.text,
        spaceId: id,
        inheritable: false,
        granted: true,
      })
    }
    if (record.inheritContext && record.parentId !== null) {
      const parent = table.get(record.parentId)
      const shared = await this.activeInheritance(id, record.parentId, 'context')
      const rules = shared ?? await this.activeInheritance(id, record.parentId, 'rule')
      const documents = shared ?? await this.activeInheritance(id, record.parentId, 'document')
      const memories = await this.activeInheritance(id, record.parentId, 'memory')
      const parentReadable = parent !== undefined && tenantAdmits(parent, actor) && await this.mayRead(record.parentId, parent, actor)
      // The parent's own contributions only, under an exact approval. A kind
      // the approval does not cover, or a field it does not name, is not
      // offered to the resolver.
      if (parent !== undefined && parentReadable && (rules !== null || documents !== null || memories !== null)) {
        for (const excludedId of parent.excluded) excluded.add(excludedId)
        if (rules !== null) {
          for (const [key, value] of Object.entries(parent.context)) {
            if (!this.fieldAllowed(rules, key)) continue
            candidates.push({
              id: `rule:${key}`,
              kind: 'rule',
              title: key,
              body: value,
              spaceId: record.parentId,
              inheritable: true,
              granted: true,
            })
          }
        }
        if (documents !== null) {
          for (const entry of await this.contextEntries(actor, record.parentId)) {
            if (!this.fieldAllowed(documents, entry.id)) continue
            candidates.push({
              id: `document:${entry.id}`,
              kind: 'document',
              title: entry.title,
              body: entry.body,
              spaceId: record.parentId,
              inheritable: true,
              granted: true,
            })
          }
        }
        if (memories !== null) {
          for (const memory of await this.listMemory(actor, record.parentId)) {
            if (excluded.has(memory.id) || excluded.has(`memory:${memory.id}`)) continue
            if (!this.fieldAllowed(memories, `memory:${memory.id}`) && !this.fieldAllowed(memories, memory.id)) continue
            candidates.push({
              id: `memory:${memory.id}`,
              kind: 'memory',
              title: memory.id,
              body: memory.text,
              spaceId: record.parentId,
              inheritable: true,
              granted: true,
            })
          }
        }
      }
    }
    return resolveSpaceContributions(id, candidates, {
      excluded: [...excluded],
      ...(maxBytes === undefined ? {} : { maxBytes }),
    })
  }

  /**
   * Identify the direct and indirect children a parent change affects. Only
   * children this actor may read are named, so an unreadable child does not
   * leak its id or revision. Each entry says whether the actor may publish a
   * new revision and carries the current child revision; the query never
   * mutates a child or returns a private title.
   * @param actor - the acting identity.
   * @param parentId - parent whose revision changed.
   * @returns the parent version and the affected readable children.
   */
  async parentChangeImpact(actor: SpaceActor, parentId: FaberLoomSpaceId): Promise<ParentChangeImpact> {
    const table = await this.table()
    const parent = table.get(parentId)
    if (parent === undefined) throw new Error(`faberloom: space ${parentId} not found`)
    if (!await this.mayRead(parentId, parent, actor)) throw new Error('faberloom: space access denied')
    const children: ParentChangeImpact['children'][number][] = []
    for (const [id, record] of table.entries()) {
      if (id === parentId) continue
      // A child the actor cannot read is absent from the matrix: returning its
      // id or revision would leak its existence.
      if (!await this.mayRead(id, record, actor)) continue
      const excluded = new Set<FaberLoomSpaceId>()
      const seen = new Set<FaberLoomSpaceId>([id])
      let node: SpaceRecord = record
      let inherits = false
      for (;;) {
        for (const excludedId of node.excluded) excluded.add(excludedId)
        if (!node.inheritContext) break
        const nextId = node.parentId
        if (nextId === null) break
        if (nextId === parentId) {
          inherits = !excluded.has(parentId)
          break
        }
        if (seen.has(nextId)) break
        const next = table.get(nextId)
        if (next === undefined) break
        // An unreadable ancestor breaks the chain, so the parent's change does
        // not reach this descendant.
        if (!await this.mayRead(nextId, next, actor)) break
        seen.add(nextId)
        node = next
      }
      if (!inherits) continue
      // Reading a Space is not publishing into it; the consumer may only create
      // a revision where this actor may manage the child.
      const permitted = await this.mayManage(id, record, actor)
      children.push({ id, permitted, revision: `${record.updatedAt}:${String(record.version)}` })
    }
    children.sort((left, right) => left.id.localeCompare(right.id))
    return { parentId, parentVersion: parent.version, children }
  }

  /** The optional curated-context service, read structurally by service name. */
  private contextEntriesSource(): ContextEntriesSource | undefined {
    return this.ctx.get('faberloomContext') as ContextEntriesSource | undefined
  }

  /** The Space's curated context entries visible to the actor, newest first. */
  private async contextEntries(actor: SpaceActor, id: FaberLoomSpaceId): Promise<SpaceEntryRef[]> {
    const source = this.contextEntriesSource()
    if (source === undefined) return []
    return [...await source.listForSpace(actor, id)]
  }

  /** The readable text of the Space's attached files, bounded to the index budget. */
  private async filesText(actor: SpaceActor, id: FaberLoomSpaceId): Promise<string> {
    const parts: string[] = []
    let budget = MAX_INDEX_FILE_BYTES
    for (const file of await this.listFiles(actor, id)) {
      if (budget <= 0) break
      if (!INDEX_TEXT_MEDIA.test(file.mediaType)) continue
      const record = (await this.files()).get(file.id)
      if (record === undefined) continue
      const bytes = Buffer.from(record.contentBase64, 'base64').subarray(0, budget)
      parts.push(bytes.toString('utf8'))
      budget -= bytes.byteLength
    }
    return parts.join(' ')
  }

  /**
   * Rank the actor's readable spaces for a query. It ranks through
   * `ctx.spaceIndex` when a provider is mounted, otherwise through the built-in
   * lexical ranker. An empty query returns the actor's readable, non-archived
   * spaces most recently created first; archived spaces are always excluded.
   * A readable Space's curated context entries (`ctx.faberloomContext`) join
   * the scored text so a Space is found by what its context remembers, not
   * only by its title, map, and memory.
   * @param actor - the acting identity.
   * @param query - free-text query; an empty query lists the recent spaces.
   * @param limit - most results to return.
   * @returns matched spaces, best score first, then most recent first.
   */
  async find(actor: SpaceActor, query: string, limit: number = 10): Promise<SpaceMatch[]> {
    const index = this.ctx.get('spaceIndex')
    // Read the actor's curated context entries once and group them by Space,
    // instead of one list per Space.
    const entriesBySpace = new Map<string, string[]>()
    const source = this.contextEntriesSource()
    if (source !== undefined) {
      for (const entry of await source.list(actor)) {
        if (entry.spaceId === null) continue
        const text = `${entry.title} ${entry.body}`
        const list = entriesBySpace.get(entry.spaceId)
        if (list === undefined) entriesBySpace.set(entry.spaceId, [text])
        else list.push(text)
      }
    }
    const entries: SpaceIndexEntry[] = []
    for (const [id, record] of (await this.table()).entries()) {
      if (!await this.mayRead(id, record, actor)) continue
      if (record.archived) continue
      const memory = (await this.effectiveMemory(actor, id)).map(entry => entry.text).join(' ')
      const contextEntries = (entriesBySpace.get(id) ?? []).join(' ')
      // The attached-file text is read only when a provider is mounted to rank it.
      const filesText = index === undefined ? '' : await this.filesText(actor, id)
      entries.push({ id, title: record.title, context: record.context, memory, contextEntries, filesText, createdAt: record.createdAt })
    }
    return index === undefined ? rankLexically(entries, query, limit) : index.rank(entries, query, limit)
  }

  /**
   * Resolve one referenced Space into its effective context and memory, its
   * attached-file metadata, and its responsible agent and mirrored workspace.
   * @param actor - the acting identity.
   * @param id - space id.
   * @returns the resolved reference.
   * @throws when the space is absent or not readable.
   */
  async reference(actor: SpaceActor, id: FaberLoomSpaceId): Promise<SpaceReference> {
    const space = await this.get(actor, id)
    const context = await this.effectiveContext(actor, id)
    const memory = await this.effectiveMemory(actor, id)
    const entries = await this.contextEntries(actor, id)
    const files = await this.listFiles(actor, id)
    return { space, context, memory, entries, files, agentId: space.agentId, workspaceId: space.workspaceId }
  }

  /**
   * Attach one file to a space the actor may manage. Bytes are stored inline
   * for this slice, capped at {@link MAX_FILE_BYTES}.
   * @param actor - the acting identity.
   * @param spaceId - the target space.
   * @param input - file name, media type, and base64 bytes.
   * @returns the stored file metadata.
   */
  async attachFile(actor: SpaceActor, spaceId: FaberLoomSpaceId, input: SpaceFileInput): Promise<SpaceFile> {
    const { record } = await this.requireRecord(spaceId)
    if (!await this.mayManage(spaceId, record, actor)) throw new Error('faberloom: identity cannot manage this space')
    const bytes = Buffer.from(input.contentBase64, 'base64')
    if (bytes.byteLength > MAX_FILE_BYTES) {
      throw new Error(`faberloom: file exceeds the ${String(MAX_FILE_BYTES)}-byte inline limit`)
    }
    const id = randomUUID()
    const fileRecord: SpaceFileRecord = {
      spaceId,
      name: input.name,
      mediaType: input.mediaType,
      size: bytes.byteLength,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      contentBase64: input.contentBase64,
      createdAt: new Date().toISOString(),
    }
    await (await this.files()).put(id, fileRecord)
    return toFile(id, fileRecord)
  }

  /**
   * List the files attached to one space the actor may read.
   * @param actor - the acting identity.
   * @param spaceId - the target space.
   * @returns file metadata, oldest first.
   */
  async listFiles(actor: SpaceActor, spaceId: FaberLoomSpaceId): Promise<SpaceFile[]> {
    const { record } = await this.requireRecord(spaceId)
    if (!await this.mayRead(spaceId, record, actor)) throw new Error('faberloom: space access denied')
    const out: SpaceFile[] = []
    for (const [id, file] of (await this.files()).entries()) {
      if (file.spaceId === spaceId) out.push(toFile(id, file))
    }
    out.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    return out
  }

  /**
   * Read one attached file, bytes included, when the actor may read its space.
   * @param actor - the acting identity.
   * @param fileId - the file id.
   * @returns the file with its base64 bytes.
   */
  async readFile(actor: SpaceActor, fileId: string): Promise<SpaceFileContent> {
    const file = (await this.files()).get(fileId)
    if (file === undefined) throw new Error(`faberloom: file ${fileId} not found`)
    const { record } = await this.requireRecord(file.spaceId)
    if (!await this.mayRead(file.spaceId, record, actor)) throw new Error('faberloom: space access denied')
    return { ...toFile(fileId, file), contentBase64: file.contentBase64 }
  }
}

export default FaberLoomSpaces
