import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomAccess from '../../access/src/index.ts'
import FaberLoomRoutines from '../src/index.ts'
import { routineVersionRecord } from '../src/spec.ts'
import type { ExecutionReview, RoutineDefinitionInput, RoutineStepInput, RoutineTriggerInput } from '../src/index.ts'

/** Boot the storage/domain composition plus the routines service over one pool. */
async function harness(pool = new MemoryMediaPool(), config: { readonly waitTimeoutMs?: number } = {}) {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(pool))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomAccess)
  await ctx.plugin(FaberLoomRoutines, config)
  return { ctx, routines: ctx.faberloomRoutines, pool }
}

/** Build a definition input from steps and optional triggers. */
function definition(steps: RoutineStepInput[], triggers: RoutineTriggerInput[] = []): RoutineDefinitionInput {
  return { intent: 'procesar pedido', triggers, steps, expectedResult: 'proforma', permissions: ['mwt'], failurePolicy: 'stop' }
}

const OWNER = 'compras2@sondelsa.com'

describe('FaberLoomRoutines', () => {
  it('F04 · creates and edits a routine, keeping identity, version, and history', async () => {
    const { routines } = await harness()
    routines.registerHandler('receive', () => 'ok')
    const routine = await routines.createRoutine(OWNER, { name: 'Pedido → proforma', definition: definition([{ id: 's1', instruction: 'recibir', handler: 'receive' }]) })
    expect(routine).toMatchObject({ ownerId: OWNER, status: 'draft', version: 1, versions: [1] })
    const edited = await routines.updateRoutine(OWNER, routine.id, { name: 'Pedido → proforma v2', definition: definition([{ id: 's1', instruction: 'recibir', handler: 'receive' }, { id: 's2', instruction: 'revisar', handler: 'receive', dependsOn: ['s1'] }]) })
    expect(edited.id).toBe(routine.id)
    expect(edited).toMatchObject({ version: 2, versions: [1, 2] })
    expect((await routines.getRoutineVersion(routine.id, 1)).steps).toHaveLength(1)
    expect((await routines.listRoutines(OWNER))).toHaveLength(1)
    await expect(routines.updateRoutine('otro', routine.id, { name: 'x', definition: definition([]) })).rejects.toThrow('only the owner')
    await expect(routines.getRoutineVersion(routine.id, 9)).rejects.toThrow('not found')
  })

  it('accepts the permission shapes a model sends: omitted, one string, or a repeated list', async () => {
    const { routines } = await harness()
    routines.registerHandler('receive', () => 'ok')
    const steps = [{ id: 's1', instruction: 'recibir', handler: 'receive' }]

    const omitted = await routines.createRoutine(OWNER, {
      name: 'sin permisos',
      definition: { intent: 'x', triggers: [], steps, expectedResult: 'x', failurePolicy: 'stop' } as unknown as RoutineDefinitionInput,
    })
    expect(omitted.definition.permissions).toEqual([])

    const single = await routines.createRoutine(OWNER, {
      name: 'un permiso',
      definition: { ...definition(steps), permissions: 'mwt' } as unknown as RoutineDefinitionInput,
    })
    expect(single.definition.permissions).toEqual(['mwt'])

    const repeated = await routines.createRoutine(OWNER, {
      name: 'permisos repetidos',
      definition: { ...definition(steps), permissions: ['mwt', ' mwt ', '', 'sicop'] },
    })
    expect(repeated.definition.permissions).toEqual(['mwt', 'sicop'])
  })

  it('normalizes the definition shape a model invents and still activates it', async () => {
    const { routines } = await harness()
    routines.registerHandler('agent', () => 'ok')
    const routine = await routines.createRoutine(OWNER, {
      name: 'forma del modelo',
      definition: {
        intent: 'saludar',
        triggers: [{ type: 'manual' }],
        steps: [{ id: 's1', title: 'hola', type: 'manual' }],
        expectedResult: 'saludo',
        failurePolicy: { onStepFailure: 'stop' },
      } as unknown as RoutineDefinitionInput,
    })
    expect(routine.definition.triggers[0]?.kind).toBe('manual')
    expect(routine.definition.steps[0]).toMatchObject({ id: 's1', instruction: 'hola', handler: 'agent' })
    expect(routine.definition.failurePolicy).toBe('stop')
    expect((await routines.activateRoutine(OWNER, routine.id)).status).toBe('active')
  })

  it('loads a legacy version row whose model-shaped definition used undefined fields', () => {
    const parsed = routineVersionRecord.parse({
      routineId: 'legacy',
      version: 1,
      createdAt: '2026-10-20T00:00:00.000Z',
      definition: {
        intent: 'saludar',
        triggers: [{ type: 'manual' }],
        steps: [{ id: 's1', title: 'hola', type: 'manual' }],
        expectedResult: 'saludo',
        failurePolicy: { onStepFailure: 'stop' },
      },
    })
    expect(parsed.definition.triggers[0]?.kind).toBe('manual')
    expect(parsed.definition.steps[0]).toMatchObject({ instruction: 'hola', handler: 'agent' })
    expect(parsed.definition.failurePolicy).toBe('stop')
    expect(parsed.definition.permissions).toEqual([])
  })

  it('sets a routine private and keeps it to its owner', async () => {
    const { routines } = await harness()
    const routine = await routines.createRoutine(OWNER, { name: 'privada', definition: definition([]) })
    expect(routine.visibility).toBe('shared')

    expect((await routines.setRoutineVisibility(OWNER, routine.id, 'private')).visibility).toBe('private')
    expect((await routines.listRoutines(OWNER))[0]?.visibility).toBe('private')
    await expect(routines.setRoutineVisibility('otro', routine.id, 'shared')).rejects.toThrow('only the owner')
    await expect(routines.setRoutineVisibility(OWNER, 'missing' as never, 'private')).rejects.toThrow('not found')
    expect((await routines.setRoutineVisibility(OWNER, routine.id, 'shared')).visibility).toBe('shared')
  })

  it('scopes a routine to a Space and can move it back to personal', async () => {
    const { routines } = await harness()
    const scoped = await routines.createRoutine(OWNER, { name: 'en space', definition: definition([]), spaceId: 'sp-1' })
    expect(scoped.spaceId).toBe('sp-1')
    expect((await routines.listRoutines(OWNER)).find(entry => entry.id === scoped.id)?.spaceId).toBe('sp-1')

    const personal = await routines.createRoutine(OWNER, { name: 'personal', definition: definition([]) })
    expect(personal.spaceId).toBeNull()

    expect((await routines.updateRoutine(OWNER, scoped.id, { name: 'en space', definition: definition([]), spaceId: null })).spaceId).toBeNull()
    // Omitting spaceId keeps the current one.
    expect((await routines.updateRoutine(OWNER, scoped.id, { name: 'en space', definition: definition([]) })).spaceId).toBeNull()
  })

  it('F06 · refuses activation when a handler, dependency, or acyclic order is missing', async () => {
    const { routines } = await harness()
    const missingHandler = await routines.createRoutine(OWNER, { name: 'mh', definition: definition([{ id: 's1', instruction: 'x', handler: 'ghost' }]) })
    await expect(routines.activateRoutine(OWNER, missingHandler.id)).rejects.toThrow('MISSING_HANDLER:s1:ghost')

    routines.registerHandler('h', () => 'ok')
    const missingDep = await routines.createRoutine(OWNER, { name: 'md', definition: definition([{ id: 's1', instruction: 'x', handler: 'h', dependsOn: ['nope'] }]) })
    await expect(routines.activateRoutine(OWNER, missingDep.id)).rejects.toThrow('MISSING_DEPENDENCY:s1:nope')

    const cycle = await routines.createRoutine(OWNER, { name: 'cy', definition: definition([{ id: 'a', instruction: 'x', handler: 'h', dependsOn: ['b'] }, { id: 'b', instruction: 'y', handler: 'h', dependsOn: ['a'] }]) })
    await expect(routines.activateRoutine(OWNER, cycle.id)).rejects.toThrow('CYCLE:')

    const ok = await routines.createRoutine(OWNER, { name: 'ok', definition: definition([{ id: 's1', instruction: 'x', handler: 'h' }]) })
    expect((await routines.activateRoutine(OWNER, ok.id)).status).toBe('active')
    await expect(routines.pauseRoutine('otro', ok.id)).rejects.toThrow('only the owner')
    expect((await routines.pauseRoutine(OWNER, ok.id)).status).toBe('paused')
    await expect(routines.activateRoutine('otro', ok.id)).rejects.toThrow('only the owner')
  })

  it('F05 · an execution keeps its starting version when the routine is edited', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'r', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }, { id: 's2', instruction: 'wait', handler: 'step', dependsOn: ['s1'], waitFor: 'reply' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-5', channel: 'manual' })
    expect(started.execution).toMatchObject({ routineVersion: 1, status: 'waiting' })

    await routines.updateRoutine(OWNER, routine.id, { name: 'r2', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }, { id: 's2', instruction: 'wait', handler: 'step', dependsOn: ['s1'], waitFor: 'reply' }, { id: 's3', instruction: 'extra', handler: 'step', dependsOn: ['s2'] }]) })
    // Editing an active routine holds the change as a draft; activating it
    // creates the next version without touching the run that started on v1.
    expect((await routines.getRoutine(routine.id)).version).toBe(1)
    await routines.activateRoutine(OWNER, routine.id)
    expect((await routines.getRoutine(routine.id)).version).toBe(2)
    expect((await routines.getExecution(started.execution.id)).routineVersion).toBe(1)

    const plan = await routines.previewMigration(started.execution.id, 2)
    expect(plan).toMatchObject({ fromVersion: 1, toVersion: 2, preserved: ['s1'], added: ['s3'] })
    const migrated = await routines.migrate(started.execution.id, 2)
    expect(migrated.routineVersion).toBe(2)
    expect((await routines.countExecutionsAtVersion(routine.id, 2))).toBe(1)
  })

  it('F07 · the same case through two channels dedupes to one execution with both evidences', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'pedido', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }], [{ kind: 'email' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const first = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-77', channel: 'email' })
    const second = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-77', channel: 'mcp' })
    expect(first.deduped).toBe(false)
    expect(second.deduped).toBe(true)
    expect(second.execution.id).toBe(first.execution.id)
    expect(second.execution.evidence.map(entry => entry.channel)).toEqual(['email', 'mcp'])
    expect(await routines.listExecutions({ routineId: routine.id })).toHaveLength(1)
  })

  it('F10 · persistent state survives a restart and the dispatcher resumes the wait', async () => {
    const { routines, pool } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'seguimiento', definition: definition([{ id: 's1', instruction: 'send', handler: 'step' }, { id: 's2', instruction: 'wait', handler: 'step', dependsOn: ['s1'], waitFor: 'reply' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-10', channel: 'manual' })
    expect(started.execution.status).toBe('waiting')

    const reopened = await harness(pool)
    // Handlers are process-local: a restarted composition re-registers them.
    reopened.routines.registerHandler('step', () => 'done')
    expect((await reopened.routines.getExecution(started.execution.id)).status).toBe('waiting')
    const noMatch = await reopened.routines.tick({ events: [{ key: 'other', type: 'email' }] })
    expect(noMatch.resumed).toEqual([])
    const ticked = await reopened.routines.tick({ events: [{ key: 'reply', type: 'email', subject: 'RE: OC' }] })
    expect(ticked.resumed).toEqual([started.execution.id])
    expect((await reopened.routines.getExecution(started.execution.id)).status).toBe('completed')
  })

  it('F09 · a changed value on resume stops for review instead of applying the effect', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'precio', definition: definition([{ id: 's1', instruction: 'cotizar', handler: 'step', waitFor: 'reply', revalidateKey: 'price', revalidateExpect: '10' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-9', channel: 'manual' })
    expect(started.execution.status).toBe('waiting')
    await routines.tick({ events: [{ key: 'reply', type: 'email', data: { price: '12' } }] })
    const after = await routines.getExecution(started.execution.id)
    expect(after).toMatchObject({ status: 'needs_review', reason: 'REVALIDATION_CHANGED' })
  })

  it('F11/F12 · an uncertain effect reconciles for review and can be cancelled', async () => {
    const { ctx, routines } = await harness()
    routines.registerHandler('boom', () => { throw new Error('network down') })
    const routine = await routines.createRoutine(OWNER, { name: 'efecto', definition: definition([{ id: 's1', instruction: 'publicar', handler: 'boom', effect: true }]) })
    await routines.activateRoutine(OWNER, routine.id)
    await ctx.faberloomAccess.grant(OWNER, { action: 'mwt', context: String(routine.id) })
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-11', channel: 'manual' })
    expect(started.execution).toMatchObject({ status: 'needs_review', reason: 'EFFECT_UNCERTAIN' })
    expect((await routines.reconcile(started.execution.id)).reason).toBe('RECONCILE_REQUIRED')
    expect(await routines.cancelEffect(started.execution.id, 's1')).toBe(true)
    expect(await routines.cancelEffect(started.execution.id, 's1')).toBe(false)
  })

  it('runs a failing step without an effect as a failed execution', async () => {
    const { routines } = await harness()
    routines.registerHandler('boom', () => { throw new Error('nope') })
    const routine = await routines.createRoutine(OWNER, { name: 'fail', definition: definition([{ id: 's1', instruction: 'x', handler: 'boom' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'oc-f', channel: 'manual' })
    expect(started.execution.status).toBe('failed')
    expect((await routines.reconcile(started.execution.id)).status).toBe('failed')
  })

  it('ingests events through per-user sources with a token', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'correo', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }], [{ kind: 'email', match: 'orden de compra' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const source = await routines.registerSource(OWNER, 'email', 'buzon ventas')
    expect(source.token).toMatch(/[A-Za-z0-9_-]{20,}/)
    expect((await routines.listSources(OWNER)).map(entry => entry.id)).toEqual([source.id])

    const ignored = await routines.ingest(OWNER, { key: 'm1', type: 'email', subject: 'otra cosa' })
    expect(ignored).toEqual([])
    const started = await routines.ingestForToken(source.token, { key: 'm2', type: 'email', subject: 'Orden de Compra 123' })
    expect(started).toHaveLength(1)
    expect(started[0]?.deduped).toBe(false)
    const deduped = await routines.ingestForToken(source.token, { key: 'm2', type: 'email', subject: 'Orden de Compra 123' })
    expect(deduped[0]?.deduped).toBe(true)
    await expect(routines.ingestForToken('bad-token', { key: 'm3', type: 'email' })).rejects.toThrow('unknown source token')
    expect(await routines.removeSource('otro', source.id)).toBe(false)
    expect(await routines.removeSource(OWNER, source.id)).toBe(true)
  })

  it('answers whether an event key was already ingested, without side effects', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'correo', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }], [{ kind: 'email' }]) })
    await routines.activateRoutine(OWNER, routine.id)

    expect(await routines.hasEvent(OWNER, 'mail:msg:<m1@x>')).toBe(false)
    const [started] = await routines.ingest(OWNER, { key: 'mail:msg:<m1@x>', type: 'email' })
    expect(started?.deduped).toBe(false)
    expect(await routines.hasEvent(OWNER, 'mail:msg:<m1@x>')).toBe(true)
    // Another owner never sees this owner's events, and a check starts nothing.
    expect(await routines.hasEvent('otro', 'mail:msg:<m1@x>')).toBe(false)
    expect(await routines.listExecutions({ routineId: routine.id })).toHaveLength(1)
  })

  it('leaves a cloud-ready routine to the VPS when asked, still starting one that needs the PC', async () => {
    const { routines } = await harness()
    routines.registerHandler('agent', () => 'done')
    const cloud = await routines.createRoutine(OWNER, {
      name: 'nube', definition: definition([{ id: 's1', instruction: 'clasifica el correo', handler: 'agent' }], [{ kind: 'email' }]),
    })
    const local = await routines.createRoutine(OWNER, {
      name: 'pc',
      definition: definition([{ id: 's1', instruction: 'actualiza el archivo C:\\datos\\pedidos.xlsx', handler: 'agent' }], [{ kind: 'email' }]),
    })
    await routines.activateRoutine(OWNER, cloud.id)
    await routines.activateRoutine(OWNER, local.id)
    const started = await routines.ingest(OWNER, { key: 'm-pc', type: 'email', subject: 'hola' }, { skipCloudReady: true })
    expect(started.map(result => result.execution.routineId)).toEqual([local.id])
    const both = await routines.ingest(OWNER, { key: 'm-both', type: 'email', subject: 'hola' })
    expect(both).toHaveLength(2)
  })

  it('F06 — removes a routine and its versions while its executions stay as history', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'borrar', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }]) })
    await routines.updateRoutine(OWNER, routine.id, { name: 'borrar v2', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'caso', channel: 'manual' })

    await expect(routines.removeRoutine('otro', routine.id)).rejects.toThrow('only the owner')
    expect(await routines.removeRoutine(OWNER, routine.id)).toBe(true)
    expect(await routines.listRoutines(OWNER)).toEqual([])
    await expect(routines.getRoutine(routine.id)).rejects.toThrow('not found')
    await expect(routines.getRoutineVersion(routine.id, 1)).rejects.toThrow('not found')

    expect(await routines.getExecution(started.execution.id)).toMatchObject({ status: 'completed' })
    expect(await routines.removeRoutine(OWNER, routine.id)).toBe(false)
  })

  it('F11 — a wait carries a deadline, and a wait nobody answers needs review', async () => {
    const { routines } = await harness(new MemoryMediaPool(), { waitTimeoutMs: 60_000 })
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, {
      name: 'espera con plazo',
      definition: definition([
        { id: 's1', instruction: 'pide la confirmacion', handler: 'step', waitFor: 'confirmacion' },
      ]),
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'caso-plazo', channel: 'manual' })
    const parked = started.execution
    expect(parked).toMatchObject({ status: 'waiting', waitingFor: 'confirmacion' })
    expect(parked.deadlineAt).not.toBeNull()
    expect(Date.parse(String(parked.deadlineAt)) - Date.parse(parked.updatedAt)).toBe(60_000)

    const early = await routines.expireWaits(new Date(Date.parse(String(parked.deadlineAt)) - 1))
    expect(early).toEqual([])
    expect((await routines.getExecution(parked.id)).status).toBe('waiting')

    const late = await routines.expireWaits(new Date(Date.parse(String(parked.deadlineAt)) + 1))
    expect(late).toEqual([parked.id])
    const expired = await routines.getExecution(parked.id)
    expect(expired).toMatchObject({ status: 'needs_review', reason: 'WAIT_TIMEOUT', waitingFor: null, deadlineAt: null })
    expect(expired.steps.s1).toMatchObject({ status: 'failed', reason: 'WAIT_TIMEOUT' })

    // A later pass must not expire it again.
    expect(await routines.expireWaits(new Date(Date.parse(String(parked.deadlineAt)) + 600_000))).toEqual([])
  })

  it('F12 — the reply clears the deadline and finishes the case', async () => {
    const { routines } = await harness(new MemoryMediaPool(), { waitTimeoutMs: 60_000 })
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, {
      name: 'espera resuelta',
      definition: definition([
        { id: 's1', instruction: 'pide la confirmacion', handler: 'step', waitFor: 'confirmacion' },
      ]),
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'caso-resuelto', channel: 'manual' })
    expect(started.execution.deadlineAt).not.toBeNull()

    const resumed = await routines.tick({ events: [{ key: 'confirmacion-1', type: 'email', subject: 'Confirmacion' }] })
    expect(resumed.resumed).toEqual([started.execution.id])
    const done = await routines.getExecution(started.execution.id)
    expect(done).toMatchObject({ status: 'completed', waitingFor: null, deadlineAt: null })
    expect(await routines.expireWaits(new Date(Date.parse(String(started.execution.deadlineAt)) + 600_000))).toEqual([])
  })

  it('F16/F17 — an effectful step runs only under a grant, and a revocation stops the next one', async () => {
    const ctx = new Context()
    await ctx.plugin(Storage)
    ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
    const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
    ctx.storage.mount('domain', facility)
    ctx.provide('storageDomain', facility)
    await ctx.plugin(FaberLoomAccess)
    await ctx.plugin(FaberLoomRoutines)
    const { faberloomRoutines: routines, faberloomAccess: access } = ctx
    let effects = 0
    routines.registerHandler('enviar', () => { effects += 1; return 'enviado' })
    const routine = await routines.createRoutine(OWNER, {
      name: 'con efecto',
      definition: {
        intent: 'enviar el documento',
        triggers: [],
        steps: [{ id: 's1', instruction: 'envia el documento', handler: 'enviar', effect: true }],
        expectedResult: 'enviado',
        permissions: ['documents.send'],
        failurePolicy: 'review',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    expect(ctx.get('faberloomAccess')).toBeDefined()

    const denied = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'sin-concesion', channel: 'manual' })
    expect(denied.execution).toMatchObject({ status: 'needs_review', reason: 'NOT_AUTHORIZED:NO_GRANT' })
    expect(denied.execution.steps.s1).toMatchObject({ status: 'failed', reason: 'NOT_AUTHORIZED:NO_GRANT' })
    expect(effects).toBe(0)

    await access.grant(OWNER, { action: 'documents.send', context: String(routine.id) })
    const allowed = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'con-concesion', channel: 'manual' })
    expect(allowed.execution.status).toBe('completed')
    expect(effects).toBe(1)

    const grants = await access.listGrants(OWNER)
    await access.revokeGrant(OWNER, grants[0]!.id)
    const revoked = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'tras-revocar', channel: 'manual' })
    expect(revoked.execution.reason).toBe('NOT_AUTHORIZED:REVOKED')
    expect(effects).toBe(1)
  })

  it('refuses to start a routine that is not active and guards the dispatcher lock', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const routine = await routines.createRoutine(OWNER, { name: 'draft', definition: definition([{ id: 's1', instruction: 'x', handler: 'step' }]) })
    await expect(routines.startExecution({ routineId: routine.id, idempotencyKey: 'x', channel: 'manual' })).rejects.toThrow('not active')
    await expect(routines.startExecution({ routineId: 'missing' as never, idempotencyKey: 'x', channel: 'manual' })).rejects.toThrow('not found')
    await expect(routines.getExecution('missing' as never)).rejects.toThrow('not found')
    await expect(routines.reconcile('missing' as never)).rejects.toThrow('not found')
    expect(routines.listHandlers()).toEqual(['step'])
    expect(routines.acquireLock()).toBe(true)
    expect(routines.acquireLock()).toBe(false)
    routines.releaseLock()
    expect(routines.acquireLock()).toBe(true)
  })

  it('carries each step config to its handler and defaults it to empty', async () => {
    const { routines } = await harness()
    routines.registerHandler('echo', context => context.config)
    const routine = await routines.createRoutine(OWNER, {
      name: 'con config',
      definition: {
        intent: 'eco',
        triggers: [],
        steps: [
          { id: 's1', instruction: 'eco', handler: 'echo', config: { mode: 'fast', n: 2 } },
          { id: 's2', instruction: 'eco', handler: 'echo', dependsOn: ['s1'] },
        ],
        expectedResult: 'eco',
        permissions: [],
        failurePolicy: 'stop',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'cfg', channel: 'manual' })
    expect(started.execution.steps.s1?.result).toEqual({ mode: 'fast', n: 2 })
    expect(started.execution.steps.s2?.result).toEqual({})
  })

  it('skips gated steps whose condition result does not match and runs the rest', async () => {
    const { routines } = await harness()
    routines.registerHandler('decide', () => ({ passed: false }))
    routines.registerHandler('act', () => 'acted')
    const routine = await routines.createRoutine(OWNER, {
      name: 'gate',
      definition: {
        intent: 'ramifica',
        triggers: [],
        steps: [
          { id: 'c', instruction: 'decide', handler: 'decide' },
          { id: 'yes', instruction: 'run', handler: 'act', dependsOn: ['c'], gate: { stepId: 'c', expect: true } },
          { id: 'no', instruction: 'run', handler: 'act', dependsOn: ['c'], gate: { stepId: 'c', expect: false } },
          { id: 'ghost', instruction: 'run', handler: 'act', gate: { stepId: 'missing', expect: true } },
          { id: 'after', instruction: 'run', handler: 'act', dependsOn: ['yes'], gate: { stepId: 'yes', expect: true } },
        ],
        expectedResult: 'acted',
        permissions: [],
        failurePolicy: 'stop',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'gate-1', channel: 'manual' })
    expect(started.execution.status).toBe('completed')
    expect(started.execution.steps.yes).toMatchObject({ status: 'skipped', reason: 'GATED' })
    expect(started.execution.steps.no).toMatchObject({ status: 'completed', result: 'acted' })
    expect(started.execution.steps.ghost).toMatchObject({ status: 'completed' })
    expect(started.execution.steps.after).toMatchObject({ status: 'completed' })
  })

  it('runs a step whose gate condition passed', async () => {
    const { routines } = await harness()
    routines.registerHandler('decide', () => ({ passed: true }))
    routines.registerHandler('act', () => 'acted')
    const routine = await routines.createRoutine(OWNER, {
      name: 'gate-pass',
      definition: {
        intent: 'ramifica',
        triggers: [],
        steps: [
          { id: 'c', instruction: 'decide', handler: 'decide' },
          { id: 'yes', instruction: 'run', handler: 'act', dependsOn: ['c'], gate: { stepId: 'c', expect: true } },
        ],
        expectedResult: 'acted',
        permissions: [],
        failurePolicy: 'stop',
      },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'gate-2', channel: 'manual' })
    expect(started.execution.steps.yes).toMatchObject({ status: 'completed', result: 'acted' })
  })

  it('resumes a timed delay once its deadline passes, not before', async () => {
    const { routines } = await harness()
    routines.registerHandler('step', () => 'done')
    const timed = await routines.createRoutine(OWNER, {
      name: 'timed',
      definition: {
        intent: 'espera',
        triggers: [],
        steps: [{ id: 's1', instruction: 'espera', handler: 'step', waitFor: '@delay:60' }],
        expectedResult: 'done',
        permissions: [],
        failurePolicy: 'stop',
      },
    })
    await routines.activateRoutine(OWNER, timed.id)
    const started = await routines.startExecution({ routineId: timed.id, idempotencyKey: 'delay-1', channel: 'manual' })
    expect(started.execution).toMatchObject({ status: 'waiting', waitingFor: '@delay:60' })

    const event = await routines.createRoutine(OWNER, {
      name: 'event',
      definition: {
        intent: 'espera evento',
        triggers: [],
        steps: [{ id: 's1', instruction: 'espera', handler: 'step', waitFor: 'reply' }],
        expectedResult: 'done',
        permissions: [],
        failurePolicy: 'stop',
      },
    })
    await routines.activateRoutine(OWNER, event.id)
    await routines.startExecution({ routineId: event.id, idempotencyKey: 'event-1', channel: 'manual' })

    expect((await routines.tick({ events: [], now: new Date().toISOString() })).resumed).toHaveLength(0)
    const resumed = await routines.tick({ events: [], now: new Date(Date.now() + 120_000).toISOString() })
    expect(resumed.resumed).toHaveLength(1)
    expect((await routines.getExecution(started.execution.id)).status).toBe('completed')
  })
})

