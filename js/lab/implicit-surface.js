// 隱函數曲面 F(x, y, z) = 0（移植自 vpython/implicit_surface.py）
import { createViewer } from './viewer.js';
import { sampleGrid, marchingTetrahedra, gradientDir } from './isosurface.js';

const L = 3;   // 繪圖範圍 [-L, L]³（曲面沿 z 軸延伸到無窮遠，故需截斷）
const N = matchMedia('(max-width: 720px)').matches ? 56 : 70;

function makeF(a, b) {
  return (x, y, z) => {
    const r2 = x * x + y * y;
    const P = (a - b) * (x ** 3 + x * y * y + x - x * z * z - 2 * y * z) - 2 * (a + b) * r2;
    const Q = 2 * a * b - (a + b) * (r2 + z * z + 1) - 2 * (a - b) * (y * z - x);
    return P * P - Q * Q * r2;
  };
}

/** 依 z 高度上色（藍 → 青 → 黃 → 紅）。 */
const STOPS = [[0.20, 0.30, 0.90], [0.10, 0.80, 0.90], [0.95, 0.85, 0.20], [0.90, 0.25, 0.20]];
function heightColors(positions) {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const t = Math.min(1, Math.max(0, (positions[i + 2] + L) / (2 * L)));
    const s = t * (STOPS.length - 1);
    const k = Math.min(Math.floor(s), STOPS.length - 2), w = s - k;
    for (let c = 0; c < 3; c++) out[i + c] = STOPS[k][c] * (1 - w) + STOPS[k + 1][c] * w;
  }
  return out;
}

const $ = (id) => document.getElementById(id);
const ra = $('par-a'), rb = $('par-b'), op = $('opacity'), status = $('status');
const outA = $('a-out'), outB = $('b-out'), outOp = $('op-out');

const viewer = createViewer($('view'), { forward: [-1, -0.8, -0.6] });
viewer.addAxes(L * 1.15);
viewer.frame(L * 1.25);
let mesh = null;

function draw() {
  const a = +ra.value, b = +rb.value;
  status.textContent = `計算中… a = ${a.toFixed(2)}, b = ${b.toFixed(2)}`;
  requestAnimationFrame(() => setTimeout(() => {
    const t0 = performance.now();
    const F = makeF(a, b);
    const surf = marchingTetrahedra(sampleGrid(F, N, -L, L), (x, y, z) => gradientDir(F, x, y, z, 1e-4));
    viewer.clear();
    mesh = null;
    if (!surf.index.length) {
      status.textContent = `a = ${a.toFixed(2)}, b = ${b.toFixed(2)}：範圍內沒有曲面`;
      return;
    }
    mesh = viewer.addSurface(surf, { colors: heightColors(surf.positions), opacity: +op.value });
    status.textContent = `a = ${a.toFixed(2)}, b = ${b.toFixed(2)}　${(surf.positions.length / 3).toLocaleString()} 個頂點、${(surf.index.length / 3).toLocaleString()} 個三角形，${Math.round(performance.now() - t0)} ms`;
  }, 0));
}

function setOpacity() {
  const v = +op.value;
  outOp.textContent = v.toFixed(2);
  if (!mesh) return;
  mesh.material.opacity = v;
  mesh.material.transparent = v < 1;
  mesh.material.depthWrite = v >= 1;
  mesh.material.needsUpdate = true;
}

ra.addEventListener('input', () => { outA.textContent = (+ra.value).toFixed(1); });
rb.addEventListener('input', () => { outB.textContent = (+rb.value).toFixed(1); });
ra.addEventListener('change', draw);
rb.addEventListener('change', draw);
op.addEventListener('input', setOpacity);

outA.textContent = (+ra.value).toFixed(1);
outB.textContent = (+rb.value).toFixed(1);
outOp.textContent = (+op.value).toFixed(2);
draw();
