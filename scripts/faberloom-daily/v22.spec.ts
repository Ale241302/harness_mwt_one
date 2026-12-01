import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { digestMatches, validateV22Closure, validateV22Registry, type V22Closure, type V22Registry } from './v22.ts'

const here = dirname(fileURLToPath(import.meta.url))
const registry = JSON.parse(readFileSync(resolve(here, 'requirements.v22.json'), 'utf8')) as V22Registry
const owners = ['faberloom-mail', 'faberloom-learning', 'faberloom-ui', 'faberloom-qa', 'faberloom-docs', 'faberloom-evidence']
const codes = (result: { issues: { code: string }[] }): string[] => result.issues.map(issue => issue.code)

const clone = (): V22Registry => structuredClone(registry)

const closure = (overrides: Partial<V22Closure> = {}): V22Closure => ({
  ola: 'W1.1',
  estado: 'CLOSED',
  sha: registry.revision,
  autor: 'faberloom-mail',
  revisor: 'faberloom-reviewer',
  veredicto: 'PASS',
  aprobador: 'CEO',
  aprobadorCierre: 'CEO (instrucción de cierre)',
  observacion: 'la lista vacía se rechaza',
  controlPositivo: 'el dueño lee su espacio',
  controlNegativo: 'un agente ajeno no lee',
  limitaciones: 'sin ejecución de servicios',
  retroceso: 'revertir el commit',
  ...overrides,
})

describe('registro v2.2', () => {
  it('acepta el registro de E1', () => {
    const result = validateV22Registry(registry, owners)
    expect(result.ok).toBe(true)
    expect(result.stats.requirements).toBe(40)
  })

  it('HAR-V22-01: quitar un ID requerido falla y lo nombra', () => {
    const broken = clone()
    broken.requirements = broken.requirements.filter(requirement => requirement.id !== 'A04')
    const result = validateV22Registry(broken, owners)
    expect(result.ok).toBe(false)
    expect(result.issues).toContainEqual({ code: 'MISSING_ID', message: 'falta el requisito A04' })
  })

  it('HAR-V22-02: un skip o cero pruebas no pasa', () => {
    const broken = clone()
    broken.requirements[0]!.prueba = 'skip'
    broken.requirements[1]!.negativo = 'omitido'
    expect(codes(validateV22Registry(broken, owners))).toEqual(expect.arrayContaining(['NO_TEST', 'NO_NEGATIVE']))
  })

  it('HAR-V22-02b: declararse demostrada sin evidencia falla', () => {
    const broken = clone()
    broken.requirements[0]!.estado = 'demostrada'
    broken.requirements[0]!.evidencia = ''
    expect(codes(validateV22Registry(broken, owners))).toContain('DEMOSTRADA_WITHOUT_EVIDENCE')
  })

  it('A21: declararse no aplicable sin inventario falla', () => {
    const broken = clone()
    broken.requirements[0]!.estado = 'no-aplicable'
    broken.requirements[0]!.evidencia = ''
    expect(codes(validateV22Registry(broken, owners))).toContain('NO_APPLICABLE_WITHOUT_INVENTORY')

    broken.requirements[0]!.evidencia = 'docs/scratch/faberloom-daily-work/evidence/W1/a21-aplicabilidad.md'
    expect(codes(validateV22Registry(broken, owners))).not.toContain('NO_APPLICABLE_WITHOUT_INVENTORY')
  })

  it('un duplicado y un estado inventado fallan', () => {
    const broken = clone()
    broken.requirements.push({ ...broken.requirements[0]! })
    broken.requirements[2]!.estado = 'verde' as V22Registry['requirements'][number]['estado']
    expect(codes(validateV22Registry(broken, owners))).toEqual(expect.arrayContaining(['DUPLICATE_ID', 'BAD_ESTADO']))
  })

  it('una ola con forma inválida falla', () => {
    const broken = clone()
    broken.requirements[0]!.ola = 'W9.1'
    expect(codes(validateV22Registry(broken, owners))).toContain('BAD_WAVE')
  })
})

describe('acta v2.2', () => {
  it('acepta un acta cerrada con veredicto de otra persona', () => {
    expect(validateV22Closure(closure(), registry.revision).ok).toBe(true)
  })

  it('HAR-V22-07: evidencia de otro SHA se rechaza', () => {
    const stale = closure({ sha: '0'.repeat(40) })
    expect(codes(validateV22Closure(stale, registry.revision))).toContain('STALE_SHA')
  })

  it('HAR-V22-07b: cerrar sin observación, negativo o límites falla', () => {
    const empty = closure({ observacion: '', controlNegativo: '', limitaciones: '' })
    expect(codes(validateV22Closure(empty, registry.revision))).toEqual(expect.arrayContaining(['NO_OBSERVATION', 'NO_NEGATIVE', 'NO_LIMITS']))
  })

  it('HAR-V22-08: CLOSED con NEEDS_WORK o auto-revisión falla', () => {
    const bad = closure({ veredicto: 'NEEDS_WORK', revisor: 'faberloom-mail' })
    expect(codes(validateV22Closure(bad, registry.revision))).toEqual(expect.arrayContaining(['CLOSED_WITHOUT_PASS', 'SELF_REVIEW']))
  })

  it('CLOSED exige un aprobador del cierre distinto del autor y del que acepta excepciones', () => {
    const missing = closure()
    delete missing.aprobadorCierre
    expect(codes(validateV22Closure(missing, registry.revision))).toContain('NO_CLOSURE_APPROVER')

    expect(codes(validateV22Closure(closure({ aprobadorCierre: 'faberloom-mail' }), registry.revision)))
      .toContain('APPROVER_IS_AUTHOR')

    expect(codes(validateV22Closure(closure({ aprobadorCierre: 'CEO' }), registry.revision)))
      .toContain('APPROVER_IS_EXCEPTIONS_ACCEPTOR')

    expect(codes(validateV22Closure(closure(), registry.revision))).not.toContain('APPROVER_IS_AUTHOR')
  })

  it('CLOSED exige que alguien acepte las excepciones', () => {
    expect(codes(validateV22Closure(closure({ aprobador: '' }), registry.revision))).toContain('NO_APPROVER')
  })

  it('HAR-V22-03: un byte cambiado cambia el digest', () => {
    expect(digestMatches('evidence/W1/close.md', 'abc', 'abd')).toBe(false)
    expect(digestMatches('evidence/W1/close.md', 'abc', 'abc')).toBe(true)
    expect(digestMatches('', 'abc', 'abc')).toBe(false)
  })
})
