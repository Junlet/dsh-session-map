/**
 * 触屏输入判定。
 *
 * 与宿主自己的约定一致：`(pointer: coarse)` 表示主要输入设备没有精确指针。它决定的是交互细节（触屏上的悬浮提示怎么出现、热力图格子多大），样式层面的同类判定写在每张样式表的 `@media (hover: none), (pointer: coarse)` 里。
 *
 * @module dsh-session-map/ui/pointer
 */

import * as React from 'react'

/**
 * 当前主要输入设备是否为触屏。
 *
 * 服务端渲染与不支持 matchMedia 的环境返回 false（按鼠标处理）。窗口的输入设备可能在运行中变化（例如外接鼠标、二合一笔记本折叠），所以订阅 change 事件。
 * @returns true 表示主要输入是触屏。
 */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = React.useState(false)

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const query = window.matchMedia('(pointer: coarse)')
    const apply = (): void => { setCoarse(query.matches) }
    apply()
    query.addEventListener('change', apply)
    return () => { query.removeEventListener('change', apply) }
  }, [])

  return coarse
}
