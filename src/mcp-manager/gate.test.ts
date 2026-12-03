import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { installMcpToolGate, mcpGateHealth, reloadGatePolicy } from './gate'
import { answerPendingApproval, clearPendingApprovals, listPendingApprovals } from './approval-broker'
import { readPolicy } from './policy'
import { writePolicy } from './policy'

/**
 * Minimal stand-ins for the pieces the gate touches.
 *
 * The one behaviour that matters here is the reason this test exists: a real
 * `tools.restrict()` emits `tools/change` SYNCHRONOUSLY, from inside the call.
 * A gate that reacts by restricting again re-enters itself forever, which is
 * what froze the Host.
 */
function harness(
  toolNames: readonly string[],
  api: 'getAll' | 'definitions' | 'none' = 'getAll',
) {
  const listeners = new Map<string, Array<(...args: unknown[]) => unknown>>()
  const calls: string[][] = []

  const emit = (name: string, ...args: unknown[]): void => {
    for (const listener of listeners.get(name) ?? []) listener(...args)
  }
  const on = (name: string, listener: (...args: unknown[]) => unknown): (() => void) => {
    const list = listeners.get(name) ?? []
    list.push(listener)
    listeners.set(name, list)
    return () => undefined
  }

  let failReads = false
  let disposals = 0
  const read = (): { readonly name: string }[] => {
    if (failReads) throw new Error('registry unavailable')
    return toolNames.map(name => ({ name }))
  }
  const service = {
    ...(api === 'getAll' ? { getAll: read } : api === 'definitions' ? { definitions: read } : {}),
    restrict: (filter: { readonly deny?: readonly string[] }) => {
      calls.push([...(filter.deny ?? [])])
      // The real registry notifies from inside the restriction swap.
      emit('tools/change')
      return (): void => {
        disposals += 1
        emit('tools/change')
      }
    },
    guard: () => (): void => undefined,
  }

  const agent = { ctx: { get: (name: string) => (name === 'tools' ? service : undefined) } }
  const agents = { list: () => [agent] }
  const scope = {
    get: (name: string) => (name === 'tools' ? service : name === 'agents' ? agents : undefined),
    on,
    inject: (_deps: readonly string[], callback: (inner: unknown) => void) => { callback(scope) },
    effect: (callback: () => unknown) => { callback() },
  }
  const call = async (name: string, ...args: unknown[]): Promise<unknown[]> => {
    const results: unknown[] = []
    for (const listener of listeners.get(name) ?? []) results.push(await listener(...args))
    return results
  }

  return {
    calls,
    scope,
    emit,
    call,
    failReads: (value: boolean) => { failReads = value },
    disposals: () => disposals,
  }
}

afterEach(() => {
  clearPendingApprovals()
})

