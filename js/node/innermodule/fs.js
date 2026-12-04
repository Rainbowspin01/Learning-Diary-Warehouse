const http = require('node:http')
const fs = require('node:fs')

const server = http.createServer((req, res) => {
    //   fs.readFile('./mieba.webp', (err, data) => {
    //     res.end(data)
    //   })
    if (req.url == '/info') {
        res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' })
        const date = fs.readFileSync('./info.txt')
        res.end(date)
    } else if (req.url == '/avatar') {
        const date = fs.readFileSync('./mieba.webp')
        res.end(date)
    } else {
        res.end('404 not found')
    }
})
// 监听端口
server.listen(3000, () => {
  console.log('server is running at http://localhost:3000')
})