import { createClient } from './client.js'

const client = await createClient()

// const res = await client.callTool({

// })
const result = await client.callTool({
    name: 'Listfiles',
    arguments: { path: '.' },
})
// console.log('server 提供的 tools:')
// console.log(JSON.stringify(await client.listTools(), null, 2))
console.log('调用listfiles工具的结果:')
console.log(result)
