/**
 * Git 工具窗口分档的边界：730 是三栏的最小宽度，465 是树加列表的最小宽度。
 *
 * @module dsh-session-map/git-workspace/window/log-layout.test
 */

import { describe, expect, it } from 'vitest'
import { GIT_HEADER_COMPACT_MIN, GIT_LOG_THREE_MIN, GIT_LOG_TWO_MIN } from '../../ui/breakpoints'
import { gitHeaderMode, logPaneMode } from './log-layout'

describe('logPaneMode', () => {
  it('keeps three panes at the threshold and above', () => {
    expect(logPaneMode(GIT_LOG_THREE_MIN)).toBe('three')
    expect(logPaneMode(1440)).toBe('three')
  })

  it('moves the detail into a drawer between the two thresholds', () => {
    expect(logPaneMode(GIT_LOG_THREE_MIN - 1)).toBe('two')
    expect(logPaneMode(GIT_LOG_TWO_MIN)).toBe('two')
  })

  it('moves both side panes into drawers below the lower threshold', () => {
    expect(logPaneMode(GIT_LOG_TWO_MIN - 1)).toBe('one')
    expect(logPaneMode(390)).toBe('one')
    expect(logPaneMode(0)).toBe('one')
  })
})

describe('gitHeaderMode', () => {
  it('keeps the full header at the threshold and above', () => {
    expect(gitHeaderMode(GIT_HEADER_COMPACT_MIN)).toBe('full')
  })

  it('drops the words below the threshold', () => {
    expect(gitHeaderMode(GIT_HEADER_COMPACT_MIN - 1)).toBe('compact')
    expect(gitHeaderMode(320)).toBe('compact')
  })
})
