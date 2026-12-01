# 优化 AGENTS.md：新增「技术栈规范」章节

## Summary

对项目根目录的 `AGENTS.md` 做一次结构优化，并新增一章**技术栈规范**，把当前单文件栈（HTML + 内联 CSS + 原生 JS）的技术选型、允许/禁用的语法与 API、验证手段写死；同时为未来的轻量 API / 后端预留一个接口位（只写约定，不写实现）。

用户已确认的两项口径：
1. 技术栈规范只固化**当前栈**，并在「未来扩展」小节为后端留出技术选型约定位，前端不引入任何相关代码。
2. 把原「代码约定」里"ES5 风格"的口径**放宽为「ES5 语法 + 现代浏览器 API」**——语法层继续禁 `let/const`/箭头函数/模板字符串，但明确允许 `Object.assign`、`Array.prototype.forEach`、`<dialog>`/`showModal()`、`closest()`、`matchMedia` 等已在代码中使用的现代 API，消除文档与代码的现状矛盾。

本次改动**只动 `AGENTS.md` 一个文件**，不改 `Open/index.html`。

## Current State Analysis

### 现有 AGENTS.md 结构（96 行）

| 章节 | 行 | 性质 |
|---|---|---|
| 标题 + 项目形态 | 1–9 | 项目约定 |
| 目录 | 11–19 | 项目约定 |
| Open/index.html 结构（分区表 / 关键数据表 / 路由） | 21–49 | **事实索引**（偏技术栈，但未成体系） |
| 不可违反的规则 | 51–65 | 规则约束 |
| 代码约定 | 67–73 | 约定（与实际代码有矛盾） |
| 改完必须自查 | 75–89 | 流程 |
| 已知待补 | 91–96 | 状态 |

**问题**：现有文档把「项目形态」「结构索引」「规则」「约定」混排，缺少一章能让执行者一眼判断"能不能用这个东西"的**技术选型与能力边界**（例如：可以用 grid 吗？可以用 `?.` 吗？`fetch` 到底禁不禁？）。

### 代码实测事实（勘察结论，均来自 `Open/index.html` 1685 行）

**HTML**
- `<!DOCTYPE html>`、`<html lang="zh-CN">`（L2）
- `<meta charset="utf-8">`、`<meta name="viewport" content="width=device-width, initial-scale=1">`、`<meta name="color-scheme" content="light">`（L4–6）
- 单一 `<style>`（L8–496）+ 单一 `<script>`（L~588 起），无外部 `<link>`/`<script src>`
- `<dialog id="clear-dialog" class="confirm">`（L575）、`showModal()`（L1612）

**CSS（实际用到的能力）**
- CSS 自定义属性：`:root`（L9–60）共 40+ 令牌；`html[data-contrast="high"]`（L64–82）、`html[data-theme="dark"]`（L84–104）两组覆盖
- Flexbox：`.site-header`、`.header-actions`、`.nav-item`、`.task-tags`、`.swatch-cell` 等
- Grid：`.stack`（L208）、`.task-list`（L244）、`.home-nav`（L269）、`.faq-list`（L262）、`.swatch-grid`（`repeat(auto-fill, minmax(72px,1fr))` L335）、`.field-row`（`5.5em minmax(0,1fr)` L409）、`.step`（L388）
- 响应式断点：`@media (min-width: 820px)`（L61）、`@media (max-width: 480px)`（L402）、`@media (max-width: 360px)`（L133/157/415）
- 无障碍媒体查询：`@media (prefers-reduced-motion: reduce)`（L493）
- `:focus-visible`（L125）、`[tabindex="-1"]:focus`（L129）
- `<details>/<summary>`（L1211 FAQ）
- 颜色全部走变量，**唯二例外**：色卡 `swatchCell()` 需展示真实色值（L1332）

**JS（语言与 API 事实）**
- 语法：全文 0 处 `let`/`const`/箭头函数/模板字符串（grep 无匹配）；统一 `var` + `function` 声明
- 已在用的现代 API：
  - `Object.assign`（L920、L924、L1666）
  - `Array.prototype.forEach.call` / `.forEach` / `.some` / `.indexOf`（L988、L1035、L1069、L1521、L1576、L1698、L1719）
  - `element.closest()`（L1746 侧边栏、L1616 等）
  - `matchMedia('(prefers-color-scheme: dark)')` + `addEventListener('change')`（L945、L1769）
  - `localStorage`（L630–641，含 try/catch 静默降级到内存对象）
  - `speechSynthesis` / `SpeechSynthesisUtterance`（L624、L1044、L1058）
  - `SpeechRecognition || webkitSpeechRecognition`（L625）
  - `<dialog>.showModal()`（L1612）
  - `hashchange` / `scroll`（`{passive: true}`）/ `keydown` / `visibilitychange` 事件
  - `passive: true` 的 scroll 监听（L1760）
