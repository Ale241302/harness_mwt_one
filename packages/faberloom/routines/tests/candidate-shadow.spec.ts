/**
 * W5.3: editing an active routine saves a draft instead of replacing the
 * running version; the draft can be simulated without effects, and a shadow
 * execution neither calls effect handlers nor counts as a run.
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

/** Boot the storage/domain composition plus the routines service over one pool. */
async function harness(pool = new MemoryMediaPool()) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess)
  await ctx.plugin(FaberLoomRoutines)
  return { ctx, routines: ctx.faberloomRoutines, pool }
}

/** Build a definition input from steps. */
function definition(steps: RoutineStepInput[]): RoutineDefinitionInput {
  return { intent: 'procesar pedido', triggers: [{ kind: 'manual' }], steps, expectedResult: 'proforma', permissions: ['mwt'], failurePolicy: 'stop' }
}

/** Count the rows the engine wrote to one durable table. */
function tableSize(pool: MemoryMediaPool, table: string): number {
  return pool.media.get('faberloom_routines')?.tables.get(table)?.size ?? 0
}

/** Create one routine and activate its first version. */
async function activeRoutine(routines: Context['faberloomRoutines'], steps: RoutineStepInput[]) {
  const routine = await routines.createRoutine(OWNER, { name: 'pedido', definition: definition(steps) })
  return routines.activateRoutine(OWNER, routine.id)
}

