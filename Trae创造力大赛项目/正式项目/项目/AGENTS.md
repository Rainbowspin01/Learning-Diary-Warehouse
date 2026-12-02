# AGENTS.md — 灯塔 Lighthouse

面向全体新生的校园事务助手原型，设计原点为视障新生。把校园通知变成「听得懂、办得完」的结构化任务卡。

**定位句**：「从视障新生的真实困境出发，为全体新生设计。无障碍不是附加功能，是设计底线。」

**人群口径**：只分「视障友好模式」与「标准模式」两档，不做人群登记；不宣称服务听障、肢体障碍人群，只在任务卡里如实提供相关线下办事信息。全站禁止「为视障、听障、肢体障碍同学设计」这类枚举式宣传表述。

## 项目形态

- **交付物**：单个自包含的 `Open/index.html`（HTML + 内联 CSS + 原生 JS，无构建、无依赖、无第三方库）。
- **硬约束**：必须能断网双击打开使用，因此**禁止**引入任何外部资源（CDN、图标库、字体、fetch 远程数据、模型 API）。
- **参考文档**：`灯塔项目需求分析报告.docx`（需求口径来源，产品名已统一为「灯塔 / Lighthouse」）。

## 技术栈规范

### 技术选型总表

| 层 | 选型 | 版本 / 约束 |
|---|---|---|
| 文档 | HTML5 | 单文件，`lang="zh-CN"`，UTF-8 |
| 样式 | 原生 CSS（Custom Properties） | 内联 `<style>`，无预处理器 |
| 脚本 | 原生 JavaScript | **ES5 语法 + 现代浏览器 API**，无框架无打包 |
| 图标 | 内联 SVG | `viewBox="0 0 24 24"`、`stroke-width` 1.5–1.8、`currentColor`、`aria-hidden="true"` |
| 字体 | 系统字体栈 | `--font-body`，不加载 Web Font |
| 状态持久化 | `localStorage` | 3 个键，try/catch 静默降级到内存 |
| 路由 | Hash 路由 | `#/name`、`#/task/:id` |
| 构建 / 测试 | 无 | 仅 `node --check` |

### CSS 能力边界

**允许**

- CSS Custom Properties（`:root` 定义令牌，主题用属性选择器覆盖）
- Flexbox、Grid（含 `minmax()`、`repeat(auto-fill, …)`）
- `@media` 断点、`prefers-reduced-motion`、`prefers-color-scheme`
- `:focus-visible`、`[tabindex="-1"]:focus`
- `<details>` / `<summary>`（原生折叠）
- `transition`（仅颜色与位移）

**禁用**

- `@import`、`@font-face`、任何外部 `url()` 资源
- CSS 预处理器语法（嵌套、`&`、变量以外的 mixin）
- 用 `::before` / `::after` 承载关键内容（关键内容必须可被读屏读到）

**断点现状**：仅 3 个 —— `min-width: 820px`、`max-width: 480px`、`max-width: 360px`。新增时沿用同一像素体系，不引入新断点值。

**颜色规范**：所有颜色必须来自 `var(--color-*)`。**唯一例外**：主题色卡需展示真实色值（`swatchCell()` 的 `color` 参数）。

**色系锁定（不得偏离）**：

| 角色 | 令牌 | 值 | 用法 |
|---|---|---|---|
| 页面底 | `--color-page` | `#FFFBEB` | 米白，由浅色基调切换 |
| 卡片底 | `--color-card` | `#FFFFFF` | 与页面底拉开层次 |
| 主色 | `--color-primary` | `#9A3412` | 链接、按钮、小字强调、芯片填充 |
| 点缀 | `--color-accent` | `#B45309` | **仅限**大号加粗标题（`.task-name` / `.home-entry-title` / `.group h2`）与卡片 hover 描边 |
| 正文 | `--color-text` | `#1A1714` | 正文黑 |
| 次要 | `--color-text-muted` | `#57534E` | 所有小字与次要文字，**不得更浅** |
| 朗读高亮 | `--color-highlight` | `#F5EBD9` | 朗读中对当前段落铺底；卡片 `:active` 态 |
| 禁用 | `--color-disabled-bg` / `--color-disabled-text` | `#E7E0D2` / `#57534E` | 禁用按钮组合 |

