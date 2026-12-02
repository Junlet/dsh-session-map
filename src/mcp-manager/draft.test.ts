/**
 * Pure tests for the MCP tab's form and list helpers.
 *
 * @module dsh-session-map/mcp-manager/draft.test
 */
import { describe, expect, it } from 'vitest'
import {
  MCP_SECRET_MASK,
  type McpServerView,
} from './model'
import {
  draftFromServer,
  filterCount,
  inputFromDraft,
  linesToMap,
  mapToLines,
  matchesFilter,
  matchesSearch,
  previewYaml,
  serverMeta,
} from './draft'

/** One HTTP server as the list/detail renders it, with a masked header. */
function httpView(overrides: Partial<McpServerView> = {}): McpServerView {
  return {
    id: 'mcp-session-map-docs',
    name: 'docs',
    transport: 'http',
    enabled: true,
    state: 'online',
    message: '',
    tools: 3,
    live: true,
    oauth: false,
    oauthRefreshable: false,
    expressionCount: 0,
    command: '',
    args: [],
    env: {},
    cwd: '',
    url: 'https://mcp.example.com/docs',
    headers: { Authorization: MCP_SECRET_MASK, Accept: 'application/json' },
    timeoutMs: 60_000,
    reconnectEnabled: true,
    ...overrides,
  }
}

describe('mapToLines / linesToMap', () => {
  it('round-trips KEY=VALUE lines', () => {
    const map = { A: '1', B: 'two=2' }
    expect(linesToMap(mapToLines(map))).toEqual(map)
  })

  it('keeps an empty value, which the Host reads as deletion', () => {
    expect(linesToMap('TOKEN=\n')).toEqual({ TOKEN: '' })
  })

  it('ignores lines without a key', () => {
    expect(linesToMap('broken\n=no-key\nOK=1')).toEqual({ OK: '1' })
  })
})

describe('draftFromServer / inputFromDraft', () => {
  it('carries a masked header back as the mask, never as a guessed value', () => {
    const view = httpView()
    const draft = draftFromServer(view)
    expect(draft.headersText).toContain(`Authorization=${MCP_SECRET_MASK}`)
    const input = inputFromDraft(draft)
    expect(input.headers?.Authorization).toBe(MCP_SECRET_MASK)
    expect(input.headers?.Accept).toBe('application/json')
  })

  it('builds an empty draft with the product defaults', () => {
    const draft = draftFromServer(null)
    expect(draft.transport).toBe('stdio')
    expect(draft.enabled).toBe(true)
    expect(draft.timeoutMs).toBe('60000')
    expect(draft.headersText).toBe('')
  })

  it('splits args on newlines and drops blank lines', () => {
    const draft = { ...draftFromServer(null), name: 'fs', command: 'npx', argsText: '-y\n\npkg\n' }
    const input = inputFromDraft(draft)
    expect(input.args).toEqual(['-y', 'pkg'])
  })
})

describe('previewYaml', () => {
  it('previews the row id and config shape', () => {
    const text = previewYaml(draftFromServer(httpView()))
    expect(text).toContain('- id: mcp-session-map-docs')
    expect(text).toContain("name: '@deepseek-ai/dsh-mcp-client'")
    expect(text).toContain('transport: streamable-http')
  })
})

describe('list helpers', () => {
  it('matches search across name, endpoint and args', () => {
    const view = httpView()
    expect(matchesSearch(view, 'docs')).toBe(true)
    expect(matchesSearch(view, 'example.com')).toBe(true)
    expect(matchesSearch(view, 'missing')).toBe(false)
  })

  it('counts filters by connection state', () => {
    const servers = [
      httpView(),
      httpView({ name: 'auth', state: 'auth', oauth: true }),
      httpView({ name: 'off', enabled: false, state: 'off' }),
    ]
    expect(filterCount(servers, 'all')).toBe(3)
    expect(filterCount(servers, 'online')).toBe(1)
    expect(filterCount(servers, 'auth')).toBe(1)
    expect(filterCount(servers, 'off')).toBe(1)
    expect(matchesFilter(servers[2]!, 'off')).toBe(true)
  })

  it('shows a reachable-but-empty message instead of the state word', () => {
    expect(serverMeta(httpView({ tools: 0, message: '已连上，未暴露工具' })))
      .toContain('已连上，未暴露工具')
    expect(serverMeta(httpView({ tools: 0, message: '' }))).toContain('已连接')
  })
})
