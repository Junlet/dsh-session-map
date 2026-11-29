# 更新日志

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。

## [0.10.0] — 2026-11-29

### 新增

- **手机与触屏适配**：九块界面都按面板实际宽度分档，不再假设桌面宽度。手机竖屏 320–430、平板与横屏 768、桌面窄窗口（右侧栏最窄 300）都能完整操作。
  - 会话图谱：工具栏在 640 以下折成两行，方向、折叠、隐藏子代理、定位、适应窗口、100%、在右侧栏打开与操作提示收进 `⋯` 面板；画布支持双指捏合缩放与双击放大（再双击回到 100%），拖动或捏合后的那一次点按不再误开节点菜单；触屏上的操作提示换成手指手势。
  - Git 工具窗口：日志页在 730 以下让提交详情变成覆盖抽屉，在 465 以下让分支树也变成抽屉，列表始终占满宽度；头部在 560 以下只留图标与工作区下拉。
  - 右侧栏 Git 页：宽度不足 620 时提交面板改成覆盖抽屉，差异占满整行；状态栏去掉一直显示 `宽×高` 的调试读数。
  - 推送预览：窄于 720 时改成整屏单列（映射与提交、文件、提交信息竖着排），拖动分隔条不再出现。
  - MCP 页：窄于 800 时服务器列表与详情二选一，详情顶部有「返回列表」；可用高度改为量最近一个滚动容器的底边，手机上不再被更高的输入栏压住。
  - 指令页：主从两栏在 720 以下叠成单列，预览放到列表上方。
  - 用量统计：触屏上热力图格子不再缩到 5px，改成 13px 并横向滚动；格子改成点按出现提示，点别处收起；时刻轴标签在窄页面只留 0 / 6 / 12 / 18 点。
  - 引用到对话：触屏上浮层放到选区下方（避开系统选区菜单），尺寸抬到 36px 高；浮层出现时就把引用载荷算好，点按收起选区也不会丢内容。
  - BTW：触屏上失败原因改用按钮上方的小浮层显示，里面带「重试」。
- **排版审计**：`pnpm audit:mobile` 把四块有结构性分档的界面按 320 / 390 / 430 / 768 / 1024 / 1440 渲染后在无头 Chrome 里量，检查页面横向溢出、触屏输入字号、拖动条残留与只在悬停时出现的操作，并把偏小的命中尺寸列成警告。

### 改进

- 触屏上一律隐藏 5–6px 的分隔条，宽度由分档决定；文本输入、文本域、下拉统一 16px，避免 iOS 聚焦时放大整页。
- 高度补齐 `dvh` 版本，页面底部留 `env(safe-area-inset-bottom)`；只在悬停时出现的行内操作（日志行的 `⋯`、改动行的「丢弃」）在触屏上常显。
- 「引用到对话」的浮层位置由纯函数 `placeBubble` 计算，左右上下都夹在视口内；热力图提示靠近卡片顶部时改放到格子下方。

### 内部

- 新增 `src/ui/`：`measure.ts`（按元素宽度排版、量可用高度）、`pointer.ts`（触屏判定）、`breakpoints.ts`（八处分档阈值）。
- 新增纯函数模块与测试：`session-map/gesture.ts`、`session-map/layout.ts`、`git-workspace/window/log-layout.ts`、`push-layout.ts`、`mcp-manager/layout.ts`、`quote-to-chat/placement.ts`。
- 各界面根节点接受可选 `width`（测试与审计用），并输出 `data-compact` / `data-panes` 供样式与测试断言。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 均通过：680 个用例通过；16 个 Git 安全集成用例与 1 个只在 `pnpm audit:mobile` 时运行的排版 fixture 默认跳过。

## [0.9.0] — 2026-11-22

### 新增

- **工具权限**：每台服务器的每个工具可以给出三种答复——允许（模型直接调用）、询问（模型看得到，每次调用都要人批一次）、禁止（对模型隐藏，即使调用请求仍然发出也会被拒）。整台服务器不设限时行为不变；一旦给某台服务器设置了答复，这台服务器就有了一条覆盖它没点名工具的默认答复，从界面第一次设置时这条默认值从「允许」起步，点开一个工具不会顺带把其余工具藏掉。策略存在 profile 目录里的 `mcp-tool-policy.json`（与 `cordis.patch.yml` 并列，策略是数据不是插件行）。Host 侧在三处执行：可见工具集过滤、`tools/pre-execute` 返回「询问」交给 DSH 自己的审批卡、以及一道不随重连回退的调用守卫。设计稿见 `MCP.html` 的「⑭ 详情 · 工具权限」与「⑮ 审批 · DSH 接管输入框」。

