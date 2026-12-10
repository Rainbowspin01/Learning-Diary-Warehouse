'use strict';

/**
 * 知境 AI 后端服务层（零依赖 Node HTTP 服务）
 *
 * - POST /api/ask    无状态转发 DeepSeek chat/completions，不保存对话
 * - POST /api/search 纯规则判定搜索意图，不调用模型
 * - POST /api/graph  知识星图生成：缓存命中直接返回，未命中创建异步任务并返回 jobId
 * - GET  /api/graph/status?jobId= 查询异步任务状态（pending / running / done / error）
 * - POST /api/timeline 科研时光机生成：与星图同一套异步任务机制
 * - 其余请求返回 frontend/ 下的静态资源，保证前端与接口同域部署
 *
 * 安全约定：
 * - 密钥只从环境变量读取，代码中不出现任何明文 key
 * - 不持久化对话内容，不打印问题 / 回答正文
 */

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

/**
 * node:sqlite 自 Node 22.5 起才是内置模块。这里惰性加载：
 * 缺失时降级为进程内存缓存，保证在 Node 20 运行时也能正常启动。
 */
let DatabaseSync = null;

function loadSqlite() {
  if (DatabaseSync) return DatabaseSync;
  try {
    DatabaseSync = require('node:sqlite').DatabaseSync;
  } catch (error) {
    log(`[cache] 当前运行时无 node:sqlite code=${(error && error.code) || 'unknown'}`);
  }
  return DatabaseSync;
}

/* ------------------------------------------------------------------ */
/* 环境变量                                                            */
/* ------------------------------------------------------------------ */

