# 部署清单：Trae（前端）+ Render（后端）+ Neon（数据库）

> 目标：前端由 Trae 托管，FastAPI 后端跑在 Render Docker 服务，数据落在 Neon PostgreSQL（pgvector）。
> 本文不含任何真实密钥，所有敏感值一律在平台控制台配置。

---

## 1. 部署拓扑

```text
浏览器 → Trae 托管前端（Next.js，构建期注入 NEXT_PUBLIC_API_BASE_URL）
       → Render Docker 服务（FastAPI，监听平台注入的 $PORT）
       → Neon PostgreSQL（pgvector，sslmode=require）
```

- 前端只做静态页面与 API 调用，不需要 Node 服务端能力。
- 后端镜像入口固定为 `backend/Dockerfile`，启动命令为 `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`。
- 数据库连接串由 Render 环境变量 `DATABASE_URL` 注入，后端会自动把 `sslmode=require` 转换为 asyncpg 可用的 `ssl=require`，并去掉 `channel_binding`。

---

## 2. Neon（数据库）

1. 新建 Project，区域建议与 Render 同区（如 Singapore），记下数据库名（默认 `neondb`）与角色名。
2. 在 Dashboard → Connect 复制连接串，优先选择 **Pooled connection**，形如：
   `postgresql://<user>:<password>@<host>/<db>?sslmode=require&channel_binding=require`
3. 无需手动建表：后端启动时会执行 `CREATE EXTENSION IF NOT EXISTS vector` 与 `create_all`，并只在表为空时导入种子（81 条法条、6 条避坑样本），重复重启不会重复插入。
4. 若提示无权限创建扩展，请在 Neon SQL Editor 手动执行一次：
   `CREATE EXTENSION IF NOT EXISTS vector;`

---

## 3. Render（后端）

### 方式 A：Blueprint（推荐）

仓库根目录已提供 `render.yaml`，在 Render 选择 **New → Blueprint**，连接仓库后按提示创建。

### 方式 B：手动创建

- New → Web Service → Deploy an existing image / Build from Dockerfile
- Dockerfile Path：`backend/Dockerfile`；Docker Context：`.`（仓库根目录）
- Health Check Path：`/api/health`
- 端口：无需填写，平台会注入 `PORT`，后端自动读取

### 需要配置的环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | Neon 连接串（含 `sslmode=require`） |
| `DEEPSEEK_API_KEY` | 是 | 仅放 Render 环境变量，禁止写进仓库或前端 |
| `DEEPSEEK_BASE_URL` | 否 | 默认 `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | 否 | 默认 `deepseek-chat` |
| `CORS_ORIGINS` | 是 | Trae 前端域名，逗号分隔；本地调试可追加 `http://localhost:3001` |
| `UPLOAD_DIR` | 否 | 建议 `/tmp/contractlens-uploads`（容器内可写目录） |
| `EMBEDDING_ENABLED` | 否 | 免费实例建议 `false`，RAG 自动走关键词召回 |
| `LOG_LEVEL` | 否 | 默认 `INFO` |

> 免费实例 512MB 内存跑 RapidOCR 偏紧，首次 OCR 可能较慢；若出现 OOM 请升级到 2GB 及以上的 Starter 实例。

### 部署后自检

1. `GET https://<render-service>.onrender.com/api/health` 返回 `status=ok`，`tables.law_chunks=81`、`community_traps=6`。
2. 重启（Manual Deploy）后再次检查：种子数量不变，日志出现「已有 81 条数据，跳过种子导入」。
3. `POST /api/negotiation/simulate` 连续两次同参数调用，返回内容不完全相同且 `fallback=false`。

---

## 4. Trae（前端）

1. 导入同一仓库，Root Directory 设为 `frontend`，框架识别为 Next.js。
2. 构建环境变量：
   - `NEXT_PUBLIC_API_BASE_URL=https://<render-service>.onrender.com`（结尾不要带斜杠）
3. 该变量是**构建期注入**：后端地址变更后必须重新构建部署，改运行期变量无效。
4. 首次部署完成后，把 Trae 给出的访问域名回填到 Render 的 `CORS_ORIGINS` 并重启后端。
5. 若后端只返回同域请求，也可把前端 `next.config.ts` 的 rewrites 指向公网后端；当前默认直接使用 `NEXT_PUBLIC_API_BASE_URL`。

---

## 5. Render 冷启动与前端表现

- 免费实例 15 分钟无请求会休眠，唤醒约需 30–60 秒。
- 前端已统一处理：网关 502/503/504、GET 超时、连接失败都会转换为「服务唤醒中，请稍候…」，首页会自动重试（间隔 8 秒，最多 6 次），不会白屏或弹英文错误。
- 上传与谈判为 POST 请求，失败时会给出中文原因与「样例合同/重试本轮」出口。

---

## 6. 数据与文件持久性

| 数据 | 存放位置 | 重启/重新部署后 |
| --- | --- | --- |
| 合同、风险、法条、社区样本 | Neon | 保留 |
| 非阅后即焚的上传页图 | 容器 `UPLOAD_DIR` | 丢失（免费实例为临时磁盘） |
| 阅后即焚原图 | 后端内存 TTL 缓存 | 丢失（符合预期） |
| DeepSeek Key / CORS | Render 环境变量 | 保留 |

> 若需要长期保留上传页图，接入对象存储（S3/R2）后替换 `UPLOAD_DIR` 落盘逻辑；比赛演示不强制。

---

## 7. Git 提交前检查

```bash
git check-ignore -v .env          # 必须命中 .gitignore 的 .env
git ls-files .env .env.local      # 必须为空
git status --porcelain | grep -i env
grep -rn "sk-" frontend/src backend/app knowledge_base || true
```

- `.gitignore` 已覆盖 `.env`、`.env.*`、`uploads/`、`.next/`、`__pycache__/`。
- `.env.example` 只保留占位值，无任何真实密钥。
- 前端代码不读取、不包含 DeepSeek Key；Key 只存在于后端环境变量。

---

## 8. 已知限制

1. Render 免费实例休眠导致首次访问慢，答辩演示前建议先访问一次 `/api/health` 预热。
2. `EMBEDDING_ENABLED=false` 时法律检索为关键词召回，命中率略低于向量检索，但离线可用。
3. 后端为单实例部署，阅后即焚 TTL 缓存与上传临时目录不跨实例；横向扩容需改用 Redis + 对象存储。
4. SSE 审查链路依赖长连接，若前置代理超时过短，需把 Render 服务超时调到 120 秒以上。
