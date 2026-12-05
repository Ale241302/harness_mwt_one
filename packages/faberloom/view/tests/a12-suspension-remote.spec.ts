import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'

const OWNER = 'compras@sondelsa.test'

function harness(report: { level: string; suspension: { cause: string } | null }) {
  const setAgentPermission = vi.fn(async () => ({}))
  const pauseRoutine = vi.fn(async () => ({}))
  const suspendForIncident = vi.fn(async () => ({
    level: report.level,
    suspension: report.suspension,
  }))
  const assess = vi.fn(async () => ({ unit: { level: report.level }, suspension: report.suspension }))
  const ctx = {
    faberloomSpaces: {
      list: vi.fn(async () => []),
      get: vi.fn(async () => ({ id: 'sp-1' })),
      canManage: vi.fn(async () => true),
      agentPermission: vi.fn(async () => 'automatico'),
      setAgentPermission,
    },
    faberloomAgents: { listAgents: vi.fn(async () => []) },
    faberloomRoutines: {
      listRoutines: vi.fn(async () => [{ id: 'routine-1', spaceId: 'sp-1', status: 'active' }]),
      pauseRoutine,
    },
    faberloomBoard: { get: vi.fn(), operationLedger: vi.fn(async () => undefined) },
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: vi.fn(() => () => {}),
    logger: { warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    get: (name: string) => name === 'faberloomAutonomy' ? { suspendForIncident, assess } : undefined,
  } as unknown as Context
  const view = new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', companyId: 'co-sondel', readOnly: false })
  return { view, setAgentPermission, pauseRoutine, suspendForIncident, assess }
}

describe('A12 · la suspensión vuelve a Propone', () => {
  it('un incidente grave baja el permiso del agente y pausa sus rutinas', async () => {
    const { view, setAgentPermission, pauseRoutine, suspendForIncident } = harness({
      level: 'SUPERVISADO', suspension: { cause: 'incident' },
    })
    const result = await view.suspendAutonomyForIncident('sp-1', 'agent-proforma', 'board.decide', {
      incidentKey: 'incident:1', kind: 'external-reverted', reason: 'revirtió', itemId: 'case-1',
    })
    expect(suspendForIncident).toHaveBeenCalledTimes(1)
    expect(setAgentPermission).toHaveBeenCalledWith(expect.anything(), 'sp-1', 'agent-proforma', 'propone')
    expect(pauseRoutine).toHaveBeenCalledWith(OWNER, 'routine-1')
    expect(result).toMatchObject({ level: 'SUPERVISADO', suspended: true, cause: 'incident', pausedRoutines: 1 })
  })

  it('una suspensión por tasa también baja el permiso', async () => {
    const { view, setAgentPermission } = harness({
      level: 'SUPERVISADO', suspension: { cause: 'delegation-rate' },
    })
    const result = await view.assessAutonomy('sp-1', 'agent-proforma', 'board.decide', 'routine-1', 3)
    expect(setAgentPermission).toHaveBeenCalledWith(expect.anything(), 'sp-1', 'agent-proforma', 'propone')
    expect(result.cause).toBe('delegation-rate')
  })

  it('un miembro sin gestión del Space no suspende', async () => {
    const { view, suspendForIncident } = harness({ level: 'SUPERVISADO', suspension: { cause: 'incident' } })
    const spaces = (view as unknown as { ctx: { faberloomSpaces: { canManage: unknown } } }).ctx.faberloomSpaces
    spaces.canManage = vi.fn(async () => false)
    await expect(view.suspendAutonomyForIncident('sp-1', 'agent-proforma', 'board.decide', {
      incidentKey: 'incident:1', kind: 'incident', reason: 'x', itemId: 'case-1',
    })).rejects.toThrow('NO_ACCESS')
    expect(suspendForIncident).not.toHaveBeenCalled()
  })

  it('si el agente ya está en Propone no escribe una segunda vez', async () => {
    const { view, setAgentPermission } = harness({ level: 'SHADOW', suspension: null })
    const result = await view.assessAutonomy('sp-1', 'agent-proforma', 'board.decide')
    expect(setAgentPermission).not.toHaveBeenCalled()
    expect(result.pausedRoutines).toBe(0)
  })
})
