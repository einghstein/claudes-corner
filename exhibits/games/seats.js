/* Seats — the puzzle behind Dinner table. N guests, N chairs round a table, and what the guests wish for.
   A wish is { t, a, b, c, by }: guest a (0 to N - 1) says it; b and c are the guests in it, by is the thing in the room.
   Chairs are numbered clockwise from the one right of the window. A seating is a list: guest -> chair, or -1.
   Everything here is worked out the way a person would: what a wish rules out, who is the only one left for a chair,
   and on the largest table "what if it sat there?". Exposes window.Seats. */
(function () {
  'use strict';
  const C = window.Corner;
  const THINGS = ['window', 'clock', 'door', 'stove'], ALL = ['cat', 'frog', 'snail', 'fish', 'owl', 'fox', 'hedgehog', 'rabbit', 'mouse', 'bear', 'duck', 'mole'];
  const BY = { 6: [0, 1, 2, 2, 3, 0], 8: [0, 1, 1, 2, 2, 3, 3, 0], 10: [0, 1, 1, 1, 2, 2, 3, 3, 3, 0] };      // which of the four things a chair is by
  const dist = (n, x, y) => { const d = Math.abs(x - y); return d < n - d ? d : n - d; };
  // of: whose chairs matter; ok: does it come true with them there
  const two = q => [q.a, q.b], three = q => [q.a, q.b, q.c], others = q => [q.b, q.c];
  const TYPES = {
    by: { of: q => [q.a], ok: (n, q, x) => BY[n][x] === q.by }, notby: { of: q => [q.a], ok: (n, q, x) => BY[n][x] !== q.by },
    next: { of: two, ok: (n, q, x, y) => dist(n, x, y) === 1 }, apart: { of: two, ok: (n, q, x, y) => dist(n, x, y) !== 1 },
    across: { of: two, ok: (n, q, x, y) => dist(n, x, y) === n / 2 }, notacross: { of: two, ok: (n, q, x, y) => dist(n, x, y) !== n / 2 },
    gap: { of: two, ok: (n, q, x, y) => dist(n, x, y) === 2 }, far: { of: two, ok: (n, q, x, y) => dist(n, x, y) > 2 },
    between: { of: three, ok: (n, q, x, y, z) => dist(n, x, y) === 1 && dist(n, x, z) === 1 }, either: { of: three, ok: (n, q, x, y, z) => dist(n, x, y) === 1 || dist(n, x, z) === 1 },
    keep: { of: others, ok: (n, q, x, y) => dist(n, x, y) !== 1 }, match: { of: others, ok: (n, q, x, y) => dist(n, x, y) === 1 },
  };
  // how a level is made: the opening takes so many wishes at once to settle somebody, a later step at most step; w is how often each kind turns up
  const SIZES = {
    six: { n: 6, think: 2, open: [1, 3], step: 2, wishes: [5, 7], tries: 8, w: { by: 5, notby: 3, next: 4, apart: 4, across: 3, notacross: 1, gap: 1, far: 0, between: 2, either: 1.5, keep: 1.5, match: 1 }, most: { by: 2, between: 1, across: 2 } },
    eight: { n: 8, think: 3, open: [3, 4], step: 3, wishes: [8, 10], tries: 6, w: { by: 3, notby: 4, next: 3, apart: 5, across: 2.5, notacross: 2, gap: 2, far: 3, between: 1.5, either: 3, keep: 2.5, match: 1.5 }, most: { by: 2, between: 1, across: 2, gap: 2 } },
    ten: { n: 10, think: 3, open: [4, 5], step: 4, wishes: [10, 13], tries: 4, w: { by: 3, notby: 4, next: 3, apart: 5, across: 2.5, notacross: 2, gap: 2.5, far: 4, between: 1.5, either: 4, keep: 3, match: 2 }, most: { by: 3, between: 1, across: 2, gap: 2 } },
  };
  // the same as bit masks, for speed: NEAR[n][x], the two chairs beside x; FITS[kind][n][x], where the other one may sit
  const NEAR = {}, FITS = {}; for (const n of [6, 8, 10]) { NEAR[n] = Array.from({ length: n }, (_, x) => 1 << (x + 1) % n | 1 << (x + n - 1) % n); for (const t of ['next', 'apart', 'across', 'notacross', 'gap', 'far', 'keep', 'match']) (FITS[t] = FITS[t] || {})[n] = Array.from({ length: n }, (_, x) => { let m = 0; for (let y = 0; y < n; y++) if (y !== x && TYPES[t].ok(n, null, x, y)) m |= 1 << y; return m; }); }
  // could the j-th guest of wish q still sit on x, for all we know of the others?
  function fits(n, q, can, j, x) {
    const F = FITS[q.t]; if (F) return (F[n][x] & can[q.t === 'keep' || q.t === 'match' ? (j ? q.b : q.c) : j ? q.a : q.b]) !== 0; if (q.by != null) return (BY[n][x] === q.by) === (q.t === 'by');
    const N = NEAR[n], X = 1 << x, A = can[q.a], B = can[j === 2 ? q.c : q.b], O = can[j === 2 ? q.b : q.c];       // j is guest a, or one of the two others (B, and O is the third)
    if (q.t === 'between') { const l = 1 << (x + 1) % n, r = 1 << (x + n - 1) % n; if (!j) return (B & l && O & r || B & r && O & l) !== 0; return (A & l && O & 1 << (x + 2) % n || A & r && O & 1 << (x + n - 2) % n) !== 0; }
    if (!j) { let m = N[x] & B; while (m) { const y = m & -m; if (O & ~X & ~y) return true; m ^= y; } m = N[x] & O; while (m) { const z = m & -m; if (B & ~X & ~z) return true; m ^= z; } return false; }
    let m = N[x] & A; while (m) { const a = m & -m; if (O & ~X & ~a) return true; m ^= a; } m = O & ~X; while (m) { const z = m & -m; if (N[31 - Math.clz32(z)] & A & ~X) return true; m ^= z; } return false;
  }
  const LEN = { by: 1, notby: 1, between: 3, either: 3 };

  // ------------------------------------------------------------------ thinking
  const bits = m => { let k = 0; while (m) { m &= m - 1; k++; } return k; }, low = m => 31 - Math.clz32(m & -m);
  // where everybody could still be, and which wishes say so. seat: who sits already (and is right).
  function open(n, wishes, seat) {
    const s = { n, wishes, can: new Int32Array(n), why: new Int32Array(n * n), bad: -1 }; let free = (1 << n) - 1;
    for (let g = 0; g < n; g++) if (seat && seat[g] >= 0) free &= ~(1 << seat[g]);
    for (let g = 0; g < n; g++) s.can[g] = seat && seat[g] >= 0 ? 1 << seat[g] : free;
    return s;
  }
  const fork = s => ({ n: s.n, wishes: s.wishes, can: Int32Array.from(s.can), why: Int32Array.from(s.why), bad: -1 });
  function out(s, g, x, why) { if (!(s.can[g] >> x & 1)) return false; s.can[g] &= ~(1 << x); s.why[g * s.n + x] = why; if (!s.can[g]) { let w = 0; for (let y = 0; y < s.n; y++) w |= s.why[g * s.n + y]; s.bad = w; } return true; }
  // what one wish rules out. all: also while several of its guests are still standing
  function wish(s, i, all) {
    const n = s.n, q = s.wishes[i], T = TYPES[q.t], who = T.of(q), k = who.length, bit = 1 << i; let hit = false;
    if (k === 1) { for (let x = 0; x < n; x++) if (s.can[who[0]] >> x & 1 && !T.ok(n, q, x) && out(s, who[0], x, bit)) hit = true; return hit; }
    if (!all) { let loose = 0; for (const g of who) if (s.can[g] & (s.can[g] - 1)) loose++; if (loose > 1) return false; }
    for (let j = 0; j < k && s.bad < 0; j++) {
      const g = who[j];
      for (let x = 0; x < n; x++) {
        if (!(s.can[g] >> x & 1) || fits(n, q, s.can, j, x)) continue; let w = bit; const at = [0, 0, 0]; at[j] = x;
        const o = who[(j + 1) % k], o2 = k === 3 ? who[(j + 2) % 3] : -1, jo = (j + 1) % k, jo2 = (j + 2) % 3;
        for (let y = 0; y < n; y++) {
          if (y === x) continue; at[jo] = y; const cy = s.can[o] >> y & 1;
          if (k === 2) { if (T.ok(n, q, at[0], at[1])) w |= s.why[o * n + y]; continue; }
          for (let z = 0; z < n; z++) { if (z === x || z === y) continue; at[jo2] = z; if (!T.ok(n, q, at[0], at[1], at[2])) continue; const cz = s.can[o2] >> z & 1, wy = s.why[o * n + y], wz = s.why[o2 * n + z]; w |= cy ? wz : cz ? wy : bits(wy & ~w) <= bits(wz & ~w) ? wy : wz; }
        }
        if (out(s, g, x, w)) hit = true;
        if (s.bad >= 0) return true;
      }
    }
    return hit;
  }
  // a chair has room for one, and one that only one guest can take is that guest's
  function singles(s) {
    const n = s.n; let hit = false;
    for (let g = 0; g < n && s.bad < 0; g++) { const m = s.can[g]; if (!m || m & (m - 1)) continue; const x = low(m); let w = 0; for (let y = 0; y < n; y++) w |= s.why[g * n + y]; for (let o = 0; o < n; o++) if (o !== g && s.can[o] >> x & 1) { out(s, o, x, w); hit = true; if (s.bad >= 0) return true; } }
    for (let x = 0; x < n && s.bad < 0; x++) {
      let g = -1, c = 0; for (let o = 0; o < n; o++) if (s.can[o] >> x & 1) { g = o; c++; } if (c > 1) continue; let w = 0; for (let o = 0; o < n; o++) if (o !== g) w |= s.why[o * n + x]; if (!c) { s.bad = w; return true; }
      if (s.can[g] !== 1 << x) { for (let y = 0; y < n; y++) if (y !== x) out(s, g, y, w | s.why[g * n + y]); hit = true; }
    }
    return hit;
  }
  // two guests who only have the same two chairs, or three with three: nobody else can sit there
  function groups(s) {
    const n = s.n; let hit = false; const loose = []; for (let g = 0; g < n; g++) if (bits(s.can[g]) > 1 && bits(s.can[g]) < 4) loose.push(g);
    const take = l => { let m = 0; for (const g of l) m |= s.can[g]; if (bits(m) !== l.length) return; let w = 0; for (const g of l) for (let x = 0; x < n; x++) if (!(m >> x & 1)) w |= s.why[g * n + x]; for (let o = 0; o < n && s.bad < 0; o++) if (!l.includes(o) && s.can[o] & m) for (let x = 0; x < n && s.bad < 0; x++) if (m >> x & 1 && out(s, o, x, w)) hit = true; };
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) { take([loose[i], loose[j]]); if (s.bad >= 0) return true; for (let k = j + 1; k < loose.length; k++) { take([loose[i], loose[j], loose[k]]); if (s.bad >= 0) return true; } }
    return hit;
  }
  // everything that follows, the simplest first; gives how often it had to use each way of thinking
  function follow(s, think, count, stop) {
    const W = s.wishes.length;
    for (;;) {
      if (s.bad >= 0 || stop && stop(s)) return s; let hit = false;
      for (let i = 0; i < W && s.bad < 0; i++) if (wish(s, i, false)) hit = true; if (s.bad >= 0) return s; if (singles(s)) hit = true; if (hit) { if (count) count[1]++; continue; }
      if (think < 2) return s; for (let i = 0; i < W && s.bad < 0; i++) if (wish(s, i, true)) { hit = true; if (stop) break; } if (hit) { if (count) count[2]++; continue; }
      if (think < 3) return s; if (groups(s)) { if (count) count[3]++; continue; }
      if (think < 4 || solved(s)) return s; if (!whatif(s)) return s; if (count) count[4]++;
    }
  }
  // put somebody somewhere and see it go wrong: the shortest story of all
  function whatif(s) {
    let best = null; const n = s.n;
    for (let g = 0; g < n; g++) if (s.can[g] & (s.can[g] - 1)) for (let x = 0; x < n; x++) if (s.can[g] >> x & 1) { const c = Int32Array.from(s.can); c[g] = 1 << x; if (quick(n, s.wishes, c, 2)) continue; const f = fork(s); f.can[g] = 1 << x; follow(f, 2); if (f.bad >= 0 && (!best || bits(f.bad) < best.k)) best = { g, x, w: f.bad, k: bits(f.bad) }; }
    if (!best) return false; out(s, best.g, best.x, best.w); return true;
  }
  const solved = s => { for (let g = 0; g < s.n; g++) if (!s.can[g] || s.can[g] & (s.can[g] - 1)) return false; return true; };
  // the same without the stories: narrows can down as far as thinking goes; false if nothing is possible
  function quick(n, wishes, can, think) {
    for (;;) {
      let hit = false;
      for (const q of wishes) { const k = LEN[q.t] || 2, third = q.t === 'keep' || q.t === 'match'; for (let j = 0; j < k; j++) { const g = third ? (j ? q.c : q.b) : j ? (j > 1 ? q.c : q.b) : q.a; let m = can[g], left = m; while (m) { const b = m & -m; if (!fits(n, q, can, j, 31 - Math.clz32(b))) left ^= b; m ^= b; } if (left !== can[g]) { if (!left) return false; can[g] = left; hit = true; } } }
      let one = 0, some = 0; for (let g = 0; g < n; g++) { one |= some & can[g]; some |= can[g]; } if (some !== (1 << n) - 1) return false; one = some & ~one;
      for (let g = 0; g < n; g++) { const m = can[g]; if (m & (m - 1)) { const l = m & one; if (l) { if (l & (l - 1)) return false; can[g] = l; hit = true; } } else for (let o = 0; o < n; o++) if (o !== g && can[o] & m) { can[o] &= ~m; if (!can[o]) return false; hit = true; } }
      if (hit) continue; if (think < 3) return true;
      const s = { n, can, why: SPARE, bad: -1 }; if (groups(s)) { if (s.bad >= 0) return false; continue; } if (think < 4) return true;
      for (let g = 0; g < n; g++) if (can[g] & (can[g] - 1)) for (let m = can[g]; m;) { const b = m & -m, c = Int32Array.from(can); m ^= b; c[g] = b; if (!quick(n, wishes, c, 2)) { can[g] ^= b; hit = true; if (!can[g]) return false; } }
      if (!hit) return true;
    }
  }
  const SPARE = new Int32Array(100);
  const start = (n, seat) => open(n, [], seat).can, done = can => { for (let g = 0; g < can.length; g++) if (can[g] & (can[g] - 1)) return false; return true; };
  const works = (n, wishes, think) => { const c = start(n); return quick(n, wishes, c, think) && done(c); };

  // ------------------------------------------------------------------ judging a seating
  // 1 came true, -1 can't any more, 0 nobody knows yet
  function judge(p, i, seat) {
    const n = p.n, q = p.wishes[i], T = TYPES[q.t], who = T.of(q), taken = new Set(seat.filter(x => x >= 0)), at = who.map(g => seat[g]); let yes = false, no = false;
    (function put(j) { if (yes && no) return; if (j === who.length) { if (T.ok(n, q, ...at)) yes = true; else no = true; return; } if (seat[who[j]] >= 0) { put(j + 1); return; } for (let x = 0; x < n; x++) if (!taken.has(x)) { taken.add(x); at[j] = x; put(j + 1); taken.delete(x); } })(0);
    return yes && no ? 0 : yes ? 1 : -1;
  }
  // every seating that fits, counted by trying (up to a limit): what the thinking is held against
  function count(p, limit = 2) {
    const n = p.n, at = new Array(n).fill(-1), used = new Array(n).fill(false), when = Array.from({ length: n }, () => []); let k = 0, last = null; p.wishes.forEach(q => { const l = TYPES[q.t].of(q); when[Math.max(...l)].push(q); });
    (function put(g) { if (k >= limit) return; if (g === n) { k++; last = at.slice(); return; } for (let x = 0; x < n; x++) if (!used[x]) { at[g] = x; if (when[g].every(q => TYPES[q.t].ok(n, q, ...TYPES[q.t].of(q).map(o => at[o])))) { used[x] = true; put(g + 1); used[x] = false; } } at[g] = -1; })(0);
    return { k, last };
  }

  // ------------------------------------------------------------------ making one
  const FOES = [['cat', 'mouse'], ['cat', 'fish'], ['fox', 'duck'], ['fox', 'rabbit'], ['owl', 'mouse'], ['owl', 'mole'], ['owl', 'frog'], ['hedgehog', 'snail'], ['duck', 'snail'], ['duck', 'frog'], ['bear', 'fish'], ['fox', 'mouse'], ['cat', 'duck'], ['frog', 'snail']], foes = (a, b) => FOES.some(f => f[0] === a && f[1] === b || f[0] === b && f[1] === a);
  // everything true that anybody could say
  function truths(n, who, at, r) {
    const l = [], side = BY[n], d = (a, b) => dist(n, at[a], at[b]);
    for (let a = 0; a < n; a++) {
      l.push({ t: 'by', a, by: side[at[a]] }); for (let k = 0; k < 4; k++) if (k !== side[at[a]]) l.push({ t: 'notby', a, by: k });
      const near = []; for (let b = 0; b < n; b++) if (b !== a) { const e = d(a, b); if (e === 1) near.push(b); l.push({ t: e === 1 ? 'next' : 'apart', a, b }, { t: e === n / 2 ? 'across' : 'notacross', a, b }); if (e === 2) l.push({ t: 'gap', a, b }); if (e > 2 && n > 6) l.push({ t: 'far', a, b }); }
      l.push({ t: 'between', a, b: near[0], c: near[1] });
      for (const b of near) { const c = r.pick(Array.from({ length: n }, (_, i) => i).filter(i => i !== a && !near.includes(i))); l.push(r.chance(0.5) ? { t: 'either', a, b, c } : { t: 'either', a, b: c, c: b }); }
      for (let k = 0; k < 2; k++) { const [b, c] = r.shuffle(Array.from({ length: n }, (_, i) => i).filter(i => i !== a)); l.push({ t: d(b, c) === 1 ? 'match' : 'keep', a, b, c }); }
    }
    return l;
  }
  // The room is its own mirror image: with only the window and the door mentioned left and right are the same, with only the
  // clock and the stove far and near are (and with eight chairs none lies in the middle of either). So with nobody seated
  // nothing can be settled without a word about the clock or the stove, and with eight chairs also one about the others.
  const SIDEWAYS = 1, ALONG = 2, hold = q => q.by == null ? 0 : q.by & 1 ? SIDEWAYS : ALONG, needs = n => n === 8 ? 3 : 1;
  // the fewest wishes that settle somebody new, given who sits already: { guest, chair, from }, or nothing if it takes more than limit
  function step(n, wishes, seat, think, limit) {
    const W = wishes.length, first = start(n, seat), loose = []; for (let g = 0; g < n; g++) if (seat[g] < 0) loose.push(g); if (loose.length === 1) return { guest: loose[0], chair: low(first[loose[0]]), from: [] };
    const l = [], sub = [], need = loose.length === n ? needs(n) : 0; let found = null;
    const look = () => { if (need) { let h = 0; for (const q of sub) h |= hold(q); if ((h & need) !== need) return false; } const c = Int32Array.from(first); if (!quick(n, sub, c, think)) return false; for (const g of loose) if (!(c[g] & (c[g] - 1))) { found = { guest: g, chair: low(c[g]), from: l.slice() }; return true; } return false; };
    const pick = (i, k) => { if (!k) return look(); for (let j = i; j <= W - k; j++) { l.push(j); sub.push(wishes[j]); if (pick(j + 1, k - 1)) return true; l.pop(); sub.pop(); } return false; };
    for (let k = 1; k <= limit; k++) if (pick(0, k)) return found; return null;
  }
  // the whole evening from some point on, step by step: how many wishes each step takes
  function path(n, wishes, think, seat, first, later) { seat = seat.slice(); const l = []; for (let k = 0; seat.filter(x => x < 0).length > 1; k++) { const h = step(n, wishes, seat, think, k ? later : first); if (!h) return null; l.push(h.from.length); seat[h.guest] = h.chair; } return l; }
  const SAME = 'next apart across notacross gap far';                        // these say the same whichever of the two says them
  function make(seed, size, salt = '') {
    const S = SIZES[size], n = S.n, r = C.rng(`dinner:${size}:${seed}${salt}`), who = r.shuffle(ALL.slice()).slice(0, n), found = [];
    const many = { by: n, notby: 3 * n, next: 2 * n, apart: n * (n - 3), across: n, notacross: n * (n - 2), gap: 2 * n, far: n * Math.max(1, n - 5), between: n, either: 2 * n, keep: 2 * n, match: n }, key = q => q.b == null ? `${q.a}${q.t}${q.by}` : `${TYPES[q.t].of(q).slice().sort().join('-')}${{ next: 'n', match: 'n', apart: 'x', keep: 'x', far: 'x' }[q.t] || q.t}`;
    for (let tries = 0; tries < 80 && found.length < S.tries; tries++) {
      const at = r.shuffle(Array.from({ length: n }, (_, i) => i)), weigh = q => { let w = S.w[q.t]; if ((q.t === 'apart' || q.t === 'far' || q.t === 'notacross') && foes(who[q.a], who[q.b]) || q.t === 'keep' && foes(who[q.b], who[q.c])) w *= 5; if ((q.t === 'next' || q.t === 'match') && foes(who[q.t === 'next' ? q.a : q.b], who[q.t === 'next' ? q.b : q.c])) w *= 0.25; return w / many[q.t]; };
      const pool = truths(n, who, at, r).filter(q => S.w[q.t] > 0), names = pool.map(key), who_ = pool.map(q => TYPES[q.t].of(q).reduce((m, g) => m | 1 << g, 0)), upto = []; let all = 0; for (const q of pool) upto.push(all += weigh(q));
      const l = [], said = new Array(n).fill(0), kinds = {}, told = new Set(), most = t => S.most[t] || Math.ceil(n / 3), take = i => { const q = pool[i]; l.push(q); said[q.a]++; kinds[q.t] = (kinds[q.t] || 0) + 1; told.add(names[i]); };
      // draw one that hangs together with the ones in hand (touch), and has somebody in it who still stands (loose); first: it has to speak of the clock or the stove, or of the others
      const draw = (hand, touch, loose, first) => { for (let j = 0; j < 24; j++) { const v = r() * all; let a = 0, b = pool.length - 1; while (a < b) { const m = a + b >> 1; if (upto[m] > v) b = m; else a = m + 1; } const q = pool[a]; if (who_[a] & loose && (!touch || who_[a] & touch) && (!first || hold(q) === first) && said[q.a] < 2 && (kinds[q.t] || 0) < most(q.t) && !told.has(names[a]) && !hand.some(i => names[i] === names[a])) return a; } return -1; };
      // a handful of wishes settles somebody, a few more the next, each time a good one of some throws
      const seat = new Array(n).fill(-1); let k = 0, opening = null, then = null;
      while (seat.some(x => x < 0) && k < n + 2) {
        let good = null; const size0 = k ? 1 : S.open[0], size1 = k ? S.step : S.open[1], throws = k ? 90 : 260, loose = seat.reduce((m, x, g) => x < 0 ? m | 1 << g : m, 0);
        for (let j = 0, hits = 0; j < throws && hits < (k ? 8 : 3); j++) {
          const b = []; let touch = 0; for (let i = 0, m = r.int(size0, size1); i < m; i++) { const first = k ? 0 : !i ? SIDEWAYS : i === 1 && n > 6 ? ALONG : 0, d = draw(b, first ? 0 : touch & loose, loose, first); if (d < 0) break; b.push(d); touch |= who_[d]; } if (!b.length) continue;
          const c = start(n, seat); if (!quick(n, l.concat(b.map(i => pool[i])), c, S.think)) continue; let won = 0; for (let g = 0; g < n; g++) if (seat[g] < 0 && !(c[g] & (c[g] - 1))) won++; if (!won) continue; hits++; const v = (won / (b.length + 0.35) + (k ? 0 : b.length * 0.2)) * r.float(0.35, 1); if (!good || v > good.v) good = { v, b, c };
        }
        if (!good) break; for (const i of good.b) take(i); for (let g = 0; g < n; g++) if (!(good.c[g] & (good.c[g] - 1))) seat[g] = low(good.c[g]); if (!k) { opening = good.b.map(i => pool[i]); then = seat.slice(); } k++;
      }
      if (seat.some(x => x < 0)) continue;
      // who can do without theirs, as long as the steps stay small? The opening stays as it is
      for (const q of r.shuffle(l.slice())) { if (opening.includes(q)) continue; const i = l.indexOf(q); l.splice(i, 1); if (!works(n, l, S.think) || !path(n, l, S.think, then, S.step, S.step)) l.splice(i, 0, q); }
      // whoever has nothing to say takes over a wish that is theirs as much, and whoever loses it that way looks for another
      const may = (q, g) => q.a === g || (SAME.includes(q.t) ? q.b === g : (q.t === 'keep' || q.t === 'match') && q.b !== g && q.c !== g), says = g => l.reduce((a, q) => a + (q.a === g ? 1 : 0), 0);
      const ask = (g, seen) => { for (let i = 0; i < l.length; i++) { const q = l[i]; if (seen.has(i) || q.a === g || !may(q, g)) continue; seen.add(i); if (says(q.a) > 1 || ask(q.a, seen)) { l[i] = SAME.includes(q.t) ? { ...q, a: g, b: q.a } : { ...q, a: g }; return true; } } return false; };
      for (let g = 0; g < n; g++) if (!says(g)) ask(g, new Set());
      const types = new Set(l.map(q => q.t)).size, quiet = n - new Set(l.map(q => q.a)).size, far = Math.max(0, S.wishes[0] - l.length, l.length - S.wishes[1]);
      found.push({ score: types - 3 * far - 1.5 * Math.max(0, quiet - 1), at, l, quiet, types });
    }
    // the best one: some to say, and an opening that takes some thought. On the largest table an easier one will do if there's no other
    let best = null; for (const f of found) { f.steps = path(n, f.l, S.think, new Array(n).fill(-1), S.open[1], S.step); if (!f.steps || f.steps[0] < S.open[0] - (n > 8 ? 1 : 0)) continue; f.score += (n > 6 ? 0.5 : 1) * f.steps.reduce((a, b) => a + b, 0) + (n > 8 ? 4 : 1) * f.steps[0]; if (!best || f.score > best.score) best = f; }
    if (!best) return make(seed, size, salt + '+');
    // listed by who says them, as they come through the door
    return { n, size, seed, who, wishes: best.l.slice().sort((a, b) => a.a - b.a), truth: best.at, steps: best.steps, quiet: best.quiet, types: best.types };
  }

  // ------------------------------------------------------------------ what can be known next, and from which wishes
  // { guest, chair, from: [wishes], wrong } — the guest belongs on that chair, or (wrong) can't be on it
  function hint(p, seat) {
    const n = p.n, right = seat.map((x, g) => x === p.truth[g] ? x : -1), think = SIZES[p.size].think, list = w => { const l = []; for (let i = 0; i < p.wishes.length; i++) if (w >> i & 1) l.push(i); return l; };
    // only as many wishes as it takes
    const pare = (l, holds) => { for (const i of l.slice()) { const m = l.filter(j => j !== i); if (holds(m)) l = m; } return l; }, some = l => l.map(i => p.wishes[i]);
    const wrong = seat.map((x, g) => x >= 0 && x !== p.truth[g] ? g : -1).filter(g => g >= 0);
    if (wrong.length) {
      let best = null; for (const g of wrong) { const x = seat[g], s = follow(open(n, p.wishes, right), think, null, t => !(t.can[g] >> x & 1)), l = pare(list(s.why[g * n + x]), m => { const f = follow(open(n, some(m), right), think, null, t => !(t.can[g] >> x & 1)); return f.bad >= 0 || !(f.can[g] >> x & 1); }); if (!best || l.length < best.from.length) best = { guest: g, chair: x, from: l, wrong: true }; } return best;
    }
    const h = step(n, p.wishes, right, think, 5); return h && { ...h, wrong: false };
  }

  window.Seats = { THINGS, ALL, BY, SIZES, TYPES, dist, make, judge, count, hint, works, open, follow, step };
})();