function loadEnvFile(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;
    const eq = text.indexOf('=');
    if (eq < 1) continue;
    const key = text.slice(0, eq).trim();
    let value = text.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const AI_API_KEY = process.env.AI_API_KEY || '';
const AI_BASE_URL = (process.env.AI_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const AI_MODEL = process.env.AI_MODEL || 'deepseek-flash';
const PORT = Number(process.env.PORT || 5501);

const FRONTEND_DIR = path.join(__dirname, 'frontend');

const LIMITS = {
  questionMax: 500,
  historyMessages: 12, // 最近 6 轮（user + assistant）
  queryMin: 2,
  queryMax: 80,
  ratePerMinute: 10,
  dailyModelCalls: 400,
  timeoutMs: 20 * 1000,
  bodyBytes: 64 * 1024,
  topicMin: 2,
  topicMax: 80,
  graphStepTimeoutMs: 45 * 1000,
  graphPerHour: 10,
  graphNodesMin: 12,
  graphNodesMax: 16,
  graphEdgesMin: 12,
  graphEdgesMax: 30,
  timelineEventsMin: 7,
  timelineEventsMax: 10,
};

const MSG = {
  busy: '助手暂时忙不过来了，请稍后再试',
  quota: '今日体验额度已用完，请明天再来',
  rateLimited: '请求太频繁，请稍后再试',
  rateLimitedAsk: '提问太频繁了，请稍等一分钟再试',
  badQuery: '请输入 2—80 个字符',
  badTopic: '请输入 2—80 个字符',
  graphFailed: '这个主题暂时生成失败，换个说法或稍后再试',
  timelineFailed: '这个主题的时间轴暂时生成失败，换个说法或稍后再试',
};

/* ------------------------------------------------------------------ */
/* 通用工具                                                            */
/* ------------------------------------------------------------------ */

function log(line) {
  // 只记录时间、路径、状态等元信息；严禁写入问题与回答正文
  console.log(`${new Date().toISOString()} ${line}`);
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function charLength(text) {
  return Array.from(text).length;
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > LIMITS.bodyBytes) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * 只允许同站来源：比对 Origin 的 host 与本请求的 host。
 * 没有 Origin 头的客户端（curl / Postman 等非浏览器调用）放行。
 */
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let host;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const headerHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  return Boolean(headerHost) && host.toLowerCase() === headerHost.toLowerCase();
}

/* ------------------------------------------------------------------ */
/* 限流与每日额度（进程内存，不持久化）                                 */
/* ------------------------------------------------------------------ */

const ipWindows = new Map(); // ip -> { start: number, count: number }
let daily = { date: localDateKey(), count: 0 };

function localDateKey() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function hitRateLimit(ip) {
  const now = Date.now();
  const record = ipWindows.get(ip);
  if (!record || now - record.start >= 60 * 1000) {
    ipWindows.set(ip, { start: now, count: 1 });
    pruneIpWindows(now);
    return false;
  }
  record.count += 1;
  return record.count > LIMITS.ratePerMinute;
}

function pruneIpWindows(now) {
  if (ipWindows.size <= 5000) return;
  for (const [ip, record] of ipWindows) {
    if (now - record.start >= 60 * 1000) ipWindows.delete(ip);
  }
}

/** 全局每日模型调用额度：返回 true 表示本次仍可调用 */
function consumeDailyQuota() {
  const key = localDateKey();
  if (daily.date !== key) daily = { date: key, count: 0 };
  if (daily.count >= LIMITS.dailyModelCalls) return false;
  daily.count += 1;
  return true;
}

/** 知识星图新生成限流：单 IP 每小时 10 次，缓存命中不计入 */
const graphWindows = new Map();
function hitGraphLimit(ip) {
  const now = Date.now();
  const record = graphWindows.get(ip);
  if (!record || now - record.start >= 60 * 60 * 1000) {
    graphWindows.set(ip, { start: now, count: 1 });
    return false;
  }
  record.count += 1;
  return record.count > LIMITS.graphPerHour;
}

/** 距离限流窗口重置还需等待多少分钟（至少 1 分钟） */
function graphRateLimitMinutes(ip) {
  const record = graphWindows.get(ip);
  if (!record) return 1;
  const remaining = 60 * 60 * 1000 - (Date.now() - record.start);
  return Math.max(1, Math.ceil(remaining / 60000));
}

/* ------------------------------------------------------------------ */
/* 知识星图缓存（SQLite，进程内单连接）                                 */
/* ------------------------------------------------------------------ */

const SEED_DIR = path.join(__dirname, 'data');
const DATA_DIR = process.env.MINDSPACE_DATA_DIR
  ? path.resolve(process.env.MINDSPACE_DATA_DIR)
  : SEED_DIR;
const DB_PATH = path.join(DATA_DIR, 'mindspace.db');
const GRAPH_SEED_FILE = path.join(SEED_DIR, 'seed-graphs.json');
const TIMELINE_SEED_FILE = path.join(SEED_DIR, 'seed-timelines.json');

let graphDb = null;
let cacheBackend = 'none';
const memoryCache = { graphs: new Map(), timelines: new Map() };

function normalizeTopicKey(topic) {
  const base = String(topic).trim().toLowerCase().replace(/\s+/g, '');
  const stripped = base.replace(/基础$/, '');
  return stripped || base;
}

/**
 * 历史缓存里「深度学习」与「深度学习基础」曾被当成两个键。
 * 启动时按新归一键合并：时光机取事件最多的版本，星图取较新生成的版本。
 */
function mergeAliasRows(table, pickPreferred) {
  const rows = graphDb.prepare(`SELECT topic_key, data, created_at FROM ${table}`).all();
  const groups = new Map();
  rows.forEach((row) => {
    const key = normalizeTopicKey(row.topic_key);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  const remove = graphDb.prepare(`DELETE FROM ${table} WHERE topic_key = ?`);
  const insert = graphDb.prepare(`INSERT INTO ${table} (topic_key, data, created_at) VALUES (?, ?, ?)`);
  groups.forEach((group, key) => {
    if (group.length === 1 && group[0].topic_key === key) return;
    const preferred = group.reduce((best, row) => (pickPreferred(row, best) ? row : best));
    group.forEach((row) => remove.run(row.topic_key));
    insert.run(key, preferred.data, preferred.created_at);
    log(`[cache] 合并 ${table} key=${key} rows=${group.length}`);
  });
}

const countJsonArray = (data, field) => {
  try {
    const parsed = JSON.parse(data);
    return Array.isArray(parsed[field]) ? parsed[field].length : 0;
  } catch {
    return 0;
  }
};

function migrateTopicAliases() {
  if (!graphDb) return;
  try {
    graphDb.exec('BEGIN');
    mergeAliasRows('timelines', (row, best) => {
      const rowCount = countJsonArray(row.data, 'events');
      const bestCount = countJsonArray(best.data, 'events');
      if (rowCount !== bestCount) return rowCount > bestCount;
      return row.created_at > best.created_at;
    });
    mergeAliasRows('graphs', (row, best) => {
      if (row.created_at !== best.created_at) return row.created_at > best.created_at;
      return countJsonArray(row.data, 'nodes') > countJsonArray(best.data, 'nodes');
    });
    graphDb.exec('COMMIT');
  } catch (error) {
    try { graphDb.exec('ROLLBACK'); } catch {}
    log(`[cache] 别名合并失败 code=${(error && error.code) || 'unknown'}`);
  }
}

function openGraphDb() {
  // MINDSPACE_CACHE=memory 用于在没有 node:sqlite 的运行时（如 Node 20）本地验证降级路径
  const Sqlite = process.env.MINDSPACE_CACHE === 'memory' ? null : loadSqlite();
  if (Sqlite) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      graphDb = new Sqlite(DB_PATH);
      graphDb.exec(
        'CREATE TABLE IF NOT EXISTS graphs (topic_key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL)',
      );
      graphDb.exec(
        'CREATE TABLE IF NOT EXISTS timelines (topic_key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL)',
      );
      migrateTopicAliases();
      seedGraphCache();
      seedTimelineCache();
      cacheBackend = 'sqlite';
      log(`[cache] backend=sqlite path=${DB_PATH}`);
      return graphDb;
    } catch (error) {
      graphDb = null;
      log(`[cache] SQLite 不可用 code=${(error && error.code) || 'unknown'}，降级为内存缓存`);
    }
  }
  cacheBackend = 'memory';
  seedGraphCache();
  seedTimelineCache();
  log(
    `[cache] backend=memory graphs=${memoryCache.graphs.size} timelines=${memoryCache.timelines.size}（实例回收后缓存丢失）`,
  );
  return null;
}

/** 把清洗后的预置星图写入缓存；同一份数据同时映射多个主题键 */
function seedGraphCache() {
  if (!fs.existsSync(GRAPH_SEED_FILE)) return;
  let seed;
  try {
    seed = JSON.parse(fs.readFileSync(GRAPH_SEED_FILE, 'utf8'));
  } catch {
    log('[graph] 种子数据解析失败，已跳过');
    return;
  }
  const upsert = graphDb
    ? graphDb.prepare(
        'INSERT INTO graphs (topic_key, data, created_at) VALUES (?, ?, ?) ON CONFLICT(topic_key) DO NOTHING',
      )
    : null;
  const createdAt = new Date().toISOString();
  let count = 0;
  seed.forEach((entry) => {
    if (!entry || typeof entry.topic !== 'string' || !entry.graph || !Array.isArray(entry.graph.nodes)) return;
    const payload = JSON.stringify(entry.graph);
    const keys = [entry.topic, ...(Array.isArray(entry.aliases) ? entry.aliases : [])];
    keys.forEach((alias) => {
      if (typeof alias !== 'string' || !alias.trim()) return;
      const key = normalizeTopicKey(alias);
      if (upsert) upsert.run(key, payload, createdAt);
      else if (!memoryCache.graphs.has(key)) memoryCache.graphs.set(key, { data: payload, createdAt });
      count += 1;
    });
  });
  log(`[graph] 种子缓存已就绪 keys=${count}`);
}

function readGraphCache(topicKey) {
  if (graphDb) {
    try {
      const row = graphDb.prepare('SELECT data, created_at FROM graphs WHERE topic_key = ?').get(topicKey);
      if (!row || typeof row.data !== 'string') return null;
      return { graph: JSON.parse(row.data), createdAt: row.created_at };
    } catch {
      log('[graph] 读取缓存失败，降级为重新生成');
      return null;
    }
  }
  const hit = memoryCache.graphs.get(topicKey);
  if (!hit) return null;
  try {
    return { graph: JSON.parse(hit.data), createdAt: hit.createdAt };
  } catch {
    return null;
  }
}

function writeGraphCache(topicKey, graph) {
  const payload = JSON.stringify(graph);
  const createdAt = new Date().toISOString();
  if (graphDb) {
    try {
      graphDb
        .prepare(
          'INSERT INTO graphs (topic_key, data, created_at) VALUES (?, ?, ?) ON CONFLICT(topic_key) DO UPDATE SET data = excluded.data, created_at = excluded.created_at',
        )
        .run(topicKey, payload, createdAt);
    } catch {
      log('[graph] 写入缓存失败，本次结果仍正常返回');
    }
    return;
  }
  memoryCache.graphs.set(topicKey, { data: payload, createdAt });
}

/** 把清洗后的预置时间轴写入缓存；同一份数据同时映射多个主题键 */
function seedTimelineCache() {
  if (!fs.existsSync(TIMELINE_SEED_FILE)) return;
  let seed;
  try {
    seed = JSON.parse(fs.readFileSync(TIMELINE_SEED_FILE, 'utf8'));
  } catch {
    log('[timeline] 种子数据解析失败，已跳过');
    return;
  }
  const upsert = graphDb
    ? graphDb.prepare(
        'INSERT INTO timelines (topic_key, data, created_at) VALUES (?, ?, ?) ON CONFLICT(topic_key) DO NOTHING',
      )
    : null;
  const createdAt = new Date().toISOString();
  let count = 0;
  seed.forEach((entry) => {
    if (!entry || typeof entry.topic !== 'string' || !entry.timeline || !Array.isArray(entry.timeline.events)) return;
    const payload = JSON.stringify(entry.timeline);
    const keys = [entry.topic, ...(Array.isArray(entry.aliases) ? entry.aliases : [])];
    keys.forEach((alias) => {
      if (typeof alias !== 'string' || !alias.trim()) return;
      const key = normalizeTopicKey(alias);
      if (upsert) upsert.run(key, payload, createdAt);
      else if (!memoryCache.timelines.has(key)) memoryCache.timelines.set(key, { data: payload, createdAt });
      count += 1;
    });
  });
  log(`[timeline] 种子缓存已就绪 keys=${count}`);
}

function readTimelineCache(topicKey) {
  if (graphDb) {
    try {
      const row = graphDb.prepare('SELECT data, created_at FROM timelines WHERE topic_key = ?').get(topicKey);
      if (!row || typeof row.data !== 'string') return null;
      return { timeline: JSON.parse(row.data), createdAt: row.created_at };
    } catch {
      log('[timeline] 读取缓存失败，降级为重新生成');
      return null;
    }
  }
  const hit = memoryCache.timelines.get(topicKey);
  if (!hit) return null;
  try {
    return { timeline: JSON.parse(hit.data), createdAt: hit.createdAt };
  } catch {
    return null;
  }
}

function writeTimelineCache(topicKey, timeline) {
  const payload = JSON.stringify(timeline);
  const createdAt = new Date().toISOString();
  if (graphDb) {
    try {
      graphDb
        .prepare(
          'INSERT INTO timelines (topic_key, data, created_at) VALUES (?, ?, ?) ON CONFLICT(topic_key) DO UPDATE SET data = excluded.data, created_at = excluded.created_at',
        )
        .run(topicKey, payload, createdAt);
    } catch {
      log('[timeline] 写入缓存失败，本次结果仍正常返回');
    }
    return;
  }
  memoryCache.timelines.set(topicKey, { data: payload, createdAt });
}

/* ------------------------------------------------------------------ */
/* 提示词与模型调用                                                    */
/* ------------------------------------------------------------------ */

const BASE_SYSTEM_PROMPT = [
  '你是「知境 AI」学习助手，服务于大学生的学习与科研。',
  '回答规则：',
  '1. 先给结论，再解释原因与细节。',
  '2. 涉及多个概念时，明确指出它们之间的关联（依赖、演进、对比、应用等）。',
  '3. 不确定的事实要直接说明不确定；禁止编造论文、作者、年份等来源信息。',
  '4. 与学习科研无关的问题礼貌简答，并引导回学习科研主题。',
  '5. 单次回答控制在 400 字以内，使用中文，可用要点列表，不使用表格。',
].join('\n');

function buildSystemPrompt(context) {
  if (!context) {
    return `${BASE_SYSTEM_PROMPT}\n\n当前场景：用户在 AI 问答页进行通用学习科研提问。`;
  }
  const node = context.node || '未命名节点';
  const points = context.points.length ? context.points.join('；') : '暂缺';
  return [
    BASE_SYSTEM_PROMPT,
    '',
    `当前场景：用户正在知识星图中追问节点「${node}」。`,
    `该节点核心要点：${points}。`,
    '优先围绕该节点的核心要点回答；若问题明显超出该节点范围，先简要说明，再提示用户可以前往「AI 问答」页继续深入。',
  ].join('\n');
}

/** 成功返回回答文本，任何失败返回 null（上游细节不外泄、不落日志） */
async function callChatModel(apiKey, messages, options = {}) {
  const timeoutMs = options.timeoutMs || LIMITS.timeoutMs;
  const maxTokens = options.maxTokens || 800;
  const tag = options.tag || 'ask';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: 0.3,
        max_tokens: maxTokens,
        stream: false,
        ...(options.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      let detail = '';
      try {
        detail = (await response.text()).replace(/\s+/g, ' ').slice(0, 180);
      } catch { /* 上游响应体不可读时只记录状态码 */ }
      log(`[${tag}] 上游失败 status=${response.status} model=${AI_MODEL}${detail ? ` detail=${detail}` : ''}`);
      return null;
    }
    const data = await response.json();
    const finishReason = String(data?.choices?.[0]?.finish_reason || '');
    if (options.meta) options.meta.finishReason = finishReason;
    if (finishReason === 'length') log(`[${tag}] 输出被截断 finish_reason=length`);
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      log(`[${tag}] upstream empty answer`);
      return null;
    }
    return answer.trim();
  } catch (error) {
    const reason = error && error.name === 'AbortError' ? 'timeout' : 'network';
    log(`[${tag}] upstream error=${reason}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* GET /api/health                                                    */
/* ------------------------------------------------------------------ */

function handleHealth(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { ok: false, message: '仅支持 GET 请求' });
  }
  // 只返回 Key 是否已配置的布尔值，绝不返回 Key 内容
  return sendJson(res, 200, { ok: true, model: AI_MODEL, keyConfigured: Boolean(AI_API_KEY) });
}

/* ------------------------------------------------------------------ */
/* POST /api/graph                                                    */
/* ------------------------------------------------------------------ */

const GRAPH_CATEGORIES = ['基础概念', '方法算法', '理论定理', '模型架构', '工具框架', '人物里程碑'];
const GRAPH_RELATION_TYPES = ['前置', '依赖', '实现', '应用', '影响', '相关'];

const GRAPH_NODE_PROMPT = [
  '你是「知境 AI」的知识星图生成器，服务于大学生的学习与科研。',
  '只输出一个合法 JSON 对象，不要 Markdown 代码块、不要解释文字、不要任何前后缀。',
  '目标结构示例：',
  '{"topic":"反向传播","nodes":[{"id":"backprop","name":"反向传播","category":"方法算法","intro":"训练神经网络的核心算法，通过误差反向传递计算梯度。它是深度学习能够端到端训练的基础。"}]}',
  '硬性约束：',
  '1. 节点 14 个（最多 16 个）。',
  '2. id 只能使用小写英文字母、数字与短横线，且必须唯一。',
  '3. category 只能取：基础概念、方法算法、理论定理、模型架构、工具框架、人物里程碑；一个都不许自创。6 个分类要尽量均衡覆盖，每个分类至少 1 个节点（确实不适用的除外），不允许某一分类占总数的四分之三。',
  '4. 节点名称必须使用学界规范术语，不用口语化简称（例如 VQE 必须写「变分量子本征求解器」）。',
  '5. intro 最多 2 句话，说清是什么与为什么重要，不超过 50 字。',
  '6. 本步只生成节点清单，不要输出 edges、keyPoints、prerequisites、sources 等字段。',
  '7. 直接给出结果，不要展开分析或输出思考过程；输出务必精简完整，确保 JSON 不被截断。',
].join('\n');

const GRAPH_DETAIL_PROMPT = [
  '你是「知境 AI」的知识星图生成器，服务于大学生的学习与科研。',
  '输入是一份已经确定的节点清单，不要新增、删除或改名节点。',
  '只输出一个合法 JSON 对象，不要 Markdown 代码块、不要解释文字、不要任何前后缀。',
  '目标结构示例：',
  '{"edges":[{"from":"backprop","to":"chain","type":"前置","desc":"链式法则是学习反向传播前需要先掌握的求导规则。"}],"details":[{"id":"backprop","keyPoints":["通过链式法则逐层计算损失对权重的梯度。","将误差从输出层反向传递到输入层。","与梯度下降配合迭代优化网络参数。"],"prerequisites":["链式法则"],"sources":[{"title":"Learning representations by back-propagating errors","author":"Rumelhart, Hinton, Williams","year":1986,"verified":true}]}]}',
  '硬性约束：',
  '1. edges 14—16 条；from / to 必须是输入节点清单里的 id，禁止自关联与重复边。',
  '2. type 只能取以下 6 种，并严格按定义与方向使用：',
  '   - 前置：A 是学 B 之前需要先懂的，from=A，to=B；',
  '   - 依赖：A 的成立以 B 为条件，from=A，to=B；',
  '   - 实现：A 是 B 的一种具体实现，from=A，to=B；',
  '   - 应用：A 作用于/应用于 B，方向 from=A，to=B；',
  '   - 影响：A 推动了 B 的出现，from=A，to=B；',
  '   - 相关：仅在以上都不适用时使用。',
  '3. desc 必须写清具体关系（16—35 字），禁止「在概念或应用场景上相关」这类套话。',
  '4. details 必须覆盖输入清单中的每一个节点 id，一个都不能少。',
  '5. keyPoints 必须恰好 3 条，每条 10—18 字，尽量简短。',
  '6. prerequisites 必须给出且不能为空：取值为输入节点清单里的 name（不是 id），每个节点只写 1—2 个最直接的前置，不能包含自己。',
  '7. sources 每个节点最多 1 条，只写你有把握的真实文献；没有把握时省略 sources 或写空数组；禁止编造论文、作者、年份。',
  '8. 注意年代与因果：感知机（1958）是反向传播（1986）的前身，不能写成它的后续发展；不得出现年代倒置。',
  '9. 直接给出结果，不要展开分析或输出思考过程；输出务必精简完整，确保 JSON 不被截断。',
].join('\n');

/** 修复常见的非严格 JSON：字符串内裸控制字符、尾随逗号、未加引号的公元前年份 */
function repairJsonText(text) {
  let repaired = text.replace(/"(?:[^"\\]|\\.)*"/g, (block) => block.replace(/[\u0000-\u001F]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
  repaired = repaired.replace(/,\s*([}\]])/g, '$1');
  repaired = repaired.replace(/:\s*公元前\s*(\d{1,4})/g, ': -$1').replace(/:\s*前\s*(\d{1,4})/g, ': -$1');
  return repaired;
}

/** 从模型输出中提取 JSON 对象；容忍 ```json 包裹与前后说明文字 */
function parseJsonObject(raw) {
  let text = String(raw == null ? '' : raw).trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return { ok: false, reasons: ['输出不是 JSON 对象'] };
  const slice = text.slice(start, end + 1);
  let data;
  try {
    data = JSON.parse(slice);
  } catch (error) {
    try {
      data = JSON.parse(repairJsonText(slice));
    } catch {
      return { ok: false, reasons: [`JSON 无法解析（${(error && error.message || 'syntax').slice(0, 50)}）`] };
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, reasons: ['输出不是 JSON 对象'] };
  return { ok: true, data };
}

/** 第一步校验：只校验节点清单 */
function validateNodesPayload(data, topic) {
  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  if (nodes.length < LIMITS.graphNodesMin || nodes.length > LIMITS.graphNodesMax) {
    return { ok: false, reasons: [`节点数量为 ${nodes.length}，需要 ${LIMITS.graphNodesMin}—${LIMITS.graphNodesMax} 个`] };
  }
  const reasons = [];
  const ids = new Set();
  const names = new Set();
  const cleanNodes = [];
  nodes.forEach((node, index) => {
    const label = `第 ${index + 1} 个节点`;
    if (!node || typeof node !== 'object') {
      reasons.push(`${label}格式不正确`);
      return;
    }
    const id = typeof node.id === 'string' ? node.id.trim() : '';
    if (!/^[a-z0-9-]{2,40}$/.test(id)) reasons.push(`${label}的 id 必须由小写英文、数字、短横线组成`);
    else if (ids.has(id)) reasons.push(`节点 id 重复：${id}`);
    if (id) ids.add(id);
    const name = typeof node.name === 'string' ? node.name.trim() : '';
    if (!name) reasons.push(`${label}缺少 name`);
    else if (names.has(name)) reasons.push(`节点名称重复：${name}`);
    if (name) names.add(name);
    const category = typeof node.category === 'string' ? node.category.trim() : '';
    if (!GRAPH_CATEGORIES.includes(category)) reasons.push(`${label}的分类「${category || '空'}」不在既定 6 类中`);
    const intro = typeof node.intro === 'string' ? node.intro.trim() : '';
    if (charLength(intro) < 8) reasons.push(`${label}的 intro 过短`);
    cleanNodes.push({ id, name, category, intro });
  });
  if (reasons.length) return { ok: false, reasons: reasons.slice(0, 8) };
  const safeTopic = typeof data.topic === 'string' && data.topic.trim() ? data.topic.trim().slice(0, LIMITS.topicMax) : topic;
  return { ok: true, topic: safeTopic, nodes: cleanNodes };
}

/** 第二步校验：关系 + 每个节点的要点、前置知识、来源 */
function validateDetailsPayload(data, nodes) {
  const ids = new Set(nodes.map((node) => node.id));
  const nameSet = new Set(nodes.map((node) => node.name));
  const reasons = [];

  const edges = Array.isArray(data.edges) ? data.edges : [];
  if (edges.length < LIMITS.graphEdgesMin || edges.length > LIMITS.graphEdgesMax) {
    reasons.push(`关系数量为 ${edges.length}，需要 ${LIMITS.graphEdgesMin}—${LIMITS.graphEdgesMax} 条`);
  }
  const seenPairs = new Set();
  const cleanEdges = [];
  edges.forEach((edge, index) => {
    const label = `第 ${index + 1} 条关系`;
    if (!edge || typeof edge !== 'object') {
      reasons.push(`${label}格式不正确`);
      return;
    }
    const from = typeof edge.from === 'string' ? edge.from.trim() : '';
    const to = typeof edge.to === 'string' ? edge.to.trim() : '';
    const validEndpoints = ids.has(from) && ids.has(to);
    if (!validEndpoints) reasons.push(`${label}的 from/to 指向不存在的节点`);
    if (from && from === to) reasons.push(`${label}存在自关联`);
    const pairKey = [from, to].sort().join('->');
    if (seenPairs.has(pairKey)) reasons.push(`${label}与已有关系重复`);
    if (validEndpoints && from !== to) seenPairs.add(pairKey);
    const type = typeof edge.type === 'string' ? edge.type.trim() : '';
    if (!GRAPH_RELATION_TYPES.includes(type)) reasons.push(`${label}的关系类型「${type || '空'}」不合法`);
    const desc = typeof edge.desc === 'string' ? edge.desc.trim() : '';
    if (charLength(desc) < 8 || desc.includes('在概念或应用场景上相关')) reasons.push(`${label}的 desc 需要写清具体关系`);
    cleanEdges.push({ from, to, type, desc });
  });

  const details = Array.isArray(data.details) ? data.details : [];
  if (!details.length) reasons.push('缺少 details 数组');
  const detailMap = new Map();
  details.forEach((detail, index) => {
    const label = `第 ${index + 1} 个节点的详情`;
    if (!detail || typeof detail !== 'object') {
      reasons.push(`${label}格式不正确`);
      return;
    }
    const id = typeof detail.id === 'string' ? detail.id.trim() : '';
    if (!ids.has(id)) {
      reasons.push(`${label}的 id「${id || '空'}」不在节点清单中`);
      return;
    }
    if (detailMap.has(id)) {
      reasons.push(`${label}重复出现`);
      return;
    }
    const keyPoints = Array.isArray(detail.keyPoints)
      ? detail.keyPoints.filter((point) => typeof point === 'string' && point.trim()).map((point) => point.trim())
      : [];
    if (keyPoints.length !== 3) reasons.push(`${label}的 keyPoints 必须恰好 3 条`);
    const declared = Array.isArray(detail.prerequisites)
      ? detail.prerequisites.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
      : [];
    const selfName = (nodes.find((node) => node.id === id) || {}).name || '';
    // prerequisites 缺失或指向不存在的节点时，剔除无效项后由关系边回填，不再整步重试
    const prerequisites = declared.filter((name) => name !== selfName && nameSet.has(name));
    const sources = (Array.isArray(detail.sources) ? detail.sources : [])
      .map((source) => ({
        title: typeof source?.title === 'string' ? source.title.trim() : '',
        author: typeof source?.author === 'string' ? source.author.trim() : '',
        year: Number.isInteger(source?.year) ? source.year : null,
        verified: source?.verified === true,
      }))
      .filter((source) => source.title);
    detailMap.set(id, { keyPoints, prerequisites, sources });
  });

  nodes.forEach((node) => {
    if (!detailMap.has(node.id)) reasons.push(`缺少节点「${node.name}」的核心要点、来源与前置知识`);
  });

  if (reasons.length) return { ok: false, reasons: reasons.slice(0, 8) };
  return { ok: true, edges: cleanEdges, details: detailMap };
}

/**
 * 第一步：只生成节点清单。失败只重试本步，第二次重试自动降档（12 个节点、1 句介绍）。
 * 返回 { ok: true, topic, nodes } 或 null。
 */
async function generateNodes(topic) {
  let feedback = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const downgrade = attempt === 2;
    const user = [
      `主题：${topic}`,
      downgrade ? '这是重试：请严格输出 12 个节点，intro 只用 1 句话（不超过 40 字），id 简短且唯一，保证 JSON 完整。' : '',
      feedback,
    ].filter(Boolean).join('\n\n');
    const meta = {};
    const raw = await callChatModel(
      AI_API_KEY,
      [
        { role: 'system', content: GRAPH_NODE_PROMPT },
        { role: 'user', content: user },
      ],
      { maxTokens: 8192, timeoutMs: LIMITS.graphStepTimeoutMs, tag: 'graph-nodes', json: true, meta },
    );
    if (!raw) {
      log(`[graph-nodes] attempt=${attempt} 超时或上游失败 finish=${meta.finishReason || ''}`);
      continue;
    }
    if (meta.finishReason === 'length') {
      feedback = '\n\n上一次输出因过长被截断。请大幅精简：只输出 12 个节点，intro 不超过 30 字，id 不超过 12 个字符，不要任何解释文字。';
      log(`[graph-nodes] attempt=${attempt} 输出被截断 rawLen=${raw.length}`);
      continue;
    }
    const parsed = parseJsonObject(raw);
    if (!parsed.ok) {
      feedback = `\n\n上一次输出无法解析：${parsed.reasons.join('；')}。请只返回合法 JSON 对象。`;
      log(`[graph-nodes] attempt=${attempt} 解析失败 rawLen=${raw.length} finish=${meta.finishReason || ''} ${parsed.reasons[0]}`);
      continue;
    }
    const checked = validateNodesPayload(parsed.data, topic);
    if (checked.ok) {
      log(`[graph-nodes] attempt=${attempt} ok nodes=${checked.nodes.length}`);
      return checked;
    }
    feedback = `\n\n上一次输出未通过校验：${checked.reasons.join('；')}。请修正后重新输出完整 JSON。`;
    log(`[graph-nodes] attempt=${attempt} 校验失败 reasons=${checked.reasons.slice(0, 3).join('；')}`);
  }
  return null;
}

/**
 * 第二步：把节点清单发回模型，只生成关系与每个节点的要点/前置/来源。
 * 失败只重试本步，第二次重试自动降档（15 条左右关系、更短要点）。
 * 返回 { ok: true, edges, details } 或 null。
 */
async function generateDetails(topic, nodes) {
  const list = nodes.map((node) => ({ id: node.id, name: node.name, category: node.category }));
  let feedback = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const downgrade = attempt === 2;
    const user = [
      `主题：${topic}`,
      `节点清单 JSON：${JSON.stringify(list)}`,
      downgrade ? '这是重试：edges 只输出 14 条左右（12—16 条即可），keyPoints 每条不超过 18 字，prerequisites 每个节点只写 1 个，sources 仍尽量给每个节点保留 1 条，保证 JSON 完整。' : '',
      feedback,
    ].filter(Boolean).join('\n\n');
    const meta = {};
    const raw = await callChatModel(
      AI_API_KEY,
      [
        { role: 'system', content: GRAPH_DETAIL_PROMPT },
        { role: 'user', content: user },
      ],
      { maxTokens: 12000, timeoutMs: LIMITS.graphStepTimeoutMs, tag: 'graph-details', json: true, meta },
    );
    if (!raw) {
      log(`[graph-details] attempt=${attempt} 超时或上游失败 finish=${meta.finishReason || ''}`);
      continue;
    }
    if (meta.finishReason === 'length') {
      feedback = '\n\n上一次输出因过长被截断。请大幅精简：edges 只输出 12—15 条，keyPoints 每条不超过 12 字，prerequisites 每个节点只写 1 个，省略 sources，不要任何解释文字。';
      log(`[graph-details] attempt=${attempt} 输出被截断 rawLen=${raw.length}`);
      continue;
    }
    const parsed = parseJsonObject(raw);
    if (!parsed.ok) {
      feedback = `\n\n上一次输出无法解析：${parsed.reasons.join('；')}。请只返回合法 JSON 对象。`;
      log(`[graph-details] attempt=${attempt} 解析失败 rawLen=${raw.length} finish=${meta.finishReason || ''} ${parsed.reasons[0]}`);
      continue;
    }
    const checked = validateDetailsPayload(parsed.data, nodes);
    if (checked.ok) {
      log(`[graph-details] attempt=${attempt} ok edges=${checked.edges.length}`);
      return checked;
    }
    feedback = `\n\n上一次输出未通过校验：${checked.reasons.join('；')}。请修正后重新输出完整 JSON，不要新增或改名节点。`;
    log(`[graph-details] attempt=${attempt} 校验失败 reasons=${checked.reasons.slice(0, 3).join('；')}`);
  }
  return null;
}

const GRAPH_GAP_PROMPT = [
  '你是「知境 AI」的知识星图补全器，只补齐缺失字段，不新增、删除或改名节点。',
  '只输出一个合法 JSON 对象，不要 Markdown 代码块、不要解释文字。',
  '目标结构：{"details":[{"id":"backprop","prerequisites":["链式法则"],"sources":[{"title":"Learning representations by back-propagating errors","author":"Rumelhart, Hinton, Williams","year":1986,"verified":true}]}]}',
  '硬性约束：',
  '1. 只为输入清单中的节点补齐 prerequisites 与 sources，其余字段不要输出。',
  '2. prerequisites 取值为知识星图中已存在的节点名称，1—2 个，不能包含节点自身。',
  '3. sources 每个节点 1 条，必须是真实存在、可公开检索的文献或教材；作者与年份必须与该文献一致。',
  '4. 确实找不到可靠来源时，sources 输出空数组，禁止编造论文、作者或年份。',
  '5. 直接给出结果，不要展开分析。',
].join('\n');

/** 统计星图缺口：核心节点（与主题同名或关联最多）的前置知识、来源缺失的节点 */
function inspectGraphGaps(topic, nodes, edges, details) {
  const degree = new Map();
  edges.forEach((edge) => {
    degree.set(edge.from, (degree.get(edge.from) || 0) + 1);
    degree.set(edge.to, (degree.get(edge.to) || 0) + 1);
  });
  const topicKey = normalizeTopicKey(topic);
  const matched = nodes.find((node) => normalizeTopicKey(node.name) === topicKey || node.name === topic);
  const core = matched || nodes.reduce(
    (best, node) => ((degree.get(node.id) || 0) > (degree.get(best.id) || 0) ? node : best),
    nodes[0],
  );
  const coreDetail = details.get(core.id);
  return {
    core,
    degree,
    coreMissingPrerequisites: !((coreDetail && coreDetail.prerequisites) || []).length,
    noSources: nodes.filter((node) => !(((details.get(node.id) || {}).sources) || []).length).map((node) => node.id),
  };
}

/** 针对缺失项单独补全一次；只填空缺，不覆盖已有内容 */
async function completeGraphGaps(topic, nodes, details, gaps) {
  const targets = nodes.filter(
    (node) => gaps.noSources.includes(node.id) || (gaps.coreMissingPrerequisites && node.id === gaps.core.id),
  );
  if (!targets.length) return 0;
  const user = [
    `主题：${topic}`,
    `需要补全的节点：${targets.map((node) => `${node.id}（${node.name}）`).join('、')}`,
    `可选的前置知识名称：${nodes.filter((node) => !targets.includes(node)).map((node) => node.name).join('、')}`,
  ].join('\n');
  const raw = await callChatModel(
    AI_API_KEY,
    [
      { role: 'system', content: GRAPH_GAP_PROMPT },
      { role: 'user', content: user },
    ],
    { maxTokens: 8000, timeoutMs: LIMITS.graphStepTimeoutMs, tag: 'graph-gaps', json: true },
  );
  if (!raw) {
    log('[graph-gaps] 补全请求失败');
    return 0;
  }
  const parsed = parseJsonObject(raw);
  if (!parsed.ok) {
    log(`[graph-gaps] 补全输出无法解析 ${parsed.reasons[0]}`);
    return 0;
  }
  const nameSet = new Set(nodes.map((node) => node.name));
  const list = Array.isArray(parsed.data.details) ? parsed.data.details : [];
  let filled = 0;
  list.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const detail = details.get(id);
    if (!detail) return;
    let changed = false;
    if (!detail.prerequisites.length && Array.isArray(item.prerequisites)) {
      const next = item.prerequisites
        .filter((name) => typeof name === 'string' && name.trim())
        .map((name) => name.trim())
        .filter((name) => nameSet.has(name) && name !== (nodes.find((node) => node.id === id) || {}).name)
        .slice(0, 2);
      if (next.length) {
        detail.prerequisites = next;
        changed = true;
      }
    }
    if (!detail.sources.length && Array.isArray(item.sources)) {
      const next = item.sources
        .map((source) => ({
          title: typeof source?.title === 'string' ? source.title.trim() : '',
          author: typeof source?.author === 'string' ? source.author.trim() : '',
          year: Number.isInteger(source?.year) ? source.year : null,
          verified: source?.verified === true,
        }))
        .filter((source) => source.title)
        .slice(0, 1);
      if (next.length) {
        detail.sources = next;
        changed = true;
      }
    }
    if (changed) filled += 1;
  });
  return filled;
}

