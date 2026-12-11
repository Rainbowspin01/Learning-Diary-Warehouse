import express from 'express'
import cors from 'cors'
import { LLM } from '../lib/llm.js'


const app = express()
const llm = new LLM('qwen3.5:9b', 'http://localhost:11434') //Ollama 只提供 http，模型名不能带空格（/chat 在 chat() 里拼接）

app.use(cors())


app.use(express.json())

app.post('/chat', async (req, res) => {
    const { msg } = req.body

    const message = [{
        role: 'system',
        content: '你是一个AI助手，如果有需要你可以调用一个ListFiles工具来查找指定目录下的文件和文件夹'
    }
    ,
    {
        role: 'user',
        content: msg,
    }]
    try {
        const result = await llm.chat(message)
        res.json({
            msg: result //chat() 成功时返回的是字符串，不是对象
        })
    } catch (e) {
        console.error(e)
        res.status(500).json({ msg: '调用大模型失败：' + e.message })
    }
})

app.listen(3000, () => {
    console.log('Server is running on port 3000')
})
