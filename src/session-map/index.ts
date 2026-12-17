/**
 * Browser half: the Session map plugin.
 *
 * Contributes the Session map UI plus eight smaller seats: a composer Git
 * branch badge, a composer `BTW` button that forks the running Session at its
 * exact progress into a read-only one (see `../btw`), a Session skills tab, a
 * Session instructions tab, a Conversation → MCP tab, the Settings → Clone from
 * Git page, the Settings → Skills page, and the Settings → Usage statistics page
 * (see `../usage-stats/client`). The map itself is a plain overview as a
 * Conversation tab and as a right-column tab, a turn-tree canvas as a
 * Conversation tab, a right-column tab, and a Session header launcher; the
 * branch reading lives in `conversation.input.left`, the Session skills list is
 * another `conversation.view` tab (see `../skill-catalog/session-tab`), the
 * AGENTS.md manager is a third `conversation.view` tab (see
 * `../agent-instructions/client`), the MCP manager is a fourth
 * `conversation.view` tab (see `../mcp-manager/client`), the clone form is a
 * `settings.section` page (see `../git-workspace/client`), and the skills
 * catalog is another `settings.section` page (see `../skill-catalog/client`).
 *
 * Services are read through `ctx.get` against local structural types rather
 * than the product's own browser packages: those are published at a prerelease
 * version, and this repository deliberately does not pin them. The same reason
 * makes the stylesheet travel as a string — there is no `styles` service
 * outside the dynamic runtime — so `apply` owns the `<style>` element itself.
 *
 * @module dsh-session-map/session-map/index
 */
import type { Context } from '@deepseek-ai/cordis'
import { createGitBranchBadge, type GitBranchRuntime } from './branch'
import { CSS } from './css'
import {
  DEFAULT_PIN_MAP,
  MAP_KIND,
  MAP_TYPE_ID,
  OVERVIEW_KIND,
  OVERVIEW_TYPE_ID,
  PIN_MAP_EVENT,
  PIN_MAP_KEY,
} from './constants'
import { installForkRecorder } from './fork-recorder'
import { refreshSessionForks } from './forks'
import { createFlag } from './flags'
import { createFloatingMap, FLOAT_MAP_ID } from './floating'
import { FLOAT_MODE_EVENT, loadFloatMode, loadSidebarButton, SIDEBAR_BUTTON_EVENT } from './prefs'
import { createMainMapPanel, createSidebarMapButton, SIDEBAR_MAP_ID } from './sidebar-button'
import { createAgentInstructionsRuntime, createAgentInstructionsTab } from '../agent-instructions/client'
import { createMcpManagerRuntime, createMcpManagerTab } from '../mcp-manager/client'
import { installBtw } from '../btw'
import { createGitWorkspaceRuntime, createGitWorkspaceSettings } from '../git-workspace/client'
import { installGitRightbarPage, installGitWindowPanel } from '../git-workspace/window'
import { installQuoteToChat } from '../quote-to-chat'
import { createSkillCatalogRuntime, createSkillCatalogSettings } from '../skill-catalog/client'
import { createSessionSkillRuntime, createSessionSkillsTab } from '../skill-catalog/session-tab'
import { createUsageStatsRuntime, createUsageStatsSettings } from '../usage-stats/client'
import { SessionMapSettings } from './settings'
import {
  createTypeClaimer,
  lookup,
  type SlotsService,
  type SidebarRightTabsService,
} from './sidebar-right'
import {
  createMapLauncher,
  createMapView,
  createOverviewTab,
  DEFAULT_BRANCH_TREE,
  DEFAULT_FOLD_RUNS,
  DEFAULT_MAP_DIRECTION,
  DEFAULT_MAP_SCOPE,
  SidebarOverviewBody,
  type MapFlags,
  type SessionEventsFace,
  type SessionMapRuntime,
  type SidebarRightFace,
  type ViewState,
} from './views'

