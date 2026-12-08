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
