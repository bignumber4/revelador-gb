  // ---------------------------------------------------------------- window placement
  // empirical 4x4 dither signature of Game Boy Camera photos (darkness, zero-mean), indexed [y mod 4][x mod 4]
  const DITHER_REF = [[-1.0, 0.59, -0.61, 0.90], [0.17, -0.45, 0.58, -0.08], [-0.65, 0.85, -0.82, 0.72], [0.30, -0.29, 0.26, -0.47]];

  function boxSumTable(a, w, h) {
    const S = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) { row += a[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; }
    }
    return S;
  }
  function boxSum(S, w, h, x0, y0, bw, bh) {
    let x1 = Math.min(w, x0 + bw), y1 = Math.min(h, y0 + bh);
    x0 = Math.max(0, x0); y0 = Math.max(0, y0);
    if (x1 <= x0 || y1 <= y0) return 0;
    const W1 = w + 1;
    return S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0];
  }
  function boxMean(a, w, h, r) { // centered box mean with window (2r) x (2r) (even sizes allowed via r=2 -> 4)
    const S = boxSumTable(a, w, h), out = new Float32Array(w * h);
    const k = Math.round(r * 2), off = Math.floor(k / 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = x - off, y0 = y - off;
      const cx0 = Math.max(0, x0), cy0 = Math.max(0, y0), cx1 = Math.min(w, x0 + k), cy1 = Math.min(h, y0 + k);
      out[y * w + x] = boxSum(S, w, h, x0, y0, k, k) / Math.max(1, (cx1 - cx0) * (cy1 - cy0));
    }
    return out;
  }

  // per-cell evidence that an edge to the right/below sits exactly on the lattice boundary
  function alignedEdges(pyr, M, u0, v0, nu, nv, pitch) {
    const L = grayLevelFor(pyr, pitch, 3.0);
    const A = new Float32Array(nu * nv);
    const s = (u, v) => { const p = mapUV(M, u, v); return sGray(L, p[0], p[1]); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = u0 + i, v = v0 + j;
      let best = 0;
      for (const dir of [0, 1]) {
        let a1 = 0, a2 = 0, b2 = 0, b1 = 0;
        for (const t of [0.35, 0.65]) {
          if (dir === 0) { a1 += s(u + 0.5, v + t); a2 += s(u + 0.82, v + t); b2 += s(u + 1.18, v + t); b1 += s(u + 1.5, v + t); }
          else { a1 += s(u + t, v + 0.5); a2 += s(u + t, v + 0.82); b2 += s(u + t, v + 1.18); b1 += s(u + t, v + 1.5); }
        }
        const step = Math.abs(b1 - a1) / 2, flat = (Math.abs(a2 - a1) + Math.abs(b2 - b1)) / 2;
        const e = step - 1.5 * flat;
        if (e > best) best = e;
      }
      A[j * nu + i] = best;
    }
    return A;
  }

  // per-cell evidence that the cell is a pixel of the screen: the line between two pixels (the gap of an LCD, the
  // separation drawn by IPS screens) is darker, or lighter, than the middle of BOTH pixels next to it. A step in the
  // picture puts that line between the two values instead, and the plain border around the screen has no such lines.
  // Measured at full resolution on the top and left border of each cell, in brightness levels (0 = no line).
  function gridLines(pyr, M, u0, v0, nu, nv) {
    const L = pyr[0];
    const s = (u, v) => { const p = mapUV(M, u, v); return sGray(L, p[0], p[1]); };
    // centre brightness of every cell, then the line along its top and its left border
    const C = new Float32Array((nu + 1) * (nv + 1)), raw = new Float32Array(nu * nv);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = u0 + i - 1, v = v0 + j - 1; // cell (i - 1, j - 1)
      C[j * (nu + 1) + i] = (s(u + 0.4, v + 0.4) + s(u + 0.6, v + 0.4) + s(u + 0.4, v + 0.6) + s(u + 0.6, v + 0.6)) / 4;
    }
    const cAt = (i, j) => C[(j + 1) * (nu + 1) + (i + 1)];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u = u0 + i, v = v0 + j, c = cAt(i, j);
      const top = (s(u + 0.3, v) + s(u + 0.5, v) + s(u + 0.7, v)) / 3, up = cAt(i, j - 1);
      const left = (s(u, v + 0.3) + s(u, v + 0.5) + s(u, v + 0.7)) / 3, lf = cAt(i - 1, j);
      const g1 = Math.max(Math.min(c, up) - top, top - Math.max(c, up));
      const g2 = Math.max(Math.min(c, lf) - left, left - Math.max(c, lf));
      raw[j * nu + i] = Math.max(0, g1, g2); // (negative: a step of the picture, not a line)
    }
    // (a line between the screen and its border is never darker or lighter than both sides, so a cell just outside the
    //  screen gets nothing from it: the map ends exactly at the edge of the picture)
    return raw;
  }

  // rotated view of a grid: r=0..3 (clockwise quarter turns). Returns {w,h,get(x,y)->index into original}
  function rotView(nu, nv, r) {
    if (r === 0) return { w: nu, h: nv, idx: (x, y) => y * nu + x };
    if (r === 1) return { w: nv, h: nu, idx: (x, y) => (nv - 1 - x) * nu + y };
    if (r === 2) return { w: nu, h: nv, idx: (x, y) => (nv - 1 - y) * nu + (nu - 1 - x) };
    return { w: nv, h: nu, idx: (x, y) => x * nu + (nu - 1 - y) };
  }
  // affine screen(s,t) -> lattice(u,v) for a window at (X,Y) of the rotated grid of a region
  function screenAffine(region, r, X, Y) {
    const { u0, v0, nu, nv } = region;
    // continuous mapping of rotated-grid point (x', y') to lattice
    if (r === 0) return { a: [1, 0, 0, 1], b: [u0 + X, v0 + Y], r };
    if (r === 1) return { a: [0, 1, -1, 0], b: [u0 + Y, v0 + nv - X], r };
    if (r === 2) return { a: [-1, 0, 0, -1], b: [u0 + nu - X, v0 + nv - Y], r };
    return { a: [0, -1, 1, 0], b: [u0 + nu - Y, v0 + X], r };
  }
  function screenToLattice(S, s, t) { return [S.a[0] * s + S.a[1] * t + S.b[0], S.a[2] * s + S.a[3] * t + S.b[1]]; }
  function mapScreen(M, S, s, t) { const q = screenToLattice(S, s, t); return mapUV(M, q[0], q[1]); }

  // sample screen cells (i0..i0+nw, j0..j0+nh) through screen affine S and lattice map M
  function sampleScreen(pyr, M, S, i0, j0, nw, nh, opt) {
    opt = opt || {};
    const L = rgbLevelFor(pyr, opt.pitch, opt.minPitch || 6);
    const K = opt.K || 4, lo = opt.lo != null ? opt.lo : 0.28, hi = opt.hi != null ? opt.hi : 0.72;
    // the horizontal window can differ (opt.hs = [lo, hi, K]): across RGB stripes it spans one whole pixel
    const loS = opt.hs ? opt.hs[0] : lo, hiS = opt.hs ? opt.hs[1] : hi, KS = opt.hs ? opt.hs[2] : K;
    const rgb = new Float32Array(nw * nh * 3), spread = new Float32Array(nw * nh), tmp = new Float32Array(3);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      let r = 0, g = 0, b = 0, l1 = 0, l2 = 0;
      for (let q = 0; q < K; q++) for (let p = 0; p < KS; p++) {
        const xy = mapScreen(M, S, i0 + i + loS + (hiS - loS) * (p + 0.5) / KS, j0 + j + lo + (hi - lo) * (q + 0.5) / K);
        sRGB(L, xy[0], xy[1], tmp, 0);
        r += tmp[0]; g += tmp[1]; b += tmp[2];
        const y = 0.299 * tmp[0] + 0.587 * tmp[1] + 0.114 * tmp[2];
        l1 += y; l2 += y * y;
      }
      const n = K * KS, o = (j * nw + i) * 3;
      rgb[o] = r / n; rgb[o + 1] = g / n; rgb[o + 2] = b / n;
      spread[j * nw + i] = Math.sqrt(Math.max(0, l2 / n - (l1 / n) * (l1 / n)));
    }
    return { rgb, spread, nw, nh };
  }

