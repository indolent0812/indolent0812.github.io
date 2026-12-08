/* 第四章 光的傳播：互動圖與例題計算器 */
import { boot } from './core.js';
import { DEG, clamp, fmt, deg, plot, legend, waveColor, el, pathFrom } from './fig.js';
import * as O from './optics-math.js';

const f2 = v => fmt(v, 2), f3 = v => fmt(v, 3), f4 = v => fmt(v, 4);
const degFmt = v => fmt(v, 1) + '°';
const row = (k, v) => `<span class="k">${k}</span> ${v}<br>`;

/* 介質的填色：n 越大越深 */
function medium(pen, x, y, w, h, n, cls = 'medium') {
  pen.rect(x, y, w, h, cls, { stroke: 'none', opacity: clamp(0.2 + (n - 1) * 0.6, 0.12, 1) });
}

const PRESETS_N = [
  { label: '空氣→玻璃', set: { ni: 1, nt: 1.5 } },
  { label: '玻璃→空氣', set: { ni: 1.5, nt: 1 } },
  { label: '空氣→水', set: { ni: 1, nt: 1.333 } },
  { label: '水→玻璃', set: { ni: 1.33, nt: 1.65 } },
  { label: '鑽石→空氣', set: { ni: 2.42, nt: 1 } },
];

/* ======================================================
   互動圖
   ====================================================== */
const figs = {};

/* ---------- 4.1 波進入介質：頻率不變、波長變短 ---------- */
figs['wave-medium'] = () => ({
  w: 640, h: 250, anim: true,
  state: { n: 1.5, lam: 550 },
  controls: [
    { range: 'n', label: '介質折射率 n', min: 1, max: 2.5, step: 0.01 },
    { range: 'lam', label: '真空波長 λ<sub>0</sub>', min: 400, max: 700, step: 1, unit: ' nm' },
    { buttons: [{ label: '水 1.333', set: { n: 1.333 } }, { label: '玻璃 1.5', set: { n: 1.5 } }, { label: '鑽石 2.42', set: { n: 2.42 } }] },
  ],
  draw(p, s, api) {
    const xb = 250, y0 = 120, A = 58;
    const k0 = 2 * Math.PI / (s.lam * 0.24);          // λ0 → 像素
    const w = 2 * Math.PI * 0.6;                       // 同一個角頻率
    const t = api.t;
    medium(p, xb, 20, 380, 200, s.n);
    p.line(xb, 20, xb, 220, 'ln-dim');
    p.text(20, 34, '真空（n = 1）', 'dim');
    p.text(xb + 12, 34, `介質 n = ${f2(s.n)}`, 'dim');
    const col = waveColor(s.lam);
    const pts = [];
    for (let x = 20; x <= 630; x += 2) {
      const ph = x < xb ? k0 * x : k0 * xb + s.n * k0 * (x - xb);
      pts.push([x, y0 - A * Math.sin(ph - w * t)]);
    }
    p.path(pathFrom(pts), null, { stroke: col, 'stroke-width': 3, fill: 'none' });
    // 波長標尺
    const lam0 = 2 * Math.PI / k0, lam = lam0 / s.n;
    p.dim(40, 205, 40 + lam0, 205, 'λ_0');
    p.dim(xb + 30, 205, xb + 30 + lam, 205, 'λ = λ_0/n');
    return row('ν（兩邊相同）', f3(O.C / (s.lam * 1e-9) / 1e14) + ' ×10¹⁴ Hz') +
      row('λ<sub>0</sub>', s.lam + ' nm') +
      row('λ = λ<sub>0</sub>/n', fmt(s.lam / s.n, 1) + ' nm') +
      row('v = c/n', f3(1 / s.n) + ' c');
  },
});

/* ---------- 4.2 Rayleigh 散射 λ⁻⁴ ＋ 天空與夕陽的顏色 ---------- */
figs['rayleigh'] = () => ({
  w: 640, h: 330,
  state: { lam: 450, m: 1 },
  controls: [
    { range: 'lam', label: '波長 λ<sub>0</sub>', min: 380, max: 750, step: 1, unit: ' nm' },
    { range: 'm', label: '陽光穿過的大氣厚度（正午 = 1）', min: 1, max: 40, step: 0.5, fmt: v => fmt(v, 1) + ' 倍' },
    { buttons: [{ label: '正午', set: { m: 1 } }, { label: '傍晚', set: { m: 10 } }, { label: '日落', set: { m: 38 } }] },
  ],
  draw(p, s) {
    const P = plot(p, { x: 60, y: 24, w: 380, h: 250, xr: [380, 750], yr: [0, 2.2], xticks: [400, 450, 500, 550, 600, 650, 700, 750], yticks: [0, 0.5, 1, 1.5, 2], xlabel: '真空波長 λ_0 (nm)', ylabel: 'I_s(λ) / I_s(450 nm)', yfmt: v => v.toFixed(1) });
    const I = l => Math.pow(450 / l, 4);
    for (let l = 380; l < 750; l += 5) {
      const top = P.sy(Math.min(2.2, I(l + 2.5)));
      p.rect(P.sx(l), top, P.sx(l + 5) - P.sx(l) + 0.4, P.sy(0) - top, null, { fill: waveColor(l + 2.5, 0.55), stroke: 'none' });
    }
    P.curve(I, 380, 750, 200, 's-text');
    P.vline(s.lam, 'ln dash');
    P.dot(s.lam, I(s.lam), 'f-text', 5);
    p.text(P.sx(s.lam) + 8, P.sy(I(s.lam)) - 12, '×' + f2(I(s.lam)), 'mono sm');
    // 天空與太陽的顏色（三色近似：450/550/650 nm）
    const tau0 = 0.097, bands = [650, 550, 450];
    const tau = bands.map(l => tau0 * Math.pow(550 / l, 4));
    const sun = tau.map(t => Math.exp(-t * s.m));
    const sky = tau.map(t => 1 - Math.exp(-t * s.m));
    const toRGB = v => { const mx = Math.max(...v); return `rgb(${v.map(c => Math.round(255 * Math.pow(c / mx, 0.6))).join(',')})`; };
    p.text(540, 40, '天空（散射光）', 'dim', 'middle');
    p.circle(540, 95, 42, null, { fill: toRGB(sky), stroke: 'var(--line)' });
    p.text(540, 170, '太陽（直射光）', 'dim', 'middle');
    p.circle(540, 225, 42, null, { fill: toRGB(sun), stroke: 'var(--line)' });
    return row('I(λ)/I(450 nm)', f3(I(s.lam))) +
      row('I(λ)/I(700 nm)', f3(Math.pow(700 / s.lam, 4))) +
      row('藍光 450 nm 剩下', (100 * sun[2]).toFixed(0) + '%') +
      row('紅光 650 nm 剩下', (100 * sun[0]).toFixed(0) + '%');
  },
});

