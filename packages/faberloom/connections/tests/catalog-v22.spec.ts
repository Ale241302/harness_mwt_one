/**
 * W2.1: the exportable catalog classifies every resource and only shows the
 * descriptors one actor may discover. A hidden resource changes neither the
 * list nor its count, and an unclassified or unreviewed resource never travels.
 */
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomConnections from '../src/index.ts'
import { classifyResource, type CatalogRequester } from '../src/catalog.ts'

const OWNER = 'owner@muitowork.com'

/** Boot storage plus the connections service, with an optional access double. */
async function harness(access?: { readonly check: (request: unknown) => Promise<{ readonly allowed: boolean }> }) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  if (access !== undefined) ctx.provide('faberloomAccess', access as never)
  await ctx.plugin(FaberLoomConnections)
  return { connections: ctx.faberloomConnections }
}

/** The owner acting for Marluvas. */
const OWNER_REQUESTER: CatalogRequester = {
  ownerId: OWNER,
  actorId: OWNER,
  companyId: 'marluvas',
  audiences: ['owner'],
}

/** One complete exportable resource the catalog may publish. */
function resource(overrides: Partial<Parameters<typeof classifyResource>[0]> = {}) {
  return {
    id: 'res-1',
    version: '1',
    provenance: 'erp',
    companyId: 'marluvas',
    spaceId: 'sp-1',
    audiences: ['owner'],
    dataClass: 'N2' as const,
    reviewed: true,
    exportableFields: ['sku', 'description'],
    descriptor: { alias: 'Ficha técnica', purpose: 'Elegir el repuesto correcto', audiences: ['owner'] },
    ...overrides,
  }
}

