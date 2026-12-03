/** The case projection the Mesa reads, shared with the integration spec. */
import type { CaseP13Projection } from '../../../../packages/faberloom/view/src/types.ts'

export const projection: CaseP13Projection = projectionFixture()

function projectionFixture(): CaseP13Projection {
  return {
    itemId: 'item-1',
    zones: ['header', 'stages', 'current', 'sections', 'side', 'decide'],
    header: {
      title: 'Pedido de Distribuidora Pacífico → proforma registrada',
      references: [
        { id: 'pf', value: 'PF 7512-2026 v2', source: 'item.businessKey' },
        { id: 'oc', value: 'OC 900412', source: 'content.orderRef' },
      ],
      chips: [{ id: 'space-serra', label: 'Calzados Serra Alta', destination: { kind: 'space', ref: 'space-1' }, source: 'content._caseP13.chips[0]' }],
      chain: [{ id: 'solution-1', label: 'Solución 1 · PF 7512-2026 v1', destination: { kind: 'revision', ref: 'item-1@1' }, source: 'content._caseP13.chain[0]' }],
    },
    stages: [
      { id: 's1', label: 'Aprobar la proforma', state: 'neutral', word: 'Aprobada', settledAt: '2026-11-25T15:00:00.000Z', source: 'item.events[0]' },
      { id: 's2', label: 'Abrir el expediente', state: 'confirmed', word: 'Hecha', settledAt: '2026-11-26T15:00:00.000Z', source: 'operations.aggregates' },
      { id: 's3', label: 'Pedir el registro al fabricante', state: 'selected', word: null, settledAt: null, source: 'content._caseP13.currentStage' },
      { id: 's4', label: 'Confirmar el registro', state: 'later', word: null, settledAt: null, source: 'content._caseP13.stages[3]' },
      { id: 's5', label: 'Enviar la proforma al cliente', state: 'later', word: null, settledAt: null, source: 'content._caseP13.stages[4]' },
    ],
    currentStage: 3,
    summary: 'Correo a Calzados Serra Alta · PF 7512-2026 v2 · OC 900412',
    piece: {
      kind: 'email',
      title: 'Correo a Calzados Serra Alta',
      facts: [
        { id: 'from', value: 'tomas@tallernorte.example', quoted: false, reference: true, source: 'content._caseP13.piece.facts[0].value' },
        { id: 'subject', value: 'Registro PF 7512-2026 v2 / OC 900412', quoted: true, reference: false, source: 'content._caseP13.piece.facts[1].value' },
        { id: 'language', value: 'Portugués', quoted: false, reference: false, source: 'content._caseP13.piece.facts[2].value' },
      ],
      attachment: { name: 'PF_7512-2026_v2.pdf', size: '212 KB', source: 'content._caseP13.piece.attachment' },
      empty: null,
      source: 'content._caseP13.piece',
    },
    quantity: {
      total: 640,
      unit: 'pares',
      parts: [320, 200, 120],
      rows: [
        { id: 'line-1', amount: 320, reference: 'SA-4410', source: 'content.lines[0].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 1' },
        { id: 'line-2', amount: 200, reference: 'SA-4415', source: 'content.lines[1].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 2' },
        { id: 'line-3', amount: 120, reference: 'SA-5020', source: 'content.lines[2].quantity', sourceRef: 'OC_900412.pdf, p. 1, línea 3' },
      ],
      version: 'v2',
      context: 'Lista de precios 2026 v4',
      lessons: 2,
      source: 'content.lines',
    },
    sections: {
      leaves: [{ id: 'mail-out', label: 'Correo a Calzados Serra Alta', detail: null, pending: true, source: 'content._approvalEffects[0].recipient' }],
      written: [{ id: 'log', label: 'Renglón en el log del expediente 7412-2026', detail: null, pending: true, source: 'content._approvalEffects[0].written' }],
      open: [{ id: 'registration', label: 'Se espera a Calzados Serra Alta', detail: 'número de registro · recordatorio lun 1-dic 9:00', pending: null, source: 'item.doubts[0]' }],
    },
    certainty: {
      percent: 82,
      reasons: 'board:pf-7512/certeza',
      adjustment: { state: 'building', tag: 'por construir · E4' },
      source: 'content._caseP13Certainty',
    },
    history: [{ id: 'v1', at: '2026-11-24T18:10:00.000Z', label: 'Propuesta v1 · borrador del agente', source: 'item.revisions[0]' }],
    drawing: [{ id: 'd1', effectId: 'mail-out', label: 'Correo', destination: 'Calzados Serra Alta', reversible: false, source: 'content._approvalEffects[0]' }],
    decision: {
      state: 'OFFERED',
      what: '1 correo a Calzados Serra Alta. Interno: 1 renglón en el log y 1 tarea.',
      undoable: false,
      blockReason: null,
      effects: [{
        id: 'mail-out', kind: 'mail.send', label: 'Correo a Calzados Serra Alta', recipient: 'Calzados Serra Alta',
        reversible: false, written: 'Renglón en el log', source: 'content._approvalEffects[0]',
      }],
      actions: [{ id: 'approve', kind: 'approve', effect: null }],
      detail: { kind: 'item', ref: 'item-1' },
      source: 'buildApprovalPreview',
    },
    coverage: [],
  }
}
