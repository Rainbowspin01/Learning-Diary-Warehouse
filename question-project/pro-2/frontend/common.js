// 各页面共用的 DOM 工具函数

// 按 id 获取元素
function byId(id) {
  return document.getElementById(id);
}

// 通过 hidden 属性控制元素显示与隐藏
function setHidden(el, hidden) {
  if (!el) return;
  if (hidden) {
    el.setAttribute('hidden', '');
  } else {
    el.removeAttribute('hidden');
  }
}
