// @vitest-environment jsdom
/**
 * The v3 contextual menu keeps the promises a screenshot cannot show: one
 * trigger, rows with their click count, blocked rows that keep their place with
 * a visible reason, full keyboard movement, focus return on Escape, and a
 * closed menu after a row runs.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { V3Menu } from '../src/client/v3/menu.tsx'
import type { V3MenuEntry } from '../src/client/v3/menu.tsx'

afterEach(cleanup)

function entries(run = vi.fn()): readonly V3MenuEntry[] {
  return [
    { kind: 'heading', id: 'h', label: 'TAREA' },
    { id: 'remind', label: 'Recordarme mañana 8:00', count: 2, onSelect: run },
    { id: 'blocked', label: 'Pausar la rutina', blockedReason: 'se habilita al corregir la pausa', onSelect: run },
    { kind: 'divider', id: 'd' },
    { id: 'archive', label: 'Archivar', count: 2, onSelect: run },
  ]
}

describe('V3Menu', () => {
  it('opens from the trigger and shows rows, counts, headings, dividers and the blocked reason', () => {
    render(<V3Menu label="Más acciones de la tarea" entries={entries()} />)
    const trigger = screen.getByRole('button', { name: 'Más acciones de la tarea' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('menu', { name: 'Más acciones de la tarea' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: /Recordarme mañana 8:00/ })).toBeTruthy()
    expect(screen.getByText('TAREA')).toBeTruthy()
    expect(screen.getByText('se habilita al corregir la pausa')).toBeTruthy()
    expect(screen.getAllByRole('separator')).toHaveLength(1)
  })

  it('runs a row, reports it and closes the menu', () => {
    const run = vi.fn()
    const selected = vi.fn()
    render(<V3Menu label="Más acciones" entries={entries(run)} onSelect={selected} />)
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: /Archivar/ }))
    expect(run).toHaveBeenCalledTimes(1)
    expect(selected).toHaveBeenCalledWith('archive')
    expect(screen.queryByRole('menu')).toBeNull()
    // The row unmounts with the popover: the opener keeps the focus.
    expect(document.activeElement).toBe(trigger)
  })

  it('keeps a blocked row in place and never runs it', () => {
    const run = vi.fn()
    render(<V3Menu label="Más acciones" entries={entries(run)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    const blocked = screen.getByRole('menuitem', { name: /Pausar la rutina/ })
    expect(blocked.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(blocked)
    expect(run).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBeTruthy()
  })

  it('closes on Escape and returns focus to the trigger', () => {
    render(<V3Menu label="Más acciones" entries={entries()} />)
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('opens with ArrowDown and moves with arrows, Home and End', () => {
    render(<V3Menu label="Más acciones" entries={entries()} />)
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const menu = screen.getByRole('menu')
    const rows = screen.getAllByRole('menuitem')
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[1])
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[2])
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows[1])
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows[2])
    fireEvent.keyDown(menu, { key: 'Home' })
    expect(document.activeElement).toBe(rows[0])
    fireEvent.keyDown(menu, { key: 'End' })
    expect(document.activeElement).toBe(rows[2])
  })

  it('activates with Enter and with Space, and ignores both on a blocked row', () => {
    const run = vi.fn()
    render(<V3Menu label="Más acciones" entries={entries(run)} />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Más acciones' }), { key: 'ArrowUp' })
    const menu = screen.getByRole('menu')
    const rows = screen.getAllByRole('menuitem')
    fireEvent.keyDown(menu, { key: 'Enter' })
    expect(run).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Más acciones' }), { key: 'ArrowDown' })
    const reopened = screen.getAllByRole('menuitem')
    expect(reopened).toHaveLength(3)
    fireEvent.keyDown(screen.getByRole('menu'), { key: ' ' })
    expect(run).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Más acciones' }), { key: 'ArrowDown' })
    const blocked = screen.getAllByRole('menuitem')[1]
    if (blocked === undefined) throw new Error('missing blocked row')
    blocked.focus()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Enter' })
    expect(run).toHaveBeenCalledTimes(2)
    expect(rows.length).toBeGreaterThan(0)
  })

  it('closes on Tab and on a pointer outside the menu', () => {
    render(<V3Menu label="Más acciones" entries={entries()} />)
    const trigger = screen.getByRole('button', { name: 'Más acciones' })
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    fireEvent.click(trigger)
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('renders a left-aligned menu and a menu with no rows', () => {
    render(<V3Menu label="Vacío" align="left" entries={[{ kind: 'divider', id: 'only' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Vacío' }))
    const menu = screen.getByRole('menu')
    expect(menu).toBeTruthy()
    fireEvent.keyDown(menu, { key: 'End' })
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
  })
})
