/**
 * 灯塔 Lighthouse · 项目规范校验脚本
 *
 * 零依赖：仅使用 Node 内置模块（fs / path / child_process）。
 * 用途：在提交或交付前，机械校验 Open/index.html 是否符合 AGENTS.md 的硬性规范。
 *
 * 用法：node scripts/validate.js
 * 退出码：0 = 全部通过；1 = 存在不合规项。
 */

'use strict';

var fs = require('fs');
var path = require('path');
var os = require('os');

var ROOT = path.resolve(__dirname, '..');
var TARGET = path.join(ROOT, 'Open', 'index.html');

var failures = [];
var passes = [];

function fail(rule, line, message) {
  failures.push({ rule: rule, line: line, message: message });
}

function pass(rule, message) {
  passes.push({ rule: rule, message: message });
}

function readTarget() {
  if (!fs.existsSync(TARGET)) {
    console.error('[FATAL] 找不到 ' + TARGET);
    process.exit(1);
  }
  return fs.readFileSync(TARGET, 'utf8');
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function check(condition, rule, line, okMsg, failMsg) {
  if (condition) pass(rule, okMsg);
  else fail(rule, line, failMsg);
}

/* ------------------------------------------------------------------ */
/* 1. 语法检查：抽出 <script> 内容跑 node --check                        */
/* ------------------------------------------------------------------ */
function checkSyntax(html) {
  var m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) {
    fail('SYNTAX', 0, '未找到内联 <script> 块');
    return;
  }
  var tmp = path.join(os.tmpdir(), 'lighthouse-check-' + process.pid + '.js');
  fs.writeFileSync(tmp, m[1], 'utf8');
  var r;
  try {
    r = require('child_process').spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' });
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) { /* 忽略清理失败 */ }
  }
  if (r.status === 0) pass('SYNTAX', '内联脚本通过 node --check');
  else fail('SYNTAX', 0, 'node --check 失败：' + (r.stderr || '').trim());
}

