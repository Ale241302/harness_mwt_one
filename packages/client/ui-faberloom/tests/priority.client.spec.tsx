// @vitest-environment jsdom
/**
 * E3 · W3.1 · the priority scale: system and adjustment in one row, the reason
 * visible, two gestures to reach a value, the keyboard path, the blocked state,
 * and amber only until the server returns a version.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { en as commonEn } from '@deepseek-ai/dsh-client-locale/src/locales/en.ts'
import { en } from '../src/client/locales.ts'
import { PriorityScale } from '../src/client/PriorityScale.tsx'

afterEach(cleanup)

const t = makeTranslate(en, commonEn) as never

/** Render the scale over one score. */
function renderScale(overrides: {
  system?: number | null
  adjustment?: { value: number; reason: string | null; version: number } | null
  blocked?: 'suspended' | 'archived' | null
  disabled?: boolean
  coverage?: { gaps: readonly string[]; complete: boolean }
  base?: {
    used: readonly string[]
    severity?: string | null
    dueInDays?: number | null
    valueUsd?: number | null
    points?: { severity: number; due: number; value: number }
  }
  onSave?: (value: number, reason: string | null) => Promise<{ version: number } | null>
  onClear?: () => Promise<{ version: number } | null>
} = {}) {
  const onSave = overrides.onSave ?? vi.fn(async () => ({ version: 1 }))
  const onClear = overrides.onClear ?? vi.fn(async () => ({ version: 1 }))
  const view = render(
    <PriorityScale
      system={overrides.system === undefined ? 7 : overrides.system}
      coverage={overrides.coverage}
      base={overrides.base ?? {
        used: ['severity', 'due', 'value'],
        severity: 'HIGH',
        dueInDays: 3,
        valueUsd: 18420,
        points: { severity: 6, due: 1, value: 0 },
      }}
      adjustment={overrides.adjustment ?? null}
      blocked={overrides.blocked ?? null}
      disabled={overrides.disabled ?? false}
      onSave={onSave}
      onClear={onClear}
      t={t}
    />,
  )
  return { ...view, onSave, onClear }
}