- 路由：hash 路由 + `route()` 统一渲染（L1458），`go(hash)`（L1454）
- 状态持久化：`STORE_KEY='qingxing.settings.v1'` / `DONE_KEY='qingxing.steps.v1'` / `SEEN_KEY='qingxing.seen.v1'`（L590–592）

**工具链现状**
- 无 `package.json`、无 `node_modules`、无 linter/formatter 配置、无测试文件、无构建脚本
- `node --check` 语法检查是目前唯一的自动化验证手段（AGENTS.md 已记录抽 `<script>` 内容的做法）

**待补状态**（现有 AGENTS.md 已知待补 4 项，保持不变）
- `EN_TASKS` 仅 `online-checkin` 完整
- 任务 ID 未与报告统一（`pickup/dorm/...` vs `accessible-pickup/...`）
- 检索仍是子串匹配，未升级 FR-03 加权评分
- 后端 API / 对话式智能体未实现

## Proposed Changes

**唯一改动文件**：`d:\studying\Trae创造力大赛项目\正式项目\AGENTS.md`（原地重写，保持 Markdown）

### 变更 1：新增 `## 技术栈规范` 章节（插在「Open/index.html 结构」之前）

内容基于上面勘察到的**真实代码事实**，逐项写清"能用什么 / 不能用什么"：

**A. 技术选型总表**

| 层 | 选型 | 版本/约束 |
|---|---|---|
| 文档 | HTML5 | 单文件，`lang="zh-CN"`，UTF-8 |
| 样式 | 原生 CSS（Custom Properties） | 内联 `<style>`，无预处理器 |
| 脚本 | 原生 JavaScript | ES5 语法 + 现代浏览器 API，无框架无打包 |
| 图标 | 内联 SVG | `viewBox="0 0 24 24"`、`stroke-width` 1.5–1.8、`currentColor`、`aria-hidden="true"` |
| 字体 | 系统字体栈 | `--font-body`，不加载 Web Font |
| 状态 | `localStorage` | 3 个键，try/catch 降级到内存 |
| 路由 | Hash 路由 | `#/name`、`#/task/:id` |
| 构建/测试 | 无 | 仅 `node --check` |

**B. CSS 能力边界**（新增小节）
- 允许：Custom Properties、Flexbox、Grid（含 `minmax()` / `repeat(auto-fill, …)`）、`@media` 断点、`prefers-reduced-motion` / `prefers-color-scheme`、`:focus-visible`、`<details>/<summary>`、`transition`（仅颜色与位移）
- 禁���：`@import`、CSS 预处理器语法、伪元素图标字符、`::before/::after` 承载关键内容、任何 `@font-face`、任何外部 `url()` 资源
- 断点现状：仅 3 个（820 / 480 / 360），新增时沿用同一像素断点体系，不再引入新断点值
- 颜色规范：**所有**颜色必须来自 `var(--color-*)`；唯一例外是主题色卡需展示真实色值（`swatchCell()` 的 `color` 参数）

**C. JS 语言与 API 边界**（新增小节，替换原「代码约定」里含糊的"ES5 风格"表述）
- **语法层（严格 ES5）**：只用 `var` + `function` 声明；禁 `let` / `const` / 箭头函数 / 模板字符串 / 类 / 展开运算符 / 可选链 `?.` / 空值合并 `??`；保持与现有 1685 行代码一致
- **API 层（允许现代浏览器 API）**，因为代码已在用且无兼容包袱：
  - 允许：`Object.assign`、`Array.prototype.forEach/forEach.call/some/indexOf`、`Element.closest()`、`matchMedia()` + `addEventListener('change')`、`localStorage`、`speechSynthesis` / `SpeechSynthesisUtterance`、`SpeechRecognition || webkitSpeechRecognition`、`<dialog>` + `showModal()`、`hashchange` / `scroll({passive:true})` / `keydown` / `visibilitychange`、`history` 无关
  - 禁���：`fetch` / `XMLHttpRequest` / `WebSocket` / `import()` / 动态 `import()` / Service Worker / `eval` / `new Function`
  - 能力检测：所有可选 API（语音、剪贴板、matchMedia）必须先 `if` 检测再用，且不支持时**降级为可用的文字说明**，不能只隐藏入口
- **文件规模护栏**：单文件当前 1685 行；`Open/index.html` 超过约 2500 行时，应评估是否拆分（因硬约束"单文件可双击打开"不可变，拆分仅在"仍能单文件交付"前提下讨论）

**D. 验证工具链**（新增小节）
- 唯一命令：`node --check`（抽出 `<script>` 内容临时校验，校验后删除临时文件）
- 明确写出**不引入** npm 依赖、linter、测试框架、CI——因为"零外部依赖、断网可用"是产品硬约束

### 变更 2：新增 `## 未来扩展（预留接口位）` 章节（插在「已知待补」之前）

