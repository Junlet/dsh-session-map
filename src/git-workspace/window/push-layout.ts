/**
 * 推送预览对话框的分档。
 *
 * 宽档是 IDEA 式三块：左侧映射与提交列表、右侧文件树、底部提交信息。窄档把三块竖着叠起来，拖动分隔条不再出现。
 *
 * @module dsh-session-map/git-workspace/window/push-layout
 */

import { PUSH_DIALOG_STACK_MIN } from '../../ui/breakpoints'

/** 推送预览的两种排法。 */
export type PushPaneMode = 'wide' | 'stacked'

/**
 * 按对话框宽度选排法。
 * @param width - 对话框自身的宽度，单位像素。
 * @returns `stacked` 表示单列竖排。
 */
export function pushPaneMode(width: number): PushPaneMode {
  return width < PUSH_DIALOG_STACK_MIN ? 'stacked' : 'wide'
}
