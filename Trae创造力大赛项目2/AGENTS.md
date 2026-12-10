# AGENTS.md · 知境 AI（MINDSPACE AI）

面向在本仓库工作的 AI / 人类协作者。**动手前先读第 2 节的权威文档**，本文件只做浓缩与约束，不替代需求与设计文档。

> 校准基线：2026-12-07 · 与代码 `server.js`、`frontend/`、`data/` 逐项核对；不一致时以代码 + 需求文档 V1.1 为准，并回写本文件。

---

## 1. 项目概览

| 项 | 内容 |
| --- | --- |
| 产品名 | 知境 AI（MINDSPACE AI） |
| 赛事 | TRAE AI 全国大学生创造力大赛 · 学习科研赛道 · 个人参赛 |
| 形态 | Web 全栈应用（单进程 Node 服务 + 静态前端 + SQLite 缓存） |
| 一句话 | 把零散知识变成可视化的知识星图，把科学发展变成可交互的时间轴，并让两者双向联动 |
| 双模块 | **知识星球**（结构：知识点 = 星球，关系 = 星轨）／**科研时光机**（时间：横向轨道 + 年代刻度） |
| 当前阶段 | **P0 主链路已实机可用**：主题输入 → 真实 AI 两步生成 → SQLite 缓存 → 星图 / 时间轴渲染 → 双向穿越 → AI 追问。PDF 解析、服务端分享、匿名会话、自动化测试与正式部署仍未实现 |

核心闭环：`知识星球节点 →（穿越历史）→ 科研时光机 →（探索相关知识）→ 知识星球`。

已实现与未实现的完整清单见第 9 节；验收证据见 `验收/知境AI_功能验收测试报告_V1.0.docx`。

---

## 2. 权威文档（信息优先级从高到低）

