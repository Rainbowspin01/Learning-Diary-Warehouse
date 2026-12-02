/**
 * 灯塔 Lighthouse · 移动端视口实测脚本
 *
 * 通过 Chrome DevTools Protocol 启动无头 Chrome 并启用设备模拟，
 * 在真实窄屏视口（320 / 360 / 375 / 414 / 1280）下逐路由测量：
 *   1. 是否出现横向滚动（scrollWidth 是否超出 innerWidth）
 *   2. 哪些元素越界
 *   3. 是否存在内容被裁切
 *   4. 触控目标是否 ≥ 44px
 *   5. 移动端媒体查询是否真正生效
 *   6. 控制台是否有 JS 报错
 *
 * 用法：node scripts/viewport-check.js [端口]
 * 零依赖：仅使用 Node 内置模块 + 本机已安装的 Chrome。
 */

'use strict';

var http = require('http');
var net = require('net');
var fs = require('fs');
var path = require('path');
var os = require('os');
var childProcess = require('child_process');

var PORT = parseInt(process.argv[2], 10) || 4182;
var BASE = 'http://127.0.0.1:' + PORT + '/';
var CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe')
];

var ROUTES = ['#/home', '#/tasks', '#/task/campus-card', '#/faq', '#/help', '#/settings', '#/theme'];
var VIEWPORTS = [
  { w: 320, h: 568, name: 'iPhone SE (320)' },
  { w: 360, h: 640, name: 'Android 常见 (360)' },
  { w: 375, h: 667, name: 'iPhone SE2/8 (375)' },
  { w: 390, h: 844, name: 'iPhone 12/13/14 (390)' },
  { w: 414, h: 896, name: 'iPhone XR/11 (414)' },
  { w: 1280, h: 800, name: '桌面回归 (1280)' }
];

/* ---------------- 工具 ---------------- */
function findChrome() {
  for (var i = 0; i < CHROME_CANDIDATES.length; i++) {
    if (fs.existsSync(CHROME_CANDIDATES[i])) return CHROME_CANDIDATES[i];
  }
  return null;
}

