  // ---------------------------------------------------------------- which 160x144 cells are the screen?
  // With the grid fitted, what is left is whole numbers: which column and which row the screen begins at. No single sign
  // settles it (a black background hides the edge, a Game Boy Color has a dark rim around its LCD, a GBA a black margin, a
  // front light smears the last column), so every possible window gets a mark that adds up many small ones, and the best mark
  // wins. The weights are not set by hand: they come from the photos of the test bank whose window is known (a conditional
  // logit over all the windows of each photo; tools/ventana in the bank repeats the fit). What is looked at:
  // - texture: along a line of cells inside the picture the tones change; just outside they do not, except for the blur of the
  //   line next to it, which is discounted
  // - steps across a side: how strong, how even along the side, and what other steps there are just outside
  // - an opening around the LCD: even steps at about the same distance beyond both opposite sides
  // - the 8 x 8 tiles that games are drawn with: edges fall on their borders, letters leave the last column and row empty
  // - the dither of a camera picture in the middle of the window, and none in its frame; the border of that picture
  const cap = (v, k) => (v < k ? v / k : 1); // a share of k, up to 1; NaN gives 1, so test first

  // Per line of cells (columns of L, or rows of its transpose) and position of a window side of H cells along it. S: sums over
  // the window of whatever `f` gives for every cell
  function lineProfiles(L, P, nu, nv, H, ref) {
    const n = nv - H + 1, size = n * nu, noise2 = new Float64Array(nu * nv);
    for (let k = 0; k < nu * nv; k++) noise2[k] = 4 + 0.0004 * L[k] * L[k];
    const out = {}, keys = ['TL', 'TR', 'TT', 'uz', 'az', 'us', 'aa', 'va'];
    for (const k of keys) out[k] = new Float64Array(size).fill(NaN);
    const F = 11, cum = new Float64Array((nv + 1) * F), clip = (v, m) => (v > m ? m : v < -m ? -m : v), at = (j, i) => (i < 0 || i >= nu || !P[j * nu + i] || !P[(j - 1) * nu + i] ? 0 : clip(L[j * nu + i] - L[(j - 1) * nu + i], ref));
    for (let i = 0; i < nu; i++) {
      cum.fill(0);
      for (let j = 0; j < nv; j++) {
        const k = j * nu + i, o = j * F, q = o + F;
        for (let f = 0; f < F; f++) cum[q + f] = cum[o + f];
        if (j > 0) { // along the line: its own changes, those of the lines either side, and both together
          const d = at(j, i), a = at(j, i + 1), b = at(j, i - 1);
          cum[q] += d * d; cum[q + 1] += d * a; cum[q + 2] += a * a; cum[q + 3] += d * b; cum[q + 4] += b * b;
          if (P[k] && P[k - nu]) { cum[q + 5]++; cum[q + 6] += Math.min(noise2[k] + noise2[k - nu], ref * ref); }
        }
        if (i > 0 && P[k] && P[k - 1]) { // across it: the step from the line before
          const s = L[k] - L[k - 1], z = clip(s / (1.5 * Math.sqrt(noise2[k] + noise2[k - 1]) + 0.03 * ref), 1), c = clip(s, ref) / ref;
          cum[q + 7]++; cum[q + 8] += z; cum[q + 9] += Math.abs(z); cum[q + 10] += c;
        }
      }
      // (the sums of |c| and c^2 go apart to keep the table small)
      let c1 = 0, c2 = 0;
      const A = new Float64Array(nv + 1), B = new Float64Array(nv + 1);
      for (let j = 0; j < nv; j++) { const k = j * nu + i; if (i > 0 && P[k] && P[k - 1]) { const c = clip(L[k] - L[k - 1], ref) / ref; c1 += Math.abs(c); c2 += c * c; } A[j + 1] = c1; B[j + 1] = c2; }
      for (let y = 0; y < n; y++) {
        const lo = (y + 1) * F, hi = (y + H) * F, S = (f) => cum[hi + f] - cum[lo + f], o = y * nu + i, cnt = S(5);
        if (cnt >= 0.5 * (H - 1)) {
          const dd = S(0), nn = 0.5 * S(6), tex = (r) => Math.sqrt(Math.max(0, r - nn) / cnt) / ref;
          const less = (xy, yy) => { const b = Math.max(0, Math.min(0.45, xy / (yy + 1e-9))); return Math.max(0, dd - 2 * b * xy + b * b * yy); };
          out.TT[o] = tex(dd); out.TL[o] = tex(less(S(1), S(2))); out.TR[o] = tex(less(S(3), S(4)));
        }
        const l0 = y * F, T = (f) => cum[hi + f] - cum[l0 + f], c = T(7);
        if (c >= 0.5 * H) {
          const m = T(10) / c;
          out.uz[o] = Math.abs(T(8) / c); out.az[o] = T(9) / c; out.us[o] = Math.abs(m); out.aa[o] = (A[y + H] - A[y]) / c;
          out.va[o] = Math.sqrt(Math.max(0, (B[y + H] - B[y]) / c - m * m));
        }
      }
    }
    return out;
  }

  // Marks of all the windows of a region of w x h cells with brightness Lm (inP: which cells are inside the photo).
  // old(x, y): the grid lines, the content left outside and the share of content inside, as screenWindow measures them
  function windowScores(Lm, inP, w, h, old) {
    const W = TUNE.window, nx = w - 160 + 1, ny = h - 144 + 1, score = new Float64Array(nx * ny);
    // a strong step of this picture
    const st = [];
    for (let j = 40; j < h - 40; j++) for (let i = 40; i < w - 40; i++) {
      const k = j * w + i;
      if (!inP[k]) continue;
      if (i > 40 && inP[k - 1]) st.push(Math.abs(Lm[k] - Lm[k - 1]));
      if (j > 40 && inP[k - w]) st.push(Math.abs(Lm[k] - Lm[k - w]));
    }
    st.sort((a, b) => a - b);
    const ref = st.length ? Math.max(6, st[Math.floor(0.92 * (st.length - 1))]) : 20;
    const LT = new Float32Array(w * h), PT = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { LT[i * h + j] = Lm[j * w + i]; PT[i * h + j] = inP[j * w + i]; }
    const near0 = (v) => (v === v ? v : 0), sides = new Float64Array(nx * ny).fill(4), tiles = new Float64Array(nx * ny);
    for (const axis of [0, 1]) {
      const nu = axis ? h : w, nv = axis ? w : h, len = axis ? 144 : 160, H = axis ? 160 : 144, Q = axis ? lineProfiles(LT, PT, nu, nv, H, ref) : lineProfiles(Lm, inP, nu, nv, H, ref);
      const get = (A, o, i) => (i < 0 || i >= nu ? NaN : A[o + i]), mean = (f, a, b) => { let s = 0, n = 0; for (let k = a; k <= b; k++) { const v = f(k); if (v === v) { s += v; n++; } } return n ? s / n : 0; };
      const QP = axis ? lineProfiles(LT, PT, nu, nv, 128, ref) : lineProfiles(Lm, inP, nu, nv, 112, ref);
      const border = (Q, o, i, right) => {
        const out = right ? Q.TR : Q.TL, d = right ? 1 : -1, ti = Q.TT[o + i], t1 = get(out, o, i + d), t2 = get(out, o, i + 2 * d), uz = get(Q.uz, o, right ? i + 1 : i);
        return ti === ti && t1 === t1 && t2 === t2 && uz === uz ? Math.max(cap(ti, 0.15), uz) * (1 - cap(t1, 0.15)) * (1 - cap(t2, 0.15)) : 0;
      };
      for (let y = 0; y <= nv - H; y++) for (let x = 0; x <= nu - len; x++) {
        const o = y * nu, e = x + len - 1, U = [];
        let s = 0;
        for (const right of [0, 1]) {
          const out = right ? Q.TR : Q.TL, To = (k) => get(out, o, right ? e + k : x - k), Ti = get(Q.TT, o, right ? e : x), B = (A, k) => get(A, o, right ? e + 1 + k : x - k);
          const t1 = To(1), t2 = To(2), us = B(Q.us, 0), uz = B(Q.uz, 0), p2 = (k) => { const v = To(k); return v === v ? cap(v, 0.4) : NaN; };
          if (Ti === Ti) s += W.in1 * cap(Ti, 0.08) + W.in2 * cap(Ti, 0.4);
          s += W.out1 * near0(p2(1)) + W.out4 * mean(p2, 4, 8) + W.out9 * mean(p2, 9, 12);
          s += W.even * near0(us) + W.step * near0(B(Q.az, 0)) + W.uneven * mean((k) => B(Q.va, k), 2, 4) + W.stepsOut * mean((k) => B(Q.az, k), 2, 4);
          if (Ti === Ti && t1 === t1 && t2 === t2 && uz === uz) s += W.edge * Math.max(cap(Ti, 0.15), uz) * (1 - cap(t1, 0.15)) * (1 - cap(t2, 0.15));
          const u = [];
          for (let k = 1; k <= 8; k++) u.push(near0(B(Q.us, k)) * near0(B(Q.uz, k)));
          U.push(u);
        }
        // the picture of the camera, 16 cells inside
        const op = (y + 16) * nu, pl = border(QP, op, x + 16, 0), pr = border(QP, op, x + len - 17, 1);
        s += W.photo * (pl + pr);
        let rim = 0;
        for (let k = 0; k < 7; k++) for (let j = Math.max(0, k - 1); j <= Math.min(7, k + 1); j++) rim = Math.max(rim, Math.min(U[0][k], U[1][j]) * (j === k ? 1 : 0.8));
        s += W.rim * rim;
        // steps, and texture of the rows, by place within the tiles
        const n8 = len / 8, bySt = [], byTx = [];
        let all = 0, on = 0, mS = 0, mT = 0;
        for (let i = 1; i < len; i++) all += near0(Q.aa[o + x + i]);
        for (let p = 0; p < 8; p++) {
          let a = 0, t = 0, n = 0;
          for (let k = p ? 0 : 1; k < n8; k++) { a += near0(Q.aa[o + x + p + 8 * k]); if (axis) t += Math.min(1, near0(Q.TT[o + x + p + 8 * k]) / 0.3); n++; }
          if (!p) on = a / n;
          bySt.push(a / n); byTx.push(t / n); mS += a / n / 8; mT += t / n / 8;
        }
        let b = W.tiles * Math.max(-0.5, Math.min(2, on / (all / (len - 1) + 0.02) - 1));
        const place = (v, m) => Math.max(-1, Math.min(1.5, v / (m + 0.03) - 1));
        for (let p = 0; p < 8; p++) { b += (axis ? W.rowSteps : W.colSteps)[p] * place(bySt[p], mS); if (axis) b += W.rowTexture[p] * place(byTx[p], mT); }
        const k = axis ? x * nx + y : y * nx + x;
        score[k] += s; tiles[k] += b; sides[k] = Math.min(sides[k], pl, pr);
      }
    }
    const D = ditherMaps(Lm, inP, w, h);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const k = y * nx + x, a = old(x, y);
      // (the tiles are worth so much and no more: a wall of bricks would outweigh everything else)
      score[k] += W.tileMax * Math.tanh(tiles[k] / W.tileMax) + W.dither * Math.max(0, Math.min(0.3, D.photo[k] - Math.max(0, D.ring[k]))) + W.left * a.out + W.lines * a.grid + W.share * a.act + W.photoAll * sides[k];
    }
    return { score, nx, ny, dither: D };
  }

  // How much the 128x112 photo of every window, and the frame around it, look dithered by the camera (0.06 is little, 0.15 clear)
  function ditherMaps(Lm, inP, w, h) {
    const m = w * h, dark = new Float32Array(m), sq = new Float32Array(m), nx = w - 160 + 1, ny = h - 144 + 1, photo = new Float64Array(nx * ny), ring = new Float64Array(nx * ny);
    for (let k = 0; k < m; k++) dark[k] = -Lm[k];
    const m4 = boxMean(dark, w, h, 2);
    for (let k = 0; k < m; k++) { dark[k] -= m4[k]; sq[k] = dark[k] * dark[k]; }
    const rms = boxMean(sq, w, h, 4), ev = new Float32Array(m);
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
      for (let y = 0; y < h; y++) { const rr = DITHER_REF[(y - py + 4) & 3]; for (let x = 0; x < w; x++) { const k = y * w + x; ev[k] = inP[k] ? dark[k] / (Math.sqrt(Math.max(0, rms[k])) + 4) * rr[(x - px + 4) & 3] : 0; } }
      const T = boxSumTable(ev, w, h);
      for (let y = py; y < ny; y += 4) for (let x = px; x < nx; x += 4) { const a = boxSum(T, w, h, x + 16, y + 16, 128, 112), b = boxSum(T, w, h, x, y, 160, 144); photo[y * nx + x] = a / 14336; ring[y * nx + x] = (b - a) / 8704; }
    }
    return { photo, ring };
  }

