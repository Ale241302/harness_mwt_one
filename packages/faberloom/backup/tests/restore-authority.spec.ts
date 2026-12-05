/**
 * W2.3: a restore never revives authority. A revoked connection stays revoked,
 * a higher revision is not lowered, a revoked grant does not come back, and the
 * preview shows the operator what it keeps and why.
 * F31/previa and F32/exportar are exercised here with their controls.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import { accessDomainSpec } from '../../access/src/spec.ts'
import { connectionsDomainSpec } from '../../connections/src/spec.ts'
import { mcpServerDomainSpec } from '../../mcp-server/src/spec.ts'
import { spacesDomainSpec } from '../../spaces/src/spec.ts'
import { mergeRestoreRecord, planDailyRestore, withPreservations } from '../src/restore-plan.ts'
import { resolveOwner } from '../src/ownership.ts'
import FaberLoomBackup from '../src/index.ts'

const OWNER = 'alvaro@muitowork.com'
const OTHER = 'otro@muitowork.com'
const NOW = '2026-12-01T10:00:00.000Z'

/** Boot storage, the authority domains, the backup service, and a temp export dir. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const connections = await facility.open(connectionsDomainSpec)
  const access = await facility.open(accessDomainSpec)
  const mcp = await facility.open(mcpServerDomainSpec)
  const spaces = await facility.open(spacesDomainSpec)
  await ctx.plugin(FaberLoomBackup)
  const dir = await mkdtemp(join(tmpdir(), 'faberloom-export-'))
  return { ctx, backup: ctx.faberloomBackup, connections, access, mcp, spaces, dir }
}

/** One registry row in the shape the connections domain validates. */
function registry(state: 'requested' | 'approved' | 'revoked', revision: number, extra: Record<string, unknown> = {}) {
  return {
    ownerId: OWNER,
    connectionId: 'cn-1',
    originSpaceId: 'sp-a',
    destinationSpaceId: 'sp-b',
    form: 'extract' as const,
    fields: ['sku'],
    purpose: 'Elegir el repuesto correcto',
    caseId: 'case-1',
    validUntil: null,
    approval: null,
    state,
    revision,
    lastEventId: `evt-${revision}`,
    revokedAt: null,
    revokedBy: null,
    resourceIds: [],
    resourceVersions: {},
    singleUse: false,
    requesterId: null,
    originOwnerId: OWNER,
    rejectedReason: null,
    updatedAt: NOW,
    ...extra,
  }
}

/** One grant in the shape the access domain validates. */
function grant(revoked: boolean, expiresAt: string | null = null) {
  return {
    ownerId: OWNER,
    action: 'mail.send',
    agentId: null,
    context: null,
    note: null,
    grantedAt: NOW,
    expiresAt,
    revoked,
  }
}

/** One space in the shape the spaces domain validates. */
function spaceRecord(ownerId: string, title: string) {
  return {
    ownerId,
    companyId: null,
    title,
    parentId: null,
    inheritContext: false,
    excluded: [],
    members: [],
    context: {},
  }
}

const dirs: string[] = []

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

