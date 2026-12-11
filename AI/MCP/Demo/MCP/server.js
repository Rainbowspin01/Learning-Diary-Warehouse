//MCP服务器
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { exec } from 'child_process'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const server = new McpServer({
    name: 'ABC',
    version: '1.0.0',
})

server.tool('Listfiles', '用于查找目录下的文件和文件夹', { path: z.string() }, async ({ path }) => {
    const target = !path || path === '/' ? '.' : path //模型有时用 / 表示当前目录，Windows 的 dir 不接受
    return new Promise((resolve, reject) => {
        exec(`dir "${target}"`, (err, stdout, stderr) => { //路径加引号，否则含空格的目录无法执行
            if (err) {
                reject(err)
            } else {
                resolve({ content: [{ type: 'text', text: `已经查找目录${path}下的文件和文件夹，结果如下：${stdout}` }] })
            }
        })
    })
})

//定义一个标准的进程通讯接口
const transport = new StdioServerTransport()//创建了一个传输口 （一台高速）
server.connect(transport) //将传输口与服务器连接起来
console.log('MCP服务器启动启动')