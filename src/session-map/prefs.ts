/**
 * Browser-local preferences shared by the Session map canvas, its Settings
 * page, and the sidebar's branch filter.
 *
 * Both keys are plain localStorage values rather than Host settings: the
 * sidebar plugin reads them without depending on this package, and the map
 * must behave the same before the first Settings visit.
 *
 * @module dsh-session-map/session-map/prefs
 */
import * as React from 'react'
import { DEFAULT_PIN_MAP, PIN_MAP_EVENT, PIN_MAP_KEY } from './constants'

/** Browser-local key shared with the sidebar plugin's branch-row filter. */
export const DIRECTORY_PREFS_KEY = 'dsh.session-map.directoryBranches'

/** Window event that lets both same-tab canvases and the sidebar re-read the preference. */
export const DIRECTORY_PREFS_EVENT = 'dsh-session-map:directory-prefs'

/**
 * Which Sessions the workspace directory should list. `mainOnly` hides fork
 * descendants by default; `mains` holds the branches the reader promoted.
 */
export interface DirectoryPrefs {
  readonly mainOnly: boolean
  readonly mains: readonly string[]
}

/** Shipped directory preference: one main conversation per tree. */
export const DEFAULT_DIRECTORY_PREFS: DirectoryPrefs = { mainOnly: true, mains: [] }

/**
 * Read this browser's directory preference. Malformed values fall back to the
 * shipped default so a corrupted key never hides the whole sidebar.
 * @returns the parsed preference.
 */
export function loadDirectoryPrefs(): DirectoryPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_DIRECTORY_PREFS
  try {
    const raw = localStorage.getItem(DIRECTORY_PREFS_KEY)
    if (raw === null) return DEFAULT_DIRECTORY_PREFS
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_DIRECTORY_PREFS
    const record = parsed as { mainOnly?: unknown; mains?: unknown }
    const mains = Array.isArray(record.mains)
      ? record.mains.filter((id): id is string => typeof id === 'string' && id !== '')
      : []
    return { mainOnly: record.mainOnly !== false, mains }
  } catch {
    return DEFAULT_DIRECTORY_PREFS
  }
}

/**
 * Persist the directory preference and wake every reader in this tab.
 * @param prefs - the new preference.
 */
export function storeDirectoryPrefs(prefs: DirectoryPrefs): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(DIRECTORY_PREFS_KEY, JSON.stringify(prefs))
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DIRECTORY_PREFS_EVENT))
}

/**
 * Subscribe one mounted surface to the shared directory preference.
 * @returns the current value and a setter that broadcasts it.
 */
