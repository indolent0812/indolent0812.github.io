/* 近代光學計算（Hecht 的符號與正負號約定）
   角度一律用弧度；距離的單位由呼叫者決定 */

export const DEG = Math.PI / 180;
export const C = 2.998e8;

/* ---------------- 第四章 ---------------- */

/* Snell：回傳 θt；全反射時回傳 NaN */
export function snell(ni, nt, thi) {
  const s = ni * Math.sin(thi) / nt;
  return Math.abs(s) > 1 ? NaN : Math.asin(s);
}
export const critical = (ni, nt) => (ni > nt ? Math.asin(nt / ni) : NaN);
export const brewster = (ni, nt) => Math.atan(nt / ni);

/* Fresnel 振幅係數（Hecht 式 4.34、4.40、4.41、4.42 的約定）。
   超過臨界角時 r 為複數：回傳模（=1）與相位 δ（Hecht 式 4.70、4.71 的大小） */
export function fresnel(ni, nt, thi) {
  const ci = Math.cos(thi);
  const tht = snell(ni, nt, thi);
  if (isNaN(tht)) {
    const nti = nt / ni, si = Math.sin(thi);
    const b = Math.sqrt(si * si - nti * nti);
    const ds = 2 * Math.atan2(b, ci);
    const dp = 2 * Math.atan2(b, nti * nti * ci);
    return { tir: true, tht: NaN, rs: NaN, rp: NaN, ts: NaN, tp: NaN, Rs: 1, Rp: 1, Ts: 0, Tp: 0, R: 1, T: 0, ds, dp, d: dp - ds };
  }
  const ct = Math.cos(tht);
  const rs = (ni * ci - nt * ct) / (ni * ci + nt * ct);
  const ts = (2 * ni * ci) / (ni * ci + nt * ct);
  const rp = (nt * ci - ni * ct) / (ni * ct + nt * ci);
  const tp = (2 * ni * ci) / (ni * ct + nt * ci);
  const k = (nt * ct) / (ni * ci);
  const Rs = rs * rs, Rp = rp * rp, Ts = k * ts * ts, Tp = k * tp * tp;
  return { tir: false, tht, rs, rp, ts, tp, Rs, Rp, Ts, Tp, R: (Rs + Rp) / 2, T: (Ts + Tp) / 2, ds: rs < 0 ? Math.PI : 0, dp: rp < 0 ? Math.PI : 0 };
}

/* 全反射的相位移（Hecht 式 4.70、4.71）與相對相位差 δ = δ∥ − δ⊥ */
export function tirPhase(nti, thi) {
  const si = Math.sin(thi), ci = Math.cos(thi);
  const q = si * si - nti * nti;
  if (q < 0) return null;
  const b = Math.sqrt(q);
  const ds = 2 * Math.atan2(b, ci);
  const dp = 2 * Math.atan2(b, nti * nti * ci);
  return { ds, dp, d: dp - ds };
}

/* 消逝波衰減常數 β（以 1/λ0 為單位）與穿透深度（以 λ0 為單位） */
export function evanescent(ni, nt, thi) {
  const nti = nt / ni;
  const q = Math.sin(thi) ** 2 / (nti * nti) - 1;
  if (q <= 0) return null;
  const beta = 2 * Math.PI * nt * Math.sqrt(q);   // k_t = 2π n_t / λ0
  return { beta, depth: 1 / beta };
}

/* 複數平方根（回傳 [re, im]，取 re ≥ 0） */
function csqrt(a, b) {
  const m = Math.hypot(a, b);
  let re = Math.sqrt((m + a) / 2), im = Math.sqrt(Math.max(0, (m - a) / 2));
  if (b < 0) im = -im;
  return [re, im];
}
/* 自由電子金屬：n² = 1 − ωp²/(ω² + iγω)，w = ω/ωp，g = γ/ωp。
   回傳 ñ = nR − i nI（nI ≥ 0）與正向反射率 R */
export function drude(w, g = 0) {
  // ωp²/(ω² + iγω) = 1/(w² + i g w) = (w² − i g w)/(w⁴ + g² w²)
  const den = w ** 4 + g * g * w * w;
  const eRe = 1 - (w * w) / den, eIm = (g * w) / den;   // ε = eRe + i·eIm
  let [nR, k] = csqrt(eRe, eIm);
  const nI = Math.abs(k);
  const R = ((nR - 1) ** 2 + nI ** 2) / ((nR + 1) ** 2 + nI ** 2);
  return { nR, nI, R };
}

