/**
 * The small glyphs the v3 shared pieces draw. They are outlined shapes, not an
 * icon library, and each one carries a word or an accessible name beside it so
 * color is never the only signal.
 */
import type { ReactNode } from 'react'

/** The lock drawn before a blocked label. */
export function LockGlyph({ className }: { readonly className?: string | undefined }): ReactNode {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect x="3.5" y="7" width="9" height="7" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

/**
 * The neutral check drawn on a recorded choice. It takes the text color, never
 * the success color: only a system or its evidence confirms in green.
 */
export function CheckGlyph({ className }: { readonly className?: string | undefined }): ReactNode {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="m3.4 8.4 3 3 6.2-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
