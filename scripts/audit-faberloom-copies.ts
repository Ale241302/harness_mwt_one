#!/usr/bin/env node
/**
 * R2-18 · inventory the copies the pilot keeps, say who reaches each one, and
 * plan the stop of new copies plus the retirement of the ones that must not
 * survive. It never deletes anything by itself: `--apply` only rewrites a
 * synthetic inventory, and a real one stops at the operator procedure.
 *
 * The inventory names, per store, the destination, how many records it holds,
 * who accesses it, its retention, and whether it carries secrets. The plan reads
 * that and decides keep, stop-replication, or retire. A store whose access list
 * nobody wrote is a blocker: a copy with unknown readers cannot be retired
 * safely.
 *
 * Usage:
 *   node --import tsx scripts/audit-faberloom-copies.ts --inventory <file> [--apply] [--out <file>]
 *   node --import tsx scripts/audit-faberloom-copies.ts --inventory <file> --json
 *
 * A real inventory is prepared by hand from the pilot's deployment record and
 * applied with the procedure in `docs/e1/pc3-package.md`. Applying it here is
 * refused on purpose: destroying a real copy needs a person, a credential
 * rotation, and a witness.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** One place the pilot keeps a copy. */
export interface CopyStore {
  /** Stable id used by the plan and the journal. */
  readonly id: string
  /** What produced the copy. */
  readonly kind: 'backup' | 'mirror' | 'export' | 'mail-archive' | 'dump'
  /** Where it lives: host, bucket, folder, or repository. */
  readonly destination: string
  /** True for a fixture; a real store must be retired by the operator procedure. */
  readonly synthetic: boolean
  /** Whether new copies may still be written there. */
  readonly status: 'active' | 'stopped' | 'retired'
  /** Records the copy holds. */
  readonly records: number
  /** Days the copy may be kept after capture. */
  readonly retentionDays: number
  /** True when the copy carries credentials or session tokens. */
  readonly containsSecrets: boolean
  /** Identities or roles that can read the copy. */
  readonly access: readonly string[]
  /** Destinations this store replicates to, if any. */
  readonly replicatedTo?: readonly string[]
  /** ISO-8601 instant the copy was captured. */
  readonly capturedAt: string
}

/** One inventory file. */
export interface CopyInventory {
  /** Owner the copies belong to. */
  readonly ownerId: string
  /** ISO-8601 instant the inventory was taken. */
  readonly capturedAt: string
  /** Every store the pilot knows about. */
  readonly stores: readonly CopyStore[]
}

/** What the audit decided for one store. */
export type CopyVerdict = 'keep' | 'stop-replication' | 'retire'

/** One store as the report reads it. */
export interface CopyStoreReport {
  /** Store id. */
  readonly id: string
  /** What produced the copy. */
  readonly kind: CopyStore['kind']
  /** Where it lives. */
  readonly destination: string
  /** Records the copy holds. */
  readonly records: number
  /** Identities or roles that can read the copy. */
  readonly access: readonly string[]
  /** Days the copy may be kept. */
  readonly retentionDays: number
  /** The decision. */
  readonly verdict: CopyVerdict
  /** Why. */
  readonly reason: string
}

/** One step the operator (or the fixture apply) runs, in order. */
export interface CopyAction {
  /** Store the action belongs to. */
  readonly storeId: string
  /** What to do. */
  readonly action: 'stop-replication' | 'retire' | 'keep'
  /** Why. */
  readonly reason: string
}

/** The audit result. */
export interface CopyAuditReport {
  /** Owner the copies belong to. */
  readonly ownerId: string
  /** Instant the inventory was read. */
  readonly capturedAt: string
  /** Instant the decisions were made. */
  readonly evaluatedAt: string
  /** One row per store, in inventory order. */
  readonly stores: readonly CopyStoreReport[]
  /** Actions in execution order. */
  readonly actions: readonly CopyAction[]
  /** Reasons the plan cannot be applied by this tool. */
  readonly blockers: readonly string[]
  /** True only when every store is synthetic and nothing blocks the plan. */
  readonly canApply: boolean
  /** Totals for the operator. */
  readonly summary: {
    readonly stores: number
    readonly stopReplication: number
    readonly retire: number
    readonly keep: number
    readonly blockers: number
  }
}

/** Days a store was kept, measured from its capture to the evaluation instant. */
function ageDays(store: CopyStore, now: Date): number {
  const captured = Date.parse(store.capturedAt)
  if (Number.isNaN(captured)) return Number.POSITIVE_INFINITY
  return (now.getTime() - captured) / 86_400_000
}

/**
 * Audit one inventory: decide what to keep, what to stop replicating, and what
 * to retire, and name every reason a plan cannot be applied.
 * @param inventory - the stores the pilot knows about.
 * @param now - instant the retention and the age are read.
 * @returns the report and its ordered actions.
 */
