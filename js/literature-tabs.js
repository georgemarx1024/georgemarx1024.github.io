/* 文学作品页（/literature/）的四个分类标签：点哪个就显示哪一栏，右侧进度条滑块跟着走
 * ------------------------------------------------------------
 * 放在全局脚本里做事件委托：pjax 只替换 main > article，文章里的内联脚本不会重跑，
 * 所以不能把这段写进模板（之前写在 literature.pug 里，pjax 进来后点标签没反应）。
 * 初始化跟着 load / pjax 事件走，DOM 一换就重新接管新节点。
 */
(function () {
  'use strict';

  function init() {
    var root = document.querySelector('.ak-lit-sec');
    if (!root) return;
    if (root.dataset.akLitTabs === '1') return; // 这一份 DOM 已经接管过
    var tabs = [].slice.call(root.querySelectorAll('.ak-lit-tab'));
    var panels = [].slice.call(root.querySelectorAll('.ak-lit-list'));
    var drag = root.querySelector('.ak-lit-scroll-drag');
    if (!tabs.length) return;
    root.dataset.akLitTabs = '1';

    function select(tab) {
      var id = tab.getAttribute('data-tab');
      var idx = tabs.indexOf(tab);
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      panels.forEach(function (p) {
        p.hidden = p.getAttribute('data-panel') !== id;
      });
      if (drag) {
        // 滑块占的宽度 = 一个分类（四等分），位置跟着当前分类走
        drag.style.width = (100 / tabs.length) + '%';
        drag.style.left = (idx * 100 / tabs.length) + '%';
      }
    }

    root.addEventListener('click', function (ev) {
      var node = ev.target;
      while (node && node !== root) {
        if (node.classList && node.classList.contains('ak-lit-tab')) {
          select(node);
          return;
        }
        node = node.parentNode;
      }
    });

    select(tabs.filter(function (t) { return t.classList.contains('is-active'); })[0] || tabs[0]);
  }

  function boot() {
    try { init(); } catch (e) { /* ignore */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  document.addEventListener('pjax:success', boot);
  document.addEventListener('pjax:complete', boot);
  window.addEventListener('load', boot);
})();