/** prerequisites 缺失时，用生成出的关系边回填：依赖出边的目标、依赖/前置入边的来源即前置知识 */
function fillPrerequisitesFromEdges(nodes, edges, details) {
  const nameById = new Map(nodes.map((node) => [node.id, node.name]));
  let filled = 0;
  nodes.forEach((node) => {
    const detail = details.get(node.id);
    if (!detail || detail.prerequisites.length) return;
    const names = [];
    edges.forEach((edge) => {
      const candidates = [];
      if (edge.type === '依赖' && edge.from === node.id) candidates.push(edge.to);
      if ((edge.type === '依赖' || edge.type === '前置') && edge.to === node.id) candidates.push(edge.from);
      candidates.forEach((id) => {
        const name = nameById.get(id);
        if (name && name !== node.name && !names.includes(name)) names.push(name);
      });
    });
    if (names.length) {
      detail.prerequisites = names.slice(0, 3);
      filled += 1;
    }
  });
  return filled;
}

/** 补全后仍有多个节点缺来源时，裁掉关联最少的多余节点，保证全图「资料暂缺」不超过 1 处 */
function pruneGraphGaps(nodes, edges, details, gaps) {
  const missing = nodes.filter(
    (node) => !(((details.get(node.id) || {}).sources) || []).length,
  );
  if (missing.length <= 1) return { nodes, edges, removed: 0 };
  const ranked = missing.slice().sort(
    (a, b) => (gaps.degree.get(a.id) || 0) - (gaps.degree.get(b.id) || 0),
  );
  const budget = Math.min(ranked.length - 1, Math.max(0, nodes.length - LIMITS.graphNodesMin));
  if (!budget) return { nodes, edges, removed: 0 };
  const dropped = new Set(ranked.slice(0, budget).map((node) => node.id));
  return {
    nodes: nodes.filter((node) => !dropped.has(node.id)),
    edges: edges.filter((edge) => !dropped.has(edge.from) && !dropped.has(edge.to)),
    removed: dropped.size,
  };
}

