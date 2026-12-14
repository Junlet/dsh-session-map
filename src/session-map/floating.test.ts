/**
 * Frame-level overlay tests: geometry stays on screen, and the floating-mode
 * / open-state preferences round-trip through browser-local storage.
 *
 * @module dsh-session-map/session-map/floating.test
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clampFloatGeometry,
  loadFloatGeometry,
  resizeFloatGeometry,
  type FloatGeometry,
} from './floating'
import {
  DEFAULT_FLOAT_MODE,
  FLOAT_MAP_EVENT,
  FLOAT_MODE_EVENT,
  loadFloatMinimized,
  loadFloatMode,
  loadFloatOpen,
  loadSidebarButton,
  storeFloatMinimized,
  storeFloatMode,
  storeFloatOpen,
  storeSidebarButton,
  storeWheelMode,
  toggleFloatMap,
  WHEEL_MODE_EVENT,
  loadWheelMode,
  REUSE_TAB_EVENT,
  loadReuseTab,
  storeReuseTab,
  DETACHED_POPUP_EVENT,
  loadDetachedPopup,
  storeDetachedPopup,
} from './prefs'

/** A minimal localStorage face over a Map. */
function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => { values.clear() },
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    removeItem: (key: string) => { values.delete(key) },
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
  } as Storage
}

/** Geometry helper: a box fully described by its four numbers. */
function box(left: number, top: number, width: number, height: number): FloatGeometry {
  return { left, top, width, height }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  vi.stubGlobal('window', {
    innerWidth: 1440,
    innerHeight: 900,
    dispatchEvent: vi.fn(() => true),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('floating overlay geometry', () => {
  it('keeps a dragged panel inside the viewport', () => {
    const next = clampFloatGeometry(box(1400, 880, 760, 560), { width: 1440, height: 900 })
    expect(next.width).toBe(760)
    expect(next.height).toBe(560)
    expect(next.left).toBe(1440 - 760)
    expect(next.top).toBe(900 - 560)
  })

  it('holds minimum and maximum sizes', () => {
    const tiny = clampFloatGeometry(box(-10, -10, 10, 10), { width: 1200, height: 800 })
    expect(tiny).toEqual(box(0, 0, 320, 220))
    const huge = clampFloatGeometry(box(0, 0, 4000, 4000), { width: 2560, height: 1600 })
    expect(huge.width).toBe(2552)
    expect(huge.height).toBe(1592)
  })

  it('resizes from any edge or corner', () => {
    const base = box(100, 100, 600, 400)
    expect(resizeFloatGeometry(base, 'e', 40, 0)).toEqual(box(100, 100, 640, 400))
    expect(resizeFloatGeometry(base, 'w', -20, 0)).toEqual(box(80, 100, 620, 400))
    expect(resizeFloatGeometry(base, 's', 0, 30)).toEqual(box(100, 100, 600, 430))
    expect(resizeFloatGeometry(base, 'nw', -10, -15)).toEqual(box(90, 85, 610, 415))
    expect(resizeFloatGeometry(base, 'se', 25, 35)).toEqual(box(100, 100, 625, 435))
  })

  it('opens near the right edge with no persisted box', () => {
    const initial = loadFloatGeometry()
    expect(initial.width).toBe(760)
    expect(initial.height).toBe(560)
    expect(initial.left).toBe(1440 - 760 - 96)
    expect(initial.top).toBe(84)
  })
})

describe('floating map preferences', () => {
  it('ships enabled and closed', () => {
    expect(DEFAULT_FLOAT_MODE).toBe(true)
    expect(loadFloatMode()).toBe(true)
    expect(loadFloatOpen()).toBe(false)
  })

  it('round-trips mode and broadcasts the change', () => {
    storeFloatMode(false)
    expect(loadFloatMode()).toBe(false)
    const dispatched = vi.mocked(window.dispatchEvent).mock.calls.map(call => call[0])
    expect(dispatched.some(event => event instanceof Event && event.type === FLOAT_MODE_EVENT)).toBe(true)
  })

  it('toggles the open state', () => {
    expect(toggleFloatMap()).toBe(true)
    expect(loadFloatOpen()).toBe(true)
    const dispatched = vi.mocked(window.dispatchEvent).mock.calls.map(call => call[0])
    expect(dispatched.some(event => event instanceof Event && event.type === FLOAT_MAP_EVENT)).toBe(true)
    storeFloatOpen(false)
    expect(loadFloatOpen()).toBe(false)
  })

  it('remembers the folded state and resets it when reopening', () => {
    storeFloatMinimized(true)
    expect(loadFloatMinimized()).toBe(true)
    expect(toggleFloatMap()).toBe(true)
    expect(loadFloatMinimized()).toBe(false)
  })

  it('keeps the sidebar shortcut opt-in', () => {
    expect(loadSidebarButton()).toBe(false)
    storeSidebarButton(true)
    expect(loadSidebarButton()).toBe(true)
  })

  it('switches the wheel gesture between pan and zoom', () => {
    expect(loadWheelMode()).toBe('pan')
    storeWheelMode('zoom')
    expect(loadWheelMode()).toBe('zoom')
    const dispatched = vi.mocked(window.dispatchEvent).mock.calls.map(call => call[0])
    expect(dispatched.some(event => event instanceof Event && event.type === WHEEL_MODE_EVENT)).toBe(true)
    storeWheelMode('pan')
    expect(loadWheelMode()).toBe('pan')
  })

  it('reuses the current tab by default and can be turned off', () => {
    expect(loadReuseTab()).toBe(true)
    storeReuseTab(false)
    expect(loadReuseTab()).toBe(false)
    const dispatched = vi.mocked(window.dispatchEvent).mock.calls.map(call => call[0])
    expect(dispatched.some(event => event instanceof Event && event.type === REUSE_TAB_EVENT)).toBe(true)
    storeReuseTab(true)
    expect(loadReuseTab()).toBe(true)
  })

  it('keeps the always-on-top PiP window as the detached default', () => {
    expect(loadDetachedPopup()).toBe(false)
    storeDetachedPopup(true)
    expect(loadDetachedPopup()).toBe(true)
    const dispatched = vi.mocked(window.dispatchEvent).mock.calls.map(call => call[0])
    expect(dispatched.some(event => event instanceof Event && event.type === DETACHED_POPUP_EVENT)).toBe(true)
    storeDetachedPopup(false)
    expect(loadDetachedPopup()).toBe(false)
  })
})
