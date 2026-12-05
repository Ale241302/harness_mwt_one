/**
 * The one-line notice banner (V3_09): the icon role, the text, the grey line
 * saying where the notice appears, and exactly the actions valid in that state.
 *
 * The catalog is the single authority for validity. An action that is not valid
 * in a state is absent; a known action the state still blocks keeps its place
 * with a lock and a reason. No action can send, approve, or execute: every
 * destination is a navigation, and the send-shaped ones lead to Decidir.
 * @module @deepseek-ai/dsh-faberloom-notices/banner
 */

/** The sixteen states of the V3_09 catalog, stored as the notice `kind`. */
export type NoticeBannerState =
  | 'incident'
  | 'routine-repeat'
  | 'routine-repeat-blocked'
  | 'routine-contained'
  | 'send-unverified'
  | 'reconcile-pending'
  | 'reminder-confirmed'
  | 'since-last-visit'
  | 'unclassified'
  | 'no-space'
  | 'price-list-arrived'
  | 'connection-failed'
  | 'connection-context'
  | 'teaching-candidate'
  | 'foreign-request'
  | 'context-pending'

/** The icon role the banner paints. Color is never the only signal. */
export type NoticeIconRole = 'grave' | 'warning' | 'verify' | 'amber' | 'success' | 'error' | 'neutral'

/** Every action the catalog names, across all states. */
export type NoticeBannerActionId =
  | 'view-details'
  | 'pause'
  | 'view-failure'
  | 'review-proposals'
  | 'request-correction'
  | 'verify-sent'
  | 'cancel-send'
  | 'reconcile'
  | 'undo'
  | 'see-new'
  | 'classify'
  | 'confirm-spaces'
  | 'compare-active'
  | 'retry-connection'
  | 'see-detail'
  | 'review-teaching'
  | 'review-request'
  | 'review-context'

/** Surface one action leads to. There is no effect destination. */
export type NoticeDestinationSurface = 'case' | 'mesa' | 'routine' | 'space' | 'connection' | 'history'

/**
 * Where an action leads. `decision: true` names the case's Decidir surface; a
 * send-shaped action always resolves there and never carries a send effect.
 */
export interface NoticeActionDestination {
  /** Navigation is the only destination kind the model exposes. */
  readonly kind: 'navigate'
  /** Surface the panel opens. */
  readonly to: NoticeDestinationSurface
  /** True when the destination is the case's Decidir surface. */
  readonly decision?: true
}

/** A known action the state blocks: it keeps its place, with a visible reason. */
export interface NoticeActionBlock {
  /** The row shows the lock icon. */
  readonly lock: true
  /** Why the action cannot run yet, in Spanish product copy. */
  readonly reason: string
}

/** One action the banner offers. */
export interface NoticeBannerAction {
  /** Stable action identity. */
  readonly id: NoticeBannerActionId
  /** Text the panel shows. */
  readonly label: string
  /** True only for the single action the brief marks `[F]`. */
  readonly filled: boolean
  /** Set when the state knows the action but blocks it; null when it can run. */
  readonly blocked: NoticeActionBlock | null
  /** Where choosing the action goes. Never a send, approval, or execution. */
  readonly destination: NoticeActionDestination
}

/** One notice as the banner projection reads it. */
export interface NoticeBannerSource {
  /** Notice identity, so an action can name the notice it came from. */
  readonly id: string
  /** State identity: the stored notice kind. */
  readonly kind: string
  /** One line the panel shows. */
  readonly title: string
  /** Grey line saying where the notice appears. */
  readonly body: string
  /** ISO-8601 instant the state resolved, or null while it applies. */
  readonly resolvedAt?: string | null
  /** Board item the notice is about, when the notice names one. */
  readonly itemId?: string | null
}

/** The banner one notice renders. */
export interface NoticeBanner {
  /** Notice identity. */
  readonly id: string
  /** State the banner belongs to. */
  readonly state: NoticeBannerState
  /** Icon role the banner paints. */
  readonly icon: NoticeIconRole
  /** One line the panel shows. */
  readonly text: string
  /** Grey line saying where it appears. */
  readonly where: string
  /** Exactly the actions valid in this state, in display order. */
  readonly actions: readonly NoticeBannerAction[]
  /** Board item a case-shaped action focuses, or null when it names none. */
  readonly itemId: string | null
}

