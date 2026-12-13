# 「合同照妖镜」全栈技术开发文档

> 本文档面向全栈比赛快速落地设计，兼顾**工程完整度（20%）**与**开发效率**。核心架构采用 `Next.js + FastAPI + PostgreSQL (pgvector) + 多模态大模型`，一套数据库同时解决业务存储与法律 RAG 向量检索。

---

## 1. 系统总体架构

```mermaid
flowchart LR
    subgraph Client["前端层 (Next.js + Tailwind + Framer Motion)"]
        UI1["上传与隐私盾预览"]
        UI2["双栏透视画布 (Canvas/SVG 高亮层)"]
        UI3["谈判沙盒 & 公益避坑社区"]
    end

    subgraph Server["后端层 (FastAPI + Python)"]
        API["RESTful API & SSE 进度推送"]
        OCR["OCR 文本与坐标提取"]
        MASK["隐私盾脱敏引擎 (Regex + NER)"]
        RAG["法律知识库检索 (pgvector)"]
        LLM["大模型结构化推理 (Strict JSON)"]
    end

    subgraph Storage["存储与外部服务"]
        DB[("PostgreSQL + pgvector")]
        OSS[("本地/对象存储 (可阅后即焚)")]
        MODEL["多模态/推理大模型 API"]
    end

    Client <-->|"HTTP / SSE"| API
    API --> OCR --> MASK --> RAG --> LLM
    LLM <--> MODEL
    RAG <--> DB
    API <--> DB
    API <--> OSS
```

---

## 2. 技术栈选型

| 层级 | 推荐选型 | 选型理由 |
| :--- | :--- | :--- |
| **前端框架** | Next.js 15 (App Router) + TypeScript | SSR/路由开箱即用，全栈比赛主流加分栈 |
| **样式与动效** | Tailwind CSS + Framer Motion + Lucide Icons | 极速还原现代轻法务 UI，轻松实现扫描线与双栏联动动效 |
| **文档渲染** | `pdfjs-dist` + HTML5 Canvas / SVG Overlay | 前端直接渲染 PDF 转图片，叠加归一化坐标（0–1）高亮框，缩放不偏移 |
| **后端框架** | FastAPI (Python 3.11+) + Pydantic v2 | 原生异步、自动生成 OpenAPI 文档、与 OCR/RAG/LLM 生态无缝衔接 |
| **数据库与向量库** | PostgreSQL 16 + `pgvector` 插件 | **一套库搞定关系型业务数据 + 法律条文向量检索**，运维零负担 |
| **OCR 引擎** | PaddleOCR（本地免费）或 阿里云/腾讯云通用文字识别（含位置坐标） | 必须返回每一行文本的 `bbox: [x1, y1, x2, y2]` 归一化坐标 |
| **大模型与 Embedding** | 兼容 OpenAI / Gemini SDK（支持 Structured Outputs JSON 模式） | 强约束 JSON 输出，保证前端渲染零崩溃 |
| **部署方式** | Docker Compose（前端 + 后端 + Postgres） | 本地开发与评委/云端部署一键拉起 |

---

## 3. 项目目录结构（Monorepo）

```text
contract-lens/
├── frontend/                     # Next.js 前端
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx          # 首页（上传 + 样例试照）
│   │   │   ├── analyze/[id]/     # 照妖镜双栏核心工作台
│   │   │   └── community/        # 公益避坑基因库
│   │   ├── components/
│   │   │   ├── ContractCanvas.tsx     # 原图渲染 + 扫描动效 + SVG 高亮框 + 隐私马赛克
│   │   │   ├── RiskPanel.tsx          # 右侧仪表盘 + 风险/缺失条款卡片
│   │   │   ├── NegotiationDrawer.tsx  # 三档话术 + AI 谈判预演沙盒
│   │   │   └── ReportExporter.tsx     # 排雷体检报告长图/PDF导出
│   │   └── lib/api.ts            # API 与 SSE 客户端封装
├── backend/                      # FastAPI 后端
│   ├── app/
│   │   ├── main.py               # 入口与 CORS 配置
│   │   ├── models/               # SQLAlchemy 表模型
│   │   ├── schemas/              # Pydantic 请求与 AI 输出 Schema
│   │   ├── routers/              # contracts.py / negotiation.py / community.py
│   │   └── services/
│   │       ├── ocr_service.py    # 图片/PDF 转图 + 带坐标 OCR
│   │       ├── privacy_shield.py # 隐私敏感词识别、打码坐标生成与文本替换
│   │       ├── rag_service.py    # 法律条文 & 必含条款清单检索
│   │       └── llm_analyzer.py   # Prompt 组装 + Strict JSON 审查推理
├── knowledge_base/               # 法律知识库脚本与种子数据
│   ├── laws_seed.json            # 《民法典》《劳动合同法》核心条文切片
│   ├── checklists.json           # 租房/求职/零工“必含保护条款清单”
│   └── demo_presets.json         # 比赛现场 3 份高危演示合同预设缓存
└── docker-compose.yml
```

