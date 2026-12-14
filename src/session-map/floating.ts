/**
 * The frame-level floating Session map.
 *
 * The conversation and the right column are both Session-scoped slots: React
 * remounts their entries when the foreground Session changes, which throws away
 * the canvas' zoom and pan. This panel registers into the layout's root-scoped
 * `shell.overlay` list instead. That slot is owned by the AppFrame and stays
 * mounted for the life of the page, so only the graph's *data* follows a
 * switch; the canvas component, its transform, and its drag state survive.
 *
 * The overlay body reuses the same canvas factory as the two Session-scoped
 * seats. Root scope supplies the global `useSessions` / `useWorkspaces` hooks;
 * the per-Session `useSession` / `useProjection` hooks are only used by the
 * overview body, so the map gets inert stand-ins for them.
 *
 * @module dsh-session-map/session-map/floating
 */
import * as React from 'react'
import * as ReactDOM from 'react-dom'
import { clampNumber } from './format'
import { mainSessionId } from './graph'
import {
  loadFloatMode,
  loadFloatOpen,
  storeFloatOpen,
  useFloatMinimized,
  useFloatMode,
  useFloatOpen,
  useDetachedPopup,
} from './prefs'
import type {
  SessionListState,
  SessionState,
  SessionViewProps,
  WorkspaceListState,
} from './views'

/** Slot id contribution for the frame-level overlay. */
export const FLOAT_MAP_ID = 'dsh-session-map.floating'

/** Browser-local key for the panel's last position and size. */
const FLOAT_GEOMETRY_KEY = 'dsh.session-map.floatGeometry'

/** Smallest usable panel width; every edge and corner can resize down to this. */
const MIN_WIDTH = 320

/** Smallest usable panel height; every edge and corner can resize down to this. */
const MIN_HEIGHT = 220

/** Where the panel opens when nothing has been persisted. */
const INITIAL_WIDTH = 760
const INITIAL_HEIGHT = 560
const INITIAL_TOP = 84
const INITIAL_RIGHT_GAP = 96

