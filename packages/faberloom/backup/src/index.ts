/**
 * Native product backup (`ctx.faberloomBackup`): captures the durable
 * FaberLoom domains into one portable, integrity-checked snapshot and restores
 * them. The snapshot is domain-level (the authoritative in-memory state read
 * through `ctx.storageDomain`), so it survives without the product services
 * each owning bespoke export code. Encryption and off-host copies belong to
 * the platform backup (gpg, rclone); this service owns the product snapshot,
 * its manifest, and its integrity.
 * @module @deepseek-ai/dsh-faberloom-backup
 */

import { createHash, randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { Context, Service } from '@deepseek-ai/cordis'
import type { KvTable } from '@deepseek-ai/dsh-storage-domain'
import { backupDomainSpec, FABERLOOM_BACKUP_DOMAINS, type AppliedMigrationRecord, type BackupRecord } from './spec.ts'
import { mergeRestoreRecord, planDailyRestore, withPreservations, type RestorePreservation } from './restore-plan.ts'
import { PER_OWNER_UNRESOLVED, resolveOwner } from './ownership.ts'
import type { Domain } from '@deepseek-ai/dsh-storage-domain'
import type {
  FaberLoomBackupDomainDigest,
  FaberLoomBackupManifest,
  FaberLoomBackupTableDigest,
  FaberLoomBackupTableVerdict,
  FaberLoomBackupVerifyResult,
  FaberLoomDataMigration,
  FaberLoomExportArtifact,
  FaberLoomMigrationInfo,
  FaberLoomMigrationReport,
  FaberLoomRestoreComparisonRow,
  FaberLoomRestorePreview,
  FaberLoomRestoreResult,
  FaberLoomRestoreSkip,
  FaberLoomRestoreTable,
} from './types.ts'

export type * from './types.ts'
export * from './restore-plan.ts'
export * from './ownership.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomBackup: FaberLoomBackup
  }
}

/** Snapshot format version; bump only on an incompatible manifest change. */
export const FABERLOOM_BACKUP_FORMAT_VERSION = 1

/**
 * The product's declarative data-migration registry. Each incompatible record
 * change adds one idempotent entry here instead of an ad-hoc script, and the
 * runner applies it exactly once per owner and records that fact.
 */
const BOARD_LEGACY_STATE: Readonly<Record<string, string>> = {
  in_progress: 'PENDIENTE_CRITERIO',
  waiting_data: 'PENDIENTE_CRITERIO',
  waiting_approval: 'PENDIENTE_CRITERIO',
  approved: 'APROBADO',
  completed: 'EJECUTADO',
  failed: 'ERROR_RECUPERABLE',
  reopened: 'PENDIENTE_CRITERIO',
  needs_review: 'PENDIENTE_CRITERIO',
}

/**
 * The data migrations the product ships, in order. Each one is idempotent and
 * records its id per owner, so running the registry twice applies nothing the
 * second time; a new row appends instead of editing an applied one.
 */