1. [02_知境AI_需求文档_V1.0.docx](file:///d:/studying/Trae%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B%E9%A1%B9%E7%9B%AE2/%E9%9C%80%E6%B1%82/02_%E7%9F%A5%E5%A2%83AI_%E9%9C%80%E6%B1%82%E6%96%87%E6%A1%A3_V1.0.docx) — F-01～F-16、P-01～P-04、NFR-01～17、边界条件、验收 AC-F-xx；**含第 12 章「V1.1 需求对齐与变更记录」**。冲突时以本文档为准。
2. [知境AI_UI设计文档_V1.0.docx](file:///d:/studying/Trae%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B%E9%A1%B9%E7%9B%AE2/ui%E6%96%87%E6%A1%A3/%E7%9F%A5%E5%A2%83AI_UI%E8%AE%BE%E8%AE%A1%E6%96%87%E6%A1%A3_V1.0.docx) — 设计 Token、双端布局、状态矩阵、错误码文案、可访问性、术语表。**改任何 UI 必须遵守。**
3. [03_知境AI_开发文档_V1.0.docx](file:///d:/studying/Trae%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B%E9%A1%B9%E7%9B%AE2/%E9%9C%80%E6%B1%82/03_%E7%9F%A5%E5%A2%83AI_%E5%BC%80%E5%8F%91%E6%96%87%E6%A1%A3_V1.0.docx) — 技术栈、目录、数据结构、接口、AI 输出契约、PDF 方案、部署；**含第 18 章「V1.1 实机架构与运维手册」**（实机接口、部署、调试、FAQ）。
4. [01_知境AI_项目计划_V1.0.docx](file:///d:/studying/Trae%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B%E9%A1%B9%E7%9B%AE2/%E9%9C%80%E6%B1%82/01_%E7%9F%A5%E5%A2%83AI_%E9%A1%B9%E7%9B%AE%E8%AE%A1%E5%88%92_V1.0.docx) — 里程碑与排期。
5. `frontend/` + `server.js` — 已实现代码，是现状事实来源，但**不是需求的来源**。

文档标注约定：`[规则]` 官方要求、`[PRD]` 需求既定、`[建议]` 可调整、`[TBD]` 待定（TBD-03 模型/密钥、TBD-04 部署域名、TBD-06 保留 30 天、TBD-12 测试设备；TBD-05 预置主题已关闭 = 「深度学习」）。

---

## 3. 目录结构

```
d:\studying\Trae创造力大赛项目2\
├─ AGENTS.md                  本文件
├─ server.js                  零依赖 Node HTTP 服务（接口 + 静态托管 + SQLite 缓存 + 模型调用）
├─ .env                       本地密钥与配置（AI_API_KEY / AI_BASE_URL / AI_MODEL / PORT），不入库
├─ .gitignore                 忽略 .env、data/*.db 等
├─ 需求\                      01 项目计划 / 02 需求文档 / 03 开发文档（.docx）
├─ ui文档\                    UI 设计文档 + 两张参考图
├─ 验收\                      知境AI_功能验收测试报告_V1.0.docx
├─ data\
│  ├─ mindspace.db            SQLite 缓存（graphs / timelines 两张表，运行时生成，可删重建）
│  ├─ seed-graphs.json        预置星图种子（深度学习 16 节点）
│  └─ seed-timelines.json     预置时间轴种子（深度学习 7 事件；缓存中已存在 10 事件版本时不会被覆盖）
└─ frontend\                  静态前端（无构建、无依赖，由 server.js 同域托管）
   ├─ index.html              首页（P-01 初始态 / 模块入口）
   ├─ knowledge-sphere.html   知识星球（P-01 结果态 + P-02 详情面板）
   ├─ knowledge-list.html     星图列表替代视图（F-04）
   ├─ timeline.html           科研时光机（P-03 + P-04）
   ├─ profile.html            我的（F-14 历史 / 隐私）
   ├─ share.html              只读分享（F-16 前端只读视图，无服务端令牌）
   ├─ not-found.html          链接失效（404）
   ├─ degraded-demo.html      预置数据展示页（F-15 状态演示）
   ├─ design-system.html      设计系统页（交付物 D-01）
   ├─ login.html              登录页（⚠ 超出 PRD 范围，见 6.4）
   ├─ agent.html              Agent 工作区（⚠ 超出 PRD 范围，见 6.4）
   ├─ mindspace-pages.html    页面导航（开发便利页，非产品页面）
   ├─ project-pages.html      页面导航（开发便利页，非产品页面）
   └─ assets\
      ├─ mindspace.css        设计 Token + 全站样式（约 155 KB）
      ├─ mindspace.js         单页渲染与交互（约 120 KB，IIFE）
      └─ login.js             登录页专属脚本
```

---

## 4. 运行与环境

```powershell
# 项目根目录
node server.js
# 服务地址
http://localhost:5501/index.html
```

- 端口由 `PORT` 决定，默认 **5501**；服务监听 `0.0.0.0`，同时托管 `frontend/` 静态资源与 `/api/*`。
- 端口被占用时报 `端口 5501 已被占用`（`EADDRINUSE`）后会 `exit 1`：先关掉旧进程 / Live Server，再启动。
- `.env` 由 `server.js` 顶部 `loadEnvFile()` 读取（不覆盖已存在的环境变量）。字段：

| 键 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- |
| `AI_API_KEY` | 是 | 空 | 仅服务端使用；为空时接口返回 503，健康检查 `keyConfigured=false` |
| `AI_BASE_URL` | 否 | `https://api.deepseek.com` | OpenAI 兼容网关，末尾斜杠会被去掉 |
| `AI_MODEL` | 否 | `deepseek-flash` | 模型名；会出现在 `/api/health` 中 |
| `PORT` | 否 | `5501` | 监听端口 |
| `MINDSPACE_DATA_DIR` | 否 | `data/` | 缓存目录；线上指向可写临时目录（如 `/tmp/mindspace`），种子文件始终读 `data/` |
| `MINDSPACE_CACHE` | 否 | 空 | 设为 `memory` 时跳过 SQLite，强制内存缓存，用于复现无 `node:sqlite` 的运行时 |

- 健康检查：`curl http://localhost:5501/api/health` → `{"ok":true,"model":"...","keyConfigured":true}`（绝不返回 key 内容）。
- 语言运行要求：默认使用内置 `node:sqlite`，需 **Node ≥ 22.5**（当前实测 Node 26.13.1）。`node:sqlite` 已改为惰性加载，在 Node 20 等无该模块的运行时下自动降级为**进程内存缓存**（种子数据仍会载入，重启或实例回收后丢失），服务不会启动失败。
- 线上站点：Trae 一键部署（FunctionWeb · `nodejs20`）→ `https://37oigoiagnaxeustg2o.traesite.cn`；启动脚本 `run.sh`，`PORT=8000`，`MINDSPACE_DATA_DIR=/tmp/mindspace`，密钥经运行时环境变量注入，`.env` 与 `data/*.db` 不进部署包。

---

## 5. 后端服务层（`server.js`）

### 5.1 路由

| 方法 | 路径 | 用途 | 说明 |
| --- | --- | --- | --- |
| GET/HEAD | `/api/health` | 健康检查 | `{ ok, model, keyConfigured }` |
| POST | `/api/graph` | 创建知识星图任务 | 缓存命中直接返回完整结果；未命中立即返回 `jobId`，服务端继续生成 |
| GET | `/api/graph/status?jobId=` | 查询星图任务状态 | `pending/running/done/error`；done 返回完整 `graph` |
| POST | `/api/timeline` | 创建科研时光机任务 | 同上，规则完全一致 |
| GET | `/api/timeline/status?jobId=` | 查询时间轴任务状态 | 同上，done 返回完整 `timeline` |
| POST | `/api/ask` | AI 问答 / 节点追问 | 无状态转发，不落盘；支持 `X-User-Key` |
| POST | `/api/search` | 意图判定 | 纯规则，不调用模型 |
| 其他 `/api/*` | — | 404 | `{ ok:false, message:"接口不存在" }` |
| GET | 其他路径 | 静态资源 | 命中目录补 `index.html`；未命中返回 `not-found.html`（HTTP 404） |

通用约定：
- 全部 JSON，`Cache-Control: no-store`；请求体上限 **64 KB**（超限 413）。
- Origin 同站校验：带 `Origin` 且 host 与请求 host 不一致时 **403**`请求来源不被允许`；无 Origin（curl/Postman）放行。
- 方法不符 → **405**；非法 JSON → **400**`请求格式不正确`。
- 生成类失败有两种语义：**HTTP 200 + `ok:false` + 人话 message**（模型侧失败，前端展示重试卡）；HTTP 4xx/5xx 只用于入参、限流、配置类错误。

### 5.2 限流与额度（进程内存，重启清零）

| 维度 | 规则 | 作用接口 |
| --- | --- | --- |
| 每分钟频率 | 单 IP **10 次/分钟** | `/api/ask`、`/api/search` |
| 新生成频率 | 单 IP **10 次/小时**，`/api/graph` 与 `/api/timeline` **共用**；**缓存命中不计入** | graph、timeline |
| 每日模型额度 | 全局 **400 次/天**（按本机日期重置），仅平台 Key 计数；用户自带 Key 不计 | `/api/ask` |
| 单步超时 | 生成两步各 **45s**；问答 **20s** | graph、timeline、ask |

超限返回 429，生成类附带 `retryAfterMinutes`。

### 5.3 缓存与主题归一化

- 存储：`data/mindspace.db`，表 `graphs` / `timelines`，结构 `(topic_key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL)`；`data` 为完整结果 JSON。
- **归一键 `normalizeTopicKey`**：`trim` → 转小写 → 去掉所有空白 → 去掉结尾的「基础」；结果为空则回退到前一步结果。规则对两个接口一致。
- 效果：「深度学习」「深度学习 基础」「深度学习基础」命中同一行缓存；同一主题只保留一行。
- 启动时 `migrateTopicAliases()` 合并历史别名行：`timelines` 取事件最多的版本（并列取较新），`graphs` 取较新生成的版本。
- 种子：`seedGraphCache()` / `seedTimelineCache()` 以 `ON CONFLICT DO NOTHING` 写入，**不会覆盖用户重新生成的结果**；种子条目支持 `aliases` 数组映射多个键。
- SQLite 打开失败时服务**不退出**，降级为内存缓存（种子照常载入，实例回收后丢失），日志记录 `backend=memory`；运行时缺少 `node:sqlite`（如 Node 20）走同一条降级路径。
- 无 TTL 清理：缓存目前永久保留（与「30 天保留」需求不一致，见第 12 节待办）。

### 5.4 生成流水线（graph / timeline 同构）

1. 校验主题：`trim` 后按字符计长 **2—80**，且至少含一个字母或数字。
2. `force !== true` 时先读缓存，命中直接返回 `source:"cache"` + `cachedAt` + `status:"done"`。
3. 未命中则计一次新生成限流，然后**立即创建内存任务并返回 `{ ok:true, status:"pending", jobId }`**，生成在服务端继续执行（前端每 2 秒轮询状态接口）；任务状态与结果只存进程内存，30 分钟过期、重启丢失。
4. 任务体内的**两步生成**：
   - 第一步（`max_tokens 8192`）：只出清单。星图 = 节点 14 个（校验区间 12—16）；时间轴 = 事件 7—10 个且年份升序。
   - 第二步（`max_tokens 12000`，串行执行）：补全关系与详情。星图 = 关系 15—18 条（校验区间 12—30）+ 每节点 `keyPoints`/`prerequisites`/`sources`；时间轴 = 每事件 `background/coreQuestion/breakthrough/impact/relatedConcepts/sources`。
4. 每步最多 **2 次**：第 2 次自动降档（更短要求、可省略 sources）并把上一次的校验失败原因回灌给模型；输出被截断（`finish_reason=length`）时也走降档重试。
5. **质量闸门**：第二步完成后检查缺口——核心节点（与主题同名或图内关联最多）前置知识为空、或来源缺失（页面显示「资料暂缺」）超过 1 处时，针对缺失项**单独补全一次**（`GRAPH_GAP_PROMPT` / `TIMELINE_GAP_PROMPT`，只填 `sources` 与 `prerequisites`，禁止编造）。补不到时保留缺失，并裁剪关联最少的多余节点/事件，确保全图与全轴最多 1 处「资料暂缺」（节点不低于 12、事件不低于 7）。
6. 任意一步两次都失败 → 返回 `{ ok:false, message }`（HTTP 200），**不回退任何演示数据**。
7. 成功后写入缓存（UPSERT 覆盖）并返回 `source:"generated"`。

模型调用统一在 `callChatModel()`：`temperature 0.3`、`stream:false`、生成步 `response_format:{type:"json_object"}`、失败只记 `tag/status/latency`，不外泄正文。

JSON 解析：`parseJsonObject()` 容忍 ```json 包裹与前后说明文字，`repairJsonText()` 修复裸控制字符、尾随逗号、`公元前 534` → `-534`。

### 5.5 响应契约（实机字段，勿改名）

```jsonc
// POST /api/graph
{ "ok": true, "source": "cache", "cachedAt": "2026-12-07T09:07:32.464Z",
  "graph": { "topic": "深度学习",
    "nodes": [{ "id": "backprop", "name": "反向传播", "category": "方法算法",
                "intro": "…≤50 字…", "keyPoints": ["…", "…", "…"],
                "prerequisites": ["链式法则"],
                "sources": [{ "title": "…", "author": "Rumelhart, Hinton, Williams", "year": 1986, "verified": true }] }],
    "edges": [{ "from": "chain", "to": "backprop", "type": "前置", "desc": "…" }] } }

// POST /api/timeline
{ "ok": true, "source": "generated",
  "timeline": { "topic": "深度学习",
    "events": [{ "year": 1986, "event": "反向传播", "summary": "…",
                 "background": "…", "coreQuestion": "…", "breakthrough": "…", "impact": "…",
                 "relatedConcepts": ["反向传播", "链式法则"],
                 "sources": [{ "title": "…", "author": "Rumelhart, Hinton, Williams", "year": 1986, "verified": true }] }] } }

// POST /api/ask
{ "ok": true, "answer": "Markdown 文本（前端 renderMarkdown 渲染）" }

// POST /api/search
{ "ok": true, "type": "question" | "topic", "query": "…" /* type=topic 时为 topic */ }

// 失败
{ "ok": false, "message": "人话提示" }        // 或 400/403/413/429/503 附带 code
```

枚举（硬约束）：
- `category` ∈ 基础概念 / 方法算法 / 理论定理 / 模型架构 / 工具框架 / 人物里程碑。
- `edges[].type` ∈ 前置 / 依赖 / 实现 / 应用 / 影响 / 相关。
- 关系端点必须存在于节点清单；节点 `id` 唯一且仅小写字母、数字、短横线。
- `sources[].verified` 为布尔；时间轴来源年份不得晚于事件年份。

### 5.6 日志

`log()` 仅输出 `时间 + 元信息`：`[graph] cache hit nodes=16`、`[timeline] generated events=10 force=false elapsed=…ms`、`[ask] ok latency=…ms`、`[cache] 合并 …`。**严禁**记录问题正文、回答正文、API Key、PDF 内容。

---

## 6. 前端架构（改代码前必读）

### 6.1 技术形态
- **纯 HTML + CSS + 原生 JS**，无框架、无 npm、无构建步骤。
- 每个页面是一个独立 HTML，正文只有一个空容器：`<body data-page="sphere"><div id="app"></div></body>`。
- 所有 DOM 由 [mindspace.js](file:///d:/studying/Trae%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B%E9%A1%B9%E7%9B%AE2/frontend/assets/mindspace.js) 生成；末尾按 `document.body.dataset.page` 分派到 `renderHome / renderAgent / renderSphere / renderTimeline / renderProfile / renderShare / renderDegraded / renderNotFound / renderDesignSystem`。
- 骨架统一走 `shell(content, { active, readOnly, minimal, title })`，绑定全局事件（`bindGlobal`）。
- 样式 6 层：`@layer reset, base, layout, components, states, responsive`；Token 全在 `:root`。

### 6.2 数据来源（重要变化）
- **前端不再内置任何星图 / 时间轴数据**：`nodes`、`edges`、`timelineData` 均为运行时由接口填充的空数组。
- 端点常量与默认主题：
  - `GRAPH_ENDPOINT = '/api/graph'`、`GRAPH_DEFAULT_TOPIC = '深度学习基础'`
  - `TIMELINE_ENDPOINT = '/api/timeline'`、`TIMELINE_DEFAULT_TOPIC = '深度学习基础'`
  - 归一化在后端完成，前端**原样传主题**，不要在前端做「基础」裁剪。
- 加载体验：四段真实阶段（星图：生成知识节点 → 生成关系与详情 → 校验结构 → 渲染星图；时间轴：生成事件清单 → 补全事件详情 → 校验结构 → 渲染时间轴），进度文案显示「生成中 · … （已等待 N 秒）」，15s 推进到第二阶段、30s 起显示「内容较多，仍在生成中…」安抚文案、**150s 硬超时**；提交后每 **2 秒**轮询 `/api/graph|timeline/status`，jobId 存 `sessionStorage`（`mindspace-jobs`），切页/刷新回来凭同主题 jobId 续查而不重复生成。
- 成功后会显示数据状态：缓存命中标注「已加载缓存 · 日期」，实时生成标注「实时生成」；`force:true` 走“重新生成”并覆盖缓存。
- 失败展示带重试的提示卡，**不回落演示数据**。

### 6.3 页面与需求映射

| 文件 | data-page | 对应 PRD | 说明 |
| --- | --- | --- | --- |
| index.html | `home` | P-01 初始态（+ P-03 入口） | 主题输入、意图判定、热门探索、探索历史 |
| knowledge-sphere.html | `sphere` | P-01 结果态 + P-02 | 三栏：左控制栏 / 星图画布 / 右侧详情面板；移动端 Bottom Sheet；`?view=list` 为列表视图 |
| knowledge-list.html | `list` | P-01 / F-04 | 表格替代视图 + 关系列表 |
| timeline.html | `timeline` | P-03 + P-04 | 横向时间轴、年代定位、事件详情；页内输入框与 `?topic=` 走同一流程 |
| profile.html | `profile` | F-14 | 探索历史、分享入口、隐私承诺 |
| share.html | `share` | F-16 | `renderSphere({readOnly:true})`，屏蔽编辑 / 重新生成 / 追问 |
| not-found.html | `not-found` | F-16 失效页 | 熄灭星球插画 + 回首页 |
| degraded-demo.html | `degraded` | F-15 | 以 `mode:'degraded'` 渲染预置数据并显示「当前为预置演示数据」条 |
| design-system.html | `design-system` | 交付物 D-01 | 色板、字号、按钮、节点形状、来源状态 |
| login.html | `login` | 无 | 超出 PRD 3.3 |
| agent.html | `agent` | 无 | 超出 PRD 3.3 |

### 6.4 状态与数据
- 页面状态集中在模块级 `state`（`page/view/selected/selectedEdge/activeTab/filter/theme/…`）；跨页跳转用 URL query：
  `?state=generating|skeleton|error|empty`、`?variant=relation`、`?code=E_…`、`?topic=…`、`?focus=…`、`?node=…`、`?view=list`。
- 双向联动：
  - 星球 → 时光机：`timeline.html?topic=<主题>&focus=<节点名>`
  - 时光机 → 星球：`knowledge-sphere.html?topic=<主题>&node=<概念名>`
  - 时光机只要带 `focus` 就显示可关闭标签「来自知识星球：{focus}」，不依赖与事件名匹配；匹配不到时高亮尽力而为。
- 分享与导出：
  - 分享按钮复制当前主题的真实页面链接（星球页带 `topic` 与选中 `node`，时光机带 `topic` 与 `focus`），提示语统一为「链接已复制，打开即可看到这个主题」；我的页列出各主题链接，点击即复制，链接由主题参数生成、不依赖本地状态。
  - 星球页导出支持「星图 PNG」（当前星图渲染成图）与「图谱 JSON」（节点/星轨数据）；时光机导出支持「时间轴 JSON」与「Markdown」。均使用浏览器 Blob 下载并给出成功提示。
- 本地持久化（`localStorage`）：
  - `mindspace-history`：探索历史，最多 5 条，30 天过期
  - `mindspace-node-picks`：每个主题最近选中的节点 id，供分享链接与「我的」页还原选中节点
  - `zhijing_chats`：问答页最近对话，最多 20 条
  - `zhijing_byok`：用户自带 API Key（仅本地）
  - `mindspace-user` / `mindspace-username`：登录页遗留字段（超范围）
- 图标全部内联 SVG（`icon(name,size)`，24×24、1.7 描边、currentColor），禁止第三方图标库。
- 答案渲染统一 `renderMarkdown()`（问答页、历史回看、星球追问共用），禁止各页面自写解析。

### 6.5 与需求文档不一致之处（已知，勿盲目沿用）
| 现象 | 冲突 | 处理 |
| --- | --- | --- |
| `login.html` + 顶栏「登录」入口 | PRD 3.3「不做注册登录与账号体系」；UI 文档 §2.1 要求访客徽标 | 默认**不扩展**登录能力；保留时必须在交付说明标注为超范围设计探索 |
| `agent.html` + 首页部分入口 | PRD F-01 是「主题输入 → 生成知识星球」 | 主题输入必须落到星图生成流程；Agent 入口不得取代 F-01 |
| `degraded-demo.html` 文案「预置演示数据」 | 数据实际来自 SQLite 种子 / 缓存 | 该页仅作降级状态演示；真实失败不得回落到此页 |
| `share.html` 只有前端只读视图 | F-16 要求服务端只读令牌 | 列为未完成项，不得对外宣称「分享链接可失效 / 可鉴权」 |
| 顶栏登录、底部 Tab 数量等 | UI 文档 §2.1/§2.2 | 以 UI 文档为准，改动时一并修 |

---

## 7. 智能体与协作

> 现状：本仓库**没有多智能体运行时**，不存在独立部署的 Agent 服务。产品侧的「智能」全部来自 `server.js` 内 5 个固定角色的模型调用点；开发侧的「智能体」指接入本仓库的编码 Agent 及其子代理。以下为如实登记。

### 7.1 产品侧模型角色（服务端，全部在 `server.js`）

| 角色 | 触发 | 提示词常量 | 输入 | 输出 | 参数 | 失败策略 |
| --- | --- | --- | --- | --- | --- | --- |
| 星图节点生成器（`graph-nodes`） | `POST /api/graph` 未命中缓存 | `GRAPH_NODE_PROMPT` | 主题 | JSON `{topic, nodes[14]}`（名称 / 分类 / ≤50 字简介） | `max_tokens 8192`、`timeout 45s`、JSON 模式 | 校验失败回灌原因重试 1 次，仍失败 → `ok:false` |
| 星图关系与详情生成器（`graph-details`） | 上一步成功后 | `GRAPH_DETAIL_PROMPT` | 主题 + 节点清单 | JSON `{edges[15—18], details[]}`（关系类型/说明、keyPoints、prerequisites、sources） | `max_tokens 12000`、`timeout 45s`、JSON 模式 | 同上；节点不可增删改名 |
| 时间轴事件生成器（`timeline-events`） | `POST /api/timeline` 未命中缓存 | `TIMELINE_EVENT_PROMPT` | 主题 | JSON `{topic, events[7—10]}`（年份升序） | `max_tokens 8192`、`timeout 45s`、JSON 模式 | 同上 |
| 时间轴详情生成器（`timeline-details`） | 上一步成功后 | `TIMELINE_DETAIL_PROMPT` | 主题 + 事件清单 | JSON 每事件 `background/coreQuestion/breakthrough/impact/relatedConcepts/sources` | `max_tokens 12000`、`timeout 45s`、JSON 模式 | 同上；来源年份晚于事件年份会被判失败 |
| 学习问答助手（`ask`） | `POST /api/ask` | `BASE_SYSTEM_PROMPT` + `buildSystemPrompt(context)` | 问题（≤500 字）+ 最近 12 条历史 + 可选节点上下文（节点名 + ≤12 条要点） | Markdown 文本（≤400 字） | `max_tokens 800`、`timeout 20s`、非 JSON | 上游失败 502 / 未配置 503 / 超频 429 |
| 意图判定器（`search`） | `POST /api/search` | 无（纯规则） | 2—80 字查询 | `{type:'question'\|'topic'}` | 不调用模型 | 越界 400 |

角色边界（写代码时不得越界）：
- 生成器只产出内容，不做鉴权、不做会话、不写日志正文；一切输入在服务端重新校验。
- 问答助手无状态：**服务端不保存对话**，上下文由前端随请求携带，超长自动截断。
- 用户自带 Key 只用于本次上游调用（`X-User-Key` 或前端直连），不落盘、不进日志、不占平台每日额度。
- 任何角色都不得编造论文 / 作者 / 年份；无把握时省略 `sources`。

### 7.2 协作流程（一次主题生成的调用链）

```
浏览器输入主题
  → 前端校验 2—80 字 → POST /api/graph|timeline {topic, force?}
  → 服务端 Origin / 长度 / 限流校验
  → normalizeTopicKey → 读 SQLite
      ├─ 命中：返回 {source:'cache', cachedAt, graph|timeline}
      └─ 未命中：
          步骤一 清单生成（graph-nodes / timeline-events）
          步骤二 详情生成（graph-details / timeline-details，入参含步骤一结果）
          校验 → 写缓存 UPSERT → 返回 {source:'generated', …}
  → 前端：四段进度 → 渲染星图/时间轴 → 写 mindspace-history → 标注数据来源
  → 用户点击节点「穿越历史」→ timeline.html?topic&focus → 同上流程（命中缓存则秒开）
  → 用户就节点追问 → POST /api/ask（携带节点上下文 + 最近历史）
```

### 7.3 开发侧协作（编码 Agent）

| 角色 | 能力边界 | 典型用途 |
| --- | --- | --- |
| 主 Agent（TraeCode 会话） | 直接读写仓库、跑命令、改代码、出文档；对最终结果负责 | 需求实现、接口改造、文档同步 |
| `Explore` 子代理 | 只读检索（Glob/Grep/Read/LS），不改文件 | 定位实现、梳理调用链 |
| `Plan` 子代理 | 只读 + 计划输出 | 复杂改动前的实施计划 |
| `general-purpose` 子代理 | 可写代码、可跑命令，但**无上下文**，需完整交代文件与验收方式 | 独立子任务（如批量替换、单独模块实现） |
| `browser_use` 子代理 | 仅浏览器操作，只能给一个 URL 与可见目标 | 页面走查与验收取证 |

协作约定：
- 子代理结果要**复核**：写入后必须回看 diff / 重跑接口，不能只信摘要。
- 同一时刻只有一个 `in_progress` 任务；任务分解用 TodoWrite。
- 文档改动与代码改动同批提交，避免「代码已改、文档仍写静态原型」这类漂移（本文件 V1.1 即为此修正）。

---

## 8. 设计规范（UI 改动必须遵守）

### 8.1 原则
1. 星境语言：深空 + 星球 + 星轨 + 轨道，不引入第二套隐喻。
2. 双维可感：星球 = 球体 + 连线；时光机 = 横向轨道 + 刻度；切换模块时背景主光晕色相变化（星球偏紫、时光机偏青）。
3. 双重编码：模块 = 颜色 **+** 形状，禁止只靠颜色。
4. 降级诚实：预置数据、AI 失败、未核验来源、字段缺失必须肉眼可辨，绝不伪装。
5. 可访问即默认：键盘可达、星图必配列表视图、焦点态清晰、尊重 `prefers-reduced-motion`。

### 8.2 Token
- 背景：`#05071A`（void）/ `#0A0E2A`（deep）/ `#121738`（panel，配 0.72 透明度玻璃态）/ `#1B2150`（elevated）
- 品牌：`#6C5CE7` → `#8B7CFF`；辅助青 `#38E1D6`；强调粉 `#FF7AC6`；琥珀 `#FFB547`
- 语义：成功 `#5BE49B`、信息 `#4FA8FF`、警告 `#FFB547`、错误 `#FF5C7A`
- 文字：`#FFFFFF` / rgba(255,255,255,.72) / .48 / .28；正文对比度 ≥4.5:1
- 模块六色：基础概念紫 ●、方法算法青 ⬡、理论定理金 ◆、模型架构粉 ▲、工具框架绿 ■、人物里程碑蓝 ★
- 间距 4px 基准（4/8/12/16/24/32/48/64）；圆角 8/12/16/20/24/999
- 字号：Display 48/28、H1 36/24、H2 26/20、H3 20/17、Body-L 18/15、Body 16/14、Caption 14/13、Micro 12/11（桌面/手机）
- 动效：功能动效 ≤300ms；面板 240ms `cubic-bezier(0.22,1,0.36,1)`；`prefers-reduced-motion` 关闭星球自转、星轨流光、粒子

### 8.3 布局
- 断点：≥1600 / 1200–1599 / 768–1199 / 360–767；页面边距 48 / 48 / 24 / 16（360px 时 12）。
- **360px 无页面级横向溢出**：时间轴、chips、图例的横向滚动必须限制在自身容器（`overflow-x:auto` + `overscroll-behavior-x:contain`）。
- 桌面：顶栏 64px；P-01 结果态左栏 200px + 画布自适应（≥720）+ 右面板 400px（可折叠 56）。
- 移动：顶栏 56px + 底部 Tab 56px + 安全区；详情面板为 Bottom Sheet（40% / 64% / 92%）。
- 触控目标 ≥44×44；图标按钮必须有 `aria-label`。

### 8.4 状态与文案
每个页面/异步操作必须实现 7 类状态：初始、加载（4 段阶段进度 + 计时）、空、成功、错误（错误码 + 人话 + 重试）、降级、移动端。

- 降级态：顶部琥珀固定条（桌面 36px / 手机 40px）「预置演示数据 · 非实时 AI 生成」+ 结果区右上角水印角标；**不得显示「生成成功」Toast，不得隐藏标识**。
- 数据来源标注：缓存命中必须写清「已加载缓存 · 日期」，实时生成写「实时生成」；两者都不得暗示为「刚刚由 AI 生成」。
- 来源状态（实机）：`sources[].verified` 为 `true` 显示已校验（青勾），`false` 显示未核验（琥珀虚线三角），缺失显示「资料暂缺」。`unverified` 永不渲染成 `verified`。
- 前端错误码 → 文案映射见 `mindspace.js` 的 `ERROR_CODES`：`E_TIMEOUT / E_SCHEMA / E_EMPTY / E_RATE_LIMIT / E_NETWORK / E_PDF_*`。
- 术语固定：**知识星球 / 科研时光机 / 知识星图 / 星轨 / 节点 / 穿越历史 / 探索相关知识 / 预置演示数据 / 暂缺**。不写「知识图谱模块」「边」「连线」「示例数据」「暂无」。

---

## 9. 功能追踪与验收状态

| 功能 | 内容 | 页面 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| F-01 | 主题输入（2—80 字） | P-01 / P-03 | ✅ 已实现 | 前端计数器 + 服务端二次校验 |
| F-02 | PDF 上传与本地文本提取 | P-01 | ❌ 未实现 | 入口保留，提示「暂未接入 PDF 解析」 |
| F-03 | 知识点提取与星图生成 | P-01 | ✅ 已实现 | 两步生成 + 结构校验 + 缓存 |
| F-04 | 二维星图探索（拖拽/缩放/列表） | P-01 | ✅ 已实现 | `?view=list` 列表替代视图 |
| F-05 | 星轨关系解释 | P-02 | ◐ 部分实现 | 展示生成时写入的关系说明；无独立解释接口 |
| F-06 | AI 上下文追问（最近 5 轮） | P-02 | ✅ 已实现 | `/api/ask` + 节点上下文 + 12 条历史 |
| F-07 | 时间轴生成 | P-03 | ✅ 已实现 | 与星图同构的两步生成 |
| F-08 | 时间轴浏览 + 年代定位 | P-03 | ✅ 已实现 | 横向轨道 + 刻度 + focus 定位 |
| F-09 | 历史节点详情 | P-04 | ✅ 已实现 | 背景/核心问题/突破/影响/来源 |
| F-10 | 理论发展关系 | P-03 / P-04 | ❌ 未实现 | 数据层无 `relations`；仅有 `relatedConcepts` |
| F-11 | 参考来源与状态 | P-02 / P-04 | ◐ 部分实现 | 两态（已校验/未核验），无 URL 可点击与三态区分 |
| F-12 | 知识星球 → 科研时光机 | P-02 → P-03 | ✅ 已实现 | `?topic&focus` |
| F-13 | 科研时光机 → 知识星球 | P-04 → P-01 | ✅ 已实现 | `?topic&node` |
| F-14 | 最近 5 条探索历史 | 全局 | ✅ 已实现 | localStorage，30 天过期 |
| F-15 | 预置数据集与失败降级 | 全局 | ◐ 部分实现 | 种子数据 + 失败重试卡；失败**不**回退预置数据（与 PRD 原描述有偏差） |
| F-16 | 只读分享链接 | 分享页 | ❌ 未实现 | 前端分享已改为复制带 `topic`/`node`/`focus` 的主题链接，我的页可复制各主题链接；仍无服务端令牌、失效控制与真正只读（分享链接打开的是可交互页面） |

**明确不做**：知识掌握度评估、个性化推荐、知识碰撞/自动生成星球、AI 科学家角色扮演、历史情境模拟、未来科研预测、多人协作社交、复杂三维动画、注册登录与账号体系。

---

## 10. 开发约定

- 界面文案与错误提示用中文；代码标识符、类型、文件名用英文。
- 所有用户输入在服务端重新校验；AI 输入数据化，禁止用户内容覆盖系统指令。
- 原 PDF **不上传、不持久化**（F-02 接入后同样适用）：浏览器本地解析，服务端只收文本、文件名、页数、摘要。
- 密钥只放服务端环境变量（`AI_API_KEY / AI_BASE_URL / AI_MODEL`）；前端自带 Key 仅存 `localStorage`，不进仓库、不进日志。
- 日志脱敏：不记录 API Key、完整 PDF、问答正文、匿名会话明文；保留 `tag / 状态 / 延迟 / 错误码`。
- 生成结果写入 SQLite 缓存，主题归一键规则只有一处实现（`normalizeTopicKey`），前端不得复制该规则。
- 预置数据与实时数据**结构一致**，区别只在 `source`（cache/generated）与前端标注；种子写入必须 `ON CONFLICT DO NOTHING`。
- 预置事实与来源必须人工核验（核验率 100%），预置主题为「深度学习」（TBD-05 已关闭）。
- 改动功能或接口时同步更新 `需求/` 下文档章节与本文件，避免文档漂移。

---

## 11. 验收入口与自检清单

### 11.1 冒烟验证（PowerShell / curl）

```powershell
# 健康检查
curl.exe -s http://localhost:5501/api/health
# 缓存命中（同一主题两个别名应返回同一版本）
curl.exe -s -X POST http://localhost:5501/api/timeline -H "Content-Type: application/json" --data-binary '{\"topic\":\"深度学习\"}'
curl.exe -s -X POST http://localhost:5501/api/timeline -H "Content-Type: application/json" --data-binary '{\"topic\":\"深度学习基础\"}'
# 重新生成（覆盖缓存，占用每小时额度）
curl.exe -s -X POST http://localhost:5501/api/graph -H "Content-Type: application/json" --data-binary '{\"topic\":\"深度学习\",\"force\":true}'
# 页面
# http://localhost:5501/index.html
# http://localhost:5501/timeline.html        （不带参数也应加载真实数据）
# http://localhost:5501/knowledge-sphere.html?view=list
```

注意：PowerShell 5 写请求体文件时不要带 BOM（用 `[IO.File]::WriteAllText(..., UTF8Encoding($false))`），否则服务端返回 `请求格式不正确`。

### 11.2 提交前自检

- [ ] 只做了需求内的改动，未引入第 9 节「明确不做」能力
- [ ] 文案与术语表一致，错误码与文案映射一致
- [ ] 覆盖初始/加载/空/成功/错误/降级/移动端 7 类状态
- [ ] 缓存命中与实时生成标注正确，未把缓存说成实时生成
- [ ] 360px 无页面级横向溢出，可点击元素 ≥44×44
- [ ] 模块用颜色 + 形状双重编码；`verified=false` 未被渲染为已校验
- [ ] 失败路径不回退演示数据，且提供重试
- [ ] 字段缺失显示「资料暂缺」，无编造来源
- [ ] 星图有列表替代视图，核心流程键盘可达，焦点态可见
- [ ] 未上传/持久化原始 PDF，未泄露密钥与问答正文
- [ ] 分享页不渲染任何编辑、重新生成、追问控件
- [ ] 接口/字段/规则改动已同步 `需求/02`、`需求/03` 与本文件

---

## 12. 已知偏差与待办（按优先级）

| 编号 | 事项 | 现状 | 建议 |
| --- | --- | --- | --- |
| G-01 | PDF 解析（F-02） | 未实现 | 引入 pdfjs-dist + Web Worker，本地提取 ≤10MB/≤30 页/≤20000 字 |
| G-02 | 服务端分享（F-16） | 未实现 | 增加 `share_links` 表与令牌接口，只读、可失效 |
| G-03 | 理论发展关系（F-10） | 时间轴无 `relations` 字段 | 生成步骤补 `relations(develops/influences/succeeds)` 并在 P-03/P-04 渲染 |
| G-04 | 来源三态与可点击 | 仅 `verified` 布尔 | 补 `status: curated/verified/unverified` 与 URL 校验 |
| G-05 | 30 天保留 / 匿名会话 | 缓存无 TTL、无会话 | 增加 `expires_at` 清理任务与 HttpOnly 匿名会话 |
| G-06 | 自动化测试 | 无 | 补 Vitest 接口契约测试 + Playwright 核心路径 |
| G-07 | 种子时间轴版本 | `seed-timelines.json` 为 7 事件，缓存为 10 事件 | 同步种子为 10 事件版本，避免删库回滚到旧版本 |
| G-08 | 降级页语义 | `degraded-demo.html` 标签为「预置演示数据」 | 明确其仅作状态演示，真实失败不跳转该页 |

变更与验收结论的正式记录见：
- `需求/02_知境AI_需求文档_V1.0.docx` 第 12 章（需求对齐与变更记录）
- `需求/03_知境AI_开发文档_V1.0.docx` 第 18 章（实机架构、部署、调试、FAQ）
- `验收/知境AI_功能验收测试报告_V1.0.docx`
