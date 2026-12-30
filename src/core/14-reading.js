  // ---------------------------------------------------------------- top-level API
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  function classifyScreen(state) {
    const { pyr, M, pitch, hasPhoto } = state;
    // wider window (whole RGB-stripe periods) when pixels are large enough to avoid blur from neighbours
    const win = state.sampleWin || (pitch >= 8 ? [0.2, 0.8, 5] : [0.28, 0.72, 4]);
    // album picture under very uneven light: the frame also says whether the cells are read off their centres (once)
    if (hasPhoto && state.album && TUNE.frameLight && TUNE.framePhase && !state.framePhase) state.framePhase = framePhase(state, win);
    const S = state.S;
    // IPS with the panel's own pixels: where the panel's grid slipped, the cells are read again on their own Game Boy
    // pixels (panelPhaseField), worked out once for this placement of the window
    const key = JSON.stringify(S);
    if (TUNE.panelPhase.on && M.S && (!state.panelPhase || state.panelPhase.key !== key)) state.panelPhase = Object.assign(panelPhaseField(state) || { used: false }, { key });
    const pf = state.panelPhase && state.panelPhase.used ? state.panelPhase : null;
    const sample = (hs) => {
      const opt = { pitch, minPitch: 5, K: win[2] || 4, lo: win[0], hi: win[1], hs };
      const s0 = sampleScreen(pyr, M, S, 0, 0, 160, 144, opt);
      // (original Game Boy: the red as the bare rim says it has to be, see 20-bare-rim.js)
      if (state.rim) { const { gain } = rimLight(state); for (let i = 0; i < s0.rgb.length; i += 3) s0.rgb[i] *= gain; }
      if (!pf) return s0;
      const s1 = sampleScreen(pyr, M, S, 0, 0, 160, 144, Object.assign({}, opt, { field: pf }));
      const m = purerParts(s0.rgb, s1.rgb, TUNE.panelPhase.regions, TUNE.panelPhase.margin);
      pf.keep = m.keep;
      return Object.assign({}, s0, { rgb: m.rgb });
    };
    // Across the screen the window can also span the whole pixel: on LCDs with RGB stripes (GBC, backlit mods) a pixel lights
    // only some of its three stripes, and a narrow window sees more or less of them depending on where it falls (the photo's
    // slant moves it along the screen). A window as wide as the pixel sees all three wherever it falls, but takes in more
    // blur from the neighbours. Both are classified: the narrow one is kept while it agrees with the wide one, and the wide
    // one when they disagree, since then the narrow one is reading the stripes.
    const wide = TUNE.hWin && !state.sampleWin && pitch >= TUNE.hWinPitch;
    const wins = wide ? [null, TUNE.hWin] : [null];
    const runs = [];
    for (const hs of wins) {
      const scr = sample(hs), labels = new Uint8Array(160 * 144), conf = new Float32Array(160 * 144);
      let palette, photo = null;
      if (hasPhoto) {
        // Album frame recognised at this placement and the light over it very uneven (a reflective screen lit from one
        // side, as on a Game Boy Color without its own light): the light is measured on the frame, on the cells whose
        // shade the sketch gives, and the colours of the whole window are divided by it before reading. The reading
        // starts from the shades' colours seen on the frame: on its own, the picture's model takes light falling off as
        // darker shades.
        const fl = state.album && TUNE.frameLight ? frameLight(scr.rgb, state.inverted) : null;
        const lit = !!(fl && fl.used);
        const src = lit ? fl.rgb : scr.rgb;
        state.frameLight = fl ? { spread: fl.spread, used: lit } : null;
        const prgb = new Float32Array(128 * 112 * 3);
        for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) for (let c = 0; c < 3; c++) prgb[(j * 128 + i) * 3 + c] = src[((j + 16) * 160 + i + 16) * 3 + c];
        const pc = classifyGMM(prgb, 128, 112, lit ? { grid: 4, smooth: 1, iters: 12, init: fl.init } : { grid: 4, smooth: 1, iters: 12 });
        // light even enough: frame and picture read together (frameRead), starting from this reading
        const fr = fl && TUNE.frameRead.on && !(fl.spread > TUNE.frameLight) ? frameRead(scr.rgb, state.inverted, pc.labels) : null;
        if (fr) { pc.labels = fr.labels; pc.conf = fr.conf; }
        if (state.frameLight) state.frameLight.read = !!fr;
        palette = pc.centers;
        // frame: whole-window model seeded with the photo palette (handles uneven light over the frame)
        const fw = classifyGMM(src, 160, 144, { grid: 5, smooth: 1, iters: 8, init: pc.centers });
        // map full-window clusters to photo levels through the photo region (majority vote)
        const vote = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) vote[fw.labels[(j + 16) * 160 + i + 16]][pc.labels[j * 128 + i]]++;
        const map = vote.map((v, k) => { let b = k, bv = -1; v.forEach((c, q) => { if (c > bv) { bv = c; b = q; } }); return bv > 0 ? b : k; });
        for (let k = 0; k < 160 * 144; k++) { labels[k] = map[fw.labels[k]]; conf[k] = fw.conf[k]; }
        for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) { labels[(j + 16) * 160 + i + 16] = pc.labels[j * 128 + i]; conf[(j + 16) * 160 + i + 16] = pc.conf[j * 128 + i]; }
        photo = { labels: pc.labels, conf: pc.conf };
      } else {
        let full = classifyGMM(scr.rgb, 160, 144, { grid: 5, smooth: 1, iters: 12 });
        // strongly uneven light (reflective screens): try again starting from the light envelope, keep what fits better
        const env = lightEnvelope(scr.rgb, 160, 144);
        let envTry = null;
        if (env && env.range > TUNE.envRange) {
          let alt;
          if (TUNE.envPre) {
            // colours divided by the envelope; the classifier's own field only follows what is left. Its likelihood is
            // brought back to the original colours (each cell's density scales by 1 / gain^3) so the two can be compared.
            const rn = new Float32Array(scr.rgb.length);
            let lj = 0;
            for (let i = 0; i < 160 * 144; i++) { for (let ch = 0; ch < 3; ch++) rn[i * 3 + ch] = scr.rgb[i * 3 + ch] / env.gain[i]; lj += 3 * Math.log(env.gain[i]); }
            alt = classifyGMM(rn, 160, 144, { grid: TUNE.envGrid, smooth: TUNE.envFieldSmooth, iters: 12 });
            alt.ll -= lj;
          } else alt = classifyGMM(scr.rgb, 160, 144, { grid: TUNE.envGrid, smooth: TUNE.envFieldSmooth, iters: 12, gainInit: env.gain });
          envTry = { range: env.range, llA: full.ll, llB: alt.ll };
          if (alt.ll > full.ll + TUNE.envGain * 160 * 144) full = alt;
        }
        labels.set(full.labels); conf.set(full.conf); palette = full.centers;
        state.envTry = envTry;
      }
      runs.push({ scr, labels, conf, palette, photo, hs, envTry: hasPhoto ? null : state.envTry, frameLight: hasPhoto ? state.frameLight : null });
    }
    let best = runs[0];
    if (runs.length > 1) {
      // agreement over the part that is read: the picture when there is one, else the whole screen
      let same = 0, n = 0;
      for (let j = 0; j < 144; j++) for (let i = 0; i < 160; i++) {
        if (hasPhoto && (i < 16 || i >= 144 || j < 16 || j >= 128)) continue;
        n++; if (runs[0].labels[j * 160 + i] === runs[1].labels[j * 160 + i]) same++;
      }
      const agree = same / Math.max(1, n);
      if (agree < TUNE.hWinAgree) best = runs[1];
      state.hWin = { chosen: best.hs ? 'wide' : 'narrow', agree };
    } else state.hWin = null;
    state.envTry = best.envTry;
    state.frameLight = best.frameLight;
    const { scr, labels, conf, photo } = best;
    let palette = best.palette;
    // the same cells read together with their light (17-tone-steps.js), starting from this reading among others
    const again = TUNE.steps.on ? readAgain(state, labels, wide ? runs[1].scr.rgb : sample(TUNE.hWin).rgb) : null;
    if (again) {
      labels.set(again.labels); conf.set(again.conf); palette = again.centers;
      if (photo) for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) { const k = (j + 16) * 160 + i + 16; photo.labels[j * 128 + i] = labels[k]; photo.conf[j * 128 + i] = conf[k]; }
    }
    if (state.inverted) for (let i = 0; i < labels.length; i++) labels[i] = 3 - labels[i];
    if (photo && state.inverted) for (let i = 0; i < photo.labels.length; i++) photo.labels[i] = 3 - photo.labels[i];
    // album frame recognised at this exact placement: write the cells of its sketch
    state.frameSnap = state.album ? snapAlbumFrame(labels, conf) : null;
    // games and menus: spoilt copies of a repeated background tile
    state.tiles = !hasPhoto && TUNE.tiles ? tileConsensus(labels) : null;
    const photoLabels = new Uint8Array(128 * 112);
    for (let j = 0; j < 112; j++) for (let i = 0; i < 128; i++) photoLabels[j * 128 + i] = labels[(j + 16) * 160 + i + 16];
    // (the new reading is sure of more cells: its doubtful ones count more, so that the notices mean the same)
    let low = 0, tot = 0;
    for (let j = 0; j < 144; j++) for (let i = 0; i < 160; i++) {
      if (hasPhoto && (i < 16 || i >= 144 || j < 16 || j >= 128)) continue;
      tot++; if (conf[j * 160 + i] < 0.5) low++;
    }
    return { labels, photoLabels, conf, palette: state.inverted ? palette.slice().reverse() : palette, rgb: scr.rgb, lowConfidence: (again ? TUNE.steps.doubts : 1) * low / Math.max(1, tot), tones: again ? { better: again.better, apart: again.apart, noise: again.noise, tried: again.tried } : null };
  }

  // The reading of readTones when it is clearly better than the one there is, or null. With the album frame in its place,
  // the shades of its sketch are known (all but the band of the strip where the marker moves)
  function readAgain(state, labels, rgb) {
    const n = 160 * 144;
    // (original Game Boy: the glare must not be taken for a shade, see 20-bare-rim.js)
    const free = state.rim ? glareFree(state, rgb) : null;
    let known = null;
    if (state.album) {
      const T = albumTemplate();
      known = new Uint8Array(n).fill(255);
      for (let i = 0; i < n; i++) if (T.level[i] >= 0 && !(i >= 134 * 160 && i < 140 * 160)) known[i] = state.inverted ? 3 - T.level[i] : T.level[i];
      const same = (l) => { let s = 0, m = 0; for (let i = 0; i < n; i++) if (known[i] < 4) { m++; if ((l[i] >= 2) === (known[i] >= 2)) s++; } return s / m; };
      if (![labels].concat(free ? free.starts : []).some((l) => same(l) >= 0.85)) known = null; // another design
      // the number of the picture, in the band above it, is white on black
      else for (let y = 3; y < 16; y++) for (let x = 16; x < 61; x++) if (known[y * 160 + x] === 255) known[y * 160 + x] = 4;
    }
    if (free) return readByRim(state, rgb, known, free, labels);
    const r = readTones(rgb, 160, 144, labels, { known, start: state.moved }), best = r.better > TUNE.steps.better ? r : null;
    return (TUNE.net.on && correctTones(rgb, best ? best.raw : labels, known)) || best;
  }

  // Album picture under very uneven light (see frameLight): the frame's sketch also tells whether the cells are read a
  // little off their centres. On the striped pixels of a Game Boy Color the grid's phase can come out a third of a pixel
  // or more off, and then each cell takes in part of its neighbour, which turns isolated grey pixels into white. Only the
  // frame is read again, shifted along u (0.2 and 0.4 pixels each way, then 0.1 either side of the best) and then along
  // v from there; the light measured on the frame read as it was is kept, and the shift with the frame cells nearest to
  // their shades is applied to the window (state.S) if clearly better than none.
  function framePhase(state, win) {
    const { pyr, M, pitch } = state, S0 = state.S, inv = state.inverted;
    const opt = { pitch, minPitch: 5, K: win[2] || 4, lo: win[0], hi: win[1] };
    const sampleFrame = (du, dv) => {
      const S = { a: S0.a, b: [S0.b[0] + du, S0.b[1] + dv], r: S0.r }, rgb = new Float32Array(160 * 144 * 3);
      for (const [i0, j0, nw, nh] of [[0, 0, 160, 16], [0, 128, 160, 16], [0, 16, 16, 112], [144, 16, 16, 112]]) {
        const part = sampleScreen(pyr, M, S, i0, j0, nw, nh, opt).rgb;
        for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) for (let ch = 0; ch < 3; ch++) rgb[((j0 + j) * 160 + i0 + i) * 3 + ch] = part[(j * nw + i) * 3 + ch];
      }
      return rgb;
    };
    const rgb0 = sampleFrame(0, 0), fl = frameLight(rgb0, inv);
    if (!fl || !fl.used) return { used: false };
    const res = (du, dv) => frameResidual(du || dv ? sampleFrame(du, dv) : rgb0, inv, fl.field);
    const r0 = res(0, 0);
    const along = (fixed, axisU) => {
      const at = (d) => (axisU ? res(d, fixed) : res(fixed, d));
      let best = 0, rb = axisU ? r0 : at(0);
      for (const d of [-0.4, -0.2, 0.2, 0.4]) { const r = at(d); if (r < rb) { rb = r; best = d; } }
      const b0 = best;
      for (const d of [b0 - 0.1, b0 + 0.1]) { const r = at(d); if (r < rb) { rb = r; best = d; } }
      return [Math.round(best * 10) / 10, rb];
    };
    const [du] = along(0, true), [dv, rv] = along(du, false);
    const used = (du !== 0 || dv !== 0) && rv < TUNE.framePhaseGain * r0 && r0 - rv > TUNE.framePhaseMin;
    if (used) state.S = { a: S0.a, b: [S0.b[0] + du, S0.b[1] + dv], r: S0.r };
    return { used, du, dv, before: r0, after: rv };
  }

  // Games draw the screen with 8x8 tiles, and a repeated background (bricks, a pattern) is one tile used many times: every
  // copy must be identical. A tile that appears only once, in the middle of such a patterned area, and is within a few
  // pixels of a repeated patterned tile, each of them one tone lighter (what a reflection does), is taken to be a spoilt
  // copy of it. Left alone: tiles that repeat, tiles next to a plain area or a tile that is just partly off the screen
  // grid (the ends of frames and lines are unique tiles that look like their neighbours), any difference of two tones
  // or of a darker tone, and plain tiles (a lone mark on a plain background may be real). The tile grid can be shifted
  // by the scroll.
  function tileConsensus(labels) {
    // (a reflection often spoils a few neighbouring tiles: once some are fixed, they vouch for the others)
    const total = { phase: null, fixedTiles: 0, fixedPixels: 0 };
    for (let pass = 0; pass < TUNE.tilePasses; pass++) {
      const r = tilePass(labels);
      total.phase = r.phase; total.fixedTiles += r.fixedTiles; total.fixedPixels += r.fixedPixels;
      if (!r.fixedTiles) break;
    }
    return total;
  }
  function tilePass(labels) {
    const key = (tx, ty) => { let k = ''; for (let y = ty; y < ty + 8; y++) for (let x = tx; x < tx + 8; x++) k += labels[y * 160 + x]; return k; };
    let best = null;
    for (let oy = 0; oy < 8; oy++) for (let ox = 0; ox < 8; ox++) {
      const counts = new Map(), tiles = [];
      for (let ty = oy; ty + 8 <= 144; ty += 8) for (let tx = ox; tx + 8 <= 160; tx += 8) { const k = key(tx, ty); tiles.push({ tx, ty, k }); counts.set(k, (counts.get(k) || 0) + 1); }
      let rep = 0;
      for (const c of counts.values()) if (c > 1) rep += c;
      if (!best || rep > best.rep) best = { rep, ox, oy, counts, tiles };
    }
    const bases = [];
    for (const [k, c] of best.counts) {
      if (c < TUNE.tileRep) continue;
      let plain = true;
      for (let i = 1; i < 64; i++) if (k.charCodeAt(i) !== k.charCodeAt(0)) { plain = false; break; }
      if (!plain) bases.push(k);
    }
    let fixedTiles = 0, fixedPixels = 0;
    if (!bases.length) return { phase: [best.ox, best.oy], fixedTiles, fixedPixels };
    const isPlain = (k) => { for (let i = 1; i < 64; i++) if (k.charCodeAt(i) !== k.charCodeAt(0)) return false; return true; };
    const at = new Map();
    for (const t of best.tiles) at.set(t.tx + ',' + t.ty, t);
    for (const t of best.tiles) {
      if (best.counts.get(t.k) > 1) continue;
      // in the middle of a patterned area: every neighbour on the screen patterned, most of them repeated tiles
      let ok = true, rep = 0, nb = 0;
      for (let dy = -8; dy <= 8 && ok; dy += 8) for (let dx = -8; dx <= 8; dx += 8) {
        if (!dx && !dy) continue;
        const x = t.tx + dx, y = t.ty + dy;
        if (x < 0 || y < 0 || x + 8 > 160 || y + 8 > 144) continue; // beyond the screen
        const q = at.get(x + ',' + y);
        if (!q || isPlain(q.k)) { ok = false; break; }
        nb++;
        if (best.counts.get(q.k) > 1) rep++;
      }
      if (!ok || nb < 3 || rep < 0.6 * nb) continue;
      let bestD = 99, tie = false, pick = null;
      for (const b of bases) {
        let d = 0, oneStep = true;
        for (let i = 0; i < 64 && d <= TUNE.tileMaxDiff; i++) {
          const a = t.k.charCodeAt(i), c = b.charCodeAt(i);
          if (a !== c) { d++; if (c - a !== 1) { oneStep = false; break; } }
        }
        if (!oneStep || d > TUNE.tileMaxDiff) continue;
        if (d < bestD) { bestD = d; pick = b; tie = false; } else if (d === bestD) tie = true;
      }
      if (!pick || tie) continue;
      for (let i = 0; i < 64; i++) {
        const v = pick.charCodeAt(i) - 48, k = (t.ty + (i >> 3)) * 160 + t.tx + (i & 7);
        if (labels[k] !== v) { labels[k] = v; fixedPixels++; }
      }
      fixedTiles++;
    }
    return { phase: [best.ox, best.oy], fixedTiles, fixedPixels };
  }