/* ---------- 4.3 / 4.4 反射與折射 ---------- */
figs['refraction'] = () => ({
  w: 600, h: 400,
  state: { thi: 40, ni: 1, nt: 1.5 },
  controls: [
    { range: 'thi', label: '入射角 θ<sub>i</sub>（可拖曳藍色把手）', min: 0, max: 89.5, step: 0.1, unit: '°' },
    { range: 'ni', label: '入射介質 n<sub>i</sub>', min: 1, max: 2.5, step: 0.01 },
    { range: 'nt', label: '透射介質 n<sub>t</sub>', min: 1, max: 2.5, step: 0.01 },
    { buttons: PRESETS_N },
    { buttons: [
      { label: '跳到 Brewster 角 θ<sub>p</sub>', set: s => ({ thi: +(O.brewster(s.ni, s.nt) / DEG).toFixed(2) }) },
      { label: '跳到臨界角 θ<sub>c</sub>', set: s => (s.ni > s.nt ? { thi: +(O.critical(s.ni, s.nt) / DEG).toFixed(2) } : {}) },
    ] },
  ],
  draw(p, s, api) {
    const X = 300, Y = 200, L = 175;
    const thi = s.thi * DEG;
    const fr = O.fresnel(s.ni, s.nt, thi);
    medium(p, 0, 0, 600, Y, s.ni);
    medium(p, 0, Y, 600, 200, s.nt, 'medium-2');
    p.line(0, Y, 600, Y, 'ln');
    p.line(X, 18, X, 382, 'ln-dim dash');
    p.text(14, 22, `n_i = ${f2(s.ni)}`, 'mono');
    p.text(14, Y + 22, `n_t = ${f2(s.nt)}`, 'mono');
    p.text(X + 6, 26, '法線', 'dim');
    const ix = X - L * Math.sin(thi), iy = Y - L * Math.cos(thi);
    p.ray(ix, iy, X, Y, 'blue', { w: 3 });
    p.ray(X, Y, X + L * Math.sin(thi), Y - L * Math.cos(thi), 'green', { w: 0.6 + 3 * Math.sqrt(fr.R), opacity: 0.35 + 0.65 * Math.sqrt(fr.R) });
    p.angle(X, Y, 48, -Math.PI / 2 - thi, -Math.PI / 2, 'θ_i', 's-blue', 'c-blue sm');
    p.angle(X, Y, 62, -Math.PI / 2, -Math.PI / 2 + thi, 'θ_r', 's-green', 'c-green sm');
    let html = '';
    if (!fr.tir) {
      const tt = fr.tht;
      p.ray(X, Y, X + L * Math.sin(tt), Y + L * Math.cos(tt), 'red', { w: 0.6 + 3 * Math.sqrt(fr.T) });
      p.angle(X, Y, 52, Math.PI / 2 - tt, Math.PI / 2, 'θ_t', 's-red', 'c-red sm');
      html += row('θ<sub>t</sub>', degFmt(tt / DEG));
    } else {
      p.text(X + 20, Y + 40, '全反射：沒有透射光', 'c-red');
      html += row('θ<sub>t</sub>', '<span class="warn">sin θ<sub>t</sub> &gt; 1 → 全反射</span>');
    }
    p.text(ix - 6, iy - 10, '入射', 'c-blue sm', 'end');
    p.text(X + L * Math.sin(thi) + 6, Y - L * Math.cos(thi) - 10, '反射', 'c-green sm');
    api.handle('src', ix, iy, (x, y) => {
      const dx = X - x, dy = Y - y;
      return { thi: +clamp(Math.atan2(Math.max(dx, 0), Math.max(dy, 0.001)) / DEG, 0, 89.5).toFixed(1) };
    });
    const tc = O.critical(s.ni, s.nt);
    html += row('θ<sub>r</sub> = θ<sub>i</sub>', degFmt(s.thi)) +
      row('n<sub>i</sub> sin θ<sub>i</sub>', f4(s.ni * Math.sin(thi))) +
      row('R（自然光）', (100 * fr.R).toFixed(1) + '%') +
      row('T（自然光）', (100 * fr.T).toFixed(1) + '%') +
      row('θ<sub>p</sub>', degFmt(O.brewster(s.ni, s.nt) / DEG)) +
      row('θ<sub>c</sub>', isNaN(tc) ? '不存在（n<sub>i</sub> ≤ n<sub>t</sub>）' : degFmt(tc / DEG));
    return html;
  },
});

/* ---------- 4.4 Huygens 作圖 ---------- */
figs['huygens'] = () => ({
  w: 620, h: 400,
  state: { thi: 45, ni: 1, nt: 1.5 },
  controls: [
    { range: 'thi', label: '入射角 θ<sub>i</sub>', min: 5, max: 80, step: 0.5, unit: '°' },
    { range: 'ni', label: 'n<sub>i</sub>', min: 1, max: 2.5, step: 0.01 },
    { range: 'nt', label: 'n<sub>t</sub>', min: 1, max: 2.5, step: 0.01 },
    { buttons: [{ label: '空氣→玻璃', set: { ni: 1, nt: 1.5 } }, { label: '玻璃→空氣', set: { ni: 1.5, nt: 1, thi: 30 } }] },
  ],
  draw(p, s) {
    const Y = 210, Ax = 170, AD = 270;
    const thi = s.thi * DEG, tht = O.snell(s.ni, s.nt, thi);
    medium(p, 0, 0, 620, Y, s.ni);
    medium(p, 0, Y, 620, 190, s.nt, 'medium-2');
    p.line(0, Y, 620, Y, 'ln');
    const k = [Math.sin(thi), Math.cos(thi)];
    const A = [Ax, Y], D = [Ax + AD, Y];
    const BD = AD * Math.sin(thi);
    const B = [D[0] - BD * k[0], D[1] - BD * k[1]];
    // 入射光線（經過 A 與 B）
    p.ray(A[0] - 150 * k[0], A[1] - 150 * k[1], A[0], A[1], 'blue', { w: 2 });
    p.ray(B[0] - 90 * k[0], B[1] - 90 * k[1], D[0], D[1], 'blue', { w: 2, at: 0.3 });
    p.line(A[0], A[1], B[0], B[1], 's-blue', { 'stroke-width': 3.5 });
    p.text((A[0] + B[0]) / 2 - 10, (A[1] + B[1]) / 2 - 12, '入射波前 AB', 'c-blue sm', 'end');
    let html = row('BD = v<sub>i</sub>Δt', fmt(BD / 100, 3)) ;
    if (isNaN(tht)) {
      p.text(Ax, Y + 60, '這個角度已超過臨界角：次波圓碰不到從 D 出發的切線 → 沒有折射波前（全反射）', 'c-red sm');
      return html + row('', '<span class="warn">全反射</span>');
    }
    const AE = BD * s.ni / s.nt;
    const E = [A[0] + AE * Math.sin(tht), A[1] + AE * Math.cos(tht)];
    // 次波圓（A 點）與中間點的次波
    for (const u of [0, 0.33, 0.66]) {
      const cx = A[0] + u * AD, r = (1 - u) * AE;
      if (r < 2) continue;
      p.arc(cx, Y, r, 0.02, Math.PI - 0.02, u === 0 ? 's-red dot' : 'ln-dim dot');
    }
    p.line(E[0], E[1], D[0], D[1], 's-red', { 'stroke-width': 3.5 });
    p.text((E[0] + D[0]) / 2 + 12, (E[1] + D[1]) / 2 + 14, '折射波前 ED', 'c-red sm');
    const kt = [Math.sin(tht), Math.cos(tht)];
    p.ray(A[0], A[1], E[0] + 90 * kt[0], E[1] + 90 * kt[1], 'red', { w: 2, at: 0.75 });
    p.ray(D[0], D[1], D[0] + 120 * kt[0], D[1] + 120 * kt[1], 'red', { w: 2 });
    p.line(A[0], A[1], E[0], E[1], 'ln-dim');
    p.line(B[0], B[1], D[0], D[1], 'ln-dim');
    p.dim(B[0], B[1], D[0], D[1], 'v_iΔt', 'ln-dim', 14);
    p.dim(A[0], A[1], E[0], E[1], 'v_tΔt', 'ln-dim', -14);
    for (const [P, n, dx, dy] of [[A, 'A', -12, -10], [B, 'B', -8, -12], [D, 'D', 8, -12], [E, 'E', -14, 8]]) {
      p.circle(P[0], P[1], 3.5, 'f-text');
      p.text(P[0] + dx, P[1] + dy, n, 'lg', 'middle');
    }
    return html + row('AE = v<sub>t</sub>Δt', fmt(AE / 100, 3)) +
      row('BD / AE', f4(BD / AE)) +
      row('sin θ<sub>i</sub> / sin θ<sub>t</sub>', f4(Math.sin(thi) / Math.sin(tht))) +
      row('n<sub>t</sub> / n<sub>i</sub>', f4(s.nt / s.ni)) +
      row('θ<sub>t</sub>', degFmt(tht / DEG));
  },
});

