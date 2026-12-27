/* Paintings: the forger, who has no hand of their own. They watch you paint, keep the paths your brush
   took, and paint other pictures with those: every stroke is one of yours, turned and stretched a
   little to suit the place. So nothing about your hand has to be described to be copied. Zigzags,
   hooks and little hearts all come along.
   learn(gestures, …) makes a "manner", which is small enough to keep in the browser. plan() paints
   with it and gives what Painters.plan gives. notes() says in words what there is to notice, and
   card() draws a sheet of specimens. pack() and relay() keep a picture you painted: the paths, from
   which the same strokes can be laid again. A gesture is an array of strokes with .path, the points
   the brush went through, and .R, its size. Exposes window.Forger. */
(function () {
  'use strict';
  const C = window.Corner, P = window.Painters, K = P.craft, { touch, squares, fence, standOff, worth, bother, CELL } = K, TAU = Math.PI * 2, ENOUGH = 8, MOST = 44;

  // ------------------------------------------------------------------ looking at a path
  // One stroke stays one stroke, unless it is very long: a hand that never leaves the canvas shows its habits too.
  const LONG = R => Math.max(260, R * 26);
  function pieces(raw, R) {
    const n = raw.length / 2, at = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(raw[i * 2] - raw[i * 2 - 2], raw[i * 2 + 1] - raw[i * 2 - 1]));
    const len = at[n - 1], parts = Math.ceil(len / LONG(R)); if (parts <= 1) return [raw];
    const out = []; let i = 0;
    for (let k = 1; k <= parts; k++) { const a = i; while (i < n - 1 && at[i] < len * k / parts) i++; if (i > a) out.push(raw.slice(a * 2, i * 2 + 2)); }
    return out;
  }
  // only the points that matter (Ramer, Douglas and Peucker's way)
  function thin(p, eps) {
    const n = p.length / 2, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const todo = [[0, n - 1]];
    while (todo.length) {
      const [a, b] = todo.pop(); if (b - a < 2) continue;
      const dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1], g = Math.hypot(dx, dy); let far = 0, at = 0;
      for (let i = a + 1; i < b; i++) { const x = p[i * 2] - p[a * 2], y = p[i * 2 + 1] - p[a * 2 + 1], d = g < 1e-6 ? Math.hypot(x, y) : Math.abs(x * dy - y * dx) / g; if (d > far) { far = d; at = i; } }
      if (far > eps) { keep[at] = 1; todo.push([a, at], [at, b]); }
    }
    const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
    return out;
  }
  // evenly spaced points along a path
  function even(p, gap) {
    const n = p.length / 2, out = [p[0], p[1]]; let left = gap;
    for (let i = 1; i < n; i++) {
      let x = p[i * 2 - 2], y = p[i * 2 - 1]; const X = p[i * 2], Y = p[i * 2 + 1]; let d = Math.hypot(X - x, Y - y);
      while (d >= left && d > 0) { const t = left / d; x += (X - x) * t; y += (Y - y) * t; out.push(x, y); d = Math.hypot(X - x, Y - y); left = gap; }
      left -= d;
    }
    const m = out.length; if (Math.hypot(p[n * 2 - 2] - out[m - 2], p[n * 2 - 1] - out[m - 1]) > gap * 0.25) out.push(p[n * 2 - 2], p[n * 2 - 1]);
    return out;
  }
  // What there is to measure about a path. Its direction is where most of it runs, whether forwards or
  // back: along the legs of a zigzag. A loop runs every way alike and has none (loose).
  function measure(p, R) {
    const q = even(p, Math.max(2, R * 0.6)), n = q.length / 2; let len = 0, turn = 0, all = 0, last = null, c2 = 0, s2 = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 1; i < n; i++) {
      const dx = q[i * 2] - q[i * 2 - 2], dy = q[i * 2 + 1] - q[i * 2 - 1], l = Math.hypot(dx, dy), a = Math.atan2(dy, dx); len += l; c2 += l * Math.cos(2 * a); s2 += l * Math.sin(2 * a);
      if (last != null) { let d = a - last; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; turn += d; all += Math.abs(d); } last = a;
    }
    const cx = q[n * 2 - 2] - q[0], cy = q[n * 2 - 1] - q[1], chord = Math.hypot(cx, cy); let dir = Math.atan2(s2, c2) / 2; if (Math.cos(dir) * cx + Math.sin(dir) * cy < 0) dir += Math.PI;
    // how round the whole of it is: 0 for a line, 1 for a circle or a square
    for (let i = 0; i < n; i++) { mx += q[i * 2] / n; my += q[i * 2 + 1] / n; }
    for (let i = 0; i < n; i++) { const x = q[i * 2] - mx, y = q[i * 2 + 1] - my; xx += x * x; yy += y * y; xy += x * y; }
    const half = (xx + yy) / 2, de = Math.sqrt(Math.max(0, half * half - (xx * yy - xy * xy))), fat = half + de > 1e-6 ? Math.sqrt(Math.max(0, half - de) / (half + de)) : 0;
    return { len, dir, turn, all, zig: backs(q, Math.cos(dir), Math.sin(dir), Math.max(3, R * 0.9)), shut: len > R * 6 && chord < len * 0.14 && fat > 0.25, loose: Math.hypot(c2, s2) < len * 0.3 };
  }
  // how often it turns back along that direction, wobbles aside
  function backs(q, ux, uy, least) {
    let way = 0, far = q[0] * ux + q[1] * uy, n = 0;
    for (let i = 2; i < q.length; i += 2) { const d = q[i] * ux + q[i + 1] * uy - far; if (way && d * way > 0) far += d; else if (Math.abs(d) > least) { if (way) n++; way = Math.sign(d); far += d; } }
    return n;
  }

  // ------------------------------------------------------------------ learning
  const tap = g => g.path.length === 2, cuts = g => (tap(g) ? [g.path] : pieces(g.path, g.R));
  // how many strokes they still want to see
  const more = gestures => Math.max(0, ENOUGH - gestures.reduce((n, g) => n + cuts(g).length, 0));
  // a piece as they keep it: where it goes from its first point, in tenths, and what was on the brush
  function keep(q, g) { const p = tap(g) ? [0, 0] : thin(q, Math.max(0.5, g.R * 0.1)); return { R: g.R, tap: tap(g), col: g[0].col.map(Math.round), p: p.map((v, j) => Math.round((v - p[j % 2]) * 10)) }; }
  const specimens = gestures => gestures.flatMap(g => cuts(g).map(q => keep(q, g)));

  function learn(gestures, scene, base, desk = P.desk(scene, base)) {
    const { W, H } = scene, all = [], cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), over = new Float32Array(cw * ch);
    if (more(gestures)) return null;
    for (const g of gestures) {
      for (const s of g) touch(s, (c, k) => { over[c] += k; }, cw, ch, 1);
      for (const q of cuts(g)) {
        const m = tap(g) ? { len: 0, dir: 0, turn: 0, all: 0, zig: 0, shut: false, loose: true } : measure(q, g.R), mx = q[(q.length >> 2) * 2], my = q[(q.length >> 2) * 2 + 1];
        all.push({ ...keep(q, g), ...m, rel: m.dir - desk.grain(mx, my, g.R), x: mx / W, y: my / H });
      }
    }
    // Do the strokes keep to one direction, or to whatever lies under them? The one that agrees better with
    // itself is the habit (angles counted twice round, since a stroke has no front). When it's close, following
    // the edges of things is likelier than crossing them.
    const firm = all.filter(e => !e.loose), agree = f => { let c = 0, s = 0, n = 0; for (const e of firm) { const w = Math.min(1, e.len / 40); c += w * Math.cos(2 * f(e)); s += w * Math.sin(2 * f(e)); n += w; } return n ? [Math.hypot(c, s) / n, Math.atan2(s, c) / 2] : [0, 0]; };
    const fixed = agree(e => e.dir), along = agree(e => e.rel);
    // How much canvas is left bare between strokes, and how often one goes over another. Only where strokes lie
    // close together: a few of them far apart say nothing about gaps.
    let has = 0, sum = 0, inside = 0, holes = 0; const far = 5;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const v = over[y * cw + x]; if (v) { has++; sum += v; } let a = 0, b = 0;
      for (let j = Math.max(0, y - far); j <= Math.min(ch - 1, y + far); j++) for (let i = Math.max(0, x - far); i <= Math.min(cw - 1, x + far); i++) { b++; if (over[j * cw + i]) a++; }
      if (a > b * 0.6) { inside++; if (!v) holes++; }
    }
    // where the hand goes as time passes
    const n = all.length, mean = f => all.reduce((a, e) => a + f(e), 0) / n, mt = (n - 1) / 2, mx = mean(e => e.x), my = mean(e => e.y); let tt = 0, tx = 0, ty = 0, xx = 1e-9, yy = 1e-9; all.forEach((e, i) => { tt += (i - mt) ** 2; tx += (i - mt) * (e.x - mx); ty += (i - mt) * (e.y - my); xx += (e.x - mx) ** 2; yy += (e.y - my) ** 2; });
    const sizes = [...new Set(all.map(e => e.R))].sort((a, b) => b - a), share = sizes.map(R => all.filter(e => e.R === R).length / n), kept = sizes.filter((R, i) => share[i] >= 0.06 || share.length < 3);
    // enough specimens of every brush, spread over the whole time you painted
    const ex = kept.flatMap(R => { const l = all.filter(e => e.R === R), m = Math.max(4, Math.round(MOST * l.length / n)); return l.length <= m ? l : Array.from({ length: m }, (_, i) => l[Math.floor((i + 0.5) * l.length / m)]); });
    const r2 = v => Math.round(v * 100) / 100;
    return {
      v: 1, base, n, sizes: kept, share: kept.map(R => r2(all.filter(e => e.R === R).length / n)), follow: firm.length > 0 && along[0] >= fixed[0] + (Math.abs(Math.cos(along[1])) > 0.8 ? -0.04 : 0.06), fixed: fixed.map(r2), along: along.map(r2), bare: r2(inside > 60 ? holes / inside : 0), over: r2(has ? sum / has : 1), go: [r2(tx / Math.sqrt(tt * xx)), r2(ty / Math.sqrt(tt * yy))],
      ex: ex.map(e => ({ R: e.R, tap: e.tap, loose: e.loose, dir: r2(e.dir), rel: r2(e.rel), len: r2(e.len), turn: r2(e.turn), all: r2(e.all), zig: e.zig, shut: e.shut, col: e.col, p: e.p })),
    };
  }

  // ------------------------------------------------------------------ forging
  // the painter this makes: your strokes, and the brushes and eyes of whoever you borrowed them from
  function join(m) {
    const B = P.PAINTERS[m.base], size = R => { let b = 0; B.brushes.forEach((q, i) => { if (Math.abs(q - R) < Math.abs(B.brushes[b] - R)) b = i; }); return b; };
    return { ...B, name: 'The forger', born: null, hand: 'after you', how: 'No hand of their own.', about: 'Every stroke is one of yours, turned and stretched a little.', brushes: m.sizes, T: m.sizes.map(R => B.T[size(R)]), tools: m.sizes.map(R => P.toolName(B, size(R))), outline: false, bare: 0, forger: true };
  }

  function* plan(scene, m, seed, opts = {}) {
    const B = join(m), { W, H } = scene, r = C.rng('forger:' + seed), desk = P.desk(scene, m.base), ref = desk.ref, ground = opts.ground || K.undercoat(ref, B), work = document.createElement('canvas'); work.width = W; work.height = H;
    const wc = work.getContext('2d', { willReadFrequently: true }); wc.fillStyle = P.rgb(ground); wc.fillRect(0, 0, W, H);
    const cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), cov = new Float32Array(cw * ch), yours = new Uint8Array(cw * ch), layers = [];
    if (opts.start) for (const s of opts.start) { K.body(wc, s, 1, 1); touch(s, c => { cov[c] = 1; yours[c] = 1; }, cw, ch, 1); }
    const att = K.attention(scene, K.blur(ref, W, H, 1), W, H);
    layers.push({ kind: 'drawing', name: 'the drawing', short: 'Lines', R: 0.5, strokes: opts.start ? opts.drawing || [] : K.sketch(ref, scene, ground, C.rng('painter:' + seed + ':' + m.base)), share: opts.start ? 0.2 : 0.35 });
    if (opts.start) layers.push({ kind: 'yours', name: 'your strokes', short: 'Yours', R: 4, strokes: opts.start, share: C.clamp(opts.start.length / 90, 0.12, 0.9) });
    yield 0.1;
    // once with each brush you used, broad to fine; with only one, a second time to mend
    const passes = m.sizes.length > 1 ? m.sizes : [m.sizes[0], m.sizes[0]], fuss = C.clamp(1.3 - 0.22 * m.over, 0.72, 1.12), most = B.steps <= 1 ? 18000 : 9000;
    for (let li = 0; li < passes.length; li++) {
      const R = passes[li], cover = li === 0, last = li === passes.length - 1, T = B.T[m.sizes.indexOf(R)] * fuss, { img } = desk.view(R), cur = K.read(wc, W, H), D = new Float32Array(W * H);
      const keen = (i, k) => { const L = 0.3 * img[k] + 0.59 * img[k + 1] + 0.11 * img[k + 2]; return (1 + 0.95 * Math.max(0, 1 - L / 110)) * (cover ? 1 : 0.55 + 0.95 * att[i]); };
      for (let i = 0; i < W * H; i++) { const k = i * 3; D[i] = Math.hypot(cur[k] - img[k], cur[k + 1] - img[k + 1], cur[k + 2] - img[k + 2]) * keen(i, k); }
      const E = squares(D, cur, img, yours, W, H, cw, ch), wrong = K.heat(D, T, W, H), cells = r.shuffle(Array.from(E.keys()));
      if (!cover) cells.sort((a, b) => Math.floor(E[b] / 9) - Math.floor(E[a] / 9)); // the worst first
      const mine = m.ex.filter(e => e.R === R), bag = [], groups = [], keep = opts.start ? fence(yours, E, T, R, last, cw, ch) : null; let n = 0, spent = 0;
      const pick = () => { if (!bag.length) bag.push(...r.shuffle(mine.slice())); return bag.pop(); }; // each of your strokes gets its turn
      for (const c of cells) {
        if (++n % 60 === 0) yield 0.1 + 0.88 * (li + 0.85 * n / cells.length) / passes.length;
        if (cover ? cov[c] > 0.4 : E[c] <= bother(yours[c], T)) continue;
        if (cover && r() < m.bare * 0.75) { cov[c] = 0.5; continue; }
        let X = (c % cw + r()) * CELL, Y = (Math.floor(c / cw) + r()) * CELL, best = null, top = -1e9;
        if (keep && keep[c]) { // right beside something of yours: stand off a little, so that the brush reaches here with its edge
          const to = standOff(keep, c, R, cw, ch); if (to >= 0) { X = (to % cw + 0.5) * CELL; Y = (Math.floor(to / cw) + 0.5) * CELL; } else if (!last || !worth(yours, E, c, T, R * 0.8, cw, ch)) { cov[c] = 0.5; continue; } // a chink in your own work, which is yours to leave
        }
        const tries = cover ? 3 : 5, lie = desk.grain(X, Y, R);
        for (let k = 0; k < tries; k++) {
          const p = place(k ? r.pick(mine) : pick(), X, Y, lie, m.follow, r), full = p.q.length; if (keep && !p.tap) p.q = lift(p.q, X, Y, R, keep, cw, ch);
          const q = p.q, l = q.length / 2, few = Math.min(12, l); let score = r() * 0.3 + 0.4 * q.length / full;
          for (let i = 0; i < few; i++) { const j = few === 1 ? 0 : Math.round(i * (l - 1) / (few - 1)), x = q[j * 2], y = q[j * 2 + 1]; if (x < 0 || y < 0 || x >= W || y >= H) { score -= 0.5 / few; continue; } const d = Math.floor(y / CELL) * cw + Math.floor(x / CELL); score += (cover ? (cov[d] > 0.4 ? -0.4 : 1) : C.clamp((E[d] - T) / T, -1, 2)) / few; }
          if (score > top) { top = score; best = p; }
        }
        const q = best.q, laid = best.tap ? press(desk, X, Y, R, r, keep, cw, ch) : draw(desk, q, R, r);
        for (const s of laid) touch(s, d => { cov[d] = 1; const x = Math.min(W - 1, (d % cw) * CELL + 2), y = Math.min(H - 1, Math.floor(d / cw) * CELL + 2), i = y * W + x, k = i * 3; E[d] = Math.min(E[d], Math.hypot(s.col[0] - img[k], s.col[1] - img[k + 1], s.col[2] - img[k + 2]) * keen(i, k)); }, cw, ch, 1);
        cov[c] = 1; E[c] = Math.min(E[c], T); groups.push({ s: laid, x: q[0], y: q[1] }); if ((spent += laid.length) > most) break;
      }
      order(groups, cover, R, scene, m, r);
      const strokes = groups.flatMap(g => g.s); if (!last) for (let i = 0; i < strokes.length; i++) { K.body(wc, strokes[i], 1, 1); if (i % 900 === 899) yield 0.1 + 0.88 * (li + 0.9) / passes.length; }
      const name = B.tools[m.sizes.indexOf(R)]; layers.push({ kind: 'paint', name: name + (li && passes[li - 1] === R ? ' again' : ''), short: li && passes[li - 1] === R ? 'Again' : K.shortName(name), R, strokes, share: last ? 1.1 : 1, seen: K.small(img, W, H), wrong, gestures: groups.length });
      yield 0.1 + 0.88 * (li + 1) / passes.length;
    }
    return { W, H, who: 'forger', seed, ground, layers, ...K.schedule(layers) };
  }
  // the same way of laying paint as your own hand
  function draw(desk, q, R, r) {
    const h = desk.hand(R, r).start(q[0], q[1]); for (let i = 2; i < q.length; i += 2) h.to(q[i], q[i + 1]);
    if (h.path.length > 2) { h.end(); return h.laid; }
    // so little is left of it that it would count as a tap, and then the brush would go its own way
    const n = q.length, a = n > 2 ? Math.atan2(q[n - 1] - q[1], q[n - 2] - q[0]) : r() * TAU, dx = Math.cos(a) * R * 0.5, dy = Math.sin(a) * R * 0.5; return [desk.drawn([q[0] - dx, q[1] - dy, q[0] + dx, q[1] + dy], R, h.col, r)];
  }
  // a tap, if that is what you do, but not across your work
  function press(desk, X, Y, R, r, keep, cw, ch) {
    const h = desk.hand(R, r).start(X, Y); h.end(); if (!keep) return h.laid;
    return h.laid.map(s => { const c = lift(Array.from(s.q), X, Y, R, keep, cw, ch); return c.length < s.q.length && c.length > 2 ? desk.drawn(c, R, s.col, r) : s; });
  }
  // They lift the brush when they come to it: only the part of the path round here that keeps clear of it
  // is painted, though never less than the spot that needed paint.
  function lift(q, X, Y, R, keep, cw, ch) {
    const n = q.length / 2, near = i => Math.hypot(q[i * 2] - X, q[i * 2 + 1] - Y), free = i => { if (near(i) < R * 0.6) return true; const x = Math.floor(q[i * 2] / CELL), y = Math.floor(q[i * 2 + 1] / CELL); return x < 0 || y < 0 || x >= cw || y >= ch || !keep[y * cw + x]; };
    let at = 0; for (let i = 1; i < n; i++) if (near(i) < near(at)) at = i;
    let a = at, b = at; while (a > 0 && free(a - 1)) a--; while (b < n - 1 && free(b + 1)) b++;
    return q.slice(a * 2, b * 2 + 2);
  }
  // One of your strokes, put down here: turned to lie as it did when you made it, against what is under it
  // or against the canvas, whichever you go by. A hand that pulls downwards keeps pulling downwards, and
  // loops stay the way up they were made.
  function place(e, X, Y, lie, follow, r) {
    if (e.tap) return { tap: true, q: [X, Y] };
    let a = e.loose ? (r() - 0.5) * 0.4 : follow ? lie + e.rel - e.dir : (r() - 0.5) * 0.16;
    while (a > Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI;
    const k = r.float(0.86, 1.18) / 10, c = Math.cos(a) * k, s = Math.sin(a) * k, n = e.p.length / 2, on = Math.floor(r.float(0.15, 0.85) * n), ox = e.p[on * 2], oy = e.p[on * 2 + 1], out = [];
    for (let i = 0; i < n; i++) { const x = e.p[i * 2] - ox, y = e.p[i * 2 + 1] - oy; out.push(X + x * c - y * s, Y + x * s + y * c); }
    return { q: even(out, Math.max(1.3, e.R * 0.4)) };
  }
  // the order you work in, if you have one; or else like the others, from the top, and later from what the picture is of
  function order(groups, first, R, scene, m, r) {
    const cell = Math.max(36, R * 3), [gx, gy] = m.go, firm = Math.hypot(gx, gy), [fx, fy] = scene.focus?.[0] || [scene.W / 2, scene.H / 2];
    for (const g of groups) {
      const x = g.x + (r() - 0.5) * cell * 0.7, y = g.y + (r() - 0.5) * cell * 0.7;
      g.key = firm > 0.5 ? Math.floor((x * gx + y * gy) / firm / cell) * 100 + Math.floor((x * -gy + y * gx) / firm / cell) + r() * 0.99 : first ? Math.floor(y / cell) * 100 + Math.floor(x / cell) + r() * 0.99 : Math.floor(Math.hypot(x - fx, y - fy) / (cell * 1.25)) * 200 + Math.floor((Math.atan2(y - fy, x - fx) / TAU + 0.5) * 12) + r() * 0.99;
    }
    groups.sort((a, b) => a.key - b.key);
  }

  // ------------------------------------------------------------------ in words
  function notes(m) {
    const B = join(m), out = [], mid = f => { const l = m.ex.map(f).sort((a, b) => a - b); return l[l.length >> 1]; }, part = f => m.ex.filter(f).length / m.ex.length, main = m.share.indexOf(Math.max(...m.share)), tool = B.tools[main].replace(/^an? /, 'the ');
    out.push(m.sizes.length === 1 ? `You only ever use ${tool}.` : m.share[main] > 0.75 ? `Nearly always ${tool}.` : `You like ${tool} best.`);
    if (part(e => e.tap) > 0.6) out.push('You tap, and let the brush find its own way.');
    else {
      const long = mid(e => e.len / (2 * e.R)), round = e => Math.abs(e.turn) > 4 && Math.abs(e.turn) > e.all * 0.6, zig = part(e => e.zig >= 2 && !round(e) && !e.shut) > 0.35, bent = m.ex.filter(e => !e.tap && e.zig < 2 && Math.abs(e.turn) > 0.45), side = bent.length ? bent.filter(e => e.turn > 0).length / bent.length : 0.5;
      // Which way they lie. If what was under them lay the same way all along, there's no telling whether they
      // went by that or by the canvas, and nothing is said about it.
      const deg = ((m.fixed[1] * 180 / Math.PI) % 180 + 180) % 180, whatever = m.fixed[0] - m.along[0] > 0.12 ? ', whatever is under them.' : '.', flat = deg < 20 || deg > 160, up = Math.abs(deg - 90) < 20, runs = Math.abs(Math.cos(m.along[1])) > 0.7, any = Math.max(m.fixed[0], m.along[0]) < 0.4;
      if (zig) out.push(`You scrub ${any ? 'in every direction' : m.follow ? (runs ? 'back and forth along the edges of things' : 'back and forth across the edges of things') : flat ? 'from side to side' : up ? 'up and down' : 'on a slant'}, without lifting the brush.`);
      else if (part(e => e.shut) > 0.35) out.push('Your strokes end where they began.');
      else if (part(e => round(e) && !e.shut) > 0.35) out.push('Your strokes curl right round.');
      else {
        out.push((long < 1.6 ? 'Dabs, hardly longer than the brush is wide' : long < 5 ? 'Short strokes' : 'Long strokes') + (bent.length / m.ex.length < 0.3 ? ', and straight.' : side > 0.75 ? ', bending to the right.' : side < 0.25 ? ', bending to the left.' : ', bending either way.'));
        if (part(e => e.loose) > 0.5) { /* loops point nowhere */ } else if (any) out.push('They go every which way.');
        else if (m.follow) out.push(runs ? 'They run along the edges of things.' : 'They cut across the edges of things.');
        else out.push((flat ? 'They lie level' : up ? 'They stand upright' : `They slope ${deg > 90 ? 'up' : 'down'} to the right`) + whatever);
      }
    }
    if (m.bare > 0.14) out.push('You leave gaps for the undercoat to show.'); else if (m.over > 2) out.push('You go over everything more than once.');
    const [gx, gy] = m.go; if (Math.hypot(gx, gy) > 0.5) out.push(`You work from ${Math.abs(gy) > Math.abs(gx) ? (gy > 0 ? 'the top down' : 'the bottom up') : gx > 0 ? 'left to right' : 'right to left'}.`);
    return out;
  }

  // ------------------------------------------------------------------ specimens
  // one of your strokes with a single colour on the brush, cut up the way that brush or knife does it
  function sample(e, B, r) {
    const p = e.p.map(v => v / 10), R = e.R;
    if (B.steps <= 1) { const q = e.tap ? [0, 0] : even(p, R * 0.85), out = []; for (let i = 0; i < q.length; i += 2) { const a = r() * TAU, l = R * (B.step || 1); out.push(P.loose([q[i], q[i + 1], q[i] + Math.cos(a) * l, q[i + 1] + Math.sin(a) * l], R, e.col, r, B)); } return out; }
    if (e.tap) return [P.loose([0, 0, R * 1.2, 0, R * 2.4, 0], R, e.col, r, B)];
    if (!B.knife) return [P.loose(even(p, Math.max(1.3, R * 0.4)), R, e.col, r, B)];
    const q = even(p, R * 3), out = []; for (let i = 2; i < q.length; i += 2) out.push(P.loose(q.slice(i - 2, i + 2), R, e.col, r, B)); return out;
  }
  // Two rows of your strokes, in the colours you made them with. `live` keeps each where it is while new
  // ones arrive; without it they are picked from the whole range.
  function card(cv, ex, base, dpr, live, across = 6) {
    const w = cv.clientWidth || 280, h = Math.round(w * 0.36), slots = across * 2, B = P.PAINTERS[base], N = ex.length, c = cv.getContext('2d'), sw = w / across, sh = h / 2;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    for (let i = 0; i < Math.min(N, slots); i++) {
      const e = ex[N <= slots ? i : live ? N - 1 - ((N - 1 - i) % slots) : Math.floor((i + 0.5) * N / slots)], l = sample(e, B, C.rng('card' + i)); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const s of l) for (let j = 0; j < s.q.length; j += 2) { x0 = Math.min(x0, s.q[j]); x1 = Math.max(x1, s.q[j]); y0 = Math.min(y0, s.q[j + 1]); y1 = Math.max(y1, s.q[j + 1]); }
      const k = Math.min(1.5, (sw - 10) / (x1 - x0 + 2 * e.R), (sh - 8) / (y1 - y0 + 2 * e.R)); c.save(); c.translate((i % across + 0.5) * sw - (x0 + x1) / 2 * k, (Math.floor(i / across) + 0.5) * sh - (y0 + y1) / 2 * k);
      for (const s of l) P.paint(c, s, k); c.restore();
    }
  }

  // ------------------------------------------------------------------ keeping a picture you painted
  // Every gesture as numbers: the brush, where it began, and the steps from there, in tenths. The colours
  // needn't be kept. They come from the view, which comes from its seed.
  const pack = gestures => gestures.map(g => { const o = [Math.round(g.R * 100)]; let x = 0, y = 0; for (let i = 0; i < g.path.length; i += 2) { const X = Math.round(g.path[i] * 10), Y = Math.round(g.path[i + 1] * 10); o.push(X - x, Y - y); x = X; y = Y; } return o; });
  // the luck of the nth stroke on a picture, always the same
  const luck = (seed, n) => C.rng(`hand:${seed}:${n}`);
  function relay(packed, desk, seed) {
    return packed.map((o, n) => { const R = o[0] / 100, h = desk.hand(R, luck(seed, n)); let x = 0, y = 0; for (let i = 1; i + 1 < o.length; i += 2) { x += o[i]; y += o[i + 1]; if (i === 1) h.start(x / 10, y / 10); else h.to(x / 10, y / 10); } h.end(); return gesture(h, R); });
  }
  const gesture = (h, R) => Object.assign(h.laid.slice(), { path: h.path.slice(), R });

  // ------------------------------------------------------------------ whose paint is it?
  // what can still be seen of your strokes: a generator, since it lays every stroke again. Gives a canvas
  // that is clear where the paint on top is yours and a pale grey copy of the picture elsewhere.
  function* whose(plan, paper) {
    const k = Math.min(1, 1000 / paper.width), w = Math.round(paper.width * k), h = Math.round(paper.height * k), z = w / plan.W, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); let n = 0;
    for (const l of plan.layers) for (const s of l.strokes) { K.body(c, s, z, 1, l.kind === 'yours' ? '#fff' : '#000'); if (++n % 250 === 0) yield n / plan.count; }
    const m = c.getImageData(0, 0, w, h); c.drawImage(paper, 0, 0, w, h); const o = c.getImageData(0, 0, w, h), d = o.data, q = m.data; let mine = 0;
    for (let i = 0; i < d.length; i += 4) { const v = q[i], L = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; mine += v; d[i] = d[i + 1] = d[i + 2] = 96 + L * 0.42; d[i + 3] = (255 - v) * 0.93; }
    c.putImageData(o, 0, 0); return { cv, share: mine / 255 / (w * h) };
  }

  window.Forger = { ENOUGH, more, learn, specimens, join, plan, notes, card, pack, relay, luck, gesture, whose, measure, pieces, thin, even };
})();