export function auditCopies(inventory: CopyInventory, now: Date): CopyAuditReport {
  const stores: CopyStoreReport[] = []
  const actions: CopyAction[] = []
  const blockers: string[] = []

  for (const store of inventory.stores) {
    if (store.status === 'retired') {
      stores.push({ ...row(store), verdict: 'keep', reason: 'ALREADY_RETIRED' })
      actions.push({ storeId: store.id, action: 'keep', reason: 'ALREADY_RETIRED' })
      continue
    }
    if (store.access.length === 0) {
      blockers.push(`ACCESS_UNKNOWN:${store.id}`)
      stores.push({ ...row(store), verdict: 'keep', reason: 'ACCESS_UNKNOWN' })
      actions.push({ storeId: store.id, action: 'keep', reason: 'ACCESS_UNKNOWN' })
      continue
    }
    if (!store.synthetic) blockers.push(`OPERATOR_REQUIRED:${store.id}`)

    const replicates = (store.replicatedTo ?? []).length > 0
    if (replicates) {
      actions.push({ storeId: store.id, action: 'stop-replication', reason: 'REPLICATION_STOPS_FIRST' })
    }
    if (store.containsSecrets) {
      stores.push({ ...row(store), verdict: 'retire', reason: 'SECRETS_IN_COPY' })
      actions.push({ storeId: store.id, action: 'retire', reason: 'SECRETS_IN_COPY' })
      continue
    }
    if (ageDays(store, now) > store.retentionDays) {
      stores.push({ ...row(store), verdict: 'retire', reason: 'RETENTION_EXPIRED' })
      actions.push({ storeId: store.id, action: 'retire', reason: 'RETENTION_EXPIRED' })
      continue
    }
    if (replicates) {
      stores.push({ ...row(store), verdict: 'stop-replication', reason: 'REPLICATION_STOPS_FIRST' })
      continue
    }
    stores.push({ ...row(store), verdict: 'keep', reason: 'NEEDED_FOR_RESTORE' })
    actions.push({ storeId: store.id, action: 'keep', reason: 'NEEDED_FOR_RESTORE' })
  }

  const count = (verdict: CopyVerdict): number => stores.filter(store => store.verdict === verdict).length
  return {
    ownerId: inventory.ownerId,
    capturedAt: inventory.capturedAt,
    evaluatedAt: now.toISOString(),
    stores,
    actions,
    blockers,
    canApply: blockers.length === 0 && inventory.stores.every(store => store.synthetic),
    summary: {
      stores: stores.length,
      stopReplication: count('stop-replication'),
      retire: count('retire'),
      keep: count('keep'),
      blockers: blockers.length,
    },
  }
}

/** The report row of one store, before its verdict. */
function row(store: CopyStore): Omit<CopyStoreReport, 'verdict' | 'reason'> {
  return {
    id: store.id,
    kind: store.kind,
    destination: store.destination,
    records: store.records,
    access: [...store.access],
    retentionDays: store.retentionDays,
  }
}

/**
 * Apply a report to a synthetic inventory: stop the replicas, mark retired
 * stores, and leave a journal entry. Refuses a real inventory or a blocked plan.
 * @param inventory - the inventory the report was computed from.
 * @param report - the audit result.
 * @returns the rewritten inventory and the actions applied.
 * @throws when the plan cannot be applied by this tool.
 */
export function applyRetirement(
  inventory: CopyInventory,
  report: CopyAuditReport,
): { inventory: CopyInventory; applied: readonly CopyAction[] } {
  if (!report.canApply) {
    throw new Error(`faberloom: refusing to apply a copy plan that is blocked or real (${report.blockers.join(', ') || 'non-synthetic stores'})`)
  }
  const stopped = new Set(report.actions.filter(action => action.action === 'stop-replication').map(action => action.storeId))
  const retired = new Set(report.actions.filter(action => action.action === 'retire').map(action => action.storeId))
  return {
    inventory: {
      ...inventory,
      stores: inventory.stores.map((store) => {
        if (retired.has(store.id)) return { ...store, status: 'retired', replicatedTo: [] }
        if (stopped.has(store.id)) return { ...store, status: 'stopped', replicatedTo: [] }
        return store
      }),
    },
    applied: report.actions,
  }
}

/** Read one inventory file. */
function readInventory(path: string): CopyInventory {
  return JSON.parse(readFileSync(resolve(path), 'utf8')) as CopyInventory
}

/** Print the report in the owner's words. */
function describe(report: CopyAuditReport): string {
  const lines = [
    `Copias de ${report.ownerId} — ${String(report.summary.stores)} almacenes`,
    `Evaluado: ${report.evaluatedAt}`,
    '',
  ]
  for (const store of report.stores) {
    lines.push(`- ${store.id} (${store.kind}) en ${store.destination}: ${store.verdict} — ${store.reason}`)
    lines.push(`  registros: ${String(store.records)}; acceso: ${store.access.join(', ')}; retención: ${String(store.retentionDays)} días`)
  }
  if (report.blockers.length > 0) {
    lines.push('', 'Bloqueos:')
    for (const blocker of report.blockers) lines.push(`- ${blocker}`)
  }
  lines.push('', report.canApply ? 'El plan se puede aplicar en un fixture sintético.' : 'El plan NO se aplica aquí: sigue el procedimiento del operador.')
  return lines.join('\n')
}

/** CLI entry. */
function main(argv: readonly string[]): void {
  const args = new Map<string, string | true>()
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === undefined || !argument.startsWith('--')) continue
    const next = argv[index + 1]
    if (next !== undefined && !next.startsWith('--')) {
      args.set(argument.slice(2), next)
      index += 1
    } else {
      args.set(argument.slice(2), true)
    }
  }
  const inventoryPath = args.get('inventory')
  if (typeof inventoryPath !== 'string') {
    process.stderr.write('uso: audit-faberloom-copies --inventory <archivo> [--apply] [--out <archivo>] [--json]\n')
    process.exitCode = 2
    return
  }
  const inventory = readInventory(inventoryPath)
  const report = auditCopies(inventory, new Date())
  process.stdout.write(args.has('json') ? `${JSON.stringify(report, null, 2)}\n` : `${describe(report)}\n`)
  if (!args.has('apply')) return
  const { inventory: next, applied } = applyRetirement(inventory, report)
  const out = args.get('out')
  const target = typeof out === 'string' ? out : inventoryPath
  writeFileSync(resolve(target), `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  process.stdout.write(`Aplicadas ${String(applied.length)} acciones en ${target}\n`)
}

if (process.argv[1] !== undefined && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  main(process.argv.slice(2))
}
