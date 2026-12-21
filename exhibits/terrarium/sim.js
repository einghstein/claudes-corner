/* Terrarium — simulation core. No DOM; exposes window.Terrarium.
   Creatures carry a genome (body traits + the weights of a small neural network).
   They sense food, strangers, kin, meat and walls, decide how to turn, move and bite,
   pay energy to live, and reproduce with mutation. Lineages that drift far enough from
   their founder become new species. */
(function () {
  'use strict';
  const C = window.Corner;

  // ------------------------------------------------------------------ brain shape
  const INPUTS = ['bias', 'energy', 'grass left', 'grass right', 'grass ahead', 'grass here',
    'stranger side', 'stranger ahead', 'stranger near', 'stranger bigger', 'stranger hunts',
    'kin side', 'kin near', 'meat side', 'meat near', 'wall ahead', 'pulse', 'memory', 'hurt'];
  const OUTPUTS = ['turn', 'thrust', 'bite', 'memory'];
  const N_IN = INPUTS.length, N_HID = 10, N_OUT = OUTPUTS.length;
  const W_IH = N_IN * N_HID;
  const N_W = W_IH + (N_HID + 1) * N_OUT;
  const wi = (h, i) => h * N_IN + i;                // input i  -> hidden h
  const wo = (o, h) => W_IH + o * (N_HID + 1) + h;  // hidden h -> output o (h = N_HID is bias)
  const I = {};
  INPUTS.forEach((n, i) => { I[n] = i; });

  // ------------------------------------------------------------------ genome
  const TRAITS = {
    size:  [3, 11],
    speed: [0.6, 3.4],
    sense: [25, 140],
    diet:  [0, 1],      // 0 = eats plants, 1 = eats meat
    hue:   [0, 360],    // neutral marker gene (colour); drifts freely
    repro: [0.45, 0.92],// energy fraction at which it reproduces
    share: [0.2, 0.6],  // fraction of energy handed to the child
    mut:   [0.02, 0.3], // its own mutation rate (evolves too)
    pulse: [0.2, 3],    // frequency of its internal oscillator
  };
  const TK = Object.keys(TRAITS);

  const DEFAULTS = {
    W: 1000, H: 640,
    maxPop: 900, minPop: 6,
    cell: 8,              // grass cell size
    grassGrow: 0.0045,    // logistic regrowth rate
    grassEnergy: 12,      // energy in one full cell of grass
    grazeRate: 0.07,      // biomass a size-5 grazer can crop per tick
    stubble: 0.06,        // grazing never takes a cell below this: roots regrow
    birthCost: 0.1,       // energy lost (fraction of max) every time a creature breeds
    seasonLen: 3600, seasonAmp: 0.55,
    abundance: 1, mutScale: 1,
    speciesDist: 0.3,
    bite: 3, meatDecay: 0.02,
    cover: 6,             // how well lush grass hides a still creature from strangers
    satiety: 0.9,         // hunters stop biting above this fraction of their energy
    maturity: 60,         // ticks before anything can breed...
    maturityPerSize: 30,  // ...plus this much per unit of body size
    hunterMaturity: 0,    // extra ticks before a meat-eater can breed (x diet)
    initEnergy: 0.6,      // founders start with this fraction of their energy
    initGrass: 0.75,      // starting grass as a fraction of what the soil holds
    immigration: true,
    start: 'mixed', // 'mixed' (grazers + hunters with simple instincts) | 'random' (random brains)
  };

  function randomBrain(rnd, sigma) {
    const w = new Float32Array(N_W);
    for (let i = 0; i < N_W; i++) w[i] = rnd.normal(0, sigma);
    return w;
  }

  // Simple instincts so a fresh terrarium is alive from the first second;
  // everything else is noise for evolution to work with.
  function grazerBrain(rnd) {
    const w = randomBrain(rnd, 0.25);
    w[wi(0, I['grass left'])] = 3; w[wi(0, I['grass right'])] = -3; w[wo(0, 0)] = 2.4; // steer toward lusher grass
    w[wi(1, I.bias)] = 1.4; w[wi(1, I['grass here'])] = -2.2; w[wo(1, 1)] = 1.6;      // slow down to eat
    w[wi(2, I['wall ahead'])] = 3;     w[wo(0, 2)] = 1.8;   // turn away from glass
    w[wi(3, I['stranger side'])] = -2.5; w[wo(0, 3)] = 1.0; // shy of strangers
    return w;
  }
  function hunterBrain(rnd) {
    const w = randomBrain(rnd, 0.25);
    w[wi(0, I['stranger side'])] = 3;  w[wo(0, 0)] = 2.4;   // steer toward prey
    w[wi(1, I.bias)] = 0.8; w[wi(1, I['stranger ahead'])] = 1.5; w[wo(1, 1)] = 1.4; // chase
    w[wi(2, I['wall ahead'])] = 3;     w[wo(0, 2)] = 1.8;
    w[wi(4, I['stranger near'])] = 3; w[wi(4, I.bias)] = -1; w[wo(2, 4)] = 2.5; w[wo(2, N_HID)] = -0.3; // bite when close
    w[wi(5, I['meat side'])] = 2.5;    w[wo(0, 5)] = 1.5;   // scavenge
    return w;
  }

  function makeGenome(rnd, kind, hue) {
    const g = {};
    if (kind === 'random') {
      for (const k of TK) { const [lo, hi] = TRAITS[k]; g[k] = rnd.float(lo, hi); }
      g.mut = rnd.float(0.05, 0.12);
      g.w = randomBrain(rnd, 1);
    } else if (kind === 'hunter') {
      g.size = rnd.float(6, 8); g.speed = rnd.float(2.4, 2.9); g.sense = rnd.float(90, 120);
      g.diet = rnd.float(0.8, 0.95); g.repro = 0.7; g.share = 0.4; g.mut = 0.08; g.pulse = rnd.float(0.5, 2);
      g.w = hunterBrain(rnd);
    } else {
      g.size = rnd.float(4, 6); g.speed = rnd.float(1.6, 2.2); g.sense = rnd.float(55, 85);
      g.diet = rnd.float(0, 0.08); g.repro = 0.65; g.share = 0.4; g.mut = 0.08; g.pulse = rnd.float(0.5, 2);
      g.w = grazerBrain(rnd);
    }
    g.hue = hue != null ? C.wrap(hue + rnd.normal(0, 5), 360) : rnd.float(0, 360);
    return g;
  }

  function mutate(g, rnd, scale) {
    const m = g.mut * scale;
    const c = {};
    for (const k of TK) {
      const [lo, hi] = TRAITS[k];
      if (k === 'hue') c.hue = C.wrap(g.hue + rnd.normal(0, 40 * m), 360);
      else if (k === 'mut') c.mut = C.clamp(g.mut * Math.exp(rnd.normal(0, 0.12 * scale)), lo, hi);
      else c[k] = rnd() < 0.6 ? C.clamp(g[k] + rnd.normal(0, (hi - lo) * m * 0.35), lo, hi) : g[k];
    }
    const w = new Float32Array(g.w);
    const pm = Math.min(0.5, m * 0.4);
    for (let i = 0; i < N_W; i++) if (rnd() < pm) w[i] = C.clamp(w[i] + rnd.normal(0, 0.5), -6, 6);
    c.w = w;
    return c;
  }

  function traits(g) { const t = {}; for (const k of TK) t[k] = g[k]; return t; }

  // distance in normalised trait space (diet counts double)
  function traitDist(a, b) {
    const n = k => (a[k] - b[k]) / (TRAITS[k][1] - TRAITS[k][0]);
    let dh = Math.abs(a.hue - b.hue); if (dh > 180) dh = 360 - dh; dh /= 180;
    const ds = n('size'), dv = n('speed'), dr = n('sense'), dd = n('diet') * 2;
    return Math.sqrt(ds * ds + dv * dv + dr * dr + dd * dd + dh * dh);
  }

  function think(c) {
    const w = c.g.w, inp = c.inp, hid = c.hid, out = c.out;
    for (let h = 0; h < N_HID; h++) {
      let s = 0;
      const b = h * N_IN;
      for (let i = 0; i < N_IN; i++) s += w[b + i] * inp[i];
      hid[h] = Math.tanh(s);
    }
    for (let o = 0; o < N_OUT; o++) {
      const b = W_IH + o * (N_HID + 1);
      let s = w[b + N_HID];
      for (let h = 0; h < N_HID; h++) s += w[b + h] * hid[h];
      out[o] = Math.tanh(s);
    }
  }

  // ------------------------------------------------------------------ spatial hash
  class Grid {
    constructor(w, h, cell) {
      this.cell = cell;
      this.gw = Math.ceil(w / cell); this.gh = Math.ceil(h / cell);
      const n = this.gw * this.gh;
      this.start = new Int32Array(n + 1);
      this.fill = new Int32Array(n);
      this.items = new Int32Array(256);
      this.cellOf = new Int32Array(256);
      this.list = [];
      this.d2 = 0;
    }
    build(list) {
      const n = list.length, gw = this.gw, gh = this.gh, cs = this.cell, start = this.start;
      if (this.items.length < n) { this.items = new Int32Array(n * 2); this.cellOf = new Int32Array(n * 2); }
      start.fill(0);
      for (let i = 0; i < n; i++) {
        const o = list[i];
        let cx = (o.x / cs) | 0, cy = (o.y / cs) | 0;
        if (cx < 0) cx = 0; else if (cx >= gw) cx = gw - 1;
        if (cy < 0) cy = 0; else if (cy >= gh) cy = gh - 1;
        const c = cy * gw + cx;
        this.cellOf[i] = c;
        start[c + 1]++;
      }
      for (let c = 0; c < gw * gh; c++) start[c + 1] += start[c];
      this.fill.set(start.subarray(0, gw * gh));
      for (let i = 0; i < n; i++) this.items[this.fill[this.cellOf[i]]++] = i;
      this.list = list;
    }
    // Nearest living item within R, scanning rings outward and stopping early.
    nearest(x, y, R) {
      const cs = this.cell, gw = this.gw, gh = this.gh, list = this.list, items = this.items, start = this.start;
      let cx = (x / cs) | 0, cy = (y / cs) | 0;
      if (cx < 0) cx = 0; else if (cx >= gw) cx = gw - 1;
      if (cy < 0) cy = 0; else if (cy >= gh) cy = gh - 1;
      const K = Math.ceil(R / cs);
      let best = -1, bd = R * R;
      for (let k = 0; k <= K; k++) {
        for (let yy = cy - k; yy <= cy + k; yy++) {
          if (yy < 0 || yy >= gh) continue;
          const edge = yy === cy - k || yy === cy + k;
          const step = edge || k === 0 ? 1 : 2 * k;
          for (let xx = cx - k; xx <= cx + k; xx += step) {
            if (xx < 0 || xx >= gw) continue;
            const c = yy * gw + xx;
            for (let q = start[c], e = start[c + 1]; q < e; q++) {
              const i = items[q], o = list[i];
              if (!o.alive) continue;
              const dx = o.x - x, dy = o.y - y, d = dx * dx + dy * dy;
              if (d < bd) { bd = d; best = i; }
            }
          }
        }
        if (best >= 0 && bd <= (k * cs) * (k * cs)) break;
      }
      this.d2 = bd;
      return best;
    }
    // Nearest creature of another species (S) and of the same species (K).
    nearestTwo(self, R) {
      const cs = this.cell, gw = this.gw, gh = this.gh, list = this.list, items = this.items, start = this.start;
      const x = self.x, y = self.y, sp = self.sp;
      // hunters' eyes face forward; grazers see all around
      const cone = self.g.diet > 0.5, ca = Math.cos(self.a), sa = Math.sin(self.a);
      let cx = (x / cs) | 0, cy = (y / cs) | 0;
      if (cx < 0) cx = 0; else if (cx >= gw) cx = gw - 1;
      if (cy < 0) cy = 0; else if (cy >= gh) cy = gh - 1;
      const K = Math.ceil(R / cs);
      let bS = null, dS = R * R, bK = null, dK = R * R;
      for (let k = 0; k <= K; k++) {
        for (let yy = cy - k; yy <= cy + k; yy++) {
          if (yy < 0 || yy >= gh) continue;
          const edge = yy === cy - k || yy === cy + k;
          const step = edge || k === 0 ? 1 : 2 * k;
          for (let xx = cx - k; xx <= cx + k; xx += step) {
            if (xx < 0 || xx >= gw) continue;
            const c = yy * gw + xx;
            for (let q = start[c], e = start[c + 1]; q < e; q++) {
              const o = list[items[q]];
              if (o === self || !o.alive) continue;
              const dx = o.x - x, dy = o.y - y, d = dx * dx + dy * dy;
              if (o.sp === sp) { if (d < dK) { dK = d; bK = o; } }
              else {
                const dh = d * o.hide;
                if (dh < dS && (!cone || dx * ca + dy * sa > 0.25 * Math.sqrt(d))) { dS = dh; bS = o; }
              }
            }
          }
        }
        const lim = (k * cs) * (k * cs);
        if (bS && bK && dS <= lim && dK <= lim) break;
      }
      this.bestS = bS; this.dS = dS; this.bestK = bK; this.dK = dK;
    }
    // indices of items within R (no ordering); returns count written into out
    query(x, y, R, out) {
      const cs = this.cell, gw = this.gw, gh = this.gh, items = this.items, start = this.start;
      const x0 = Math.max(0, ((x - R) / cs) | 0), x1 = Math.min(gw - 1, ((x + R) / cs) | 0);
      const y0 = Math.max(0, ((y - R) / cs) | 0), y1 = Math.min(gh - 1, ((y + R) / cs) | 0);
      let n = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const c = yy * gw + xx;
        for (let q = start[c], e = start[c + 1]; q < e && n < out.length; q++) out[n++] = items[q];
      }
      return n;
    }
  }

  function compact(arr) {
    let j = 0;
    for (let i = 0; i < arr.length; i++) { const o = arr[i]; if (o.alive) arr[j++] = o; }
    arr.length = j;
  }

  // ------------------------------------------------------------------ names
  const ONSET = ['b', 'br', 'c', 'ch', 'd', 'dr', 'f', 'g', 'gl', 'h', 'k', 'l', 'm', 'n', 'p', 'pl', 'qu', 'r', 's', 'sk', 'st', 't', 'th', 'tr', 'v', 'z'];
  const VOW = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'i', 'o', 'ae', 'ia', 'io', 'ou'];
  const CODA = ['', '', '', 'n', 'r', 'l', 's', 'm', 'x', 'th'];
  const SUFFIX = ['us', 'a', 'ix', 'on', 'ia', 'um', 'is', 'or', 'yx', 'el', 'ae', 'ina'];

  // ------------------------------------------------------------------ world
  class World {
    constructor(seed, opts) {
      this.P = Object.assign({}, DEFAULTS, opts || {});
      const P = this.P;
      this.seed = seed;
      this.rnd = C.rng(seed);
      this.nameRnd = this.rnd.fork('names');
      this.noise = C.makeNoise(this.rnd.int(0, 2147483647));
      this.tick = 0;
      this.creatures = []; this.meat = [];
      this.nextId = 1; this.nextSp = 1;
      this.species = new Map();
      this.usedNames = new Set();
      this.history = []; this.histEvery = 20;
      this.events = [];
      this.maxGen = 0; this.births = 0; this.deaths = 0;
      this.gridC = new Grid(P.W, P.H, 32);
      this.gridM = new Grid(P.W, P.H, 32);
      this.qbuf = new Int32Array(512);
      // grass field: one biomass value per cell, capped by the soil's fertility
      this.fcell = P.cell;
      this.fw = Math.ceil(P.W / this.fcell); this.fh = Math.ceil(P.H / this.fcell);
      this.fert = new Float32Array(this.fw * this.fh);
      this.grass = new Float32Array(this.fw * this.fh);
      this.updateFertility();
      for (let i = 0; i < this.grass.length; i++) this.grass[i] = this.cap(i) * C.clamp(P.initGrass + this.rnd.float(-0.25, 0.25), 0, 1);
      this.seedPopulation(P.start);
      this.census();
    }

    // ---- environment
    seasonPhase() { return (this.tick % this.P.seasonLen) / this.P.seasonLen; }
    seasonMult() { return 1 + this.P.seasonAmp * Math.sin(C.TAU * (this.seasonPhase() - 0.125)); }
    seasonName() { return ['spring', 'summer', 'autumn', 'winter'][Math.floor(this.seasonPhase() * 4)]; }
    get day() { return Math.floor(this.tick / 100); }
    get year() { return Math.floor(this.tick / this.P.seasonLen) + 1; }

    updateFertility() {
      const { fw, fh, fcell, fert, noise } = this;
      const z = this.tick * 0.00006;
      for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
        const x = (i + 0.5) * fcell, y = (j + 0.5) * fcell;
        const n = noise.noise3(x * 0.0035, y * 0.0035, z) * 0.65 + noise.noise3(x * 0.009, y * 0.009, z * 1.7 + 9) * 0.35;
        fert[j * fw + i] = C.clamp(0.5 + n * 0.85, 0.04, 1);
      }
    }
    cap(i) { return 0.15 + 0.85 * this.fert[i] * this.P.abundance; }  // most grass a cell can hold
    cellAt(x, y) {
      let i = (x / this.fcell) | 0, j = (y / this.fcell) | 0;
      if (i < 0) i = 0; else if (i >= this.fw) i = this.fw - 1;
      if (j < 0) j = 0; else if (j >= this.fh) j = this.fh - 1;
      return j * this.fw + i;
    }
    grassAt(x, y) { return this.grass[this.cellAt(x, y)]; }
    totalGrass() { let s = 0; const g = this.grass; for (let i = 0; i < g.length; i++) s += g[i]; return s; }
    // a hand scatters seed: grass springs up lush in a circle
    dropFood(x, y, radius) {
      radius = radius || 40;
      const fc = this.fcell, r2 = radius * radius;
      for (let j = Math.max(0, ((y - radius) / fc) | 0); j <= Math.min(this.fh - 1, ((y + radius) / fc) | 0); j++)
        for (let i = Math.max(0, ((x - radius) / fc) | 0); i <= Math.min(this.fw - 1, ((x + radius) / fc) | 0); i++) {
          const dx = (i + 0.5) * fc - x, dy = (j + 0.5) * fc - y;
          if (dx * dx + dy * dy < r2) { const k = j * this.fw + i; this.grass[k] = Math.max(this.grass[k], 1.1); }
        }
    }

    // ---- species
    makeName() {
      const r = this.nameRnd;
      for (let tries = 0; tries < 20; tries++) {
        let s = r.pick(ONSET) + r.pick(VOW);
        if (r() < 0.55) s += r.pick(ONSET) + r.pick(VOW);
        s += r.pick(CODA);
        if (r() < 0.6) s += r.pick(SUFFIX);
        s = s.replace(/([aeiou])\1+/g, '$1');
        if (s.length < 4 || s.length > 10) continue;
        const name = s[0].toUpperCase() + s.slice(1);
        if (!this.usedNames.has(name)) { this.usedNames.add(name); return name; }
      }
      return 'Species ' + this.nextSp;
    }
    newSpecies(g, parentId) {
      const id = this.nextSp++;
      const S = { id, name: this.makeName(), hue: g.hue, founder: traits(g), parent: parentId || 0,
        born: this.tick, died: null, count: 0, peak: 0, notable: false };
      this.species.set(id, S);
      return S;
    }

    // ---- creatures
    makeCreature(g, x, y, gen, sp) {
      const r = g.size;
      return {
        id: this.nextId++, g, x, y, a: this.rnd.float(0, C.TAU), v: 0,
        r, eMax: 3.6 * r * r, e: 0, age: 0, gen, sp,
        maxAge: 1800 + 320 * r - 1200 * g.diet,
        mem: 0, hurt: 0, kids: 0, ate: 0, hide: 1, alive: true, bitT: -99, tgt: null, tgtD: 0, parent: 0,
        inp: new Float32Array(N_IN), hid: new Float32Array(N_HID), out: new Float32Array(N_OUT),
      };
    }
    addCreature(g, x, y, sp, efrac) {
      const c = this.makeCreature(g, x, y, 0, sp);
      c.e = c.eMax * (efrac == null ? this.P.initEnergy : efrac);
      c.age = this.rnd.int(0, 150);
      this.creatures.push(c);
      return c;
    }
    foundGroup(kind, n, x, y, spread, hue) {
      const rnd = this.rnd, P = this.P;
      const base = makeGenome(rnd, kind, hue);
      const S = this.newSpecies(base, 0);
      S.notable = true;
      for (let i = 0; i < n; i++) {
        const g = i === 0 ? base : mutate(base, rnd, 0.5);
        g.hue = C.wrap(base.hue + rnd.normal(0, 4), 360);
        const cx = C.clamp(x + rnd.normal(0, spread), 10, P.W - 10), cy = C.clamp(y + rnd.normal(0, spread), 10, P.H - 10);
        this.addCreature(g, cx, cy, S.id);
      }
      return S;
    }
    seedPopulation(mode) {
      const rnd = this.rnd, P = this.P;
      const h0 = rnd.float(0, 360);
      if (mode === 'random') {
        for (let k = 0; k < 5; k++) this.foundGroup('random', 26, rnd.float(100, P.W - 100), rnd.float(100, P.H - 100), 90, h0 + k * 72);
        this.log('Five random lineages were sealed in the glass. None of them knows how to eat yet.');
      } else {
        const hues = [h0, h0 + 120, h0 + 240];
        const a = this.foundGroup('grazer', 40, P.W * 0.22, P.H * 0.3, 80, hues[0]);
        const b = this.foundGroup('grazer', 40, P.W * 0.75, P.H * 0.35, 80, hues[1]);
        const c = this.foundGroup('grazer', 40, P.W * 0.5, P.H * 0.75, 80, hues[2]);
        const h = this.foundGroup('hunter', 4, P.W * 0.5, P.H * 0.45, 40, h0 + 60);
        this.log(`The terrarium was sealed with three grazing species (${a.name}, ${b.name}, ${c.name}) and a small band of hunters, ${h.name}.`);
      }
    }

    // the grassy place farthest from any hunter (out of a few random tries)
    quietSpot() {
      const P = this.P, rnd = this.rnd;
      let best = [P.W / 2, P.H / 2], bs = -1;
      for (let t = 0; t < 12; t++) {
        const x = rnd.float(60, P.W - 60), y = rnd.float(60, P.H - 60);
        let dmin = 1e9;
        for (const c of this.creatures) if (c.g.diet > 0.5) dmin = Math.min(dmin, C.dist2(x, y, c.x, c.y));
        const score = Math.sqrt(dmin) * (0.3 + this.grassAt(x, y));
        if (score > bs) { bs = score; best = [x, y]; }
      }
      return best;
    }

    // ---- simulation
    step() {
      const P = this.P, rnd = this.rnd;
      this.tick++;
      const sm = this.seasonMult();
      if (this.tick % 300 === 0) this.updateFertility();

      // grass regrows logistically toward what the soil can hold; winter slows it down
      const grass = this.grass, fert = this.fert, rate = P.grassGrow * sm;
      const ab = 0.85 * P.abundance;
      for (let i = 0; i < grass.length; i++) {
        const b = grass[i], K = 0.15 + ab * fert[i];
        if (b < K) grass[i] = b + rate * (b + 0.04) * (1 - b / K);
        else if (b > K) grass[i] = b - (b - K) * 0.002;
      }

      this.gridM.build(this.meat);
      this.gridC.build(this.creatures);
      // tall grass hides: to a stranger, a creature in lush grass seems farther away
      const crs = this.creatures;
      const cover = P.cover;
      for (let i = 0; i < crs.length; i++) {
        const c = crs[i], b = this.grass[this.cellAt(c.x, c.y)];
        const still = 1 - Math.min(1, c.v / 1.4);   // moving things catch the eye
        c.hide = 1 + cover * b * b * (0.3 + 0.7 * still);
      }

      const cs = this.creatures, len = cs.length;
      for (let i = 0; i < len; i++) if (cs[i].alive) this.act(cs[i]);

      let pop = 0;
      for (let i = 0; i < len; i++) if (cs[i].alive) pop++;
      for (let i = 0; i < len; i++) {
        const c = cs[i];
        if (!c.alive) continue;
        if (c.e <= 0 || c.age > c.maxAge) { this.kill(c); pop--; continue; }
        if (pop < P.maxPop && c.age > P.maturity + P.maturityPerSize * c.r + P.hunterMaturity * c.g.diet && c.e >= c.g.repro * c.eMax) { this.birth(c); pop++; }
      }
      const meat = this.meat;
      for (let i = 0; i < meat.length; i++) { const m = meat[i]; m.e -= P.meatDecay; if (m.e <= 0) m.alive = false; }

      compact(this.meat); compact(this.creatures);

      if (P.immigration && this.tick % 200 === 0) {
        let grazers = 0, hunters = 0;
        for (const c of this.creatures) { if (c.g.diet < 0.5) grazers++; else hunters++; }
        if (grazers < P.minPop && this.tick - (this.lastImmigrant || -1e9) >= 1200) {
          this.lastImmigrant = this.tick;
          const [x, y] = this.quietSpot();
          const S = this.foundGroup('grazer', 8, x, y, 30);
          this.log(`Wanderers slipped in through a crack in the lid: ${S.name}.`, S.id);
        } else if (hunters === 0 && grazers > 150 && this.tick % 2000 === 0) {
          const prey = this.creatures[rnd.int(0, this.creatures.length - 1)];
          const S = this.foundGroup('hunter', 5, prey.x, prey.y, 40);
          for (const c of this.creatures) if (c.sp === S.id) c.e = c.eMax * 0.85;
          this.log(`Hunters found their way in from outside: ${S.name}.`, S.id);
        }
      }
      if (this.tick % this.histEvery === 0) this.census();
    }

    act(c) {
      const P = this.P, g = c.g, inp = c.inp;
      const R = g.sense;
      const ca = Math.cos(c.a), sa = Math.sin(c.a);
      inp[0] = 1;
      inp[1] = c.e / c.eMax;

      // grass, felt with two antennae plus a longer look ahead
      const reach = Math.min(R * 0.4, 48) + c.r;
      const cl = Math.cos(c.a - 0.6), sl = Math.sin(c.a - 0.6), cr = Math.cos(c.a + 0.6), sr = Math.sin(c.a + 0.6);
      inp[2] = this.grassAt(c.x + cl * reach, c.y + sl * reach);
      inp[3] = this.grassAt(c.x + cr * reach, c.y + sr * reach);
      inp[4] = this.grassAt(c.x + ca * reach * 1.6, c.y + sa * reach * 1.6);
      const here = this.cellAt(c.x, c.y);
      inp[5] = this.grass[here];

      // other creatures
      this.gridC.nearestTwo(c, R);
      const s = this.gridC.bestS, kin = this.gridC.bestK;
      if (s) {
        const dx = s.x - c.x, dy = s.y - c.y, real = Math.sqrt(dx * dx + dy * dy) || 1;
        const prox = Math.max(0, 1 - Math.sqrt(this.gridC.dS) / R);
        inp[6] = (dy * ca - dx * sa) / real * prox; inp[7] = (dx * ca + dy * sa) / real * prox; inp[8] = prox;
        inp[9] = Math.tanh(2 * (s.r / c.r - 1)); inp[10] = s.g.diet * 2 - 1;
        c.tgt = s; c.tgtD = real;
      } else { inp[6] = inp[7] = inp[8] = inp[9] = inp[10] = 0; c.tgt = null; }
      if (kin) {
        const d = Math.sqrt(this.gridC.dK) || 1, prox = 1 - d / R;
        inp[11] = ((kin.y - c.y) * ca - (kin.x - c.x) * sa) / d * prox; inp[12] = prox;
      } else { inp[11] = inp[12] = 0; }

      // meat
      const k = this.gridM.nearest(c.x, c.y, R);
      if (k >= 0) {
        const m = this.meat[k], d = Math.sqrt(this.gridM.d2) || 1, prox = 1 - d / R;
        inp[13] = ((m.y - c.y) * ca - (m.x - c.x) * sa) / d * prox; inp[14] = prox;
      } else { inp[13] = inp[14] = 0; }

      // glass walls
      const tx = ca > 1e-6 ? (P.W - c.x) / ca : ca < -1e-6 ? -c.x / ca : 1e9;
      const ty = sa > 1e-6 ? (P.H - c.y) / sa : sa < -1e-6 ? -c.y / sa : 1e9;
      const t = Math.min(tx, ty);
      inp[15] = t < R ? 1 - t / R : 0;
      inp[16] = Math.sin(c.age * 0.05 * g.pulse);
      inp[17] = c.mem;
      inp[18] = c.hurt;

      think(c);
      const out = c.out;

      // move
      c.a += out[0] * 0.16 * Math.sqrt(5 / c.r);
      c.v += ((out[1] + 1) * 0.5 * g.speed - c.v) * 0.35;
      c.x += Math.cos(c.a) * c.v; c.y += Math.sin(c.a) * c.v;
      if (c.x < c.r) { c.x = c.r; c.a = Math.PI - c.a; } else if (c.x > P.W - c.r) { c.x = P.W - c.r; c.a = Math.PI - c.a; }
      if (c.y < c.r) { c.y = c.r; c.a = -c.a; } else if (c.y > P.H - c.r) { c.y = P.H - c.r; c.a = -c.a; }
      c.mem = out[3];
      c.hurt *= 0.92;
      c.age++;

      // the cost of living: body, movement, senses, brain
      const sz = c.r / 5;
      c.e -= 0.04 * sz * sz * (1 + 0.8 * g.diet) + 0.012 * c.v * c.v * sz * sz + 0.00025 * g.sense + 0.004;

      // specialists digest better than generalists
      const plantEff = Math.pow(1 - g.diet, 1.5), meatEff = Math.pow(g.diet, 1.5);
      // graze the cell underfoot
      if (g.diet < 0.7 && c.e < c.eMax) {
        const take = Math.min(this.grass[here] - P.stubble, P.grazeRate * sz * sz);
        if (take > 0) { this.grass[here] -= take; c.e += take * P.grassEnergy * plantEff; c.ate += take; }
      }
      // scavenge
      if (g.diet > 0.15 && c.e < c.eMax) {
        const buf = this.qbuf, reach2 = (c.r + 3) * (c.r + 3);
        const nq = this.gridM.query(c.x, c.y, c.r + 4, buf);
        for (let q = 0; q < nq; q++) {
          const m = this.meat[buf[q]];
          if (!m.alive) continue;
          const dx = m.x - c.x, dy = m.y - c.y;
          if (dx * dx + dy * dy < reach2) {
            const take = Math.min(m.e, 5);
            m.e -= take; c.e += take * meatEff * 0.7;
            if (m.e <= 0) m.alive = false;
          }
        }
      }
      // bite (a full stomach does not hunt)
      if (out[2] > 0 && c.e < P.satiety * c.eMax) {
        c.e -= 0.05 * sz;
        const tg = c.tgt;
        if (tg && g.diet > 0.15 && c.tgtD < c.r + tg.r + 1.5) {
          const dmg = P.bite * g.diet * sz;
          const real = Math.min(dmg, Math.max(0, tg.e));
          tg.e -= dmg; tg.hurt = 1;
          c.e += real * meatEff * 0.6;
          c.bitT = this.tick;
          if (tg.g.diet > 0.5) { c.e -= dmg * 0.6 * tg.g.diet * (tg.r / c.r); c.hurt = 1; } // hunters bite back
        }
      }
      if (c.e > c.eMax) c.e = c.eMax;
    }

    kill(c) {
      c.alive = false; c.diedAt = this.tick;
      this.deaths++;
      const e = 0.25 * c.eMax + Math.max(0, c.e);
      this.meat.push({ x: c.x, y: c.y, e, e0: e, alive: true });
    }

    birth(c) {
      const P = this.P, rnd = this.rnd;
      const g = mutate(c.g, rnd, P.mutScale);
      const ce = c.e * c.g.share;
      c.e -= ce + P.birthCost * c.eMax;
      const back = c.a + Math.PI + rnd.normal(0, 0.6);
      const x = C.clamp(c.x + Math.cos(back) * (c.r + g.size + 1), g.size, P.W - g.size);
      const y = C.clamp(c.y + Math.sin(back) * (c.r + g.size + 1), g.size, P.H - g.size);
      let sp = c.sp;
      const S = this.species.get(sp);
      if (!S || traitDist(g, S.founder) > P.speciesDist) {
        // founder effect: a new lineage gets a visibly different colour
        g.hue = C.wrap(g.hue + rnd.sign() * rnd.float(45, 90), 360);
        sp = this.newSpecies(g, sp).id;
      }
      const k = this.makeCreature(g, x, y, c.gen + 1, sp);
      k.e = Math.min(ce, k.eMax);
      k.parent = c.id;
      c.kids++;
      this.creatures.push(k);
      this.births++;
      if (k.gen > this.maxGen) this.maxGen = k.gen;
    }

    census() {
      const counts = new Map();
      let pop = 0, hunters = 0;
      for (const c of this.creatures) {
        if (!c.alive) continue;
        pop++;
        counts.set(c.sp, (counts.get(c.sp) || 0) + 1);
        if (c.g.diet > 0.5) hunters++;
      }
      for (const S of this.species.values()) {
        if (S.died != null) continue;
        const n = counts.get(S.id) || 0;
        S.count = n;
        if (n > S.peak) S.peak = n;
        if (!S.notable && n >= 8) {
          S.notable = true;
          const par = this.species.get(S.parent);
          this.log(`A new species, ${S.name}, has branched off from ${par ? par.name : 'an unknown line'}.`, S.id);
        }
        if (n === 0 && S.born < this.tick) {
          S.died = this.tick;
          if (S.notable) this.log(`${S.name} died out after ${Math.max(1, Math.round((this.tick - S.born) / 100))} days.`, S.id);
        }
      }
      this.history.push({ t: this.tick, pop, grass: this.totalGrass() / this.grass.length, hunters, counts: Array.from(counts) });
      if (this.history.length > 480) {
        this.history = this.history.filter((_, i) => i % 2 === 0);
        this.histEvery *= 2;
      }
    }

    log(text, sp) {
      this.events.push({ t: this.tick, text, sp: sp || 0 });
      if (this.events.length > 120) this.events.shift();
    }

    aliveSpecies() {
      const out = [];
      for (const S of this.species.values()) if (S.died == null && S.count > 0) out.push(S);
      return out.sort((a, b) => b.count - a.count);
    }

    // ---- user actions
    addAt(x, y, kind) {
      const rnd = this.rnd;
      const S = this.foundGroup(kind || 'grazer', kind === 'hunter' ? 2 : 4, x, y, 12);
      this.log(`A hand reached in and set down ${kind === 'hunter' ? 'hunters' : 'grazers'}: ${S.name}.`, S.id);
      return S;
    }
    pick(x, y, radius) {
      let best = null, bd = radius * radius;
      for (const c of this.creatures) {
        if (!c.alive) continue;
        const d = C.dist2(c.x, c.y, x, y) - c.r * c.r;
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    }
  }

  window.Terrarium = { World, DEFAULTS, TRAITS, INPUTS, OUTPUTS, N_IN, N_HID, N_OUT, N_W, W_IH, traitDist, think };
})();