/** Plugin name the Loader reports for this bundle's browser half. */
export const name = '@xiguazhiprince/dsh-session-map'

/** Hard dependency: there is nothing to register into before the slot registry exists. */
export const inject = ['slots']

/**
 * Workspace navigation, as far as the map needs it.
 *
 * Archive/restore MUST go through the UI wrapper, not the raw Workspace
 * Controller: the wrapper clears the main Session reference after archiving.
 * Without that, the archived Session stays attached in the host process and
 * the session-archive plugin disables its delete button with "still in use".
 */
interface UiWorkspaceService {
  openSession(sessionId: string): void
  archiveSession?(sessionId: string, options?: { readonly stopActivity?: boolean }): Promise<void>
  unarchiveSession?(sessionId: string): Promise<void>
}

/** Session Controller navigation, the fallback when the Workspace UI is absent. */
interface SessionsService {
  open(sessionId: string): void
}

/** The result Host rename commands answer with. */
interface RenameResult {
  readonly ok: boolean
  readonly error?: { readonly message?: string } | undefined
}

/** One Session binding, narrowed to the rename command the map calls. */
interface SessionRenameBinding {
  rename(title: string): Promise<RenameResult>
}

/** The reference `sessions.using` lends for the duration of one command. */
interface SessionUsingReference {
  readonly binding: { readonly session: SessionRenameBinding }
}

/**
 * The Session controller's scoped-call face. The Host briefly resumes a Session
 * and lends its binding, the same route the Workspace UI uses to rename; the
 * bare `sessionController.rename` remote refuses an unresumed Session.
 */
interface SessionsRenameService {
  using<T>(
    sessionId: string,
    options: { readonly source: string },
    operation: (reference: SessionUsingReference) => Promise<T>,
  ): Promise<T>
}

/** Workspace archive commands, as far as the map's session menu needs. */
interface WorkspaceSessionService {
  archiveSession(sessionId: string, options?: { readonly stopActivity?: boolean }): Promise<void>
  unarchiveSession(sessionId: string): Promise<void>
}

/**
 * Browser-local preference holding whether the map's Conversation tab entries
 * (the overview and the turn-tree canvas) are registered.
 *
 * Not row config: the browser half is created by the web boot with a bare
 * `{ name }` (`packages/client/web/src/boot-client.ts`), and a boot manifest
 * row carries only `id`, `inject`, and `immediately`, so nothing a profile
 * writes reaches this program.
 *
 * The Session skills tab is deliberately outside this preference: it is a small
 * read-only list, so it registers by default whenever the typed skill Remote is
 * mounted.
 */
const CONVERSATION_VIEWS_KEY = 'dsh.session-map.conversationViews'

/**
 * Whether the map's Conversation tabs are registered when this browser recorded
 * no preference. The header launcher and both right-column tab types register
 * either way, so the map stays usable from the right column alone.
 */
const DEFAULT_CONVERSATION_VIEWS = false

/**
 * Read this browser's map Conversation-tab preference.
 * @returns true when the map's overview and canvas tabs should be registered.
 */
function conversationViewsEnabled(): boolean {
  if (typeof localStorage === 'undefined') return DEFAULT_CONVERSATION_VIEWS
  try {
    const stored = localStorage.getItem(CONVERSATION_VIEWS_KEY)
    if (stored === 'true') return true
    if (stored === 'false') return false
  } catch {
    // Storage can be denied (private mode, blocked site data); the shipped
    // default is the reading of "no preference recorded".
  }
  return DEFAULT_CONVERSATION_VIEWS
}

/**
 * Read this browser's pinned-map preference.
 * @returns true when the right column should keep the map across Session switches.
 */
