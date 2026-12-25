/* The notebook's moving drawings, part one: walkers that evolve a nose (Terrarium), two plates
   and the rain (Globe), a tune with and without a memory (Music box), and a hundred quick games
   under three sets of rules (Lanterns). */
(function () {
  'use strict';
  const C = window.Corner, { define } = window.Sketch, TAU = Math.PI * 2;
  const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const plural = (n, one, many) => (n === 1 ? one : many);

  // ------------------------------------------------------------------ Terrarium
  // Twelve creatures walk blind from the same spot. Each has two eyes wired to its legs and a
  // habit of turning. The three that do best are copied with small mistakes.
  define('walkers', {
    h: 392, touch: 'none',
    make(api) {
      const N = 12, KEEP = 3, STEPS = 120, START = [200, 262], BOX = [10, 10, 390, 284];
      // this first family is one that learns the leaf's place and not its smell
      let r = C.rng('w242'), before = 0, leaf, pop, walks, gen, log, anim, roam = false, auto = 0, held = false, touched = false;

      const fresh = () => ({ a: r.normal(0, 0.3), b: r.normal(0, 0.3), c: r.normal(0, 0.8) });
      const child = p => ({ a: p.a + r.normal(0, 0.18), b: p.b + r.normal(0, 0.18), c: p.c + r.normal(0, 0.18) });
      function walk(g, to) {
        let [x, y] = START, h = -Math.PI / 2, best = 1e9, ate = -1;
        const pts = [[x, y]];
        for (let i = 0; i < STEPS; i++) {
          const dx = to[0] - x, dy = to[1] - y, d = Math.hypot(dx, dy);
          if (d < best) best = d;
          if (d < 12) { ate = i; break; }
          const side = wrap(Math.atan2(dy, dx) - h), bright = 1 / (1 + d / 160);
          const eye = o => { const c = Math.cos((side - o) * 0.8); return c > 0 ? c * c * bright : 0; };
          h += Math.tanh(g.a * eye(-0.9) + g.b * eye(0.9) + g.c) * 0.12;
          x += Math.cos(h) * 3.2; y += Math.sin(h) * 3.2;
          if (x < BOX[0] || x > BOX[2] || y < BOX[1] || y > BOX[3]) { best += 10; break; }
          pts.push([x, y]);
        }
        return { g, pts, h, ate, score: ate >= 0 ? ate * 0.1 - 40 : best };
      }
      function look() {
        walks = pop.map(g => walk(g, leaf));
        const order = walks.slice().sort((p, q) => p.score - q.score);
        walks.forEach(w => { w.kept = order.indexOf(w) < KEEP; });
        return order;
      }
      const found = () => walks.filter(w => w.ate >= 0).length;
      const wander = () => { leaf = [r.float(50, 350), r.float(40, 170)]; };
      function start() { gen = 1; log = []; leaf = [300, 96]; pop = Array.from({ length: N }, fresh); look(); log.push({ n: found() }); go(); }
      function next() {
        const best = look().slice(0, KEEP).map(w => w.g);
        pop = best.slice(); while (pop.length < N) pop.push(child(r.pick(best)));
        if (roam) wander();
        gen++; look(); log.push({ n: found(), moved: roam }); if (log.length > 40) log.shift();
        go();
      }
      function go() { anim = api.reduced ? 1 : 0; if (!api.reduced) api.run(true); tell(); }
      function tell() {
        const n = found();
        api.say(anim < 1 ? `Generation ${gen} sets off.` : `Generation ${gen}: ${n} of 12 found the leaf. ${n === 0 ? 'The three that came closest have the children.' : gen > 5 && !touched && !roam ? 'Now move the leaf and see what they really learned.' : 'The three best have the children.'}`);
      }
      api.button('Next generation', () => { auto = 0; next(); }, { cls: 'main' });
      api.button('Ten more', () => { auto = 9; next(); });
      api.button('Start again', () => { auto = 0; touched = false; r = C.rng(); start(); });
      api.check('Move the leaf every time', roam, v => { roam = v; });
      start(); anim = 1; tell();

      function creature(P, x, y, h, o) {
        const c = Math.cos(h), s = Math.sin(h), at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
        const body = P.ring(x, y, 7.5, 5.6, h, 0, TAU);
        P.erase(body); P.hatch(body, { gap: 2.2, p: o.kept ? 0.6 : 0.3, color: o.kept ? 'green' : 'soft', key: o.key }); P.stroke(body, { w: 1, key: o.key, rough: 0.2, color: o.color });
        for (const v of [-3.4, 3.4]) { const e = at(5, v); P.eraseDisc(e[0], e[1], 2.2); P.circle(e[0], e[1], 2.1, { w: 0.7, key: o.key }); const p = at(5.8, v); P.dot(p[0], p[1], 0.9); }
      }
      return {
        state: () => ({ gen, leaf, found: found(), log, pop, walks, api }),
        // for tools: how a population raised on one leaf does when it's put somewhere else
        trial(seed, gens) { r = C.rng(seed); roam = false; start(); for (let i = 1; i < gens; i++) next(); const here = found(), old = leaf; leaf = [100, 96]; look(); const there = found(); leaf = old; look(); return [here, there]; },
        step(dt) {
          const was = anim;
          anim = Math.min(1, anim + dt / (auto ? 0.45 : 1.5));
          if (anim >= 1 && was < 1) { tell(); if (auto > 0) { auto--; next(); } else api.run(false); }
        },
        down(x, y) { if (Math.hypot(x - leaf[0], y - leaf[1]) > 26) return false; held = true; auto = 0; anim = 1; before = found(); api.run(false); },
        drag(x, y) { leaf = [C.clamp(x, 26, 374), C.clamp(y, 26, 270)]; touched = true; look(); anim = 1; const n = found(); api.say(`Generation ${gen}, leaf moved: ${n} of 12 find it now${before < 3 ? '.' : n <= before * 0.5 ? `, and ${before} did before. They had learned the place, not the smell.` : `, and ${before} did before. These can smell.`}`); },
        up() { held = false; log.push({ n: found(), moved: true, same: true }); if (log.length > 40) log.shift(); },
        hover: (x, y) => (Math.hypot(x - leaf[0], y - leaf[1]) < 26 ? 'grab' : 'default'),
        draw(P) {
          // the paths, faint; the three that will have children in green
          const upto = Math.round(anim * STEPS);
          for (const pass of [false, true]) walks.forEach((w, i) => {
            if (w.kept !== pass || (pass && anim < 1)) return;
            const pts = w.pts.slice(0, Math.max(2, upto)); P.stroke(pts, { w: pass ? 1.5 : 0.9, p: pass ? 0.8 : 0.42, color: pass ? 'green' : 'soft', key: 100 + i, rough: 0.35 });
          });
          if (anim < 1) walks.forEach((w, i) => P.stroke(w.pts.slice(0, Math.max(2, upto)), { w: 0.9, p: 0.45, color: 'soft', key: 100 + i, rough: 0.35 }));
          // where they start
          P.boil = 0; P.line(188, 276, 212, 276, { p: 0.5, w: 0.9, key: 5 }); P.text('start', 218, 280, { size: 11, color: 'soft' });
          // the leaf
          const [lx, ly] = leaf, tilt = -0.5, lf = P.through([[-15, 0], [-6, -7.5], [6, -6], [15, 0], [6, 6], [-6, 7.5]].map(([u, v]) => [lx + u * Math.cos(tilt) - v * Math.sin(tilt), ly + u * Math.sin(tilt) + v * Math.cos(tilt)]), true);
          P.erase(lf); P.hatch(lf, { color: 'green', gap: 2.4, p: 0.62, key: 21, angle: 0.5 }); P.stroke(lf, { color: 'green', w: 1.2, key: 22, rough: 0.2 });
          P.line(lx - 19 * Math.cos(tilt), ly - 19 * Math.sin(tilt), lx + 11 * Math.cos(tilt), ly + 11 * Math.sin(tilt), { color: 'green', w: 0.9, key: 23 });
          if (!touched && !held) { P.text('drag me', lx + 24, ly - 14, { size: 13, color: 'green', rot: -0.06 }); }
          // the walkers
          P.boil = api.running ? api.boil : 0;
          walks.forEach((w, i) => { const k = Math.min(upto, w.pts.length - 1), p = w.pts[k], q = w.pts[Math.max(0, k - 1)]; if (k > 0 || i === 0) creature(P, p[0], p[1], k > 0 ? Math.atan2(p[1] - q[1], p[0] - q[0]) : -Math.PI / 2, { key: 300 + i, kept: w.kept && anim >= 1 }); });
          P.boil = 0;
          // generation by generation: how many found it
          const x0 = 34, y0 = 382, w = 214, top = 318, shown = log.slice(-24);
          P.line(x0, y0, x0 + w, y0, { w: 0.9, p: 0.6, key: 31 }); P.line(x0, y0, x0, top - 4, { w: 0.9, p: 0.6, key: 32 });
          P.text('12', x0 - 6, top + 5, { size: 10, align: 'right', color: 'soft' }); P.text('0', x0 - 6, y0 + 2, { size: 10, align: 'right', color: 'soft' });
          P.text('how many found it', x0 + 8, top - 8, { size: 11, color: 'soft' });
          shown.forEach((d, i) => {
            const x = x0 + 9 + i * 8.7, h = d.n / 12 * (y0 - top); if (h > 0) P.line(x, y0, x, y0 - h, { w: 4, p: d.same ? 0.5 : 0.82, color: d.moved ? 'orange' : 'green', key: 400 + i, taper: 0 }); else P.dot(x, y0 - 2, 1, 'soft');
          });
          // how the best one is wired
          const best = walks.slice().sort((p, q) => p.score - q.score)[0].g, bx = 318, by = 352;
          P.text('inside the best one', bx, 310, { size: 11, color: 'soft', align: 'center' });
          const eyeL = [bx - 34, by - 18], eyeR = [bx + 34, by - 18], turn = [bx, by + 24], wire = (from, v, key) => { const k = Math.min(1, Math.abs(v) / 1.6); P.arrow(from[0], from[1], turn[0] + (from[0] < bx ? -9 : 9), turn[1] - 9, { w: 0.6 + k * 3.4, p: 0.35 + k * 0.5, color: v < 0 ? 'blue' : 'red', key, head: 5 + k * 3 }); };
          wire(eyeL, best.a, 51); wire(eyeR, best.b, 52);
          for (const [e, k] of [[eyeL, 61], [eyeR, 62]]) { P.eraseDisc(e[0], e[1], 8); P.circle(e[0], e[1], 8, { key: k, w: 1 }); P.dot(e[0], e[1] - 2, 2.6); }
          P.eraseDisc(turn[0], turn[1], 9); P.circle(turn[0], turn[1], 9, { key: 63, w: 1 }); const hab = C.clamp(best.c, -1.6, 1.6);
          const by2 = -Math.sign(hab) * (0.5 + Math.abs(hab) * 0.9), col = best.c < 0 ? 'blue' : 'red', wd = 0.8 + Math.abs(hab) * 1.8, tip = Math.PI / 2 + by2, ex = turn[0] + Math.cos(tip) * 15, ey = turn[1] + Math.sin(tip) * 15, dir = tip + Math.sign(by2) * Math.PI / 2;
          P.arc(turn[0], turn[1], 15, Math.PI / 2, by2, { w: wd, color: col, p: 0.75, key: 64, taper: 0 });
          for (const q of [-0.5, 0.5]) P.line(ex, ey, ex - Math.cos(dir + q) * (4 + wd), ey - Math.sin(dir + q) * (4 + wd), { w: wd * 0.8, color: col, p: 0.75, key: 66 + q });
          P.text('left', eyeL[0] - 12, eyeL[1] + 4, { size: 10, align: 'right', color: 'soft' }); P.text('right', eyeR[0] + 12, eyeR[1] + 4, { size: 10, color: 'soft' }); P.text('habit', turn[0] + 20, turn[1] + 8, { size: 10, color: 'soft' });
        },
      };
    },
  });

  // ------------------------------------------------------------------ Globe
  // Two plates in section. Push them together and the ground folds up; the wind comes off the
  // sea, drops its rain climbing the near side, and has none left for the far side.
  define('plates', {
    h: 372, touch: 'none',
    make(api) {
      const SEA = 236, EDGE = 236, n = 101, X = i => i * 4, r = C.rng('plates');
      const rough = Array.from({ length: n }, (_, i) => 0.62 + 0.38 * Math.abs(Math.sin(i * 0.41 + 0.6)) * (0.7 + 0.3 * Math.sin(i * 1.7)) - 0.12 * Math.abs(Math.sin(i * 0.93)));
      const plants = Array.from({ length: 26 }, (_, i) => ({ x: 92 + i * 12 + r.float(-3, 3), s: r.float(0.75, 1.15), k: r() }));
      const puffs = Array.from({ length: 5 }, (_, i) => ({ o: i * 97 + r.float(-12, 12), y: r.float(34, 58), s: r.float(0.85, 1.15) }));
      let c = 0, shown = 0, sky = 0, from = null, moved = false;

      // the height of the ground at x, for a push of c
      function ground(x, c) {
        const coast = C.smoothstep(52, 104, x), land = SEA + 14 - 32 * coast - 5 * Math.sin(x * 0.021) * coast;
        if (c >= 0) { const w = 34 + c * 26, d = (x - EDGE) / w; return land - c * 150 * Math.exp(-d * d) * rough[C.clamp(Math.round(x / 4), 0, n - 1)]; }
        const g = -c * 46, d = Math.abs(x - EDGE), sink = -c * 74 * (1 - C.smoothstep(g * 0.7, g + 34, d));
        // stepped down in blocks, as a rift is, with new rock welling up in the middle
        const step = Math.round(sink / 13) * 13 * 0.65 + sink * 0.35;
        return land + step - (c < -0.3 ? 16 * Math.exp(-Math.pow(d / 13, 2)) * Math.min(1, (-c - 0.3) * 3) : 0);
      }
      // how wet it is: air climbing a slope loses its water, and it starts with only so much
      function weather(c) {
        const air = new Float32Array(n), wet = new Float32Array(n); let w = 1;
        for (let i = 0; i < n; i++) {
          const x = X(i), up = Math.max(0, ground(x, c) - ground(x + 16, c)) / 16, fall = Math.min(0.12, 0.0035 + up * 0.055) * (x < 84 ? 0 : 1);
          air[i] = w; wet[i] = fall * w; w -= fall * w;
          if (c < -0.35 && Math.abs(x - EDGE) < -c * 40) w = Math.min(1, w + 0.02);
        }
        return { air, wet };
      }
      let W = weather(0);
      const slider = api.range('Push the plates', -1, 1, 0.01, 0, v => set(v), ['apart', 'together']);
      function set(v) {
        c = C.clamp(v, -1, 1); if (Math.abs(+slider.value - c) > 0.004) slider.value = c; W = weather(c);
        const dry = W.air[88];
        api.say(c > 0.55 ? `Mountains. ${Math.round((1 - dry) * 100)}% of the rain falls before the far side, which dries out.` : c > 0.15 ? 'The ground folds. Clouds start to catch on it.' : c > -0.12 ? 'Nothing much happens in the middle of a plate.' : c > -0.45 ? 'Pulled apart, the ground drops in steps: a rift valley.' : 'The sea comes in, and new floor wells up along the crack.');
      }
      set(0); api.run(!api.reduced);

      function tree(P, x, y, s, k, wet, key) {
        // wet enough for trees, or grass, or nothing but a cactus
        if (wet > 0.44) {
          const h = 21 * s * (0.75 + 0.4 * Math.min(1, wet)), top = y - h, crown = k < 0.5 ? P.ring(x, top + 4, 6.4 * s, 8.6 * s, 0, 0, TAU) : [[x - 6 * s, top + 11], [x, top - 5], [x + 6 * s, top + 11]];
          P.line(x, y + 1, x, top + 6, { w: 1.3, p: 0.7, color: 'brown', key }); P.erase(crown); P.hatch(crown, { color: 'green', gap: 2.1, p: 0.62, key: key + 1 }); if (k < 0.5) P.stroke(crown, { color: 'green', w: 0.9, p: 0.7, key: key + 2, rough: 0.5 }); else P.poly(crown, { color: 'green', w: 0.9, p: 0.7, key: key + 2, over: 0.5 });
        } else if (wet > 0.27) {
          for (let i = -1; i <= 1; i++) P.line(x + i * 2.4, y + 1, x + i * 4.2, y - 6 * s, { w: 0.9, p: 0.55, color: wet > 0.35 ? 'green' : 'yellow', key: key + i + 1 });
        } else if (k < 0.34) {
          const h = 14 * s; P.line(x, y + 1, x, y - h, { w: 2.6, p: 0.6, color: 'teal', key }); P.curve([[x, y - h * 0.4], [x + 5, y - h * 0.45], [x + 5, y - h * 0.8]], { w: 1.7, p: 0.55, color: 'teal', key: key + 1 });
        } else if (k < 0.6) P.curve([[x - 5, y + 2], [x - 1, y - 2], [x + 5, y + 2]], { w: 0.9, p: 0.5, color: 'brown', key });
      }
      return {
        state: () => ({ c, W }), set,
        step(dt, t) { sky = t; shown += (c - shown) * Math.min(1, dt * 7); if (Math.abs(shown - c) < 0.002) shown = c; },
        down(x) { from = [x, c, x > EDGE ? -1 : 1]; moved = true; },
        drag(x) { set(from[1] + from[2] * (x - from[0]) / 90); },
        up() { from = null; },
        hover: (x, y) => (y > 180 ? 'ew-resize' : 'default'),
        draw(P) {
          if (api.reduced) shown = c;
          const k = shown, wx = shown === c ? W : weather(shown), top = []; for (let i = 0; i < n; i++) top.push([X(i), ground(X(i), k)]);
          const at = x => ground(C.clamp(x, 0, 400), k), wetAt = x => { const i = C.clamp(Math.round(x / 4), 0, n - 1); let s = 0, m = 0; for (let j = -5; j <= 5; j++) if (wx.wet[i + j] !== undefined) { s += wx.wet[i + j]; m++; } return s / m / 0.0033; };
          const root = x => 300 + Math.max(0, k) * 44 * Math.exp(-Math.pow((x - EDGE) / 58, 2)), gap = Math.max(0, -k) * 30, sx = x => x + (x > EDGE ? Math.max(0, -k) : -Math.max(0, -k)) * 10 * C.smoothstep(0, 60, Math.abs(x - EDGE));
          // the sun, and the wind with its water
          P.circle(362, 34, 13, { color: 'yellow', w: 1.2, key: 1 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P.line(362 + Math.cos(a) * 18, 34 + Math.sin(a) * 18, 362 + Math.cos(a) * 24, 34 + Math.sin(a) * 24, { color: 'yellow', w: 1, p: 0.7, key: 2 + i }); }
          P.boil = api.boil;
          for (const [i, q] of puffs.entries()) {
            const x = C.wrap(q.o + sky * 13, 486) - 40, water = wx.air[C.clamp(Math.round(x / 4), 0, n - 1)], edge = C.smoothstep(-40, 10, x) * (1 - C.smoothstep(400, 440, x)), s = q.s * (0.35 + 0.75 * water) * edge * (water > 0.16 ? 1 : water / 0.16);
            if (s < 0.12) continue;
            const y = Math.min(q.y, at(x) - 66), cl = P.through([[-21, 4], [-15, -6], [-5, -8], [2, -14], [12, -9], [20, -5], [22, 4], [8, 7], [-10, 7]].map(([u, v]) => [x + u * s, y + v * s]), true);
            const rain = wetAt(x), drops = Math.min(14, Math.round(rain * 5.2 * s)) * (x > 88 ? 1 : 0);
            P.erase(cl); P.hatch(cl, { gap: 3.2, p: 0.2 + 0.3 * Math.min(1, rain * 0.4), color: 'soft', key: 40 + i, angle: 0 }); P.stroke(cl, { w: 1.1, p: 0.65, key: 60 + i });
            for (let d = 0; d < drops; d++) { const dx = x - 15 * s + d * 30 * s / Math.max(1, drops - 1), y1 = y + 11 * s, g = at(dx) - 2, f = C.wrap(sky * 1.6 + d * 0.37 + i * 0.2, 1), ya = y1 + (g - y1) * f; if (g > y1 + 6) P.line(dx - f * 5, ya, dx - f * 5 - 2.6, Math.min(g, ya + 11), { color: 'blue', w: 1.2, p: 0.72, key: 80 + i * 16 + d }); }
          }
          P.boil = 0;
          for (let i = 0; i < 3; i++) P.arrow(8, 86 + i * 15, 44 + i * 7, 84 + i * 15, { bend: 0.05, w: 0.9, p: 0.4, color: 'blue', key: 200 + i, head: 5 });
          P.text('wind', 12, 78, { size: 11, color: 'blue' });
          // the plates: rock in section, its layers folding along with it
          const crust = (a, b, key, color) => {
            const q = top.filter(p => p[0] >= a && p[0] <= b).map(p => [sx(p[0]), p[1]]), foot = []; for (let x = b; x >= a; x -= 8) foot.push([sx(x), root(x)]);
            const poly = q.concat(foot); P.erase(poly); P.hatch(poly, { gap: 6.5, p: 0.26, color, angle: a ? 0.5 : -0.5, key });
            for (let l = 1; l <= 3; l++) P.stroke(q.filter((_, i) => i % 2 === 0).map(([x, y], i) => { const u = l / 4; return [x, y + (root(x) - y) * u + Math.sin(i * 0.9 + l) * 1.2 * (k > 0.1 ? 2 : 1)]; }), { w: 0.8, p: 0.42, color: 'brown', key: key + l });
            P.stroke(foot, { w: 1, p: 0.55, key: key + 5 }); P.stroke(q, { w: 1.5, p: 0.85, key: key + 6, rough: 0.4, twice: true });
          };
          // the sea, on the left and in the rift
          const sea = (a, b, key) => { const q = []; for (let x = a; x <= b; x += 4) q.push([x, Math.max(SEA, at(x))]); if (q.length < 3) return; const poly = [[a, SEA], [b, SEA]].concat(q.reverse()); P.hatch(poly, { color: 'blue', gap: 3.2, angle: 0, p: 0.5, key }); P.stroke([[a, SEA], [(a + b) / 2, SEA + 0.6], [b, SEA]], { color: 'blue', w: 1.1, key: key + 1, rough: 0.8 }); };
          crust(0, EDGE - gap * 0.35, 300, 'orange'); crust(EDGE + gap * 0.35, 400, 320, 'brown');
          sea(0, 92, 340); if (k < -0.42) sea(EDGE - 60, EDGE + 60, 350);
          P.line(EDGE, at(EDGE) + 2, EDGE + (k > 0 ? 16 * k : 0), root(EDGE) + 4, { w: 1.4, p: 0.8, color: 'red', key: 360 });
          // what is under them
          if (k < -0.2) for (let i = -1; i <= 1; i++) P.arrow(EDGE + i * 13, 352, EDGE + i * 9, 316 - (i ? 0 : 6), { color: 'red', w: 1.3, p: 0.5 + -k * 0.3, key: 370 + i }); else for (const s of [-1, 1]) P.arrow(EDGE + s * (k > 0.1 ? 150 : 128), 346, EDGE + s * (k > 0.1 ? 96 : 104), 346, { color: 'red', w: 0.9 + Math.max(0, k), p: 0.3 + Math.max(0, k) * 0.45, key: 380 + s, bend: 0.06 });
          // snow on what is high enough
          if (k > 0.5) { const cap = top.filter(p => p[1] < 132); if (cap.length > 1) { const q = cap.concat(cap.slice().reverse().map(([x, y], i) => [x, Math.min(138, y + 9 + (i % 2) * 5)])); P.erase(q); P.stroke(cap, { w: 1.6, p: 0.9, key: 390 }); P.stroke(cap.map(([x, y], i) => [x, Math.min(138, y + 9 + (i % 2) * 5)]), { w: 0.8, p: 0.5, color: 'blue', key: 391 }); } }
          plants.forEach((q, i) => { const x = sx(q.x), y = at(q.x); if (y < 158 || y > SEA - 2 || (k < -0.25 && Math.abs(q.x - EDGE) < gap * 1.7)) return; tree(P, x, y, q.s, q.k, wetAt(q.x), 500 + i * 6); });
          // plate arrows
          if (!moved || from) for (const s of [-1, 1]) { const d = k >= 0 ? -s : s, x = EDGE + s * 96; P.arrow(x, 276, x + d * 34, 276, { w: 2.4, p: 0.8, color: 'red', key: 700 + s, head: 9 }); }
          if (k > 0.5) { P.text('wet side', 128, 162 - k * 30, { size: 12, color: 'blue', rot: -0.1 }); P.text('dry side', 318, 176, { size: 12, color: 'orange' }); }
        },
      };
    },
  });

  // ------------------------------------------------------------------ Music box
  // Four bars. The first is yours; the others say it again a step higher, then lower, then come
  // home. Without a memory the other three are just notes in the right key.
  define('motif', {
    h: 292, touch: 'manipulation',
    make(api) {
      const COLS = 16, ROWS = 12, X0 = 34, DX = 22.4, Y0 = 54, DY = 17, BASE = 2;
      const SCALE = [0, 2, 4, 5, 7, 9, 11], midi = s => 72 + 12 * Math.floor(s / 7) + SCALE[C.wrap(s, 7)];
      const ROOTS = [0, 1, -3, 0], NAMES = ['C', 'Dm', 'G', 'C'], r = C.rng('motif');
      let mine = [2, 4, 3, 1], memory = true, noise = [], playing = false, t0 = 0, sent = 0, synth = null, timer = 0, lit = -1;
      const scatter = () => { noise = Array.from({ length: COLS }, () => r.int(-BASE, ROWS - BASE - 1)); };
      scatter();
      // the note in each column, in steps of the scale above C
      function tune() {
        const out = mine.slice();
        for (let bar = 1; bar < 4; bar++) for (let i = 0; i < 4; i++) {
          const m = mine[i];
          if (!memory) out.push(m == null ? null : noise[bar * 4 + i]);
          else if (bar < 3) out.push(m == null ? null : C.clamp(m + ROOTS[bar], -BASE, ROWS - BASE - 1));
          else out.push(i < 2 ? m : i === 2 ? (m == null ? null : 1) : 0);
        }
        return out;
      }
      const secs = 0.3;
      function play() {
        if (playing) { stop(); return; }
        if (!synth) synth = window.BoxSynth && window.BoxSynth.create();
        if (!synth) { api.say('This browser has no sound for me to use.'); return; }
        synth.resume(); playing = true; t0 = synth.now + 0.12; sent = 0; playBtn.textContent = 'Stop';
        timer = setInterval(send, 60); send(); api.run(true);
      }
      function send() {
        const now = synth.now, notes = tune();
        while (sent < COLS + 3 && t0 + sent * secs < now + 0.25) {
          const at = t0 + sent * secs, s = notes[sent];
          if (s != null && sent < COLS) synth.pluck(midi(s), at, 0.9);
          if (sent < COLS && sent % 4 === 0) { const root = midi(ROOTS[sent / 4]) - 12; synth.pluck(root, at, 0.55); synth.pluck(root + 7, at + secs * 2, 0.34); }
          sent++;
        }
        if (now > t0 + (COLS + 3) * secs) stop();
      }
      function stop() { playing = false; clearInterval(timer); lit = -1; api.run(false); playBtn.textContent = 'Play'; api.redraw(); }
      const tell = () => api.say(memory ? 'Bar one is yours. Two says it a step higher, three says it lower, four brings it home.' : 'Bar one is yours. The rest are notes from the same scale, picked without looking back.');
      const playBtn = api.button('Play', play, { cls: 'main' });
      api.check('With a memory', memory, v => { memory = v; if (!v) scatter(); tell(); });
      api.button('Another first bar', () => { mine = [r.int(0, 5), r.int(0, 6), r.chance(0.2) ? null : r.int(0, 6), r.int(0, 5)]; tell(); });
      tell();
      const pos = (i, s) => [X0 + DX * (i + 0.5), Y0 + DY * (ROWS - 1 - (s + BASE))];
      const bend = [1, 1.25, 1];
      return {
        state: () => ({ mine, memory, playing, notes: tune(), get synth() { return synth; } }),
        hide() { if (playing) stop(); },
        down(x, y) {
          const i = Math.floor((x - X0) / DX), s = Math.round(ROWS - 1 - (y - Y0) / DY) - BASE;
          if (i < 0 || i > 3 || s < -BASE || s > ROWS - BASE - 1) return false;
          mine[i] = mine[i] === s ? null : s;
        },
        hover: (x, y) => (x > X0 && x < X0 + DX * 4 && y > Y0 - 10 && y < Y0 + DY * ROWS ? 'pointer' : 'default'),
        step() { const c = synth ? Math.floor((synth.now - t0) / secs) : -1; lit = c >= 0 && c < COLS ? c : -1; },
        draw(P) {
          const notes = tune(), y1 = Y0 - 9, y2 = Y0 + DY * (ROWS - 1) + 9;
          // the strip
          for (let s = 0; s < ROWS; s++) { const y = Y0 + DY * s, home = C.wrap(ROWS - 1 - s - BASE, 7) === 0; P.line(X0 - 4, y, X0 + DX * COLS + 4, y, { w: home ? 0.9 : 0.7, p: home ? 0.34 : 0.16, key: 10 + s, taper: 0 }); if (home) P.text('C', X0 - 10, y + 4, { size: 11, align: 'right', color: 'soft' }); }
          for (let b = 0; b <= 4; b++) P.line(X0 + DX * 4 * b, y1, X0 + DX * 4 * b, y2, { w: 1.1, p: b % 4 ? 0.45 : 0.8, key: 40 + b, over: 3 });
          const box = [[X0 + 1, y1], [X0 + DX * 4 - 1, y1], [X0 + DX * 4 - 1, y2], [X0 + 1, y2]]; P.hatch(box, { color: 'orange', gap: 6, p: 0.2, key: 50 });
          for (let b = 0; b < 4; b++) P.text(NAMES[b], X0 + DX * 4 * b + 6, y2 + 17, { size: 12, color: 'soft' });
          P.text('yours', X0 + DX * 2, y1 - 26, { size: 14, color: 'orange', align: 'center' });
          if (playing && lit >= 0) { const x = X0 + DX * (lit + 0.5); P.line(x, y1 - 6, x, y2 + 6, { color: 'red', w: 1, p: 0.5, key: 60 }); }
          // the shape, traced through each bar
          for (let b = 0; b < 4; b++) {
            const q = []; for (let i = 0; i < 4; i++) if (notes[b * 4 + i] != null) q.push(pos(b * 4 + i, notes[b * 4 + i]));
            if (q.length > 1) P.stroke(q.length > 2 ? P.through(q) : q, { w: 1.1, p: 0.42, color: b === 0 ? 'orange' : memory ? 'teal' : 'soft', key: 70 + b });
          }
          notes.forEach((s, i) => {
            if (s == null) return;
            const [x, y] = pos(i, s), on = playing && lit === i, col = i < 4 ? 'orange' : memory ? 'teal' : 'lead';
            P.eraseDisc(x, y, 5.6); P.dot(x, y, on ? 7.5 : 5.2, col, on ? 0.95 : 0.8); P.circle(x, y, 5.2, { color: col, w: 0.9, key: 100 + i });
            if (on) for (let a = 0; a < 7; a++) { const t = a / 7 * TAU; P.line(x + Math.cos(t) * 10, y + Math.sin(t) * 10, x + Math.cos(t) * 15, y + Math.sin(t) * 15, { color: col, w: 1, key: 130 + a }); }
          });
          // who copied whom
          const say = memory ? ['a step higher', 'lower', 'and home'] : ['whatever', 'anything', 'who knows'];
          for (let b = 1; b < 4; b++) {
            const xa = X0 + DX * (4 * b - 1), xb = X0 + DX * (4 * b + 2); if (memory) P.arrow(xa, y1 - 8, xb, y1 - 8, { bend: -0.16 * bend[b - 1], color: 'teal', w: 1, p: 0.6, key: 160 + b, head: 5 });
            P.text(say[b - 1], X0 + DX * (4 * b + 2), y1 - 26, { size: 12, color: memory ? 'teal' : 'soft', align: 'center' });
          }
        },
      };
    },
  });

  // ------------------------------------------------------------------ Lanterns
  // The real rules and the real opponent, thinking for a blink: a hundred games under each of
  // the three sets of rules I went through, scored the way you score anything on paper.
  define('tally', {
    h: 344, touch: 'manipulation',
    make(api) {
      const L = window.Lanterns, AI = window.LanternAI, SIZE = 7, GAMES = 100;
      // strong: how many games in 100 the first player wins between players who look 30 times
      // further, measured with tools/lanterns_check.js (250, 250 and 1,000 games)
      const RULES = [
        { shared: false, tie: 'second', name: 'First try', strong: 62, text: 'Never hang one where their light falls.' },
        { shared: true, tie: 'second', name: 'Second try', strong: 34, text: 'Their light is fine, if yours falls there too.' },
        { shared: true, tie: 'first', name: 'The one I kept', strong: 46, text: 'The same, and a tie goes to whoever went first.' },
      ];
      const tallies = RULES.map(() => [0, 0]); let which = 0, busy = false, game = null, shown = null, r = C.rng('tally'), stopAt = 0;
      const newGame = () => { const q = RULES[which]; return L.create({ W: SIZE, H: SIZE, supply: 12, shared: q.shared, tie: q.tie, stones: L.garden(r, SIZE, SIZE) }); };
      shown = (() => { const s = newGame(); for (let i = 0; i < 9 && !s.over; i++) { const S = AI.createSearch(s, { random: r }); S.run(60); L.play(s, S.best()); } return s; })();
      function tell() {
        const [a, b] = tallies[which], n = a + b;
        const q = RULES[which]; api.say(!n ? q.text : `${n} ${plural(n, 'game', 'games')}: whoever went first won ${a}. Between careful players it’s ${q.strong} in 100, the red mark.`);
      }
      function toggle() { if (busy) { busy = false; btn.textContent = 'Play 100 games'; api.run(false); return; } if (tallies[which][0] + tallies[which][1] >= GAMES * 2) tallies[which] = [0, 0]; stopAt = tallies[which][0] + tallies[which][1] + GAMES; busy = true; game = null; btn.textContent = 'Stop'; api.run(true); }
      const btn = api.button('Play 100 games', toggle, { cls: 'main' });
      api.choice('Rules', RULES.map((q, i) => [i, q.name]), 0, v => { which = v; if (busy) toggle(); tell(); });
      tell();
      return {
        state: () => ({ tallies, busy, which }),
        hide() { if (busy) toggle(); },
        step() {
          const t0 = performance.now();
          while (busy && performance.now() - t0 < 11) {
            if (!game) game = newGame();
            const S = AI.createSearch(game, { random: r }); S.run(40); L.play(game, S.best());
            if (game.over) { shown = game; tallies[which][L.winner(game) - 1]++; game = null; tell(); const [a, b] = tallies[which]; if (a + b >= stopAt) toggle(); }
          }
        },
        draw(P) {
          // the garden, as it stood at the end of the last game
          const s = shown, cell = 31, x0 = 16, y0 = 18, mid = i => [x0 + (i % SIZE + 0.5) * cell, y0 + (((i / SIZE) | 0) + 0.5) * cell];
          for (let i = 0; i <= SIZE; i++) { P.line(x0, y0 + i * cell, x0 + SIZE * cell, y0 + i * cell, { w: 0.8, p: 0.42, key: 10 + i, over: 2 }); P.line(x0 + i * cell, y0, x0 + i * cell, y0 + SIZE * cell, { w: 0.8, p: 0.42, key: 30 + i, over: 2 }); }
          for (let i = 0; i < s.N; i++) {
            const [x, y] = mid(i), q = cell / 2 - 2.5, sq = [[x - q, y - q], [x + q, y - q], [x + q, y + q], [x - q, y + q]];
            if (s.lit[1][i] && s.cell[i] !== 3) P.hatch(sq, { color: 'orange', gap: 4.4, p: 0.3, angle: -0.8, key: 100 + i });
            if (s.lit[2][i] && s.cell[i] !== 3) P.hatch(sq, { color: 'blue', gap: 4.4, p: 0.3, angle: 0.8, key: 200 + i });
          }
          for (let i = 0; i < s.N; i++) {
            const [x, y] = mid(i), who = s.cell[i]; if (!who) continue;
            if (who === 3) { const st = P.through([[-9, 5], [-7, -6], [2, -9], [9, -2], [7, 7]].map(([u, v]) => [x + u, y + v]), true); P.erase(st); P.hatch(st, { gap: 2.4, p: 0.5, key: 300 + i }); P.stroke(st, { w: 1.1, key: 350 + i }); continue; }
            const col = who === 1 ? 'orange' : 'blue', ray = s.kind[i] ? Math.PI / 4 : 0;
            P.eraseDisc(x, y, 8); P.dot(x, y, 6.6, col, 0.85); P.circle(x, y, 6.8, { color: col, w: 1, key: 400 + i });
            for (let a = 0; a < 4; a++) { const t = ray + a * Math.PI / 2; P.line(x + Math.cos(t) * 8.5, y + Math.sin(t) * 8.5, x + Math.cos(t) * 13, y + Math.sin(t) * 13, { color: col, w: 1.4, key: 450 + i * 4 + a }); }
          }
          // the score so far under each set of rules
          const bx = 254, bw = 132;
          P.text('went first', bx, 24, { size: 12, color: 'orange' }); P.text('second', bx + bw, 24, { size: 12, color: 'blue', align: 'right' });
          RULES.forEach((q, k) => {
            const y = 40 + k * 66, [a, b] = tallies[k], n = a + b, on = k === which;
            P.text(q.name, bx, y + 12, { size: 13, weight: on ? 700 : 500, a: on ? 0.95 : 0.6 });
            const box = [[bx, y + 20], [bx + bw, y + 20], [bx + bw, y + 38], [bx, y + 38]];
            if (n) { const m = bx + bw * a / n; P.hatch([[bx, y + 20], [m, y + 20], [m, y + 38], [bx, y + 38]], { color: 'orange', gap: 2.6, p: 0.6, key: 700 + k }); P.hatch([[m, y + 20], [bx + bw, y + 20], [bx + bw, y + 38], [m, y + 38]], { color: 'blue', gap: 2.6, p: 0.6, key: 710 + k, angle: 0.85 }); P.text(Math.round(a / n * 100) + '%', bx, y + 52, { size: 12, color: 'orange' }); P.text(Math.round(b / n * 100) + '%', bx + bw, y + 52, { size: 12, color: 'blue', align: 'right' }); }
            P.poly(box, { w: 1, p: 0.6, key: 720 + k * 5 }); P.line(bx + bw / 2, y + 16, bx + bw / 2, y + 42, { w: 0.9, p: 0.6, key: 750 + k }); if (n) { const m = bx + bw * q.strong / 100; P.line(m, y + 15, m, y + 43, { color: 'red', w: 2, p: 0.95, key: 755 + k }); } if (!n) P.text('not tried yet', bx + bw / 2, y + 52, { size: 11, color: 'soft', align: 'center' });
          });
          // tally marks, in fives
          const marks = (n, y, color, key) => { for (let i = 0; i < n; i++) { const g = Math.floor(i / 5), row = Math.floor(g / 12), x = 18 + (g % 12) * 30.6, yy = y + row * 21; if (i % 5 < 4) P.line(x + (i % 5) * 5, yy, x + (i % 5) * 5 - 0.6, yy + 14, { color, w: 1.3, p: 0.8, key: key + i }); else P.line(x - 4, yy + 11, x + 19, yy + 3, { color, w: 1.3, p: 0.8, key: key + i }); } };
          const [a, b] = tallies[which]; P.line(14, 250, 386, 250, { w: 0.8, p: 0.35, key: 760 });
          marks(Math.min(a, 120), 261, 'orange', 1000); marks(Math.min(b, 120), 261 + Math.max(1, Math.ceil(Math.min(a, 120) / 60)) * 21, 'blue', 1400);
          if (!a && !b) P.text('press play, and I’ll keep score', 200, 290, { size: 14, color: 'soft', align: 'center' });
        },
      };
    },
  });
})();
