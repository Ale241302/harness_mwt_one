/**
 * FaberLoom Executions (`ctx.faberloomExecutions`): the persistent dispatcher.
 * It is the only component that starts work and advances it without a person:
 * a timer drives one pass at a time, which
 *
 * - starts every active routine whose `date` trigger has come due,
 * - starts every active routine whose `recurrence` trigger reached a new slot,
 * - advances the executions that have runnable steps, and
 * - reconciles the executions whose effect stayed pending after a write.
 * - moves executions that outlived the stale-run timeout to review.
 *
 * A pass is idempotent by construction: a start is keyed by the instant the
 * `date` trigger named or by the recurrence slot it belongs to, so two passes,
 * two processes, or a restart never start the same run twice. The engine's
 * dedupe decides, not the timer.
 * @module @deepseek-ai/dsh-faberloom-execution
 */

import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Execution, ExecutionReview, FaberLoomExecutionId, FaberLoomRoutineId, FaberLoomRoutine, RoutineTrigger } from '@deepseek-ai/dsh-faberloom-routines'
import { classifyRoutine, vpsOwnsCloudRuns } from '@deepseek-ai/dsh-faberloom-routines'
import type {} from '@deepseek-ai/dsh-faberloom-board'
import type {} from '@deepseek-ai/dsh-faberloom-connections'
// Type-only: alerts are internal notices since E1; nothing is mailed.
import type {} from '@deepseek-ai/dsh-faberloom-notices'

declare module '@deepseek-ai/cordis' {
  interface Context {
    faberloomExecutions: FaberLoomExecutions
  }
}

/** Deployment-supplied identity and cadence of the dispatcher. */
export interface Config {
  /** The owner whose routines this dispatcher drives; empty disables it. */
  ownerId?: string
  /** Whether the timer runs. A deployment can turn it off and call `runOnce` itself. */
  enabled?: boolean
  /** Milliseconds between passes. */
  intervalMs?: number
  /**
   * Milliseconds during which further reviews of the same routine for the same
   * cause are counted instead of mailed; the next alert after the window names
   * how many were held back.
   */
  alertWindowMs?: number
  /**
   * Executions this dispatcher may start in one local day. Zero or absent means
   * no limit. When the limit is reached the pass starts nothing, writes the
   * reason to the metrics file, and leaves one durable notice for the owner.
   */
  maxRunsPerDay?: number
  /**
   * Milliseconds a running execution may stay in `running` before a pass moves
   * it to review. Zero disables the check. A run whose process died mid-step
   * would otherwise stay running forever and never count as a failure.
   */
  staleRunTimeoutMs?: number
}

/** How long a running execution may stay running before a pass moves it to review. */
export const DEFAULT_STALE_RUN_TIMEOUT_MS = 6 * 60 * 60 * 1000

/** Schemastery configuration for the dispatcher. */
export const Config: z<Config> = z.object({
  ownerId: z.string(),
  enabled: z.boolean(),
  intervalMs: z.number(),
  alertWindowMs: z.natural().default(6 * 60 * 60 * 1000),
  maxRunsPerDay: z.natural().default(0),
  staleRunTimeoutMs: z.natural().default(DEFAULT_STALE_RUN_TIMEOUT_MS),
})

/** Shortest pass interval the dispatcher accepts. */
export const MIN_INTERVAL_MS = 1000

/** What one pass did. */
export interface DispatchReport {
  /** Why the pass did nothing, when it did nothing. */
  readonly skipped: string | null
  /** Executions this pass created, as `<routineId>:<key>`. */
  readonly started: readonly string[]
  /** Executions this pass advanced. */
  readonly advanced: readonly string[]
  /** Executions this pass moved to review. */
  readonly reconciled: readonly string[]
  /** Executions whose wait passed its deadline this pass. */
  readonly expired: readonly string[]
  /** Executions this pass moved out of `running` because they exceeded the stale timeout. */
  readonly expiredRuns: readonly string[]
}

/** Longest a `recurrence` match may ask for, so a typo cannot schedule a year. */
const MAX_INTERVAL_MS = 31 * 24 * 60 * 60 * 1000

/** One routine's liveness, as the panel and the gateway metrics read it. */
export interface RoutineHealth {
  /** Routine id. */
  readonly routineId: string
  /** Display name. */
  readonly name: string
  /** Lifecycle status. */
  readonly status: string
  /** Status of the most recent execution, or null when the routine never ran. */
  readonly lastStatus: string | null
  /** ISO-8601 instant of the most recent execution, or null. */
  readonly lastAt: string | null
  /** Executions recorded. */
  readonly runs: number
  /** Executions that ended failed. */
  readonly failures: number
  /** Executions awaiting a person. */
  readonly needsReview: number
  /** Executions parked on a wait. */
  readonly waiting: number
  /** Handler retries the routine's executions made. */
  readonly retries: number
  /** Earliest wait deadline among the routine's executions, or null. */
  readonly deadlineAt: string | null
}