**对比度硬指标**：正文与次要文字 ≥ 4.5:1，大字（≥24px 或 ≥18.66px 且加粗）≥ 3:1。禁用 `#9C958A` 这类浅灰承载任何文字。`viewport-check.js` 会遍历全部文字节点实测对比度。

### JS 语言与 API 边界

**语法层（严格 ES5）** —— 保持与现有代码一致：

- 只用 `var` + `function` 声明
- 禁 `let` / `const` / 箭头函数 / 模板字符串 / `class` / 展开运算符 `...` / 可选链 `?.` / 空值合并 `??`

**API 层（允许现代浏览器 API）** —— 代码已在用，无兼容包袱：

- 允许：`Object.assign`、`Array.prototype.forEach` / `forEach.call` / `some` / `indexOf`、`Element.closest()`、`matchMedia()` + `addEventListener('change')`、`localStorage`、`speechSynthesis` / `SpeechSynthesisUtterance`、`SpeechRecognition || webkitSpeechRecognition`、`<dialog>` + `showModal()`、`hashchange` / `scroll`（`{ passive: true }`）/ `keydown` / `pagehide`
- 禁用：`fetch` / `XMLHttpRequest` / `WebSocket` / 动态 `import()` / Service Worker / `eval` / `new Function`

**能力检测**：所有可选 API（语音、剪贴板、`matchMedia`）必须先 `if` 检测再用；不支持时**降级为可用的文字说明**，不能只隐藏入口。

**文件规模护栏**：单文件当前 3929 行。`Open/index.html` 已超过约 2500 行的评估线，但「单文件可双击打开」是不可动摇的硬约束，暂不拆分；后续新增功能需优先复用现有渲染函数与令牌。

### 验证工具链

唯一验证手段：

```powershell
node scripts/validate.js       # 22 项规范校验，退出码 0 = 全通过
node scripts/viewport-check.js # 移动端视口实测（CDP 真实窄屏，退出码 0 = 全通过）
node --check                   # 单独语法检查（validate.js 已内置）
```

**不引入** npm 依赖、linter、formatter、测试框架、CI —— 「零外部依赖、断网可用」是产品硬约束，工具链不能破坏它。`scripts/` 下的脚本一律只用 Node 内置模块实现（`viewport-check.js` 额外依赖本机已安装的 Chrome，缺失时以退出码 2 明确提示，不静默跳过）。

## 目录

```
项目/
├─ AGENTS.md                      # 本文件（项目规范来源）
├─ 灯塔项目需求分析报告.docx      # 需求分析报告（勿改）
├─ Open/index.html                # 全部前端代码（唯一需要改的文件）
├─ scripts/
│  ├─ validate.js                 # 规范校验脚本（零依赖，22 项检查）
│  ├─ viewport-check.js           # 移动端视口实测（CDP 真实窄屏，零依赖）
│  └─ serve.js                    # 本地静态预览服务器（零依赖）
├─ package.json                   # 零依赖，仅声明 scripts（无 dependencies）
├─ .gitignore
└─ .trae/documents/               # 计划与规格文档
```

### 标准命令

```powershell
node scripts/validate.js       # 规范校验（22 项），退出码 0 = 全通过
node scripts/serve.js          # 本地预览 http://localhost:4173/
node scripts/viewport-check.js # 移动端视口实测（320/360/375/414/1280 × 7 路由）
```

两者均为**零依赖**（仅用 Node 内置模块），可直接用 `node` 执行，无需 `npm install`。

## Open/index.html 结构

