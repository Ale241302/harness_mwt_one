/**
 * W1.2: pause is a barrier, not a label. It stops admission, the next step, and
 * a waiting execution, and the state survives a restart. Resuming requires the
 * version, cause, correction, and exact authority.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess from '../../access/src/index.ts'
import FaberLoomRoutines from '../src/index.ts'
import type { RoutineDefinitionInput, RoutineStepInput } from '../src/index.ts'

const OWNER = 'compras2@sondelsa.com'

/** Boot storage, access, and routines over one pool. */
async function harness(pool = new MemoryMediaPool()) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess)
  await ctx.plugin(FaberLoomRoutines)
  return { routines: ctx.faberloomRoutines, pool }
}

/** Build a definition input from steps. */
function definition(steps: RoutineStepInput[]): RoutineDefinitionInput {
  return { intent: 'procesar pedido', triggers: [], steps, expectedResult: 'proforma', permissions: ['mwt'], failurePolicy: 'stop' }
}

describe('W1.2 pause barrier', () => {
  it('refuses admission while the routine is paused', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'ok')
    const routine = await routines.createRoutine(OWNER, { name: 'admision', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    await routines.pauseRoutine(OWNER, routine.id)
    await expect(routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-1', channel: 'manual' }))
      .rejects.toThrow('not active')
    expect(await routines.listExecutions({ routineId: routine.id })).toEqual([])
  })

  it('stops between steps when the pause happens during the previous step', async () => {
    const { routines } = await harness()
    let routineId = ''
    const routine = await routines.createRoutine(OWNER, {
      name: 'entre-pasos',
      definition: definition([
        { id: 's1', instruction: 'first', handler: 'first' },
        { id: 's2', instruction: 'second', handler: 'second', dependsOn: ['s1'] },
      ]),
    })
    routineId = routine.id
    routines.registerHandler('first', async () => {
      await routines.pauseRoutine(OWNER, routine.id)
      return 'one'
    })
    routines.registerHandler('second', () => 'two')
    await routines.activateRoutine(OWNER, routine.id)

    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-2', channel: 'manual' })
    const parked = await routines.getExecution(started.execution.id)
    expect(parked).toMatchObject({ status: 'waiting', reason: 'PAUSED', waitingFor: null })
    expect(parked.steps['s1']?.status).toBe('completed')
    expect(parked.steps['s2']?.status).toBe('pending')

    await expect(routines.resumeRoutine(OWNER, routine.id, { version: 1, cause: '', correction: 'retry', authority: OWNER }))
      .rejects.toThrow('RESUME_CAUSE_REQUIRED')
    await expect(routines.resumeRoutine(OWNER, routine.id, { version: 99, cause: 'paused', correction: 'retry', authority: OWNER }))
      .rejects.toThrow('RESUME_VERSION_MISMATCH')
    await expect(routines.resumeRoutine(OWNER, routine.id, { version: 1, cause: 'paused', correction: 'retry', authority: 'otro@test' }))
      .rejects.toThrow('RESUME_AUTHORITY_MISMATCH')

    const resumed = await routines.resumeRoutine(OWNER, routine.id, {
      version: 1, cause: 'the operator paused it mid-run', correction: 'the case is reviewed and may continue', authority: OWNER,
    })
    expect(resumed.status).toBe('active')
    const finished = await routines.getExecution(started.execution.id)
    expect(finished.status).toBe('completed')
    expect(finished.steps['s2']?.status).toBe('completed')
    expect(routineId).toBe(routine.id)
  })

  it('does not resume a waiting execution while the routine is paused', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'ok')
    const routine = await routines.createRoutine(OWNER, {
      name: 'espera',
      definition: definition([
        { id: 's1', instruction: 'send', handler: 'step' },
        { id: 's2', instruction: 'wait', handler: 'step', dependsOn: ['s1'], waitFor: 'reply' },
      ]),
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-3', channel: 'manual' })
    expect(started.execution.status).toBe('waiting')

    await routines.pauseRoutine(OWNER, routine.id)
    const ticked = await routines.tick({ events: [{ key: 'reply', type: 'email', subject: 'RE: OC' }] })
    expect(ticked.resumed).toEqual([])
    const stillWaiting = await routines.getExecution(started.execution.id)
    expect(stillWaiting.status).toBe('waiting')
    expect(stillWaiting.steps['s2']?.status).toBe('waiting')

    await routines.resumeRoutine(OWNER, routine.id, {
      version: 1, cause: 'paused while waiting', correction: 'the reply is expected now', authority: OWNER,
    })
    const after = await routines.tick({ events: [{ key: 'reply', type: 'email', subject: 'RE: OC' }] })
    expect(after.resumed).toEqual([started.execution.id])
    expect((await routines.getExecution(started.execution.id)).status).toBe('completed')
  })

  it('keeps the paused state across a restart', async () => {
    const first = await harness()
    first.routines.registerHandler('step', () => 'ok')
    const routine = await first.routines.createRoutine(OWNER, { name: 'reinicio', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }]) })
    await first.routines.activateRoutine(OWNER, routine.id)
    await first.routines.pauseRoutine(OWNER, routine.id)

    const reopened = await harness(first.pool)
    reopened.routines.registerHandler('step', () => 'ok')
    expect((await reopened.routines.getRoutine(routine.id)).status).toBe('paused')
    await expect(reopened.routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-4', channel: 'mcp' }))
      .rejects.toThrow('not active')
  })
})