describe('W2.3 safe restore', () => {
  it('keeps a connection revoked when the snapshot predates the revocation', async () => {
    const { backup, connections, dir } = await harness()
    dirs.push(dir)
    await connections.table('registry').put('owner|cn-1', registry('approved', 2))
    const manifest = await backup.createBackup(OWNER)
    await connections.table('registry').put('owner|cn-1', registry('revoked', 3, {
      revokedAt: NOW,
      revokedBy: OWNER,
    }))

    const restored = await backup.restoreBackup(OWNER, manifest.id)
    expect(connections.table('registry').get('owner|cn-1')).toMatchObject({ state: 'revoked', revision: 3 })
    expect(restored.plan.preservations).toEqual([
      expect.objectContaining({ table: 'registry', reason: 'CONNECTION_REVOKED', live: 'revoked' }),
    ])
    expect(restored.plan.review).toContain('AUTHORITY_PRESERVED')
    expect(restored.plan.counts.authorityPreserved).toBe(1)
  })

  it('never lowers a higher live revision', async () => {
    const { backup, connections, dir } = await harness()
    dirs.push(dir)
    await connections.table('registry').put('owner|cn-1', registry('approved', 1))
    const manifest = await backup.createBackup(OWNER)
    await connections.table('registry').put('owner|cn-1', registry('approved', 2))

    const restored = await backup.restoreBackup(OWNER, manifest.id)
    expect(connections.table('registry').get('owner|cn-1')).toMatchObject({ revision: 2 })
    expect(restored.plan.preservations).toEqual([
      expect.objectContaining({ field: 'revision', reason: 'REVISION_HIGHER' }),
    ])
  })

  it('does not revive a revoked grant', async () => {
    const { backup, access, dir } = await harness()
    dirs.push(dir)
    await access.table('grants').put('g1', grant(false))
    const manifest = await backup.createBackup(OWNER)
    await access.table('grants').put('g1', grant(true))

    const restored = await backup.restoreBackup(OWNER, manifest.id)
    expect(access.table('grants').get('g1')).toMatchObject({ revoked: true })
    expect(restored.plan.preservations.map(item => item.reason)).toEqual(
      expect.arrayContaining(['GRANT_REVOKED']),
    )
  })

  it('does not re-arm an expired grant or extend its window', async () => {
    const { backup, access, dir } = await harness()
    dirs.push(dir)
    const past = new Date(Date.now() - 86_400_000).toISOString()
    const future = new Date(Date.now() + 86_400_000).toISOString()
    await access.table('grants').put('expired', grant(false, null))
    await access.table('grants').put('live-window', grant(false, null))
    const manifest = await backup.createBackup(OWNER)
    await access.table('grants').put('expired', grant(false, past))
    await access.table('grants').put('live-window', grant(false, future))

    const restored = await backup.restoreBackup(OWNER, manifest.id)
    expect(access.table('grants').get('expired')).toMatchObject({ expiresAt: past })
    expect(access.table('grants').get('live-window')).toMatchObject({ expiresAt: future })
    expect(restored.plan.preservations.map(item => item.reason)).toEqual(
      expect.arrayContaining(['GRANT_EXPIRED', 'GRANT_EXPIRY_NOT_EXTENDED']),
    )
  })

  it('never captures or restores another owner row', async () => {
    const { backup, access, dir } = await harness()
    dirs.push(dir)
    await access.table('grants').put('owner-grant', grant(false))
    await access.table('grants').put('other-grant', { ...grant(false), ownerId: OTHER, action: 'other.action' })
    const manifest = await backup.createBackup(OWNER)
    const grants = manifest.domains.find(domain => domain.domain === 'faberloom_grants')
    expect(grants?.tables.find(table => table.table === 'grants')?.recordCount).toBe(1)

    await access.table('grants').put('other-grant', { ...grant(true), ownerId: OTHER, action: 'other.action' })
    await backup.restoreBackup(OWNER, manifest.id)
    expect(access.table('grants').get('other-grant')).toMatchObject({ revoked: true })
  })

  it('keeps a paused routine and adds a new record the live store lacks', async () => {
    expect(mergeRestoreRecord('faberloom_routines', 'routines', 'r1', { status: 'paused' }, { status: 'active' }))
      .toMatchObject({ value: { status: 'paused' }, preservation: { reason: 'ROUTINE_PAUSED' } })
    expect(mergeRestoreRecord('faberloom_memory', 'teachings', 't2', undefined, { status: 'candidate' }))
      .toMatchObject({ value: { status: 'candidate' }, preservation: null })
  })

  it('records a write-time preservation in the plan and the count', () => {
    const base = planDailyRestore({}).plan
    const tables = [{ domain: 'faberloom_connections', table: 'registry', written: 1 }]
    const late = [{
      domain: 'faberloom_connections',
      table: 'registry',
      key: 'owner|cn-1',
      field: 'state',
      snapshot: 'approved',
      live: 'revoked',
      reason: 'CONNECTION_REVOKED' as const,
    }]
    const result = withPreservations(base, tables, late)
    expect(result.plan.counts.authorityPreserved).toBe(1)
    expect(result.plan.preservations).toEqual(late)
    expect(result.plan.review).toContain('AUTHORITY_PRESERVED')
    expect(result.tables[0]?.written).toBe(0)
  })

  it('previews the same decision without writing', async () => {
    const { backup, connections, dir } = await harness()
    dirs.push(dir)
    await connections.table('registry').put('owner|cn-1', registry('approved', 2))
    const manifest = await backup.createBackup(OWNER)
    await connections.table('registry').put('owner|cn-1', registry('revoked', 3, {
      revokedAt: NOW,
      revokedBy: OWNER,
    }))

    const preview = await backup.previewRestore(OWNER, manifest.id)
    const row = preview.comparison.find(item => item.table === 'registry')
    expect(row).toMatchObject({ decision: 'keep-live', reason: 'CONNECTION_REVOKED' })
    expect(connections.table('registry').get('owner|cn-1')).toMatchObject({ state: 'revoked', revision: 3 })
  })

  it('resolves a file owner through its space', async () => {
    const { backup, spaces, dir } = await harness()
    dirs.push(dir)
    const space = (ownerId: string, title: string) => ({
      ownerId,
      companyId: null,
      title,
      parentId: null,
      inheritContext: false,
      excluded: [],
      members: [],
      context: {},
    })
    await spaces.table('spaces').put('sp-a' as never, space(OWNER, 'Marluvas') as never)
    await spaces.table('spaces').put('sp-b' as never, space(OTHER, 'Tecmater') as never)
    await spaces.table('files').put('file-a', {
      spaceId: 'sp-a',
      name: 'a.txt',
      mediaType: 'text/plain',
      size: 1,
      sha256: 'a',
      contentBase64: 'T1dORVI=',
      createdAt: NOW,
    } as never)
    await spaces.table('files').put('file-b', {
      spaceId: 'sp-b',
      name: 'b.txt',
      mediaType: 'text/plain',
      size: 1,
      sha256: 'b',
      contentBase64: 'T1RIRVI=',
      createdAt: NOW,
    } as never)
    const manifest = await backup.createBackup(OWNER)
    const files = manifest.domains.find(domain => domain.domain === 'faberloom_spaces')
      ?.tables.find(table => table.table === 'files')
    expect(files?.recordCount).toBe(1)
  })

  it('restores a file whose space was deleted after the snapshot', async () => {
    const { backup, spaces, dir } = await harness()
    dirs.push(dir)
    await spaces.table('spaces').put('sp-a' as never, spaceRecord(OWNER, 'Marluvas') as never)
    await spaces.table('files').put('file-a', {
      spaceId: 'sp-a',
      name: 'a.txt',
      mediaType: 'text/plain',
      size: 1,
      sha256: 'a',
      contentBase64: 'T1dORVI=',
      createdAt: NOW,
    } as never)
    const manifest = await backup.createBackup(OWNER)
    await spaces.table('files').delete('file-a')
    await spaces.table('spaces').delete('sp-a' as never)

    const restored = await backup.restoreBackup(OWNER, manifest.id)
    expect(spaces.table('spaces').get('sp-a' as never)).toMatchObject({ ownerId: OWNER })
    expect(spaces.table('files').get('file-a')).toMatchObject({ contentBase64: 'T1dORVI=' })
    expect(restored.skipped).toEqual([])
  })

  it('resolves the owner for every per-owner table without a direct ownerId', () => {
    const parents: Record<string, Record<string, unknown>> = {
      spaces: { 'sp-a': { ownerId: OWNER } },
      routines: { 'r-1': { ownerId: OWNER } },
      executions: { 'e-1': { ownerId: OWNER } },
      agents: { 'a-1': { ownerId: OWNER } },
    }
    const lookup = (table: string, key: string): unknown => parents[table]?.[key]
    expect(resolveOwner('faberloom_spaces', 'files', 'f', { spaceId: 'sp-a' }, lookup)).toBe(OWNER)
    expect(resolveOwner('faberloom_routines', 'routine_versions', 'r-1:2', { routineId: 'r-1' }, lookup)).toBe(OWNER)
    expect(resolveOwner('faberloom_routines', 'effects', 'e-1:step', {}, lookup)).toBe(OWNER)
    expect(resolveOwner('faberloom_agents', 'selections', 's', { agentId: 'a-1' }, lookup)).toBe(OWNER)
    expect(resolveOwner('faberloom_agents', 'outcomes', 'o', { agentId: 'a-1' }, lookup)).toBe(OWNER)
    expect(resolveOwner('faberloom_spaces', 'files', 'f', { spaceId: 'missing' }, lookup)).toBeUndefined()
    expect(resolveOwner('faberloom_routines', 'effects', 'no-separator', {}, lookup)).toBeUndefined()
  })

  it('does not write a foreign row carried by a legacy snapshot', async () => {
    const { backup, access, ctx, dir } = await harness()
    dirs.push(dir)
    await access.table('grants').put('owner-grant', grant(false))
    const manifest = await backup.createBackup(OWNER)
    const domain = ctx.storageDomain.get('faberloom_backup')
    if (domain === undefined) throw new Error('backup domain not open')
    const backups = domain.table('backups')
    const record = backups.get(manifest.id) as { payload: string } | undefined
    if (record === undefined) throw new Error('backup record missing')
    const payload = JSON.parse(record.payload) as {
      faberloom_grants: { grants: Record<string, unknown> }
    }
    payload.faberloom_grants.grants['foreign'] = { ...grant(false), ownerId: OTHER, action: 'foreign.action' }
    const next = JSON.stringify(payload)
    await backups.update(manifest.id, current => ({
      ...(current as object),
      payload: next,
      digest: createHash('sha256').update(next).digest('hex'),
    }))

    await backup.restoreBackup(OWNER, manifest.id)
    expect(access.table('grants').get('foreign')).toBeUndefined()
  })

  it('prepares an inert export artifact with its hash, redacts credentials, and does not publish it', async () => {
    const { backup, connections, mcp, dir } = await harness()
    dirs.push(dir)
    await connections.table('connections').put('cn-1', {
      ownerId: OWNER,
      kind: 'imap',
      label: 'Buzón',
      host: 'imap.example.com',
      port: 993,
      secure: true,
      starttls: false,
      primary: true,
      username: 'a@example.com',
      secret: 'super-secret-password',
      destination: null,
      retentionDays: null,
      createdAt: NOW,
      updatedAt: NOW,
    })
    await mcp.table('tokens').put('fbl_supersecret_token', {
      ownerId: OWNER,
      label: 'Claude',
      createdAt: NOW,
      revokedAt: null,
      scopes: null,
      companyId: null,
      spaceId: null,
      referenceId: null,
      expiresAt: null,
    })
    const manifest = await backup.createBackup(OWNER)
    const destination = join(dir, 'export.json')

    const artifact = await backup.prepareExport(OWNER, manifest.id, destination)
    expect(artifact).toMatchObject({ backupId: manifest.id, destination, published: false })
    expect(artifact.redacted).toBeGreaterThan(0)
    const bytes = await readFile(destination, 'utf8')
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(artifact.sha256)
    expect(artifact.bytes).toBe(Buffer.byteLength(bytes, 'utf8'))
    expect(bytes).toContain(manifest.id)
    expect(bytes).toContain('[redacted]')
    expect(bytes).not.toContain('super-secret-password')
    expect(bytes).not.toContain('fbl_supersecret_token')
  })

  it('refuses to overwrite an existing export artifact', async () => {
    const { backup, dir } = await harness()
    dirs.push(dir)
    const manifest = await backup.createBackup(OWNER)
    const destination = join(dir, 'export.json')
    await backup.prepareExport(OWNER, manifest.id, destination)
    await expect(backup.prepareExport(OWNER, manifest.id, destination)).rejects.toThrow()
  })
})
