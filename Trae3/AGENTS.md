# AGENTS.md — 「合同照妖镜 (ContractLens)」AI Agent 开发规范

> 本文档是「合同照妖镜」项目的最高工程规范，所有参与本项目开发的 AI Agent 在编写代码、修改配置或执行任务前必须先阅读并严格遵守本规范。
> 原始需求与设计依据位于 [合同照妖镜_项目文档/](file:///D:/studying/Trae创造力大赛项目3/合同照妖镜_项目文档/)：
> - 产品需求：[PRD_需求文档.md](file:///D:/studying/Trae创造力大赛项目3/合同照妖镜_项目文档/PRD_需求文档.md)
> - UI/UX 规范：[UI_设计文档.md](file:///D:/studying/Trae创造力大赛项目3/合同照妖镜_项目文档/UI_设计文档.md)
> - 技术架构：[DEV_开发文档.md](file:///D:/studying/Trae创造力大赛项目3/合同照妖镜_项目文档/DEV_开发文档.md)

---

## 1. 项目定位与核心闭环

**「合同照妖镜」** 是面向租房青年、应届求职者与灵活就业零工的 AI 普惠普法与公益避坑平台。
必须完整打通以下端到端闭环（覆盖全部 P0 与关键 P1 功能）：

1. **上传与隐私盾**：上传合同图片（JPG/PNG）或 PDF（≤10 页）→ 自动识别并遮蔽敏感隐私（姓名/身份证/手机号/银行卡/详细门牌号），支持「阅后即焚」。
2. **照妖镜双栏排雷工作台**：OCR 行级坐标提取 → 法律 RAG 检索 → DeepSeek Strict JSON 审查 → 左侧原件 SVG 红/黄/绿荧光高亮 + 右侧大白话解读/损失预估/法条溯源/公平修改稿 + 左右双向联动定位。
3. **致命留白（缺失条款）检测**：对照行业必含保护条款清单，揪出合同“故意没写”的关键保护项，并一键生成《补充协议》。
4. **谈判反制与维权助手**：三档语气微信谈判话术（委婉/有理有据/底线强硬）+ AI 房东/HR 谈判预演沙盒 + 《维权证据自查清单》与 12348/12333/12315 法援指引。
5. **公益避坑基因库**：一键二次确认脱敏贡献至社区 → 公益数据看板 + 行业/标签/关键词检索高频陷阱。
6. **演示兜底模式**：内置 3 份高危仿真预设合同与 `Ctrl + Shift + D` 演示模式，确保断网或接口限流时零翻车展示。

---

## 2. 锁定技术栈与环境约定

所有实现必须严格遵循以下已拍板的技术选型，不得擅自替换底层框架：

| 模块 | 锁定选型 | 关键说明 |
| :--- | :--- | :--- |
| **前端** | Next.js 15 (App Router) + TypeScript + Tailwind CSS + Framer Motion + Lucide Icons | 严格落地现代轻法务 UI 与 4 大微交互 |
| **后端** | FastAPI (Python 3.11+) + Pydantic v2 + SQLAlchemy (Async) + `asyncpg` | 原生异步、REST + SSE 流式推送 |
| **数据库与向量库** | **PostgreSQL 16 + `pgvector`**（通过 `docker-compose.yml` 运行） | 一套库同时支撑关系型业务表与法律条文向量检索 |
| **大模型推理** | **DeepSeek API**（使用官方 `openai` Python SDK 兼容接入） | 默认 `DEEPSEEK_BASE_URL=https://api.deepseek.com`，模型默认 `deepseek-chat`，强制 JSON 输出 |
| **Embedding 检索** | 本地轻量中文向量模型（如 `BAAI/bge-small-zh-v1.5` / `fastembed`）或可配置 `EMBEDDING_API_BASE` + **关键词/SQL 混合兜底** | ⚠️ DeepSeek 官方不提供 Embedding 接口，必须提供不依赖 DeepSeek Embedding 的本地向量化方案，并确保离线/无外部 Embedding Key 时可降级为关键词召回 |
| **OCR 与 PDF** | `PyMuPDF (fitz)` + `RapidOCR`（`rapidocr-onnxruntime`） | 本地免费、Windows/Linux 通用、返回逐行 `bbox`；后端统一将 PDF 转为 PNG 页图 |
| **容器与部署** | 标准 `Dockerfile` + `docker-compose.yml`（前端 + 后端 + Postgres） | 不绑定任何云厂商专有服务，保证可直接部署至比赛专用节点 |

---

## 3. 仓库目录结构规范

在项目根目录（`d:\studying\Trae创造力大赛项目3`）下按以下结构组织代码（**严禁修改或删除 `合同照妖镜_项目文档/` 中的原始文档**）：

```text
.
├── AGENTS.md                        # 本规范文档
├── docker-compose.yml               # 一键拉起 postgres(pgvector) + backend + frontend
├── .env.example                     # 环境变量模板（禁止提交真实 .env）
├── 合同照妖镜_项目文档/               # 原始项目文档（只读参考）
├── frontend/                        # Next.js 15 前端工程
│   ├── Dockerfile
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx           # 全局字体、毛玻璃导航栏、演示模式快捷键监听
│   │   │   ├── page.tsx             # 首页（拖拽上传 + 场景快选 + 样例试照）
│   │   │   ├── analyze/[id]/page.tsx # 照妖镜双栏核心工作台
│   │   │   ├── community/page.tsx   # 公益避坑基因库
│   │   │   └── wiki/page.tsx        # 普法百科与 12348 维权直通页
│   │   ├── components/
│   │   │   ├── Navbar.tsx
│   │   │   ├── UploadCard.tsx
│   │   │   ├── ContractCanvas.tsx   # 原图展示 + 扫描线动效 + SVG 高亮框 + 隐私马赛克
│   │   │   ├── RiskPanel.tsx        # 安全仪表盘 + 风险/缺失条款 Tab + 补充协议 + 维权清单
│   │   │   ├── NegotiationDrawer.tsx # 三档话术 + AI 谈判预演沙盒抽屉
│   │   │   ├── ContributeModal.tsx  # 一键脱敏贡献弹窗（含二次隐私确认预览）
│   │   │   └── ReportExporter.tsx   # 排雷体检报告长图/打印 PDF 导出
│   │   ├── lib/
│   │   │   ├── api.ts               # REST & SSE 客户端封装
│   │   │   └── types.ts             # 与后端 Pydantic 对齐的 TypeScript 类型
│   │   └── styles/                  # Design Tokens CSS 变量
├── backend/                         # FastAPI 后端工程
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py                  # FastAPI 入口、CORS、静态/上传路由、生命周期钩子
│       ├── config.py                # Pydantic Settings（读取 .env）
│       ├── database.py              # Async SQLAlchemy + pgvector 初始化
│       ├── models/                  # ORM 表模型（users/contracts/contract_risks/law_chunks/community_traps）
│       ├── schemas/                 # Pydantic 请求/响应与 ContractAuditResult Schema
│       ├── routers/                 # contracts.py / negotiation.py / community.py / demo.py
│       └── services/
│           ├── ocr_service.py       # PDF/图片预处理 + RapidOCR 归一化坐标提取
│           ├── privacy_shield.py    # 敏感实体识别、子串级 mask_bboxes 生成、文本脱敏、阅后即焚缓存
│           ├── rag_service.py       # pgvector 法律条文检索 + 必含条款清单加载
│           ├── llm_analyzer.py      # DeepSeek Prompt 组装 + Strict JSON 解析 + line_ids 反查合并 bbox
│           └── demo_service.py      # 演示模式预设加载服务
└── knowledge_base/                  # 知识库种子数据与演示资产
    ├── laws_seed.json               # 50+ 条《民法典》《劳动合同法》等核心法条切片
    ├── checklists.json              # rent / labor / gig / consume 必含保护条款清单
    ├── community_seed.json          # 公益避坑基因库初始高质量样本
    ├── demo_presets.json            # 3 份高危演示合同完整缓存数据
    └── demo_assets/                 # 3 份高危仿真合同高清图片（脚本生成）
```

---

## 4. 核心工程红线（Hard Rules）

任何 Agent 在实现过程中必须严格遵守以下红线，违背即视为验收不通过：

### 4.1 坐标映射与高亮精准度红线
- **严禁让大模型直接预测像素或百分比坐标**。
- 必须使用 **「行号索引映射法」**：
  1. OCR 为每页每一行分配全局唯一 ID（`L1`, `L2`, ...），记录归一化坐标 `bbox: [x1, y1, x2, y2]`（范围 `0.0 ~ 1.0`）。
  2. 送给 DeepSeek 的文本必须带行号前缀：`[L12] 乙方提前退租押金不退且需赔偿200%违约金`。
  3. DeepSeek 返回 `line_ids: ["L12", "L13"]`，后端反查映射表并按页合并 `bbox` 返回前端。
- **坐标系统一**：PDF 由后端 `PyMuPDF` 转为固定分辨率 PNG，前端画布直接渲染后端返回的页图（或同等宽高比图像），确保 SVG 覆盖层在任何缩放比例下 0 像素偏移。

### 4.2 隐私盾与阅后即焚红线
- 必须识别并脱敏 5 类敏感信息：**身份证号（18 位）、手机号（11 位）、银行卡号（16–19 位）、甲方/乙方姓名、详细门牌号**。
- **调用顺序红线**：隐私脱敏必须在调用 DeepSeek API **之前**执行，严禁将未脱敏明文发送给外部大模型。
- **子串级打码**：计算敏感词在对应 OCR 行中的起止字符比例，生成局部 `mask_bboxes` 传给前端画磨砂遮罩，避免误遮整行条款正文。
- **阅后即焚**：当 `burn_after_read=true` 时，原图不得写入磁盘或持久化目录，仅存放于带 TTL（如 15 分钟）的内存缓存中供本次会话预览，过期自动清理。

### 4.3 DeepSeek Strict JSON 与容错红线
- DeepSeek 调用必须开启 `response_format={"type": "json_object"}`，并在 System Prompt 中注入严格的 JSON Schema 说明，确保输出完全符合 `ContractAuditResult` Pydantic 模型：
  - `contract_type`: `"rent" | "labor" | "gig" | "consume"`
  - `safety_score`: `0–100` 整数
  - `risks`: 包含 `level` (`high|medium|safe`)、`category_tag`、`line_ids`、`quote_text`、`plain_explain`（≤50 字）、`loss_estimate`、`law_ref`、`rewrite_clause`、`negotiation_scripts` (`soft|firm|strong`)
  - `missing_clauses`: 包含 `title`、`why_important`、`supplement_text`
- 若首次解析校验失败，后端需自动做一次 JSON 修复/重试；若未配置 `DEEPSEEK_API_KEY` 或网络异常，需向前端返回清晰可理解的错误状态并引导使用演示模式，**绝不允许前端白屏崩溃**。

### 4.4 演示兜底铁律
- 必须提供 `knowledge_base/demo_presets.json` 及 `knowledge_base/demo_assets/` 下的 3 张高危仿真合同图（《黑中介租房合同》《应届生培训贷协议》《外卖零工免责协议》）。
- 首页提供 3 个「一键试照样例合同」入口；全站监听 `Ctrl + Shift + D` 切换演示模式。
- 演示模式下**必须保留约 `1.5s` 的照妖镜扫描动效与分阶段进度提示**，确保 3 分钟答辩演示的视觉冲击力。

### 4.5 法律免责声明与安全红线
- 所有审查结果页、导出报告与普法页底部必须固定展示温和免责声明：
  > “本工具基于《民法典》《劳动合同法》等公开法规提供普法风险提示与签约自检参考，不构成执业律师正式法律意见；如遇重大纠纷请拨打 12348 咨询公益法律援助。”
- 严禁在代码中硬编码任何真实 API Key、数据库密码；必须使用 `.env` 并维护 `.env.example`。

---

## 5. UI / UX 视觉与交互规范

前端必须 100% 还原 [UI_设计文档.md](file:///D:/studying/Trae创造力大赛项目3/合同照妖镜_项目文档/UI_设计文档.md) 的视觉体系：

### 5.1 Design Tokens
- **品牌与中性色**：
  - `--color-brand-primary: #1B4332`（司法深墨绿）
  - `--color-brand-hover: #2D6A4F`（森林绿）
  - `--color-brand-soft: #E9F5EE`（浅薄荷底）
  - `--color-bg-page: #F7F7F4`（暖纸白）
  - `--color-bg-card: #FFFFFF`
  - `--color-border: #E5E7EB`
  - `--color-text-primary: #111827` / `--color-text-secondary: #4B5563` / `--color-text-muted: #9CA3AF`
- **风险语义色（必须满足「颜色 + 图标 + 文字标签」三重无障碍编码）**：
  - 高危陷阱：`#DC2626` / `rgba(220, 38, 38, 0.16)` / `⛔ 高危陷阱`
  - 谨慎注意：`#D97706` / `rgba(217, 119, 6, 0.16)` / `⚠️ 谨慎协商`
  - 合规友好：`#059669` / `rgba(5, 150, 105, 0.14)` / `✅ 合规友好`
  - 致命留白：`#4F46E5` / `rgba(79, 70, 229, 0.12)` / `🧩 缺失保护`
- **字体与圆角**：
  - 正文：`'Inter', 'PingFang SC', 'Noto Sans SC', sans-serif`
  - 数字/法条/金额：`'JetBrains Mono', ui-monospace, monospace` + `tabular-nums`
  - 圆角：卡片 `16px`、按钮/输入框 `10px`、药丸标签 `9999px`

### 5.2 四大核心微交互（必做）
1. **照妖镜扫描动效**：分析期在原图上匀速扫过翡翠绿发光渐变线；分析完成瞬间，高亮框按从上到下 `stagger: 80ms` 弹性浮现（`scale: 0.96 → 1, opacity: 0 → 1`）。
2. **双栏双向联动脉冲**：点击左侧红/黄框 → 右侧滚动展开对应卡片；点击右侧卡片 → 左侧平滑滚动居中并触发 `2 次` 柔和波纹扩散（Pulse Ring）。
3. **隐私盾横向擦除**：切换隐私打码开关时，磨砂灰条 + 小锁图标以横向遮罩动画平滑覆盖/揭开敏感词。
4. **仪表盘数字滚动**：安全评分在 `0.8s` 内从 `0` 缓动跳动到最终分数，颜色随分数段（`<60` 红 / `60–79` 黄 / `≥80` 绿）联动变化。

### 5.3 响应式与快捷键
- 桌面端工作台：`55% / 45%` 左右分栏，`calc(100vh - 56px)` 双栏独立滚动。
- 移动端（`< 768px`）：上方 `45%` 原图透视区 + 下方 `55%` 可拖拽上拉底部抽屉（Bottom Sheet）。
- 键盘快捷键：`↑ / ↓` 切换风险条款并联动原图定位，`Esc` 关闭抽屉/弹窗，`Ctrl + Shift + D` 切换演示模式。

---

## 6. 核心接口契约

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 健康检查（验证数据库连接与 pgvector 扩展） |
| `POST` | `/api/contracts/upload` | 上传图片/PDF（`file`, `contract_type`, `privacy_shield`, `burn_after_read`），返回 `contract_id` 与页图元数据 |
| `GET` | `/api/contracts/{id}/analyze/stream` | **SSE 流式接口**：依次推送 `stage`（`ocr` → `privacy` → `rag` → `llm`），完成后推送完整 `result` JSON |
| `GET` | `/api/contracts/{id}` | 获取审查结果、归一化高亮坐标、脱敏坐标与缺失条款 |
| `POST` | `/api/negotiation/simulate` | AI 谈判预演沙盒（传入条款、角色 `landlord|hr|platform`、历史对话，返回对手回复 + 破局建议） |
| `POST` | `/api/community/traps` | 提交二次脱敏后的霸王条款至公益避坑基因库 |
| `GET` | `/api/community/traps` | 分页检索社区避坑库（支持 `contract_type`、`city`、`risk_tag`、`q`）+ 公益看板统计 |
| `GET` | `/api/demo/presets` | 获取 3 份预设演示合同摘要与完整缓存数据 |

---

## 7. 分阶段开发执行规范（Phase 1 → Phase 5）

后续 Agent 必须按阶段顺序推进，**每次仅聚焦当前指派的 Phase**，完成本阶段全部验收项并汇报后再进入下一阶段：

- **Phase 1（底座与知识库）**：初始化目录、`docker-compose.yml`、`.env.example`、FastAPI + PostgreSQL (`pgvector`) 模型与迁移、导入 `laws_seed.json`（≥50 条核心法条）、`checklists.json`、`community_seed.json`。
  - *验收*：`/api/health` 返回正常，数据库 5 张表与种子数据均成功写入。
- **Phase 2（AI 核心链路）**：实现 `ocr_service`、`privacy_shield`、`rag_service`、`llm_analyzer`（DeepSeek Strict JSON）、上传与 SSE 流式接口。
  - *验收*：端到端测试上传带手机号/身份证号的合同图，SSE 正常输出脱敏坐标、高亮框坐标、风险项与缺失条款。
- **Phase 3（首页与照妖镜工作台）**：搭建 Next.js 15 Design Tokens、导航栏、首页极速上传与样例入口、`/analyze/[id]` 双栏透视工作台与 4 大微交互、缺失保护与《补充协议》、维权证据清单。
  - *验收*：`npm run build` 零报错；桌面与移动端布局正常；左右双栏联动、隐私打码切换与扫描动效丝滑。
- **Phase 4（谈判沙盒、公益社区、普法百科与导出）**：实现谈判预演接口与 `NegotiationDrawer`、`/community` 公益避坑基因库与一键脱敏贡献弹窗、`/wiki` 普法百科与 12348 维权页、`ReportExporter`。
  - *验收*：可从工作台直接发起谈判演练并成功将脱敏条款贡献至社区列表；所有导航入口无死链。
- **Phase 5（仿真演示资产与全流程联调）**：脚本生成 3 张高危仿真合同高清图并构建 `demo_presets.json`；验证断网演示模式与 `Ctrl+Shift+D`；按 PRD 第 6 节 3 分钟 Demo 脚本完整走查并修复边角问题。
  - *验收*：Docker Compose 一键拉起前后端与数据库，真实上传链路与 3 份演示合同全流程零报错通过。

---

## 8. Agent 协作与质量约束

1. **只做增量与必要改动**：严格遵守当前任务范围，不擅自重构无关模块，不删除用户已有文档。
2. **类型与构建门禁**：
   - 前端修改后必须验证 TypeScript 类型检查与构建（`npm run build` 或 `npx tsc --noEmit`）。
   - 后端修改后必须验证依赖导入、Pydantic Schema 校验及关键 API 测试通过。
3. **环境变量与跨平台兼容**：同时兼容 Windows 本地开发与 Linux Docker 容器部署（路径统一使用 `pathlib.Path`，避免硬编码反斜杠）。
4. **明确汇报**：每个阶段完成时，列出新增/修改的关键文件、已执行的验证命令及结果、以及存在的限制或待配置项（如 `DEEPSEEK_API_KEY`）。
