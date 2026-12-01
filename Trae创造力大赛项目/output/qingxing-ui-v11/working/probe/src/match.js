/* 清行校园 · 本地文本匹配
 * 纯前端、无依赖、无网络。评分只看关键词覆盖 + 字符二元组重合度。
 * 结果类型：empty / unique / clarify / fallback / safety
 */
(function (global) {
  'use strict';

  var EMPTY_HINT = '请输入要办理的事情';

  /* 疑问与口头填充成分，先剔除再算覆盖率 */
  var STOP_PHRASES = [
    '什么时候', '什么时间', '在哪儿', '在哪儿办', '怎么办', '怎么弄', '如何办', '在哪里',
    '咋办', '咋', '请问', '我想问', '我想', '想问', '帮我看看', '帮我', '帮忙', '求问',
    '问一下', '看一下', '这个', '那个', '这些', '那些', '关于', '有关', '一下', '什么',
    '要带什么', '带什么', '准备什么', '哪些材料', '什么材料', '找谁', '问谁', '办理', '申请',
    '怎么', '怎样', '如何', '哪里', '在哪', '哪儿', '应该', '我该', '我要', '需要',
    '可以', '能不能', '可不可以', '是不是', '有没有', '想知道', '时间', '地点', '情况',
    '的', '了', '吗', '呢', '啊', '嘛', '呀', '吧', '我', '你', '请', '问', '们'
  ].sort(function (a, b) { return b.length - a.length; });

  var STOP_BIGRAMS = [
    '怎么', '什么', '如何', '哪里', '在哪', '哪儿', '一下', '请问', '可以', '需要',
    '我想', '想问', '帮我', '这个', '那个', '么办', '么弄', '是不', '不是', '有没',
    '没有', '应该', '我该', '我要', '能不', '不能', '咋办'
  ];

  /* 紧急 / 危险 / 即时定位 / 医疗类请求直接安全回退。
   * 注意：110/120/119 只用于“识别”用户输入，禁止出现在任何输出文案里
   * （见《UI 规范 v1.1》附录 B 与 11.B 反模式清单）。 */
  var SAFETY_WORDS = [
    '紧急', '危险', '救命', '急救', '医疗', '受伤', '流血', '晕倒', '晕厥', '摔倒',
    '摔伤', '火灾', '起火', '报警', '定位', '自杀', '自残', '轻生', '呼吸困难',
    '胸痛', '心脏', '中风', '跟踪', '尾随', '猥亵', '欺凌', '被打', '失联',
    '110', '120', '119'
  ];

  var TASKS = [];
  var prepared = false;

  function normalize(text) {
    var s = String(text == null ? '' : text);
    if (typeof s.normalize === 'function') {
      s = s.normalize('NFKC');
    }
    return s.toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, '');
  }

  function stripStop(text) {
    var s = text;
    for (var i = 0; i < STOP_PHRASES.length; i++) {
      if (s.indexOf(STOP_PHRASES[i]) !== -1) {
        s = s.split(STOP_PHRASES[i]).join('');
      }
    }
    return s;
  }

  function bigrams(text) {
    var out = [];
    if (!text) return out;
    if (text.length === 1) return [text];
    for (var i = 0; i < text.length - 1; i++) {
      out.push(text.substr(i, 2));
    }
    return out;
  }

  function prepare() {
    if (prepared) return;
    var all = global.QX && global.QX.tasks ? global.QX.tasks : [];
    all.forEach(function (task) {
      task._titleNorm = normalize(task.title);
      task._keywords = (task.keywords || [])
        .map(normalize)
        .filter(function (k) { return !!k; })
        .sort(function (a, b) { return b.length - a.length; });
      task._text = normalize(
        [task.title, task.category].concat(task.keywords || []).concat([task.summary]).join(' ')
      );
    });
    TASKS = all;
    prepared = true;
  }

  function scoreTask(task, q) {
    var keywords = task._keywords;
    var covered = new Array(q.length);
    var i, j;
    for (i = 0; i < q.length; i++) covered[i] = false;

    keywords.forEach(function (kw) {
      var from = 0;
      var idx;
      while ((idx = q.indexOf(kw, from)) !== -1) {
        for (j = idx; j < idx + kw.length; j++) covered[j] = true;
        from = idx + 1;
      }
    });

    var hit = 0;
    for (i = 0; i < covered.length; i++) {
      if (covered[i]) hit++;
    }
    var coverage = q.length ? hit / q.length : 0;

    var grams = bigrams(q).filter(function (g) {
      return STOP_BIGRAMS.indexOf(g) === -1;
    });
    var gramHit = 0;
    grams.forEach(function (g) {
      if (task._text.indexOf(g) !== -1) gramHit++;
    });
    var bigramScore = grams.length ? gramHit / grams.length : 0;

    var score = 0.75 * coverage + 0.25 * bigramScore;
    if (q === task._titleNorm || keywords.indexOf(q) !== -1) {
      score = 1;
    }
    return {
      task: task,
      score: Math.min(1, score),
      coverage: coverage
    };
  }

  function isSafety(raw) {
    var s = normalize(raw);
    return SAFETY_WORDS.some(function (word) {
      return s.indexOf(word) !== -1;
    });
  }

  function match(rawQuery) {
    prepare();
    var raw = String(rawQuery == null ? '' : rawQuery).trim();

    if (!raw) {
      return { type: 'empty', message: EMPTY_HINT, query: raw };
    }
    if (isSafety(raw)) {
      return { type: 'safety', query: raw, safety: true };
    }

    var q = stripStop(normalize(raw));
    if (!q) {
      return { type: 'fallback', query: raw };
    }

    var ranked = TASKS.map(function (task) {
      return scoreTask(task, q);
    }).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.task.id < b.task.id ? -1 : 1;
    });

    var top = ranked[0];
    var second = ranked[1] || { score: 0, task: null };
    var gap = top.score - second.score;

    if (top.score >= 0.72 && gap >= 0.12) {
      return { type: 'unique', task: top.task, score: top.score, query: raw };
    }

    if (top.score >= 0.5 && second.score >= 0.5 && gap < 0.12) {
      var candidates = ranked.filter(function (item) {
        return item.score >= 0.5;
      }).slice(0, 3);
      return { type: 'clarify', candidates: candidates, query: raw };
    }

    return { type: 'fallback', query: raw, scores: ranked };
  }

  global.QXMatch = {
    match: match,
    normalize: normalize,
    stripStop: stripStop,
    EMPTY_HINT: EMPTY_HINT,
    _prepare: prepare
  };
})(window);
