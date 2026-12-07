  // ---------------------------------------------------------------- lattice locking / growth
  const TWO_PI = 2 * Math.PI;
  function wrapHalf(x) { return x - Math.round(x); }

  // lattice -> image mapping: homography H plus optional smooth polynomial warp P (lens distortion)
  function polyBasis(nu, nv, out) {
    out[0] = nu * nu; out[1] = nu * nv; out[2] = nv * nv;
    out[3] = nu * nu * nu; out[4] = nu * nu * nv; out[5] = nu * nv * nv; out[6] = nv * nv * nv;
    return out;
  }
  const _pb = new Float64Array(7), _fd = new Float64Array(2);
  function mapUV(M, u, v) {
    // S: the lattice is every k-th line of a finer one (an IPS panel's own pixels): (u, v) in Game Boy pixels -> fine lattice
    if (M.S) { u = M.S.k * u + M.S.ou; v = M.S.k * v + M.S.ov; }
    const u0 = u, v0 = v;
    if (M.P) {
      const P = M.P, nu = (u - P.uc) / P.su, nv = (v - P.vc) / P.sv;
      polyBasis(nu, nv, _pb);
      let du = 0, dv = 0;
      for (let k = 0; k < 7; k++) { du += P.cu[k] * _pb[k]; dv += P.cv[k] * _pb[k]; }
      u += du; v += dv;
    }
    if (M.D) { fieldAt(M.D, u0, v0, _fd); u += _fd[0]; v += _fd[1]; }
    const H = M.H, w = H[6] * u + H[7] * v + H[8];
    const x = (H[0] * u + H[1] * v + H[2]) / w, y = (H[3] * u + H[4] * v + H[5]) / w;
    return M.K ? distortPt(M.K, x, y) : [x, y];
  }
  // radial lens model about the image centre: undistorted = c + (d - c) / (1 + k1 |d - c|^2 / R^2)
  function distortPt(K, x, y) {
    const dx = x - K.cx, dy = y - K.cy, R2 = K.R * K.R;
    let fx = dx, fy = dy;
    for (let i = 0; i < 4; i++) { const f = 1 + K.k1 * (fx * fx + fy * fy) / R2; fx = dx * f; fy = dy * f; }
    return [K.cx + fx, K.cy + fy];
  }
  function undistortPt(K, x, y) {
    const dx = x - K.cx, dy = y - K.cy, f = 1 + K.k1 * (dx * dx + dy * dy) / (K.R * K.R);
    return [K.cx + dx / f, K.cy + dy / f];
  }
  function warpUV(M, u, v) {
    let du = 0, dv = 0;
    if (M.P) {
      const P = M.P, nu = (u - P.uc) / P.su, nv = (v - P.vc) / P.sv;
      polyBasis(nu, nv, _pb);
      for (let k = 0; k < 7; k++) { du += P.cu[k] * _pb[k]; dv += P.cv[k] * _pb[k]; }
    }
    if (M.D) { fieldAt(M.D, u, v, _fd); du += _fd[0]; dv += _fd[1]; }
    return [u + du, v + dv];
  }

  // Local correction field D: a bilinear grid over the lattice (a node every FIELD_STEP cells) holding small shifts that
  // the global model (homography, radial lens term, cubic polynomial) cannot follow, such as the sharp bend near the edge of
  // a phone picture. It is fitted to the tile residuals with a smoothness penalty, and tiles that disagree with their
  // neighbours are down-weighted. Outside the grid the edge values are kept.
  const FIELD_STEP = 16, FIELD_SMOOTH = 1.0, FIELD_RIDGE = 0.02;
  function fieldAt(D, u, v, out) {
    let x = (u - D.u0) / FIELD_STEP, y = (v - D.v0) / FIELD_STEP;
    x = x < 0 ? 0 : x > D.nx - 1.000001 ? D.nx - 1.000001 : x;
    y = y < 0 ? 0 : y > D.ny - 1.000001 ? D.ny - 1.000001 : y;
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, k = yi * D.nx + xi, nx = D.nx;
    const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    out[0] = D.du[k] * w00 + D.du[k + 1] * w10 + D.du[k + nx] * w01 + D.du[k + nx + 1] * w11;
    out[1] = D.dv[k] * w00 + D.dv[k + 1] * w10 + D.dv[k + nx] * w01 + D.dv[k + nx + 1] * w11;
    return out;
  }
  function newField(cons) {
    let umin = 1e9, umax = -1e9, vmin = 1e9, vmax = -1e9;
    for (const c of cons) { umin = Math.min(umin, c.ut); umax = Math.max(umax, c.ut); vmin = Math.min(vmin, c.vt); vmax = Math.max(vmax, c.vt); }
    const nx = Math.max(2, Math.ceil((umax - umin) / FIELD_STEP) + 1), ny = Math.max(2, Math.ceil((vmax - vmin) / FIELD_STEP) + 1);
    return { u0: umin, v0: vmin, nx, ny, du: new Float64Array(nx * ny), dv: new Float64Array(nx * ny) };
  }
  // add to D a smooth fit of the residuals c.res (lattice cells, measured against the full current model)
  function fitField(cons, D) {
    const nx = D.nx, ny = D.ny, n = nx * ny;
    const out = { u0: D.u0, v0: D.v0, nx, ny, du: D.du.slice(), dv: D.dv.slice() };
    const nodes = (c, idx, wt) => {
      let x = (c.ut - D.u0) / FIELD_STEP, y = (c.vt - D.v0) / FIELD_STEP;
      x = Math.max(0, Math.min(nx - 1.000001, x)); y = Math.max(0, Math.min(ny - 1.000001, y));
      const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, k = yi * nx + xi;
      idx[0] = k; idx[1] = k + 1; idx[2] = k + nx; idx[3] = k + nx + 1;
      wt[0] = (1 - fx) * (1 - fy); wt[1] = fx * (1 - fy); wt[2] = (1 - fx) * fy; wt[3] = fx * fy;
    };
    const idx = new Int32Array(4), wt = new Float64Array(4);
    for (const ax of [0, 1]) {
      const own = cons.filter((c) => c.axis === ax && c.w0 > 0 && isFinite(c.res));
      if (own.length < 8) continue;
      let rob = own.map(() => 1), inc = null;
      for (let it = 0; it < 3; it++) {
        const N = new Array(n * n).fill(0), r = new Array(n).fill(0);
        let sw = 0;
        own.forEach((c, i) => {
          const w = c.w0 * rob[i];
          if (w <= 0) return;
          nodes(c, idx, wt);
          for (let a = 0; a < 4; a++) {
            r[idx[a]] += w * wt[a] * c.res;
            for (let b = 0; b < 4; b++) N[idx[a] * n + idx[b]] += w * wt[a] * wt[b];
          }
          sw += w;
        });
        if (sw <= 0) break;
        const lam = FIELD_SMOOTH * sw / n, ridge = FIELD_RIDGE * sw / n;
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
          const a = y * nx + x;
          N[a * n + a] += ridge;
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            if (x + dx >= nx || y + dy >= ny) continue;
            const b = (y + dy) * nx + x + dx;
            N[a * n + a] += lam; N[b * n + b] += lam; N[a * n + b] -= lam; N[b * n + a] -= lam;
          }
        }
        const sol = solveLin(N, r, n);
        if (!sol) break;
        inc = sol;
        // down-weight tiles that disagree with the smooth field (wrong unwrap, glare, frame edges)
        rob = own.map((c) => { nodes(c, idx, wt); let f = 0; for (let a = 0; a < 4; a++) f += wt[a] * inc[idx[a]]; return tukey(c.res - f, 0.3); });
      }
      if (!inc) continue;
      const tgt = ax === 0 ? out.du : out.dv;
      for (let k = 0; k < n; k++) tgt[k] += inc[k];
    }
    return out;
  }

  function measureTile(L, M, uc, vc, T, S, buf) {
    const n = T * S, u0 = uc - T / 2, v0 = vc - T / 2;
    let sum = 0;
    // the lattice->image map is smooth over a tile: evaluate it on a 3x3 grid and interpolate bilinearly
    const gx = new Float64Array(9), gy = new Float64Array(9);
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const p = mapUV(M, u0 + a * T / 2, v0 + b * T / 2); gx[b * 3 + a] = p[0]; gy[b * 3 + a] = p[1]; }
    const halfN = n / 2;
    for (let j = 0; j < n; j++) {
      const fy = (j + 0.5) / halfN, by = fy < 1 ? 0 : 1, ty = fy - by;
      for (let i = 0; i < n; i++) {
        const fx = (i + 0.5) / halfN, bx = fx < 1 ? 0 : 1, tx = fx - bx;
        const k00 = by * 3 + bx, k10 = k00 + 1, k01 = k00 + 3, k11 = k00 + 4;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const X = gx[k00] * w00 + gx[k10] * w10 + gx[k01] * w01 + gx[k11] * w11;
        const Y = gy[k00] * w00 + gy[k10] * w10 + gy[k01] * w01 + gy[k11] * w11;
        const val = sGray(L, X, Y);
        buf[j * n + i] = val; sum += val;
      }
    }
    // detrended intensity along u (subtract running mean over one cell) and along v
    const du = measureTile._du && measureTile._du.length === n * n ? measureTile._du : (measureTile._du = new Float32Array(n * n));
    const dv = measureTile._dv && measureTile._dv.length === n * n ? measureTile._dv : (measureTile._dv = new Float32Array(n * n));
    const half = S >> 1;
    for (let j = 0; j < n; j++) {
      const row = j * n;
      for (let i = 0; i < n; i++) {
        let a = i - half, b = a + S - 1;
        if (a < 0) { b -= a; a = 0; } if (b > n - 1) { a -= b - (n - 1); b = n - 1; }
        let acc = 0;
        for (let k = a; k <= b; k++) acc += buf[row + k];
        // odd/even S: use exact one-period window
        du[row + i] = buf[row + i] - acc / (b - a + 1);
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let a = j - half, b = a + S - 1;
        if (a < 0) { b -= a; a = 0; } if (b > n - 1) { a -= b - (n - 1); b = n - 1; }
        let acc = 0;
        for (let k = a; k <= b; k++) acc += buf[k * n + i];
        dv[j * n + i] = buf[j * n + i] - acc / (b - a + 1);
      }
    }
    const han = measureTile._han && measureTile._han.length === n ? measureTile._han : (measureTile._han = (() => { const h = new Float64Array(n); for (let i = 0; i < n; i++) h[i] = 0.5 - 0.5 * Math.cos(TWO_PI * (i + 0.5) / n); return h; })());
    let uiR = 0, uiI = 0, uiW = 0, uiN = 0, ueR = 0, ueI = 0, ueW = 0, ueN = 0;
    let viR = 0, viI = 0, viW = 0, viN = 0, veR = 0, veI = 0, veW = 0, veN = 0;
    const cu = new Float64Array(n), su = new Float64Array(n), cue = new Float64Array(n), sue = new Float64Array(n);
    const cv = new Float64Array(n), sv = new Float64Array(n), cve = new Float64Array(n), sve = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const pu = TWO_PI * (u0 + (i + 0.5) / S), pue = TWO_PI * (u0 + (i + 1) / S);
      cu[i] = Math.cos(pu); su[i] = Math.sin(pu); cue[i] = Math.cos(pue); sue[i] = Math.sin(pue);
      const pv = TWO_PI * (v0 + (i + 0.5) / S), pve = TWO_PI * (v0 + (i + 1) / S);
      cv[i] = Math.cos(pv); sv[i] = Math.sin(pv); cve[i] = Math.cos(pve); sve[i] = Math.sin(pve);
    }
    let contrast = 0;
    const acc = measureTile._acc && measureTile._acc.length === 16 * T ? measureTile._acc : (measureTile._acc = new Float64Array(16 * T));
    acc.fill(0); // [uiR,uiI,ueR,ueI,viR,viI,veR,veI] per cell index (x2 for T)
    for (let j = 0; j < n; j++) {
      const row = j * n, hj = han[j], cj = ((j / S) | 0) * 8;
      for (let i = 0; i < n; i++) {
        const w = han[i] * hj, ci = ((i / S) | 0) * 8;
        const a = du[row + i] * w, b = dv[row + i] * w;
        const ar = a * cu[i], ai = a * su[i], br = b * cv[j], bi = b * sv[j];
        uiR += ar; uiI += ai; uiW += Math.abs(a); uiN += a * a;
        viR += br; viI += bi; viW += Math.abs(b); viN += b * b;
        acc[ci] += ar; acc[ci + 1] += ai; acc[cj + 4] += br; acc[cj + 5] += bi;
        contrast += du[row + i] * du[row + i];
        if (i < n - 1) {
          const e = Math.abs(buf[row + i + 1] - buf[row + i]) * w;
          const er = e * cue[i], ei = e * sue[i];
          ueR += er; ueI += ei; ueW += e; ueN += e * e;
          acc[ci + 2] += er; acc[ci + 3] += ei;
        }
        if (j < n - 1) {
          const e = Math.abs(buf[row + n + i] - buf[row + i]) * w;
          const er = e * cve[j], ei = e * sve[j];
          veR += er; veI += ei; veW += e; veN += e * e;
          acc[cj + 6] += er; acc[cj + 7] += ei;
        }
      }
    }
    // participation ratio: how many cell columns/rows support the common phase
    const part = (R, I, off) => {
      const m = Math.hypot(R, I) + 1e-12, cr = R / m, ci = I / m;
      let s1 = 0, s2 = 0;
      for (let k = 0; k < T; k++) {
        const c = Math.max(0, acc[k * 8 + off] * cr + acc[k * 8 + off + 1] * ci);
        s1 += c; s2 += c * c;
      }
      return s2 > 0 ? s1 * s1 / s2 : 0;
    };
    const pUi = part(uiR, uiI, 0), pUe = part(ueR, ueI, 2), pVi = part(viR, viI, 4), pVe = part(veR, veI, 6);
    const mk = (R, I, W, Nn, isInt, pr) => {
      const mag = Math.hypot(R, I);
      let ph = Math.atan2(I, R) / TWO_PI;
      if (isInt) ph -= 0.5;
      // penalize support concentrated in few cells (isolated straight edges)
      const f = Math.min(1, pr / (0.45 * T));
      return { ph: wrapHalf(ph), snr: f * mag / Math.sqrt(Nn + 1e-9), coh: mag / (W + 1e-9), mag, pr };
    };
    return {
      ui: mk(uiR, uiI, uiW, uiN, true, pUi), ue: mk(ueR, ueI, ueW, ueN, false, pUe),
      vi: mk(viR, viI, viW, viN, true, pVi), ve: mk(veR, veI, veW, veN, false, pVe),
      contrast: Math.sqrt(contrast / (n * n)),
    };
  }

  // fit inverse homography G (image -> lattice) from separate u / v constraints, return H = G^-1
  // cons: [{x, y, val, axis(0=u,1=v), w}]
  function fitFromConstraints(cons, affine) {
    if (cons.length < 6) return null;
    let mx = 0, my = 0, sw = 0, mu = 0, mv = 0, swu = 0, swv = 0;
    for (const c of cons) { mx += c.w * c.x; my += c.w * c.y; sw += c.w; if (c.axis === 0) { mu += c.w * c.val; swu += c.w; } else { mv += c.w * c.val; swv += c.w; } }
    if (swu <= 0 || swv <= 0) return null;
    mx /= sw; my /= sw; mu /= swu; mv /= swv;
    let sd = 0, sl = 0;
    for (const c of cons) { sd += c.w * Math.hypot(c.x - mx, c.y - my); sl += c.w * Math.abs(c.val - (c.axis === 0 ? mu : mv)); }
    const s = Math.SQRT2 / Math.max(1e-9, sd / sw), t = 1 / Math.max(1e-9, sl / sw);
    const nP = affine ? 6 : 8;
    const N = new Array(nP * nP).fill(0), r = new Array(nP).fill(0), row = new Array(nP);
    for (const c of cons) {
      const x = s * (c.x - mx), y = s * (c.y - my);
      const val = t * (c.val - (c.axis === 0 ? mu : mv));
      row.fill(0);
      if (c.axis === 0) { row[0] = x; row[1] = y; row[2] = 1; } else { row[3] = x; row[4] = y; row[5] = 1; }
      if (!affine) { row[6] = -val * x; row[7] = -val * y; }
      for (let i = 0; i < nP; i++) {
        if (row[i] === 0) continue;
        const wi = c.w * row[i];
        r[i] += wi * val;
        for (let j = 0; j < nP; j++) N[i * nP + j] += wi * row[j];
      }
    }
    // tiny ridge for stability
    for (let i = 0; i < nP; i++) N[i * nP + i] += 1e-9;
    const g = solveLin(N, r, nP);
    if (!g) return null;
    const Gn = [g[0], g[1], g[2], g[3], g[4], g[5], affine ? 0 : g[6], affine ? 0 : g[7], 1];
    // undo normalization: lattice = Tl^-1 * Gn * Ti
    const Ti = [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1];
    const TlInv = [1 / t, 0, mu, 0, 1 / t, mv, 0, 0, 1];
    const G = hMul(TlInv, hMul(Gn, Ti));
    const Hh = hInv(G);
    return Hh.map(v => v / Hh[8]);
  }

  function circMean(angles, weights) {
    let c = 0, s = 0;
    for (let i = 0; i < angles.length; i++) { c += weights[i] * Math.cos(angles[i]); s += weights[i] * Math.sin(angles[i]); }
    return { a: Math.atan2(s, c), r: Math.hypot(c, s) / weights.reduce((p, q) => p + q, 0) };
  }

  // fit polynomial warp coefficients (ridge) so that warp(u_true) - u_true ~ target residual
  function fitPoly(samples, P) {
    // samples: [{u, v, r, axis, w}] ; returns {cu, cv}
    const out = { cu: new Array(7).fill(0), cv: new Array(7).fill(0) };
    for (const ax of [0, 1]) {
      const N = new Array(49).fill(0), rhs = new Array(7).fill(0), b = new Float64Array(7);
      let sw = 0;
      for (const sm of samples) {
        if (sm.axis !== ax) continue;
        polyBasis((sm.u - P.uc) / P.su, (sm.v - P.vc) / P.sv, b);
        for (let i = 0; i < 7; i++) {
          rhs[i] += sm.w * b[i] * sm.r;
          for (let j = 0; j < 7; j++) N[i * 7 + j] += sm.w * b[i] * b[j];
        }
        sw += sm.w;
      }
      if (sw <= 0) continue;
      for (let i = 0; i < 7; i++) N[i * 7 + i] += 0.002 * sw;
      const c = solveLin(N, rhs, 7);
      if (c) { if (ax === 0) out.cu = c; else out.cv = c; }
    }
    return out;
  }

  // gray level for lattice measurement, with sub-cell structure (RGB subpixel stripes) smoothed away
  // separable blur with a box of fractional width b (pixels)
  function fracBoxBlur(src, w, h, b) {
    const R = Math.ceil(b / 2 + 0.5), ker = [];
    let s = 0;
    for (let d = -R; d <= R; d++) { const v = d === 0 ? 1 : Math.max(0, Math.min(1, b / 2 - (Math.abs(d) - 0.5))); ker.push(v); s += v; }
    for (let i = 0; i < ker.length; i++) ker[i] /= s;
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let a = 0;
      for (let d = -R; d <= R; d++) a += ker[d + R] * src[y * w + Math.min(w - 1, Math.max(0, x + d))];
      tmp[y * w + x] = a;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let a = 0;
      for (let d = -R; d <= R; d++) a += ker[d + R] * tmp[Math.min(h - 1, Math.max(0, y + d)) * w + x];
      out[y * w + x] = a;
    }
    return out;
  }
  function latticeLevel(pyr, pitch) {
    const L = grayLevelFor(pyr, pitch, 3.2);
    const pl = pitch / (1 << L.k);
    const b = Math.round(pl / 3 * 4) / 4; // stripe period of RGB subpixels
    if (b < 2.5) return L; // (channel-mean gray already cancels most stripes; only very coarse stripes are smoothed)
    L._blur = L._blur || {};
    if (!L._blur[b]) L._blur[b] = fracBoxBlur(L.gray, L.w, L.h, b);
    return { k: L.k, w: L.w, h: L.h, gray: L._blur[b], rgba: L.rgba };
  }

  function lockLattice(pyr, H0, opt) {
    const T = opt.T || 8, S = opt.S || 4;
    const L = latticeLevel(pyr, opt.pitch);
    const buf = new Float32Array(T * S * T * S);
    const M = { H: H0.slice(), P: null };
    const tiles = new Map();
    const maxR = opt.maxRadius || 30;
    const snrMin = opt.snrMin || 3.0;
    const snrWeak = opt.snrWeak || 2.0;
    const calib = opt.calib ? { u: opt.calib.u, v: opt.calib.v } : { u: null, v: null };
    const r0 = opt.startRadius != null ? opt.startRadius : 1;
    let frontier = new Set();
    for (let b = -r0; b <= r0; b++) for (let a = -r0; a <= r0; a++) frontier.add(a + ',' + b);
    let anchorKey = null;
    const maxIter = opt.maxIter || 40;
    let iter = 0, phase = 'grow';
    let refineH = opt.refineIters != null ? opt.refineIters : 3;
    let refineP = opt.poly === false ? 0 : (opt.polyIters != null ? opt.polyIters : 3);
    let lastStats = null;

    const derive = (t) => {
      const m = t.m;
      for (const ax of ['u', 'v']) {
        const mi = m[ax + 'i'], me = m[ax + 'e'];
        let ph = me.ph, snr = me.snr;
        if (calib[ax] != null) {
          // coherent fusion of both signals (phases aligned by the calibrated offset)
          // maximum-ratio combining of both (unit-noise) signals, phases aligned by the calibrated offset
          const ai = TWO_PI * wrapHalf(mi.ph - calib[ax]), ae = TWO_PI * me.ph;
          const wi = mi.snr, we = me.snr;
          const re = we * we * Math.cos(ae) + wi * wi * Math.cos(ai), im = we * we * Math.sin(ae) + wi * wi * Math.sin(ai);
          ph = Math.atan2(im, re) / TWO_PI;
          snr = Math.hypot(re, im) / Math.sqrt(Math.max(1e-9, we * we + wi * wi));
        } else if (opt.sig && opt.sig[ax] === 'i') { ph = mi.ph; snr = mi.snr; }
        else if (!opt.sig && mi.snr > me.snr) { ph = mi.ph; snr = mi.snr; }
        t[ax] = ph; t['s' + ax] = snr; t['ok' + ax] = snr >= snrMin;
        t['w' + ax] = snr >= snrMin ? 1 : (phase !== 'grow' && snr >= snrWeak ? 1 : 0);
      }
      t.s = Math.min(t.su, t.sv);
    };
    const calibrate = () => {
      for (const ax of ['u', 'v']) {
        const ang = [], wt = [];
        for (const t of tiles.values()) {
          if (!t.m) continue; // tile outside the image
          const mi = t.m[ax + 'i'], me = t.m[ax + 'e'];
          if (mi.snr >= 4 && me.snr >= 4) { ang.push(TWO_PI * (mi.ph - me.ph)); wt.push(Math.min(mi.snr, me.snr)); }
        }
        if (ang.length >= 3) {
          const cm = circMean(ang, wt);
          if (cm.r > 0.6) calib[ax] = cm.a / TWO_PI;
        }
      }
    };

    let sinceFull = 0;
    for (; iter < maxIter; iter++) {
      const full = phase !== 'grow' || sinceFull >= (opt.fullEvery != null ? opt.fullEvery : 5);
      sinceFull = full ? 0 : sinceFull + 1;
      const keys = phase === 'grow'
        ? (full ? new Set([...tiles.keys(), ...frontier]) : frontier)
        : new Set([...tiles.keys()].filter(k => { const t = tiles.get(k); return !t.m || t.oku || t.okv || t.su >= snrWeak * 0.8 || t.sv >= snrWeak * 0.8; }));
      const fresh = new Set();
      for (const k of keys) {
        const [a, b] = k.split(',').map(Number);
        if (Math.abs(a) > maxR || Math.abs(b) > maxR) continue;
        const t = tiles.get(k) || { a, b };
        t.m = measureTile(L, M, a * T, b * T, T, S, buf);
        // absolute observation: image point of the tile centre and the lattice coordinate there (mod 1)
        t.p = mapUV(M, a * T, b * T);
        tiles.set(k, t);
        fresh.add(k);
      }
      frontier = new Set();
      if (!opt.calib) calibrate();
      const Gi = M.P ? null : hInv(M.H);
      for (const t of tiles.values()) {
        if (t.m) derive(t); else { t.oku = t.okv = false; t.su = t.sv = 0; t.wu = t.wv = 0; }
        t.uU = null; t.vU = null;
        // re-express stale observations relative to the current lattice (H-only during growth)
        if (t.m && Gi && !fresh.has(t.a + ',' + t.b)) {
          const q = hApply(Gi, t.p[0], t.p[1]);
          if (t.u0 == null) { t.u0 = t.a * T - t.u; t.v0 = t.b * T - t.v; }
          t.u = wrapHalf(t.u0 - q[0]) ; t.v = wrapHalf(t.v0 - q[1]);
          t.u = -t.u; t.v = -t.v; // phase convention: boundary offset relative to predicted coordinate
          t.cu0 = q[0]; t.cv0 = q[1];
        } else if (t.m) { t.u0 = t.a * T - t.u; t.v0 = t.b * T - t.v; t.cu0 = t.a * T; t.cv0 = t.b * T; }
      }
      if (!anchorKey || !tiles.get(anchorKey) || !(tiles.get(anchorKey).oku && tiles.get(anchorKey).okv)) {
        let bestS = -1; anchorKey = null;
        for (const [k, t] of tiles) {
          if (!(t.oku && t.okv)) continue;
          const d = Math.abs(t.a) + Math.abs(t.b);
          const s = t.s / (1 + 0.3 * d);
          if (s > bestS) { bestS = s; anchorKey = k; }
        }
      }
      if (!anchorKey) {
        // nothing measurable yet around the start: look a bit further before giving up
        const rr = r0 + 1 + iter;
        if (rr <= (opt.limitRadius != null ? Math.max(opt.limitRadius, r0 + 1) : r0 + 3)) {
          for (let b = -rr; b <= rr; b++) for (let a = -rr; a <= rr; a++) { const k = a + ',' + b; if (!tiles.has(k)) frontier.add(k); }
          continue;
        }
        return { ok: false, M, H: M.H, tiles, iter, L, T, calib, nGood: 0, meanSnr: 0, rms: 1 };
      }
      unwrapAxis(tiles, 'u', anchorKey);
      unwrapAxis(tiles, 'v', anchorKey);
      if (phase !== 'grow') {
        // after convergence the lattice is close everywhere: weak tiles can use their wrapped phase directly
        for (const t of tiles.values()) {
          if (t.uU == null && t.wu) t.uU = t.u;
          if (t.vU == null && t.wv) t.vU = t.v;
        }
      }
      // constraints: tile center (uc,vc) in current lattice maps to image p; true lattice coord = (uc - du, vc - dv)
      const cons = [];
      let nU = 0, nV = 0;
      for (const t of tiles.values()) {
        if (!t.m) continue;
        const uc = t.cu0, vc = t.cv0;
        const p = t.p;
        const ut = uc - (t.uU != null ? t.uU : 0), vt = vc - (t.vU != null ? t.vU : 0);
        const wfun = (s) => Math.min(s, 25) * Math.min(1, s / snrMin);
        if (t.uU != null) { cons.push({ x: p[0], y: p[1], ut, vt, axis: 0, w0: wfun(t.su), w: wfun(t.su), t }); nU++; }
        if (t.vU != null) { cons.push({ x: p[0], y: p[1], ut, vt, axis: 1, w0: wfun(t.sv), w: wfun(t.sv), t }); nV++; }
      }
      if (nU >= 3 && nV >= 3) {
        const affine = (nU + nV) < 24 || opt.affineOnly;
        const cRob = phase === 'grow' ? 0.5 : 0.3;
        const usePoly = phase === 'poly';
        let P = usePoly ? (M.P ? { uc: M.P.uc, su: M.P.su, vc: M.P.vc, sv: M.P.sv, cu: M.P.cu.slice(), cv: M.P.cv.slice() } : null) : null;
        if (usePoly && !P) {
          let umin = 1e9, umax = -1e9, vmin = 1e9, vmax = -1e9;
          for (const c of cons) { umin = Math.min(umin, c.ut); umax = Math.max(umax, c.ut); vmin = Math.min(vmin, c.vt); vmax = Math.max(vmax, c.vt); }
          P = { uc: (umin + umax) / 2, su: Math.max(8, (umax - umin) / 2), vc: (vmin + vmax) / 2, sv: Math.max(8, (vmax - vmin) / 2), cu: new Array(7).fill(0), cv: new Array(7).fill(0) };
        }
        let Hn = null;
        // radial distortion: 1-D search of k1 (image-centre model) on the constraints, before the polynomial
        let K = M.K || null;
        if (usePoly && opt.imgW) {
          const Kb = { cx: (opt.imgW - 1) / 2, cy: (opt.imgH - 1) / 2, R: Math.max(opt.imgW, opt.imgH) / 2, k1: 0 };
          const orig = cons.map(c => [c.x, c.y]);
          const costK = (k1) => {
            const Kt = Object.assign({}, Kb, { k1 });
            for (let q = 0; q < cons.length; q++) { const p = undistortPt(Kt, orig[q][0], orig[q][1]); cons[q].x = p[0]; cons[q].y = p[1]; cons[q].val = cons[q].axis === 0 ? cons[q].ut : cons[q].vt; }
            const Hp = fitFromConstraints(cons, false);
            if (!Hp) return 1e9;
            const G = hInv(Hp);
            let s = 0, sw = 0;
            for (const c of cons) { const q = hApply(G, c.x, c.y); const r = (c.axis === 0 ? q[0] : q[1]) - c.val; s += c.w0 * Math.min(r * r, 0.25); sw += c.w0; }
            return s / Math.max(1e-9, sw);
          };
          let a = -0.15, b = 0.15;
          const gr = 0.618034;
          let x1 = b - gr * (b - a), x2 = a + gr * (b - a), f1 = costK(x1), f2 = costK(x2);
          for (let it = 0; it < 18; it++) {
            if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = b - gr * (b - a); f1 = costK(x1); }
            else { a = x1; x1 = x2; f1 = f2; x2 = a + gr * (b - a); f2 = costK(x2); }
          }
          const k1 = (a + b) / 2, f0 = costK(0), fk = costK(k1);
          K = fk < f0 * 0.97 ? Object.assign({}, Kb, { k1 }) : null;
          for (let q = 0; q < cons.length; q++) { const p = K ? undistortPt(K, orig[q][0], orig[q][1]) : orig[q]; cons[q].x = p[0]; cons[q].y = p[1]; }
        }
        for (let pass = 0; pass < (usePoly ? 5 : 3); pass++) {
          // H fit with current P: target value = warped true coordinate
          for (const c of cons) {
            const wq = P || M.D ? warpUV({ P, D: M.D }, c.ut, c.vt) : [c.ut, c.vt];
            c.val = c.axis === 0 ? wq[0] : wq[1];
          }
          const Hp = fitFromConstraints(cons, affine);
          if (!Hp) break;
          Hn = Hp;
          const G = hInv(Hn);
          // residuals in pre-warp lattice coordinates
          const samples = [];
          let rs = 0, rn = 0;
          for (const c of cons) {
            const q = hApply(G, c.x, c.y);
            const res = (c.axis === 0 ? q[0] : q[1]) - c.val;
            c.res = res;
            c.w = c.w0 * tukey(res, cRob);
            rs += c.w0 * res * res; rn += c.w0;
            if (P) {
              const dd = M.D ? fieldAt(M.D, c.ut, c.vt, _fd) : null;
              samples.push({ u: c.ut, v: c.vt, axis: c.axis, w: c.w, r: (c.axis === 0 ? q[0] - c.ut : q[1] - c.vt) - (dd ? dd[c.axis] : 0) });
            }
          }
          lastStats = { rms: Math.sqrt(rs / Math.max(1e-9, rn)), nU, nV };
          if (P) { const pc = fitPoly(samples, P); P.cu = pc.cu; P.cv = pc.cv; }
        }
        if (Hn) { M.H = Hn; M.P = P; if (usePoly) M.K = K; }
        if (Hn && usePoly && opt.field !== false && !affine) {
          // residuals against the final H, K, P and D of this round, then a smooth local correction on top
          const G = hInv(Hn);
          for (const c of cons) {
            const wq = warpUV({ P, D: M.D }, c.ut, c.vt), q = hApply(G, c.x, c.y);
            c.res = c.axis === 0 ? q[0] - wq[0] : q[1] - wq[1];
          }
          M.D = fitField(cons, M.D || newField(cons));
        }
        for (const c of cons) { if (c.axis === 0) c.t.resU = c.res; else c.t.resV = c.res; }
      }
      if (phase === 'grow') {
        let added = 0;
        for (const t of tiles.values()) {
          if (!((t.oku && t.okv) || ((t.oku || t.okv) && Math.max(t.su, t.sv) >= 2 * snrMin))) continue;
          for (const [a, b] of [[t.a + 1, t.b], [t.a - 1, t.b], [t.a, t.b + 1], [t.a, t.b - 1]]) {
            const k = a + ',' + b;
            if (tiles.has(k) || Math.abs(a) > maxR || Math.abs(b) > maxR) continue;
            if (opt.limitRadius != null && Math.max(Math.abs(a), Math.abs(b)) > opt.limitRadius) continue;
            frontier.add(k); added++;
          }
        }
        if (added === 0) {
          phase = 'refine';
          if (opt.extendRefine !== false) {
            let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
            for (const t of tiles.values()) if (t.oku && t.okv) { a0 = Math.min(a0, t.a); a1 = Math.max(a1, t.a); b0 = Math.min(b0, t.b); b1 = Math.max(b1, t.b); }
            const mA = Math.max(0, Math.ceil((176 / T - (a1 - a0 + 1)) / 2)) + 1, mB = Math.max(0, Math.ceil((160 / T - (b1 - b0 + 1)) / 2)) + 1;
            for (let b = b0 - mB; b <= b1 + mB; b++) for (let a = a0 - mA; a <= a1 + mA; a++) {
              const k = a + ',' + b;
              if (!tiles.has(k)) { tiles.set(k, { a, b, extra: true }); }
            }
          }
        }
      } else if (phase === 'refine') {
        if (--refineH <= 0) phase = refineP > 0 ? 'poly' : 'done';
      } else if (phase === 'poly') {
        if (--refineP <= 0) phase = 'done';
      }
      if (phase === 'done') break;
    }
    let nGood = 0, sumSnr = 0;
    for (const t of tiles.values()) if (t.uU != null && t.vU != null) { nGood++; sumSnr += t.s; }
    return { ok: nGood >= 4, M, H: M.H, tiles, iter, L, T, calib, nGood, meanSnr: nGood ? sumSnr / nGood : 0, rms: lastStats ? lastStats.rms : 1, stats: lastStats };
  }

  function tukey(r, c) { const x = r / c; return Math.abs(x) >= 1 ? 0.02 : (1 - x * x) * (1 - x * x); }

  // quality-guided unwrapping of one axis; writes t[ax + 'U']
  function unwrapAxis(tiles, ax, startKey) {
    const okK = 'ok' + ax, sK = 's' + ax, uK = ax + 'U';
    const start = tiles.get(startKey);
    if (!start || !start[okK]) return;
    const done = new Set([startKey]);
    start[uK] = start[ax];
    const nb = (t) => [[t.a + 1, t.b], [t.a - 1, t.b], [t.a, t.b + 1], [t.a, t.b - 1]];
    const cand = new Map();
    const addN = (t) => { for (const [a, b] of nb(t)) { const k = a + ',' + b; if (done.has(k)) continue; const q = tiles.get(k); if (q && q[okK]) cand.set(k, q); } };
    addN(start);
    while (cand.size) {
      let bk = null, bs = -1;
      for (const [k, q] of cand) if (q[sK] > bs) { bs = q[sK]; bk = k; }
      const q = cand.get(bk); cand.delete(bk);
      let acc = 0, cnt = 0;
      for (const [a, b] of nb(q)) { const k = a + ',' + b; if (done.has(k)) { acc += tiles.get(k)[uK]; cnt++; } }
      const ref = acc / cnt;
      q[uK] = q[ax] + Math.round(ref - q[ax]);
      done.add(bk);
      addN(q);
    }
  }

  function fitAffine(src, dst, wts) {
    // x = a u + b v + c ; y = d u + e v + f
    const N = new Array(9).fill(0), rx = [0, 0, 0], ry = [0, 0, 0];
    for (let k = 0; k < src.length; k++) {
      const w = wts ? wts[k] : 1, r = [src[k][0], src[k][1], 1];
      for (let i = 0; i < 3; i++) {
        rx[i] += w * r[i] * dst[k][0]; ry[i] += w * r[i] * dst[k][1];
        for (let j = 0; j < 3; j++) N[i * 3 + j] += w * r[i] * r[j];
      }
    }
    const a = solveLin(N, rx, 3), d = solveLin(N, ry, 3);
    if (!a || !d) return null;
    return [a[0], a[1], a[2], d[0], d[1], d[2], 0, 0, 1];
  }

