/* Rose window: the puzzle without the picture. A window has three rings of s openings each. Behind it hang k
   discs; on a disc there is a piece of yellow (1), pink (2) or blue (4) glass, or nothing (0), for every opening.
   An opening shows all the colours that lie behind it: 3 is red, 5 green, 6 violet, 7 brown. Discs turn by whole
   openings, and the discs have to be turned so that the window looks as it was meant to.

   The window comes first, then its glass is dealt out to the discs, every piece to one of them. So in the right
   position no two pieces of one colour lie behind the same opening, and that is a second thing to go by.

     Rose.make(seed, level)   { s, k, lost, want: [ring][opening] 0..7, discs: [disc][ring][opening], from: [turns],
                                turns: [a solution], same: after how many openings the window repeats itself,
                                blind: positions that look right and lead nowhere, trace, word }
     seen(p, turn, in)        what the window shows, want-like;  turn[d] null or in[d] false: that disc isn't there
     clash(p, turn)           the first thing that can't be right: { disc, ring, at, other } (other: two alike)
     finish(p, turn)          turns for all the discs that keep the ones that are in, or null
   Exposes window.Rose. */
(function () {
  'use strict';
  const C = window.Corner, RINGS = 3, BITS = [1, 2, 4], COLOURS = [0, 1, 2, 3, 4, 5, 6, 7], mod = (a, n) => ((a % n) + n) % n;
  const LEVELS = {
    three: { s: 8, k: 3, blind: [1, 4], glass: [18, 30], arcs: [2, 3], periods: [[4, 2, 4], [4, 4, 2], [2, 4, 4], [4, 1, 4], [2, 1, 4], [4, 2, 1], [1, 2, 4], [2, 2, 1], [1, 2, 2]] },
    four: { s: 12, k: 4, blind: [5, 14], glass: [30, 54], arcs: [2, 5], periods: [[2, 1, 3], [3, 2, 1], [1, 2, 4], [2, 3, 1], [4, 1, 2], [2, 2, 1], [1, 2, 2], [3, 1, 3]] },
    five: { s: 12, k: 5, blind: [8, 40], glass: [36, 66], arcs: [3, 6], periods: [[2, 1, 2], [1, 2, 1], [1, 3, 1], [2, 1, 1], [1, 1, 2], [3, 1, 1], [1, 2, 2], [2, 2, 2]] },
    lost: { s: 12, k: 4, lost: true, blind: [5, 20], glass: [36, 72], arcs: [2, 5], periods: [[1, 1, 1]] },
  };

  // colours as bits: for every ring and every colour the openings that have it
  const masks = (rows, s) => { const m = new Uint16Array(RINGS * 3); rows.forEach((row, l) => row.forEach((v, i) => BITS.forEach((b, c) => { if (v & b) m[l * 3 + c] |= 1 << i; }))); return m; };
  const turned = (m, r, s) => { const full = (1 << s) - 1, o = new Uint16Array(m.length); r = mod(r, s); for (let j = 0; j < m.length; j++) o[j] = ((m[j] << r) | (m[j] >> (s - r))) & full; return o; };
  const fits = (a, want, used) => { for (let j = 0; j < a.length; j++) if (a[j] & ~want[j] || a[j] & used[j]) return false; return true; };
  const join = (a, b) => { const o = new Uint16Array(a.length); for (let j = 0; j < a.length; j++) o[j] = a[j] | b[j]; return o; };

  // after how many openings does the window look the same again?
  function repeat(rows, s) { for (let q = 1; q < s; q++) if (s % q === 0 && rows.every(row => row.every((v, i) => v === row[(i + q) % s]))) return q; return s; }

  // all the ways to finish from what is placed, the disc with the fewest places first, or the discs in a given order.
  // Counts the ways, and the positions on the way there that fit so far but don't lead to one.
  function search(all, want, placed, order) {
    const k = all.length; let ways = 0, blind = 0, first = null, nodes = 0; const turn = placed.slice();
    const go = used => {
      nodes++; let best = -1, list = null;
      for (let o = 0; o < k; o++) { const d = order ? order[o] : o; if (turn[d] != null) continue; const l = []; for (let r = 0; r < all[d].length; r++) if (fits(all[d][r], want, used)) l.push(r); if (!list || l.length < list.length) { best = d; list = l; } if (order || !l.length) break; }
      if (!list) { ways++; if (!first) first = turn.slice(); return 1; }
      let sum = 0; for (const r of list) { turn[best] = r; const n = go(join(used, all[best][r])); if (!n) blind++; sum += n; turn[best] = null; } return sum;
    };
    let used = new Uint16Array(RINGS * 3); for (let d = 0; d < k; d++) if (turn[d] != null) { const m = all[d][turn[d]]; if (!fits(m, want, used)) return { ways: 0, blind: 0, first: null, nodes }; used = join(used, m); }
    go(used); return { ways, blind, first, nodes };
  }
  const every = p => p.all || (p.all = p.discs.map(d => { const m = masks(d, p.s); return Array.from({ length: p.s }, (_, r) => turned(m, r, p.s)); }));
  const wanted = p => p.mask || (p.mask = masks(p.want, p.s));

  // ------------------------------------------------------------------ making one
  // a word of colours for one ring that reads the same both ways round
  function word(r, q, lost) {
    const w = lost ? [0, 1.5, 1.5, 3, 1.5, 3, 3, 0] : [q > 1 ? 1 : 0, 3, 3, 3, 3, 3, 3, 0.5], one = () => r.weighted(COLOURS, w), other = (...not) => { for (;;) { const v = one(); if (!not.includes(v)) return v; } };
    const a = one(); if (q === 1) return [a]; const b = other(a); if (q === 2) return [a, b]; if (q === 3) return [a, b, b]; return [a, b, other(a, b), b];
  }
  const bitsOf = v => (v & 1) + (v >> 1 & 1) + (v >> 2 & 1);

  // The glass of every ring and colour is dealt out in arcs: pieces that lie next to each other go to the same disc.
  // Scattered pieces would fit in one place only; arcs can slide past each other for a while and still look right.
  function deal(r, want, k, s, arcs) {
    const discs = Array.from({ length: k }, () => want.map(row => row.map(() => 0))), has = new Array(k).fill(0);
    for (let l = 0; l < RINGS; l++) for (const b of r.shuffle(BITS.slice())) {
      const at = want[l].map((v, i) => v & b ? i : -1).filter(i => i >= 0); if (!at.length) continue; let ok = false;
      for (let t = 0; t < 12 && !ok; t++) {
        const n = Math.min(at.length, r.int(arcs[0], arcs[1])), cuts = r.shuffle(at.map((_, i) => i)).slice(0, n).sort((x, y) => x - y), luck = has.map(v => v + r.float(0, 5)), who = has.map((_, d) => d).sort((x, y) => luck[x] - luck[y]),      // (the dice first, then sorting: a die inside the comparison falls differently in every browser)
          plan = []; ok = true;
        for (let c = 0; c < n && ok; c++) { const d = who[c % k], to = c + 1 < n ? cuts[c + 1] : cuts[0] + at.length; for (let j = cuts[c]; j < to; j++) { const i = at[j % at.length]; if (discs[d][l][i]) { ok = false; break; } plan.push([d, i]); } }
        if (ok) for (const [d, i] of plan) { discs[d][l][i] = b; has[d]++; }
      }
      if (!ok) return null;
    }
    return discs;
  }
  function make(seed, level) {
    const S = LEVELS[level] || LEVELS.three, s = S.s; let best = null;
    for (let tries = 1; tries <= 500; tries++) {
      const r = C.rng(`rose:${level}:${seed}:${tries}`), period = S.lost ? [1, 1, 1] : r.pick(S.periods), want = period.map(q => { const w = word(r, q, S.lost); return Array.from({ length: s }, (_, i) => w[i % q]); });
      const kinds = new Set(want.flat()), n = want.flat().reduce((a, v) => a + bitsOf(v), 0); if (n < S.glass[0] || n > S.glass[1] || kinds.size < (S.lost ? 3 : 4)) continue; if (new Set(want.map(w => w.join())).size < 3) continue; if (!BITS.every(b => want.some(w => w.some(v => v & b)))) continue;
      const discs = deal(r, want, S.k, s, S.arcs); if (!discs) continue;
      if (discs.some(d => { const f = d.flat().filter(Boolean); return f.length < 5 || new Set(f).size < 2 || repeat(d, s) !== s; })) continue;
      const p = { s, k: S.k, lost: !!S.lost, want, discs, same: repeat(want, s), word: seed, level, trace: r.int(0, 2), pieces: n, tries };
      const none = discs.map(() => null), q = search(every(p), wanted(p), none), m = s / p.same; if (q.ways !== m) continue;
      // a visitor takes the discs in any order, not in the cleverest one
      let b = 0; for (let t = 0; t < 5; t++) b += search(every(p), wanted(p), none, r.shuffle(none.map((_, d) => d))).blind; p.blind = Math.round(b / 5 / m); p.turns = q.first; const off = p.blind < S.blind[0] ? S.blind[0] - p.blind : p.blind > S.blind[1] ? p.blind - S.blind[1] : 0;
      if (best && off >= best.off) continue; best = Object.assign(p, { off });
      if (!off) break;
    }
    // how the discs stand in the rack: anyhow, but not all of them right
    const p = best, r = C.rng(`rack:${level}:${seed}`); do { p.from = p.discs.map(() => r.int(0, s - 1)); } while (done(p, p.from)); delete p.off; return p;
  }

  // ------------------------------------------------------------------ while it is being solved
  function seen(p, turn) { return p.want.map((row, l) => row.map((_, i) => { let v = 0; for (let d = 0; d < p.k; d++) if (turn[d] != null) v |= p.discs[d][l][mod(i - turn[d], p.s)]; return v; })); }
  const done = (p, turn) => turn.every(t => t != null) && seen(p, turn).every((row, l) => row.every((v, i) => v === p.want[l][i]));
  // openings where the same colour lies twice: [ring][opening] bits
  function twice(p, turn) { return p.want.map((row, l) => row.map((_, i) => { let v = 0, t = 0; for (let d = 0; d < p.k; d++) if (turn[d] != null) { const b = p.discs[d][l][mod(i - turn[d], p.s)]; t |= v & b; v |= b; } return t; })); }
  function clash(p, turn) {
    const at = (d, l, i) => p.discs[d][l][mod(i - turn[d], p.s)];
    for (let d = 0; d < p.k; d++) if (turn[d] != null) for (let l = 0; l < RINGS; l++) for (let i = 0; i < p.s; i++) { const b = at(d, l, i); if (b && !(p.want[l][i] & b)) return { disc: d, ring: l, at: i, colour: b }; }
    for (let d = 0; d < p.k; d++) if (turn[d] != null) for (let e = 0; e < d; e++) if (turn[e] != null) for (let l = 0; l < RINGS; l++) for (let i = 0; i < p.s; i++) { const b = at(d, l, i); if (b && b === at(e, l, i)) return { disc: d, other: e, ring: l, at: i, colour: b }; }
    return null;
  }
  const finish = (p, turn) => search(every(p), wanted(p), turn.map(t => t == null ? null : mod(t, p.s))).first;

  window.Rose = { LEVELS, RINGS, make, seen, twice, done, clash, finish, search, every, wanted, repeat, bitsOf, mod };
})();
