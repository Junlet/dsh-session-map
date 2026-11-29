/**
 * 浮层位置：触屏放选区下方避开系统菜单，鼠标放上方，左右上下都夹在视口里。
 *
 * @module dsh-session-map/quote-to-chat/placement.test
 */

import { describe, expect, it } from 'vitest'
import { BUBBLE_EDGE, BUBBLE_HEIGHT, placeBubble } from './placement'

const VIEWPORT = { width: 390, height: 844 }

describe('placeBubble', () => {
  it('puts the bubble above the selection for a mouse', () => {
    const placement = placeBubble({ left: 100, top: 400, width: 120, height: 18 }, VIEWPORT, false)
    expect(placement.y).toBeLessThan(400)
    expect(placement.y).toBe(400 - BUBBLE_HEIGHT - 8)
  })

  it('puts the bubble below the selection on touch', () => {
    const placement = placeBubble({ left: 100, top: 400, width: 120, height: 18 }, VIEWPORT, true)
    expect(placement.y).toBeGreaterThan(400)
  })

  it('moves a mouse bubble below when there is no room above', () => {
    const placement = placeBubble({ left: 100, top: 10, width: 120, height: 18 }, VIEWPORT, false)
    expect(placement.y).toBeGreaterThan(10)
  })

  it('clamps the bubble inside the viewport on both axes', () => {
    const far = placeBubble({ left: 380, top: 830, width: 40, height: 20 }, VIEWPORT, true)
    expect(far.x).toBeLessThanOrEqual(VIEWPORT.width - BUBBLE_EDGE)
    expect(far.y).toBeLessThanOrEqual(VIEWPORT.height - BUBBLE_HEIGHT)
    const near = placeBubble({ left: -20, top: 0, width: 10, height: 10 }, VIEWPORT, false)
    expect(near.x).toBeGreaterThanOrEqual(BUBBLE_EDGE)
    expect(near.y).toBeGreaterThanOrEqual(8)
  })

  it('centres on a viewport narrower than twice the edge', () => {
    const placement = placeBubble({ left: 0, top: 300, width: 40, height: 18 }, { width: 120, height: 500 }, false)
    expect(placement.x).toBe(60)
  })
})
