/* H.H. — 主題切換、導覽列、星空大圖 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  /* iOS Safari：加一個空的 touchstart 監聽，:active 按下效果才會出現 */
  document.addEventListener('touchstart', function () {}, { passive: true });

  /* ---------------- 深/淺色 ---------------- */
  var themeBtn = document.getElementById('themeToggle');
  themeBtn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('hh-theme', next); } catch (e) {}
    document.dispatchEvent(new CustomEvent('hh:theme'));
  });
  // 沒有手動選過時，跟著系統設定變
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', function (e) {
    var saved = null;
    try { saved = localStorage.getItem('hh-theme'); } catch (err) {}
    if (saved) return;
    root.setAttribute('data-theme', e.matches ? 'light' : 'dark');
    document.dispatchEvent(new CustomEvent('hh:theme'));
  });

  /* ---------------- 導覽列 ---------------- */
  var nav = document.getElementById('siteNav');
  var burger = document.getElementById('navBurger');
  var items = Array.prototype.slice.call(document.querySelectorAll('.nav-item'));

  // 閱讀頁沒有導覽列，整段跳過
  if (nav && burger) (function () {

  function setOpen(item, open) {
    item.classList.toggle('open', open);
    item.querySelector('.nav-link').setAttribute('aria-expanded', String(open));
  }
  function closeAll(except) {
    items.forEach(function (it) { if (it !== except) setOpen(it, false); });
  }
  function setMenu(open) {
    nav.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
    if (!open) closeAll();
  }

  items.forEach(function (item) {
    var btn = item.querySelector('.nav-link');
    btn.addEventListener('click', function () {
      var open = !item.classList.contains('open');
      closeAll(item);
      setOpen(item, open);
    });
    // 桌機滑鼠離開時收起（由點擊打開的也一起收）
    item.addEventListener('mouseleave', function () {
      if (finePointer.matches && !nav.classList.contains('nav-open')) setOpen(item, false);
    });
    // 鍵盤：焦點離開整個項目就收起
    item.addEventListener('focusout', function (e) {
      if (!item.contains(e.relatedTarget)) setOpen(item, false);
    });
  });

  burger.addEventListener('click', function () {
    setMenu(!nav.classList.contains('nav-open'));
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var openItem = items.filter(function (it) { return it.classList.contains('open'); })[0];
    if (openItem) {
      setOpen(openItem, false);
      openItem.querySelector('.nav-link').focus();
    } else if (nav.classList.contains('nav-open')) {
      setMenu(false);
      burger.focus();
    }
  });

  document.addEventListener('click', function (e) {
    if (!nav.contains(e.target)) setMenu(false);
  });
  })();

  // 佔位連結先不跳頁（點擊當下才判斷，之後被程式改掉 href 的連結就能正常用）
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="#"]');
    if (a) e.preventDefault();
  });

  /* ---------------- 右下角儀表：座標與時間 ---------------- */
  var hudX = document.getElementById('hudX');
  var hudY = document.getElementById('hudY');
  var hudTime = document.getElementById('hudTime');
  function pad(n, len) { n = String(Math.max(0, Math.round(n))); while (n.length < len) n = '0' + n; return n; }
  function tick() {
    var d = new Date();
    hudTime.textContent = pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2);
  }
  if (hudTime) {
    tick();
    setInterval(tick, 1000);
  }

  /* ---------------- 彩蛋：↑↑↓↓←→←→BA（手機：滑 ↑↑↓↓←→←→ 再點兩下） ---------------- */
  (function () {
    var SEQ_KEY = 'UUDDLRLRBA';
    var SEQ_TOUCH = 'UUDDLRLRTT';
    var buf = '';
    var egg = null;

    function push(tok) {
      buf = (buf + tok).slice(-SEQ_KEY.length);
      if (buf === SEQ_KEY || buf === SEQ_TOUCH) {
        buf = '';
        openEgg();
      }
    }

    var ARROWS = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };
    document.addEventListener('keydown', function (e) {
      if (egg || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      var tok = ARROWS[e.key];
      // 注音輸入法開著時 e.key 會是 Process，改看 e.code
      if (!tok) {
        if (e.code === 'KeyB' || /^b$/i.test(e.key)) tok = 'B';
        else if (e.code === 'KeyA' || /^a$/i.test(e.key)) tok = 'A';
        else tok = '-';
      }
      push(tok);
    });

    var touch = null;
    document.addEventListener('touchstart', function (e) {
      touch = e.touches.length === 1
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
        : null; // 兩指縮放不算
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!touch || egg || e.touches.length) { touch = null; return; }
      var p = e.changedTouches[0];
      var dx = p.clientX - touch.x, dy = p.clientY - touch.y;
      var ax = Math.abs(dx), ay = Math.abs(dy);
      var tok = '-';
      if (Math.max(ax, ay) > 40) tok = ax > ay ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
      else if (ax < 10 && ay < 10 && Date.now() - touch.t < 300) tok = 'T';
      touch = null;
      push(tok);
    }, { passive: true });

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function openEgg() {
      if (egg) return;
      var prevFocus = document.activeElement;
      var d = new Date();
      var stamp = pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());

      egg = document.createElement('div');
      egg.className = 'egg';
      egg.innerHTML =
        '<canvas class="egg-sky" aria-hidden="true"></canvas>' +
        '<div class="egg-card" role="dialog" aria-modal="true" aria-labelledby="eggTitle">' +
          '<h2 class="egg-title" id="eggTitle"><span aria-hidden="true">✦</span> 你觀測到了隱藏態</h2>' +
          '<p class="egg-ket">|ψ⟩ = |H.H.⟩</p>' +
          '<p class="egg-text">波函數已塌縮，恭喜。<br>你是第 ∞ 位觀測者</p>' +
          '<p class="egg-meta">↑↑↓↓←→←→BA · ' + stamp + '</p>' +
          '<button type="button" class="btn btn-primary egg-close">關閉</button>' +
        '</div>';
      document.body.appendChild(egg);

      var card = egg.querySelector('.egg-card');
      var closeBtn = egg.querySelector('.egg-close');
      var canvas = egg.querySelector('.egg-sky');
      var stopSky = reduceMotion.matches ? function () {} : meteorShower(canvas);

      // 下一幀再加 class，才有淡入
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { if (egg) egg.classList.add('show'); });
      });
      var cardTimer = setTimeout(function () {
        if (!egg) return;
        egg.classList.add('card-in');
        closeBtn.focus({ preventScroll: true });
      }, reduceMotion.matches ? 0 : 800);

      function onKey(e) {
        if (e.key === 'Escape') {
          e.stopPropagation(); // 不要讓導覽列的 Esc 也動作
          close();
        } else if (e.key === 'Tab') {
          e.preventDefault(); // 焦點留在卡片裡（只有一個按鈕）
          closeBtn.focus();
        }
      }
      window.addEventListener('keydown', onKey, true);
      closeBtn.addEventListener('click', close);
      // 手機最後一下點擊會緊接著補發 click，落在剛出現的遮罩上；開頭 0.5 秒內不理它
      var openedAt = Date.now();
      egg.addEventListener('click', function (e) {
        if (Date.now() - openedAt < 500) return;
        if (!card.contains(e.target)) close();
      });

      var el = egg;
      function close() {
        if (egg !== el) return;
        egg = null;
        clearTimeout(cardTimer);
        window.removeEventListener('keydown', onKey, true);
        el.classList.remove('show', 'card-in');
        setTimeout(function () {
          stopSky();
          el.remove();
        }, reduceMotion.matches ? 0 : 350);
        if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
      }
    }

    /* 流星雨：前 2.5 秒密集，之後零星地下 */
    function meteorShower(canvas) {
      var ctx = canvas.getContext('2d');
      var cs = getComputedStyle(root);
      var starRGB = cs.getPropertyValue('--star-rgb').trim() || '243, 240, 255';
      var linkRGB = cs.getPropertyValue('--link-rgb').trim() || '184, 164, 255';
      var W = 0, H = 0, DPR = 1;
      var meteors = [];
      var t0 = 0, last = 0, spawnAcc = 0, raf = 0;
      var ANG = Math.PI * 0.27; // 往右下方斜落
      var CX = Math.cos(ANG), CY = Math.sin(ANG);

      function size() {
        DPR = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth; H = window.innerHeight;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      }

      function spawn() {
        // 從上緣或左緣進場
        var fromTop = Math.random() < W / (W + H);
        var speed = 700 + Math.random() * 900; // px/s
        meteors.push({
          x: fromTop ? Math.random() * W * 1.1 - W * 0.2 : -40,
          y: fromTop ? -40 : Math.random() * H * 0.8,
          v: speed,
          len: 80 + Math.random() * 180,
          w: 0.8 + Math.random() * 1.6,
          rgb: Math.random() < 0.35 ? linkRGB : starRGB,
          a: 0.55 + Math.random() * 0.45
        });
      }

      function frame(now) {
        if (!t0) { t0 = now; last = now; }
        var dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        var age = (now - t0) / 1000;
        var rate = age < 2.5 ? 26 - age * 6 : 3; // 每秒幾顆
        spawnAcc += rate * dt;
        while (spawnAcc >= 1) { spawn(); spawnAcc -= 1; }

        ctx.clearRect(0, 0, W, H);
        ctx.lineCap = 'round';
        for (var i = meteors.length - 1; i >= 0; i--) {
          var m = meteors[i];
          m.x += CX * m.v * dt;
          m.y += CY * m.v * dt;
          var tx = m.x - CX * m.len, ty = m.y - CY * m.len;
          if (tx > W + 20 || ty > H + 20) { meteors.splice(i, 1); continue; }
          var g = ctx.createLinearGradient(m.x, m.y, tx, ty);
          g.addColorStop(0, 'rgba(' + m.rgb + ',' + m.a + ')');
          g.addColorStop(1, 'rgba(' + m.rgb + ',0)');
          ctx.strokeStyle = g;
          ctx.lineWidth = m.w;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.fillStyle = 'rgba(' + starRGB + ',' + Math.min(1, m.a + 0.2) + ')';
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.w * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
        raf = requestAnimationFrame(frame);
      }

      size();
      window.addEventListener('resize', size);
      raf = requestAnimationFrame(frame);
      return function () {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', size);
      };
    }
  })();

  /* ---------------- 星空大圖（只有首頁有） ---------------- */
  var hero = document.getElementById('hero');
  var canvas = document.getElementById('heroCanvas');
  if (!hero || !canvas) return;

  // 換成照片：在 <section id="hero" data-bg="..."> 填入路徑
  var bg = hero.getAttribute('data-bg');
  if (bg) {
    hero.classList.add('has-photo');
    hero.querySelector('.hero-photo').style.backgroundImage = 'url("' + bg.replace(/"/g, '\\"') + '")';
    return;
  }

  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1;
  var stars = [];
  var colors = {};
  var mouse = { x: 0, y: 0, active: false };
  var running = false;
  var visible = true;
  var rafId = 0;

  var GRID = 80;            // 格線間距
  var LINK_DIST = 110;      // 星星之間連線距離
  var MOUSE_DIST = 150;     // 游標連線距離

  function readColors() {
    var cs = getComputedStyle(root);
    colors.star = cs.getPropertyValue('--star-rgb').trim();
    colors.grid = cs.getPropertyValue('--grid-rgb').trim();
    colors.link = cs.getPropertyValue('--link-rgb').trim();
    colors.light = root.getAttribute('data-theme') === 'light';
  }

  function makeStars() {
    var count = Math.round(Math.min(260, Math.max(70, (W * H) / 7000)));
    stars = [];
    for (var i = 0; i < count; i++) {
      var big = Math.random() < 0.08;
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: big ? 1.4 + Math.random() * 1.1 : 0.4 + Math.random() * 0.9,
        a: 0.35 + Math.random() * 0.6,
        vx: (Math.random() - 0.5) * 0.12,
        vy: (Math.random() - 0.5) * 0.12,
        tw: Math.random() * Math.PI * 2,
        ts: 0.6 + Math.random() * 1.6,
        big: big
      });
    }
  }

  function resize() {
    var rect = hero.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width;
    H = rect.height;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    makeStars();
    if (!running) draw(0);
  }

  function drawGrid() {
    var g = colors.grid;
    var base = colors.light ? 0.07 : 0.06;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(' + g + ',' + base + ')';
    ctx.beginPath();
    for (var x = GRID; x < W; x += GRID) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (var y = GRID; y < H; y += GRID) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();

    // 刻度標籤
    ctx.fillStyle = 'rgba(' + g + ',' + (base * 3) + ')';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';
    for (var lx = GRID * 2; lx < W; lx += GRID * 2) ctx.fillText(String(lx).padStart(4, '0'), lx + 4, 72);
    for (var ly = GRID * 2; ly < H; ly += GRID * 2) ctx.fillText(String(ly).padStart(4, '0'), 6, ly + 4);

    // 右上方的軌道圓
    var cx = W * 0.76, cy = H * 0.34;
    var maxR = Math.max(W, H) * 0.42;
    ctx.strokeStyle = 'rgba(' + colors.link + ',' + (colors.light ? 0.16 : 0.13) + ')';
    ctx.setLineDash([2, 6]);
    for (var r = maxR * 0.33; r <= maxR; r += maxR * 0.33) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // 十字準線
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 10);
    ctx.stroke();
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    drawGrid();

    var i, j, s, o, dx, dy, d2, alpha;
    var linkD2 = LINK_DIST * LINK_DIST;
    var mouseD2 = MOUSE_DIST * MOUSE_DIST;
    var lc = colors.link;

    // 星星之間的淡連線
    ctx.lineWidth = 0.6;
    for (i = 0; i < stars.length; i++) {
      s = stars[i];
      for (j = i + 1; j < stars.length; j++) {
        o = stars[j];
        dx = s.x - o.x; dy = s.y - o.y;
        d2 = dx * dx + dy * dy;
        if (d2 < linkD2) {
          alpha = (1 - d2 / linkD2) * (colors.light ? 0.22 : 0.18);
          ctx.strokeStyle = 'rgba(' + lc + ',' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(o.x, o.y);
          ctx.stroke();
        }
      }
    }

    // 游標連線：像在畫星座
    if (mouse.active) {
      ctx.lineWidth = 1;
      for (i = 0; i < stars.length; i++) {
        s = stars[i];
        dx = s.x - mouse.x; dy = s.y - mouse.y;
        d2 = dx * dx + dy * dy;
        if (d2 < mouseD2) {
          alpha = (1 - d2 / mouseD2) * 0.85;
          ctx.strokeStyle = 'rgba(' + lc + ',' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(mouse.x, mouse.y);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }
      }
    }

    // 星星
    var sc = colors.star;
    for (i = 0; i < stars.length; i++) {
      s = stars[i];
      var tw = running ? 0.65 + 0.35 * Math.sin(t * 0.001 * s.ts + s.tw) : 0.85;
      var a = s.a * tw;
      if (mouse.active) {
        dx = s.x - mouse.x; dy = s.y - mouse.y;
        d2 = dx * dx + dy * dy;
        if (d2 < mouseD2) a = Math.min(1, a + (1 - d2 / mouseD2) * 0.6);
      }
      ctx.fillStyle = 'rgba(' + sc + ',' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.big) { // 亮星的十字光芒
        ctx.strokeStyle = 'rgba(' + sc + ',' + (a * 0.45).toFixed(3) + ')';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(s.x - s.r * 3.5, s.y); ctx.lineTo(s.x + s.r * 3.5, s.y);
        ctx.moveTo(s.x, s.y - s.r * 3.5); ctx.lineTo(s.x, s.y + s.r * 3.5);
        ctx.stroke();
      }
    }

    // 游標準星圈
    if (mouse.active) {
      ctx.strokeStyle = 'rgba(' + lc + ',0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function step(t) {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.x += s.vx; s.y += s.vy;
      if (s.x < -10) s.x = W + 10; else if (s.x > W + 10) s.x = -10;
      if (s.y < -10) s.y = H + 10; else if (s.y > H + 10) s.y = -10;
    }
    draw(t);
    rafId = requestAnimationFrame(step);
  }

  function start() {
    if (running || reduceMotion.matches || !visible || document.hidden) return;
    running = true;
    rafId = requestAnimationFrame(step);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    draw(0);
  }

  // 只接受滑鼠：手機、平板不畫游標連線
  hero.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var rect = hero.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;
    if (hudX) hudX.textContent = pad(mouse.x, 4);
    if (hudY) hudY.textContent = pad(mouse.y, 4);
    if (!running) draw(0);
  });
  hero.addEventListener('pointerleave', function () {
    mouse.active = false;
    if (!running) draw(0);
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else if (running) stop();
    }).observe(hero);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (running) stop(); } else start();
  });
  reduceMotion.addEventListener('change', function () {
    if (reduceMotion.matches) stop(); else start();
  });
  document.addEventListener('hh:theme', function () {
    readColors();
    if (!running) draw(0);
  });

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });

  readColors();
  resize();
  start();
  // 字型載入後重畫一次，讓刻度用上等寬字
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!running) draw(0); });
})();
