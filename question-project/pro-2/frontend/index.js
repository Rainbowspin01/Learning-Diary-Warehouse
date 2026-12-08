// 首页：加载问卷统计信息，并处理「开始答题」跳转
const HOME_API = 'http://localhost:3000/home';

// 更新页面上所有出现的题目数量和分数
function renderStats(data) {
  document.querySelectorAll('.questionCount').forEach((node) => {
    node.textContent = data.need_answer;
  });
  document.querySelectorAll('.questionScore').forEach((node) => {
    node.textContent = data.question_score;
  });
}

document.addEventListener('DOMContentLoaded', () => {
  fetch(HOME_API)
    .then((res) => res.json())
    .then((data) => {
      renderStats(data);
      console.log('首页数据:', data);
    })
    .catch((err) => console.error('首页数据加载失败:', err));

  document.getElementById('btn-start').addEventListener('click', () => {
    window.location.href = 'question.html';
  });
});
