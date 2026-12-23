/* Radio: the sound. Every station plays into its own bus; all of them pass through one receiver
   (band-limited like a small speaker, a little overdriven like a valve, with a boxy cabinet),
   and between stations there is hiss, crackle and a faint whistle. */
(function () {
  'use strict';
  const C = window.Corner;
  let ctx = null, rx, lp, vol, comp, noiseBuf, crackleBuf, staticGain, crackleGain, whistle, whistleGain, humGain;
  let started = false, isOn = false, volume = 0.6, offTimer = 0, out = null, muted = false;
  const plucks = new Map();
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'playback' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return null; } }
    // the receiver: in -> band limit -> drive -> valve -> cabinet -> volume -> limiter -> out
    rx = ctx.createGain();
    const hp = biquad('highpass', 115, 0.7);
    lp = biquad('lowpass', 4200, 0.8);
    const drive = ctx.createGain(); drive.gain.value = 1.5;
    const valve = ctx.createWaveShaper(); valve.curve = softClip(1.1); valve.oversample = '2x';
    const trim = ctx.createGain(); trim.gain.value = 0.75;
    const body = biquad('peaking', 260, 1.0); body.gain.value = 4;
    const honk = biquad('peaking', 1900, 1.2); honk.gain.value = 3;
    vol = ctx.createGain(); vol.gain.value = 0;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    out = ctx.createGain(); out.gain.value = muted ? 0 : 1;
    rx.connect(hp).connect(lp).connect(drive).connect(valve).connect(trim).connect(body).connect(honk).connect(vol).connect(comp).connect(out).connect(ctx.destination);
    // static: hiss and crackle, always running, faded in and out by the tuning
    noiseBuf = makeNoise(2.5);
    crackleBuf = makeCrackle(3.7);
    const hiss = ctx.createBufferSource(); hiss.buffer = noiseBuf; hiss.loop = true;
    const hissBand = biquad('bandpass', 1500, 0.45);
    staticGain = ctx.createGain(); staticGain.gain.value = 0;
    hiss.connect(hissBand).connect(staticGain).connect(rx);
    const crackle = ctx.createBufferSource(); crackle.buffer = crackleBuf; crackle.loop = true;
    crackleGain = ctx.createGain(); crackleGain.gain.value = 0;
    crackle.connect(crackleGain).connect(rx);
    whistle = ctx.createOscillator(); whistle.type = 'sine'; whistle.frequency.value = 600;
    whistleGain = ctx.createGain(); whistleGain.gain.value = 0;
    whistle.connect(whistleGain).connect(rx);
    // mains hum from the power supply: very quiet, and not on the volume control
    const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 50;
    const humLp = biquad('lowpass', 220, 0.5);
    humGain = ctx.createGain(); humGain.gain.value = 0;
    hum.connect(humLp).connect(humGain).connect(comp);
    hiss.start(); crackle.start(); whistle.start(); hum.start();
    started = true;
    return ctx;
  }

  function biquad(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  function softClip(k) {
    const n = 2048, c = new Float32Array(n), t = Math.tanh(k);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / t; }
    return c;
  }
  function makeNoise(secs) {
    const len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    const r = C.rng('radio:noise');
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    return b;
  }
  // mostly silence, with sparse clicks and pops of every size
  function makeCrackle(secs) {
    const sr = ctx.sampleRate, len = Math.floor(sr * secs), b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    const r = C.rng('radio:crackle');
    const pops = Math.floor(secs * 26);
    for (let k = 0; k < pops; k++) {
      const at = Math.floor(r() * len), amp = Math.pow(r(), 2.2) * 0.9 * (r() < 0.5 ? -1 : 1), dur = Math.floor(sr * (0.0006 + r() * 0.004));
      for (let i = 0; i < dur && at + i < len; i++) d[at + i] += amp * Math.exp(-i / (dur * 0.3)) * (i % 2 ? -0.6 : 1);
    }
    return b;
  }

  // ------------------------------------------------------------------ building blocks
  function osc(type, f, t, end) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end); return o; }
  // a percussive envelope: up in `a` seconds, then dying away over about `d` seconds
  function hit(dest, peak, t, a, d) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0, t + a, d / 5);
    g.connect(dest);
    return g;
  }
  function partial(dest, type, f, t, peak, a, d) { osc(type, f, t, t + a + d * 1.3).connect(hit(dest, peak, t, a, d)); }

  const INST = {
    bell(dest, f, t, v) {
      const end = t + 2.8, car = osc('sine', f, t, end), mod = osc('sine', f * 3.5, t, end), idx = ctx.createGain();
      idx.gain.setValueAtTime(f * 1.9 * v, t);
      idx.gain.setTargetAtTime(f * 0.08, t, 0.35);
      mod.connect(idx).connect(car.frequency);
      car.connect(hit(dest, 0.15 * v, t, 0.003, 2.4));
      partial(dest, 'sine', f * 2.01, t, 0.035 * v, 0.002, 0.9);
    },
    glass(dest, f, t, v) {
      partial(dest, 'sine', f, t, 0.13 * v, 0.002, 2.8);
      partial(dest, 'sine', f * 2.76, t, 0.04 * v, 0.001, 1.1);
      partial(dest, 'sine', f * 5.4, t, 0.016 * v, 0.001, 0.45);
    },
    marimba(dest, f, t, v) {
      partial(dest, 'sine', f, t, 0.24 * v, 0.002, 0.6);
      partial(dest, 'sine', f * 3.93, t, 0.07 * v, 0.001, 0.1);
      partial(dest, 'triangle', f * 9.2, t, 0.012 * v, 0.0005, 0.02);
    },
    wood(dest, f, t, v) {
      const o = osc('triangle', f * 1.08, t, t + 0.3);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.025);
      o.connect(hit(dest, 0.22 * v, t, 0.001, 0.17));
      partial(dest, 'sine', f * 2.7, t, 0.07 * v, 0.001, 0.05);
    },
    pluck(dest, f, t, v, m) {
      const p = pluckBuf(m), src = ctx.createBufferSource();
      src.buffer = p.buf; src.playbackRate.value = p.rate;
      const g = ctx.createGain(); g.gain.value = 0.32 * v;
      src.connect(g).connect(dest);
      src.start(t);
    },
  };

  // Karplus-Strong plucked string, rendered once per note
  function pluckBuf(m) {
    let p = plucks.get(m);
    if (p) return p;
    const sr = ctx.sampleRate, f = mtof(m), N = Math.max(2, Math.round(sr / f - 0.5));
    const T = 1.0 + 0.7 * Math.min(1, Math.max(0, (72 - m) / 24)); // low strings ring longer
    const loss = Math.min(0.9995, Math.exp(-4.6 / (T * f)) / Math.cos(Math.PI * f / sr));
    const len = Math.floor(sr * (T + 0.3)), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), ring = new Float32Array(N);
    const r = C.rng('radio:pluck:' + m);
    for (let i = 0; i < N; i++) ring[i] = r() * 2 - 1;
    for (let pass = 0; pass < 2; pass++) { let prev = ring[N - 1]; for (let i = 0; i < N; i++) { const v = ring[i]; ring[i] = 0.5 * (v + prev); prev = v; } }
    let mean = 0;
    for (let i = 0; i < N; i++) mean += ring[i];
    mean /= N;
    for (let i = 0; i < N; i++) ring[i] -= mean;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const nx = idx + 1 === N ? 0 : idx + 1, a = ring[idx];
      d[i] = a;
      ring[idx] = loss * 0.5 * (a + ring[nx]);
      idx = nx;
    }
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    p = { buf, rate: f * (N + 0.5) / sr };
    plucks.set(m, p);
    return p;
  }

  function bass(dest, m, t, dur, v) {
    const f = mtof(m), end = t + dur + 0.5;
    const f1 = biquad('lowpass', 650, 0.6), g = ctx.createGain();
    osc('triangle', f, t, end).connect(f1);
    const sub = osc('sine', f, t, end), sg = ctx.createGain(); sg.gain.value = 0.6;
    sub.connect(sg).connect(f1);
    f1.connect(g).connect(dest);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2 * v, t + 0.012);
    g.gain.setTargetAtTime(0.11 * v, t + 0.012, 0.09);
    g.gain.setTargetAtTime(0, t + dur, 0.06);
  }

  function pad(dest, ms, t, dur) {
    const end = t + dur + 2, f1 = biquad('lowpass', 950, 0.3), g = ctx.createGain();
    for (const m of ms) for (const cents of [-7, 6]) {
      const o = osc('sawtooth', mtof(m), t, end);
      o.detune.value = cents;
      o.connect(f1);
    }
    f1.connect(g).connect(dest);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.028, t + 0.9);
    g.gain.setTargetAtTime(0, t + dur, 0.4);
  }

  function noiseHit(dest, type, f, q, peak, t, d) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const fl = biquad(type, f, q);
    src.connect(fl).connect(hit(dest, peak, t, 0.001, d));
    src.start(t, Math.random() * 2); src.stop(t + d * 1.4 + 0.02);
  }
  const DRUM = {
    kick(dest, t) {
      const o = osc('sine', 150, t, t + 0.5);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
      o.connect(hit(dest, 0.5, t, 0.002, 0.32));
    },
    hat(dest, t) { noiseHit(dest, 'highpass', 5800, 0.7, 0.09, t, 0.06); },
    snare(dest, t) { noiseHit(dest, 'bandpass', 1700, 0.7, 0.22, t, 0.2); partial(dest, 'triangle', 185, t, 0.12, 0.001, 0.12); },
  };

  function crackle(dest, t) {
    for (let k = 0; k < 7; k++) noiseHit(dest, 'highpass', 900, 0.5, 0.1 + Math.random() * 0.3, t + Math.random() * 0.3, 0.004 + Math.random() * 0.01);
  }

  // ------------------------------------------------------------------ the public side
  function bus() { const g = ctx.createGain(); g.gain.value = 0; g.connect(rx); return g; }
  function level(b, v) { b.gain.setTargetAtTime(v, ctx.currentTime, 0.04); }

  // play one step of a station at audio time t
  function play(b, ev, t, st) {
    const d = st.def, sd = st.stepDur;
    t = Math.max(t, ctx.currentTime + 0.01);
    for (const n of ev.notes) {
      const jt = t + Math.random() * 0.006, v = n.vel * (0.92 + Math.random() * 0.16);
      if (d.lead === 'pluck') INST.pluck(b, mtof(n.midi), jt, v, n.midi);
      else INST[d.lead](b, mtof(n.midi), jt, v);
    }
    for (const k of ev.drums) DRUM[k](b, t);
    if (ev.bass != null) bass(b, ev.bass, t, sd * st.bar * (d.drums ? 0.45 : 0.9), 1);
    if (ev.chord) pad(b, ev.chord, t, sd * st.bar * 2);
    if (ev.crackle) crackle(b, t);
  }

  // what comes through between stations: { hiss 0..1, whistle 0..1, whistleHz, clarity 0..1, warm 0..1 }
  function reception(o) {
    if (!ctx) return;
    const now = ctx.currentTime, w = o.warm;
    staticGain.gain.setTargetAtTime(0.2 * o.hiss * w, now, 0.05);
    crackleGain.gain.setTargetAtTime(0.32 * o.hiss * w, now, 0.05);
    whistleGain.gain.setTargetAtTime(0.022 * o.whistle * w, now, 0.05);
    whistle.frequency.setTargetAtTime(o.whistleHz, now, 0.03);
    lp.frequency.setTargetAtTime(500 + (500 + 3300 * o.clarity) * w, now, 0.08);
  }

  const volCurve = v => 0.9 * v * v;
  function power(on, v) {
    if (v !== undefined) volume = v;
    if (on) {
      if (!ensure()) return false;
      isOn = true;
      clearTimeout(offTimer);
      const now = ctx.currentTime;
      vol.gain.cancelScheduledValues(now);
      vol.gain.setValueAtTime(vol.gain.value, now);
      vol.gain.setTargetAtTime(volCurve(volume), now + 0.35, 0.8); // the valves take a moment to warm
      humGain.gain.setTargetAtTime(0.0035, now, 0.3);
      clunk(true);
      return true;
    }
    if (!ctx) return false;
    isOn = false;
    const now = ctx.currentTime;
    vol.gain.cancelScheduledValues(now);
    vol.gain.setValueAtTime(vol.gain.value, now);
    vol.gain.setTargetAtTime(0, now, 0.3);
    humGain.gain.setTargetAtTime(0, now, 0.2);
    clunk(false);
    offTimer = setTimeout(() => { if (!isOn && ctx.state === 'running') ctx.suspend(); }, 2600);
    return true;
  }
  function setVolume(v) {
    volume = v;
    if (ctx && isOn) vol.gain.setTargetAtTime(volCurve(v), ctx.currentTime, 0.06);
  }
  // the switch on the volume knob
  function clunk(on) {
    const t = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const fl = biquad('lowpass', on ? 1400 : 900, 0.8), g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.001);
    g.gain.setTargetAtTime(0, t + 0.001, 0.012);
    src.connect(fl).connect(g).connect(out);
    src.start(t, Math.random()); src.stop(t + 0.12);
  }

  // levels before and after the limiter, for checking the mix without listening
  let taps = null;
  function meter() {
    if (!ctx) return null;
    if (!taps) {
      taps = [vol, comp].map(node => { const a = ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return a; });
      taps.buf = new Float32Array(2048);
    }
    return taps.map(a => {
      a.getFloatTimeDomainData(taps.buf);
      let pk = 0, sum = 0;
      for (const v of taps.buf) { const x = Math.abs(v); if (x > pk) pk = x; sum += v * v; }
      return { peak: pk, rms: Math.sqrt(sum / taps.buf.length) };
    });
  }

  // silence everything at the very end of the chain (for testing the page without a speaker going)
  function mute(m) { muted = !!m; if (out) out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02); }

  window.RadioSound = {
    ensure, bus, level, play, reception, power, setVolume, mute, meter,
    get ctx() { return ctx; },
    get ready() { return started; },
    // audio time as heard, allowing for the output's own delay
    heard() { return ctx ? ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) : 0; },
  };
})();
