import React, { useState } from 'react'
import './app.css'


function App() {
  let question = '帮我列出当前文件夹下的所有文件和文件夹'
  const [think, setThink] = useState('')
  const [result, setResult] = useState('')
  const update = async () => {
    const res = await fetch('http://localhost:3000/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        question: question,
      }),
    })
    const data = await res.json()
    console.log(data)
    setThink(data.reply)
    setResult(data.msg)
  }

  const submit = async () => {
    await update()
  }
  return (
    <div className="app">
        <div>
            <input type="text" defaultValue={question} onChange={e =>{question = e.target.value} } />
            <button onClick={() => {submit()}}>提交</button>
        </div>
        <div className="output">
            <div className="think">思考：{think}</div>
            <div className="result">结果：{result}</div>
        </div>
    </div>
  )
}

export default App