// 等值面抽取：marching tetrahedra（移植自 vpython/isosurface.py）
// 立方體沿主對角線 0-6 切成 6 個四面體（Kuhn 分割），相鄰立方體的分割一致，網格不會有裂縫。

const CORNERS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
                 [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const TETS = [[0, 1, 2, 6], [0, 1, 5, 6], [0, 3, 2, 6],
              [0, 3, 7, 6], [0, 4, 5, 6], [0, 4, 7, 6]];

/**
 * 在 [lo, hi]³ 的 n×n×n 格點上取樣 fn(x, y, z)。
 * 索引 (i, j, k) → f[(i*n + j)*n + k]，座標 x = g[i], y = g[j], z = g[k]。
 */
export function sampleGrid(fn, n, lo, hi) {
  const g = new Float64Array(n);
  for (let i = 0; i < n; i++) g[i] = lo + (hi - lo) * i / (n - 1);
  const f = new Float64Array(n * n * n);
  let p = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let k = 0; k < n; k++) f[p++] = fn(g[i], g[j], g[k]);
  return { f, g, n };
}

/**
 * 抽出 f = 0 的等值面。
 * outward(x, y, z) 回傳該點的單位法向量 [nx, ny, nz]，三角形的頂點順序會依它調整，
 * 讓正面一致朝外（three.js 雙面材質的打光才會正確）。
 * 回傳 { positions: Float32Array, normals: Float32Array, index: Uint32Array }。
 */
export function marchingTetrahedra({ f, g, n }, outward) {
  const size = f.length;
  const vertexOf = new Map();   // 邊（兩端點全域索引）→ 頂點編號，共用邊的交點合併
  const pos = [];
  const tris = [];

  const coordOf = (gid) => {
    const k = gid % n, j = ((gid - k) / n) % n, i = (gid - k - j * n) / (n * n);
    return [g[i], g[j], g[k]];
  };
  const edgeVertex = (a, b) => {
    if (a > b) { const t = a; a = b; b = t; }
    const key = a * size + b;
    let v = vertexOf.get(key);
    if (v === undefined) {
      const fa = f[a], fb = f[b], t = fa / (fa - fb);
      const A = coordOf(a), B = coordOf(b);
      v = pos.length / 3;
      pos.push(A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1]), A[2] + t * (B[2] - A[2]));
      vertexOf.set(key, v);
    }
    return v;
  };

  const cg = new Array(8), cv = new Array(8), v = [0, 0, 0, 0], neg = [false, false, false, false];
  const nn = n * n;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      for (let k = 0; k < n - 1; k++) {
        let anyNeg = false, anyPos = false;
        for (let c = 0; c < 8; c++) {
          const o = CORNERS[c];
          const gid = (i + o[0]) * nn + (j + o[1]) * n + (k + o[2]);
          cg[c] = gid; cv[c] = f[gid];
          if (cv[c] < 0) anyNeg = true; else anyPos = true;
        }
        if (!anyNeg || !anyPos) continue;   // 只處理有變號的立方體

        for (const tet of TETS) {
          let cnt = 0;
          for (let t = 0; t < 4; t++) { neg[t] = cv[tet[t]] < 0; if (neg[t]) cnt++; }
          if (cnt === 0 || cnt === 4) continue;
          if (cnt === 1 || cnt === 3) {
            // 情況 A：一個頂點與其他三個異號 → 1 個三角形
            const lone = cnt === 1;   // 落單的是負的（cnt=1）或正的（cnt=3）
            let o = -1; const rest = [];
            for (let t = 0; t < 4; t++) (neg[t] === lone && o < 0 ? (o = t) : rest.push(t));
            const go = cg[tet[o]];
            tris.push(edgeVertex(go, cg[tet[rest[0]]]),
                      edgeVertex(go, cg[tet[rest[1]]]),
                      edgeVertex(go, cg[tet[rest[2]]]));
          } else {
            // 情況 B：兩正兩負 → 四邊形（2 個三角形）。p, q 負；r, s 正
            const ns = [], ps = [];
            for (let t = 0; t < 4; t++) (neg[t] ? ns : ps).push(cg[tet[t]]);
            const [p, q] = ns, [r, s] = ps;
            const pr = edgeVertex(p, r), pS = edgeVertex(p, s), qs = edgeVertex(q, s), qr = edgeVertex(q, r);
            tris.push(pr, pS, qs, pr, qs, qr);
          }
        }
      }
    }
  }

  const positions = new Float32Array(pos);
  const normals = new Float32Array(pos.length);
  for (let vi = 0; vi < pos.length; vi += 3) {
    const nv = outward(pos[vi], pos[vi + 1], pos[vi + 2]);
    normals[vi] = nv[0]; normals[vi + 1] = nv[1]; normals[vi + 2] = nv[2];
  }

  // 統一三角形方向：幾何法向量與頂點法向量同側
  const index = new Uint32Array(tris);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    const sx = normals[a] + normals[b] + normals[c];
    const sy = normals[a + 1] + normals[b + 1] + normals[c + 1];
    const sz = normals[a + 2] + normals[b + 2] + normals[c + 2];
    if (cx * sx + cy * sy + cz * sz < 0) { const tmp = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = tmp; }
  }
  return { positions, normals, index };
}

/** 中央差分求 fn 的梯度並歸一化；梯度為 0 時回傳 fallback。 */
export function gradientDir(fn, x, y, z, h, scale = 1, fallback = [0, 0, 1]) {
  const gx = fn(x + h, y, z) - fn(x - h, y, z);
  const gy = fn(x, y + h, z) - fn(x, y - h, z);
  const gz = fn(x, y, z + h) - fn(x, y, z - h);
  const len = Math.hypot(gx, gy, gz);
  if (!(len > 0)) return fallback;
  const s = scale / len;
  return [gx * s, gy * s, gz * s];
}
