/**
 * 推送预览分档的边界。
 *
 * @module dsh-session-map/git-workspace/window/push-layout.test
 */

import { describe, expect, it } from 'vitest'
import { PUSH_DIALOG_STACK_MIN } from '../../ui/breakpoints'
import { pushPaneMode } from './push-layout'

describe('pushPaneMode', () => {
  it('keeps the two-pane preview at the threshold and above', () => {
    expect(pushPaneMode(PUSH_DIALOG_STACK_MIN)).toBe('wide')
    expect(pushPaneMode(1200)).toBe('wide')
  })

  it('stacks below the threshold', () => {
    expect(pushPaneMode(PUSH_DIALOG_STACK_MIN - 1)).toBe('stacked')
    expect(pushPaneMode(390)).toBe('stacked')
  })
})
