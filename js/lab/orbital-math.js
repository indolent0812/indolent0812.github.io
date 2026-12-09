// 氫原子軌域 ψ(r, θ, φ) = R_nl(r) · Y_lm(θ, φ)（實數形式，未歸一化，以 a₀ 為單位，Z = 1）
// 移植自 vpython/orbital.py；scipy 的 genlaguerre、lpmv 改用遞迴式計算。

const L_NAMES = 'spdfghi';
const M_NAMES = {
  '1,0': 'z', '1,1': 'x', '1,-1': 'y',
  '2,0': 'z²', '2,1': 'xz', '2,-1': 'yz', '2,2': 'x²−y²', '2,-2': 'xy',
  '3,0': 'z³',
};

export function orbitalName(n, l, m) {
  const sub = M_NAMES[`${l},${m}`] ?? (l > 0 ? `(m=${m})` : '');
  return `${n}${L_NAMES[l]}${sub}`;
}

/** 廣義 Laguerre 多項式 L_k^α(x)。 */
function laguerre(k, alpha, x) {
  if (k === 0) return 1;
  let p0 = 1, p1 = 1 + alpha - x;
  for (let j = 1; j < k; j++) {
    const p2 = ((2 * j + 1 + alpha - x) * p1 - (j + alpha) * p0) / (j + 1);
    p0 = p1; p1 = p2;
  }
  return p1;
}

/** 連帶 Legendre 函數 P_l^m(x)，m ≥ 0，含 Condon–Shortley 相位（與 scipy.special.lpmv 相同）。 */
function legendre(l, m, x) {
  let pmm = 1;
  if (m > 0) {
    const s = Math.sqrt(Math.max(0, 1 - x * x));
    let fact = 1;
    for (let i = 1; i <= m; i++) { pmm *= -fact * s; fact += 2; }
  }
  if (l === m) return pmm;
  let pm1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pm1;
  let pll = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    pll = ((2 * ll - 1) * x * pm1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pm1; pm1 = pll;
  }
  return pll;
}

export function radial(r, n, l) {
  const rho = 2 * r / n;
  return rho ** l * Math.exp(-rho / 2) * laguerre(n - l - 1, 2 * l + 1, rho);
}

/** 建立 ψ(x, y, z)。 */
export function makePsi(n, l, m) {
  const am = Math.abs(m);
  return (x, y, z) => {
    const r = Math.sqrt(x * x + y * y + z * z);
    const cosT = r > 0 ? z / r : 1;
    let ang = legendre(l, am, cosT);
    if (m > 0) ang *= Math.cos(m * Math.atan2(y, x));
    else if (m < 0) ang *= Math.sin(-m * Math.atan2(y, x));
    return radial(r, n, l) * ang;
  };
}

/**
 * ψ 可分離成 R·Y，所以 max|ψ| = max|R|·max|Y|。
 * 回傳等值 c，以及 |ψ| ≥ c 的最大半徑 ×1.08（作為繪圖範圍）。
 */
export function isoAndExtent(n, l, m, isoFrac) {
  const am = Math.abs(m);
  let angMax = 0;
  for (let i = 0; i <= 2000; i++) angMax = Math.max(angMax, Math.abs(legendre(l, am, -1 + i / 1000)));
  const rMax = 6 * n * n, N = 20000;
  const rad = new Float64Array(N);
  let radMax = 0;
  for (let i = 0; i < N; i++) {
    rad[i] = Math.abs(radial(rMax * i / (N - 1), n, l)) * angMax;
    if (rad[i] > radMax) radMax = rad[i];
  }
  const c = isoFrac * radMax;
  let last = 0;
  for (let i = 0; i < N; i++) if (rad[i] >= c) last = i;
  return { c, extent: 1.08 * rMax * last / (N - 1) };
}

/* ───────── 歸一化徑向波函數（下方的 R_nl(r) 曲線用） ───────── */

/** 歸一化 R_nl(r)：r 以 a₀ 為單位、核電荷 Z，滿足 ∫ r² R² dr = 1。 */
export function radialNorm(r, n, l, Z = 1) {
  const rho = 2 * Z * r / n;
  let f = 1;
  for (let i = n - l; i <= n + l; i++) f *= i;   // (n+l)! / (n−l−1)!
  const N = Math.sqrt((2 * Z / n) ** 3 / (2 * n * f));
  return N * rho ** l * Math.exp(-rho / 2) * laguerre(n - l - 1, 2 * l + 1, rho);
}

const bgcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const bfact = (k) => { let f = 1n; for (let i = 2n; i <= BigInt(k); i++) f *= i; return f; };
const bbinom = (a, b) => bfact(a) / (bfact(b) * bfact(a - b));

/**
 * R_nl 的精確公式（LaTeX），課本寫法：
 *   R = K (Z/a₀)^{3/2} x^l (整數係數多項式) e^{−x/n}，x = Zr/a₀
 * 用 BigInt 有理數算，K 化成 p/(q√t) 的形式。
 */
export function radialLatex(n, l) {
  // N = (2/n²)·√[(n−l−1)!/(n+l)!] = (2/n²)·√(AB)/B，AB = s²t（t 無平方因子）
  const A = bfact(n - l - 1), B = bfact(n + l);
  let s = 1n, t = A * B;
  for (const p of [2n, 3n, 5n, 7n, 11n, 13n]) while (t % (p * p) === 0n) { t /= p * p; s *= p; }
  const bn = BigInt(n);
  // x^{l+i} 的係數（不含 √t）：N · (−1)^i C(n+l, n−l−1−i)/i! · (2/n)^{l+i}
  const terms = [];
  for (let i = 0; i <= n - l - 1; i++) {
    let num = 2n * s * bbinom(n + l, n - l - 1 - i) * 2n ** BigInt(l + i);
    let den = bn * bn * B * bfact(i) * bn ** BigInt(l + i);
    if (i % 2) num = -num;
    const g = bgcd(num, den);
    terms.push([num / g, den / g]);
  }
  // 提出公因數 K = P/Q，讓多項式係數是互質整數
  let P = 0n, Q = 1n;
  for (const [a, b] of terms) { P = bgcd(P, a); Q = Q / bgcd(Q, b) * b; }
  const poly = terms.map(([a, b]) => a * Q / (b * P));

  let K;
  if (t === 1n) K = Q === 1n ? `${P}` : `\\frac{${P}}{${Q}}`;
  else {                                  // P√t/Q = Pt/(Q√t)
    const g = bgcd(P * t, Q);
    const num = P * t / g, den = Q / g;
    K = `\\frac{${num}}{${den === 1n ? '' : den}\\sqrt{${t}}}`;
  }
  const X = '\\frac{Zr}{a_0}';
  const pow = (k) => (k === 1 ? X : `\\left(${X}\\right)^{${k}}`);
  let polyTex = '';
  poly.forEach((c, i) => {
    const neg = c < 0n, a = neg ? -c : c;
    const coef = i > 0 && a === 1n ? '' : `${a}`;
    const body = i === 0 ? `${a}` : coef + pow(i);
    polyTex += (i === 0 ? (neg ? '-' : '') : (neg ? ' - ' : ' + ')) + body;
  });
  const xl = l === 0 ? '' : pow(l);
  const polyPart = poly.length === 1 ? '' : `\\left(${polyTex}\\right)`;
  const expo = n === 1 ? 'e^{-Zr/a_0}' : `e^{-Zr/(${n}a_0)}`;
  return `R_{${n},${l}}(r) = ${K}\\left(\\frac{Z}{a_0}\\right)^{3/2}${xl}${polyPart}\\,${expo}`;
}
