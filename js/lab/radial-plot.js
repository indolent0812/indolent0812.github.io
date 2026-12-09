// 徑向波函數 R_nl(r) 曲線（歸一化、類氫原子核電荷 Z），可疊加 r²R²
// 顏色全部走 CSS class，切換深淺色不用重畫。
import { radialNorm, radialLatex } from './orbital-math.js';

const NS = 'http://www.w3.org/2000/svg';
const L_NAMES = 'spdfghi';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SAMPLES = 700;

function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e);
  return e;
}

function niceStep(span, target) {
  const raw = span / target, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
}

/** 依刻度間距決定小數位數；用 Unicode 減號。 */
function tickFmt(v, step) {
  const d = clamp(-Math.floor(Math.log10(step) + 1e-9), 0, 7);
  const s = (Math.abs(v) < step / 1e6 ? 0 : v).toFixed(d);
  return s.replace('-', '−');
}

function num(v, sig = 4) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  const s = a >= 1e-3 && a < 1e5 ? v.toPrecision(sig).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : v.toExponential(2);
  return s.replace('-', '−');
}

export function createRadialPlot() {
  const $ = (id) => document.getElementById(id);
  const svg = $('rp-svg'), formula = $('rp-formula'), title = $('rp-name');
  const zIn = $('rp-z'), zOut = $('rp-z-out'), pIn = $('rp-p'), info = $('rp-info'), read = $('rp-read');

  let n = 4, l = 3, rMax = 40;
  let geo = null;   // 目前的座標轉換與取樣，給滑鼠讀值用

  /** 橫軸範圍固定用 Z = 1 決定，這樣拉 Z 時看得到曲線往內縮。 */
  function computeRange() {
    const end = 4 * n * n + 20, N = 4000;
    let pMax = 0;
    const P = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const r = end * i / N;
      P[i] = r * r * radialNorm(r, n, l, 1) ** 2;
      pMax = Math.max(pMax, P[i]);
    }
    let last = 0;
    for (let i = 0; i <= N; i++) if (P[i] > 2e-3 * pMax) last = i;
    const r = 1.08 * end * last / N, step = niceStep(r, 6);
    rMax = Math.ceil(r / step) * step;
  }

  function render() {
    const Z = +zIn.value, showP = pIn.checked;
    const W = Math.max(280, svg.clientWidth || 720);
    const H = Math.round(clamp(W * 0.46, 250, 380));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('height', H);
    svg.replaceChildren();

    const m = { l: W < 480 ? 52 : 64, r: showP ? (W < 480 ? 52 : 64) : 18, t: 34, b: 40 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;

    // 取樣
    const rs = new Float64Array(SAMPLES + 1), R = new Float64Array(SAMPLES + 1), P = new Float64Array(SAMPLES + 1);
    let rLo = 0, rHi = 0, pMax = 0, pArg = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const r = rMax * i / SAMPLES;
      rs[i] = r; R[i] = radialNorm(r, n, l, Z); P[i] = r * r * R[i] * R[i];
      rLo = Math.min(rLo, R[i]); rHi = Math.max(rHi, R[i]);
      if (P[i] > pMax) { pMax = P[i]; pArg = r; }
    }
    const span = rHi - rLo || 1;
    const hi = rHi + 0.1 * span, lo = rLo < 0 ? rLo - 0.08 * span : -0.04 * span;
    // r²R² 用右軸，零點跟左軸對齊
    const f0 = -lo / (hi - lo), pHi = pMax * 1.1, pLo = -pHi * f0 / (1 - f0);

    const X = (r) => m.l + r / rMax * pw;
    const YR = (v) => m.t + (hi - v) / (hi - lo) * ph;
    const YP = (v) => m.t + (pHi - v) / (pHi - pLo) * ph;

    // 格線與刻度
    const grid = el('g', { class: 'rp-grid' }, svg);
    const labels = el('g', { class: 'rp-tick' }, svg);
    const xs = niceStep(rMax, W < 480 ? 4 : 8);
    for (let v = 0; v <= rMax + 1e-9; v += xs) {
      el('line', { x1: X(v), x2: X(v), y1: m.t, y2: m.t + ph }, grid);
      el('text', { x: X(v), y: m.t + ph + 16, 'text-anchor': 'middle' }, labels).textContent = tickFmt(v, xs);
    }
    const ys = niceStep(hi - lo, 5);
    for (let v = Math.ceil(lo / ys) * ys; v <= hi; v += ys) {
      el('line', { x1: m.l, x2: m.l + pw, y1: YR(v), y2: YR(v) }, grid);
      el('text', { x: m.l - 6, y: YR(v) + 4, 'text-anchor': 'end' }, labels).textContent = tickFmt(v, ys);
    }
    if (showP) {
      const ps = niceStep(pHi, 4);
      for (let v = 0; v <= pHi; v += ps) {
        el('text', { x: m.l + pw + 6, y: YP(v) + 4, class: 'rp-tick-p' }, labels).textContent = tickFmt(v, ps);
      }
    }
    el('rect', { x: m.l, y: m.t, width: pw, height: ph, class: 'rp-frame' }, svg);
    el('line', { x1: m.l, x2: m.l + pw, y1: YR(0), y2: YR(0), class: 'rp-zero' }, svg);

    // 軸標題
    const ax = el('g', { class: 'rp-axis' }, svg);
    el('text', { x: m.l + pw, y: H - 6, 'text-anchor': 'end' }, ax).textContent = 'r / a₀';
    // 單位的次方用 tspan 上標：「R(r)  [a₀」+「−3/2」+「]」
    const unitLabel = (attrs, name, exp) => {
      const t = el('text', attrs, ax);
      t.append(`${name}  [a₀`);
      el('tspan', { dy: -5, 'font-size': '9' }, t).textContent = exp;
      el('tspan', { dy: 5 }, t).textContent = ']';
    };
    unitLabel({ x: m.l, y: 20, class: 'rp-axis-r' }, 'R(r)', '−3/2');
    if (showP) unitLabel({ x: m.l + pw, y: 20, 'text-anchor': 'end', class: 'rp-axis-p' }, 'r²R²', '−1');

    // 曲線
    const path = (Y, arr) => {
      let d = '';
      for (let i = 0; i <= SAMPLES; i++) d += `${i ? 'L' : 'M'}${X(rs[i]).toFixed(1)},${Y(arr[i]).toFixed(1)}`;
      return d;
    };
    if (showP) {
      el('line', { x1: X(pArg), x2: X(pArg), y1: m.t, y2: m.t + ph, class: 'rp-peak' }, svg);
      el('path', { d: path(YP, P), class: 'rp-line-p' }, svg);
    }
    el('path', { d: path(YR, R), class: 'rp-line-r' }, svg);

    // 徑向節點（R 變號的地方，用二分法精確找）
    const nodes = [];
    for (let i = 1; i < SAMPLES; i++) {
      if (R[i] * R[i + 1] < 0) {
        let a = rs[i], b = rs[i + 1];
        for (let k = 0; k < 40; k++) {
          const c = (a + b) / 2;
          if (radialNorm(a, n, l, Z) * radialNorm(c, n, l, Z) <= 0) b = c; else a = c;
        }
        nodes.push((a + b) / 2);
      }
    }
    for (const r of nodes) el('circle', { cx: X(r), cy: YR(0), r: 4, class: 'rp-node' }, svg);

    // 滑鼠讀值用的游標
    const cursor = el('g', { class: 'rp-cursor', visibility: 'hidden' }, svg);
    el('line', { y1: m.t, y2: m.t + ph }, cursor);
    el('circle', { r: 4, class: 'rp-dot-r' }, cursor);
    if (showP) el('circle', { r: 4, class: 'rp-dot-p' }, cursor);
    geo = { X, YR, YP, m, pw, Z, showP, cursor };

    // 說明列
    const k = n - l - 1;
    const mean = (3 * n * n - l * (l + 1)) / (2 * Z);
    const peak = k === 0 ? `r = n²a₀/Z = ${num(n * n / Z)} a₀` : `r ≈ ${num(pArg, 3)} a₀`;
    info.textContent =
      `徑向節點 n−l−1 = ${k} 個${nodes.length ? `（r ≈ ${nodes.map((r) => num(r, 3)).join('、')} a₀）` : ''}` +
      `　·　⟨r⟩ = [3n² − l(l+1)]·a₀/(2Z) = ${num(mean)} a₀` +
      `　·　r²R² 最大值在 ${peak}`;
    read.textContent = '把游標移到圖上可以讀值。';
  }

  function onMove(e) {
    if (!geo) return;
    const box = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const x = (e.clientX - box.left) * vb.width / box.width;
    const { X, YR, YP, m, pw, Z, showP, cursor } = geo;
    if (x < m.l || x > m.l + pw) { cursor.setAttribute('visibility', 'hidden'); return; }
    const r = (x - m.l) / pw * rMax, R = radialNorm(r, n, l, Z), P = r * r * R * R;
    cursor.setAttribute('visibility', 'visible');
    const [line, dotR, dotP] = cursor.children;
    line.setAttribute('x1', X(r)); line.setAttribute('x2', X(r));
    dotR.setAttribute('cx', X(r)); dotR.setAttribute('cy', YR(R));
    if (dotP) { dotP.setAttribute('cx', X(r)); dotP.setAttribute('cy', YP(P)); }
    read.textContent = `r = ${num(r, 3)} a₀　R = ${num(R)} a₀^−3/2` + (showP ? `　r²R² = ${num(P)} a₀^−1` : '');
  }
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerdown', onMove);
  svg.addEventListener('pointerleave', () => geo?.cursor.setAttribute('visibility', 'hidden'));

  zIn.addEventListener('input', () => { zOut.textContent = zIn.value; render(); });
  pIn.addEventListener('change', render);
  let lastW = 0;
  new ResizeObserver(() => {
    const w = svg.clientWidth;
    if (w && Math.abs(w - lastW) > 2) { lastW = w; render(); }
  }).observe(svg);

  return {
    set(nn, ll) {
      if (nn === n && ll === l && geo) return;
      n = nn; l = ll;
      title.textContent = `R${toSub(`${n},${l}`)}(r) · ${n}${L_NAMES[l]}`;
      const tex = radialLatex(n, l);
      if (window.katex) window.katex.render(tex, formula, { displayMode: true, throwOnError: false });
      else formula.textContent = tex;
      computeRange();
      render();
    },
  };
}

const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
const toSub = (s) => [...s].map((c) => SUB[c] ?? c).join('');
