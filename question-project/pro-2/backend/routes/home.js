//问卷调查首页需要的接口
import Router from '@koa/router';
const router = new Router();
import db from '../config/db.js';


router.get('/test', async (ctx) => {
  const [rows] = await db.query('SELECT * FROM questions LIMIT 1');// //从questions表中找出第一条数据
  console.log(rows);
  ctx.body = rows[0];
})
router.get('/home', async (ctx) => {
    const [rows] = await db.query('SELECT COUNT(*) AS total FROM questions');// //从questions表中找到总共有多少条数据
    console.log(rows[0].total);
    ctx.body = {'total': rows[0].total,'need_answer':5,'question_score':20,'total_score':100};
})


export default router;