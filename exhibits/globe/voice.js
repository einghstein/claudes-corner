/* Voice — says the words of made-up languages aloud. Nothing in it was ever recorded. A larynx buzzes
   or lets breath through, a mouth of some ten resonances shapes that, and s, sh, f and their like are
   noise made further forward. A word becomes a score first (how long each sound lasts, where the
   resonances stand and where they are heading, how high the voice is) and then a list of samples.
   The plan of such a machine is Dennis Klatt's, from 1980; tools/voice_check.py holds the result against
   recorded voices.
   window.Voice: who(id, family) makes a speaker, of(seed, language) the one of a language on the globe;
   render(word, who) makes the samples; say([[word, who], …], { on(i), done() }) plays words one after
   another; stop() ends that at once. Nothing plays unless something was clicked. */
(function () {
  'use strict';
  const C = window.Corner, RATE = 22050, TAU = Math.PI * 2;

  // ------------------------------------------------------------------ the sounds
  // the first three resonances of the mouth in each vowel, in hertz, and how loud it is
  const VOWEL = { a: [750, 1250, 2550, 1], e: [480, 1900, 2600, 0.88], i: [290, 2250, 3000, 0.72], o: [490, 880, 2500, 0.88], u: [320, 750, 2300, 0.74], Y: [290, 1780, 2150, 0.7] };
  // where they head for when the mouth closes at a place; the back of the tongue goes along with the vowel
  const PLACE = {
    lips: () => [230, 800, 2150], teeth: () => [240, 1450, 2600], gums: () => [240, 1750, 2700], ridge: () => [250, 2050, 2700],
    back: v => { const f = C.clamp(v[1] * 1.12 + 120, 1050, 2450); return [240, f, C.clamp(f + 550, 2150, 2950)]; }, throat: v => [440, C.clamp(v[1] * 0.85, 950, 1500), 2400],
  };
  // noise: bands of [centre, width, strength]; the back ones follow the vowel (centre as a share of its second resonance)
  const HISS = {
    s: [[4300, 1300, 0.55], [5600, 1900, 0.62], [7800, 2400, 0.42]], sh: [[2650, 520, 1], [3900, 1000, 0.7], [5600, 1700, 0.3]], f: [[2600, 2600, 0.15], [7000, 5200, 0.17]], th: [[1700, 2400, 0.07], [6000, 4400, 0.17]],
    kh: [[-1.02, 330, 0.95], [2700, 700, 0.25], [3900, 1100, 0.12]], p: [[800, 1100, 0.5], [1900, 1800, 0.18]], t: [[4100, 2000, 1], [6400, 2600, 0.6]], k: [[-1.08, 380, 0.7], [3000, 900, 0.18]], q: [[-0.85, 330, 1], [2500, 900, 0.15]],
  };
  // kind, place, voiced, noise, and how long it lasts in thousandths of a second
  const CONS = {
    p: ['stop', 'lips', 0, 'p', 78, 24], t: ['stop', 'gums', 0, 't', 72, 34], k: ['stop', 'back', 0, 'k', 70, 42], q: ['stop', 'throat', 0, 'q', 74, 40],
    b: ['stop', 'lips', 1, 'p', 66, 5], d: ['stop', 'gums', 1, 't', 60, 7], g: ['stop', 'back', 1, 'k', 58, 11],
    f: ['hiss', 'lips', 0, 'f', 105], v: ['hiss', 'lips', 1, 'f', 72], th: ['hiss', 'teeth', 0, 'th', 105], dh: ['hiss', 'teeth', 1, 'th', 62], s: ['hiss', 'gums', 0, 's', 112], z: ['hiss', 'gums', 1, 's', 80],
    sh: ['hiss', 'ridge', 0, 'sh', 115], zh: ['hiss', 'ridge', 1, 'sh', 82], kh: ['hiss', 'back', 0, 'kh', 105], h: ['breath', null, 0, null, 68],
    ts: ['both', 'gums', 0, 's', 52, 78], ch: ['both', 'ridge', 0, 'sh', 50, 82], j: ['both', 'ridge', 1, 'sh', 46, 56],
    m: ['nose', 'lips', 1, null, 76], n: ['nose', 'gums', 1, null, 70], l: ['flow', 'gums', 1, null, 66], r: ['tap', 'gums', 1, null, 30], w: ['flow', 'lips', 1, null, 72], y: ['flow', 'ridge', 1, null, 70],
  };
  const FLOW = { l: [340, 1180, 2750], r: [420, 1450, 2250], w: [300, 640, 2200], y: [280, 2180, 2950], m: [480, 1250, 2130], n: [480, 1450, 2500] };
  const isV = x => x in VOWEL;

  // a word as its sounds: "shathi" is sh a th i; y is a vowel (written Y here) unless another follows; a long vowel is one sound
  function sounds(word) {
    const out = [], s = word.toLowerCase().match(/sh|ch|th|kh|zh|ts|dh|[a-z]|[ -]/g) || [];
    s.forEach((x, i) => {
      if (x === ' ' || x === '-') { if (out.length) out.push({ x: ' ', n: 1 }); return; }
      if (x === 'y' && !(s[i + 1] && 'aeiou'.includes(s[i + 1]))) x = 'Y';
      if (x === 'c') x = 'k'; if (x === 'x') x = 'kh';
      if (!isV(x) && !CONS[x]) return;
      const last = out[out.length - 1];
      if (last && last.x === x) last.n++; else out.push({ x, n: 1 });
    });
    return out;
  }

  // ------------------------------------------------------------------ the speakers
  // Every language has one speaker. A family shares its melody: which syllable is strong and how the
  // voice moves; pitch, pace, breath and shift (the smaller a mouth, the higher all it resonates to) are
  // the speaker's own.
  function who(id, family) {
    const f = C.rng('melody:' + family), r = C.rng('voice:' + id), high = r();
    const pitch = 92 * Math.pow(2, high * 1.2);                                  // from a deep voice to a high one
    return {
      stress: f.weighted(['first', 'last but one', 'last'], [0.45, 0.4, 0.15]), rise: 1.14 + f() * 0.2, late: 0.3 + f() * 0.5, end: f() < 0.2 ? 1.02 : 0.74 + f() * 0.1, pace: (0.92 + f() * 0.2) * (0.95 + r() * 0.1),
      pitch, shift: 0.93 + high * 0.17 + (r() - 0.5) * 0.06, open: 0.52 + r() * 0.16, breath: 0.012 + r() * 0.03, seed: id,
    };
  }

  // ------------------------------------------------------------------ the score
  // Breakpoints in seconds for everything that moves while a word is said.
  function score(word, w) {
    const S = sounds(word), P = { f1: [], f2: [], f3: [], voice: [], breath: [], hiss: [], dull: [], nose: [], pitch: [] }, noise = [], marks = [];
    if (!S.some(s => isV(s.x))) S.push({ x: 'a', n: 1 });
    // runs of vowels are the hearts of syllables; one of them is strong
    const hearts = []; S.forEach((s, i) => { if (isV(s.x)) { if (i && isV(S[i - 1].x) && hearts[hearts.length - 1].length < 2) hearts[hearts.length - 1].push(i); else hearts.push([i]); } });
    const strong = hearts[w.stress === 'first' ? 0 : w.stress === 'last' ? hearts.length - 1 : Math.max(0, hearts.length - 2)], tail = hearts[hearts.length - 1];
    const put = (k, t, v) => P[k].push([t, v]), ms = v => v / 1000 * w.pace;
    const vowelBy = (i, d) => { for (let j = i + d; S[j]; j += d) if (isV(S[j].x)) return VOWEL[S[j].x]; return null; };
    const goal = i => { const s = S[i]; if (isV(s.x)) return VOWEL[s.x]; if (FLOW[s.x]) return FLOW[s.x]; const near = vowelBy(i, -1) || vowelBy(i, 1), c = CONS[s.x]; return !c || c[0] === 'breath' ? null : PLACE[c[1]](near); };
    const formants = (t, v) => { put('f1', t, v[0]); put('f2', t, v[1]); put('f3', t, v[2]); }, mix = (a, b, k) => [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * k);
    let t = 0.03;
    put('voice', 0, 0); put('hiss', 0, 0); put('breath', 0, 0); put('dull', 0, 0); put('nose', 0, 0);
    S.forEach((s, i) => {
      const prev = S[i - 1], next = S[i + 1], t0 = t, c = CONS[s.x];
      if (s.x === ' ') { t += ms(70); return; }
      if (isV(s.x)) {
        const V = VOWEL[s.x], hit = strong.includes(i), inPair = (prev && isV(prev.x)) || (next && isV(next.x)), dur = ms((s.n > 1 ? 185 : inPair ? 96 : 104) * (hit ? 1.22 : 0.92) * (tail.includes(i) ? (next ? 1.1 : 1.38) : 1)), t1 = t0 + dur, loud = V[3] * (hit ? 1 : 0.8);
        // from where the last sound left the mouth, to the vowel, and off to the next one
        const from = prev ? goal(i - 1) : null, to = next ? goal(i + 1) : null, near = (o, g) => (isV(o.x) ? mix(V, g, 0.5) : mix(V, g, FLOW[o.x] ? 0.85 : 0.62)), slow = o => (isV(o.x) ? 50 : 'wy'.includes(o.x) ? 62 : CONS[o.x] && /back|throat/.test(CONS[o.x][1]) ? 55 : 42);
        const a = from ? Math.min(ms(slow(prev)), dur * 0.46) : 0, b = to ? Math.min(ms(slow(next)), dur * 0.46) : 0;
        if (from) formants(t0, near(prev, from)); formants(t0 + a, V); formants(t1 - b, V); if (to) formants(t1, near(next, to));
        if (!prev || !isV(prev.x)) { put('voice', t0, prev && CONS[prev.x] && CONS[prev.x][2] ? 0.45 * loud : 0.05); put('voice', t0 + (prev ? 0.018 : 0.03), loud); }
        else put('voice', t0 + 0.02, loud);
        if (next) put('voice', t1 - 0.016, loud * 0.92); else { put('voice', t1 - 0.075, loud * 0.8); put('voice', t1, 0); put('breath', t1 - 0.07, 0); put('breath', t1 - 0.02, 0.05); put('breath', t1 + 0.03, 0); }
        if (i === strong[0]) {                          // the voice climbs to the strong syllable; if nothing comes after it, it falls right there
          const over = i === tail[tail.length - 1], late = over ? Math.min(w.late, 0.4) : w.late; put('pitch', t0 + dur * late * 0.4, w.rise * 0.97); put('pitch', t0 + dur * late, w.rise); put('pitch', t1, over ? w.end * 1.03 : w.rise * 0.96);
        }
        else if (i < strong[0]) put('pitch', t0 + dur * 0.5, 1); else if (!strong.includes(i)) put('pitch', t0 + dur * 0.5, tail.includes(i) ? (w.end + 0.92) / 2 : 0.95);
        t = t1; marks.push([s.x, t0, t1]);
        return;
      }
      const first = !prev || prev.x === ' ', g = goal(i), long = s.n > 1 ? 1.7 : 1, before = vowelBy(i, -1), after = vowelBy(i, 1), G = after || before, last = !S.slice(i + 1).some(o => o.x !== ' '), loose = !next || next.x === ' ';
      const bands = HISS[c[3]] && HISS[c[3]].map(([f, b, v]) => [f < 0 ? -f * C.clamp((isV((next || {}).x) ? after : before || after)[1], 900, 2300) : f, b, v]);
      if (c[0] === 'stop' || c[0] === 'both') {
        const shut = i ? ms(c[4] * long) : c[2] ? ms(48) : 0.004, t1 = t0 + shut;
        formants(t0 + 0.006, g); formants(t1, g);
        put('voice', t0 + 0.012, c[2] ? (first ? 0.06 : 0.16) : 0); put('voice', t1 - 0.004, c[2] ? (first ? 0.07 : 0.1) : 0); put('dull', t0, c[2] ? 1 : 0); put('dull', t1, c[2] ? 1 : 0);
        if (c[0] === 'stop') {
          // the lips or the tongue let go: a short burst, and breath until the voice sets in
          const burst = 0.012, wait = ms(c[5]) * (loose ? 1.6 : 1), h = (c[2] ? 0.8 : 0.85) * (last || (next && !isV(next.x)) ? 0.55 : 1);
          noise.push([t1, t1 + burst + 0.03, bands]); put('hiss', t1 - 0.001, 0); put('hiss', t1 + 0.0015, h); put('hiss', t1 + burst, h * 0.7); put('hiss', t1 + burst + 0.012, 0);
          if (!c[2]) { put('breath', t1, 0); put('breath', t1 + 0.004, 0.2); put('breath', t1 + wait, 0.14); put('breath', t1 + wait + 0.02, 0); put('voice', t1 + wait - 0.002, 0); }
          t = t1 + wait;
        } else {
          const len = ms(c[5]), h = c[2] ? 0.5 : 0.8;
          noise.push([t1, t1 + len + 0.03, bands]); put('hiss', t1 - 0.001, 0); put('hiss', t1 + 0.004, h); put('hiss', t1 + len * 0.6, h * 0.85); put('hiss', t1 + len, 0);
          if (c[2]) { put('voice', t1 + 0.01, 0.12); put('voice', t1 + len, 0.2); } else put('voice', t1 + len - 0.004, 0);
          t = t1 + len;
        }
        put('dull', t, 0);
      } else if (c[0] === 'hiss') {
        const len = ms(c[4] * (s.n > 1 ? 1.5 : 1)), t1 = t0 + len, h = (c[2] ? 0.5 : 0.8);
        formants(t0 + 0.01, g); formants(t1 - 0.01, g);
        noise.push([t0 - 0.02, t1 + 0.02, bands]); put('hiss', t0 - 0.012, 0); put('hiss', t0 + 0.028, h); put('hiss', t1 - 0.024, h); put('hiss', t1 + 0.008, 0);
        const hum = c[2] ? (first ? 0.13 : 0.22) : 0; put('voice', t0 + 0.02, hum); put('voice', t1 - 0.012, hum * 1.2);
        put('dull', t0, 0); put('dull', t0 + 0.02, c[2] ? 0.55 : 0); put('dull', t1 - 0.01, c[2] ? 0.55 : 0); put('dull', t1 + 0.01, 0);
        t = t1;
      } else if (c[0] === 'breath') {                 // h is the vowel beside it, whispered
        const t1 = t0 + ms(c[4] * long);
        if (G) formants(t0 + (t1 - t0) * 0.5, before && after ? mix(before, after, 0.6) : G);
        put('voice', t0 + 0.016, before && after ? 0.1 : 0); put('voice', t1 - 0.012, before && after ? 0.1 : 0);
        put('breath', t0, 0); put('breath', t0 + 0.02, 0.13); put('breath', t1 - 0.01, 0.13); put('breath', t1 + 0.02, 0);
        t = t1;
      } else if (c[0] === 'tap') {                    // one flick of the tongue between vowels, two or three elsewhere
        const n = s.n > 1 || !prev || prev.x === ' ' ? 3 : isV((next || {}).x) && isV(prev.x) ? 1 : 2;
        formants(t0, g);
        for (let k = 0; k < n; k++) { const q = t + ms(13); put('voice', t, 0.5); put('voice', q, 0.1); put('voice', q + ms(7), 0.12); t = q + ms(c[4] - 13); put('voice', t, 0.5); if (k < n - 1) t += ms(9); }
        formants(t, g);
      } else {                                        // l, w, y and the two that go through the nose
        const nose = c[0] === 'nose', t1 = t0 + ms(c[4] * long * (last ? 1.25 : 1)), v = nose ? (first ? 0.33 : 0.62) : first ? 0.27 : 0.46;
        formants(t0 + 0.004, g); formants(t1 - 0.004, g);
        put('voice', t0 + 0.012, v); put('voice', t1 - 0.01, v); if (last) { put('voice', t1 - 0.03, v * 0.9); put('voice', t1 + 0.01, 0); }
        if (nose) { put('nose', t0 - 0.03, 0); put('nose', t0 + 0.004, 1); put('nose', t1 - 0.004, 1); put('nose', t1 + 0.03, 0); }
        t = t1;
      }
      marks.push([s.x, t0, t]);
    });
    if (!P.pitch.length || P.pitch[0][0] > 0) put('pitch', 0, strong[0] <= 1 ? 1.04 : 1);
    put('pitch', t, w.end); put('voice', t + 0.012, 0); put('hiss', t + 0.03, 0);
    for (const k in P) P[k].sort((a, b) => a[0] - b[0]);
    return { P, noise, marks, dur: t + 0.07 };
  }
  // values of a line of breakpoints, one for each step
  function track(pts, n, step) {
    const out = new Float32Array(n); let j = 0;
    if (!pts.length) return out;
    for (let i = 0; i < n; i++) {
      const t = i * step;
      while (j < pts.length - 1 && pts[j + 1][0] <= t) j++;
      const a = pts[j], b = pts[j + 1];
      out[i] = !b || t <= a[0] ? a[1] : a[1] + (b[1] - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
    }
    return out;
  }
  // nothing in a mouth moves at a corner
  function soften(v, k) { const a = v.slice(), n = v.length; for (let r = 0; r < 2; r++) { const src = r ? v.slice() : a; let sum = 0; for (let i = -k; i <= k; i++) sum += src[Math.min(n - 1, Math.max(0, i))]; for (let i = 0; i < n; i++) { v[i] = sum / (2 * k + 1); sum += src[Math.min(n - 1, i + k + 1)] - src[Math.max(0, i - k)]; } } return v; }

  // ------------------------------------------------------------------ the machine
  const HOP = 32;                                      // samples between two settings of the mouth
  function render(word, w) {
    const { P, noise, marks, dur } = score(word, w), N = Math.ceil(dur * RATE), n = Math.ceil(N / HOP) + 1, step = HOP / RATE, out = new Float32Array(N), T = {}, rnd = C.rng('throat:' + w.seed + word);
    for (const k in P) T[k] = track(P[k], n, step);
    for (const k of ['f1', 'f2', 'f3']) soften(T[k], 4); soften(T.voice, 1); soften(T.pitch, 14); soften(T.nose, 3); soften(T.dull, 2);
    // the higher resonances hardly move: they are the length of the throat
    const high = [3500, 4500, 5500, 6500, 7500, 8500, 9500].map((f, i) => [f * w.shift, 180 + i * 90]).filter(x => x[0] < RATE / 2 - 600);
    const R = 4 + high.length, y1 = new Float64Array(R), y2 = new Float64Array(R), A = new Float64Array(R), B = new Float64Array(R), D = new Float64Array(R);
    const tune = (i, f, bw) => { const r = Math.exp(-Math.PI * bw / RATE); D[i] = -r * r; B[i] = 2 * r * Math.cos(TAU * f / RATE); A[i] = 1 - B[i] - D[i]; };
    high.forEach(([f, b], i) => tune(4 + i, f, b));
    let zx1 = 0, zx2 = 0, za = 1, zb = 0, zc = 0;
    // up to three bands of hiss
    const h1 = new Float64Array(3), h2 = new Float64Array(3), hx1 = new Float64Array(3), hx2 = new Float64Array(3), ha = new Float64Array(3), hb = new Float64Array(3), hc = new Float64Array(3), hg = new Float64Array(3); let set = null;
    let phase = 0, per = 1, amp = 1, tilt = 0, low = 0, hpx = 0, hpy = 0, h0 = 0;
    for (let k = 0; k < n; k++) {
      const t = k * step, f1 = T.f1[k] * w.shift, f2 = T.f2[k] * w.shift, f3 = T.f3[k] * w.shift, ns = T.nose[k];
      tune(0, f1, 60 + f1 * 0.03 - ns * 20); tune(1, f2, 80 + ns * 110); tune(2, f3, 130 + ns * 110);
      // the nose adds a resonance and takes a band away; with the way to it shut the two cancel
      tune(3, 270, 100 - ns * 45); { const r = Math.exp(-Math.PI * 100 / RATE), zf = 270 + ns * 180, c = -r * r, b = 2 * r * Math.cos(TAU * zf / RATE), a = 1 - b - c; za = 1 / a; zb = -b / a; zc = -c / a; }
      const now = noise.find(q => t >= q[0] && t < q[1]);
      if (now && now[2] !== set) { set = now[2]; for (let i = 0; i < 3; i++) { const q = set[i]; if (!q) { hg[i] = 0; continue; } const f = Math.min(q[0] * (0.5 + w.shift * 0.5), RATE / 2 - 800), w0 = TAU * f / RATE, al = Math.sin(w0) * q[1] / f / 2; ha[i] = al / (1 + al); hb[i] = 2 * Math.cos(w0) / (1 + al); hc[i] = -(1 - al) / (1 + al); hg[i] = q[2]; } }
      const f0 = w.pitch * T.pitch[k], v0 = T.voice[k], v1 = T.voice[Math.min(n - 1, k + 1)], a0 = T.breath[k] + (v0 > 0.3 ? w.breath * v0 : 0), hs0 = T.hiss[k], hs1 = T.hiss[Math.min(n - 1, k + 1)], du = T.dull[k];
      const cut = 1 - Math.exp(-TAU * (du > 0.02 ? 3200 * Math.pow(0.09, du) : 3200) / RATE);
      for (let i = 0, s = k * HOP; i < HOP && s < N; i++, s++) {
        const u = i / HOP, voice = v0 + (v1 - v0) * u, hiss = hs0 + (hs1 - hs0) * u;
        // the larynx: a puff of air for each beat, which shuts faster than it opens
        phase += f0 * per / RATE;
        if (phase >= 1) { phase -= 1; per = 1 + (rnd() - 0.5) * 0.016; amp = 1 + (rnd() - 0.5) * 0.06; }
        const x = phase / w.open, puff = x < 1 ? (2 * x - 3 * x * x) * amp : 0, air = rnd() * 2 - 1;
        tilt += cut * (puff - tilt); low += cut * (tilt - low) * (du > 0.02 ? 1 : 0); if (du <= 0.02) low = tilt;
        let q = low * voice * 1.5 + air * a0 * (x < 1 ? 1 : 0.45);
        const zq = za * q + zb * zx1 + zc * zx2; zx2 = zx1; zx1 = q; q = zq;
        for (let r = 0; r < R; r++) { const z = A[r] * q + B[r] * y1[r] + D[r] * y2[r]; y2[r] = y1[r]; y1[r] = z; q = z; }
        let e = 0;
        if (hiss > 0.0005 || h0 > 1e-4) {
          const a = (rnd() * 2 - 1) * hiss * (voice > 0.15 && x >= 1 ? 0.55 : 1);
          for (let b = 0; b < 3; b++) { if (!hg[b]) continue; const z = ha[b] * (a - hx2[b]) + hb[b] * h1[b] + hc[b] * h2[b]; hx2[b] = hx1[b]; hx1[b] = a; h2[b] = h1[b]; h1[b] = z; e += z * hg[b]; }
          h0 = Math.abs(e);
        }
        const m = q + e * 0.62;
        hpy = 0.985 * (hpy + m - hpx); hpx = m; out[s] = hpy;
      }
    }
    // all words equally loud, and no click at either end
    let top = 1e-9, sum = 0, cnt = 0; for (let i = 0; i < N; i++) { const a = Math.abs(out[i]); if (a > top) top = a; if (a > 0.01) { sum += a * a; cnt++; } }
    const g = Math.min(0.9 / top, 0.17 / Math.sqrt(sum / Math.max(1, cnt))); for (let i = 0; i < N; i++) out[i] *= g * Math.min(1, i / 110, (N - 1 - i) / 330);
    return { data: out, rate: RATE, marks, dur: N / RATE };
  }

  // ------------------------------------------------------------------ aloud
  let ctx = null, mouth = null, turn = 0, now = null; const said = new Map();
  function awake() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      mouth = ctx.createGain(); mouth.gain.value = 0.9; mouth.connect(ctx.destination);
      // a voice without any room around it sounds like a machine: a quarter second of very quiet echo
      const n = Math.round(ctx.sampleRate * 0.26), room = ctx.createBuffer(2, n, ctx.sampleRate), r = C.rng('a small room'), wet = ctx.createGain(), dull = ctx.createBiquadFilter(), echo = ctx.createConvolver();
      for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = Math.round(ctx.sampleRate * 0.006); i < n; i++) d[i] = (r() * 2 - 1) * Math.exp(-i / n * 6.5); }
      echo.buffer = room; dull.type = 'lowpass'; dull.frequency.value = 2600; wet.gain.value = 0.16;
      mouth.connect(echo); echo.connect(dull); dull.connect(wet); wet.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();
    return ctx;
  }
  function spoken(word, w) {
    const key = w.seed + '\n' + word; let b = said.get(key);
    if (!b) { const r = render(word, w); b = ctx.createBuffer(1, r.data.length, RATE); b.copyToChannel(r.data, 0); if (said.size > 160) said.delete(said.keys().next().value); said.set(key, b); }
    return b;
  }
  function stop() {
    turn++; if (!now) return;
    const { src, gain, done } = now; now = null;
    if (src) { src.onended = null; try { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.012); src.stop(ctx.currentTime + 0.06); } catch (e) { /* it had not started */ } }
    if (done) done(false);
  }
  function say(list, opts) {
    const o = opts || {}, gap = o.gap == null ? 260 : o.gap;
    stop(); if (!list.length || !awake()) return false;
    const mine = turn; now = { done: o.done };
    const step = i => {
      if (mine !== turn) return;
      if (i >= list.length) { const d = now.done; now = null; if (d) d(true); return; }
      if (o.on) o.on(i);
      const src = ctx.createBufferSource(), gain = ctx.createGain(); src.buffer = spoken(list[i][0], list[i][1]); src.connect(gain); gain.connect(mouth);
      now.src = src; now.gain = gain; src.onended = () => { if (mine === turn) setTimeout(step, i + 1 < list.length ? gap : 60, i + 1); }; src.start(ctx.currentTime + 0.02);
      if (list[i + 1]) setTimeout(() => { if (mine === turn) spoken(list[i + 1][0], list[i + 1][1]); }, 40);       // the next one gets ready meanwhile
    };
    // a browser that will not make a sound yet answers late or never
    const wait = Date.now(), begin = () => { if (mine !== turn) return; if (ctx.state === 'running') step(0); else if (Date.now() - wait < 1500) setTimeout(begin, 30); else stop(); };
    begin(); return true;
  }
  const of = (seed, c) => who(seed + '/' + (c ? c.id : 0), seed + '/' + (c && window.Tongues ? window.Tongues.rootOf(c).id : 0));
  const ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/></svg>';
  if (window.document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  // a loudspeaker with a little room around it, for others who want one; after a click
  const open = () => (awake() ? { ctx, out: mouth } : null);

  window.Voice = { RATE, VOWEL, CONS, ICON, sounds, who, of, score, render, say, stop, open, get speaking() { return !!now; }, get audio() { return ctx; } };
})();
