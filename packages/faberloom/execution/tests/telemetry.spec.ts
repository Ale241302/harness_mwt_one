// O5-07B: durable work telemetry. One row per fact, keyed so a repeated pass,
// a restart, or a restored copy never counts the same run twice; daily ceilings
// that stop the dispatcher and publish an actionable notice instead of faking
// success; and unknown costs that stop the work instead of counting as zero.
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess from '../../access/src/index.ts'
import FaberLoomRoutines from '../../routines/src/index.ts'
import type { Execution, RoutineDefinitionInput, RoutineStepInput, RoutineTriggerInput } from '../../routines/src/index.ts'
import FaberLoomExecutions from '../src/index.ts'
import {
  TelemetryStore,
  evaluateWorkLimits,
  utcDayWindow,
  workLimitNotice,
  workLimitRows,
  type DaySpend,
} from '../src/telemetry.ts'

const OWNER = 'compras2@sondelsa.com'

interface Costs {
  readonly currency?: string | undefined
  readonly total: number
  readonly records: number
  readonly partial: boolean
}

/** Boot storage, routines, and the dispatcher; the caller adds agents when it needs spend. */
async function harness(
  config: { readonly maxRunsPerDay?: number; readonly maxCostPerDay?: number; readonly costs?: Costs } = {},
  pool = new MemoryMediaPool(),
) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess)
  await ctx.plugin(FaberLoomRoutines)
  ctx.faberloomRoutines.registerHandler('step', () => 'ok')
  const publish = vi.fn(async (input: { ownerId: string; kind: string; title: string; body: string }) => ({ id: 'n1', ...input }))
  ctx.provide('faberloomNotices', { publish } as never)
  if (config.costs !== undefined) {
    const costs = config.costs
    ctx.provide('faberloomAgents', {
      costs: async () => ({ ...costs, byModel: [], byAgent: [], byTask: [], at: new Date().toISOString() }),
    } as never)
  }
  await ctx.plugin(FaberLoomExecutions, {
    ownerId: OWNER,
    enabled: false,
    intervalMs: 60_000,
    ...(config.maxRunsPerDay === undefined ? {} : { maxRunsPerDay: config.maxRunsPerDay }),
    ...(config.maxCostPerDay === undefined ? {} : { maxCostPerDay: config.maxCostPerDay }),
  })
  return { ctx, routines: ctx.faberloomRoutines, dispatcher: ctx.faberloomExecutions, publish }
}

/** Build a definition from steps and triggers. */
function definition(steps: RoutineStepInput[], triggers: RoutineTriggerInput[] = []): RoutineDefinitionInput {
  return { intent: 'procesar el caso', triggers, steps, expectedResult: 'resultado', permissions: ['mwt'], failurePolicy: 'stop' }
}

/** An active routine whose date trigger is already due. */
async function dueRoutine(routines: Context['faberloomRoutines'], name: string): Promise<void> {
  const routine = await routines.createRoutine(OWNER, {
    name,
    definition: definition([{ id: 's1', instruction: 'haz el trabajo', handler: 'step' }], [
      { kind: 'date', match: new Date(Date.now() - 60_000).toISOString() },
    ]),
  })
  await routines.activateRoutine(OWNER, routine.id)
}

const spend = (input: Partial<DaySpend>): DaySpend => ({
  total: input.total ?? 0,
  currency: input.currency,
  partial: input.partial ?? false,
  records: input.records ?? 0,
})

describe('utcDayWindow', () => {
  it('closes the day at the next UTC midnight', () => {
    expect(utcDayWindow(new Date('2026-11-23T15:04:05.000Z'))).toEqual({
      from: '2026-11-23T00:00:00.000Z',
      until: '2026-11-24T00:00:00.000Z',
    })
  })
})