export function useDirectoryPrefs(): [DirectoryPrefs, (next: DirectoryPrefs) => void] {
  const [prefs, setPrefs] = React.useState<DirectoryPrefs>(loadDirectoryPrefs)
  React.useEffect(() => {
    const sync = (): void => { setPrefs(loadDirectoryPrefs()) }
    window.addEventListener(DIRECTORY_PREFS_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(DIRECTORY_PREFS_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: DirectoryPrefs): void => {
    storeDirectoryPrefs(next)
    setPrefs(next)
  }, [])
  return [prefs, update]
}

/**
 * Read the "keep the map in the right column" preference.
 * @returns true when every Session switch should reopen the map.
 */
export function loadPinMap(): boolean {
  if (typeof localStorage === 'undefined') return DEFAULT_PIN_MAP
  try {
    const raw = localStorage.getItem(PIN_MAP_KEY)
    if (raw === null) return DEFAULT_PIN_MAP
    return raw !== 'false'
  } catch {
    return DEFAULT_PIN_MAP
  }
}

/**
 * Persist the pin preference and wake the plugin-wide keeper.
 * @param pinned - whether the map should follow every Session switch.
 */
export function storePinMap(pinned: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PIN_MAP_KEY, pinned ? 'true' : 'false')
    } catch {
      // The page still behaves as chosen until reload.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PIN_MAP_EVENT))
}

/**
 * Subscribe one mounted surface to the shared pin preference.
 * @returns the current value and a setter that broadcasts it.
 */
export function usePinMap(): [boolean, (next: boolean) => void] {
  const [pinned, setPinned] = React.useState<boolean>(loadPinMap)
  React.useEffect(() => {
    const sync = (): void => { setPinned(loadPinMap()) }
    window.addEventListener(PIN_MAP_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(PIN_MAP_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storePinMap(next)
    setPinned(next)
  }, [])
  return [pinned, update]
}

/** Browser-local key for the global floating map mode. */
export const FLOAT_MODE_KEY = 'dsh.session-map.floatMode'

/** Window event that announces a floating-mode preference change in this tab. */
export const FLOAT_MODE_EVENT = 'dsh-session-map:float-mode'

/** Shipped floating mode: the header button opens the frame-level overlay. */
export const DEFAULT_FLOAT_MODE = true

/** Browser-local key for whether the floating map is on screen. */
export const FLOAT_OPEN_KEY = 'dsh.session-map.floatOpen'

/** Window event that toggles the floating map in every mounted seat. */
export const FLOAT_MAP_EVENT = 'dsh-session-map:float-map'

/**
 * Read the floating-map preference.
 * @returns true when the header button should use the global overlay.
 */
export function loadFloatMode(): boolean {
  if (typeof localStorage === 'undefined') return DEFAULT_FLOAT_MODE
  try {
    const raw = localStorage.getItem(FLOAT_MODE_KEY)
    return raw === null ? DEFAULT_FLOAT_MODE : raw !== 'false'
  } catch {
    return DEFAULT_FLOAT_MODE
  }
}

/**
 * Persist the floating-mode preference and wake every reader in this tab.
 * @param enabled - whether the header button uses the global overlay.
 */
export function storeFloatMode(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(FLOAT_MODE_KEY, enabled ? 'true' : 'false')
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FLOAT_MODE_EVENT))
}

/** Subscribe one mounted surface to the floating-mode preference. */
export function useFloatMode(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = React.useState<boolean>(loadFloatMode)
  React.useEffect(() => {
    const sync = (): void => { setEnabled(loadFloatMode()) }
    window.addEventListener(FLOAT_MODE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FLOAT_MODE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storeFloatMode(next)
    setEnabled(next)
  }, [])
  return [enabled, update]
}

/**
 * Whether the floating map is on screen.
 * @returns the persisted open state, false before the first toggle.
 */
export function loadFloatOpen(): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    return localStorage.getItem(FLOAT_OPEN_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * Persist the floating map's open state and wake every mounted seat.
 * @param open - whether the overlay should be drawn.
 */
export function storeFloatOpen(open: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(FLOAT_OPEN_KEY, open ? 'true' : 'false')
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FLOAT_MAP_EVENT))
}

/** Toggle the floating map and return its new state. */
export function toggleFloatMap(): boolean {
  const next = !loadFloatOpen()
  // Opening always restores a panel the reader had folded away.
  if (next) storeFloatMinimized(false)
  storeFloatOpen(next)
  return next
}

/**
 * Activate from the sidebar button: unfold a minimized panel before closing it.
 * @returns the panel's open state after the action.
 */
export function activateFloatMap(): boolean {
  if (loadFloatMinimized()) {
    storeFloatMinimized(false)
    if (!loadFloatOpen()) storeFloatOpen(true)
    return true
  }
  return toggleFloatMap()
}

/** Subscribe one mounted surface to the floating map's open state. */
export function useFloatOpen(): [boolean, (next: boolean) => void] {
  const [open, setOpen] = React.useState<boolean>(loadFloatOpen)
  React.useEffect(() => {
    const sync = (): void => { setOpen(loadFloatOpen()) }
    window.addEventListener(FLOAT_MAP_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FLOAT_MAP_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storeFloatOpen(next)
    setOpen(next)
  }, [])
  return [open, update]
}

/** Browser-local key for the floating map's folded state. */
export const FLOAT_MINIMIZED_KEY = 'dsh.session-map.floatMinimized'

/** Window event that announces a fold/unfold in this tab. */
export const FLOAT_MINIMIZE_EVENT = 'dsh-session-map:float-minimize'

/** Browser-local key for the optional left sidebar shortcut. */
export const SIDEBAR_BUTTON_KEY = 'dsh.session-map.sidebarButton'

/** Window event that announces a sidebar-button preference change. */
export const SIDEBAR_BUTTON_EVENT = 'dsh-session-map:sidebar-button'

/** Shipped sidebar shortcut state: opt-in. */
export const DEFAULT_SIDEBAR_BUTTON = false

/**
 * Whether the floating panel is folded to its title bar.
 * @returns true when only the header should be drawn.
 */
export function loadFloatMinimized(): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    return localStorage.getItem(FLOAT_MINIMIZED_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * Persist the folded state and wake every mounted seat.
 * @param minimized - whether to fold the panel.
 */
export function storeFloatMinimized(minimized: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(FLOAT_MINIMIZED_KEY, minimized ? 'true' : 'false')
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FLOAT_MINIMIZE_EVENT))
}

/** Subscribe one mounted surface to the folded state. */
export function useFloatMinimized(): [boolean, (next: boolean) => void] {
  const [minimized, setMinimized] = React.useState<boolean>(loadFloatMinimized)
  React.useEffect(() => {
    const sync = (): void => { setMinimized(loadFloatMinimized()) }
    window.addEventListener(FLOAT_MINIMIZE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FLOAT_MINIMIZE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storeFloatMinimized(next)
    setMinimized(next)
  }, [])
  return [minimized, update]
}

/**
 * Whether the left sidebar's global-panel list should carry a map shortcut.
 * @returns the opt-in preference.
 */
export function loadSidebarButton(): boolean {
  if (typeof localStorage === 'undefined') return DEFAULT_SIDEBAR_BUTTON
  try {
    const raw = localStorage.getItem(SIDEBAR_BUTTON_KEY)
    return raw === null ? DEFAULT_SIDEBAR_BUTTON : raw !== 'false'
  } catch {
    return DEFAULT_SIDEBAR_BUTTON
  }
}

/**
 * Persist the sidebar shortcut preference and wake the plugin.
 * @param enabled - whether to register the row.
 */
export function storeSidebarButton(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SIDEBAR_BUTTON_KEY, enabled ? 'true' : 'false')
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SIDEBAR_BUTTON_EVENT))
}

