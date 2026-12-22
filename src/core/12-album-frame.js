  // ---------------------------------------------------------------- album frame
  // Album pictures are shown inside a fixed film-strip frame: a white band along the top, sprocket holes down both sides,
  // and a strip and an icon along the bottom. The frame is not symmetric, so matching it fixes the screen window and its
  // orientation exactly, even when the picture has little dither (bright, flat areas) and the dither evidence alone is
  // ambiguous. A negative match means the palette is inverted. Only a sketch of the frame is kept: where its large plain
  // shapes lie on the 160x144 screen, as rectangles of one shade (0 = white, 1 = light grey, 3 = black). What it leaves
  // out (the picture number, the edge rows of each hole, the icon at the bottom left and the dashes and frames of the
  // strip along the bottom) is read from the photo.
  const ALBUM_MIN = 0.45, ALBUM_MARGIN = 0.12; // match strength, and lead over any other orientation or offset
  let albumCache = null;
  function albumSketch() {
    const level = new Int8Array(160 * 144).fill(-1);
    const fill = (x, y, w, h, s) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) level[j * 160 + i] = s; };
    fill(0, 0, 160, 3, 0); // white band along the top
    fill(0, 3, 160, 125, 3); // black around the picture
    fill(16, 16, 128, 112, -1); // the picture
    fill(16, 3, 45, 13, -1); // the picture number
    for (const x of [3, 146]) {
      // a white tab under the band at each corner, with a light grey band on its left
      fill(x, 3, 11, 8, 0); fill(x, 6, 3, 5, 1); fill(x, 11, 11, 1, -1);
      // sprocket holes, 11 x 12 cells every 24 rows: light grey along the top and the left, white inside (their first,
      // fifth and last rows, with the rounded corners, are left out)
      for (let y = 24; y < 128; y += 24) { fill(x, y, 11, 12, -1); fill(x, y + 1, 11, 3, 1); fill(x, y + 5, 3, 6, 1); fill(x + 3, y + 5, 8, 6, 0); }
    }
    fill(0, 124, 14, 20, -1); // the icon at the bottom left
    fill(0, 128, 160, 16, -1); // the strip along the bottom: only its plain bands (its dashes and frames are left out)
    fill(14, 128, 132, 3, 3); fill(14, 131, 132, 1, 1); fill(14, 132, 132, 1, 3); fill(14, 134, 132, 1, 3);
    fill(14, 139, 132, 1, 3); fill(14, 141, 132, 1, 3); fill(14, 142, 132, 2, 0);
    return level;
  }
  function albumTemplate() {
    if (albumCache) return albumCache;
    const level = albumSketch(), val = new Float64Array(160 * 144), use = new Uint8Array(160 * 144);
    const LUMA = [1, 0.67, 0.33, 0.05];
    for (let i = 0; i < 160 * 144; i++) if (level[i] >= 0) { use[i] = 1; val[i] = LUMA[level[i]]; }
    albumCache = { level, val, use, spectra: new Map() };
    return albumCache;
  }
  // Rewrite the cells of the sketch in the frame of an album picture: thin lines and low-contrast edges are where reading
  // fails, and those shapes never change. Kept as read: everything the sketch leaves out, and the position marker of the
  // strip, a 5x6 block 4 columns further for each picture (its dark grey border crosses two of the strip's black bands),
  // found as the block that differs most from the sketch. Only done when the reading already matches the sketch in most
  // cells (another frame design is left as read).
  function snapAlbumFrame(labels, conf) {
    const T = albumTemplate();
    // agreement in light (0, 1) versus dark (2, 3): uneven lighting swaps neighbouring shades, another design does not match
    let same = 0, n = 0;
    for (let i = 0; i < 160 * 144; i++) if (T.level[i] >= 0) { n++; if ((labels[i] >= 2) === (T.level[i] >= 2)) same++; }
    if (!n || same / n < 0.85) return { snapped: false, agree: n ? same / n : 0 };
    let best = -1, bestX = -1;
    for (let num = 1; num <= 30; num++) {
      const x0 = 4 * num + 19;
      if (x0 + 4 >= 160) break;
      let diff = 0;
      for (let y = 134; y <= 139; y++) for (let x = x0; x <= x0 + 4; x++) { const i = y * 160 + x; if (T.level[i] >= 0 && labels[i] !== T.level[i]) diff++; }
      if (diff > best) { best = diff; bestX = x0; }
    }
    const marker = best >= 6 ? bestX : -1;
    for (let i = 0; i < 160 * 144; i++) {
      if (T.level[i] < 0) continue;
      const x = i % 160, y = (i / 160) | 0;
      if (marker >= 0 && y >= 134 && y <= 139 && x >= marker && x <= marker + 4) continue;
      labels[i] = T.level[i]; conf[i] = 1;
    }
    return { snapped: true, agree: same / n, marker };
  }
  // Light over an album picture, measured on the cells of its frame given by the sketch. First, how much it varies: the
  // median brightness of the frame's white cells in each part of a 3 x 3 split of the window, brightest over dimmest
  // (1.0-1.6 on backlit screens; 3.5-5.4 on a Game Boy Color without its own light). Only when that spread passes
  // TUNE.frameLight is the light fitted: a gain and an offset that vary smoothly over the 160 x 144 window (bilinear
  // spline on 8 x 8 nodes with a smoothness penalty; inside the picture, where the frame says nothing, they carry on
  // smoothly from it) and the colour of each shade, fitted together and robustly (scratches and glare on the frame weigh
  // little). Shades are in brightness order as seen: an inverted palette turns the sketch's shades round. Returns the
  // window's colours divided by that light and the shades' colours to start the reading from, used only if the frame's
  // white, light grey and black are clearly apart, as they should be. The sketch has no dark grey cells, so that shade
  // starts halfway between light grey and black.
  function frameLight(rgb, inverted) {
    const T = albumTemplate(), Gn = 8, nn = Gn * Gn, m = 2 * nn, lam = 1, iters = 12;
    const Y = (v) => 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2];
    const white = inverted ? 3 : 0, parts = [[], [], [], [], [], [], [], [], []];
    for (let i = 0; i < 160 * 144; i++) {
      if (T.level[i] !== white) continue;
      const x = i % 160, y = (i / 160) | 0;
      parts[Math.min(2, Math.floor(y / 48)) * 3 + Math.min(2, Math.floor(x * 3 / 160))].push(0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]);
    }
    const meds = parts.filter((v) => v.length >= 10).map((v) => { v.sort((a, b) => a - b); return v[v.length >> 1]; });
    const spread = meds.length >= 2 ? Math.max(...meds) / Math.max(1, Math.min(...meds)) : 1;
    if (!(spread > TUNE.frameLight)) return { spread, used: false };
    const nodes = (x, y) => {
      const fx0 = Math.min(Gn - 1.000001, (x + 0.5) / 160 * (Gn - 1)), fy0 = Math.min(Gn - 1.000001, (y + 0.5) / 144 * (Gn - 1));
      const xi = Math.floor(fx0), yi = Math.floor(fy0), fx = fx0 - xi, fy = fy0 - yi, q = yi * Gn + xi;
      return { q: [q, q + 1, q + Gn, q + Gn + 1], w: [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy] };
    };
    const cells = [];
    for (let i = 0; i < 160 * 144; i++) {
      if (T.level[i] < 0) continue;
      cells.push({ i, k: inverted ? 3 - T.level[i] : T.level[i], nd: nodes(i % 160, (i / 160) | 0), rw: 1 });
    }
    let gN = new Float64Array(nn).fill(1), oN = new Float64Array(nn);
    const at = (nd) => { let g = 0, o = 0; for (let a = 0; a < 4; a++) { g += nd.w[a] * gN[nd.q[a]]; o += nd.w[a] * oN[nd.q[a]]; } return [Math.max(0.05, g), o]; };
    let mu = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], wsum = [0, 0, 0, 0];
    for (let it = 0; it < iters; it++) {
      // each shade's colour from the frame cells corrected by the current light
      const s = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      wsum = [0, 0, 0, 0];
      for (const c of cells) {
        const [g, o] = at(c.nd);
        wsum[c.k] += c.rw;
        for (let ch = 0; ch < 3; ch++) s[c.k][ch] += c.rw * (rgb[c.i * 3 + ch] - o) / g;
      }
      mu = s.map((v, k) => (wsum[k] > 0 ? v.map((x) => x / wsum[k]) : mu[k]));
      // the light from the shades' colours: rgb ~ g mu + o in every channel
      const N = new Array(m * m).fill(0), r = new Array(m).fill(0);
      for (const c of cells) {
        const u = mu[c.k], y0 = rgb[c.i * 3], y1 = rgb[c.i * 3 + 1], y2 = rgb[c.i * 3 + 2];
        const smm = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], sm = u[0] + u[1] + u[2];
        const smy = u[0] * y0 + u[1] * y1 + u[2] * y2, sy = y0 + y1 + y2;
        for (let a = 0; a < 4; a++) {
          const p = c.nd.q[a], wp = c.rw * c.nd.w[a];
          r[p] += wp * smy; r[nn + p] += wp * sy;
          for (let b = 0; b < 4; b++) {
            const q = c.nd.q[b], ww = wp * c.nd.w[b];
            N[p * m + q] += ww * smm; N[p * m + nn + q] += ww * sm; N[(nn + p) * m + q] += ww * sm; N[(nn + p) * m + nn + q] += ww * 3;
          }
        }
      }
      const lvl = (mu[0][0] + mu[0][1] + mu[0][2]) / 3, per = cells.length / nn;
      const lg = lam * per * lvl * lvl * 0.05, lo = lam * per * 0.05;
      for (let yy = 0; yy < Gn; yy++) for (let xx = 0; xx < Gn; xx++) {
        const a = yy * Gn + xx;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (xx + dx >= Gn || yy + dy >= Gn) continue;
          const b = (yy + dy) * Gn + xx + dx;
          N[a * m + a] += lg; N[b * m + b] += lg; N[a * m + b] -= lg; N[b * m + a] -= lg;
          N[(nn + a) * m + nn + a] += lo; N[(nn + b) * m + nn + b] += lo; N[(nn + a) * m + nn + b] -= lo; N[(nn + b) * m + nn + a] -= lo;
        }
        N[a * m + a] += 1e-3 * lg; r[a] += 1e-3 * lg; N[(nn + a) * m + nn + a] += 1e-3 * lo;
      }
      const sol = solveLin(N, r, m);
      if (!sol) return null;
      for (let q = 0; q < nn; q++) { gN[q] = sol[q]; oN[q] = sol[nn + q]; }
      // robust weights against the median residual
      const res = cells.map((c) => {
        const [g, o] = at(c.nd);
        let e = 0;
        for (let ch = 0; ch < 3; ch++) e += (rgb[c.i * 3 + ch] - (g * mu[c.k][ch] + o)) ** 2;
        return Math.sqrt(e / 3);
      });
      const med = res.slice().sort((a, b) => a - b)[res.length >> 1] || 1;
      cells.forEach((c, k) => { const z = res[k] / (4 * med); c.rw = z < 1 ? (1 - z * z) ** 2 : 0; });
    }
    // the whole window's colours divided by the light (mean gain 1, so the colours stay near those seen)
    const gain = new Float32Array(160 * 144), off = new Float32Array(160 * 144);
    let mg = 0;
    for (let y = 0; y < 144; y++) for (let x = 0; x < 160; x++) { const [g, o] = at(nodes(x, y)); gain[y * 160 + x] = g; off[y * 160 + x] = o; mg += g; }
    mg /= 160 * 144;
    const out = new Float32Array(rgb.length);
    for (let i = 0; i < 160 * 144; i++) {
      const g = gain[i] / mg;
      for (let ch = 0; ch < 3; ch++) out[i * 3 + ch] = (rgb[i * 3 + ch] - off[i]) / g;
    }
    const init = mu.map((v) => v.map((x) => x * mg));
    init[2] = init[1].map((x, ch) => (x + init[3][ch]) / 2);
    const y0 = Y(mu[0]), y1 = Y(mu[1]), y3 = Y(mu[3]), span = y0 - y3, gap = TUNE.frameLightGap * span;
    const ok = span > 0 && y0 - y1 > gap && y1 - y3 > gap && wsum[0] >= 50 && wsum[1] >= 50 && wsum[3] >= 50;
    return { rgb: out, init, spread, used: ok, field: { gain, off } };
  }
  // Album picture under light even enough (frameLight's spread at most TUNE.frameLight): the frame and the picture are
  // read together. The light is a gain and an offset that vary smoothly over the 160 x 144 window (bilinear spline on
  // nodes x nodes points, smoothness penalty), first measured on the frame's cells, whose shades the sketch gives, then on
  // the frame and the picture together, starting from the picture's first reading (start, 128 x 112, shades in brightness
  // order as seen), with the picture's cells weighing picW each. Every shade's colour (dark grey too, which the frame
  // lacks) is the same all over the screen once the light is divided out, so it is taken from the cells of both. Then
  // the picture's cells are read again against those colours (a Gaussian per shade, their spreads pulled toward the shared
  // one as in classifyGMM), and the light measured again with them, a few times. The frame keeps the light honest near
  // the edges of the picture, where the picture's own model drifts when one shade is missing or rare there; the
  // picture's cells carry it inside, where the frame says nothing. Not used on a reflective screen lit unevenly (a Game
  // Boy Color without its own light): the bezel shades the frame at the screen's edge and the middle is brighter than
  // anything a smooth surface fitted to the frame can give, and frameLight with the picture's own model reads it better.
  function frameRead(rgb, inverted, start) {
    const R = TUNE.frameRead, T = albumTemplate(), Gn = R.nodes, nn = Gn * Gn, m = 2 * nn, W = 160, N = 160 * 144;
    const Y = (v) => 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2];
    const nq = new Int32Array(N * 4), nw = new Float32Array(N * 4);
    for (let y = 0; y < 144; y++) for (let x = 0; x < W; x++) {
      const fx0 = Math.min(Gn - 1.000001, (x + 0.5) / W * (Gn - 1)), fy0 = Math.min(Gn - 1.000001, (y + 0.5) / 144 * (Gn - 1));
      const xi = Math.floor(fx0), yi = Math.floor(fy0), fx = fx0 - xi, fy = fy0 - yi, b = yi * Gn + xi, i = (y * W + x) * 4;
      nq[i] = b; nq[i + 1] = b + 1; nq[i + 2] = b + Gn; nq[i + 3] = b + Gn + 1;
      nw[i] = (1 - fx) * (1 - fy); nw[i + 1] = fx * (1 - fy); nw[i + 2] = (1 - fx) * fy; nw[i + 3] = fx * fy;
    }
    const frame = [], pic = [], lab = new Uint8Array(N), wt = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = i % W, y = (i / W) | 0;
      if (T.level[i] >= 0) { frame.push(i); lab[i] = inverted ? 3 - T.level[i] : T.level[i]; wt[i] = 1; }
      else if (x >= 16 && x < 144 && y >= 16 && y < 128) pic.push(i);
    }
    const both = frame.concat(pic);
    let gain = new Float32Array(N).fill(1), off = new Float32Array(N);
    let mu = [[255, 255, 255], [170, 170, 170], [85, 85, 85], [0, 0, 0]];
    // the light from the shades' colours: rgb ~ g mu + o in every channel, over the given cells with their weights
    const fitLight = (cells) => {
      const A = new Array(m * m).fill(0), r = new Array(m).fill(0);
      for (const i of cells) {
        const ww = wt[i]; if (!(ww > 0)) continue;
        const u = mu[lab[i]], y0 = rgb[i * 3], y1 = rgb[i * 3 + 1], y2 = rgb[i * 3 + 2];
        const smm = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], sm = u[0] + u[1] + u[2], smy = u[0] * y0 + u[1] * y1 + u[2] * y2, sy = y0 + y1 + y2;
        for (let a = 0; a < 4; a++) {
          const p = nq[i * 4 + a], wp = ww * nw[i * 4 + a];
          r[p] += wp * smy; r[nn + p] += wp * sy;
          for (let b = 0; b < 4; b++) {
            const q = nq[i * 4 + b], w2 = wp * nw[i * 4 + b];
            A[p * m + q] += w2 * smm; A[p * m + nn + q] += w2 * sm; A[(nn + p) * m + q] += w2 * sm; A[(nn + p) * m + nn + q] += w2 * 3;
          }
        }
      }
      const lvl = Y(mu[inverted ? 3 : 0]), per = cells.length / nn, lg = R.smooth * per * lvl * lvl * 0.05, lo = R.smooth * per * 0.05;
      for (let yy = 0; yy < Gn; yy++) for (let xx = 0; xx < Gn; xx++) {
        const a = yy * Gn + xx;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (xx + dx >= Gn || yy + dy >= Gn) continue;
          const b = (yy + dy) * Gn + xx + dx;
          A[a * m + a] += lg; A[b * m + b] += lg; A[a * m + b] -= lg; A[b * m + a] -= lg;
          A[(nn + a) * m + nn + a] += lo; A[(nn + b) * m + nn + b] += lo; A[(nn + a) * m + nn + b] -= lo; A[(nn + b) * m + nn + a] -= lo;
        }
        A[a * m + a] += 1e-3 * lg; r[a] += 1e-3 * lg; A[(nn + a) * m + nn + a] += 1e-3 * lo;
      }
      const sol = solveLin(A, r, m);
      if (!sol) return false;
      let mg = 0;
      for (let i = 0; i < N; i++) {
        let g = 0, o = 0;
        for (let a = 0; a < 4; a++) { g += nw[i * 4 + a] * sol[nq[i * 4 + a]]; o += nw[i * 4 + a] * sol[nn + nq[i * 4 + a]]; }
        gain[i] = Math.max(0.05, g); off[i] = o; mg += gain[i];
      }
      // mean gain 1, so the colours stay near those seen
      mg /= N;
      for (let i = 0; i < N; i++) gain[i] /= mg;
      mu = mu.map((v) => v.map((x) => x * mg));
      return true;
    };
    // each shade's colour from the given cells with the light divided out
    const shades = (cells, ks) => {
      const s = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], n = [0, 0, 0, 0];
      for (const i of cells) {
        const k = lab[i]; if (!ks.includes(k) || !(wt[i] > 0)) continue;
        n[k] += wt[i];
        for (let ch = 0; ch < 3; ch++) s[k][ch] += wt[i] * (rgb[i * 3 + ch] - off[i]) / gain[i];
      }
      for (const k of ks) if (n[k] > 0) mu[k] = s[k].map((v) => v / n[k]);
    };
    // weights against scratches and glare: cells far from their shade, against the median, weigh little
    const robust = (cells) => {
      const res = cells.map((i) => { let e = 0; for (let ch = 0; ch < 3; ch++) e += (rgb[i * 3 + ch] - (gain[i] * mu[lab[i]][ch] + off[i])) ** 2; return Math.sqrt(e / 3); });
      const med = res.slice().sort((a, b) => a - b)[res.length >> 1] || 1;
      cells.forEach((i, k) => { const z = res[k] / (4 * med); wt[i] = (z < 1 ? (1 - z * z) ** 2 : 0) * (T.level[i] >= 0 ? 1 : R.picW); });
    };
    // 1. the light and the shades on the frame alone
    shades(frame, [0, 1, 3]);
    for (let it = 0; it < R.frameIters; it++) {
      if (!fitLight(frame)) return null;
      shades(frame, [0, 1, 3]);
      robust(frame);
    }
    // 2. frame and picture together, the picture as first read
    for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) { const c = (j + 16) * W + i + 16; lab[c] = start[j * 128 + i]; wt[c] = R.picW; }
    for (let it = 0; it < R.startIters; it++) {
      shades(both, [0, 1, 2, 3]);
      if (!fitLight(both)) return null;
      robust(both);
    }
    // 3. the picture read again against the shades, and the light measured again
    let cov = [0, 1, 2, 3].map(() => [100, 0, 0, 0, 100, 0, 0, 0, 100]);
    const prior = [0.25, 0.25, 0.25, 0.25], x = new Float32Array(N * 3), score = new Float32Array(N * 4), out = new Uint8Array(N);
    for (let it = 0; it < R.iters; it++) {
      for (const i of pic) for (let ch = 0; ch < 3; ch++) x[i * 3 + ch] = (rgb[i * 3 + ch] - off[i]) / gain[i];
      const ic = cov.map((C) => inv3(C) || { inv: [0.01, 0, 0, 0, 0.01, 0, 0, 0, 0.01], det: 1e6 });
      const ld = ic.map((c) => 0.5 * Math.log(Math.max(1e-9, c.det))), lp = prior.map((p) => Math.log(p));
      for (const i of pic) {
        let best = -1e30, bk = 0;
        for (let k = 0; k < 4; k++) {
          const d0 = x[i * 3] - mu[k][0], d1 = x[i * 3 + 1] - mu[k][1], d2 = x[i * 3 + 2] - mu[k][2], M = ic[k].inv;
          const q = d0 * (M[0] * d0 + M[1] * d1 + M[2] * d2) + d1 * (M[3] * d0 + M[4] * d1 + M[5] * d2) + d2 * (M[6] * d0 + M[7] * d1 + M[8] * d2);
          const s = -0.5 * q - ld[k] + lp[k];
          score[i * 4 + k] = s;
          if (s > best) { best = s; bk = k; }
        }
        out[i] = bk;
      }
      if (it === R.iters - 1) break;
      const cnt = [0, 0, 0, 0], sm = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], sq = [0, 1, 2, 3].map(() => new Array(9).fill(0));
      for (const i of pic) {
        const k = out[i]; cnt[k]++;
        for (let a = 0; a < 3; a++) { sm[k][a] += x[i * 3 + a]; for (let b = 0; b < 3; b++) sq[k][a * 3 + b] += x[i * 3 + a] * x[i * 3 + b]; }
      }
      for (let k = 0; k < 4; k++) {
        if (cnt[k] < 8) continue;
        mu[k] = sm[k].map((v) => v / cnt[k]);
        const C = new Array(9);
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a * 3 + b] = sq[k][a * 3 + b] / cnt[k] - mu[k][a] * mu[k][b];
        for (let a = 0; a < 3; a++) C[a * 4] += 4;
        cov[k] = C; prior[k] = Math.max(0.02, cnt[k] / pic.length);
      }
      if (TUNE.pool > 0) {
        const Cp = new Array(9).fill(0);
        let cw = 0;
        for (let k = 0; k < 4; k++) { if (cnt[k] < 8) continue; for (let e = 0; e < 9; e++) Cp[e] += cnt[k] * cov[k][e]; cw += cnt[k]; }
        if (cw > 0) cov = cov.map((C) => C.map((v, e) => (1 - TUNE.pool) * v + TUNE.pool * Cp[e] / cw));
      }
      // the light again, with the picture's cells as now read (those clearly of one shade)
      for (const i of pic) {
        const k = out[i];
        let s2 = -1e30;
        for (let q = 0; q < 4; q++) if (q !== k && score[i * 4 + q] > s2) s2 = score[i * 4 + q];
        lab[i] = k; wt[i] = score[i * 4 + k] - s2 >= 1 ? R.picW : 0;
      }
      if (!fitLight(both)) return null;
    }
    const labels = new Uint8Array(128 * 112), conf = new Float32Array(128 * 112);
    for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) {
      const c = (j + 16) * W + i + 16, k = out[c];
      let s2 = -1e30;
      for (let q = 0; q < 4; q++) if (q !== k && score[c * 4 + q] > s2) s2 = score[c * 4 + q];
      labels[j * 128 + i] = k; conf[j * 128 + i] = 1 - Math.exp(-(score[c * 4 + k] - s2));
    }
    return { labels, conf };
  }
  // How far the frame cells are from their shades under a light already measured (field, from frameLight), as a share
  // of white to black (median): smallest when the cells are read at their centres. The shades' colours are taken again
  // from these cells.
  function frameResidual(rgb, inverted, field) {
    const T = albumTemplate(), s = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], n = [0, 0, 0, 0];
    for (let i = 0; i < 160 * 144; i++) {
      if (T.level[i] < 0) continue;
      const k = inverted ? 3 - T.level[i] : T.level[i];
      n[k]++;
      for (let ch = 0; ch < 3; ch++) s[k][ch] += (rgb[i * 3 + ch] - field.off[i]) / Math.max(0.05, field.gain[i]);
    }
    const mu = s.map((v, k) => v.map((x) => x / Math.max(1, n[k])));
    const res = [];
    for (let i = 0; i < 160 * 144; i++) {
      if (T.level[i] < 0) continue;
      const k = inverted ? 3 - T.level[i] : T.level[i], g = Math.max(0.05, field.gain[i]);
      let e = 0;
      for (let ch = 0; ch < 3; ch++) e += (rgb[i * 3 + ch] - (g * mu[k][ch] + field.off[i])) ** 2;
      res.push(Math.sqrt(e / 3));
    }
    res.sort((a, b) => a - b);
    const Y = (v) => 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2];
    return res[res.length >> 1] / Math.max(1, Math.abs(Y(mu[0]) - Y(mu[3])));
  }
  // the template as it lies in the unrotated cell grid when the screen is seen with view rotation r (see rotView)
  function rotTemplate(T, r) {
    const tw = r & 1 ? 144 : 160, th = r & 1 ? 160 : 144;
    const val = new Float64Array(tw * th), use = new Uint8Array(tw * th);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      let s, t;
      if (r === 0) { s = x; t = y; } else if (r === 1) { t = x; s = 159 - y; } else if (r === 2) { s = 159 - x; t = 143 - y; } else { t = 143 - x; s = y; }
      val[y * tw + x] = T.val[t * 160 + s]; use[y * tw + x] = T.use[t * 160 + s];
    }
    return { tw, th, val, use };
  }
  // spectra of the zero-mean masked template and of its mask, cached per FFT size and rotation
  function albumSpectra(N, r) {
    const T = albumTemplate(), key = N + ':' + r;
    if (T.spectra.has(key)) return T.spectra.get(key);
    const R = rotTemplate(T, r);
    let n = 0, mean = 0;
    for (let k = 0; k < R.use.length; k++) if (R.use[k]) { n++; mean += R.val[k]; }
    mean /= n;
    const tre = new Float64Array(N * N), tim = new Float64Array(N * N), mre = new Float64Array(N * N), mim = new Float64Array(N * N);
    let ss = 0;
    for (let y = 0; y < R.th; y++) for (let x = 0; x < R.tw; x++) {
      const k = y * R.tw + x;
      if (!R.use[k]) continue;
      const z = R.val[k] - mean;
      tre[y * N + x] = z; mre[y * N + x] = 1; ss += z * z;
    }
    fft2(tre, tim, N); fft2(mre, mim, N);
    const out = { tw: R.tw, th: R.th, tre, tim, mre, mim, n, ss };
    T.spectra.set(key, out);
    return out;
  }
  function ifft2(re, im, n) {
    for (let k = 0; k < re.length; k++) im[k] = -im[k];
    fft2(re, im, n);
    const s = 1 / (n * n);
    for (let k = 0; k < re.length; k++) { re[k] *= s; im[k] = -im[k] * s; }
  }
  // normalized cross-correlation of the frame template with the cell lumas Lm (nu x nv) at every offset and rotation.
  // Returns the window origin (X, Y) in the rotated view, or null when the album frame is not clearly there.
  function matchAlbumFrame(Lm, nu, nv, rots, debug) {
    let N = 16;
    while (N < Math.max(nu, nv)) N <<= 1;
    const NN = N * N;
    const lre = new Float64Array(NN), lim = new Float64Array(NN), sre = new Float64Array(NN), sim = new Float64Array(NN);
    for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const v = Lm[y * nu + x]; lre[y * N + x] = v; sre[y * N + x] = v * v; }
    fft2(lre, lim, N); fft2(sre, sim, N);
    const are = new Float64Array(NN), aim = new Float64Array(NN), bre = new Float64Array(NN), bim = new Float64Array(NN);
    const res = [];
    for (const r of rots) {
      const sp = albumSpectra(N, r);
      if (nu < sp.tw || nv < sp.th) continue;
      for (let k = 0; k < NN; k++) {
        // conj(template) x image and conj(mask) x image, packed as one complex signal; conj(mask) x image^2 apart
        const pr = sp.tre[k] * lre[k] + sp.tim[k] * lim[k], pi = sp.tre[k] * lim[k] - sp.tim[k] * lre[k];
        const qr = sp.mre[k] * lre[k] + sp.mim[k] * lim[k], qi = sp.mre[k] * lim[k] - sp.mim[k] * lre[k];
        are[k] = pr - qi; aim[k] = pi + qr;
        bre[k] = sp.mre[k] * sre[k] + sp.mim[k] * sim[k]; bim[k] = sp.mre[k] * sim[k] - sp.mim[k] * sre[k];
      }
      ifft2(are, aim, N); ifft2(bre, bim, N);
      const W = nu - sp.tw + 1, Hh = nv - sp.th + 1, ncc = new Float32Array(W * Hh);
      let hi = { c: -2, u: 0, v: 0 }, lo = { c: 2, u: 0, v: 0 };
      for (let v = 0; v < Hh; v++) for (let u = 0; u < W; u++) {
        const k = v * N + u, s1 = aim[k], varL = bre[k] - s1 * s1 / sp.n;
        const c = varL > 1e-6 ? are[k] / Math.sqrt(sp.ss * varL) : 0;
        ncc[v * W + u] = c;
        if (c > hi.c) hi = { c, u, v };
        if (c < lo.c) lo = { c, u, v };
      }
      res.push({ r, hi, lo, ncc, W, Hh });
    }
    if (!res.length) return null;
    // best match in one polarity; the runner-up is the best other orientation or offset more than 2 cells away
    const pick = (sign) => {
      let top = null;
      for (const R of res) { const b = sign > 0 ? R.hi : R.lo; if (!top || sign * b.c > top.c) top = { c: sign * b.c, r: R.r, u: b.u, v: b.v, R }; }
      let second = -1;
      for (const R of res) for (let v = 0; v < R.Hh; v++) for (let u = 0; u < R.W; u++) {
        // (a soft photo widens the peak: offsets of a few cells along the frame's long bands still correlate well, so they
        //  belong to the same match, TUNE.albumLobe)
        if (R === top.R && Math.abs(u - top.u) <= TUNE.albumLobe && Math.abs(v - top.v) <= TUNE.albumLobe) continue;
        const c = sign * R.ncc[v * R.W + u];
        if (c > second) second = c;
      }
      top.second = second;
      return top;
    };
    const pos = pick(1), neg = pick(-1);
    const m = pos.c >= neg.c ? pos : neg;
    if (debug) console.log('album frame', JSON.stringify({ N, pos: [pos.r, pos.c.toFixed(3), pos.second.toFixed(3)], neg: [neg.r, neg.c.toFixed(3), neg.second.toFixed(3)], perRot: res.map((R) => [R.r, R.hi.c.toFixed(3), R.lo.c.toFixed(3)]) }));
    if (m.c < ALBUM_MIN || m.c - m.second < ALBUM_MARGIN) return null;
    const { r, u, v } = m;
    let X, Y;
    if (r === 0) { X = u; Y = v; } else if (r === 1) { X = nv - 160 - v; Y = u; } else if (r === 2) { X = nu - 160 - u; Y = nv - 144 - v; } else { X = v; Y = nu - 144 - u; }
    return { r, X, Y, inverted: m === neg, ncc: m.c, margin: m.c - m.second };
  }

