/**
 * «¿Dónde quedó?»: the E1 control inventory. Each row names a control a person
 * knew, what it did before the wave, what it does now, why it changed, and the
 * panel that opens it. The table is read-only; the anchors are navigation, not
 * commands (W1.7).
 * @module @deepseek-ai/dsh-faberloom-view/src/donde-quedo
 */

import type { DondeQuedoAnchor, DondeQuedoRow } from './types.ts'
import { V1_WHERE_IT_WENT } from './donde-quedo-v1.ts'

/** The panels an anchor may open. */
export const DONDE_QUEDO_ANCHORS: readonly DondeQuedoAnchor[] = [
  'settings', 'permissions', 'spaces', 'routines', 'board', 'mail', 'files', 'ctrlK', 'menu',
]

/** The E1 control inventory rows, oldest wave first; exported frozen below. */
const E1_WHERE_IT_WENT_ROWS: readonly DondeQuedoRow[] = [
  {
    id: 'w1.1-consultar',
    wave: 'W1.1',
    control: 'Consultar o delegar a otro agente',
    before: 'Cualquier agente podía consultar a otro sin comprobar el Space.',
    now: 'Solo con una delegación acreditada; el destino y el Space se comprueban antes de actuar.',
    happened: 'La autoridad de delegación falla cerrada y la consulta queda confinada al Space.',
    anchor: { kind: 'spaces', label: 'Ver los Spaces' },
  },
  {
    id: 'w1.2-pausa',
    wave: 'W1.2',
    control: 'Pausar una rutina',
    before: 'La pausa se mostraba, pero un paso en curso o en espera podía seguir.',
    now: 'Detiene la admisión, el paso siguiente y la espera; reanudar exige versión, causa, corrección y autoridad.',
    happened: 'La pausa pasó a ser una barrera real, no un estado visual.',
    anchor: { kind: 'routines', label: 'Abrir Rutinas' },
  },
  {
    id: 'w1.3-convertir',
    wave: 'W1.3',
    control: 'Convertir un trabajo en rutina',
    before: 'Un gesto creaba y activaba una rutina desde la conversación.',
    now: 'Se propone una rutina y la persona la revisa y la activa; el gesto no concede ejecución.',
    happened: 'Convertir dejó de ser una puerta trasera a la autonomía.',
    anchor: { kind: 'routines', label: 'Ver la propuesta' },
  },
  {
    id: 'w1.3-automatico',
    wave: 'W1.3',
    control: 'Poner al agente del Space en «Automático»',
    before: 'El nivel Automático prometía que el agente ejecutara sin intervención.',
    now: 'Se declara por agente y se guarda con historial, pero no concede ejecución ni promoción; cada corrida sigue pasando por sus puertas.',
    happened: 'Automático dejó de ser un permiso de ejecución y pasó a ser una etiqueta con historia.',
    anchor: { kind: 'permissions', label: 'Abrir Permisos' },
  },
  {
    id: 'w1.3-compartir',
    wave: 'W1.3',
    control: 'Compartir un Space',
    before: 'Un permiso podía compartir o cambiar el acceso de otra persona.',
    now: 'En un solo dueño compartir se deniega; revocar una concesión existente sigue disponible.',
    happened: 'Se cerró la concesión sin borrar historiales ni concesiones.',
    anchor: { kind: 'settings', label: 'Abrir Configuración del Space' },
  },
  {
    id: 'w1.4a-aprobar',
    wave: 'W1.4a',
    control: 'Aprobar una pieza',
    before: 'Aprobar solo comprobaba la versión y el hash del artefacto.',
    now: 'La pieza declara etapa, versión, artefacto, documento, efectos, lecturas y huella; aprobar una huella anterior falla.',
    happened: 'El mínimo para aprobar y la lectura que decide viajan con la pieza.',
    anchor: { kind: 'board', label: 'Abrir la Mesa' },
  },
  {
    id: 'w1.4b-ejecutar',
    wave: 'W1.4b',
    control: 'Ejecutar un efecto externo',
    before: 'El efecto se registraba después de ocurrir, sin intento por destinatario.',
    now: 'Cada destinatario tiene su intento, su resultado y siete estados; reconciliar no reenvía.',
    happened: 'Ningún efecto sale sin su intento escrito y lo confirmado no se repite.',
    anchor: { kind: 'board', label: 'Abrir la Mesa' },
  },
  {
    id: 'w1.5-leer',
    wave: 'W1.5',
    control: 'Leer otro Space',
    before: 'El mismo dueño podía leer la memoria, el contexto y los archivos de cualquier Space.',
    now: 'La sesión lee su Space y sus concesiones; una concesión no autoriza escribir.',
    happened: 'La sesión quedó ligada a su Space y la lectura se acota por sesión.',
    anchor: { kind: 'spaces', label: 'Ver el ámbito del Space' },
  },
  {
    id: 'w1.6-archivar',
    wave: 'W1.6',
    control: 'Descartar o borrar un trabajo',
    before: 'Descartar cerraba el trabajo y el borrado definitivo lo destruía.',
    now: 'Descartar conserva su decisión; archivar lo oculta y se puede restaurar con su historial y sus claves.',
    happened: 'Ya no hay un camino público que destruya trabajo.',
    anchor: { kind: 'board', label: 'Abrir la Mesa' },
  },
  {
    id: 'w1.6-incidente',
    wave: 'W1.6',
    control: 'Detener un trabajo por un incidente grave',
    before: 'No había suspensión: la única salida era descartar y perder el trabajo.',
    now: 'El trabajo se suspende una vez por incidente, con historial, y se libera cuando una persona contiene el incidente. El aviso ofrece «Ver qué pasó», no «Contener».',
    happened: 'El incidente tiene estado propio, aviso y salida humana.',
    anchor: { kind: 'board', label: 'Ver el aviso' },
  },
  {
    id: 'w1.7-pausar-flujo',
    wave: 'W1.7',
    control: 'Pausar un flujo',
    before: 'Pausar el flujo no decía qué rutina quedaba detenida y la rutina se pausaba aparte.',
    now: 'El flujo conserva su propia pausa; su ancla abre el panel de Rutinas. Unificar la pausa del flujo con la de su rutina sigue pendiente.',
    happened: 'La pausa del flujo y la de su rutina todavía no son la misma; esta tabla declara la diferencia en vez de prometer la unificación.',
    anchor: { kind: 'routines', label: 'Abrir Rutinas' },
  },
]