/* ---------------- 第五章 ---------------- */

/* 單一球面：n1/so + n2/si = (n2 − n1)/R */
export function sphereImage(n1, n2, R, so) {
  const P = (n2 - n1) / R;             // R = ∞ 時 P = 0
  const inv = P - n1 / so;
  const si = n2 / inv;
  return { si, MT: -(n1 * si) / (n2 * so), fo: n1 / P, fi: n2 / P };
}

/* 薄透鏡 */
export const lensmaker = (nl, R1, R2, nm = 1) => 1 / (((nl - nm) / nm) * (1 / R1 - 1 / R2));
export function thinLens(f, so) {
  const si = 1 / (1 / f - 1 / so);
  return { si, MT: -si / so };
}
/* 球面鏡（面鏡約定：si 在左為正，f = −R/2） */
export function mirror(f, so) {
  const si = 1 / (1 / f - 1 / so);
  return { si, MT: -si / so };
}

/* 兩薄透鏡相距 d */
export function twoLens(f1, f2, d, so1) {
  const a = thinLens(f1, so1);
  const so2 = d - a.si;
  const b = thinLens(f2, so2);
  return { si1: a.si, so2, si2: b.si, MT1: a.MT, MT2: b.MT, MT: a.MT * b.MT,
    bfl: (f2 * (d - f1)) / (d - (f1 + f2)), ffl: (f1 * (d - f2)) / (d - (f1 + f2)) };
}

/* 稜鏡偏向角（Hecht 式 5.52、5.54） */
export function prism(n, alpha, thi1) {
  const tt1 = Math.asin(Math.sin(thi1) / n);
  const ti2 = alpha - tt1;
  const s = n * Math.sin(ti2);
  if (Math.abs(s) > 1) return { tir: true, tt1, ti2, tt2: NaN, delta: NaN };
  const tt2 = Math.asin(s);
  return { tir: false, tt1, ti2, tt2, delta: thi1 + tt2 - alpha };
}
export const prismMinN = (alpha, dm) => Math.sin((dm + alpha) / 2) / Math.sin(alpha / 2);
export function prismMinDev(n, alpha) {
  // n sin(α/2) = sin((δm+α)/2)
  const s = n * Math.sin(alpha / 2);
  return s > 1 ? NaN : 2 * Math.asin(s) - alpha;
}

/* 光纖 */
export const NA = (nf, nc) => Math.sqrt(Math.max(0, nf * nf - nc * nc));
export const vNumber = (D, lambda, na) => (Math.PI * D / lambda) * na;

/* 2D 向量與光線追跡工具（以 x 為光軸） */
export const v2 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, k) => [a[0] * k, a[1] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  len: a => Math.hypot(a[0], a[1]),
  norm: a => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
};
/* 向量形式的折射：d 入射方向（單位），nrm 法線（單位，與 d 同側或反側皆可）。
   回傳折射方向，若全反射則回傳 null */
export function refractDir(d, nrm, n1, n2) {
  let n = nrm, cosi = -v2.dot(d, n);
  if (cosi < 0) { n = v2.mul(n, -1); cosi = -cosi; }
  const eta = n1 / n2;
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return null;
  return v2.norm(v2.add(v2.mul(d, eta), v2.mul(n, eta * cosi - Math.sqrt(k))));
}
export function reflectDir(d, nrm) {
  const k = 2 * v2.dot(d, nrm);
  return v2.norm(v2.sub(d, v2.mul(nrm, k)));
}
/* 射線與圓（中心 c，半徑 r）的交點：取 t > eps 的最小解 */
export function hitCircle(p, d, c, r, pickFar = false) {
  const m = v2.sub(p, c);
  const b = v2.dot(m, d), cc = v2.dot(m, m) - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t1 = -b - s, t2 = -b + s;
  const ts = [t1, t2].filter(t => t > 1e-9).sort((a, b) => a - b);
  if (!ts.length) return null;
  return pickFar ? ts[ts.length - 1] : ts[0];
}
