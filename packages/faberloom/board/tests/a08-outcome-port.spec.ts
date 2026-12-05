import { describe, expect, it } from 'vitest'
import { autonomyOutcomesOf, type BoardAutonomyOutcomeQuery } from '../src/index.ts'
import { rawBoardItem } from './helpers/harness.ts'
import { COMPANY_A } from './helpers/harness.ts'

const QUERY: BoardAutonomyOutcomeQuery = {
  tenantId: COMPANY_A,
  spaceId: 'sp-1',
  agentId: 'agent-proforma',
  actionType: 'board.decide',
  routineId: 'proveedores',
  routineVersion: 3,
}

function entry(id: string, overrides: Parameters<typeof rawBoardItem>[0] = {}) {
  return {
    id,
    record: rawBoardItem({
      companyId: COMPANY_A,
      spaceId: 'sp-1',
      assigneeId: 'agent-proforma',
      actionType: 'board.decide',
      routineId: 'proveedores',
      routineVersion: 3,
      ...overrides,
    }),
  }
}

describe('A08 · puerto de resultados del tablero', () => {
  it('mapea aprobado, con intervención, descartado y fallo técnico', () => {
    const outcomes = autonomyOutcomesOf([
      entry('a', { state: 'APROBADO', status: 'approved', approvedRevision: 1 }),
      entry('b', { state: 'APROBADO', status: 'approved', approvedRevision: 2, iterationRoundCount: 1 }),
      entry('c', { state: 'DESCARTADO', status: 'completed' }),
      entry('d', { state: 'ERROR_SIN_SALIDA', status: 'failed' }),
      entry('e', { state: 'PENDIENTE_CRITERIO' }),
    ], QUERY)
    expect(outcomes.map(outcome => outcome.kind)).toEqual([
      'approved', 'approved-with-intervention', 'discarded', 'technical-failure',
    ])
    expect(outcomes[1]?.routineVersion).toBe(3)
    expect(outcomes[3]?.reason).toBe('board:failed')
  })

  it('mapea la delegación confirmada, revertida y fallida sin contar la desconocida', () => {
    const outcomes = autonomyOutcomesOf([
      entry('a', { state: 'EJECUTADO', executionOutcome: 'CONFIRMADO' }),
      entry('b', {
        state: 'EJECUTADO',
        executionOutcome: 'CONFIRMADO',
        events: [{ id: 'e', command: 'effect.reversed', actor: 'x', fromState: 'EJECUTADO', toState: 'EJECUTADO', revision: 1, artifactHash: null, reason: null, at: '2026-10-02T00:00:00.000Z', data: null }],
      }),
      entry('c', { state: 'ERROR_RECUPERABLE', executionOutcome: 'FALLIDO' }),
      entry('d', { state: 'DESCONOCIDO', executionOutcome: 'DESCONOCIDO' }),
    ], QUERY)
    expect(outcomes.map(outcome => outcome.kind)).toEqual([
      'delegated-confirmed', 'delegated-reversed', 'delegated-failed',
    ])
  })

  it('no cruza espacio, agente, acción, rutina ni versión', () => {
    const rows = [
      entry('a', { state: 'APROBADO', status: 'approved' }),
      entry('b', { state: 'APROBADO', status: 'approved', spaceId: 'sp-2' }),
      entry('c', { state: 'APROBADO', status: 'approved', assigneeId: 'otro' }),
      entry('d', { state: 'APROBADO', status: 'approved', actionType: 'mail.send' }),
      entry('e', { state: 'APROBADO', status: 'approved', routineId: 'otra' }),
      entry('f', { state: 'APROBADO', status: 'approved', routineVersion: 4 }),
    ]
    expect(autonomyOutcomesOf(rows, QUERY).map(outcome => outcome.itemId)).toEqual(['a'])
  })
})
