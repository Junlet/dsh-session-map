/**
 * MCP 页分档的边界。
 *
 * @module dsh-session-map/mcp-manager/layout.test
 */

import { describe, expect, it } from 'vitest'
import { MCP_SPLIT_MIN } from '../ui/breakpoints'
import { mcpPaneMode } from './layout'

describe('mcpPaneMode', () => {
  it('keeps both panes at the threshold and above', () => {
    expect(mcpPaneMode(MCP_SPLIT_MIN)).toBe('split')
    expect(mcpPaneMode(1440)).toBe('split')
  })

  it('pushes the detail as its own page below the threshold', () => {
    expect(mcpPaneMode(MCP_SPLIT_MIN - 1)).toBe('push')
    expect(mcpPaneMode(390)).toBe('push')
    expect(mcpPaneMode(0)).toBe('push')
  })
})
