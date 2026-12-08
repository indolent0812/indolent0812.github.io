/* 第五章 幾何光學：互動圖與例題計算器 */
import { boot } from './core.js';
import { DEG, clamp, fmt, plot, legend, waveColor, el, pathFrom } from './fig.js';
import * as O from './optics-math.js';

const f1 = v => fmt(v, 1), f2 = v => fmt(v, 2), f3 = v => fmt(v, 3), f4 = v => fmt(v, 4);
const degFmt = v => fmt(v, 1) + '°';
const row = (k, v) => `<span class="k">${k}</span> ${v}<br>`;
const res = v => `<span class="res">${v}</span>`;
const v2 = O.v2;

/* ---------- 共用小工具 ---------- */
let UID = 0;
/* 回傳一個被裁切在矩形內的子畫筆 */
function clipped(p, x, y, w, h) {
  const id = 'c5c' + (++UID);
  const defs = el('defs', null, p.g);
  const cp = el('clipPath', { id }, defs);
  el('rect', { x, y, width: w, height: h }, cp);
  return p.sub(null, { 'clip-path': `url(#${id})` });
}
/* 薄透鏡外形：f > 0 雙凸、f < 0 雙凹 */
function lensShape(p, x, y, h, f, cls = 'glass') {
  if (f >= 0) {
    const b = Math.min(16, h * 0.22);
    p.path(`M${x} ${y - h}Q${x + 2 * b} ${y} ${x} ${y + h}Q${x - 2 * b} ${y} ${x} ${y - h}Z`, cls);
  } else {
    const w = 9;
    p.path(`M${x - w} ${y - h}L${x + w} ${y - h}Q${x - w + 4} ${y} ${x + w} ${y + h}L${x - w} ${y + h}Q${x + w - 4} ${y} ${x - w} ${y - h}Z`, cls);
  }
}
/* 垂直箭頭（物、像） */
function arrowV(p, x, y0, y1, color = 'blue', dashed = false, w = 2.6) {
  p.line(x, y0, x, y1, 's-' + color, { 'stroke-width': w, 'stroke-dasharray': dashed ? '5 4' : null, 'stroke-linecap': 'round' });
  if (Math.abs(y1 - y0) > 4) p.head(x, y1, y1 < y0 ? -Math.PI / 2 : Math.PI / 2, 'f-' + color, 11);
}
/* 光軸上的標記點 */
function mark(p, x, y, label, below = true, cls = 'f-text') {
  p.circle(x, y, 3.2, cls);
  if (label) p.text(x, y + (below ? 16 : -14), label, 'sm', 'middle');
}
/* 折線光線：每段都畫箭頭 */
function polyRay(p, pts, color, o = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    if (!isFinite(a[0] + a[1] + b[0] + b[1])) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    p.ray(a[0], a[1], b[0], b[1], color, Object.assign({ w: 2, head: L > 40 ? undefined : 'none' }, o));
  }
}
/* 近軸光線追跡：elems = [{x, f, ap}]（ap 為半口徑，可省略） */
function parax(elems, x0, y0, u0, xEnd) {
  const pts = [[x0, y0]];
  let x = x0, y = y0, u = u0, blocked = false;
  for (const e of elems) {
    if (e.x <= x + 1e-9) continue;
    if (e.x > xEnd) break;
    y += u * (e.x - x); x = e.x; pts.push([x, y]);
    if (e.ap != null && Math.abs(y) > e.ap + 1e-9) { blocked = true; break; }
    if (e.f) u -= y / e.f;
  }
  if (!blocked && xEnd > x) { y += u * (xEnd - x); pts.push([xEnd, y]); }
  return { pts, u, blocked };
}
const isInf = v => !isFinite(v) || Math.abs(v) > 1e6;
function nature(si, MT) {
  if (isInf(si)) return '不成像（出射平行光，像在無窮遠）';
  const a = Math.abs(MT);
  return (si > 0 ? '實像' : '虛像') + '、' + (MT > 0 ? '正立' : '倒立') + '、' + (Math.abs(a - 1) < 0.005 ? '等大' : a > 1 ? '放大' : '縮小');
}
function lineHit(P, d, A, e) { // P + t d = A + u e
  const det = d[0] * -e[1] - d[1] * -e[0];
  if (Math.abs(det) < 1e-12) return null;
  const rx = A[0] - P[0], ry = A[1] - P[1];
  const t = (rx * -e[1] - ry * -e[0]) / det;
  const u = (d[0] * ry - d[1] * rx) / det;
  return { t, u };
}

/* ======================================================
   互動圖
   ====================================================== */
const figs = {};

/* ---------- 5.2.1 非球面：橢球面 vs 球面 ---------- */
figs['aspheric'] = () => ({
  w: 720, h: 360,
  state: { n: 1.5, ap: 0.8, shape: 'ellipse' },
  controls: [
    { toggle: 'shape', label: '介面形狀', options: [['ellipse', '橢球面'], ['sphere', '球面'], ['lens', 'Ex 5.1 透鏡']] },
    { range: 'n', label: '玻璃折射率 n<sub>2</sub>（n<sub>1</sub> = 1）', min: 1.3, max: 2.0, step: 0.01 },
    { range: 'ap', label: '光束半寬（相對）', min: 0.15, max: 0.95, step: 0.01 },
  ],
  draw(p, s) {
    const Y0 = 180, a = 150, cx = 300, e = 1 / s.n, b = a * Math.sqrt(1 - e * e);
    const xV = cx - a, F2 = [cx + a * e, Y0];
    const R = b * b / a, C = [xV + R, Y0];
    const r2 = 0.5 * (F2[0] - xV);
    const hmax = s.shape === 'sphere' ? Math.min(b, R) * s.ap : s.shape === 'lens' ? Math.min(b, r2) * s.ap : b * s.ap;
    const surfX = h => s.shape === 'sphere' ? C[0] - Math.sqrt(Math.max(0, R * R - h * h)) : cx - a * Math.sqrt(Math.max(0, 1 - h * h / (b * b)));
    const surfN = (x, y) => s.shape === 'sphere' ? v2.norm([x - C[0], y - Y0]) : v2.norm([(x - cx) / (a * a), (y - Y0) / (b * b)]);
    // 玻璃區
    const H = (s.shape === 'lens' ? Math.min(b, r2) : s.shape === 'sphere' ? Math.min(b, R) : b) * 0.98;
    const left = [];
    for (let i = 0; i <= 60; i++) { const h = -H + 2 * H * i / 60; left.push([surfX(h), Y0 + h]); }
    let right;
    if (s.shape === 'lens') {
      right = [];
      for (let i = 60; i >= 0; i--) { const h = -H + 2 * H * i / 60; right.push([F2[0] - Math.sqrt(Math.max(0, r2 * r2 - h * h)), Y0 + h]); }
    } else right = [[705, Y0 + H], [705, Y0 - H]];
    p.poly(left.concat(right), 'glass');
    p.line(10, Y0, 710, Y0, 'ln-dim');
    p.text(20, 30, 'n_1 = 1', 'dim');
    p.text(690, Y0 + H - 14, `n_2 = ${f2(s.n)}`, 'dim', 'end');
    // 光線
    const N = 11, cross = [];
    for (let i = 0; i < N; i++) {
      const h = -hmax + 2 * hmax * i / (N - 1);
      if (Math.abs(h) < 1e-6 && N % 2 === 1) { /* 軸上光線也畫 */ }
      const x = surfX(h), P = [x, Y0 + h];
      p.ray(15, Y0 + h, x, Y0 + h, 'red', { w: 1.6, at: 0.5 });
      const d1 = O.refractDir([1, 0], surfN(x, Y0 + h), 1, s.n);
      if (!d1) continue;
      if (s.shape === 'lens') {
        const t = O.hitCircle(P, d1, F2, r2);
        if (t == null) continue;
        const Q = v2.add(P, v2.mul(d1, t));
        p.line(P[0], P[1], Q[0], Q[1], 's-blue', { 'stroke-width': 1.6 });
        const d2 = O.refractDir(d1, v2.norm(v2.sub(Q, F2)), s.n, 1) || d1;
        const tEnd = (F2[0] + 90 - Q[0]) / d2[0];
        p.line(Q[0], Q[1], Q[0] + d2[0] * tEnd, Q[1] + d2[1] * tEnd, 's-blue', { 'stroke-width': 1.6 });
      } else {
        const tEnd = (F2[0] + 110 - P[0]) / d1[0];
        p.line(P[0], P[1], P[0] + d1[0] * tEnd, P[1] + d1[1] * tEnd, 's-blue', { 'stroke-width': 1.6 });
        if (Math.abs(d1[1]) > 1e-6) cross.push({ h: Math.abs(h), x: P[0] - (P[1] - Y0) / d1[1] * d1[0] });
      }
    }
    mark(p, F2[0], Y0, s.shape === 'sphere' ? '近軸焦點' : 'F_2', true, 'f-orange');
    if (s.shape !== 'sphere') mark(p, cx - a * e, Y0, 'F_1', true, 'f-text');
    let html = row('離心率 e = n<sub>1</sub>/n<sub>2</sub>', f3(e)) +
      row('頂點到焦點（近軸）', f1(a * (1 + e)) + ' px');
    if (s.shape === 'sphere' && cross.length) {
      const mar = cross.reduce((m, c) => (c.h > m.h ? c : m));
      html += row('最外側光線交軸處', f1(mar.x - xV) + ' px') +
        row('縱向球面像差', `<span class="warn">${f1(F2[0] - mar.x)} px</span>`) +
        '<span class="k">離軸越遠的光線，交軸點越靠近介面</span>';
    } else if (s.shape === 'ellipse') html += '<span class="ok">所有平行光都精確會聚在 F<sub>2</sub>：沒有球面像差</span>';
    else html += '<span class="ok">第二面以 F<sub>2</sub> 為球心：光線垂直穿過、不再偏折</span>';
    return html;
  },
});