只写约定，不写实现：
- **后端形态**：若未来接轻量 API，选 Node.js + Express（或 Fastify），静态 JSON 数据文件，禁止数据库与运行时大模型
- **前后端共享层**：检索/评分逻辑必须抽到独立 `src/search.js`（CommonJS + UMD），服务端 `require`、前端构建时内联，保证在线/离线结果一致
- **前端接入方式**：`fetch` 仅允许对**同源** API 使用；失败必须自动降级到内联数据（不得让用户看到报错死路）；不得引入跨域 CDN
- **API Key 管理**：任何模型 Key 只允许存在后端，不得写入 `Open/index.html`
- **数据边界继承**：后端同样不得记录查询文本、不得落库个人数据
- 明确标注：以上为**预留约定，当前未实现**

### 变更 3：重写「代码约定」章节，消除与代码的矛盾

把原 4 条改为分层表述，与新增的 C 小节呼应但不重复（约定讲"怎么组织"，技术栈讲"能用什么"）：
- 视图函数命名 `renderXxx()`，返回 HTML 字符串，由 `route()` 统一注入 `main.innerHTML`
- 新页面 = 加 `renderXxx()` + 在 `route()` 加分支 + 在 `renderHome()`/侧边栏加入口
- 设置项必须通过 `choiceGroup(name, legend, options)` 生成，且 `name` 必须存在于 `DEFAULTS`
- 切换 `themeMode` / `lang` 等**改变页面结构**的选项后必须 `route()` 重渲染（仅 `applySettings()` 不会更新 DOM）
- 动态文本一律 `esc()`；用户输入绝不拼接进 HTML

### 变更 4：优化现有章节顺序与措辞（不改实质内容）

新章节顺序（更符合读者路径）：
1. 项目形态 → 2. **技术栈规范**（新增） → 3. 目录 → 4. Open/index.html 结构 → 5. 不可违反的规则 → 6. 代码约定（重写） → 7. **未来扩展（预留接口位）**（新增） → 8. 改完必须自查 → 9. 已知待补

同时：
- 「Open/index.html 结构」里的行号改为**相对准确的区间**（实测：CSS L8–496、数据 L588–914、JS 工具函数 L629 起、渲染函数 L1145 起、事件 L1543 起、总行数 1685），并标注"行号随改动漂移，以函数名定位为准"
- 「关键数据」表补 `EN_TASKS` / `FAQ` 字段说明时补上 `q/qEn/a/aEn/taskId`
- 「已知待补」保留 4 条原文不变

### 不做的事
- 不改 `Open/index.html`（哪怕只调语法风格）——用户本轮只要文档
- 不新建 package.json / lint 配置 / 测试文件
- 不实现任何后端代码
- 不删除现有「不可违反的规则」中的任何一条（8 条全部保留，仅在必要处补一句指向上新技术栈章节）

## Assumptions & Decisions

1. **口径一（已确认）**：技术栈章节覆盖当前栈 + 为后端留接口位，不完整展开后端技术栈。
2. **口径二（已确认）**：放宽为「ES5 语法 + 现代浏览器 API」，即语法严格、API 放开。
3. 章节顺序调整属于文档重组，不改变任何既有技术决策。
4. 行号引用一律标注"约"并附函数名，避免后续漂移造成误导。
5. AGENTS.md 保持中文（与项目当前语言、用户沟通语言一致）。
6. 本轮**不**因为放宽 API 口径就回头改 `index.html` 的任何现代 API 用法。

## Verification Steps

1. **文档结构核对**：确认 AGENTS.md 章节顺序为 1→9（见变更 4），无重复章节、无空章节。
2. **与代码事实逐条比对**（抽样复核，防止文档写虚）：
   - CSS：确认 `Open/index.html` 中确实只存在 3 个 `@media` 断点值（820/480/360），无 `@import`、无 `@font-face`、无外部 `url()`
   - JS：确认全文仍无 `let`/`const`/箭头函数/模板字符串（`Grep` 模式 `\b(let|const)\s|\=>|\`` 无匹配）
   - 确认代码中确实存在 `Object.assign`、`closest(`、`matchMedia(`、`showModal(`，与「允许清单」一致
   - 确认全文无 `fetch(`、`XMLHttpRequest`、`eval(`，与「禁用清单」一致
3. **矛盾消除核对**：原「代码约定」不再出现与实际代码矛盾的"ES5 风格"笼统表述；新表述能在文中指出 `Object.assign` / `<dialog>` 为允许项。
4. **保留性核对**：原「不可违反的规则」8 条一条不少；原「已知待补」4 条一字不改；原自查清单 6 条仍在。
5. **Markdown 渲染检查**：表格列数对齐、代码块闭合正确、标题层级不跳级（`##` → `###` → `####`）。
6. **最终确认**：本轮除 `AGENTS.md` 外无任何文件被修改（用 `git status` 或文件时间戳确认）。
