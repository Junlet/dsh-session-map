/**
 * 「引用到对话」浮层的位置计算。
 *
 * 鼠标上有悬停，浮层放在选区上方；触屏上系统会把选区菜单放在选区上方，浮层于是优先放到选区下方，只有下方放不下才回到上方。左右按视口边缘夹取，保证窄屏也能完整显示。
 *
 * @module dsh-session-map/quote-to-chat/placement
 */

/** 选区在视口里的矩形（只取位置与尺寸）。 */
export interface BubbleRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** 视口尺寸。 */
export interface BubbleViewport {
  readonly width: number
  readonly height: number
}

/** 浮层位置：左上角坐标，按钮自身以 translateX(-50%) 居中。 */
export interface BubblePlacement {
  readonly x: number
  readonly y: number
}

/** 浮层中心距视口左右边缘的最小距离。 */
export const BUBBLE_EDGE = 84

/** 浮层高度估计值（padding + 行高），用来把它放到选区上方或下方。 */
export const BUBBLE_HEIGHT = 26

/** 浮层与选区之间留出的距离。 */
const BUBBLE_GAP = 8

/** 浮层距视口上下的最小距离。 */
const BUBBLE_INSET = 8

/**
 * 算浮层该放哪。
 * @param rect - 选区矩形，视口坐标。
 * @param viewport - 视口尺寸。
 * @param coarse - 主要输入设备是否为触屏。
 * @returns 浮层的左上角坐标。
 */
export function placeBubble(rect: BubbleRect, viewport: BubbleViewport, coarse: boolean): BubblePlacement {
  const center = rect.left + rect.width / 2
  const x = viewport.width > BUBBLE_EDGE * 2
    ? Math.min(Math.max(center, BUBBLE_EDGE), viewport.width - BUBBLE_EDGE)
    : viewport.width / 2
  const above = rect.top - BUBBLE_HEIGHT - BUBBLE_GAP
  const below = rect.top + rect.height + BUBBLE_GAP
  const maxY = viewport.height - BUBBLE_HEIGHT - BUBBLE_INSET
  let y: number
  if (coarse) {
    // 触屏：系统选区菜单在选区上方，浮层先试下方。
    y = below + BUBBLE_HEIGHT > maxY ? above : below
  } else {
    y = above < BUBBLE_INSET ? below : above
  }
  y = Math.min(Math.max(y, BUBBLE_INSET), Math.max(BUBBLE_INSET, maxY))
  return { x, y }
}
