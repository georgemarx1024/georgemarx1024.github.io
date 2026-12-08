/* 博客页对齐：
 *   1) 博客列表右边缘 = 顶栏「友链（LINKS）」左边缘
 *   2) 标签栏右边缘 = 顶栏右上角首个图标的左边缘
 */
(function () {
  'use strict';

  function findLinks() {
    return (
      document.querySelector('.ak-nav a[href="/links"]') ||
      document.querySelector('.ak-nav a[href="/links/"]')
    );
  }

  function findFirstIcon() {
    var acts = document.querySelector('.ak-actions');
    return acts ? acts.querySelector('.ak-btn, button') : null;
  }

  function align() {
    var list = document.getElementById('blog-list');
    var tags = document.getElementById('blog-tags');
    if (!list || !tags) return;
    var links = findLinks();
    var icon = findFirstIcon();
    if (!links || !icon) return;
    list.style.marginRight = '';
    tags.style.marginRight = '';
    if (window.innerWidth < 1200) return;

    var wrapRight = tags.getBoundingClientRect().right;
    var tagsWidth = tags.getBoundingClientRect().width;
    var wrap = document.getElementById('blog-wrap');
    var gap = 40;
    if (wrap) {
      var g = getComputedStyle(wrap).columnGap || getComputedStyle(wrap).gap;
      if (g) gap = parseFloat(g) || gap;
    }
    var linksLeft = Math.round(links.getBoundingClientRect().left);
    var iconLeft = Math.round(icon.getBoundingClientRect().left);

    // 标签栏：右边缘贴到首个图标左边
    var tagsMargin = Math.round(wrapRight - iconLeft);
    // 列表：右边缘贴到“友链”左边（扣除标签栏宽度与间距）
    var listMargin = Math.round(iconLeft - tagsWidth - gap - linksLeft);

    tags.style.marginRight = tagsMargin + 'px';
    list.style.marginRight = listMargin + 'px';
  }

  window.addEventListener('load', align);
  window.addEventListener('resize', align);
  document.addEventListener('pjax:success', align);
  // 字体/布局可能稍后才稳定：加载后 3 秒内逐帧重算，确保最终收敛
  var t0 = performance.now();
  (function tick() {
    align();
    if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
  })();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(align).catch(function () {});
  }
  if (document.readyState !== 'loading') align();
})();
