/* The notebook's moving drawings, part two: ovals that make a spiral (Telescope), a plant that
   answers the shears (Garden), three manners of a school (Aquarium) and every position of a
   small puzzle (Puzzle box). */
(function () {
  'use strict';
  const C = window.Corner, { define } = window.Sketch, TAU = Math.PI * 2;

  // ------------------------------------------------------------------ Telescope
  // Thirty ovals, each turned a little more than the one inside it. Where they crowd, there are
  // arms, though no star stays in one.
  define('spiral', {
    h: 366, touch: 'pan-y',
    make(api) {
      const CX = 200, CY = 183, N = 30, STEP = 5.6, r = C.rng('spiral'), A = i => 14 + i * STEP;
      const stars = []; for (let i = 0; i < N; i++) { const n = 9 + Math.round(i * 0.9), o = r() * TAU; for (let k = 0; k < n; k++) stars.push({ i, a: o + k / n * TAU + r.float(-0.12, 0.12), k: r() }); }
      let twist = 0, squash = 0.5, tracks = true, from = null;
      const tw = api.range('Turn each one more', 0, 13, 0.1, 0, v => { twist = v; tell(); }, ['none', '13°']);
      const sq = api.range('Squash them', 0, 1, 0.01, squash, v => { squash = v; tell(); }, ['round', 'flat']);
      api.check('Draw the ovals', tracks, v => { tracks = v; });
      function tell() {
        api.say(squash < 0.08 ? 'Circles. Turn them as much as you like, a turned circle is the same circle.' : twist < 0.5 ? 'Thirty ovals in line. Now turn each one a little more than the one inside it.' : twist < 2.2 ? 'They start to lean on each other at the ends.' : twist < 8.5 ? 'Two arms, and nobody drew them. They are where the ovals crowd.' : 'Wound up tighter. Watch one star: it drifts through an arm and out again.');
      }
      tell(); api.run(!api.reduced);
      const flat = () => 1 - squash * 0.5;
      // how far out oval i is in direction f, and so how close the next one lies there
      const reach = (i, f, k, t) => { const a = A(i), b = a * k, p = f - i * t; return a * b / Math.hypot(b * Math.cos(p), a * Math.sin(p)); };
      return {
        state: () => ({ twist, squash }),
        down(x) { from = [x, twist]; },
        drag(x) { twist = C.clamp(from[1] + (x - from[0]) / 14, 0, 13); tw.value = twist; tell(); },
        hover: () => 'ew-resize',
        draw(P, t) {
          const k = flat(), step = twist * Math.PI / 180, spin = -t * 0.035;
          if (tracks) for (let i = 0; i < N; i++) P.ellipse(CX, CY, A(i), A(i) * k, spin + i * step, { w: 0.8, p: 0.3, color: 'soft', key: 10 + i, rough: 0.25 });
          const core = P.ring(CX, CY, 13, 13 * k, spin, 0, TAU); P.hatch(core, { color: 'yellow', gap: 2, p: 0.75, key: 60 }); P.hatch(core, { color: 'orange', gap: 3, p: 0.5, angle: 0.6, key: 61 });
          for (const s of stars) {
            const a = A(s.i), th = s.a - t * 17 / a, u = Math.cos(th) * a, v = Math.sin(th) * a * k, q = spin + s.i * step, x = CX + u * Math.cos(q) - v * Math.sin(q), y = CY + u * Math.sin(q) + v * Math.cos(q);
            const f = Math.atan2(y - CY, x - CX) - spin, gap = s.i < N - 1 ? reach(s.i + 1, f, k, step) - reach(s.i, f, k, step) : STEP, crowd = C.clamp(STEP * 0.82 / Math.max(0.6, gap) - 0.8, 0, 2.4);
            P.dot(x, y, 0.95 + s.k * 0.4 + crowd * 0.95, crowd > 0.55 ? 'blue' : s.k > 0.86 ? 'orange' : 'lead', 0.62 + Math.min(0.33, crowd * 0.2));
          }
        },
      };
    },
  });

  // ------------------------------------------------------------------ Garden
  // The growing tip sends a message down the stem that keeps the side buds asleep. Cut it off
  // and the nearest ones wake, each with a tip of its own.
  define('prune', {
    h: 384, touch: 'manipulation',
    make(api) {
      const POT = [200, 336], STEPLEN = 24, MAX = [11, 7, 5, 3], TOP = 26;
      let shoots, falling = [], day, clock, cuts, r = C.rng('prune'), hover = null;
      const bend = s => s.nodes[s.nodes.length - 1];
      function shoot(x, y, a, order, parent, at) { return { nodes: [{ x, y, a, bud: null, born: clock }], order, parent, at, tip: true, born: day, goal: a, id: r.int(1, 9999) }; }
      function start() { clock = clock || 0; day = 0; cuts = 0; falling = []; shoots = [shoot(POT[0], POT[1] - 6, -Math.PI / 2, 0, null, 0)]; shoots[0].born = -10; for (let i = 0; i < (api.reduced ? 12 : 8); i++) { day++; grow(); } for (const n of shoots[0].nodes) n.born = clock - 9; tell(); if (!api.reduced) api.run(true); else api.redraw(); }
      // what the bud at node j of shoot s hears: every growing tip above it, fainter with distance
      function heard(s, j) {
        let sum = 0;
        const voice = sh => C.smoothstep(1, 7, day - sh.born);          // a new tip takes a few days to find its voice
        const from = (sh, base) => { if (sh.tip) sum += Math.pow(0.86, base + sh.nodes.length - 1) * voice(sh); for (const c of shoots) if (c.parent === sh) from(c, base + c.at); };
        if (s.tip) sum += Math.pow(0.86, s.nodes.length - 1 - j) * voice(s);
        for (const c of shoots) if (c.parent === s && c.at > j) from(c, c.at - j);
        return sum;
      }
      function grow() {
        for (const s of shoots) {
          const last = bend(s), long = s.nodes.length - 1;
          if (!s.tip || long >= MAX[s.order] || last.y < TOP || last.x < 26 || last.x > 374) continue;
          s.goal += (-Math.PI / 2 - s.goal) * 0.13; const a = s.goal + r.float(-0.1, 0.1), len = STEPLEN * (s.order ? 0.8 : 1) * (long > 7 ? 0.86 : 1);
          s.nodes.push({ x: last.x + Math.cos(a) * len, y: last.y + Math.sin(a) * len, a, born: clock, side: (s.nodes.length + s.id) % 2 ? 1 : -1, bud: 'asleep', size: r.float(0.85, 1.15) });
        }
        // the highest bud that hears too little wakes first
        const deaf = [];
        for (const s of shoots) s.nodes.forEach((n, j) => { if (n.bud === 'asleep' && j < s.nodes.length - (s.tip ? 1 : 0) && s.order < 3 && heard(s, j) < 0.17) deaf.push([s, j, n]); });
        deaf.sort((p, q) => p[2].y - q[2].y);
        if (deaf.length && shoots.length < 26) { const [s, j, n] = deaf[0]; n.bud = 'awake'; const c = shoot(n.x, n.y, n.a + n.side * 0.95, s.order + 1, s, j); shoots.push(c); return true; }
        return deaf.length > 0;
      }
      function drop(s, j) {
        // everything beyond node j of shoot s comes away, and what grew on it
        const gone = shoots.filter(c => { for (let q = c; q; q = q.parent) if (q.parent === s && q.at > j) return true; return false; });
        const bits = [{ order: s.order, nodes: s.nodes.slice(j), tip: s.tip }].concat(gone);
        if (!api.reduced) falling.push({ bits, t: 0, x: s.nodes[j].x, y: s.nodes[j].y, dir: r.sign() });
        shoots = shoots.filter(c => !gone.includes(c)); s.nodes.length = j + 1; s.tip = false; cuts++; day++;
        if (api.reduced) for (let i = 0; i < 9; i++) { day++; grow(); }
        tell(); if (!api.reduced) api.run(true);
      }
      function nearest(x, y) {
        let best = null, bd = 17;
        for (const s of shoots) for (let j = 1; j < s.nodes.length; j++) { const p = s.nodes[j - 1], q = s.nodes[j], dx = q.x - p.x, dy = q.y - p.y, t = C.clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy), 0, 1), d = Math.hypot(p.x + dx * t - x, p.y + dy * t - y); if (d < bd && (s.order || j > 1)) { bd = d; best = { s, j: j - 1, x: p.x + dx * t, y: p.y + dy * t, a: Math.atan2(dy, dx) }; } }
        return best;
      }
      const tips = () => shoots.filter(s => s.tip).length;
      function tell() { const n = tips(); api.say(!cuts ? 'One tip, so one stem. The orange dots are its message on the way down: “stay asleep”.' : n === 0 ? 'No tip, no message. The top buds have noticed.' : cuts === 1 ? `Cut once: ${n} ${n === 1 ? 'tip has' : 'tips have'} taken over, and each sends its own message down.` : `${cuts} cuts, ${n} ${n === 1 ? 'tip' : 'tips'}. This is all a hedge is.`); }
      api.button('Cut off the top', () => { const s = shoots.filter(q => q.tip && q.nodes.length > 3).sort((p, q) => bend(p).y - bend(q).y)[0]; if (s) drop(s, s.nodes.length - 3); }, { cls: 'main' });
      api.button('Start again', start);
      start();

      const leaf = (P, x, y, a, len, key, press) => { const c = Math.cos(a), s = Math.sin(a), q = P.through([[0, 0], [len * 0.35, -len * 0.27], [len * 0.72, -len * 0.18], [len, 0], [len * 0.72, len * 0.2], [len * 0.35, len * 0.25]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]), true, 5); P.erase(q); P.hatch(q, { color: 'green', gap: 2.3, p: 0.5 * press, key, angle: a + 0.7 }); P.stroke(q, { color: 'green', w: 1, p: 0.75 * press, key: key + 1, rough: 0.25 }); P.line(x, y, x + c * len * 0.8, y + s * len * 0.8, { color: 'green', w: 0.7, p: 0.5 * press, key: key + 2 }); };
      function drawShoot(P, s, now, o) {
        const n = s.nodes, thick = 3.6 - s.order * 0.75;
        for (let j = 1; j < n.length; j++) { const p = n[j - 1], q = n[j], g = o.fall ? 1 : C.clamp((now - q.born) / 0.5, 0.02, 1); P.line(p.x, p.y, p.x + (q.x - p.x) * g, p.y + (q.y - p.y) * g, { color: j < 4 && !s.order ? 'brown' : 'green', w: Math.max(1.2, thick - j * 0.2), p: 0.82, key: s.id + j * 3, over: 0.6, rough: 0.3 }); }
        for (let j = 1; j < n.length; j++) {
          const q = n[j], g = o.fall ? 1 : C.clamp((now - q.born - 0.3) / 1.6, 0, 1); if (g <= 0) continue;
          if (q.size) leaf(P, q.x, q.y, q.a - q.side * 1.05, (s.order ? 19 : 23) * q.size * g * (s.tip && j === n.length - 1 ? 0.6 : 1), s.id * 40 + j * 5, 1);
          if (q.bud === 'asleep' && !(s.tip && j === n.length - 1)) { const a = q.a + q.side * 0.9, bx = q.x + Math.cos(a) * 6, by = q.y + Math.sin(a) * 6; P.eraseDisc(bx, by, 3); P.dot(bx, by, 2.6, 'orange', 0.55); P.circle(bx, by, 2.9, { w: 0.8, p: 0.7, key: s.id * 41 + j }); if (!o.fall && s.order === 0) { const zx = bx + q.side * 7 - 2, zy = by - 9 - Math.sin(now * 1.4 + j) * 1.5; P.stroke([[zx, zy], [zx + 4.6, zy], [zx, zy + 5.4], [zx + 4.8, zy + 5.4]], { w: 0.9, p: 0.7, color: 'soft', rough: 0, taper: 0, key: s.id * 43 + j }); } }
        }
        if (s.tip) { const q = n[n.length - 1], p = n[n.length - 2] || q, a = Math.atan2(q.y - p.y, q.x - p.x) || -1.57; for (const d of [-0.35, 0.35]) P.line(q.x, q.y, q.x + Math.cos(a + d) * 9, q.y + Math.sin(a + d) * 9, { color: 'green', w: 1.4, p: 0.8, key: s.id + 70 + d }); }
      }
      return {
        state: () => ({ shoots, cuts, tips: tips(), day }), cut: drop, nearest,
        step(dt) {
          clock += dt; let busy = falling.length > 0;
          for (const f of falling) f.t += dt; falling = falling.filter(f => f.t < 1.5);
          if (clock - (this.last || 0) > 0.42) { this.last = clock; day++; const woke = grow(); tell(); busy = busy || woke; }
        },
        down(x, y) { const h = nearest(x, y); if (!h) return false; drop(h.s, h.j); hover = null; },
        hover(x, y) { hover = nearest(x, y); return hover ? 'crosshair' : 'default'; }, hoverDraws: true,
        leave() { hover = null; },
        draw(P) {
          const now = clock;
          // the pot
          const pot = [[160, 336], [240, 336], [231, 379], [169, 379]], rim = [[154, 326], [246, 326], [246, 339], [154, 339]];
          P.line(110, 380, 290, 380, { w: 1, p: 0.5, key: 1 }); P.hatch(pot, { color: 'orange', gap: 3.4, p: 0.55, key: 2 }); P.poly(pot, { w: 1.2, key: 3 }); P.erase(rim); P.hatch(rim, { color: 'orange', gap: 3, p: 0.62, key: 4, angle: 0.5 }); P.poly(rim, { w: 1.2, key: 10 });
          for (const s of shoots) if (!s.order) drawShoot(P, s, now, {}); for (const s of shoots) if (s.order) drawShoot(P, s, now, {});
          // the message going down from each tip
          for (const s of shoots) {
            if (!s.tip) continue;
            const way = s.nodes.map(n => [n.x, n.y]).reverse(); for (let q = s; q.parent; q = q.parent) way.push(...q.parent.nodes.slice(0, q.at + 1).map(n => [n.x, n.y]).reverse());
            let off = (now * 34) % 24, seg = 0, done = 0;
            for (let i = 1; i < way.length; i++) { const [ax, ay] = way[i - 1], [bx, by] = way[i], l = Math.hypot(bx - ax, by - ay); while (off < done + l && seg < 40) { const u = (off - done) / l; P.dot(ax + (bx - ax) * u, ay + (by - ay) * u, 2 * Math.max(0.35, 1 - off / 330), 'red', 0.8); off += 24; seg++; } done += l; }
          }
          for (const f of falling) { const e = f.t * f.t, ctx = api.ctx; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5); ctx.translate(f.x + f.dir * f.t * 26, f.y + e * 190); ctx.rotate(f.dir * f.t * 0.9); ctx.translate(-f.x, -f.y); for (const b of f.bits) drawShoot(P, Object.assign({ id: 7 }, b), now, { fall: true }); ctx.restore(); }
          if (hover) { const a = hover.a + Math.PI / 2, c = Math.cos(a) * 12, s = Math.sin(a) * 12; P.line(hover.x - c, hover.y - s, hover.x + c, hover.y + s, { color: 'red', w: 1.8, p: 0.9, key: 900 }); P.text('cut', hover.x + 16, hover.y - 8, { size: 12, color: 'red' }); }
          if (!cuts) { P.text('tap the stem to cut it', 262, 214, { size: 13, color: 'red' }); P.arrow(258, 210, 214, 204, { color: 'red', w: 1, p: 0.65, key: 910, bend: -0.12 }); }
        },
      };
    },
  });

  // ------------------------------------------------------------------ Aquarium
  // Thirty-six fish and three manners. Untick one and see what the school was made of.
  define('school', {
    h: 330, touch: 'none',
    make(api) {
      const W = 400, H = 330, N = 36, r = C.rng('school'), FLOOR = H - 26;
      const fish = Array.from({ length: N }, (_, i) => { const a = r() * TAU; return { x: r.float(40, 360), y: r.float(40, FLOOR - 30), vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, w: r() * 100, s: r.float(0.85, 1.15), red: i === 0 }; });
      const on = { room: true, same: true, near: true }; let hand = null, scare = 0;
      api.check('Leave each other room', true, v => { on.room = v; tell(); });
      api.check('Swim the way they swim', true, v => { on.same = v; tell(); });
      api.check('Stay near them', true, v => { on.near = v; tell(); });
      function tell() {
        const k = (on.room ? 4 : 0) + (on.same ? 2 : 0) + (on.near ? 1 : 0);
        api.say(['No manners at all: thirty-six fish who happen to share a tank.', 'They like each other far too much.', 'All going the same way, straight through one another.', 'One fish, thirty-six times over.', 'Polite strangers.', 'A cloud of gnats: close, spaced, and going nowhere together.', 'Everyone heads the same way, and the school slowly comes apart.', 'A school. No fish in it knows the word. Put your finger in the water.'][k]);
      }
      tell(); api.run(!api.reduced);
      function move(dt) {
        for (const f of fish) {
          let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, n = 0;
          for (const g of fish) {
            if (g === f) continue;
            const dx = g.x - f.x, dy = g.y - f.y, d = Math.hypot(dx, dy) || 1; if (d > 74) continue;
            if ((dx * f.vx + dy * f.vy) / (d * 50) < -0.72) continue;          // nobody sees straight behind
            n++; ax += g.vx; ay += g.vy; cx += dx; cy += dy; if (d < 22) { const k = (22 - d) / 22 / d; sx -= dx * k; sy -= dy * k; }
          }
          let fx = 0, fy = 0;
          if (on.room) { fx += sx * 190; fy += sy * 190; }
          if (n && on.same) { fx += (ax / n - f.vx) * 1.7; fy += (ay / n - f.vy) * 1.7; }
          if (n && on.near) { fx += cx / n * 1.25; fy += cy / n * 1.25; }
          const own = on.same ? 1 : 3.6; f.w += dt; fx += Math.cos(f.w * 1.3 + f.s * 90) * 16 * own; fy += Math.sin(f.w * 0.9 + f.s * 140) * 9 * own;
          const edge = (v, lo, hi) => (v < lo ? (lo - v) * 5 : v > hi ? (hi - v) * 5 : 0); fx += edge(f.x, 44, W - 44); fy += edge(f.y, 40, FLOOR - 26);
          let hurry = 1;
          if (hand) { const dx = f.x - hand[0], dy = f.y - hand[1], d = Math.hypot(dx, dy) || 1; if (d < 92) { const k = (92 - d) / 92; fx += dx / d * k * 640; fy += dy / d * k * 640; hurry = 1 + k * 1.6; } }
          f.vx += fx * dt; f.vy += fy * dt; f.vy *= 1 - dt * 0.35;
          const v = Math.hypot(f.vx, f.vy) || 1, want = C.clamp(v, 30, 62 * hurry); f.vx *= want / v; f.vy *= want / v; f.x += f.vx * dt; f.y += f.vy * dt;
          f.x = C.clamp(f.x, 6, W - 6); f.y = C.clamp(f.y, 8, FLOOR - 4);
        }
      }
      for (let i = 0; i < 260; i++) move(0.033);
      return {
        state: () => ({ fish, on }), move, set(o) { Object.assign(on, o); tell(); },
        // how much they face one way (0 to 1), and how far apart neighbours are
        order() { let x = 0, y = 0; for (const f of fish) { const v = Math.hypot(f.vx, f.vy); x += f.vx / v; y += f.vy / v; } let near = 0; for (const f of fish) { let b = 1e9; for (const g of fish) if (g !== f) b = Math.min(b, Math.hypot(f.x - g.x, f.y - g.y)); near += b; } return [Math.hypot(x, y) / N, near / N]; },
        step(dt) { move(dt); }, down(x, y) { hand = [x, y]; if (api.reduced) for (let i = 0; i < 30; i++) move(0.033); }, drag(x, y) { hand = [x, y]; }, up() { hand = null; }, hover(x, y) { hand = [x, y]; return 'none'; }, leave() { hand = null; },
        draw(P, t) {
          // water, sand, weed
          P.stroke([[6, 18], [100, 16], [200, 19], [300, 16], [394, 18]], { color: 'blue', w: 1.2, p: 0.6, key: 1, rough: 1.2 }); P.line(12, 24, 150, 24, { color: 'blue', w: 0.8, p: 0.35, key: 2 }); P.line(240, 25, 388, 24, { color: 'blue', w: 0.8, p: 0.35, key: 3 });
          const sand = [[4, FLOOR + 4], [90, FLOOR], [200, FLOOR + 5], [310, FLOOR + 1], [396, FLOOR + 4], [396, H - 3], [4, H - 3]]; P.hatch(sand, { color: 'yellow', gap: 5, p: 0.4, key: 4 }); P.stroke(P.through(sand.slice(0, 5)), { w: 1.1, p: 0.6, key: 5 });
          for (const [x, h, k] of [[34, 78, 0], [46, 54, 1], [58, 92, 2], [340, 66, 3], [354, 98, 4], [366, 58, 5]]) { const q = []; for (let i = 0; i <= 6; i++) q.push([x + Math.sin(t * 0.9 + i * 0.7 + k) * i * 1.1, FLOOR + 5 - h * i / 6]); P.stroke(P.through(q), { color: 'green', w: 2.2, p: 0.62, key: 20 + k, rough: 0.2 }); for (let i = 1; i < 6; i++) P.line(q[i][0], q[i][1], q[i][0] + (i % 2 ? 7 : -7), q[i][1] - 7, { color: 'green', w: 1.2, p: 0.5, key: 30 + k * 7 + i }); }
          P.boil = api.boil;
          fish.forEach((f, i) => {
            const a = Math.atan2(f.vy, f.vx), c = Math.cos(a), s = Math.sin(a), k = 7.6 * f.s, up = c < 0 ? -1 : 1, wag = Math.sin(f.w * 9) * 0.26, at = (u, v) => [f.x + (u * c - v * up * s) * k, f.y + (u * s + v * up * c) * k];
            const body = P.through([at(1.25, 0.02), at(0.55, -0.48), at(-0.35, -0.38), at(-1, wag * 0.3), at(-0.35, 0.42), at(0.55, 0.46)], true, 4), tail = [at(-0.95, wag * 0.3), at(-1.7, -0.5 + wag), at(-1.5, wag), at(-1.7, 0.55 + wag)], col = f.red ? 'red' : 'teal';
            P.erase(body); P.hatch(body, { color: col, gap: 2, p: f.red ? 0.75 : 0.45, key: 100 + i, angle: a + 0.9 }); P.stroke(body, { color: f.red ? 'red' : 'lead', w: 0.95, p: 0.75, key: 150 + i, rough: 0.15 }); P.stroke(tail.concat([tail[0]]), { color: f.red ? 'red' : 'lead', w: 0.95, p: 0.7, key: 200 + i, rough: 0.1 });
            const e = at(0.78, -0.1); P.dot(e[0], e[1], 0.95, 'lead', 0.95);
          });
          P.boil = 0;
          if (hand) { const [x, y] = hand; const f = P.through([[-7, -46], [-7, -8], [-4, 2], [3, 3], [7, -7], [8, -46]].map(([u, v]) => [x + u, y + v]), false); P.erase(f); P.stroke(f, { w: 1.4, p: 0.8, key: 260 }); P.curve([[x - 3.5, y - 6], [x - 3, y], [x + 2.6, y], [x + 3.6, y - 6]], { w: 0.8, p: 0.6, key: 261 }); P.line(x - 5, y - 20, x + 4, y - 20.5, { w: 0.7, p: 0.5, key: 262 }); for (const q of [18, 26]) P.arc(x, y, q, 0.5, 2.1, { color: 'blue', w: 0.8, p: 0.4, key: 263 + q }); }
        },
      };
    },
  });

  // ------------------------------------------------------------------ Puzzle box
  // A small box on the left, and below it every place the marble can come to rest, joined by the
  // tilts that lead from one to the next. Solving the box is walking across the map.
  define('map', {
    h: 392, touch: 'none', seed: 'map-3',
    make(api) {
      const B = window.Box, S = 5, CELL = 28, BX = 18, BY = 18, r = api.rng;
      let G, here, been, tilts, way = null, roll = null, peek = null, from = null;
      function study(spec) {
        const L = B.build(spec), nodes = [], index = new Map(), out = new Int16Array(L.np), res = {};
        const add = (p, fill, dead, d, up) => { const key = p + ':' + fill; if (index.has(key)) return index.get(key); const n = { i: nodes.length, p, fill, end: dead ? 'jam' : fill ? 'home' : '', depth: d, to: [], up }; index.set(key, n.i); nodes.push(n); return n.i; };
        add(L.start[0], 0, false, 0, -1);
        for (let q = 0; q < nodes.length && nodes.length < 60; q++) { const n = nodes[q]; if (n.end) continue; for (let d = 0; d < 4; d++) { const tr = []; B.tilt(L, Int16Array.of(n.p), n.fill, d, out, res, tr); if (!res.moved) { n.to[d] = -1; continue; } const k = add(res.fill ? -1 - tr[0].path[tr[0].path.length - 1] : out[0], res.fill, res.dead, n.depth + 1, q); n.to[d] = k; (n.path = n.path || [])[d] = tr[0].path; } }
        const home = nodes.find(n => n.end === 'home');
        // how many tilts from each place to the way out
        const left = nodes.map(() => -1); if (home) { left[home.i] = 0; for (let k = 0, more = true; more; k++) { more = false; for (const n of nodes) if (left[n.i] < 0 && n.to.some(t => t >= 0 && left[t] === k)) { left[n.i] = k + 1; more = true; } } }
        return { spec, L, nodes, home, left };
      }
      function invent() {
        let best = null, bs = -1e9;
        for (let k = 0; k < 420; k++) {
          const s = B.blankSpec(S, S), free = r.shuffle(Array.from({ length: S * S }, (_, i) => i)); s.marbles.push([free[0], 0]); s.holes.push([free[1], 0]); s.holes.push([free[2], 1]); if (r.chance(0.6)) s.solid[free[3]] = 1;
          for (let w = r.int(5, 8); w > 0; w--) { const c = r.int(0, S * S - 1); if (r.chance(0.5)) { if (c % S < S - 1) s.wallE[c] = 1; } else if (c < S * (S - 1)) s.wallS[c] = 1; }
          const g = study(s); if (!g.home || g.nodes.length > 19) continue;
          const jams = g.nodes.filter(n => !n.end && n.to.some(t => t >= 0 && g.nodes[t].end === 'jam')).length, lost = g.nodes.filter(n => g.left[n.i] < 0 && !n.end).length, v = -Math.abs(g.home.depth - 6) * 3 - Math.abs(g.nodes.length - 14) + Math.min(3, jams) * 1.6 + Math.min(2, lost) * 1.2;
          if (v > bs) { bs = v; best = g; }
        }
        return best;
      }
      // columns by how many tilts it takes to get there; order within a column by who leads there
      function place(g) {
        const cols = []; for (const n of g.nodes) (cols[n.depth] = cols[n.depth] || []).push(n);
        cols.forEach(c => c.forEach((n, i) => { n.r = i - (c.length - 1) / 2; }));
        const links = n => { const a = []; n.to.forEach(t => { if (t >= 0) a.push(g.nodes[t]); }); g.nodes.forEach(m => { if (m.to.includes(n.i)) a.push(m); }); return a; };
        for (let k = 0; k < 14; k++) for (const c of k % 2 ? cols.slice().reverse() : cols) { for (const n of c) { const a = links(n).filter(m => m.depth !== n.depth); n.want = a.length ? a.reduce((s, m) => s + m.r, 0) / a.length : n.r; } c.sort((p, q) => p.want - q.want); c.forEach((n, i) => { n.r = i - (c.length - 1) / 2; }); }
        const dx = 352 / Math.max(1, cols.length - 1), tall = Math.max(...cols.map(c => c.length)), dy = Math.min(60, 164 / Math.max(1, tall - 1));
        for (const n of g.nodes) { n.x = 24 + n.depth * dx; n.y = 286 + n.r * dy + (n.depth % 2 ? 5 : -5); }
      }
      function fresh() { G = invent(); place(G); restart(); }
      function restart() { here = 0; been = new Set([0]); tilts = 0; way = null; roll = null; tell(); }
      function tell() {
        const n = G.nodes[here], best = G.home.depth;
        api.say(n.end === 'home' ? `Home in ${tilts}. ${tilts <= best ? 'Nobody can do it in fewer: the map says so.' : `The map says ${best} would do.`}` : n.end === 'jam' ? 'The wrong hole. On the map it is a dead end: no way leads out of it.' : tilts ? `${tilts} ${tilts === 1 ? 'tilt' : 'tilts'}. ${G.left[here] < 0 ? 'From here there is no way home any more.' : 'You are the red dot on the map.'}` : `The box has ${G.nodes.length} situations in all, and here they are. Tilt it.`);
      }
      const NAMES = ['up', 'right', 'down', 'left'];
      function tilt(d) {
        const n = G.nodes[here]; if (n.end || roll || n.to[d] == null || n.to[d] < 0) return;
        tilts++; const path = n.path[d], to = n.to[d]; roll = { path, t: api.reduced ? 1 : 0, to }; way = null; if (api.reduced) land(); else api.run(true);
      }
      function land() { here = roll.to; been.add(here); roll = null; api.run(false); tell(); api.redraw(); }
      const pad = document.createElement('span'); pad.className = 'pad'; api.tools.appendChild(pad);
      [3, 0, 2, 1].forEach(d => { const b = api.button('', () => tilt(d), { label: 'Tilt ' + NAMES[d], into: pad }); b.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 16.5V4M4.6 9 10 3.6 15.4 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${d * 90} 10 10)"/></svg>`; });
      api.button('Show the way', () => { const n = G.nodes[here]; if (n.end || G.left[here] < 0) { restart(); } way = []; for (let k = here; G.left[k] > 0;) { const d = G.nodes[k].to.findIndex(t => t >= 0 && G.left[t] === G.left[k] - 1); way.push([k, G.nodes[k].to[d], d]); k = G.nodes[k].to[d]; } api.say('The shortest way: ' + way.map(w => NAMES[w[2]]).join(', ') + '.'); });
      api.button('Start over', restart);
      api.button('Another box', fresh);
      fresh();
      const mid = c => [BX + (c % S + 0.5) * CELL, BY + (((c / S) | 0) + 0.5) * CELL];
      const cellOf = n => (n.p < 0 ? -1 - n.p : n.p);
      return {
        state: () => ({ G, here, tilts }), tilt, fresh,
        step(dt) { if (roll) { roll.t += dt / (0.05 + 0.075 * (roll.path.length - 1)); if (roll.t >= 1) land(); } },
        down(x, y) { if (y > 190) { const n = near(x, y); if (n) peek = n; return n ? undefined : false; } from = [x, y]; },
        drag(x, y) { if (!from) return; const dx = x - from[0], dy = y - from[1]; if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) { tilt(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); from = null; } },
        up() { from = null; peek = null; },
        hover(x, y) { peek = y > 190 ? near(x, y) : null; return peek ? 'help' : y < 180 && x < 180 ? 'move' : 'default'; }, hoverDraws: true, leave() { peek = null; },
        draw(P) {
          const g = G, sp = g.spec, x1 = BX + S * CELL, y1 = BY + S * CELL;
          // the box
          const outer = [[BX - 8, BY - 8], [x1 + 8, BY - 8], [x1 + 8, y1 + 8], [BX - 8, y1 + 8]], inner = [[BX, BY], [x1, BY], [x1, y1], [BX, y1]];
          P.hatch(outer, { color: 'brown', gap: 2.6, p: 0.6, key: 1 }); P.erase(inner); P.poly(outer, { w: 1.2, key: 5 }); P.poly(inner, { w: 1, key: 10 });
          for (let i = 1; i < S; i++) { P.line(BX + i * CELL, BY, BX + i * CELL, y1, { w: 0.6, p: 0.22, key: 20 + i }); P.line(BX, BY + i * CELL, x1, BY + i * CELL, { w: 0.6, p: 0.22, key: 30 + i }); }
          for (const [c, k] of sp.holes) { const [x, y] = mid(c), q = P.ring(x, y, 10, 10, 0, 0, TAU); P.scribble(q, { gap: 2, p: 0.85, key: 40 + c }); P.circle(x, y, 11, { color: k ? 'blue' : 'red', w: 2, p: 0.85, key: 70 + c }); }
          for (let c = 0; c < S * S; c++) {
            const x = BX + (c % S) * CELL, y = BY + ((c / S) | 0) * CELL;
            if (sp.solid[c]) { const q = [[x + 3, y + 3], [x + CELL - 3, y + 3], [x + CELL - 3, y + CELL - 3], [x + 3, y + CELL - 3]]; P.hatch(q, { color: 'brown', gap: 2.4, p: 0.75, key: 100 + c }); P.poly(q, { w: 1, key: 130 + c }); }
            if (sp.wallE[c]) P.line(x + CELL, y - 1, x + CELL, y + CELL + 1, { w: 4, p: 0.85, color: 'brown', key: 160 + c, taper: 0 }); if (sp.wallS[c]) P.line(x - 1, y + CELL, x + CELL + 1, y + CELL, { w: 4, p: 0.85, color: 'brown', key: 190 + c, taper: 0 });
          }
          const ball = (x, y, ghost, k) => { const q = P.ring(x, y, 9 * k, 9 * k, 0, 0, TAU); if (!ghost) P.erase(q); P.hatch(q, { color: 'red', gap: 2, p: ghost ? 0.3 : 0.8, key: 230 }); P.stroke(q, { color: 'red', w: 1.2, p: ghost ? 0.4 : 0.9, key: 231, rough: 0.2 }); if (!ghost) P.eraseDisc(x - 3, y - 3.4, 2); };
          if (peek) { const [x, y] = mid(cellOf(peek)); ball(x, y, true, 1); }
          let bx, by; if (roll) { const u = roll.t * roll.t * (3 - 2 * roll.t) * (roll.path.length - 1), i = Math.min(roll.path.length - 2, Math.floor(u)), a = mid(roll.path[i]), b = mid(roll.path[i + 1]); bx = a[0] + (b[0] - a[0]) * (u - i); by = a[1] + (b[1] - a[1]) * (u - i); } else [bx, by] = mid(cellOf(g.nodes[here]));
          ball(bx, by, false, !roll && g.nodes[here].end ? 0.72 : 1);
          // what the picture below is
          const tx = 190; P.text('Every place it can stop', tx, 34, { size: 15, weight: 650 }); P.text('is a circle down there. Lines are', tx, 53, { size: 12.5, color: 'soft' }); P.text('tilts; one with an arrow only', tx, 69, { size: 12.5, color: 'soft' }); P.text('goes one way.', tx, 85, { size: 12.5, color: 'soft' });
          P.circle(tx + 8, 104, 7, { w: 1.1, color: 'green', key: 240 }); P.circle(tx + 8, 104, 4, { w: 1.1, color: 'green', key: 241 }); P.text('home', tx + 22, 108, { size: 12.5 }); P.cross(tx + 84, 104, 5, { color: 'blue', w: 1.6, key: 242 }); P.text('jammed', tx + 96, 108, { size: 12.5 });
          P.text(`fewest possible: ${g.home.depth}`, tx, 134, { size: 12.5, color: 'soft' }); P.text(`you: ${tilts}`, tx, 152, { size: 12.5, color: 'red' });
          // the map
          const steps = Math.max(...g.nodes.map(n => n.depth)); for (let d = 0; d <= steps; d++) P.text(d, 24 + d * 352 / Math.max(1, steps), 388, { size: 10.5, color: 'soft', align: 'center' });
          const edge = (a, b, o, one) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, ra = 9, rb = 10, same = a.depth === b.depth && Math.abs(a.r - b.r) > 1.4, bow = o.bow != null ? o.bow : same ? 0.24 : Math.abs(a.depth - b.depth) > 1 ? 0.16 : 0.04, p = [a.x + dx / l * ra, a.y + dy / l * ra], q = [b.x - dx / l * rb, b.y - dy / l * rb]; if (one) P.arrow(p[0], p[1], q[0], q[1], Object.assign({ bend: bow, head: 5 }, o)); else P.stroke(P.through([p, [(p[0] + q[0]) / 2 - dy * bow, (p[1] + q[1]) / 2 + dx * bow], q]), o); };
          const drawn = new Set();
          for (const n of g.nodes) n.to.forEach((t, d) => { if (t < 0 || t === n.i) return; const m = g.nodes[t], both = m.to.includes(n.i), id = Math.min(n.i, t) * 100 + Math.max(n.i, t); if (both && drawn.has(id)) return; drawn.add(id); edge(n, m, { w: 0.9, p: m.end === 'jam' ? 0.5 : 0.56, color: m.end === 'jam' ? 'blue' : 'lead', key: 300 + n.i * 4 + d }, !both); });
          if (way) for (const [a, b, d] of way) edge(g.nodes[a], g.nodes[b], { w: 2.2, p: 0.8, color: 'red', key: 500 + a * 4 + d }, true);
          for (const n of g.nodes) {
            P.eraseDisc(n.x, n.y, 8.4); const lost = g.left[n.i] < 0 && !n.end;
            if (n.end === 'jam') { P.cross(n.x, n.y, 5, { color: 'blue', w: 1.7, key: 600 + n.i }); continue; }
            if (been.has(n.i)) P.hatch(P.ring(n.x, n.y, 7, 7, 0, 0, TAU), { gap: 2.2, p: 0.42, color: n.end ? 'green' : 'red', key: 620 + n.i });
            P.circle(n.x, n.y, 7.6, { w: 1.2, p: lost ? 0.4 : 0.8, color: n.end ? 'green' : 'lead', key: 640 + n.i }); if (n.end) P.circle(n.x, n.y, 4.4, { w: 1.1, color: 'green', key: 660 + n.i });
          }
          const at = roll ? null : g.nodes[here]; if (at) { P.dot(at.x, at.y, 5.4, 'red', 0.95); P.circle(at.x, at.y, 11.5, { color: 'red', w: 1.2, p: 0.7, key: 690 }); if (!tilts) { const lw = P.width('you are here', 12), lx = 6, ly = at.y + 27; P.erase([[lx - 3, ly - 11], [lx + lw + 3, ly - 11], [lx + lw + 3, ly + 4], [lx - 3, ly + 4]]); P.text('you are here', lx, ly, { size: 12, color: 'red' }); } }
          if (peek) P.circle(peek.x, peek.y, 12, { color: 'orange', w: 1.4, key: 691 });
        },
      };
      function near(x, y) { let b = null, bd = 15; for (const n of G.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; b = n; } } return b; }
    },
  });
})();
