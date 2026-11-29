/**
 * 会话图谱工具条的分档。
 *
 * 工具条在桌面上是一整行；面板窄于 {@link MAP_COMPACT_MIN} 时折成三行以上，画布高度被吃掉，所以窄档把开关与次要动作收进一个弹出面板，只留范围切换与缩放。
 *
 * @module dsh-session-map/session-map/layout
 */

import { MAP_COMPACT_MIN } from '../ui/breakpoints'

/** 工具条的两种排法。 */
export type MapToolbarMode = 'full' | 'compact'

/**
 * 按面板宽度选工具条排法。
 * @param width - 面板根节点的宽度，单位像素。
 * @returns `compact` 表示收起开关与次要动作。
 */
export function mapToolbarMode(width: number): MapToolbarMode {
  return width < MAP_COMPACT_MIN ? 'compact' : 'full'
}
