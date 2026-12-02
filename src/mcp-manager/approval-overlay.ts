/**
 * Global approval card for MCP tool calls.
 *
 * Registered into the shell overlay rather than the composer: the gate asks
 * over a same-origin queue, so the card must appear wherever the Session is,
 * even when the MCP tab is not the active one. It polls the Host's small
 * pending queue and answers with one of the gate's three outcomes.
 *
 * The visual structure follows `docs/approval-panel.html`: a bottom card with
 * the server, the tool, the arguments, and 拒绝 / 允许一次 / 总是放行. 总是放行
 * opens a confirmation step because it writes the tool's permission.
 *
 * @module dsh-session-map/mcp-manager/approval-overlay
 */
import * as React from 'react'
import {
  MCP_MANAGER_ROUTE,
  type McpApprovalDecision,
  type McpPendingApproval,
} from './model'

/** Poll interval while the shell overlay is mounted. */
const POLL_MS = 800

/** Same-origin URL for one manager route. */
function routeUrl(path: string): string {
  const base = typeof document === 'undefined' ? undefined : document.baseURI
  return base === undefined ? path : new URL(path, base).toString()
}

/** One `{ ok, error }` body or undefined. */
function errorMessageOf(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const error = (body as { error?: unknown }).error
  if (typeof error !== 'object' || error === null) return undefined
  const message = (error as { message?: unknown }).message
  return typeof message === 'string' ? message : undefined
}

