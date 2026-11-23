// Two verified defects in the copy payload: the MCP servers were never captured
// because the domain name was wrong, and a mailbox password travelled in clear
// text inside the snapshot. Capture redacts the secret, the digest stays stable,
// a restore leaves the connection without a secret, and the saved MCP servers
// come back.
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import { mcpRegistryDomainSpec } from '../../mcp-registry/src/spec.ts'
import FaberLoomConnections from '../../connections/src/index.ts'
import FaberLoomBackup from '../src/index.ts'
import { planDailyRestore } from '../src/restore-plan.ts'

const OWNER = 'compras2@sondelsa.com'

/** Boot storage, the connections service, and the backup service over one medium. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomConnections)
  await ctx.plugin(FaberLoomBackup)
  return { ctx, facility, connections: ctx.faberloomConnections, backup: ctx.faberloomBackup }
}

/** One saved IMAP connection carrying a password. */
async function imap(connections: Context['faberloomConnections'], secret: string, id?: string): Promise<string> {
  const row = await connections.save(OWNER, {
    ...id === undefined ? {} : { id },
    kind: 'imap',
    label: 'Buzón de compras',
    host: 'imap.example.com',
    port: 993,
    secure: true,
    username: 'compras',
    secret,
  })
  return row.id
}

/** The stored payload of one backup record, read from the backup domain. */
function storedPayload(facility: DomainFacility, id: string): string {
  const record = facility.get('faberloom_backup')?.table('backups').get(id)
  if (record === undefined) throw new Error('the backup record is missing')
  return String((record as { payload: unknown }).payload)
}

describe('copy payload secrets', () => {
  it('never writes the mailbox password and keeps the digest stable', async () => {
    const { facility, connections, backup } = await harness()
    const id = await imap(connections, 'hunter2-super-secret')

    const first = await backup.createBackup(OWNER)
    const payload = storedPayload(facility, first.id)
    expect(payload).not.toContain('hunter2-super-secret')
    const records = (JSON.parse(payload) as {
      faberloom_connections: { connections: Record<string, { secret: unknown; label: string; port: number }> }
    })
    expect(records.faberloom_connections.connections[id]).toMatchObject({ secret: null, label: 'Buzón de compras' })

    // The rest of the row travels: a copy still documents which mailbox existed.
    expect(records.faberloom_connections.connections[id]?.port).toBe(993)

    const second = await backup.createBackup(OWNER)
    expect(second.digest).toBe(first.digest)
    expect(JSON.parse(storedPayload(facility, second.id))).toEqual(JSON.parse(payload))
  })

  it('restores the connection without its secret, so the owner retypes it', async () => {
    const { facility, connections, backup } = await harness()
    const id = await imap(connections, 'hunter2-super-secret')
    const manifest = await backup.createBackup(OWNER)

    // Lose the row before the restore, as a lost day would.
    const table = facility.get('faberloom_connections')?.table('connections')
    await table?.delete(id)
    expect((await connections.list(OWNER)).find(row => row.id === id)).toBeUndefined()

    const restored = await backup.restoreBackup(OWNER, manifest.id, {})
    const row = (await connections.list(OWNER)).find(connection => connection.id === id)
    expect(row).toMatchObject({ id, label: 'Buzón de compras', username: 'compras', hasSecret: false })
    // The copy never carried the password, so the restore tells the owner to
    // retype it even though there was nothing left to redact.
    expect(restored.plan.review).toEqual(['CONNECTION_SECRETS_REQUIRE_REENTRY', 'COPIES_NOT_REPLICATED'])
    expect(restored.plan.counts).toMatchObject({ connectionsRestored: 1, connectionSecretsRedacted: 0 })
    expect(restored.plan.degraded).toBe(true)
  })

  it('redacts a secret carried by an older copy and reports the re-entry', () => {
    const { payload, plan } = planDailyRestore({
      faberloom_connections: {
        connections: {
          'c-1': { ownerId: OWNER, kind: 'imap', label: 'Buzón', secret: 'old-password', port: 993 },
          'c-2': { ownerId: OWNER, kind: 'smtp', label: 'Salida', secret: null },
        },
      },
    }, '2026-11-23T12:00:00.000Z')

    expect(payload['faberloom_connections']?.['connections']?.['c-1']).toMatchObject({ secret: null, port: 993 })
    expect(payload['faberloom_connections']?.['connections']?.['c-2']).toMatchObject({ secret: null })
    expect(JSON.stringify(payload)).not.toContain('old-password')
    expect(plan.counts.connectionSecretsRedacted).toBe(1)
    expect(plan.review).toEqual(['CONNECTION_SECRETS_REQUIRE_REENTRY', 'COPIES_NOT_REPLICATED'])
    expect(plan.changes).toEqual([{
      domain: 'faberloom_connections',
      table: 'connections',
      key: 'c-1',
      field: 'secret',
      from: '<stored>',
      to: null,
      reason: 'CONNECTION_SECRETS_REQUIRE_REENTRY',
    }])
  })
})

describe('saved MCP servers', () => {
  it('captures and restores a saved server from the registry domain', async () => {
    const { facility, backup } = await harness()
    const domain = await facility.open(mcpRegistryDomainSpec)
    const key = `${OWNER}:sicop`
    await domain.table('servers').put(key, {
      ownerId: OWNER,
      name: 'sicop',
      transport: { transport: 'streamable-http', url: 'https://sicop.example/mcp' },
      env: [],
      headers: [{ name: 'Authorization', credentialRef: 'mcp:sicop:authorization' }],
      enabled: false,
      createdAt: '2026-11-20T10:00:00.000Z',
      updatedAt: '2026-11-20T10:00:00.000Z',
    })

    const manifest = await backup.createBackup(OWNER)
    expect(manifest.domains.map(entry => entry.domain)).toContain('faberloom_mcp_registry')
    expect(manifest.domains.flatMap(entry => entry.tables.map(table => `${entry.domain}.${table.table}`)))
      .toContain('faberloom_mcp_registry.servers')

    await domain.table('servers').delete(key)
    expect(domain.table('servers').get(key)).toBeUndefined()

    await backup.restoreBackup(OWNER, manifest.id, {})
    expect(domain.table('servers').get(key)).toMatchObject({
      name: 'sicop',
      enabled: false,
      transport: { transport: 'streamable-http', url: 'https://sicop.example/mcp' },
      headers: [{ name: 'Authorization', credentialRef: 'mcp:sicop:authorization' }],
    })
    // A restored server stays disabled: it does not mount anything by itself.
    expect(domain.table('servers').get(key)?.enabled).toBe(false)
  })
})