/* ---------- 例題 4.3：光線在玻璃塊裡的路徑 ---------- */
function traceBlock(n, th1) {
  // 玻璃塊：x 230–290，y 70–400；光從左上射到上表面 x = 240
  const box = { x0: 230, x1: 290, y0: 70, y1: 400 };
  const events = [];
  const thi = th1 * DEG;
  const tht = O.snell(1, n, thi);
  let p = [240, box.y0], d = [Math.sin(tht), Math.cos(tht)];
  events.push({ type: 'enter', at: p.slice(), thi, tht });
  const tc = O.critical(n, 1);
  const segs = [];
  for (let k = 0; k < 10; k++) {
    // 找最近的牆
    const cand = [];
    if (d[0] > 1e-9) cand.push([(box.x1 - p[0]) / d[0], 'R']);
    if (d[0] < -1e-9) cand.push([(box.x0 - p[0]) / d[0], 'L']);
    if (d[1] > 1e-9) cand.push([(box.y1 - p[1]) / d[1], 'B']);
    if (d[1] < -1e-9) cand.push([(box.y0 - p[1]) / d[1], 'T']);
    cand.sort((a, b) => a[0] - b[0]);
    const [t, wall] = cand[0];
    const q = [p[0] + d[0] * t, p[1] + d[1] * t];
    segs.push([p, q]);
    const nrm = wall === 'R' || wall === 'L' ? [wall === 'R' ? 1 : -1, 0] : [0, wall === 'B' ? 1 : -1];
    const cosi = Math.abs(d[0] * nrm[0] + d[1] * nrm[1]);
    const ang = Math.acos(clamp(cosi, 0, 1));
    if (ang > tc) {
      events.push({ type: 'tir', wall, at: q, ang });
      d = O.reflectDir(d, nrm);
      p = q;
    } else {
      const out = O.refractDir(d, nrm, n, 1);
      events.push({ type: 'exit', wall, at: q, ang, out: Math.asin(n * Math.sin(ang)), dir: out });
      break;
    }
  }
  return { box, events, segs, tc };
}
const WALL = { R: '右側面', L: '左側面', B: '底面', T: '頂面' };

figs['block'] = () => ({
  w: 520, h: 450,
  state: { n: 1.55, th: 35 },
  controls: [
    { range: 'n', label: '玻璃折射率 n', min: 1.2, max: 2.5, step: 0.01 },
    { range: 'th', label: '入射角 θ<sub>1</sub>', min: 5, max: 85, step: 0.5, unit: '°' },
  ],
  draw(p, s) {
    const T = traceBlock(s.n, s.th);
    const { box } = T;
    p.rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, 'glass');
    p.text(box.x1 + 10, box.y0 + 16, `玻璃 n = ${f2(s.n)}`, 'dim');
    p.text(20, 24, '空氣 n = 1', 'dim');
    const e0 = T.events[0], P0 = e0.at;
    const L = Math.min(150, (P0[1] - 10) / Math.cos(e0.thi)), Lr = Math.min(110, (P0[1] - 10) / Math.cos(e0.thi));
    p.ray(P0[0] - L * Math.sin(e0.thi), P0[1] - L * Math.cos(e0.thi), P0[0], P0[1], 'blue', { w: 2.5 });
    p.ray(P0[0], P0[1], P0[0] + Lr * Math.sin(e0.thi), P0[1] - Lr * Math.cos(e0.thi), 'green', { w: 1.2, opacity: 0.6 });
    p.line(P0[0], P0[1] - 60, P0[0], P0[1] + 50, 'ln-dim dash');
    p.angle(P0[0], P0[1], 36, -Math.PI / 2 - e0.thi, -Math.PI / 2, 'θ_1', 's-blue', 'c-blue sm');
    p.angle(P0[0], P0[1], 30, Math.PI / 2 - e0.tht, Math.PI / 2, 'θ_2', 's-red', 'c-red sm');
    for (const [a, b] of T.segs) p.ray(a[0], a[1], b[0], b[1], 'red', { w: 2.2 });
    let html = row('θ<sub>1</sub>（反射角）', degFmt(s.th)) + row('θ<sub>2</sub>（折射角）', degFmt(e0.tht / DEG));
    let idx = 3;
    for (const ev of T.events.slice(1)) {
      const q = ev.at;
      const vertical = ev.wall === 'R' || ev.wall === 'L';
      if (vertical) p.line(q[0] - 40, q[1], q[0] + 40, q[1], 'ln-dim dash');
      else p.line(q[0], q[1] - 40, q[0], q[1] + 40, 'ln-dim dash');
      p.circle(q[0], q[1], 3, 'f-text');
      const lbl = ev.wall === 'R' ? -1 : 1;
      if (ev.type === 'tir') {
        p.text(q[0] + (vertical ? lbl * 12 : 12), q[1] + (vertical ? -10 : 0), `θ_${idx}=θ_${idx + 1}`, 'sm c-orange', vertical && lbl < 0 ? 'end' : 'start');
        html += row(`θ<sub>${idx}</sub> = θ<sub>${idx + 1}</sub>（${WALL[ev.wall]}）`, degFmt(ev.ang / DEG) + ' <span class="ok">&gt; θ<sub>c</sub>：全反射</span>');
        idx += 2;
      } else {
        const od = ev.dir;
        p.ray(q[0], q[1], q[0] + 90 * od[0], q[1] + 90 * od[1], 'blue', { w: 2.5 });
        p.text(q[0] + 10, q[1] + 26, `θ_${idx}, θ_${idx + 1}`, 'sm c-orange');
        html += row(`θ<sub>${idx}</sub>（${WALL[ev.wall]}，玻璃內）`, degFmt(ev.ang / DEG)) + row(`θ<sub>${idx + 1}</sub>（射出到空氣）`, degFmt(ev.out / DEG));
      }
    }
    return html + row('臨界角 θ<sub>c</sub>', degFmt(T.tc / DEG));
  },
});

