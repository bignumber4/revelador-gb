  // find the 160x144 screen window (and the 128x112 photo inside it when the album view is shown)
  function placeWindow(pyr, M, pitch, region, opt) {
    opt = opt || {};
    const { u0, v0, nu, nv } = region;
    const cells = sampleCells(pyr, M, u0, v0, nu, nv, { pitch, minPitch: 3, K: 3, lo: 0.3, hi: 0.7 });
    const n = nu * nv, Lm = new Float32Array(n);
    for (let i = 0; i < n; i++) Lm[i] = 0.299 * cells.rgb[3 * i] + 0.587 * cells.rgb[3 * i + 1] + 0.114 * cells.rgb[3 * i + 2];
    // album view: the fixed film-strip frame gives position, orientation and palette polarity at once
    const fr = opt.album === false ? null : matchAlbumFrame(Lm, nu, nv, opt.rotations === false ? [0] : [0, 1, 2, 3], opt.debug);
    if (fr) return { S: screenAffine(region, fr.r, fr.X, fr.Y), mode: 'photo', hasPhoto: true, rotation: fr.r, inverted: fr.inverted, phase: null, density: null, rotMargin: fr.margin, album: fr };
    const al = alignedEdges(pyr, M, u0, v0, nu, nv, pitch);
    const screenWindow = () => {
      // screen-only (games, menus, title screens): assume upright. The window is the 160x144 rectangle whose sides separate
      // the picture from a plain surround (the black border of a GBA, the lens of a Game Boy). Each side is judged cell by
      // cell against the surround a few cells further out: the edge cell should differ from it (any visible difference
      // counts, so a dim frame line is as good as a bright one) and the cell just outside should match it (only blur may
      // leak into it). Sides that fall outside the photo give no evidence. When the edges are as dark as the surround
      // (black backgrounds) they say nothing, and the window that encloses the most grid-aligned content wins, centred on
      // it when several do. Every position is scored.
      const w = nu, h = nv, W0 = pyr[0].w, H0 = pyr[0].h;
      const inP = new Uint8Array(n);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const p = mapUV(M, u0 + i + 0.5, v0 + j + 0.5);
        if (p[0] >= 0 && p[1] >= 0 && p[0] <= W0 - 1 && p[1] <= H0 - 1) inP[j * w + i] = 1;
      }
      const SIDE = TUNE.side;
      const am = new Float32Array(n);
      let aTot = 0, acx = 0, acy = 0;
      // grid-aligned activity where the lattice itself was found (texture around the console is left out). Only steps that
      // are a fair part of the strongest ones in the area count: on a screen with little drawn on it the median step is
      // noise, and noise in the lens or the dark border around the LCD must not look like picture. A step between two
      // cells counts for both of them (alignedEdges gives it to the upper/left one only), so no side is favoured.
      const alS = Float32Array.from(al).sort(), strong = Math.max(1e-6, alS[Math.min(alS.length - 1, Math.floor(SIDE.actPct * alS.length))]);
      const actS = new Float32Array(n);
      for (let k = 0; k < n; k++) actS[k] = Math.min(1, Math.max(0, (al[k] - SIDE.actLo * strong) / ((SIDE.actHi - SIDE.actLo) * strong)));
      for (let k = 0; k < n; k++) {
        if (!inP[k]) continue;
        const i = k % w, j = (k / w) | 0;
        if (opt.coherent && !opt.coherent(u0 + i + 0.5, v0 + j + 0.5)) continue;
        const a = Math.max(actS[k], i > 0 ? actS[k - 1] : 0, j > 0 ? actS[k - w] : 0);
        am[k] = a; aTot += a; acx += a * i; acy += a * j;
      }
      const SA = boxSumTable(am, w, h), SP = boxSumTable(Float32Array.from(inP), w, h);
      if (aTot > 0) { acx /= aTot; acy /= aTot; }
      // grid content just beyond a side (skipping the first cell, which shares the edge step) means the side cuts the picture
      const OB = TUNE.side.outBand;
      const outAct = (x, y, bw, bh) => { const c = boxSum(SP, w, h, x, y, bw, bh); return c < 0.5 * bw * bh ? 0 : boxSum(SA, w, h, x, y, bw, bh) / c; };
      const outsideAt = (ox, oy) => [outAct(ox, oy - 1 - OB, 160, OB), outAct(ox, oy + 145, 160, OB), outAct(ox - 1 - OB, oy, OB, 144), outAct(ox + 161, oy, OB, 144)];
      // per outward direction (top, bottom, left, right): evidence that a window side through each cell is a screen edge
      const sideTables = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => {
        const far = new Float32Array(n), sd = new Float32Array(n), ok = new Uint8Array(n);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const k = j * w + i;
          if (!inP[k]) continue;
          const i1 = i + dx, j1 = j + dy;
          if (i1 < 0 || j1 < 0 || i1 >= w || j1 >= h || !inP[j1 * w + i1]) continue;
          let s1 = 0, s2 = 0, c = 0;
          for (let f = 2; f <= SIDE.far + 1; f++) {
            const ii = i + f * dx, jj = j + f * dy;
            if (ii < 0 || jj < 0 || ii >= w || jj >= h || !inP[jj * w + ii]) break;
            const v = Lm[jj * w + ii]; s1 += v; s2 += v * v; c++;
          }
          if (c < 2) continue;
          far[k] = s1 / c; sd[k] = Math.sqrt(Math.max(0, s2 / c - far[k] * far[k])); ok[k] = 1;
        }
        // surround noise: the spread of the far cells, averaged along the edge line
        const sdS = new Float32Array(n), R = SIDE.smooth, along = dx === 0;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const k = j * w + i;
          if (!ok[k]) continue;
          let s1 = 0, c = 0;
          for (let t = -R; t <= R; t++) {
            const ii = along ? i + t : i, jj = along ? j : j + t;
            if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
            const kk = jj * w + ii; if (ok[kk]) { s1 += sd[kk]; c++; }
          }
          sdS[k] = s1 / c;
        }
        const cin = new Float32Array(n), cout = new Float32Array(n), val = new Float32Array(n);
        for (let k = 0; k < n; k++) {
          if (!ok[k]) continue;
          const i = k % w, j = (k / w) | 0, k1 = (j + dy) * w + (i + dx);
          const tau = Math.max(SIDE.tau, SIDE.ks * sdS[k]), din = Math.abs(Lm[k] - far[k]);
          cin[k] = Math.min(1, din / tau);
          cout[k] = Math.min(1, Math.abs(Lm[k1] - far[k]) / Math.max(tau, SIDE.rho * din));
          val[k] = 1;
        }
        const far2 = new Float32Array(n), farV = new Float32Array(n);
        for (let k = 0; k < n; k++) if (val[k]) { farV[k] = far[k]; far2[k] = far[k] * far[k]; }
        return { CI: boxSumTable(cin, w, h), CO: boxSumTable(cout, w, h), CV: boxSumTable(val, w, h),
          FM: boxSumTable(farV, w, h), F2: boxSumTable(far2, w, h), FS: boxSumTable(sdS.map((v, k) => (val[k] ? v : 0)), w, h) };
      });
      const L1 = new Float32Array(n), L2 = new Float32Array(n);
      for (let k = 0; k < n; k++) if (inP[k]) { L1[k] = Lm[k]; L2[k] = Lm[k] * Lm[k]; }
      const SL1 = boxSumTable(L1, w, h), SL2 = boxSumTable(L2, w, h);
      // the plain surround seen beyond one side, and the cells along a side
      const surroundOf = (t, x, y, bw, bh) => {
        const T = sideTables[t], c = boxSum(T.CV, w, h, x, y, bw, bh);
        if (c < 0.5 * bw * bh) return null;
        const mu = boxSum(T.FM, w, h, x, y, bw, bh) / c, v = Math.max(0, boxSum(T.F2, w, h, x, y, bw, bh) / c - mu * mu);
        const noise = boxSum(T.FS, w, h, x, y, bw, bh) / c;
        return { mu, noise, sd: Math.sqrt(v) + noise };
      };
      const lineOf = (x, y, bw, bh) => {
        const c = boxSum(SP, w, h, x, y, bw, bh);
        if (c < 0.5 * bw * bh) return null;
        const mu = boxSum(SL1, w, h, x, y, bw, bh) / c;
        return { mu, sd: Math.sqrt(Math.max(0, boxSum(SL2, w, h, x, y, bw, bh) / c - mu * mu)) };
      };
      const sideAt = (t, x, y, bw, bh) => {
        const T = sideTables[t], c = boxSum(T.CV, w, h, x, y, bw, bh);
        if (c < 0.5 * bw * bh) return null;
        return (boxSum(T.CI, w, h, x, y, bw, bh) - SIDE.beta * boxSum(T.CO, w, h, x, y, bw, bh)) / c;
      };
      const sidesAt = (ox, oy) => [sideAt(0, ox, oy, 160, 1), sideAt(1, ox, oy + 143, 160, 1), sideAt(2, ox, oy, 1, 144), sideAt(3, ox + 159, oy, 1, 144)];
      // pixel lines: the edge line of the window should show them and the line just outside should not
      const glRaw = gridLines(pyr, M, u0, v0, nu, nv), glv = new Float32Array(n);
      for (let k = 0; k < n; k++) glv[k] = inP[k] ? glRaw[k] : 0;
      const GL = boxSumTable(glv, w, h);
      // (in units of a typical line: a side that only touches a few lit cells, like the first letter of a title on a black
      //  screen, gets little; a side running along lit pixels gets about 1)
      const glSorted = Float32Array.from(glv).sort(), glNoise = glSorted[glSorted.length >> 1];
      const glLines = glSorted.filter((v) => v > Math.max(2, 4 * glNoise));
      const glRef = Math.max(4, glLines.length ? glLines[glLines.length >> 1] : 4) + glNoise;
      const glMean = (x, y, bw, bh) => { const c = boxSum(SP, w, h, x, y, bw, bh); return c < 0.5 * bw * bh ? null : boxSum(GL, w, h, x, y, bw, bh) / c; };
      // (a phone that sharpens hard draws a halo along a strong step, and the halo looks like a pixel line in the first line
      //  outside a screen that ends in black rows. With TUNE.side.halo, when that first line outside is as plain as the
      //  surround beyond it, and so holds no screen pixels, its lines only count if the next line out shows them too)
      const gridAt = (ox, oy) => {
        const pairs = [[[ox, oy, 160, 1], [ox, oy - 1, 160, 1], [ox, oy - 2, 160, 1]], [[ox, oy + 143, 160, 1], [ox, oy + 144, 160, 1], [ox, oy + 145, 160, 1]], [[ox, oy, 1, 144], [ox - 1, oy, 1, 144], [ox - 2, oy, 1, 144]], [[ox + 159, oy, 1, 144], [ox + 160, oy, 1, 144], [ox + 161, oy, 1, 144]]];
        return pairs.map(([a, b, b2], t) => {
          const gi = glMean(...a), go1 = glMean(...b);
          let go = go1;
          if (SIDE.halo && go1 != null) {
            const sur = surroundOf(t, ...a), ln = lineOf(...b), go2 = glMean(...b2);
            const plainOut = sur && ln && ln.sd < Math.max(SIDE.tau, 2 * sur.noise) && Math.abs(ln.mu - sur.mu) < Math.max(SIDE.plainAbs, SIDE.plainRel * sur.mu, sur.noise);
            if (plainOut && go2 != null) go = Math.min(go1, go2);
          }
          if (gi == null || go == null) return 0;
          // lines just outside the window: screen pixels left out. Lines on the edge line itself only count as a bonus,
          // with weight gridIn: dark pixels show no lines, so an edge line of black pixels is not evidence against it.
          return SIDE.gridIn * Math.max(-1, Math.min(1, (gi - go) / glRef)) - (1 - SIDE.gridIn) * Math.min(1, Math.max(0, go - glNoise) / glRef);
        });
      };
      // a side's evidence, less the grid content it leaves outside
      const boxesAt = (ox, oy) => [[ox, oy, 160, 1], [ox, oy + 143, 160, 1], [ox, oy, 1, 144], [ox + 159, oy, 1, 144]];
      // (a plain edge line that looks like the surround beyond another side is that surround - e.g. the black margin of a
      //  GBA screen around a game with a black background - so the step beyond it is the end of the LCD, not of the picture)
      const plainAt = (ox, oy) => {
        const B = boxesAt(ox, oy), sur = B.map((b, t) => surroundOf(t, ...b)), res = [false, false, false, false];
        for (let t = 0; t < 4; t++) {
          const ln = lineOf(...B[t]);
          if (!ln) continue;
          for (let u = 0; u < 4; u++) {
            const o = sur[u];
            if (u === t || !o || o.sd > SIDE.plainSd) continue;
            // same level as that surround, within its noise (a dim frame line a few levels brighter is still picture)
            const tau = Math.max(SIDE.plainAbs, SIDE.plainRel * o.mu, o.noise);
            if (Math.abs(ln.mu - o.mu) < tau && ln.sd < Math.max(SIDE.tau, 2 * o.noise)) { res[t] = true; break; }
          }
        }
        return res;
      };
      const sideScores = (ox, oy) => {
        const sd = sidesAt(ox, oy), ou = outsideAt(ox, oy), pl = plainAt(ox, oy), gr = gridAt(ox, oy), v = [];
        for (let t = 0; t < 4; t++) if (sd[t] != null) v.push((pl[t] ? Math.min(0, sd[t]) : sd[t]) - SIDE.mu * ou[t] + SIDE.grid * gr[t]);
        return v;
      };
      if (opt.whole) {
        const scores = windowScores(Lm, inP, w, h, (ox, oy) => {
          const sd = sidesAt(ox, oy), ou = outsideAt(ox, oy), gr = gridAt(ox, oy);
          let c = 0, out = 0, grid = 0;
          for (let t = 0; t < 4; t++) if (sd[t] != null) { c++; out += ou[t]; grid += gr[t]; }
          return { out: c ? out * 4 / c : 0, grid: c ? grid * 4 / c : 0, act: aTot > 0 ? boxSum(SA, w, h, ox, oy, 160, 144) / aTot : 0 };
        });
        let k = 0;
        for (let i = 1; i < scores.score.length; i++) if (scores.score[i] > scores.score[k]) k = i;
        scores.at = k;
        return { bx: k % scores.nx, by: (k / scores.nx) | 0, scores };
      }
      const GAMMA = SIDE.gamma;
      const cand = [];
      let bestS = -1e9, bx = Math.max(0, Math.round((w - 160) / 2)), by = Math.max(0, Math.round((h - 144) / 2));
      for (let oy = 0; oy + 144 <= h; oy++) for (let ox = 0; ox + 160 <= w; ox++) {
        const sides = sideScores(ox, oy);
        if (sides.length < 2) continue;
        const sc = sides.reduce((a, c) => a + c, 0) * 4 / sides.length + (aTot > 0 ? GAMMA * boxSum(SA, w, h, ox, oy, 160, 144) / aTot : 0);
        cand.push(sc, ox, oy);
        if (sc > bestS) { bestS = sc; bx = ox; by = oy; }
      }
      // near-ties (edges that say nothing): the one that centres the content
      let bestD = 1e9;
      for (let c = 0; c < cand.length; c += 3) {
        if (cand[c] < bestS - SIDE.tie) continue;
        const d = Math.hypot(cand[c + 1] + 80 - acx, cand[c + 2] + 72 - acy);
        if (d < bestD) { bestD = d; bx = cand[c + 1]; by = cand[c + 2]; }
      }
      const sdz = sideScores(bx, by);
      const edge = sdz.length ? sdz.reduce((a, c) => a + c, 0) * 4 / sdz.length : 0;
      if (opt.debug) console.log('screen-mode', JSON.stringify({ nu, nv, bestS: +bestS.toFixed(2), bx, by, edge: +edge.toFixed(2) }));
      if (opt.debugPlace) opt.debugPlace({ w, h, u0, v0, Lm, actL: am, bx, by, bestS, acx, acy, aTot, edge,
        at: (ox, oy) => ({ sides: sidesAt(ox, oy), out: outsideAt(ox, oy), plain: plainAt(ox, oy), grid: gridAt(ox, oy), act: aTot > 0 ? boxSum(SA, w, h, ox, oy, 160, 144) / aTot : 0 }) });
      return { bx, by, edge, sides: sidesAt(bx, by) };
    };
    // grid of the whole screen (processWhole): every window gets a mark, see 16-window-score.js
    if (opt.whole) {
      const { bx, by, scores } = screenWindow(), k = by * scores.nx + bx, density = scores.dither.photo[k], ringDensity = scores.dither.ring[k];
      const hasPhoto = density > 0.06 && ringDensity <= TUNE.ringMax * density;
      return { S: screenAffine(region, 0, bx, by), mode: hasPhoto ? 'photo' : 'screen', hasPhoto, rotation: 0, inverted: false, density, ringDensity, scores };
    }
    const pos = []; for (let i = 0; i < n; i++) if (al[i] > 0) pos.push(al[i]);
    pos.sort((a, b) => a - b);
    const aMed = pos.length ? pos[pos.length >> 1] : 1;
    const actL = new Float32Array(n);
    for (let i = 0; i < n; i++) actL[i] = Math.min(1, Math.max(0, al[i] / (3 * aMed + 1e-6) - 0.3));
    const rots = opt.rotations === false ? [0] : [0, 1, 2, 3];
    let best = null;
    const perRot = [];
    for (const r of rots) {
      const V = rotView(nu, nv, r), w = V.w, h = V.h, m = w * h;
      const dark = new Float32Array(m), act = new Float32Array(m);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = V.idx(x, y); dark[y * w + x] = -Lm[k]; act[y * w + x] = actL[k]; }
      const mean4 = boxMean(dark, w, h, 2);
      const dd = new Float32Array(m), sq = new Float32Array(m);
      for (let i = 0; i < m; i++) { dd[i] = dark[i] - mean4[i]; sq[i] = dd[i] * dd[i]; }
      const rms = boxMean(sq, w, h, 4);
      const dn = new Float32Array(m);
      for (let i = 0; i < m; i++) dn[i] = dd[i] / (Math.sqrt(Math.max(0, rms[i])) + 4);
      let bestPh = null;
      const phaseScores = [];
      // inverted palettes are rare and indistinguishable from a 1-cell shift of the checkerboard: assume normal
      for (let sign = 1; sign >= (opt.allowInverted ? -1 : 1); sign -= 2) for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
        let s = 0;
        for (let y = 0; y < h; y++) {
          const rr = DITHER_REF[(((y - py) % 4) + 4) % 4];
          for (let x = 0; x < w; x++) s += dn[y * w + x] * rr[(((x - px) % 4) + 4) % 4];
        }
        s *= sign;
        phaseScores.push({ px, py, sign, s });
        if (!bestPh || s > bestPh.s) bestPh = { px, py, sign, s };
      }
      const ev = new Float32Array(m);
      for (let y = 0; y < h; y++) {
        const rr = DITHER_REF[(((y - bestPh.py) % 4) + 4) % 4];
        for (let x = 0; x < w; x++) ev[y * w + x] = bestPh.sign * dn[y * w + x] * rr[(((x - bestPh.px) % 4) + 4) % 4];
      }
      const EV = boxSumTable(ev, w, h), AC = boxSumTable(act, w, h);
      const totalAct = boxSum(AC, w, h, 0, 0, w, h);
      let bestP = null;
      for (let py = bestPh.py; py + 112 <= h; py += 4) for (let px = bestPh.px; px + 128 <= w; px += 4) {
        if (px < 16 || py < 16 || px + 144 > w || py + 128 > h) continue;
        const inside = boxSum(EV, w, h, px, py, 128, 112);
        const ring = boxSum(EV, w, h, px - 16, py - 16, 160, 144) - inside;
        const outAct = totalAct - boxSum(AC, w, h, px - 16, py - 16, 160, 144);
        const score = inside - ring - 0.5 * outAct;
        if (!bestP || score > bestP.score) bestP = { px, py, score, inside, ring, outAct };
      }
      // the 4x4 dither phase is reliable modulo 2 only: compare the +-2 alternatives with edge cues
      if (bestP) {
        const lumR = new Float32Array(m);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lumR[y * w + x] = Lm[V.idx(x, y)];
        const lineStd = (x0, y0, dx, dy, len) => {
          let s = 0, s2 = 0, c = 0;
          for (let k = 0; k < len; k++) { const x = x0 + dx * k, y = y0 + dy * k; if (x < 0 || y < 0 || x >= w || y >= h) continue; const v = lumR[y * w + x]; s += v; s2 += v * v; c++; }
          return c ? Math.sqrt(Math.max(0, s2 / c - (s / c) ** 2)) : 0;
        };
        const edgeScore = (px, py) => {
          // photo side varies, frame side is usually plain along the photo border (normalised per side)
          const e = (a, b) => (a - b) / (a + b + 5);
          const l = e(lineStd(px, py, 0, 1, 112), lineStd(px - 1, py, 0, 1, 112));
          const r = e(lineStd(px + 127, py, 0, 1, 112), lineStd(px + 128, py, 0, 1, 112));
          const t = e(lineStd(px, py, 1, 0, 128), lineStd(px, py - 1, 1, 0, 128));
          const b = e(lineStd(px, py + 111, 1, 0, 128), lineStd(px, py + 112, 1, 0, 128));
          return l + r + t + b;
        };
        let best2 = null;
        const ditherAt = (px, py) => {
          // dither evidence with the reference anchored at this exact origin
          let s = 0;
          for (let y = py; y < py + 112; y++) { const rr = DITHER_REF[(y - py) & 3]; for (let x = px; x < px + 128; x++) s += bestPh.sign * dn[y * w + x] * rr[(x - px) & 3]; }
          return s;
        };
        const d0 = Math.max(1e-6, ditherAt(bestP.px, bestP.py));
        // the checkerboard part of the dither only fixes (x + y) mod 2: test every such offset nearby
        for (let oy = -4; oy <= 4; oy++) for (let ox = -4; ox <= 4; ox++) {
          if ((ox + oy) & 1) continue;
          const px = bestP.px + ox, py = bestP.py + oy;
          if (px < 16 || py < 16 || px + 144 > w || py + 128 > h) continue;
          const outAct = totalAct - boxSum(AC, w, h, px - 16, py - 16, 160, 144);
          // dither change in units of "one 4-cell strip of photo", normalised edge evidence, frame content left out
          const dD = (ditherAt(px, py) - d0) / (d0 / 30);
          // (aligned activity outside the window is not used here: bezel and margin edges are aligned with the
          //  lattice too and would pull the window outwards)
          const s = dD + 0.5 * edgeScore(px, py);
          if (opt.debug) console.log('refine', ox, oy, 'dD', dD.toFixed(3), 'edge', (0.5 * edgeScore(px, py)).toFixed(3), 'out', (-(outAct - bestP.outAct) / 20).toFixed(3), 's', s.toFixed(3));
          if (!best2 || s > best2.s) best2 = { px, py, s };
        }
        if (best2 && (best2.px !== bestP.px || best2.py !== bestP.py)) { bestP.px = best2.px; bestP.py = best2.py; bestP.refined = true; }
      }
      const rec = { r, w, h, bestPh, bestP, AC, totalAct };
      perRot.push(rec);
    }
    // photos are normally upright: another orientation must be clearly better to win
    for (const rec of perRot) {
      if (!rec.bestP) continue;
      const adj = rec.r === 0 ? rec.bestP.score : rec.bestP.score / 1.25;
      if (!best || adj > best.adj) best = Object.assign(rec, { adj });
    }
    let rec = best || perRot[0];
    // photo evidence must clearly beat the other orientations / be dense enough
    const marginOf = (q) => {
      const others = perRot.filter(p => p !== q && p.bestP).map(p => p.bestP.inside);
      return others.length && q.bestP ? (q.bestP.inside - Math.max(...others)) / Math.max(1e-6, q.bestP.inside) : 1;
    };
    // dither looks alike in every orientation: without the album frame, a turned picture needs clear evidence
    const rec0 = perRot.find(p => p.r === 0);
    if (rec0 && rec !== rec0 && marginOf(rec) < TUNE.turnMargin) rec = rec0;
    const density = rec.bestP ? rec.bestP.inside / (128 * 112) : 0;
    const rotMargin = marginOf(rec);
    // (a camera picture is dithered inside its 128x112 window and its frame is drawn plainly: a checkered fill that goes on
    //  just as much around the window, like the bricks of a game, is not a picture)
    const ringDensity = rec.bestP ? rec.bestP.ring / (160 * 144 - 128 * 112) : 0;
    const hasPhoto = !!rec.bestP && density > 0.06 && rec.bestPh.s > 0 && ringDensity <= TUNE.ringMax * density;
    let r = rec.r, X, Y, mode, edges = null;
    if (hasPhoto) {
      X = rec.bestP.px - 16; Y = rec.bestP.py - 16; mode = 'photo';
      // A camera picture without the album frame is placed by its dither, which fixes x + y modulo 2 (the refinement
      // above only tries offsets that keep it). On a screen that smears each lit pixel into its neighbour, as the
      // front-lit GBA SP (AGS-001) does, the dither read off the cells moves by a pixel and that parity comes out wrong:
      // the window lands an odd number of cells off. The screen's own edges say where the 160x144 window is: an axis whose
      // two sides are both clearly seen at the best screen window takes its position from them, if together they flip
      // that parity (what the dither cannot see) and move the window less than most of the frame's width (a dark frame on
      // the black border of a GBA hides the screen's edge, and then the picture's own edges, 16 cells in, look like it).
      // An axis with one side unclear keeps the dither's (a smeared side is unclear where it truly lies: the cell outside
      // it is lit).
      if (TUNE.photoEdges && r === 0) {
        const scr = screenWindow(), sd = scr.sides, T = TUNE.side.trust;
        const clear = (a, b) => a != null && b != null && a >= T && b >= T;
        const dx = clear(sd[2], sd[3]) ? scr.bx - X : 0, dy = clear(sd[0], sd[1]) ? scr.by - Y : 0;
        const used = ((dx + dy) & 1) === 1 && Math.max(Math.abs(dx), Math.abs(dy)) <= TUNE.side.shiftMax;
        edges = { bx: scr.bx, by: scr.by, sides: sd.map((v) => (v == null ? null : +v.toFixed(3))), dx, dy, used };
        if (used) { X += dx; Y += dy; }
      }
    } else { const scr = screenWindow(); r = 0; mode = 'screen'; X = scr.bx; Y = scr.by; }
    const S = screenAffine(region, r, X, Y);
    return { S, mode, hasPhoto, rotation: r, inverted: rec.bestPh.sign < 0, phase: rec.bestPh, density, rotMargin, ringDensity, edges, perRot: perRot.map(p => ({ r: p.r, score: p.bestP ? p.bestP.score : null, inside: p.bestP ? p.bestP.inside : null })) };
  }

