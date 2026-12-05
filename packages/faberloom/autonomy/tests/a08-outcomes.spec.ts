import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAutonomy, {
  autonomyUnitId,
  type AutonomyActor,
  type AutonomyOutcome,
  type AutonomyOutcomePort,
  type AutonomyOutcomeQuery,
  type AutonomyUnitRef,
} from '../src/index.ts'

const TENANT = 'eguisa'
const SPACE = 'compras'
const ROUTINE = 'proveedores'
const OWNER: AutonomyActor = { id: 'owner@eguisa.test', companyId: TENANT, role: 'owner' }
const UNIT: AutonomyUnitRef = {
  tenantId: TENANT,
  spaceId: SPACE,
  agentId: 'agent-proforma',
  actionType: 'mail.send',
  routineId: ROUTINE,
  routineVersion: 3,
}

class Seeded implements AutonomyOutcomePort {
  readonly rows: AutonomyOutcome[] = []

  async readOutcomes(query: AutonomyOutcomeQuery): Promise<readonly AutonomyOutcome[]> {
    return this.rows.filter(outcome =>
      outcome.itemId.startsWith(`${query.spaceId}:`)
      && (query.routineId === undefined || outcome.routineId === query.routineId)
      && (query.routineVersion === undefined || outcome.routineVersion === query.routineVersion)
      && (query.itemId === undefined || outcome.itemId === query.itemId)
      && (query.from === undefined || outcome.at >= query.from)
      && (query.until === undefined || outcome.at < query.until))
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

function entry(kind: AutonomyOutcome['kind'], index: number, overrides: Partial<AutonomyOutcome> = {}): AutonomyOutcome {
  return {
    itemId: `${SPACE}:item-${String(index)}`,
    at: new Date(Date.UTC(2026, 9, 1, 0, index)).toISOString(),
    kind,
    routineId: ROUTINE,
    routineVersion: 3,
    source: 'board:item',
    ...overrides,
  }
}

function many(kind: AutonomyOutcome['kind'], count: number, start = 0): AutonomyOutcome[] {
  return Array.from({ length: count }, (_, index) => entry(kind, start + index))
}

describe('A08 · resultados por rutina y versión', () => {
  it('una unidad anterior a E4 conserva su clave de cuatro campos', async () => {
    const legacy = { tenantId: TENANT, spaceId: SPACE, agentId: 'agent-proforma', actionType: 'mail.send' }
    expect(String(autonomyUnitId(legacy))).toBe([TENANT, SPACE, 'agent-proforma', 'mail.send'].join('\u0000'))
    expect(String(autonomyUnitId(UNIT))).not.toBe(String(autonomyUnitId(legacy)))
  })

  it('9 corridas no promueven; 7/10 sin cambios es elegible y 6/10 no', async () => {
    const { autonomy, port } = await harness()
    await autonomy.ensureUnit(OWNER, UNIT)

    port.rows.push(...many('approved', 9))
    expect((await autonomy.report(OWNER, UNIT)).realRuns).toBe(9)
    expect((await autonomy.report(OWNER, UNIT)).eligibility.meetsThreshold).toBe(false)

    port.rows.length = 0
    port.rows.push(...many('approved', 7), ...many('approved-with-intervention', 3, 100))
    const seven = await autonomy.report(OWNER, UNIT)
    expect(seven.realRuns).toBe(10)
    expect(seven.approvalShare).toBeCloseTo(0.7, 6)
    expect(seven.eligibility.meetsThreshold).toBe(true)

    port.rows.length = 0
    port.rows.push(...many('approved', 6), ...many('approved-with-intervention', 4, 100))
    const six = await autonomy.report(OWNER, UNIT)
    expect(six.realRuns).toBe(10)
    expect(six.eligibility.meetsThreshold).toBe(false)
  })

  it('un evento repetido no duplica la corrida y se declara en la cobertura', async () => {
    const { autonomy, port } = await harness()
    await autonomy.ensureUnit(OWNER, UNIT)
    const row = entry('approved', 1)
    port.rows.push(row, { ...row, at: entry('approved', 2).at })

    const report = await autonomy.report(OWNER, UNIT)
    expect(report.realRuns).toBe(1)
    expect(report.coverage.read).toBe(2)
    expect(report.coverage.duplicates).toBe(1)
    expect(report.coverage.complete).toBe(true)
  })

  it('otra rutina o versión no aporta al conteo y una versión nueva arranca en cero', async () => {
    const { autonomy, port } = await harness()
    await autonomy.ensureUnit(OWNER, UNIT)
    port.rows.push(
      ...many('approved', 10),
      ...many('approved', 10, 200).map(row => ({ ...row, routineId: 'otra' })),
      ...many('approved', 10, 300).map(row => ({ ...row, routineVersion: 5 })),
    )
    const report = await autonomy.report(OWNER, UNIT)
    expect(report.realRuns).toBe(10)
    expect(report.routines).toHaveLength(1)
    expect(report.routines[0]?.routineId).toBe(ROUTINE)
    expect(report.routines[0]?.routineVersion).toBe(3)

    const next: AutonomyUnitRef = { ...UNIT, routineVersion: 4 }
    await autonomy.ensureUnit(OWNER, next)
    const freshReport = await autonomy.report(OWNER, next)
    expect(freshReport.realRuns).toBe(0)
    port.rows.push(...many('approved', 10, 400).map(row => ({ ...row, routineVersion: 4 })))
    const grown = await autonomy.report(OWNER, next)
    expect(grown.realRuns).toBe(10)
    expect(grown.routines).toHaveLength(1)
    expect(grown.routines[0]?.routineVersion).toBe(4)
  })

  it('une el resultado posterior al mismo caso sin recalcular los demás', async () => {
    const { autonomy, port } = await harness()
    await autonomy.ensureUnit(OWNER, UNIT)
    port.rows.push(...many('approved', 3))
    const later = entry('approved-with-intervention', 50, { itemId: `${SPACE}:case-7` })
    port.rows.push(later)

    const one = await autonomy.report(OWNER, UNIT, { caseId: `${SPACE}:case-7` })
    expect(one.realRuns).toBe(1)
    expect(one.approvedWithIntervention).toBe(1)
    const all = await autonomy.report(OWNER, UNIT)
    expect(all.realRuns).toBe(4)
  })
})
