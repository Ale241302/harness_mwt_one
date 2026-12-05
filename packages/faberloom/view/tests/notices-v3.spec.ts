/**
 * W3.4 / V3_09 · notice validity per state.
 *
 * The sixteen banners of the catalog are checked one by one: their icon role,
 * the copy, the grey line, and exactly the actions valid in that state. An
 * invalid action is absent instead of disabled; a blocked one keeps its place
 * with a lock and a reason. Nothing sends: "sí, mandalo" and every send-shaped
 * action lead to the case's Decidir surface. A resolved state dismisses its
 * banner.
 */
import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { MemoryMediaPool, MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import FaberLoomNotices, {
  NOTICE_BANNER_STATES,
  assertNoticeActionValid,
  noticeActionDestination,
  noticeActionIds,
  noticeActionIsValid,
  noticeBannerFor,
  noticeDismissed,
  noticeRecord,
  type NoticeBannerState,
  type NoticeBanner,
} from '@deepseek-ai/dsh-faberloom-notices'

const OWNER = 'alvaro@muitowork.com'

/** One expected banner from the V3_09 brief. */
interface ExpectedBanner {
  readonly state: NoticeBannerState
  readonly icon: NoticeBanner['icon']
  readonly text: string
  readonly where: string
  readonly actions: readonly string[]
  /** The action marked `[F]`, or null when the brief marks none. */
  readonly filled: string | null
}

/** The sixteen banners, in the brief's order, with its exact copy. */
const BANNERS: readonly ExpectedBanner[] = [
  {
    state: 'incident',
    icon: 'grave',
    text: 'Se suspendió la rutina «Vigía de correo» · 3 propuestas retenidas sin enviar',
    where: 'Mesa, siempre visible · la contención es automática',
    actions: ['view-details'],
    filled: 'view-details',
  },
  {
    state: 'routine-repeat',
    icon: 'warning',
    text: '«Vigía de Bitácora» crea tareas repetidas',
    where: 'Mesa y página de la rutina · pausa habilitada',
    actions: ['pause', 'view-failure'],
    filled: 'pause',
  },
  {
    state: 'routine-repeat-blocked',
    icon: 'warning',
    text: '«Vigía de Bitácora» crea tareas repetidas',
    where: 'Mesa y página de la rutina',
    actions: ['pause', 'view-failure'],
    filled: null,
  },
  {
    state: 'routine-contained',
    icon: 'neutral',
    text: '«Vigía de correo» está contenida desde sáb 28-nov 10:52',
    where: 'Mesa y rutina',
    actions: ['review-proposals', 'request-correction'],
    filled: 'review-proposals',
  },
  {
    state: 'send-unverified',
    icon: 'verify',
    text: 'El servidor no confirmó el envío a Camila Torres · PF 7521-2026',
    where: 'Caso y Mesa · el plazo de cancelar sigue abierto',
    actions: ['verify-sent', 'cancel-send'],
    filled: 'verify-sent',
  },
  {
    state: 'reconcile-pending',
    icon: 'amber',
    text: 'El correo a Calzados Serra Alta salió (Confirmado 10:40); falló el renglón del resultado en el log',
    where: 'Caso y Mesa · lo confirmado nunca se reenvía',
    actions: ['reconcile'],
    filled: 'reconcile',
  },
  {
    state: 'reminder-confirmed',
    icon: 'success',
    text: 'Recordatorio puesto: mañana 8:00 · Confirmado',
    where: 'después de cualquier ajuste',
    actions: ['undo'],
    filled: null,
  },
  {
    state: 'since-last-visit',
    icon: 'neutral',
    text: 'Desde tu última visita (ayer 18:10): 4 nuevas · 2 resueltas en la fuente · 1 cambió de prioridad',
    where: 'cabecera de la Mesa',
    actions: ['see-new'],
    filled: null,
  },
  {
    state: 'unclassified',
    icon: 'neutral',
    text: '38 sin clasificar',
    where: 'Mesa',
    actions: ['classify'],
    filled: null,
  },
  {
    state: 'no-space',
    icon: 'neutral',
    text: '212 sin espacio',
    where: 'Mesa · se confirma fila por fila',
    actions: ['confirm-spaces'],
    filled: null,
  },
  {
    state: 'price-list-arrived',
    icon: 'neutral',
    text: 'Llegó la Lista de precios 2027 v1 · sin activar',
    where: 'página del espacio y caso que la usaría',
    actions: ['compare-active'],
    filled: null,
  },
  {
    state: 'connection-failed',
    icon: 'error',
    text: 'Portal del fabricante · Falló 10:42 · Último estado correcto: vie 27-nov 18:05',
    where: 'solo donde esa lectura alimenta la decisión',
    actions: ['retry-connection'],
    filled: 'retry-connection',
  },
  {
    state: 'connection-context',
    icon: 'neutral',
    text: 'No se pudo leer el Portal del fabricante (10:42); es contexto: Aprobar sigue habilitado',
    where: 'respaldo del caso',
    actions: ['see-detail'],
    filled: null,
  },
  {
    state: 'teaching-candidate',
    icon: 'neutral',
    text: 'Lección candidata en «Vigía de Bitácora»',
    where: 'página de la rutina y Mesa',
    actions: ['review-teaching'],
    filled: null,
  },
  {
    state: 'foreign-request',
    icon: 'neutral',
    text: 'Taller Norte pide a Calzados Serra Alta el total facturado de noviembre',
    where: 'Mesa · pedido de otro espacio',
    actions: ['review-request'],
    filled: 'review-request',
  },
  {
    state: 'context-pending',
    icon: 'neutral',
    text: 'Contexto pendiente: Lista de precios 2027 v1 · Cambio propuesto a la rutina «Conciliación de cobros»',
    where: 'Mesa · antes vivían en Approvals',
    actions: ['review-context'],
    filled: null,
  },
]

/** Project one expected banner through the catalog. */
function bannerOf(expected: ExpectedBanner): NoticeBanner {
  const banner = noticeBannerFor({ id: 'notice-7', kind: expected.state, title: expected.text, body: expected.where, itemId: 'item-7' })
  if (banner === null) throw new Error(`expected the banner for ${expected.state}`)
  // The board item the notice is about travels with its banner, so a
  // case-shaped action can open that case (CA-34).
  if (banner.itemId !== 'item-7') throw new Error(`expected ${expected.state} to carry its item`)
  return banner
}

/** Boot the storage/domain composition plus the notices service. */
async function harness() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend(new MemoryMediaPool()))
  const facility = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', facility)
  ctx.provide('storageDomain', facility)
  await ctx.plugin(FaberLoomNotices)
  return { ctx, notices: ctx.faberloomNotices }
}

