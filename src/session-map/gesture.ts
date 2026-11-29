/**
 * 画布的手势计算。
 *
 * 平移、捏合缩放、双击缩放都换算成“缩放 + 平移”三个数，这样工具栏按钮、滚轮与手指走同一套状态。所有函数都是纯函数：触摸状态机在视图组件里，这里只保证几何正确。
 *
 * 坐标约定：点与视图的 x / y 都在面板的内部坐标系里（相对面板左上角），缩放围绕给定点进行，该点下面的画布内容保持不动。
 *
 * @module dsh-session-map/session-map/gesture
 */

import { BASE_ZOOM, MAX_ZOOM, MIN_ZOOM } from './constants'
import { clampNumber } from './format'

/** 画布变换：缩放比例与舞台在面板内的平移。 */
export interface CanvasView {
  readonly zoom: number
  readonly x: number
  readonly y: number
}

/** 面板坐标系里的一个点。 */
export interface CanvasPoint {
  readonly x: number
  readonly y: number
}

/** 一次捏合的起点：两指距离、两指中点与当时的视图。 */
export interface PinchStart {
  readonly distance: number
  readonly center: CanvasPoint
  readonly view: CanvasView
}

/** 两指之间的距离。 */
export function pointerDistance(a: CanvasPoint, b: CanvasPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 两指的中点。 */
export function pointerCenter(a: CanvasPoint, b: CanvasPoint): CanvasPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/**
 * 围绕一个点缩放视图：该点下面的画布内容保持不动。
 * @param view - 缩放前的视图。
 * @param point - 缩放围绕的点，面板坐标。
 * @param zoom - 目标缩放比例，会被夹到画布允许的范围。
 * @returns 缩放后的视图。
 */
export function zoomAround(view: CanvasView, point: CanvasPoint, zoom: number): CanvasView {
  const next = clampNumber(zoom, MIN_ZOOM, MAX_ZOOM)
  if (next === view.zoom) return view
  const ratio = next / view.zoom
  return {
    zoom: next,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  }
}

/**
 * 捏合过程中的视图。
 *
 * 两指中点从起点移到当前位置时，要点下面的内容跟着手指走：先按距离比例缩放，再把起点中点对应的画布点平移到当前中点。
 * @param start - 捏合开始时的两指状态与视图。
 * @param center - 当前两指中点，面板坐标。
 * @param distance - 当前两指距离。
 * @returns 捏合后的视图。
 */
export function pinchView(
  start: PinchStart,
  center: CanvasPoint,
  distance: number,
): CanvasView {
  const ratio = start.distance <= 0 ? 1 : distance / start.distance
  const zoom = clampNumber(start.view.zoom * ratio, MIN_ZOOM, MAX_ZOOM)
  const applied = zoom / start.view.zoom
  return {
    zoom,
    x: center.x - (start.center.x - start.view.x) * applied,
    y: center.y - (start.center.y - start.view.y) * applied,
  }
}

/** 拖动超过这个距离就算手势，不再当成点按。 */
export const TAP_SLOP = 6

/** 连击之间允许的最大间隔，单位毫秒。 */
export const DOUBLE_TAP_MS = 300

/** 连击两次落点之间允许的最大距离。 */
export const DOUBLE_TAP_SLOP = 24

/**
 * 双击缩放：未到 120% 时在落点处放大到 120%，已经到了就回到 100%。
 * @param view - 当前视图。
 * @param point - 双击落点，面板坐标。
 * @returns 双击后的视图。
 */
export function doubleTapView(view: CanvasView, point: CanvasPoint): CanvasView {
  const target = view.zoom >= BASE_ZOOM * 1.2 ? BASE_ZOOM : BASE_ZOOM * 1.2
  return zoomAround(view, point, target)
}

/**
 * 两次点按是否构成连击。
 * @param previous - 上一次点按的时间与位置，没有则为 null。
 * @param time - 本次点按的时间，单位毫秒。
 * @param point - 本次点按的位置，面板坐标。
 * @returns 构成连击时为 true。
 */
export function isDoubleTap(
  previous: { readonly time: number; readonly point: CanvasPoint } | null,
  time: number,
  point: CanvasPoint,
): boolean {
  if (previous === null) return false
  if (time - previous.time > DOUBLE_TAP_MS) return false
  return Math.hypot(point.x - previous.point.x, point.y - previous.point.y) <= DOUBLE_TAP_SLOP
}
