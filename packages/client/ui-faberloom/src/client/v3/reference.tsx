/**
 * References such as Exp., PF, OC, AWB and NF. Each one is a monospace unit that
 * never breaks or truncates; the line may wrap only between references, at the
 * separator.
 */
import { Fragment } from 'react'
import type { ReactNode } from 'react'
import clsx from 'clsx'
import css from './reference.module.css'

/** One unbreakable reference. */
export function V3Reference({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <code className={clsx(css.ref, className)} dir="ltr">
      {children}
    </code>
  )
}

/**
 * Render a list of references separated by " · ". The list wraps between
 * references; a reference never wraps inside itself.
 * @param props.values - the references, in order.
 * @param props.className - optional class for the line.
 * @returns the reference line.
 */
export function V3References({ values, className }: { readonly values: readonly string[]; readonly className?: string }) {
  return (
    <span className={clsx(css.line, className)}>
      {values.map((value, index) => (
        <Fragment key={`${String(index)}-${value}`}>
          {index === 0 ? null : <span className={css.sep} aria-hidden="true"> · </span>}
          <V3Reference>{value}</V3Reference>
        </Fragment>
      ))}
    </span>
  )
}
