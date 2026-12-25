/* 首访神经连接动画：Canvas 线框球，不依赖 WebGL、CDN 或视频资源。 */
(function () {
  'use strict';
  var root = document.documentElement;
  var el = document.getElementById('ak-neural');
  if (!el) return;
  // 文学作品页走自己的入场加载页（.ak-lit-load，见 js/literature-entrance.js）：
  // 这里把神经连接动画让出去，避免两套遮罩叠在一起
  if (root.classList.contains('ak-lit-enter')) {
    el.remove();
    root.classList.remove('ak-entrance');
    return;
  }
  if (!root.classList.contains('ak-entrance')) {
    el.remove();
    return;
  }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var duration = reduce ? 200 : Math.max(1000, Math.min(10000, Number(el.dataset.duration) || 4200));
  var start = performance.now();
  var shown = 0;
  var target = 0;
  var loaded = false;
  var closing = false;
  var disposed = false;
  var raf = 0;
  var finishTimer = 0;
  var graceTimer = 0;
  var safetyTimer = 0;
  var images = [];
  var fontsReady = false;
  var resourcesDoneAt = 0;
  var stage = el.querySelector('.ak-neural-stage');
  var sphere = el.querySelector('.ak-neural-ball');
  var mesh = el.querySelector('.ak-neural-mesh');
  var dust = el.querySelector('.ak-neural-dust');
  var ctx = mesh.getContext('2d');
  var sky = dust.getContext('2d');
  var sheenMask = document.createElement('canvas');
  sheenMask.className = 'ak-neural-sheen-mask';
  var sheenCtx = sheenMask.getContext('2d');
  var left = el.querySelector('.ak-neural-half.is-left');
  var right = el.querySelector('.ak-neural-half.is-right');
  var pctLeft = el.querySelector('.ak-neural-pct.is-left');
  var pctRight = el.querySelector('.ak-neural-pct.is-right');
  var size = 0;
  var width = 0;
  var height = 0;
  var ratio = Math.min(window.devicePixelRatio || 1, 2);
  var seed = 317;
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function normalize(p) {
    var length = Math.hypot(p[0], p[1], p[2]);
    return p.map(function (v) { return v / length; });
  }

  // 细分二十面体 + 局部面心，生成真实三角面，不用经纬圈冒充网络球。
  var phi = (1 + Math.sqrt(5)) / 2;
  var points = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
  ].map(normalize);
  var baseFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];
  var midpoints = {};
  function midpoint(a, b) {
    var key = Math.min(a, b) + ':' + Math.max(a, b);
    if (midpoints[key] !== undefined) return midpoints[key];
    midpoints[key] = points.length;
    points.push(normalize(points[a].map(function (v, i) { return (v + points[b][i]) / 2; })));
    return midpoints[key];
  }
  var faces = [];
  baseFaces.forEach(function (f) {
    var a = midpoint(f[0], f[1]);
    var b = midpoint(f[1], f[2]);
    var c = midpoint(f[2], f[0]);
    faces.push([f[0], a, c], [f[1], b, a], [f[2], c, b], [a, b, c]);
  });
  var refined = [];
  faces.forEach(function (f, index) {
    if (index % 4 !== 1) { refined.push(f); return; }
    var center = points.length;
    points.push(normalize([0, 1, 2].map(function (i) {
      return (points[f[0]][i] + points[f[1]][i] + points[f[2]][i]) / 3;
    })));
    refined.push([f[0], f[1], center], [f[1], f[2], center], [f[2], f[0], center]);
  });
  var edgeMap = {};
  var edges = [];
  refined.forEach(function (f) {
    [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]].forEach(function (e) {
      var key = Math.min(e[0], e[1]) + ':' + Math.max(e[0], e[1]);
      if (!edgeMap[key]) { edgeMap[key] = true; edges.push(e); }
    });
  });
  points = points.map(function (p) {
    var q = normalize(p.map(function (v) { return v + (random() - 0.5) * 0.14; }));
    var radius = 0.98 + random() * 0.045;
    return q.map(function (v) { return v * radius; });
  });
  var stars = Array.from({ length: 95 }, function () {
    return { x: random(), y: random(), r: 0.35 + random() * 1.1, alpha: 0.12 + random() * 0.35, speed: 0.3 + random() * 0.7 };
  });

  // 亮暗是画面中的固定分区：左约 1/3 亮，右约 2/3 暗；不随球转到右边。
  function viewLight(x) {
    var horizontal = (x / size - 0.045) / 0.91;
    var transition = Math.max(0, Math.min(1, (horizontal - 0.29) / 0.10));
    transition = transition * transition * (3 - 2 * transition);
    return 1 - transition * 0.72;
  }
  function edgeAlpha(x, z) {
    var depth = Math.max(0, Math.min(1, (z + 1) / 2));
    return (0.07 + 0.85 * depth * depth) * viewLight(x);
  }

  // 随机“透明光泽”仅擦淡 mesh 的已有线框/节点，不绘制实体圆，不作用于进度线。
  var sheens = [];
  var sheenBoundary = -1 / 3;
  function surfacePoint(region) {
    var x, y;
    do {
      x = Math.random() * 1.64 - 0.82;
      y = Math.random() * 1.64 - 0.82;
    } while (x * x + y * y > 0.82 * 0.82 ||
      (region === 'left' ? x >= sheenBoundary : x <= sheenBoundary));
    return { x: x, y: y };
  }
  function replenishSheens(region, count, time) {
    var existing = sheens.filter(function (s) { return s.region === region; }).length;
    while (existing++ < count) {
      sheens.push({
        region: region,
        start: time,
        life: 1800 + Math.random() * 1600,
        position: surfacePoint(region),
        updated: time,
        direction: Math.random() * Math.PI * 2,
        speed: 0.28 + Math.random() * 0.22,
        radius: 0.065 + Math.random() * 0.035,
        angle: Math.random() * Math.PI
      });
    }
  }
  function moveSheen(s, time) {
    // 每个光斑独立抽取 0–360° 航向和速度，不是固定扫光，也不是原地闪烁。
    var distance = s.speed * Math.max(0, Math.min(0.05, (time - s.updated) / 1000));
    s.updated = time;
    var limit = 0.82;
    for (var bounce = 0; distance > 0 && bounce < 4; bounce++) {
      var vx = Math.cos(s.direction), vy = Math.sin(s.direction);
      var dot = s.position.x * vx + s.position.y * vy;
      var circleHit = Math.max(0, -dot + Math.sqrt(Math.max(0,
        dot * dot + limit * limit - s.position.x * s.position.x - s.position.y * s.position.y)));
      var towardSplit = s.region === 'left' ? vx > 0 : vx < 0;
      var splitHit = towardSplit ? Math.max(0, (sheenBoundary - s.position.x) / vx) : Infinity;
      var hit = Math.min(circleHit, splitHit);
      if (distance <= hit) {
        s.position = { x: s.position.x + vx * distance, y: s.position.y + vy * distance };
        break;
      }
      // 在圆边界或左右分区边界向内反射，两侧都持续保留足量光斑。
      var hx = s.position.x + vx * hit, hy = s.position.y + vy * hit;
      if (splitHit <= circleHit) {
        s.direction = Math.atan2(vy, -vx);
        s.position = { x: sheenBoundary + (s.region === 'left' ? -0.000001 : 0.000001), y: hy };
      } else {
        var length = Math.hypot(hx, hy);
        var nx = hx / length, ny = hy / length;
        var normalSpeed = vx * nx + vy * ny;
        s.direction = Math.atan2(vy - 2 * normalSpeed * ny, vx - 2 * normalSpeed * nx);
        s.position = { x: nx * (limit - 0.000001), y: ny * (limit - 0.000001) };
      }
      distance = Math.max(0, distance - hit);
    }
  }
  function drawSheens(time) {
    if (reduce || !sheenCtx) return;
    sheens = sheens.filter(function (s) { return time - s.start < s.life; });
    replenishSheens('left', 4, time);
    replenishSheens('right', 8, time);
    // 先合并光斑遮罩，再按像素分区应用，左侧重叠也不会被反复擦暗。
    var split = size / 2 + sheenBoundary * size * 0.455;
    sheenCtx.clearRect(0, 0, size, size);
    sheens.forEach(function (s) {
      moveSheen(s, time);
      var age = time - s.start;
      var envelope = Math.max(0, Math.min(1, age / 260, (s.life - age) / 320));
      envelope = envelope * envelope * (3 - 2 * envelope);
      var radius = size * s.radius;
      // 峰值落在一个真实像素的中心，不用扩大全透明区域来弥补亚像素偏移。
      var centerX = size / 2 + s.position.x * size * 0.455;
      var centerY = size / 2 + s.position.y * size * 0.455;
      var pixelX = Math.floor(centerX * ratio);
      pixelX = s.region === 'left' ? Math.min(pixelX, Math.ceil(split * ratio - 0.5) - 1) :
        Math.max(pixelX, Math.floor(split * ratio - 0.5) + 1);
      sheenCtx.save();
      sheenCtx.translate((pixelX + 0.5) / ratio, (Math.floor(centerY * ratio) + 0.5) / ratio);
      sheenCtx.rotate(s.angle + age * 0.00012);
      sheenCtx.scale(1, 0.68);
      var sheen = sheenCtx.createRadialGradient(0, 0, 0, 0, 0, radius);
      sheen.addColorStop(0, 'rgba(255,255,255,' + envelope.toFixed(3) + ')');
      sheen.addColorStop(0.18, 'rgba(255,255,255,' + (envelope * 0.78).toFixed(3) + ')');
      sheen.addColorStop(0.40, 'rgba(255,255,255,' + (envelope * 0.45).toFixed(3) + ')');
      sheen.addColorStop(0.68, 'rgba(255,255,255,' + (envelope * 0.15).toFixed(3) + ')');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      sheenCtx.fillStyle = sheen;
      sheenCtx.fillRect(-radius, -radius, radius * 2, radius * 2);
      sheenCtx.restore();
    });
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.475, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, split, size); ctx.clip();
    ctx.globalAlpha = 0.45; // 左 1/3 中心明显透淡，但至少保留约 55% 黄线 alpha。
    ctx.drawImage(sheenMask, 0, 0, size, size);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(split, 0, size - split, size); ctx.clip();
    ctx.globalAlpha = 1; // 右 2/3 仅中心为完全透明峰值，向四周逐渐恢复黄线。
    ctx.drawImage(sheenMask, 0, 0, size, size);
    ctx.restore();
    ctx.restore();
  }

  function resize() {
    size = sphere.getBoundingClientRect().width;
    width = stage.clientWidth;
    height = stage.clientHeight;
    mesh.width = Math.round(size * ratio);
    mesh.height = Math.round(size * ratio);
    sheenMask.width = Math.round(size * ratio);
    sheenMask.height = Math.round(size * ratio);
    dust.width = Math.round(width * ratio);
    dust.height = Math.round(height * ratio);
    if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (sheenCtx) sheenCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (sky) sky.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  function drawMesh(time) {
    if (!ctx || !size) return;
    ctx.clearRect(0, 0, size, size);
    var angle = reduce ? 0.35 : 0.35 - time * 0.00023;
    var tilt = 0.19;
    var projected = points.map(function (p) {
      var x = p[0] * Math.cos(angle) + p[2] * Math.sin(angle);
      var z = -p[0] * Math.sin(angle) + p[2] * Math.cos(angle);
      var y = p[1] * Math.cos(tilt) - z * Math.sin(tilt);
      z = p[1] * Math.sin(tilt) + z * Math.cos(tilt);
      var perspective = 3.8 / (3.8 - z * 0.16);
      return { x: size / 2 + x * size * 0.455 * perspective, y: size / 2 + y * size * 0.455 * perspective, z: z };
    });
    var sorted = edges.slice().sort(function (a, b) {
      return projected[a[0]].z + projected[a[1]].z - projected[b[0]].z - projected[b[1]].z;
    });
    ctx.lineCap = 'round';
    sorted.forEach(function (edge) {
      var a = projected[edge[0]], b = projected[edge[1]];
      var depth = Math.max(0, Math.min(1, ((a.z + b.z) / 2 + 1) / 2));
      // 长边跨越分区时逐点过渡，避免整条边突然变亮或变暗。
      var gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      [0, 0.25, 0.5, 0.75, 1].forEach(function (fraction) {
        var x = a.x + (b.x - a.x) * fraction;
        var z = a.z + (b.z - a.z) * fraction;
        gradient.addColorStop(fraction, 'rgba(244,218,33,' + edgeAlpha(x, z).toFixed(3) + ')');
      });
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 0.6 + depth * 0.9 + viewLight((a.x + b.x) / 2) * 0.3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    projected.forEach(function (p, i) {
      var depth = Math.max(0, (p.z + 1) / 2);
      var pulse = reduce ? 1 : 0.84 + Math.sin(time * 0.002 + i) * 0.16;
      var light = viewLight(p.x);
      ctx.fillStyle = 'rgba(255,232,37,' + ((0.1 + depth * depth * 0.9 * pulse) * light).toFixed(3) + ')';
      ctx.shadowColor = '#edcf2d'; ctx.shadowBlur = depth > 0.7 && light > 0.7 ? 5 : 0;
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.7 + depth * 1.55, 0, Math.PI * 2); ctx.fill();
    });
    ctx.shadowBlur = 0;
    drawSheens(time);
  }
  function drawDust(time) {
    if (!sky || !width) return;
    sky.clearRect(0, 0, width, height);
    stars.forEach(function (s, i) {
      var y = (s.y * height - (reduce ? 0 : time * 0.002 * s.speed) + height) % height;
      var alpha = s.alpha * (reduce ? 1 : 0.7 + 0.3 * Math.sin(time * 0.0006 + i));
      sky.fillStyle = 'rgba(222,226,230,' + alpha.toFixed(3) + ')';
      sky.beginPath(); sky.arc(s.x * width, y, s.r, 0, Math.PI * 2); sky.fill();
    });
  }
  function drawProgress(time) {
    var p = Math.min(100, Math.max(0, shown));
    var percent = Math.round(p) + '%';
    left.style.width = right.style.width = (p / 2).toFixed(3) + '%';
    // 两个数字各自贴着自己这一侧的线端，位置只由进度算出来、连续变化（不做开关式跳转）：
    // 两侧黄线在正中接上（100%）时，它们一路滑到正中。
    // 数字与黄线的透明度全程不变（不随进度、也不随任何别的元素变化）；
    // 到 100% 两个数字正好完全重合，这时只留左边那个（右边那个隐藏），视觉上没有跳变
    var offset = 'clamp(8px, ' + (p / 2).toFixed(3) + '%, 50%)';
    pctLeft.style.left = offset;
    pctRight.style.right = offset;
    pctRight.style.visibility = p >= 100 ? 'hidden' : '';
    pctLeft.textContent = pctRight.textContent = percent;
  }
  function cleanup() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    clearTimeout(safetyTimer);
    clearTimeout(finishTimer);
    clearInterval(graceTimer);
    window.removeEventListener('resize', resize);
    window.removeEventListener('load', finish);
    window.removeEventListener('pageshow', onPageShow);
    document.removeEventListener('DOMContentLoaded', collect);
    images.forEach(function (im) {
      im.removeEventListener('load', sync);
      im.removeEventListener('error', sync);
    });
    el.remove();
    root.classList.remove('ak-entrance');
    window.dispatchEvent(new Event('ak:entrance-complete'));
  }
  function close() {
    if (closing || disposed) return;
    closing = true;
    el.classList.add('connected');
    finishTimer = window.setTimeout(function () {
      el.classList.add('done');
      finishTimer = window.setTimeout(cleanup, reduce ? 100 : 700);
    }, reduce ? 80 : 450);
  }
  function frame(now) {
    if (disposed) return;
    // rAF 传入的是「这一帧的开始时刻」，可能早于脚本执行时记下的 start（同一帧内），
    // 不夹到 0 会让 elapsed 变负 → Math.pow(负, 1.18) = NaN → 进度显示成 NaN%
    var elapsed = Math.max(0, now - start);
    // 页面资源进度是上限；最短演出时间仅用于平滑呈现，不伪装下载速率。
    var presentation = Math.min(100, Math.pow(Math.min(1, elapsed / duration), 1.18) * 100);
    shown = Math.max(shown, Math.min(target, presentation));
    drawProgress(elapsed);
    drawMesh(elapsed);
    drawDust(elapsed);
    if (loaded && shown >= 100) close();
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    if (disposed || loaded) return;
    var done = images.filter(function (im) { return im.complete; }).length + (fontsReady ? 1 : 0);
    var total = images.length + 1;
    target = Math.max(target, 25 + 70 * done / total);
    if (done === total) resourcesDoneAt = resourcesDoneAt || performance.now();
  }
  function collect() {
    if (disposed) return;
    target = Math.max(target, 25);
    images = Array.from(document.images).filter(function (im) {
      return im.getAttribute('loading') !== 'lazy' && !!im.getAttribute('src');
    });
    images.forEach(function (im) {
      if (!im.complete) { im.addEventListener('load', sync); im.addEventListener('error', sync); }
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { fontsReady = true; sync(); }, function () { fontsReady = true; sync(); });
    } else fontsReady = true;
    sync();
  }
  function finish() {
    if (disposed || loaded) return;
    loaded = true;
    target = 100;
    clearInterval(graceTimer);
  }
  function onPageShow(e) { if (e.persisted) cleanup(); }
  resize();
  raf = requestAnimationFrame(frame);
  window.addEventListener('resize', resize);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('load', finish, { once: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', collect, { once: true });
  else collect();
  if (document.readyState === 'complete') finish();
  graceTimer = window.setInterval(function () {
    if (resourcesDoneAt && performance.now() - resourcesDoneAt > 2000) finish();
  }, 400);
  safetyTimer = window.setTimeout(function () {
    finish();
    // 后台标签页 rAF 被暂停时也必须释放遮罩。
    shown = 100;
    drawProgress(12000);
    close();
  }, 12000);
})();
