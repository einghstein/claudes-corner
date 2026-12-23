/* Puzzle box: small synthesised sounds. Nothing plays until the first tilt. */
(function () {
  'use strict';
  let ac = null, master = null, rollGain = null, rollFilter = null, on = true;

  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    master = ac.createGain();
    master.gain.value = on ? 0.6 : 0;
    master.connect(ac.destination);
    // rolling: a loop of brownish noise through a low-pass filter, faded in and out
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { b = 0.96 * b + 0.04 * (Math.random() * 2 - 1); d[i] = b * 3.2; }
    const src = ac.createBufferSource();
    src.buffer = buf; src.loop = true;
    rollFilter = ac.createBiquadFilter(); rollFilter.type = 'lowpass'; rollFilter.frequency.value = 400; rollFilter.Q.value = 0.7;
    rollGain = ac.createGain(); rollGain.gain.value = 0;
    src.connect(rollFilter); rollFilter.connect(rollGain); rollGain.connect(master);
    src.start();
    return ac;
  }

  function tone(freq, t, dur, vol, type, glideTo) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(t, dur, vol, freq, q) {
    const n = Math.max(1, Math.round(ac.sampleRate * dur)), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1.5; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t);
  }

  // kind: wall (wood), piece (glass on glass), block (wood on wood), pin (metal), felt
  function knock(kind, strength, delay) {
    if (!ac || !on) return;
    const t = ac.currentTime + (delay || 0), v = Math.min(1, 0.25 + strength);
    if (kind === 'piece') { tone(3100 + Math.random() * 400, t, 0.07, 0.18 * v); tone(5200, t, 0.04, 0.06 * v); }
    else if (kind === 'pin') { tone(2300, t, 0.16, 0.12 * v); tone(3460, t, 0.1, 0.05 * v); }
    else if (kind === 'felt') { noise(t, 0.05, 0.25 * v, 260, 0.8); }
    else if (kind === 'block') { noise(t, 0.06, 0.5 * v, 700, 2); tone(220, t, 0.06, 0.12 * v); }
    else { noise(t, 0.05, 0.45 * v, 1300, 2.5); tone(560 + Math.random() * 60, t, 0.05, 0.1 * v); }
  }

  function drop(good, delay) {
    if (!ac || !on) return;
    const t = ac.currentTime + (delay || 0);
    tone(330, t, 0.16, 0.3, 'sine', 120);
    noise(t, 0.08, 0.35, 500, 1.2);
    if (good) { tone(990, t + 0.12, 0.25, 0.07); tone(1485, t + 0.12, 0.2, 0.03); }
    else { tone(150, t + 0.1, 0.25, 0.12, 'triangle', 110); }
  }

  function roll(level) {
    if (!ac) return;
    const t = ac.currentTime;
    rollGain.gain.setTargetAtTime(on ? Math.min(1, level) * 0.32 : 0, t, 0.025);
    rollFilter.frequency.setTargetAtTime(250 + Math.min(1, level) * 900, t, 0.03);
  }

  // a music-box run up the chord when a box opens
  function chime() {
    if (!ac || !on) return;
    const t = ac.currentTime + 0.05, base = 587.33;
    [0, 4, 7, 12, 16].forEach((st, i) => {
      const f = base * Math.pow(2, st / 12);
      tone(f, t + i * 0.11, 1.4, 0.11);
      tone(f * 3, t + i * 0.11, 0.5, 0.02);
    });
  }

  window.BoxSound = {
    ensure, knock, drop, roll, chime,
    get on() { return on; },
    set on(v) { on = !!v; if (master) master.gain.setTargetAtTime(on ? 0.6 : 0, ac.currentTime, 0.02); if (!on) roll(0); },
  };
})();
