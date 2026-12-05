//在页面初次加载时，调用后端接口获取题目数量和分数
fetch('http://localhost:3000/home')
.then(res => res.json())
.then(data => {
//更新页面上所有出现的题目数量和分数
document.querySelectorAll('.questionCount').forEach(count => {
    count.textContent = data.need_answer;
});
document.querySelectorAll('.questionScore').forEach(score => {
    score.textContent = data.question_score;
});
    console.log(data);
})
// 点击「开始答题」按钮跳转到答题页 question.html
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-start').addEventListener('click', () => {
        window.location.href = 'question.html';
    });
});