/* ------------------------------------------------------------------ */
/* 异步生成任务：内存 job 表（pending / running / done / error）          */
/* POST 立即返回 jobId，GET /api/<type>/status?jobId= 轮询               */
/* ------------------------------------------------------------------ */

const JOBS = new Map();
const JOB_TTL_MS = 30 * 60 * 1000; // 结果在内存中保留 30 分钟，供切页后恢复查询
const JOB_LIMIT = 200;             // 上限保护，超出时淘汰最久未更新的任务

function pruneJobs() {
  const now = Date.now();
  for (const [id, job] of JOBS) {
    if (now - job.updatedAt > JOB_TTL_MS) JOBS.delete(id);
  }
  if (JOBS.size <= JOB_LIMIT) return;
  const stale = [...JOBS.values()].sort((a, b) => a.updatedAt - b.updatedAt).slice(0, JOBS.size - JOB_LIMIT);
  stale.forEach((job) => JOBS.delete(job.id));
}

function createJob(type, topic, fallbackMessage, runner) {
  pruneJobs();
  const job = {
    id: `job_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`,
    type,
    topic,
    status: 'pending',
    stage: 'nodes',
    result: null,
    message: '',
    code: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  JOBS.set(job.id, job);
  setImmediate(async () => {
    job.status = 'running';
    job.updatedAt = Date.now();
    try {
      job.result = await runner(job);
      job.status = 'done';
    } catch (error) {
      job.status = 'error';
      job.message = (error && error.message) || fallbackMessage;
      job.code = (error && error.code) || 'GEN_FAILED';
      log(`[job] ${type} failed code=${job.code} elapsed=${Math.round((Date.now() - job.createdAt) / 1000)}s`);
    } finally {
      job.updatedAt = Date.now();
    }
  });
  return job;
}

const jobElapsed = (job) => Math.max(0, Math.round((Date.now() - job.createdAt) / 1000));

function jobFailure(message, code) {
  const error = new Error(message);
  error.code = code || 'GEN_FAILED';
  return error;
}

/** 统一的任务状态响应：done 返回完整结果，error 返回人话提示，其余返回阶段与已等待秒数 */
function sendJobStatus(res, job, payloadKey) {
  const base = { status: job.status, stage: job.status === 'done' ? 'done' : job.stage, elapsed: jobElapsed(job), topic: job.topic };
  if (job.status === 'done') {
    return sendJson(res, 200, { ok: true, source: 'generated', jobId: job.id, ...base, [payloadKey]: job.result });
  }
  if (job.status === 'error') {
    return sendJson(res, 200, { ok: false, jobId: job.id, ...base, code: job.code, message: job.message });
  }
  return sendJson(res, 200, { ok: true, jobId: job.id, ...base });
}

function readJobQuery(req) {
  return new URL(req.url, 'http://localhost').searchParams.get('jobId') || '';
}

function handleGraphStatus(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, message: '仅支持 GET 请求' });
  const job = JOBS.get(readJobQuery(req));
  if (!job || job.type !== 'graph') {
    return sendJson(res, 404, { ok: false, status: 'error', code: 'JOB_NOT_FOUND', message: '任务不存在或已过期，请重新生成' });
  }
  return sendJobStatus(res, job, 'graph');
}

