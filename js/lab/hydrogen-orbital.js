// 氫原子軌域等值面（移植自 vpython/orbital.py）
import { createViewer } from './viewer.js';
import { sampleGrid, marchingTetrahedra, gradientDir } from './isosurface.js';
import { makePsi, isoAndExtent, orbitalName } from './orbital-math.js';
import { createRadialPlot } from './radial-plot.js';

const RED = 0xd91414, BLUE = 0x1f4fe0;   // ψ = +c、ψ = −c
const N = matchMedia('(max-width: 720px)').matches ? 60 : 80;   // 每軸取樣點數

const $ = (id) => document.getElementById(id);
const selN = $('qn-n'), selL = $('qn-l'), selM = $('qn-m');
const iso = $('iso'), isoOut = $('iso-out'), nameOut = $('orbital-name'), status = $('status');

const viewer = createViewer($('view'));
const radialPlot = createRadialPlot();
let firstDraw = true;

function fillSelect(sel, values, keep) {
  const cur = keep ?? +sel.value;
  sel.replaceChildren(...values.map((v) => new Option(String(v).replace('-', '−'), v)));
  sel.value = values.includes(cur) ? cur : (values.includes(0) ? 0 : values[0]);
}

/** n 決定 l 的範圍（0 ≤ l < n），l 決定 m 的範圍（−l ≤ m ≤ l）。 */
function syncChoices(state) {
  fillSelect(selL, Array.from({ length: state.n }, (_, i) => i), state.l);
  const l = +selL.value;
  fillSelect(selM, Array.from({ length: 2 * l + 1 }, (_, i) => i - l), state.m);
}

function draw() {
  const n = +selN.value, l = +selL.value, m = +selM.value, frac = +iso.value;
  const name = orbitalName(n, l, m);
  const sub = document.createElement('span');   // 「5d」+ 下標「z²」
  sub.textContent = name.slice(2);
  nameOut.replaceChildren(name.slice(0, 2), sub);
  status.textContent = `計算 ${name} 中…`;
  radialPlot.set(n, l);   // 下方的 R_nl(r) 只跟 n、l 有關

  // 讓「計算中」先畫出來再開始算
  requestAnimationFrame(() => setTimeout(() => {
    const t0 = performance.now();
    const psi = makePsi(n, l, m);
    const { c, extent } = isoAndExtent(n, l, m, frac);
    const h = 1e-3 * extent;
    viewer.clear();
    let total = 0;
    for (const [sign, color] of [[1, RED], [-1, BLUE]]) {
      const grid = sampleGrid((x, y, z) => sign * psi(x, y, z) - c, N, -extent, extent);
      // 法向量朝外：指向 |ψ| 減小的方向
      const surf = marchingTetrahedra(grid, (x, y, z) => gradientDir(psi, x, y, z, h, -sign));
      if (!surf.index.length) continue;
      viewer.addSurface(surf, { color });
      total += surf.index.length / 3;
    }
    viewer.frame(viewer.contentRadius() || extent, !firstDraw);
    firstDraw = false;
    status.textContent = `${name}　等值 = ${frac.toFixed(3)}·max|ψ|　${total.toLocaleString()} 個三角形，${Math.round(performance.now() - t0)} ms`;
    const url = new URL(location.href);
    url.searchParams.set('o', `${n}${l}${m}`);
    history.replaceState(null, '', url);
  }, 0));
}

selN.addEventListener('change', () => { syncChoices({ n: +selN.value, l: +selL.value, m: +selM.value }); draw(); });
selL.addEventListener('change', () => { syncChoices({ n: +selN.value, l: +selL.value, m: +selM.value }); draw(); });
selM.addEventListener('change', draw);
iso.addEventListener('input', () => { isoOut.textContent = (+iso.value).toFixed(3); });
iso.addEventListener('change', draw);

document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
  const [n, l, m] = b.dataset.preset.split(',').map(Number);
  selN.value = n;
  syncChoices({ n, l, m });
  draw();
}));

// 網址 ?o=520 可以直接開某個軌域
const init = { n: 5, l: 2, m: 0 };
const o = new URL(location.href).searchParams.get('o');
const mt = o && /^([1-7])([0-6])(-?[0-6])$/.exec(o);
if (mt && +mt[2] < +mt[1] && Math.abs(+mt[3]) <= +mt[2]) Object.assign(init, { n: +mt[1], l: +mt[2], m: +mt[3] });

fillSelect(selN, [1, 2, 3, 4, 5, 6, 7], init.n);
syncChoices(init);
isoOut.textContent = (+iso.value).toFixed(3);
draw();
