// ===== 答题页：从后端获取题目、提交答案 =====
(function () {
  'use strict';

  var QUESTION_API = 'http://localhost:3000/question';
  var ANSWER_API = 'http://localhost:3000/answer';
  var SUBMIT_API = 'http://localhost:3000/submit';
  var TOTAL = 5; // 本次问卷的题目数
  var LETTERS = ['A', 'B', 'C', 'D'];

  var state = {
    responseId: null,
    question: null,
    options: [],
    selectedOptionId: null,
    answeredCount: 0,
    busy: false,
    retryAction: null // 提交失败时需要重试的操作
  };

  var els = {
    progress: byId('progress'),
    progressLabel: byId('progress-label'),
    progressPercent: byId('progress-percent'),
    progressTrack: byId('progress-track'),
    progressFill: byId('progress-fill'),
    quizPreparing: byId('quiz-preparing'),
    preparingText: document.querySelector('#quiz-preparing .quiz-preparing-text'),
    quizBody: byId('quiz-body'),
    quizActions: byId('quiz-actions'),
    quizCategory: byId('quiz-category'),
    quizStem: byId('question'),
    quizOptions: byId('options'),
    quizHint: byId('quiz-hint'),
    quizError: byId('quiz-error'),
    btnPrev: byId('btn-prev'),
    btnNext: byId('btn-next'),
    btnNextLabel: byId('btn-next-label'),
    nextIconUse: document.querySelector('#btn-next-icon use'),
    btnRetrySubmit: byId('btn-retry-submit')
  };

  // 统一处理 fetch：非 2xx 视为请求失败，成功时返回 JSON
  function requestJson(url, options) {
    return fetch(url, options).then(function (res) {
      if (!res.ok) throw new Error('request-failed');
      return res.json();
    });
  }

  function setPreparingText(text) {
    if (els.preparingText) els.preparingText.textContent = text;
  }

  function setPreparing() {
    setHidden(els.progress, true);
    setHidden(els.quizPreparing, false);
    setHidden(els.quizBody, true);
    setHidden(els.quizActions, true);
  }

  function showQuestion() {
    setHidden(els.quizPreparing, true);
    setHidden(els.progress, false);
    setHidden(els.quizBody, false);
    setHidden(els.quizActions, false);
  }

  function buildOption(item, index) {
    var label = document.createElement('label');
    label.className = 'option';

    var input = document.createElement('input');
    input.type = 'radio';
    input.name = 'option';
    input.className = 'option-input';
    input.value = item.option_id;

    var face = document.createElement('span');
    face.className = 'option-face';

    var badge = document.createElement('span');
    badge.className = 'option-badge';
    badge.textContent = item.label || LETTERS[index] || String(index + 1);

    var text = document.createElement('span');
    text.className = 'option-text';
    text.textContent = item.option;

    face.appendChild(badge);
    face.appendChild(text);
    label.appendChild(input);
    label.appendChild(face);
    return label;
  }

  function renderQuestion(data) {
    state.question = data.question || null;
    state.options = Array.isArray(data.options) ? data.options : [];
    state.selectedOptionId = null;

    els.quizStem.textContent = state.question ? state.question.question : '';

    els.quizOptions.innerHTML = '';
    state.options.forEach(function (item, index) {
      els.quizOptions.appendChild(buildOption(item, index));
    });

    setHidden(els.quizCategory, true);
    setHidden(els.quizError, true);
    state.retryAction = null;
    renderProgress();
    renderActions();
  }

  function renderProgress() {
    var current = Math.min(state.answeredCount + 1, TOTAL);

    els.progressLabel.textContent = '第 ' + current + ' / ' + TOTAL + ' 题';
    els.progressPercent.textContent = Math.round((current / TOTAL) * 100) + '%';
    els.progressFill.style.setProperty('--progress', String(current / TOTAL));
    els.progressTrack.setAttribute('aria-valuemax', String(TOTAL));
    els.progressTrack.setAttribute('aria-valuenow', String(current));
    els.progressTrack.setAttribute('aria-valuetext', '第 ' + current + ' 题，共 ' + TOTAL + ' 题');
  }

  function renderActions() {
    var answered = state.selectedOptionId !== null;
    var isLast = state.answeredCount >= TOTAL - 1;

    els.btnNextLabel.textContent = isLast ? '提交答案' : '下一题';
    if (els.nextIconUse) {
      els.nextIconUse.setAttribute('href', isLast ? '#i-check' : '#i-arrow-right');
    }
    els.btnPrev.disabled = true;
    els.btnNext.disabled = state.busy || !answered;
    setHidden(els.quizHint, answered || state.busy);
  }

  function loadQuestion() {
    state.busy = true;
    setPreparing();
    setPreparingText('正在准备题目…');

    var url = QUESTION_API;
    if (state.responseId) {
      url += '?response_id=' + encodeURIComponent(state.responseId);
    }

    requestJson(url)
      .then(function (data) {
        state.responseId = data.response_id;
        state.busy = false;
        renderQuestion(data);
        showQuestion();
      })
      .catch(function () {
        state.busy = false;
        setPreparingText('题目加载失败，请确认后端服务已启动后刷新重试。');
      });
  }

  function submitAnswer() {
    if (state.busy || !state.responseId || !state.question || state.selectedOptionId === null) {
      return;
    }
    state.busy = true;
    setHidden(els.quizError, true);
    renderActions();
    els.btnNextLabel.textContent = '提交中…';

    requestJson(ANSWER_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        response_id: state.responseId,
        question_id: state.question.question_id,
        option_id: state.selectedOptionId
      })
    })
      .then(function () {
        state.answeredCount += 1;
        state.busy = false;
        if (state.answeredCount >= TOTAL) {
          submitQuiz();
        } else {
          loadQuestion();
        }
      })
      .catch(function () {
        state.busy = false;
        state.retryAction = submitAnswer;
        renderActions();
        setHidden(els.quizError, false);
      });
  }

  function submitQuiz() {
    if (state.busy || !state.responseId) return;
    state.busy = true;
    setHidden(els.quizError, true);
    renderActions();
    els.btnNextLabel.textContent = '提交中…';

    requestJson(SUBMIT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ response_id: state.responseId })
    })
      .then(function (data) {
        try {
          window.sessionStorage.setItem('quizResult', JSON.stringify({
            correctCount: data.correct_count,
            total: TOTAL,
            score: data.total_score
          }));
        } catch (err) {
          // 忽略存储失败（如隐私模式），仍继续跳转
        }
        window.location.href = 'result.html';
      })
      .catch(function () {
        state.busy = false;
        state.retryAction = submitQuiz;
        renderActions();
        setHidden(els.quizError, false);
      });
  }

  function onOptionChange(event) {
    var input = event.target;
    if (!input || input.name !== 'option') return;
    state.selectedOptionId = Number(input.value);
    setHidden(els.quizError, true);
    renderActions();
  }

  function bindEvents() {
    els.quizOptions.addEventListener('change', onOptionChange);
    els.btnNext.addEventListener('click', submitAnswer);
    if (els.btnRetrySubmit) {
      els.btnRetrySubmit.addEventListener('click', function () {
        if (state.retryAction) state.retryAction();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindEvents();
    loadQuestion();
  });
})();
