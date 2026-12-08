// 答题页面所需接口
// 1. 随机获取一道题目及其所有选项，同一份答卷会排除已答题目
// 2. 用户点击下一题时保存答案，由后端判断是否正确
// 3. 五道题答完后提交，统计答对数量并计算总分

import Router from '@koa/router';
import db from '../config/db.js';

const router = new Router();

const SURVEY_ID = 1; // 当前问卷 id
const SCORE_PER_QUESTION = 20; // 每题分数

// 统一的错误响应
function fail(ctx, status, message) {
    ctx.status = status;
    ctx.body = { message };
}

// 查询某份答卷已答过的题目 id
async function getAnsweredIds(responseId) {
    const [rows] = await db.query(
        'SELECT question_id FROM response_answers WHERE response_id = ?',
        [responseId]
    );
    return rows.map((row) => row.question_id);
}

// 随机取一道未作答的题目，没有可用题目时返回 null
async function pickQuestion(answeredIds) {
    let sql = 'SELECT id, title FROM questions WHERE survey_id = ?';
    const params = [SURVEY_ID];
    if (answeredIds.length > 0) {
        sql += ' AND id NOT IN (' + answeredIds.map(() => '?').join(',') + ')';
        params.push(...answeredIds);
    }
    sql += ' ORDER BY RAND() LIMIT 1';

    const [rows] = await db.query(sql, params);
    return rows[0] || null;
}

// 查询题目对应的所有选项
async function getOptions(questionId) {
    const [rows] = await db.query(
        'SELECT id, label, content FROM options WHERE question_id = ? ORDER BY sort_order',
        [questionId]
    );
    return rows.map((item) => ({
        option_id: item.id,
        label: item.label,
        option: item.content,
    }));
}

// 新建一份答卷，返回答卷 id
async function createResponse() {
    const [result] = await db.query(
        'INSERT INTO responses (survey_id) VALUES (?)',
        [SURVEY_ID]
    );
    return result.insertId;
}

// 1.随机获取一道题，同时查询该题的所有选项
// 可选参数 response_id：同一份答卷会排除已答题目；不传则新建一份答卷
router.get('/question', async (ctx) => {
    const responseId = Number(ctx.request.query.response_id) || 0;
    const answeredIds = responseId > 0 ? await getAnsweredIds(responseId) : [];
    const question = await pickQuestion(answeredIds);

    if (!question) {
        fail(ctx, 404, '没有可用的题目');
        return;
    }

    const currentResponseId = responseId || await createResponse();

    ctx.body = {
        response_id: currentResponseId,
        question: {
            question_id: question.id,
            question: question.title,
        },
        options: await getOptions(question.id),
    };
})

// 2.保存用户答案，由后端判断是否正确
router.post('/answer', async (ctx) => {
    const { response_id: responseId, question_id: questionId, option_id: optionId } = ctx.request.body || {};
    if (!responseId || !questionId || !optionId) {
        fail(ctx, 400, 'response_id、question_id、option_id 不能为空');
        return;
    }

    // 查询该选项是否为正确答案
    const [options] = await db.query(
        'SELECT is_correct FROM options WHERE id = ? AND question_id = ?',
        [optionId, questionId]
    );
    if (options.length === 0) {
        fail(ctx, 400, '选项不存在');
        return;
    }

    const isCorrect = options[0].is_correct ? 1 : 0;

    // 同一题重复作答时覆盖旧答案
    const [existingAnswers] = await db.query(
        'SELECT id FROM response_answers WHERE response_id = ? AND question_id = ?',
        [responseId, questionId]
    );
    if (existingAnswers.length > 0) {
        await db.query(
            'UPDATE response_answers SET option_id = ?, is_correct = ? WHERE id = ?',
            [optionId, isCorrect, existingAnswers[0].id]
        );
    } else {
        await db.query(
            'INSERT INTO response_answers (response_id, question_id, option_id, is_correct) VALUES (?, ?, ?, ?)',
            [responseId, questionId, optionId, isCorrect]
        );
    }

    ctx.body = {
        is_correct: isCorrect === 1,
        answer: isCorrect === 1 ? '回答正确' : '回答错误',
    };
})

// 3.统计这份答卷答对的数量，并计算总分
router.post('/submit', async (ctx) => {
    const { response_id: responseId } = ctx.request.body || {};
    if (!responseId) {
        fail(ctx, 400, 'response_id 不能为空');
        return;
    }

    // 统计这份答卷的答题数和答对数
    const [rows] = await db.query(
        'SELECT COUNT(*) AS answered_count, SUM(is_correct = 1) AS correct_count FROM response_answers WHERE response_id = ?',
        [responseId]
    );
    const answeredCount = Number(rows[0].answered_count) || 0;
    const correctCount = Number(rows[0].correct_count) || 0;
    const totalScore = correctCount * SCORE_PER_QUESTION;

    // 记录总分和提交时间
    await db.query(
        'UPDATE responses SET score = ?, submitted_at = NOW() WHERE id = ?',
        [totalScore, responseId]
    );
    

    ctx.body = {
        answered_count: answeredCount,
        correct_count: correctCount,
        total_score: totalScore,
    };
})

export default router;
