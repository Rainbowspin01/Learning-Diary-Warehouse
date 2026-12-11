import React from 'react'
import { useState } from 'react'

function App() {
    const [input, setInput] = useState('')
    const [result, setResult] = useState('')
    const send = async () => {
        console.log(input)
        setResult('思考中')
        try {
            const  response = await fetch('http://localhost:3000/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ 
                    msg: input
                })
            })
            const data = await response.json()
            console.log(data)
            setResult(data.msg ?? '无返回内容')
        } catch (e) {
            console.error(e)
            setResult('请求失败：' + e.message + '（请确认后端已在 3000 端口启动）')
        }
    }
  return (
    <div>
        <div className="input">
            <input type="text" placeholder="请输入问题" defaultValue={input} onChange={(e) => setInput(e.target.value)} />
            <button className="send-btn" onClick={() => send()}>发送</button>
        </div>
        <div className="output">            
            <textarea className="output-textarea" placeholder="结果会显示在这里" value={result} readOnly />
        </div>
    </div>
  )
}

export default App
