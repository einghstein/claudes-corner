/* Frogs — the game on the pond. Needs pond.js and kit.js. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, P = window.Pond, TAU = Math.PI * 2, words = G.words;
  const INK = ['', '#c9ecff', '#c6f2b4', '#ffe48a', '#ffbe7a', '#ff9d94', '#f3b7dc', '#ffffff', '#ffffff', '#ffffff', '#ffffff'];

  // ------------------------------------------------------------------ frogs, large and small
  // s: half its width; look: where its eyes go, -1 to 1; shut: 0 to 1; low: only the eyes are above the water
  function frog(g, x, y, s, look, shut, low) {
    g.save(); g.translate(x, y); g.lineWidth = Math.max(0.8, s * 0.09); g.strokeStyle = '#3f6d22';
    if (!low) {
      g.fillStyle = '#93cf52'; g.beginPath(); g.ellipse(0, s * 0.22, s, s * 0.7, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = 'rgba(236,246,180,0.75)'; g.beginPath(); g.ellipse(0, s * 0.52, s * 0.62, s * 0.3, 0, 0, TAU); g.fill();
      g.strokeStyle = '#33591b'; g.beginPath(); g.moveTo(-s * 0.6, s * 0.22); g.quadraticCurveTo(0, s * 0.62, s * 0.6, s * 0.22); g.stroke();
      g.fillStyle = 'rgba(240,130,110,0.5)'; for (const d of [-1, 1]) { g.beginPath(); g.arc(d * s * 0.68, s * 0.2, s * 0.13, 0, TAU); g.fill(); }
    }
    for (const d of [-1, 1]) {
      g.strokeStyle = '#3f6d22'; g.fillStyle = '#93cf52'; g.beginPath(); g.arc(d * s * 0.5, -s * 0.38, s * 0.37, 0, TAU); g.fill(); g.stroke();
      if (shut > 0.6) { g.strokeStyle = '#33591b'; g.beginPath(); g.moveTo(d * s * 0.5 - s * 0.2, -s * 0.36); g.lineTo(d * s * 0.5 + s * 0.2, -s * 0.36); g.stroke(); }
      else { g.fillStyle = '#fbf4c6'; g.beginPath(); g.arc(d * s * 0.5, -s * 0.4, s * 0.25, 0, TAU); g.fill(); g.fillStyle = '#1b1c10'; g.beginPath(); g.ellipse(d * s * 0.5 + look * s * 0.09, -s * 0.39, s * 0.14, s * 0.11, 0, 0, TAU); g.fill(); }
    }
    if (low) { g.strokeStyle = 'rgba(220,245,245,0.55)'; g.lineWidth = Math.max(0.8, s * 0.07); for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * s * 0.5, -s * 0.06, s * 0.5, s * 0.14, 0, 0, TAU); g.stroke(); } }
    g.restore();
  }
  // one leaf, cut from the shape of its pad: veins run from a point near its middle, where the stalk is, and a slit runs out from there
  function leaf(g, shape, r, x, y, size) {
    const h = r.float(84, 138), s = r.float(34, 50), l = r.float(30, 39), a0 = r() * TAU, qx = x + Math.cos(a0) * size * 0.06, qy = y + Math.sin(a0) * size * 0.06;
    const reach = a => { let best = size * 2; for (let i = 0; i < shape.length; i++) { const [ax, ay] = shape[i], [bx, by] = shape[(i + 1) % shape.length], dx = Math.cos(a), dy = Math.sin(a), ex = bx - ax, ey = by - ay, d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const t = ((ax - qx) * ey - (ay - qy) * ex) / d, u = ((ax - qx) * dy - (ay - qy) * dx) / d; if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t); } return best; };
    const c = g.createRadialGradient(qx, qy, 0, qx, qy, size * 0.75); c.addColorStop(0, `hsl(${h - 8} ${s + 6}% ${l + 11}%)`); c.addColorStop(0.5, `hsl(${h} ${s}% ${l + 2}%)`); c.addColorStop(1, `hsl(${h + 8} ${s}% ${l - 5}%)`);
    G.rounded(g, shape, size * 0.2); g.fillStyle = c; g.fill();
    g.save(); g.clip(); g.lineCap = 'round'; const n = 9 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) / n * TAU, d = reach(a) * 0.92, b = r.float(-0.12, 0.12); g.strokeStyle = `hsl(${h - 14} ${s + 8}% ${l + 20}% / 0.5)`; g.lineWidth = Math.max(0.7, size * 0.018); g.beginPath(); g.moveTo(qx, qy); g.quadraticCurveTo(qx + Math.cos(a + b) * d * 0.5, qy + Math.sin(a + b) * d * 0.5, qx + Math.cos(a) * d, qy + Math.sin(a) * d); g.stroke(); }
    const w = g.createLinearGradient(x - size * 0.5, y - size * 0.5, x + size * 0.4, y + size * 0.5); w.addColorStop(0, 'rgba(255,255,225,0.2)'); w.addColorStop(0.45, 'rgba(255,255,225,0)'); w.addColorStop(1, 'rgba(0,20,10,0.16)'); g.fillStyle = w; g.fillRect(x - size, y - size, size * 2, size * 2);
    if (r.chance(0.25)) for (let i = 0, m = r.int(1, 3); i < m; i++) { const a = r() * TAU, d = r.float(0.1, 0.3) * size, q = r.float(0.02, 0.045) * size; g.fillStyle = 'rgba(225,245,240,0.5)'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, q, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + Math.cos(a) * d - q * 0.3, y + Math.sin(a) * d - q * 0.3, q * 0.3, 0, TAU); g.fill(); }
    g.restore();
    G.rounded(g, shape, size * 0.2); g.strokeStyle = `hsl(${h - 20} ${s + 5}% ${l + 17}% / 0.65)`; g.lineWidth = Math.max(0.8, size * 0.022); g.stroke();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(qx, qy); for (const d of [-0.085, 0.085]) g.lineTo(qx + Math.cos(a0 + d) * size * 2, qy + Math.sin(a0 + d) * size * 2); g.closePath(); g.fill(); g.globalCompositeOperation = 'source-over';
  }
  // the same shape, d smaller all round
  function shrink(poly, at, d) {
    let p = poly; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.03) continue; let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if ((at[0] - a[0]) * nx + (at[1] - a[1]) * ny > 0) { nx = -nx; ny = -ny; } p = P.clip(p, a[0] - nx * d, a[1] - ny * d, nx, ny); }
    return p.filter((q, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(q[0] - b[0], q[1] - b[1]) > 0.05; });
  }
  function dragonfly(g, x, y, s, t, a) {
    g.save(); g.translate(x, y); g.rotate(a); g.lineCap = 'round'; const f = Math.sin(t * 46) * 0.3;
    g.fillStyle = 'rgba(214,240,255,0.55)'; g.strokeStyle = 'rgba(70,110,130,0.6)'; g.lineWidth = 0.7; for (const d of [-1, 1]) for (const k of [0, 1]) { g.save(); g.rotate(d * (1.35 + 0.28 * k + f * (k ? -1 : 1) * 0.5)); g.beginPath(); g.ellipse(s * 0.62, 0, s * 0.62, s * 0.13, 0, 0, TAU); g.fill(); g.stroke(); g.restore(); }
    g.strokeStyle = '#1f7fa8'; g.lineWidth = s * 0.13; g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 1.25, 0); g.stroke(); g.strokeStyle = '#0f4f6e'; g.setLineDash([s * 0.05, s * 0.2]); g.stroke(); g.setLineDash([]); g.fillStyle = '#1b6d92'; g.beginPath(); g.ellipse(s * 0.05, 0, s * 0.26, s * 0.17, 0, 0, TAU); g.fill(); g.fillStyle = '#7a2f24'; for (const d of [-1, 1]) { g.beginPath(); g.arc(s * 0.32, d * s * 0.09, s * 0.1, 0, TAU); g.fill(); }
    g.restore();
  }

  // ------------------------------------------------------------------ a game
  function open(host) {
    const S = host.sound, DARK = 0, MARK = 1, OPEN = 2, SCARED = 3;
    let p = null, st = null, scared = 0, hints = 0, over = false, begun = false, mode = 'open', over_ = -1, sel = -1, hint = null, moves = [], w = 1, h = 1, k = 1, turned = false, ox = 0, oy = 0, bed = null, art = [], shape = [], wet = [], cell = [], at = [], t = 0, dirty = true, slow = 0, fly = { x: 0, y: 0, a: 0, to: null }, won = 0, rings = [];
    const X = (x, y) => ox + (turned ? y : x) * k, Y = (x, y) => oy + (turned ? x : y) * k, sheet = (sw, sh) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * host.dpr)); c.height = Math.max(1, Math.round(sh * host.dpr)); const g = c.getContext('2d'); g.scale(host.dpr, host.dpr); return [c, g]; };

    function lay() {                                                       // everything that depends on the size of the stage
      w = host.w; h = host.h; if (!p) return; const top = 46, m = 16, fitTo = (a, b) => Math.min((w - 2 * m) / a, (h - top - m) / b), a = fitTo(p.W + 0.7, p.H + 0.7), b = fitTo(p.H + 0.7, p.W + 0.7); turned = b > a * 1.05; k = Math.max(a, turned ? b : 0); const PW = (turned ? p.H : p.W) * k, PH = (turned ? p.W : p.H) * k; ox = (w - PW) / 2; oy = top + (h - top - m - PH) / 2;
      const put = q => q.map(c => [X(c[0], c[1]), Y(c[0], c[1])]); cell = p.poly.map(put); at = p.at.map(c => [X(c[0], c[1]), Y(c[0], c[1])]); shape = p.poly.map((q, i) => put(shrink(q, p.at[i], 0.045))); wet = p.poly.map((q, i) => put(shrink(q, p.at[i], 0.02)));
      art = shape.map((q, i) => { const x0 = Math.min(...q.map(c => c[0])) - 6, y0 = Math.min(...q.map(c => c[1])) - 6, sw = Math.max(...q.map(c => c[0])) - x0 + 10, sh = Math.max(...q.map(c => c[1])) - y0 + 12, [c, g] = sheet(sw, sh); g.translate(-x0, -y0); leaf(g, q, C.rng(`leaf:${p.seed}:${i}`), at[i][0], at[i][1], k); g.globalCompositeOperation = 'destination-over'; g.translate(k * 0.03, k * 0.06); G.rounded(g, q, k * 0.2); g.fillStyle = 'rgba(2,24,30,0.42)'; g.fill(); return { c, x: x0, y: y0, w: sw, h: sh }; });
      bed = water(); dirty = true; if (!fly.to) perch(true);
    }
    // the ground around, the bank and the water
    function water() {
      const [c, g] = sheet(w, h), r = C.rng('bank:' + p.seed), night = C.theme() === 'dark', rim = p.rim.map(q => { const dx = q[0] - p.W / 2, dy = q[1] - p.H / 2, d = Math.hypot(dx, dy), f = (d + 0.16) / d; return [X(p.W / 2 + dx * f, p.H / 2 + dy * f), Y(p.W / 2 + dx * f, p.H / 2 + dy * f)]; });
      const line = (d, wob) => { g.beginPath(); rim.forEach((q, i) => { const cx = w / 2, cy = oy + (turned ? p.W : p.H) * k / 2, l = Math.hypot(q[0] - cx, q[1] - cy), f = (l + d + (wob ? Math.sin(i * 1.7) * wob : 0)) / l; g[i ? 'lineTo' : 'moveTo'](cx + (q[0] - cx) * f, cy + (q[1] - cy) * f); }); g.closePath(); };
      g.fillStyle = night ? '#1c2a1a' : '#7f9450'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < w * h / 900; i++) { const x = r() * w, y = r() * h, l = r.float(4, 11), d = r.float(-3, 3); g.strokeStyle = night ? `hsl(${r.float(95, 125)} 26% ${r.float(12, 24)}%)` : `hsl(${r.float(70, 100)} 34% ${r.float(32, 52)}%)`; g.lineWidth = r.float(0.8, 1.8); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + d * 0.3, y - l * 0.6, x + d, y - l); g.stroke(); }
      line(7, 1.5); g.fillStyle = night ? '#241b10' : '#6b5431'; g.fill(); line(2, 1); g.fillStyle = night ? '#3b2f1c' : '#a08452'; g.fill();
      line(0); g.save(); g.clip(); const b = g.createLinearGradient(0, oy, 0, h); b.addColorStop(0, night ? '#12444c' : '#23707a'); b.addColorStop(1, night ? '#0a2830' : '#174f5b'); g.fillStyle = b; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, l = r.float(20, 80); g.strokeStyle = `rgba(190,235,235,${r.float(0.03, 0.09)})`; g.lineWidth = r.float(1, 4); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + r.float(-14, 14), x + l, y + r.float(-6, 6)); g.stroke(); }
      line(0); g.strokeStyle = 'rgba(0,20,24,0.5)'; g.lineWidth = 10; g.stroke(); g.restore();
      rim.forEach((q, i) => { if (r.chance(0.34)) { const s = r.float(5, 12), l = r.float(46, 66); g.fillStyle = night ? `hsl(40 6% ${l * 0.5}%)` : `hsl(38 9% ${l}%)`; g.beginPath(); g.ellipse(q[0], q[1], s, s * 0.72, r.float(-0.5, 0.5), 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(q[0] - s * 0.25, q[1] - s * 0.25, s * 0.45, s * 0.26, 0, 0, TAU); g.fill(); } });
      for (let i = 0; i < 7; i++) { const q = rim[r.int(0, rim.length - 1)], out = q[1] < h / 2 ? -1 : 1; for (let j = 0; j < 4; j++) { const x = q[0] + r.float(-9, 9), y = q[1] + out * r.float(2, 6), l = r.float(20, 40); g.strokeStyle = night ? '#3c5a30' : '#55762f'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.float(-3, 3), y - l * 0.6, x + r.float(-7, 7), y - l); g.stroke(); if (j < 2) { g.fillStyle = night ? '#4a3018' : '#75471f'; g.beginPath(); g.roundRect(x - 2.5, y - l - 5, 5, 12, 2.5); g.fill(); } } }
      return c;
    }
    const perch = now => { fly.to = [X(p.W * 0.96, p.H * 0.06), Y(p.W * 0.96, p.H * 0.06)]; if (now) { fly.x = fly.to[0]; fly.y = fly.to[1]; fly.a = -0.6; } };

    // ---------------------------------------------------------------- playing
    const left = () => p.frogs - scared - st.reduce((a, s) => a + (s === MARK ? 1 : 0), 0), near = i => p.nb[i].reduce((a, j) => a + (st[j] === MARK || st[j] === SCARED ? 1 : 0), 0);
    function begin() { if (!begun) { begun = true; host.begun(); } }
    function lift(i, quiet) {                                              // open pad i, and all round it if no frog is near
      const know = new Uint8Array(p.n); for (let j = 0; j < p.n; j++) if (st[j] === OPEN || st[j] === SCARED) know[j] = 1; const l = P.flood(p, i, know), d = new Map([[i, 0]]); for (const a of l) for (const b of p.nb[a]) if (!d.has(b)) d.set(b, d.get(a) + 1);
      for (const j of l) { if (st[j] === OPEN) continue; st[j] = OPEN; if (!quiet) moves.push({ i: j, t: -0.045 * d.get(j) }); } if (!quiet) for (let q = 0; q < Math.min(5, l.length); q++) setTimeout(() => S.plop(0.5), q * 60);
    }
    function press(i) {
      if (over || i < 0) return; hint = null; if (st[i] === MARK || st[i] === SCARED) return;
      if (st[i] === OPEN) {                                                // all its frogs are marked: the rest round it can go
        const rest = p.nb[i].filter(j => st[j] === DARK); if (!rest.length || near(i) !== p.num[i]) { over_ = i; return; } begin(); let hit = 0; for (const j of rest) if (st[j] === DARK) { if (p.frog[j]) { startle(j); hit++; } else lift(j); } after(hit); return;
      }
      begin(); if (p.frog[i]) { startle(i); after(1); } else { lift(i); after(0); }
    }
    function startle(i) { st[i] = SCARED; scared++; moves.push({ i, t: 0 }); rings.push({ x: at[i][0], y: at[i][1], t: 0, big: 1 }); S.splash(0.7); setTimeout(() => S.croak(), 120); }
    function mark(i) { if (over || i < 0) return; hint = null; if (st[i] === OPEN) { press(i); return; } if (st[i] === SCARED) return; begin(); st[i] = st[i] === MARK ? DARK : MARK; moves.push({ i, t: 0, frog: st[i] === MARK }); S.tap(); after(0); }
    function after(hit) {
      dirty = true; tell(); if (hit) host.say(hit > 1 ? `Splash! ${words(hit).replace(/^./, c => c.toUpperCase())} frogs were asleep there.` : 'Splash! There was a frog under that one. <span class="muted">It counts as found.</span>'); else host.say('');
      for (let i = 0; i < p.n; i++) if (!p.frog[i] && st[i] !== OPEN) { host.keep(); return; }
      over = true; won = 0.001; for (let i = 0; i < p.n; i++) if (p.frog[i] && st[i] === DARK) { st[i] = MARK; moves.push({ i, t: -0.3 - Math.random() * 0.7, frog: true }); } tell(); S.chime(); perch(); host.say('');
      const n = p.frogs, time = host.book.game.time, clean = !scared && !hints; host.over({ title: scared ? 'The pond is clear' : 'Nobody woke up', text: scared ? `${scared === 1 ? 'One frog was' : `${words(scared).replace(/^./, c => c.toUpperCase())} frogs were`} startled, ${n - scared} slept on.` : `All ${n} frogs slept through it${hints ? `, with ${words(hints)} hint${hints > 1 ? 's' : ''}` : ` in ${G.clock(time)}`}.`, solved: true, clean });
    }
    // the next thing that can be known, and why
    function help() {
      if (over) return; const know = new Uint8Array(p.n); for (let i = 0; i < p.n; i++) know[i] = st[i] === OPEN ? 1 : st[i] === SCARED ? 2 : 0; let d, g = 0;
      while (g++ < 300 && (d = P.deduce(p, know))) {
        const wrong = d.safe.filter(i => st[i] === MARK), safe = d.safe.filter(i => st[i] === DARK), frogs = d.frogs.filter(i => st[i] === DARK);
        if (wrong.length || safe.length || frogs.length) {
          hints++; begin(); const show = wrong.length ? wrong : safe.length ? safe : frogs, is = wrong.length || safe.length ? 'safe' : 'frog', num = d.from.map(i => p.num[i]), many = show.length > 1; let why;
          if (d.rule === 0) why = is === 'safe' ? 'Every frog has been found, so all the other pads are safe.' : 'There are just as many frogs left as pads.';
          else if (d.rule === 1) { const need = num[0] - p.nb[d.from[0]].filter(j => know[j] === 2).length; why = is === 'safe' ? (num[0] ? `This ${num[0]} already has ${num[0] === 1 ? 'its frog' : 'all its frogs'}, so ${many ? 'the other pads that touch it are' : 'the other pad that touches it is'} safe.` : 'No frogs near a pad without a number.') : `This ${num[0]} still needs ${words(need)}, and only ${need === 1 ? 'one pad is' : `${words(need)} pads are`} left. So there’s a frog under ${many ? 'each of them' : 'it'}.`; }
          else if (d.rule === 2) why = `Look at the ${num[0]} and the ${num[1]} together. ${is === 'safe' ? `The pads they share must hold all the frogs the ${num[0]} still needs, so ${many ? 'its other ones are' : 'its other one is'} safe.` : `The pads they share can’t hold enough for the ${num[0]}, so there’s a frog under ${many ? 'each of its other ones' : 'its other one'}.`}`;
          else why = `However you place the frogs around these ${words(d.from.length)} numbers, ${many ? 'the pads that light up' : 'the one that lights up'} ${is === 'safe' ? `never ${many ? 'have' : 'has'} one` : `always ${many ? 'have' : 'has'} one`}.`;
          if (wrong.length) why = `You marked ${wrong.length > 1 ? 'some pads' : 'a pad'} that can’t have a frog. ${why}`;
          hint = { show, is, from: d.from }; host.say(why); let c = [0, 0]; for (const i of show) { c[0] += at[i][0] / show.length; c[1] += at[i][1] / show.length; } let b = show[0]; for (const i of show) if (Math.hypot(at[i][0] - c[0], at[i][1] - c[1]) < Math.hypot(at[b][0] - c[0], at[b][1] - c[1])) b = i; fly.to = [at[b][0], at[b][1] - k * 0.12]; dirty = true; tell(); S.tick(); return;
        }
        for (const i of d.frogs) know[i] = 2; for (const i of d.safe) if (st[i] === OPEN) know[i] = 1; if (d.safe.some(i => st[i] !== OPEN)) break;
      }
    }
    function tell() {
      const n = left(); host.count(over ? `${p.frogs} frogs` : n < 0 ? `${words(-n)} mark${n < -1 ? 's' : ''} too many` : `${n} frog${n === 1 ? '' : 's'} to find`);
      host.actions([{ id: 'open', label: 'Lift', on: mode === 'open', title: 'A press lifts a pad', press() { mode = 'open'; tell(); } }, { id: 'mark', label: 'Mark', on: mode === 'mark', title: 'A press puts a frog on a pad (or press with the right button, or hold)', press() { mode = 'mark'; tell(); } }, { id: 'hint', label: 'Hint', off: over, title: 'The dragonfly shows what can be known next (H)', press: help }]);
    }
    const hit = (x, y) => { let b = -1, bd = k * 0.9; for (let i = 0; i < p.n; i++) { const d = Math.hypot(x - at[i][0], y - at[i][1]); if (d > k * 1.6) continue; let c = false; const q = cell[i]; for (let a = 0, z = q.length - 1; a < q.length; z = a++) if ((q[a][1] > y) !== (q[z][1] > y) && x < (q[z][0] - q[a][0]) * (y - q[a][1]) / (q[z][1] - q[a][1]) + q[a][0]) c = !c; if (c) return i; if (d < bd * 0.6) { bd = d; b = i; } } return b; };

    // ---------------------------------------------------------------- the picture
    function frame(g, dt) {
      if (!p) return; t += dt; slow += dt; const busy = moves.length || rings.length || won && won < 6 || Math.hypot(fly.to[0] - fly.x, fly.to[1] - fly.y) > 1; if (won) won += dt; if (!busy && !dirty && (host.reduced || slow < 0.05)) return; slow = 0; dirty = false;
      g.clearRect(0, 0, w, h); g.drawImage(bed, 0, 0, w, h); const now = new Map(); for (const m of moves) { m.t += dt; now.set(m.i, m); } moves = moves.filter(m => m.t < 0.45);
      const look = over_ >= 0 && st[over_] === OPEN && p.num[over_] ? over_ : sel >= 0 && st[sel] === OPEN && p.num[sel] ? sel : -1, lit = new Set(look >= 0 ? p.nb[look].filter(j => st[j] === DARK || st[j] === MARK) : []);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < p.n; i++) if (st[i] === OPEN || st[i] === SCARED) {
        G.rounded(g, wet[i], k * 0.16); g.fillStyle = st[i] === SCARED ? 'rgba(120,20,10,0.28)' : i === look ? 'rgba(205,240,236,0.24)' : 'rgba(205,240,236,0.1)'; g.fill();
        const m = now.get(i); if (m && m.t < 0) continue;
        if (st[i] === SCARED) frog(g, at[i][0], at[i][1] + k * 0.16, k * 0.27, Math.sin(t * 0.7 + i), Math.sin(t * 0.9 + i * 3) > 0.985 ? 1 : 0, true);
        else if (p.num[i]) { const full = near(i) === p.num[i], much = near(i) > p.num[i]; g.globalAlpha = (over ? 0.35 : full ? 0.45 : 1) * (m ? C.clamp(m.t / 0.3, 0, 1) : 1); g.font = `800 ${Math.round(k * 0.5)}px Recursive, system-ui, sans-serif`; g.fillStyle = 'rgba(0,25,30,0.55)'; g.fillText(p.num[i], at[i][0] + 1, at[i][1] + 2); g.fillStyle = much ? '#ff6d5a' : INK[p.num[i]]; g.fillText(p.num[i], at[i][0], at[i][1] + 1); g.globalAlpha = 1; }
      }
      for (const r of rings) { r.t += dt; const q = r.t / 1.1; if (q < 1) for (let j = 0; j < 2; j++) { g.strokeStyle = `rgba(225,248,246,${0.6 * (1 - q)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(r.x, r.y, k * (0.15 + 0.7 * q - 0.2 * j * q), k * (0.12 + 0.55 * q - 0.16 * j * q), 0, 0, TAU); g.stroke(); } } rings = rings.filter(r => r.t < 1.1);
      for (let i = 0; i < p.n; i++) {
        const m = now.get(i), a = art[i], shut = st[i] === DARK || st[i] === MARK; if (!shut && !(m && m.t < 0.4)) continue;
        let s = 1, al = 1, dx = 0, dy = 0; if (!shut) { const q = C.clamp(m.t / 0.35, 0, 1); s = 1 - 0.3 * q; al = 1 - q; dy = k * 0.1 * q; } else if (!host.reduced) { dx = Math.sin(t * 0.8 + i * 1.7) * k * 0.012; dy = Math.cos(t * 0.65 + i * 2.3) * k * 0.012; }
        g.globalAlpha = al; if (s === 1) g.drawImage(a.c, a.x + dx, a.y + dy, a.w, a.h); else g.drawImage(a.c, at[i][0] + (a.x - at[i][0]) * s, at[i][1] + (a.y - at[i][1]) * s + dy, a.w * s, a.h * s); g.globalAlpha = 1; if (!shut) continue;
        const h1 = hint && hint.show.includes(i); if (lit.has(i) || i === over_ || h1) { G.rounded(g, shape[i], k * 0.2); if (h1) { g.fillStyle = hint.is === 'safe' ? `rgba(200,245,255,${0.28 + 0.12 * Math.sin(t * 4)})` : `rgba(255,196,120,${0.3 + 0.12 * Math.sin(t * 4)})`; g.fill(); } else { g.fillStyle = i === over_ ? 'rgba(255,255,225,0.16)' : 'rgba(255,255,225,0.12)'; g.fill(); } g.strokeStyle = h1 ? (hint.is === 'safe' ? '#d9f7ff' : '#ffce8a') : 'rgba(255,255,225,0.75)'; g.lineWidth = h1 ? 2.5 : 1.5; g.stroke(); }
        if (st[i] === MARK) { const q = m && m.frog ? C.clamp(m.t / 0.22, 0, 1) : 1; if (m && m.t < 0) continue; const hop = over && won && !host.reduced ? Math.max(0, Math.sin(won * 5 + i * 1.3)) * k * 0.2 * Math.max(0, 1 - won / 6) : 0, pop = q < 1 ? 1.25 * q * (2 - q) * 0.8 : 1; if (hop > 1) { g.fillStyle = 'rgba(0,30,10,0.25)'; g.beginPath(); g.ellipse(at[i][0], at[i][1] + k * 0.24, k * 0.2, k * 0.07, 0, 0, TAU); g.fill(); } frog(g, at[i][0] + dx, at[i][1] + dy - hop, k * 0.27 * pop, Math.sin(t * 0.5 + i * 2), Math.sin(t * 0.8 + i * 5) > 0.98 ? 1 : 0); }
      }
      if (hint) for (const i of hint.from) if (st[i] === OPEN) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(at[i][0], at[i][1], k * 0.33, 0, TAU); g.stroke(); }
      if (sel >= 0) { G.rounded(g, cell[sel], k * 0.2); g.setLineDash([6, 5]); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke(); g.setLineDash([]); }
      if (over) { const r = C.rng('lily:' + p.seed); for (let i = 0; i < p.n; i++) if (st[i] === OPEN && !p.num[i] || st[i] === OPEN && r.chance(0.16)) lily(g, at[i][0], at[i][1], k * r.float(0.2, 0.3) * C.clamp((won - r.float(0.2, 1.4)) * 1.6, 0, 1), r.float(0, TAU), r.chance(0.5)); }
      const night = C.theme() === 'dark'; if (night) for (let i = 0; i < 9; i++) { const f = Math.max(0, Math.sin(t * 0.9 + i * 2.1)) ** 3, x = w * (0.5 + 0.47 * Math.sin(t * 0.07 * (1 + i % 3) + i * 1.9)), y = h * (0.5 + 0.46 * Math.cos(t * 0.09 * (1 + i % 2) + i * 2.7)); if (f > 0.03) { const c = g.createRadialGradient(x, y, 0, x, y, 9); c.addColorStop(0, `rgba(232,255,150,${0.9 * f})`); c.addColorStop(0.25, `rgba(210,250,120,${0.35 * f})`); c.addColorStop(1, 'rgba(210,250,120,0)'); g.fillStyle = c; g.fillRect(x - 9, y - 9, 18, 18); } }
      const ex = fly.to[0] - fly.x, ey = fly.to[1] - fly.y, d = Math.hypot(ex, ey), q = host.reduced ? 1 : Math.min(1, dt * 5); fly.x += ex * q; fly.y += ey * q; if (d > 3) fly.a += Math.atan2(Math.sin(Math.atan2(ey, ex) - fly.a), Math.cos(Math.atan2(ey, ex) - fly.a)) * Math.min(1, dt * 9); const bob = host.reduced ? 0 : Math.sin(t * 2.2) * 2; dragonfly(g, fly.x, fly.y + bob, k * 0.3, host.reduced ? 0 : t, fly.a);
    }
    function lily(g, x, y, s, a, pink) { if (s < 0.5) return; g.save(); g.translate(x, y); g.rotate(a); for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) { g.save(); g.rotate((i + j * 0.5) / 9 * TAU); g.fillStyle = pink ? (j ? '#fbd3df' : '#f2a3bf') : (j ? '#ffffff' : '#e6ebdc'); g.beginPath(); g.ellipse(s * (0.62 - 0.22 * j), 0, s * (0.42 - 0.12 * j), s * 0.17, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = '#f5c542'; g.beginPath(); g.arc(0, 0, s * 0.2, 0, TAU); g.fill(); g.restore(); }

    const begin0 = () => { over = false; won = 0; hint = null; sel = -1; over_ = -1; moves = []; rings = []; lay(); perch(true); };
    return {
      start(level, seed) { p = P.make(seed, level); st = new Uint8Array(p.n); scared = hints = 0; begun = false; begin0(); lift(p.start); fly.x = at[p.start][0]; fly.y = at[p.start][1]; tell(); host.say('The first pads are up. <span class="muted">A number says how many of the pads that touch it hide a frog.</span>'); },
      save: () => ({ seed: p.seed, size: p.size, st: Array.from(st).join(''), scared, hints }),
      load(s) { p = P.make(s.seed, s.size); if (s.st.length !== p.n) return false; st = Uint8Array.from(s.st, Number); scared = s.scared || 0; hints = s.hints || 0; for (let i = 0; i < p.n; i++) if (st[i] === OPEN && p.frog[i] || st[i] === SCARED && !p.frog[i]) return false; begun = true; begin0(); tell(); host.say('This is how you left it.'); },
      resize: lay, theme: lay, frame,
      hover(q) { const i = q ? hit(q.x, q.y) : -1; if (i !== over_) { over_ = i; sel = -1; dirty = true; } host.canvas.style.cursor = i >= 0 && !over ? 'pointer' : 'default'; },
      down(q) { this.p0 = hit(q.x, q.y); over_ = this.p0; sel = -1; dirty = true; },
      up(q) { const i = hit(q.x, q.y); if (q.touch) over_ = i >= 0 && st[i] === OPEN ? i : -1; dirty = true; if (q.cancel || i < 0 || i !== this.p0) return; if (q.right || q.shift || mode === 'mark' && st[i] !== OPEN) mark(i); else press(i); dirty = true; },
      long(q) { const i = hit(q.x, q.y); if (i < 0 || st[i] === OPEN) return false; mark(i); over_ = -1; return true; },
      key(e) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; dirty = true;
        if (d) { if (sel < 0) { sel = p.start; return true; } let b = -1, bv = 0.35; for (const j of p.nb[sel]) { const x = at[j][0] - at[sel][0], y = at[j][1] - at[sel][1], v = (x * d[0] + y * d[1]) / Math.hypot(x, y); if (v > bv) { bv = v; b = j; } } if (b >= 0) sel = b; over_ = -1; return true; }
        if (e.key === 'h' || e.key === 'H') { help(); return true; } if (sel < 0) return false; if (e.key === ' ' || e.key === 'Enter') { if (mode === 'mark' && st[sel] !== OPEN) mark(sel); else press(sel); return true; } if (e.key === 'f' || e.key === 'F' || e.key === 'm' || e.key === 'M') { mark(sel); return true; }
        if (e.key === 'Escape') { sel = -1; return true; } return false;
      },
      get p() { return p; }, get st() { return st; }, get at() { return at; }, get over() { return over; }, get hint() { return hint; }, press, mark, help,
    };
  }

  // its picture in the box: a few pads, a frog, a number
  let small = null;
  function icon(g, w, h, t) {
    if (!small) small = P.make('box', 'small'); const k = w / 5.2, r0 = [1.6, 1.2], c = C.rng('icon'); g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 8); g.clip(); const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, '#2a7f88'); b.addColorStop(1, '#174f5b'); g.fillStyle = b; g.fillRect(0, 0, w, h); g.translate(-r0[0] * k, -r0[1] * k);
    const lift = [small.at.map((a, i) => [Math.hypot(a[0] - 4.2, a[1] - 2.7), i]).sort((a, b) => a[0] - b[0])].flat().slice(0, 4).map(q => q[1]);
    small.poly.forEach((q, i) => { const x = small.at[i][0] * k, y = small.at[i][1] * k, s = shrink(q, small.at[i], 0.05).map(a => [a[0] * k, a[1] * k]), r = C.rng('i' + i); if (lift.includes(i) && !small.frog[i]) { G.rounded(g, s, k * 0.16); g.fillStyle = 'rgba(215,244,240,0.16)'; g.fill(); if (small.num[i] || i === lift[0]) { g.font = `800 ${Math.round(k * 0.55)}px Recursive, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = small.num[i] || 2; g.fillStyle = INK[n]; g.fillText(n, x, y + 1); } } else { const cv = document.createElement('canvas'), d = 2; cv.width = Math.ceil(k * 2.4 * d); cv.height = cv.width; const q2 = cv.getContext('2d'); q2.scale(d, d); q2.translate(k * 1.2 - x, k * 1.2 - y); leaf(q2, s, r, x, y, k); g.fillStyle = 'rgba(2,24,30,0.35)'; g.save(); g.translate(k * 0.03, k * 0.06); G.rounded(g, s, k * 0.2); g.fill(); g.restore(); g.drawImage(cv, x - k * 1.2, y - k * 1.2, k * 2.4, k * 2.4); } });
    const f = small.at.map((a, i) => [Math.hypot(a[0] - 3.1, a[1] - 2.9), i]).sort((a, b) => a[0] - b[0]).find(q => !lift.includes(q[1]) || small.frog[q[1]])[1], hop = Math.max(0, Math.sin(t * 5)) * k * 0.2; frog(g, small.at[f][0] * k, small.at[f][1] * k - hop, k * 0.36, Math.sin(t * 2), 0); g.restore(); void c;
  }

  G.add({
    id: 'frogs', name: 'Frogs', line: 'Clear the lily pads without waking anyone.', icon, open, word: true, daily: true, dailyLevel: 'pond', label: 'A pond full of lily pads. Move with the arrow keys, lift a pad with Enter, mark a frog with F.',
    levels: [{ id: 'small', name: 'Puddle', about: '36 pads, 6 frogs' }, { id: 'pond', name: 'Pond', about: '66 pads, 13 frogs' }, { id: 'lake', name: 'Lake', about: '104 pads, 23 frogs' }],
    goal: '<p>Frogs are asleep under some of the pads. Lift all the others.</p>',
    rules: '<p>Lift a pad and a number shows how many of the pads that touch it, even at a corner, hide a frog. No number means none do, and the pads around it lift by themselves.</p><p>Mark a pad when you know there’s a frog: with the right mouse button, by holding your finger on it, or with <b>Mark</b>. Once a number has all its frogs, press it to lift the rest around it.</p><p>You never have to guess. Wake a frog and it stays where it is, looking hurt.</p><p class="muted small">Keys: arrows, <kbd>Enter</kbd> to lift, <kbd>F</kbd> to mark, <kbd>H</kbd> for a hint.</p>',
    notes: `<h2>How a pond is made</h2><p>Points are scattered over the water and pushed apart, and every spot of the pond goes to the nearest one. That gives pads of all shapes with three to nine neighbours. Where four of them nearly meet, I make them meet, so nobody has to squint to see whether two pads touch.</p><p>Then the frogs move in, at random, and the box plays the pond itself. It may look at one number, compare two that share pads, and on the lake try every way to put frogs around a group of numbers. If it gets stuck, one frog moves house and it starts again. It usually takes a hundred or two hundred goes until thinking alone clears everything, and those are the only ponds you get. The dragonfly uses the same three ways of thinking, always the simplest that works.</p>`,
  });
})();