/** The dispatcher's aggregate liveness. */
export interface FaberLoomHealth {
  /** Owner the dispatcher drives. */
  readonly ownerId: string
  /** One row per routine the owner holds. */
  readonly routines: readonly RoutineHealth[]
  /** Aggregate counters. */
  readonly totals: {
    /** Executions recorded. */
    readonly runs: number
    /** Executions that ended failed. */
    readonly failures: number
    /** Executions awaiting a person. */
    readonly needsReview: number
    /** Executions parked on a wait. */
    readonly waiting: number
    /** Handler retries made. */
    readonly retries: number
    /** Executions dead-lettered to the board. */
    readonly deadLettered: number
    /** Owner alerts sent. */
    readonly alerts: number
  }
}

/** Count the retries one execution's steps made beyond their first attempt. */
function retriesOf(execution: Execution): number {
  let total = 0
  for (const state of Object.values(execution.steps)) {
    if (state.status !== 'completed' && state.status !== 'failed') continue
    total += Math.max(0, state.attempts - 1)
  }
  return total
}

/**
 * Parse a `recurrence` trigger's match into its interval.
 *
 * Accepted forms: `every:<minutes>`, `every:<n>m|h|d`, `<n>m`, `<n>h`, `<n>d`.
 * A cron expression is not an interval and returns null here; anything else is
 * a misconfiguration the caller reports, and the dispatcher never guesses a
 * cadence.
 * @param match - the trigger's match text.
 * @returns the interval in milliseconds, or null when the form is not an interval.
 */
export function parseInterval(match: string | null): number | null {
  if (match === null) return null
  const text = match.trim().toLowerCase()
  const every = /^every:(\d+)([mhd])?$/.exec(text)
  if (every !== null) return unitInterval(Number(every[1]), unitOf(every[2]))
  const unit = /^(\d+)([mhd])$/.exec(text)
  if (unit === null) return null
  return unitInterval(Number(unit[1]), unitOf(unit[2]))
}

/** Milliseconds one cadence unit stands for; absent means minutes. */
function unitOf(unit: string | undefined): number {
  return unit === 'd' ? 86_400_000 : unit === 'h' ? 3_600_000 : 60_000
}

/** Reject a zero, oversized, or non-finite unit count. */
function unitInterval(count: number, unitMs: number): number | null {
  const interval = count * unitMs
  if (!Number.isSafeInteger(interval) || interval < MIN_INTERVAL_MS || interval > MAX_INTERVAL_MS) return null
  return interval
}

/** One cron field: `*` (any) or a set of allowed numbers. */
interface CronField {
  /** True for `*`. */
  readonly any: boolean
  /** Allowed values when {@link any} is false. */
  readonly values: ReadonlySet<number>
}

/** A parsed five-field cron expression. */
export interface CronSpec {
  /** Minute field (0-59). */
  readonly minute: CronField
  /** Hour field (0-23). */
  readonly hour: CronField
  /** Day-of-month field (1-31). */
  readonly dayOfMonth: CronField
  /** Month field (1-12). */
  readonly month: CronField
  /** Day-of-week field (0 = Sunday … 6 = Saturday). */
  readonly dayOfWeek: CronField
}

/** Parse one cron field: `*`, a number, a range, or a comma list of those. */
function parseCronField(field: string, min: number, max: number): CronField | null {
  if (field === '*') return { any: true, values: new Set() }
  const values = new Set<number>()
  for (const part of field.split(',')) {
    const range = /^(\d+)-(\d+)$/.exec(part)
    if (range !== null) {
      const from = Number(range[1])
      const to = Number(range[2])
      if (from > to || from < min || to > max) return null
      for (let value = from; value <= to; value += 1) values.add(value)
      continue
    }
    if (!/^\d+$/.test(part)) return null
    const value = Number(part)
    if (value < min || value > max) return null
    values.add(value)
  }
  return { any: false, values }
}

/**
 * Parse a basic five-field cron expression (`minute hour day-of-month month
 * day-of-week`). Each field accepts `*`, a number, a range, or a comma list.
 * @param match - the trigger's match text.
 * @returns the parsed fields, or null when the text is not a valid cron.
 */
export function parseCron(match: string | null): CronSpec | null {
  if (match === null) return null
  const fields = match.trim().split(/\s+/)
  if (fields.length !== 5) return null
  const minute = parseCronField(fields[0] as string, 0, 59)
  const hour = parseCronField(fields[1] as string, 0, 23)
  const dayOfMonth = parseCronField(fields[2] as string, 1, 31)
  const month = parseCronField(fields[3] as string, 1, 12)
  const dayOfWeek = parseCronField(fields[4] as string, 0, 6)
  if (minute === null || hour === null || dayOfMonth === null || month === null || dayOfWeek === null) return null
  return { minute, hour, dayOfMonth, month, dayOfWeek }
}

/** Whether one cron field allows a value. */
function cronFieldMatches(field: CronField, value: number): boolean {
  return field.any || field.values.has(value)
}