/** Subscribe one mounted surface to the sidebar shortcut preference. */
export function useSidebarButton(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = React.useState<boolean>(loadSidebarButton)
  React.useEffect(() => {
    const sync = (): void => { setEnabled(loadSidebarButton()) }
    window.addEventListener(SIDEBAR_BUTTON_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SIDEBAR_BUTTON_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storeSidebarButton(next)
    setEnabled(next)
  }, [])
  return [enabled, update]
}

/** What a plain wheel gesture does inside the map canvas. */
export type WheelMode = 'pan' | 'zoom'

/** Browser-local key for the map wheel gesture. */
export const WHEEL_MODE_KEY = 'dsh.session-map.wheelMode'

/** Window event that announces a wheel-mode change in this tab. */
export const WHEEL_MODE_EVENT = 'dsh-session-map:wheel-mode'

/** Shipped wheel behaviour: plain wheel pans vertically. */
export const DEFAULT_WHEEL_MODE: WheelMode = 'pan'

/**
 * Read this browser's map wheel preference.
 * @returns the wheel gesture mode.
 */
export function loadWheelMode(): WheelMode {
  if (typeof localStorage === 'undefined') return DEFAULT_WHEEL_MODE
  try {
    const raw = localStorage.getItem(WHEEL_MODE_KEY)
    return raw === 'zoom' ? 'zoom' : 'pan'
  } catch {
    return DEFAULT_WHEEL_MODE
  }
}

/**
 * Persist the wheel preference and wake every mounted canvas.
 * @param mode - the wheel gesture mode.
 */
export function storeWheelMode(mode: WheelMode): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(WHEEL_MODE_KEY, mode)
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(WHEEL_MODE_EVENT))
}

