  // ---------------------------------------------------------------- the whole screen at once
  // The detector of 10-grid-detect.js grows the pixel grid from one patch, and a patch that is blurred, full of reflections
  // or covered by the pattern of the LCD itself sends it astray. Here the grid of the whole screen is found in one go. The
  // steps between samples across an area of the size of a screen are gathered, per tile of 4 x 4 cells, as the phase of a
  // comb with one tooth per cell; then the turn, size and perspective that line up the phases of all the tiles are searched
  // together. A screen adds up more than a thousand tiles, so its grid shows even where no patch could tell it.
  // Six samples per cell: with four, the red, green and blue stripes of a Game Boy Color (three per cell) pass for the comb.
  const WS = 6, WB = 4, WF = 64, TAU = 2 * Math.PI;
  const WCOS = [], WSIN = [];
  for (let q = 0; q < WS; q++) { WCOS.push(Math.cos(TAU * q / WS)); WSIN.push(Math.sin(TAU * q / WS)); }

  // Brightness along lines that cross the columns (axis 0) or the rows (axis 1) of nu x nv cells around the origin of `at`,
  // which maps cells to the photo: WS samples per cell, `per` lines per cell. NaN outside the photo.
  function sampleLines(L, at, axis, nu, nv, per) {
    const g = L.gray, w = L.w, h = L.h, sc = 1 / (1 << L.k), tu = nu / WB, tv = nv / WB, W1 = tu + 1, NX = new Float64Array(W1 * (tv + 1)), NY = new Float64Array(W1 * (tv + 1));
    // `at` is worked out at the corners of 4 x 4 cells; between them the samples go in even steps
    for (let j = 0, k = 0; j <= tv; j++) for (let i = 0; i <= tu; i++, k++) { const p = at(i * WB - nu / 2, j * WB - nv / 2); NX[k] = (p[0] + 0.5) * sc - 0.5; NY[k] = (p[1] + 0.5) * sc - 0.5; }
    const nA = axis ? tv : tu, nL = (axis ? tu : tv) * WB * per, across = axis ? W1 : 1, along = axis ? 1 : W1, m = WB * WS, I = new Float32Array(nL * nA * m);
    for (let j = 0, o = 0; j < nL; j++) {
      const tl = (j / (WB * per)) | 0, f = (j + 0.5) / (WB * per) - tl;
      let k = tl * along, X1 = NX[k] + (NX[k + along] - NX[k]) * f, Y1 = NY[k] + (NY[k + along] - NY[k]) * f;
      for (let t = 0; t < nA; t++) {
        k += across;
        const X0 = X1, Y0 = Y1;
        X1 = NX[k] + (NX[k + along] - NX[k]) * f; Y1 = NY[k] + (NY[k + along] - NY[k]) * f;
        const dx = (X1 - X0) / m, dy = (Y1 - Y0) / m;
        for (let i = 0, x = X0 + dx / 2, y = Y0 + dy / 2; i < m; i++, x += dx, y += dy, o++) {
          if (!(x >= 0 && y >= 0 && x < w - 1 && y < h - 1)) { I[o] = NaN; continue; }
          const xi = x | 0, yi = y | 0, fx = x - xi, q = yi * w + xi, a = g[q] + (g[q + 1] - g[q]) * fx, b = g[q + w] + (g[q + w + 1] - g[q + w]) * fx;
          I[o] = a + (b - a) * (y - yi);
        }
      }
    }
    return I;
  }
  // The steps between those samples, gathered per tile of 4 x 4 cells: each tile keeps the phase of its steps (re, im) evened
  // out by how much edge it has (A), so that a few strong edges do not speak for the whole screen; e2 is what the sum of the
  // phases would be by chance, squared.
  function combTiles(L, at, axis, nu, nv, per) {
    const I = sampleLines(L, at, axis, nu, nv, per), tu = nu / WB, tv = nv / WB, n = tu * tv, nA = axis ? tv : tu, nL = (axis ? tu : tv) * WB * per;
    const re = new Float64Array(n), im = new Float64Array(n), A = new Float64Array(n);
    for (let j = 0, o = 0; j < nL; j++) {
      const tl = (j / (WB * per)) | 0;
      let prev = NaN;
      for (let ta = 0; ta < nA; ta++) {
        const t = axis ? ta * tu + tl : tl * tu + ta;
        for (let i = 0, q = 0; i < WB * WS; i++, o++, q = q === WS - 1 ? 0 : q + 1) {
          const e = Math.abs(I[o] - prev);
          prev = I[o];
          if (e !== e) continue;
          A[t] += e; re[t] += e * WCOS[q]; im[t] += e * WSIN[q];
        }
      }
    }
    const s = Float64Array.from(A).sort(), floor = s[n >> 1] * 0.5 + s[Math.floor(0.9 * n)] * 0.1 + 1e-6;
    let e2 = 1e-12;
    for (let t = 0; t < n; t++) { const f = 1 / (A[t] + floor); re[t] *= f; im[t] *= f; e2 += re[t] * re[t] + im[t] * im[t]; }
    return { re, im, A, e2, tu, tv, size: WB, floor };
  }
  // Where inside the comb's period do the cells begin? The stripes and gaps that an LCD draws inside every pixel also make
  // steps, and the comb takes them for borders. But inside a pixel neighbouring samples rise and fall together from cell to
  // cell, whatever the stripes, and across a border they do not. So per tile of 8 x 8 cells and place inside the cell: how
  // little do neighbouring samples agree? Gives the phase of the borders per tile (re, im), as combTiles does.
  function borderTiles(L, at, axis, nu, nv) {
    const T = 8, per = 2, I = sampleLines(L, at, axis, nu, nv, per), nA = axis ? nv : nu, nL = axis ? nu : nv, W = nA * WS, tu = nu / T, tv = nv / T, re = new Float64Array(tu * tv), im = new Float64Array(tu * tv);
    let sr = 0, si = 0, e2 = 1e-12;
    for (let tl = 0; tl < nL / T; tl++) for (let ta = 0; ta < nA / T; ta++) {
      let r = 0, s = 0, tot = 0.05, q = 0;
      for (; q < WS; q++) {
        let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0, n = 0;
        for (let j = tl * T * per; j < (tl + 1) * T * per; j++) for (let o = j * W + ta * T * WS + q, c = 0; c < T; c++, o += WS) {
          if (!q && !ta && !c) continue;
          const x = I[o - 1], y = I[o];
          if (x !== x || y !== y) continue;
          sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y; n++;
        }
        if (n < T * T) break;
        // (noise: two grey levels, and 2 % of the brightness)
        const mx = sx / n, my = sy / n, fl = 4 + 0.0004 * mx * mx, e = 1 - (xy / n - mx * my + fl) / Math.sqrt((xx / n - mx * mx + fl) * (yy / n - my * my + fl));
        r += e * WCOS[q]; s += e * WSIN[q]; tot += e;
      }
      if (q < WS) continue;
      const t = axis ? ta * tu + tl : tl * tu + ta;
      re[t] = r /= tot; im[t] = s /= tot; sr += r; si += s; e2 += r * r + s * s;
    }
    return { re, im, e2, tu, tv, size: T, sum: [sr / Math.sqrt(e2), si / Math.sqrt(e2)] };
  }
  // How well do the borders between cells fall on the lines of a grid? Per axis, in times above chance (up to 19)
  function gridAgreement(pyr, M, S, pitch) {
    const L = grayLevelFor(pyr, pitch, 4.0), at = (u, v) => mapScreen(M, S, u + 80, v + 72);
    return [borderTiles(L, at, 0, 160, 144).sum[0], borderTiles(L, at, 1, 160, 144).sum[0]];
  }
  // Fine fit of the grid H by those borders over nu x nv cells: first all of them locked together, as the comb was, then a
  // homography, a cubic bend (the lens) and a smooth local field
  function fitCells(pyr, H, nu, nv) {
    const L = grayLevelFor(pyr, latticePitch(H), 4.0), tables = (M) => [0, 1].map((x) => borderTiles(L, (u, v) => mapUV(M, u, v), x, nu, nv)), b = new Float64Array(7);
    let best = null;
    const l = lockTiles(tables({ H, P: null }), 2, 0.03);
    H = lockedH((u, v) => hApply(H, u, v), l, 0, 0);
    if (!H) return null;
    let M = { H, P: { uc: 0, vc: 0, su: 80, sv: 72, cu: new Float64Array(7), cv: new Float64Array(7) }, D: null };
    for (let it = 0; it < 5; it++) {
      const B = tables(M), score = B[0].sum[0] + B[1].sum[0];
      if (!best || score > best.score) best = { M, score, agree: B.map((x) => x.sum[0]) };
      if (it === 4) break;
      // how far every tile's borders are from the grid's lines: res, in cells; dev, the part that is not common to all
      const cons = [];
      B.forEach((x, axis) => {
        const d0 = Math.atan2(x.sum[1], x.sum[0]), c = Math.cos(d0), s = Math.sin(d0);
        for (let t = 0; t < x.re.length; t++) {
          const r = x.re[t] * c + x.im[t] * s, i = x.im[t] * c - x.re[t] * s, dev = Math.atan2(i, r) / TAU;
          if (r || i) cons.push({ axis, ut: ((t % x.tu) + 0.5 - x.tu / 2) * 8, vt: (((t / x.tu) | 0) + 0.5 - x.tv / 2) * 8, d0: d0 / TAU, dev, res: d0 / TAU + dev, w0: Math.hypot(r, i) });
        }
      });
      if (it === 3) { M = { H: M.H, P: M.P, D: fitField(cons.filter((t) => Math.abs(t.res) < 0.3), newField(cons)) }; continue; }
      const F = [0, 1].map((axis) => {
        const own = cons.filter((t) => t.axis === axis), rows = own.map((t) => { polyBasis(t.ut / 80, t.vt / 72, b); return [1, t.ut / 80, t.vt / 72, ...b]; });
        let x = null, rob = own.map((t) => tukey(t.dev, 0.45));
        for (let k = 0; k < 4 && own.length > 20; k++) {
          const N = new Array(100).fill(0), r = new Array(10).fill(0);
          let sw = 1e-9;
          own.forEach((t, i) => { const w = t.w0 * t.w0 * rob[i]; sw += w; for (let a = 0; a < 10; a++) { r[a] += w * rows[i][a] * t.dev; for (let c = 0; c < 10; c++) N[a * 10 + c] += w * rows[i][a] * rows[i][c]; } });
          for (let a = 0; a < 10; a++) N[a * 11] += sw * (a < 3 ? 1e-6 : 0.01);
          x = solveLin(N, r, 10);
          if (!x) return null;
          rob = own.map((t, i) => tukey(t.dev - rows[i].reduce((a, q, c) => a + q * x[c], 0), 0.25));
        }
        if (x) x[0] += own[0].d0;
        return x;
      });
      if (!F[0] || !F[1]) break;
      const [a, c] = F;
      M = { H: hMul(M.H, [1 + a[1] / 80, a[2] / 72, a[0], c[1] / 80, 1 + c[2] / 72, c[0], 0, 0, 1]), P: Object.assign({}, M.P, { cu: M.P.cu.map((q, k) => q + a[3 + k]), cv: M.P.cv.map((q, k) => q + c[3 + k]) }), D: null };
    }
    return best;
  }
  // the homography nearest to a grid around another origin, in whole cells
  function homographyAt(M, cu, cv) {
    const src = [], dst = [];
    for (let v = -72; v <= 72; v += 18) for (let u = -80; u <= 80; u += 20) { src.push([u, v]); dst.push(mapUV(M, u + cu, v + cv)); }
    return hFit(src, dst, null);
  }

  const wsRe = new Float64Array(WF * WF), wsIm = new Float64Array(WF * WF);
  const wsFFT = (() => {
    const c = new Float64Array(WF / 2), s = new Float64Array(WF / 2), rev = new Uint8Array(WF);
    for (let i = 0; i < WF / 2; i++) { c[i] = Math.cos(TAU * i / WF); s[i] = -Math.sin(TAU * i / WF); }
    for (let i = 0; i < WF; i++) for (let b = 1, t = WF >> 1; t; b <<= 1, t >>= 1) if (i & b) rev[i] |= t;
    return (off, st) => { // fft1 for this fixed size, with its table
      const re = wsRe, im = wsIm;
      for (let i = 0; i < WF; i++) { const j = rev[i]; if (i < j) { const a = off + i * st, b = off + j * st; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
      for (let len = 2; len <= WF; len <<= 1) for (let half = len >> 1, q = WF / len, i = 0; i < WF; i += len) for (let k = 0; k < half; k++) {
        const wr = c[k * q], wi = s[k * q], a = off + (i + k) * st, b = a + half * st, xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    };
  })();
  // Best change of size and shear (up to maxF cells per cell) for one axis, once the tiles are bent by the perspective (g, h)
  function combPeak(P, axis, g, h, maxF) {
    const { re, im, tu, tv, size } = P, m = Math.min(WF / 2 - 1, Math.round(maxF * size * WF));
    wsRe.fill(0); wsIm.fill(0);
    for (let j = 0; j < tv; j++) {
      const v = (j + 0.5 - tv / 2) * size;
      for (let i = 0; i < tu; i++) {
        const u = (i + 0.5 - tu / 2) * size, t = j * tu + i, k = j * WF + i;
        if (g || h) { const q = TAU * (axis ? v : u) * (g * u + h * v), c = Math.cos(q), s = Math.sin(q); wsRe[k] = re[t] * c - im[t] * s; wsIm[k] = re[t] * s + im[t] * c; }
        else { wsRe[k] = re[t]; wsIm[k] = im[t]; }
      }
      wsFFT(j * WF, 1);
    }
    let a = 0, bi = 0, bj = 0;
    for (let x = -m; x <= m; x++) {
      const col = (x + WF) % WF;
      wsFFT(col, WF);
      for (let y = -m; y <= m; y++) { const k = ((y + WF) % WF) * WF + col, e = wsRe[k] * wsRe[k] + wsIm[k] * wsIm[k]; if (e > a) { a = e; bi = x; bj = y; } }
    }
    return { a: Math.sqrt(a), fu: bi / (WF * size), fv: bj / (WF * size) };
  }
  // sum of the phases of all the tiles under a change of coordinates: a1 u + a2 v + (u or v) (g u + h v + k r2)
  function combSum(P, axis, a1, a2, g, h, k) {
    const { re, im, tu, tv, size } = P;
    let sr = 0, si = 0;
    for (let j = 0, t = 0; j < tv; j++) {
      const v = (j + 0.5 - tv / 2) * size;
      for (let i = 0; i < tu; i++, t++) {
        const u = (i + 0.5 - tu / 2) * size, q = TAU * (a1 * u + a2 * v + (axis ? v : u) * (g * u + h * v + k * (u * u + v * v) / 6400)), c = Math.cos(q), s = Math.sin(q);
        sr += re[t] * c - im[t] * s; si += re[t] * s + im[t] * c;
      }
    }
    return [sr, si];
  }

  const WNU = 184, WNV = 168; // area of the lock: the screen and 12 cells around it
  // Lock the grid near H, a rough homography (cells centred on the screen -> photo). persp: how much perspective to search, in
  // cells at the sides of the screen; maxF: how much size and turn. cu, cv: how many times above chance the columns and the
  // rows add up (noise stays under 7 or so; a screen gives 15 to 30).
  function combLock(pyr, H, persp, maxF) {
    const L = grayLevelFor(pyr, latticePitch(H), 4.0), l = lockTiles([0, 1].map((x) => combTiles(L, (u, v) => hApply(H, u, v), x, WNU, WNV, 2)), persp, maxF);
    l.E = combEdges(l);
    l.amp = l.E.reduce((a, e) => a + e, 0) / (4 * WNU * WNV);
    return l;
  }
  // The change of coordinates that lines up the phases of the tiles of both axes, P
  function lockTiles(P, persp, maxF) {
    const sc = 1 / 6400, join = (a, b) => Math.min(a, b) + 0.3 * Math.max(a, b);
    let best = null;
    for (let g = -persp; g <= persp; g++) for (let h = -persp; h <= persp; h++) {
      const a = combPeak(P[0], 0, g * sc, h * sc, maxF), b = combPeak(P[1], 1, g * sc, h * sc, maxF), s = join(a.a, b.a);
      if (!best || s > best.s) best = { s, p: [-a.fu, -a.fv, -b.fu, -b.fv, g * sc, h * sc, 0] };
    }
    const at = (p) => { const x = combSum(P[0], 0, p[0], p[1], p[4], p[5], p[6]), y = combSum(P[1], 1, p[2], p[3], p[4], p[5], p[6]); return { x, y, s: join(Math.hypot(...x), Math.hypot(...y)) }; };
    let p = best.p, cur = at(p), st = [2e-3, 2e-3, 2e-3, 2e-3, sc / 3, sc / 3, 2e-3];
    while (st[0] > 1e-4) {
      let moved = false;
      for (let k = 0; k < 7; k++) for (const sg of [1, -1]) { const q = p.slice(); q[k] += sg * st[k]; const c = at(q); if (c.s > cur.s + 1e-9) { cur = c; p = q; moved = true; break; } }
      if (!moved) st = st.map((x) => x / 2);
    }
    return { P, p, a0: -Math.atan2(cur.x[1], cur.x[0]) / TAU, b0: -Math.atan2(cur.y[1], cur.y[0]) / TAU, cu: Math.hypot(...cur.x) / Math.sqrt(P[0].e2), cv: Math.hypot(...cur.y) / Math.sqrt(P[1].e2) };
  }
  // the homography at -> photo once its coordinates are changed as the lock l says, and moved by whole cells
  function lockedH(at, l, mu, mv) {
    const src = [], dst = [], [a1, a2, b1, b2, g, h, k] = l.p;
    for (let v = -72; v <= 72; v += 18) for (let u = -80; u <= 80; u += 20) {
      const q = g * u + h * v + k * (u * u + v * v) / 6400;
      src.push([u + l.a0 + a1 * u + a2 * v + u * q - mu, v + l.b0 + b1 * u + b2 * v + v * q - mv]); dst.push(at(u, v));
    }
    return hFit(src, dst, null);
  }
  // edge in step with the lock in every tile, both axes together
  function combEdges(l) {
    const { tu, tv } = l.P[0], E = new Float64Array(tu * tv), [a1, a2, b1, b2, g, h, k] = l.p, [P, Q] = l.P;
    for (let j = 0, t = 0; j < tv; j++) for (let i = 0; i < tu; i++, t++) {
      const u = (i + 0.5 - tu / 2) * WB, v = (j + 0.5 - tv / 2) * WB, q = g * u + h * v + k * (u * u + v * v) / 6400;
      const qa = TAU * (l.a0 + a1 * u + a2 * v + u * q), qb = TAU * (l.b0 + b1 * u + b2 * v + v * q);
      E[t] = Math.max(0, (P.re[t] * Math.cos(qa) - P.im[t] * Math.sin(qa)) * (P.A[t] + P.floor)) + Math.max(0, (Q.re[t] * Math.cos(qb) - Q.im[t] * Math.sin(qb)) * (Q.A[t] + Q.floor));
    }
    return E;
  }
  function latticePitch(H) {
    const o = hApply(H, 0, 0), a = hApply(H, 1, 0), b = hApply(H, 0, 1);
    return Math.min(Math.hypot(a[0] - o[0], a[1] - o[1]), Math.hypot(b[0] - o[0], b[1] - o[1]));
  }
  // centre of the picture: middle of the stretch that holds the edges in step with the lock, per axis, very strong ones capped
  function combCentre(l) {
    const { tu, tv } = l.P[0], n = tu * tv, E = l.E;
    const cap = Float64Array.from(E).sort()[Math.floor(0.85 * n)] + 1e-9, cu = new Float64Array(tu), cv = new Float64Array(tv);
    let tot = 0;
    for (let t = 0; t < n; t++) { const e = Math.min(E[t], cap); cu[t % tu] += e; cv[(t / tu) | 0] += e; tot += e; }
    const mid = (c) => {
      let a = 0, lo = 0, hi = c.length;
      for (let i = 0; i < c.length; i++) { const b = a + c[i]; if (a < 0.06 * tot && b >= 0.06 * tot) lo = i + (0.06 * tot - a) / c[i]; if (a < 0.94 * tot && b >= 0.94 * tot) hi = i + (0.94 * tot - a) / c[i]; a = b; }
      return Math.round(((lo + hi) / 2 - c.length / 2) * WB);
    };
    return [mid(cu), mid(cv)];
  }
  // The 8 x 8 blocks of a JPEG are a perfect grid too, in the plain parts of the photo: 8 pixels wide (or a whole fraction),
  // upright and without perspective. No screen photographed by hand is all of that, and a screenshot shows its pixels far
  // more strongly than the blocks (amp: grey levels per cell).
  function isBlockGrid(H, amp) {
    if (amp > TUNE.whole.blockAmp) return false;
    const o = hApply(H, -40, -40), a = hApply(H, 40, -40), b = hApply(H, -40, 40), c = hApply(H, 40, 40), px = (a[0] - o[0]) / 80, n = Math.max(1, Math.round(8 / px)), side = 640 / n * Math.max(1, Math.round(px * n / 8));
    return [a[0] - o[0] - side, a[1] - o[1], b[0] - o[0], b[1] - o[1] - side, c[0] - o[0] - side, c[1] - o[1] - side].every((e) => Math.abs(e) < 0.3 * px);
  }
  // Seen by a camera, the rows and the columns keep about the same width and cross at about a right angle
  function isSquareGrid(H) {
    const o = hApply(H, 0, 0), a = hApply(H, 1, 0), b = hApply(H, 0, 1), ax = a[0] - o[0], ay = a[1] - o[1], bx = b[0] - o[0], by = b[1] - o[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    return Math.abs(Math.log(la / lb)) < 0.22 && Math.abs(ax * bx + ay * by) < 0.2 * la * lb;
  }
  // Lock, move the area onto the picture and lock again. Returns the homography of the grid, or null if nothing holds
  function combFollow(pyr, H, persp, maxF) {
    const o = TUNE.whole;
    for (let it = 0; it < 4; it++) {
      const l = it ? combLock(pyr, H, 1, 0.03) : combLock(pyr, H, persp, maxF);
      if (Math.min(l.cu, l.cv) < o.noise) return null;
      let [mu, mv] = combCentre(l);
      if (Math.max(Math.abs(mu), Math.abs(mv)) <= 5) mu = mv = 0;
      H = lockedH((u, v) => hApply(H, u, v), l, mu, mv);
      if (!H) return null;
      if ((it && !mu && !mv) || it === 3) return { H, cu: l.cu, cv: l.cv, amp: l.amp, pitch: latticePitch(H), good: Math.min(l.cu, l.cv) >= o.minAxis && l.cu * l.cv >= o.minBoth * o.minBoth && l.amp >= o.minAmp && isSquareGrid(H) && !isBlockGrid(H, l.amp) };
    }
    return null;
  }

  // Directions of the fine edges, per block of the photo: bins of 2 degrees, modulo a quarter turn
  function edgeTurns(pyr) {
    const NB = 45;
    let L = pyr[0];
    for (const q of pyr) if (Math.max(q.w, q.h) <= 2200) { L = q; break; }
    const g = L.gray, W = L.w, H = L.h, bl = Math.max(4, Math.round(Math.max(W, H) / 128)), bw = Math.floor(W / bl), bh = Math.floor(H / bl), hist = new Float32Array(bw * bh * NB);
    for (let y = 1; y < bh * bl - 1; y++) for (let x = 1; x < bw * bl - 1; x++) {
      const i = y * W + x, a = g[i - W - 1], b = g[i - W + 1], c = g[i + W - 1], d = g[i + W + 1];
      const gx = (2 * (g[i + 1] - g[i - 1]) + b - a + d - c) / 4, gy = (2 * (g[i + W] - g[i - W]) + c - a + d - b) / 4, m = Math.abs(gx) + Math.abs(gy), ref = g[i] + 12;
      if (m < 0.08 * ref || m < 4 || !gx || !gy) continue; // (exactly upright: the blocks of a JPEG)
      let t = Math.atan2(gy, gx) / (Math.PI / 2);
      t -= Math.floor(t);
      hist[(((y / bl) | 0) * bw + ((x / bl) | 0)) * NB + Math.min(NB - 1, (t * NB) | 0)] += Math.min(1, m / (0.5 * ref));
    }
    // main directions within a square of the photo (full-size pixels), in radians. A dithered picture, once blurred, shows its
    // diagonals more than its rows: the second direction is that of the screen if the edges near 45 degrees are its diagonals
    const px = bl * (1 << L.k), s3 = new Float64Array(NB);
    return (x, y, r) => {
      const h = new Float64Array(NB);
      for (let j = Math.max(0, Math.floor((y - r) / px)); j < Math.min(bh, (y + r) / px); j++) for (let i = Math.max(0, Math.floor((x - r) / px)); i < Math.min(bw, (x + r) / px); i++) for (let b = 0, o = (j * bw + i) * NB; b < NB; b++) h[b] += hist[o + b];
      for (let b = 0; b < NB; b++) s3[b] = h[(b + NB - 1) % NB] + h[b] + h[(b + 1) % NB];
      return [0, 45].map((diag) => {
        let best = -1;
        for (let b = 0; b < NB; b++) { let d = (b + 0.5) * 2 - diag; if (d > 45) d -= 90; if (Math.abs(d) < 35 && s3[b] > 0 && (best < 0 || s3[b] > s3[best])) best = b; }
        if (best < 0) return 0;
        let a = (best + 0.5 + (h[(best + 1) % NB] - h[(best + NB - 1) % NB]) / s3[best]) * 2 - diag;
        if (a > 45) a -= 90;
        return a * Math.PI / 180;
      });
    };
  }

  // Windows of 96 x 96 cells all over the photo, at every size a screen could have in it: where does the comb show?
  function scanWhole(pyr, turnAt, from, to) {
    const o = TUNE.whole, W = pyr[0].w, H = pyr[0].h, short = Math.min(W, H), N = 96, whole = turnAt(W / 2, H / 2, Math.max(W, H)), out = [];
    for (let p = short / 143; p > Math.max(2.6, short / to); p /= 1.2) {
      if (p > short / from) continue;
      const L = grayLevelFor(pyr, p, 4.0), nx = Math.max(1, Math.round((W - 40 * p) / (72 * p))), ny = Math.max(1, Math.round((H - 40 * p) / (72 * p)));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = nx === 1 ? W / 2 : 40 * p + (W - 80 * p) * i / (nx - 1), y = ny === 1 ? H / 2 : 40 * p + (H - 80 * p) * j / (ny - 1);
        // upright, the window's own directions and the whole photo's (each try covers about 6 degrees to either side)
        const turns = [0];
        for (const t of [...turnAt(x, y, 36 * p), ...whole]) if (turns.every((q) => Math.abs(q - t) > 0.09)) turns.push(t);
        let top = null;
        for (const t of turns) {
          const c = Math.cos(t) * p, s = Math.sin(t) * p, Hw = [c, -s, x, s, c, y, 0, 0, 1], v = [];
          for (let axis = 0; axis < 2; axis++) {
            const P = combTiles(L, (u, v) => hApply(Hw, u, v), axis, N, N, 1), k = combPeak(P, axis, 0, 0, 0.12), coh = k.a / Math.sqrt(P.e2);
            if (coh < o.scanMin) break;
            // strength of the comb in grey levels per cell: the 8 x 8 blocks of a JPEG are as regular as pixels, but faint
            let sr = 0, si = 0;
            for (let b = 0, q = 0; b < N / WB; b++) for (let a = 0; a < N / WB; a++, q++) { const f = -TAU * (k.fu * a + k.fv * b) * WB, m = P.A[q] + P.floor, cs = Math.cos(f) * m, sn = Math.sin(f) * m; sr += P.re[q] * cs - P.im[q] * sn; si += P.re[q] * sn + P.im[q] * cs; }
            const amp = Math.hypot(sr, si) / (N * N);
            v.push({ s: coh * amp / (amp + o.scanAmp), amp, pitch: p / (1 - (axis ? k.fv : k.fu)), fu: k.fu, fv: k.fv });
          }
          if (v.length < 2) continue;
          const [a, b] = v, G = hMul(Hw, hInv([1 - a.fu, -a.fv, 0, -b.fu, 1 - b.fv, 0, 0, 0, 1]));
          if (isBlockGrid(G, Math.min(a.amp, b.amp)) || !isSquareGrid(G)) continue;
          const sc = Math.min(v[0].s, v[1].s);
          if (!top || sc > top.s) top = { s: sc, x, y, turn: t, pitch: Math.sqrt(v[0].pitch * v[1].pitch) };
        }
        if (top) out.push(top);
      }
    }
    return out.sort((a, b) => b.s - a.s);
  }

  // Find the grid of the screen anywhere in the photo. The comb also shows at a half or a third of the pixels (the stripes and
  // gaps of the LCD), never at more than one pixel: of all the sizes that lock, the largest is the screen's.
  function findWhole(pyr, debug) {
    const o = TUNE.whole, turnAt = edgeTurns(pyr);
    let best = null;
    // (sizes: from a screen as large as the photo to one a third of it; smaller ones, which take as long, only if there is none)
    for (const [from, to] of [[0.1, 450], [450, 700]]) {
      const starts = [];
      for (const s of scanWhole(pyr, turnAt, from, to)) { // the best windows of every size
        const same = starts.filter((q) => Math.abs(Math.log(q.pitch / s.pitch)) < 0.08);
        if (same.length >= 2 || same.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 60 * s.pitch)) continue;
        starts.push(s);
        if (starts.length >= o.starts) break;
      }
      starts.sort((a, b) => b.pitch - a.pitch);
      for (const s of starts) {
        if (best && s.pitch < 0.92 * best.pitch) break;
        const c = Math.cos(s.turn) * s.pitch, n = Math.sin(s.turn) * s.pitch, r = combFollow(pyr, [c, -n, s.x, n, c, s.y, 0, 0, 1], 4, 0.12);
        if (debug) debug(s, r);
        if (r && r.good && (!best || r.cu * r.cv > best.cu * best.cv)) best = r;
      }
      if (best) break;
    }
    if (!best) return null;
    // did the scan miss the pixels and see only their half, their third, or the diagonals of a dithered picture?
    const turn = Math.atan2(best.H[3] - best.H[5] * best.H[6], best.H[0] - best.H[2] * best.H[6]), q = turn > 0 ? 1 : -1;
    for (const [f, T] of [[3, [3, 0, 0, 3]], [2, [2, 0, 0, 2]], ...(Math.abs(turn) > 0.35 ? [[1.41, [1, q, -q, 1]]] : [])]) {
      const r = combFollow(pyr, hMul(best.H, [T[0], T[1], 0, T[2], T[3], 0, 0, 0, 1]), 1, 0.03);
      if (debug) debug({ pitch: best.pitch * f, harmonic: f }, r);
      if (r && r.good) { best = r; break; }
    }
    return best;
  }

  // The screen that findWhole sees, with its grid finely fitted and the 160x144 window placed on it, ready to be read
  function placeWhole(pyr, w, h, opt) {
    const f = findWhole(pyr), sum = (M, S) => { const a = gridAgreement(pyr, M, S, latticePitch(M.H)); return a[0] + a[1]; };
    if (!f) return null;
    // The first grid covers more than the screen and may slip a cell on one side. So the grid is fitted again to the window
    // found on it, its origin now the centre of the screen, and the window looked for again on that grid, only close by,
    // until it stays where it is.
    let grid = fitCells(pyr, f.H, WNU, WNV).M, pl, S;
    for (let turn = 0; turn < TUNE.whole.turns; turn++) {
      const R = turn ? TUNE.whole.near : TUNE.whole.reach, p = placeWindow(pyr, grid, f.pitch, { u0: -80 - R, v0: -72 - R, nu: 160 + 2 * R, nv: 144 + 2 * R }, { album: opt.album, whole: true });
      const c = screenToLattice(p.S, 80, 72), turned = p.S.r & 1;
      // (it stays, or another window is not clearly better)
      if (turn && p.S.r === S.r && (Math.hypot(c[0], c[1]) < 0.5 || (p.scores && p.scores.score[p.scores.at] < p.scores.score[R * p.scores.nx + R] + TUNE.whole.move))) break;
      const M = fitCells(pyr, homographyAt(grid, c[0], c[1]), turned ? 144 : 160, turned ? 160 : 144).M, Sc = { a: p.S.a, b: [p.S.b[0] - c[0], p.S.b[1] - c[1]], r: p.S.r };
      pl = p;
      // (the grid there was may still be the better one, with the window moved on it)
      if (turn && sum(grid, p.S) > sum(M, Sc)) { S = p.S; break; }
      grid = M; S = Sc;
    }
    // (a grid that agrees this much with the picture has nothing to gain)
    const fine = sum(grid, S) < TUNE.whole.finer.below ? finerGrid(pyr, grid, S, w, h) : null;
    if (fine) { grid = fine.M; S = fine.S; }
    const state = { pyr, M: grid, S, pitch: latticePitch(grid.H), hasPhoto: pl.hasPhoto, inverted: pl.hasPhoto && pl.inverted, mode: pl.mode, rotation: pl.rotation, region: { u0: -92, v0: -84, nu: 184, nv: 168 }, w, h, sampleWin: opt.sampleWin, album: !!pl.album };
    return { state, lock: [f.cu, f.cv], agree: gridAgreement(pyr, grid, S, state.pitch) };
  }

  // When the pixels show too little for that search: the lit part of the photo (findScreenQuad), as the screen with some
  // margin around it. The light of a Game Boy Light, for one, goes about three cells beyond the pixels on every side. Every
  // margin of a few cells is fitted, and the one that follows the borders of the cells best stays, if it does well enough
  function placeLit(pyr, rgba, w, h, opt) {
    const o = TUNE.whole.lit, q = findScreenQuad(rgba, w, h), S = { a: [1, 0, 0, 1], b: [-80, -72], r: 0 };
    if (!q) return null;
    const H = hFromQuad(q.corners);
    let best = null;
    for (let x = 0; x <= o.margin; x++) for (let y = 0; y <= o.margin; y++) {
      const f = fitCells(pyr, hMul(H, [160 / (160 + 2 * x), 0, 80, 0, 144 / (144 + 2 * y), 72, 0, 0, 1]), 160, 144);
      if (!f) continue;
      const agree = gridAgreement(pyr, f.M, S, latticePitch(f.M.H));
      if (!best || agree[0] + agree[1] > best.agree[0] + best.agree[1]) best = { M: f.M, agree };
    }
    if (!best || best.agree[0] + best.agree[1] < o.least) return null;
    // (the margin may be a cell wider on one side: the marks of the window say so, if another place close by is clearly better)
    const pitch = latticePitch(best.M.H), R = TUNE.whole.near, at = placeWindow(pyr, best.M, pitch, { u0: -80 - R, v0: -72 - R, nu: 160 + 2 * R, nv: 144 + 2 * R }, { album: opt.album, whole: true, rotations: false });
    const moved = at.album || (at.scores && at.scores.score[at.scores.at] >= at.scores.score[R * at.scores.nx + R] + TUNE.whole.move), W = moved ? at.S : S;
    const state = { pyr, M: best.M, S: W, pitch, hasPhoto: at.hasPhoto, inverted: at.hasPhoto && !!at.inverted, mode: at.mode, rotation: at.rotation, region: { u0: -92, v0: -84, nu: 184, nv: 168 }, w, h, sampleWin: opt.sampleWin, album: !!at.album };
    return { state, lock: null, agree: gridAgreement(pyr, best.M, W, pitch), lit: true };
  }

  // The fit of 05-grid-fit.js, started from this grid. It follows the gaps between the pixels: where the photo shows them it
  // is more exact than the borders of what is drawn, and where it does not it may slip. So it stays only if it is close to
  // the grid there was and the cells come out with more contrast (a cell read off its place takes in its neighbours).
  function finerGrid(pyr, M, S, w, h) {
    const o = TUNE.whole.finer, pitch = latticePitch(M.H), src = [], dst = [], centred = { a: [1, 0, 0, 1], b: [-80, -72], r: 0 };
    for (let t = 0; t <= 144; t += 18) for (let s = 0; s <= 160; s += 20) { src.push([s - 80, t - 72]); dst.push(mapScreen(M, S, s, t)); }
    const lk = lockLattice(pyr, hFit(src, dst, null), { pitch, T: 8, S: 4, startRadius: 10, limitRadius: 11, maxIter: 30, snrMin: 3, poly: true, imgW: w, imgH: h });
    if (!lk.ok) return null;
    // (the lock may have settled a whole cell away: the window goes back to where it was)
    const c = mapScreen(M, S, 80, 72), at = mapScreen(lk.M, centred, 80, 72), a = mapScreen(lk.M, centred, 81, 72), b = mapScreen(lk.M, centred, 80, 73);
    const ax = a[0] - at[0], ay = a[1] - at[1], bx = b[0] - at[0], by = b[1] - at[1], ex = c[0] - at[0], ey = c[1] - at[1], det = ax * by - ay * bx;
    const T = { a: [1, 0, 0, 1], b: [-80 + Math.round((ex * by - ey * bx) / det), -72 + Math.round((ey * ax - ex * ay) / det)], r: 0 };
    if (windowsApart({ M: lk.M, S: T }, { M, S, pitch }) > o.apart || cellContrast(pyr, lk.M, T, pitch) < o.gain * cellContrast(pyr, M, S, pitch)) return null;
    return { M: lk.M, S: T };
  }

  // Root mean square step of brightness between neighbouring cells, each read over all of its area
  function cellContrast(pyr, M, S, pitch) {
    const rgb = sampleScreen(pyr, M, S, 0, 0, 160, 144, { pitch, minPitch: 5, K: 6, lo: 0, hi: 1 }).rgb, Y = new Float32Array(160 * 144);
    let s = 0;
    for (let k = 0; k < Y.length; k++) { Y[k] = 0.299 * rgb[3 * k] + 0.587 * rgb[3 * k + 1] + 0.114 * rgb[3 * k + 2]; if (k % 160) s += (Y[k] - Y[k - 1]) ** 2; if (k >= 160) s += (Y[k] - Y[k - 160]) ** 2; }
    return Math.sqrt(s / (159 * 144 + 160 * 143));
  }

  // How far apart two placed windows are: the largest distance between their corners, in cells of the second (the corners
  // go in the picture's order, so the same window turned round is far from itself)
  function windowsApart(A, B) {
    const P = screenCorners(A).screen, Q = screenCorners(B).screen;
    return Math.max(...P.map((p, i) => Math.hypot(p[0] - Q[i][0], p[1] - Q[i][1]))) / B.pitch;
  }
