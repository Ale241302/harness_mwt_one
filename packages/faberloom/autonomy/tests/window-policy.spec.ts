import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAutonomy, {
  type AutonomyActor,
  type AutonomyOutcome,
  type AutonomyOutcomePort,
  type AutonomyOutcomeQuery,
  type AutonomyRateWindowPolicy,
  type AutonomyUnitRef,
} from '../src/index.ts'

const TENANT = 'eguisa'
const OWNER: AutonomyActor = { id: 'owner@eguisa.test', companyId: TENANT, role: 'owner' }
const UNIT: AutonomyUnitRef = {
  tenantId: TENANT,
  spaceId: 'compras',
  agentId: 'agent-proforma',
  actionType: 'mail.send',
  routineId: 'proveedores',
  routineVersion: 3,
}

class Seeded implements AutonomyOutcomePort {
  rows: AutonomyOutcome[] = []

  async readOutcomes(_query: AutonomyOutcomeQuery): Promise<readonly AutonomyOutcome[]> {
    return this.rows
  }
}

async function harness(policy: AutonomyRateWindowPolicy) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const port = new Seeded()
  ctx.provide('faberloomAutonomyOutcomes', port)
  await ctx.plugin(FaberLoomAutonomy, { period: null, statisticalMinimum: 10, rateWindowPolicy: policy })
  port.rows = Array.from({ length: 10 }, (_, index) => ({
    itemId: `approved-${String(index)}`,
    at: new Date(Date.UTC(2026, 9, 1, 0, index)).toISOString(),
    kind: 'approved' as const,
    routineId: 'proveedores',
    routineVersion: 3,
  }))
  await ctx.faberloomAutonomy.ensureUnit(OWNER, UNIT)
  await ctx.faberloomAutonomy.promote(OWNER, UNIT)
  return { autonomy: ctx.faberloomAutonomy, port }
}

function delegations(reversed: number, confirmed: number): AutonomyOutcome[] {
  return [
    ...Array.from({ length: reversed }, (_, index) => ({
      itemId: `reversed-${String(index)}`,
      at: new Date(Date.UTC(2026, 9, 2, 0, index)).toISOString(),
      kind: 'delegated-reversed' as const,
      routineId: 'proveedores',
      routineVersion: 3,
    })),
    ...Array.from({ length: confirmed }, (_, index) => ({
      itemId: `confirmed-${String(index)}`,
      at: new Date(Date.UTC(2026, 9, 2, 1, index)).toISOString(),
      kind: 'delegated-confirmed' as const,
      routineId: 'proveedores',
      routineVersion: 3,
    })),
  ]
}

describe('I1-11 · ventana del 10 %', () => {
  it('con A (ventana disponible), 1/5 y 2/12 cruzan la tasa', async () => {
    for (const [reversed, confirmed, rate] of [[1, 4, 0.2], [2, 10, 2 / 12]] as const) {
      const { autonomy, port } = await harness('available')
      port.rows.push(...delegations(reversed, confirmed))
      const report = await autonomy.assess(OWNER, UNIT)
      expect(report.delegations.evaluated).toBe(true)
      expect(report.delegations.rate).toBeCloseTo(rate, 6)
      expect(report.unit.level).toBe('SUPERVISADO')
    }
  })

  it('con B (desde 20), 1/5 y 2/12 no se evalúan y no suspenden', async () => {
    for (const [reversed, confirmed] of [[1, 4], [2, 10]] as const) {
      const { autonomy, port } = await harness('from-window')
      port.rows.push(...delegations(reversed, confirmed))
      const report = await autonomy.assess(OWNER, UNIT)
      expect(report.delegations.evaluated).toBe(false)
      expect(report.delegations.rate).toBeUndefined()
      expect(report.unit.level).toBe('DELEGADO')
    }
  })

  it('con B, 2/20 da 10 % y no cruza; 3/20 da 15 % y suspende', async () => {
    for (const [reversed, confirmed, expected, level] of [
      [2, 18, 0.1, 'DELEGADO'],
      [3, 17, 0.15, 'SUPERVISADO'],
    ] as const) {
      const { autonomy, port } = await harness('from-window')
      port.rows.push(...delegations(reversed, confirmed))
      const report = await autonomy.assess(OWNER, UNIT)
      expect(report.delegations.evaluated).toBe(true)
      expect(report.delegations.window).toBe(20)
      expect(report.delegations.rate).toBeCloseTo(expected, 6)
      expect(report.unit.level).toBe(level)
    }
  })

  it('con B, una racha corta con 3/5 no suspende por tasa', async () => {
    const { autonomy, port } = await harness('from-window')
    port.rows.push(...delegations(3, 2))
    const report = await autonomy.assess(OWNER, UNIT)
    expect(report.delegations.evaluated).toBe(false)
    expect(report.unit.level).toBe('DELEGADO')
  })
})