describe('FaberLoomRoutines retries and review', () => {
  it('F8 — retries a failing handler up to maxAttempts and succeeds', async () => {
    const { routines } = await harness()
    let calls = 0
    routines.registerHandler('flaky', () => {
      calls += 1
      if (calls < 3) throw new Error('boom')
      return 'ok'
    })
    const routine = await routines.createRoutine(OWNER, { name: 'flaky', definition: definition([{ id: 's1', instruction: 'x', handler: 'flaky', maxAttempts: 3 }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'k1', channel: 'ui' })
    expect(started.execution.status).toBe('completed')
    expect(started.execution.steps['s1']?.attempts).toBe(3)
    expect(calls).toBe(3)
  })

  it('F8 — a handler that never succeeds fails after maxAttempts and notifies review once', async () => {
    const { routines } = await harness()
    routines.registerHandler('always', () => { throw new Error('nope') })
    const reviews: ExecutionReview[] = []
    routines.registerReviewListener((review) => { reviews.push(review) })
    const routine = await routines.createRoutine(OWNER, { name: 'dead', definition: definition([{ id: 's1', instruction: 'x', handler: 'always', maxAttempts: 2 }]) })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'k2', channel: 'ui' })
    expect(started.execution.status).toBe('failed')
    expect(started.execution.steps['s1']).toMatchObject({ status: 'failed', reason: 'nope', attempts: 2 })
    expect(reviews).toHaveLength(1)
    expect(reviews[0]).toMatchObject({ routineId: String(routine.id), stepId: 's1', reason: 'nope', attempts: 2 })
  })

  it('F8 — refuses a step whose maxAttempts is not a positive integer', async () => {
    const { routines } = await harness()
    routines.registerHandler('h', () => 'ok')
    const routine = await routines.createRoutine(OWNER, { name: 'bad', definition: definition([{ id: 's1', instruction: 'x', handler: 'h', maxAttempts: 0 }]) })
    await expect(routines.activateRoutine(OWNER, routine.id)).rejects.toThrow('BAD_MAX_ATTEMPTS:s1:0')
  })

  it('F8 — a handler unregistered before the run reaches review and notifies the listener', async () => {
    const { routines } = await harness()
    const routine = await routines.createRoutine(OWNER, { name: 'mh', definition: definition([{ id: 's1', instruction: 'x', handler: 'gone' }]) })
    const dispose = routines.registerHandler('gone', () => 'ok')
    await routines.activateRoutine(OWNER, routine.id)
    dispose()
    const reviews: ExecutionReview[] = []
    routines.registerReviewListener((review) => { reviews.push(review) })
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'k4', channel: 'ui' })
    expect(started.execution.status).toBe('needs_review')
    expect(started.execution.steps['s1']).toMatchObject({ status: 'failed', reason: 'MISSING_HANDLER', attempts: 0 })
    expect(reviews[0]).toMatchObject({ stepId: 's1', reason: 'MISSING_HANDLER', attempts: 0 })
  })

  it('F8 — a wait that nobody answers expires and notifies the listener', async () => {
    const { routines } = await harness(new MemoryMediaPool(), { waitTimeoutMs: 60_000 })
    routines.registerHandler('step', () => 'ok')
    const reviews: ExecutionReview[] = []
    routines.registerReviewListener((review) => { reviews.push(review) })
    const routine = await routines.createRoutine(OWNER, {
      name: 'wait',
      definition: { ...definition([{ id: 's1', instruction: 'pide', handler: 'step', waitFor: 'responde' }]), failurePolicy: 'continue' },
    })
    await routines.activateRoutine(OWNER, routine.id)
    const started = await routines.startExecution({ routineId: routine.id, idempotencyKey: 'k3', channel: 'ui' })
    expect(started.execution.status).toBe('waiting')
    await routines.expireWaits(new Date(Date.parse(String(started.execution.deadlineAt)) + 1))
    expect(reviews).toHaveLength(1)
    expect(reviews[0]).toMatchObject({ stepId: null, reason: 'WAIT_TIMEOUT' })
  })
})