describe('priority scale', () => {
  it('shows the system value, the adjustment, and the reason without opening anything', () => {
    renderScale({ adjustment: { value: 8, reason: null, version: 2 } })

    expect(screen.getByText('System 7')).toBeTruthy()
    expect(screen.getByText('Your adjustment 8')).toBeTruthy()
    expect(screen.getByText('Priority High, due in 3 days')).toBeTruthy()
    expect(screen.getByText('Base: priority · deadline · value')).toBeTruthy()
  })

  it('reaches the scale in two gestures and saves the chosen value', async () => {
    const { onSave } = renderScale()

    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(10)
    fireEvent.click(screen.getByRole('radio', { name: '9' }))
    expect(screen.getByRole('radio', { name: '9' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => { expect(onSave).toHaveBeenCalledWith(9, null) })
    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('adjustment saved') })
  })

  it('is amber while the server did not confirm the version', async () => {
    renderScale({ onSave: async () => null })

    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    fireEvent.click(screen.getByRole('radio', { name: '8' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('pending confirmation') })
    expect(screen.queryByText(/adjustment saved/u)).toBeNull()
  })

  it('returns to the previous value when the save fails', async () => {
    renderScale({ onSave: async () => { throw new Error('offline') } })

    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    fireEvent.click(screen.getByRole('radio', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('could not be saved') })
  })

  it('walks the range with arrows and Home/End and picks with a digit', () => {
    renderScale()

    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    const group = screen.getByRole('radiogroup')

    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '8' }))
    fireEvent.keyDown(group, { key: 'End' })
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '10' }))
    fireEvent.keyDown(group, { key: 'Home' })
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '1' }))
    fireEvent.keyDown(group, { key: '0' })
    expect(screen.getByRole('radio', { name: '10' }).getAttribute('aria-checked')).toBe('true')
  })

  it('opens the optional reason with e and sends it with the adjustment', async () => {
    const { onSave } = renderScale()

    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'e' })
    const input = await screen.findByRole('textbox', { name: 'Reason (optional)' })
    expect(document.activeElement).toBe(input)
    // The panel's shortcut handler must not swallow the field's own keystrokes.
    expect(fireEvent.keyDown(input, { key: 'e' })).toBe(true)
    expect(fireEvent.keyDown(input, { key: '2' })).toBe(true)
    expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true)
    fireEvent.change(input, { target: { value: 'lo pidió Distribuidora Pacífico' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => { expect(onSave).toHaveBeenCalledWith(7, 'lo pidió Distribuidora Pacífico') })
  })

  it('closes with Escape without saving and returns focus to the score', () => {
    const { onSave } = renderScale()

    const trigger = screen.getByRole('button', { name: 'Adjust priority' })
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'Escape' })

    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(onSave).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
  })

  it('keeps a blocked item closed, with lock, chip, and one visible reason', () => {
    renderScale({ blocked: 'suspended' })

    expect(screen.getByText('Suspended')).toBeTruthy()
    expect(screen.getByText('a suspended item is not adjusted')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Adjust priority' })).toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })

  it('removes the adjustment from the menu and offers Undo afterwards', async () => {
    const onClear = vi.fn(async () => ({ version: 5 }))
    const onSave = vi.fn(async () => ({ version: 6 }))
    renderScale({
      adjustment: { value: 8, reason: 'compromiso con cliente', version: 4 },
      onClear,
      onSave,
    })

    fireEvent.click(screen.getByRole('button', { name: 'More priority actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove my adjustment' }))
    await waitFor(() => { expect(onClear).toHaveBeenCalledTimes(1) })

    fireEvent.click(screen.getByRole('button', { name: 'More priority actions' }))
    const undo = screen.getByRole('menuitem', { name: 'Undo' })
    expect(undo.hasAttribute('disabled')).toBe(false)
    fireEvent.click(undo)
    await waitFor(() => { expect(onSave).toHaveBeenCalledWith(8, 'compromiso con cliente') })
  })

  it('does not invent a value without a system calculation', () => {
    renderScale({ system: null })
    expect(screen.getByText('no calculation')).toBeTruthy()
    expect(screen.queryByText(/System/u)).toBeNull()
  })

  it('shows the coverage line when the calculation could not read a field', () => {
    renderScale({
      coverage: { gaps: ['due'], complete: false },
    })
    expect(screen.getByText('Coverage: deadline')).toBeTruthy()
  })

  it('shows a complete coverage line when the calculation read every field', () => {
    renderScale({ coverage: { gaps: [], complete: true } })
    expect(screen.getByText('Coverage: complete')).toBeTruthy()
  })

  it('keeps the controls disabled when the surface forbids writes', () => {
    renderScale({ disabled: true })
    expect(screen.getByRole('button', { name: 'Adjust priority' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'More priority actions' }).hasAttribute('disabled')).toBe(true)
  })

  it('reports the saving phase before the server answers', async () => {
    let settle: (value: { version: number } | null) => void = () => {}
    renderScale({ onSave: () => new Promise((resolve) => { settle = resolve }) })

    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('pending confirmation') })

    settle({ version: 3 })
    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('adjustment saved') })
  })

  it('asks to choose when another tab saved a different version while the scale is open', () => {
    function Harness({ version, value }: { readonly version: number; readonly value: number }) {
      return (
        <PriorityScale
          system={7}
          base={{ used: ['severity'], severity: 'HIGH', dueInDays: null, valueUsd: null, points: { severity: 6, due: 0, value: 0 } }}
          adjustment={{ value, reason: null, version }}
          blocked={null}
          onSave={async () => ({ version })}
          onClear={async () => ({ version })}
          t={t}
        />
      )
    }
    const { rerender } = render(<Harness version={4} value={8} />)
    fireEvent.click(screen.getByRole('button', { name: 'Adjust priority' }))
    rerender(<Harness version={5} value={9} />)
    expect(screen.getByRole('status').textContent).toContain('Two tabs adjusted')
  })

  it('disables the removal when the item has no adjustment', () => {
    renderScale()
    fireEvent.click(screen.getByRole('button', { name: 'More priority actions' }))
    expect(screen.getByRole('menuitem', { name: 'Remove my adjustment' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('menuitem', { name: 'Undo' }).hasAttribute('disabled')).toBe(true)
  })
})
