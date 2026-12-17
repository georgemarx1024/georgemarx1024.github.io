// 关于页的异步小组件：社交数字刷新 + 浏览量统计（umami）
// 和 about-toc.js 一样必须走全局脚本：主题 pjax 的 executeScripts 被注释掉了，
// 写在 main > article 里的内联脚本在 pjax 切换后根本不会执行，
// 于是「浏览/评论」数字和「关于博客」里的浏览量方块会一直停在 —。
;(function () {
  var SUBSTATS = {
    github: 'https://api.swo.moe/stats/github/georgemarx1024',
    telegram: 'https://api.swo.moe/stats/telegram/mohistman',
    steam: 'https://api.swo.moe/stats/steamgames/76561198262406164',
  }
  var UMAMI_BASE = 'https://umami-sigma-rosy.vercel.app'
  var UMAMI_SHARE = 'georgemarxblog'

  function pickCount(obj) {
    if (!obj || obj.failed === true) return null
    var d = obj.data || obj
    var n = d.count
    if (n == null) n = d.member
    if (n == null) n = d.members
    if (n == null) n = d.subscribers
    if (n == null) n = d.followers
    return typeof n === 'number' ? n : null
  }

  // ——— 社交数字：构建时已烘焙，这里只做「页面打开后刷新」———
  function refreshSocial() {
    Object.keys(SUBSTATS).forEach(function (key) {
      var row = document.querySelector('.ak-social-row[data-substats="' + key + '"]')
      if (!row || row.dataset.akStatDone === '1') return
      var el = row.querySelector('.ak-social-count')
      if (!el) return
      row.dataset.akStatDone = '1'
      fetch(SUBSTATS[key])
        .then(function (r) { return r.json() })
        .then(function (json) {
          var n = pickCount(json)
          if (n === null) return
          el.textContent = n.toLocaleString('zh-CN')
        })
        .catch(function () {})
    })
  }

  // ——— 浏览量：标题下的「浏览」数字 + 「关于博客」里的今日/昨日/上月/去年 方块 ———
  function loadViews() {
    var box = document.querySelector('.ak-views-box')
    var pvEl = document.getElementById('ak-about-pv')
    var target = box || pvEl
    if (!target || target.dataset.akViewsDone === '1') return
    target.dataset.akViewsDone = '1'

    var now = new Date()
    var Y = now.getUTCFullYear()
    var M = now.getUTCMonth()
    var D = now.getUTCDate()
    var ranges = {
      today: [Date.UTC(Y, M, D), Date.now()],
      yesterday: [Date.UTC(Y, M, D - 1), Date.UTC(Y, M, D)],
      month: [Date.UTC(Y, M - 1, 1), Date.UTC(Y, M, 1)],
      year: [Date.UTC(Y - 1, 0, 1), Date.UTC(Y, 0, 1)],
    }

    function fill(key, s) {
      if (!box) return
      var el = box.querySelector('.v[data-view="' + key + '"]')
      if (!el || !s || !s.pageviews) return
      var visits = s.pageviews.value || 0
      var users = s.visitors ? s.visitors.value || 0 : null
      var text = visits + ' 次访问'
      // 四个方块都显示用户数 + 浏览量（原来只有今天/昨天带用户数）
      if (users !== null) text = users + ' 名用户，' + text
      el.textContent = text
    }

    // umami 里存的是解码后的路径：关于页是 /about/，项目页是 /projects/，
    // 所以按当前路径取（原来写死 '/about/'，项目页会显示关于页的数字）
    var pageUrl = location.pathname
    try {
      pageUrl = decodeURIComponent(pageUrl)
    } catch (e) {}

    // url 传空 = 不带 url 过滤，即整个站点的汇总（首页 / 博客列表 / 文章 / 项目 /
    // 文学作品 / 链接 / 关于 全部算进去）。
    // 「关于博客」那四个方块用汇总数；标题下的「浏览」仍是本页自己的浏览数。
    function stats(wid, tok, startAt, endAt, cb, url) {
      var q = UMAMI_BASE + '/api/websites/' + wid + '/stats?startAt=' + startAt + '&endAt=' + endAt
      if (url) q += '&url=' + encodeURIComponent(url)
      fetch(q, {
        headers: { 'x-umami-share-token': tok },
      })
        .then(function (r) { return r.json() })
        .then(cb)
        .catch(function () {})
    }

    fetch(UMAMI_BASE + '/api/share/' + UMAMI_SHARE)
      .then(function (r) { return r.json() })
      .then(function (info) {
        var wid = info && info.websiteId
        var tok = info && info.token
        if (!wid || !tok) return
        if (pvEl) {
          stats(wid, tok, 0, Date.now(), function (s) {
            if (s && s.pageviews) pvEl.textContent = String(s.pageviews.value || 0)
          }, pageUrl)
        }
        Object.keys(ranges).forEach(function (key) {
          var rg = ranges[key]
          stats(wid, tok, rg[0], rg[1], function (s) { fill(key, s) })
        })
      })
      .catch(function () {})
  }

  // ——— 文章页：四元素行右侧的「浏览量」（关于页同款样式，数字用 umami 按本篇 URL 取）———
  // 评论量这边保持「—」占位（本站未启用评论系统）
  function loadPostViews() {
    var el = document.getElementById('post-meta-pv')
    if (!el || el.dataset.akViewsDone === '1') return
    el.dataset.akViewsDone = '1'
    // umami 里存的是解码后的路径（含中文原字和空格），不是 %XX 编码的形式：
    // 实测 /2026/12/14/我的第一篇 • 个人网站存在的意义/ → 有数据，
    // 同样的 %E6%88%91… 编码路径 → 0。所以这里先 decodeURIComponent。
    var pageUrl = location.pathname
    try {
      pageUrl = decodeURIComponent(pageUrl)
    } catch (e) {}
    fetch(UMAMI_BASE + '/api/share/' + UMAMI_SHARE)
      .then(function (r) { return r.json() })
      .then(function (info) {
        var wid = info && info.websiteId
        var tok = info && info.token
        if (!wid || !tok) return
        return fetch(
          UMAMI_BASE +
            '/api/websites/' +
            wid +
            '/stats?startAt=0&endAt=' +
            Date.now() +
            '&url=' +
            encodeURIComponent(pageUrl),
          { headers: { 'x-umami-share-token': tok } }
        )
          .then(function (r) { return r.json() })
          .then(function (s) {
            if (s && s.pageviews) el.textContent = String(s.pageviews.value || 0)
          })
      })
      .catch(function () {})
  }

  function init() {
    refreshSocial()
    loadViews()
    loadPostViews()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
  document.addEventListener('pjax:complete', init)
  document.addEventListener('pjax:success', init)
})()
