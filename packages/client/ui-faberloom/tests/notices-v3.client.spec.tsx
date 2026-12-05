// @vitest-environment jsdom
/**
 * W3.4 · avisos por estado y reasignar agente (mitad UI). The strip draws one
 * line per open notice with exactly the actions the host marked valid in that
 * state, fills only the first `[F]`, keeps a blocked action with its lock, the
 * lavender chip word and its reason, and leaves a resolved state absent after the
 * resolve followed by a re-read. A send-shaped action only names the case's
 * Decidir surface: the strip has no send capability at all. The card menu embeds
 * the flat two-gesture reassign rows in the same popover, with the current agent
 * checked in the text color, the B11 note, one change per row version, and the
 * revoked row locked with its reason.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement, useRef, useState, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FaberLoomNoticeBanner, FaberLoomNoticeBannerAction, FaberLoomReassignMenu } from '@deepseek-ai/dsh-faberloom-view/types'
import {
  V3NoticeBanners, noticeRouteOf, noticeToneOf, type NoticeBannerLabels, type NoticeRoute,
} from '../src/client/v3/notice-banners.tsx'
import { SurfaceMenu, type SurfaceMenuEntry, type SurfaceMenuRow } from '../src/client/surface-menu.tsx'
import {
  cardMenuEntriesOf, createReassignGate, reassignGroupOf, spaceMenuEntriesOf, type CardMenuActions,
} from '../src/client/panels.tsx'
import { es as locale, type FaberloomKey } from '../src/client/locales.ts'

afterEach(cleanup)

/** Interpolate one Spanish locale value, as the panel translator does. */
function t(key: FaberloomKey, params: Readonly<Record<string, string>> = {}): string {
  const raw = (locale as unknown as Record<string, string>)[key] ?? key
  return raw.replace(/\{(\w+)\}/gu, (_match, name: string) => params[name] ?? `{${name}}`)
}

/** The words the Mesa hands the strip, in Spanish. */
const LABELS: NoticeBannerLabels = {
  grave: 'Grave',
  verify: 'Por verificar',
  amber: 'Pendiente de reconciliar',
  blocked: 'Bloqueado',
  strip: 'Avisos',
}

/** One action of a fixture banner, as the catalog projects it. */
interface ActionFixture {
  readonly id: string
  readonly label: string
  readonly filled?: true
  readonly blocked?: string
  readonly to: 'case' | 'mesa' | 'routine' | 'space' | 'connection' | 'history'
  readonly decision?: true
}

/** One of the sixteen states of V3_09, as `noticeBannerFor` projects it. */
interface BannerFixture {
  readonly state: string
  readonly icon: FaberLoomNoticeBanner['icon']
  readonly text: string
  readonly where: string
  readonly actions: readonly ActionFixture[]
}

