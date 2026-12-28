/* Stitch — the logic of Cross-stitch: a picture, the numbers beside it, and a solver that looks at one row or column at a time.
   A run is [how many, thread]; between two runs of the same thread there is at least one bare place, different ones may touch.
   A pattern: { n, seed, size, g: a thread for every stitch (0: bare), threads, name, rows, cols: their runs, rounds }.
   What is known about a place is a set of bits: 1 bare, 2 the first thread, 4 the second and so on. Exposes window.Stitch. */
(function () {
  'use strict';
  const C = window.Corner, M = window.Motifs;
  // n: how many stitches wide; threads: at most; rows, cols: the most numbers beside a row (they need room on a phone) and
  // over a column; rounds: how often rows and columns have to help each other; alone: the share of places that single lines may give
  // away before that
  const SIZES = { coaster: { n: 10, threads: 4, rows: 6, cols: 7, rounds: [3, 9], alone: 0.62 }, cushion: { n: 15, threads: 5, rows: 7, cols: 9, rounds: [3, 14], alone: 0.5 }, hanging: { n: 20, threads: 6, rows: 8, cols: 10, rounds: [4, 20], alone: 0.48 } };

  function runs(line) { const l = []; line.forEach((c, i) => { if (!c) return; if (i && line[i - 1] === c) l[l.length - 1][0]++; else l.push([1, c]); }); return l; }
  const lineOf = (n, k) => Array.from({ length: n }, (_, i) => k < n ? k * n + i : i * n + k - n);          // the places of line k: rows first, then columns

  // One line: which threads are still possible where, if can says what was possible before. null if nothing fits any more.
  // ends, if it's there, gets the places where every run could end
  function look(can, clues, ends) {
    const n = can.length, m = clues.length, W = n + 1, F = new Uint8Array((m + 1) * W), B = new Uint8Array((m + 1) * W), room = clues.map(([len, c]) => { const l = new Uint8Array(W); let k = 0; for (let i = 0; i < n; i++) { k = can[i] >> c & 1 ? k + 1 : 0; l[i + 1] = k >= len ? 1 : 0; } return l; });        // room[j][i]: run j can end before i
    F[0] = 1; for (let i = 1; i <= n; i++) F[i] = F[i - 1] && can[i - 1] & 1;
    for (let j = 1; j <= m; j++) { const [len, c] = clues[j - 1], gap = j > 1 && clues[j - 2][1] === c ? 1 : 0; for (let i = 1; i <= n; i++) { let v = F[j * W + i - 1] && can[i - 1] & 1; if (!v && room[j - 1][i]) { const s = i - len; v = gap ? s > 0 && can[s - 1] & 1 && F[(j - 1) * W + s - 1] : F[(j - 1) * W + s]; } F[j * W + i] = v ? 1 : 0; } }
    if (!F[m * W + n]) return null;
    B[m * W + n] = 1; for (let i = n - 1; i >= 0; i--) B[m * W + i] = B[m * W + i + 1] && can[i] & 1;
    for (let j = m - 1; j >= 0; j--) { const [len, c] = clues[j], gap = j < m - 1 && clues[j + 1][1] === c ? 1 : 0; for (let i = n - 1; i >= 0; i--) { let v = B[j * W + i + 1] && can[i] & 1; const e = i + len; if (!v && e <= n && room[j][e]) v = gap ? e < n && can[e] & 1 && B[(j + 1) * W + e + 1] : B[(j + 1) * W + e]; B[j * W + i] = v ? 1 : 0; } }
    const out = new Array(n).fill(0); for (let i = 0; i < n; i++) if (can[i] & 1) for (let j = 0; j <= m; j++) if (F[j * W + i] && B[j * W + i + 1]) { out[i] |= 1; break; }
    for (let j = 0; j < m; j++) { const [len, c] = clues[j], before = j && clues[j - 1][1] === c ? 1 : 0, after = j < m - 1 && clues[j + 1][1] === c ? 1 : 0; let till = 0; for (let e = len; e <= n; e++) { if (!room[j][e]) continue; const s = e - len; if (!(before ? s > 0 && can[s - 1] & 1 && F[j * W + s - 1] : F[j * W + s])) continue; if (!(after ? e < n && can[e] & 1 && B[(j + 1) * W + e + 1] : B[(j + 1) * W + e])) continue; if (ends) (ends[j] = ends[j] || []).push(e); for (let i = Math.max(s, till); i < e; i++) out[i] |= 1 << c; till = e; } }
    return out;
  }

  // Everything that follows from what is known, one line after the other, rows and columns in turn.
  // Gives { known, done, rounds: how many rounds it took, wrong: a line where nothing fits any more, or -1 }
  function solve(p, start) {
    const { n } = p, all = (2 << p.threads.length) - 1, known = start ? start.slice() : new Array(n * n).fill(all), fresh = new Array(2 * n).fill(true); let rounds = 0;
    for (;;) {
      let moved = false; for (let half = 0; half < 2; half++) { let any = false; for (let k = half * n; k < half * n + n; k++) { if (!fresh[k]) continue; fresh[k] = false; const at = lineOf(n, k), out = look(at.map(i => known[i]), clue(p, k)); if (!out) return { known, done: false, rounds, wrong: k }; at.forEach((i, x) => { if (out[x] !== known[i]) { known[i] = out[x]; any = true; fresh[k < n ? n + x : x] = true; } }); } if (any) { rounds++; moved = true; } }
      if (!moved) return { known, done: known.every(v => !(v & v - 1)), rounds, wrong: -1 };
    }
  }
  const clue = (p, k) => k < p.n ? p.rows[k] : p.cols[k - p.n];

  // What to look at next. now: a thread for every place, 0 where nothing is known, -1 for certainly bare.
  // { wrong: places } if something is wrong, else { line, at: places that are certain now, with their threads (0: bare) }
  function hint(p, now) {
    const wrong = now.map((v, i) => v && (v < 0 ? 0 : v) !== p.g[i] ? i : -1).filter(i => i >= 0); if (wrong.length) return { wrong }; const all = (2 << p.threads.length) - 1, known = now.map(v => v < 0 ? 1 : v ? 1 << v : all); let best = null;
    for (let k = 0; k < 2 * p.n; k++) { const at = lineOf(p.n, k), out = look(at.map(i => known[i]), clue(p, k)), sure = []; at.forEach((i, x) => { if (!now[i] && !(out[x] & out[x] - 1)) sure.push([i, Math.log2(out[x])]); }); const real = sure.filter(q => q[1]).length; if (real && (!best || real > best.real)) best = { line: k, at: sure, real }; if (sure.length && !best) best = { line: k, at: sure, real: 0 }; }
    // nothing follows from the marks as they stand: then think with what can be known without marking it
    if (!best) { const s = solve(p, known); const i = s.known.findIndex((v, i) => !now[i] && !(v & v - 1) && v > 1); if (i < 0) return null; best = { line: Math.floor(i / p.n), at: [[i, Math.log2(s.known[i])]], real: 1 }; } return best;
  }
  // is it finished? every stitch where it belongs, nothing too much
  const done = (p, now) => now.every((v, i) => (v > 0 ? v : 0) === p.g[i]);
  // how a line stands: 1 all its runs are there, -1 nothing fits any more, 0 not yet
  function state(p, now, k) { const at = lineOf(p.n, k), c = clue(p, k), l = at.map(i => Math.max(0, now[i])), r = runs(l); if (r.length === c.length && r.every((q, i) => q[0] === c[i][0] && q[1] === c[i][1])) return 1; const all = (2 << p.threads.length) - 1; return look(at.map(i => now[i] < 0 ? 1 : now[i] ? 1 << now[i] : all), c) ? 0 : -1; }

  // which numbers of a line are settled: only one place left for them, and all of it stitched
  function settled(p, now, k) { const at = lineOf(p.n, k), c = clue(p, k), all = (2 << p.threads.length) - 1, ends = []; if (!look(at.map(i => now[i] < 0 ? 1 : now[i] ? 1 << now[i] : all), c, ends)) return c.map(() => false); return c.map(([len, t], j) => { const e = ends[j]; if (!e || e.length !== 1) return false; for (let x = e[0] - len; x < e[0]; x++) if (now[at[x]] !== t) return false; return true; }); }
  // the share of places that follow from one line alone, before any other has helped
  function alone(p) { const all = (2 << p.threads.length) - 1, sure = new Set(); for (let k = 0; k < 2 * p.n; k++) { const at = lineOf(p.n, k), out = look(at.map(() => all), clue(p, k)); at.forEach((i, x) => { if (!(out[x] & out[x] - 1)) sure.add(i); }); } return sure.size / p.n / p.n; }

  // a picture with its numbers, whether or not it can be worked out line by line
  function pattern(m) { const { n } = m, rows = [], cols = []; for (let k = 0; k < n; k++) { rows.push(runs(lineOf(n, k).map(i => m.g[i]))); cols.push(runs(lineOf(n, n + k).map(i => m.g[i]))); } return Object.assign({}, m, { rows, cols }); }
  // Where two pictures would fit the same numbers, change a stitch or two at the edge of something until only one does.
  // Gives the pattern, or null if that would take too much
  function mend(m, r, most) {
    let p = pattern(m), s = solve(p), open = s.known.reduce((a, v) => a + (v & v - 1 ? 1 : 0), 0), changed = 0; const { n } = m;
    for (let j = 0; j < 40 && open && changed < most; j++) {
      const l = s.known.map((v, i) => v & v - 1 ? i : -1).filter(i => i >= 0), i = r.pick(l), x = i % n, y = Math.floor(i / n), near = [...new Set([x && m.g[i - 1], x < n - 1 && m.g[i + 1], y && m.g[i - n], y < n - 1 && m.g[i + n], 0].map(Number))].filter(c => c !== m.g[i]); if (!near.length) continue;
      const g = m.g.slice(); g[i] = r.pick(near); const q = pattern({ ...m, g }), t = solve(q), left = t.known.reduce((a, v) => a + (v & v - 1 ? 1 : 0), 0); if (left < open) { m = { ...m, g }; p = q; s = t; open = left; changed++; }
    }
    return open || new Set(p.g).size - (p.g.includes(0) ? 1 : 0) < p.threads.length ? null : Object.assign(p, { rounds: s.rounds, changed });
  }
  // The word can be the name of something: then that's what comes out. Otherwise any picture that makes a good puzzle.
  function make(seed, size) {
    const S = SIZES[size], r = C.rng(`stitch:${size}:${seed}`), own = M.called(seed), can = M.IDS.filter(id => M.LIST[id].from <= S.n), ids = own && can.includes(own) ? [own] : r.shuffle(can); let best = null, tries = 0;
    for (let round = 0; round < 40 && tries < 240; round++) for (const id of ids) for (let j = 0; j < 6; j++) {
      const m = M.draw(id, S.n, r); if (m.threads.length > S.threads || m.threads.length < 2) continue; tries++; const p = mend(m, r, Math.round(S.n * S.n / 90)); if (!p) continue; const a = alone(p), most = [p.rows, p.cols].map(l => Math.max(...l.map(c => c.length)));
      const off = Math.max(0, most[0] - S.rows) + Math.max(0, most[1] - S.cols) + Math.max(0, S.rounds[0] - p.rounds, p.rounds - S.rounds[1]) + Math.max(0, a - S.alone) * 10; Object.assign(p, { seed, size, tries, alone: a, most }); if (!off) return p; if (!best || off < best.off) best = Object.assign(p, { off });
    }
    return best;
  }

  window.Stitch = { SIZES, runs, lineOf, look, solve, clue, hint, done, state, settled, alone, pattern, mend, make };
})();