/* ------------------------------------------------------------------ */
/* 2. 零外部依赖                                                        */
/* ------------------------------------------------------------------ */
function checkNoExternalResources(html) {
  var patterns = [
    [/<link[^>]+href\s*=\s*["'](?!#)(https?:|\/\/|\.)/i, '存在指向外部的 <link>'],
    [/<script[^>]+src\s*=/i, '存在外部 <script src>'],
    [/<img[^>]+src\s*=\s*["'](?!data:)(https?:|\/\/)/i, '存在远程 <img src>'],
    [/@import\s/i, 'CSS 中存在 @import'],
    [/@font-face/i, 'CSS 中存在 @font-face'],
    [/url\(\s*["']?(?!data:)[^)]*\.(png|jpe?g|gif|svg|woff2?|ttf|css)/i, 'CSS 中存在外部资源 url()']
  ];
  var bad = 0;
  patterns.forEach(function (p) {
    var m = html.match(p[0]);
    if (m) { bad++; fail('NO-EXTERNAL', lineOf(html, m.index), p[1]); }
  });
  if (!bad) pass('NO-EXTERNAL', '无任何外部资源引用');
}

/* ------------------------------------------------------------------ */
/* 3. JS 语法层：严格 ES5                                                */
/* ------------------------------------------------------------------ */
function checkEs5Syntax(html) {
  var js = (html.match(/<script>([\s\S]*?)<\/script>/) || ['', ''])[1];
  var rules = [
    [/\blet\s+[A-Za-z_$]/, '使用了 let'],
    [/\bconst\s+[A-Za-z_$]/, '使用了 const'],
    [/=>/, '使用了箭头函数'],
    [/`/, '使用了模板字符串'],
    [/\bclass\s+[A-Za-z_$]/, '使用了 class'],
    [/\.\.\./, '使用了展开运算符'],
    [/\?\./, '使用了可选链'],
    [/\?\?/, '使用了空值合并']
  ];
  var bad = 0;
  rules.forEach(function (r) {
    var m = js.match(r[0]);
    if (m) {
      bad++;
      fail('ES5-SYNTAX', lineOf(js, m.index), r[1] + '（AGENTS.md 要求语法层严格 ES5）');
    }
  });
  if (!bad) pass('ES5-SYNTAX', '脚本未使用 let/const/箭头函数/模板字符串/class/展开/可选链/空值合并');
}

/* ------------------------------------------------------------------ */
/* 4. JS API 层：禁用清单                                                */
/*                                                                      */
/* 例外：AI 问答的同源后端 /api/ask。                                    */
/* 原型仍然零外部依赖——请求失败、断网或后端未部署时必须回退到本地兜底，   */
/* 页面不报错、不白屏。除这个同源路径外，任何 fetch 依然判失败。          */
/* ------------------------------------------------------------------ */
var ASK_ENDPOINT = /['"]\/api\/ask['"]/;

function checkForbiddenApis(html) {
  var js = (html.match(/<script>([\s\S]*?)<\/script>/) || ['', ''])[1];

  /* 先抹掉指向同源 /api/ask 的那次 fetch 调用，再跑禁用清单 */
  var scannable = js;
  var endpointDecl = /var\s+ASK_ENDPOINT\s*=\s*['"]\/api\/ask['"]\s*;/;
  if (endpointDecl.test(js)) {
    scannable = js.replace(/fetch\s*\(\s*ASK_ENDPOINT\s*,/g, 'ALLOWED_SAME_ORIGIN_CALL,');
  }

  var rules = [
    [/\bfetch\s*\(/, '使用了 fetch()（仅允许调用同源 /api/ask）'],
    [/\bXMLHttpRequest\b/, '使用了 XMLHttpRequest'],
    [/\bWebSocket\b/, '使用了 WebSocket'],
    [/\bserviceWorker\b/, '使用了 Service Worker'],
    [/\beval\s*\(/, '使用了 eval()'],
    [/\bnew\s+Function\b/, '使用了 new Function']
  ];
  var bad = 0;
  rules.forEach(function (r) {
    var m = scannable.match(r[0]);
    if (m) { bad++; fail('NO-FORBIDDEN-API', lineOf(scannable, m.index), r[1]); }
  });
  if (!bad) pass('NO-FORBIDDEN-API', '未使用第三方 fetch / XHR / WebSocket / ServiceWorker / eval / new Function（同源 /api/ask 除外）');

  /* 例外只对同源路径成立：出现绝对 URL 的 fetch 直接判失败 */
  var remote = js.match(/\bfetch\s*\(\s*['"`]https?:\/\//i);
  if (remote) fail('NO-FORBIDDEN-API', lineOf(js, remote.index), '出现了指向外部域名的 fetch()');
}

/* ------------------------------------------------------------------ */
/* 5. CSS 颜色令牌化                                                     */
/* ------------------------------------------------------------------ */
function checkColorTokens(html) {
  var css = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  // 去掉令牌定义区（:root 与各主题覆盖），只检查使用处
  var usage = css.replace(/:root\s*\{[\s\S]*?\}/g, '');
  usage = usage.replace(/html\[[^\]]+\]\s*\{[\s\S]*?\}/g, '');
  usage = usage.replace(/html\[[^\]]+\]\s+[^{]+\{[\s\S]*?\}/g, '');

  var hexRe = /#[0-9A-Fa-f]{3,8}\b/g;
  var m;
  var bad = 0;
  while ((m = hexRe.exec(usage)) !== null) {
    bad++;
    fail('COLOR-TOKEN', lineOf(css, m.index), '使用了硬编码色值 ' + m[0] + '（应走 var(--color-*)）');
  }
  var rgbaRe = /rgba?\([^)]*\)/g;
  while ((m = rgbaRe.exec(usage)) !== null) {
    bad++;
    fail('COLOR-TOKEN', lineOf(css, m.index), '使用了硬编码色值 ' + m[0] + '（应走 var(--color-*)）');
  }
  if (!bad) pass('COLOR-TOKEN', '颜色全部来自 var(--color-*) 令牌');
}

/* ------------------------------------------------------------------ */
/* 6. 触控目标 ≥ 48px                                                   */
/* ------------------------------------------------------------------ */
function checkTouchTargets(html) {
  var css = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  var bad = 0;
  var re = /([.#][A-Za-z0-9_.-]+)\s*\{([^}]*)\}/g;
  var m;
  while ((m = re.exec(css)) !== null) {
    var sel = m[1];
    var body = m[2];
    if (!/min-height/.test(body)) continue;
    var mm = body.match(/min-height:\s*(\d+)px/);
    if (mm && parseInt(mm[1], 10) < 48) {
      bad++;
      fail('TOUCH-TARGET', lineOf(css, m.index), sel + ' 的 min-height 为 ' + mm[1] + 'px，低于 48px');
    }
  }
  if (!bad) pass('TOUCH-TARGET', '所有显式 min-height 均 ≥ 48px');
}

/* ------------------------------------------------------------------ */
/* 7. 正文行高 ≥ 1.7                                                    */
/* ------------------------------------------------------------------ */
function checkLineHeight(html) {
  var css = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  var re = /([.#][A-Za-z0-9_.-]+)\s*\{([^}]*)\}/g;
  var m;
  var bad = 0;
  while ((m = re.exec(css)) !== null) {
    var sel = m[1];
    var body = m[2];
    var mm = body.match(/line-height:\s*([\d.]+)\s*;/);
    if (!mm) continue;
    var v = parseFloat(mm[1]);
    // 标题类选择器允许使用较紧的标题行高令牌
    if (/^h1|^h2|\.verdict-text|\.next-action|\.step-title|\.task-name|\.text-input|\.swatch-dot/.test(sel)) continue;
    if (v < 1.7) {
      bad++;
      fail('LINE-HEIGHT', lineOf(css, m.index), sel + ' 的 line-height 为 ' + mm[1] + '，低于 1.7');
    }
  }
  if (!bad) pass('LINE-HEIGHT', '正文行高均 ≥ 1.7');
}

/* ------------------------------------------------------------------ */
/* 8. 关键内容不得由 ::before/::after 承载                                */
/* ------------------------------------------------------------------ */
function checkPseudoContent(html) {
  var css = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  var re = /::(before|after)[^{]*\{([^}]*)\}/g;
  var m;
  var bad = 0;
  while ((m = re.exec(css)) !== null) {
    if (/content\s*:\s*["'][^"']+["']/.test(m[2])) {
      bad++;
      fail('PSEUDO-CONTENT', lineOf(css, m.index), '::' + m[1] + ' 承载了内容（关键内容必须可被读屏读到）');
    }
  }
  if (!bad) pass('PSEUDO-CONTENT', '未用伪元素承载关键内容');
}

/* ------------------------------------------------------------------ */
/* 9. 断点体系：仅 820 / 480 / 360                                       */
/* ------------------------------------------------------------------ */
function checkBreakpoints(html) {
  var css = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  var allowed = { '820px': true, '480px': true, '360px': true };
  var re = /@media[^{]*?(min|max)-width:\s*(\d+)px/g;
  var m;
  var bad = 0;
  var found = {};
  while ((m = re.exec(css)) !== null) {
    found[m[2] + 'px'] = true;
    if (!allowed[m[2] + 'px']) {
      bad++;
      fail('BREAKPOINT', lineOf(css, m.index), '出现未登记的断点 ' + m[2] + 'px（允许：820 / 480 / 360）');
    }
  }
  if (!bad) pass('BREAKPOINT', '断点仅使用 820px / 480px / 360px');
}

/* ------------------------------------------------------------------ */
/* 10. 内联样式不得承载布局属性                                          */
/* ------------------------------------------------------------------ */
function checkInlineStyles(html) {
  var js = (html.match(/<script>([\s\S]*?)<\/script>/) || ['', ''])[1];
  // swatchCell 的内联真实色值是 AGENTS.md 明示的唯一例外
  var re = /style="([^"]*)"/g;
  var m;
  var bad = 0;
  while ((m = re.exec(js)) !== null) {
    var v = m[1];
    if (/background:|color:/.test(v) && !/margin|padding|width|height|top|left/.test(v)) continue;
    bad++;
    fail('INLINE-STYLE', lineOf(js, m.index), '内联样式承载了布局属性：' + v);
  }
  if (!bad) pass('INLINE-STYLE', '内联样式未承载布局属性（色卡真实色值属既定例外）');
}

/* ------------------------------------------------------------------ */
/* 11. 无障碍要点                                                        */
/* ------------------------------------------------------------------ */
function checkAccessibility(html) {
  var checks = [
    [/<html[^>]+lang="zh-CN"/, 'A11Y-LANG', 'html 元素缺少 lang="zh-CN"'],
    [/prefers-reduced-motion/, 'A11Y-MOTION', '缺少 prefers-reduced-motion 支持'],
    [/prefers-color-scheme/, 'A11Y-SCHEME', '缺少 prefers-color-scheme 支持'],
    [/:focus-visible/, 'A11Y-FOCUS', '缺少 :focus-visible 焦点样式'],
    [/aria-live/, 'A11Y-LIVE', '缺少 aria-live 状态播报区'],
    [/tabindex="-1"/, 'A11Y-FOCUS-RELOCATE', '缺少路由切换后的焦点迁移（tabindex="-1"）']
  ];
  checks.forEach(function (c) {
    check(c[0].test(html), c[1], 0, c[1] + ' 合规', c[2]);
  });
}

/* ------------------------------------------------------------------ */
/* 12. 数据边界：不得出现真实联系方式                                    */
/* ------------------------------------------------------------------ */
function checkDataBoundary(html) {
  var rules = [
    [/(?<!\d)1[3-9]\d{9}(?!\d)/, '出现疑似真实手机号'],
    [/[\w.+-]+@[\w-]+\.[\w.]+/, '出现邮箱地址'],
    [/https?:\/\/(?!localhost)/, '出现外部网址']
  ];
  var bad = 0;
  rules.forEach(function (r) {
    var m = html.match(r[0]);
    if (m) { bad++; fail('DATA-BOUNDARY', lineOf(html, m.index), r[1] + '：' + m[0]); }
  });
  if (!bad) pass('DATA-BOUNDARY', '未出现真实手机号 / 邮箱 / 外部网址');
}

/* ------------------------------------------------------------------ */
/* 13. 目录结构                                                          */
/* ------------------------------------------------------------------ */
function checkProjectStructure() {
  var required = [
    'AGENTS.md',
    'Open/index.html',
    'scripts/validate.js',
    'package.json'
  ];
  required.forEach(function (rel) {
    var p = path.join(ROOT, rel);
    check(fs.existsSync(p), 'STRUCTURE', 0, rel + ' 存在', '缺少 ' + rel);
  });
  var pkgPath = path.join(ROOT, 'package.json');
  if (fs.existsSync(pkgPath)) {
    var pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    var deps = Object.keys(pkg.dependencies || {}).length + Object.keys(pkg.devDependencies || {}).length;
    check(deps === 0, 'ZERO-DEP', 0, 'package.json 零依赖',
      'package.json 声明了 ' + deps + ' 个依赖，违反「零外部依赖」硬约束');
  }
}

/* ------------------------------------------------------------------ */
/* 主流程                                                                */
/* ------------------------------------------------------------------ */
function main() {
  var html = readTarget();

  checkSyntax(html);
  checkNoExternalResources(html);
  checkEs5Syntax(html);
  checkForbiddenApis(html);
  checkColorTokens(html);
  checkTouchTargets(html);
  checkLineHeight(html);
  checkPseudoContent(html);
  checkBreakpoints(html);
  checkInlineStyles(html);
  checkAccessibility(html);
  checkDataBoundary(html);
  checkProjectStructure();

  console.log('\n=== 灯塔 Lighthouse · 规范校验 ===\n');
  passes.forEach(function (p) {
    console.log('  [PASS] ' + p.rule + '  ' + p.message);
  });
  if (failures.length) {
    console.log('');
    failures.forEach(function (f) {
      console.log('  [FAIL] ' + f.rule + (f.line ? '  L' + f.line : '') + '  ' + f.message);
    });
  }
  console.log('\n通过 ' + passes.length + ' 项，不通过 ' + failures.length + ' 项。\n');
  process.exit(failures.length ? 1 : 0);
}

main();
