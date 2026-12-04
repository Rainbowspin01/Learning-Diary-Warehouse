const Koa = require('koa')
// const Router = require('@koa/router')
const app = new Koa()

// const router = new Router()
const userRouter = require('./routes/user.js')
const homeRouter = require('./routes/home.js')
// const aboutRouter = require('./routes/about.js')



// function main (ctx) { //中间件
//     ctx.body = 'hello koa'
//     console.log(ctx.req.url)
// }

// router.get('/login',(ctx)=>{
//     ctx.body = 'There is login page'
// })

// app.use(main)
// app.use(router.routes())
app.use(userRouter.routes())
app.use(homeRouter.routes())
// app.use(aboutRouter.routes())



app.listen(3000,()=>{
    console.log('server is running at port 3000')
})