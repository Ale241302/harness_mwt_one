/**
 * The open-notice strip above the Mesa list (V3_09): one line per notice while
 * its state exists, an icon and a word so color is never the only signal, the
 * grey line saying where it appears, and exactly the actions the host marked
 * valid in that state. The first action the brief fills is the only filled one;
 * a blocked action keeps its place with a lock, the lavender chip and its
 * reason. Nothing here sends, approves, or executes: an action only names the
 * surface it opens, and a send-shaped action names the case's Decidir surface.
 */
import type { FaberLoomNoticeBanner, FaberLoomNoticeBannerAction } from '@deepseek-ai/dsh-faberloom-view/types'
import { V3Banner, type V3BannerAction, type V3BannerTone } from './banner.tsx'
import css from './notice-banners.module.css'

/** Surface a banner action opens. */
export type NoticeSurface = 'case' | 'mesa' | 'routine' | 'space' | 'connection' | 'history'

/** Where choosing one action moves the reader. There is no effect destination. */
export interface NoticeRoute {
  readonly kind: 'navigate'
  readonly surface: NoticeSurface
  /** True when the surface is the case's Decidir, the only place a send is decided. */
  readonly decision: boolean
}

/** Every surface a destination may name, in the order the fallback tries them. */
const SURFACES: readonly NoticeSurface[] = ['case', 'mesa', 'routine', 'space', 'connection', 'history']

/** Localized copy the strip shows; the host supplies the notice text and labels. */
export interface NoticeBannerLabels {
  /** The word for a grave state. */
  readonly grave: string
  /** The word for a state under verification. */
  readonly verify: string
  /** The word for a state pending reconciliation. */
  readonly amber: string
  /** The chip word beside a blocked action's reason. */
  readonly blocked: string
  /** Accessible name of the strip. */
  readonly strip: string
}

/** Props of the strip. */
export interface V3NoticeBannersProps {
  readonly banners: readonly FaberLoomNoticeBanner[]
  readonly labels: NoticeBannerLabels
  /** Called with the chosen banner, its action and the surface it opens. */
  readonly onChoose: (
    banner: FaberLoomNoticeBanner,
    action: FaberLoomNoticeBannerAction,
    route: NoticeRoute,
  ) => void
  readonly className?: string
}

/** The banner tone one host icon role paints. */
export function noticeToneOf(icon: FaberLoomNoticeBanner['icon']): V3BannerTone {
  switch (icon) {
    case 'grave': return 'grave'
    case 'warning': return 'warn'
    case 'verify': return 'verify'
    case 'amber': return 'amber'
    case 'success': return 'success'
    case 'error': return 'error'
    default: return 'neutral'
  }
}

/**
 * The surface and the decision one action opens. An unknown surface falls back
 * to the Mesa, the panel that holds every notice; the decision flag never turns
 * on by inference, only by the destination the host projected.
 * @param action - the action the person chose.
 * @returns the navigation the strip asks for.
 */
export function noticeRouteOf(action: FaberLoomNoticeBannerAction): NoticeRoute {
  const surface = SURFACES.find(candidate => candidate === action.destination.to) ?? 'mesa'
  return { kind: 'navigate', surface, decision: action.destination.decision === true }
}

/** The word one tone shows before the text, or undefined when it shows none. */
function wordOf(icon: FaberLoomNoticeBanner['icon'], labels: NoticeBannerLabels): string | undefined {
  if (icon === 'grave') return labels.grave
  if (icon === 'verify') return labels.verify
  if (icon === 'amber') return labels.amber
  return undefined
}

/** The actions of one banner, with at most one filled and every block visible. */
function actionsOf(
  banner: FaberLoomNoticeBanner,
  labels: NoticeBannerLabels,
  onChoose: V3NoticeBannersProps['onChoose'],
): readonly V3BannerAction[] {
  let filled = false
  return banner.actions.map((action) => {
    // The brief fills one action per banner. A host that marked two still
    // paints one, so the screen never shows two primary controls.
    const kind = action.filled && !filled ? 'filled' : 'outline'
    if (kind === 'filled') filled = true
    return {
      id: `${banner.state}-${action.id}`,
      label: action.label,
      kind,
      onClick: () => { onChoose(banner, action, noticeRouteOf(action)) },
      ...action.blocked === null
        ? {}
        : { blockedReason: action.blocked.reason, blockedLabel: labels.blocked },
    }
  })
}

/**
 * Render the open notices, one line each. A state that resolved is absent from
 * the host read, so it renders nothing here.
 * @param props.banners - the open banners, newest first.
 * @param props.labels - localized words and the strip name.
 * @param props.onChoose - called with the banner, the action and its surface.
 * @param props.className - optional class.
 * @returns the strip, or null when no notice is open.
 */
export function V3NoticeBanners({ banners, labels, onChoose, className }: V3NoticeBannersProps) {
  if (banners.length === 0) return null
  return (
    <div className={className === undefined ? css.strip : `${css.strip} ${className}`} role="list" aria-label={labels.strip}>
      {banners.map((banner, index) => {
        const word = wordOf(banner.icon, labels)
        return (
          <div key={`${banner.state}-${String(index)}`} className={css.item} role="listitem" data-notice-state={banner.state}>
            <V3Banner
              dense
              tone={noticeToneOf(banner.icon)}
              {...word === undefined ? {} : { word }}
              text={banner.text}
              where={banner.where}
              actions={actionsOf(banner, labels, onChoose)}
            />
          </div>
        )
      })}
    </div>
  )
}
