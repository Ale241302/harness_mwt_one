// R2-18: the copy inventory and retirement plan. The pilot's stores are read,
// each one gets keep / stop-replication / retire with its reason, and only a
// synthetic, unblocked inventory may be applied by this tool.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  applyRetirement,
  auditCopies,
  type CopyInventory,
  type CopyStore,
} from './audit-faberloom-copies.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURE = JSON.parse(readFileSync(join(HERE, 'fixtures', 'faberloom-copies', 'pilot-synthetic.json'), 'utf8')) as CopyInventory
const NOW = new Date('2026-11-23T12:00:00.000Z')
const OWNER = 'piloto@muitowork.com'

/** One store with the fixture defaults, so each test states only its difference. */
function store(extra: Partial<CopyStore> = {}): CopyStore {
  return {
    id: 'store-1',
    kind: 'backup',
    destination: 'dsn-home/faberloom_backup',
    synthetic: true,
    status: 'active',
    records: 3,
    retentionDays: 30,
    containsSecrets: false,
    access: ['owner'],
    capturedAt: '2026-11-22T10:00:00.000Z',
    ...extra,
  }
}

const inventory = (stores: readonly CopyStore[]): CopyInventory => ({ ownerId: OWNER, capturedAt: NOW.toISOString(), stores })

describe('auditCopies', () => {
  it('plans the pilot fixture: stop the replica first, retire secrets and the expired dump, keep what restores', () => {
    const report = auditCopies(FIXTURE, NOW)
    expect(Object.fromEntries(report.stores.map(row => [row.id, `${row.verdict}:${row.reason}`]))).toEqual({
      'mirror-journal': 'stop-replication:REPLICATION_STOPS_FIRST',
      'local-backup': 'keep:NEEDED_FOR_RESTORE',
      'cfg-export': 'retire:SECRETS_IN_COPY',
      'old-dump': 'retire:RETENTION_EXPIRED',
      'retired-export': 'keep:ALREADY_RETIRED',
    })
    expect(report.actions.map(action => `${action.storeId}:${action.action}`)).toEqual([
      'mirror-journal:stop-replication',
      'local-backup:keep',
      'cfg-export:retire',
      'old-dump:retire',
      'retired-export:keep',
    ])
    expect(report.summary).toMatchObject({ stores: 5, stopReplication: 1, retire: 2, keep: 2, blockers: 0 })
    expect(report.blockers).toEqual([])
    expect(report.canApply).toBe(true)
  })

  it('blocks a copy whose readers nobody wrote', () => {
    const report = auditCopies(inventory([store({ access: [] })]), NOW)
    expect(report.stores[0]).toMatchObject({ verdict: 'keep', reason: 'ACCESS_UNKNOWN' })
    expect(report.blockers).toEqual(['ACCESS_UNKNOWN:store-1'])
    expect(report.canApply).toBe(false)
  })

  it('blocks a real store and keeps a stopped replica out of the replication block', () => {
    const real = auditCopies(inventory([store({ synthetic: false })]), NOW)
    expect(real.blockers).toContain('OPERATOR_REQUIRED:store-1')
    expect(real.canApply).toBe(false)

    const stopped = auditCopies(inventory([store({ status: 'stopped', replicatedTo: ['harness.mwt.one'] })]), NOW)
    expect(stopped.stores[0]).toMatchObject({ verdict: 'stop-replication' })
    expect(stopped.blockers).toEqual([])
    expect(stopped.canApply).toBe(true)
  })

  it('retires an unreadable capture date and keeps a fresh copy', () => {
    expect(auditCopies(inventory([store({ capturedAt: 'not-a-date' })]), NOW).stores[0]).toMatchObject({ verdict: 'retire', reason: 'RETENTION_EXPIRED' })
    expect(auditCopies(inventory([store()]), NOW).stores[0]).toMatchObject({ verdict: 'keep', reason: 'NEEDED_FOR_RESTORE' })
  })

  it('is deterministic for the same inventory and instant', () => {
    expect(auditCopies(FIXTURE, NOW)).toEqual(auditCopies(FIXTURE, NOW))
  })
})

describe('applyRetirement', () => {
  it('stops the replica and retires secrets and the expired dump in the fixture', () => {
    const { inventory: next, applied } = applyRetirement(FIXTURE, auditCopies(FIXTURE, NOW))
    expect(next.stores.map(entry => `${entry.id}:${entry.status}`)).toEqual([
      'mirror-journal:stopped',
      'local-backup:active',
      'cfg-export:retired',
      'old-dump:retired',
      'retired-export:retired',
    ])
    expect(next.stores[0]?.replicatedTo).toEqual([])
    // The kept copy still holds its records, so a restore has something to read.
    expect(next.stores[1]).toEqual(FIXTURE.stores[1])
    expect(applied).toHaveLength(5)
  })

  it('refuses a plan with an unknown reader', () => {
    const blocked = inventory([store({ access: [] })])
    expect(() => applyRetirement(blocked, auditCopies(blocked, NOW)))
      .toThrow('refusing to apply a copy plan that is blocked or real')
  })

  it('refuses a non-synthetic inventory even with no other blocker', () => {
    const real = inventory([store({ synthetic: false })])
    expect(() => applyRetirement(real, auditCopies(real, NOW))).toThrow('OPERATOR_REQUIRED:store-1')
  })

  it('stops and retires a synthetic inventory without deleting the kept copy', () => {
    const synthetic = inventory([
      store({ id: 'replica', kind: 'mirror', replicatedTo: ['harness.mwt.one'] }),
      store({ id: 'secret', containsSecrets: true }),
      store({ id: 'kept' }),
    ])
    const { inventory: next, applied } = applyRetirement(synthetic, auditCopies(synthetic, NOW))
    expect(next.stores.map(entry => [entry.id, entry.status, entry.replicatedTo])).toEqual([
      ['replica', 'stopped', []],
      ['secret', 'retired', []],
      ['kept', 'active', undefined],
    ])
    expect(applied).toHaveLength(3)
    // The kept store is untouched, so a restore still has something to read.
    expect(next.stores[2]).toEqual(synthetic.stores[2])
  })
})
