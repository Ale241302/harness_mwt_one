/**
 * Shell frame: the three-column frame, the responsive regimes, the drag
 * handles (pointer capture + rAF throttle), the column solve (columns.ts), and
 * the child-slot render decisions (the sidebar slot receives live parameters
 * from that solve; the root-scoped main slot selects the Conversation or a
 * global panel). There is no chrome bar: only the off-canvas drawer regime has
 * a frame-level control, the floating toggle that opens the left rail. Each
 * column occupant owns its Session binding and reports the geometry it needs.
 *
 * Regimes are driven by the frame's own measured width, not the window: above
 * the tablet breakpoint the rails are in-flow columns, below it the left rail
 * is an off-canvas drawer and the right rail overlays the canvas, and below the
 * phone breakpoint the canvas is the page. Crossing a breakpoint never leaves
 * stuck state: the store drops the drawer's manual override on the crossing
 * (stores.ts setViewportWidth).
 *
 * The right column is a track, not a box: its occupant draws its panel anchored
 * to the frame's right edge at the resolved normal width, and the
 * track only decides whether the centre makes room for it. The occupant reports
 * shown/track/fullscreen through `ctx.layout`; fullscreen keeps the reported
 * track but hides the outer resize handle. Everything arrives through the framework
 * shares — zero cordis or framework imports, zero self-made hooks.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {
<<<<<<< HEAD
  InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots'
import {
  clampWidth, computeColumns, drawerWidth, RIGHTBAR_DEFAULT_RATIO, RIGHTBAR_MIN, shellRegime,
  SIDEBAR_AUTO_COLLAPSE, SIDEBAR_DEFAULT,
} from './columns.ts'
=======
  HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots'
import { CENTER_MIN, clampWidth, computeColumns, RIGHTBAR_DEFAULT_RATIO, RIGHTBAR_MAX_RATIO, RIGHTBAR_MIN, SIDEBAR_AUTO_COLLAPSE, SIDEBAR_COLLAPSED, SIDEBAR_DEFAULT, SIDEBAR_DRAWER_BREAKPOINT } from './columns.ts'
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
import { DocumentTitle } from './DocumentTitle.tsx'
import type { createLayoutStore } from './stores.ts'
import css from './AppFrame.module.css'

<<<<<<< HEAD
/**
 * Rail mounting facts for the drawer's floating toggle: whether an occupant is
 * registered in the left rail. Declared by the layout plugin's own registration
 * and read through the `useRails` selector hook.
 */
export interface RailsSnapshot {
  /** A left-rail occupant is mounted. */
  sidebar: boolean
}

/** Root registration inject face: the rail-mount observable bound to `useRails`. */
export interface AppFrameInjected {
  /** Registrant-private reactive sources bound to framework selector hooks. */
  hooks: { rails: ObservableSnapshot<RailsSnapshot> }
}

/**
 * Full composed props: runtime share + child-slot render share + store share +
 * the injected rail-mount hook + the locale seat.
 */
export type AppFrameProps =
  & PropsRuntime<'root'>
  & PropsRenderSlots<
    | 'sidebar'
    | 'main'
    | 'rightbar'
    | 'shell.overlay'
  | 'float.banner'
  >
  & PropsStore<ReturnType<typeof createLayoutStore>>
  & InjectFace<AppFrameInjected>
  & PropsLocale<'layout'>

/** Elements the drawer hands focus to when it opens. */
const DRAWER_FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