/** The sixteen states, in the brief's order (V3_09). */
const CATALOG: readonly BannerFixture[] = [
  {
    state: 'incident',
    icon: 'grave',
    text: 'Se suspendió la rutina «Vigía de correo» · 3 propuestas retenidas sin enviar',
    where: 'Mesa, siempre visible · la contención es automática',
    actions: [{ id: 'view-details', label: 'Ver qué pasó', filled: true, to: 'case' }],
  },
  {
    state: 'routine-repeat',
    icon: 'warning',
    text: '«Vigía de Bitácora» crea tareas repetidas',
    where: 'Mesa y página de la rutina · pausa habilitada',
    actions: [
      { id: 'pause', label: 'Pausar', filled: true, to: 'routine' },
      { id: 'view-failure', label: 'Ver dónde falla', to: 'routine' },
    ],
  },
  {
    state: 'routine-repeat-blocked',
    icon: 'warning',
    text: '«Vigía de Bitácora» crea tareas repetidas',
    where: 'Mesa y página de la rutina',
    actions: [
      { id: 'pause', label: 'Pausar', blocked: 'se habilita al corregir la pausa', to: 'routine' },
      { id: 'view-failure', label: 'Ver dónde falla', to: 'routine' },
    ],
  },
  {
    state: 'routine-contained',
    icon: 'neutral',
    text: '«Vigía de correo» está contenida desde sáb 28-nov 10:52',
    where: 'Mesa y rutina',
    actions: [{ id: 'review-proposals', label: 'Revisar las 3 propuestas', filled: true, to: 'routine' }],
  },
  {
    state: 'send-unverified',
    icon: 'verify',
    text: 'El servidor no confirmó el envío a Camila Torres · PF 7521-2026',
    where: 'Caso y Mesa · el plazo de cancelar sigue abierto',
    actions: [
      { id: 'verify-sent', label: 'Verificar si se envió', filled: true, to: 'case' },
      { id: 'cancel-send', label: 'Cancelar envío pendiente', to: 'case', decision: true },
    ],
  },
  {
    state: 'reconcile-pending',
    icon: 'amber',
    text: 'El correo a Calzados Serra Alta salió (Confirmado 10:40); falló el renglón del resultado en el log',
    where: 'Caso y Mesa · lo confirmado nunca se reenvía',
    actions: [{ id: 'reconcile', label: 'Reconciliar', filled: true, to: 'case' }],
  },
  {
    state: 'reminder-confirmed',
    icon: 'success',
    text: 'Recordatorio puesto: mañana 8:00 · Confirmado',
    where: 'después de cualquier ajuste',
    actions: [{ id: 'undo', label: 'Deshacer', to: 'history' }],
  },
  {
    state: 'since-last-visit',
    icon: 'neutral',
    text: 'Desde tu última visita (ayer 18:10): 4 nuevas · 2 resueltas en la fuente · 1 cambió de prioridad',
    where: 'cabecera de la Mesa',
    actions: [{ id: 'see-new', label: 'Ver nuevas', to: 'mesa' }],
  },
  {
    state: 'unclassified',
    icon: 'neutral',
    text: '38 sin clasificar',
    where: 'Mesa',
    actions: [{ id: 'classify', label: 'Clasificar', to: 'mesa' }],
  },
  {
    state: 'no-space',
    icon: 'neutral',
    text: '212 sin espacio',
    where: 'Mesa · se confirma fila por fila',
    actions: [{ id: 'confirm-spaces', label: 'Confirmar espacios', to: 'mesa' }],
  },
  {
    state: 'price-list-arrived',
    icon: 'neutral',
    text: 'Llegó la Lista de precios 2027 v1 · sin activar',
    where: 'página del espacio y caso que la usaría',
    actions: [{ id: 'compare-active', label: 'Comparar con la vigente', to: 'space' }],
  },
  {
    state: 'connection-failed',
    icon: 'error',
    text: 'Portal del fabricante · Falló 10:42 · Último estado correcto: vie 27-nov 18:05',
    where: 'solo donde esa lectura alimenta la decisión',
    actions: [{ id: 'retry-connection', label: 'Reintentar la conexión', filled: true, to: 'connection' }],
  },
  {
    state: 'connection-context',
    icon: 'neutral',
    text: 'No se pudo leer el Portal del fabricante (10:42); es contexto: Aprobar sigue habilitado',
    where: 'respaldo del caso',
    actions: [{ id: 'see-detail', label: 'Ver detalle', to: 'connection' }],
  },
  {
    state: 'teaching-candidate',
    icon: 'neutral',
    text: 'Lección candidata en «Vigía de Bitácora»',
    where: 'página de la rutina y Mesa',
    actions: [{ id: 'review-teaching', label: 'Revisar', to: 'routine' }],
  },
  {
    state: 'foreign-request',
    icon: 'neutral',
    text: 'Taller Norte pide a Calzados Serra Alta el total facturado de noviembre',
    where: 'Mesa · pedido de otro espacio',
    actions: [{ id: 'review-request', label: 'Revisar el pedido', filled: true, to: 'space' }],
  },
  {
    state: 'context-pending',
    icon: 'neutral',
    text: 'Contexto pendiente: Lista de precios 2027 v1 · Cambio propuesto a la rutina «Conciliación de cobros»',
    where: 'Mesa · antes vivían en Approvals',
    actions: [{ id: 'review-context', label: 'Revisar', to: 'mesa' }],
  },
]

/** Project one fixture as the host does. */
function bannerOf(fixture: BannerFixture): FaberLoomNoticeBanner {
  return {
    state: fixture.state,
    icon: fixture.icon,
    text: fixture.text,
    where: fixture.where,
    actions: fixture.actions.map(action => ({
      id: action.id,
      label: action.label,
      filled: action.filled === true,
      blocked: action.blocked === undefined ? null : { lock: true, reason: action.blocked },
      destination: {
        kind: 'navigate',
        to: action.to,
        ...action.decision === true ? { decision: true as const } : {},
      },
    })),
  }
}