/* ---------- 5.2.2 單一球面折射 ---------- */
figs['sphere-refract'] = () => ({
  w: 720, h: 360,
  state: { n1: 1, n2: 1.5, R: 3, so: 10, ap: 0.5 },
  controls: [
    { range: 'so', label: '物距 s<sub>o</sub>（可拖曳 S）', min: 1, max: 30, step: 0.1 },
    { range: 'R', label: '曲率半徑 R（負＝凹面）', min: -10, max: 10, step: 0.1 },
    { range: 'n1', label: 'n<sub>1</sub>（左側）', min: 1, max: 2, step: 0.01 },
    { range: 'n2', label: 'n<sub>2</sub>（右側）', min: 1, max: 2, step: 0.01 },
    { range: 'ap', label: '光線張角（越大越不近軸）', min: 0.05, max: 1, step: 0.01 },
    { buttons: [{ label: '手冊例 (10, R=3)', set: { n1: 1, n2: 1.5, R: 3, so: 10 } }, { label: '看水中的魚', set: { n1: 1.33, n2: 1, R: 1e4, so: 10 } }] },
  ],
  draw(p, s, api) {
    const Y0 = 180, R = Math.abs(s.R) < 0.3 ? (s.R < 0 ? -0.3 : 0.3) : s.R;
    const S = O.sphereImage(s.n1, s.n2, R, s.so);
    const span = Math.max(s.so, isFinite(S.si) ? Math.min(Math.abs(S.si), 3 * s.so + 10) : 0, Math.min(Math.abs(R), 30) * 1.2, 4);
    const k = s.k || clamp(330 / span, 2, 26), X0 = 360;
    const X = x => X0 + x * k, Yp = y => Y0 - y * k;
    p.rect(X0, 20, 345, 320, 'medium-2', { stroke: 'none', opacity: clamp(0.2 + (s.n2 - 1) * 0.6, 0.12, 1) });
    p.rect(15, 20, 345, 320, 'medium', { stroke: 'none', opacity: clamp(0.2 + (s.n1 - 1) * 0.6, 0.06, 1) });
    // 介面（圓弧）
    const H = Math.min(150, Math.abs(R) * k * 0.98);
    const arcPts = [];
    for (let i = 0; i <= 50; i++) {
      const yy = -H + 2 * H * i / 50, yph = yy / k;
      const sag = R - Math.sign(R) * Math.sqrt(Math.max(0, R * R - yph * yph));
      arcPts.push([X(sag), Y0 + yy]);
    }
    p.poly(arcPts, 'ln', false, { 'stroke-width': 2 });
    p.line(10, Y0, 710, Y0, 'ln-dim');
    const g = clipped(p, 10, 15, 700, 330);
    // 真實光線追跡
    const C = [R, 0];
    const nr = 9, maxAng = Math.atan2(Math.min(H / k, Math.abs(R) * 0.95), s.so) * s.ap;
    const cross = [];
    for (let i = 0; i < nr; i++) {
      const ang = -maxAng + 2 * maxAng * i / (nr - 1);
      if (Math.abs(ang) < 1e-9) continue;
      const P0 = [-s.so, 0], d = [Math.cos(ang), Math.sin(ang)];
      const t = O.hitCircle(P0, d, C, Math.abs(R), R < 0);
      if (t == null) continue;
      const P = v2.add(P0, v2.mul(d, t));
      if (Math.abs(P[1]) * k > H) continue;
      const d1 = O.refractDir(d, v2.norm(v2.sub(P, C)), s.n1, s.n2);
      const col = Math.abs(ang) > maxAng * 0.7 ? 'orange' : 'red';
      g.ray(X(P0[0]), Yp(P0[1]), X(P[0]), Yp(P[1]), col, { w: 1.5, at: 0.6 });
      if (!d1) continue;
      const xEnd = (705 - X0) / k;
      const tt = (xEnd - P[0]) / d1[0];
      g.line(X(P[0]), Yp(P[1]), X(P[0] + d1[0] * tt), Yp(P[1] + d1[1] * tt), 's-' + (col === 'orange' ? 'orange' : 'blue'), { 'stroke-width': 1.5 });
      const xc = P[0] - P[1] / d1[1] * d1[0];
      if (xc < P[0]) g.line(X(P[0]), Yp(P[1]), X(xc), Y0, 's-violet dot', { 'stroke-width': 1.2 });
      cross.push({ a: Math.abs(ang), x: xc });
    }
    // 標記
    mark(p, X(-s.so), Y0, 'S', true, 'f-red');
    mark(p, X0, Y0, 'V', false);
    if (Math.abs(R) < 60) mark(p, X(R), Y0, 'C', true, 'f-text');
    if (isFinite(S.fo) && Math.abs(S.fo) < 80) mark(p, X(-S.fo), Y0, 'F_o', false, 'f-green');
    if (isFinite(S.fi) && Math.abs(S.fi) < 80) mark(p, X(S.fi), Y0, 'F_i', false, 'f-green');
    if (isFinite(S.si) && Math.abs(S.si) < 200) {
      const xi = X(S.si);
      p.line(xi, Y0 - 26, xi, Y0 + 26, 's-accent', { 'stroke-width': 2.4, 'stroke-dasharray': S.si < 0 ? '4 3' : null });
      p.text(xi, Y0 - 36, S.si > 0 ? 'P（實像）' : 'P（虛像）', 'sm c-accent', 'middle');
    }
    p.text(30, 34, `n_1 = ${f2(s.n1)}`, 'mono sm'); p.text(690, 34, `n_2 = ${f2(s.n2)}`, 'mono sm', 'end');
    api.handle('S', X(-s.so), Y0, x => ({ so: +clamp((X0 - x) / k, 0.5, 60).toFixed(1) }));
    let html = row('s<sub>i</sub>（近軸）', res(f2(S.si))) +
      row('M<sub>T</sub> = −n<sub>1</sub>s<sub>i</sub>/(n<sub>2</sub>s<sub>o</sub>)', f3(S.MT)) +
      row('f<sub>o</sub> / f<sub>i</sub>', f2(S.fo) + ' / ' + f2(S.fi)) +
      row('像', nature(S.si, S.MT));
    if (cross.length > 1) {
      const m = cross.reduce((q, c) => (c.a > q.a ? c : q));
      html += row('最外側真實光線交軸', f2(m.x) + `（近軸 ${f2(S.si)}）`);
    }
    return html;
  },
});

/* ---------- 5.2.3 薄透鏡／球面鏡 光線圖（共用） ---------- */
function thinDiagram(p, s, api, mirror) {
  const W = 720, Y0 = 185;
  const fa = Math.max(0.5, s.fa);
  const f = s.kind === '-' ? -fa : fa;
  const X0 = mirror ? 560 : 360;
  const k = s.k || 8, ky = s.ky || k * 1.25;
  const so = Math.max(0.2, s.so), yo = Math.abs(s.yo) < 0.05 ? 0.05 : s.yo;
  const si = Math.abs(so - f) < 1e-6 ? Infinity : 1 / (1 / f - 1 / so);
  const MT = -si / so, yi = MT * yo;
  const Mi = (x, y) => [X0 + x * k, Y0 - y * ky];
  const Mo = (x, y) => [X0 + (mirror ? -x : x) * k, Y0 - y * ky];
  // 光軸、元件
  p.line(10, Y0, W - 10, Y0, 'ln-dim');
  const hL = 135;
  if (mirror) {
    const R = -2 * f, pts = [];
    for (let i = 0; i <= 40; i++) {
      const ypx = -hL + 2 * hL * i / 40, y = ypx / ky;
      const sag = clamp(y * y / (2 * R) * k, -40, 40);
      pts.push([X0 + sag, Y0 + ypx]);
    }
    p.poly(pts, 'ln', false, { 'stroke-width': 3 });
    for (let i = 0; i <= 40; i += 3) p.line(pts[i][0], pts[i][1], pts[i][0] + 9, pts[i][1] + 9, 'ln-dim');
  } else lensShape(p, X0, Y0, hL, f);
  const g = clipped(p, 10, 10, W - 20, 350);
  const xEnd = mirror ? (X0 - 12) / k : (W - 12 - X0) / k;
  // 三條特徵光線
  const y3 = -yo * f / (so - f);
  const rays = [
    { u0: 0, color: 'red' },
    { u0: -yo / so, color: 'green' },
    { u0: (y3 - yo) / so, color: 'violet', skip: !isFinite(y3) || Math.abs(y3 * ky) > hL * 1.4 },
  ];
  const O_ = Mi(-so, yo);
  for (const r of rays) {
    if (r.skip) continue;
    const yL = yo + r.u0 * so;
    const u1 = r.u0 - yL / f;
    const A = Mi(0, yL), B = Mo(xEnd, yL + u1 * xEnd);
    g.ray(O_[0], O_[1], A[0], A[1], r.color, { w: 2, at: 0.55 });
    g.ray(A[0], A[1], B[0], B[1], r.color, { w: 2, at: 0.35 });
    if (!isInf(si) && si < 0) {  // 虛像：反向延長
      const I = Mo(si, yi);
      g.line(A[0], A[1], I[0], I[1], 's-' + r.color + ' dot', { 'stroke-width': 1.4 });
    }
  }
  // 輔助線：從 Fo 發出／射向 Fo、反向延長通過 Fi
  if (f > 0 && so < f && !rays[2].skip) { const F = Mi(-f, 0); g.line(F[0], F[1], O_[0], O_[1], 's-violet dot', { 'stroke-width': 1.2 }); }
  if (f < 0) {
    const A1 = Mi(0, yo), Fi = Mo(f, 0); g.line(A1[0], A1[1], Fi[0], Fi[1], 's-red dot', { 'stroke-width': 1.2 });
    if (!rays[2].skip) { const A3 = Mi(0, y3), Fo = Mi(-f, 0); g.line(A3[0], A3[1], Fo[0], Fo[1], 's-violet dot', { 'stroke-width': 1.2 }); }
  }
  // 焦點與 2f
  const Fi = Mo(f, 0), Fo = Mi(-f, 0);
  if (mirror) {
    mark(p, Fo[0], Y0, 'F', true, 'f-text');
    const Cc = Mi(-2 * f, 0); mark(p, Cc[0], Y0, 'C', true, 'f-text');
  } else {
    mark(p, Fo[0], Y0, 'F_o', true); mark(p, Fi[0], Y0, 'F_i', true);
    const t1 = Mi(-2 * f, 0), t2 = Mo(2 * f, 0);
    p.text(t1[0], Y0 + 16, '2f', 'sm dim', 'middle'); p.line(t1[0], Y0 - 4, t1[0], Y0 + 4, 'ln-dim');
    p.text(t2[0], Y0 + 16, '2f', 'sm dim', 'middle'); p.line(t2[0], Y0 - 4, t2[0], Y0 + 4, 'ln-dim');
  }
  // 物與像
  arrowV(p, O_[0], Y0, O_[1], 'blue');
  p.text(O_[0], O_[1] + (yo > 0 ? -14 : 14), '物', 'sm c-blue', 'middle');
  if (!isInf(si)) {
    const I = Mo(si, yi);
    arrowV(g, I[0], Y0, I[1], 'orange', si < 0);
    g.text(I[0], I[1] + (yi > 0 ? -14 : 14), si > 0 ? '實像' : '虛像', 'sm c-orange', 'middle');
  }
  if (s.newton && !mirror && !isInf(si)) {
    const yN = Y0 + 46, a = Mi(-so, 0)[0], b = Fo[0], c = Fi[0], d = Mo(si, 0)[0];
    p.dim(a, yN, b, yN, 'x_o = ' + f1(so - f), 's-blue', 0);
    p.dim(c, yN + 22, d, yN + 22, 'x_i = ' + f1(si - f), 's-orange', 0);
  }
  api.handle('obj', O_[0], O_[1], (x, y) => ({ so: +clamp((X0 - x) / k, 0.5, 44).toFixed(1), yo: +clamp((Y0 - y) / ky, -6, 6).toFixed(1) }));
  return { f, si, MT, so, yo };
}

figs['lens'] = () => ({
  w: 720, h: 370,
  state: { kind: '+', fa: 10, so: 25, yo: 4, newton: false },
  controls: [
    { toggle: 'kind', label: '透鏡', options: [['+', '凸透鏡 f &gt; 0'], ['-', '凹透鏡 f &lt; 0']] },
    { range: 'fa', label: '焦距大小 |f|', min: 3, max: 20, step: 0.5, unit: ' cm' },
    { range: 'so', label: '物距 s<sub>o</sub>（可拖曳物體）', min: 0.5, max: 44, step: 0.1, unit: ' cm' },
    { range: 'yo', label: '物高 y<sub>o</sub>', min: -6, max: 6, step: 0.1, unit: ' cm' },
    { buttons: [3, 2, 1.5, 1, 0.5].map(m => ({ label: `s<sub>o</sub>=${m}|f|`, set: s => ({ so: +(m * s.fa).toFixed(1) }) })) },
    { check: 'newton', label: '標出牛頓形式的 x<sub>o</sub>、x<sub>i</sub>' },
  ],
  draw(p, s, api) {
    const r = thinDiagram(p, s, api, false);
    const xo = r.so - r.f, xi = r.si - r.f;
    return row('f', f1(r.f) + ' cm') +
      row('s<sub>i</sub> = 1/(1/f − 1/s<sub>o</sub>)', isInf(r.si) ? '∞' : res(f2(r.si) + ' cm')) +
      row('M<sub>T</sub> = −s<sub>i</sub>/s<sub>o</sub>', isInf(r.si) ? '—' : f3(r.MT)) +
      row('像', nature(r.si, r.MT)) +
      (isInf(r.si) ? '' : row('x<sub>o</sub>·x<sub>i</sub>', f1(xo * xi) + `（f² = ${f1(r.f * r.f)}）`));
  },
});

