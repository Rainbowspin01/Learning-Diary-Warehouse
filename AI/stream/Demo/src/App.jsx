import React from 'react'
import { useState, useRef } from 'react'
import './app.css'

function App() {
    const inputRef = useRef(null)
    const [output, setOutput] = useState('')  //['',()=>{}]
    const sendMessage = async () => {
        if (!inputRef.current.value) {
            return
        }
        setOutput('思考中...')
        //把用户输入内容发送给大模型
        const endpoint = 'https://api.deepseek.com/chat/completions'
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer api-key`,
        }
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: 'deepseek-flash',
                messages: [
                    {
                        role: 'user',
                        content: inputRef.current.value,
                    },
                ],
                stream: true,
            }),
        })
        // const data = await response.json()
        // // console.log(data)
        // setOutput(data.choices[0].message.content)

        // 处理流式响应
        const reader = response.body.getReader()
        const decoder = new TextDecoder() // 解码器
        let done = false
        let buffer = ''
        setOutput('')
        while (!done) {
            const { done: doneFlag, value } = await reader.read()
            done = doneFlag
            const chunkValue = buffer + decoder.decode(value)  // 那一滴水
            buffer = ''

            const lines = chunkValue.split('\n').filter(line => line.startsWith('data: '))
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i]
                const incoming = line.slice(6)
                if (incoming == '[DONE]') {
                    done = true
                    break
                }
                const data = JSON.parse(incoming)
                // console.log(data.choices[0].delta.content);
                const delta = data.choices[0].delta.content || ''
                if (delta) {
                    setOutput((prev) => { // prev 是output上一次的值
                        return prev + delta
                    })
                }
            }
        }
    }
    return (
        <div>
            <div className="input">
                <label htmlFor="input">请输入：</label>
                <input type="text" ref={inputRef} />
                <button onClick={sendMessage}>发送</button>
            </div>
            <div className="output">
                <p>输出：</p>
                <div>{output}</div>
            </div>
        </div>
    )
}

export default App