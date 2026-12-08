/**
 * Optional left-sidebar entry for the Session map.
 *
 * The entry behaves exactly like the shipped "插件" row: the shell's
 * `sidebar.panellist` button calls `layout.selectPanel(id)`, and the matching
 * `main` panel takes over the centre column. The `main` slot is root-scoped, so
 * switching Sessions while this panel is selected does not remount the canvas
 * and its zoom/pan survive — the same guarantee as the floating overlay, with
 * a full-page surface instead of a window.
 *
 * @module dsh-session-map/session-map/sidebar-button
 */
import * as React from 'react'
import { mainSessionId } from './graph'
import type {
  SessionListState,
  SessionState,
  SessionViewProps,
  WorkspaceListState,
} from './views'

/** Sidebar row id, also the `main` panel key it selects. */
export const SIDEBAR_MAP_ID = 'dsh-session-map.sidebar-map'

/** Root-scope props used by both the glyph and the full-page panel. */
interface RootMapProps {
  readonly useSessions?: <Selected>(select: (state: SessionListState) => Selected) => Selected
  readonly useWorkspaces?: <Selected>(select: (state: WorkspaceListState) => Selected) => Selected
  readonly size?: number
  readonly active?: boolean
}

const EMPTY_SESSIONS: SessionListState = { ids: [], byId: {} }
const EMPTY_WORKSPACES: WorkspaceListState = { items: [] }
const EMPTY_SESSION: SessionState = { running: false, hasMore: false }

/** Stand-in for a host that omits a global hook. */
function fallbackUseSessions<Selected>(select: (state: SessionListState) => Selected): Selected {
  return select(EMPTY_SESSIONS)
}

/** Stand-in for a host that omits a global hook. */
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
 * Build the sidebar row's glyph: a branch/turn-tree mark in `currentColor`,
 * matching the other panel icons.
 * @returns the component registered into `sidebar.panellist`.
 */
export function createSidebarMapButton(): (props: RootMapProps) => React.ReactElement {
  return function SidebarMapButton(props: RootMapProps): React.ReactElement {
    const size = props.size ?? 18
    return React.createElement(
      'span',
      {
        className: 'dsmSideMap' + (props.active === true ? ' dsmSideMap--active' : ''),
        title: '会话图谱',
      },
      React.createElement(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 18 18',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        React.createElement('path', {
          d: 'M4 3v7a2 2 0 0 0 2 2h4M4 3h.01M13 5v5a2 2 0 0 1-2 2H6M13 5h.01M10 12v2M10 14h.01',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      ),
    )
  }
}

/**
 * Build the full-page `main` panel body.
 *
 * The component is created once, so the selected panel keeps the same fiber
 * while the conversation changes Sessions underneath it.
 * @param MapBody - the canvas factory's component, shared with the other seats.
 * @returns the component registered into `main`.
 */
export function createMainMapPanel(
  MapBody: (props: SessionViewProps) => React.ReactElement,
): (props: RootMapProps) => React.ReactElement {
  return function MainMapPanel(props: RootMapProps): React.ReactElement {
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

    return React.createElement(
      'div',
      { className: 'dsmMain' },
      React.createElement(MapBody, bodyProps),
    )
  }
}
