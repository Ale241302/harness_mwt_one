/** The card verb is read from the item's own words, never invented. */
import { describe, expect, it } from 'vitest'
import { caseVerbOf } from '../src/client/case-verb.ts'

describe('caseVerbOf', () => {
  it.each([
    ['Falta subir la OC/PO: PF 2505-2026 · PO IyC 004-2026', 'upload'],
    ['Recepción y Registro de BL para PF 2488-2026 (PO 505244)', 'register'],
    ['Falta la ETA y el seguimiento del tránsito: 41 días sin carrier ni tracking', 'insist'],
    ['Cobranza sin conciliar: saldo del cliente pendiente', 'review'],
  ] as const)('reads %s as %s', (text, verb) => {
    expect(caseVerbOf(text)).toBe(verb)
  })
})
