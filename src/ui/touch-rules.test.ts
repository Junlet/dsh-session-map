/**
 * 触屏样式规则的守卫：每张样式表都要有触屏块，且关键规则（悬停才出现的操作改成常显、文本输入 16px、拖动条隐藏）不能在某次重构里被悄悄删掉。
 *
 * @module dsh-session-map/ui/touch-rules.test
 */

import { describe, expect, it } from 'vitest'
import { CSS as MAP_CSS } from '../session-map/css'
import { CSS as GIT_CSS } from '../git-workspace/window/css'
import { RIGHTBAR_CSS } from '../git-workspace/window/rightbar/css'
import { MCP_MANAGER_CSS } from '../mcp-manager/client'
import { AGENT_INSTRUCTIONS_CSS } from '../agent-instructions/client'
import { SKILL_CSS } from '../skill-catalog/client'
import { USAGE_CSS } from '../usage-stats/css'
import { QUOTE_CSS } from '../quote-to-chat/css'
import { BTW_CSS } from '../btw/css'

/** 每张样式表都该带的触屏块开头。 */
const TOUCH_QUERY = '@media (hover: none), (pointer: coarse)'

describe('touch stylesheets', () => {
  it('gives every surface a touch block', () => {
    for (const sheet of [MAP_CSS, GIT_CSS, RIGHTBAR_CSS, MCP_MANAGER_CSS, AGENT_INSTRUCTIONS_CSS, SKILL_CSS, USAGE_CSS, QUOTE_CSS, BTW_CSS]) {
      expect(sheet).toContain(TOUCH_QUERY)
    }
  })

  it('reveals the hover-only row actions on touch', () => {
    expect(GIT_CSS).toMatch(/\.dgw-rowMenu\s*\{[^}]*opacity:\s*1[^}]*\}/)
    expect(GIT_CSS).toMatch(/\.dgw-discard\s*\{[^}]*opacity:\s*1[^}]*\}/)
  })

  it('hides the drag splitters on touch', () => {
    expect(GIT_CSS).toMatch(/\.dgw-splitter\s*\{\s*display:\s*none/)
    expect(RIGHTBAR_CSS).toMatch(/\.dgw-rb__vsplit[^{]*\{[^}]*display:\s*none/)
  })

  it('raises every text field to 16px so iOS does not zoom the page', () => {
    for (const sheet of [GIT_CSS, RIGHTBAR_CSS, MCP_MANAGER_CSS, AGENT_INSTRUCTIONS_CSS, SKILL_CSS]) {
      expect(sheet).toContain('font-size: 16px')
    }
  })

  it('keeps the canvas on its own gestures on touch', () => {
    expect(MAP_CSS).toContain('touch-action: none')
    expect(QUOTE_CSS).toContain('min-height: 36px')
    expect(BTW_CSS).toContain('.dsm-btw__note')
  })
})
