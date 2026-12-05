/**
 * Arnés v2.2 de FaberLoom: registro de requisitos y cierre de olas.
 *
 * El registro declara cada requisito con entrega, ola, fuente, obligación, dueño,
 * prueba, control negativo y estado. El cierre declara observación, controles,
 * limitaciones, retroceso y un veredicto de otra persona.
 *
 * Un PASS aquí significa "el expediente es coherente", no "el requisito está cumplido".
 */

/** Un requisito de una entrega v2.2, con su prueba y su control negativo. */
export interface V22Requirement {
  id: string
  entrega: string
  ola: string
  fuente: string
  obligacion: string
  propietario: string
  prueba: string
  negativo: string
  estado: 'demostrada' | 'refutada' | 'no-comprobada' | 'no-aplicable'
  evidencia?: string
}

/** El registro completo de una entrega, con la revisión sobre la que se midió. */
export interface V22Registry {
  schema_version: number
  revision: string
  entrega: string
  generated_from: string[]
  requirements: V22Requirement[]
}

/** El acta de una ola: lo que permite a otra persona repetir la observación. */
export interface V22Closure {
  ola: string
  estado: 'PLANNED' | 'IN_PROGRESS' | 'BLOCKED' | 'READY_ISOLATED' | 'READY_FOR_CEO' | 'CLOSED' | 'NOT_APPLICABLE_APPROVED'
  sha: string
  autor: string
  revisor: string
  veredicto: 'PASS' | 'NEEDS_WORK'
  /** Who accepted the closure and its written limits; required to close. */
  aprobador?: string
  /** Who approved closing this wave; must differ from the author and from the exceptions acceptor. */
  aprobadorCierre?: string
  observacion: string
  controlPositivo: string
  controlNegativo: string
  limitaciones: string
  retroceso: string
}

/** Un defecto del expediente, con un código estable para las mutaciones. */
export interface V22Issue {
  code: string
  message: string
}

/** Resultado de validar un registro o un acta. */
export interface V22Result {
  ok: boolean
  issues: V22Issue[]
  stats: Record<string, number>
}

const ENTREGAS = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7']
const ESTADOS = ['demostrada', 'refutada', 'no-comprobada', 'no-aplicable']
const OLA = /^W[0-7]\.[0-9]+[ab]?$/
const SHA = /^[0-9a-f]{40}$/
const SKIP = /\b(skip|skipped|omitid[oa]|pendiente|tbd)\b/i

/** Los requisitos que E1 declara en su registro; quitarlos debe fallar. */
export const E1_REQUIREMENTS = [
  'A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A09', 'A10', 'A12', 'A13', 'A14', 'A15', 'A21', 'A25', 'A26',
  'M01', 'M04', 'M11', 'M15', 'M20',
  'T01', 'T02', 'T10',
  'Q01', 'Q04', 'Q06', 'Q07',
  'CA-01', 'CA-02', 'CA-03', 'CA-08', 'CA-09', 'CA-10', 'CA-11', 'CA-16', 'CA-23', 'CA-25', 'CA-29', 'CA-37',
]

/** Los requisitos que E2 declara en su registro; quitarlos debe fallar. */
export const E2_REQUIREMENTS = [
  'T11', 'T12', 'Q05',
  'A02', 'A05', 'A07', 'A13', 'A14', 'A15', 'A25',
  'CA-01', 'CA-02', 'CA-08', 'CA-23',
  'F31/crear', 'F31/verificar', 'F31/previa', 'F31/restaurar', 'F31/retirar', 'F32/exportar',
]

/** Los requisitos que E3 declara en su registro; quitarlos debe fallar. */
export const E3_REQUIREMENTS = [
  'M02', 'M03', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M12', 'M13', 'M14', 'M16', 'M17', 'M18', 'M19',
  'CA-28', 'A11', 'A17', 'A18', 'A20',
  'CA-06',
  'CA-05', 'CA-07', 'CA-15', 'CA-18', 'CA-20', 'CA-22', 'CA-26', 'CA-27', 'CA-33', 'B1', 'B2', 'B6', 'B7',
  'F08',
  'CA-13', 'CA-14',
  'CA-34', 'CA-36', 'N-03',
  'CA-03', 'CA-04', 'CA-11', 'CA-16', 'CA-37 C-2', 'CA-30',
  'F05', 'F07', 'F09', 'F18', 'F26', 'F27', 'N1',
]