describe('custom approval takeover', () => {
  it('holds an ask until the card answers, and rejects with deny', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { b: 'ask' } } },
      })
      await reloadGatePolicy(dir)

      const h = harness(['mcp__srv__b'])
      installMcpToolGate(h.scope as unknown as Context, dir)
      const next = vi.fn(async () => ({ kind: 'allow' }))
      const append = vi.fn()
      const inject = vi.fn()
      const running = h.call(
        'tools/pre-execute',
        {
          name: 'mcp__srv__b',
          arguments: { command: 'lsof -i :3080' },
          agent: { id: 'sess-gate', session: { append }, inject },
          signal: new AbortController().signal,
        },
        next,
      )

      await vi.waitFor(() => {
        expect(listPendingApprovals('sess-gate')).toHaveLength(1)
      })
      const [pending] = listPendingApprovals('sess-gate')
      expect(pending?.tool).toBe('b')
      expect(pending?.fields).toEqual([{ key: 'command', value: 'lsof -i :3080' }])

      answerPendingApproval(pending!.id, 'deny')
      const result = (await running)[0] as {
        kind: string
        reason?: string
        info?: { readonly name?: string; readonly code?: string }
      }
      expect(result.kind).toBe('deny')
      expect(result.reason).toContain('用户拒绝')
      expect(result.info).toEqual({ name: 'ApprovalError', code: 'APPROVAL_REJECTED' })
      expect(next).not.toHaveBeenCalled()
      expect(append).toHaveBeenCalledWith('mcp/approval-asked', expect.objectContaining({
        id: pending!.id,
        server: 'srv',
        tool: 'b',
        argKeys: ['command'],
      }))
      expect(append).toHaveBeenCalledWith('mcp/approval-decided', expect.objectContaining({
        id: pending!.id,
        outcome: 'deny',
      }))
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('writes allow and proceeds when the card answers always', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { b: 'ask' } } },
      })
      await reloadGatePolicy(dir)

      const h = harness(['mcp__srv__b'])
      installMcpToolGate(h.scope as unknown as Context, dir)
      const next = vi.fn(async () => ({ kind: 'allow' }))
      const append = vi.fn()
      const inject = vi.fn()
      const running = h.call(
        'tools/pre-execute',
        {
          name: 'mcp__srv__b',
          arguments: {},
          agent: { id: 'sess-always', session: { append }, inject },
          signal: new AbortController().signal,
        },
        next,
      )

      await vi.waitFor(() => {
        expect(listPendingApprovals('sess-always')).toHaveLength(1)
      })
      answerPendingApproval(listPendingApprovals('sess-always')[0]!.id, 'always')
      const result = (await running)[0] as { kind: string }
      expect(result.kind).toBe('allow')
      expect(next).toHaveBeenCalledTimes(1)
      expect((await readPolicy(dir)).servers.srv?.tools.b).toBe('allow')
      expect(append).toHaveBeenCalledWith('mcp/tool-policy-changed', expect.objectContaining({
        server: 'srv',
        tool: 'b',
        from: 'ask',
        to: 'allow',
      }))
      expect(append).toHaveBeenCalledWith('mcp/approval-decided', expect.objectContaining({
        outcome: 'always',
        policyWritten: true,
      }))
      expect(inject).toHaveBeenCalledTimes(1)
      const message = inject.mock.calls[0]?.[0] as { content?: readonly { text?: string }[] }
      expect(message.content?.[0]?.text).toContain('srv/b')
      expect(message.content?.[0]?.text).toContain('no longer ask')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('fails closed when the asked audit cannot be written', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { b: 'ask' } } },
      })
      await reloadGatePolicy(dir)

      const h = harness(['mcp__srv__b'])
      installMcpToolGate(h.scope as unknown as Context, dir)
      const next = vi.fn(async () => ({ kind: 'allow' }))
      const append = vi.fn(() => { throw new Error('disk full') })
      const result = (await h.call(
        'tools/pre-execute',
        {
          name: 'mcp__srv__b',
          arguments: {},
          agent: { id: 'sess-audit-fail', session: { append }, inject: vi.fn() },
          signal: new AbortController().signal,
        },
        next,
      ))[0] as { kind: string; info?: { readonly code?: string } }

      expect(result.kind).toBe('deny')
      expect(result.info?.code).toBe('APPROVAL_UNAVAILABLE')
      expect(next).not.toHaveBeenCalled()
      expect(append).toHaveBeenCalledTimes(1)
      expect(append).toHaveBeenCalledWith('mcp/approval-asked', expect.anything())
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('fails closed when the decided audit cannot be written for a grant', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { b: 'ask' } } },
      })
      await reloadGatePolicy(dir)

      const h = harness(['mcp__srv__b'])
      installMcpToolGate(h.scope as unknown as Context, dir)
      const next = vi.fn(async () => ({ kind: 'allow' }))
      const append = vi.fn()
        .mockImplementationOnce(() => undefined)
        .mockImplementationOnce(() => { throw new Error('disk full') })
      const running = h.call(
        'tools/pre-execute',
        {
          name: 'mcp__srv__b',
          arguments: {},
          agent: { id: 'sess-decided-fail', session: { append }, inject: vi.fn() },
          signal: new AbortController().signal,
        },
        next,
      )
      await vi.waitFor(() => {
        expect(listPendingApprovals('sess-decided-fail')).toHaveLength(1)
      })
      answerPendingApproval(listPendingApprovals('sess-decided-fail')[0]!.id, 'allow')
      const result = (await running)[0] as { kind: string; info?: { readonly code?: string } }
      expect(result.kind).toBe('deny')
      expect(result.info?.code).toBe('APPROVAL_UNAVAILABLE')
      expect(next).not.toHaveBeenCalled()
      expect(append).toHaveBeenCalledTimes(2)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('cancels the call when it is aborted while the card is open', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { b: 'ask' } } },
      })
      await reloadGatePolicy(dir)

      const h = harness(['mcp__srv__b'])
      installMcpToolGate(h.scope as unknown as Context, dir)
      const next = vi.fn(async () => ({ kind: 'allow' }))
      const controller = new AbortController()
      const append = vi.fn()
      const running = h.call(
        'tools/pre-execute',
        {
          name: 'mcp__srv__b',
          arguments: {},
          agent: { id: 'sess-cancel', session: { append }, inject: vi.fn() },
          signal: controller.signal,
        },
        next,
      )

      await vi.waitFor(() => {
        expect(listPendingApprovals('sess-cancel')).toHaveLength(1)
      })
      controller.abort()
      const result = (await running)[0] as { kind: string }
      expect(result.kind).toBe('cancel')
      expect(next).not.toHaveBeenCalled()
      expect(append).toHaveBeenCalledWith('mcp/approval-decided', expect.objectContaining({ outcome: 'cancel' }))
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('installMcpToolGate', () => {
  it('does not re-enter itself when restrict() emits tools/change synchronously', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { a: 'allow' } } },
      })
      // Load the policy first, so the install below sees a non-empty deny list
      // and therefore actually calls restrict().
      await reloadGatePolicy(dir)

      const { calls, scope } = harness(['mcp__srv__a', 'mcp__srv__b'])
      installMcpToolGate(scope as unknown as Context, dir)

      // Three passes at most: the initial apply, the change it caused, and the
      // change from replacing the previous entry. A fourth means re-entry.
      expect(calls.length).toBeGreaterThan(0)
      expect(calls.length).toBeLessThanOrEqual(3)
      expect(calls[0]).toEqual(['mcp__srv__b'])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('still reads the legacy definitions() registry API', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { a: 'allow' } } },
      })
      await reloadGatePolicy(dir)

      const { calls, scope } = harness(['mcp__srv__a', 'mcp__srv__b'], 'definitions')
      installMcpToolGate(scope as unknown as Context, dir)
      expect(calls[0]).toEqual(['mcp__srv__b'])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('hides a tool the policy never named, not only the ones written down', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { a: 'allow' } } },
      })
      await reloadGatePolicy(dir)

      const { calls, scope } = harness(['mcp__srv__a', 'mcp__srv__b', 'mcp__other__c'])
      installMcpToolGate(scope as unknown as Context, dir)

      // `b` is unnamed and therefore denied; `other` is not gated at all and
      // must stay untouched.
      expect(calls[0]).toEqual(['mcp__srv__b'])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('hides exactly the denied tools when everything else is allowed', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: {
          srv: {
            fallback: 'allow',
            tools: { a: 'allow', b: 'allow', c: 'deny', d: 'ask' },
          },
        },
      })
      await reloadGatePolicy(dir)

      const { calls, scope } = harness([
        'mcp__srv__a',
        'mcp__srv__b',
        'mcp__srv__c',
        'mcp__srv__d',
      ])
      installMcpToolGate(scope as unknown as Context, dir)

      // Only `c` is hidden. `ask` stays visible on purpose: it is how the
      // model gets to raise its hand.
      expect(calls[0]).toEqual(['mcp__srv__c'])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('keeps the last restriction when the registry read fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await writePolicy(dir, {
        version: 1,
        servers: { srv: { fallback: 'deny', tools: { a: 'allow' } } },
      })
      await reloadGatePolicy(dir)

      const h = harness(['mcp__srv__a', 'mcp__srv__b'])
      installMcpToolGate(h.scope as unknown as Context, dir)
      expect(h.calls[0]).toEqual(['mcp__srv__b'])

      const applied = h.calls.length
      h.failReads(true)
      h.emit('tools/change')
      // A failed read must not lift the restriction it cannot rebuild.
      expect(h.calls.length).toBe(applied)
      expect(h.disposals()).toBe(0)
      expect(mcpGateHealth().reason).toContain('保留')

      h.failReads(false)
      h.emit('tools/change')
      expect(h.calls.length).toBe(applied)
      expect(mcpGateHealth().reason).toBeUndefined()
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('reports health instead of hiding the failure when no read exists', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await reloadGatePolicy(dir)
      const h = harness(['mcp__srv__a'], 'none')
      installMcpToolGate(h.scope as unknown as Context, dir)
      expect(mcpGateHealth().active).toBe(true)
      expect(mcpGateHealth().reason).toContain('注册表')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('leaves a profile with no policy completely alone', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-gate-'))
    try {
      await reloadGatePolicy(dir)
      const { calls, scope } = harness(['mcp__srv__a'])
      installMcpToolGate(scope as unknown as Context, dir)
      expect(calls).toEqual([])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