---

## 4. 数据库设计（PostgreSQL + pgvector）

```mermaid
erDiagram
    users ||--o{ contracts : "uploads"
    contracts ||--o{ contract_risks : "has"
    contracts ||--o{ community_traps : "contributes"

    users {
        uuid id PK
        varchar nickname
        varchar role "user | volunteer | admin"
        timestamp created_at
    }
    contracts {
        uuid id PK
        uuid user_id FK
        varchar title
        varchar contract_type "rent | labor | gig | consume"
        int safety_score
        boolean burn_after_read
        jsonb pages_meta "原图URL与尺寸"
        jsonb ocr_lines "带行号与bbox的脱敏文本"
        jsonb missing_clauses "缺失条款与补充协议"
        timestamp created_at
    }
    contract_risks {
        uuid id PK
        uuid contract_id FK
        varchar level "high | medium | safe"
        varchar category_tag
        jsonb line_indices "对应OCR行号数组"
        jsonb bboxes "归一化高亮框坐标"
        text quote_text
        text plain_explain
        text loss_estimate
        varchar law_ref
        text rewrite_clause
        jsonb negotiation_scripts "soft/firm/strong三档话术"
    }
    law_chunks {
        serial id PK
        varchar contract_type
        varchar law_name
        varchar article_no
        text content
        vector embedding "1536或768维向量"
    }
    community_traps {
        uuid id PK
        varchar contract_type
        varchar city
        varchar risk_tag
        text masked_clause "严格脱敏后的黑条款"
        text plain_warning
        text counter_clause
        int hit_count
        varchar status "pending | approved"
        timestamp created_at
    }
```

### 核心建表 SQL 片段
```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE law_chunks (
    id SERIAL PRIMARY KEY,
    contract_type VARCHAR(32) NOT NULL, -- rent / labor / gig / general
    law_name VARCHAR(128) NOT NULL,     -- 如：中华人民共和国民法典
    article_no VARCHAR(64) NOT NULL,    -- 如：第497条
    content TEXT NOT NULL,
    embedding VECTOR(768)               -- 维度与所选 Embedding 模型保持一致
);

CREATE INDEX idx_law_chunks_embedding
ON law_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);
```

---

## 5. 核心 AI 工作流与关键技术实现

### 5.1 关键难点突破：如何把 AI 风险精准高亮到原图位置？
**不要让大模型直接预测像素坐标（会严重漂移）！** 采用**「行号索引映射法」**：
1. OCR 识别每页合同，给每一行文本分配唯一索引 `L1, L2, L3...`，后端保存映射表：
   `{"L12": {"page": 1, "bbox": [0.12, 0.45, 0.88, 0.49], "text": "乙方提前退租押金不退且需赔偿200%违约金"}}`（坐标全部归一化到 `0~1`，适配前端任意缩放）。
2. 发送给大模型的合同文本格式为：
   ```text
   [L1] 房屋租赁合同
   ...
   [L12] 乙方提前退租押金不退且需赔偿200%违约金
   ```
3. 要求大模型在输出每条风险时，**只需返回对应的行号数组**（如 `"line_ids": ["L12", "L13"]`）。
4. 后端拿到 `line_ids` 后，从映射表反查合并对应的 `bbox` 坐标返回给前端，前端 SVG 覆盖层即可**像素级精准高亮**！

### 5.2 隐私盾脱敏流水线
* 对 OCR 后的每一行文本执行正则 + 轻量 NER 检测：
  * 身份证号（18 位）、手机号（11 位）、银行卡号（16–19 位）、甲方/乙方后紧跟的姓名、详细门牌号。
