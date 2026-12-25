/* Lanterns — the rules. Two players hang lanterns on a garden grid. A straight lantern lights
   its row and column, a slanted one its diagonals, until the light meets a lantern, a stone or
   the edge. You may not hang a lantern where your opponent's light falls. After your turn, any
   enemy lantern lit by two or more of your lanterns goes out (and its light with it, which can
   put out more). When nobody can hang another lantern, whoever has more still burning wins.
   Exposes window.Lanterns. Moves are numbers: cell * 2 + kind (0 straight, 1 slanted). */
(function () {
  'use strict';

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  // rays[(i * 8 + d)] -> cells from i outward in direction d, as a slice of one flat array
  function makeRays(W, H) {
    const N = W * H, start = new Int32Array(N * 8 + 1), cells = [];
    for (let i = 0; i < N; i++) {
      const x0 = i % W, y0 = (i / W) | 0;
      for (let d = 0; d < 8; d++) {
        start[i * 8 + d] = cells.length;
        let x = x0 + DIRS[d][0], y = y0 + DIRS[d][1];
        while (x >= 0 && y >= 0 && x < W && y < H) { cells.push(y * W + x); x += DIRS[d][0]; y += DIRS[d][1]; }
      }
    }
    start[N * 8] = cells.length;
    return { start, cells: Int16Array.from(cells) };
  }
  const rayCache = new Map();
  function raysFor(W, H) {
    const k = W + 'x' + H;
    if (!rayCache.has(k)) rayCache.set(k, makeRays(W, H));
    return rayCache.get(k);
  }

  function create(o = {}) {
    const W = o.W || 7, H = o.H || 7, N = W * H;
    const s = {
      W, H, N, rays: raysFor(W, H), threshold: o.threshold || 2,
      cell: new Int8Array(N), kind: new Int8Array(N),
      lit: [null, new Int8Array(N), new Int8Array(N)],
      supply: [0, o.supply || 12, (o.supply || 12) + (o.bonus || 0)],
      toMove: 1, ply: 0, over: false, passed: 0, tie: o.tie || 'second', shared: !!o.shared,
    };
    for (const i of o.stones || []) s.cell[i] = 3;
    relight(s);
    return s;
  }

  function clone(s) {
    return {
      W: s.W, H: s.H, N: s.N, rays: s.rays, threshold: s.threshold,
      cell: s.cell.slice(), kind: s.kind.slice(),
      lit: [null, s.lit[1].slice(), s.lit[2].slice()],
      supply: s.supply.slice(), toMove: s.toMove, ply: s.ply, over: s.over, passed: s.passed, tie: s.tie, shared: s.shared,
    };
  }

  // the same, into a state that's already there: the search does this for every game it imagines
  function copy(t, s) {
    t.cell.set(s.cell); t.kind.set(s.kind); t.lit[1].set(s.lit[1]); t.lit[2].set(s.lit[2]);
    t.supply[1] = s.supply[1]; t.supply[2] = s.supply[2];
    t.toMove = s.toMove; t.ply = s.ply; t.over = s.over; t.passed = s.passed;
    return t;
  }

  // all the light, from scratch
  function relight(s) {
    const { cell, kind, N } = s, l1 = s.lit[1], l2 = s.lit[2], st = s.rays.start, rc = s.rays.cells;
    l1.fill(0); l2.fill(0);
    for (let i = 0; i < N; i++) {
      const p = cell[i];
      if (p !== 1 && p !== 2) continue;
      const lit = p === 1 ? l1 : l2, d0 = kind[i] * 4;
      for (let d = d0; d < d0 + 4; d++) {
        for (let r = st[i * 8 + d], e = st[i * 8 + d + 1]; r < e; r++) {
          const j = rc[r];
          lit[j]++;
          if (cell[j] !== 0) break;
        }
      }
    }
  }

  // add n to the light of p along one ray, up to and including the first thing in its way
  function shine(s, lit, i, d, n) {
    const st = s.rays.start, rc = s.rays.cells, cell = s.cell, e = st[i * 8 + d + 1];
    for (let r = st[i * 8 + d]; r < e; r++) { const j = rc[r]; lit[j] += n; if (cell[j] !== 0) return; }
  }
  // Whatever stands at i begins (n = -1) or stops (n = 1) to block the light that comes through:
  // look each way for the first thing there; if it's a lantern shining this way, its light
  // on the far side of i changes. DIRS holds opposite directions as (0,1) (2,3) (4,7) (5,6).
  const BACK = [1, 0, 3, 2, 7, 6, 5, 4];
  function through(s, i, n) {
    const st = s.rays.start, rc = s.rays.cells, cell = s.cell, kind = s.kind;
    for (let d = 0; d < 8; d++) {
      for (let r = st[i * 8 + d], e = st[i * 8 + d + 1]; r < e; r++) {
        const j = rc[r], p = cell[j];
        if (p === 0) continue;
        if (p !== 3 && kind[j] === d >> 2) shine(s, s.lit[p], i, BACK[d], n);
        break;
      }
    }
  }
  function hang(s, i, p, k) {
    through(s, i, -1);
    s.cell[i] = p; s.kind[i] = k;
    for (let d = k * 4; d < k * 4 + 4; d++) shine(s, s.lit[p], i, d, 1);
  }
  function putOut(s, i) {
    const p = s.cell[i], k = s.kind[i];
    for (let d = k * 4; d < k * 4 + 4; d++) shine(s, s.lit[p], i, d, -1);
    s.cell[i] = 0;
    through(s, i, 1);
  }

  // which cells light falls on from a single lantern at i (for drawing beams and previews)
  function beam(s, i, k, cellArr) {
    const out = [], st = s.rays.start, rc = s.rays.cells, cell = cellArr || s.cell;
    for (let d = k * 4; d < k * 4 + 4; d++) {
      const ray = [];
      for (let r = st[i * 8 + d], e = st[i * 8 + d + 1]; r < e; r++) {
        const j = rc[r];
        ray.push(j);
        if (cell[j] !== 0) break;
      }
      out.push(ray);
    }
    return out;
  }

  // you may hang a lantern in darkness, or (with the shared rule) anywhere your own light falls
  const canPlace = (s, p, i) => s.cell[i] === 0 && (s.lit[3 - p][i] === 0 || (s.shared && s.lit[p][i] > 0));
  function hasMove(s, p) {
    if (s.supply[p] <= 0) return false;
    for (let i = 0; i < s.N; i++) if (canPlace(s, p, i)) return true;
    return false;
  }
  function legalMoves(s, out) {
    const p = s.toMove;
    let n = 0;
    if (s.over || s.supply[p] <= 0) return n;
    for (let i = 0; i < s.N; i++) if (canPlace(s, p, i)) { out[n++] = i * 2; out[n++] = i * 2 + 1; }
    return n;
  }

  // every lantern of `who` in too much of `by`'s light goes out at once, which may let light
  // through to more of them, so again until none is left
  const dying = new Int16Array(400);
  function darken(s, who, by, waves) {
    const lit = s.lit[by], cell = s.cell, th = s.threshold, N = s.N;
    for (;;) {
      let n = 0;
      for (let j = 0; j < N; j++) if (lit[j] >= th && cell[j] === who) dying[n++] = j;
      if (!n) return;
      if (waves) waves.push({ who, cells: Array.from(dying.subarray(0, n)) });
      for (let k = 0; k < n; k++) putOut(s, dying[k]);
    }
  }

  // play a move; with record, returns the lanterns that went out, in waves: [{ who, cells }]
  function play(s, m, record) {
    const p = s.toMove, q = 3 - p;
    hang(s, m >> 1, p, m & 1);
    s.supply[p]--; s.ply++;
    const waves = record ? [] : null;
    // the mover's light acts first; then a lantern of theirs that stands in two of the
    // other side's lights (only possible under the shared rule) goes out too
    darken(s, q, p, waves);
    darken(s, p, q, waves);
    // the other player moves next if they can; otherwise this player goes again, or it's over
    if (hasMove(s, q)) { s.toMove = q; s.passed = 0; }
    else if (hasMove(s, p)) { s.toMove = p; s.passed = q; }
    else { s.over = true; s.passed = 0; }
    return waves;
  }

  function count(s) {
    let a = 0, b = 0;
    for (let i = 0; i < s.N; i++) { if (s.cell[i] === 1) a++; else if (s.cell[i] === 2) b++; }
    return [0, a, b];
  }
  // cells lit by one player only (empty ones), used to break ties
  function glow(s) {
    let a = 0, b = 0;
    for (let i = 0; i < s.N; i++) {
      if (s.cell[i] !== 0) continue;
      if (s.lit[1][i] && !s.lit[2][i]) a++; else if (s.lit[2][i] && !s.lit[1][i]) b++;
    }
    return [0, a, b];
  }
  // 1 or 2, or 0 for a true draw. A tie goes to the second player (like komi in go),
  // or optionally to whoever has more glowing ground
  function winner(s) {
    const c = count(s);
    if (c[1] !== c[2]) return c[1] > c[2] ? 1 : 2;
    if (s.tie === 'second') return 2;
    if (s.tie === 'first') return 1;
    const g = glow(s);
    if (g[1] !== g[2]) return g[1] > g[2] ? 1 : 2;
    return 0;
  }

  // a garden from a seed: a few stones, never in symmetric pairs (so neither side can just
  // copy the other's moves), and never so many that a row is cut off
  function garden(rng, W = 7, H = 7) {
    const N = W * H, stones = new Set();
    const want = rng.int(3, 6);
    let guard = 0;
    while (stones.size < want && guard++ < 200) {
      const x = rng.int(0, W - 1), y = rng.int(0, H - 1), i = y * W + x, mirror = (H - 1 - y) * W + (W - 1 - x);
      if (stones.has(i) || stones.has(mirror) || i === mirror) continue;
      let near = false;
      for (const j of stones) { const dx = Math.abs(j % W - x), dy = Math.abs(((j / W) | 0) - y); if (dx <= 1 && dy <= 1) near = true; }
      if (near) continue;
      stones.add(i);
    }
    return [...stones].sort((a, b) => a - b);
  }

  window.Lanterns = { create, clone, copy, relight, beam, canPlace, hasMove, legalMoves, play, count, glow, winner, garden, DIRS };
})();