/** Center column grid item (session-body building block). */
function CenterColumn(props: { children?: ReactNode }) {
  return <main className={css.centerCol}>{props.children}</main>
=======
/** Browser posture supplied by the root registration. */
export interface AppFrameInjected {
  hooks: { foldedLandscape: HostObservable<boolean> }
}

/** Full composed props: runtime, child slots, store, locale, and injected posture. */
export type AppFrameProps =
  & PropsRuntime<'root'>
  & PropsRenderSlots<'sidebar' | 'main' | 'rightbar' | 'shell.bottom' | 'shell.overlay' | 'shell.leading'>
  & PropsStore<ReturnType<typeof createLayoutStore>>
  & PropsLocale<'common'>
  & InjectFace<AppFrameInjected>

/** Center column grid item (session-body building block). */
function CenterColumn(props: { children?: ReactNode; inert: boolean }) {
  return <div className={css.centerCol} {...{ inert: props.inert ? '' : undefined }}>{props.children}</div>
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
}

/** Subscribe to the main key without subscribing the column frame to each panel id. */
function MainPanel({ usePanelInfo, renderSlot }: Pick<PropsRuntime<'root'>, 'usePanelInfo'> & PropsRenderSlots<'main'>) {
  const panelId = usePanelInfo(info => info.activePanelId)
  return <div className={css.mainPanel} data-global-panel={panelId !== null || undefined}>
    {renderSlot('main', {}, { entryKey: panelId ?? 'conversation' })}
  </div>
}

/**
 * Right column grid item. Zero-width unless the occupant asked for a track; the
 * occupant's panel is positioned against the column's right edge, which never
 * moves, so it can hang over the centre when there is no track.
 */
function RightbarColumn(props: { children?: ReactNode; inert: boolean }) {
  return <div className={css.rightbarCol} data-rightbar-col {...{ inert: props.inert ? '' : undefined }}>{props.children}</div>
}

/** The drawer toggle's glyph: a panel frame with its divider on the left side. */
function RailGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="1.5" y="2.5" width="13" height="11" rx="2.5" />
      <line x1="6" y1="2.5" x2="6" y2="13.5" />
    </svg>
  )
}

/**
 * One drag handle: pointer capture, rAF-throttled dx reports against the drag-start origin.
 * `side` keys the hover-reveal CSS to the owning column.
 */
function DragHandle(props: { side: 'sidebar' | 'rightbar'; left: number; onStart: () => void; onDrag: (dx: number) => void; onEnd: () => void }) {
  const [dragging, setDragging] = useState(false)
  const origin = useRef(0)
  const latest = useRef(0)
  const frame = useRef<number | null>(null)
  const capture = useRef<{ element: HTMLDivElement; id: number } | null>(null)
  const callbacks = useRef({ onStart: props.onStart, onDrag: props.onDrag, onEnd: props.onEnd })
  callbacks.current = { onStart: props.onStart, onDrag: props.onDrag, onEnd: props.onEnd }

  const endDrag = useCallback(() => {
    const active = capture.current
    if (active === null) return
    capture.current = null
    if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null }
    if (active.element.hasPointerCapture(active.id)) active.element.releasePointerCapture(active.id)
    setDragging(false)
    callbacks.current.onEnd()
  }, [])
  useEffect(() => endDrag, [endDrag])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || capture.current !== null) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    capture.current = { element: e.currentTarget, id: e.pointerId }
    origin.current = e.clientX
    latest.current = e.clientX
    callbacks.current.onStart()
    setDragging(true)
  }, [])
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (capture.current?.id !== e.pointerId) return
    latest.current = e.clientX
    frame.current ??= requestAnimationFrame(() => {
      frame.current = null
      callbacks.current.onDrag(latest.current - origin.current)
    })
  }, [])
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (capture.current?.id !== e.pointerId) return
    callbacks.current.onDrag(e.clientX - origin.current)
    endDrag()
  }, [endDrag])
  const onPointerCancel = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (capture.current?.id === e.pointerId) endDrag()
  }, [endDrag])

  return (
    <div
      className={css.handle}
      style={{ left: props.left }}
      data-side={props.side}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
    />
  )
}

