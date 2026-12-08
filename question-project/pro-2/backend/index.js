import Koa from 'koa';
import cors from '@koa/cors';
import bodyParser from 'koa-bodyparser';
import homeRouter from './routes/home.js';
import questionRouter from './routes/question.js';

const app = new Koa();

app.use(cors()); // 允许跨域请求
app.use(bodyParser()); // 解析 POST 请求的 JSON 请求体
app.use(homeRouter.routes());
app.use(questionRouter.routes());

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
