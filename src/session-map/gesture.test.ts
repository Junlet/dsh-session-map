/**
 * 画布手势的几何测试：缩放围绕给定点、捏合的中点跟随、双击的两档缩放、连击判定。
 *
 * @module dsh-session-map/session-map/gesture.test
 */

import { describe, expect, it } from 'vitest'
import { BASE_ZOOM, MAX_ZOOM, MIN_ZOOM } from './constants'
import {
  DOUBLE_TAP_MS,
  DOUBLE_TAP_SLOP,
  doubleTapView,
  isDoubleTap,
  pinchView,
  pointerCenter,
  pointerDistance,
  zoomAround,
} from './gesture'

describe('pointer helpers', () => {
  it('measures the distance between two fingers', () => {
    expect(pointerDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
  })

  it('takes the midpoint of two fingers', () => {
    expect(pointerCenter({ x: 10, y: 20 }, { x: 30, y: 40 })).toEqual({ x: 20, y: 30 })
  })
})

describe('zoomAround', () => {
  it('keeps the point under the given coordinate fixed', () => {
    const before = { zoom: 1, x: 0, y: 0 }
    const after = zoomAround(before, { x: 100, y: 50 }, 2)
    // 画布坐标 (100, 50) 在缩放后仍落在面板的 (100, 50)。
    expect(after.x + 100 * after.zoom).toBe(100)
    expect(after.y + 50 * after.zoom).toBe(50)
    expect(after.zoom).toBe(2)
  })

  it('returns the same view when the scale does not change', () => {
    const view = { zoom: 1, x: 4, y: 5 }
    expect(zoomAround(view, { x: 10, y: 10 }, 1)).toBe(view)
  })

  it('clamps the scale into the canvas range', () => {
    expect(zoomAround({ zoom: 1, x: 0, y: 0 }, { x: 0, y: 0 }, 99).zoom).toBe(MAX_ZOOM)
    expect(zoomAround({ zoom: 1, x: 0, y: 0 }, { x: 0, y: 0 }, 0.001).zoom).toBe(MIN_ZOOM)
  })
})

describe('pinchView', () => {
  const start = {
    distance: 100,
    center: { x: 200, y: 120 },
    view: { zoom: 1, x: 0, y: 0 },
  }

  it('scales by the distance ratio and keeps the content under the fingers', () => {
    const after = pinchView(start, { x: 200, y: 120 }, 200)
    expect(after.zoom).toBe(2)
    // 起点中点对应的画布点 (200, 120) 仍在当前中点下面。
    expect(after.x + 200 * after.zoom).toBe(200)
    expect(after.y + 120 * after.zoom).toBe(120)
  })

  it('follows the moving midpoint', () => {
    const after = pinchView(start, { x: 260, y: 120 }, 100)
    expect(after.zoom).toBe(1)
    expect(after).toEqual({ zoom: 1, x: 60, y: 0 })
  })

  it('holds the scale when the starting distance is zero', () => {
    const after = pinchView({ ...start, distance: 0 }, { x: 200, y: 120 }, 300)
    expect(after.zoom).toBe(1)
  })

  it('clamps at the canvas limits', () => {
    expect(pinchView(start, { x: 200, y: 120 }, 10_000).zoom).toBe(MAX_ZOOM)
    expect(pinchView(start, { x: 200, y: 120 }, 0.001).zoom).toBe(MIN_ZOOM)
  })
})

describe('doubleTapView', () => {
  it('zooms to 120% of the baseline from a closer scale', () => {
    const before = { zoom: BASE_ZOOM, x: 0, y: 0 }
    const point = { x: 40, y: 40 }
    const after = doubleTapView(before, point)
    expect(after.zoom).toBeCloseTo(BASE_ZOOM * 1.2)
    // 落点下面的画布内容保持不动。
    const canvasX = (point.x - before.x) / before.zoom
    expect(after.x + canvasX * after.zoom).toBeCloseTo(point.x)
  })

  it('returns to the baseline once magnified', () => {
    const before = { zoom: BASE_ZOOM * 1.5, x: 0, y: 0 }
    const point = { x: 40, y: 40 }
    const after = doubleTapView(before, point)
    expect(after.zoom).toBe(BASE_ZOOM)
    const canvasX = (point.x - before.x) / before.zoom
    expect(after.x + canvasX * after.zoom).toBeCloseTo(point.x)
  })
})

describe('isDoubleTap', () => {
  const point = { x: 100, y: 100 }

  it('accepts a second tap inside the time and distance window', () => {
    expect(isDoubleTap({ time: 1000, point }, 1000 + DOUBLE_TAP_MS, { x: 108, y: 100 })).toBe(true)
  })

  it('rejects a tap that comes too late', () => {
    expect(isDoubleTap({ time: 1000, point }, 1000 + DOUBLE_TAP_MS + 1, point)).toBe(false)
  })

  it('rejects a tap that lands too far away', () => {
    expect(isDoubleTap(
      { time: 1000, point },
      1010,
      { x: 100 + DOUBLE_TAP_SLOP + 1, y: 100 },
    )).toBe(false)
  })

  it('rejects the first tap of a gesture', () => {
    expect(isDoubleTap(null, 1000, point)).toBe(false)
  })
})