/** Panel box in viewport coordinates. */
export interface FloatGeometry {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Viewport size, narrowed to what geometry clamping reads. */
interface Viewport {
  readonly width: number
  readonly height: number
}

/** Which edge or corner is being pulled. */
export type ResizeKind = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/** One drag in progress. */
interface DragStart {
  readonly pointerId: number
  readonly kind: 'move' | ResizeKind
  readonly clientX: number
  readonly clientY: number
  readonly base: FloatGeometry
}

/** What root scope hands the overlay; both hooks are global standard hooks. */
export interface FloatingMapRootProps {
  readonly useSessions?: <Selected>(select: (state: SessionListState) => Selected) => Selected
  readonly useWorkspaces?: <Selected>(select: (state: WorkspaceListState) => Selected) => Selected
}

const EMPTY_SESSIONS: SessionListState = { ids: [], byId: {} }
const EMPTY_WORKSPACES: WorkspaceListState = { items: [] }
const EMPTY_SESSION: SessionState = { running: false, hasMore: false }

/** Stand-in used only when a host omits the global hook. */
function fallbackUseSessions<Selected>(select: (state: SessionListState) => Selected): Selected {
  return select(EMPTY_SESSIONS)
}

/** Stand-in used only when a host omits the global hook. */
function fallbackUseWorkspaces<Selected>(select: (state: WorkspaceListState) => Selected): Selected {
  return select(EMPTY_WORKSPACES)
}

/** Stand-in: the canvas never reads the seat's own Session state. */
function fallbackUseSession<Selected>(select: (state: SessionState) => Selected): Selected {
  return select(EMPTY_SESSION)
}

/** Stand-in: the canvas never reads a single projection key. */
const fallbackUseProjection = ((key: 'title' | 'sessionStats') => (
  key === 'title' ? null : undefined
)) as SessionViewProps['useProjection']

/**
 * The viewport the panel is laid out in.
 * @returns the live window size, or a desk-sized fallback outside a browser.
 */
function viewport(): Viewport {
  if (typeof window === 'undefined') return { width: 1400, height: 900 }
  return { width: window.innerWidth, height: window.innerHeight }
}

/**
 * Keep a panel box on screen and inside usable bounds.
 * @param geometry - the requested box.
 * @param bounds - the viewport it must fit in.
 * @returns the clamped box.
 */
export function clampFloatGeometry(geometry: FloatGeometry, bounds: Viewport): FloatGeometry {
  const width = clampNumber(geometry.width, MIN_WIDTH, Math.max(MIN_WIDTH, bounds.width - 8))
  const height = clampNumber(geometry.height, MIN_HEIGHT, Math.max(MIN_HEIGHT, bounds.height - 8))
  return {
    width,
    height,
    left: clampNumber(geometry.left, 0, Math.max(0, bounds.width - width)),
    top: clampNumber(geometry.top, 0, Math.max(0, bounds.height - height)),
  }
}

/**
 * Apply one edge/corner drag to a panel box.
 * @param base - the box when the drag began.
 * @param kind - the edge or corner being pulled.
 * @param across - horizontal pointer travel.
 * @param down - vertical pointer travel.
 * @returns the requested box, before viewport clamping.
 */
export function resizeFloatGeometry(
  base: FloatGeometry,
  kind: ResizeKind,
  across: number,
  down: number,
): FloatGeometry {
  let { left, top, width, height } = base
  if (kind.includes('w')) { left += across; width -= across }
  if (kind.includes('e')) { width += across }
  if (kind.includes('n')) { top += down; height -= down }
  if (kind.includes('s')) { height += down }
  return { left, top, width, height }
}

/**
 * Read the persisted panel box, re-clamped to this screen.
 * @returns a usable box.
 */
export function loadFloatGeometry(): FloatGeometry {
  const bounds = viewport()
  const initial = clampFloatGeometry({
    left: Math.max(0, bounds.width - INITIAL_WIDTH - INITIAL_RIGHT_GAP),
    top: INITIAL_TOP,
    width: INITIAL_WIDTH,
    height: INITIAL_HEIGHT,
  }, bounds)
  if (typeof localStorage === 'undefined') return initial
  try {
    const raw = localStorage.getItem(FLOAT_GEOMETRY_KEY)
    if (raw === null) return initial
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object') return initial
    const record = parsed as { readonly left?: unknown; readonly top?: unknown; readonly width?: unknown; readonly height?: unknown }
    if (![record.left, record.top, record.width, record.height].every(value => typeof value === 'number' && Number.isFinite(value))) return initial
    return clampFloatGeometry({
      left: record.left as number,
      top: record.top as number,
      width: record.width as number,
      height: record.height as number,
    }, bounds)
  } catch {
    return initial
  }
}

/**
 * Persist the panel box.
 * @param geometry - the box to restore after a reload.
 */
export function storeFloatGeometry(geometry: FloatGeometry): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(FLOAT_GEOMETRY_KEY, JSON.stringify(geometry))
  } catch {
    // A denied storage write only loses the remembered position.
  }
}

/**
 * React's root handle. Read from the already-external `react-dom` module: the
 * `react-dom/client` subpath expands to a wrapper that reads `process.env`,
 * which does not exist in the browser module table and breaks the import.
 */
type Root = {
  render(children: React.ReactNode): void
  unmount(): void
}
const createRoot = (ReactDOM as unknown as { createRoot: (container: HTMLElement) => Root }).createRoot

/** The Document Picture-in-Picture entry point, absent from older DOM libs. */
interface DocumentPip {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>
}
interface WindowWithPip extends Window {
  readonly documentPictureInPicture?: DocumentPip
}

/** Whether this browser can open an always-on-top document window. */
function pipSupported(): boolean {
  if (typeof window === 'undefined') return false
  return typeof (window as WindowWithPip).documentPictureInPicture?.requestWindow === 'function'
}

/**
 * Give a detached window the page's stylesheet and theme variables.
 *
 * The map CSS is injected as a style string by the plugin entry, and the DSH
 * theme lives in computed custom properties on the page root. A blank PiP
 * document has neither, so both are copied before the canvas mounts.
 * @param pipWindow - the window returned by `requestWindow`.
 */
