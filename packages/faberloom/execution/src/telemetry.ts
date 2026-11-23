/**
 * Durable work telemetry: one stored row per observed fact, keyed by the fact
 * itself so a repeated pass, a restart, or a restored copy never counts the
 * same run, suggestion, or limit twice.
 *
 * The rows are the source of truth for the usage report. A fact that no
 * producer observed is absent, never a zero: the report says `unknown` and
 * names why instead of filling the gap.
 * @module @deepseek-ai/dsh-faberloom-execution/src/telemetry
 */

import { z } from 'zod'
import type { Context } from '@deepseek-ai/cordis'
import { defineDomain, domainTable, type Domain, type KvTable } from '@deepseek-ai/dsh-storage-domain'
import type { Execution } from '@deepseek-ai/dsh-faberloom-routines'

/** The three families of fact the product records. */
export type TelemetryKind = 'run' | 'experience' | 'limit'

/** How one autonomous execution stands, as the run family records it. */
export type TelemetryRunOutcome = 'started' | 'completed' | 'failed' | 'needs_review' | 'unknown'

/** What the experience filter did for one request, as the experience family records it. */
export type TelemetryExperienceOutcome = 'proposed' | 'resolved' | 'omitted' | 'unknown'

/** Stored telemetry row. */
export const telemetryEventRecord = z.object({
  /** Owner the row belongs to. */
  ownerId: z.string(),
  /** Observed fact family. */
  kind: z.enum(['run', 'experience', 'limit']),
  /** Stable id inside its family: execution id, origin reference, or limit day. */
  ref: z.string(),
  /** Kind-specific outcome. */
  outcome: z.string(),
  /** ISO-8601 instant the fact happened. */
  at: z.string(),
  /** Known cost of the fact in the deployment currency, or null when unobserved. */
  cost: z.number().nullable(),
  /** Why the outcome is what it is, when the producer knows. */
  reason: z.string().nullable(),
})

/** One stored telemetry row, inferred from {@link telemetryEventRecord}. */
export type TelemetryEventRecord = z.infer<typeof telemetryEventRecord>

/**
 * The telemetry domain: one `events` table, version 1. Keys are the stable
 * `kind:ref` identity, and a rewrite of the same key replaces the row instead
 * of appending a second copy.
 */
export const telemetryDomainSpec = defineDomain({
  name: 'faberloom_telemetry',
  version: 1,
  tables: {
    events: domainTable<string, TelemetryEventRecord>(telemetryEventRecord),
  },
})

/** What one producer records. */
export interface TelemetryEventInput {
  /** Owner the fact belongs to. */
  readonly ownerId: string
  /** Observed fact family. */
  readonly kind: TelemetryKind
  /** Stable id inside the family; the row identity is `kind:ref`. */
  readonly ref: string
  /** Kind-specific outcome. */
  readonly outcome: string
  /** ISO-8601 instant the fact happened. */
  readonly at: string
  /** Known cost, or null when no rate is known. */
  readonly cost?: number | null
  /** Why the outcome is what it is, when known. */
  readonly reason?: string | null
}

/** Filter over one owner's telemetry. */
export interface TelemetryFilter {
  /** Restrict to one family. */
  readonly kind?: TelemetryKind
  /** Inclusive lower bound on the instant (ISO-8601). */
  readonly since?: string
  /** Exclusive upper bound on the instant (ISO-8601). */
  readonly until?: string
}

/** Spend one cost source observed for a day. */
export interface DaySpend {
  /** Known spend over the considered records. */
  readonly total: number
  /** Shared currency of the amounts, or undefined when mixed or unknown. */
  readonly currency: string | undefined
  /** True when at least one considered record carried no cost. */
  readonly partial: boolean
  /** Records considered. */
  readonly records: number
}

/** Deployment-supplied daily work ceilings. */
export interface WorkLimits {
  /** Autonomous runs one UTC day may settle; `undefined` disables the ceiling. */
  readonly maxRunsPerDay?: number | undefined
  /** Known spend one UTC day may reach; `undefined` disables the ceiling. */
  readonly maxCostPerDay?: number | undefined
}

/** Why a work ceiling stopped the dispatcher. */
export type WorkLimitCode = 'RUNS_PER_DAY' | 'COST_PER_DAY' | 'COST_UNKNOWN'

