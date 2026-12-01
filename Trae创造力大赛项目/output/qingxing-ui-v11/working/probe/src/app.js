/* 清行校园 · 页面渲染与交互
 * 无框架、无构建、无网络请求；所有文案来自本地演示数据。
 */
(function () {
  'use strict';

  var QX = window.QX;
  var QXMatch = window.QXMatch;
  var Speech = window.QXSpeech;

  var EMPTY_FIELD = '当前资料没有说明';
  var EMPTY_MATERIALS = '无需准备材料';
  var STORE = { settings: 'qx.settings.v1', steps: 'qx.steps.v1' };
  var DEFAULTS = { font: 'standard', contrast: 'normal', motion: 'system' };
  var FONT_SCALE = { standard: '1', large: '1.15', xlarge: '1.3' };

  var QUESTIONS = [
    { key: 'materials', label: '要带什么' },
    { key: 'location', label: '在哪里办' },
    { key: 'time', label: '什么时候办' },
    { key: 'contact', label: '有问题找谁' },
    { key: 'first', label: '第一步是什么' },
    { key: 'source', label: '原文怎么说' }
  ];

  var state = {
    lastQuery: '',
    clarify: null,
    fallback: null,
    pending: ''
  };

  var main = document.getElementById('main');
  var statusEl = document.getElementById('a11y-status');
  var skipLink = document.getElementById('skip-link');
  var dialog = document.getElementById('clear-dialog');
  var lastTrigger = null;
  var settings = loadSettings();

  /* --- 基础工具 ---------------------------------------------------------- */

  function h(tag, attrs) {
    var node = document.createElement(tag);
    var key;
    if (attrs) {
      for (key in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, key)) continue;
        var value = attrs[key];
        if (value === null || value === undefined || value === false) continue;
        if (key === 'text') {
          node.textContent = value;
        } else if (key === 'class') {
          node.className = value;
        } else {
          node.setAttribute(key, value === true ? '' : value);
        }
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      append(node, arguments[i]);
    }
    return node;
  }

  function append(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      child.forEach(function (item) { append(parent, item); });
      return;
    }
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }

  var lastAnnounce = { text: '', at: 0 };

  function announce(text) {
    if (!text) return;
    /* 同一句文案在 60ms 内只播报一次，避免连续操作把读屏刷屏 */
    var now = Date.now();
    if (text === lastAnnounce.text && now - lastAnnounce.at < 60) return;
    lastAnnounce = { text: text, at: now };
    statusEl.textContent = '';
    window.setTimeout(function () {
      statusEl.textContent = text;
    }, 60);
  }

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* 隐私模式或本地存储不可用时静默降级，不阻断阅读 */
    }
  }

  /* --- 显示设置 ---------------------------------------------------------- */

  function loadSettings() {
    var saved = readJSON(STORE.settings, {}) || {};
    return {
      font: FONT_SCALE[saved.font] ? saved.font : DEFAULTS.font,
      contrast: saved.contrast === 'high' ? 'high' : 'normal',
      motion: saved.motion === 'reduce' ? 'reduce' : 'system'
    };
  }

  function persistSettings() {
    writeJSON(STORE.settings, settings);
  }

  function applySettings(value) {
    var root = document.documentElement;
    root.style.setProperty('--font-scale', FONT_SCALE[value.font] || '1');
    root.setAttribute('data-contrast', value.contrast === 'high' ? 'high' : 'normal');
    root.setAttribute('data-motion', value.motion === 'reduce' ? 'reduce' : 'system');
  }

  /* --- 步骤完成状态 ------------------------------------------------------ */

  function getDone(taskId) {
    var all = readJSON(STORE.steps, {});
    var list = all && Array.isArray(all[taskId]) ? all[taskId] : [];
    return list.filter(function (n) { return typeof n === 'number'; });
  }

  function setDone(taskId, list) {
    var all = readJSON(STORE.steps, {});
    if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
    all[taskId] = list;
    writeJSON(STORE.steps, all);
  }

  /* --- 路由 -------------------------------------------------------------- */

  function currentRoute() {
    var raw = window.location.hash.replace(/^#/, '');
    if (raw === 'main') return null;
    if (!raw || raw === '/' || raw === '/home') return { name: 'home' };
    if (raw.charAt(0) !== '/') return { name: 'notfound' };
    var parts = raw.slice(1).split('/').filter(Boolean);
    if (!parts.length) return { name: 'home' };
    if (parts[0] === 'settings') return { name: 'settings' };
    if (parts[0] === 'clarify') return { name: 'clarify' };
    if (parts[0] === 'fallback') return { name: 'fallback' };
    if (parts[0] === 'task' && parts[1]) {
      return { name: 'task', id: decodeURIComponent(parts[1]) };
    }
    return { name: 'notfound' };
  }

  function go(hash, message) {
    if (message) state.pending = message;
    if (window.location.hash === hash) {
      render();
      return;
    }
    window.location.hash = hash;
  }

  function mount(node, title, page) {
    var message = state.pending;
    state.pending = '';

    Speech.stop();
    while (main.firstChild) main.removeChild(main.firstChild);
    main.appendChild(node);
    main.setAttribute('data-page', page || '');
    document.title = title + ' · 清行校园';

    window.scrollTo(0, 0);
    var heading = main.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    if (message) announce(message);
  }

  function navBack() {
    return h('nav', { 'aria-label': '返回导航' },
      h('a', { class: 'back-link', href: '#/home', text: '返回任务目录' })
    );
  }

  function render() {
    var route = currentRoute();
    if (!route) return;
    if (route.name === 'home') { renderHome(); return; }
    if (route.name === 'settings') { renderSettings(); return; }
    if (route.name === 'clarify') { renderClarify(); return; }
    if (route.name === 'fallback') { renderFallback(); return; }
    if (route.name === 'task') {
      var task = QX.byId[route.id];
      if (!task) {
        go('#/home', '该任务不存在，已返回任务目录');
        return;
      }
      renderTask(task);
      return;
    }
    go('#/home');
  }

  /* --- 首页 -------------------------------------------------------------- */

  function renderHome() {
    var frag = document.createDocumentFragment();

    frag.appendChild(h('h1', { tabindex: '-1', text: '清行校园' }));
    frag.appendChild(h('p', {
      class: 'lede',
      text: '面向视障与低视力新生的校园事务任务卡：先做这一步，材料、时间、地点和找谁，一次说清。'
    }));

    var input = h('input', {
      id: 'query',
      name: 'query',
      type: 'text',
      class: 'search__input',
      maxlength: '200',
      autocomplete: 'off',
      'aria-describedby': 'query-help query-error',
      placeholder: '例如：校园卡在哪领'
    });
    input.value = state.lastQuery || '';

    var error = h('p', { class: 'form-error', id: 'query-error', hidden: true },
      h('span', { class: 'form-error__icon', 'aria-hidden': 'true', text: '⚠' }),
      h('span', { class: 'form-error__text' })
    );

    var form = h('form', { class: 'search', novalidate: 'novalidate' },
      h('label', { class: 'search__label', for: 'query', text: '你想办理什么事？' }),
      input,
      h('p', {
        class: 'search__help',
        id: 'query-help',
        text: '用一句话描述要办的事情，最多 200 字。按回车或点“查找任务卡”开始。'
      }),
      error,
      h('div', { class: 'btn-row' },
        h('button', { type: 'submit', class: 'btn', text: '查找任务卡' })
      )
    );

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      submitQuery(input.value, input, error);
    });

    frag.appendChild(form);

    frag.appendChild(h('p', {
      class: 'hint',
      text: '也可以跳过查询，直接打开下面的任务入口。每张任务卡都标注“示范数据”。'
    }));

    QX.groups.forEach(function (group) {
      var list = h('ul', { class: 'task-list' });
      group.tasks.forEach(function (id) {
        var task = QX.byId[id];
        if (!task) return;
        list.appendChild(h('li', null,
          h('a', { class: 'task-link', href: '#/task/' + task.id },
            h('span', { class: 'task-link__title', text: task.title }),
            h('span', { class: 'task-link__desc', text: task.summary + '（示范数据）' })
          )
        ));
      });
      frag.appendChild(h('section', { class: 'group', 'aria-labelledby': 'group-' + group.id },
        h('h2', { id: 'group-' + group.id, text: group.title }),
        group.blurb ? h('p', { class: 'group__blurb', text: group.blurb }) : null,
        list
      ));
    });

    mount(frag, '校园事务任务卡', 'home');
  }

  function setError(el, message) {
    var textEl = el.querySelector('.form-error__text');
    if (textEl) textEl.textContent = message || '';
    el.hidden = !message;
  }

  function submitQuery(raw, input, errorEl) {
    state.lastQuery = raw;
    setError(errorEl, '');
    input.setAttribute('aria-invalid', 'false');

    var result = QXMatch.match(raw);

    if (result.type === 'empty') {
      setError(errorEl, QXMatch.EMPTY_HINT);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      announce(QXMatch.EMPTY_HINT);
      return;
    }

    if (result.type === 'unique') {
      go('#/task/' + result.task.id, '找到任务卡：' + result.task.title);
      return;
    }

    if (result.type === 'clarify') {
      state.clarify = result;
      go('#/clarify', '找到 ' + result.candidates.length + ' 项可能的任务，请按差异说明选择一项');
      return;
    }

    state.fallback = result;
    go('#/fallback', result.type === 'safety' ? '这是安全类请求，已跳到安全提示' : '没有找到可以确认的任务卡');
  }

  /* --- 澄清页 ------------------------------------------------------------ */

  function renderClarify() {
    var data = state.clarify;
    if (!data || !data.candidates || !data.candidates.length) {
      go('#/home', '请重新描述要办理的事情');
      return;
    }

    var frag = document.createDocumentFragment();
    frag.appendChild(navBack());
    frag.appendChild(h('h1', {
      tabindex: '-1',
      text: '找到 ' + data.candidates.length + ' 项可能的任务'
    }));
    frag.appendChild(h('p', {
      text: '你说的是“' + data.query + '”。下面 ' + data.candidates.length +
        ' 项都相关，先看每项的差异说明，再选一个打开。'
    }));

    var list = h('ul', { class: 'candidate-list' });
    data.candidates.forEach(function (item) {
      var task = item.task;
      list.appendChild(h('li', { class: 'candidate' },
        h('a', { class: 'candidate__link', href: '#/task/' + task.id, text: task.title }),
        h('p', {
          class: 'candidate__diff',
          text: '差异说明：这项属于「' + task.category + '」，' + task.summary
        })
      ));
    });
    frag.appendChild(list);

    frag.appendChild(h('p', {
      class: 'settings__note',
      text: '都不是你要办的事？可以返回任务目录，或换个说法再查一次。'
    }));

    mount(frag, '选择任务卡', 'clarify');
  }

  /* --- 安全回退页 -------------------------------------------------------- */

  function renderFallback() {
    var data = state.fallback || {};
    var frag = document.createDocumentFragment();

    frag.appendChild(navBack());
    frag.appendChild(h('h1', { tabindex: '-1', text: '当前演示资料不足，不能确认这项事务' }));
    /* 安全回退不回显用户输入：避免把可能的敏感描述再放大一次 */
    frag.appendChild(h('p', {
      text: '为了不给出错误信息，本页不显示推测的步骤、部门或联系方式。请返回任务目录逐项查看，或先看日常求助方式。'
    }));

    frag.appendChild(h('ul', { class: 'actions' },
      h('li', null, h('a', { class: 'btn', href: '#/home', text: '返回任务目录' })),
      h('li', null, h('a', { class: 'btn btn--secondary', href: '#/task/daily-support', text: '查看日常求助方式' }))
    ));

    if (data.safety) {
      frag.appendChild(h('section', { class: 'safety-note', 'aria-labelledby': 'safety-h' },
        h('h2', { id: 'safety-h', text: '如果你现在处于危险中' }),
        h('p', {
          text: '请立刻向身边的现场工作人员（宿管、保安、值班老师）求助，或联系当地紧急服务。本演示不提供真实呼救功能。'
        })
      ));
    }

    mount(frag, '不能确认这项事务', 'fallback');
  }

  /* --- 任务详情 ---------------------------------------------------------- */

  function renderTask(task) {
    var frag = document.createDocumentFragment();

    frag.appendChild(navBack());
    frag.appendChild(h('p', { class: 'eyebrow' },
      h('span', { class: 'tag', text: '示范数据' }),
      h('span', { text: task.category }),
      h('span', { class: 'eyebrow__meta', text: '更新 ' + task.verifiedAt })
    ));
    frag.appendChild(h('h1', { tabindex: '-1', text: task.title }));
    frag.appendChild(h('section', { class: 'verdict', 'aria-labelledby': 'verdict-h' },
      h('h2', { class: 'verdict__label', id: 'verdict-h', text: '一句话结论' }),
      h('p', { class: 'verdict__text', text: task.summary })
    ));

    var first = task.steps[0];
    frag.appendChild(h('section', { class: 'next-step', 'aria-labelledby': 'next-step-h' },
      h('h2', { class: 'next-step__label', id: 'next-step-h', text: '先做这一步' }),
      h('p', { class: 'next-step__name', text: first.title }),
      h('p', { text: first.detail })
    ));

    var done = getDone(task.id);
    var ol = h('ol', { class: 'steps' });
    task.steps.forEach(function (step, index) {
      var isDone = done.indexOf(index) !== -1;
      var toggle = h('button', {
        type: 'button',
        class: 'step__toggle',
        'aria-pressed': isDone ? 'true' : 'false',
        'aria-label': '第 ' + (index + 1) + ' 步：' + (isDone ? '已完成' : '未完成') + '，切换完成状态',
        text: isDone ? '已完成' : '未完成'
      });
      toggle.addEventListener('click', function () {
        toggleStep(task, index, toggle);
      });
      ol.appendChild(h('li', { class: 'step' },
        h('span', {
          class: 'step__gutter',
          'aria-hidden': 'true',
          text: pad2(index + 1)
        }),
        h('div', { class: 'step__body' },
          h('h3', { class: 'step__title', text: step.title }),
          h('p', { class: 'step__detail', text: step.detail })
        ),
        toggle
      ));
    });
    frag.appendChild(h('section', { class: 'page-section', 'aria-labelledby': 'steps-h' },
      h('h2', { id: 'steps-h', class: 'section-title', text: '办理步骤（共 ' + task.steps.length + ' 步）' }),
      ol
    ));

    var facts = h('dl', { class: 'facts' });
    facts.appendChild(fact('材料',
      task.materials && task.materials.length ? task.materials.join('；') : EMPTY_MATERIALS));
    facts.appendChild(fact('时间', task.timeWindow || EMPTY_FIELD));
    facts.appendChild(fact('地点', task.location || EMPTY_FIELD));
    facts.appendChild(fact('联系角色', contactsText(task)));
    frag.appendChild(h('section', { class: 'page-section', 'aria-labelledby': 'facts-h' },
      h('h2', { id: 'facts-h', class: 'section-title', text: '材料、时间、地点与联系角色' }),
      facts
    ));

    frag.appendChild(quickQuestions(task));
    frag.appendChild(sourcesSection(task));
    frag.appendChild(speechSection(task));

    mount(frag, task.title, 'task');
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function fact(label, value) {
    return h('div', { class: 'fact' },
      h('dt', { text: label }),
      h('dd', { text: value })
    );
  }

  function contactsText(task) {
    if (!task.contacts || !task.contacts.length) return EMPTY_FIELD;
    return task.contacts.map(function (c) {
      return c.label + '：' + c.value;
    }).join('；');
  }

  function toggleStep(task, index, button) {
    var done = getDone(task.id);
    var position = done.indexOf(index);
    var isDone;
    if (position === -1) {
      done.push(index);
      isDone = true;
    } else {
      done.splice(position, 1);
      isDone = false;
    }
    setDone(task.id, done);
    button.setAttribute('aria-pressed', isDone ? 'true' : 'false');
    button.textContent = isDone ? '已完成' : '未完成';
    button.setAttribute('aria-label', '第 ' + (index + 1) + ' 步：' +
      (isDone ? '已完成' : '未完成') + '，切换完成状态');
    announce('第 ' + (index + 1) + ' 步已标记为' + (isDone ? '已完成' : '未完成'));
  }

  function quickQuestions(task) {
    var textNode = h('span', { text: '点上面的问题，答案会显示在这里。' });
    var answerLabel = h('strong', { class: 'qa__answer-label', text: '回答' });
    var answer = h('p', { class: 'qa__answer', id: 'qa-answer' },
      answerLabel,
      textNode
    );

    var list = h('ul', { class: 'qa__buttons' });
    var buttons = [];
    QUESTIONS.forEach(function (question) {
      var button = h('button', {
        type: 'button',
        class: 'qa__btn',
        'aria-pressed': 'false',
        'aria-controls': 'qa-answer',
        text: question.label
      });
      button.addEventListener('click', function () {
        /* 单选语义：同时只有一个问题处于选中态，视觉与 aria-pressed 同步 */
        buttons.forEach(function (other) {
          other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
        });
        var value = answerFor(task, question.key);
        answerLabel.textContent = '回答 · ' + question.label;
        textNode.textContent = value;
        announce(question.label + '：' + value);
      });
      buttons.push(button);
      list.appendChild(h('li', null, button));
    });

    return h('section', { class: 'page-section', 'aria-labelledby': 'qa-h' },
      h('h2', { id: 'qa-h', class: 'section-title', text: '快捷问题' }),
      list,
      answer
    );
  }

  function answerFor(task, key) {
    if (key === 'materials') {
      return task.materials && task.materials.length
        ? '需要准备：' + task.materials.join('；') + '。'
        : EMPTY_MATERIALS;
    }
    if (key === 'location') {
      return task.location ? '办理地点：' + task.location + '。' : EMPTY_FIELD;
    }
    if (key === 'time') {
      return task.timeWindow ? '办理时间：' + task.timeWindow + '。' : EMPTY_FIELD;
    }
    if (key === 'contact') {
      return task.contacts && task.contacts.length
        ? contactsText(task) + '。'
        : EMPTY_FIELD;
    }
    if (key === 'first') {
      return '第一步：' + task.steps[0].title + '。' + task.steps[0].detail;
    }
    if (key === 'source') {
      return task.sources && task.sources.length
        ? task.sources.map(function (source) {
          return '来源 ' + source.id + '《' + source.title + '》（更新于 ' +
            source.verifiedAt + '）：' + source.excerpt;
        }).join(' ')
        : EMPTY_FIELD;
    }
    return EMPTY_FIELD;
  }

  function sourcesSection(task) {
    var panelId = 'source-panel';
    var panel = h('div', { class: 'source-panel', id: panelId, hidden: true });

    (task.sources || []).forEach(function (source) {
      panel.appendChild(h('article', { class: 'source' },
        h('p', { class: 'source__meta', text: '来源编号 ' + source.id + ' · 更新日期 ' + source.verifiedAt }),
        h('p', { class: 'source__title', text: '《' + source.title + '》' }),
        h('p', { class: 'source__excerpt', text: '摘录：' + source.excerpt })
      ));
    });

    var label = h('span', { text: '展开原文摘要' });
    var toggle = h('button', {
      type: 'button',
      class: 'disclosure',
      'aria-expanded': 'false',
      'aria-controls': panelId
    },
      label,
      h('span', { class: 'disclosure__icon', 'aria-hidden': 'true', text: '▾' })
    );

    toggle.addEventListener('click', function () {
      var expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      panel.hidden = expanded;
      label.textContent = expanded ? '展开原文摘要' : '收起原文摘要';
      announce(expanded
        ? '原文摘要已收起'
        : '原文摘要已展开，共 ' + (task.sources || []).length + ' 条来源');
    });

    return h('section', { class: 'page-section', 'aria-labelledby': 'source-h' },
      h('h2', { id: 'source-h', class: 'section-title', text: '原文摘要' }),
      h('p', { class: 'hint', text: '任务卡的依据来自以下资料，全部为示范数据。' }),
      toggle,
      panel
    );
  }

  function speechSection(task) {
    var section = h('section', { class: 'page-section', 'aria-labelledby': 'speech-h' },
      h('h2', { id: 'speech-h', class: 'section-title', text: '朗读' })
    );

    if (!Speech.supported) {
      section.appendChild(h('p', {
        class: 'hint',
        text: '当前浏览器不支持语音朗读，本页内容可以用读屏软件阅读。'
      }));
      return section;
    }

    var IDLE_LABEL = '朗读本页要点';
    var BUSY_LABEL = '正在朗读…';
    var startBtn = h('button', {
      type: 'button',
      class: 'btn',
      'aria-pressed': 'false',
      text: IDLE_LABEL
    });
    var stopBtn = h('button', {
      type: 'button',
      class: 'btn btn--secondary',
      text: '停止朗读',
      disabled: 'disabled'
    });

    function setSpeaking(on) {
      startBtn.textContent = on ? BUSY_LABEL : IDLE_LABEL;
      startBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      stopBtn.disabled = !on;
    }

    startBtn.addEventListener('click', function () {
      var started = Speech.speak(buildSpeechText(task), {
        onstart: function () {
          setSpeaking(true);
          announce('开始朗读本页要点，按 Escape 键可以停止');
        },
        onend: function () {
          setSpeaking(false);
        }
      });
      if (!started) announce('当前浏览器没有启动语音朗读');
    });

    stopBtn.addEventListener('click', function () {
      Speech.stop();
      setSpeaking(false);
      announce('已停止朗读');
    });

    section.appendChild(h('p', {
      class: 'hint',
      text: '朗读由浏览器语音合成完成，只有点按钮后才会播放；离开本页会自动停止。'
    }));
    section.appendChild(h('div', { class: 'btn-row' }, startBtn, stopBtn));
    return section;
  }

  function buildSpeechText(task) {
    var done = getDone(task.id);
    var parts = ['以下为示范数据。', task.title + '。', '一句话结论：' + task.summary + '。'];
    parts.push('先做这一步：' + task.steps[0].title + '。' + task.steps[0].detail);
    parts.push('办理步骤共 ' + task.steps.length + ' 步。');
    task.steps.forEach(function (step, index) {
      parts.push('第 ' + (index + 1) + ' 步，' + step.title + '，当前' +
        (done.indexOf(index) !== -1 ? '已完成' : '未完成') + '。' + step.detail);
    });
    parts.push('材料：' + (task.materials && task.materials.length ? task.materials.join('；') : EMPTY_MATERIALS) + '。');
    parts.push('时间：' + (task.timeWindow || EMPTY_FIELD) + '。');
    parts.push('地点：' + (task.location || EMPTY_FIELD) + '。');
    parts.push('联系角色：' + contactsText(task) + '。');
    parts.push('原文来源：' + (task.sources || []).map(function (source) {
      return source.id + '，' + source.title;
    }).join('；') + '。');
    return parts.join(' ');
  }

  /* --- 显示设置页 -------------------------------------------------------- */

  function renderSettings() {
    var frag = document.createDocumentFragment();
    frag.appendChild(navBack());
    frag.appendChild(h('h1', { tabindex: '-1', text: '显示设置' }));
    frag.appendChild(h('p', { text: '改动会立即生效，并保存在这台设备上。' }));

    frag.appendChild(radioGroup('font', '字号', [
      { value: 'standard', label: '标准', hint: '1 倍，正文基准 16 像素' },
      { value: 'large', label: '大号', hint: '1.15 倍' },
      { value: 'xlarge', label: '特大号', hint: '1.3 倍' }
    ], settings.font));

    frag.appendChild(radioGroup('contrast', '对比度', [
      { value: 'normal', label: '标准', hint: '白底深色字' },
      { value: 'high', label: '高对比', hint: '纯黑文字、更深链接、更深描边' }
    ], settings.contrast));

    frag.appendChild(radioGroup('motion', '动效', [
      { value: 'system', label: '跟随系统', hint: '按系统的“减少动态效果”设置执行' },
      { value: 'reduce', label: '减少动效', hint: '关闭过渡与位移动效' }
    ], settings.motion));

    var clearBtn = h('button', {
      type: 'button',
      class: 'btn btn--danger',
      id: 'clear-data',
      text: '清除本机数据'
    });
    clearBtn.addEventListener('click', function () {
      lastTrigger = clearBtn;
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else if (window.confirm('清除本机数据？此操作不能撤销。')) {
        clearAllData();
        lastTrigger = null;
        announce('本机数据已清除，显示设置恢复默认，步骤完成记录已删除');
      }
    });

    frag.appendChild(h('section', { class: 'page-section', 'aria-labelledby': 'data-h' },
      h('h2', { id: 'data-h', class: 'section-title', text: '本机数据' }),
      h('p', {
        class: 'hint',
        text: '这台设备只保存显示设置和步骤完成记录，不会上传到任何服务器；清除后无法恢复。'
      }),
      clearBtn
    ));

    frag.appendChild(h('p', {
      class: 'settings__note',
      text: '提示：浏览器缩放到 200%、视口窄到 320 像素时，本页仍保持单列显示，不出现横向滚动。'
    }));

    mount(frag, '显示设置', 'settings');
  }

  function radioGroup(name, legend, options, current) {
    var fieldset = h('fieldset', { class: 'fieldset' }, h('legend', { text: legend }));
    options.forEach(function (option) {
      var id = 'set-' + name + '-' + option.value;
      var input = h('input', { type: 'radio', name: name, id: id, value: option.value });
      input.checked = current === option.value;
      input.addEventListener('change', function () {
        if (!input.checked) return;
        settings[name] = option.value;
        persistSettings();
        applySettings(settings);
        announce(settingsMessage(name, option.label));
      });
      fieldset.appendChild(h('div', { class: 'radio' },
        input,
        h('label', { for: id }, option.label, h('span', { text: '（' + option.hint + '）' }))
      ));
    });
    return fieldset;
  }

  function settingsMessage(name, label) {
    if (name === 'font') return '字号已改为' + label + '，页面文字已同步调整';
    if (name === 'contrast') return '对比度已改为' + label;
    return '动效已设为' + label;
  }

  function clearAllData() {
    try {
      window.localStorage.removeItem(STORE.settings);
      window.localStorage.removeItem(STORE.steps);
    } catch (err) {
      /* 忽略存储不可用 */
    }
    settings = { font: DEFAULTS.font, contrast: DEFAULTS.contrast, motion: DEFAULTS.motion };
    applySettings(settings);
    var radios = document.querySelectorAll('input[name="font"], input[name="contrast"], input[name="motion"]');
    Array.prototype.forEach.call(radios, function (input) {
      input.checked = input.value === settings[input.name];
    });
  }

  /* --- 初始化 ------------------------------------------------------------ */

  function bindDialog() {
    document.getElementById('clear-cancel').addEventListener('click', function () {
      dialog.close('cancel');
    });
    document.getElementById('clear-confirm').addEventListener('click', function () {
      clearAllData();
      dialog.close('confirm');
    });
    dialog.addEventListener('close', function () {
      var choice = dialog.returnValue;
      dialog.returnValue = '';
      if (lastTrigger) {
        lastTrigger.focus();
        lastTrigger = null;
      }
      if (choice === 'confirm') {
        announce('本机数据已清除，显示设置恢复默认，步骤完成记录已删除');
      }
    });
  }

  function init() {
    applySettings(settings);
    bindDialog();

    skipLink.addEventListener('click', function (event) {
      event.preventDefault();
      main.focus();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && Speech.isSpeaking()) {
        Speech.stop();
        announce('已停止朗读');
      }
    });

    window.addEventListener('hashchange', render);
    window.addEventListener('beforeunload', function () {
      Speech.stop();
    });

    var params = new URLSearchParams(window.location.search);
    var deepTask = params.get('task');
    if (!window.location.hash && deepTask && QX.byId[deepTask]) {
      window.location.replace('#/task/' + encodeURIComponent(deepTask));
      return;
    }
    if (!window.location.hash) {
      window.location.replace('#/home');
      return;
    }
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