describe('work limits', () => {
  const now = new Date('2026-11-23T15:00:00.000Z')

  it('leaves work open when no ceiling is configured or the ceilings are zero', () => {
    expect(workLimitRows({ runs: 10, spend: spend({ total: 9 }), limits: {}, now })).toEqual([])
    expect(evaluateWorkLimits({ runs: 10, spend: spend({ total: 9 }), limits: { maxRunsPerDay: 0, maxCostPerDay: 0 }, now })).toBeNull()
  })

  it('stops at the daily run ceiling and says when the count resets', () => {
    const stop = evaluateWorkLimits({ runs: 3, spend: null, limits: { maxRunsPerDay: 3 }, now })
    expect(stop).toMatchObject({ code: 'RUNS_PER_DAY', used: 3, limit: 3, resetsAt: '2026-11-24T00:00:00.000Z' })
    expect(stop?.message).toContain('3 ejecuciones hoy')
    expect(stop?.message).toContain('No se inicia trabajo nuevo')
    expect(evaluateWorkLimits({ runs: 2, spend: null, limits: { maxRunsPerDay: 3 }, now })).toBeNull()
  })

  it('reports both ceilings independently, one closed and one open', () => {
    const rows = workLimitRows({ runs: 1, spend: spend({ total: 2.5, currency: 'USD', records: 1 }), limits: { maxRunsPerDay: 3, maxCostPerDay: 5 }, now })
    expect(rows.map(row => [row.code, row.exceeded])).toEqual([['RUNS_PER_DAY', false], ['COST_PER_DAY', false]])
    expect(rows[1]?.used).toBe(2.5)

    const closed = evaluateWorkLimits({ runs: 1, spend: spend({ total: 5, records: 1, currency: 'USD' }), limits: { maxRunsPerDay: 3, maxCostPerDay: 5 }, now })
    expect(closed).toMatchObject({ code: 'COST_PER_DAY', used: 5, limit: 5 })
    expect(closed?.message).toContain('gasto de hoy es 5')
  })

  it('stops when the cost ceiling cannot be observed instead of counting it as zero', () => {
    const partial = workLimitRows({ runs: 0, spend: spend({ total: 4, records: 2, partial: true }), limits: { maxCostPerDay: 10 }, now })
    expect(partial[0]).toMatchObject({ code: 'COST_UNKNOWN', used: 4, exceeded: true })
    expect(partial[0]?.message).toContain('4 con costos desconocidos')

    const missing = evaluateWorkLimits({ runs: 0, spend: null, limits: { maxCostPerDay: 10 }, now })
    expect(missing).toMatchObject({ code: 'COST_UNKNOWN', used: null })
    expect(missing?.message).toContain('gasto de hoy es desconocido')
  })

  it('writes an actionable notice that names the stop and how to resume', () => {
    const stop = evaluateWorkLimits({ runs: 2, spend: null, limits: { maxRunsPerDay: 2 }, now })
    expect(stop).not.toBeNull()
    const notice = workLimitNotice(stop as NonNullable<typeof stop>)
    expect(notice.title).toBe('La autonomía se detuvo por un límite diario')
    expect(notice.body).toContain('solo se detuvo el inicio de trabajo nuevo')
    expect(notice.body).toContain('RUNS_PER_DAY 2/2')
  })
})

describe('TelemetryStore', () => {
  it('keeps one row per fact, so a repeated write does not count twice', async () => {
    const { ctx } = await harness()
    const store = new TelemetryStore(ctx)
    await store.record({ ownerId: OWNER, kind: 'experience', ref: 'req-1', outcome: 'proposed', at: '2026-11-23T10:00:00.000Z' })
    await store.record({ ownerId: OWNER, kind: 'experience', ref: 'req-1', outcome: 'proposed', at: '2026-11-23T10:00:00.000Z' })
    const rows = await store.list(OWNER)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.kind).toBe('experience')
  })

  it('refuses a row without an owner or a reference', async () => {
    const { ctx } = await harness()
    const store = new TelemetryStore(ctx)
    await expect(store.record({ ownerId: ' ', kind: 'run', ref: 'r', outcome: 'started', at: '2026-11-23T10:00:00.000Z' }))
      .rejects.toThrow('a telemetry row needs an owner')
    await expect(store.record({ ownerId: OWNER, kind: 'run', ref: ' ', outcome: 'started', at: '2026-11-23T10:00:00.000Z' }))
      .rejects.toThrow('a telemetry row needs a reference')
  })

  it('skips executions of another owner and filters by kind and instant', async () => {
    const { ctx } = await harness()
    const store = new TelemetryStore(ctx)
    const foreign = { id: 'x', ownerId: 'otro', status: 'completed', createdAt: '2026-11-23T10:00:00.000Z', updatedAt: '2026-11-23T10:01:00.000Z', reason: null } as unknown as Execution
    expect(await store.syncRuns(OWNER, [foreign])).toEqual([])
    await store.record({ ownerId: OWNER, kind: 'run', ref: 'r1', outcome: 'started', at: '2026-11-23T08:00:00.000Z' })
    await store.record({ ownerId: OWNER, kind: 'limit', ref: 'l1', outcome: 'RUNS_PER_DAY', at: '2026-11-23T09:00:00.000Z' })
    expect((await store.list(OWNER, { kind: 'run' })).map(row => row.ref)).toEqual(['r1'])
    expect((await store.list(OWNER, { since: '2026-11-23T08:30:00.000Z' })).map(row => row.ref)).toEqual(['l1'])
    expect((await store.list(OWNER, { until: '2026-11-23T08:30:00.000Z' })).map(row => row.ref)).toEqual(['r1'])
    expect(await store.runsBetween(OWNER, utcDayWindow(new Date('2026-11-23T12:00:00.000Z')))).toBe(1)
  })

  it('survives a restart and keeps one row per execution when it settles', async () => {
    const pool = new MemoryMediaPool()
    const first = await harness({}, pool)
    await dueRoutine(first.routines, 'Informe diario')
    expect((await first.dispatcher.runOnce()).started).toHaveLength(1)

    // The next pass records the run it started; a further pass rewrites the same
    // row when the execution completes.
    await first.dispatcher.runOnce()
    const execution = (await first.routines.listExecutions())[0]
    if (execution === undefined) throw new Error('the routine did not start')
    await first.routines.tick({ events: [] })
    await first.dispatcher.runOnce()
    const before = await first.dispatcher.usageEvents(OWNER, utcDayWindow(new Date()))
    expect(before).toHaveLength(1)
    expect(before[0]?.outcome).toBe('completed')
    await first.ctx.fiber.dispose()

    const second = await harness({}, pool)
    const after = await second.dispatcher.usageEvents(OWNER, utcDayWindow(new Date()))
    expect(after).toHaveLength(1)
    expect(after[0]?.ref).toBe(String(execution.id))
    expect(after[0]?.outcome).toBe('completed')
  })

  it('records what the experience filter did, with its abstention reason', async () => {
    const { dispatcher } = await harness()
    await dispatcher.recordExperience(OWNER, { ref: 'q1', outcome: 'proposed', at: '2026-11-23T10:00:00.000Z' })
    await dispatcher.recordExperience(OWNER, { ref: 'q2', outcome: 'omitted', at: '2026-11-23T10:01:00.000Z', reason: 'abstained' })
    const rows = await dispatcher.usageEvents(OWNER, utcDayWindow(new Date('2026-11-23T12:00:00.000Z')))
    expect(rows.map(row => [row.outcome, row.reason])).toEqual([['proposed', null], ['omitted', 'abstained']])
  })
})