/** Whether a parsed cron fires at one local wall-clock instant. */
function cronMatches(spec: CronSpec, local: LocalParts): boolean {
  if (!cronFieldMatches(spec.minute, local.minute)) return false
  if (!cronFieldMatches(spec.hour, local.hour)) return false
  if (!cronFieldMatches(spec.month, local.month)) return false
  const domAny = spec.dayOfMonth.any
  const dowAny = spec.dayOfWeek.any
  if (domAny && dowAny) return true
  const domMatch = cronFieldMatches(spec.dayOfMonth, local.day)
  const dowMatch = cronFieldMatches(spec.dayOfWeek, local.weekday)
  if (domAny) return dowMatch
  if (dowAny) return domMatch
  return domMatch || dowMatch
}

/** One instant's local wall-clock fields. */
export interface LocalParts {
  /** Local year. */
  readonly year: number
  /** Local month (1-12). */
  readonly month: number
  /** Local day of month (1-31). */
  readonly day: number
  /** Local hour (0-23). */
  readonly hour: number
  /** Local minute (0-59). */
  readonly minute: number
  /** Local weekday (0 = Sunday … 6 = Saturday). */
  readonly weekday: number
}

/**
 * Resolve one instant's local wall-clock fields in a timezone.
 * @param at - the instant.
 * @param timezone - the IANA timezone, or null for UTC.
 * @returns the local fields.
 */
export function localParts(at: Date, timezone: string | null): LocalParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone ?? 'UTC',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  const parts = formatter.formatToParts(at)
  const value = (type: string): string => parts.find(part => part.type === type)?.value ?? ''
  const year = Number(value('year'))
  const month = Number(value('month'))
  const day = Number(value('day'))
  return {
    year,
    month,
    day,
    hour: Number(value('hour')),
    minute: Number(value('minute')),
    // The weekday of the local calendar date, independent of the host locale.
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  }
}