* 记录命中的 `mask_bboxes` 传给前端画磨砂遮罩；同时在送入大模型前将明文替换为 `[已脱敏-手机号]`、`[已脱敏-姓名]`，实现真正的隐私安全。

### 5.3 核心审查 Strict JSON Schema（Pydantic 定义）
```python
from pydantic import BaseModel, Field
from typing import List, Literal

class NegotiationScripts(BaseModel):
    soft: str = Field(description="委婉试探版微信话术，不伤和气")
    firm: str = Field(description="有理有据版，引用常识与法规")
    strong: str = Field(description="底线强硬版，明确拒绝违法条款")

class RiskItem(BaseModel):
    level: Literal["high", "medium", "safe"]
    category_tag: str = Field(description="短标签，如：押金克扣、天价违约金")
    line_ids: List[str] = Field(description="命中的原文行号，如 ['L12', 'L13']")
    quote_text: str
    plain_explain: str = Field(description="50字以内大白话解读，直指要害")
    loss_estimate: str = Field(description="最坏情况量化损失预估")
    law_ref: str = Field(description="引用的RAG法条，如：《民法典》第585条")
    rewrite_clause: str = Field(description="修改后的公平条款文本")
    negotiation_scripts: NegotiationScripts

class MissingClause(BaseModel):
    title: str = Field(description="缺失的关键保护点，如：未约定押金退还时限")
    why_important: str
    supplement_text: str = Field(description="可直接附在合同末尾的补充协议条款")

class ContractAuditResult(BaseModel):
    contract_type: Literal["rent", "labor", "gig", "consume"]
    safety_score: int = Field(ge=0, le=100)
    summary: str
    risks: List[RiskItem]
    missing_clauses: List[MissingClause]
```

---

## 6. 核心 RESTful API 接口清单

| 方法 | 路径 | 功能说明 |
| :--- | :--- | :--- |
| `POST` | `/api/contracts/upload` | 上传图片/PDF，返回 `contract_id` 与隐私脱敏后的原图元数据 |
| `GET` | `/api/contracts/{id}/analyze/stream` | **SSE 流式接口**：推送分析阶段进度，完成后推送完整 `ContractAuditResult` JSON |
| `GET` | `/api/contracts/{id}` | 获取历史合同审查详情（含高亮坐标与缺失条款） |
| `POST` | `/api/negotiation/simulate` | AI 谈判预演沙盒接口（传入条款 + 角色 + 对话历史，返回模拟对手回复与破局提示） |
| `POST` | `/api/community/traps` | 一键将已脱敏的风险条款贡献至公益避坑基因库 |
| `GET` | `/api/community/traps` | 分页检索公益避坑库（支持 `contract_type`、`city`、`q` 筛选）+ 公益统计数据 |
| `GET` | `/api/demo/presets` | 获取 3 份比赛演示预设合同列表，支持一键零延迟加载完整工作台 |

---

## 7. 14 天全栈比赛冲刺排期建议

| 阶段 | 时间 | 核心交付物 |
| :--- | :--- | :--- |
| **Phase 1：底座与数据** | Day 1–3 | 初始化 Next.js + FastAPI + Docker Postgres(pgvector)；整理 50 条高频《民法典》《劳动合同法》核心法条与 3 类合同“必含条款清单”入库 |
| **Phase 2：AI 核心链路** | Day 4–6 | 跑通「上传 → 带坐标 OCR → 隐私盾正则脱敏 → RAG 检索 → Strict JSON 输出」全链路并调优 Prompt |
| **Phase 3：高颜值工作台** | Day 7–10 | 完成首页、**双栏原件透视工作台（扫描动效 + SVG 高亮层 + 双向定位）**、缺失条款与三档谈判话术抽屉 |
| **Phase 4：公益闭环与打磨** | Day 11–12 | 完成公益避坑基因库社区页、一键脱敏贡献弹窗、谈判预演沙盒与长图导出 |
| **Phase 5：兜底与答辩演练** | Day 13–14 | 录制 3 份高危样例合同的离线缓存兜底数据（防现场断网）；反复演练 3 分钟 Demo 脚本 |

> **现场防翻车铁律**：务必在 `knowledge_base/demo_presets.json` 中提前跑通并缓存好 3 份真实感合同的完整 OCR + AI 审查结果，并在演示模式开启时保留 1.5 秒的“照妖镜扫描动效”，确保无论答辩现场网络多差都能丝滑拿满展示分！