function handleTimelineStatus(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, message: '仅支持 GET 请求' });
  const job = JOBS.get(readJobQuery(req));
  if (!job || job.type !== 'timeline') {
    return sendJson(res, 404, { ok: false, status: 'error', code: 'JOB_NOT_FOUND', message: '任务不存在或已过期，请重新生成' });
  }
  return sendJobStatus(res, job, 'timeline');
}

/** 星图异步任务体：两步生成 + 质量闸门 + 写缓存，逻辑与同步版本完全一致 */
async function runGraphGeneration(job, topic, topicKey, force) {
  const startedAt = Date.now();
  job.stage = 'nodes';
  job.updatedAt = Date.now();

  const nodeResult = await generateNodes(topic);
  if (!nodeResult) {
    log(`[graph] 节点步骤失败 elapsed=${Date.now() - startedAt}ms`);
    throw jobFailure(MSG.graphFailed);
  }

  job.stage = 'details';
  job.updatedAt = Date.now();
  const detailResult = await generateDetails(topic, nodeResult.nodes);
  if (!detailResult) {
    log(`[graph] 关系步骤失败 nodes=${nodeResult.nodes.length} elapsed=${Date.now() - startedAt}ms`);
    throw jobFailure(MSG.graphFailed);
  }

  job.stage = 'verify';
  job.updatedAt = Date.now();
  const prerequisitesFilled = fillPrerequisitesFromEdges(nodeResult.nodes, detailResult.edges, detailResult.details);
  if (prerequisitesFilled) log(`[graph] prerequisites 由关系回填 n=${prerequisitesFilled}`);
  const gaps = inspectGraphGaps(topic, nodeResult.nodes, detailResult.edges, detailResult.details);
  if (gaps.coreMissingPrerequisites || gaps.noSources.length > 1) {
    const filled = await completeGraphGaps(topic, nodeResult.nodes, detailResult.details, gaps);
    log(`[graph] 缺口补全 filled=${filled} coreMissing=${gaps.coreMissingPrerequisites} noSources=${gaps.noSources.length}`);
  }
  const pruned = pruneGraphGaps(nodeResult.nodes, detailResult.edges, detailResult.details, gaps);
  if (pruned.removed) log(`[graph] 裁剪来源缺失节点 n=${pruned.removed}`);
  const remainNames = new Set(pruned.nodes.map((node) => node.name));
  detailResult.details.forEach((detail) => {
    detail.prerequisites = detail.prerequisites.filter((name) => remainNames.has(name));
  });
  const refilled = fillPrerequisitesFromEdges(pruned.nodes, pruned.edges, detailResult.details);
  if (refilled) log(`[graph] prerequisites 裁剪后回填 n=${refilled}`);

  const graph = {
    topic: nodeResult.topic,
    nodes: pruned.nodes.map((node) => {
      const detail = detailResult.details.get(node.id);
      return {
        ...node,
        keyPoints: detail.keyPoints,
        prerequisites: detail.prerequisites,
        sources: detail.sources,
      };
    }),
    edges: pruned.edges,
  };

  writeGraphCache(topicKey, graph);
  log(`[graph] generated nodes=${graph.nodes.length} edges=${graph.edges.length} force=${force} elapsed=${Date.now() - startedAt}ms`);
  return graph;
}

async function handleGraph(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '仅支持 POST 请求' });
  if (!originAllowed(req)) return sendJson(res, 403, { ok: false, message: '请求来源不被允许' });

  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (error) {
    if (error && error.message === 'BODY_TOO_LARGE') {
      return sendJson(res, 413, { ok: false, message: '请求内容过大' });
    }
    return sendJson(res, 400, { ok: false, message: '请求格式不正确' });
  }

  const topic = typeof payload?.topic === 'string' ? payload.topic.trim() : '';
  const length = charLength(topic);
  if (!topic || length < LIMITS.topicMin || length > LIMITS.topicMax || !/[\p{L}\p{N}]/u.test(topic)) {
    return sendJson(res, 400, { ok: false, message: MSG.badTopic });
  }

  /* 1. 缓存优先，命中不计入生成限流；force=true 时绕过缓存重新生成并覆盖缓存 */
  const force = payload?.force === true;
  const topicKey = normalizeTopicKey(topic);
  if (!force) {
    const cached = readGraphCache(topicKey);
    if (cached && cached.graph) {
      log(`[graph] cache hit nodes=${Array.isArray(cached.graph.nodes) ? cached.graph.nodes.length : 0}`);
      return sendJson(res, 200, { ok: true, status: 'done', source: 'cache', cachedAt: cached.createdAt, graph: cached.graph });
    }
  }

  /* 2. 新生成限流：单 IP 每小时 10 次 */
  const ip = clientIp(req);
  if (hitGraphLimit(ip)) {
    const minutes = graphRateLimitMinutes(ip);
    log(`[graph] rate limited minutes=${minutes}`);
    return sendJson(res, 429, {
      ok: false,
      code: 'RATE_LIMIT',
      retryAfterMinutes: minutes,
      message: `生成太频繁了，请约 ${minutes} 分钟后再试`,
    });
  }

  if (!AI_API_KEY) {
    log('[graph] 内部错误：未配置 AI_API_KEY，请在 .env 中填写后重启 node server.js');
    return sendJson(res, 503, { ok: false, message: MSG.graphFailed });
  }

  /* 3. 立即创建异步任务并返回 jobId；生成在服务端继续执行，前端轮询状态接口 */
  const job = createJob('graph', topic, MSG.graphFailed, (current) => runGraphGeneration(current, topic, topicKey, force));
  log(`[graph] job created id=${job.id} force=${force}`);
  return sendJson(res, 200, { ok: true, status: 'pending', jobId: job.id, topic });
}

