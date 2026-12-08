import { useState, useRef } from 'react'
import './App.css'


function App() {
    const [age, setAge] = useState(18)
    const list = [1, 2, 3, 4, 5]
    const username = useRef(null)
    const password = useRef(null)
    const login = () => {
        console.log(username.current.value, password.current.value)
    }
  return (
    <div>
        <h1>hello world</h1>
        <div>age:{age}</div>
        <button className='btn' onClick={() => setAge(age+1)}>add</button>
        {
            list.map((item) => {
                return <div key={item}>{item}</div>
            })
        }

        <div className='login'>
            <input placeholder='请输入用户名' ref={username} />
            <input placeholder='请输入密码' ref={password} />
            <button onClick={login}>登录</button>
        </div>
    </div>
  )
}

export default App