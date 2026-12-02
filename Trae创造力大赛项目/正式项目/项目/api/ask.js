'use strict';

/**
 * POST /api/ask —— 灯塔应用的无状态 AI 问答转发接口
 *
 * 设计约束：
 * - 无状态：不建数据库、不落盘、不写任何日志、不缓存请求内容；函数结束即丢。
 * - 只要不是 200 + hit:true，就一律返回 200 + { hit:false, answer:'', sourceTaskId:null }，
 *   让前端走自己的兜底，调用方永远不会收到 5xx。
 * - 唯一的例外是「与入学办事无关」的问题：额外带 offtopic:true，前端据此显示「无法回答」；
 *   未命中、超时、上游异常都不带 offtopic，仍按普通兜底处理。
 * - 密钥只从环境变量读取，只出现在服务端请求头里，不会写进代码，也不会回传给前端。
 *
 * 环境变量：
 *   AI_API_KEY   必填，模型服务的密钥
 *   AI_BASE_URL  可选，OpenAI 兼容端点，默认 https://api.deepseek.com/v1
 *   AI_MODEL     可选，默认 deepseek-chat
 *
 * 同时适配 Vercel（module.exports = (req, res)）与 Netlify（module.exports.handler = (event)）。
 */

/* ------------------------------------------------------------------ */
/* 常量                                                                */
/* ------------------------------------------------------------------ */

var DEFAULT_BASE_URL = 'https://api.deepseek.com/v1';
var DEFAULT_MODEL = 'deepseek-chat';

var TIMEOUT_MS = 15000;      // 上游超时 15 秒
var TEMPERATURE = 0.2;
var MAX_TOKENS = 600;

var MAX_QUESTION = 500;      // 问题长度上限
var MAX_CONTEXT_ITEMS = 2;   // 前端只会带 0–2 张最接近的任务卡
var MAX_FIELD = 1200;        // 单个字段截断，避免把整张卡灌进去

var RATE_LIMIT = 10;         // 同一 IP 每分钟最多 10 次
var RATE_WINDOW_MS = 60000;

/**
 * CORS 白名单：只允许正式站点跨域调用。
 * 前后端同源部署时本来就不需要 CORS，这里收紧是为了防止别的站点直接刷接口额度。
 */
var CORS_ORIGIN = 'https://lighthouse-six-eta.vercel.app';

var SYSTEM_PROMPT = '你是「灯塔」应用里的灯塔助手，服务刚入学的大学新生。' +
  '入学办事类问题只能依据下方提供的任务卡资料回答，不许使用资料之外的知识，不许编造地点、时间、电话、金额和流程。' +
  '回答规则：' +
  '1) 资料里有答案时，用简短口语化的中文回答，先给结论，再给关键步骤，不超过 200 字，并返回你依据的任务卡 id；' +
  '2) 简单的问候、寒暄、天气、心情这类日常交流可以直接简短友好地回应：hit 返回 true、sourceTaskId 留空；即使没有任何任务卡资料也要按本规则回应；但天气不能编造实时温度、降雨等数据，只能说拿不到实时天气并建议看天气应用；' +
  '3) 与入学办事无关、也不属于上面日常交流的内容（写作业、写代码、新闻时事、专业问题、百科常识等）：hit 返回 false、offtopic 返回 true，不要作答；' +
  '4) 与入学办事有关、但资料里没有或不足以确认时：hit 返回 false、offtopic 返回 false，明确未命中，不要猜测、不要凑答案；' +
  '5) 语气平和尊重，不使用同情、怜悯的表述。' +
  '只输出 JSON：{ hit, answer, sourceTaskId, offtopic }，不要输出任何其他文字。';

/* 任何失败路径共享的固定响应；每次返回新对象，避免被调用方改动后污染后续请求 */
function miss() {
  return { hit: false, answer: '', sourceTaskId: null };
}

/* 与入学办事无关的问题：显式标记，前端据此显示「无法回答」，不套兜底任务卡 */
function offTopic() {
  return { hit: false, answer: '', sourceTaskId: null, offtopic: true };
}

/* ------------------------------------------------------------------ */
/* 限流：唯一的进程内状态，只存 IP 与时间戳，不含任何请求内容            */
/* 冷启动即清空；实例回收后自然消失，不做持久化。                       */
/* ------------------------------------------------------------------ */

var hits = new Map();

function rateLimited(ip) {
  var now = Date.now();
  var stamps = (hits.get(ip) || []).filter(function (t) {
    return now - t < RATE_WINDOW_MS;
  });
  if (stamps.length >= RATE_LIMIT) {
    hits.set(ip, stamps);
    return true;
  }
  stamps.push(now);
  hits.set(ip, stamps);
  /* 顺手清理过期 IP，防止长期运行实例里的表无限增长 */
  if (hits.size > 5000) {
    hits.forEach(function (v, k) {
      if (!v.length || now - v[v.length - 1] > RATE_WINDOW_MS) hits.delete(k);
    });
  }
  return false;
}

function clientIp(headers) {
  var h = headers || {};
  var fwd = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim() || 'unknown';
  return h['x-real-ip'] || h['X-Real-Ip'] || 'unknown';
}

/* ------------------------------------------------------------------ */
/* 输入清洗                                                            */
/* ------------------------------------------------------------------ */

function cut(value) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) value = value.join('；');
  return String(value).slice(0, MAX_FIELD);
}

