/* 文学作品页右侧轮播（5 张作品图）—— 照 ak.hypergryph.com/#information 的 swiper 行为
 * ------------------------------------------------------------
 * ak 那边是 Swiper：autoplay.delay = 5s、speed 默认 .3s、不循环（loop false）、
 * 也没有 rewind —— 于是跑到最后一张（isEnd）时 autoplay 会执行 `slideTo(0, speed)`：
 * 用同一个 .3s 过渡把轨道快速拉回第 1 张（看着就是「第五张快速轮播回到第一张」）。
 * 滚动条也是 Swiper 的 scrollbar：dragSize = 轨道 / 5（五等分），
 * translate = (轨道 - 滑块) * progress，progress = idx / (n - 1) ——
 * 化简后正好是：滑块宽 20%、每走一张往右挪自己一个身位（20%），和轮播同速。
 *
 * 另外照搬 grabCursor（鼠标抓手）与 scrollbar.draggable（能拖着滑块走）。
 * 全局脚本：pjax 只换 main > article，模板里的内联脚本不会重跑，所以放这里；
 * 初始化跟着 load / pjax 事件走，容器上打个标记防止重复接管。
 */
(function () {
  'use strict';

  var AUTOPLAY = 5000;  // ak: autoplay: { delay: 5e3 }
  var SPEED = 300;      // Swiper 默认 speed: 300ms

  function init() {
    var root = document.querySelector('.ak-lit-sec');
    if (!root) return;
    if (root.dataset.akLitBanner === '1') return; // 这份 DOM 已接管过
    var viewport = root.querySelector('.ak-lit-banner-viewport');
    var track = root.querySelector('.ak-lit-banner-track');
    var scroll = root.querySelector('.ak-lit-scroll');
    var drag = root.querySelector('.ak-lit-scroll-drag');
    if (!viewport || !track) return;
    var slides = [].slice.call(track.querySelectorAll('.ak-lit-banner-slide'));
    if (slides.length < 2) return;
    root.dataset.akLitBanner = '1';

    var n = slides.length;
    var idx = 0;
    var timer = 0;

    // —— 左下角信息块（官网的 currentBannerInfo）：文案跟着当前这一张走 ——
    var feature = root.querySelector('.ak-lit-feature');
    var featureTitle = feature && feature.querySelector('.ak-lit-feature-title');
    var featureDate = feature && feature.querySelector('.ak-lit-feature-date');
    var featureShown = -1;

    function syncFeature() {
      if (!feature || featureShown === idx) return;
      var animate = featureShown >= 0;   // 首屏那次不播动画（模板里已经是第 1 张的文案）
      featureShown = idx;
      var slide = slides[idx];
      var title = slide.getAttribute('data-title');
      var date = slide.getAttribute('data-date');
      if (title && featureTitle) featureTitle.textContent = title;
      if (date && featureDate) featureDate.textContent = date;
      if (animate) {
        feature.classList.remove('is-swap');
        void feature.offsetWidth;        // 强制回流，动画才能重放
        feature.classList.add('is-swap');
      }
    }

    function setTrack(x, animate) {
      track.style.transition = animate === false ? 'none' : '';
      track.style.transform = 'translate3d(' + x + '%, 0, 0)';
    }

    function paint() {
      if (drag) {
        drag.style.width = (100 / n) + '%';
        drag.style.transform = 'translate3d(' + (idx * 100) + '%, 0, 0)';
        drag.style.transition = '';
      }
      track.setAttribute('data-active', String(idx));
      syncFeature();
    }

    // 到某一张（animate 默认带过渡）。末张再 +1 时回到 0 —— 正是 ak 的快速回卷
    function go(i, animate) {
      idx = ((i % n) + n) % n;
      setTrack(-idx * 100, animate);
      paint();
    }

    function next() {
      go(idx + 1, true);
    }

    function stop() {
      if (timer) { window.clearTimeout(timer); timer = 0; }
    }

    function schedule() {
      stop();
      timer = window.setTimeout(function () {
        next();
        schedule();
      }, AUTOPLAY);
    }

    go(0, false);
    schedule();

    // —— 鼠标拖 / 触屏滑：照 Swiper 的手势（松手超过 15% 就翻页）——
    var dragging = false;
    var startX = 0;
    var delta = 0;

    function onDown(ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      dragging = true;
      startX = ev.clientX;
      delta = 0;
      stop();
      setTrack(-idx * 100, false);
      viewport.style.cursor = 'grabbing';
      if (viewport.setPointerCapture) {
        try { viewport.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      }
    }

    function onMove(ev) {
      if (!dragging) return;
      delta = ev.clientX - startX;
      var w = viewport.clientWidth || 1;
      // 临场位移按像素换成百分比（-idx*100% 之后再叠加）：
      // 向左拖（delta 负）轨道继续往左走，正好露出下一张
      var shift = (delta / w) * 100;
      track.style.transition = 'none';
      track.style.transform = 'translate3d(' + (-idx * 100 + shift) + '%, 0, 0)';
      // 滚动条滑块也跟着手指走（Swiper 里 progress 是和 translate 同步的）
      if (drag) {
        var p = (-idx * 100 + shift) / (-100 * (n - 1));
        p = Math.max(0, Math.min(1, p));
        drag.style.transition = 'none';
        drag.style.transform = 'translate3d(' + (p * (n - 1) * 100) + '%, 0, 0)';
      }
    }

    function onUp() {
      if (!dragging) return;
      dragging = false;
      viewport.style.cursor = '';
      var w = viewport.clientWidth || 1;
      if (delta <= -w * 0.15) go(idx + 1, true);
      else if (delta >= w * 0.15) go(idx - 1, true);
      else go(idx, true);
      schedule();
    }

    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('pointermove', onMove);
    viewport.addEventListener('pointerup', onUp);
    viewport.addEventListener('pointercancel', onUp);

    // —— 拖动滚动条：位置直接映射到进度（照 Swiper scrollbar 的 draggable）——
    if (scroll && drag) {
      var scrubbing = false;

      // 照 Swiper scrollbar 的算法：滑块中心跟着指针，
      // progress = (指针 x − 滑块一半宽) / (轨道宽 − 滑块宽)
      function progressAt(ev) {
        var r = scroll.getBoundingClientRect();
        var dw = drag.getBoundingClientRect().width || 0;
        var span = r.width - dw;
        if (!r.width || span <= 0) return 0;
        var p = (ev.clientX - r.left - dw / 2) / span;
        return Math.max(0, Math.min(1, p));
      }

      function seek(ev) {
        var p = progressAt(ev);
        var target = Math.round(p * (n - 1));
        if (target !== idx) go(target, true);
      }

      scroll.addEventListener('pointerdown', function (ev) {
        if (ev.button !== undefined && ev.button !== 0) return;
        scrubbing = true;
        stop();
        ev.preventDefault();
        seek(ev);
        if (scroll.setPointerCapture) {
          try { scroll.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
        }
      });
      scroll.addEventListener('pointermove', function (ev) {
        if (!scrubbing) return;
        seek(ev);
      });
      var endScrub = function () {
        if (!scrubbing) return;
        scrubbing = false;
        schedule();
      };
      scroll.addEventListener('pointerup', endScrub);
      scroll.addEventListener('pointercancel', endScrub);
    }

    // 页面切走再回来（bfcache）时把计时器接上
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop();
      else schedule();
    });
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