/** The E1 control inventory, oldest wave first. The array, each row, and each anchor are frozen. */
export const E1_WHERE_IT_WENT: readonly DondeQuedoRow[] = Object.freeze(
  E1_WHERE_IT_WENT_ROWS.map(row => row.anchor === undefined
    ? Object.freeze({ ...row })
    : Object.freeze({ ...row, anchor: Object.freeze({ ...row.anchor }) })),
)

/** Every measured control: the E1 changes plus the 239-row V1 inventory. */
export const WHERE_IT_WENT: readonly DondeQuedoRow[] = Object.freeze([
  ...E1_WHERE_IT_WENT,
  ...V1_WHERE_IT_WENT,
])

/**
 * Validate the inventory: unique ids, filled columns, a known anchor, and the
 * pause-of-a-flow row. A failure names the row and the field so a missing
 * destination cannot ship as an empty cell.
 * @param rows - the rows to check.
 * @returns one message per problem; empty when the table is complete.
 */
export function dondeQuedoProblems(rows: readonly DondeQuedoRow[]): readonly string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  for (const row of rows) {
    if (ids.has(row.id)) problems.push(`${row.id}: repeated id`)
    ids.add(row.id)
    for (const field of ['control', 'before', 'now', 'happened'] as const) {
      if (row[field].trim().length === 0) problems.push(`${row.id}: empty ${field}`)
    }
    if (row.anchor === undefined) {
      if (row.reason === undefined || row.reason.trim().length === 0) problems.push(`${row.id}: neither anchor nor reason`)
    } else {
      if (!DONDE_QUEDO_ANCHORS.includes(row.anchor.kind)) problems.push(`${row.id}: unknown anchor ${row.anchor.kind}`)
      if (row.anchor.label.trim().length === 0) problems.push(`${row.id}: empty anchor label`)
    }
  }
  const pause = rows.find(row => row.id === 'w1.7-pausar-flujo')
  if (pause === undefined) problems.push('missing w1.7-pausar-flujo')
  else if (pause.anchor?.kind !== 'routines') problems.push('w1.7-pausar-flujo: its anchor must open the routine')
  return problems
}

/**
 * Enforce the inventory at its publication point: an incomplete table fails at
 * module load, before any panel reads it, instead of shipping an empty cell.
 * @param rows - the rows to assert.
 * @throws Error naming every problem when a row is incomplete.
 */
export function assertDondeQuedo(rows: readonly DondeQuedoRow[]): void {
  const problems = dondeQuedoProblems(rows)
  if (problems.length > 0) throw new Error(`E1 where-it-went inventory is incomplete: ${problems.join('; ')}`)
}

assertDondeQuedo(WHERE_IT_WENT)