describe('dispatcher daily ceilings', () => {
  it('starts at most the remaining runs and then stops with one notice', async () => {
    const { ctx, routines, dispatcher, publish } = await harness({ maxRunsPerDay: 1 })
    await dueRoutine(routines, 'Informe diario')
    await dueRoutine(routines, 'Seguimiento')
    const info = vi.spyOn(ctx.logger, 'info').mockImplementation(() => {})

    const first = await dispatcher.runOnce()
    expect(first.skipped).toBeNull()
    expect(first.started).toHaveLength(1)
    expect(await routines.listExecutions()).toHaveLength(1)
    expect(info.mock.calls.some(call => String(call[0]).includes('left no budget'))).toBe(true)

    const second = await dispatcher.runOnce()
    expect(second.skipped).toBe('limit:RUNS_PER_DAY')
    expect(second.started).toEqual([])
    expect(await routines.listExecutions()).toHaveLength(1)

    const notice = publish.mock.calls.at(0)?.[0]
    expect(notice?.kind).toBe('work-limit')
    expect(notice?.title).toBe('La autonomía se detuvo por un límite diario')
    expect(notice?.body).toContain('No se inicia trabajo nuevo')

    // The closed day announces once per process, not once per pass.
    await dispatcher.runOnce()
    expect(publish).toHaveBeenCalledTimes(1)
    const rows = await dispatcher.usageEvents(OWNER, utcDayWindow(new Date()))
    expect(rows.filter(row => row.kind === 'limit')).toHaveLength(1)
    info.mockRestore()
  })

  it('stops when the configured cost ceiling cannot be checked', async () => {
    const { dispatcher, publish } = await harness({
      maxCostPerDay: 10,
      costs: { total: 3, records: 2, partial: true, currency: 'USD' },
    })
    const pass = await dispatcher.runOnce()
    expect(pass.skipped).toBe('limit:COST_UNKNOWN')
    expect(publish.mock.calls[0]?.[0].body).toContain('Registra las tarifas de los modelos')
  })

  it('stops when the cost ceiling is reached with observed spend', async () => {
    const { dispatcher } = await harness({ maxCostPerDay: 5, costs: { total: 5, records: 3, partial: false, currency: 'USD' } })
    expect((await dispatcher.runOnce()).skipped).toBe('limit:COST_PER_DAY')
  })

  it('stops when a cost ceiling is configured and no spend source is mounted', async () => {
    const { dispatcher } = await harness({ maxCostPerDay: 5 })
    expect((await dispatcher.runOnce()).skipped).toBe('limit:COST_UNKNOWN')
  })

  it('does not stop when the observed spend is under the ceiling', async () => {
    const { dispatcher } = await harness({ maxCostPerDay: 5, costs: { total: 1.5, records: 1, partial: false, currency: 'USD' } })
    expect((await dispatcher.runOnce()).skipped).toBeNull()
  })
})
