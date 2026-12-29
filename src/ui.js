(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const I18 = window.RGBi18n || { t: (k) => k, onChange() {}, get: () => 'es' };
  const t = I18.t;

  // ---------------------------------------------------------------- pixel title
  const GLYPHS = {
    R: ['1110', '1001', '1001', '1110', '1010', '1001', '1001'],
    E: ['1111', '1000', '1000', '1110', '1000', '1000', '1111'],
    V: ['1001', '1001', '1001', '1001', '1001', '0110', '0110'],
    L: ['1000', '1000', '1000', '1000', '1000', '1000', '1111'],
    A: ['0110', '1001', '1001', '1111', '1001', '1001', '1001'],
    D: ['1110', '1001', '1001', '1001', '1001', '1001', '1110'],
    O: ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
    G: ['0111', '1000', '1000', '1011', '1001', '1001', '0111'],
    B: ['1110', '1001', '1001', '1110', '1001', '1001', '1110'],
    ' ': ['00', '00', '00', '00', '00', '00', '00'],
  };
  function drawTitle() {
    const c = $('title');
    const word1 = 'REVELADOR', word2 = 'GB';
    const s = 6, gap = 1;
    const width = (w) => [...w].reduce((a, ch) => a + GLYPHS[ch][0].length + gap, -gap);
    const w1 = width(word1), w2 = width(word2);
    const cols = w1 + 2 + w2 + 2, rows = 7 + 3;
    c.width = cols * s; c.height = rows * s;
    const g = c.getContext('2d');
    // drop shadow row in plastic-deep, letters in ink, "GB" boxed like a cartridge label
    const put = (x, y, col) => { g.fillStyle = col; g.fillRect(x * s, y * s, s, s); };
    let x = 0;
    for (const ch of word1) {
      const gl = GLYPHS[ch];
      gl.forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') { put(x + i + 0.25, y + 1.25, '#B9B8B1'); } }));
      gl.forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') put(x + i, y + 1, '#23252B'); }));
      x += gl[0].length + gap;
    }
    x += 2;
    const bx = x - 1, bw = w2 + 2;
    g.fillStyle = '#A3195B'; g.fillRect(bx * s, 0, bw * s, 9 * s);
    for (const ch of word2) {
      const gl = GLYPHS[ch];
      gl.forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') put(x + i, y + 1, '#FBFBF8'); }));
      x += gl[0].length + gap;
    }
    c.style.width = Math.min(420, cols * 4.2) + 'px';
  }
  drawTitle();

  // ---------------------------------------------------------------- palettes
  const PALETTES = [
    { id: 'gray', name: 'palGray', c: [[255, 255, 255], [170, 170, 170], [85, 85, 85], [0, 0, 0]] },
    { id: 'dmg', name: 'palDmg', c: [[155, 188, 15], [139, 172, 15], [48, 98, 48], [15, 56, 15]] },
    { id: 'pocket', name: 'palPocket', c: [[197, 202, 164], [140, 146, 107], [74, 81, 56], [24, 24, 24]] },
    { id: 'orig', name: 'palOrig', c: null },
  ];

  // ---------------------------------------------------------------- state
  const S = {
    srcCanvas: null, w: 0, h: 0, scale: 1, // processing image
    res: null, view: 'photo', pal: 'gray', doubt: false, invert: false, busy: false,
    worker: null, workerOk: false, mainState: null,
    quad: null, active: 0,
    // texts that depend on state are kept as keys so a language switch can redraw them
    srcText: '', detKey: '', msg: null, busyKey: '', noteKey: 'shareNote', noteWarn: false,
  };

  // ---------------------------------------------------------------- worker (falls back to main thread)
  function makeWorker() {
    try {
      const core = $('gbx-core').textContent, handler = $('gbx-worker').textContent;
      const url = URL.createObjectURL(new Blob([core, '\n', handler], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = (e) => onWorker(e.data);
      w.onerror = () => { S.workerOk = false; };
      S.workerOk = true;
      return w;
    } catch (err) { S.workerOk = false; return null; }
  }
  S.worker = makeWorker();

  // main-thread emulation of the worker protocol
  const local = { st: null };
  function runLocal(m) {
    const post = (d) => setTimeout(() => onWorker(d), 0);
    try {
      if (m.cmd === 'process') {
        local.st = { rgba: new Uint8ClampedArray(m.buf), w: m.w, h: m.h, state: null };
        const r = window.GBX.process(local.st.rgba, m.w, m.h, {});
        if (!r.ok) return post({ type: 'result', ok: false, reason: r.reason });
        local.st.state = r.state;
        post(Object.assign({ type: 'result', ok: true }, r, { state: undefined }));
      } else if (m.cmd === 'nudge') {
        const r = window.GBX.nudge(local.st.state, m.dx, m.dy);
        post(Object.assign({ type: 'update', hasPhoto: local.st.state.hasPhoto, mode: local.st.state.hasPhoto ? 'photo' : 'screen' }, r));
      } else if (m.cmd === 'rotate') {
        const r = window.GBX.rotateScreen(local.st.state);
        post(Object.assign({ type: 'update', hasPhoto: local.st.state.hasPhoto, mode: local.st.state.hasPhoto ? 'photo' : 'screen' }, r));
      } else if (m.cmd === 'corners') {
        const r = window.GBX.processWithCorners(local.st.rgba, local.st.w, local.st.h, m.quad, {}, local.st.state ? local.st.state.pyr : null);
        local.st.state = r.state;
        post(Object.assign({ type: 'result', ok: true, manual: true }, r, { state: undefined }));
      }
    } catch (err) { post({ type: 'error', message: String(err.message || err) }); }
  }
  function send(m, transfer) {
    if (S.worker && S.workerOk) {
      try { S.worker.postMessage(m, transfer || []); return; } catch (err) { S.workerOk = false; }
    }
    runLocal(m);
  }

  // ---------------------------------------------------------------- UI helpers
  const STEPS = { pyramid: ['stepPyramid', 15], lattice: ['stepLattice', 30], placement: ['stepPlacement', 70], classify: ['stepClassify', 85] };
  function setBusy(on, key, pct) {
    S.busy = on;
    $('busy').hidden = !on;
    if (key) { S.busyKey = key; $('busy-text').textContent = t(key); }
    if (pct != null) $('busy-bar').style.width = pct + '%';
    for (const id of ['cam', 'gal']) $(id).disabled = on;
    for (const b of document.querySelectorAll('.dpad button, #rotate, #share, #download, #open-editor, #ed-apply')) b.disabled = on;
  }
  function message(key, warn, arg) {
    S.msg = key ? { key, warn: !!warn, arg } : null;
    const m = $('msg');
    m.hidden = !key; m.textContent = key ? t(key, arg) : ''; m.classList.toggle('warn', !!warn);
  }
  function setDet(key) { S.detKey = key || ''; $('det-info').textContent = key ? t(key) : ''; }
  // a reading that should be retaken: why, and how to take a better photo
  function retake(key) {
    S.retake = key || null;
    $('retake').hidden = !key;
    $('retake-why').textContent = key ? t(key) : '';
    if (key) message(null);
  }

  // ---------------------------------------------------------------- loading
  async function loadFile(file) {
    if (!file) return;
    message(null);
    retake(null);
    $('out').hidden = true; $('editor').hidden = true;
    setBusy(true, 'opening', 5);
    let bmp = null;
    try {
      if (window.createImageBitmap) bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (err) { bmp = null; }
    if (!bmp) {
      bmp = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('img'));
        img.src = URL.createObjectURL(file);
      }).catch(() => null);
    }
    if (!bmp) { setBusy(false); message('openFailed', true); return; }
    const W0 = bmp.width || bmp.naturalWidth, H0 = bmp.height || bmp.naturalHeight;
    const maxPx = 12.6e6, sc = Math.min(1, Math.sqrt(maxPx / (W0 * H0)));
    const w = Math.max(1, Math.round(W0 * sc)), h = Math.max(1, Math.round(H0 * sc));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    S.srcCanvas = c; S.w = w; S.h = h; S.res = null; S.quad = null;
    S.srcText = `${W0} × ${H0} px`;
    $('src-info').textContent = S.srcText;
    setDet('');
    $('empty').hidden = true;
    $('preview').hidden = false;
    drawPreview();
    const data = g.getImageData(0, 0, w, h);
    setBusy(true, STEPS.pyramid[0], STEPS.pyramid[1]);
    send({ cmd: 'process', buf: data.data.buffer, w, h }, [data.data.buffer]);
  }
  $('cam').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
  $('gal').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });

  // ---------------------------------------------------------------- worker replies
  function onWorker(d) {
    if (d.type === 'progress') { const s = STEPS[d.step]; if (s) setBusy(true, s[0], s[1]); return; }
    if (d.type === 'error') { setBusy(false); message('processFailed', true, d.message); $('out').hidden = !S.res; return; }
    if (d.type === 'result' && !d.ok) {
      setBusy(false);
      S.res = null;
      setDet('noGrid');
      retake('noGridMsg');
      openEditor();
      return;
    }
    setBusy(true, 'printing', 100);
    const first = d.type === 'result';
    S.res = Object.assign(S.res || {}, d);
    if (first) S.view = d.hasPhoto ? 'photo' : 'full';
    setBusy(false);
    $('out').hidden = false;
    renderAll(first);
    if (first) {
      const q = d.quality || {};
      retake(null);
      if (q.screenEdges) retake('edgesMsg');
      else if (q.weakGrid) retake('weakGridMsg');
      else if (!d.hasPhoto) message('noAlbum', false);
      else if (q.lowConfidence > 0.08) message('doubtMsg', true);
      else message(null);
    }
  }

  // ---------------------------------------------------------------- drawing
  function drawPreview() {
    const cv = $('preview');
    if (!S.srcCanvas) return;
    const box = $('screen').clientWidth || 360;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(box * dpr), H = Math.round(W * S.h / S.w);
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(S.srcCanvas, 0, 0, W, H);
    const r = S.res;
    if (!r || !r.corners) return;
    const k = W / S.w;
    const poly = (pts, color, width) => {
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k)));
      g.closePath(); g.lineWidth = width; g.strokeStyle = color; g.stroke();
    };
    poly(r.corners.screen, 'rgba(255,255,255,.9)', 3 * dpr);
    poly(r.corners.screen, '#A3195B', 1.5 * dpr);
    if (r.hasPhoto) { poly(r.corners.photo, 'rgba(255,255,255,.9)', 3 * dpr); poly(r.corners.photo, '#2F5DC8', 1.5 * dpr); }
  }

  function paletteColors() {
    const p = PALETTES.find((x) => x.id === S.pal);
    if (p.c) return p.c;
    const m = (S.res && S.res.palette) || PALETTES[0].c;
    return m.map((c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v)))));
  }
  function currentImage() {
    const r = S.res;
    const photo = S.view === 'photo' && r.hasPhoto;
    const w = photo ? 128 : 160, h = photo ? 112 : 144;
    const lab = photo ? r.photoLabels : r.labels;
    const conf = r.conf;
    const pal = paletteColors();
    const img = new ImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, c = pal[S.invert ? 3 - lab[k] : lab[k]];
      const o = k * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      if (S.doubt) {
        const ci = photo ? (j + 16) * 160 + i + 16 : k;
        if (conf[ci] < 0.5) { img.data[o] = 255; img.data[o + 1] = 0; img.data[o + 2] = 128; }
      }
    }
    return img;
  }
  function renderResult(animate) {
    const img = currentImage();
    const cv = $('result');
    cv.width = img.width; cv.height = img.height;
    cv.getContext('2d').putImageData(img, 0, 0);
    $('cap-size').textContent = t('sizePx', img.width, img.height);
    const q = S.res.quality;
    if (q) {
      const lc = q.lowConfidence || 0;
      $('cap-quality').textContent = t(lc < 0.03 ? 'qClean' : lc < 0.08 ? 'qGood' : 'qDoubt');
    }
    if (animate) {
      const p = $('paper');
      p.classList.remove('printing'); void p.offsetWidth; p.classList.add('printing');
    }
  }
  function renderControls() {
    const r = S.res;
    $('view-row').hidden = !r.hasPhoto;
    $('v-photo').setAttribute('aria-pressed', String(S.view === 'photo'));
    $('v-full').setAttribute('aria-pressed', String(S.view !== 'photo'));
    const box = $('swatches');
    box.innerHTML = '';
    for (const p of PALETTES) {
      const cols = p.c || ((r.palette) || PALETTES[0].c).map((c) => c.map((v) => Math.round(v)));
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sw'; b.setAttribute('aria-pressed', String(S.pal === p.id));
      b.innerHTML = '<span class="chips">' + cols.map((c) => `<i style="background:rgb(${c.join(',')})"></i>`).join('') + '</span>';
      b.append(t(p.name));
      b.addEventListener('click', () => { S.pal = p.id; renderControls(); renderResult(false); });
      box.appendChild(b);
    }
    setDet(r.hasPhoto ? 'albumFound' : 'viewFull');
  }
  function renderAll(animate) { renderControls(); renderResult(animate); drawPreview(); }

  $('v-photo').addEventListener('click', () => { S.view = 'photo'; renderControls(); renderResult(false); });
  $('v-full').addEventListener('click', () => { S.view = 'full'; renderControls(); renderResult(false); });
  $('doubt').addEventListener('change', (e) => { S.doubt = e.target.checked; renderResult(false); });
  $('invert').addEventListener('change', (e) => { S.invert = e.target.checked; renderResult(false); });
  // The arrows move the picture at once. Reading it again takes a few seconds, so that waits until no more presses come.
  let move = null;
  function moveBy(dx, dy) {
    const { labels, conf, photoLabels } = S.res;
    if (!move) move = { dx: 0, dy: 0, labels, conf, photoLabels };
    move.dx += dx; move.dy += dy;
    if (!move.dx && !move.dy) return Object.assign(S.res, { labels: move.labels, conf: move.conf, photoLabels: move.photoLabels });
    // the cells that come in are not known yet: a copy of the nearest one, until the new reading
    const within = (v, max) => Math.min(max, Math.max(0, v));
    const moved = (a) => a.map((_, i) => a[within(Math.floor(i / 160) + move.dy, 143) * 160 + within((i % 160) + move.dx, 159)]);
    const full = moved(move.labels);
    return Object.assign(S.res, { labels: full, conf: moved(move.conf), photoLabels: photoLabels.map((_, i) => full[(Math.floor(i / 128) + 16) * 160 + (i % 128) + 16]) });
  }
  function readMoved() {
    const { dx, dy } = move;
    move = null;
    if (!S.res || S.busy) return;
    if (!dx && !dy) { setBusy(false); return; }
    setBusy(true, 'moving', 60);
    send({ cmd: 'nudge', dx, dy });
  }
  for (const b of document.querySelectorAll('.dpad button[data-d]')) {
    b.addEventListener('click', () => {
      if (!S.res || S.busy) return;
      if (move) clearTimeout(move.timer);
      moveBy(...b.dataset.d.split(',').map(Number));
      move.timer = setTimeout(readMoved, 700);
      for (const o of document.querySelectorAll('#rotate, #share, #download, #open-editor')) o.disabled = true;
      renderResult(false);
    });
  }
  $('rotate').addEventListener('click', () => { if (!S.res || S.busy) return; setBusy(true, 'rotating', 60); send({ cmd: 'rotate' }); });
  window.addEventListener('resize', () => { drawPreview(); if (!$('editor').hidden) drawEditor(); });

  // ---------------------------------------------------------------- export
  function fileName() {
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    return `gbcamera-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`;
  }
  function exportBlob() {
    const keep = S.doubt; S.doubt = false;
    const img = currentImage(); S.doubt = keep;
    const k = Number($('scale').value) || 1;
    const c = document.createElement('canvas');
    c.width = img.width * k; c.height = img.height * k;
    const g = c.getContext('2d');
    if (k === 1) g.putImageData(img, 0, 0);
    else {
      const tc = document.createElement('canvas'); tc.width = img.width; tc.height = img.height;
      tc.getContext('2d').putImageData(img, 0, 0);
      g.imageSmoothingEnabled = false;
      g.drawImage(tc, 0, 0, c.width, c.height);
    }
    return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // Inside Claude's artifact viewer the page runs sandboxed: <a download> and Web Share are
  // refused there, so the file goes through the viewer's `downloads` capability instead
  // (a confirmation, then the browser download or the phone's share sheet).
  // Opened as a plain HTML file there is no window.claude and nothing changes.
  let saverP = null, saver = null;
  function exportNote(key, warn) {
    S.noteKey = key; S.noteWarn = !!warn;
    const n = $('share-note');
    n.textContent = t(key); n.classList.toggle('warn', !!warn);
  }
  function renderDownloadLabel() { $('download').textContent = t(saver ? 'savePng' : 'downloadPng'); }
  function saveUnavailable() {
    saver = null;
    $('export').hidden = true;
    exportNote('saveUnavailable', true);
  }
  function applySaveMode() {
    if (saver) {
      $('share').hidden = true;
      const b = $('download');
      renderDownloadLabel(); b.classList.add('primary');
      $('export').classList.add('solo');
    } else if (window.self !== window.top) {
      saveUnavailable(); // inside Claude's viewer without the capability: a plain download would do nothing
    }
  }
  function getSaver() {
    if (!saverP && window.claude && typeof window.claude.use === 'function') {
      saverP = Promise.resolve()
        .then(() => window.claude.use('downloads'))
        .then((ns) => { saver = ns || null; }, () => { saver = null; })
        .then(applySaveMode);
    }
    return saverP || Promise.resolve();
  }
  async function saveInClaude(blob, name) {
    try {
      await saver.save({ filename: name, data: blob });
      if (S.noteWarn) exportNote('shareNote', false);
    } catch (err) {
      const code = err && err.code;
      if (code === 'declined') return;
      if (code === 'rate_limited') { exportNote('saveBusy', true); return; }
      if (code === 'too_large') { exportNote('saveTooLarge', true); return; }
      if (code === 'bad_request' || code === 'transform_error') { exportNote('saveFailed', true); return; }
      saveUnavailable(); // host_unavailable, unavailable and any other code
    }
  }
  getSaver();
  window.addEventListener('load', () => { getSaver(); });

  $('download').addEventListener('click', async () => {
    if (!S.res) return;
    const blob = await exportBlob(), name = fileName();
    await getSaver();
    if (saver) { saveInClaude(blob, name); return; }
    download(blob, name);
  });
  $('share').addEventListener('click', async () => {
    if (!S.res) return;
    const blob = await exportBlob(), name = fileName();
    await getSaver();
    if (saver) { saveInClaude(blob, name); return; }
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: t('shareTitle') }); }
      catch (err) { if (err && err.name !== 'AbortError') download(blob, name); }
    } else {
      download(blob, name);
      exportNote('shareFallback', false);
    }
  });

  // ---------------------------------------------------------------- manual corners editor
  const CORNER_KEYS = ['cornerTL', 'cornerTR', 'cornerBR', 'cornerBL'];
  function renderActiveCorner() { $('ed-active').textContent = t('activeCorner', t(CORNER_KEYS[S.active] || CORNER_KEYS[0])); }
  const ed = { k: 1, drag: null };
  function defaultQuad() {
    if (S.res && S.res.corners) return S.res.corners.screen.map((p) => p.slice());
    const w = S.w, h = S.h, s = Math.min(w, h) * 0.6, cx = w / 2, cy = h / 2, hw = s / 2, hh = s * 144 / 320;
    return [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]];
  }
  function openEditor() {
    if (!S.srcCanvas) return;
    S.quad = defaultQuad(); S.active = 0;
    $('editor').hidden = false;
    drawEditor();
    renderActiveCorner();
    $('editor').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  $('open-editor').addEventListener('click', openEditor);
  $('ed-cancel').addEventListener('click', () => { $('editor').hidden = true; $('loupe').hidden = true; });
  $('ed-apply').addEventListener('click', () => {
    if (!S.quad || S.busy) return;
    $('editor').hidden = true; $('loupe').hidden = true;
    setBusy(true, 'readingCorners', 50);
    send({ cmd: 'corners', quad: S.quad });
  });
  function drawEditor() {
    const cv = $('edit');
    const box = $('stage').clientWidth || 360;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(box * dpr), H = Math.round(W * S.h / S.w);
    cv.width = W; cv.height = H;
    ed.k = W / S.w;
    const g = cv.getContext('2d');
    g.drawImage(S.srcCanvas, 0, 0, W, H);
    const q = S.quad.map((p) => [p[0] * ed.k, p[1] * ed.k]);
    g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
    g.lineWidth = 1.5 * dpr; g.strokeStyle = '#A3195B'; g.stroke();
    q.forEach((p, i) => {
      const r = (i === S.active ? 13 : 9) * dpr;
      g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2);
      g.fillStyle = i === S.active ? 'rgba(163,25,91,.35)' : 'rgba(255,255,255,.25)'; g.fill();
      g.lineWidth = 2 * dpr; g.strokeStyle = i === S.active ? '#A3195B' : '#fff'; g.stroke();
      g.beginPath(); g.moveTo(p[0] - r * 0.6, p[1]); g.lineTo(p[0] + r * 0.6, p[1]); g.moveTo(p[0], p[1] - r * 0.6); g.lineTo(p[0], p[1] + r * 0.6);
      g.lineWidth = 1 * dpr; g.strokeStyle = '#fff'; g.stroke();
    });
  }
  function drawLoupe() {
    const L = $('loupe'), g = L.getContext('2d');
    const p = S.quad[S.active];
    // show about 10 Game Boy pixels around the corner, whatever the photo resolution
    const q = S.quad, cell = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 160;
    const size = Math.max(16, 10 * cell);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#000'; g.fillRect(0, 0, L.width, L.height);
    g.drawImage(S.srcCanvas, p[0] - size / 2, p[1] - size / 2, size, size, 0, 0, L.width, L.height);
    g.strokeStyle = '#A3195B'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(L.width / 2, 0); g.lineTo(L.width / 2, L.height); g.moveTo(0, L.height / 2); g.lineTo(L.width, L.height / 2); g.stroke();
    // keep the loupe on the side away from the active corner
    const left = p[0] * ed.k / ($('edit').width) > 0.5;
    L.style.left = left ? '8px' : 'auto'; L.style.right = left ? 'auto' : '8px';
    L.hidden = false;
  }
  function stagePoint(e) {
    const cv = $('edit'), rc = cv.getBoundingClientRect();
    return [(e.clientX - rc.left) * (cv.width / rc.width) / ed.k, (e.clientY - rc.top) * (cv.height / rc.height) / ed.k];
  }
  const edit = $('edit');
  edit.addEventListener('pointerdown', (e) => {
    const p = stagePoint(e);
    let best = 0, bd = 1e18;
    S.quad.forEach((q, i) => { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < bd) { bd = d; best = i; } });
    S.active = best;
    renderActiveCorner();
    ed.drag = { id: e.pointerId, start: p, orig: S.quad[best].slice() };
    edit.setPointerCapture(e.pointerId);
    drawEditor(); drawLoupe();
    e.preventDefault();
  });
  edit.addEventListener('pointermove', (e) => {
    if (!ed.drag || e.pointerId !== ed.drag.id) return;
    const p = stagePoint(e);
    // relative drag: the corner follows the finger's movement without jumping under it
    S.quad[S.active] = [
      Math.max(0, Math.min(S.w - 1, ed.drag.orig[0] + (p[0] - ed.drag.start[0]))),
      Math.max(0, Math.min(S.h - 1, ed.drag.orig[1] + (p[1] - ed.drag.start[1]))),
    ];
    drawEditor(); drawLoupe();
    e.preventDefault();
  });
  const endDrag = (e) => { if (ed.drag && e.pointerId === ed.drag.id) { ed.drag = null; setTimeout(() => { if (!ed.drag) $('loupe').hidden = true; }, 900); } };
  edit.addEventListener('pointerup', endDrag);
  edit.addEventListener('pointercancel', endDrag);
  for (const b of document.querySelectorAll('.dpad button[data-e]')) {
    b.addEventListener('click', () => {
      if (!S.quad) return;
      const [dx, dy] = b.dataset.e.split(',').map(Number);
      const step = Math.max(1, (S.res && S.res.pitch ? S.res.pitch : 8) / 4);
      const q = S.quad[S.active];
      S.quad[S.active] = [q[0] + dx * step, q[1] + dy * step];
      drawEditor(); drawLoupe();
    });
  }

  // ---------------------------------------------------------------- language
  // redraw the texts that depend on state (the i18n script has already translated the static ones)
  function refreshTexts() {
    $('src-info').textContent = S.srcText || t('noPhoto');
    $('det-info').textContent = S.detKey ? t(S.detKey) : '';
    if (S.msg) message(S.msg.key, S.msg.warn, S.msg.arg);
    if (S.retake) retake(S.retake);
    if (S.busyKey) $('busy-text').textContent = t(S.busyKey);
    exportNote(S.noteKey, S.noteWarn);
    renderDownloadLabel();
    renderActiveCorner();
    if (S.res) { renderControls(); renderResult(false); }
  }
  I18.onChange(refreshTexts);
  refreshTexts();
})();
