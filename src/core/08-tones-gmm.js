  // GMM-style classifier with smooth spatial gain/offset field (bilinear spline, G x G nodes)
  function classifyGMM(rgb, nu, nv, opt) {
    opt = opt || {};
    const n = nu * nv, G = opt.grid || 5, nn = G * G;
    const valid = opt.valid || null;
    let init = null;
    // optional starting illumination: the first grouping is made on colours divided by it, and the field starts from it
    const gI = opt.gainInit || null;
    let rgbI = rgb;
    if (gI) { rgbI = new Float32Array(rgb.length); for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) rgbI[i * 3 + ch] = rgb[i * 3 + ch] / gI[i]; }
    if (opt.init) init = classify4(rgbI, nu, nv, { deg: 1, iters: 4, valid, init: opt.init });
    for (const initMode of (opt.init ? [] : ['otsu', 'kpp'])) {
      const c = classify4(rgbI, nu, nv, { deg: 1, iters: 6, valid, initMode });
      // penalize degenerate solutions where two centres nearly coincide
      let minD = 1e18;
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) minD = Math.min(minD, (c.centers[a][0] - c.centers[b][0]) ** 2 + (c.centers[a][1] - c.centers[b][1]) ** 2 + (c.centers[a][2] - c.centers[b][2]) ** 2);
      c.obj = c.sse * (1 + 400 / (minD + 1));
      if (!init || c.obj < init.obj) init = c;
    }
    // spline weights per cell
    const wIdx = new Int32Array(n * 4), wVal = new Float32Array(n * 4);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const x = (i + 0.5) / nu * (G - 1), y = (j + 0.5) / nv * (G - 1);
      const xi = Math.min(G - 2, Math.floor(x)), yi = Math.min(G - 2, Math.floor(y)), fx = x - xi, fy = y - yi;
      const c = (j * nu + i) * 4;
      wIdx[c] = yi * G + xi; wVal[c] = (1 - fx) * (1 - fy);
      wIdx[c + 1] = yi * G + xi + 1; wVal[c + 1] = fx * (1 - fy);
      wIdx[c + 2] = (yi + 1) * G + xi; wVal[c + 2] = (1 - fx) * fy;
      wIdx[c + 3] = (yi + 1) * G + xi + 1; wVal[c + 3] = fx * fy;
    }
    const gN = new Float64Array(nn).fill(1), oN = new Float64Array(nn).fill(0);
    const gain = new Float32Array(n), off = new Float32Array(n);
    const evalField = () => {
      for (let i = 0; i < n; i++) {
        let g = 0, o = 0;
        for (let k = 0; k < 4; k++) { const q = wIdx[i * 4 + k], w = wVal[i * 4 + k]; g += w * gN[q]; o += w * oN[q]; }
        gain[i] = Math.max(0.15, g); off[i] = o;
      }
    };
    evalField();
    // start from classify4's polynomial field (on top of the starting illumination, if any)
    for (let i = 0; i < n; i++) { const g0 = gI ? gI[i] : 1; gain[i] = init.gain[i] * g0; off[i] = init.off[i] * g0; }
    let fieldFromInit = true;
    const labels = new Uint8Array(n);
    for (let i = 0; i < n; i++) labels[i] = init.labels[i];
    let mus = init.centers.map(c => c.slice());
    let covs = mus.map(() => [100, 0, 0, 0, 100, 0, 0, 0, 100]);
    const prior = [0.25, 0.25, 0.25, 0.25];
    const x = new Float32Array(n * 3);
    const score = new Float32Array(n * 4), best = new Float64Array(n), bk = new Uint8Array(n);
    const iters = opt.iters || 10;
    const lamSmooth = opt.smooth != null ? opt.smooth : 4.0;
    for (let it = 0; it < iters; it++) {
      // corrected colors
      for (let i = 0, j = 0; i < n; i++, j += 3) { const o = off[i], g = gain[i]; x[j] = (rgb[j] - o) / g; x[j + 1] = (rgb[j + 1] - o) / g; x[j + 2] = (rgb[j + 2] - o) / g; }
      // M-step for class params (from current labels)
      const cnt = [0, 0, 0, 0], sm = [0, 1, 2, 3].map(() => new Float64Array(3)), sq = [0, 1, 2, 3].map(() => new Float64Array(9));
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        if (valid && !valid[i]) continue;
        const k = labels[i], s1 = sm[k], s2 = sq[k], x0 = x[j], x1 = x[j + 1], x2 = x[j + 2];
        cnt[k]++; s1[0] += x0; s1[1] += x1; s1[2] += x2;
        s2[0] += x0 * x0; s2[1] += x0 * x1; s2[2] += x0 * x2; s2[4] += x1 * x1; s2[5] += x1 * x2; s2[8] += x2 * x2;
      }
      for (const q of sq) { q[3] = q[1]; q[6] = q[2]; q[7] = q[5]; }
      let tot = cnt.reduce((p, q) => p + q, 0);
      for (let k = 0; k < 4; k++) {
        if (cnt[k] < 8) continue;
        mus[k] = Array.from(sm[k], (v) => v / cnt[k]);
        const C = new Array(9);
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a * 3 + b] = sq[k][a * 3 + b] / cnt[k] - mus[k][a] * mus[k][b];
        for (let a = 0; a < 3; a++) C[a * 4] += 4; // floor
        covs[k] = C;
        prior[k] = Math.max(0.02, cnt[k] / tot);
      }
      // pull each tone's spread toward the shared one: a very tight tone (pure black) would otherwise lose cells that are
      // clearly nearer to it, such as one-pixel black lines brightened a little by blur, to a wide neighbouring tone
      if (TUNE.pool > 0) {
        const Cp = new Array(9).fill(0);
        let cw = 0;
        for (let k = 0; k < 4; k++) { if (cnt[k] < 8) continue; for (let e = 0; e < 9; e++) Cp[e] += cnt[k] * covs[k][e]; cw += cnt[k]; }
        if (cw > 0) for (let k = 0; k < 4; k++) covs[k] = covs[k].map((v, e) => (1 - TUNE.pool) * v + TUNE.pool * Cp[e] / cw);
      }
      // E-step (hard)
      const ic = covs.map(C => inv3(C) || { inv: [0.01, 0, 0, 0, 0.01, 0, 0, 0, 0.01], det: 1e6 });
      let changed = 0;
      const lpri = prior.map(p => Math.log(p)), ldet = ic.map(c => 0.5 * Math.log(Math.max(1e-9, c.det)));
      best.fill(-1e30); bk.fill(0);
      for (let k = 0; k < 4; k++) {
        const [u0, u1, u2] = mus[k], [a0, a1, a2, a3, a4, a5, a6, a7, a8] = ic[k].inv, dk = ldet[k], pk = lpri[k];
        for (let i = 0, j = 0; i < n; i++, j += 3) {
          const d0 = x[j] - u0, d1 = x[j + 1] - u1, d2 = x[j + 2] - u2;
          const s = -0.5 * (d0 * (a0 * d0 + a1 * d1 + a2 * d2) + d1 * (a3 * d0 + a4 * d1 + a5 * d2) + d2 * (a6 * d0 + a7 * d1 + a8 * d2)) - dk + pk;
          score[i * 4 + k] = s;
          if (s > best[i]) { best[i] = s; bk[i] = k; }
        }
      }
      for (let i = 0; i < n; i++) if (labels[i] !== bk[i]) { changed++; labels[i] = bk[i]; }
      if (it === iters - 1 || (it >= 4 && changed < n * 0.0005)) break;
      // field update: rgb_i ~ g_i * mu_k + o_i  (per channel), spline nodes, smoothness prior
      const m = 2 * nn, N = new Float64Array(m * m), r = new Float64Array(m);
      for (let i = 0; i < n; i++) {
        if (valid && !valid[i]) continue;
        // skip ambiguous cells
        const k = labels[i];
        let s2 = -1e30;
        for (let q = 0; q < 4; q++) if (q !== k && score[i * 4 + q] > s2) s2 = score[i * 4 + q];
        if (score[i * 4 + k] - s2 < 1.0) continue;
        // channel sums: rgb ~ g*mu + o  ->  normal equations need sum(mu^2), sum(mu), 3, sum(mu*y), sum(y)
        const mu = mus[k];
        const y0 = rgb[i * 3], y1 = rgb[i * 3 + 1], y2 = rgb[i * 3 + 2];
        const smm = mu[0] * mu[0] + mu[1] * mu[1] + mu[2] * mu[2], sm = mu[0] + mu[1] + mu[2];
        const smy = mu[0] * y0 + mu[1] * y1 + mu[2] * y2, sy = y0 + y1 + y2;
        const c = 4 * i, w0 = wVal[c], w1 = wVal[c + 1], w2 = wVal[c + 2], w3 = wVal[c + 3], q0 = wIdx[c], q1 = q0 + 1, q2 = q0 + G, q3 = q2 + 1;
        for (let p = 0; p < 4; p++) {
          const qp = wIdx[c + p], wp = wVal[c + p], g = qp * m, o = g + nn, a = wp * smm, b = wp * sm;
          r[qp] += wp * smy; r[nn + qp] += wp * sy;
          N[g + q0] += w0 * a; N[g + q1] += w1 * a; N[g + q2] += w2 * a; N[g + q3] += w3 * a;
          N[o + q0] += w0 * b; N[o + q1] += w1 * b; N[o + q2] += w2 * b; N[o + q3] += w3 * b;
          const e = (nn + qp) * m + nn;
          N[e + q0] += w0 * wp * 3; N[e + q1] += w1 * wp * 3; N[e + q2] += w2 * wp * 3; N[e + q3] += w3 * wp * 3;
        }
      }
      for (let a = 0; a < nn; a++) for (let b = 0; b < nn; b++) N[(nn + a) * m + b] = N[b * m + nn + a]; // (symmetric)
      // smoothness (graph laplacian) on gain (scaled by mean level^2) and offset
      const lvl = (mus[0][0] + mus[0][1] + mus[0][2]) / 3;
      const cellsPerNode = n / nn;
      const lg = lamSmooth * cellsPerNode * lvl * lvl * 0.05, lo = lamSmooth * cellsPerNode * 0.05;
      for (let yy = 0; yy < G; yy++) for (let xx = 0; xx < G; xx++) {
        const a = yy * G + xx;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (xx + dx >= G || yy + dy >= G) continue;
          const b = (yy + dy) * G + xx + dx;
          N[a * m + a] += lg; N[b * m + b] += lg; N[a * m + b] -= lg; N[b * m + a] -= lg;
          const A2 = nn + a, B2 = nn + b;
          N[A2 * m + A2] += lo; N[B2 * m + B2] += lo; N[A2 * m + B2] -= lo; N[B2 * m + A2] -= lo;
        }
        // weak prior to g=1, o=0
        N[a * m + a] += 1e-3 * lg; r[a] += 1e-3 * lg * 1;
        N[(nn + a) * m + nn + a] += 1e-3 * lo;
      }
      const sol = solveLin(Array.from(N), Array.from(r), m);
      if (!sol) continue;
      for (let q = 0; q < nn; q++) { gN[q] = sol[q]; oN[q] = sol[nn + q]; }
      evalField();
      // normalize: mean gain 1, mean offset 0; fold into mus
      let mg = 0, mo = 0;
      for (let i = 0; i < n; i++) { mg += gain[i]; mo += off[i]; }
      mg /= n; mo /= n;
      for (let i = 0; i < n; i++) { gain[i] /= mg; off[i] -= mo; }
      for (let q = 0; q < nn; q++) { gN[q] /= mg; oN[q] -= mo; }
      fieldFromInit = false;
    }
    const order = [0, 1, 2, 3].sort((p, q) => (mus[q][0] * 0.299 + mus[q][1] * 0.587 + mus[q][2] * 0.114) - (mus[p][0] * 0.299 + mus[p][1] * 0.587 + mus[p][2] * 0.114));
    const remap = new Uint8Array(4); order.forEach((k, rr) => { remap[k] = rr; });
    const out = new Uint8Array(n), conf = new Float32Array(n);
    let ll = 0;
    for (let i = 0; i < n; i++) {
      const k = labels[i];
      let s2 = -1e30;
      for (let q = 0; q < 4; q++) if (q !== k && score[i * 4 + q] > s2) s2 = score[i * 4 + q];
      out[i] = remap[k];
      conf[i] = 1 - Math.exp(-(score[i * 4 + k] - s2)); // ~ probability margin
      if (!valid || valid[i]) ll += score[i * 4 + k];
    }
    return { labels: out, centers: order.map(k => mus[k]), covs: order.map(k => covs[k]), conf, gain, off, ll };
  }

  // How bright the lightest shade is across the screen: the 90th percentile of the cell brightness in overlapping blocks,
  // fitted with a smooth quadratic surface (robustly, so blocks without any light cell do not pull it down). Returned as a
  // relative gain per cell (mean 1), with its range max / min. On a reflective screen lit from one side the light falls
  // off smoothly across it, and grouping the cells by colour alone mixes the lightest shade in shadow with the next one.
  function lightEnvelope(rgb, nu, nv) {
    const n = nu * nv, Y = new Float32Array(n);
    for (let i = 0; i < n; i++) Y[i] = 0.299 * rgb[3 * i] + 0.587 * rgb[3 * i + 1] + 0.114 * rgb[3 * i + 2];
    // level of the light cells in windows every 8 cells: the median of the cells brighter than halfway between the
    // window's dark and bright ends (a high percentile would lean towards the brighter side of a window in a gradient)
    const B = 8, R = TUNE.envWin, pts = [];
    for (let by = B / 2; by < nv; by += B) for (let bx = B / 2; bx < nu; bx += B) {
      const vals = [];
      for (let y = Math.max(0, by - R); y < Math.min(nv, by + R); y++) for (let x = Math.max(0, bx - R); x < Math.min(nu, bx + R); x++) vals.push(Y[y * nu + x]);
      vals.sort((p, q) => p - q);
      const lo = vals[Math.floor(0.1 * (vals.length - 1))], hi = vals[Math.floor(0.95 * (vals.length - 1))], mid = (lo + hi) / 2;
      const light = vals.filter((v) => v >= mid);
      if (light.length < 0.1 * vals.length) continue;
      pts.push({ x: bx, y: by, v: Math.log(light[light.length >> 1] + 4) });
    }
    if (pts.length < 12) return null;
    // smooth surface: bilinear spline on a G x G grid with a curvature penalty (free to keep sloping at the borders),
    // refitted robustly
    const G = 6, nn = G * G;
    const nodes = (x, y, idx, wt) => {
      const fx0 = Math.min(G - 1.000001, Math.max(0, (x + 0.5) / nu * (G - 1))), fy0 = Math.min(G - 1.000001, Math.max(0, (y + 0.5) / nv * (G - 1)));
      const xi = Math.floor(fx0), yi = Math.floor(fy0), fx = fx0 - xi, fy = fy0 - yi;
      idx[0] = yi * G + xi; idx[1] = idx[0] + 1; idx[2] = idx[0] + G; idx[3] = idx[2] + 1;
      wt[0] = (1 - fx) * (1 - fy); wt[1] = fx * (1 - fy); wt[2] = (1 - fx) * fy; wt[3] = fx * fy;
    };
    const idx = new Int32Array(4), wt = new Float64Array(4);
    let sol = null, wts = pts.map(() => 1);
    for (let it = 0; it < 6; it++) {
      const N = new Array(nn * nn).fill(0), r = new Array(nn).fill(0);
      let sw = 0;
      pts.forEach((p, k) => {
        nodes(p.x, p.y, idx, wt);
        for (let a2 = 0; a2 < 4; a2++) { r[idx[a2]] += wts[k] * wt[a2] * p.v; for (let c = 0; c < 4; c++) N[idx[a2] * nn + idx[c]] += wts[k] * wt[a2] * wt[c]; }
        sw += wts[k];
      });
      const lam = TUNE.envSmooth * sw / nn;
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        const a2 = y * G + x;
        N[a2 * nn + a2] += 1e-6;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (x + 2 * dx >= G || y + 2 * dy >= G) continue;
          const q = [a2, (y + dy) * G + x + dx, (y + 2 * dy) * G + x + 2 * dx], c3 = [1, -2, 1];
          for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) N[q[u] * nn + q[v]] += lam * c3[u] * c3[v];
        }
      }
      const s2 = solveLin(N, r, nn);
      if (!s2) break;
      sol = s2;
      // blocks far from the surface (no light cell in them, or glare) weigh little
      wts = pts.map((p) => { nodes(p.x, p.y, idx, wt); let f = 0; for (let a2 = 0; a2 < 4; a2++) f += wt[a2] * sol[idx[a2]]; return tukey(p.v - f, TUNE.envRobust); });
    }
    if (!sol) return null;
    const gain = new Float32Array(n);
    let sum = 0, gmin = 1e9, gmax = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      nodes(i, j, idx, wt);
      let f = 0; for (let a2 = 0; a2 < 4; a2++) f += wt[a2] * sol[idx[a2]];
      const g = Math.exp(f); gain[j * nu + i] = g; sum += g;
    }
    const mean = sum / n;
    for (let i = 0; i < n; i++) { gain[i] /= mean; gmin = Math.min(gmin, gain[i]); gmax = Math.max(gmax, gain[i]); }
    return { gain, range: gmax / Math.max(1e-6, gmin) };
  }

