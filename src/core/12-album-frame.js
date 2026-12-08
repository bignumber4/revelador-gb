  // ---------------------------------------------------------------- album frame
  // Album pictures are shown inside a fixed film-strip frame: number at the top left, strip and "A" icon at the bottom.
  // The frame is not symmetric, so matching it fixes the screen window and its orientation exactly, even when the picture
  // has little dither (bright, flat areas) and the dither evidence alone is ambiguous. A negative match means the palette
  // is inverted. Data, for the frame cells (the 160x144 screen minus the 128x112 picture) row by row: the shade of each
  // cell, 2 bits (0 = white .. 3 = black), and whether that shade is fixed, 1 bit. Not fixed: the picture number and a few
  // corner cells. The position marker in the strip moves with the picture number and is found on each reading.
  const ALBUM_LEVELS = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAADwAAAAAAAAAAAAAAP///////////////////////////8AAAP/wAAA8AAAAAAAAAAAAAAD////////////////////////////AAAD/8AAAPAAAAAAAAAAAAAAA////////////////////////////wAAA//VAADwAAAAAAAAAAAAAAP///////////////////////////9UAAP/1QAA8AAAAAAAAAAAAAAD////////////////////////////VAAD/9UAAPAAAAAAAAAAAAAAA////////////////////////////1QAA//VAADwAAAAAAAAAAAAAAP///////////////////////////9UAAP/1QAA8AAAAAAAAAAAAAAD////////////////////////////VAAD//UAA/AAAAAAAAAAAAAAA////////////////////////////9QAD//////wAAAAAAAAAAAAAAP///////////////////P/////////////////8AAAAAAAAAAAAAAD//////////////////////////////////////AAAAAAAAAAAAAAA//////////////////////////////////////wAAAAAAAAAAAAAAP///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VVV//VVV//1VVV/1VVV//VVVX/VVVX/9VVVf9VVVf/1UAA/1UAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//1AAP/1AAP//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VVV//VVV//1VVV/1VVV//VVVX/VVVX/9VVVf9VVVf/1UAA/1UAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//1AAP/1AAP//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VVV//VVV//1VVV/1VVV//VVVX/VVVX/9VVVf9VVVf/1UAA/1UAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//1AAP/1AAP//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VVV//VVV//1VVV/1VVV//VVVX/VVVX/9VVVf9VVVf/1UAA/1UAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//VAAD/VAAD/9UAAP9UAAP/1QAA/1QAA//1AAP/1AAP//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VVV//VVV//1VVV/1VVV//VVVX/VVVX/9VVVf9VVVf/1qoA/1UAA//YBYD/VAAD/+KqYP9UAAP/mQWY/1QAA/+h/Xj///////////////////////////////////////////9UAAP/k8ds////////////////////////////////////////////VAAD/5PHbP///////////////////////////////////////////1QAAFCT/2xVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUAABQl8dv///////////////////////////////////////////////8QJfHbzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMFCQBW////////////////////////////////////////////////wQlqtvdXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXVxUZ0F73V1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dVWyr391dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXVVy5vfdXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1Vd//3////////////////////////////////////////////////RV2/n8zMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzEFX1f////////////////////////////////////////////////8BFX9UAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFUKBVVQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABVVCg==';
  const ALBUM_FIXED = '//////////////////////////////////////////////////////////////////////////////////8AAAAAAAf//////////////////wAAAAAAB///////////////////AAAAAAAH//////////////////8AAAAAAAf//////////////////wAAAAAAB///////////////////AAAAAAAH//////////////////8AAAAAAAf//////////////////wAAAAAAB///////////////////AAAAAAAH//////////////////8AAAAAAAf/////////f////////wAAAAAAB///////////////////AAAAAAAH//////////////////8AAAAAAAf//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////v/////////////////////////7//////////////////////////n/////////////////////////93/////////////////////////////////////////////////////////////////////////////////////////////////////////9//////////////////////////z/////////////////////////+L///////////////////////8DzP9//////////////////////x/M=';
  const ALBUM_MIN = 0.45, ALBUM_MARGIN = 0.12; // match strength, and lead over any other orientation or offset
  let albumCache = null;
  function albumTemplate() {
    if (albumCache) return albumCache;
    const dec = (b64) => (typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary'));
    const lb = dec(ALBUM_LEVELS), mb = dec(ALBUM_FIXED);
    const level = new Int8Array(160 * 144).fill(-1), val = new Float64Array(160 * 144), use = new Uint8Array(160 * 144);
    const LUMA = [1, 0.67, 0.33, 0.05];
    let k = 0;
    for (let y = 0; y < 144; y++) for (let x = 0; x < 160; x++) {
      if (x >= 16 && x < 144 && y >= 16 && y < 128) continue;
      const lv = (lb.charCodeAt(k >> 2) >> (6 - 2 * (k & 3))) & 3, fixed = (mb.charCodeAt(k >> 3) >> (7 - (k & 7))) & 1;
      k++;
      if (!fixed) continue;
      const i = y * 160 + x;
      level[i] = lv; use[i] = 1; val[i] = LUMA[lv];
    }
    albumCache = { level, val, use, spectra: new Map() };
    return albumCache;
  }
  // Rewrite the frame of an album picture from the known drawing: thin lines and low-contrast edges are where reading
  // fails, and the drawing never changes. Kept as read: the picture number and the position marker of the strip, a 5x6
  // block 4 columns further for each picture, found as the block that differs most from the strip's regular pattern.
  // Only done when the reading already matches the drawing in most cells (another frame design is left as read).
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
  // Light over an album picture, measured on its frame, whose drawing is known. First, quickly, how much it varies: the
  // median brightness of the frame's white cells in each part of a 3 x 3 split of the window, brightest over dimmest
  // (1.0-1.6 on backlit screens; 3.5-5.4 on a Game Boy Color without its own light). Only when that spread passes
  // TUNE.frameLight is the light fitted: a gain and an offset that vary smoothly over the 160 x 144 window (bilinear
  // spline on 8 x 8 nodes with a smoothness penalty; inside the picture, where the frame says nothing, they carry on
  // smoothly from it) and the colour of each shade, fitted together and robustly (scratches and glare on the frame weigh
  // little). Shades are in brightness order as seen: an inverted palette turns the drawing's shades round. Returns the
  // window's colours divided by that light and the shades' colours to start the reading from, used only if the frame's
  // white, light grey and black are clearly apart, as in the drawing. The frame has few dark grey cells, so that shade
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
        if (R === top.R && Math.abs(u - top.u) <= 2 && Math.abs(v - top.v) <= 2) continue;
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