单文件内分区（按出现顺序）。**行号随改动漂移，以函数名 / 元素 id 定位为准**。

| 区段 | 位置（约） | 内容 |
|---|---|---|
| `<style>` | L13–656 | 令牌 + 三套主题 + 全部样式 |
| `:root` | L14–85 | 设计令牌：颜色 / 排版 / 间距 / 圆角 / 动效 / 尺寸 / 描边 / 移动端安全区与触控令牌 |
| `html[data-contrast="high"]` | L87–106 | 高对比模式变量覆盖 |
| `html[data-theme="dark"]` | L108–127 | 深色模式变量覆盖（页面深底、卡片稍浅一档） |
| 移动端适配层 | L530–655 | `@media (max-width: 480px / 360px)`、`@media (hover: none)`、自绘 radio |
| `<body>` | L658–742 | skip-link → header（品牌 + 语音导览 + 汉堡按钮）→ aside 侧边栏 → main → dialog → status 区 |
| `<script>` | L744–1937 | 数据 → 工具函数 → 视图渲染 → 路由 → 事件 |

### JS 内部分区（约）

| 区段 | 位置（约） | 关键符号 |
|---|---|---|
| 常量与数据 | L750–1067 | `STORE_KEY` / `DONE_KEY` / `SEEN_KEY`、`SAFETY_RE`、`CLARIFY_ORDER`、`QQ_LABELS`、`DEFAULTS`、`LIGHT_BASES`、`DARK_BASES`、`GROUPS`、`TASKS`、`EN_TASKS`、`FAQ` |
| 工具函数 | L789+ | `store()` `load()` `forget()` `esc()` `pad()` `T()` `loc()` `isEn()` `applyTheme()` `applySettings()` `applyLanguage()` |
| 语音与无障碍 | L784–1187 | `speechOK` `SpeechRec` `describeScreen()` `speak()` `readText()` `startVoiceInput()` |
| 视图渲染 | L1305+ | `renderHome()` `renderTasks()` `renderFaq()` `renderHelp()` `renderTask()` `renderTheme()` `renderClarify()` `renderFallback()` `renderSettings()` `choiceGroup()` `swatchCell()` |
| 路由 | L1614–1870 | `go(hash)` `route()` `updateNavActive()` |
| 事件绑定 | L1871–1936 | `main` 上委托 `submit` / `click` / `change`，`window` 上 `hashchange` / `scroll` / `pagehide` / `keydown` |

### 关键数据

| 变量 | 用途 |
|---|---|
| `TASKS` | 8 张任务卡中文全量数据 |
| `EN_TASKS` | 英文数据（**目前仅 `online-checkin` 完整**，其余只有 title/verdict/tags） |
| `GROUPS` | 4 个流程分组：到校前 / 到校当天 / 开学第一周 / 随时求助 |
| `FAQ` | 5 条办事问答（`q` / `qEn` / `a` / `aEn` / `taskId`） |
| `LIGHT_BASES` / `DARK_BASES` | 主题基调各 8 组（页面色 + 卡片色 + 次级面） |
| `DEFAULTS` | 显示偏好默认值 |
| `STORE_KEY` / `DONE_KEY` / `SEEN_KEY` | localStorage 键：设置 / 步骤勾选 / 已了解状态 |

任务卡字段：`title / category / verdict / steps[] / materials[] / time / location / contacts / notes / access / updated / sources[] / tags[]`。

### 路由（hash）

`#/home` 首页 · `#/tasks` 任务卡列表 · `#/task/:id` 任务详情 · `#/faq` 办事问答 · `#/help` 求助渠道 · `#/clarify` 澄清 · `#/fallback` 安全回退 · `#/settings` 显示设置 · `#/theme` 主题设置

## 不可违反的规则

