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
  const prefs = Object.assign({ view: 'globe', layer: 'terrain', labels: true, clouds: true, night: false, roads: true, grid: false, spin: !reduced, history: false, tongues: false, word: '', tree: false },
    C.store.get('globe:prefs', {}));
  const savePrefs = () => C.store.set('globe:prefs', prefs);
  const LAYER_W = { terrain: 2048, elevation: 2048 };
  // the sun stands over the viewer's left shoulder by day; at night it swings round behind the planet
  const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const SUN_DAY = unit([-0.5, 0.42, 0.76]), SUN_NIGHT = unit([-0.7, 0.44, -0.62]);
  const SUN_ANG = Math.acos(SUN_DAY.reduce((a, x, i) => a + x * SUN_NIGHT[i], 0));
  function sunAt(t) {
    const e = t * t * (3 - 2 * t), a = Math.sin((1 - e) * SUN_ANG) / Math.sin(SUN_ANG), b = Math.sin(e * SUN_ANG) / Math.sin(SUN_ANG);
    return SUN_DAY.map((x, i) => x * a + SUN_NIGHT[i] * b);
  }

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
      dirty = true;
    },
  });
  // the stars are drawn once, on a canvas of their own behind the globe
  let skyFit = null;
  skyFit = C.fitCanvas($('#sky'), { onResize() { paintSky(); } });
  function paintSky() { if (skyFit && seed) GR.stars(skyFit.ctx, skyFit.w, skyFit.h, skyFit.dpr, seed); }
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
  let fly = null, lastInteract = -1e9, nudged = -1e9, spinAmt = prefs.spin ? 1 : 0;
  let B = GR.basis(view.lat, view.lon);
  let busy = false;
  // night: 0 by day, 1 when the sun has gone round. The measured layers are always read by daylight.
  const wantNight = () => (prefs.night && prefs.layer === 'terrain' ? 1 : 0);
  let night = wantNight(), skyT = 1, mag = [0, 1, 0];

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
      resetHistory();
      buildRegions(); paintSky();
      { const r = C.rng('mag:' + seed), la = (90 - r.float(5, 13)) * DEG, lo = r.float(0, C.TAU); mag = [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)]; }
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
      if (prefs.tree && my === gen) await setTree(true);
      else if (prefs.history && my === gen) await setHistory(true);
      else if (prefs.night && my === gen) await ensureAnnals();
      if (my !== gen) return;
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
    if (histOn()) paintPolitics();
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
  let J = null, Tr = null, pinGo = null, pinName = null;                       // the journey under way (journey.js), and what the card's button does
  function hidePin() { $('#pin').classList.add('hidden'); }
  // who: the language of whoever says the title aloud, for names that come from one (null: the first language)
  function showPin(title, coords, rows, go, label, who) {
    if (J && J.on) J.stop();
    pinGo = go || null; $('#pin-act').hidden = !go; $('#pin-go').textContent = label || 'Travel from here';
    $('#pin-title').textContent = title;
    window.Voice.stop(); pinName = who === undefined ? null : [title, window.Voice.of((annals || world).seed, who || (annals && annals.cultures[0]))]; $('#pin-say').hidden = !pinName;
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
    clearHistSel();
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
    showPin(f.name, KIND_LABEL[f.kind] + ' · ' + (f.gloss ? '“' + f.gloss + '”' : 'meaning lost'), rows, null, '', null);
    if (flyThere) {
      const Z = { continent: 1.15, ocean: 1, sea: 1.5, island: 1.7, range: 1.9, desert: 1.7, lake: 2.4, river: 2, peak: 2.6 };
      flyTo(f.lat, f.lon, Z[f.kind] || 1.5);
    }
    dirty = true;
  }

  function showPlace(lat, lon) {
    const k = cellAt(lat, lon), e = world.elev[k], T = world.temp[k], P = world.precip[k];
    const b = WG.BIOMES[world.biome[k]];
    clearHistSel();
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
    if (histOn() && e >= 0 && !world.lake[k]) {
      const o = terr.owner[k];
      rows.push(['In year ' + hy, o >= 0 ? stateName(annals.polities[o], hy) : 'no one holds this land']);
      if (o >= 0) rows.push(['Speech', TG.speechAt(snap.cities[terr.via[k]].ct, hy).autonym]);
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
    lastInteract = nudged = performance.now();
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
      if (!drag.moved && e.type === 'pointerup' && J.on) J.click(drag.x0, drag.y0, e.pointerType === 'mouse' ? 12 : 18);
      else if (!drag.moved && e.type === 'pointerup') {
        const { city, tongue } = under(drag.x0, drag.y0, e.pointerType === 'mouse');
        const hit = city ? null : pick(drag.x0, drag.y0);
        const say = tongue ? tongue.id : hit && tongueMap ? tongueMap.owner[cellAt(hit.lat, hit.lon)] : -1;
        if (city) selectCity(city.ct);
        else if (say >= 0) selectTongue(annals.cultures[say]);
        else if (hit) showPlace(hit.lat, hit.lon); else { clearHistSel(); selected = null; pinPoint = null; hidePin(); dirty = true; }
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
    cv.addEventListener('pointerleave', () => { $('#readout').textContent = ''; J.leave(); });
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
    if (J.on) { $('#readout').textContent = J.hover(x, y); return; }
    const hit = pick(x, y);
    if (!hit) { $('#readout').textContent = ''; return; }
    const k = cellAt(hit.lat, hit.lon), e = world.elev[k];
    const h = e < 0 ? fmtM(WG.metres(e)) + ' deep' : fmtM(WG.metres(e));
    let tail = WG.BIOMES[world.biome[k]].name;
    if (histOn()) {
      const { city: c, tongue } = under(x, y, true);
      if (c) tail = c.name + ', ' + fmtPeople(c.pop) + ' people';
      else if (tongue || (tongueMap && tongueMap.owner[k] >= 0)) { const t = tongue || annals.cultures[tongueMap.owner[k]], e = prefs.word ? TG.word(t, prefs.word, hy) : null; tail += ' · ' + t.autonym + (prefs.word ? ` · ${prefs.word}: ${e ? e.form : 'no word yet'}` : ''); }
      else if (terr.owner[k] >= 0) tail += ' · ' + stateName(annals.polities[terr.owner[k]], hy);
    }
    $('#readout').textContent = `${fmtLat(hit.lat)} ${fmtLon(hit.lon)} · ${h} · ${tail}`;
  }

  // ---------------------------------------------------------------- the frame
  function playOn(dt) {
    if (!histOn()) return;
    if (playing) {
      playAcc += dt;
      let n = 0;
      while (playAcc >= PLAY_DT) { playAcc -= PLAY_DT; n++; }
      if (n) { pendingYear = Math.min(AN.END, hy + n * AN.STEP); if (pendingYear >= AN.END) stopPlay(); }
    }
    if (pendingYear != null) { const y = pendingYear; pendingYear = null; setYear(y); }
  }
  function update(dt, real) {
    const now = performance.now();
    if (fly) stepFly(dt);
    const idle = !drag && !fly && !J.on && now - lastInteract > 5000;
    spinAmt = C.clamp(spinAmt + (prefs.spin && idle && !reduced ? dt * 0.5 : -dt * 3), 0, 1);
    if (prefs.view === 'globe') {
      if (!drag && !fly && (view.vlon || view.vlat)) {
        view.lon += view.vlon * dt; view.lat = C.clamp(view.lat + view.vlat * dt, -1.5, 1.5);
        const k = Math.exp(-dt * 3.2); view.vlon *= k; view.vlat *= k;
        if (Math.hypot(view.vlon, view.vlat) < 0.004) view.vlon = view.vlat = 0;      // slower than a pixel a second
        dirty = true;
      }
      if (spinAmt > 0) { view.lon -= 0.055 * spinAmt * dt; dirty = true; }
    } else if (!drag && !fly && (Math.abs(mapv.vu) > 1e-5 || Math.abs(mapv.vv) > 1e-5)) {
      mapv.u += mapv.vu * dt; mapv.v += mapv.vv * dt; clampMap();
      const k = Math.exp(-dt * 3.2); mapv.vu *= k; mapv.vv *= k;
      dirty = true;
    }
    if (prefs.clouds && cloudsReady && !calm() && prefs.layer === 'terrain' && prefs.view === 'globe') { cloudOff += dt * 0.0016; dirty = true; }
    const dark = wantNight();
    if (night !== dark) { night = reduced ? dark : dark ? Math.min(1, night + real / 1.8) : Math.max(0, night - real / 1.8); dirty = true; }
    if (night > 0 && !calm() && prefs.view === 'globe') { skyT += dt; dirty = true; }
    playOn(dt);
  }

  // ---- keeping pace. Where drawing is slow (no graphics card, a huge screen) the globe is drawn
  // coarser while it moves and sharp again once it rests, and the clouds and northern lights hold still.
  const LEVELS = [1, 0.7, 0.5, 0.36];
  let level = globe && globe.soft ? 2 : 0, shown = 0, pace = 16, paced = 0, goodFor = 0, tryAfter = 12, lastMove = -1e9;
  const calm = () => reduced || level > 0;
  // 2: moving under the hand or in flight; 1: only turning slowly by itself, which can do with fewer, sharper frames
  const motion = () => (fly || pinch || (drag && drag.moved) || performance.now() - nudged < 160 || night !== wantNight() || view.vlon || view.vlat ? 2 : playing || spinAmt > 0 ? 1 : 0);
  function keepPace(sec) {                       // how long the last frame took, while something moves
    if (sec > 0.7) { paced = 0; return; }
    pace += (sec * 1000 - pace) * 0.2;
    if (++paced < 7) return;
    if (pace > 46 && level < LEVELS.length - 1) { level++; paced = 0; pace = 30; if (goodFor > 0) tryAfter *= 2; goodFor = 0; }
    else if (pace < 21 && level > 0 && !globe.soft) { goodFor += sec; if (goodFor > tryAfter) { level--; paced = 0; goodFor = 1e-3; } }
  }

  function drawGlobe() {
    B = GR.basis(view.lat, view.lon);
    const lit = (night > 0 || histOn()) && lightsNow();
    const k = DPR * LEVELS[shown], gw = Math.max(1, Math.round(SW * k)), gh = Math.max(1, Math.round(SH * k));
    if (glCanvas.width !== gw || glCanvas.height !== gh) { glCanvas.width = gw; glCanvas.height = gh; }
    globe.draw({
      scale: radius() * k, rot: B.rot, sun: sunAt(night), cloudOff,
      lights: lit ? 1 : 0, night, time: calm() ? 0 : skyT, mag,       // held still, a flash of lightning would never go out
      // the cloud texture is soft, so thin the clouds out as we come in close
      clouds: prefs.clouds && cloudsReady && prefs.layer === 'terrain' ? (1 - 0.6 * C.smoothstep(1.3, 2.8, view.zoom)) * (histOn() ? 0.3 : 1) : 0,
      politics: histOn() ? 1 : 0, glow: J.on ? 0.42 * night : 0,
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
    const first = Math.floor(-x0 / p), last = Math.floor((SW - x0) / p), snapX = x => Math.round(x * DPR) / DPR;      // the copies meet on whole pixels, or a line shows between them
    const lay = img => { for (let t = first; t <= last; t++) { const a = snapX(x0 + t * p); ctx.drawImage(img, a, y0, snapX(x0 + (t + 1) * p) - a, hpx); } };
    lay(tex.canvas);
    if (histOn()) lay(mapPolitics());
    if (night > 0) {
      ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = night; ctx.fillStyle = '#18233f';
      ctx.fillRect(0, y0, SW, hpx);
      if (J.on && histOn()) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.42 * night; lay(mapPolitics()); ctx.globalAlpha = night; }
      if (lightsNow()) { ctx.globalCompositeOperation = 'lighter'; lay(mapLights()); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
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
    const boxes = [];
    if (histOn()) drawHistory(ctx, zoom, boxes);
    const kinds = histOn() ? HIST_KINDS : null;
    if (prefs.labels) drawLabels(ctx, zoom, null, boxes, kinds);
    else if (selected) drawLabels(ctx, zoom, [selected], boxes);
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

  function drawLabels(ctx, zoom, only, boxes, kinds) {
    boxes = boxes || [];
    const list = only || [...(selected ? [selected] : []), ...(kinds || ORDER).flatMap(kind => feats.filter(f => f.kind === kind && f !== selected))];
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

  // ---------------------------------------------------------------- history
  // Annals runs the peoples of this world for 3,000 years when first asked; a year on the timeline
  // becomes borders (a texture under the lighting), city dots, state names and the panel beside.
  const AN = window.Annals, TG = window.Tongues;
  const POL_W = 1024, POL_H = 512, PLAY_DT = 0.16;
  const HIST_KINDS = ['ocean', 'sea'];
  let annals = null, annalsGen = -1, hy = AN.END, snap = null, terr = null, centres = null, cityPos = null;
  let polRaw = null, polPre = null, polCanvas = null, polMap = null, waterMask = null, polMapDirty = true;
  let selCity = null, selState = null, selTongue = null, tongueMap = null, playing = false, playAcc = 0, pendingYear = null, capEvent = null;
  let chronItems = [], chronShown = 0, chronNow = [];
  const histOn = () => !!(prefs.history && annals && snap);
  const fmtPeople = n => n >= 1e6 ? C.fmt(n / 1e6, 1) + ' million' : C.fmt(Math.round(n / (n >= 1e4 ? 1000 : 10)) * (n >= 1e4 ? 1000 : 10));
  const fmtPeopleShort = n => n >= 1e6 ? C.fmt(n / 1e6, 1) + 'M' : n >= 1e4 ? Math.round(n / 1000) + 'k' : C.fmt(Math.round(n / 100) * 100);
  const KINDN = { empire: 'Empire', realm: 'Realm', city: 'City-state' };
  const stateName = (p, y) => { const k = AN.kindAt(p, y); return k === 'empire' ? 'the empire of ' + p.name : k === 'realm' ? 'the realm of ' + p.name : p.name; };
  const capFirst = t => t.charAt(0).toUpperCase() + t.slice(1);
  const stateTitle = (p, y) => { const k = AN.kindAt(p, y); return k === 'empire' ? 'Empire of ' + p.name : k === 'realm' ? 'Realm of ' + p.name : p.name; };
  const hsl = (h, s, l) => `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;
  const stateCss = p => hsl(p.hsl[0], p.hsl[1], p.hsl[2]);
  const alive = (ct, y) => ct.founded <= y && (ct.ended == null || ct.ended > y);
  let net = null;                    // the roads and sea lanes of all years, and this year's traffic on them

  function resetHistory() {
    if (J) J.stop(true);
    net = null; annals = null; annalsGen = -1; snap = null; terr = null; centres = null; cityPos = null;
    polMap = null; waterMask = null; polMapDirty = true;
    selCity = selState = selTongue = tongueMap = null; capEvent = null; hy = AN.END;
    if (Tr) { Tr.close(); Tr.forget(); }
    stopPlay();
    $('#h-chron').innerHTML = ''; chronItems = []; chronShown = 0; chronNow = [];
  }
  function syncHistUI() {
    const on = prefs.history;
    $('#t-hist').setAttribute('aria-pressed', String(on));
    stage.classList.toggle('hist', on);
    $('#timeline').classList.toggle('hidden', !on);
    $('#t-roads').hidden = $('#t-tongues').hidden = !on;
    $('#t-word').hidden = !(on && prefs.tongues);
    $('#h-sec').hidden = !on;
  }
  async function ensureAnnals() {
    if (annals && annalsGen === gen) return true;
    const my = gen, w = world;
    veil(true, 'Writing the chronicle…', 0.6);
    await new Promise(r => setTimeout(r, 40));
    if (my !== gen) return false;
    let A = null;
    try { A = AN.simulate(w, feats, lang, seed, { planet: planet.name }); }
    catch (err) { console.error(err); }
    if (my === gen) veil(false);
    if (!A || my !== gen) return false;
    annals = A; annalsGen = my; dirty = true;
    cityPos = A.cities.map(ct => [w.LAT[(ct.k / w.W) | 0] / DEG, ((ct.k % w.W) + 0.5) / w.W * 360 - 180]);
    const roots = A.cultures.filter(c => !c.parent);
    $('#h-intro').textContent = `${capFirst(numWord(roots.length))} ${roots.length === 1 ? 'people' : 'peoples'} rose on ${planet.name} over ${C.fmt(AN.END)} years. ` +
      `The first were the ${A.cultures[0].autonym}, whose tongue gave this world's places their names. Drag the year, or press play to watch it unfold.`;
    renderChronicle();
    return true;
  }
  const numWord = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);

  async function setHistory(on) {
    prefs.history = on; savePrefs();
    syncHistUI();
    if (!on) {
      if (prefs.tree) setTree(false);
      stopPlay(); J.stop();
      if (selCity || selState || selTongue) { hidePin(); clearHistSel(); }
      dirty = true;
      return;
    }
    if (!world || busy) return;
    if (!(await ensureAnnals()) || !prefs.history) return;
    if (prefs.roads) await ensureRoads();
    if (prefs.tongues) await ensureTongues();
    setYear(hy, true);
  }
  // the languages need the roads: words travelled on them
  async function ensureTongues() {
    if (!(await ensureAnnals()) || !(await ensureRoads())) return false;
    TG.tell(annals, net); window.TongueTree.paints(annals);
    return true;
  }
  async function ensureRoads() {
    if (net || !annals) return !!net;
    const my = gen, A = annals;
    veil(true, 'Laying roads…', 0.85);
    await new Promise(r => setTimeout(r, 30));
    if (my !== gen) return false;
    try { net = window.Roads.build(A); } catch (err) { console.error(err); }
    if (my === gen) veil(false);
    if (snap) renderWays();
    dirty = true;
    return !!net;
  }

  function showYear(y) {
    $('#h-yearout').innerHTML = `<span>year</span> ${y}`;
    $('#h-year').value = y;
    $('#h-year').setAttribute('aria-valuetext', 'Year ' + y);
  }
  function setYear(y, force) {
    y = C.clamp(Math.round(y / AN.STEP) * AN.STEP, 0, AN.END);
    if (!annals || (!force && y === hy && snap)) return;
    hy = y;
    snap = AN.at(annals, y);
    showYear(y); renderCaption();
    if (Tr.on) { Tr.year(y); return; }                        // the map catches up when it is shown again
    terr = AN.territory(annals, snap);
    centres = AN.centres(annals, terr);
    if (J.on) J.year();
    paintPolitics();
    renderHistory();
    if (selTongue) { if (TG.spoken(selTongue, y)) selectTongue(selTongue, false); else { selTongue = null; hidePin(); paintPolitics(); } }
    if (selCity) { if (alive(selCity, y)) selectCity(selCity, false, true); else { selCity = null; hidePin(); } }
    if (selState) { if (snap.states.some(s => s.p === selState)) selectState(selState, false, true); else { selState = null; hidePin(); paintPolitics(); } }
    dirty = true;
  }
  function paintPolitics() {
    if (!annals || !terr) return;
    if (!polRaw) {
      polRaw = new ImageData(POL_W, POL_H); polPre = new ImageData(POL_W, POL_H);
      polCanvas = document.createElement('canvas'); polCanvas.width = POL_W; polCanvas.height = POL_H;
    }
    const how = { spill: prefs.layer === 'terrain', premul: polPre.data };
    tongueMap = null;
    if (J.paint(polRaw.data, polPre.data, POL_W, POL_H, how.spill)) ;
    else if (prefs.tongues && annals.told) paintTongues(how);
    else AN.paint(annals, terr, POL_W, POL_H, polRaw.data, { ...how, hi: selState ? selState.id : null });
    if (globe) globe.setPolitics(polPre);
    polMapDirty = true;               // the flat map's copy is made when the map next draws
    dirty = true;
  }
  // The land by language: each patch speaks as its town does. With a word chosen, the colour is
  // that of the family the word comes from, so borrowed words show where they were borrowed.
  function paintTongues(how) {
    const A = annals, ids = snap.cities.map(c => TG.speechAt(c.ct, hy).id), own = Int32Array.from(terr.via, v => (v >= 0 ? ids[v] : -1));
    const colour = c => {
      const e = prefs.word ? TG.word(c, prefs.word, hy) : null, tint = !prefs.word ? c.hsl : e ? e.root.hsl : [217, 16, 33];
      if (c === selTongue) return AN.hslRgb(tint[0], Math.max(tint[1], prefs.word && !e ? 0 : 76), C.clamp(tint[2], 40, 58));       // the one picked is in full colour, and the others step back
      const rgb = AN.hslRgb(...tint);
      return selTongue ? rgb.map(v => Math.round(C.lerp(v, 104, 0.74))) : rgb;
    };
    if (!A.byTongue) A.byTongue = Object.assign(Object.create(A), { polities: A.cultures });
    tongueMap = { owner: own, pieces: AN.pieces(A, own), said: [] };
    AN.paint(A.byTongue, { owner: own }, POL_W, POL_H, polRaw.data, { ...how, colorOf: colour, hi: selTongue ? selTongue.id : null });
  }
  // the flat map has no shader, so cut the states back to the painted coastline here
  function mapPolitics() {
    if (polMap && !polMapDirty) return polMap;
    const img = textures.terrain.image, tw = img.width, th = img.height;
    if (!polMap) { polMap = document.createElement('canvas'); polMap.width = tw; polMap.height = th; }
    polCanvas.getContext('2d').putImageData(polRaw, 0, 0);
    const c = polMap.getContext('2d');
    c.globalCompositeOperation = 'copy'; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(polCanvas, 0, 0, tw, th);
    if (prefs.layer === 'terrain') {
      if (!waterMask) { waterMask = document.createElement('canvas'); waterMask.width = tw; waterMask.height = th; waterMask.getContext('2d').putImageData(img, 0, 0); }
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(waterMask, 0, 0);
    }
    c.globalCompositeOperation = 'source-over';
    polMapDirty = false;
    return polMap;
  }

  // ---- lights
  // The towns of the year shown, as a texture of lamps. Without History, that is the last year of all.
  let lampMaker = null, lightsKey = '', lightsCv = null, lightsMap = null;
  function lightsNow() {
    if (!annals) return false;
    const key = annalsGen + ':' + hy;
    if (key === lightsKey) return true;
    if (!lampMaker) lampMaker = GR.lamps(globe && globe.soft ? 1024 : 2048);
    const year = snap && snap.year === hy ? snap : AN.at(annals, hy);
    lightsCv = lampMaker(year.cities.map(c => {
      const cul = AN.cultureAt(c.ct, hy);
      return { lat: cityPos[c.ct.id][0], lon: cityPos[c.ct.id][1], pop: c.pop, id: c.ct.id, era: AN.knows(cul, 'print', hy) ? 2 : AN.knows(cul, 'iron', hy) ? 1 : 0 };
    }));
    if (globe) globe.setLights(lightsCv);
    lightsKey = key; lightsMap = null;
    return true;
  }
  // for the flat map: the shader's squaring, done by multiplying the picture with itself
  function mapLights() {
    if (lightsMap) return lightsMap;
    lightsMap = document.createElement('canvas'); lightsMap.width = lightsCv.width; lightsMap.height = lightsCv.height;
    const c = lightsMap.getContext('2d', { willReadFrequently: true });
    c.drawImage(lightsCv, 0, 0); c.globalCompositeOperation = 'multiply'; c.drawImage(lightsCv, 0, 0);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.8; c.drawImage(lightsMap, 0, 0);
    return lightsMap;
  }
  async function setNight(on) {
    prefs.night = on; savePrefs();
    $('#t-night').setAttribute('aria-pressed', String(on));
    dirty = true;
    if (on && world && !busy) await ensureAnnals();
    dirty = true;
  }

  function startPlay() {
    if (!histOn()) return;
    if (hy >= AN.END) { setYear(0); }
    playing = true; playAcc = 0;
    $('#h-play').setAttribute('aria-label', 'Pause');
    $('#h-play-icon').setAttribute('d', 'M3.6 2.4h3.2v11.2H3.6zM9.2 2.4h3.2v11.2H9.2z');
  }
  function stopPlay() {
    const was = playing;
    playing = false;
    if (was && Tr && Tr.on) Tr.settle();
    $('#h-play').setAttribute('aria-label', 'Play through history');
    $('#h-play-icon').setAttribute('d', 'M4 2.2v11.6l9.6-5.8z');
  }

  // ---- the panel
  // what the lines on the map mean, and how many of each there are by now
  function renderWays() {
    const el = $('#h-ways');
    el.hidden = !(net && prefs.roads);
    if (el.hidden) return;
    let road = 0, track = 0, lane = 0;
    for (const e of net.edges) if (e.since <= hy) { if (e.sea) lane++; else if (e.paved != null && e.paved <= hy) road++; else track++; }
    el.innerHTML = [[road, 'paved road', '#fbe7b2', 2.2, ''], [track, 'track', 'rgba(246, 232, 200, .8)', 1.4, '1.5 3'], [lane, 'sea lane', 'rgba(191, 226, 250, .9)', 1.4, '6 4']]
      .map(([n, t, c, w, d]) => `<li><svg viewBox="0 0 26 8" aria-hidden="true"><path d="M1 4h24" fill="none" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d}"/></svg><span><b>${C.fmt(n)}</b> ${t}${n === 1 ? '' : 's'}</span></li>`).join('');
  }
  function renderHistory() {
    const y = hy, big = snap.cities.reduce((a, c) => (!a || c.pop > a.pop ? c : a), null);
    renderWays();
    $('#h-setout').hidden = snap.cities.length < 2;
    if (big) { const b = $('#h-setout button'); b.textContent = 'Set out from ' + big.name; b.dataset.city = big.ct.id; }
    const pop = snap.cities.reduce((a, c) => a + c.pop, 0);
    $('#h-stats').innerHTML = [[C.fmt(snap.cities.length), snap.cities.length === 1 ? 'city' : 'cities'], [C.fmt(snap.states.length), snap.states.length === 1 ? 'state' : 'states'], [fmtPeopleShort(pop), 'people']]
      .map(([b, t]) => `<div class="stat"><b>${b}</b><span>${t}</span></div>`).join('');
    // peoples who have appeared by now, with the tongues their speech has split into
    const roots = annals.cultures.filter(c => !c.parent && c.born <= y);
    const rootOf = c => (c.parent ? rootOf(c.parent) : c);
    $('#h-peoples').innerHTML = roots.map(c => {
      const first = annals.cities.find(ct => ct.culture === c || AN.cultureAt(ct, ct.founded) === c);
      const kids = annals.cultures.filter(d => d.parent && d.born <= y && rootOf(d) === c).map(d => d.autonym);
      const uniq = [...new Set(kids)];
      const sub = `from year ${c.born}, first town ${first ? C.esc(AN.nameAt(first, y)[1]) : '—'}${c.id === 0 ? ' · named the places on this map' : ''}` +
        (uniq.length ? `<br>Their speech has become ${C.esc(andList(uniq.slice(0, 6)))}${uniq.length > 6 ? ' and more' : ''}.` : '');
      return `<li><span class="sw" style="background:${hsl(c.hue, 48, 54)}"></span><b>${C.esc(c.autonym)}</b><span class="sub">${sub}</span></li>`;
    }).join('');
    if (prefs.tongues && annals.told && !J.on) { listTongues(y); syncChronicle(false); return; }
    // the largest states this year
    $('#h-states-h').textContent = 'Largest states in year ' + y;
    const ol = $('#h-states');
    ol.innerHTML = '';
    for (const st of snap.states.slice(0, 8)) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(st.p === selState));
      b.innerHTML = `<span class="sw" style="background:${stateCss(st.p)}"></span><span class="nm">${C.esc(stateTitle(st.p, y))}</span>` +
        `<span class="meta">${st.n} ${st.n === 1 ? 'city' : 'cities'} · ${fmtPeopleShort(st.pop)}</span>`;
      b.addEventListener('click', () => selectState(st.p, true));
      li.appendChild(b); ol.appendChild(li);
    }
    syncChronicle(false);
  }
  function listTongues(y) {
    const all = annals.cultures.filter(c => TG.spoken(c, y)).map(c => [c, c.voices[(y / AN.STEP) | 0]]).sort((a, b) => b[1] - a[1]), ol = $('#h-states'), t = prefs.word;
    $('#h-states-h').textContent = t ? `“${capFirst(t)}” in the largest languages` : 'Largest languages in year ' + y;
    ol.innerHTML = all.slice(0, 10).map(([c, n]) => { const e = t ? TG.word(c, t, y) : null; return `<li><button type="button" data-t="${c.id}" aria-pressed="${c === selTongue}"><span class="sw" style="background:${t ? (e ? e.root.css : '#465060') : c.css}"></span><span class="nm">${t ? (e ? C.esc(e.form) : 'no word yet') + ` <span class="muted">${C.esc(c.autonym)}</span>` : C.esc(c.autonym)}</span><span class="meta">${fmtPeopleShort(n)}</span></button></li>`; }).join('');
  }
  $('#h-states').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) selectTongue(annals.cultures[b.dataset.t], true); });

  // the latest notable thing, if it is recent; beside the family tree, what happened to the languages
  function renderCaption() {
    capEvent = null;
    const tells = e => (Tr.on ? e.type === 'drift' || e.type === 'hush' || e.type === 'rise' || (e.type === 'tech' && TG.SKILL[e.tech] === prefs.word) : e.imp >= 2);
    for (let i = annals.events.length - 1; i >= 0; i--) {
      const e = annals.events[i];
      if (e.year > hy) continue;
      if (e.year < hy - 120) break;
      if (tells(e)) { capEvent = e; break; }
    }
    $('#h-cap').innerHTML = capEvent ? `<b>${capEvent.year}</b> · ${C.esc(capEvent.text)}` : '';
    $('#h-cap').title = capEvent ? capEvent.text : '';
  }
  const andList = xs => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];

  function renderChronicle() {
    const ol = $('#h-chron'), all = $('#h-all').checked;
    ol.innerHTML = '';
    chronItems = []; chronShown = 0; chronNow = [];
    const frag = document.createDocumentFragment();
    for (const e of annals.events) {
      if (!all && e.imp < 2) continue;
      const li = document.createElement('li');
      li.className = e.imp >= 3 ? 'imp3' : e.imp < 2 ? 'minor' : '';
      li.hidden = true;
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<b>${e.year}</b><span>${C.esc(e.text)}</span>`;
      b.addEventListener('click', () => goEvent(e));
      li.appendChild(b); frag.appendChild(li);
      chronItems.push([e.year, li]);
    }
    ol.appendChild(frag);
    if (snap) syncChronicle(true);
  }
  function syncChronicle(jump) {
    const ol = $('#h-chron');
    const stick = jump || ol.scrollHeight - ol.scrollTop - ol.clientHeight < 60;
    let lo = 0, hi = chronItems.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (chronItems[m][0] <= hy) lo = m + 1; else hi = m; }
    for (let i = chronShown; i < lo; i++) chronItems[i][1].hidden = false;
    for (let i = lo; i < chronShown; i++) chronItems[i][1].hidden = true;
    chronShown = lo;
    for (const li of chronNow) li.classList.remove('now');
    chronNow = [];
    for (let i = lo - 1; i >= 0 && chronItems[i][0] === hy; i--) { chronItems[i][1].classList.add('now'); chronNow.push(chronItems[i][1]); }
    $('#h-chron-empty').hidden = lo > 0;
    if (stick) ol.scrollTop = ol.scrollHeight;
  }
  function goEvent(e) {
    if (e.k < 0) return;
    const lat = world.LAT[(e.k / world.W) | 0] / DEG, lon = ((e.k % world.W) + 0.5) / world.W * 360 - 180;
    if (e.city && alive(e.city, hy)) selectCity(e.city, false);
    flyTo(lat, lon, Math.max(prefs.view === 'globe' ? view.zoom : mapv.zoom / 1.1, 1.8));
    const r = stage.getBoundingClientRect();
    if (r.bottom < 80 || r.top > innerHeight - 80) stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  // ---- cards
  function clearHistSel() {
    const had = selState || selTongue;
    selCity = null; selState = null; selTongue = null;
    if (had) { paintPolitics(); if (snap) renderHistory(); }
  }
  function selectCity(ct, flyThere, quiet) {
    const y = hy, had = selState || selTongue;
    selCity = ct; selState = null; selTongue = null; selected = null; pinPoint = null;
    if (had) { paintPolitics(); renderHistory(); }
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
    const p = AN.ownerAt(annals, ct, y), cap = AN.capitalAt(annals, p, y) === ct;
    const [, nm, gl] = AN.nameAt(ct, y), told = ct.speech.filter(x => x[0] <= y), says = told[told.length - 1], before = told[told.length - 2];
    const step = (y / AN.STEP) | 0, pop = ct.pops[step] || ct.pops[Math.max(0, step - 1)];
    const from = ct.from >= 0 ? annals.cities[ct.from] : null;
    const rows = [
      ['People', fmtPeople(pop)],
      ['Held by', stateTitle(p, y) + (cap ? ', as its capital' : '')],
      ['Speech', says[1].autonym + (before && says[1].parent !== before[1] ? `, since ${says[0]}; before that ${before[1].autonym}` : '')],
      ['Founded', `year ${ct.founded}, ` + (from ? 'from ' + AN.nameAt(from, ct.founded)[1] : 'the first town of the ' + AN.cultureAt(ct, ct.founded).autonym)],
    ];
    const old = ct.names.filter(n => n[0] <= y && n[1] !== nm).map(n => n[1]);
    if (old.length) rows.push(['Once called', andList([...new Set(old)])]);
    const WORK = { walls: 'walls', temple: 'temple', palace: 'palace', library: 'library', lighthouse: 'lighthouse', bridge: 'bridge', road: 'road', aqueduct: 'aqueduct', observatory: 'observatory', tomb: 'tomb', canal: 'canal' };
    const works = ct.works.filter(w => w.year <= y).map(w => `${WORK[w.kind]} (${w.year})`);
    if (works.length) rows.push(['Built', andList(works)]);
    let last = null;
    for (const e of annals.events) { if (e.year > y) break; if (e.imp >= 1 && (e.city === ct || e.from === ct) && e.type !== 'rise') last = e; }
    if (last) rows.push(['Lately', last.year + ': ' + last.text]);
    showPin(nm, (gl ? '“' + gl + '”' : 'meaning lost') + ' · a city in year ' + y, rows, alive(ct, y) ? () => J.start(ct) : null, '', says[1]);
    if (flyThere) flyTo(cityPos[ct.id][0], cityPos[ct.id][1], Math.max(prefs.view === 'globe' ? view.zoom : mapv.zoom / 1.1, 2));
    dirty = true;
  }
  function selectState(p, flyThere, quiet) {
    const y = hy, st = snap.states.find(s => s.p === p);
    if (!st) return;
    const changed = selState !== p;
    selState = p; selCity = null; selTongue = null; selected = null; pinPoint = null;
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
    if (changed) { paintPolitics(); renderHistory(); }
    const cul = AN.cultureAt(p, y), r = AN.rulerAt(p, y), lit = r && r.culture.wroteAt != null && r.culture.wroteAt <= y;
    const parent = p.parent >= 0 ? annals.polities[p.parent] : null;
    const rows = [
      ['Capital', AN.nameAt(st.capital, y)[1]],
      ['Cities', String(st.n)],
      ['People', fmtPeople(st.pop)],
      ['Speech', speechOf(p, y, cul)],
      lit ? ['Ruler', `${r.name}${r.epithet ? ' ' + r.epithet : ''}, since ${r.since}`] : null,
      ['Since', `year ${p.born}` + (parent ? `, out of ${stateName(parent, p.born)}` : '')],
    ];
    showPin(stateTitle(p, y), KINDN[st.kind] + ' in year ' + y, rows);
    if (flyThere) {
      const c = centres.get(p.id);
      const z = c ? C.clamp(2.2 - Math.log10(c.cells) * 0.45, 1, 2.4) : 1.6;
      if (c) flyTo(c.lat, c.lon, z);
    }
    dirty = true;
  }

  // what the people of a state speak: the court's language, and any other that a tenth of them have
  function speechOf(p, y, court) {
    const n = new Map(); let sum = 0;
    for (const c of snap.cities) if (c.p === p) { const t = TG.speechAt(c.ct, y); n.set(t, (n.get(t) || 0) + c.pop); sum += c.pop; }
    const rest = [...n].filter(([t, v]) => t !== court && v > sum * 0.1).sort((a, b) => b[1] - a[1]).map(x => x[0].autonym), own = (n.get(court) || 0) / sum;
    return own < 0.05 ? andList(rest) + (rest.length ? `; ${court.autonym} at court` : court.autonym) : court.autonym + (rest.length ? ` and ${andList(rest.slice(0, 2))}` : '');
  }
  function selectTongue(c, flyThere) {
    const y = hy, changed = selTongue !== c;
    selTongue = c; selCity = null; selState = null; selected = null; pinPoint = null;
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
    if (changed) { paintPolitics(); renderHistory(); }
    const e = prefs.word ? TG.word(c, prefs.word, y) : null, towns = snap.cities.filter(x => TG.speechAt(x.ct, y) === c).sort((a, b) => b.pop - a.pop);
    showPin(c.autonym, 'a language in year ' + y, [
      prefs.word ? [capFirst(prefs.word), e ? e.form + (e.how === 'taken' ? `, from ${e.from.autonym} ${e.heard}` : '') : 'no word yet'] : null,
      ['Speakers', fmtPeople(c.voices[(y / AN.STEP) | 0])],
      ['Towns', C.fmt(towns.length) + (towns.length ? ', the largest is ' + towns[0].name : '')],
      c.parent ? ['Daughter of', `${c.parent.autonym}, since about ${c.born}`] : ['Spoken', 'since year ' + c.born + ', one of the first'],
    ], () => { setTree(true, c); }, 'See its family tree', c);
    const land = tongueMap && tongueMap.pieces.find(q => q.id === c.id);
    if (flyThere && land) {                                   // near enough for its land to fill a third of the view
      const wide = 2 * Math.sqrt(land.area * (C.TAU / world.W) * (Math.PI / world.H) / Math.PI), scale = prefs.view === 'globe' ? radius() / view.zoom : mapPx() / C.TAU / mapv.zoom;
      flyTo(land.lat, land.lon, C.clamp(0.36 * Math.min(SW, SH) / (wide * scale), 1, 3));
    }
    dirty = true;
  }

  // ---- the languages, on the map and as a tree in its place
  async function setTongues(on) {
    prefs.tongues = on; savePrefs();
    $('#t-tongues').setAttribute('aria-pressed', String(on));
    $('#t-word').hidden = !(on && prefs.history);
    if (selTongue || selState) { hidePin(); clearHistSel(); }
    if (on && histOn() && !(await ensureTongues())) return;
    if (snap && !Tr.on) { paintPolitics(); renderHistory(); }
  }
  function setWord(t) {
    prefs.word = Tr.thing = t; savePrefs();
    $('#t-word').value = t;
    if (snap && !Tr.on && prefs.tongues) { paintPolitics(); renderHistory(); if (selTongue) selectTongue(selTongue, false); }
  }
  async function setTree(on, pick) {
    prefs.tree = on; savePrefs(); syncViews();
    if (!on) { Tr.close(); if (annals && snap) setYear(hy, true); dirty = true; return; }
    if (J.on) J.stop();
    clearHistSel(); selected = null; pinPoint = null; hidePin();
    if (!prefs.history) { prefs.history = true; savePrefs(); syncHistUI(); }
    if (!world || busy) return;                               // build() comes back to it
    const told = await ensureTongues();
    if (!prefs.tree) { if (annals && prefs.history && !snap) setYear(hy, true); return; }        // left again before it was drawn
    if (!told) return;
    if (!snap || snap.year !== hy) snap = AN.at(annals, hy);
    showYear(hy); Tr.open(); renderCaption();
    if (pick) Tr.choose(pick);
    if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start' });
  }
  function syncViews() {
    const v = prefs.tree ? 'tree' : prefs.view;
    for (const k of ['globe', 'map', 'tree']) $('#v-' + k).setAttribute('aria-pressed', String(v === k));
    document.body.classList.toggle('treeing', prefs.tree);
    $('#tree').hidden = $('#t-sec').hidden = !prefs.tree;
  }

  // ---- on the map
  // the population of the n-th largest city this year, below which towns show as specks
  function popRank(n) {
    if (!snap._sorted) snap._sorted = snap.cities.map(c => c.pop).sort((a, b) => b - a);
    const a = snap._sorted;
    return n >= a.length ? 0 : a[n];
  }
  function cityNear(x, y, rad) {
    if (!snap) return null;
    let best = null, bd = rad * rad;
    for (const c of snap.cities) {
      const [la, lo] = cityPos[c.ct.id], p = project(la, lo);
      if (prefs.view === 'globe' && p.z < 0.06) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  // what a pointer is on: a town, or on the map of languages the name of one. There towns must be hit
  // more closely, or their crowd would leave no land to click on.
  function under(x, y, mouse) {
    if (!histOn()) return {};
    const said = tongueMap && tongueMap.said.find(({ box: b }) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
    return said ? { tongue: said.c } : { city: cityNear(x, y, (mouse ? 8 : 14) * (tongueMap ? 0.6 : 1)) };
  }
  // Roads, tracks and sea lanes of the year. From afar only the busy ones show; come closer for the rest.
  const WAYS = [                                       // busiest last, so they lie on top
    { line: 'rgba(191, 226, 250, 0.5)', night: 'rgba(150, 196, 236, 0.34)', w: 1, dash: [5, 5] },           // sea lane
    { line: 'rgba(191, 226, 250, 0.75)', night: 'rgba(170, 208, 240, 0.5)', w: 1.4, dash: [7, 5] },         // busy sea lane
    { line: 'rgba(246, 232, 200, 0.62)', night: 'rgba(255, 186, 110, 0.2)', w: 1, dash: [1.5, 3] },         // track
    { line: 'rgba(250, 232, 184, 0.9)', night: 'rgba(255, 180, 96, 0.4)', w: 1.1, back: 'rgba(30, 18, 8, 0.5)' },    // road
    { line: '#fbe7b2', night: 'rgba(255, 188, 104, 0.62)', w: 1.9, back: 'rgba(30, 18, 8, 0.6)' },          // high road
  ];
  function drawRoads(ctx, zoom) {
    const T = window.Roads.traffic(net, hy), globeView = prefs.view === 'globe', r = globeView ? radius() : 0, px = mapPx(), sun = sunAt(night);
    const hurry = globeView && shown > 0 ? 2 : 1;        // fewer of them while a slow machine is turning the globe
    const cut = C.clamp(0.2 * hurry / (zoom * zoom) - 0.028, 0, 1), lanes = C.clamp(0.36 * hurry / Math.pow(zoom, 1.7) - 0.03, 0, 1), sets = WAYS.map(() => [[], []]);
    for (const c of net.chains) {
      if (c.since > hy || c.until <= hy) continue;
      const f = T.by[c.id];
      if (f < (c.sea ? lanes : cut)) continue;
      const [mx, my, mz] = c.mid;
      let n = night > 0.5 ? 1 : 0;
      if (globeView) {
        const x = mx * B.right[0] + my * B.right[1] + mz * B.right[2], y = mx * B.up[0] + my * B.up[1] + mz * B.up[2], z = mx * B.c[0] + my * B.c[1] + mz * B.c[2];
        if (z < (c.sea ? -0.3 : 0.02)) continue;
        if (Math.abs(x) * r - c.rad * r > SW / 2 || Math.abs(y) * r - c.rad * r > SH / 2) continue;
        n = x * sun[0] + y * sun[1] + z * sun[2] < 0 ? 1 : 0;
      } else {
        const m = (c.n >> 1) * 2, w = c.rad * px / C.TAU, v = (c.uv[m + 1] - mapv.v) * px / 2;
        if (Math.abs(v) - w > SH / 2 || Math.abs(wrap1(c.uv[m] - mapv.u) * px) - w / Math.max(0.1, Math.sqrt(1 - my * my)) > SW / 2) continue;
      }
      sets[c.sea ? (f > 0.3 ? 1 : 0) : c.paved == null || c.paved > hy ? 2 : f > 0.24 ? 4 : 3][n].push(c);
    }
    ctx.save();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    const wide = C.clamp(0.8 + 0.22 * zoom, 0.9, 1.7);
    WAYS.forEach((way, i) => {
      for (const n of [0, 1]) {
        const list = sets[i][n];
        if (!list.length) continue;
        ctx.beginPath();
        for (const c of list) (globeView ? trailGlobe : trailMap)(ctx, c, r, px);
        ctx.setLineDash(way.dash || []);
        if (way.back && !n) { ctx.strokeStyle = way.back; ctx.lineWidth = way.w * wide + 1.6; ctx.stroke(); }
        ctx.strokeStyle = n ? way.night : way.line; ctx.lineWidth = way.w * wide;
        ctx.stroke();
      }
    });
    ctx.restore();
  }
  // a smooth line through a chain's points, on either view; it breaks off at the edge of the world
  function trailGlobe(ctx, c, r) {
    const P = c.xyz, a = B.right, b = B.up, d = B.c;
    let on = false, lx = 0, ly = 0;
    for (let i = 0; i < P.length; i += 3) {
      const x0 = P[i], y0 = P[i + 1], z0 = P[i + 2];
      if (x0 * d[0] + y0 * d[1] + z0 * d[2] < 0.02) { if (on) ctx.lineTo(lx, ly); on = false; continue; }
      const x = SW / 2 + (x0 * a[0] + y0 * a[1] + z0 * a[2]) * r, y = SH / 2 - (x0 * b[0] + y0 * b[1] + z0 * b[2]) * r;
      if (!on) ctx.moveTo(x, y); else ctx.quadraticCurveTo(lx, ly, (lx + x) / 2, (ly + y) / 2);
      on = true; lx = x; ly = y;
    }
    if (on) ctx.lineTo(lx, ly);
  }
  function trailMap(ctx, c, r, px) {
    const P = c.uv;
    let on = false, lx = 0, ly = 0;
    for (let i = 0; i < P.length; i += 2) {
      const x = SW / 2 + wrap1(P[i] - mapv.u) * px, y = SH / 2 + (P[i + 1] - mapv.v) * px / 2;
      if (on && Math.abs(x - lx) > px / 2) { ctx.lineTo(lx, ly); on = false; }
      if (!on) ctx.moveTo(x, y); else ctx.quadraticCurveTo(lx, ly, (lx + x) / 2, (ly + y) / 2);
      on = true; lx = x; ly = y;
    }
    if (on) ctx.lineTo(lx, ly);
  }

  function drawHistory(ctx, zoom, boxes) {
    const globeView = prefs.view === 'globe';
    const pxRad = globeView ? radius() : mapPx() / C.TAU;     // screen pixels per radian at the centre
    const cellSr = (C.TAU / world.W) * (Math.PI / world.H);
    const spoken = tongueMap && !J.on ? [] : null;             // the names of languages, or their words: placed first, written last
    if (prefs.roads && net) { ctx.globalAlpha = J.on || spoken ? 0.45 : 1; drawRoads(ctx, zoom); ctx.globalAlpha = 1; }
    ctx.save();
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    // the languages by name, or each one's word for the thing chosen, on every piece of land big enough
    if (spoken) {
      for (const q of tongueMap.pieces) {
        const c = annals.cultures[q.id], e = prefs.word ? TG.word(c, prefs.word, hy) : null, diam = 2 * Math.sqrt(q.area * cellSr / Math.PI) * pxRad;
        if (diam < 26 || (prefs.word && !e)) continue;
        const p = project(q.lat, q.lon);
        let alpha = 0.96;
        if (globeView) { if (p.z < 0.15) continue; alpha *= C.smoothstep(0.15, 0.4, p.z); }
        if (!prefs.word && !prefs.labels && c !== selTongue) continue;
        const text = prefs.word ? e.form : c.autonym, size = C.clamp(diam / (prefs.word ? 5 : 6), 12, prefs.word ? 25 : 22);
        ctx.font = `${prefs.word ? 700 : 650} ${size}px Recursive, ui-sans-serif, system-ui, sans-serif`;
        const tw = ctx.measureText(text).width;
        if (tw > diam * 2.1 && c !== selTongue) continue;
        const b = [p.x - tw / 2 - 4, p.y - size * 0.62, p.x + tw / 2 + 4, p.y + size * 0.62];
        if (b[2] < 0 || b[0] > SW || b[3] < 0 || b[1] > SH) continue;
        if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        if (spoken.some(o => o.text === text && Math.hypot(o.x - p.x, o.y - p.y) < 120)) continue;        // said close by already
        boxes.push(b);
        const [h, s0] = prefs.word ? e.root.hsl : c.hsl;
        spoken.push({ c, box: b, text, x: p.x, y: p.y, font: ctx.font, alpha: alpha * (selTongue && selTongue !== c ? 0.8 : 1), ink: selTongue && selTongue !== c ? '#a9b1bd' : hsl(h, Math.min(85, s0 + 15), 88) });
      }
    } else if (prefs.labels && !J.on) {                 // state names, across the land they hold (on a journey the land is coloured by days instead)
      for (const st of snap.states) {
        if (st.n < 2) continue;
        const c = centres.get(st.p.id);
        if (!c) continue;
        const diam = 2 * Math.sqrt(c.area * cellSr / Math.PI) * pxRad;
        if (diam < 50) continue;
        const p = project(c.lat, c.lon);
        let alpha = 0.92;
        if (globeView) { if (p.z < 0.15) continue; alpha *= C.smoothstep(0.15, 0.4, p.z); }
        const text = st.p.name.toUpperCase();
        let size = C.clamp(diam / 7, 10.5, 20);
        ctx.font = `650 ${size}px Recursive, ui-sans-serif, system-ui, sans-serif`;
        if ('letterSpacing' in ctx) ctx.letterSpacing = (size * 0.14).toFixed(1) + 'px';
        let tw = ctx.measureText(text).width;
        if (tw > diam * 1.25) {
          size = Math.max(10, size * diam * 1.25 / tw);
          ctx.font = `650 ${size}px Recursive, ui-sans-serif, system-ui, sans-serif`;
          if ('letterSpacing' in ctx) ctx.letterSpacing = (size * 0.14).toFixed(1) + 'px';
          tw = ctx.measureText(text).width;
          if (tw > diam * 1.6) continue;
        }
        const b = [p.x - tw / 2 - 3, p.y - size * 0.6, p.x + tw / 2 + 3, p.y + size * 0.6];
        if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        boxes.push(b);
        const [h, s0, l0] = st.p.hsl;
        ctx.globalAlpha = alpha * (selState && selState !== st.p ? 0.5 : 1);
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(7, 9, 15, 0.7)'; ctx.lineWidth = 3.4;
        ctx.strokeText(text, p.x, p.y);
        ctx.fillStyle = hsl(h, Math.min(80, s0 + 12), Math.max(80, l0 + 30));
        ctx.fillText(text, p.x, p.y);
      }
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    // cities: every one as a dot, the biggest and the capitals by name. In the dark their own
    // lamps mark the place, so there the dots shrink to a warm point.
    const vis = [], sun = sunAt(night), R = radius();
    const darkAt = p => (globeView ? C.smoothstep(0.1, -0.12, ((p.x - SW / 2) * sun[0] - (p.y - SH / 2) * sun[1]) / R + p.z * sun[2]) : night);
    const tint = n => (n > 0.66 ? '#ffd796' : n > 0.33 ? '#fbe4c0' : '#f6f1e8');
    for (const c of snap.cities) {
      const [la, lo] = cityPos[c.ct.id], p = project(la, lo);
      if (globeView ? p.z < 0.06 : (p.x < -30 || p.x > SW + 30 || p.y < -30 || p.y > SH + 30)) continue;
      vis.push({ c, p, a: globeView ? C.smoothstep(0.06, 0.25, p.z) : 1, n: darkAt(p) });
    }
    const zs = C.clamp(0.7 + 0.28 * zoom, 0.9, 1.7);
    // only the larger towns count at a distance; the rest are specks until you come closer
    const nState = new Map(snap.states.map(s => [s.p, s.n]));
    const rankCut = snap.cities.length <= 1 ? 1 : popRank(Math.round(60 * zoom * zoom));
    for (const v of vis) {
      const { c, p } = v;
      const big = c.capital && nState.get(c.p) >= 2;
      v.big = big;
      if (!big && c.pop < rankCut && c.ct !== selCity) {
        v.r = 0.9; v.speck = true;
        if (v.n > 0.9) continue;
        ctx.globalAlpha = v.a * 0.55 * (1 - v.n); ctx.fillStyle = '#f6f1e8';
        ctx.fillRect(p.x - 0.9, p.y - 0.9, 1.8, 1.8);
        continue;
      }
      const r = C.clamp(0.8 + 0.7 * Math.log10(c.pop / 400), 0.9, 3.2) * zs, ink = tint(v.n);
      v.r = r;
      if (big) {
        ctx.globalAlpha = v.a * (1 - v.n); ctx.fillStyle = 'rgba(7, 9, 15, 0.8)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.2, 0, C.TAU); ctx.fill();
        ctx.globalAlpha = v.a * (1 - 0.45 * v.n); ctx.strokeStyle = ink; ctx.lineWidth = 1.3 - 0.2 * v.n;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 2.2, 0, C.TAU); ctx.stroke();
      } else if (v.n < 1) {
        ctx.globalAlpha = v.a * (1 - v.n); ctx.fillStyle = 'rgba(7, 9, 15, 0.75)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.2, 0, C.TAU); ctx.fill();
      }
      ctx.globalAlpha = v.a; ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * (1 - 0.6 * v.n), 0, C.TAU); ctx.fill();
    }
    if (selCity) {
      const v = vis.find(v => v.c.ct === selCity);
      if (v) {
        ctx.globalAlpha = 1; ctx.strokeStyle = '#9fd0f0'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(v.p.x, v.p.y, v.r + 5, 0, C.TAU); ctx.stroke();
      }
    }
    if (prefs.labels || selCity) {
      const order = vis.slice().sort((a, b) => (b.c.ct === selCity) - (a.c.ct === selCity) || b.big - a.big || b.c.pop - a.c.pop);
      const max = Math.round((8 + 9 * zoom * zoom) * (!spoken ? 1 : prefs.word ? 0 : 0.35));
      let n = 0;
      ctx.textAlign = 'left';
      for (const v of order) {
        const isSel = v.c.ct === selCity;
        if (!isSel && (!prefs.labels || n >= max || v.speck)) continue;
        if (v.c.ct === J.from || v.c.ct === J.to) continue;                 // the journey labels these itself
        const size = v.big ? 12.5 : 11.5;
        ctx.font = `${v.big ? 700 : 560} ${size}px Recursive, ui-sans-serif, system-ui, sans-serif`;
        const tw = ctx.measureText(v.c.name).width;
        const lx = v.p.x + v.r + (v.big ? 6 : 4), ly = v.p.y;
        const b = [lx - 2, ly - size * 0.62, lx + tw + 2, ly + size * 0.62];
        if (!isSel && boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        boxes.push(b, [v.p.x - v.r - 2, v.p.y - v.r - 2, v.p.x + v.r + 2, v.p.y + v.r + 2]);
        n++;
        ctx.globalAlpha = v.a;
        ctx.strokeStyle = 'rgba(7, 9, 15, 0.75)'; ctx.lineWidth = 3.2;
        ctx.strokeText(v.c.name, lx, ly);
        ctx.fillStyle = isSel ? '#9fd0f0' : v.big ? '#fbf7ef' : '#e9e3d8';
        ctx.fillText(v.c.name, lx, ly);
      }
    }
    if (spoken) {
      tongueMap.said = spoken;
      ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(7, 9, 15, 0.82)'; ctx.lineWidth = 4.5;
      for (const o of spoken) { ctx.font = o.font; ctx.globalAlpha = o.alpha; ctx.strokeText(o.text, o.x, o.y); ctx.fillStyle = o.ink; ctx.fillText(o.text, o.x, o.y); }
    }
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
    if (prefs.tree) setTree(false);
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
    syncViews();
    mapFit.resize();
    dirty = true;
  }
  $('#v-globe').addEventListener('click', () => setView('globe'));
  $('#v-map').addEventListener('click', () => setView('map'));
  $('#v-tree').addEventListener('click', () => { if (!prefs.tree) setTree(true); });
  // the row of buttons grows and wraps: a card that would run into it goes below it
  const row = $('.toggles'), room = new ResizeObserver(() => {
    if (!row.offsetWidth) return;
    stage.style.setProperty('--under', row.offsetTop + row.offsetHeight + 'px');
    stage.classList.toggle('tight', row.offsetLeft < 352);
  });
  room.observe(row); room.observe(stage);
  $('#t-tongues').setAttribute('aria-pressed', String(!!prefs.tongues));
  $('#t-tongues').addEventListener('click', () => setTongues(!prefs.tongues));
  $('#t-word').innerHTML = [['', [['', 'their names']]], ['Old words', TG.OLD.map(t => [t, t])], ['Learned', Object.values(TG.SKILL).map(t => [t, t])], ['Traded', TG.GOODS.map(t => [t, t])]]
    .map(([g, list]) => { const o = list.map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); return g ? `<optgroup label="${g}">${o}</optgroup>` : o; }).join('');
  $('#t-word').value = prefs.word;
  $('#t-word').addEventListener('change', e => setWord(e.target.value));
  $('#h-tree').addEventListener('click', () => setTree(true));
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
  $('#t-night').setAttribute('aria-pressed', String(!!prefs.night));
  $('#t-night').addEventListener('click', () => setNight(!prefs.night));
  $('#t-roads').setAttribute('aria-pressed', String(!!prefs.roads));
  $('#t-roads').addEventListener('click', async () => {
    prefs.roads = !prefs.roads; savePrefs();
    $('#t-roads').setAttribute('aria-pressed', String(prefs.roads));
    if (prefs.roads && histOn()) await ensureRoads();
    if (snap) renderWays();
    dirty = true;
  });
  $('#t-hist').addEventListener('click', () => setHistory(!prefs.history));
  $('#h-play').addEventListener('click', () => (playing ? stopPlay() : startPlay()));
  $('#h-year').addEventListener('input', e => { stopPlay(); pendingYear = Number(e.target.value); showYear(pendingYear); });
  $('#h-all').addEventListener('change', () => { if (annals) renderChronicle(); });
  $('#h-cap').addEventListener('click', () => { if (!capEvent) return; if (Tr.on) Tr.choose(capEvent.to || capEvent.tongue || capEvent.culture); else goEvent(capEvent); });
  $('#new').addEventListener('click', () => { if (!busy) build(C.seedWord()); });
  $('#seedform').addEventListener('submit', e => { e.preventDefault(); if (!busy) build($('#seed').value); });
  $('#pin-x').addEventListener('click', () => {
    clearHistSel();
    selected = null; pinPoint = null; hidePin(); dirty = true;
    for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
  });
  $('#pin-go').addEventListener('click', () => { if (pinGo) pinGo(); });
  // the loudspeakers beside a name; the world got its own from its first people
  for (const [id, name] of [['#pin-say', () => pinName], ['#p-say', () => [planet.name, window.Voice.of(world.seed, annals && annals.cultures[0])]]]) {
    const b = $(id); b.innerHTML = window.Voice.ICON;
    b.addEventListener('click', () => { if (b.classList.contains('saying')) return window.Voice.stop(); const n = world && name(); if (n) window.Voice.say([n], { on() { b.classList.add('saying'); }, done() { b.classList.remove('saying'); } }); });
  }
  $('#h-setout button').addEventListener('click', e => {
    J.start(annals.cities[Number(e.currentTarget.dataset.city)]);
    const r = stage.getBoundingClientRect();
    if (r.bottom < 80 || r.top > innerHeight - 80) stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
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
    if (prefs.tree) { if (e.key === 'Escape') { if (!Tr.on || !Tr.back()) setTree(false); e.preventDefault(); } return; }
    const step = 0.12 / (prefs.view === 'globe' ? view.zoom : mapv.zoom);
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key]) {
      const [dx, dy] = arrows[e.key];
      lastInteract = nudged = performance.now(); fly = null;
      if (prefs.view === 'globe') { view.lon += dx * step * 2; view.lat = C.clamp(view.lat - dy * step * 2, -1.5, 1.5); }
      else { mapv.u += dx * step * 0.5; mapv.v += dy * step; clampMap(); }
      dirty = true; e.preventDefault();
    } else if (e.key === '+' || e.key === '=') { zoomBy(1.25); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { zoomBy(1 / 1.25); e.preventDefault(); }
    else if (e.key === 'Escape' && J.on) { J.stop(); e.preventDefault(); }
    else if (e.key === 'Escape' && !$('#pin').classList.contains('hidden')) { $('#pin-x').click(); e.preventDefault(); }
  });

  // ---------------------------------------------------------------- journeys
  J = window.Journey({
    stage, reduced, ensureRoads, repaint: paintPolitics, flyTo, project, pick, cellAt, cityNear, mapPx, radius, mapv, view,
    setYear(y) { stopPlay(); setYear(y); },
    deselect() {
      clearHistSel(); selected = null; pinPoint = null; hidePin(); dirty = true;
      for (const g of feats) if (g._btn) g._btn.setAttribute('aria-pressed', 'false');
    },
    // turn a little towards a place, k of the way, to have it ox, oy off the middle
    lean(lat, lon, k, ox, oy) {
      if (prefs.view === 'globe') {
        const r = radius(), at = d => Math.asin(C.clamp(d / r, -0.6, 0.6));
        view.lon += wrapPi(lon * DEG - at(ox) - view.lon) * k; view.lat = C.clamp(view.lat + (lat * DEG + at(oy) - view.lat) * k, -1.5, 1.5);
      } else { const p = mapPx(); mapv.u += wrap1(lon / 360 + 0.5 - ox / p - mapv.u) * k; mapv.v += ((90 - lat) / 180 - oy / (p / 2) - mapv.v) * k; clampMap(); }
      nudged = performance.now(); dirty = true;
    },
    idle: () => !drag && !fly && performance.now() - lastInteract > 2500,
    get net() { return net; }, get annals() { return annals; }, get year() { return hy; }, get snap() { return snap; }, get terr() { return terr; },
    get cityPos() { return cityPos; }, get basis() { return B; }, get globeView() { return prefs.view === 'globe'; }, get playing() { return playing; },
  });

  // ---------------------------------------------------------------- the family tree
  Tr = window.TongueTree({
    reduced, people: fmtPeople, short: fmtPeopleShort, setYear(y) { stopPlay(); setYear(y); }, still: stopPlay, worded: setWord,
    days: ct => window.Roads.reach(net, hy, ct),
    async travel(a, b) { await setTree(false); await J.start(a); J.go(b); if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start' }); },
    get annals() { return annals; }, get year() { return hy; }, get planet() { return planet.name; }, get playing() { return playing; },
    // back to the planet, with the languages on it and this one lit
    async show(c) {
      await setTree(false);
      if (!prefs.tongues) await setTongues(true);
      if (c) selectTongue(c, true);
      const r = stage.getBoundingClientRect();
      if (r.bottom < 80 || r.top < -80) stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    },
  });
  Tr.thing = prefs.word;

  // ---------------------------------------------------------------- go
  glCanvas.classList.toggle('hidden', prefs.view !== 'globe');
  mapCanvas.classList.toggle('hidden', prefs.view !== 'map');
  syncViews();
  $('#layer').value = prefs.layer;
  renderLegend();
  syncHistUI();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const f of feats) f._tw = null; dirty = true; });

  let sinceDraw = 0, lastT = 0, wasMoving = false;
  C.loop((dt, t) => {
    if (!world) return;
    const real = lastT ? t - lastT : dt, nowMs = performance.now();
    lastT = t;
    if (Tr.on) { playOn(dt); return; }                       // nothing to draw: the tree stands in front
    update(dt, Math.min(0.25, real));
    if (prefs.view === 'globe' && globe) {
      const m = motion();
      if (m === 2 && wasMoving && shown === level) keepPace(real);
      if (m) lastMove = nowMs;
      wasMoving = m === 2;
      const want = m === 2 ? level : m === 1 ? Math.min(level, 1) : nowMs - lastMove > 160 ? 0 : shown;
      if (want !== shown) { shown = want; dirty = true; }
    }
    sinceDraw += dt;
    const draw = dirty || (sinceDraw >= 0.5 && level === 0);
    if (draw) {
      dirty = false; sinceDraw = 0;
      if (prefs.view === 'globe' && globe) drawGlobe(); else drawMap();
      drawOverlay();
    }
    J.tick(dt, t, draw);
  });

  build(C.store.get('globe:seed', null) || C.seedWord());

  // debug handle for headless checks
  window.globeApp = { get world() { return world; }, get feats() { return feats; }, get annals() { return annals; }, get year() { return hy; },
    view, mapv, prefs, build, setView, setLayer, selectFeature, showPlace, project, pick, setHistory, setNight, setYear, selectCity, selectState,
    setTree, setTongues, setWord, selectTongue, get tree() { return Tr; }, get tongueMap() { return tongueMap; }, get flying() { return !!fly; }, get journey() { return J; }, get net() { return net; }, get night() { return night; }, get level() { return level; }, get pace() { return pace; }, get shown() { return shown; }, get lights() { return lightsCv; }, frame() { if (prefs.view === 'globe' && globe) drawGlobe(); else drawMap(); drawOverlay(); } };
})();