/** Los requisitos que E4 declara en su registro; quitarlos debe fallar. */
export const E4_REQUIREMENTS = [
  'A08', 'A12', 'A16', 'A19',
  'F1.4', 'F1.8', 'F1.12', 'F2.3',
  'M02', 'M03', 'M12', 'M16', 'M19',
  'CA-04', 'CA-34', 'F16/corregir',
  'I1-04', 'I1-11',
]

/** Los requisitos que E5 declara en su registro; quitarlos debe fallar. */
export const E5_REQUIREMENTS = [
  'A22', 'A23', 'A24', 'A25', 'A26', 'A27', 'A28', 'A29',
  'CA-14', 'CA-17', 'CA-19', 'CA-25', 'CA-31', 'CA-32',
  'F25/crear-rutina', 'F25/crear-desde-trabajo', 'B9', 'D8',
]

const push = (issues: V22Issue[], code: string, message: string): void => {
  issues.push({ code, message })
}

/**
 * Valida el registro v2.2 de una entrega contra los requisitos que declara.
 * @param registry - el registro leído de `requirements.v22.json`.
 * @param knownOwners - los agentes que existen en `owners.json`.
 * @returns si el registro es coherente, sus defectos y los conteos.
 */
export const validateV22Registry = (registry: V22Registry, knownOwners: readonly string[]): V22Result => {
  const issues: V22Issue[] = []
  if (registry.schema_version !== 1) push(issues, 'SCHEMA', `schema_version inesperada: ${String(registry.schema_version)}`)
  if (!SHA.test(registry.revision)) push(issues, 'REVISION', 'revision debe ser un SHA de 40 caracteres en minúsculas')
  if (!ENTREGAS.includes(registry.entrega)) push(issues, 'ENTREGA', `entrega desconocida: ${registry.entrega}`)

  const seen = new Set<string>()
  for (const requirement of registry.requirements) {
    if (seen.has(requirement.id)) push(issues, 'DUPLICATE_ID', `${requirement.id} está declarado dos veces`)
    seen.add(requirement.id)
  }

  if (registry.entrega === 'E1') {
    for (const id of E1_REQUIREMENTS) {
      if (!seen.has(id)) push(issues, 'MISSING_ID', `falta el requisito ${id}`)
    }
    for (const id of seen) {
      if (!E1_REQUIREMENTS.includes(id)) push(issues, 'UNKNOWN_ID', `${id} no pertenece al conjunto de E1`)
    }
  }

  if (registry.entrega === 'E2') {
    for (const id of E2_REQUIREMENTS) {
      if (!seen.has(id)) push(issues, 'MISSING_ID', `falta el requisito ${id}`)
    }
    for (const id of seen) {
      if (!E2_REQUIREMENTS.includes(id)) push(issues, 'UNKNOWN_ID', `${id} no pertenece al conjunto de E2`)
    }
  }

  if (registry.entrega === 'E3') {
    for (const id of E3_REQUIREMENTS) {
      if (!seen.has(id)) push(issues, 'MISSING_ID', `falta el requisito ${id}`)
    }
    for (const id of seen) {
      if (!E3_REQUIREMENTS.includes(id)) push(issues, 'UNKNOWN_ID', `${id} no pertenece al conjunto de E3`)
    }
  }

  if (registry.entrega === 'E4') {
    for (const id of E4_REQUIREMENTS) {
      if (!seen.has(id)) push(issues, 'MISSING_ID', `falta el requisito ${id}`)
    }
    for (const id of seen) {
      if (!E4_REQUIREMENTS.includes(id)) push(issues, 'UNKNOWN_ID', `${id} no pertenece al conjunto de E4`)
    }
  }

  if (registry.entrega === 'E5') {
    for (const id of E5_REQUIREMENTS) {
      if (!seen.has(id)) push(issues, 'MISSING_ID', `falta el requisito ${id}`)
    }
    for (const id of seen) {
      if (!E5_REQUIREMENTS.includes(id)) push(issues, 'UNKNOWN_ID', `${id} no pertenece al conjunto de E5`)
    }
  }

  for (const requirement of registry.requirements) {
    if (!ENTREGAS.includes(requirement.entrega)) push(issues, 'BAD_ENTREGA', `${requirement.id}: entrega ${requirement.entrega}`)
    if (!OLA.test(requirement.ola)) push(issues, 'BAD_WAVE', `${requirement.id}: ola ${requirement.ola} no tiene forma W<n>.<n>`)
    if (requirement.fuente.trim().length === 0) push(issues, 'NO_SOURCE', `${requirement.id} no cita fuente`)
    if (requirement.obligacion.trim().length === 0) push(issues, 'NO_OBLIGATION', `${requirement.id} no declara obligación`)
    if (!knownOwners.includes(requirement.propietario)) push(issues, 'UNKNOWN_OWNER', `${requirement.id}: dueño ${requirement.propietario} no existe`)
    if (requirement.prueba.trim().length === 0 || SKIP.test(requirement.prueba)) {
      push(issues, 'NO_TEST', `${requirement.id} no tiene prueba ejecutable`)
    }
    if (requirement.negativo.trim().length === 0 || SKIP.test(requirement.negativo)) {
      push(issues, 'NO_NEGATIVE', `${requirement.id} no tiene control negativo`)
    }
    if (!ESTADOS.includes(requirement.estado)) push(issues, 'BAD_ESTADO', `${requirement.id}: estado ${requirement.estado}`)
    if (requirement.estado === 'demostrada' && (requirement.evidencia ?? '').trim().length === 0) {
      push(issues, 'DEMOSTRADA_WITHOUT_EVIDENCE', `${requirement.id} se declara demostrada sin evidencia`)
    }
    if (requirement.estado === 'no-aplicable' && (requirement.evidencia ?? '').trim().length === 0) {
      push(issues, 'NO_APPLICABLE_WITHOUT_INVENTORY', `${requirement.id} se declara no aplicable sin inventario ni justificación`)
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    stats: { requirements: registry.requirements.length, entregas: 1 },
  }
}

/**
 * Valida el acta de una ola contra la revisión que se midió.
 * @param closure - el acta con observación, controles, límites y veredicto.
 * @param registryRevision - la revisión del registro que la ola declara.
 * @returns si el acta puede sostener su estado, sus defectos y los conteos.
 */
export const validateV22Closure = (closure: V22Closure, registryRevision: string): V22Result => {
  const issues: V22Issue[] = []
  if (!OLA.test(closure.ola)) push(issues, 'BAD_WAVE', `ola ${closure.ola} no tiene forma W<n>.<n>`)
  if (!SHA.test(closure.sha)) push(issues, 'BAD_SHA', 'sha debe ser de 40 caracteres')
  if (closure.sha !== registryRevision) push(issues, 'STALE_SHA', `el acta mide ${closure.sha} y el registro ${registryRevision}`)
  if (closure.autor.trim().length === 0 || closure.revisor.trim().length === 0) push(issues, 'NO_SIGNATURE', 'falta autor o revisor')
  if (closure.autor === closure.revisor) push(issues, 'SELF_REVIEW', 'el autor no puede ser el revisor')

  if (closure.estado === 'CLOSED') {
    if (closure.veredicto !== 'PASS') push(issues, 'CLOSED_WITHOUT_PASS', 'CLOSED exige veredicto PASS')
    if ((closure.aprobador ?? '').trim().length === 0) push(issues, 'NO_APPROVER', 'CLOSED exige un aprobador humano que acepte las excepciones')
    if ((closure.aprobadorCierre ?? '').trim().length === 0) push(issues, 'NO_CLOSURE_APPROVER', 'CLOSED exige un aprobador del cierre distinto del que acepta las excepciones')
    if (closure.aprobadorCierre === closure.autor) push(issues, 'APPROVER_IS_AUTHOR', 'el autor no puede aprobar el cierre')
    if (closure.aprobadorCierre === closure.aprobador) push(issues, 'APPROVER_IS_EXCEPTIONS_ACCEPTOR', 'el aprobador del cierre no puede ser el que aceptó las excepciones')
    if (closure.observacion.trim().length === 0) push(issues, 'NO_OBSERVATION', 'CLOSED exige observación')
    if (closure.controlPositivo.trim().length === 0) push(issues, 'NO_POSITIVE', 'CLOSED exige control positivo')
    if (closure.controlNegativo.trim().length === 0) push(issues, 'NO_NEGATIVE', 'CLOSED exige control negativo')
    if (closure.limitaciones.trim().length === 0) push(issues, 'NO_LIMITS', 'CLOSED exige limitaciones escritas')
    if (closure.retroceso.trim().length === 0) push(issues, 'NO_ROLLBACK', 'CLOSED exige retroceso o «no aplica» con motivo')
  }

  return { ok: issues.length === 0, issues, stats: { olas: 1 } }
}

/**
 * Comprueba que la evidencia declarada corresponde al artefacto medido.
 * @param path - la ruta del artefacto.
 * @param expected - el digest declarado en el expediente.
 * @param actual - el digest calculado sobre el archivo.
 * @returns `true` cuando coinciden.
 */
export const digestMatches = (path: string, expected: string, actual: string): boolean => expected === actual && path.trim().length > 0
