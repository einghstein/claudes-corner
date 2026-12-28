/* Pond — the puzzle behind Frogs. A pond is cut into pads around scattered points; some have a frog under
   them, and every other pad knows how many of the pads that touch it do. make() only gives ponds that can be
   cleared by thinking, from the first pad to the last. Exposes window.Pond. */
(function () {
  'use strict';
  const C = window.Corner, TAU = Math.PI * 2;
  // pads, frogs, the hardest rule that may be needed (1 to 3, see below), and how often the harder ones should be
  // (page is for the notebook, which shows how one gets made)
  const SIZES = { page: { n: 23, frogs: 5, rule: 2, want: 0 }, small: { n: 36, frogs: 6, rule: 2, want: 1 }, pond: { n: 66, frogs: 13, rule: 2, want: 5 }, lake: { n: 104, frogs: 23, rule: 3, want: 9 } };
  const SHAPE = 1.36, CORNER = 0.24;                                       // wider than high; corners closer than this become one

  // ------------------------------------------------------------------ the pads
  const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  function centre(p) { let s = 0, x = 0, y = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = a[0] * b[1] - b[0] * a[1]; s += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; } return [x / (3 * s), y / (3 * s)]; }
  // what is left of p on the near side of the line through m, across d
  function clip(p, mx, my, dx, dy) {
    const q = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = (a[0] - mx) * dx + (a[1] - my) * dy, v = (b[0] - mx) * dx + (b[1] - my) * dy; if (u <= 0) q.push(a); if (u < 0 && v > 0 || u > 0 && v < 0) { const t = u / (u - v); q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    return q;
  }
  function cells(P, rim) {
    return P.map((a, i) => {
      let p = rim; const near = P.map((b, j) => [Math.hypot(b[0] - a[0], b[1] - a[1]), j]).filter(q => q[1] !== i).sort((x, y) => x[0] - y[0]); let far = 1e9;
      for (const [d, j] of near) { if (d / 2 > far) break; const b = P[j]; p = clip(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1]); far = Math.max(...p.map(q => Math.hypot(q[0] - a[0], q[1] - a[1]))); }
      return p;
    });
  }
  function pads(r, n) {
    const rim = []; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, c = Math.cos(a), s = Math.sin(a), k = 2 / 3.4; rim.push([Math.sign(c) * Math.pow(Math.abs(c), k) * SHAPE, Math.sign(s) * Math.pow(Math.abs(s), k)]); }
    const g = Math.sqrt(n / area(rim)); for (const p of rim) { p[0] = (p[0] + SHAPE) * g; p[1] = (p[1] + 1) * g; }
    const W = 2 * SHAPE * g, H = 2 * g, inside = (x, y) => { for (let i = 0; i < 64; i++) { const a = rim[i], b = rim[(i + 1) % 64]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; } return true; };
    let P = []; while (P.length < n) { let best = null, bd = -1; for (let k = 0; k < 9; k++) { let x, y; do { x = r() * W; y = r() * H; } while (!inside(x, y)); let d = 1e9; for (const q of P) d = Math.min(d, Math.hypot(q[0] - x, q[1] - y)); if (d > bd) { bd = d; best = [x, y]; } } P.push(best); }
    for (let k = 0; k < 3; k++) P = cells(P, rim).map(centre);
    const raw = cells(P, rim), V = [];                                     // every corner once, with the pads that have it
    const ids = raw.map((p, i) => p.map(q => { let k = V.findIndex(v => Math.abs(v.x - q[0]) < 1e-6 && Math.abs(v.y - q[1]) < 1e-6); if (k < 0) k = V.push({ x: q[0], y: q[1], of: [], up: -1, n: 1 }) - 1; if (!V[k].of.includes(i)) V[k].of.push(i); return k; }));
    // Pads that nearly meet at a corner do meet there, so nobody has to wonder whether two of them touch.
    const root = k => { while (V[k].up >= 0) k = V[k].up; return k; }, real = V.map((v, k) => k).filter(k => V[k].of.length > 1), pairs = [];
    for (let a = 0; a < real.length; a++) for (let b = a + 1; b < real.length; b++) { const d = Math.hypot(V[real[a]].x - V[real[b]].x, V[real[a]].y - V[real[b]].y); if (d < CORNER) pairs.push([d, real[a], real[b]]); }
    pairs.sort((a, b) => a[0] - b[0]); for (const [, a, b] of pairs) { const i = root(a), j = root(b); if (i === j) continue; const A = V[i], B = V[j]; if (Math.hypot(A.x - B.x, A.y - B.y) > CORNER) continue; const m = A.n + B.n; A.x = (A.x * A.n + B.x * B.n) / m; A.y = (A.y * A.n + B.y * B.n) / m; A.n = m; A.of = [...new Set(A.of.concat(B.of))]; B.up = i; }
    const poly = ids.map(l => { const q = []; for (const k of l) { const v = root(k); if (q[q.length - 1] !== v && q[0] !== v) q.push(v); } return q.map(k => [V[k].x, V[k].y]); }), nb = P.map(() => new Set());
    for (const v of V) if (v.up < 0) for (const a of v.of) for (const b of v.of) if (a !== b) nb[a].add(b);
    return { n, W, H, rim, poly, at: poly.map(centre), nb: nb.map(s => [...s]) };
  }

  // ------------------------------------------------------------------ thinking
  // know: 0 nothing, 1 open (its number can be read), 2 surely a frog. Gives the simplest thing that follows, or null:
  //   { safe: [...], frogs: [...], rule, from: [the numbers it follows from] }
  // Rule 1 looks at one number. Rule 2 compares two that share pads. Rule 3 tries every way to put frogs round a
  // whole group of numbers. Rule 0 counts what is left.
  function deduce(p, know, most = 3) {
    const { nb, num } = p, Q = []; let left = p.frogs, dark = 0; for (let i = 0; i < p.n; i++) { if (know[i] === 2) left--; else if (!know[i]) dark++; } if (!dark) return null;
    const all = () => { const a = []; for (let i = 0; i < p.n; i++) if (!know[i]) a.push(i); return a; };
    if (!left) return { safe: all(), frogs: [], rule: 0, from: [] }; if (left === dark) return { safe: [], frogs: all(), rule: 0, from: [] };
    for (let i = 0; i < p.n; i++) if (know[i] === 1) {
      const u = []; let need = num[i]; for (const j of nb[i]) if (know[j] === 2) need--; else if (!know[j]) u.push(j); if (!u.length) continue;
      if (!need) return { safe: u, frogs: [], rule: 1, from: [i] }; if (need === u.length) return { safe: [], frogs: u, rule: 1, from: [i] }; Q.push({ i, u, need });
    }
    if (most < 2) return null; const of = new Map(); Q.forEach((q, k) => { for (const j of q.u) (of.get(j) || of.set(j, []).get(j)).push(k); });
    for (let a = 0; a < Q.length; a++) {
      const A = Q[a], seen = new Set(); for (const j of A.u) for (const b of of.get(j)) if (b !== a) seen.add(b);
      for (const b of seen) {
        const B = Q[b], both = A.u.filter(j => B.u.includes(j)).length, only = A.u.filter(j => !B.u.includes(j)); if (!only.length) continue;
        const max = Math.min(both, A.need, B.need), min = Math.max(0, A.need - only.length, B.need - (B.u.length - both));
        if (A.need - max === only.length) return { safe: [], frogs: only, rule: 2, from: [A.i, B.i] }; if (A.need === min) return { safe: only, frogs: [], rule: 2, from: [A.i, B.i] };
      }
    }
    if (most < 3 || !Q.length) return null;
    // groups of numbers that hang together through the pads they share
    const G = [], mark = Q.map(() => -1);
    for (let a = 0; a < Q.length; a++) if (mark[a] < 0) { const g = { q: [], u: [] }, todo = [a]; mark[a] = G.length; while (todo.length) { const k = todo.pop(); g.q.push(k); for (const j of Q[k].u) { if (!g.u.includes(j)) g.u.push(j); for (const b of of.get(j)) if (mark[b] < 0) { mark[b] = G.length; todo.push(b); } } } G.push(g); }
    let free = dark; for (const g of G) { free -= g.u.length; tryAll(g); if (!g.ways) return null; }
    const lo = G.map(g => g.ways.findIndex(w => w)), hi = G.map(g => g.ways.length - 1), sum = a => a.reduce((x, y) => x + y, 0), LO = sum(lo), HI = sum(hi);
    let found = null; G.forEach((g, k) => {
      let n = 0; const hit = new Array(g.u.length).fill(0); g.ways.forEach((w, f) => { if (!w || left - f - (LO - lo[k]) < 0 || left - f - (HI - hi[k]) > free) return; n += w; for (let j = 0; j < hit.length; j++) hit[j] += g.hits[f][j]; });
      if (n) { const safe = g.u.filter((_, j) => !hit[j]), frogs = g.u.filter((_, j) => hit[j] === n), all = safe.length + frogs.length; if (all && (!found || g.q.length < found.from.length)) found = { safe, frogs, rule: 3, from: g.q.map(q => Q[q].i) }; }
    });
    if (found) return found;
    if (free) { const f = all().filter(j => !of.has(j)); if (left === LO) return { safe: f, frogs: [], rule: 3, from: Q.map(q => q.i) }; if (left - HI === free) return { safe: [], frogs: f, rule: 3, from: Q.map(q => q.i) }; }
    return null;

    // ways[f]: how many ways with f frogs; hits[f][j]: in how many of them pad j has one
    function tryAll(g) {
      if (g.u.length > 30) return; const m = g.u.length, on = new Array(m).fill(0), need = g.q.map(k => Q[k].need), open = g.q.map(k => Q[k].u.length), per = g.u.map(j => of.get(j).map(k => g.q.indexOf(k))), ways = [], hits = []; let steps = 0;
      const go = (j, f) => {
        if (steps++ > 60000) return; if (j === m) { ways[f] = (ways[f] || 0) + 1; const h = hits[f] || (hits[f] = new Array(m).fill(0)); for (let k = 0; k < m; k++) h[k] += on[k]; return; }
        for (let v = 0; v < 2; v++) { let ok = true; for (const k of per[j]) { open[k]--; need[k] -= v; if (need[k] < 0 || need[k] > open[k]) ok = false; } on[j] = v; if (ok) go(j + 1, f + v); for (const k of per[j]) { open[k]++; need[k] += v; } } on[j] = 0;
      };
      go(0, 0); if (steps > 60000) return; for (let f = 0; f < ways.length; f++) if (!ways[f]) { ways[f] = 0; hits[f] = new Array(m).fill(0); } g.ways = ways; g.hits = hits;
    }
  }
  // everything that follows from the first pads
  function solve(p, most) {
    const know = new Uint8Array(p.n), used = [0, 0, 0, 0]; for (const i of flood(p, p.start)) know[i] = 1; let d;
    while ((d = deduce(p, know, most))) { used[d.rule]++; for (const i of d.frogs) know[i] = 2; for (const i of d.safe) if (!know[i]) for (const j of flood(p, i, know)) know[j] = 1; }
    return { know, used, done: know.every(k => k) };
  }
  // what comes open with pad i: all round it as well if no frog is near
  function flood(p, i, know) { const out = [i], seen = new Set(out); for (let k = 0; k < out.length; k++) if (!p.num[out[k]]) for (const j of p.nb[out[k]]) if (!seen.has(j) && !(know && know[j])) { seen.add(j); out.push(j); } return out; }

  function count(p) { p.num = p.nb.map(l => l.reduce((a, j) => a + p.frog[j], 0)); }
  function make(seed, size) {
    const S = SIZES[size] || SIZES.small, r = C.rng(`frogs:${size}:${seed}`), p = pads(r, S.n); p.frogs = S.frogs; p.size = size; p.seed = seed;
    const mid = p.at.map((a, i) => [Math.hypot(a[0] - p.W * (0.3 + 0.4 * r()), a[1] - p.H * (0.3 + 0.4 * r())), i]).filter(q => p.nb[q[1]].length >= 5).sort((a, b) => a[0] - b[0]); p.start = mid[0][1];
    const keep = new Set([p.start, ...p.nb[p.start]]), can = p.at.map((_, i) => i).filter(i => !keep.has(i)); let best = null, tries = 0;
    for (let round = 0; round < 60 && !(best && best.score >= S.want); round++) {
      p.frog = new Uint8Array(p.n); for (const i of r.shuffle(can.slice()).slice(0, S.frogs)) p.frog[i] = 1; count(p);
      // where thinking gets stuck, a frog moves house
      for (let k = 0; k < 60; k++) {
        tries++; const s = solve(p, S.rule);
        if (s.done) { const score = s.used[2] + 3 * s.used[3]; if (!best || score > best.score) best = { frog: p.frog.slice(), score, used: s.used }; break; }
        const dark = can.filter(i => !s.know[i]), F = dark.filter(i => p.frog[i]), E = can.filter(i => !p.frog[i]); if (!F.length) break; const a = r.pick(F), b = r.pick(r.chance(0.5) ? E : dark.filter(i => !p.frog[i]).concat(E[0])); p.frog[a] = 0; p.frog[b] = 1; count(p);
      }
    }
    if (!best) { p.frog = new Uint8Array(p.n); best = { frog: p.frog, score: 0, used: [0, 0, 0, 0] }; p.frogs = 0; }      // has never happened
    p.frog = best.frog; p.used = best.used; p.score = best.score; p.tries = tries; count(p); return p;
  }

  window.Pond = { SIZES, make, count, deduce, solve, flood, clip };
})();
