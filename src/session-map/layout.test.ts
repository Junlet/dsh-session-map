/**
 * 工具条分档的边界。
 *
 * @module dsh-session-map/session-map/layout.test
 */

import { describe, expect, it } from 'vitest'
import { MAP_COMPACT_MIN } from '../ui/breakpoints'
import { mapToolbarMode } from './layout'

describe('mapToolbarMode', () => {
  it('keeps the one-row toolbar at the threshold and above', () => {
    expect(mapToolbarMode(MAP_COMPACT_MIN)).toBe('full')
    expect(mapToolbarMode(1440)).toBe('full')
  })

  it('collapses below the threshold', () => {
    expect(mapToolbarMode(MAP_COMPACT_MIN - 1)).toBe('compact')
    expect(mapToolbarMode(390)).toBe('compact')
    expect(mapToolbarMode(0)).toBe('compact')
  })
})
