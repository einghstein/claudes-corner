/* Annals — the peoples of a generated world: where they settle, the states they build and
   lose, how their speech drifts apart, and the chronicle they leave behind. No DOM;
   exposes window.Annals. The history runs on a graph of good places to live ("sites"),
   not on every cell; cities become territory on the grid only when the map asks for a year. */
(function () {
  'use strict';
  const C = window.Corner;
  const STEP = 10, END = 3000, STEPS = END / STEP;
  const DEG = Math.PI / 180;
  const BORDER = 10;              // two cities this close (in travel cost) are neighbours
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  class Heap {                    // min-heap of (key, value)
    constructor(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; this.key = 0; }
    push(key, val) {
      if (this.n >= this.k.length) {
        const k = new Float64Array(this.k.length * 2), v = new Int32Array(this.k.length * 2);
        k.set(this.k); v.set(this.v); this.k = k; this.v = v;
      }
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
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= key) break;
        K[i] = K[c]; V[i] = V[c]; i = c;
      }
      K[i] = key; V[i] = val;
      return top;
    }
  }

  // ------------------------------------------------------------------ the land, as people see it
  function prepare(world, feats) {
    const { W, H, N, NB, elev, lake, temp, precip, flow, biome, LAT, X, Y, Z, mount } = world;
    const B = window.Worldgen.B;
    const isLand = new Uint8Array(N), hab = new Float32Array(N), cost = new Float32Array(N), coast = new Uint8Array(N), riv = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      if (elev[k] < 0 || lake[k]) continue;
      isLand[k] = 1;
      const T = temp[k], P = precip[k], e = elev[k], r = C.smoothstep(4, 50, flow[k]);
      riv[k] = r;
      let sea = 0, fresh = 0;
      for (let d = 0; d < 8; d++) { const n = NB[k * 8 + d]; if (elev[n] < 0) sea = 1; else if (lake[n]) fresh = 1; }
      coast[k] = sea;
      const warm = C.smoothstep(-3, 9, T);
      const fT = warm * (1 - 0.45 * C.smoothstep(27, 34, T));
      const fP = Math.max(C.smoothstep(120, 650, P) * (1 - 0.4 * C.smoothstep(2000, 4200, P)), 0.85 * Math.max(r, fresh * 0.6) * warm);
      const fE = 1 - 0.85 * C.smoothstep(0.22, 0.55, e);
      hab[k] = fT * fP * fE * (0.62 + 0.38 * r + 0.12 * sea + 0.1 * fresh);
      const b = biome[k];
      let c = 1 + 5 * C.smoothstep(0.28, 0.65, e);
      if (b === B.jungle) c += 1.2; else if (b === B.taiga || b === B.rainforest_t) c += 0.6; else if (b === B.forest || b === B.seasonal) c += 0.3;
      if (b === B.desert || b === B.colddesert) c += 1.2 * (1 - r);
      if (b === B.ice || b === B.snow) c += 4; else if (b === B.tundra) c += 1.5;
      cost[k] = Math.max(0.5, c * (1 - 0.35 * r));
    }
    // land masses
    const mass = new Int32Array(N).fill(-1), stack = new Int32Array(N);
    let nMass = 0;
    for (let k = 0; k < N; k++) {
      if (!isLand[k] || mass[k] >= 0) continue;
      let sp = 0; stack[sp++] = k; mass[k] = nMass;
      while (sp) {
        const c = stack[--sp];
        for (let d = 0; d < 8; d++) { const n = NB[c * 8 + d]; if (isLand[n] && mass[n] < 0) { mass[n] = nMass; stack[sp++] = n; } }
      }
      nMass++;
    }
    const cosRow = new Float32Array(H);
    for (let j = 0; j < H; j++) cosRow[j] = Math.max(0.08, Math.cos(LAT[j]));
    const stepLen = (k, d) => { const cx = cosRow[(k / W) | 0]; return d < 2 ? cx : d < 4 ? 1 : Math.sqrt(cx * cx + 1); };
    const angle = (a, b) => Math.acos(C.clamp(X[a] * X[b] + Y[a] * Y[b] + Z[a] * Z[b], -1, 1)) / DEG;

    // sites: the best places to live, kept apart from each other
    const noise = k => (((k * 2654435761) >>> 0) % 1000) / 1000;
    const score = k => hab[k] * (1 + 0.45 * riv[k] + 0.2 * coast[k]) + 0.05 * noise(k);
    const cand = [];
    for (let k = 0; k < N; k++) if (isLand[k] && hab[k] > 0.15) cand.push(k);
    cand.sort((a, b) => score(b) - score(a));
    const blocked = new Uint8Array(N), siteAt = new Int32Array(N).fill(-1), sites = [];
    const R = 3.3;
    for (const k of cand) {
      if (blocked[k]) continue;
      siteAt[k] = sites.length;
      sites.push({ k, hab: hab[k], river: riv[k], coast: coast[k], mass: mass[k], nb: [] });
      const j0 = (k / W) | 0, i0 = k % W, rj = Math.ceil(R);
      for (let dj = -rj; dj <= rj; dj++) {
        const j = j0 + dj;
        if (j < 0 || j >= H) continue;
        const ri = Math.min(W >> 1, Math.ceil(Math.sqrt(Math.max(0, R * R - dj * dj)) / cosRow[j]));
        for (let di = -ri; di <= ri; di++) blocked[j * W + (((i0 + di) % W) + W) % W] = 1;
      }
    }
    // the site graph: who can reach whom overland, and at what cost
    const dist = new Float32Array(N), stamp = new Int32Array(N), fin = new Int32Array(N), heap = new Heap(4096);
    const RMAX = 16;
    sites.forEach((s, si) => {
      const id = si + 1, found = [];
      heap.n = 0; heap.push(0, s.k); dist[s.k] = 0; stamp[s.k] = id;
      while (heap.n) {
        const k = heap.pop(), dk = heap.key;
        if (fin[k] === id) continue;
        fin[k] = id;
        const o = siteAt[k];
        if (o >= 0 && o !== si) found.push([o, dk]);
        for (let d = 0; d < 8; d++) {
          const n = NB[k * 8 + d];
          if (!isLand[n] || fin[n] === id) continue;
          const nd = dk + stepLen(k, d) * (cost[k] + cost[n]) * 0.5;
          if (nd > RMAX) continue;
          if (stamp[n] !== id || nd < dist[n]) { stamp[n] = id; dist[n] = nd; heap.push(nd, n); }
        }
      }
      found.sort((a, b) => a[1] - b[1]);
      s.nb = found.slice(0, 16);
    });
    // coasts that ships can link, nearest first
    const coastal = [];
    sites.forEach((s, si) => { if (s.coast) coastal.push(si); });
    for (const si of coastal) {
      const s = sites[si], list = [];
      for (const o of coastal) if (o !== si) { const a = angle(s.k, sites[o].k); if (a < 40) list.push([o, a]); }
      list.sort((a, b) => a[1] - b[1]);
      s.sea = list;
    }

    // named places near each cell, for saying where things happen
    const fLand = new Int16Array(N).fill(-1), fSea = new Int16Array(N).fill(-1), fRiver = new Int16Array(N).fill(-1);
    const fRange = new Int16Array(N).fill(-1), fDesert = new Int16Array(N).fill(-1), fLake = new Int16Array(N).fill(-1);
    feats.forEach((f, i) => {
      if (f.kind === 'continent' || f.kind === 'island') for (const k of f.cells) fLand[k] = i;
      else if (f.kind === 'ocean' || f.kind === 'sea') for (const k of f.cells) fSea[k] = i;
      else if (f.kind === 'river') for (const k of f.stem) fRiver[k] = i;
      else if (f.kind === 'range') for (const k of f.cells) fRange[k] = i;
      else if (f.kind === 'desert') for (const k of f.cells) fDesert[k] = i;
      else if (f.kind === 'lake') for (const k of f.cells) fLake[k] = i;
    });
    function near(k, arr, r) {
      const j0 = (k / W) | 0, i0 = k % W;
      let best = -1, bd = 1e9;
      for (let dj = -r; dj <= r; dj++) {
        const j = j0 + dj;
        if (j < 0 || j >= H) continue;
        for (let di = -r; di <= r; di++) {
          const f = arr[j * W + (((i0 + di) % W) + W) % W];
          if (f >= 0) { const d = dj * dj + di * di; if (d < bd) { bd = d; best = f; } }
        }
      }
      return best;
    }
    function place(si) {
      const s = sites[si];
      if (s.place) return s.place;
      const k = s.k;
      let q, p = { kind: 'none' };
      if ((q = near(k, fRiver, 1)) >= 0) {
        const f = feats[q];
        const mouth = f.stem.slice(0, 3).some(m => Math.abs(((m / W) | 0) - ((k / W) | 0)) <= 2 && Math.abs((((m % W) - (k % W) + W + W / 2) % W) - W / 2) <= 2);
        p = { kind: mouth ? 'mouth' : 'river', f };
      } else if ((q = near(k, fLake, 2)) >= 0) p = { kind: 'lake', f: feats[q] };
      else if (s.coast && (q = near(k, fSea, 2)) >= 0) p = { kind: 'coast', f: feats[q] };
      else if ((q = near(k, fRange, 3)) >= 0) p = { kind: 'hills', f: feats[q] };
      else if ((q = near(k, fDesert, 2)) >= 0) p = { kind: 'desert', f: feats[q] };
      else if (fLand[k] >= 0) p = { kind: 'land', f: feats[fLand[k]] };
      return (s.place = p);
    }
    const landOf = si => { const f = fLand[sites[si].k]; return f >= 0 ? feats[f] : null; };
    const riverNear = si => { const q = near(sites[si].k, fRiver, 1); return q >= 0 ? feats[q] : null; };
    return { W, H, N, NB, isLand, hab, cost, coast, riv, mass, sites, siteAt, stepLen, angle, place, landOf, riverNear, mount, nMass };
  }

  // ------------------------------------------------------------------ sound changes
  // A daughter tongue takes its parent's words through a few regular changes, so its names
  // still look related: the parent's Teshmar might become Tesmor in one and Techmal in another.
  const SHIFTS = {
    lenition: [[/([aeiou])p(?=[aeiou])/g, '$1f'], [/([aeiou])t(?=[aeiou])/g, '$1th'], [/([aeiou])k(?=[aeiou])/g, '$1h']],
    voicing: [[/([aeiou])p(?=[aeiou])/g, '$1b'], [/([aeiou])t(?=[aeiou])/g, '$1d'], [/([aeiou])k(?=[aeiou])/g, '$1g']],
    palatal: [[/k(?=[ie])/g, 'ch'], [/s(?=[ie])/g, 'sh'], [/t(?=i)/g, 'ch']],
    apocope: [[/^(\w{3,}?[^aeiouy])[aeiou]$/g, '$1']],
    'a>o': [[/a(?![iu])/g, 'o']],
    'o>u': [[/o(?!u)/g, 'u']],
    'e>i': [[/e(?!i)/g, 'i']],
    'i>e': [[/i/g, 'e']],
    'u>o': [[/u/g, 'o']],
    monoph: [[/ai/g, 'e'], [/au/g, 'o'], [/ou/g, 'u'], [/ei/g, 'i'], [/ae/g, 'e']],
    hloss: [[/^h(?=[aeiou])/g, ''], [/([aeiou])h([aeiou])/g, '$1$2']],
    's>h': [[/^s(?=[aeiou])/g, 'h']],
    'r>l': [[/r/g, 'l']],
    'l>r': [[/l/g, 'r']],
    fricloss: [[/th/g, 't'], [/dh/g, 'd'], [/kh/g, 'k']],
    sibil: [[/sh/g, 's'], [/zh/g, 'z'], [/ch/g, 'k']],
    nfinal: [[/([aeiou])$/g, '$1n']],
    afinal: [[/([^aeiouy])$/g, '$1a']],
    prothesis: [[/^s([ptk])/g, 'es$1']],
    'k>q': [[/k(?=[aou])/g, 'q']],
    'w>v': [[/w/g, 'v']],
  };
  const CLASH = { lenition: 'voicing', voicing: 'lenition', 'r>l': 'l>r', 'l>r': 'r>l', 'o>u': 'u>o', 'u>o': 'o>u', 'e>i': 'i>e', 'i>e': 'e>i',
    apocope: 'afinal nfinal', afinal: 'apocope nfinal', nfinal: 'apocope afinal' };
  function pickShifts(rnd) {
    const keys = rnd.shuffle(Object.keys(SHIFTS)), out = [];
    const n = rnd.int(2, 4);
    for (const k of keys) {
      if (out.length >= n) break;
      if (out.some(o => (CLASH[o] || '').split(' ').includes(k))) continue;
      out.push(k);
    }
    return out;
  }
  function applyShifts(rules, str) {
    return str.split(/([ -])/).map((part, i) => {
      if (i % 2 || !part) return part;
      let w = part.toLowerCase();
      for (const r of rules) for (const [re, rep] of SHIFTS[r]) w = w.replace(re, rep);
      w = w.replace(/(.)\1\1+/g, '$1$1').replace(/^(.)\1/, '$1');
      if (w.length < 2 || !/[aeiouy]/.test(w)) return part;
      return cap(w);
    }).join('');
  }

  // ------------------------------------------------------------------ the simulation
  // first peoples get well-separated colours that stand out from forest and desert alike
  const ROOT_HUES = [18, 208, 334, 46, 266, 0, 186, 292];
  const TECH = [['writing', 1], ['bronze', 1.7], ['sail', 2.3], ['iron', 3.1], ['roads', 3.9], ['print', 4.8], ['lens', 5.7]];
  const DOMAINS = ['spirit of the sky', 'spirit of the sea', 'keeper of the harvest', 'lord of the dead', 'bringer of storms', 'spirit of the moon',
    'keeper of fire', 'mother of rivers', 'keeper of the hearth', 'spirit of the hunt', 'bringer of the dawn', 'spirit of the mountains'];
  const EPITHETS = ['the Wise', 'the Tall', 'the Lame', 'the Young', 'the Just', 'the Pious', 'the Stern', 'the Generous', 'the Quiet', 'the Learned', 'the Red', 'the Old'];

  function simulate(world, feats, lang, seed, opts) {
    opts = opts || {};
    const G = prepare(world, feats);
    const { sites } = G;
    const rnd = C.rng('annals:' + seed);
    const cultures = [], polities = [], cities = [], events = [], wars = [];
    const cityAt = new Int32Array(sites.length).fill(-1);
    const truces = new Map(), firstTech = new Set(), massSettled = new Set();
    let year = 0, step = 0, living = [], anyEmpire = false;
    const ev = (type, imp, data) => { const e = Object.assign({ year, type, imp }, data); events.push(e); return e; };
    const ang = (a, b) => G.angle(sites[a].k, sites[b].k);
    const pairKey = (a, b) => Math.min(a.id, b.id) * 100000 + Math.max(a.id, b.id);
    const citiesOf = p => living.filter(ct => ct.ended == null && ct.polity === p);

    // ---- peoples and their tongues
    function newCulture(si, parent) {
      const c = { id: cultures.length, parent, home: si, born: year, tech: parent ? parent.tech : 0, techs: new Set(parent ? parent.techs : []), learned: Object.assign({}, parent ? parent.learned : {}),
        rules: null, lang: null, contacts: new Set(parent ? parent.contacts : []), count: parent ? 99 : 0, gods: null, wroteAt: parent ? parent.wroteAt : null };
      if (!parent) {
        c.lang = c.id === 0 && lang ? lang : window.Lang.makeLanguage(seed + '/' + c.id);
        c.autonym = c.lang.autonym;
        c.title = c.lang.word(1, 2);
        const roots = cultures.filter(o => !o.parent).length;          // peoples before this one
        c.hue = roots < ROOT_HUES.length ? ROOT_HUES[roots] : (roots * 137.508 + 25) % 360;
      } else {
        // pick sound changes that visibly touch the parent's words, its own name above all
        const sample = [parent.autonym, parent.title, ...cities.filter(ct => ct.culture === parent).slice(-8).map(ct => ct.name)];
        for (let t = 0; t < 8; t++) {
          c.rules = pickShifts(rnd);
          const changed = sample.filter(w => applyShifts(c.rules, w) !== w).length;
          if (applyShifts(c.rules, parent.autonym) !== parent.autonym && changed >= sample.length * 0.6) break;
        }
        const taken = new Set(cultures.map(o => o.autonym));
        for (const extra of ['afinal', 'nfinal', 'a>o', 'e>i', 'u>o', 'i>e', 'lenition', 'palatal', 'r>l', 'w>v']) {
          if (!taken.has(applyShifts(c.rules, parent.autonym))) break;
          if (!c.rules.includes(extra)) c.rules.push(extra);
        }
        c.autonym = applyShifts(c.rules, parent.autonym);
        c.title = applyShifts(c.rules, parent.title).toLowerCase();
        c.hue = (parent.hue + rnd.sign() * rnd.float(12, 26) + 360) % 360;
        if (parent.gods) c.gods = parent.gods.map(g => ({ name: applyShifts(c.rules, g.name), of: g.of }));
      }
      cultures.push(c);
      return c;
    }
    function cName(c, kind) {
      if (!c.parent) return c.lang.name(kind);
      const p = cName(c.parent, kind);
      return { name: applyShifts(c.rules, p.name), gloss: p.gloss };
    }
    function cWord(c, a, b) { return c.parent ? applyShifts(c.rules, cWord(c.parent, a, b)) : cap(c.lang.word(a, b)); }
    function gods(c) {
      if (!c.gods) c.gods = rnd.shuffle(DOMAINS.slice()).slice(0, 3).map(of => ({ name: cWord(c, 2, 2), of }));
      return c.gods;
    }

    // ---- states, rulers and cities
    function newPolity(c, city, parent) {
      const p = { id: polities.length, culture: c, capital: city, born: year, died: null, name: city.name, gloss: city.gloss,
        kinds: [], kind: null, caps: [[year, city.id]], hsl: pickColour(c, city, parent),
        ruler: null, rulers: [], war: null, parent: parent ? parent.id : -1, cohesion: 1, wasEmpire: false, cults: [[year, c]] };
      polities.push(p);
      setKind(p, 'city');
      newRuler(p);
      return p;
    }
    // a shade of its people's colour, as unlike its neighbours' as the shade allows
    function pickColour(c, city, parent) {
      const near = new Set(parent ? [parent] : []);
      for (const [si, cost] of sites[city.site].nb) {
        if (cost > 16) break;
        const o = cityAt[si];
        if (o >= 0 && cities[o].polity && cities[o].polity.died == null) near.add(cities[o].polity);
      }
      let best = null, bs = -1;
      for (let t = 0; t < 10; t++) {
        const h = [(c.hue + rnd.float(-30, 30) + 360) % 360, rnd.float(50, 76), rnd.float(38, 66)], rgb = hslRgb(h[0], h[1], h[2]);
        let d = 1e9;
        for (const p of near) { const q = hslRgb(p.hsl[0], p.hsl[1], p.hsl[2]); d = Math.min(d, Math.hypot(rgb[0] - q[0], rgb[1] - q[1], rgb[2] - q[2])); }
        if (d > bs) { bs = d; best = h; }
        if (!near.size) break;
      }
      return best;
    }
    function setKind(p, kind) { if (p.kind !== kind) { p.kinds.push([year, kind]); p.kind = kind; } }
    function newRuler(p) {
      const r = { name: cWord(p.culture, 2, 2), p: p.id, since: year, until: null, dies: year + rnd.int(5, 44), aggr: rnd.float(0.35, 1.9),
        won: 0, lost: 0, built: 0, founded: 0, warred: 0, epithet: null, n: p.rulers.length + 1, culture: p.culture };
      p.rulers.push(r); p.ruler = r;
      return r;
    }
    function endReign(r) {
      if (r.until != null) return;
      r.until = year;
      const len = year - r.since;
      if (r.won >= 4 && r.built) r.epithet = 'the Great';
      else if (r.won >= 3) r.epithet = 'the Conqueror';
      else if (r.built) r.epithet = 'the Builder';
      else if (r.lost >= 2) r.epithet = 'the Unlucky';
      else if (r.founded >= 3) r.epithet = 'the Settler';
      else if (len >= 32 && !r.warred && !r.won && !r.lost) r.epithet = 'the Peaceful';
      else if (len <= 5) r.epithet = 'the Brief';
      else if (r.won >= 1 && rnd() < 0.3) r.epithet = 'the Bold';
      else if (rnd() < 0.15) r.epithet = rnd.pick(EPITHETS);
    }
    function newCity(si, c, from) {
      const s = sites[si];
      const kind = s.coast && rnd() < 0.55 ? 'port' : s.river > 0.35 && rnd() < 0.4 ? 'ford' : 'town';
      const nm = cName(c, kind);
      const pop = from ? Math.max(250, from.pop * 0.12) : 500;
      const ct = { id: cities.length, site: si, k: s.k, name: nm.name, gloss: nm.gloss, culture: c, founded: year, ended: null, pop, polity: null,
        own: [], names: [[year, nm.name, nm.gloss]], pops: new Float32Array(STEPS + 1), from: from ? from.id : -1, works: [], cults: [[year, c]] };
      if (from) from.pop = Math.max(200, from.pop - pop * 0.8);
      cities.push(ct); cityAt[si] = ct.id; living.push(ct);
      c.count++;
      massSettled.add(s.mass);
      return ct;
    }
    function setOwner(ct, p) { ct.polity = p; ct.own.push([year, p.id]); }
    function endCity(ct) {
      ct.ended = year; cityAt[ct.site] = -1;
      const p = ct.polity;
      if (p.capital === ct && p.died == null) {
        const rest = citiesOf(p);
        if (rest.length) { rest.sort((a, b) => b.pop - a.pop); p.capital = rest[0]; p.caps.push([year, rest[0].id]); }
        else { p.died = year; endReign(p.ruler); if (p.war) endWar(p.war, true); }
      }
    }
    const capOf = ct => {
      const s = sites[ct.site];
      return (450 + 26000 * s.hab * s.hab * (1 + 0.6 * ct.culture.tech)) * (1 + 0.3 * s.river + 0.15 * s.coast) * (ct.polity && ct.polity.capital === ct ? 1.6 : 1);
    };
    const reachDeg = p => 5 + 2 * p.culture.tech + (p.culture.techs.has('roads') ? 3 : 0);    // how far a court can hold its cities
    function strength(p) {
      let s = 0;
      for (const ct of living) if (ct.ended == null && ct.polity === p) s += Math.pow(ct.pop, 0.85);
      return s * (1 + 0.25 * p.culture.tech) * (0.5 + 0.5 * p.cohesion);
    }
    function biggest(c) { let b = null; for (const ct of living) if (ct.ended == null && ct.culture === c && (!b || ct.pop > b.pop)) b = ct; return b; }

    // ---- each decade
    function rise() {
      while (riseYears.length && riseYears[0] <= year) {
        riseYears.shift();
        let best = -1, bv = 0;
        for (let si = 0; si < sites.length; si++) {
          if (cityAt[si] >= 0 || cradle[si] <= bv) continue;
          let ok = true;
          for (const ct of living) if (ang(si, ct.site) < 16) { ok = false; break; }
          if (ok) { bv = cradle[si]; best = si; }
        }
        if (best < 0) continue;
        const c = newCulture(best, null);
        const ct = newCity(best, c, null);
        setOwner(ct, newPolity(c, ct, null));
        ev('rise', 3, { culture: c, city: ct, first: cultures.length === 1 });
      }
    }
    function relist() {
      living = living.filter(ct => ct.ended == null);
      const tot = new Map(), far = new Map(), alien = new Map();
      for (const ct of living) {
        const p = ct.polity;
        tot.set(p, (tot.get(p) || 0) + ct.pop);
        if (ct !== p.capital && ang(ct.site, p.capital.site) > reachDeg(p)) far.set(p, (far.get(p) || 0) + ct.pop);
        if (ct.culture !== p.culture) alien.set(p, (alien.get(p) || 0) + ct.pop);
      }
      for (const [p, t] of tot) p.cohesion = C.clamp(1 - 0.6 * (far.get(p) || 0) / t - 0.35 * (alien.get(p) || 0) / t, 0, 1);
    }
    function borderPairs() {
      const map = new Map();
      for (const ct of living) {
        for (const [si, cost] of sites[ct.site].nb) {
          if (cost > BORDER) break;
          const o = cityAt[si];
          if (o < 0) continue;
          const co = cities[o];
          if (co.polity === ct.polity) continue;
          const a = ct.polity.id < co.polity.id ? ct.polity : co.polity, b = a === ct.polity ? co.polity : ct.polity;
          const key = pairKey(a, b);
          let e = map.get(key);
          if (!e) map.set(key, (e = { a, b, links: [] }));
          e.links.push(ct.polity === a ? [ct, co] : [co, ct]);
        }
      }
      return [...map.values()];
    }
    function grow() {
      for (const ct of living) {
        if (ct.ended != null) continue;
        const k = capOf(ct);
        ct.pop += ct.pop * 0.14 * (1 - ct.pop / k) * rnd.float(0.7, 1.3);
        if (ct.pop < 120) { ev('abandon', 1, { city: ct }); endCity(ct); }
      }
    }
    function techs(pairs) {
      const cpop = new Map();
      for (const ct of living) if (ct.ended == null) cpop.set(ct.culture, (cpop.get(ct.culture) || 0) + ct.pop);
      for (const [c, pop] of cpop) c.tech += STEP * 0.00105 * (1 + Math.log10(1 + pop / 5000));
      for (const { a, b } of pairs) {
        const ca = a.culture, cb = b.culture;
        if (ca === cb) continue;
        ca.contacts.add(cb); cb.contacts.add(ca);
        const lo = ca.tech < cb.tech ? ca : cb, hi = lo === ca ? cb : ca;
        lo.tech += 0.03 * (hi.tech - lo.tech);
      }
      for (const [c] of cpop) {
        for (const [t, at] of TECH) {
          if (c.techs.has(t) || c.tech < at) continue;
          if (t === 'sail' && !living.some(ct => ct.ended == null && ct.culture === c && sites[ct.site].coast)) continue;
          c.techs.add(t); c.learned[t] = year;
          if (t === 'writing') c.wroteAt = year;
          const first = !firstTech.has(t);
          firstTech.add(t);
          const from = first ? null : [...c.contacts].find(o => o.techs.has(t)) || null;
          ev('tech', first ? 3 : 1, { tech: t, culture: c, city: biggest(c), first, from });
        }
      }
    }
    function settle(from, si, bySea) {
      const p = from.polity, c = from.culture;
      const before = massSettled.has(sites[si].mass);
      const nc = newCity(si, c, from);
      const near = ang(si, p.capital.site) <= reachDeg(p) * (bySea ? 0.8 : 1);
      if (near) setOwner(nc, p); else setOwner(nc, newPolity(c, nc, p));
      p.ruler.founded++;
      return { nc, apart: !near, newMass: !before };
    }
    function expand() {
      for (const ct of living.slice()) {
        if (ct.ended != null || rnd() > 0.2) continue;
        if (ct.pop < 0.45 * capOf(ct)) continue;
        const FR = 6 + 1.4 * ct.culture.tech;
        let best = -1, bs = -1e9;
        for (const [si, cost] of sites[ct.site].nb) {
          if (cost > FR) break;
          if (cityAt[si] >= 0) continue;
          const s = sites[si];
          const sc = s.hab * (1 + 0.3 * s.river + 0.15 * s.coast) - cost * 0.02 + rnd() * 0.12;
          if (sc > bs) { bs = sc; best = si; }
        }
        if (best < 0 || sites[best].hab < 0.12) continue;
        const { nc, apart } = settle(ct, best, false);
        const early = ct.culture.count <= 4;
        if (early || apart) ev('found', ct.culture.count <= 3 ? 2 : 1, { city: nc, from: ct, apart });
      }
    }
    function voyages() {
      for (const ct of living.slice()) {
        if (ct.ended != null || !ct.culture.techs.has('sail') || !sites[ct.site].coast) continue;
        if (rnd() > 0.035 || ct.pop < 0.4 * capOf(ct)) continue;
        const range = 8 + 5 * (ct.culture.tech - 2.3), home = sites[ct.site];
        let best = -1, bs = -1e9;
        for (const [si, a] of home.sea) {
          if (a > range) break;
          if (cityAt[si] >= 0) continue;
          const s = sites[si], other = s.mass !== home.mass;
          if (!other && a < 7) continue;
          let crowded = false;
          for (const o of living) if (o.ended == null && ang(o.site, si) < 3.2) { crowded = true; break; }
          if (crowded) continue;
          const sc = s.hab * (other ? 1.3 : 0.8) - a * 0.01 + rnd() * 0.15;
          if (sc > bs) { bs = sc; best = si; }
        }
        if (best < 0) continue;
        const mass = sites[best].mass, other = mass !== home.mass;
        const npop = new Map();
        for (const o of living) if (o.ended == null && sites[o.site].mass === mass && o.culture !== ct.culture) npop.set(o.culture, (npop.get(o.culture) || 0) + o.pop);
        const natives = other ? [...npop].sort((x, y) => y[1] - x[1]).map(x => x[0]) : [];
        const strangers = natives.filter(n => !n.contacts.has(ct.culture));
        const { nc, apart, newMass } = settle(ct, best, true);
        const land = G.landOf(best);
        ev('voyage', newMass && land && land.kind === 'continent' ? 3 : newMass || strangers.length ? 2 : 1, { city: nc, from: ct, apart, newMass, natives, strangers, land, other });
        for (const n of natives) { n.contacts.add(ct.culture); ct.culture.contacts.add(n); }
      }
    }

    // ---- war and peace
    function diplomacy(pairs) {
      for (const w of wars) if (!w.over) battle(w);
      for (const bp of pairs) {
        const { a, b } = bp;
        if (a.died != null || b.died != null || a.war || b.war) continue;
        if ((truces.get(pairKey(a, b)) || -1) > year) continue;
        const sa = strength(a), sb = strength(b), same = a.culture === b.culture;
        const na = citiesOf(a).length, nb = citiesOf(b).length;
        if (same && na + nb <= 8 && rnd() < 0.006) { union(sa >= sb ? a : b, sa >= sb ? b : a); continue; }
        const att = rnd() < sa / (sa + sb) ? a : b, def = att === a ? b : a;
        const ratio = (att === a ? sa : sb) / Math.max(1, att === a ? sb : sa);
        if (ratio < 0.5) continue;
        if (rnd() < 0.03 * att.ruler.aggr * Math.min(2.2, Math.sqrt(ratio)) * (same ? 0.6 : 1)) startWar(att, def, bp, na + nb);
      }
    }
    function startWar(att, def, bp, n) {
      const big = citiesOf(def).length >= 5;
      const w = { a: att, b: def, start: year, steps: 0, taken: [], before: new Map(), over: false, big };
      wars.push(w); att.war = def.war = w; att.ruler.warred++; def.ruler.warred++;
      const link = rnd.pick(bp.links), mine = bp.a === att ? link[0] : link[1], theirs = bp.a === att ? link[1] : link[0];
      const causes = ['lands', 'lands', 'raid', 'insult', 'tribute'];
      if (G.riverNear(theirs.site)) causes.push('river', 'river');
      if (sites[theirs.site].coast) causes.push('harbour');
      if (def.ruler.since === year) causes.push('succession');
      if (gods(att.culture) && att.culture !== def.culture) causes.push('faith');
      ev('war', big && citiesOf(att).length >= 5 ? 2 : 1, { a: att, b: def, ruler: att.ruler, city: theirs, mine, cause: rnd.pick(causes), river: G.riverNear(theirs.site) });
    }
    function battle(w) {
      const { a, b } = w;
      if (a.died != null || b.died != null) { endWar(w, true); return; }
      const sa = Math.pow(strength(a), 1.3), sb = Math.pow(strength(b), 1.3);
      const win = rnd() < sa / (sa + sb) ? a : b, lose = win === a ? b : a;
      w.steps++;
      if (rnd() < 0.6) { const t = frontier(win, lose); if (t) capture(win, lose, t, w); }
      if (w.over) return;
      if (w.steps >= 2 && rnd() < 0.18 + 0.08 * w.steps) endWar(w, false);
    }
    function frontier(win, lose) {
      let best = null, bs = -1;
      for (const ct of living) {
        if (ct.ended != null || ct.polity !== lose) continue;
        let touch = false;
        for (const [si, cost] of sites[ct.site].nb) {
          if (cost > BORDER + 2) break;
          const o = cityAt[si];
          if (o >= 0 && cities[o].polity === win) { touch = true; break; }
        }
        if (!touch) continue;
        const sc = ct.pop * (ct === lose.capital ? 0.6 : 1) * rnd.float(0.6, 1.4);
        if (sc > bs) { bs = sc; best = ct; }
      }
      return best;
    }
    function capture(win, lose, ct, w) {
      const wasCap = ct === lose.capital;
      ct.pop *= rnd.float(0.6, 0.9);
      win.ruler.won++; lose.ruler.lost++;
      w.taken.push(ct);
      if (!w.before.has(ct)) w.before.set(ct, lose);
      let e;
      if (ct.pop < 600 && rnd() < 0.25) {
        e = ev('raze', wasCap ? 2 : 1, { a: win, b: lose, city: ct, ruler: win.ruler });
        endCity(ct);
      } else {
        const size = citiesOf(lose).length;
        setOwner(ct, win);
        let renamed = null;
        if (ct.culture !== win.culture && rnd() < 0.2) {
          const nm = cName(win.culture, 'town');
          renamed = { old: ct.name, name: nm.name, gloss: nm.gloss };
          ct.name = nm.name; ct.gloss = nm.gloss; ct.names.push([year, nm.name, nm.gloss]);
        }
        const rest = citiesOf(lose);
        if (rest.length) {
          e = ev('take', wasCap && size >= 5 ? 2 : 1, { a: win, b: lose, city: ct, renamed, wasCap, ruler: win.ruler });
          if (wasCap) { rest.sort((x, y) => y.pop - x.pop); lose.capital = rest[0]; lose.caps.push([year, rest[0].id]); e.flee = rest[0]; }
        } else e = { renamed };
      }
      if (lose.died == null && !citiesOf(lose).length) {
        lose.died = year; endReign(lose.ruler);
        ev('fall', lose.wasEmpire ? 3 : w.big ? 2 : 1, { a: win, b: lose, ruler: win.ruler, city: ct, renamed: e.renamed, razed: ct.ended != null });
        endWar(w, true);
      }
    }
    function endWar(w, quiet) {
      if (w.over) return;
      w.over = true; w.end = year;
      if (w.a.war === w) w.a.war = null;
      if (w.b.war === w) w.b.war = null;
      truces.set(pairKey(w.a, w.b), year + rnd.int(4, 9) * STEP);
      if (!quiet) {
        const kept = [...new Set(w.taken)].filter(ct => ct.ended == null && (ct.polity === w.a || ct.polity === w.b) && ct.polity !== w.before.get(ct));
        const winner = kept.length ? kept[0].polity : null, all = kept.filter(ct => ct.polity === winner);
        ev('peace', all.length >= 2 && w.big ? 2 : 1, { a: w.a, b: w.b, kept: all, winner, city: (all[0] || w.a.capital) });
      }
    }
    function union(big, small) {
      for (const ct of citiesOf(small)) setOwner(ct, big);
      small.died = year; endReign(small.ruler);
      ev('union', small.kind !== 'city' ? 2 : 1, { a: big, b: small, ruler: big.ruler, city: small.capital });
    }

    // ---- rulers come and go; big realms may not survive it
    function reigns() {
      for (const p of polities.slice()) {
        if (p.died != null || p.ruler.dies > year) continue;
        const dead = p.ruler;
        endReign(dead);
        const list = citiesOf(p);
        if (list.length >= 4 && rnd() < 0.03 + 0.45 * (1 - p.cohesion)) split(p, list, dead);
        newRuler(p);
      }
    }
    function split(p, list, dead) {
      const cr = reachDeg(p), cap0 = p.capital;
      const far = list.filter(ct => ct !== cap0 && (ang(ct.site, cap0.site) > cr * 0.75 || ct.culture !== p.culture));
      if (!far.length) return;
      far.sort((x, y) => y.pop - x.pop);
      const centres = [far[0]];
      for (const ct of far) if (centres.length < 3 && centres.every(o => ang(o.site, ct.site) > 9)) centres.push(ct);
      const parts = centres.map(ct => newPolity(ct.culture, ct, p));
      for (const ct of far) {
        let bi = -1, bd = ang(ct.site, cap0.site);
        centres.forEach((c0, i) => { const d = ang(ct.site, c0.site); if (d < bd) { bd = d; bi = i; } });
        if (bi >= 0) setOwner(ct, parts[bi]);
      }
      ev('split', list.length >= 15 ? 3 : 2, { p, parts, dead, city: centres[0] });
    }

    // ---- what else a decade can bring
    function disasters() {
      if (living.length > 12 && rnd() < 0.014) {
        let tot = 0;
        for (const ct of living) tot += Math.pow(ct.pop, 1.2);
        let r = rnd() * tot, start = living[0];
        for (const ct of living) { r -= Math.pow(ct.pop, 1.2); if (r <= 0) { start = ct; break; } }
        const hit = new Set([start]);
        let front = [start];
        for (let hop = 0; hop < 4; hop++) {
          const next = [];
          for (const ct of front) for (const [si, cost] of sites[ct.site].nb) {
            if (cost > 12) break;
            const o = cityAt[si];
            if (o < 0 || hit.has(cities[o]) || rnd() > 0.55) continue;
            hit.add(cities[o]); next.push(cities[o]);
          }
          front = next;
        }
        let dead = 0;
        for (const ct of hit) { const f = rnd.float(0.18, 0.42); dead += ct.pop * f; ct.pop *= 1 - f; }
        ev('plague', hit.size >= 8 ? 3 : hit.size >= 3 ? 2 : 1, { city: start, n: hit.size, dead, ps: [...new Set([...hit].map(c => c.polity))] });
      }
      if (living.length && rnd() < 0.01) {
        const c0 = rnd.pick(living), hit = living.filter(ct => ang(ct.site, c0.site) < 7);
        for (const ct of hit) ct.pop *= rnd.float(0.75, 0.9);
        ev('famine', hit.length >= 6 ? 2 : 1, { city: c0, n: hit.length, years: rnd.int(3, 9), ps: [...new Set(hit.map(c => c.polity))] });
      }
      if (rnd() < 0.012) {
        const cand = living.filter(ct => G.mount[ct.k] > 0.05);
        if (cand.length) {
          const ct = rnd.pick(cand), f = rnd.float(0.1, 0.35);
          ct.pop *= 1 - f;
          ev('quake', (ct === ct.polity.capital && ct.polity.kind !== 'city') || f > 0.3 ? 2 : 1, { city: ct, f });
        }
      }
      if (rnd() < 0.01) {
        const cand = living.filter(ct => sites[ct.site].river > 0.5 && G.riverNear(ct.site));
        if (cand.length) { const ct = rnd.pick(cand); ct.pop *= rnd.float(0.8, 0.92); ev('flood', 1, { city: ct, river: G.riverNear(ct.site) }); }
      }
    }
    const WORKS = [
      ['walls', () => true], ['temple', () => true], ['palace', p => p.kind !== 'city'],
      ['library', p => p.culture.techs.has('writing')],
      ['lighthouse', p => sites[p.capital.site].coast && p.culture.techs.has('sail')],
      ['bridge', p => p.culture.techs.has('bronze') && !!G.riverNear(p.capital.site)],
      ['road', p => p.culture.techs.has('roads') && citiesOf(p).length >= 3],
      ['aqueduct', p => p.culture.techs.has('iron')],
      ['observatory', p => p.culture.techs.has('lens')],
      ['tomb', p => p.rulers.length >= 2 && p.culture.techs.has('writing')],
      ['canal', p => p.culture.techs.has('roads') && !!G.riverNear(p.capital.site)],
    ];
    function works() {
      for (const p of polities) {
        if (p.died != null || p.kind === 'city' || p.capital.pop < 8000) continue;
        if (rnd() > 0.005 * (1 + 0.25 * p.culture.tech)) continue;
        const options = WORKS.filter(([kind, ok]) => ok(p) && !p.capital.works.some(w => w.kind === kind));
        if (!options.length) continue;
        const kind = rnd.pick(options)[0], city = p.capital;
        const w = { kind, year, ruler: p.ruler, city };
        if (kind === 'temple') w.god = rnd.pick(gods(p.culture));
        if (kind === 'tomb') w.of = p.rulers[p.rulers.length - 2];
        if (kind === 'road') w.to = citiesOf(p).filter(ct => ct !== city).sort((x, y) => y.pop - x.pop)[0];
        if (kind === 'bridge' || kind === 'canal') w.river = G.riverNear(city.site);
        city.works.push(w); p.ruler.built++;
        ev('work', p.kind === 'empire' ? 2 : 1, Object.assign({ p }, w));
      }
    }
    const rootOf = c => (c.parent ? rootOf(c.parent) : c);
    function drift() {
      if (year % 100) return;
      for (const p of polities) {
        if (p.died != null || year - p.born < 250) continue;
        const c = p.culture, home = sites[c.home], capS = sites[p.capital.site];
        if (capS.mass === home.mass && ang(p.capital.site, c.home) <= 18) continue;
        const root = rootOf(c);
        if (year - c.born < 500 || cultures.some(o => o !== c && rootOf(o) === root && ang(o.home, p.capital.site) < 24)) continue;
        if (rnd() > 0.15) continue;
        const d = newCulture(p.capital.site, c);
        for (const ct of citiesOf(p)) if (ct.culture === c) { ct.culture = d; ct.cults.push([year, d]); }
        p.culture = d; p.cults.push([year, d]);
        const homeCity = cityAt[c.home] >= 0 ? cities[cityAt[c.home]] : null;
        ev('drift', 2, { p, from: c, to: d, city: p.capital, home: homeCity });
      }
    }
    function kinds() {
      const n = new Map();
      for (const ct of living) if (ct.ended == null) n.set(ct.polity, (n.get(ct.polity) || 0) + 1);
      for (const [p, count] of n) {
        if (p.died != null) continue;
        const kind = count >= 9 || (p.wasEmpire && count >= 6) ? 'empire' : count >= 2 ? 'realm' : 'city';
        if (kind === 'empire' && !p.wasEmpire) {
          p.wasEmpire = true;
          ev('empire', anyEmpire ? 2 : 3, { p, ruler: p.ruler, n: count, city: p.capital, first: !anyEmpire });
          anyEmpire = true;
        }
        setKind(p, kind);
      }
    }

    // ---- the run
    const ROOTS = C.clamp(Math.round(sites.length / 130), sites.length ? 1 : 0, 8);
    const riseYears = [0];
    for (let i = 1; i < ROOTS; i++) riseYears.push(Math.round(rnd.float(60, 1500) / STEP) * STEP);
    riseYears.sort((a, b) => a - b);
    const cradle = sites.map(s => {
      let v = s.hab * (1 + s.river);
      for (const [o, c] of s.nb) if (c < 8) v += 0.25 * sites[o].hab;
      return v;
    });
    for (step = 0; step <= STEPS; step++) {
      year = step * STEP;
      rise();
      relist();
      const pairs = borderPairs();
      grow();
      techs(pairs);
      expand();
      voyages();
      diplomacy(pairs);
      reigns();
      disasters();
      works();
      drift();
      kinds();
      living = living.filter(ct => ct.ended == null);
      for (const ct of living) ct.pops[step] = ct.pop;
    }
    year = END;

    const A = { seed, END, STEP, STEPS, G, world, sites, cultures, polities, cities, events, planet: opts.planet || null };
    write(A, C.rng('annals-text:' + seed));
    return A;
  }

  // ------------------------------------------------------------------ the chronicle, in words
  const fmtPop = n => n >= 10000 ? (Math.round(n / 1000) * 1000).toLocaleString('en') : n >= 1000 ? (Math.round(n / 100) * 100).toLocaleString('en') : String(Math.round(n / 10) * 10);
  const sentence = s => s.charAt(0).toUpperCase() + s.slice(1);
  const andList = xs => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const lastAt = (list, y) => { let v = list[0]; for (const x of list) if (x[0] <= y) v = x; else break; return v; };
  const kindAt = (p, y) => lastAt(p.kinds, y)[1];
  const knows = (c, tech, y) => c.learned[tech] != null && c.learned[tech] <= y;
  const nameAt = (ct, y) => lastAt(ct.names, y);
  const cultureAt = (x, y) => lastAt(x.cults, y)[1];
  const ownerAt = (A, ct, y) => A.polities[lastAt(ct.own, y)[1]];
  const capitalAt = (A, p, y) => A.cities[lastAt(p.caps, y)[1]];
  const rulerAt = (p, y) => { let r = null; for (const x of p.rulers) if (x.since <= y) r = x; else break; return r; };
  function where(p) {
    const f = p.f;
    switch (p.kind) {
      case 'mouth': return `at the mouth of the ${f.name}`;
      case 'river': return `on the banks of the ${f.name}`;
      case 'lake': return `on the shore of Lake ${f.name}`;
      case 'coast': return f.kind === 'ocean' ? `on the coast of the ${f.name} Ocean` : `on the shore of the ${f.name} Sea`;
      case 'hills': return `in the foothills of the ${f.name} mountains`;
      case 'desert': return `at the edge of the ${f.name} desert`;
      case 'land': return f.kind === 'island' ? `on the island of ${f.name}` : `in ${f.name}`;
      default: return '';
    }
  }
  const whereTo = p => where(p).replace(/^(in|on|at) the /, 'to the ').replace(/^in (?!the)/, 'to ').replace(/^on the island/, 'to the island');
  function write(A, rnd) {
    const seen = new Set();
    const T = { writing: 'learn to write', bronze: 'learn to make bronze', sail: 'learn to build seagoing ships', iron: 'learn to work iron',
      roads: 'learn to pave roads', print: 'learn to print books', lens: 'learn to grind lenses for telescopes' };
    for (const e of A.events) {
      const y = e.year;
      const city = ct => {
        const [, name, gloss] = nameAt(ct, y);
        if (gloss && !seen.has(name)) { seen.add(name); return `${name} (“${gloss}”)`; }
        seen.add(name);
        return name;
      };
      const pol = p => { const k = kindAt(p, y); return k === 'empire' ? `the empire of ${p.name}` : k === 'realm' ? `the realm of ${p.name}` : p.name; };
      const people = c => `the ${c.autonym}`;
      const lit = c => c.wroteAt != null && c.wroteAt <= y;          // before writing, rulers have no names
      const ruler = (r, p) => r && lit(r.culture) ? r.name + (r.epithet ? ' ' + r.epithet : '') + (p ? ' of ' + pol(p) : '') : null;
      const at = ct => where(A.G.place(ct.site));
      const pick = xs => xs[Math.floor(rnd() * xs.length)];
      let s = '';
      switch (e.type) {
        case 'rise': {
          const c = e.culture, here = at(e.city);
          s = e.first
            ? `The ${c.autonym} settle ${here} and build ${city(e.city)}, the first town ${A.planet ? 'on ' + A.planet : 'anywhere'}.`
            : pick([`Far from the others, the ${c.autonym} settle ${here} and build ${city(e.city)}.`,
              `A new people, the ${c.autonym}, build their first town, ${city(e.city)}, ${here}.`]);
          break;
        }
        case 'found':
          s = e.apart ? `Settlers from ${city(e.from)} found ${city(e.city)} ${at(e.city)}, too far away to answer to ${pol(e.from.polity)}.`
            : pick([`Settlers from ${city(e.from)} found ${city(e.city)} ${at(e.city)}.`, `${city(e.from)} sends settlers ${whereTo(A.G.place(e.city.site))}; they call their town ${city(e.city)}.`]);
          break;
        case 'voyage': {
          const land = e.land ? (e.land.kind === 'island' ? 'the island of ' + e.land.name : e.land.name) : 'a small island';
          const natives = e.natives.length > 2 ? e.natives.slice(0, 2).map(people).join(', ') + ' and others' : andList(e.natives.map(people));
          if (!e.other) s = `Ships from ${city(e.from)} sail along the coast and found ${city(e.city)} ${at(e.city)}.`;
          else if (e.newMass) s = `Sailors from ${city(e.from)} reach ${land}, where no one has lived before, and found ${city(e.city)}.`;
          else if (e.strangers.length) s = `Ships from ${city(e.from)} reach ${land} and meet ${andList(e.strangers.slice(0, 2).map(people))} for the first time; they found ${city(e.city)} ${at(e.city)}.`;
          else if (e.natives.length) s = `Ships from ${city(e.from)} cross to ${land}, where ${natives} live, and found ${city(e.city)} ${at(e.city)}.`;
          else s = `Ships from ${city(e.from)} cross to ${land} and found ${city(e.city)} ${at(e.city)}.`;
          break;
        }
        case 'war': {
          const who = ruler(e.ruler, e.a);
          const why = ({
            lands: () => ` over the lands around ${city(e.city)}`,
            river: () => (e.river ? ` over the valley of the ${e.river.name}` : ''),
            raid: () => ` after raiders from ${pol(e.b)} burn the fields of ${city(e.mine)}`,
            insult: () => ' after an envoy is insulted',
            tribute: () => ` when ${pol(e.b)} will not pay tribute`,
            harbour: () => ` over the harbour of ${city(e.city)}`,
            succession: () => ` as a new ruler takes the throne of ${pol(e.b)}`,
            faith: () => ` over the shrines of ${city(e.city)}`,
          }[e.cause] || (() => ''))();
          s = who ? `${who} makes war on ${pol(e.b)}${why}.` : `War between ${pol(e.a)} and ${pol(e.b)}${why}.`;
          break;
        }
        case 'take': {
          const name = e.renamed ? e.renamed.old : nameAt(e.city, y - 1)[1];
          if (e.wasCap && e.flee) s = e.b.name === name ? `${pol(e.a)} takes ${name} itself, and the court of ${pol(e.b)} flees to ${city(e.flee)}.`
            : `${pol(e.a)} takes ${name}, the seat of ${pol(e.b)}, whose court flees to ${city(e.flee)}.`;
          else s = pick([`${pol(e.a)} takes ${name} from ${pol(e.b)}.`, `${name} falls to ${pol(e.a)}.`]);
          if (e.renamed) s += ` The conquerors call it ${e.renamed.name}${e.renamed.gloss ? ` (“${e.renamed.gloss}”)` : ''}.`;
          break;
        }
        case 'raze': s = `${pol(e.a)} sacks ${city(e.city)} and leaves it in ruins.`; break;
        case 'fall': {
          const who = ruler(e.ruler), last = e.renamed ? e.renamed.old : nameAt(e.city, y - 1)[1];
          const lone = kindAt(e.b, y - 1) === 'city';
          if (e.razed) s = `${pol(e.a)} sacks ${last}, the last city of ${pol(e.b)}, and leaves it in ruins.`;
          else if (lone) s = pick([`${last} falls to ${pol(e.a)}${who ? ' under ' + who : ''}.`, `${who ? ruler(e.ruler, e.a) : pol(e.a)} takes ${last}.`]);
          else s = pick([`${pol(e.b)} falls to ${pol(e.a)}${who ? ' under ' + who : ''}.`, `${last}, the last city of ${pol(e.b)}, surrenders to ${pol(e.a)}, and ${pol(e.b)} is no more.`]);
          if (e.renamed && !e.razed) s += ` The conquerors call it ${e.renamed.name}${e.renamed.gloss ? ` (“${e.renamed.gloss}”)` : ''}.`;
          break;
        }
        case 'peace':
          s = e.kept.length ? `Peace between ${pol(e.a)} and ${pol(e.b)}. ${andList(e.kept.map(city))} ${e.kept.length > 1 ? 'stay' : 'stays'} in the hands of ${pol(e.winner)}.`
            : `${pol(e.a)} and ${pol(e.b)} make peace, and nothing has changed hands.`;
          break;
        case 'union': {
          const who = ruler(e.ruler);
          s = pick([`By a marriage between their ruling houses, ${pol(e.b)} joins ${pol(e.a)}.`, `${pol(e.b)} and ${pol(e.a)} become one${who ? ' under ' + who : ''}.`]);
          break;
        }
        case 'split': {
          const dead = ruler(e.dead), freed = e.parts.filter(q => q.culture !== e.p.culture);
          const names = e.parts.map(q => q.name);
          s = (dead ? `On the death of ${dead}, ` : 'In a war over the throne, ') + `${pol(e.p)} breaks apart: ${andList(names)} ${names.length > 1 ? 'go their own way' : 'goes its own way'}.`;
          if (freed.length) s += ` The ${freed[0].culture.autonym} of ${freed[0].name} are free again.`;
          break;
        }
        case 'empire': {
          const who = ruler(e.ruler);
          if (e.first) s = `${who ? 'Under ' + who + ', ' : ''}${e.p.name} rules ${e.n} cities: it has become an empire, the first ${A.planet ? 'on ' + A.planet : 'anywhere'}.`;
          else s = pick([`${who ? 'Under ' + who + ', ' : ''}${e.p.name} rules ${e.n} cities: it has become an empire.`,
            `With ${e.n} cities${who ? ' under ' + who : ''}, ${e.p.name} is now an empire.`,
            `${e.p.name} has grown to ${e.n} cities${who ? ' under ' + who : ''}; it is an empire now.`]);
          break;
        }
        case 'tech': {
          const c = e.culture, where1 = e.city ? city(e.city) : people(c);
          const from = e.from ? ` from ${people(e.from)}` : '';
          if (e.first) {
            s = {
              writing: `In ${where1}, ${people(c)} begin to write. From here on, this chronicle knows the names of their rulers.`,
              bronze: `Smiths in ${where1} learn to make bronze.`,
              sail: `Shipwrights in ${where1} build ships that can cross the open sea.`,
              iron: `Smiths in ${where1} learn to work iron.`,
              roads: `${sentence(people(c))} pave roads between their cities; a court in ${where1} can now hold lands far away.`,
              print: `Printers in ${where1} make the first books.`,
              lens: `Glass grinders in ${where1} make the first telescope, and the stars come closer.`,
            }[e.tech];
          } else s = `${sentence(people(c))} ${T[e.tech]}${from}.`;
          // (all of these name the same city, so building them all is harmless)
          break;
        }
        case 'plague':
          s = `A plague breaks out in ${city(e.city)}${e.n > 1 ? ` and spreads to ${e.n - 1} more ${e.n > 2 ? 'towns' : 'town'}` : ''}; about ${fmtPop(e.dead)} people die.`;
          break;
        case 'famine':
          s = `Drought ${at(e.city) || 'around ' + city(e.city)}: the harvests fail for ${e.years} years${e.ps.length > 1 ? ` in ${andList(e.ps.slice(0, 3).map(pol))}` : ''}.`;
          break;
        case 'quake': s = e.f > 0.25 ? `An earthquake levels half of ${city(e.city)}.` : `An earthquake shakes ${city(e.city)}.`; break;
        case 'flood': s = `The ${e.river.name} floods ${city(e.city)}.`; break;
        case 'work': {
          const who = ruler(e.ruler, e.p), c = city(e.city);
          s = ({
            walls: () => (who ? `${who} rings ${c} with great walls.` : `${c} is ringed with great walls.`),
            temple: () => (who ? `${who} builds a temple in ${c} to ${e.god.name}, ${e.god.of}.` : `A temple to ${e.god.name}, ${e.god.of}, rises in ${c}.`),
            palace: () => (who ? `${who} builds a palace in ${c}.` : `A palace is built in ${c}.`),
            library: () => `A great library is founded in ${c}${who ? ' by ' + who : ''}.`,
            lighthouse: () => `A lighthouse is raised over the harbour of ${c}.`,
            bridge: () => `${who ? who + ' bridges' : 'A great bridge spans'} the ${e.river ? e.river.name : 'river'} at ${c}.`,
            road: () => (e.to ? (who ? `${who} builds a road from ${c} to ${city(e.to)}.` : `A road is built from ${c} to ${city(e.to)}.`) : `Roads are paved out of ${c}.`),
            aqueduct: () => `An aqueduct brings mountain water to ${c}.`,
            observatory: () => `An observatory is built in ${c} to map the stars.`,
            tomb: () => (e.of && lit(e.of.culture) ? `${who || 'The court'} raises a great tomb in ${c} for ${e.of.name}${e.of.epithet ? ' ' + e.of.epithet : ''}.` : `A great tomb is raised in ${c}.`),
            canal: () => `A canal is dug from the ${e.river ? e.river.name : 'river'} at ${c}.`,
          }[e.kind])();
          break;
        }
        case 'drift': {
          const was = e.home ? nameAt(e.home, y)[1] : null, now = was ? applyShifts(e.to.rules, was) : null;
          s = `In ${pol(e.p)}, far from the old home of ${people(e.from)}, their speech has drifted into a tongue of its own: ${e.to.autonym}.`;
          if (was && now !== was) s += ` Where their forebears said ${was}, they say ${now}.`;
          break;
        }
        case 'abandon': s = `${city(e.city)} is abandoned.`; break;
      }
      e.text = sentence(s);
      e.k = e.city ? e.city.k : e.p ? e.p.capital.k : e.a ? e.a.capital.k : -1;
    }
  }

  // ------------------------------------------------------------------ a year, on the map
  // Which cities stand in a year, who holds them and how many live there.
  function at(A, year) {
    const step = C.clamp(Math.floor(year / A.STEP), 0, A.STEPS);
    const out = [], alive = new Map();
    for (const ct of A.cities) {
      if (ct.founded > year || (ct.ended != null && ct.ended <= year)) continue;
      const n = nameAt(ct, year), p = ownerAt(A, ct, year);
      const pop = ct.pops[step] || ct.pops[Math.max(0, step - 1)] || 300;
      out.push({ ct, p, pop, name: n[1], gloss: n[2] });
      const a = alive.get(p) || { p, n: 0, pop: 0 };
      a.n++; a.pop += pop; alive.set(p, a);
    }
    for (const x of out) x.capital = capitalAt(A, x.p, year) === x.ct;
    const states = [...alive.values()].map(a => ({ ...a, kind: kindAt(a.p, year), capital: capitalAt(A, a.p, year) })).sort((a, b) => b.pop - a.pop);
    return { year, cities: out, states };
  }

  // Each city claims the land it can reach, the bigger the farther; the nearest claim wins.
  function territory(A, snap) {
    const G = A.G, { N, NB, isLand, cost, stepLen } = G;
    const owner = new Int32Array(N).fill(-1), via = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e9);
    const heap = new Heap(8192);
    const reach = snap.cities.map(c => (2.6 + 2.3 * Math.log10(1 + c.pop / 300)) * (c.capital ? 1.25 : 1) * (1 + 0.06 * c.ct.culture.tech));
    snap.cities.forEach((c, i) => { const k = c.ct.k; if (dist[k] > 0) { dist[k] = 0; via[k] = i; heap.push(0, k); } });
    while (heap.n) {
      const k = heap.pop(), dk = heap.key;
      if (dk > dist[k]) continue;
      const i = via[k], r = reach[i];
      for (let d = 0; d < 8; d++) {
        const n = NB[k * 8 + d];
        if (!isLand[n]) continue;
        const nd = dk + stepLen(k, d) * (cost[k] + cost[n]) * 0.5 / r;
        if (nd > 1 || nd >= dist[n]) continue;
        dist[n] = nd; via[n] = i; heap.push(nd, n);
      }
    }
    for (let k = 0; k < N; k++) if (via[k] >= 0) owner[k] = snap.cities[via[k]].p.id;
    return { owner, via };
  }

  // Paint a year's states into an RGBA buffer the size of a texture: soft fills, darker borders.
  function hslRgb(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  function paint(A, terr, w, h, out, opts) {
    opts = opts || {};
    const colorOf = opts.colorOf || defaultColor, hi = opts.hi == null ? -2 : opts.hi;
    const { W, H, isLand } = A.G, own = terr.owner;
    const cols = new Map();
    const col = id => { let c = cols.get(id); if (!c) { c = colorOf(A.polities[id]); cols.set(id, c); } return c; };
    const pix = new Int32Array(w * h), land = new Uint8Array(w * h);
    const WP = warpGrid(A, w, h), WU = WP.u, WV = WP.v, K0 = WP.k0;
    for (let t = 0; t < w * h; t++) {
      const isL = land[t] = isLand[K0[t]];
      if (!isL) { pix[t] = -1; continue; }
      // sample the owners a little off true, so borders wander instead of stepping along the grid
      const u = WU[t], v = WV[t];
      const i0f = Math.floor(u), fx = u - i0f, j0 = v < 0 ? 0 : v >= H - 1 ? H - 1 : Math.floor(v), j1 = j0 < H - 1 ? j0 + 1 : j0;
      const fy = v - j0 < 0 ? 0 : v - j0 > 1 ? 1 : v - j0;
      const i0 = ((i0f % W) + W) % W, i1 = i0 + 1 === W ? 0 : i0 + 1;
      const a = own[j0 * W + i0], b = own[j0 * W + i1], c = own[j1 * W + i0], d = own[j1 * W + i1];
      let best = a;
      if (!(a === b && a === c && a === d)) {
        const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
        const sa = wa + (b === a ? wb : 0) + (c === a ? wc : 0) + (d === a ? wd : 0);
        const sb = wb + (a === b ? wa : 0) + (c === b ? wc : 0) + (d === b ? wd : 0);
        const sc = wc + (a === c ? wa : 0) + (b === c ? wb : 0) + (d === c ? wd : 0);
        const sd = wd + (a === d ? wa : 0) + (b === d ? wb : 0) + (c === d ? wc : 0);
        let bw = sa;
        if (sb > bw) { bw = sb; best = b; }
        if (sc > bw) { bw = sc; best = c; }
        if (sd > bw) { best = d; }
      }
      // near a coast the wobble may read the sea: then the cell itself decides
      pix[t] = best >= 0 ? best : own[K0[t]];
    }
    // a border runs between two states, or between a state and land no one holds; never along a coast
    let lastO = -9, cr = 0, cg = 0, cb = 0;
    for (let y = 0; y < h; y++) {
      const row = y * w, up = y > 0 ? -w : 0, dn = y < h - 1 ? w : 0;
      for (let x = 0; x < w; x++) {
        const i = row + x, o = pix[i], q = i * 4;
        if (o < 0) { out[q] = out[q + 1] = out[q + 2] = out[q + 3] = 0; continue; }
        const nr = row + (x + 1 === w ? 0 : x + 1), nl = row + (x === 0 ? w - 1 : x - 1), nu = i + up, nd = i + dn;
        const edge = (pix[nr] !== o && (pix[nr] >= 0 || land[nr])) || (pix[nl] !== o && (pix[nl] >= 0 || land[nl])) ||
          (pix[nu] !== o && (pix[nu] >= 0 || land[nu])) || (pix[nd] !== o && (pix[nd] >= 0 || land[nd]));
        if (o !== lastO) { const c3 = col(o); cr = c3[0]; cg = c3[1]; cb = c3[2]; lastO = o; }
        const lit = o === hi;
        if (edge) { out[q] = cr * 0.38; out[q + 1] = cg * 0.38; out[q + 2] = cb * 0.38; out[q + 3] = lit ? 250 : 235; }
        else { out[q] = cr; out[q + 1] = cg; out[q + 2] = cb; out[q + 3] = lit ? 200 : hi >= 0 ? 95 : 150; }
      }
    }
    // spill each state's colour a little way out to sea, for a renderer that cuts it back to a finer coastline
    if (opts.spill) {
      const coast = WP.coast;           // sea texels within two of land, nearest first
      for (let pass = 0; pass < 2; pass++) {
        for (let n = 0; n < coast.length; n++) {
          const i = coast[n];
          if (pix[i] >= 0 || (WP.ring[n] !== pass)) continue;
          const y = (i / w) | 0, x = i - y * w;
          const nbs = [y * w + (x + 1) % w, y * w + (x + w - 1) % w, y > 0 ? i - w : i, y < h - 1 ? i + w : i];
          for (let m = 0; m < 4; m++) {
            const j = nbs[m];
            if (pix[j] < 0 || (pass === 1 && WP.ringAt[j] === 2)) continue;
            const o = pix[i] = pix[j], c3 = col(o), q = i * 4;
            out[q] = c3[0]; out[q + 1] = c3[1]; out[q + 2] = c3[2]; out[q + 3] = o === hi ? 200 : hi >= 0 ? 95 : 150;
            break;
          }
        }
      }
    }
    if (opts.premul) {
      const pm = opts.premul;
      for (let q = 0; q < out.length; q += 4) {
        const a = out[q + 3] / 255;
        pm[q] = out[q] * a; pm[q + 1] = out[q + 1] * a; pm[q + 2] = out[q + 2] * a; pm[q + 3] = out[q + 3];
      }
    }
  }
  const defaultColor = p => hslRgb(p.hsl[0], p.hsl[1], p.hsl[2]);

  // Where each texel of a w×h map reads the cell grid: a smooth two-octave wobble of up to about
  // a cell and a half, the same for every year of one world.
  function warpGrid(A, w, h) {
    if (A._warp && A._warp.w === w) return A._warp;
    const { W, H } = A.G, r = C.rng('borders:' + A.seed);
    const lattice = (gw, gh) => { const a = new Float32Array(gw * gh); for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; return { a, gw, gh }; };
    const sample = (L, x, y) => {
      let x0 = Math.floor(x), y0 = Math.floor(y);
      const fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      x0 = ((x0 % L.gw) + L.gw) % L.gw;
      const x1 = (x0 + 1) % L.gw, ya = C.clamp(y0, 0, L.gh - 1), yb = C.clamp(y0 + 1, 0, L.gh - 1), a = L.a;
      return (a[ya * L.gw + x0] * (1 - sx) + a[ya * L.gw + x1] * sx) * (1 - sy) + (a[yb * L.gw + x0] * (1 - sx) + a[yb * L.gw + x1] * sx) * sy;
    };
    const big = [lattice(W / 4, H / 4 + 2), lattice(W / 4, H / 4 + 2)], fine = [lattice(W, H + 2), lattice(W, H + 2)];
    const U = new Float32Array(w * h), V = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h * H - 0.5;
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w * W - 0.5, t = y * w + x;
        U[t] = u + 1.1 * sample(big[0], u / 4, v / 4) + 0.38 * sample(fine[0], u, v);
        V[t] = v + 1.1 * sample(big[1], u / 4, v / 4) + 0.38 * sample(fine[1], u, v);
      }
    }
    // each texel's own cell, and the sea texels one and two steps out from the land, for the spill
    const K0 = new Int32Array(w * h), isLand = A.G.isLand, L = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const v0 = C.clamp(Math.round((y + 0.5) / h * H - 0.5), 0, H - 1);
      for (let x = 0; x < w; x++) { const u0 = Math.round((x + 0.5) / w * W - 0.5); K0[y * w + x] = v0 * W + ((u0 % W) + W) % W; L[y * w + x] = isLand[K0[y * w + x]]; }
    }
    const ringAt = new Uint8Array(w * h), coast = [], ring = [];
    for (let pass = 1; pass <= 2; pass++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (L[i] || ringAt[i]) continue;
        const nbs = [y * w + (x + 1) % w, y * w + (x + w - 1) % w, y > 0 ? i - w : i, y < h - 1 ? i + w : i];
        if (nbs.some(j => (pass === 1 ? L[j] : ringAt[j] === 1))) { ringAt[i] = pass; coast.push(i); ring.push(pass - 1); }
      }
    }
    return (A._warp = { w, u: U, v: V, k0: K0, coast: Int32Array.from(coast), ring: Uint8Array.from(ring), ringAt });
  }

  // where each state's land lies, and how much of it: for placing its name on the map
  function centres(A, terr) {
    const { X, Y, Z, W, AREA } = A.world, own = terr.owner, acc = new Map();
    for (let k = 0; k < own.length; k++) {
      const o = own[k];
      if (o < 0) continue;
      let a = acc.get(o);
      if (!a) acc.set(o, (a = { x: 0, y: 0, z: 0, n: 0, area: 0 }));
      const w = AREA[(k / W) | 0];
      a.x += X[k] * w; a.y += Y[k] * w; a.z += Z[k] * w; a.n++; a.area += w;
    }
    // the state's own cell nearest that centre, so a name never lands in another's land or the sea
    for (const a of acc.values()) { const l = Math.hypot(a.x, a.y, a.z) || 1; a.x /= l; a.y /= l; a.z /= l; a.best = -1; a.bd = -2; }
    for (let k = 0; k < own.length; k++) {
      const o = own[k];
      if (o < 0) continue;
      const a = acc.get(o), d = X[k] * a.x + Y[k] * a.y + Z[k] * a.z;
      if (d > a.bd) { a.bd = d; a.best = k; }
    }
    const out = new Map();
    for (const [o, a] of acc) {
      const k = a.best;
      out.set(o, { lat: A.world.LAT[(k / W) | 0] / DEG, lon: ((k % W) + 0.5) / W * 360 - 180, cells: a.n, area: a.area, k });
    }
    return out;
  }

  // a people's own word for a plain thing. A daughter tongue has its mother's word, worn down.
  function wordFor(c, thing) {
    const w = c.parent ? applyShifts(c.rules, wordFor(c.parent, thing)) : c.lang.lex[thing] || (c.lang.lex[thing] = c.lang.word(1, 2));
    return w.toLowerCase();
  }

  window.Annals = { simulate, at, territory, paint, centres, warpGrid, wordFor, colorOf: defaultColor, hslRgb, applyShifts, knows, kindAt, nameAt, cultureAt, ownerAt, capitalAt, rulerAt, STEP, END };
})();