/** One closed work window, as the dispatcher reports it. */
export interface WorkLimitStop {
  /** Which ceiling closed the window. */
  readonly code: WorkLimitCode
  /** Observed value that reached the ceiling, or null when it could not be observed. */
  readonly used: number | null
  /** Configured ceiling; `COST_UNKNOWN` carries the cost ceiling that cannot be checked. */
  readonly limit: number
  /** ISO-8601 instant the counting day ends (00:00 UTC of the next day). */
  readonly resetsAt: string
  /** One line the owner acts on. */
  readonly message: string
}

/** The UTC day one instant belongs to: its start and the next start. */
export function utcDayWindow(now: Date): { readonly from: string; readonly until: string } {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return { from: new Date(start).toISOString(), until: new Date(start + 86_400_000).toISOString() }
}

/** One configured ceiling as the report and the dispatcher read it. */
export interface WorkLimitRow {
  /** Which ceiling this row is. */
  readonly code: WorkLimitCode
  /** Configured ceiling. */
  readonly limit: number
  /** Observed value, or null when it could not be observed. */
  readonly used: number | null
  /** Whether the ceiling closed the window. */
  readonly exceeded: boolean
  /** ISO-8601 instant the counting day ends (00:00 UTC of the next day). */
  readonly resetsAt: string
  /** One line the owner acts on. */
  readonly message: string
}

/**
 * Evaluate every configured ceiling, independently. A cost ceiling whose spend
 * cannot be observed counts as exceeded with `COST_UNKNOWN`; it never treats an
 * unknown cost as zero. One ceiling's closure does not hide the other's.
 * @param input - runs settled today, the day's spend (or null when no cost
 *   source is mounted), the ceilings, and the instant the decision reads.
 * @returns one row per configured ceiling, in runs-then-cost order.
 */
export function workLimitRows(input: {
  readonly runs: number
  readonly spend: DaySpend | null
  readonly limits: WorkLimits
  readonly now: Date
}): WorkLimitRow[] {
  const resetsAt = utcDayWindow(input.now).until
  const rows: WorkLimitRow[] = []
  const maxRuns = input.limits.maxRunsPerDay
  if (maxRuns !== undefined && maxRuns > 0) {
    rows.push({
      code: 'RUNS_PER_DAY',
      limit: maxRuns,
      used: input.runs,
      exceeded: input.runs >= maxRuns,
      resetsAt,
      message: `La autonomía hizo ${String(input.runs)} ejecuciones hoy y el límite es ${String(maxRuns)}. No se inicia trabajo nuevo. Sube el límite de ejecuciones diarias o espera al ${resetsAt} (00:00 UTC).`,
    })
  }
  const maxCost = input.limits.maxCostPerDay
  if (maxCost !== undefined && maxCost > 0) {
    if (input.spend === null || input.spend.partial) {
      const used = input.spend === null ? 'desconocido' : `${String(input.spend.total)} con costos desconocidos`
      rows.push({
        code: 'COST_UNKNOWN',
        limit: maxCost,
        used: input.spend === null ? null : input.spend.total,
        exceeded: true,
        resetsAt,
        message: `Hay un límite de gasto diario de ${String(maxCost)} y el gasto de hoy es ${used}. No se inicia trabajo nuevo. Registra las tarifas de los modelos o quita el límite de gasto para reanudar; el conteo se reinicia al ${resetsAt} (00:00 UTC).`,
      })
    } else {
      rows.push({
        code: 'COST_PER_DAY',
        limit: maxCost,
        used: input.spend.total,
        exceeded: input.spend.total >= maxCost,
        resetsAt,
        message: `El gasto de hoy es ${String(input.spend.total)} y el límite diario es ${String(maxCost)}. No se inicia trabajo nuevo. Sube el límite de gasto o espera al ${resetsAt} (00:00 UTC).`,
      })
    }
  }
  return rows
}

/**
 * Decide whether a configured ceiling closes the day's work.
 * @param input - runs settled today, the day's spend, the ceilings, and the
 *   instant the decision reads.
 * @returns the first ceiling that closed the window, or null when work may go on.
 */
export function evaluateWorkLimits(input: {
  readonly runs: number
  readonly spend: DaySpend | null
  readonly limits: WorkLimits
  readonly now: Date
}): WorkLimitStop | null {
  const row = workLimitRows(input).find(candidate => candidate.exceeded)
  if (row === undefined) return null
  return { code: row.code, used: row.used, limit: row.limit, resetsAt: row.resetsAt, message: row.message }
}

/**
 * The persistent internal notice a closed window publishes. It is stored as a
 * notice and never mailed, and it states what stopped and how to resume.
 * @param stop - the closed window.
 * @returns the notice title and body.
 */
