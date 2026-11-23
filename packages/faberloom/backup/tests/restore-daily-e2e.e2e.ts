// O5-07C: the daily state comes back from a copy without reactivating memory,
// rules, or routines and without sending anything; the telemetry counts each
// execution once across a restore and a restart; and a configured daily ceiling
// stops the dispatcher with a persistent notice instead of pretending it ran.
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess from '../../access/src/index.ts'
import FaberLoomAssignment from '../../assignment/src/index.ts'
import FaberLoomBackup from '../../backup/src/index.ts'
import FaberLoomExecutions from '../../execution/src/index.ts'
import { inboundDomainSpec } from '../../inbound/src/spec.ts'
import FaberLoomMemory from '../../learning/src/index.ts'
import FaberLoomNotices from '../../notices/src/index.ts'
import FaberLoomRoutines from '../../routines/src/index.ts'
import type { RoutineDefinitionInput } from '../../routines/src/index.ts'

const OWNER = 'compras2@sondelsa.com'

interface Harness {
  readonly ctx: Context
  readonly facility: DomainFacility
  readonly pool: MemoryMediaPool
  readonly send: ReturnType<typeof vi.fn>
  readonly limits: { readonly maxRunsPerDay?: number; readonly maxCostPerDay?: number }
}

/** Boot the daily composition over one medium; a restart reuses the same pool. */
async function boot(pool = new MemoryMediaPool(), limits: Harness['limits'] = {}): Promise<Harness> {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess)
  await ctx.plugin(FaberLoomNotices)
  await ctx.plugin(FaberLoomRoutines)
  await ctx.plugin(FaberLoomMemory)
  await ctx.plugin(FaberLoomAssignment)
  await ctx.plugin(FaberLoomBackup)
  // The only trail a routine could leave if it ran: this handler stands in for a mail effect.
  const send = vi.fn(() => 'ok')
  ctx.faberloomRoutines.registerHandler('smtp', send)
  ctx.faberloomRoutines.registerHandler('step', () => 'ok')
  await ctx.plugin(FaberLoomExecutions, { ownerId: OWNER, enabled: false, intervalMs: 60_000, ...limits })
  await facility.open(inboundDomainSpec)
  return { ctx, facility, pool, send, limits }
}

/** A definition with one mail step, so a reactivated routine leaves a mark. */
const SENDER: RoutineDefinitionInput = {
  intent: 'responder al pedido',
  triggers: [{ kind: 'date', match: new Date(Date.now() - 60_000).toISOString() }],
  steps: [{ id: 's1', instruction: 'responde', handler: 'smtp' }],
  expectedResult: 'respuesta',
  permissions: [],
  failurePolicy: 'stop',
}

/** Delete every row of one table through the domain the services already opened. */
async function wipe(facility: DomainFacility, domain: string, table: string): Promise<void> {
  const handle = facility.get(domain)?.table(table)
  if (handle === undefined) return
  for (const [key] of [...handle.entries()]) await handle.delete(key)
}

