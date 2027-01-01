/* Games box: what every game in it shares. A game is an object handed to Games.add():
     id, name, line        what the lid calls it, and one line about it
     goal, rules, notes    what the panel says (HTML)
     levels                [{ id, name, about }], or none;  tally(book, level) what to say under one
     newTitle, newLabel    other words for "Another one" and "A new one";  record(book) for the case
     word, daily           can a word make one, is there one a day;  dayText(score) what its button says when it's done
     icon(g, w, h, t)      its picture in the box, w by h pixels, t in seconds
     open(host)            gives back the running game:
       start(level, seed)  a new one;  save(), load(state)  carry on another day (load gives false if it can't)
       frame(g, dt, t)     draws a frame;  resize(w, h)
       down, move, up, hover, long(p)   p = { x, y, right, touch }; key(e) gives true if it used it;  close()
       taps: true          for down() of every finger, also while another is still there
   Exposes window.Games. */
(function () {
  'use strict';
  const C = window.Corner, list = [];

  // ------------------------------------------------------------------ sounds, made on the spot; nothing before the first press
  let ac = null, out = null, on = C.store.get('games:sound', true), slideGain = null, slideTone = null;
  function ready() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return on; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return false; }
    out = ac.createGain(); out.gain.value = on ? 0.55 : 0; out.connect(ac.destination);
    return on;
  }
  function tone(f, at, dur, vol, type, to) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(at, dur, vol, f, q, type) {
    const n = Math.max(1, Math.round(ac.sampleRate * dur)), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = ac.createBufferSource(), k = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; k.type = type || 'bandpass'; k.frequency.value = f; k.Q.value = q || 1.2; g.gain.value = vol; s.connect(k); k.connect(g); g.connect(out); s.start(ac.currentTime + at);
  }
  const make = {
    tap() { noise(0, 0.03, 0.35, 1900, 2); },
    wood(v = 0.6) { noise(0, 0.045, 0.6 * v, 1500, 2.2); tone(760 + 90 * Math.random(), 0, 0.05, 0.16 * v); tone(1240, 0, 0.03, 0.08 * v); },
    rubber(v = 0.6) { tone(170, 0, 0.09, 0.4 * v, 'sine', 95); noise(0, 0.04, 0.25 * v, 420, 1.2); },
    thud(v = 0.6) { tone(110, 0, 0.14, 0.45 * v, 'sine', 60); noise(0, 0.07, 0.35 * v, 260, 0.8); },
    plop(v = 0.6) { tone(260 + 80 * Math.random(), 0, 0.13, 0.3 * v, 'sine', 720); noise(0, 0.05, 0.12 * v, 900, 1); },
    splash(v = 0.6) { noise(0, 0.4, 0.5 * v, 900, 0.5); noise(0.03, 0.22, 0.3 * v, 2600, 0.6); tone(190, 0, 0.12, 0.2 * v, 'sine', 90); },
    croak() { for (let i = 0; i < 5; i++) tone(150 + 14 * i, i * 0.035, 0.05, 0.22, 'sawtooth', 120); },
    ring(st = 0, v = 0.6) { const f = 523.25 * Math.pow(2, st / 12); tone(f, 0, 1.1, 0.16 * v); tone(f * 3, 0, 0.35, 0.03 * v); },
    chime() { [0, 4, 7, 12, 16].forEach((s, i) => { const f = 523.25 * Math.pow(2, s / 12); tone(f, 0.04 + i * 0.1, 1.3, 0.11); tone(f * 3, 0.04 + i * 0.1, 0.4, 0.02); }); },
    bad() { tone(170, 0, 0.22, 0.16, 'triangle', 120); },
    tick() { noise(0, 0.02, 0.2, 3200, 3); },
    // thread pulled through cloth, after a while if at says so; out: pulled out again
    thread(v = 0.6, at = 0, out) { noise(at, 0.1, 0.34 * v, out ? 1700 : 2700, 0.9); noise(at + 0.02, 0.05, 0.16 * v, out ? 900 : 5200, 1.4); },
    chalk() { noise(0, 0.05, 0.3, 3600, 3.5); noise(0.035, 0.04, 0.2, 3000, 3.5); },
    clink(v = 0.6) { const f = 2100 + 260 * Math.random(); tone(f, 0, 0.16, 0.07 * v); tone(f * 1.62, 0, 0.09, 0.05 * v); noise(0, 0.018, 0.3 * v, 4200, 2); },
  };
  const sound = { ready, get on() { return on; }, set on(v) { on = !!v; C.store.set('games:sound', on); if (out) out.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.02); if (!on) sound.slide(0); } };
  for (const k of Object.keys(make)) sound[k] = (...a) => { if (ac && on) make[k](...a); };
  // something sliding over wood, for as long as it does: 0 to 1
  sound.slide = v => {
    if (!ac) return;
    if (!slideGain) {
      if (!v) return;
      const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let k = 0; for (let i = 0; i < n; i++) { k = 0.9 * k + 0.1 * (Math.random() * 2 - 1); d[i] = k * 1.6; }
      const s = ac.createBufferSource(); s.buffer = b; s.loop = true; slideTone = ac.createBiquadFilter(); slideTone.type = 'bandpass'; slideTone.Q.value = 0.6; slideGain = ac.createGain(); slideGain.gain.value = 0; s.connect(slideTone); slideTone.connect(slideGain); slideGain.connect(out); s.start();
    }
    slideGain.gain.setTargetAtTime(on ? Math.min(1, v) * 0.3 : 0, ac.currentTime, 0.03); slideTone.frequency.setTargetAtTime(300 + 900 * Math.min(1, v), ac.currentTime, 0.03);
  };

  // ------------------------------------------------------------------ days, times and words
  const today = () => { const d = new Date(), two = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], words = n => WORDS[n] || String(n);

  // ------------------------------------------------------------------ drawing they all need
  // a closed line through points, its corners rounded by r
  function rounded(g, p, r) {
    const n = p.length; g.beginPath();
    for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, k = Math.min(r, la * 0.48, lc * 0.48), x1 = b[0] + (a[0] - b[0]) / la * k, y1 = b[1] + (a[1] - b[1]) / la * k, x2 = b[0] + (c[0] - b[0]) / lc * k, y2 = b[1] + (c[1] - b[1]) / lc * k; if (i) g.lineTo(x1, y1); else g.moveTo(x1, y1); g.quadraticCurveTo(b[0], b[1], x2, y2); }
    g.closePath();
  }
  // wood: long grain along x inside whatever path is set, w by h from x, y
  function wood(g, x, y, w, h, base, seed, scale = 1) {
    const r = C.rng('wood:' + seed), [h0, s0, l0] = base; g.save(); g.clip(); g.fillStyle = `hsl(${h0} ${s0}% ${l0}%)`; g.fillRect(x, y, w, h);
    const n = Math.max(8, Math.round(h / (3.2 * scale)));
    for (let i = 0; i < n; i++) { const yy = y + (i + r()) / n * h, a = r.float(1, 5) * scale, f = r.float(0.004, 0.012) / scale, p = r.float(0, 9), d = r.chance(0.5); g.strokeStyle = `hsla(${h0 + r.float(-4, 4)} ${s0}% ${d ? l0 - r.float(4, 14) : l0 + r.float(3, 9)}% / ${r.float(0.12, 0.4)})`; g.lineWidth = r.float(0.5, 2.4) * scale; g.beginPath(); for (let k = 0; k <= 16; k++) { const xx = x + k / 16 * w; g[k ? 'lineTo' : 'moveTo'](xx, yy + Math.sin(xx * f + p) * a + Math.sin(xx * f * 2.7 + p * 2) * a * 0.4); } g.stroke(); }
    g.restore();
  }

  window.Games = { list, add(g) { list.push(g); }, sound, today, clock, words, rounded, wood };
})();
