const http = require('http')//引入http模块，用于创建http服务器

const server = http.createServer((req, res) => {
    if (req.url === '/login') {
        //获取前端传递的用户名和密码
        //检验用户名和密码是否合法
        //返回登录成功
    } else if (req.url === '/home') {
        //检验当前的请求是否合法
        //去数据库中取数据
        //返回数据给前端
    } else if (req.url === '/userinfo') {
        //检验当前的请求是否合法
        //去数据库中获取用户信息，涉及到多个表的关联查询
        //拼接用户信息
        //返回给前端
    }
}
)//创建http服务器
//监听端口3000
//当有请求到达时，会调用回调函数
server.listen(3000)//监听端口3000