### 改进

- **右栏整片滚动**：详情栏是右栏唯一的滚动区域——标题、字段卡、工具列表跟着一起滚，工具列表不再自带高度上限和小窗口。矮屏上工具列表也整片可看，此前会被压到 160~220px。页面按窗口实测高度铺满（`PAGE_BOTTOM_GAP` 预留 56px 避开底部输入框，`PAGE_MIN_HEIGHT` 320px 保证极矮窗口仍能拿到列表），标签本身因此不再滚动，左侧服务器列表保留自己的滚动条。

## [0.8.0] — 2026-11-20

### 新增

- **MCP 收编**：MCP 页会扫描 `cordis.patch.yml` 管理块之外的手写 `@deepseek-ai/dsh-mcp-client` 行，在列表上方显示「检测到 N 台未纳管的服务器」横幅；点「收编 N 台」原位展开确认卡（说明只移动原文、配置一字不动、行 ID 保持不变、服务不断线），确认后一次性把行移入管理块并从原位置删除。与已纳管行同名或同 ID 的行会带原因跳过，留在横幅里提示解法（删除或改名任一台即可解除）。设计稿见仓库根目录 `MCP.html`。

### 改进

- **手动重连**：详情页在「不可用 / 启动中」时出现「重连」按钮——丢掉该服务器的探测缓存、stdio 服务器顺带重挂 loader 条目（重新拉起子进程），并直接返回新状态。左上「刷新」也改为绕过 45 秒探测缓存，不再出现「点了还是不可用」。
- 不可用服务器的工具空态文案改为「服务暂时连不上，点『重连』再试一次，或打开『诊断』看完整日志」，不再误导成「去登录」。
- **工具列表高度自适应**：列表不再是固定 `max-height: 360px`，而是按窗口实测——组件量出列表在窗口中的位置，把剩余高度（下限 160px）分给列表，滚动条始终在列表上，窗口缩放时重算。CSS 另留 `clamp(220px, calc(100vh - 520px), 880px)` 作为首帧兜底。此前一版用 flex 比例分配高度，但 MCP 页所在标签是文档流（与技能页、用量统计页一样没有固定高度祖先），`flex:1` 在该环境里失效、`overflow:hidden` 又把超出的列表裁掉，于是完全无法滚动——已修正。
- **MCP 页控件下移到列表列**：搜索、筛选、刷新，以及「添加服务器 / 导入 / 导出」从整页页头移进左侧列表顶部，与它们作用的列表放在一起。页头只剩标题和说明，详情区因此多出约 130px 高度（字段卡与工具列表可以少滚一屏）。按钮收到 30px、chips 收到 26px 以适配窄列；窄屏堆叠时列表高度由 42vh 提到 52vh。

### 修复

- **MCP 页认错 profile**：在 Desktop / web 里使用时，MCP 页可能显示并写入 `profiles\desktop\cordis.patch.yml`，而本该是当前 profile（例如 `web`）。原因是 Desktop 与 web 运行器只把 `DSH_PROFILE_DIR` / `DSH_PROFILE` 注入工具 shell，Host 进程自身没有这两个变量，于是代码退回硬编码的 `desktop`。现在按「环境变量 → 本插件自身安装位置反推（装在 profile 内直接读路径；`link:` 安装则比对各 profile 的软链）→ `desktop` 兜底」解析，MCP 页、收编、诊断、OAuth 都落到正确的 profile。
- 管理 `!!js` loader 表达式：`cordis.patch.yml` 里 `!!js …` 形式的配置值（如引用环境变量的鉴权头）此前在增删改、启停、OAuth 回写等任何块内写操作后会被改写成普通映射；现在读写往返保持 `!!js` 原样。
- 若干路径断言改为平台无关写法，`pnpm test` 在 Windows 上也能全绿（此前 4 个用例只在 POSIX 上通过）。

### 内部

- `writePatchRows` 拆出纯函数 `splicePatchRows`；`loadPatchRows` 复用 `readPatchText`，legacy 标记块仍会在读取时迁移。
- 新增 Host 侧 `/plugin-mcp-manager/adopt` 路由（POST，可选 `names` 过滤）与 `scanUnmanagedRows` / `classifyUnmanaged` / `adoptUnmanaged`，MCP 状态新增 `unmanaged` 列表。
- 新增 `/plugin-mcp-manager/reconnect` 路由；`/state?fresh=1` 绕过探测缓存，`buildManagerState` 接受 `{ fresh }`。
- 新增 `detectProfileDir` / `profileDirFromOwnPath` 并接入 `resolveProfileDir`。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 均通过：612 个用例通过，另有 16 个 Git 安全集成用例默认跳过。

