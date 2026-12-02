/**
 * The example case the P13 evidence page draws: the six zones with the copy and
 * data V3_02 names. It is evidence data, not product state.
 */
import type { CaseP13Data } from '../../../../packages/client/ui-faberloom/src/client/v3/case-p13.tsx'

/** The open case, as the brief draws it. */
export const caseP13: CaseP13Data = {
  title: 'Pedido de Distribuidora Pacífico → proforma registrada',
  references: ['Expediente 7412-2026', 'PF 7512-2026 v2', 'OC 900412'],
  chips: [
    { id: 'space-serra', label: 'Calzados Serra Alta' },
    { id: 'origin-mail', label: 'Origen: correo de Lucía Prado · 24-nov' },
    { id: 'routine', label: 'Rutina · Pedido a proforma v2' },
  ],
  chain: [
    { id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1 · 24-nov' },
    { id: 'solution-2', label: 'Solución 2 · PF 7512-2026 v2 · 25-nov' },
  ],
  stages: [
    { id: 's1', label: 'Aprobar la proforma', state: 'approved', stateWord: 'Aprobada · mié 25-nov' },
    { id: 's2', label: 'Abrir el expediente', state: 'done', stateWord: 'Hecha · confirmada jue 26-nov' },
    { id: 's3', label: 'Pedir el registro al fabricante', state: 'now' },
    { id: 's4', label: 'Confirmar el registro', state: 'later' },
    { id: 's5', label: 'Enviar la proforma al cliente', state: 'later' },
  ],
  currentStage: 3,
  summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
  piece: {
    kind: 'email',
    title: 'Correo a Calzados Serra Alta',
    facts: [
      { id: 'from', label: 'case.piece.from', value: 'tomas@tallernorte.example', reference: true },
      { id: 'subject', label: 'case.piece.subject', value: 'Registro PF 7512-2026 v2 / OC 900412', quoted: true },
      { id: 'language', label: 'case.piece.language', value: 'Portugués' },
    ],
    attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB' },
  },
  quantity: {
    total: '640 pares',
    parts: '320 + 200 + 120',
    rows: [
      { id: 'sa-4410', amount: '320', reference: 'SA-4410', source: 'OC_900412.pdf, p. 1, línea 1' },
      { id: 'sa-4415', amount: '200', reference: 'SA-4415', source: 'p. 1, línea 2' },
      { id: 'sa-5020', amount: '120', reference: 'SA-5020', source: 'p. 1, línea 3' },
    ],
    version: 'v2',
    context: 'Lista de precios 2026 v4',
    lessons: 2,
  },
  leaves: [{ id: 'mail-out', label: 'Correo a Calzados Serra Alta' }],
  written: [
    { id: 'log', label: 'Renglón en el log del expediente 7412-2026', pending: true },
    { id: 'task', label: 'Tarea: recordatorio a los 3 días hábiles', pending: true },
  ],
  open: [
    { id: 'registration', label: 'Se espera a Calzados Serra Alta', detail: 'número de registro · recordatorio lun 1-dic 9:00' },
  ],
  certainty: {
    percent: 82,
    drawing: ['Correo → Calzados Serra Alta', 'Log → expediente 7412-2026', 'Tarea → recordatorio a 3 días hábiles'],
    history: [
      { id: 'v1', at: 'mar 24-nov 18:10', label: 'Propuesta v1 · borrador del agente' },
      { id: 'v2', at: 'mié 25-nov 10:22', label: 'Propuesta v2 · aprobada por vos' },
    ],
  },
  decision: {
    what: '1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.',
    noUndo: 'un correo que salió no se recupera',
  },
}
