/**
 * Tests for the Host-side approval queue.
 *
 * @module dsh-session-map/mcp-manager/approval-broker.test
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MCP_APPROVAL_TIMEOUT_MS,
  answerPendingApproval,
  clearPendingApprovals,
  listPendingApprovals,
  requestToolApproval,
} from './approval-broker'

afterEach(() => {
  clearPendingApprovals()
  vi.useRealTimers()
})

describe('requestToolApproval', () => {
  it('publishes one request and resolves with the browser answer', async () => {
    const decision = requestToolApproval({
      sessionId: 'session-1',
      server: 'dbx',
      tool: 'dbx_execute_query',
      toolName: 'mcp__dbx__dbx_execute_query',
      arguments: { connection: 'prod', sql: 'SELECT 1' },
    })

    const [pending] = listPendingApprovals('session-1')
    expect(pending?.server).toBe('dbx')
    expect(pending?.fields).toEqual([
      { key: 'connection', value: 'prod' },
      { key: 'sql', value: 'SELECT 1' },
    ])
    expect(listPendingApprovals('other-session')).toEqual([])

    expect(answerPendingApproval(pending!.id, 'allow')).toBe(true)
    await expect(decision).resolves.toBe('allow')
    expect(listPendingApprovals()).toEqual([])
  })

  it('denies a call that is aborted while the card is open', async () => {
    const controller = new AbortController()
    const decision = requestToolApproval({
      sessionId: 'session-1',
      server: 'srv',
      tool: 'tool',
      toolName: 'mcp__srv__tool',
      arguments: {},
      signal: controller.signal,
    })
    expect(listPendingApprovals()).toHaveLength(1)
    controller.abort()
    await expect(decision).resolves.toBe('deny')
    expect(listPendingApprovals()).toEqual([])
  })

  it('denies after the timeout', async () => {
    vi.useFakeTimers()
    const decision = requestToolApproval({
      sessionId: 'session-1',
      server: 'srv',
      tool: 'tool',
      toolName: 'mcp__srv__tool',
      arguments: {},
    })
    vi.advanceTimersByTime(MCP_APPROVAL_TIMEOUT_MS + 1)
    await expect(decision).resolves.toBe('deny')
    expect(listPendingApprovals()).toEqual([])
  })

  it('fails closed without a session id', async () => {
    await expect(requestToolApproval({
      sessionId: undefined,
      server: 'srv',
      tool: 'tool',
      toolName: 'mcp__srv__tool',
      arguments: {},
    })).resolves.toBe('deny')
    expect(listPendingApprovals()).toEqual([])
  })

  it('ignores an answer for a request that already ended', () => {
    expect(answerPendingApproval('missing', 'allow')).toBe(false)
  })
})
