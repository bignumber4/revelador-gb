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


  // ---------------------------------------------------------------- screen found by its outline
  // The pixel grid can lock on the wrong scale (subpixels, LCD dots, the whole console) or not at all. The lit screen is
  // usually a bright quadrilateral on a darker bezel, and its size says how big a Game Boy pixel must be. findScreenQuad
  // looks for it on a small grey copy, at several brightness thresholds, without the grid; process() uses it only to check
  // the grid's pitch and, when they disagree or there is no grid, to read again from its corners (processWithCorners).
  function quadGrey(rgba, w, h, maxDim) {
    const f = Math.max(1, Math.ceil(Math.max(w, h) / maxDim));
    const W = Math.floor(w / f), H = Math.floor(h / f), L = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0;
      for (let j = 0; j < f; j++) {
        let p = ((y * f + j) * w + x * f) * 4;
        for (let i = 0; i < f; i++, p += 4) s += 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
      }
      L[y * W + x] = s / (f * f);
    }
    return { L, W, H, f };
  }
  // binary dilation (val = 1) or erosion (val = 0) with a square of side 2r + 1, separable
  function quadMorph(B, W, H, r, val) {
    const T = new Uint8Array(W * H), O = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      let cnt = 0;
      const row = y * W;
      for (let x = -r; x < W; x++) {
        const xa = x + r; if (xa < W && B[row + xa] === val) cnt++;
        const xr = x - r - 1; if (xr >= 0 && B[row + xr] === val) cnt--;
        if (x >= 0) T[row + x] = cnt > 0 ? val : 1 - val;
      }
    }
    for (let x = 0; x < W; x++) {
      let cnt = 0;
      for (let y = -r; y < H; y++) {
        const ya = y + r; if (ya < H && T[ya * W + x] === val) cnt++;
        const yr = y - r - 1; if (yr >= 0 && T[yr * W + x] === val) cnt--;
        if (y >= 0) O[y * W + x] = cnt > 0 ? val : 1 - val;
      }
    }
    return O;
  }
  // dark areas not connected to the image border (black parts of the picture) become part of the screen
  function quadFillHoles(B, W, H) {
    const seen = new Uint8Array(W * H), st = [];
    const push = (i) => { if (!seen[i] && !B[i]) { seen[i] = 1; st.push(i); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (st.length) {
      const i = st.pop(), x = i % W, y = (i - x) / W;
      if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < H - 1) push(i + W);
    }
    const O = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) O[i] = B[i] || !seen[i] ? 1 : 0;
    return O;
  }
  function quadComponents(B, W, H) {
    const lab = new Int32Array(W * H).fill(-1), comps = [];
    for (let s = 0; s < W * H; s++) {
      if (!B[s] || lab[s] >= 0) continue;
      const st = [s], pts = [];
      lab[s] = comps.length;
      while (st.length) {
        const i = st.pop(), x = i % W, y = (i - x) / W;
        pts.push([x, y]);
        if (x > 0 && B[i - 1] && lab[i - 1] < 0) { lab[i - 1] = comps.length; st.push(i - 1); }
        if (x < W - 1 && B[i + 1] && lab[i + 1] < 0) { lab[i + 1] = comps.length; st.push(i + 1); }
        if (y > 0 && B[i - W] && lab[i - W] < 0) { lab[i - W] = comps.length; st.push(i - W); }
        if (y < H - 1 && B[i + W] && lab[i + W] < 0) { lab[i + W] = comps.length; st.push(i + W); }
      }
      comps.push(pts);
    }
    return comps;
  }
  function quadHull(points) {
    const P = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  function quadArea(Q) { let a = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function quadLineX(p1, p2, p3, p4) {
    const d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
    if (Math.abs(d) < 1e-9) return null;
    const a = p1[0] * p2[1] - p1[1] * p2[0], b = p3[0] * p4[1] - p3[1] * p4[0];
    return [(a * (p3[0] - p4[0]) - (p1[0] - p2[0]) * b) / d, (a * (p3[1] - p4[1]) - (p1[1] - p2[1]) * b) / d];
  }
  // enclosing quadrilateral of a convex polygon: keep replacing the edge whose removal adds the least area
  function hullToQuad(Hp) {
    const P = Hp.slice(), sgn = Math.sign(quadArea(P)) || 1;
    while (P.length > 4) {
      const n = P.length;
      let best = -1, bestCost = Infinity, bestX = null;
      for (let i = 0; i < n; i++) {
        const X = quadLineX(P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]);
        if (!X) continue;
        const tri = sgn * quadArea([P[i], X, P[(i + 1) % n]]);
        if (tri < -1e-9) continue;
        if (tri < bestCost) { bestCost = tri; best = i; bestX = X; }
      }
      if (best < 0) return null;
      if (best === n - 1) { P.splice(best, 1); P.splice(0, 1, bestX); } else P.splice(best, 2, bestX);
    }
    return P;
  }
  function orderTLTRBRBL(Q) {
    const c = Q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
    const ang = Q.map((p) => [Math.atan2(p[1] - c[1], p[0] - c[0]), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    let k = 0, m = Infinity;
    ang.forEach((p, i) => { if (p[0] + p[1] < m) { m = p[0] + p[1]; k = i; } });
    return [0, 1, 2, 3].map((i) => ang[(k + i) % 4]);
  }
  function quadMean(L, W, H, P) {
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(W - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
    const inside = (x, y) => {
      let sg = 0;
      for (let i = 0; i < 4; i++) {
        const a = P[i], b = P[(i + 1) % 4], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
        if (c !== 0) { if (sg === 0) sg = Math.sign(c); else if (Math.sign(c) !== sg) return false; }
      }
      return true;
    };
    let s = 0, n = 0;
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) if (inside(x, y)) { s += L[y * W + x]; n++; }
    return n ? s / n : NaN;
  }
  function quadScale(P, k) { const c = P.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]); return P.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]); }
  function quadOtsu(L) {
    const hist = new Float64Array(256);
    for (const v of L) hist[Math.max(0, Math.min(255, v | 0))]++;
    const n = L.length;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, best = 0, t = 128;
    for (let i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sB += i * hist[i];
      const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
      if (v > best) { best = v; t = i; }
    }
    return t;
  }
  // best bright quadrilateral: corners TL, TR, BR, BL in photo pixels; ratio = width / height (about 1.11 for a Game Boy
  // screen, 1.5 when the whole lit LCD of a GBA shows around it)
  function findScreenQuad(rgba, w, h) {
    const o = TUNE.screenQuad;
    const { L, W, H, f } = quadGrey(rgba, w, h, o.maxDim);
    const sorted = Float32Array.from(L).sort();
    const ts = [quadOtsu(L)];
    for (let q = o.pctLo; q < o.pctHi + 1e-9; q += o.pctStep) ts.push(sorted[Math.floor(q * (sorted.length - 1))]);
    const r = Math.max(2, Math.round(o.close * Math.max(W, H)));
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let best = null;
    for (const t of ts) {
      let B = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) B[i] = L[i] > t ? 1 : 0;
      B = quadFillHoles(quadMorph(quadMorph(B, W, H, r, 1), W, H, r, 0), W, H);
      for (const pts of quadComponents(B, W, H)) {
        const fr = pts.length / (W * H);
        if (fr < o.minFrac || fr > o.maxFrac) continue;
        const q4 = hullToQuad(quadHull(pts));
        if (!q4) continue;
        const P = orderTLTRBRBL(q4);
        const solidity = pts.length / Math.abs(quadArea(P));
        const ratio = (len(P[0], P[1]) + len(P[3], P[2])) / (len(P[0], P[3]) + len(P[1], P[2]));
        const inner = quadMean(L, W, H, quadScale(P, 0.9));
        const m1 = quadMean(L, W, H, P), m2 = quadMean(L, W, H, quadScale(P, o.ring));
        const out = (m2 * o.ring * o.ring - m1) / (o.ring * o.ring - 1); // the ring just outside
        const contrast = (inner - out) / (inner + out + 1);
        const score = Math.pow(solidity, 3) * Math.max(0, contrast) * Math.exp(-3 * Math.abs(Math.log(ratio / (160 / 144)))) * Math.pow(fr, 0.25);
        if (!(score > 0) || (best && score <= best.score)) continue;
        best = { P: P.map((p) => [p[0] * f + f / 2, p[1] * f + f / 2]), ratio, solidity, contrast, fr, score };
      }
    }
    if (!best) return null;
    // a GBA shows the 160 x 144 screen in the middle of its 240 x 160 LCD, which can glow around it
    let P = best.P;
    const gba = best.ratio > o.gbaRatio;
    if (gba) {
      const at = (u, v) => {
        const top = [P[0][0] + (P[1][0] - P[0][0]) * u, P[0][1] + (P[1][1] - P[0][1]) * u];
        const bot = [P[3][0] + (P[2][0] - P[3][0]) * u, P[3][1] + (P[2][1] - P[3][1]) * u];
        return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v];
      };
      P = [at(40 / 240, 8 / 160), at(200 / 240, 8 / 160), at(200 / 240, 152 / 160), at(40 / 240, 152 / 160)];
    }
    const pitch = (len(P[0], P[1]) + len(P[3], P[2])) / 2 / 160;
    return { corners: P, pitch, gba, ratio: best.ratio, solidity: best.solidity, contrast: best.contrast, frac: best.fr };
  }
