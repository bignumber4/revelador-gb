  // ---------------------------------------------------------------- cell sampling
  function sampleCells(pyr, M, u0, v0, nu, nv, opt) {
    opt = opt || {};
    const pitch = opt.pitch;
    const L = rgbLevelFor(pyr, pitch, opt.minPitch || 6);
    const K = opt.K || 4, lo = opt.lo != null ? opt.lo : 0.28, hi = opt.hi != null ? opt.hi : 0.72;
    const rgb = new Float32Array(nu * nv * 3), spread = new Float32Array(nu * nv);
    const tmp = new Float32Array(3);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      let r = 0, g = 0, b = 0, l1 = 0, l2 = 0;
      for (let q = 0; q < K; q++) for (let p = 0; p < K; p++) {
        const u = u0 + i + lo + (hi - lo) * (p + 0.5) / K, v = v0 + j + lo + (hi - lo) * (q + 0.5) / K;
        const xy = mapUV(M, u, v);
        sRGB(L, xy[0], xy[1], tmp, 0);
        r += tmp[0]; g += tmp[1]; b += tmp[2];
        const y = 0.299 * tmp[0] + 0.587 * tmp[1] + 0.114 * tmp[2];
        l1 += y; l2 += y * y;
      }
      const n = K * K, o = (j * nu + i) * 3;
      rgb[o] = r / n; rgb[o + 1] = g / n; rgb[o + 2] = b / n;
      spread[j * nu + i] = Math.sqrt(Math.max(0, l2 / n - (l1 / n) * (l1 / n)));
    }
    return { rgb, spread, nu, nv, u0, v0 };
  }

  // ---------------------------------------------------------------- classification into 4 tones
  // cells: Float32Array rgb (n*3), nu x nv grid. Returns {labels (0=lightest..3=darkest), centers, conf, a, b}
  function polyTerms(x, y, deg, out) {
    out[0] = 1;
    if (deg === 0) return 1;
    out[1] = x; out[2] = y;
    if (deg === 1) return 3;
    out[3] = x * x; out[4] = x * y; out[5] = y * y;
    if (deg === 2) return 6;
    let k = 6;
    for (let d = 3; d <= deg; d++) for (let i = 0; i <= d; i++) out[k++] = Math.pow(x, d - i) * Math.pow(y, i);
    return k;
  }
  // initial 4 cluster centres: multi-level Otsu on luma, or k-means++ (deterministic) in RGB
  function initCenters(rgb, luma, n, valid, mode) {
    if (mode === 'kpp') {
      const pts = [];
      for (let i = 0; i < n; i += 3) if (!valid || valid[i]) pts.push(i);
      let seed = 12345;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      // first centre: darkest-ish median of luma extremes for determinism
      let first = pts[0]; for (const i of pts) if (luma[i] < luma[first]) first = i;
      const C = [[rgb[3 * first], rgb[3 * first + 1], rgb[3 * first + 2]]];
      const d2 = new Float64Array(pts.length).fill(1e18);
      while (C.length < 4) {
        const c = C[C.length - 1];
        let sum = 0;
        for (let k = 0; k < pts.length; k++) {
          const i = pts[k], d = (rgb[3 * i] - c[0]) ** 2 + (rgb[3 * i + 1] - c[1]) ** 2 + (rgb[3 * i + 2] - c[2]) ** 2;
          if (d < d2[k]) d2[k] = d; sum += d2[k];
        }
        let r = rnd() * sum, pick = pts[pts.length - 1];
        for (let k = 0; k < pts.length; k++) { r -= d2[k]; if (r <= 0) { pick = pts[k]; break; } }
        C.push([rgb[3 * pick], rgb[3 * pick + 1], rgb[3 * pick + 2]]);
      }
      return C;
    }
    // multi-level Otsu (3 thresholds) on a 64-bin luma histogram
    const B = 64, hist = new Float64Array(B), sumv = new Float64Array(B);
    for (let i = 0; i < n; i++) { if (valid && !valid[i]) continue; const b = Math.max(0, Math.min(B - 1, Math.floor(luma[i] / 256 * B))); hist[b]++; sumv[b] += luma[i]; }
    const cw = new Float64Array(B + 1), cs = new Float64Array(B + 1);
    for (let b = 0; b < B; b++) { cw[b + 1] = cw[b] + hist[b]; cs[b + 1] = cs[b] + sumv[b]; }
    const term = (a, b) => { const w = cw[b] - cw[a]; return w > 0 ? (cs[b] - cs[a]) ** 2 / w : 0; };
    let best = -1, T = [B / 4, B / 2, 3 * B / 4];
    for (let t1 = 1; t1 < B - 2; t1++) for (let t2 = t1 + 1; t2 < B - 1; t2++) {
      const a = term(0, t1) + term(t1, t2);
      for (let t3 = t2 + 1; t3 < B; t3++) {
        const v = a + term(t2, t3) + term(t3, B);
        if (v > best) { best = v; T = [t1, t2, t3]; }
      }
    }
    const edges = [0, T[0], T[1], T[2], B];
    const C = [];
    for (let k = 3; k >= 0; k--) { // lightest first
      const lo = edges[k] * 256 / B, hi = edges[k + 1] * 256 / B;
      const c = [0, 0, 0]; let m = 0;
      for (let i = 0; i < n; i++) { if (valid && !valid[i]) continue; if (luma[i] >= lo && luma[i] < hi) { c[0] += rgb[3 * i]; c[1] += rgb[3 * i + 1]; c[2] += rgb[3 * i + 2]; m++; } }
      C.push(m ? c.map(v => v / m) : [(lo + hi) / 2, (lo + hi) / 2, (lo + hi) / 2]);
    }
    return C;
  }

  function classify4(rgb, nu, nv, opt) {
    opt = opt || {};
    const n = nu * nv, deg = opt.deg != null ? opt.deg : 2;
    const nt = (deg + 1) * (deg + 2) / 2;
    const luma = new Float32Array(n);
    for (let i = 0; i < n; i++) luma[i] = 0.299 * rgb[3 * i] + 0.587 * rgb[3 * i + 1] + 0.114 * rgb[3 * i + 2];
    const valid = opt.valid || null;
    let centers = opt.init ? opt.init.map(c => c.slice()) : initCenters(rgb, luma, n, valid, opt.initMode || 'otsu');
    const A = new Float64Array(nt), B = new Float64Array(nt); A[0] = 1; // gain/offset polynomial coefficients
    const terms = new Float64Array(nt);
    const xs = new Float32Array(n), ys = new Float32Array(n);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { xs[j * nu + i] = (i + 0.5) / nu * 2 - 1; ys[j * nu + i] = (j + 0.5) / nv * 2 - 1; }
    const gain = new Float32Array(n).fill(1), off = new Float32Array(n).fill(0);
    const labels = new Uint8Array(n), d1 = new Float32Array(n), d2 = new Float32Array(n);
    const iters = opt.iters || 12;
    const corr = [0, 0, 0];
    for (let it = 0; it < iters; it++) {
      // assign
      const sums = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (let i = 0; i < n; i++) {
        const g = gain[i], o = off[i];
        corr[0] = (rgb[3 * i] - o) / g; corr[1] = (rgb[3 * i + 1] - o) / g; corr[2] = (rgb[3 * i + 2] - o) / g;
        let b1 = 1e18, b2 = 1e18, bk = 0;
        for (let k = 0; k < 4; k++) {
          const c = centers[k];
          const d = (corr[0] - c[0]) ** 2 + (corr[1] - c[1]) ** 2 + (corr[2] - c[2]) ** 2;
          if (d < b1) { b2 = b1; b1 = d; bk = k; } else if (d < b2) b2 = d;
        }
        labels[i] = bk; d1[i] = b1; d2[i] = b2;
        if (valid && !valid[i]) continue;
        const s = sums[bk]; s[0] += corr[0]; s[1] += corr[1]; s[2] += corr[2]; s[3]++;
      }
      for (let k = 0; k < 4; k++) if (sums[k][3] > 0) centers[k] = [sums[k][0] / sums[k][3], sums[k][1] / sums[k][3], sums[k][2] / sums[k][3]];
      if (it === iters - 1 || opt.noIllum) continue;
      // fit gain/offset fields: rgb_obs = g(x,y) * center + o(x,y)
      const m = 2 * nt, N = new Float64Array(m * m), r = new Float64Array(m), row = new Float64Array(m);
      let sw = 0;
      for (let i = 0; i < n; i++) {
        if (valid && !valid[i]) continue;
        // robust: skip ambiguous cells
        if (d2[i] < 2.0 * d1[i]) continue;
        polyTerms(xs[i], ys[i], deg, terms);
        const c = centers[labels[i]];
        for (let ch = 0; ch < 3; ch++) {
          for (let t = 0; t < nt; t++) { row[t] = terms[t] * c[ch]; row[nt + t] = terms[t]; }
          const y = rgb[3 * i + ch];
          for (let p = 0; p < m; p++) {
            const rp = row[p];
            if (rp === 0) continue;
            r[p] += rp * y;
            for (let q = 0; q < m; q++) N[p * m + q] += rp * row[q];
          }
        }
        sw++;
      }
      if (sw < 50) continue;
      // ridge toward gain=1, offset=0 (on non-constant terms) for stability
      const lam = 1e-3 * sw * 3 * 100 * 100;
      for (let t = 1; t < nt; t++) { N[t * m + t] += lam; N[(nt + t) * m + nt + t] += lam / 10000; }
      const sol = solveLin(Array.from(N), Array.from(r), m);
      if (!sol) continue;
      for (let t = 0; t < nt; t++) { A[t] = sol[t]; B[t] = sol[nt + t]; }
      // normalize so mean gain = 1, mean offset = 0 (fold into centers)
      let mg = 0, mo = 0;
      for (let i = 0; i < n; i++) {
        polyTerms(xs[i], ys[i], deg, terms);
        let g = 0, o = 0;
        for (let t = 0; t < nt; t++) { g += A[t] * terms[t]; o += B[t] * terms[t]; }
        gain[i] = Math.max(0.2, g); off[i] = o; mg += gain[i]; mo += o;
      }
      mg /= n; mo /= n;
      for (let i = 0; i < n; i++) { gain[i] /= mg; off[i] -= mo; }
      for (const c of centers) for (let ch = 0; ch < 3; ch++) c[ch] = c[ch] * mg + mo;
    }
    // order by luma (lightest first)
    const order = [0, 1, 2, 3].sort((p, q) => {
      const lp = 0.299 * centers[p][0] + 0.587 * centers[p][1] + 0.114 * centers[p][2];
      const lq = 0.299 * centers[q][0] + 0.587 * centers[q][1] + 0.114 * centers[q][2];
      return lq - lp;
    });
    const remap = new Uint8Array(4); order.forEach((k, r) => { remap[k] = r; });
    const out = new Uint8Array(n), conf = new Float32Array(n);
    let sse = 0;
    for (let i = 0; i < n; i++) { out[i] = remap[labels[i]]; conf[i] = 1 - Math.sqrt(d1[i] / Math.max(1e-9, d2[i])); sse += d1[i]; }
    return { labels: out, centers: order.map(k => centers[k]), conf, gain, off, sse };
  }

  // 3x3 helpers
  function inv3(m) {
    const [a, b, c, d, e, f, g, h, i] = m;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-12) return null;
    return { inv: [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det], det };
  }

