  // ---------------------------------------------------------------- the rim without pixels of the first Game Boy
  // Between the bezel and the picture, the LCD of the first Game Boy shows a rim a few cells wide that has no pixels, and the
  // yellow behind the LCD comes through it. A pixel never lets it all through, not even a white one (how much it takes away
  // depends on the contrast wheel): red falls below green just where the pixels begin, whatever is drawn on them, in the
  // light or in the shade. So the picture is a patch of one hue with four straight sides, and they tell its place without
  // the pixel grid, which scratches, reflections and a nearly empty screen hide.
  const redness = (r, g, b) => (r - g) / (r + g + b + 6);
  const middleOf = (v) => { const a = v.filter((x) => x === x).sort((p, q) => p - q); return a.length ? a[a.length >> 1] : NaN; };

  // The four sides of the patch, seen from a rough place of the picture: `at` maps the cells of the screen to the photo.
  // Along each side, how many cells inside of it the hue goes from that of the rim to that of the pixels: the line
  // a + b * (place along the side), the share of the side that is on it, both hues, and how much red the rim has for each
  // part of red of the pixels. Order: left, right, top, bottom.
  function rimSides(pyr, at, pitch, reach) {
    const o = TUNE.rim, L = rgbLevelFor(pyr, pitch, 4), w = pyr[0].w, h = pyr[0].h, step = 0.25, nd = Math.round(2 * reach / step), N = 40, M = 12, t = [0, 0, 0], out = [];
    for (let s = 0; s < 4; s++) {
      const long = s < 2 ? 144 : 160, far = s < 2 ? 160 : 144, put = (d, a) => { const q = s & 1 ? far - d : d; return s < 2 ? at(q, a) : at(a, q); }, hues = [], outer = [], inner = [];
      for (let b = 0; b < N; b++) {
        const hue = [], red = [];
        for (let k = 0; k < nd; k++) {
          let r = 0, g = 0, bl = 0, n = 0;
          for (let i = 0; i < M; i++) {
            const p = put(-reach + (k + 0.5) * step, (b + (i + 0.5) / M) * long / N);
            if (!(p[0] >= 0 && p[1] >= 0 && p[0] < w - 1 && p[1] < h - 1)) continue;
            sRGB(L, p[0], p[1], t, 0); r += t[0]; g += t[1]; bl += t[2]; n++;
          }
          hue.push(n > M / 2 ? redness(r / n, g / n, bl / n) : NaN); red.push(n > M / 2 ? r / n : NaN);
        }
        hues.push(hue); outer.push(middleOf(red.slice(nd / 2 - Math.round(2 / step), nd / 2 - 1))); inner.push(middleOf(red.slice(nd / 2 + 2, nd / 2 + 2 + Math.round(2 / step))));
      }
      const inn = middleOf(hues.map((c) => middleOf(c.slice(nd - Math.round(1.5 / step)))));
      const rim = middleOf(hues.map((c) => { let m = -9; for (let k = 1; k < nd / 2 + 2; k++) { const v = (c[k - 1] + c[k] + c[k + 1]) / 3; if (v > m) m = v; } return m > -9 ? m : NaN; }));
      const mid = (rim + inn) / 2, pts = [], q = { a: 0, b: 0, on: 0, rim, inn, red: middleOf(outer) / middleOf(inner) };
      if (rim - inn > o.least) for (let b = 0; b < N; b++) {
        const c = hues[b];
        for (let k = nd - 1; k > 0; k--) if (c[k] <= mid && c[k - 1] > mid) { pts.push([(b + 0.5) * long / N, -reach + (k - 0.5 + (c[k - 1] - mid) / (c[k - 1] - c[k])) * step]); break; }
      }
      if (pts.length >= 0.4 * N) {
        let a = middleOf(pts.map((p) => p[1])), e = 0;
        for (let it = 0; it < 8; it++) {
          let sw = 1e-9, sx = 0, sy = 0, sxx = 0, sxy = 0;
          for (const [x, y] of pts) { const v = tukey(y - a - e * x, 0.8); sw += v; sx += v * x; sy += v * y; sxx += v * x * x; sxy += v * x * y; }
          const det = sw * sxx - sx * sx;
          if (det > 1e-6) { e = (sw * sxy - sx * sy) / det; a = (sy - e * sx) / sw; }
        }
        q.a = a; q.b = e; q.on = pts.filter((p) => Math.abs(p[1] - a - e * p[0]) < 0.6).length / N;
      }
      q.ends = [put(q.a, 0), put(q.a + q.b * long, long)];
      out.push(q);
    }
    return out;
  }

  // Corners of the patch in the photo, or null when it is not there on all four sides
  function pixelPatch(pyr) {
    const o = TUNE.rim, full = pyr[0], L = pyr.find((l) => l.rgba && Math.max(l.w, l.h) <= o.maxDim) || full, W = L.w, H = L.h, f = 1 << L.k, C = new Float32Array(W * H), r = o.close, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (let i = 0; i < W * H; i++) C[i] = redness(L.rgba[4 * i], L.rgba[4 * i + 1], L.rgba[4 * i + 2]);
    const hueAt = (p) => { const x = Math.round(p[0]), y = Math.round(p[1]); return x < 0 || y < 0 || x >= W || y >= H ? NaN : C[y * W + x]; };
    // (phones do not agree on how red the rim is, but it is always redder than the pixels: several hues are tried between
    // the two, except those that would mark the same places as the one before, or nearly nothing, or nearly everything)
    let best = null, last = 0;
    for (let t = o.hues.from; t < o.hues.to + 1e-6; t += o.hues.step) {
      let B = new Uint8Array(W * H), under = 0;
      for (let i = 0; i < W * H; i++) if (C[i] < t) { B[i] = 1; under++; }
      if (under < (last || o.minFrac * W * H) + o.fresh * W * H || under > (1 - o.fresh) * W * H) continue;
      last = under;
      B = quadFillHoles(quadMorph(quadMorph(B, W, H, r, 1), W, H, r, 0), W, H);
      B = quadMorph(quadMorph(B, W, H, r, 0), W, H, r, 1);
      for (const pts of quadComponents(B, W, H)) {
        const share = pts.length / (W * H);
        if (share < o.minFrac) continue;
        const q = hullToQuad(quadHull(pts));
        if (!q) continue;
        const P = orderTLTRBRBL(q), solid = pts.length / Math.abs(quadArea(P)), ratio = (len(P[0], P[1]) + len(P[3], P[2])) / (len(P[0], P[3]) + len(P[1], P[2]));
        if (solid < o.solid || Math.abs(Math.log(ratio / (160 / 144))) > o.ratio) continue;
        const H0 = hFromQuad(P);
        // the rim, just outside, has to be redder than the pixels (a side that is out of the photo says little)
        let seen = 0;
        for (let s = 0; s < 4; s++) {
          const a = [], b = [], long = s < 2 ? 144 : 160, far = s < 2 ? 160 : 144;
          for (let k = 2; k < 38; k++) for (const d of [-2.2, -1.5, 1.5, 2.5]) { const e = s & 1 ? far - d : d, m = long * k / 40; (d < 0 ? a : b).push(hueAt(s < 2 ? hApply(H0, e, m) : hApply(H0, m, e))); }
          const v = middleOf(a) - middleOf(b);
          seen += v === v ? Math.max(0, Math.min(1, v / 0.05)) / 4 : 0.075;
        }
        const score = solid ** 3 * Math.exp(-6 * Math.abs(Math.log(ratio / (160 / 144)))) * seen * share ** 0.25;
        if (!best || score > best.score) best = { P, score };
      }
    }
    if (!best || best.score < o.score) return null;
    // the sides again, on the photo itself
    let Q = best.P.map((p) => [(p[0] + 0.5) * f - 0.5, (p[1] + 0.5) * f - 0.5]), S = null;
    for (const reach of [3.5, 2.5, 2.5]) {
      const H0 = hFromQuad(Q);
      S = rimSides(pyr, (u, v) => hApply(H0, u, v), (len(Q[0], Q[1]) + len(Q[3], Q[2])) / 320, reach);
      const X = (i, j) => quadLineX(...S[i].ends, ...S[j].ends);
      Q = [X(0, 2), X(1, 2), X(1, 3), X(0, 3)];
      if (Q.some((p) => !p)) return null;
    }
    // (a dark bezel around a screen with a green light is not a rim: the rim is about as light as the pixels, but for the
    // sides where the bezel throws its shadow on it)
    const red = S.map((s) => s.red).sort((p, q) => q - p);
    return S.every((s) => s.on >= o.along) && red[1] >= o.red && red[0] <= o.redMost ? { corners: Q, sides: S, score: best.score } : null;
  }

  // The screen placed by that patch, as placeWhole gives it. The pixel grid makes it finer where it shows
  function placeByRim(pyr, w, h, opt) {
    const o = TUNE.rim, patch = pixelPatch(pyr);
    if (!patch) return null;
    const H = hMul(hFromQuad(patch.corners), [1, 0, 80, 0, 1, 72, 0, 0, 1]), S0 = (x, y) => ({ a: [1, 0, 0, 1], b: [x - 80, y - 72], r: 0 }), pitch = latticePitch(H);
    let M = { H, P: null }, S = S0(0, 0), agree = gridAgreement(pyr, M, S, pitch);
    const f = fitCells(pyr, H, 160, 144);
    if (f) {
      const s = rimSides(pyr, (u, v) => mapUV(f.M, u - 80, v - 72), pitch, 2.5), mid = (q, long) => q.a + q.b * long / 2, [l, r, t, b] = [mid(s[0], 144), mid(s[1], 144), mid(s[2], 160), mid(s[3], 160)];
      // the fit may have slipped by whole cells: the sides say so
      const S1 = S0(Math.round((l - r) / 2), Math.round((t - b) / 2)), a1 = gridAgreement(pyr, f.M, S1, latticePitch(f.M.H)), still = s.every((q) => q.on >= o.along) && Math.abs(l + r) < o.slack && Math.abs(t + b) < o.slack && s.every((q, i) => Math.abs(q.b) * (i < 2 ? 144 : 160) < o.slack);
      if (still && a1[0] + a1[1] >= o.grid) { M = f.M; S = S1; agree = a1; }
    }
    // is it a picture of the camera?
    const at = placeWindow(pyr, M, pitch, { u0: S.b[0] - 1, v0: S.b[1] - 1, nu: 162, nv: 146 }, { album: opt && opt.album, rotations: false });
    const state = { pyr, M, S, pitch: latticePitch(M.H), hasPhoto: at.hasPhoto, inverted: at.hasPhoto && !!at.inverted, mode: at.mode, rotation: 0, region: { u0: -92, v0: -84, nu: 184, nv: 168 }, w, h, sampleWin: opt && opt.sampleWin, album: !!at.album, rim: patch.sides };
    if (at.album) state.S = at.S;
    return { state, lock: null, agree, rim: true };
  }

  // The light along the bare rim, carried inside from the four sides: for each cell of the screen, the red and the blue that
  // a pixel with no ink would send back there, more or less. Worked out once for each placement of the screen
  function rimLight(state) {
    if (state.rimLight) return state.rimLight;
    const nu = 160, nv = 144, W = nu + 4, c = sampleScreen(state.pyr, state.M, state.S, -2, -2, W, nv + 4, { pitch: state.pitch, minPitch: 5, K: 4, lo: 0.28, hi: 0.72 }).rgb;
    // phones do not agree on how red things are, but the rim is of the same colour on every Game Boy: the red that makes it so
    const redOf = []; for (let y = -2; y < nv + 2; y++) for (let x = -2; x < nu + 2; x++) if (x < 0 || y < 0 || x >= nu || y >= nv) { const i = 3 * ((y + 2) * W + x + 2); redOf.push(c[i] / Math.max(1, c[i + 1])); }
    const gain = TUNE.rim.colour / Math.max(0.2, middleOf(redOf));
    for (let i = 0; i < c.length; i += 3) c[i] *= gain;
    const at = (x, y, q) => c[3 * ((y + 2) * W + x + 2) + q], even = (a) => {
      const m = a.map((_, i) => middleOf(a.slice(Math.max(0, i - 6), i + 7)));
      return m.map((_, i) => { let s = 0, z = 0; for (let j = Math.max(0, i - 12); j <= Math.min(m.length - 1, i + 12); j++) { const g = Math.exp(-0.5 * ((i - j) / 6) ** 2); s += g * m[j]; z += g; } return s / z; });
    };
    const carry = (q) => {
      const up = (n, f) => even(Array.from({ length: n }, (_, i) => f(i))), l = up(nv, (y) => (at(-1, y, q) + at(-2, y, q)) / 2), r = up(nv, (y) => (at(nu, y, q) + at(nu + 1, y, q)) / 2);
      const t = up(nu, (x) => (at(x, -1, q) + at(x, -2, q)) / 2), b = up(nu, (x) => (at(x, nv, q) + at(x, nv + 1, q)) / 2), out = new Float32Array(nu * nv);
      for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const d = [1 / (x + 0.5), 1 / (nu - 0.5 - x), 1 / (y + 0.5), 1 / (nv - 0.5 - y)]; out[y * nu + x] = Math.max(1, (d[0] * l[y] + d[1] * r[y] + d[2] * t[x] + d[3] * b[x]) / (d[0] + d[1] + d[2] + d[3])); }
      return out;
    };
    return (state.rimLight = { gain, red: carry(0), blue: carry(2) });
  }

  // Rough readings of such a screen, whatever its glare. The glare (scratches, the sky) has no colour of its own, and ink
  // takes the yellow out of the light: what is left of the red over the blue tells the shades, though with more noise. starts:
  // rough readings from that alone; cost: how much of a reading is glare taken for a shade, that is, two shades one after the
  // other of the same colour, one just lighter than the other
  function glareFree(state, rgb) {
    const o = TUNE.rim, n = 160 * 144, light = rimLight(state), X = new Float32Array(n);
    for (let i = 0; i < n; i++) X[i] = (rgb[3 * i] - rgb[3 * i + 2]) / Math.max(0.1 * light.red[i], light.red[i] - light.blue[i]);
    const by = Float32Array.from(X).sort(), lo = by[Math.floor(0.02 * n)], hi = by[Math.floor(0.98 * n)];
    const groups = (to) => { // k-means in as many groups as shades there are in 'to'
      const K = to.length; let c = to.map((_, k) => hi + (lo - hi) * k / (K - 1));
      const near = (v) => { let b = 0; for (let k = 1; k < K; k++) if (Math.abs(c[k] - v) < Math.abs(c[b] - v)) b = k; return b; };
      for (let t = 0; t < 20; t++) { const s = c.map(() => [0, 0]); for (const v of X) { const g = s[near(v)]; g[0] += v; g[1]++; } c = c.map((v, k) => (s[k][1] ? s[k][0] / s[k][1] : v)); }
      return Uint8Array.from(X, (v) => to[near(v)]);
    };
    const starts = [Uint8Array.from(X, (v) => (v > o.levels[0] ? 0 : v > o.levels[1] ? 1 : v > o.levels[2] ? 2 : 3)), groups([0, 1, 3]), groups([0, 3]), groups([0, 1, 2, 3])];
    const cost = (labels) => {
      const red = [[], [], [], []], blue = [[], [], [], []];
      for (let i = 0; i < n; i++) { const k = labels[i]; if (k < 4) { red[k].push(rgb[3 * i] / light.red[i]); blue[k].push(rgb[3 * i + 2] / light.red[i]); } }
      const has = [0, 1, 2, 3].filter((k) => red[k].length > o.few * n), mid = (a) => Float32Array.from(a).sort()[a.length >> 1], r = red.map(mid), b = blue.map(mid);
      let s = 0;
      for (let q = 1; q < has.length; q++) { const j = has[q - 1], k = has[q], step = r[j] - r[k], tint = step - (b[j] - b[k]); if (step < o.glareMost && tint < o.tint * Math.max(0.05, Math.abs(step))) s += Math.min(red[j].length, red[k].length) / n; }
      return o.glareCost * s;
    };
    return { starts, cost };
  }

  // Is this something the network has not learnt from? A screen that is blank but for a few letters (by two of the rough
  // readings at least), or stripes and nothing else
  function plainScreen(readings) {
    const o = TUNE.rim, nu = 160, nv = 144;
    const flat = (l) => { // cells with only their own shade two cells around
      let s = 0;
      for (let y = 2; y < nv - 2; y++) for (let x = 2; x < nu - 2; x++) { const k = l[y * nu + x]; let same = 1; for (let v = -2; same && v < 3; v++) for (let u = -2; u < 3; u++) if (l[(y + v) * nu + x + u] !== k) { same = 0; break; } s += same; }
      return s / ((nu - 4) * (nv - 4));
    };
    const edges = (l) => { let s = 0; for (let y = 0, i = 0; y < nv; y++) for (let x = 0; x < nu; x++, i++) if ((x && l[i - 1] !== l[i]) || (x + 1 < nu && l[i + 1] !== l[i]) || (y && l[i - nu] !== l[i]) || (y + 1 < nv && l[i + nu] !== l[i])) s++; return s / (nu * nv); };
    return readings.map(flat).sort((a, b) => b - a)[1] > o.blank || Math.min(...readings.map(edges)) > o.striped;
  }

  // Reading the shades of such a screen: under so much glare the reading of the colours (06, 08) is of no use, and one rough
  // reading leads to the right shades where another goes astray. So the light model, and then the network with it, work every
  // one of them out, and the one that ends up best is taken. The lightest cells are often glare: the shades keep their place
  function readByRim(state, rgb, known, free) {
    const o = TUNE.rim, t = TUNE.steps, model = () => toneModel(rgb, 160, 144, known), less = (s) => { const c = free.cost(s.r.raw); s.light -= c; s.total -= c; return s; };
    const rough = (state.moved ? [state.moved] : free.starts).map((from) => { const m = model(); m.start(from); m.turns(t.hold, true); m.turns(t.turns, false); m.settle(t.rounds); return { r: m.result(true), apart: m.apart() }; });
    if (!state.moved) state.plain = plainScreen(rough.map((s) => s.r.raw));
    let all;
    if (state.plain || !TUNE.net.on) all = rough.map((s) => { const m = model(); m.start(s.r.raw); m.turns(t.held, true); const light = m.mark(); return less(Object.assign(s, { light, total: light })); });
    else {
      const both = toneTurns(rgb, known, true), first = rough.map((s) => less(both.turn(both.shades(s.r.raw)))), top = Math.max(...first.map((s) => s.total));
      all = first.concat(first.filter((s) => s.total > top - o.second).map((s) => less(both.turn(s.P))));
    }
    const best = all.reduce((a, b) => (b.total > a.total ? b : a));
    return Object.assign(best.r, { better: 0, apart: best.apart, tried: all.length });
  }
