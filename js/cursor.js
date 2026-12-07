/* 莉莉絲動態游標
 * 瀏覽器無法播放 Windows 的 .ani，所以把每種游標的 9 格動畫轉成圖片串
 * (assets/cursors/*-sprite.png)，用一個跟著滑鼠走的元素來播放。
 * 手機、平板不載入；設定「減少動態」時改用 CSS 的靜態游標。
 */
(function () {
  'use strict';

  var desktop = matchMedia('(hover: hover) and (pointer: fine)');
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!desktop.matches || reduceMotion.matches) return;

  // 熱點：由原始 .ani 讀出（64px 原圖上「真正點擊」的那個點）
  var HOTSPOT = {
    normal:      [0, 0],
    link:        [7, 6],
    text:        [0, 0],
    unavailable: [6, 6],
    busy:        [7, 6]
  };
  var SCALE = 0.5; // 顯示成 32px；要改大小時同步改 CSS 的 .lilith-cursor 寬高與 background-size

  var SEL_UNAVAILABLE = ':disabled, [aria-disabled="true"]';
  var SEL_TEXT = 'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]), textarea, [contenteditable="true"]';
  var SEL_LINK = 'a[href], button, summary, label[for], select, [role="button"], input[type="button"], input[type="submit"], input[type="checkbox"], input[type="radio"], input[type="range"]';

  // 先預載圖片，避免第一次換圖時閃一下（路徑以這支 js 的位置為準，子頁面也能用）
  var script = document.currentScript;
  var base = script ? script.src.replace(/js\/cursor\.js(\?.*)?$/, '') : '';
  Object.keys(HOTSPOT).forEach(function (k) {
    var img = new Image();
    img.src = base + 'assets/cursors/' + k + '-sprite.png';
  });

  var el = document.createElement('div');
  el.className = 'lilith-cursor';
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('data-type', 'normal');
  el.innerHTML = '<div class="lilith-cursor-sprite"></div>';
  document.body.appendChild(el);

  var root = document.documentElement;
  var type = 'normal';
  var x = -100, y = -100;
  var enabled = false;

  function typeFor(target) {
    if (!target || !target.closest) return 'normal';
    var custom = target.closest('[data-cursor]');
    if (custom && HOTSPOT[custom.getAttribute('data-cursor')]) return custom.getAttribute('data-cursor');
    if (target.closest(SEL_UNAVAILABLE)) return 'unavailable';
    if (target.closest(SEL_TEXT)) return 'text';
    if (target.closest(SEL_LINK)) return 'link';
    return 'normal';
  }

  function place() {
    var h = HOTSPOT[type];
    el.style.transform = 'translate3d(' + (x - h[0] * SCALE) + 'px,' + (y - h[1] * SCALE) + 'px,0)';
  }

  function enable() {
    if (enabled) return;
    enabled = true;
    root.classList.add('fx-cursor');
  }
  function disable() {
    enabled = false;
    root.classList.remove('fx-cursor');
    el.classList.remove('visible');
  }

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || reduceMotion.matches) { disable(); return; } // 觸控筆、觸控螢幕或減少動態：交還給系統
    enable();
    x = e.clientX;
    y = e.clientY;
    place();
    el.classList.add('visible');
  }, { passive: true });

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var next = typeFor(e.target);
    if (next !== type) {
      type = next;
      el.setAttribute('data-type', type);
      place();
    }
  }, { passive: true });

  // 滑鼠離開視窗時隱藏
  document.addEventListener('pointerout', function (e) {
    if (!e.relatedTarget) el.classList.remove('visible');
  }, { passive: true });
  window.addEventListener('blur', function () { el.classList.remove('visible'); });

  // 按下時游標縮一下
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') el.classList.add('down');
  }, { passive: true });
  document.addEventListener('pointerup', function () { el.classList.remove('down'); }, { passive: true });

  // 設定改變時跟著切換
  reduceMotion.addEventListener('change', function () { if (reduceMotion.matches) disable(); });
  desktop.addEventListener('change', function () { if (!desktop.matches) disable(); });
})();
