/* 博客列表右边缘对齐顶栏 ABOUT 文字的右边缘 */
(function () {
  'use strict';

  function findAbout() {
    return (
      document.querySelector('.ak-nav a[href="/about/"]') ||
      document.querySelector('.ak-nav a[href="/about"]') ||
      document.querySelector('a[href="/about/"]')
    );
  }

  function align() {
    var list = document.getElementById('blog-list');
    if (!list) return;
    var about = findAbout();
    if (!about) return;
    if (window.innerWidth < 1200) {
      list.style.marginRight = '';
      return;
    }
    list.style.marginRight = '';
    var listRight = list.getBoundingClientRect().right;
    var aboutRight = about.getBoundingClientRect().right;
    var delta = Math.round(listRight - aboutRight);
    list.style.marginRight = delta + 'px';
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
