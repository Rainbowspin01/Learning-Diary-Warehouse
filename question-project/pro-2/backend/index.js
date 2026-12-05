import Koa from 'koa';
const app = new Koa();
import cors from '@koa/cors';
import homeRouter from './routes/home.js';
import questionRouter from './routes/question.js';



app.use(cors());// 允许跨域请求
app.use(homeRouter.routes());
app.use(questionRouter.routes());

// app.use((ctx) => {
//   ctx.body = 'Hello 你好!';
// });

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
