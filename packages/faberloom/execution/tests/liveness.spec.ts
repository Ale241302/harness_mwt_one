import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess from '../../access/src/index.ts'
import FaberLoomRoutines from '../../routines/src/index.ts'
import FaberLoomExecutions, { reviewCause } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'

/** Boot routines + the dispatcher with a fake board and mail transport. */
async function harness(board: Record<string, unknown> = {}) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess)
  await ctx.plugin(FaberLoomRoutines)
  const createBoard = vi.fn(async () => ({ id: 'b1' }))
  const publish = vi.fn(async (input: { ownerId: string; kind: string; title: string; body: string }) => ({ id: 'n1', ...input }))
  ctx.provide('faberloomBoard', { create: createBoard, ...board } as never)
  ctx.provide('faberloomNotices', { publish } as never)
  await ctx.plugin(FaberLoomExecutions, { ownerId: OWNER, enabled: false, intervalMs: 60_000 })
  return { ctx, routines: ctx.faberloomRoutines, dispatcher: ctx.faberloomExecutions, createBoard, publish }
}

describe('FaberLoomExecutions owner notices', () => {
  it('publishes one notice per routine and cause per window, by name, and counts what it held back', async () => {
    const home = mkdtempSync(join(tmpdir(), 'faberloom-alerts-'))
    vi.stubEnv('DSH_HOME', home)
    try {
      const { routines, dispatcher, publish } = await harness()
      const routine = await routines.createRoutine(OWNER, {
        name: 'Vigía de correo',
        definition: {
          intent: 'leer correo', triggers: [{ kind: 'manual' }],
          steps: [{ id: 'marluvas-triar', instruction: 'tria', handler: 'agent' }],
          expectedResult: 'leído', permissions: [], failurePolicy: 'review',
        },
      })
      const review = (at: string, reason: string) => ({
        executionId: `e-${at}`, routineId: String(routine.id), ownerId: OWNER, stepId: 'marluvas-triar', reason, attempts: 1, at,
      })
      const quota = 'faberloom: el paso no completó (error): Insufficient Balance (provider "deepseek-official")'
      await dispatcher['onReview'](review('2026-10-27T10:00:00.000Z', quota))
      await dispatcher['onReview'](review('2026-10-27T10:05:00.000Z', quota))
      await dispatcher['onReview'](review('2026-10-27T10:06:00.000Z', quota))
      expect(publish).toHaveBeenCalledTimes(1)
      const first = publish.mock.calls[0]?.[0]
      expect(first?.ownerId).toBe(OWNER)
      expect(first?.kind).toBe('routine-review')
      expect(first?.title).toBe('Rutina "Vigía de correo" necesita revisión')
      expect(first?.body).toContain('Paso: marluvas-triar')
      expect(first?.body).toContain('saldo o cuota agotada')
      expect(first?.body).not.toContain('e-2026')

      // Another cause of the same routine is its own alert.
      await dispatcher['onReview'](review('2026-10-27T10:07:00.000Z', 'faberloom: agent 7945b799 not found'))
      expect(publish).toHaveBeenCalledTimes(2)

      // After the window, the next alert names how many were held back.
      await dispatcher['onReview'](review('2026-10-27T17:00:00.000Z', quota))
      expect(publish).toHaveBeenCalledTimes(3)
      expect(publish.mock.calls[2]?.[0].body).toContain('Además hubo 2 ejecución(es) con la misma causa')

      // A removed routine keeps its id in the alert.
      await dispatcher['onReview']({ ...review('2026-10-27T18:00:00.000Z', 'WAIT_TIMEOUT'), routineId: 'ya-no-existe' })
      expect(publish.mock.calls[3]?.[0].title).toBe('Rutina "ya-no-existe" necesita revisión')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('reads every engine reason as a cause in the owner words', () => {
    expect(reviewCause('Insufficient Balance').code).toBe('quota')
    expect(reviewCause('{"error":{"code": 429}}').code).toBe('quota')
    expect(reviewCause('faberloom: agent 7945 not found').code).toBe('agent')
    expect(reviewCause('faberloom: routine 5117 version 118 not found').code).toBe('version')
    expect(reviewCause('NOT_AUTHORIZED:NO_GRANT').code).toBe('grant')
    expect(reviewCause('WAIT_TIMEOUT').code).toBe('wait')
    expect(reviewCause('RECONCILE_REQUIRED').code).toBe('effect')
    expect(reviewCause('EFFECT_UNCERTAIN').code).toBe('effect')
    expect(reviewCause('explota').code).toBe('other')
  })
})

describe('FaberLoomExecutions liveness', () => {
  it('F8 — a failure retries, then dead-letters to the board with an owner notice', async () => {
    const { routines, dispatcher, createBoard, publish } = await harness()
    let calls = 0
    routines.registerHandler('boom', () => { calls += 1; throw new Error('explota') })
    const routine = await routines.createRoutine(OWNER, {
      name: 'anti-spam roto',
      definition: {
        intent: 'clasificar correo',
        triggers: [{ kind: 'manual' }],
        steps: [{ id: 's1', instruction: 'clasifica', handler: 'boom', maxAttempts: 3 }],
        expectedResult: 'correo clasificado',
        permissions: [],
        failurePolicy: 'continue',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'k', channel: 'ui' })

    expect(calls).toBe(3)
    expect(started.execution.status).toBe('needs_review')
    expect(started.execution.steps['s1']?.attempts).toBe(3)
    expect(started.execution.steps['s1']?.reason).toBe('explota')

    await vi.waitFor(() => { expect(createBoard).toHaveBeenCalledTimes(1) })
    await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(1) })
    expect(createBoard).toHaveBeenCalledWith(OWNER, expect.objectContaining({
      title: 'Dead letter: s1',
      summary: 'explota',
      routineId: String(routine.id),
      executionId: started.execution.id,
    }))
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ ownerId: OWNER, kind: 'routine-review' }))

    const health = await dispatcher.health()
    expect(health.totals).toMatchObject({ runs: 1, needsReview: 1, retries: 2, deadLettered: 1, alerts: 1, failures: 0 })
    expect(health.routines[0]).toMatchObject({ routineId: String(routine.id), name: 'anti-spam roto', lastStatus: 'needs_review', failures: 0 })
  })

  it('F8 — a second failure of the same step does not pile a second dead letter', async () => {
    const list = vi.fn(async () => [{
      id: 'item-1',
      title: 'Dead letter: s1',
      routineId: 'routine-x',
      evidence: ['routine:x', 'step:s1'],
      state: 'PENDIENTE_CRITERIO',
    }])
    const { routines, createBoard } = await harness({ list })
    routines.registerHandler('boom', () => { throw new Error('explota') })
    const routine = await routines.createRoutine(OWNER, {
      name: 'anti-spam roto',
      definition: {
        intent: 'clasificar correo',
        triggers: [{ kind: 'manual' }],
        steps: [{ id: 's1', instruction: 'clasifica', handler: 'boom', maxAttempts: 1 }],
        expectedResult: 'correo clasificado',
        permissions: [],
        failurePolicy: 'continue',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    // The stubbed list reports the routine the engine will name, so the open row
    // is the one this step already produced.
    list.mockImplementation(async () => [{
      id: 'item-1',
      title: 'Dead letter: s1',
      routineId: String(routine.id),
      evidence: ['routine:x', 'step:s1'],
      state: 'PENDIENTE_CRITERIO',
    }])

    await routines.startExecution({ routineId: routine.id, idempotencyKey: 'k1', channel: 'ui' })
    await vi.waitFor(() => { expect(list).toHaveBeenCalled() })
    expect(createBoard).toHaveBeenCalledTimes(0)
  })

  it('F8 — a pass publishes the workflow metrics file for the gateway', async () => {
    const home = mkdtempSync(join(tmpdir(), 'faberloom-metrics-'))
    const previous = process.env['DSH_HOME']
    process.env['DSH_HOME'] = home
    try {
      const { dispatcher } = await harness()
      await dispatcher.runOnce(new Date('2026-09-18T10:00:00.000Z'))
      const raw = readFileSync(join(home, 'faberloom-metrics.json'), 'utf8')
      const metrics = JSON.parse(raw) as { ownerId: string; totals: { runs: number; alerts: number }; updatedAt: string }
      expect(metrics.ownerId).toBe(OWNER)
      expect(metrics.totals).toMatchObject({ runs: 0, alerts: 0 })
      expect(typeof metrics.updatedAt).toBe('string')
    } finally {
      if (previous === undefined) delete process.env['DSH_HOME']
      else process.env['DSH_HOME'] = previous
    }
  })

  it('F8 — a wait that expires is dead-lettered and reported too', async () => {
    const { routines, dispatcher, createBoard, publish } = await harness()
    routines.registerHandler('step', () => 'ok')
    const routine = await routines.createRoutine(OWNER, {
      name: 'espera',
      definition: {
        intent: 'pedir confirmación',
        triggers: [{ kind: 'manual' }],
        steps: [{ id: 's1', instruction: 'pide', handler: 'step', waitFor: 'responde' }],
        expectedResult: '',
        permissions: [],
        failurePolicy: 'continue',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'w', channel: 'ui' })
    await routines.expireWaits(new Date(Date.parse(String(started.execution.deadlineAt)) + 1))
    await vi.waitFor(() => { expect(createBoard).toHaveBeenCalledTimes(1) })
    await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(1) })
    expect((await dispatcher.health()).totals.needsReview).toBe(1)
  })

  it('F8 — a step with no retries budget fails on the first error', async () => {
    const { routines, dispatcher } = await harness()
    let calls = 0
    routines.registerHandler('once', () => { calls += 1; throw new Error('una vez') })
    const routine = await routines.createRoutine(OWNER, {
      name: 'sin reintentos',
      definition: {
        intent: 'x',
        triggers: [{ kind: 'manual' }],
        steps: [{ id: 's1', instruction: 'x', handler: 'once' }],
        expectedResult: '',
        permissions: [],
        failurePolicy: 'continue',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'o', channel: 'ui' })
    expect(calls).toBe(1)
    expect(started.execution.steps['s1']?.attempts).toBe(1)
    expect((await dispatcher.health()).totals.retries).toBe(0)
  })

  it('F8 — a board or notice failure is warned, not thrown, and never loses the case', async () => {
    const { routines, dispatcher, createBoard, publish } = await harness()
    createBoard.mockRejectedValueOnce(new Error('board down'))
    publish.mockRejectedValueOnce(new Error('storage down'))
    routines.registerHandler('boom', () => { throw new Error('explota') })
    const routine = await routines.createRoutine(OWNER, {
      name: 'sin salida',
      definition: {
        intent: 'x',
        triggers: [{ kind: 'manual' }],
        steps: [{ id: 's1', instruction: 'x', handler: 'boom' }],
        expectedResult: '',
        permissions: [],
        failurePolicy: 'continue',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'd', channel: 'ui' })
    expect(started.execution.status).toBe('needs_review')
    await vi.waitFor(() => { expect(createBoard).toHaveBeenCalledTimes(1) })
    await vi.waitFor(() => { expect(publish).toHaveBeenCalledTimes(1) })
    // The case is still in review; only the counters stay at zero.
    expect(await dispatcher.health()).toMatchObject({
      totals: { needsReview: 1, deadLettered: 0, alerts: 0 },
    })
  })

  it('F8 — health reports a routine that never ran', async () => {
    const { routines, dispatcher } = await harness()
    await routines.createRoutine(OWNER, {
      name: 'nunca',
      definition: { intent: '', triggers: [], steps: [], expectedResult: '', permissions: [], failurePolicy: 'stop' },
    })
    const health = await dispatcher.health()
    expect(health.routines[0]).toMatchObject({ name: 'nunca', lastStatus: null, lastAt: null, runs: 0, retries: 0, deadlineAt: null })
  })

  it('F8 — a shadow run never moves the health counter', async () => {
    const { ctx, routines, dispatcher } = await harness()
    routines.registerHandler('step', () => 'ok')
    const routine = await routines.createRoutine(OWNER, {
      name: 'sombra',
      definition: { intent: '', triggers: [{ kind: 'manual' }], steps: [{ id: 's1', instruction: 'x', handler: 'step', effect: true }], expectedResult: '', permissions: [], failurePolicy: 'stop' },
    })
    await routines.activateRoutine(OWNER, routine.id)
    await routines.startExecution({ routineId: routine.id, idempotencyKey: 'shadow-1', channel: 'manual', shadow: true })

    expect((await dispatcher.health()).routines[0]?.runs).toBe(0)

    await ctx.faberloomAccess.grant(OWNER, { action: 'mwt', context: String(routine.id) })
    await routines.startExecution({ routineId: routine.id, idempotencyKey: 'real-1', channel: 'manual' })
    expect((await dispatcher.health()).routines[0]?.runs).toBe(1)
  })

  it('F8 — a metrics write failure is warned, not thrown', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'faberloom-metrics-bad-'))
    const blocker = join(dir, 'blocker')
    writeFileSync(blocker, 'x')
    const previous = process.env['DSH_HOME']
    process.env['DSH_HOME'] = join(blocker, 'home')
    try {
      const { dispatcher } = await harness()
      await expect(dispatcher.runOnce(new Date('2026-09-18T10:00:00.000Z'))).resolves.toBeDefined()
    } finally {
      if (previous === undefined) delete process.env['DSH_HOME']
      else process.env['DSH_HOME'] = previous
    }
  })
})
