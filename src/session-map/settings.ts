/**
 * Settings → 会话图谱 page: the two browser-local switches that shape how the
 * map and the workspace directory behave.
 *
 * The values live in `./prefs`; this page is only the seat that edits them, so
 * the map canvas, the right-column keeper, and the sidebar filter all observe
 * the same keys and react without a reload.
 *
 * @module dsh-session-map/session-map/settings
 */
import * as React from 'react'
import { useDetachedPopup, useDirectoryPrefs, useFloatMode, usePinMap, useReuseTab, useSidebarButton, useWheelMode } from './prefs'

/** Page-local styles, scoped to `dsmSet` so no other surface inherits them. */
const CSS = `
.dsmSet {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--dsw-alias-label-primary);
}
.dsmSet__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.dsmSet__desc {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.dsmSet__row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
}
.dsmSet__text { min-width: 0; }
.dsmSet__label {
  font-size: 13px;
  font-weight: 600;
}
.dsmSet__hint {
  margin-top: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.dsmSet__switch {
  position: relative;
  flex: 0 0 auto;
  width: 38px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 11px;
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 25%, transparent);
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease;
}
.dsmSet__switch[aria-checked="true"] {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-brand-primary);
}
.dsmSet__switch:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.dsmSet__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  transition: transform .15s ease;
}
.dsmSet__switch[aria-checked="true"] .dsmSet__thumb { transform: translateX(16px); }
.dsmSet__foot { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.dsmSet__trash {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dsmSet__trashHead {
  font-size: 13px;
  font-weight: 600;
}
.dsmSet__trashRow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
}
.dsmSet__trashMeta { min-width: 0; }
.dsmSet__trashTitle {
  font-size: 12px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsmSet__trashTime {
  margin-top: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
}
.dsmSet__restore {
  flex: 0 0 auto;
  padding: 4px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font-size: 12px;
  cursor: pointer;
}
.dsmSet__restore:disabled { opacity: .5; cursor: default; }
.dsmSet__empty { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsmSet__error { color: var(--dsw-alias-label-danger, #e5484d); font-size: 12px; }
@media (prefers-reduced-motion: reduce) {
  .dsmSet__switch, .dsmSet__thumb { transition: none; }
}
`

/**
 * Render one labelled switch row.
 * @param label - row title.
 * @param hint - explanatory copy.
 * @param checked - current value.
 * @param onChange - called with the requested value.
 * @returns the row.
 */
function switchRow(
  label: string,
  hint: string,
  checked: boolean,
  onChange: (next: boolean) => void,
): React.ReactElement {
  return React.createElement(
    'div',
    { className: 'dsmSet__row' },
    React.createElement(
      'div',
      { className: 'dsmSet__text' },
      React.createElement('div', { className: 'dsmSet__label' }, label),
      React.createElement('div', { className: 'dsmSet__hint' }, hint),
    ),
    React.createElement('button', {
      type: 'button',
      role: 'switch',
      className: 'dsmSet__switch',
      'aria-checked': checked,
      'aria-label': label,
      onClick: () => { onChange(!checked) },
    }, React.createElement('span', { className: 'dsmSet__thumb' })),
  )
}

/** One recoverable trash entry, as the Host route lists it. */
interface TrashItem {
  readonly trashId: string
  readonly sessionId: string
  readonly deletedAt: number
}

/** Trash routes shared with the Host delete command. */
const TRASH_LIST_ROUTE = '/plugin-session-map-delete/trash'
const TRASH_RESTORE_ROUTE = '/plugin-session-map-delete/restore'

/**
 * The trash list: every permanently deleted Session can be restored here.
 * @returns the trash block.
 */
function TrashSection(): React.ReactElement {
  const [items, setItems] = React.useState<readonly TrashItem[]>([])
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [note, setNote] = React.useState<string | null>(null)

  const load = React.useCallback((): void => {
    fetch(new URL(TRASH_LIST_ROUTE, document.baseURI), { headers: { accept: 'application/json' } })
      .then(response => (response.ok ? response.json() : null))
      .then((body: unknown) => {
        const list = body !== null && typeof body === 'object'
          ? (body as { readonly items?: unknown }).items
          : undefined
        if (!Array.isArray(list)) return
        const next: TrashItem[] = []
        for (const raw of list) {
          if (raw === null || typeof raw !== 'object') continue
          const item = raw as { readonly trashId?: unknown; readonly sessionId?: unknown; readonly deletedAt?: unknown }
          if (typeof item.trashId !== 'string' || typeof item.sessionId !== 'string') continue
          next.push({ trashId: item.trashId, sessionId: item.sessionId, deletedAt: Number(item.deletedAt) || 0 })
        }
        setItems(next)
      })
      .catch(() => {})
  }, [])

  React.useEffect(() => { load() }, [load])

  const restore = (trashId: string): void => {
    setBusy(trashId)
    setError(null)
    setNote(null)
    fetch(new URL(TRASH_RESTORE_ROUTE, document.baseURI), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ trashId }),
    })
      .then(response => response.json())
      .then((body: unknown) => {
        const ok = body !== null && typeof body === 'object' && (body as { ok?: unknown }).ok === true
        if (!ok) {
          const message = (body as { error?: { message?: unknown } } | null)?.error?.message
          throw new Error(typeof message === 'string' ? message : '恢复失败')
        }
        setItems(current => current.filter(item => item.trashId !== trashId))
        setNote('已恢复，刷新页面后会话回到目录。')
      })
      .catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : String(cause)) })
      .finally(() => { setBusy(null) })
  }

  return React.createElement(
    'div',
    { className: 'dsmSet__trash' },
    React.createElement('div', { className: 'dsmSet__trashHead' }, '回收站'),
    React.createElement(
      'p',
      { className: 'dsmSet__desc' },
      '彻底删除的会话会移到这里，原始对话记录与投影缓存都保留，可随时恢复。',
    ),
    items.length === 0
      ? React.createElement('div', { className: 'dsmSet__empty' }, '回收站是空的。')
      : items.map(item => React.createElement(
        'div',
        { key: item.trashId, className: 'dsmSet__trashRow' },
        React.createElement(
          'div',
          { className: 'dsmSet__trashMeta' },
          React.createElement('div', { className: 'dsmSet__trashTitle' }, '会话 ' + item.sessionId.replace(/^session-/, '').slice(0, 8)),
          React.createElement('div', { className: 'dsmSet__trashTime' }, new Date(item.deletedAt).toLocaleString()),
        ),
        React.createElement('button', {
          type: 'button',
          className: 'dsmSet__restore',
          disabled: busy !== null,
          onClick: () => { restore(item.trashId) },
        }, busy === item.trashId ? '恢复中…' : '恢复'),
      )),
    error !== null ? React.createElement('div', { className: 'dsmSet__error' }, error) : null,
    note !== null ? React.createElement('div', { className: 'dsmSet__empty' }, note) : null,
  )
}

