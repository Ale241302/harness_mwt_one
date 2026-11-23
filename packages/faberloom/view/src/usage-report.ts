/**
 * O5-07B · the usage report the owner reads: independent denominators for
 * experience and autonomy, cost split into known and unknown, and the daily
 * ceilings as the dispatcher applies them.
 *
 * The report folds stored telemetry rows and never fills a gap. A family no
 * producer observed is `unknown` with its reason, not zero; a cost record
 * without a rate is counted as unknown instead of contributing zero.
 */

import {
  workLimitRows,
  type DaySpend,
  type TelemetryEventRecord,
  type WorkLimits,
  type WorkLimitRow,
} from '@deepseek-ai/dsh-faberloom-execution'

/** Inclusive start and exclusive end of the reported day. */
export interface UsagePeriod {
  /** ISO-8601 inclusive start. */
  readonly from: string
  /** ISO-8601 exclusive end. */
  readonly until: string
}

/** One counted outcome, or the reason it could not be counted. */
export interface UsageDenominator {
  /** Observed count, or null when nothing recorded this outcome. */
  readonly count: number | null
  /** Why the count is null, or what the rows could not tell. */
  readonly unknown: string | null
}

/** One group of recorded spend. */
export interface UsageCostGroup {
  /** Grouping dimension. */
  readonly by: 'model' | 'agent' | 'task'
  /** Group key. */
  readonly key: string
  /** Known spend accumulated in the group. */
  readonly cost: number
  /** Records that contributed to the group. */
  readonly records: number
  /** True when some contributing record carried no cost. */
  readonly partial: boolean
}

/** Autonomy counters reconstructed from the run rows. */
export interface UsageAutonomyReport {
  /** Whether any run row covered the period. */
  readonly observed: boolean
  /** Settled runs. */
  readonly runs: number
  /** Runs that completed. */
  readonly completed: number
  /** Runs that ended failed. */
  readonly failed: number
  /** Runs awaiting a person. */
  readonly needsReview: number
  /** Rows whose outcome is none of the three above. */
  readonly other: number
  /** Why the counters are not observed, or null when they are. */
  readonly unknown: string | null
}

/** Experience denominators, each one separate. */
export interface UsageExperienceReport {
  /** Requests the filter grounded and answered with citations. */
  readonly proposed: UsageDenominator
  /** Proposals a person accepted without correction. */
  readonly resolved: UsageDenominator
  /** Requests the filter abstained on. */
  readonly omitted: UsageDenominator
  /** Rows whose outcome the producer did not record. */
  readonly unknown: UsageDenominator
  /** Proposals plus omissions; the filter's own denominator, or null when unobserved. */
  readonly denominator: number | null
}

/** Cost observed for the period. */
export interface UsageCostReport {
  /** Known spend, or null when no cost source covered the period. */
  readonly known: number | null
  /** Shared currency, or null when mixed or unknown. */
  readonly currency: string | null
  /** Records considered, or null when no source covered the period. */
  readonly records: number | null
  /** True when at least one considered record carried no cost. */
  readonly partial: boolean
  /** Why part or all of the cost is unknown, or null when fully observed. */
  readonly unknown: string | null
  /** Spend grouped by model, agent, and task. */
  readonly groups: readonly UsageCostGroup[]
}

/** The report the panel renders. */
export interface FaberLoomUsageReport {
  /** Owner the report belongs to. */
  readonly ownerId: string
  /** Day the report covers. */
  readonly period: UsagePeriod
  /** Autonomous work during the day. */
  readonly autonomy: UsageAutonomyReport
  /** What the experience filter did during the day. */
  readonly experience: UsageExperienceReport
  /** Recorded spend during the day. */
  readonly cost: UsageCostReport
  /** One row per configured daily ceiling. */
  readonly limits: readonly WorkLimitRow[]
  /** What the stored rows cannot answer, each with its reason. */
  readonly unknown: readonly string[]
}

