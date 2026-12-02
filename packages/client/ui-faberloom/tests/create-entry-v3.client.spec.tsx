// @vitest-environment jsdom
/**
 * F27 · Crear desde una entrada. The form names its origin with the mail's
 * monospace reference, shows the missing delivery date, and offers one filled
 * Crear; the gesture is stored before the first write, so a double click or a
 * repeated submit creates once; a Space target carries the title and nothing
 * else; Esc closes without creating and focus returns to the "Nueva tarea".
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CreateEntry } from '../src/client/v3/create-entry.tsx'
import type {
  CreateCopy, CreateEntryActions, CreateEntryData, CreateEntryInput, CreateEntryResult,
} from '../src/client/v3/create-entry.tsx'
import { es } from '../src/client/locales.ts'

afterEach(cleanup)

/** Localize one key the way the screen seat does. */
const t: CreateCopy = (key, params = {}) => {
  const raw = (es as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (_match: string, name: string) => {
    const value = params[name]
    return typeof value === 'string' || typeof value === 'number' ? String(value) : `{${name}}`
  })
}

/** The mail entry the brief draws. */
function mailData(overrides: Partial<CreateEntryData> = {}): CreateEntryData {
  return {
    origin: { kind: 'email', ref: 'mail:hilo-7766', label: 'OC 800119 de Eguisa' },
    spaces: [
      { id: 'sp-marluvas', title: 'Marluvas' },
      { id: 'sp-tecmater', title: 'Tecmater' },
    ],
    title: 'Registrar la OC 800119',
    dueGap: true,
    needs: 'registrar la OC',
    blocked: null,
    spaceId: 'sp-marluvas',
    ...overrides,
  }
}

/** A trigger plus the form, so focus return and the real gesture are exercised. */
function Harness({ data, actions }: { readonly data: CreateEntryData; readonly actions: CreateEntryActions }): ReactNode {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => { setOpen(true) }}>Nueva tarea</button>
      {open
        ? <CreateEntry t={t} data={data} actions={{ ...actions, close: () => { actions.close(); setOpen(false) } }} />
        : null}
    </>
  )
}

/** The actions with the single create stubbed for inspection. */
function actionsWith(
  create: CreateEntryActions['create'] = () => Promise.resolve({ created: true, id: 'item-9' }),
): CreateEntryActions {
  return { create, close: vi.fn() }
}

/** Open the form with one gesture. */
function openForm(data: CreateEntryData, actions: CreateEntryActions): HTMLElement {
  render(<Harness data={data} actions={actions} />)
  const trigger = screen.getByRole('button', { name: 'Nueva tarea' })
  // A real pointer press focuses the control that opened the sheet.
  trigger.focus()
  fireEvent.click(trigger)
  return trigger
}

