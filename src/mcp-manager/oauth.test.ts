/**
 * Tests for the OAuth helpers that do not need a real authorization server.
 *
 * @module dsh-session-map/mcp-manager/oauth.test
 */
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { refreshTokens, saveStore, type OAuthMetadata } from './oauth'

const METADATA: OAuthMetadata = { token_endpoint: 'https://as.example.com/token' }

/** One fetch implementation answering with a token document. */
function tokenFetch(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch
}

describe('refreshTokens', () => {
  it('posts grant_type=refresh_token with the resource indicator', async () => {
    const fetchImpl = tokenFetch({
      access_token: 'new-token',
      token_type: 'Bearer',
      refresh_token: 'rotated',
      expires_in: 120,
    })

    const tokens = await refreshTokens(
      METADATA,
      'client-1',
      'refresh-1',
      'https://mcp.example.com',
      fetchImpl,
    )
    expect(tokens.access_token).toBe('new-token')
    expect(tokens.refresh_token).toBe('rotated')

    const call = (fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]
    expect(call?.[0]).toBe('https://as.example.com/token')
    const body = String((call?.[1] as RequestInit).body)
    expect(body).toContain('grant_type=refresh_token')
    expect(body).toContain('refresh_token=refresh-1')
    expect(body).toContain('client_id=client-1')
    expect(body).toContain('resource=https%3A%2F%2Fmcp.example.com')
  })

  it('rejects a response without an access token', async () => {
    await expect(refreshTokens(METADATA, 'c', 'r', undefined, tokenFetch({})))
      .rejects.toThrow('access_token')
  })

  it('rejects a non-2xx response', async () => {
    await expect(refreshTokens(METADATA, 'c', 'r', undefined, tokenFetch({}, 400)))
      .rejects.toThrow('刷新令牌失败')
  })
})

describe('saveStore', () => {
  it('writes the token store with owner-only permissions', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-oauth-'))
    try {
      const file = join(dir, 'mcp-oauth.json')
      await saveStore(file, { version: 1, servers: {}, clients: {} })
      if (process.platform !== 'win32') {
        expect((await stat(file)).mode & 0o777).toBe(0o600)
      }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