/* ---------- 高斯公式的圖形 ---------- */
figs['lens-curve'] = () => ({
  w: 660, h: 330,
  state: { u: 3, show: 'si' },
  controls: [
    { toggle: 'show', label: '縱軸', options: [['si', 's<sub>i</sub>/f'], ['mt', 'M<sub>T</sub>']] },
    { range: 'u', label: 's<sub>o</sub>/f', min: 0.05, max: 5, step: 0.01 },
  ],
  draw(p, s) {
    const SI = u => 1 / (1 - 1 / u), MTf = u => -SI(u) / u;
    const isSi = s.show === 'si';
    const P = plot(p, { x: 60, y: 22, w: 570, h: 260, xr: [0, 5], yr: [-8, 8], xticks: [0, 1, 2, 3, 4, 5], yticks: [-8, -4, -2, 0, 2, 4, 8], xlabel: 's_o / f', ylabel: isSi ? 's_i / f' : 'M_T', zero: true });
    P.shade(0, 1, 'medium-2');
    p.text(P.sx(0.5), P.sy(7), '虛像區', 'sm dim', 'middle');
    p.text(P.sx(3), P.sy(7), '實像區', 'sm dim', 'middle');
    P.vline(1, 'ln-dim dash', 's_o = f');
    if (isSi) {
      P.hline(1, 'ln-dim dot', 's_i = f');
      P.curve(SI, 0.01, 0.999, 300, 's-accent'); P.curve(SI, 1.001, 5, 300, 's-accent');
      P.dot(2, 2, 'f-red', 4.5); p.text(P.sx(2) + 8, P.sy(2) - 10, 's_o = s_i = 2f', 'sm c-red');
    } else {
      P.hline(1, 'ln-dim dot', '|M_T| = 1'); P.hline(-1, 'ln-dim dot');
      P.curve(MTf, 0.01, 0.999, 300, 's-accent'); P.curve(MTf, 1.001, 5, 300, 's-accent');
    }
    const y = isSi ? SI(s.u) : MTf(s.u);
    P.vline(s.u, 'ln'); P.dot(s.u, y, 'f-orange', 5.5);
    return row('s<sub>i</sub>/f', isInf(SI(s.u)) ? '∞' : f2(SI(s.u))) + row('M<sub>T</sub>', f2(MTf(s.u))) + row('像', nature(SI(s.u), MTf(s.u)));
  },
});

/* ---------- 兩薄透鏡組合 ---------- */
figs['two-lens'] = () => ({
  w: 720, h: 360,
  state: { f1: 10, f2: 5, d: 5, so: 30 },
  controls: [
    { range: 'f1', label: 'f<sub>1</sub>', min: -60, max: 60, step: 0.5 },
    { range: 'f2', label: 'f<sub>2</sub>', min: -60, max: 60, step: 0.5 },
    { range: 'd', label: '兩鏡間距 d', min: 1, max: 80, step: 0.5 },
    { range: 'so', label: '物距 s<sub>o1</sub>', min: 2, max: 200, step: 0.5 },
    { buttons: [{ label: '手冊例 (10, 5, 5)', set: { f1: 10, f2: 5, d: 5, so: 30 } }, { label: 'Ex 5.5', set: { f1: 40, f2: -40, d: 30, so: 120 } }] },
  ],
  draw(p, s) {
    const fx = v => (Math.abs(v) < 1 ? (v < 0 ? -1 : 1) : v);
    const F1 = fx(s.f1), F2 = fx(s.f2);
    const T = O.twoLens(F1, F2, s.d, s.so);
    const Y0 = 185;
    const right = clamp(isFinite(T.si2) && T.si2 > 0 ? T.si2 : 0.4 * (s.so + s.d), 0.15 * (s.so + s.d), 2.2 * (s.so + s.d));
    const span = s.so + s.d + right;
    const k = 680 / span, X0 = 20 + s.so * k;
    const yo = 1;
    const MTabs = Math.max(1, Math.abs(T.MT1), Math.abs(T.MT));
    const ky = clamp(110 / MTabs, 12, 45);
    const X = x => X0 + x * k, Yp = y => Y0 - y * ky;
    p.line(10, Y0, 710, Y0, 'ln-dim');
    lensShape(p, X(0), Y0, 120, F1); lensShape(p, X(s.d), Y0, 120, F2);
    p.text(X(0), Y0 - 132, 'L_1', 'sm', 'middle'); p.text(X(s.d), Y0 - 132, 'L_2', 'sm', 'middle');
    const g = clipped(p, 10, 10, 700, 345);
    const xEnd = (710 - X0) / k;
    const elems = [{ x: 0, f: F1 }, { x: s.d, f: F2 }];
    const y3 = -yo * F1 / (s.so - F1);
    const starts = [{ u: 0, c: 'red' }, { u: -yo / s.so, c: 'green' }, { u: (y3 - yo) / s.so, c: 'violet' }];
    for (const st of starts) {
      if (!isFinite(st.u) || Math.abs(st.u) > 50) continue;
      const tr = parax(elems, -s.so, yo, st.u, xEnd);
      polyRay(g, tr.pts.map(q => [X(q[0]), Yp(q[1])]), st.c, { w: 1.8 });
      // 第一個透鏡的中間像若落在 L2 之後（虛物），畫出原本會聚的方向
      if (T.si1 > s.d && isFinite(T.si1)) {
        const yL1 = tr.pts[1][1], u1 = st.u - yL1 / F1;
        g.line(X(s.d), Yp(yL1 + u1 * s.d), X(T.si1), Yp(yL1 + u1 * T.si1), 's-' + st.c + ' dot', { 'stroke-width': 1.1, opacity: 0.6 });
      }
      if (isFinite(T.si2) && T.si2 < 0) {
        const yL2 = tr.pts[2] ? tr.pts[2][1] : null;
        if (yL2 != null) g.line(X(s.d), Yp(yL2), X(s.d + T.si2), Yp(T.MT * yo), 's-' + st.c + ' dot', { 'stroke-width': 1.2 });
      }
    }
    arrowV(p, X(-s.so), Y0, Yp(yo), 'blue');
    if (isFinite(T.si1) && Math.abs(T.si1) < 5 * span) {
      arrowV(g, X(T.si1), Y0, Yp(T.MT1 * yo), 'text', true, 1.4);
      g.text(X(T.si1), Yp(T.MT1 * yo) + (T.MT1 > 0 ? -12 : 12), '中間像', 'sm dim', 'middle');
    }
    if (isFinite(T.si2)) {
      arrowV(g, X(s.d + T.si2), Y0, Yp(T.MT * yo), 'orange', T.si2 < 0);
      g.text(X(s.d + T.si2), Yp(T.MT * yo) + (T.MT > 0 ? -14 : 14), '最終像', 'sm c-orange', 'middle');
    }
    for (const [x, l] of [[-F1, 'F_{o1}'], [F1, 'F_{i1}'], [s.d - F2, 'F_{o2}'], [s.d + F2, 'F_{i2}']]) if (X(x) > 12 && X(x) < 708) mark(p, X(x), Y0, l, true, 'f-text');
    return row('s<sub>i1</sub>', f2(T.si1)) +
      row('s<sub>o2</sub> = d − s<sub>i1</sub>', f2(T.so2) + (T.so2 < 0 ? '（虛物）' : '')) +
      row('s<sub>i2</sub>', res(f2(T.si2))) +
      row('M<sub>T</sub> = M<sub>T1</sub>M<sub>T2</sub>', `${f3(T.MT1)} × ${f3(T.MT2)} = ${res(f3(T.MT))}`) +
      row('最終像', nature(T.si2, T.MT)) +
      row('b.f.l. / f.f.l.', f2(T.bfl) + ' / ' + f2(T.ffl));
  },
});

/* ---------- 5.3 光闌、入射光瞳 ---------- */
function stopsCalc(s) {
  const f = s.f, a = s.a, rh = s.Dh / 2, rl = s.DL / 2;
  const den = f - a;
  const xE = Math.abs(den) < 1e-6 ? Infinity : a * f / den;
  const mE = Math.abs(den) < 1e-6 ? Infinity : f / den;
  const rE = rh * Math.abs(mE);
  const dist = xE + s.so;
  const angH = Math.atan2(rE, dist), angL = Math.atan2(rl, s.so);
  const holeAS = angH < angL;
  const Dinf = Math.min(s.DL, 2 * rE);
  return { xE, mE, rE, angH, angL, holeAS, si: 1 / (1 / f - 1 / s.so), fnum: f / Dinf, Dinf };
}
figs['stops'] = () => ({
  w: 720, h: 360,
  state: { f: 10, DL: 8, a: 4, Dh: 2, so: 25 },
  controls: [
    { range: 'a', label: '光闌在透鏡後方距離 a', min: 0.5, max: 20, step: 0.1 },
    { range: 'Dh', label: '光闌開孔直徑', min: 0.3, max: 14, step: 0.1 },
    { range: 'DL', label: '透鏡直徑 D<sub>L</sub>', min: 1, max: 20, step: 0.1 },
    { range: 'f', label: '焦距 f', min: 4, max: 20, step: 0.1 },
    { range: 'so', label: '軸上物點距離 s<sub>o</sub>', min: 5, max: 60, step: 0.5 },
    { buttons: [{ label: 'Ex 5.6', set: { f: 10, DL: 14, a: 8, Dh: 4, so: 20 } }, { label: '手冊圖 R5.9', set: { f: 10, DL: 8, a: 4, Dh: 2, so: 25 } }] },
  ],
  draw(p, s) {
    const c = stopsCalc(s);
    const Y0 = 185;
    const xr = Math.max(s.a, isFinite(c.xE) && c.xE > 0 ? Math.min(c.xE, 3 * s.so) : 0, c.si > 0 ? Math.min(c.si, 2.5 * s.so) : 0, s.f) * 1.08 + 1;
    const xl = s.so + 1;
    const k = 680 / (xl + xr), X0 = 20 + xl * k;
    const ky = 120 / Math.max(s.DL / 2, Math.min(c.rE, 40), s.Dh / 2 * 1.25);
    const X = x => X0 + x * k, Yp = y => Y0 - y * ky;
    p.line(10, Y0, 710, Y0, 'ln-dim');
    lensShape(p, X(0), Y0, s.DL / 2 * ky, 1);
    // 光闌
    const top = Math.max(s.DL / 2, s.Dh / 2) * ky + 22;
    p.line(X(s.a), Y0 - s.Dh / 2 * ky, X(s.a), Y0 - top, 's-text', { 'stroke-width': 4 });
    p.line(X(s.a), Y0 + s.Dh / 2 * ky, X(s.a), Y0 + top, 's-text', { 'stroke-width': 4 });
    p.text(X(s.a), Y0 + top + 14, '光闌', 'sm', 'middle');
    // 入射光瞳（光闌經透鏡的像）
    if (isFinite(c.xE) && X(c.xE) > 12 && X(c.xE) < 708) {
      const yE = Math.min(c.rE * ky, 160);
      p.line(X(c.xE), Y0 - yE, X(c.xE), Y0 - yE - 18, 's-blue', { 'stroke-width': 3, 'stroke-dasharray': '4 3' });
      p.line(X(c.xE), Y0 + yE, X(c.xE), Y0 + yE + 18, 's-blue', { 'stroke-width': 3, 'stroke-dasharray': '4 3' });
      p.text(X(c.xE), Y0 - yE - 28, '光闌的像', 'sm c-blue', 'middle');
    }
    const g = clipped(p, 10, 10, 700, 345);
    const xEnd = (710 - X0) / k;
    const elems = [{ x: 0, f: s.f, ap: s.DL / 2 }, { x: s.a, ap: s.Dh / 2 }];
    // 邊緣光線
    const u0 = c.holeAS ? Math.tan(c.angH) : (s.DL / 2) / s.so;
    for (const sg of [1, -1]) {
      const tr = parax(elems, -s.so, 0, sg * u0 * 0.999, xEnd);
      polyRay(g, tr.pts.map(q => [X(q[0]), Yp(q[1])]), 'green', { w: 1.8 });
      if (c.holeAS && isFinite(c.xE) && c.xE > 0) g.line(X(0), Yp(tr.pts[1][1]), X(c.xE), Yp(sg * c.rE), 's-green dot', { 'stroke-width': 1, opacity: 0.6 });
    }
    // 主光線：離軸物點瞄準入射光瞳中心
    const yo = Math.min(s.DL / 2, s.Dh / 2 * 1.2) * 0.8;
    if (isFinite(c.xE)) {
      const uc = -yo / (c.xE + s.so);
      const tr = parax([{ x: 0, f: s.f }], -s.so, yo, uc, xEnd);
      polyRay(g, tr.pts.map(q => [X(q[0]), Yp(q[1])]), 'red', { w: 1.8 });
      if (c.xE > 0) g.line(X(0), Yp(tr.pts[1][1]), X(c.xE), Y0, 's-red dot', { 'stroke-width': 1, opacity: 0.6 });
    }
    mark(p, X(-s.so), Y0, 'S', true, 'f-green');
    arrowV(p, X(-s.so), Y0, Yp(yo), 'blue', false, 1.6);
    mark(p, X(s.f), Y0, 'F_i', true);
    if (c.si > 0 && X(c.si) < 708) mark(p, X(c.si), Y0, 'P', false, 'f-orange');
    legend(p, 24, 24, [['s-green', '邊緣光線'], ['s-red', '主光線'], ['s-blue', '入射光瞳', '4 3']]);
    return row('光闌的像（入射光瞳）位置', isFinite(c.xE) ? f2(c.xE) + (c.xE > 0 ? '（透鏡右方，虛像）' : '（透鏡左方）') : '∞') +
      row('入射光瞳直徑', f2(2 * c.rE)) +
      row('從 S 看：透鏡張角', degFmt(c.angL / DEG)) +
      row('從 S 看：光闌像張角', degFmt(c.angH / DEG)) +
      row('孔徑光闌', res(c.holeAS ? '光闌開孔' : '透鏡鏡框')) +
      row('物在無窮遠時 f/#', f2(c.fnum));
  },
});