describe('W3.4 · notices by state', () => {
  it('declares the sixteen states in the catalog order', () => {
    expect(NOTICE_BANNER_STATES).toHaveLength(16)
    expect(NOTICE_BANNER_STATES).toEqual(BANNERS.map(banner => banner.state))
  })

  it.each(BANNERS)('$state · paints its icon, copy, grey line, and valid actions', (expected) => {
    const banner = bannerOf(expected)
    expect(banner.icon).toBe(expected.icon)
    expect(banner.text).toBe(expected.text)
    expect(banner.where).toBe(expected.where)
    expect(banner.actions.map(action => action.id)).toEqual(expected.actions)
    expect(noticeActionIds(expected.state)).toEqual(expected.actions)
  })

  it.each(BANNERS)('$state · marks one filled action only where the brief says [F]', (expected) => {
    const filled = bannerOf(expected).actions.filter(action => action.filled)
    if (expected.filled === null) {
      expect(filled).toEqual([])
    } else {
      expect(filled.map(action => action.id)).toEqual([expected.filled])
    }
    expect(filled.length).toBeLessThanOrEqual(1)
  })

  it('never fills more than one action across the whole catalog', () => {
    for (const expected of BANNERS) {
      const filled = bannerOf(expected).actions.filter(action => action.filled)
      expect(filled.length).toBeLessThanOrEqual(1)
    }
  })

  it('keeps a blocked action in place with a lock and a visible reason', () => {
    const banner = bannerOf(BANNERS[2] as ExpectedBanner)
    const pause = banner.actions.find(action => action.id === 'pause')
    expect(pause).toMatchObject({
      filled: false,
      blocked: { lock: true, reason: 'se habilita al corregir la pausa' },
    })
    expect(pause?.blocked?.reason).toBe('se habilita al corregir la pausa')
  })

  it('omits an action that is not valid in the state instead of disabling it', () => {
    const incident = bannerOf(BANNERS[0] as ExpectedBanner)
    // Containing an incident is absent by design: "Ver qué pasó" is its only action.
    expect(incident.actions.map(action => action.id)).toEqual(['view-details'])
    expect(incident.actions.some(action => action.id === ('contain' as never))).toBe(false)
    expect(noticeActionIsValid('incident', 'contain')).toBe(false)
    expect(() => { assertNoticeActionValid('incident', 'contain') }).toThrow(/no es válida/u)

    const routine = bannerOf(BANNERS[1] as ExpectedBanner)
    expect(routine.actions.some(action => action.id === ('approve' as never))).toBe(false)
    expect(noticeActionIsValid('routine-repeat', 'approve')).toBe(false)
  })

  it('routes "sí, mandalo" and every send-shaped action to Decidir, never to a send effect', () => {
    const decision = { kind: 'navigate', to: 'case', decision: true } as const
    expect(noticeActionDestination('send', 'Sí, mandalo')).toEqual(decision)
    expect(noticeActionDestination('sí, mandalo')).toEqual(decision)
    expect(noticeActionDestination('approve', 'Aprobar')).toEqual(decision)
    expect(noticeActionDestination('execute', 'Ejecutar')).toEqual(decision)
    expect(noticeActionDestination('cancel-send', 'Cancelar envío pendiente')).toEqual(decision)

    for (const expected of BANNERS) {
      for (const action of bannerOf(expected).actions) {
        // The destination is always navigation; the model has no send effect.
        expect(action.destination.kind).toBe('navigate')
        expect(Object.keys(action.destination).sort()).toContain('to')
        expect('effect' in action.destination).toBe(false)
        expect('send' in action.destination).toBe(false)
      }
    }
  })

  it('reads a record written before the resolution mark existed as unresolved', () => {
    const legacy = noticeRecord.parse({
      ownerId: OWNER,
      kind: 'incident',
      title: 'Aviso anterior',
      body: 'Mesa',
      source: 'item-1',
      dedupeKey: 'item-1\u0000clave',
      createdAt: '2026-11-01T00:00:00.000Z',
      readAt: null,
    })
    expect(legacy.resolvedAt).toBeNull()
    expect(noticeDismissed(legacy)).toBe(false)
  })

  it('dismisses a notice when its state resolves, and leaves it out of the open list', async () => {
    const { notices } = await harness()
    const created = await notices.publish({
      ownerId: OWNER,
      kind: 'incident',
      title: 'Se suspendió la rutina «Vigía de correo» · 3 propuestas retenidas sin enviar',
      body: 'Mesa, siempre visible · la contención es automática',
    })
    expect(noticeDismissed(created)).toBe(false)
    expect(noticeBannerFor(created)).not.toBeNull()
    expect((await notices.list(OWNER, { openOnly: true })).map(notice => notice.id)).toEqual([created.id])

    const resolved = await notices.resolve(OWNER, created.id)
    expect(resolved?.resolvedAt).not.toBeNull()
    expect(noticeDismissed(resolved ?? created)).toBe(true)
    expect(noticeBannerFor(resolved ?? created)).toBeNull()
    expect(await notices.list(OWNER, { openOnly: true })).toEqual([])
    // Resolving is not deleting: the notice stays in the history.
    expect(await notices.list(OWNER)).toHaveLength(1)
    expect(await notices.resolve('otra@muitowork.com', created.id)).toBeUndefined()
  })
})