## [0.7.0] — 2026-11-19

### 新增

- **Conversation → MCP**：在会话标签栏新增「MCP」页，管理当前 profile 的原生 `@deepseek-ai/dsh-mcp-client` 服务器。支持 stdio / streamable-http 的增删改、启停、HTTP Authorization / OAuth 2.1（PKCE）、Claude / Codex `mcpServers` JSON 导入导出、诊断 transcript，以及可搜索的工具列表（名称、描述、参数摘要，可展开完整 JSON Schema）。配置写入 profile 的 `cordis.patch.yml`，带 `# >>> dsh-session-map:mcp` 标记块。

### 改进

- 主按钮 / 选中分段按钮在深色主题下保持「浅色底 + 深色字」，悬停时不再被通用 hover 背景冲掉对比度。
- 工具详情优先读 `tools.schemas()`，带回参数 schema；数量已知但明细未到时给出明确的重启提示，不再误显示「需登录」空态。

### 内部

- 新增源码目录 `src/mcp-manager/`：`model.ts`、`host.ts`、`oauth.ts`、`client.ts` 与对应测试。
- 依赖增加 `yaml`，用于读写 patch 标记块。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 均通过：596 个用例通过，另有 16 个 Git 安全集成用例默认跳过。

## [0.6.0] — 2026-11-14

### 新增

- **用量统计**（Settings →「用量统计」）：从本机会话日志汇总出 GitHub 风格的贡献热力图，可切换指标（AI 改动行数 / Token / 对话轮次 / Agent 运行时长）和来源（全部 / 主会话 / 子代理），并给出最活跃月份、最活跃的一天、最长连续和当前连续天数。概览页有会话、轮次、运行时长、Token、缓存命中、工具调用六项汇总，以及一天中的活跃时段；明细页按项目、模型、工具、文件类型分别列表，附统计口径说明。时间范围可选近一年 / 半年 / 90 天 / 30 天 / 全部，日期按浏览器时区切分。规格见 [docs/usage-stats-spec.md](docs/usage-stats-spec.md)。

### 变更

- 左侧栏的「Git」入口默认隐藏。Git 工具窗口的面板仍然注册着，会话头的「Git」按钮（右侧栏一页式 Git）、输入框左侧的分支徽章和 Settings →「从 Git 克隆」都不受影响。想恢复的话，把 `src/git-workspace/window/index.ts` 里的 `SHOW_SIDEBAR_ENTRY` 改成 `true`。

### 内部

- 新增源码目录 `src/usage-stats/`：`model.ts`（日志折叠、行级 diff、聚合与热力图计算）、`scan.ts`（多帧 zstd 日志读取）、`cache.ts`（按文件的折叠缓存）、`host.ts`（后台扫描与 `/plugin-usage-stats/state` 路由）、`client.ts`、`view.ts`、`css.ts`。
- 会话日志是多帧 zstd：Node 的一次性解压只返回第一帧，流式解压又会报 `prefix_unknown`。所以读取器先按帧格式切分，再逐帧解压，并且每 12 ms 让出一次事件循环。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 均通过：576 个用例通过，另有 16 个 Git 安全集成用例默认跳过。

## [0.5.0] — 2026-11-08

### 新增

- **引用文件预览里的选中文本到对话**：右侧栏文件 tab（Markdown / 代码 / 纯文本）里选中文本后浮出「引用到对话」，点击把 **宿主机绝对路径 + 起止行号 + 源码原文** 插进当前会话输入框。首行是来源坐标 `绝对路径:起止行`：代码用围栏（信息行即来源坐标），Markdown / 纯文本用引用块并保留源码原格式。Markdown 预览的行号由「源码投影 → 选区匹配」得到（预览渲染的是 HTML）；内容上限 100 字：超出时在行边界截断、行号范围同步收窄到实际引用的行，并注明原文总字数；插入块以空行 + `---` 分割线 + 空行收尾，光标停在分割线下面隔一行处，接着写问题。规格见 [docs/quote-to-chat-spec.md](docs/quote-to-chat-spec.md)。

### 内部