describe('W2.1 exportable catalog', () => {
  it('hides an undiscoverable resource from the list, the count, and the serialized page', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({ id: 'visible' }))
    await connections.registerCatalogResource(OWNER, resource({
      id: 'other-audience',
      descriptor: { alias: 'Secreto', purpose: 'No debe verse', audiences: ['distribuidor'] },
    }))
    await connections.registerCatalogResource(OWNER, resource({ id: 'unclassified', dataClass: null }))

    const page = await connections.catalog(OWNER_REQUESTER)
    expect(page.total).toBe(1)
    expect(page.items.map(item => item.id)).toEqual(['visible'])
    const serialized = JSON.stringify(page)
    expect(serialized).not.toContain('other-audience')
    expect(serialized).not.toContain('unclassified')
    expect(serialized).not.toContain('Secreto')
  })

  it('never exports an unclassified, unreviewed, mixed, or inherited resource', async () => {
    expect(classifyResource(resource({ dataClass: null })).blockingReasons).toContain('UNCLASSIFIED')
    expect(classifyResource(resource({ dataClass: null })).exportable).toBe(false)
    expect(classifyResource(resource({ reviewed: false })).blockingReasons).toContain('UNREVIEWED')
    expect(classifyResource(resource({ mixed: true })).blockingReasons).toContain('MIXED')
    expect(classifyResource(resource({ inherited: true })).blockingReasons).toContain('INHERITED')
    expect(classifyResource(resource()).exportable).toBe(true)

    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({ id: 'unreviewed', reviewed: false }))
    await connections.registerCatalogResource(OWNER, resource({ id: 'mixed', mixed: true }))
    await connections.registerCatalogResource(OWNER, resource({ id: 'inherited', inherited: true }))
    const page = await connections.catalog(OWNER_REQUESTER)
    expect(page.items).toEqual([])
    expect(page.total).toBe(0)
  })

  it('never exports a CEO-ONLY resource or an N4 resource', async () => {
    expect(classifyResource(resource({ ceoOnly: true })).blockingReasons).toContain('CEO_ONLY')
    expect(classifyResource(resource({ dataClass: 'N4' })).blockingReasons).toContain('N4')

    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({ id: 'ceo', ceoOnly: true }))
    await connections.registerCatalogResource(OWNER, resource({ id: 'n4', dataClass: 'N4' }))
    expect((await connections.catalog(OWNER_REQUESTER)).total).toBe(0)
  })

  it('keeps an N3 resource inside its distributor', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({
      id: 'n3',
      dataClass: 'N3',
      distributorId: 'dist-a',
    }))
    const other: CatalogRequester = { ...OWNER_REQUESTER, distributorId: 'dist-b', audiences: ['owner'] }
    const same: CatalogRequester = { ...OWNER_REQUESTER, distributorId: 'dist-a', audiences: ['owner'] }
    expect((await connections.catalog(other)).total).toBe(0)
    expect((await connections.catalog(same)).total).toBe(1)
  })

  it('removes prices, costs, margins, discounts, and commercial conditions between Marluvas and Tecmater', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({
      id: 'commercial',
      brandId: 'marluvas',
      exportableFields: ['sku', 'price', 'listPrice', 'cost', 'marginPct', 'discount', 'commercialConditions', 'description'],
    }))
    const tecmater: CatalogRequester = { ...OWNER_REQUESTER, companyId: 'tecmater', audiences: ['owner'] }
    const cross = await connections.catalog(tecmater)
    expect(cross.items[0]?.fields).toEqual(['sku', 'description'])
    const own = await connections.catalog(OWNER_REQUESTER)
    expect(own.items[0]?.fields).toEqual([
      'sku', 'price', 'listPrice', 'cost', 'marginPct', 'discount', 'commercialConditions', 'description',
    ])
  })

  it('keeps the commercial exclusion when the brand is unknown or empty', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({
      id: 'unknown-brand',
      companyId: 'marluvas',
      brandId: 'muitowork',
      exportableFields: ['sku', 'price', 'marginPct'],
    }))
    await connections.registerCatalogResource(OWNER, resource({
      id: 'empty-brand',
      companyId: 'marluvas',
      brandId: '',
      exportableFields: ['sku', 'price', 'marginPct'],
    }))
    const tecmater: CatalogRequester = { ...OWNER_REQUESTER, companyId: 'tecmater', audiences: ['owner'] }
    const page = await connections.catalog(tecmater)
    expect(page.items.map(item => item.fields)).toEqual([['sku'], ['sku']])
  })

  it('publishes only the metadata the requester may see, and no origin title or provenance', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({
      id: 'res-1',
      provenance: 'Contrato Marluvas sept.pdf',
    }))
    const item = (await connections.catalog(OWNER_REQUESTER)).items[0]
    expect(item).toMatchObject({
      id: 'res-1',
      version: '1',
      companyId: 'marluvas',
      distributorId: null,
      brandId: null,
      alias: 'Ficha técnica',
      purpose: 'Elegir el repuesto correcto',
      dataClass: 'N2',
      fields: ['sku', 'description'],
    })
    expect(item).not.toHaveProperty('title')
    expect(item).not.toHaveProperty('name')
    expect(item).not.toHaveProperty('provenance')
    expect(JSON.stringify(item)).not.toContain('Contrato Marluvas')
  })

  it('never widens the descriptor beyond the resource audiences', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({
      id: 'widened',
      audiences: ['owner'],
      descriptor: { alias: 'Público', purpose: 'No debería verse', audiences: ['public'] },
    }))
    const publicRequester: CatalogRequester = { ...OWNER_REQUESTER, audiences: ['public'] }
    expect((await connections.catalog(publicRequester)).total).toBe(0)
  })

  it('limits a space-scoped requester to its own space', async () => {
    const { connections } = await harness()
    await connections.registerCatalogResource(OWNER, resource({ id: 'sp-1-resource', spaceId: 'sp-1' }))
    const scoped: CatalogRequester = { ...OWNER_REQUESTER, spaceId: 'sp-2' }
    expect((await connections.catalog(scoped)).total).toBe(0)
    const same: CatalogRequester = { ...OWNER_REQUESTER, spaceId: 'sp-1' }
    expect((await connections.catalog(same)).total).toBe(1)
  })

  it('refuses discovery to another actor without an active access grant', async () => {
    const denied = { check: vi.fn(async () => ({ allowed: false })) }
    const first = await harness(denied)
    await first.connections.registerCatalogResource(OWNER, resource())
    const guest: CatalogRequester = { ownerId: OWNER, actorId: 'guest@example.com', companyId: 'marluvas', audiences: ['owner'] }
    expect((await first.connections.catalog(guest)).total).toBe(0)
    expect(denied.check).toHaveBeenCalledWith(expect.objectContaining({ action: 'connections.discover', agentId: 'guest@example.com' }))

    const allowed = { check: vi.fn(async () => ({ allowed: true })) }
    const second = await harness(allowed)
    await second.connections.registerCatalogResource(OWNER, resource())
    expect((await second.connections.catalog(guest)).total).toBe(1)
  })

  it('keeps the catalog revision monotonic when a resource is re-registered', async () => {
    const { connections } = await harness()
    const first = await connections.registerCatalogResource(OWNER, resource())
    const second = await connections.registerCatalogResource(OWNER, resource({ version: '2' }))
    expect(first.revision).toBe(1)
    expect(second.revision).toBe(2)
    expect(second.createdAt).toBe(first.createdAt)
  })
})
