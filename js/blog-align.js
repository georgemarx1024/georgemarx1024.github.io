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

  function findAboutCn() {
    var a =
      document.querySelector('.ak-nav a[href="/about"]') ||
      document.querySelector('.ak-nav a[href="/about/"]');
    return a ? a.querySelector('.ak-nav-cn') || a : null;
  }

  function findLogo() {
    var img = document.querySelector('.ak-logo img');
    return img || document.querySelector('.ak-logo') || null;
  }

  // 「顶栏 logo 的右边缘」= logo 图片里中文站名最后一个字（…花圃 的「圃」）的最右边，
  // 不是图片盒子的右边缘（图片右侧自带留白）。这里用 canvas 量一次图片内最上面那条
  // 墨迹带（中文站名那一行）最右侧有像素的列，得到它在图片宽度中的相对位置并缓存。
  // 量不出来时用 LOGO_INK_RATIO_FALLBACK（= title_logo.png 实测：3458 / 3800 = 0.91）。
  var LOGO_INK_RATIO_FALLBACK = 0.91;
  var logoInkRatio = null;

  function measureLogoInkRatio(img) {
    if (logoInkRatio !== null) return logoInkRatio;
    try {
      var natW = img.naturalWidth;
      var natH = img.naturalHeight;
      if (!natW || !natH) return null;
      var w = Math.min(1000, natW);
      var h = Math.round(natH * (w / natW));
      var cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      var ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      var data = ctx.getImageData(0, 0, w, h).data;
      var ALPHA_MIN = 16;
      // 第一条墨迹带（最上面那一行字）
      var bandStart = -1;
      var bandEnd = -1;
      for (var y = 0; y < h; y++) {
        var ink = 0;
        for (var x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > ALPHA_MIN) {
            ink = 1;
            break;
          }
        }
        if (ink) {
          if (bandStart < 0) bandStart = y;
          bandEnd = y;
        } else if (bandStart >= 0) break;
      }
      if (bandStart < 0) return null;
      var maxX = -1;
      for (var y2 = bandStart; y2 <= bandEnd; y2++) {
        for (var x2 = w - 1; x2 > maxX; x2--) {
          if (data[(y2 * w + x2) * 4 + 3] > ALPHA_MIN) {
            maxX = x2;
            break;
          }
        }
      }
      if (maxX < 0) return null;
      logoInkRatio = (maxX + 1) / w;
      return logoInkRatio;
    } catch (e) {
      return null;
    }
  }

  // 返回 logo 里中文站名最后一个字的右边缘（视口 x 坐标）
  function logoSiteNameRight() {
    var el = findLogo();
    if (!el) return null;
    var rect = el.getBoundingClientRect();
    var img = el.tagName === 'IMG' ? el : el.querySelector('img');
    var ratio = null;
    if (img && img.complete && img.naturalWidth) ratio = measureLogoInkRatio(img);
    if (ratio == null) ratio = LOGO_INK_RATIO_FALLBACK;
    return Math.round(rect.left + rect.width * ratio);
  }

  // 关于页「内容列右边缘 → 目录左边缘」的间距：about.styl 里
  // .ak-about { grid-template-columns: minmax(0, 47.5rem) 15rem; gap: 2.5rem }，
  // 这个 gap 就是内容列与目录之间的距离（实测 2048/2560/1600/1280 都是 40px）。
  // 用 rem × 根字号换算，跟随根字号变化。
  function aboutTocGap() {
    var root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return Math.round(2.5 * root);
  }

  // 文章页：
  //   1) 右侧「关于页同款」目录面板：左边缘 = 顶栏「关于」的「关」左边缘，
  //      上边缘 = 文章板块 #post-bg 的上边缘（面板整块据此上下移动）
  //   2) #post-bg（文章板块）右边缘 = 目录面板左边缘 − 关于页「内容列→目录」的间距（2.5rem，
  //      即与关于页一样的板块↔目录间距）；目录不可用时退回「顶栏 LINKS 的 S 右边缘 + 5px」
  //   3) #post-bg 左边缘 = CSS 默认位置再向左移 x/2，
  //      x = 板块左边缘到顶栏左上角 logo（中文站名最后一个字「圃」）右边缘的距离
  function applyPostAlign() {
    var bg = document.getElementById('post-bg');
    if (!bg) return;
    var toc = document.querySelector('.ak-post-toc');
    bg.style.width = '';
    bg.style.marginLeft = '';
    if (toc) {
      toc.style.left = '';
      toc.style.top = '';
      toc.style.maxWidth = '';
      toc.style.maxHeight = '';
    }
    if (window.innerWidth < 1200) return;

    // 基准位置（CSS 默认 margin-left）下的左边缘与 margin
    var baseLeft = Math.round(bg.getBoundingClientRect().left);
    var baseMargin = parseFloat(getComputedStyle(bg).marginLeft) || 0;

    // 左边缘：向 logo 方向挪 x/2（x ≤ 0 时说明已经贴到/越过 logo，不动）
    var logoTextRight = logoSiteNameRight();
    var left = baseLeft;
    if (logoTextRight != null) {
      var x = baseLeft - logoTextRight;
      if (x > 0) {
        var shift = Math.round(x / 2);
        left = baseLeft - shift;
        bg.style.marginLeft = baseMargin - shift + 'px';
      }
    }

    // 目录面板位置：左边缘贴顶栏「关于」的「关」；上边缘与文章板块（#post-bg）上边缘平齐，
    // 以此为准整块目录面板跟着上下移动（面板是 fixed，所以 top 要按「未滚动时」的板块 top 算）
    var tocLeft = null;
    if (toc) {
      var aboutCn = findAboutCn();
      if (aboutCn) {
        tocLeft = Math.round(aboutCn.getBoundingClientRect().left);
        toc.style.left = tocLeft + 'px';
        var mainEl = document.querySelector('main');
        var scrolled = mainEl ? mainEl.scrollTop : 0;
        var tocTop = Math.round(bg.getBoundingClientRect().top + scrolled);
        toc.style.top = tocTop + 'px';
        // 面板底部留 24px，避免溢出视口（原来 CSS 里写的 100vh - 13rem 是按 top 150 算的）
        toc.style.maxHeight = Math.max(200, window.innerHeight - tocTop - 24) + 'px';
        // 目录面板按内容撑开（不换行），但不超过视口右边缘
        toc.style.maxWidth = Math.max(240, window.innerWidth - tocLeft - 24) + 'px';
      }
    }

    // 右边缘：距目录左缘 = 关于页「内容列→目录」的间距
    var right = null;
    if (tocLeft != null) {
      right = tocLeft - aboutTocGap();
    } else {
      var links = findLinks();
      if (links) {
        var en = links.querySelector('.ak-nav-en') || links;
        right = Math.round(en.getBoundingClientRect().right) + 5;
      }
    }
    if (right != null && right > left) bg.style.width = right - left + 'px';
  }

  function alignPost() {
    if (!document.getElementById('post-bg')) return;
    applyPostAlign();

    // 宽度算完才放出文章板块：首屏（或 pjax 换页）时先挂着 pending 类，
    // 免得读者先看到满宽板块、再看着它「变窄」。字体就绪后再算一次才放行。
    if (fontsSettled()) revealPost();
    else if (document.fonts && document.fonts.ready) {
      document.fonts.ready
        .then(function () {
          applyPostAlign();
          revealPost();
        })
        .catch(revealPost);
    } else revealPost();
  }

  // ——— 文章板块进场前先隐藏（避免宽度先错后对的闪烁/变窄） ———
  var pendingTimer = null;

  function fontsSettled() {
    return !document.fonts || document.fonts.status === 'loaded';
  }

  function markPostPending() {
    var body = document.body;
    if (!body || !document.getElementById('post-bg')) return;
    body.classList.add('ak-post-pending');
    if (pendingTimer) clearTimeout(pendingTimer);
    // 兜底：字体迟迟不就绪也不让文章一直藏着
    pendingTimer = setTimeout(revealPost, 1500);
  }

  function revealPost() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    if (document.body) document.body.classList.remove('ak-post-pending');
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


  // 底栏位置同步：文章页的 .ak-blog-shell 渲染在 main 内部（跟着内容滚、物理在最下面），
  // 其它页在 body 里（博客列表页靠 body 的 flex 列布局钉在底部）。
  // pjax 只替换 main > article 与 #aside-block，底栏不会被带进来/带出去，
  // 所以从列表页 pjax 进文章页时底栏会留在 body、跑到 main 下面（不再随内容滚动）——
  // 这里按当前页面类型把它挪到该在的位置。
  function syncFooterPlacement() {
    var body = document.body;
    var mainEl = document.querySelector('main');
    var shell = document.querySelector('.ak-blog-shell');
    if (!body || !mainEl || !shell) return;
    var isPost = body.classList.contains('ak-post-page');
    if (isPost) {
      if (shell.parentElement !== mainEl) mainEl.appendChild(shell);
    } else if (shell.parentElement === mainEl) {
      body.appendChild(shell);
    }
  }

  // 页面类同步：pjax 只替换 main > article，body 类不会自动更新，
  // 这里按路径重新设置（首页 / 关于 / 博客列表 / 文章页），保证各页布局正确。
  function syncPageClass() {
    var path = location.pathname;
    var want = '';
    if (/^\/$/.test(path)) want = 'ak-home-page';
    else if (/^\/about\/?$/.test(path)) want = 'ak-about-page';
    else if (/^\/projects\/?$/.test(path)) want = 'ak-projects-page';
    else if (/^\/links\/?$/.test(path)) want = 'ak-links-page';
    else if (/^\/literature\/?$/.test(path)) want = 'ak-literature-page';
    else if (/^\/blog(\/page\/\d+)?\/?$/.test(path)) want = 'ak-blog-list-page';
    else if (/^\/\d{4}\/\d{1,2}\/\d{1,2}\//.test(path)) want = 'ak-post-page';
    // 路径万一匹配不上（例如 /projects/index.html、老脚本、被改过的链接），
    // 按页面内容兜底判断 —— 否则这里会把所有页面类都清掉，
    // 关于页/项目页的壳层样式一丢，左侧栏又冒出来、正文被挤成窄条。
    if (!want) {
      if (document.querySelector('#blog-list')) want = 'ak-blog-list-page';
      else if (document.querySelector('#post-bg')) want = 'ak-post-page';
      else if (document.querySelector('.ak-projects-shell')) want = 'ak-projects-page';
      else if (document.querySelector('.ak-links-shell')) want = 'ak-links-page';
      else if (document.querySelector('.ak-literature-shell')) want = 'ak-literature-page';
      else if (document.querySelector('.ak-home-shell')) want = 'ak-home-page';
      else if (document.querySelector('.ak-about-shell')) want = 'ak-about-page';
    }
    var body = document.body;
    if (!body) return;
    ['ak-home-page', 'ak-about-page', 'ak-projects-page', 'ak-links-page', 'ak-literature-page', 'ak-blog-list-page', 'ak-post-page'].forEach(function (c) {
      body.classList.toggle(c, want === c);
    });
    syncFooterPlacement();
    watchArticle();
  }
  window.addEventListener('load', syncPageClass);
  document.addEventListener('pjax:success', syncPageClass);
  document.addEventListener('pjax:complete', syncPageClass);
  if (document.readyState !== 'loading') syncPageClass();

  function alignAll() {
    align();
    alignPost();
  }

  // 换页后布局可能还要过一小会儿才定下来（body 类切换让 aside 重新显示、
  // 新文章的字形/图片加载等）—— 只算一次容易算在旧布局上，
  // 于是隔一段时间就永远停在错的位置（表现为「要刷新一次才对上」）。
  // 所以换页后再跑一段逐帧重算，和首屏那 3 秒一样。
  function kickRealign() {
    var start = performance.now();
    (function tickAfterPjax() {
      alignAll();
      if (performance.now() - start < 3000) requestAnimationFrame(tickAfterPjax);
    })();
  }

  // pjax 换页：新文章先挂 pending，对齐完（同一帧内）再放出来
  function onPjax() {
    syncPageClass();
    markPostPending();
    alignAll();
    kickRealign();
  }

  window.addEventListener('load', alignAll);
  window.addEventListener('resize', alignAll);
  document.addEventListener('pjax:success', onPjax);
  // pjax:complete 比 success 晚，主题/其它脚本可能在这中间改了 DOM，
  // 这里再校一次（不重复挂 pending，避免闪）
  document.addEventListener('pjax:complete', function () {
    syncPageClass();
    alignAll();
  });

  // 首屏：本脚本改为同步（非 defer）加载，因此这里是解析到 </body> 前执行，
  // 早于首帧绘制 —— 先把文章板块挂上 pending，算好宽度再放行，读者看不到板块变窄。
  syncPageClass();
  markPostPending();
  alignAll();

  // 布局变化兜底：body / main 尺寸一变就重新对齐一次（换页后 aside 重新显示、
  // 滚动条出现/消失、字体替换、窗口缩放都会触发；用 rAF 去抖，避免连续回调里
  // 反复写样式）。这样即使某一次对齐算在了尚未定型的布局上，也会被立刻纠正。
  var layoutObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    var roQueued = false;
    var relayout = function () {
      if (roQueued) return;
      roQueued = true;
      requestAnimationFrame(function () {
        roQueued = false;
        alignAll();
      });
    };
    layoutObserver = new ResizeObserver(relayout);
    if (document.body) layoutObserver.observe(document.body);
    var mainNow = document.querySelector('main');
    if (mainNow) layoutObserver.observe(mainNow);
  }
  // article 换页后会被整个替换，所以每次同步页面类时重新挂上观察
  function watchArticle() {
    if (!layoutObserver) return;
    var art = document.querySelector('main > article');
    if (art) layoutObserver.observe(art);
  }
  watchArticle();

  // 字体/布局可能稍后才稳定：加载后 3 秒内逐帧重算，确保最终收敛
  var t0 = performance.now();
  (function tick() {
    alignAll();
    if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
  })();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(alignAll).catch(function () {});
  }
})();
