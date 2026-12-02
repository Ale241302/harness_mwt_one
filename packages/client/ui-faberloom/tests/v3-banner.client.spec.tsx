// @vitest-environment jsdom
/**
 * The v3 banner keeps one line, an icon plus a word so color is never the only
 * signal, only the actions valid in that state, and a blocked action with its
 * visible reason.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { V3Banner } from '../src/client/v3/banner.tsx'

afterEach(cleanup)

describe('V3Banner', () => {
  it('renders the grave state with its word, text and where line', () => {
    render(<V3Banner tone="grave" word="Grave" text="Se suspendió la rutina «Vigía de correo»" where="Mesa, siempre visible" />)
    expect(screen.getByText('Grave')).toBeTruthy()
    expect(screen.getByText(/Se suspendió la rutina/)).toBeTruthy()
    expect(screen.getByText('Mesa, siempre visible')).toBeTruthy()
    expect(screen.getByText('Grave').closest('[data-tone]')?.getAttribute('data-tone')).toBe('grave')
  })

  it('runs the filled action and keeps the rest as outline', () => {
    const first = vi.fn()
    const second = vi.fn()
    render(
      <V3Banner
        tone="warn"
        word="Por verificar"
        text="El servidor no confirmó el envío"
        actions={[
          { id: 'verify', label: 'Verificar si se envió', onClick: first },
          { id: 'cancel', label: 'Cancelar envío pendiente', kind: 'outline', onClick: second },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Verificar si se envió' }))
    expect(first).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar envío pendiente' }))
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('never runs a blocked action and shows its reason without a click', () => {
    const run = vi.fn()
    render(
      <V3Banner
        tone="warn"
        text="«Vigía de Bitácora» crea tareas repetidas"
        actions={[{ id: 'pause', label: 'Pausar', onClick: run, blockedReason: 'se habilita al corregir la pausa' }]}
      />,
    )
    const button = screen.getByRole('button', { name: /Pausar/ })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('se habilita al corregir la pausa')).toBeTruthy()
    fireEvent.click(button)
    expect(run).not.toHaveBeenCalled()
  })

  it('renders a link action and a banner with no actions', () => {
    const open = vi.fn()
    const { rerender } = render(
      <V3Banner tone="success" text="Recordatorio puesto" actions={[{ id: 'undo', label: 'Deshacer', kind: 'link', onClick: open }]} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(open).toHaveBeenCalledTimes(1)
    rerender(<V3Banner tone="neutral" text="38 sin clasificar" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