- 新增源码目录 `src/quote-to-chat/`：`format.ts`（纯文本规则）、`project.ts`（DOM 可见文本投影）、`dom.ts`（行号解析）、`action.ts`（浮层组件）、`css.ts`、`index.ts`。
- 客户端 bundle 把 `react-dom` 声明为外置依赖（浮层用 `createPortal` portal 到 `document.body`），不内联第二份 React。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 均通过：494 个用例通过，另有 16 个 Git 安全集成用例默认跳过。

## [0.4.0] — 2026-11-07

0.3.0 只有会话图谱、分支徽章与「从 Git 克隆」。这一版把插件扩成「会话 + 能力 + 代码状态」三合一的界面。

### 新增

- **Git 工具窗口**（左侧栏 Git 图标打开，`main` 面板）：分支树（HEAD / 本地 / 远程，文件夹分组、搜索、检出、新建、删除、重命名、合并、变基）、带图线的提交日志（按分支 / 作者 / 日期 / 路径 / 文本或哈希过滤，分页、多选、右键菜单）、提交详情（信息、文件树、逐文件 diff）、本地更改面板（暂存 / 取消暂存 / 丢弃、写提交信息、修正上次提交、提交、提交并推送）、获取、更新（merge / rebase 二选一）、推送预览（提交清单 + 文件树 + force-with-lease）、stash 与 tag 控件。所有读写都通过 DSH 宿主的 `subprocess` 执行真实 `git`，不引入额外 git 库。
- **右侧栏一页式 Git**：`sidebar.right.pane.tab` 里的 Git 页，日志三列可调、并排 diff 两侧独立滚动且垂直 / 水平联动、推送预览三栏可调。
- **技能面板**：Settings →「技能」列出用户级与项目级技能；会话「技能」标签页只列当前会话真正能 `/` 调用的技能，并支持按路径过滤。
- **指令面板**：会话「指令」标签页按注入顺序列出会话会读到的 AGENTS.md，可在页内新建、编辑、删除（带只读预览）。
- **BTW 按钮**：会话运行时输入框左侧的 BTW，按当前进度分叉出一个只读会话（命名 `… · BTW`，侧栏行带气泡标记）并切过去，主任务在后台继续跑。
- 右栏标签菜单新增「关闭其他 / 关闭左侧 / 关闭右侧」。
- 会话头的「会话图谱」与「Git」开关在右栏已折叠时，首次点击会先把右栏展开。

### 改进

- **会话图谱的 fork 关系自愈**：新版 DSH 不再记录 fork 的父会话。图谱改为优先使用插件自己观察到的 `sessions.fork` 账本（落在宿主侧，跨页面 / 重启共享），其余按被复制的轮次前缀在同一工作目录内推断，再用宿主给的会话创建时间确定主干方向。
- 列表快照里缺 `turnOutline` 的会话改为按需读取，不再静默画成空树。
- 图谱与 Git 面板的交互细节：图线用斜线表示泳道切换、提交 / 分支树按层级缩进、并排 diff 提高滚动速度并做比例联动等。
- README 重写为产品总览 + 安装指南，并补上四张功能截图。

### 内部

- 源码按功能拆成 `src/session-map`、`src/git-workspace`、`src/skill-catalog`、`src/agent-instructions`、`src/btw`（`src/client` 更名为 `src/session-map`）。
- `pnpm typecheck`、`pnpm test`、`pnpm build` 均通过：448 个用例通过，另有 16 个 Git 安全集成用例默认跳过。
- 预构建产物 `lib/` 已随源码重建（安装方不执行安装期脚本）。

### 兼容性

- 仍按 DSH 0.2.x 的浏览器快照契约校准（`retainedBy.mainView`、`projectionValues.turnOutline` 等）。升级 DSH 大版本后若界面异常，先怀疑契约漂移。
- npm 包名保持 `@xiguazhiprince/dsh-session-map`；未 scoped 的 `dsh-session-map` 在 npm 上属于另一个作者。

## [0.3.0] — 2026-10-24

- 首次发布到 npm：会话图谱（轮次树画布、会话颜色与标签、当前会话树 / 全部会话、竖向 / 横向）、分支徽章、Settings →「从 Git 克隆」。

## [0.2.0] — 2026-10-18（tag `v0.2.0`，未发布到 npm）

- 轮次树改造：用户轮次成为节点，会话退成颜色与标签，fork 边从真正被继承的那一轮出发；长直链折叠。

## [0.1.0] — 2026-09-14（未发布）

- 仓库结构、`dsh.bundle` 层、`dsh.client` 声明与宿主半，图谱初版。
