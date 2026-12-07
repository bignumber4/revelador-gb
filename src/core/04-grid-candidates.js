  // ---------------------------------------------------------------- seeds
  function findSeeds(pyr, maxSeeds) {
    let L = pyr[pyr.length - 1];
    for (let k = 0; k < pyr.length; k++) if (pyr[k].gray && Math.max(pyr[k].w, pyr[k].h) <= 720) { L = pyr[k]; break; }
    const w = L.w, h = L.h, g = L.gray, sc = 1 << L.k;
    const b = boxBlur(g, w, h, 1), e = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) e[i] = Math.abs(g[i] - b[i]);
    const r = Math.max(3, Math.round(Math.max(w, h) / 45));
    const E = boxBlur(boxBlur(e, w, h, r), w, h, r);
    const cand = [];
    const m = 2 * r;
    for (let y = m; y < h - m; y += 2) for (let x = m; x < w - m; x += 2) {
      const v = E[y * w + x];
      let isMax = true;
      for (let dy = -r; dy <= r && isMax; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
        if (E[(y + dy) * w + x + dx] > v) { isMax = false; break; }
      }
      if (isMax) cand.push({ x, y, v });
    }
    cand.sort((a, b) => b.v - a.v);
    const out = [];
    const sep = Math.max(w, h) / 8;
    for (const c of cand) {
      if (out.some(o => Math.hypot(o.x - c.x, o.y - c.y) < sep)) continue;
      out.push(c);
      if (out.length >= maxSeeds) break;
    }
    return out.map(c => ({ x: (c.x + 0.5) * sc - 0.5, y: (c.y + 0.5) * sc - 0.5, v: c.v }));
  }

  // spectral peaks of intensity and edge-magnitude around a seed
  function spectralPeaks(pyr, sx, sy, pmaxFull) {
    let L = null;
    const pm = pmaxFull || Math.min(pyr[0].w, pyr[0].h) / 130;
    for (let k = 0; k < pyr.length; k++) if (pyr[k].gray && pm / (1 << k) <= 21) { L = pyr[k]; break; }
    if (!L) L = pyr.find(l => l.gray);
    const N = 256, sc = 1 << L.k;
    let cx = Math.round((sx + 0.5) / sc - 0.5), cy = Math.round((sy + 0.5) / sc - 0.5);
    cx = Math.max(N / 2 + 1, Math.min(L.w - N / 2 - 2, cx));
    cy = Math.max(N / 2 + 1, Math.min(L.h - N / 2 - 2, cy));
    if (L.w < N + 4 || L.h < N + 4) return null;
    const g = L.gray, w = L.w;
    const reI = new Float64Array(N * N), imI = new Float64Array(N * N);
    const reE = new Float64Array(N * N), imE = new Float64Array(N * N);
    const han = new Float64Array(N);
    for (let i = 0; i < N; i++) han[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / N);
    let mI = 0, mE = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (cy - N / 2 + y) * w + (cx - N / 2 + x);
      const gx = (g[i + 1] - g[i - 1]) * 0.5, gy = (g[i + w] - g[i - w]) * 0.5;
      reI[y * N + x] = g[i]; reE[y * N + x] = Math.abs(gx) + Math.abs(gy);
      mI += g[i]; mE += reE[y * N + x];
    }
    mI /= N * N; mE /= N * N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, ww = han[x] * han[y];
      reI[k] = (reI[k] - mI) * ww; reE[k] = (reE[k] - mE) * ww;
    }
    fft2(reI, imI, N); fft2(reE, imE, N);
    const MI = new Float64Array(N * N), ME = new Float64Array(N * N);
    for (let k = 0; k < N * N; k++) {
      MI[k] = Math.hypot(reI[k], imI[k]); ME[k] = Math.hypot(reE[k], imE[k]);
      const fx = (k % N) < N / 2 ? (k % N) : (k % N) - N, fy = ((k / N) | 0) < N / 2 ? ((k / N) | 0) : ((k / N) | 0) - N;
      const rr = Math.hypot(fx, fy);

    }
    // radial background profile (median per integer radius) -> local SNR, so sharp lattice peaks stand out
    const R2 = N / 2 + 2, binsI = Array.from({ length: R2 }, () => []), binsE = Array.from({ length: R2 }, () => []);
    for (let k = 0; k < N * N; k++) {
      const fx = (k % N) < N / 2 ? (k % N) : (k % N) - N, fy = ((k / N) | 0) < N / 2 ? ((k / N) | 0) : ((k / N) | 0) - N;
      const rr = Math.round(Math.hypot(fx, fy));
      if (rr < R2) { binsI[rr].push(MI[k]); binsE[rr].push(ME[k]); }
    }
    const medOf = (arr) => { if (!arr.length) return 1; arr.sort((a, b) => a - b); return arr[arr.length >> 1] || 1; };
    const bgI = binsI.map(medOf), bgE = binsE.map(medOf);
    // smooth background over +-2 radii
    const sm = (bg) => bg.map((_, r) => { let s = 0, c = 0; for (let d = -2; d <= 2; d++) { const q = r + d; if (q >= 1 && q < bg.length) { s += bg[q]; c++; } } return s / Math.max(1, c); });
    const bI = sm(bgI), bE = sm(bgE);
    const S = new Float64Array(N * N);
    for (let k = 0; k < N * N; k++) {
      const fx = (k % N) < N / 2 ? (k % N) : (k % N) - N, fy = ((k / N) | 0) < N / 2 ? ((k / N) | 0) : ((k / N) | 0) - N;
      const rr = Math.min(R2 - 1, Math.round(Math.hypot(fx, fy)));
      S[k] = Math.max(MI[k] / bI[rr], ME[k] / bE[rr]);
    }
    const peaks = [];
    const idx = (fx, fy) => (((fy % N) + N) % N) * N + (((fx % N) + N) % N);
    for (let fy = 0; fy < N / 2; fy++) for (let fx = -N / 2 + 1; fx < N / 2; fx++) {
      if (fy === 0 && fx <= 0) continue;
      const rr = Math.hypot(fx, fy);
      if (rr < 6 || rr > N / 2 - 3) continue;
      const v = S[idx(fx, fy)];
      if (v < 6) continue;
      let isMax = true;
      for (let dy = -1; dy <= 1 && isMax; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && S[idx(fx + dx, fy + dy)] > v) { isMax = false; break; }
      }
      if (!isMax) continue;
      // sub-bin refinement (parabolic on log)
      const l = Math.log(v);
      const lx0 = Math.log(S[idx(fx - 1, fy)] + 1e-9), lx1 = Math.log(S[idx(fx + 1, fy)] + 1e-9);
      const ly0 = Math.log(S[idx(fx, fy - 1)] + 1e-9), ly1 = Math.log(S[idx(fx, fy + 1)] + 1e-9);
      let ox = (lx0 - lx1) / (2 * (lx0 - 2 * l + lx1)), oy = (ly0 - ly1) / (2 * (ly0 - 2 * l + ly1));
      if (!isFinite(ox) || Math.abs(ox) > 0.5) ox = 0;
      if (!isFinite(oy) || Math.abs(oy) > 0.5) oy = 0;
      // frequency in cycles per full-res pixel
      peaks.push({ fx: (fx + ox) / N / sc, fy: (fy + oy) / N / sc, snr: v });
    }
    peaks.sort((a, b) => b.snr - a.snr);
    return peaks.slice(0, 16);
  }

  // build lattice candidates (reciprocal bases) from spectral peaks
  function latticeCandidates(peaks) {
    const out = [];
    if (!peaks || peaks.length < 2) return out;
    const ang = p => Math.atan2(p.fy, p.fx);
    const top = peaks.slice(0, 10);
    const pairs = [];
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) {
      let d = Math.abs(ang(top[i]) - ang(top[j])) % Math.PI;
      if (d > Math.PI / 2) d = Math.PI - d;
      if (d < Math.PI * 55 / 180) continue;
      pairs.push({ a: top[i], b: top[j], s: Math.min(top[i].snr, top[j].snr) });
    }
    pairs.sort((x, y) => y.s - x.s);
    for (const pr of pairs.slice(0, 4)) {
      const A = [pr.a.fx, pr.a.fy], B = [pr.b.fx, pr.b.fy];
      const bases = [];
      for (const ma of [1, 0.5, 2]) for (const mb of [1, 0.5, 2]) bases.push([[A[0] * ma, A[1] * ma], [B[0] * mb, B[1] * mb]]);
      bases.push([[A[0] + B[0], A[1] + B[1]], [A[0] - B[0], A[1] - B[1]]]);
      bases.push([[(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], [(A[0] - B[0]) / 2, (A[1] - B[1]) / 2]]);
      for (const [b1, b2] of bases) {
        const l1 = Math.hypot(b1[0], b1[1]), l2 = Math.hypot(b2[0], b2[1]);
        const ratio = l1 / l2;
        if (ratio < 0.7 || ratio > 1.43) continue;
        let d = Math.abs(Math.atan2(b1[1], b1[0]) - Math.atan2(b2[1], b2[0])) % Math.PI;
        if (d > Math.PI / 2) d = Math.PI - d;
        if (d < Math.PI * 60 / 180) continue;
        // the screen is photographed roughly upright (or at ~90 degrees): lattice axes within 30 degrees of the
        // image axes. This rejects the diagonal "checkerboard" lattice produced by dithering.
        const axisDev = (b) => { let a = Math.abs(Math.atan2(b[1], b[0])) % (Math.PI / 2); return Math.min(a, Math.PI / 2 - a); };
        if (axisDev(b1) > Math.PI / 6 || axisDev(b2) > Math.PI / 6) continue;
        // assign u-axis = basis whose direction is closer to image x
        let bu = b1, bv = b2;
        if (Math.abs(b1[0]) / l1 < Math.abs(b2[0]) / l2) { bu = b2; bv = b1; }
        if (bu[0] < 0) bu = [-bu[0], -bu[1]];
        if (bv[1] < 0) bv = [-bv[0], -bv[1]];
        const pitch = 2 / (l1 + l2);
        if (out.some(o => Math.abs(o.bu[0] - bu[0]) + Math.abs(o.bu[1] - bu[1]) + Math.abs(o.bv[0] - bv[0]) + Math.abs(o.bv[1] - bv[1]) < 0.02 / pitch)) continue;
        out.push({ bu, bv, pitch, snr: pr.s });
      }
    }
    return out;
  }

  // affine lattice -> homography: u = bu.(x-s), v = bv.(x-s)
  function hFromBasis(bu, bv, sx, sy) {
    const det = bu[0] * bv[1] - bu[1] * bv[0];
    const i00 = bv[1] / det, i01 = -bu[1] / det, i10 = -bv[0] / det, i11 = bu[0] / det;
    // x = s + Binv (u,v)
    return [i00, i01, sx, i10, i11, sy, 0, 0, 1];
  }

