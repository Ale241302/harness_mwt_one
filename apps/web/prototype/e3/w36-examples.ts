/**
 * Data for the W3.6 capture routes. Each object is the exact model its surface
 * takes, filled with the rows the fichas and canvases draw, so the captures show
 * the components the product ships and not a second mock.
 */
import type { ConfirmSpaceDestination, ConfirmSpaceRow } from '../../../../packages/client/ui-faberloom/src/client/v3/confirm-spaces.tsx'
import type { CreateEntryData } from '../../../../packages/client/ui-faberloom/src/client/v3/create-entry.tsx'
import type { ReminderData } from '../../../../packages/client/ui-faberloom/src/client/v3/reminder-sheet.tsx'
import type { ReviewRow } from '../../../../packages/client/ui-faberloom/src/client/v3/review-together.tsx'

const NOW = '2026-12-02T12:00:00.000Z'

/**
 * The reminder sheet over one order.
 * @param variant - which state the capture shows.
 * @returns the sheet's data.
 */
export function reminderExample(variant: 'empty' | 'suspended' | 'set'): ReminderData {
  return {
    itemId: 'item-1',
    title: 'Confirmar cantidades con Eguisa · OC 800119',
    rowVersion: 4,
    reminder: variant === 'set' ? { at: '2026-12-03T14:00:00.000Z', confirmed: true } : null,
    block: null,
    state: variant === 'suspended' ? 'suspended' : 'open',
    now: NOW,
    preset: variant === 'empty' ? 'tomorrow' : null,
  }
}

/**
 * The together review over the four results plus one blocked row.
 * @returns the rows.
 */
export function reviewExample(): readonly ReviewRow[] {
  const base = {
    where: 'Tecmater · embarque 3',
    version: 'v1',
    decision: 'allow' as const,
    expected: { rowVersion: 2, artifactVersion: 1, artifactHash: 'h1' },
  }
  return [
    {
      ...base,
      id: 'r1',
      title: 'Registro del embarque 1',
      state: 'ready',
      block: null,
      warning: null,
      result: { kind: 'approved', version: 'v1' },
    },
    {
      ...base,
      id: 'r2',
      title: 'Registro del embarque 2',
      state: 'pending-verification',
      block: null,
      warning: null,
    },
    {
      ...base,
      id: 'r3',
      title: 'Registro del embarque 3',
      state: 'ready',
      block: null,
      warning: null,
      register: true,
    },
    {
      ...base,
      id: 'r4',
      title: 'Registro del embarque 4',
      state: 'warning',
      block: null,
      warning: { code: 'DOUBT', text: 'El plazo del embarque 3 no está confirmado.', confirmation: 'el plazo del embarque 3' },
    },
    {
      ...base,
      id: 'r5',
      title: 'Registro del embarque 5',
      state: 'blocked',
      block: { code: 'ROW_SUSPENDED', lock: true, reason: 'El pedido está suspendido; no se aprueba.' },
      warning: null,
      decision: 'skip',
      expected: null,
    },
  ]
}

export const SPACES_DESTINATIONS: readonly ConfirmSpaceDestination[] = [
  { id: 'sp-marluvas', title: 'Marluvas', signals: ['marluvas'] },
  { id: 'sp-tecmater', title: 'Tecmater', signals: ['tecmater'] },
  { id: 'sp-paso-firme', title: 'Paso Firme', signals: [] },
]

/**
 * The ten orders without a Space; the third carries Marluvas and lands on Tecmater.
 * @returns the rows.
 */
export function spacesExample(): readonly ConfirmSpaceRow[] {
  return Array.from({ length: 10 }, (_value, index) => {
    const n = index + 1
    return {
      id: `r${String(n)}`,
      title: `OC 8001${String(10 + n)} · Distribuidora Pacífico`,
      signal: 'marluvas',
      proposedSpaceId: n === 3 ? 'sp-tecmater' : 'sp-marluvas',
      rowVersion: n,
    }
  })
}

/**
 * The mail entry the canvas draws.
 * @returns the form's data.
 */
export function createExample(): CreateEntryData {
  return {
    origin: { kind: 'email', ref: 'mail:hilo-7766', label: 'OC 800119 de Eguisa' },
    spaces: [
      { id: 'sp-marluvas', title: 'Marluvas' },
      { id: 'sp-tecmater', title: 'Tecmater' },
      { id: 'sp-paso-firme', title: 'Paso Firme' },
    ],
    title: 'Registrar la OC 800119',
    dueGap: true,
    needs: 'registrar la OC',
    blocked: null,
    spaceId: 'sp-marluvas',
  }
}
