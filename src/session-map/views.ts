/**
 * The three View bodies: the plain Session overview (Conversation tab and
 * right-column tab), the launcher button, and the turn-tree canvas factory.
 *
 * They receive everything through their composed props and a {@link
 * SessionMapRuntime}; `ctx` never crosses this boundary, so a body can be
 * rendered by a test or by the slot renderer without a runtime.
 *
 * @module dsh-session-map/session-map/views
 */
import * as React from 'react'
import {
  BASE_ZOOM,
  EDGE_CLASS,
  MAP_KIND,
  MARKER_H,
  MARKER_W,
  MAX_ZOOM,
  MENU_H,
  MENU_INSET,
  MENU_W,
  MIN_ZOOM,
  NODE_H,
  NODE_W,
  OPEN_IN_CURRENT_TAB_EVENT,
  OPEN_IN_NEW_TAB_EVENT,
  OVERVIEW_KIND,
  PAD,
  CLOSE_TAB_EVENT,
  RUN_FOLD_MIN,
  WHEEL_LINE,
  WHEEL_ZOOM_BASE,
  WHEEL_ZOOM_MAX_STEP,
  WHEEL_ZOOM_MIN_DELTA,
} from './constants'
import { requestSessionDelete, SessionDeleteError } from './delete'
import {
  buildGraph,
  mainSessionId,
  type GraphNode,
  type GraphSession,
  type SessionSummary,
  type TreeDirection,
  type TurnMessage,
  type WorkspaceGroup,
} from './graph'
import { useFlag, withMember, type Flag } from './flags'
import { clampNumber, errorText, formatCount, formatMs } from './format'
import { currentForkParents, refreshSessionForks, subscribeSessionForks } from './forks'
import { loadSessionCreatedAt } from './lineage'
import { toggleFloatMap, useDirectoryPrefs, useFloatMode, useReuseTab, useWheelMode, type WheelMode } from './prefs'

