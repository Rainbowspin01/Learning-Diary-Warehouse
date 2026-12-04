const console = require('node:console')
const http = require('node:http')
console.log(http)
const server = http.createServer((req, res) => {
//   res.end('hello world')
//   console.log(req.url)
     if (req.url == '/home'){
        res.end('welecome home')
     }else if (req.url == '/about'){
        res.writeHead(200, {'Content-Type': 'text/plain;charset=utf-8'}) //响应头
        res.end('welecome to page "about"/欢迎来到关于页面')
     }else{
        res.end('404 not found')
     }
})
// 监听端口
server.listen(3000, () => {
  console.log('server is running at http://localhost:3000')
})
