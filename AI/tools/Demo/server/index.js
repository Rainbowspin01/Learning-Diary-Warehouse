import express from 'express'
const app = express()

import axios from 'axios'
import cors from 'cors'
import { DirFiles } from './tools.js'

app.use(cors())

app.use(express.json())// 解析POST请求体为 JSON 格式
app.post('/chat', async (req, res) => {
    //获取前端传来的参数
    const { question } = req.body
    const messages = [
        {
            role: 'system',
            content: '你是一个AI助手,如果有需要你可以调用DirFiles工具来查找目录下的文件和文件夹',
        },
        {
            role: 'user',
            content: question,
        }
    ]
    const response = await axios.post('http://localhost:11434/api/chat', {
        headers: {
            'Content-Type': 'application/json'
        },
        model: 'qwen3.5:9b',
        messages: messages,
        stream: false,
        tools: [
            {
                type: 'function',
                function: {
                    name: 'DirFiles',
                    description: '列出目录下的文件和文件夹',
                    parameters: {}  //描述这个工具函数中的参数长啥样，干什么用的
                }
            }
        ]
    })

    const reply = response.data.message.thinking  // 模型第一次思考的内容
if (response.data.message.tool_calls && 
    response.data.message.tool_calls.length > 0) {  // 模型有没有说它要调用工具
    const toolCall = response.data.message.tool_calls[0].function.name
    if (toolCall === 'DirFiles') {
      await DirFiles(res, messages)

      const result = await axios.post('http://localhost:11434/api/chat', {
        headers: {
          'Content-Type': 'application/json'
        },
        model: 'qwen3.5:9b',
        messages,
        stream: false
      })
      // console.log(result.data.message.content);
      
      res.json({
        reply: reply,  // 模型第一次思考的内容
        msg: result.data.message.content
      })
    }
    return
  }

  // 模型没有调用工具，直接返回结果
  res.json({
    reply: reply,  // 模型第一次思考的内容
    msg: response.data.message.content  // 模型第一次返回的内容
  })
})

app.listen(3000, () => {
    console.log('Server is running on port 3000')
})
