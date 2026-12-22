/* Features — finds the named places of a generated world: continents, islands, oceans and
   seas, mountain ranges and their peaks, rivers, lakes and deserts. Exposes window.Features. */
(function () {
  'use strict';
  const C = window.Corner, WG = window.Worldgen;
  const R_KM = 6371;

  function find(world, lang) {
    const { W, H, N, NB, elev, lake, biome, flow, down, AREA, LAT, temp } = world;
    const cellKm2 = (C.TAU / W) * (Math.PI / H) * R_KM * R_KM;
    const area = k => AREA[(k / W) | 0] * cellKm2;
    const lonOf = k => ((k % W) + 0.5) / W * 360 - 180;
    const latOf = k => LAT[(k / W) | 0] * 180 / Math.PI;
    const isLand = k => elev[k] >= 0 && !lake[k];
    const feats = [];
    const add = (f) => { feats.push(f); return f; };

    // components over cells passing `test`, 8-connected
    function components(test, minCells) {
      const comp = new Int32Array(N).fill(-1), out = [];
      const stack = new Int32Array(N);
      for (let k = 0; k < N; k++) {
        if (comp[k] >= 0 || !test(k)) continue;
        const id = out.length, cells = [];
        let sp = 0; stack[sp++] = k; comp[k] = id;
        while (sp) {
          const c = stack[--sp]; cells.push(c);
          for (let d = 0; d < 8; d++) {
            const n = NB[c * 8 + d];
            if (comp[n] < 0 && test(n)) { comp[n] = id; stack[sp++] = n; }
          }
        }
        out.push(cells);
      }
      return { comp, list: out.filter(c => c.length >= (minCells || 1)) };
    }
    // the cell of a set closest to its mean direction on the sphere
    function centre(cells) {
      let x = 0, y = 0, z = 0;
      for (const k of cells) { x += world.X[k]; y += world.Y[k]; z += world.Z[k]; }
      let best = cells[0], bd = -2;
      for (const k of cells) { const d = world.X[k] * x + world.Y[k] * y + world.Z[k] * z; if (d > bd) { bd = d; best = k; } }
      return best;
    }
    // distance (grid steps) from the nearest cell failing `inside`, over cells passing it
    function depth(inside) {
      const dist = new Int32Array(N).fill(-1), q = new Int32Array(N);
      let h = 0, t = 0;
      for (let k = 0; k < N; k++) {
        if (!inside(k)) continue;
        for (let d = 0; d < 4; d++) if (!inside(NB[k * 8 + d])) { dist[k] = 0; q[t++] = k; break; }
      }
      while (h < t) {
        const k = q[h++];
        for (let d = 0; d < 4; d++) {
          const n = NB[k * 8 + d];
          if (dist[n] < 0 && inside(n)) { dist[n] = dist[k] + 1; q[t++] = n; }
        }
      }
      return dist;
    }
    const km2 = cells => cells.reduce((s, k) => s + area(k), 0);
    const totalKm2 = 4 * Math.PI * R_KM * R_KM;

    // ---- land masses
    const landDepth = depth(isLand);
    const lands = components(isLand, 6).list.map(cells => ({ cells, km2: km2(cells) })).sort((a, b) => b.km2 - a.km2);
    const landTotal = lands.reduce((s, l) => s + l.km2, 0) || 1;
    let nIslands = 0;
    for (const L of lands) {
      const share = L.km2 / landTotal;
      const kind = share > 0.035 || (L === lands[0]) ? 'continent' : 'island';
      if (kind === 'island' && (nIslands >= 14 || L.km2 < totalKm2 * 0.0006)) continue;
      if (kind === 'island') nIslands++;
      let anchor = L.cells[0], best = -1;
      for (const k of L.cells) if (landDepth[k] > best) { best = landDepth[k]; anchor = k; }
      let peak = L.cells[0];
      for (const k of L.cells) if (elev[k] > elev[peak]) peak = k;
      const nm = lang.name(kind === 'continent' ? 'land' : 'island');
      add({ kind, ...nm, k: anchor, km2: L.km2, cells: L.cells, peakM: WG.metres(elev[peak]) });
    }

    // ---- oceans and seas: basins grown from the points farthest from land
    const isSea = k => elev[k] < 0;
    const seaDepth = depth(isSea);
    const cand = [];
    for (let k = 0; k < N; k++) if (seaDepth[k] > 6) cand.push(k);
    cand.sort((a, b) => seaDepth[b] - seaDepth[a]);
    const seeds = [];
    for (const k of cand) {
      if (seeds.length >= 7) break;
      let ok = true;
      for (const s of seeds) {
        const dot = world.X[k] * world.X[s] + world.Y[k] * world.Y[s] + world.Z[k] * world.Z[s];
        if (dot > Math.cos(55 * Math.PI / 180)) { ok = false; break; }
      }
      if (ok) seeds.push(k);
    }
    if (seeds.length) {
      const owner = new Int32Array(N).fill(-1), q = new Int32Array(N);
      let h = 0, t = 0;
      seeds.forEach((s, i) => { owner[s] = i; q[t++] = s; });
      while (h < t) {
        const k = q[h++];
        for (let d = 0; d < 4; d++) {
          const n = NB[k * 8 + d];
          if (owner[n] < 0 && isSea(n)) { owner[n] = owner[k]; q[t++] = n; }
        }
      }
      const basins = seeds.map(() => []);
      for (let k = 0; k < N; k++) if (owner[k] >= 0) basins[owner[k]].push(k);
      seeds.forEach((s, i) => {
        const a = km2(basins[i]);
        if (a < totalKm2 * 0.004) return;
        const kind = a > totalKm2 * 0.07 ? 'ocean' : 'sea';
        let deep = basins[i][0];
        for (const k of basins[i]) if (elev[k] < elev[deep]) deep = k;
        add({ kind, ...lang.name('sea'), k: s, km2: a, cells: basins[i], deepM: WG.metres(elev[deep]) });
      });
    }

    // ---- mountain ranges and their highest peaks
    const ranges = components(k => elev[k] > 0.4 && !lake[k], 14).list.sort((a, b) => b.length - a.length).slice(0, 9);
    for (const cells of ranges) {
      let peak = cells[0];
      for (const k of cells) if (elev[k] > elev[peak]) peak = k;
      const r = add({ kind: 'range', ...lang.name('mount'), k: centre(cells), cells, peakK: peak, peakM: WG.metres(elev[peak]) });
      const p = lang.name('peak');
      add({ kind: 'peak', ...p, k: peak, heightM: r.peakM, range: r.name });
    }

    // ---- rivers: trace the main stem up from each big mouth
    const mouths = [];
    for (let k = 0; k < N; k++) {
      if (!isLand(k) || flow[k] < 60 || temp[k] < -9) continue;
      const dn = down[k];
      if (dn < 0 || !isLand(dn)) mouths.push(k);
    }
    mouths.sort((a, b) => flow[b] - flow[a]);
    const taken = new Uint8Array(N);
    let nr = 0;
    for (const m of mouths) {
      if (nr >= 12 || taken[m]) continue;
      const stem = [m];
      let cur = m, lenKm = 0;
      for (let guard = 0; guard < 4000; guard++) {
        let up = -1, uf = 0;
        for (let d = 0; d < 8; d++) {
          const n = NB[cur * 8 + d];
          if (down[n] === cur && flow[n] > uf && isLand(n)) { uf = flow[n]; up = n; }
        }
        if (up < 0 || uf < 6 || temp[up] < -9) break;   // rivers end at the ice
        const j1 = (cur / W) | 0, j2 = (up / W) | 0;
        const dx = (((up % W) - (cur % W) + W + W / 2) % W - W / 2) * Math.cos(LAT[j1]), dy = j2 - j1;
        lenKm += Math.hypot(dx * C.TAU / W, dy * Math.PI / H) * R_KM;
        stem.push(up); cur = up;
      }
      if (stem.length < 8) continue;
      for (const k of stem) taken[k] = 1;
      nr++;
      add({ kind: 'river', ...lang.name('river'), k: stem[Math.floor(stem.length * 0.45)], stem, lenKm: Math.round(lenKm / 10) * 10, flow: flow[m] });
    }

    // ---- lakes
    const lakes = components(k => lake[k] === 1, 3).list.sort((a, b) => b.length - a.length).slice(0, 8);
    for (const cells of lakes) add({ kind: 'lake', ...lang.name('lake'), k: centre(cells), cells, km2: km2(cells) });

    // ---- deserts
    const dry = new Set([WG.B.desert, WG.B.colddesert]);
    const deserts = components(k => dry.has(biome[k]), 30).list.sort((a, b) => b.length - a.length).slice(0, 6);
    for (const cells of deserts) add({ kind: 'desert', ...lang.name('desert'), k: centre(cells), cells, km2: km2(cells) });

    for (const f of feats) { f.lat = latOf(f.k); f.lon = lonOf(f.k); }
    return feats;
  }

  window.Features = { find };
})();
