// @vitest-environment jsdom
/**
 * E3 · W3.1 · The Mesa declares an incomplete order instead of hiding the
 * unscored item behind the scored ones.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MesaOrderNotice } from '../src/client/MesaOrderNotice.tsx'

afterEach(cleanup)

describe('incomplete order declaration', () => {
  it('names how many items wait without a score', () => {
    render(<MesaOrderNotice complete={false} unscored={2} label="El orden está incompleto: {count} pedidos sin puntaje quedan al final." />)
    expect(screen.getByRole('note').textContent).toBe('El orden está incompleto: 2 pedidos sin puntaje quedan al final.')
  })

  it('stays silent when every item got a score', () => {
    render(<MesaOrderNotice complete unscored={0} label="El orden está incompleto: {count} pedidos sin puntaje quedan al final." />)
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('stays silent when the read predates the declaration', () => {
    render(<MesaOrderNotice complete={undefined} unscored={0} label="El orden está incompleto: {count} pedidos sin puntaje quedan al final." />)
    expect(screen.queryByRole('note')).toBeNull()
  })
})
