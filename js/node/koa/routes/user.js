const Router = require('@koa/router')
const router = new Router()

router.get('/body',(ctx)=>{
    ctx.body = 'There is body page'
})
router.post('/register',(ctx)=>{
    ctx.body ={
        code:200,
        msg:'注册成功'
    }
})

module.exports = router