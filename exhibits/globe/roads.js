/* Roads — how a world's towns are joined up, and how long it takes to get from one to another.
   People wear a track between a new town and the one its settlers came from; states that know
   how pave the tracks outward from their capitals; ships keep to lanes between ports. It is all
   worked out from a finished history (annals.js) without changing it, and every link remembers
   the year it was made, so each year on the timeline has a network of its own.
   No DOM; exposes window.Roads. */
(function () {
  'use strict';
  const C = window.Corner, AN = window.Annals, TG = window.Tongues;
  const EARTH = 6371, DEG = Math.PI / 180;
  // days on the way: a loaded mule on a track, a cart on a paved road, a ship before and after good charts
  const WALK = 26, CART = 44, SAIL = [95, 125, 175], BOARD = 1.5;

  class Heap {                    // min-heap of (key, value)
    constructor(n) { this.k = new Float64Array(n); this.v = new Int32Array(n); this.n = 0; this.key = 0; }
    push(key, val) {
      if (this.n >= this.k.length) { const k = new Float64Array(this.k.length * 2), v = new Int32Array(this.k.length * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
      const K = this.k, V = this.v;
      let i = this.n++;
      while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= key) break; K[i] = K[p]; V[i] = V[p]; i = p; }
      K[i] = key; V[i] = val;
    }
    pop() {
      const K = this.k, V = this.v, top = V[0];
      this.key = K[0];
      const n = --this.n, key = K[n], val = V[n];
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= key) break; K[i] = K[c]; V[i] = V[c]; i = c; }
      K[i] = key; V[i] = val;
      return top;
    }
  }

  function build(A) {
    const G = A.G, { W, H, N, NB, isLand, sites, stepLen } = G, { elev, temp, X, Y, Z } = A.world, cities = A.cities;
    const CELL = C.TAU * EARTH / W;                 // km across a cell at the equator
    const rnd = C.rng('roads:' + A.seed);
    const edges = [], adj = cities.map(() => []);
    const alive = (ct, y) => ct.founded <= y && (ct.ended == null || ct.ended > y);
    const joined = new Set(), tried = new Map(), key = (a, b) => (a.id < b.id ? a.id * 65536 + b.id : b.id * 65536 + a.id);

    // ---- finding the way: over land by the going underfoot, preferring paths already worn
    const dist = new Float32Array(N), from = new Int32Array(N), stamp = new Int32Array(N), done = new Int32Array(N), heap = new Heap(4096);
    let run = 0;
    const worn = new Uint8Array(N);
    function trace(k) { const out = []; for (; k >= 0; k = from[k]) out.push(k); return out.reverse(); }
    function landPath(a, b, max) {
      const id = ++run;
      heap.n = 0; heap.push(0, a); dist[a] = 0; from[a] = -1; stamp[a] = id;
      while (heap.n) {
        const k = heap.pop(), dk = heap.key;
        if (done[k] === id) continue;
        done[k] = id;
        if (k === b) return trace(k);
        for (let d = 0; d < 8; d++) {
          const n = NB[k * 8 + d];
          if (!isLand[n] || done[n] === id) continue;
          const nd = dk + stepLen(k, d) * (G.cost[k] + G.cost[n]) * 0.5 * (worn[k] && worn[n] ? 0.62 : 1);
          if (nd > max) continue;
          if (stamp[n] !== id || nd < dist[n]) { stamp[n] = id; dist[n] = nd; from[n] = k; heap.push(nd, n); }
        }
      }
      return null;
    }
    // ...and over the sea, giving coasts a little room and pack ice a wide berth
    const sea = new Float32Array(N), mark = new Uint8Array(N);     // mark: where known lanes turn
    for (let k = 0; k < N; k++) {
      if (elev[k] >= 0) continue;
      let near = 0;
      for (let d = 0; d < 8; d++) if (elev[NB[k * 8 + d]] >= 0) near = 1;
      sea[k] = (near ? 1.35 : 1) * (temp[k] < -5 ? 5 : temp[k] < -2 ? 1.8 : 1);
    }
    const water = new Int32Array(N);                  // which body of water a cell belongs to
    for (let k = 0, id = 0; k < N; k++) {
      if (!sea[k] || water[k]) continue;
      const todo = [k]; water[k] = ++id;
      while (todo.length) { const c = todo.pop(); for (let d = 0; d < 8; d++) { const n = NB[c * 8 + d]; if (sea[n] && !water[n]) { water[n] = id; todo.push(n); } } }
    }
    const apart = (a, b) => Math.acos(C.clamp(X[a] * X[b] + Y[a] * Y[b] + Z[a] * Z[b], -1, 1));
    const RAD2CELL = W / C.TAU;
    function seaPath(a, b, max) {                   // A*, with the great circle as the hope
      const id = ++run, goal = new Set();
      const here = new Set();
      for (let d = 0; d < 8; d++) { const n = NB[a * 8 + d]; if (sea[n]) here.add(water[n]); }
      for (let d = 0; d < 8; d++) { const n = NB[b * 8 + d]; if (sea[n] && here.has(water[n])) goal.add(n); }
      if (!goal.size) return null;
      const hope = k => apart(k, b) * RAD2CELL * 0.98;
      heap.n = 0; from[a] = -1; dist[a] = 0; stamp[a] = id; done[a] = id;
      for (let d = 0; d < 8; d++) { const n = NB[a * 8 + d]; if (sea[n]) { dist[n] = stepLen(a, d); from[n] = a; stamp[n] = id; heap.push(dist[n] + hope(n), n); } }
      while (heap.n) {
        const k = heap.pop();
        if (done[k] === id) continue;
        done[k] = id;
        if (goal.has(k)) { const p = trace(k); p.push(b); return { cells: p, cost: dist[k] }; }
        for (let d = 0; d < 8; d++) {
          const n = NB[k * 8 + d];
          if (!sea[n] || done[n] === id) continue;
          const nd = dist[k] + stepLen(k, d) * (sea[k] + sea[n]) * 0.5;
          if (nd > max) continue;
          if (stamp[n] !== id || nd < dist[n]) { stamp[n] = id; dist[n] = nd; from[n] = k; heap.push(nd + hope(n), n); }
        }
      }
      return null;
    }

    // ---- links
    function addLand(a, b, year, max) {
      if (joined.has(key(a, b))) return null;
      const cells = landPath(a.k, b.k, max * 1.05);
      if (!cells) return null;
      let cost = 0, km = 0;
      for (let i = 1; i < cells.length; i++) {
        const p = cells[i - 1], q = cells[i];
        let d = 0; while (d < 7 && NB[p * 8 + d] !== q) d++;
        const s = stepLen(p, d); km += s * CELL; cost += s * (G.cost[p] + G.cost[q]) * 0.5;
      }
      for (const k of cells) worn[k] = 1;
      return add({ a, b, sea: false, since: year, paved: null, cost, km, cells });
    }
    function addSea(a, b, year, max) {
      const id = key(a, b);
      if (joined.has(id) || tried.get(id) >= max) return null;
      const p = seaPath(a.k, b.k, max);
      if (!p) { tried.set(id, max); return null; }      // remember what does not work
      const cells = known(taut(p.cells));
      for (const k of cells) if (sea[k]) mark[k] = 1;
      return add({ a, b, sea: true, since: year, paved: null, cost: p.cost, km: span(cells.map(at)), cells });
    }
    function add(e) {
      e.id = edges.length; joined.add(key(e.a, e.b));
      edges.push(e); adj[e.a.id].push(e); adj[e.b.id].push(e);
      return e;
    }
    const at = k => [X[k], Y[k], Z[k]];
    const cellOf = (x, y, z) => C.clamp(Math.floor((0.5 - Math.asin(C.clamp(y, -1, 1)) / Math.PI) * H), 0, H - 1) * W + ((Math.floor((Math.atan2(z, x) / C.TAU + 0.5) * W) % W) + W) % W;
    // is there nothing but open water on the straight way between two cells?
    function clear(a, b) {
      const n = Math.max(1, Math.ceil(apart(a, b) * RAD2CELL * 1.6));
      for (let i = 1; i < n; i++) {
        const t = i / n, x = X[a] + (X[b] - X[a]) * t, y = Y[a] + (Y[b] - Y[a]) * t, z = Z[a] + (Z[b] - Z[a]) * t, l = Math.hypot(x, y, z), k = cellOf(x / l, y / l, z / l);
        if (!sea[k] || temp[k] < -5) return false;
      }
      return true;
    }
    // pull a path of cells taut, keeping only the cells where it has to turn
    function taut(cells) {
      const last = cells.length - 1, end = Math.max(1, last - 1), keep = [cells[0], cells[1]];
      for (let i = 1; i < end;) {
        let j = end;
        while (j > i + 1 && !clear(cells[i], cells[j])) j -= j - i > 12 ? 3 : 1;
        if (j <= i) j = i + 1;
        keep.push(cells[j]); i = j;
      }
      if (last > end) keep.push(cells[last]);
      return keep;
    }
    // Sailors turn where others have turned before. Where a known mark lies within two cells of a
    // corner, or right beside a long run, the lane goes by it, so lanes share their lines.
    function known(cells) {
      const out = cells.slice();
      for (let i = 1; i < out.length - 1; i++) {
        if (mark[out[i]]) continue;
        let best = -1, bd = 2.3 / RAD2CELL;
        for (let d = 0; d < 8; d++) for (const m of [NB[out[i] * 8 + d], NB[NB[out[i] * 8 + d] * 8 + d], NB[NB[out[i] * 8 + d] * 8 + (d + 4) % 8]]) {
          if (!mark[m]) continue;
          const q = apart(m, out[i]);
          if (q < bd && (i === 1 || clear(out[i - 1], m)) && (i === out.length - 2 || clear(m, out[i + 1]))) { bd = q; best = m; }
        }
        if (best >= 0) out[i] = best;
      }
      const via = [out[0]];
      for (let i = 1; i < out.length; i++) {
        let p = via[via.length - 1];
        const q = out[i];
        if (i > 1 && i < out.length - 1) {
          for (let guard = 0; guard < 6; guard++) {
            const len = apart(p, q), n = Math.floor(len * RAD2CELL);
            let hit = -1;
            for (let s = 2; s < n - 1 && hit < 0; s++) {
              const t = s / n, x = X[p] + (X[q] - X[p]) * t, y = Y[p] + (Y[q] - Y[p]) * t, z = Z[p] + (Z[q] - Z[p]) * t, l = Math.hypot(x, y, z), k = cellOf(x / l, y / l, z / l);
              for (let d = -1; d < 8 && hit < 0; d++) { const m = d < 0 ? k : NB[k * 8 + d]; if (mark[m] && m !== p && m !== q && apart(p, m) + apart(m, q) < len * 1.015 && clear(p, m) && clear(m, q)) hit = m; }
            }
            if (hit < 0) break;
            via.push(hit); p = hit;
          }
        }
        if (q !== p) via.push(q);
      }
      return via;
    }
    // a line to draw through a lane's turns: corners rounded, long runs following the curve of the world
    function lane(cells) {
      const keep = cells.map(at), round = [keep[0]];
      for (let m = 1; m < keep.length - 1; m++) {
        const a = keep[m - 1], b = keep[m], c = keep[m + 1], r = 0.75 / RAD2CELL;
        const la = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), lc = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
        const ta = Math.min(0.4, r / (la || 1)), tc = Math.min(0.4, r / (lc || 1));
        round.push(b.map((v, q) => v + (a[q] - v) * ta), b.map((v, q) => v + (a[q] - v) * ta * 0.2 + (c[q] - v) * tc * 0.2), b.map((v, q) => v + (c[q] - v) * tc));
      }
      if (keep.length > 1) round.push(keep[keep.length - 1]);
      const out = [];
      round.forEach((p, m) => {
        if (m) { const q = round[m - 1], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 0.05); for (let s = 1; s < n; s++) out.push(q.map((v, c) => v + (p[c] - v) * s / n)); }
        out.push(p);
      });
      return out.map(p => { const l = Math.hypot(...p); return p.map(v => v / l); });
    }

    // how far apart two towns already are along links of one kind; stops looking beyond the limit
    const far = new Float64Array(cities.length), seen = new Int32Array(cities.length), shut = new Int32Array(cities.length), h2 = new Heap(512);
    let look = 0;
    function along(a, b, limit, bySea) {
      const id = ++look;
      h2.n = 0; h2.push(0, a.id); far[a.id] = 0; seen[a.id] = id;
      while (h2.n) {
        const u = h2.pop(), du = h2.key;
        if (shut[u] === id) continue;
        shut[u] = id;
        if (u === b.id) return du;
        for (const e of adj[u]) {
          if (e.sea !== bySea) continue;
          const v = e.a.id === u ? e.b.id : e.a.id, nd = du + (bySea ? e.km : e.cost);
          if (nd > limit || shut[v] === id || (seen[v] === id && far[v] <= nd)) continue;
          seen[v] = id; far[v] = nd; h2.push(nd, v);
        }
      }
      return Infinity;
    }

    // ---- three thousand years of travellers
    const cityOf = new Map(), born = new Map(), later = new Map();
    for (const ct of cities) { if (!born.has(ct.founded)) born.set(ct.founded, []); born.get(ct.founded).push(ct); if (!cityOf.has(ct.site)) cityOf.set(ct.site, []); cityOf.get(ct.site).push(ct); }
    const standing = (si, y) => { const l = cityOf.get(si); if (l) for (const ct of l) if (alive(ct, y)) return ct; return null; };
    const nbCost = (a, b) => { for (const [si, c] of sites[a.site].nb) if (si === b.site) return c; return Infinity; };
    for (let y = 0; y <= A.END; y += A.STEP) {
      for (const ct of born.get(y) || []) {
        const m = ct.from >= 0 ? cities[ct.from] : null;
        if (m) {
          const c = nbCost(m, ct);
          if (c < 15) addLand(m, ct, y, c); else if (sites[m.site].coast && sites[ct.site].coast) addSea(m, ct, y, 140);
        }
        for (const [si, c] of sites[ct.site].nb) {       // the neighbours find their own ways, in a generation or two
          if (c > 9.5) break;
          const o = standing(si, y);
          if (o && o !== m) { const t = y + 20 + rnd.int(0, 8) * 10; if (!later.has(t)) later.set(t, []); later.get(t).push([ct, o, c]); }
        }
      }
      for (const [a, b, c] of later.get(y) || []) if (alive(a, y) && alive(b, y) && along(a, b, c * 1.7, false) > c * 1.7) addLand(a, b, y, c);
      if (y % 20 === 0) pave(y);
      if (y % 50 === 0) trade(y);
    }

    // states pave their tracks, the busiest first, working outward from the capital
    function pave(y) {
      const own = new Map();
      for (const ct of cities) { if (!alive(ct, y)) continue; const p = AN.ownerAt(A, ct, y); if (!own.has(p)) own.set(p, []); own.get(p).push(ct); }
      const step = Math.min(A.STEPS, y / A.STEP), pop = ct => ct.pops[step] || 300;
      for (const [p, list] of own) {
        if (!AN.knows(AN.cultureAt(p, y), 'roads', y)) continue;
        const cap = AN.capitalAt(A, p, y);
        let budget = 1 + 0.16 * list.length + list.reduce((s, ct) => s + pop(ct), 0) / 2.2e6;
        if (list.length > 1) {
          const id = ++look, mine = new Set(list), via = new Map();
          h2.n = 0; h2.push(0, cap.id); far[cap.id] = 0; seen[cap.id] = id;
          while (h2.n) {
            const u = h2.pop(), du = h2.key;
            if (shut[u] === id) continue;
            shut[u] = id;
            for (const e of adj[u]) {
              const o = e.a.id === u ? e.b : e.a;
              if (e.sea || !mine.has(o) || shut[o.id] === id) continue;
              const nd = du + e.cost * (e.paved != null ? 0.55 : 1);
              if (seen[o.id] === id && far[o.id] <= nd) continue;
              seen[o.id] = id; far[o.id] = nd; via.set(o, [e, cities[u]]); h2.push(nd, o.id);
            }
          }
          const jobs = [];
          for (const ct of list) {
            let need = 0; const todo = [];
            for (let c = ct; via.has(c) && c !== cap; c = via.get(c)[1]) { const e = via.get(c)[0]; if (e.paved == null) { need += e.cost; todo.push(e); } }
            const worth = Math.pow(pop(ct), 0.7) / (need + 1);
            if (todo.length && worth > 170) jobs.push([worth, todo.reverse()]);      // small far towns keep their tracks
          }
          jobs.sort((a, b) => b[0] - a[0]);
          for (const [, todo] of jobs) for (const e of todo) { if (budget <= 0) break; if (e.paved == null) { e.paved = y; budget -= e.cost; } }
        }
        // with money left over, a road to the neighbours
        if (budget > 0 && rnd() < 0.1) {
          let best = null, bs = 0;
          for (const ct of list) for (const e of adj[ct.id]) {
            const o = e.a === ct ? e.b : e.a;
            if (e.sea || e.paved != null || !alive(o, y)) continue;
            const q = AN.ownerAt(A, o, y);
            if (q !== p && !AN.knows(AN.cultureAt(q, y), 'roads', y)) continue;
            const s = Math.sqrt(pop(ct) * pop(o)) / (e.cost + 1);
            if (s > bs) { bs = s; best = e; }
          }
          if (best && bs > 9000) best.paved = y;
        }
      }
    }
    // merchants open a lane wherever it saves a long way round
    function trade(y) {
      const step = Math.min(A.STEPS, y / A.STEP), ports = [], at = new Map();
      for (const ct of cities) if (alive(ct, y) && sites[ct.site].coast && AN.knows(AN.cultureAt(ct, y), 'sail', y)) { ports.push(ct); at.set(ct.site, ct); }
      const cand = [];
      for (const a of ports) {
        const c = AN.cultureAt(a, y), range = AN.knows(c, 'lens', y) ? 42 : AN.knows(c, 'iron', y) ? 24 : 13, pa = a.pops[step] || 300;
        for (const [si, ang] of sites[a.site].sea || []) {
          if (ang > range) break;
          const b = at.get(si);
          if (!b || b.id <= a.id && AN.knows(AN.cultureAt(b, y), 'lens', y) === AN.knows(c, 'lens', y) || joined.has(key(a, b))) continue;
          cand.push([Math.sqrt(pa * (b.pops[step] || 300)) / Math.pow(ang + 2.5, 1.35), a, b, ang]);
        }
      }
      cand.sort((p, q) => q[0] - p[0]);
      let left = Math.ceil(ports.length / 24);
      for (const [v, a, b, ang] of cand) {
        if (left <= 0 || v < 1500) break;
        const direct = ang * DEG * EARTH;
        if (along(a, b, direct * 1.5, true) <= direct * 1.5) continue;
        const c = nbCost(a, b);
        if (c < 9 && along(a, b, c * 2, false) < c * 2) continue;           // an easy walk needs no ship
        if (addSea(a, b, y, (ang / 360 * W + 4) * 2.6)) left--;
      }
    }

    const net = { A, edges, adj, CELL, chains: null };
    net.chains = chains(net, X, Y, Z, lane);
    // a lane is as long as the lines it is drawn with
    for (const e of edges) if (e.sea) e.km = 0;
    for (const c of net.chains) if (c.sea) { const km = span(c.pts); for (const e of c.edges) e.km += km; }
    return net;
  }
  const span = pts => { let s = 0; for (let i = 1; i < pts.length; i++) { const p = pts[i], q = pts[i - 1]; s += Math.acos(C.clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)); } return s * EARTH; };

  // ------------------------------------------------------------------ lines to draw
  // Roads that share a stretch share the line, and so do ships: every step from cell to cell is kept
  // once, and the steps are then strung into chains between towns and crossroads. Roads are
  // smoothed, sea lanes pulled straight.
  function chains(net, X, Y, Z, lane) {
    const out = [];
    for (const bySea of [false, true]) knit(net.edges.filter(e => e.sea === bySea), bySea, X, Y, Z, lane, out);
    out.forEach((c, i) => {
      c.id = i; c.n = c.pts.length; c.mid = c.pts[c.n >> 1];
      c.rad = 0; for (const p of c.pts) c.rad = Math.max(c.rad, Math.hypot(p[0] - c.mid[0], p[1] - c.mid[1], p[2] - c.mid[2]));   // how far it reaches from there
      c.xyz = new Float32Array(c.n * 3); c.uv = new Float32Array(c.n * 2);          // for the globe and for the flat map
      c.pts.forEach(([x, y, z], j) => { c.xyz.set([x, y, z], j * 3); c.uv[j * 2] = Math.atan2(z, x) / C.TAU + 0.5; c.uv[j * 2 + 1] = 0.5 - Math.asin(C.clamp(y, -1, 1)) / Math.PI; });
    });
    return out;
  }
  function knit(list, bySea, X, Y, Z, lane, out) {
    const steps = new Map(), deg = new Map(), isCity = new Set();
    for (const e of list) {
      isCity.add(e.a.k); isCity.add(e.b.k);
      for (let i = 1; i < e.cells.length; i++) {
        const p = e.cells[i - 1], q = e.cells[i], k = p < q ? p * 200000 + q : q * 200000 + p;
        let s = steps.get(k);
        if (!s) { steps.set(k, (s = { p, q, edges: [], used: false })); for (const c of [p, q]) { if (!deg.has(c)) deg.set(c, []); deg.get(c).push(s); } }
        s.edges.push(e);
      }
    }
    const node = k => isCity.has(k) || deg.get(k).length !== 2;
    const jit = k => { const a = ((k * 2654435761) >>> 0) / 4294967296 * C.TAU, r = 0.0021 * (((k * 40503) >>> 3) % 100) / 100; return [Math.cos(a) * r, Math.sin(a) * r]; };
    const at = k => {                                   // a cell's middle, or a little off it, so the grid does not show
      const v = [X[k], Y[k], Z[k]];
      if (isCity.has(k)) return v;
      const [a, b] = jit(k), h = Math.hypot(v[0], v[2]) || 1, e = [-v[2] / h, 0, v[0] / h], n = [-v[1] * v[0] / h, h, -v[1] * v[2] / h];
      return v.map((x, i) => x + e[i] * a + n[i] * b);
    };
    const string = (s, k) => {
      const cells = [k];
      const edges = new Set();
      for (;;) {
        s.used = true;
        for (const e of s.edges) edges.add(e);
        const n = s.p === k ? s.q : s.p;
        cells.push(n);
        if (node(n)) break;
        const next = deg.get(n).find(x => !x.used);
        if (!next) break;
        s = next; k = n;
      }
      let P;
      if (bySea) P = lane(cells);
      else {
        P = cells.map(at);
        for (let it = 0; it < 2; it++) P = P.map((p, i) => (i === 0 || i === P.length - 1 ? p : p.map((v, c) => (P[i - 1][c] + 2 * v + P[i + 1][c]) / 4)));
        P = P.map(p => { const l = Math.hypot(...p); return p.map(v => v / l); });
      }
      const all = [...edges], ends = e => Math.min(e.a.ended == null ? Infinity : e.a.ended, e.b.ended == null ? Infinity : e.b.ended);
      out.push({ sea: bySea, ends: [cells[0], cells[cells.length - 1]], since: Math.min(...all.map(e => e.since)), paved: all.reduce((m, e) => (e.paved != null && (m == null || e.paved < m) ? e.paved : m), null), until: Math.max(...all.map(ends)), edges: all, pts: P });
    };
    for (const [k, own] of deg) if (node(k)) for (const s of own) if (!s.used) string(s, k);
    for (const s of steps.values()) if (!s.used) string(s, s.p);
  }

  // ------------------------------------------------------------------ travelling
  // One year's network as a graph. Each town is two places, the town and its quay, so that going
  // aboard costs time. Edges carry the days they take.
  const alive = (ct, y) => ct.founded <= y && (ct.ended == null || ct.ended > y);
  function graph(net, y) {
    if (net._g && net._g.year === y) return net._g;
    const n = net.A.cities.length * 2, head = new Int32Array(n).fill(-1), next = [], to = [], days = [], edge = [];
    const link = (u, v, d, e) => { next.push(head[u]); head[u] = to.length; to.push(v); days.push(d); edge.push(e); };
    const port = new Uint8Array(n);
    for (const e of net.edges) {
      if (e.since > y || !alive(e.a, y) || !alive(e.b, y)) continue;
      const d = daysOn(net, e, y);
      if (e.sea) { port[e.a.id] = port[e.b.id] = 1; link(e.a.id * 2 + 1, e.b.id * 2 + 1, d, e); link(e.b.id * 2 + 1, e.a.id * 2 + 1, d, e); }
      else { link(e.a.id * 2, e.b.id * 2, d, e); link(e.b.id * 2, e.a.id * 2, d, e); }
    }
    for (let i = 0; i < port.length; i++) if (port[i]) { link(i * 2, i * 2 + 1, BOARD, null); link(i * 2 + 1, i * 2, 0.5, null); }
    return (net._g = { year: y, n, head, next, to, days, edge });
  }
  function daysOn(net, e, y) {
    if (!e.sea) return e.cost * net.CELL / (e.paved != null && e.paved <= y ? CART : WALK);
    const know = t => AN.knows(AN.cultureAt(e.a, y), t, y) || AN.knows(AN.cultureAt(e.b, y), t, y);
    return e.km / SAIL[know('lens') ? 2 : know('iron') ? 1 : 0] + 0.5;
  }
  const H = new Heap(2048);
  function spread(g, src, stopAt) {                       // days from one town to all the others
    const d = new Float64Array(g.n).fill(Infinity), via = new Int32Array(g.n).fill(-1), done = new Uint8Array(g.n);
    let left = stopAt ? stopAt.size : -1;
    d[src] = 0; H.n = 0; H.push(0, src);
    while (H.n) {
      const u = H.pop();
      if (done[u]) continue;
      done[u] = 1;
      if (stopAt && !(u & 1) && stopAt.has(u >> 1) && --left <= 0) break;
      for (let i = g.head[u]; i >= 0; i = g.next[i]) {
        const v = g.to[i], nd = d[u] + g.days[i];
        if (nd < d[v]) { d[v] = nd; via[v] = i; H.push(nd, v); }
      }
    }
    return { d, via };
  }
  const back = (g, via, v) => { const i = via[v]; if (i < 0) return -1; const e = g.edge[i]; if (!e) return v ^ 1; const id = v >> 1; return (e.a.id === id ? e.b.id : e.a.id) * 2 + (v & 1); };

  // The quickest way between two towns in a year, as legs: { sea, paved, days, km, from, to, stops, edges }
  function route(net, y, a, b) {
    const g = graph(net, y), { d, via } = spread(g, a.id * 2);
    let v = b.id * 2;
    if (!isFinite(d[v])) return null;
    const steps = [];
    for (; v !== a.id * 2;) { const i = via[v], e = g.edge[i], u = back(g, via, v); steps.push({ e, days: g.days[i], from: net.A.cities[u >> 1], to: net.A.cities[v >> 1] }); v = u; }
    steps.reverse();
    const legs = [], stages = [];
    let wait = 0;
    for (const s of steps) {
      if (!s.e) { wait += s.days; continue; }
      stages.push({ e: s.e, from: s.from, to: s.to, days: s.days, wait });
      const paved = !s.e.sea && s.e.paved != null && s.e.paved <= y, last = legs[legs.length - 1];
      if (last && last.sea === s.e.sea && last.paved === paved && !(s.e.sea && wait > 0)) { last.days += s.days + wait; last.km += s.e.km; last.stops.push(last.to); last.to = s.to; last.edges.push(s.e); }
      else legs.push({ sea: s.e.sea, paved, days: s.days + wait, km: s.e.km, from: s.from, to: s.to, stops: [], edges: [s.e] });
      wait = 0;
    }
    if (wait && legs.length) legs[legs.length - 1].days += wait;
    return { days: d[b.id * 2], km: legs.reduce((s, l) => s + l.km, 0), legs, stages, year: y, from: a, to: b };
  }
  // days from one town to every other (Infinity where no one has found a way)
  function reach(net, y, a) { const { d } = spread(graph(net, y), a.id * 2), out = new Float64Array(net.A.cities.length); for (let i = 0; i < out.length; i++) out[i] = d[i * 2]; return out; }

  // The same journey in other years: [[year, days or null], ...] since both towns have stood.
  function ages(net, a, b, step) {
    const keep = net._g, out = [], want = new Set([b.id]);
    for (let y = Math.ceil(Math.max(a.founded, b.founded) / step) * step; y <= AN.END; y += step) {
      const v = alive(a, y) && alive(b, y) ? spread(graph(net, y), a.id * 2, want).d[b.id * 2] : Infinity;
      out.push([y, isFinite(v) ? v : null]);
    }
    net._g = keep;
    return out;
  }

  // The points of a journey in order, for the globe (xyz) and the flat map (uv), with the day on
  // which the traveller passes each. A run is a stretch of one kind: 0 track, 1 paved road, 2 sea.
  function line(net, way) {
    if (!net.byEdge) { net.byEdge = net.edges.map(() => []); for (const c of net.chains) for (const e of c.edges) net.byEdge[e.id].push(c); }
    const pts = [], day = [], runs = [];
    let now = 0;
    for (const s of way.stages) {
      const kind = s.e.sea ? 2 : s.e.paved != null && s.e.paved <= way.year ? 1 : 0, P = pathOf(net, s), far = [0];
      for (let i = 1; i < P.length; i++) far.push(far[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
      let run = runs[runs.length - 1];
      if (!run || run.kind !== kind) { run = { kind, i0: pts.length, i1: 0 }; runs.push(run); }
      now += s.wait;                                    // the days spent waiting for a ship
      P.forEach((p, i) => { pts.push(p); day.push(now + s.days * far[i] / (far[far.length - 1] || 1)); });
      now += s.days; run.i1 = pts.length - 1;
    }
    const n = pts.length, xyz = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    pts.forEach(([x, y, z], i) => { xyz.set([x, y, z], i * 3); uv[i * 2] = Math.atan2(z, x) / C.TAU + 0.5; uv[i * 2 + 1] = 0.5 - Math.asin(C.clamp(y, -1, 1)) / Math.PI; });
    return { n, xyz, uv, day: Float32Array.from(day), runs, days: way.days };
  }
  // one stage of it, strung together from the lines that are drawn on the map
  function pathOf(net, s) {
    const list = net.byEdge[s.e.id].slice(), out = [], at = k => { const w = net.A.world; return [w.X[k], w.Y[k], w.Z[k]]; };
    let k = s.from.k;
    while (k !== s.to.k) {
      const i = list.findIndex(c => c.ends[0] !== c.ends[1] && (c.ends[0] === k || c.ends[1] === k));
      if (i < 0) break;
      const c = list.splice(i, 1)[0], back = c.ends[0] !== k, P = back ? c.pts.slice().reverse() : c.pts;
      out.push(...(out.length ? P.slice(1) : P));
      k = back ? c.ends[0] : c.ends[1];
    }
    if (k !== s.to.k) { if (!out.length) out.push(at(s.from.k)); out.push(at(s.to.k)); }
    return out;
  }

  // ------------------------------------------------------------------ the world by days
  // Days from one town to every patch of land: by the known ways to the nearest towns, then on foot.
  // Where no one has found a way, or it is more than FAR days from any town, it stays Infinity.
  const FAR = 40, BANDS = [20, 40, 70, 110, 160, 230];
  const TINTS = ['#feefcf', '#f9d18f', '#f0b056', '#e08d2c', '#c7701a', '#a95719', '#8a451c'];
  function daysAt(net, days) {
    const { N, NB, isLand, cost, stepLen } = net.A.G, f = new Float32Array(N).fill(Infinity), base = new Float32Array(N), per = net.CELL / WALK;
    H.n = 0;
    for (const ct of net.A.cities) if (days[ct.id] < f[ct.k]) { f[ct.k] = days[ct.id]; base[ct.k] = f[ct.k]; H.push(f[ct.k], ct.k); }
    while (H.n) {
      const k = H.pop(), dk = H.key;
      if (dk > f[k]) continue;
      for (let d = 0; d < 8; d++) {
        const n = NB[k * 8 + d];
        if (!isLand[n]) continue;
        const nd = dk + stepLen(k, d) * (cost[k] + cost[n]) * 0.5 * per;
        if (nd >= f[n] || nd - base[k] > FAR) continue;
        f[n] = nd; base[n] = base[k]; H.push(f[n], n);
      }
    }
    return f;
  }
  const bandOf = d => { let i = 0; while (i < BANDS.length && d > BANDS[i]) i++; return i; };
  // the same as a picture the size of a texture: a tint for each band and a darker line where one ends
  function paintDays(A, f, w, h, out, opts) {
    const { W, H: HH, isLand } = A.G, WP = AN.warpGrid(A, w, h), pix = new Int8Array(w * h).fill(-1), pm = (opts && opts.premul) || null;
    if (!WP.land) { const l = []; for (let t = 0; t < w * h; t++) if (isLand[WP.k0[t]]) l.push(t); WP.land = Int32Array.from(l); }
    const land = WP.land, WU = WP.u, WV = WP.v, K0 = WP.k0;
    for (let m = 0; m < land.length; m++) {
      const t = land[m], u = WU[t], v = WV[t], i0f = Math.floor(u), fx = u - i0f, j0 = v < 0 ? 0 : v >= HH - 1 ? HH - 1 : Math.floor(v), j1 = j0 < HH - 1 ? j0 + 1 : j0;
      const fy = v - j0 < 0 ? 0 : v - j0 > 1 ? 1 : v - j0, i0 = ((i0f % W) + W) % W, i1 = i0 + 1 === W ? 0 : i0 + 1;
      const a = f[j0 * W + i0], b = f[j0 * W + i1], c = f[j1 * W + i0], d = f[j1 * W + i1], own = f[K0[t]];
      let s = 0, n = 0, q;
      if (a < 1e9) { q = (1 - fx) * (1 - fy); s += a * q; n += q; }
      if (b < 1e9) { q = fx * (1 - fy); s += b * q; n += q; }
      if (c < 1e9) { q = (1 - fx) * fy; s += c * q; n += q; }
      if (d < 1e9) { q = fx * fy; s += d * q; n += q; }
      if (n > 0.45 || (n > 0 && own < 1e9)) pix[t] = bandOf(s / n); else if (own < 1e9) pix[t] = bandOf(own);
    }
    const cols = TINTS.flatMap(C.hexToRgb);
    out.fill(0); if (pm) pm.fill(0);
    const put = (i, k, a) => {
      const c = pix[i] * 3, q = i * 4, r = cols[c] * k, g = cols[c + 1] * k, b = cols[c + 2] * k, m = a / 255;
      out[q] = r; out[q + 1] = g; out[q + 2] = b; out[q + 3] = a;
      if (pm) { pm[q] = r * m; pm[q + 1] = g * m; pm[q + 2] = b * m; pm[q + 3] = a; }
    };
    for (let m = 0; m < land.length; m++) {
      const i = land[m], p = pix[i];
      if (p < 0) continue;
      const y = (i / w) | 0, x = i - y * w;
      if (pix[x + 1 === w ? i - x : i + 1] > p || pix[x === 0 ? i + w - 1 : i - 1] > p || (y > 0 && pix[i - w] > p) || (y < h - 1 && pix[i + w] > p)) put(i, 0.5, 235);
      else put(i, 1, 205);
    }
    if (!opts || !opts.spill) return;
    for (let pass = 0; pass < 2; pass++) for (let n = 0; n < WP.coast.length; n++) {     // a little way out to sea, to be cut back to a finer coast
      const i = WP.coast[n];
      if (pix[i] >= 0 || WP.ring[n] !== pass) continue;
      const y = (i / w) | 0, x = i - y * w;
      for (const j of [y * w + (x + 1) % w, y * w + (x + w - 1) % w, y > 0 ? i - w : i, y < h - 1 ? i + w : i]) {
        if (pix[j] < 0 || (pass === 1 && WP.ringAt[j] === 2)) continue;
        pix[i] = pix[j]; put(i, 1, 205); break;
      }
    }
  }

  // What a traveller meets: towns passed, borders crossed, tongues heard, and how water is called.
  function sights(A, way) {
    const towns = [way.from, ...way.stages.map(s => s.to)], held = towns.map(t => AN.ownerAt(A, t, way.year)), speech = towns.map(t => TG.speechAt(t, way.year));
    return { towns: towns.length - 2, borders: held.reduce((n, p, i) => n + (i && p !== held[i - 1] ? 1 : 0), 0), tongues: new Set(speech).size, water: [...new Set(speech.map(c => TG.word(c, 'water').form))] };
  }

  // How busy each link is in a year: every town trades with its capital, and the great cities with
  // each other. Worked out for every fiftieth year and kept.
  function traffic(net, year) {
    const y = Math.round(year / 50) * 50;
    if (!net._t) net._t = new Map();
    if (net._t.has(y)) return net._t.get(y);
    const flow = new Float64Array(net.edges.length), g = graph(net, y), snap = AN.at(net.A, y), byState = new Map();
    for (const c of snap.cities) { if (!byState.has(c.p)) byState.set(c.p, []); byState.get(c.p).push(c); }
    const carry = (via, src, id, w) => { for (let v = id * 2, n = 0; v !== src && n < 500; n++) { const i = via[v]; if (i < 0) return; if (g.edge[i]) flow[g.edge[i].id] += w; v = back(g, via, v); } };
    for (const st of snap.states) {
      if (st.n < 2) continue;
      const list = byState.get(st.p), src = st.capital.id * 2, { via } = spread(g, src, new Set(list.map(c => c.ct.id)));
      for (const c of list) if (c.ct !== st.capital) carry(via, src, c.ct.id, Math.pow(c.pop, 0.75));
    }
    const great = snap.cities.slice().sort((a, b) => b.pop - a.pop).slice(0, 14);
    great.forEach((a, i) => { const { d, via } = spread(g, a.ct.id * 2); for (let j = i + 1; j < great.length; j++) { const b = great[j], t = d[b.ct.id * 2]; if (isFinite(t)) carry(via, a.ct.id * 2, b.ct.id, Math.pow(a.pop * b.pop, 0.4) * 30 / (t + 30)); } });
    let top = 1;
    for (const f of flow) if (f > top) top = f;
    const by = new Float32Array(net.chains.length);
    net.chains.forEach((c, i) => { let f = 0; for (const e of c.edges) if (e.since <= y) f += flow[e.id]; by[i] = Math.sqrt(f / top); });
    const T = { year: y, flow, by };
    net._t.set(y, T); net._g = null;
    return T;
  }

  window.Roads = { build, traffic, route, reach, ages, line, daysAt, paintDays, sights, bandOf, daysOn, BANDS, TINTS, WALK, CART, SAIL };
})();
