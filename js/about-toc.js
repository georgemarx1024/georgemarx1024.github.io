// 关于页右侧目录：滚动高亮 + 每项进度指示条 + 点击平滑滚动
// 必须放在全局脚本里（layout.pug 引入），不能写成 main > article 里的内联脚本：
// 主题 pjax 的 executeScripts 被注释掉了，pjax 切换后内联脚本不会重新执行，
// 目录竖线就永远停在初始状态、不高亮。
;(function () {
  var state = {
    timer: null,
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

    var links = Array.prototype.slice.call(document.querySelectorAll('.ak-toc-link'))
    if (!links.length) return

    var scroller = document.querySelector('main')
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

    links.forEach(function (a) {
      if (a.dataset.akTocBound === '1') return
      a.dataset.akTocBound = '1'
      a.addEventListener('click', function (ev) {
        ev.preventDefault()
        var sec = resolveTarget(a.getAttribute('href'))
        if (!sec) return
        var dest = 0
        if (scroller) {
          dest = sec.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 16
          scroller.scrollTo({ top: Math.max(0, dest), behavior: 'smooth' })
        } else {
          dest = sec.getBoundingClientRect().top + window.scrollY - 16
          window.scrollTo({ top: Math.max(0, dest), behavior: 'smooth' })
        }
        if (history && history.pushState) history.pushState(null, '', a.getAttribute('href'))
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
