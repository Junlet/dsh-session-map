/**
 * 按测量结果排版的 hook。
 *
 * 面板宽度不跟着视口走（右侧栏在桌面上可以只有 300px），所以窄屏分档必须量出来。服务端渲染（测试与静态渲染）没有布局，返回宽屏值，页面按宽屏结构输出；浏览器里在同步布局阶段先量一次，首帧就是真实宽度，之后交给 ResizeObserver。
 *
 * 可选参数 `override` 是测试与排版审计用的显式宽度：组件把它从 props 透传进来，服务端渲染就能按指定宽度输出窄屏结构。
 *
 * @module dsh-session-map/ui/measure
 */

import * as React from 'react'

/** 服务端渲染使用的宽度：按宽屏结构输出。 */
export const SSR_WIDTH = 1200

// 服务端没有 useLayoutEffect，按 React 的约定退化成 useEffect。
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect

/** 一个被测量的元素：把 ref 挂到根节点上，width 是它的内容宽度。 */
export interface MeasuredWidth {
  readonly ref: React.RefObject<HTMLDivElement | null>
  readonly width: number
}

/**
 * 量一个元素的宽度。
 * @param override - 测试与审计用的指定宽度，省略时按真实测量。
 * @returns 挂到被量元素上的 ref 与当前宽度。
 */
export function useElementWidth(override?: number): MeasuredWidth {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const [measured, setMeasured] = React.useState<number>(
    typeof ResizeObserver === 'undefined' ? SSR_WIDTH : 0,
  )

  useIsomorphicLayoutEffect(() => {
    if (override !== undefined) return undefined
    const element = ref.current
    if (element === null) return undefined
    const apply = (next: number): void => {
      // 隐藏的页签量到 0：保留上一次的正值，切回来时不会被当成极窄屏。
      if (next <= 0) return
      const rounded = Math.round(next)
      setMeasured(current => (current === rounded ? current : rounded))
    }
    apply(element.getBoundingClientRect().width)
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry === undefined) return
      apply(entry.contentRect.width)
    })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [override])

  return { ref, width: override ?? measured }
}

/**
 * 量页面从自身顶边到最近一个可滚动祖先底边的可用高度。
 *
 * 对话页签没有固定高度的祖先，页面要么自己算高度（MCP 页需要把详情栏做成唯一滚动区），要么交给外层滚动。前者要一个准确的高度，写死底部余量在手机上会被更高的输入栏吃掉。找不到可滚动祖先时返回 `null`，由调用方退回视口高度。
 * @param ref - 页面根节点。
 * @returns 可用高度，量不到时为 null。
 */
export function useFillHeight(ref: React.RefObject<HTMLElement | null>): number | null {
  const [height, setHeight] = React.useState<number | null>(null)

  useIsomorphicLayoutEffect(() => {
    const element = ref.current
    if (element === null) return undefined
    const view = element.ownerDocument.defaultView
    if (view === null) return undefined
    const measure = (): void => {
      const top = element.getBoundingClientRect().top
      let bottom = view.innerHeight
      let node: HTMLElement | null = element.parentElement
      while (node !== null) {
        const style = view.getComputedStyle(node)
        if (/(auto|scroll|overlay)/.test(style.overflowY)) {
          bottom = node.getBoundingClientRect().bottom
          break
        }
        node = node.parentElement
      }
      const available = Math.floor(bottom - top)
      setHeight(current => (current === available ? current : available))
    }
    measure()
    view.addEventListener('resize', measure)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    return () => {
      view.removeEventListener('resize', measure)
      observer?.disconnect()
    }
  }, [ref])

  return height
}