/** Poll the Host for pending approvals. */
function usePendingApprovals(): readonly McpPendingApproval[] {
  const [pending, setPending] = React.useState<readonly McpPendingApproval[]>([])
  React.useEffect(() => {
    let stopped = false
    let inFlight = false
    const load = async (): Promise<void> => {
      if (stopped || inFlight) return
      inFlight = true
      try {
        const response = await fetch(routeUrl(`${MCP_MANAGER_ROUTE}/approvals`), {
          cache: 'no-store',
        })
        if (!response.ok) return
        const body = await response.json() as { ok?: unknown; approvals?: unknown }
        if (stopped || body.ok !== true || !Array.isArray(body.approvals)) return
        setPending(body.approvals as McpPendingApproval[])
      } catch {
        // A transient route failure leaves the last list in place; the next
        // tick retries. Approvals are Host-side, so nothing is lost here.
      } finally {
        inFlight = false
      }
    }
    void load()
    const timer = setInterval(() => { void load() }, POLL_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])
  return pending
}

/** Uppercase first character for the server avatar. */
function initial(name: string): string {
  return name.slice(0, 1).toUpperCase() || 'M'
}

/** One key/value row inside the argument block. */
function fieldRow(field: { readonly key: string; readonly value: string }, index: number): React.ReactElement {
  return React.createElement(
    'div',
    { key: `field-${String(index)}`, className: 'mcp-appr-field' },
    React.createElement('span', { className: 'mcp-appr-fieldKey' }, field.key),
    React.createElement('span', { className: 'mcp-appr-fieldValue' }, field.value),
  )
}

/** The approval card. */
export function McpApprovalOverlay(): React.ReactElement | null {
  const pending = usePendingApprovals()
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [failure, setFailure] = React.useState<string | null>(null)
  const current = pending[0]
  const cardRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    setConfirming(false)
    setFailure(null)
  }, [current?.id])

  // Move focus into the dialog so Escape works and the reader lands on the
  // decision instead of the page behind it.
  React.useEffect(() => {
    if (current !== undefined) cardRef.current?.focus()
  }, [current?.id, confirming])

  if (current === undefined) return null

  const answer = async (decision: McpApprovalDecision): Promise<void> => {
    if (busy) return
    setBusy(true)
    setFailure(null)
    try {
      const response = await fetch(routeUrl(`${MCP_MANAGER_ROUTE}/approvals/answer`), {
        method: 'POST',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: current.id, decision }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => undefined)
        throw new Error(errorMessageOf(body) ?? `审批失败（HTTP ${String(response.status)}）`)
      }
      setConfirming(false)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape' || busy) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    event.stopPropagation()
    if (confirming) setConfirming(false)
    else void answer('deny')
  }

  const head = React.createElement(
    'div',
    { className: 'mcp-appr-head' },
    React.createElement('span', { className: 'mcp-appr-dot', 'aria-hidden': true }),
    React.createElement('span', { className: 'mcp-appr-headLabel' }, confirming ? '确认权限变更' : '等待审批'),
    React.createElement('span', { className: 'mcp-appr-sep', 'aria-hidden': true }),
    React.createElement('span', { className: 'mcp-appr-headKind' }, confirming ? '总是放行 · MCP 工具' : 'MCP 工具'),
    React.createElement('span', { className: 'mcp-appr-spacer' }),
    React.createElement(
      'span',
      { className: 'mcp-appr-count' },
      `${String(1)} / ${String(pending.length)}`,
    ),
  )

  if (confirming) {
    return React.createElement(
      'div',
      { className: 'mcp-appr', role: 'presentation' },
      React.createElement('div', { className: 'mcp-appr-scrim', 'aria-hidden': true }),
      React.createElement(
        'div',
        {
          className: 'mcp-appr-card',
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': 'mcp-appr-title',
          tabIndex: -1,
          ref: cardRef,
          onKeyDown,
        },
        head,
        React.createElement(
          'div',
          { className: 'mcp-appr-body' },
          React.createElement('h2', { id: 'mcp-appr-title', className: 'mcp-appr-title' }, `总是放行 ${current.tool}？`),
          React.createElement(
            'p',
            { className: 'mcp-appr-desc' },
            `这次调用会立即执行，同时把 ${current.server} 上这个工具的权限从「问我」改成「放行」；以后不再弹窗，其他工具不受影响。`,
          ),
          React.createElement(
            'div',
            { className: 'mcp-appr-rule' },
            React.createElement('div', { className: 'mcp-appr-ruleHead' }, '将写入的规则'),
            fieldRow({ key: '服务器', value: current.server }, 0),
            fieldRow({ key: '工具', value: current.tool }, 1),
            React.createElement(
              'div',
              { className: 'mcp-appr-field' },
              React.createElement('span', { className: 'mcp-appr-fieldKey' }, '权限'),
              React.createElement('span', { className: 'mcp-appr-fieldValue mcp-appr-fieldValue--ok' }, '问我 → 放行'),
            ),
            fieldRow({ key: '写入', value: 'mcp-tool-policy.json' }, 2),
            fieldRow({ key: '生效', value: '下一次调用直接执行' }, 3),
          ),
          React.createElement(
            'div',
            { className: 'mcp-appr-note' },
            '这是持久化设置：重启 DSH 后仍然生效。随时可以在 MCP 页把这一项改回「问我」或「禁止」。',
          ),
          failure === null ? null : React.createElement('div', { className: 'mcp-appr-error', role: 'alert' }, failure),
        ),
        React.createElement(
          'div',
          { className: 'mcp-appr-actions' },
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'mcp-appr-btn',
              disabled: busy,
              onClick: () => { setConfirming(false) },
            },
            '取消',
          ),
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'mcp-appr-btn mcp-appr-btn--primary',
              disabled: busy,
              onClick: () => { void answer('always') },
            },
            busy ? '写入中…' : '确认并总是放行',
          ),
        ),
      ),
    )
  }

  return React.createElement(
    'div',
    { className: 'mcp-appr', role: 'presentation' },
    React.createElement('div', { className: 'mcp-appr-scrim', 'aria-hidden': true }),
    React.createElement(
      'div',
      {
        className: 'mcp-appr-card',
        role: 'dialog',
        'aria-modal': true,
        'aria-labelledby': 'mcp-appr-title',
        tabIndex: -1,
        ref: cardRef,
        onKeyDown,
      },
      head,
      React.createElement(
        'div',
        { className: 'mcp-appr-body' },
        React.createElement(
          'div',
          { className: 'mcp-appr-subject' },
          React.createElement('span', { className: 'mcp-appr-avatar', 'aria-hidden': true }, initial(current.server)),
          React.createElement(
            'div',
            { className: 'mcp-appr-subjectText' },
            React.createElement('div', { className: 'mcp-appr-serverRow' }, current.server),
            React.createElement('div', { className: 'mcp-appr-namespace' }, current.toolName),
          ),
          React.createElement('span', { className: 'mcp-appr-chip mcp-appr-chip--warn' }, '工具权限 · 问我'),
        ),
        React.createElement('h2', { id: 'mcp-appr-title', className: 'mcp-appr-title' }, `允许执行 ${current.tool}？`),
        React.createElement(
          'p',
          { className: 'mcp-appr-desc' },
          '该工具被设为「问我」。批准只影响这一次调用；选择「总是放行」会把该工具权限改成「放行」，以后不再询问。',
        ),
        current.fields.length === 0
          ? React.createElement('pre', { className: 'mcp-appr-raw' }, current.raw)
          : React.createElement(
            'div',
            { className: 'mcp-appr-params' },
            React.createElement(
              'div',
              { className: 'mcp-appr-paramsHead' },
              React.createElement('span', null, '请求参数'),
              React.createElement('span', { className: 'mcp-appr-paramsHint' }, '由模型生成，执行前请核对'),
            ),
            ...current.fields.map(fieldRow),
            React.createElement(
              'details',
              { className: 'mcp-appr-details' },
              React.createElement('summary', null, '完整参数'),
              React.createElement('pre', { className: 'mcp-appr-raw' }, current.raw),
            ),
          ),
        React.createElement(
          'div',
          { className: 'mcp-appr-source' },
          React.createElement('span', null, '来源'),
          React.createElement('span', { className: 'mcp-appr-sourceValue' }, `MCP 服务器 ${current.server}`),
          React.createElement('span', { className: 'mcp-appr-sep', 'aria-hidden': true }),
          React.createElement('span', { className: 'mcp-appr-sourceRule' }, '工具权限：问我'),
        ),
        failure === null ? null : React.createElement('div', { className: 'mcp-appr-error', role: 'alert' }, failure),
      ),
      React.createElement(
        'div',
        { className: 'mcp-appr-actions' },
        React.createElement(
          'div',
          { className: 'mcp-appr-alwaysNote' },
          '「总是放行」会写入本机工具权限，可随时改回',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'mcp-appr-btn mcp-appr-btn--danger',
            disabled: busy,
            onClick: () => { void answer('deny') },
          },
          '拒绝',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'mcp-appr-btn',
            disabled: busy,
            onClick: () => { void answer('allow') },
          },
          '允许一次',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'mcp-appr-btn mcp-appr-btn--primary',
            disabled: busy,
            onClick: () => { setConfirming(true) },
          },
          '总是放行',
        ),
      ),
    ),
  )
}

