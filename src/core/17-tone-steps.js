  // ---------------------------------------------------------------- tones and light read together
  // Almost all the noise in the cells of a photo is not noise: every row and every column of an LCD has its own brightness
  // (and it drifts slowly along the line), the light falls unevenly, and each pixel takes in a little of its neighbours.
  // Grouping colours cannot tell that from the shades. Here a cell's colour is taken to be
  //     gain * (own shade + what comes in from the 8 neighbours) + smooth light + its row's term + its column's term
  // and everything is worked out together, starting from a rough reading and improving labels and light in turns. Then
  // the steps between neighbouring cells decide (belief propagation): what is left of the light is nearly the same in two
  // cells side by side, so the step between them says how many shades apart they are, even under a reflection.

  // Solve A x = B for q right sides at once (A symmetric and positive, m x m; both are overwritten)
  function cholSolve(A, B, m, q) {
    for (let j = 0; j < m; j++) {
      let s = A[j * m + j];
      for (let k = 0; k < j; k++) s -= A[j * m + k] * A[j * m + k];
      const d = A[j * m + j] = Math.sqrt(Math.max(s, 1e-12));
      for (let i = j + 1; i < m; i++) { let t = A[i * m + j]; for (let k = 0; k < j; k++) t -= A[i * m + k] * A[j * m + k]; A[i * m + j] = t / d; }
    }
    for (let c = 0; c < q; c++) {
      for (let i = 0; i < m; i++) { let t = B[i * q + c]; for (let k = 0; k < i; k++) t -= A[i * m + k] * B[k * q + c]; B[i * q + c] = t / A[i * m + i]; }
      for (let i = m - 1; i >= 0; i--) { let t = B[i * q + c]; for (let k = i + 1; k < m; k++) t -= A[k * m + i] * B[k * q + c]; B[i * q + c] = t / A[i * m + i]; }
    }
    return B;
  }

  // Bilinear surfaces on G x G nodes over nu x nv cells. fit: the smooth surface nearest to the q columns of Y (weights W)
  const splineCache = {};
  function splineOf(nu, nv, G) {
    const key = [nu, nv, G].join();
    if (splineCache[key]) return splineCache[key];
    const n = nu * nv, idx = new Int32Array(4 * n), val = new Float32Array(4 * n), m = G * G;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const x = (i + 0.5) / nu * (G - 1), y = (j + 0.5) / nv * (G - 1), a = Math.min(G - 2, x | 0), b = Math.min(G - 2, y | 0), fx = x - a, fy = y - b, c = 4 * (j * nu + i);
      idx[c] = b * G + a; idx[c + 1] = b * G + a + 1; idx[c + 2] = (b + 1) * G + a; idx[c + 3] = (b + 1) * G + a + 1;
      val[c] = (1 - fx) * (1 - fy); val[c + 1] = fx * (1 - fy); val[c + 2] = (1 - fx) * fy; val[c + 3] = fx * fy;
    }
    const fit = (W, Y, q, lam, out) => {
      const A = new Float64Array(m * m), B = new Float64Array(m * q);
      let sw = 0;
      for (let i = 0; i < n; i++) {
        const w = W[i], c = 4 * i;
        sw += w;
        for (let p = 0; p < 4; p++) {
          const a = idx[c + p], v = w * val[c + p];
          for (let r = 0; r < 4; r++) A[a * m + idx[c + r]] += v * val[c + r];
          for (let k = 0; k < q; k++) B[a * q + k] += v * Y[i * q + k];
        }
      }
      const l = lam * sw / m; // neighbouring nodes pull towards each other
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        const a = y * G + x;
        A[a * m + a] += 1e-3 * l;
        for (const b of [x + 1 < G ? a + 1 : -1, y + 1 < G ? a + G : -1]) if (b >= 0) { A[a * m + a] += l; A[b * m + b] += l; A[a * m + b] -= l; A[b * m + a] -= l; }
      }
      cholSolve(A, B, m, q);
      for (let i = 0; i < n; i++) for (let k = 0; k < q; k++) { let s = 0; for (let p = 0; p < 4; p++) s += val[4 * i + p] * B[idx[4 * i + p] * q + k]; out[i * q + k] = s; }
      return out;
    };
    return (splineCache[key] = { fit });
  }

  // The term of every row (axis 0) or column (1): at each cell, the mean of E along its line, with weights w that halve
  // every few cells, pulled to zero by lam cells of nothing. What changes slowly from line to line is then taken away: a
  // band of the picture is not a line of the screen.
  function lineTerm(E, w, nu, nv, axis, reach, lam, across, out) {
    const n = 3 * nu * nv, along = Math.exp(-1 / reach), over = Math.exp(-1 / across), F = new Float64Array(4 * Math.max(nu, nv));
    const run = (A, W, a, st, sl, N, L, l0, put) => {
      for (let l = 0; l < L; l++) {
        let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
        for (let k = 0, c = l * sl; k < N; k++, c += st) { const q = W ? W[c] : 1, f = 4 * k, e = 3 * c; F[f] = s0; F[f + 1] = s1; F[f + 2] = s2; F[f + 3] = s3; s0 = a * (s0 + q); s1 = a * (s1 + q * A[e]); s2 = a * (s2 + q * A[e + 1]); s3 = a * (s3 + q * A[e + 2]); }
        s0 = s1 = s2 = s3 = 0;
        for (let k = N - 1, c = l * sl + (N - 1) * st; k >= 0; k--, c -= st) {
          const q = W ? W[c] : 1, f = 4 * k, e = 3 * c;
          s0 += q; s1 += q * A[e]; s2 += q * A[e + 1]; s3 += q * A[e + 2];
          const d = 1 / (s0 + F[f] + l0);
          put[e] = (s1 + F[f + 1]) * d; put[e + 1] = (s2 + F[f + 2]) * d; put[e + 2] = (s3 + F[f + 3]) * d;
          s0 *= a; s1 *= a; s2 *= a; s3 *= a;
        }
      }
    };
    if (axis) run(E, w, along, nu, 1, nv, nu, lam, out); else run(E, w, along, 1, nu, nu, nv, lam, out);
    const slow = new Float32Array(n);
    if (axis) run(out, null, over, 1, nu, nu, nv, 0, slow); else run(out, null, over, nu, 1, nv, nu, 0, slow);
    for (let i = 0; i < n; i++) out[i] -= slow[i];
  }

  // The colour of a photo is blurrier than its light: a phone's sensor sees a single colour in each of its pixels, and JPEG
  // usually keeps the colour at half the size. In the photos of the test bench a cell of the screen has from 7 to 9 tenths of
  // its own light, but only 2 or 3 of its own colour: the rest comes from up to two cells away. This is how to go from red,
  // green and blue to light and colour, as JPEG does but scaled so that even noise stays as it was, and back
  const LUMA = [0.4485, 0.8805, 0.171, -0.2708, -0.5316, 0.8024, 0.7634, -0.6393, -0.1241], LUMA_BACK = inv3(LUMA).inv;
  const turned = (A, M) => { const B = new Float32Array(A.length); for (let j = 0; j < A.length; j += 3) for (let c = 0; c < 3; c++) B[j + c] = M[3 * c] * A[j] + M[3 * c + 1] * A[j + 1] + M[3 * c + 2] * A[j + 2]; return B; };

  // One reading being worked out: labels and light over nu x nv cells of colour rgb. known: shade of the cells that are
  // known beforehand, such as those of the album frame (4: the lightest or the darkest; 255: unknown). hint: what each
  // shade costs in each cell according to something else (18-tone-net.js), 4 numbers per cell. blurry: with the light and the
  // colour apart (see LUMA), and the colour coming from further
  function toneModel(rgb, nu, nv, known, hint, blurry) {
    if (blurry) rgb = turned(rgb, LUMA);
    const o = TUNE.steps, n = nu * nv, n3 = 3 * n, lab = new Uint8Array(n), P = new Float32Array(4 * n), S = new Float32Array(4 * n), w = new Float32Array(n).fill(1), g = new Float32Array(n).fill(1);
    const smooth = new Float32Array(n3), row = new Float32Array(n3), col = new Float32Array(n3), leak = new Float32Array(n3), T = new Float32Array(n3), m1 = new Float32Array(n3), m2 = new Float32Array(n), R = new Float32Array(n3), self = [1, 1, 1];
    const base = splineOf(nu, nv, o.nodes);
    let mu = [null, null, null, null], covs, Cp, pri, IC;
    const start = (labels) => { for (let i = 0; i < n; i++) { const k = known && known[i] < 4 ? known[i] : known && known[i] === 4 && labels[i] < 4 ? (labels[i] < 2 ? 0 : 3) : labels[i]; lab[i] = k; for (let q = 0; q < 4; q++) P[4 * i + q] = k > 3 ? 0.25 : +(q === k); w[i] = k > 3 ? 0 : 1; } };
    // what comes into a cell from the ones around it, for each colour: from which ones, and how much from each
    const spots = (d) => { const l = []; for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) if (x || y) l.push([x, y]); return l; };
    const from = [1, o.blurReach, o.blurReach].map((d) => { const at = spots(blurry ? d : 1); return { at, far: at[at.length - 1][0], off: at.map(([x, y]) => y * nu + x), part: new Float64Array(at.length) }; });
    let leaking = false;
    const leakIn = (c) => {
      const { at, far, off, part } = from[c], Q = off.length, to = off.map((v) => 3 * v), inside = (v, m) => Math.min(m - 1, Math.max(0, v));
      for (let y = 0, i = 0, j = c; y < nv; y++) for (let x = 0; x < nu; x++, i++, j += 3) {
        let s = 0;
        if (x >= far && y >= far && x + far < nu && y + far < nv) for (let q = 0; q < Q; q++) s += part[q] * m1[j + to[q]];
        else for (let q = 0; q < Q; q++) s += part[q] * m1[3 * (inside(y + at[q][1], nv) * nu + inside(x + at[q][0], nu)) + c];
        leak[j] = g[i] * s;
      }
    };
    const measureLeaks = () => {
      for (let c = 0; c < 3; c++) {
        const { far, off, part } = from[c], Q = off.length, to = off.map((v) => 3 * v), M = new Float64Array(Q * Q), d = new Float64Array(Q);
        part.fill(0);
        for (let y = far; y + far < nv; y++) for (let x = far + ((3 * y) & 3); x + far < nu; x += 4) { // one cell in four is plenty
          const i = y * nu + x, j = 3 * i + c, gi = g[i], own = m1[j], e = rgb[j] - gi * own - smooth[j] - row[j] - col[j];
          for (let q = 0; q < Q; q++) d[q] = gi * (m1[j + to[q]] - own);
          for (let q = 0; q < Q; q++) { const z = w[i] * d[q]; if (!z) continue; part[q] += z * e; for (let r = 0; r <= q; r++) M[Q * q + r] += z * d[r]; }
        }
        let tr = 0;
        for (let q = 0; q < Q; q++) { tr += M[(Q + 1) * q] / Q; for (let r = 0; r < q; r++) M[Q * r + q] = M[Q * q + r]; }
        for (let q = 0; q < Q; q++) M[(Q + 1) * q] += o.leakLam * tr + 1e-6;
        cholSolve(M, part, Q, 1);
        const most = part.reduce((s, v) => s + Math.abs(v), 0), z0 = Math.min(1, (blurry && c ? o.blurMax : o.leakMax) / (most + 1e-9)); // never more than a part of the colour
        for (let q = 0; q < Q; q++) part[q] *= z0;
        self[c] = 1 - part.reduce((s, v) => s + v, 0);
        leakIn(c);
      }
      leaking = true;
    };
    // colour of each shade, given the light
    const shades = () => {
      if (blurry && leaking) return farShades();
      for (let k = 0; k < 4; k++) {
        const s = [0, 0, 0], d = [1e-6, 1e-6, 1e-6];
        for (let i = 0; i < n; i++) { const p = P[4 * i + k] * w[i]; if (p < 1e-4) continue; for (let c = 0; c < 3; c++) { const q = g[i] * self[c]; d[c] += p * q * q; s[c] += p * q * (rgb[3 * i + c] - T[3 * i + c]); } }
        if (d[0] > 2 || !mu[k]) mu[k] = s.map((v, c) => v / d[c]);
      }
    };
    // the same when little of a cell's colour is its own: the four shades at once, each of them wherever it reaches
    const farShades = () => {
      for (let c = 0; c < 3; c++) {
        const { far, off, part } = from[c], Q = off.length, A = new Float64Array(16), b = new Float64Array(4), much = [0, 0, 0, 0];
        for (let y = far; y + far < nv; y++) for (let x = far; x + far < nu; x++) {
          const i = y * nu + x, j = 3 * i + c, p = w[i] * g[i], e = rgb[j] - smooth[j] - row[j] - col[j];
          much[0] = much[1] = much[2] = much[3] = 0; much[lab[i] & 3] = self[c];
          for (let q = 0; q < Q; q++) much[lab[i + off[q]] & 3] += part[q];
          for (let k = 0; k < 4; k++) { const z = p * much[k]; if (!z) continue; b[k] += z * e; for (let r = 0; r < 4; r++) A[4 * k + r] += z * g[i] * much[r]; }
        }
        const pull = 1e-4 * (A[0] + A[5] + A[10] + A[15]) / 4 + 1e-6; // (a shade that is hardly there stays where it was)
        for (let k = 0; k < 4; k++) { A[5 * k] += pull; b[k] += pull * mu[k][c]; }
        cholSolve(A, b, 4, 1);
        for (let k = 0; k < 4; k++) mu[k][c] = b[k];
        for (let i = 0, j = c; i < n; i++, j += 3) m1[j] = b[lab[i] & 3];
        leakIn(c);
      }
      for (let i = 0; i < n3; i++) T[i] = smooth[i] + row[i] + col[i] + leak[i];
    };
    // spread of the errors: a covariance per shade, half its own and half everyone's
    const spread = () => {
      const C = [0, 1, 2, 3].map(() => new Float64Array(9)), cnt = [0, 0, 0, 0];
      Cp = new Float64Array(9);
      for (let k = 0; k < 4; k++) {
        const D = C[k], [a0, a1, a2] = mu[k].map((v, c) => v * self[c]);
        for (let i = 0, j = 0; i < n; i++, j += 3) { const p = P[4 * i + k] * w[i]; if (p < 1e-3) continue; const e0 = rgb[j] - g[i] * a0 - T[j], e1 = rgb[j + 1] - g[i] * a1 - T[j + 1], e2 = rgb[j + 2] - g[i] * a2 - T[j + 2], p0 = p * e0, p1 = p * e1; cnt[k] += p; D[0] += p0 * e0; D[1] += p0 * e1; D[2] += p0 * e2; D[4] += p1 * e1; D[5] += p1 * e2; D[8] += p * e2 * e2; }
        D[3] = D[1]; D[6] = D[2]; D[7] = D[5];
      }
      const tot = cnt[0] + cnt[1] + cnt[2] + cnt[3] + 1e-9;
      for (let e = 0; e < 9; e++) Cp[e] = (C[0][e] + C[1][e] + C[2][e] + C[3][e]) / tot + (e % 4 ? 0 : o.floor);
      covs = C.map((D, k) => Array.from(D, (v, e) => (cnt[k] < 8 ? Cp[e] : 0.5 * (v / cnt[k] + (e % 4 ? 0 : o.floor)) + 0.5 * Cp[e])));
      pri = cnt.map((c) => Math.max(0.02, c / tot)); IC = covs.map(inv3);
    };
    // how likely each shade is in each cell, and from that the labels (soft in P, the best in lab)
    const label = () => {
      for (let k = 0; k < 4; k++) {
        const M = IC[k].inv, [a0, a1, a2] = mu[k].map((v, c) => v * self[c]), l0 = Math.log(pri[k]) - 0.5 * Math.log(IC[k].det);
        for (let i = 0, j = 0; i < n; i++, j += 3) { const e0 = rgb[j] - g[i] * a0 - T[j], e1 = rgb[j + 1] - g[i] * a1 - T[j + 1], e2 = rgb[j + 2] - g[i] * a2 - T[j + 2]; S[4 * i + k] = l0 - 0.5 * (e0 * (M[0] * e0 + 2 * M[1] * e1 + 2 * M[2] * e2) + e1 * (M[4] * e1 + 2 * M[5] * e2) + e2 * M[8] * e2); }
      }
      choose(hint ? S.map((s, i) => s - hint[i]) : S);
    };
    const choose = (A) => {
      for (let i = 0; i < n; i++) {
        const c = 4 * i;
        if (known && known[i] < 4) continue;
        if (known && known[i] === 4) A[c + 1] = A[c + 2] = -1e30;
        let m = A[c], b = 0; for (let k = 1; k < 4; k++) if (A[c + k] > m) { m = A[c + k]; b = k; }
        let s = 0; for (let k = 0; k < 4; k++) s += P[c + k] = Math.exp(A[c + k] - m);
        for (let k = 0; k < 4; k++) P[c + k] /= s;
        lab[i] = b;
      }
    };
    // what lights the cells, given their shades: leaks from the neighbours, smooth light, rows, columns and gain
    const light = (leaks) => {
      const I = inv3(Array.from(Cp)).inv;
      m1.fill(0); m2.fill(0);
      for (let k = 0; k < 4; k++) { const [a0, a1, a2] = mu[k], q = a0 * a0 + a1 * a1 + a2 * a2; for (let i = 0, j = 0; i < n; i++, j += 3) { const p = P[4 * i + k]; if (p < 1e-4) continue; m1[j] += p * a0; m1[j + 1] += p * a1; m1[j + 2] += p * a2; m2[i] += p * q; } }
      for (let i = 0, j = 0; i < n; i++, j += 3) { // cells that nothing explains (dust, glare) count less
        const e0 = rgb[j] - g[i] * self[0] * m1[j] - T[j], e1 = rgb[j + 1] - g[i] * self[1] * m1[j + 1] - T[j + 1], e2 = rgb[j + 2] - g[i] * self[2] * m1[j + 2] - T[j + 2];
        w[i] = 1 / (1 + Math.max(0, e0 * (I[0] * e0 + 2 * I[1] * e1 + 2 * I[2] * e2) + e1 * (I[4] * e1 + 2 * I[5] * e2) + e2 * I[8] * e2 - o.tail) / o.tail);
      }
      if (leaks) measureLeaks();
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) R[3 * i + c] = rgb[3 * i + c] - g[i] * self[c] * m1[3 * i + c] - leak[3 * i + c] - row[3 * i + c] - col[3 * i + c];
      base.fit(w, R, 3, o.lam, smooth);
      for (let i = 0; i < n3; i++) R[i] += row[i] - smooth[i];
      lineTerm(R, w, nu, nv, 0, o.along, o.lineLam, o.across, row);
      for (let i = 0; i < n3; i++) R[i] += col[i] - row[i];
      lineTerm(R, w, nu, nv, 1, o.along, o.lineLam, o.across, col);
      for (let i = 0; i < n3; i++) T[i] = smooth[i] + row[i] + col[i] + leak[i];
      const W = new Float32Array(n), Y = new Float32Array(n), mo = [0, 0, 0];
      for (let i = 0, j = 0; i < n; i++, j += 3) { W[i] = w[i] * m2[i]; Y[i] = ((rgb[j] - T[j]) * self[0] * m1[j] + (rgb[j + 1] - T[j + 1]) * self[1] * m1[j + 1] + (rgb[j + 2] - T[j + 2]) * self[2] * m1[j + 2]) / Math.max(1, m2[i]); }
      base.fit(W, Y, 1, o.lam, g);
      let mg = 0; for (let i = 0; i < n; i++) { g[i] = Math.max(0.15, g[i]); mg += g[i] / n; for (let c = 0; c < 3; c++) mo[c] += smooth[3 * i + c] / n; }
      for (let i = 0; i < n; i++) { g[i] /= mg; for (let c = 0; c < 3; c++) { smooth[3 * i + c] -= mo[c]; T[3 * i + c] -= mo[c]; } }
    };
    const turns = (count, hold) => { for (let t = 0; t < count; t++) { shades(); spread(); if (!hold) label(); light(true); } shades(); spread(); };
    // mean log-likelihood of the labels as they are, with this light
    const fitness = () => { let s = 0, m = 0; for (let i = 0; i < n; i++) { if (known && known[i] < 4) continue; s += S[4 * i + lab[i]]; m++; } return s / Math.max(1, m); };

    // how strong the light has to be: a reading that needs more of it is less likely
    const lightSize = () => { const [a, b, c] = [smooth, row, col].map((v) => (blurry ? turned(v, LUMA_BACK) : v)); let s = 0; for (let i = 0; i < n3; i++) s += a[i] * a[i] + b[i] * b[i] + c[i] * c[i]; return Math.sqrt(s / n3); };

    // ---- the steps between neighbours. The errors that are left are alike in neighbouring cells: bh and bv, measured, say how
    // much of a cell's error its neighbours in the row and in the column tell, and C the spread of what they do not tell.
    let bh = 0, bv = 0, C = null, energy = 0;
    const E = new Float32Array(n3), Z = new Float32Array(12 * n), VH = new Float32Array(16 * n), VV = new Float32Array(16 * n), U = new Float32Array(4 * n), M4 = [0, 1, 2, 3].map(() => new Float32Array(4 * n)), bel = new Float32Array(4 * n);
    const alike = () => {
      for (let i = 0; i < n; i++) { const m = mu[lab[i]]; for (let c = 0; c < 3; c++) E[3 * i + c] = rgb[3 * i + c] - g[i] * self[c] * m[c] - T[3 * i + c]; }
      if (!C) C = Array.from(Cp);
      const e = [0, 0, 0], h = [0, 0, 0], v = [0, 0, 0], r = [0, 0, 0];
      for (let t = 0; t < 3; t++) {
        const I = inv3(C).inv, D = new Float64Array(9), f = (x, y) => x[0] * (I[0] * y[0] + I[1] * y[1] + I[2] * y[2]) + x[1] * (I[3] * y[0] + I[4] * y[1] + I[5] * y[2]) + x[2] * (I[6] * y[0] + I[7] * y[1] + I[8] * y[2]);
        let hh = 1e-6, hv = 0, vv = 1e-6, eh = 0, ev = 0, sw = 0;
        for (let y = 1; y + 1 < nv; y++) for (let x = 1 + (y & 1); x + 1 < nu; x += 2) {
          const j = 3 * (y * nu + x);
          for (let c = 0; c < 3; c++) { e[c] = E[j + c]; h[c] = E[j - 3 + c] + E[j + 3 + c]; v[c] = E[j - 3 * nu + c] + E[j + 3 * nu + c]; r[c] = e[c] - bh * h[c] - bv * v[c]; }
          const q = f(r, r), z = q < 8 ? 1 : 8 / q;
          sw += z; hh += z * f(h, h); hv += z * f(h, v); vv += z * f(v, v); eh += z * f(h, e); ev += z * f(v, e);
          for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) D[3 * a + b] += z * r[a] * r[b];
        }
        const det = hh * vv - hv * hv;
        bh = Math.max(0, (vv * eh - hv * ev) / det); bv = Math.max(0, (hh * ev - hv * eh) / det);
        const k = Math.min(1, o.alikeMax / (bh + bv + 1e-9)); bh *= k; bv *= k;
        C = Array.from(D, (x, a) => 1.1 * x / sw + (a % 4 ? 0 : o.stepFloor));
      }
    };
    const steps = (fixed) => {
      alike();
      // errors of every cell with every shade, in units of C (whitened)
      const a = Math.sqrt(C[0]), b = C[3] / a, c = C[6] / a, d = Math.sqrt(Math.max(1e-9, C[4] - b * b)), e = (C[7] - b * c) / d, f = Math.sqrt(Math.max(1e-9, C[8] - c * c - e * e));
      const own = 0.5 * (1 - 2 * bh - 2 * bv), capH = 4 * o.cap * bh, capV = 4 * o.cap * bv;
      for (let k = 0; k < 4; k++) {
        const [a0, a1, a2] = mu[k].map((v, q) => v * self[q]);
        for (let i = 0, j = 0, z = 3 * k; i < n; i++, j += 3, z += 12) { const x = (rgb[j] - g[i] * a0 - T[j]) / a, y = (rgb[j + 1] - g[i] * a1 - T[j + 1] - b * x) / d; Z[z] = x; Z[z + 1] = y; Z[z + 2] = (rgb[j + 2] - g[i] * a2 - T[j + 2] - c * x - e * y) / f; }
      }
      for (let i = 0; i < n; i++) {
        if (known && known[i] < 4) { for (let k = 0; k < 4; k++) U[4 * i + k] = k === known[i] ? 0 : 50; continue; }
        let m = -1e30; for (let k = 0; k < 4; k++) m = Math.max(m, S[4 * i + k]);
        for (let k = 0; k < 4; k++) { const z = 12 * i + 3 * k; U[4 * i + k] = o.unary * Math.min(14, m - S[4 * i + k]) + Math.min(o.cap, own * (Z[z] * Z[z] + Z[z + 1] * Z[z + 1] + Z[z + 2] * Z[z + 2])); }
        if (hint) for (let k = 0; k < 4; k++) U[4 * i + k] += hint[4 * i + k];
        if (known && known[i] === 4) U[4 * i + 1] = U[4 * i + 2] = 50;
      }
      const pair = (i, j, beta, cap, V) => { for (let p = 0, v = 16 * i; p < 4; p++) { const x = 12 * i + 3 * p, z0 = Z[x], z1 = Z[x + 1], z2 = Z[x + 2]; for (let q = 0, y = 12 * j; q < 4; q++, y += 3, v++) { const d0 = z0 - Z[y], d1 = z1 - Z[y + 1], d2 = z2 - Z[y + 2], s = 0.5 * beta * (d0 * d0 + d1 * d1 + d2 * d2); V[v] = s < cap ? s : cap; } } };
      for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const i = y * nu + x; if (x + 1 < nu) pair(i, i + 1, bh, capH, VH); if (y + 1 < nv) pair(i, i + nu, bv, capV, VV); }
      for (const m of M4) m.fill(0);
      const [ML, MR, MU, MD] = M4;
      // message from cell i to cell j: the cost of each shade of j, with the best shade of i for it
      const send = (i, j, V, forward, from, to) => {
        const p = 4 * i, t = 4 * j, h0 = U[p] + ML[p] + MR[p] + MU[p] + MD[p] - from[p], h1 = U[p + 1] + ML[p + 1] + MR[p + 1] + MU[p + 1] + MD[p + 1] - from[p + 1], h2 = U[p + 2] + ML[p + 2] + MR[p + 2] + MU[p + 2] + MD[p + 2] - from[p + 2], h3 = U[p + 3] + ML[p + 3] + MR[p + 3] + MU[p + 3] + MD[p + 3] - from[p + 3];
        const v = forward ? 16 * i : 16 * j, r = forward ? 4 : 1, s = forward ? 1 : 4;
        let least = 1e30;
        for (let q = 0; q < 4; q++) { const u = v + q * s, b = Math.min(h0 + V[u], h1 + V[u + r], h2 + V[u + 2 * r], h3 + V[u + 3 * r]); to[t + q] = b; if (b < least) least = b; }
        to[t] -= least; to[t + 1] -= least; to[t + 2] -= least; to[t + 3] -= least;
      };
      for (let t = 0; t < (fixed ? 0 : o.sweeps); t++) {
        for (let y = 0; y < nv; y++) { const l = y * nu; for (let x = 0; x + 1 < nu; x++) send(l + x, l + x + 1, VH, true, MR, ML); for (let x = nu - 1; x > 0; x--) send(l + x, l + x - 1, VH, false, ML, MR); }
        for (let y = 0; y + 1 < nv; y++) for (let x = 0; x < nu; x++) send(y * nu + x, (y + 1) * nu + x, VV, true, MD, MU);
        for (let y = nv - 1; y > 0; y--) for (let x = 0; x < nu; x++) send(y * nu + x, (y - 1) * nu + x, VV, false, MU, MD);
      }
      for (let i = 0; i < 4 * n; i++) bel[i] = -(U[i] + ML[i] + MR[i] + MU[i] + MD[i]);
      if (!fixed) choose(bel);
      let s = 0;
      for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const i = y * nu + x, k = lab[i]; s += U[4 * i + k]; if (x + 1 < nu) s += VH[16 * i + 4 * k + lab[i + 1]]; if (y + 1 < nv) s += VV[16 * i + 4 * k + lab[i + nu]]; }
      energy = -s / n - Math.log(a * d * f);
    };
    const settle = (rounds) => { for (let r = 0; r < rounds; r++) { label(); steps(); shades(); spread(); light(true); shades(); spread(); } };
    // distance between the two shades that are most alike, in units of the noise
    const apart = () => {
      const I = inv3(Array.from(Cp)).inv; let least = 1e9;
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const d = mu[a].map((v, c) => (v - mu[b][c]) * self[c]); least = Math.min(least, d[0] * (I[0] * d[0] + I[1] * d[1] + I[2] * d[2]) + d[1] * (I[3] * d[0] + I[4] * d[1] + I[5] * d[2]) + d[2] * (I[6] * d[0] + I[7] * d[1] + I[8] * d[2])); }
      return Math.sqrt(least);
    };
    // How good a reading this is, with the labels and the light as they are: how well it explains the colour of each cell and
    // the steps between neighbours, how clear its shades are, less the light it needs and less what it takes to write the
    // picture down (moire or noise taken for shades makes a picture that nobody would draw)
    const mark = () => { const l = lab.slice(); label(); lab.set(l); steps(true); return fitness() + energy - o.lightCost * lightSize() - o.inkCost * pictureCost(lab, nu, nv) + o.apartGain * Math.log(Math.max(1, apart())); };
    // (the shades go by how light they are, unless they are to be kept as they came)
    const result = (keep) => {
      // conf: how likely the shade is by the colour of the cell alone, without its neighbours
      const conf = new Float32Array(n), Y = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], l = lab.slice();
      label(); lab.set(l);
      for (let i = 0; i < n; i++) conf[i] = known && known[i] < 4 ? 1 : P[4 * i + lab[i]];
      const order = known || keep ? [0, 1, 2, 3] : [0, 1, 2, 3].sort((p, q) => Y(mu[q]) - Y(mu[p])), rank = [];
      order.forEach((k, r) => { rank[k] = r; });
      return { labels: lab.map((k) => rank[k]), raw: lab.slice(), conf, centers: order.map((k) => mu[k]), fit: fitness(), energy, alike: [bh, bv], noise: Math.sqrt((Cp[0] + Cp[4] + Cp[8]) / 3) };
    };
    // Whole areas of a shade that may be of the one next to it: a soft shadow, or a glow, that was taken for picture. Along
    // the border between two shades the photo steps from one to the other; around such an area it steps clearly less
    const doubtful = (o) => {
      const I = inv3(Array.from(Cp)).inv, area = new Int32Array(n).fill(-1), all = [], out = [];
      const beside = (i) => { const x = i % nu, l = []; if (x) l.push(i - 1); if (x + 1 < nu) l.push(i + 1); if (i >= nu) l.push(i - nu); if (i + nu < n) l.push(i + nu); return l; };
      for (let s = 0; s < n; s++) if (area[s] < 0) { const cells = [s]; area[s] = all.length; for (const i of cells) for (const j of beside(i)) if (area[j] < 0 && lab[j] === lab[s]) { area[j] = all.length; cells.push(j); } all.push(cells); }
      const seen = (i, c) => rgb[3 * i + c] - row[3 * i + c] - col[3 * i + c], due = (i, c) => g[i] * self[c] * mu[lab[i]][c] + leak[3 * i + c];
      all.forEach((cells, a) => {
        if (cells.length < o.least) return;
        const k = lab[cells[0]], sum = [0, 1, 2, 3].map(() => [0, 0, 0]); // for each shade beyond: the step seen, the step due, and how long the border is
        for (const i of cells) for (const j of beside(i)) if (area[j] !== a) {
          const d = [0, 1, 2].map((c) => due(i, c) - due(j, c)), t = sum[lab[j]];
          for (let c = 0; c < 3; c++) { const z = I[3 * c] * d[0] + I[3 * c + 1] * d[1] + I[3 * c + 2] * d[2]; t[0] += z * (seen(i, c) - seen(j, c)); t[1] += z * d[c]; }
          t[2]++;
        }
        for (const to of [k - 1, k + 1]) { const t = sum[to]; if (t && t[2] >= o.edge && t[0] < o.seen * t[1]) out.push({ cells, to, lack: t[2] * (1 - t[0] / t[1]) }); }
      });
      return out.sort((p, q) => q.lack - p.lack).slice(0, o.tries); // those that lack most of their border first
    };
    return { start, turns, label, fitness, lightSize, settle, mark, apart, result, doubtful };
  }

  // Rough readings to start from: the cells' colours on one cell in nine, as they are and with the light envelope divided
  // out, grouped from every four of a few typical colours; the ones that explain most, all different from each other
  function toneStarts(rgb, nu, nv) {
    const o = TUNE.steps, n = nu * nv, su = (nu / 3) | 0, sv = (nv / 3) | 0, K = o.colours, env = lightEnvelope(rgb, nu, nv), out = [], Y = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    for (const gain of env && env.range > o.envRange ? [null, env.gain] : [null]) {
      const few = new Float32Array(su * sv * 3), full = gain ? new Float32Array(3 * n) : rgb;
      if (gain) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) full[3 * i + c] = rgb[3 * i + c] / gain[i];
      for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const k = (j * 3 + (i * 2 + j) % 3) * nu + i * 3 + (j * 2 + i) % 3; for (let c = 0; c < 3; c++) few[(j * su + i) * 3 + c] = full[3 * k + c]; }
      // typical colours: k-means from even steps of brightness
      const by = Array.from({ length: su * sv }, (_, i) => i).sort((p, q) => few[3 * p + 1] * 2 + few[3 * p] + few[3 * p + 2] - few[3 * q + 1] * 2 - few[3 * q] - few[3 * q + 2]);
      let cen = Array.from({ length: K }, (_, k) => { const i = by[Math.floor((k + 0.5) / K * su * sv)]; return [few[3 * i], few[3 * i + 1], few[3 * i + 2]]; });
      for (let t = 0; t < 12; t++) {
        const s = cen.map(() => [0, 0, 0, 0]);
        for (let i = 0; i < su * sv; i++) { let b = 0, bd = 1e18; for (let k = 0; k < K; k++) { const d = (few[3 * i] - cen[k][0]) ** 2 + (few[3 * i + 1] - cen[k][1]) ** 2 + (few[3 * i + 2] - cen[k][2]) ** 2; if (d < bd) { bd = d; b = k; } } for (let c = 0; c < 3; c++) s[b][c] += few[3 * i + c]; s[b][3]++; }
        cen = cen.map((c, k) => (s[k][3] ? [s[k][0] / s[k][3], s[k][1] / s[k][3], s[k][2] / s[k][3]] : c));
      }
      cen.sort((p, q) => Y(q) - Y(p));
      for (let a = 0; a < K; a++) for (let b = a + 1; b < K; b++) for (let c = b + 1; c < K; c++) for (let d = c + 1; d < K; d++) {
        const r = classifyGMM(few, su, sv, { grid: 4, smooth: 1, iters: o.startIters, init: [cen[a], cen[b], cen[c], cen[d]] });
        // the same reading at full size, its light brought to it; marked on two rows of every six
        const inv = r.covs.map((q) => inv3(q) || { inv: [0.01, 0, 0, 0, 0.01, 0, 0, 0, 0.01], det: 1e6 }), err = new Float32Array(6 * nu);
        const read = (y, lab, e) => {
          const fy = Math.max(0, Math.min(sv - 1.001, (y + 0.5) / 3 - 0.5)), yi = fy | 0, ty = fy - yi;
          let ll = 0;
          for (let x = 0; x < nu; x++) {
            const fx = Math.max(0, Math.min(su - 1.001, (x + 0.5) / 3 - 0.5)), xi = fx | 0, tx = fx - xi, q = yi * su + xi, i = y * nu + x, a0 = (1 - tx) * (1 - ty), a1 = tx * (1 - ty), a2 = (1 - tx) * ty, a3 = tx * ty;
            const gn = r.gain[q] * a0 + r.gain[q + 1] * a1 + r.gain[q + su] * a2 + r.gain[q + su + 1] * a3, of = r.off[q] * a0 + r.off[q + 1] * a1 + r.off[q + su] * a2 + r.off[q + su + 1] * a3, v0 = (full[3 * i] - of) / gn, v1 = (full[3 * i + 1] - of) / gn, v2 = (full[3 * i + 2] - of) / gn;
            let m = -1e30, k = 0;
            for (let z = 0; z < 4; z++) { const d0 = v0 - r.centers[z][0], d1 = v1 - r.centers[z][1], d2 = v2 - r.centers[z][2], M = inv[z].inv, s = -0.5 * (d0 * (M[0] * d0 + M[1] * d1 + M[2] * d2) + d1 * (M[3] * d0 + M[4] * d1 + M[5] * d2) + d2 * (M[6] * d0 + M[7] * d1 + M[8] * d2)) - 0.5 * Math.log(inv[z].det); if (s > m) { m = s; k = z; } }
            ll += m;
            if (lab) lab[i] = k;
            if (e >= 0) { err[e + 3 * x] = v0 - r.centers[k][0]; err[e + 3 * x + 1] = v1 - r.centers[k][1]; err[e + 3 * x + 2] = v2 - r.centers[k][2]; }
          }
          return ll;
        };
        let ll = 0, s = 0, m = 0, rows = 0;
        for (let y = 2; y + 1 < nv; y += 6) {
          ll += read(y, null, 0) + read(y + 1, null, 3 * nu); rows += 2;
          for (let x = 0; x < nu; x++) { const i = 3 * x, j = i + 3 * nu; s += Math.hypot(err[i] - err[j], err[i + 1] - err[j + 1], err[i + 2] - err[j + 2]); m++; if (x + 1 < nu) { s += Math.hypot(err[i] - err[i + 3], err[i + 1] - err[i + 4], err[i + 2] - err[i + 5]); m++; } }
        }
        out.push({ labels: () => { const lab = new Uint8Array(n); for (let y = 0; y < nv; y++) read(y, lab, -1); return lab; }, score: ll / (rows * nu) - o.startSteps * Math.log(s / m) });
      }
    }
    return out.sort((p, q) => q.score - p.score);
  }

  // Nats per cell to write a picture down, guessing every cell from the ones before it (four sizes of context, mixed)
  function pictureCost(lab, nu, nv) {
    const T = [16, 256, 4096, 65536].map((c, k) => new Float64Array(4 * c).fill(0.4 / (1 << k))), w = [1, 1, 1, 1], q = [0, 0, 0, 0], at = (x, y) => (x < 0 || y < 0 || x >= nu ? 0 : lab[y * nu + x]);
    let s = 0;
    for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) {
      const v = lab[y * nu + x], c0 = at(x - 1, y) | at(x, y - 1) << 2, c1 = c0 | at(x - 1, y - 1) << 4 | at(x + 1, y - 1) << 6, c2 = c1 | at(x - 2, y) << 8 | at(x, y - 2) << 10, C = [c0, c1, c2, c2 | at(x - 2, y - 1) << 12 | at(x + 2, y - 1) << 14];
      let p = 0, W = 0;
      for (let k = 0; k < 4; k++) { const t = T[k], b = 4 * C[k]; q[k] = t[b + v] / (t[b] + t[b + 1] + t[b + 2] + t[b + 3]); t[b + v]++; p += w[k] * q[k]; W += w[k]; }
      s -= Math.log(p / W);
      for (let k = 0; k < 4; k++) w[k] = Math.pow(w[k] / W, 0.98) * q[k] + 1e-6;
    }
    return s / (nu * nv);
  }

  // The margin of the LCD, or a glow along it, often takes a shade for itself: the lightest one (or the darkest) is then found
  // on a few cells of the edge and nowhere else, and the real white is taken for light grey. That shade is given back.
  function edgeShades(lab, nu, nv) {
    const o = TUNE.steps;
    for (const [v, next] of [[0, 1], [3, 2]]) {
      let c = 0, edge = 0;
      for (let y = 0, i = 0; y < nv; y++) for (let x = 0; x < nu; x++, i++) if (lab[i] === v) { c++; if (x < 2 || y < 2 || x >= nu - 2 || y >= nv - 2) edge++; }
      if (c <= o.edgeCells * nu * nv && edge >= 0.9 * c) for (let i = 0; i < lab.length; i++) if (lab[i] === next) lab[i] = v;
    }
  }

  // A row of the screen that comes out brighter than the ones around it (interference between the light guide of a Game Boy
  // Advance SP and the phone, say) can be taken for a line of the picture, a shade lighter. This gives the long runs of one or
  // two rows (or columns) that are a shade away (by: 1 darker, -1 lighter) from what is on one side of them, or on both, that
  // shade; null when there are few
  function withoutLines(lab, nu, nv, by) {
    const o = TUNE.steps, out = Uint8Array.from(lab);
    let changed = 0;
    for (const [N, L, st, sl] of [[nu, nv, 1, nu], [nv, nu, nu, 1]]) for (const thick of [1, 2]) for (let l = 1; l + thick < L; l++) {
      const line = (k) => { const i = l * sl + k * st, v = lab[i], a = lab[i - sl], b = lab[i + thick * sl]; return a !== v && b !== v && lab[i + (thick - 1) * sl] === v && (a === v - by || b === v - by); };
      let from = -1, last = -1, good = 0;
      for (let k = 0; k <= N; k++) {
        if (k < N && line(k)) { if (from < 0) { from = k; good = 0; } good++; last = k; }
        if (from < 0 || (k < N && k - last <= 3)) continue;
        if (good >= o.lineRun) for (let q = from; q <= last; q++) if (line(q)) for (let t = 0; t < thick; t++) { out[(l + t) * sl + q * st] -= by; changed++; }
        from = -1;
      }
    }
    return changed >= o.lineCells ? out : null;
  }

  // Read the shades of nu x nv cells. now: the reading there is. A quick fit from it and from each different start, then
  // the steps between neighbours for the best ones; better: how much more than the reading there is the best one's mark is.
  // known: shades known beforehand (see toneModel); start: the only other reading to try
  function readTones(rgb, nu, nv, now, opt) {
    opt = opt || {};
    const o = TUNE.steps, n = nu * nv, tried = [], far = (a, b) => { let d = 0; for (let i = 0; i < n; i++) if (a[i] !== b[i]) d++; return d > o.different * n; };
    const quick = (from) => { const t = { from, model: toneModel(rgb, nu, nv, opt.known) }; t.model.start(from); t.model.turns(o.hold, true); t.model.turns(o.turns, false); t.model.label(); t.fit = t.model.fitness() - o.fitLight * t.model.lightSize(); tried.push(t); return t; };
    // (all marked alike: the light worked out anew for the labels, held as they are)
    const mark = (labels) => { const m = toneModel(rgb, nu, nv, opt.known); m.start(labels); m.turns(o.held, true); return m.mark(); };
    const finish = (t) => { t.model.settle(o.rounds); t.apart = t.model.apart(); t.r = t.model.result(); };
    const own = quick(now);
    finish(own);
    // (shades far apart from each other leave no room for another reading)
    if (opt.start) finish(quick(opt.start));
    else if (own.apart < o.clear) {
      for (const s of toneStarts(rgb, nu, nv)) { if (tried.length >= o.tries) break; const l = s.labels(); if (tried.every((t) => far(t.from, l))) quick(l); }
      const rest = tried.slice(1).sort((p, q) => q.fit - p.fit);
      rest.forEach((t, i) => { if (i < o.keep && t.fit > Math.max(own.fit, rest[0].fit) - o.keepWithin) finish(t); });
    }
    const m0 = mark(now), done = tried.filter((t) => t.r);
    for (const t of done) t.better = mark(t.r.raw) - m0;
    let best = done.sort((p, q) => q.better - p.better)[0];
    const found = best.r.raw;
    for (const by of [-1, 1]) { const plain = withoutLines(found, nu, nv, by); if (!plain) continue; const t = quick(plain); finish(t); t.better = mark(t.r.raw) - m0; if (t.better > best.better + o.lineGain) best = t; }
    if (!opt.known) edgeShades(best.r.labels, nu, nv);
    return Object.assign(best.r, { better: best.better, apart: best.apart, own: best === own, tried: opt.debug ? tried : tried.length });
  }
