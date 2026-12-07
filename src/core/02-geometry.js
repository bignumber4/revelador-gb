  // ---------------------------------------------------------------- linear algebra / homographies
  function solveLin(A, b, n) { // A: n*n row-major (copied), returns x or null
    A = A.slice(); b = b.slice();
    for (let c = 0; c < n; c++) {
      let p = c, pv = Math.abs(A[c * n + c]);
      for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > pv) { pv = v; p = r; } }
      if (pv < 1e-12) return null;
      if (p !== c) {
        for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; }
        const t = b[c]; b[c] = b[p]; b[p] = t;
      }
      const d = A[c * n + c];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = A[r * n + c] / d;
        if (f === 0) continue;
        for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k];
        b[r] -= f * b[c];
      }
    }
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = b[i] / A[i * n + i];
    return x;
  }
  function hApply(H, u, v) {
    const w = H[6] * u + H[7] * v + H[8];
    return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w];
  }
  function hMul(A, B) {
    const C = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
    return C;
  }
  function hInv(H) {
    const [a, b, c, d, e, f, g, h, i] = H;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
            B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
            C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
  }
  function normT(pts, wts) {
    let sx = 0, sy = 0, sw = 0;
    for (let i = 0; i < pts.length; i++) { const w = wts ? wts[i] : 1; sx += w * pts[i][0]; sy += w * pts[i][1]; sw += w; }
    const mx = sx / sw, my = sy / sw;
    let sd = 0;
    for (let i = 0; i < pts.length; i++) { const w = wts ? wts[i] : 1; sd += w * Math.hypot(pts[i][0] - mx, pts[i][1] - my); }
    const s = Math.SQRT2 / Math.max(1e-9, sd / sw);
    return [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1];
  }
  // weighted least-squares homography mapping src -> dst (h33 = 1, normalized)
  function hFit(src, dst, wts) {
    const n = src.length;
    if (n < 4) return null;
    const Ts = normT(src, wts), Td = normT(dst, wts);
    const N = new Array(64).fill(0), r = new Array(8).fill(0);
    const row = new Array(8);
    for (let k = 0; k < n; k++) {
      const w = wts ? wts[k] : 1;
      const u = Ts[0] * src[k][0] + Ts[2], v = Ts[4] * src[k][1] + Ts[5];
      const x = Td[0] * dst[k][0] + Td[2], y = Td[4] * dst[k][1] + Td[5];
      for (let eq = 0; eq < 2; eq++) {
        let t;
        if (eq === 0) { row[0] = u; row[1] = v; row[2] = 1; row[3] = 0; row[4] = 0; row[5] = 0; row[6] = -x * u; row[7] = -x * v; t = x; }
        else { row[0] = 0; row[1] = 0; row[2] = 0; row[3] = u; row[4] = v; row[5] = 1; row[6] = -y * u; row[7] = -y * v; t = y; }
        for (let i = 0; i < 8; i++) {
          if (row[i] === 0) continue;
          const wi = w * row[i];
          r[i] += wi * t;
          for (let j = 0; j < 8; j++) N[i * 8 + j] += wi * row[j];
        }
      }
    }
    const h = solveLin(N, r, 8);
    if (!h) return null;
    const Hn = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
    const Hh = hMul(hInv(Td), hMul(Hn, Ts));
    const s = Hh[8];
    return Hh.map(v => v / s);
  }
  function hFromQuad(q) { // unit square (0,0)-(160,144) corners -> 4 image points
    return hFit([[0, 0], [160, 0], [160, 144], [0, 144]], q, null);
  }

