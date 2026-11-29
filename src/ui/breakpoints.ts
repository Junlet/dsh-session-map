/**
 * 窄屏分档阈值。
 *
 * 插件里的面板宽度由宿主决定：右侧栏在桌面上最窄可以到 300px，手机上的对话页签是整屏宽度。所以分档一律按“测量出来的面板宽度”判定，不按视口宽度。每个阈值后面写明了它是从哪几个最小宽度算出来的，改动布局时先改这里再改样式。
 *
 * @module dsh-session-map/ui/breakpoints
 */

/** 会话图谱工具条：640 以下一整行会折成三行以上，挤掉画布高度。 */
export const MAP_COMPACT_MIN = 640

/** Git 日志三栏：树 180 + 分隔 5 + 列表 280 + 分隔 5 + 详情 260。 */
export const GIT_LOG_THREE_MIN = 730

/** Git 日志两栏（树 + 列表）：树 180 + 分隔 5 + 列表 280。 */
export const GIT_LOG_TWO_MIN = 465

/** Git 工具窗口头部：品牌文字、工作区下拉与四个图标按钮在 560 以下互相挤压。 */
export const GIT_HEADER_COMPACT_MIN = 560

/** 右侧栏 Git 页的提交面板与差异并排：提交面板 280 + 分隔 6 + 差异 330。 */
export const RIGHTBAR_COMMIT_SIDE_MIN = 620

/** 推送预览对话框：左侧映射 280 + 右侧文件与提交信息 400。 */
export const PUSH_DIALOG_STACK_MIN = 720

/** MCP 页主从两栏：服务器列表 420 + 详情 380。 */
export const MCP_SPLIT_MIN = 800

/** 指令页主从两栏：正文 400 + 间隔 20 + 预览 300。 */
export const INSTRUCTIONS_SPLIT_MIN = 720

/** 触屏上热力图一格的最小边长，保证手指点得中。 */
export const HEAT_CELL_TOUCH = 13