// The toolbar's keyboard glyph. A dynamic package carries no icon library, so
// the shape is drawn inline.
const KEYBOARD_GLYPH = React.createElement(
  'svg',
  { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' },
  React.createElement('rect', {
    x: 1, y: 3.5, width: 14, height: 9, rx: 2,
    fill: 'none', stroke: 'currentColor', strokeWidth: 1.2,
  }),
  React.createElement('path', {
    d: 'M3.5 6.5h1M6 6.5h1M8.5 6.5h1M11 6.5h1.5M4 9.5h8',
    fill: 'none', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round',
  }),
)

/** One Session's shared projection read as the Session list publishes it. */
export interface SessionProjectionSnapshot {
  /**
   * Current wire values. For an opened Session this is every projected value;
   * for the rows of a listed cold Session it is the summary key set, which
   * excludes `turnOutline` — see {@link outlineReadStateOf}.
   */
  readonly values: Readonly<Record<string, unknown>>
  /** The projection read's own state, as the Session Controller reports it. */
  readonly state?: string | undefined
  readonly error?: unknown
}

/** Session list state, narrowed to the fields the canvas reads. */
export interface SessionListState {
  readonly ids: readonly string[]
  readonly byId: Readonly<Record<string, SessionSummary>>
  /**
   * Foreground Session id, when the build publishes one. The 0.1.7 Session list
   * snapshot dropped it, so the canvas derives it with
   * {@link mainSessionId} instead; see {@link foregroundSessionId}.
   */
  readonly current?: string | undefined
  /**
   * Shared projection reads by Session. The list's summary carries only the
   * keys whose projection units do not opt out of summaries, and `turnOutline`
   * does opt out, so the canvas cannot read every listed Session's outline
   * from {@link SessionSummary.projectionValues}; it reads the controller's
   * shared store instead, which a projection read fills. Absent in older
   * snapshots, where the rows already carried the outline and no read is
   * needed.
   */
  readonly projectionsBySession?: Readonly<Record<string, SessionProjectionSnapshot>> | undefined
}

/** The seat's own Session lifecycle state, narrowed to the fields the overview reads. */
export interface SessionState {
  readonly running: boolean
  /**
   * Submissions admitted but not consumed yet, as the current builds name them.
   * Both names stay declared because the snapshot the seat publishes is wire
   * data, not a type this plugin controls; see {@link waitingCount}.
   */
  readonly pendingSubmissions?: readonly unknown[] | undefined
  /** The name older builds gave the same list. */
  readonly queue?: readonly unknown[] | undefined
  readonly hasMore: boolean
}

/** Workspace list state, narrowed to the groups the canvas orders trees by. */
export interface WorkspaceListState {
  readonly items: readonly WorkspaceGroup[]
  /** Complete archive set the Workspace Controller publishes, when the host has one. */
  readonly archivedSessionIds?: readonly string[] | undefined
}

/** The `sessionStats` projection the Host computes for one Session. */
export interface SessionStatsView {
  readonly turns: number
  readonly steps: number
  readonly llmMs: number
  readonly toolMs: number
  readonly decodeTokens: number
}

/**
 * The Host-computed projection reader the seat supplies, narrowed to the two
 * keys this plugin reads. Either key is absent until the Host's projection unit
 * for it has landed a baseline.
 */
export interface ProjectionReader {
  (key: 'title'): string | null | undefined
  (key: 'sessionStats'): SessionStatsView | undefined
}

/**
 * Composed props one Session-scoped seat hands its body: the framework hooks
 * for the Session list, the Workspace list, the seat's own Session and its
 * projection values, plus the identity of the Session being drawn.
 */
export interface SessionViewProps {
  /** Session this seat is drawing. */
  readonly sessionId: string
  useSessions<Selected>(select: (state: SessionListState) => Selected): Selected
  useWorkspaces<Selected>(select: (state: WorkspaceListState) => Selected): Selected
  useSession<Selected>(select: (state: SessionState) => Selected): Selected
  useProjection: ProjectionReader
}

/** The right column's navigation operations this plugin calls. */
export interface SidebarRightFace {
  openTab(kind: string): void
  active(): { readonly kind: string; readonly id: string } | undefined
  close(tabId: string): void
  /**
   * Whether the column is currently showing its panel.
   *
   * `active()` still reports the layout's active tab while the column is
   * collapsed, so a toggle must not read "the map is active" as "the map is on
   * screen". Absent in older hosts, where the previous behaviour is kept.
   */
  isExpanded?(): boolean
  /**
   * The Session the right column is bound to, changing before its new store is
   * adopted. The pin keeper subscribes here; older hosts simply omit it.
   */
  readonly mounted?: {
    get(): string | undefined
    subscribe(listener: () => void): () => void
  }
}

/** One loaded Session event row, narrowed to what the canvas reads. */
export interface SessionEventEntryFace {
  readonly type: 'event' | 'transient'
  readonly event?: {
    readonly type: string
    readonly seq: number
    readonly data?: unknown
  } | undefined
}

/** One synchronous delta of the loaded event window. */
export interface SessionEventChangeFace {
  readonly kind: string
  readonly entries?: readonly SessionEventEntryFace[] | undefined
}

/** The observable event window one retained Session binding exposes. */
export interface SessionEventWindowFace {
  readonly entries: readonly SessionEventEntryFace[]
  readonly revision?: number | undefined
  readonly change?: SessionEventChangeFace | undefined
}

/** The client Session Controller operations the canvas calls. */
export interface SessionEventSourceFace {
  getSnapshot(): SessionEventWindowFace
  subscribe(listener: () => void): () => void
}

/** One prompt acceptance result, narrowed to the fields the composer reads. */
export interface SessionPromptResult {
  readonly ok: boolean
  readonly error?: { readonly message?: string | undefined } | undefined
}

/** The Session write verbs the composer and the branch action call. */
export interface SessionWriteFace {
  prompt(
    content: readonly { readonly type: 'text'; readonly text: string }[],
    mode: 'queue' | 'steer',
  ): Promise<SessionPromptResult>
  readonly sessionId?: string | undefined
}

/** The client Session Controller operations the canvas calls. */
export interface SessionEventsFace {
  retain(id: string, options: { readonly source: string }): {
    readonly binding: {
      readonly eventSource: SessionEventSourceFace
      readonly session?: SessionWriteFace | undefined
    }
    readonly ready?: Promise<unknown> | undefined
    release(): void
  }
  /**
   * Borrow an already-live binding without extending its lifetime.
   * @param id - the Session to read.
   * @returns the live binding, or `undefined` when nothing retains it.
   */
  binding?(id: string): { readonly session?: SessionWriteFace | undefined } | undefined
  /**
   * Fork a Session at an exact inclusive event seq (or its latest completed
   * turn when omitted).
   * @param options - source Session and optional cut.
   * @returns the new child Session id.
   */
  fork?(options: {
    readonly sessionId: string
    readonly atSeq?: number
    readonly increaseTitle?: boolean
  }): Promise<string>
  /**
   * Read one Session's complete projections, including the summary-excluded
   * keys such as `turnOutline`, without opening its conversation.
   *
   * Optional: builds whose list rows still carry the outline need no read, and
   * a composition without the controller keeps the outline-only canvas.
   * @param sessionId - the Session to read.
   * @returns completion of the shared read.
   */
  refreshProjections?(sessionId: string): Promise<void>
  /**
   * Re-pull the Session list from the Host after a permanent deletion, so the
   * removed id leaves every canvas and directory row at once.
   * @returns completion of the baseline pull.
   */
  refresh?(): Promise<void>
}

/**
 * What the bodies call back into the plugin with. Every member resolves its
 * service when it is called, so a mounted body never holds a service handle.
 */
export interface SessionMapRuntime {
  /**
   * The right column.
   * @returns the navigation face.
   * @throws when no service provides `sidebarRight`.
   */
  sidebarRight(): SidebarRightFace
  /**
   * Select a Session in the app, through whichever navigation service is present.
   * @param sessionId - the Session to show.
   */
  openSession(sessionId: string): void
  /**
   * The client Session Controller, when the app provides it. The canvas reads
   * the loaded event windows of the current Session and its ancestors from it;
   * a composition without it simply keeps the outline's one node per turn.
   * @returns the service, or `undefined` when absent.
   */
  sessions?(): SessionEventsFace | undefined
  /**
   * Archive one Session from the Workspace grouping surfaces.
   * @param sessionId - the Session to archive.
   */
  archiveSession?(sessionId: string): Promise<void>
  /**
   * Unarchive one Session so the directory lists it again.
   * @param sessionId - the Session to restore.
   */
  unarchiveSession?(sessionId: string): Promise<void>
  /**
   * Rename one Session. The Host resumes the Session briefly to apply the
   * title, so an attached call cannot reuse this service while that happens.
   * @param sessionId - the Session to rename.
   * @param title - the new title.
   */
  renameSession?(sessionId: string, title: string): Promise<void>
}

/** The overview's read of one Session. */
interface OverviewData {
  readonly title: string | null | undefined
  readonly stats: SessionStatsView | undefined
  readonly running: boolean
  readonly queueLength: number
  readonly hasMore: boolean
}

/** The canvas transform: scale plus the stage's translation inside the panel. */
export interface ViewState {
  readonly zoom: number
  readonly x: number
  readonly y: number
}

/** One in-flight pan, anchored at the pointer and at the translation it started from. */
interface DragState {
  readonly pointerX: number
  readonly pointerY: number
  readonly x: number
  readonly y: number
}

/** The panel's inner box, in pixels. */
interface PanelSize {
  readonly width: number
  readonly height: number
}

/**
 * What the toolbar's scope switch holds: the current Session's own tree, or
 * every listed Session.
 */
export type MapScope = 'current' | 'all'

/**
 * The scope a canvas opens in before the reader picks one.
 *
 * A reader arrives with one Session in mind — the one the app is showing — so
 * the canvas opens on that Session's tree instead of on the whole map. The
 * toolbar switch is how the whole map is asked for.
 */
export const DEFAULT_MAP_SCOPE: MapScope = 'current'

/**
 * Which way a canvas lays its trees out before the reader picks.
 *
 * A fork reads as a descent: the turn being read sits under the inherited turns
 * it came from, and its own branches hang below it. The toolbar switch is how the
 * older left-to-right layout is asked for.
 */
export const DEFAULT_MAP_DIRECTION: TreeDirection = 'vertical'

/**
 * Whether long straight runs fold by default. The reader arrives with the map
 * meant to show every turn, so only a run long enough to stop being a map is
 * folded; the toolbar switch is how all of them are asked for.
 */
export const DEFAULT_FOLD_RUNS = true

/**
 * Whether the branch-tree view is on by default. The reader arrives with full
 * turn chains; the toolbar switch collapses each straight stretch between
 * forks into one overview card while keeping the fork points themselves.
 */
export const DEFAULT_BRANCH_TREE = false

/** What the toolbar's switches and the per-run fold overrides hold. */
export interface MapFlags {
  readonly scope: Flag<MapScope>
  readonly direction: Flag<TreeDirection>
  readonly foldRuns: Flag<boolean>
  readonly branchTree: Flag<boolean>
  readonly expandedRuns: Flag<Set<string>>
  readonly hideSubagents: Flag<boolean>
  readonly hideArchived: Flag<boolean>
}

/**
 * Resolve the Session the app is showing, for one seat.
 *
 * A build that publishes `current` on the list snapshot is trusted first. The
 * 0.1.7 snapshot carries only `{ ids, byId, phase, projectionsBySession }`, so
 * the row the main view retains answers instead — the same derivation every
 * shipped package uses. The seat's own Session is the last resort, which is what
 * a right column bound to a Session reports while nothing holds a main view.
 *
 * Without this the id was simply `undefined`, which silently degraded every
 * "current" answer: no card drew the current ring, and {@link
 * SessionMapView}'s placement and 定位当前 both fell through to fitting the whole
 * graph instead of centering on the Session being read.
 * @param state - the Session list snapshot.
 * @param sessionId - the Session this seat is drawing.
 * @returns the foreground Session id, or `undefined` when none can be named.
 */
function foregroundSessionId(state: SessionListState, sessionId: string): string | undefined {
  return state.current ?? mainSessionId(state.byId) ?? sessionId
}

/**
 * Where one drawn Session stands in its turn-outline read.
 *
 * `loaded` means the outline is present; the other states say why the canvas
 * cannot draw turns for that Session yet. `absent` is the terminal "this build
 * serves no `turnOutline` for this Session" answer — the projection unit is not
 * composed, the row needs migration, or the read came back without the key.
 */
export type OutlineReadState = 'loaded' | 'loading' | 'failed' | 'absent'

/**
 * Classify one drawn Session's outline.
 *
 * The Session list of the current builds is a summary and deliberately omits
 * `turnOutline` (the projection unit marks it summary-excluded), so a listed
 * cold Session's row cannot answer it. The canvas therefore reads the
 * controller's shared projection store, which `refreshProjections` fills; this
 * classifier keeps "no key yet, a read is running" apart from "no key, the read
 * finished without one", so the bar can say "reading" instead of "missing".
 * @param missing - whether the graph built without an outline for this Session.
 * @param snapshot - the shared projection read, when the list publishes one.
 * @param canRefresh - whether the host exposes a projection read at all.
 * @returns the outline's read state.
 */
export function outlineReadStateOf(
  missing: boolean,
  snapshot: SessionProjectionSnapshot | undefined,
  canRefresh: boolean,
): OutlineReadState {
  if (!missing) return 'loaded'
  if (Array.isArray(snapshot?.values.turnOutline)) return 'loaded'
  if (snapshot?.state === 'error') return 'failed'
  // `ready`/`migration-required` are answered reads: the store finished loading
  // and still has no key, so another request would not change the answer.
  if (snapshot?.state === 'ready' || snapshot?.state === 'migration-required') return 'absent'
  return canRefresh ? 'loading' : 'absent'
}

/**
 * The drawn Sessions whose outline the canvas should ask for next.
 *
 * A Session already asked for is left alone even while its key stays absent, so
 * a read that cannot produce a key never becomes a loop; the retry control
 * re-arms those explicitly. A read the controller already reports as running or
 * failed is skipped for the same reason.
 * @param sessions - the graph's drawn Sessions.
 * @param projections - the list's shared projection reads.
 * @param requested - Session ids already asked for in this mount.
 * @param retry - whether to re-read Sessions whose last read failed.
 * @returns the Session ids to read, in canvas order.
 */
export function outlineRefreshQueue(
  sessions: readonly { readonly id: string; readonly outlineMissing: boolean }[],
  projections: Readonly<Record<string, SessionProjectionSnapshot>> | undefined,
  requested: ReadonlySet<string>,
  retry = false,
): readonly string[] {
  const queue: string[] = []
  for (const session of sessions) {
    if (!session.outlineMissing || requested.has(session.id)) continue
    const state = projections?.[session.id]?.state
    if (state === 'loading') continue
    if (state === 'error' && !retry) continue
    queue.push(session.id)
  }
  return queue
}

/**
 * Forget reads whose projection store a reconnect discarded.
 *
 * A new Host generation clears every shared projection store and its load
 * state. A Session asked for before the reconnect then comes back as an idle
 * store without the outline, so the canvas re-arms it instead of leaving it
 * blank forever.
 * @param requested - Session ids already asked for in this mount; mutated.
 * @param projections - the list's shared projection reads.
 */
export function rearmDiscardedOutlines(
  requested: Set<string>,
  projections: Readonly<Record<string, SessionProjectionSnapshot>> | undefined,
): void {
  for (const id of [...requested]) {
    const snapshot = projections?.[id]
    if (snapshot !== undefined && snapshot.state === 'idle' && snapshot.values.turnOutline === undefined) {
      requested.delete(id)
    }
  }
}

/** How many outline reads the canvas runs at once; waves keep the bar responsive. */
const OUTLINE_READ_CONCURRENCY = 4

/** Whether a listed row already carries the turn outline the canvas draws from. */
function hasRowOutline(summary: SessionSummary | undefined): boolean {
  return Array.isArray(summary?.projectionValues?.turnOutline)
}

/**
 * Session ids whose outlines the canvas reads to recover the trees.
 *
 * A fork no longer records the Session it was cut from, so lineage is recovered
 * by comparing copied turn prefixes across Sessions (see `graph.ts`). That
 * comparison needs the outline of every Session that can be a relative, not
 * only of the Sessions already drawn: reading the drawn set alone would keep a
 * parentless fork a tree of its own. A fork inherits the source directory and
 * Workspace, so the current Session's tree is recoverable from its Workspace's
 * rows; the whole-list scope reads every listed Session.
 * @param scope - which Sessions the canvas draws.
 * @param currentSessionId - the Session the canvas is opened on.
 * @param ids - listed Session ids.
 * @param byId - listed Session rows.
 * @param workspaces - Workspace membership.
 * @param hideSubagents - whether subagent-origin rows are filtered from the canvas.
 * @returns the ids to load outlines for.
 */
export function lineageScanSessionIds(
  scope: MapScope,
  currentSessionId: string | undefined,
  ids: readonly string[],
  byId: Readonly<Record<string, SessionSummary>>,
  workspaces: readonly WorkspaceGroup[],
  hideSubagents: boolean,
): readonly string[] {
  if (scope === 'all' || currentSessionId === undefined) {
    return hideSubagents ? ids.filter(id => byId[id]?.origin !== 'subagent') : ids
  }
  const known = new Set(ids)
  const scoped: string[] = []
  const seen = new Set<string>()
  const add = (id: string): void => {
    if (!known.has(id) || seen.has(id)) return
    seen.add(id)
    scoped.push(id)
  }
  const workspace = workspaces.find(group => group.sessionIds.includes(currentSessionId))
  if (workspace === undefined) {
    // No Workspace accounts for the current Session: its recorded ancestry is
    // the smallest safe read. An unlisted current id has neither, so the whole
    // list is the only honest answer.
    for (const id of ancestorSessionIds(currentSessionId, byId)) add(id)
    if (scoped.length > 0) return scoped
    return hideSubagents ? ids.filter(id => byId[id]?.origin !== 'subagent') : ids
  }
  for (const id of workspace.sessionIds) add(id)
  // A subagent row is synthesized from its parent's catalog rather than listed
  // by the Workspace; follow recorded children so an unhidden subagent still
  // gets its outline, and so a recorded ordinary child outside the Workspace
  // list keeps its inherited turns.
  let grew = true
  while (grew) {
    grew = false
    for (const id of ids) {
      if (seen.has(id)) continue
      if (hideSubagents && byId[id]?.origin === 'subagent') continue
      const parentId = byId[id]?.parentId
      if (parentId === undefined || !seen.has(parentId)) continue
      add(id)
      grew = true
    }
  }
  return scoped
}

/**
 * One overview card.
 * @param key - React key.
 * @param label - the card's caption.
 * @param value - the formatted figure.
 * @returns the card element.
 */
function card(key: string, label: string, value: string): React.ReactElement {
  return React.createElement(
    'div',
    { className: 'dsv-ov__card', key },
    React.createElement('div', { className: 'dsv-ov__cardLabel' }, label),
    React.createElement('div', { className: 'dsv-ov__cardValue' }, value),
  )
}

/**
 * How many submissions one Session is holding.
 *
 * The current builds publish the list as `pendingSubmissions`; the `queue` field
 * this overview was written against is gone, and reading `.length` off it threw
 * while the overview rendered. Taking whichever field is really an array keeps
 * both builds working and reports "nothing waiting" instead of crashing when
 * neither is present.
 * @param session - the seat's Session snapshot.
 * @returns the number of waiting submissions.
 */
function waitingCount(session: SessionState): number {
  if (Array.isArray(session.pendingSubmissions)) return session.pendingSubmissions.length
  if (Array.isArray(session.queue)) return session.queue.length
  return 0
}

/**
 * Read everything the overview shows from the seat's props.
 * @param props - composed slot props.
 * @returns the projected title and stats plus the live Session figures.
 */
function useOverview(props: SessionViewProps): OverviewData {
  const title = props.useProjection('title')
  const stats = props.useProjection('sessionStats')
  const running = props.useSession(s => s.running)
  const queueLength = props.useSession(s => waitingCount(s))
  const hasMore = props.useSession(s => s.hasMore)
  return { title, stats, running, queueLength, hasMore }
}

/**
 * The overview's title block.
 * @param data - values from {@link useOverview}.
 * @param subtitle - the seat-specific line under the title.
 * @returns the header element.
 */
function overviewHead(data: OverviewData, subtitle: string): React.ReactElement {
  return React.createElement(
    'div',
    null,
    React.createElement('div', { className: 'dsv-ov__head' }, data.title || '未命名会话'),
    React.createElement('div', { className: 'dsv-ov__sub' }, subtitle),
  )
}

/**
 * The overview's figure grid.
 * @param data - values from {@link useOverview}.
 * @returns the grid element.
 */
function overviewGrid(data: OverviewData): React.ReactElement {
  const stats = data.stats
  return React.createElement('div', { className: 'dsv-ov__grid' }, [
    card('turns', '轮次', stats ? formatCount(stats.turns) : '—'),
    card('steps', '步骤', stats ? formatCount(stats.steps) : '—'),
    card('llm', '模型耗时', stats ? formatMs(stats.llmMs) : '—'),
    card('tool', '工具耗时', stats ? formatMs(stats.toolMs) : '—'),
    card('tokens', '输出 token', stats ? formatCount(stats.decodeTokens) : '—'),
    card('state', '状态', data.running ? '运行中' : '空闲'),
  ])
}

/**
 * The overview's footer: which Session this is and how much history is loaded.
 * @param data - values from {@link useOverview}.
 * @param sessionId - the Session being drawn.
 * @returns the footer element.
 */
function overviewFoot(data: OverviewData, sessionId: string): React.ReactElement {
  return React.createElement(
    'div',
    { className: 'dsv-ov__foot' },
    '会话 ' + String(sessionId)
    + ' · 排队 ' + String(data.queueLength)
    + (data.hasMore ? ' · 仍有更早历史未载入' : ' · 历史已全部载入'),
  )
}

/**
 * One row of the shortcut list behind the keyboard glyph.
 * @param key - the shortcut's key column.
 * @param text - what the shortcut does.
 * @returns the row element.
 */
function helpRow(key: string, text: string): React.ReactElement {
  return React.createElement(
    'div',
    { className: 'dsm__helpRow', key },
    React.createElement('span', { className: 'dsm__helpKey' }, key),
    React.createElement('span', { className: 'dsm__helpText' }, text),
  )
}

/**
 * One option of a two-option toolbar switch.
 * @param label - the option's caption.
 * @param active - whether this option is the one in force.
 * @param title - the tooltip that spells the option out.
 * @param onClick - selects this option.
 * @returns the option button.
 */
function segmentOption(label: string, active: boolean, title: string, onClick: () => void): React.ReactElement {
  return React.createElement('button', {
    key: label,
    type: 'button',
    className: 'dsm__segBtn',
    'data-active': active ? 'true' : 'false',
    'aria-pressed': active ? 'true' : 'false',
    title,
    onClick,
  }, label)
}

/**
 * Open one right-sidebar tab type.
 * @param runtime - the plugin's live service accessors.
 * @param kind - the tab kind to open.
 */
function openInRightbar(runtime: SessionMapRuntime, kind: string): void {
  runtime.sidebarRight().openTab(kind)
}

/**
 * Whether the right column is drawing the map right now.
 *
 * Asked before a jump, where it is the user's intent for this navigation; after
 * the switch the same question is about the target Session's own layout. A
 * collapsed column still names the map as its active layout tab, so collapse
 * alone means "not drawing".
 * @param runtime - the plugin's live service accessors.
 * @returns true while the map is on screen in the expanded column.
 */
function sidebarShowsMap(runtime: SessionMapRuntime): boolean {
  try {
    const sidebarRight = runtime.sidebarRight()
    return sidebarRight.isExpanded?.() !== false && sidebarRight.active()?.kind === MAP_KIND
  } catch {
    // No right column in this composition, so the jump simply does not follow.
    return false
  }
}

/**
 * Re-open the map in the Session a jump just switched to.
 *
 * The controller acts on whichever Session surface is bound, and the switch
 * rebinds it asynchronously, so opening immediately would land in the Session
 * being left. While that one is still bound its column is drawing the map, so
 * waiting for the map to disappear is what proves the target's own layout — the
 * per-Session seed — is in place. A target that already has the map open never
 * satisfies that test and is left as it is.
 * @param runtime - the plugin's live service accessors.
 */
function followMapIntoNextSession(runtime: SessionMapRuntime): void {
  let attempts = 0
  const tick = (): void => {
    attempts += 1
    try {
      const sidebarRight = runtime.sidebarRight()
      if (sidebarRight.active()?.kind !== MAP_KIND) {
        sidebarRight.openTab(MAP_KIND)
        return
      }
    } catch {
      // Nothing is bound yet; the next frame decides.
    }
    if (attempts < 20) window.requestAnimationFrame(tick)
  }
  window.requestAnimationFrame(tick)
}

/**
 * The right column's own copy of the overview: same figures, panel spacing, and
 * no way to open a second copy of what is already on screen.
 * @param props - composed slot props.
 * @returns the panel body.
 */
export function SidebarOverviewBody(props: SessionViewProps): React.ReactElement {
  const data = useOverview(props)
  return React.createElement(
    'div',
    { className: 'dsv-ov dsv-ov--panel' },
    overviewHead(data, 'sidebar.right.pane.tab · 由动态 Cordis 插件注册'),
    overviewGrid(data),
    overviewFoot(data, props.sessionId),
  )
}

/**
 * Build the Conversation tab's overview body.
 * @param runtime - the plugin's live service accessors.
 * @returns the registered body component.
 */
export function createOverviewTab(runtime: SessionMapRuntime): (props: SessionViewProps) => React.ReactElement {
  function OverviewTab(props: SessionViewProps): React.ReactElement {
    const data = useOverview(props)
    const [error, setError] = React.useState<string | null>(null)
    const onClick = (): void => {
      try {
        openInRightbar(runtime, OVERVIEW_KIND)
        setError(null)
      } catch (cause) {
        setError(errorText(cause))
      }
    }
    return React.createElement(
      'div',
      { className: 'dsv-ov' },
      overviewHead(data, '对话视图；同样的内容可在右侧栏作为独立标签页打开'),
      overviewGrid(data),
      React.createElement(
        'div',
        { className: 'dsv-ov__actions' },
        React.createElement('button', { type: 'button', className: 'dsv-ov__button', onClick }, '在右侧栏打开'),
        error === null ? null : React.createElement('span', { className: 'dsv-ov__error' }, error),
      ),
      overviewFoot(data, props.sessionId),
    )
  }
  return OverviewTab
}

/** What one click of the Session header's map launcher did. */
export type MapToggleResult = 'opened' | 'closed'

/**
 * Toggle the map page in the right column.
 *
 * `active()` still reports the layout's active tab while the column is
 * collapsed, so only an on-screen map is a close target. Closing a hidden map
 * used to look like a dead button and made the next click "open" it.
 * @param runtime - the plugin's live service accessors.
 * @returns whether this click closed or opened the map.
 * @throws when the right column is absent; callers show the reason.
 */
export function toggleMapRightbar(runtime: SessionMapRuntime): MapToggleResult {
  const sidebarRight = runtime.sidebarRight()
  const expanded = typeof sidebarRight.isExpanded === 'function' ? sidebarRight.isExpanded() : true
  const active = sidebarRight.active()
  if (expanded && active !== undefined && active.kind === MAP_KIND) {
    sidebarRight.close(active.id)
    return 'closed'
  }
  sidebarRight.openTab(MAP_KIND)
  return 'opened'
}

/**
 * Build the Session header's launcher button.
 *
 * The tab row cannot host a launcher: every conversation.view cell IS a View,
 * and the header's tab button calls selectView(id) unconditionally. A View also
 * cannot read the previously selected id (that lives in ui-conversation's
 * private store), so it cannot bounce back precisely. A header utility is a
 * real button and leaves the View selection alone.
 *
 * With the floating mode on (the shipped default) the button toggles the
 * frame-level overlay: that panel is root-scoped, so a Session switch keeps the
 * canvas mounted and keeps its zoom/pan. With the mode off it keeps the old
 * right-column toggle.
 * @param runtime - the plugin's live service accessors.
 * @returns the registered header utility component.
 */
export function createMapLauncher(runtime: SessionMapRuntime): () => React.ReactElement {
  function MapLauncher(): React.ReactElement {
    // A rejected toggle used to reach only the console, which reads as a dead
    // button; the reason is shown beside it instead.
    const [error, setError] = React.useState<string | null>(null)
    const [floatMode] = useFloatMode()
    const onClick = (): void => {
      try {
        if (floatMode) toggleFloatMap()
        else toggleMapRightbar(runtime)
        setError(null)
      } catch (cause) {
        const message = errorText(cause)
        // console.error lines are mirrored into this Run's diagnostics.
        console.error('会话图谱：切换图谱失败', message)
        setError(message)
      }
    }
    return React.createElement(
      'span',
      { className: 'dsm-launchWrap' },
      React.createElement(
        'button',
        {
          type: 'button',
          className: 'dsm-launch',
          title: floatMode
            ? '打开或关闭悬浮会话图谱（跨会话保持视角）'
            : '在右侧栏打开或关闭会话图谱',
          onClick,
        },
        '会话图谱',
      ),
      error === null ? null : React.createElement('span', { className: 'dsm__error' }, error),
    )
  }
  return MapLauncher
}

/**
 * Join one user message's text blocks into a single line. Images and other
 * non-text blocks contribute nothing; a text-less message stays an empty node.
 * @param content - the event message's content blocks, as wire data.
 * @returns the space-joined text.
 */
function messageText(content: unknown): string {
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const block of content) {
    if (typeof block !== 'object' || block === null) continue
    const record = block as { readonly type?: unknown; readonly text?: unknown }
    if (record.type !== 'text' || typeof record.text !== 'string') continue
    text += text === '' ? record.text : ' ' + record.text
  }
  return text
}