/** One action definition in the catalog. */
interface ActionDefinition {
  /** Stable action identity. */
  readonly id: NoticeBannerActionId
  /** Text the panel shows. */
  readonly label: string
  /** Marked `[F]` by the brief. At most one action per state carries it. */
  readonly filled?: true
  /** Visible reason when the state knows the action but blocks it. */
  readonly blockedReason?: string
  /** Surface the action leads to before send-shape routing. */
  readonly to: NoticeDestinationSurface
}

/** One state definition in the catalog. */
interface StateDefinition {
  /** Icon role the banner paints. */
  readonly icon: NoticeIconRole
  /** Actions valid in this state, in display order. */
  readonly actions: readonly ActionDefinition[]
}

/** Send-shaped identity in an action id or label. */
const SEND_SHAPED = /mandalo|enviar|envía|aprobar|ejecutar|\bsend\b|\bapprove\b|\bexecute\b/u

/** The catalog: state to icon role and valid actions, in display order. */
const CATALOG: Readonly<Record<NoticeBannerState, StateDefinition>> = {
  incident: {
    icon: 'grave',
    actions: [{ id: 'view-details', label: 'Ver qué pasó', filled: true, to: 'case' }],
  },
  'routine-repeat': {
    icon: 'warning',
    actions: [
      { id: 'pause', label: 'Pausar', filled: true, to: 'routine' },
      { id: 'view-failure', label: 'Ver dónde falla', to: 'routine' },
    ],
  },
  'routine-repeat-blocked': {
    icon: 'warning',
    actions: [
      { id: 'pause', label: 'Pausar', blockedReason: 'se habilita al corregir la pausa', to: 'routine' },
      { id: 'view-failure', label: 'Ver dónde falla', to: 'routine' },
    ],
  },
  'routine-contained': {
    icon: 'neutral',
    actions: [
      { id: 'review-proposals', label: 'Revisar las 3 propuestas', filled: true, to: 'routine' },
      { id: 'request-correction', label: 'Pedir corrección', to: 'routine' },
    ],
  },
  'send-unverified': {
    icon: 'verify',
    actions: [
      { id: 'verify-sent', label: 'Verificar si se envió', filled: true, to: 'case' },
      { id: 'cancel-send', label: 'Cancelar envío pendiente', to: 'case' },
    ],
  },
  'reconcile-pending': {
    icon: 'amber',
    actions: [{ id: 'reconcile', label: 'Reconciliar', filled: true, to: 'case' }],
  },
  'reminder-confirmed': {
    icon: 'success',
    actions: [{ id: 'undo', label: 'Deshacer', to: 'history' }],
  },
  'since-last-visit': {
    icon: 'neutral',
    actions: [{ id: 'see-new', label: 'Ver nuevas', to: 'mesa' }],
  },
  unclassified: {
    icon: 'neutral',
    actions: [{ id: 'classify', label: 'Clasificar', to: 'mesa' }],
  },
  'no-space': {
    icon: 'neutral',
    actions: [{ id: 'confirm-spaces', label: 'Confirmar espacios', to: 'mesa' }],
  },
  'price-list-arrived': {
    icon: 'neutral',
    actions: [{ id: 'compare-active', label: 'Comparar con la vigente', to: 'space' }],
  },
  'connection-failed': {
    icon: 'error',
    actions: [{ id: 'retry-connection', label: 'Reintentar la conexión', filled: true, to: 'connection' }],
  },
  'connection-context': {
    icon: 'neutral',
    actions: [{ id: 'see-detail', label: 'Ver detalle', to: 'connection' }],
  },
  'teaching-candidate': {
    icon: 'neutral',
    actions: [{ id: 'review-teaching', label: 'Revisar', to: 'routine' }],
  },
  'foreign-request': {
    icon: 'neutral',
    actions: [{ id: 'review-request', label: 'Revisar el pedido', filled: true, to: 'space' }],
  },
  'context-pending': {
    icon: 'neutral',
    actions: [{ id: 'review-context', label: 'Revisar', to: 'mesa' }],
  },
}

/** Every state the catalog declares, in V3_09 order. */
export const NOTICE_BANNER_STATES: readonly NoticeBannerState[] = [
  'incident',
  'routine-repeat',
  'routine-repeat-blocked',
  'routine-contained',
  'send-unverified',
  'reconcile-pending',
  'reminder-confirmed',
  'since-last-visit',
  'unclassified',
  'no-space',
  'price-list-arrived',
  'connection-failed',
  'connection-context',
  'teaching-candidate',
  'foreign-request',
  'context-pending',
]