/* ------------------------------------------------------------------ */
/* POST /api/timeline                                                 */
/* ------------------------------------------------------------------ */

const TIMELINE_EVENT_PROMPT = [
  '你是「知境 AI」的科研时光机生成器，服务于大学生的学习与科研。',
  '只输出一个合法 JSON 对象，不要 Markdown 代码块、不要解释文字、不要任何前后缀。',
  '目标结构示例：',
  '{"topic":"深度学习","events":[{"year":1986,"event":"反向传播","summary":"Rumelhart 等让多层网络可以端到端训练。"},{"year":2017,"event":"Transformer","summary":"Vaswani 等提出完全基于注意力的架构。"}]}',
  '硬性约束：',
  '1. 事件 7—10 个，按年份升序排列。',
  '2. year 必须是整数年份（如 1986）；公元前用负数（如公元前 534 写作 -534）；不要写区间或文字。',
  '3. event 为事件名，10 字以内，不得重复。',
  '4. summary 为一句话概括，不超过 50 字。',
  '5. 本步只生成事件清单，不要输出 background、coreQuestion 等详情字段。',
  '6. 事实准确，年份、人物、事件对应关系不得编造；直接给出结果，不要展开分析或输出思考过程；JSON 务必完整不被截断。',
].join('\n');

const TIMELINE_DETAIL_PROMPT = [
  '你是「知境 AI」的科研时光机生成器，服务于大学生的学习与科研。',
  '输入是一份已经确定的事件清单，不要新增、删除或改名事件。',
  '只输出一个合法 JSON 对象，不要 Markdown 代码块、不要解释文字、不要任何前后缀。',
  '目标结构示例：',
  '{"details":[{"event":"反向传播","background":"多层网络缺少高效训练算法。","coreQuestion":"如何为多层网络计算每个权重的梯度？","breakthrough":"把链式法则系统化地用于误差反向传播。","impact":"成为深度学习训练的基础算法。","relatedConcepts":["反向传播","链式法则"],"sources":[{"title":"Learning representations by back-propagating errors","author":"Rumelhart, Hinton, Williams","year":1986,"verified":true}]}]}',
  '硬性约束：',
  '1. details 必须覆盖输入清单中的每一个事件，event 名称与输入完全一致，一个都不能少。',
  '2. background、coreQuestion、breakthrough、impact 四个字段都必须非空，各自 1 句话、不超过 40 字。',
  '3. relatedConcepts 必须给出 2—3 个，取值为该主题知识星球里的节点名或同主题术语。',
  '4. sources 最多 1 条，只写你有把握的真实文献；文献 year 不得晚于事件 year；没有把握时把 verified 设为 false；禁止编造论文、作者、年份。',
  '5. 年份与因果不得倒置（如感知机在反向传播之前）。',
  '6. 直接给出结果，不要展开分析或输出思考过程；JSON 务必完整不被截断。',
].join('\n');

const timelineFail = (reasons) => ({ ok: false, reasons });

/** 兼容整数、"1986"、"公元前 534" 等年份写法，公元前返回负整数 */
function parseYearValue(value) {
  if (Number.isInteger(value)) return value;
  if (typeof value !== 'string') return NaN;
  const text = value.trim();
  const bc = text.match(/^(?:公元前|前|BC|B\.C\.)\s*(\d{1,4})$/i);
  if (bc) return -Number(bc[1]);
  if (/^-?\d{1,4}$/.test(text)) return Number(text);
  return NaN;
}

/** 第一步校验：事件清单（年份升序、事件名唯一） */
function validateTimelineEventsPayload(data, topic) {
  const events = Array.isArray(data.events) ? data.events : [];
  if (events.length < 7 || events.length > 10) {
    return timelineFail([`事件数量为 ${events.length}，需要 7—10 个`]);
  }
  const reasons = [];
  const names = new Set();
  const cleanEvents = [];
  let lastYear = -Infinity;
  events.forEach((item, index) => {
    const label = `第 ${index + 1} 个事件`;
    if (!item || typeof item !== 'object') {
      reasons.push(`${label}格式不正确`);
      return;
    }
    const year = parseYearValue(item.year);
    if (!Number.isInteger(year) || year < -3000 || year > 2100) reasons.push(`${label}的 year 必须是 -3000—2100 的整数年份`);
    const name = typeof item.event === 'string' ? item.event.trim() : '';
    if (!name) reasons.push(`${label}缺少 event 名称`);
    else if (names.has(name)) reasons.push(`事件名重复：${name}`);
    else if (charLength(name) > 16) reasons.push(`${label}的事件名过长（不超过 16 字）`);
    if (name) names.add(name);
    const summary = typeof item.summary === 'string' ? item.summary.trim() : '';
    if (charLength(summary) < 8) reasons.push(`${label}的 summary 过短`);
    if (Number.isInteger(year)) {
      if (year < lastYear) reasons.push('事件年份需要按升序排列');
      lastYear = year;
    }
    cleanEvents.push({ year, event: name, summary });
  });
  if (reasons.length) return timelineFail(reasons.slice(0, 8));
  const safeTopic = typeof data.topic === 'string' && data.topic.trim() ? data.topic.trim().slice(0, LIMITS.topicMax) : topic;
  return { ok: true, topic: safeTopic, events: cleanEvents };
}

/** 第二步校验：每个事件的 5 个详情字段 + relatedConcepts + sources */
function validateTimelineDetailsPayload(data, events) {
  const details = Array.isArray(data.details) ? data.details : [];
  const reasons = [];
  if (!details.length) reasons.push('缺少 details 数组');
  const eventByName = new Map(events.map((item) => [item.event, item]));
  const detailMap = new Map();
  const usedNames = new Set();
  details.forEach((detail, index) => {
    const label = `第 ${index + 1} 个事件的详情`;
    if (!detail || typeof detail !== 'object') {
      reasons.push(`${label}格式不正确`);
      return;
    }
    const rawName = typeof detail.event === 'string' ? detail.event.trim() : '';
    let target = eventByName.get(rawName);
    // 容忍模型轻微改写事件名：去空格相等、包含关系，或仅剩一个未匹配事件时按顺序归属
    if (!target) {
      const normalized = rawName.replace(/\s+/g, '');
      const candidates = events.filter((item) => !usedNames.has(item.event));
      let hit = candidates.find((item) => item.event.replace(/\s+/g, '') === normalized);
      if (!hit && normalized) hit = candidates.find((item) => item.event.includes(rawName) || rawName.includes(item.event));
      if (!hit && candidates.length === 1) hit = candidates[0];
      target = hit;
    }
    const name = target ? target.event : rawName;
    if (!target) {
      reasons.push(`${label}的 event「${rawName || '空'}」不在事件清单中`);
      return;
    }
    if (usedNames.has(name)) {
      reasons.push(`事件「${name}」的详情重复出现`);
      return;
    }
    usedNames.add(name);
    if (detailMap.has(name)) {
      reasons.push(`事件「${name}」的详情重复出现`);
      return;
    }
    const clean = {};
    ['background', 'coreQuestion', 'breakthrough', 'impact'].forEach((field) => {
      const value = typeof detail[field] === 'string' ? detail[field].trim() : '';
      if (charLength(value) < 6) reasons.push(`事件「${name}」的 ${field} 不能为空`);
      clean[field] = value;
    });
    const relatedConcepts = Array.isArray(detail.relatedConcepts)
      ? detail.relatedConcepts.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()).slice(0, 4)
      : [];
    if (!relatedConcepts.length) reasons.push(`事件「${name}」缺少 relatedConcepts`);
    const sources = (Array.isArray(detail.sources) ? detail.sources : [])
      .map((source) => ({
        title: typeof source?.title === 'string' ? source.title.trim() : '',
        author: typeof source?.author === 'string' ? source.author.trim() : '',
        year: Number.isInteger(source?.year) ? source.year : (Number.isInteger(parseYearValue(source?.year)) ? parseYearValue(source?.year) : null),
        verified: source?.verified === true,
      }))
      .filter((source) => source.title);
    sources.forEach((source) => {
      // 公元前事件引用现代文献是正常的，只校验公元后事件的来源年份不能晚于事件
      if (Number.isInteger(source.year) && target.year > 0 && source.year > target.year) {
        reasons.push(`事件「${name}」的来源年份 ${source.year} 晚于事件年份 ${target.year}`);
      }
    });
    detailMap.set(name, { ...clean, relatedConcepts, sources });
  });
  events.forEach((item) => {
    if (!detailMap.has(item.event)) reasons.push(`缺少事件「${item.event}」的背景与详情`);
  });
  if (reasons.length) return timelineFail(reasons.slice(0, 8));
  return { ok: true, details: detailMap };
}