export const FABERLOOM_DATA_MIGRATIONS: readonly FaberLoomDataMigration[] = [
  {
    id: '2026-10-27-board-state-v1',
    domain: 'faberloom_board',
    table: 'items',
    describe: 'Migra el estado legado de la Mesa al estado WorkLoom y agrega rowVersion/events.',
    apply: (record) => {
      if (typeof record['state'] === 'string') return record
      const status = typeof record['status'] === 'string' ? record['status'] : 'waiting_approval'
      const state = BOARD_LEGACY_STATE[status]
      if (state === undefined) throw new Error(`unknown legacy board status: ${status}`)
      const at = new Date().toISOString()
      const events: unknown[] = Array.isArray(record['events']) ? record['events'] : []
      const updatedAt = record['updatedAt']
      const updatedAtKey = typeof updatedAt === 'string' || typeof updatedAt === 'number' ? String(updatedAt) : at
      return {
        ...record,
        state,
        rowVersion: typeof record['rowVersion'] === 'number' ? record['rowVersion'] : 1,
        events: [
          ...events,
          {
            id: `migrate:${status}:${updatedAtKey}`,
            command: 'migrate_state',
            actor: 'migration',
            fromState: status,
            toState: state,
            revision: typeof record['version'] === 'number' ? record['version'] : null,
            artifactHash: null,
            reason: 'legacy-status',
            at,
            data: null,
          },
        ],
      }
    },
  },
  {
    id: '2026-10-29-board-data-class-settled',
    domain: 'faberloom_board',
    table: 'items',
    describe: 'Asienta la clase N2 de los artefactos que ya tienen regla determinista (proforma, tarea).',
    apply: (record) => {
      // One deterministic rule per artifact type is what D-05 asks for before a
      // field may travel; an item written before that rule existed stays
      // provisional and would keep its content home forever.
      const type = record['artifactType']
      const settled = typeof type === 'string' && (type === 'proforma' || type === 'tarea')
      if (!settled || record['dataClassProvisional'] !== true) return record
      return {
        ...record,
        dataClass: 'N2',
        dataClassProvisional: false,
        updatedAt: typeof record['updatedAt'] === 'string' ? record['updatedAt'] : new Date().toISOString(),
      }
    },
  },
  {
    id: '2026-10-29-board-artifact-type-default',
    domain: 'faberloom_board',
    table: 'items',
    describe: 'Asienta como tarea los ítems guardados sin tipo y los saca de la clasificación provisional.',
    apply: (record) => {
      // A caller that named no artifact type submitted a task, so a blank type
      // is a legacy write rather than a different artifact. Without a type the
      // item has no deterministic rule and D-05 keeps all of its content home.
      const type = record['artifactType']
      if (typeof type === 'string' && type.trim().length > 0) return record
      return {
        ...record,
        artifactType: 'tarea',
        ...record['dataClassProvisional'] === true ? { dataClass: 'N2', dataClassProvisional: false } : {},
        updatedAt: typeof record['updatedAt'] === 'string' ? record['updatedAt'] : new Date().toISOString(),
      }
    },
  },
]

/** Canonical payload shape: domain name to table name to record key to value. */
type BackupPayload = Record<string, Record<string, Record<string, unknown>>>

/** The untyped live domain surface this service reads and writes. */
interface LiveDomain {
  table(name: string): KvTable<string, unknown>
}

/** One record the restore decided to write or to keep from the live store. */
interface RestoreDecision {
  readonly domain: string
  readonly table: string
  readonly key: string
  readonly snapshot: Record<string, unknown>
  readonly value: Record<string, unknown>
  readonly preservation: RestorePreservation | null
}

/** Options accepted when capturing a backup. */
export interface CreateBackupOptions {
  /** Operator note stored with the snapshot. */
  note?: string
  /** Restrict the capture to these domain names; every known domain when absent. */
  include?: readonly string[]
}

/** Options accepted when restoring a backup. */
export interface RestoreBackupOptions {
  /** Count what would be written without touching the medium. */
  dryRun?: boolean
}

/** Deterministic JSON: object keys sorted at every level, so hashes are stable. */
function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const serialized = JSON.stringify(value) as string | undefined
    return serialized ?? 'null'
  }
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalStringify(record[key])}`).join(',')}}`
}

/** sha256 hex digest of one string. */
function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/** Domains whose keys or rows are credentials and never leave in an export. */
const EXPORT_EXCLUDED_DOMAINS = new Set(['faberloom_mcp'])

/** Field names that carry a credential. */
const SECRET_FIELD = /^(secret|password|passphrase|token|accesstoken|refreshtoken|apikey|authorization)$/i

/** Recursively replace credential fields and count them. */
function redactExportValue(value: unknown): { value: unknown; redacted: number } {
  if (Array.isArray(value)) {
    let redacted = 0
    const items = value.map((item) => {
      const child = redactExportValue(item)
      redacted += child.redacted
      return child.value
    })
    return { value: items, redacted }
  }
  if (value === null || typeof value !== 'object') return { value, redacted: 0 }
  let redacted = 0
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_FIELD.test(key)) {
      out[key] = '[redacted]'
      redacted += 1
      continue
    }
    const next = redactExportValue(child)
    out[key] = next.value
    redacted += next.redacted
  }
  return { value: out, redacted }
}

/** Digest of one table's records, bound to its domain and table names. */
function hashTable(domain: string, table: string, records: Record<string, unknown>): string {
  return sha256(`${domain}\n${table}\n${canonicalStringify(records)}`)
}

/**
 * The product backup service: capture, list, verify, restore, and delete
 * integrity-checked snapshots of the FaberLoom domains.
 */
