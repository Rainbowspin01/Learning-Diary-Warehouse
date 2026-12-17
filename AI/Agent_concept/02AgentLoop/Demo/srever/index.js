import express from 'express'
import * as dotenv from 'dotenv'

// 加载环境变量
dotenv.config({
    path: ['.env']
})

const apikey = process.env.VITE_API_KEY
const model = process.env.VITE_MODEL || 'MiniMax-M4'
const app = express()
const port = 3000
const endpoint = 'https://api.minimax.cn/v1/chat/completions'

app.get('/chat', async (req, res) => {
    // 允许跨域请求
    res.setHeader('Access-Control-Allow-Origin', '*')
    // 设置响应头
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')//给前端返回的数据格式为事件流
    res.setHeader('Connection', 'keep-alive')// 保持连接
    res.setHeader('Cache-Control', 'no-cache')// 不缓存

    try {
        // 发送请求
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apikey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model,
                stream: true,
                messages: [
                    {
                        role: 'user',
                        content: req.query.msg,
                    }
                ],
            }),
        })

        if (!response.ok) {
            throw new Error(`Upstream ${response.status}: ${await response.text()}`)
        }

        //处理流式响应
        const reader = response.body.getReader()
        //创建解码器
        const decoder = new TextDecoder()
        let done = false
        let value = ''
        while (!done) {
            const { done: isDone, value: chunk } = await reader.read() // 读取流数据
            done = isDone
            value += decoder.decode(chunk, { stream: true })
            //按照行分割数据，最后一段可能不完整，留到下次拼接
            const lines = value.split('\n')
            value = lines.pop()
            for (const rawLine of lines) {
                const line = rawLine.trim()
                if (!line.startsWith('data:')) continue
                const incoming = line.slice(5).trim()
                if (incoming === '[DONE]') {
                    done = true
                    break
                }
                try {
                    const data = JSON.parse(incoming)
                    const delta = data.choices?.[0]?.delta?.content
                    if (delta) {
                        res.write(`data: ${JSON.stringify(delta)}\n\n`) // 传递给前端 往水管里写入数据
                    }
                } catch (error) {
                    console.error('Parse error:', error, incoming)
                }
            }
        }

        res.write('event: end\n\n')  // 给前端写入结束事件
        res.write('data: [DONE]\n\n') // 给前端写入结束数据
        res.end() // 关闭连接
    } catch (error) {
        console.error('Error:', error)
        res.write('data: [ERROR]\n\n')
        res.end() // 关闭连接
    }

})


app.listen(port, () => {
    console.log(`Server is running on port ${port}`)
})
