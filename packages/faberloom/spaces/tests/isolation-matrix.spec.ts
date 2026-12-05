/**
 * W1.5 — Space read isolation matrix.
 *
 * Three Spaces of two tenants: A1 (Sondel), A2 (a colleague in the same company)
 * and B1 (Sonepar). Listing, reading, search, memory and effective context only
 * return what the actor may read; a foreign read by id fails without carrying the
 * other Space's title, context or memory.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomSpaces from '../src/index.ts'
import type { SpaceActor } from '../src/index.ts'
import { approvePendingInheritance } from './helpers/approve-inheritance.ts'

const A1: SpaceActor = { id: 'a1@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }
const A2: SpaceActor = { id: 'a2@sondelsa.com', role: 'client_b2b', companyId: 'co-sondel', readOnly: false }
const B1: SpaceActor = { id: 'b1@sonepar.com', role: 'client_b2b', companyId: 'co-sonepar', readOnly: false }

const open: Context[] = []
afterEach(async () => {
  await Promise.all(open.splice(0).map(ctx => ctx.fiber.dispose()))
})

/** Boot the real storage/domain composition plus the spaces service. */
async function harness() {
  const ctx = new Context()
  open.push(ctx)
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomSpaces)
  return { spaces: ctx.faberloomSpaces }
}

describe('W1.5 space read isolation', () => {
  it('lists only the actor readable Spaces', async () => {
    const { spaces } = await harness()
    const a1 = await spaces.create(A1, { title: 'A1 Marluvas' })
    await spaces.create(A2, { title: 'A2 Compras' })
    const b1 = await spaces.create(B1, { title: 'B1 Sonepar' })

    expect((await spaces.list(A1)).map(space => space.title)).toEqual(['A1 Marluvas'])
    expect((await spaces.list(A2)).map(space => space.title)).toEqual(['A2 Compras'])
    expect((await spaces.list(B1)).map(space => space.id)).toEqual([b1.id])
    expect((await spaces.list(A1)).some(space => space.id === b1.id)).toBe(false)
    expect(a1.id).not.toBe(b1.id)
  })

  it('refuses a foreign read by id without leaking its fields', async () => {
    const { spaces } = await harness()
    const a1 = await spaces.create(A1, { title: 'A1 Privado' })
    await spaces.update(A1, a1.id, { context: { margen: 'secreto-a1' } })
    await spaces.remember(A1, 'memoria privada de A1', [a1.id])
    const b1 = await spaces.create(B1, { title: 'B1 Sonepar' })

    let failure: unknown
    try {
      await spaces.get(B1, a1.id)
    } catch (error) {
      failure = error
    }
    expect(failure).toBeInstanceOf(Error)
    const text = String(failure)
    expect(text).not.toContain('A1 Privado')
    expect(text).not.toContain('secreto-a1')
    expect(text).not.toContain('memoria privada')
    expect((await spaces.list(B1)).map(space => space.id)).toEqual([b1.id])
    // A colleague in the same company is another owner: still foreign.
    await expect(spaces.get(A2, a1.id)).rejects.toThrow()
    expect((await spaces.list(A2)).map(space => space.id)).not.toContain(a1.id)
  })

  it('keeps memory inside the readable subtree', async () => {
    const { spaces } = await harness()
    const a1 = await spaces.create(A1, { title: 'A1 Marluvas' })
    const child = await spaces.create(A1, { title: 'A1 Costa Rica', parentId: a1.id })
    await approvePendingInheritance(spaces, A1, child.id, a1.id)
    await spaces.remember(A1, 'dato de A1', [a1.id])
    const b1 = await spaces.create(B1, { title: 'B1 Sonepar' })
    await spaces.remember(B1, 'dato de B1', [b1.id])

    expect((await spaces.effectiveMemory(A1, child.id)).map(entry => entry.text)).toEqual(['dato de A1'])
    expect((await spaces.effectiveMemory(B1, b1.id)).map(entry => entry.text)).toEqual(['dato de B1'])
    expect((await spaces.effectiveMemory(B1, b1.id)).map(entry => entry.text)).not.toContain('dato de A1')
    await expect(spaces.effectiveMemory(B1, a1.id)).rejects.toThrow()
  })

  it('does not resolve the context of another Space', async () => {
    const { spaces } = await harness()
    const a1 = await spaces.create(A1, { title: 'A1 Marluvas' })
    await spaces.update(A1, a1.id, { context: { moneda: 'CRC', margen: '18' } })
    const b1 = await spaces.create(B1, { title: 'B1 Sonepar' })
    await spaces.update(B1, b1.id, { context: { moneda: 'USD' } })

    const own = await spaces.effectiveContext(A1, a1.id)
    expect(own.resolved.moneda).toBe('CRC')
    const foreign = await spaces.effectiveContext(B1, b1.id)
    expect(foreign.resolved.moneda).toBe('USD')
    expect(foreign.resolved.margen).toBeUndefined()
    await expect(spaces.effectiveContext(B1, a1.id)).rejects.toThrow()
  })

  it('finds only the actor readable Spaces', async () => {
    const { spaces } = await harness()
    const a1 = await spaces.create(A1, { title: 'Marluvas Costa Rica' })
    const b1 = await spaces.create(B1, { title: 'Marluvas Sonepar' })

    expect((await spaces.find(A1, 'Marluvas')).map(match => match.id)).toEqual([a1.id])
    expect((await spaces.find(B1, 'Marluvas')).map(match => match.id)).toEqual([b1.id])
  })
})
