/* 講義課程：互動圖的共用畫圖工具
   - Pen：在 SVG 群組裡畫線、箭頭、角度弧、文字（支援 θ_i、n_{ti}、x^2 這種上下標寫法）
   - plot：畫座標軸並回傳座標轉換
   - makeFig：依 spec 建立「圖＋控制面板」，處理滑桿、按鈕、拖曳把手、動畫、深淺色
   顏色全部用 CSS class（見 css/course.css），切換深淺色時不用重畫 */

export const NS = 'http://www.w3.org/2000/svg';
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function fmt(v, d = 3) {
  if (v == null || !isFinite(v)) return '—';
  if (Math.abs(v) < 1e-6) v = 0;
  let s = Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(2) : v.toFixed(d);
  if (+s === 0) s = s.replace(/^-/, '');
  return s.replace(/^-/, '−');
}
export const deg = (rad, d = 1) => fmt(rad / DEG, d) + '°';

export function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'cls') e.setAttribute('class', v);
      else e.setAttribute(k, typeof v === 'number' ? +v.toFixed(2) : v);
    }
  }
  if (parent) parent.appendChild(e);
  return e;
}

/* "θ_i"、"n_{ti}"、"x^2"、"E_{0r}" → tspan 上下標 */
function richText(t, s) {
  const re = /([_^])(\{([^}]*)\}|(.))/g;
  let last = 0, m, shift = 0;
  const add = (txt, kind) => {
    if (!txt) return;
    const sp = document.createElementNS(NS, 'tspan');
    sp.textContent = txt;
    const want = kind === '_' ? 1 : kind === '^' ? -1 : 0;
    const dy = (want - shift) * 0.35;
    if (dy) sp.setAttribute('dy', dy + 'em');
    if (kind) sp.setAttribute('font-size', '72%');
    shift = want;
    t.appendChild(sp);
  };
  while ((m = re.exec(s))) {
    add(s.slice(last, m.index), null);
    add(m[3] != null ? m[3] : m[4], m[1]);
    last = re.lastIndex;
  }
  add(s.slice(last), null);
}

