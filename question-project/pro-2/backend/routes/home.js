// 问卷调查首页需要的接口
import Router from '@koa/router';
import db from '../config/db.js';

const router = new Router();

const NEED_ANSWER = 5; // 本次问卷需要作答的题目数
const QUESTION_SCORE = 20; // 每题分数
const TOTAL_SCORE = NEED_ANSWER * QUESTION_SCORE; // 满分

router.get('/home', async (ctx) => {
  // 统计 questions 表中的题目总数
  const [rows] = await db.query('SELECT COUNT(*) AS total FROM questions');
  const total = rows[0].total;
  console.log('题目总数:', total);

  ctx.body = {
    total,
    need_answer: NEED_ANSWER,
    question_score: QUESTION_SCORE,
    total_score: TOTAL_SCORE,
  };
});

export default router;