/** Render one banner alone, as the strip does. */
function renderStrip(banners: readonly FaberLoomNoticeBanner[], onChoose = vi.fn()): ReactElement {
  return <V3NoticeBanners banners={banners} labels={LABELS} onChoose={onChoose} />
}

describe('aviso por estado · V3_09', () => {
  it('draws each of the sixteen states with its text, its where line and exactly its valid actions', () => {
    for (const fixture of CATALOG) {
      const { unmount } = render(renderStrip([bannerOf(fixture)]))
      expect(screen.getByRole('list', { name: LABELS.strip })).toBeTruthy()
      expect(screen.getByText(fixture.text)).toBeTruthy()
      expect(screen.getByText(fixture.where)).toBeTruthy()
      expect(screen.getAllByRole('button').map(button => button.textContent?.trim())).toEqual(
        fixture.actions.map(action => action.label),
      )
      expect(document.querySelector('[data-notice-state]')?.getAttribute('data-notice-state')).toBe(fixture.state)
      unmount()
    }
  })

  it('leaves an action the state does not offer absent', () => {
    render(renderStrip([bannerOf(CATALOG[0] as BannerFixture)]))
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Ver qué pasó' })).toBeTruthy()
    // Containing an incident is not an action, and Pausar belongs to a routine.
    expect(screen.queryByRole('button', { name: /Contener|Pausar|Reconciliar/u })).toBeNull()
  })

  it('keeps a blocked action in place with its lock, the lavender chip word and its reason, and never runs it', () => {
    const onChoose = vi.fn()
    const blocked = CATALOG.find(fixture => fixture.state === 'routine-repeat-blocked') as BannerFixture
    render(renderStrip([bannerOf(blocked)], onChoose))
    const pause = screen.getByRole('button', { name: /Pausar/u })
    expect(pause.getAttribute('aria-disabled')).toBe('true')
    expect(pause.querySelector('svg')).toBeTruthy()
    expect(screen.getByText('se habilita al corregir la pausa')).toBeTruthy()
    expect(screen.getByText(LABELS.blocked)).toBeTruthy()
    expect(pause.getAttribute('data-variant')).toBe('outline')
    fireEvent.click(pause)
    expect(onChoose).not.toHaveBeenCalled()
    // The other action of the same state still runs.
    fireEvent.click(screen.getByRole('button', { name: 'Ver dónde falla' }))
    expect(onChoose).toHaveBeenCalledTimes(1)
  })

  it('routes a routine failure to the routine surface and never to an effect', () => {
    const repeat = CATALOG.find(fixture => fixture.state === 'routine-repeat') as BannerFixture
    const actions = bannerOf(repeat).actions
    // CA-06: Pausar and Ver dónde falla cost one gesture and both land on the
    // routine; neither carries an approval, a send, or an execution.
    expect(actions.map(action => noticeRouteOf(action))).toEqual([
      { kind: 'navigate', surface: 'routine', decision: false },
      { kind: 'navigate', surface: 'routine', decision: false },
    ])
  })

  it('fills only the first [F] action, and none where the brief marks none', () => {
    for (const fixture of CATALOG) {
      const { unmount } = render(renderStrip([bannerOf(fixture)]))
      const filled = document.querySelectorAll('[data-variant="filled"]')
      const marked = fixture.actions.filter(action => action.filled === true)
      expect(filled).toHaveLength(marked.length > 0 ? 1 : 0)
      if (marked.length > 0) expect(filled[0]?.textContent?.trim()).toBe(marked[0]?.label)
      unmount()
    }
    // A host that marked two still paints one primary control.
    const twice = bannerOf({
      state: 'incident',
      icon: 'grave',
      text: 'dos rellenas',
      where: 'prueba',
      actions: [
        { id: 'a', label: 'Primera', filled: true, to: 'case' },
        { id: 'b', label: 'Segunda', filled: true, to: 'case' },
      ],
    })
    render(renderStrip([twice]))
    expect(document.querySelectorAll('[data-variant="filled"]')).toHaveLength(1)
  })

  it('shows a word only where the brief prints one, and the icon role keeps its tone', () => {
    const grave = CATALOG[0] as BannerFixture
    const { unmount } = render(renderStrip([bannerOf(grave)]))
    expect(screen.getByText('Grave')).toBeTruthy()
    expect(document.querySelector('[data-tone="grave"]')).toBeTruthy()
    unmount()

    const verify = CATALOG.find(fixture => fixture.state === 'send-unverified') as BannerFixture
    const amber = CATALOG.find(fixture => fixture.state === 'reconcile-pending') as BannerFixture
    render(renderStrip([bannerOf(verify), bannerOf(amber)]))
    expect(screen.getByText('Por verificar')).toBeTruthy()
    expect(screen.getByText('Pendiente de reconciliar')).toBeTruthy()
    // A plain warning prints no word, so the tone carries it.
    expect(noticeToneOf('warning')).toBe('warn')
    expect(document.querySelectorAll('[data-tone="verify"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-tone="amber"]')).toHaveLength(1)
  })

  it('renders nothing once no state is open', () => {
    render(renderStrip([]))
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('aviso · resolverse', () => {
  it('calls the resolve path, re-reads, and the state is gone from the strip', async () => {
    const calls: string[] = []
    const resolve = vi.fn(async () => { calls.push('resolve') })
    const reload = vi.fn(async () => { calls.push('reload'); return [] as readonly FaberLoomNoticeBanner[] })

    /** The screen around the strip: resolve the state, then re-read the open ones. */
    function Screen(): ReactElement {
      const [banners, setBanners] = useState<readonly FaberLoomNoticeBanner[]>([bannerOf(CATALOG[0] as BannerFixture)])
      return (
        <V3NoticeBanners
          banners={banners}
          labels={LABELS}
          onChoose={() => {
            void (async () => {
              await resolve()
              setBanners(await reload())
            })()
          }}
        />
      )
    }

    render(<Screen />)
    expect(screen.getByText(/Se suspendió la rutina/u)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver qué pasó' }))
    await waitFor(() => { expect(screen.queryByText(/Se suspendió la rutina/u)).toBeNull() })
    expect(resolve).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(calls).toEqual(['resolve', 'reload'])
  })
})

describe('aviso · «sí, mandalo»', () => {
  it('routes to the case with Decidir and never calls a send', () => {
    const send = vi.fn()
    const routes: NoticeRoute[] = []
    const banner = bannerOf({
      state: 'send-unverified',
      icon: 'verify',
      text: 'El servidor no confirmó el envío a Camila Torres · PF 7521-2026',
      where: 'Caso y Mesa · el plazo de cancelar sigue abierto',
      actions: [{ id: 'send', label: 'Sí, mandalo', filled: true, to: 'case', decision: true }],
    })

    // The strip has no send capability: the only callback is the route. The
    // extra `onSend` is handed in on purpose to prove the component ignores it.
    const action = banner.actions[0] as FaberLoomNoticeBannerAction
    expect(noticeRouteOf(action)).toEqual({ kind: 'navigate', surface: 'case', decision: true })

    render(createElement(V3NoticeBanners, {
      banners: [banner],
      labels: LABELS,
      onChoose: (_banner: FaberLoomNoticeBanner, _action: FaberLoomNoticeBannerAction, route: NoticeRoute) => {
        routes.push(route)
      },
      onSend: send,
    } as never))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, mandalo' }))
    expect(send).not.toHaveBeenCalled()
    expect(routes).toEqual([{ kind: 'navigate', surface: 'case', decision: true }])
  })

  it('never projects an effect destination: every action of every state is a navigation', () => {
    for (const fixture of CATALOG) {
      for (const action of bannerOf(fixture).actions) {
        const route = noticeRouteOf(action)
        expect(route.kind).toBe('navigate')
        expect(route.surface).not.toBe('send')
        expect(route.decision).toBe(action.destination.decision === true)
      }
    }
    // An unknown surface falls back to the Mesa instead of inventing one.
    expect(noticeRouteOf({
      id: 'x',
      label: 'x',
      filled: false,
      blocked: null,
      destination: { kind: 'navigate', to: 'nothing' },
    })).toEqual({ kind: 'navigate', surface: 'mesa', decision: false })
  })
})

/** The flat menu the board builds for one item, with a revoked agent. */
const MENU: FaberLoomReassignMenu = {
  title: 'Reasignar agente · solo esta tarea',
  note: 'No cambia la definición del agente',
  flat: true,
  gestures: 2,
  rows: [
    {
      agentId: 'agent-current',
      label: 'Agente de Calzados Serra Alta (actual)',
      current: true,
      check: 'neutral',
      gestures: 0,
      blocked: null,
    },
    {
      agentId: 'agent-shipments',
      label: 'Agente de embarques de Calzados Serra Alta',
      current: false,
      check: null,
      gestures: 2,
      blocked: null,
    },
    {
      agentId: 'agent-revoked',
      label: 'Agente viejo de Calzados Serra Alta',
      current: false,
      check: null,
      gestures: 2,
      blocked: { code: 'AGENT_REVOKED', lock: true, reason: 'El agente fue revocado; no se puede asignar.' },
    },
  ],
}

/** The card menu with the reassign group embedded. */
function entriesWithReassign(choose: (agentId: string) => void): readonly SurfaceMenuEntry[] {
  const actions: CardMenuActions = {
    openPriority: vi.fn(),
    openAgent: vi.fn(),
    archive: vi.fn(),
    pauseRoutine: vi.fn(),
  }
  return cardMenuEntriesOf(t, null, actions, { menu: MENU, choose })
}

/** The accessible name of one reassign row: the label plus its click count. */
function rowName(row: FaberLoomReassignMenu['rows'][number]): RegExp {
  return new RegExp(row.label.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u')
}

describe('reasignar agente · B11', () => {
  it('reaches the other agent in two gestures, inside the same flat menu', () => {
    const choose = vi.fn()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={entriesWithReassign(choose)} />)
    const trigger = screen.getByRole('button', { name: t('mesa.card.more') })
    // Gesture one: open the card menu.
    fireEvent.click(trigger)
    // The list is flat: one popover, no nested menu.
    expect(screen.getAllByRole('menu')).toHaveLength(1)
    const group = screen.getByRole('group', { name: MENU.title })
    expect(group.getAttribute('aria-label')).toBe(MENU.title)
    // Gesture two: choose the other agent.
    fireEvent.click(screen.getByRole('menuitem', { name: rowName(MENU.rows[1] as FaberLoomReassignMenu['rows'][number]) }))
    expect(choose).toHaveBeenCalledTimes(1)
    expect(choose).toHaveBeenCalledWith('agent-shipments')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('checks the current agent in neutral, prints "(actual)" and costs no gesture', () => {
    const choose = vi.fn()
    const group = reassignGroupOf({ menu: MENU, choose }, t)
    const current = group.rows[0]
    if (current === undefined || current.kind === 'disclosure') throw new Error('expected the current agent row')
    expect(current.check).toBe('neutral')
    expect(current.blockedReason).toBeUndefined()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={entriesWithReassign(choose)} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') }))
    const row = screen.getByRole('menuitem', { name: /\(actual\)/u })
    expect(row.getAttribute('data-check')).toBe('neutral')
    expect(row.querySelector('svg')).toBeTruthy()
    // The current agent shows no click count; the other agent shows its two.
    expect(within(row).queryByText('2')).toBeNull()
    const other = screen.getByRole('menuitem', { name: rowName(MENU.rows[1] as FaberLoomReassignMenu['rows'][number]) })
    expect(within(other).getByText('2')).toBeTruthy()
    fireEvent.click(row)
    expect(choose).not.toHaveBeenCalled()
  })

  it('shows the B11 note under the rows and adds no nested menu', () => {
    render(<SurfaceMenu label={t('mesa.card.more')} entries={entriesWithReassign(vi.fn())} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') }))
    expect(screen.getByText('No cambia la definición del agente')).toBeTruthy()
    const group = screen.getByRole('group', { name: MENU.title })
    expect(within(group).getAllByRole('menuitem')).toHaveLength(3)
    expect(screen.getAllByRole('menu')).toHaveLength(1)
    // The card rows this build shows, plus the three reassign stops that
    // replaced the plain "Reasignar agente" row.
    expect(screen.getAllByRole('menuitem')).toHaveLength(8)
  })

  it('keeps a revoked agent in place with its lock and reason, and cannot choose it', () => {
    const choose = vi.fn()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={entriesWithReassign(choose)} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') }))
    // The agents the reader cannot pick wait behind their own disclosure.
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(t('mesa.reassign.unavailable'), 'u') }))
    const revoked = screen.getByRole('menuitem', { name: /Agente viejo de Calzados Serra Alta/u })
    expect(revoked.getAttribute('aria-disabled')).toBe('true')
    expect(revoked.querySelector('svg')).toBeTruthy()
    expect(within(revoked).getByText('El agente fue revocado; no se puede asignar.')).toBeTruthy()
    fireEvent.click(revoked)
    expect(choose).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBeTruthy()
  })

  it('folds the long tail and the unavailable agents into disclosures', () => {
    const available = Array.from({ length: 8 }, (_, index) => ({
      agentId: `agent-${String(index)}`,
      label: `Agente ${String(index)}`,
      current: index === 0,
      check: null,
      gestures: 2,
      blocked: null,
    }))
    const menu: FaberLoomReassignMenu = {
      ...MENU,
      rows: [
        ...available,
        {
          agentId: 'agent-revoked',
          label: 'Agente revocado',
          current: false,
          check: null,
          gestures: 2,
          blocked: { code: 'AGENT_REVOKED', lock: true, reason: 'El agente fue revocado; no se puede asignar.' },
        },
      ],
    }
    const group = reassignGroupOf({ menu, choose: vi.fn() }, t)
    render(<SurfaceMenu label={t('mesa.card.more')} entries={[group]} />)
    fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') }))
    // Current plus three common choices plus the two disclosures.
    expect(screen.getAllByRole('menuitem')).toHaveLength(6)
    expect(screen.queryByRole('menuitem', { name: /Agente 7/u })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(t('mesa.reassign.more'), 'u') }))
    expect(screen.getByRole('menuitem', { name: /Agente 7/u })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: new RegExp(t('mesa.reassign.unavailable'), 'u') })).toBeTruthy()
  })

  it('records one change per row version, even when the gesture repeats', () => {
    const write = vi.fn()
    const gate = createReassignGate()

    /** The card as the Mesa drives it: the gate decides whether the write runs. */
    function Card({ version }: { readonly version: number }): ReactElement {
      const claimed = useRef(gate)
      return (
        <SurfaceMenu
          label={t('mesa.card.more')}
          entries={entriesWithReassign((agentId) => {
            if (claimed.current.claim('item-1', version)) write('item-1', agentId, version)
          })}
        />
      )
    }

    render(<Card version={3} />)
    const otherRow = (): HTMLElement => screen.getByRole('menuitem', {
      name: rowName(MENU.rows[1] as FaberLoomReassignMenu['rows'][number]),
    })
    const open = (): void => { fireEvent.click(screen.getByRole('button', { name: t('mesa.card.more') })) }
    open()
    fireEvent.click(otherRow())
    // The same gesture again, on the same row version.
    open()
    fireEvent.click(otherRow())
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith('item-1', 'agent-shipments', 3)
  })

  it('accepts one change for a new row version, and frees a version that recorded nothing', () => {
    const gate = createReassignGate()
    expect(gate.claim('item-1', 3)).toBe(true)
    expect(gate.claim('item-1', 3)).toBe(false)
    expect(gate.claim('item-1', 4)).toBe(true)
    gate.release('item-1', 4)
    expect(gate.claim('item-1', 4)).toBe(true)
  })

  it('walks the flat rows with the arrows, chooses with Enter and returns focus to the opener with Escape', () => {
    const choose = vi.fn()
    render(<SurfaceMenu label={t('mesa.card.more')} entries={entriesWithReassign(choose)} />)
    const trigger = screen.getByRole('button', { name: t('mesa.card.more') })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const menu = screen.getByRole('menu')
    const rows = screen.getAllByRole('menuitem')
    expect(document.activeElement).toBe(rows[0])
    // Walk into the group: three reminders and priority, then the current
    // agent, then the other agent.
    for (let step = 0; step < 5; step += 1) fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows[5])
    fireEvent.keyDown(menu, { key: 'Enter' })
    expect(choose).toHaveBeenCalledWith('agent-shipments')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})

describe('Conversar · misma sesión y misma autoridad', () => {
  it('keeps Conversar out of the card menu, so no card opens a second door', () => {
    const actions: CardMenuActions = {
      openPriority: vi.fn(),
      openAgent: vi.fn(),
      archive: vi.fn(),
      pauseRoutine: vi.fn(),
    }
    const labels = cardMenuEntriesOf(t, null, actions)
      .flatMap(entry => (entry.kind === 'group' ? entry.rows : entry.kind === 'row' || entry.kind === undefined ? [entry] : []))
      .map(entry => ('label' in entry ? entry.label : ''))
    expect(labels.some(label => /conversar|chat/iu.test(label))).toBe(false)
  })

  it('routes the Space menu row to the space conversation the page already owns', () => {
    const chat = vi.fn()
    const entries = spaceMenuEntriesOf(t, { chat, configure: vi.fn() })
    const row = entries.find((entry): entry is SurfaceMenuRow => entry.kind === undefined && entry.id === 'chat')
    expect(row?.label).toBe(t('spaces.menu.chat'))
    row?.onSelect()
    expect(chat).toHaveBeenCalledTimes(1)
  })
})
