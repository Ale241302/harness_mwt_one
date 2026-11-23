// O5-07B: the usage report the owner reads. Independent denominators for
// experience and autonomy, cost split into known and unknown, and the daily
// ceilings as the dispatcher applied them. Every unobserved counter is unknown,
// never zero.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FaberLoomViewService } from '../src/index.ts'
import { buildUsageReport, type UsageReportInput } from '../src/usage-report.ts'
import type { TelemetryEventRecord } from '@deepseek-ai/dsh-faberloom-execution'

const OWNER = 'owner@muitowork.com'
const PERIOD = { from: '2026-11-23T00:00:00.000Z', until: '2026-11-24T00:00:00.000Z' }
const NOW = new Date('2026-11-23T15:00:00.000Z')

/** One stored telemetry row. */
function event(kind: TelemetryEventRecord['kind'], ref: string, outcome: string, extra: Partial<TelemetryEventRecord> = {}): TelemetryEventRecord {
  return { ownerId: OWNER, kind, ref, outcome, at: '2026-11-23T10:00:00.000Z', cost: null, reason: null, ...extra }
}

const input = (events: TelemetryEventRecord[], extra: Partial<UsageReportInput> = {}): UsageReportInput => ({
  ownerId: OWNER,
  period: PERIOD,
  events,
  spend: null,
  limits: {},
  now: NOW,
  ...extra,
})

/** One memory row the experience filter reads. */
interface FakeMemoryRow {
  readonly id: string
  readonly text: string
  readonly origin: string
}

/** The fake context the service reads, exposed so a test can seed a surface. */
interface FakeContext {
  readonly logger: { warn: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> }
  readonly get: (name: string) => unknown
  readonly reflect: { provide: () => void }
  readonly effect: () => () => void
  readonly on: () => () => void
  faberloomSpaces?: { effectiveMemory: (actor: unknown, spaceId: unknown) => Promise<readonly FakeMemoryRow[]> }
}

/** Surfaces a test can mount on top of the smallest context. */
interface ServiceOverrides {
  readonly executions?: unknown
  readonly agents?: unknown
  readonly memory?: unknown
  readonly contexts?: unknown
}

/** The smallest context the usage surfaces need. */
function service(overrides: ServiceOverrides = {}): { view: FaberLoomViewService; ctx: FakeContext } {
  const ctx: FakeContext = {
    logger: { warn: vi.fn(), info: vi.fn() },
    reflect: { provide: () => {} },
    effect: () => () => {},
    on: () => () => {},
    get: (name: string) => {
      if (name === 'faberloomExecutions') return overrides.executions
      if (name === 'faberloomAgents') return overrides.agents
      if (name === 'faberloomMemory') return overrides.memory
      if (name === 'faberloomContext') return overrides.contexts
      return undefined
    },
  }
  const view = new FaberLoomViewService(ctx as never, { ownerId: OWNER, role: 'admin', readOnly: false, anydoc: false })
  return { view, ctx }
}

afterEach(() => { vi.restoreAllMocks() })

describe('buildUsageReport', () => {
  it('counts runs by outcome and keeps in-flight runs apart', () => {
    const report = buildUsageReport(input([
      event('run', 'e1', 'completed'),
      event('run', 'e2', 'failed'),
      event('run', 'e3', 'needs_review'),
      event('run', 'e4', 'started'),
    ]))
    expect(report.autonomy).toMatchObject({ observed: true, runs: 4, completed: 1, failed: 1, needsReview: 1, other: 1, unknown: null })
  })

  it('reports autonomy as unknown, not zero, when no pass recorded a run', () => {
    const report = buildUsageReport(input([]))
    expect(report.autonomy).toMatchObject({ observed: false, runs: 0, completed: 0, unknown: 'ninguna pasada registró ejecuciones en el día' })
    expect(report.unknown).toContain('autonomía: ninguna pasada registró ejecuciones en el día')
  })

  it('separates proposed, omitted and unknown experience counts', () => {
    const report = buildUsageReport(input([
      event('experience', 'q1', 'proposed'),
      event('experience', 'q2', 'proposed'),
      event('experience', 'q3', 'omitted'),
      event('experience', 'q4', 'unexpected'),
    ]))
    expect(report.experience.proposed).toEqual({ count: 2, unknown: null })
    expect(report.experience.omitted).toEqual({ count: 1, unknown: null })
    expect(report.experience.unknown).toEqual({ count: 1, unknown: null })
    expect(report.experience.denominator).toBe(3)
  })

  it('keeps the resolution counter unknown because no producer records it', () => {
    const report = buildUsageReport(input([event('experience', 'q1', 'resolved'), event('experience', 'q2', 'proposed')]))
    expect(report.experience.resolved).toEqual({ count: null, unknown: 'ningún productor registra hoy la aceptación de una propuesta' })
    expect(report.unknown.some(line => line.startsWith('experiencia resuelta:'))).toBe(true)
  })

  it('reports every experience counter unknown when the filter never ran', () => {
    const report = buildUsageReport(input([event('run', 'e1', 'completed')]))
    expect(report.experience).toEqual({
      proposed: { count: null, unknown: 'ninguna consulta llegó al filtro de experiencia en el día' },
      resolved: { count: null, unknown: 'ninguna consulta llegó al filtro de experiencia en el día' },
      omitted: { count: null, unknown: 'ninguna consulta llegó al filtro de experiencia en el día' },
      unknown: { count: null, unknown: 'ninguna consulta llegó al filtro de experiencia en el día' },
      denominator: null,
    })
  })

  it('marks the missing cost source as unknown instead of zero', () => {
    const report = buildUsageReport(input([]))
    expect(report.cost).toEqual({
      known: null,
      currency: null,
      records: null,
      partial: true,
      unknown: 'no hay un catálogo de agentes montado que registre los costos',
      groups: [],
    })
    expect(report.unknown).toContain('costo: no hay un catálogo de agentes montado que registre los costos')
  })

  it('keeps the known part of the spend and says the rest is unknown', () => {
    const report = buildUsageReport(input([], {
      spend: {
        total: 4, currency: undefined, partial: true, records: 3,
        groups: [{ by: 'model', key: 'deepseek-chat', cost: 4, records: 2, partial: false }],
      },
    }))
    expect(report.cost).toMatchObject({ known: 4, currency: null, records: 3, partial: true, unknown: 'algunos registros no tienen tarifa; no se contaron como cero' })
    expect(report.cost.groups).toHaveLength(1)
  })

  it('shows each configured ceiling with its observed use', () => {
    const report = buildUsageReport(input(
      [event('run', 'e1', 'completed'), event('run', 'e2', 'completed')],
      { spend: { total: 1, currency: 'USD', partial: false, records: 1 }, limits: { maxRunsPerDay: 2, maxCostPerDay: 5 } },
    ))
    expect(report.limits.map(row => [row.code, row.used, row.exceeded])).toEqual([
      ['RUNS_PER_DAY', 2, true],
      ['COST_PER_DAY', 1, false],
    ])
  })
})