/* 字段名同时接受英文与中文，方便前端两种写法都能用 */
function pick(item, keys) {
  for (var i = 0; i < keys.length; i++) {
    var v = item[keys[i]];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return '';
}

function normalizePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;

  var question = typeof payload.question === 'string' ? payload.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) return null;

  var raw = Array.isArray(payload.context) ? payload.context : [];
  var context = [];
  for (var i = 0; i < raw.length && context.length < MAX_CONTEXT_ITEMS; i++) {
    var item = raw[i];
    if (!item || typeof item !== 'object') continue;
    var id = cut(pick(item, ['id', 'ID', 'taskId']));
    if (!id) continue;
    context.push({
      id: id,
      title: cut(pick(item, ['title', '标题'])),
      verdict: cut(pick(item, ['verdict', '一句话结论'])),
      steps: cut(pick(item, ['steps', '步骤文本'])),
      info: cut(pick(item, ['info', '办理信息文本']))
    });
  }

  return { question: question, context: context };
}

function buildUserMessage(question, context) {
  var blocks = context.map(function (c) {
    return '【任务卡】\nid: ' + c.id +
      '\n标题: ' + c.title +
      '\n一句话结论: ' + c.verdict +
      '\n步骤: ' + c.steps +
      '\n办理信息: ' + c.info;
  });
  /* 本地一张卡都没匹配上时也要照常问模型：由它判断「无关」还是「资料没收录」 */
  var material = blocks.length ? blocks.join('\n\n')
    : '（没有匹配的任务卡资料。若用户是问候、寒暄、天气、心情类日常交流，按规则 2 直接回应；若是入学办事问题，按规则 4 说明资料未收录。）';
  return '任务卡资料：\n' + material +
    '\n\n用户问题：' + question +
    '\n\n请只输出 JSON。';
}

/* ------------------------------------------------------------------ */
/* 上游调用                                                            */
/* ------------------------------------------------------------------ */

function endpoint() {
  var base = (process.env.AI_BASE_URL || DEFAULT_BASE_URL).trim();
  return base.replace(/\/+$/, '') + '/chat/completions';
}

function extractJson(text) {
  if (typeof text !== 'string') return null;
  var s = text.trim().replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '').trim();
  var start = s.indexOf('{');
  var end = s.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch (e) {
    return null;
  }
}

/* 模型输出不可信：类型不对、hit 但没答案、id 不在资料里，一律降级 */
function normalizeAnswer(raw, context) {
  if (!raw || typeof raw !== 'object') return miss();

  /* 只有模型显式标注 offtopic 时才认，避免把普通未命中误判成「无法回答」 */
  if (raw.hit !== true && raw.offtopic === true) return offTopic();

  var answer = typeof raw.answer === 'string' ? raw.answer.trim() : '';
  if (raw.hit !== true || !answer) return miss();

  var id = typeof raw.sourceTaskId === 'string' ? raw.sourceTaskId.trim() : '';
  var known = context.some(function (c) { return c.id === id; });

  return {
    hit: true,
    answer: answer.slice(0, 600),
    sourceTaskId: known ? id : null
  };
}

async function callModel(question, context) {
  var key = (process.env.AI_API_KEY || '').trim();
  if (!key) return miss();

  var body = {
    model: (process.env.AI_MODEL || DEFAULT_MODEL).trim(),
    temperature: TEMPERATURE,
    max_tokens: MAX_TOKENS,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserMessage(question, context) }
    ]
  };

  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

  try {
    var resp = await fetch(endpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!resp.ok) return miss();
    var data = await resp.json();
    var content = data && data.choices && data.choices[0] &&
      data.choices[0].message ? data.choices[0].message.content : '';
    return normalizeAnswer(extractJson(content), context);
  } catch (e) {
    // 超时、网络错误、上游返回非 JSON —— 全部交给前端兜底
    return miss();
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* 核心：任何输入都只会得到 hit:true、offtopic:true 或固定的未命中结构        */
/* ------------------------------------------------------------------ */

async function answer(payload, ip) {
  try {
    if (rateLimited(ip)) return miss();

    var input = normalizePayload(payload);
    if (!input) return miss();

    return await callModel(input.question, input.context);
  } catch (e) {
    return miss();
  }
}

/* ------------------------------------------------------------------ */
/* 适配器                                                              */
/* ------------------------------------------------------------------ */

var CORS_HEADERS = {
  'Access-Control-Allow-Origin': CORS_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

function parseJson(text) {
  if (typeof text !== 'string' || !text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function readStream(req) {
  return new Promise(function (resolve) {
    if (!req || typeof req.on !== 'function') return resolve(null);
    var data = '';
    req.on('data', function (chunk) {
      data += chunk;
      if (data.length > 1000000) { // 体积异常直接放弃
        try { req.destroy(); } catch (e) { /* 忽略 */ }
        resolve(null);
      }
    });
    req.on('end', function () { resolve(data); });
    req.on('error', function () { resolve(null); });
  });
}

/* Vercel / Node 原生 req、res */
async function nodeHandler(req, res) {
  Object.keys(CORS_HEADERS).forEach(function (k) {
    res.setHeader(k, CORS_HEADERS[k]);
  });

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  var payload = req.body;
  if (typeof payload === 'string') payload = parseJson(payload);
  if (payload === undefined || payload === null) payload = parseJson(await readStream(req));

  var out = await answer(payload, clientIp(req.headers));

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out));
}

/* Netlify Functions 的 event 形式 */
async function netlifyHandler(event) {
  var method = (event && event.httpMethod) || 'POST';

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  var out = await answer(parseJson(event && event.body), clientIp(event && event.headers));

  return {
    statusCode: 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }, CORS_HEADERS),
    body: JSON.stringify(out)
  };
}

module.exports = nodeHandler;
module.exports.handler = netlifyHandler;