/** Whether a timezone name is one `Intl` accepts. */
function validTimezone(timezone: string | null): boolean {
  if (timezone === null || timezone.length === 0) return true
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

/** Whether one instant passes a trigger's local day and hour window. */
function inWindow(trigger: RoutineTrigger, local: LocalParts): boolean {
  if (trigger.businessDays && (local.weekday === 0 || local.weekday === 6)) return false
  if (trigger.days.length > 0 && !trigger.days.includes(local.weekday)) return false
  const from = trigger.windowFrom ?? 0
  const to = trigger.windowTo ?? 24
  if (from === 0 && to === 24) return true
  return from < to ? local.hour >= from && local.hour < to : local.hour >= from || local.hour < to
}

/** Local wall-clock minute key a cron occurrence dedupes on. */
function localMinuteKey(local: LocalParts): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${String(local.year)}-${pad(local.month)}-${pad(local.day)}T${pad(local.hour)}:${pad(local.minute)}`
}

/** The persistent driver over the routines engine. */
export class FaberLoomExecutions extends Service {
  static inject = ['faberloomRoutines']

  private running = false

  private readonly reported = new Set<string>()

  /** Executions dead-lettered to the board since this process started. */
  private deadLettered = 0

  /** Owner alerts sent since this process started. */
  private alerts = 0

  /** The alert ledger of a process without a Harness home. */
  private memoryLedger: Record<string, AlertEntry> = {}

  /** The day's started-execution counter for a process without a Harness home. */
  private memoryDay: { day: string; runs: number } = { day: '', runs: 0 }

  /**
   * @param ctx - Cordis context owning the service fiber.
   * @param config - identity and cadence.
   */
  constructor(ctx: Context, private readonly config: Config = {}) {
    super(ctx, 'faberloomExecutions')
    this.ctx.effect(
      () => this.ctx.faberloomRoutines.registerReviewListener((review) => { void this.onReview(review) }),
      'faberloom.executions.review',
    )
    // Classify inherited routines once per process, with or without a UI: a
    // routine this build cannot execute must not come back active on boot.
    this.ctx.effect(() => {
      void this.ctx.faberloomRoutines.classifyInherited().then((report) => {
        if (report.paused.length > 0) {
          this.ctx.logger.warn(`faberloom: transition paused ${String(report.paused.length)} routine(s) this build cannot execute`)
        }
      }).catch((error: unknown) => {
        this.ctx.logger.warn(`faberloom: transition pass failed: ${String(error)}`)
      })
      // The pass is one-shot; it leaves nothing to undo with the fiber.
      return () => { /* nothing to dispose */ }
    }, 'faberloom.executions.transition')
    const interval = this.config.intervalMs ?? 60_000
    if (!Number.isSafeInteger(interval) || interval < MIN_INTERVAL_MS) {
      throw new Error(`faberloom: intervalMs must be a whole number of at least ${String(MIN_INTERVAL_MS)} ms`)
    }
    const stale = this.config.staleRunTimeoutMs ?? DEFAULT_STALE_RUN_TIMEOUT_MS
    if (!Number.isSafeInteger(stale) || stale < 0) {
      throw new Error('faberloom: staleRunTimeoutMs must be a whole number of milliseconds, or zero to disable the check')
    }
    if (this.config.enabled !== true || (this.config.ownerId ?? '').length === 0) return
    this.ctx.effect(() => {
      const timer = setInterval(() => {
        void this.runOnce().catch((error: unknown) => {
          this.ctx.logger.warn(`faberloom: dispatcher pass failed: ${String(error)}`)
        })
      }, interval)
      this.ctx.logger.info(`faberloom: dispatcher started for ${String(this.config.ownerId)} every ${String(interval)} ms`)
      return () => { clearInterval(timer) }
    }, 'faberloom.executions.dispatcher')
  }

  /**
   * Run one pass. Acquires the engine's dispatcher lock first, so an overlapping
   * pass — a timer tick during a manual call, or the same owner served twice —
   * reports `another pass is running` instead of starting work twice.
   * @param now - the instant this pass considers current.
   * @returns what the pass did.
   */
  async runOnce(now: Date = new Date()): Promise<DispatchReport> {
    const ownerId = this.config.ownerId ?? ''
    if (ownerId.length === 0) return report('no owner configured')
    if (this.running || !this.ctx.faberloomRoutines.acquireLock()) return report('another pass is running')
    this.running = true
    try {
      // A run stuck in `running` is not work the ceiling governs, so the check
      // runs even on a pass the daily limit stops.
      const expiredRuns = await this.expireStaleRuns(now)
      const stopped = await this.stopAtDailyLimit(ownerId, now)
      if (stopped !== null) {
        await this.publishMetrics(now)
        return { ...report(stopped), expiredRuns: expiredRuns.map(String) }
      }
      const started = await this.startDue(ownerId, now)
      const { resumed } = await this.ctx.faberloomRoutines.tick({ events: [], now: now.toISOString() })
      const reconciled = await this.reconcile()
      const expired = await this.ctx.faberloomRoutines.expireWaits(now)
      this.countDay(now, started.length)
      await this.publishMetrics(now)
      return {
        skipped: null,
        started,
        advanced: resumed.map(String),
        reconciled,
        expired: expired.map(String),
        expiredRuns: expiredRuns.map(String),
      }
    } finally {
      this.running = false
      this.ctx.faberloomRoutines.releaseLock()
    }
  }

  /** Start the active routines whose `date` or `recurrence` trigger is due. */
  private async startDue(ownerId: string, now: Date): Promise<string[]> {
    const started: string[] = []
    const executions = await this.ctx.faberloomRoutines.listExecutions()
    for (const routine of await this.ctx.faberloomRoutines.listRoutines(ownerId)) {
      if (routine.status !== 'active') continue
      // A routine mirrored from the desktop can carry a step that edits a
      // local file. The VPS must not start it: the step would fail against a
      // path that only exists on the owner's PC. The desktop dispatcher still
      // runs it while the app is open.
      const cloud = classifyRoutine(routine.definition)
      if (process.env['FABERLOOM_MIRROR_PLATFORM'] === 'web' && cloud.requiresPc) {
        const subject = `${String(routine.id)}:requires-pc`
        if (!this.reported.has(subject)) {
          this.reported.add(subject)
          this.ctx.logger.info(`faberloom: routine ${String(routine.id)} stays local; its steps need the PC`)
        }
        continue
      }
      // When the desktop is mirroring to a live VPS, the VPS owns the timed and
      // mail-triggered runs of cloud-ready routines. The desktop still runs a
      // manual start and every routine that needs local files; otherwise both
      // dispatchers would send the same mail.
      if (vpsOwnsCloudRuns() && cloud.cloudReady) continue
      const max = routine.definition.maxConcurrency
      let active = max === null ? 0 : executions.filter(execution => execution.routineId === routine.id
        && execution.status !== 'completed' && execution.status !== 'failed').length
      for (const trigger of routine.definition.triggers) {
        if (max !== null && active >= max) break
        const occurrence = occurrenceKey(trigger, routine.id, now)
        if (occurrence === null) continue
        if ('invalid' in occurrence) {
          const subject = `${String(routine.id)}:${trigger.kind}:${occurrence.invalid}`
          if (!this.reported.has(subject)) {
            this.reported.add(subject)
            this.ctx.logger.warn(`faberloom: routine ${String(routine.id)} has an unusable ${trigger.kind} trigger match "${occurrence.invalid}"; that trigger is skipped`)
          }
          continue
        }
        const result = await this.ctx.faberloomRoutines.startExecution({
          routineId: routine.id,
          idempotencyKey: occurrence.key,
          channel: trigger.kind,
        })
        if (!result.deduped) {
          started.push(`${String(routine.id)}:${occurrence.key}`)
          active += 1
        }
      }
    }
    return started
  }

  /** Move executions whose effect stayed pending to review. */
  private async reconcile(): Promise<string[]> {
    const reconciled: string[] = []
    for (const execution of await this.ctx.faberloomRoutines.listExecutions()) {
      if (execution.status !== 'needs_review') continue
      const next = await this.ctx.faberloomRoutines.reconcile(execution.id)
      if (next.reason === 'RECONCILE_REQUIRED') reconciled.push(String(execution.id))
    }
    return reconciled
  }

  /**
   * Move executions stuck in `running` past the stale timeout to review, and
   * leave one durable notice per routine and UTC day.
   *
   * A run that started and never finished — a process that died mid-step, a
   * handler that never returned — would otherwise stay running forever, keep
   * occupying its routine's concurrency slot, and never count as a failure. The
   * pass only changes the execution state: no step handler and no effect adapter
   * runs again, so an effect that may already have been applied is not repeated.
   * @param now - the instant the pass considers current.
   * @returns the execution ids the engine moved.
   */
  private async expireStaleRuns(now: Date): Promise<FaberLoomExecutionId[]> {
    const timeout = this.config.staleRunTimeoutMs ?? DEFAULT_STALE_RUN_TIMEOUT_MS
    if (timeout <= 0) return []
    const expired = await this.ctx.faberloomRoutines.expireRuns(timeout, now)
    if (expired.length === 0) return expired
    const notices = this.ctx.get('faberloomNotices')
    if (notices === undefined) return expired
    const day = this.dayOf(now)
    const stalled = new Map<string, { routineId: FaberLoomRoutineId; oldest: string; count: number }>()
    for (const id of expired) {
      const execution = await this.ctx.faberloomRoutines.getExecution(id)
      const key = String(execution.routineId)
      const entry = stalled.get(key)
      stalled.set(key, {
        routineId: execution.routineId,
        oldest: entry === undefined || execution.createdAt < entry.oldest ? execution.createdAt : entry.oldest,
        count: (entry?.count ?? 0) + 1,
      })
    }
    for (const { routineId, oldest, count } of stalled.values()) {
      let routineName = String(routineId)
      try {
        routineName = (await this.ctx.faberloomRoutines.getRoutine(routineId)).name
      } catch {
        // A routine removed since the run keeps its id in the notice.
      }
      try {
        await notices.publish({
          ownerId: this.config.ownerId ?? '',
          kind: 'stale-run',
          title: `Ejecución colgada en la rutina «${routineName}»`,
          body: [
            `${String(count)} ejecución(es) de la rutina «${routineName}» seguían en curso desde ${oldest} y superaron el plazo configurado.`,
            '',
            'Se movieron a revisión con la razón RUN_TIMEOUT.',
            'No se repitió ningún efecto: sólo cambió el estado de la ejecución.',
            'Ábrelas en FaberLoom › Rutinas › Ejecuciones para ver qué paso quedó a medias y decidir qué hacer.',
            '',
            'Nada se envió por correo: este aviso queda aquí como pendiente.',
          ].join('\n'),
          source: `routine:${String(routineId)}`,
          dedupeKey: `stale-run:${String(routineId)}:${day}`,
        })
      } catch (error) {
        this.ctx.logger.warn(`faberloom: stale-run notice failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return expired
  }

  /**
   * The dispatcher's liveness: one row per routine plus aggregate counters.
   * @returns the health snapshot.
   */
  async health(): Promise<FaberLoomHealth> {
    const ownerId = this.config.ownerId ?? ''
    const routines = await this.ctx.faberloomRoutines.listRoutines(ownerId)
    // A shadow run is an observation, not work the routine did; counting it in
    // liveness would move the promotion evidence without a real run.
    const executions = (await this.ctx.faberloomRoutines.listExecutions()).filter(execution => execution.shadow !== true)
    const rows = routines.map(routine => healthOf(routine, executions.filter(execution => execution.routineId === routine.id)))
    const sum = (pick: (row: RoutineHealth) => number): number => rows.reduce((total, row) => total + pick(row), 0)
    return {
      ownerId,
      routines: rows,
      totals: {
        runs: sum(row => row.runs),
        failures: sum(row => row.failures),
        needsReview: sum(row => row.needsReview),
        waiting: sum(row => row.waiting),
        retries: sum(row => row.retries),
        deadLettered: this.deadLettered,
        alerts: this.alerts,
      },
    }
  }

  /**
   * Dead-letter one reviewed execution to the board and alert the owner, so a
   * failure that exhausted its attempts is never lost.
   * @param review - the execution the engine handed to review.
   */
  private async onReview(review: ExecutionReview): Promise<void> {
    const board = this.ctx.get('faberloomBoard')
    if (board !== undefined) {
      try {
        // One open dead letter per routine and step: a routine that fails every
        // run for the same reason would otherwise leave one duplicate per
        // attempt in the work bench, and the operator sees a queue of identical
        // rows instead of one thing to fix.
        const stepRef = review.stepId === null ? null : `step:${review.stepId}`
        let duplicate = false
        try {
          const open = await board.list({ id: review.ownerId } as never, { state: 'PENDIENTE_CRITERIO' })
          duplicate = open.some(item => item.routineId === review.routineId
            && /^dead letter/iu.test(item.title)
            && (stepRef === null || (item.evidence ?? []).includes(stepRef)))
        } catch {
          // A read that fails must not swallow the case: report it as new.
          duplicate = false
        }
        if (duplicate) return
        await board.create(review.ownerId, {
          title: `Dead letter: ${review.stepId ?? review.routineId}`,
          summary: review.reason,
          evidence: [
            `execution:${review.executionId}`,
            `routine:${review.routineId}`,
            ...review.stepId === null ? [] : [`step:${review.stepId}`],
          ],
          routineId: review.routineId,
          executionId: review.executionId,
        })
        this.deadLettered += 1
      } catch (error) {
        this.ctx.logger.warn(`faberloom: dead-letter to the board failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    const notices = this.ctx.get('faberloomNotices')
    if (notices === undefined) return
    // One alert per routine and cause per window: a routine whose every run
    // fails for the same reason (an exhausted provider balance, a missing
    // agent) would otherwise mail its owner once per incoming message.
    const cause = reviewCause(review.reason)
    const key = `${review.routineId}\u0000${cause.code}`
    const now = Date.parse(review.at) || Date.now()
    const window = this.config.alertWindowMs ?? 6 * 60 * 60 * 1000
    const ledger = this.readAlertLedger()
    const entry = ledger[key]
    if (entry !== undefined && now - entry.sentAt < window) {
      ledger[key] = { ...entry, held: entry.held + 1 }
      this.writeAlertLedger(ledger)
      return
    }
    let routineName = review.routineId
    try {
      routineName = (await this.ctx.faberloomRoutines.getRoutine(review.routineId as FaberLoomRoutineId)).name
    } catch {
      // A routine removed since the run keeps its id in the alert.
    }
    const held = entry?.held ?? 0
    const lines = [
      `La rutina «${routineName}» necesita revisión.`,
      '',
      `Paso: ${review.stepId ?? 'toda la ejecución'}`,
      `Causa: ${cause.text}`,
      `Fecha: ${review.at}`,
      ...held > 0 ? ['', `Además hubo ${String(held)} ejecución(es) con la misma causa desde el aviso anterior; no se enviaron por separado.`] : [],
      '',
      'Ábrela en FaberLoom › Rutinas › Ejecuciones para ver los pasos y reconciliarla.',
      '',
      `Detalle técnico: ${review.reason}`,
    ]
    try {
      await notices.publish({
        ownerId: review.ownerId,
        kind: 'routine-review',
        title: `Rutina "${routineName}" necesita revisión`,
        body: lines.join('\n'),
        source: `routine:${review.routineId}`,
        dedupeKey: key,
      })
      this.alerts += 1
      ledger[key] = { sentAt: now, held: 0 }
      this.writeAlertLedger(ledger)
    } catch (error) {
      this.ctx.logger.warn(`faberloom: owner notice failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * The local day a pass belongs to, as `YYYY-MM-DD`. The counter is keyed by the
   * UTC day so two passes in the same process and two processes agree.
   * @param now - the instant the pass considers current.
   * @returns the day key.
   */
  private dayOf(now: Date): string {
    return now.toISOString().slice(0, 10)
  }

  /** File holding the day's started-execution count, beside the metrics. */
  private usageLedgerPath(): string | undefined {
    const home = process.env['DSH_HOME']
    return home === undefined || home.length === 0 ? undefined : join(home, 'faberloom-usage.json')
  }

  /**
   * The durable counter for one day. A ledger from another day reads as zero, so
   * the limit resets without a scheduler of its own.
   * @param day - the day key the pass belongs to.
   * @returns executions started that day.
   */
  private readDay(day: string): { day: string; runs: number } {
    const path = this.usageLedgerPath()
    if (path === undefined) return this.memoryDay.day === day ? this.memoryDay : { day, runs: 0 }
    try {
      const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
      if (value === null || typeof value !== 'object') return { day, runs: 0 }
      const record = value as { day?: unknown; runs?: unknown }
      if (record.day !== day) return { day, runs: 0 }
      return { day, runs: typeof record.runs === 'number' && Number.isFinite(record.runs) ? record.runs : 0 }
    } catch {
      // No ledger yet, or a torn one: the next pass rewrites it.
      return { day, runs: 0 }
    }
  }

  /** Persist the day's counter; without a home it lives in memory for this process. */
  private writeDay(value: { day: string; runs: number }): void {
    this.memoryDay = value
    const path = this.usageLedgerPath()
    if (path === undefined) return
    try {
      mkdirSync(process.env['DSH_HOME'] ?? '.', { recursive: true })
      writeFileSync(path, JSON.stringify(value), 'utf8')
    } catch (error) {
      this.ctx.logger.warn(`faberloom: writing the usage ledger failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Add the executions one pass started to the day's durable counter. Only a
   * started run counts: a pass that deduped onto an existing execution added no
   * work and must not spend the owner's budget twice.
   * @param now - the instant the pass considers current.
   * @param started - executions this pass created.
   */
  private countDay(now: Date, started: number): void {
    if (started <= 0) return
    const day = this.dayOf(now)
    const current = this.readDay(day)
    this.writeDay({ day, runs: current.runs + started })
  }

  /**
   * Stop the pass when the owner's daily execution limit is reached, leaving one
   * durable notice instead of an email. The limit is a ceiling on work the
   * dispatcher starts by itself; a manual start and a person's own actions are
   * outside it.
   * @param ownerId - the owner the pass drives.
   * @param now - the instant the pass considers current.
   * @returns the skip reason when the pass stops, or null when it may run.
   */
  private async stopAtDailyLimit(ownerId: string, now: Date): Promise<string | null> {
    const max = this.config.maxRunsPerDay ?? 0
    if (max <= 0) return null
    const day = this.dayOf(now)
    const { runs } = this.readDay(day)
    if (runs < max) return null
    const notices = this.ctx.get('faberloomNotices')
    if (notices !== undefined) {
      try {
        await notices.publish({
          ownerId,
          kind: 'usage-limit',
          title: `Límite diario de ejecuciones alcanzado (${String(max)})`,
          body: [
            `El despachador alcanzó su límite de ${String(max)} ejecuciones el ${day} (UTC) y dejó de iniciar trabajo por su cuenta.`,
            '',
            'Lo ya iniciado sigue su curso y se puede ver en FaberLoom › Rutinas › Ejecuciones.',
            'El contador vuelve a cero el día siguiente. Si el límite es demasiado bajo, se cambia en la configuración del despliegue.',
            '',
            'Nada se envió por correo: este aviso queda aquí como pendiente.',
          ].join('\n'),
          source: `limit:${day}`,
          dedupeKey: `usage-limit:${day}`,
        })
      } catch (error) {
        this.ctx.logger.warn(`faberloom: usage-limit notice failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return `daily execution limit reached (${String(runs)}/${String(max)})`
  }

  /** File recording when each routine and cause was last mailed, beside the metrics. */
  private alertLedgerPath(): string | undefined {
    const home = process.env['DSH_HOME']
    return home === undefined || home.length === 0 ? undefined : join(home, 'faberloom-alerts.json')
  }

  /** The alert ledger; an absent or unreadable file reads as empty. */
  private readAlertLedger(): Record<string, AlertEntry> {
    const path = this.alertLedgerPath()
    if (path === undefined) return { ...this.memoryLedger }
    try {
      const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
      return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, AlertEntry> : {}
    } catch {
      // No ledger yet, or a torn one: the next alert rewrites it.
      return {}
    }
  }

  /** Persist the alert ledger; without a home it lives in memory for this process. */
  private writeAlertLedger(ledger: Record<string, AlertEntry>): void {
    const path = this.alertLedgerPath()
    if (path === undefined) {
      this.memoryLedger = ledger
      return
    }
    try {
      writeFileSync(path, JSON.stringify(ledger), 'utf8')
    } catch (error) {
      this.ctx.logger.warn(`faberloom: writing the alert ledger failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /** Write the aggregate counters where the gateway's `/metrics` reads them. */
  private async publishMetrics(now: Date = new Date()): Promise<void> {
    const home = process.env['DSH_HOME']
    if (home === undefined || home.length === 0) return
    try {
      const snapshot = await this.health()
      mkdirSync(home, { recursive: true })
      writeFileSync(
        join(home, 'faberloom-metrics.json'),
        JSON.stringify({
          ownerId: snapshot.ownerId,
          totals: snapshot.totals,
          // Denominators of autonomy, not of the owner's experience: what the
          // dispatcher started on its own, what it left for a person, and what
          // failed. A person's own actions are counted elsewhere.
          denominators: {
            autonomyRuns: snapshot.totals.runs,
            awaitingPerson: snapshot.totals.needsReview,
            failed: snapshot.totals.failures,
            unknownResult: 0,
          },
          usage: this.usageState(now),
          updatedAt: new Date().toISOString(),
        }),
        'utf8',
      )
    } catch (error) {
      this.ctx.logger.warn(`faberloom: publishing metrics failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * The day's usage against the configured ceiling. `atLimit` is what the panel
   * and the gateway read to show that automation stopped by itself.
   * @param now - the instant the snapshot describes.
   * @returns the day key, executions started, the limit and whether it is spent.
   */
  usageState(now: Date = new Date()): { day: string; runs: number; maxRunsPerDay: number; atLimit: boolean } {
    const day = this.dayOf(now)
    const max = this.config.maxRunsPerDay ?? 0
    const { runs } = this.readDay(day)
    return { day, runs, maxRunsPerDay: max, atLimit: max > 0 && runs >= max }
  }
}

/** When one routine and cause was last mailed, and how many reviews were held back since. */
interface AlertEntry {
  readonly sentAt: number
  readonly held: number
}

/**
 * The cause of one review in the owner's words, with a stable code that groups
 * reviews of the same cause for the alert window.
 * @param reason - the engine's review reason.
 * @returns the grouping code and the sentence the alert shows.
 */
export function reviewCause(reason: string): { readonly code: string; readonly text: string } {
  if (/insufficient balance|"code":\s*(402|429)|RESOURCE_EXHAUSTED|\bQUOTA\b|exceeded your current quota/i.test(reason)) {
    return {
      code: 'quota',
      text: 'el proveedor del modelo rechazó la llamada por saldo o cuota agotada. Recarga el saldo o cambia el proveedor del agente.',
    }
  }
  if (/agent\s+\S+\s+not found/i.test(reason)) {
    return { code: 'agent', text: 'el agente asignado a este paso ya no existe en este equipo. Revisa el agente de la rutina.' }
  }
  if (/routine\s+\S+\s+version\s+\d+\s+not found/i.test(reason)) {
    return { code: 'version', text: 'la versión de la rutina con la que empezó la ejecución ya no existe. Vuelve a iniciarla.' }
  }
  if (reason.startsWith('NOT_AUTHORIZED')) {
    return { code: 'grant', text: 'falta un permiso para ejecutar un efecto (correo, MWT u otro). Concédelo en Conexiones.' }
  }
  if (reason === 'WAIT_TIMEOUT') return { code: 'wait', text: 'una espera venció sin respuesta.' }
  if (reason === 'RECONCILE_REQUIRED' || reason === 'EFFECT_UNCERTAIN') {
    return { code: 'effect', text: 'no se pudo confirmar si un efecto se aplicó; hay que reconciliarlo a mano.' }
  }
  return { code: 'other', text: 'un paso no se completó. El detalle técnico está abajo.' }
}

/** Project one routine's executions into its liveness row. */
function healthOf(routine: FaberLoomRoutine, executions: readonly Execution[]): RoutineHealth {
  const sorted = [...executions].sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
  const last = sorted.at(-1)
  const deadlines = executions
    .map(execution => execution.deadlineAt)
    .filter((deadline): deadline is string => deadline !== null)
    .sort()
  return {
    routineId: String(routine.id),
    name: routine.name,
    status: routine.status,
    lastStatus: last?.status ?? null,
    lastAt: last?.updatedAt ?? null,
    runs: executions.length,
    failures: executions.filter(execution => execution.status === 'failed').length,
    needsReview: executions.filter(execution => execution.status === 'needs_review').length,
    waiting: executions.filter(execution => execution.status === 'waiting').length,
    retries: executions.reduce((total, execution) => total + retriesOf(execution), 0),
    deadlineAt: deadlines[0] ?? null,
  }
}

/** Build the empty report a skipped pass returns. */
function report(skipped: string): DispatchReport {
  return { skipped, started: [], advanced: [], reconciled: [], expired: [], expiredRuns: [] }
}

/** One trigger's occurrence for a pass: a key to start under, or the bad match text. */
type Occurrence = { readonly key: string } | { readonly invalid: string }

/**
 * Build the occurrence for one trigger at `now`, or null when the trigger is not
 * one this dispatcher schedules.
 *
 * A `date` trigger keys on the instant it named; a `recurrence` trigger keys on
 * the slot the instant falls in (`every:`/`m|h|d`) or on the local wall-clock
 * minute a cron expression matches. The local day and hour window, the allowed
 * weekdays, and the business-day skip filter a recurrence before its slot is
 * used. All three make a repeated pass a dedupe hit rather than a second run. An
 * unparseable interval, cron, or timezone is a misconfiguration the caller
 * reports; the dispatcher never guesses a cadence.
 * @param trigger - the declared trigger.
 * @param routineId - the routine the trigger belongs to.
 * @param now - the instant the pass considers current.
 * @returns the occurrence key, the bad match text, or null when not due.
 */
function occurrenceKey(trigger: RoutineTrigger, routineId: FaberLoomRoutineId, now: Date): Occurrence | null {
  if (trigger.kind === 'date') {
    const at = Date.parse(trigger.match ?? '')
    if (Number.isNaN(at) || now.getTime() < at) return null
    return { key: `date:${String(routineId)}:${new Date(at).toISOString()}` }
  }
  if (trigger.kind !== 'recurrence') return null
  if (!validTimezone(trigger.timezone)) return { invalid: `timezone:${trigger.timezone ?? ''}` }
  const local = localParts(now, trigger.timezone)
  const cron = parseCron(trigger.match)
  if (cron !== null) {
    if (!inWindow(trigger, local) || !cronMatches(cron, local)) return null
    return { key: `cron:${String(routineId)}:${localMinuteKey(local)}` }
  }
  const interval = parseInterval(trigger.match)
  if (interval === null) return { invalid: trigger.match ?? '' }
  if (!inWindow(trigger, local)) return null
  return { key: `recurrence:${String(routineId)}:${String(Math.floor(now.getTime() / interval))}` }
}

/** Re-exported so a consumer can type a custom scheduler without the engine's types. */
export default FaberLoomExecutions
