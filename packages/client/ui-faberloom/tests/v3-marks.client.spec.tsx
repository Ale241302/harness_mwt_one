// @vitest-environment jsdom
/**
 * The v3 marks and references keep the color rule and the unbreakable reference
 * rule visible: every state carries a word, and a reference is one monospace
 * unit that wraps only between references.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { V3Reference, V3References } from '../src/client/v3/reference.tsx'
import { V3Status } from '../src/client/v3/status.tsx'

afterEach(cleanup)

describe('V3Status', () => {
  it('renders a neutral decision, a confirmed check and an amber pending state', () => {
    const { rerender } = render(<V3Status kind="neutral">Aprobada · mié 25-nov</V3Status>)
    expect(screen.getByText('Aprobada · mié 25-nov')).toBeTruthy()
    expect(screen.getByText('Aprobada · mié 25-nov').closest('[data-state]')?.getAttribute('data-state')).toBe('neutral')
    rerender(<V3Status kind="confirmed">Hecha · confirmada jue 26-nov</V3Status>)
    expect(screen.getByText('Hecha · confirmada jue 26-nov').closest('[data-state]')?.getAttribute('data-state')).toBe('confirmed')
    rerender(<V3Status kind="pending" reason="el servidor no respondió">Por confirmar</V3Status>)
    expect(screen.getByText('el servidor no respondió')).toBeTruthy()
  })

  it('renders a half circle for por verificar and a lock with its chip and reason for blocked', () => {
    const { rerender } = render(<V3Status kind="verify">Por verificar</V3Status>)
    expect(screen.getByText('Por verificar').closest('[data-state]')?.getAttribute('data-state')).toBe('verify')
    rerender(<V3Status kind="blocked" blockedLabel="Bloqueado" reason="se habilita al corregir la pausa">Pausar</V3Status>)
    expect(screen.getByText('Bloqueado')).toBeTruthy()
    expect(screen.getByText('se habilita al corregir la pausa')).toBeTruthy()
  })

  it('renders an error mark', () => {
    render(<V3Status kind="error">Falló 10:42</V3Status>)
    expect(screen.getByText('Falló 10:42').closest('[data-state]')?.getAttribute('data-state')).toBe('error')
  })
})

describe('V3Reference', () => {
  it('renders one reference as a monospace unit', () => {
    render(<V3Reference>PF 7512-2026 v2</V3Reference>)
    const ref = screen.getByText('PF 7512-2026 v2')
    expect(ref.tagName).toBe('CODE')
    expect(ref.getAttribute('dir')).toBe('ltr')
  })

  it('separates several references and wraps only between them', () => {
    render(<V3References values={['Exp. 7412-2026', 'PF 7512-2026 v2', 'OC 900412']} />)
    expect(screen.getAllByText(/Exp\.|PF |OC /).length).toBe(3)
    expect(screen.getAllByText('·').length).toBe(2)
  })

  it('renders no separator for a single reference and nothing for an empty list', () => {
    const { rerender } = render(<V3References values={['AWB 999-1042-7730']} />)
    expect(screen.queryByText('·')).toBeNull()
    rerender(<V3References values={[]} />)
    expect(screen.queryByText(/AWB/)).toBeNull()
  })
})