export class FaberLoomBackup extends Service {
  static inject = ['storageDomain']

  private domainPromise: Promise<Domain<typeof backupDomainSpec>> | undefined

  /**
   * @param ctx - Cordis context owning the service fiber.
   */
  constructor(ctx: Context) {
    super(ctx, 'faberloomBackup')
  }

  private domain(): Promise<Domain<typeof backupDomainSpec>> {
    this.domainPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(backupDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.backupDomainClose')
      return domain
    })()
    return this.domainPromise
  }

  private async backups(): Promise<KvTable<string, BackupRecord>> { return (await this.domain()).table('backups') }

  private async migrationsTable(): Promise<KvTable<string, AppliedMigrationRecord>> {
    return (await this.domain()).table('migrations')
  }

  private liveDomain(name: string): LiveDomain | undefined {
    return this.ctx.storageDomain.get(name)
  }

  /**
   * Whether one row belongs in this owner's snapshot. A direct `ownerId` wins;
   * a per-owner table without one is resolved through its parent, and a row
   * whose parent is missing is excluded instead of copied.
   * @param live - the open domain.
   * @param domain - declared domain name.
   * @param table - table inside the domain.
   * @param key - record key.
   * @param record - the stored record.
   * @param ownerId - the owner the snapshot belongs to.
   * @returns whether the row may be captured.
   */
  private belongsToOwner(
    live: LiveDomain,
    domain: string,
    table: string,
    key: string,
    record: unknown,
    ownerId: string,
    snapshot?: BackupPayload,
  ): boolean {
    if (record === null || typeof record !== 'object') return true
    const direct = (record as Record<string, unknown>)['ownerId']
    if (typeof direct === 'string' && direct.length > 0) return direct === ownerId
    const resolved = resolveOwner(domain, table, key, record, (parentTable, parentKey) => {
      // The snapshot may recreate the parent in the same restore, so it is the
      // first authority; the live store is the fallback for a parent that the
      // snapshot does not carry.
      const fromSnapshot = snapshot?.[domain]?.[parentTable]?.[parentKey]
      if (fromSnapshot !== undefined) return fromSnapshot
      return live.table(parentTable).get(parentKey)
    })
    if (resolved !== undefined) return resolved === ownerId
    // A seeded agent carries an empty ownerId on purpose: it is deployment
    // reference data, not another owner's row.
    return !PER_OWNER_UNRESOLVED.has(`${domain}.${table}`)
  }

  private async requireBackup(ownerId: string, id: string): Promise<BackupRecord> {
    const record = (await this.backups()).get(id)
    if (record === undefined) throw new Error(`faberloom: backup ${id} not found`)
    if (record.ownerId !== ownerId) throw new Error('faberloom: only the owner can use this backup')
    return record
  }

  /**
   * Capture the currently open FaberLoom domains into one durable snapshot and
   * return its manifest. Domains that are not mounted in this process are
   * omitted from the manifest rather than reported as empty.
   * @param ownerId - the owning identity the snapshot belongs to.
   * @param options - optional note and domain restriction.
   * @returns the manifest of the captured snapshot.
   */
  async createBackup(ownerId: string, options: CreateBackupOptions = {}): Promise<FaberLoomBackupManifest> {
    const include = options.include === undefined ? undefined : new Set(options.include)
    const payload: BackupPayload = {}
    const domains: FaberLoomBackupDomainDigest[] = []
    for (const [domainName, tables] of Object.entries(FABERLOOM_BACKUP_DOMAINS)) {
      if (include !== undefined && !include.has(domainName)) continue
      const live = this.liveDomain(domainName)
      if (live === undefined) continue
      const domainPayload: Record<string, Record<string, unknown>> = {}
      const tableDigests: FaberLoomBackupTableDigest[] = []
      for (const tableName of tables) {
        const records: Record<string, unknown> = {}
        for (const [key, value] of live.table(tableName).entries()) {
          // A per-owner snapshot never carries another owner's row. A table
          // without a direct ownerId resolves it through its parent; a row
          // whose parent is missing stays out.
          if (!this.belongsToOwner(live, domainName, tableName, key, value, ownerId)) continue
          records[key] = value
        }
        domainPayload[tableName] = records
        tableDigests.push({
          domain: domainName,
          table: tableName,
          recordCount: Object.keys(records).length,
          sha256: hashTable(domainName, tableName, records),
        })
      }
      payload[domainName] = domainPayload
      domains.push({ domain: domainName, tables: tableDigests })
    }
    const payloadJson = canonicalStringify(payload)
    const digest = sha256(payloadJson)
    const id = randomUUID()
    const manifest: FaberLoomBackupManifest = {
      id,
      ownerId,
      createdAt: new Date().toISOString(),
      formatVersion: FABERLOOM_BACKUP_FORMAT_VERSION,
      note: options.note ?? null,
      domains,
      digest,
    }
    await (await this.backups()).put(id, {
      ownerId,
      createdAt: manifest.createdAt,
      formatVersion: manifest.formatVersion,
      note: manifest.note,
      digest,
      payload: payloadJson,
      manifest: JSON.stringify(manifest),
    })
    return manifest
  }

  /**
   * List one owner's backup manifests, newest first.
   * @param ownerId - the owning identity.
   * @returns the manifests, newest first.
   */
  async listBackups(ownerId: string): Promise<FaberLoomBackupManifest[]> {
    const out: FaberLoomBackupManifest[] = []
    for (const [, record] of (await this.backups()).entries()) {
      if (record.ownerId !== ownerId) continue
      out.push(JSON.parse(record.manifest) as FaberLoomBackupManifest)
    }
    out.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id))
    return out
  }

  /**
   * Read one backup manifest.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @returns the manifest.
   */
  async getBackup(ownerId: string, id: string): Promise<FaberLoomBackupManifest> {
    return JSON.parse((await this.requireBackup(ownerId, id)).manifest) as FaberLoomBackupManifest
  }

  /**
   * Recompute the stored payload's digests and compare them with the manifest.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @returns the per-table verdicts and the overall verdict.
   */
  async verifyBackup(ownerId: string, id: string): Promise<FaberLoomBackupVerifyResult> {
    const record = await this.requireBackup(ownerId, id)
    const manifest = JSON.parse(record.manifest) as FaberLoomBackupManifest
    const payload = JSON.parse(record.payload) as BackupPayload
    const tables: FaberLoomBackupTableVerdict[] = []
    for (const domain of manifest.domains) {
      for (const table of domain.tables) {
        const records = payload[domain.domain]?.[table.table] ?? {}
        const actual = hashTable(domain.domain, table.table, records)
        tables.push({
          domain: domain.domain,
          table: table.table,
          expected: table.sha256,
          actual,
          recordCount: Object.keys(records).length,
          ok: actual === table.sha256,
        })
      }
    }
    const actualDigest = sha256(canonicalStringify(payload))
    const ok = actualDigest === record.digest && actualDigest === manifest.digest && tables.every(table => table.ok)
    return { id, ok, expectedDigest: manifest.digest, actualDigest, tables }
  }

  /**
   * Read one backup and decide every record against the live store, without
   * writing. The daily plan applies first; then each record is merged so a
   * revoked connection, a higher revision, a revoked or expired grant, a grant
   * whose expiry would be extended, or a paused routine beats the snapshot it
   * came from.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @returns the tables, skipped domains, decisions, and the final plan.
   */
  private async collectRestore(ownerId: string, id: string): Promise<{
    tables: FaberLoomRestoreTable[]
    skipped: FaberLoomRestoreSkip[]
    decisions: RestoreDecision[]
    plan: import('./restore-plan.ts').FaberLoomRestorePlan
    payload: BackupPayload
  }> {
    const record = await this.requireBackup(ownerId, id)
    if (sha256(record.payload) !== record.digest) {
      throw new Error(`faberloom: backup ${id} failed its integrity check; refusing to restore`)
    }
    const { payload, plan } = planDailyRestore(JSON.parse(record.payload) as BackupPayload)
    const tables: FaberLoomRestoreTable[] = []
    const skipped: FaberLoomRestoreSkip[] = []
    const decisions: RestoreDecision[] = []
    const preservations: RestorePreservation[] = []
    for (const [domainName, domainTables] of Object.entries(payload)) {
      const live = this.liveDomain(domainName)
      if (live === undefined) {
        skipped.push({ domain: domainName, reason: 'domain-not-open' })
        continue
      }
      for (const [tableName, records] of Object.entries(domainTables)) {
        let table: KvTable<string, unknown>
        try {
          table = live.table(tableName)
        } catch {
          skipped.push({ domain: domainName, reason: `table-unknown:${tableName}` })
          continue
        }
        let written = 0
        for (const [key, raw] of Object.entries(records)) {
          const snapshot = raw as Record<string, unknown>
          // A snapshot produced by an earlier build may carry another owner's
          // row; revalidate it here so a legacy payload cannot cross owners.
          if (!this.belongsToOwner(live, domainName, tableName, key, snapshot, ownerId, payload)) continue
          const current = table.get(key) as Record<string, unknown> | undefined
          const merged = mergeRestoreRecord(domainName, tableName, key, current, snapshot)
          if (merged.preservation !== null) preservations.push(merged.preservation)
          decisions.push({
            domain: domainName,
            table: tableName,
            key,
            snapshot,
            value: merged.value,
            preservation: merged.preservation,
          })
          if (merged.preservation === null) written += 1
        }
        tables.push({ domain: domainName, table: tableName, written })
      }
    }
    const finalPlan = preservations.length === 0
      ? plan
      : {
        ...plan,
        degraded: true,
        review: [...plan.review, 'AUTHORITY_PRESERVED' as const],
        counts: { ...plan.counts, authorityPreserved: preservations.length },
        preservations,
      }
    return { tables, skipped, decisions, plan: finalPlan, payload }
  }

  /**
   * Restore one backup into the domains open in this process. A backup whose
   * payload fails its integrity check is refused before any write. The daily
   * restore plan applies, and the live store wins over the snapshot wherever
   * the snapshot would revive an authority: a revoked connection stays revoked,
   * a revocation is never lowered, and a paused routine stays as the live
   * record says.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @param options - `dryRun` counts the writes without performing them.
   * @returns the tables written or counted, the domains skipped, and the plan.
   */
  async restoreBackup(ownerId: string, id: string, options: RestoreBackupOptions = {}): Promise<FaberLoomRestoreResult> {
    const { tables, skipped, decisions, plan } = await this.collectRestore(ownerId, id)
    const late: RestorePreservation[] = []
    if (options.dryRun !== true) {
      for (const decision of decisions) {
        if (decision.preservation !== null) continue
        const live = this.liveDomain(decision.domain)
        if (live === undefined) continue
        const table = live.table(decision.table)
        // Re-merge inside the storage write chain: a revoke that landed after
        // the decision pass still wins over the snapshot row.
        if (table.get(decision.key) !== undefined) {
          await table.update(decision.key, (current) => {
            // Never overwrite a live row that belongs to another owner.
            if (!this.belongsToOwner(live, decision.domain, decision.table, decision.key, current, ownerId)) return current
            const merged = mergeRestoreRecord(
              decision.domain,
              decision.table,
              decision.key,
              current as Record<string, unknown>,
              decision.snapshot,
            )
            if (merged.preservation !== null) late.push(merged.preservation)
            return merged.value
          })
        } else {
          await table.put(decision.key, decision.value)
        }
      }
    }
    let finalPlan = plan
    if (late.length > 0) {
      finalPlan = withPreservations(plan, tables, late).plan
    }
    return {
      id,
      dryRun: options.dryRun === true,
      tables,
      skipped,
      plan: finalPlan,
    }
  }

  /**
   * Explain what a restore would write and what it would keep from the live
   * store, without writing. F31/previa uses this comparison so an operator sees
   * the revoked connections and grants a restore will not revive.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @returns the tables, skipped domains, plan, and per-record comparison.
   */
  async previewRestore(ownerId: string, id: string): Promise<FaberLoomRestorePreview> {
    const { tables, skipped, decisions, plan } = await this.collectRestore(ownerId, id)
    const comparison: FaberLoomRestoreComparisonRow[] = decisions.map((decision) => {
      const live = this.liveDomain(decision.domain)?.table(decision.table).get(decision.key)
      return {
        domain: decision.domain,
        table: decision.table,
        key: decision.key,
        decision: decision.preservation === null ? 'write' : 'keep-live',
        reason: decision.preservation?.reason ?? null,
        snapshot: decision.snapshot,
        live: live ?? null,
      }
    })
    return { id, tables, skipped, plan, comparison }
  }

  /**
   * Prepare one inert export artifact from a verified backup (F32/exportar).
   * The artifact is a canonical JSON file the owner can move by hand; this
   * method never publishes, transfers, or registers a destination, and an
   * artifact that fails its integrity check is refused.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @param destination - local file to write, or omitted to only prepare bytes.
   * @returns the artifact digest, size, destination, and `published: false`.
   */
  async prepareExport(ownerId: string, id: string, destination?: string): Promise<FaberLoomExportArtifact> {
    const record = await this.requireBackup(ownerId, id)
    const verdict = await this.verifyBackup(ownerId, id)
    if (!verdict.ok) throw new Error(`faberloom: backup ${id} failed its integrity check; refusing to export`)
    const payload = JSON.parse(record.payload) as BackupPayload
    const withoutCredentials = Object.fromEntries(
      Object.entries(payload).filter(([domain]) => !EXPORT_EXCLUDED_DOMAINS.has(domain)),
    )
    const redacted = redactExportValue(withoutCredentials)
    const artifact = canonicalStringify({
      formatVersion: record.formatVersion,
      backupId: id,
      digest: record.digest,
      redacted: redacted.redacted,
      payload: redacted.value,
    })
    const digest = sha256(artifact)
    // `wx` refuses an existing file: preparing an export never clobbers a
    // previous artifact, and the caller must name a fresh destination.
    if (destination !== undefined) await writeFile(destination, artifact, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    return {
      backupId: id,
      sha256: digest,
      bytes: Buffer.byteLength(artifact, 'utf8'),
      destination: destination ?? null,
      published: false,
      redacted: redacted.redacted,
    }
  }

  /**
   * List the migration registry and whether this owner already applied each
   * entry.
   * @param ownerId - the owning identity.
   * @param registry - the migrations to report; defaults to the product registry.
   * @returns one info row per migration, in registry order.
   */
  async listMigrations(
    ownerId: string,
    registry: readonly FaberLoomDataMigration[] = FABERLOOM_DATA_MIGRATIONS,
  ): Promise<FaberLoomMigrationInfo[]> {
    const table = await this.migrationsTable()
    return registry.map((migration) => {
      const record = table.get(`${ownerId}:${migration.id}`)
      return {
        id: migration.id,
        domain: migration.domain,
        describe: migration.describe,
        applied: record !== undefined,
        appliedAt: record === undefined ? null : record.appliedAt,
      }
    })
  }

  /**
   * Apply every registry migration this owner has not applied yet. Each rewrite
   * runs through the same domain handles the services use, and the applied id is
   * recorded only after a successful rewrite, so an interrupted pass re-runs
   * safely and a domain that is not open is reported rather than skipped.
   * @param ownerId - the owning identity.
   * @param registry - the migrations to apply; defaults to the product registry.
   * @returns the ids applied in this pass and the domains that were not open.
   */
  async runMigrations(
    ownerId: string,
    registry: readonly FaberLoomDataMigration[] = FABERLOOM_DATA_MIGRATIONS,
  ): Promise<FaberLoomMigrationReport> {
    const table = await this.migrationsTable()
    const applied: string[] = []
    const skipped: string[] = []
    for (const migration of registry) {
      const key = `${ownerId}:${migration.id}`
      if (table.get(key) !== undefined) continue
      const live = this.liveDomain(migration.domain)
      if (live === undefined) {
        if (!skipped.includes(migration.domain)) skipped.push(migration.domain)
        continue
      }
      let target: KvTable<string, unknown>
      try {
        target = live.table(migration.table)
      } catch {
        if (!skipped.includes(migration.domain)) skipped.push(migration.domain)
        continue
      }
      for (const [recordKey, record] of target.entries()) {
        const next = migration.apply(record as Record<string, unknown>)
        if (next === null) await target.delete(recordKey)
        else await target.put(recordKey, next)
      }
      await table.put(key, { ownerId, id: migration.id, appliedAt: new Date().toISOString() })
      applied.push(migration.id)
    }
    return { applied, skipped }
  }

  /**
   * Delete one backup record.
   * @param ownerId - the owning identity.
   * @param id - backup id.
   * @returns nothing.
   */
  async deleteBackup(ownerId: string, id: string): Promise<void> {
    await this.requireBackup(ownerId, id)
    await (await this.backups()).delete(id)
  }
}

export default FaberLoomBackup