export function workLimitNotice(stop: WorkLimitStop): { readonly title: string; readonly body: string } {
  return {
    title: 'La autonomía se detuvo por un límite diario',
    body: [
      stop.message,
      '',
      'Las ejecuciones que ya estaban abiertas se quedaron como estaban; solo se detuvo el inicio de trabajo nuevo.',
      `Se reinicia: ${stop.resetsAt} (00:00 UTC).`,
      `Detalle técnico: ${stop.code}${stop.used === null ? '' : ` ${String(stop.used)}/${String(stop.limit)}`}.`,
    ].join('\n'),
  }
}

/**
 * The durable store behind the dispatcher's telemetry. It opens the
 * `faberloom_telemetry` domain on first use, so a deployment without the
 * storage facility fails at the first recorded fact rather than at load.
 */
export class TelemetryStore {
  private domainPromise: Promise<Domain<typeof telemetryDomainSpec>> | undefined

  /**
   * @param ctx - owning Cordis context.
   */
  constructor(private readonly ctx: Context) {}

  private domain(): Promise<Domain<typeof telemetryDomainSpec>> {
    this.domainPromise ??= (async () => {
      const domain = await this.ctx.storageDomain.open(telemetryDomainSpec)
      this.ctx.effect(() => () => domain.close(), 'faberloom.telemetryDomainClose')
      return domain
    })()
    return this.domainPromise
  }

  private async events(): Promise<KvTable<string, TelemetryEventRecord>> {
    return (await this.domain()).table('events')
  }

  /**
   * Store one fact. The row identity is `kind:ref`, so recording the same fact
   * again replaces it instead of counting twice; a changed outcome (a review
   * that later completes) updates the same row.
   * @param input - the observed fact.
   * @returns the stored row.
   * @throws when the owner or the reference is empty.
   */
  async record(input: TelemetryEventInput): Promise<TelemetryEventRecord> {
    if (input.ownerId.trim() === '') throw new Error('faberloom: a telemetry row needs an owner')
    if (input.ref.trim() === '') throw new Error('faberloom: a telemetry row needs a reference')
    const record: TelemetryEventRecord = {
      ownerId: input.ownerId,
      kind: input.kind,
      ref: input.ref,
      outcome: input.outcome,
      at: input.at,
      cost: input.cost ?? null,
      reason: input.reason ?? null,
    }
    await (await this.events()).put(`${input.kind}:${input.ref}`, record)
    return record
  }

  /**
   * Record every execution a pass observed, one row per execution. A row is
   * written when the execution is created and rewritten with its final outcome
   * when it settles, so the same execution never counts twice and an in-flight
   * run still counts against the day it started.
   * @param ownerId - the owner the executions belong to.
   * @param executions - the executions a pass observed.
   * @returns the rows written, in input order.
   */
  async syncRuns(ownerId: string, executions: readonly Execution[]): Promise<TelemetryEventRecord[]> {
    const written: TelemetryEventRecord[] = []
    for (const execution of executions) {
      if (execution.ownerId !== ownerId) continue
      written.push(await this.record({
        ownerId,
        kind: 'run',
        ref: String(execution.id),
        outcome: execution.status === 'running' || execution.status === 'waiting' ? 'started' : execution.status,
        at: execution.createdAt,
        reason: execution.reason,
      }))
    }
    return written
  }

  /**
   * List one owner's rows, oldest first.
   * @param ownerId - the owning identity.
   * @param filter - optional family and instant bounds.
   * @returns the matching rows.
   */
  async list(ownerId: string, filter: TelemetryFilter = {}): Promise<TelemetryEventRecord[]> {
    const out: TelemetryEventRecord[] = []
    for (const [, record] of (await this.events()).entries()) {
      if (record.ownerId !== ownerId) continue
      if (filter.kind !== undefined && record.kind !== filter.kind) continue
      if (filter.since !== undefined && record.at < filter.since) continue
      if (filter.until !== undefined && record.at >= filter.until) continue
      out.push(record)
    }
    return out.sort((left, right) => left.at.localeCompare(right.at) || left.ref.localeCompare(right.ref))
  }

  /**
   * Count the runs one owner started inside a day window.
   * @param ownerId - the owning identity.
   * @param window - inclusive start and exclusive end.
   * @returns how many run rows started inside the window.
   */
  async runsBetween(ownerId: string, window: { readonly from: string; readonly until: string }): Promise<number> {
    return (await this.list(ownerId, { kind: 'run', since: window.from, until: window.until })).length
  }
}
