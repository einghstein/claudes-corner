/* Worldgen — builds a planet on an equirectangular grid. No DOM; exposes window.Worldgen.
   Steps: tectonic plates -> boundary mountains/trenches -> elevation -> sea level ->
   temperature -> wind-carried rainfall with rain shadows -> depression filling ->
   rivers and lakes -> biomes. Everything is seeded and deterministic. */
(function () {
  'use strict';
  const C = window.Corner;

  const DEFAULTS = {
    W: 512, H: 256,      // simulation grid
    plates: 14,
    ocean: 0.66,         // fraction of the surface under water
    temp: 0,             // global temperature offset (°C)
    rough: 1,            // terrain roughness
    wet: 1,              // rainfall multiplier
  };

  // ------------------------------------------------------------------ biomes
  const BIOMES = [
    { id: 'deep', name: 'Deep ocean', color: '#12305e', water: true },
    { id: 'ocean', name: 'Ocean', color: '#1f4f8a', water: true },
    { id: 'shelf', name: 'Shallow sea', color: '#3a7cb5', water: true },
    { id: 'seaice', name: 'Sea ice', color: '#dfe8ee', water: true },
    { id: 'lake', name: 'Lake', color: '#3f7fb3', water: true },
    { id: 'ice', name: 'Ice sheet', color: '#f1f5f7' },
    { id: 'tundra', name: 'Tundra', color: '#9c9b80' },
    { id: 'taiga', name: 'Boreal forest', color: '#3a5a3b' },
    { id: 'steppe', name: 'Cold steppe', color: '#a9a176' },
    { id: 'colddesert', name: 'Cold desert', color: '#bdb08a' },
    { id: 'grassland', name: 'Grassland', color: '#98ad5a' },
    { id: 'forest', name: 'Temperate forest', color: '#48773a' },
    { id: 'rainforest_t', name: 'Temperate rainforest', color: '#2e6a40' },
    { id: 'desert', name: 'Hot desert', color: '#dcc287' },
    { id: 'shrub', name: 'Dry shrubland', color: '#b3a462' },
    { id: 'savanna', name: 'Savanna', color: '#b9b35a' },
    { id: 'seasonal', name: 'Tropical dry forest', color: '#6b8f35' },
    { id: 'jungle', name: 'Tropical rainforest', color: '#2b6a28' },
    { id: 'alpine', name: 'Alpine', color: '#8d8573' },
    { id: 'snow', name: 'Glacier', color: '#ffffff' },
  ];
  const B = {};
  BIOMES.forEach((b, i) => { B[b.id] = i; });

  function classify(T, P, e, isLake) {
    if (isLake) return B.lake;
    if (e < 0) {
      if (T < -6) return B.seaice;
      if (e > -0.12) return B.shelf;
      return e > -0.5 ? B.ocean : B.deep;
    }
    if (e > 0.62 && T < -2) return B.snow;
    if (T < -11) return B.ice;
    if (e > 0.55) return B.alpine;
    if (T < -3) return B.tundra;
    if (T < 5) return P < 250 ? B.colddesert : P < 450 ? B.steppe : B.taiga;
    if (T < 19) {
      if (P < 250) return B.colddesert;
      if (P < 550) return B.steppe;
      if (P < 650) return B.grassland;
      return P < 1700 ? B.forest : B.rainforest_t;
    }
    if (P < 300) return B.desert;
    if (P < 600) return B.shrub;
    if (P < 1100) return B.savanna;
    if (P < 1900) return B.seasonal;
    return B.jungle;
  }

  // ------------------------------------------------------------------ helpers
  class Heap { // min-heap of (key, value)
    constructor(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
    push(key, val) {
      let i = this.n++;
      const k = this.k, v = this.v;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (k[p] <= key) break;
        k[i] = k[p]; v[i] = v[p]; i = p;
      }
      k[i] = key; v[i] = val;
    }
    pop() { // returns value; key in this.lastKey
      const k = this.k, v = this.v;
      const top = v[0]; this.lastKey = k[0];
      const n = --this.n;
      if (n > 0) {
        const key = k[n], val = v[n];
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= n) break;
          if (c + 1 < n && k[c + 1] < k[c]) c++;
          if (k[c] >= key) break;
          k[i] = k[c]; v[i] = v[c]; i = c;
        }
        k[i] = key; v[i] = val;
      }
      return top;
    }
  }

  const tick = () => new Promise(r => setTimeout(r, 0));

  // ------------------------------------------------------------------ the generator
  async function generate(seed, opts, onProgress) {
    const P = Object.assign({}, DEFAULTS, opts || {});
    const { W, H } = P, N = W * H;
    const rnd = C.rng('world:' + seed);
    const noise = C.makeNoise(rnd.int(0, 2147483647));
    const noise2 = C.makeNoise(rnd.int(0, 2147483647));
    const report = async (frac, msg) => { if (onProgress) onProgress(frac, msg); await tick(); };

    // geometry
    const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
    const LAT = new Float32Array(H), AREA = new Float32Array(H);
    for (let j = 0; j < H; j++) {
      const lat = Math.PI / 2 - (j + 0.5) / H * Math.PI;
      LAT[j] = lat; AREA[j] = Math.cos(lat);
      const cl = Math.cos(lat), sl = Math.sin(lat);
      for (let i = 0; i < W; i++) {
        const lon = (i + 0.5) / W * C.TAU - Math.PI, k = j * W + i;
        X[k] = cl * Math.cos(lon); Y[k] = sl; Z[k] = cl * Math.sin(lon);
      }
    }
    // 8-neighbour table, wrapping in longitude and across the poles
    const NB = new Int32Array(N * 8);
    const DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      for (let d = 0; d < 8; d++) {
        let ii = i + DIRS[d][0], jj = j + DIRS[d][1];
        if (jj < 0) { jj = 0; ii += W / 2; } else if (jj >= H) { jj = H - 1; ii += W / 2; }
        ii = ((ii % W) + W) % W;
        NB[k * 8 + d] = jj * W + ii;
      }
    }
    await report(0.03, 'Placing tectonic plates');

    // ---- plates: a warped, weighted Voronoi diagram on the sphere
    const nP = P.plates;
    const plates = [];
    for (let p = 0; p < nP; p++) {
      const u = rnd.float(-1, 1), th = rnd.float(0, C.TAU), r = Math.sqrt(1 - u * u);
      const au = rnd.float(-1, 1), ath = rnd.float(0, C.TAU), ar = Math.sqrt(1 - au * au);
      const w = rnd.float(0.4, 1.4) * rnd.sign();
      plates.push({ x: r * Math.cos(th), y: u, z: r * Math.sin(th), bias: rnd.float(0, 0.35),
        ox: ar * Math.cos(ath) * w, oy: au * w, oz: ar * Math.sin(ath) * w, continental: false, base: 0, area: 0 });
    }
    const plate = new Uint8Array(N);
    for (let k = 0; k < N; k++) {
      const x = X[k], y = Y[k], z = Z[k];
      const wx = x + 0.32 * noise.noise3(x * 2.2 + 11, y * 2.2, z * 2.2) + 0.1 * noise.noise3(x * 7, y * 7 + 5, z * 7);
      const wy = y + 0.32 * noise.noise3(x * 2.2, y * 2.2 + 23, z * 2.2) + 0.1 * noise.noise3(x * 7 + 9, y * 7, z * 7);
      const wz = z + 0.32 * noise.noise3(x * 2.2, y * 2.2, z * 2.2 + 37) + 0.1 * noise.noise3(x * 7, y * 7, z * 7 + 3);
      let best = 0, bd = -1e9;
      for (let p = 0; p < nP; p++) {
        const s = plates[p], d = wx * s.x + wy * s.y + wz * s.z + s.bias;
        if (d > bd) { bd = d; best = p; }
      }
      plate[k] = best;
      plates[best].area += AREA[(k / W) | 0];
    }
    // continental crust: a noise field nudged by each plate, so continents are not
    // simply plate-shaped (plates still decide where mountains rise)
    for (const s of plates) s.bias = rnd.float(-0.22, 0.22);
    const crust = new Float32Array(N);
    const co = rnd.float(0, 100);
    const crustAt = (x, y, z, p) => noise2.fbm3(x * 1.05 + co, y * 1.05, z * 1.05, 4) * 0.7 + noise.fbm3(x * 2.4, y * 2.4 + co, z * 2.4, 3) * 0.3 + plates[p].bias;
    for (let k = 0; k < N; k++) crust[k] = crustAt(X[k], Y[k], Z[k], plate[k]);
    const crustSea = levelFor(crust, P.ocean * 0.93);
    const cont = new Uint8Array(N);
    for (let k = 0; k < N; k++) cont[k] = crust[k] > crustSea ? 1 : 0;
    await report(0.12, 'Pushing plates together');

    // ---- boundaries: convergence makes mountains and trenches, divergence makes rifts and ridges
    const bEff = new Float32Array(N), bWidth = new Float32Array(N);
    const isB = new Uint8Array(N);
    for (let k = 0; k < N; k++) {
      const a = plate[k];
      let sum = 0, cnt = 0, other = -1, nx = 0, ny = 0, nz = 0;
      const x = X[k], y = Y[k], z = Z[k];
      for (let d = 0; d < 4; d++) {
        const k2 = NB[k * 8 + d], b = plate[k2];
        if (b === a) continue;
        const A = plates[a], Bp = plates[b];
        const vax = A.oy * z - A.oz * y, vay = A.oz * x - A.ox * z, vaz = A.ox * y - A.oy * x;
        const vbx = Bp.oy * z - Bp.oz * y, vby = Bp.oz * x - Bp.ox * z, vbz = Bp.ox * y - Bp.oy * x;
        let dx = X[k2] - x, dy = Y[k2] - y, dz = Z[k2] - z;
        const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
        sum += (vax - vbx) * dx + (vay - vby) * dy + (vaz - vbz) * dz;
        nx += dx; ny += dy; nz += dz;
        cnt++; other = b;
      }
      if (!cnt) continue;
      isB[k] = 1;
      // is the crust continental a little way into each plate? (~3 degrees either side)
      const nl = Math.hypot(nx, ny, nz) || 1, s = 0.05 / nl;
      const Ac = crustAt(x - nx * s, y - ny * s, z - nz * s, a) > crustSea;
      const Bc = crustAt(x + nx * s, y + ny * s, z + nz * s, other) > crustSea;
      const conv = sum / cnt;
      let eff, width;
      if (conv > 0) {
        if (Ac && Bc) { eff = 0.95 * conv; width = 9; }        // collision: great ranges and plateaus
        else if (Ac) { eff = 0.7 * conv; width = 6; }          // continental side of a subduction zone
        else if (Bc) { eff = -0.45 * conv; width = 3; }        // ocean side: trench
        else { eff = 0.5 * conv; width = 3; }                  // island arc
      } else {
        const dv = -conv;
        if (Ac && Bc) { eff = -0.3 * dv; width = 4; }          // rift valley
        else if (!Ac && !Bc) { eff = 0.18 * dv; width = 4; }   // mid-ocean ridge
        else { eff = -0.08 * dv; width = 3; }
      }
      bEff[k] = eff * 0.42; bWidth[k] = width;
    }
    // spread each boundary's effect outward through its plate. Distances are measured on the
    // sphere (in equator-cell units), so ranges keep their width near the poles.
    const dist = new Float32Array(N).fill(1e9), src = new Int32Array(N).fill(-1);
    const sx = Array.from(LAT, l => Math.max(0.02, Math.cos(l)));
    const hp = new Heap(N * 8 + 8);
    for (let k = 0; k < N; k++) if (isB[k]) { dist[k] = 0; src[k] = k; hp.push(0, k); }
    while (hp.n) {
      const k = hp.pop(), dk = hp.lastKey;
      if (dk > dist[k]) continue;
      const ex = sx[(k / W) | 0];
      for (let d = 0; d < 8; d++) {
        const k2 = NB[k * 8 + d];
        if (plate[k2] !== plate[k]) continue;
        const nd = dk + (d < 2 ? ex : d < 4 ? 1 : Math.sqrt(ex * ex + 1));
        if (nd < dist[k2]) { dist[k2] = nd; src[k2] = src[k]; hp.push(nd, k2); }
      }
    }
    await report(0.22, 'Raising mountains');

    // ---- elevation
    // smoothed plate bases make continental shelves instead of cliffs
    let base = new Float32Array(N);
    for (let k = 0; k < N; k++) base[k] = C.clamp((crust[k] - crustSea) * 3.2, -0.6, 0.45) + (cont[k] ? 0.06 : -0.1);
    base = blur(base, W, H, 2, 2);
    const elev = new Float32Array(N), mount = new Float32Array(N);
    const rough = P.rough;
    for (let k = 0; k < N; k++) {
      const x = X[k], y = Y[k], z = Z[k];
      let m = 0;
      if (src[k] >= 0) {
        const s = src[k], w = bWidth[s], dd = dist[k] / w;
        m = bEff[s] * Math.exp(-dd * dd);
      }
      mount[k] = m;
      const large = noise.fbm3(x * 1.4 + 3, y * 1.4, z * 1.4, 5) * 0.2;
      const detail = noise2.fbm3(x * 5, y * 5, z * 5, 4) * 0.07;
      const ridge = m > 0.04 ? (noise2.ridged3(x * 4 + 7, y * 4, z * 4, 5) - 0.35) * Math.min(1, m * 4) * 0.35 : 0;
      elev[k] = base[k] + m + (large + detail) * rough + ridge * rough;
    }
    // sea level: the height below which the chosen share of the surface lies
    const sea = levelFor(elev, P.ocean);
    // normalise: land 0..1 (1 = highest peak), sea 0..-1 (-1 = deepest trench)
    let landMax = 1e-6, seaMin = -1e-6;
    for (let k = 0; k < N; k++) { const v = elev[k] - sea; if (v > landMax) landMax = v; if (v < seaMin) seaMin = v; }
    for (let k = 0; k < N; k++) {
      const v = elev[k] - sea;
      elev[k] = v >= 0 ? Math.pow(v / landMax, 1.15) : -Math.pow(v / seaMin, 0.8);
    }
    await report(0.34, 'Warming the equator');

    // ---- temperature (°C, annual mean)
    const temp = new Float32Array(N);
    const TPROF = [[0, 27], [15, 25.5], [30, 20], [45, 11], [60, 1], [70, -8], [80, -17], [90, -24]];
    const zonalT = d => {
      for (let i = 1; i < TPROF.length; i++) if (d <= TPROF[i][0]) return C.lerp(TPROF[i - 1][1], TPROF[i][1], (d - TPROF[i - 1][0]) / (TPROF[i][0] - TPROF[i - 1][0]));
      return -24;
    };
    for (let j = 0; j < H; j++) {
      const t0 = zonalT(Math.abs(LAT[j]) * 180 / Math.PI) + P.temp;
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        temp[k] = elev[k] > 0 ? t0 - elev[k] * 42 : t0 + 1.5;
      }
    }
    await report(0.4, 'Blowing rain across the land');

    // ---- rainfall: moisture carried along prevailing winds, wrung out by mountains
    const rain = new Float32Array(N);
    for (let j = 0; j < H; j++) {
      const latDeg = Math.abs(LAT[j]) * 180 / Math.PI;
      const dir = latDeg < 30 || latDeg > 62 ? -1 : 1; // trade winds and polar easterlies blow west; westerlies blow east
      let m = 0.5, prevE = 0;
      for (let lap = 0; lap < 2; lap++) {
        for (let s = 0; s < W; s++) {
          const i = dir > 0 ? s : W - 1 - s, k = j * W + i;
          const e = elev[k], T = temp[k];
          if (e < 0) {
            const cap = C.clamp((T + 12) / 40, 0.06, 1);
            m += (cap - m) * 0.06;
            if (lap) rain[k] = m * 0.03;
            prevE = 0;
          } else {
            const up = Math.max(0, e - prevE);
            const frac = Math.min(0.3, 0.018 + up * 2.6);
            const r = m * frac;
            m -= r;
            m += r * (T > 0 ? 0.42 : 0.15);  // plants and lakes give some of it back
            if (lap) rain[k] = r;
            prevE = e;
          }
        }
      }
    }
    // the global circulation: wet tropics, dry horse latitudes, stormy middle latitudes, dry poles
    const zone = latDeg => {
      const pts = [[0, 1.55], [8, 1.45], [18, 0.85], [26, 0.32], [33, 0.6], [45, 1.0], [58, 0.95], [70, 0.5], [90, 0.25]];
      for (let i = 1; i < pts.length; i++) if (latDeg <= pts[i][0]) {
        const t = (latDeg - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
        return C.lerp(pts[i - 1][1], pts[i][1], t * t * (3 - 2 * t));
      }
      return 0.25;
    };
    for (let j = 0; j < H; j++) {
      const z = zone(Math.abs(LAT[j]) * 180 / Math.PI) * P.wet;
      for (let i = 0; i < W; i++) rain[j * W + i] *= z;
    }
    const rainS = blur(rain, W, H, 2, 2);
    const precip = new Float32Array(N);
    for (let k = 0; k < N; k++) precip[k] = rainS[k] * 52000; // mm per year
    await report(0.5, 'Filling basins');

    // ---- hydrology: priority-flood so every drop reaches the sea
    const filled = new Float32Array(N);
    const done = new Uint8Array(N);
    const heap = new Heap(N + 8);
    for (let k = 0; k < N; k++) {
      if (elev[k] < 0) {
        filled[k] = elev[k]; done[k] = 1;
        for (let d = 0; d < 8; d++) if (elev[NB[k * 8 + d]] >= 0) { heap.push(0, k); break; }
      }
    }
    const down = new Int32Array(N).fill(-1);
    const order = new Int32Array(N);
    let no = 0;
    while (heap.n) {
      const k = heap.pop(), h = heap.lastKey;
      for (let d = 0; d < 8; d++) {
        const k2 = NB[k * 8 + d];
        if (done[k2]) continue;
        done[k2] = 1;
        filled[k2] = Math.max(elev[k2], h + 1e-5);
        down[k2] = k;           // water flows back toward where the flood came from
        order[no++] = k2;
        heap.push(filled[k2], k2);
      }
    }
    // lakes: where filling raised the surface noticeably
    const lake = new Uint8Array(N);
    for (let k = 0; k < N; k++) if (elev[k] >= 0 && filled[k] - elev[k] > 0.012 && temp[k] > -9) lake[k] = 1;  // (hollows in ice sheets stay ice)
    // flow accumulation, from the highest cells down
    const flow = new Float32Array(N);
    for (let q = no - 1; q >= 0; q--) {
      const k = order[q];
      flow[k] += Math.max(0, precip[k] - 250) * AREA[(k / W) | 0] / 1000 + 0.02;
      const dn = down[k];
      if (dn >= 0 && elev[dn] >= 0) flow[dn] += flow[k];
    }
    await report(0.6, 'Naming the biomes');

    // ---- biomes
    const biome = new Uint8Array(N);
    for (let k = 0; k < N; k++) biome[k] = classify(temp[k], precip[k], elev[k], lake[k]);

    const world = { seed, P, W, H, N, X, Y, Z, LAT, AREA, NB, plate, plates, elev, mount, temp, precip, filled, down, flow, lake, biome, order: order.subarray(0, no), noise, noise2 };
    world.stats = stats(world);
    await report(0.66, 'Finding continents');
    return world;
  }

  // the value below which `frac` of the sphere's area lies (cells weighted by cos latitude)
  function levelFor(field, frac) {
    const n = field.length;
    let min = Infinity, max = -Infinity;
    for (let k = 0; k < n; k++) { if (field[k] < min) min = field[k]; if (field[k] > max) max = field[k]; }
    const BINS = 4096, hist = new Float64Array(BINS);
    const H = Math.round(Math.sqrt(n / 2)), Wd = n / H;
    let tot = 0;
    for (let k = 0; k < n; k++) {
      const w = Math.cos(Math.PI / 2 - (((k / Wd) | 0) + 0.5) / H * Math.PI);
      hist[Math.min(BINS - 1, ((field[k] - min) / (max - min) * BINS) | 0)] += w; tot += w;
    }
    let acc = 0, bin = 0;
    while (bin < BINS && acc + hist[bin] < frac * tot) acc += hist[bin++];
    return min + (bin + 0.5) / BINS * (max - min);
  }

  // separable box blur with longitude wrap; rx/ry radius in cells, `passes` repeats (~gaussian)
  function blur(src, W, H, r, passes) {
    let a = Float32Array.from(src), b = new Float32Array(src.length);
    for (let p = 0; p < passes; p++) {
      for (let j = 0; j < H; j++) {
        const row = j * W;
        let s = 0;
        for (let d = -r; d <= r; d++) s += a[row + ((d % W) + W) % W];
        for (let i = 0; i < W; i++) {
          b[row + i] = s / (2 * r + 1);
          s += a[row + (i + r + 1) % W] - a[row + ((i - r) % W + W) % W];
        }
      }
      for (let i = 0; i < W; i++) {
        for (let j = 0; j < H; j++) {
          let s = 0, n = 0;
          for (let d = -r; d <= r; d++) { const jj = j + d; if (jj >= 0 && jj < H) { s += b[jj * W + i]; n++; } }
          a[j * W + i] = s / n;
        }
      }
    }
    return a;
  }

  function stats(w) {
    const { N, W, elev, biome, AREA } = w;
    let landA = 0, totA = 0, maxE = 0, maxK = 0, minE = 0;
    const bA = new Float64Array(BIOMES.length);
    for (let k = 0; k < N; k++) {
      const a = AREA[(k / W) | 0];
      totA += a;
      if (elev[k] >= 0) { landA += a; bA[biome[k]] += a; }
      if (elev[k] > maxE) { maxE = elev[k]; maxK = k; }
      if (elev[k] < minE) minE = elev[k];
    }
    return { land: landA / totA, peakK: maxK, biomeArea: Array.from(bA, v => v / (landA || 1)) };
  }

  // metres above / below sea level, for display
  function metres(e) { return e >= 0 ? Math.round(e * 7600 / 10) * 10 : Math.round(e * 9200 / 10) * 10; }

  window.Worldgen = { generate, BIOMES, B, classify, metres, blur, DEFAULTS };
})();
