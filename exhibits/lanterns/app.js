/* Lanterns — the page: the night garden, the pieces, previews of what a move would do, and
   turns with the other side (players.js). watch.js takes over when two of them play. */
(function () {
  'use strict';
  const C = window.Corner, $ = C.$, L = window.Lanterns, P = window.LanternPlayers;
  const reduced = C.reducedMotion();
  const SIZE = 7, SUPPLY = 12, N = SIZE * SIZE;
  const LEVELS = P.ALL;
  const RGB = { you: [255, 155, 99], them: [143, 208, 255], nobody: [255, 244, 214] };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mixc = (a, b, t) => [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * t));
  const KIND = ['straight', 'slanted'];
  const words = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || String(n);

  // ---------------------------------------------------------------- state
  const prefs = Object.assign({ level: 'thoughtful', side: 1, thoughts: false, fair: false, watch: false, pair: ['thoughtful', 'moth'], pace: 'steady', see: true }, C.store.get('lanterns:prefs', {}));
  if (!LEVELS[prefs.level]) prefs.level = 'thoughtful';
  if (!Array.isArray(prefs.pair) || prefs.pair.length !== 2 || !prefs.pair.every(id => LEVELS[id])) prefs.pair = ['thoughtful', 'moth'];
  if (!['slow', 'steady', 'quick'].includes(prefs.pace)) prefs.pace = 'steady';
  const record = C.store.get('lanterns:record', {}) || {};
  let watch = null;             // watch.js, once it's there
  // { seed, human, stones, moves, movers, s, counted, free, fair, took }. free: doesn't go on the record. fair:
  // whoever goes second may take over the first lantern, and took says that they did. Then the two of you have
  // changed places, so human is now the other one.
  let game = null;
  let kind = 0;                 // the kind of lantern you're about to hang
  let thinking = null, hint = null, hinting = false, advising = null;
  let hover = -1, armed = -1, cursor = 24, focused = false, preview = null;
  let fades = [], lastCell = -1, event = null, dyed = 0;
  const savePrefs = () => C.store.set('lanterns:prefs', prefs);
  // Under the fair start the first lantern is pale until it's settled whose it is.
  const open = () => game.fair && !game.took && game.moves.length === 1 && !game.s.over;
  const seat = () => (game.took ? 3 - game.human : game.human);     // where you sat down
  const sideRGB = p => (p === game.human ? RGB.you : RGB.them);
  function colorOf(p) {
    if (p !== 1 || !game.fair) return sideRGB(p);
    if (open()) return RGB.nobody;
    const k = reduced ? 1 : C.smoothstep(0, 1, (performance.now() - dyed) / 700);
    return k >= 1 ? sideRGB(p) : mixc(RGB.nobody, sideRGB(p), k);
  }

  const clean = seed => String(seed || '').trim().slice(0, 40) || C.seedWord();
  function build(seed, human, moves) {
    const stones = L.garden(C.rng('lanterns:' + seed), SIZE, SIZE);
    const s = L.create({ W: SIZE, H: SIZE, supply: SUPPLY, stones, shared: true, tie: 'first' });
    const movers = [];
    for (const m of moves) {
      if (s.over || !L.canPlace(s, s.toMove, m >> 1)) break;
      movers.push(s.toMove);
      L.play(s, m);
    }
    return { seed, human, stones, moves: moves.slice(0, movers.length), movers, s, counted: false, free: false };
  }
  function save() {
    C.store.set('lanterns:game', { seed: game.seed, human: game.human, moves: game.moves, counted: game.counted, free: game.free, fair: game.fair, took: game.took });
  }
  function quiet() {
    if (thinking) thinking.stop();
    if (advising) advising.stop();
    thinking = advising = hint = null; hinting = false;
    fades = []; preview = null; armed = -1; event = null; dyed = 0;
  }
  function start(seed, human, moves, { counted, free, fair = prefs.fair, took } = {}) {
    quiet();
    seed = clean(seed);
    game = build(seed, human, moves || []);
    game.counted = !!counted && game.s.over; game.free = !!free; game.fair = !!fair; game.took = !!took && game.fair && game.moves.length > 0;
    lastCell = game.moves.length ? game.moves[game.moves.length - 1] >> 1 : -1;
    $('#seed').value = seed;
    $('#side').value = String(seat());
    $('#banner').hidden = true;
    ground = null;
    save();
    next();
  }

  function next() {
    refresh();
    if (game.s.over) { finish(); return; }
    if (game.s.toMove !== game.human) think();
    else if (hover >= 0) setHover(hover);
  }

  // hang a lantern on the board, with what goes out fading away
  function hang(m) {
    const s = game.s, mover = s.toMove;
    const waves = L.play(s, m, true);
    game.moves.push(m); game.movers.push(mover);
    lastCell = m >> 1;
    const now = performance.now(), out = { 1: 0, 2: 0 };
    waves.forEach((w, k) => {
      for (const c of w.cells) {
        out[w.who]++;
        fades.push({ cell: c, owner: w.who, kind: s.kind[c], t0: now + k * 260 });
      }
    });
    event = { mover, kind: m & 1, out, passed: s.passed };
  }
  // the first lantern changes hands, and so do the two places at the board
  function takeOver() {
    const by = game.s.toMove;
    game.took = true; game.human = 3 - game.human; dyed = performance.now();
    event = { took: true, you: by !== game.human };
    hint = null; armed = -1; preview = null;
    save();
    next();
  }
  function play(m) {
    if (open()) dyed = performance.now();
    hang(m);
    hint = null; armed = -1; preview = null;
    save();
    next();
  }

  // ---------------------------------------------------------------- the other side thinks
  function think() {
    const last = game.movers.lastIndexOf(game.human);
    thinking = P.think(LEVELS[prefs.level], game.s, last < 0 ? -1 : game.moves[last], {
      least: 750, step: refreshThinking, fair: game.fair && !game.moves.length,
      done(m, th) { thinking = null; if (open() && P.wants(LEVELS[prefs.level], th)) takeOver(); else if (m >= 0) play(m); else refresh(); },
    });
    refresh();
  }
  function askHint() {
    if (thinking || hinting || game.s.over || game.s.toMove !== game.human) return;
    hinting = true; hint = null;
    refresh();
    advising = P.think({ iters: 2500 }, game.s, -1, { least: 300, fair: game.fair && !game.moves.length, done(m, th) {
      hinting = false; advising = null;
      hint = open() && P.owned(th.share, th.iters) > 0.5 ? { take: true, move: game.moves[0] } : { move: m };
      setKind(m & 1);
      refresh();
    } });
  }

  // What you did last: a lantern, or taking one over, or the first one of all, whoever has it now.
  // Gives the game as it stood before that.
  function before() {
    const { human, took, moves, movers } = game;
    for (let i = movers.length - 1; i > 0; i--) if (movers[i] === human) return { human, took, moves: moves.slice(0, i) };
    if (took && human === 1) return { human: 2, took: false, moves: moves.slice(0, 1) };
    return seat() === 1 && moves.length ? { human: 1, took: false, moves: [] } : null;
  }
  function takeBack() {
    const b = before();
    if (b) start(game.seed, b.human, b.moves, { free: game.free, fair: game.fair, took: b.took });
  }

  function finish() {
    const s = game.s, c = L.count(s), w = L.winner(s);
    const you = c[game.human], them = c[3 - game.human], won = w === game.human;
    if (!game.counted && !game.free) {
      const r = record[prefs.level] || (record[prefs.level] = [0, 0]);
      r[won ? 0 : 1]++;
      C.store.set('lanterns:record', record);
      game.counted = true;
      save();
    }
    const tie = you === them ? `, and a tie goes to whoever ${game.fair ? 'had the first lantern' : 'went first'}${won ? ', which was you' : ''}` : '';
    $('#banner').innerHTML = `<h2>${won ? 'You win' : 'They win'}</h2><p>${you} lantern${you === 1 ? '' : 's'} burning to ${them}${tie}.</p>
      <div class="row"><button class="primary" id="again">Play again</button><button id="swap">Swap sides</button></div>`;
    $('#banner').hidden = false;
    $('#again').addEventListener('click', () => start(game.seed, seat()));
    $('#swap').addEventListener('click', () => { prefs.side = 3 - seat(); savePrefs(); start(game.seed, prefs.side); });
    refresh();
  }

  // ---------------------------------------------------------------- the panel
  function hand(el, left) {
    let h = '';
    for (let k = 0; k < SUPPLY; k++) h += `<i class="${k < left ? '' : 'used'}"></i>`;
    el.innerHTML = h;
  }
  function refreshThinking(th) {
    const who = LEVELS[prefs.level];
    const cuts = game.fair && !game.moves.length && P.evens(who), rate = open() ? 1 - P.owned(th.share, th.iters) : th.rate;
    $('#status').innerHTML = `${who.name} ${P.doing(who, game.fair && !game.moves.length, open())} <span class="muted">${th.iters ? `${C.fmt(th.iters)} games played out in its head so far. ${cuts ? '' : `It rates its chances ${open() ? 'without it ' : ''}at ${Math.round(rate * 100)}%.`}` : '&nbsp;'}</span>`;
  }
  const say = text => { const el = $('#say'); if (el.textContent !== text) el.textContent = text; };
  function refresh() {
    if (watching()) { watch.refresh(); return; }
    const s = game.s, h = game.human, q = 3 - h, c = L.count(s);
    $('#sc-you').innerHTML = `${c[h]} <small>burning</small>`;
    $('#sc-them').innerHTML = `${c[q]} <small>burning</small>`;
    hand($('#hand-you'), s.supply[h]);
    hand($('#hand-them'), s.supply[q]);
    $('#who-you').classList.toggle('turn', !s.over && s.toMove === h);
    $('#who-them').classList.toggle('turn', !s.over && s.toMove === q);
    $('#who-you .name').textContent = seat() === 1 ? 'You, first' : 'You, second';
    $('#who-them .name').textContent = `${LEVELS[prefs.level].name}, ${seat() === 1 ? 'second' : 'first'}`;
    $('#about-2').textContent = LEVELS[prefs.level].about;
    const st = $('#status');
    if (s.over) {
      const w = L.winner(s);
      st.innerHTML = `${w === h ? 'You win' : 'They win'}, ${c[h]} to ${c[q]}. <span class="muted">${describe()}</span>`;
      say(st.textContent);
    } else if (thinking) refreshThinking(thinking);
    else if (hinting) st.innerHTML = `Your turn. <span class="muted">Looking for a good move for you…</span>`;
    else {
      const d = describe();
      const h1 = !hint ? '' : hint.take ? ' The hint: take it over.' : ` The hint: ${open() ? 'leave it, and hang ' : ''}a ${KIND[hint.move & 1]} lantern on the ringed square${game.fair && !game.moves.length ? ', which leaves things about even' : ''}.`;
      st.innerHTML = `Your turn. <span class="muted">${d || (game.fair ? 'They may take over your first lantern, so look for one that’s neither too strong nor too weak.' : 'Hover over a square to see what a lantern there would do.')}${h1}</span>`;
      say(`${d}${h1} Your turn.`);
    }
    const offer = open() && !thinking && s.toMove === h;
    $('#take').hidden = !offer; $('#take').disabled = hinting;
    $('#undo').hidden = offer; $('#undo').disabled = !before();   // there's nothing to take back yet
    $('#hint').disabled = !!(thinking || hinting || s.over || s.toMove !== h);
    const rec = P.order.filter(k => record[k]).map(k => `${LEVELS[k].name} ${record[k][0]}–${record[k][1]}`);
    $('#record').textContent = rec.length ? `Your record (won–lost): ${rec.join(' · ')}` : '';
  }
  const OFFER = 'Take it over, or answer with one of your own.';
  function describe() {
    if (!event) return open() && game.human === 2 ? `${OFFER}` : '';
    if (event.took) return event.you ? 'You took over their lantern.' : 'They took over your lantern, so the next one is yours.';
    const h = game.human, by = event.mover === h ? 'You' : 'They';
    const theirs = event.mover === h ? 'theirs' : 'yours', own = event.mover === h ? 'yours' : 'theirs';
    let t = `${by} hung a ${KIND[event.kind]} lantern`;
    const hit = event.out[3 - event.mover], self = event.out[event.mover];
    if (hit) t += ` and put out ${words(hit)} of ${theirs}`;
    t += '.';
    if (self) t += ` ${self === 1 ? 'One' : C.fmt(self)} of ${own} went out too.`;
    if (event.passed) t += event.passed === h ? ' You have nowhere left to hang one, so they go again.' : ' They have nowhere left to hang one, so you go again.';
    if (open() && h === 2) t += ` ${OFFER}`;
    return t;
  }

  // ---------------------------------------------------------------- previews
  function computePreview(i) {
    const s = game.s, p = game.human;
    if (i < 0 || watching() || s.over || s.toMove !== p || thinking || s.cell[i] !== 0) return null;
    const legal = L.canPlace(s, p, i);
    const out = { them: [], you: [] };
    if (legal) {
      const t = L.clone(s);
      for (const w of L.play(t, i * 2 + kind, true)) for (const c of w.cells) (w.who === p ? out.you : out.them).push(c);
    }
    return { cell: i, kind, legal, out, selfOut: out.you.includes(i) };
  }
  function setHover(i) {
    hover = i;
    preview = computePreview(i);
    const tip = $('#tip');
    if (watching()) { const p = i < 0 ? 0 : game.s.cell[i]; tip.textContent = p === 3 ? 'A stone. Light stops here.' : p ? `One of ${watch.name(p)}’s.` : ''; return; }
    if (!game || game.s.over) { tip.textContent = ''; return; }
    if (i < 0 || game.s.toMove !== game.human || thinking) { tip.textContent = ''; return; }
    const s = game.s;
    if (s.cell[i] === 3) tip.textContent = 'A stone. Light stops here.';
    else if (open() && s.cell[i] === 1) tip.textContent = `Nobody’s yet. ${armed === i ? 'Tap again' : focused ? 'Press Enter' : 'Click'} to take it over.`;
    else if (s.cell[i] !== 0) tip.textContent = s.cell[i] === game.human ? 'One of your lanterns.' : 'One of theirs.';
    else if (!preview.legal) tip.textContent = 'Not here: only their light falls on this square.';
    else if (preview.selfOut) tip.textContent = 'It would go out at once: two of their lanterns light this square.';
    else {
      const n = preview.out.them.length;
      tip.textContent = `A ${KIND[kind]} lantern here ` + (n ? `puts out ${words(n)} of theirs.` : 'puts nothing out.') +
        (armed === i ? ' Tap again to hang it.' : '');
    }
  }
  function setKind(k) {
    kind = k;
    $('#k0').setAttribute('aria-pressed', String(k === 0));
    $('#k1').setAttribute('aria-pressed', String(k === 1));
    setHover(hover);
  }
  function tryPlace(i) {
    const s = game.s;
    if (i < 0 || watching() || s.over || thinking || hinting || s.toMove !== game.human) return;
    if (open() && s.cell[i] === 1) { takeOver(); return; }
    if (s.cell[i] !== 0) return;
    if (!L.canPlace(s, game.human, i)) { setHover(i); return; }
    play(i * 2 + kind);
  }

  // ---------------------------------------------------------------- drawing
  const cv = $('#board');
  let W = 1, H = 1, G = null, ground = null;
  const fit = C.fitCanvas(cv, { onResize(w, h) { W = w; H = h; G = null; ground = null; } });
  const ctx = fit.ctx;
  function geom() {
    const m = Math.round(Math.min(W, H) * 0.03), B = Math.min(W, H) - 2 * m;
    return { B, cs: B / SIZE, ox: (W - B) / 2, oy: (H - B) / 2 };
  }
  const X = i => G.ox + ((i % SIZE) + 0.5) * G.cs;
  const Y = i => G.oy + (((i / SIZE) | 0) + 0.5) * G.cs;
  function cellAt(px, py) {
    const gx = Math.floor((px - G.ox) / G.cs), gy = Math.floor((py - G.oy) / G.cs);
    return gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE ? -1 : gy * SIZE + gx;
  }

  function drawGround() {
    ground = document.createElement('canvas');
    ground.width = Math.max(1, Math.round(W * fit.dpr)); ground.height = Math.max(1, Math.round(H * fit.dpr));
    const g = ground.getContext('2d');
    g.scale(fit.dpr, fit.dpr);
    const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
    bg.addColorStop(0, '#142219'); bg.addColorStop(1, '#08100b');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const r = C.rng('lawn:' + game.seed), cs = G.cs;
    g.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const x0 = G.ox + (i % SIZE) * cs, y0 = G.oy + ((i / SIZE) | 0) * cs;
      g.fillStyle = `hsl(${140 + r.float(-8, 8)}, 24%, ${11.5 + r.float(-1.2, 1.2)}%)`;
      g.beginPath(); g.roundRect(x0 + 2, y0 + 2, cs - 4, cs - 4, cs * 0.12); g.fill();
      for (let k = 0; k < 10; k++) {
        const gx = x0 + r.float(0.12, 0.88) * cs, gy = y0 + r.float(0.28, 0.92) * cs, h = r.float(0.05, 0.12) * cs;
        g.strokeStyle = r() < 0.5 ? 'rgba(140, 190, 140, 0.13)' : 'rgba(10, 26, 16, 0.55)';
        g.lineWidth = Math.max(1, cs * 0.018);
        g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx + r.float(-0.3, 0.3) * h, gy - h * 0.6, gx + r.float(-0.6, 0.6) * h, gy - h); g.stroke();
      }
    }
    for (const i of game.stones) stone(g, X(i), Y(i), cs, r);
  }
  function stone(g, x, y, cs, r) {
    const R = cs * 0.33, pts = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * C.TAU, rr = R * r.float(0.84, 1.08);
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.84]);
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.beginPath(); g.ellipse(x + cs * 0.04, y + cs * 0.09, R * 1.04, R * 0.78, 0, 0, C.TAU); g.fill();
    const gr = g.createLinearGradient(x - R, y - R, x + R, y + R);
    gr.addColorStop(0, '#93a097'); gr.addColorStop(1, '#3a4540');
    g.fillStyle = gr;
    g.beginPath();
    for (let k = 0; k <= 9; k++) {
      const a = pts[k % 9], b = pts[(k + 1) % 9], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (k === 0) g.moveTo(mx, my); else g.quadraticCurveTo(a[0], a[1], mx, my);
    }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.13)';
    g.beginPath(); g.ellipse(x - R * 0.25, y - R * 0.3, R * 0.36, R * 0.18, -0.4, 0, C.TAU); g.fill();
  }

  function beams(i, k, col, mul, dashed) {
    const rays = L.beam(game.s, i, k), cs = G.cs, x = X(i), y = Y(i), cell = game.s.cell;
    for (let d = 0; d < 4; d++) {
      const ray = rays[d];
      if (!ray.length) continue;
      const dir = L.DIRS[k * 4 + d], last = ray[ray.length - 1];
      const tEnd = cell[last] !== 0 ? ray.length - 0.42 : ray.length + 0.42;
      const sx = x + dir[0] * cs * 0.3, sy = y + dir[1] * cs * 0.3, ex = x + dir[0] * tEnd * cs, ey = y + dir[1] * tEnd * cs;
      const gr = ctx.createLinearGradient(sx, sy, ex, ey);
      gr.addColorStop(0, rgba(col, 0.6 * mul)); gr.addColorStop(1, rgba(col, 0.14 * mul));
      ctx.strokeStyle = gr; ctx.lineWidth = Math.max(1.5, cs * 0.05); ctx.lineCap = 'round';
      if (dashed) ctx.setLineDash([cs * 0.12, cs * 0.1]);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(col, 0.07 * mul); ctx.lineWidth = cs * 0.34;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    }
  }
  function light() {
    const s = game.s, cs = G.cs;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      if (s.cell[i] === 3) continue;
      const x0 = G.ox + (i % SIZE) * cs + 2, y0 = G.oy + ((i / SIZE) | 0) * cs + 2;
      for (const p of [1, 2]) {
        const n = s.lit[p][i];
        if (!n) continue;
        ctx.fillStyle = rgba(colorOf(p), Math.min(0.3, 0.085 + 0.07 * (n - 1)));
        ctx.fillRect(x0, y0, cs - 4, cs - 4);
      }
    }
    for (let i = 0; i < N; i++) {
      const p = s.cell[i];
      if (p === 1 || p === 2) beams(i, s.kind[i], colorOf(p), 1, false);
    }
    ctx.restore();
  }
  function lantern(x, y, k, col, alpha, glow, t, seed) {
    const cs = G.cs;
    const fl = reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 0.0041 + seed * 1.7) * Math.sin(t * 0.0023 + seed * 0.6);
    if (glow > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const R = cs * 0.72, gr = ctx.createRadialGradient(x, y, cs * 0.05, x, y, R);
      gr.addColorStop(0, rgba(col, 0.62 * glow * fl * alpha)); gr.addColorStop(0.45, rgba(col, 0.15 * glow * fl * alpha)); gr.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, R, 0, C.TAU); ctx.fill();
      ctx.restore();
    }
    const s = cs * (k ? 0.2 : 0.21);
    ctx.save();
    ctx.translate(x, y); ctx.globalAlpha = alpha;
    if (k) ctx.rotate(Math.PI / 4);
    const lit = glow > 0.05;
    ctx.fillStyle = lit ? rgba(mixc(col, [255, 240, 220], 0.15), 1) : 'rgb(92, 98, 94)';
    ctx.strokeStyle = lit ? rgba(mixc(col, [20, 12, 8], 0.6), 1) : 'rgb(40, 44, 42)';
    ctx.lineWidth = Math.max(1.5, cs * 0.035);
    ctx.beginPath(); ctx.roundRect(-s, -s, 2 * s, 2 * s, s * 0.36); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = lit ? 'rgba(255, 253, 244, 0.96)' : 'rgba(150, 156, 152, 0.8)';
    ctx.lineWidth = s * 0.32; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.56, 0); ctx.lineTo(s * 0.56, 0); ctx.moveTo(0, -s * 0.56); ctx.lineTo(0, s * 0.56); ctx.stroke();
    ctx.restore();
  }
  function ring(i, col, a, r, dash) {
    ctx.strokeStyle = rgba(col, a); ctx.lineWidth = Math.max(1.5, G.cs * 0.035);
    if (dash) ctx.setLineDash([G.cs * 0.08, G.cs * 0.07]);
    ctx.beginPath(); ctx.arc(X(i), Y(i), G.cs * r, 0, C.TAU); ctx.stroke();
    ctx.setLineDash([]);
  }

  function draw() {
    if (!game) return;
    if (!G) G = geom();
    if (!ground) drawGround();
    const t = performance.now(), s = game.s, cs = G.cs;
    ctx.drawImage(ground, 0, 0, W, H);
    light();
    // what the player whose turn it is is weighing
    const th = watching() ? prefs.see && watch.thinking : prefs.thoughts && thinking;
    if (th && th.best >= 0) {
      const col = colorOf(th.by);
      let max = 1;
      for (let i = 0; i < N; i++) if (th.counts[i] > max) max = th.counts[i];
      for (let i = 0; i < N; i++) {
        const v = Math.pow(th.counts[i] / max, 2);      // squared, so its favourites stand out
        if (v < 0.004) continue;
        ctx.fillStyle = rgba(col, 0.1 + 0.45 * v);
        ctx.beginPath(); ctx.arc(X(i), Y(i), cs * (0.04 + 0.3 * Math.sqrt(v)), 0, C.TAU); ctx.fill();
      }
      ring(th.best >> 1, col, 0.9, 0.38, true);
    }
    // preview beams under the pieces
    if (preview && preview.legal) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      beams(preview.cell, preview.kind, RGB.you, 0.85, true);
      ctx.restore();
    }
    for (let i = 0; i < N; i++) {
      const p = s.cell[i];
      if (p === 1 || p === 2) lantern(X(i), Y(i), s.kind[i], colorOf(p), 1, 1, t, i);
    }
    // lanterns going out: they dim, and a little smoke rises
    fades = fades.filter(f => t - f.t0 < 1600);
    for (const f of fades) {
      const e = (t - f.t0) / 1600, x = X(f.cell), y = Y(f.cell), col = colorOf(f.owner);
      if (e < 0) { lantern(x, y, f.kind, col, 1, 1, t, f.cell); continue; }
      const a = 1 - C.smoothstep(0.35, 1, e);
      lantern(x, y, f.kind, col, a, Math.max(0, 1 - e * 3), t, f.cell);
      if (!reduced) {
        for (let k = 0; k < 3; k++) {
          const ph = e * 1.3 - k * 0.16;
          if (ph <= 0 || ph >= 1) continue;
          ctx.fillStyle = `rgba(205, 215, 210, ${0.28 * (1 - ph)})`;
          ctx.beginPath(); ctx.arc(x + Math.sin(ph * 8 + k * 2) * cs * 0.08, y - cs * 0.15 - ph * cs * 0.8, cs * (0.05 + ph * 0.12), 0, C.TAU); ctx.fill();
        }
      }
    }
    if (lastCell >= 0 && (s.cell[lastCell] === 1 || s.cell[lastCell] === 2)) ring(lastCell, colorOf(s.cell[lastCell]), 0.75, 0.42, false);
    // the preview: a ghost lantern, and rings on whatever it would put out
    if (preview) {
      const pulse = reduced ? 1 : 0.65 + 0.35 * Math.sin(t * 0.008);
      if (preview.legal) {
        lantern(X(preview.cell), Y(preview.cell), preview.kind, RGB.you, preview.selfOut ? 0.35 : 0.7, preview.selfOut ? 0 : 0.6, t, preview.cell);
        for (const c of preview.out.them) { ring(c, RGB.you, 0.95 * pulse, 0.4, false); cross(c, RGB.you, pulse); }
        for (const c of preview.out.you) if (c !== preview.cell) ring(c, [255, 255, 255], 0.8 * pulse, 0.4, true);
        if (preview.selfOut) cross(preview.cell, [255, 255, 255], pulse);
      } else {
        const x = X(preview.cell), y = Y(preview.cell), r = cs * 0.2;
        ctx.strokeStyle = 'rgba(230, 235, 230, 0.55)'; ctx.lineWidth = Math.max(1.5, cs * 0.03);
        ctx.beginPath(); ctx.arc(x, y, r, 0, C.TAU); ctx.moveTo(x - r * 0.7, y + r * 0.7); ctx.lineTo(x + r * 0.7, y - r * 0.7); ctx.stroke();
      }
    }
    if (hint && hint.move >= 0) {
      const pulse = reduced ? 1 : 0.6 + 0.4 * Math.sin(t * 0.006);
      ring(hint.move >> 1, [255, 255, 240], 0.9 * pulse, 0.45, true);
      if (!hint.take && (!preview || preview.cell !== hint.move >> 1)) lantern(X(hint.move >> 1), Y(hint.move >> 1), hint.move & 1, RGB.you, 0.35, 0, t, 0);
    }
    if (focused) {
      const x0 = G.ox + (cursor % SIZE) * cs, y0 = G.oy + ((cursor / SIZE) | 0) * cs;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(x0 + 3, y0 + 3, cs - 6, cs - 6); ctx.setLineDash([]);
    }
  }
  function cross(i, col, a) {
    const x = X(i), y = Y(i), r = G.cs * 0.13;
    ctx.strokeStyle = rgba(col, a); ctx.lineWidth = Math.max(2, G.cs * 0.05); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
  }

  // ---------------------------------------------------------------- input
  const local = e => { const r = cv.getBoundingClientRect(); return cellAt(e.clientX - r.left, e.clientY - r.top); };
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const i = local(e); if (i !== hover) setHover(i); } });
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setHover(-1); });
  cv.addEventListener('pointerup', e => {
    const i = local(e);
    if (i < 0) return;
    cursor = i;
    if (e.pointerType === 'mouse') { if (e.button === 0) tryPlace(i); return; }
    // on a touch screen the first tap shows what would happen and the second hangs it
    if (armed === i) { armed = -1; tryPlace(i); } else { armed = i; setHover(i); }
  });
  cv.addEventListener('contextmenu', e => { e.preventDefault(); setKind(1 - kind); });
  cv.addEventListener('focus', () => { focused = cv.matches(':focus-visible'); if (focused) setHover(cursor); });
  cv.addEventListener('blur', () => { focused = false; setHover(-1); });
  cv.addEventListener('keydown', e => {
    if (watching()) return;
    const k = e.key;
    let dx = 0, dy = 0;
    if (k === 'ArrowLeft') dx = -1; else if (k === 'ArrowRight') dx = 1; else if (k === 'ArrowUp') dy = -1; else if (k === 'ArrowDown') dy = 1;
    if (dx || dy) {
      e.preventDefault();
      focused = true;
      const x = C.clamp(cursor % SIZE + dx, 0, SIZE - 1), y = C.clamp(((cursor / SIZE) | 0) + dy, 0, SIZE - 1);
      cursor = y * SIZE + x; setHover(cursor);
    } else if (k === 'Enter' || k === ' ') { e.preventDefault(); tryPlace(cursor); }
  });
  document.addEventListener('keydown', e => {
    if (watching() || /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
    if (e.key === '1' || e.key === 's') setKind(0);
    else if (e.key === '2' || e.key === 'd') setKind(1);
    else if (e.key === 'x') setKind(1 - kind);
  });

  $('#k0').addEventListener('click', () => setKind(0));
  $('#k1').addEventListener('click', () => setKind(1));
  $('#undo').addEventListener('click', takeBack);
  $('#hint').addEventListener('click', askHint);
  $('#take').addEventListener('click', () => { if (open() && !thinking && game.s.toMove === game.human) { takeOver(); cv.focus({ preventScroll: true }); } });
  $('#fair').checked = prefs.fair;
  $('#fair').addEventListener('change', e => {              // for a game that has hardly begun, and for every one after it
    prefs.fair = e.target.checked; savePrefs();
    if (watching()) watch.fair(); else if (game.moves.length < 2) start(game.seed, seat()); else $('#tip').textContent = 'From the next game on.';
  });
  $('#thoughts').addEventListener('change', e => { prefs[watching() ? 'see' : 'thoughts'] = e.target.checked; savePrefs(); });
  $('#level').innerHTML = P.order.map(id => `<option value="${id}">${LEVELS[id].name}</option>`).join('');
  $('#level').value = prefs.level;
  $('#level').addEventListener('change', e => { prefs.level = e.target.value; savePrefs(); refresh(); });
  $('#pace').value = prefs.pace;
  $('#pace').addEventListener('change', e => { prefs.pace = e.target.value; savePrefs(); });
  $('#side').addEventListener('change', e => {
    if (e.target.value === 'watch') { look(); return; }
    const was = watching(), side = Number(e.target.value);
    prefs.side = side; mode(false);
    const left = C.store.get('lanterns:game', null);       // the game you left to go and watch
    if (was && left && (left.took ? 3 - left.human : left.human) === side && Array.isArray(left.moves) && left.moves.length && !left.counted) start(left.seed, left.human, left.moves, { free: left.free, fair: !!left.fair, took: left.took });
    else start(game.seed, side);
  });
  $('#newgarden').addEventListener('click', () => { const seed = C.seedWord(); if (watching()) watch.open(seed, prefs.pair); else start(seed, prefs.side); });
  $('#seedform').addEventListener('submit', e => { e.preventDefault(); if (watching()) watch.open(clean($('#seed').value), prefs.pair); else start($('#seed').value, prefs.side); });

  // ---------------------------------------------------------------- playing or watching
  function look() {
    const left = C.store.get('lanterns:watch', null), seed = game.seed;
    mode(true);
    if (left && left.seed === seed && String(left.who) === String(prefs.pair)) watch.open(seed, prefs.pair, left); else watch.open(seed, prefs.pair);
  }
  $('#w-learn').addEventListener('click', () => { look(); $('#wrap').scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }); });
  function watching() { return !!(watch && watch.on); }
  function mode(w) {
    prefs.watch = w; savePrefs();
    if (!w && watch.on) watch.close();
    quiet(); hover = -1;
    for (const el of document.querySelectorAll('[data-mode]')) el.hidden = (el.dataset.mode === 'watch') !== w;
    $('.side').toggleAttribute('data-watch', w);
    $('#side').value = w ? 'watch' : String(prefs.side);
    $('#thoughts').checked = w ? prefs.see : prefs.thoughts;
    $('#thoughts-of').textContent = w ? 'Show their thinking' : 'Show its thinking';
    $('#tip').textContent = ''; $('#take').hidden = true;
  }
  watch = window.LanternWatch({
    prefs, hand, hang, say,
    get game() { return game; }, get event() { return event; },
    // the garden as it stood after these moves, with nothing moving
    show(seed, moves, fair, took) {
      quiet();
      const same = game && game.seed === seed;
      const t = moves.length ? build(seed, 1, moves.slice(0, -1)) : null;
      game = Object.assign(build(seed, 1, moves), { fair, took });
      if (!same) { ground = null; $('#seed').value = seed; }
      lastCell = game.moves.length ? game.moves[game.moves.length - 1] >> 1 : -1;
      if (t && game.moves.length) {                          // what the last of them did, for the words
        const m = moves[moves.length - 1], out = { 1: 0, 2: 0 }, mover = t.s.toMove;
        for (const w of L.play(t.s, m, true)) out[w.who] += w.cells.length;
        event = { mover, kind: m & 1, out, passed: t.s.passed };
      }
      return game;
    },
    again(seed, who) { prefs.pair = who.slice(); savePrefs(); watch.open(seed, who); },
    // you sit down yourself, in the middle of it
    take(seed, side, moves, foe, fair, took) { prefs.side = took ? 3 - side : side; prefs.level = foe; $('#level').value = foe; mode(false); start(seed, side, moves, { free: true, fair, took }); },
    dye() { dyed = performance.now(); },
  });

  C.loop(draw);
  const saved = C.store.get('lanterns:game', null), seen = C.store.get('lanterns:watch', null);
  mode(!!prefs.watch);
  if (prefs.watch) {
    if (seen && seen.seed && Array.isArray(seen.who) && seen.who.length === 2 && seen.who.every(id => LEVELS[id])) { prefs.pair = seen.who; watch.open(seen.seed, seen.who, seen); }
    else watch.open(C.seedWord(), prefs.pair);
  } else if (saved && saved.seed && (saved.human === 1 || saved.human === 2) && Array.isArray(saved.moves)) start(saved.seed, saved.human, saved.moves, { counted: saved.counted, free: saved.free, fair: !!saved.fair, took: saved.took });
  else start(C.seedWord(), prefs.side);
  window.lanterns = { get game() { return game; }, play, start, setKind, watch, get thinking() { return thinking; } };
})();