/**
 * Whether one string names a catalog state.
 * @param value - notice kind.
 * @returns true when the value is one of the sixteen states.
 */
export function isNoticeBannerState(value: string): value is NoticeBannerState {
  return Object.prototype.hasOwnProperty.call(CATALOG, value)
}

/**
 * The action ids valid in one state, in display order.
 * @param state - catalog state.
 * @returns the action ids.
 */
export function noticeActionIds(state: NoticeBannerState): readonly NoticeBannerActionId[] {
  return CATALOG[state].actions.map(action => action.id)
}

/**
 * Whether one action is valid in one state.
 * @param state - catalog state.
 * @param actionId - action identity.
 * @returns true when the state offers the action.
 */
export function noticeActionIsValid(state: NoticeBannerState, actionId: string): boolean {
  return CATALOG[state].actions.some(action => action.id === actionId)
}

/**
 * Refuse an action the state does not offer. An invalid action is a caller
 * defect, not a disabled button: the projection never renders one.
 * @param state - catalog state.
 * @param actionId - action identity.
 * @throws when the state does not offer the action.
 */
export function assertNoticeActionValid(state: NoticeBannerState, actionId: string): void {
  if (noticeActionIsValid(state, actionId)) return
  throw new Error(`faberloom: la acción '${actionId}' no es válida en el aviso '${state}'`)
}

/**
 * Resolve where one action leads. A send-shaped identity always leads to the
 * case's Decidir surface; nothing here can send, approve, or execute.
 * @param actionId - action identity.
 * @param label - visible action text, when it carries the verb.
 * @param fallback - surface the catalog declared, used when the action is not send-shaped.
 * @returns the navigation destination.
 */
export function noticeActionDestination(
  actionId: string,
  label = '',
  fallback: NoticeDestinationSurface = 'mesa',
): NoticeActionDestination {
  const identity = `${actionId} ${label}`
  if (SEND_SHAPED.test(identity.toLowerCase())) return { kind: 'navigate', to: 'case', decision: true }
  return fallback === 'case' ? { kind: 'navigate', to: 'case' } : { kind: 'navigate', to: fallback }
}

/**
 * Whether a notice no longer applies: its state resolved, so its banner is
 * dismissed. Reading a notice does not dismiss it.
 * @param notice - the notice, or any value carrying its resolution mark.
 * @returns true when the notice is dismissed.
 */
export function noticeDismissed(notice: { readonly resolvedAt?: string | null }): boolean {
  return notice.resolvedAt !== null && notice.resolvedAt !== undefined
}

/**
 * Build the one-line banner one notice renders. An unknown kind or a resolved
 * state returns `null`, so a legacy notice never breaks the panel and a
 * resolved one disappears.
 * @param notice - the notice to project.
 * @returns the banner, or null when it is not shown.
 */
export function noticeBannerFor(notice: NoticeBannerSource): NoticeBanner | null {
  if (noticeDismissed(notice)) return null
  if (!isNoticeBannerState(notice.kind)) return null
  const state = notice.kind
  const definition = CATALOG[state]
  return {
    id: notice.id,
    state,
    icon: definition.icon,
    text: notice.title,
    where: notice.body,
    itemId: notice.itemId ?? null,
    actions: definition.actions.map(action => ({
      id: action.id,
      label: action.label,
      filled: action.filled === true,
      blocked: action.blockedReason === undefined
        ? null
        : { lock: true, reason: action.blockedReason },
      destination: noticeActionDestination(action.id, action.label, action.to),
    })),
  }
}

/**
 * Validate the catalog's own invariants: at most one filled action per state, a
 * filled action is never blocked, and no state repeats an action. Called at
 * module load so a bad catalog fails before a banner renders.
 * @throws when a state breaks an invariant.
 */
export function assertNoticeBannerCatalog(): void {
  for (const state of NOTICE_BANNER_STATES) {
    const definition = CATALOG[state]
    const filled = definition.actions.filter(action => action.filled === true)
    if (filled.length > 1) {
      throw new Error(`faberloom: el aviso '${state}' marca más de una acción como rellena`)
    }
    if (filled.some(action => action.blockedReason !== undefined)) {
      throw new Error(`faberloom: el aviso '${state}' rellena una acción bloqueada`)
    }
    const ids = new Set<string>()
    for (const action of definition.actions) {
      if (ids.has(action.id)) throw new Error(`faberloom: el aviso '${state}' repite la acción '${action.id}'`)
      ids.add(action.id)
    }
  }
}

assertNoticeBannerCatalog()
