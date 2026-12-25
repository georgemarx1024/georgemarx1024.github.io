/* 文学作品页入场动画（照 endfield.hypergryph.com 的加载画面）
 * ============================================================
 * 每次进入 /literature/ 都播一遍，三种进入方式共用这一套：
 *   · 顶栏「LITERATURE 文学作品」
 *   · 首页「文学作品」板块的「更多信息」
 *   · 直接打开 / 刷新 / 浏览器前进后退到该页
 *
 * 画面（见 layout/includes/loading.pug + css/_custom/literature.styl）：
 *   右侧黄色竖条随真实加载进度生长（从上往下），黄色百分比跟着柱尖一起往下滑，
 *   到 100% 后黄色从右向左扫过整屏并淡出，露出文学作品页。
 *
 * 进度模型（和原有 .ak-loading 同一套，绝不凭空上涨）：
 *   0%        —— 文档正在解析 / pjax 正在抓取新页面
 *   25%       —— DOM 就绪（DOMContentLoaded 或 pjax 换页完成）
 *   25%~99.5% —— 页面真实子资源（非懒加载图片、字体）的真实完成比例
 *   100%      —— window.load（整页加载）/ 资源全部就绪（pjax 换页）
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var el = document.getElementById('ak-lit-load');
  if (!el) return;

  var fill = el.querySelector('.ak-lit-load-bar-fill');
  var num = el.querySelector('.ak-lit-load-num');
  // 百分比整块：跟着进度条往下滑（CSS 里 top 0 + translateY 上挪自身高度，见 literature.styl）
  var core = el.querySelector('.ak-lit-load-core');

  // ===== 版权行兼容层 =====
  // 现在的写法（loading.pug）是底栏同款 copyleft 标记 + 年份名字：
  //   <p class="ak-lit-load-copy"><span class="ak-lit-load-cp"><svg…/></span><span class="ak-lit-load-copy-text">2026 Mohistman</span></p>
  // 但 hexo server 会把第一次渲染出来的 HTML 缓存在内存里，模板改了它照旧发旧标记
  // （纯文本「© 2026 Mohistman」）。这里按同一套结构补齐 DOM，样式交给 .ak-lit-load-c* 那几条规则，
  // 于是不管拿到的是新 HTML 还是旧 HTML，看到的都是 copyleft 标记。
  var CP_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24">' +
    '<path d="M0 0h24v24H0z" fill="none"></path>' +
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">' +
    '<circle cx="12" cy="12" r="10"></circle>' +
    '<path d="M9.17 14.83a4 4 0 1 0 0-5.66"></path>' +
    '</g></svg>';

  function syncCopyMark() {
    var copy = el.querySelector('.ak-lit-load-copy');
    if (!copy || copy.querySelector('.ak-lit-load-cp')) return;
    // 去掉旧标记（© / (c) / &copy;），剩下的才是年份 + 名字
    var text = (copy.textContent || '').replace(/^\s*(?:\u00a9|\(c\)|&copy;)\s*/i, '').trim() ||
      (new Date().getFullYear() + ' Mohistman');
    copy.textContent = '';
    var cp = document.createElement('span');
    cp.className = 'ak-lit-load-cp';
    cp.setAttribute('aria-hidden', 'true');
    cp.innerHTML = CP_SVG;
    var label = document.createElement('span');
    label.className = 'ak-lit-load-copy-text';
    label.textContent = text;
    copy.appendChild(cp);
    copy.appendChild(label);
  }

  syncCopyMark();
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 时间常量：HOLD / LEAVE 与 literature.styl 里的动画时长保持一致
  var HOLD = 220;                 // 冲到 100% 后停顿多久再收尾
  var LEAVE = reduce ? 260 : 1000; // 收尾（黄色扫屏 + 淡出）总时长
  var MIN_PJAX = 420;             // pjax 进入时遮罩最少停留
  var MAX_WAIT = 8000;            // 整页加载兜底时限

  var LIT = /\/literature\/?(index\.html)?$/;

  function isLitPath(u) {
    if (!u) return false;
    try {
      return LIT.test(new URL(String(u), location.href).pathname);
    } catch (e) {
      return false;
    }
  }

  // pjax:send 事件里能拿到目标地址的几个位置：
  // 前进后退带 url；点击链接带 triggerElement（被点的 <a>）；表单带 requestOptions.requestUrl。
  // pjax 库把 href 作为 loadUrl 的独立参数传，事件对象上并没有 url，所以得按这几个兜底。
  function targetOf(e) {
    if (!e) return '';
    if (e.url) return e.url;
    var el = e.triggerElement;
    if (el && el.href) return el.href;
    var ro = e.requestOptions;
    if (ro && ro.requestUrl) return ro.requestUrl;
    return '';
  }

  var active = false;   // 遮罩正在显示（含收尾动画）
  var closing = false;  // 已进入收尾：冲 100% → 停 → 扫屏淡出
  var shown = 0;
  var target = 0;
  var raf = 0;
  var imgs = [];
  var fontsDone = false;
  var allDoneAt = 0;
  var shownAt = 0;
  var minShow = 0;
  var timers = [];

  function later(fn, ms) {
    var id = window.setTimeout(function () {
      var i = timers.indexOf(id);
      if (i >= 0) timers.splice(i, 1);
      fn();
    }, ms);
    timers.push(id);
    return id;
  }

  function clearTimers() {
    timers.forEach(function (id) { window.clearTimeout(id); });
    timers = [];
  }

  function render() {
    var pct = Math.max(0, Math.min(100, shown));
    if (fill) fill.style.height = pct.toFixed(2) + '%';
    if (num) num.textContent = String(Math.round(pct));
    // 百分比跟着进度条一起往下滑：锚点 top = 进度百分比，
    // CSS 里那层 translateY 再把整块往上挪自身高度 + 1.66em，底边就压在填充柱尖端上方
    if (core) core.style.top = pct.toFixed(2) + '%';
  }

  function tick() {
    raf = 0;
    if (shown < target) {
      shown += (target - shown) * 0.18;
      if (target - shown < 0.2) shown = target;
      render();
    }
    if (shown < target) raf = window.requestAnimationFrame(tick);
  }

  function step(p) {
    if (closing) return;
    p = Math.min(99.5, Math.max(0, p));
    if (p > target) {
      target = p;
      if (!raf) raf = window.requestAnimationFrame(tick);
    }
  }

  function sync() {
    if (closing) return;
    var done = 0;
    var total = imgs.length + 1; // +1 = 字体
    for (var i = 0; i < imgs.length; i++) {
      if (imgs[i].complete) done++;
    }
    if (fontsDone) done++;
    step(25 + 70 * (done / total));
    // 本页跟踪的资源都就绪后开始计时：外链资源卡住时也不再让遮罩吊着
    allDoneAt = done >= total ? (allDoneAt || Date.now()) : 0;
  }

  function collect() {
    imgs = [];
    fontsDone = false;
    allDoneAt = 0;
    var all = document.images || [];
    for (var i = 0; i < all.length; i++) {
      var im = all[i];
      if (im.getAttribute('loading') === 'lazy') continue; // 懒加载不参与首屏进度
      if (!im.getAttribute('src')) continue;
      imgs.push(im);
      if (!im.complete) {
        im.addEventListener('load', sync);
        im.addEventListener('error', sync);
      }
    }
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () {
        fontsDone = true;
        sync();
      }, function () {
        fontsDone = true;
        sync();
      });
    } else {
      fontsDone = true;
    }
    sync();
  }

  // 开始一轮：复位并挂上遮罩（<html> 上的 .ak-lit-enter 就是遮罩的显示开关）
  function start(minimum) {
    clearTimers();
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
    active = true;
    closing = false;
    shown = 0;
    target = 0;
    imgs = [];
    fontsDone = false;
    allDoneAt = 0;
    shownAt = Date.now();
    minShow = minimum || 0;
    // 首访的神经连接动画（.ak-neural，z-index 同为 9999 且排在后面）还在跑时让位给这套
    var neural = document.getElementById('ak-neural');
    if (neural) neural.remove();
    root.classList.remove('ak-entrance');
    el.classList.remove('is-leaving');
    root.classList.add('ak-lit-enter');
    render();
    raf = window.requestAnimationFrame(tick);
  }

  // 收尾：冲 100% → 停 HOLD → 黄色扫屏 + 淡出
  function finish() {
    if (!active || closing) return;
    closing = true;
    target = 100;
    if (!raf) raf = window.requestAnimationFrame(tick);
    var wait = Math.max(0, minShow - (Date.now() - shownAt));
    later(function () {
      if (shown < 100) {
        shown = target = 100;
        render();
      }
      later(function () {
        el.classList.add('is-leaving');
        later(cleanup, LEAVE);
      }, HOLD);
    }, wait);
  }

  // 收尾动画结束（或被中途打断）后复位，遮罩彻底隐藏
  function cleanup() {
    clearTimers();
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
    active = false;
    closing = false;
    shown = 0;
    target = 0;
    imgs = [];
    fontsDone = false;
    allDoneAt = 0;
    el.classList.remove('is-leaving');
    root.classList.remove('ak-lit-enter');
    render();
  }

  // 给 loading.pug 里的 Arknights 进度条留一个「立刻收掉文学加载页」的入口
  // （在 /literature/ 上还没播完就点去别的页面时用）
  window.__akLitRelease = function () {
    if (active) cleanup();
  };

  // ===== 整页进入（直接打开 / 刷新 / 前进后退）：<html> 上的类已在解析阶段挂好 =====
  if (isLitPath(location.pathname)) {
    start(0);
    if (document.readyState === 'complete') {
      shown = target = 100;
      render();
      later(finish, 120);
    } else {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
          if (!active || closing) return;
          step(25);
          collect();
        });
      } else {
        step(25);
        collect();
      }
      window.addEventListener('load', finish);
      window.addEventListener('pageshow', function (e) {
        if (e.persisted) finish();
      });
      // 资源就绪但 window.load 迟迟不来（外链资源卡住）时的兜底
      window.setInterval(function () {
        if (closing) return;
        if (allDoneAt && Date.now() - allDoneAt > 2000) finish();
      }, 400);
      // 最终兜底：无论如何不让遮罩超过 MAX_WAIT
      later(finish, MAX_WAIT);
    }
  }

  // ===== 站内进入 / 离开 =====
  // ① 点击链接（含顶栏 LITERATURE、首页「文学作品」板块的「更多信息」，以及站内任何指向该页的链接）：
  //    在捕获阶段先挂上遮罩，让加载页从点击那一刻就开始播（比 pjax 的抓取还早）
  document.addEventListener('click', function (ev) {
    if (!ev || ev.defaultPrevented) return;
    if (ev.which > 1 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var node = ev.target;
    while (node && node !== document && node.nodeType === 1) {
      if (node.tagName === 'A' && node.getAttribute('href')) {
        if (node.target && node.target !== '_self') return;
        if (isLitPath(node.href) && !active) start(MIN_PJAX);
        return;
      }
      node = node.parentNode;
    }
  }, true);

  // ② 浏览器前进 / 后退：location 已经切到目标地址，命中就播
  window.addEventListener('popstate', function () {
    if (isLitPath(location.pathname) && !active) start(MIN_PJAX);
  });

  // ③ pjax 自己发起的换页（程序调用 loadUrl 等）：从事件里兜底取目标地址
  document.addEventListener('pjax:send', function (e) {
    var url = targetOf(e);
    if (isLitPath(url)) {
      // 进入文学作品页：播这套入场动画（点击/后退那两路已经开播时就不重来）
      if (!active) start(MIN_PJAX);
      return;
    }
    // 目标是别的页面：如果这套遮罩还开着（中途点走），立刻放掉，交给原来的加载页
    if (active) cleanup();
  });

  document.addEventListener('pjax:success', function () {
    if (!active || closing) return;
    step(25);
    collect();
  });

  document.addEventListener('pjax:complete', function () {
    if (!active || closing) return;
    var t0 = Date.now();
    var wait = window.setInterval(function () {
      if (closing || !active) {
        window.clearInterval(wait);
        return;
      }
      if (allDoneAt || Date.now() - t0 > 900) {
        window.clearInterval(wait);
        finish();
      }
    }, 100);
  });

  document.addEventListener('pjax:error', function () {
    if (active) finish();
  });
})();
