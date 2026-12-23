/* Globe — the page: builds a world from a seed, shows it as a spinning globe or a flat map,
   names its places, and answers "what is here?" for any point you click. */
(function () {
  'use strict';
  const C = window.Corner, WG = window.Worldgen, GR = window.GlobeRender;
  const $ = C.$, DEG = Math.PI / 180;
  const reduced = C.reducedMotion();

  // ---------------------------------------------------------------- settings
  const DEF = { ocean: 0.66, plates: 14, temp: 0, wet: 1, rough: 1 };
  const settings = Object.assign({}, DEF, C.store.get('globe:settings', {}));
  const prefs = Object.assign({ view: 'globe', layer: 'terrain', labels: true, clouds: true, grid: false, spin: !reduced },
    C.store.get('globe:prefs', {}));
  const savePrefs = () => C.store.set('globe:prefs', prefs);
  const LAYER_W = { terrain: 2048, elevation: 2048 };
  const SUN = (() => { const v = [-0.5, 0.42, 0.76], l = Math.hypot(...v); return v.map(x => x / l); })();

  // ---------------------------------------------------------------- elements & canvases
  const stage = $('#stage'), glCanvas = $('#gl'), mapCanvas = $('#map');
  let SW = 1, SH = 1, DPR = 1, dirty = true;
  let globe = null;
  try { globe = GR.createGlobe(glCanvas); } catch (e) { console.warn('globe shader:', e); globe = null; }
  if (!globe) {
    prefs.view = 'map';
    $('#nogl').classList.remove('hidden');
    $('#v-globe').disabled = true;
  }
  const ovFit = C.fitCanvas($('#ov'), {
    onResize(w, h, dpr) {
      SW = w; SH = h; DPR = dpr;
      glCanvas.width = Math.round(w * dpr); glCanvas.height = Math.round(h * dpr);
      dirty = true;
    },
  });
  const ov = ovFit.ctx;
  const mapFit = C.fitCanvas(mapCanvas, { onResize() { dirty = true; } });
  const mctx = mapFit.ctx;

  // ---------------------------------------------------------------- world state
  let world = null, lang = null, feats = [], planet = null, seed = '';
  let textures = {}, cloudsReady = false, cloudOff = 0;
  let regLand = null, regSea = null, regSub = null;
  let selected = null, pinPoint = null;
  let gen = 0;

  const view = { lat: 0.38, lon: 0, zoom: 1, vlat: 0, vlon: 0 };
  const mapv = { u: 0.5, v: 0.5, zoom: 1, vu: 0, vv: 0 };
  let fly = null, lastInteract = -1e9, spinAmt = prefs.spin ? 1 : 0;
  let B = GR.basis(view.lat, view.lon);
  let busy = false;

  const radius = () => Math.min(SW, SH) * (SW < 520 ? 0.47 : 0.42) * view.zoom;
  const mapBase = () => (SW >= SH ? SW : Math.min(SH * 1.7, SW * 2.4));
  const mapPx = () => mapBase() * mapv.zoom;               // pixels per full turn of longitude
  const wrapPi = a => a - C.TAU * Math.floor((a + Math.PI) / C.TAU);
  const wrap1 = a => a - Math.floor(a + 0.5);               // to [-0.5, 0.5)

  // ---------------------------------------------------------------- the generation pipeline
  function veil(on, msg, frac) {
    $('#veil').classList.toggle('hidden', !on);
    if (msg) $('#veil-msg').textContent = msg;
    if (frac != null) $('#veil-bar').style.width = Math.round(frac * 100) + '%';
  }

  async function build(newSeed) {
    const my = ++gen;
    busy = true;
    seed = String(newSeed).trim().slice(0, 40) || C.seedWord();
    $('#seed').value = seed;
    C.store.set('globe:seed', seed);
    veil(true, 'Cooling the crust', 0);
    try {
      const w = await WG.generate(seed, settings, (f, msg) => { if (my === gen) veil(true, msg + '…', f * 0.85); });
      if (my !== gen) return;
      veil(true, 'Naming places…', 0.58);
      await new Promise(r => setTimeout(r, 0));
      const L = window.Lang.makeLanguage(seed);
      const P = L.name('world');            // first, so the planet keeps its name when settings change
      const F = window.Features.find(w, L);
      const tex = await GR.paint(w, 'terrain', LAYER_W.terrain, f => { if (my === gen) veil(true, 'Painting the surface…', 0.62 + f * 0.36); });
      if (my !== gen) return;
      world = w; lang = L; feats = F; planet = P;
      textures = { terrain: tex };
      cloudsReady = false;
      selected = null; pinPoint = null; hidePin();
      buildRegions();
      if (globe) globe.setTexture(tex.image);
      renderPanel();
      // turn to face the biggest continent
      const big = feats.find(f => f.kind === 'continent');
      if (big) {
        view.lat = C.clamp(big.lat * DEG, -0.9, 0.9) * 0.7; view.lon = big.lon * DEG; view.zoom = 1;
        mapv.u = big.lon / 360 + 0.5; mapv.v = 0.5; mapv.zoom = 1;
      }
      veil(false);
      busy = false;
      dirty = true;
      if (prefs.layer !== 'terrain') await setLayer(prefs.layer, true);
      const cl = await GR.clouds(w, 1024);
      if (my !== gen) return;
      if (globe) globe.setClouds(cl);
      cloudsReady = true;
    } catch (err) {
      console.error(err);
      if (my === gen) { veil(true, 'Something went wrong making this world. Try another seed.', 1); busy = false; }
    }
  }

  async function setLayer(layer, quiet) {
    prefs.layer = layer; savePrefs();
    $('#layer').value = layer;
    renderLegend();
    if (!world) return;
    if (!textures[layer]) {
      const my = gen, w = world;
      if (!quiet || layer !== 'terrain') veil(true, 'Painting ' + $('#layer').selectedOptions[0].textContent.toLowerCase() + '…', 0);
      const tex = await GR.paint(w, layer, LAYER_W[layer] || 1024, f => veil(true, null, f));
      veil(false);
      if (my !== gen || w !== world) return;
      textures[layer] = tex;
    }
    if (prefs.layer === layer && globe) globe.setTexture(textures[layer].image);
    dirty = true;
  }

  // per-cell lookup of the named places, for "what is here?"
  function buildRegions() {
    const N = world.N;
    regLand = new Int16Array(N).fill(-1); regSea = new Int16Array(N).fill(-1); regSub = new Int16Array(N).fill(-1);
    const PRI = { desert: 1, range: 2, lake: 3, river: 4 };
    feats.forEach((f, i) => {
      if (f.kind === 'continent' || f.kind === 'island') for (const k of f.cells) regLand[k] = i;
      else if (f.kind === 'ocean' || f.kind === 'sea') for (const k of f.cells) regSea[k] = i;
      else if (PRI[f.kind]) {
        const cells = f.kind === 'river' ? f.stem : f.cells;
        for (const k of cells) {
          const ks = f.kind === 'river' ? [k, ...world.NB.subarray(k * 8, k * 8 + 4)] : [k];
          for (const q of ks) if (regSub[q] < 0 || PRI[feats[regSub[q]].kind] < PRI[f.kind]) regSub[q] = i;
        }
      }
    });
  }

  // ---------------------------------------------------------------- projection & picking
  function project(lat, lon) {
    if (prefs.view === 'globe') {
      const la = lat * DEG, lo = lon * DEG, cl = Math.cos(la);
      const wx = cl * Math.cos(lo), wy = Math.sin(la), wz = cl * Math.sin(lo);
      const r = radius();
      const x = wx * B.right[0] + wy * B.right[1] + wz * B.right[2];
      const y = wx * B.up[0] + wy * B.up[1] + wz * B.up[2];
      const z = wx * B.c[0] + wy * B.c[1] + wz * B.c[2];
      return { x: SW / 2 + x * r, y: SH / 2 - y * r, z };
    }
    const px = mapPx();
    return { x: SW / 2 + wrap1(lon / 360 + 0.5 - mapv.u) * px, y: SH / 2 + ((90 - lat) / 180 - mapv.v) * px / 2, z: 1 };
  }
  function pick(sx, sy) {
    if (prefs.view === 'globe') {
      const r = radius(), px = (sx - SW / 2) / r, py = -(sy - SH / 2) / r, r2 = px * px + py * py;
      if (r2 > 1) return null;
      const nz = Math.sqrt(1 - r2);
      const w = [0, 1, 2].map(i => B.right[i] * px + B.up[i] * py + B.c[i] * nz);
      return { lat: Math.asin(C.clamp(w[1], -1, 1)) / DEG, lon: Math.atan2(w[2], w[0]) / DEG };
    }
    const p = mapPx(), u = mapv.u + (sx - SW / 2) / p, v = mapv.v + (sy - SH / 2) / (p / 2);
    if (v < 0 || v > 1) return null;
    return { lat: 90 - v * 180, lon: (u - Math.floor(u)) * 360 - 180 };
  }
  function cellAt(lat, lon) {
    const { W, H } = world;
    const i = C.wrap(Math.floor((lon + 180) / 360 * W), W), j = C.clamp(Math.floor((90 - lat) / 180 * H), 0, H - 1);
    return j * W + i;
  }

  // ---------------------------------------------------------------- formatting
  const fmtM = m => C.fmt(Math.abs(m)) + ' m';
  const fmtArea = a => a >= 1e6 ? C.fmt(a / 1e6, 1) + ' million km²' : C.fmt(Math.round(a / 1000) * 1000) + ' km²';
  const fmtAreaShort = a => a >= 1e6 ? C.fmt(a / 1e6, 1) + 'M km²' : C.fmt(Math.round(a / 1000)) + 'k km²';
  const fmtLat = l => C.fmt(Math.abs(l), 1) + '° ' + (l >= 0 ? 'N' : 'S');
  const fmtLon = l => C.fmt(Math.abs(l), 1) + '° ' + (l >= 0 ? 'E' : 'W');
  const KIND_LABEL = { continent: 'Continent', island: 'Island', ocean: 'Ocean', sea: 'Sea', range: 'Mountain range', peak: 'Peak', river: 'River', lake: 'Lake', desert: 'Desert' };
  const WATERY = new Set(['ocean', 'sea', 'lake', 'river']);

  // ---------------------------------------------------------------- side panel
  function renderPanel() {
    const s = world.stats;
    $('#p-name').textContent = planet.name;
    const tongue = lang.autonym;
    $('#p-sub').innerHTML = planet.gloss
      ? `“${C.esc(planet.gloss)}” in ${C.esc(tongue)} · seed <span class="mono">${C.esc(seed)}</span>`
      : `an old ${C.esc(tongue)} name · seed <span class="mono">${C.esc(seed)}</span>`;
    $('#f-lang').textContent = tongue + ', a language';
    // a world first seen through the Telescope says where it is
    const visit = C.store.get('globe:visit', null), vEl = $('#p-visit');
    vEl.hidden = !(visit && visit.seed === seed);
    if (!vEl.hidden) {
      const nth = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][visit.nth - 1] || visit.nth + 'th';
      vEl.innerHTML = `The ${nth} planet of the star ${C.esc(visit.star)}, in the galaxy ${C.esc(visit.galaxy)}. <a href="../telescope/index.html" id="to-scope">Back to the Telescope</a>`;
      $('#to-scope').addEventListener('click', e => {
        if (C.embedded && window.parent !== window) { e.preventDefault(); window.parent.postMessage({ type: 'corner-open', id: 'telescope' }, '*'); }
      });
    }
    // stats
    let tA = 0, tS = 0, minE = 0;
    for (let k = 0; k < world.N; k++) { const a = world.AREA[(k / world.W) | 0]; tA += a; tS += world.temp[k] * a; if (world.elev[k] < minE) minE = world.elev[k]; }
    const rivers = feats.filter(f => f.kind === 'river').sort((a, b) => b.lenKm - a.lenKm);
    const tiles = [
      [Math.round(s.land * 100) + '%', 'land'],
      [C.fmt(tS / tA, 0) + ' °C', 'average temperature'],
      [fmtM(WG.metres(world.elev[s.peakK])), 'highest point'],
      [fmtM(WG.metres(minE)), 'deepest sea'],
      [rivers.length ? C.fmt(rivers[0].lenKm) + ' km' : '—', 'longest river'],
      [String(world.plates.length), 'tectonic plates'],
    ];
    $('#stats').innerHTML = tiles.map(([b, t]) => `<div class="stat"><b>${b}</b><span>${t}</span></div>`).join('');
    // biomes
    const bl = s.biomeArea.map((a, i) => [i, a]).filter(x => x[1] >= 0.006).sort((a, b) => b[1] - a[1]).slice(0, 11);
    const top = bl.length ? bl[0][1] : 1;
    $('#biomes').innerHTML = bl.map(([i, a]) => {
      const b = WG.BIOMES[i];
      return `<li><span class="sw" style="background:${b.color}"></span><span>${b.name}</span><span class="pc">${Math.round(a * 100)}%</span>` +
        `<span class="track"><i style="width:${(a / top * 100).toFixed(1)}%;background:${b.color}"></i></span></li>`;
    }).join('');
    renderGazetteer();
  }

  const GROUPS = [
    ['Continents', ['continent'], f => fmtAreaShort(f.km2), null, true],
    ['Islands', ['island'], f => fmtAreaShort(f.km2), null, false],
    ['Oceans and seas', ['ocean', 'sea'], f => fmtAreaShort(f.km2), null, true],
    ['Mountain ranges', ['range'], f => fmtM(f.peakM), null, false],
    ['Peaks', ['peak'], f => fmtM(f.heightM), (a, b) => b.heightM - a.heightM, false],
    ['Rivers', ['river'], f => C.fmt(f.lenKm) + ' km', (a, b) => b.lenKm - a.lenKm, false],
    ['Lakes', ['lake'], f => fmtAreaShort(f.km2), null, false],
    ['Deserts', ['desert'], f => fmtAreaShort(f.km2), null, false],
  ];
  function renderGazetteer() {
    const box = $('#gaz');
    box.innerHTML = '';
    for (const [title, kinds, meta, sort, open] of GROUPS) {
      let list = feats.filter(f => kinds.includes(f.kind));
      if (!list.length) continue;
      list = list.slice().sort(sort || ((a, b) => (b.km2 || b.peakM || 0) - (a.km2 || a.peakM || 0)));
      const d = document.createElement('details');
      if (open) d.open = true;
      d.innerHTML = `<summary>${title}<span class="n">${list.length}</span></summary><ul></ul>`;
      const ul = d.querySelector('ul');
      for (const f of list) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-pressed', 'false');
        b.innerHTML = `<span class="nm${WATERY.has(f.kind) ? ' water' : ''}">${C.esc(f.name)}</span><span class="meta">${meta(f)}</span>` +
          `<span class="gl">${f.gloss ? '“' + C.esc(f.gloss) + '”' : 'meaning lost'}</span>`;
        b.addEventListener('click', () => {
          selectFeature(f, true);
          const r = stage.getBoundingClientRect();
          if (r.bottom < 80 || r.top > innerHeight - 80) stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        });
        f._btn = b;
        li.appendChild(b); ul.appendChild(li);
      }
      box.appendChild(d);
    }
  }

  // ---------------------------------------------------------------- the info card
  function hidePin() { $('#pin').classList.add('hidden'); }
  function showPin(title, coords, rows) {
    $('#pin-title').textContent = title;
    $('#pin-coords').textContent = coords;
    $('#pin-dl').innerHTML = rows.filter(Boolean).map(([k, v]) => `<dt>${C.esc(k)}</dt><dd>${C.esc(v)}</dd>`).join('');
    $('#pin').classList.remove('hidden');
  }
  function topBiomes(cells, n) {
    const acc = new Map();
    for (const k of cells) { const b = world.biome[k]; acc.set(b, (acc.get(b) || 0) + 1); }
    return [...acc].sort((a, b) => b[1] - a[1]).slice(0, n).filter(x => x[1] / cells.length > 0.08).map(x => WG.BIOMES[x[0]].name.toLowerCase()).join(', ');
  }
  function meanOver(cells, field) { let s = 0; for (const k of cells) s += field[k]; return s / cells.length; }
  const nameOf = i => (i >= 0 ? feats[i].name : null);

  function selectFeature(f, flyThere) {
    selected = f; pinPoint = null;
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', g === f ? 'true' : 'false');
    const rows = [];
    if (f.kind === 'continent' || f.kind === 'island') {
      rows.push(['Area', fmtArea(f.km2)], ['Highest point', fmtM(f.peakM)], ['Average', C.fmt(meanOver(f.cells, world.temp), 0) + ' °C, ' + C.fmt(Math.round(meanOver(f.cells, world.precip) / 10) * 10) + ' mm rain a year'], ['Mostly', topBiomes(f.cells, 3)]);
    } else if (f.kind === 'ocean' || f.kind === 'sea') {
      rows.push(['Area', fmtArea(f.km2)], ['Deepest point', fmtM(f.deepM)]);
    } else if (f.kind === 'range') {
      const pk = feats.find(g => g.kind === 'peak' && g.range === f.name);
      rows.push(['Highest peak', pk ? pk.name + ', ' + fmtM(pk.heightM) : fmtM(f.peakM)], ['On', nameOf(regLand[f.k]) || '—']);
    } else if (f.kind === 'peak') {
      rows.push(['Height', fmtM(f.heightM)], ['Range', f.range]);
    } else if (f.kind === 'river') {
      const mouth = f.stem[0], out = world.down[mouth];
      rows.push(['Length', C.fmt(f.lenKm) + ' km'], ['Flows into', (out >= 0 && nameOf(regSea[out])) || 'the sea'], ['On', nameOf(regLand[mouth]) || '—']);
    } else if (f.kind === 'lake') {
      rows.push(['Area', fmtArea(f.km2)], ['Surface', fmtM(WG.metres(world.filled[f.k])) + ' above the sea']);
    } else if (f.kind === 'desert') {
      rows.push(['Area', fmtArea(f.km2)], ['Average', C.fmt(meanOver(f.cells, world.temp), 0) + ' °C, ' + C.fmt(Math.round(meanOver(f.cells, world.precip) / 10) * 10) + ' mm rain a year'], ['On', nameOf(regLand[f.k]) || '—']);
    }
    showPin(f.name, KIND_LABEL[f.kind] + ' · ' + (f.gloss ? '“' + f.gloss + '”' : 'meaning lost'), rows);
    if (flyThere) {
      const Z = { continent: 1.15, ocean: 1, sea: 1.5, island: 1.7, range: 1.9, desert: 1.7, lake: 2.4, river: 2, peak: 2.6 };
      flyTo(f.lat, f.lon, Z[f.kind] || 1.5);
    }
    dirty = true;
  }

  function showPlace(lat, lon) {
    const k = cellAt(lat, lon), e = world.elev[k], T = world.temp[k], P = world.precip[k];
    const b = WG.BIOMES[world.biome[k]];
    selected = null; pinPoint = { lat, lon };
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
    const rows = [];
    if (e < 0) {
      rows.push(['Depth', fmtM(WG.metres(e))], ['Water', C.fmt(T, 0) + ' °C on average'], ['In', nameOf(regSea[k]) || 'unnamed waters']);
    } else {
      const sub = regSub[k] >= 0 ? feats[regSub[k]] : null;
      rows.push(['Elevation', fmtM(WG.metres(world.lake[k] ? world.filled[k] : e))], ['Temperature', C.fmt(T, 0) + ' °C on average'],
        ['Rain', C.fmt(Math.round(P / 10) * 10) + ' mm a year'], ['On', nameOf(regLand[k]) || (world.lake[k] ? '—' : 'a small island')],
        sub ? [KIND_LABEL[sub.kind], sub.name] : null);
    }
    rows.push(['Plate', String(world.plate[k] + 1) + ' of ' + world.plates.length]);
    showPin(b.name, fmtLat(lat) + ', ' + fmtLon(lon), rows);
    dirty = true;
  }

  // ---------------------------------------------------------------- camera
  function flyTo(lat, lon, zoom) {
    lastInteract = performance.now();
    if (prefs.view === 'globe') {
      const lat1 = C.clamp(lat * DEG, -1.45, 1.45), lon1 = view.lon + wrapPi(lon * DEG - view.lon);
      const ang = Math.acos(C.clamp(Math.sin(view.lat) * Math.sin(lat1) + Math.cos(view.lat) * Math.cos(lat1) * Math.cos(lon1 - view.lon), -1, 1));
      fly = { kind: 'globe', a: [view.lat, view.lon, view.zoom], b: [lat1, lon1, Math.max(zoom, 1)], ang, t: 0, dur: reduced ? 0.001 : 0.7 + ang * 0.35 };
    } else {
      const u1 = mapv.u + wrap1(lon / 360 + 0.5 - mapv.u), v1 = (90 - lat) / 180;
      fly = { kind: 'map', a: [mapv.u, mapv.v, mapv.zoom], b: [u1, v1, C.clamp(zoom * 1.1, 1, 6)], ang: 0, t: 0, dur: reduced ? 0.001 : 0.8 };
    }
    view.vlat = view.vlon = mapv.vu = mapv.vv = 0;
  }
  function stepFly(dt) {
    fly.t = Math.min(1, fly.t + dt / fly.dur);
    const e = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2;
    const [a0, a1, a2] = fly.a, [b0, b1, b2] = fly.b;
    if (fly.kind === 'globe') {
      view.lat = a0 + (b0 - a0) * e; view.lon = a1 + (b1 - a1) * e;
      const dip = 1 - 0.3 * Math.sin(Math.PI * e) * Math.min(1, fly.ang / 1.6);
      view.zoom = (a2 + (b2 - a2) * e) * dip;
    } else {
      mapv.u = a0 + (b0 - a0) * e; mapv.v = a1 + (b1 - a1) * e; mapv.zoom = a2 + (b2 - a2) * e;
      clampMap();
    }
    if (fly.t >= 1) fly = null;
    dirty = true;
  }
  function clampMap() {
    mapv.zoom = C.clamp(mapv.zoom, 1, 6);
    const hpx = mapPx() / 2;
    if (hpx <= SH) mapv.v = 0.5;
    else { const half = SH / 2 / hpx; mapv.v = C.clamp(mapv.v, half, 1 - half); }
    mapv.u = mapv.u - Math.floor(mapv.u);
  }
  function zoomBy(f, sx, sy) {
    lastInteract = performance.now();
    fly = null;
    if (prefs.view === 'globe') { view.zoom = C.clamp(view.zoom * f, 0.75, 4.5); }
    else {
      sx = sx == null ? SW / 2 : sx; sy = sy == null ? SH / 2 : sy;
      const p0 = mapPx(), u = mapv.u + (sx - SW / 2) / p0, v = mapv.v + (sy - SH / 2) / (p0 / 2);
      mapv.zoom = C.clamp(mapv.zoom * f, 1, 6);
      const p1 = mapPx();
      mapv.u = u - (sx - SW / 2) / p1; mapv.v = v - (sy - SH / 2) / (p1 / 2);
      clampMap();
    }
    dirty = true;
  }

  // ---------------------------------------------------------------- pointer input
  const pointers = new Map();
  let drag = null, pinch = null;
  const stageXY = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function onDown(e) {
    if (!world) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, stageXY(e));
    fly = null; lastInteract = performance.now();
    view.vlat = view.vlon = mapv.vu = mapv.vv = 0;
    if (pointers.size === 1) {
      const [x, y] = stageXY(e);
      drag = { x0: x, y0: y, x, y, t: performance.now(), moved: false };
    } else if (pointers.size === 2) {
      const [p, q] = [...pointers.values()];
      pinch = { d0: Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, z0: prefs.view === 'globe' ? view.zoom : mapv.zoom };
      if (drag) drag.moved = true;
    }
  }
  function onMove(e) {
    if (!world) return;
    const [x, y] = stageXY(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [x, y]);
    if (pinch && pointers.size >= 2) {
      const [p, q] = [...pointers.values()];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      const target = pinch.z0 * d / pinch.d0, cur = prefs.view === 'globe' ? view.zoom : mapv.zoom;
      zoomBy(target / cur, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      return;
    }
    if (drag && pointers.has(e.pointerId)) {
      const dx = x - drag.x, dy = y - drag.y, now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
      drag.x = x; drag.y = y; drag.t = now;
      if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) > 5) { drag.moved = true; e.currentTarget.classList.add('dragging'); }
      if (!drag.moved) return;
      lastInteract = now;
      if (prefs.view === 'globe') {
        const r = radius();
        const dl = -dx / r / Math.max(0.35, Math.cos(view.lat) * 0.5 + 0.5), dla = dy / r;
        view.lon += dl; view.lat = C.clamp(view.lat + dla, -1.5, 1.5);
        view.vlon = view.vlon * 0.6 + (dl / dt) * 0.4; view.vlat = view.vlat * 0.6 + (dla / dt) * 0.4;
      } else {
        const p = mapPx();
        const du = -dx / p, dv = -dy / (p / 2);
        mapv.u += du; mapv.v += dv; clampMap();
        mapv.vu = mapv.vu * 0.6 + (du / dt) * 0.4; mapv.vv = mapv.vv * 0.6 + (dv / dt) * 0.4;
      }
      dirty = true;
      return;
    }
    if (e.pointerType === 'mouse') hover(x, y);
  }
  function onUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    e.currentTarget.classList.remove('dragging');
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0 && drag) {
      if (!drag.moved && e.type === 'pointerup') {
        const hit = pick(drag.x0, drag.y0);
        if (hit) showPlace(hit.lat, hit.lon); else { selected = null; pinPoint = null; hidePin(); dirty = true; }
      } else if (performance.now() - drag.t > 80 || reduced) {
        view.vlat = view.vlon = mapv.vu = mapv.vv = 0;   // the pointer rested before letting go
      }
      drag = null;
    }
  }
  for (const cv of [glCanvas, mapCanvas]) {
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', () => { $('#readout').textContent = ''; });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const [x, y] = stageXY(e);
      zoomBy(Math.exp(-C.clamp(e.deltaY, -120, 120) * 0.0022), x, y);
    }, { passive: false });
    cv.addEventListener('dblclick', e => {
      const [x, y] = stageXY(e), hit = pick(x, y);
      if (hit) flyTo(hit.lat, hit.lon, (prefs.view === 'globe' ? view.zoom : mapv.zoom / 1.1) * 1.7);
    });
  }
  function hover(x, y) {
    const hit = pick(x, y);
    if (!hit) { $('#readout').textContent = ''; return; }
    const k = cellAt(hit.lat, hit.lon), e = world.elev[k];
    const h = e < 0 ? fmtM(WG.metres(e)) + ' deep' : fmtM(WG.metres(e));
    $('#readout').textContent = `${fmtLat(hit.lat)} ${fmtLon(hit.lon)} · ${h} · ${WG.BIOMES[world.biome[k]].name}`;
  }

  // ---------------------------------------------------------------- the frame
  function update(dt) {
    const now = performance.now();
    if (fly) stepFly(dt);
    const idle = !drag && !fly && now - lastInteract > 5000;
    spinAmt = C.clamp(spinAmt + (prefs.spin && idle && !reduced ? dt * 0.5 : -dt * 3), 0, 1);
    if (prefs.view === 'globe') {
      if (!drag && !fly && (Math.abs(view.vlon) > 1e-4 || Math.abs(view.vlat) > 1e-4)) {
        view.lon += view.vlon * dt; view.lat = C.clamp(view.lat + view.vlat * dt, -1.5, 1.5);
        const k = Math.exp(-dt * 3.2); view.vlon *= k; view.vlat *= k;
        dirty = true;
      }
      if (spinAmt > 0) { view.lon -= 0.055 * spinAmt * dt; dirty = true; }
    } else if (!drag && !fly && (Math.abs(mapv.vu) > 1e-5 || Math.abs(mapv.vv) > 1e-5)) {
      mapv.u += mapv.vu * dt; mapv.v += mapv.vv * dt; clampMap();
      const k = Math.exp(-dt * 3.2); mapv.vu *= k; mapv.vv *= k;
      dirty = true;
    }
    if (prefs.clouds && cloudsReady && !reduced && prefs.layer === 'terrain' && prefs.view === 'globe') { cloudOff += dt * 0.0016; dirty = true; }
  }

  function drawGlobe() {
    B = GR.basis(view.lat, view.lon);
    globe.draw({
      scale: radius() * DPR, rot: B.rot, sun: SUN, cloudOff,
      // the cloud texture is soft, so thin the clouds out as we come in close
      clouds: prefs.clouds && cloudsReady && prefs.layer === 'terrain' ? 1 - 0.6 * C.smoothstep(1.3, 2.8, view.zoom) : 0,
      waterLayer: prefs.layer === 'terrain' ? 1 : 0,
      detail: prefs.layer === 'terrain' ? C.smoothstep(1.2, 3, view.zoom) : 0,
    });
  }

  function drawMap() {
    const ctx = mctx;
    ctx.fillStyle = '#07090f';
    ctx.fillRect(0, 0, SW, SH);
    const tex = textures[prefs.layer] || textures.terrain;
    if (!tex) return;
    const p = mapPx(), hpx = p / 2;
    const x0 = SW / 2 - mapv.u * p, y0 = SH / 2 - mapv.v * hpx;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const first = Math.floor(-x0 / p), last = Math.floor((SW - x0) / p);
    for (let t = first; t <= last; t++) ctx.drawImage(tex.canvas, x0 + t * p, y0, p, hpx);
    // a soft shade along the poles' edges so the map does not end abruptly
    if (hpx < SH) {
      ctx.strokeStyle = 'rgba(159, 208, 240, 0.25)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y0 - 0.5); ctx.lineTo(SW, y0 - 0.5); ctx.moveTo(0, y0 + hpx + 0.5); ctx.lineTo(SW, y0 + hpx + 0.5); ctx.stroke();
    }
  }

  // labels, grid and markers, drawn over either view
  const KIND = {
    ocean: { z: 0, size: 15, w: 500, it: true, col: 'water' },
    continent: { z: 0, size: 15, w: 750, col: 'land' },
    sea: { z: 1.35, size: 12.5, w: 500, it: true, col: 'water' },
    island: { z: 1.45, size: 12, w: 650, col: 'land' },
    range: { z: 1.7, size: 11.5, w: 600, col: 'range' },
    desert: { z: 1.9, size: 11.5, w: 500, col: 'desert' },
    lake: { z: 2.2, size: 11, w: 500, it: true, col: 'water' },
    river: { z: 2.3, size: 11, w: 500, it: true, col: 'water' },
    peak: { z: 2.5, size: 11, w: 600, col: 'peak', marker: true },
  };
  const COL = { water: '#b4dbf5', land: '#f6f1e8', range: '#efe2cf', desert: '#f3dfb3', peak: '#f2e6d4' };
  const ORDER = ['ocean', 'continent', 'sea', 'island', 'range', 'desert', 'lake', 'river', 'peak'];
  const fontFor = s => `${s.it ? 'italic ' : ''}${s.w} ${s.size}px Recursive, ui-sans-serif, system-ui, sans-serif`;

  function drawOverlay() {
    const ctx = ov;
    ctx.clearRect(0, 0, SW, SH);
    if (!world) return;
    if (prefs.grid) drawGrid(ctx);
    if (selected && selected.kind === 'river') drawRiver(ctx, selected);
    const zoom = prefs.view === 'globe' ? view.zoom : mapv.zoom * 1.35;
    if (prefs.labels) drawLabels(ctx, zoom);
    else if (selected) drawLabels(ctx, zoom, [selected]);
    if (pinPoint) {
      const p = project(pinPoint.lat, pinPoint.lon);
      if (p.z > 0.05) {
        ctx.lineWidth = 2; ctx.strokeStyle = '#07090f';
        ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, C.TAU); ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = '#9fd0f0';
        ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, C.TAU); ctx.stroke();
      }
    }
  }

  function drawLabels(ctx, zoom, only) {
    const boxes = [];
    const list = only || [...(selected ? [selected] : []), ...ORDER.flatMap(kind => feats.filter(f => f.kind === kind && f !== selected))];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const f of list) {
      const s = KIND[f.kind], isSel = f === selected;
      if (!isSel && zoom < s.z) continue;
      const p = project(f.lat, f.lon);
      let alpha = 1;
      if (prefs.view === 'globe') { if (p.z < 0.1) continue; alpha = C.smoothstep(0.1, 0.32, p.z); }
      ctx.font = fontFor(s);
      const tw = (f._tw && f._tw[0] === ctx.font) ? f._tw[1] : (f._tw = [ctx.font, ctx.measureText(f.name).width])[1];
      let lx = p.x, ly = p.y;
      if (s.marker) lx = p.x + 7 + tw / 2;
      const bx0 = (s.marker ? p.x - 6 : lx - tw / 2) - 4, bx1 = lx + tw / 2 + 4, by0 = ly - s.size * 0.65 - 2, by1 = ly + s.size * 0.65 + 2;
      if (bx1 < 0 || bx0 > SW || by1 < 0 || by0 > SH) continue;
      if (!isSel && boxes.some(b => bx0 < b[2] && bx1 > b[0] && by0 < b[3] && by1 > b[1])) continue;
      boxes.push([bx0, by0, bx1, by1]);
      ctx.globalAlpha = alpha;
      if (s.marker) {
        ctx.fillStyle = isSel ? '#9fd0f0' : COL.peak; ctx.strokeStyle = 'rgba(7,9,15,0.75)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 4.5); ctx.lineTo(p.x + 4.5, p.y + 3.5); ctx.lineTo(p.x - 4.5, p.y + 3.5); ctx.closePath();
        ctx.stroke(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(7, 9, 15, 0.72)'; ctx.lineWidth = 3.2;
      ctx.strokeText(f.name, lx, ly);
      ctx.fillStyle = isSel ? '#9fd0f0' : COL[s.col];
      ctx.fillText(f.name, lx, ly);
      if (isSel && !s.marker) {
        ctx.fillStyle = '#9fd0f0';
        ctx.fillRect(lx - tw / 2, ly + s.size * 0.62, tw, 1.5);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawRiver(ctx, f) {
    const { W, LAT } = world;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, c] of [[5, 'rgba(7,9,15,0.55)'], [2.2, '#9fd0f0']]) {
      ctx.lineWidth = w; ctx.strokeStyle = c;
      ctx.beginPath();
      let prev = null;
      for (const k of f.stem) {
        const lat = LAT[(k / W) | 0] / DEG, lon = ((k % W) + 0.5) / W * 360 - 180;
        const p = project(lat, lon);
        const ok = p.z > 0.02 && (!prev || Math.abs(p.x - prev.x) < SW / 3);
        if (ok && prev) ctx.lineTo(p.x, p.y); else if (ok) ctx.moveTo(p.x, p.y);
        prev = ok ? p : null;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrid(ctx) {
    ctx.save();
    ctx.lineWidth = 1;
    const seg = (pts, strong) => {
      ctx.strokeStyle = strong ? 'rgba(220, 235, 250, 0.32)' : 'rgba(220, 235, 250, 0.16)';
      ctx.beginPath();
      let prev = null;
      for (const [la, lo] of pts) {
        const p = project(la, lo);
        const ok = p.z > 0 && (!prev || Math.abs(p.x - prev.x) < SW / 3);
        if (ok && prev) ctx.lineTo(p.x, p.y); else if (ok) ctx.moveTo(p.x, p.y);
        prev = ok ? p : null;
      }
      ctx.stroke();
    };
    for (let la = -60; la <= 60; la += 30) { const pts = []; for (let lo = -180; lo <= 180; lo += 3) pts.push([la, lo]); seg(pts, la === 0); }
    for (let lo = -180; lo < 180; lo += 30) { const pts = []; for (let la = -90; la <= 90; la += 3) pts.push([la, lo]); seg(pts, lo === 0); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- legend
  function renderLegend() {
    const el = $('#legend'), layer = prefs.layer;
    const grad = (fn, xs) => 'linear-gradient(90deg,' + xs.map((x, i) => { const c = fn(x); return `rgb(${c.map(Math.round).join(',')}) ${(i / (xs.length - 1) * 100).toFixed(1)}%`; }).join(',') + ')';
    let html = '';
    if (layer === 'temperature') {
      html = `<b>Average temperature</b><div class="ramp" style="background:${grad(GR.tempRamp, [-40, -30, -20, -10, -5, 0, 5, 10, 15, 20, 25, 30])}"></div><div class="ticks"><span>−40</span><span>−20</span><span>0</span><span>15</span><span>30 °C</span></div>`;
    } else if (layer === 'rain') {
      html = `<b>Rain a year</b><div class="ramp" style="background:${grad(GR.rainRamp, [0, 250, 600, 1200, 2500, 5000])}"></div><div class="ticks"><span>0</span><span>250</span><span>600</span><span>1200</span><span>2500</span><span>5000 mm</span></div>`;
    } else if (layer === 'elevation') {
      const sea = x => C.mixRgb([110, 170, 210], [8, 30, 80], C.smoothstep(0, 0.8, -x));
      const fn = x => (x < 0 ? sea(x) : GR.hypso(x));
      html = `<b>Height</b><div class="ramp" style="background:${grad(fn, [-0.9, -0.6, -0.3, -0.05, 0, 0.1, 0.25, 0.4, 0.6, 0.8, 1])}"></div><div class="ticks"><span>−8 km</span><span>sea level</span><span>7.6 km</span></div>`;
    } else if (layer === 'plates') {
      html = `<b>Tectonic plates</b><div style="margin-top:4px">Each colour is one plate and the arrows show which way it drifts. Pale seams: plates colliding and raising mountains. Dark seams: plates pulling apart or one sliding under the other.</div>`;
    } else if (layer === 'biomes') {
      html = `<b>Biomes</b><div style="margin-top:4px">Colours match the list beside the map.</div>`;
    }
    el.innerHTML = html;
    el.classList.toggle('hidden', !html);
  }

  // ---------------------------------------------------------------- controls
  function setView(v) {
    if (v === 'globe' && !globe) return;
    if (v === prefs.view) return;
    if (v === 'map') {
      mapv.u = C.wrap(view.lon / C.TAU + 0.5, 1); mapv.v = 0.5 - view.lat / Math.PI; mapv.zoom = C.clamp(view.zoom * 1.1, 1, 6);
      clampMap();
    } else {
      view.lon = (mapv.u - 0.5) * C.TAU; view.lat = C.clamp((0.5 - mapv.v) * Math.PI, -1.2, 1.2); view.zoom = C.clamp(mapv.zoom / 1.1, 0.75, 4.5);
    }
    prefs.view = v; savePrefs();
    fly = null; view.vlat = view.vlon = mapv.vu = mapv.vv = 0;
    glCanvas.classList.toggle('hidden', v !== 'globe');
    mapCanvas.classList.toggle('hidden', v !== 'map');
    $('#v-globe').setAttribute('aria-pressed', String(v === 'globe'));
    $('#v-map').setAttribute('aria-pressed', String(v === 'map'));
    mapFit.resize();
    dirty = true;
  }
  $('#v-globe').addEventListener('click', () => setView('globe'));
  $('#v-map').addEventListener('click', () => setView('map'));
  $('#layer').addEventListener('change', e => setLayer(e.target.value));
  for (const [id, key] of [['#t-labels', 'labels'], ['#t-clouds', 'clouds'], ['#t-grid', 'grid'], ['#t-spin', 'spin']]) {
    const b = $(id);
    b.setAttribute('aria-pressed', String(!!prefs[key]));
    b.addEventListener('click', () => {
      prefs[key] = !prefs[key]; savePrefs();
      b.setAttribute('aria-pressed', String(prefs[key]));
      if (key === 'spin' && prefs.spin) lastInteract = -1e9;
      dirty = true;
    });
  }
  $('#new').addEventListener('click', () => { if (!busy) build(C.seedWord()); });
  $('#seedform').addEventListener('submit', e => { e.preventDefault(); if (!busy) build($('#seed').value); });
  $('#pin-x').addEventListener('click', () => {
    selected = null; pinPoint = null; hidePin(); dirty = true;
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
  });
  $('#z-in').addEventListener('click', () => zoomBy(1.4));
  $('#z-out').addEventListener('click', () => zoomBy(1 / 1.4));

  // settings sliders
  const SLIDERS = [
    ['ocean', v => Math.round(v * 100) + '% water'],
    ['plates', v => String(v)],
    ['temp', v => (v === 0 ? 'Earth-like' : (v > 0 ? '+' : '−') + Math.abs(v) + ' °C')],
    ['wet', v => '× ' + C.fmt(v, 2)],
    ['rough', v => '× ' + C.fmt(v, 2)],
  ];
  function syncSliders() {
    for (const [key, fmt] of SLIDERS) {
      const inp = $('#s-' + key);
      inp.value = settings[key];
      $('#o-' + key).textContent = fmt(Number(settings[key]));
    }
  }
  for (const [key, fmt] of SLIDERS) {
    $('#s-' + key).addEventListener('input', e => {
      settings[key] = Number(e.target.value);
      $('#o-' + key).textContent = fmt(settings[key]);
      C.store.set('globe:settings', settings);
    });
  }
  $('#regen').addEventListener('click', () => { if (!busy) build(seed); });
  $('#defaults').addEventListener('click', () => {
    Object.assign(settings, DEF); C.store.set('globe:settings', settings); syncSliders();
    if (!busy) build(seed);
  });
  syncSliders();

  // keyboard: arrows turn or pan, +/- zoom, Escape closes the card (before the hub sees it)
  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
    const step = 0.12 / (prefs.view === 'globe' ? view.zoom : mapv.zoom);
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key]) {
      const [dx, dy] = arrows[e.key];
      lastInteract = performance.now(); fly = null;
      if (prefs.view === 'globe') { view.lon += dx * step * 2; view.lat = C.clamp(view.lat - dy * step * 2, -1.5, 1.5); }
      else { mapv.u += dx * step * 0.5; mapv.v += dy * step; clampMap(); }
      dirty = true; e.preventDefault();
    } else if (e.key === '+' || e.key === '=') { zoomBy(1.25); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { zoomBy(1 / 1.25); e.preventDefault(); }
    else if (e.key === 'Escape' && !$('#pin').classList.contains('hidden')) { $('#pin-x').click(); e.preventDefault(); }
  });

  // ---------------------------------------------------------------- go
  glCanvas.classList.toggle('hidden', prefs.view !== 'globe');
  mapCanvas.classList.toggle('hidden', prefs.view !== 'map');
  $('#v-globe').setAttribute('aria-pressed', String(prefs.view === 'globe'));
  $('#v-map').setAttribute('aria-pressed', String(prefs.view === 'map'));
  $('#layer').value = prefs.layer;
  renderLegend();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const f of feats) f._tw = null; dirty = true; });

  let sinceDraw = 0;
  C.loop(dt => {
    if (!world) return;
    update(dt);
    sinceDraw += dt;
    if (!dirty && sinceDraw < 0.5) return;
    dirty = false; sinceDraw = 0;
    if (prefs.view === 'globe' && globe) drawGlobe(); else drawMap();
    drawOverlay();
  });

  build(C.store.get('globe:seed', null) || C.seedWord());

  // debug handle for headless checks
  window.globeApp = { get world() { return world; }, get feats() { return feats; }, view, mapv, prefs, build, setView, setLayer, selectFeature, showPlace, project, pick };
})();
