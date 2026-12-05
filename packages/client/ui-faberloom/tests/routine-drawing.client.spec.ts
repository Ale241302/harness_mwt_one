import { describe, expect, it } from 'vitest'
import { routineDrawing, type RoutineDrawingDefinition, type RoutineDrawingRun } from '../src/client/routine-drawing.ts'

const DEFINITION: RoutineDrawingDefinition = {
  id: 'r1',
  version: 2,
  triggerKind: 'email',
  steps: [
    { id: 's1', instruction: 'Leer el pedido', handler: 'read', effect: false, waitFor: null },
    { id: 's2', instruction: 'Enviar la respuesta', handler: 'send', effect: true, waitFor: null },
    { id: 's3', instruction: 'Esperar el AWB', handler: 'wait', effect: false, waitFor: 'awb' },
  ],
}

const RUN: RoutineDrawingRun = {
  routineVersion: 2,
  status: 'waiting',
  steps: [
    { id: 's1', status: 'completed' },
    { id: 's2', status: 'completed' },
    { id: 's3', status: 'waiting' },
  ],
}

describe('routineDrawing', () => {
  it('is the same drawing for the same definition', () => {
    expect(routineDrawing(DEFINITION)).toEqual(routineDrawing(DEFINITION))
  })

  it('changes when the definition changes', () => {
    const changed = { ...DEFINITION, steps: [...DEFINITION.steps, { id: 's4', instruction: 'Notificar', handler: 'notify', effect: true, waitFor: null }] }
    expect(routineDrawing(changed).steps.map(step => step.label)).toContain('Notificar')
    expect(routineDrawing(changed)).not.toEqual(routineDrawing(DEFINITION))
  })

  it('never invents a step and never hides an effect or a wait', () => {
    const drawing = routineDrawing(DEFINITION)
    expect(drawing.steps.map(step => step.id)).toEqual(['s1', 's2', 's3'])
    expect(drawing.steps.filter(step => step.effect).map(step => step.id)).toEqual(['s2'])
    expect(drawing.steps.find(step => step.id === 's3')?.waitFor).toBe('awb')
  })

  it('overlays a run of its own version', () => {
    const drawing = routineDrawing(DEFINITION, RUN)
    expect(drawing.hasRun).toBe(true)
    expect(drawing.runStatus).toBe('waiting')
    expect(drawing.steps.map(step => step.status)).toEqual(['completed', 'completed', 'waiting'])
  })

  it('does not paint an old version over the new definition', () => {
    const drawing = routineDrawing(DEFINITION, { ...RUN, routineVersion: 1 })
    expect(drawing.hasRun).toBe(false)
    expect(drawing.runStatus).toBe('not-run')
    expect(drawing.steps.every(step => step.status === 'not-run')).toBe(true)
  })

  it('marks an observed step the definition does not declare', () => {
    const drawing = routineDrawing(DEFINITION, {
      ...RUN,
      steps: [...RUN.steps, { id: 'observed-only', status: 'completed' }],
    })
    expect(drawing.undeclared).toEqual([{ id: 'observed-only', status: 'completed' }])
  })

  it('declares uncontracted data absent instead of implying it', () => {
    const drawing = routineDrawing(DEFINITION)
    expect(drawing.hasRun).toBe(false)
    expect(drawing.steps[0]?.status).toBe('not-run')
  })
})