/* ---------- 5.4.1 平面鏡最小尺寸 ---------- */
figs['plane-mirror'] = () => ({
  w: 720, h: 380,
  state: { H: 40, de: 60, dc: 60, gap: 5 },
  controls: [
    { range: 'H', label: '視力表高度 H', min: 10, max: 60, step: 1, unit: ' cm' },
    { range: 'de', label: '眼睛到鏡面距離（可拖曳眼睛）', min: 20, max: 150, step: 1, unit: ' cm' },
    { range: 'dc', label: '視力表到鏡面距離', min: 20, max: 150, step: 1, unit: ' cm' },
    { buttons: [{ label: '表在頭頂（Ex 5.9）', set: s => ({ dc: s.de }) }] },
  ],
  draw(p, s, api) {
    const k = 2.2, Mx = 380, Y0 = 290;
    const X = d => Mx - d * k;
    const eye = [X(s.de), Y0];
    const cb = Y0 - s.gap * k, ct = Y0 - (s.gap + s.H) * k;
    const cx = X(s.dc);
    // 鏡子
    p.line(Mx, 20, Mx, 370, 's-text', { 'stroke-width': 1, opacity: 0.4 });
    for (let y = 26; y < 370; y += 12) p.line(Mx, y, Mx + 8, y + 8, 'ln-dim');
    // 視力表與鏡中像
    p.rect(cx - 5, ct, 10, cb - ct, 'f-blue', { opacity: 0.8 });
    p.text(cx - 12, (ct + cb) / 2, '視力表', 'sm c-blue', 'end');
    const ix = Mx + s.dc * k;
    p.rect(ix - 5, ct, 10, cb - ct, 'f-blue', { opacity: 0.28 });
    p.text(ix + 12, (ct + cb) / 2, '鏡中像', 'sm dim');
    // 眼睛
    p.circle(eye[0], eye[1], 7, 'f-text');
    p.text(eye[0], eye[1] + 22, '眼', 'sm', 'middle');
    // 光線：表頂、表底 → 鏡 → 眼
    const hit = yy => yy + (Y0 - yy) * (s.dc / (s.dc + s.de));
    const yT = hit(ct), yB = hit(cb);
    for (const [y0, ym, c] of [[ct, yT, 'red'], [cb, yB, 'green']]) {
      p.ray(cx, y0, Mx, ym, c, { w: 1.8 });
      p.ray(Mx, ym, eye[0], eye[1], c, { w: 1.8 });
      p.line(Mx, ym, ix, y0, 's-' + c + ' dot', { 'stroke-width': 1.2 });
    }
    p.line(Mx, yT, Mx, yB, 's-accent', { 'stroke-width': 7, 'stroke-linecap': 'round' });
    p.text(Mx + 16, (yT + yB) / 2, '用到的鏡面', 'sm c-accent');
    const used = s.H * s.de / (s.de + s.dc);
    api.handle('eye', eye[0], eye[1], x => ({ de: Math.round(clamp((Mx - x) / k, 20, 150)) }));
    return row('需要的鏡面高度', res(f1(used) + ' cm')) +
      row('= H·d<sub>eye</sub>/(d<sub>eye</sub> + d<sub>chart</sub>)', `${s.H}·${s.de}/(${s.de}+${s.dc})`) +
      (s.de === s.dc ? '<span class="ok">表與眼同距離：剛好 H/2，與距離無關</span>' : '<span class="k">按「表在頭頂」看 H/2 的結果</span>');
  },
});

/* ---------- 5.4.2 球面鏡 vs 拋物面鏡（真實反射） ---------- */
figs['mirror-aberr'] = () => ({
  w: 720, h: 360,
  state: { shape: 'sphere', ap: 0.75 },
  controls: [
    { toggle: 'shape', label: '鏡面', options: [['sphere', '球面鏡'], ['parabola', '拋物面鏡']] },
    { range: 'ap', label: '光束半寬 / |R|', min: 0.1, max: 0.9, step: 0.01 },
  ],
  draw(p, s) {
    const Y0 = 180, k = 18, R = 10, f = R / 2, X0 = 620;
    const C = [X0 - R * k, Y0], hmax = s.ap * R * k;
    const surf = s.shape === 'sphere'
      ? h => C[0] + Math.sqrt(Math.max(0, (R * k) ** 2 - h * h))
      : h => X0 - h * h / (4 * f * k);
    const nrm = s.shape === 'sphere'
      ? (x, y) => v2.norm([C[0] - x, C[1] - y])
      : (x, y) => v2.norm([-1, -(y - Y0) / (2 * f * k)]);
    const pts = [];
    for (let i = 0; i <= 60; i++) { const h = -165 + 330 * i / 60; pts.push([surf(h), Y0 + h]); }
    p.poly(pts, 'ln', false, { 'stroke-width': 3 });
    p.line(10, Y0, 700, Y0, 'ln-dim');
    const g = clipped(p, 10, 10, 700, 340);
    let maxX = -Infinity;
    const N = 13;
    for (let i = 0; i < N; i++) {
      const h = -hmax + 2 * hmax * i / (N - 1);
      if (Math.abs(h) < 1e-6) continue;
      const P = [surf(h), Y0 + h];
      g.line(20, P[1], P[0], P[1], 's-red', { 'stroke-width': 1.4 });
      const d = O.reflectDir([1, 0], nrm(P[0], P[1]));
      const t = (20 - P[0]) / d[0];
      g.line(P[0], P[1], P[0] + d[0] * t, P[1] + d[1] * t, 's-blue', { 'stroke-width': 1.4, opacity: 0.85 });
      const xc = P[0] - (P[1] - Y0) / d[1] * d[0];
      maxX = Math.max(maxX, xc);
    }
    mark(p, X0 - f * k, Y0, 'F', true, 'f-orange');
    if (s.shape === 'sphere') mark(p, C[0], Y0, 'C', true);
    const lsa = (maxX - (X0 - f * k)) / k;
    return row('近軸焦距 f = |R|/2', f1(f)) +
      (s.shape === 'sphere' ? row('最外側光線交軸點比 F 靠近鏡面', `<span class="warn">${f2(lsa)}</span>`) + '<span class="k">邊緣光線交在 F 與鏡面之間：球面像差</span>'
        : '<span class="ok">所有平行光精確通過 F</span>');
  },
});

/* ---------- 5.4.3 球面鏡光線圖 ---------- */
figs['mirror'] = () => ({
  w: 720, h: 370,
  state: { kind: '+', fa: 10, so: 25, yo: 4 },
  controls: [
    { toggle: 'kind', label: '面鏡', options: [['+', '凹面鏡 f &gt; 0'], ['-', '凸面鏡 f &lt; 0']] },
    { range: 'fa', label: '焦距大小 |f| = |R|/2', min: 3, max: 20, step: 0.5, unit: ' cm' },
    { range: 'so', label: '物距 s<sub>o</sub>（可拖曳物體）', min: 0.5, max: 60, step: 0.1, unit: ' cm' },
    { range: 'yo', label: '物高 y<sub>o</sub>', min: -6, max: 6, step: 0.1, unit: ' cm' },
    { buttons: [3, 2, 1.5, 0.5].map(m => ({ label: `s<sub>o</sub>=${m}|f|`, set: s => ({ so: +(m * s.fa).toFixed(1) }) })) },
  ],
  draw(p, s, api) {
    const r = thinDiagram(p, s, api, true);
    return row('f = −R/2', f1(r.f) + ' cm（R = ' + f1(-2 * r.f) + '）') +
      row('s<sub>i</sub>', isInf(r.si) ? '∞' : res(f2(r.si) + ' cm') + (r.si > 0 ? '（鏡前）' : '（鏡後）')) +
      row('M<sub>T</sub>', isInf(r.si) ? '—' : f3(r.MT)) +
      row('像', nature(r.si, r.MT));
  },
});

/* ---------- 5.5.1 稜鏡偏向角 ---------- */
figs['prism'] = () => ({
  w: 720, h: 380,
  state: { n: 1.5, alpha: 60, thi: 50, white: false },
  controls: [
    { range: 'thi', label: '入射角 θ<sub>i1</sub>', min: 0, max: 89.5, step: 0.1, unit: '°' },
    { range: 'alpha', label: '頂角 α', min: 10, max: 80, step: 0.5, unit: '°' },
    { range: 'n', label: '折射率 n', min: 1.3, max: 1.9, step: 0.005 },
    { buttons: [{ label: '跳到最小偏向', set: s => { const v = s.n * Math.sin(s.alpha * DEG / 2); return v <= 1 ? { thi: +(Math.asin(v) / DEG).toFixed(2) } : {}; } }] },
    { check: 'white', label: '白光（色散放大 4 倍）' },
  ],
  draw(p, s) {
    const a = s.alpha * DEG, A = [200, 52], L = 270;
    const ld = [-Math.sin(a / 2), Math.cos(a / 2)], rd = [Math.sin(a / 2), Math.cos(a / 2)];
    const BL = v2.add(A, v2.mul(ld, L)), BR = v2.add(A, v2.mul(rd, L));
    p.poly([A, BL, BR], 'glass');
    const nL = [-Math.cos(a / 2), -Math.sin(a / 2)], nR = [Math.cos(a / 2), -Math.sin(a / 2)];
    const P1 = v2.add(A, v2.mul(ld, L * 0.42));
    const ang = a / 2 - s.thi * DEG, d = [Math.cos(ang), Math.sin(ang)];
    const g = clipped(p, 0, 0, 420, 380);
    g.line(P1[0] - nL[0] * 50, P1[1] - nL[1] * 50, P1[0] + nL[0] * 50, P1[1] + nL[1] * 50, 'ln-dim dash');
    g.ray(P1[0] - d[0] * 200, P1[1] - d[1] * 200, P1[0], P1[1], 'text', { w: 2.4 });
    g.line(P1[0], P1[1], P1[0] + d[0] * 240, P1[1] + d[1] * 240, 'ln-dim dot');
    const sty = (color, w, extra) => color.startsWith('rgb') ? [null, Object.assign({ stroke: color, 'stroke-width': w }, extra)] : ['s-' + color, Object.assign({ 'stroke-width': w }, extra)];
    const trace = (n, color, w) => {
      const d1 = O.refractDir(d, nL, 1, n);
      if (!d1) return null;
      const h = lineHit(P1, d1, A, rd);
      if (!h || h.u < 0 || h.u > L) { g.line(P1[0], P1[1], P1[0] + d1[0] * 200, P1[1] + d1[1] * 200, ...sty(color, w)); return { d1 }; }
      const P2 = v2.add(P1, v2.mul(d1, h.t));
      g.line(P1[0], P1[1], P2[0], P2[1], ...sty(color, w));
      const d2 = O.refractDir(d1, nR, n, 1);
      if (!d2) {
        const dr = O.reflectDir(d1, nR);
        g.line(P2[0], P2[1], P2[0] + dr[0] * 70, P2[1] + dr[1] * 70, ...sty(color, w, { 'stroke-dasharray': '5 4' }));
        return { d1, P2, tir: true };
      }
      g.line(P2[0], P2[1], P2[0] + d2[0] * 260, P2[1] + d2[1] * 260, ...sty(color, w));
      return { d1, P2, d2 };
    };
    let main;
    if (s.white) {
      for (const lam of [420, 470, 520, 570, 620, 670]) {
        const nl = s.n + 4 * 0.0042 * (1 / (lam / 1000) ** 2 - 1 / 0.55 ** 2);
        const r = trace(nl, waveColor(lam), 1.8);
        if (lam === 570) main = r;
      }
    } else main = trace(s.n, 'red', 2.4);
    const R = O.prism(s.n, a, s.thi * DEG);
    if (main && main.P2) {
      g.line(main.P2[0] - nR[0] * 45, main.P2[1] - nR[1] * 45, main.P2[0] + nR[0] * 45, main.P2[1] + nR[1] * 45, 'ln-dim dash');
      if (main.d2) {
        const h = lineHit(P1, d, main.P2, main.d2);
        if (h && h.t > 0) {
          const Q = v2.add(P1, v2.mul(d, h.t));
          const a0 = Math.atan2(d[1], d[0]), a1 = Math.atan2(main.d2[1], main.d2[0]);
          g.angle(Q[0], Q[1], 46, a0, a1, 'δ', 's-orange', 'c-orange');
        }
      }
      if (main.tir) g.text(main.P2[0] + 10, main.P2[1] - 12, '全反射，射不出去', 'sm c-red');
    }
    p.text(A[0], A[1] - 14, 'α', 'c-accent', 'middle');
    // 右側：δ(θi)
    const th = [], ds = [];
    for (let t = 0; t <= 90; t += 0.25) { const r = O.prism(s.n, a, t * DEG); th.push(t); ds.push(r.tir ? NaN : r.delta / DEG); }
    const fin = ds.filter(isFinite);
    const dm = O.prismMinDev(s.n, a) / DEG;
    const lo = fin.length ? Math.floor(Math.min(...fin) - 3) : 0, hi = fin.length ? Math.ceil(Math.max(...fin) + 2) : 90;
    const P = plot(p, { x: 470, y: 30, w: 225, h: 270, xr: [0, 90], yr: [lo, hi], xticks: [0, 30, 60, 90], yticks: [lo, Math.round((lo + hi) / 2), hi], xlabel: '入射角 θ_i1（度）', ylabel: '偏向角 δ（度）' });
    P.curve(t => { const r = O.prism(s.n, a, t * DEG); return r.tir ? NaN : r.delta / DEG; }, 0, 90, 360, 's-accent');
    if (isFinite(dm)) { P.hline(dm, 'ln-dim dot'); p.text(P.sx(88), P.sy(dm) + 12, 'δ_m = ' + fmt(dm, 1) + '°', 'sm c-green', 'end'); }
    if (!R.tir) P.dot(s.thi, R.delta / DEG, 'f-red', 5);
    return row('θ<sub>t1</sub>', degFmt(R.tt1 / DEG)) +
      row('θ<sub>i2</sub> = α − θ<sub>t1</sub>', degFmt(R.ti2 / DEG)) +
      (R.tir ? '<span class="warn">第二面全反射：沒有出射光</span><br>' : row('θ<sub>t2</sub>', degFmt(R.tt2 / DEG)) + row('δ = θ<sub>i1</sub> + θ<sub>t2</sub> − α', res(degFmt(R.delta / DEG)))) +
      row('最小偏向 δ<sub>m</sub>', isFinite(dm) ? degFmt(dm) : '—') +
      (isFinite(dm) ? row('由 δ<sub>m</sub> 反推 n', f4(O.prismMinN(a, dm * DEG))) : '');
  },
});

