/**
 * The card the floating conversation can carry over a mail or a draft. A task
 * chat shares the float, so it must clear that card before it opens: a stale
 * offer from an email conversation does not belong to the task.
 */
const FLOAT_SUGGESTION_KEY = 'faberloom.mail.suggestion'

/** Event the floating conversation listens to when the card changes. */
const FLOAT_SUGGESTION_EVENT = 'faberloom:mail-suggestion'

/** Remove the card a previous mail or draft chat left over the float. */
export function clearFloatSuggestion(): void {
  try {
    localStorage.removeItem(FLOAT_SUGGESTION_KEY)
  } catch {
    // A blocked storage only leaves the card data behind.
  }
  window.dispatchEvent(new Event(FLOAT_SUGGESTION_EVENT))
}