/* ---------- 4.5 Fermat 原理 ---------- */
figs['fermat'] = () => ({
  w: 680, h: 360,
  state: { x: 150, ni: 1, nt: 1.5 },
  controls: [
    { range: 'x', label: '界面上的交點 O（可拖曳）', min: 40, max: 340, step: 0.5, fmt: v => fmt((v - 60) / 100, 2) },
    { range: 'ni', label: '上方 n<sub>i</sub>', min: 1, max: 2.5, step: 0.01 },
    { range: 'nt', label: '下方 n<sub>t</sub>', min: 1, max: 2.5, step: 0.01 },
    { buttons: [{ label: '找光程最小的路徑', set: s => ({ x: +fermatMin(s).toFixed(1) }) }] },
  ],
  draw(p, s, api) {
    const S = [60, 50], P = [320, 320], Y = 170;
    medium(p, 20, 20, 340, Y - 20, s.ni);
    medium(p, 20, Y, 340, 330 - Y + 10, s.nt, 'medium-2');
    p.line(20, Y, 360, Y, 'ln');
    const opl = x => s.ni * Math.hypot(x - S[0], Y - S[1]) + s.nt * Math.hypot(P[0] - x, P[1] - Y);
    // 試探路徑
    for (const x of [90, 250, 330]) { p.line(S[0], S[1], x, Y, 'ln-dim dash'); p.line(x, Y, P[0], P[1], 'ln-dim dash'); }
    const xm = fermatMin(s);
    p.ray(S[0], S[1], s.x, Y, 'red', { w: 2.6 });
    p.ray(s.x, Y, P[0], P[1], 'red', { w: 2.6 });
    p.line(s.x, Y - 60, s.x, Y + 60, 'ln-dim dash');
    p.circle(S[0], S[1], 5, 'f-text'); p.text(S[0] - 12, S[1] - 6, 'S', 'lg', 'end');
    p.circle(P[0], P[1], 5, 'f-text'); p.text(P[0] + 12, P[1], 'P', 'lg');
    p.text(s.x + 6, Y - 12, 'O', 'lg');
    p.text(220, 40, `n_i = ${f2(s.ni)}`, 'mono sm'); p.text(30, Y + 18, `n_t = ${f2(s.nt)}`, 'mono sm');
    api.handle('O', s.x, Y, x => ({ x: +clamp(x, 40, 340).toFixed(1) }));
    // 右側：OPL(x)
    let lo = Infinity, hi = -Infinity;
    for (let x = 40; x <= 340; x += 3) { const v = opl(x); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const pad = (hi - lo) * 0.08;
    const G = plot(p, { x: 430, y: 30, w: 230, h: 270, xr: [40, 340], yr: [lo - pad, hi + pad], xticks: [60, 160, 260], xfmt: v => fmt((v - 60) / 100, 1), yticks: [], xlabel: '交點位置 x', ylabel: '光程 OPL（任意單位）' });
    G.curve(opl, 40, 340, 200, 's-accent');
    G.vline(xm, 's-green dash', '極小值', 'c-green sm');
    G.dot(s.x, opl(s.x), 'f-red', 5.5);
    const thi = Math.atan2(s.x - S[0], Y - S[1]), tht = Math.atan2(P[0] - s.x, P[1] - Y);
    const d = (opl(s.x) - opl(xm));
    return row('OPL', fmt(opl(s.x) / 100, 4)) +
      row('比極小值多', fmt(d / 100, 4)) +
      row('n<sub>i</sub> sin θ<sub>i</sub>', f4(s.ni * Math.sin(thi))) +
      row('n<sub>t</sub> sin θ<sub>t</sub>', f4(s.nt * Math.sin(tht))) +
      (Math.abs(s.x - xm) < 1.5 ? '<span class="ok">光程極小 ⇔ Snell 定律成立</span>' : '<span class="k">兩者不相等：這不是實際光路</span>');
  },
});
function fermatMin(s) {
  const S = [60, 50], P = [320, 320], Y = 170;
  const opl = x => s.ni * Math.hypot(x - S[0], Y - S[1]) + s.nt * Math.hypot(P[0] - x, P[1] - Y);
  let a = 40, b = 340;
  for (let i = 0; i < 80; i++) {   // 黃金分割搜尋
    const c = b - (b - a) * 0.618, d = a + (b - a) * 0.618;
    if (opl(c) < opl(d)) b = d; else a = c;
  }
  return (a + b) / 2;
}

/* ---------- 4.6 Fresnel 係數曲線 ---------- */
figs['fresnel'] = () => ({
  w: 640, h: 380,
  state: { ni: 1, nt: 1.5, thi: 30, mode: 'rt' },
  controls: [
    { toggle: 'mode', label: '顯示', options: [['rt', '振幅係數 r、t'], ['RT', '反射率 R、透射率 T']] },
    { range: 'thi', label: '標記入射角 θ<sub>i</sub>', min: 0, max: 89.9, step: 0.1, unit: '°' },
    { range: 'ni', label: 'n<sub>i</sub>', min: 1, max: 2.5, step: 0.01 },
    { range: 'nt', label: 'n<sub>t</sub>', min: 1, max: 2.5, step: 0.01 },
    { buttons: [{ label: '外部 1.0→1.5', set: { ni: 1, nt: 1.5 } }, { label: '內部 1.5→1.0', set: { ni: 1.5, nt: 1 } }, { label: '空氣→水', set: { ni: 1, nt: 1.333 } }] },
  ],
  draw(p, s) {
    const F = th => O.fresnel(s.ni, s.nt, th * DEG);
    const tc = O.critical(s.ni, s.nt) / DEG, tp = O.brewster(s.ni, s.nt) / DEG;
    const RT = s.mode === 'RT';
    let ymax = 1;
    if (!RT) { const lim = isNaN(tc) ? 0 : tc - 0.01; const f = F(lim); ymax = Math.max(1, Math.ceil(Math.max(f.ts, f.tp) * 2) / 2); }
    const ymin = RT ? 0 : -1;
    const step = ymax - ymin > 2.5 ? 1 : 0.5;
    const yt = []; for (let v = ymin; v <= ymax + 1e-9; v += step) yt.push(+v.toFixed(2));
    const P = plot(p, { x: 56, y: 22, w: 560, h: 300, xr: [0, 90], yr: [ymin, ymax], xticks: [0, 15, 30, 45, 60, 75, 90], yticks: yt, xlabel: '入射角 θ_i（度）', ylabel: RT ? '反射率 / 透射率' : '振幅係數', zero: true, yfmt: v => fmt(v, step < 1 ? 1 : 0) });
    if (!isNaN(tc)) { P.shade(tc, 90, 'medium'); p.text(P.sx((tc + 90) / 2), P.sy(ymin + (ymax - ymin) * 0.12), RT ? '全反射 R = 1' : '全反射：|r| = 1', 'sm c-accent', 'middle'); }
    const end = isNaN(tc) ? 89.95 : tc - 1e-4;
    if (RT) {
      P.curve(t => F(t).Rs, 0, end, 300, 's-red');
      P.curve(t => F(t).Rp, 0, end, 300, 's-blue');
      P.curve(t => F(t).Ts, 0, end, 300, 's-green', { 'stroke-dasharray': '6 4' });
      P.curve(t => F(t).Tp, 0, end, 300, 's-violet', { 'stroke-dasharray': '6 4' });
      P.curve(t => F(t).R, 0, end, 300, 's-text', { 'stroke-dasharray': '2 4', 'stroke-width': 1.6 });
      if (!isNaN(tc)) { P.curve(() => 1, tc, 90, 10, 's-red'); P.curve(() => 0, tc, 90, 10, 's-green', { 'stroke-dasharray': '6 4' }); }
      legend(p, 80, P.sy(0.66), [['s-red', 'R⊥'], ['s-blue', 'R∥'], ['s-green', 'T⊥', '6 4'], ['s-violet', 'T∥', '6 4'], ['s-text', 'R（自然光）', '2 4']]);
    } else {
      P.curve(t => F(t).rs, 0, end, 300, 's-red');
      P.curve(t => F(t).rp, 0, end, 300, 's-blue');
      P.curve(t => F(t).ts, 0, end, 300, 's-green');
      P.curve(t => F(t).tp, 0, end, 300, 's-violet');
      legend(p, 76, P.sy(ymin) - 62, [['s-red', 'r⊥'], ['s-blue', 'r∥'], ['s-green', 't⊥'], ['s-violet', 't∥']]);
    }
    if (tp < (isNaN(tc) ? 90 : tc)) P.vline(tp, 's-blue dash', 'θ_p = ' + fmt(tp, 1) + '°', 'c-blue sm');
    if (!isNaN(tc)) P.vline(tc, 's-accent dash', 'θ_c = ' + fmt(tc, 1) + '°', 'c-accent sm');
    P.vline(s.thi, 'ln');
    const f = F(s.thi);
    if (!f.tir) {
      if (RT) { P.dot(s.thi, f.Rs, 'f-red'); P.dot(s.thi, f.Rp, 'f-blue'); P.dot(s.thi, f.Ts, 'f-green'); P.dot(s.thi, f.Tp, 'f-violet'); }
      else { P.dot(s.thi, f.rs, 'f-red'); P.dot(s.thi, f.rp, 'f-blue'); P.dot(s.thi, f.ts, 'f-green'); P.dot(s.thi, f.tp, 'f-violet'); }
    }
    if (f.tir) return row('θ<sub>i</sub>', degFmt(s.thi)) + '<span class="warn">θ<sub>i</sub> &gt; θ<sub>c</sub>：全反射，R⊥ = R∥ = 1</span><br>' + row('δ⊥', degFmt(f.ds / DEG)) + row('δ∥', degFmt(f.dp / DEG));
    return row('θ<sub>t</sub>', degFmt(f.tht / DEG)) +
      row('r⊥ / r∥', f3(f.rs) + ' / ' + f3(f.rp)) +
      row('t⊥ / t∥', f3(f.ts) + ' / ' + f3(f.tp)) +
      row('R⊥ / R∥', f3(f.Rs) + ' / ' + f3(f.Rp)) +
      row('T⊥ / T∥', f3(f.Ts) + ' / ' + f3(f.Tp)) +
      row('R⊥+T⊥', f3(f.Rs + f.Ts)) +
      row('t⊥ − r⊥', f3(f.ts - f.rs));
  },
});

/* ---------- 4.6.3 Brewster 角：偶極輻射圖 ---------- */
figs['brewster'] = () => ({
  w: 600, h: 400,
  state: { thi: 56.3, ni: 1, nt: 1.5, pol: 'p' },
  controls: [
    { range: 'thi', label: '入射角 θ<sub>i</sub>', min: 0, max: 89, step: 0.1, unit: '°' },
    { range: 'nt', label: 'n<sub>t</sub>', min: 1.05, max: 2.5, step: 0.01 },
    { toggle: 'pol', label: '入射光偏振', options: [['p', '∥（p）'], ['s', '⊥（s）']] },
    { buttons: [{ label: '跳到 θ<sub>p</sub>', set: s => ({ thi: +(O.brewster(s.ni, s.nt) / DEG).toFixed(2) }) }] },
  ],
  draw(p, s) {
    const X = 260, Y = 190, L = 170, thi = s.thi * DEG;
    const f = O.fresnel(s.ni, s.nt, thi), tt = f.tht;
    medium(p, 0, 0, 600, Y, s.ni);
    medium(p, 0, Y, 600, 210, s.nt, 'medium-2');
    p.line(0, Y, 600, Y, 'ln');
    p.line(X, 20, X, 380, 'ln-dim dash');
    p.ray(X - L * Math.sin(thi), Y - L * Math.cos(thi), X, Y, 'blue', { w: 2.6 });
    const amp = s.pol === 'p' ? Math.abs(f.rp) : Math.abs(f.rs);
    const rx = X + L * Math.sin(thi), ry = Y - L * Math.cos(thi);
    p.ray(X, Y, rx, ry, 'green', { w: 0.4 + 6 * amp, opacity: 0.25 + 0.75 * Math.min(1, amp * 3) });
    const kt = [Math.sin(tt), Math.cos(tt)];
    const Dp = [X + 70 * kt[0], Y + 70 * kt[1]];
    p.ray(X, Y, X + 190 * kt[0], Y + 190 * kt[1], 'red', { w: 2.6, at: 0.85 });
    // 偶極（透射介質中的電子）與輻射場型 sin²
    const axis = s.pol === 'p' ? Math.atan2(-kt[0], kt[1]) : null;    // 與透射方向垂直，位於入射面內
    const g = p.sub();
    if (axis != null) {
      const pts = [];
      for (let a = 0; a <= 2 * Math.PI + 0.01; a += 0.05) {
        const r = 52 * Math.pow(Math.sin(a - axis), 2);
        pts.push([Dp[0] + r * Math.cos(a), Dp[1] + r * Math.sin(a)]);
      }
      g.path(pathFrom(pts) + 'Z', 's-orange', { fill: 'var(--f-medium-2)', 'stroke-width': 1.4 });
      const ux = Math.cos(axis) * 22, uy = Math.sin(axis) * 22;
      g.line(Dp[0] - ux, Dp[1] - uy, Dp[0] + ux, Dp[1] + uy, 's-orange', { 'stroke-width': 2.4 });
      g.head(Dp[0] + ux, Dp[1] + uy, axis, 'f-orange', 8);
      g.head(Dp[0] - ux, Dp[1] - uy, axis + Math.PI, 'f-orange', 8);
      // 往反射方向（從偶極看）的虛線
      const rd = [rx - X, ry - Y], rl = Math.hypot(...rd);
      g.line(Dp[0], Dp[1], Dp[0] + rd[0] / rl * 120, Dp[1] + rd[1] / rl * 120, 's-green dot');
    } else {
      g.circle(Dp[0], Dp[1], 52, 's-orange', { fill: 'var(--f-medium-2)', 'stroke-width': 1.4 });
      g.circle(Dp[0], Dp[1], 8, 's-orange', { 'stroke-width': 2 });
      g.circle(Dp[0], Dp[1], 2.5, 'f-orange');
    }
    p.text(Dp[0] + 60, Dp[1] + 8, s.pol === 'p' ? '振盪偶極的輻射場型 ∝ sin²' : '偶極垂直紙面：紙面內各方向都輻射', 'sm c-orange');
    // 反射線與折射線的夾角
    const between = Math.PI - thi - tt;
    p.angle(X, Y, 34, -Math.PI / 2 + thi, Math.PI / 2 - tt, fmt(between / DEG, 1) + '°', 's-text', 'sm');
    const atB = Math.abs(s.thi - O.brewster(s.ni, s.nt) / DEG) < 0.3;
    return row('θ<sub>i</sub> + θ<sub>t</sub>', degFmt((thi + tt) / DEG)) +
      row('反射線與折射線夾角', degFmt(between / DEG)) +
      row('r∥ / R∥', f3(f.rp) + ' / ' + f4(f.Rp)) +
      row('r⊥ / R⊥', f3(f.rs) + ' / ' + f4(f.Rs)) +
      row('θ<sub>p</sub> = tan⁻¹(n<sub>t</sub>/n<sub>i</sub>)', degFmt(O.brewster(s.ni, s.nt) / DEG)) +
      (atB && s.pol === 'p' ? '<span class="ok">反射方向剛好沿著偶極軸：∥ 分量不反射</span>' : '');
  },
});

/* ---------- 4.7 全反射相位移 ---------- */
figs['tir-phase'] = () => ({
  w: 640, h: 360,
  state: { ni: 1.5, nt: 1, thi: 54.6 },
  controls: [
    { range: 'ni', label: 'n<sub>i</sub>（光密）', min: 1.1, max: 2.5, step: 0.01 },
    { range: 'thi', label: '標記入射角 θ<sub>i</sub>', min: 0, max: 89.9, step: 0.1, unit: '°' },
    { buttons: [{ label: '玻璃 1.5', set: { ni: 1.5 } }, { label: 'Fresnel 菱體 1.51、54.6°', set: { ni: 1.51, thi: 54.6 } }, { label: '鑽石 2.42', set: { ni: 2.42 } }] },
  ],
  draw(p, s) {
    const nti = s.nt / s.ni, tc = Math.asin(nti) / DEG;
    const P = plot(p, { x: 56, y: 22, w: 560, h: 280, xr: [0, 90], yr: [0, 180], xticks: [0, 15, 30, 45, 60, 75, 90], yticks: [0, 45, 90, 135, 180], xlabel: '入射角 θ_i（度）', ylabel: '相位移（度）' });
    P.shade(0, tc, 'medium-2');
    p.text(P.sx(tc / 2), P.sy(160), 'θ < θ_c：部分反射', 'sm dim', 'middle');
    const ph = t => O.tirPhase(nti, t * DEG);
    P.curve(t => ph(t) ? ph(t).ds / DEG : NaN, tc + 1e-4, 90, 300, 's-red');
    P.curve(t => ph(t) ? ph(t).dp / DEG : NaN, tc + 1e-4, 90, 300, 's-blue');
    P.curve(t => ph(t) ? ph(t).d / DEG : NaN, tc + 1e-4, 90, 300, 's-text');
    P.hline(45, 'ln-dim dot', 'δ = 45°');
    P.vline(tc, 's-accent dash', 'θ_c = ' + fmt(tc, 1) + '°', 'c-accent sm');
    legend(p, 80, 60, [['s-red', 'δ⊥'], ['s-blue', 'δ∥'], ['s-text', 'δ = δ∥ − δ⊥']]);
    // 找 δ = 45° 的角度、δ 的最大值
    let best = 0, bestT = 0;
    const sols = [];
    let prev = null;
    for (let t = tc + 0.01; t < 90; t += 0.01) {
      const d = ph(t).d / DEG;
      if (d > best) { best = d; bestT = t; }
      if (prev != null && (prev - 45) * (d - 45) < 0) sols.push(t);
      prev = d;
    }
    P.vline(s.thi, 'ln');
    const r = ph(s.thi);
    if (r) { P.dot(s.thi, r.ds / DEG, 'f-red'); P.dot(s.thi, r.dp / DEG, 'f-blue'); P.dot(s.thi, r.d / DEG, 'f-text'); }
    return row('θ<sub>c</sub>', degFmt(tc)) +
      (r ? row('δ⊥ / δ∥', degFmt(r.ds / DEG) + ' / ' + degFmt(r.dp / DEG)) + row('δ = δ∥ − δ⊥', degFmt(r.d / DEG)) : '<span class="warn">θ<sub>i</sub> &lt; θ<sub>c</sub>：不是全反射</span><br>') +
      row('δ 最大值', degFmt(best) + '（θ<sub>i</sub> = ' + fmt(bestT, 1) + '°）') +
      row('δ = 45° 的角度', sols.length ? sols.map(t => fmt(t, 1) + '°').join('、') : '無（n 太小）');
  },
});

/* ---------- 4.7.1 消逝波（動畫） ---------- */
figs['evanescent'] = () => ({
  w: 660, h: 360, anim: true,
  state: { ni: 1.5, thi: 60 },
  controls: [
    { range: 'thi', label: '入射角 θ<sub>i</sub>', min: 30, max: 89, step: 0.5, unit: '°' },
    { range: 'ni', label: '光密介質 n<sub>i</sub>（上方是空氣）', min: 1.2, max: 2.5, step: 0.01 },
    { buttons: [{ label: '45°', set: { thi: 45 } }, { label: '60°', set: { thi: 60 } }, { label: '80°', set: { thi: 80 } }] },
  ],
  draw(p, s, api) {
    const Y = 210, X0 = 20, X1 = 450, lam0 = 110;   // λ0 對應的像素
    const thi = s.thi * DEG, tc = O.critical(s.ni, 1);
    const ev = O.evanescent(s.ni, 1, thi);
    const t = api.t;
    medium(p, X0, Y, X1 - X0, 140, s.ni, 'medium-2');
    p.line(X0, Y, X1, Y, 'ln');
    p.text(X0 + 6, 32, '空氣 n_t = 1', 'dim');
    p.text(X0 + 6, Y + 18, `n_i = ${f2(s.ni)}`, 'dim');
    // 光密介質：入射波前（線），沿 k_i 前進
    const lam_i = lam0 / s.ni, ki = [Math.sin(thi), -Math.cos(thi)];
    const clipId = 'cl-ev';
    const defs = el('defs', null, p.g);
    const cp = el('clipPath', { id: clipId }, defs);
    el('rect', { x: X0, y: Y, width: X1 - X0, height: 140 }, cp);
    const g = p.sub(null, { 'clip-path': `url(#${clipId})` });
    const phase0 = (t * 0.5) % 1;
    for (let m = -12; m < 12; m++) {
      const d = (m + phase0) * lam_i;     // 沿 k 的位置
      const cx = 235 + ki[0] * d, cy = Y + 70 + ki[1] * d;
      const px = -ki[1] * 400, py = ki[0] * 400;     // 波前方向（垂直於 k）
      g.line(cx - px, cy - py, cx + px, cy + py, 's-blue', { opacity: 0.5 });
    }
    // 入射與反射的方向
    p.ray(120, Y + 120, 235, Y, 'blue', { w: 2.4 });
    p.ray(235, Y, 350, Y + 120, 'green', { w: 2.4, at: 0.45 });
    let html = row('θ<sub>c</sub>', degFmt(tc / DEG));
    if (!ev) {
      p.text(235, 110, 'θ_i < θ_c：光會折射出去，不是消逝波', 'c-red', 'middle');
      return html + '<span class="warn">請把 θ<sub>i</sub> 調到 θ<sub>c</sub> 以上</span>';
    }
    // 空氣中：消逝波 E ∝ cos(k_x x − ωt) e^(−βy)
    const kx = 2 * Math.PI * s.ni * Math.sin(thi) / lam0;
    const mid = 'ev-mask';
    const mask = el('mask', { id: mid }, defs);
    const lg = el('linearGradient', { id: 'ev-grad', x1: 0, y1: 1, x2: 0, y2: 0 }, defs);
    for (let i = 0; i <= 10; i++) {
      const yy = (i / 10) * (Y - 20);
      el('stop', { offset: i / 10, 'stop-color': '#fff', 'stop-opacity': Math.exp(-ev.beta * yy / lam0) }, lg);
    }
    el('rect', { x: X0, y: 20, width: X1 - X0, height: Y - 20, fill: 'url(#ev-grad)' }, mask);
    const field = p.sub(null, { mask: `url(#${mid})` });
    const N = 90, dx = (X1 - X0) / N;
    for (let i = 0; i < N; i++) {
      const x = X0 + (i + 0.5) * dx;
      const v = Math.cos(kx * (x - 235) - 2 * Math.PI * phase0);
      field.rect(X0 + i * dx, 20, dx + 0.6, Y - 20, v >= 0 ? 'f-red' : 'f-blue', { stroke: 'none', opacity: Math.abs(v) * 0.85 });
    }
    // 穿透深度
    const yd = Y - lam0 * ev.depth;
    p.line(X0, yd, X1, yd, 'ln dash');
    p.text(X1 - 4, yd - 9, `y_δ = 1/β = ${fmt(ev.depth, 3)} λ_0`, 'sm', 'end');
    // 右側：振幅衰減曲線
    const P = plot(p, { x: 500, y: 20, w: 140, h: Y - 20, xr: [0, 1], yr: [0, (Y - 20) / lam0], xticks: [0, 0.5, 1], yticks: [0, 0.5, 1, 1.5], xlabel: 'E_t / E_t(0)', ylabel: 'y / λ_0', yfmt: v => v.toFixed(1) });
    const pts = [];
    for (let yy = 0; yy <= (Y - 20) / lam0; yy += 0.01) pts.push([P.sx(Math.exp(-ev.beta * yy)), P.sy(yy)]);
    p.path(pathFrom(pts), 's-accent', { 'stroke-width': 2.4 });
    return html + row('β', fmt(ev.beta, 3) + ' / λ<sub>0</sub>') +
      row('y<sub>δ</sub> = 1/β', fmt(ev.depth, 3) + ' λ<sub>0</sub>') +
      row('沿界面的波長', fmt(1 / (s.ni * Math.sin(thi)), 3) + ' λ<sub>0</sub>') +
      '<span class="k">場沿 x 前進、沿 y 指數衰減</span>';
  },
});

/* ---------- 4.8 金屬：自由電子模型 ---------- */
figs['metal'] = () => ({
  w: 640, h: 420,
  state: { w: 0.6, g: 0 },
  controls: [
    { range: 'w', label: '頻率 ω / ω<sub>p</sub>', min: 0.05, max: 3, step: 0.01 },
    { range: 'g', label: '碰撞阻尼 γ / ω<sub>p</sub>', min: 0, max: 0.5, step: 0.01 },
    { buttons: [{ label: '無阻尼', set: { g: 0 } }, { label: '有阻尼 0.1', set: { g: 0.1 } }] },
  ],
  draw(p, s) {
    const A = plot(p, { x: 60, y: 20, w: 560, h: 160, xr: [0, 3], yr: [0, 4], xticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], yticks: [0, 1, 2, 3, 4], ylabel: '折射率（實部 n_R、虛部 n_I）' });
    A.curve(w => O.drude(w, s.g).nR, 0.02, 3, 400, 's-blue');
    A.curve(w => O.drude(w, s.g).nI, 0.02, 3, 400, 's-red');
    A.vline(1, 'ln-dim dash', 'ω = ω_p', 'dim');
    legend(p, 520, 50, [['s-blue', 'n_R'], ['s-red', 'n_I']]);
    const B = plot(p, { x: 60, y: 230, w: 560, h: 140, xr: [0, 3], yr: [0, 1], xticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], yticks: [0, 0.5, 1], xlabel: 'ω / ω_p', ylabel: '正向反射率 R', yfmt: v => v.toFixed(1) });
    B.shade(0, 1, 'medium-2');
    p.text(B.sx(0.5), B.sy(0.5), 'ω < ω_p：高反射（金屬光澤）', 'sm', 'middle');
    p.text(B.sx(2), B.sy(0.55), 'ω > ω_p：可以穿透', 'sm', 'middle');
    B.curve(w => O.drude(w, s.g).R, 0.02, 3, 400, 's-accent');
    A.vline(s.w, 'ln'); B.vline(s.w, 'ln');
    const d = O.drude(s.w, s.g);
    A.dot(s.w, d.nR, 'f-blue'); A.dot(s.w, d.nI, 'f-red'); B.dot(s.w, d.R, 'f-accent');
    return row('n<sub>R</sub>', f3(d.nR)) + row('n<sub>I</sub>', f3(d.nI)) + row('R', (100 * d.R).toFixed(1) + '%') +
      row('強度衰減長度 1/α', d.nI > 1e-6 ? fmt(1 / (4 * Math.PI * d.nI), 3) + ' λ<sub>0</sub>' : '∞（不吸收）');
  },
});

