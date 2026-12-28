/* Crokinole — the game on the round board. Needs discs.js and kit.js. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, D = window.Discs, B = D.B, TAU = Math.PI * 2, words = G.words, cap = s => s.replace(/^./, c => c.toUpperCase());
  const RIM = 17.3, BED = 15.85, LIE = 14.42, TOP = 16.58, EACH = 8, GOAL = 3, SOLO = 12;
  const PAINT = [{ base: [13, 66, 42], edge: '#6b2413', name: 'red' }, { base: [206, 38, 25], edge: '#0c1820', name: 'blue' }];

  // ------------------------------------------------------------------ things to look at
  // one disc: its grain, which turns with it, and the light on it, which doesn't
  function disc(px, k, dpr) {
    const R = B.r * px, size = R * 2 + 6, P = PAINT[k], make = () => { const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); g.translate(size / 2, size / 2); return [c, g]; }, [a, g] = make(), [b, l] = make();
    g.beginPath(); g.arc(0, 0, R, 0, TAU); G.wood(g, -R, -R, 2 * R, 2 * R, P.base, 'disc' + k, Math.max(0.35, R / 26)); g.strokeStyle = P.edge; g.lineWidth = Math.max(1, R * 0.09); g.beginPath(); g.arc(0, 0, R - g.lineWidth / 2, 0, TAU); g.stroke();
    let c = l.createRadialGradient(R * 0.3, R * 0.34, R * 0.1, 0, 0, R * 0.74); c.addColorStop(0, 'rgba(255,255,255,0.22)'); c.addColorStop(0.75, 'rgba(255,255,255,0.03)'); c.addColorStop(1, 'rgba(0,0,0,0.2)'); l.fillStyle = c; l.beginPath(); l.arc(0, 0, R * 0.72, 0, TAU); l.fill();        // hollowed, so lit on the far side
    c = l.createLinearGradient(-R, -R, R, R); c.addColorStop(0, 'rgba(255,255,255,0.5)'); c.addColorStop(0.5, 'rgba(255,255,255,0.05)'); c.addColorStop(1, 'rgba(0,0,0,0.35)'); l.strokeStyle = c; l.lineWidth = R * 0.17; l.beginPath(); l.arc(0, 0, R * 0.82, 0, TAU); l.stroke();
    return { a, b, size };
  }
  function drawDisc(g, s, x, y, rot, k = 1, shade = 0, lift = 0) {
    const q = s.size * k; g.fillStyle = `rgba(20,8,0,${0.34 - 0.1 * lift})`; g.beginPath(); g.arc(x + q * (0.04 + 0.12 * lift), y + q * (0.075 + 0.2 * lift), q / 2 - 3 * k, 0, TAU); g.fill();
    g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(s.a, -q / 2, -q / 2, q, q); g.restore(); g.drawImage(s.b, x - q / 2, y - q / 2, q, q); if (shade) { g.fillStyle = `rgba(12,6,0,${shade})`; g.beginPath(); g.arc(x, y, q / 2 - 3 * k, 0, TAU); g.fill(); }
  }
  // the board, seen from above, px pixels to the inch, its middle at 0, 0
  function drawBoard(g, px, night) {
    const circle = r => { g.beginPath(); g.arc(0, 0, r * px, 0, TAU); }, ring = (a, b) => { g.beginPath(); g.arc(0, 0, a * px, 0, TAU); g.arc(0, 0, b * px, 0, TAU, true); }, R = RIM * px, t = Math.max(0.5, px / 19);
    g.fillStyle = 'rgba(20,10,0,0.3)'; g.beginPath(); g.arc(px * 0.35, px * 0.6, R, 0, TAU); g.fill();
    ring(RIM, BED); G.wood(g, -R, -R, 2 * R, 2 * R, night ? [20, 42, 21] : [21, 48, 27], 'rim', 1.4 * t); ring(RIM, BED); let c = g.createLinearGradient(-R, -R, R, R); c.addColorStop(0, 'rgba(255,240,215,0.3)'); c.addColorStop(0.5, 'rgba(255,240,215,0)'); c.addColorStop(1, 'rgba(0,0,0,0.32)'); g.fillStyle = c; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.2 * t; circle(RIM); g.stroke();
    circle(BED); g.fillStyle = night ? '#17231d' : '#23382d'; g.fill(); c = g.createRadialGradient(0, 0, B.edge * px, 0, 0, BED * px); c.addColorStop(0, 'rgba(0,0,0,0.55)'); c.addColorStop(0.3, 'rgba(0,0,0,0.12)'); c.addColorStop(0.75, 'rgba(0,0,0,0.05)'); c.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = c; g.fill();
    circle(B.edge); G.wood(g, -B.edge * px, -B.edge * px, 2 * B.edge * px, 2 * B.edge * px, night ? [33, 42, 49] : [36, 58, 73], 'maple', 1.3 * t); circle(B.edge); c = g.createRadialGradient(-4 * px, -5 * px, px, 0, 0, B.edge * px); c.addColorStop(0, 'rgba(255,250,230,0.3)'); c.addColorStop(0.7, 'rgba(255,250,230,0)'); c.addColorStop(1, 'rgba(90,45,0,0.2)'); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,245,220,0.5)'; g.lineWidth = t; circle(B.edge - 0.04); g.stroke();
    circle(B.fifteen); g.fillStyle = 'rgba(150,84,28,0.13)'; g.fill();
    g.strokeStyle = '#3d2411'; g.lineWidth = 1.6 * t; for (const r of [B.fifteen, B.ten, B.line]) { circle(r); g.stroke(); } for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * B.ten * px, Math.sin(a) * B.ten * px); g.lineTo(Math.cos(a) * B.line * px, Math.sin(a) * B.line * px); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(70,38,12,0.62)'; g.font = `700 ${1.05 * px}px Recursive, system-ui, sans-serif`; for (const [n, r] of [[15, 2.45], [10, 6], [5, 10]]) for (const s of [0, Math.PI]) { g.save(); g.rotate(s); g.fillText(n, n === 15 ? 0 : r * px * 0.45, n === 15 ? r * px : r * px * 0.893); g.restore(); }
    circle(B.hole); g.fillStyle = '#2b1709'; g.fill(); c = g.createRadialGradient(-0.2 * px, -0.25 * px, 0, 0, 0, B.hole * px); c.addColorStop(0, 'rgba(0,0,0,0.55)'); c.addColorStop(1, 'rgba(150,90,40,0.5)'); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,240,210,0.45)'; g.lineWidth = t; g.beginPath(); g.arc(0, 0, B.hole * px, 0.1 * Math.PI, 0.65 * Math.PI); g.stroke();
    for (const [x, y] of D.PEG) { const r = B.peg * px * 1.12; g.fillStyle = 'rgba(30,12,0,0.35)'; g.beginPath(); g.ellipse((x + 0.2) * px, (y + 0.26) * px, r * 1.25, r * 1.05, 0.8, 0, TAU); g.fill(); g.fillStyle = '#5e6a63'; g.beginPath(); g.arc(x * px, y * px, r, 0, TAU); g.fill(); c = g.createRadialGradient((x - 0.07) * px, (y - 0.08) * px, 0, x * px, y * px, r * 0.75); c.addColorStop(0, '#fff'); c.addColorStop(0.4, '#c8cfc6'); c.addColorStop(1, '#7f8a82'); g.fillStyle = c; g.beginPath(); g.arc(x * px, y * px, r * 0.62, 0, TAU); g.fill(); }
  }
  // pull: 0 to 1, how far it is drawn back
  function cue(g, x, y, a, px, gap, al) {
    g.save(); g.globalAlpha = al; g.translate(x, y); g.rotate(a + Math.PI); g.translate((B.r + gap) * px, 0); const L = 15 * px, w = 0.2 * px, W = 0.42 * px; g.fillStyle = 'rgba(20,8,0,0.25)'; g.beginPath(); g.moveTo(0, -w + 0.4 * px); g.lineTo(L, -W + 0.75 * px); g.lineTo(L, W + 0.75 * px); g.lineTo(0, w + 0.4 * px); g.fill();
    const c = g.createLinearGradient(0, -W, 0, W); c.addColorStop(0, '#f0d3a0'); c.addColorStop(0.5, '#d7a767'); c.addColorStop(1, '#94602e'); g.fillStyle = c; g.beginPath(); g.moveTo(0, -w); g.lineTo(L, -W); g.lineTo(L, W); g.lineTo(0, w); g.closePath(); g.fill(); g.fillStyle = '#4a7c8c'; g.beginPath(); g.roundRect(-0.1 * px, -w, 0.24 * px, 2 * w, 0.06 * px); g.fill(); g.fillStyle = '#f5efe2'; g.fillRect(0.14 * px, -w * 1.02, 0.3 * px, w * 2.04); g.fillStyle = '#5b2c14'; g.fillRect(9 * px, -W * 0.86, 6 * px, W * 1.72); g.restore();
  }

  // ------------------------------------------------------------------ a match
  function open(host) {
    const S = host.sound; let mode = 'gentle', s = D.board(), r = C.rng('a'), left = [EACH, EACH], score = [0, 0], round = 1, first = 0, side = 0, phase = 'aim', solo = 0, begun = false;
    let w = 1, h = 1, px = 10, ox = 0, oy = 0, bed = null, art = [], turn = 0, aim = null, press = null, keys = false, t = 0, dirty = true, acc = 0, wait = 0, plan = null, shot = null, blow = null, snap = null, note = null, waving = 0, calm = false, since = 0, pace = 1;
    const V = [];                                                          // how each disc is drawn: { x, y, rot, w, from, to, q, lift }
    const people = () => mode === 'two', alone = () => mode === 'solo', bot = () => !people() && !alone() && side === 1, X = x => ox + x * px, Y = y => oy + y * px, who = k => people() ? PAINT[k].name : k ? 'the box' : 'you';
    // nobody's hand is still: the cue sways a little, and more the longer it is held
    const sway = () => { const q = t - since, k = calm ? 0 : 0.007 + 0.0055 * Math.min(3, q); return k * 0.62 * (Math.sin(q * 2.3 + since) + 0.6 * Math.sin(q * 3.9 + since * 1.7)); };
    const speedOf = p => 20 + 130 * Math.pow(p, 1.6), longest = () => Math.max(90, Math.min(190, Math.min(w, h) * 0.3));

    function lay() {
      w = host.w; h = host.h; const tall = h > w * 1.12; px = (tall ? Math.min(w / 2 - 6, (h - 74) / 2) : Math.min(w / 2 - 6, h / 2 - 8)) / RIM; ox = w / 2; oy = tall ? h - RIM * px - 10 : h / 2; const c = document.createElement('canvas'), d = host.dpr; c.width = Math.ceil((RIM * 2 + 2) * px * d); c.height = c.width; const g = c.getContext('2d'); g.scale(d, d); g.translate((RIM + 1) * px, (RIM + 1) * px); drawBoard(g, px, C.theme() === 'dark'); bed = c; art = [disc(px, 0, d), disc(px, 1, d)]; dirty = true;
    }

    // ---------------------------------------------------------------- turns
    function deal() { s = D.board(); V.length = 0; left = alone() ? [SOLO, 0] : [EACH, EACH]; side = alone() ? 0 : first; note = null; next(); }
    function next() {
      aim = null; press = null; keys = false; shot = null; dirty = true; if (alone()) { if (!left[0]) return finish(); } else if (!left[0] && !left[1]) return tally(); else if (!left[side]) side = 1 - side;
      if (!clearSpot(turn)) turn = 0; phase = bot() ? 'think' : 'aim'; if (bot()) { plan = { it: D.think(s, 1, mode, left[1] - 1, left[0], r), at: turn, t: 0, c: null }; } remember(); tell();
    }
    function remember() { snap = { mode, n: s.n, x: [...s.x.slice(0, s.n)].map(v => +v.toFixed(5)), y: [...s.y.slice(0, s.n)].map(v => +v.toFixed(5)), who: [...s.who.slice(0, s.n)], at: [...s.at.slice(0, s.n)], twenties: [...s.twenties], left: [...left], score: [...score], round, first, side, solo, counted: phase === 'count', v: V.map(v => [+(v.to ? v.to[0] : v.x).toFixed(3), +(v.to ? v.to[1] : v.y).toFixed(3), +v.rot.toFixed(2)]) }; }
    // the nearest place on the line where a disc fits
    function clearSpot(q) { for (let k = 0; k <= 60; k++) for (const e of k ? [k, -k] : [0]) { const u = q + e / 30; if (Math.abs(u) > 1) continue; const [x, y] = D.spot(side, u); if (D.free(s, x, y)) { turn = u; return true; } } return false; }
    const theirs = () => { let n = 0; for (let i = 0; i < s.n; i++) if (s.at[i] === D.ON && s.who[i] !== side) n++; return n; };
    function tell(what) {
      const mine = people() ? `${cap(who(side))}’s turn` : 'Your turn', foe = theirs();
      tellScore();
      if (phase === 'aim') host.say(`${what ? what + ' ' : ''}${alone() ? `${left[0] === SOLO ? 'Twelve discs, one hole.' : `${cap(words(left[0]))} left.`}` : `${mine}. ${foe ? `<span class="muted">Hit ${foe > 1 ? 'one of theirs' : 'their disc'}, or yours comes off.</span>` : '<span class="muted">Nothing of theirs is on the board, so reach the inner circle.</span>'}`}`);
      else if (phase === 'think') host.say(`${what ? what + ' ' : ''}<span class="muted">The box is looking at the board.</span>`);
      host.actions(phase === 'count' ? [{ id: 'next', label: `Round ${round + 1}`, primary: true, press: again }] : []);
    }
    function again() { if (phase !== 'count') return; round++; first = 1 - first; deal(); host.keep(); }

    // ---------------------------------------------------------------- a shot
    function go(turnTo, angle, speed) {
      if (!begun) { begun = true; host.begun(); } const [x, y] = D.spot(side, turnTo); left[side]--; const i = D.shoot(s, side, x, y, angle, speed); V[i] = { x, y, rot: r() * TAU, w: 0, q: 1, lift: 0, to: null }; blow = { x, y, angle, t: 0 }; phase = 'slide'; acc = 0; press = null; aim = null; keys = false; S.wood(0.25 + speed / 220); host.say(''); host.actions([]); dirty = true;
    }
    const heard = (what, i, v, j) => {
      if (what === 'knock') { S.wood(C.clamp(v / 70, 0.12, 1)); const spin = (r() - 0.5) * v * 0.09; V[i].w += spin; V[j].w -= spin; } else if (what === 'peg') { S.rubber(C.clamp(v / 60, 0.15, 0.9)); V[i].w += (r() - 0.5) * v * 0.12; }
      else if (what === 'ditch') { S.thud(0.45 + C.clamp(v / 200, 0, 0.4)); drop(i, v); } else if (what === 'hole') { S.thud(0.4); S.ring(7, 0.7); waving = 1; } else S.tick();
    };
    // a disc that is off goes to lie in the ditch, beside the others
    function drop(i, v = 0) {
      const p = V[i], a0 = Math.atan2(s.y[i], s.x[i]), gap = 0.09; let a = a0; for (let k = 0; k < 70; k++) { a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * gap * 0.5; const x = Math.cos(a) * LIE, y = Math.sin(a) * LIE; if (!V.some((q, j) => j !== i && q && s.at[j] === D.GONE && q.to && Math.hypot(q.to[0] - x, q.to[1] - y) < 2.02 * B.r)) break; }
      p.from = [s.x[i], s.y[i]]; p.to = [Math.cos(a) * LIE, Math.sin(a) * LIE]; p.q = 0; p.lift = v > 1 ? 0 : 1; p.time = v > 1 ? C.clamp(16 / v, 0.12, 0.45) : 0.5; p.w += v * 0.02;
    }
    function keepTwenty(i) { const k = s.who[i], n = V.filter((q, j) => j !== i && s.who[j] === k && s.at[j] === D.KEPT).length, a = (k ? -1 : 1) * Math.PI / 2 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.079, p = V[i]; p.from = [s.x[i], s.y[i]]; p.to = [Math.cos(a) * TOP, Math.sin(a) * TOP]; p.q = 0; p.lift = 1; p.time = 0.75; }
    function rest() {                                                      // everything lies still: what do the rules say?
      const by = side, j = D.judge(s), mineIn = j.twenties.filter(i => s.who[i] === by).length, theirsIn = j.twenties.length - mineIn, reach = !s.had; for (const i of j.out) drop(i); for (const i of j.twenties) keepTwenty(i); let say = '';
      if (alone()) { solo += mineIn; for (let i = 0; i < s.n; i++) if (s.at[i] === D.ON) { s.at[i] = D.GONE; drop(i); } say = mineIn ? C.rng(String(s.n + solo)).pick(['A twenty!', 'In it goes.', 'Right down the middle.']) : ''; if (!mineIn) S.tap(); }
      else if (j.twenties.length) say = mineIn && theirsIn ? 'A twenty for both of you!' : mineIn ? (people() ? `A twenty for ${who(by)}!` : by ? 'The box sinks a twenty.' : 'A twenty!') : (people() ? `That knocked one of ${who(1 - by)}’s in: twenty for them.` : by ? 'The box knocked your disc in: a twenty for you!' : 'You knocked its disc in: a twenty for the box.');
      else if (!j.fair) say = reach ? (by && !people() ? 'The box fell short of the inner circle, so its disc is off.' : 'That didn’t reach the inner circle, so it’s off.') : by && !people() ? 'The box missed, so its disc is off.' : 'That touched none of theirs, so it’s off.';
      if (!j.fair && !(by && !people())) S.bad(); phase = 'tidy'; wait = j.out.length + j.twenties.length || alone() ? 0.7 : 0.25; note = say; if (!alone()) side = 1 - side; tellScore();
    }
    function tellScore() { host.count(alone() ? `${solo} twent${solo === 1 ? 'y' : 'ies'}` : `Rounds: ${who(0)} ${score[0]}, ${people() ? who(1) : 'box'} ${score[1]}`); }
    // the end of a round: what lies where, and who gets the difference
    function tally() {
      const c = D.count(s), d = c[0] - c[1]; phase = 'count'; if (d) score[d > 0 ? 0 : 1]++; const you = people() ? cap(who(0)) : 'You', it = people() ? who(1) : 'the box', to = d > 0 ? 0 : 1; S.ring(d >= 0 || people() ? 4 : -3); remember();
      const text = `${you} ${c[0]}, ${it} ${c[1]}: ${d ? `the round goes to ${people() ? who(to) : to ? 'the box' : 'you'}` : 'a draw, so nobody gets the round'}.`; if (score[0] >= GOAL || score[1] >= GOAL) { phase = 'over'; tellScore(); host.say(text); host.actions([]); const win = score[0] >= GOAL ? 0 : 1; if (people() || !win) S.chime(); else { const b = host.book; b.lost = b.lost || {}; b.lost[mode] = (b.lost[mode] || 0) + 1; S.bad(); } host.over(people() ? { title: `${cap(who(win))} wins`, text: `${cap(words(score[win]))} rounds to ${words(score[1 - win]).replace('no', 'none')}.`, solved: false, again: 'Another match' } : { title: win ? 'The box wins' : 'You win', text: `${cap(words(score[win]))} rounds to ${words(score[1 - win]).replace('no', 'none')}.`, solved: !win, again: 'Another match' }); }
      else { tell(); host.say(text + ' <span class="muted">Three rounds win the match.</span>'); host.keep(); }
    }
    function finish() { phase = 'over'; const b = host.book, was = b.twenties || 0; if (solo > was) b.twenties = solo; S.chime(); host.say(''); host.over({ title: `${cap(words(solo))} twent${solo === 1 ? 'y' : 'ies'}`, text: `Out of twelve. ${solo > was ? (was ? `Your best was ${words(was)}.` : '') : `Your best is ${words(was)}.`}`, solved: false, again: 'Again' }); }

    // ---------------------------------------------------------------- hands
    const inch = p => [(p.x - ox) / px, (p.y - oy) / px], turnAt = (x, y) => C.clamp((side ? Math.atan2(y, x) + Math.PI / 2 : Math.PI / 2 - Math.atan2(y, x)) / D.QUARTER, -1, 1);
    function pull(p) { const dx = press.x - p.x, dy = press.y - p.y, l = Math.hypot(dx, dy); if (l < 9) { aim = null; return; } if (!aim) since = t; const [x, y] = D.spot(side, turn), a = Math.atan2(dy, dx); aim = Math.cos(a) * x + Math.sin(a) * y < -1.5 ? { angle: a, power: C.clamp((l - 9) / longest(), 0, 1) } : null; }

    // ---------------------------------------------------------------- the picture
    function frame(g, dt) {
      dt *= pace; t += dt;
      if (phase === 'slide') {
        acc += dt * 0.9; let top = 0, k = 0; while (acc > 0 && k++ < 4000) { const q = D.step(s, heard); if (!q) { acc = 0; rest(); break; } acc -= q; } for (let i = 0; i < s.n; i++) if (s.at[i] === D.ON) top += Math.hypot(s.vx[i], s.vy[i]); S.slide(phase === 'slide' ? top / 130 : 0);
        for (let i = 0; i < s.n; i++) if (s.at[i] === D.ON || s.at[i] === D.HOLE) { V[i].x = s.x[i]; V[i].y = s.y[i]; }
      } else if (phase === 'tidy') { if ((wait -= dt) <= 0) { const n = note; note = null; next(); if (n && (phase === 'aim' || phase === 'think')) tell(n); host.keep(); } }
      else if (phase === 'think') think(dt);
      let moving = phase === 'slide' || phase === 'tidy' || phase === 'think' || !!aim || !!blow || waving > 0; for (let i = 0; i < V.length; i++) { const v = V[i]; if (!v) continue; if (Math.abs(v.w) > 0.02) { v.rot += v.w * dt; v.w *= Math.exp(-2.2 * dt); moving = true; } if (v.to && v.q < 1) { v.q = Math.min(1, v.q + dt / v.time); const e = v.lift ? v.q * v.q * (3 - 2 * v.q) : 1 - (1 - v.q) * (1 - v.q); v.x = v.from[0] + (v.to[0] - v.from[0]) * e; v.y = v.from[1] + (v.to[1] - v.from[1]) * e; moving = true; } }
      if (!moving && !dirty) return; dirty = false; const night = C.theme() === 'dark'; g.clearRect(0, 0, w, h); g.drawImage(bed, X(-RIM - 1), Y(-RIM - 1), bed.width / host.dpr, bed.height / host.dpr);
      if (phase === 'aim') { const a = side ? -Math.PI / 2 : Math.PI / 2; g.strokeStyle = night ? 'rgba(255,214,130,0.5)' : 'rgba(255,236,170,0.75)'; g.lineWidth = 1.25 * px; g.lineCap = 'round'; g.globalAlpha = 0.5; g.beginPath(); g.arc(ox, oy, B.line * px, a - D.QUARTER, a + D.QUARTER); g.stroke(); g.globalAlpha = 1; g.lineCap = 'butt'; }
      if (waving > 0) { waving = Math.max(0, waving - dt * 1.3); g.strokeStyle = `rgba(255,214,110,${waving})`; g.lineWidth = 3; g.beginPath(); g.arc(ox, oy, px * (0.8 + 2.6 * (1 - waving)), 0, TAU); g.stroke(); }
      const order = V.map((v, i) => i).filter(i => V[i]).sort((a, b) => (V[a].q < 1) - (V[b].q < 1)); for (const i of order) { const v = V[i], a = s.at[i], up = v.to && v.q < 1 && v.lift ? Math.sin(v.q * Math.PI) : 0, low = a === D.HOLE ? 0.22 : a === D.GONE && !(v.lift && v.q < 0.6) ? 0.24 * Math.min(1, v.q * 1.4) : 0; drawDisc(g, art[s.who[i]], X(v.x), Y(v.y), v.rot, (a === D.HOLE ? 0.96 : 1) + 0.3 * up, low, up); }
      for (const k of [0, 1]) { const n = left[k] - (phase === 'aim' && k === side || phase === 'think' && k === side ? 1 : 0); for (let q = 0; q < n; q++) { const x = w - (0.95 + 1.38 * (q % 4)) * px - 6, y = k ? 52 + (0.75 + 1.38 * Math.floor(q / 4)) * px : h - (0.85 + 1.38 * Math.floor(q / 4)) * px - 4; drawDisc(g, art[k], x, y, q * 1.7 + k, 1); } }
      if (phase === 'aim' || phase === 'think') hold(g); if (blow) { blow.t += dt / 0.16; const q = blow.t; if (q >= 1.8) blow = null; else cue(g, X(blow.x), Y(blow.y), blow.angle, px, Math.max(-0.4, 0.5 - q * 2), C.clamp(1.8 - q, 0, 1)); }
      if (phase === 'count' || phase === 'over' && !alone()) { g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < s.n; i++) { const a = s.at[i]; if (a !== D.ON && a !== D.KEPT) continue; const v = V[i], n = a === D.KEPT ? 20 : D.worth(Math.hypot(s.x[i], s.y[i])); g.font = `800 ${0.82 * px}px Recursive, system-ui, sans-serif`; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3; g.strokeText(n, X(v.x), Y(v.y) + 1); g.fillStyle = '#fff'; g.fillText(n, X(v.x), Y(v.y) + 1); } }
    }
    // the disc about to be shot, and how
    function hold(g) {
      const q = phase === 'think' ? plan.at : turn, [x, y] = D.spot(side, q), a = phase === 'think' ? plan.aim : aim && { ...aim, angle: aim.angle + sway() }; if (a) {
        const reach = 5.2, n = 9; for (let k = 1; k <= n; k++) { const d = B.r + 0.45 + k / n * reach; g.fillStyle = `rgba(48,24,6,${0.75 * (1 - k / (n + 1))})`; g.beginPath(); g.arc(X(x + Math.cos(a.angle) * d), Y(y + Math.sin(a.angle) * d), Math.max(1.3, 0.1 * px), 0, TAU); g.fill(); }
        cue(g, X(x), Y(y), a.angle, px, 0.12 + a.power * 4.2, a.al == null ? 1 : a.al);
      }
      drawDisc(g, art[side], X(x), Y(y), 0.4 + q, 1, 0, a ? 0 : 0.18 + (host.reduced ? 0 : 0.06 * Math.sin(t * 3)));
      if (a && phase === 'aim') { const R = (B.r + 0.42) * px, s0 = -Math.PI * 0.75; g.lineCap = 'round'; g.lineWidth = Math.max(3, 0.2 * px); g.strokeStyle = 'rgba(30,14,2,0.35)'; g.beginPath(); g.arc(X(x), Y(y), R, s0, s0 + TAU * 0.75); g.stroke(); g.strokeStyle = a.power > 0.99 ? '#ff8a5c' : '#ffd873'; g.beginPath(); g.arc(X(x), Y(y), R, s0, s0 + TAU * 0.75 * Math.max(0.02, a.power)); g.stroke(); g.lineCap = 'butt'; }
    }
    // the box: thinks a few milliseconds a frame, then takes its cue
    function think(dt) {
      const p = plan; p.t += dt; if (!p.c) { const t0 = performance.now(); do { const n = p.it.next(); if (n.done) { p.c = n.value; const a = Math.atan2(p.c.y, p.c.x); p.turn = C.clamp((a + Math.PI / 2) / D.QUARTER, -1, 1); p.t0 = p.t; p.h = D.hand(p.c, mode, r); p.away = p.at; break; } } while (performance.now() - t0 < 7 * pace); if (!p.c) { if (!host.reduced) p.at = C.clamp(turn + 0.18 * Math.sin(p.t * 1.3), -1, 1); if (!D.free(s, ...D.spot(1, p.at))) p.at = turn; return; } }
      const e = C.smoothstep(0, 0.55, p.t - p.t0); p.at = p.away + (p.turn - p.away) * e; const u = p.t - p.t0 - 0.55; if (u < 0) return; const power = Math.pow(C.clamp((p.h.speed - 20) / 130, 0, 1), 1 / 1.6), sway = host.reduced ? 0 : 0.05 * Math.sin(u * 7) * (1 - C.smoothstep(0, 0.75, u)); p.aim = { angle: p.h.angle + sway, power: power * C.smoothstep(0.15, 0.85, u), al: C.clamp(u * 5, 0, 1) }; if (u > 1.05) { turn = p.turn; const h1 = p.h; plan = null; go(turn, h1.angle, h1.speed); }
    }

    return {
      start(level, seed) { mode = level; r = C.rng('crokinole:' + seed); score = [0, 0]; round = 1; first = 0; solo = 0; turn = 0; begun = false; deal(); },
      save: () => snap,
      load(q) {
        if (!q || q.n > 24 || q.x.length !== q.n || (host.book.level || '') !== q.mode) return false; mode = q.mode; r = C.rng(); s = D.board(); s.n = q.n; for (let i = 0; i < q.n; i++) { s.x[i] = q.x[i]; s.y[i] = q.y[i]; s.who[i] = q.who[i]; s.at[i] = q.at[i]; V[i] = { x: q.v[i][0], y: q.v[i][1], rot: q.v[i][2], w: 0, q: 1, lift: 0, to: s.at[i] === D.GONE || s.at[i] === D.KEPT ? [q.v[i][0], q.v[i][1]] : null }; } V.length = q.n; s.twenties[0] = q.twenties[0]; s.twenties[1] = q.twenties[1]; left = [...q.left]; score = [...q.score]; round = q.round; first = q.first; side = q.side; solo = q.solo; begun = true;
        if (q.counted) { phase = 'count'; snap = q; tell(); host.say('The round is over. <span class="muted">Three rounds win the match.</span>'); } else next();
      },
      resize: lay, theme: lay, frame,
      hover(p) { if (phase !== 'aim' || !p) { host.canvas.style.cursor = 'default'; return; } const [x, y] = inch(p), [a, b] = D.spot(side, turn); host.canvas.style.cursor = Math.hypot(x - a, y - b) < 1.3 ? 'grab' : onLine(x, y) ? 'pointer' : 'default'; },
      down(p) { if (phase === 'count') { return; } if (phase !== 'aim' || p.right) return; const [x, y] = inch(p), [a, b] = D.spot(side, turn), near = Math.hypot(x - a, y - b) * px < Math.max(1.25 * px, p.touch ? 30 : 18); keys = false; press = { x: p.x, y: p.y, slide: !near && onLine(x, y) }; if (press.slide) { clearSpot(turnAt(x, y)); S.tick(); } dirty = true; },
      move(p) { if (!press || phase !== 'aim') return; if (press.slide) { const [x, y] = inch(p); clearSpot(turnAt(x, y)); } else pull(p); dirty = true; },
      up(p) { if (!press || phase !== 'aim') return; const sl = press.slide; if (!sl) pull(p); press = null; dirty = true; if (!sl && aim && !p.cancel && aim.power > 0.02) go(turn, aim.angle + sway(), speedOf(aim.power)); else aim = null; },
      key(e) {
        if (phase === 'count' && (e.key === 'Enter' || e.key === ' ')) { again(); return true; } if (phase !== 'aim') return false; const k = e.key.toLowerCase(), fine = e.shiftKey ? 0.25 : 1; if (k === 'escape' && (aim || press)) { aim = null; press = null; keys = false; dirty = true; return true; }
        if (!/^(arrowleft|arrowright|arrowup|arrowdown|a|d|enter| )$/.test(k)) return false; if (!keys) { const [x, y] = D.spot(side, turn); keys = true; since = t; aim = { angle: Math.atan2(-y, -x), power: 0.3 }; if (k !== 'a' && k !== 'd') { dirty = true; return true; } }
        if (k === 'arrowleft' || k === 'arrowright') aim.angle += (k === 'arrowleft' ? -1 : 1) * 0.02 * fine; else if (k === 'arrowup' || k === 'arrowdown') aim.power = C.clamp(aim.power + (k === 'arrowup' ? 1 : -1) * 0.02 * fine, 0.03, 1); else if (k === 'a' || k === 'd') { const at = D.spot(side, turn), away = aim.angle - Math.atan2(-at[1], -at[0]); clearSpot(C.clamp(turn + (k === 'a' ? -1 : 1) * 0.06 * fine, -1, 1)); const b = D.spot(side, turn); aim.angle = Math.atan2(-b[1], -b[0]) + away; } else { const a = aim; go(turn, a.angle + sway(), speedOf(a.power)); } dirty = true; return true;
      },
      close() { S.slide(0); }, set calm(v) { calm = v; }, set pace(v) { pace = v; }, get s() { return s; }, get phase() { return phase; }, get left() { return left; }, get score() { return score; }, get side() { return side; }, get turn() { return turn; }, get aim() { return aim; }, get solo() { return solo; }, where: (q = turn) => { const [x, y] = D.spot(side, q); return [X(x), Y(y)]; }, get px() { return px; }, get mid() { return [ox, oy]; }, longest, again, get V() { return V; },
    };
    function onLine(x, y) { const d = Math.hypot(x, y); return d > 10.7 && d < 17.6 && Math.abs(side ? Math.atan2(y, x) + Math.PI / 2 : Math.PI / 2 - Math.atan2(y, x)) < D.QUARTER * 1.12; }
  }

  // its picture in the box: a corner of the board, and one disc on its way in
  let small = null, smallAt = 0;
  function icon(g, w, h, t) {
    const px = h / 13.4, d = Math.min(2, window.devicePixelRatio || 1); if (!small || smallAt !== w) { smallAt = w; const c = document.createElement('canvas'); c.width = w * d; c.height = h * d; const q = c.getContext('2d'); q.scale(d, d); q.translate(w * 0.42, h * 0.3); drawBoard(q, px, false); small = { c, a: [disc(px, 0, d), disc(px, 1, d)] }; }
    g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 8); g.clip(); g.drawImage(small.c, 0, 0, w, h); const X = x => w * 0.42 + x * px, Y = y => h * 0.3 + y * px; for (const [k, x, y] of [[1, 5.4, 2.6], [1, -5.2, 3.1], [0, 2.1, 5.3]]) drawDisc(g, small.a[k], X(x), Y(y), x);
    const q = t % 2.6, u = Math.min(1, q / 1.1), e = t ? 1 - (1 - u) * (1 - u) : 0, x0 = -2.2, y0 = 8.1; drawDisc(g, small.a[0], X(x0 * (1 - e)), Y(y0 * (1 - e)), e * 2, u === 1 ? 0.95 : 1, u === 1 ? 0.2 : 0); g.restore();
  }

  G.add({
    id: 'crokinole', name: 'Crokinole', line: 'Shoot discs at the hole, and your opponent’s off the board.', icon, open, timed: false, newLabel: 'A new match', newTitle: 'Who you play', label: 'A round crokinole board. A and D move your disc along the line, the arrow keys aim and set the force, Enter shoots.',
    levels: [{ id: 'gentle', name: 'Gentle', about: 'the box misses a lot' }, { id: 'steady', name: 'Steady', about: 'an even match' }, { id: 'sharp', name: 'Sharp', about: 'thinks twice, rarely misses' }, { id: 'two', name: 'Two people', about: 'taking turns' }, { id: 'solo', name: 'Twenties', about: 'twelve discs, just the hole' }],
    tally: (b, id) => id === 'two' ? '' : id === 'solo' ? (b.twenties ? `best: ${b.twenties} of 12` : '') : (b.done || {})[id] || (b.lost || {})[id] ? `won ${(b.done || {})[id] || 0}, lost ${(b.lost || {})[id] || 0}` : '',
    record: b => { const n = Object.values(b.done || {}).reduce((a, x) => a + x, 0), l = Object.values(b.lost || {}).reduce((a, x) => a + x, 0); return n + l ? `won ${n} of ${n + l}` : b.twenties ? `${b.twenties} twenties of 12` : ''; },
    goal: '<p>Pull the cue back from your disc, aim, and let go.</p>',
    rules: `<p>The hole in the middle is worth 20, the rings around it 15, 10 and 5. A disc that touches a line gets the smaller number, and one that touches the outer line comes off.</p><p>If they have a disc on the board, you must hit one, straight or by way of another. If they have none, your disc must reach the inner circle. Otherwise it comes off.</p><p>After eight discs each, whoever has more points wins the round. Three rounds win the match.</p><p>To shoot from another place, press on your part of the outer line first. And don’t hold the cue too long: nobody’s hand gets steadier by waiting.</p><p class="muted small">Keys: <kbd>A</kbd> and <kbd>D</kbd> move the disc, arrows aim and set the force (finer with <kbd>Shift</kbd>), <kbd>Enter</kbd> shoots.</p>`,
    notes: `<h2>The board, and who plays on it</h2><p>Crokinole comes from Canada: the oldest known board was made in Ontario in 1876. This one has the measures of a real board, 26 inches across with eight rubber-covered pegs, and the discs slow down, knock and bounce by the ordinary laws of motion, a tenth of an inch at a time. A slow disc drops into the hole, a fast one jumps it.</p><p>The box plays by trying things out. Before each shot it plays a few hundred on a board in its head, keeps the best and plays those again with a slightly unsteady hand, because a shot that only works when everything is perfect isn’t a good shot. Then it takes its cue, and its hand really is unsteady: of its open shots at the hole, Gentle makes about one in three, Steady one in two, Sharp three in four.</p>`,
  });
})();