/** Everything the report folds. */
export interface UsageReportInput {
  /** Owner the report belongs to. */
  readonly ownerId: string
  /** Day the report covers. */
  readonly period: UsagePeriod
  /** Telemetry rows stored for the period. */
  readonly events: readonly TelemetryEventRecord[]
  /** Spend observed for the period, or null when no cost source is mounted. */
  readonly spend: (DaySpend & { readonly groups?: readonly UsageCostGroup[] }) | null
  /** Configured daily ceilings. */
  readonly limits: WorkLimits
  /** Instant the ceilings are evaluated at. */
  readonly now: Date
}

/** Reason the experience counters are unknown when no request reached the filter. */
const NO_EXPERIENCE = 'ninguna consulta llegó al filtro de experiencia en el día'

/** Reason the resolution counter is unknown: the pilot records no acceptance of a proposal. */
const NO_RESOLUTION = 'ningún productor registra hoy la aceptación de una propuesta'

/**
 * Fold the day's rows into the report.
 * @param input - owner, day, telemetry rows, observed spend, and the ceilings.
 * @returns the report, with every unobserved counter marked unknown.
 */
export function buildUsageReport(input: UsageReportInput): FaberLoomUsageReport {
  const runs = input.events.filter(event => event.kind === 'run')
  const experience = input.events.filter(event => event.kind === 'experience')

  const autonomy: UsageAutonomyReport = {
    observed: runs.length > 0,
    runs: runs.length,
    completed: runs.filter(run => run.outcome === 'completed').length,
    failed: runs.filter(run => run.outcome === 'failed').length,
    needsReview: runs.filter(run => run.outcome === 'needs_review').length,
    other: runs.filter(run => run.outcome !== 'completed' && run.outcome !== 'failed' && run.outcome !== 'needs_review').length,
    unknown: runs.length > 0 ? null : 'ninguna pasada registró ejecuciones en el día',
  }

  const proposed = experience.filter(event => event.outcome === 'proposed').length
  const omitted = experience.filter(event => event.outcome === 'omitted').length
  const unrecorded = experience.filter(event => event.outcome !== 'proposed' && event.outcome !== 'resolved' && event.outcome !== 'omitted').length
  const experienceReport: UsageExperienceReport = experience.length === 0
    ? {
      proposed: { count: null, unknown: NO_EXPERIENCE },
      resolved: { count: null, unknown: NO_EXPERIENCE },
      omitted: { count: null, unknown: NO_EXPERIENCE },
      unknown: { count: null, unknown: NO_EXPERIENCE },
      denominator: null,
    }
    : {
      proposed: { count: proposed, unknown: null },
      resolved: { count: null, unknown: NO_RESOLUTION },
      omitted: { count: omitted, unknown: null },
      unknown: { count: unrecorded, unknown: null },
      denominator: proposed + omitted,
    }

  const cost = foldCost(input.spend)

  const unknown: string[] = []
  if (autonomy.unknown !== null) unknown.push(`autonomía: ${autonomy.unknown}`)
  if (experienceReport.proposed.unknown !== null) unknown.push(`experiencia propuesta: ${experienceReport.proposed.unknown}`)
  if (experienceReport.resolved.unknown !== null) unknown.push(`experiencia resuelta: ${experienceReport.resolved.unknown}`)
  if (cost.unknown !== null) unknown.push(`costo: ${cost.unknown}`)

  return {
    ownerId: input.ownerId,
    period: input.period,
    autonomy,
    experience: experienceReport,
    cost,
    limits: workLimitRows({
      runs: autonomy.runs,
      spend: input.spend,
      limits: input.limits,
      now: input.now,
    }),
    unknown,
  }
}

/** Project observed spend into the report, keeping the unknown part visible. */
function foldCost(spend: UsageReportInput['spend']): UsageCostReport {
  if (spend === null) {
    return {
      known: null,
      currency: null,
      records: null,
      partial: true,
      unknown: 'no hay un catálogo de agentes montado que registre los costos',
      groups: [],
    }
  }
  return {
    known: spend.total,
    currency: spend.currency ?? null,
    records: spend.records,
    partial: spend.partial,
    unknown: spend.partial ? 'algunos registros no tienen tarifa; no se contaron como cero' : null,
    groups: spend.groups ?? [],
  }
}