/** 第一步：只生成事件清单，失败只重试本步，第二次自动降档 */
async function generateTimelineEvents(topic) {
  let feedback = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const user = [
      `主题：${topic}`,
      attempt === 2 ? '这是重试：只输出 7 个事件，summary 不超过 30 字，事件名不超过 10 字，保证 JSON 完整。' : '',
      feedback,
    ].filter(Boolean).join('\n\n');
    const meta = {};
    const raw = await callChatModel(
      AI_API_KEY,
      [
        { role: 'system', content: TIMELINE_EVENT_PROMPT },
        { role: 'user', content: user },
      ],
      { maxTokens: 8192, timeoutMs: LIMITS.graphStepTimeoutMs, tag: 'timeline-events', json: true, meta },
    );
    if (!raw) {
      log(`[timeline-events] attempt=${attempt} 超时或上游失败 finish=${meta.finishReason || ''}`);
      continue;
    }
    if (meta.finishReason === 'length') {
      feedback = '\n\n上一次输出因过长被截断。请大幅精简：只输出 7 个事件，summary 不超过 30 字，不要任何解释文字。';
      log(`[timeline-events] attempt=${attempt} 输出被截断 rawLen=${raw.length}`);
      continue;
    }
    const parsed = parseJsonObject(raw);
    if (!parsed.ok) {
      feedback = `\n\n上一次输出无法解析：${parsed.reasons.join('；')}。请只返回合法 JSON 对象。`;
      log(`[timeline-events] attempt=${attempt} 解析失败 rawLen=${raw.length} finish=${meta.finishReason || ''} ${parsed.reasons[0]}`);
      continue;
    }
    const checked = validateTimelineEventsPayload(parsed.data, topic);
    if (checked.ok) {
      log(`[timeline-events] attempt=${attempt} ok events=${checked.events.length}`);
      return checked;
    }
    feedback = `\n\n上一次输出未通过校验：${checked.reasons.join('；')}。请修正后重新输出完整 JSON。`;
    log(`[timeline-events] attempt=${attempt} 校验失败 reasons=${checked.reasons.slice(0, 3).join('；')}`);
  }
  return null;
}

/** 第二步：把事件清单发回模型，只补每个事件的详情 */
async function generateTimelineDetails(topic, events) {
  const list = events.map((item) => ({ year: item.year, event: item.event, summary: item.summary }));
  let feedback = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const user = [
      `主题：${topic}`,
      `事件清单 JSON：${JSON.stringify(list)}`,
      attempt === 2 ? '这是重试：每个详情字段只写 1 句话，relatedConcepts 只写 2 个，sources 一律写成空数组，保证 JSON 完整。' : '',
      feedback,
    ].filter(Boolean).join('\n\n');
    const meta = {};
    const raw = await callChatModel(
      AI_API_KEY,
      [
        { role: 'system', content: TIMELINE_DETAIL_PROMPT },
        { role: 'user', content: user },
      ],
      { maxTokens: 12000, timeoutMs: LIMITS.graphStepTimeoutMs, tag: 'timeline-details', json: true, meta },
    );
    if (!raw) {
      log(`[timeline-details] attempt=${attempt} 超时或上游失败 finish=${meta.finishReason || ''}`);
      continue;
    }
    if (meta.finishReason === 'length') {
      feedback = '\n\n上一次输出因过长被截断。请大幅精简：每个详情字段只写 1 句，relatedConcepts 只写 2 个，省略 sources，不要任何解释文字。';
      log(`[timeline-details] attempt=${attempt} 输出被截断 rawLen=${raw.length}`);
      continue;
    }
    const parsed = parseJsonObject(raw);
    if (!parsed.ok) {
      feedback = `\n\n上一次输出无法解析：${parsed.reasons.join('；')}。请只返回合法 JSON 对象。`;
      log(`[timeline-details] attempt=${attempt} 解析失败 rawLen=${raw.length} finish=${meta.finishReason || ''} ${parsed.reasons[0]}`);
      continue;
    }
    const checked = validateTimelineDetailsPayload(parsed.data, events);
    if (checked.ok) {
      log(`[timeline-details] attempt=${attempt} ok details=${checked.details.size}`);
      return checked;
    }
    const sourceHint = checked.reasons.some((reason) => reason.includes('来源年份'))
      ? '；来源年份必须不晚于事件年份，请删除这些来源或把 sources 写成空数组'
      : '';
    feedback = `\n\n上一次输出未通过校验：${checked.reasons.join('；')}。请修正后重新输出完整 JSON，不要新增或改名事件${sourceHint}。`;
    log(`[timeline-details] attempt=${attempt} 校验失败 reasons=${checked.reasons.slice(0, 3).join('；')}`);
  }
  return null;
}

const TIMELINE_GAP_PROMPT = [
  '你是「知境 AI」的科研时光机补全器，只补齐缺失的参考来源，不新增、删除或改名事件。',
  '只输出一个合法 JSON 对象，不要 Markdown 代码块、不要解释文字。',
  '目标结构：{"details":[{"event":"反向传播","sources":[{"title":"Learning representations by back-propagating errors","author":"Rumelhart, Hinton, Williams","year":1986,"verified":true}]}]}',
  '硬性约束：',
  '1. 只为输入清单中的事件补齐 sources，其余字段不要输出。',
  '2. 来源必须是真实存在、可公开检索的文献或教材，作者与年份必须与该文献一致。',
  '3. 来源年份不得晚于事件年份。',
  '4. 确实找不到可靠来源时输出空数组，禁止编造论文、作者或年份。',
  '5. 直接给出结果，不要展开分析。',
].join('\n');

/** 统计时间轴缺口：缺参考来源的事件 */
function inspectTimelineGaps(events, details) {
  return {
    noSources: events
      .filter((item) => !(((details.get(item.event) || {}).sources) || []).length)
      .map((item) => item.event),
  };
}

/** 针对缺失来源单独补全一次；只填空缺，不覆盖已有内容 */
async function completeTimelineGaps(topic, events, details, gaps) {
  const targets = events.filter((item) => gaps.noSources.includes(item.event));
  if (!targets.length) return 0;
  const user = [
    `主题：${topic}`,
    `需要补全来源的事件：${targets.map((item) => `${item.event}（${item.year}）`).join('、')}`,
  ].join('\n');
  const raw = await callChatModel(
    AI_API_KEY,
    [
      { role: 'system', content: TIMELINE_GAP_PROMPT },
      { role: 'user', content: user },
    ],
    { maxTokens: 8000, timeoutMs: LIMITS.graphStepTimeoutMs, tag: 'timeline-gaps', json: true },
  );
  if (!raw) {
    log('[timeline-gaps] 补全请求失败');
    return 0;
  }
  const parsed = parseJsonObject(raw);
  if (!parsed.ok) {
    log(`[timeline-gaps] 补全输出无法解析 ${parsed.reasons[0]}`);
    return 0;
  }
  const byName = new Map(events.map((item) => [item.event, item]));
  const list = Array.isArray(parsed.data.details) ? parsed.data.details : [];
  let filled = 0;
  list.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const name = typeof item.event === 'string' ? item.event.trim() : '';
    const target = byName.get(name);
    const detail = target ? details.get(target.event) : null;
    if (!detail || detail.sources.length || !Array.isArray(item.sources)) return;
    const next = item.sources
      .map((source) => ({
        title: typeof source?.title === 'string' ? source.title.trim() : '',
        author: typeof source?.author === 'string' ? source.author.trim() : '',
        year: Number.isInteger(source?.year) ? source.year : null,
        verified: source?.verified === true,
      }))
      .filter((source) => source.title)
      .filter((source) => source.year === null || source.year <= target.year)
      .slice(0, 1);
    if (next.length) {
      detail.sources = next;
      filled += 1;
    }
  });
  return filled;
}

/** 补全后仍有多个事件缺来源时，裁掉多余事件，保证全轴「资料暂缺」不超过 1 处 */
function pruneTimelineGaps(events, details) {
  const missing = events.filter((item) => !(((details.get(item.event) || {}).sources) || []).length);
  if (missing.length <= 1) return events;
  const budget = Math.min(missing.length - 1, Math.max(0, events.length - LIMITS.timelineEventsMin));
  if (!budget) return events;
  const dropped = new Set(missing.slice().sort((a, b) => a.year - b.year).slice(0, budget).map((item) => item.event));
  return events.filter((item) => !dropped.has(item.event));
}

/** 时间轴异步任务体：两步生成 + 质量闸门 + 写缓存，逻辑与同步版本完全一致 */
async function runTimelineGeneration(job, topic, topicKey, force) {
  const startedAt = Date.now();
  job.stage = 'events';
  job.updatedAt = Date.now();

  const eventResult = await generateTimelineEvents(topic);
  if (!eventResult) {
    log(`[timeline] 事件步骤失败 elapsed=${Date.now() - startedAt}ms`);
    throw jobFailure(MSG.timelineFailed);
  }

  job.stage = 'details';
  job.updatedAt = Date.now();
  const detailResult = await generateTimelineDetails(topic, eventResult.events);
  if (!detailResult) {
    log(`[timeline] 详情步骤失败 events=${eventResult.events.length} elapsed=${Date.now() - startedAt}ms`);
    throw jobFailure(MSG.timelineFailed);
  }

  job.stage = 'verify';
  job.updatedAt = Date.now();
  const gaps = inspectTimelineGaps(eventResult.events, detailResult.details);
  if (gaps.noSources.length > 1) {
    const filled = await completeTimelineGaps(topic, eventResult.events, detailResult.details, gaps);
    log(`[timeline] 缺口补全 filled=${filled} noSources=${gaps.noSources.length}`);
  }
  const keptEvents = pruneTimelineGaps(eventResult.events, detailResult.details);
  if (keptEvents.length !== eventResult.events.length) {
    log(`[timeline] 裁剪来源缺失事件 n=${eventResult.events.length - keptEvents.length}`);
  }

  const timeline = {
    topic: eventResult.topic,
    events: keptEvents.map((item) => ({ ...item, ...detailResult.details.get(item.event) })),
  };

  writeTimelineCache(topicKey, timeline);
  log(`[timeline] generated events=${timeline.events.length} force=${force} elapsed=${Date.now() - startedAt}ms`);
  return timeline;
}