1. **零外部依赖**：所有图标用内联线性 SVG（`stroke-width` 1.5–1.8、`currentColor`），不引图标库。
2. **输出转义**：所有动态文本过 `esc()`；用户输入绝不拼接进 HTML。
3. **样式只用令牌**：新样式一律引用 `var(--color-*)` / `var(--space-*)` / `var(--text-*)`，不写死颜色和尺寸（唯一例外：主题色卡需展示实际颜色值）。
4. **配色语义层**：区分 `--color-page`（页面底）与 `--color-bg`（卡片底）两套，配合 `--color-page-text` 与 `--color-text`；深浅色切换靠 `data-theme` + `applyTheme()` 动态注入。
5. **无障碍硬指标**：
   - 触控目标 ≥ 48px；正文行高 ≥ 1.7。
   - 选中态不能只靠颜色表达，必须同时有文字或图形标识（如侧边栏：左侧竖条 + 浅底 + 文字加粗）。
   - 焦点可见（`:focus-visible`），路由切换后焦点落到 `h1`（`tabindex="-1"`）。
   - 状态播报用 `statusEl` + `aria-live`。
   - 尊重 `prefers-reduced-motion`；支持 `prefers-color-scheme`（跟随系统）。
6. **数据边界**：全部内容为**示范数据**，联系方式不得出现真实手机号；不采集任何个人信息，不上传任何数据。
7. **信息架构克制**：首页只放功能入口；不做社交、商城、排行、私信、统计图表等无关模块。
8. **中英双语**：新增文案必须同时给中文与英文（`T('中文', 'English')`），静态 HTML 上用 `data-en="..."` 属性。
9. **移动端适配**：小屏（≤480px）必须单列流式、无横向滚动；触控目标 ≥ 44×44px；**不得禁止用户缩放**。

## 移动端适配规范

**视口**：`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`。

> **不得加入 `user-scalable=no` / `maximum-scale=1`。** 本项目核心用户为视障与低视力用户，禁止缩放会直接剥夺其放大页面的能力，与产品目的冲突。折中做法是：小屏默认即为最优布局，用户无需缩放即可看清，同时保留放大能力。
> `viewport-fit=cover` + `env(safe-area-inset-*)`（令牌 `--safe-top/right/bottom/left`）保证内容自动填充屏幕宽度并避开刘海与home 指示条。

**移动端令牌**（`:root` 内定义，≤480px 时由媒体查询覆写）：

| 令牌 | 值 | 用途 |
|---|---|---|
| `--safe-top/right/bottom/left` | `env(safe-area-inset-*, 0px)` | 安全区内边距 |
| `--touch-target-min` | `44px` | 移动端最小触控目标 |
| `--input-font-mobile` | `max(16px, var(--text-base))` | 输入框字号。iOS Safari 对 <16px 的输入框会自动放大导致布局错乱 |
| `--sidebar-width-mobile` | `82vw` | 窄屏侧边栏抽屉宽度 |

**断点**：`max-width: 480px` 为手机主断点，`max-width: 360px` 为超窄屏补充（iPhone SE / 320px）。**不得新增断点值**（`validate.js` 的 `BREAKPOINT` 规则只允许 820/480/360）。

**≤480px 下的固定改造点**（新增元素必须同样遵守）：

- 页眉纵向堆叠（`.site-header` → `flex-direction: column`）；页眉按钮等分铺满
- 表单字段行 `.field-row` 由「标签列 + 值列」双列改单列
- 求助渠道 `.qq-list` 横向按钮组改纵向铺满
- 步骤条 `.step` 由三列改两列，操作按钮独占一行
- 主题色卡 `.swatch-grid` 固定 3 列
- 侧边栏抽屉宽度 `82vw`，覆盖层 `.sidebar-mask` 层级 45
- 输入框字号锁 16px；长字段右留白 `--input-pad-end` 收窄为 92px
- `@media (hover: none)` 清除触摸设备上的 `:hover` 残留态
- `.group` 使用 `content-visibility: auto` 降低移动端首屏渲染开销