describe('O5-07C daily restore', () => {
  it('restores the day without reactivating a routine, a rule, or a memory, and without sending', async () => {
    const { ctx, facility, pool, send } = await boot()
    const routines = ctx.faberloomRoutines
    const memory = ctx.faberloomMemory
    const assignment = ctx.faberloomAssignment
    const backup = ctx.faberloomBackup
    const dispatcher = ctx.faberloomExecutions

    const routine = await routines.createRoutine(OWNER, { name: 'Responde el pedido', definition: SENDER })
    await routines.activateRoutine(OWNER, routine.id)
    const first = await dispatcher.runOnce()
    expect(first.started).toHaveLength(1)
    await routines.tick({ events: [] })
    // The next pass records the run it started; the ceiling reads those rows.
    await dispatcher.runOnce()
    // One execution is parked on a wait at capture time, so the restore has to
    // detach it instead of resuming it.
    const waiting = await routines.createRoutine(OWNER, {
      name: 'Espera la confirmación',
      definition: {
        intent: 'esperar confirmación',
        triggers: [{ kind: 'manual' }],
        steps: [{ id: 'w1', instruction: 'pide la confirmación', handler: 'step', waitFor: 'confirmacion' }],
        expectedResult: 'confirmado',
        permissions: [],
        failurePolicy: 'review',
      },
    })
    await routines.activateRoutine(OWNER, waiting.id)
    const inFlight = await routines.startExecution({
      routineId: waiting.id,
      idempotencyKey: 'e2e:in-flight',
      channel: 'ui',
    })
    expect(inFlight.execution.status).toBe('waiting')

    const teaching = await memory.createTeaching(OWNER, {
      scope: 'global', text: 'Cotizar siempre en dólares.', source: 'capture:email', author: OWNER,
    })
    await memory.activateTeaching(OWNER, teaching.id, { approvedBy: OWNER, approvalRef: 'e2e:approval', proposalVersion: 1 })
    const rule = await assignment.createRule(OWNER, {
      criterion: { field: 'from', operator: 'equals', value: 'compras@sondelsa.com' },
      target: { spaceId: 'eguisa', agentId: null },
    })
    await facility.get('faberloom_inbound')?.table('cursors').put('imap-1', {
      ownerId: OWNER, connectionId: 'imap-1', lastUid: 42, uidValidity: 7, updatedAt: new Date().toISOString(),
    })
    await dispatcher.recordExperience(OWNER, { ref: 'q1', outcome: 'proposed', at: new Date().toISOString() })

    const manifest = await backup.createBackup(OWNER)
    const window = { from: '1970-01-01T00:00:00.000Z', until: '2999-01-01T00:00:00.000Z' }
    const runsOf = async (): Promise<readonly string[]> => (await dispatcher.usageEvents(OWNER, window))
      .filter(row => row.kind === 'run')
      .map(row => row.ref)
    expect(await runsOf()).toHaveLength(1)
    // The allowed run above already used its mail step; what matters is that the
    // restore adds no send.
    const sendsBeforeRestore = send.mock.calls.length

    // Lose the day: every product table is emptied before the restore.
    for (const [domain, tables] of Object.entries({ faberloom_routines: ['routines', 'executions', 'event_keys'], faberloom_memory: ['teachings', 'teaching_activations'], faberloom_assignment: ['rules'], faberloom_inbound: ['cursors'], faberloom_telemetry: ['events'] })) {
      for (const table of tables) await wipe(facility, domain, table)
    }
    expect(await routines.listExecutions()).toHaveLength(0)

    const restored = await backup.restoreBackup(OWNER, manifest.id, {})
    expect(restored.plan).toMatchObject({ degraded: true, mode: 'read-only-until-review' })
    expect(restored.plan.review).toEqual([
      'ROUTINES_PAUSED', 'EXECUTIONS_DETACHED', 'TEACHINGS_REQUIRE_APPROVAL', 'RULES_REQUIRE_APPROVAL', 'COPIES_NOT_REPLICATED',
    ])
    expect(restored.plan.counts).toMatchObject({ routinesPaused: 2, executionsDetached: 1, teachingsProposed: 1, rulesSuspended: 1 })

    // Nothing is effective again.
    expect((await routines.getRoutine(routine.id)).status).toBe('paused')
    expect(await memory.retrieve(OWNER, {})).toEqual([])
    const restoredRule = (await assignment.listRules(OWNER))[0]
    expect(restoredRule).toMatchObject({ id: rule.id })
    expect(restoredRule?.revokedAt).not.toBeNull()
    expect((await assignment.evaluate(OWNER, { from: 'compras@sondelsa.com' })).status).toBe('none')

    // A pass starts nothing and sends nothing.
    const afterRestore = await dispatcher.runOnce()
    expect(afterRestore.started).toEqual([])
    expect(send).toHaveBeenCalledTimes(sendsBeforeRestore)
    expect((await ctx.faberloomNotices.list(OWNER, { unreadOnly: true })).filter(notice => notice.kind === 'routine-review')).toEqual([])
    // The detached execution waits for a person instead of running again.
    expect((await routines.listExecutions()).filter(execution => execution.status === 'needs_review')).toHaveLength(1)

    // The cursor and one telemetry row per execution came back.
    expect(facility.get('faberloom_inbound')?.table('cursors').get('imap-1')).toMatchObject({ lastUid: 42, uidValidity: 7 })
    const after = await runsOf()
    expect(after).toHaveLength(2)
    expect(new Set(after).size).toBe(2)

    // Restoring the same copy again neither duplicates a row nor revives anything.
    await backup.restoreBackup(OWNER, manifest.id, {})
    expect(await runsOf()).toHaveLength(2)
    await ctx.fiber.dispose()

    // A restart over the same medium keeps one row per execution.
    const warm = await boot(pool)
    const warmRows = (await warm.ctx.faberloomExecutions.usageEvents(OWNER, window)).filter(row => row.kind === 'run')
    expect(warmRows).toHaveLength(2)
    expect(await warm.ctx.faberloomRoutines.listExecutions()).toHaveLength(2)
    const warmRoutines = await warm.ctx.faberloomRoutines.listRoutines(OWNER)
    expect(warmRoutines[0]?.status).toBe('paused')
    await warm.ctx.fiber.dispose()
  }, 60_000)
})

