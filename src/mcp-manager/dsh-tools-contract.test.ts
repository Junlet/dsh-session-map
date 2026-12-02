/**
 * Contract check against the real `@deepseek-ai/dsh-tools` package.
 *
 * The unit tests build their own registry fakes, which is exactly why a
 * renamed product method (definitions() → getAll() in 0.2.3) stayed green
 * while the gate silently stopped hiding denied tools. This test fails when the
 * shipped class loses a method the gate depends on.
 *
 * @module dsh-session-map/mcp-manager/dsh-tools-contract.test
 */
import { describe, expect, it } from 'vitest'
import { ToolsService } from '@deepseek-ai/dsh-tools'

describe('@deepseek-ai/dsh-tools contract', () => {
  it('still exposes the reads and seams the gate uses', () => {
    const proto = ToolsService.prototype
    expect(typeof proto.getAll).toBe('function')
    expect(typeof proto.restrict).toBe('function')
    expect(typeof proto.guard).toBe('function')
  })

  it('no longer exposes the pre-0.2.3 reads', () => {
    // The gate keeps feature-detected fallbacks for older products; this
    // asserts which shape the installed product actually has today.
    const legacy = ToolsService.prototype as unknown as Record<string, unknown>
    expect(legacy.definitions).toBeUndefined()
    expect(legacy.schemas).toBeUndefined()
    expect(legacy.view).toBeUndefined()
  })
})