/* ---------- 4.9 加色與減色 ---------- */
figs['color-mix'] = () => ({
  w: 600, h: 320,
  state: { mode: 'add', a: true, b: true, c: true },
  controls: [
    { toggle: 'mode', label: '混合方式', options: [['add', '加色（光）'], ['sub', '減色（濾光片、顏料）']] },
    { check: 'a', label: '第 1 道（紅 R ／ 青 C）' },
    { check: 'b', label: '第 2 道（綠 G ／ 洋紅 M）' },
    { check: 'c', label: '第 3 道（藍 B ／ 黃 Y）' },
  ],
  draw(p, s) {
    const add = s.mode === 'add';
    p.rect(0, 0, 600, 320, null, { fill: add ? '#000' : '#fff', rx: 8 });
    const cols = add ? ['#ff0000', '#00ff00', '#0000ff'] : ['#00ffff', '#ff00ff', '#ffff00'];
    const names = add ? ['R', 'G', 'B'] : ['C', 'M', 'Y'];
    const pos = [[250, 125], [350, 125], [300, 210]];
    const g = p.sub(null, { style: 'isolation:isolate' });
    [s.a, s.b, s.c].forEach((on, i) => {
      if (!on) return;
      g.circle(pos[i][0], pos[i][1], 95, null, { fill: cols[i], style: `mix-blend-mode:${add ? 'screen' : 'multiply'}` });
    });
    [s.a, s.b, s.c].forEach((on, i) => {
      if (!on) return;
      const dx = (pos[i][0] - 300) * 1.1, dy = (pos[i][1] - 153) * 1.1;
      p.text(300 + dx * 1.15, 153 + dy * 1.15, names[i], 'lg', 'middle', { style: `fill:${add ? '#fff' : '#000'}` });
    });
    const on = [s.a, s.b, s.c];
    const res = add ? on.map(Boolean) : [!s.a, !s.b, !s.c];   // 減色：C 吸收 R、M 吸收 G、Y 吸收 B
    const name = colorName(res.map(Number));
    return row('三道都開的中心', add ? '白（R+G+B）' : '黑（吸收所有顏色）') +
      row(add ? '目前的總光' : '透過全部濾光片', name) +
      (add ? '<span class="k">R+G＝黃、G+B＝青、R+B＝洋紅</span>' : '<span class="k">C 吸收紅、M 吸收綠、Y 吸收藍</span>');
  },
});
function colorName(rgb) {
  const k = rgb.join('');
  return { '100': '紅', '010': '綠', '001': '藍', '110': '黃', '011': '青', '101': '洋紅', '111': '白', '000': '黑' }[k];
}
const rgbCss = rgb => `rgb(${rgb.map(v => v * 235 + 10).join(',')})`;