describe('O5-07C proposal, approval, and use', () => {
  it('moves a lesson from proposal to approval to use, and a revocation survives a restart', async () => {
    const { ctx, pool } = await boot()
    const memory = ctx.faberloomMemory

    const proposal = await memory.createTeaching(OWNER, {
      scope: 'global', text: 'Cerrar con «Quedo atento».', source: 'capture:email', author: OWNER,
    })
    // A proposal influences nothing.
    expect(await memory.retrieve(OWNER, {})).toEqual([])

    await memory.activateTeaching(OWNER, proposal.id, { approvedBy: OWNER, approvalRef: 'e2e:approval', proposalVersion: 1 })
    const used = await memory.retrieve(OWNER, {})
    expect(used.map(teaching => String(teaching.id))).toEqual([String(proposal.id)])

    await memory.revokeTeaching(OWNER, proposal.id)
    expect(await memory.retrieve(OWNER, {})).toEqual([])
    await ctx.fiber.dispose()

    const warm = await boot(pool)
    expect(await warm.ctx.faberloomMemory.retrieve(OWNER, {})).toEqual([])
    await warm.ctx.fiber.dispose()
  }, 60_000)
})

describe('O5-07C daily ceiling', () => {
  it('stops after the first run and leaves a persistent, actionable notice', async () => {
    const { ctx, send } = await boot(new MemoryMediaPool(), { maxRunsPerDay: 1 })
    const routines = ctx.faberloomRoutines
    const dispatcher = ctx.faberloomExecutions

    const routine = await routines.createRoutine(OWNER, { name: 'Responde el pedido', definition: SENDER })
    await routines.activateRoutine(OWNER, routine.id)

    const first = await dispatcher.runOnce()
    expect(first.started).toHaveLength(1)
    await routines.tick({ events: [] })

    const closed = await dispatcher.runOnce()
    expect(closed.skipped).toBe('limit:RUNS_PER_DAY')
    expect(closed.started).toEqual([])
    expect(await routines.listExecutions()).toHaveLength(1)
    // The routine that was stopped never reached its mail step: the one allowed
    // run sent once and the stopped pass added nothing.
    expect(send).toHaveBeenCalledTimes(1)

    const notices = await ctx.faberloomNotices.list(OWNER, { unreadOnly: true })
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({ kind: 'work-limit', title: 'La autonomía se detuvo por un límite diario' })
    expect(notices[0]?.body).toContain('No se inicia trabajo nuevo')
    expect(notices[0]?.body).toContain('Sube el límite')
    await ctx.fiber.dispose()
  }, 60_000)
})