describe('F27 · crear desde una entrada', () => {
  it('shows the origin reference, the missing date and exactly one filled Crear', () => {
    openForm(mailData(), actionsWith())

    expect(screen.getByText('mail:hilo-7766').tagName).toBe('CODE')
    expect(screen.getByText('Falta fecha de entrega')).toBeTruthy()
    expect(screen.getByText('Qué se necesita: registrar la OC')).toBeTruthy()
    const filled = screen.getAllByRole('button').filter(button => button.getAttribute('data-variant') === 'filled')
    expect(filled).toHaveLength(1)
    expect(filled[0]?.textContent).toBe('Crear')
  })

  it('creates once with the whole input and confirms it', async () => {
    const create = vi.fn<CreateEntryActions['create']>(() => Promise.resolve({ created: true, id: 'item-9' }))
    openForm(mailData(), actionsWith(create))

    fireEvent.click(screen.getByRole('button', { name: 'Crear' }))
    await waitFor(() => { expect(create).toHaveBeenCalledTimes(1) })
    expect(create).toHaveBeenCalledWith({
      target: 'order',
      kind: 'email',
      ref: 'mail:hilo-7766',
      title: 'Registrar la OC 800119',
      spaceId: 'sp-marluvas',
    } satisfies CreateEntryInput)
    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('creado una vez · enlazado al origen') })
  })

  it('does not create twice when the button is pressed again before the answer', async () => {
    let settle: (value: CreateEntryResult) => void = () => {}
    const create = vi.fn<CreateEntryActions['create']>(() => new Promise((resolve) => { settle = resolve }))
    openForm(mailData(), actionsWith(create))

    const button = screen.getByRole('button', { name: 'Crear' })
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.submit(screen.getByRole('form'))

    expect(create).toHaveBeenCalledTimes(1)
    settle({ created: true, id: 'item-9' })
    await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('creado una vez') })
  })

  it('creates a Space from a mail with the title and nothing else', async () => {
    const create = vi.fn<CreateEntryActions['create']>(() => Promise.resolve({ created: true, id: null }))
    openForm(mailData(), actionsWith(create))

    fireEvent.click(screen.getByRole('radio', { name: 'Espacio' }))
    expect(screen.getByText('crear un espacio desde un correo no activa documentos, herencia ni permisos')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }))
    await waitFor(() => { expect(create).toHaveBeenCalledTimes(1) })

    const input = create.mock.calls[0]?.[0]
    expect(input).toStrictEqual({
      target: 'space',
      kind: 'email',
      ref: 'mail:hilo-7766',
      title: 'Registrar la OC 800119',
      spaceId: null,
    })
    // No document, inheritance, permission, or member travels with the gesture.
    expect(Object.keys(input as object).sort()).toEqual(['kind', 'ref', 'spaceId', 'target', 'title'])
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('espacio creado · sin documentos ni permisos')
    })
  })

  it('creates from the keyboard through the form submit, once', async () => {
    const create = vi.fn<CreateEntryActions['create']>(() => Promise.resolve({ created: true, id: 'item-9' }))
    openForm(mailData(), actionsWith(create))

    fireEvent.change(screen.getByRole('textbox', { name: 'Título' }), { target: { value: 'Registrar la OC 800120' } })
    fireEvent.submit(screen.getByRole('form'))
    await waitFor(() => { expect(create).toHaveBeenCalledTimes(1) })
    expect(create.mock.calls[0]?.[0].title).toBe('Registrar la OC 800120')
  })

  it('closes on Esc without creating and returns focus to Nueva tarea', () => {
    const create = vi.fn<CreateEntryActions['create']>(() => Promise.resolve({ created: true, id: 'item-9' }))
    const trigger = openForm(mailData(), actionsWith(create))

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    expect(create).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('keeps a foreign origin blocked with its lock and reason', () => {
    const create = vi.fn<CreateEntryActions['create']>(() => Promise.resolve({ created: true, id: 'item-9' }))
    openForm(mailData({ blocked: 'origen ajeno o sin autoridad' }), actionsWith(create))

    expect(screen.getByText('origen ajeno o sin autoridad')).toBeTruthy()
    expect(screen.getByText('Bloqueado')).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Crear' })
    expect(button).toHaveProperty('disabled', true)
    fireEvent.click(button)
    expect(create).not.toHaveBeenCalled()
  })

  it('asks for a mail or a title and draws no Crear when the entry is empty', () => {
    openForm(mailData({ origin: null, title: '', spaceId: null }), actionsWith())
    expect(screen.getByText('elegí un correo o escribí un título')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Crear' })).toBeNull()
  })

  it('keeps the footer outside the scrolling form on a phone and docked at the bottom', () => {
    const original = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    try {
      openForm(mailData(), actionsWith())
      const docked = document.querySelector('[data-layout="phone"]')
      expect(docked).not.toBeNull()
      const form = screen.getByRole('form')
      const create = screen.getByRole('button', { name: 'Crear' })
      expect(form.contains(create)).toBe(false)
      expect(create.getAttribute('form')).toBe(form.id)
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: original })
    }
  })
})
