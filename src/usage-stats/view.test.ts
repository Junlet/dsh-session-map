/**
 * 热力图格子的最小宽度：鼠标上可以很小，触屏上必须点得中。
 *
 * @module dsh-session-map/usage-stats/view.test
 */

import { describe, expect, it } from 'vitest'
import { HEAT_CELL_TOUCH } from '../ui/breakpoints'
import { HEAT_CELL_MAX, HEAT_CELL_MIN, heatCellWidth, heatGridWidth } from './view'

describe('heatCellWidth', () => {
  it('keeps the mouse minimum', () => {
    expect(heatCellWidth(false)).toBe(HEAT_CELL_MIN)
  })

  it('opens up to a tappable size on touch', () => {
    expect(heatCellWidth(true)).toBe(HEAT_CELL_TOUCH)
    expect(heatCellWidth(true)).toBeGreaterThan(HEAT_CELL_MIN)
    expect(heatCellWidth(true)).toBeLessThanOrEqual(HEAT_CELL_MAX)
  })
})

describe('heatGridWidth', () => {
  it('grows with the week count and the cell edge', () => {
    expect(heatGridWidth(53, HEAT_CELL_TOUCH)).toBeGreaterThan(heatGridWidth(53, HEAT_CELL_MIN))
    expect(heatGridWidth(10, 12)).toBeLessThan(heatGridWidth(20, 12))
  })
})