describe('usageReport remote', () => {
  it('folds the dispatcher rows, the agents cost summary, and the configured ceilings', async () => {
    const executions = {
      usageEvents: vi.fn(async (_owner: string, _period: { readonly from: string; readonly until: string }) => [event('run', 'e1', 'completed')]),
      workLimits: () => ({ maxRunsPerDay: 10 }),
    }
    const agents = {
      costs: vi.fn(async (_filter: { readonly since?: string }) => ({
        currency: 'USD', total: 0.5, records: 1, partial: false,
        byModel: [{ key: 'deepseek-chat', by: 'model', cost: 0.5, records: 1, partial: false }],
        byAgent: [], byTask: [],
      })),
    }
    const report = await service({ executions, agents }).view.usageReport()
    expect(report.ownerId).toBe(OWNER)
    expect(report.autonomy.runs).toBe(1)
    expect(report.cost.known).toBe(0.5)
    expect(report.cost.groups).toEqual([{ by: 'model', key: 'deepseek-chat', cost: 0.5, records: 1, partial: false }])
    expect(report.limits[0]).toMatchObject({ code: 'RUNS_PER_DAY', used: 1, exceeded: false })
    const call = executions.usageEvents.mock.calls[0]
    expect(call?.[0]).toBe(OWNER)
    expect(Date.parse(call?.[1].from ?? '')).toBeLessThan(Date.parse(call?.[1].until ?? ''))
    expect(typeof agents.costs.mock.calls[0]?.[0].since).toBe('string')
  })

  it('reports unknown counters when neither the dispatcher nor the agents catalog is mounted', async () => {
    const report = await service().view.usageReport()
    expect(report.autonomy.observed).toBe(false)
    expect(report.cost.known).toBeNull()
    expect(report.limits).toEqual([])
  })
})

describe('experienceFor telemetry', () => {
  const space = {
    effectiveMemory: vi.fn(async () => [] as readonly { id: string; text: string; origin: string }[]),
  }

  it('records an omission when the filter abstains and never withholds the answer', async () => {
    const recordExperience = vi.fn(async () => event('experience', 'q', 'omitted'))
    const { view, ctx } = service({ executions: { recordExperience } })
    ctx.faberloomSpaces = space
    const answer = await view.experienceFor('sp-1', 'Eguisa precio')
    expect(answer.kind).toBe('abstain')
    expect(recordExperience).toHaveBeenCalledWith(OWNER, expect.objectContaining({ outcome: 'omitted', reason: 'abstained' }))
  })

  it('records a proposal when an approved memory grounds the answer', async () => {
    const recordExperience = vi.fn(async () => event('experience', 'q', 'proposed'))
    const { view, ctx } = service({ executions: { recordExperience } })
    ctx.faberloomSpaces = {
      effectiveMemory: async () => [{ id: 'm-1', text: 'Eguisa trabaja DDP y el flete va incluido en el precio.', origin: 'live' }],
    }
    const answer = await view.experienceFor('sp-1', 'Eguisa precio')
    expect(answer.kind).toBe('suggest')
    expect(recordExperience).toHaveBeenCalledWith(OWNER, expect.objectContaining({ outcome: 'proposed', reason: null }))
  })

  it('returns the answer when the telemetry write fails and reports it', async () => {
    const recordExperience = vi.fn(async () => { throw new Error('storage offline') })
    const { view, ctx } = service({ executions: { recordExperience } })
    ctx.faberloomSpaces = space
    const warn = vi.spyOn(ctx.logger, 'warn')
    const answer = await view.experienceFor('sp-1', 'Eguisa precio')
    expect(answer.kind).toBe('abstain')
    expect(warn).toHaveBeenCalledWith('faberloom: experience telemetry failed: storage offline')
  })

  it('answers without a dispatcher mounted', async () => {
    const { view, ctx } = service()
    ctx.faberloomSpaces = space
    await expect(view.experienceFor('sp-1', 'Eguisa precio')).resolves.toMatchObject({ kind: 'abstain' })
  })
})