/** Styles for the overlay; theme tokens keep both themes readable. */
export const MCP_APPROVAL_CSS = `
.mcp-appr { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: flex-end; justify-content: center; padding: 24px; font-family: var(--dsw-font-family-base, system-ui, sans-serif); }
.mcp-appr-scrim { position: absolute; inset: 0; background: #05070bb3; backdrop-filter: blur(3px); }
.mcp-appr-card { position: relative; display: flex; flex-direction: column; width: min(820px, 100%); max-height: min(86vh, 820px); overflow: hidden; border: 1px solid var(--dsw-alias-border-l2, #2c333f); border-radius: 16px; background: var(--dsw-alias-bg-layer-1, #151920); color: var(--dsw-alias-label-primary, #e8ecf3); box-shadow: 0 24px 64px #00000080; }
.mcp-appr-head { display: flex; align-items: center; gap: 10px; flex: none; height: 48px; padding: 0 20px; background: var(--dsw-alias-bg-layer-2, #1a2029); border-bottom: 1px solid var(--dsw-alias-border-l2, #2a313d); }
.mcp-appr-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary, #f0b35b); }
.mcp-appr-headLabel { font-size: 12px; font-weight: 600; color: var(--dsw-alias-state-warn-primary, #f0b35b); }
.mcp-appr-sep { width: 1px; height: 12px; background: var(--dsw-alias-border-l2, #333b48); }
.mcp-appr-headKind, .mcp-appr-count { font-size: 12px; color: var(--dsw-alias-label-secondary, #8d97a6); }
.mcp-appr-count { margin-left: auto; font-size: 11px; }
.mcp-appr-spacer { flex: 1 1 0%; }
.mcp-appr-body { display: flex; flex-direction: column; gap: 14px; padding: 20px; overflow: auto; }
.mcp-appr-subject { display: flex; align-items: center; gap: 12px; }
.mcp-appr-avatar { display: flex; align-items: center; justify-content: center; width: 42px; height: 42px; border-radius: 12px; background: #22324a; color: #8ab4ff; font-size: 16px; font-weight: 700; flex: none; }
.mcp-appr-subjectText { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.mcp-appr-serverRow { font-size: 15px; font-weight: 700; }
.mcp-appr-namespace { font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 11px; color: var(--dsw-alias-label-tertiary, #7f8a9b); overflow-wrap: anywhere; }
.mcp-appr-chip { margin-left: auto; padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.mcp-appr-chip--warn { background: #2a2114; border: 1px solid #4a3a1c; color: var(--dsw-alias-state-warn-primary, #f0b35b); }
.mcp-appr-title { margin: 0; font-size: 20px; font-weight: 700; line-height: 1.35; }
.mcp-appr-desc { margin: 0; font-size: 13px; line-height: 1.55; color: var(--dsw-alias-label-secondary, #a7b0bf); }
.mcp-appr-params, .mcp-appr-rule { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l2, #262d38); border-radius: 12px; background: #0f1319; }
.mcp-appr-paramsHead, .mcp-appr-ruleHead { display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary, #9aa4b2); }
.mcp-appr-paramsHint { font-size: 10px; font-weight: 400; color: var(--dsw-alias-label-tertiary, #8f9aa9); }
.mcp-appr-field { display: flex; align-items: baseline; gap: 14px; }
.mcp-appr-fieldKey { width: 86px; flex: none; font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 11px; color: var(--dsw-alias-label-tertiary, #7f8a9b); }
.mcp-appr-fieldValue { font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 12px; color: var(--dsw-alias-label-primary, #e8ecf3); overflow-wrap: anywhere; }
.mcp-appr-fieldValue--ok { color: var(--dsw-alias-state-success-primary, #5ad19a); }
.mcp-appr-details { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary, #8f9aa9); }
.mcp-appr-details summary { cursor: pointer; }
.mcp-appr-raw { margin: 0; padding: 10px 12px; border-radius: 8px; background: #0a0d12; color: var(--dsw-alias-label-secondary, #c8d0dc); font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 11px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; max-height: 220px; overflow: auto; }
.mcp-appr-note { padding: 11px 12px; border: 1px solid #4a3a1c; border-radius: 10px; background: #2a2114; color: #cbb07a; font-size: 11.5px; line-height: 1.55; }
.mcp-appr-source { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary, #8f9aa9); }
.mcp-appr-sourceValue { font-size: 12px; color: var(--dsw-alias-label-secondary, #b9c2cf); }
.mcp-appr-sourceRule { font-size: 12px; color: var(--dsw-alias-state-warn-primary, #f0b35b); }
.mcp-appr-error { padding: 9px 11px; border: 1px solid #5a3034; border-radius: 9px; background: #2a1618; color: var(--dsw-alias-state-error-primary, #f2777a); font-size: 12px; }
.mcp-appr-actions { display: flex; align-items: center; gap: 10px; flex: none; padding: 14px 20px; background: #12161d; border-top: 1px solid var(--dsw-alias-border-l2, #262d38); }
.mcp-appr-alwaysNote { flex: 1 1 0%; font-size: 11px; color: var(--dsw-alias-label-tertiary, #78828f); }
.mcp-appr-btn { height: 36px; padding: 0 16px; border: 1px solid var(--dsw-alias-border-l2, #3a424f); border-radius: 9px; background: #1b212b; color: var(--dsw-alias-label-primary, #e8ecf3); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.mcp-appr-btn:hover:not(:disabled) { border-color: var(--dsw-alias-label-secondary, #8d97a6); }
.mcp-appr-btn:disabled { opacity: 0.55; cursor: default; }
.mcp-appr-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #6ea8fe); outline-offset: 1px; }
.mcp-appr-btn--danger { color: var(--dsw-alias-state-error-primary, #f2777a); border-color: #4a2f35; }
.mcp-appr-btn--primary { background: var(--dsw-alias-brand-primary, #6ea8fe); border-color: var(--dsw-alias-brand-primary, #6ea8fe); color: var(--dsw-alias-bg-base, #0b0d12); font-weight: 700; }
@media (max-width: 720px) {
  .mcp-appr { padding: 12px; }
  .mcp-appr-card { max-height: 90vh; }
  .mcp-appr-actions { flex-wrap: wrap; }
  .mcp-appr-alwaysNote { flex-basis: 100%; order: 3; }
}
`