/**
 * Extract every human `user/message` from a loaded Session event window, in
 * order. System prompts, injected context, and assistant events never become
 * nodes.
 * @param entries - the retained Session's event-window entries.
 * @returns the human messages, bound for {@link buildGraph}.
 */
export function userMessagesOf(entries: readonly SessionEventEntryFace[]): readonly TurnMessage[] {
  const messages: TurnMessage[] = []
  for (const entry of entries) {
    if (entry.type !== 'event') continue
    const event = entry.event
    if (event === undefined || event.type !== 'user/message') continue
    const data: unknown = event.data
    if (typeof data !== 'object' || data === null) continue
    const source = (data as { readonly source?: unknown }).source
    if (typeof source !== 'object' || source === null) continue
    if ((source as { readonly kind?: unknown }).kind !== 'user') continue
    messages.push({ seq: event.seq, text: messageText((data as { readonly content?: unknown }).content) })
  }
  return messages
}

/**
 * The current Session and its ancestor chain, nearest first. The client event
 * window is loaded only for Sessions the app has opened; this path is small and
 * is where the canvas most needs steering inputs (the current tree).
 * @param current - the foreground Session id, when one is known.
 * @param byId - listed Session summaries.
 * @returns the path, empty when no foreground Session is known.
 */
function ancestorSessionIds(
  current: string | undefined,
  byId: Readonly<Record<string, SessionSummary>>,
): readonly string[] {
  if (current === undefined) return []
  const ids: string[] = []
  const seen = new Set<string>()
  let id: string | undefined = current
  while (id !== undefined && !seen.has(id)) {
    seen.add(id)
    ids.push(id)
    id = byId[id]?.parentId
    if (id !== undefined && byId[id] === undefined) id = undefined
  }
  return ids
}

/**
 * The Session tag's text: its display title, keeping a distinguishing head and
 * tail when it is long. The full title and the per-canvas ordinal stay in the
 * tooltip and the action menu.
 * @param title - the Session's display title.
 * @param ordinal - the per-canvas Session number.
 * @returns the label rendered in the tag.
 */
function sessionTagLabel(title: string, ordinal: number): string {
  const text = title.trim()
  if (text === '') return '会话' + String(ordinal)
  if (text.length <= 14) return text
  return text.slice(0, 7) + '…' + text.slice(-4)
}

/** Stable empty creation-time map: one identity keeps the graph memo from moving. */
const EMPTY_CREATED_AT: Readonly<Record<string, number>> = {}

/** Stable empty archive list, for hosts that publish no Workspace archive set. */
const EMPTY_ARCHIVED: readonly string[] = []

/** Browser-local key holding the node ids the reader marked as important. */
const IMPORTANT_NODES_KEY = 'dsh.session-map.importantNodes'

/**
 * Read the important-node set this browser recorded.
 *
 * The value is user data living in one browser, so a missing, foreign, or
 * malformed entry degrades to "nothing marked" instead of breaking the canvas.
 * @returns the marked node ids.
 */
function loadImportantNodes(): ReadonlySet<string> {
  if (typeof localStorage === 'undefined') return new Set<string>()
  try {
    const raw = localStorage.getItem(IMPORTANT_NODES_KEY)
    if (raw === null) return new Set<string>()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set<string>()
    return new Set(parsed.filter((id): id is string => typeof id === 'string' && id !== ''))
  } catch {
    return new Set<string>()
  }
}

/**
 * Persist the important-node set; storage can be denied, which only costs the
 * marks on the next page.
 * @param nodes - the marked node ids.
 */
function storeImportantNodes(nodes: ReadonlySet<string>): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(IMPORTANT_NODES_KEY, JSON.stringify([...nodes]))
  } catch {
    // Private mode or blocked site data: the marks still hold for this page.
  }
}

/** Browser-local key shared with the sidebar plugin's branch-row filter. */

/**
 * Read the Host's per-Session creation times once per page.
 *
 * A fork's source is older than the fork, so these times let the canvas orient
 * a family instead of choosing its longest chain as the trunk. The read is
 * optional: an old Host, a composition without the route, or a failed request
 * leaves the direction-free choice in place (see `./graph`).
 * @returns creation times by Session id, or an empty map while unavailable.
 */
function useSessionCreatedAt(): Readonly<Record<string, number>> {
  const [createdAt, setCreatedAt] = React.useState(EMPTY_CREATED_AT)
  React.useEffect(() => {
    let cancelled = false
    void loadSessionCreatedAt().then((next) => {
      // An empty answer is the "no direction data" state; keep the stable
      // identity so the graph memo does not rebuild for nothing.
      if (!cancelled && Object.keys(next).length > 0) setCreatedAt(next)
    })
    return () => { cancelled = true }
  }, [])
  return createdAt
}

/**
 * Read the plugin's observed fork edges, refreshed when the Session list moves.
 *
 * The ledger is exact where it has an edge and silent elsewhere; the graph keeps
 * inferring the rest. A list change can mean another page recorded an edge, so
 * the joined id list drives a re-read and local observations wake the view
 * immediately.
 * @param idsKey - joined listed Session ids, the list-change signal.
 * @returns parent id by child id.
 */
