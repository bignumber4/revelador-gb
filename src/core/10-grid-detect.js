  // ---------------------------------------------------------------- lattice detection pipeline
  function detectLattice(pyr, opt) {
    opt = opt || {};
    const W = pyr[0].w, Hh = pyr[0].h, mn = Math.min(W, Hh);
    const pmax = mn / 130, pmin = Math.max(2.0, mn / 900);
    const seeds = findSeeds(pyr, opt.maxSeeds || 6);
    const tried = [];
    let best = null;
    // a candidate locked on a small patch around the seed and scored: tiles locked, edge contrast, how uniform the cells
    // are, and whether pixel boundaries lie on lattice lines (rejects diagonal/checkerboard lattices)
    const evaluate = (c0, s) => {
      // spectral pitch estimates can be a few % off (perspective, blur): retry slightly rescaled lattices
      let c = c0, r = null;
      for (const sc of [1, 0.95, 1.05, 0.9, 1.1]) {
        const cc = sc === 1 ? c0 : { bu: [c0.bu[0] / sc, c0.bu[1] / sc], bv: [c0.bv[0] / sc, c0.bv[1] / sc], pitch: c0.pitch * sc, snr: c0.snr };
        const rr = lockLattice(pyr, hFromBasis(cc.bu, cc.bv, s.x, s.y), { pitch: cc.pitch, T: 8, S: 4, startRadius: 1, limitRadius: 2, maxIter: 8, poly: false, refineIters: 1, extendRefine: false });
        if (!r || (rr.nGood || 0) > (r.nGood || 0)) { r = rr; c = cc; }
        if ((rr.nGood || 0) >= 6) break;
      }
      let score = 0, R2 = 0, eSup = 0;
      if (r.ok) {
        // center of the locked patch
        let sa = 0, sb = 0, sn = 0;
        for (const t of r.tiles.values()) if (t.uU != null && t.vU != null) { sa += t.a; sb += t.b; sn++; }
        R2 = cellUniformity(pyr, r.M, Math.round(sa / sn) * 8, Math.round(sb / sn) * 8, 32, c.pitch, 0.15, 0.85);
        let eu = 0, ev = 0, en = 0;
        for (const t of r.tiles.values()) if (t.uU != null && t.vU != null && t.m) { eu += t.m.ue.snr; ev += t.m.ve.snr; en++; }
        eSup = en ? Math.max(eu, ev) / en : 0;
        score = r.nGood * Math.min(r.meanSnr, 20) * Math.max(0, R2) * Math.max(0, R2) * Math.min(1, eSup / 4);
      }
      return { c, r, score, R2, eSup };
    };
    for (const s of seeds) {
      const pk = (spectralPeaks(pyr, s.x, s.y, pmax) || []).filter(p => { const q = 1 / Math.hypot(p.fx, p.fy); return q >= pmin * 0.45 && q <= pmax * 2.2; });
      const cands = latticeCandidates(pk).filter(c => c.pitch >= pmin && c.pitch <= pmax);
      for (const c0 of cands) {
        const { c, r, score, R2, eSup } = evaluate(c0, s);
        tried.push({ seed: s, pitch: c.pitch, score, nGood: r.nGood || 0, snr: r.meanSnr || 0, R2, eSup, bu: c.bu, bv: c.bv, _c: c, _r: r });
        // prefer the coarser lattice when it is a parallel super-lattice (x2) with similar evidence (sub-harmonic case)
        const parallel = best ? Math.abs(Math.abs((c.bu[0] * best.c.bu[0] + c.bu[1] * best.c.bu[1]) / (Math.hypot(c.bu[0], c.bu[1]) * Math.hypot(best.c.bu[0], best.c.bu[1]))) - 1) < 0.02 : false;
        const ratio = best ? c.pitch / best.c.pitch : 0;
        if (score > 0 && (!best || score > best.score * 1.15 || (parallel && ratio > 1.8 && ratio < 2.2 && score > best.score * 0.6))) best = { s, c, r, score };
      }
      if (best && best.score > 25 * 15 * 0.5) break; // confident enough
    }
    if (!best) return { ok: false, reason: 'no-lattice', tried };
    // a lattice twice too fine (locked on the RGB stripes or the gaps inside each pixel): double it where pairs of cells
    // are the two halves of one pixel. Game Boy pixels are square, so a square lattice doubles on both axes even when only
    // one axis shows it; the phase of an axis that does not show it is tried both ways.
    let harm = null;
    if (TUNE.harm) {
      const r = best.r, T8 = r.T || 8, n = 32;
      let sa = 0, sb = 0, sn = 0;
      for (const t of r.tiles.values()) if (t.uU != null && t.vU != null) { sa += t.a; sb += t.b; sn++; }
      if (sn) {
        const uc = Math.round(sa / sn * T8) - n / 2, vc = Math.round(sb / sn * T8) - n / 2;
        const pp = pairParity(pyr, r.M, best.c.pitch, uc, vc, n);
        const dbl = pp.map((p) => p.hi >= TUNE.harmRatio * p.lo && p.lo <= TUNE.harmMax);
        harm = { pp, dbl, from: best.c.pitch };
        if (dbl[0] || dbl[1]) {
          const fu = Math.hypot(best.c.bu[0], best.c.bu[1]), fv = Math.hypot(best.c.bv[0], best.c.bv[1]);
          const square = Math.abs(Math.log(fu / fv)) < 0.25;
          const du = dbl[0] || square, dv = dbl[1] || square;
          const c2 = { bu: du ? [best.c.bu[0] / 2, best.c.bu[1] / 2] : best.c.bu, bv: dv ? [best.c.bv[0] / 2, best.c.bv[1] / 2] : best.c.bv, pitch: best.c.pitch * (du && dv ? 2 : Math.SQRT2), snr: best.c.snr };
          let alt = null;
          for (const pu of (du && !dbl[0] ? [0, 1] : [dbl[0] ? pp[0].par : 0])) for (const pv of (dv && !dbl[1] ? [0, 1] : [dbl[1] ? pp[1].par : 0])) {
            const ou = uc + n / 2 + (du ? pu : 0), ov = vc + n / 2 + (dv ? pv : 0);
            const H2 = hMul(r.H, [du ? 2 : 1, 0, ou, 0, dv ? 2 : 1, ov, 0, 0, 1]);
            const rr = lockLattice(pyr, H2, { pitch: c2.pitch, T: 8, S: 4, startRadius: 1, limitRadius: 2, maxIter: 8, poly: false, refineIters: 1, extendRefine: false });
            if (!rr.ok) continue;
            let qa = 0, qb = 0, qn = 0;
            for (const t of rr.tiles.values()) if (t.uU != null && t.vU != null) { qa += t.a; qb += t.b; qn++; }
            const R2 = cellUniformity(pyr, rr.M, Math.round(qa / qn) * 8, Math.round(qb / qn) * 8, 32, c2.pitch, 0.15, 0.85);
            const sc = rr.nGood * Math.min(rr.meanSnr, 20) * Math.max(0, R2) * Math.max(0, R2);
            if (!alt || sc > alt.score) alt = { s: best.s, c: c2, r: rr, score: sc };
          }
          if (alt && alt.r.nGood >= 6) { harm.doubled = { from: best.c.pitch, to: c2.pitch, du, dv }; best = alt; }
        }
      }
    }
    // A screen whose own pixels are finer than the Game Boy's (an IPS panel drawing each Game Boy pixel as k x k of its own)
    // shows two grids: the panel's, fine and sharp all over, and the Game Boy's, seen only where the picture changes. The
    // panel's is the better reference for the shape of the screen (locked on the Game Boy's own pitch, the panel's lines
    // get in the way: 0.3 pixels of error against 0.03), and the Game Boy lattice is every k-th line of it. When a coarser
    // lattice won, the finer candidates are tested on their own patches (where the picture has detail the test is clear, on
    // flat areas it is not); if one shows k x k blocks and k of its cells make one of the winner's, the strongest candidate
    // on that fine grid is locked instead. The block test after the final lock then hands on the Game Boy lattice.
    if (TUNE.sub && !(harm && harm.doubled)) {
      const fine = tried.filter((t) => t._r && t._r.ok && t.R2 >= 0.85 && t.nGood >= 8 && t.pitch < best.c.pitch / 1.7).sort((x, y) => y.score - x.score);
      for (const t of fine.slice(0, 6)) {
        let sa = 0, sb = 0, sn = 0;
        for (const q of t._r.tiles.values()) if (q.uU != null && q.vU != null) { sa += q.a; sb += q.b; sn++; }
        if (!sn) continue;
        const n = 36, T8 = t._r.T || 8;
        const bt = blockTest(pyr, t._r.M, t.pitch, Math.round(sa / sn * T8) - n / 2, Math.round(sb / sn * T8) - n / 2, n);
        // only k >= 3 with a clear phase: halves (k = 2) are also what the RGB stripes of a GBC or the cell lines of an IPS
        // look like on a patch, and those are handled by the doubling test above
        if (!bt || bt.k < 3 || bt.f - bt.med < TUNE.subSelPool || Math.abs(best.c.pitch / (bt.k * t.pitch) - 1) > 0.1) continue;
        const top = fine.find((x) => Math.abs(x.pitch / t.pitch - 1) < 0.05);
        best = { s: top.seed, c: top._c, r: top._r, score: top.score };
        break;
      }
    }
    const fullLock = (b) => lockLattice(pyr, b.r.H, Object.assign({ pitch: b.c.pitch, T: 8, S: 4, startRadius: 2, maxIter: 70, snrMin: 3, poly: opt.poly !== false, calib: null, imgW: W, imgH: Hh }, opt.lockOpt || {}));
    // extent of a locked lattice and its step along u and along v at the centre of it
    const shape = (g) => {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const t of g.tiles.values()) if (t.oku && t.okv && t.uU != null && t.vU != null) { a0 = Math.min(a0, t.a); a1 = Math.max(a1, t.a); b0 = Math.min(b0, t.b); b1 = Math.max(b1, t.b); }
      const T = g.T, ext = { u0: a0 * T - T / 2, u1: a1 * T + T / 2, v0: b0 * T - T / 2, v1: b1 * T + T / 2 };
      const cu = (ext.u0 + ext.u1) / 2, cv = (ext.v0 + ext.v1) / 2, pc = mapUV(g.M, cu, cv), pu = mapUV(g.M, cu + 1, cv), pv = mapUV(g.M, cu, cv + 1);
      return { ext, su: Math.hypot(pu[0] - pc[0], pu[1] - pc[1]), sv: Math.hypot(pv[0] - pc[0], pv[1] - pc[1]) };
    };
    let g = fullLock(best), sh = g.ok ? shape(g) : null;
    // Game Boy pixels are square, and a photo taken roughly head-on keeps them nearly so: at the centre of the screen
    // the two steps of the lattice differ by 0-4 % in every photo of the bench that comes out right. A lattice clearly
    // longer along one axis (or one that does not grow over the screen) can have that axis on something else: the
    // horizontal lines of the front light of a GBA SP, 0.8 pixels apart and much stronger than the rows of pixels, or,
    // on an IPS that only shows vertical lines between pixels, a step guessed along the axis without lines. Then each
    // axis of the starting lattice in turn takes the other's step, and the square one that locks best is locked over
    // the screen; it is kept if it did not grow before, or if it comes out square where the first one did not (in a
    // photo taken at a slant, both settle on the same slanted lattice and the first one stays).
    let square = null;
    if (TUNE.square && (!g.ok || Math.abs(Math.log(sh.su / sh.sv)) > TUNE.square)) {
      const fu = Math.hypot(best.c.bu[0], best.c.bu[1]), fv = Math.hypot(best.c.bv[0], best.c.bv[1]);
      // which axis had the shorter step: the locked lattice's if it grew, else the starting one's
      const vShorter = sh ? sh.sv < sh.su : fv > fu;
      square = { from: sh ? [sh.su, sh.sv] : [1 / fu, 1 / fv] };
      let alt = null;
      for (const [ku, kv] of [[1, fu / fv], [fv / fu, 1]]) {
        if (Math.abs(Math.log(ku * kv)) < 1e-9) continue;
        const bu = [best.c.bu[0] * ku, best.c.bu[1] * ku], bv = [best.c.bv[0] * kv, best.c.bv[1] * kv];
        const e = evaluate({ bu, bv, pitch: 1 / Math.hypot(bu[0], bu[1]), snr: best.c.snr }, best.s);
        // lines finer than the pixels: the axis that changed was the one with the shorter step
        if (e.r.ok && e.r.nGood >= 6 && e.score > 0 && (!alt || e.score > alt.score)) alt = { s: best.s, c: e.c, r: e.r, score: e.score, lines: ku === 1 ? vShorter : !vShorter };
      }
      const alts = alt ? [alt] : [];
      // Locking can also move one axis off the starting step onto the pixels while the other stays on the front light's
      // lines, and then neither starting step is the pixels' own (and around the starting point the right one may lock
      // on a few tiles only). So, when the first lattice grew with its shorter step about 0.8 of the longer one (the
      // lines' spacing, give or take the slant: TUNE.squareLines), its shorter axis also takes the longer one's step
      // there, at its centre, and the square lattice that grows over most of the screen is kept.
      const ratio = sh ? Math.min(sh.su, sh.sv) / Math.max(sh.su, sh.sv) : 0;
      if (TUNE.squareLines && sh && ratio >= TUNE.squareLines[0] && ratio <= TUNE.squareLines[1]) {
        const cu = (sh.ext.u0 + sh.ext.u1) / 2, cv = (sh.ext.v0 + sh.ext.v1) / 2, pc = mapUV(g.M, cu, cv), pu = mapUV(g.M, cu + 1, cv), pv = mapUV(g.M, cu, cv + 1);
        const vTakes = sh.sv < sh.su, ka = vTakes ? 1 : sh.sv / sh.su, kb = vTakes ? sh.su / sh.sv : 1;
        const A = [(pu[0] - pc[0]) * ka, (pu[1] - pc[1]) * ka], B = [(pv[0] - pc[0]) * kb, (pv[1] - pc[1]) * kb], det = A[0] * B[1] - A[1] * B[0];
        if (Math.abs(det) > 1e-9) alts.push({ s: { x: pc[0], y: pc[1] }, c: { bu: [B[1] / det, -B[0] / det], bv: [-A[1] / det, A[0] / det], pitch: Math.hypot(A[0], A[1]), snr: best.c.snr },
          r: { H: [A[0], B[0], pc[0], A[1], B[1], pc[1], 0, 0, 1] }, score: 0, lines: vTakes ? vShorter : !vShorter });
      }
      // (both square on about the same step: the same lattice, and the first one stays)
      let pick = null;
      for (const al of alts) {
        const g2 = fullLock(al), sh2 = g2.ok ? shape(g2) : null;
        if (!g2.ok || (g.ok && Math.abs(Math.log(sh2.su / sh2.sv)) > TUNE.square)) continue;
        if (pick && Math.abs(Math.log(sh2.su / pick.sh2.su)) < 0.02) continue;
        if (!pick || g2.nGood > pick.g2.nGood) pick = { al, g2, sh2 };
      }
      if (pick) {
        best = pick.al; g = pick.g2; sh = pick.sh2;
        square.to = [sh.su, sh.sv]; square.lines = pick.al.lines;
      }
    }
    if (!g.ok) return { ok: false, reason: 'grow-failed', tried };
    // pitch in full-res pixels (local, at lattice center)
    const T = g.T, ext = sh.ext;
    const pc = mapUV(g.M, (ext.u0 + ext.u1) / 2, (ext.v0 + ext.v1) / 2), px = mapUV(g.M, (ext.u0 + ext.u1) / 2 + 1, (ext.v0 + ext.v1) / 2);
    const pitch = Math.hypot(px[0] - pc[0], px[1] - pc[1]);
    if (TUNE.sub && !(harm && harm.doubled)) {
      // the block test on the whole fitted grid, at the centre of the screen (also when the fine grid won by itself): its
      // phase gives where the Game Boy pixels start; then everything is handed on in Game Boy pixels (lattice, extent,
      // pitch, fitted tiles)
      // at the centre first; where the picture is flat there (a white area says nothing), at eight patches around it, and
      // then only for k = 3 or 4 (2 x 2 blocks also turn up in drawings made of thick lines) and only if a screen of
      // Game Boy pixels k times the lattice's step fits in the photo (the lines of a GBA SP's front light beat with the
      // rows every 4 rows, which also looks like 4 x 4 blocks)
      const n = 48, cu = Math.round((ext.u0 + ext.u1) / 2), cv = Math.round((ext.v0 + ext.v1) / 2), wu = ext.u1 - ext.u0, wv = ext.v1 - ext.v0;
      const fits = (k) => 144 * k * pitch <= 1.05 * Math.min(W, Hh) && 160 * k * pitch <= 1.05 * Math.max(W, Hh);
      let bt = null, u0 = cu - n / 2, v0 = cv - n / 2;
      for (const [fx, fy] of [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25], [-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
        if ((fx || fy) && !fits(3)) break;
        const pu = Math.round(cu + fx * wu) - n / 2, pv = Math.round(cv + fy * wv) - n / 2;
        const b = blockTest(pyr, g.M, pitch, pu, pv, n);
        if (b && (fx === 0 && fy === 0 || (b.k >= 3 && fits(b.k)))) { bt = b; u0 = pu; v0 = pv; break; }
      }
      if (bt) {
        const k = bt.k, ou = u0 + bt.pu, ov = v0 + bt.pv;
        const tiles = new Map();
        for (const t of g.tiles.values()) {
          if (!(t.oku && t.okv && t.uU != null && t.vU != null)) continue;
          const a = Math.round((t.a * T - ou) / k / 8), b = Math.round((t.b * T - ov) / k / 8), key = a + ',' + b;
          if (!tiles.has(key)) tiles.set(key, { a, b, oku: true, okv: true, uU: 0, vU: 0 });
        }
        const lock = Object.assign({}, g, { T: 8, tiles, nGood: tiles.size, rms: g.rms / k });
        const extK = { u0: (ext.u0 - ou) / k, u1: (ext.u1 - ou) / k, v0: (ext.v0 - ov) / k, v1: (ext.v1 - ov) / k };
        return { ok: true, M: Object.assign({}, g.M, { S: { k, ou, ov } }), lock, ext: extK, pitch: pitch * k, seedPitch: best.c.pitch, tried, harm, square, sub: { k, f: bt.f, med: bt.med } };
      }
    }
    return { ok: true, M: g.M, lock: g, ext, pitch, seedPitch: best.c.pitch, tried, harm, square };
  }

