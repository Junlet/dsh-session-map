#!/usr/bin/env node
/**
 * 排版审计：把移动端 fixture 在无头浏览器里按手机与窄窗口的宽度打开，量出真实的 overflow、命中尺寸、触屏字号与拖动条。
 *
 * 步骤：
 * 1. 用 `DSM_MOBILE_AUDIT_DIR` 跑 `src/mobile-audit/fixtures.test.ts`，生成每块界面每档宽度的静态页面；
 * 2. 用 puppeteer-core 打开本机 Chrome，逐页按宽度设置视口（窄档同时打上触屏仿真）；
 * 3. 在页面里检查四类硬性问题，并把「控件偏小」列成警告；
 * 4. 有任何硬性问题就以非零状态退出。
 *
 * 用法：`node scripts/mobile-audit.mjs [输出目录]`
 * 可用环境变量：`PUPPETEER_CORE`（puppeteer-core 的路径）、`CHROME_PATH`（浏览器可执行文件）。
 */

import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(process.argv[2] ?? join(root, '.scratch', 'mobile-audit'))

/** 按候选顺序找一个能用模块路径。 */
function resolveModule(candidates) {
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === '') continue
    try {
      return require(candidate)
    } catch {
      continue
    }
  }
  throw new Error('找不到 puppeteer-core：装到本仓库，或用 PUPPETEER_CORE 指定路径')
}

/** 找一个能用的浏览器可执行文件。 */
function resolveChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ]
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== '' && existsSync(candidate)) return candidate
  }
  throw new Error('找不到 Chrome 或 Edge：用 CHROME_PATH 指定浏览器可执行文件')
}

/** 生成 fixture 页面。 */
function writeFixtures() {
  rmSync(outDir, { recursive: true, force: true })
  execFileSync('pnpm', ['vitest', 'run', 'src/mobile-audit/fixtures.test.ts'], {
    cwd: root,
    env: { ...process.env, DSM_MOBILE_AUDIT_DIR: outDir },
    stdio: 'inherit',
  })
}

/**
 * 在页面里做一次审计。
 * @param touch - 是否按触屏检查（字号、悬停残留、拖动条、命中尺寸）。
 */
function auditInPage(touch) {
  const issues = []
  const warnings = []
  const view = window
  const root = document.querySelector('[data-audit-root]') ?? document.body

  if (document.documentElement.scrollWidth > view.innerWidth + 1) {
    issues.push(`页面横向溢出：内容 ${document.documentElement.scrollWidth}px，视口 ${view.innerWidth}px`)
  }

  const visible = (element) => {
    const rect = element.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const style = view.getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return null
    return { rect, style }
  }

  const minTarget = touch ? 32 : 24
  let smallest = null
  for (const element of root.querySelectorAll('button, a[href], input, select, textarea')) {
    const info = visible(element)
    if (info === null) continue
    const tag = element.tagName.toLowerCase()
    const type = element.getAttribute('type') ?? ''
    if (tag === 'input' && (type === 'checkbox' || type === 'radio')) continue
    const { rect } = info
    const label = `${tag}${type === '' ? '' : '[' + type + ']'}.${String(element.className || '').split(' ')[0]} "${(element.textContent ?? '').trim().slice(0, 16)}"`
    if (rect.width < 16 || rect.height < 16) {
      issues.push(`命中尺寸过小：${label} ${Math.round(rect.width)}×${Math.round(rect.height)}`)
      continue
    }
    if (rect.width < minTarget || rect.height < minTarget) {
      const area = Math.round(rect.width) * Math.round(rect.height)
      if (smallest === null || area < smallest.area) smallest = { area, text: `${label} ${Math.round(rect.width)}×${Math.round(rect.height)}` }
    }
  }
  if (smallest !== null) warnings.push(`最小的可点控件：${smallest.text}`)

  if (touch) {
    for (const element of root.querySelectorAll('input, textarea, select')) {
      const info = visible(element)
      if (info === null) continue
      const tag = element.tagName.toLowerCase()
      const type = element.getAttribute('type') ?? ''
      if (tag === 'input' && (type === 'checkbox' || type === 'radio' || type === 'range')) continue
      const size = Number.parseFloat(info.style.fontSize)
      if (Number.isFinite(size) && size < 16) {
        issues.push(`触屏输入字号 ${size}px < 16px：${tag}.${String(element.className || '').split(' ')[0]}`)
      }
    }
    for (const element of root.querySelectorAll('.dgw-splitter, .dgw-rb__vsplit, .dgw-rb__splitter, .dgw-rb__detailsSplit, .dgw-pushVSplit, .dgw-pushHSplit')) {
      if (visible(element) !== null) {
        issues.push(`触屏上仍有拖动条：${String(element.className).split(' ')[0]}`)
      }
    }
    for (const element of root.querySelectorAll('.dgw-rowMenu, .dgw-discard')) {
      const rect = element.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) continue
      if (view.getComputedStyle(element).opacity === '0') {
        issues.push(`触屏上操作只在悬停时出现：${String(element.className).split(' ')[0]}`)
      }
    }
  }

  return { issues, warnings }
}

const puppeteer = resolveModule([
  process.env.PUPPETEER_CORE,
  'puppeteer-core',
  join(homedir(), '.dsh', 'profiles', 'web', 'node_modules', 'puppeteer-core'),
])
const chrome = resolveChrome()

if (!existsSync(outDir) || readdirSync(outDir).length === 0 || process.env.DSM_MOBILE_AUDIT_REUSE !== '1') writeFixtures()

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
let failures = 0
let warnings = 0
try {
  for (const file of readdirSync(outDir).filter(name => name.endsWith('.html')).sort()) {
    const match = /@(\d+)\.html$/.exec(file)
    if (match === null) continue
    const width = Number(match[1])
    const touch = width < 768
    const page = await browser.newPage()
    try {
      await page.setViewport({ width, height: 844, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 })
      await page.goto(pathToFileURL(join(outDir, file)).href, { waitUntil: 'load' })
      const result = await page.evaluate(auditInPage, touch)
      const name = file.replace(/@\d+\.html$/, '')
      if (result.issues.length > 0) {
        failures += 1
        console.log(`FAIL ${name}@${width}`)
        for (const issue of result.issues) console.log(`  - ${issue}`)
      } else {
        console.log(`PASS ${name}@${width}`)
      }
      for (const warning of result.warnings) {
        warnings += 1
        console.log(`  ! ${name}@${width}: ${warning}`)
      }
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}

console.log(`\n${failures === 0 ? '审计通过' : '审计失败'}：${failures} 页有硬性问题，${warnings} 条尺寸警告。`)
process.exit(failures === 0 ? 0 : 1)