function useSessionForks(idsKey: string): Readonly<Record<string, string>> {
  const [forkParents, setForkParents] = React.useState(currentForkParents)
  React.useEffect(() => subscribeSessionForks(() => setForkParents(currentForkParents())), [])
  React.useEffect(() => { void refreshSessionForks() }, [idsKey])
  return forkParents
}

/**
 * Whether a jump from this canvas should reopen the map in the next Session's
 * right column.
 *
 * Only the right-column (and historic conversation-tab) seats own that column;
 * the floating overlay and the sidebar's full-page panel must leave it alone,
 * or jumping from them silently opens a second map on the right.
 * @param runtime - the plugin's live service accessors.
 * @param seatFollows - whether this canvas owns the right-column follow.
 * @returns true when the follow should run.
 */
export function shouldFollowMapAfterJump(runtime: SessionMapRuntime, seatFollows: boolean): boolean {
  return seatFollows && sidebarShowsMap(runtime)
}

/**
 * Decide what a wheel gesture means in the canvas.
 * @param mode - the reader's wheel preference.
 * @param modifiers - the gesture's modifier keys.
 * @returns true when the gesture should zoom rather than pan.
 */
export function wheelZoomGesture(
  mode: WheelMode,
  modifiers: { readonly shiftKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean },
): boolean {
  return mode === 'zoom' ? !modifiers.shiftKey : modifiers.ctrlKey || modifiers.metaKey
}

/**
 * Build one canvas body. One implementation, four seats; `showRightbarButton`
 * only hides the explicit "在右侧栏打开" control where the View already IS the
 * right column. `followOnJump` keeps jumps from the floating/full-page seats
 * from opening the right column.
 * @param runtime - the plugin's live service accessors.
 * @param flags - the switches and per-run fold sets the plugin run owns.
 * @param showRightbarButton - whether to offer the "open in the right column" control.
 * @param followOnJump - whether this seat owns the right-column follow.
 * @param persistView - keep the transform across Session remounts (right column).
 * @returns the registered canvas component.
 */
