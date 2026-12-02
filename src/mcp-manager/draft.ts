/**
 * Pure form / display helpers for the MCP manager tab.
 *
 * These are the functions a table cannot lie about: how a server becomes a
 * draft, how a draft becomes a payload, and how the list filters. Kept out of
 * the renderer so they can be tested without a DOM.
 *
 * @module dsh-session-map/mcp-manager/draft
 */
import {
  MCP_CLIENT_PACKAGE,
  MCP_DEFAULT_TIMEOUT_MS,
  MCP_ROW_ID_PREFIX,
  normalizeServerInput,
  type McpServerInput,
  type McpServerState,
  type McpServerView,
  type McpTransport,
} from './model'
import { COPY } from './copy'

/** List filter chips shared with the list page. */
export type FilterKind = 'all' | 'online' | 'auth' | 'off'

/** Format one ISO timestamp as local wall-clock time. */
export function formatClock(iso: string | null): string | null {
  if (iso === null) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleTimeString('zh-CN', { hour12: false })
}

/** Human label for a connection state. */
export function stateLabel(state: McpServerState): string {
  switch (state) {
    case 'online': return COPY.stateOnline
    case 'auth': return COPY.stateAuth
    case 'idle': return COPY.stateIdle
    case 'down': return COPY.stateDown
    case 'off': return COPY.stateOff
  }
}

/** One-line meta under a list row. */
export function serverMeta(server: McpServerView): string {
  const endpoint = server.transport === 'http'
    ? server.url
    : [server.command, ...server.args].filter(Boolean).join(' ')
  const parts = [endpoint]
  if (server.state === 'online' && server.tools > 0) parts.push(`工具 ${server.tools}`)
  if (server.message !== '') parts.push(server.message)
  else parts.push(stateLabel(server.state))
  return parts.filter(Boolean).join(' · ')
}

/** Format KEY=VALUE map for display / form seed. */
export function mapToLines(map: Readonly<Record<string, string>>): string {
  return Object.entries(map).map(([key, value]) => `${key}=${value}`).join('\n')
}

/** Parse KEY=VALUE lines into a string map. */
export function linesToMap(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line === '') continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    if (key === '') continue
    out[key] = line.slice(eq + 1)
  }
  return out
}

/** Seed a form draft from an existing server or empty defaults. */
export function draftFromServer(server: McpServerView | null): FormDraft {
  if (server === null) {
    return {
      id: undefined,
      name: '',
      transport: 'stdio',
      enabled: true,
      command: '',
      argsText: '',
      envText: '',
      cwd: '',
      url: '',
      headersText: '',
      timeoutMs: String(MCP_DEFAULT_TIMEOUT_MS),
      reconnectEnabled: true,
    }
  }
  return {
    id: server.id,
    name: server.name,
    transport: server.transport,
    enabled: server.enabled,
    command: server.command,
    argsText: server.args.join('\n'),
    envText: mapToLines(server.env),
    cwd: server.cwd,
    url: server.url,
    headersText: mapToLines(server.headers),
    timeoutMs: String(server.timeoutMs),
    reconnectEnabled: server.reconnectEnabled,
  }
}

/** Controlled form draft. */
export interface FormDraft {
  readonly id: string | undefined
  readonly name: string
  readonly transport: McpTransport
  readonly enabled: boolean
  readonly command: string
  readonly argsText: string
  readonly envText: string
  readonly cwd: string
  readonly url: string
  readonly headersText: string
  readonly timeoutMs: string
  readonly reconnectEnabled: boolean
}

/** Build a normalize-ready payload from the draft. */
export function inputFromDraft(draft: FormDraft): McpServerInput {
  const timeoutRaw = Number(draft.timeoutMs)
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? Math.round(timeoutRaw) : undefined
  if (draft.transport === 'http') {
    return normalizeServerInput({
      ...(draft.id !== undefined ? { id: draft.id } : {}),
      name: draft.name,
      transport: 'http',
      enabled: draft.enabled,
      url: draft.url,
      headers: linesToMap(draft.headersText),
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      reconnectEnabled: draft.reconnectEnabled,
    })
  }
  return normalizeServerInput({
    ...(draft.id !== undefined ? { id: draft.id } : {}),
    name: draft.name,
    transport: 'stdio',
    enabled: draft.enabled,
    command: draft.command,
    args: draft.argsText.split('\n').map(line => line.trim()).filter(line => line.length > 0),
    env: linesToMap(draft.envText),
    cwd: draft.cwd,
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
    reconnectEnabled: draft.reconnectEnabled,
  })
}

/** YAML-ish preview fragment for the form side panel. */
export function previewYaml(draft: FormDraft): string {
  const id = draft.id ?? `${MCP_ROW_ID_PREFIX}${draft.name || '…'}`
  const lines = [
    `- id: ${id}`,
    `  name: '${MCP_CLIENT_PACKAGE}'`,
  ]
  if (!draft.enabled) lines.push('  disabled: true')
  lines.push('  config:')
  lines.push(`    serverName: ${draft.name || '…'}`)
  if (draft.transport === 'http') {
    lines.push('    transport: streamable-http')
    lines.push(`    url: ${draft.url || '…'}`)
  } else {
    lines.push('    transport: stdio')
    lines.push(`    command: ${draft.command || '…'}`)
    const args = draft.argsText.split('\n').map(line => line.trim()).filter(Boolean)
    if (args.length > 0) {
      lines.push('    args:')
      for (const arg of args.slice(0, 4)) lines.push(`      - ${arg}`)
      if (args.length > 4) lines.push(`      # … +${args.length - 4}`)
    }
  }
  return lines.join('\n')
}

/** Whether a server matches the search box. */
export function matchesSearch(server: McpServerView, query: string): boolean {
  if (query === '') return true
  const hay = [
    server.name,
    server.command,
    server.url,
    ...server.args,
    server.message,
  ].join(' ').toLowerCase()
  return hay.includes(query.toLowerCase())
}

/** Whether a server matches a filter chip. */
export function matchesFilter(server: McpServerView, filter: FilterKind): boolean {
  switch (filter) {
    case 'all': return true
    case 'online': return server.state === 'online'
    case 'auth': return server.state === 'auth' || server.oauth
    case 'off': return !server.enabled || server.state === 'off'
  }
}

/** Count servers for one filter chip. */
export function filterCount(servers: readonly McpServerView[], filter: FilterKind): number {
  return servers.filter(server => matchesFilter(server, filter)).length
}