/** Subscribe one mounted canvas to the wheel preference. */
export function useWheelMode(): [WheelMode, (next: WheelMode) => void] {
  const [mode, setMode] = React.useState<WheelMode>(loadWheelMode)
  React.useEffect(() => {
    const sync = (): void => { setMode(loadWheelMode()) }
    window.addEventListener(WHEEL_MODE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(WHEEL_MODE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: WheelMode): void => {
    storeWheelMode(next)
    setMode(next)
  }, [])
  return [mode, update]
}

/** Browser-local key for reusing the current tab page when the map jumps. */
export const REUSE_TAB_KEY = 'dsh.session-map.reuseTab'

/** Window event that announces a reuse-tab change in this tab. */
export const REUSE_TAB_EVENT = 'dsh-session-map:reuse-tab'

/** Shipped behaviour: a double-click jump keeps the tab strip's length. */
export const DEFAULT_REUSE_TAB = true

/**
 * Read this browser's reuse-tab preference.
 * @returns whether a jump should reuse the tab page already on screen.
 */
export function loadReuseTab(): boolean {
  if (typeof localStorage === 'undefined') return DEFAULT_REUSE_TAB
  try {
    const raw = localStorage.getItem(REUSE_TAB_KEY)
    return raw === null ? DEFAULT_REUSE_TAB : raw !== 'false'
  } catch {
    return DEFAULT_REUSE_TAB
  }
}

/**
 * Persist the reuse-tab preference and wake every mounted canvas.
 * @param enabled - whether a jump should reuse the current tab page.
 */
export function storeReuseTab(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(REUSE_TAB_KEY, enabled ? 'true' : 'false')
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(REUSE_TAB_EVENT))
}

/** Subscribe one mounted canvas to the reuse-tab preference. */
export function useReuseTab(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = React.useState<boolean>(loadReuseTab)
  React.useEffect(() => {
    const sync = (): void => { setEnabled(loadReuseTab()) }
    window.addEventListener(REUSE_TAB_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(REUSE_TAB_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storeReuseTab(next)
    setEnabled(next)
  }, [])
  return [enabled, update]
}

/** Browser-local key for the detached window implementation. */
export const DETACHED_POPUP_KEY = 'dsh.session-map.detachedPopup'

/** Window event that announces a detached-window mode change in this tab. */
export const DETACHED_POPUP_EVENT = 'dsh-session-map:detached-popup'

/** Shipped mode: an always-on-top Document Picture-in-Picture window. */
export const DEFAULT_DETACHED_POPUP = false

/**
 * Read this browser's detached-window preference.
 * @returns true for a normal popup, false for Document PiP.
 */
export function loadDetachedPopup(): boolean {
  if (typeof localStorage === 'undefined') return DEFAULT_DETACHED_POPUP
  try {
    const raw = localStorage.getItem(DETACHED_POPUP_KEY)
    return raw === null ? DEFAULT_DETACHED_POPUP : raw !== 'false'
  } catch {
    return DEFAULT_DETACHED_POPUP
  }
}

/**
 * Persist the detached-window preference and wake every mounted overlay.
 * @param enabled - whether to use a normal popup instead of PiP.
 */
export function storeDetachedPopup(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(DETACHED_POPUP_KEY, enabled ? 'true' : 'false')
    } catch {
      // The in-memory value still drives this page.
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DETACHED_POPUP_EVENT))
}

/** Subscribe to the detached-window preference. */
export function useDetachedPopup(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = React.useState<boolean>(loadDetachedPopup)
  React.useEffect(() => {
    const sync = (): void => { setEnabled(loadDetachedPopup()) }
    window.addEventListener(DETACHED_POPUP_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(DETACHED_POPUP_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const update = React.useCallback((next: boolean): void => {
    storeDetachedPopup(next)
    setEnabled(next)
  }, [])
  return [enabled, update]
}