/* ---------- 5.5.2 反射稜鏡 ---------- */
const F_GLYPH = [[0, 0], [0, 40], [24, 40], [24, 33], [8, 33], [8, 23], [20, 23], [20, 16], [8, 16], [8, 0]]; // 字母 F（y 向上）
function glyphF(p, cx, cy, sx, sy, rot, cls) {
  const c = Math.cos(rot), sn = Math.sin(rot);
  const pts = F_GLYPH.map(([x, y]) => {
    let X = (x - 12) * sx, Y = (y - 20) * sy;
    const xr = X * c - Y * sn, yr = X * sn + Y * c;
    return [cx + xr * 1.4, cy - yr * 1.4];
  });
  p.poly(pts, cls);
}
figs['reflect-prism'] = () => ({
  w: 720, h: 380,
  state: { type: 'right', rot: 0 },
  controls: [
    { toggle: 'type', label: '稜鏡', options: [['right', '直角'], ['porro', 'Porro'], ['dove', 'Dove'], ['penta', '五稜鏡']] },
    { range: 'rot', label: 'Dove 稜鏡繞光軸轉 θ', min: 0, max: 90, step: 1, unit: '°' },
  ],
  draw(p, s) {
    const n = 1.5;
    let poly, path, info, flip;   // flip: 輸出像的變換 [sx, sy, rot]
    if (s.type === 'right') {
      poly = [[200, 80], [200, 280], [400, 280]];
      path = [[40, 200], [200, 200], [320, 200], [320, 280], [320, 360]];
      info = ['偏轉 90°', '斜面上 1 次全反射（45° &gt; θ<sub>c</sub> = 41.8°）', '奇數次反射 → 鏡像'];
      flip = [1, -1, 0];
    } else if (s.type === 'porro') {
      poly = [[220, 60], [220, 340], [360, 200]];
      path = [[40, 130], [220, 130], [290, 130], [290, 270], [220, 270], [40, 270]];
      info = ['偏轉 180°（光折返）', '2 次全反射', '在反射平面內上下顛倒；兩個正交的 Porro 合起來＝轉 180°（雙筒望遠鏡）'];
      flip = [1, -1, 0];
    } else if (s.type === 'dove') {
      poly = [[200, 140], [400, 140], [500, 240], [100, 240]];
      // 真實折射追跡
      const d0 = [1, 0], P0 = [40, 170];
      const nl = v2.norm([-1, -1]);
      const hl = lineHit(P0, d0, [100, 240], [1, -1]);
      const P1 = v2.add(P0, v2.mul(d0, hl.t));
      const d1 = O.refractDir(d0, nl, 1, n);
      const tb = (240 - P1[1]) / d1[1];
      const P2 = v2.add(P1, v2.mul(d1, tb));
      const d2 = [d1[0], -d1[1]];
      const hr = lineHit(P2, d2, [500, 240], [-1, -1]);
      const P3 = v2.add(P2, v2.mul(d2, hr.t));
      const d3 = O.refractDir(d2, v2.norm([1, -1]), n, 1);
      path = [P0, P1, P2, P3, v2.add(P3, v2.mul(d3, 680 - P3[0]))];
      info = ['偏轉 0°（光沿原方向前進）', '入射面折射 → 底面全反射 → 出射面折射', `像上下顛倒；稜鏡轉 θ = ${s.rot}°，像轉 2θ = ${2 * s.rot}°`];
      flip = [1, -1, 2 * s.rot * DEG];
    } else {
      // 五稜鏡：兩反射面夾 45°
      const P0 = [40, 250], m1 = 112.5 * DEG, m2 = 157.5 * DEG;
      const E1 = [300, 250], E2 = [170, 120];
      const L = (Pt, ang) => ({ P: Pt, e: [Math.cos(ang), Math.sin(ang)] });
      const ent = L([120, 0], Math.PI / 2), ex = L([0, 320], 0), mm1 = L(E1, m1), mm2 = L(E2, m2);
      const X2 = (l1, l2) => { const h = lineHit(l1.P, l1.e, l2.P, l2.e); return v2.add(l1.P, v2.mul(l1.e, h.t)); };
      const a = X2(ent, ex), b = X2(ex, mm1), c = X2(mm1, mm2), d = X2(mm2, ent);
      const cut = (q, toward, len) => v2.add(q, v2.mul(v2.norm(v2.sub(toward, q)), len));
      poly = [a, b, cut(c, b, 40), cut(c, d, 40), d];
      path = [P0, [120, 250], E1, E2, [170, 320], [170, 370]];
      info = ['偏轉 90°', '2 次反射（反射面要鍍膜：入射角 22.5° 小於臨界角）', '偶數次反射 → 像不翻轉；稜鏡稍微轉動，偏轉角仍是 90°'];
      flip = [1, 1, 0];
    }
    p.poly(poly, 'glass');
    polyRay(p, path, 'red', { w: 2.4 });
    // 右側：輸入、輸出影像
    p.text(590, 40, '看到的影像', 'sm dim', 'middle');
    p.rect(520, 60, 140, 120, 'ln-dim', { fill: 'none', rx: 8 });
    p.rect(520, 220, 140, 120, 'ln-dim', { fill: 'none', rx: 8 });
    p.text(590, 76, '輸入', 'sm dim', 'middle'); p.text(590, 236, '輸出', 'sm dim', 'middle');
    glyphF(p, 590, 125, 1, 1, 0, 'f-blue');
    glyphF(p, 590, 285, flip[0], flip[1], flip[2], 'f-orange');
    return info.map((t, i) => row(['偏轉', '反射', '影像'][i], t)).join('');
  },
});

/* ---------- 5.6 光纖 ---------- */
figs['fiber'] = () => ({
  w: 720, h: 330,
  state: { nf: 1.62, nc: 1.52, thi: 25 },
  controls: [
    { range: 'thi', label: '端面入射角 θ<sub>i</sub>', min: 0, max: 85, step: 0.5, unit: '°' },
    { range: 'nf', label: '纖芯 n<sub>f</sub>', min: 1.4, max: 1.8, step: 0.001 },
    { range: 'nc', label: '包層 n<sub>c</sub>', min: 1.3, max: 1.79, step: 0.001 },
    { buttons: [{ label: '手冊 1.62/1.52', set: { nf: 1.62, nc: 1.52 } }, { label: 'Ex 5.11', set: { nf: 1.499, nc: 1.479 } }, { label: '跳到 θ<sub>max</sub>', set: s => { const na = O.NA(s.nf, s.nc); return na < 1 ? { thi: +(Math.asin(na) / DEG - 0.2).toFixed(1) } : {}; } }] },
  ],
  draw(p, s) {
    const X0 = 140, Yc = 175, Hc = 44, Hcl = 78, xEnd = 710;
    p.rect(X0, Yc - Hcl, xEnd - X0, Hcl - Hc, 'medium', { stroke: 'none', opacity: 0.55 });
    p.rect(X0, Yc + Hc, xEnd - X0, Hcl - Hc, 'medium', { stroke: 'none', opacity: 0.55 });
    p.rect(X0, Yc - Hc, xEnd - X0, 2 * Hc, 'medium-2', { stroke: 'none', opacity: 0.85 });
    p.line(X0, Yc - Hc, xEnd, Yc - Hc, 'ln-dim'); p.line(X0, Yc + Hc, xEnd, Yc + Hc, 'ln-dim');
    p.line(X0, Yc - Hcl, X0, Yc + Hcl, 'ln');
    p.text(xEnd - 6, Yc - Hcl + 14, `包層 n_c = ${f3(s.nc)}`, 'sm dim', 'end');
    p.text(xEnd - 6, Yc - Hc + 14, `纖芯 n_f = ${f3(s.nf)}`, 'sm', 'end');
    p.line(10, Yc, xEnd, Yc, 'ln-dim dot');
    const valid = s.nf > s.nc;
    const na = O.NA(s.nf, s.nc), thMax = na >= 1 ? Math.PI / 2 : Math.asin(na);
    const tc = valid ? Math.asin(s.nc / s.nf) : NaN;
    // 接收錐
    if (valid) {
      const r = 115, a = thMax;
      p.path(`M${X0} ${Yc}L${X0 - r * Math.cos(a)} ${Yc - r * Math.sin(a)}A${r} ${r} 0 0 0 ${X0 - r * Math.cos(a)} ${Yc + r * Math.sin(a)}Z`, 'f-orange', { opacity: 0.16 });
      p.text(X0 - 100, Yc - r * Math.sin(a) * 0.6 - 8, '接收錐', 'sm c-orange');
    }
    const thi = s.thi * DEG;
    const tt = Math.asin(Math.sin(thi) / s.nf);
    p.ray(X0 - 120 * Math.cos(thi), Yc + 120 * Math.sin(thi), X0, Yc, 'red', { w: 2.4 });
    p.angle(X0, Yc, 40, Math.PI, Math.PI - thi, 'θ_i', 's-red', 'sm c-red');
    const g = clipped(p, X0, 10, xEnd - X0, 310);
    let pos = [X0, Yc], dir = [Math.cos(tt), -Math.sin(tt)], op = 1, bounces = 0, leaks = 0;
    const wall = Math.PI / 2 - tt;
    const guided = valid && wall >= tc;
    for (let i = 0; i < 60 && pos[0] < xEnd && op > 0.04; i++) {
      if (Math.abs(dir[1]) < 1e-6) { g.line(pos[0], pos[1], xEnd, pos[1], 's-red', { 'stroke-width': 2.2, opacity: op }); break; }
      const yw = dir[1] < 0 ? Yc - Hc : Yc + Hc;
      const t = (yw - pos[1]) / dir[1];
      const nx = [pos[0] + dir[0] * t, yw];
      g.line(pos[0], pos[1], nx[0], nx[1], 's-red', { 'stroke-width': 2.2, opacity: op });
      if (nx[0] >= xEnd) break;
      if (!guided && valid) {
        const sinT = s.nf / s.nc * Math.sin(wall);
        const out = Math.asin(Math.min(1, sinT));
        const od = [Math.sin(out), Math.sign(dir[1]) * Math.cos(out)];
        const tt2 = (Hcl - Hc) / Math.abs(od[1]);
        const F = O.fresnel(s.nf, s.nc, wall);
        g.line(nx[0], nx[1], nx[0] + od[0] * tt2, nx[1] + od[1] * tt2, 's-orange', { 'stroke-width': 1.8, opacity: op * clamp(F.T, 0.2, 1) });
        op *= F.R; leaks++;
      } else if (!valid) { op *= 0.5; }
      dir = [dir[0], -dir[1]]; pos = nx; bounces++;
    }
    let html = row('纖芯內折射角 θ<sub>t</sub>', degFmt(tt / DEG)) +
      row('側壁入射角 90° − θ<sub>t</sub>', degFmt(wall / DEG));
    if (!valid) return html + '<span class="warn">需要 n<sub>f</sub> &gt; n<sub>c</sub> 才能全反射導光</span>';
    html += row('臨界角 θ<sub>c</sub> = sin⁻¹(n<sub>c</sub>/n<sub>f</sub>)', degFmt(tc / DEG)) +
      row('NA = √(n<sub>f</sub>² − n<sub>c</sub>²)', res(f3(na))) +
      row('接收半角 θ<sub>max</sub>', na >= 1 ? '90°（任何角度都收）' : degFmt(thMax / DEG)) +
      (guided ? '<span class="ok">側壁全反射：被導引</span><br>' : `<span class="warn">超過接收角：每次碰壁都漏光</span><br>`) +
      row('模態色散 Δt/L', fmt(s.nf / O.C * (s.nf / s.nc - 1) * 1e12, 0) + ' ns/km');
    return html;
  },
});