function pinnedMapEnabled(): boolean {
  // The floating panel is root-scoped and already survives every Session
  // switch. Forcing the right column open as well would only draw a second,
  // session-bound copy that *does* get rebuilt.
  if (loadFloatMode()) return false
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
 * Keep the map in the right column while the conversation switches Sessions.
 *
 * The right column owns a layout store per Session, so a new selection starts
 * with that Session's own tabs and the map disappears before the target's store
 * is adopted. Observe the on-screen Session and re-open the map page in the new
 * store, waiting two frames for adoption and retrying briefly. Pinning is a
 * browser preference, not a per-Session one: unchecking it leaves the column
 * alone from then on.
 * @param ctx - browser root context carrying the right-column service.
 */
function installPinnedMap(ctx: Context): void {
  ctx.inject(['sidebarRight'], (scope) => {
    const sidebarRight = lookup<SidebarRightFace>(scope, 'sidebarRight')
    if (sidebarRight === undefined || sidebarRight.mounted === undefined) return
    const mounted = sidebarRight.mounted
    scope.effect(() => {
      let disposed = false
      let frame: number | undefined
      let attempts = 0
      const cancel = (): void => {
        if (frame === undefined) return
        window.cancelAnimationFrame(frame)
        frame = undefined
      }
      const ensure = (): void => {
        frame = undefined
        if (disposed || !pinnedMapEnabled()) return
        attempts += 1
        try {
          if (sidebarRight.active()?.kind === MAP_KIND && sidebarRight.isExpanded?.() !== false) return
          if (mounted.get() === undefined) return
          sidebarRight.openTab(MAP_KIND)
        } catch {
          // The target Session's store has not been minted yet; retry.
        }
        if (attempts < 90) frame = window.requestAnimationFrame(ensure)
      }
      const schedule = (): void => {
        attempts = 0
        cancel()
        // First frame: the selection commit. Second frame: the new store's
        // adoption, after which openTab lands in the target Session.
        frame = window.requestAnimationFrame(() => {
          frame = window.requestAnimationFrame(ensure)
        })
      }
      const unsubscribe = mounted.subscribe(schedule)
      const onPreference = (): void => { schedule() }
      window.addEventListener(PIN_MAP_EVENT, onPreference)
      window.addEventListener(FLOAT_MODE_EVENT, onPreference)
      window.addEventListener('storage', onPreference)
      schedule()
      return () => {
        disposed = true
        cancel()
        unsubscribe()
        window.removeEventListener(PIN_MAP_EVENT, onPreference)
        window.removeEventListener(FLOAT_MODE_EVENT, onPreference)
        window.removeEventListener('storage', onPreference)
      }
    }, 'session-map: pinned map')
  })
}

/**
 * Client plugin body: inject the stylesheet, build the three bodies over one set
 * of plugin-run switches, and register every seat and tab type.
 * @param ctx - browser root context carrying the slot registry.
 */
export function apply(ctx: Context): void {
  const slots = lookup<SlotsService>(ctx, 'slots')
  if (slots === undefined) return

  // Seed the browser-local fork mirror before the directory paints: the
  // sidebar's branch filter reads it synchronously and never waits for the map
  // to open. A failed read leaves the previous mirror in place.
  void refreshSessionForks()

  // The Git tool window is a global main-panel entry, not conversation chrome:
  // it owns its own workspace picker and sidebar icon.
  installGitWindowPanel(ctx)

  // The one-page Git page for the native right column: Session-bound, follows
  // the Session's workspace, and usable without leaving the conversation.
  installGitRightbarPage(ctx)

  // `btw`: while a Session runs, one composer button forks it at its exact
  // current progress into a read-only Session and switches the view there.
  // The feature owns its own optional dependencies and stylesheet.
  installBtw(ctx)

  // 引用到对话：在右侧栏文件预览的选中文本上浮出「引用到对话」，点击后把
  // 引用块 / 围栏代码插入当前会话输入框。它挂在文档预览的工具栏插槽上，
  // 自己负责样式与选区浮层。
  installQuoteToChat(ctx)

  // The product has no `styles` service outside the dynamic runtime, so the
  // sheet is a string this effect owns: one element, removed with the fiber.
  ctx.effect(() => {
    const element = document.createElement('style')
    element.textContent = CSS
    document.head.appendChild(element)
    return () => { element.remove() }
  }, 'session-views: stylesheet')

  // Toolbar preferences live on the plugin run, not on one mounted View:
  // switching Session unmounts and remounts this View.
  // How much of the map to draw: the Session being read has a tree of its own,
  // and a reader who arrived in one Session usually wants that tree. Asking for
  // every Session is one gesture away, on this same switch.
  const scopeFlag = createFlag(DEFAULT_MAP_SCOPE)
  // Which way the trees grow. A fork reads as a descent, so the canvas opens
  // top-down and keeps the original left-to-right layout on the same switch.
  const directionFlag = createFlag(DEFAULT_MAP_DIRECTION)
  // Long straight runs fold their middle stretch by default; expanding one is a
  // per-run override, and the toolbar switch asks for every turn at once.
  const foldRunsFlag = createFlag(DEFAULT_FOLD_RUNS)
  const branchTreeFlag = createFlag(DEFAULT_BRANCH_TREE)
  const expandedRunsFlag = createFlag(new Set<string>())
  const hideSubagentsFlag = createFlag(true)
  // Archived Sessions stay visible (grey) by default: archiving is a directory
  // grouping action. The toolbar switch is for a reader who wants them gone.
  const hideArchivedFlag = createFlag(false)

  const flags: MapFlags = {
    scope: scopeFlag,
    direction: directionFlag,
    foldRuns: foldRunsFlag,
    branchTree: branchTreeFlag,
    expandedRuns: expandedRunsFlag,
    hideSubagents: hideSubagentsFlag,
    hideArchived: hideArchivedFlag,
  }

  const runtime: SessionMapRuntime = {
    sidebarRight: () => {
      const service = lookup<SidebarRightFace>(ctx, 'sidebarRight')
      if (service === undefined) throw new Error('右侧栏服务 sidebarRight 不可用')
      return service
    },
    openSession: (sessionId) => {
      const uiWorkspace = lookup<UiWorkspaceService>(ctx, 'uiWorkspace')
      if (uiWorkspace !== undefined && typeof uiWorkspace.openSession === 'function') {
        uiWorkspace.openSession(sessionId)
        return
      }
      const sessions = lookup<SessionsService>(ctx, 'sessions')
      if (sessions !== undefined && typeof sessions.open === 'function') sessions.open(sessionId)
    },
    // Only the loaded event windows can add steering inputs to the outline;
    // the canvas reads the current Session and its ancestors, then releases.
    sessions: () => lookup<SessionEventsFace>(ctx, 'sessions'),
    // Archive commands live on the Workspace controller, but the UI wrapper is
    // the safe route: it also clears the main reference when the archived
    // Session is the one currently shown, releasing the host attachment that
    // would otherwise keep the archive plugin's delete button disabled.
    archiveSession: (sessionId) => {
      const uiWorkspace = lookup<UiWorkspaceService>(ctx, 'uiWorkspace')
      if (uiWorkspace !== undefined && typeof uiWorkspace.archiveSession === 'function') {
        return uiWorkspace.archiveSession(sessionId)
      }
      const workspaces = lookup<WorkspaceSessionService>(ctx, 'workspaces')
      if (workspaces === undefined) return Promise.reject(new Error('工作区归档服务不可用'))
      return workspaces.archiveSession(sessionId)
    },
    unarchiveSession: (sessionId) => {
      const uiWorkspace = lookup<UiWorkspaceService>(ctx, 'uiWorkspace')
      if (uiWorkspace !== undefined && typeof uiWorkspace.unarchiveSession === 'function') {
        return uiWorkspace.unarchiveSession(sessionId)
      }
      const workspaces = lookup<WorkspaceSessionService>(ctx, 'workspaces')
      if (workspaces === undefined) return Promise.reject(new Error('工作区归档服务不可用'))
      return workspaces.unarchiveSession(sessionId)
    },
    // Rename through a scoped Session binding: the Host resumes the Session
    // just for the call, matching the Workspace UI's own rename route.
    renameSession: (sessionId, title) => {
      const sessions = lookup<SessionsRenameService>(ctx, 'sessions')
      if (sessions === undefined || typeof sessions.using !== 'function') {
        return Promise.reject(new Error('会话重命名服务不可用'))
      }
      return sessions.using(sessionId, { source: 'sessionMap' }, async reference => {
        const result = await reference.binding.session.rename(title)
        if (!result.ok) throw new Error(result.error?.message ?? '重命名失败')
      })
    },
  }

  const MapLauncher = createMapLauncher(runtime)
  const OverviewTab = createOverviewTab(runtime)
  const SessionMapTab = createMapView(runtime, flags, true)
  // The right-column body remounts on every Session switch. Keep its transform
  // in a per-factory cache so opening a Session no longer re-fits/re-centres it.
  const SidebarMapBody = createMapView(runtime, flags, false, true, true)
  // The floating and full-page seats must not reopen the right-column map when
  // a node jumps to another Session; only the right-column seat does that.
  // The floating seat shares its transform with the detached window, so moving
  // the canvas between the two keeps the reader's zoom and pan.
  const floatingViewCache: { current?: ViewState } = {}
  const FloatingMapBody = createMapView(runtime, flags, false, false, false, floatingViewCache)
  const FloatingMap = createFloatingMap(FloatingMapBody)
  const MainMapBody = createMapView(runtime, flags, false, false)
  const MainMapPanel = createMainMapPanel(MainMapBody)
  const SidebarMapButton = createSidebarMapButton()

  // The optional left-sidebar row selects a real `main` panel, exactly like
  // the shipped "插件" row. `main` is root-scoped too, so the canvas stays
  // mounted while the conversation switches Sessions.
  ctx.effect(() => slots.inject('main', () => slots.register(
    { name: 'main', key: SIDEBAR_MAP_ID },
    MainMapPanel,
  )), 'session-map: main panel')

  ctx.effect(() => slots.inject('sidebar.panellist', () => {
    let dispose: (() => void) | undefined
    const sync = (): void => {
      dispose?.()
      dispose = undefined
      if (!loadSidebarButton()) return
      dispose = slots.register(
        { name: 'sidebar.panellist', id: SIDEBAR_MAP_ID, order: 38, label: '会话图谱' },
        SidebarMapButton,
      )
    }
    sync()
    window.addEventListener(SIDEBAR_BUTTON_EVENT, sync)
    return () => {
      window.removeEventListener(SIDEBAR_BUTTON_EVENT, sync)
      dispose?.()
    }
  }), 'session-map: sidebar button')

  // The layout's `shell.overlay` is a root-scoped list owned by AppFrame, so
  // this entry is mounted once for the page. The canvas inside it keeps its
  // component identity (and therefore its zoom/pan) across Session switches;
  // only the Session list data it reads changes.
  ctx.effect(() => slots.inject('shell.overlay', () => slots.register(
    { name: 'shell.overlay', id: FLOAT_MAP_ID, order: 30 },
    FloatingMap,
  )), 'session-map: floating overlay')

  ctx.effect(() => slots.inject('conversation.session.header.utilities', () => slots.register(
    { name: 'conversation.session.header.utilities', id: 'session-map-launcher', order: 40 },
    MapLauncher,
  )), 'session-map: header launcher')

  // Clone from Git lives in Settings, not the sidebar: a repository is set up
  // once per project, so it earns a settings page rather than a permanent
  // navigation cell. The Host half owns the clone and Workspace registration.
  const GitWorkspaceSettings = createGitWorkspaceSettings(createGitWorkspaceRuntime(ctx))
  ctx.effect(() => slots.inject('settings.section', () => slots.register(
    { name: 'settings.section', id: 'git-workspace', order: 60, label: '从 Git 克隆' },
    GitWorkspaceSettings,
  )), 'git-workspace: settings section')

  // The skills manager is a management surface, not conversation chrome: it
  // lists every discovered skill at both levels, so it belongs beside the other
  // project-scoped Settings pages. Order 30 keeps it next to the agent-preset
  // page, before the repository setup further down.
  const SkillCatalogSettings = createSkillCatalogSettings(createSkillCatalogRuntime(ctx))
  ctx.effect(() => slots.inject('settings.section', () => slots.register(
    { name: 'settings.section', id: 'skills', order: 30, label: '技能' },
    SkillCatalogSettings,
  )), 'skill-catalog: settings section')

  // The map's two behavioural switches are browser preferences, not
  // conversation chrome, so they live in Settings instead of the canvas
  // toolbar. Order 35 keeps the page right after the skills manager.
  ctx.effect(() => slots.inject('settings.section', () => slots.register(
    { name: 'settings.section', id: 'session-map', order: 35, label: '会话图谱' },
    SessionMapSettings,
  )), 'session-map: settings section')

  // Usage statistics read every Session log on this machine, so they are a
  // Settings page rather than conversation chrome. Order 40 places them right
  // after the skills page.
  const UsageStatsSettings = createUsageStatsSettings(createUsageStatsRuntime(ctx))
  ctx.effect(() => slots.inject('settings.section', () => slots.register(
    { name: 'settings.section', id: 'usage-stats', order: 40, label: '用量统计' },
    UsageStatsSettings,
  )), 'usage-stats: settings section')

  // The branch badge reads `.git/HEAD` through the Host's file Remote. That
  // Remote belongs to another package, so it is an optional capability: a
  // composition without it keeps every other seat, and this one simply never
  // appears.
  ctx.inject(['slots', 'remote', 'remote.workspaceFiles'], (scope) => {
    const scopedSlots = lookup<SlotsService>(scope, 'slots')
    const remote = lookup<GitBranchRuntime>(scope, 'remote')
    if (scopedSlots === undefined || remote === undefined) return
    const GitBranchBadge = createGitBranchBadge(remote)
    scope.effect(() => scopedSlots.inject('conversation.input.left', () => scopedSlots.register(
      { name: 'conversation.input.left', id: 'session-map-git-branch', order: 10 },
      GitBranchBadge,
    )), 'session-map: git branch badge')
  })

  // The map's Conversation tab entries are opt-in; see
  // DEFAULT_CONVERSATION_VIEWS.
  if (conversationViewsEnabled()) {
    ctx.effect(() => slots.inject('conversation.view', () => slots.register(
      { name: 'conversation.view', id: 'session-overview', order: 20, label: '概览' },
      OverviewTab,
    )), 'session-overview: conversation view entry')

    ctx.effect(() => slots.inject('conversation.view', () => slots.register(
      { name: 'conversation.view', id: 'session-map', order: 30, label: '会话图谱' },
      SessionMapTab,
    )), 'session-map: conversation view entry')
  }

  // The Session's effective skills tab is registered by default: it is a small
  // read-only view over the typed Remote the product's own `/` skill menu
  // already uses, not part of the map's opt-in group. The Host resolves the
  // Session's working directory and Agent preset, so this tab needs no route of
  // its own, no cold Agent, and no second discovery pass. `remote.skills`
  // belongs to another package, so it stays an optional capability: a
  // composition without it keeps every other seat and simply omits this tab.
  ctx.inject(['slots', 'remote', 'remote.skills'], (scope) => {
    const scopedSlots = lookup<SlotsService>(scope, 'slots')
    if (scopedSlots === undefined) return
    const SessionSkillsTab = createSessionSkillsTab(createSessionSkillRuntime(scope))
    scope.effect(() => scopedSlots.inject('conversation.view', () => scopedSlots.register(
      { name: 'conversation.view', id: 'session-skills', order: 40, label: '技能' },
      SessionSkillsTab,
    )), 'session-skills: conversation view entry')
  })

  // The Session's instruction-file tab is registered by default: it answers
  // "which AGENTS.md chain does this Session actually read, and what is in
  // each layer", and the Host half owns discovery, reads, and writes. The tab
  // talks to the Host's same-origin route, so it needs nothing beyond the slot
  // registry; a composition without that route keeps every other seat and this
  // tab simply reports the route failure.
  const AgentInstructionsTab = createAgentInstructionsTab(createAgentInstructionsRuntime(ctx))
  ctx.effect(() => slots.inject('conversation.view', () => slots.register(
    { name: 'conversation.view', id: 'session-instructions', order: 50, label: '指令' },
    AgentInstructionsTab,
  )), 'session-instructions: conversation view entry')

  // The MCP manager tab is registered by default: it owns profile-scoped
  // dsh-mcp-client rows in cordis.patch.yml through the Host's same-origin
  // route family. A composition without that route keeps every other seat and
  // this tab simply reports the route failure.
  const McpManagerTab = createMcpManagerTab(createMcpManagerRuntime(ctx))
  ctx.effect(() => slots.inject('conversation.view', () => slots.register(
    { name: 'conversation.view', id: 'session-mcp', order: 60, label: 'MCP' },
    McpManagerTab,
  )), 'session-mcp: conversation view entry')

  // Every shipped fork entry point goes through the public client
  // `sessions.fork`, and the Host records no source id of its own. Observe that
  // call so the map can draw exact fork edges; deduction still covers forks
  // this page never saw.
  ctx.inject(['sessions'], (scope) => { installForkRecorder(scope) })

  // The map is the reader's fixed frame while the conversation changes beneath
  // it; the keeper lives at plugin scope so it also follows switches made from
  // the directory, not only the map's own jump action.
  installPinnedMap(ctx)

  // The right column's type registry belongs to another package whose own
  // injections are wider, so its apply can land after this one. Reading the
  // service once at this point would find nothing, drop both tab types, and
  // leave the header button opening a kind nothing registered. Waiting on it
  // here keeps the Conversation seats available in a composition that mounts no
  // right column at all, which a plugin-level inject would not.
  ctx.inject(['slots', 'sidebarRightTabs'], (scope) => {
    const scopedSlots = lookup<SlotsService>(scope, 'slots')
    const sidebarRightTabs = lookup<SidebarRightTabsService>(scope, 'sidebarRightTabs')
    if (scopedSlots === undefined || sidebarRightTabs === undefined) return

    // A page kept open across a host restart still runs the previous incarnation
    // of this plugin, which already holds the same type. Reusing that one is
    // safe: every other cell is re-registered below under a later priority, so
    // the new bodies win. A DIFFERENT type holding the kind is a real wiring
    // conflict and still fails loud. The rule lives in `./sidebar-right` because
    // the Git right-column page follows the same one.
    const claimType = createTypeClaimer(sidebarRightTabs)

    ctx.effect(
      claimType(OVERVIEW_TYPE_ID, OVERVIEW_KIND, () => '会话概览'),
      'session-overview: rightbar tab type',
    )
    ctx.effect(() => scopedSlots.inject('sidebar.right.pane.tab', () => scopedSlots.register(
      { name: 'sidebar.right.pane.tab', key: OVERVIEW_TYPE_ID },
      SidebarOverviewBody,
    )), 'session-overview: rightbar tab body')

    ctx.effect(
      claimType(
        MAP_TYPE_ID,
        MAP_KIND,
        () => '会话图谱',
        () => '会话图谱',
        () => '所有会话的轮次树画布',
      ),
      'session-map: rightbar tab type',
    )
    ctx.effect(() => scopedSlots.inject('sidebar.right.pane.tab', () => scopedSlots.register(
      { name: 'sidebar.right.pane.tab', key: MAP_TYPE_ID },
      SidebarMapBody,
    )), 'session-map: rightbar tab body')
  })
}
