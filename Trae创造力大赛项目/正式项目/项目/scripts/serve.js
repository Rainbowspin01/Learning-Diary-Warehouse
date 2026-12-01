/**
 * 灯塔 Lighthouse · 本地静态预览服务器
 *
 * 零依赖：仅使用 Node 内置模块（http / fs / path / url）。
 * 用途：在浏览器中打开原型，检查各路由、主题与无障碍表现。
 *
 * 用法：node scripts/serve.js [端口]
 * 默认端口 4173。
 */

'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');

var ROOT = path.resolve(__dirname, '..');
var PORT = parseInt(process.argv[2], 10) || 4173;

var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

var server = http.createServer(function (req, res) {
  var pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);

  if (pathname === '/' || pathname === '/index.html') pathname = '/Open/index.html';

  // 阻断路径穿越
  var target = path.normalize(path.join(ROOT, pathname));
  if (target.indexOf(ROOT) !== 0) {
    return send(res, 403, '403 Forbidden');
  }

  fs.stat(target, function (err, stat) {
    if (err || !stat.isFile()) {
      return send(res, 404, '404 Not Found: ' + pathname);
    }
    fs.readFile(target, function (readErr, buf) {
      if (readErr) return send(res, 500, '500 Internal Server Error');
      var ext = path.extname(target).toLowerCase();
      send(res, 200, buf, MIME[ext] || 'application/octet-stream');
    });
  });
});

server.listen(PORT, function () {
  console.log('');
  console.log('  灯塔 Lighthouse · 本地预览已启动');
  console.log('  → http://localhost:' + PORT + '/');
  console.log('  按 Ctrl+C 停止');
  console.log('');
});
