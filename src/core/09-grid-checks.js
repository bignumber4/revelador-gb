  // fraction of luma variance explained by per-cell means (cells sampled in their central region)
  function cellUniformity(pyr, M, uc, vc, n, pitch, lo, hi) {
    const L = latticeLevel(pyr, pitch);
    let tot = 0, tot2 = 0, within = 0, cnt = 0;
    const K = 3;
    if (lo == null) { lo = 0.3; hi = 0.7; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let s = 0, s2 = 0;
      for (let q = 0; q < K; q++) for (let p = 0; p < K; p++) {
        const u = uc - n / 2 + i + lo + (hi - lo) * (p + 0.5) / K, v = vc - n / 2 + j + lo + (hi - lo) * (q + 0.5) / K;
        const xy = mapUV(M, u, v);
        const g = sGray(L, xy[0], xy[1]);
        s += g; s2 += g * g;
      }
      within += s2 - s * s / (K * K);
      tot += s; tot2 += s2; cnt += K * K;
    }
    const total = tot2 - tot * tot / cnt;
    return total > 1e-6 ? 1 - within / total : 0;
  }

  // consecutive cells along each axis: unexplained fraction (1 - R^2) of a straight-line fit between the two cells of a pair,
  // for even and for odd pairs. On a lattice twice too fine (each Game Boy pixel cut in two, e.g. by the RGB stripes of a GBC
  // LCD) one parity pairs the two halves of the same pixel, which fit almost perfectly, and the other pairs neighbouring
  // pixels. On the right lattice both parities pair neighbours alike. Cells i span [u0 + i, u0 + i + 1).
  function pairParity(pyr, M, pitch, u0, v0, n) {
    const L = grayLevelFor(pyr, pitch, 3.2);
    const g = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let s = 0;
      for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const xy = mapUV(M, u0 + i + 0.35 + 0.3 * p, v0 + j + 0.35 + 0.3 * q); s += sGray(L, xy[0], xy[1]); }
      g[j * n + i] = s / 4;
    }
    const res = [];
    for (let ax = 0; ax < 2; ax++) {
      const acc = [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]];
      for (let j = 0; j < n; j++) for (let i = 0; i + 1 < n; i++) {
        const a = ax === 0 ? g[j * n + i] : g[i * n + j], b = ax === 0 ? g[j * n + i + 1] : g[(i + 1) * n + j], A = acc[i & 1];
        A[0]++; A[1] += a; A[2] += b; A[3] += a * a; A[4] += b * b; A[5] += a * b;
      }
      const U = acc.map((A) => {
        const m = A[0], va = A[3] / m - (A[1] / m) ** 2, vb = A[4] / m - (A[2] / m) ** 2, c = A[5] / m - (A[1] / m) * (A[2] / m);
        return va < 1e-6 || vb < 1e-6 ? 1 : Math.max(1e-4, 1 - c * c / (va * vb));
      });
      res.push({ lo: Math.min(U[0], U[1]), hi: Math.max(U[0], U[1]), par: U[0] <= U[1] ? 0 : 1 });
    }
    return res;
  }

  // k x k block test: is the lattice k times too fine? On an IPS panel that draws each Game Boy pixel as k x k of its own
  // pixels, the k^2 cells of a block all show the same Game Boy pixel, so as vectors they lie on one line (whatever the
  // panel's own pattern inside the block): the first principal component holds nearly all their spread, for one phase of
  // the blocks only. On the right lattice a block holds k^2 different pixels. Cells i span [u0 + i, u0 + i + 1).
  function blockTest(pyr, M, pitch, u0, v0, n) {
    const L = grayLevelFor(pyr, pitch, 2.4), g = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let s = 0;
      for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const xy = mapUV(M, u0 + i + 0.35 + 0.3 * p, v0 + j + 0.35 + 0.3 * q); s += sGray(L, xy[0], xy[1]); }
      g[j * n + i] = s / 4;
    }
    const pc1 = (vecs, d) => {
      const m = vecs.length, mean = new Float64Array(d), C = new Float64Array(d * d);
      for (const v of vecs) for (let i = 0; i < d; i++) mean[i] += v[i] / m;
      for (const v of vecs) for (let i = 0; i < d; i++) { const a = v[i] - mean[i]; for (let j = 0; j < d; j++) C[i * d + j] += a * (v[j] - mean[j]); }
      let tr = 0;
      for (let i = 0; i < d; i++) tr += C[i * d + i];
      if (!(tr > 0)) return 0;
      let x = new Float64Array(d).fill(1), lam = 0;
      for (let it = 0; it < 50; it++) {
        const y = new Float64Array(d);
        for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) y[i] += C[i * d + j] * x[j];
        lam = Math.hypot(...y);
        if (!(lam > 0)) return 0;
        for (let i = 0; i < d; i++) x[i] = y[i] / lam;
      }
      return lam / tr;
    };
    let res = null;
    for (const k of [2, 3, 4]) {
      const fr = [];
      for (let pv = 0; pv < k; pv++) for (let pu = 0; pu < k; pu++) {
        const vecs = [];
        for (let bj = pv; bj + k <= n; bj += k) for (let bi = pu; bi + k <= n; bi += k) {
          const v = [];
          for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) v.push(g[(bj + y) * n + bi + x]);
          vecs.push(v);
        }
        fr.push({ f: pc1(vecs, k * k), pu, pv });
      }
      fr.sort((a, b) => b.f - a.f);
      const med = fr[Math.floor(fr.length / 2)].f;
      if (fr[0].f >= TUNE.subMin && fr[0].f - med >= TUNE.subSel && (!res || fr[0].f > res.f)) res = { k, pu: fr[0].pu, pv: fr[0].pv, f: fr[0].f, med };
    }
    return res;
  }

