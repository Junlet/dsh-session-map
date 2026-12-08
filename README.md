# dsh-session-map

> **会话图谱 · BTW 分叉 · 技能与指令面板 · MCP 管理 · Git 工具窗口 · 用量统计** —— 把 DSH 里的分叉、能力和代码状态收进同一个界面。

DSH 的会话会从某一轮分叉出去，可左侧栏只是一张平铺列表。这个插件把「从哪一句话分出来」画成一张图，也把日常最费手的技能查看、AGENTS.md 管理和 Git 操作搬进同一套界面。

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![GitHub stars](https://img.shields.io/github/stars/xiguazhiPrince/dsh-session-map?style=flat&label=stars)](https://github.com/xiguazhiPrince/dsh-session-map/stargazers)

## 本地增强（Junlet fork）

> 本仓库是原作者的 fork；以下改动都在 `local-enhancements` 分支，原作者的功能与许可保持不变。

### 图谱视图

- **全局悬浮图谱**：图谱可以作为常驻浮窗打开。标题栏可拖动、最小化（画布保持挂载，缩放/平移不丢失）、双击标题栏折叠/展开；四条边和四个角都能拖动调整大小，窗口位置与尺寸保存在本机。
- **左侧栏全页入口**：设置中开启「左侧栏显示会话图谱按钮」后，左侧栏全局面板列表会出现「会话图谱」，点击后像「插件」一样把主区域切换到完整图谱页面。
- **跨会话视角保持**：所有图谱首次打开时统一「适应窗口」；之后切换会话不再自动重新适应或定位。右侧栏图谱通过每实例缓存保持视角，悬浮窗与全页面板本身就不会重建。
- **跳转不误触其它视图**：从悬浮窗或全页图谱打开会话，不会再自动打开右侧栏图谱；只有右侧栏图谱自己的跳转保留跟随行为。双击节点仍会跳到对应轮次。
- **滚轮模式**：设置里可切换「滚轮上下平移 + Ctrl/⌘ 缩放」和「滚轮直接缩放 + Shift 左右平移」，切换后所有已打开的图谱立即生效。
- **工具栏整理**：竖向/横向布局、折叠长直链、隐藏子代理、隐藏已归档与操作提示收进「视图 ▾」；缩放 −/+/百分比浮在画布右上角；「定位当前」「适应窗口」改为图标；修复悬浮按钮被画布拖拽拦截的问题。

### 节点交互与对话

- **单击节点即可对话**：画布底部常驻输入框，单击节点选中会话后直接向它发消息，标题会显示「发往 · 会话 N」或「继续对话 · 会话 N」。已归档会话同样可以继续对话；`Enter` 发送，`Shift + Enter` 换行。
- **双击跳转轮次**：双击节点在当前标签页打开该会话并跳到对应那一轮；历史未加载时会自动点「加载更早」补足，再滚动到目标轮次。
- **从此处开新分支**：右键节点菜单新增「从此处开新分支」。轮次节点以该轮为切点（精确到 `atSeq`），会话头节点按该会话最新进度分叉；分支继承源目录，标题自动递增，创建后自动跳转到新分支。
- **右键菜单**：跳转到该会话、用新标签页打开（联动 `dsh-tab-bar`，未安装则直接打开）、从此处开新分支、标记/取消重点、设为主对话或取消、归档/取消归档、彻底删除、在画布中居中。
- **重点标记**：节点可加星标并保存在本机，节点徽标会显示「重点」，方便在长图谱里回看。
- **节点徽标**：主对话、已归档、重点，以及「N 分支」分叉计数。

### 会话管理

- **彻底删除与回收站**：右侧图谱节点的删除动作改为移入 `~/.dsh/session-trash`，保留会话目录、投影缓存与 meta；设置页「回收站」可一键恢复。标签页里的「彻底删除」入口已移除，删除前会通知会话标签栏关闭对应 tab。
- **主对话与归档解耦**：设为主对话只改目录偏好，取消主对话不再自动归档；归档/取消归档不再改动主对话列表。改为主对话的分支会在图谱节点上显示「主」徽标。
- **左侧目录分支过滤**：与 `dsh-better-workspace` 配合，目录默认只列主对话；兼容 `parentSessionId`，并读取 fork 账本镜像与 `/plugin-session-lineage/state` 的 `isSeeded`。该过滤补丁由 `dsh-better-workspace` 插件提供。
- **设置集中**：「目录只显示主对话」「固定图谱」「悬浮图谱」「左侧栏按钮」「滚轮模式」「回收站」都在 设置 → 会话图谱。

## 功能

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/example-map.png" height="240" alt="会话图谱">
      <p align="left">
        <b>🗺️ 会话图谱</b><br>
        把每个用户轮次画成节点、每个会话画成一条彩色线：fork 从真正被继承的那一轮长出来，当前会话整条链高亮，一眼看清「这是从哪句话分出去的」。新版 DSH 的分叉不再记录父会话：图谱优先使用插件自己观察到的 fork 关系（本地账本，跨页面/重启共享），其余按被复制的轮次前缀在同一工作目录内推断，并用 Host 侧会话创建时间确定主干方向。
      </p>
      <p align="left">
        <sub>入口：会话头「会话图谱」按钮（悬浮窗）、右侧栏「会话图谱」标签页，或左侧栏「会话图谱」全页入口（本 fork 新增）</sub>
      </p>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/example.png" height="240" alt="BTW 分叉">
      <p align="left">
        <b>⏱️ BTW：从当前进度分叉</b><br>
        主任务还在跑的时候，点一下输入框左侧的 BTW，就按当前进度分叉出一个只读会话并切过去——主任务在后台继续跑，新会话只能看、不能改。
      </p>
      <p align="left">
        <sub>入口：会话运行时，输入框左侧的 BTW 按钮</sub>
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/example-skills.png" height="240" alt="技能与指令">
      <p align="left">
        <b>🧩 技能与指令</b><br>
        「技能」标签页只列当前会话真正能用 <code>/</code> 调用的技能；「指令」标签页按注入顺序列出会读到的 AGENTS.md，可直接新建、编辑、删除。
      </p>
      <p align="left">
        <sub>入口：对话标签栏；全机技能在 Settings →「技能」</sub>
      </p>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/example-git-window.png" height="240" alt="Git 工具窗口">
      <p align="left">
        <b>🌿 Git 工作区</b><br>
        左侧栏 Git 工具窗口：分支树、带图线的提交列表、逐文件 diff，暂存、提交、推送都在 DSH 里完成；输入框左侧常驻当前分支，右侧栏还能开一页式 Git。
      </p>
      <p align="left">
        <sub>入口：会话头「Git」按钮（右侧栏）；Settings →「从 Git 克隆」。左侧栏 Git 入口默认隐藏</sub>
      </p>
    </td>
  </tr>
</table>

## 引用文件预览里的选中文本

右侧栏打开的文件 tab（Markdown / 代码 / 纯文本预览）里选中一段文本，选区上方会浮出「引用到对话」——点一下把 **宿主机绝对路径 + 起止行号 + 源码原文** 插进当前会话的输入框，接着补问题即可发送。

- **首行永远是来源坐标**：`/Users/me/repo/README.md:86-88`（单行写 `:86`）；
- **Markdown / 纯文本** → 空行后接 Markdown 引用块，内容是源码原文（`**`、缩进都保留），发出去会被识别成原生引用卡片；
- **代码** → 围栏代码块，信息行同样是绝对路径:起止行，正文是源码行；
- **Markdown 预览的行号**由「源码投影 → 选区匹配」得到（它渲染的是 HTML，DOM 本身给不出行号）；匹配不到时降级为只写路径；
- 内容只是「酌情」的摘要：单次引用上限 100 字，超出会在行边界截断、把行号范围收窄到实际引用的行，并注明原文总字数；
- 插入块以一行 `---` 收尾：空行 + 分割线 + 空行，光标停在分割线下面隔一行处，接着写自己的问题即可。

> 入口：右侧栏文件预览里拖选文本。规格见 [引用到对话规格](docs/quote-to-chat-spec.md)。

## MCP 管理

会话标签栏「MCP」页管理当前 profile 的原生 `dsh-mcp-client` 服务器：stdio / HTTP 增删改与启停、Authorization / OAuth 登录、导入导出、诊断，以及可搜索的工具列表（含参数摘要）。写入 `cordis.patch.yml`。

**收编**：管理块之外手写的 `dsh-mcp-client` 行（比如直接编辑 `cordis.patch.yml` 加的服务器）会被自动发现——列表上方出现「检测到 N 台未纳管的服务器」横幅，确认后一行命令把它们移入管理块：原文照搬、配置含 `!!js` 表达式一字不动、行 ID 保持、服务不断线；与已纳管行同名的会被带原因跳过。

> 入口：会话 →「MCP」标签。装完或改配置后需重启该 profile 并刷新页面。

## 用量统计

Settings →「用量统计」把本机全部会话日志汇总成一张 GitHub 风格的贡献热力图，外加几张汇总表。数据只在本机计算，不上传。

- **热力图**：每天一格，颜色按四分位分档（和 GitHub 一样，一天写几万行不会把其余日子压成浅色）。可以切换指标（AI 改动行数 / Token / 对话轮次 / Agent 运行时长）和来源（全部 / 主会话 / 子代理）。图下给出最活跃月份、最活跃的一天、最长连续天数和当前连续天数。
- **概览**：会话数、对话轮次、Agent 运行时长、Token（输入 · 输出）、缓存命中和工具调用失败率，再加一天中按小时分布的活跃时段。
- **明细**：按项目、模型、工具、文件类型分别列表，最后附上统计口径说明。
- **口径**：改动行数来自 `edit` / `write` 工具结果里的 diff（Myers 逐行比对）。分叉会话继承的前缀不重复计入。通过 bash 改的文件没有 diff 记录，所以不计入。
- **速度**：第一次打开要读完全部日志（约 300 MB 的 zstd 日志需要 6 秒左右，扫描在后台分片进行，不阻塞 DSH）。读到的结果按文件缓存在 `$DSH_HOME/session-map/usage-stats.v<规则版本>.json`（目前是 v2），之后只重读有变化的会话；统计规则改变时版本号加一，旧缓存自动作废。

> 规格见 [用量统计规格](docs/usage-stats-spec.md)。

## 安装

**从 npm 安装**（预构建，无安装期脚本）：

```sh
# 装进 dsh web 启动的 web profile
dsh plugin --profile web add @xiguazhiprince/dsh-session-map
```

**安装本 fork 的本地增强版**（包含上面「本地增强」章节的全部功能）：

```sh
dsh plugin --profile web add github:Junlet/dsh-session-map
```

代码在 `local-enhancements` 分支；若安装工具只取默认分支，请从该分支安装或手动检出。原作者仓库仍是 `github:xiguazhiPrince/dsh-session-map`。

装完**重启该 profile 的进程并刷新页面**，插件才会加载（profile 的 bundle 列表在启动时读取）。profile 名要已经存在于 `$DSH_HOME/profiles` 下；想新建可以先用模板派生：`dsh myweb --from-default-profile web`。

> **版本提醒**：npm 上最新是 **0.9.0**——Conversation → MCP 管理、用量统计、引用文件预览选中文本、Git 工具窗口、技能页、指令页与 BTW 都已上架。GitHub main 可能比 npm 领先若干提交，想第一时间试新功能再从 GitHub 装。

## 本地开发

```sh
pnpm install
pnpm build      # 产出 lib/index.js 与 lib/client.js
pnpm typecheck
pnpm test
```

改了 `src/` 记得先 `pnpm build` 再提交——`lib/` 也是仓库内容的一部分。更深入的功能规格与安全设计见 [docs](docs)；界面约定见 [界面视觉规范](docs/ui-visual-spec.md)。

## 许可证

MIT
