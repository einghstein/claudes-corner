/* Train — the puzzle behind Clockwork: gears on pegs. One unit is the width of half a tooth pitch or so: a gear with T teeth
   has a radius of T units, and two gears mesh when their pegs are Ta + Tb apart. If they are nearer than that, or only a
   little farther, their teeth clash. Peg 0 carries the spring, the next ones the wonders; the rest are free.
   A plate: { W, H, x, y, fixed: teeth or 0, want: 1 clockwise, -1 the other way, 0 free, tray: { teeth: how many }, answer }.
   Exposes window.Train. */
(function () {
  'use strict';
  const C = window.Corner;
  const KINDS = [8, 12, 16, 20, 24], SPRING = 12, WONDER = 20, NEAR = 0.3, ROOM = 3.4;                    // ROOM: tips that must not touch
  // luck: how often somebody who only ever adds a gear that turns, any one, would end up with a running clock; back: how often
  // a figure would go backwards on the way; idle: how many of the gears aren't needed to get to a figure and can hang on anywhere;
  // most: of one size, sorts: how many sizes at least
  const SIZES = {
    watch: { W: 128, H: 92, gears: [4, 4], idle: [0, 2], wonders: 1, back: 0.3, spare: [11, 15], kinds: [8, 12, 16, 20], luck: [0.04, 0.16], most: 2, sorts: 3, look: 90 },
    mantel: { W: 168, H: 116, gears: [6, 6], idle: [0, 2], wonders: 2, back: 0.45, spare: [15, 20], kinds: [8, 12, 16, 20, 24], luck: [0.004, 0.03], most: 3, sorts: 4, look: 30 },
    tower: { W: 208, H: 142, gears: [8, 9], idle: [0, 2], wonders: 3, back: 0.5, spare: [21, 27], kinds: [8, 12, 16, 20, 24], luck: [0, 0.004], most: 3, sorts: 4, look: 13 },
  };
  const MESH = 1, CLASH = 2, FREE = 0;
  function meet(d, a, b) { const s = a + b, e = d - s; return Math.abs(e) <= NEAR ? MESH : e < ROOM ? CLASH : FREE; }

  // ------------------------------------------------------------------ what turns, and which way
  // on: teeth on every peg (0: none). Gives { turn: +1, -1 or 0 for every peg, jam: two pegs that fight, or null, links }
  function run(p, on) {
    const n = p.x.length, turn = new Int8Array(n), from = new Int16Array(n).fill(-1), queue = [0]; let jam = null; turn[0] = 1;
    while (queue.length) { const i = queue.shift(); for (let j = 0; j < n; j++) if (j !== i && on[j] && meet(p.d[i][j], on[i], on[j]) === MESH) { if (!turn[j]) { turn[j] = -turn[i]; from[j] = i; queue.push(j); } else if (turn[j] === turn[i] && !jam) jam = [i, j]; } }
    return { turn, from, jam };
  }
  // the plate has a raised edge: no gear can hang out over it
  const inside = (p, i, t) => Math.min(p.x[i], p.y[i], p.W - p.x[i], p.H - p.y[i]) > t + 2.5;
  const fits = (p, on, peg, t) => { if (!inside(p, peg, t)) return false; for (let j = 0; j < on.length; j++) if (j !== peg && on[j] && meet(p.d[peg][j], t, on[j]) === CLASH) return false; return true; };
  const left = (p, on) => { const l = { ...p.tray }; for (let j = 0; j < on.length; j++) if (on[j] && !p.fixed[j]) l[on[j]]--; return l; };
  // is it finished? every wonder turns its own way, nothing jams, nothing is left over
  function done(p, on) { const r = run(p, on); return !r.jam && Object.values(left(p, on)).every(k => k === 0) && on.every((t, i) => !t || r.turn[i]) && p.want.every((w, i) => !w || r.turn[i] === w); }

  // Everything that can still become of a plate by adding gears that turn: { luck, back, way (one finished plate, or null), states,
  // over (it was too much to look at) }. First: stop at the first way.
  // It keeps counts for every peg and size (code: peg * 5 + size): how many gears it would clash with, and how many that turn
  // it would catch on. Putting a gear on or taking it off changes only a few of them.
  function solve(p, start = p.fixed, limit = 9000, first = false) {
    const n = p.x.length, m = n * 5, rest = left(p, start), tray = KINDS.map(t => rest[t] || 0), on = new Int8Array(n).fill(-1), turn = new Int8Array(n), clash = new Int8Array(m), touch = new Int8Array(m), seen = new Map(), lit = []; let states = 0, over = false, way = null, back = 0;
    const rel = p.rel || (p.rel = Array.from({ length: m }, (_, q) => { const i = Math.floor(q / 5), l = [[], [], []]; for (let j = 0; j < n; j++) if (j !== i) for (let c = 0; c < 5; c++) l[meet(p.d[i][j], KINDS[q % 5], KINDS[c])].push(j * 5 + c); return [l[MESH], l[CLASH]]; }));
    const put = (i, c, by) => { on[i] = by > 0 ? c : -1; for (const q of rel[i * 5 + c][1]) clash[q] += by; };
    // peg i begins to turn, and so does everything it touches; false if two of them push against each other
    const drive = (i, dir) => { const from = lit.length; let fine = true; turn[i] = dir; lit.push(i); for (let k = from; k < lit.length; k++) { const a = lit[k]; for (const q of rel[a * 5 + on[a]][0]) { touch[q]++; const j = Math.floor(q / 5); if (on[j] !== q % 5) continue; if (!turn[j]) { turn[j] = -turn[a]; lit.push(j); } else if (turn[j] === turn[a]) fine = false; } } return fine; };
    const still = from => { while (lit.length > from) { const a = lit.pop(); turn[a] = 0; for (const q of rel[a * 5 + on[a]][0]) touch[q]--; } };
    // gives the luck from here, or -1 if it jams (nobody would leave it like that); leaves how often something goes backwards in back
    const grow = (k, key, fine) => {
      if (++states > limit) { over = true; return 0; } const end = (luck, b) => { seen.set(key, [luck, b]); back = b; return luck; };
      if (!fine) return end(-1, 0); let wrong = false, good = true; for (let i = 0; i < n; i++) if (p.want[i] && turn[i] !== p.want[i]) { good = false; if (turn[i]) wrong = true; }
      if (!k) { for (let i = 0; i < n && good; i++) if (on[i] >= 0 && !turn[i]) good = false; if (good && !way) way = Array.from(on, c => c < 0 ? 0 : KINDS[c]); return end(good ? 1 : 0, wrong ? 1 : 0); }
      let ways = 0, luck = 0, b = 0; for (let v = 0; v < m; v++) {
        const c = v % 5; if (!touch[v] || clash[v] || !tray[c]) continue; const i = (v - c) / 5; if (on[i] >= 0) continue; const next = mix(key, v), old = seen.get(next); let q;
        if (old) { q = old[0]; back = old[1]; } else { const from = lit.length; let dir = 0; put(i, c, 1); tray[c]--; for (const u of rel[v][0]) { const j = Math.floor(u / 5); if (on[j] === u % 5 && turn[j]) { dir = -turn[j]; break; } } q = grow(k - 1, next, drive(i, dir)); still(from); put(i, c, -1); tray[c]++; if (over || first && way) return 0; }
        if (q >= 0) { ways++; luck += q; b += back; }
      }
      return end(ways ? luck / ways : 0, wrong ? 1 : ways ? b / ways : 0);
    };
    for (let v = 0; v < m; v++) if (!inside(p, Math.floor(v / 5), KINDS[v % 5])) clash[v] = 1; start.forEach((t, i) => { if (t) put(i, KINDS.indexOf(t), 1); }); const luck = grow(tray.reduce((a, b) => a + b, 0), 0, drive(0, 1)); return { luck, back, way, states, over };
  }
  // the same gears on the same pegs give the same number, in whatever order they came
  const SALT = Array.from({ length: 400 }, (_, i) => { const r = C.rng('salt' + i); return r.int(0, 2 ** 26 - 1) * 2 ** 26 + r.int(0, 2 ** 26 - 1); }), mix = (key, v) => (key + SALT[v]) % 4503599627370449;       // a prime below 2^52, so the sums stay exact
  // What to do next, wherever somebody is: { add: [peg, teeth] }, or { away: [pegs] } if it can't be finished like this
  function hint(p, on) {
    const way = q => { const s = solve(p, q, 30000, true); return s.way; }, mine = on.map((t, i) => t && !p.fixed[i] ? i : -1).filter(i => i >= 0), w = way(on);
    if (w) { const r = run(p, on), l = w.map((t, i) => t && !on[i] ? i : -1).filter(i => i >= 0), i = l.find(i => on.some((o, j) => o && r.turn[j] && meet(p.d[i][j], w[i], o) === MESH)); return i == null ? null : { add: [i, w[i]] }; }
    for (const a of mine) { const q = on.slice(); q[a] = 0; if (way(q)) return { away: [a] }; }
    for (const a of mine) for (const b of mine) if (a < b) { const q = on.slice(); q[a] = q[b] = 0; if (way(q)) return { away: [a, b] }; }
    return { away: mine.filter(i => p.answer[i] !== on[i]) };
  }

  // ------------------------------------------------------------------ making one
  // The pegs sit on a honeycomb, 16 units apart. That way the five sizes always meet in the same ways: 8 and 8 on neighbours,
  // 12 and 16 or 8 and 20 one row over (27.7, near enough to 28), 16 and 16, 12 and 20 or 8 and 24 two pegs apart, 24 and 24 three.
  const STEP = 16, ROW = STEP * Math.sqrt(3) / 2;
  // the honeycomb of one size of plate: where pegs can be, and for each spot the ones at a distance where two gears can meet
  const boards = {};
  function board(size) {
    if (boards[size]) return boards[size]; const { W, H } = SIZES[size], spots = [], ox = (W - Math.floor((W - 20) / STEP) * STEP) / 2, oy = (H - Math.floor((H - 20) / ROW) * ROW) / 2;
    for (let j = 0, y = oy; y < H - 9; y += ROW, j++) for (let x = ox - (j % 2) * STEP / 2; x < W - 9; x += STEP) if (x > 9) spots.push([x, y]);
    const sums = [...new Set(KINDS.flatMap(a => KINDS.map(b => a + b)))], rings = spots.map(([x, y]) => Object.fromEntries(sums.map(s => [s, spots.map(([u, v], j) => Math.abs(Math.hypot(u - x, v - y) - s) <= NEAR ? j : -1).filter(j => j >= 0)]))); return boards[size] = { spots, rings };
  }
  function attempt(size, r, dir) {
    const S = SIZES[size], { W, H } = S, { spots, rings } = board(size), all = r.int(S.gears[0], S.gears[1]), k = Math.max(S.wonders, all - r.int(S.idle[0], S.idle[1]));
    const P = [], used = new Set(), put = (i, t, want, up) => { used.add(i); P.push({ i, x: spots[i][0], y: spots[i][1], t, want, up }); return P.length - 1; }, inside = (i, t) => { const [x, y] = spots[i]; return x > t + 2.5 && y > t + 2.5 && x < W - t - 2.5 && y < H - t - 2.5; }, any = Array.from({ length: spots.length }, (_, i) => i);
    const first = any.filter(i => inside(i, SPRING) && spots[i][0] < W * 0.24); put(r.pick(first), SPRING, 0, -1);
    // a tree of gears: from the spring to the first wonder, and from somewhere on the way to the next. A dead end only costs
    // the way to that wonder, not the whole plate
    const share = new Array(S.wonders).fill(1); for (let i = S.wonders; i < k; i++) share[r.int(0, S.wonders - 1)]++; const sign = i => { let s = 1; while (P[i].up >= 0) { s = -s; i = P[i].up; } return s; }, tray = [], count = {}, back = (n, m) => { while (P.length > n) used.delete(P.pop().i); while (tray.length > m) count[tray.pop().t]--; };
    const next = (from, t, want) => { const l = rings[P[from].i][P[from].t + t].filter(i => !used.has(i) && inside(i, t) && P.every((q, j) => j === from || meet(Math.hypot(q.x - spots[i][0], q.y - spots[i][1]), q.t, t) === FREE)); return l.length ? put(r.pick(l), t, want, from) : -1; };
    const gear = (from, sizes) => { for (const t of r.shuffle(sizes)) { if ((count[t] || 0) >= S.most) continue; const i = next(from, t, 0); if (i >= 0) { count[t] = (count[t] || 0) + 1; tray.push({ i, t }); return i; } } return -1; };
    const way = w => { let at = w ? (r.chance(0.2) ? 0 : r.pick(tray).i) : 0; for (let i = 0; i < share[w]; i++) if ((at = gear(at, i === share[w] - 1 ? [8, 12] : S.kinds.slice())) < 0) return false; return next(at, WONDER, 1) >= 0; };        // only an 8 or a 12 can turn a wonder
    const again = (tries, f) => { const n = P.length, m = tray.length; for (let j = 0; j < tries; j++) { if (f()) return true; back(n, m); } return false; };
    for (let w = 0; w < S.wonders; w++) if (!again(25, () => way(w))) return null;
    // which way they go should be as open as it can be: one figure either way as often, two or three not all the same way
    const ways = P.map((q, i) => q.want ? sign(i) : 0).filter(v => v); if (S.wonders < 2 ? ways[0] !== dir : new Set(ways).size < 2 && r.chance(0.85)) return null;
    for (let i = k; i < all; i++) if (!again(8, () => gear(r.int(0, P.length - 1), S.kinds.slice()) >= 0)) return null;
    // two of one size that can meet each other: without such a pair every way there has the same direction
    if (Object.values(count).filter(c => c).length < S.sorts || ![8, 16, 24].some(t => count[t] > 1)) return null;
    // a false trail to every figure: pegs for another way there, with gears from the same tray, that turns it round backwards
    const trail = w => {
      const chain = []; for (let i = P[w].up; i > 0; i = P[i].up) chain.unshift(P[i]); const keep = chain.slice(0, r.int(0, chain.length - 1)), on = [P[0], ...P.filter(q => q.want), ...keep], free = { ...count }, spare = []; for (const q of keep) free[q.t]--; let at = keep[keep.length - 1] || P[0], s = keep.length % 2 ? -1 : 1;
      for (let j = 0; j < 5; j++) {
        let hit = null; for (const t of r.shuffle(S.kinds.filter(t => free[t] > 0))) { const l = rings[at.i][at.t + t].filter(i => inside(i, t) && on.every(q => q === at || q.i !== i && (q === P[w] ? meet(Math.hypot(q.x - spots[i][0], q.y - spots[i][1]), q.t, t) !== CLASH : meet(Math.hypot(q.x - spots[i][0], q.y - spots[i][1]), q.t, t) === FREE))); if (l.length) { const i = r.pick(l); hit = { i, t, x: spots[i][0], y: spots[i][1] }; break; } }
        if (!hit) return false; free[hit.t]--; on.push(hit); if (!used.has(hit.i)) spare.push(hit.i); at = hit; s = -s; if (meet(Math.hypot(P[w].x - hit.x, P[w].y - hit.y), WONDER, hit.t) === MESH) { if (s !== sign(w)) return false; for (const i of spare) put(i, 0, 0, -2); return true; }
      } return false;
    }, real = P.length; let trails = 0; for (let w = 1; w < real; w++) if (P[w].want) for (let j = 0; j < 40; j++) if (trail(w)) { trails++; break; } if (!trails) return null;
    // and pegs that lead somewhere else, or nowhere
    const more = Math.max(3, r.int(S.spare[0], S.spare[1]) - (P.length - real)); let far = r.shuffle(any.filter(i => !used.has(i) && inside(i, 8) && P.every(q => !q.want && q.up >= 0 || meet(Math.hypot(q.x - spots[i][0], q.y - spots[i][1]), q.t, 8) !== CLASH))); for (const i of far.slice(0, more)) put(i, 0, 0, -2);
    // spring, wonders, and then the free pegs in any order
    const signs = P.map((q, i) => q.want ? sign(i) : 0), order = [0, ...P.map((q, i) => q.want ? i : -1).filter(i => i > 0), ...r.shuffle(P.map((q, i) => i && !q.want ? i : -1).filter(i => i >= 0))], Q = order.map(i => P[i]);
    const p = { W, H, x: Q.map(q => q.x), y: Q.map(q => q.y), fixed: Q.map((q, i) => !i ? SPRING : q.want ? WONDER : 0), want: order.map(i => signs[i]), tray: {}, answer: Q.map(q => q.t) }; for (const { t } of tray) p.tray[t] = (p.tray[t] || 0) + 1; p.d = Q.map(a => Q.map(b => Math.hypot(a.x - b.x, a.y - b.y))); return p;
  }
  function make(seed, size, salt = '') {
    const S = SIZES[size], r = C.rng(`clockwork:${size}:${seed}${salt}`), [lo, hi] = S.luck, dir = r.chance(0.5) ? 1 : -1; let best = null, seen = 0;
    for (let tries = 0; tries < 20000 && seen < S.look; tries++) {
      const p = attempt(size, r, dir); if (!p) continue; seen++; const s = solve(p); if (s.over && size !== 'tower') continue;
      // near the luck it should take, with figures that can go wrong, and gears of different sizes
      const off = s.over ? 0 : s.luck < lo ? 1 + Math.log2(lo / Math.max(s.luck, 1e-4)) : s.luck > hi ? 1 + Math.log2(s.luck / hi) : 0, score = -2 * off + 0.4 * Object.keys(p.tray).length + 3 * Math.min(s.back, S.back) / S.back - (s.over ? 0.3 : 0); if (!best || score > best.score) best = Object.assign(p, { score, luck: s.luck, back: s.back, states: s.states });
    }
    if (!best) return make(seed, size, salt + '+'); delete best.score; return Object.assign(best, { seed, size });
  }

  window.Train = { KINDS, SPRING, WONDER, STEP, SIZES, MESH, CLASH, FREE, meet, run, inside, fits, left, done, solve, hint, make };
})();