function copyPageStyles(pipWindow: Window): void {
  const pipDoc = pipWindow.document
  const base = pipDoc.createElement('base')
  base.href = window.location.href
  pipDoc.head.appendChild(base)
  for (const node of Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))) {
    pipDoc.head.appendChild(node.cloneNode(true))
  }
  const computed = window.getComputedStyle(document.documentElement)
  for (let i = 0; i < computed.length; i += 1) {
    const name = computed.item(i)
    if (name.startsWith('--')) pipDoc.documentElement.style.setProperty(name, computed.getPropertyValue(name))
  }
  const sizing = pipDoc.createElement('style')
  sizing.textContent = 'html,body{height:100%;margin:0;overflow:hidden}body{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}#dsm-pip-root{width:100%;height:100%;display:flex;flex-direction:column}'
  pipDoc.head.appendChild(sizing)
  pipDoc.title = '会话图谱'
}

interface DetachedBodyProps {
  readonly MapBody: (props: SessionViewProps) => React.ReactElement
  readonly bodyProps: SessionViewProps
  readonly onReturn: () => void
  /** PiP has no native window controls, so only that mode draws our own. */
  readonly controls: boolean
}

/**
 * The detached window's own chrome. Folding only hides the canvas so its fiber
 * and view transform survive; the browser's PiP window size is fixed, so there
 * is no native minimise to call.
 * @param props - the shared canvas and the action that returns to the page.
 * @returns the window's full-height body.
 */
function DetachedBody(props: DetachedBodyProps): React.ReactElement {
  const [minimized, setMinimized] = React.useState(false)
  return React.createElement(
    'div',
    { className: 'dsmPip', 'data-minimized': minimized ? 'true' : undefined },
    React.createElement(
      'div',
      { className: 'dsmPip__head' },
      React.createElement('span', { className: 'dsmFloat__grip' }, '⠿'),
      React.createElement('span', { className: 'dsmFloat__title' }, '会话图谱 · 独立窗口'),
      props.controls
        ? React.createElement(
          React.Fragment,
          null,
          React.createElement('span', { className: 'dsmFloat__spacer' }),
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'dsmFloat__headBtn',
              title: minimized ? '展开图谱' : '最小化图谱（保持视图）',
              'aria-label': minimized ? '展开图谱' : '最小化图谱',
              onClick: () => { setMinimized(!minimized) },
            },
            minimized ? '▢' : '–',
          ),
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'dsmFloat__headBtn',
              title: '关闭独立窗口，回到页面内图谱',
              'aria-label': '回到页面内图谱',
              onClick: props.onReturn,
            },
            '⌂',
          ),
        )
        : null,
    ),
    minimized
      ? React.createElement('div', { className: 'dsmFloat__detached' }, '已最小化，点 ▢ 展开图谱')
      : React.createElement(
        'div',
        { className: 'dsmFloat__body' },
        React.createElement(props.MapBody, props.bodyProps),
      ),
  )
}

/**
 * Build the root-scope overlay component.
 *
 * The returned component is registered once, so React keeps the same fiber —
 * and the same canvas `ViewState` — while the conversation switches Sessions.
 * @param MapBody - the canvas factory's component, shared with the seats.
 * @returns the overlay component for `shell.overlay`.
 */
