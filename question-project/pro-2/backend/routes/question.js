//答题页面所需接口
//1.先到数据库表questions表随机获取一题，同时拿到这一题id到options表中查询所有选项
//2.当用户点击下一题时，把用户回答的题目id和用户回答的答案选项id发送到后端存到数据库表response_answers表中,并记录是否回答正确，
// 从数据库表questions表中随机获取一题，排除已回答的题目，同时拿到这一题id到options表中查询所有选项
//3.当用户答完五道题，点击提交后，从数据库表response_answers表中查询用户回答的题目id和用户回答的答案选项id，
// 并根据回答正确的题目数量，计算用户最终的总分数

import Router from '@koa/router';
const router = new Router();
import db from '../config/db.js';

router.get('/question', async (ctx) => {
    const [rows] = await db.query('SELECT * FROM questions ORDER BY RAND() LIMIT 1');//从questions表中随机找出一条数据 ，并排除已回答的题目
    console.log(rows);
    ctx.body = {'question': rows[0]};
})
router.post('/answer', async (ctx) => {
    const [rows] = await db.query('SELECT * FROM options WHERE question_id = ? AND option_id = ?', [ctx.request.body.question_id, ctx.request.body.option_id]);//2.当用户点击下一题时，把用户回答的题目id和用户回答的答案选项id发送到后端存到数据库表response_answers表中,并记录是否回答正确
    console.log(rows);
    ctx.body = {'answer': rows[0]};
})

export default router;