/* ---------- 5.7.2 近視與遠視的矯正 ---------- */
figs['eye'] = () => ({
  w: 720, h: 330,
  state: { mode: 'myo', far: 2, near: 1.25, l: 0, glasses: true },
  controls: [
    { toggle: 'mode', label: '情況', options: [['myo', '近視'], ['hyp', '遠視']] },
    { range: 'far', label: '近視：遠點距離', min: 0.12, max: 5, step: 0.01, unit: ' m' },
    { range: 'near', label: '遠視：近點距離', min: 0.3, max: 3, step: 0.01, unit: ' m' },
    { range: 'l', label: '鏡片到眼睛距離 ℓ', min: 0, max: 20, step: 0.5, unit: ' mm' },
    { check: 'glasses', label: '戴上眼鏡' },
  ],
  draw(p, s) {
    const Y0 = 165, EL = 560, ER = 660, Gx = 470;
    const map = d => Gx - 380 * d / (d + 0.55);    // 從鏡片量起的壓縮距離（公尺）→ px
    const l = s.l / 1000;
    // 眼睛
    p.circle(610, Y0, 60, 'ln', { fill: 'var(--f-medium-2)' });
    p.path(`M${EL} ${Y0 - 26}Q${EL + 12} ${Y0} ${EL} ${Y0 + 26}Q${EL - 12} ${Y0} ${EL} ${Y0 - 26}Z`, 'glass');
    p.path(`M${ER - 8} ${Y0 - 40}Q${ER + 6} ${Y0} ${ER - 8} ${Y0 + 40}`, 's-orange', { 'stroke-width': 3, fill: 'none' });
    p.text(ER + 8, Y0 + 54, '視網膜', 'sm c-orange');
    p.line(10, Y0, 700, Y0, 'ln-dim dot');
    const myo = s.mode === 'myo';
    let f, D, label;
    if (myo) { f = -(s.far - l); D = 1 / f; label = '遠點'; }
    else { const so = 0.25 - l, si = -(s.near - l); f = 1 / (1 / so + 1 / si); D = 1 / f; label = '近點'; }
    if (s.glasses) { lensShape(p, Gx, Y0, 52, f); p.text(Gx, Y0 - 64, '眼鏡', 'sm', 'middle'); }
    const hs = [-18, 0, 18];
    const ptX = myo ? map(s.far - l) : map(s.near - l);
    mark(p, ptX, Y0, label, true, 'f-violet');
    if (!myo) mark(p, map(0.25 - l), Y0, '25 cm 處的物', false, 'f-blue');
    // 眼內：從水晶體到會聚點
    const focusOK = s.glasses;
    const fx = focusOK ? ER - 8 : (myo ? ER - 45 : ER + 40);
    for (const h of hs) {
      let yAtG, yAtEye;
      if (myo) {
        // 平行光
        yAtG = Y0 - h;
        p.ray(20, yAtG, Gx, yAtG, 'red', { w: 1.8 });
        if (s.glasses) {
          const dx = Gx - ptX, sl = (yAtG - Y0) / dx;    // 好像從遠點發出
          yAtEye = yAtG + sl * (EL - Gx);
          p.ray(Gx, yAtG, EL, yAtEye, 'red', { w: 1.8 });
          p.line(Gx, yAtG, ptX, Y0, 's-red dot', { 'stroke-width': 1 });
        } else { yAtEye = yAtG; p.line(Gx, yAtG, EL, yAtEye, 's-red', { 'stroke-width': 1.8 }); }
      } else {
        const ox = map(0.25 - l);
        if (s.glasses) {
          yAtG = Y0 - h * 1.6;
          p.ray(ox, Y0, Gx, yAtG, 'red', { w: 1.8 });
          const sl = (yAtG - Y0) / (Gx - ptX);
          yAtEye = yAtG + sl * (EL - Gx);
          p.ray(Gx, yAtG, EL, yAtEye, 'red', { w: 1.8 });
          p.line(Gx, yAtG, ptX, Y0, 's-red dot', { 'stroke-width': 1 });
        } else {
          yAtEye = Y0 - h * 1.6 * (EL - ox) / (Gx - ox);
          p.ray(ox, Y0, EL, yAtEye, 'red', { w: 1.8 });
        }
      }
      if (fx <= ER - 8) {
        p.line(EL, yAtEye, fx, Y0, 's-red', { 'stroke-width': 1.8 });
        if (fx < ER - 8) { const sl = (Y0 - yAtEye) / (fx - EL); p.line(fx, Y0, ER - 8, Y0 + sl * (ER - 8 - fx), 's-red', { 'stroke-width': 1.8 }); }
      } else {
        const sl = (Y0 - yAtEye) / (fx - EL);
        p.line(EL, yAtEye, ER - 8, yAtEye + sl * (ER - 8 - EL), 's-red', { 'stroke-width': 1.8 });
        p.line(ER - 8, yAtEye + sl * (ER - 8 - EL), fx, Y0, 's-red dot', { 'stroke-width': 1 });
      }
    }
    p.text(20, 300, '距離已壓縮（示意）', 'sm dim');
    const status = s.glasses ? '<span class="ok">成像在視網膜上</span>' : (myo ? '<span class="warn">遠物成像在視網膜前：模糊</span>' : '<span class="warn">近物成像在視網膜後：模糊</span>');
    return row('需要的鏡片', myo ? '凹透鏡（發散）' : '凸透鏡（會聚）') +
      row('焦距 f', res(fmt(f * 100, 1) + ' cm')) +
      row('屈光度 𝒟 = 1/f', res(fmt(D, 2) + ' D')) +
      (myo ? row('條件', '∞ 處物的虛像落在遠點') : row('條件', '25 cm 處物的虛像落在近點')) + status;
  },
});

/* ---------- 5.7.3 放大鏡 ---------- */
figs['magnifier'] = () => ({
  w: 720, h: 320,
  state: { f: 5, so: 4.5 },
  controls: [
    { range: 'f', label: '放大鏡焦距 f', min: 2, max: 12, step: 0.1, unit: ' cm' },
    { range: 'so', label: '物距 s<sub>o</sub>（≤ f）', min: 0.5, max: 12, step: 0.05, unit: ' cm' },
    { buttons: [{ label: '眼睛放鬆（物在焦點）', set: s => ({ so: s.f }) }, { label: '像在近點 25 cm', set: s => ({ so: +(1 / (1 / s.f + 1 / 25)).toFixed(3) }) }] },
  ],
  draw(p, s) {
    const so = Math.min(s.so, s.f), yo = 1, d0 = 25;
    // (a) 裸眼
    const Y0 = 200, k1 = 11, E1 = 320;
    p.text(20, 24, '(a) 裸眼：物放在近點 25 cm', 'sm dim');
    p.line(20, Y0, E1 + 10, Y0, 'ln-dim');
    arrowV(p, E1 - d0 * k1, Y0, Y0 - yo * 30, 'blue');
    p.circle(E1, Y0, 6, 'f-text');
    p.line(E1 - d0 * k1, Y0 - 30, E1, Y0, 's-red', { 'stroke-width': 1.6 });
    p.angle(E1, Y0, 52, Math.PI, Math.PI + Math.atan2(30, d0 * k1), 'α_u', 's-red', 'sm c-red');
    // (b) 放大鏡
    const si = Math.abs(so - s.f) < 1e-6 ? -Infinity : 1 / (1 / s.f - 1 / so);
    const MT = isFinite(si) ? -si / so : Infinity;
    const k2 = clamp(300 / Math.min(Math.abs(si), 60), 4, 30), E2 = 690, Lx = E2 - 6;
    const yp = clamp(100 / Math.max(1, isFinite(MT) ? Math.abs(MT) : 8), 12, 30);
    p.text(370, 24, '(b) 用放大鏡（眼睛貼近透鏡）', 'sm dim');
    p.line(360, Y0, E2 + 10, Y0, 'ln-dim');
    lensShape(p, Lx, Y0, 70, 1);
    p.circle(E2 + 6, Y0, 6, 'f-text');
    const ox = Lx - so * k2;
    arrowV(p, ox, Y0, Y0 - yp, 'blue');
    mark(p, Lx - s.f * k2, Y0, 'F', true);
    const g = clipped(p, 360, 30, 350, 280);
    // 兩條光線：平行光、過中心
    const yL = Y0 - yp;
    g.ray(ox, yL, Lx, yL, 'red', { w: 1.8 });
    const slope1 = yp / (s.f * k2);     // 出射後經過右側 F（往下）
    g.line(Lx, yL, E2 + 20, yL + slope1 * (E2 + 20 - Lx), 's-red', { 'stroke-width': 1.8 });
    const sl2 = yp / (so * k2);
    g.ray(ox, yL, Lx, Y0, 'green', { w: 1.8 });
    g.line(Lx, Y0, E2 + 20, Y0 + sl2 * (E2 + 20 - Lx), 's-green', { 'stroke-width': 1.8 });
    if (isFinite(si)) {
      const ix = Lx + si * k2, iy = Y0 - MT * yp;
      g.line(Lx, yL, ix, iy, 's-red dot', { 'stroke-width': 1.1 });
      g.line(ox, yL, ix, iy, 's-green dot', { 'stroke-width': 1.1 });
      arrowV(g, ix, Y0, iy, 'orange', true);
      g.text(ix, iy - 12, '虛像', 'sm c-orange', 'middle');
    } else p.text(400, 60, '像在無窮遠（出射光平行）', 'sm c-orange');
    const MP = d0 / so;
    p.angle(E2 + 6, Y0, 40, Math.PI, Math.PI + Math.atan2(yp, so * k2), 'α_a', 's-green', 'sm c-green');
    return row('s<sub>i</sub>', isFinite(si) ? f2(si) + ' cm' : '−∞') +
      row('α<sub>u</sub> ≈ y<sub>o</sub>/d<sub>o</sub>', f3(yo / d0) + ' rad（y<sub>o</sub> = 1 cm）') +
      row('α<sub>a</sub> ≈ y<sub>o</sub>/s<sub>o</sub>', f3(yo / so) + ' rad') +
      row('MP = α<sub>a</sub>/α<sub>u</sub> = d<sub>o</sub>/s<sub>o</sub>', res(fmt(MP, 2) + '×')) +
      row('d<sub>o</sub>/f（放鬆）', fmt(d0 / s.f, 2) + '×') + row('1 + d<sub>o</sub>/f（像在近點）', fmt(1 + d0 / s.f, 2) + '×');
  },
});

