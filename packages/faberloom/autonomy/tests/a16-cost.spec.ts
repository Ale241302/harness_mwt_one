import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAutonomy, {
  type AutonomyActor,
  type AutonomyUsageInput,
} from '../src/index.ts'

const TENANT = 'eguisa'
const OWNER: AutonomyActor = { id: 'owner@eguisa.test', companyId: TENANT, role: 'owner' }

async function harness(budget: { amount: number; currency: string } | null = null) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAutonomy, { budget })
  return ctx.faberloomAutonomy
}

function usage(overrides: Partial<AutonomyUsageInput> = {}): AutonomyUsageInput {
  return {
    tenantId: TENANT,
    spaceId: 'compras',
    routineId: 'proveedores',
    routineVersion: 3,
    executionId: 'exec-1',
    stepId: 'step-1',
    agentId: 'agent-proforma',
    actionType: 'mail.send',
    source: 'dispatcher',
    at: '2026-10-01T00:00:00.000Z',
    cost: 0.25,
    currency: 'USD',
    ...overrides,
  }
}

describe('A16 · costo medido o no disponible', () => {
  it('dos espacios no se suman cruzados y repetir la lectura no añade uso', async () => {
    const autonomy = await harness()
    await autonomy.recordUsage(OWNER, usage())
    await autonomy.recordUsage(OWNER, usage({ spaceId: 'ventas', executionId: 'exec-2', cost: 9 }))

    const first = await autonomy.usage(OWNER, { tenantId: TENANT, spaceId: 'compras' })
    const second = await autonomy.usage(OWNER, { tenantId: TENANT, spaceId: 'compras' })
    expect(first.cost).toBeCloseTo(0.25, 6)
    expect(second.cost).toBeCloseTo(0.25, 6)
    expect(second.entries).toBe(1)
    expect(first.availability).toBe('measured')
  })

  it('un costo ausente se rotula no disponible y no se pinta como cero', async () => {
    const autonomy = await harness()
    await autonomy.recordUsage(OWNER, usage({ cost: null, currency: null, executionId: 'exec-null' }))
    const summary = await autonomy.usage(OWNER, { tenantId: TENANT })
    expect(summary.availability).toBe('unavailable')
    expect(summary.cost).toBeNull()
    expect(summary.missing).toBe(1)
    expect(summary.limit).toBeNull()
  })

  it('parcial no es lo mismo que medido ni que no disponible', async () => {
    const autonomy = await harness()
    await autonomy.recordUsage(OWNER, usage({ executionId: 'exec-a', cost: 0.5 }))
    await autonomy.recordUsage(OWNER, usage({ executionId: 'exec-b', cost: null, currency: null }))
    const summary = await autonomy.usage(OWNER, { tenantId: TENANT })
    expect(summary.availability).toBe('partial')
    expect(summary.cost).toBeCloseTo(0.5, 6)
    expect(summary.measured).toBe(1)
    expect(summary.missing).toBe(1)
  })

  it('no suma monedas distintas', async () => {
    const autonomy = await harness()
    await autonomy.recordUsage(OWNER, usage({ executionId: 'exec-usd', cost: 0.5, currency: 'USD' }))
    await autonomy.recordUsage(OWNER, usage({ executionId: 'exec-eur', cost: 0.5, currency: 'EUR' }))
    const summary = await autonomy.usage(OWNER, { tenantId: TENANT })
    expect(summary.availability).toBe('unavailable')
    expect(summary.cost).toBeNull()
    expect(summary.currency).toBeNull()
  })

  it('«sin límite» y «costo no disponible» son estados distintos', async () => {
    const noLimit = await harness(null)
    await noLimit.recordUsage(OWNER, usage({ cost: 0.4 }))
    const open = await noLimit.budgetDecision(OWNER, {
      spaceId: 'compras', routineId: 'proveedores', routineVersion: 3, source: 'manual', pending: 2,
    })
    expect(open.reason).toBe('NO_LIMIT')
    expect(open.limit).toBeNull()
    expect(open.spent).toBeCloseTo(0.4, 6)
    expect(open.pending).toBe(2)

    const withLimit = await harness({ amount: 1, currency: 'USD' })
    await withLimit.recordUsage(OWNER, usage({ cost: null, currency: null }))
    const unknown = await withLimit.budgetDecision(OWNER, {
      spaceId: 'compras', routineId: 'proveedores', routineVersion: 3, source: 'manual', pending: 3,
    })
    expect(unknown.reason).toBe('COST_UNAVAILABLE')
    expect(unknown.limit).toEqual({ amount: 1, currency: 'USD' })
    expect(unknown.spent).toBeNull()
    expect(unknown.allowed).toBe(false)
    expect(unknown.pending).toBe(3)
  })

  it('sin entradas el límite no bloquea la primera corrida y la moneda distinta se rechaza', async () => {
    const empty = await harness({ amount: 1, currency: 'USD' })
    const first = await empty.budgetDecision(OWNER, {
      spaceId: 'compras', routineId: 'proveedores', routineVersion: 3, source: 'dispatcher', pending: 1,
    })
    expect(first).toMatchObject({ allowed: true, spent: 0, remaining: 1, reason: 'WITHIN_LIMIT', pending: 1 })

    const other = await harness({ amount: 1, currency: 'USD' })
    await other.recordUsage(OWNER, usage({ cost: 0.5, currency: 'EUR' }))
    const mismatch = await other.budgetDecision(OWNER, {
      spaceId: 'compras', routineId: 'proveedores', routineVersion: 3, source: 'manual', pending: 2,
    })
    expect(mismatch.reason).toBe('CURRENCY_MISMATCH')
    expect(mismatch.allowed).toBe(false)
    expect(mismatch.pending).toBe(2)
  })

  it('un límite configurado se evalúa en dispatcher, inbound, manual y sombra conservando pendientes', async () => {
    const autonomy = await harness({ amount: 1, currency: 'USD' })
    const sources: AutonomyUsageInput['source'][] = ['dispatcher', 'inbound', 'manual', 'shadow']
    for (const [index, source] of sources.entries()) {
      await autonomy.recordUsage(OWNER, usage({
        executionId: `exec-${String(index)}`,
        source,
        cost: 0.1,
      }))
    }
    for (const [index, source] of sources.entries()) {
      const decision = await autonomy.budgetDecision(OWNER, {
        spaceId: 'compras', routineId: 'proveedores', routineVersion: 3, source, pending: index,
      })
      expect(decision.allowed).toBe(true)
      expect(decision.reason).toBe('WITHIN_LIMIT')
      expect(decision.spent).toBeCloseTo(0.4, 6)
      expect(decision.remaining).toBeCloseTo(0.6, 6)
      expect(decision.pending).toBe(index)
    }

    await autonomy.recordUsage(OWNER, usage({ executionId: 'exec-over', cost: 0.9 }))
    const over = await autonomy.budgetDecision(OWNER, {
      spaceId: 'compras', routineId: 'proveedores', routineVersion: 3, source: 'manual', pending: 7,
    })
    expect(over.allowed).toBe(false)
    expect(over.reason).toBe('LIMIT_EXCEEDED')
    expect(over.remaining).toBeCloseTo(-0.3, 6)
    expect(over.pending).toBe(7)
  })
})