describe('W5.3 candidate drafts and shadow runs', () => {
  it('saves an edit of an active routine as a draft and keeps the running version', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'ok')
    const active = await activeRoutine(routines, [{ id: 's1', instruction: 'recibe el pedido', handler: 'step' }])

    const edited = await routines.updateRoutine(OWNER, active.id, {
      name: 'pedido con revisión',
      definition: definition([
        { id: 's1', instruction: 'recibe el pedido', handler: 'step' },
        { id: 's2', instruction: 'revisa el pedido', handler: 'step', dependsOn: ['s1'] },
      ]),
    })

    expect(edited).toMatchObject({ status: 'active', version: active.version, versions: [1] })
    expect(edited.definition).toEqual(active.definition)
    expect((await routines.getRoutineVersion(active.id, 1)).steps).toHaveLength(1)

    const draft = await routines.getRoutineDraft(active.id)
    expect(draft).toMatchObject({ name: 'pedido con revisión', baseVersion: 1 })
    expect(draft?.definition.steps.map(step => step.id)).toEqual(['s1', 's2'])
    expect(draft?.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(draft?.createdAt.length).toBeGreaterThan(0)
    expect(draft?.updatedAt.length).toBeGreaterThan(0)
  })

  it('changes the draft hash when the definition changes and keeps it when the definition repeats', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'ok')
    const active = await activeRoutine(routines, [{ id: 's1', instruction: 'recibe el pedido', handler: 'step' }])
    const edit = (instruction: string) => ({
      name: 'pedido',
      definition: definition([{ id: 's1', instruction, handler: 'step' }]),
    })

    await routines.updateRoutine(OWNER, active.id, edit('recibe el pedido'))
    const first = (await routines.getRoutineDraft(active.id))?.hash
    await routines.updateRoutine(OWNER, active.id, edit('recibe el pedido y lo revisa'))
    const second = (await routines.getRoutineDraft(active.id))?.hash
    await routines.updateRoutine(OWNER, active.id, edit('recibe el pedido'))
    const again = (await routines.getRoutineDraft(active.id))?.hash

    expect(first).toBeDefined()
    expect(second).not.toBe(first)
    expect(again).toBe(first)
  })

  it('simulates the draft without calling an effect handler and reports wouldEffect', async () => {
    const { routines, pool } = await harness()
    let calls = 0
    routines.registerHandler('dispatch', () => {
      calls += 1
      throw new Error('the effect handler must not run in a simulation')
    })
    const active = await activeRoutine(routines, [{ id: 's1', instruction: 'envía la proforma', handler: 'dispatch', effect: true }])
    await routines.updateRoutine(OWNER, active.id, {
      name: 'pedido',
      definition: definition([
        { id: 's1', instruction: 'envía la proforma', handler: 'dispatch', effect: true },
        { id: 's2', instruction: 'archiva el envío', handler: 'dispatch', dependsOn: ['s1'] },
      ]),
    })

    const report = await routines.testRoutineDraft(OWNER, active.id, [{ input: { oc: 'OC-1' } }])
    const draft = await routines.getRoutineDraft(active.id)

    expect(report.hash).toBe(draft?.hash)
    expect(report.cases).toHaveLength(1)
    expect(report.cases[0]?.proposed.steps).toContainEqual({ stepId: 's1', status: 'simulated', wouldEffect: true })
    expect(report.cases[0]?.proposed.steps).toContainEqual({ stepId: 's2', status: 'simulated', wouldEffect: false })
    expect(report.cases[0]?.actual).toBeNull()
    expect(calls).toBe(0)
    expect(tableSize(pool, 'effects')).toBe(0)
    expect(await routines.listExecutions({ routineId: active.id })).toEqual([])

    await routines.discardRoutineDraft(OWNER, active.id)
    await expect(routines.testRoutineDraft(OWNER, active.id, [{}])).rejects.toThrow('NO_ROUTINE_DRAFT')
  })

  it('runs a shadow execution without effect handlers, effect rows, or version counting', async () => {
    const { ctx, routines, pool } = await harness()
    let calls = 0
    let reads = 0
    routines.registerHandler('dispatch', () => { calls += 1; return 'enviado' })
    routines.registerHandler('mcp', () => { reads += 1; return 'leído' })
    const active = await activeRoutine(routines, [
      { id: 's1', instruction: 'envía la proforma', handler: 'dispatch', effect: true },
      { id: 's2', instruction: 'lee el expediente', handler: 'mcp', dependsOn: ['s1'] },
    ])

    const shadow = await routines.startExecution({ routineId: active.id, idempotencyKey: 'caso-sombra', channel: 'manual', shadow: true })

    expect(shadow.execution.shadow).toBe(true)
    expect(calls).toBe(0)
    // A misdeclared MCP step is not trusted in a shadow run either.
    expect(reads).toBe(0)
    expect(tableSize(pool, 'effects')).toBe(0)
    expect(shadow.execution.steps['s1']).toMatchObject({ status: 'simulated' })
    expect(await routines.countExecutionsAtVersion(active.id, 1)).toBe(0)
    expect(await routines.listExecutions({ routineId: active.id })).toHaveLength(1)
    expect((await routines.listExecutions({ routineId: active.id }))[0]?.shadow).toBe(true)

    // A shadow run never consumes the real idempotency key.
    await ctx.faberloomAccess.grant(OWNER, { action: 'mwt', context: String(active.id) })
    const real = await routines.startExecution({ routineId: active.id, idempotencyKey: 'caso-sombra', channel: 'manual' })
    expect(real.deduped).toBe(false)
    expect(real.execution.id).not.toBe(shadow.execution.id)
    expect(real.execution.shadow).toBe(false)
    expect(calls).toBe(1)
    expect(reads).toBe(1)
    expect(await routines.countExecutionsAtVersion(active.id, 1)).toBe(1)
  })

  it('activates the draft as the next version, clears it, and starts its count at zero', async () => {
    const { ctx, routines } = await harness()
    routines.registerHandler('step', () => 'ok')
    const active = await activeRoutine(routines, [{ id: 's1', instruction: 'recibe el pedido', handler: 'step' }])
    const grant = await ctx.faberloomAccess.grant(OWNER, { action: 'mwt', context: String(active.id) })
    await routines.updateRoutine(OWNER, active.id, {
      name: 'pedido con revisión',
      definition: definition([
        { id: 's1', instruction: 'recibe el pedido', handler: 'step' },
        { id: 's2', instruction: 'revisa el pedido', handler: 'step', dependsOn: ['s1'] },
      ]),
    })
    const draft = await routines.getRoutineDraft(active.id)

    const activated = await routines.activateRoutine(OWNER, active.id)
    expect(activated).toMatchObject({ status: 'active', name: 'pedido con revisión', version: 2, versions: [1, 2] })
    expect(activated.definition).toEqual(draft?.definition)
    expect(await routines.getRoutineDraft(active.id)).toBeUndefined()
    expect((await routines.getRoutineVersion(active.id, 2)).steps).toHaveLength(2)
    expect(await routines.countExecutionsAtVersion(active.id, 2)).toBe(0)
    // The candidate does not inherit the previous version's authorization.
    const live = await ctx.faberloomAccess.listGrants(OWNER, { activeOnly: true })
    expect(live.map(entry => entry.id)).not.toContain(grant.id)

    const started = await routines.startExecution({ routineId: active.id, idempotencyKey: 'caso-v2', channel: 'manual' })
    expect(started.execution.routineVersion).toBe(2)
    expect(await routines.countExecutionsAtVersion(active.id, 2)).toBe(1)
    expect(await routines.countExecutionsAtVersion(active.id, 1)).toBe(0)
  })

  it('discards the draft without touching the active version', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'ok')
    const active = await activeRoutine(routines, [{ id: 's1', instruction: 'recibe el pedido', handler: 'step' }])
    await routines.updateRoutine(OWNER, active.id, {
      name: 'pedido con revisión',
      definition: definition([{ id: 's1', instruction: 'otra cosa', handler: 'step' }]),
    })

    expect(await routines.discardRoutineDraft(OWNER, active.id)).toBe(true)
    expect(await routines.getRoutineDraft(active.id)).toBeUndefined()

    const kept = await routines.getRoutine(active.id)
    expect(kept).toMatchObject({ status: 'active', version: 1, versions: [1], name: 'pedido' })
    expect(kept.definition).toEqual(active.definition)
    expect(await routines.discardRoutineDraft(OWNER, active.id)).toBe(false)
  })
})