/**
 * Settings section body.
 * @returns the 会话图谱 page.
 */
export function SessionMapSettings(): React.ReactElement {
  const [directoryPrefs, setDirectoryPrefs] = useDirectoryPrefs()
  const [pinned, setPinned] = usePinMap()
  const [floatMode, setFloatMode] = useFloatMode()
  const [sidebarButton, setSidebarButton] = useSidebarButton()
  const [wheelMode, setWheelMode] = useWheelMode()
  const [reuseTab, setReuseTab] = useReuseTab()
  const [detachedPopup, setDetachedPopup] = useDetachedPopup()

  return React.createElement(
    'div',
    { className: 'dsmSet' },
    React.createElement('style', null, CSS),
    React.createElement('h1', { className: 'dsmSet__title' }, '会话图谱'),
    React.createElement(
      'p',
      { className: 'dsmSet__desc' },
      '这些开关作用于悬浮/右侧会话图谱和左侧会话目录，保存在本机浏览器，修改后立即生效。',
    ),
    switchRow(
      '悬浮图谱（跨会话保持视角）',
      '开启后顶部「会话图谱」按钮打开全局悬浮面板：切换或双击跳转会话时面板不重建，缩放、平移和窗口位置都保持；此时「固定图谱」不再干预右侧栏。关闭后恢复原来的右侧栏开关方式。',
      floatMode,
      next => { setFloatMode(next) },
    ),
    switchRow(
      '滚轮直接缩放图谱',
      '开启后鼠标滚轮直接缩放图谱，Shift + 滚轮左右平移；关闭后滚轮上下移动图谱，Ctrl / ⌘ + 滚轮缩放。切换后所有已打开的图谱立即生效，无需刷新。',
      wheelMode === 'zoom',
      next => { setWheelMode(next ? 'zoom' : 'pan') },
    ),
    switchRow(
      '双击在同一标签页打开',
      '开启后在图谱里双击会话节点跳转时，复用当前标签页（标签栏长度不变），不会为跨会话跳转新开一个标签；关闭后每跳到一个新会话就新建标签页。需要安装 dsh-tab-bar 才生效，未安装时按普通方式打开。',
      reuseTab,
      next => { setReuseTab(next) },
    ),
    switchRow(
      '独立窗口使用普通弹窗',
      '默认关闭，使用置顶的画中画窗口（浏览器限制其大小，不能任务栏最小化）。开启后改为普通弹窗：有系统标题栏，可以自己最小化到任务栏、最大化铺满屏幕，但不会被其它窗口置顶；可能被浏览器弹窗拦截，需允许本站弹窗。',
      detachedPopup,
      next => { setDetachedPopup(next) },
    ),
    switchRow(
      '左侧栏显示会话图谱按钮',
      '开启后在左侧栏「插件」等全局面板的同一列表里增加「会话图谱」。点击它像「插件」一样把主区域切换到完整的会话图谱页面；该页面跨会话切换同样保持缩放和平移。',
      sidebarButton,
      next => { setSidebarButton(next) },
    ),
    switchRow(
      '目录只显示主对话',
      '开启后左侧目录只列出每棵会话树的主对话，分支会话默认全部隐藏；置顶会话和搜索时仍会显示，正在查看的分支也不在目录里保留。要让某个分支常驻目录，在图谱里右键它选择「设为主对话」。',
      directoryPrefs.mainOnly,
      next => { setDirectoryPrefs({ ...directoryPrefs, mainOnly: next }) },
    ),
    switchRow(
      '固定图谱',
      '开启后切换会话时，右侧会话图谱保持打开并跟随新会话，只刷新对话区域；关闭后每次切换按各会话自己的右侧栏状态显示。',
      pinned,
      next => { setPinned(next) },
    ),
    React.createElement(TrashSection),
    React.createElement(
      'p',
      { className: 'dsmSet__foot' },
      '目录过滤由 dsh-better-workspace 读取本机偏好执行；该插件升级会覆盖过滤补丁，需要重新打补丁。',
    ),
  )
}
