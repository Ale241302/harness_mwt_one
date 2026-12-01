/**
 * W1.7 — the E1 control inventory behind «¿Dónde quedó?». Every row names a
 * control, what it did before, what it does now, why it changed, and the panel
 * its anchor opens. The pause-of-a-flow row points at its routine, and no row
 * ships with an empty destination.
 */
import { describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { FaberLoomViewService } from '../src/index.ts'
import { DONDE_QUEDO_ANCHORS, E1_WHERE_IT_WENT, assertDondeQuedo, dondeQuedoProblems } from '../src/donde-quedo.ts'

const OWNER = 'alvaro@muitowork.com'

/** Boot the view over a stub context; the inventory needs no service. */
function view(): FaberLoomViewService {
  const ctx = {
    provide: () => {},
    reflect: { provide: () => {} },
    effect: (run: () => unknown) => { run(); return () => {} },
    on: () => () => {},
    logger: { warn: () => {}, info: () => {} },
    get: () => undefined,
  } as unknown as Context
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false })
}

describe('W1.7 ¿Dónde quedó?', () => {
  it('ships a complete row for every column and a known anchor', () => {
    expect(dondeQuedoProblems(E1_WHERE_IT_WENT)).toEqual([])
  })

  it('covers every E1 wave that moved a control', () => {
    const waves = new Set(E1_WHERE_IT_WENT.map(row => row.wave))
    expect([...waves].sort()).toEqual(['W1.1', 'W1.2', 'W1.3', 'W1.4a', 'W1.4b', 'W1.5', 'W1.6', 'W1.7'])
  })

  it('keeps only the known panels as anchors', () => {
    expect(DONDE_QUEDO_ANCHORS).toEqual(['settings', 'permissions', 'spaces', 'routines', 'board'])
    for (const row of E1_WHERE_IT_WENT) expect(DONDE_QUEDO_ANCHORS).toContain(row.anchor.kind)
  })

  it('points Automático at the Permisos section, where the autonomy levels live', () => {
    const row = E1_WHERE_IT_WENT.find(candidate => candidate.id === 'w1.3-automatico')
    expect(row?.anchor.kind).toBe('permissions')
  })

  it('points the pause of a flow at its routine and declares the pending unification', () => {
    const row = E1_WHERE_IT_WENT.find(candidate => candidate.id === 'w1.7-pausar-flujo')
    expect(row).toBeDefined()
    expect(row?.anchor.kind).toBe('routines')
    expect(row?.now.toLowerCase()).toContain('pendiente')
    expect(row?.happened.toLowerCase()).toContain('todavía')
  })

  it('includes the three W1.3 doors, including Automático', () => {
    const ids = E1_WHERE_IT_WENT.map(row => row.id)
    expect(ids).toEqual(expect.arrayContaining(['w1.3-convertir', 'w1.3-automatico', 'w1.3-compartir']))
  })

  it('rejects an empty column, a repeated id, an unknown anchor, and an empty label', () => {
    const empty = E1_WHERE_IT_WENT.map(row => row.id === 'w1.2-pausa' ? { ...row, now: ' ' } : row)
    expect(dondeQuedoProblems(empty)).not.toEqual([])

    const repeated = [...E1_WHERE_IT_WENT, E1_WHERE_IT_WENT[0] as (typeof E1_WHERE_IT_WENT)[number]]
    expect(dondeQuedoProblems(repeated)).not.toEqual([])

    const unknown = E1_WHERE_IT_WENT.map(row => row.id === 'w1.2-pausa'
      ? { ...row, anchor: { kind: 'mesa' as never, label: 'x' } }
      : row)
    expect(dondeQuedoProblems(unknown)).not.toEqual([])

    const noLabel = E1_WHERE_IT_WENT.map(row => row.id === 'w1.2-pausa'
      ? { ...row, anchor: { ...row.anchor, label: ' ' } }
      : row)
    expect(dondeQuedoProblems(noLabel)).not.toEqual([])
  })

  it('rejects a missing pause row and a pause row anchored outside Rutinas', () => {
    const missing = E1_WHERE_IT_WENT.filter(row => row.id !== 'w1.7-pausar-flujo')
    expect(dondeQuedoProblems(missing)).toContain('missing w1.7-pausar-flujo')

    const wrong = E1_WHERE_IT_WENT.map(row => row.id === 'w1.7-pausar-flujo'
      ? { ...row, anchor: { ...row.anchor, kind: 'board' as const } }
      : row)
    expect(dondeQuedoProblems(wrong)).toContain('w1.7-pausar-flujo: its anchor must open the routine')
  })

  it('asserts the shipped inventory without throwing and rejects an incomplete one', () => {
    expect(() => { assertDondeQuedo(E1_WHERE_IT_WENT) }).not.toThrow()
    const broken = E1_WHERE_IT_WENT.map(row => row.id === 'w1.2-pausa' ? { ...row, now: ' ' } : row)
    expect(() => { assertDondeQuedo(broken) }).toThrow('E1 where-it-went inventory is incomplete: w1.2-pausa: empty now')
  })

  it('does not leave a removed control without a destination', () => {
    for (const row of E1_WHERE_IT_WENT) {
      expect(row.anchor.label.trim().length).toBeGreaterThan(0)
      expect(row.happened.trim().length).toBeGreaterThan(0)
    }
  })

  it('serves the same inventory through the remote', async () => {
    expect(await view().boardWhereItWent()).toEqual(E1_WHERE_IT_WENT)
  })
})
