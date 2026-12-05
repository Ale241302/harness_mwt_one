import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomMemory, { CERTAINTY_VERSION, type CertaintyInput } from '../src/index.ts'

const OWNER = 'compras@sondelsa.test'

async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomMemory)
  return ctx.faberloomMemory
}

const BASE: CertaintyInput = {
  proposalId: 'case-1',
  tenantId: 'eguisa',
  spaceId: 'compras',
  routineId: 'proveedores',
  routineVersion: 3,
  agentId: 'agent-proforma',
  actionType: 'board.decide',
  decisions: 10,
  editSize: 0.4,
  coverage: 0.6,
  agreement: 0.6,
}

describe('A19 · reloj de certeza', () => {
  it('con 9 decisiones queda gris y explica el cálculo estimado', async () => {
    const memory = await harness()
    const record = await memory.recordCertainty(OWNER, { ...BASE, decisions: 9 })
    expect(record.estimate.tone).toBe('grey')
    expect(record.estimate.percent).toBeNull()
    expect(record.estimate.basePercent).toBe(60)
    expect(record.estimate.version).toBe(CERTAINTY_VERSION)
    expect(record.estimate.reasons).toContain('sin historia: 9/10')
    expect(record.estimate.reasons).toContain('no usa autocalificación del modelo')
  })

  it('con 10 decisiones se pinta y conserva todos los factores', async () => {
    const memory = await harness()
    const record = await memory.recordCertainty(OWNER, BASE)
    expect(record.estimate.tone).toBe('measured')
    expect(record.estimate.percent).toBe(60)
    expect(record.estimate.factors.map(factor => factor.key)).toEqual(['edit-size', 'coverage', 'agreement'])
    expect(record.estimate.reasons).toContain('historial 10 decisiones')
  })

  it('mover la aguja conserva estimación y ajuste separados, y quitarlo los separa otra vez', async () => {
    const memory = await harness()
    await memory.recordCertainty(OWNER, BASE)
    const adjusted = await memory.adjustCertainty(OWNER, BASE.proposalId, 80, 'el proveedor ya cumplió', OWNER)
    expect(adjusted.estimate.percent).toBe(60)
    expect(adjusted.adjustment).toMatchObject({ value: 80, reason: 'el proveedor ya cumplió', by: OWNER })
    expect('level' in adjusted).toBe(false)

    const cleared = await memory.clearCertaintyAdjustment(OWNER, BASE.proposalId)
    expect(cleared.estimate.percent).toBe(60)
    expect(cleared.adjustment).toBeNull()
  })

  it('calibra una propuesta posterior de la misma cohorte y no toca otra', async () => {
    const memory = await harness()
    await memory.recordCertainty(OWNER, BASE)
    await memory.adjustCertainty(OWNER, BASE.proposalId, 80, 'ajuste', OWNER)

    const later = await memory.recordCertainty(OWNER, { ...BASE, proposalId: 'case-2' })
    expect(later.estimate.basePercent).toBe(60)
    expect(later.estimate.percent).toBe(80)
    expect(later.estimate.factors.some(factor => factor.key === 'calibration')).toBe(true)

    const otherSpace = await memory.recordCertainty(OWNER, { ...BASE, proposalId: 'case-3', spaceId: 'ventas' })
    expect(otherSpace.estimate.percent).toBe(60)
  })

  it('no recalcula al abrir: una segunda lectura devuelve el mismo registro', async () => {
    const memory = await harness()
    const first = await memory.recordCertainty(OWNER, BASE)
    const second = await memory.certaintyOf(OWNER, BASE.proposalId)
    expect(second).toEqual(first)
    const rewritten = await memory.recordCertainty(OWNER, { ...BASE, editSize: 0.1, coverage: 0.1, agreement: 0.1 })
    expect(rewritten.estimate.percent).toBe(60)
  })

  it('una version nueva de la propuesta recibe una estimacion nueva y no hereda el ajuste', async () => {
    const memory = await harness()
    await memory.recordCertainty(OWNER, { ...BASE, proposalVersion: 1 })
    await memory.adjustCertainty(OWNER, BASE.proposalId, 80, 'ajuste', OWNER)
    const next = await memory.recordCertainty(OWNER, { ...BASE, proposalVersion: 2 })
    expect(next.estimate.proposalVersion).toBe(2)
    expect(next.adjustment).toBeNull()
    // The old adjustment still calibrates the later proposal of the cohort.
    expect(next.estimate.percent).toBe(80)
  })

  it('rechaza un ajuste fuera de 0..100 y un proposal sin estimación', async () => {
    const memory = await harness()
    await memory.recordCertainty(OWNER, BASE)
    await expect(memory.adjustCertainty(OWNER, BASE.proposalId, 101, null, OWNER)).rejects.toThrow('CERTAINTY_ADJUSTMENT_INVALID')
    await expect(memory.adjustCertainty(OWNER, 'missing', 50, null, OWNER)).rejects.toThrow('CERTAINTY_NOT_FOUND')
  })
})
