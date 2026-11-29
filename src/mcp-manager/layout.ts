/**
 * MCP 页的分档。
 *
 * 宽档是主从两栏：左边服务器列表，右边详情。窄档把详情改成整页，由“返回列表”退回，列表与详情不再同时占着宽度，也不会出现两个滚动区。
 *
 * @module dsh-session-map/mcp-manager/layout
 */

import { MCP_SPLIT_MIN } from '../ui/breakpoints'

/** MCP 页的两种排法。 */
export type McpPaneMode = 'split' | 'push'

/**
 * 按页面宽度选排法。
 * @param width - 页面根节点的宽度，单位像素。
 * @returns `push` 表示列表与详情二选一。
 */
export function mcpPaneMode(width: number): McpPaneMode {
  return width < MCP_SPLIT_MIN ? 'push' : 'split'
}
