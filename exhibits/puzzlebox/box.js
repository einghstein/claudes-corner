/* Puzzle box: the rules of the tilting box, a solver and a level generator.
   Shared by the page (app.js) and by tools/puzzlebox_check.js.

   The box is a grid of cells. Tilting it sends every marble and wooden block rolling
   the same way at once, until a wall, a pillar, a raised pin or another piece stops it.
   A marble that rolls over an open hole drops in: the right colour is home, the wrong
   one jams the box. Felt stops whatever rolls onto it. A brass pin stays up until every
   hole of its colour is filled. Blocks never drop; they only get in the way. */
(function () {
  'use strict';
  const C = window.Corner;

  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const DIRS = ['up', 'right', 'down', 'left'];
  const MARBLE = 'abcd', HOLE = 'ABCD', PIN = '1234';

  // ------------------------------------------------------------------ level data
  // A spec is plain data: { w, h, solid, wallE, wallS, felt (0/1 per cell),
  //   holes: [[cell, colour]], pins: [[cell, colour]], marbles: [[cell, colour]], blocks: [cell] }.
  // wallE[c] is a wall on the east side of cell c, wallS[c] one on its south side.

  function blankSpec(w, h) {
    const n = w * h, z = () => new Array(n).fill(0);
    return { w, h, solid: z(), wallE: z(), wallS: z(), felt: z(), holes: [], pins: [], marbles: [], blocks: [] };
  }

  function cloneSpec(s) {
    return {
      w: s.w, h: s.h, solid: s.solid.slice(), wallE: s.wallE.slice(), wallS: s.wallS.slice(), felt: s.felt.slice(),
      holes: s.holes.map(a => a.slice()), pins: s.pins.map(a => a.slice()),
      marbles: s.marbles.map(a => a.slice()), blocks: s.blocks.slice(),
    };
  }

  // "w/h/cells/walls": one character per cell (. empty, # pillar, ~ felt, x block,
  // a-d marble, A-D hole, 1-4 pin) and one digit per cell (1 east wall + 2 south wall).
  function encode(s) {
    const at = new Array(s.w * s.h).fill('.');
    for (let i = 0; i < at.length; i++) { if (s.solid[i]) at[i] = '#'; else if (s.felt[i]) at[i] = '~'; }
    for (const [c, k] of s.holes) at[c] = HOLE[k];
    for (const [c, k] of s.pins) at[c] = PIN[k];
    for (const [c, k] of s.marbles) at[c] = MARBLE[k];
    for (const c of s.blocks) at[c] = 'x';
    let wl = '';
    for (let i = 0; i < at.length; i++) wl += (s.wallE[i] ? 1 : 0) + (s.wallS[i] ? 2 : 0);
    return s.w + '/' + s.h + '/' + at.join('') + '/' + wl;
  }

  function decode(str) {
    const [w, h, g, wl] = String(str).split('/');
    const s = blankSpec(+w, +h);
    if (!(s.w >= 2 && s.h >= 2 && g && g.length === s.w * s.h && wl && wl.length === g.length)) throw new Error('bad box');
    for (let i = 0; i < g.length; i++) {
      const ch = g[i], v = +wl[i];
      s.wallE[i] = v & 1; s.wallS[i] = (v >> 1) & 1;
      if (ch === '#') s.solid[i] = 1;
      else if (ch === '~') s.felt[i] = 1;
      else if (ch === 'x') s.blocks.push(i);
      else if (MARBLE.includes(ch)) s.marbles.push([i, MARBLE.indexOf(ch)]);
      else if (HOLE.includes(ch)) s.holes.push([i, HOLE.indexOf(ch)]);
      else if (PIN.includes(ch)) s.pins.push([i, PIN.indexOf(ch)]);
    }
    return s;
  }

  // ------------------------------------------------------------------ the rules
  function build(s) {
    const w = s.w, h = s.h, n = w * h;
    const L = { w, h, n, spec: s };
    L.solid = Uint8Array.from(s.solid); L.felt = Uint8Array.from(s.felt);
    L.wallE = Uint8Array.from(s.wallE); L.wallS = Uint8Array.from(s.wallS);
    // the next cell in each direction, or -1 where the rim, a wall or a pillar is in the way
    L.nb = new Int16Array(n * 4);
    for (let c = 0; c < n; c++) {
      const x = c % w, y = (c / w) | 0;
      for (let d = 0; d < 4; d++) {
        let t = -1;
        if (d === 0) { if (y > 0 && !L.wallS[c - w]) t = c - w; }
        else if (d === 1) { if (x < w - 1 && !L.wallE[c]) t = c + 1; }
        else if (d === 2) { if (y < h - 1 && !L.wallS[c]) t = c + w; }
        else if (x > 0 && !L.wallE[c - 1]) t = c - 1;
        if (t >= 0 && L.solid[t]) t = -1;
        L.nb[c * 4 + d] = t;
      }
    }
    L.holeAt = new Int8Array(n).fill(-1);
    L.holeCell = []; L.holeCol = []; L.colMask = [0, 0, 0, 0];
    s.holes.forEach(([c, k], i) => { L.holeAt[c] = i; L.holeCell.push(c); L.holeCol.push(k); L.colMask[k] |= 1 << i; });
    L.allHoles = (1 << s.holes.length) - 1;
    L.pinAt = new Int8Array(n).fill(-1);
    L.pins = s.pins.map(p => p.slice());
    for (const [c, k] of s.pins) L.pinAt[c] = k;
    // marbles sorted by colour, then blocks; each run of look-alike pieces is a group
    const ms = s.marbles.slice().sort((a, b) => a[1] - b[1]);
    L.nM = ms.length; L.nB = s.blocks.length; L.np = L.nM + L.nB;
    L.mCol = ms.map(m => m[1]);
    L.start = new Int16Array(L.np);
    ms.forEach((m, i) => { L.start[i] = m[0]; });
    s.blocks.forEach((c, i) => { L.start[L.nM + i] = c; });
    L.groups = [];
    for (let i = 0; i < L.nM;) { let j = i; while (j < L.nM && L.mCol[j] === L.mCol[i]) j++; L.groups.push([i, j]); i = j; }
    if (L.nB) L.groups.push([L.nM, L.np]);
    L.base = n + 1;
    L._occ = new Int8Array(n); L._ord = new Int16Array(L.np); L._proj = new Int16Array(L.np);
    return L;
  }

  const pinUp = (L, k, fill) => (fill & L.colMask[k]) !== L.colMask[k];

  // Tilt the box towards d. p holds piece positions (marbles first; -1 once a marble has
  // dropped), fill the filled holes as bits. The new positions go to out; res gets
  // { fill, dead, moved }. With a trace array, one entry per piece is pushed:
  // { i, from, path, stop: wall|piece|pin|felt|hole, by, hole, wrong }.
  // Pins only drop once everything has come to rest.
  function tilt(L, p, fill, d, out, res, trace) {
    const np = L.np, occ = L._occ, ord = L._ord, proj = L._proj, w = L.w;
    let m = 0;
    for (let i = 0; i < np; i++) {
      const c = p[i];
      out[i] = c;
      if (c < 0) continue;
      occ[c] = i + 1;
      const x = c % w, y = (c / w) | 0;
      const v = d === 0 ? -y : d === 1 ? x : d === 2 ? y : -x;
      let j = m++;
      while (j > 0 && proj[j - 1] < v) { proj[j] = proj[j - 1]; ord[j] = ord[j - 1]; j--; }
      proj[j] = v; ord[j] = i;
    }
    let f = fill, dead = false, moved = false;
    for (let k = 0; k < m; k++) {
      const i = ord[k], isM = i < L.nM;
      let c = p[i], stop = 'wall', by = -1, hole = -1;
      occ[c] = 0;
      const path = trace ? [c] : null;
      for (;;) {
        const t = L.nb[c * 4 + d];
        if (t < 0) { stop = 'wall'; break; }
        if (occ[t]) { stop = 'piece'; by = occ[t] - 1; break; }
        const pk = L.pinAt[t];
        if (pk >= 0 && pinUp(L, pk, fill)) { stop = 'pin'; by = t; break; }
        c = t;
        if (path) path.push(c);
        const hh = L.holeAt[c];
        if (isM && hh >= 0 && !((f >> hh) & 1)) {
          f |= 1 << hh; hole = hh; stop = 'hole';
          if (L.holeCol[hh] !== L.mCol[i]) dead = true;
          break;
        }
        if (L.felt[c]) { stop = 'felt'; by = c; break; }
      }
      if (c !== p[i]) moved = true;
      if (hole >= 0) out[i] = -1;
      else { out[i] = c; occ[c] = i + 1; }
      if (trace) trace.push({ i, from: p[i], path, stop, by, hole, wrong: hole >= 0 && L.holeCol[hole] !== L.mCol[i] });
    }
    for (let i = 0; i < np; i++) if (out[i] >= 0) occ[out[i]] = 0;
    res.fill = f; res.dead = dead; res.moved = moved;
    return res;
  }

  // Look-alike pieces are interchangeable: sort each group so equal positions share one key.
  function canon(L, p) {
    for (const [a, b] of L.groups) {
      for (let i = a + 1; i < b; i++) {
        const v = p[i];
        let j = i;
        while (j > a && p[j - 1] > v) { p[j] = p[j - 1]; j--; }
        p[j] = v;
      }
    }
    return p;
  }

  function keyOf(L, p, fill) {
    let k = fill;
    for (let i = 0; i < L.np; i++) k = k * L.base + (p[i] + 1);
    return k;
  }

  function isGoal(L, p, dead) {
    if (dead) return false;
    for (let i = 0; i < L.nM; i++) if (p[i] >= 0) return false;
    return true;
  }

  // ------------------------------------------------------------------ search
  // One shared workspace, grown as needed, so the generator doesn't churn memory.
  // (The workbench has one of its own, which keeps the positions for as long as someone looks at them.)
  const newSpace = () => ({ cap: 0, np: 0 }), OURS = newSpace();
  function workspace(WS, cap, np) {
    if (WS.cap >= cap && WS.np >= np) return WS;
    cap = Math.max(cap, WS.cap); np = Math.max(np, WS.np);
    WS.cap = cap; WS.np = np;
    WS.P = new Int16Array(cap * np); WS.F = new Int32Array(cap); WS.PAR = new Int32Array(cap);
    WS.PD = new Int8Array(cap); WS.DEP = new Int32Array(cap); WS.FL = new Uint8Array(cap);
    WS.E = new Int32Array(cap * 4); WS.G = new Int32Array(cap); WS.Q = new Int32Array(cap);
    WS.IN = new Int32Array(cap + 1); WS.REV = new Int32Array(cap * 4);
    return WS;
  }

  // Breadth-first search over every state reachable from (startP, startFill).
  // Returns { count, goal, len, capped, path } and leaves the states in o.ws, or in the shared workspace.
  // exploring() does the same in pieces: it stops to breathe after every o.every states.
  function explore(L, o) { return run(exploring(L, o)); }
  function* exploring(L, o) {
    o = o || {};
    const max = o.max || 40000, np = L.np, every = o.every || Infinity;
    const ws = workspace(o.ws || OURS, Math.min(max + 8, 1 << 20) , Math.max(1, np));
    const { P, F, PAR, PD, DEP, FL, E } = ws;
    const stride = ws.np;
    const seen = new Map();
    const tmp = new Int16Array(np), res = { fill: 0, dead: false, moved: false };
    let count = 0, goal = -1, capped = false;
    function add(p, fill, dead, parent, dir, depth) {
      const id = count++;
      for (let i = 0; i < np; i++) P[id * stride + i] = p[i];
      F[id] = fill; PAR[id] = parent; PD[id] = dir; DEP[id] = depth;
      FL[id] = dead ? 1 : isGoal(L, p, false) ? 2 : 0;
      seen.set(keyOf(L, p, fill), id);
      return id;
    }
    const p0 = canon(L, Int16Array.from(o.startP || L.start));
    add(p0, o.startFill || 0, !!o.startDead, -1, -1, 0);
    if (FL[0] === 2) goal = 0;
    const cur = new Int16Array(np);
    let rest = every;
    for (let s = 0; s < count && !(o.stopAtGoal && goal >= 0); s++) {
      if (--rest <= 0) { rest = every; yield count; }
      if (o.graph) for (let d = 0; d < 4; d++) E[s * 4 + d] = -1;
      if (FL[s]) continue;
      if (count + 4 > max) { capped = true; break; }
      for (let i = 0; i < np; i++) cur[i] = P[s * stride + i];
      for (let d = 0; d < 4; d++) {
        tilt(L, cur, F[s], d, tmp, res);
        if (!res.moved) continue;
        canon(L, tmp);
        let id = seen.get(keyOf(L, tmp, res.fill));
        if (id === undefined) {
          id = add(tmp, res.fill, res.dead, s, d, DEP[s] + 1);
          if (goal < 0 && FL[id] === 2) goal = id;
        }
        if (o.graph) E[s * 4 + d] = id;
      }
    }
    const path = [];
    if (goal >= 0) for (let s = goal; PAR[s] >= 0; s = PAR[s]) path.unshift(PD[s]);
    return { count, goal, len: goal >= 0 ? DEP[goal] : -1, capped, path };
  }

  // Shortest way out from a position, as a list of directions; null if there is none.
  function solve(L, p, fill, dead, max) {
    if (dead) return null;
    const r = explore(L, { startP: p, startFill: fill, stopAtGoal: true, max: max || 200000 });
    return r.goal >= 0 ? r.path : r.capped ? undefined : null;
  }

  // Replays a solution, counting what it uses: marbles stopped by marbles or blocks,
  // stops on felt, stops at pins and how far everything rolls.
  function replay(L, dirs) {
    let p = Int16Array.from(L.start), fill = 0;
    const out = new Int16Array(L.np), res = { fill: 0, dead: false, moved: false };
    const u = { inter: 0, byBlock: 0, feltUsed: new Set(), pinUsed: new Set(), roll: 0, multi: 0 };
    for (const d of dirs) {
      const tr = [];
      tilt(L, p, fill, d, out, res, tr);
      let interHere = false, movers = 0;
      for (const t of tr) {
        const moved = t.path.length - 1;
        u.roll += moved;
        if (moved > 0) movers++;
        if (t.stop === 'piece' && moved > 0) interHere = true;
        if (t.stop === 'piece' && t.i < L.nM && t.by >= L.nM) u.byBlock++;
        if (t.stop === 'felt') u.feltUsed.add(t.by);
        if (t.stop === 'pin') u.pinUsed.add(t.by);
      }
      if (interHere) u.inter++;
      if (movers > 1) u.multi++;
      p = Int16Array.from(out); fill = res.fill;
    }
    return u;
  }

  // Everything the generator wants to know about a box. With o.map also a map of its positions:
  // for each one how many tilts it is from the start (far), how many are left to go (left, -1 for never),
  // what it is (kind: 1 jammed, 2 open), where each tilt leads (to), and the shortest way through (way).
  function analyse(L, max, o) { return run(analysing(L, max, o)); }
  function* analysing(L, max, o) {
    o = o || {};
    const ws = o.ws || OURS, ex = yield* exploring(L, { graph: true, max: max || 30000, ws, every: o.every });
    const a = { len: ex.len, states: ex.count, capped: ex.capped, path: ex.path };
    if (o.map && !ex.capped && ex.len < 0) a.map = chart(ws, ex, null);
    if (ex.len < 0 || ex.capped) return a;
    const n = ex.count, E = ws.E, IN = ws.IN, REV = ws.REV, G = ws.G, Q = ws.Q;
    // reverse edges, then distances to the nearest way out
    IN.fill(0, 0, n + 1);
    for (let s = 0; s < n; s++) for (let d = 0; d < 4; d++) { const t = E[s * 4 + d]; if (t >= 0) IN[t + 1]++; }
    for (let s = 0; s < n; s++) IN[s + 1] += IN[s];
    const fillAt = Int32Array.from(IN.subarray(0, n));
    for (let s = 0; s < n; s++) for (let d = 0; d < 4; d++) { const t = E[s * 4 + d]; if (t >= 0) REV[fillAt[t]++] = s; }
    G.fill(-1, 0, n);
    let qh = 0, qt = 0;
    for (let s = 0; s < n; s++) if (ws.FL[s] === 2) { G[s] = 0; Q[qt++] = s; }
    while (qh < qt) {
      const s = Q[qh++];
      for (let k = IN[s]; k < IN[s + 1]; k++) { const u = REV[k]; if (G[u] < 0) { G[u] = G[s] + 1; Q[qt++] = u; } }
    }
    let trapped = 0, dead = 0;
    for (let s = 0; s < n; s++) { if (G[s] < 0) trapped++; if (ws.FL[s] === 1) dead++; }
    a.trap = trapped / n;
    a.dead = dead / n;
    if (o.map) a.map = chart(ws, ex, G);
    // tempting wrong turns along the way: moves from a state on the solution into a dead end
    let s = 0, danger = 0, forks = 0;
    for (const d of ex.path) {
      let good = 0;
      for (let k = 0; k < 4; k++) {
        const t = E[s * 4 + k];
        if (t < 0) continue;
        if (G[t] < 0) danger++;
        else if (G[t] === G[s] - 1) good++;
      }
      if (good > 1) forks++;
      s = E[s * 4 + d];
    }
    a.danger = danger;
    a.forks = forks;
    let firstOpen = 0;
    for (let k = 0; k < 4; k++) { const t = E[k]; if (t >= 0 && G[t] >= 0) firstOpen++; }
    a.firstOpen = firstOpen;
    Object.assign(a, replay(L, ex.path));
    const sp = L.spec;
    a.walls = sp.wallE.reduce((x, y) => x + y, 0) + sp.wallS.reduce((x, y) => x + y, 0);
    a.pillars = sp.solid.reduce((x, y) => x + y, 0);
    a.feltN = sp.felt.reduce((x, y) => x + y, 0);
    a.idle = (a.feltN - a.feltUsed.size) + (sp.pins.length - a.pinUsed.size);
    a.blockIdle = L.nB && !a.byBlock ? 1 : 0;
    return a;
  }

  function chart(ws, ex, G) {
    const n = ex.count, m = { n, far: ws.DEP.slice(0, n), left: G ? G.slice(0, n) : new Int32Array(n).fill(-1), kind: ws.FL.slice(0, n), to: ws.E.slice(0, n * 4), way: [0] };
    for (const d of ex.path) m.way.push(m.to[m.way[m.way.length - 1] * 4 + d]);
    return m;
  }

  // ------------------------------------------------------------------ the generator
  // A recipe: { w, h, marbles: [count per colour], blocks, felt, pins: [colours], lo, hi,
  //             wallP, solidP, iters }. lo..hi is the length of the shortest solution wanted.

  function score(a, rc) {
    if (!a || a.len < 0 || a.capped) return -Infinity;
    if (a.len < 2) return -Infinity;
    const lo = rc.lo, hi = rc.hi;
    let s = a.len <= hi ? a.len : hi - 1.5 * (a.len - hi);
    if (a.len < lo) s -= 1.5 * (lo - a.len);
    s += 2.2 * Math.min(a.trap, 0.75);
    s += 0.35 * Math.min(a.inter, 5);
    s += 0.2 * Math.min(a.danger, 10);
    s -= 0.25 * a.forks;
    s -= 1.6 * a.idle + 1.4 * a.blockIdle;
    s -= 0.06 * (a.walls + 2 * a.pillars);
    if (a.firstOpen > 2) s -= 0.3 * (a.firstOpen - 2);
    return s;
  }

  function occupied(s) {
    const o = new Uint8Array(s.w * s.h);
    for (let i = 0; i < o.length; i++) if (s.solid[i] || s.felt[i]) o[i] = 1;
    for (const [c] of s.holes) o[c] = 1;
    for (const [c] of s.pins) o[c] = 1;
    for (const [c] of s.marbles) o[c] = 1;
    for (const c of s.blocks) o[c] = 1;
    return o;
  }

  function freeCell(r, s, o) {
    o = o || occupied(s);
    const n = s.w * s.h;
    for (let t = 0; t < 40; t++) { const c = r.int(0, n - 1); if (!o[c]) return c; }
    for (let c = 0; c < n; c++) if (!o[c]) return c;
    return -1;
  }

  // a free neighbour of c, or a random free cell
  function nudge(r, s, c, o) {
    const x = c % s.w, y = (c / s.w) | 0, d = r.int(0, 3), nx = x + DX[d], ny = y + DY[d];
    if (nx >= 0 && ny >= 0 && nx < s.w && ny < s.h && !o[ny * s.w + nx]) return ny * s.w + nx;
    return freeCell(r, s, o);
  }

  function randomSpec(r, rc) {
    const s = blankSpec(rc.w, rc.h), n = rc.w * rc.h;
    for (let c = 0; c < n; c++) {
      const x = c % s.w, y = (c / s.w) | 0;
      if (x < s.w - 1 && r() < (rc.wallP ?? 0.14)) s.wallE[c] = 1;
      if (y < s.h - 1 && r() < (rc.wallP ?? 0.14)) s.wallS[c] = 1;
      if (r() < (rc.solidP ?? 0.04)) s.solid[c] = 1;
    }
    const put = () => freeCell(r, s);
    rc.marbles.forEach((count, k) => {
      for (let i = 0; i < count; i++) { s.holes.push([put(), k]); s.marbles.push([put(), k]); }
    });
    for (let i = 0; i < (rc.blocks || 0); i++) s.blocks.push(put());
    for (let i = 0; i < (rc.felt || 0); i++) s.felt[put()] = 1;
    for (const k of rc.pins || []) s.pins.push([put(), k]);
    return s;
  }

  function mutate(r, s0) {
    const s = cloneSpec(s0), n = s.w * s.h, o = occupied(s);
    const k = r();
    if (k < 0.42) {
      const c = r.int(0, n - 1), x = c % s.w, y = (c / s.w) | 0;
      if (r() < 0.5) { if (x >= s.w - 1) return null; s.wallE[c] ^= 1; }
      else { if (y >= s.h - 1) return null; s.wallS[c] ^= 1; }
    } else if (k < 0.5) {
      const c = r.int(0, n - 1);
      if (s.solid[c]) s.solid[c] = 0;
      else if (!o[c]) s.solid[c] = 1;
      else return null;
    } else {
      // move one of the things in the box, to a neighbouring cell or anywhere
      const things = [];
      s.marbles.forEach((m, i) => things.push(['m', i]));
      s.holes.forEach((m, i) => things.push(['h', i]));
      s.pins.forEach((m, i) => things.push(['p', i]));
      s.blocks.forEach((m, i) => things.push(['b', i]));
      for (let c = 0; c < n; c++) if (s.felt[c]) things.push(['f', c]);
      const [kind, i] = r.pick(things);
      const from = kind === 'm' ? s.marbles[i][0] : kind === 'h' ? s.holes[i][0] : kind === 'p' ? s.pins[i][0] : kind === 'b' ? s.blocks[i] : i;
      const to = r() < 0.6 ? nudge(r, s, from, o) : freeCell(r, s, o);
      if (to < 0) return null;
      if (kind === 'm') s.marbles[i][0] = to;
      else if (kind === 'h') s.holes[i][0] = to;
      else if (kind === 'p') s.pins[i][0] = to;
      else if (kind === 'b') s.blocks[i] = to;
      else { s.felt[i] = 0; s.felt[to] = 1; }
    }
    return s;
  }

  // Simulated annealing on the layout, then a tidy-up that takes away every wall and
  // pillar the puzzle doesn't need. A generator function: it yields now and then so a
  // page can spread the work over frames; run(gen) drives it to the end.
  function* generator(seed, rc) {
    const r = C.rng('puzzlebox:' + seed);
    const iters = rc.iters || 600, max = rc.max || 30000;
    const evalSpec = s => { const a = analyse(build(s), max); return [a, score(a, rc)]; };
    let cur = null, curA = null, curS = -Infinity;
    for (let t = 0; t < 400 && curS === -Infinity; t++) {
      const s = randomSpec(r, rc);
      const [a, sc] = evalSpec(s);
      if (sc > -Infinity) { cur = s; curA = a; curS = sc; }
      if (t % 10 === 9) yield { phase: 'start', t };
    }
    if (!cur) return null;
    let best = cur, bestA = curA, bestS = curS;
    for (let it = 0; it < iters; it++) {
      const T = 1.0 * Math.pow(0.04, it / iters);
      const s = mutate(r, cur);
      if (s) {
        const [a, sc] = evalSpec(s);
        if (sc > -Infinity && (sc >= curS || r() < Math.exp((sc - curS) / T))) {
          cur = s; curA = a; curS = sc;
          if (sc > bestS) { best = s; bestA = a; bestS = sc; }
        }
      }
      if (it % 8 === 7) yield { phase: 'anneal', it, iters, best: bestS };
    }
    // tidy: try taking away each wall and pillar
    const parts = [];
    for (let c = 0; c < best.w * best.h; c++) {
      if (best.wallE[c]) parts.push(['wallE', c]);
      if (best.wallS[c]) parts.push(['wallS', c]);
      if (best.solid[c]) parts.push(['solid', c]);
    }
    r.shuffle(parts);
    for (let i = 0; i < parts.length; i++) {
      const [key, c] = parts[i];
      const s = cloneSpec(best);
      s[key][c] = 0;
      const [a, sc] = evalSpec(s);
      if (sc >= bestS - 0.02 && a.len >= Math.min(bestA.len, rc.hi)) { best = s; bestA = a; bestS = sc; }
      if (i % 8 === 7) yield { phase: 'tidy', i, of: parts.length };
    }
    return { spec: best, code: encode(best), a: bestA, score: bestS };
  }

  function run(gen) {
    for (;;) { const s = gen.next(); if (s.done) return s.value; }
  }

  // Recipes for a box made from a word, by difficulty.
  function recipeFor(seed, level) {
    const r = C.rng('recipe:' + level + ':' + seed);
    if (level === 'easy') {
      const two = r.chance(0.6);
      return { w: r.pick([5, 6]), h: 5, marbles: two ? (r.chance(0.5) ? [2] : [1, 1]) : [1], felt: r.chance(0.3) ? 1 : 0, lo: 5, hi: 8, iters: 260 };
    }
    if (level === 'hard') {
      const kind = r.int(0, 2);
      return {
        w: 7, h: r.pick([6, 7]), marbles: r.pick([[1, 1, 1], [2, 1], [1, 1, 1]]),
        blocks: kind === 1 ? 1 : 0, felt: kind === 2 ? 2 : r.int(0, 1), pins: kind === 0 ? [r.int(0, 1)] : [],
        lo: 12, hi: 18, iters: 420,
      };
    }
    const kind = r.int(0, 3);
    return {
      w: 6, h: 6, marbles: r.pick([[1, 1], [2, 1], [1, 1, 1]]),
      blocks: kind === 1 ? 1 : 0, felt: kind === 2 ? 1 : 0, pins: kind === 3 ? [0] : [],
      lo: 8, hi: 12, iters: 340,
    };
  }

  window.Box = {
    DIRS, DX, DY, MARBLE, HOLE, PIN,
    blankSpec, cloneSpec, encode, decode, build, tilt, canon, keyOf, isGoal, pinUp,
    newSpace, explore, solve, replay, analyse, analysing, score, generator, run, recipeFor, randomSpec, mutate,
  };
})();
