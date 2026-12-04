/**
 * The verb an item asks for, read from its own words. It names the card action
 * and the case headline; it is a reading aid, never a permission: the board
 * still decides what can be approved.
 */
import type { FaberloomKey } from './locales.ts'

/** The four verbs a work-bench item can name. */
export type CaseVerb = 'review' | 'register' | 'upload' | 'insist'

/**
 * Read the verb from the item's declared text: its title, its priority reason
 * and its doubts. Ambiguous text asks for a plain review.
 * @param text - the item's own words.
 * @returns the verb the card and the case headline use.
 */
export function caseVerbOf(text: string): CaseVerb {
  const value = text.toLowerCase()
  if (/falta (subir|adjuntar|cargar)|re-?subir|subir (la |el |las |los )?(oc|po|documento|archivo|factura)/u.test(value)) return 'upload'
  if (/insistir|seguimiento|sin respuesta|no respondi[oó]/u.test(value)) return 'insist'
  if (/registro|registrar/u.test(value)) return 'register'
  return 'review'
}

/** Locale key of each verb. */
export const CASE_VERB_KEYS: Readonly<Record<CaseVerb, FaberloomKey>> = {
  review: 'mesa.card.review',
  register: 'mesa.verb.register',
  upload: 'mesa.verb.upload',
  insist: 'mesa.verb.insist',
}