export function createFloatingMap(
  MapBody: (props: SessionViewProps) => React.ReactElement,
): (props: FloatingMapRootProps) => React.ReactElement {
  return function FloatingMap(props: FloatingMapRootProps): React.ReactElement {
    const [enabled] = useFloatMode()
    const [open, setOpen] = useFloatOpen()
    const [minimized, setMinimized] = useFloatMinimized()
    const [popupMode] = useDetachedPopup()
    const [geometry, setGeometry] = React.useState<FloatGeometry>(loadFloatGeometry)
    const [dragging, setDragging] = React.useState(false)
    const geometryRef = React.useRef(geometry)
    geometryRef.current = geometry
    const dragRef = React.useRef<DragStart | null>(null)
    const pipRef = React.useRef<{ win: Window; root: Root; host: HTMLElement } | null>(null)
    const [detached, setDetached] = React.useState(false)
    const [pipError, setPipError] = React.useState<string | null>(null)

    const useSessions = props.useSessions ?? fallbackUseSessions
    const useWorkspaces = props.useWorkspaces ?? fallbackUseWorkspaces
    const current = useSessions(state => state.current ?? mainSessionId(state.byId) ?? '')
    const bodyProps = React.useMemo<SessionViewProps>(() => ({
      sessionId: current,
      useSessions,
      useWorkspaces,
      useSession: fallbackUseSession,
      useProjection: fallbackUseProjection,
    }), [current, useSessions, useWorkspaces])

    const cleanupPip = React.useCallback((win?: Window): void => {
      const held = pipRef.current
      if (held === null || (win !== undefined && held.win !== win)) return
      pipRef.current = null
      held.root.unmount()
      held.host.remove()
      setDetached(false)
    }, [])

    const closeDetached = React.useCallback((): void => {
      const held = pipRef.current
      cleanupPip()
      if (held !== null && !held.win.closed) held.win.close()
    }, [cleanupPip])

    const mountDetached = (win: Window): void => {
      copyPageStyles(win)
      const host = win.document.createElement('div')
      host.id = 'dsm-pip-root'
      host.className = 'dsmFloat__body'
      win.document.body.appendChild(host)
      const root = createRoot(host)
      root.render(React.createElement(DetachedBody, {
        MapBody, bodyProps, onReturn: closeDetached, controls: !popupMode,
      }))
      pipRef.current = { win, root, host }
      setDetached(true)
      win.addEventListener('pagehide', () => { cleanupPip(win) })
      win.addEventListener('unload', () => { cleanupPip(win) })
    }

    const openDetached = (): void => {
      setPipError(null)
      const box = geometryRef.current
      if (popupMode) {
        // A normal window comes with native minimise/maximise controls, at the
        // cost of always-on-top. Browsers may ignore the geometry hints.
        const win = window.open('', 'dsh-session-map-detached',
          'popup=yes,width=' + Math.round(box.width) + ',height=' + Math.round(box.height)
          + ',left=' + Math.round(box.left) + ',top=' + Math.round(box.top))
        if (win === null) {
          setPipError('弹窗被浏览器拦截，请允许本站弹窗后重试')
          return
        }
        mountDetached(win)
        return
      }
      const service = (window as WindowWithPip).documentPictureInPicture
      if (service === undefined || typeof service.requestWindow !== 'function') {
        setPipError('当前浏览器不支持置顶独立窗口，可在设置里改用普通弹窗')
        return
      }
      // Transient activation dies across an await, so request first.
      void service.requestWindow({
        width: Math.round(box.width),
        height: Math.round(box.height),
      }).then(win => {
        mountDetached(win)
      }).catch(cause => {
        setPipError('打开独立窗口失败：' + String(cause))
      })
    }

    // A session switch while detached changes the props of the window's canvas;
    // rendering the same root keeps its fiber and therefore its view transform.
    React.useEffect(() => {
      const held = pipRef.current
      if (held !== null) held.root.render(React.createElement(DetachedBody, {
        MapBody, bodyProps, onReturn: closeDetached, controls: !popupMode,
      }))
    }, [bodyProps, MapBody, closeDetached, popupMode])

    // Closing the page panel or leaving floating mode must not strand a window.
    React.useEffect(() => {
      if (!enabled || !open) closeDetached()
    }, [enabled, open, closeDetached])

    React.useEffect(() => () => { closeDetached() }, [closeDetached])

    // A resized window must not leave the panel stranded off-screen.
    React.useEffect(() => {
      const onResize = (): void => {
        const next = clampFloatGeometry(geometryRef.current, viewport())
        geometryRef.current = next
        setGeometry(next)
      }
      window.addEventListener('resize', onResize)
      return () => { window.removeEventListener('resize', onResize) }
    }, [])

    React.useEffect(() => {
      if (!dragging) return undefined
      const onMove = (event: PointerEvent): void => {
        const drag = dragRef.current
        if (drag === null || event.pointerId !== drag.pointerId) return
        const across = event.clientX - drag.clientX
        const down = event.clientY - drag.clientY
        const requested: FloatGeometry = drag.kind === 'move'
          ? { ...drag.base, left: drag.base.left + across, top: drag.base.top + down }
          : resizeFloatGeometry(drag.base, drag.kind, across, down)
        const next = clampFloatGeometry(requested, viewport())
        geometryRef.current = next
        setGeometry(next)
      }
      const onEnd = (): void => {
        if (dragRef.current === null) return
        dragRef.current = null
        setDragging(false)
        storeFloatGeometry(geometryRef.current)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onEnd)
      window.addEventListener('pointercancel', onEnd)
      return () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onEnd)
        window.removeEventListener('pointercancel', onEnd)
      }
    }, [dragging])

    const beginDrag = (kind: 'move' | ResizeKind) => (event: React.PointerEvent<HTMLDivElement>): void => {
      if (event.button !== 0) return
      // Header buttons must stay clickable instead of starting a drag.
      const pressed = event.target as HTMLElement | null
      if (pressed?.closest?.('button') != null) return
      event.preventDefault()
      dragRef.current = {
        pointerId: event.pointerId,
        kind,
        clientX: event.clientX,
        clientY: event.clientY,
        base: geometryRef.current,
      }
      setDragging(true)
    }

    // Hooks above must run on every render. While the detached window owns the
    // canvas, the page panel is removed completely instead of holding a slot.
    if (!enabled || !open || detached) return React.createElement(React.Fragment)

    // Edge/corner hit areas. Only the bottom-right corner keeps the old
    // generic grip; every other side is draggable too.
    const edges: readonly { readonly kind: ResizeKind; readonly cls: string }[] = [
      { kind: 'n', cls: 'n' }, { kind: 's', cls: 's' },
      { kind: 'e', cls: 'e' }, { kind: 'w', cls: 'w' },
      { kind: 'ne', cls: 'ne' }, { kind: 'nw', cls: 'nw' },
      { kind: 'se', cls: 'se' }, { kind: 'sw', cls: 'sw' },
    ]

    return React.createElement(
      'div',
      {
        className: 'dsmFloat',
        'data-minimized': minimized ? 'true' : undefined,
        'data-detached': detached ? 'true' : undefined,
        'data-dragging': dragging ? 'true' : undefined,
        style: {
          left: geometry.left,
          top: geometry.top,
          width: minimized ? Math.min(geometry.width, 360) : geometry.width,
          height: minimized ? 34 : geometry.height,
        },
      },
      React.createElement(
        'div',
        {
          className: 'dsmFloat__head',
          onPointerDown: beginDrag('move'),
          onDoubleClick: () => { setMinimized(!minimized) },
        },
        React.createElement('span', { className: 'dsmFloat__grip' }, '⠿'),
        React.createElement('span', { className: 'dsmFloat__title' }, '会话图谱 · 悬浮'),
        React.createElement('span', { className: 'dsmFloat__spacer' }),
        pipError === null ? null : React.createElement('span', { className: 'dsmFloat__pipError' }, pipError),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'dsmFloat__headBtn',
            title: detached
              ? '回到页面内的悬浮图谱'
              : popupMode
                ? '在普通弹窗中显示（可最小化/最大化，不置顶）'
                : '在置顶独立窗口中显示（可拖到浏览器外）',
            'aria-label': detached ? '回到页面内的悬浮图谱' : '在独立窗口中显示',
            disabled: !detached && !popupMode && !pipSupported(),
            onClick: detached ? closeDetached : openDetached,
          },
          detached ? '⌂' : '⧉',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'dsmFloat__headBtn',
            disabled: detached,
            title: minimized ? '展开悬浮图谱' : '最小化悬浮图谱（保留图谱状态）',
            'aria-label': minimized ? '展开悬浮图谱' : '最小化悬浮图谱',
            onClick: () => { setMinimized(!minimized) },
          },
          minimized ? '▢' : '–',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'dsmFloat__headBtn',
            title: '关闭悬浮图谱',
            'aria-label': '关闭悬浮图谱',
            onClick: () => { setMinimized(false); setOpen(false) },
          },
          '×',
        ),
      ),
      // Kept in the tree while folded: unmounting would reset zoom and pan.
      // The detached case returns earlier, so only one canvas renders here.
      React.createElement(
        'div',
        { className: 'dsmFloat__body', style: minimized ? { display: 'none' } : undefined },
        React.createElement(MapBody, bodyProps),
      ),
      ...edges.map(edge => React.createElement('div', {
        key: edge.kind,
        className: 'dsmFloat__edge dsmFloat__edge--' + edge.cls,
        title: '拖动调整大小',
        onPointerDown: beginDrag(edge.kind),
      })),
    )
  }
}

/**
 * Whether the overlay is currently meant to be on screen; used by the launcher
 * and the pin keeper without subscribing to the preference in those seats.
 */
export function floatingMapEnabled(): boolean {
  return loadFloatMode() && loadFloatOpen()
}