/* ---------- 例題 4.7：透過濾光片看方塊 ---------- */
figs['filter-view'] = () => ({
  w: 600, h: 250,
  state: { f: '101' },
  controls: [
    { toggle: 'f', label: '濾光片（只讓這些顏色通過）', options: [['101', '洋紅'], ['011', '青'], ['110', '黃'], ['100', '紅'], ['010', '綠'], ['001', '藍']] },
  ],
  draw(p, s) {
    const faces = [['紅', [1, 0, 0]], ['藍', [0, 0, 1]], ['洋紅', [1, 0, 1]], ['青', [0, 1, 1]], ['黃', [1, 1, 0]], ['白', [1, 1, 1]]];
    const F = s.f.split('').map(Number);
    p.text(20, 40, '原本', 'dim');
    p.text(20, 150, '透過濾光片', 'dim');
    p.rect(108, 112, 480, 90, null, { fill: rgbCss(F), opacity: 0.18, rx: 8, stroke: rgbCss(F) });
    let html = '';
    faces.forEach(([nm, c], i) => {
      const x = 110 + i * 80;
      p.rect(x, 20, 64, 64, null, { fill: rgbCss(c), rx: 6, stroke: 'var(--line)' });
      p.text(x + 32, 96, nm, 'sm', 'middle');
      const out = c.map((v, j) => v & F[j]);
      p.rect(x, 125, 64, 64, null, { fill: rgbCss(out), rx: 6, stroke: 'var(--line)' });
      p.text(x + 32, 202, colorName(out), 'sm', 'middle');
      html += row(nm + ' 面', colorName(out));
    });
    p.text(110, 232, `濾光片：${colorName(F)}（通過 ${['紅', '綠', '藍'].filter((_, j) => F[j]).join('、')}）`, 'sm c-accent');
    return html;
  },
});

