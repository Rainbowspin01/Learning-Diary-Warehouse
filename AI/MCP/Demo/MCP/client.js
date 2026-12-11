import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import path from 'node:path'

export async function createClient() {
    const client = new Client({
        name: 'ABC',
        version: '1.0.0',
    })
    const transport = new StdioClientTransport({ //只要MCP客户端启动，就会自动执行node server.js这个命令
        command: 'node',
        args: [path.join(import.meta.dirname, 'server.js')], //绝对路径，避免受启动时的工作目录影响
    })
    
    await client.connect(transport)
    console.log('MCP客户端启动启动')
    return client
}

// const client = createClient()
