import { useState } from 'react'


function App() {
    const [input, setInput] = useState('')
    const [output, setOutput] = useState('')
    const sendRequest = () => {
        setOutput('思考中...')
        const eventsource = new EventSource(`http://localhost:3000/chat?msg=${encodeURIComponent(input)}`)
        let text = ''
        eventsource.onmessage = (event) => {
            if (event.data === '[DONE]' || event.data === '[ERROR]') return
            console.log(event.data)
            text += event.data  
            setOutput(text)
        }
        eventsource.addEventListener('end', (event) => {
            eventsource.close()
            console.log(event)
            setOutput(text || '（无返回内容）')
        })
        eventsource.onerror = (event) => {
            eventsource.close()
            console.log(event)
            if (!text) setOutput('服务端请求模型失败')
        }
    }
    return (
        <div>
            <div>
                <input type="text" placeholder="请输入问题" value={input} onChange={(e) => setInput(e.target.value)} />
                <button onClick={() => sendRequest()}>发送</button>
            </div>
            <div>
                <div className="output">
                    <textarea name="output" id="思考中" className="output-textarea" height="2000px" value={output}></textarea>
                </div>
            </div>
        </div>
    )
}

export default App