export class Pen {
  constructor(g) { this.g = g; }
  sub(cls, extra) { return new Pen(el('g', Object.assign({ cls }, extra), this.g)); }
  line(x1, y1, x2, y2, cls = 'ln', extra) { return el('line', Object.assign({ x1, y1, x2, y2, cls }, extra), this.g); }
  path(d, cls = 'ln', extra) { return el('path', Object.assign({ d, cls }, extra), this.g); }
  poly(pts, cls = 'ln', closed = true, extra) {
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('') + (closed ? 'Z' : '');
    return this.path(d, cls, extra);
  }
  circle(cx, cy, r, cls = 'ln', extra) { return el('circle', Object.assign({ cx, cy, r, cls }, extra), this.g); }
  rect(x, y, width, height, cls = 'ln', extra) { return el('rect', Object.assign({ x, y, width, height, cls }, extra), this.g); }
  text(x, y, s, cls, anchor = 'start', extra) {
    const t = el('text', Object.assign({ x, y, cls, 'text-anchor': anchor, 'dominant-baseline': 'middle' }, extra), this.g);
    richText(t, String(s));
    return t;
  }
  /* 箭頭頭部：在 (x,y)，朝 ang 方向（SVG 座標，弧度） */
  head(x, y, ang, cls = 'f-text', size = 9) {
    const a1 = ang + Math.PI - 0.42, a2 = ang + Math.PI + 0.42;
    return this.poly([[x, y], [x + size * Math.cos(a1), y + size * Math.sin(a1)], [x + size * Math.cos(a2), y + size * Math.sin(a2)]], cls);
  }
  /* 光線：線段＋箭頭（預設在中間），color 用 'blue' | 'red' ... */
  ray(x1, y1, x2, y2, color = 'blue', o = {}) {
    const w = o.w == null ? 2.2 : o.w;
    const g = this.sub(null, o.opacity != null ? { opacity: o.opacity } : null);
    g.line(x1, y1, x2, y2, 's-' + color, { 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-dasharray': o.dash || null });
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const at = o.head === 'end' ? 1 : o.head === 'none' ? -1 : (o.at == null ? 0.55 : o.at);
    if (at >= 0) {
      const hx = lerp(x1, x2, at) + Math.cos(ang) * 4, hy = lerp(y1, y2, at) + Math.sin(ang) * 4;
      g.head(hx, hy, ang, 'f-' + color, Math.max(8, w * 3.6));
    }
    return g;
  }
  /* 角度弧：圓心 (cx,cy)，由角 a0 到 a1（SVG 座標，弧度） */
  arc(cx, cy, r, a0, a1, cls = 'ln-dim') {
    if (!isFinite(a0) || !isFinite(a1)) return null;
    let da = a1 - a0;
    const large = Math.abs(da) > Math.PI ? 1 : 0;
    const sweep = da > 0 ? 1 : 0;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    return this.path(`M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`, cls);
  }
  /* 弧＋標籤（標籤放在角平分線上） */
  angle(cx, cy, r, a0, a1, label, cls = 'ln-dim', tcls = 'sm') {
    if (Math.abs(a1 - a0) < 0.004) return;
    this.arc(cx, cy, r, a0, a1, cls);
    if (label) {
      const am = (a0 + a1) / 2, rr = r + 14;
      this.text(cx + rr * Math.cos(am), cy + rr * Math.sin(am), label, tcls, 'middle');
    }
  }
  /* 雙箭頭尺寸線 */
  dim(x1, y1, x2, y2, label, cls = 'ln-dim', off = 0) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const nx = -Math.sin(ang) * off, ny = Math.cos(ang) * off;
    this.line(x1 + nx, y1 + ny, x2 + nx, y2 + ny, cls);
    this.head(x2 + nx, y2 + ny, ang, 'f-text', 6);
    this.head(x1 + nx, y1 + ny, ang + Math.PI, 'f-text', 6);
    if (label) this.text((x1 + x2) / 2 + nx * 2.2, (y1 + y2) / 2 + ny * 2.2, label, 'sm', 'middle');
  }
}

/* 把資料座標畫成路徑；遇到 NaN 斷開 */
export function pathFrom(points) {
  let d = '', pen = false;
  for (const p of points) {
    if (!p || !isFinite(p[0]) || !isFinite(p[1])) { pen = false; continue; }
    d += (pen ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2);
    pen = true;
  }
  return d;
}

/* 座標軸。box = {x, y, w, h}（SVG 座標），xr/yr = 資料範圍 */
export function plot(pen, o) {
  const { x, y, w, h } = o;
  const [xa, xb] = o.xr, [ya, yb] = o.yr;
  const sx = v => x + (v - xa) / (xb - xa) * w;
  const sy = v => y + h - (v - ya) / (yb - ya) * h;
  const g = pen.sub('plot');
  const xt = o.xticks || [], yt = o.yticks || [];
  const xf = o.xfmt || (v => String(v)), yf = o.yfmt || (v => String(v));
  for (const t of xt) {
    g.line(sx(t), y, sx(t), y + h, 'grid');
    g.text(sx(t), y + h + 13, xf(t), 'dim mono', 'middle');
  }
  for (const t of yt) {
    g.line(x, sy(t), x + w, sy(t), 'grid');
    g.text(x - 6, sy(t), yf(t), 'dim mono', 'end');
  }
  g.rect(x, y, w, h, 'ln-dim');
  if (o.zero && ya < 0 && yb > 0) g.line(x, sy(0), x + w, sy(0), 'ln-dim');
  if (o.xlabel) g.text(x + w / 2, y + h + 30, o.xlabel, 'dim', 'middle');
  if (o.ylabel) g.text(x - 6, y - 12, o.ylabel, 'dim', 'start');
  const clipY = v => clamp(v, y - 2, y + h + 2);
  return {
    sx, sy, g,
    curve(fn, a = xa, b = xb, n = 240, cls = 's-accent', extra) {
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const v = a + (b - a) * i / n, f = fn(v);
        pts.push(isFinite(f) && f >= ya - (yb - ya) * 2 && f <= yb + (yb - ya) * 2 ? [sx(v), clipY(sy(f))] : null);
      }
      return pen.path(pathFrom(pts), cls, Object.assign({ 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, extra));
    },
    vline(v, cls = 'ln-dim dash', label, tcls = 'dim') {
      pen.line(sx(v), y, sx(v), y + h, cls);
      if (label) pen.text(sx(v) + 4, y + 10, label, tcls, 'start');
    },
    hline(v, cls = 'ln-dim dash', label, tcls = 'dim') {
      pen.line(x, sy(v), x + w, sy(v), cls);
      if (label) pen.text(x + w - 4, sy(v) - 9, label, tcls, 'end');
    },
    dot(v, f, cls = 'f-accent', r = 4.5) { if (isFinite(f)) pen.circle(sx(v), clipY(sy(f)), r, cls); },
    shade(a, b, cls = 'medium') { pen.rect(sx(a), y, sx(b) - sx(a), h, cls, { stroke: 'none' }); },
  };
}

/* 圖例 */
export function legend(pen, x, y, items, gap = 16) {
  items.forEach((it, i) => {
    const yy = y + i * gap;
    pen.line(x, yy, x + 18, yy, it[0], { 'stroke-width': 2.4, 'stroke-dasharray': it[2] || null });
    pen.text(x + 24, yy, it[1], 'sm', 'start');
  });
}

/* 波長（nm）→ 大致的顯示顏色 */
export function waveColor(nm, alpha = 1) {
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else { r = 1; }
  let f = 1;
  if (nm < 420) f = 0.3 + 0.7 * (nm - 380) / 40;
  else if (nm > 700) f = 0.3 + 0.7 * (780 - nm) / 80;
  const c = v => Math.round(255 * Math.pow(clamp(v * f, 0, 1), 0.8));
  return `rgba(${c(r)},${c(g)},${c(b)},${alpha})`;
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* =========================================================
   makeFig(root, spec)
   spec = {
     w, h,                    SVG viewBox 大小
     state: {...},            初始狀態
     controls: [...],         { range:'key', label, min, max, step, unit, fmt }
                              { buttons:[{ label, set:{...} | fn(state) }] }
                              { toggle:'key', label, options:[[value,label],...] }
                              { check:'key', label }
                              { note:'html' }
     draw(pen, s, api),       每次狀態改變重畫整張圖；回傳的字串放進讀數區
     anim: true,              需要動畫（api.t 為秒）
   }
   ========================================================= */
export function makeFig(root, spec) {
  const state = Object.assign({}, spec.state);
  if (root.dataset.state) {
    try { Object.assign(state, JSON.parse(root.dataset.state)); } catch (e) { /* 忽略 */ }
  }
  const compact = root.hasAttribute('data-compact');
  const stage = document.createElement('div');
  stage.className = 'fig-stage';
  const svg = el('svg', { viewBox: `0 0 ${spec.w} ${spec.h}`, role: 'img', 'aria-label': root.querySelector('.fig-head b')?.textContent || '互動圖' });
  stage.appendChild(svg);
  const panel = document.createElement('form');
  panel.className = 'fig-panel';
  panel.addEventListener('submit', e => e.preventDefault());
  const out = document.createElement('div');
  out.className = 'fig-out';
  out.setAttribute('aria-live', 'polite');

  const cap = root.querySelector('.fig-cap');
  root.insertBefore(stage, cap);
  root.insertBefore(panel, cap);
  if (compact) root.classList.add('fig-wide');

  const ctrls = {};   // key → { input, output, spec }
  const api = {
    state, svg, root, t: 0, w: spec.w, h: spec.h,
    set(partial, redraw = true) {
      Object.assign(state, partial);
      for (const k in partial) syncCtrl(k);
      if (redraw) api.redraw();
    },
    setRange(key, min, max) {
      const c = ctrls[key];
      if (!c) return;
      c.input.min = min; c.input.max = max;
      if (state[key] < min) state[key] = min;
      if (state[key] > max) state[key] = max;
      syncCtrl(key);
    },
    redraw,
    handles: {},
    handle(key, x, y, onMove, r = 9) {
      const p = new Pen(svg.lastChild);
      p.circle(x, y, r * 1.9 * api.ts, 'handle-ring');
      p.circle(x, y, r * api.ts, 'handle');
      api.handles[key] = { x, y, onMove };
    },
    ts: 1,
  };
  root._fig = api;

  function syncCtrl(k) {
    const c = ctrls[k];
    if (!c) return;
    if (c.kind === 'range') {
      c.input.value = state[k];
      c.output.innerHTML = c.spec.fmt ? c.spec.fmt(state[k], state) : fmt(+state[k], decimals(c.spec.step)) + (c.spec.unit || '');
    } else if (c.kind === 'toggle') {
      c.btns.forEach(b => b.setAttribute('aria-pressed', String(String(b.dataset.v) === String(state[k]))));
    } else if (c.kind === 'check') {
      c.input.checked = !!state[k];
    }
  }
  const decimals = step => { const s = String(step || 1); return s.includes('.') ? s.split('.')[1].length : 0; };

  if (!compact) {
    for (const c of spec.controls || []) {
      if (c.range) {
        const wrap = document.createElement('label');
        wrap.className = 'fig-ctrl';
        const head = document.createElement('span');
        const lab = document.createElement('span');
        lab.innerHTML = c.label;
        const o = document.createElement('output');
        head.append(lab, o);
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = c.min; inp.max = c.max; inp.step = c.step || 'any';
        inp.addEventListener('input', () => { state[c.range] = +inp.value; syncCtrl(c.range); redraw(); });
        wrap.append(head, inp);
        panel.appendChild(wrap);
        ctrls[c.range] = { kind: 'range', input: inp, output: o, spec: c };
      } else if (c.buttons) {
        const wrap = document.createElement('div');
        wrap.className = 'fig-ctrl';
        if (c.label) { const l = document.createElement('span'); l.innerHTML = c.label; wrap.appendChild(l); }
        const row = document.createElement('div');
        row.className = 'fig-btns';
        for (const b of c.buttons) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.innerHTML = b.label;
          btn.addEventListener('click', () => api.set(typeof b.set === 'function' ? b.set(state) : b.set));
          row.appendChild(btn);
        }
        wrap.appendChild(row);
        panel.appendChild(wrap);
      } else if (c.toggle) {
        const wrap = document.createElement('div');
        wrap.className = 'fig-ctrl';
        if (c.label) { const l = document.createElement('span'); l.innerHTML = c.label; wrap.appendChild(l); }
        const row = document.createElement('div');
        row.className = 'fig-btns';
        row.setAttribute('role', 'group');
        const btns = c.options.map(([v, label]) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.v = v;
          btn.innerHTML = label;
          btn.addEventListener('click', () => api.set({ [c.toggle]: v }));
          row.appendChild(btn);
          return btn;
        });
        wrap.appendChild(row);
        panel.appendChild(wrap);
        ctrls[c.toggle] = { kind: 'toggle', btns, spec: c };
      } else if (c.check) {
        const lab = document.createElement('label');
        lab.className = 'fig-check';
        const inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.addEventListener('change', () => { state[c.check] = inp.checked; redraw(); });
        const sp = document.createElement('span');
        sp.innerHTML = c.label;
        lab.append(inp, sp);
        panel.appendChild(lab);
        ctrls[c.check] = { kind: 'check', input: inp, spec: c };
      } else if (c.note) {
        const p = document.createElement('p');
        p.className = 'lab-note';
        p.innerHTML = c.note;
        panel.appendChild(p);
      }
    }
  }
  panel.appendChild(out);
  for (const k in ctrls) syncCtrl(k);