export function createMapView(
  runtime: SessionMapRuntime,
  flags: MapFlags,
  showRightbarButton: boolean,
  followOnJump = true,
  persistView = false,
  viewCacheOverride?: { current?: ViewState },
): (props: SessionViewProps) => React.ReactElement {
  // Right-column entry bodies are Session-scoped and remount on every switch.
  // A caller can also pass a shared cache: the floating seat uses one so its
  // transform survives moving between the page and a detached window.
  const viewCache = viewCacheOverride ?? {}
  const restoresView = persistView || viewCacheOverride !== undefined

  function SessionMapView(props: SessionViewProps): React.ReactElement {
    const byId = props.useSessions(state => state.byId)
    const ids = props.useSessions(state => state.ids)
    const idsKey = ids.join('\u0000')
    const current = props.useSessions(state => foregroundSessionId(state, props.sessionId))
    const projectionsBySession = props.useSessions(state => state.projectionsBySession)
    const workspaces = props.useWorkspaces(state => state.items)
    const archivedSessionIds = props.useWorkspaces(state => state.archivedSessionIds ?? EMPTY_ARCHIVED)
    const archivedSet = React.useMemo(() => new Set(archivedSessionIds), [archivedSessionIds])
    const createdAtById = useSessionCreatedAt()
    const forkParents = useSessionForks(idsKey)

    const [scope, setScope] = useFlag(flags.scope)
    const [direction, setDirection] = useFlag(flags.direction)
    // Native radios group by `name` across the whole document. Several map
    // seats can be mounted at once, so each view needs its own radio group.
    const directionRadioName = React.useId()
    const [foldRuns, setFoldRuns] = useFlag(flags.foldRuns)
    const [branchTree, setBranchTree] = useFlag(flags.branchTree)
    const [expandedRuns, setExpandedRuns] = useFlag(flags.expandedRuns)
    const [hideSubagents, setHideSubagents] = useFlag(flags.hideSubagents)
    const [hideArchived, setHideArchived] = useFlag(flags.hideArchived)
    const [view, setView] = React.useState<ViewState>(() => (
      restoresView && viewCache.current !== undefined
        ? viewCache.current
        : { zoom: BASE_ZOOM, x: PAD, y: PAD }
    ))
    const [drag, setDrag] = React.useState<DragState | null>(null)
    const [placed, setPlaced] = React.useState(false)
    // Remember the placed transform before this fiber is replaced by the next
    // Session's copy of the same seat, or by the detached window's copy.
    React.useEffect(() => {
      if (restoresView) viewCache.current = view
    }, [restoresView, view])
    const [menuTargetId, setMenuTargetId] = React.useState<string | null>(null)
    // Renaming uses an inline form instead of window.prompt: the detached
    // window is a different document, where a native prompt may be suppressed.
    const [renameTarget, setRenameTarget] = React.useState<{ id: string; title: string } | null>(null)
    const [renameDraft, setRenameDraft] = React.useState('')
    const [renaming, setRenaming] = React.useState(false)
    const [helpOpen, setHelpOpen] = React.useState(false)
    const [error, setError] = React.useState<string | null>(null)
    const [turnMessages, setTurnMessages] = React.useState<Readonly<Record<string, readonly TurnMessage[]>>>({})
    const [outlineRetry, setOutlineRetry] = React.useState(0)
    // The important marks are user data, keyed by the node's stable id.
    const [importantNodes, setImportantNodes] = React.useState<ReadonlySet<string>>(loadImportantNodes)
    const [directoryPrefs, setDirectoryPrefs] = useDirectoryPrefs()
    // Read by the canvas' native wheel listener without re-subscribing on a
    // preference change: the listener is installed once per mount.
    const [wheelMode] = useWheelMode()
    const wheelModeRef = React.useRef(wheelMode)
    wheelModeRef.current = wheelMode
    // Same trick for the tab preference: the click handlers are not re-created
    // when the setting flips, so they read the latest value from a ref.
    const [reuseTab] = useReuseTab()
    const reuseTabRef = React.useRef(reuseTab)
    reuseTabRef.current = reuseTab
    // A single click picks the Session the composer talks to; a double click
    // asks the conversation area to open it, and that navigation resets this.
    const [selectedSessionId, setSelectedSessionId] = React.useState<string>(
      () => current ?? props.sessionId,
    )
    const [draft, setDraft] = React.useState('')
    const [sending, setSending] = React.useState(false)
    const [forking, setForking] = React.useState(false)
    const composerInputRef = React.useRef<HTMLTextAreaElement>(null)
    React.useEffect(() => {
      setSelectedSessionId(current ?? props.sessionId)
    }, [current, props.sessionId])
    const panelRef = React.useRef<HTMLDivElement | null>(null)
    // Cancels a pending turn-scroll if this canvas unmounts mid-jump, so a
    // quick Session switch cannot scroll an unrelated conversation.
    const jumpTokenRef = React.useRef(0)
    React.useEffect(() => () => { jumpTokenRef.current += 1 }, [])
    // Session ids whose outline read this mount already asked for, so a read
    // that cannot produce the key is not retried on every render.
    const outlineRequested = React.useRef(new Set<string>())
    // Set by the retry control: the next effect pass re-reads failed rows too.
    const outlineForceRetry = React.useRef(false)

    // The outline gives one prompt per turn; steering messages live only in the
    // loaded event window. Read that window for the current Session and its
    // ancestors — the path the canvas is most likely to be read along — and
    // leave every other Session at its outline. The path key keeps a list
    // snapshot update from re-retaining anything unless the chain moved.
    const messagePath = React.useMemo(
      () => ancestorSessionIds(current ?? props.sessionId, byId),
      [current, props.sessionId, byId],
    )
    const messagePathKey = messagePath.join('\u0000')
    React.useEffect(() => {
      const sessions = runtime.sessions?.()
      if (sessions === undefined || messagePath.length === 0) {
        setTurnMessages({})
        return undefined
      }
      const references: { release(): void }[] = []
      const unsubscribes: (() => void)[] = []
      const loaded: Record<string, readonly TurnMessage[]> = {}
      let signature = ''
      const publish = (): void => {
        const next: Record<string, readonly TurnMessage[]> = { ...loaded }
        const nextSignature = messagePath
          .map(id => id + ':' + (next[id] ?? []).map(message => String(message.seq) + ':' + message.text).join('\u0001'))
          .join('\u0002')
        if (nextSignature === signature) return
        signature = nextSignature
        setTurnMessages(next)
      }
      for (const id of messagePath) {
        let reference: ReturnType<SessionEventsFace['retain']> | undefined
        try {
          reference = sessions.retain(id, { source: 'dsh-session-map' })
        } catch {
          continue
        }
        references.push(reference)
        const source = reference.binding.eventSource
        let revision: number | undefined
        let messages: readonly TurnMessage[] = []
        const read = (): void => {
          try {
            const snapshot = source.getSnapshot()
            const change = snapshot.change
            if (snapshot.revision !== undefined && snapshot.revision === revision) return
            revision = snapshot.revision
            if (change?.kind === 'append' && change.entries !== undefined) {
              messages = [...messages, ...userMessagesOf(change.entries)]
            } else if (change?.kind === 'prepend' && change.entries !== undefined) {
              messages = [...userMessagesOf(change.entries), ...messages]
            } else if (change?.kind === 'settle-assistant') {
              // Assistant settlement never adds a human message; the cached list stays.
            } else {
              messages = userMessagesOf(snapshot.entries)
            }
            loaded[id] = messages
          } catch {
            loaded[id] = []
          }
          publish()
        }
        read()
        unsubscribes.push(source.subscribe(read))
      }
      publish()
      return () => {
        for (const unsubscribe of unsubscribes) unsubscribe()
        for (const reference of references) reference.release()
      }
    }, [messagePathKey, runtime])

    // Rebuilt only when its inputs move. Panning and zooming re-render on every
    // pointer and wheel event, so an unmemoized graph would be rebuilt at that
    // rate; the inputs are all stable references between changes (selector
    // snapshots, and the Sets this plugin replaces rather than mutates).
    const scopeSessionId = scope === 'current' ? current : undefined
    // Stable identity: the graph memo must not rebuild on every render, and a
    // fresh filtered array would defeat it. Archived ids are only dropped when
    // the toolbar switch asks for it; otherwise they stay drawn (and grey).
    const visibleIds = React.useMemo(
      () => (hideArchived ? ids.filter(id => !archivedSet.has(id)) : ids),
      [ids, hideArchived, archivedSet],
    )
    const graph = React.useMemo(() => buildGraph(
      visibleIds,
      byId,
      workspaces,
      hideSubagents,
      foldRuns,
      expandedRuns,
      scopeSessionId,
      direction,
      turnMessages,
      createdAtById,
      forkParents,
      archivedSet,
      branchTree,
    ), [visibleIds, byId, workspaces, hideSubagents, foldRuns, branchTree, expandedRuns, scopeSessionId, direction, turnMessages, createdAtById, forkParents, archivedSet])

    // The projection read is an optional controller capability. Current builds
    // publish the Session list as a summary that omits `turnOutline` (the unit
    // marks that key summary-excluded), so a drawn cold Session's row cannot
    // answer its outline and the canvas reads it on its own. An older host
    // carries the outline on every row and exposes no read, so this simply
    // stays undefined there.
    const refreshOutlines = React.useMemo(() => {
      const sessions = runtime.sessions?.()
      if (sessions === undefined || typeof sessions.refreshProjections !== 'function') return undefined
      return sessions.refreshProjections.bind(sessions)
    }, [runtime])
    const canRefreshOutlines = refreshOutlines !== undefined

    // The canvas recovers fork lineage from copied turn prefixes, so it reads
    // outlines for every Session that can be a relative — the whole Workspace
    // in the current-tree scope, the whole list in the all-Sessions scope — and
    // the drawn graph catches up as the writes land.
    const scanIds = lineageScanSessionIds(
      scope,
      current ?? props.sessionId,
      visibleIds,
      byId,
      workspaces,
      hideSubagents,
    )
    const scanKey = scanIds.join('\u0000')
    const scanSessions = React.useMemo(
      () => scanIds.map(id => ({ id, outlineMissing: !hasRowOutline(byId[id]) })),
      [scanKey, byId],
    )

    // Request the outlines the scan is missing. A read seeds the controller's
    // shared projection store, whose update flows back through `useSessions`
    // and rebuilds the graph, so the canvas fills in as reads land. Reads run
    // in bounded waves: one per scanned Session at once would fire a burst the
    // width of the whole map.
    React.useEffect(() => {
      if (refreshOutlines === undefined) return undefined
      rearmDiscardedOutlines(outlineRequested.current, projectionsBySession)
      const retry = outlineForceRetry.current
      outlineForceRetry.current = false
      const queue = [...outlineRefreshQueue(scanSessions, projectionsBySession, outlineRequested.current, retry)]
      if (queue.length === 0) return undefined
      let cancelled = false
      let cursor = 0
      const started = new Set<string>()
      const worker = async (): Promise<void> => {
        while (!cancelled) {
          const id = queue[cursor]
          if (id === undefined) return
          cursor += 1
          outlineRequested.current.add(id)
          started.add(id)
          try {
            await refreshOutlines(id)
          } catch {
            // The bar reports the failure; the id stays requested so the next
            // render does not immediately retry it.
          }
        }
      }
      const width = Math.min(OUTLINE_READ_CONCURRENCY, queue.length)
      void Promise.all(Array.from({ length: width }, () => worker()))
      return () => {
        cancelled = true
        // Ids the wave never reached go back to the pool rather than staying
        // "requested" with no read behind them.
        for (const id of queue) if (!started.has(id)) outlineRequested.current.delete(id)
      }
    }, [scanKey, scanSessions, projectionsBySession, refreshOutlines, outlineRetry])

    const currentSession = current === undefined ? undefined : graph.sessionsById[current]
    const currentPath = React.useMemo(
      () => new Set(currentSession?.inheritedNodeIds ?? []),
      [currentSession],
    )

    const panelSize = (): PanelSize => {
      const element = panelRef.current
      if (element === null) return { width: 900, height: 520 }
      return { width: element.clientWidth, height: element.clientHeight }
    }

    const fit = (): void => {
      const size = panelSize()
      const scale = clampNumber(
        Math.min(
          (size.width - PAD * 2) / Math.max(graph.width, 1),
          (size.height - PAD * 2) / Math.max(graph.height, 1),
        ),
        MIN_ZOOM,
        BASE_ZOOM,
      )
      setView({
        zoom: scale,
        x: (size.width - graph.width * scale) / 2,
        y: (size.height - graph.height * scale) / 2,
      })
    }

    const centerOn = (node: GraphNode, zoom: number): void => {
      const size = panelSize()
      setView({
        zoom,
        x: size.width / 2 - (node.x + NODE_W / 2) * zoom,
        y: size.height / 2 - (node.y + NODE_H / 2) * zoom,
      })
    }

    // Center the canvas on the Session the app is showing and magnify it: the
    // point of the gesture is reading that neighbourhood, not seeing the whole
    // graph. Its tag/head is the anchor; a Session with no own input anchors on
    // the head chip instead.
    const focusCurrent = (): void => {
      const session = current === undefined ? undefined : graph.sessionsById[current]
      const node = session === undefined
        ? undefined
        : graph.nodes.find(candidate => candidate.id === session.headNodeId)
      if (node === undefined) {
        fit()
        return
      }
      centerOn(node, BASE_ZOOM)
    }

    // A toggle changes the shape of the graph under a view that was placed for
    // the old one. Declared BEFORE the placement effect so a mount places
    // exactly once, and keyed on the values so a toggle made in the other seat
    // re-places this one too.
    // Both placement effects run in the layout phase, before the browser paints.
    // A cached seat is session-scoped or moves between windows, so its cache
    // supplies the transform after the first open. Other seats keep the old
    // behavior and re-place whenever their shape changes.
    React.useLayoutEffect(() => {
      if (restoresView) return
      setPlaced(false)
    }, [foldRuns, branchTree, hideSubagents, hideArchived, scope, direction, restoresView])

    React.useLayoutEffect(() => {
      if (placed || (restoresView && viewCache.current !== undefined) || graph.nodes.length === 0) return
      setPlaced(true)
      // Every seat opens on the whole map, whatever its width: the right
      // column, the floating window, the sidebar page and the conversation
      // tab all start from the same fit-to-window transform. The reader can
      // still zoom in or press 定位当前 for a closer look.
      fit()
    })

    React.useEffect(() => {
      const element = panelRef.current
      if (element === null) return undefined
      // React registers `onWheel` on its root container as a PASSIVE listener,
      // where preventDefault() is ignored. This panel is not a scroll container,
      // so it owns the wheel outright. In the shipped "pan" mode a plain wheel
      // moves the canvas vertically and ctrl (or cmd) zooms; in "zoom" mode a
      // plain wheel zooms and Shift+wheel still pans sideways. The preference
      // is read through a ref, so changing Settings needs no re-subscription.
      const onWheel = (event: WheelEvent): void => {
        // One wheel notch is a pixel delta in one browser and a line count in
        // another; normalise before using it.
        const unit = event.deltaMode === 1 ? WHEEL_LINE
          : event.deltaMode === 2 ? element.clientHeight : 1
        event.preventDefault()
        if (wheelZoomGesture(wheelModeRef.current, event)) {
          const rect = element.getBoundingClientRect()
          const pointerX = event.clientX - rect.left
          const pointerY = event.clientY - rect.top
          // A trackpad pinch is a burst of small deltas, so the base is what its
          // sensitivity comes from; the minimum keeps a sub-pixel event from
          // feeling dead, and the cap only bites on a coarse wheel notch that
          // would otherwise land as one big jump.
          const delta = -event.deltaY * unit
          const magnitude = Math.max(Math.abs(delta), WHEEL_ZOOM_MIN_DELTA)
          const factor = clampNumber(
            Math.pow(WHEEL_ZOOM_BASE, Math.sign(delta) * magnitude),
            1 / WHEEL_ZOOM_MAX_STEP,
            WHEEL_ZOOM_MAX_STEP,
          )
          setView(previous => {
            const zoom = clampNumber(previous.zoom * factor, MIN_ZOOM, MAX_ZOOM)
            if (zoom === previous.zoom) return previous
            const ratio = zoom / previous.zoom
            return {
              zoom,
              x: pointerX - (pointerX - previous.x) * ratio,
              y: pointerY - (pointerY - previous.y) * ratio,
            }
          })
          return
        }
        // A browser that already reports the shifted gesture as deltaX keeps it;
        // one that only reports deltaY is read sideways.
        const sideways = event.shiftKey
        const across = (sideways && event.deltaX === 0 ? event.deltaY : event.deltaX) * unit
        const down = (sideways ? 0 : event.deltaY) * unit
        if (across === 0 && down === 0) return
        setView(previous => ({ zoom: previous.zoom, x: previous.x - across, y: previous.y - down }))
      }
      element.addEventListener('wheel', onWheel, { passive: false })
      return () => { element.removeEventListener('wheel', onWheel) }
    }, [])

    // Anchored at the panel centre, so changing the scale never moves the
    // reader to a different part of the graph.
    const zoomBy = (factor: number): void => {
      setView(previous => {
        const zoom = clampNumber(previous.zoom * factor, MIN_ZOOM, MAX_ZOOM)
        if (zoom === previous.zoom) return previous
        const size = panelSize()
        const ratio = zoom / previous.zoom
        return {
          zoom,
          x: size.width / 2 - (size.width / 2 - previous.x) * ratio,
          y: size.height / 2 - (size.height / 2 - previous.y) * ratio,
        }
      })
    }

    const openRun = (runKey: string): void => {
      setExpandedRuns(withMember(expandedRuns, runKey, true))
    }

    /**
     * Toggle one node's important mark and persist the resulting set.
     * @param nodeId - the node's stable canvas id.
     */
    const toggleImportant = (nodeId: string): void => {
      setImportantNodes((previous) => {
        const next = new Set(previous)
        if (next.has(nodeId)) next.delete(nodeId)
        else next.add(nodeId)
        storeImportantNodes(next)
        return next
      })
    }

    /**
     * Open a Session in the conversation area.
     *
     * A double-click reads as "move this window", not "open another one": with
     * the reuse-tab preference on, the jump first offers the Session to
     * dsh-tab-bar, which then shows it in the tab page already on screen
     * instead of growing a new one. That event is cancelable and optional, so
     * with the setting off — or without that plugin — the Session opens the
     * ordinary way. The map follows into the new Session when it currently sits
     * in the right column, so the center stays on the map while the
     * conversation changes.
     * @param sessionId - the Session to open.
     */
    const openSessionFromMap = (sessionId: string): void => {
      const follows = shouldFollowMapAfterJump(runtime, followOnJump)
      let handled = false
      if (reuseTabRef.current && typeof window !== 'undefined') {
        const event = new CustomEvent(OPEN_IN_CURRENT_TAB_EVENT, {
          detail: { sessionId },
          cancelable: true,
        })
        handled = !window.dispatchEvent(event)
      }
      if (!handled) runtime.openSession(sessionId)
      if (follows) followMapIntoNextSession(runtime)
    }

    /**
     * Ask dsh-tab-bar for a detached tab page. The event is cancelable and
     * optional: with no listener, or a listener that declines, the Session
     * opens normally, so the map never depends on that plugin.
     * @param sessionId - the Session to open in its own tab.
     */
    const openInNewTab = (sessionId: string): void => {
      let handled = false
      if (typeof window !== 'undefined') {
        const event = new CustomEvent(OPEN_IN_NEW_TAB_EVENT, {
          detail: { sessionId },
          cancelable: true,
        })
        handled = !window.dispatchEvent(event)
      }
      if (!handled) openSessionFromMap(sessionId)
    }

    /**
     * Move a turn's cut to the END of that turn.
     *
     * `sessions.fork` copies events up to and including `atSeq`. Cutting at the
     * turn's `turn/start` leaves the user's input without its answer, and the
     * child restores that orphaned input as a queued draft — the "待发送" row.
     * Cutting at the turn's `turn/end` keeps the whole selected turn instead.
     * @param sessions - the client Session face.
     * @param sessionId - the Session that owns the turn.
     * @param startSeq - the turn's `turn/start` seq.
     * @returns the turn's `turn/end` seq, or the start when it is not loaded.
     */
    const turnEndSeq = async (
      sessions: SessionEventsFace,
      sessionId: string,
      startSeq: number,
    ): Promise<number> => {
      let reference: ReturnType<SessionEventsFace['retain']> | undefined
      try {
        reference = sessions.retain(sessionId, { source: 'dsh-session-map' })
        await reference.ready
        let end: number | undefined
        for (const entry of reference.binding.eventSource.getSnapshot().entries) {
          if (entry.type !== 'event' || entry.event === undefined) continue
          if (entry.event.type !== 'turn/end') continue
          if (entry.event.seq > startSeq && (end === undefined || entry.event.seq < end)) end = entry.event.seq
        }
        return end ?? startSeq
      } catch {
        return startSeq
      } finally {
        reference?.release()
      }
    }

    /**
     * Open the Session a node belongs to (in the current tab) and bring the
     * conversation to the turn that node represents.
     *
     * The conversation has no public "jump to turn" verb, so the scroll targets
     * the chat anchor rows the conversation renders: the row whose text carries
     * this turn's prompt, falling back to the turn's ordinal. A short outline
     * pulse marks the landing.
     * @param node - the node that was double-clicked.
     */
    const jumpToNode = (node: GraphNode): void => {
      const open = current ?? props.sessionId
      if (node.sessionId !== open) {
        openSessionFromMap(node.sessionId)
      }
      if (node.turn === null) return
      const turn = node.turn
      const prompt = node.prompt.trim()
      const token = ++jumpTokenRef.current
      let attempts = 0
      let olderClicks = 0
      const scroll = (): void => {
        if (token !== jumpTokenRef.current) return
        attempts += 1
        const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-chat-anchor-key]'))
        if (rows.length === 0) {
          if (attempts < 40) window.setTimeout(scroll, 150)
          return
        }
        // The conversation tags each rendered turn with `data-chat-turn`, so
        // prefer that exact anchor over matching prompt text, which may be
        // collapsed or abbreviated in the row.
        let hit: HTMLElement | undefined = document.querySelector<HTMLElement>(
          '[data-chat-anchor-key][data-chat-turn="' + turn + '"]',
        ) ?? undefined
        const normalize = (value: string): string => value.replace(/\s+/g, ' ').trim()
        const needle = normalize(prompt).slice(0, 40)
        if (hit === undefined && needle !== '') {
          hit = rows.find(row => normalize(row.textContent ?? '').includes(needle))
        }
        // A long conversation loads its history in pages. Page in a few times
        // at most: an always-enabled "load older" control would otherwise be
        // clicked on every retry and keep flashing the composer without ever
        // reaching the anchor.
        if (hit === undefined && needle !== '' && olderClicks < 3 && attempts < 20) {
          const scrollport = document.querySelector('[data-conversation-scroll]')
          const older = scrollport === null
            ? undefined
            : Array.from(scrollport.querySelectorAll<HTMLButtonElement>('button')).find(button =>
              !button.disabled && /加载|更早|older/i.test((button.textContent ?? '').trim()))
          if (older !== undefined) {
            olderClicks += 1
            older.click()
            window.setTimeout(scroll, 450)
            return
          }
        }
        if (hit === undefined) hit = rows[Math.min(turn - 1, rows.length - 1)]
        if (hit === undefined) return
        hit.scrollIntoView({ block: 'center', behavior: 'smooth' })
        hit.style.outline = '2px solid var(--dsw-alias-brand-primary, #4f8cff)'
        hit.style.outlineOffset = '4px'
        window.setTimeout(() => {
          hit.style.outline = ''
          hit.style.outlineOffset = ''
        }, 1600)
      }
      window.setTimeout(scroll, 120)
    }

    /**
     * Fork a new Session from one node and switch to it.
     *
     * A turn node carries its `turn/start` seq, so the child inherits exactly
     * the prefix up to that prompt; a head chip has no turn and forks at the
     * source Session's latest completed turn instead.
     * @param node - the node the action was opened on.
     */
    const forkAtNode = (node: GraphNode): void => {
      if (forking) return
      const sessions = runtime.sessions?.()
      if (sessions === undefined || typeof sessions.fork !== 'function') {
        setError('当前环境不支持开新分支')
        return
      }
      setForking(true)
      setError(null)
      void (async () => {
        try {
          const atSeq = node.seq === undefined
            ? undefined
            : await turnEndSeq(sessions, node.sessionId, node.seq)
          const childId = await sessions.fork!({
            sessionId: node.sessionId,
            ...(atSeq === undefined ? {} : { atSeq }),
            increaseTitle: true,
          })
          // Sampled before the switch, like a jump: the answer is about the
          // Session being left, not the one being navigated to.
          const follows = shouldFollowMapAfterJump(runtime, followOnJump)
          runtime.openSession(childId)
          if (follows) followMapIntoNextSession(runtime)
        } catch (cause) {
          const message = errorText(cause)
          console.error('会话图谱：开新分支失败', message)
          setError('开新分支失败：' + message)
        } finally {
          setForking(false)
        }
      })()
    }

    /**
     * Send the composer's text into the current Session and clear it once the
     * Host accepts the prompt. The conversation's own composer is untouched.
     */
    const sendPrompt = (): void => {
      const text = draft.trim()
      if (text === '' || sending) return
      const sessions = runtime.sessions?.()
      if (sessions === undefined) {
        setError('当前环境不支持发送消息')
        return
      }
      const target = selectedSessionId || current || props.sessionId
      setSending(true)
      setError(null)
      void (async () => {
        let reference: ReturnType<SessionEventsFace['retain']> | undefined
        try {
          let session = sessions.binding?.(target)?.session
          if (session === undefined) {
            reference = sessions.retain(target, { source: 'dsh-session-map' })
            await reference.ready
            session = reference.binding.session
          }
          if (session === undefined) throw new Error('会话尚未绑定')
          const result = await session.prompt([{ type: 'text', text }], 'queue')
          if (!result.ok) throw new Error(result.error?.message ?? 'Host 拒绝了这条消息')
          setDraft('')
        } catch (cause) {
          const message = errorText(cause)
          console.error('会话图谱：发送消息失败', message)
          setError('发送失败：' + message)
        } finally {
          reference?.release()
          setSending(false)
        }
      })()
    }

    /**
     * Promote a branch to a directory-visible main conversation, or demote it.
     * Promotion always unarchives; demotion archives under main-only mode.
     * @param session - the Session the head node represents.
     * @param main - true to keep it listed, false to hide it again.
     */
    const setSessionMain = (session: GraphSession, main: boolean): void => {
      const mains = main
        ? [...directoryPrefs.mains.filter(id => id !== session.id), session.id]
        : directoryPrefs.mains.filter(id => id !== session.id)
      setDirectoryPrefs({ ...directoryPrefs, mains })
      // Hiding/showing is a directory preference, not an archive action:
      // demoting a branch must never archive it. The single exception is
      // promoting an archived Session — `sessionVisible` drops archived rows
      // before the directory filter runs, so promotion must restore it too.
      if (!main || session.archived !== true) return
      if (runtime.unarchiveSession === undefined) {
        setError('工作区归档服务不可用')
        return
      }
      setError(null)
      void runtime.unarchiveSession(session.id).catch((cause: unknown) => {
        const message = errorText(cause)
        console.error('会话图谱：恢复失败', message)
        setError('恢复失败：' + message)
      })
    }

    /**
     * Archive or restore one Session. Archiving is its own switch: it never
     * promotes or demotes the directory main-conversation list, so restoring a
     * branch does not silently make it a main conversation again.
     * @param session - the Session the head node represents.
     * @param archived - true to archive, false to restore.
     */
    const setSessionArchived = (session: GraphSession, archived: boolean): void => {
      if ((session.archived === true) === archived) return
      const action = archived ? runtime.archiveSession : runtime.unarchiveSession
      if (action === undefined) {
        setError('工作区归档服务不可用')
        return
      }
      setError(null)
      void action(session.id).catch((cause: unknown) => {
        const message = errorText(cause)
        console.error('会话图谱：更新归档状态失败', message)
        setError((archived ? '归档失败：' : '取消归档失败：') + message)
      })
    }

    /**
     * Apply the inline rename form. A blank or unchanged title is a no-op; the
     * Host's scoped call resumes the Session briefly, so the button is guarded
     * against a second press while it is in flight.
     */
    const submitRename = (): void => {
      if (renameTarget === null || renaming) return
      const title = renameDraft.trim()
      if (title === '' || title === renameTarget.title) {
        setRenameTarget(null)
        return
      }
      if (runtime.renameSession === undefined) {
        setError('当前环境不支持重命名会话')
        return
      }
      const target = renameTarget
      setRenaming(true)
      setError(null)
      void runtime.renameSession(target.id, title).then(() => {
        setRenameTarget(null)
      }).catch((cause: unknown) => {
        const message = errorText(cause)
        console.error('会话图谱：重命名失败', message)
        setError('重命名失败：' + message)
      }).finally(() => {
        setRenaming(false)
      })
    }

    /**
     * Ask dsh-tab-bar to close the page representing one Session. Ignored when
     * that plugin is absent, and harmless when the Session has no tab.
     * @param sessionId - the Session whose tab should close.
     */
    const closeSessionTab = (sessionId: string): void => {
      if (typeof window === 'undefined') return
      window.dispatchEvent(new CustomEvent(CLOSE_TAB_EVENT, { detail: { sessionId } }))
    }

    /**
     * Permanently delete one Session after an explicit confirmation. The open
     * Session is left first so the Host releases its Agent, then the Host route
     * removes the JSONL artifact and projection cache. Attached refusals are
     * retried briefly while the conversation view releases the old Session.
     * @param session - the Session to delete.
     */
    const deleteSessionForever = (session: GraphSession): void => {
      const children = graph.sessions.filter(candidate => candidate.parentSessionId === session.id).length
      if (typeof window !== 'undefined') {
        const lines = [
          '彻底删除「会话' + String(session.ordinal) + ' · ' + sessionTagLabel(session.title, session.ordinal) + '」？',
          '',
          '本地对话记录会被永久删除，无法恢复。',
        ]
        if (children > 0) lines.push('它的 ' + String(children) + ' 个子分支会变成独立主对话。')
        if (!window.confirm(lines.join('\n'))) return
      }
      setError(null)
      void (async () => {
        try {
          if (session.id === (current ?? props.sessionId)) {
            // Prefer a live, non-archived neighbour: opening an archived Session
            // may be refused, which would leave the target attached and the
            // delete permanently stuck on `attached`.
            const fallback = graph.sessions.find(candidate => candidate.id !== session.id && candidate.archived !== true)?.id
              ?? session.parentSessionId
              ?? graph.sessions.find(candidate => candidate.id !== session.id)?.id
            if (fallback === undefined) {
              setError('请先切换到其他会话，再彻底删除当前会话')
              return
            }
            openSessionFromMap(fallback)
            await new Promise(resolve => setTimeout(resolve, 900))
          }
          for (let attempt = 0; ; attempt += 1) {
            try {
              await requestSessionDelete(session.id)
              break
            } catch (cause: unknown) {
              if (cause instanceof SessionDeleteError && cause.code === 'attached' && attempt < 9) {
                // Every retry asks the tab bar to drop the page: the first event
                // can race the tab bar's own restore, and a detached page keeps
                // the Host's Agent alive long after the main view moved away.
                closeSessionTab(session.id)
                await new Promise(resolve => setTimeout(resolve, 800))
                continue
              }
              throw cause
            }
          }
          if (directoryPrefs.mains.includes(session.id)) {
            setDirectoryPrefs({
              ...directoryPrefs,
              mains: directoryPrefs.mains.filter(id => id !== session.id),
            })
          }
          await runtime.sessions?.()?.refresh?.()
          setSelectedSessionId(current ?? props.sessionId)
        } catch (cause: unknown) {
          const message = errorText(cause)
          console.error('会话图谱：彻底删除失败', message)
          setError('彻底删除失败：' + message)
        }
      })()
    }

    // The global switch starts from every long run closed when it is turned on,
    // so an expansion made in one mode cannot silently survive a round trip.
    const toggleFoldRuns = (): void => {
      setFoldRuns(!foldRuns)
      setExpandedRuns(new Set())
    }

    const onPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
      // Detached-window nodes belong to another realm, so `instanceof Element`
      // against the page's constructor fails there. Duck-type the DOM method
      // instead, or a zoom-button press is swallowed as a canvas pan.
      const target = event.target as Element | null
      if (target?.closest?.('[data-dsm-hit]') != null) return
      // A press on the canvas dismisses the popovers before it becomes a pan,
      // the same way a click outside a menu closes it.
      if (menuTargetId !== null) setMenuTargetId(null)
      if (helpOpen) setHelpOpen(false)
      // Cancelling the default here stops the browser from beginning a native
      // text selection for this drag. Presses that start on a target returned
      // above, so their click behavior is untouched.
      event.preventDefault()
      const element = event.currentTarget
      if (typeof element.setPointerCapture === 'function') {
        try {
          element.setPointerCapture(event.pointerId)
        } catch {
          // Pointer capture is best-effort: an id the browser already released
          // throws, and panning still works while the pointer stays inside.
        }
      }
      setDrag({ pointerX: event.clientX, pointerY: event.clientY, x: view.x, y: view.y })
    }

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
      if (drag === null) return
      setView({
        zoom: view.zoom,
        x: drag.x + (event.clientX - drag.pointerX),
        y: drag.y + (event.clientY - drag.pointerY),
      })
    }

    const onPointerEnd = (): void => {
      if (drag !== null) setDrag(null)
    }

    const openHere = (): void => {
      try {
        openInRightbar(runtime, MAP_KIND)
        setError(null)
      } catch (cause) {
        setError(errorText(cause))
      }
    }

    // Placed in panel coordinates on every render, so it stays pinned to its
    // target while panning and keeps a legible size at any canvas scale.
    const menuNode = menuTargetId === null
      ? undefined
      : graph.nodes.find(candidate => candidate.id === menuTargetId)
    const menuSession = menuNode === undefined ? undefined : graph.sessionsById[menuNode.sessionId]
    let menu: React.ReactElement | null = null
    if (menuNode !== undefined && menuSession !== undefined) {
      const panel = panelSize()
      const zoom = view.zoom
      let left = view.x + (menuNode.x + NODE_W) * zoom + 10
      if (left + MENU_W > panel.width - MENU_INSET) {
        left = view.x + menuNode.x * zoom - MENU_W - 10
      }
      let top = view.y + menuNode.y * zoom
      if (top + MENU_H > panel.height - MENU_INSET) top = panel.height - MENU_H - MENU_INSET
      if (left < MENU_INSET) left = MENU_INSET
      if (top < MENU_INSET) top = MENU_INSET

      const title = menuNode.kind === 'turn'
        ? (menuNode.turn === null ? '' : '#' + String(menuNode.turn) + ' ')
          + (menuNode.prompt === '' ? '(无提示预览)' : menuNode.prompt)
        : menuSession.title
      const note = menuNode.kind === 'turn'
        ? (current !== undefined && menuNode.sessionId !== current
          ? '该轮属于「' + sessionTagLabel(menuSession.title, menuSession.ordinal)
            + '」（继承轮次）；暂不能定位到具体轮次。'
          : '暂不能定位到具体轮次。')
        : (menuSession.outlineMissing
          ? '该会话的轮次投影还没加载。'
          : menuSession.ownCount === 0
            ? '该会话还没有自己的用户输入，只是一个分叉头。'
            : null)

      const items: React.ReactElement[] = [React.createElement('button', {
        key: 'jump',
        type: 'button',
        className: 'dsm__menuItem',
        onClick: () => {
          setMenuTargetId(null)
          openSessionFromMap(menuSession.id)
        },
      }, '跳转到该会话')]
      items.push(React.createElement('button', {
        key: 'new-tab',
        type: 'button',
        className: 'dsm__menuItem',
        title: '在 dsh-tab-bar 的新标签页里打开；未安装该插件时直接打开会话',
        onClick: () => {
          setMenuTargetId(null)
          openInNewTab(menuSession.id)
        },
      }, '用新标签页打开'))
      items.push(React.createElement('button', {
        key: 'rename',
        type: 'button',
        className: 'dsm__menuItem',
        disabled: runtime.renameSession === undefined,
        title: '修改该会话在目录与图谱里显示的标题',
        onClick: () => {
          setMenuTargetId(null)
          setRenameTarget({ id: menuSession.id, title: menuSession.title })
          setRenameDraft(menuSession.title)
        },
      }, '重命名会话…'))
      items.push(React.createElement('button', {
        key: 'fork',
        type: 'button',
        className: 'dsm__menuItem',
        disabled: forking,
        title: menuNode.kind === 'turn'
          ? '以该轮为切点，从「' + sessionTagLabel(menuSession.title, menuSession.ordinal) + '」开一个新分支'
          : '从「' + sessionTagLabel(menuSession.title, menuSession.ordinal) + '」的最新进度开一个新分支',
        onClick: () => {
          setMenuTargetId(null)
          forkAtNode(menuNode)
        },
      }, forking ? '正在开新分支…' : '从此处开新分支'))
      const marked = importantNodes.has(menuNode.id)
      items.push(React.createElement('button', {
        key: 'important',
        type: 'button',
        className: 'dsm__menuItem',
        onClick: () => {
          setMenuTargetId(null)
          toggleImportant(menuNode.id)
        },
      }, marked ? '取消重点标记' : '标记为重点'))
      {
        const isMain = directoryPrefs.mains.includes(menuNode.sessionId)
        if (directoryPrefs.mainOnly && menuSession.parentSessionId !== undefined && !menuSession.subagent) {
          items.push(React.createElement('button', {
            key: 'main',
            type: 'button',
            className: 'dsm__menuItem',
            onClick: () => {
              setMenuTargetId(null)
              setSessionMain(menuSession, !isMain)
            },
          }, isMain ? '取消主对话（从目录隐藏）' : '设为主对话（在目录显示）'))
        }
        const isArchived = archivedSet.has(menuNode.sessionId)
        items.push(React.createElement('button', {
          key: 'archive',
          type: 'button',
          className: 'dsm__menuItem',
          onClick: () => {
            setMenuTargetId(null)
            setSessionArchived(menuSession, !isArchived)
          },
        }, isArchived ? '取消归档' : '归档会话'))
        items.push(React.createElement('button', {
          key: 'delete',
          type: 'button',
          className: 'dsm__menuItem dsm__menuItem--danger',
          title: '删除该会话的本地对话记录，无法恢复',
          onClick: () => {
            setMenuTargetId(null)
            deleteSessionForever(menuSession)
          },
        }, '彻底删除…'))
      }
      items.push(React.createElement('button', {
        key: 'center',
        type: 'button',
        className: 'dsm__menuItem',
        onClick: () => {
          setMenuTargetId(null)
          centerOn(menuNode, view.zoom)
        },
      }, '在画布中居中'))
      items.push(React.createElement('button', {
        key: 'cancel',
        type: 'button',
        className: 'dsm__menuItem',
        onClick: () => { setMenuTargetId(null) },
      }, '取消'))
      if (note !== null) {
        items.push(React.createElement('div', { key: 'note', className: 'dsm__menuNote' }, note))
      }

      menu = React.createElement(
        'div',
        {
          className: 'dsm__menu',
          style: { left: left + 'px', top: top + 'px', width: MENU_W + 'px' },
          // Keeps a press inside the popover from reaching the pan handler.
          onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => { event.stopPropagation() },
        },
        React.createElement('div', { className: 'dsm__menuTitle', title }, title),
        items,
      )
    }

    const help = React.createElement(
      'span',
      { className: 'dsm__help' },
      React.createElement(
        'button',
        {
          type: 'button',
          className: 'dsm__btn dsm__helpBtn',
          'data-open': helpOpen ? 'true' : 'false',
          title: '操作提示',
          'aria-label': '操作提示',
          'aria-expanded': helpOpen ? 'true' : 'false',
          onClick: () => { setHelpOpen(!helpOpen) },
        },
        KEYBOARD_GLYPH,
      ),
      helpOpen
        ? React.createElement(
          'div',
          { className: 'dsm__helpPanel' },
          helpRow('滚轮', wheelMode === 'zoom' ? '缩放画布' : '上下平移画布'),
          helpRow('Shift + 滚轮', '左右平移画布'),
          helpRow('Ctrl / ⌘ + 滚轮', '缩放画布'),
          helpRow('拖动空白处', '平移画布'),
          helpRow('单击图谱节点', '选中该会话，在底部输入框对话'),
          helpRow('双击图谱节点', '在当前标签页打开该会话并跳到该次对话'),
          helpRow('右键图谱节点', '打开该会话的操作菜单'),
          helpRow('菜单 · 从此处开新分支', '从该轮或该会话分出新分支'),
          helpRow('菜单 · 标记为重点', '给节点加星标（保存在本机）'),
          helpRow('设置 · 会话图谱', '配置目录只显示主对话、切换会话时固定图谱'),
          helpRow('菜单 · 用新标签页打开', '联动 dsh-tab-bar；未安装时直接打开'),
          helpRow('菜单 · 设为主对话', '让所在分支继续显示在左侧目录'),
          helpRow('菜单 · 归档会话', '从目录隐藏该会话（图谱里灰显）'),
          helpRow('菜单 · 彻底删除', '删除本地对话记录，无法恢复'),
          helpRow('点击 +N 条输入', '展开折叠的直链'),
        )
        : null,
    )

    // A "current tree" the list cannot satisfy — the foreground Session is not
    // among the listed rows — draws everything rather than nothing, so the bar
    // says which of the two the canvas is actually showing. An empty list is
    // left to the empty state instead of being reported as a fallback.
    const scopeFallback = scope === 'current' && graph.nodes.length > 0 && graph.scopeSessionId === undefined

    // How the scan stands in its outline reads. The canvas starts the reads
    // itself (see the projection effect above); this only describes them, so a
    // read in flight reads as "loading" rather than as a missing outline.
    const scanStates = scanSessions.map(session => outlineReadStateOf(
      session.outlineMissing,
      projectionsBySession?.[session.id],
      canRefreshOutlines,
    ))
    const loadingOutlineCount = scanStates.filter(state => state === 'loading').length
    const failedOutlineCount = scanStates.filter(state => state === 'failed').length
    // The drawn set is what a missing outline actually costs the reader: a
    // scanned Session outside the current tree is not drawn and earns no note.
    const missingOutlineCount = graph.sessions.filter(session => session.outlineMissing).length

    const retryOutlines = (): void => {
      outlineRequested.current.clear()
      outlineForceRetry.current = true
      setOutlineRetry(outlineRetry + 1)
    }

    const outlineNotice = failedOutlineCount > 0
      ? React.createElement(
        'span',
        { className: 'dsm__error' },
        String(failedOutlineCount) + ' 个会话的轮次投影读取失败',
        canRefreshOutlines
          ? React.createElement('button', {
            type: 'button',
            className: 'dsm__retry',
            title: '重新读取失败的轮次投影',
            onClick: retryOutlines,
          }, '重试')
          : null,
      )
      : loadingOutlineCount > 0
        ? React.createElement(
          'span',
          { className: 'dsm__note' },
          '正在读取 ' + String(loadingOutlineCount) + ' 个会话的轮次投影…',
        )
        : missingOutlineCount > 0
          ? React.createElement(
            'span',
            { className: missingOutlineCount === graph.sessionCount ? 'dsm__error' : 'dsm__note' },
            missingOutlineCount === graph.sessionCount
              ? '列表里没有 turnOutline 投影，只能显示会话头'
              : String(missingOutlineCount) + ' 个会话没有轮次投影，只显示会话头',
          )
          : null

    const bar = React.createElement(
      'div',
      { className: 'dsm__bar' },
      React.createElement('span', { className: 'dsm__title' }, '会话图谱'),
      React.createElement(
        'span',
        { className: 'dsm__meta' },
        String(graph.sessionCount) + ' 个会话 · ' + String(graph.turnCount) + ' 个轮次 · '
        + String(graph.treeCount) + ' 棵树',
      ),
      React.createElement('span', { className: 'dsm__spacer' }),
      showRightbarButton
        ? React.createElement('button', { type: 'button', className: 'dsm__btn', onClick: openHere }, '在右侧栏打开')
        : null,
      React.createElement(
        'span',
        { className: 'dsm__seg', role: 'group', 'aria-label': '画布范围' },
        segmentOption(
          '当前',
          scope === 'current',
          '只画当前会话所在的那棵会话树：父链、与它并列的分支，以及它们的后代',
          () => { setScope('current') },
        ),
        segmentOption('全部', scope === 'all', '铺开列表里的全部会话', () => { setScope('all') }),
      ),
      scopeFallback
        ? React.createElement('span', { className: 'dsm__note' }, '当前会话不在列表里，已显示全部会话')
        : null,
      React.createElement(
        'details',
        { className: 'dsm__views' },
        React.createElement('summary', { className: 'dsm__btn dsm__viewsBtn', title: '视图选项' }, '视图 ▾'),
        React.createElement(
          'div',
          { className: 'dsm__viewsPanel' },
          React.createElement(
            'label',
            {
              className: 'dsm__toggle',
              title: '会话树自上而下：子轮次在父轮次下方，分叉在两侧展开',
            },
            React.createElement('input', {
              type: 'radio',
              name: directionRadioName,
              checked: direction === 'vertical',
              onChange: () => { setDirection('vertical') },
            }),
            '竖向',
          ),
          React.createElement(
            'label',
            {
              className: 'dsm__toggle',
              title: '会话树自左向右：子轮次在父轮次右侧',
            },
            React.createElement('input', {
              type: 'radio',
              name: directionRadioName,
              checked: direction === 'horizontal',
              onChange: () => { setDirection('horizontal') },
            }),
            '横向',
          ),
          React.createElement(
            'label',
            {
              className: 'dsm__toggle',
              title: '直链超过 ' + String(RUN_FOLD_MIN) + ' 条输入时折叠中间段；点击画布上的 +N 条输入可展开',
            },
            React.createElement('input', {
              type: 'checkbox',
              checked: foldRuns,
              onChange: toggleFoldRuns,
            }),
            '折叠长直链',
          ),
          React.createElement(
            'label',
            {
              className: 'dsm__toggle',
              title: '把每个分叉点前后的连续轮次各收起为一个概览结点；分叉点保留，双击结点仍可进入会话',
            },
            React.createElement('input', {
              type: 'checkbox',
              checked: branchTree,
              onChange: event => { setBranchTree(event.currentTarget.checked) },
            }),
            '分支树视图',
          ),
          React.createElement(
            'label',
            { className: 'dsm__toggle' },
            React.createElement('input', {
              type: 'checkbox',
              checked: hideSubagents,
              onChange: event => { setHideSubagents(event.currentTarget.checked) },
            }),
            '隐藏子代理会话',
          ),
          React.createElement(
            'label',
            { className: 'dsm__toggle', title: '开启后图谱里不再绘制已归档的会话' },
            React.createElement('input', {
              type: 'checkbox',
              checked: hideArchived,
              onChange: event => { setHideArchived(event.currentTarget.checked) },
            }),
            '隐藏已归档会话',
          ),
          help,
        ),
      ),
      React.createElement(
        'button',
        {
          type: 'button', className: 'dsm__btn dsm__iconBtn', title: '定位当前', 'aria-label': '定位当前', onClick: focusCurrent,
        },
        React.createElement('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true' },
          React.createElement('circle', { cx: 8, cy: 8, r: 4.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }),
          React.createElement('circle', { cx: 8, cy: 8, r: 1.5, fill: 'currentColor' }),
          React.createElement('path', { d: 'M8 1v2.2M8 12.8V15M1 8h2.2M12.8 8H15', stroke: 'currentColor', strokeWidth: 1.5 }),
        ),
      ),
      React.createElement(
        'button',
        {
          type: 'button', className: 'dsm__btn dsm__iconBtn', title: '适应窗口（缩放至全览）', 'aria-label': '适应窗口', onClick: fit,
        },
        React.createElement('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true' },
          React.createElement('rect', {
            x: 2, y: 2, width: 12, height: 12, rx: 2,
            fill: 'none', stroke: 'currentColor', strokeWidth: 1.1, strokeDasharray: '2 2',
          }),
          React.createElement('path', {
            d: 'M4.5 4.5L6.6 6.6M6.6 6.6H4.4M6.6 6.6V4.4M11.5 4.5L9.4 6.6M9.4 6.6h2.2M9.4 6.6V4.4M4.5 11.5L6.6 9.4M6.6 9.4H4.4M6.6 9.4v2.2M11.5 11.5L9.4 9.4M9.4 9.4h2.2M9.4 9.4v2.2',
            fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
          }),
        ),
      ),
      outlineNotice,
      error === null ? null : React.createElement('span', { className: 'dsm__error' }, error),
    )

    const stage = graph.nodes.length === 0
      ? React.createElement(
        'div',
        { className: 'dsm__empty' },
        // A list with rows whose every Session is hidden is not an empty list;
        // the scoped wording only fits when there was something to scope.
        scope === 'current' && ids.length > 0
          ? '当前会话所在的会话树里没有可显示的会话'
          : '还没有任何会话',
      )
      : React.createElement(
        'div',
        {
          className: 'dsm__stage',
          style: {
            width: graph.width + 'px',
            height: graph.height + 'px',
            transform: 'translate(' + view.x + 'px, ' + view.y + 'px) scale(' + view.zoom + ')',
          },
        },
        React.createElement(
          'svg',
          { className: 'dsm__svg', width: graph.width, height: graph.height },
          graph.edges.map(edge => React.createElement('path', {
            key: edge.key,
            d: edge.d,
            className: EDGE_CLASS[edge.kind],
            'data-archived': edge.archived === true ? 'true' : 'false',
            'data-current': edge.sessionId === current ? 'true' : 'false',
          })),
        ),
        graph.captions.map(caption => React.createElement('div', {
          key: caption.key,
          className: 'dsm__caption',
          style: { left: caption.x + 'px', top: caption.y + 'px' },
        }, caption.text)),
        graph.markers.map(marker => React.createElement(
          'button',
          {
            key: marker.id,
            type: 'button',
            'data-dsm-hit': 'run',
            'data-kind': 'run',
            className: 'dsm__marker',
            style: {
              left: marker.x + 'px',
              top: marker.y + 'px',
              width: MARKER_W + 'px',
              height: MARKER_H + 'px',
            },
            title: marker.title,
            onClick: () => { openRun(marker.runKey) },
          },
          marker.label,
        )),
        graph.nodes.map(node => {
          const session = graph.sessionsById[node.sessionId]
          if (session === undefined) return null
          const isPlaceholder = node.placeholder === true
          const status = session.running ? '运行中' : session.completed ? '已完成' : '空闲'
          const state = session.running ? 'running' : session.completed ? 'completed' : 'idle'
          const isCurrent = node.sessionId === current
          const onCurrentPath = !isCurrent && currentPath.has(node.id)
          const archived = session.archived === true
          const important = importantNodes.has(node.id)
          const isMain = directoryPrefs.mains.includes(node.sessionId)
          const badges = (isMain ? ' · 主对话' : '') + (archived ? ' · 已归档' : '') + (important ? ' · 重点' : '')
          const hiddenNote = node.hiddenInherited > 0
            ? '继承 ' + String(node.hiddenInherited) + ' 轮（父会话已隐藏）'
            : ''
          const titleLines: string[] = isPlaceholder
            ? [
              '主干无后续输入（占位结点）',
              '会话' + String(session.ordinal) + ' · ' + session.title,
              status + (session.subagent ? ' · 子代理' : '') + badges,
            ]
            : node.kind === 'head'
              ? [
                session.title,
                '会话' + String(session.ordinal) + ' · ' + status + (session.subagent ? ' · 子代理' : '') + badges,
                session.outlineMissing ? '轮次投影未加载' : '尚无自己的用户输入',
                hiddenNote,
              ]
              : [
                (node.turn === null ? '' : '#' + String(node.turn) + ' ')
                  + (node.prompt === '' ? '(无提示预览)' : node.prompt),
                node.response,
                '会话' + String(session.ordinal) + ' · ' + session.title,
                status + (session.subagent ? ' · 子代理' : '') + badges,
                node.hiddenInherited > 0 ? hiddenNote : '',
              ]
          const isSelected = node.sessionId === selectedSessionId
          titleLines.push('单击：选中并在底部输入对话' + '\n双击：在当前标签页跳到该次对话\n右键：操作菜单')
          const title = titleLines.filter(line => line !== '').join('\n')
          const prompt = isPlaceholder
            ? '主干无后续'
            : node.kind === 'head'
              ? (session.outlineMissing ? '投影未加载' : hiddenNote !== '' ? hiddenNote : '尚无输入')
              : (node.turn === null ? '' : '#' + String(node.turn) + ' ')
                + (node.prompt === '' ? '(无提示预览)' : node.prompt)
          return React.createElement(
            'button',
            {
              key: node.id,
              type: 'button',
              'data-dsm-hit': 'node',
              'data-kind': node.kind,
              'data-head': node.isHead ? 'true' : 'false',
              'data-placeholder': isPlaceholder ? 'true' : 'false',
              'data-tone': String(session.tone),
              'data-current': isCurrent ? 'true' : 'false',
              'data-on-current-path': onCurrentPath ? 'true' : 'false',
              'data-subagent': session.subagent ? 'true' : 'false',
              'data-archived': archived ? 'true' : 'false',
              'data-important': important ? 'true' : 'false',
              'data-selected': isSelected ? 'true' : 'false',
              'data-menu': node.id === menuTargetId ? 'true' : 'false',
              className: 'dsm__node',
              style: {
                left: node.x + 'px',
                top: node.y + 'px',
                width: NODE_W + 'px',
                height: NODE_H + 'px',
              },
              title,
              onClick: () => {
                setSelectedSessionId(node.sessionId)
                setMenuTargetId(null)
                // Typing should start immediately after picking a conversation.
                composerInputRef.current?.focus()
              },
              onDoubleClick: () => { jumpToNode(node) },
              onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => {
                event.preventDefault()
                setMenuTargetId(node.id)
              },
            },
            node.isHead
              ? React.createElement(
                'span',
                { className: 'dsm__tagRow' },
                React.createElement(
                  'span',
                  {
                    className: 'dsm__tag',
                    title: '会话' + String(session.ordinal) + ' · ' + session.title,
                  },
                  React.createElement('span', { className: 'dsm__dot', 'data-state': state }),
                  isMain
                    ? React.createElement('span', { className: 'dsm__mainBadge', title: '已设为主对话（目录常驻）' }, '主')
                    : null,
                  React.createElement(
                    'span',
                    { className: 'dsm__tagText' },
                    sessionTagLabel(session.title, session.ordinal),
                  ),
                ),
                isCurrent
                  ? React.createElement('span', { className: 'dsm__currentBadge' }, '当前')
                  : isSelected
                    ? React.createElement('span', { className: 'dsm__selectedBadge' }, '已选')
                    : null,
                node.kind === 'turn' && hiddenNote !== ''
                  ? React.createElement('span', { className: 'dsm__tagNote' }, String(node.hiddenInherited) + ' 隐藏')
                  : null,
              )
              : null,
            React.createElement(
              'span',
              { className: 'dsm__prompt' },
              important
                ? React.createElement('span', { className: 'dsm__starInline', 'aria-hidden': 'true' }, '★')
                : null,
              prompt,
            ),
            node.forkCount > 0
              ? React.createElement('span', { className: 'dsm__branch' }, String(node.forkCount) + ' 分支')
              : null,
          )
        }),
      )

    // A single click chooses the composer's target; the open conversation is
    // only the default. Archived Sessions stay usable: archiving only removes
    // them from the directory's grouping surfaces.
    const composerSessionId = selectedSessionId || current || props.sessionId
    const composerSession = graph.sessionsById[composerSessionId]
    const composerTarget = composerSession === undefined
      ? '当前会话'
      : '会话' + String(composerSession.ordinal) + ' · ' + sessionTagLabel(composerSession.title, composerSession.ordinal)
    const composerAway = composerSessionId !== (current ?? props.sessionId)
    const composer = React.createElement(
      'div',
      { className: 'dsm__composer' },
      React.createElement(
        'div',
        { className: 'dsm__composerHead' },
        React.createElement(
          'span',
          { className: 'dsm__composerLabel' },
          (archivedSet.has(composerSessionId) ? '已归档 · ' : '')
            + (composerAway ? '发往 · ' : '继续对话 · ')
            + composerTarget,
        ),
        React.createElement('span', { className: 'dsm__composerHint' }, 'Enter 发送 · Shift+Enter 换行'),
      ),
      React.createElement(
        'div',
        { className: 'dsm__composerRow' },
        React.createElement('textarea', {
          className: 'dsm__input',
          ref: composerInputRef,
          value: draft,
          rows: 2,
          spellCheck: false,
          disabled: sending,
          placeholder: composerAway ? '发往所选会话…（双击节点跳到该次对话）' : '在当前会话里输入，继续对话…',
          onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => { setDraft(event.currentTarget.value) },
          onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              sendPrompt()
            }
          },
        }),
        React.createElement('button', {
          type: 'button',
          className: 'dsm__btn dsm__send',
          disabled: sending || draft.trim() === '',
          onClick: sendPrompt,
        }, sending ? '发送中…' : '发送'),
      ),
    )

    return React.createElement(
      'div',
      { className: 'dsm' },
      bar,
      React.createElement(
        'div',
        {
          className: 'dsm__panel',
          'data-dragging': drag === null ? 'false' : 'true',
          ref: panelRef,
          onPointerDown,
          onPointerMove,
          onPointerUp: onPointerEnd,
          onPointerCancel: onPointerEnd,
        },
        stage,
        React.createElement(
          'div',
          { className: 'dsm__zoom', 'data-dsm-hit': 'zoom' },
          React.createElement('button', {
            type: 'button', className: 'dsm__btn', title: '缩小', onClick: () => { zoomBy(1 / 1.25) },
          }, '−'),
          React.createElement('button', {
            type: 'button', className: 'dsm__btn', title: '放大', onClick: () => { zoomBy(1.25) },
          }, '+'),
          React.createElement('button', {
            type: 'button', className: 'dsm__btn dsm__zoomReset', title: '重置为 100%',
            onClick: () => { zoomBy(BASE_ZOOM / view.zoom) },
          },           String(Math.round(view.zoom / BASE_ZOOM * 100)) + '%'),
        ),
        menu,
        renameTarget === null ? null : React.createElement(
          'div',
          {
            className: 'dsm__rename',
            onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => { event.stopPropagation() },
          },
          React.createElement('div', { className: 'dsm__renameTitle' }, '重命名会话'),
          React.createElement(
            'input',
            {
              className: 'dsm__renameInput',
              type: 'text',
              value: renameDraft,
              autoFocus: true,
              maxLength: 120,
              'aria-label': '会话新标题',
              onChange: (event: React.ChangeEvent<HTMLInputElement>) => { setRenameDraft(event.currentTarget.value) },
              onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
                if (event.key === 'Enter') { event.preventDefault(); submitRename() }
                else if (event.key === 'Escape') { setRenameTarget(null) }
              },
            },
          ),
          React.createElement(
            'div',
            { className: 'dsm__renameActions' },
            React.createElement('button', {
              type: 'button', className: 'dsm__btn', onClick: () => { setRenameTarget(null) },
            }, '取消'),
            React.createElement('button', {
              type: 'button', className: 'dsm__btn dsm__btnPrimary', disabled: renaming,
              onClick: submitRename,
            }, renaming ? '保存中…' : '保存'),
          ),
        ),
      ),
      composer,
    )
  }
  return SessionMapView
}