/** The shell frame (see module doc). */
export function AppFrame({
  useStore,
  useSessions,
  usePanelInfo,
  useFoldedLandscape,
  actions,
  renderSlot,
  useRails,
  t,
}: AppFrameProps) {
  const layoutInfo = useStore(state => state.layoutInfo)
  const floatConversation = useStore(state => state.floatConversation)
  const floatExpanded = useStore(state => state.floatConversationExpanded)
  const currentSession = useSessions(state => state.current)
  const rails = useRails(snapshot => snapshot)
  const frameRef = useRef<HTMLDivElement | null>(null)
  const drawerRef = useRef<HTMLDivElement | null>(null)
  const leftToggleRef = useRef<HTMLButtonElement | null>(null)
  const viewport = layoutInfo.viewportWidth
  const foldedLandscape = useFoldedLandscape(matches => matches)

  // Track the frame's own box (not the window): rAF-throttled ResizeObserver.
  useLayoutEffect(() => {
    const el = frameRef.current
    /* v8 ignore next -- the ref is always attached by effect time: the frame div renders unconditionally. */
    if (el === null) return
    let raf: number | null = null
    let disposed = false
    const measure = () => {
      const width = el.getBoundingClientRect().width
      if (width > 0) actions.setViewportWidth(width)
    }
    measure()
    const observer = new ResizeObserver(() => {
      if (disposed) return
      raf ??= requestAnimationFrame(() => {
        raf = null
        measure()
      })
    })
    observer.observe(el)
    return () => {
      disposed = true
      observer.disconnect()
      if (raf !== null) cancelAnimationFrame(raf)
    }
  }, [actions])

  const regime = shellRegime(viewport)
  const inFlow = regime === 'wide'
  // The store's narrow override and the frame's rail regime share one boundary:
  // below it the rails leave the flow, so that override IS the drawer's state.
  const narrow = viewport < SIDEBAR_AUTO_COLLAPSE
  const windowsTitlebar = document.documentElement.hasAttribute('data-windows-titlebar')
  const drawer = viewport < SIDEBAR_DRAWER_BREAKPOINT && !windowsTitlebar
  const centeredSidebar = foldedLandscape && viewport >= SIDEBAR_DRAWER_BREAKPOINT
  const sidebarCollapsed = narrow ? !layoutInfo.narrowExpanded : layoutInfo.sidebar === 0
  const drawerOpen = drawer && !sidebarCollapsed
  // Entering drawer mode from a collapsed rail hides the backing immediately.
  const [sidebarTransition, setSidebarTransition] = useState({ drawer, collapsed: sidebarCollapsed, instant: true })
  if (sidebarTransition.drawer !== drawer || sidebarTransition.collapsed !== sidebarCollapsed) {
    setSidebarTransition({ drawer, collapsed: sidebarCollapsed, instant: drawer && sidebarCollapsed && sidebarTransition.collapsed })
  }
  const sidebarPreference = sidebarCollapsed
    ? 0
    : layoutInfo.sidebar === 0 ? SIDEBAR_DEFAULT : layoutInfo.sidebar
  const rightbarPreference = layoutInfo.rightbar ?? viewport * RIGHTBAR_DEFAULT_RATIO
<<<<<<< HEAD
  // The resolved normal geometry, as the occupant sees it while the rails are
  // in the flow. Below the tablet breakpoint the right rail overlays the canvas,
  // so its panel always fits and no track is reserved for it.
  const normal = computeColumns(viewport, sidebarPreference, rightbarPreference)
  const cols = computeColumns(viewport, sidebarPreference, layoutInfo.rightbarTrack ? rightbarPreference : 0)
  const trackWidth = inFlow ? cols.rightbar : 0
=======
  // Desktop reopen controls occupy the frame's shell.leading seat (macOS) or
  // the Windows caption row; neither platform keeps an icon rail.
  const darwin = document.documentElement.dataset.platform === 'darwin'
  const collapsedWidth = drawer || darwin || windowsTitlebar ? 0 : SIDEBAR_COLLAPSED
  // Opening on a narrow frame collapses the left sidebar. Eligibility must
  // include that space before the occupant's first shown report arrives.
  const normal = computeColumns(
    viewport, !layoutInfo.rightbarShown && narrow ? 0 : sidebarPreference, rightbarPreference, collapsedWidth, centeredSidebar,
  )
  const cols = computeColumns(
    viewport, drawer ? 0 : sidebarPreference, layoutInfo.rightbarTrack ? rightbarPreference : 0, collapsedWidth, centeredSidebar,
  )
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
  const colsRef = useRef(cols)
  colsRef.current = cols
  const rightbarWidth = useRef(normal.rightbar)
  rightbarWidth.current = normal.rightbar
  const drawerOpen = narrow && layoutInfo.narrowExpanded
  const drawerId = useId()

  // Focus follows the drawer: into its first control on opening, back onto the
  // toggle that opened it on closing. Escape and the scrim both close it.
  const drawerWasOpen = useRef(false)
  useEffect(() => {
    if (drawerOpen === drawerWasOpen.current) return
    drawerWasOpen.current = drawerOpen
    if (!drawerOpen) {
      leftToggleRef.current?.focus()
      return
    }
    const drawer = drawerRef.current
    /* v8 ignore next -- the sidebar column is mounted whenever this effect runs:
     * open/closed is a class-level drawer presentation, never an unmount. */
    if (drawer === null) return
    const first = drawer.querySelector<HTMLElement>(DRAWER_FOCUSABLE)
    ;(first ?? drawer).focus()
  }, [drawerOpen])
  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      actions.toggleSidebar()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [actions, drawerOpen])

  // The drag base is the rendered width captured at drag start (grabbing a
  // concession-clamped panel must not jump back to the stored preference);
  // it stays frozen for the whole gesture so dx deltas do not compound.
  const sidebarBase = useRef(0)
  const rightbarBase = useRef(0)
  // Track-level transitions pause for the whole gesture: eased tracks would
  // detach the column edge from the pointer (AppFrame.module.css).
  const [dragging, setDragging] = useState(false)
  // Track easing is scoped to discrete open/close and fold changes: data-animating
  // goes up when the sidebar presentation or the rightbar track flips and comes down
  // at transition end (timeout as the reduced-motion/covered-frame fallback).
  // Steady-state viewport updates stay instant (AppFrame.module.css), and so
  // does a toggle arriving together with a viewport change — that is the
  // responsive auto-collapse firing mid window-resize, where easing would
  // chase the live window edge. The counter restarts the settle window when a
  // re-toggle interrupts a running transition.
  const [animating, setAnimating] = useState(0)
  const trackToggle = `${sidebarCollapsed}:${layoutInfo.rightbarTrack}:${centeredSidebar}`
  const previousToggle = useRef(trackToggle)
  const previousViewport = useRef(viewport)
  // Arm the transition before child layout effects measure the new column widths.
  const animateTracks = previousViewport.current === viewport && (animating > 0 || previousToggle.current !== trackToggle)
  useLayoutEffect(() => {
    const viewportChanged = previousViewport.current !== viewport
    previousViewport.current = viewport
    if (viewportChanged) {
      previousToggle.current = trackToggle
      setAnimating(0)
      return
    }
    if (previousToggle.current === trackToggle) return
    previousToggle.current = trackToggle
    setAnimating(token => token + 1)
  }, [trackToggle, viewport])
  useEffect(() => {
    if (animating === 0) return
    const frame = frameRef.current
    /* v8 ignore next -- the ref is always attached by effect time: the frame div renders unconditionally. */
    if (frame === null) return
    const settle = () => { setAnimating(0) }
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === frame && event.propertyName === 'grid-template-columns') settle()
    }
    frame.addEventListener('transitionend', onTransitionEnd)
    const timer = setTimeout(settle, 600)
    return () => {
      frame.removeEventListener('transitionend', onTransitionEnd)
      clearTimeout(timer)
    }
  }, [animating])
  const onDragEnd = useCallback(() => { setDragging(false) }, [])
  const onSidebarStart = useCallback(() => { sidebarBase.current = colsRef.current.sidebar; setDragging(true) }, [])
  const onSidebarDrag = useCallback((dx: number) => {
    actions.setSidebar(sidebarBase.current + dx)
  }, [actions])
  const onRightbarStart = useCallback(() => { rightbarBase.current = rightbarWidth.current; setDragging(true) }, [])
  const onRightbarDrag = useCallback((dx: number) => {
    actions.setRightbar(rightbarBase.current - dx)
  }, [actions])
  const productTitle = process.env.DSH_CLIENT_TITLE ?? t('brand.localBuild')
