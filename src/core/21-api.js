  function screenCorners(state) {
    const { M, S } = state;
    const q = (s, t) => mapScreen(M, S, s, t);
    return { screen: [q(0, 0), q(160, 0), q(160, 144), q(0, 144)], photo: [q(16, 16), q(144, 16), q(144, 128), q(16, 128)] };
  }

  // The screen as the small patches of the photo see it (10-grid-detect.js), with the 160x144 window placed on its grid
  function placePatches(pyr, w, h, opt, det) {
    // search region: every 160x144 window (any orientation) that overlaps the detected content must fit
    const e = det.ext;
    const ru0 = Math.round(Math.min(e.u0 - 24, e.u1 - 188)), ru1 = Math.round(Math.max(e.u1 + 24, e.u0 + 188));
    const rv0 = Math.round(Math.min(e.v0 - 24, e.v1 - 188)), rv1 = Math.round(Math.max(e.v1 + 24, e.v0 + 188));
    const cu = (ru0 + ru1) / 2, cv = (rv0 + rv1) / 2;
    const nuR = Math.min(380, ru1 - ru0), nvR = Math.min(380, rv1 - rv0);
    const region = { u0: Math.round(cu - nuR / 2), v0: Math.round(cv - nvR / 2), nu: nuR, nv: nvR };
    const T8 = det.lock.T, strongT = new Set();
    for (const t of det.lock.tiles.values()) if (t.oku && t.okv) strongT.add(t.a + ',' + t.b);
    const coherent = (u, v) => {
      const a = Math.round(u / T8), b = Math.round(v / T8);
      for (let db = -1; db <= 1; db++) for (let da = -1; da <= 1; da++) if (strongT.has((a + da) + ',' + (b + db))) return true;
      return false;
    };
    const pl = placeWindow(pyr, det.M, det.pitch, region, { coherent, debug: opt.debug, debugPlace: opt.debugPlace, album: opt.album });
    // lines finer than the pixels all over the screen (the front light of a GBA SP, see detectLattice): each cell is read
    // over most of one line period, so that every cell takes in about the same amount of line
    const sampleWin = opt.sampleWin || (det.square && det.square.lines ? TUNE.linesWin : undefined);
    return { pl, state: { pyr, M: det.M, S: pl.S, pitch: det.pitch, hasPhoto: pl.hasPhoto, inverted: pl.hasPhoto && pl.inverted, mode: pl.mode, rotation: pl.rotation, region, w, h, sampleWin, album: !!pl.album } };
  }

  // The screen is looked for as a whole (15-whole-screen.js). When its grid does not follow the cells' borders closely
  // enough to be sure, it is also looked for from small patches of the photo that agree on a grid, and the better one stays.
  function process(rgba, w, h, opt) {
    opt = opt || {};
    const T = { start: now() };
    const report = opt.progress || (() => {});
    report('pyramid');
    const pyr = buildPyramid(rgba, w, h);
    T.pyramid = now();
    report('lattice');
    const whole = (TUNE.rim.on && placeByRim(pyr, w, h, opt)) || (TUNE.whole.on ? placeWhole(pyr, w, h, opt) || placeLit(pyr, rgba, w, h, opt) : null), sure = whole && (whole.rim || whole.agree[0] + whole.agree[1] >= TUNE.whole.sure);
    T.lattice = now();
    report('placement');
    const det = sure ? null : detectLattice(pyr, opt.detectOpt || {}), patches = det && det.ok ? placePatches(pyr, w, h, opt, det) : null;
    T.placement = now();
    if (!patches && !whole) return fromScreenQuad(rgba, w, h, opt, pyr, null, T) || { ok: false, reason: det.reason, timings: T };
    const choice = whole ? chooseWindow(pyr, patches && patches.state, whole) : null, useWhole = choice && choice.whole, state = useWhole ? whole.state : patches.state;
    report('classify');
    const cls = classifyScreen(state);
    T.classify = now();
    state.result = cls;
    // without the album frame nothing confirms the grid: check its pitch against the size of the lit screen
    if (!useWhole && !state.album) {
      const alt = fromScreenQuad(rgba, w, h, opt, pyr, { pitch: det.pitch, tiles: det.lock.nGood, rms: det.lock.rms }, T);
      if (alt) return alt;
    }
    const pl = useWhole ? null : patches.pl;
    return {
      ok: true, state, labels: cls.labels, photoLabels: cls.photoLabels, conf: cls.conf, palette: cls.palette,
      hasPhoto: state.hasPhoto, mode: state.mode, rotation: state.rotation, inverted: state.inverted,
      corners: screenCorners(state), pitch: state.pitch,
      // weakGrid: the pixel grid was found over only a small part of the screen (it has 360 tiles of 8 x 8 pixels): the screen is
      // too small, blurred or reflective in the photo, and the window and the tones are guesses
      quality: Object.assign({ lowConfidence: cls.lowConfidence, choice, tones: cls.tones, frameLight: state.frameLight, framePhase: state.framePhase },
        pl ? { tiles: det.lock.nGood, rms: det.lock.rms, weakGrid: det.lock.nGood < TUNE.weakTiles, photoDensity: pl.density, rotMargin: pl.rotMargin, harm: det.harm, square: det.square, sub: det.sub, ringDensity: pl.ringDensity, edges: pl.edges } : { weakGrid: !whole.rim && choice.agree[1] < TUNE.whole.weak, rim: !!whole.rim }),
      timings: { pyramid: T.pyramid - T.start, lattice: T.lattice - T.pyramid, placement: T.placement - T.lattice, classify: T.classify - T.placement, total: T.classify - T.start },
    };
  }

  // Which of the two windows? gridAgreement says how well each grid follows the borders of the cells
  function chooseWindow(pyr, patches, whole) {
    const a1 = whole.agree[0] + whole.agree[1];
    if (!patches) return { whole: true, agree: [null, a1] };
    const g = gridAgreement(pyr, patches.M, patches.S, patches.pitch), a0 = g[0] + g[1];
    return { whole: a1 > a0, agree: [a0, a1], apart: windowsApart(patches, whole.state) };
  }

  // Read again from the corners of the screen found by its outline (findScreenQuad), when there is no grid or when the
  // grid's pitch does not fit the size of the screen (a grid of subpixels or LCD dots, or of the whole console). The new
  // reading is kept only if its grid locks well (TUNE.screenQuad); quality.screenEdges tells the interface that the
  // picture was placed from the screen's edges.
  function fromScreenQuad(rgba, w, h, opt, pyr, grid, T) {
    const o = TUNE.screenQuad;
    if (!o) return null;
    const sq = findScreenQuad(rgba, w, h);
    if (!sq) return null;
    if (grid) {
      const rel = grid.pitch / sq.pitch;
      if (rel >= o.pitchLo && rel <= o.pitchHi) return null;
    }
    const alt = processWithCorners(rgba, w, h, sq.corners, opt, pyr);
    const q = alt.quality;
    const good = grid ? (q.tiles >= o.altTiles && q.rms <= o.altRms) || (q.tiles > grid.tiles && q.rms <= o.altRmsVsGrid * grid.rms) : q.tiles >= o.noGridTiles;
    if (!good) return null;
    q.weakGrid = q.tiles < TUNE.weakTiles;
    q.screenEdges = { gridPitch: grid ? grid.pitch : null, quadPitch: sq.pitch, gba: sq.gba };
    alt.rotation = 0;
    alt.timings = { total: now() - T.start };
    return alt;
  }

  // shift the window by whole cells (dx, dy in screen cells) and reclassify
  function nudge(state, dx, dy) {
    const S = state.S;
    const d = screenToLattice({ a: S.a, b: [0, 0] }, dx, dy);
    state.S = { a: S.a, b: [S.b[0] + d[0], S.b[1] + d[1]], r: S.r };
    state.album = false; // moved by hand: show the frame as read
    // the reading there was, moved with the window, saves trying others
    const last = state.result.labels, moved = new Uint8Array(160 * 144).fill(255);
    for (let y = 0; y < 144; y++) for (let x = 0; x < 160; x++) { const i = x + dx, j = y + dy; if (i >= 0 && j >= 0 && i < 160 && j < 144) moved[y * 160 + x] = state.inverted ? 3 - last[j * 160 + i] : last[j * 160 + i]; }
    state.moved = moved;
    state.rimLight = null; // (measured around the window)
    const cls = classifyScreen(state);
    state.moved = null;
    state.result = cls;
    return { labels: cls.labels, photoLabels: cls.photoLabels, conf: cls.conf, palette: cls.palette, corners: screenCorners(state) };
  }
  function setOptions(state, o) {
    if (o.hasPhoto != null) state.hasPhoto = o.hasPhoto;
    if (o.inverted != null) state.inverted = o.inverted;
    const cls = classifyScreen(state);
    state.result = cls;
    return { labels: cls.labels, photoLabels: cls.photoLabels, conf: cls.conf, palette: cls.palette, corners: screenCorners(state) };
  }
  // rotate screen orientation by 90 degrees (keeps window center)
  function rotateScreen(state) {
    const S = state.S;
    // new screen (s,t) -> old screen: s_old = t * 160/144 ... use exact quarter turn about the window center
    const c = screenToLattice(S, 80, 72);
    const a = [S.a[1], -S.a[0], S.a[3], -S.a[2]]; // rotate axes
    const b = [c[0] - (a[0] * 80 + a[1] * 72), c[1] - (a[2] * 80 + a[3] * 72)];
    state.S = { a, b: [Math.round(b[0]), Math.round(b[1])], r: ((S.r || 0) + 1) % 4 };
    state.album = false;
    state.rim = state.rimLight = null; // the bare rim is around the window as it was
    const cls = classifyScreen(state);
    state.result = cls;
    return { labels: cls.labels, photoLabels: cls.photoLabels, conf: cls.conf, palette: cls.palette, corners: screenCorners(state) };
  }

  // manual mode: user gives 4 image points (TL, TR, BR, BL of the 160x144 screen)
  function processWithCorners(rgba, w, h, quad, opt, pyrIn) {
    opt = opt || {};
    const pyr = pyrIn || buildPyramid(rgba, w, h);
    let H = hFromQuad(quad);
    const pitch = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]) / 160;
    // refine the lattice starting from the user's guess (tiles over the whole screen, no growth)
    const lk = lockLattice(pyr, hMul(H, [1, 0, 80, 0, 1, 72, 0, 0, 1]), { pitch, T: 8, S: 4, startRadius: 10, limitRadius: 11, maxIter: 30, snrMin: 3, poly: true, imgW: w, imgH: h });
    let M;
    if (lk.ok && lk.nGood >= 12) {
      // keep integer registration consistent with the user's quad: shift lattice so that user (80,72) stays near
      M = lk.M;
    } else M = { H: hMul(H, [1, 0, 80, 0, 1, 72, 0, 0, 1]), P: null };
    // lattice coordinates are centered: user screen (s,t) ~ lattice (s-80, t-72)
    const region = { u0: -80 - 12, v0: -72 - 12, nu: 184, nv: 168 };
    let S = { a: [1, 0, 0, 1], b: [-80, -72], r: 0 };
    let hasPhoto = false, inverted = false, album = false;
    const pl = placeWindow(pyr, M, pitch, region, { rotations: false });
    if (pl.hasPhoto) {
      const d = [pl.S.b[0] - S.b[0], pl.S.b[1] - S.b[1]];
      if (Math.abs(d[0]) <= 6 && Math.abs(d[1]) <= 6) { S = pl.S; hasPhoto = true; inverted = pl.inverted; album = !!pl.album; }
    }
    const state = { pyr, M, S, pitch, hasPhoto, inverted, mode: hasPhoto ? 'photo' : 'screen', rotation: 0, region, w, h, album };
    // (original Game Boy: the light of the bare rim around these corners helps with the shades, see 20-bare-rim.js. A side that
    // does not show the rim says nothing of its two corners)
    const o = TUNE.rim, patch = o.on ? pixelPatch(pyr) : null, at = screenCorners(state).screen, blind = patch && patch.lost >= 0 ? RIM_ENDS[patch.lost] : [];
    if (patch && patch.corners.every((p, i) => blind.includes(i) || Math.hypot(p[0] - at[i][0], p[1] - at[i][1]) < o.nearby * pitch)) state.rim = patch.sides.map((s, i) => i !== patch.lost && s.yellow >= o.yellow);
    const cls = classifyScreen(state);
    state.result = cls;
    return { ok: true, state, labels: cls.labels, photoLabels: cls.photoLabels, conf: cls.conf, palette: cls.palette, hasPhoto, mode: state.mode, inverted, corners: screenCorners(state), pitch, quality: { tiles: lk.nGood || 0, rms: lk.rms || 0, lowConfidence: cls.lowConfidence } };
  }