/* ---------- 4.10 Stokes 關係 ---------- */
figs['stokes'] = () => ({
  w: 640, h: 330,
  state: { n1: 1, n2: 1.5, th: 30 },
  controls: [
    { range: 'n1', label: '上方 n<sub>1</sub>', min: 1, max: 2.5, step: 0.01 },
    { range: 'n2', label: '下方 n<sub>2</sub>', min: 1, max: 2.5, step: 0.01 },
    { range: 'th', label: '入射角 θ<sub>1</sub>', min: 0, max: 80, step: 0.5, unit: '°' },
  ],
  draw(p, s) {
    let th1 = s.th * DEG;
    const tc = O.critical(s.n1, s.n2);
    if (!isNaN(tc) && th1 >= tc) th1 = tc - 0.01;
    const a = O.fresnel(s.n1, s.n2, th1);
    const th2 = a.tht;
    const b = O.fresnel(s.n2, s.n1, th2);
    const r = a.rs, t = a.ts, rp = b.rs, tp = b.ts;
    const panel = (x0, title) => {
      medium(p, x0, 30, 280, 120, s.n1);
      medium(p, x0, 150, 280, 120, s.n2, 'medium-2');
      p.line(x0, 150, x0 + 280, 150, 'ln');
      p.text(x0 + 6, 16, title, 'dim');
    };
    panel(20, '(a) 原本的過程');
    panel(340, '(b) 時間反演：把兩道光倒著送回去');
    const L = 105, X = 160, Y = 150;
    const s1 = Math.sin(th1), c1 = Math.cos(th1), s2 = Math.sin(th2), c2 = Math.cos(th2);
    p.ray(X - L * s1, Y - L * c1, X, Y, 'blue', { w: 2.6 });
    p.ray(X, Y, X + L * s1, Y - L * c1, 'green', { w: 2.2 });
    p.ray(X, Y, X + L * s2, Y + L * c2, 'red', { w: 2.2 });
    p.text(X - L * s1 - 4, Y - L * c1 - 10, 'E_0', 'sm c-blue', 'end');
    p.text(X + L * s1 + 4, Y - L * c1 - 10, `E_0 r = ${f3(r)}`, 'sm c-green');
    p.text(X + L * s2 + 4, Y + L * c2 + 10, `E_0 t = ${f3(t)}`, 'sm c-red');
    const X2 = 480;
    p.ray(X2 + L * s1, Y - L * c1, X2, Y, 'green', { w: 2.2 });
    p.ray(X2 + L * s2, Y + L * c2, X2, Y, 'red', { w: 2.2 });
    p.ray(X2, Y, X2 - L * s1, Y - L * c1, 'blue', { w: 2.6 });
    p.ray(X2, Y, X2 - L * s2, Y + L * c2, 'violet', { w: 1.6, dash: '4 4' });
    p.text(X2 - L * s1 - 4, Y - L * c1 - 22, 'E_0 r² + E_0 t t\'', 'sm c-blue', 'end');
    p.text(X2 - L * s1 - 4, Y - L * c1 - 6, `= ${f3(r * r + t * tp)} E_0`, 'sm c-blue', 'end');
    p.text(X2 - L * s2 - 4, Y + L * c2 + 6, 'E_0 r t + E_0 t r\'', 'sm c-violet', 'end');
    p.text(X2 - L * s2 - 4, Y + L * c2 + 22, `= ${f3(r * t + t * rp)} E_0`, 'sm c-violet', 'end');
    return row('r（1→2）', f4(r)) + row("r'（2→1）", f4(rp)) + row('t / t\'', f4(t) + ' / ' + f4(tp)) +
      row("r' + r", f4(rp + r)) + row("tt'", f4(t * tp)) + row('1 − r²', f4(1 - r * r)) +
      '<span class="k">用的是 ⊥ 分量；改成 ∥ 結果一樣成立</span>';
  },
});

