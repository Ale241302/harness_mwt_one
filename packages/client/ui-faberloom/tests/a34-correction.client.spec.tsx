// @vitest-environment jsdom
/**
 * CA-34 tramo E4: the retained-proposal notice offers "Pedir corrección" and
 * choosing it only reports the surface; it never sends, approves, or resumes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { V3NoticeBanners } from '../src/client/v3/notice-banners.tsx'
import type { FaberLoomNoticeBanner } from '@deepseek-ai/dsh-faberloom-view/types'

afterEach(() => { cleanup() })

const BANNER: FaberLoomNoticeBanner = {
  id: 'notice-1',
  state: 'routine-contained',
  icon: 'neutral',
  text: 'La rutina quedó contenida',
  where: 'Mesa y rutina',
  itemId: 'case-1',
  actions: [
    {
      id: 'review-proposals', label: 'Revisar las 3 propuestas', filled: true, blocked: null,
      destination: { kind: 'navigate', to: 'routine' },
    },
    {
      id: 'request-correction', label: 'Pedir corrección', filled: false, blocked: null,
      destination: { kind: 'navigate', to: 'routine' },
    },
  ],
}

const LABELS = { grave: 'Grave', verify: 'Por verificar', amber: 'Pendiente', blocked: 'Bloqueado', strip: 'Avisos' }

describe('CA-34 · Pedir corrección', () => {
  it('ofrece la acción sobre las propuestas retenidas y solo navega', () => {
    const onChoose = vi.fn()
    render(<V3NoticeBanners banners={[BANNER]} labels={LABELS} onChoose={onChoose} />)
    const button = screen.getByRole('button', { name: 'Pedir corrección' })
    fireEvent.click(button)
    expect(onChoose).toHaveBeenCalledTimes(1)
    const [, action, route] = onChoose.mock.calls[0] as [FaberLoomNoticeBanner, { id: string }, { surface: string; decision: boolean }]
    expect(action.id).toBe('request-correction')
    expect(route).toEqual({ kind: 'navigate', surface: 'routine', decision: false })
  })
})
