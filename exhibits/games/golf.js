/* Desk golf — a marble, a hole in a desk pad, and whatever lies about on it. The physics is in desk.js, the holes are made and tried
   out in holes.js, things.js draws them. Here: hands, turns, the score card, and the box showing how it would have done it. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, D = window.Desk, Q = window.Holes, T = window.Things, TAU = Math.PI * 2, words = G.words, cap = s => s.replace(/^./, c => c.toUpperCase());
  const MOST = Q.MOST, NAMES = ['silver', 'brass'], SIGHT = 46, STUB = 9, FULL = D.FAST, SOFT = 9;
  const rel = d => d ? `${Math.abs(d)} ${d < 0 ? 'under' : 'over'} par` : 'level with par', sum = l => l.reduce((a, b) => a + (b || 0), 0), some = n => `${words(n)} stroke${n === 1 ? '' : 's'}`;
  const course = level => Q.COURSE[level === 'two' ? 'nine' : level];

  function open(host) {
    const S = host.sound; let level = 'three', seed = '', want = [], two = false, k = 0, who = 0, card = [[], []], strokes = 0, phase = 'lay', at = [0, 0], from = [0, 0], P = null, made = [], job = null, begun = false;
    let V = null, w = 1, h = 1, bed = null, hulls = [], t = 0, dirty = true, pace = 1, press = null, aim = null, shot = null, wait = 0, old = null, slide = 0, demo = null, tracks = [], waving = 0, flagged = 1, club = null, note = '', ripple = null, sight = null, since = 0;
    const last = () => k === want.length - 1, first = () => two && k % 2 ? 1 : 0, longest = () => Math.max(90, Math.min(200, Math.min(w, h) * 0.34)), speedOf = p => SOFT + (FULL - SOFT) * p, toHole = () => Math.hypot(P.hole[0] - at[0], P.hole[1] - at[1]);

    // ---------------------------------------------------------------- the box lays out holes while you play, always one ahead
    function work(ms) {
      if (!job) { let i = k; while (made[i]) i++; if (i > Math.min(k + 1, want.length - 1)) return; job = { i, it: Q.build(seed, i, want[i]) }; }
      const t0 = performance.now(); do { const q = job.it.next(); if (q.done) { made[job.i] = q.value; job = null; if (phase === 'lay' && made[k]) set(); return; } } while (performance.now() - t0 < ms);
    }
    // the hole that is ready comes onto the table
    function set() { P = made[k]; at = P.tee.slice(); strokes = 0; who = first(); tracks = []; paint(); phase = old && !host.reduced ? 'slide' : 'aim'; slide = 0; if (phase === 'aim') old = null; tell(); teach(); host.keep(); }
    function paint() { w = host.w; h = host.h; V = T.view(w, h, 46, host.dpr, C.theme() === 'dark'); const q = P || { solids: [], flats: [] }; bed = T.bed(q, V); hulls = q.solids.filter(o => !(o.half < 0)).map(o => ({ o, ...T.hull(o, V) })); for (const l of tracks) for (let i = 1; i < l.length; i++) trail(l[i - 1], l[i]); dirty = true; }
    // a marble leaves a faint line in the felt
    function trail(a, b) {
      const g = bed.getContext('2d'), [x0, y0] = V.at(...a), [x1, y1] = V.at(...b), r = V.s; g.save(); for (const q of hulls) if (Math.min(x0, x1) < q.x1 + r && Math.max(x0, x1) > q.x0 - r && Math.min(y0, y1) < q.y1 + r && Math.max(y0, y1) > q.y0 - r) { const c = new Path2D(); c.rect(0, 0, w, h); c.addPath(q.path); g.clip(c, 'evenodd'); }
      if (Math.hypot(b[0] - P.hole[0], b[1] - P.hole[1]) < 4) { const c = new Path2D(), [X, Y] = V.at(...P.hole); c.rect(0, 0, w, h); c.arc(X, Y, (D.HOLE + 0.34) * r, 0, TAU); g.clip(c, 'evenodd'); }
      g.strokeStyle = V.night ? 'rgba(225,240,225,0.07)' : 'rgba(235,250,238,0.13)'; g.lineWidth = 0.75 * V.s; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore();
    }

    // ---------------------------------------------------------------- what is said
    function tell(what) {
      const lead = what ? what + ' ' : '', mine = two ? `${cap(NAMES[who])}: ` : ''; host.count(P && phase !== 'lay' ? `Hole ${k + 1} of ${want.length}, par ${P.par}${strokes ? `, ${strokes} stroke${strokes === 1 ? '' : 's'}` : ''}` : `Hole ${k + 1} of ${want.length}`); sheet();
      if (phase === 'lay') host.say(`${lead}<span class="muted">The box is laying out the ${k ? 'next' : 'first'} hole.</span>`);
      else if (phase === 'aim' || phase === 'slide') host.say(lead + (strokes ? `${mine}Stroke ${strokes + 1}. <span class="muted">${Math.max(1, Math.round(toHole()))} cm to the hole.</span>` : `${mine}<b>${P.name}.</b> Par ${P.par}.${begun ? '' : ' <span class="muted">Press anywhere, pull back and let go.</span>'}`));
      else if (phase === 'show') host.say(lead + `The box’s way: ${some(P.way.length)}. <span class="muted">It tries thousands in its head first, and its hand never shakes.</span>`); else if (what) host.say(what);
      const show = { id: 'show', label: 'The box’s way', title: 'Watch how the box would have done it', press: () => show1() }; host.actions(phase === 'in' ? [{ id: 'next', label: 'Next hole', primary: true, press: next }, ...(P.way ? [show] : [])] : phase === 'show' ? [{ id: 'stop', label: 'Stop', press: stop }] : phase === 'over' && P.way ? [show] : []);
    }
    // the result, beside the hole
    function label(html) { if (!html) return host.bubble(''); const [X, Y] = V.at(...P.hole), s = V.s; host.bubble(html, X, Y, Math.min(260, w - 20)); const z = host.bubbleSize(); host.bubble(html, X, Y + 3.4 * s + z.h < h - 8 ? Y + 3.4 * s + z.h / 2 : Y - Math.max(s, 6.5) * 8.6 - z.h / 2, Math.min(260, w - 20)); }
    // for somebody who has never done it
    function teach() { if (host.book.rolled || begun || phase !== 'aim') return; const [X, Y] = V.at(...at), s = V.s; host.bubble('<p><b>Pull back and let go</b></p>', X, Y + (Y > h * 0.6 ? -4.5 : 4.5) * s, 240); }
    function sheet() {
      const n = want.length, on = i => i === k && phase !== 'over' ? ' class="on"' : '', cells = (l, f) => l.map((v, i) => `<td${on(i)}>${f(v, i)}</td>`).join(''), pars = want.map((_, i) => made[i] && i <= k ? made[i].par : ''), row = c => want.map((_, i) => c[i] || ''), mark = (v, i) => v ? `<span class="${v < pars[i] ? 'low' : v > pars[i] ? 'high' : ''}">${v}</span>` : '', who2 = two ? [['Silver', card[0]], ['Brass', card[1]]] : [['You', card[0]]];
      const html = `<table class="card n${n}" aria-label="The score card"><tr><th>Hole</th>${cells(want, (_, i) => i + 1)}<th>All</th></tr><tr><th>Par</th>${cells(pars, v => v)}<th>${sum(pars) || ''}</th></tr>${who2.map(([name, c]) => `<tr class="you"><th>${name}</th>${cells(row(c), mark)}<th>${sum(c) || ''}</th></tr>`).join('')}</table>`; if (host.extra.sig !== html) { host.extra.sig = html; host.extra.innerHTML = html; }
    }

    // ---------------------------------------------------------------- a stroke
    function shoot(a, v) {
      if (!begun) { begun = true; host.begun(); label(); } host.book.rolled = true; from = at.slice(); strokes++; const q = D.roll(P, at[0], at[1], Math.cos(a) * v, Math.sin(a) * v); shot = { ...q, now: 0, i: 0, hit: 0, sp: v }; club = { x: at[0], y: at[1], a, p: Math.max(0, (v - SOFT) / (FULL - SOFT)), t: 0 }; press = aim = sight = null; phase = 'swing'; tracks.push([at.slice()]); tell(); dirty = true;
    }
    const HEARD = { book: v => S.thud(v), ruler: v => S.wood(v), pencil: v => S.wood(v), domino: v => S.wood(v), box: v => S.wood(v * 0.8), eraser: v => S.rubber(v), tape: v => S.rubber(v), tube: v => S.wood(v * 0.6), die: v => S.clink(v * 0.7), coin: v => S.clink(v), magnet: v => S.clink(v), mug: v => { S.clink(v); S.ring(-5, v * 0.5); }, handle: v => S.clink(v), pot: v => S.thud(v * 0.8), fan: v => S.clink(v * 0.8) };
    const hear = ([, thing, k]) => { const v = C.clamp(k / 75, 0.1, 1); if (thing === 'hole') S.tick(); else if (!thing) S.thud(v * 0.8); else (HEARD[thing.kind] || S.wood)(v); };
    // rolls whatever is rolling on by dt; true when it has got there
    function roll(q, dt, line) {
      q.now = Math.min(q.t, q.now + dt); const p = D.along(q.path, q.now, q.i); while (q.i < p.i) { q.i++; if (line) { const [, x, y] = q.path[q.i], z = line[line.length - 1]; if (Math.hypot(x - z[0], y - z[1]) > 0.3) { trail(z, [x, y]); line.push([x, y]); } } } if (line) { const z = line[line.length - 1]; if (Math.hypot(p.x - z[0], p.y - z[1]) > 0.8) { trail(z, [p.x, p.y]); line.push([p.x, p.y]); } }
      while (q.hit < q.hits.length && q.hits[q.hit][0] <= q.now) hear(q.hits[q.hit++]); q.sp = p.sp; S.slide(q.now < q.t ? 0.05 + p.sp / 260 : 0); q.x1 = p.x; q.y1 = p.y; return q.now >= q.t;
    }
    // it lies still, or it is in, or in the coffee
    function rest() {
      const q = shot; S.slide(0); dirty = true; at = [q.x, q.y]; if (q.end === 'hole') { phase = 'sink'; wait = 0.34; S.plop(0.5); S.thud(0.5); waving = 1.4; return; }
      if (q.end === 'spill') { strokes++; phase = 'wet'; wait = 0.9; ripple = { x: q.x, y: q.y, t: 0 }; S.splash(0.5); return; }
      shot = null; if (strokes >= MOST) return lost(); phase = 'aim'; tell(); host.keep();
    }
    function lost() { phase = 'in'; S.bad(); ended(MOST + 1, `${cap(words(MOST))} strokes, and it isn’t in. The box picks the marble up and writes down ${words(MOST + 1)}.`); }
    const praise = (n, par) => n === 1 ? 'In one!' : `${cap(some(n))}${n < par ? `, ${words(par - n)} better than par` : n === par ? ', and that’s par' : `, ${words(n - par)} more than par`}.`;
    function ended(n, say) {
      shot = null; card[who][k] = n; const b = host.book; if (n === 1) b.aces = (b.aces || 0) + 1; if (two && who === first()) { note = `${cap(NAMES[who])}: ${say}`; phase = 'swap'; wait = 1.7; tell(note); label(`<p><b>${cap(NAMES[who])}: ${words(n)}</b></p><p>Now ${NAMES[1 - who]}.</p>`); host.keep(); return; }
      label(`<p><b>${n > MOST ? 'Picked up' : n === 1 ? 'In one!' : cap(some(n))}</b></p>${last() ? '' : '<p>Press for the next hole</p>'}`); since = t; if (last()) { phase = 'end'; wait = 1.5; tell(say); host.keep(); return; } phase = 'in'; const done = card[who].reduce((a, v, i) => a + v - made[i].par, 0); tell(`${two ? cap(NAMES[who]) + ': ' : ''}${say}${two ? '' : ` <span class="muted">${k ? `So far ${rel(done)}.` : ''}</span>`}`); host.keep();
    }
    function next() { if (phase !== 'in') return; S.tap(); label(); old = snap(); k++; P = null; phase = 'lay'; if (made[k]) set(); else { P = made[k - 1]; tell(); } dirty = true; }
    function finish() {
      phase = 'over'; label(); const pars = sum(made.map(m => m && m.par)), all = sum(card[0]), d = all - pars, b = host.book, box = sum(made.map(m => m && m.way ? m.way.length : 0)); tell(); host.say('');
      if (two) { const o = sum(card[1]), win = all < o ? 0 : 1; S.chime(); host.over(all === o ? { title: 'A draw', text: `${all} strokes each, over nine holes.`, solved: false, again: 'Another course' } : { title: `${cap(NAMES[win])} wins`, text: `${Math.min(all, o)} strokes to ${Math.max(all, o)}, over nine holes.`, solved: false, again: 'Another course' }); return; }
      b.low = b.low || {}; const was = b.low[level]; if (was == null || d < was) b.low[level] = d; if (d <= 0) S.chime(); else S.ring(4);
      host.over({ title: `${all} strokes, ${rel(d)}`, text: `${was == null ? '' : d < was ? `Your best so far was ${rel(was)}. ` : `Your best is ${rel(was)}. `}The box’s own ways add up to ${box}.`, solved: true, score: all, again: 'Another course' });
    }

    // ---------------------------------------------------------------- the box's way
    function show1() { if (phase !== 'in' && phase !== 'over' || !P.way) return; S.tap(); label(); demo = { back: phase, i: 0, at: P.tee.slice(), wait: 0.35, q: null, say: '' }; phase = 'show'; tell(); dirty = true; }
    function stop() { if (!demo) return; phase = demo.back; demo = null; club = null; S.slide(0); const n = card[who][k]; tell(phase === 'in' ? `${praise(n, P.par)}` : ''); if (phase === 'over') host.say(''); dirty = true; }
    function showing(dt) {
      const d = demo; if (d.q) { if (roll(d.q, dt)) { d.at = [d.q.x, d.q.y]; const end = d.q.end; d.q = null; d.i++; d.wait = 0.5; if (end === 'hole') { S.plop(0.4); waving = 1; d.wait = 0.9; } if (d.i >= P.way.length) d.i = 99; } return; }
      if ((d.wait -= dt) > 0) return; if (d.i === 99) return stop(); const [a, v] = P.way[d.i]; if (!d.aim) { d.aim = { a, p: 0, v, t: 0 }; return; } d.aim.t += dt; d.aim.p = (v - SOFT) / (FULL - SOFT) * C.smoothstep(0, 0.55, d.aim.t); if (d.aim.t < 0.75) return; const q = D.roll(P, d.at[0], d.at[1], Math.cos(a) * v, Math.sin(a) * v); d.q = { ...q, now: 0, i: 0, hit: 0 }; club = { x: d.at[0], y: d.at[1], a, p: (v - SOFT) / (FULL - SOFT), t: 0 }; d.aim = null; S.wood(0.3);
    }

    // ---------------------------------------------------------------- hands
    function pull(p) { const dx = press.x - p.x, dy = press.y - p.y, l = Math.hypot(dx, dy); if (l < 8) { aim = sight = null; dirty = true; return; } point(Math.atan2(dy, dx) - V.turn, C.clamp((l - 8) / longest(), 0, 1)); }
    // takes aim, and looks as far as an eye can
    function point(a, p) { aim = { a, p }; const v = speedOf(p), q = D.roll(P, at[0], at[1], Math.cos(a) * v, Math.sin(a) * v), touch = q.hits.length ? q.hits[0][0] : NEVER, dots = []; let far = 0, end = SIGHT, next1 = 2.2, hit = null; for (let i = 0; i < q.path.length - 1; i++) { const [t0, x, y] = q.path[i], [, x1, y1] = q.path[i + 1], l = Math.hypot(x1 - x, y1 - y); if (!hit && t0 >= touch - 1e-9 && i) { hit = [x, y]; end = Math.min(end, far + STUB); } while (next1 <= far + l && next1 <= end) { const u = (next1 - far) / l; dots.push([x + (x1 - x) * u, y + (y1 - y) * u, next1 / end]); next1 += 2.2; } far += l; if (far >= end) break; } sight = { dots, hit }; dirty = true; }
    const NEVER = 1e9;

    // ---------------------------------------------------------------- the picture
    const inside = (o, x, y) => { const q = o.of, dx = x - q.x, dy = y - q.y, c = Math.cos(q.a), s = Math.sin(q.a); return Math.abs(dx * c + dy * s) < q.L / 2 + D.R && Math.abs(dy * c - dx * s) < q.h; };
    // is the thing nearer to the eye than a marble at x, y?
    function before(o, x, y) { if (o.of && inside(o, x, y)) return true; const q = o.of ? { x: o.of.x, y: o.of.y, c: Math.cos(o.of.a), s: Math.sin(o.of.a), hx: o.of.L / 2, hy: o.of.h + 0.7 } : o, dx = x - q.x, dy = y - q.y, X = dx * q.c + dy * q.s, Y = dy * q.c - dx * q.s, a = C.clamp(X, -q.hx, q.hx) - X, b = C.clamp(Y, -q.hy, q.hy) - Y, u = a * q.c - b * q.s, v = a * q.s + b * q.c, down = V.up ? u : v, l = Math.hypot(u, v); return l > 0 && down > 0.12 * l; }
    function over(g, q) { g.save(); g.clip(q.path); g.drawImage(bed, 0, 0, w, h); g.restore(); }
    function ball(g, x, y, o) { const [X, Y] = V.at(x, y), r = D.R * V.s * 1.3; let hid = false; T.marble(g, V, x, y, o); for (const q of hulls) if (X + r > q.x0 && X - r < q.x1 && Y + r > q.y0 && Y - r * 1.4 < q.y1 && before(q.o, x, y)) { over(g, q); if (g.isPointInPath(q.path, X * V.dpr, (Y - D.R * T.LIFT * V.s) * V.dpr)) hid = true; } return hid; }
    function rim(g, x, y, al = 0.8) { const [X, Y] = V.at(x, y); g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.arc(X, Y - D.R * T.LIFT * V.s, D.R * V.s, 0, TAU); g.stroke(); g.setLineDash([]); }
    // an eraser on the end of a match: gap in cm behind the marble
    function putter(g, x, y, a, gap, al) {
      const [X, Y] = V.at(x, y), s = Math.max(V.s, 6.5); g.save(); g.globalAlpha = al; g.translate(X, Y - 0.3 * s); g.rotate(a + V.turn); const bx = -(D.R * V.s + (gap + 0.75) * s); g.fillStyle = 'rgba(0,14,8,0.28)'; g.beginPath(); g.roundRect(bx - 0.75 * s, -1.75 * s + 0.4 * s, 1.5 * s, 3.5 * s, 0.35 * s); g.fill(); g.lineCap = 'round'; g.lineWidth = 0.55 * s; g.strokeStyle = 'rgba(0,14,8,0.2)'; g.beginPath(); g.moveTo(bx, 0.6 * s); g.lineTo(bx - 9 * s, 3.4 * s); g.stroke(); g.strokeStyle = '#b98d56'; g.lineWidth = 0.62 * s; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx - 9 * s, 1.8 * s); g.stroke(); g.strokeStyle = '#ecd2a0'; g.lineWidth = 0.36 * s; g.beginPath(); g.moveTo(bx, -0.08 * s); g.lineTo(bx - 9 * s, 1.72 * s); g.stroke();
      g.fillStyle = '#c4657d'; g.beginPath(); g.roundRect(bx - 0.75 * s, -1.75 * s, 1.5 * s, 3.5 * s, 0.35 * s); g.fill(); g.fillStyle = '#ef9fb2'; g.beginPath(); g.roundRect(bx - 0.62 * s, -1.72 * s, 1.24 * s, 3.36 * s, 0.32 * s); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(bx + 0.2 * s, -1.4 * s, 0.2 * s, 2.8 * s); g.restore();
    }
    function aiming(g, x, y, q, see) {
      const [X, Y] = V.at(x, y), s = V.s; if (see) { for (const [a, b, u] of see.dots) { const [p, r] = V.at(a, b); g.fillStyle = `rgba(255,255,255,${0.85 * (1 - 0.75 * u)})`; g.beginPath(); g.arc(p, r - D.R * T.LIFT * s, Math.max(1.4, 0.2 * s), 0, TAU); g.fill(); } if (see.hit) { const [p, r] = V.at(...see.hit); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.arc(p, r - D.R * T.LIFT * s, D.R * s, 0, TAU); g.stroke(); } }
      putter(g, x, y, q.a, 0.3 + q.p * 6.5, 1); return () => { const R = D.R * s + Math.max(5, 0.55 * s), a0 = -Math.PI * 0.75; g.lineCap = 'round'; g.lineWidth = Math.max(3, 0.34 * s); g.strokeStyle = 'rgba(0,16,8,0.4)'; g.beginPath(); g.arc(X, Y - D.R * T.LIFT * s, R, a0, a0 + TAU * 0.75); g.stroke(); g.strokeStyle = q.p > 0.99 ? '#ff8a5c' : '#ffd873'; g.beginPath(); g.arc(X, Y - D.R * T.LIFT * s, R, a0, a0 + TAU * 0.75 * Math.max(0.02, q.p)); g.stroke(); g.lineCap = 'butt'; };
    }
    function draw(g, dt) {
      const live = P && P.flats || [], still = host.reduced; g.clearRect(0, 0, w, h); g.drawImage(bed, 0, 0, w, h); if (!P) return;
      for (const o of live) if (o.kind === 'record') { const [X, Y] = V.at(o.x, o.y), r = o.r * V.s; T.record(g, V, o, still ? 0.1 : t); for (const q of hulls) if (X + r > q.x0 && X - r < q.x1 && Y + r > q.y0 && Y - r < q.y1) over(g, q); }
      for (const o of live) if (o.kind === 'fan') { T.wind(g, V, o, t, still); const [X, Y] = V.at(o.x, o.y), r = Math.hypot(o.hx, o.hy) * V.s; for (const q of hulls) if (X + r > q.x0 && X - r < q.x1 && Y + r > q.y0 && Y - r < q.y1) over(g, q); }
      let mx = at[0], my = at[1], hid = false, seen = null, ring = null; const steel = two && who === 1;
      if (phase === 'show') { const d = demo; if (d.q) [mx, my] = [d.q.x1 ?? d.at[0], d.q.y1 ?? d.at[1]]; else [mx, my] = d.at; if (d.aim) ring = aiming(g, mx, my, d.aim, null); if (d.i !== 99) hid = ball(g, mx, my, { brass: true, ghost: 0.82 }); if (hid && !d.q) rim(g, mx, my, 0.5); if (ring) ring(); }
      else if (phase === 'aim') { const q = aim; if (q) ring = aiming(g, mx, my, q, sight); hid = ball(g, mx, my, { brass: steel }); if (hid) rim(g, mx, my); if (ring) ring(); }
      else if (phase === 'swing' || phase === 'roll') { if (shot.x1 != null) [mx, my] = [shot.x1, shot.y1]; hid = ball(g, mx, my, { brass: steel }); }
      else if (phase === 'sink') { const u = 1 - C.clamp(wait / 0.34, 0, 1); T.marble(g, V, P.hole[0], P.hole[1], { brass: steel, drop: C.smoothstep(0, 0.8, u), ghost: 1 - C.smoothstep(0.7, 1, u) }); }
      else if (phase === 'wet' && ripple) { ripple.t += dt; const [X, Y] = V.at(ripple.x, ripple.y); if (ripple.t < 0.3) T.marble(g, V, ripple.x, ripple.y, { brass: steel, drop: ripple.t / 0.3, ghost: 1 - ripple.t / 0.3 }); for (let i = 0; i < 3; i++) { const u = ripple.t * 1.6 - i * 0.22; if (u <= 0 || u >= 1) continue; g.strokeStyle = `rgba(214,170,120,${0.8 * (1 - u)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, u * 4.5 * V.s, u * 3.9 * V.s, 0, 0, TAU); g.stroke(); } }
      else if (phase === 'swap') { const u = C.clamp(1 - wait / 0.5, 0, 1); if (u > 0) T.marble(g, V, P.tee[0], P.tee[1], { brass: !steel, ghost: u }); }
      if (club) { club.t += dt; const u = club.t / 0.075, al = C.clamp(1 - (club.t - 0.09) / 0.22, 0, 1); if (al <= 0) club = null; else putter(g, club.x, club.y, club.a, u < 1 ? (0.3 + club.p * 6.5) * (1 - u) : -Math.min(0.9, (u - 1) * 0.5), al); }
      const near = phase === 'aim' ? toHole() < 17 : Math.hypot(mx - P.hole[0], my - P.hole[1]) < 9, to = near && /aim|roll|swing|show/.test(phase) ? 0.14 : 1; flagged += (to - flagged) * Math.min(1, dt * 9); if (Math.abs(to - flagged) < 0.01) flagged = to; T.flag(g, V, P.hole, phase === 'lay' ? k : k + 1, still ? 0.3 : t + (waving > 0 ? waving * 5 : 0), flagged); if (waving > 0) waving = Math.max(0, waving - dt);
    }
    const snap = () => { const c = document.createElement('canvas'); c.width = Math.ceil(w * host.dpr); c.height = Math.ceil(h * host.dpr); const g = c.getContext('2d'); g.scale(host.dpr, host.dpr); draw(g, 0); return c; };
    function frame(g, dt) {
      dt *= pace; t += dt; work(phase === 'lay' ? 13 : phase === 'aim' && !aim || phase === 'in' || phase === 'over' ? 5 : 2);
      if (phase === 'swing') { if ((shot.wait = (shot.wait || 0) + dt) > 0.075) { phase = 'roll'; S.wood(0.25 + shot.sp / 160); } } else if (phase === 'roll') { if (roll(shot, dt, tracks[tracks.length - 1])) rest(); } else if (phase === 'sink') { if ((wait -= dt) <= 0) { S.ring(strokes < P.par ? 7 : strokes === P.par ? 4 : 0, 0.6); ended(strokes, praise(strokes, P.par)); } }
      else if (phase === 'wet') { if ((wait -= dt) <= 0) { shot = ripple = null; at = from.slice(); if (strokes >= MOST) lost(); else { phase = 'aim'; tell('In the coffee: one stroke more, and back to where it was.'); host.keep(); } } } else if (phase === 'swap') { if ((wait -= dt) <= 0) { label(); who = 1 - who; at = P.tee.slice(); strokes = 0; tracks = []; phase = 'aim'; paint(); tell(note); host.keep(); } } else if (phase === 'end') { if ((wait -= dt) <= 0) finish(); } else if (phase === 'show') showing(dt);
      if (phase === 'slide') { slide = Math.min(1, slide + dt / 0.75); const e = slide * slide * (3 - 2 * slide), x = Math.round(-e * w); g.clearRect(0, 0, w, h); g.drawImage(old, x, 0, w, h); g.save(); g.translate(x + w, 0); draw(g, dt); g.restore(); if (slide >= 1) { old = null; phase = 'aim'; dirty = true; tell(); } return; }
      const alive = !host.reduced && P && P.flats.some(o => o.kind === 'record' || o.kind === 'fan'), moving = /swing|roll|sink|wet|swap|show|lay/.test(phase) || club || waving > 0 || flagged > 0.14 && flagged < 1; if (!alive && !moving && !dirty) return; dirty = false; draw(g, dt);
    }

    return {
      start(l, s) { level = l; seed = s; two = l === 'two'; want = course(l); k = 0; who = 0; card = [[], []]; strokes = 0; made = []; job = null; P = null; old = null; demo = shot = press = aim = sight = club = ripple = null; tracks = []; begun = false; phase = 'lay'; host.extra.sig = ''; label(); paint(); tell(); },
      save() {
        let a = at, n = strokes, f = phase === 'in' || phase === 'end' || phase === 'over' || phase === 'show' ? 'in' : phase === 'lay' ? 'lay' : 'aim', c = card, wh = who; const q = shot;
        // left while the marble rolls: it's written down as it will have ended
        if (q && P) { c = card.map(l => l.slice()); if (phase !== 'wet' && q.end === 'spill') n++; if (q.end === 'hole') { c[who][k] = n; f = 'in'; } else if (n >= MOST) { c[who][k] = MOST + 1; f = 'in'; } else a = q.end === 'spill' ? from : [q.x, q.y]; } if (f === 'in' && two && c[1 - wh][k] == null) { wh = 1 - wh; f = 'aim'; n = 0; a = P.tee; } else if (phase === 'swap') { wh = 1 - who; n = 0; a = P.tee; }
        return { v: 1, level, seed, k, who: wh, strokes: n, at: a.map(x => +x.toFixed(4)), phase: f, card: c, begun, made: made.map(m => m ? { try: m.try, par: m.par, way: m.way } : null) };
      },
      load(m) {
        if (m.v !== 1 || !course(m.level)) return false; level = m.level; seed = m.seed; two = level === 'two'; want = course(level); k = m.k; card = m.card; begun = m.begun; made = []; job = null; old = demo = shot = press = aim = sight = club = null; tracks = []; host.extra.sig = '';
        for (let i = 0; i < m.made.length; i++) { const q = m.made[i]; if (!q) continue; if (i < k) { made[i] = { par: q.par, way: q.way, try: q.try }; continue; } const p = Q.again(seed, i, want[i], q.try); if (!p) return false; Object.assign(p, { par: q.par, way: q.way, try: q.try }); made[i] = p; }
        if (m.phase === 'lay' || !made[k]) { P = null; phase = 'lay'; paint(); tell(); return true; } P = made[k]; at = m.at; who = m.who; strokes = m.strokes; if (P.solids.some(o => D.reach(o, at[0], at[1]) < D.R - 0.05)) return false; paint(); if (m.phase === 'in') { phase = last() ? 'end' : 'in'; wait = 0.3; at = P.hole.slice(); tell(praise(card[who][k], P.par)); } else { phase = 'aim'; tell(); } return true;
      },
      frame, resize() { if (bed) { old = null; if (phase === 'slide') phase = 'aim'; label(); paint(); teach(); } }, theme() { paint(); },
      down(p) { if (phase === 'show') return stop(); if (phase === 'in' && t - since > 0.45) return next(); if (phase !== 'aim' || p.right) return; press = p; aim = sight = null; dirty = true; if (!begun) label(); }, move(p) { if (press && phase === 'aim') pull(p); }, up(p) { if (!press) return; press = null; if (p.cancel || !aim || phase !== 'aim') { aim = sight = null; dirty = true; teach(); return; } shoot(aim.a, speedOf(aim.p)); },
      key(e) {
        if (e.key === 'Escape') { if (aim) { aim = sight = press = null; dirty = true; return true; } if (phase === 'show') { stop(); return true; } return false; } if (phase === 'in' && /^(Enter| |n)$/i.test(e.key)) { next(); return true; } if (/^b$/i.test(e.key) && /in|over/.test(phase)) { show1(); return true; } if (phase !== 'aim') return /^Arrow| |Enter/.test(e.key);
        const q = aim || { a: Math.atan2(P.hole[1] - at[1], P.hole[0] - at[0]), p: 0.45 }, fine = e.shiftKey ? 0.2 : 1; if (e.key === 'ArrowLeft') point(q.a - 0.03 * fine, q.p); else if (e.key === 'ArrowRight') point(q.a + 0.03 * fine, q.p); else if (e.key === 'ArrowUp') point(q.a, C.clamp(q.p + (aim ? 0.04 * fine : 0), 0, 1)); else if (e.key === 'ArrowDown') point(q.a, C.clamp(q.p - 0.04 * fine, 0, 1)); else if (e.key === 'Enter' || e.key === ' ') { if (aim) shoot(aim.a, speedOf(aim.p)); else point(q.a, q.p); } else return false; return true;
      },
      close() { host.extra.sig = ''; label(); S.slide(0); },
      // for tests
      get phase() { return phase; }, get P() { return P; }, get at() { return at; }, get aim() { return aim; }, get k() { return k; }, get who() { return who; }, get card() { return card; }, get strokes() { return strokes; }, get V() { return V; }, get made() { return made; }, get shot() { return shot; }, get sight() { return sight; }, get pace() { return pace; }, set pace(v) { pace = v; }, shoot, next, work,
      where: (x = at[0], y = at[1]) => V.at(x, y), pullFor: (a, v) => { const l = 8 + (v - SOFT) / (FULL - SOFT) * longest(); return [-Math.cos(a + V.turn) * l, -Math.sin(a + V.turn) * l]; }, put(x, y) { at = [x, y]; dirty = true; },
    };
  }

  // ------------------------------------------------------------------ its picture in the case: a bank shot round a book
  let pic = null;
  function icon(g, w, h, t) {
    const d = Math.min(2, window.devicePixelRatio || 1), night = C.theme() === 'dark', sig = [Math.round(w), Math.round(h), d, night].join(); if (!pic || pic.sig !== sig) {
      const X0 = 33, Y0 = 21, s = Math.max(w / X0, h / Y0), P = { flats: [D.flat({ kind: 'note', x: 27.5, y: 17.5, a: 0.2, hx: 3.8, hy: 3.8, look: 3 })], hole: [26.5, 8.5], tee: null, solids: [D.solid({ kind: 'book', x: 13.6, y: 5, a: Math.PI / 2 + 0.05, hx: 6.4, hy: 4.4, q: 0.35, e: 0.66, look: 11 }), D.solid({ kind: 'domino', x: 17.8, y: 14.6, a: 1.2, hx: 2.05, hy: 0.85, q: 0.35, look: 7 }), D.solid({ kind: 'eraser', x: 6.4, y: 16.8, a: 0.4, hx: 2.4, hy: 0.9, q: 0.5, look: 4 }), D.solid({ kind: 'coin', x: 21.8, y: 17.6, q: 1.4, look: 9 })] };
      const V = { w, h, s, up: false, ox: 0, oy: 0, pw: D.W * s, ph: D.H * s, dpr: d, night, turn: 0, at: (x, y) => [x * s, y * s] }; pic = { sig, P, V, bed: T.bed(P, V), way: [[3.6, 9.4], [6.2, 11.8], [14.2, 18.8], [26.5, 8.5]] };
    }
    const { V, P, way } = pic; g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 6); g.clip(); g.drawImage(pic.bed, 0, 0, w, h); const q = t ? t % 3.4 : 0, len = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1])), all = len.reduce((a, b) => a + b, 0), u = C.clamp((q - 0.35) / 1.5, 0, 1); let far = all * (1 - (1 - u) * (1 - u)), i = 0; while (i < len.length - 1 && far > len[i]) far -= len[i++]; const m = Math.min(1, far / len[i]), x = way[i][0] + (way[i + 1][0] - way[i][0]) * m, y = way[i][1] + (way[i + 1][1] - way[i][1]) * m;
    if (u >= 1) { const e = C.clamp((q - 1.85) / 0.25, 0, 1); if (e < 1) T.marble(g, V, ...P.hole, { drop: e, ghost: 1 - e * 0.6 }); } else T.marble(g, V, x, y); T.flag(g, V, P.hole, 1, t || 0.3, 1); g.restore();
  }

  G.add({
    id: 'golf', name: 'Desk golf', line: 'Roll a marble round everything that lies on a desk.', icon, open, timed: false, daily: true, dailyLevel: 'nine', word: true,
    goal: '<p>Get the marble into the hole in as few strokes as you can. Press anywhere, pull back, and let go.</p>', label: 'A desk pad with a marble, a hole, and things in the way',
    rules: '<p>The further you pull, the harder the stroke. The dots show where the marble will go, up to its first bounce and a little further.</p><ul><li>Off the edge of the pad, a book or an eraser it bounces well. Going round a corner is often better than going past it.</li><li>A sticky note slows the marble down, a postcard hardly does.</li><li>The record carries it round, the magnet pulls it, and the fan blows it aside.</li><li>Coffee swallows it: one stroke more, and back to where it was.</li><li>A tube lets it through.</li></ul><p>If it comes to the hole too fast, it jumps over. After eight strokes the marble is picked up and counts as nine.</p><p>Keys: <kbd>←</kbd> <kbd>→</kbd> turn, <kbd>↑</kbd> <kbd>↓</kbd> harder or softer, with <kbd>Shift</kbd> in small steps, <kbd>Enter</kbd> plays.</p>',
    levels: [{ id: 'three', name: 'Three holes', about: 'a few minutes' }, { id: 'nine', name: 'Nine holes', about: 'a whole round' }, { id: 'two', name: 'Two players', about: 'nine holes, taking turns' }], newTitle: 'Another course', newLabel: 'A new course',
    tally: (book, id) => { const b = (book.low || {})[id]; return b == null ? '' : `best: ${rel(b)}`; }, record: book => { const l = book.low || {}, n = Object.values(book.done || {}).reduce((a, b) => a + b, 0), b = l.nine != null ? l.nine : l.three; return b == null ? '' : `${n} round${n === 1 ? '' : 's'}, best ${rel(b)}`; }, dayText: n => `Today’s, done in ${n} strokes`,
    notes: '<h2>Where the holes come from</h2><p>The box puts every hole together from rulers, books, dominoes and whatever else lies about. Then it plays the hole six times over, not as well as it can, but like somebody with ordinary eyes and a hand that shakes a little. What that somebody needs on average is par. If a hole is too easy for its place in the round, or too hard, the box clears the desk and tries again.</p><p>When you’ve finished a hole, you can watch the box’s own way. For that it tries thousands of strokes in its head and never misses, so don’t take it to heart.</p>',
  });
})();