  /* ---------- 重畫 ---------- */
  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; drawNow(); });
  }
  function drawNow() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const g = el('g', null, svg);
    api.handles = {};
    const html = spec.draw(new Pen(g), state, api);
    if (html != null) out.innerHTML = html;
  }

  /* 文字依實際寬度放大，手機上才看得清楚 */
  const ro = new ResizeObserver(() => {
    const cw = svg.clientWidth || spec.w;
    const ts = clamp(spec.w / cw * 0.78, 1, 1.9);
    if (Math.abs(ts - api.ts) > 0.02) {
      api.ts = ts;
      svg.style.setProperty('--ts', ts.toFixed(3));
      drawNow();
    }
  });
  ro.observe(svg);

  /* ---------- 拖曳 ---------- */
  let active = null;
  function svgPoint(e) {
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  svg.addEventListener('pointerdown', e => {
    const p = svgPoint(e);
    let best = null, bd = 28 * api.ts;
    for (const k in api.handles) {
      const h = api.handles[k];
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < bd) { bd = d; best = k; }
    }
    if (!best) return;
    active = best;
    svg.setPointerCapture(e.pointerId);
    svg.classList.add('dragging');
    e.preventDefault();
  });
  svg.addEventListener('pointermove', e => {
    if (!active) return;
    const h = api.handles[active];
    if (!h) return;
    const p = svgPoint(e);
    const r = h.onMove(p.x, p.y);
    if (r) api.set(r);
    else redraw();
  });
  const end = () => { active = null; svg.classList.remove('dragging'); };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  /* ---------- 動畫 ---------- */
  if (spec.anim) {
    let visible = false, raf = 0, t0 = performance.now();
    const loop = now => {
      api.t = (now - t0) / 1000;
      drawNow();
      raf = visible && !reduceMotion.matches ? requestAnimationFrame(loop) : 0;
    };
    new IntersectionObserver(es => {
      visible = es[0].isIntersecting;
      if (visible && !raf && !reduceMotion.matches) raf = requestAnimationFrame(loop);
    }).observe(stage);
  }

  drawNow();
  return api;
}
