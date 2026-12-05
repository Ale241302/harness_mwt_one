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

  async readOutcomes(query: AutonomyOutcomeQuery): Promise<readonly AutonomyOutcome[]> {
    return this.rows.filter(outcome =>
      (query.routineId === undefined || outcome.routineId === query.routineId)
      && (query.routineVersion === undefined || outcome.routineVersion === query.routineVersion))
  }
}

async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  const port = new Seeded()
  ctx.provide('faberloomAutonomyOutcomes', port)
  await ctx.plugin(FaberLoomAutonomy, { period: null, statisticalMinimum: 10 })
  return { autonomy: ctx.faberloomAutonomy, port }
}

function approvals(count: number): AutonomyOutcome[] {
  return Array.from({ length: count }, (_, index) => ({
    itemId: `case-${String(index)}`,
    at: new Date(Date.UTC(2026, 9, 1, 0, index)).toISOString(),
    kind: 'approved' as const,
    routineId: 'proveedores',
    routineVersion: 3,
  }))
}

describe('A12 · suspensión por incidente desde el primer caso', () => {
  it('suspende un unit delegado con buena tasa y conserva la causa', async () => {
    const { autonomy, port } = await harness()
    port.rows = approvals(10)
    await autonomy.ensureUnit(OWNER, UNIT)
    await autonomy.promote(OWNER, UNIT)

    const suspended = await autonomy.suspendForIncident(OWNER, UNIT, {
      incidentKey: 'incident:external-reverted:1',
      kind: 'external-reverted',
      itemId: 'case-1',
      reason: 'El proveedor revirtió el efecto',
    })
    expect(suspended.level).toBe('SUPERVISADO')
    expect(suspended.promotion).toBeNull()
    expect(suspended.suspension?.cause).toBe('incident')
    if (suspended.suspension?.cause === 'incident') {
      expect(suspended.suspension.numbers.incidentKey).toBe('incident:external-reverted:1')
      expect(suspended.suspension.numbers.itemId).toBe('case-1')
    }
    const audit = await autonomy.listAudit(OWNER, UNIT)
    expect(audit.map(entry => entry.event)).toEqual(['promoted', 'suspended'])
  })

  it('el mismo incidente no duplica la suspensión ni el registro; una clave nueva sí', async () => {
    const { autonomy, port } = await harness()
    port.rows = approvals(10)
    await autonomy.ensureUnit(OWNER, UNIT)
    await autonomy.promote(OWNER, UNIT)
    const input = { incidentKey: 'incident:1', kind: 'external-reverted', reason: 'revertido' }

    await autonomy.suspendForIncident(OWNER, UNIT, input)
    await autonomy.suspendForIncident(OWNER, UNIT, input)
    expect((await autonomy.listAudit(OWNER, UNIT)).map(entry => entry.event)).toEqual(['promoted', 'suspended'])

    await autonomy.suspendForIncident(OWNER, UNIT, { ...input, incidentKey: 'incident:2' })
    expect((await autonomy.listAudit(OWNER, UNIT)).map(entry => entry.event)).toEqual(['promoted', 'suspended', 'suspended'])
  })

  it('una versión nueva no hereda la autorización de la anterior', async () => {
    const { autonomy, port } = await harness()
    port.rows = approvals(10)
    await autonomy.ensureUnit(OWNER, UNIT)
    await autonomy.promote(OWNER, UNIT)

    const next: AutonomyUnitRef = { ...UNIT, routineVersion: 4 }
    const fresh = await autonomy.ensureUnit(OWNER, next)
    expect(fresh.level).toBe('SHADOW')
    expect(fresh.promotion).toBeNull()
  })

  it('el muestreo del 10 % es trazable y no depende de que el resultado sea exitoso', async () => {
    const { autonomy, port } = await harness()
    port.rows = approvals(10)
    await autonomy.ensureUnit(OWNER, UNIT)
    await autonomy.promote(OWNER, UNIT)
    port.rows.push(
      ...Array.from({ length: 20 }, (_, index) => ({
        itemId: `delegated-${String(index)}`,
        at: new Date(Date.UTC(2026, 9, 2, 0, index)).toISOString(),
        kind: index < 3 ? 'delegated-reversed' as const : 'delegated-confirmed' as const,
        routineId: 'proveedores',
        routineVersion: 3,
      })),
    )
    const period = { label: '2026-10', from: '2026-10-01T00:00:00.000Z', until: '2026-11-01T00:00:00.000Z' }
    const plan = await autonomy.planSample(OWNER, UNIT, period)
    expect(plan.target).toBe(2)
    expect(plan.selected).toHaveLength(2)
    expect(plan.selected.map(item => item.itemId)).toEqual(['delegated-0', 'delegated-1'])
    expect(plan.pending).toHaveLength(2)
  })
})
