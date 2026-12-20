// 关于页右侧目录：滚动高亮 + 每项进度指示条 + 点击平滑滚动
// 必须放在全局脚本里（layout.pug 引入），不能写成 main > article 里的内联脚本：
// 主题 pjax 的 executeScripts 被注释掉了，pjax 切换后内联脚本不会重新执行，
// 目录竖线就永远停在初始状态、不高亮。
;(function () {
  var state = {
    timer: null,
    clicked: null,
    clickedSeen: false,
    scroller: null,
    onScroll: null,
    onResize: null,
    onTitleClick: null,
    titleLink: null,
  }

  function cleanup() {
    if (state.timer) {
      clearInterval(state.timer)
      state.timer = null
    }
    if (state.onScroll) {
      ;(state.scroller || window).removeEventListener('scroll', state.onScroll)
      state.onScroll = null
    }
    if (state.onResize) {
      window.removeEventListener('resize', state.onResize)
      state.onResize = null
    }
    if (state.onTitleClick && state.titleLink) {
      state.titleLink.removeEventListener('click', state.onTitleClick)
      state.onTitleClick = null
    }
    state.titleLink = null
    state.scroller = null
    state.clicked = null
    state.clickedSeen = false
  }

  // 锚点解析：文章页的目录 href 是 URL 编码的中文（#%E4%B8%8D…），
  // 而标题 id 是原文，直接 querySelector 会抛 SyntaxError，这里先解码再按 id 取。
  function resolveTarget(href) {
    if (!href) return null
    var raw = href.charAt(0) === '#' ? href.slice(1) : href
    var id = raw
    try {
      id = decodeURIComponent(raw)
    } catch (e) {}
    var el = document.getElementById(id) || document.getElementById(raw)
    if (el) return el
    try {
      return document.querySelector(href)
    } catch (e) {
      return null
    }
  }

  function init() {
    cleanup()

    var scroller = document.querySelector('main')

    // 页面内锚点（项目页「赞助我」→ #sponsorship）：浏览器原生锚点跳转是「瞬移」，
    // 这里改成和点目录同一套的平滑滚动（偏移 headerHeight()+16，标题落在固定顶栏下沿之下）。
    // 目录项自己有 handler（.ak-toc-link / .ak-toc-title-link），这里跳过；
    // 目标不存在的锚点（如 #comments）不拦，保持浏览器原生行为。
    function smoothScrollTo(sec) {
      var reduce =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      var behavior = reduce ? 'auto' : 'smooth'
      var offset = headerHeight() + 16
      var dest
      if (scroller) {
        dest =
          sec.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop -
          offset
        scroller.scrollTo({ top: Math.max(0, dest), behavior: behavior })
      } else {
        dest = sec.getBoundingClientRect().top + window.scrollY - offset
        window.scrollTo({ top: Math.max(0, dest), behavior: behavior })
      }
    }

    function bindAnchorScroll() {
      var anchors = document.querySelectorAll('.ak-about-shell a[href^="#"]')
      Array.prototype.forEach.call(anchors, function (a) {
        if (a.classList.contains('ak-toc-link') || a.classList.contains('ak-toc-title-link')) return
        if (a.dataset.akAnchorBound === '1') return
        a.dataset.akAnchorBound = '1'
        a.addEventListener('click', function (ev) {
          var href = a.getAttribute('href')
          if (!href || href === '#' || href === '#top') return
          var sec = resolveTarget(href)
          if (!sec) return
          ev.preventDefault()
          smoothScrollTo(sec)
          if (history && history.pushState) history.pushState(null, '', href)
        })
      })
    }

    bindAnchorScroll()

    // 跨页锚点（关于页「赞助我」→ /projects/#sponsorship）：pjax 换页后它自己用
    // window.scrollTo(0, offsetTop) 定位，可本站滚动的是 main、不是 window，等于没滚。
    // 这里在换页（init 也会被 pjax:complete / pjax:success 触发）时补一次 main 的滚动。
    function scrollToHash() {
      if (!location.hash || location.hash === '#' || location.hash === '#top') return
      var target = resolveTarget(location.hash)
      if (!target) return
      smoothScrollTo(target)
    }
    scrollToHash()

    var links = Array.prototype.slice.call(document.querySelectorAll('.ak-toc-link'))
    if (!links.length) return

    var titleLink = document.querySelector('.ak-toc-title-link')
    var secs = links.map(function (a) {
      return resolveTarget(a.getAttribute('href'))
    })

    state.scroller = scroller
    state.titleLink = titleLink

    function highlight() {
      var scrollTop = scroller ? scroller.scrollTop : window.scrollY
      var vh = scroller ? scroller.clientHeight : window.innerHeight
      var base = scroller ? scroller.getBoundingClientRect().top : 0
      var contentBottom = scroller ? scroller.scrollHeight : document.body.scrollHeight
      var nearTop = scrollTop <= 40
      if (titleLink) titleLink.classList.toggle('is-top', nearTop)

      var tops = secs.map(function (sec) {
        if (!sec) return null
        return sec.getBoundingClientRect().top - base + scrollTop
      })
      var viewportBottom = scrollTop + vh
      var states = links.map(function (a, i) {
        var top = tops[i]
        if (top == null) return null
        var nextTop = i + 1 < tops.length && tops[i + 1] != null ? tops[i + 1] : contentBottom
        var range = Math.max(nextTop - top, 1)
        var progress = (viewportBottom - top) / range
        return {
          inView: top < viewportBottom && nextTop > scrollTop,
          progress: Math.max(0, Math.min(1, progress)),
        }
      })

      links.forEach(function (a, i) {
        var item = a.parentElement
        var st = states[i]
        if (!item || !st) return
        var prev = i > 0 ? states[i - 1] : null
        var next = i + 1 < states.length ? states[i + 1] : null
        var roundTop = st.inView && (!prev || !prev.inView)
        var roundBottom = st.inView && (!next || !next.inView)
        var bar = item.querySelector('.ak-toc-bar')
        item.classList.toggle('is-active', st.inView)
        item.classList.toggle('is-round-top', roundTop)
        item.classList.toggle('is-round-bottom', roundBottom)
        item.classList.toggle('is-read', !st.inView && st.progress === 1)
        if (bar) bar.style.height = st.progress * 90 + '%'
      })

      // 标题左侧竖线的黄色高亮（.ak-toc-current）**只由点击目录触发**，
      // 不再按滚动位置自动点任何标题（以前滚到底会把最后一个标题「总结」点亮，已去掉）。
      // 点击后的高亮只在该标题还在视口内时保留，滚离视口就取消 —— 避免一直黄着。
      if (state.clicked != null) {
        var cst = states[state.clicked]
        if (cst && cst.inView) {
          state.clickedSeen = true
        } else if (state.clickedSeen) {
          state.clicked = null
          state.clickedSeen = false
          markCurrent(null)
        }
      }
    }

    // 固定顶栏高度：点目录时目标标题要落在顶栏下沿之下，
    // 否则标题（和它左侧那根高亮竖线）会被顶栏的渐变遮罩压暗
    function headerHeight() {
      var hdr = document.querySelector('.ak-header')
      if (!hdr) return 0
      var pos = getComputedStyle(hdr).position
      if (pos !== 'fixed' && pos !== 'sticky') return 0
      return Math.round(hdr.getBoundingClientRect().height) || 0
    }

    // 把 .ak-toc-current（标题左侧竖线高亮为黄色）打到第 idx 个标题上（点击目录时调用）
    function markCurrent(idx) {
      secs.forEach(function (sec, i) {
        if (!sec || !sec.classList) return
        sec.classList.toggle('ak-toc-current', i === idx)
      })
    }

    state.onScroll = highlight
    state.onResize = highlight
    ;(scroller || window).addEventListener('scroll', highlight, { passive: true })
    window.addEventListener('resize', highlight)
    state.timer = setInterval(highlight, 100)
    highlight()

    if (titleLink) {
      state.onTitleClick = function (ev) {
        ev.preventDefault()
        if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        titleLink.classList.add('is-top')
      }
      titleLink.addEventListener('click', state.onTitleClick)
    }

    // 文章页的目录面板是「position: fixed + overflow: auto」：滚轮落在它上面时，
    // 浏览器会按固定定位元素的包含块去找可滚容器，找到的是文档本身（本站文档不滚，
    // 真正滚动的是 main），于是鼠标停在目录上就滚不动页面。
    // 这里自己把滚轮转给 main：面板自己还能滚就先滚面板，滚到头（或本来就滚不动）再滚页面。
    var panel = links[0].closest ? links[0].closest('.ak-post-toc') : null
    if (panel && panel.dataset.akWheelBound !== '1') {
      panel.dataset.akWheelBound = '1'
      panel.addEventListener(
        'wheel',
        function (ev) {
          var target = scroller || document.documentElement
          var canPanelScroll = panel.scrollHeight - panel.clientHeight > 1
          if (canPanelScroll) {
            var goingUp = ev.deltaY < 0
            var atTop = panel.scrollTop <= 0
            var atBottom = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1
            // 面板自己在这方向上还能滚，就交给它自己滚
            if ((goingUp && !atTop) || (!goingUp && !atBottom)) return
          }
          ev.preventDefault()
          if (scroller) scroller.scrollTop += ev.deltaY
          else window.scrollBy(0, ev.deltaY)
        },
        { passive: false }
      )
    }

    links.forEach(function (a) {
      if (a.dataset.akTocBound === '1') return

      a.dataset.akTocBound = '1'
      a.addEventListener('click', function (ev) {
        ev.preventDefault()
        var sec = resolveTarget(a.getAttribute('href'))
        if (!sec) return
        var dest = 0
        var offset = headerHeight() + 16
        if (scroller) {
          dest = sec.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - offset
          scroller.scrollTo({ top: Math.max(0, dest), behavior: 'smooth' })
        } else {
          dest = sec.getBoundingClientRect().top + window.scrollY - offset
          window.scrollTo({ top: Math.max(0, dest), behavior: 'smooth' })
        }
        if (history && history.pushState) history.pushState(null, '', a.getAttribute('href'))
        // 立即把「当前标题」打到刚点的这一项上（平滑滚动过程中就能看到黄色竖线，
        // 滚定后 highlight() 会按实际位置再校准一次）
        state.clicked = links.indexOf(a)
        state.clickedSeen = false
        markCurrent(state.clicked)
      })
    })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
  document.addEventListener('pjax:complete', init)
  document.addEventListener('pjax:success', init)
  window.addEventListener('popstate', init)
})()
