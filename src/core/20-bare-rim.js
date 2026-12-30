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
      const long = s < 2 ? 144 : 160, far = s < 2 ? 160 : 144, put = (d, a) => { const q = s & 1 ? far - d : d; return s < 2 ? at(q, a) : at(a, q); }, hues = [], outer = [], inner = [], yellow = [];
      for (let b = 0; b < N; b++) {
        const hue = [], red = [], gold = [];
        for (let k = 0; k < nd; k++) {
          let r = 0, g = 0, bl = 0, n = 0;
          for (let i = 0; i < M; i++) {
            const p = put(-reach + (k + 0.5) * step, (b + (i + 0.5) / M) * long / N);
            if (!(p[0] >= 0 && p[1] >= 0 && p[0] < w - 1 && p[1] < h - 1)) continue;
            sRGB(L, p[0], p[1], t, 0); r += t[0]; g += t[1]; bl += t[2]; n++;
          }
          hue.push(n > M / 2 ? redness(r / n, g / n, bl / n) : NaN); red.push(n > M / 2 ? r / n : NaN);
          gold.push(n > M / 2 ? (r - bl) / (r + g + bl + 6 * n) : NaN);
        }
        hues.push(hue); yellow.push(middleOf(gold.slice(nd / 2 - Math.round(2 / step), nd / 2 - 1))); outer.push(middleOf(red.slice(nd / 2 - Math.round(2 / step), nd / 2 - 1))); inner.push(middleOf(red.slice(nd / 2 + 2, nd / 2 + 2 + Math.round(2 / step))));
      }
      const inn = middleOf(hues.map((c) => middleOf(c.slice(nd - Math.round(1.5 / step)))));
      const rim = middleOf(hues.map((c) => { let m = -9; for (let k = 1; k < nd / 2 + 2; k++) { const v = (c[k - 1] + c[k] + c[k + 1]) / 3; if (v > m) m = v; } return m > -9 ? m : NaN; }));
      const mid = (rim + inn) / 2, pts = [], q = { a: 0, b: 0, on: 0, rim, inn, red: middleOf(outer) / middleOf(inner), yellow: middleOf(yellow) };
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

  // The patch in the photo: its corners and its sides, or null when it is not there. lost: the side that does not show, if there
  // is one (a reflection over it, or the bezel hides it in a photo taken from one side); its corners are then of no use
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
        const seen = [0, 1, 2, 3].map((s) => {
          const a = [], b = [], long = s < 2 ? 144 : 160, far = s < 2 ? 160 : 144;
          for (let k = 2; k < 38; k++) for (const d of [-2.2, -1.5, 1.5, 2.5]) { const e = s & 1 ? far - d : d, m = long * k / 40; (d < 0 ? a : b).push(hueAt(s < 2 ? hApply(H0, e, m) : hApply(H0, m, e))); }
          const v = middleOf(a) - middleOf(b);
          return v === v ? Math.max(0, Math.min(1, v / 0.05)) : 0.3;
        });
        const sum = seen.reduce((a, b) => a + b, 0), least = Math.min(...seen);
        for (const [lost, score, need] of [[-1, solid ** 3 * Math.exp(-6 * Math.abs(Math.log(ratio / (160 / 144)))) * sum / 4, o.score], [seen.indexOf(least), solid ** 3 * (sum - least) / 3, o.three]]) {
          const rank = score * share ** 0.1 * (lost < 0 ? 1 : 0.5);
          if (score >= need && (!best || rank > best.rank)) best = { P, rank, lost };
        }
      }
    }
    if (!best) return null;
    // the sides again, on the photo itself
    let Q = best.P.map((p) => [(p[0] + 0.5) * f - 0.5, (p[1] + 0.5) * f - 0.5]), S = null, lost = best.lost;
    for (const reach of [3.5, 2.5, 2.5]) {
      const H0 = hFromQuad(Q);
      S = rimSides(pyr, (u, v) => hApply(H0, u, v), (len(Q[0], Q[1]) + len(Q[3], Q[2])) / 320, reach);
      if (lost >= 0) S[lost].ends = RIM_ENDS[lost].map((i) => Q[i]);
      const X = (i, j) => quadLineX(...S[i].ends, ...S[j].ends);
      Q = [X(0, 2), X(1, 2), X(1, 3), X(0, 3)];
      if (Q.some((p) => !p)) return null;
    }
    const off = [0, 1, 2, 3].filter((i) => i === lost || S[i].on < o.along);
    if (off.length > 1) return null;
    lost = off.length ? off[0] : -1;
    // (a dark bezel around a screen with a green light is not a rim: the rim is yellow, and about as light as the pixels, but
    // for the sides where the bezel throws its shadow on it)
    const on = S.filter((s, i) => i !== lost), red = on.map((s) => s.red).sort((p, q) => q - p), yellow = on.map((s) => s.yellow).sort((p, q) => q - p);
    return red[1] >= o.red && red[0] <= o.redMost && yellow[1] >= o.yellow ? { corners: Q, sides: S, lost } : null;
  }
  // corners at the ends of each side, and those in front of them
  const RIM_ENDS = [[0, 3], [1, 2], [0, 1], [3, 2]];

  // The quad with that side moved to where a screen would have it, going by the side in front of it (q: that much wider)
  function sideMoved(Q, side, q) {
    const [i, j] = RIM_ENDS[side], [k, l] = RIM_ENDS[side ^ 1], len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), out = Q.slice();
    const d = q * (side < 2 ? 160 / 144 : 144 / 160) * len(Q[k], Q[l]) / len(Q[i], Q[k]);
    out[i] = [Q[k][0] + (Q[i][0] - Q[k][0]) * d, Q[k][1] + (Q[i][1] - Q[k][1]) * d];
    out[j] = quadLineX(out[i], [out[i][0] + Q[l][0] - Q[k][0], out[i][1] + Q[l][1] - Q[k][1]], Q[l], Q[j]);
    return out[j] ? out : null;
  }

  // The screen placed by that patch, as placeWhole gives it. The pixel grid makes it finer where it shows, and says where a
  // side that does not show the rim is: 160 columns or 144 rows from the one in front of it
  function placeByRim(pyr, w, h, opt) {
    const o = TUNE.rim, patch = pixelPatch(pyr);
    if (!patch) return null;
    const S0 = (x, y) => ({ a: [1, 0, 0, 1], b: [x - 80, y - 72], r: 0 }), centred = (Q) => hMul(hFromQuad(Q), [1, 0, 80, 0, 1, 72, 0, 0, 1]);
    const agreeing = (M, S) => { const a = gridAgreement(pyr, M, S, latticePitch(M.H)); return { M, S, agree: a, all: a[0] + a[1] }; }, fit = (Q) => { const f = Q && fitCells(pyr, centred(Q), 160, 144); return f ? agreeing(f.M, S0(0, 0)) : null; };
    const sure = patch.sides.map((s, i) => i !== patch.lost && s.on >= o.along && s.yellow >= o.yellow);
    let Q = patch.corners, f = patch.lost < 0 ? fit(Q) : null;
    for (const axis of [0, 1]) {
      if (sure[2 * axis] === sure[2 * axis + 1]) continue;
      for (const q of o.widths) { const g = fit(sideMoved(Q, 2 * axis + (sure[2 * axis] ? 1 : 0), q)); if (g && (!f || g.all > f.all)) f = g; }
      if (f) Q = [[-80, -72], [80, -72], [80, 72], [-80, 72]].map((p) => mapUV(f.M, p[0], p[1]));
    }
    let at = null;
    if (f) {
      // the fit may have slipped by whole cells: the sides say so
      const s = rimSides(pyr, (u, v) => mapUV(f.M, u - 80, v - 72), latticePitch(f.M.H), 3.5), mid = s.map((q, i) => q.a + q.b * (i < 2 ? 72 : 80)), any = sure.map((v, i) => i !== patch.lost && s[i].on >= o.along);
      const pair = (x) => { const use = sure[2 * x] || sure[2 * x + 1] ? sure : any; return [use[2 * x], use[2 * x + 1]]; }, move = [0, 1].map((x) => { const [a, b] = pair(x), p = mid[2 * x], q = mid[2 * x + 1]; return a && b ? Math.round((p - q) / 2) : a ? Math.round(p) : b ? Math.round(-q) : 0; });
      const still = s.every((q, i) => !sure[i] || (q.on >= o.along && Math.abs(q.b) * (i < 2 ? 144 : 160) < o.slack)) && [0, 1].every((x) => !(sure[2 * x] && sure[2 * x + 1]) || Math.abs(mid[2 * x] + mid[2 * x + 1]) < o.slack);
      if (still && f.all >= (patch.lost < 0 ? o.grid : o.gridLost)) at = move[0] || move[1] ? agreeing(f.M, S0(move[0], move[1])) : f;
    }
    if (!at) {
      if (patch.lost >= 0) return null; // nothing says where that side is
      at = agreeing({ H: centred(patch.corners), P: null }, S0(0, 0));
    }
    const { M, S } = at, pitch = latticePitch(M.H);
    // is it a picture of the camera?
    const win = placeWindow(pyr, M, pitch, { u0: S.b[0] - 1, v0: S.b[1] - 1, nu: 162, nv: 146 }, { album: opt && opt.album, rotations: false });
    const state = { pyr, M, S, pitch, hasPhoto: win.hasPhoto, inverted: win.hasPhoto && !!win.inverted, mode: win.mode, rotation: 0, region: { u0: -92, v0: -84, nu: 184, nv: 168 }, w, h, sampleWin: opt && opt.sampleWin, album: !!win.album, rim: sure };
    if (win.album) state.S = win.S;
    return { state, lock: null, agree: at.agree, rim: true };
  }

  // The light along the bare rim, carried inside from the sides that show it (state.rim): for each cell of the screen, the red
  // and the blue that a pixel with no ink would send back there, more or less. Worked out once for each placement of the screen
  function rimLight(state) {
    if (state.rimLight) return state.rimLight;
    const nu = 160, nv = 144, W = nu + 4, on = state.rim.some((v) => v) ? state.rim : [true, true, true, true], c = sampleScreen(state.pyr, state.M, state.S, -2, -2, W, nv + 4, { pitch: state.pitch, minPitch: 5, K: 4, lo: 0.28, hi: 0.72 }).rgb;
    const at = (x, y, q) => c[3 * ((y + 2) * W + x + 2) + q], side = [[nv, (i, d, q) => at(-d, i, q)], [nv, (i, d, q) => at(nu - 1 + d, i, q)], [nu, (i, d, q) => at(i, -d, q)], [nu, (i, d, q) => at(i, nv - 1 + d, q)]];
    // phones do not agree on how red things are, but the rim is of the same colour on every Game Boy: the red that makes it so
    const redOf = [];
    side.forEach(([n, f], s) => { if (on[s]) for (let i = 0; i < n; i++) for (const d of [1, 2]) redOf.push(f(i, d, 0) / Math.max(1, f(i, d, 1))); });
    const gain = TUNE.rim.colour / Math.max(0.2, middleOf(redOf));
    const even = (a) => {
      const m = a.map((_, i) => middleOf(a.slice(Math.max(0, i - 6), i + 7)));
      return m.map((_, i) => { let s = 0, z = 0; for (let j = Math.max(0, i - 12); j <= Math.min(m.length - 1, i + 12); j++) { const g = Math.exp(-0.5 * ((i - j) / 6) ** 2); s += g * m[j]; z += g; } return s / z; });
    };
    const carry = (q, by) => {
      const e = side.map(([n, f], s) => (on[s] ? even(Array.from({ length: n }, (_, i) => by * (f(i, 1, q) + f(i, 2, q)) / 2)) : null)), out = new Float32Array(nu * nv);
      for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) {
        let a = 0, b = 0;
        [x + 0.5, nu - 0.5 - x, y + 0.5, nv - 0.5 - y].forEach((d, s) => { if (e[s]) { a += e[s][s < 2 ? y : x] / d; b += 1 / d; } });
        out[y * nu + x] = Math.max(1, a / b);
      }
      return out;
    };
    return (state.rimLight = { gain, red: carry(0, gain), blue: carry(2, 1) });
  }

  // What the glare does not change. The glare (scratches, the sky, a finger near the screen) has no colour of its own, and ink
  // takes the yellow out of the light: what is left of the red over the blue tells the shades, though with more noise.
  // starts: rough readings from that alone; cost: how much a reading has of what a Game Boy cannot show; bare: a reading
  // without the glare that it took for shades, or null if it has none
  function glareFree(state, rgb) {
    const o = TUNE.rim, n = 160 * 144, light = rimLight(state), X = new Float32Array(n), gold = new Float32Array(n), clamp = (v) => Math.max(0, Math.min(1, v));
    for (let i = 0; i < n; i++) X[i] = (rgb[3 * i] - rgb[3 * i + 2]) / Math.max(0.1 * light.red[i], light.red[i] - light.blue[i]);
    const by = Float32Array.from(X).sort(), lo = by[Math.floor(0.02 * n)], hi = by[Math.floor(0.98 * n)];
    const groups = (to) => { // k-means in as many groups as shades there are in 'to'
      const K = to.length; let c = to.map((_, k) => hi + (lo - hi) * k / (K - 1));
      const near = (v) => { let b = 0; for (let k = 1; k < K; k++) if (Math.abs(c[k] - v) < Math.abs(c[b] - v)) b = k; return b; };
      for (let t = 0; t < 20; t++) { const s = c.map(() => [0, 0]); for (const v of X) { const g = s[near(v)]; g[0] += v; g[1]++; } c = c.map((v, k) => (s[k][1] ? s[k][0] / s[k][1] : v)); }
      return Uint8Array.from(X, (v) => to[near(v)]);
    };
    const starts = [Uint8Array.from(X, (v) => (v > o.levels[0] ? 0 : v > o.levels[1] ? 1 : v > o.levels[2] ? 2 : 3)), groups([0, 1, 3]), groups([0, 3]), groups([0, 1, 2, 3])];
    // The same, but in amounts of light, where the glare adds the same to red and to blue. For each shade of a reading: how
    // many cells it has, how yellow it is against the rim (1: like the rim) and how many of its cells are near the border
    const amount = (v) => { const c = Math.max(0, v) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    for (let i = 0; i < n; i++) gold[i] = (amount(rgb[3 * i]) - amount(rgb[3 * i + 2])) / Math.max(0.02, amount(light.red[i]) - amount(light.blue[i]));
    const shadesOf = (labels) => {
      const v = [[], [], [], []], edge = [0, 0, 0, 0];
      for (let y = 0, i = 0; y < 144; y++) for (let x = 0; x < 160; x++, i++) { const k = labels[i]; if (k > 3) continue; v[k].push(gold[i]); if (x < 3 || y < 3 || x > 156 || y > 140) edge[k]++; }
      return v.map((a, k) => ({ k, share: a.length / n, gold: middleOf(a), edge: edge[k] / Math.max(1, a.length) })).filter((s) => s.share > o.few);
    };
    // a white that is hardly anywhere, or only along the border: the rim, or a reflection, and the real white was taken for grey
    const lone = ([w, l]) => !!l && w.share < o.lone && (w.edge > 0.5 || l.share > 0.4);
    const span = (S) => { const g = S.map((s) => s.gold), least = Math.min(...g); return { least, range: Math.max(0.05, Math.max(...g) - least) }; };
    const cost = (labels) => {
      const S = shadesOf(labels), { least, range } = span(S);
      let glare = 0, last = S.length ? S[0].gold : 0;
      // a shade as yellow as another lighter than it: that one is the same shade under a reflection. (Not at the dark end:
      // black and dark grey have no yellow left, and only their light tells them apart)
      for (let q = 1; q < S.length; q++) { const g = S[q].gold; glare += S[q].share * clamp(1 - (last - g) / (o.alike * range)) * clamp(((g - least) / range - o.dark[0]) / (o.dark[1] - o.dark[0])); last = Math.min(last, g); }
      // (and between two readings that are much alike, the one that has the four shades, as pictures and games do)
      const absent = 4 - S.reduce((a, s) => a + Math.min(1, s.share / o.scarce), 0);
      return o.glareCost * glare + (lone(S) ? o.loneCost : 0) + o.scarceCost * absent;
    };
    const bare = (labels) => {
      const all = shadesOf(labels), S = lone(all) ? all.slice(1) : all, { least, range } = span(S);
      let last = 0;
      S.forEach((s, q) => { if (s.gold > least + (1 - o.alike) * range) last = q; });
      if (!last && S === all) return null;
      const rest = S.slice(last + 1).map((s) => s.k), to = [0, 0, 0, 0, 255];
      // (the shades that are left: the darkest is black, and one between it and white goes by its colour)
      if (rest.length) to[rest[rest.length - 1]] = 3;
      if (rest.length === 2) to[rest[0]] = S[last].gold - S[last + 1].gold < 0.55 * (S[last].gold - S[last + 2].gold) ? 1 : 2;
      return Uint8Array.from(labels, (k) => to[Math.min(4, k)]);
    };
    return { starts, cost, bare };
  }

  // Reading the shades of such a screen: one rough reading leads to the right shades where another goes astray, so the light
  // model, and then the network with it, work every one of them out, and the one that ends up best is taken. now: the usual
  // reading (06, 08). The lightest cells are often glare: the shades keep their place, they do not go by how light they are
  function readByRim(state, rgb, known, free, now) {
    const t = TUNE.steps, light = (from, held) => { const m = toneModel(rgb, 160, 144, known); m.start(from); m.turns(held, true); return m; }, settled = (from) => { const m = light(from, t.hold); m.turns(t.turns, false); m.settle(t.rounds); return m; };
    // (moved with the arrows: the picture stays as it was, and only the cells that come in are read)
    if (state.moved) {
      const came = settled(state.moved).result(true).raw, m = light(Uint8Array.from(state.moved, (k, i) => (k > 3 ? came[i] : k)), t.held);
      return Object.assign(m.result(true), { better: 0, apart: m.apart(), tried: 1 });
    }
    const both = TUNE.net.on ? toneTurns(rgb, known, true) : null, rate = (s) => { s.total -= free.cost(s.r.raw); return s; };
    const work = (from) => {
      const m = settled(from), s = { r: m.result(true), apart: m.apart() };
      if (both) { s.P = both.shades(s.r.raw); Object.assign(s, both.mark(s.r.raw, s.P)); } else s.light = s.total = light(s.r.raw, t.held).mark();
      return rate(s);
    };
    let all = [now].concat(free.starts).map(work);
    const bare = free.bare(all[0].r.raw), close = (list, by) => { const top = Math.max(...list.map((s) => s.total)); return list.filter((s) => s.total > top - by); };
    if (bare) all.push(work(bare));
    // the network and the light model take turns: once with every reading, even the poor ones, which often recover, and once
    // more with those that are then close to the best
    const next = (from) => (both ? from.map((s) => rate(both.turn(s.P))) : []), once = next(all);
    // Here the shades are told apart by their colour more than by their light, and the light model takes every colour for as
    // sharp as the light, which it is not: the best readings are marked again with that in mind, and it counts a part
    const second = (s) => { const m = toneModel(rgb, 160, 144, known, null, true); m.start(s.r.raw); m.turns(t.hold, true); s.total += TUNE.rim.second * (m.mark() - s.light); return s; };
    all = close(all.concat(once), TUNE.rim.secondNear).map(second);
    all.push(...next(close(all, TUNE.rim.near).filter((s) => once.includes(s))).map(second));
    const best = all.reduce((a, b) => (b.total > a.total ? b : a));
    return Object.assign(best.r, { better: 0, apart: best.apart, tried: all.length });
  }
