/* Rose window: the game. rose.js makes the puzzle, panes.js draws it. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, S = G.sound, A = window.Panes, R0 = window.Rose, TAU = Math.PI * 2, words = G.words, cap = s => s[0].toUpperCase() + s.slice(1);
  const N = 240;      // how fine the light on the floor is
  const COLOUR = { 1: 'yellow', 2: 'pink', 4: 'blue' }, MIXED = ['clear', 'yellow', 'pink', 'red', 'blue', 'green', 'violet', 'brown'];
  const PARTS = [['half rounds', 'kites', 'petals'], ['rounds', 'corners', 'petals'], ['tall lights', 'drops', 'petals']];
  const list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];

  function open(host) {
    let p = null, L = null, w = 0, h = 0, night = false, signs = !!host.book.signs;
    let turn = [], ang = [], inn = [], amt = [], active = -1, hints = 0, told = false, over = false, sun = 0, awake = 0, mark = null, timer = 0;      // turn: whole openings; ang: where it is just now
    let bed = null, pics = [], small = [], dark = null, pane = null, light = null, look = null, scene = null, dirty = true, held = null, T = 0, skip = 0;
    const now = () => turn.map((t, d) => inn[d] ? t : null), resting = () => !held && ang.every((a, d) => Math.abs(a - turn[d]) < 0.004) && amt.every((a, d) => Math.abs(a - (inn[d] ? 1 : 0)) < 0.004);

    // ------------------------------------------------------------------ beginning, saving
    function set(level, seed) {
      p = R0.make(seed, level); p.seed = seed; turn = p.from.slice(); ang = turn.slice(); inn = turn.map(() => false); amt = turn.map(() => 0); active = -1; hints = 0; told = false; over = false; sun = awake = 0; mark = null; held = null; clearTimeout(timer); if (w > 1) lay();
    }
    const start = (level, seed) => { set(level, seed); tell(); };
    const save = () => p && { level: p.level, seed: p.seed, turn: turn.map(t => R0.mod(t, p.s)), inn: inn.slice(), active, hints, told, over };
    function load(s) {
      if (!s || !R0.LEVELS[s.level] || typeof s.seed !== 'string') return false; set(s.level, s.seed); if (!Array.isArray(s.turn) || s.turn.length !== p.k || !s.turn.every(t => Number.isInteger(t)) || !Array.isArray(s.inn) || s.inn.length !== p.k) return false;
      turn = s.turn.slice(); ang = turn.slice(); inn = s.inn.map(Boolean); amt = inn.map(Number); active = s.active >= 0 && s.active < p.k ? s.active : -1; hints = s.hints | 0; told = !!s.told; over = !!s.over; if (over) sun = awake = 1; dirty = true; tell(); return true;
    }

    // ------------------------------------------------------------------ what the panel says
    function tell() {
      const n = inn.filter(Boolean).length; host.count(`${n} of ${p.k} discs in`);
      host.actions([{ id: 'hint', label: 'Hint', off: over, title: 'What is wrong, or what comes next (H)', press: help }, { id: 'out', label: 'Take all out', off: over || !n, title: 'Put every disc back on the shelf', press: clear }, { id: 'signs', label: 'Signs', on: signs, title: 'A dot for yellow, a triangle for pink, a wave for blue', press() { signs = host.book.signs = !signs; host.keep(); dirty = true; tell(); } }]);
      if (over) host.say(''); else if (!n) host.say(p.lost ? 'Nobody knows what this window looked like. <span class="muted">Only that each of its three rings had one colour. Press a disc on the shelf to begin.</span>' : 'Press a disc on the shelf to put it into the window.');
      else if (active < 0 || !inn[active]) host.say('Press a disc on the shelf to take hold of it.');
      else if (n === p.k) host.say(`All ${words(n)} are in. <span class="muted">${p.lost ? 'But not every ring is of one colour yet.' : 'But the light isn’t like the drawing yet.'} You hold disc ${active + 1}.</span>`);
      else host.say(`You hold disc ${active + 1}. <span class="muted">Drag the window round to turn it, or press the disc again to take it out.</span>`);
    }
    function chart() {
      const el = host.extra, won = host.book.windows || []; el.className = 'glazier';
      el.innerHTML = `<div class="mixing"><canvas aria-hidden="true"></canvas><p>Yellow and pink make red, yellow and blue make green, pink and blue make violet. All three make brown.</p></div>${won.length ? `<h3>${won.length > 1 ? `Your ${words(won.length)} windows` : 'Your first window'}</h3><canvas class="won" role="img" aria-label="${won.length} finished windows"></canvas>` : ''}`;
      const c = el.querySelector('canvas'), d = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'); c.width = 84 * d; c.height = 78 * d; g.scale(d, d); g.globalCompositeOperation = 'source-over'; g.fillStyle = A.css(A.mix(0)); G.rounded(g, [[0, 0], [84, 0], [84, 78], [0, 78]], 10); g.fill(); g.globalCompositeOperation = 'darken'; [[1, 30, 30], [2, 54, 30], [4, 42, 50]].forEach(([b, x, y]) => { g.fillStyle = A.css(A.mix(b)); g.beginPath(); g.arc(x, y, 21, 0, TAU); g.fill(); });
      const q = el.querySelector('.won'); if (!q) return; const W = q.getBoundingClientRect().width || 300, per = 6, r = W / per / 2, l = won.slice(-18), H = Math.ceil(l.length / per) * r * 2; q.style.height = H + 'px'; q.width = W * d; q.height = H * d; const x = q.getContext('2d'); x.scale(d, d); l.forEach((o, i) => { const k = unpack(o); if (k) A.rose(x, k, (i % per * 2 + 1) * r, (Math.floor(i / per) * 2 + 1) * r, r - 3, k.want, { dark: '#3b342d' }); });
    }
    const unpack = o => o && typeof o.w === 'string' && /^[0-7]+$/.test(o.w) && o.w.length === 3 * o.s ? { trace: o.t | 0, s: o.s, word: 'won', want: [0, 1, 2].map(l => [...o.w.slice(l * o.s, (l + 1) * o.s)].map(Number)) } : null;

    // ------------------------------------------------------------------ moves
    const begin = () => { host.begun(); mark = null; dirty = true; };
    function put(d, yes) { if (over || inn[d] === yes) return; begin(); inn[d] = yes; if (yes) { active = d; S.clink(0.8); } else { S.wood(0.4); if (active === d) { active = -1; for (let e = p.k - 1; e >= 0; e--) if (inn[e]) { active = e; break; } } } tell(); check(); }
    function press(d) { if (over || !(d >= 0 && d < p.k)) return; if (!inn[d]) put(d, true); else if (active !== d) { active = d; mark = null; S.tick(); dirty = true; tell(); } else put(d, false); }
    function step(d, by) { if (over || d < 0) return; begin(); turn[d] += by; S.tick(); if (!inn[d]) return; check(); }
    function clear() { if (over || !inn.some(Boolean)) return; begin(); inn = inn.map(() => false); active = -1; S.wood(0.6); tell(); }
    function check() { if (!over && inn.every(Boolean) && R0.done(p, turn)) win(); }
    function win() {
      over = true; mark = null; const b = host.book, mine = p, time = b.game.time; b.windows = (b.windows || []).concat({ s: p.s, t: p.trace, w: p.want.map(r => r.join('')).join(''), n: p.word.replace(/^day:/, '') }).slice(-60); host.keep(); S.chime(); tell(); chart();
      timer = setTimeout(() => { if (p === mine) host.over({ title: p.lost ? 'As it must have been' : 'As it was drawn', text: `${cap(words(p.k))} discs${hints ? `, with ${words(hints)} hint${hints > 1 ? 's' : ''}` : ` in ${G.clock(time)}`}. It hangs in the window of the room now.`, solved: true, clean: !hints, again: 'Another window' }); }, host.reduced ? 0 : 1900);
    }
    function help() {
      if (over) return; host.begun(); hints++; S.chalk(); const t = now(), parts = PARTS[p.trace], e = R0.clash(p, t); mark = null; dirty = true;
      if (e) { mark = { ring: e.ring, at: e.at }; if (e.other == null) { active = e.disc; host.say(`Disc ${e.disc + 1} can’t be right. <span class="muted">It brings ${COLOUR[e.colour]} to a place that has no ${COLOUR[e.colour]} in the drawing. I’ve drawn a ring around it.</span>`); } else host.say(`Discs ${e.other + 1} and ${e.disc + 1} don’t go together like this. <span class="muted">Both have ${COLOUR[e.colour]} in the same place, in the ring I’ve drawn, and there is no glass to spare.</span>`); return; }
      if (p.lost && !told) { told = true; host.say(`Count the glass. <span class="muted">There is enough for ${list(p.want.map((r, l) => `${MIXED[r[0]]} ${parts[l]}`))}, and nothing left over.</span>`); return; }
      const all = R0.finish(p, t);
      if (!all) {      // nothing looks wrong, but there is no way on: the fewest that have to move, the one in the hand first
        const on = t.map((x, d) => x == null ? -1 : d).filter(d => d >= 0).sort((a, b) => (b === active) - (a === active)); let out = null;
        for (let n = 1; n <= on.length && !out; n++) for (let m = 1; m < 1 << on.length; m++) { const o = on.filter((_, i) => m >> i & 1); if (o.length === n && R0.finish(p, t.map((x, d) => o.includes(d) ? null : x))) { out = o; break; } }
        out.sort((a, b) => a - b); active = out[0]; host.say(`Nothing looks wrong, but it can’t be finished like this. <span class="muted">${out.length > 1 ? `Discs ${list(out.map(d => d + 1))} have` : `Disc ${out[0] + 1} has`} to turn.</span>`); return;
      }
      const d = inn.findIndex(x => !x); if (d < 0) return; const near = R0.mod(all[d] - turn[d] + p.s / 2, p.s) - p.s / 2; turn[d] += near; inn[d] = true; active = d; S.clink(0.8); tell(); host.say(`Disc ${d + 1} goes like this.`); check();
    }

    // ------------------------------------------------------------------ hands
    const at = q => { const d = L.discs.findIndex(o => Math.hypot(q.x - o.x, q.y - o.y) < Math.max(o.r * 1.1, 20)); if (d >= 0) return { d, x: L.discs[d].x, y: L.discs[d].y, shelf: true }; return Math.hypot(q.x - L.win.x, q.y - L.win.y) < L.win.R * 1.12 ? { d: active >= 0 && inn[active] ? active : inn.lastIndexOf(true), x: L.win.x, y: L.win.y } : null; };
    const angle = (o, q) => Math.atan2(q.x - o.x, o.y - q.y) / TAU * p.s;
    function down(q) { if (over || held) return; const o = at(q); if (!o) return; held = { ...o, px: q.x, py: q.y, a: angle(o, q), base: turn[o.d], sum: 0, moved: false, notch: turn[o.d] }; }
    function move(q) {
      const o = held; if (!o || o.d < 0) return; if (!o.moved) { if (Math.hypot(q.x - o.px, q.y - o.py) < (q.touch ? 8 : 5)) return; o.moved = true; begin(); if (inn[o.d] && active !== o.d) { active = o.d; tell(); } o.a = angle(o, q); }
      const a = angle(o, q); let s = a - o.a; if (s > p.s / 2) s -= p.s; if (s < -p.s / 2) s += p.s; o.a = a; o.sum += s; const x = o.base + o.sum, n = Math.round(x), f = x - n; ang[o.d] = n + Math.sign(f) * Math.pow(Math.abs(f) * 2, 2.2) / 2; if (n !== o.notch) { o.notch = n; S.tick(); } turn[o.d] = n; dirty = true;
    }
    function up(q) { const o = held; held = null; if (!o) return; if (o.moved) { dirty = true; if (inn[o.d]) check(); return; } if (q.cancel) return; if (o.shelf) { if (q.right) step(o.d, -1); else press(o.d); } else if (o.d >= 0) { if (active !== o.d) { active = o.d; tell(); } step(o.d, q.right || q.shift ? -1 : 1); } }
    function hover(q) { const o = q && !over ? at(q) : null; host.canvas.style.cursor = !o ? '' : o.shelf ? 'pointer' : o.d >= 0 ? 'grab' : ''; }
    function key(e) {
      if (over) return false; const k = e.key; if (/^[1-9]$/.test(k) && +k <= p.k) { press(+k - 1); return true; } if (k === 'h' || k === 'H') { help(); return true; }
      if (k === 'ArrowRight' || k === 'ArrowLeft') { const d = active >= 0 ? active : inn.lastIndexOf(true); if (d < 0) press(0); else step(d, k === 'ArrowRight' ? 1 : -1); return true; }
      if (k === ' ' || k === 'Enter') { press(active >= 0 ? active : Math.max(0, inn.indexOf(false))); return true; } return false;
    }

    // ------------------------------------------------------------------ painting
    // Most of the table stands still. The window, the floor and every disc on the shelf are painted on their own, and
    // only when something about them changes: without a graphics card all of it at once takes too long.
    let base = null, back = null, backSig = '', front = null, was = [], baseSun = -1;
    function lay() {
      if (!p) return; L = A.layout(w, h, p.k); night = C.theme() === 'dark'; const d = host.dpr, R = L.win.R; bed = A.bed(p, L, night, d); pics = p.discs.map((_, i) => A.glass(p, i, R, d)); const r = L.discs[0].r; small = pics.map(c => { const [s, g] = A.sheet(r * 2, r * 2, d * 1.5); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, r * 2, r * 2); return s; });
      const bars = A.bars(p, R, d, night); { const [s, g] = A.sheet(N, N, 1); g.imageSmoothingQuality = 'high'; g.drawImage(bars, 0, 0, N, N); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); dark = s; }
      // in front of the glass: its streaks, at night a little blue, and the bars
      front = A.sheet(R * 2, R * 2, d); { const g = front[1]; g.drawImage(A.streaks(R, d), 0, 0, 2 * R, 2 * R); if (night) { g.fillStyle = 'rgba(24,34,92,.17)'; g.beginPath(); g.arc(R, R, R, 0, TAU); g.fill(); } g.drawImage(bars, 0, 0, 2 * R, 2 * R); }
      pane = A.sheet(R * 2, R * 2, d); back = A.sheet(R * 2, R * 2, d); light = A.sheet(N, N, 1); scene = A.sheet(w, h, d); base = A.sheet(w, h, d); baseSun = -1; backSig = ''; dirty = true;
    }
    const moving = d => held && held.moved && held.d === d || ang[d] !== turn[d] || amt[d] !== (inn[d] ? 1 : 0);
    function glassOf(g, d) { const R = L.win.R; if (amt[d] < 0.01) return; g.save(); g.translate(R, R); g.globalCompositeOperation = 'darken'; g.globalAlpha = amt[d]; g.rotate(ang[d] * TAU / p.s); g.drawImage(pics[d], -R, -R, 2 * R, 2 * R); g.restore(); }
    function paintWindow() {
      const [c, g] = pane, R = L.win.R, still = resting(), calm = p.discs.map((_, d) => d).filter(d => !moving(d)), sig = calm.map(d => `${d}:${inn[d] ? turn[d] : '-'}`).join();
      if (sig !== backSig) { backSig = sig; const b = back[1]; b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, 2 * R, 2 * R); b.fillStyle = A.css(A.mix(0)); b.beginPath(); b.arc(R, R, R * 0.995, 0, TAU); b.fill(); for (const d of calm) glassOf(b, d); }
      g.globalCompositeOperation = 'copy'; g.drawImage(back[0], 0, 0, 2 * R, 2 * R); g.globalCompositeOperation = 'source-over'; for (let d = 0; d < p.k; d++) if (!calm.includes(d)) glassOf(g, d);
      g.save(); g.translate(R, R); g.scale(R, R); const tr = A.tracery(p);
      // two pieces of one colour behind each other: a shimmer of fine lines, as two panes have
      if (still) R0.twice(p, now()).forEach((row, l) => row.forEach((v, i) => { if (!v) return; const [x, y] = tr[l].at(i), q = tr[l].size * 2.2; g.save(); g.clip(tr[l].each[i]); g.strokeStyle = 'rgba(70,10,40,.42)'; g.lineWidth = 0.011; g.beginPath(); for (let k = -q; k <= q; k += 0.032) { g.moveTo(x - q, y + k - q * 0.5); g.lineTo(x + q, y + k + q * 0.5); } g.stroke(); g.restore(); }));
      if (still && signs) R0.seen(p, now()).forEach((row, l) => row.forEach((v, i) => { const [x, y] = tr[l].at(i); A.sign(g, x, y, v, tr[l].size); }));
      g.restore();
      // the same light, small, for the floor and the dust
      const [, q] = light; q.imageSmoothingQuality = still ? 'high' : 'low'; q.globalCompositeOperation = 'copy'; q.drawImage(c, 0, 0, N, N); q.globalCompositeOperation = 'source-over'; q.drawImage(dark, 0, 0, N, N); if (still) { try { look = q.getImageData(0, 0, N, N).data; } catch (e) { look = null; } }
      g.drawImage(front[0], 0, 0, 2 * R, 2 * R);
    }
    const onFloor = (g, lift = 0) => { const q = L.light; g.transform(q.rx / N * 2, 0, -q.skew / N * 2, -q.ry / N * 2, q.x, q.y - lift); g.drawImage(light[0], -N / 2, -N / 2); };
    // the wall and the floor with the beam of light between them, which grows when the window is done
    function paintBase() {
      const g = base[1], { x, y, R } = L.win, q = L.light, m = g.createLinearGradient(x, y, q.x, q.y), a = ((night ? 0.08 : 0.12) + 0.1 * sun) * (L.phone ? 0.6 : 1), c = night ? '190,208,255' : '255,244,208'; baseSun = sun; was = []; g.globalCompositeOperation = 'source-over'; g.drawImage(bed, 0, 0, w, h);
      m.addColorStop(0, `rgba(${c},${a})`); m.addColorStop(1, `rgba(${c},${a * 0.3})`); g.globalCompositeOperation = 'screen'; g.fillStyle = m; g.beginPath(); g.moveTo(x - R * 0.97, y + R * 0.2); g.arc(x, y, R * 0.99, Math.PI - 0.2, 0.2, true); g.lineTo(q.x + q.rx, q.y); g.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, Math.PI); g.closePath(); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    const ring = (g, cx, cy, r) => { const o = A.tracery(p)[mark.ring], [u, v] = o.at(mark.at), k = Math.max(9, (o.size + 0.05) * r * 1.15); for (const [s, lw] of [['rgba(255,255,255,.95)', 5], ['#c4301c', 2.6]]) { g.strokeStyle = s; g.lineWidth = lw; g.beginPath(); g.ellipse(cx + u * r, cy + v * r, k, k * 0.94, 0.4, 0.2, TAU + 0.5); g.stroke(); } };
    function paint() {
      const [, g] = scene, { x, y, R } = L.win, d1 = host.dpr; if (baseSun !== sun) { paintBase(); g.drawImage(base[0], 0, 0, w, h); }
      const area = (k, sig, x0, y0, aw, ah, draw) => { const s = sig.join(); if (was[k] === s) return; was[k] = s; const a = Math.max(0, Math.floor(x0 * d1)), b = Math.max(0, Math.floor(y0 * d1)), cw = Math.min(scene[0].width, Math.ceil((x0 + aw) * d1)) - a, ch = Math.min(scene[0].height, Math.ceil((y0 + ah) * d1)) - b; g.save(); g.beginPath(); g.rect(a / d1, b / d1, cw / d1, ch / d1); g.clip(); g.drawImage(base[0], a, b, cw, ch, a / d1, b / d1, cw / d1, ch / d1); draw(); g.restore(); };
      const turned = ang.map((a, d) => `${a.toFixed(3)}/${amt[d].toFixed(2)}`), spot = mark ? `${mark.ring}:${mark.at}` : '', all = [...turned, signs, resting()];
      if (was[0] !== [...all, spot].join()) paintWindow();
      area(0, [...all, spot], x - R * 1.34, y - R * 1.34, R * 2.68, R * 2.68, () => {
        g.drawImage(pane[0], x - R, y - R, 2 * R, 2 * R); g.strokeStyle = night ? '#11141c' : '#332a20'; g.lineWidth = R * 0.05; g.beginPath(); g.arc(x, y, R * 1.018, 0, TAU); g.stroke();
        if (sun) { const b = g.createRadialGradient(x, y, R * 0.3, x, y, R * 1.34); b.addColorStop(0, `rgba(255,236,190,${0.2 * sun})`); b.addColorStop(1, 'rgba(255,236,190,0)'); g.globalCompositeOperation = 'screen'; g.fillStyle = b; g.fillRect(x - R * 1.35, y - R * 1.35, R * 2.7, R * 2.7); g.globalCompositeOperation = 'source-over'; } if (mark) ring(g, x, y, R);
      });
      const q = L.light; area(1, all, q.x - q.rx - q.skew - 4, L.floor, 2 * (q.rx + q.skew) + 8, h - L.floor, () => { g.imageSmoothingQuality = resting() ? 'high' : 'low'; g.globalCompositeOperation = 'screen'; g.globalAlpha = (night ? 0.5 : 0.62) + 0.3 * sun; onFloor(g); });
      const u = L.plan; area(2, [signs, p.lost ? '' : spot], u.x - u.w / 2 - 2, u.y - u.h / 2 - 2, u.w + 4, u.h + 4, () => { if (p.lost) return; if (signs) A.tracery(p).forEach((t, l) => p.want[l].forEach((v, i) => { const [a, b] = t.at(i); A.sign(g, u.x + a * u.r, u.y + b * u.r, v, Math.max(3.4, t.size * u.r)); })); if (mark) ring(g, u.x, u.y, u.r); });
      L.discs.forEach((o, d) => area(3 + d, [ang[d].toFixed(3), inn[d], d === active && !over, signs], o.x - L.reach, o.y - o.r - 8, L.reach * 2, o.r * 2 + 16, () => A.disc(g, p, d, o.x, o.y, o.r, small[d], ang[d] * TAU / p.s, { lit: inn[d], active: d === active && !over, signs, night })));
    }
    // dust in the sun: every mote has the colour of the ray it is in, and none in the shadow of a bar
    const motes = Array.from({ length: 46 }, (_, i) => { const r = C.rng('mote' + i); return { u: r.float(-0.9, 0.9), v: r.float(-0.9, 0.9), t: r(), du: r.float(-0.012, 0.012), dv: r.float(-0.012, 0.012), dt: r.float(-0.018, 0.01), s: r.float(0.6, 1.5), f: r.float(0, 9) }; });
    function dust(g, dt) {
      const { x, y, R } = L.win, q = L.light; g.save(); g.globalCompositeOperation = night ? 'screen' : 'source-over';
      for (const o of motes) { o.u += (o.du + Math.sin(T * 0.3 + o.f) * 0.008) * dt; o.v += o.dv * dt; o.t += o.dt * dt; if (o.u * o.u + o.v * o.v > 0.92) { o.u *= -0.95; o.v *= -0.95; } if (o.t < 0) o.t += 1; if (o.t > 1) o.t -= 1; if (!look) continue;
        const k = (Math.floor((o.v + 1) * N / 2) * N + Math.floor((o.u + 1) * N / 2)) * 4, b = look[k] + look[k + 1] + look[k + 2]; if (!(b > 60)) continue; const t = 0.06 + o.t * 0.9, px = (x + o.u * R) * (1 - t) + (q.x + o.u * q.rx - o.v * q.skew) * t, py = (y + o.v * R) * (1 - t) + (q.y - o.v * q.ry) * t, e = (0.35 + 0.4 * Math.sin(T * 0.9 + o.f)) * Math.sin(Math.PI * o.t) + 0.25 * sun; if (e <= 0.03) continue; g.fillStyle = `rgba(${Math.min(255, look[k] + 60)},${Math.min(255, look[k + 1] + 60)},${Math.min(255, look[k + 2] + 60)},${Math.min(0.95, e)})`; g.beginPath(); g.arc(px, py, o.s * (L.phone ? 0.9 : 1.2), 0, TAU); g.fill(); }
      g.restore();
    }
    function frame(g, dt) {
      if (!p || !L) return; T += dt; let live = !!held; const k = host.reduced ? 1 : 1 - Math.exp(-dt * 16);
      for (let d = 0; d < p.k; d++) { if (!(held && held.moved && held.d === d)) { const e = turn[d] - ang[d]; if (Math.abs(e) > 0.004) { ang[d] += e * k; live = true; dirty = true; } else if (e) { ang[d] = turn[d]; dirty = true; } } const a = inn[d] ? 1 : 0, f = a - amt[d]; if (Math.abs(f) > 0.02) { amt[d] += f * (host.reduced ? 1 : Math.min(1, dt * 9)); live = dirty = true; } else if (f) { amt[d] = a; dirty = true; } }
      if (over && sun < 1) { sun = host.reduced ? 1 : Math.min(1, sun + dt / 1.6); dirty = live = true; } if (over && awake < 1) { awake = host.reduced ? 1 : Math.min(1, awake + dt * 1.3); live = true; } if (!over) awake = 0;
      if (host.reduced && !dirty) return; if (!live && !dirty && (skip ^= 1)) return;      // at rest only dust and a cat move: every second picture will do
      if (dirty) { dirty = false; paint(); if (!resting()) dirty = true; } g.drawImage(scene[0], 0, 0, w, h); const c = L.cat; A.cat(g, c.x, c.y, c.k, { night, awake: C.smoothstep(0, 1, awake), breath: host.reduced ? 0 : Math.sin(T * 1.5), tail: over && !host.reduced ? Math.sin(T * 2.2) : 0 });
      g.save(); g.clip(A.catShape(c.x, c.y, c.k, { awake: C.smoothstep(0, 1, awake) })); g.globalCompositeOperation = 'screen'; g.globalAlpha = (night ? 0.4 : 0.5) + 0.25 * sun; onFloor(g, 16 * c.k); g.restore(); if (!host.reduced) dust(g, dt);
    }
    chart();
    return {
      start, save, load, frame, down, move, up, hover, key, resize(a, b) { w = a; h = b; lay(); }, theme() { lay(); chart(); }, close() { clearTimeout(timer); host.canvas.style.cursor = ''; },
      // for the tests
      press, step, help, get p() { return p; }, get L() { return L; }, get turn() { return turn.slice(); }, get inn() { return inn.slice(); }, get active() { return active; }, get over() { return over; }, get mark() { return mark; }, get still() { return resting(); },
    };
  }

  // its picture in the case: a window that turns when one comes near
  const ICON = { trace: 0, s: 12, word: 'case', want: [[3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 4], [1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5], [6, 2, 6, 2, 6, 2, 6, 2, 6, 2, 6, 2]] };
  function icon(g, w, h, t) {
    const r = h * 0.36, x = w * 0.5, y = h * 0.42, n = Math.floor(t / 1.1), f = Math.min(1, (t / 1.1 - n) * 3), a = (n + f * f * (3 - 2 * f)) * TAU / 12, F = h * 0.84, night = C.theme() === 'dark'; g.save(); G.rounded(g, [[0, 0], [w, 0], [w, h], [0, h]], 7); g.clip(); let m = g.createRadialGradient(x, y, r, x, y, w * 0.75); m.addColorStop(0, night ? '#66718f' : '#e6dabf'); m.addColorStop(1, night ? '#262c3d' : '#a88f69'); g.fillStyle = m; g.fillRect(0, 0, w, h); g.fillStyle = night ? '#3b2a20' : '#80583a'; g.fillRect(0, F, w, h - F); g.strokeStyle = 'rgba(30,12,2,.5)'; g.lineWidth = 1; for (let i = -6; i < 7; i++) { g.beginPath(); g.moveTo(x + i * w * 0.11, F); g.lineTo(x + i * w * 0.16, h); g.stroke(); }
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.7; g.translate(x + 6, h * 0.925); g.scale(1, -0.15); g.rotate(a); window.Panes.rose(g, ICON, 0, 0, r * 1.15, ICON.want, { dark: '#000' }); g.restore();
    g.fillStyle = 'rgba(40,24,8,.3)'; g.beginPath(); g.arc(x + 1.5, y + 2.5, r * 1.15, 0, TAU); g.fill(); g.fillStyle = night ? '#4c566e' : '#b3a386'; g.beginPath(); g.arc(x, y, r * 1.14, 0, TAU); g.fill(); g.strokeStyle = 'rgba(60,40,20,.5)'; for (let i = 0; i < 20; i++) { const b = i / 20 * TAU; g.beginPath(); g.moveTo(x + Math.cos(b) * r, y + Math.sin(b) * r); g.lineTo(x + Math.cos(b) * r * 1.14, y + Math.sin(b) * r * 1.14); g.stroke(); }
    g.translate(x, y); g.rotate(a); window.Panes.rose(g, ICON, 0, 0, r, ICON.want, { dark: '#3b342d' }); g.restore();
  }

  G.add({
    id: 'rose', name: 'Rose window', line: 'Turn discs of coloured glass until the light is right.', label: 'A round window with discs of coloured glass behind it. Keys: numbers take a disc, the arrows turn it.', word: true, daily: true, dailyLevel: 'four', newTitle: 'Another window', newLabel: 'A new window', icon, open,
    levels: [{ id: 'three', name: 'Three discs', about: 'eight petals' }, { id: 'four', name: 'Four discs', about: 'twelve petals' }, { id: 'five', name: 'Five discs', about: 'for a long evening' }, { id: 'lost', name: 'The lost drawing', about: 'one colour a ring' }],
    goal: '<p>Behind the window hang discs with pieces of coloured glass. Turn them until the window looks like the glazier’s drawing.</p>',
    rules: '<p>Press a disc on the shelf to put it into the window. Then drag the window round, or the disc on its shelf.</p><ul><li>Where two colours lie behind each other, the light mixes.</li><li>No glass is left over: in the right position the same colour never lies twice behind one opening. Where it does, you see fine lines.</li><li>In <b>The lost drawing</b> nobody knows what the window looked like, only that each of its three rings had one colour all the way round.</li></ul><p><kbd>1</kbd> to <kbd>5</kbd> take a disc, <kbd>←</kbd> <kbd>→</kbd> turn it, <kbd>H</kbd> gives a hint.</p>',
    notes: '<h2>How a window is made</h2><p>The finished window comes first: three rings of openings, each with colours that read the same both ways round. Then all its glass is dealt out to the discs, every piece to exactly one of them. The box tries all the ways the discs can stand, and only keeps a window if there is one answer. (A window that looks the same after a quarter turn may of course stand in four ways.)</p><p>Scattered pieces would make it too easy, because each disc would fit in one place only. So neighbouring pieces mostly stay together. Two discs can then slide past each other for a while, look right, and still leave no room for the last one. The box counts those dead ends and picks a window that has enough of them.</p><p>The colours mix as they do in real glass, which takes light away. Yellow glass swallows blue, blue glass swallows red, and behind both only green is left. On a screen it is the other way round: there red and green light add up to yellow.</p>',
  });
})();
