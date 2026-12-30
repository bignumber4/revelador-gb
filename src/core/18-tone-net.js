  // ---------------------------------------------------------------- a small neural network that corrects the shades
  // The light model (17-tone-steps.js) takes some reflections for shades: whole areas come out one shade off, and its mark
  // likes them. This network has learnt what such mistakes look like. It is given the colour of every cell and the shades
  // read so far, and says how likely each shade is in each cell. It never decides alone: the light model works the labels
  // out again with that hint, and a reading stays only if both of them together mark it better.
  //
  // It is trained in the test-bench repository (tonos/), on made-up screens, and the training writes its weights in
  // 19-tone-net-weights.js. The clues have to be worked out here exactly as they are there.
  const NU = 160,
    NV = 144,
    CELLS = NU * NV,
    DITHER = [0, 12, 3, 15, 8, 4, 11, 7, 2, 14, 1, 13, 10, 6, 9, 5];
  // The layers, from TONE_NET.layers: n outputs with m weights each. The weights take a byte each, q; f holds a scale and a
  // bias per output. t: 'c' a convolution of k x k with step s, added to its input if r; 'w' a wide one: more channels (a),
  // 5 x 5 in each of them by itself (d), and back to those there were (o)
  function loadNet(spec, q, f) {
    let a = 0,
      b = 0;
    const get = (o) => {
      const w = new Float32Array(o.n * o.m),
        k = o.m;
      for (let i = 0; i < o.n; i++) {
        const s = f[b + i];
        for (let j = 0; j < k; j++) w[i * k + j] = q[a + i * k + j] * s;
      }
      a += o.n * k;
      const bias = f.subarray(b + o.n, b + 2 * o.n);
      b += 2 * o.n;
      return { n: o.n, m: k, w, bias };
    };
    const layer = (o) => (o.t === 'w' ? { t: 'w', a: get(o.a), d: get(o.d), o: get(o.o) } : Object.assign({}, o, get(o)));
    const N = { i: spec.i.map(layer), e: spec.e.map((m) => m.map(layer)), d: spec.d.map((m) => m.map(layer)) };
    N.g = get(spec.g);
    N.o = get(spec.o);
    N.h = get(spec.h);
    N.w = spec.w.map(get);
    return N;
  }
  const netDense = (o, v, relu) => {
    const y = new Float32Array(o.n);
    for (let i = 0; i < o.n; i++) {
      let s = o.bias[i];
      for (let j = 0; j < o.m; j++) s += o.w[i * o.m + j] * v[j];
      y[i] = relu && s < 0 ? 0 : s;
    }
    return y;
  };
  const netShift = (x, b) => {
    const n = x.length / b.length;
    for (let c = 0; c < b.length; c++) for (let p = c * n, e = p + n; p < e; p++) x[p] += b[c];
  };
  const netPositive = (y) => {
    for (let p = 0; p < y.length; p++) if (y[p] < 0) y[p] = 0;
    return y;
  };
  function netOne(o, x) {
    // 1 x 1
    const n = x.length / o.m,
      y = new Float32Array(o.n * n);
    for (let c = 0; c < o.n; c++) y.fill(o.bias[c], c * n, (c + 1) * n);
    for (let t = 0; t < n; t += 1024) {
      const m = Math.min(1024, n - t);
      for (let c = 0; c < o.n; c++) {
        const Y = y.subarray(c * n + t, c * n + t + m);
        let i = 0;
        for (; i + 3 < o.m; i += 4) {
          const k = c * o.m + i,
            g0 = o.w[k],
            g1 = o.w[k + 1],
            g2 = o.w[k + 2],
            g3 = o.w[k + 3],
            X = x.subarray(i * n + t, (i + 3) * n + t + m),
            n2 = 2 * n,
            n3 = 3 * n;
          for (let p = 0; p < m; p++) Y[p] += g0 * X[p] + g1 * X[p + n] + g2 * X[p + n2] + g3 * X[p + n3];
        }
        for (; i < o.m; i++) {
          const g = o.w[c * o.m + i],
            X = x.subarray(i * n + t, i * n + t + m);
          for (let p = 0; p < m; p++) Y[p] += g * X[p];
        }
      }
    }
    return y;
  }
  const netPad = (x, ci, H, W, r) => {
    const P = W + 2 * r,
      z = new Float32Array(ci * P * (H + 2 * r));
    for (let i = 0; i < ci; i++) for (let y = 0; y < H; y++) z.set(x.subarray((i * H + y) * W, (i * H + y + 1) * W), (i * (H + 2 * r) + y + r) * P + r);
    return z;
  };
  function netConv(o, x, H, W) {
    if (o.k === 1) return [netPositive(netOne(o, x)), H, W];
    const s = o.s,
      ci = o.m / 9,
      h = Math.ceil(H / s),
      w = Math.ceil(W / s),
      y = new Float32Array(o.n * h * w),
      P = W + 2,
      R = H + 2,
      z = netPad(x, ci, H, W, 1);
    for (let c = 0; c < o.n; c++)
      for (let r = 0; r < h; r++) {
        const Y = y.subarray((c * h + r) * w, (c * h + r + 1) * w);
        Y.fill(o.bias[c]);
        for (let i = 0; i < ci; i++) {
          const q = (c * ci + i) * 9,
            w0 = o.w[q],
            w1 = o.w[q + 1],
            w2 = o.w[q + 2],
            w3 = o.w[q + 3],
            w4 = o.w[q + 4],
            w5 = o.w[q + 5],
            w6 = o.w[q + 6],
            w7 = o.w[q + 7],
            w8 = o.w[q + 8];
          for (let p = 0, a = (i * R + r * s) * P, b = a + P, d = b + P; p < w; p++, a += s, b += s, d += s)
            Y[p] += w0 * z[a] + w1 * z[a + 1] + w2 * z[a + 2] + w3 * z[b] + w4 * z[b + 1] + w5 * z[b + 2] + w6 * z[d] + w7 * z[d + 1] + w8 * z[d + 2];
        }
      }
    netPositive(y);
    if (o.r) for (let p = 0; p < y.length; p++) y[p] += x[p];
    return [y, h, w];
  }
  function netWide(o, x, H, W) {
    // each channel by itself, 5 x 5
    const v = netPositive(netOne(o.a, x)),
      C = o.d.n,
      z = netPad(v, C, H, W, 2),
      P = W + 4,
      y = new Float32Array(C * H * W);
    for (let c = 0; c < C; c++)
      for (let r = 0; r < H; r++) {
        const Y = y.subarray((c * H + r) * W, (c * H + r + 1) * W);
        Y.fill(o.d.bias[c]);
        for (let k = 0; k < 5; k++) {
          const q = 25 * c + 5 * k,
            g0 = o.d.w[q],
            g1 = o.d.w[q + 1],
            g2 = o.d.w[q + 2],
            g3 = o.d.w[q + 3],
            g4 = o.d.w[q + 4];
          for (let p = 0, a = (c * (H + 4) + r + k) * P; p < W; p++, a++)
            Y[p] += g0 * z[a] + g1 * z[a + 1] + g2 * z[a + 2] + g3 * z[a + 3] + g4 * z[a + 4];
        }
      }
    const u = netOne(o.o, netPositive(y));
    for (let p = 0; p < u.length; p++) u[p] += x[p];
    return [u, H, W];
  }
  const netLayer = (o, x, H, W) => (o.t === 'w' ? netWide(o, x, H, W) : netConv(o, x, H, W));
  // The clues of every cell, x, go down to cells of 16 x 16 and come back up; the facts about the whole screen, hint, come in
  // on the way up
  function runNet(N, x, hint) {
    // -> for each shade, a number per cell (the higher, the likelier)
    const t = netDense(N.h, hint, true),
      seen = [];
    let H = NV,
      W = NU;
    [x] = netConv(N.i[0], x, H, W);
    for (const m of N.e) {
      for (const o of m) [x, H, W] = netLayer(o, x, H, W);
      seen.push([x, H, W]);
    }
    const C = N.g.n,
      n = H * W,
      all = new Float32Array(2 * C);
    for (let c = 0; c < C; c++) {
      let s = 0,
        b = -1e30;
      for (let p = c * n, e = p + n; p < e; p++) {
        s += x[p];
        if (x[p] > b) b = x[p];
      }
      all[c] = s / n;
      all[C + c] = b;
    }
    x = x.slice();
    netShift(x, netDense(N.g, all, true));
    netShift(x, netDense(N.w[N.w.length - 1], t));
    for (let k = seen.length - 1; k > 0; k--) {
      const [z, h, w] = seen[k - 1],
        cu = x.length / (H * W),
        y = new Float32Array(cu * h * w + z.length);
      for (let c = 0; c < cu; c++)
        for (let r = 0; r < h; r++) {
          const a = (c * H + (r >> 1)) * W,
            b = (c * h + r) * w;
          for (let q = 0; q < w; q++) y[b + q] = x[a + (q >> 1)];
        }
      y.set(z, cu * h * w);
      netShift(y, netDense(N.w[k - 1], t));
      x = y;
      H = h;
      W = w;
      for (const o of N.d[k - 1]) [x] = netLayer(o, x, H, W);
    }
    return netOne(N.o, x);
  }
  // mean over a window of (2 a + 1) columns by (2 b + 1) rows, with the border repeated
  function windowMean(A, W, H, a, b) {
    const T = new Float32Array(W * H),
      o = new Float32Array(W * H),
      cl = (v, m) => (v < 0 ? 0 : v > m ? m : v);
    if (a)
      for (let y = 0; y < H; y++) {
        let s = 0;
        for (let i = -a; i <= a; i++) s += A[y * W + cl(i, W - 1)];
        for (let x = 0; x < W; x++) {
          T[y * W + x] = s / (2 * a + 1);
          s += A[y * W + cl(x + a + 1, W - 1)] - A[y * W + cl(x - a, W - 1)];
        }
      }
    else T.set(A);
    if (!b) return T;
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let i = -b; i <= b; i++) s += T[cl(i, H - 1) * W + x];
      for (let y = 0; y < H; y++) {
        o[y * W + x] = s / (2 * b + 1);
        s += T[cl(y + b + 1, H - 1) * W + x] - T[cl(y - b, H - 1) * W + x];
      }
    }
    return o;
  }
  // What the network is told of a photo, whatever is read in it. Clues of each cell: 0-2 its colour, 3 how light it is between
  // the darkest and the lightest, 4 the same against what is around, 5 the camera's dither, 6-7 its place. Facts (hint): how
  // many cells there are of each brightness, for every colour and for the three together
  function netClues(rgb) {
    const n = CELLS,
      x = new Float32Array(21 * n),
      hint = new Float32Array(168),
      L = new Float32Array(n),
      m = [0, 0, 0],
      s = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      let a = 0,
        b = 0;
      for (let p = 0; p < n; p++) a += rgb[3 * p + c] / 255;
      a /= n;
      for (let p = 0; p < n; p++) b += (rgb[3 * p + c] / 255 - a) ** 2;
      m[c] = a;
      s[c] = Math.sqrt(b / (n - 1));
    }
    const sd = (s[0] + s[1] + s[2]) / 3;
    for (let p = 0; p < n; p++) L[p] = (rgb[3 * p] + rgb[3 * p + 1] + rgb[3 * p + 2]) / 765;
    const ends = (at) => {
      const q = new Float32Array(n / 4);
      let k = 0;
      for (let y = 0; y < NV; y += 2) for (let i = 0; i < NU; i += 2) q[k++] = at(y * NU + i);
      q.sort();
      return [q[Math.floor(0.01 * k)], q[Math.floor(0.99 * k)]];
    };
    const u = windowMean(L, NU, NV, 8, 8),
      v = windowMean(
        L.map((a) => a * a),
        NU,
        NV,
        8,
        8,
      );
    for (let c = 0; c < 4; c++) {
      const at = c < 3 ? (p) => rgb[3 * p + c] / 255 : (p) => L[p],
        [lo, hi] = ends(at);
      for (let p = 0; p < n; p++) {
        const a = at(p),
          z = Math.min(1, Math.max(0, ((a - lo) / (hi - lo + 1e-5) + 0.1) / 1.2)) * 39,
          i = Math.min(38, z | 0);
        hint[c * 40 + i] += 1 - z + i;
        hint[c * 40 + i + 1] += z - i;
        x[c * n + p] = c < 3 ? (a - m[c]) / (s[c] + 0.15 * sd + 1e-5) : (2 * (a - lo)) / (hi - lo + 1e-5) - 1;
      }
      for (let b = 0; b < 40; b++) hint[c * 40 + b] = Math.sqrt((hint[c * 40 + b] / n) * 40) - 0.7;
    }
    for (let p = 0; p < n; p++) {
      const i = p % NU,
        y = (p - i) / NU;
      x[4 * n + p] = (L[p] - u[p]) / (Math.sqrt(Math.max(0, v[p] - u[p] * u[p])) + 0.1 * sd + 1e-5);
      x[5 * n + p] = 2 * (DITHER[(y & 3) * 4 + (i & 3)] / 16 - 0.47);
      x[6 * n + p] = -1 + (2 * i) / (NU - 1);
      x[7 * n + p] = -1 + (2 * y) / (NV - 1);
    }
    return { rgb, L, sd, x, hint };
  }
  // What it is told of a reading, lab. Clues: 8-11 its shade, 12-14 how far its colour is from that of its shade, 15-18 how much
  // lighter it is than the cells of each shade around, 19-20 the lines of the screen, along its row and along its column.
  // Facts: how light each shade is and how much of it there is
  function netReading(F, lab) {
    const n = CELLS,
      { rgb, L, x, hint } = F,
      w = NU / 4,
      h = NV / 4,
      b = w * h,
      N = new Float32Array(4 * b),
      S = new Float32Array(16 * b),
      sd = F.sd + 1e-5;
    for (let p = 0; p < n; p++) {
      const k = lab[p],
        z = (((p / NU) | 0) >> 2) * w + ((p % NU) >> 2);
      N[k * b + z] += 1 / 16;
      for (let c = 0; c < 3; c++) S[(4 * k + c) * b + z] += rgb[3 * p + c] / 4080;
      S[(4 * k + 3) * b + z] += L[p] / 16;
    }
    // colour (and brightness) of each shade over the whole screen; one that is not there takes the place the others give it
    const mean = (A, o) => {
        let s = 0;
        for (let z = o; z < o + b; z++) s += A[z];
        return s / b;
      },
      part = [0, 1, 2, 3].map((k) => mean(N, k * b)),
      G = [0, 1, 2, 3].map((k) => [0, 1, 2, 3].map((c) => mean(S, (4 * k + c) * b) / (part[k] + 1e-6)));
    const W = part.map((v) => v + 1e-6),
      sw = W[0] + W[1] + W[2] + W[3];
    let mk = 0;
    for (let k = 0; k < 4; k++) {
      W[k] /= sw;
      mk += W[k] * k;
    }
    for (let c = 0; c < 4; c++) {
      let mg = 0,
        up = 0,
        dn = 0;
      for (let k = 0; k < 4; k++) mg += W[k] * G[k][c];
      for (let k = 0; k < 4; k++) {
        up += W[k] * (k - mk) * (G[k][c] - mg);
        dn += W[k] * (k - mk) ** 2;
      }
      const t = up / (dn + 0.02);
      for (let k = 0; k < 4; k++) if (part[k] <= 0.003) G[k][c] = mg + t * (k - mk);
    }
    const base = new Float32Array(b);
    for (let k = 0; k < 4; k++) for (let z = 0; z < b; z++) base[z] += S[(4 * k + 3) * b + z] - N[k * b + z] * G[k][3];
    const all = windowMean(base, w, h, 3, 3),
      E = new Float32Array(n);
    for (let k = 0; k < 4; k++) {
      const d = new Float32Array(b),
        g = G[k][3];
      for (let z = 0; z < b; z++) d[z] = S[(4 * k + 3) * b + z] - N[k * b + z] * g;
      const q = windowMean(d, w, h, 3, 3),
        t = windowMean(N.subarray(k * b, (k + 1) * b), w, h, 3, 3);
      for (let z = 0; z < b; z++) q[z] = (q[z] + 0.15 * all[z]) / (t[z] + 0.15) + g;
      for (let y = 0, p = 0; y < NV; y++) {
        const v = Math.max(0, Math.min(h - 1, (y + 0.5) / 4 - 0.5)),
          i = Math.min(h - 2, v | 0),
          fv = v - i;
        for (let a = 0; a < NU; a++, p++) {
          const u = Math.max(0, Math.min(w - 1, (a + 0.5) / 4 - 0.5)),
            j = Math.min(w - 2, u | 0),
            fu = u - j,
            z = i * w + j,
            m = (q[z] * (1 - fu) + q[z + 1] * fu) * (1 - fv) + (q[z + w] * (1 - fu) + q[z + w + 1] * fu) * fv;
          x[(8 + k) * n + p] = (lab[p] === k ? 1 : 0) - 0.25;
          x[(15 + k) * n + p] = (L[p] - m) / sd;
          if (lab[p] === k) E[p] = L[p] - m;
        }
      }
    }
    for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) x[(12 + c) * n + p] = (rgb[3 * p + c] / 255 - G[lab[p]][c]) / sd;
    const r0 = windowMean(E, NU, NV, 20, 0),
      r1 = windowMean(r0, NU, NV, 0, 4),
      c0 = windowMean(E, NU, NV, 0, 20),
      c1 = windowMean(c0, NU, NV, 4, 0);
    for (let p = 0; p < n; p++) {
      x[19 * n + p] = (4 * (r0[p] - r1[p])) / sd;
      x[20 * n + p] = (4 * (c0[p] - c1[p])) / sd;
    }
    const gm = (G[0][3] + G[1][3] + G[2][3] + G[3][3]) / 4;
    for (let k = 0; k < 4; k++) {
      hint[160 + k] = (G[k][3] - gm) / sd;
      hint[164 + k] = part[k] * 2 - 0.5;
    }
    return x;
  }
  // how likely each shade is in each cell (4 numbers per cell), given the photo and what has been read in it
  function netShades(N, F, lab) {
    const n = CELLS,
      y = runNet(N, netReading(F, lab), F.hint),
      P = new Float32Array(4 * n);
    for (let p = 0; p < n; p++) {
      let m = -1e30,
        s = 0;
      for (let k = 0; k < 4; k++) if (y[k * n + p] > m) m = y[k * n + p];
      for (let k = 0; k < 4; k++) s += P[4 * p + k] = Math.exp(y[k * n + p] - m);
      for (let k = 0; k < 4; k++) P[4 * p + k] /= s;
    }
    return P;
  }

  let net = null;
  function toneNet() {
    if (net) return net;
    const bytes = (s) => {
      const b = atob(s),
        a = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
      return a.buffer;
    };
    return (net = loadNet(TONE_NET.layers, new Int8Array(bytes(TONE_NET.weights)), new Float32Array(bytes(TONE_NET.scales))));
  }

  // The network and the light model on the same cells. shades: how likely each shade is, given a reading; mark: the mark the
  // light model gives a reading, and that and how likely the network finds its shades together; turn: the reading the light
  // model works out with the network's hint, and what both say of it; asIs: the same for a reading left as it is. keep: see
  // result in toneModel
  function toneTurns(rgb, known, keep) {
    const o = TUNE.net,
      n = CELLS,
      N = toneNet(),
      F = netClues(rgb),
      shades = (labels) => netShades(N, F, labels);
    const mark = (labels, P) => {
      const m = toneModel(rgb, NU, NV, known);
      m.start(labels);
      m.turns(TUNE.steps.held, true);
      let s = 0,
        c = 0;
      for (let i = 0; i < n; i++)
        if (!known || known[i] > 3) {
          s += Math.max(o.least, Math.log(P[4 * i + labels[i]] + 1e-30));
          c++;
        }
      const light = m.mark();
      return { light, total: light + (o.trust * s) / Math.max(1, c) };
    };
    const read = (m) => {
      const r = m.result(keep),
        apart = m.apart(),
        P = shades(r.raw);
      return Object.assign({ r, apart, P }, mark(r.raw, P));
    };
    const turn = (P) => {
      const first = new Uint8Array(n),
        m = toneModel(
          rgb,
          NU,
          NV,
          known,
          P.map((p) => Math.min(o.most, -Math.log(Math.max(1e-6, p)))),
        );
      for (let i = 0; i < n; i++) for (let k = 1; k < 4; k++) if (P[4 * i + k] > P[4 * i + first[i]]) first[i] = k;
      m.start(first);
      m.turns(TUNE.steps.held, true);
      m.settle(o.settle);
      return read(m);
    };
    const asIs = (labels) => {
      const m = toneModel(rgb, NU, NV, known);
      m.start(labels);
      m.turns(TUNE.steps.held, true);
      return read(m);
    };
    return { shades, mark, turn, asIs };
  }

  // The labels with the areas changed that are better off with the shade next to theirs (see doubtful in toneModel), or null
  // if none is. Once the light has settled around such an area nothing moves it, neither its cells one by one nor their
  // neighbours, so each area is tried whole: it has to be better for the light model, and for both of them together
  function mendAreas(rgb, now, known, both, total) {
    const o = TUNE.net.areas,
      light = (labels) => {
        const m = toneModel(rgb, NU, NV, known);
        m.start(labels);
        m.turns(TUNE.steps.hold, true);
        return m;
      },
      m = light(now),
      list = m.doubtful(o),
      before = m.mark(),
      out = Uint8Array.from(now),
      best = new Map();
    for (const { cells, to } of list) {
      const labels = Uint8Array.from(now);
      for (const i of cells) labels[i] = to;
      if (light(labels).mark() <= before) continue;
      const gain = both.mark(labels, both.shades(labels)).total - total;
      if (gain > Math.max(o.gain, best.get(cells) || 0)) {
        best.set(cells, gain);
        for (const i of cells) out[i] = to;
      }
    }
    return best.size ? out : null;
  }

  // A better reading than now, or null if there is none. The network and the light model take turns, and both mark every
  // reading; then the areas that are a shade off are mended. The rest of the picture is read again only if it is clearly
  // better for it: the light has moved with the area. A reading the light model likes much less than the one there was is
  // never taken, however sure the network is
  function correctTones(rgb, now, known) {
    const o = TUNE.net,
      both = toneTurns(rgb, known);
    let P = both.shades(now),
      best = null;
    const from = both.mark(now, P);
    let top = from.total;
    const take = (s, gain) => {
      if (!(s.total > top + gain && s.light > from.light - o.drop)) return false;
      top = s.total;
      best = Object.assign(s.r, { better: s.total - from.total, apart: s.apart });
      return true;
    };
    for (let t = 0; t < o.rounds; t++) {
      const s = both.turn(P);
      P = s.P;
      take(s, 0);
    }
    for (let t = 0; t < o.areas.rounds; t++) {
      const mended = mendAreas(rgb, best ? best.raw : now, known, both, top);
      if (!mended) break;
      const s = both.asIs(mended),
        taken = take(s, 0);
      if (!take(both.turn(s.P), taken ? o.areas.again : 0) && !taken) break;
    }
    return best;
  }
