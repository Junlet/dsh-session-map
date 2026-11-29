/**
 * Git 工具窗口的分档。
 *
 * 日志页是三栏（分支树 / 提交列表 / 提交详情）。面板窄下去时先让详情变成覆盖式抽屉，再让分支树也变成抽屉，列表始终占满宽度；工具窗口的头部在更窄时只留图标与工作区下拉。
 *
 * @module dsh-session-map/git-workspace/window/log-layout
 */

import { GIT_HEADER_COMPACT_MIN, GIT_LOG_THREE_MIN, GIT_LOG_TWO_MIN } from '../../ui/breakpoints'

/** 日志页的三种排法。 */
export type LogPaneMode = 'three' | 'two' | 'one'

/** 头部的两种排法。 */
export type GitHeaderMode = 'full' | 'compact'

/**
 * 按面板宽度选日志页排法。
 * @param width - 面板根节点的宽度，单位像素。
 * @returns `three` 三栏并排，`two` 详情走抽屉，`one` 分支树与详情都走抽屉。
 */
export function logPaneMode(width: number): LogPaneMode {
  if (width >= GIT_LOG_THREE_MIN) return 'three'
  if (width >= GIT_LOG_TWO_MIN) return 'two'
  return 'one'
}

/**
 * 按面板宽度选头部排法。
 * @param width - 面板根节点的宽度，单位像素。
 * @returns `compact` 时隐藏品牌文字与状态摘要，只留下拉与图标按钮。
 */
export function gitHeaderMode(width: number): GitHeaderMode {
  return width < GIT_HEADER_COMPACT_MIN ? 'compact' : 'full'
}