async function handleTimeline(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '仅支持 POST 请求' });
  if (!originAllowed(req)) return sendJson(res, 403, { ok: false, message: '请求来源不被允许' });

  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (error) {
    if (error && error.message === 'BODY_TOO_LARGE') {
      return sendJson(res, 413, { ok: false, message: '请求内容过大' });
    }
    return sendJson(res, 400, { ok: false, message: '请求格式不正确' });
  }

  const topic = typeof payload?.topic === 'string' ? payload.topic.trim() : '';
  const length = charLength(topic);
  if (!topic || length < LIMITS.topicMin || length > LIMITS.topicMax || !/[\p{L}\p{N}]/u.test(topic)) {
    return sendJson(res, 400, { ok: false, message: MSG.badTopic });
  }

  /* 1. 缓存优先；force=true 时绕过缓存重新生成并覆盖缓存 */
  const force = payload?.force === true;
  const topicKey = normalizeTopicKey(topic);
  if (!force) {
    const cached = readTimelineCache(topicKey);
    if (cached && cached.timeline) {
      log(`[timeline] cache hit events=${Array.isArray(cached.timeline.events) ? cached.timeline.events.length : 0}`);
      return sendJson(res, 200, { ok: true, status: 'done', source: 'cache', timeline: cached.timeline, cachedAt: cached.createdAt });
    }
  }

  /* 2. 新生成限流：与 /api/graph 共用单 IP 每小时 10 次 */
  const ip = clientIp(req);
  if (hitGraphLimit(ip)) {
    const minutes = graphRateLimitMinutes(ip);
    log(`[timeline] rate limited minutes=${minutes}`);
    return sendJson(res, 429, {
      ok: false,
      code: 'RATE_LIMIT',
      retryAfterMinutes: minutes,
      message: `生成太频繁了，请约 ${minutes} 分钟后再试`,
    });
  }

  if (!AI_API_KEY) {
    log('[timeline] 内部错误：未配置 AI_API_KEY，请在 .env 中填写后重启 node server.js');
    return sendJson(res, 503, { ok: false, message: MSG.timelineFailed });
  }

  /* 3. 立即创建异步任务并返回 jobId；生成在服务端继续执行，前端轮询状态接口 */
  const job = createJob('timeline', topic, MSG.timelineFailed, (current) => runTimelineGeneration(current, topic, topicKey, force));
  log(`[timeline] job created id=${job.id} force=${force}`);
  return sendJson(res, 200, { ok: true, status: 'pending', jobId: job.id, topic });
}

/* ------------------------------------------------------------------ */
/* POST /api/ask                                                      */
/* ------------------------------------------------------------------ */

async function handleAsk(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '仅支持 POST 请求' });
  if (!originAllowed(req)) return sendJson(res, 403, { ok: false, message: '请求来源不被允许' });

  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (error) {
    if (error && error.message === 'BODY_TOO_LARGE') {
      return sendJson(res, 413, { ok: false, message: '请求内容过大' });
    }
    return sendJson(res, 400, { ok: false, message: '请求格式不正确' });
  }

  /* 1. 校验参数 */
  const question = typeof payload?.question === 'string' ? payload.question.trim() : '';
  if (!question) return sendJson(res, 400, { ok: false, message: '请输入问题内容' });
  if (charLength(question) > LIMITS.questionMax) {
    return sendJson(res, 400, { ok: false, message: '问题不能超过 500 字' });
  }

  const history = Array.isArray(payload?.history)
    ? payload.history
        .filter(
          (item) =>
            item &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string' &&
            item.content.trim(),
        )
        .slice(-LIMITS.historyMessages)
        .map((item) => ({ role: item.role, content: item.content.trim().slice(0, 2000) }))
    : [];

  let context = null;
  if (payload?.context && typeof payload.context === 'object') {
    const node = typeof payload.context.node === 'string' ? payload.context.node.trim().slice(0, 120) : '';
    const points = Array.isArray(payload.context.points)
      ? payload.context.points
          .filter((point) => typeof point === 'string' && point.trim())
          .slice(0, 12)
          .map((point) => point.trim().slice(0, 200))
      : [];
    if (node || points.length) context = { node, points };
  }

  /* 2. 限流检查（单 IP 10 次 / 分钟） */
  if (hitRateLimit(clientIp(req))) {
    return sendJson(res, 429, { ok: false, code: 'RATE_LIMIT', message: MSG.rateLimitedAsk });
  }

  /*
   * 用户自带 Key（高级选项）：前端跨域直连失败时会通过 X-User-Key 转发到这里。
   * 该密钥只用于本次上游调用，不落盘、不写日志；使用用户 key 时不占用平台每日额度。
   */
  const rawUserKey = req.headers['x-user-key'];
  let userKey = '';
  if (rawUserKey !== undefined) {
    const candidate = (Array.isArray(rawUserKey) ? rawUserKey[0] : String(rawUserKey)).trim();
    if (!/^[\x21-\x7E]{8,200}$/.test(candidate)) {
      return sendJson(res, 400, { ok: false, message: 'API Key 格式不正确，请检查后重试' });
    }
    userKey = candidate;
  }

  const apiKey = userKey || AI_API_KEY;
  if (!apiKey) {
    log('[ask] 内部错误：未配置 AI_API_KEY（.env 缺失或为空），请在 .env 中填写后重启 node server.js');
    return sendJson(res, 503, { ok: false, message: MSG.busy });
  }

  if (!userKey && !consumeDailyQuota()) {
    return sendJson(res, 429, { ok: false, message: MSG.quota });
  }

  /* 3-4. 组装消息并转发 */
  const messages = [
    { role: 'system', content: buildSystemPrompt(context) },
    ...history,
    { role: 'user', content: question },
  ];

  const startedAt = Date.now();
  const answer = await callChatModel(apiKey, messages);

  if (!answer) {
    log(`[ask] failed latency=${Date.now() - startedAt}ms`);
    return sendJson(res, 502, { ok: false, message: MSG.busy });
  }

  log(`[ask] ok latency=${Date.now() - startedAt}ms`);
  return sendJson(res, 200, { ok: true, answer });
}

/* ------------------------------------------------------------------ */
/* POST /api/search                                                   */
/* ------------------------------------------------------------------ */

const QUESTION_PATTERN = /[？?]|什么|怎么|为什么|如何|哪些|吗/;

async function handleSearch(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, message: '仅支持 POST 请求' });
  if (!originAllowed(req)) return sendJson(res, 403, { ok: false, message: '请求来源不被允许' });

  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (error) {
    if (error && error.message === 'BODY_TOO_LARGE') {
      return sendJson(res, 413, { ok: false, message: '请求内容过大' });
    }
    return sendJson(res, 400, { ok: false, message: '请求格式不正确' });
  }

  const query = typeof payload?.query === 'string' ? payload.query.trim() : '';
  const length = charLength(query);
  if (length < LIMITS.queryMin || length > LIMITS.queryMax) {
    return sendJson(res, 400, { ok: false, message: MSG.badQuery });
  }

  if (hitRateLimit(clientIp(req))) {
    return sendJson(res, 429, { ok: false, message: MSG.rateLimited });
  }

  const isQuestion = QUESTION_PATTERN.test(query) || length > 12;
  if (isQuestion) {
    return sendJson(res, 200, { ok: true, type: 'question', query });
  }
  return sendJson(res, 200, { ok: true, type: 'topic', topic: query });
}

/* ------------------------------------------------------------------ */
/* 静态资源（frontend/，与接口同域）                                    */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function sendFile(req, res, filePath, stat) {
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath)
    .on('error', () => res.destroy())
    .pipe(res);
}

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { ok: false, message: '仅支持 GET 请求' });
  }

  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return sendJson(res, 400, { ok: false, message: '请求路径不合法' });
  }
  if (relative.endsWith('/')) relative += 'index.html';

  const target = path.join(FRONTEND_DIR, path.normalize(relative));
  const inside = target === FRONTEND_DIR || target.startsWith(FRONTEND_DIR + path.sep);
  if (!inside) return serveNotFound(req, res);

  let stat = await fsp.stat(target).catch(() => null);
  if (stat && stat.isDirectory()) {
    const indexFile = path.join(target, 'index.html');
    const indexStat = await fsp.stat(indexFile).catch(() => null);
    if (indexStat) return sendFile(req, res, indexFile, indexStat);
    stat = null;
  }
  if (stat && stat.isFile()) return sendFile(req, res, target, stat);
  return serveNotFound(req, res);
}

async function serveNotFound(req, res) {
  const page = await fsp.readFile(path.join(FRONTEND_DIR, 'not-found.html'), 'utf8').catch(() => null);
  const body = page || '404 Not Found';
  res.writeHead(404, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

/* ------------------------------------------------------------------ */
/* 服务入口                                                            */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  let pathname = '/';
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/api/health') return handleHealth(req, res);
    if (pathname === '/api/graph') return await handleGraph(req, res);
    if (pathname === '/api/graph/status') return handleGraphStatus(req, res);
    if (pathname === '/api/timeline') return await handleTimeline(req, res);
    if (pathname === '/api/timeline/status') return handleTimelineStatus(req, res);
    if (pathname === '/api/ask') return await handleAsk(req, res);
    if (pathname === '/api/search') return await handleSearch(req, res);
    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { ok: false, message: '接口不存在' });
    }
    return await serveStatic(req, res, pathname);
  } catch (error) {
    log(`[server] unhandled error name=${error && error.name}`);
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, message: '服务暂时不可用' });
    } else {
      res.end();
    }
  }
});

server.on('error', (error) => {
  if (error && error.code === 'EADDRINUSE') {
    log(`[server] 端口 ${PORT} 已被占用：请先关闭 Live Server / 其他静态服务，或在 .env 中修改 PORT 后重新执行 node server.js`);
  } else {
    log(`[server] 启动失败 code=${(error && error.code) || 'unknown'}`);
  }
  process.exit(1);
});

openGraphDb();

server.listen(PORT, '0.0.0.0', () => {
  // 只打印端口与模型名；Key 仅以“已配置 / 未配置”呈现，绝不打印内容或片段
  log(`[server] 已启动 http://127.0.0.1:${PORT} · 模型=${AI_MODEL} · Key=${AI_API_KEY ? '已配置' : '未配置'}`);
});
