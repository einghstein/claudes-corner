/* BoxSynth — the sound of a music box comb, made with WebAudio. A tine is a clamped steel bar:
   a sine at its pitch, a faint octave from the pluck's nonlinearity, its first bending overtone
   at 6.27x the pitch (quick, metallic), and a click from the pin. A small body resonance and a
   short generated reverb play the part of the wooden box. Exposes window.BoxSynth. */
(function () {
  'use strict';

  function impulse(ctx, seconds) {
    const rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        // a few early reflections from the box walls, then a soft diffuse tail
        const early = (i === Math.floor(rate * (0.007 + ch * 0.002)) || i === Math.floor(rate * (0.013 + ch * 0.003))) ? 0.5 : 0;
        const n = (Math.random() * 2 - 1) * Math.exp(-t * 4.2);
        lp += (n - lp) * (0.55 - 0.4 * Math.min(1, t / seconds));   // the tail darkens as it fades
        d[i] = lp * 0.6 + early;
      }
    }
    return buf;
  }

  function create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    const input = ctx.createGain();
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 820; body.Q.value = 1.1; body.gain.value = 3.5;
    const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 260; low.gain.value = -4;
    const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 8500; air.Q.value = 0.3;
    const dry = ctx.createGain(); dry.gain.value = 0.85;
    const wet = ctx.createGain(); wet.gain.value = 0.3;
    const verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 1.9);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    const master = ctx.createGain(); master.gain.value = 0.7;
    input.connect(body); body.connect(low); low.connect(air);
    air.connect(dry); dry.connect(comp);
    air.connect(verb); verb.connect(wet); wet.connect(comp);
    comp.connect(master); master.connect(ctx.destination);

    // a short noise burst, reused for every pin's click
    const clickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.02), ctx.sampleRate);
    { const d = clickBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0025)); }

    function pluck(midi, when, vel, cents) {
      const t = Math.max(when, ctx.currentTime);
      const f = 440 * Math.pow(2, (midi - 69) / 12 + (cents || 0) / 1200);
      const decay = Math.max(0.45, Math.min(3.4, 3.0 - (midi - 60) * 0.06));   // low tines ring longer
      const v = Math.min(1, vel) * 0.32;
      const end = t + decay * 1.25;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.0025);
      g.gain.setTargetAtTime(0, t + 0.0025, decay / 4.6);
      g.connect(input);
      const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f; o1.connect(g);
      o1.start(t); o1.stop(end);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0, t);
      g2.gain.linearRampToValueAtTime(v * 0.18, t + 0.002);
      g2.gain.setTargetAtTime(0, t + 0.002, decay / 9);
      g2.connect(input);
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.003; o2.connect(g2);
      o2.start(t); o2.stop(t + decay * 0.7);

      if (f * 6.27 < 17000) {
        const g3 = ctx.createGain();
        g3.gain.setValueAtTime(0, t);
        g3.gain.linearRampToValueAtTime(v * 0.22, t + 0.001);
        g3.gain.setTargetAtTime(0, t + 0.001, 0.035 + 0.02 * Math.max(0, (72 - midi) / 24));
        g3.connect(input);
        const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = f * 6.27; o3.connect(g3);
        o3.start(t); o3.stop(t + 0.4);
      }

      const c = ctx.createBufferSource(); c.buffer = clickBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200 + (midi - 60) * 40; bp.Q.value = 1.4;
      const cg = ctx.createGain(); cg.gain.value = v * 0.35;
      c.connect(bp); bp.connect(cg); cg.connect(input);
      c.start(t);
    }

    return {
      ctx,
      pluck,
      resume() { return ctx.state === 'suspended' ? ctx.resume() : Promise.resolve(); },
      get now() { return ctx.currentTime; },
      setVolume(x) { master.gain.setTargetAtTime(x, ctx.currentTime, 0.05); },
    };
  }

  window.BoxSynth = { create };
})();
