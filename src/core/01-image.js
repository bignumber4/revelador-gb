  // ---------------------------------------------------------------- pyramid
  function buildPyramid(rgba, w, h) {
    const levels = [];
    // gray = unweighted channel mean: RGB subpixel stripes of colour LCDs largely cancel out
    const L0 = { k: 0, w, h, rgba, gray: null };
    {
      const g = w * h <= 6e6 ? new Float32Array(w * h) : new Uint8ClampedArray(w * h);
      for (let i = 0, j = 0; i < w * h; i++, j += 4) g[i] = (rgba[j] + rgba[j + 1] + rgba[j + 2]) * (1 / 3);
      L0.gray = g;
    }
    levels.push(L0);
    let cur = L0;
    for (let k = 1; k < 10; k++) {
      const w2 = cur.w >> 1, h2 = cur.h >> 1;
      if (w2 < 48 || h2 < 48) break;
      const src = cur.rgba, W4 = cur.w * 4;
      const rgba2 = new Uint8ClampedArray(w2 * h2 * 4), g2 = new Float32Array(w2 * h2);
      for (let y = 0; y < h2; y++) {
        let a = 2 * y * W4, c = a + W4, o = y * w2 * 4, q = y * w2;
        for (let x = 0; x < w2; x++, a += 8, c += 8, o += 4, q++) {
          const r = (src[a] + src[a + 4] + src[c] + src[c + 4]) * 0.25;
          const g = (src[a + 1] + src[a + 5] + src[c + 1] + src[c + 5]) * 0.25;
          const b = (src[a + 2] + src[a + 6] + src[c + 2] + src[c + 6]) * 0.25;
          rgba2[o] = r; rgba2[o + 1] = g; rgba2[o + 2] = b; rgba2[o + 3] = 255;
          g2[q] = (r + g + b) * (1 / 3);
        }
      }
      cur = { k, w: w2, h: h2, rgba: rgba2, gray: g2 };
      levels.push(cur);
    }
    return levels;
  }

  // bilinear gray sample at level L, coordinates given in full-res pixels
  function sGray(L, X, Y) {
    const s = 1 / (1 << L.k);
    let x = (X + 0.5) * s - 0.5, y = (Y + 0.5) * s - 0.5;
    const w = L.w, h = L.h;
    if (x < 0) x = 0; else if (x > w - 1.0001) x = w - 1.0001;
    if (y < 0) y = 0; else if (y > h - 1.0001) y = h - 1.0001;
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * w + xi, g = L.gray;
    const a = g[i] + (g[i + 1] - g[i]) * fx, b = g[i + w] + (g[i + w + 1] - g[i + w]) * fx;
    return a + (b - a) * fy;
  }
  // bilinear RGB sample into out[o..o+2]
  function sRGB(L, X, Y, out, o) {
    const s = 1 / (1 << L.k);
    let x = (X + 0.5) * s - 0.5, y = (Y + 0.5) * s - 0.5;
    const w = L.w, h = L.h;
    if (x < 0) x = 0; else if (x > w - 1.0001) x = w - 1.0001;
    if (y < 0) y = 0; else if (y > h - 1.0001) y = h - 1.0001;
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, d = L.rgba;
    const i00 = (yi * w + xi) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
    const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    out[o] = d[i00] * w00 + d[i10] * w10 + d[i01] * w01 + d[i11] * w11;
    out[o + 1] = d[i00 + 1] * w00 + d[i10 + 1] * w10 + d[i01 + 1] * w01 + d[i11 + 1] * w11;
    out[o + 2] = d[i00 + 2] * w00 + d[i10 + 2] * w10 + d[i01 + 2] * w01 + d[i11 + 2] * w11;
  }
  function grayLevelFor(pyr, pitch, minPitch) {
    // coarsest level whose pitch stays >= minPitch, among levels having gray
    let best = -1;
    for (let k = 0; k < pyr.length; k++) {
      if (!pyr[k].gray) continue;
      if (best < 0) best = k;
      if (pitch / (1 << k) >= minPitch) best = k;
    }
    return pyr[best];
  }
  function rgbLevelFor(pyr, pitch, minPitch) {
    let best = 0;
    for (let k = 0; k < pyr.length; k++) if (pitch / (1 << k) >= minPitch) best = k;
    return pyr[best];
  }

  // separable box blur with clamped borders, radius r
  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w; let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[row + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / n;
        acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = acc / n;
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  }