/* ---------- 5.7.5 複合顯微鏡 ---------- */
figs['microscope'] = () => ({
  w: 720, h: 340,
  state: { fo: 16, fe: 25.4, L: 160 },
  controls: [
    { range: 'fo', label: '物鏡焦距 f<sub>o</sub>', min: 4, max: 40, step: 0.1, unit: ' mm' },
    { range: 'fe', label: '目鏡焦距 f<sub>e</sub>', min: 10, max: 60, step: 0.1, unit: ' mm' },
    { range: 'L', label: '管長 L（物鏡後焦點 → 中間像）', min: 60, max: 220, step: 1, unit: ' mm' },
    { buttons: [{ label: '標準 16 / 25.4 / 160', set: { fo: 16, fe: 25.4, L: 160 } }] },
  ],
  draw(p, s) {
    const Y0 = 175;
    const so = s.fo + s.fo * s.fo / s.L;       // 牛頓：xo = f²/xi
    const xI = s.fo + s.L, xE = xI + s.fe;
    const span = so + xE + 0.9 * s.fe;
    const k = 690 / span, X0 = 15 + so * k;
    const MTo = -s.L / s.fo;
    const ky = clamp(110 / Math.abs(MTo), 2, 40);
    const X = x => X0 + x * k, Yp = y => Y0 - y * ky;
    p.line(10, Y0, 712, Y0, 'ln-dim');
    lensShape(p, X(0), Y0, 60, 1); lensShape(p, X(xE), Y0, 128, 1);
    p.text(X(0), Y0 - 74, '物鏡', 'sm', 'middle'); p.text(X(xE), Y0 - 142, '目鏡', 'sm', 'middle');
    const g = clipped(p, 10, 10, 702, 325);
    const elems = [{ x: 0, f: s.fo }, { x: xE, f: s.fe }];
    const xEnd = (712 - X0) / k, yo = 1;
    for (const [u, c] of [[0, 'red'], [-yo / so, 'green'], [-2 * yo / so, 'violet']]) {
      const tr = parax(elems, -so, yo, u, xEnd);
      polyRay(g, tr.pts.map(q => [X(q[0]), Yp(q[1])]), c, { w: 1.6 });
    }
    arrowV(p, X(-so), Y0, Yp(yo), 'blue', false, 2);
    arrowV(g, X(xI), Y0, Yp(MTo * yo), 'orange', false, 2.2);
    p.text(X(xI), Yp(MTo * yo) + 14, '中間實像', 'sm c-orange', 'middle');
    mark(p, X(s.fo), Y0, 'F_{io}', false); mark(p, X(xI), Y0, 'F_{oe}', true, 'f-orange');
    p.dim(X(s.fo), Y0 + 36, X(xI), Y0 + 36, '管長 L', 'ln-dim', 0);
    const MP = MTo * (254 / s.fe);
    return row('物距 s<sub>o</sub> = f<sub>o</sub> + f<sub>o</sub>²/L', f2(so) + ' mm') +
      row('M<sub>To</sub> = −L/f<sub>o</sub>', f2(MTo)) +
      row('M<sub>Ae</sub> = d<sub>o</sub>/f<sub>e</sub>（d<sub>o</sub> = 254 mm）', f2(254 / s.fe)) +
      row('MP = M<sub>To</sub>M<sub>Ae</sub>', res(fmt(MP, 1) + '×')) +
      '<span class="k">負號：最終像倒立</span>';
  },
});

/* ---------- 5.7.7 望遠鏡 ---------- */
figs['telescope'] = () => ({
  w: 720, h: 330,
  state: { type: 'kepler', fo: 40, fe: 10, alpha: 3 },
  controls: [
    { toggle: 'type', label: '型式', options: [['kepler', 'Kepler（目鏡凸）'], ['galileo', 'Galileo（目鏡凹）']] },
    { range: 'fo', label: '物鏡焦距 f<sub>o</sub>', min: 20, max: 60, step: 0.5 },
    { range: 'fe', label: '目鏡焦距大小 |f<sub>e</sub>|', min: 3, max: 20, step: 0.5 },
    { range: 'alpha', label: '入射光與光軸夾角 α', min: 0, max: 6, step: 0.1, unit: '°' },
  ],
  draw(p, s) {
    const Y0 = 175, kep = s.type === 'kepler';
    const fe = kep ? s.fe : -s.fe, d = s.fo + fe;
    const span = d + 40;
    const k = 640 / (span + 12), X0 = 40;
    const X = x => X0 + x * k, Yp = y => Y0 - y * k;
    p.line(10, Y0, 712, Y0, 'ln-dim');
    const Do = s.fo * 0.35;
    lensShape(p, X(0), Y0, Do / 2 * k + 8, 1); lensShape(p, X(d), Y0, Math.max(30, Do / 2 * k * Math.abs(fe) / s.fo + 20), fe);
    p.text(X(0), Y0 - Do / 2 * k - 20, '物鏡 f_o', 'sm', 'middle'); p.text(X(d), Y0 - 90, kep ? '目鏡 f_e' : '目鏡（凹）', 'sm', 'middle');
    const g = clipped(p, 10, 10, 702, 315);
    const a = s.alpha * DEG, u0 = Math.tan(a);
    const elems = [{ x: 0, f: s.fo }, { x: d, f: fe }];
    const xEnd = (712 - X0) / k;
    let uOut = 0;
    for (const [h, c] of [[Do / 2, 'red'], [0, 'green'], [-Do / 2, 'violet']]) {
      const x0 = -30, y0 = h - u0 * 30;
      const tr = parax(elems, x0, y0, u0, xEnd);
      polyRay(g, tr.pts.map(q => [X(q[0]), Yp(q[1])]), c, { w: 1.8 });
      uOut = tr.u;
      if (!kep) { // 伽利略：中間像在目鏡後方（虛物），畫出原本會聚的方向
        const yl = tr.pts[1][1], u1 = u0 - yl / s.fo;
        g.line(X(d), Yp(yl + u1 * d), X(s.fo), Yp(yl + u1 * s.fo), 's-' + c + ' dot', { 'stroke-width': 1, opacity: 0.6 });
      }
    }
    mark(p, X(s.fo), Y0, kep ? 'F_{io} = F_{oe}' : 'F_{io}', true, 'f-orange');
    const MP = -s.fo / fe;
    const exitPupil = Do / Math.abs(MP);
    const xEp = d + fe * d / s.fo;    // 物鏡經目鏡的像
    if (kep && X(xEp) < 708) { p.line(X(xEp), Y0 - exitPupil / 2 * k - 6, X(xEp), Y0 + exitPupil / 2 * k + 6, 's-accent', { 'stroke-width': 3 }); p.text(X(xEp), Y0 + exitPupil / 2 * k + 22, '出射光瞳', 'sm c-accent', 'middle'); }
    return row('MP = −f<sub>o</sub>/f<sub>e</sub>', res(fmt(MP, 2) + '×') + (MP < 0 ? '（倒立）' : '（正立）')) +
      row('出射角 α′', degFmt(Math.atan(uOut) / DEG) + `（α = ${f1(s.alpha)}°）`) +
      row('鏡筒長 f<sub>o</sub> + f<sub>e</sub>', f1(d)) +
      row('出射光瞳直徑 D<sub>o</sub>/|MP|', f2(exitPupil) + `（D<sub>o</sub> = ${f1(Do)}）`);
  },
});

/* ---------- 5.8 波前塑形：一般鏡 vs 相位共軛鏡 ---------- */
figs['wavefront'] = () => ({
  w: 720, h: 380, anim: true,
  state: { amp: 1 },
  controls: [{ range: 'amp', label: '擾動強度', min: 0, max: 1.5, step: 0.01 }],
  draw(p, s, api) {
    const lanes = [{ y0: 30, label: '一般平面鏡', pcm: false }, { y0: 210, label: '相位共軛鏡', pcm: true }];
    const XL = 30, XA = 200, XB = 260, XM = 640, H = 140;
    const T = 7, Dtot = 2 * (XM - XL);
    const phase = (api.t % T) / T;
    for (const ln of lanes) {
      const { y0 } = ln;
      p.text(XL, y0 + 6, ln.label, 'sm c-accent');
      p.path(`M${XA} ${y0 + 20}C${XA - 20} ${y0 + 60} ${XA + 20} ${y0 + 90} ${XA} ${y0 + 130}L${XB} ${y0 + 130}C${XB + 15} ${y0 + 95} ${XB - 15} ${y0 + 55} ${XB} ${y0 + 20}Z`, 'medium-2', { stroke: 'none', opacity: 0.9 });
      p.text((XA + XB) / 2, y0 + 146, '擾動介質', 'sm dim', 'middle');
      if (ln.pcm) { p.rect(XM, y0 + 15, 14, H - 10, 'f-violet', { opacity: 0.55 }); p.text(XM + 7, y0 + 150, '相位共軛鏡', 'sm c-violet', 'middle'); }
      else { p.line(XM, y0 + 15, XM, y0 + H + 5, 's-text', { 'stroke-width': 3 }); p.text(XM, y0 + 150, '平面鏡', 'sm dim', 'middle'); }
      const phi = yy => s.amp * 17 * (Math.sin(2 * Math.PI * yy / 95) + 0.6 * Math.sin(2 * Math.PI * yy / 41 + 1.3));
      const gl = clipped(p, 12, y0 + 8, XM - 10, H + 6);
      for (let m = 0; m < 6; m++) {
        const D = ((phase + m / 6) % 1) * Dtot;
        const pts = [];
        for (let yy = 10; yy <= H; yy += 3) {
          let x;
          if (D < XM - XL) {
            const xb = XL + D, fr = clamp((xb - XA) / (XB - XA), 0, 1);
            x = Math.min(XM, xb + fr * phi(yy));
          } else {
            const xb = XM - (D - (XM - XL)), fr = clamp((XB - xb) / (XB - XA), 0, 1);
            x = Math.min(XM, xb + (ln.pcm ? phi(yy) : -phi(yy)) - fr * phi(yy));
          }
          pts.push([x, y0 + 10 + yy * 0.95]);
        }
        const back = D >= XM - XL;
        gl.path(pathFrom(pts), back ? 's-orange' : 's-blue', { 'stroke-width': 2, fill: 'none', opacity: 0.9 });
      }
    }
    return row('藍', '入射波前（往右）') + row('橙', '反射波前（往左）') +
      '<span class="k">一般鏡：回程再經過擾動，皺褶加倍</span><br><span class="ok">相位共軛鏡：回程時皺褶被抵銷，恢復平面波</span>';
  },
});