/* ---------- 4.11 兩個表面的反射機率幅 ---------- */
figs['phasor'] = () => ({
  w: 640, h: 340,
  state: { d: 0.25, n: 1.5 },
  controls: [
    { range: 'd', label: '玻璃板厚度 d', min: 0, max: 1.5, step: 0.005, fmt: v => fmt(v, 3) + ' λ<sub>0</sub>' },
    { range: 'n', label: '玻璃折射率 n', min: 1.2, max: 2.2, step: 0.01 },
  ],
  draw(p, s) {
    const r1 = (1 - s.n) / (1 + s.n);           // 空氣→玻璃，前表面
    const r2 = (s.n - 1) / (1 + s.n);           // 玻璃→空氣，後表面（內部反射）
    const tt = 1 - r1 * r1;
    const A2 = d => tt * r2;                    // 後表面振幅（不含相位）
    const phi = d => 4 * Math.PI * s.n * d;      // 多走 2d 的相位
    const prob = d => { const re = r1 + A2(d) * Math.cos(phi(d)), im = A2(d) * Math.sin(phi(d)); return re * re + im * im; };
    // 左：相量圖
    const cx = 150, cy = 150, sc = 280;
    p.text(20, 20, '機率幅（相量）相加', 'dim');
    p.circle(cx, cy, 3, 'f-text');
    const a1 = [r1 * sc, 0];
    const ph = phi(s.d);
    const a2 = [A2(s.d) * Math.cos(ph) * sc, -A2(s.d) * Math.sin(ph) * sc];
    const tip1 = [cx + a1[0], cy + a1[1]], tip2 = [tip1[0] + a2[0], tip1[1] + a2[1]];
    p.circle(tip1[0], tip1[1], Math.abs(A2(s.d)) * sc, 'ln-dim dot');
    const arrow = (x1, y1, x2, y2, c, w = 3) => { p.line(x1, y1, x2, y2, 's-' + c, { 'stroke-width': w }); const an = Math.atan2(y2 - y1, x2 - x1); if (Math.hypot(x2 - x1, y2 - y1) > 6) p.head(x2, y2, an, 'f-' + c, 10); };
    arrow(cx, cy, tip1[0], tip1[1], 'blue');
    arrow(tip1[0], tip1[1], tip2[0], tip2[1], 'red');
    arrow(cx, cy, tip2[0], tip2[1], 'text', 2);
    p.text(cx + a1[0] / 2, cy + 16, '前表面', 'sm c-blue', 'middle');
    p.text(tip2[0] + 8, tip2[1] - 8, '後表面', 'sm c-red');
    // 右：P(d)
    const P = plot(p, { x: 340, y: 30, w: 280, h: 240, xr: [0, 1.5], yr: [0, 0.2], xticks: [0, 0.5, 1, 1.5], yticks: [0, 0.04, 0.08, 0.12, 0.16, 0.2], xlabel: '厚度 d / λ_0', ylabel: '反射機率 P', yfmt: v => (v * 100).toFixed(0) + '%' });
    P.hline(r1 * r1, 'ln-dim dot', '單一表面 ' + (100 * r1 * r1).toFixed(1) + '%');
    P.curve(prob, 0, 1.5, 400, 's-accent');
    P.dot(s.d, prob(s.d), 'f-red', 5);
    return row('前表面 r', f3(r1)) + row("後表面 tt'r'", f3(A2(s.d))) +
      row('相位差（不含正負號）', fmt((ph / DEG) % 360, 1) + '°') +
      row('P = |A₁ + A₂|²', (100 * prob(s.d)).toFixed(2) + '%') +
      '<span class="k">忽略在玻璃內多次來回的反射</span>';
  },
});

/* ======================================================
   例題計算器
   ====================================================== */
const calcs = {};
const rad = d => d * DEG;

calcs.ex41 = v => {
  const s = (v.nt / v.ni) * Math.sin(rad(v.tht));
  if (!(s <= 1)) return { html: '<span class="warn">sin θ<sub>i</sub> &gt; 1：不可能有這種情況</span>' };
  const thi = Math.asin(s) / DEG;
  return {
    html: row('sin θ<sub>i</sub> = (n<sub>t</sub>/n<sub>i</sub>) sin θ<sub>t</sub>', `(${v.nt}/${v.ni}) × sin ${v.tht}° = ${f4(s)}`) +
      row('θ<sub>i</sub>', `<span class="res">${fmt(thi, 1)}°</span>`),
    state: { ni: v.ni, nt: v.nt, thi: +thi.toFixed(2) },
  };
};
calcs.ex42 = v => {
  const nti = v.nt / v.ni;
  const s = Math.sin(rad(v.thi)) / nti;
  const html = row('(a) n<sub>ti</sub> = n<sub>t</sub>/n<sub>i</sub>', `${v.nt}/${v.ni} = <span class="res">${f3(nti)}</span>`) +
    row('(b) sin θ<sub>t</sub> = sin θ<sub>i</sub> / n<sub>ti</sub>', f4(s)) +
    row('θ<sub>t</sub>', s > 1 ? '<span class="warn">全反射</span>' : `<span class="res">${fmt(Math.asin(s) / DEG, 1)}°</span>`);
  return { html, state: { ni: v.ni, nt: v.nt, thi: v.thi } };
};
calcs.ex43 = v => {
  const T = traceBlock(v.n, v.th);
  const t2 = T.events[0].tht / DEG;
  let html = row('θ<sub>1</sub>（反射定律）', fmt(v.th, 1) + '°') +
    row('sin θ<sub>2</sub> = sin θ<sub>1</sub>/n', f4(Math.sin(rad(v.th)) / v.n)) +
    row('θ<sub>2</sub>', fmt(t2, 1) + '°') +
    row('側面入射角 θ<sub>3</sub> = 90° − θ<sub>2</sub>', fmt(90 - t2, 1) + '°') +
    row('臨界角 θ<sub>c</sub> = sin⁻¹(1/n)', fmt(T.tc / DEG, 1) + '°') +
    (90 - t2 > T.tc / DEG ? '<span class="ok">θ<sub>3</sub> &gt; θ<sub>c</sub>：側面全反射，θ<sub>3</sub> = θ<sub>4</sub> = θ<sub>5</sub> = θ<sub>6</sub></span><br>' : '<span class="warn">θ<sub>3</sub> &lt; θ<sub>c</sub>：光會從側面跑出去</span><br>');
  const last = T.events[T.events.length - 1];
  if (last.type === 'exit') html += row('最後射出角', `<span class="res">${fmt(last.out / DEG, 1)}°</span>（與入射角相同）`);
  return { html, state: { n: v.n, th: v.th } };
};
calcs.ex44 = v => {
  const f = O.fresnel(1, v.nt, rad(v.thi));
  const tt = f.tht / DEG;
  return {
    html: row('sin θ<sub>t</sub> = sin θ<sub>i</sub>/n<sub>t</sub>', f4(Math.sin(rad(v.thi)) / v.nt)) +
      row('θ<sub>t</sub>', fmt(tt, 2) + '°') +
      row('r⊥ = −sin(θ<sub>i</sub>−θ<sub>t</sub>)/sin(θ<sub>i</sub>+θ<sub>t</sub>)', `−sin ${fmt(v.thi - tt, 2)}° / sin ${fmt(v.thi + tt, 2)}° = ${f4(f.rs)}`) +
      row('E<sub>0r</sub> = r⊥ E<sub>0i</sub>', `<span class="res">${fmt(f.rs * v.E, 3)} V/m</span>`),
    state: { ni: 1, nt: v.nt, thi: v.thi, mode: 'rt' },
  };
};
calcs.ex45 = v => {
  const Ts = 2 * v.T - 1;
  if (Ts < 0 || Ts > 1) return '<span class="warn">T 必須介於 0.5 與 1 之間（因為 T∥ = 1）</span>';
  const Rs = 1 - Ts, R = Rs / 2;
  return row('T = ½(T∥ + T⊥)，T∥ = 1', `T⊥ = 2T − 1 = ${f3(Ts)}`) +
    row('R⊥ = 1 − T⊥', f3(Rs)) +
    row('(a) R = ½(R∥ + R⊥) = ½R⊥', `<span class="res">${fmt(100 * R, 1)}%</span>`) +
    row('(b) ⊥ 分量入射功率', fmt(v.P / 2, 0) + ' W') +
    row('⊥ 分量透射功率 = T⊥ × P/2', `<span class="res">${fmt(Ts * v.P / 2, 0)} W</span>`);
};
calcs.ex46 = v => {
  const tp = O.brewster(1, v.n), f = O.fresnel(1, v.n, tp);
  return {
    html: row('θ<sub>p</sub> = tan⁻¹ n', fmt(tp / DEG, 2) + '°') +
      row('θ<sub>t</sub> = 90° − θ<sub>p</sub>', fmt(90 - tp / DEG, 2) + '°') +
      row('R∥ = r∥²', `<span class="res">${fmt(Math.abs(f.Rp) < 1e-12 ? 0 : f.Rp, 3)}</span>`) +
      row('t∥', f4(f.tp)) +
      row('T∥ = (n cos θ<sub>t</sub> / cos θ<sub>i</sub>) t∥²', `<span class="res">${f4(f.Tp)}</span>`) +
      row('r∥ + t∥', f4(f.rp + f.tp) + '（≠ 1）'),
    state: { ni: 1, nt: v.n, thi: +(tp / DEG).toFixed(2), pol: 'p' },
  };
};

boot({ figs, calcs });