**自绘 radio**：原生 `input[type=radio]` 不支持伪元素扩展点击区，`.choice input` 采用 `appearance: none` + `::after` 绘制 24px 视觉圆点，控件本身保持 44×44 以满足触控目标。

**验证**：`node scripts/viewport-check.js` 用 CDP 在 320 / 360 / 375 / 414 / 1280 五个视口逐路由测量横向溢出、内容裁切、触控目标尺寸、输入框字号与媒体查询生效情况。改动布局后必须运行。

## 代码约定

技术栈边界见「技术栈规范」，这里只讲**代码怎么组织**：

- 视图函数命名 `renderXxx()`，返回 HTML 字符串；统一由 `route()` 注入 `main.innerHTML`。
- 新页面 = 加 `renderXxx()` + 在 `route()` 里加分支 + 在 `renderHome()`/侧边栏加入口。
- 设置项通过 `choiceGroup(name, legend, options)` 生成，`name` 必须同时存在于 `DEFAULTS`，否则不会生效。
- 切换 `themeMode` 或 `lang` 这类会改变**页面结构**的选项后，需要 `route()` 重渲染（仅 `applySettings()` 不会更新 DOM）。
- 事件尽量用 `main` 上的委托（`submit` / `click` / `change`），少绑散落的单点监听。
- 动态文本一律 `esc()`；用户输入绝不拼接进 HTML。

## 未来扩展（预留接口位）

> 以下为**预留约定，当前未实现**。实现任一条前，先回头更新本节。

- **后端形态**：若未来接轻量 API，选 Node.js + Express（或 Fastify），静态 JSON 数据文件；禁止数据库与运行时大模型。
- **前后端共享层**：检索 / 评分逻辑必须抽到独立 `src/search.js`（CommonJS + UMD），服务端 `require`、前端构建时内联，保证在线与离线结果一致。
- **前端接入方式**：`fetch` 仅允许对**同源** API 使用；失败必须自动降级到内联数据（不得让用户看到报错死路）；不得引入跨域 CDN。
- **API Key 管理**：任何模型 Key 只允许存在后端，不得写入 `Open/index.html`。
- **数据边界继承**：后端同样不得记录查询文本、不得落库个人数据。

## 改完必须自查

```powershell
node scripts/validate.js       # 22 项机械校验，退出码 0 = 全通过
node scripts/viewport-check.js # 移动端视口实测，退出码 0 = 全通过（改动布局后必跑）
```

再逐项确认：

1. 侧边栏顺序：首页 → 到校前 → 到校当天 → 开学第一周 → 随时求助 → AI 办事问答 →（分隔线）显示设置 → 主题设置。
2. 主题：浅色/深色各 8 组色块；「跟随系统」时色卡收起，固定米白（浅）/深黑（深）。
3. 深色模式页面深底、卡片仅比页面浅一档；文字为浅色。
4. 任务卡 8 张字段完整（`steps / materials / time / location / contacts / notes / access / sources`）。
5. 朗读顺序：标题 → 结论 → 材料 → 地点 → 无障碍 → 时间 → 找谁 → 步骤。
6. 键盘可达、焦点可见、状态播报正常。
7. 浏览器实测：`node scripts/serve.js` 后逐路由点开，确认无控制台报错、路由跳转正常。
8. 移动端实测：≤480px 单列、无横向滚动、触控目标 ≥44px、输入框字号 ≥16px、桌面端（1280px）布局未受影响。

## 已知待补

- `EN_TASKS` 仅 `online-checkin` 完整，其余 7 张新字段在英文模式下回退中文。
- 任务 ID 仍为前端自有命名（`pickup/dorm/...`），与报告里的 `accessible-pickup` 等未统一。
- 检索仍是标题 + tags 子串匹配，未升级为 FR-03 的加权评分模型（0.72 / 0.12 / 0.50 阈值）。
- 后端轻量 API、对话式问答智能体尚未实现（当前问答为静态 FAQ）。
