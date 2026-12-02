// @vitest-environment jsdom
/**
 * E3 · W3.1 · "Since your last visit": three counts, three lists, focus back on
 * the group that opened one, and no zeros when there is nothing to compare with.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { en as commonEn } from '@deepseek-ai/dsh-client-locale/src/locales/en.ts'
import { en } from '../src/client/locales.ts'
import { SinceLastVisit } from '../src/client/SinceLastVisit.tsx'

afterEach(cleanup)

const t = makeTranslate(en, commonEn) as never

/** A promise the test settles by hand. */
function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
  let resolve: () => void = () => {}
  const promise = new Promise<void>((done) => { resolve = done })
  return { promise, resolve }
}

describe('since your last visit', () => {
  it('formats a stored instant as today, yesterday, or a short date', () => {
    const counts = { new: 4, resolved: 2, priority: 1 }
    const { rerender } = render(<SinceLastVisit at={new Date().toISOString()} counts={counts} onOpen={async () => {}} t={t} />)
    expect(screen.getByText(/today/u)).toBeTruthy()
    rerender(<SinceLastVisit at={new Date(Date.now() - 86_400_000).toISOString()} counts={counts} onOpen={async () => {}} t={t} />)
    expect(screen.getByText(/yesterday/u)).toBeTruthy()
    rerender(<SinceLastVisit at="2026-01-01T12:00:00.000Z" counts={counts} onOpen={async () => {}} t={t} />)
    expect(screen.getByText(/Since your last visit/u)).toBeTruthy()
    expect(screen.queryByText(/2026-01-01T12:00/u)).toBeNull()
  })

  it('shows the three counts as the three links that open their lists', () => {
    const onOpen = vi.fn(async () => {})
    render(<SinceLastVisit at="ayer 18:10" counts={{ new: 4, resolved: 2, priority: 1 }} onOpen={onOpen} t={t} />)

    expect(screen.getByText('4 new')).toBeTruthy()
    expect(screen.getByText('2 resolved at the source')).toBeTruthy()
    expect(screen.getByText('1 changed priority')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See the 4 new' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review the 2 to archive' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See the 1 priority changes' })).toBeTruthy()
  })

  it('opens the chosen list and gives focus back to the group that opened it', async () => {
    const gate = deferred()
    const onOpen = vi.fn(async () => gate.promise)
    render(<SinceLastVisit at="ayer 18:10" counts={{ new: 4, resolved: 2, priority: 1 }} onOpen={onOpen} t={t} />)

    const button = screen.getByRole('button', { name: 'See the 4 new' })
    button.focus()
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledWith('new')

    gate.resolve()
    await waitFor(() => { expect(document.activeElement).toBe(button) })
  })

  it('returns focus with Escape while the list is open', async () => {
    const gate = deferred()
    render(<SinceLastVisit at="ayer 18:10" counts={{ new: 4, resolved: 2, priority: 1 }} onOpen={async () => gate.promise} t={t} />)

    const button = screen.getByRole('button', { name: 'Review the 2 to archive' })
    button.focus()
    fireEvent.click(button)
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => { expect(document.activeElement).toBe(button) })
    gate.resolve()
  })

  it('returns focus even when the list cannot open', async () => {
    render(<SinceLastVisit at="ayer 18:10" counts={{ new: 4, resolved: 2, priority: 1 }} onOpen={async () => { throw new Error('offline') }} t={t} />)

    const button = screen.getByRole('button', { name: 'See the 1 priority changes' })
    button.focus()
    fireEvent.click(button)
    await waitFor(() => { expect(document.activeElement).toBe(button) })
  })

  it('says there is no comparable visit instead of showing zeros', () => {
    render(<SinceLastVisit at={null} counts={null} onOpen={async () => {}} t={t} />)

    expect(screen.getByRole('status').textContent).toContain('no visit to compare with yet')
    expect(screen.queryByText('0 new')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps the other groups usable when one source did not answer', () => {
    render(
      <SinceLastVisit
        at="ayer 18:10"
        counts={{ new: 4, resolved: 0, priority: 1 }}
        partial
        onOpen={async () => {}}
        t={t}
      />,
    )

    expect(screen.getByText('A source did not answer; some data is missing')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See the 4 new' })).toBeTruthy()
  })
})