function getJson(port, urlPath) {
  return new Promise(function (resolve, reject) {
    http.get({ host: '127.0.0.1', port: port, path: urlPath }, function (res) {
      var body = '';
      res.on('data', function (c) { body += c; });
      res.on('end', function () {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function waitFor(fn, timeout, interval) {
  return new Promise(function (resolve, reject) {
    var start = Date.now();
    (function tick() {
      Promise.resolve(fn()).then(function (v) {
        if (v) return resolve(v);
        if (Date.now() - start > timeout) return reject(new Error('timeout'));
        setTimeout(tick, interval || 250);
      }).catch(function () {
        if (Date.now() - start > timeout) return reject(new Error('timeout'));
        setTimeout(tick, interval || 250);
      });
    })();
  });
}

/* ---------------- 极简 CDP WebSocket 客户端 ---------------- */
function wsConnect(wsUrl, onMessage, onReady) {
  var crypto = require('crypto');
  var URLmod = require('url').URL;
  var u = new URLmod(wsUrl);
  var key = crypto.randomBytes(16).toString('base64');
  var sock = net.connect({ host: u.hostname, port: u.port || 80 }, function () {
    sock.write(
      'GET ' + u.pathname + u.search + ' HTTP/1.1\r\n' +
      'Host: ' + u.host + '\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      'Sec-WebSocket-Key: ' + key + '\r\n' +
      'Sec-WebSocket-Version: 13\r\n\r\n'
    );
  });
  var buf = Buffer.alloc(0);
  var upgraded = false;
  sock.on('data', function (chunk) {
    buf = Buffer.concat([buf, chunk]);
    if (!upgraded) {
      var idx = buf.indexOf('\r\n\r\n');
      if (idx === -1) return;
      upgraded = true;
      buf = buf.slice(idx + 4);
      if (onReady) onReady();
    }
    parseFrames();
  });
  sock.on('error', function () {});

  function parseFrames() {
    while (buf.length >= 2) {
      var opcode = buf[0] & 0x0f;
      var masked = (buf[1] & 0x80) === 0x80;
      var len = buf[1] & 127;
      var off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      var maskKey = null;
      if (masked) { if (buf.length < off + 4) return; maskKey = buf.slice(off, off + 4); off += 4; }
      if (buf.length < off + len) return;
      var payload = buf.slice(off, off + len);
      if (maskKey) {
        for (var i = 0; i < payload.length; i++) payload[i] = payload[i] ^ maskKey[i % 4];
      }
      buf = buf.slice(off + len);
      if (opcode === 0x8) { try { sock.destroy(); } catch (e) {} return; }
      if (opcode === 0x9) { sendFrame(0xA, payload); continue; }
      if (opcode !== 0x1 && opcode !== 0x2) continue;
      var text = payload.toString('utf8');
      var msg;
      try { msg = JSON.parse(text); } catch (e) { continue; }
      onMessage(msg);
    }
  }

  function sendFrame(opcode, payload) {
    var data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
    var header;
    if (data.length < 126) {
      header = Buffer.from([0x80 | opcode, 0x80 | data.length]);
    } else if (data.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode; header[1] = 0x80 | 126; header.writeUInt16BE(data.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode; header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(data.length), 2);
    }
    var mask = crypto.randomBytes(4);
    var masked = Buffer.alloc(data.length);
    for (var i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
    sock.write(Buffer.concat([header, mask, masked]));
  }

  function send(str) { sendFrame(0x1, Buffer.from(str, 'utf8')); }

  return { send: send, close: function () { try { sock.destroy(); } catch (e) {} } };
}

/* ---------------- CDP 会话 ---------------- */
function makeSession(sendRaw) {
  var id = 0;
  var pending = {};
  var events = [];
  var consoleErrors = [];
  var pageErrors = [];

  function handle(msg) {
    if (msg.id && pending[msg.id]) {
      pending[msg.id].resolve(msg.result);
      delete pending[msg.id];
    }
    if (msg.method) {
      events.push(msg);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map(function (a) { return a.value || a.description || ''; }).join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params.exceptionDetails.text + ' ' + ((msg.params.exceptionDetails.exception || {}).description || ''));
      }
    }
  }

  function send(method, params) {
    return new Promise(function (resolve, reject) {
      var mid = ++id;
      pending[mid] = { resolve: resolve, reject: reject };
      sendRaw(JSON.stringify({ id: mid, method: method, params: params || {} }));
      setTimeout(function () {
        if (pending[mid]) { delete pending[mid]; reject(new Error('CDP timeout: ' + method)); }
      }, 15000);
    });
  }

  return {
    send: send,
    handle: handle,
    events: events,
    consoleErrors: consoleErrors,
    pageErrors: pageErrors,
    clearErrors: function () { consoleErrors.length = 0; pageErrors.length = 0; },
    asyncEval: async function (expr) {
      var r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result.value;
    }
  };
}

/* ---------------- 主流程 ---------------- */
var results = [];
var failures = [];
var server = null;
var chromeProc = null;
var ws = null;
var userDir = null;

async function main() {
  var chrome = findChrome();
  if (!chrome) {
    console.error('[FATAL] 未找到 Chrome，可执行路径候选：\n  ' + CHROME_CANDIDATES.join('\n  '));
    process.exit(2);
  }

  // 1. 启动静态服务器
  server = childProcess.spawn(process.execPath, [path.join(__dirname, 'serve.js'), String(PORT)], {
    stdio: 'ignore', detached: false
  });
  await waitFor(function () {
    return new Promise(function (res) {
      http.get(BASE, function (r) { res(r.statusCode === 200); }).on('error', function () { res(false); });
    });
  }, 8000);

  // 2. 启动无头 Chrome
  userDir = path.join(os.tmpdir(), 'lighthouse-cdp-' + process.pid);
  chromeProc = childProcess.spawn(chrome, [
    '--headless=new',
    '--remote-debugging-port=9333',
    '--user-data-dir=' + userDir,
    '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars=false',
    'about:blank'
  ], { stdio: 'ignore' });

  var targets = await waitFor(function () { return getJson(9333, '/json/list'); }, 15000);
  var page = targets.find(function (t) { return t.type === 'page'; });
  if (!page) throw new Error('未找到可用 page target');

  var s = null;
  await new Promise(function (resolve) {
    ws = wsConnect(
      page.webSocketDebuggerUrl,
      function (msg) { if (s) s.handle(msg); },
      function () {
        s = makeSession(function (raw) { ws.send(raw); });
        resolve();
      }
    );
  });

  await s.send('Page.enable');
  await s.send('Runtime.enable');
  await s.send('Log.enable');

  console.log('\n=== 灯塔 Lighthouse · 移动端视口实测 ===\n');

  for (var vi = 0; vi < VIEWPORTS.length; vi++) {
    var vp = VIEWPORTS[vi];
    await s.send('Emulation.setDeviceMetricsOverride', {
      width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: vp.w < 820
    });

    for (var ri = 0; ri < ROUTES.length; ri++) {
      var route = ROUTES[ri];
      s.clearErrors();
      await s.send('Page.navigate', { url: BASE + route });
      await new Promise(function (r) { setTimeout(r, 700); });
      // 等待主内容渲染
      await s.asyncEval('!!document.querySelector("main") && document.querySelector("main").innerHTML.length > 50');

      var probe = await s.asyncEval(`(function(){
        var out = {};
        out.scrollW = document.documentElement.scrollWidth;
        out.bodySW = document.body.scrollWidth;
        out.innerW = window.innerWidth;
        out.hOverflow = out.scrollW > out.innerW + 1;
        out.overflowEls = Array.from(document.querySelectorAll('body *')).filter(function(el){
          var r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return false;
          return r.right > window.innerWidth + 1;
        }).slice(0,8).map(function(el){
          return el.tagName + '.' + (typeof el.className === 'string' ? el.className : '') +
                 '@' + Math.round(el.getBoundingClientRect().right);
        });
        out.clipped = Array.from(document.querySelectorAll('.task-card,.faq,.choice,.swatch-cell,.step-title,.field-row dd,.home-entry,.qq-btn,.candidate a,.confirm')).filter(function(el){
          return el.scrollHeight > el.clientHeight + 2 && !/auto|scroll/.test(getComputedStyle(el).overflowY);
        }).map(function(el){ return el.tagName + '.' + el.className; });
        out.smallTargets = Array.from(document.querySelectorAll('button,a,summary,input[type=radio],input[type=checkbox]')).filter(function(el){
          var r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return false;
          return r.height < 44 || r.width < 44;
        }).map(function(el){
          var r = el.getBoundingClientRect();
          return el.tagName + '.' + (typeof el.className === 'string' ? el.className : '') + ' ' +
                 Math.round(r.width) + 'x' + Math.round(r.height) + ' "' +
                 (el.textContent || el.value || '').trim().slice(0, 14) + '"';
        });
        out.inputFont = (function(){
          var el = document.querySelector('.text-input');
          return el ? getComputedStyle(el).fontSize : null;
        })();
        out.mq = {
          headerDir: (function(){ var e=document.querySelector('.site-header'); return e?getComputedStyle(e).flexDirection:null; })(),
          fieldCols: (function(){ var e=document.querySelector('.field-row'); return e?getComputedStyle(e).gridTemplateColumns:null; })(),
          qqDir: (function(){ var e=document.querySelector('.qq-list'); return e?getComputedStyle(e).flexDirection:null; })(),
          swatchCols: (function(){ var e=document.querySelector('.swatch-grid'); return e?getComputedStyle(e).gridTemplateColumns:null; })(),
          stepCols: (function(){ var e=document.querySelector('.step'); return e?getComputedStyle(e).gridTemplateColumns:null; })()
        };
        return out;
      })()`);

      var errs = s.consoleErrors.concat(s.pageErrors);
      var row = {
        vp: vp.w, route: route,
        overflow: probe.hOverflow, overflowEls: probe.overflowEls,
        clipped: probe.clipped, small: probe.smallTargets,
        inputFont: probe.inputFont, mq: probe.mq, errors: errs
      };
      results.push(row);

      var bad = [];
      if (probe.hOverflow) bad.push('横向滚动(' + probe.scrollW + '>' + probe.innerW + ')');
      if (probe.overflowEls.length) bad.push('越界元素 ' + probe.overflowEls.length + ' 个');
      if (probe.clipped.length) bad.push('内容裁切 ' + probe.clipped.length + ' 处');
      if (probe.smallTargets.length) bad.push('触控<44px ' + probe.smallTargets.length + ' 个');
      if (errs.length) bad.push('JS报错 ' + errs.length + ' 条');

      if (bad.length) {
        failures.push({ vp: vp.w, route: route, issues: bad, detail: row });
      }

      console.log(
        (bad.length ? '  [FAIL] ' : '  [PASS] ') + String(vp.w).padStart(4) + 'px  ' +
        route.padEnd(22) +
        'scrollW=' + probe.scrollW + '/' + probe.innerW +
        ' input=' + (probe.inputFont || '-') +
        (bad.length ? '  → ' + bad.join('; ') : '')
      );
    }
  }

  // 汇总移动端断点是否生效
  console.log('\n--- 移动端媒体查询生效验证 (375px, #/task/campus-card) ---');
  var m375 = results.filter(function (r) { return r.vp === 375 && r.route === '#/task/campus-card'; })[0];
  if (m375) console.log('  ' + JSON.stringify(m375.mq));
  console.log('\n--- 桌面端回归 (1280px, #/task/campus-card) ---');
  var d1280 = results.filter(function (r) { return r.vp === 1280 && r.route === '#/task/campus-card'; })[0];
  if (d1280) console.log('  ' + JSON.stringify(d1280.mq));

  // 主题页色卡列数 + 侧边栏在窄屏下的宽度
  console.log('\n--- 主题页色卡列数 ---');
  for (var ti = 0; ti < VIEWPORTS.length; ti++) {
    var tv = VIEWPORTS[ti].w;
    await s.send('Emulation.setDeviceMetricsOverride', { width: tv, height: 800, deviceScaleFactor: 1, mobile: tv < 820 });
    await s.send('Page.navigate', { url: BASE + '#/theme' });
    await new Promise(function (r) { setTimeout(r, 600); });
    var sc = await s.asyncEval('(function(){var e=document.querySelector(".swatch-grid");return e?getComputedStyle(e).gridTemplateColumns:null;})()');
    console.log('  ' + tv + 'px  swatch-grid: ' + sc);
  }

  console.log('\n--- 侧边栏窄屏宽度 (320px) ---');
  await s.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true });
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await new Promise(function (r) { setTimeout(r, 600); });
  var sb = await s.asyncEval(`(function(){
    var btn = document.querySelector('.menu-btn');
    if (btn) btn.click();
    var s = document.querySelector('.sidebar');
    var r = s.getBoundingClientRect();
    return JSON.stringify({ open: s.classList.contains('open'), w: Math.round(r.width), innerW: window.innerWidth,
      pct: Math.round(r.width / window.innerWidth * 100) });
  })()`);
  console.log('  ' + sb);

  // 文字对比度抽样（390px，全部路由）：正文 ≥ 4.5:1，大字 ≥ 3:1
  console.log('\n--- 文字对比度抽样 (390px) ---');
  var CONTRAST_ROUTES = ['#/home', '#/tasks', '#/task/campus-card', '#/faq', '#/help', '#/settings', '#/theme'];
  var CONTRAST_PROBE = `(function(){
    function rgb(s){ var m = String(s).match(/[\\d.]+/g); if(!m) return [0,0,0,1];
      return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; }
    function lum(c){ function f(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
    function ratio(a, b){ var l1 = lum(a), l2 = lum(b); if (l2 > l1) { var t = l1; l1 = l2; l2 = t; }
      return (l1 + 0.05) / (l2 + 0.05); }
    function bgOf(el){
      var n = el;
      while (n && n.nodeType === 1) {
        var c = rgb(getComputedStyle(n).backgroundColor);
        if (c[3] > 0.9) return c;
        n = n.parentElement;
      }
      return rgb(getComputedStyle(document.body).backgroundColor);
    }
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('main *, .site-header *, .demo-banner *, .sidebar *'), function(el){
      if (el.getAttribute('aria-hidden') === 'true') return;
      if (el.classList && el.classList.contains('sr-only')) return;
      var hasText = false;
      Array.prototype.forEach.call(el.childNodes, function(n){
        if (n.nodeType === 3 && n.nodeValue.trim()) hasText = true;
      });
      if (!hasText) return;
      var st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) return;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      var fg = rgb(st.color), bg = bgOf(el);
      var size = parseFloat(st.fontSize), bold = (+st.fontWeight) >= 700;
      var large = size >= 24 || (bold && size >= 18.66);
      var need = large ? 3 : 4.5;
      var cr = ratio(fg, bg);
      if (cr < need - 0.01) {
        out.push((el.textContent || '').trim().slice(0, 18) + ' | ' + el.className + ' | ' + st.color +
          ' on rgb(' + bg[0] + ',' + bg[1] + ',' + bg[2] + ') = ' + (Math.round(cr * 100) / 100) + ':1 < ' + need);
      }
    });
    return JSON.stringify(out);
  })()`;

  await s.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  for (var ci = 0; ci < CONTRAST_ROUTES.length; ci++) {
    await s.send('Page.navigate', { url: BASE + CONTRAST_ROUTES[ci] });
    await new Promise(function (r) { setTimeout(r, 600); });
    var lows = JSON.parse(await s.asyncEval(CONTRAST_PROBE));
    if (lows.length) {
      failures.push({ vp: 390, route: CONTRAST_ROUTES[ci], issues: ['对比度不足 ' + lows.length + ' 处'], detail: { contrast: lows } });
      console.log('  [FAIL] ' + CONTRAST_ROUTES[ci] + '  对比度不足 ' + lows.length + ' 处');
      lows.forEach(function (l) { console.log('         ' + l); });
    } else {
      console.log('  [PASS] ' + CONTRAST_ROUTES[ci] + '  全部文字达标');
    }
  }

  // 视觉结构自查（390px）：图标 / 箭头 / 状态芯片 / 顶栏单行 / 副标题不截断 / 焦点框
  console.log('\n--- 视觉结构自查 (390px) ---');
  await s.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await new Promise(function (r) { setTimeout(r, 700); });
  var cardInfo = JSON.parse(await s.asyncEval(`(function(){
    var cards = document.querySelectorAll('.task-card');
    var withIcon = 0, withChevron = 0, withMeta = 0, chipText = [];    Array.prototype.forEach.call(cards, function(c){
      if (c.querySelector('.card-icon svg')) withIcon++;
      if (c.querySelector('.task-chevron')) withChevron++;
      if ((c.querySelector('.task-meta') || {}).textContent) withMeta++;
      var chip = c.querySelector('.task-status');
      if (chip) {
        var st = getComputedStyle(chip);
        chipText.push({ seen: chip.getAttribute('data-seen'), text: chip.textContent.trim(),
          bg: st.backgroundColor, color: st.color, font: st.fontSize });
      }
    });
    var home = document.querySelectorAll('.home-entry');
    return JSON.stringify({ cards: cards.length, withIcon: withIcon, withChevron: withChevron,
      withMeta: withMeta, chip: chipText[0] });
  })()`));
  console.log('  任务卡 ' + cardInfo.cards + ' 张：图标 ' + cardInfo.withIcon + ' / 箭头 ' + cardInfo.withChevron + ' / 元信息 ' + cardInfo.withMeta);
  console.log('  待查看芯片：' + JSON.stringify(cardInfo.chip));

  // 步骤「已完成」态
  await s.send('Page.navigate', { url: BASE + '#/task/online-checkin' });
  await new Promise(function (r) { setTimeout(r, 700); });
  var stepInfo = JSON.parse(await s.asyncEval(`(function(){
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('.step-btn'), function(b){
      var st = getComputedStyle(b);
      out.push({ pressed: b.getAttribute('aria-pressed'), text: b.textContent.replace(/\\s+/g,' ').trim(),
        bg: st.backgroundColor, color: st.color });
    });
    return JSON.stringify(out);
  })()`));
  stepInfo.forEach(function (s2) { console.log('  步骤 ' + s2.pressed + ' | ' + s2.text + ' | 底色 ' + s2.bg + ' 文字 ' + s2.color); });

  // 顶栏是否单行 + 抽屉副标题是否切字
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await new Promise(function (r) { setTimeout(r, 700); });
  var layoutInfo = JSON.parse(await s.asyncEval(`(function(){
    var h = document.querySelector('.site-header').getBoundingClientRect();
    var brand = document.querySelector('.brand').getBoundingClientRect();
    var actions = document.querySelector('.header-actions').getBoundingClientRect();
    var hb = document.querySelector('.header-btn');
    var btn = document.querySelector('.menu-btn').getBoundingClientRect();
    var sub = document.querySelector('.sidebar-sub');
    var home = document.querySelectorAll('.home-entry');
    var homeIcon = 0, homeChevron = 0;
    Array.prototype.forEach.call(home, function(c){
      if (c.querySelector('.card-icon svg')) homeIcon++;
      if (c.querySelector('.task-chevron')) homeChevron++;
    });
    return JSON.stringify({
      headerH: Math.round(h.height),
      sameRow: Math.abs(brand.top - btn.top) < 30 && brand.bottom <= h.bottom,
      tourHidden: hb.hidden,
      tourH: hb.hidden ? null : Math.round(hb.getBoundingClientRect().height),
      subClipped: sub.scrollWidth > sub.clientWidth + 1,
      subW: sub.clientWidth,
      home: home.length, homeIcon: homeIcon, homeChevron: homeChevron
    });
  })()`));
  console.log('  首页入口 ' + layoutInfo.home + ' 个：图标 ' + layoutInfo.homeIcon + ' / 箭头 ' + layoutInfo.homeChevron);
  console.log('  顶栏高度 ' + layoutInfo.headerH + 'px，元素同行=' + layoutInfo.sameRow +
    '，语音导览按钮高=' + layoutInfo.tourH + 'px（hidden=' + layoutInfo.tourHidden + '）');
  console.log('  抽屉副标题 clientWidth=' + layoutInfo.subW + '，被裁切=' + layoutInfo.subClipped);

  // 快捷问题胶囊不截断
  await s.send('Page.navigate', { url: BASE + '#/task/campus-card' });
  await new Promise(function (r) { setTimeout(r, 700); });
  var qqInfo = JSON.parse(await s.asyncEval(`(function(){
    var bad = [];
    Array.prototype.forEach.call(document.querySelectorAll('.qq-btn'), function(b){
      if (b.scrollWidth > b.clientWidth + 1) bad.push(b.textContent.trim());
    });
    return JSON.stringify({ total: document.querySelectorAll('.qq-btn').length, bad: bad });
  })()`));
  console.log('  快捷问题胶囊 ' + qqInfo.total + ' 个，文字截断 ' + qqInfo.bad.length + ' 个' + (qqInfo.bad.length ? '：' + qqInfo.bad.join('/') : ''));

  // 键盘 Tab 焦点框
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await new Promise(function (r) { setTimeout(r, 700); });
  await s.send('Runtime.evaluate', { expression: 'document.body.focus()' });
  await s.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 9, key: 'Tab', code: 'Tab' });
  await s.send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 9, key: 'Tab', code: 'Tab' });
  await new Promise(function (r) { setTimeout(r, 300); });
  var focusInfo = JSON.parse(await s.asyncEval(`(function(){
    var el = document.activeElement;
    var st = getComputedStyle(el);
    return JSON.stringify({ tag: el.tagName, cls: String(el.className), outlineW: st.outlineWidth,
      outlineStyle: st.outlineStyle, outlineColor: st.outlineColor, offset: st.outlineOffset });
  })()`));
  console.log('  Tab 后焦点：' + focusInfo.tag + '.' + focusInfo.cls + ' outline=' + focusInfo.outlineW +
    ' ' + focusInfo.outlineStyle + ' ' + focusInfo.outlineColor + ' offset=' + focusInfo.offset);
  var focusOK = parseFloat(focusInfo.outlineW) >= 3 && focusInfo.outlineStyle === 'solid';
  if (!focusOK) failures.push({ vp: 390, route: '#/home', issues: ['键盘焦点框不可见'], detail: { focus: focusInfo } });

  // 阶段入口：点击后应定位到任务列表对应分组标题
  var groupInfo = JSON.parse(await s.asyncEval(`(function(){
    var link = document.querySelector('.home-entry[data-goto-group="1"]');
    if (!link) return JSON.stringify({ error: 'no stage link' });
    link.click();
    return JSON.stringify({ clicked: true, hash: location.hash });
  })()`));
  await new Promise(function (r) { setTimeout(r, 800); });
  var groupPos = JSON.parse(await s.asyncEval(`(function(){
    var g = document.querySelector('#g-01');
    if (!g) return JSON.stringify({ error: 'no group' });
    return JSON.stringify({ scrollY: Math.round(window.scrollY || 0), top: Math.round(g.getBoundingClientRect().top) });
  })()`));
  var groupOK = groupPos.scrollY > 0 && Math.abs(groupPos.top) < 80;
  console.log('  阶段入口跳转：scrollY=' + groupPos.scrollY + '，分组标题距顶 ' + groupPos.top + 'px → ' + (groupOK ? '已定位' : '未定位'));
  if (!groupOK) failures.push({ vp: 390, route: 'stage-jump', issues: ['阶段入口未滚动到分组'], detail: groupPos });

  // 朗读高亮：点朗读后应有 is-reading
  await s.send('Page.navigate', { url: BASE + '#/task/campus-card' });
  await new Promise(function (r) { setTimeout(r, 700); });
  var readInfo = JSON.parse(await s.asyncEval(`(function(){
    var b = document.querySelector('#read-btn');
    if (!b) return JSON.stringify({ unsupported: true });
    b.click();
    var el = document.querySelector('.is-reading');
    return JSON.stringify({ unsupported: false, count: document.querySelectorAll('.is-reading').length,
      first: el ? el.textContent.trim().slice(0, 14) : null,
      bg: el ? getComputedStyle(el).backgroundColor : null });
  })()`));
  if (readInfo.unsupported) {
    console.log('  朗读高亮：当前环境不支持语音合成，跳过');
  } else {
    console.log('  朗读高亮：.is-reading ' + readInfo.count + ' 处，底色 ' + readInfo.bg + '，首句「' + readInfo.first + '」');
    if (readInfo.count < 1) failures.push({ vp: 390, route: 'reading', issues: ['朗读高亮未生效'], detail: readInfo });
  }

  var structBad = [];
  if (cardInfo.withIcon !== cardInfo.cards) structBad.push('任务卡缺图标');
  if (cardInfo.withChevron !== cardInfo.cards) structBad.push('任务卡缺箭头');
  if (layoutInfo.homeIcon !== layoutInfo.home || layoutInfo.home === 0) structBad.push('首页入口缺图标/箭头');
  if (layoutInfo.headerH > 100) structBad.push('顶栏超过一行');
  if (layoutInfo.subClipped) structBad.push('抽屉副标题被裁切');
  if (qqInfo.bad.length) structBad.push('胶囊文字被截断');
  if (structBad.length) {
    failures.push({ vp: 390, route: 'visual', issues: structBad, detail: {} });
    console.log('  [FAIL] ' + structBad.join('；'));
  } else {
    console.log('  [PASS] 图标 / 箭头 / 顶栏单行 / 副标题 / 胶囊文字 均正常');
  }

  // 深色模式对比度复检
  console.log('\n--- 深色模式对比度 (390px) ---');
  await s.asyncEval("localStorage.setItem('qingxing.settings.v1', JSON.stringify({fontScale:1,contrast:'standard',motion:'system',lang:'zh',lineHeight:'standard',themeMode:'dark',lightBase:'cream',darkBase:'black'}))");
  await s.asyncEval("localStorage.setItem('qingxing.asks.v1', JSON.stringify([{q:'卡丢了怎么办',answer:'带身份证到校园卡服务窗口现场制卡，领卡后先在自助机改密码。',taskId:'campus-card',hit:true},{q:'食堂几点关门',answer:'',taskId:'',hit:false}]))");
  for (var di = 0; di < 4; di++) {
    var darkRoute = ['#/home', '#/tasks', '#/task/campus-card', '#/faq'][di];
    await s.send('Page.navigate', { url: BASE + darkRoute });
    await s.send('Page.reload');
    await new Promise(function (r) { setTimeout(r, 700); });
    var dLows = JSON.parse(await s.asyncEval(CONTRAST_PROBE));
    if (dLows.length) {
      failures.push({ vp: 390, route: 'dark ' + darkRoute, issues: ['深色对比度不足 ' + dLows.length + ' 处'], detail: { contrast: dLows } });
      console.log('  [FAIL] ' + darkRoute + '  对比度不足 ' + dLows.length + ' 处');
      dLows.slice(0, 6).forEach(function (l) { console.log('         ' + l); });
    } else {
      console.log('  [PASS] ' + darkRoute + '  全部文字达标');
    }
  }
  await s.asyncEval('localStorage.removeItem("qingxing.settings.v1")');

  // 功能自查：进度联动 / 搜索命中 / 一键拨打 / 朗读控制 / 抽屉副标题
  console.log('\n--- 功能自查 (390px) ---');
  await s.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  await s.asyncEval("localStorage.removeItem('qingxing.settings.v1'); localStorage.removeItem('qingxing.steps.v1'); localStorage.removeItem('qingxing.seen.v1');");
  await s.send('Page.reload');
  await sleep(600);
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var prog0 = await s.asyncEval(`(function(){
    var p = document.querySelector('.progress-line');
    var n = document.querySelector('.next-card-title');
    var bar = document.querySelector('.progress-bar');
    return JSON.stringify({ text: p ? p.textContent.replace(/\\s+/g, ' ').trim() : null,
      next: n ? n.textContent.trim() : null,
      pct: (document.querySelector('.progress-pct') || {}).textContent || null,
      value: bar ? bar.getAttribute('value') + '/' + bar.getAttribute('max') : null });
  })()`);
  await s.send('Page.navigate', { url: BASE + '#/task/campus-card' });
  await sleep(700);
  var stepCount = await s.asyncEval('document.querySelectorAll(".step-btn").length');
  await s.asyncEval(`(function(){
    Array.prototype.forEach.call(document.querySelectorAll('.step-btn'), function(b){
      if (b.getAttribute('aria-pressed') !== 'true') b.click();
    });
    return 1;
  })()`);
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var prog1 = await s.asyncEval(`(function(){
    var p = document.querySelector('.progress-line');
    var n = document.querySelector('.next-card-title');
    var bar = document.querySelector('.progress-bar');
    return JSON.stringify({ text: p ? p.textContent.replace(/\\s+/g, ' ').trim() : null,
      next: n ? n.textContent.trim() : null,
      pct: (document.querySelector('.progress-pct') || {}).textContent || null,
      value: bar ? bar.getAttribute('value') + '/' + bar.getAttribute('max') : null });
  })()`);
  console.log('  [进度] 勾选前 ' + prog0);
  console.log('  [进度] 勾选 ' + stepCount + ' 步后 ' + prog1);
  var stageMeta = await s.asyncEval(`(function(){
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-goto-group] .home-entry-meta'), function(m){
      out.push(m.textContent.trim());
    });
    return JSON.stringify(out);
  })()`);
  console.log('  [阶段卡] ' + stageMeta);
  if (stageMeta.indexOf('已完成') === -1) {
    failures.push({ vp: 390, route: 'stage-meta', issues: ['阶段卡未显示「已完成 X / 共 Y 件」'], detail: JSON.parse(stageMeta) });
  }
  if (prog0 === prog1) failures.push({ vp: 390, route: 'progress', issues: ['勾选步骤后首页进度未更新'], detail: {} });

  // 完成第一张卡后「下一件事」应推进
  await s.send('Page.navigate', { url: BASE + '#/task/online-checkin' });
  await sleep(600);
  await s.asyncEval(`(function(){
    Array.prototype.forEach.call(document.querySelectorAll('.step-btn'), function(b){
      if (b.getAttribute('aria-pressed') !== 'true') b.click();
    });
    return 1;
  })()`);
  // 顺带测禁用态配色（此时未开始朗读，停止按钮为禁用）
  var disabledStyle = await s.asyncEval(`(function(){
    var b = document.getElementById('stop-btn');
    if (!b) return JSON.stringify(null);
    var st = getComputedStyle(b);
    return JSON.stringify({ disabled: b.disabled, bg: st.backgroundColor, color: st.color });
  })()`);
  console.log('  [禁用态] ' + disabledStyle);
  var ds = JSON.parse(disabledStyle);
  if (ds && (!ds.disabled || ds.bg !== 'rgb(231, 224, 210)' || ds.color !== 'rgb(87, 83, 78)')) {
    failures.push({ vp: 390, route: 'disabled', issues: ['禁用态配色不符（应为 #E7E0D2 底 / #57534E 字）'], detail: ds });
  }
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var prog2 = await s.asyncEval(`(function(){
    var p = document.querySelector('.progress-line');
    var n = document.querySelector('.next-card-title');
    return JSON.stringify({ text: p ? p.textContent.replace(/\\s+/g, ' ').trim() : null, next: n ? n.textContent.trim() : null });
  })()`);
  console.log('  [进度] 完成第一张卡后 ' + prog2);
  var p2 = JSON.parse(prog2);
  if (p2.next === '线上报到' || p2.text.indexOf('2 /') === -1) {
    failures.push({ vp: 390, route: 'next-task', issues: ['「下一件事」未推进到下一张未完成卡'], detail: p2 });
  }

  // 搜索：卡丢了怎么办
  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await sleep(600);
  await s.asyncEval(`(function(){
    document.getElementById('q').value = '卡丢了怎么办';
    document.getElementById('query-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(800);
  var searchHash = await s.asyncEval('location.hash');
  console.log('  [搜索] "卡丢了怎么办" → ' + searchHash);
  if (searchHash.indexOf('campus-card') === -1) {
    failures.push({ vp: 390, route: 'search', issues: ['未命中校园卡，落到 ' + searchHash], detail: {} });
  }

  // 一键拨打
  await s.send('Page.navigate', { url: BASE + '#/task/help' });
  await sleep(700);
  var telInfo = await s.asyncEval(`(function(){
    var links = document.querySelectorAll('a[href^="tel:"]');
    var first = links[0];
    var urgent = document.querySelectorAll('.urgent-tag');
    return JSON.stringify({ count: links.length,
      href: first ? first.getAttribute('href') : null,
      h: first ? Math.round(first.getBoundingClientRect().height) : 0,
      urgent: urgent.length,
      urgentText: urgent.length ? urgent[0].textContent.trim() : null });
  })()`);
  console.log('  [拨打] ' + telInfo);
  var telObj = JSON.parse(telInfo);
  if (telObj.count < 1 || telObj.h < 52 || telObj.urgent < 1) {
    failures.push({ vp: 390, route: 'help', issues: ['一键拨打按钮缺失或过小'], detail: telObj });
  }

  // 朗读控制（无头环境没有语音引擎，先拦截 speak，让朗读保持在“进行中”）
  await s.send('Page.navigate', { url: BASE + '#/task/campus-card' });
  await sleep(700);
  var speakInfo = await s.asyncEval(`(function(){
    var out = {};
    var rb = document.getElementById('read-btn');
    if (!rb) return JSON.stringify({ unsupported: true });
    window.__realSpeak = window.speechSynthesis.speak;
    window.speechSynthesis.speak = function(u){ window.__lastU = u; };
    rb.click();
    out.reading = document.querySelectorAll('.is-reading').length;
    out.rate = window.__lastU ? window.__lastU.rate : null;
    var pb = document.getElementById('pause-btn');
    out.pauseExists = !!pb;
    if (pb) { pb.click(); out.paused = pb.getAttribute('aria-pressed'); out.pauseLabel = pb.textContent.trim(); }
    var fast = document.querySelector('[data-rate="1.3"]');
    out.rateExists = !!fast;
    if (fast) { fast.click(); out.ratePressed = fast.getAttribute('aria-pressed'); }
    var sb = document.getElementById('stop-btn');
    out.stopDisabled = sb ? sb.disabled : null;
    return JSON.stringify(out);
  })()`);
  await sleep(300);
  var sp = JSON.parse(speakInfo);
  console.log('  [朗读] ' + speakInfo);
  var stopStyle = await s.asyncEval(`(function(){
    var b = document.querySelector('#stop-btn') || document.querySelector('.btn:disabled');
    if (!b) return JSON.stringify(null);
    var st = getComputedStyle(b);
    return JSON.stringify({ bg: st.backgroundColor, color: st.color, disabled: b.disabled });
  })()`);
  console.log('  [禁用态] ' + stopStyle);
  if (!sp.unsupported) {
    if (sp.reading < 1) failures.push({ vp: 390, route: 'reading', issues: ['朗读高亮未生效'], detail: sp });
    if (!sp.pauseExists || sp.paused !== 'true') failures.push({ vp: 390, route: 'reading', issues: ['暂停按钮无效'], detail: sp });
    if (!sp.rateExists || sp.ratePressed !== 'true') failures.push({ vp: 390, route: 'reading', issues: ['语速切换无效'], detail: sp });
  }
  await s.asyncEval("try{ window.speechSynthesis.cancel(); window.speechSynthesis.speak = window.__realSpeak; }catch(e){} var b=document.getElementById('stop-btn'); if(b) b.click();");

  // 抽屉副标题
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  await s.asyncEval("var mb = document.getElementById('menu-btn'); if (mb) mb.click();");
  await sleep(400);
  var drawer = await s.asyncEval(`(function(){
    var sub = document.querySelector('.sidebar-sub');
    var side = document.querySelector('.sidebar');
    var foot = document.querySelector('.sidebar-foot');
    var sr = sub.getBoundingClientRect();
    var rr = side.getBoundingClientRect();
    var fr = foot.getBoundingClientRect();
    return JSON.stringify({ open: side.classList.contains('open'),
      clipped: sub.scrollWidth > sub.clientWidth + 1,
      subRight: Math.round(sr.right), sideRight: Math.round(rr.right),
      footGap: Math.round(rr.bottom - fr.bottom),
      overflow: Math.round(sr.right - (rr.right - 16)) });
  })()`);
  console.log('  [抽屉] ' + drawer);
  var dr = JSON.parse(drawer);
  if (dr.clipped || dr.overflow > 0) {
    failures.push({ vp: 390, route: 'drawer', issues: ['抽屉副标题被裁切'], detail: dr });
  }
  /* 期望底部留白 = space-5(24) + 底部导航条(56)，让设置项避开导航条 */
  if (Math.abs(dr.footGap - 80) > 2) {
    failures.push({ vp: 390, route: 'drawer-foot', issues: ['显示/主题设置未避开底部导航条'], detail: dr });
  }

  // 兜底页推荐
  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await sleep(600);
  await s.asyncEval(`(function(){
    document.getElementById('q').value = '报销医保';
    document.getElementById('query-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(800);
  var fbInfo = await s.asyncEval(`(function(){
    return JSON.stringify({ hash: location.hash,
      suggest: document.querySelectorAll('.candidates .candidate').length,
      heading: (document.querySelector('#suggest-h') || {}).textContent || null });
  })()`);
  console.log('  [兜底推荐] ' + fbInfo);
  var fb = JSON.parse(fbInfo);
  if (fb.hash !== '#/fallback' || fb.suggest < 2) {
    failures.push({ vp: 390, route: 'fallback', issues: ['兜底页未给出 2–3 条推荐'], detail: fb });
  }

  // 全部完成时的鼓励文案
  var allIds = ['online-checkin', 'pickup', 'dorm', 'campus-card', 'library', 'aid', 'fee', 'help'];
  for (var ai = 0; ai < allIds.length; ai++) {
    await s.send('Page.navigate', { url: BASE + '#/task/' + allIds[ai] });
    await sleep(450);
    await s.asyncEval(`(function(){
      Array.prototype.forEach.call(document.querySelectorAll('.step-btn'), function(b){
        if (b.getAttribute('aria-pressed') !== 'true') b.click();
      });
      return 1;
    })()`);
  }
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var allDone = await s.asyncEval(`(function(){
    var p = document.querySelector('.progress-line');
    var d = document.querySelector('.progress-done-text');
    var n = document.querySelector('.next-card-all');
    return JSON.stringify({ text: p ? p.textContent.replace(/\\s+/g, ' ').trim() : null,
      encourage: d ? d.textContent.trim() : null,
      nextEncourage: n ? n.textContent.trim() : null });
  })()`);
  console.log('  [全部完成] ' + allDone);
  if (JSON.parse(allDone).encourage !== '入学手续都办完啦，安心开学') {
    failures.push({ vp: 390, route: 'all-done', issues: ['全部完成后缺少鼓励文案'], detail: JSON.parse(allDone) });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.steps.v1');");

  // ---- 智能问答 ----
  var askProbe = async function () {
    return JSON.parse(await s.asyncEval(`(function(){
      var cards = document.querySelectorAll('.qa-card');
      var last = cards[0];
      var a = last ? last.querySelector('.qa-a') : null;
      var src = last ? last.querySelector('.qa-source') : null;
      var recs = last ? last.querySelectorAll('.qa-rec') : [];
      var help = last ? last.querySelector('.qa-help-link') : null;
      return JSON.stringify({
        hash: location.hash,
        cards: cards.length,
        q: last ? (last.parentNode.querySelector('.qa-ask') || {}).textContent : null,
        a: a ? a.textContent.trim() : null,
        srcHref: src ? src.getAttribute('href') : null,
        srcText: src ? src.textContent.trim() : null,
        miss: !!(last && last.querySelector('.qa-miss')),
        recs: recs.length,
        help: !!help,
        focus: document.activeElement ? document.activeElement.id : '',
        logSize: (JSON.parse(localStorage.getItem('qingxing.asks.v1') || '[]') || []).length,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth
      });
    })()`));
  };

  // ① 首页输入 → 自动跳转并出答案
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  await s.asyncEval(`(function(){
    document.getElementById('hq').value = '校园卡在哪领';
    document.getElementById('home-ask-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1400);
  var a1 = await askProbe();
  console.log('  [问答·首页输入] ' + JSON.stringify(a1));
  if (a1.hash !== '#/faq' || !a1.a || a1.srcHref !== '#/task/campus-card') {
    failures.push({ vp: 390, route: 'ask-home', issues: ['首页提问未跳到问答页或未命中校园卡'], detail: a1 });
  }
  if (a1.focus !== 'fq') failures.push({ vp: 390, route: 'ask-focus', issues: ['提问后焦点未回到输入框'], detail: a1 });
  if (a1.scrollW > a1.innerW + 1) failures.push({ vp: 390, route: 'ask-overflow', issues: ['对话区横向溢出'], detail: a1 });

  // ② 快捷胶囊
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  await s.asyncEval("document.querySelector('.ask-chip').click();");
  await sleep(1400);
  var a2 = await askProbe();
  console.log('  [问答·快捷胶囊] ' + JSON.stringify({ hash: a2.hash, q: a2.q, src: a2.srcHref, cards: a2.cards }));
  if (a2.hash !== '#/faq' || !a2.a) {
    failures.push({ vp: 390, route: 'ask-chip', issues: ['快捷问题未触发提问'], detail: a2 });
  }

  // ③ 卡丢了怎么办
  await s.asyncEval(`(function(){
    document.getElementById('fq').value = '卡丢了怎么办';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1400);
  var a3 = await askProbe();
  console.log('  [问答·卡丢了] ' + JSON.stringify({ hit: !a3.miss, src: a3.srcHref, a: a3.a }));
  if (a3.miss || a3.srcHref !== '#/task/campus-card') {
    failures.push({ vp: 390, route: 'ask-lost-card', issues: ['「卡丢了怎么办」未命中校园卡'], detail: a3 });
  }

  // ④ 编造问题 → 兜底
  await s.asyncEval(`(function(){
    document.getElementById('fq').value = '食堂几点关门';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1400);
  var a4 = await askProbe();
  console.log('  [问答·编造问题] ' + JSON.stringify({ miss: a4.miss, recs: a4.recs, help: a4.help, a: a4.a }));
  if (!a4.miss || a4.recs < 2 || !a4.help) {
    failures.push({ vp: 390, route: 'ask-miss', issues: ['未正确给出兜底样式'], detail: a4 });
  }

  // ⑤ 刷新后记录保留 + 清空按钮
  await s.send('Page.reload');
  await sleep(900);
  var a5 = await askProbe();
  console.log('  [问答·刷新后] cards=' + a5.cards + ' logSize=' + a5.logSize);
  if (a5.cards < 3) failures.push({ vp: 390, route: 'ask-persist', issues: ['刷新后问答记录丢失'], detail: a5 });
  await s.asyncEval("document.getElementById('clear-ask').click();");
  await sleep(400);
  var a6 = await askProbe();
  console.log('  [问答·清空后] cards=' + a6.cards + ' logSize=' + a6.logSize);
  if (a6.logSize !== 0) failures.push({ vp: 390, route: 'ask-clear', issues: ['清空按钮无效'], detail: a6 });

  // ⑥ 单条朗读
  await s.asyncEval(`(function(){
    document.getElementById('fq').value = '卡丢了怎么办';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1400);
  var sayRes = await s.asyncEval(`(function(){
    window.__realSpeak2 = window.speechSynthesis.speak;
    window.speechSynthesis.speak = function(u){ window.__lastSay = u; };
    var b = document.querySelector('.qa-read');
    if (!b) return JSON.stringify({ noButton: true });
    b.click();
    var hi = document.querySelectorAll('.qa-a.is-reading').length;
    var txt = window.__lastSay ? window.__lastSay.text : '';
    window.speechSynthesis.speak = window.__realSpeak2;
    return JSON.stringify({ highlighted: hi, spoke: txt.slice(0, 20) });
  })()`);
  console.log('  [问答·朗读这条] ' + sayRes);
  if (JSON.parse(sayRes).highlighted < 1) {
    failures.push({ vp: 390, route: 'ask-read', issues: ['朗读这条未生效'], detail: JSON.parse(sayRes) });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");

  // ⑦ 等待状态与减少动效
  await s.send('Page.navigate', { url: BASE + '#/faq' });
  await sleep(700);
  var waitRes = await s.asyncEval(`(function(){
    document.getElementById('fq').value = '图书馆几点关门';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    var cards = document.querySelectorAll('.qa-item');
    var card = cards[0];
    var av = document.querySelector('.thinking .avatar');
    var txt = card ? card.textContent.replace(/\\s+/g, ' ').trim() : '';
    var dot = document.querySelector('.thinking-dot');
    var normal = dot ? getComputedStyle(dot).animationName : 'none';
    document.documentElement.classList.add('reduce-motion');
    var reduced = dot ? getComputedStyle(dot).animationName : 'none';
    document.documentElement.classList.remove('reduce-motion');
    return JSON.stringify({ thinking: !!dot, avatar: !!av, text: txt, normal: normal, reduced: reduced });
  })()`);
  console.log('  [问答·等待状态] ' + waitRes);
  var wr = JSON.parse(waitRes);
  if (!wr.thinking || !wr.avatar || wr.text.indexOf('正在查找') === -1 || wr.normal === 'none' || wr.reduced !== 'none') {
    failures.push({ vp: 390, route: 'ask-wait', issues: ['等待状态缺头像或减少动效处理不正确'], detail: wr });
  }
  await sleep(1200);
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");

  // ⑨ 视觉改版：语音图标钮 / 助手头像 / 问答卡区分度 / 最新在上
  var voiceProbe = async function (route) {
    await s.send('Page.navigate', { url: BASE + route });
    await sleep(600);
    return JSON.parse(await s.asyncEval(`(function(){
      var b = document.getElementById('voice-btn');
      if (!b) return JSON.stringify({ missing: true });
      var ico = b.querySelector('.voice-ico');
      var st = getComputedStyle(b), ist = ico ? getComputedStyle(ico) : null;
      var r = ico ? ico.getBoundingClientRect() : null;
      return JSON.stringify({ bg: st.backgroundColor, border: st.borderTopWidth,
        icoBg: ist ? ist.backgroundColor : null, icoColor: ist ? ist.color : null,
        w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
        radius: ist ? ist.borderRadius : null,
        label: (b.querySelector('.voice-label') || {}).textContent || null,
        aria: b.getAttribute('aria-label'), hidden: b.hidden });
    })()`));
  };
  var vHome = await voiceProbe('#/home');
  var vFaq = await voiceProbe('#/faq');
  var vTasks = await voiceProbe('#/tasks');
  console.log('  [语音钮] 首页 ' + JSON.stringify(vHome));
  console.log('  [语音钮] 问答页 ' + JSON.stringify(vFaq));
  console.log('  [语音钮] 任务页 ' + JSON.stringify(vTasks));
  [vHome, vFaq, vTasks].forEach(function (v, vi) {
    if (v.missing) { failures.push({ vp: 390, route: 'voice-btn-' + vi, issues: ['语音按钮缺失'], detail: v }); return; }
    var circleOk = v.w === 44 && v.h === 44;
    var flatOk = v.bg === 'rgba(0, 0, 0, 0)' && v.border === '0px';
    if (!circleOk || !flatOk || v.label !== '语音' || v.aria !== '语音输入') {
      failures.push({ vp: 390, route: 'voice-btn-' + vi, issues: ['语音钮不是 44px 圆形图标钮 / 有底或描边 / 缺文字或标签'], detail: v });
    }
  });

  // 录音中状态：圆底填充锈棕、图标转白、文字提示出现
  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await sleep(600);
  await s.asyncEval(`(function(){
    var b = document.getElementById('voice-btn');
    var h = document.getElementById('voice-hint');
    if (!b || !h) return JSON.stringify({ missing: true });
    h.hidden = false;
    b.setAttribute('aria-pressed', 'true');
    b.parentNode.classList.add('is-listening');
    return 1;
  })()`);
  await sleep(320);
  var recState = JSON.parse(await s.asyncEval(`(function(){
    var b = document.getElementById('voice-btn');
    var h = document.getElementById('voice-hint');
    var ico = b.querySelector('.voice-ico');
    var ist = getComputedStyle(ico);
    var hs = getComputedStyle(h);
    var ring = getComputedStyle(ico, '::after');
    return JSON.stringify({ icoBg: ist.backgroundColor, icoColor: ist.color,
      ringAnim: ring.animationName, listeningClass: b.parentNode.classList.contains('is-listening'),
      hintHidden: h.hidden, hintText: h.textContent.trim(), hintVisible: hs.display !== 'none' });
  })()`));
  console.log('  [语音钮·录音中] ' + JSON.stringify(recState));
  if (recState.missing || recState.icoBg !== 'rgb(154, 52, 18)' || recState.icoColor !== 'rgb(255, 255, 255)' || !recState.hintVisible) {
    failures.push({ vp: 390, route: 'voice-recording', issues: ['录音状态缺少填充色或文字提示'], detail: recState });
  }
  if (recState.ringAnim !== 'sonar' || !recState.listeningClass) {
    failures.push({ vp: 390, route: 'voice-rings', issues: ['聆听态缺少声波环或输入框描边'], detail: recState });
  }

  // 头像 + 名称 + 徽标：首页提问区 / 问答页
  var headProbe = async function (route) {
    await s.send('Page.navigate', { url: BASE + route });
    await sleep(600);
    return JSON.parse(await s.asyncEval(`(function(){
      var head = document.querySelector('.assistant-head');
      return JSON.stringify({ has: !!head,
        avatar: !!(head && head.querySelector('.avatar svg')),
        name: head ? (head.querySelector('.assistant-name') || {}).textContent : null,
        badge: head ? (head.querySelector('.ai-badge') || {}).textContent : null });
    })()`));
  };
  var hHome = await headProbe('#/home');
  var hFaq = await headProbe('#/faq');
  console.log('  [助手身份] 首页 ' + JSON.stringify(hHome) + ' / 问答页 ' + JSON.stringify(hFaq));
  [hHome, hFaq].forEach(function (h, hi) {
    if (!h.has || !h.avatar || h.name !== '灯塔助手' || h.badge !== 'AI 智能问答') {
      failures.push({ vp: 390, route: 'assistant-head-' + hi, issues: ['缺少头像 / 名称 / AI 徽标'], detail: h });
    }
  });

  // 问答卡：身份栏 + 气泡 + 渐变回答区；最新在上；与「大家常问」区分
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");
  await s.send('Page.navigate', { url: BASE + '#/faq' });
  await sleep(600);
  await s.asyncEval(`(function(){
    var f = document.getElementById('faq-form'), i = document.getElementById('fq');
    i.value = '校园卡在哪领';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1300);
  await s.asyncEval(`(function(){
    var f = document.getElementById('faq-form'), i = document.getElementById('fq');
    i.value = '宿舍设施坏了找谁';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1300);
  var cardProbe = JSON.parse(await s.asyncEval(`(function(){
    var items = document.querySelectorAll('.qa-item');
    var first = items[0], card = first ? first.querySelector('.qa-card') : null;
    var ans = card ? card.querySelector('.qa-a') : null;
    var ast = ans ? getComputedStyle(ans) : null;
    var faq = document.querySelector('.faq');
    return JSON.stringify({ items: items.length,
      firstQ: first ? (first.querySelector('.qa-ask') || {}).textContent : null,
      askRight: first ? Math.round(first.querySelector('.qa-ask').getBoundingClientRect().right) : 0,
      itemRight: first ? Math.round(first.getBoundingClientRect().right) : 0,
      hasIdBar: !!(card && card.querySelector('.qa-id .avatar')),
      badge: card ? (card.querySelector('.qa-id .ai-badge') || {}).textContent : null,
      grad: ast ? ast.backgroundImage.slice(0, 40) : null,
      borderLeft: ast ? ast.borderLeftWidth + ' ' + ast.borderLeftColor : null,
      faqHasIdBar: !!(faq && faq.querySelector('.qa-id')) });
  })()`));
  console.log('  [问答卡] ' + JSON.stringify(cardProbe));
  if (cardProbe.firstQ.indexOf('宿舍') === -1) {
    failures.push({ vp: 390, route: 'ask-order', issues: ['新问答未插入记录顶部'], detail: cardProbe });
  }
  if (!cardProbe.hasIdBar || cardProbe.badge !== 'AI 智能问答' || !cardProbe.grad || cardProbe.grad.indexOf('linear-gradient') === -1 || cardProbe.borderLeft.indexOf('3px') === -1) {
    failures.push({ vp: 390, route: 'ask-card-style', issues: ['问答卡缺少身份栏 / 渐变回答区 / 3px 竖条'], detail: cardProbe });
  }
  if (cardProbe.faqHasIdBar) {
    failures.push({ vp: 390, route: 'ask-card-distinct', issues: ['「大家常问」被误加身份栏'], detail: cardProbe });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");

  // ⑪ 混合问答：本地秒答 / 后端命中 / 后端不可用
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");
  await s.send('Page.navigate', { url: BASE + '#/faq' });
  await sleep(700);
  await s.asyncEval(`(function(){
    window.__calls = 0;
    window.__errs = 0;
    window.addEventListener('error', function(){ window.__errs++; });
    window.__realFetch = window.fetch;
    window.fetch = function(u, o){ window.__calls++; return window.__realFetch(u, o); };
    return 1;
  })()`);

  // ① 本地题：不应发请求、不应出现等待态
  await s.asyncEval(`(function(){
    window.__calls = 0;
    document.getElementById('fq').value = '校园卡在哪领';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(80);
  var localFast = JSON.parse(await s.asyncEval(`JSON.stringify({
    thinking: !!document.querySelector('.thinking'),
    answered: !!document.querySelector('.qa-a'),
    calls: window.__calls })`));
  console.log('  [混合·本地秒答] ' + JSON.stringify(localFast));
  if (localFast.thinking || !localFast.answered || localFast.calls !== 0) {
    failures.push({ vp: 390, route: 'hybrid-local', issues: ['本地命中仍走了后端或闪了等待态'], detail: localFast });
  }

  // ② 本地答不上：打桩后端返回 hit:true，应出现答案与来源芯片
  await s.asyncEval(`(function(){
    window.fetch = function(){
      window.__calls++;
      return new Promise(function(res){
        setTimeout(function(){
          res({ ok: true, json: function(){
            return Promise.resolve({ hit: true, answer: '图书馆一层东门有无障碍坡道，馆内有盲道和盲文检索机。', sourceTaskId: 'library' });
          } });
        }, 420);
      });
    };
    return 1;
  })()`);
  await s.asyncEval(`(function(){
    window.__calls = 0;
    document.getElementById('fq').value = '轮椅';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  var pendingSeen = JSON.parse(await s.asyncEval(`JSON.stringify({ thinking: !!document.querySelector('.thinking') })`));
  await sleep(700);
  var remote = JSON.parse(await s.asyncEval(`(function(){
    var card = document.querySelector('.qa-card');
    var src = card ? card.querySelector('.qa-source') : null;
    return JSON.stringify({ calls: window.__calls, thinking: !!document.querySelector('.thinking'),
      answer: card && card.querySelector('.qa-a') ? card.querySelector('.qa-a').textContent.trim() : '',
      src: src ? src.getAttribute('href') : null });
  })()`));
  console.log('  [混合·后端命中] 先出现等待=' + pendingSeen.thinking + ' ' + JSON.stringify(remote));
  if (!pendingSeen.thinking || remote.calls < 1 || remote.src !== '#/task/library' || remote.answer.indexOf('坡道') === -1) {
    failures.push({ vp: 390, route: 'hybrid-remote', issues: ['后端命中未正确落到答案与来源芯片'], detail: { pendingSeen: pendingSeen, remote: remote } });
  }

  // ③ 后端不可用（此处 /api/ask 未部署，真实返回 404）：应回到兜底卡且不报错
  await s.asyncEval("window.fetch = window.__realFetch;");
  await s.asyncEval(`(function(){
    document.getElementById('fq').value = '轮椅';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`);
  await sleep(1200);
  var offline = JSON.parse(await s.asyncEval(`(function(){
    var card = document.querySelector('.qa-card');
    return JSON.stringify({ thinking: !!document.querySelector('.thinking'),
      miss: !!(card && card.querySelector('.qa-miss')),
      recs: card ? card.querySelectorAll('.qa-rec').length : 0,
      help: !!(card && card.querySelector('.qa-help-link')),
      errs: window.__errs, blank: main.textContent.trim().length < 50 });
  })()`));
  console.log('  [混合·后端不可用] ' + JSON.stringify(offline));
  if (!offline.miss || offline.recs < 2 || !offline.help || offline.errs > 0 || offline.blank) {
    failures.push({ vp: 390, route: 'hybrid-offline', issues: ['后端不可用时未回到兜底卡或页面报错'], detail: offline });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.asks.v1');");

  // ⑫ 触碰语音导览
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  await s.asyncEval(`(function(){
    window.__said = [];
    try {
      window.speechSynthesis.speak = function(u){ window.__said.push(u.text); };
      window.speechSynthesis.cancel = function(){};
    } catch (e) { /* 忽略 */ }
    var b = document.getElementById('tour-btn');
    if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
    return 1;
  })()`);
  await sleep(350);
  var tourOn = JSON.parse(await s.asyncEval(`(function(){
    var b = document.getElementById('tour-btn');
    var st = JSON.parse(localStorage.getItem('qingxing.settings.v1') || '{}');
    return JSON.stringify({ pressed: b.getAttribute('aria-pressed'), on: b.classList.contains('is-on'),
      stopVisible: !document.getElementById('tour-stop-btn').hidden,
      persisted: st.tour === true, said: window.__said[window.__said.length - 1] || '' });
  })()`));
  console.log('  [导览·开启] ' + JSON.stringify(tourOn));
  if (tourOn.pressed !== 'true' || !tourOn.on || !tourOn.stopVisible || !tourOn.persisted || tourOn.said.indexOf('导览已开启') === -1) {
    failures.push({ vp: 390, route: 'tour-toggle', issues: ['导览开关状态、持久化或开启播报不正确'], detail: tourOn });
  }

  // ① 单击只朗读不跳转
  var tap1 = JSON.parse(await s.asyncEval(`(function(){
    var card = document.querySelector('.home-entry.is-primary');
    window.__said = [];
    card.setAttribute('data-probe', '1');
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    var cap = document.getElementById('tour-caption');
    return JSON.stringify({ hash: location.hash, said: window.__said[window.__said.length - 1] || '',
      caption: cap.hidden ? '' : cap.textContent,
      highlight: !!document.querySelector('.is-tour-reading'),
      hasCaptionClass: document.body.classList.contains('has-caption') });
  })()`));
  console.log('  [导览·单击] ' + JSON.stringify(tap1));
  if (tap1.hash !== '#/home' || !tap1.said || tap1.caption !== tap1.said || !tap1.highlight) {
    failures.push({ vp: 390, route: 'tour-single-tap', issues: ['单击即跳转或未朗读/未高亮/字幕不一致'], detail: tap1 });
  }

  // ② 1.5 秒内再点同一元素才执行
  await sleep(200);
  var tap2 = JSON.parse(await s.asyncEval(`(function(){
    var card = document.querySelector('[data-probe="1"]');
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    return JSON.stringify({ hash: location.hash });
  })()`));
  console.log('  [导览·双击] ' + JSON.stringify(tap2));
  if (tap2.hash !== '#/tasks') {
    failures.push({ vp: 390, route: 'tour-double-tap', issues: ['连点两下没有执行跳转'], detail: tap2 });
  }

  // ③ 连续触碰三张卡只念最后一张；拖动不触发
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  var multi = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    var cards = document.querySelectorAll('.home-entry');
    [cards[0], cards[1], cards[2]].forEach(function (c) {
      window.__tourArmedReset = true;
      c.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    });
    var lastSpeak = cards[2].getAttribute('data-speak');
    return JSON.stringify({ saidCount: window.__said.length,
      last: window.__said[window.__said.length - 1] || '',
      expect: lastSpeak,
      caption: document.getElementById('tour-caption').textContent });
  })()`));
  console.log('  [导览·连触三张] ' + JSON.stringify({ n: multi.saidCount, same: multi.last === multi.expect }));
  if (multi.saidCount !== 3 || multi.last !== multi.expect || multi.caption !== multi.expect) {
    failures.push({ vp: 390, route: 'tour-multi-tap', issues: ['连续触碰未做到只念最后一张'], detail: { n: multi.saidCount, ok: multi.last === multi.expect } });
  }

  var drag = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    var card = document.querySelectorAll('.home-entry')[0];
    try {
      var t1 = new Touch({ identifier: 1, target: card, clientX: 100, clientY: 300 });
      var t2 = new Touch({ identifier: 1, target: card, clientX: 100, clientY: 360 });
      document.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], changedTouches: [t1], bubbles: true }));
      document.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], changedTouches: [t2], bubbles: true }));
    } catch (e) { return JSON.stringify({ unsupported: true }); }
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    return JSON.stringify({ said: window.__said.length, hash: location.hash });
  })()`));
  console.log('  [导览·拖动] ' + JSON.stringify(drag));
  if (!drag.unsupported && (drag.said !== 0 || drag.hash !== '#/home')) {
    failures.push({ vp: 390, route: 'tour-drag', issues: ['拖动后被当成点按触发了朗读或跳转'], detail: drag });
  }

  // 新页面概览
  var overview = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    location.hash = '#/tasks';
    return JSON.stringify({ ok: true });
  })()`));
  await sleep(500);
  var ov = JSON.parse(await s.asyncEval(`JSON.stringify({ said: window.__said[window.__said.length - 1] || '' })`));
  console.log('  [导览·页面概览] ' + JSON.stringify(ov));
  if (ov.said.indexOf('个可点项目') === -1) {
    failures.push({ vp: 390, route: 'tour-overview', issues: ['进入新页面没有播报页面概览'], detail: ov });
  }

  // 关闭导览并确认持久化复位
  await s.asyncEval("document.getElementById('tour-btn').click();");
  await sleep(300);
  var off = JSON.parse(await s.asyncEval(`(function(){
    var st = JSON.parse(localStorage.getItem('qingxing.settings.v1') || '{}');
    return JSON.stringify({ pressed: document.getElementById('tour-btn').getAttribute('aria-pressed'),
      persisted: st.tour === false,
      said: window.__said[window.__said.length - 1] || '',
      stopVisible: !document.getElementById('tour-stop-btn').hidden });
  })()`));
  console.log('  [导览·关闭] ' + JSON.stringify(off));
  if (off.pressed !== 'false' || !off.persisted || off.said.indexOf('导览已关闭') === -1 || off.stopVisible) {
    failures.push({ vp: 390, route: 'tour-off', issues: ['关闭导览未生效或未播报'], detail: off });
  }

  // 细节：任务卡导览词、字幕条不挡内容、按压与减少动效规则
  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await sleep(600);
  var detail = JSON.parse(await s.asyncEval(`(function(){
    var card = document.querySelector('a[href="#/task/campus-card"]');
    var speak = card ? card.getAttribute('data-speak') : '';
    var rule = '';
    for (var i = 0; i < document.styleSheets.length; i++) {
      var rs = [];
      try { rs = document.styleSheets[i].cssRules; } catch (e) { rs = []; }
      for (var j = 0; j < rs.length; j++) {
        if (rs[j].selectorText && rs[j].selectorText.indexOf('.voice-btn:active') === 0) rule = rs[j].cssText;
      }
    }
    var dot = document.querySelector('.thinking-dot');
    document.documentElement.classList.add('reduce-motion');
    var wrap = document.getElementById('voice-btn');
    wrap.setAttribute('aria-pressed', 'true');
    var ringReduced = getComputedStyle(wrap.querySelector('.voice-ico'), '::after').animationName;
    var transReduced = getComputedStyle(wrap).transitionDuration;
    document.documentElement.classList.remove('reduce-motion');
    return JSON.stringify({ speak: speak, activeRule: rule, ringReduced: ringReduced, transReduced: transReduced });
  })()`));
  console.log('  [导览·校园卡导览词] ' + JSON.stringify({ speak: detail.speak }));
  if (detail.speak.indexOf('校园卡领取') === -1 || detail.speak.indexOf('步') === -1 || detail.speak.indexOf('连点两下') === -1) {
    failures.push({ vp: 390, route: 'tour-speak-text', issues: ['任务卡导览词不符合三段式或缺失'], detail: detail });
  }
  if (detail.activeRule.indexOf('scale(0.92)') === -1) {
    failures.push({ vp: 390, route: 'voice-press', issues: ['缺少按压缩放反馈'], detail: detail });
  }
  if (detail.ringReduced !== 'none') {
    failures.push({ vp: 390, route: 'voice-reduce', issues: ['减少动效下声波环仍未关闭'], detail: detail });
  }

  // 字幕条出现时底部留出内边距
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  var captionPad = JSON.parse(await s.asyncEval(`(function(){
    var b = document.getElementById('tour-btn');
    if (b.getAttribute('aria-pressed') !== 'true') b.click();
    var card = document.querySelector('.home-entry');
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    var cap = document.getElementById('tour-caption');
    var mt = document.querySelector('main');
    return JSON.stringify({ captionH: Math.round(cap.getBoundingClientRect().height),
      mainPadBottom: Math.round(parseFloat(getComputedStyle(mt).paddingBottom)),
      visible: !cap.hidden,
      sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      headerOverflow: (function(){
        var hd = document.querySelector('.site-header');
        return hd ? hd.scrollWidth - hd.clientWidth : 0;
      })(),
      headerH: Math.round(document.querySelector('.site-header').getBoundingClientRect().height) });
  })()`));
  console.log('  [导览·字幕条] ' + JSON.stringify(captionPad));
  if (!captionPad.visible || captionPad.captionH < 56 || captionPad.mainPadBottom < 56) {
    failures.push({ vp: 390, route: 'tour-caption-pad', issues: ['字幕条高度不足或未给底部留白'], detail: captionPad });
  }
  if (captionPad.sw > captionPad.iw + 1 || captionPad.headerOverflow > 1) {
    failures.push({ vp: 390, route: 'tour-390', issues: ['导览开启后 390px 顶栏或页面横向溢出'], detail: captionPad });
  }
  await s.asyncEval("document.getElementById('tour-btn').click();");

  // ⑬ 手势导航：左右滑 / 上下滚 / 快速档 / 字幕条开关
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  await s.asyncEval(`(function(){
    window.__said = [];
    window.__swipe = function (el, x1, x2, y) {
      var t1 = new Touch({ identifier: 1, target: el, clientX: x1, clientY: y });
      var t2 = new Touch({ identifier: 1, target: el, clientX: x2, clientY: y });
      document.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], changedTouches: [t1], bubbles: true }));
      document.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], changedTouches: [t2], bubbles: true }));
      document.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t2], bubbles: true }));
    };
    var b = document.getElementById('tour-btn');
    if (b.getAttribute('aria-pressed') !== 'true') b.click();
    return 1;
  })()`);
  await sleep(300);

  var swipeFwd = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    var items = document.querySelectorAll('main [data-speak]');
    var expect = [];
    for (var i = 0; i < 3; i++) {
      expect.push(items[i].getAttribute('data-speak'));
      window.__swipe(items[0], 40, 220, 400);
    }
    var hi = document.querySelector('.is-tour-reading');
    return JSON.stringify({ said: window.__said.slice(-3), expect: expect,
      hiMatch: !!hi && hi.getAttribute('data-speak') === expect[2],
      caption: document.getElementById('tour-caption').textContent });
  })()`));
  console.log('  [手势·右滑三次] ' + JSON.stringify({ ok: JSON.stringify(swipeFwd.said) === JSON.stringify(swipeFwd.expect), hi: swipeFwd.hiMatch }));
  if (JSON.stringify(swipeFwd.said) !== JSON.stringify(swipeFwd.expect) || !swipeFwd.hiMatch) {
    failures.push({ vp: 390, route: 'gesture-forward', issues: ['右滑未按 DOM 顺序逐个朗读或高亮不同步'], detail: { ok: JSON.stringify(swipeFwd.said) === JSON.stringify(swipeFwd.expect), hi: swipeFwd.hiMatch } });
  }

  var swipeBack = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    var items = document.querySelectorAll('main [data-speak]');
    window.__swipe(items[0], 220, 40, 400);
    return JSON.stringify({ last: window.__said[window.__said.length - 1] || '', expect: items[1].getAttribute('data-speak') });
  })()`));
  console.log('  [手势·左滑] ' + JSON.stringify({ same: swipeBack.last === swipeBack.expect }));
  if (swipeBack.last !== swipeBack.expect) {
    failures.push({ vp: 390, route: 'gesture-back', issues: ['左滑未回到上一个元素'], detail: swipeBack });
  }

  var swipeTo = JSON.parse(await s.asyncEval(`(function(){
    var target = document.querySelector('.home-entry.is-primary');
    var before = document.getElementById('tour-btn').getAttribute('aria-pressed');
    var items = Array.prototype.slice.call(document.querySelectorAll('main [data-speak]'));
    var idx = items.indexOf(target);
    for (var i = 0; i < 30; i++) {
      if (document.querySelector('.is-tour-reading') === target) break;
      window.__swipe(items[0], 40, 220, 400);
    }
    var hi = document.querySelector('.is-tour-reading');
    return JSON.stringify({ onTarget: hi === target, idx: idx, before: before,
      at: hi ? (hi.getAttribute('data-speak') || '').slice(0, 8) : 'none' });
  })()`));
  await sleep(700);
  var swipeOpen = JSON.parse(await s.asyncEval(`(function(){
    var target = document.querySelector('.home-entry.is-primary');
    var ev = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    var allowed = target.dispatchEvent(ev);
    return JSON.stringify({ hash: location.hash, allowed: allowed, onTarget: true });
  })()`));
  console.log('  [手势·滑到后单击] ' + JSON.stringify({ onTarget: swipeTo.onTarget, idx: swipeTo.idx, seq: swipeTo.seq, hash: swipeOpen.hash }));
  if (!swipeTo.onTarget || swipeOpen.hash !== '#/tasks') {
    failures.push({ vp: 390, route: 'gesture-open', issues: ['滑到某张卡后单击未执行'], detail: { swipeTo: swipeTo, open: swipeOpen } });
  }
  var gestureOpenDone = true;

  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  var vScroll = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    var el = document.querySelectorAll('main [data-speak]')[0];
    window.__swipe(el, 200, 205, 300);
    var dy = document.querySelectorAll('main [data-speak]')[0];
    var t1 = new Touch({ identifier: 2, target: el, clientX: 200, clientY: 200 });
    var t2 = new Touch({ identifier: 2, target: el, clientX: 206, clientY: 320 });
    document.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], changedTouches: [t1], bubbles: true }));
    document.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], changedTouches: [t2], bubbles: true }));
    document.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t2], bubbles: true }));
    return JSON.stringify({ said: window.__said.length });
  })()`));
  console.log('  [手势·上下滚] ' + JSON.stringify(vScroll));
  if (vScroll.said !== 0) {
    failures.push({ vp: 390, route: 'gesture-scroll', issues: ['上下滚动被误判为左右滑'], detail: vScroll });
  }

  // 快速档：单击即朗读并执行
  await s.send('Page.navigate', { url: BASE + '#/settings' });
  await sleep(600);
  await s.asyncEval(`(function(){
    var r = document.querySelector('input[name="tourMode"][value="fast"]');
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    return 1;
  })()`);
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  var fastMode = JSON.parse(await s.asyncEval(`(function(){
    window.__said = [];
    var card = document.querySelector('.home-entry.is-primary');
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    return JSON.stringify({ hash: location.hash, said: window.__said[window.__said.length - 1] || '' });
  })()`));
  console.log('  [手势·快速档] ' + JSON.stringify({ hash: fastMode.hash, spoke: !!fastMode.said }));
  if (fastMode.hash !== '#/tasks' || !fastMode.said) {
    failures.push({ vp: 390, route: 'fast-mode', issues: ['快速档单击未同时朗读并执行'], detail: fastMode });
  }

  // 字幕条开关
  await s.send('Page.navigate', { url: BASE + '#/settings' });
  await sleep(600);
  await s.asyncEval(`(function(){
    var r = document.querySelector('input[name="caption"][value="false"]');
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    return 1;
  })()`);
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  var capOff = JSON.parse(await s.asyncEval(`(function(){
    var b = document.getElementById('tour-btn');
    if (b.getAttribute('aria-pressed') !== 'true') b.click();
    var el = document.querySelectorAll('main [data-speak]')[0];
    window.__swipe(el, 40, 220, 400);
    var c = document.getElementById('tour-caption');
    return JSON.stringify({ hidden: c.hidden, hasClass: document.body.classList.contains('has-caption') });
  })()`));
  console.log('  [手势·字幕关] ' + JSON.stringify(capOff));
  if (!capOff.hidden || capOff.hasClass) {
    failures.push({ vp: 390, route: 'caption-off', issues: ['关闭字幕条后仍在显示'], detail: capOff });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.settings.v1');");
  await s.send('Page.reload');
  await sleep(600);

  // ⑭ 定位调整与视障友好模式
  await s.asyncEval("localStorage.clear();");
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var pos = JSON.parse(await s.asyncEval(`(function(){
    return JSON.stringify({
      lead: (document.querySelector('main .lead') || {}).textContent || '',
      note: (document.querySelector('.positioning-note') || {}).textContent || '',
      intro: (document.querySelector('.assistant-sub') || {}).textContent || '',
      onboarding: /需求类型|选择你的|听障|肢体障碍/.test(document.body.textContent),
      audienceInputs: document.querySelectorAll('input[name="audience"],input[name="need"]').length
    });
  })()`));
  console.log('  [定位·首页文案] ' + JSON.stringify({ lead: pos.lead.slice(0, 14), note: !!pos.note, intro: pos.intro.slice(0, 10), onboarding: pos.onboarding }));
  if (pos.lead.indexOf('入学第一个月') === -1 || pos.note.indexOf('从视障新生的真实困境出发') === -1 ||
      pos.intro.indexOf('语音导览时') === -1 || pos.onboarding || pos.audienceInputs !== 0) {
    failures.push({ vp: 390, route: 'positioning', issues: ['首页文案未更新或仍出现人群选择步骤'], detail: pos });
  }

  await s.send('Page.navigate', { url: BASE + '#/settings' });
  await sleep(600);
  var a11yOn = JSON.parse(await s.asyncEval(`(function(){
    var r = document.querySelector('input[name="a11y"][value="true"]');
    if (!r) return JSON.stringify({ missing: true });
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
    var st = JSON.parse(localStorage.getItem('qingxing.settings.v1') || '{}');
    var btn = document.getElementById('voice-btn');
    return JSON.stringify({
      attr: document.documentElement.getAttribute('data-a11y'),
      tour: document.getElementById('tour-btn').getAttribute('aria-pressed'),
      caption: st.caption, fontScale: st.fontScale, lineHeight: st.lineHeight,
      rootFont: getComputedStyle(document.documentElement).fontSize,
      note: !!document.querySelector('.section-hint')
    });
  })()`));
  console.log('  [视障友好模式·开启] ' + JSON.stringify(a11yOn));
  if (a11yOn.missing || a11yOn.attr !== 'true' || a11yOn.tour !== 'true' || a11yOn.caption !== true ||
      a11yOn.fontScale !== 1.15 || a11yOn.lineHeight !== 'loose' || a11yOn.rootFont !== '18.4px') {
    failures.push({ vp: 390, route: 'a11y-on', issues: ['开启后四项未同时生效'], detail: a11yOn });
  }

  var a11yOff = JSON.parse(await s.asyncEval(`(function(){
    var r = document.querySelector('input[name="a11y"][value="false"]');
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
    var st = JSON.parse(localStorage.getItem('qingxing.settings.v1') || '{}');
    return JSON.stringify({
      attr: document.documentElement.getAttribute('data-a11y'),
      tour: document.getElementById('tour-btn').getAttribute('aria-pressed'),
      caption: st.caption, fontScale: st.fontScale, lineHeight: st.lineHeight,
      rootFont: getComputedStyle(document.documentElement).fontSize
    });
  })()`));
  console.log('  [视障友好模式·关闭] ' + JSON.stringify(a11yOff));
  if (a11yOff.attr !== 'false' || a11yOff.tour !== 'false' || a11yOff.caption !== true ||
      a11yOff.fontScale !== 1 || a11yOff.lineHeight !== 'standard') {
    failures.push({ vp: 390, route: 'a11y-off', issues: ['关闭后未恢复开启前的设置'], detail: a11yOff });
  }

  // 老用户迁移：登记过视障、没有 a11y 字段
  await s.asyncEval("localStorage.setItem('qingxing.settings.v1', JSON.stringify({ audience: '视障' }));");
  await s.send('Page.reload');
  await sleep(800);
  var migrated = JSON.parse(await s.asyncEval(`(function(){
    var st = JSON.parse(localStorage.getItem('qingxing.settings.v1') || '{}');
    return JSON.stringify({ a11y: st.a11y, attr: document.documentElement.getAttribute('data-a11y'),
      tour: document.getElementById('tour-btn').getAttribute('aria-pressed') });
  })()`));
  console.log('  [视障友好模式·老用户迁移] ' + JSON.stringify(migrated));
  if (migrated.a11y !== true || migrated.attr !== 'true') {
    failures.push({ vp: 390, route: 'a11y-migrate', issues: ['老用户视障数据未迁移为开启状态'], detail: migrated });
  }
  await s.asyncEval("localStorage.clear();");
  await s.send('Page.reload');
  await sleep(700);

  // ⑮ 多宽度布局：768 / 1024 / 1440
  for (const w of [768, 1024, 1440]) {
    await s.send('Emulation.setDeviceMetricsOverride', {
      width: w, height: 900, deviceScaleFactor: 1, mobile: w < 820
    });
    await s.send('Page.navigate', { url: BASE + '#/home' });
    await sleep(700);
    const layout = JSON.parse(await s.asyncEval(`(function(){
      var grid = document.querySelector('.home-grid');
      var side = document.querySelector('.home-side');
      var top = document.querySelector('.top-nav');
      var bot = document.querySelector('.bottom-nav');
      var pos = document.querySelector('.slot-primary');
      return JSON.stringify({
        sw: document.documentElement.scrollWidth, iw: window.innerWidth,
        cols: getComputedStyle(grid).gridTemplateColumns,
        sideSticky: getComputedStyle(side).position,
        topNav: getComputedStyle(top).display,
        bottomNav: getComputedStyle(bot).display,
        primaryX: Math.round(pos.getBoundingClientRect().left),
        progressX: Math.round(document.querySelector('.slot-progress').getBoundingClientRect().left)
      });
    })()`));
    console.log('  [布局 ' + w + '] ' + JSON.stringify({ sw: layout.sw, cols: layout.cols.slice(0, 24), sticky: layout.sideSticky, top: layout.topNav, bottom: layout.bottomNav }));
    if (layout.sw > layout.iw + 1) {
      failures.push({ vp: w, route: 'layout-overflow', issues: ['出现横向溢出'], detail: layout });
    }
    if (w >= 820) {
      if (layout.cols.split(' ').length < 2 || layout.sideSticky !== 'sticky' || layout.topNav === 'none' || layout.bottomNav !== 'none') {
        failures.push({ vp: w, route: 'layout-desktop', issues: ['桌面双栏/吸顶/主导航未生效'], detail: layout });
      }
    } else if (layout.topNav !== 'none' || layout.bottomNav === 'none') {
      failures.push({ vp: w, route: 'layout-mobile', issues: ['移动端底部导航未生效或桌面导航未隐藏'], detail: layout });
    }
  }
  await s.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  // ⑯ P1：卡片规范、进度/下一件事、助手状态、焦点管理
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var p1 = JSON.parse(await s.asyncEval(`(function(){
    var cards = Array.prototype.slice.call(document.querySelectorAll('main .card'));
    var bad = cards.filter(function (c) { return !/card--(action|info|nav|ai)/.test(c.className); }).length;
    var primary = document.querySelector('.home-entry.is-primary');
    return JSON.stringify({
      total: cards.length, bad: bad,
      actionPrimary: primary ? primary.classList.contains('card--action') : false,
      navChevrons: document.querySelectorAll('.card--nav .task-chevron, .card--action .task-chevron').length,
      infoChevron: document.querySelectorAll('.card--info .task-chevron').length,
      bar: !!document.querySelector('.progress-card progress'),
      pct: (document.querySelector('.progress-pct') || {}).textContent || '',
      stateChip: !!document.querySelector('.progress-card .meta-chip'),
      nextChips: document.querySelectorAll('.next-card .meta-chip').length,
      nextBtn: !!document.querySelector('.next-card-btn'),
      live: (document.getElementById('ask-live') || {}).getAttribute ? document.getElementById('ask-live').getAttribute('aria-live') : null
    });
  })()`));
  console.log('  [P1·卡片与进度] ' + JSON.stringify(p1));
  if (p1.total < 6 || p1.bad !== 0 || !p1.actionPrimary || p1.infoChevron !== 0 ||
      !p1.bar || !p1.pct || !p1.stateChip || p1.nextChips !== 2 || !p1.nextBtn) {
    failures.push({ vp: 390, route: 'p1-cards', issues: ['卡片规范或进度/下一件事信息不完整'], detail: p1 });
  }

  // 页面切换后焦点落在 h1
  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await sleep(700);
  var focusAfter = JSON.parse(await s.asyncEval(`JSON.stringify({ tag: document.activeElement.tagName, text: (document.activeElement.textContent || '').slice(0, 12) })`));
  console.log('  [P1·切页焦点] ' + JSON.stringify(focusAfter));
  if (focusAfter.tag !== 'H1') {
    failures.push({ vp: 390, route: 'focus-route', issues: ['页面切换后焦点未移到标题'], detail: focusAfter });
  }

  // 抽屉：Esc 关闭、焦点返回、Tab 锁定
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(600);
  var drawer = JSON.parse(await s.asyncEval(`(function(){
    var btn = document.getElementById('menu-btn');
    btn.click();
    var inside = document.getElementById('sidebar').contains(document.activeElement);
    var f = document.getElementById('sidebar').querySelectorAll('a[href], button:not([disabled])');
    f[f.length - 1].focus();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    var trapped = document.activeElement === f[0];
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return JSON.stringify({ inside: inside, trapped: trapped,
      closed: !document.getElementById('sidebar').classList.contains('open'),
      back: document.activeElement === btn, count: f.length });
  })()`));
  console.log('  [P1·抽屉焦点] ' + JSON.stringify(drawer));
  if (!drawer.inside || !drawer.trapped || !drawer.closed || !drawer.back) {
    failures.push({ vp: 390, route: 'drawer-focus', issues: ['抽屉焦点锁定/Esc/焦点返回不完整'], detail: drawer });
  }

  // 离线 / 网络异常状态
  await s.send('Page.navigate', { url: BASE + '#/faq' });
  await sleep(700);
  var offlineState = JSON.parse(await s.asyncEval(`(function(){
    window.fetch = function(){ return Promise.reject(new Error('offline')); };
    document.getElementById('fq').value = '轮椅';
    document.getElementById('faq-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return 1;
  })()`));
  await sleep(900);
  var offState = JSON.parse(await s.asyncEval(`(function(){
    var c = document.querySelector('.qa-card');
    return JSON.stringify({ warn: !!(c && c.querySelector('.qa-state--warn')),
      miss: !!(c && c.querySelector('.qa-miss')),
      recs: c ? c.querySelectorAll('.qa-rec').length : 0 });
  })()`));
  console.log('  [P1·离线状态] ' + JSON.stringify(offState));
  if (!offState.warn || !offState.miss || offState.recs < 2) {
    failures.push({ vp: 390, route: 'offline-state', issues: ['离线状态未提示或兜底缺失'], detail: offState });
  }
  await s.send('Page.reload');
  await sleep(600);

  // ⑰ P2：移动端助手浮层、底部导航、320px 截断
  await s.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var sheet = JSON.parse(await s.asyncEval(`(function(){
    var fab = document.getElementById('ask-fab');
    var sh = document.getElementById('ask-sheet');
    var before = { fabVisible: getComputedStyle(fab).display !== 'none',
      sheetHidden: getComputedStyle(sh).visibility === 'hidden' };
    fab.click();
    var opened = { open: sh.classList.contains('open'), expanded: fab.getAttribute('aria-expanded'),
      focus: document.activeElement.id };
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    var closed = { open: sh.classList.contains('open'), back: document.activeElement.id === 'ask-fab' };
    return JSON.stringify({ before: before, opened: opened, closed: closed });
  })()`));
  console.log('  [P2·助手浮层] ' + JSON.stringify(sheet));
  if (!sheet.before.fabVisible || !sheet.before.sheetHidden || !sheet.opened.open ||
      sheet.opened.expanded !== 'true' || sheet.opened.focus !== 'hq' || sheet.closed.open || !sheet.closed.back) {
    failures.push({ vp: 390, route: 'p2-sheet', issues: ['移动端助手浮层开关/焦点/Esc 不完整'], detail: sheet });
  }

  // 悬浮按钮避让主按钮：把主按钮滚到与悬浮按钮同一水平线
  await s.asyncEval(`(function(){
    var fab = document.getElementById('ask-fab');
    var btn = document.querySelector('.next-card-btn');
    if (!btn) return 1;
    var fr = fab.getBoundingClientRect();
    var br = btn.getBoundingClientRect();
    window.scrollBy(0, (br.top + br.height / 2) - (fr.top + fr.height / 2));
    return 1;
  })()`);
  await sleep(500);
  var avoid = JSON.parse(await s.asyncEval(`(function(){
    var fab = document.getElementById('ask-fab');
    var btn = document.querySelector('.next-card-btn');
    if (!btn) return JSON.stringify({ missing: true });
    var fr = fab.getBoundingClientRect();
    var br = btn.getBoundingClientRect();
    var hit = !(fr.right < br.left || fr.left > br.right || fr.bottom < br.top || fr.top > br.bottom);
    return JSON.stringify({ overlap: hit, hidden: fab.classList.contains('is-hidden') });
  })()`));
  console.log('  [P2·悬浮避让] ' + JSON.stringify(avoid));
  if (avoid.missing || (avoid.overlap && !avoid.hidden)) {
    failures.push({ vp: 390, route: 'p2-fab-avoid', issues: ['悬浮按钮遮挡主按钮时未隐藏'], detail: avoid });
  }

  // 底部导航选中态与跳转
  await s.send('Page.navigate', { url: BASE + '#/tasks' });
  await sleep(700);
  var navState = JSON.parse(await s.asyncEval(`(function(){
    var a = document.querySelector('.bottom-nav a[data-nav="tasks"]');
    var active = a.getAttribute('aria-current');
    document.querySelector('.bottom-nav a[data-nav="faq"]').click();
    return JSON.stringify({ active: active, hash: location.hash });
  })()`));
  await sleep(500);
  var navAfter = String(await s.asyncEval(`document.querySelector('.bottom-nav a[data-nav="faq"]').getAttribute('aria-current')`)).trim();
  console.log('  [P2·底部导航] ' + JSON.stringify({ active: navState.active, hash: navState.hash, faqActive: navAfter }));
  if (navState.active !== 'page' || navState.hash.indexOf('#/faq') !== 0 || navAfter !== 'page') {
    failures.push({ vp: 390, route: 'p2-bottom-nav', issues: ['底部导航选中态或跳转不正确'], detail: { navState: navState, after: navAfter } });
  }

  // 320px：文字截断
  await s.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: true });
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var clip = JSON.parse(await s.asyncEval(`(function(){
    var els = Array.prototype.slice.call(document.querySelectorAll('.card, .task-card, .bottom-nav a, .meta-chip, .home-entry-title'));
    var bad = [];
    els.forEach(function (el) {
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') bad.push(el.className);
    });
    return JSON.stringify({ count: els.length, bad: bad.slice(0, 4), sw: document.documentElement.scrollWidth, iw: window.innerWidth });
  })()`));
  console.log('  [P2·320px] ' + JSON.stringify(clip));
  if (clip.bad.length || clip.sw > clip.iw + 1) {
    failures.push({ vp: 320, route: 'p2-clip', issues: ['320px 下出现截断或横向溢出'], detail: clip });
  }
  await s.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  // ⑧ 英文模式：新增文案有译文、无未翻译残留
  await s.asyncEval("localStorage.setItem('qingxing.settings.v1', JSON.stringify({fontScale:1,contrast:'standard',motion:'system',lang:'en',lineHeight:'standard',themeMode:'light',lightBase:'cream',darkBase:'black'}))");
  await s.send('Page.reload');
  await sleep(800);
  await s.send('Page.navigate', { url: BASE + '#/home' });
  await sleep(700);
  var enHome = await s.asyncEval(`(function(){
    var t = document.querySelector('#ask-name .assistant-name');
    var b = document.querySelector('#home-ask-form button[type=submit]');
    var c = document.querySelectorAll('.ask-chip');
    return JSON.stringify({ title: t ? t.textContent : null, btn: b ? b.textContent : null,
      chips: c.length ? c[0].textContent : null });
  })()`);
  console.log('  [英文·首页提问区] ' + enHome);
  await s.send('Page.navigate', { url: BASE + '#/faq' });
  await sleep(700);
  var enFaq = await s.asyncEval(`(function(){
    var t = document.querySelector('h1');
    var heads = document.querySelectorAll('.home-nav-label');
    var clr = document.getElementById('clear-ask');
    var body = document.querySelector('main').textContent;
    return JSON.stringify({ h1: t ? t.textContent : null,
      lastHeading: heads.length ? heads[heads.length - 1].textContent : null,
      clear: clr ? clr.textContent : null,
      empty: (document.querySelector('.ask-empty') || {}).textContent || null,
      bad: body.indexOf('undefined') !== -1 || body.indexOf('[object') !== -1,
      around: body.indexOf('undefined') === -1 ? '' : body.slice(Math.max(0, body.indexOf('undefined') - 30), body.indexOf('undefined') + 30) });
  })()`);
  console.log('  [英文·问答页] ' + enFaq);
  var ef = JSON.parse(enFaq), eh = JSON.parse(enHome);
  if (eh.title !== 'Lighthouse Assistant' || eh.btn !== 'Ask Lighthouse' || ef.lastHeading !== 'Frequently asked' || ef.clear !== 'Clear Q&A history' || ef.bad) {
    failures.push({ vp: 390, route: 'ask-en', issues: ['英文模式下新增文案缺失或残留'], detail: [eh, ef] });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.settings.v1');");

  // ⑩ 大字号 + 高对比 + 减少动效：新元素不溢出、不裁切
  await s.asyncEval("localStorage.setItem('qingxing.asks.v1', JSON.stringify([{q:'校园卡丢了怎么办',answer:'带身份证到校园卡服务窗口现场制卡，领卡后先在自助机改密码。',taskId:'campus-card',hit:true},{q:'食堂几点关门',answer:'',taskId:'',hit:false}]))");
  await s.asyncEval("localStorage.setItem('qingxing.settings.v1', JSON.stringify({fontScale:1.3,contrast:'high',motion:'reduce',lang:'zh',lineHeight:'loose',themeMode:'light',lightBase:'cream',darkBase:'black'}))");
  await s.send('Page.reload');
  await sleep(900);
  await s.send('Page.navigate', { url: BASE + '#/faq' });
  await sleep(800);
  var bigProbe = JSON.parse(await s.asyncEval(`(function(){
    var sub = document.querySelector('.assistant-head');
    var badge = document.querySelector('.ai-badge');
    var ask = document.querySelector('.qa-ask');
    var id = document.querySelector('.qa-id');
    var vh = document.getElementById('voice-btn');
    var out = { sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      headOverflow: sub ? sub.scrollWidth - sub.clientWidth : 0,
      badgeOverflow: badge ? badge.scrollWidth - badge.clientWidth : 0,
      askOverflow: ask ? ask.scrollWidth - ask.clientWidth : 0,
      idOverflow: id ? id.scrollWidth - id.clientWidth : 0,
      voiceW: vh ? Math.round(vh.getBoundingClientRect().width) : 0,
      inputPad: (function(){
        var inp = document.getElementById('fq');
        return inp ? Math.round(parseFloat(getComputedStyle(inp).paddingRight)) : 0;
      })() };
    var dot = document.querySelector('.thinking-dot');
    out.dotAnim = dot ? getComputedStyle(dot).animationName : 'none';
    return JSON.stringify(out);
  })()`));
  console.log('  [大字号+高对比] ' + JSON.stringify(bigProbe));
  if (bigProbe.sw > bigProbe.iw + 1 || bigProbe.headOverflow > 1 || bigProbe.badgeOverflow > 1 || bigProbe.askOverflow > 1 || bigProbe.idOverflow > 1) {
    failures.push({ vp: 390, route: 'big-high', issues: ['大字号或高对比下新元素溢出'], detail: bigProbe });
  }
  if (bigProbe.inputPad < bigProbe.voiceW + 12) {
    failures.push({ vp: 390, route: 'input-pad', issues: ['输入框右侧留白小于语音钮宽度，文字会被压住'], detail: bigProbe });
  }
  await s.asyncEval("localStorage.removeItem('qingxing.settings.v1'); localStorage.removeItem('qingxing.asks.v1');");

  if (failures.length) {
    console.log('\n--- 失败详情 ---');    failures.forEach(function (f) {
      console.log('\n  ' + f.vp + 'px ' + f.route + ':');
      if (f.detail.overflowEls && f.detail.overflowEls.length) console.log('    越界: ' + f.detail.overflowEls.join(', '));
      if (f.detail.clipped && f.detail.clipped.length) console.log('    裁切: ' + f.detail.clipped.join(', '));
      if (f.detail.small && f.detail.small.length) console.log('    小触控: ' + f.detail.small.join('\n             '));
      if (f.detail.errors && f.detail.errors.length) console.log('    报错: ' + f.detail.errors.join(' | '));
      if (f.detail.contrast && f.detail.contrast.length) console.log('    低对比: ' + f.detail.contrast.join('\n            '));
    });
  }

  console.log('\n共 ' + results.length + ' 项检查，失败 ' + failures.length + ' 项。\n');

  await cleanup();
  process.exit(failures.length ? 1 : 0);
}

/* 关闭 Chrome / 服务器并清理临时用户目录 */
function cleanup() {
  return new Promise(function (resolve) {
    try { ws.close(); } catch (e) {}
    try { chromeProc.kill(); } catch (e) {}
    try { server.kill(); } catch (e) {}
    // 等 Chrome 进程退出、文件句柄释放后再删临时目录，否则 Windows 上会删不掉
    setTimeout(function () {
      for (var i = 0; i < 5; i++) {
        try {
          fs.rmSync(userDir, { recursive: true, force: true });
          if (!fs.existsSync(userDir)) break;
        } catch (e) {}
        var wait = Date.now();
        while (Date.now() - wait < 400) { /* 短暂等待句柄释放 */ }
      }
      resolve();
    }, 600);
  });
}

main().catch(function (e) {
  console.error('[FATAL] ' + (e && e.stack ? e.stack : e));
  process.exit(2);
});
