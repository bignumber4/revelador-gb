let st = null;
function pack(r, extra) {
  const o = Object.assign({ labels: r.labels, photoLabels: r.photoLabels, conf: r.conf, palette: r.palette, corners: r.corners }, extra || {});
  return o;
}
function info() {
  const s = st.state;
  return { hasPhoto: s.hasPhoto, mode: s.hasPhoto ? 'photo' : 'screen', inverted: s.inverted };
}
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.cmd === 'process') {
      st = { rgba: new Uint8ClampedArray(m.buf), w: m.w, h: m.h, state: null };
      const res = GBX.process(st.rgba, m.w, m.h, { progress: (step) => self.postMessage({ type: 'progress', step }) });
      if (!res.ok) { self.postMessage({ type: 'result', ok: false, reason: res.reason }); return; }
      st.state = res.state;
      self.postMessage(Object.assign({ type: 'result', ok: true }, pack(res, { hasPhoto: res.hasPhoto, mode: res.mode, inverted: res.inverted, quality: res.quality, timings: res.timings, pitch: res.pitch })));
    } else if (m.cmd === 'nudge' && st && st.state) {
      const r = GBX.nudge(st.state, m.dx, m.dy);
      self.postMessage(Object.assign({ type: 'update' }, pack(r, info())));
    } else if (m.cmd === 'rotate' && st && st.state) {
      const r = GBX.rotateScreen(st.state);
      self.postMessage(Object.assign({ type: 'update' }, pack(r, info())));
    } else if (m.cmd === 'corners' && st) {
      const r = GBX.processWithCorners(st.rgba, st.w, st.h, m.quad, {}, st.state ? st.state.pyr : null);
      st.state = r.state;
      self.postMessage(Object.assign({ type: 'result', ok: true, manual: true }, pack(r, { hasPhoto: r.hasPhoto, mode: r.mode, inverted: r.inverted, quality: r.quality, pitch: r.pitch })));
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: String((err && err.message) || err) });
  }
};