/* ---------- 5.9 重力透鏡 ---------- */
figs['grav-lens'] = () => ({
  w: 720, h: 340,
  state: { b: 0.6, rho: 0.15 },
  controls: [
    { range: 'b', label: '光源偏離 β（以 θ<sub>E</sub> 為單位）', min: -2, max: 2, step: 0.01 },
    { range: 'rho', label: '光源大小', min: 0.03, max: 0.5, step: 0.01 },
    { buttons: [{ label: '完全共線（β = 0）', set: { b: 0 } }] },
  ],
  draw(p, s) {
    // 左：側視示意
    const Y0 = 170, Ox = 390, Mx = 230, Sx = 40, sc = 55;
    const tp = (s.b + Math.sqrt(s.b * s.b + 4)) / 2, tm = (s.b - Math.sqrt(s.b * s.b + 4)) / 2;
    p.line(Sx - 10, Y0, Ox + 10, Y0, 'ln-dim dot');
    const Sy = Y0 - s.b * sc * 0.9;
    p.circle(Sx, Sy, 7, 'f-orange'); p.text(Sx, Sy - 16, '源 S', 'sm c-orange', 'middle');
    p.circle(Mx, Y0, 11, 'f-text'); p.text(Mx, Y0 + 26, '透鏡天體 M', 'sm', 'middle');
    p.circle(Ox, Y0, 5, 'f-text'); p.text(Ox, Y0 + 20, '觀察者', 'sm', 'middle');
    for (const [t, c] of [[tp, 'blue'], [tm, 'violet']]) {
      const yL = Y0 - t * sc * 0.55;
      p.ray(Sx, Sy, Mx, yL, c, { w: 1.8 });
      p.ray(Mx, yL, Ox, Y0, c, { w: 1.8 });
      const ex = Sx, ey = Y0 + (yL - Y0) * (Ox - ex) / (Ox - Mx);
      p.line(Mx, yL, ex, ey, 's-' + c + ' dot', { 'stroke-width': 1 });
      p.circle(ex, ey, 4, 'f-' + c, { opacity: 0.7 });
    }
    p.text(20, 24, '側視（示意）：光從 M 兩側彎向觀察者', 'sm dim');
    // 右：天空中看到的像
    const cx = 575, cy = 175, k = 62;
    p.rect(440, 40, 270, 270, 'medium-2', { stroke: 'none', rx: 10, opacity: 0.6 });
    p.text(575, 30, '觀察者看到的天空', 'sm dim', 'middle');
    p.circle(cx, cy, k, 's-accent dash', { fill: 'none' });
    p.text(cx + k * 0.72, cy - k * 0.72 - 8, 'θ_E', 'sm c-accent');
    p.circle(cx + s.b * k, cy, s.rho * k, 's-orange dot', { fill: 'none' });
    const plus = [], minus = [];
    for (let i = 0; i <= 120; i++) {
      const a = 2 * Math.PI * i / 120;
      const sx = s.b + s.rho * Math.cos(a), sy = s.rho * Math.sin(a);
      const r = Math.hypot(sx, sy) || 1e-9, ux = sx / r, uy = sy / r;
      const t1 = (r + Math.sqrt(r * r + 4)) / 2, t2 = (r - Math.sqrt(r * r + 4)) / 2;
      plus.push([cx + t1 * ux * k, cy - t1 * uy * k]);
      minus.push([cx + t2 * ux * k, cy - t2 * uy * k]);
    }
    p.path(pathFrom(plus) + 'Z' + pathFrom(minus) + 'Z', 'f-blue', { 'fill-rule': 'evenodd', opacity: 0.9 });
    p.circle(cx, cy, 6, 'f-text');
    const ring = Math.abs(s.b) < s.rho;
    return row('θ<sub>+</sub>', f3(tp) + ' θ<sub>E</sub>') + row('θ<sub>−</sub>', f3(tm) + ' θ<sub>E</sub>') +
      row('兩像相距', f3(tp - tm) + ' θ<sub>E</sub>') +
      (ring ? '<span class="ok">光源蓋住透鏡正後方：形成愛因斯坦環</span>' : '<span class="k">兩個像分在 M 的兩側，被拉成弧狀</span>');
  },
});

/* ======================================================
   例題計算器
   ====================================================== */
const calcs = {};

calcs.ex52 = v => {
  const A = O.sphereImage(v.n1, v.n2, v.R, v.so), B = O.sphereImage(1, v.n2, v.R, v.so);
  return {
    html: row('n<sub>1</sub>/s<sub>o</sub> + n<sub>2</sub>/s<sub>i</sub> = (n<sub>2</sub> − n<sub>1</sub>)/R', `${v.n1}/${v.so} + ${v.n2}/s<sub>i</sub> = ${f4((v.n2 - v.n1) / v.R)}`) +
      row('s<sub>i</sub>（在液體中）', res(f1(A.si) + ' cm')) +
      row('改成空氣（n<sub>1</sub> = 1）', res(f1(B.si) + ' cm')),
    state: { n1: v.n1, n2: v.n2, R: v.R, so: v.so, k: clamp(330 / Math.max(v.so, A.si), 1, 20), ap: 0.6 },
  };
};
calcs.ex53 = v => {
  const f = O.lensmaker(v.n, v.R1, v.R2), si = 1 / (1 / f - 1 / v.so), MT = -si / v.so;
  const k = 330 / Math.max(v.so * 1.05, si > 0 ? si * 1.05 : 0, 2.1 * Math.abs(f));
  return {
    html: row('1/f = (n − 1)(1/R<sub>1</sub> − 1/R<sub>2</sub>)', `${f2(v.n - 1)} × (1/${v.R1} − 1/(${v.R2}))`) +
      row('f', res(f2(f) + ' cm')) + row('s<sub>i</sub>', res(f2(si) + ' cm')) + row('M<sub>T</sub>', res(f3(MT))) + row('像', nature(si, MT)),
    state: { kind: f < 0 ? '-' : '+', fa: Math.abs(f), so: v.so, yo: 3, k, ky: 12 },
  };
};
calcs.ex54 = v => {
  const MT = v.yi / v.yo, si = -MT * v.so, f = 1 / (1 / v.so + 1 / si);
  const R = 2 * (v.n - 1) * f;   // 等凸：1/f = (n−1)(2/R)
  const k = 330 / Math.max(v.so * 1.05, si * 1.05);
  return {
    html: row('M<sub>T</sub> = y<sub>i</sub>/y<sub>o</sub>（實像倒立 ⇒ y<sub>i</sub> &lt; 0）', f2(MT)) +
      row('s<sub>i</sub> = −M<sub>T</sub>s<sub>o</sub>', f1(si) + ' cm') +
      row('f = (1/s<sub>o</sub> + 1/s<sub>i</sub>)⁻¹', f2(f) + ' cm') +
      row('R = 2(n − 1)f', res(f2(R) + ' cm')) + row('即 R<sub>1</sub> = −R<sub>2</sub>', `+${f1(R)}、−${f1(R)} cm`),
    state: { kind: '+', fa: f, so: v.so, yo: v.yo, k, ky: 12 },
  };
};
calcs.ex55 = v => {
  const T = O.twoLens(v.f1, v.f2, v.d, v.so);
  return {
    html: row('s<sub>i1</sub> = (1/f<sub>1</sub> − 1/s<sub>o1</sub>)⁻¹', f2(T.si1) + ' cm') +
      row('s<sub>o2</sub> = d − s<sub>i1</sub>', f2(T.so2) + ' cm' + (T.so2 < 0 ? '（虛物）' : '')) +
      row('s<sub>i2</sub>', res(f2(T.si2) + ' cm') + '（L<sub>2</sub> 右方）') +
      row('M<sub>T</sub> = M<sub>T1</sub>M<sub>T2</sub>', `${f3(T.MT1)} × ${f3(T.MT2)} = ${res(f3(T.MT))}`) + row('最終像', nature(T.si2, T.MT)),
    state: { f1: v.f1, f2: v.f2, d: v.d, so: v.so },
  };
};
calcs.ex56 = v => {
  const st = { f: v.f, DL: v.DL, a: v.a, Dh: v.Dh, so: v.so };
  const c = stopsCalc(st);
  return {
    html: row('孔的像：1/s<sub>i</sub> = 1/f − 1/a', `s<sub>i</sub> = ${f2(-c.xE)} cm（虛像，在透鏡右方 ${f2(c.xE)} cm）`) +
      row('放大率 = f/(f − a)', f2(c.mE)) +
      row('入射光瞳直徑', res(f2(2 * c.rE) + ' cm')) +
      row('從 S 看：透鏡 / 孔的像', degFmt(c.angL / DEG) + ' / ' + degFmt(c.angH / DEG)) +
      row('孔徑光闌', res(c.holeAS ? '屏幕上的孔' : '透鏡')),
    state: st,
  };
};
calcs.ex58 = v => {
  const st = { f: v.f, DL: v.DL, a: v.a, Dh: v.Dh, so: 400 };
  const c = stopsCalc(st);
  const si = -c.xE;
  return {
    html: row('孔經透鏡的像 s<sub>i</sub>', f2(si) + ' mm') +
      row('M<sub>T</sub> = −s<sub>i</sub>/s<sub>o</sub>', f3(c.mE)) +
      row('入射光瞳 D = M<sub>T</sub> × 孔徑', f2(2 * c.rE) + ' mm') +
      row('f/# = f/D', res(f2(v.f / (2 * c.rE)))),
    state: Object.assign(st, { so: 150 }),
  };
};
calcs.ex59 = v => ({
  html: row('需要的鏡高 = H/2', res(f1(v.H / 2) + ' cm')) + row('與站多遠無關', '相似三角形：鏡面在眼與表像的正中間'),
  state: { H: v.H, de: 60, dc: 60 },
});
calcs.ex510 = v => {
  const si = 1 / (1 / v.f - 1 / v.so), MT = -si / v.so;
  const k = 330 / Math.max(v.so, si > 0 ? si : 0, 2 * v.f) * 1.4;
  return {
    html: row('1/s<sub>i</sub> = 1/f − 1/s<sub>o</sub>', f4(1 / si)) + row('s<sub>i</sub>', res(f2(si) + ' cm')) + row('M<sub>T</sub>', res(f2(MT))) + row('像', nature(si, MT)),
    state: { kind: v.f < 0 ? '-' : '+', fa: Math.abs(v.f), so: v.so, yo: 3, k: Math.min(8, k * 0.7), ky: 12 },
  };
};
calcs.ex511 = v => {
  const na = O.NA(v.nf, v.nc);
  return {
    html: row('NA = √(n<sub>f</sub>² − n<sub>c</sub>²)', res(f3(na))) +
      row('θ<sub>max</sub> = sin⁻¹ NA', degFmt(Math.asin(Math.min(1, na)) / DEG)) +
      row('全接收角 2θ<sub>max</sub>', res(degFmt(2 * Math.asin(Math.min(1, na)) / DEG))) +
      row('臨界角 θ<sub>c</sub> = sin⁻¹(n<sub>c</sub>/n<sub>f</sub>)', res(degFmt(Math.asin(v.nc / v.nf) / DEG))),
    state: { nf: v.nf, nc: v.nc, thi: +(Math.asin(Math.min(1, na)) / DEG * 0.9).toFixed(1) },
  };
};
calcs.ex512 = v => {
  const V = O.vNumber(2 * v.a * 1e-6, v.lam * 1e-9, v.na);
  return row('V = πD·NA/λ<sub>0</sub>', res(f2(V))) + row('模數 N ≈ V²/2', res(fmt(V * V / 2, 0)));
};
calcs.ex513 = v => {
  const na = O.NA(v.nf, v.nc);
  const D = 2.405 * v.lam / (Math.PI * na);
  return row('NA', f4(na)) + row('單模條件 V ≤ 2.405 ⇒ D ≤ 2.405λ<sub>0</sub>/(π NA)', res(f2(D) + ' µm')) + row('D/λ<sub>0</sub>', f2(D / v.lam));
};
calcs.ex514 = v => ({
  html: row('s<sub>o</sub> = ∞，s<sub>i</sub> = −遠點', `−${v.far} m`) + row('f', res(fmt(-v.far, 2) + ' m')) + row('𝒟 = 1/f', res(fmt(-1 / v.far, 2) + ' D')),
  state: { mode: 'myo', far: v.far, l: 0, glasses: true },
});
calcs.ex515 = v => {
  const Dc = v.Dc, d = v.d / 1000;
  const Dl = Dc / (1 + Dc * d);
  return {
    html: row('隱形眼鏡（貼眼）', fmt(Dc, 2) + ' D ⇒ 遠點 ' + fmt(-100 / Dc, 1) + ' cm') +
      row('𝒟<sub>l</sub> = 𝒟<sub>c</sub>/(1 + 𝒟<sub>c</sub>d)', res(fmt(Dl, 2) + ' D')) +
      row('焦距', fmt(100 / Dl, 1) + ' cm'),
    state: { mode: 'myo', far: -1 / Dc, l: v.d, glasses: true },
  };
};
calcs.ex516 = v => {
  const P = 1 / 0.25 - 1 / v.near;
  return {
    html: row('1/f = 1/0.25 − 1/d<sub>np</sub>', `${fmt(4, 2)} − ${fmt(1 / v.near, 2)}`) + row('𝒟', res(fmt(P, 2) + ' D')) + row('f', res(fmt(100 / P, 1) + ' cm')),
    state: { mode: 'hyp', near: v.near, l: 0, glasses: true },
  };
};
calcs.ex517 = v => {
  const fe = v.d / (v.M + 1), fo = v.M * fe;
  const siO = fo + v.pull / 100;
  const so = 1 / (1 / fo - 1 / siO);
  return row('d = f<sub>o</sub> + f<sub>e</sub>，M = f<sub>o</sub>/f<sub>e</sub>', `f<sub>e</sub> = ${fmt(fe * 100, 1)} cm，f<sub>o</sub> = ${fmt(fo * 100, 1)} cm`) +
    row('物鏡像距 = f<sub>o</sub> + 拉出量', f3(siO) + ' m') +
    row('物距 s<sub>o</sub> = (1/f<sub>o</sub> − 1/s<sub>i</sub>)⁻¹', res(fmt(so, 1) + ' m'));
};

boot({ figs, calcs });