<<<<<<< HEAD
  const sidebar = useMemo(() => renderSlot('sidebar', inFlow
    ? { collapsed: sidebarCollapsed, width: cols.sidebar }
    : { collapsed: false, width: drawerWidth(viewport) }), [renderSlot, inFlow, sidebarCollapsed, cols.sidebar, viewport])
=======
  // The rendered template lets the grid solve the squeeze natively: the centre
  // declares its protected minimum and the right column bids up to the clamped
  // preference, so a window resize lands in the same layout pass as the frame
  // edge. The JS solve lags the viewport by a ResizeObserver + rAF frame; when
  // it priced the squeeze itself, the centre column absorbed each width change
  // whole and was corrected two frames later — visible jitter. cols keeps only
  // the discrete decisions (track present, collapse state) and the drag base.
  const rightbarMax = cols.rightbar === 0 ? 0 : clampWidth(rightbarPreference, RIGHTBAR_MIN, viewport * RIGHTBAR_MAX_RATIO)
  const sidebarWidth = drawer
    ? Math.min(layoutInfo.sidebar || SIDEBAR_DEFAULT, Math.max(0, viewport - 48))
    : cols.sidebar
  const sidebar = useMemo(() => renderSlot('sidebar', {
    collapsed: sidebarCollapsed,
    width: sidebarWidth,
    drawer,
  }), [renderSlot, sidebarCollapsed, sidebarWidth, drawer])
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
  const main = useMemo(() => (
    <MainPanel usePanelInfo={usePanelInfo} renderSlot={renderSlot} />
  ), [usePanelInfo, renderSlot])
  const overlays = useMemo(() => renderSlot('shell.overlay', {}), [renderSlot])
  // The leading seat serves drawers and fully hidden macOS sidebars.
  // Windows native captions keep their controls in the caption row instead.
  // AppFrame.module.css reserves clearance for the seat's rendered controls.
  const leading = useMemo(() => renderSlot('shell.leading', {}), [renderSlot])
  const leadingMounted = drawer || darwin && sidebarCollapsed

  return (
    <div
      ref={frameRef}
      className={css.frame}
      style={{
        ...(windowsTitlebar
          ? { '--dsh-windows-sidebar-width': `${cols.sidebar}px` } : {}),
        gridTemplateColumns:
<<<<<<< HEAD
          `${inFlow ? cols.sidebar : 0}px minmax(0, 1fr) ${trackWidth}px`,
=======
          `${cols.sidebar}px minmax(${cols.rightbar === 0 ? 0 : CENTER_MIN}px, 1fr) minmax(0px, ${rightbarMax}px)`,
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
      }}
      data-shell-regime={regime}
      data-drawer-open={drawerOpen || undefined}
      data-sidebar-collapsed={sidebarCollapsed || undefined}
<<<<<<< HEAD
      data-rightbar-collapsed={trackWidth === 0 || undefined}
=======
      data-sidebar-drawer={drawer || undefined}
      data-sidebar-instant={drawer && sidebarCollapsed && sidebarTransition.instant || undefined}
      data-rightbar-collapsed={cols.rightbar === 0 || undefined}
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
      data-rightbar-fullscreen={layoutInfo.rightbarFullscreen || undefined}
      data-rightbar-instant={layoutInfo.rightbarInstant || undefined}
      data-dragging={dragging || undefined}
      data-animating={animateTracks || undefined}
    >
      <DocumentTitle
        productTitle={productTitle}
        useSessions={useSessions}
        usePanelInfo={usePanelInfo}
      />
<<<<<<< HEAD
      {/* The only frame-level chrome: below the tablet breakpoint the left rail
          is off-canvas, so one floating toggle opens it. It sits in the
          top-start corner over the canvas and is present only while the drawer
          is closed; the expanded sidebar's own collapse control, the scrim, and
          Escape close what it opens. This is a single control, not a bar: no
          strip spans the frame and no seat waits to be filled. */}
      {!inFlow && rails.sidebar && !drawerOpen && (
        <button
          ref={leftToggleRef}
          type="button"
          className={css.drawerToggle}
          data-shell-drawer-toggle
          aria-label={t('rail.left.open')}
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
          onClick={() => { actions.toggleSidebar() }}
        >
          <RailGlyph />
        </button>
      )}
      <div
        ref={drawerRef}
        id={drawerId}
        tabIndex={-1}
        className={css.sidebarCol}
        data-shell-sidebar
        aria-hidden={narrow && !drawerOpen ? true : undefined}
      >
        {sidebar}
      </div>
      <>
        <CenterColumn>{main}</CenterColumn>
        <RightbarColumn>
          {renderSlot('rightbar', {
            width: inFlow ? normal.rightbar : clampWidth(rightbarPreference, RIGHTBAR_MIN, viewport),
            viewportWidth: viewport,
            canShow: inFlow ? normal.rightbar > 0 : true,
          })}
        </RightbarColumn>
      </>
      {narrow && drawerOpen && (
        <button
          type="button"
          className={css.scrim}
          data-shell-scrim
          aria-label={t('drawer.dismiss')}
          onClick={() => { actions.toggleSidebar() }}
        />
      )}
      <div className={css.overlayLayer} data-shell-overlay>
        {overlays}
      </div>
      {floatConversation && currentSession !== undefined && (
        <section className={floatExpanded ? `${css.floatConversation} ${css.floatConversationExpanded}` : css.floatConversation}
          aria-label={t('float.title')}>
          <header className={css.floatHeader}>
            <span className={css.floatTitle}>{t('float.title')}</span>
            <span className={css.floatActions}>
              <button type="button" className={css.floatAction}
                aria-label={floatExpanded ? t('float.restore') : t('float.maximize')}
                onClick={() => { actions.toggleFloatConversationSize() }}>
                {floatExpanded ? '⤡' : '⤢'}
              </button>
              <button type="button" className={css.floatAction} aria-label={t('float.close')}
                onClick={() => { actions.closeFloatConversation() }}>×</button>
            </span>
          </header>
          {renderSlot('float.banner', {})}
          <div className={css.floatBody}>
            {renderSlot('main', {}, { entryKey: 'conversation' })}
          </div>
        </section>
      )}
      {/* The collapsed rail is fixed-width: no resize handle while closed, and
          the overlaid rails below the tablet breakpoint are not resizable. */}
      {inFlow && !sidebarCollapsed && <DragHandle side="sidebar" left={cols.sidebar} onStart={onSidebarStart} onDrag={onSidebarDrag} onEnd={onDragEnd} />}
      {inFlow && layoutInfo.rightbarShown && !layoutInfo.rightbarFullscreen && normal.rightbar > 0 && (
=======
      {drawer && <div className={css.drawerMask} data-sidebar-mask aria-hidden="true"
        onClick={drawerOpen ? () => { actions.toggleSidebar() } : undefined} />}
      <div className={css.sidebarCol}
        style={drawer ? { width: sidebarWidth } : undefined}
        {...{ inert: drawer && sidebarCollapsed ? '' : undefined }}>
        {sidebar}
      </div>
      <>
        <CenterColumn inert={drawerOpen}>{main}</CenterColumn>
        <RightbarColumn inert={drawerOpen}>
          {renderSlot('rightbar', { width: normal.rightbar, viewportWidth: viewport, canShow: normal.rightbar > 0 })}
        </RightbarColumn>
      </>
      <div className={css.bottomRow} data-shell-bottom {...{ inert: drawerOpen ? '' : undefined }}>
        {renderSlot('shell.bottom', {})}
      </div>
      <div className={css.overlayLayer} data-shell-overlay>
        {overlays}
      </div>
      {leadingMounted && (
        <div className={css.leadingSeat} data-shell-leading {...{ inert: drawerOpen ? '' : undefined }}>
          {leading}
        </div>
      )}
      {/* The collapsed rail is fixed-width: no resize handle while closed. */}
      {!drawer && !centeredSidebar && !sidebarCollapsed && <DragHandle side="sidebar" left={cols.sidebar} onStart={onSidebarStart} onDrag={onSidebarDrag} onEnd={onDragEnd} />}
      {layoutInfo.rightbarShown && !layoutInfo.rightbarFullscreen && normal.rightbar > 0 && (
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
        <DragHandle side="rightbar" left={viewport - normal.rightbar} onStart={onRightbarStart} onDrag={onRightbarDrag} onEnd={onDragEnd} />
      )}
    </div>
  )
}
