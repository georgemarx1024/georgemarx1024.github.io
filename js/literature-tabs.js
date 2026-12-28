/* 文学作品页（/literature/）的四个分类标签：点哪个就显示哪一栏
 * ------------------------------------------------------------
 * 放在全局脚本里做事件委托：pjax 只替换 main > article，文章里的内联脚本不会重跑，
 * 所以不能把这段写进模板（之前写在 literature.pug 里，pjax 进来后点标签没反应）。
 * 初始化跟着 load / pjax 事件走，DOM 一换就重新接管新节点。
 *
 * 注：大图下方的黄色滑块（.ak-lit-scroll-drag）现在归右侧 5 张轮播管
 *     （见 js/literature-banner.js，五等分、跟着轮播图走），标签切换不再动它。
 */
(function () {
  'use strict';

  /* 兜底：老 HTML 里可能没有 js/literature-banner.js 的 <script> 标签
   * （比如本地 hexo server 没重启，它把旧的 layout 发出来 —— 那时模板里已经有轮播的
   *  标记结构、却没有轮播脚本，于是图片根本不会动）。
   * literature-tabs.js 是这一页最早的全局脚本，旧 HTML 里一定带着它，
   * 所以由它检查并补上同目录的 literature-banner.js（版本号沿用自己 src 上的 ?v=）。
   */
  function ensureBanner() {
    if (document.querySelector('script[src*="literature-banner.js"]')) return;
    if (document.querySelector('script[data-ak-lit-banner]')) return;
    var self = document.currentScript || document.querySelector('script[src*="literature-tabs.js"]');
    var src = '/js/literature-banner.js';
    if (self && self.src) {
      // 同目录、同一个版本号（asset_ver 是整个 js 目录的最大 mtime，两份脚本共用）
      src = self.src.replace(/literature-tabs\.js/, 'literature-banner.js');
    }
    var s = document.createElement('script');
    s.src = src;
    s.defer = true;
    s.setAttribute('data-ak-lit-banner', '1');
    (document.head || document.documentElement).appendChild(s);
  }

  function init() {
    var root = document.querySelector('.ak-lit-sec');
    if (!root) return;
    ensureBanner();                       // 只有真的是文学作品页才需要补轮播脚本
    if (root.dataset.akLitTabs === '1') return; // 这一份 DOM 已经接管过
    var tabs = [].slice.call(root.querySelectorAll('.ak-lit-tab'));
    var panels = [].slice.call(root.querySelectorAll('.ak-lit-list'));
    if (!tabs.length) return;
    root.dataset.akLitTabs = '1';

    function select(tab) {
      var id = tab.getAttribute('data-tab');
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      panels.forEach(function (p) {
        p.hidden = p.getAttribute('data-panel') !== id;
      });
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
