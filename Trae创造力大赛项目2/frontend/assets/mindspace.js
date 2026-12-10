(() => {
  const app = document.getElementById('app');
  const modules = [
    { id: 'concept', name: '基础概念', shape: 'circle', count: 4 },
    { id: 'method', name: '方法算法', shape: 'hex', count: 5 },
    { id: 'theory', name: '理论定理', shape: 'diamond', count: 3 },
    { id: 'model', name: '模型架构', shape: 'triangle', count: 2 },
    { id: 'tool', name: '工具框架', shape: 'square', count: 1 },
    { id: 'person', name: '人物里程碑', shape: 'star', count: 1 }
  ];
  /* 星图数据由 POST /api/graph 运行时提供，不再内置写死节点 */
  let nodes = [];
  let edges = []; // [from, to, type, desc]
  let graphMeta = null; // { source: 'cache' | 'generated', createdAt: ISO 字符串 }
  const defaultState = { page: 'home', view: 'map', selected: '', selectedEdge: null, activeTab: '详情', filter: '', theme: '深度学习基础' };
  let state = { ...defaultState };
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let sheetSnap = 64;
  let sheetCollapsed = false;
  let chatMessages = [];
  let chatDisclaimerDismissed = false;
  let chatTurns = 0;
  let chatPending = false;
  let chatRequestId = 0;
  let memoryHistory = [];

  const icon = (name, size = 18) => {
    const paths = {
      planet: '<circle cx="12" cy="12" r="5.5"/><ellipse cx="12" cy="12" rx="10" ry="4.1" transform="rotate(-27 12 12)"/>',
      search: '<circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4.5 4.5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2M7 4 4 7m13-3 3 3"/>',
      share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.5-4.4m-7.5 7 7.5 4.4"/>',
      home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',
      list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      minus: '<path d="M5 12h14"/>',
      fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/>',
      close: '<path d="m6 6 12 12M18 6 6 18"/>',
      arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
      back: '<path d="m15 18-6-6 6-6"/>',
      send: '<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
      warning: '<path d="M10.3 3.9 1.8 18.4A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/>',
      copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
      filter: '<path d="M4 5h16M7 12h10m-7 7h4"/>',
      chevron: '<path d="m7 10 5 5 5-5"/>',
      grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 11 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z"/>',
      book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Z"/><path d="M4 17a2 2 0 0 1 2-2h14"/>',
      upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/>',
      timeline: '<path d="M3 7h18M3 17h18M7 4v6m10 4v6"/><circle cx="7" cy="7" r="2"/><circle cx="17" cy="17" r="2"/>',
      arrowDown: '<path d="M12 4v15m-6-6 6 6 6-6"/>',
      listView: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>',
      lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
      eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
      chart: '<path d="M4 19V5m0 14h17M8 15l4-5 3 2 5-7"/>',
      flame: '<path d="M12 3c.5 3 2.6 4.4 4.1 6.4 1.2 1.6 1.9 3.2 1.9 5.1A6 6 0 0 1 12 20.5 6 6 0 0 1 6 14.5c0-1.7.8-3 1.8-4.1.1 1.5.7 2.4 1.6 2.8C9.6 10 10.3 6.4 12 3Z"/><path d="M12 12.6c1 1.1 1.7 2.1 1.7 3.3a1.7 1.7 0 0 1-3.4 0c0-1.2.7-2.2 1.7-3.3Z"/>',
      orbit: '<circle cx="12" cy="12" r="9" stroke-opacity=".3"/><path d="M21 12a9 9 0 0 0-9-9"/>',
      pending: '<circle cx="12" cy="12" r="8"/>',
      trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
    };
    return `<svg class="ui-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.sparkle}</svg>`;
  };
  const shapeMark = (moduleId, size = 12) => {
    const m = modules.find(x => x.id === moduleId) || modules[0];
    return `<span class="module-shape shape-${m.shape} module-${m.id}" style="width:${size}px;height:${size}px" aria-hidden="true"></span>`;
  };
  function makeModuleNode(node, extraClass = '') {
    const mod=moduleOf(node.module);
    const button=document.createElement('button');
    button.type='button';
    button.className=`star-node shape-${mod.shape} module-${mod.id} ${node.size} ${extraClass}`.trim();
    if (node.x !== undefined) button.style.left=`${node.x}%`;
    if (node.y !== undefined) button.style.top=`${node.y}%`;
    button.setAttribute('aria-label',`${node.name} · ${mod.name}`);
    button.dataset.node=node.id;
    const glyph=document.createElement('span'); glyph.className=`module-shape shape-${mod.shape}`; button.append(glyph);
    return button;
  }
  const moduleOf = id => modules.find(m => m.id === id) || modules[0];
  /** 关系类型白名单：前 6 个为当前枚举，后 3 个兼容历史缓存 */
  const RELATION_TYPES = ['前置', '依赖', '实现', '应用', '影响', '相关', '组成', '演进', '对比'];
  const moduleColor = id => ({concept:'#8B7CFF',method:'#38E1D6',theory:'#FFB547',model:'#FF7AC6',tool:'#5BE49B',person:'#4FA8FF'}[id] || '#8B7CFF');
  const selectedNode = () => nodes.find(n => n.id === state.selected) || nodes[0] || null;
  const nodeById = id => nodes.find(n => n.id === id) || nodes[0] || { id: '', name: '', module: 'concept', x: 50, y: 50, summary: '' };
  /** 追问上下文里的节点核心要点：概要 + 所属模块 + 直接关联 */
  function nodeContextPoints(node) {
    const points = [node.summary, `所属模块：${moduleOf(node.module).name}`];
    const related = [];
    edges.forEach(([a, b, type]) => {
      if (a === node.id || b === node.id) related.push(`直接关联：${nodeById(a === node.id ? b : a).name}（${type}）`);
    });
    return [...points, ...related.slice(0, 4)].slice(0, 6);
  }
  const escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
  /**
   * 统一的 Markdown 子集渲染：问答页 / 星球页追问 / 最近对话回看共用。
   * 先整体 HTML 转义再渲染加粗、标题、有序/无序列表、行内代码与代码块，杜绝注入。
   */
  function renderMarkdown(text) {
    const codeBlocks = [];
    let escaped = escapeHtml(String(text == null ? '' : text));
    escaped = escaped.replace(/```[ \t]*[\w-]*\r?\n([\s\S]*?)```/g, (match, code) => {
      codeBlocks.push(`<pre><code>${code.replace(/\r?\n$/, '')}</code></pre>`);
      return `\u0000${codeBlocks.length - 1}\u0000`;
    });
    const inline = value => value
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    const out = [];
    let listTag = '';
    let paragraph = [];
    const flushParagraph = () => { if (paragraph.length) { out.push(`<p>${inline(paragraph.join('<br>'))}</p>`); paragraph = []; } };
    const flushList = () => { if (listTag) { out.push(`</${listTag}>`); listTag = ''; } };
    const startList = tag => { if (listTag !== tag) { flushList(); out.push(`<${tag}>`); listTag = tag; } };
    escaped.split(/\r?\n/).forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) { flushParagraph(); flushList(); return; }
      const codeRef = trimmed.match(/^\u0000(\d+)\u0000$/);
      if (codeRef) { flushParagraph(); flushList(); out.push(codeBlocks[Number(codeRef[1])] || ''); return; }
      const heading = trimmed.match(/^(#{1,6})[ \t]+(.+)$/);
      if (heading) {
        flushParagraph(); flushList();
        const level = Math.min(6, heading[1].length + 2);
        out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
        return;
      }
      const bullet = trimmed.match(/^[-*][ \t]+(.+)$/);
      if (bullet) { flushParagraph(); startList('ul'); out.push(`<li>${inline(bullet[1])}</li>`); return; }
      const ordered = trimmed.match(/^\d+[.)][ \t]+(.+)$/);
      if (ordered) { flushParagraph(); startList('ol'); out.push(`<li>${inline(ordered[1])}</li>`); return; }
      flushList();
      paragraph.push(trimmed);
    });
    flushParagraph();
    flushList();
    return `<div class="md-body">${out.join('')}</div>`;
  }
  /** 所有助手回答（问答页实时回答、最近对话回看、星球页追问）统一走这里渲染 */
  const renderAssistantReply = text => renderMarkdown(text);
  function renderMobileGraph() {
    document.querySelectorAll('.sphere-canvas-wrap .star-node[data-node]').forEach(button=>{const node=nodeById(button.dataset.node);button.style.left=`${node.x}%`;button.style.top=`${node.y}%`;});
    document.querySelectorAll('.sphere-canvas-wrap .edge-group[data-edge]').forEach(group=>{const [a,,b]=edges[Number(group.dataset.edge)]||[];if(!a||!b)return;const start=nodeById(a),end=nodeById(b),cx=(start.x+end.x)/2,cy=(start.y+end.y)/2-Math.abs(start.x-end.x)*.06;const d=`M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`;group.querySelectorAll('path').forEach(path=>path.setAttribute('d',d));});
  }

  function getHistory() {
    try {
      const rows = JSON.parse(localStorage.getItem('mindspace-history') || '[]');
      const fresh = rows.filter(item => !item.savedAt || Date.now() - item.savedAt < 30 * 24 * 60 * 60 * 1000).slice(0,5);
      if (fresh.length !== rows.length) localStorage.setItem('mindspace-history', JSON.stringify(fresh));
      return fresh;
    } catch { return memoryHistory.filter(item => !item.savedAt || Date.now() - item.savedAt < 30 * 24 * 60 * 60 * 1000).slice(0,5); }
  }
  function saveHistory(title = state.theme, type = '知识星球', count = 0) {
    const previous = getHistory().find(item => item.title === title && item.type === type);
    const list = getHistory().filter(item => item.title !== title || item.type !== type);
    const fallbackCount = type === '科研时光机' ? timelineData.length : nodes.length;
    const nodeCount = Number(count) > 0 ? Number(count) : (previous && Number(previous.count) > 0 ? Number(previous.count) : fallbackCount);
    list.unshift({ title, type, count: nodeCount, when: '刚刚', savedAt: Date.now() });
    memoryHistory = list.slice(0,5);
    try { localStorage.setItem('mindspace-history', JSON.stringify(memoryHistory)); } catch { /* Keep current session usable without storage. */ }
  }
  /** 记录每个主题最近选中的节点 id，供分享链接与「我的」页还原 */
  function rememberNodePick(nodeId) {
    if (!nodeId || !state.theme) return;
    try {
      const map = JSON.parse(localStorage.getItem('mindspace-node-picks') || '{}') || {};
      delete map[state.theme];
      map[state.theme] = nodeId;
      const keys = Object.keys(map);
      if (keys.length > 12) keys.slice(0, keys.length - 12).forEach(key => delete map[key]);
      localStorage.setItem('mindspace-node-picks', JSON.stringify(map));
    } catch { /* 存储不可用时不影响浏览 */ }
  }
  function recallNodePick(topic) {
    if (!topic) return '';
    try {
      const map = JSON.parse(localStorage.getItem('mindspace-node-picks') || '{}') || {};
      return typeof map[topic] === 'string' ? map[topic] : '';
    } catch { return ''; }
  }
  function toast(message, error = false) {
    document.querySelector('.toast')?.remove();
    const el = document.createElement('div');
    el.className = `toast${error ? ' error is-sticky' : ''}`;
    el.setAttribute('role', error ? 'alert' : 'status');
    el.textContent = message;
    document.body.append(el);
    if (error) {
      el.tabIndex = 0;
      el.setAttribute('aria-label', `${message}，点击关闭`);
      const dismiss = () => el.remove();
      el.addEventListener('click', dismiss);
      el.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); dismiss(); } });
      return;
    }
    window.setTimeout(() => el.remove(), 4000);
  }
  const ERROR_CODES = {
    E_TIMEOUT: '生成超时，请重试或换个主题',
    E_SCHEMA: '生成结果格式异常，请重试',
    E_EMPTY: '未提取到可用知识点，请换个主题或补充资料',
    E_RATE_LIMIT: '请求过于频繁，请稍后再试',
    E_PDF_UNSUPPORTED: '仅支持 PDF 文件',
    E_PDF_TOO_LARGE: '文件超出限制（≤10MB、≤30 页）',
    E_PDF_SCANNED: '暂不支持扫描型 PDF，请使用主题输入或粘贴文本',
    E_PDF_ENCRYPTED: '无法读取加密 PDF，请移除密码后重试',
    E_PDF_EMPTY: '未提取到可用文本，请更换文件或使用主题输入',
    E_NETWORK: '网络异常，请检查连接后重试'
  };
  /* ---------------- 星图数据：POST /api/graph ---------------- */
  const GRAPH_ENDPOINT = '/api/graph';
  const GRAPH_DEFAULT_TOPIC = '深度学习基础';
  const GRAPH_TIMEOUT_MS = 150 * 1000; // 两步各 45s，失败仅重试该步
  const GRAPH_STEP_ONE_MS = 15 * 1000; // 单次请求内，第一步（节点）通常先完成
  const GRAPH_REASSURE_AT = 30;
  const GRAPH_STAGES = [
    { label: '生成知识节点', copy: '正在生成知识节点…' },
    { label: '生成关系与详情', copy: '正在生成关系与详情…' },
    { label: '校验结构', copy: '正在校验星图结构…' },
    { label: '渲染星图', copy: '正在渲染星图…' }
  ];
  const CATEGORY_TO_MODULE = { '基础概念': 'concept', '方法算法': 'method', '理论定理': 'theory', '模型架构': 'model', '工具框架': 'tool', '人物里程碑': 'person' };
  let graphStage = 0;
  let graphElapsed = 0;
  let graphTimer = null;
  let graphRequestSeq = 0;
  let graphController = null;
  let graphError = null;

  /* ---------------- 时间轴数据：POST /api/timeline ---------------- */
  const TIMELINE_ENDPOINT = '/api/timeline';
  const TIMELINE_DEFAULT_TOPIC = '深度学习基础';
  const TIMELINE_TIMEOUT_MS = 150 * 1000;
  const TIMELINE_STEP_ONE_MS = 15 * 1000;
  const TIMELINE_REASSURE_AT = 30;
  const TIMELINE_STAGES = [
    { label: '生成事件清单', copy: '正在生成事件清单…' },
    { label: '补全事件详情', copy: '正在补全事件详情…' },
    { label: '校验结构', copy: '正在校验时间轴结构…' },
    { label: '渲染时间轴', copy: '正在渲染时间轴…' }
  ];
  let timelineData = [];
  let timelineMeta = null; // { source: 'cache' | 'generated', createdAt: ISO 字符串 }
  let timelineFocus = '';
  let timelineHighlightIndex = -1;
  let timelineActiveIndex = 0;
  let timelineError = null;
  let timelineStatus = 'ready'; // generating | ready | error
  let timelineStage = 0;
  let timelineElapsed = 0;
  let timelineTimer = null;
  let timelineRequestSeq = 0;
  let timelineController = null;

  let readOnlyView = false;
  let activeMode = 'degraded';
  let lastShellActive = '';
  let forceRelationEmpty = false;
  let sphereFitDone = false;
  let mapViewState = null;
  let legendView = null;
  let detailCollapsed = false;
  let bannerDismissed = false;
  let pendingFit = false;
  const TAB_PARAM = { '详情': 'detail', '关联': 'links', '追问': 'chat' };
  const TAB_FROM_PARAM = { detail: '详情', links: '关联', chat: '追问' };
  const queryParam = name => new URLSearchParams(location.search).get(name);
  function syncSphereUrl() {
    if (document.body.dataset.page !== 'sphere' && document.body.dataset.page !== 'list') return;
    const params = new URLSearchParams(location.search);
    if (state.theme) params.set('topic', state.theme); else params.delete('topic');
    params.set('view', state.view === 'list' ? 'list' : 'graph');
    const tab = TAB_PARAM[state.activeTab];
    if (tab && tab !== 'detail') params.set('tab', tab); else params.delete('tab');
    if (state.selected) params.set('node', state.selected); else params.delete('node');
    const qs = params.toString();
    try { if (location.protocol !== 'file:') history.replaceState(null, '', qs ? '?' + qs : location.pathname); } catch {}
  }
  /**
   * 统一的节点选中入口：画布点击、列表行、关联条目、相关概念、键盘导航、双击聚焦都汇聚到这里。
   * 末尾统一把 view 与 node 写回地址栏（replaceState，不刷新页面）。
   */
  function selectNode(id, options = {}, extra = {}) {
    if (!id || !nodes.some(node => node.id === id)) return false;
    if (extra.reveal && detailCollapsed) { detailCollapsed = false; pendingFit = true; }
    state.selected = id;
    state.selectedEdge = extra.edge == null ? null : extra.edge;
    if (extra.keepTab) { /* 保留当前标签页 */ } else state.activeTab = '详情';
    rememberNodePick(id);
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    if (extra.snap != null) sheetSnap = extra.snap;
    else if (mobile && !extra.keepTab) sheetSnap = 64;
    renderSphere(state.view, options);
    syncSphereUrl();
    if (extra.focus && (extra.focus === 'always' || mobile)) requestAnimationFrame(() => focusNode(id));
    return true;
  }
  function syncPageUrl(page, view) {
    const files = { home: 'index.html', map: 'knowledge-sphere.html', list: 'knowledge-sphere.html?view=list', timeline: 'timeline.html', profile: 'profile.html', agent: 'index.html?view=agent' };
    const file = page === 'list' || view === 'list' ? files.list : files[page];
    if (!file) return;
    try { if (location.protocol !== 'file:') history.replaceState(null, '', file); } catch {}
  }
  function errorBlockMarkup(code = 'E_TIMEOUT', message = '') {
    const key = ERROR_CODES[code] ? code : 'E_TIMEOUT';
    const text = message || ERROR_CODES[key];
    return `<section class="state-error" role="alert" data-error-code="${escapeHtml(String(code || key))}"><p class="state-error-head"><span class="state-error-icon">${icon('warning',20)}</span><strong class="state-error-title">${escapeHtml(text)}</strong></p><button type="button" class="button secondary state-error-retry" data-action="retry">重试</button></section>`;
  }
  function emptyStateMarkup(variant = 'initial') {
    const presets = {
      initial: { title: '探索知识的无限连接', copy: '输入一个主题，或上传课程 PDF', action: '试试深度学习', actionName: 'try-topic' },
      search: { title: '没有找到相关知识点', copy: '换个关键词，或缩短主题范围' },
      relation: { title: '这个知识点暂时没有关联', action: '重新生成关联', actionName: 'retry-relations' }
    };
    const preset = presets[variant] || presets.initial;
    return `<section class="state-empty" data-empty-variant="${variant}"><span class="state-orb" aria-hidden="true"><i></i><i></i><i></i></span><p class="state-empty-title">${escapeHtml(preset.title)}</p>${preset.copy ? `<p class="state-empty-copy">${escapeHtml(preset.copy)}</p>` : ''}${preset.action ? `<button type="button" class="button primary state-empty-action" data-action="${preset.actionName}">${escapeHtml(preset.action)}</button>` : ''}</section>`;
  }
  function skeletonCardsMarkup(count = 4) {
    return `<div class="skeleton-list" aria-hidden="true">${Array.from({ length: count }, () => `<span class="skeleton-card"><i class="skeleton skeleton-dot"></i><span class="skeleton-lines"><i class="skeleton skeleton-line is-wide"></i><i class="skeleton skeleton-line"></i></span></span>`).join('')}</div>`;
  }
  function skeletonNodesMarkup(count = 3) {
    return `<div class="skeleton-nodes" aria-hidden="true">${Array.from({ length: count }, () => `<span class="skeleton-node"><i class="skeleton skeleton-dot is-lg"></i><i class="skeleton skeleton-line"></i><i class="skeleton skeleton-line is-short"></i></span>`).join('')}</div>`;
  }
  function demoMarksMarkup() {
    return `<span class="demo-stripes" aria-hidden="true"></span><span class="demo-badge">演示数据</span>`;
  }
  function progressMarkup() {
    return `<section class="gen-progress" role="status" aria-live="polite" data-od-id="generation-progress"><div class="gen-stages">${GRAPH_STAGES.map((stage,index)=>`<span class="gen-stage is-pending" data-stage="${index}"><i class="gen-track"></i><span class="gen-icon"><i class="gen-icon-pending">${icon('pending',16)}</i><i class="gen-icon-current">${icon('orbit',16)}</i><i class="gen-icon-done">${icon('check',16)}</i></span><span class="gen-label">${stage.label}</span></span>`).join('')}</div><p class="gen-copy">${GRAPH_STAGES[0].copy}</p></section>`;
  }
  function paintProgress() {
    const root = document.querySelector('.gen-progress');
    if (!root) return;
    root.querySelectorAll('.gen-stage').forEach((el, i) => {
      el.classList.toggle('is-done', i < graphStage);
      el.classList.toggle('is-current', i === graphStage);
      el.classList.toggle('is-pending', i > graphStage);
    });
    const copy = root.querySelector('.gen-copy');
    if (copy) {
      const base = graphElapsed >= GRAPH_REASSURE_AT ? '这个主题内容较多，仍在生成中…' : GRAPH_STAGES[Math.min(graphStage, GRAPH_STAGES.length - 1)].copy;
      copy.textContent = `生成中 · ${base}（已等待 ${graphElapsed} 秒）`;
    }
  }
  function moduleForCategory(category) {
    if (CATEGORY_TO_MODULE[category]) return CATEGORY_TO_MODULE[category];
    const matched = modules.find(m => m.name === category || m.id === category);
    return matched ? matched.id : 'concept';
  }
  /** 把接口返回的 graph 映射为页面渲染所需结构，并按类别分布计算节点坐标 */
  function buildGraphData(payload) {
    const rawNodes = (Array.isArray(payload.nodes) ? payload.nodes : []).filter(n => n && typeof n.id === 'string' && n.id.trim());
    const ids = new Set(rawNodes.map(n => n.id));
    const rawEdges = (Array.isArray(payload.edges) ? payload.edges : []).filter(e => e && typeof e.from === 'string' && typeof e.to === 'string' && ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
    const degree = new Map(rawNodes.map(n => [n.id, 0]));
    rawEdges.forEach(e => { degree.set(e.from, degree.get(e.from) + 1); degree.set(e.to, degree.get(e.to) + 1); });
    const ranked = [...rawNodes].sort((a, b) => degree.get(b.id) - degree.get(a.id));
    const core = ranked[0];
    const rest = ranked.slice(1);
    const groups = new Map();
    rest.forEach(n => { const key = moduleForCategory(n.category); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(n); });
    const positions = new Map();
    if (core) positions.set(core.id, { x: 50, y: 50 });
    const total = rest.length || 1;
    let cursor = -Math.PI / 2;
    [...groups.entries()].forEach(([, items], groupIndex) => {
      const span = Math.max(0.55, (items.length / total) * Math.PI * 2);
      items.forEach((n, i) => {
        const angle = cursor + span * ((i + 0.5) / items.length);
        const ring = 24 + (i % 2) * 9 + (groupIndex % 2) * 3;
        positions.set(n.id, { x: 50 + Math.cos(angle) * ring, y: 50 + Math.sin(angle) * ring * 0.82 });
      });
      cursor += span + 0.16;
    });
    const mappedNodes = rawNodes.map(n => {
      const spot = positions.get(n.id) || { x: 50, y: 50 };
      const linkCount = degree.get(n.id) || 0;
      return {
        id: n.id,
        name: typeof n.name === 'string' && n.name.trim() ? n.name.trim() : n.id,
        module: moduleForCategory(n.category),
        x: Math.max(6, Math.min(94, spot.x)),
        y: Math.max(8, Math.min(92, spot.y)),
        size: core && n.id === core.id ? 'core' : linkCount >= 3 ? 'major' : '',
        summary: typeof n.intro === 'string' ? n.intro.trim() : '',
        keyPoints: (Array.isArray(n.keyPoints) ? n.keyPoints : []).filter(p => typeof p === 'string' && p.trim()).slice(0, 5),
        prerequisites: (Array.isArray(n.prerequisites) ? n.prerequisites : []).filter(p => typeof p === 'string' && p.trim()).map(p => p.trim()),
        sources: (Array.isArray(n.sources) ? n.sources : []).filter(s => s && typeof s.title === 'string' && s.title.trim()).map(s => ({
          title: s.title.trim(),
          author: typeof s.author === 'string' ? s.author.trim() : '',
          year: s.year,
          verified: s.verified === true
        }))
      };
    });
    const mappedEdges = rawEdges.map(e => [
      e.from,
      e.to,
      typeof e.type === 'string' && e.type.trim() ? e.type.trim() : '相关',
      typeof e.desc === 'string' ? e.desc.trim() : ''
    ]);
    return { nodes: mappedNodes, edges: mappedEdges, coreId: core ? core.id : '' };
  }
  function graphDateLabel(meta) {
    if (!meta || !meta.createdAt) return '';
    const date = new Date(meta.createdAt);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function applyGraphData(graph, meta) {
    const built = buildGraphData(graph);
    if (!built.nodes.length) throw new Error('这个主题暂时没有可用的知识节点');
    nodes = built.nodes;
    edges = built.edges;
    graphMeta = meta;
    if (!nodes.some(n => n.id === state.selected)) state.selected = built.coreId || nodes[0].id;
    state.selectedEdge = null;
    state.filter = '';
    zoom = 1; panX = 0; panY = 0;
    sphereFitDone = false;
    pendingFit = true;
    detailCollapsed = false;
    const nodeParam = queryParam('node');
    if (nodeParam) {
      const byId = nodes.find(n => n.id === nodeParam);
      const byName = byId || nodes.find(n => n.name === nodeParam);
      if (byName) state.selected = byName.id;
    }
    const tabParam = TAB_FROM_PARAM[queryParam('tab')];
    if (tabParam && !readOnlyView) state.activeTab = tabParam;
  }
  function stopGraphTimer() { if (graphTimer) { window.clearInterval(graphTimer); graphTimer = null; } }
  /* ---------------- 异步生成任务：jobId 存 sessionStorage，切页后可恢复查询 ---------------- */
  const JOB_STORE_KEY = 'mindspace-jobs';
  const JOB_RESUME_MS = 10 * 60 * 1000;
  function readJobStore() {
    try { return JSON.parse(sessionStorage.getItem(JOB_STORE_KEY) || '{}') || {}; } catch { return {}; }
  }
  function writeJob(type, jobId, topic) {
    const all = readJobStore();
    all[type] = { jobId, topic, at: Date.now() };
    try { sessionStorage.setItem(JOB_STORE_KEY, JSON.stringify(all)); } catch {}
  }
  function clearJob(type) {
    const all = readJobStore();
    if (!all[type]) return;
    delete all[type];
    try { sessionStorage.setItem(JOB_STORE_KEY, JSON.stringify(all)); } catch {}
  }
  function reusableJob(type, topic) {
    const entry = readJobStore()[type];
    if (!entry || !entry.jobId || entry.topic !== topic) return null;
    if (Date.now() - (entry.at || 0) > JOB_RESUME_MS) return null;
    return entry;
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  /**
   * 轮询生成任务：每 2 秒查询一次状态，done 返回完整结果，error 抛出可读错误。
   * 总等待上限与同步版本一致（150 秒），超时按 AbortError 处理。
   */
  async function pollGenerationJob(type, jobId, signal, onTick) {
    const statusUrl = type === 'graph' ? '/api/graph/status' : '/api/timeline/status';
    const deadline = Date.now() + (type === 'graph' ? GRAPH_TIMEOUT_MS : TIMELINE_TIMEOUT_MS);
    while (Date.now() < deadline) {
      await wait(2000);
      if (signal && signal.aborted) {
        const aborted = new Error('aborted');
        aborted.name = 'AbortError';
        throw aborted;
      }
      const response = await fetch(`${statusUrl}?jobId=${encodeURIComponent(jobId)}`, { cache: 'no-store', signal });
      const body = await response.json().catch(() => null);
      if (!body) throw new TypeError('bad status response');
      if (body.status === 'done') return body;
      if (body.status === 'error') {
        const failure = new Error(body.message || '这个主题暂时生成失败，换个说法或稍后再试');
        failure.code = body.code || 'GEN_FAILED';
        throw failure;
      }
      if (typeof onTick === 'function') onTick(body);
    }
    const timeout = new Error('timeout');
    timeout.name = 'AbortError';
    throw timeout;
  }
  /**
   * 真实生成流程：POST /api/graph。四步进度随请求阶段推进，60 秒未返回即失败。
   * options.force 绕过缓存重新生成；options.keepGraph 失败时保留旧图谱；options.readOnly 只读分享。
   */
  async function loadSphereGraph(topicInput, options = {}) {
    const topic = Array.from(String(topicInput == null ? '' : topicInput).trim()).slice(0, 80).join('') || GRAPH_DEFAULT_TOPIC;
    const readOnly = Boolean(options.readOnly);
    const renderMode = options.renderMode || 'ready';
    const keepGraph = Boolean(options.keepGraph) && nodes.length > 0;
    const seq = ++graphRequestSeq;
    stopGraphTimer();
    if (graphController) { try { graphController.abort(); } catch {} }
    graphError = null;
    graphStage = 0;
    graphElapsed = 0;
    state.theme = topic;
    forceRelationEmpty = false;
    activeMode = 'generating';
    document.body.classList.add('is-generating');
    renderSphere(readOnly ? 'map' : (state.view === 'list' ? 'list' : 'map'), { mode: 'generating', readOnly });
    paintProgress();
    graphTimer = window.setInterval(() => {
      if (seq !== graphRequestSeq) { stopGraphTimer(); return; }
      graphElapsed += 1;
      // 单次请求内无法收到步骤事件：第一步（节点）通常先完成，按经验时长推进到第二步
      if (graphElapsed >= GRAPH_STEP_ONE_MS / 1000 && graphStage === 0) graphStage = 1;
      if (graphElapsed >= GRAPH_TIMEOUT_MS / 1000) { stopGraphTimer(); try { graphController?.abort(); } catch {} }
      paintProgress();
    }, 1000);
    const controller = new AbortController();
    graphController = controller;
    const onJobTick = (state) => {
      if (seq !== graphRequestSeq) return;
      if (typeof state.elapsed === 'number') graphElapsed = state.elapsed;
      if (state.stage === 'details') graphStage = Math.max(graphStage, 1);
      else if (state.stage === 'verify') graphStage = Math.max(graphStage, 2);
      paintProgress();
    };
    try {
      /* 有未过期的同主题任务（切页/刷新回来）时直接续查，避免重复生成 */
      const resumed = options.force ? null : reusableJob('graph', topic);
      let data;
      if (resumed) {
        data = await pollGenerationJob('graph', resumed.jobId, controller.signal, onJobTick);
      } else {
        const response = await fetch(GRAPH_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options.force ? { topic, force: true } : { topic }),
          signal: controller.signal
        });
        data = await response.json().catch(() => null);
        if (seq !== graphRequestSeq) return;
        if (!response.ok || !data || !data.ok) {
          const failure = new Error((data && data.message) || '这个主题暂时生成失败，换个说法或稍后再试');
          failure.code = (data && data.code) || (response.status === 429 ? 'RATE_LIMIT' : response.status === 400 ? 'INVALID_TOPIC' : 'GEN_FAILED');
          throw failure;
        }
        if (data.status === 'pending' && data.jobId) {
          writeJob('graph', data.jobId, topic);
          data = await pollGenerationJob('graph', data.jobId, controller.signal, onJobTick);
        }
      }
      if (seq !== graphRequestSeq) return;
      if (!data || !data.ok || !data.graph) {
        const failure = new Error((data && data.message) || '这个主题暂时生成失败，换个说法或稍后再试');
        failure.code = (data && data.code) || 'GEN_FAILED';
        throw failure;
      }
      clearJob('graph');
      graphStage = 2;
      paintProgress();
      if (data.graph.topic && String(data.graph.topic).trim()) state.theme = String(data.graph.topic).trim();
      applyGraphData(data.graph, {
        source: data.source === 'cache' ? 'cache' : 'generated',
        createdAt: data.cachedAt || data.createdAt || new Date().toISOString()
      });
      graphStage = 3;
      paintProgress();
      if (!readOnly) saveHistory(state.theme, '知识星球', nodes.length);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (seq !== graphRequestSeq) return;
      stopGraphTimer();
      document.body.classList.remove('is-generating');
      graphStage = GRAPH_STAGES.length;
      activeMode = renderMode;
      renderSphere(readOnly ? 'map' : (state.view === 'list' ? 'list' : 'map'), { mode: renderMode, readOnly });
      if (!readOnly) syncSphereUrl();
    } catch (error) {
      if (seq !== graphRequestSeq) return;
      stopGraphTimer();
      document.body.classList.remove('is-generating');
      clearJob('graph');
      const aborted = Boolean(error && error.name === 'AbortError');
      const message = aborted
        ? '生成超时，请重试或换个主题'
        : error instanceof TypeError
          ? '网络异常，请检查连接后重试'
          : (error && error.message ? error.message : '这个主题暂时生成失败，换个说法或稍后再试');
      if (keepGraph) {
        activeMode = 'ready';
        renderSphere(state.view === 'list' ? 'list' : 'map', { mode: 'ready', readOnly });
        toast(message, true);
        return;
      }
      graphError = { code: (error && error.code) || (aborted ? 'E_TIMEOUT' : 'GEN_FAILED'), message };
      activeMode = 'error';
      renderSphere(state.view === 'list' ? 'list' : 'map', { mode: 'error', readOnly });
    } finally {
      if (seq === graphRequestSeq) { stopGraphTimer(); graphController = null; }
    }
  }
  function bindStateActions() {
    document.querySelectorAll('[data-action="try-topic"]').forEach(el => el.addEventListener('click', () => { location.href = `knowledge-sphere.html?topic=${encodeURIComponent('深度学习')}`; }));
    document.querySelectorAll('[data-action="retry-relations"]').forEach(el => el.addEventListener('click', () => { loadSphereGraph(state.theme, { force: true, keepGraph: true }); }));
  }
  function shell(content, options = {}) {
    const { active = '', readOnly = false, minimal = false, title = '知境 AI · 探索知识的无限连接' } = options;
    if (lastShellActive && lastShellActive !== active) document.querySelectorAll('.toast').forEach(el => el.remove());
    lastShellActive = active;
    document.title = title;
    let visitorName = '访客';
    try {
      const account = JSON.parse(localStorage.getItem('mindspace-user') || 'null');
      const savedName = typeof account === 'string' ? account : account?.displayName || account?.username || account?.name;
      visitorName = String(savedName || localStorage.getItem('mindspace-username') || '').trim() || '访客';
    } catch {}
    const navItems = [
      ['home', 'index.html', '首页', 'home'],
      ['sphere', 'knowledge-sphere.html', '知识星球', 'planet'],
      ['agent', 'index.html?view=agent', 'AI 问答', 'sparkle'],
      ['timeline', 'timeline.html', '科研时光机', 'clock'],
      ['profile', 'profile.html', '我的', 'user']
    ];
    const nav = readOnly || minimal ? '' : `<nav class="main-nav" aria-label="主导航">${navItems.map(([key, href, label, symbol]) => `<a class="nav-link${active === key ? ' active' : ''}" href="${href}" data-nav-page="${key}"${active === key ? ' aria-current="page"' : ''}>${icon(symbol,16)}${label}</a>`).join('')}</nav>`;
    const actions = minimal ? '' : readOnly ? `<div class="top-actions share-top-actions"><span class="share-chip">只读分享</span><a class="share-open" href="index.html">在知境 AI 中打开</a></div>` : `<div class="top-actions"><button class="icon-button topbar-help" type="button" aria-label="帮助" title="使用帮助" data-action="help">${icon('info',20)}</button><span class="visitor" title="访客模式 · 无需登录 · 生成结果保留 30 天"><span class="visitor-dot">${icon('user',13)}</span><span class="visitor-label">${escapeHtml(visitorName)}</span></span></div>`;
    const bottomTabs = minimal ? '' : `<nav class="mobile-tabs" aria-label="底部导航">${[
      ['home', 'index.html', '首页', 'home'],
      ['sphere', 'knowledge-sphere.html', '星球', 'planet'],
      ['agent', 'agent.html', '问答', 'sparkle'],
      ['timeline', 'timeline.html', '时光机', 'clock'],
      ['profile', 'profile.html', '我的', 'user']
    ].map(([key, href, label, symbol]) => `<a href="${href}" class="${active === key ? 'active' : ''}" data-nav="${key}"${active === key ? ' aria-current="page"' : ''}>${icon(symbol,20)}<span>${label}</span></a>`).join('')}</nav>`;
    app.innerHTML = `<div class="shell"><header class="topbar ${minimal?'minimal-header':''}" data-od-id="topbar"><a class="brand" href="agent.html" aria-label="打开知境 AI Agent" data-nav="agent" data-od-id="brand-agent"><span class="brand-mark">${icon('planet',20)}</span><span class="brand-copy"><strong>知境 AI</strong><small>${active==='sphere'?'探索知识的无限可能':'MINDSPACE AI'}</small>${active==='home'?'<small class="brand-sub-mobile">探索知识的无限可能</small>':''}</span></a>${nav}${actions}</header>${content}${bottomTabs}</div>`;
    bindGlobal();
  }
  function addDataIds() {
    document.querySelectorAll('h1,h2,h3,button,a,input,textarea,select,form,.panel,.module-card').forEach((el,index)=>{
      if(el.hasAttribute('data-od-id')) return;
      const raw=el.getAttribute('aria-label')||el.textContent||el.getAttribute('placeholder')||el.getAttribute('name')||`${el.tagName}-${index}`;
      const id=raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,48)||`${el.tagName.toLowerCase()}-${index}`;
      el.dataset.odId=`${id}-${index}`;
    });
  }
  function bindGlobal() {
    addDataIds();
    document.querySelectorAll('[data-nav="agent"]').forEach(el => el.addEventListener('click', event => { event.preventDefault(); renderAgent(); }));
    document.querySelectorAll('[data-nav-page]').forEach(el => el.addEventListener('click', event => {
      const target = el.dataset.navPage;
      if (target === 'agent') return;
      event.preventDefault();
      if (document.body.dataset.page === target) return;
      if (target === 'timeline') go('timeline');
      else if (target === 'profile') go('profile');
      else if (target === 'sphere') go('map');
      else go('home');
    }));
    document.querySelectorAll('[data-action="help"]').forEach(el => el.addEventListener('click', () => toast('使用帮助：输入主题生成知识星球，或穿越到科研时光机浏览科学发展脉络')));
    document.querySelectorAll('[data-action="history"]').forEach(button=>button.addEventListener('click', openHistory));
    document.querySelectorAll('[data-action="share"]').forEach(el => el.addEventListener('click', shareCurrent));
    document.querySelectorAll('[data-action="retry"]').forEach(el => el.addEventListener('click', () => {
      const page = document.body.dataset.page;
      if (page === 'sphere' || page === 'list') { loadSphereGraph(state.theme || GRAPH_DEFAULT_TOPIC); return; }
      if (page === 'home') {
        const code = document.querySelector('.state-error')?.dataset.errorCode || '';
        if (code.startsWith('E_PDF')) { toast('暂未接入 PDF 解析，请使用主题输入'); return; }
        location.href = `knowledge-sphere.html?topic=${encodeURIComponent('深度学习基础')}`;
        return;
      }
      toast('请返回知识星球重新生成');
    }));
    bindStateActions();
    document.querySelectorAll('[data-nav="home"],[data-nav="sphere"],[data-nav="timeline"],[data-nav="profile"]').forEach(el => el.addEventListener('click', event => {
      event.preventDefault();
      if (document.body.dataset.page === el.dataset.nav) return;
      if(el.dataset.nav === 'timeline') go('timeline');
      else if(el.dataset.nav === 'profile') go('profile');
      else if(el.dataset.nav === 'sphere') go('map');
      else go('home');
    }));
  }
  function openHistory() {
    const records = getHistory();
    const samples = records;
    const backdrop = document.createElement('div');
    backdrop.className = 'drawer-backdrop';
    backdrop.innerHTML = `<aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="history-title"><div class="drawer-head"><h2 id="history-title">${icon('history',19)} 探索历史</h2><div><button class="button ghost small" data-action="clear-history">清空历史</button><button class="icon-button" aria-label="关闭" data-action="close-drawer">${icon('close')}</button></div></div><div class="history-list">${samples.length ? samples.map(item => `<button class="history-item" data-history-type="${escapeHtml(item.type)}" data-history-title="${escapeHtml(item.title)}"><span class="history-icon">${icon(item.type === '科研时光机' ? 'clock' : 'planet')}</span><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.type)} · ${escapeHtml(item.when)} · ${item.count} 节点</small></span>${icon('arrow',15)}</button>`).join('') : '<p class="tiny">还没有探索记录，去首页搜索一个主题吧</p>'}</div><p class="tiny">最多保留最近 5 条记录 · 生成结果保留 30 天</p></aside>`;
    document.body.append(backdrop);
    backdrop.querySelector('[data-action="close-drawer"]').focus();
    backdrop.addEventListener('click', event => { if (event.target === backdrop || event.target.closest('[data-action="close-drawer"]')) backdrop.remove(); });
    backdrop.querySelector('[data-action="clear-history"]').addEventListener('click', () => {
      const dialog = document.createElement('div');
      dialog.className = 'dialog-backdrop';
      dialog.innerHTML = '<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="clear-history-title"><h2 id="clear-history-title">清空探索历史？</h2><p>清除后无法恢复此浏览器中的历史记录。</p><div class="dialog-actions"><button class="button ghost" data-cancel>取消</button><button class="button primary" data-confirm>确认清空</button></div></section>';
      document.body.append(dialog);
      dialog.querySelector('[data-cancel]').focus();
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.remove());
      dialog.querySelector('[data-confirm]').addEventListener('click', () => { memoryHistory=[]; try { localStorage.removeItem('mindspace-history'); } catch {} dialog.remove(); backdrop.remove(); toast('探索历史已清空'); });
    });
    backdrop.querySelectorAll('[data-history-title]').forEach(item => item.addEventListener('click', () => {
      const isTimeline = item.dataset.historyType === '科研时光机';
      const title = item.dataset.historyTitle;
      backdrop.remove();
      if (isTimeline) { state.theme = title; saveHistory(title,'科研时光机'); go('timeline'); }
      else { state.theme = title; saveHistory(title); go('map'); }
    }));
    const keyHandler = event => { if (event.key === 'Escape') { backdrop.remove(); document.removeEventListener('keydown',keyHandler); } };
    document.addEventListener('keydown',keyHandler);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 回退到 execCommand */ }
    try {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    } catch { return false; }
  }
  function shareBaseUrl() {
    return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`;
  }
  /** 当前页面的真实分享链接：必带 topic；星球页带选中节点，时光机带 focus */
  function currentShareLink() {
    const page = document.body.dataset.page;
    const base = shareBaseUrl();
    if (page === 'timeline' || page === 'sphere' || page === 'list') {
      /* 地址栏已由 syncSphereUrl / syncTimelineUrl 维护 topic、view、node、focus，直接复制当前 URL */
      return location.href;
    }
    if (page === 'profile') {
      const pick = recallNodePick(state.theme || '深度学习');
      return `${shareBaseUrl()}knowledge-sphere.html?topic=${encodeURIComponent(state.theme || '深度学习')}${pick ? `&node=${encodeURIComponent(pick)}` : ''}`;
    }
    const params = new URLSearchParams({ topic: state.theme || GRAPH_DEFAULT_TOPIC });
    if (state.selected) params.set('node', state.selected);
    if (page === 'list' || state.view === 'list') params.set('view', 'list');
    return `${base}knowledge-sphere.html?${params.toString()}`;
  }
  async function shareCurrent() {
    const link = currentShareLink();
    if (await copyText(link)) toast('链接已复制，打开即可看到这个主题');
    else toast(`链接：${link}`, true);
  }

  /* ---------------- 导出：星图 PNG / 图谱 JSON / 时间轴 JSON 与 Markdown ---------------- */
  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function graphExportSvg() {
    const W = 1200, H = 800;
    const pos = new Map(nodes.map(node => [node.id, { x: node.x / 100 * W, y: node.y / 100 * H }]));
    const lines = edges.map(([from, to]) => {
      const a = pos.get(from), b = pos.get(to);
      if (!a || !b) return '';
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 - Math.abs(a.x - b.x) * 0.12;
      return `<path d="M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none" stroke="#8B7CFF" stroke-opacity=".45" stroke-width="1.4"/>`;
    }).join('');
    const dots = nodes.map(node => {
      const point = pos.get(node.id);
      if (!point) return '';
      const radius = node.size === 'core' ? 22 : node.size === 'major' ? 17 : 12;
      return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="${radius}" fill="${moduleColor(node.module)}" stroke="#FFFFFF" stroke-opacity=".7"/><text x="${point.x.toFixed(1)}" y="${(point.y + radius + 17).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-size="15" font-family="Microsoft YaHei, sans-serif">${escapeHtml(node.name)}</text>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#0A0E2A"/><text x="36" y="52" fill="#FFFFFF" font-size="24" font-family="Microsoft YaHei, sans-serif">${escapeHtml(state.theme)} · 知识星图</text><text x="36" y="78" fill="#9CA3AF" font-size="14" font-family="Microsoft YaHei, sans-serif">知境 AI${graphDateLabel(graphMeta) ? ` · ${graphDateLabel(graphMeta)}` : ''}</text>${lines}${dots}</svg>`;
  }
  async function exportGraphPng() {
    const url = URL.createObjectURL(new Blob([graphExportSvg()], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = 1200 * scale;
      canvas.height = 800 * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
      ctx.fillStyle = '#0A0E2A';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      await new Promise(resolve => canvas.toBlob(blob => {
        if (blob) downloadBlob(`知境AI-知识星图-${state.theme}.png`, blob);
        resolve();
      }, 'image/png'));
      toast('星图 PNG 已开始下载');
    } catch {
      toast('图片导出失败，可改用图谱 JSON', true);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function exportGraphJson() {
    const payload = {
      topic: state.theme,
      exportedAt: new Date().toISOString(),
      nodes: nodes.map(node => ({
        id: node.id,
        name: node.name,
        category: (moduleOf(node.module) || {}).name || node.module,
        intro: node.summary,
        keyPoints: node.keyPoints,
        prerequisites: node.prerequisites,
        sources: node.sources
      })),
      edges: edges.map(([from, to, type, desc]) => ({ from, to, type, desc }))
    };
    downloadBlob(`知境AI-知识图谱-${state.theme}.json`, new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    toast('图谱 JSON 已开始下载');
  }
  function exportTimelineJson() {
    const payload = { topic: state.theme, exportedAt: new Date().toISOString(), events: timelineData };
    downloadBlob(`知境AI-科研时光机-${state.theme}.json`, new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    toast('时间轴 JSON 已开始下载');
  }
  function exportTimelineMarkdown() {
    const lines = [`# ${state.theme} · 科研发展时间轴`, ''];
    timelineData.forEach(item => {
      lines.push(`## ${timelineYearLabel(item.year)} ${item.event}`);
      if (item.summary) lines.push('', item.summary);
      [['背景', 'background'], ['核心问题', 'coreQuestion'], ['关键突破', 'breakthrough'], ['影响', 'impact']].forEach(([label, key]) => {
        if (item[key]) lines.push('', `- ${label}：${item[key]}`);
      });
      if (item.sources.length) {
        lines.push('', `- 来源：${item.sources.map(source => `${source.title}${source.author ? ` · ${source.author}` : ''}${source.year ? `（${source.year}）` : ''}`).join('；')}`);
      }
      lines.push('');
    });
    downloadBlob(`知境AI-科研时光机-${state.theme}.md`, new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }));
    toast('时间轴 Markdown 已开始下载');
  }
  function exportDialogMarkup(kind) {
    const isGraph = kind === 'graph';
    return `<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="export-dialog-title"><h2 id="export-dialog-title">导出${isGraph ? '知识星图' : '科研时光机'}</h2><p>${isGraph ? '可下载当前画布图片，或当前主题的节点与星轨数据。' : '可下载时间轴数据，或便于阅读的 Markdown 文档。'}</p><div class="dialog-actions"><button class="button ghost" data-cancel>取消</button>${isGraph ? '<button class="button secondary" data-export="json">导出图谱 JSON</button><button class="button primary" data-export="png">导出星图 PNG</button>' : '<button class="button secondary" data-export="timeline-json">导出时间轴 JSON</button><button class="button primary" data-export="markdown">导出 Markdown</button>'}</div></section>`;
  }
  function openExportDialog(kind) {
    document.querySelector('.dialog-backdrop[data-export-dialog]')?.remove();
    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.dataset.exportDialog = kind;
    backdrop.innerHTML = exportDialogMarkup(kind);
    document.body.append(backdrop);
    const close = () => backdrop.remove();
    backdrop.querySelector('[data-cancel]').addEventListener('click', close);
    backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
    document.addEventListener('keydown', function onEsc(event) {
      if (event.key !== 'Escape') return;
      document.removeEventListener('keydown', onEsc);
      close();
    });
    backdrop.querySelectorAll('[data-export]').forEach(button => button.addEventListener('click', async () => {
      const type = button.dataset.export;
      close();
      if (type === 'png') await exportGraphPng();
      else if (type === 'json') exportGraphJson();
      else if (type === 'timeline-json') exportTimelineJson();
      else if (type === 'markdown') exportTimelineMarkdown();
    }));
    backdrop.querySelector('[data-export]')?.focus();
  }
  function go(page) {
    state.page = page;
    if (page === 'home') renderHome();
    if (page === 'map' || page === 'list') {
      syncPageUrl(page, page);
      loadSphereGraph(state.theme || GRAPH_DEFAULT_TOPIC);
      return;
    }
    if (page === 'timeline') renderTimeline();
    if (page === 'profile') renderProfile();
    if (page === 'agent') renderAgent();
    syncPageUrl(page, page);
  }

  /* ---------------- AI 问答请求与本地对话记录 ---------------- */
  const CHATS_KEY = 'zhijing_chats';
  const BYOK_KEY = 'zhijing_byok';
  const ASK_TIMEOUT_MS = 22000;
  const CHAT_LIMIT = 20;
  let agentMessages = [];
  let agentPending = null;
  let agentError = null;
  let agentSession = null;
  let agentRequestId = 0;

  const BYOK_ENDPOINT = 'https://api.deepseek.com/chat/completions';
  const BYOK_MODEL = 'deepseek-flash';
  // 与 server.js 的系统提示词保持一致
  const LOCAL_SYSTEM_PROMPT = [
    '你是「知境 AI」学习助手，服务于大学生的学习与科研。',
    '回答规则：',
    '1. 先给结论，再解释原因与细节。',
    '2. 涉及多个概念时，明确指出它们之间的关联（依赖、演进、对比、应用等）。',
    '3. 不确定的事实要直接说明不确定；禁止编造论文、作者、年份等来源信息。',
    '4. 与学习科研无关的问题礼貌简答，并引导回学习科研主题。',
    '5. 单次回答控制在 400 字以内，使用中文，可用要点列表，不使用表格。',
  ].join('\n');

  function readByokValue() {
    try { return String(localStorage.getItem(BYOK_KEY) || '').trim(); } catch { return ''; }
  }
  function maskByokValue(key) {
    return key ? `sk-…${key.slice(-4)}` : '';
  }
  function buildLocalSystemPrompt(context) {
    if (!context) return `${LOCAL_SYSTEM_PROMPT}\n\n当前场景：用户在 AI 问答页进行通用学习科研提问。`;
    const points = Array.isArray(context.points) && context.points.length ? context.points.join('；') : '暂缺';
    return [
      LOCAL_SYSTEM_PROMPT,
      '',
      `当前场景：用户正在知识星图中追问节点「${context.node || '未命名节点'}」。`,
      `该节点核心要点：${points}。`,
      '优先围绕该节点的核心要点回答；若问题明显超出该节点范围，先简要说明，再提示用户可以前往「AI 问答」页继续深入。',
    ].join('\n');
  }
  function buildLocalMessages(question, history, context) {
    return [
      { role: 'system', content: buildLocalSystemPrompt(context) },
      ...(Array.isArray(history) ? history : []),
      { role: 'user', content: question }
    ];
  }

  /** 用户自带 Key 时直连 DeepSeek；HTTP 级失败抛带 byokHttp 标记的错误，网络 / 跨域失败抛 TypeError 供调用方回退 */
  async function requestByokDirect(key, messages, signal) {
    const response = await fetch(BYOK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: BYOK_MODEL, messages, temperature: 0.3, max_tokens: 800, stream: false }),
      signal
    });
    if (!response.ok) {
      const failure = new Error(response.status === 401 || response.status === 403 ? '你的 API Key 无效或已失效，请检查后重试' : '使用你自己的 API Key 时请求失败，请稍后重试');
      failure.byokHttp = true;
      throw failure;
    }
    const data = await response.json().catch(() => null);
    const answer = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      const failure = new Error('使用你自己的 API Key 时返回内容为空，请稍后重试');
      failure.byokHttp = true;
      throw failure;
    }
    return answer.trim();
  }

  async function requestPlatformAnswer(question, history, context, userKey, signal) {
    const headers = { 'Content-Type': 'application/json' };
    // 回退代理时由服务端使用该 key 调上游，服务端不存储、不记录
    if (userKey) headers['X-User-Key'] = userKey;
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers,
      body: JSON.stringify({ question, history, context }),
      signal
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || !data.ok || typeof data.answer !== 'string' || !data.answer.trim()) {
      const rateLimited = Boolean(data && data.code === 'RATE_LIMIT');
      const failure = new Error(rateLimited ? '提问太频繁了，请稍等一分钟再试' : ((data && data.message) || '助手暂时忙不过来了，请稍后再试'));
      if (rateLimited) failure.code = 'RATE_LIMIT';
      throw failure;
    }
    return data.answer.trim();
  }

  /**
   * 统一提问入口：本地存有 zhijing_byok 时优先直连 DeepSeek；
   * 直连因跨域 / 网络失败则带 X-User-Key 回退到 /api/ask，对调用方透明。
   * 失败或超时抛出 Error，由调用方展示提示。
   */
  async function askQuestion(question, history = [], context = null) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
    const userKey = readByokValue();
    try {
      if (userKey) {
        try {
          return await requestByokDirect(userKey, buildLocalMessages(question, history, context), controller.signal);
        } catch (error) {
          if (error && (error.name === 'AbortError' || error.byokHttp)) throw error;
          // 跨域或网络级失败：回退到服务端代理
        }
      }
      return await requestPlatformAnswer(question, history, context, userKey || null, controller.signal);
    } catch (error) {
      if (error && error.name === 'AbortError') throw new Error('请求超时，请检查网络后重试');
      if (error instanceof TypeError) throw new Error('网络异常，请检查连接后重试');
      throw error instanceof Error ? error : new Error('请求失败，请稍后重试');
    } finally {
      window.clearTimeout(timer);
    }
  }

  function readChats() {
    try {
      const rows = JSON.parse(localStorage.getItem(CHATS_KEY) || '[]');
      if (!Array.isArray(rows)) return [];
      return rows.filter(item => item && typeof item.id === 'string' && Array.isArray(item.messages)).slice(0, CHAT_LIMIT);
    } catch { return []; }
  }
  function writeChats(rows) {
    try { localStorage.setItem(CHATS_KEY, JSON.stringify(rows.slice(0, CHAT_LIMIT))); } catch { /* 存储不可用时仅保留当前会话 */ }
  }
  function chatTimeLabel(timestamp) {
    const time = Number(timestamp) || 0;
    const diff = Date.now() - time;
    if (!time || diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.round(diff / 60000))} 分钟前`;
    const date = new Date(time);
    if (date.toDateString() === new Date().toDateString()) return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  function saveAgentChat() {
    const firstUser = agentMessages.find(message => message.role === 'user');
    const last = agentMessages[agentMessages.length - 1];
    // 只保存完整问答：必须有提问且以回答收尾，避免把等待中/失败的问题写成一条半截记录
    if (!firstUser || !last || last.role !== 'assistant') return;
    const now = Date.now();
    const id = agentSession ? agentSession.id : `chat-${now}-${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = agentSession ? agentSession.createdAt : now;
    agentSession = { id, createdAt };
    const record = {
      id,
      title: firstUser.text.replace(/\s+/g, ' ').slice(0, 40),
      time: now,
      createdAt,
      messages: agentMessages.map(message => ({ role: message.role, text: message.text }))
    };
    writeChats([record, ...readChats().filter(item => item.id !== id)]);
  }
  function openAgentChat(id) {
    const chat = readChats().find(item => item.id === id);
    if (!chat) return;
    agentRequestId += 1;
    agentSession = { id: chat.id, createdAt: chat.createdAt || chat.time };
    agentMessages = chat.messages
      .map(message => ({ role: message.role === 'user' ? 'user' : 'assistant', text: String(message.text || '') }))
      .filter(message => message.text.trim());
    agentPending = null;
    agentError = null;
    renderAgent();
  }
  function scrollAgentToBottom() {
    const box = document.getElementById('agent-conversation');
    if (box) box.scrollTop = box.scrollHeight;
  }
  async function requestAgentAnswer(question) {
    const requestId = ++agentRequestId;
    agentError = null;
    agentPending = question;
    renderAgent();
    const history = agentMessages.slice(0, -1).slice(-12).map(message => ({ role: message.role, content: message.text }));
    try {
      const answer = await askQuestion(question, history, null);
      if (requestId !== agentRequestId) return;
      agentMessages = [...agentMessages, { role: 'assistant', text: answer }];
      agentPending = null;
      saveAgentChat();
    } catch (error) {
      if (requestId !== agentRequestId) return;
      agentPending = null;
      agentError = { question, message: error instanceof Error ? error.message : '请求失败，请稍后重试' };
    }
    renderAgent();
    scrollAgentToBottom();
  }
  function sendAgentQuestion(text) {
    const question = String(text || '').trim();
    if (!question || agentPending) return;
    agentMessages = [...agentMessages, { role: 'user', text: question }];
    requestAgentAnswer(question);
  }
  function retryAgentQuestion() {
    if (!agentError || agentPending) return;
    requestAgentAnswer(agentError.question);
  }
  function startNewAgentChat() {
    saveAgentChat();
    agentRequestId += 1;
    agentSession = null;
    agentMessages = [];
    agentPending = null;
    agentError = null;
    renderAgent();
  }
  function openAgentWithQuestion(question) {
    agentRequestId += 1;
    agentSession = null;
    agentMessages = [];
    agentPending = null;
    agentError = null;
    renderAgent();
    syncPageUrl('agent', 'agent');
    sendAgentQuestion(question);
  }

  function renderAgent() {
    document.body.dataset.page = 'agent';
    let displayName = '访客';
    try {
      const account = JSON.parse(localStorage.getItem('mindspace-user') || 'null');
      const savedName = typeof account === 'string' ? account : account?.displayName || account?.username || account?.name;
      displayName = String(savedName || localStorage.getItem('mindspace-username') || displayName).trim() || displayName;
    } catch {}
    const starters = [
      '帮我梳理深度学习的发展脉络',
      '反向传播和梯度下降是什么关系',
      '用直观例子解释注意力机制',
      '生成人工智能发展史的关键时间线'
    ];
    const messages = agentMessages.map(message => ({ ...message }));
    if (agentPending) messages.push({ role: 'assistant', pending: true, text: '正在思考…' });
    if (agentError) messages.push({ role: 'assistant', error: true, text: agentError.message });
    const messageMarkup = messages.map(message => {
      const attrs = message.pending ? ' role="status" aria-live="polite"' : message.error ? ' role="alert"' : '';
      const retry = message.error ? `<button type="button" class="button secondary small" data-agent-action="retry" style="margin-top:10px">重试</button>` : '';
      const body = message.role === 'assistant' && !message.pending && !message.error
        ? renderAssistantReply(message.text)
        : `<p>${escapeHtml(message.text)}</p>`;
      return `<article class="agent-message ${message.role}"${attrs}><div class="agent-message-label">${message.role === 'user' ? '你' : '知境 Agent'}</div>${body}${retry}</article>`;
    }).join('');
    const chats = readChats();
    const chatListMarkup = chats.map(chat => `<button class="agent-history${agentSession && agentSession.id === chat.id ? ' active' : ''}" data-agent-chat="${escapeHtml(chat.id)}" title="${escapeHtml(chat.title)}">${escapeHtml(chat.title)}<small>${escapeHtml(chatTimeLabel(chat.time))}</small></button>`).join('');
    const content = `<main class="agent-workspace" data-od-id="agent-workspace">
      <aside class="agent-sidebar" aria-label="Agent 工作区">
        <button class="agent-new" data-agent-action="new">${icon('plus',15)}<span>新建对话</span><kbd>Ctrl K</kbd></button>
        <button class="agent-side-link" data-agent-action="automations">${icon('clock',15)} 自动化</button>
        <button class="agent-side-link" data-agent-action="plugins">${icon('grid',15)} 插件</button>
        <div class="agent-side-heading">最近对话 <span>${chats.length}</span></div>
        ${chatListMarkup}
        <div class="agent-sidebar-bottom"><button class="agent-side-link" data-agent-action="settings">${icon('user',15)} 设置</button><div class="agent-profile"><span class="agent-avatar">${escapeHtml(displayName.slice(0,1).toUpperCase())}</span><span><strong>${escapeHtml(displayName)}</strong><small>个人工作区</small></span>${icon('chevron',13)}</div></div>
      </aside>
      <section class="agent-main">
        <div class="agent-toolbar"><span class="agent-module-name">AI 问答</span><span class="agent-context">此电脑 <i>·</i> 无项目</span><div class="agent-toolbar-actions"><button class="agent-model">知境 Agent <span>⌄</span></button><a class="agent-home-link" href="index.html" aria-label="返回主界面" data-agent-action="home">${icon('home',14)}<span>返回主界面</span></a></div></div>
        <div class="agent-conversation${messages.length ? '' : ' is-empty'}" id="agent-conversation">${messages.length ? messageMarkup : `<div class="agent-welcome"><span class="agent-mark">${icon('planet',27)}</span><p class="agent-eyebrow">MINDSPACE · PERSONAL KNOWLEDGE AGENT</p><h1>很高兴见到你，${escapeHtml(displayName)}</h1><p class="agent-welcome-copy">今天想一起探索什么？</p><p class="agent-examples-label">试试这样问</p><div class="agent-examples">${starters.map(prompt=>`<button type="button" class="agent-example" data-agent-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`).join('')}</div></div>`}</div>
        <form class="agent-composer" id="agent-form"><textarea id="agent-input" rows="1" maxlength="2000" placeholder="随便问点什么，或 @ 提及 / 执行动作" aria-label="输入消息"></textarea><div class="agent-composer-tools"><button type="button" class="agent-composer-context" aria-label="添加上下文" data-agent-action="context">${icon('plus',14)}<span>添加上下文</span></button><button type="button" class="agent-model-small" data-agent-action="model">知境 Agent <span>⌄</span></button><span class="agent-composer-spacer"></span><button type="button" class="agent-shortcut" aria-label="联网搜索" data-agent-action="web">${icon('search',13)}<span>联网搜索</span></button><button type="submit" class="agent-send" aria-label="发送消息">${icon('arrow',17)}</button></div></form>
        <p class="agent-disclaimer">对话保存在本机浏览器中 · 知境 AI 可能会出错，请核对重要信息。</p>
      </section>
    </main>`;
    shell(content,{active:'agent',title:'AI 问答 · 知境 AI'});
    const form = document.getElementById('agent-form');
    const input = document.getElementById('agent-input');
    form.addEventListener('submit',event=>{event.preventDefault();sendAgentQuestion(input.value);});
    input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();form.requestSubmit();}});
    document.querySelectorAll('[data-agent-prompt]').forEach(button=>button.addEventListener('click',()=>sendAgentQuestion(button.dataset.agentPrompt)));
    document.querySelector('[data-agent-action="new"]').addEventListener('click',startNewAgentChat);
    document.querySelector('[data-agent-action="home"]').addEventListener('click',event=>{event.preventDefault();go('home');});
    document.querySelectorAll('[data-agent-action="automations"],[data-agent-action="plugins"],[data-agent-action="settings"],[data-agent-action="context"],[data-agent-action="model"],[data-agent-action="web"]').forEach(button=>button.addEventListener('click',()=>toast('该功能将在知境 Agent 服务接入后开放')));
    document.querySelectorAll('[data-agent-chat]').forEach(button=>button.addEventListener('click',()=>openAgentChat(button.dataset.agentChat)));
    document.querySelectorAll('[data-agent-action="retry"]').forEach(button=>button.addEventListener('click',retryAgentQuestion));
    scrollAgentToBottom();
  }

  let keyboardWatchBound = false;
  function bindKeyboardWatch() {
    if (keyboardWatchBound) return;
    keyboardWatchBound = true;
    const viewport = window.visualViewport;
    const sync = () => {
      const inset = viewport ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
      document.body.classList.toggle('keyboard-open', inset > 120);
    };
    if (viewport) {
      viewport.addEventListener('resize', sync);
    } else {
      document.addEventListener('focusin', event => { if (event.target instanceof HTMLElement && event.target.matches('input,textarea')) document.body.classList.add('keyboard-open'); });
      document.addEventListener('focusout', () => window.setTimeout(sync, 150));
    }
    window.addEventListener('orientationchange', () => window.setTimeout(sync, 150));
  }
  function syncHomeSearch() {
    const input = document.getElementById('topic-input');
    if (!input) return;
    const length = Array.from(input.value).length;
    const valid = length >= 2 && length <= 80;
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    const count = document.getElementById('home-count');
    const counter = document.getElementById('home-counter');
    const hint = document.getElementById('home-hint');
    const submit = document.getElementById('home-form')?.querySelector('button[type="submit"]');
    if (count) count.textContent = String(length);
    if (counter) { counter.textContent = `${length}/80`; counter.classList.toggle('is-over', length > 80); }
    if (hint) hint.hidden = valid;
    if (submit) submit.disabled = mobile && !valid;
  }

  function renderHome() {
    document.body.dataset.page = 'home';
    bindKeyboardWatch();
    const history = getHistory();
    const hasHistory = history.length > 0;
    const savedItems = history.slice(0,3).map(item => {
      const isTimeline = item.type === '科研时光机';
      const savedAt = item.savedAt ? new Date(item.savedAt) : new Date();
      return { title: item.title, type: item.type || '知识星球', kind: isTimeline ? 'time' : 'sphere', module: isTimeline ? 'person' : 'concept', year: String(savedAt.getFullYear()) };
    });
    const sampleItems = [
      { title:'相对论', type:'知识星球', kind:'sphere', module:'theory', year:'1905' },
      { title:'深度学习', type:'知识星球', kind:'sphere', module:'method', year:'2012' },
      { title:'大语言模型', type:'科研时光机', kind:'time', module:'model', year:'2022' }
    ];
    const historyNode = (item,index,total) => `<button class="history-node" data-history-title="${escapeHtml(item.title)}" data-history-type="${escapeHtml(item.type)}" aria-label="查看${escapeHtml(item.title)} · ${item.year}"><span class="history-node-icon ${item.kind==='time'?'time':''}"><span class="history-icon-desktop">${item.kind==='time'?icon('timeline',15):item.title==='相对论'?'<span class="history-avatar">A</span>':icon('planet',15)}</span><span class="history-icon-mobile">${shapeMark(item.module,20)}</span></span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.year)}</small>${index<total-1?'<i class="history-connector"></i>':''}</button>`;
    const historyHead = `<div class="home-history-head"><h2>${icon('sparkle',15)}<span>探索历史</span></h2><button class="text-action" data-action="history"><span class="history-more-desktop">查看历史</span><span class="history-more-mobile">查看更多</span> <span>›</span></button></div>`;
    const historyCard = hasHistory
      ? `<section class="home-history panel" data-od-id="home-history">${historyHead}<div class="history-track">${savedItems.map((item,index)=>historyNode(item,index,savedItems.length)).join('')}</div></section>`
      : `<section class="home-history panel home-history-samples" data-od-id="home-history">${historyHead}<div class="history-track">${sampleItems.map((item,index)=>historyNode(item,index,sampleItems.length)).join('')}</div></section><section class="home-history panel home-history-empty" data-od-id="home-history-empty"><p class="history-empty-title">还没有探索记录</p><p class="history-empty-copy">输入一个主题，开始你的第一颗知识星球</p></section>`;
    const homeError = queryParam('state') === 'error' ? errorBlockMarkup(queryParam('code') || 'E_PDF_UNSUPPORTED') : '';
    const content = `<main class="home-page" data-od-id="home-main">
      <section class="home-hero" data-od-id="home-hero">
        <div class="home-copy"><p class="eyebrow">MINDSPACE · LEARN THROUGH CONNECTION</p><h1>探索知识的无限连接</h1><p class="lead">在知境，遇见更清晰的学习与科研之路</p></div>
        <form class="hero-form" id="home-form" data-od-id="home-topic-form">
          <label class="hero-input-wrap">${icon('search',20)}<input id="topic-input" name="topic" maxlength="120" autocomplete="off" placeholder="知境 AI 搜索：输入主题或问题" aria-label="知境 AI 搜索" aria-describedby="home-hint home-counter"></label>
          <button class="button primary home-agent-search" type="submit" aria-label="知境 AI 搜索"><span class="search-label-full">知境 AI 搜索</span><span class="search-label-short">搜索</span></button>
        </form>
        <div class="hero-meta"><span class="hero-meta-desktop"><b id="home-count">0</b>/80 · 支持 2—80 个字符</span><span class="hero-hint" id="home-hint">请输入 2—80 个字符的主题</span><span class="hero-counter" id="home-counter">0/80</span></div>
      </section>
      ${homeError}
      <section class="home-modules" aria-label="探索模块">
        <a class="panel module-card sphere-card" href="knowledge-sphere.html" data-od-id="module-sphere"><span class="module-illustration sphere-illustration" aria-hidden="true"><i class="planet-core"></i><i class="planet-ring"></i><i class="planet-moon"></i></span><span class="module-copy"><span class="module-kicker">${icon('sparkle',16)}<span class="module-kicker-text">探索知识脉络</span></span><div class="module-title-row"><span class="module-icon">${icon('sparkle',24)}</span><h2>知识星球</h2></div><p>构建你的知识宇宙<br>发现知识之间的联系</p><span class="button secondary module-link">进入探索 <span>→</span></span></span></a>
        <a class="panel module-card timeline-card" href="timeline.html" data-od-id="module-timeline"><span class="module-illustration timeline-illustration" aria-hidden="true"><i class="hourglass-top"></i><i class="hourglass-bottom"></i><i class="hourglass-neck"></i><i class="hourglass-glow"></i></span><span class="module-copy"><span class="module-kicker">${icon('clock',16)}<span class="module-kicker-text">穿越科学时间</span></span><div class="module-title-row"><span class="module-icon">${icon('history',24)}</span><h2>科研时光机</h2></div><p>穿越科学发展的长河<br>理解知识的来龙去脉</p><span class="button secondary module-link">进入时光 <span>→</span></span></span></a>
      </section>
      <section class="home-discover" aria-label="热门探索"><div class="discover-label">${icon('sparkle',14)}<span class="discover-flame">${icon('flame',18)}</span><span>热门探索</span></div><div class="discover-chips">${['深度学习','人工智能发展史','量子力学','神经网络'].map(item=>`<button class="chip" data-topic="${item}">${item}</button>`).join('')}</div><p>知识的连接，让每一次探索更有方向</p></section>
      ${historyCard}
      <div class="home-bottom-note"><span>知识星球 · 科研时光机</span><a href="design-system.html">设计系统</a></div>
    </main>`;
    shell(content,{active:'home'});
    if (queryParam('state') === 'skeleton') {
      const cards = document.querySelectorAll('.home-history');
      const card = cards[0];
      if (card) { card.className = 'home-history panel'; card.innerHTML = `${historyHead}${skeletonNodesMarkup(3)}`; }
      cards[1]?.remove();
    }
    const input = document.getElementById('topic-input');
    const mobileQuery = window.matchMedia('(max-width: 767px)');
    const applyPlaceholder = () => { input.placeholder = mobileQuery.matches ? '输入主题，如：深度学习' : '知境 AI 搜索：输入主题或问题'; };
    applyPlaceholder();
    mobileQuery.onchange = () => { applyPlaceholder(); syncHomeSearch(); };
    input.addEventListener('input', syncHomeSearch);
    document.getElementById('home-form').addEventListener('submit', event => { event.preventDefault(); startAgentSearch(input.value); });
    const params=new URLSearchParams(location.search); const incoming=params.get('topic');
    if(incoming){input.value=incoming.slice(0,120);state.theme=input.value;}
    syncHomeSearch();
    document.querySelectorAll('.history-node').forEach(button=>button.addEventListener('click',()=>{const saved=history.find(item=>item.title===button.dataset.historyTitle);if((saved?.type||button.dataset.historyType)==='科研时光机'){state.theme=button.dataset.historyTitle;go('timeline');}else{state.theme=button.dataset.historyTitle;go('map');}}));
    document.querySelectorAll('[data-topic]').forEach(button=>button.addEventListener('click',()=>{input.value=button.dataset.topic;syncHomeSearch();startTopic(input.value);}));
    const visitorButton = document.querySelector('.home-visitor-mobile');
    const actionsBox = document.querySelector('.home-actions');
    if (visitorButton && actionsBox) {
      const popover = document.createElement('div');
      popover.className = 'visitor-popover';
      popover.id = 'visitor-popover';
      popover.setAttribute('role','note');
      popover.hidden = true;
      popover.textContent = '访客模式 · 无需登录 · 生成结果保留 30 天';
      actionsBox.append(popover);
      visitorButton.setAttribute('aria-controls','visitor-popover');
      const closePopover = () => {
        popover.hidden = true;
        visitorButton.setAttribute('aria-expanded','false');
        document.removeEventListener('pointerdown', onOutside);
        document.removeEventListener('keydown', onEscape);
      };
      const onOutside = event => { if (!actionsBox.contains(event.target)) closePopover(); };
      const onEscape = event => { if (event.key === 'Escape') { closePopover(); visitorButton.focus(); } };
      visitorButton.addEventListener('click', () => {
        if (popover.hidden) {
          popover.hidden = false;
          visitorButton.setAttribute('aria-expanded','true');
          document.addEventListener('pointerdown', onOutside);
          document.addEventListener('keydown', onEscape);
        } else {
          closePopover();
        }
      });
    }
  }
  function openPdfDialog() {
    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.innerHTML = `<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-title"><h2 id="pdf-title">选择课程资料</h2><p>文本型 PDF · 不超过 10MB 与 30 页。此演示界面不会上传或保存文件。</p><label class="input" style="display:flex;align-items:center;gap:10px;margin-top:17px;cursor:pointer">${icon('upload')}<span>选择 PDF 文件</span><input type="file" accept="application/pdf" hidden data-file></label><p class="tiny" data-file-name style="margin-top:10px">仅在本地选择，不会上传。</p><div class="dialog-actions"><button class="button ghost" data-close>取消</button><button class="button primary" data-confirm disabled>确认并生成星图</button></div></section>`;
    document.body.append(backdrop);
    const fileInput = backdrop.querySelector('[data-file]');
    const confirm = backdrop.querySelector('[data-confirm]');
    fileInput.addEventListener('change', () => { const file = fileInput.files?.[0]; if (!file) return; backdrop.querySelector('[data-file-name]').textContent = `${file.name} · ${Math.ceil(file.size/1024)} KB`; confirm.disabled = file.size > 10 * 1024 * 1024; if (confirm.disabled) backdrop.querySelector('[data-file-name]').textContent += ' · 文件超过 10MB'; });
    backdrop.addEventListener('click', event => { if (event.target === backdrop || event.target.closest('[data-close]')) { backdrop.remove(); document.querySelector('.home-hero .segmented button[aria-pressed="true"]')?.focus(); } });
    confirm.addEventListener('click', () => { const file = fileInput.files?.[0]; backdrop.remove(); document.querySelector('.home-hero .segmented button[aria-pressed="true"]')?.focus(); if (file) { toast('暂未接入 PDF 解析，请先用主题输入生成知识星球', true); } });
  }
  function startTopic(value) {
    const topic = value.trim();
    if (Array.from(topic).length < 2 || Array.from(topic).length > 80) { toast('请输入 2—80 个字符的主题',true); return; }
    state.theme = topic;
    location.href = `knowledge-sphere.html?topic=${encodeURIComponent(topic)}`;
  }

  async function startAgentSearch(value) {
    const prompt = value.trim();
    if (Array.from(prompt).length < 2 || Array.from(prompt).length > 80) { toast('请输入 2—80 个字符的搜索内容',true); return; }
    state.theme = prompt;
    let result = null;
    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: prompt })
      });
      result = await response.json().catch(() => null);
    } catch {
      toast('网络异常，请检查连接后重试', true);
      return;
    }
    if (!result || !result.ok) { toast((result && result.message) || '搜索失败，请稍后重试', true); return; }
    if (result.type === 'question') {
      openAgentWithQuestion(prompt);
      return;
    }
    const topic = String(result.topic || prompt).trim();
    state.theme = topic;
    location.href = `knowledge-sphere.html?topic=${encodeURIComponent(topic)}`;
  }

  function renderLoading() { loadSphereGraph(state.theme || GRAPH_DEFAULT_TOPIC); }

  function renderSphere(view = 'map', options = {}) {
    options = { ...options };
    state.view = view;
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    const readOnly = Boolean(options.readOnly);
    const demoState = options.mode || queryParam('state');
    const requestedMode = ['generating', 'degraded', 'error', 'empty', 'skeleton'].includes(demoState)
      ? demoState
      : (nodes.length ? 'ready' : 'skeleton');
    const variant = options.variant || queryParam('variant') || 'initial';
    const relationEmpty = requestedMode === 'empty' && variant === 'relation';
    const mode = relationEmpty ? 'ready' : requestedMode;
    const wasRelationEmpty = forceRelationEmpty;
    forceRelationEmpty = relationEmpty;
    if (relationEmpty && !wasRelationEmpty) state.activeTab = '关联';
    sheetCollapsed = false;
    readOnlyView = readOnly;
    activeMode = mode;
    document.body.dataset.page = readOnly && !mobile ? 'share' : 'sphere';
    document.body.classList.toggle('is-readonly', readOnly);
    document.body.classList.toggle('is-generating', mode === 'generating');
    const currentTopic = state.theme;
    const stateRegion = mode === 'error'
      ? `<div class="canvas canvas-state" data-od-id="knowledge-star-map">${errorBlockMarkup((graphError && graphError.code) || 'E_TIMEOUT', graphError ? graphError.message : '')}</div>`
      : mode === 'empty'
        ? `<div class="canvas canvas-state" data-od-id="knowledge-star-map">${emptyStateMarkup(variant)}</div>`
        : mode === 'skeleton'
          ? `<div class="canvas canvas-state canvas-skeleton" data-od-id="knowledge-star-map">${skeletonCardsMarkup(4)}</div>`
          : '';
    const bodyContent = stateRegion || (view === 'map' ? mapMarkup() : tableMarkup());
    const showCanvas = mode === 'ready' || mode === 'degraded';
    const dataStateDate = graphDateLabel(graphMeta);
    const dataStateChip = graphMeta && showCanvas && !readOnly
      ? `<span class="sphere-data-state ${graphMeta.source === 'cache' ? 'is-cache' : 'is-live'}" title="数据来源：${graphMeta.source === 'cache' ? '缓存' : '实时生成'}${dataStateDate ? ` · 生成于 ${dataStateDate}` : ''}">${graphMeta.source === 'cache' ? '已加载缓存' : '实时生成'}${dataStateDate ? ` · ${dataStateDate}` : ''}</span>`
      : '';
    const mobileTools = `<div class="mobile-map-tools"><button type="button" class="mobile-legend-trigger" aria-expanded="false"><span class="legend-trigger-wide">${shapeMark('concept',14)} 基础概念 ${nodes.filter(n=>n.module==='concept').length} · ${shapeMark('method',14)} 方法算法 ${nodes.filter(n=>n.module==='method').length} · ${shapeMark('theory',14)} 理论定理 ${nodes.filter(n=>n.module==='theory').length}</span><span class="legend-trigger-compact">${icon('filter',16)} 图例</span></button><div class="mobile-legend-popover" hidden><div class="mobile-legend-popover-head"><strong>知识模块</strong><button type="button" class="mobile-legend-close" aria-label="关闭图例">${icon('close',18)}</button></div>${modules.map(m=>`<button type="button" class="mobile-legend-item ${state.filter===m.id?'selected':''}" data-filter="${m.id}" aria-pressed="${state.filter===m.id}">${shapeMark(m.id,16)}<span>${m.name}</span><small>${nodes.filter(n=>n.module===m.id).length}</small></button>`).join('')}<div class="mobile-legend-summary"><span>${nodes.length} 节点</span><i>·</i><span>${edges.length} 关系</span></div></div><div class="mobile-legend-backdrop" hidden></div><button type="button" class="mobile-view-toggle" data-view="${view==='map'?'list':'map'}" aria-label="切换${view==='map'?'列表':'星图'}视图">${icon(view==='map'?'listView':'planet',20)}</button></div><div class="mobile-zoom-dock"><span class="mobile-zoom-value" data-zoom-value>${Math.round(zoom*100)}%</span><button type="button" data-zoom="in" aria-label="放大">${icon('plus',20)}</button><button type="button" data-zoom="out" aria-label="缩小">${icon('minus',20)}</button><button type="button" data-zoom="fit" aria-label="适应画布">${icon('fit',20)}</button></div><span class="mobile-canvas-note">${readOnly ? '只读浏览 · 点击节点查看详情' : '点击节点查看详情 · 双指缩放'}</span>`;
    const mobileListTools = readOnly ? '' : `<div class="mobile-map-tools mobile-list-tools"><button type="button" class="mobile-view-toggle" data-view="map" aria-label="切换星图视图">${icon('planet',20)}</button></div>`;
    const titlebar = readOnly ? '' : `<div class="sphere-titlebar"><div class="sphere-titlegroup"><span class="sphere-crumb">知识星球 <b>›</b> ${escapeHtml(state.theme)}</span><h1>${escapeHtml(state.theme)}</h1>${dataStateChip}</div><div class="sphere-title-actions"><button class="button ghost" data-action="regenerate">重新生成</button><button class="button ghost" data-action="share">${icon('share',15)} 分享</button></div><div class="sphere-mobile-title"><h1>${escapeHtml(state.theme)}</h1>${dataStateChip}<div><button type="button" data-action="regenerate" aria-label="重新生成">${icon('history',20)}</button><button type="button" data-action="share" aria-label="分享">${icon('share',20)}</button></div></div></div>`;
    const banner = mode === 'degraded' && !readOnly && !bannerDismissed ? `<div class="sphere-degraded" role="status"><span class="sphere-warning">${icon('warning',18)}</span><strong>当前为预置演示数据</strong><i></i><span class="sphere-degraded-text">节点与关系仅支持浏览，不代表实时 AI 生成或来源核验结果</span><button type="button" class="sphere-degraded-close" data-action="dismiss-banner" aria-label="关闭提示">${icon('close',16)}</button></div>` : '';
    const progress = mode === 'generating' ? progressMarkup() : '';
    const controls = readOnly ? '' : `<aside class="sphere-controls" aria-label="星图控制">
          <section class="sphere-control-section sphere-view-section"><div class="segmented" role="group" aria-label="星图视图"><button type="button" data-view="map" aria-pressed="${view==='map'}">星图</button><button type="button" data-view="list" aria-pressed="${view==='list'}">列表</button></div></section>
           <section class="sphere-control-section sphere-legend-section"><div class="sphere-section-heading"><h2>知识模块</h2><button type="button" class="sphere-filter-button" data-action="clear-filter" aria-label="清除筛选" title="清除筛选">${icon('filter',14)}<span>清除筛选</span></button></div><div class="legend-list">${modules.map(m=>`<button class="legend-item ${state.filter===m.id?'selected':''}" data-filter="${m.id}" aria-pressed="${state.filter===m.id}">${shapeMark(m.id,16)}<span>${m.name}</span><span class="legend-count">${nodes.filter(n=>n.module===m.id).length}</span></button>`).join('')}</div><div class="mini-stat"><strong>${nodes.length}</strong><span>节点</span><i>·</i><strong>${edges.length}</strong><span>关系</span></div></section>
          <section class="sphere-control-section sphere-actions-section"><button type="button" class="sphere-action" data-action="clear-canvas">清空画布</button><button type="button" class="sphere-action" data-action="export">导出</button></section>
        </aside>`;
    const sheet = showCanvas ? detailMarkup(readOnly) : '';
    const content = readOnly && !mobile ? `<main class="page-main share-main" data-od-id="sphere-main"><div class="workspace"><aside class="sidebar readonly-sidebar"><section class="panel panel-pad view-panel"><div class="section-title"><h2>浏览方式</h2></div><div class="segmented"><button type="button" data-view="map" aria-pressed="${view==='map'}">星图</button><button type="button" data-view="list" aria-pressed="${view==='list'}">列表</button></div></section></aside><section class="canvas-wrap">${bodyContent}</section>${detailMarkup(true)}</div></main><div class="share-footer"><span>对这块知识感兴趣？</span><a class="button primary" href="index.html" data-action="explore-own">我也要探索 ${icon('arrow',15)}</a></div>` : `<main class="sphere-result mobile-sphere-result${readOnly ? ' share-result' : ''}" data-od-id="sphere-main">
      ${titlebar}
      ${banner}
      ${progress}
      <div class="sphere-workspace ${view === 'list' ? 'list-mode' : ''}" data-od-id="sphere-workspace">
        ${controls}
        ${stateRegion ? `<section class="sphere-canvas-wrap" data-od-id="knowledge-canvas-region">${stateRegion}${showCanvas ? mobileTools : ''}</section>` : `<section class="sphere-canvas-wrap view-map" data-od-id="knowledge-canvas-region" ${view === 'map' ? '' : 'hidden'}>${mapMarkup()}${showCanvas ? mobileTools : ''}</section><section class="sphere-canvas-wrap view-list" ${view === 'list' ? '' : 'hidden'}>${tableMarkup()}${mobileListTools}</section>`}
        ${sheet}
      </div>
    </main>${readOnly ? '<p class="share-attribution">由知境 AI 生成 · 匿名分享</p>' : ''}`;
    shell(content,{active:'sphere',readOnly,title:`${escapeHtml(currentTopic)} · 知境 AI`});
    if(detailCollapsed&&showCanvas){const detailPanel=document.querySelector('.detail-panel');if(detailPanel)detailPanel.hidden=true;document.querySelector('.sphere-workspace')?.classList.add('detail-hidden');}
    const graph=document.getElementById('star-content');
    if(graph) graph.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`;
    document.querySelector('.sphere-canvas-wrap .canvas')?.toggleAttribute('data-labels-hidden',mobile&&zoom<.85);
    document.querySelectorAll('[data-zoom-value]').forEach(el=>{el.textContent=`${Math.round(zoom*100)}%`;});
    bindSphere(options);
  }
  function mapMarkup() {
     const visible = nodes.filter(node=>!state.filter||node.module===state.filter);
    const positions = new Map(nodes.map(n => [n.id,n]));
    const activeEdge=state.selectedEdge===null?null:edges[state.selectedEdge];
    const relatedIds = activeEdge?new Set([activeEdge[0],activeEdge[1]]):state.selected?new Set(edges.filter(e=>e[0]===state.selected||e[1]===state.selected).flatMap(e=>[e[0],e[1]])):new Set();
    const visibleIds = new Set(visible.map(n => n.id));
    const lines = edges.map(([a,b],index) => {
      if(!visibleIds.has(a)||!visibleIds.has(b))return '';
      if (!positions.has(a) || !positions.has(b)) return '';
      const p1 = positions.get(a), p2 = positions.get(b);
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2 - (Math.abs(p1.x-p2.x)*.06);
      const related=Boolean(activeEdge?index===state.selectedEdge:(a===state.selected||b===state.selected));
      const filterDim=Boolean(state.filter && nodeById(a).module!==state.filter && nodeById(b).module!==state.filter);
      const gradient=`edge-gradient-${index}`;
      const path=`M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`;
      const selected=state.selectedEdge===index;
      return `<defs><linearGradient id="${gradient}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${moduleColor(nodeById(a).module)}"/><stop offset="1" stop-color="${moduleColor(nodeById(b).module)}"/></linearGradient></defs><g class="edge-group ${related?'highlight':''} ${filterDim||relatedIds.size&&!related?'dimmed':''} ${selected?'selected':''}" data-edge="${index}" tabindex="0" role="button" aria-label="${escapeHtml(nodeById(a).name)}，${edges[index][2]}，${escapeHtml(nodeById(b).name)}"><path class="edge" stroke="url(#${gradient})" d="${path}"/><path class="edge-flow" d="${path}"/><path class="edge-hit" d="${path}"/></g>`;
    }).join('');
    const selectedRelation=state.selectedEdge===null?null:edges[state.selectedEdge];
     const selectedRelationMarkup=selectedRelation?(()=>{const a=positions.get(selectedRelation[0]),b=positions.get(selectedRelation[1]);return a&&b?`<div class="relation-bubble" style="left:${(a.x+b.x)/2}%;top:${(a.y+b.y)/2}%"><span>${RELATION_TYPES.includes(selectedRelation[2])?escapeHtml(selectedRelation[2]):'相关'}</span></div>`:'';})():'';
     const nodeHtml = visible.map(n => {
      const m = moduleOf(n.module);
      const isActive = n.id === state.selected;
      const edgeEnd=activeEdge&&(activeEdge[0]===n.id||activeEdge[1]===n.id);
      const dim = Boolean((state.filter && n.module!==state.filter) || (relatedIds.size && !relatedIds.has(n.id)));
      return `<button class="star-node shape-${m.shape} module-${m.id} ${n.size} ${isActive?'active':''} ${edgeEnd?'selected-edge':''} ${dim?'dimmed':''}" style="left:${n.x}%;top:${n.y}%" data-node="${n.id}" aria-label="${escapeHtml(n.name)} · ${m.name}" aria-pressed="${isActive}"><span class="module-shape shape-${m.shape}"></span><span class="node-label">${escapeHtml(n.name)}</span></button>`;
    }).join('');
    const readOnly = readOnlyView;
    const demoMarks = activeMode === 'degraded' && !readOnly ? demoMarksMarkup() : '';
    const gathering = activeMode === 'generating' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvasBadge=readOnly?optionsMarkupToolbar(readOnly,visible.length):`<span class="sphere-canvas-count">知识图谱 · ${visible.length} 节点</span>`;
     const canvasLegend=readOnly?'':`<div class="canvas-legend"><button type="button" class="canvas-legend-trigger" aria-expanded="false" aria-controls="canvas-legend-panel">${icon('filter',15)} 图例</button><div class="canvas-legend-panel" id="canvas-legend-panel" hidden><div class="canvas-legend-head"><strong>知识分类</strong><button type="button" class="canvas-legend-close" aria-label="关闭图例">${icon('close',16)}</button></div><div class="canvas-legend-list">${modules.map(m=>`<button type="button" class="canvas-legend-item ${state.filter===m.id?'selected':''}" data-filter="${m.id}" aria-pressed="${state.filter===m.id}">${shapeMark(m.id,16)}<span>${m.name}</span><small>${nodes.filter(n=>n.module===m.id).length}</small></button>`).join('')}</div></div></div>`;
     const zoomControls=`<div class="sphere-zoom-dock"><span id="zoom-value" data-zoom-value>${Math.round(zoom*100)}%</span><button class="icon-button" aria-label="放大" data-zoom="in">${icon('plus',16)}</button><button class="icon-button" aria-label="缩小" data-zoom="out">${icon('minus',16)}</button><i></i><button class="icon-button" aria-label="适应画布" data-zoom="fit">${icon('fit',16)}</button><button class="icon-button reset-zoom" aria-label="原始比例" data-zoom="reset">1:1</button></div>`;
    return `<div class="canvas ${!readOnly?'demo-canvas':''}${demoMarks?' has-demo-stripes':''}${gathering?' is-gathering':''}" data-od-id="knowledge-star-map" tabindex="0" aria-label="知识星图画布，使用方向键浏览节点，Enter 聚焦，Escape 取消选择">${canvasBadge}${canvasLegend}${readOnly?'<span class="chip" style="position:absolute;top:14px;right:14px">只读视图 · 由他人分享</span>':''}${demoMarks}<div class="star-content" id="star-content"><svg class="star-network" id="star-network" viewBox="0 0 100 100" preserveAspectRatio="none" role="group" aria-label="知识节点关系">${lines}</svg>${nodeHtml}${selectedRelationMarkup}</div>${readOnly?'<span class="canvas-note">只读浏览 · 点击节点查看详情</span>':`${zoomControls}<span class="canvas-note">点击节点查看详情 · 双击聚焦 · 拖拽平移 · 滚轮缩放</span>`}</div>`;
  }
  function optionsMarkupToolbar(readOnly,count) {
    return `<div class="canvas-toolbar"><span class="chip">${state.filter ? moduleOf(state.filter).name : '知识星图'} · ${count} 节点</span>${readOnly?'':'<button class="button ghost small" data-action="share">'+icon('share',14)+' 分享</button>'}</div>`;
  }
  function tableMarkup() {
    const visible = nodes.filter(n => !state.filter || n.module === state.filter);
    const relationCount=node=>edges.filter(edge=>edge[0]===node.id||edge[1]===node.id).length;
    return `<section class="panel node-card-list" data-od-id="knowledge-list"><header class="node-list-heading"><strong>${visible.length} 个知识节点 · ${edges.length} 条关系</strong></header>${modules.filter(module=>!state.filter||module.id===state.filter).map(module=>{const grouped=visible.filter(node=>node.module===module.id).sort((a,b)=>relationCount(b)-relationCount(a));return grouped.length?`<section class="node-list-group"><h2>${shapeMark(module.id,16)} ${module.name} <span>· ${grouped.length}</span></h2><div class="node-list-items">${grouped.map(node=>`<button type="button" class="node-list-card ${node.id===state.selected?'selected':''}" data-row-node="${node.id}"><span class="node-list-title"><span class="node-list-symbol">${shapeMark(node.module,14)}</span><strong>${escapeHtml(node.name)}</strong><span class="node-list-tag">${module.name}</span></span><span class="node-list-meta"><span class="node-list-summary">${escapeHtml(node.summary)}</span><span class="node-list-count">${relationCount(node)} 关联</span></span></button>`).join('')}</div></section>`:''}).join('')}</section>`;
  }
  function detailMarkup(readOnly = false) {
    const n = selectedNode();
    if (!n) return '';
    const m = moduleOf(n.module);
    const tab = state.activeTab;
    let inner = '';
    if (tab === '详情') {
      const declaredPrerequisites = (Array.isArray(n.prerequisites) ? n.prerequisites : [])
        .map(name => { const matched = nodes.find(item => item.name === name || item.id === name); return matched ? matched.name : ''; })
        .filter(Boolean);
      const prerequisiteNames = [];
      const conceptNames = [];
      edges.forEach(([a, b, type]) => {
        if (type === '依赖' || type === '前置') {
          // 「依赖」出边：本节点依赖的对象即前置；入边及其他关系指向本节点的来源同样视为前置
          if (type === '依赖' && a === n.id) prerequisiteNames.push(nodeById(b).name);
          if (b === n.id) prerequisiteNames.push(nodeById(a).name);
        }
        const other = a === n.id ? b : b === n.id ? a : '';
        if (other && other !== n.id) { const name = nodeById(other).name; if (name && !conceptNames.includes(name)) conceptNames.push(name); }
      });
      const uniqueNames = list => [...new Set(list)].filter(Boolean);
      const prerequisites = uniqueNames(declaredPrerequisites.length ? declaredPrerequisites : prerequisiteNames);
      const concepts = uniqueNames(conceptNames).filter(name => !prerequisites.includes(name));
      const sources = (n.sources || []).map(source => ({
        status: source.verified ? 'verified' : 'unverified',
        title: [source.title, source.author, source.year].filter(Boolean).join(' · '),
        label: source.verified ? '已校验' : '未核验',
        note: source.verified ? '' : 'AI 提供，尚未核验'
      }));
      const sourceContent = sources.length ? `<div class="source-list">${sources.map(source=>`<article class="source-entry"><div class="source-card ${source.status}"><span class="status-icon" aria-hidden="true">${source.status==='verified'?'✓':'△'}</span><strong>${escapeHtml(source.title)}</strong><span class="source-state">${source.label}</span></div>${source.note?`<small class="source-note">${source.note}</small>`:''}</article>`).join('')}</div>` : '';
      const keyPoints = Array.isArray(n.keyPoints) ? n.keyPoints : [];
      const summary = n.summary || '';
      const summaryBlock = summary ? `<div class="summary-block"><p class="node-summary" data-summary>${escapeHtml(summary)}</p><button type="button" class="summary-toggle" data-action="toggle-summary" hidden>展开</button></div>` : '';
      const keyPointBlock = keyPoints.length ? `<section class="detail-section"><h3>核心要点</h3><div class="key-points">${keyPoints.map(point=>`<p>${escapeHtml(point)}</p>`).join('')}</div></section>` : '';
      const prerequisiteBlock = prerequisites.length ? `<section class="detail-section"><h3>前置知识</h3><div class="chip-row">${prerequisites.map(x=>`<button class="chip detail-chip" data-concept="${escapeHtml(x)}">${escapeHtml(x)}</button>`).join('')}</div></section>` : '';
      const sourceBlock = sourceContent ? `<section class="detail-section sources-section"><h3>参考来源</h3>${sourceContent}</section>` : '';
      const conceptBlock = concepts.length ? `<section class="detail-section concepts-section"><h3>相关概念</h3><div class="chip-row">${concepts.slice(0,6).map(x=>`<button class="chip detail-chip" data-concept="${escapeHtml(x)}">${escapeHtml(x)}</button>`).join('')}</div></section>` : '';
      const detailLoaded = Array.isArray(n.keyPoints) && Array.isArray(n.prerequisites) && Array.isArray(n.sources);
      inner = detailLoaded ? `${summaryBlock}${keyPointBlock}${prerequisiteBlock}${sourceBlock}${conceptBlock}` : '<div class="detail-empty" role="status">加载中…</div>';
    }
    if (tab === '关联') {
      const seenPairs = new Set();
      const related = forceRelationEmpty ? [] : edges.map((edge, index) => ({ edge, index })).filter(({ edge }) => {
        const [a, b] = edge;
        if (a === b || (a !== n.id && b !== n.id)) return false;
        const pairKey = [a, b].sort().join('|');
        if (seenPairs.has(pairKey)) return false;
        seenPairs.add(pairKey);
        return true;
      });
      const describeRelation = (selfName, otherName, kind, outgoing) => {
        if (kind === '前置') return outgoing ? `${otherName} — 学习${selfName}之前需要先掌握的基础` : `${otherName} — 以${selfName}为前置基础`;
        if (kind === '依赖') return outgoing ? `${otherName} — ${selfName}的成立以其为条件` : `${otherName} — 为${selfName}提供必要的理论或计算基础`;
        if (kind === '实现') return outgoing ? `${otherName} — ${selfName}的一种具体实现` : `${otherName} — 由${selfName}的一种具体实现提供`;
        if (kind === '影响') return outgoing ? `${otherName} — 受${selfName}推动而出现` : `${otherName} — 推动了${selfName}的出现`;
        if (kind === '应用') return outgoing ? `${otherName} — ${selfName}作用于的对象` : `${otherName} — 使用${selfName}提供的能力`;
        if (kind === '组成') return outgoing ? `${otherName} — ${selfName}的核心组成部分` : `${otherName} — 以${selfName}为组成部分`;
        if (kind === '演进') return outgoing ? `${otherName} — ${selfName}在其基础上继续演进` : `${otherName} — 在${selfName}之后发展而来`;
        if (kind === '对比') return `${otherName} — 与${selfName}构成可对比的不同思路`;
        return `${otherName} — 与${selfName}存在跨主题的知识联系`;
      };
      inner = related.length ? `<div class="relation-cards">${related.map(({ edge, index }) => {
        const [a, b, type, desc] = edge;
        const kind = RELATION_TYPES.includes(type) ? type : '相关';
        const outgoing = a === n.id;
        const other = nodeById(outgoing ? b : a);
        const explanation = desc || describeRelation(n.name, other.name, kind, outgoing);
        return `<button type="button" class="mobile-relation-card ${state.selectedEdge===index?'current':''}" data-relation-index="${index}" aria-expanded="false"><span class="relation-endpoint">${shapeMark(nodeById(a).module,14)}<strong>${escapeHtml(nodeById(a).name)}</strong></span><span class="relation-middle"><span class="relation-type-chip">${kind}</span>${icon('arrowDown',14)}</span><span class="relation-endpoint">${shapeMark(nodeById(b).module,14)}<strong>${escapeHtml(nodeById(b).name)}</strong></span><span class="relation-explanation">${escapeHtml(explanation)}</span></button>`;
      }).join('')}</div>` : emptyStateMarkup('relation');
    }
    if (tab === '追问' && !readOnly) {
      const renderedMessages=chatMessages.map(message=>`<div class="bubble ${message.role}">${message.role==='ai'?renderAssistantReply(message.text):escapeHtml(message.text)}</div>`).join('');
      const disclaimer=chatDisclaimerDismissed?'':`<div class="chat-disclaimer" data-chat-disclaimer>AI 回答不构成来源核验，涉及事实性结论请核对来源 <button type="button" aria-label="关闭提示" data-action="dismiss-disclaimer">${icon('close',14)}</button></div>`;
      inner = `<div class="chat-context">${shapeMark(n.module,16)}<span>正在讨论：${escapeHtml(n.name)}</span><button type="button" class="chat-clear" data-action="clear-chat">清空对话</button></div>${disclaimer}<div class="chat-stack" id="chat-stack">${renderedMessages}<div class="chat-thinking"${chatPending?'':' hidden'}><i></i><i></i><i></i><span>正在思考…</span></div></div><div class="chat-compose">${chatTurns>=5&&!chatPending?`<div class="chat-limit">本节点追问已达 5 轮，可去 AI 问答页继续提问 <button type="button" class="button secondary small" data-action="go-agent-chat">去 AI 问答</button></div>`:`<p class="chat-turn-count">第 ${chatTurns+(chatPending?0:1)}/5 轮</p><form class="chat-form" id="chat-form"><textarea class="input" id="chat-input" rows="1" aria-label="继续追问" placeholder="继续追问…"></textarea><button class="button primary icon" aria-label="发送追问" disabled>${icon('send',19)}</button></form><p class="chat-footnote">知境 AI 可能会出错，请核对重要信息。</p>`}</div>`;
    }
    if (tab === '追问' && readOnly) inner = `<div class="empty-state"><div class="orb">${icon('lock',26)}</div><p>只读分享不提供 AI 追问</p></div>`;
      return `<aside class="panel detail-panel mobile-bottom-sheet${sheetCollapsed?' is-collapsed':''}" data-od-id="node-detail-panel" data-active-tab="${tab}" data-snap="${sheetSnap}" style="--sheet-height:${sheetSnap}%"><button type="button" class="sheet-handle" aria-label="${sheetCollapsed?'上拉或点击展开详情':'拖动切换详情面板高度'}" aria-expanded="${!sheetCollapsed}"><span></span></button><header class="panel-header"><div class="node-heading"><span class="node-emblem module-${m.id}">${shapeMark(n.module,20)}</span><div class="node-title-copy"><h2>${escapeHtml(n.name)}</h2></div><button class="icon-button close" aria-label="收起详情">${icon('close',20)}</button></div><div class="meta"><span>${m.name}</span><span>·</span><span>${escapeHtml(state.theme)}</span></div><div class="tabs" role="tablist" aria-label="节点详情视图">${['详情','关联',...(!readOnly?['追问']:[])].map(x=>`<button role="tab" aria-selected="${tab===x}" data-tab="${x}">${x}</button>`).join('')}</div></header><div class="panel-body" role="tabpanel">${inner}</div>${readOnly?`<footer class="panel-footer"><button class="button ghost full" data-action="share-link">${icon('copy',15)}复制链接</button></footer>`:`<footer class="panel-footer mobile-sheet-footer"><button class="button primary mobile-travel" data-action="travel">穿越历史 ${icon('arrow',16)}</button><button type="button" class="mobile-share" aria-label="分享" data-action="share">${icon('share',20)}</button></footer>`}</aside>`;
  }
  function bindSphere(options = {}) {
    document.querySelector('.sphere-help')?.addEventListener('click',()=>toast('点击节点查看详情；拖动画布平移，使用左下角控件缩放'));
    const swapView = next => {
      if (next === state.view) return;
      if (state.view === 'map') mapViewState = { zoom, panX, panY };
      state.view = next;
      const workspace = document.querySelector('.sphere-workspace');
      workspace?.classList.toggle('list-mode', next === 'list');
      workspace?.querySelector('.view-map')?.toggleAttribute('hidden', next !== 'map');
      workspace?.querySelector('.view-list')?.toggleAttribute('hidden', next !== 'list');
      document.querySelectorAll('[data-view]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.view === next)); });
      syncSphereUrl();
      if (next === 'map') requestAnimationFrame(() => {
        if (mapViewState) { zoom = mapViewState.zoom; panX = mapViewState.panX; panY = mapViewState.panY; setZoom(); }
        if (!mapViewState || zoom < .6) fitGraph();
      });
    };
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => swapView(button.dataset.view)));
    const applyFilter = id => {
      if (legendView) { zoom = legendView.zoom; panX = legendView.panX; panY = legendView.panY; legendView = null; }
      state.filter = state.filter === id ? '' : id;
      renderSphere(state.view, options);
    };
    document.querySelectorAll('button[data-filter]').forEach(button => button.addEventListener('click', () => applyFilter(button.dataset.filter)));
    document.querySelector('[data-action="clear-filter"]')?.addEventListener('click', () => { if (legendView) { zoom = legendView.zoom; panX = legendView.panX; panY = legendView.panY; legendView = null; } state.filter = ''; renderSphere(state.view, options); });
    document.querySelectorAll('[data-node]').forEach(button => button.addEventListener('click', event => {
      const id = event.currentTarget.dataset.node;
      if (nodes.some(n=>n.id===id)) selectNode(id, options, { reveal: true, focus: 'mobile' });
    }));
     document.querySelectorAll('[data-row-node]').forEach(row => row.addEventListener('click', () => selectNode(row.dataset.rowNode, options, { reveal: true, focus: 'mobile' })));
    document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => { state.activeTab=button.dataset.tab; renderSphere(state.view,options);syncSphereUrl();const body=document.querySelector('.panel-body');if(body){body.classList.add('tab-enter');window.setTimeout(()=>body.classList.remove('tab-enter'),220);} }));
    document.querySelector('[data-action="travel"]')?.addEventListener('click', () => {
      const focus = selectedNode() ? selectedNode().name : state.theme;
      location.href = `timeline.html?topic=${encodeURIComponent(state.theme || GRAPH_DEFAULT_TOPIC)}&focus=${encodeURIComponent(focus)}`;
    });
    document.querySelector('[data-action="explore-own"]')?.addEventListener('click', event => { event.preventDefault(); state.theme='深度学习基础'; go('home'); });
    document.querySelector('.detail-panel .close')?.addEventListener('click', () => { const panel=document.querySelector('.detail-panel');if(panel?.classList.contains('mobile-bottom-sheet')&&window.matchMedia('(max-width: 767px)').matches){collapseSheet();return;}panel.hidden=true;document.querySelector('.sphere-workspace')?.classList.add('detail-hidden');detailCollapsed=true;document.querySelector('[data-zoom="in"]')?.focus();toast('详情面板已收起');requestAnimationFrame(()=>document.querySelector('.sphere-zoom-dock [data-zoom="fit"]')?.click()); });
     document.querySelector('.mobile-legend-trigger')?.addEventListener('click',event=>{const pop=document.querySelector('.mobile-legend-popover');if(!pop)return;pop.hidden=!pop.hidden;const pad=document.querySelector('.mobile-legend-backdrop');if(pad)pad.hidden=pop.hidden;event.currentTarget.setAttribute('aria-expanded',String(!pop.hidden));});
     document.querySelector('.mobile-legend-close')?.addEventListener('click',()=>{const pop=document.querySelector('.mobile-legend-popover');if(pop)pop.hidden=true;const pad=document.querySelector('.mobile-legend-backdrop');if(pad)pad.hidden=true;document.querySelector('.mobile-legend-trigger')?.setAttribute('aria-expanded','false');});
     document.querySelector('.mobile-legend-backdrop')?.addEventListener('click',()=>{const pop=document.querySelector('.mobile-legend-popover');if(pop)pop.hidden=true;const pad=document.querySelector('.mobile-legend-backdrop');if(pad)pad.hidden=true;document.querySelector('.mobile-legend-trigger')?.setAttribute('aria-expanded','false');});
    document.querySelector('.canvas-legend-trigger')?.addEventListener('click',event=>{const panel=document.querySelector('.canvas-legend-panel');if(!panel)return;const opening=panel.hidden;panel.hidden=!opening;event.currentTarget.setAttribute('aria-expanded',String(opening));if(opening){legendView={zoom,panX,panY};window.setTimeout(()=>fitGraph(),60);}else if(legendView){zoom=legendView.zoom;panX=legendView.panX;panY=legendView.panY;legendView=null;setZoom();}});
    document.querySelector('.canvas-legend-close')?.addEventListener('click',()=>{const panel=document.querySelector('.canvas-legend-panel');if(panel)panel.hidden=true;document.querySelector('.canvas-legend-trigger')?.setAttribute('aria-expanded','false');if(legendView){zoom=legendView.zoom;panX=legendView.panX;panY=legendView.panY;legendView=null;setZoom();}});
    document.querySelector('[data-action="dismiss-banner"]')?.addEventListener('click',event=>{bannerDismissed=true;event.currentTarget.closest('.sphere-degraded')?.remove();requestAnimationFrame(()=>fitGraph());});
    document.querySelectorAll('.detail-panel .node-summary').forEach(summary=>{const toggle=summary.parentElement?.querySelector('.summary-toggle');if(!toggle)return;if(summary.scrollHeight>summary.clientHeight+1)toggle.hidden=false;toggle.addEventListener('click',()=>{const expanded=summary.classList.toggle('is-expanded');toggle.textContent=expanded?'收起':'展开';});});
    document.querySelectorAll('.mobile-legend-item').forEach(button=>button.addEventListener('click',()=>applyFilter(button.dataset.filter)));
    const setZoom=()=>{
       const graph=document.getElementById('star-content'); if(graph) graph.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`;
       document.querySelectorAll('[data-zoom-value]').forEach(el=>{el.textContent=`${Math.round(zoom*100)}%`;});
        const canvas=document.querySelector('.sphere-canvas-wrap .canvas');
        if(canvas){canvas.style.setProperty('--label-scale',String(1/zoom));canvas.toggleAttribute('data-labels-hidden',window.matchMedia('(max-width: 767px)').matches&&zoom<.85);}
    };
    const fitGraph=()=>{
      const canvas=document.querySelector('.sphere-canvas-wrap .canvas');
      if(!canvas||!canvas.clientWidth||!canvas.clientHeight) return;
      const bounds=nodes.reduce((box,node)=>({minX:Math.min(box.minX,node.x),maxX:Math.max(box.maxX,node.x),minY:Math.min(box.minY,node.y),maxY:Math.max(box.maxY,node.y)}),{minX:100,maxX:0,minY:100,maxY:0});
      const spanX=Math.max(1,bounds.maxX-bounds.minX),spanY=Math.max(1,bounds.maxY-bounds.minY);
      const cRect=canvas.getBoundingClientRect();
      const rectOf=selector=>{const el=canvas.querySelector(selector);if(!el)return null;const rect=el.getBoundingClientRect();return rect.width||rect.height?rect:null;};
      const badge=rectOf('.sphere-canvas-count'), legendBtn=rectOf('.canvas-legend-trigger'), dock=rectOf('.sphere-zoom-dock'), demoBadge=rectOf('.demo-badge'), noteEl=canvas.querySelector('.canvas-note');
      const noteRectRaw=noteEl?noteEl.getBoundingClientRect():null;
      const noteRect=noteRectRaw&&(noteRectRaw.width||noteRectRaw.height)?noteRectRaw:null;
      const mobileTools=rectOf('.mobile-map-tools'), mobileDock=rectOf('.mobile-zoom-dock');
      let padTop=16,padBottom=16,padLeft=16,padRight=16;
      if(badge){padTop=Math.max(padTop,badge.bottom-cRect.top+16);padLeft=Math.max(padLeft,badge.right-cRect.left+16);}
      if(legendBtn){padTop=Math.max(padTop,legendBtn.bottom-cRect.top+16);padRight=Math.max(padRight,cRect.right-legendBtn.left+16);}
      if(dock){padBottom=Math.max(padBottom,cRect.bottom-dock.top+16);}
      if(mobileTools){padTop=Math.max(padTop,mobileTools.bottom-cRect.top+8);}
      if(mobileDock){padBottom=Math.max(padBottom,cRect.bottom-mobileDock.top+8);}
      if(demoBadge){padBottom=Math.max(padBottom,cRect.bottom-demoBadge.top+16);padRight=Math.max(padRight,cRect.right-demoBadge.left+16);}
      if(noteRect){padBottom=Math.max(padBottom,cRect.bottom-noteRect.top+16);}
      const legendPanel=canvas.querySelector('.canvas-legend-panel:not([hidden])');
      if(legendPanel){const lp=legendPanel.getBoundingClientRect();padRight=Math.max(padRight,cRect.right-lp.left+16);padTop=Math.max(padTop,lp.bottom-cRect.top+16);}
      const availW=Math.max(160,canvas.clientWidth-padLeft-padRight), availH=Math.max(160,canvas.clientHeight-padTop-padBottom);
      zoom=Math.min(2.5,Math.max(.4,Math.min(availW/(spanX/100*canvas.clientWidth),availH/(spanY/100*canvas.clientHeight))));
      panX=padLeft+availW/2-canvas.clientWidth/2-((bounds.minX+bounds.maxX)/2-50)/100*canvas.clientWidth*zoom;
      panY=padTop+availH/2-canvas.clientHeight/2-((bounds.minY+bounds.maxY)/2-50)/100*canvas.clientHeight*zoom;
      setZoom();
      if(noteRect){
        const canvasTop=canvas.getBoundingClientRect().top;
        const limit=noteRect.top-canvasTop-8;
        const lowestLabel=Array.from(canvas.querySelectorAll('.node-label')).reduce((max,el)=>Math.max(max,el.getBoundingClientRect().bottom-canvasTop),0);
        if(lowestLabel>limit){panY-=lowestLabel-limit;setZoom();}
      }
    };
    const focusNode=id=>{
      const node=nodeById(id), canvas=document.querySelector('.sphere-canvas-wrap .canvas');
      if(!node||!canvas) return;
      zoom=Math.max(zoom,1.35);
      panX=(50-node.x)/100*canvas.clientWidth*zoom;
        const mobile=window.matchMedia('(max-width: 767px)').matches;
      const targetY=mobile?(sheetSnap===64?8:sheetSnap===40?22:4):50;
      panY=(targetY-50-zoom*(node.y-50))/100*canvas.clientHeight;
      setZoom();
      document.querySelector(`[data-node="${id}"]`)?.focus({preventScroll:true});
    };
    const setSheetSnap=value=>{sheetSnap=[40,64,92].reduce((best,snap)=>Math.abs(snap-value)<Math.abs(best-value)?snap:best,64);sheetCollapsed=false;const sheet=document.querySelector('.mobile-bottom-sheet');if(sheet){sheet.classList.remove('is-collapsed');sheet.style.removeProperty('--sheet-lift');sheet.querySelectorAll('.panel-header,.panel-body,.panel-footer').forEach(el=>{el.inert=false;});sheet.dataset.snap=String(sheetSnap);sheet.style.setProperty('--sheet-height',`${sheetSnap}%`);sheet.classList.remove('snap-bounce');requestAnimationFrame(()=>sheet.classList.add('snap-bounce'));const handle=sheet.querySelector('.sheet-handle');if(handle){handle.setAttribute('aria-expanded','true');handle.setAttribute('aria-label','拖动切换详情面板高度');}}if(sheetSnap===40)document.querySelector('.sphere-mobile-title')?.classList.add('mobile-title-sheet-peek');else document.querySelector('.sphere-mobile-title')?.classList.remove('mobile-title-sheet-peek');};
    const collapseSheet=()=>{const sheet=document.querySelector('.mobile-bottom-sheet');if(!sheet)return;sheetCollapsed=true;sheet.classList.remove('snap-bounce');sheet.classList.add('is-collapsed');sheet.style.removeProperty('--sheet-lift');sheet.dataset.snap=String(sheetSnap);sheet.querySelectorAll('.panel-header,.panel-body,.panel-footer').forEach(el=>{el.inert=true;});const handle=sheet.querySelector('.sheet-handle');if(handle){handle.setAttribute('aria-expanded','false');handle.setAttribute('aria-label','上拉或点击展开详情');handle.focus({preventScroll:true});}document.querySelector('.sphere-mobile-title')?.classList.remove('mobile-title-sheet-peek');};
    const expandSheet=value=>{const sheet=document.querySelector('.mobile-bottom-sheet');if(!sheet)return;sheetCollapsed=false;sheet.classList.remove('is-collapsed');sheet.style.removeProperty('--sheet-lift');setSheetSnap(value??sheetSnap);};
    document.querySelectorAll('[data-zoom]').forEach(button => button.addEventListener('click', () => {
      if (button.dataset.zoom==='in') zoom=Math.min(2.5,zoom+.1);
      if (button.dataset.zoom==='out') zoom=Math.max(.4,zoom-.1);
      if (button.dataset.zoom==='fit') { fitGraph();return; }
      if (button.dataset.zoom==='reset') { zoom=1;panX=0;panY=0; }
      setZoom();
    }));
     document.querySelectorAll('.edge-group').forEach(edge=>{
    const selectEdge=()=>{state.selectedEdge=Number(edge.dataset.edge);if(window.matchMedia('(max-width: 767px)').matches){state.activeTab='关联';sheetSnap=40;}renderSphere(state.view,options);};
       edge.addEventListener('click',event=>{if(window.matchMedia('(max-width: 767px)').matches)return;selectEdge();});
      edge.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectEdge();}});
      edge.addEventListener('pointerenter',()=>edge.classList.add('hovered'));
      edge.addEventListener('pointerleave',()=>edge.classList.remove('hovered'));
    });
    document.querySelector('[data-action="close-relation"]')?.addEventListener('click',()=>{state.selectedEdge=null;renderSphere(state.view,options);});
    const canvas=document.querySelector('.sphere-canvas-wrap .canvas');
    const graph=document.getElementById('star-content');
    if(canvas&&graph&&activeMode!=='generating'){
       /* 画布内不允许出现任何原生文本选择/框选与拖拽幽灵 */
       canvas.addEventListener('selectstart',event=>event.preventDefault());
       canvas.addEventListener('dragstart',event=>event.preventDefault());
       const pointers=new Map();let gesture=null;
       const mobile=window.matchMedia('(max-width: 767px)').matches;
       const canvasPoint=(clientX,clientY)=>{const rect=canvas.getBoundingClientRect();return {x:clientX-rect.left-rect.width/2,y:clientY-rect.top-rect.height/2,rect};};
       const nearestNode=(clientX,clientY)=>{const point=canvasPoint(clientX,clientY);const contentX=(point.x-panX)/zoom,contentY=(point.y-panY)/zoom;return nodes.map(node=>{const dx=(node.x-50)/100*point.rect.width-contentX,dy=(node.y-50)/100*point.rect.height-contentY;return {node,distance:Math.hypot(dx,dy)*zoom};}).filter(item=>item.distance<=22).sort((a,b)=>a.distance-b.distance)[0]?.node||null;};
        canvas.addEventListener('pointerdown',event=>{
          if(event.target.closest('.sphere-zoom-dock,.mobile-zoom-dock,.mobile-map-tools,.canvas-legend'))return;
          if(!mobile&&event.target.closest('.edge-group'))return;
         if(mobile){event.preventDefault();canvas.setPointerCapture(event.pointerId);pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
            if(pointers.size===1){const edge=event.target.closest('.edge-group');const node=edge?null:nearestNode(event.clientX,event.clientY);gesture=edge?{type:'edge',index:Number(edge.dataset.edge),startX:event.clientX,startY:event.clientY,moved:false}:node?{type:'node',node,startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastY:event.clientY,originX:panX,originY:panY,moved:false}:{type:'pan',startX:event.clientX,startY:event.clientY,originX:panX,originY:panY,moved:false};if(!node&&!edge)canvas.classList.add('is-dragging');}
           else if(pointers.size===2){const pair=[...pointers.values()];gesture={type:'pinch',distance:Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y),zoom,anchorX:(pair[0].x+pair[1].x)/2,anchorY:(pair[0].y+pair[1].y)/2};canvas.classList.remove('is-dragging');}
           return;
         }
         const nodeButton=event.target.closest('[data-node]');
          if(nodeButton){gesture={type:'node',node:nodeById(nodeButton.dataset.node),startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastY:event.clientY,originX:panX,originY:panY,moved:false};canvas.setPointerCapture(event.pointerId);return;}
         gesture={type:'pan',startX:event.clientX,startY:event.clientY,originX:panX,originY:panY,moved:false};event.preventDefault();canvas.classList.add('is-dragging');canvas.setPointerCapture(event.pointerId);
       });
       canvas.addEventListener('pointermove',event=>{
         if(mobile&&pointers.has(event.pointerId)){pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});if(pointers.size===2&&gesture?.type==='pinch'){const pair=[...pointers.values()],distance=Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y),centerX=(pair[0].x+pair[1].x)/2,centerY=(pair[0].y+pair[1].y)/2,rect=canvas.getBoundingClientRect(),nextZoom=Math.max(.4,Math.min(2.5,gesture.zoom*distance/Math.max(1,gesture.distance))),localX=(gesture.anchorX-rect.left-rect.width/2-panX)/zoom,localY=(gesture.anchorY-rect.top-rect.height/2-panY)/zoom;zoom=nextZoom;panX=centerX-rect.left-rect.width/2-localX*zoom;panY=centerY-rect.top-rect.height/2-localY*zoom;setZoom();gesture.anchorX=centerX;gesture.anchorY=centerY;gesture.zoom=zoom;gesture.distance=distance;return;}}
         if(!gesture||gesture.type==='pinch')return;const dx=event.clientX-gesture.lastX,dy=event.clientY-gesture.lastY;if(Math.abs(event.clientX-gesture.startX)+Math.abs(event.clientY-gesture.startY)>4)gesture.moved=true;
          if(gesture.type==='node'&&gesture.moved&&readOnlyView){panX=gesture.originX+(event.clientX-gesture.startX);panY=gesture.originY+(event.clientY-gesture.startY);setZoom();return;}
          if(gesture.type==='node'&&gesture.moved){const rect=canvas.getBoundingClientRect();gesture.node.x=Math.max(4,Math.min(96,gesture.node.x+dx/(rect.width*zoom)*100));gesture.node.y=Math.max(6,Math.min(94,gesture.node.y+dy/(rect.height*zoom)*100));gesture.lastX=event.clientX;gesture.lastY=event.clientY;renderMobileGraph();return;}
         if(gesture.type==='pan'){panX=gesture.originX+(event.clientX-gesture.startX);panY=gesture.originY+(event.clientY-gesture.startY);setZoom();}
       });
         const stopPointer=event=>{const cancelled=event.type==='pointercancel';if(mobile&&pointers.has(event.pointerId)){pointers.delete(event.pointerId);if(pointers.size===1){const point=[...pointers.values()][0];gesture={type:'pan',startX:point.x,startY:point.y,originX:panX,originY:panY,moved:true};}else if(!pointers.size){if(!cancelled&&gesture?.type==='edge'&&!gesture.moved){state.selectedEdge=gesture.index;state.activeTab='关联';sheetSnap=40;renderSphere(state.view,options);}else if(!cancelled&&gesture?.type==='node'&&!gesture.moved){selectNode(gesture.node.id,options,{snap:64,focus:'always'});}gesture=null;canvas.classList.remove('is-dragging');}return;}
          if(!cancelled&&gesture?.type==='edge'&&!gesture.moved){state.selectedEdge=gesture.index;if(mobile){state.activeTab='关联';sheetSnap=40;}renderSphere(state.view,options);return;}if(!cancelled&&gesture?.type==='node'&&!gesture.moved){selectNode(gesture.node.id,options,{focus:'mobile'});}gesture=null;canvas.classList.remove('is-dragging');};
       canvas.addEventListener('pointerup',stopPointer);canvas.addEventListener('pointercancel',stopPointer);
       canvas.addEventListener('wheel',event=>{
        event.preventDefault();
        zoom=Math.max(.4,Math.min(2.5,zoom+(event.deltaY<0?.08:-.08)));
        setZoom();
      },{passive:false});
       canvas.addEventListener('dblclick',event=>{
        const nodeButton=event.target.closest('[data-node]');
        const rect=canvas.getBoundingClientRect();
        const point={x:50+((event.clientX-rect.left-rect.width/2-panX)/zoom)/rect.width*100,y:50+((event.clientY-rect.top-rect.height/2-panY)/zoom)/rect.height*100};
        const nearest=nodeButton?.dataset.node||nodes.slice().sort((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)-Math.hypot(b.x-point.x,b.y-point.y))[0]?.id;
        if(nearest){if(nodeButton){state.selected=nearest;state.selectedEdge=null;rememberNodePick(nearest);syncSphereUrl();focusNode(nearest);}else{selectNode(nearest,options,{focus:'always'});}}
      });
      canvas.addEventListener('keydown',event=>{
        const focusedNode=event.target.closest('[data-node]');
        if(event.key==='Escape'){event.preventDefault();state.selected=null;state.selectedEdge=null;renderSphere(state.view,options);document.querySelector('.detail-panel')?.setAttribute('hidden','');document.querySelector('.sphere-workspace')?.classList.add('detail-hidden');document.querySelector('.sphere-canvas-wrap .canvas')?.focus();return;}
        if(event.key==='Enter'){event.preventDefault();if(focusedNode){selectNode(focusedNode.dataset.node,options);document.querySelector('.detail-panel')?.removeAttribute('hidden');document.querySelector('.sphere-workspace')?.classList.remove('detail-hidden');}else if(state.selected)focusNode(state.selected);return;}
        const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
        const direction=directions[event.key];if(!direction)return;
        event.preventDefault();
        const current=nodeById(state.selected)||nodes[0];
        const next=nodes.map(node=>({node,dx:node.x-current.x,dy:node.y-current.y})).filter(item=>item.dx*direction[0]+item.dy*direction[1]>0).sort((a,b)=>{
          const score=item=>{const forward=item.dx*direction[0]+item.dy*direction[1],side=Math.abs(item.dx*direction[1]-item.dy*direction[0]);return forward+side*2;};return score(a)-score(b);
        })[0]?.node;
        if(next){selectNode(next.id,options);document.querySelector(`[data-node="${next.id}"]`)?.focus({preventScroll:true});}
      });
    }
    if(canvas&&graph&&(activeMode==='degraded'||activeMode==='ready')&&state.view==='map'&&canvas.clientWidth>0&&(!sphereFitDone||pendingFit)){
      sphereFitDone=true;
      pendingFit=false;
      requestAnimationFrame(()=>requestAnimationFrame(fitGraph));
    }
    document.querySelector('[data-action="share-link"]')?.addEventListener('click',shareCurrent);
    document.querySelectorAll('[data-action="regenerate"]').forEach(button=>button.addEventListener('click',()=>{loadSphereGraph(state.theme||GRAPH_DEFAULT_TOPIC,{force:true,keepGraph:true});}));
    document.querySelector('[data-action="clear-canvas"]')?.addEventListener('click',()=>{state.filter='';state.selected=nodes[0]?.id||'';zoom=1;panX=0;panY=0;renderSphere('map',options);syncSphereUrl();toast('已清除筛选并重置画布视图');});
    document.querySelector('[data-action="export"]')?.addEventListener('click',()=>openExportDialog('graph'));
    document.querySelectorAll('[data-concept]').forEach(chip=>chip.addEventListener('click',()=>{ const match=nodes.find(n=>n.name===chip.dataset.concept); if(!match){toast('当前星图中没有这个概念的节点');return;} selectNode(match.id,options,{snap:40,focus:'always'}); }));
     document.querySelectorAll('[data-relation-index]').forEach(card=>card.addEventListener('click',event=>{if(event.target.closest('.relation-explanation')){card.classList.toggle('expanded');return;}const index=Number(card.dataset.relationIndex);const relation=edges[index];if(card.classList.contains('expanded')){card.classList.remove('expanded');return;}if(relation){const next=relation[0]===state.selected?relation[1]:relation[0];selectNode(next,options,{edge:index,snap:40,keepTab:true,focus:'always'});}}));
    document.querySelectorAll('.relation-explanation').forEach(text=>text.addEventListener('click',event=>{event.stopPropagation();text.closest('.mobile-relation-card').classList.toggle('expanded');}));
    const mobileSheet=document.querySelector('.mobile-bottom-sheet');
    if(mobileSheet){
      let sheetDrag=null,lastSheetDragAt=0;
      const startSheetDrag=event=>{sheetDrag={y:event.clientY,time:performance.now(),height:sheetSnap,collapsed:sheetCollapsed,moved:false};if(event.currentTarget.setPointerCapture)event.currentTarget.setPointerCapture(event.pointerId);else mobileSheet.setPointerCapture(event.pointerId);mobileSheet.classList.add('sheet-dragging');};
      document.querySelector('.sheet-handle')?.addEventListener('pointerdown',startSheetDrag);
      mobileSheet.querySelector('.panel-header')?.addEventListener('pointerdown',event=>{if(event.target.closest('button,[role="tab"]'))return;startSheetDrag(event);});
      const moveSheet=event=>{if(!sheetDrag)return;const delta=sheetDrag.y-event.clientY;if(sheetDrag.collapsed){if(Math.abs(delta)>4)sheetDrag.moved=true;mobileSheet.style.setProperty('--sheet-lift',`${Math.max(0,delta)}px`);return;}const height=Math.max(40,Math.min(92,sheetDrag.height+delta/window.innerHeight*100));mobileSheet.style.setProperty('--sheet-height',`${height}%`);mobileSheet.dataset.dragHeight=String(height);};
      mobileSheet.addEventListener('pointermove',moveSheet);
      const endSheet=event=>{if(!sheetDrag)return;const cancelled=event.type==='pointercancel';const elapsed=Math.max(1,performance.now()-sheetDrag.time),velocity=(sheetDrag.y-event.clientY)/elapsed,drag=sheetDrag,raw=Number(mobileSheet.dataset.dragHeight||sheetSnap);sheetDrag=null;lastSheetDragAt=performance.now();mobileSheet.classList.remove('sheet-dragging');mobileSheet.removeAttribute('data-drag-height');if(drag.collapsed){const lift=cancelled?0:Math.max(0,drag.y-event.clientY);if(!cancelled&&(lift>48||velocity>.42||(!drag.moved&&elapsed<320)))expandSheet();else mobileSheet.style.removeProperty('--sheet-lift');return;}const target=velocity>.42?([40,64,92].filter(snap=>snap>drag.height)[0]||92):velocity<-.42?([40,64,92].filter(snap=>snap<drag.height).pop()||40):[40,64,92].reduce((best,snap)=>Math.abs(snap-raw)<Math.abs(best-raw)?snap:best,64);setSheetSnap(target);};
      mobileSheet.addEventListener('pointerup',endSheet);mobileSheet.addEventListener('pointercancel',endSheet);
      mobileSheet.querySelector('.sheet-handle')?.addEventListener('click',()=>{if(performance.now()-lastSheetDragAt<400)return;if(sheetCollapsed)expandSheet();});
      const scrollBody=mobileSheet.querySelector('.panel-body');let pullStart=null;scrollBody?.addEventListener('touchstart',event=>{pullStart={y:event.touches[0].clientY,snap:sheetSnap};},{passive:true});scrollBody?.addEventListener('touchmove',event=>{if(!pullStart||scrollBody.scrollTop!==0)return;const delta=event.touches[0].clientY-pullStart.y;if(delta<8)return;event.preventDefault();const live=Math.max(40,Math.min(92,pullStart.snap-delta/window.innerHeight*100));mobileSheet.style.setProperty('--sheet-height',`${live}%`);},{passive:false});scrollBody?.addEventListener('touchend',event=>{if(!pullStart)return;if(scrollBody.scrollTop===0){const delta=event.changedTouches[0].clientY-pullStart.y;if(delta>8)setSheetSnap(Math.max(40,pullStart.snap-delta/window.innerHeight*100));}pullStart=null;},{passive:true});
    }
    document.querySelector('[data-action="dismiss-disclaimer"]')?.addEventListener('click',()=>{chatDisclaimerDismissed=true;document.querySelector('[data-chat-disclaimer]')?.remove();});
    const refreshChatPanel = () => { if(document.body.dataset.page==='sphere'&&state.activeTab==='追问') renderSphere(state.view,options); };
    document.querySelector('[data-action="clear-chat"]')?.addEventListener('click',()=>{chatRequestId+=1;chatMessages=[];chatTurns=0;chatPending=false;renderSphere(state.view,options);});
    document.querySelector('[data-action="go-agent-chat"]')?.addEventListener('click',()=>go('agent'));
    document.getElementById('chat-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const input=document.getElementById('chat-input'), text=input.value.trim();
      if(!text||chatPending) return;
      if(chatTurns>=5){toast('本节点追问已达 5 轮，可去 AI 问答页继续提问',true);return;}
      const node=selectedNode();
      const requestId=++chatRequestId;
      chatMessages.push({role:'user',text});
      chatTurns+=1;
      chatPending=true;
      input.value='';
      renderSphere(state.view,options);
      const history=chatMessages.slice(0,-1).slice(-12).map(message=>({role:message.role==='ai'?'assistant':'user',content:message.text}));
      askQuestion(text,history,{node:node.name,points:nodeContextPoints(node)}).then(answer=>{
        if(requestId!==chatRequestId) return;
        chatMessages.push({role:'ai',text:answer});
        chatPending=false;
        refreshChatPanel();
      }).catch(error=>{
        if(requestId!==chatRequestId) return;
        chatPending=false;
        chatTurns=Math.max(0,chatTurns-1);
        refreshChatPanel();
        toast(error instanceof Error?error.message:'追问失败，请稍后重试',true);
      });
    });
    const chatInput=document.getElementById('chat-input');
    chatInput?.addEventListener('input',()=>{chatInput.style.height='auto';chatInput.style.height=`${Math.min(96,Math.max(48,chatInput.scrollHeight))}px`;const send=chatInput.form.querySelector('button[type="submit"],button:not([type])');if(send)send.disabled=!chatInput.value.trim();});
    chatInput?.addEventListener('focus',()=>{if(window.matchMedia('(max-width: 767px)').matches){setSheetSnap(92);document.body.classList.add('keyboard-open');}});
    chatInput?.addEventListener('blur',()=>document.body.classList.remove('keyboard-open'));
  }

  /* ---------------- 科研时光机：POST /api/timeline ---------------- */
  function timelineYearLabel(year) {
    const value = Number(year);
    if (!Number.isFinite(value)) return '年份暂缺';
    return value < 0 ? `公元前 ${Math.abs(value)}` : String(value);
  }
  function buildTimelineData(payload) {
    const rawEvents = Array.isArray(payload && payload.events) ? payload.events : [];
    const events = rawEvents
      .filter(item => item && Number.isFinite(Number(item.year)) && typeof item.event === 'string' && item.event.trim())
      .map(item => ({
        year: Number(item.year),
        event: item.event.trim(),
        summary: typeof item.summary === 'string' ? item.summary.trim() : '',
        background: typeof item.background === 'string' ? item.background.trim() : '',
        coreQuestion: typeof item.coreQuestion === 'string' ? item.coreQuestion.trim() : '',
        breakthrough: typeof item.breakthrough === 'string' ? item.breakthrough.trim() : '',
        impact: typeof item.impact === 'string' ? item.impact.trim() : '',
        relatedConcepts: (Array.isArray(item.relatedConcepts) ? item.relatedConcepts : []).filter(c => typeof c === 'string' && c.trim()).map(c => c.trim()),
        sources: (Array.isArray(item.sources) ? item.sources : []).filter(s => s && typeof s.title === 'string' && s.title.trim()).map(s => ({
          title: s.title.trim(),
          author: typeof s.author === 'string' ? s.author.trim() : '',
          year: s.year,
          verified: s.verified === true
        }))
      }));
    return events.sort((a, b) => a.year - b.year);
  }
  function timelinePositions(events) {
    if (!events.length) return [];
    const years = events.map(item => item.year);
    const min = Math.min(...years);
    const max = Math.max(...years);
    const xs = [];
    events.forEach((item, index) => {
      let x = min === max ? 50 - (events.length - 1) * 4 + index * 8 : 8 + ((item.year - min) / (max - min)) * 84;
      if (index > 0 && x - xs[index - 1] < 6) x = xs[index - 1] + 6;
      xs.push(Math.max(5, Math.min(95, x)));
    });
    return xs;
  }
  function timelineProgressMarkup() {
    return `<section class="gen-progress" role="status" aria-live="polite" data-od-id="generation-progress"><div class="gen-stages">${TIMELINE_STAGES.map((stage,index)=>`<span class="gen-stage is-pending" data-stage="${index}"><i class="gen-track"></i><span class="gen-icon"><i class="gen-icon-pending">${icon('pending',16)}</i><i class="gen-icon-current">${icon('orbit',16)}</i><i class="gen-icon-done">${icon('check',16)}</i></span><span class="gen-label">${stage.label}</span></span>`).join('')}</div><p class="gen-copy">${TIMELINE_STAGES[0].copy}</p></section>`;
  }
  function paintTimelineProgress() {
    const root = document.querySelector('.gen-progress');
    if (!root) return;
    root.querySelectorAll('.gen-stage').forEach((el, i) => {
      el.classList.toggle('is-done', i < timelineStage);
      el.classList.toggle('is-current', i === timelineStage);
      el.classList.toggle('is-pending', i > timelineStage);
    });
    const copy = root.querySelector('.gen-copy');
    if (copy) {
      const base = timelineElapsed >= TIMELINE_REASSURE_AT ? '这个主题内容较多，仍在生成中…' : TIMELINE_STAGES[Math.min(timelineStage, TIMELINE_STAGES.length - 1)].copy;
      copy.textContent = `生成中 · ${base}（已等待 ${timelineElapsed} 秒）`;
    }
  }
  function timelineDataStateChip() {
    if (!timelineMeta) return '';
    const date = graphDateLabel(timelineMeta);
    const cache = timelineMeta.source === 'cache';
    return `<span class="sphere-data-state ${cache ? 'is-cache' : 'is-live'}" title="数据来源：${cache ? '缓存' : '实时生成'}${date ? ` · 生成于 ${date}` : ''}">${cache ? '已加载缓存' : '实时生成'}${date ? ` · ${date}` : ''}</span>`;
  }
  function timelineSourcesMarkup(sources) {
    if (!sources.length) return '<p class="sources-empty">来源资料暂缺</p>';
    return `<div class="source-list">${sources.map(source => {
      const verified = source.verified === true;
      const meta = [source.author, Number.isFinite(Number(source.year)) ? timelineYearLabel(source.year) : ''].filter(Boolean).join(' · ');
      return `<article class="source-entry"><div class="source-card ${verified ? 'verified' : 'unverified'}"><span class="status-icon" aria-hidden="true">${verified ? '✓' : '△'}</span><strong>${escapeHtml(source.title)}</strong><span class="source-state">${verified ? '已校验' : '未核验'}</span></div>${meta ? `<small class="source-note">${escapeHtml(meta)}</small>` : ''}${verified ? '' : '<small class="source-note">AI 提供，尚未核验</small>'}</article>`;
    }).join('')}</div>`;
  }
  function timelineAuthorLabel(item) {
    const source = (item.sources || []).find(entry => entry.author);
    if (!source) return '';
    const parts = source.author.split(/[,，、;；]/).map(part => part.trim()).filter(Boolean);
    return parts.map(part => {
      const cleaned = part.replace(/\s+et\s+al\.?$/i, '').trim();
      const tokens = cleaned.split(/\s+/).filter(Boolean);
      return tokens.length > 1 ? tokens[tokens.length - 1] : cleaned;
    }).filter(Boolean).join('、');
  }
  function timelineDetailMarkup(item) {
    if (!item) return `<div class="empty-state"><p>暂无可展示的事件详情</p></div>`;
    const concepts = item.relatedConcepts || [];
    const author = timelineAuthorLabel(item);
    const sectionText = (title, text) => `<section><h3>${title}</h3>${text ? `<p>${escapeHtml(text)}</p>` : '<p class="detail-empty">资料暂缺</p>'}</section>`;
    return `<header class="panel-header"><div class="node-heading"><span class="node-emblem" style="color:var(--cyan);border-color:rgba(56,225,214,.4)">${icon('timeline')}</span><div><h2 id="timeline-title">${escapeHtml(item.event)}</h2><div class="meta"><span id="timeline-year">${escapeHtml(timelineYearLabel(item.year))}</span>${author ? `<span>·</span><span class="timeline-author">${escapeHtml(author)}</span>` : ''}<span>·</span><span>${escapeHtml(state.theme)}</span></div></div><button type="button" class="icon-button close" data-action="close-timeline" aria-label="关闭事件详情">${icon('close',17)}</button></div></header><div class="panel-body">${sectionText('事件概述', item.summary)}${sectionText('历史背景', item.background)}${sectionText('核心问题', item.coreQuestion)}${sectionText('关键突破', item.breakthrough)}${sectionText('后续影响', item.impact)}<section><h3>相关概念</h3>${concepts.length ? `<div class="chip-row">${concepts.map(concept => `<button type="button" class="chip detail-chip" data-concept="${escapeHtml(concept)}">${escapeHtml(concept)}</button>`).join('')}</div>` : '<p class="detail-empty">资料暂缺</p>'}</section><section class="sources-section"><h3>参考来源</h3>${timelineSourcesMarkup(item.sources || [])}</section></div><footer class="panel-footer"><button type="button" class="button primary" data-action="timeline-explore">探索相关知识 ${icon('arrow',15)}</button><button type="button" class="button ghost icon" aria-label="分享" data-action="share">${icon('share',16)}</button></footer>`;
  }
  function paintTimelinePage() {
    document.body.dataset.page = 'timeline';
    const theme = state.theme || TIMELINE_DEFAULT_TOPIC;
    const date = graphDateLabel(timelineMeta);
    const dataStateChip = timelineStatus === 'ready' ? timelineDataStateChip() : '';
    const focusTag = timelineStatus === 'ready' && timelineFocus
      ? `<button type="button" class="timeline-focus-tag" data-action="clear-focus">${icon('planet',14)}<span>来自知识星球：${escapeHtml(timelineFocus)}</span>${icon('close',13)}</button>`
      : '';
    const header = `<header class="page-head"><div class="page-head-copy"><nav class="page-crumb" aria-label="面包屑"><a href="index.html" data-nav-page="home">首页</a><span>›</span><span>科研时光机</span></nav><h1>${escapeHtml(theme)} · 科研发展</h1><p>沿着关键发现，理解知识的来龙去脉</p><div class="timeline-theme-line"><strong>${escapeHtml(theme)}</strong>${dataStateChip}${focusTag}</div></div><div class="page-head-actions"><button type="button" class="button secondary" data-action="timeline-decades">${icon('timeline',16)}年代定位</button>${timelineStatus === 'ready' ? `<button type="button" class="button ghost" data-action="share">分享</button><button type="button" class="button ghost" data-action="timeline-export">导出</button><button type="button" class="button ghost" data-action="timeline-regenerate">重新生成</button>` : ''}</div></header>`;
    const form = `<section class="panel panel-pad" style="margin-bottom:16px"><form class="hero-form" id="timeline-form"><label class="hero-input-wrap">${icon('search',20)}<input class="input" id="timeline-topic" value="${escapeHtml(theme)}" maxlength="80" aria-label="科学主题" placeholder="输入科学主题，如：人工智能发展史"></label><button class="button primary" type="submit">生成时间轴 ${icon('arrow',15)}</button></form></section>`;

    if (timelineStatus !== 'ready') {
      const body = timelineStatus === 'generating'
        ? `<section class="panel panel-pad timeline-loading" data-od-id="timeline-loading">${timelineProgressMarkup()}</section>`
        : `<section class="panel panel-pad timeline-error" data-od-id="timeline-error">${errorBlockMarkup('E_TIMEOUT', timelineError || '这个主题的时间轴暂时生成失败，换个说法或稍后再试')}</section>`;
      const content = `<main class="page-main" data-od-id="timeline-main">${header}${form}${body}</main>`;
      shell(content, { active: 'timeline', title: `${theme} · 科研时光机 · 知境 AI` });
      bindTimelinePage();
      return;
    }

    const events = timelineData;
    const xs = timelinePositions(events);
    const cards = events.map((item, i) => `<span class="timeline-tick" style="left:${xs[i]}%"></span><span class="timeline-tick minor" style="left:${Math.min(97, xs[i] + 4)}%"></span><div class="timeline-item ${(i === timelineActiveIndex || i === timelineHighlightIndex) ? 'active' : ''}${i === timelineHighlightIndex ? ' is-focus' : ''}" style="left:${xs[i]}%" data-time-item="${i}"><span class="dot"></span><button type="button" data-time-index="${i}" aria-label="${escapeHtml(timelineYearLabel(item.year))} ${escapeHtml(item.event)}"><strong>${escapeHtml(timelineYearLabel(item.year))}</strong><b>${escapeHtml(item.event)}</b><small>${escapeHtml(item.summary)}</small></button></div>`).join('');
    const decadeMarks = [0.1, 0.5, 0.9].map(ratio => {
      const year = events.length ? Math.round((events[0].year + (events[events.length - 1].year - events[0].year) * ratio) / 10) * 10 : 0;
      return `<span class="decade-label" style="left:${8 + ratio * 84}%">${escapeHtml(timelineYearLabel(year))}</span>`;
    }).join('');
    const decadeSet = [...new Set(events.map(item => Math.floor(item.year / 100) * 100))];
    const decadeChips = decadeSet.map(decade => {
      const index = events.findIndex(item => item.year >= decade);
      return `<button type="button" class="chip" data-decade-index="${index < 0 ? 0 : index}">${decade < 0 ? `公元前 ${Math.abs(decade)} 年代` : `${decade}s`}</button>`;
    }).join('');
    const relations = events.slice(1).map((item, i) => `<button type="button" class="relation-row" data-relation-index="${i + 1}"><strong>${escapeHtml(events[i].event)}（${escapeHtml(timelineYearLabel(events[i].year))}）</strong><span class="kind">演进</span><strong>${escapeHtml(item.event)}（${escapeHtml(timelineYearLabel(item.year))}）</strong><small>${escapeHtml(item.summary || '时间上的后续发展')}</small></button>`).join('');
    const active = events[timelineActiveIndex] || events[0] || null;
    const content = `<main class="page-main" data-od-id="timeline-main">${header}${form}
      <section class="timeline-layout"><div class="timeline-main"><div class="timeline-viewport" data-od-id="timeline-track-viewport"><div class="timeline-track"><div class="timeline-axis"></div>${decadeMarks}${cards}</div></div><div class="decade-row" aria-label="年代快速定位">${decadeChips}</div><section class="panel panel-pad"><div class="section-title"><div><h2>理论发展关系</h2><span class="tiny">沿时间脉络建立的关键联系</span></div></div><div class="relation-list">${relations}</div></section></div>
      <aside class="panel timeline-panel" data-od-id="timeline-detail">${timelineDetailMarkup(active)}</aside></section></main>`;
    shell(content, { active: 'timeline', title: `${theme} · 科研时光机 · 知境 AI` });
    bindTimelinePage();
  }
  function bindTimelinePanel() {
    document.querySelector('.timeline-panel [data-action="close-timeline"]')?.addEventListener('click', () => {
      document.querySelector('.timeline-panel').hidden = true;
      document.querySelector('.timeline-item.active button')?.focus();
    });
    const conceptTarget = concept => `knowledge-sphere.html?topic=${encodeURIComponent(state.theme || GRAPH_DEFAULT_TOPIC)}&node=${encodeURIComponent(concept)}`;
    document.querySelectorAll('.timeline-panel [data-concept]').forEach(chip => chip.addEventListener('click', () => { location.href = conceptTarget(chip.dataset.concept); }));
    document.querySelector('.timeline-panel [data-action="timeline-explore"]')?.addEventListener('click', () => {
      const item = timelineData[timelineActiveIndex] || timelineData[0];
      const concept = item && item.relatedConcepts && item.relatedConcepts[0] ? item.relatedConcepts[0] : (item ? item.event : state.theme);
      location.href = conceptTarget(concept);
    });
  }
  function bindTimelinePage() {
    document.getElementById('timeline-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const input = document.getElementById('timeline-topic');
      const value = Array.from(String(input?.value || '').trim()).slice(0, 80).join('');
      if (Array.from(value).length < 2) { toast('请输入至少 2 个字符', true); return; }
      state.theme = value;
      timelineFocus = '';
      timelineHighlightIndex = -1;
      loadTimeline(value);
    });
    document.querySelector('[data-action="timeline-regenerate"]')?.addEventListener('click', () => loadTimeline(state.theme, { force: true, keepTimeline: true }));
    document.querySelector('[data-action="timeline-export"]')?.addEventListener('click', () => openExportDialog('timeline'));
    document.querySelector('[data-action="retry"]')?.addEventListener('click', () => loadTimeline(state.theme, { force: true, keepTimeline: true }));
    document.querySelector('[data-action="timeline-decades"]')?.addEventListener('click', () => { document.querySelector('.decade-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    document.querySelectorAll('[data-decade-index]').forEach(button => button.addEventListener('click', () => scrollTimelineTo(Number(button.dataset.decadeIndex))));
    document.querySelectorAll('[data-time-index]').forEach(button => button.addEventListener('click', () => selectTimelineEvent(Number(button.dataset.timeIndex))));
    document.querySelectorAll('[data-relation-index]').forEach(button => button.addEventListener('click', () => { const index = Number(button.dataset.relationIndex); selectTimelineEvent(index); scrollTimelineTo(index); }));
    document.querySelector('[data-action="clear-focus"]')?.addEventListener('click', () => {
      timelineFocus = '';
      timelineHighlightIndex = -1;
      document.querySelectorAll('.timeline-item').forEach((card, i) => { card.classList.toggle('active', i === timelineActiveIndex); card.classList.remove('is-focus'); });
      document.querySelector('.timeline-focus-tag')?.remove();
      syncTimelineUrl();
    });
    bindTimelinePanel();
  }
  function selectTimelineEvent(index) {
    const item = timelineData[index];
    if (!item) return;
    timelineActiveIndex = index;
    document.querySelectorAll('.timeline-item').forEach((card, i) => card.classList.toggle('active', i === index || i === timelineHighlightIndex));
    const panel = document.querySelector('.timeline-panel');
    if (panel) {
      panel.hidden = false;
      panel.innerHTML = timelineDetailMarkup(item);
      bindTimelinePanel();
    }
  }
  function scrollTimelineTo(index, behavior = 'smooth') {
    const viewport = document.querySelector('.timeline-viewport');
    const item = document.querySelector(`[data-time-item="${index}"]`);
    if (!viewport || !item) return;
    const left = item.offsetLeft + item.offsetWidth / 2 - viewport.clientWidth / 2;
    viewport.scrollTo({ left: Math.max(0, left), behavior });
  }
  function syncTimelineUrl() {
    if (document.body.dataset.page !== 'timeline') return;
    const params = new URLSearchParams();
    if (state.theme) params.set('topic', state.theme);
    if (timelineFocus) params.set('focus', timelineFocus);
    try { if (location.protocol !== 'file:') history.replaceState(null, '', 'timeline.html' + (params.toString() ? '?' + params.toString() : '')); } catch {}
  }
  function applyTimelineFocus() {
    timelineHighlightIndex = -1;
    timelineActiveIndex = 0;
    if (!timelineFocus) return;
    const index = timelineData.findIndex(item => (item.relatedConcepts || []).some(concept => concept === timelineFocus || concept.includes(timelineFocus) || timelineFocus.includes(concept)));
    if (index >= 0) {
      timelineHighlightIndex = index;
      timelineActiveIndex = index;
    }
  }
  /** 真实生成流程：POST /api/timeline；两步进度随请求推进，缓存命中直接渲染 */
  async function loadTimeline(topicInput, options = {}) {
    const topic = Array.from(String(topicInput == null ? '' : topicInput).trim()).slice(0, 80).join('') || TIMELINE_DEFAULT_TOPIC;
    const keepTimeline = Boolean(options.keepTimeline) && timelineData.length > 0;
    const seq = ++timelineRequestSeq;
    if (timelineTimer) { window.clearInterval(timelineTimer); timelineTimer = null; }
    if (timelineController) { try { timelineController.abort(); } catch {} }
    timelineError = null;
    timelineStage = 0;
    timelineElapsed = 0;
    timelineStatus = 'generating';
    state.theme = topic;
    paintTimelinePage();
    timelineTimer = window.setInterval(() => {
      if (seq !== timelineRequestSeq) { window.clearInterval(timelineTimer); timelineTimer = null; return; }
      timelineElapsed += 1;
      if (timelineElapsed >= TIMELINE_STEP_ONE_MS / 1000 && timelineStage === 0) timelineStage = 1;
      if (timelineElapsed >= TIMELINE_TIMEOUT_MS / 1000) { window.clearInterval(timelineTimer); timelineTimer = null; try { timelineController?.abort(); } catch {} }
      paintTimelineProgress();
    }, 1000);
    const controller = new AbortController();
    timelineController = controller;
    const onJobTick = (state) => {
      if (seq !== timelineRequestSeq) return;
      if (typeof state.elapsed === 'number') timelineElapsed = state.elapsed;
      if (state.stage === 'details') timelineStage = Math.max(timelineStage, 1);
      else if (state.stage === 'verify') timelineStage = Math.max(timelineStage, 2);
      paintTimelineProgress();
    };
    try {
      /* 有未过期的同主题任务（切页/刷新回来）时直接续查，避免重复生成 */
      const resumed = options.force ? null : reusableJob('timeline', topic);
      let data;
      if (resumed) {
        data = await pollGenerationJob('timeline', resumed.jobId, controller.signal, onJobTick);
      } else {
        const response = await fetch(TIMELINE_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options.force ? { topic, force: true } : { topic }),
          signal: controller.signal
        });
        data = await response.json().catch(() => null);
        if (seq !== timelineRequestSeq) return;
        if (!response.ok || !data || !data.ok) {
          const failure = new Error((data && data.message) || '这个主题的时间轴暂时生成失败，换个说法或稍后再试');
          failure.code = (data && data.code) || (response.status === 429 ? 'RATE_LIMIT' : response.status === 400 ? 'INVALID_TOPIC' : 'GEN_FAILED');
          throw failure;
        }
        if (data.status === 'pending' && data.jobId) {
          writeJob('timeline', data.jobId, topic);
          data = await pollGenerationJob('timeline', data.jobId, controller.signal, onJobTick);
        }
      }
      if (seq !== timelineRequestSeq) return;
      if (!data || !data.ok || !data.timeline) {
        const failure = new Error((data && data.message) || '这个主题的时间轴暂时生成失败，换个说法或稍后再试');
        failure.code = (data && data.code) || 'GEN_FAILED';
        throw failure;
      }
      clearJob('timeline');
      timelineStage = 2;
      paintTimelineProgress();
      const events = buildTimelineData(data.timeline);
      if (!events.length) throw new Error('这个主题暂时没有可用的时间轴事件');
      timelineData = events;
      if (data.timeline.topic && String(data.timeline.topic).trim()) state.theme = String(data.timeline.topic).trim();
      timelineMeta = {
        source: data.source === 'cache' ? 'cache' : 'generated',
        createdAt: data.cachedAt || data.createdAt || new Date().toISOString()
      };
      timelineStage = 3;
      paintTimelineProgress();
      applyTimelineFocus();
      saveHistory(state.theme, '科研时光机', timelineData.length);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (seq !== timelineRequestSeq) return;
      if (timelineTimer) { window.clearInterval(timelineTimer); timelineTimer = null; }
      timelineStatus = 'ready';
      timelineStage = TIMELINE_STAGES.length;
      paintTimelinePage();
      syncTimelineUrl();
      if (timelineHighlightIndex >= 0) {
        requestAnimationFrame(() => {
          scrollTimelineTo(timelineHighlightIndex);
        });
      }
    } catch (error) {
      if (seq !== timelineRequestSeq) return;
      if (timelineTimer) { window.clearInterval(timelineTimer); timelineTimer = null; }
      clearJob('timeline');
      const aborted = Boolean(error && error.name === 'AbortError');
      const message = aborted
        ? '生成超时，请重试或换个主题'
        : error instanceof TypeError
          ? '网络异常，请检查连接后重试'
          : (error && error.message ? error.message : '这个主题的时间轴暂时生成失败，换个说法或稍后再试');
      if (keepTimeline) {
        timelineStatus = 'ready';
        paintTimelinePage();
        toast(message, true);
        return;
      }
      timelineError = message;
      timelineStatus = 'error';
      paintTimelinePage();
    } finally {
      if (seq === timelineRequestSeq) timelineController = null;
    }
  }
  function renderTimeline() {
    document.body.dataset.page = 'timeline';
    const topicParam = queryParam('topic');
    const focusParam = (queryParam('focus') || '').trim();
    if (topicParam) state.theme = topicParam.slice(0, 80);
    timelineFocus = focusParam.slice(0, 80);
    loadTimeline(state.theme || TIMELINE_DEFAULT_TOPIC);
  }

  function renderProfile() {
    document.body.dataset.page='profile';
    const records=getHistory();
    const linkEntries=(()=>{
      const seen=new Set();const rows=[];
      const norm=name=>String(name||'').trim().replace(/\s+/g,'').replace(/基础$/,'');
      const push=(title,page)=>{
        const name=String(title||'').trim();
        if(!name) return;
        const key=`${page}|${norm(name)}`;
        if(seen.has(key)) return;
        seen.add(key);
        const pick=recallNodePick(name);
        const url=page==='timeline'
          ? `${shareBaseUrl()}timeline.html?topic=${encodeURIComponent(name)}`
          : `${shareBaseUrl()}knowledge-sphere.html?topic=${encodeURIComponent(name)}&view=graph${pick?`&node=${encodeURIComponent(pick)}`:''}`;
        rows.push({name,page,url});
      };
      records.forEach(item=>push(item.title,item.type==='科研时光机'?'timeline':'sphere'));
      push(state.theme||'深度学习','sphere');
      push('深度学习','sphere');
      push('深度学习','timeline');
      return rows;
    })();
    const topicLinkList=linkEntries.map(entry=>`<button type="button" class="notice-card topic-link-row" data-copy-link="${escapeHtml(entry.url)}"><span>${icon(entry.page==='timeline'?'clock':'planet',19)} <strong>${escapeHtml(entry.name)}</strong><small>${entry.page==='timeline'?'科研时光机':'知识星球'} · 点击复制链接</small><small class="topic-link-url">${escapeHtml(entry.url)}</small></span>${icon('copy',16)}</button>`).join('');
    const savedByok=readByokValue();
    const savedByokMask=maskByokValue(savedByok);
    const content=`<main class="page-main" data-od-id="profile-main"><header class="page-head"><div class="page-head-copy"><nav class="page-crumb" aria-label="面包屑"><a href="index.html" data-nav-page="home">首页</a><span>›</span><span>我的</span></nav><h1>我的</h1><p>管理本地探索记录与隐私信息</p></div><div class="page-head-actions"><button class="button secondary" data-action="clear-profile-history">清空历史</button></div></header><section class="panel profile-card"><span class="avatar-large">${icon('user',25)}</span><div><h2>访客模式</h2><p>无需登录 · 探索记录仅保留在当前浏览器</p><button class="button ghost small" style="margin-top:9px" data-action="privacy">了解隐私说明</button></div></section><section style="margin-top:22px"><div class="section-title"><h2>探索历史</h2></div><div class="notice-list">${(records.length?records:[]).map(r=>`<button class="notice-card history-open" data-type="${escapeHtml(r.type)}" data-title="${escapeHtml(r.title)}"><span>${icon(r.type==='科研时光机'?'clock':'planet',19)} <strong>${escapeHtml(r.title)}</strong><small>${escapeHtml(r.type)} · ${escapeHtml(r.when)} · ${r.count} ${r.type === '科研时光机' ? '个事件' : '节点'}</small></span>${icon('arrow',16)}</button>`).join('') || '<p class="tiny">还没有探索记录，去首页搜索一个主题吧</p>'}</div><p class="tiny" style="margin-top:9px">最多显示最近 5 条记录</p></section><section style="margin-top:25px"><div class="section-title"><h2>主题链接</h2></div><div class="notice-list">${topicLinkList}</div><p class="tiny" style="margin-top:9px">链接由主题参数生成，刷新页面或换设备打开依然可用。</p></section><section class="panel panel-pad" style="margin-top:24px" data-od-id="byok-settings"><div class="section-title"><h2>高级设置</h2></div><div style="margin-top:12px"><strong style="font-size:15px">使用我自己的 API Key（高级）</strong><p class="tiny" style="margin-top:8px;line-height:1.6">Key 只保存在本机浏览器，不会上传到知境服务器；填写后问答将使用你自己的额度，不受平台每日限额限制。</p><div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px"><label class="input" style="flex:1 1 240px;display:flex;align-items:center;gap:9px;min-width:0">${icon('lock',16)}<input id="byok-input" type="${savedByok?'text':'password'}" value="${escapeHtml(savedByokMask)}"${savedByok?' readonly':''} autocomplete="off" spellcheck="false" placeholder="粘贴你的 API Key" aria-label="自己的 API Key" style="flex:1;min-width:0;border:0;background:transparent;padding:0"></label><button type="button" class="button primary small" data-action="save-byok">保存</button><button type="button" class="button ghost small" data-action="clear-byok">清除</button></div><p class="tiny" style="margin-top:9px" data-byok-status>${savedByok?`已保存：${escapeHtml(savedByokMask)} · 问答将使用你的额度`:'当前未保存，问答走平台额度'}</p></div></section><section class="panel privacy-panel" style="margin-top:24px"><h2 style="font-size:17px">隐私承诺</h2><ul class="privacy-list"><li>当前仅支持主题输入，暂不支持上传文件；后续开放上传时，文件内容只在本地处理，不上传服务器。</li><li>不收集姓名、学号、手机号或学校等个人信息。</li><li>探索记录保存在当前浏览器，可随时清除。</li></ul></section></main>`;
    shell(content,{active:'profile',title:'我的 · 知境 AI'});
    if (queryParam('state') === 'skeleton') { const list=document.querySelector('.notice-list'); if(list) list.innerHTML=skeletonCardsMarkup(3); }
    document.querySelectorAll('[data-copy-link]').forEach(button=>button.addEventListener('click',async()=>{
      const link=button.dataset.copyLink||'';
      if(await copyText(link)) toast('链接已复制，打开即可看到这个主题');
      else toast(`链接：${link}`,true);
    }));
    document.querySelectorAll('.history-open').forEach(btn=>btn.addEventListener('click',()=>{const title=btn.dataset.title;saveHistory(title,btn.dataset.type);if(btn.dataset.type==='科研时光机'){state.theme=title;go('timeline');}else{state.theme=title;go('map');}}));
    document.querySelector('[data-action="clear-profile-history"]').addEventListener('click',()=>{
      const dialog=document.createElement('div'); dialog.className='dialog-backdrop'; dialog.innerHTML='<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="clear-profile-title"><h2 id="clear-profile-title">清空探索历史？</h2><p>清除后无法恢复此浏览器中的历史记录。</p><div class="dialog-actions"><button class="button ghost" data-cancel>取消</button><button class="button primary" data-confirm>确认清空</button></div></section>'; document.body.append(dialog); dialog.querySelector('[data-cancel]').focus(); dialog.querySelector('[data-cancel]').addEventListener('click',()=>dialog.remove()); dialog.querySelector('[data-confirm]').addEventListener('click',()=>{memoryHistory=[];try{localStorage.removeItem('mindspace-history');}catch{}dialog.remove();renderProfile();toast('探索历史已清空');});
    });
    document.querySelector('[data-action="privacy"]').addEventListener('click',()=>toast('不会上传个人资料或文件内容'));
    document.querySelector('[data-action="save-byok"]')?.addEventListener('click',()=>{
      const field=document.getElementById('byok-input');
      if(!field) return;
      if(field.readOnly){toast('已保存你自己的 API Key');return;}
      const key=field.value.trim();
      if(!key){toast('请先输入你的 API Key',true);return;}
      try{localStorage.setItem(BYOK_KEY,key);}catch{toast('当前浏览器无法保存设置',true);return;}
      renderProfile();
      toast('已保存，问答将使用你自己的额度');
    });
    document.querySelector('[data-action="clear-byok"]')?.addEventListener('click',()=>{
      try{localStorage.removeItem(BYOK_KEY);}catch{}
      renderProfile();
      toast('已清除，恢复使用平台额度');
    });
  }
  function renderShare() {
    document.body.dataset.page='share'; state.activeTab='详情'; readOnlyView=true;
    const sharedTopic=new URLSearchParams(location.search).get('topic');
    if(sharedTopic) state.theme=sharedTopic.slice(0,80);
    loadSphereGraph(state.theme || GRAPH_DEFAULT_TOPIC, { readOnly: true });
  }
  function renderNotFound() {
    document.body.dataset.page='not-found';
    const content=`<main class="error-screen" data-od-id="not-found"><section><div class="nf-illustration" aria-hidden="true"><svg viewBox="0 0 160 160" width="160" height="160" fill="none"><defs><radialGradient id="nf-planet" cx="34%" cy="28%" r="76%"><stop offset="0" stop-color="#DDD9FF"/><stop offset=".22" stop-color="#8B7CFF"/><stop offset=".52" stop-color="#4A3FB0"/><stop offset=".78" stop-color="#1A1E55"/><stop offset="1" stop-color="#0B0E2A"/></radialGradient><radialGradient id="nf-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#8B7CFF" stop-opacity=".42"/><stop offset="1" stop-color="#8B7CFF" stop-opacity="0"/></radialGradient></defs><circle cx="80" cy="88" r="72" fill="url(#nf-glow)"/><circle cx="80" cy="88" r="46" fill="url(#nf-planet)"/><ellipse cx="80" cy="90" rx="68" ry="21" transform="rotate(-18 80 90)" stroke="#B8D9FF" stroke-opacity=".72" stroke-width="3" stroke-linecap="round" stroke-dasharray="116 26 94 30"/><g stroke="#8B7CFF" stroke-width="3" stroke-linecap="round"><rect x="12" y="22" width="26" height="15" rx="7.5" transform="rotate(-18 25 29)"/><rect x="44" y="12" width="26" height="15" rx="7.5" transform="rotate(-18 57 19)"/></g></svg></div><h1>这个链接已失效</h1><p>分享链接有效期为 30 天，或已被创建者删除</p><a class="button primary nf-home" href="index.html">回到首页</a></section></main>`;
    shell(content,{minimal:true,title:'链接已失效 · 知境 AI'});
  }
  function renderDegraded() {
    document.body.dataset.page='degraded';
    loadSphereGraph('深度学习基础', { renderMode: 'degraded' });
  }
  function renderDesignSystem() {
    document.body.dataset.page='design-system';
    const colors=[['页面背景','#0A0E1F'],['面板/卡片','#141830'],['悬浮控件','#1B2040'],['主色起点','#7C5CFF'],['主色终点','#9B7BFF'],['科研青','#38E1D6'],['理论琥珀','#FFB547'],['模型粉','#FF7AC6'],['工具绿','#5BE49B'],['人物蓝','#4FA8FF'],['错误红','#FF5C7A'],['正文白','#FFFFFF'],['次要文字','#9CA3AF'],['弱化文字','#6B7280']];
    const swatches=colors.map(([name,value])=>`<div class="swatch"><div class="swatch-color" style="background:${value}"></div><small>${name}<br>${value}</small></div>`).join('');
    const moduleSamples=modules.map(m=>`<div class="node-spec" data-od-id="node-spec-${m.id}"><span>${m.name}</span></div>`).join('');
    const content=`<main class="page-main" data-od-id="design-system"><header class="page-head"><div><p class="eyebrow">MINDSPACE AI · DESIGN LANGUAGE</p><h1>设计系统与组件规范</h1><p>知境 AI 颜色、排版、节点形状与关键界面状态</p></div></header><div class="spec-grid">
      <section class="panel spec-card"><h2>色彩系统</h2><div class="swatches">${swatches}</div></section>
      <section class="panel spec-card"><h2>字体与字号</h2><div style="display:grid;gap:9px"><strong style="font-size:40px">页面标题 · 40 / 26</strong><strong style="font-size:28px">区块标题 · 28 / 22</strong><strong style="font-size:20px">卡片标题 · 20 / 18</strong><span>正文 · 16–18</span><small class="muted">次要 14 · 弱化 13 · 行高 1.6</small><code class="mono">JetBrains Mono · 数字等宽</code></div></section>
      <section class="panel spec-card"><h2>按钮变体</h2><div class="spec-sample"><button class="button primary">主要操作</button><button class="button secondary">次要操作</button><button class="button ghost">文本操作</button><button class="button ghost" style="color:var(--danger);border-color:rgba(255,92,122,.45)">危险操作</button><button class="button primary icon" aria-label="星球">${icon('planet')}</button></div><p class="tiny" style="margin-top:12px">默认 / 悬停 / 按下 / 禁用 / 键盘焦点均保留可见反馈。</p></section>
      <section class="panel spec-card"><h2>输入与分段选择</h2><label class="tiny">主题输入</label><input class="input" style="margin:6px 0 13px" placeholder="输入课程或科学主题"><div class="segmented"><button aria-pressed="true">主题输入</button><button aria-pressed="false">PDF 资料</button></div></section>
      <section class="panel spec-card"><h2>标签与模块徽标</h2><div class="chip-row"><span class="chip">普通标签</span><span class="chip active">选中标签</span><span class="chip">方法算法</span></div><div class="chip-row" style="margin-top:12px"><span class="source-card verified" style="margin:0;padding:7px"><span class="status-icon">✓</span><strong>已校验</strong></span><span class="source-card curated" style="margin:0;padding:7px"><span class="status-icon">✓</span><strong>预置核验</strong></span><span class="source-card unverified" style="margin:0;padding:7px"><span class="status-icon">△</span><strong>未核验</strong></span><span class="source-card unavailable" style="margin:0;padding:7px"><span class="status-icon">↗</span><strong>不可访问</strong></span></div></section>
      <section class="panel spec-card"><h2>六类知识节点</h2><div class="node-spec-row">${moduleSamples}</div><p class="tiny" style="margin-top:12px">颜色与轮廓共同表达类别；选中、悬停及弱化状态均有额外提示。</p></section>
      <section class="panel spec-card"><h2>星轨、面板与来源</h2><div style="display:grid;gap:11px"><div class="status-line">${icon('timeline',16)} 星轨：默认、关联高亮与弱化状态</div><div class="panel-pad" style="border:1px solid rgba(255,255,255,.12);border-radius:15px;background:rgba(18,23,56,.7)">玻璃态内容面板 · 桌面侧栏</div><div class="source-card verified"><span class="status-icon">✓</span><div><strong>已校验 · 实线青色边框</strong><span>来源状态同时使用文案、形状与颜色</span></div></div><div class="source-card unverified"><span class="status-icon">△</span><div><strong>未核验 · 虚线琥珀边框</strong><span>AI 提供，尚未核验</span></div></div></div></section>
      <section class="panel spec-card"><h2>对话与状态反馈</h2><div class="chat-stack"><div class="bubble user">用户提出的知识问题</div><div class="bubble ai">演示回答不构成来源核验。</div><div class="bubble ai-loading"><i></i><i></i><i></i><span>正在思考…</span></div></div><div class="callout" style="margin-top:13px">${icon('warning',15)} 预置演示数据 · 非实时 AI 生成</div><div class="status-line good" style="margin-top:12px">${icon('check',15)} 操作完成</div></section>
      <section class="panel spec-card"><h2>间距、圆角与层次</h2><div class="chip-row"><span class="chip">4</span><span class="chip">8</span><span class="chip">12</span><span class="chip">16</span><span class="chip">24</span><span class="chip">32</span><span class="chip">48</span></div><div style="display:flex;gap:9px;align-items:center;margin-top:16px"><div style="width:46px;height:32px;border:1px solid var(--border);border-radius:8px"></div><div style="width:46px;height:32px;border:1px solid var(--border);border-radius:16px"></div><div style="width:46px;height:32px;border:1px solid var(--border);border-radius:24px"></div><div style="width:64px;height:32px;border:1px solid var(--border);border-radius:99px"></div></div><p class="tiny" style="margin-top:12px">标签 8 · 控件 12–16 · 桌面卡片 20 · 抽屉 24 · 按钮胶囊 999</p></section>
      <section class="panel spec-card"><h2>交互与无障碍</h2><ul class="privacy-list"><li>所有操作支持键盘聚焦与清晰焦点环。</li><li>常用点击目标适配触屏尺寸。</li><li>正文强调度满足易读对比，状态不只依赖颜色区分。</li><li>减少动态效果设置会停用装饰性动效。</li><li>支持窄屏重排与横向内容局部滚动。</li></ul></section>
    </div></main>`;
    shell(content,{active:'home',title:'设计系统 · 知境 AI'});
    const sampleSlots=document.querySelectorAll('.node-spec');
    sampleSlots.forEach((slot,index)=>{
      const mod=modules[index]; const node={id:`sample-${mod.id}`,name:mod.name,module:mod.id,size:''};
      const row=document.createElement('div'); row.className='node-sample-pair';
      [52,38,28].forEach(size=>{const sample=makeModuleNode(node);sample.removeAttribute('data-node');sample.setAttribute('aria-hidden','true');sample.style.position='static';sample.style.width=`${size}px`;sample.style.height=`${size}px`;sample.style.transform='none';row.append(sample);});
      slot.prepend(row);
    });
  }

  const page=document.body.dataset.page;
    if(page==='home') { if(queryParam('view')==='agent') renderAgent(); else renderHome(); }
  else if(page==='agent') renderAgent();
  else if(page==='sphere' || page==='list') {
    state.view = page === 'list' ? 'list' : (queryParam('view') === 'list' ? 'list' : 'map');
    const demoState = queryParam('state');
    if (['empty', 'skeleton', 'error'].includes(demoState)) {
      renderSphere(state.view, { mode: demoState });
    } else {
      const topicParam = queryParam('topic');
      loadSphereGraph(topicParam || state.theme || GRAPH_DEFAULT_TOPIC);
    }
  }
  else if(page==='timeline') renderTimeline();
  else if(page==='profile') renderProfile();
  else if(page==='share') renderShare();
  else if(page==='degraded') renderDegraded();
  else if(page==='not-found') renderNotFound();
  else if(page==='design-system') renderDesignSystem();
  /* 从往返缓存恢复时重新读取探索历史，避免「我的」页链接列表停留在旧数据 */
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const current = document.body.dataset.page;
    if (current === 'profile') renderProfile();
  });
})();
