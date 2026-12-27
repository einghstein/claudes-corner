/* Half a head (the voice). The gap between the tongue and the roof of the mouth is a tube, open at the
   lips and nearly shut at the larynx. Where it is wide and where it is narrow decides which notes of a
   buzz get through, and those make the vowel. Nothing here knows what an "ee" is: the tube is measured
   off the drawing, and the air in it does the rest (a chain of short pipes with soft walls). A handful
   of constants (K) was fitted once, so that nine vowels come out where Peterson and Barney measured them
   in 1952. Lengths are in centimetres, x from the front teeth back, y down.
   Exposes window.Mouth and defines the drawing 'mouth'. */
(function () {
  'use strict';
  const C = window.Corner, TAU = Math.PI * 2, { clamp, lerp } = C;
  const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------------ what doesn't move
  // from the larynx up the back of the throat, along the soft and the hard roof of the mouth to the teeth
  const WALL = [[8.35, 8.4], [8.4, 7.2], [8.5, 5.8], [8.55, 4.2], [8.5, 2.6], [8.3, 1.2], [7.85, 0.1], [7.1, -0.8], [6.2, -1.4], [5.1, -1.8], [3.9, -1.9], [2.8, -1.65], [1.9, -1.1], [1.2, -0.45], [0.75, 0.1], [0.45, 0.6]];
  // the ball of the tongue, from a gap in the drawing to the area of a pipe, how much more that is in the throat, where the root is, how far the jaw drops
  const K = { r: 1.9, alpha: 1.63, beta: 1.62, throat: 1.17, root: [6.65, 7.03], jaw: 0.75 };

  // a smooth line through some points, cut into pieces of about the same length
  function smooth(q, gap) {
    const out = [], n = q.length, at = i => q[clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap));
      for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, f = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3); out.push([f(0), f(1)]); }
    }
    out.push(q[n - 1].slice());
    return out;
  }
  const wall = smooth(WALL, 0.6);

  // ------------------------------------------------------------------ what does
  // The body of the tongue is a ball that goes where you pull it. The root hangs on to it from the larynx,
  // the tip stays behind the lower teeth, and the jaw makes room. lips: from 0, wide, to 1, round.
  function shape(x, y, lips) {
    const drop = clamp((y - 0.55) * K.jaw, 0, 1.7), r = K.r, [rx, ry] = K.root, a = Math.atan2(y - ry, x - rx), b = Math.acos(clamp(r / Math.hypot(x - rx, y - ry), -1, 1));
    const from = a + Math.PI - b, on = t => [x + Math.cos(t) * r, y + Math.sin(t) * r], back = on(from), tip = [1.15 + 0.1 * drop + 0.35 * step(4.6, 6.4, x), 0.95 + drop], q = [];
    for (let i = 0; i <= 5; i++) q.push([lerp(rx, back[0], i / 6), lerp(ry, back[1], i / 6)]);
    // up the back and over the top, until the tip comes into view
    for (let t = from; t > from - TAU; t -= 0.16) { const p = on(t), c = Math.cos(t); q.push(p); if (c < 0 && (tip[0] - p[0]) * c + (tip[1] - p[1]) * Math.sin(t) > -0.35) break; }
    const last = q[q.length - 1];
    q.push([lerp(last[0], tip[0], 0.4), lerp(last[1], tip[1], 0.36)], [lerp(last[0], tip[0], 0.75), lerp(last[1], tip[1], 0.74)], tip);
    return { x, y, lips, drop, tongue: smooth(q, 0.3), tip, teeth: [0.75 + drop * 0.12, 1 + drop], gap: lerp(0.75 + drop * 0.85, 0.42, lips), wide: lerp(3.6, 1, lips), out: lerp(0.45, 1.5, lips) };
  }
  // the ball can't go through the roof, the throat or the teeth
  function limit(x, y) {
    x = clamp(x, 3.55, 6.45); y = clamp(y, 0.1, 3.7);
    for (let k = 0; k < 4; k++) for (const p of wall) { const dx = x - p[0], dy = y - p[1], d = Math.hypot(dx, dy), m = K.r + 0.27; if (d < m) { x += dx / d * (m - d); y += dy / d * (m - d); } }
    return [x, y];
  }
  // what the lips do in most languages: they go round when the tongue is high at the back
  const habit = (x, y) => step(4.9, 5.9, x) * (1 - step(1.7, 3.1, y));

  // ------------------------------------------------------------------ how wide the tube is
  function tube(s) {
    const T = s.tongue.concat([s.teeth]), ribs = [];
    for (const p of wall) {
      let best = 99, qx = 0, qy = 0;
      for (let i = 0; i + 1 < T.length; i++) {
        const a = T[i], b = T[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], t = clamp(((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1), x = a[0] + ux * t, y = a[1] + uy * t, d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < best) { best = d; qx = x; qy = y; }
      }
      ribs.push([p, [qx, qy], Math.sqrt(best)]);
    }
    const out = [{ l: 1.4, a: 0.45 }];                   // the larynx itself, always narrow
    for (let i = 0; i + 1 < ribs.length; i++) {
      const [p, q, g] = ribs[i], [p1, q1, g1] = ribs[i + 1], l = Math.hypot(p1[0] + q1[0] - p[0] - q[0], p1[1] + q1[1] - p[1] - q[1]) / 2; if (l < 0.02) continue;
      // it is wider across than the drawing shows, more so in the throat
      out.push({ l, a: Math.max(0.04, K.alpha * lerp(1, K.throat, step(0, 2.5, (p[1] + p1[1]) / 2)) * Math.pow((g + g1) / 2, K.beta)) });
    }
    out.push({ l: s.out, a: Math.max(0.12, Math.PI / 4 * s.gap * s.wide) });
    out.ribs = ribs;
    return out;
  }

  // ------------------------------------------------------------------ what gets through it
  // How much of a note of f hertz put in at the larynx comes out at the lips. Each short pipe turns the
  // pressure (p) and the flow (u) at its front into those at its back. The walls give way a little: that
  // lifts the lowest resonance and keeps the others from ringing for ever.
  const RHO = 0.00114, SOUND = 35000, WR = 1600, WM = 1.6;
  function through(pipes, f) {
    const w = TAU * Math.max(20, f), root = Math.sqrt(w), wm = WR * WR + w * w * WM * WM, end = pipes[pipes.length - 1].a;
    let pr = RHO * w * w / (TAU * SOUND), pi = w * RHO * 0.8 / Math.sqrt(Math.PI * end), ur = 1, ui = 0;       // the air outside pushes back
    for (let i = pipes.length - 1; i >= 0; i--) {
      const { l, a } = pipes[i], S = 4.785 * Math.sqrt(a), zr = 0.00091 * root * S / (a * a), zi = w * RHO / a, yr = S * (WR / wm + 3.5e-7 * root), yi = w * (a / (RHO * SOUND * SOUND) - S * WM / wm);
      // g = √(z y), and the pipe's own resistance is g / y
      const g2r = zr * yr - zi * yi, g2i = zr * yi + zi * yr, m = Math.sqrt(g2r * g2r + g2i * g2i), gr = Math.sqrt((m + g2r) / 2), gi = Math.sqrt(Math.max(0, m - g2r) / 2) * (g2i < 0 ? -1 : 1), ym = yr * yr + yi * yi;
      const qr = (gr * yr + gi * yi) / ym, qi = (gi * yr - gr * yi) / ym, e = gr * l, o = gi * l, ch = 1 + e * e / 2, sh = e * (1 + e * e / 6), co = Math.cos(o), si = Math.sin(o);
      const cr = ch * co, ci = sh * si, sr = sh * co, sn = ch * si, zm = qr * qr + qi * qi, ar = qr * sr - qi * sn, ai = qr * sn + qi * sr, br = (sr * qr + sn * qi) / zm, bi = (sn * qr - sr * qi) / zm;
      const Pr = cr * pr - ci * pi + ar * ur - ai * ui, Pi = cr * pi + ci * pr + ar * ui + ai * ur, Ur = br * pr - bi * pi + cr * ur - ci * ui, Ui = br * pi + bi * pr + cr * ui + ci * ur;
      pr = Pr; pi = Pi; ur = Ur; ui = Ui;
    }
    return 1 / Math.sqrt(ur * ur + ui * ui);
  }
  const TOP = 4200, GRID = 35;
  // the whole curve, and its peaks as [hertz, how wide, how high]. Near a peak, one over the square of the curve
  // is a parabola: three points of it give all of that.
  function listen(pipes) {
    const n = TOP / GRID, curve = new Float32Array(n + 1), peaks = [];
    for (let i = 0; i <= n; i++) curve[i] = through(pipes, i * GRID);
    for (let i = 1; i < n; i++) {
      if (!(curve[i] > curve[i - 1] && curve[i] >= curve[i + 1])) continue;
      const a = 1 / (curve[i - 1] * curve[i - 1]), b = 1 / (curve[i] * curve[i]), d = 1 / (curve[i + 1] * curve[i + 1]), k = (a - 2 * b + d) / 2, m = (d - a) / 2, low = Math.max(b * 0.2, b - m * m / (4 * k));
      peaks.push([(i - m / (2 * k)) * GRID, clamp(2 * GRID * Math.sqrt(low / k), 40, 320), 1 / Math.sqrt(low)]);
    }
    return { curve, peaks };
  }

  // ------------------------------------------------------------------ which vowel is that?
  // The two lowest resonances decide. [name, first, second, what to say about it]; Peterson and Barney's averages
  // of men, and for the last three what people measure in French and Turkish.
  const VOWELS = [
    ['ee', 270, 2290, 'The ee in tea. A narrow slit behind the teeth, and a big empty throat.'],
    ['i', 390, 1990, 'The i in sit. It’s the one in tea, if the tongue can’t be bothered to go all the way.'],
    ['e', 530, 1840, 'The e in bed. The tongue is still at the front, but halfway down.'],
    ['a', 660, 1720, 'The a in cat. At the front, and nearly as low as it goes.'],
    ['ah', 730, 1090, 'The a in father. Lots of room in the mouth, and a squeeze in the throat.'],
    ['aw', 570, 840, 'The aw in law. The tongue pulls back and the lips begin to close.'],
    ['oo', 440, 1020, 'The oo in good. Not quite as far up as the one in moon.'],
    ['oo', 300, 870, 'The oo in moon. Two rooms with a narrow door between them, and the lips nearly shut.'],
    ['u', 640, 1190, 'The u in cut. A little higher and further forward than the a in father.'],
    ['uh', 500, 1500, 'The a in about. The tube is nearly as wide all the way along. It’s what a mouth says when it isn’t trying.'],
  ];
  const ROUND = [['ü', 270, 1850, 'The u in the French tu. The tongue says tea and the lips say moon.'], ['ö', 390, 1500, 'The eu in the French deux. English makes do without it.']];
  const FLAT = [['ı', 330, 1250, 'English hasn’t really got this one. Turkish has: it’s the ı in kız, a girl.']];
  function name(peaks, s) {
    const f1 = peaks[0] ? peaks[0][0] : 500, f2 = peaks[1] ? peaks[1][0] : 1500, front = s.x < 4.9;
    const list = front && s.lips > 0.6 ? ROUND : !front && s.lips < 0.4 && s.y < 1.9 ? FLAT.concat(VOWELS[8], VOWELS[4]) : VOWELS;
    let best = null, off = 9; for (const v of list) { const a = Math.log(f1 / v[1]), b = 1.3 * Math.log(f2 / v[2]), d = a * a + b * b; if (d < off) { off = d; best = v; } }
    return best;
  }

  // ------------------------------------------------------------------ aloud
  // A buzz, or breath, and one filter for each resonance. ctx may be a real speaker or a test.
  function wire(ctx, out) {
    const F0 = 112, LOWS = 72, re = new Float32Array(LOWS), im = new Float32Array(LOWS), N = 512, over = new Float32Array(LOWS);
    // one puff of air for each beat of the larynx, taken apart into its overtones
    for (let k = 1; k < LOWS; k++) { for (let i = 0; i < N; i++) { const x = i / N / 0.62, v = x < 1 ? 2 * x - 3 * x * x : 0; re[k] += v * Math.cos(TAU * k * i / N) / N; im[k] += v * Math.sin(TAU * k * i / N) / N; } const soft = 1 / Math.sqrt(1 + (k * F0 / 3200) ** 2); re[k] *= soft; im[k] *= soft; over[k] = Math.hypot(re[k], im[k]); }
    const buzz = ctx.createOscillator(), breath = ctx.createBufferSource(), voice = ctx.createGain(), air = ctx.createGain(), all = ctx.createGain(), sway = ctx.createOscillator(), by = ctx.createGain();
    buzz.setPeriodicWave(ctx.createPeriodicWave(re, im, { disableNormalization: true })); buzz.frequency.value = F0; sway.frequency.value = 4.7; by.gain.value = 1.3; sway.connect(by); by.connect(buzz.frequency);
    const n = Math.round(ctx.sampleRate * 2.3), noise = ctx.createBuffer(1, n, ctx.sampleRate), d = noise.getChannelData(0), r = C.rng('breath'); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
    breath.buffer = noise; breath.loop = true; voice.gain.value = 0; air.gain.value = 0; all.gain.value = 1;
    buzz.connect(voice); breath.connect(air);
    // Four resonances that move, and above them some that hardly do. They stand side by side, every other one
    // upside down: that sum is what a row of pipes does. (One after another would be the same on paper, but each
    // filter of a browser takes a little off the top, and nine of them make a voice under a blanket.)
    const REST = [500, 1500, 2600, 3700, 4700, 5700, 6700, 7700, 8700], WIDE = [70, 90, 130, 180, 260, 330, 400, 480, 560];
    const pass = REST.map(() => { const q = ctx.createBiquadFilter(), g = ctx.createGain(); q.type = 'lowpass'; g.gain.value = 0; voice.connect(q); air.connect(q); q.connect(g); g.connect(all); return [q, g]; });
    all.connect(out);
    buzz.start(); breath.start(); sway.start();
    let level = 1;
    return {
      F0, over,
      // fit it to a mouth
      set(heard, at, slow) {
        const t = at == null ? ctx.currentTime : at, to = (p, v) => (slow === 0 ? p.setValueAtTime(v, t) : p.setTargetAtTime(v, t, 0.014));
        const top = heard.peaks[3] || [REST[3], WIDE[3], heard.curve[Math.round(REST[3] / GRID)]], share = clamp(top[2] * top[1] / 636, 0.15, 2.5);      // an even pipe has 636 there
        pass.forEach(([q, g], i) => { const [f, w, h] = i < 3 ? heard.peaks[i] : i === 3 ? top : [REST[i], WIDE[i], 636 / WIDE[i] * share]; to(q.frequency, f); to(q.Q, 20 * Math.log10(f / w)); to(g.gain, (i % 2 ? -1 : 1) * h * w / f * (i === 8 ? 0.5 : 1)); });
        // an ah is many times louder than an oo; evened out by most of that
        let sum = 0; for (let k = 1; k * F0 < TOP; k++) { const x = k * F0 / GRID, i = Math.floor(x), v = over[k] * lerp(heard.curve[i], heard.curve[i + 1] || 0, x - i); sum += v * v; }
        level = 0.1 / Math.pow(sum, 0.4); to(all.gain, level);
      },
      // how: 'aloud', 'whisper' or anything else for silence
      sound(how, at) {
        const t = at == null ? ctx.currentTime : at; for (const p of [voice.gain, air.gain, buzz.frequency]) p.cancelScheduledValues(t);
        voice.gain.setTargetAtTime(how === 'aloud' ? 1 : 0, t, how === 'aloud' ? 0.03 : 0.06); air.gain.setTargetAtTime(how === 'whisper' ? 0.05 : how === 'aloud' ? 0.0035 : 0, t, how ? 0.03 : 0.05);
        if (how === 'aloud') { buzz.frequency.setValueAtTime(F0 * 1.03, t); buzz.frequency.setTargetAtTime(F0, t + 0.1, 0.5); } else buzz.frequency.setTargetAtTime(F0 * 0.8, t, 0.09);
      },
    };
  }

  window.Mouth = { K, wall, smooth, shape, limit, habit, tube, through, listen, name, wire, TOP, GRID, VOWELS, ROUND, FLAT };

  // ------------------------------------------------------------------ the drawing
  if (!window.Sketch) return;
  const U = 20, X0 = 96, Y0 = 150, H = 372, on = p => [X0 + p[0] * U, Y0 + p[1] * U], map = q => q.map(on), curvy = (q, closed) => window.Pencil.create(null).through(map(q), closed, 5);
  const HOME = { ah: [5.96, 3.4], ee: [3.85, 0.33], oo: [5.63, 0.79] };

  window.Sketch.define('mouth', {
    h: H, touch: 'none',
    make(api) {
      let x = 5.1, y = 1.7, goal = null, lips = 0, how = 'aloud', want = 'own', s, pipes, heard, vowel, was = '', room = null, machine = null, sheet = null, held = null, pulled = false, until = 0, busy = false, loud = 0;
      const lipsGoal = () => (want === 'own' ? habit(x, y) : want === 'round' ? 1 : 0);
      function measure(quiet) {
        const now = [x, y, lips].join(); if (now !== was) { was = now; s = shape(x, y, lips); pipes = tube(s); heard = listen(pipes); vowel = name(heard.peaks, s); if (machine) machine.set(heard); }
        if (!quiet) api.say(vowel[3]);
      }
      // while the tongue is held, or for as long as "until" says
      function speak(yes) {
        if (yes && how !== 'off') { room = (window.Voice && window.Voice.open()) || room; if (room && !machine) { machine = wire(room.ctx, room.out); machine.set(heard, null, 0); } }
        if (machine) machine.sound(yes ? how : '');
        busy = yes; if (yes) api.run(true);
      }
      const hush = () => { if (machine) machine.sound(''); busy = false; loud = 0; until = 0; held = null; goal = null; api.run(false); };
      document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
      const go = v => { goal = HOME[v].slice(); until = 1.15; speak(true); };
      for (const v of ['ah', 'ee', 'oo']) api.button(v, () => go(v), { cls: 'main', label: `Say ${v}` });
      api.choice('Voice', [['aloud', 'aloud'], ['whisper', 'whispered'], ['off', 'silent']], how, v => { how = v; until = 1.15; speak(true); });
      api.choice('Lips', [['own', 'lips as usual'], ['wide', 'wide'], ['round', 'round']], want, v => { want = v; until = Math.max(until, 1.15); speak(true); });
      lips = lipsGoal(); measure(true); api.say('Get hold of the tongue and pull. It makes a sound.');

      // ---- what never moves is drawn once
      function still(P) {
        const nose = [[-0.2, -7.8], [-0.45, -6.9], [-1.4, -5.3], [-2.9, -3.75], [-3.1, -3.3], [-2.75, -2.9], [-1.75, -2.6], [-1.35, -2.05]], cave = [[-2.35, -2.95], [-1.9, -4.2], [-0.5, -6.1], [1.6, -7], [4.6, -6.9], [7, -5.9], [8.2, -4.2], [8.5, -2.4], [8.1, -1.05], [7.3, -1.75], [6.3, -2.35], [5.1, -2.65], [3.4, -2.75], [1.4, -2.6], [-0.2, -2.45], [-1.3, -2.75]];
        const roof = wall.filter(q => q[1] < 0.15 && q[0] > 0.7), over = [[0.5, -0.4], [0.2, -1.3], [0.1, -2.35], [1.4, -2.55], [3.4, -2.7], [5.1, -2.6], [6.3, -2.3], [7.3, -1.7], [8.05, -0.95]];
        P.hatch(map([[-0.3, -7.6], [-1.4, -5.3], [-3, -3.6], [-2.6, -2.85], [-1.4, -2.2], [-0.1, -1.6], [0.6, -7.6]]), { color: 'orange', gap: 4.6, p: 0.24, key: 11, angle: -0.6 });
        P.hatch(map([[0, -7.7], [15.6, -7.7], [15.6, 11.2], [8.6, 11.2], [8.5, -3], [7.4, -6]]), { color: 'orange', gap: 7, p: 0.13, key: 12, angle: -0.6 });
        // the nose, from the inside
        const room = curvy(cave, true); P.erase(room); P.stroke(room, { w: 1.2, p: 0.7, key: 21, rough: 0.4 });
        for (const [i, q] of [[[0.2, -3.5], [1.6, -4.1], [3.8, -4.1], [5.6, -3.7], [5.9, -3.3], [5.2, -3.2], [4.6, -3.45]], [[1.3, -5], [2.6, -5.5], [4.5, -5.4], [6, -4.9], [6.2, -4.5], [5.6, -4.45]], [[3.4, -6.2], [4.8, -6.3], [6, -5.9], [6.1, -5.6]]].entries()) P.stroke(curvy(q), { w: 1, p: 0.5, color: 'soft', key: 22 + i });
        // the roof of the mouth: bone in front, soft at the back, with the little tail that hangs down
        const palate = map(over).concat(map(roof)); P.erase(palate); P.hatch(palate.filter(q => q[0] < X0 + 5.4 * U), { color: 'brown', gap: 3.6, p: 0.42, key: 31 }); P.hatch(palate.filter(q => q[0] > X0 + 5 * U), { color: 'pink', gap: 3.8, p: 0.42, key: 32, angle: 0.5 });
        P.stroke(curvy(roof), { w: 1.8, p: 0.92, key: 33, rough: 0.35 }); P.stroke(curvy([[7.55, -0.35], [7.7, 0.35], [7.95, 0.75], [8.12, 0.4], [8.05, -0.3]]), { w: 1.4, p: 0.8, key: 34 });
        const tooth = map([[0, -0.7], [-0.06, 0.15], [0.2, 0.72], [0.45, 0.6], [0.72, 0], [0.8, -0.6]]); P.erase(tooth); P.stroke(P.through(tooth, false, 4), { w: 1.4, p: 0.9, key: 35, rough: 0.2 });
        // the back of the throat, and the spine behind it
        P.stroke(curvy([[8.5, -2.2], [8.3, -1], [8.34, 0.2], [8.44, 1.4]].concat(wall.filter(q => q[1] > 2.4).reverse(), [[8.32, 9.8], [8.3, 11.3]])), { w: 1.7, p: 0.9, key: 41, rough: 0.4 });
        for (let i = 0; i < 6; i++) { const t = -2.9 + i * 2.42, sx = 9.75 + Math.sin((t + 3) * 0.24) * -0.35, q = P.through(map([[sx, t], [sx + 1.1, t - 0.1], [sx + 2.25, t + 0.05], [sx + 2.3, t + 1], [sx + 2.2, t + 1.95], [sx + 1.1, t + 1.85], [sx, t + 1.95], [sx + 0.12, t + 1]]), true, 5); P.erase(q); P.hatch(q, { color: 'brown', gap: 4.4, p: 0.3, key: 43 + i }); P.stroke(q, { w: 1.2, p: 0.72, key: 50 + i, rough: 0.4 }); }
        // the skin
        P.stroke(curvy(nose), { w: 1.9, p: 0.95, key: 61, rough: 0.5 }); P.stroke(curvy([[5.2, 7.2], [5.3, 8.1], [4.95, 8.9], [5.25, 9.8], [5.2, 11.3]]), { w: 1.9, p: 0.95, key: 62, rough: 0.4 });
        // the larynx: its shield in front, and the windpipe going down
        const shield = map([[6.1, 8.1], [5.65, 8.8], [5.85, 9.9], [6.4, 10.3], [6.55, 9.4], [6.5, 8.5]]); P.hatch(P.through(shield, true, 5), { color: 'sky', gap: 3.4, p: 0.4, key: 63 }); P.stroke(P.through(shield, true, 5), { w: 1.2, p: 0.75, key: 64 });
        P.stroke(curvy([[6.65, 7.03], [7.1, 7.9], [7.2, 8.6]]), { w: 1.6, p: 0.85, key: 65 }); P.stroke(curvy([[7.2, 9.7], [7.15, 11.3]]), { w: 1.6, p: 0.85, key: 66 });
      }

      // ---- what does
      function moving(P, t) {
        const d = s.drop, out = s.out, yu = lerp(0.22, 0.42, lips), yl = yu + s.gap;
        // the chin: skin, bone, the lower teeth
        const chin = [[-out - 0.15, yl + 1.05], [-0.62, 2.3 + d], [-1.05, 3.35 + d], [-0.85, 4.5 + d], [0.2, 5.25 + d], [2.4, 5.6 + d * 0.8], [4.2, 6.1 + d * 0.4], [5, 6.75], [5.2, 7.3]];
        const flesh = map([[-out, yl + 0.8], [-0.62, 2.3 + d], [-1, 3.4 + d], [-0.8, 4.5 + d], [0.2, 5.2 + d], [2.4, 5.55 + d * 0.8], [4.2, 6.05 + d * 0.4], [5.2, 7.2], [6.4, 7.4], [6.6, 7], [4.2, 5.2 + d * 0.5], [1.6, 3.4 + d], [0.2, 1.6 + d]]); P.hatch(flesh, { color: 'orange', gap: 4.6, p: 0.24, key: 111, angle: -0.6 });
        // the tongue, one big muscle
        const top = map(s.tongue), under = map([[1.2, 1.6 + d], [1.5, 2.7 + d], [2.6, 4.2 + d * 0.9], [4.4, 5.6 + d * 0.5], [5.8, 6.7]]), body = top.concat(P.through([on(s.tip)].concat(under, [on(K.root)]), false, 6));
        P.erase(body); P.hatch(body, { color: 'pink', gap: 4.2, p: 0.34, key: 121, angle: 0.62, loose: 1 });
        // it fans out from the inside of the chin
        const chinIn = on([1.55, 3.1 + d]), n = top.length; for (let i = 0; i < 11; i++) { const e = top[Math.round(lerp(n * 0.1, n - 3, i / 10))], m = [lerp(chinIn[0], e[0], 0.5) + (e[1] - chinIn[1]) * 0.07, lerp(chinIn[1], e[1], 0.5) - (e[0] - chinIn[0]) * 0.07]; P.stroke(P.through([[lerp(chinIn[0], e[0], 0.12), lerp(chinIn[1], e[1], 0.12)], m, [lerp(chinIn[0], e[0], 0.93), lerp(chinIn[1], e[1], 0.93)]]), { w: 1.1, p: 0.42, color: 'red', key: 126 + i * 0.31, rough: 0.5, taper: 9 }); }
        P.stroke(P.through([on(s.tip)].concat(under, [on(K.root)]), false, 6), { w: 1, p: 0.5, color: 'red', key: 123 }); P.stroke(top, { w: 2, p: 0.95, color: 'red', key: 124, rough: 0.25 });
        const bone = P.through(map([[0.35, 1.9 + d], [0.95, 1.9 + d], [1.35, 2.9 + d], [1.2, 4.1 + d], [0.6, 4.6 + d], [0, 4.2 + d], [0, 3 + d]]), true, 5); P.erase(bone); P.hatch(bone, { color: 'brown', gap: 3.6, p: 0.42, key: 131 }); P.stroke(bone, { w: 1.3, p: 0.8, key: 132, rough: 0.3 });
        const tooth = map([[0.3, 2 + d], [0.28, 1.3 + d], [0.5, 0.92 + d], [0.8, 1.25 + d], [0.88, 2 + d]]); P.erase(tooth); P.stroke(P.through(tooth, false, 4), { w: 1.4, p: 0.9, key: 133, rough: 0.2 });
        P.stroke(curvy(chin), { w: 1.9, p: 0.95, key: 141, rough: 0.5 });
        // the lips
        const up = curvy([[-0.12, -0.7], [-0.2, yu - 0.45], [-out + 0.2, yu - 0.12], [-out - 0.3, yu], [-out - 0.62, yu - 0.4], [-out - 0.55, yu - 0.95], [-1.35, -2.05]]), low = curvy([[0.15, yl + 1.1], [0.05, yl + 0.5], [-out + 0.25, yl + 0.12], [-out - 0.2, yl], [-out - 0.52, yl + 0.42], [-out - 0.15, yl + 1.05]]);
        for (const [i, q] of [up, low].entries()) { P.erase(q); P.hatch(q, { color: i ? 'red' : 'red', gap: 3.6, p: 0.34, key: 142 + i, angle: 0.2 }); P.stroke(q, { w: 1.7, p: 0.92, key: 144 + i, rough: 0.25 }); }
        // the little pipes: how wide it is, one slice after another
        pipes.ribs.forEach(([a, b], i) => { if (i % 2 === 0 && i < pipes.ribs.length - 1) P.line(...on(a), ...on(b), { w: 0.8, p: 0.6, color: 'blue', key: 150 + i, rough: 0.2, taper: 1 }); });
        // the two cords in the larynx, beating while it speaks
        const beat = loud > 0.05 && how === 'aloud' ? Math.abs(Math.sin(t * 38)) * 0.16 : how === 'whisper' && loud > 0.05 ? 0.2 : 0.05; for (const e of [-1, 1]) { const w = e < 0 ? 7.15 : 8.32, m = 7.74 + e * (0.06 + beat), q = map([[w, 8.8], [m, 9.15], [w, 9.55]]); P.hatch(q, { color: 'pink', gap: 2.6, p: 0.6, key: 171 + e, angle: 0.1 }); P.stroke(P.through(q, false, 4), { w: 1.4, p: 0.9, key: 174 + e, rough: 0.15 }); }
        // what comes out
        if (loud > 0.05) for (let i = 0; i < 4; i++) { const k = ((t * 1.5 + i / 4) % 1), r = 14 + k * 46, a = Math.sin(k * Math.PI) * loud; if (a > 0.1) P.arc(X0 - (out + 0.2) * U, Y0 + (yu + yl) / 2 * U, r, Math.PI - 0.5, 1, { w: 1.4, p: 0.75 * a, color: 'blue', key: 181 + i }); }
      }

      // ---- the notes that get through
      function graph(P) {
        const x0 = 12, x1 = 186, y0 = H - 17, tall = 58, db = v => clamp((20 * Math.log10(v) + 17) / 46, 0, 1.12) * tall, X = f => x0 + (x1 - x0) * f / TOP, at = f => { const q = f / GRID, i = Math.min(heard.curve.length - 2, Math.floor(q)); return lerp(heard.curve[i], heard.curve[i + 1], q - i); };
        P.line(x0 - 4, y0, x1 + 4, y0, { w: 1.1, p: 0.7, key: 201 }); P.text('low notes', x0 - 2, y0 + 12.5, { size: 10.5, color: 'soft' }); P.text('high notes', x1 + 2, y0 + 12.5, { size: 10.5, color: 'soft', align: 'right' });
        if (how === 'whisper') { const q = [[x0, y0]]; for (let f = 60; f <= TOP; f += 105) q.push([X(f), y0 - db(at(f)) * 0.96]); q.push([x1, y0]); P.hatch(q, { color: 'soft', gap: 2.6, p: 0.34, key: 210, angle: 1.45, loose: 2, w: 1 }); }
        else for (let f = 112, i = 0; f < TOP; f += 112, i++) { const h = db(at(f)); if (h > 1) P.line(X(f), y0, X(f), y0 - h, { w: 1.1, p: 0.55, color: 'soft', key: 210 + i, rough: 0.2, taper: 1 }); }
        const q = []; for (let f = 40; f <= TOP; f += 52) q.push([X(f), y0 - db(at(f)) - 1.5]); P.stroke(q, { w: 1.7, p: 0.92, color: 'blue', key: 260, rough: 0.2 });
        const [a, b] = heard.peaks, near = b && X(b[0]) - X(a[0]) < 42; [a, b].forEach((v, i) => { if (!v) return; const t = Math.round(v[0] / 10) * 10 + ' Hz', w = P.width(t, 10.5, 700), px = X(v[0]); P.text(t, Math.max(3, near ? (i ? Math.max(px - 5, w + 9) : px + 5 - w) : px - w / 2), y0 - db(at(v[0])) - 6, { size: 10.5, color: 'red', weight: 700 }); });
      }

      return {
        state: () => ({ x, y, lips, how, want, vowel: vowel[0], line: vowel[3], peaks: heard.peaks.map(p => Math.round(p[0])), loud, busy, pulled }), put(a, b, l) { [x, y] = limit(a, b); goal = null; if (l != null) { want = l; } lips = lipsGoal(); measure(); }, machine: () => machine,
        resize(u) { sheet = document.createElement('canvas'); sheet.width = Math.round(400 * u); sheet.height = Math.round(H * u); const P = window.Pencil.create(window.Pencil.on(sheet)); P.ctx.setTransform(u, 0, 0, u, 0, 0); P.begin(u, 0); still(P); },
        down(px, py) { const [hx, hy] = on([x, y]); if (Math.hypot(px - hx, py - hy) > 46) return false; held = [px - hx, py - hy]; goal = null; pulled = true; speak(true); measure(); },
        drag(px, py) { [x, y] = limit((px - held[0] - X0) / U, (py - held[1] - Y0) / U); goal = null; if (!api.running) { lips = lipsGoal(); measure(); } },
        // a phone lets a page make a sound only once the finger is lifted: then it says what it was going to
        up() { held = null; const late = how !== 'off' && room && room.ctx.state !== 'running'; until = late ? 1 : 0.12; if (late) speak(true); },
        hover(px, py) { const [hx, hy] = on([x, y]); return Math.hypot(px - hx, py - hy) < 46 ? 'grab' : 'default'; },
        hide: hush,
        step(dt) {
          const k = api.reduced ? 1 : 1 - Math.exp(-dt * 13), ox = x, oy = y, ol = lips;
          if (goal) { x += (goal[0] - x) * k; y += (goal[1] - y) * k; if (Math.hypot(goal[0] - x, goal[1] - y) < 0.015) { [x, y] = goal; goal = null; } }
          lips += (lipsGoal() - lips) * k; if (Math.abs(lips - lipsGoal()) < 0.01) lips = lipsGoal();
          if (ox !== x || oy !== y || ol !== lips || held) measure();
          if (busy && !held) { until -= dt; if (until <= 0) speak(false); }
          loud += ((busy && how !== 'off' ? 1 : 0) - loud) * (1 - Math.exp(-dt * 9)); if (!busy && !goal && !held && loud < 0.03) { loud = 0; api.run(false); }
        },
        draw(P, t) {
          const c = api.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(sheet, 0, 0); c.restore();
          moving(P, api.reduced ? 0.3 : t); graph(P);
          const [hx, hy] = on([x, y]); P.eraseDisc(hx, hy, 9); P.circle(hx, hy, 8.5, { color: 'red', w: 1.8, p: 0.95, key: 301 }); P.arrow(hx - 3.6, hy, hx + 3.6, hy, { color: 'red', w: 1, head: 3.4, key: 302 }); P.line(hx, hy - 4, hx, hy + 4, { color: 'red', w: 1, key: 303, taper: 1 });
          if (!pulled) { const w = P.width('pull this', 14, 700); P.eraseDisc(hx - 13, hy + 24, w / 2 + 4, 9); P.text('pull this', hx - 13, hy + 28.5, { size: 14, color: 'red', weight: 700, align: 'center' }); }
        },
      };
    },
  });
})();
