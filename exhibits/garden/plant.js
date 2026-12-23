/* Garden — plants: a genome, a botanical name, and growth.
   Growth is a side-view cut of the self-organizing tree model (Palubicki et al., 2009):
   every bud reads the light in a shadow grid that all the plants on the sill share; the
   light a branch gathers decides how much of the plant's resource reaches it (split at
   each fork by light and apical dominance, after Borchert and Honda); a bud that has
   gathered enough grows a metamer: an internode, its leaves and a new bud in each leaf's
   axil. Pruning, shade and neighbours change the shape without any extra rules. */
(function () {
  'use strict';
  const C = window.Corner;
  const DEG = Math.PI / 180, GOLDEN = 137.508 * DEG;

  // ---------------------------------------------------------------- the genome
  const GENES = ['vigor', 'inter', 'apical', 'angle', 'phyllo', 'upward', 'photo', 'droop', 'branchy',
    'leafSize', 'leafAspect', 'leafBase', 'leafTip', 'leafAngle', 'lobes', 'serrate', 'compound', 'leafHue', 'leafDark', 'marking', 'petiole',
    'petals', 'petalShape', 'flowerHue', 'flowerLight', 'flowerSize', 'inflo', 'flowerAge', 'eye',
    'wood', 'fruit', 'life'];

  function randomGenome(word) {
    word = String(word || C.seedWord()).trim().toLowerCase().slice(0, 40) || C.seedWord();
    const r = C.rng('genome:' + word), g = {};
    for (const k of GENES) g[k] = r();
    return { g, lineage: word, cultivar: null, gen: 1, id: word, parents: null };
  }
  // a cross takes each gene from one parent or a blend of both, and now and then a new twist
  function cross(a, b, r) {
    const g = {};
    for (const k of GENES) {
      const x = a.g[k], y = b.g[k];
      let v = r() < 0.7 ? (r() < 0.5 ? x : y) : C.lerp(x, y, r.float(0.3, 0.7));
      if (r() < 0.1) v += r.normal() * 0.08;
      g[k] = C.clamp(v, 0, 1);
    }
    return { g, lineage: a.lineage, cultivar: cultivarName(r), gen: Math.max(a.gen, b.gen) + 1, id: C.seedWord(r), parents: [fullName(a), fullName(b)] };
  }
  // seed a plant sets by itself: like its parent, never quite the same
  function selfed(a, r) {
    const g = {};
    for (const k of GENES) {
      let v = a.g[k];
      if (r() < 0.3) v += r.normal() * 0.05;
      g[k] = C.clamp(v, 0, 1);
    }
    return { g, lineage: a.lineage, cultivar: a.cultivar, gen: a.gen + 1, id: C.seedWord(r), parents: [fullName(a)] };
  }

  // flower colours run along a wheel of real flower colours, so blends look like flowers too
  const FLOWER = [[46, 24, 95], [48, 72, 85], [47, 92, 58], [30, 95, 57], [6, 80, 53], [348, 70, 43], [336, 76, 74], [312, 58, 54], [276, 52, 60], [226, 64, 62], [202, 72, 74]];
  const FLOWER_EP = ['alba', 'eburnea', 'lutea', 'aurantiaca', 'rubra', 'sanguinea', 'rosea', 'purpurea', 'violacea', 'caerulea', 'azurea'];
  const FLOWER_WORD = ['white', 'cream', 'yellow', 'orange', 'red', 'crimson', 'pink', 'magenta', 'violet', 'blue', 'pale blue'];
  function flowerColour(h, l) {
    const x = h * (FLOWER.length - 1), i = Math.min(FLOWER.length - 2, Math.floor(x)), f = x - i;
    const a = FLOWER[i], b = FLOWER[i + 1];
    let dh = b[0] - a[0];
    if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
    return { h: (a[0] + dh * f + 360) % 360, s: a[1] + (b[1] - a[1]) * f, l: C.clamp(a[2] + (b[2] - a[2]) * f + (l - 0.5) * 14, 28, 96), index: Math.round(x) };
  }
  const BERRY = [[356, 74, 46], [24, 88, 52], [232, 36, 26], [292, 38, 30], [52, 30, 88]];

  function traits(g) {
    const t = {};
    t.vigor = C.lerp(0.8, 1.3, g.vigor);
    t.inter = C.lerp(1.5, 3.6, g.inter);                       // cm per internode
    t.lambda = C.lerp(0.45, 0.66, g.apical);                    // apical dominance
    t.angle = C.lerp(26, 64, g.angle) * DEG;                    // how far side shoots lean out
    t.phyllo = g.phyllo < 0.38 ? 'alternate' : g.phyllo < 0.62 ? 'opposite' : 'spiral';
    t.up = C.lerp(0.06, 0.34, g.upward);                       // reaching up
    t.photo = C.lerp(0.06, 0.3, g.photo);                       // reaching for light
    t.trailing = g.droop > 0.86;                                // side shoots hang down
    t.branchy = C.lerp(0.6, 2.6, g.branchy * g.branchy);
    t.leafLen = C.lerp(2.4, 8.6, Math.pow(g.leafSize, 1.25));   // cm
    t.leafW = C.lerp(0.16, 0.86, g.leafAspect);                 // width over length
    t.leafBase = C.lerp(0.38, 1.45, g.leafBase);                // small: a rounded base
    t.leafTip = C.lerp(0.55, 1.7, g.leafTip);                   // big: a drawn-out tip
    t.leafAngle = C.lerp(40, 78, g.leafAngle) * DEG;
    t.leafDroop = C.lerp(0.05, 0.45, g.leafSize * 0.6 + g.droop * 0.4);
    t.lobes = g.lobes > 0.72 ? 1 + Math.floor((g.lobes - 0.72) / 0.28 * 2.99) : 0;
    t.lobeDepth = C.lerp(0.25, 0.55, g.serrate);
    t.teeth = g.serrate > 0.58 ? Math.round(C.lerp(7, 18, (g.serrate - 0.58) / 0.42)) : 0;
    t.compound = g.compound < 0.74 ? 'simple' : g.compound < 0.9 ? 'pinnate' : 'palmate';
    t.leaflets = t.compound === 'pinnate' ? 2 + Math.floor((g.compound - 0.74) / 0.16 * 2.99) : t.compound === 'palmate' ? 3 + Math.floor((g.compound - 0.9) / 0.1 * 3.99) : 1;
    if (t.compound !== 'simple') t.lobes = 0;
    t.leafHue = C.lerp(78, 150, g.leafHue);
    t.leafLight = C.lerp(24, 42, g.leafDark);
    t.marking = g.marking < 0.1 ? 'red' : g.marking > 0.91 ? 'variegated' : g.marking > 0.8 ? 'veined' : 'plain';
    t.petiole = C.lerp(0.06, 0.42, g.petiole);
    t.petals = 3 + Math.floor(g.petals * 5.99);
    t.double = g.petals > 0.93;
    t.petalShape = ['round', 'pointed', 'notched', 'fringed', 'round', 'pointed'][Math.min(5, Math.floor(g.petalShape * 6))];
    t.flower = flowerColour(g.flowerHue, g.flowerLight);
    t.flowerWord = FLOWER_WORD[t.flower.index];
    t.inflo = g.inflo < 0.4 ? 'solitary' : g.inflo < 0.62 ? 'axillary' : g.inflo < 0.84 ? 'spike' : 'umbel';
    t.flowerSize = C.lerp(1.6, 5.4, Math.pow(g.flowerSize, 1.2)) * (t.inflo === 'spike' ? 0.42 : t.inflo === 'umbel' ? 0.5 : t.inflo === 'axillary' ? 0.75 : 1);
    t.flowerAge = Math.round(C.lerp(30, 84, g.flowerAge));
    t.eye = g.eye < 0.42 ? [46, 90, 54] : g.eye < 0.64 ? [300, 30, 17] : g.eye < 0.84 ? [52, 40, 92] : [t.flower.h, t.flower.s, Math.max(18, t.flower.l - 30)];
    t.woody = g.wood > 0.64;
    t.fruit = g.fruit < 0.55 ? 'berry' : 'pod';
    t.berry = BERRY[Math.min(4, Math.floor(g.fruit / 0.55 * 5))];
    t.life = Math.round(t.woody ? C.lerp(420, 900, g.life) : C.lerp(170, 420, g.life));
    t.leafLife = t.woody ? 360 : Math.round(C.lerp(80, 150, g.life));
    return t;
  }

  // ---------------------------------------------------------------- names
  const ON = ['b', 'c', 'd', 'f', 'g', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'th', 'ph', 'ch', 'cl', 'pl', 'tr', 'br', 'st', 'h', 'sc', 'gl'];
  const NU = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'i', 'ae', 'y', 'au', 'o'];
  const MID = ['', '', 'l', 'r', 'n', 's', 'm', 'nth', 'st', 'rd', 'nd'];
  const LAST = ['l', 'r', 'n', 'm', 's', 't', 'th', 'nd', 'ph', 'v', 'c', 'ss', 'll', 'rr'];
  const ENDS = ['ia', 'ella', 'aria', 'ina', 'ula', 'iana', 'era', 'osa', 'anthe', 'opsis', 'ea', 'illa', 'ana', 'issa'];
  const genusCache = new Map();
  function genus(lineage) {
    let s = genusCache.get(lineage);
    if (s) return s;
    const r = C.rng('genus:' + lineage);
    s = '';
    const n = r() < 0.55 ? 2 : 1;
    for (let i = 0; i < n; i++) s += r.pick(ON) + r.pick(NU) + (i === n - 1 ? r.pick(LAST) : r.pick(MID));
    s += r.pick(ENDS);
    s = s.replace(/([aeiouy])\1+/g, '$1').replace(/([aeiouy]{2})[aeiouy]+/g, '$1');
    s = s.charAt(0).toUpperCase() + s.slice(1);
    genusCache.set(lineage, s);
    return s;
  }
  function epithet(t) {
    const c = [[FLOWER_EP[t.flower.index], 1.5]];
    if (t.trailing) c.push(['pendula', 3]);
    if (t.marking === 'variegated') c.push(['variegata', 3]);
    if (t.marking === 'red') c.push(['rubrifolia', 2.2]);
    if (t.double) c.push(['plena', 2.6]);
    if (t.compound === 'pinnate') c.push(['pinnata', 2]);
    if (t.compound === 'palmate') c.push(['digitata', 2]);
    if (t.lobes >= 2) c.push(['lobata', 1.8]);
    if (t.petalShape === 'fringed') c.push(['fimbriata', 2.1]);
    if (t.inflo === 'spike') c.push(['spicata', 1.6]);
    if (t.inflo === 'umbel') c.push(['umbellata', 1.6]);
    if (t.leafW < 0.26 && t.compound === 'simple') c.push(['angustifolia', 1.7]);
    if (t.leafW > 0.74 && t.compound === 'simple' && !t.lobes) c.push(['rotundifolia', 1.55]);
    if (t.leafLen > 7.4) c.push(['grandifolia', 1.65]);
    if (t.leafLen < 3) c.push(['parvifolia', 1.45]);
    if (t.petalShape === 'pointed' && t.petals >= 5) c.push(['stellata', 1.3]);
    if (t.woody) c.push(['fruticosa', 1.2]);
    c.sort((a, b) => b[1] - a[1]);
    return c[0][0];
  }
  const CV1 = ['Morning', 'Evening', 'Little', 'Old', 'Quiet', 'Copper', 'Silver', 'Paper', 'Lantern', 'Harbour', 'Winter', 'Summer', 'Northern', 'Velvet', 'Amber', 'Ink', 'Salt', 'Honey', 'Cloud', 'Moth', 'Kettle', 'Attic', 'Tide', 'Ember'];
  const CV2 = ['Song', 'Light', 'Lace', 'Bell', 'Star', 'Glow', 'Mist', 'Ribbon', 'Crown', 'Spark', 'Whisper', 'Promise', 'Dancer', 'Window', 'Comet', 'Thread', 'Kite', 'Lamp', 'Parade', 'Sleeper', 'Rain', 'Gift'];
  function cultivarName(r) {
    let a = r.pick(CV1), b = r.pick(CV2);
    if (a === 'Lantern' && b === 'Lamp') b = 'Song';
    return a + ' ' + b;
  }
  function fullName(genome) {
    const t = genome.t || traits(genome.g);
    return genus(genome.lineage) + ' ' + epithet(t) + (genome.cultivar ? ' ‘' + genome.cultivar + '’' : '');
  }
  // what a gardener would say about it, in a few words
  function describe(t) {
    const habit = t.trailing ? 'a trailing ' : t.woody ? 'a small shrubby ' : 'an upright ';
    const leaf = t.compound === 'pinnate' ? 'feathery leaves of paired leaflets' : t.compound === 'palmate' ? 'leaves spread like a hand'
      : t.lobes >= 2 ? 'deeply lobed leaves' : t.leafW < 0.28 ? 'narrow leaves' : t.leafW > 0.72 ? 'round leaves' : 'pointed oval leaves';
    const fl = t.inflo === 'spike' ? `spikes of small ${t.flowerWord} flowers` : t.inflo === 'umbel' ? `clusters of ${t.flowerWord} flowers`
      : t.inflo === 'axillary' ? `${t.flowerWord} flowers along its stems` : `${t.double ? 'double ' : ''}${t.flowerWord} flowers at the tips`;
    return `${habit}plant with ${leaf}${t.marking === 'variegated' ? ' edged in cream' : t.marking === 'red' ? ' flushed with red' : ''}, and ${fl}`;
  }

  // ---------------------------------------------------------------- light on the sill
  const CELL = 2;                                // cm per cell of the shadow grid
  function makeWorld() {
    const x0 = -80, x1 = 80, y0 = -4, y1 = 132;
    const nx = Math.ceil((x1 - x0) / CELL), ny = Math.ceil((y1 - y0) / CELL);
    return { x0, y0, nx, ny, shade: new Float32Array(nx * ny), skew: 0.28 };
  }
  const SHADE_FULL = 4.5;
  function lightAt(W, x, y) {
    const i = Math.floor((x - W.x0) / CELL), j = Math.floor((y - W.y0) / CELL);
    if (i < 0 || j < 0 || i >= W.nx || j >= W.ny) return 0;
    const env = C.smoothstep(-78, -62, x) * (1 - C.smoothstep(62, 78, x)) * (1 - 0.9 * C.smoothstep(66, 100, y));
    return C.clamp(1 - W.shade[j * W.nx + i] / SHADE_FULL, 0, 1) * env;
  }
  // each leaf darkens a widening wedge below it, leaning away from the sun
  function castShade(W, x, y, amt) {
    const ci = (x - W.x0) / CELL, cj = Math.floor((y - W.y0) / CELL);
    if (cj < 0 || ci < -8 || ci > W.nx + 8) return;
    let v = amt * 0.25;
    for (let q = 0; q <= 9; q++) {
      const j = cj - q;
      if (j < 0) break;
      const c = ci + q * W.skew, half = 0.5 + q * 0.5;
      const i0 = Math.max(0, Math.floor(c - half)), i1 = Math.min(W.nx - 1, Math.floor(c + half));
      const row = j * W.nx;
      for (let i = i0; i <= i1; i++) W.shade[row + i] += v;
      v = amt * Math.pow(1.65, -(q + 1));
    }
  }
  // which way is brighter, looking out from a bud
  function towardLight(W, x, y) {
    let sx = 0, sy = 0;
    for (let k = 0; k < 9; k++) {
      const a = (15 + k * 18.75) * DEG, lx = Math.cos(a), ly = Math.sin(a);
      const q = lightAt(W, x + lx * 6, y + ly * 6), w = q * q * q;
      sx += lx * w; sy += ly * w;
    }
    const n = Math.hypot(sx, sy);
    return n > 1e-6 ? [sx / n, sy / n] : [0, 1];
  }

  // ---------------------------------------------------------------- a plant
  const MAXM = 480;                     // metamers per plant, at most
  const FLUSH = 4, ALPHA = 0.5, KEEP = 0.18, POT = 36;
  function makePlant(genome, x, day, seedTag) {
    const t = traits(genome.g);
    genome.t = t;
    const r = C.rng('plant:' + genome.id + ':' + x + ':' + day + ':' + (seedTag || ''));
    const P = { genome, t, x, born: day, ms: [], buds: [], flowers: [], dead: false, dying: false, r, name: fullName(genome), fallen: [], harvests: 0, pool: 0 };
    // the seedling: a short stalk with two seed leaves and the growing tip between them
    const m = { p: -1, dir: Math.PI / 2 + r.float(-0.06, 0.06), tl: 1.6, ord: 0, born: day, main: -1, lats: [], buds: [], leaves: [], a: 0.004, r: 0.06, x0: x, y0: 0, x1: x, y1: 1.6, kind: '' };
    P.ms.push(m);
    for (const az of [0.15, Math.PI + 0.15]) m.leaves.push({ az, born: day, dark: 0, yellow: 0, alive: true, cot: true });
    const b = { i: 0, m: 0, apical: true, az: 0, az0: r.float(-0.25, 0.25), n: 0, ord: 0, state: 0, res: 0.6, Q: 1, v: 0, last: day };
    P.buds.push(b); m.buds.push(0);
    return P;
  }

  // positions of every internode; lengths grow in over a couple of days when `now` is given
  function layout(P, now) {
    const ms = P.ms;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      const len = now == null ? m.tl : m.tl * C.smoothstep(0, 2.4, now - m.born);
      if (m.p < 0) { m.x0 = P.x; m.y0 = 0; } else { const q = ms[m.p]; m.x0 = q.x1; m.y0 = q.y1; }
      m.x1 = m.x0 + Math.cos(m.dir) * len; m.y1 = m.y0 + Math.sin(m.dir) * len;
    }
  }
  // the way a leaf points in the side view, and how much of it faces us
  function leafVector(t, m, L) {
    const c = Math.cos(L.az), ux = Math.cos(m.dir), uy = Math.sin(m.dir), nx = uy, ny = -ux;
    const cb = Math.cos(t.leafAngle), sb = Math.sin(t.leafAngle);
    let dx = ux * cb + nx * sb * c, dy = uy * cb + ny * sb * c;
    const fs = Math.max(0.38, Math.hypot(dx, dy));
    dy -= t.leafDroop * (L.cot ? 0.2 : 1);
    const n = Math.hypot(dx, dy) || 1;
    return [dx / n, dy / n, fs, Math.sin(L.az)];
  }
  function leafSpots(P, f) {
    const t = P.t;
    for (const m of P.ms) {
      for (const L of m.leaves) {
        if (!L.alive) continue;
        const [dx, dy, fs] = leafVector(t, m, L), reach = t.leafLen * (L.cot ? 0.35 : (t.petiole + 0.5)) * fs;
        f(m, L, m.x1 + dx * reach, m.y1 + dy * reach);
      }
    }
  }
  function castPlant(P, W, day) {
    const s = P.t.leafLen / 5.5 * (P.t.compound === 'simple' ? 1 : 0.8) * (0.55 + P.t.leafW * 0.6);
    leafSpots(P, (m, L, x, y) => {
      if (L.born > day) return;
      const grow = C.clamp((day - L.born) / 6, 0.15, 1) * (1 - L.yellow * 0.7) * (L.cot ? 0.3 : 1);
      castShade(W, x, y, 0.55 * s * grow);
    });
  }

  function leafAzimuths(t, b) {
    const k = b.n++;
    if (t.phyllo === 'alternate') return [b.az0 + k * Math.PI];
    if (t.phyllo === 'spiral') return [b.az0 + k * GOLDEN];
    const a = b.az0 + k * Math.PI / 2;
    return [a, a + Math.PI];
  }

  // the bud `b` grows one metamer
  function sprout(P, b, W, day) {
    const t = P.t, r = P.r, ms = P.ms, from = ms[b.m];
    const first = !b.apical;
    let dir = from.dir;
    if (first) {
      const c = Math.cos(b.az), side = c >= 0 ? 1 : -1;
      dir -= side * t.angle * Math.max(0.45, Math.abs(c));
    }
    const ox = Math.cos(dir), oy = Math.sin(dir);
    const [lx, ly] = towardLight(W, from.x1, from.y1);
    const up = t.trailing && b.ord > 0 ? -0.2 : t.up * (b.ord ? 0.75 : 1);
    const k = first ? 0.35 : 1;
    const vx = ox + k * (t.photo * lx + r.normal() * 0.07), vy = oy + k * (t.photo * ly + up + r.normal() * 0.07);
    const spike = b.spike > 0;
    const len = spike ? 0.75 : t.inter * (b.ord ? 0.86 : 1) * (0.78 + 0.55 * (1 - b.Q)) * r.float(0.88, 1.12) * (b.ord === 0 ? C.lerp(0.55, 1, C.smoothstep(0, 6, b.n)) : 1);
    const n = ms.length;
    const m = { p: b.m, dir: Math.atan2(vy, vx), tl: len, ord: b.ord, born: day, main: -1, lats: [], buds: [], leaves: [], a: 0.003, r: 0.05, x0: from.x1, y0: from.y1, x1: 0, y1: 0, kind: spike ? 'spike' : '' };
    m.x1 = m.x0 + Math.cos(m.dir) * len; m.y1 = m.y0 + Math.sin(m.dir) * len;
    ms.push(m);
    if (b.apical) from.main = n; else from.lats.push(n);
    from.buds.splice(from.buds.indexOf(b.i), 1);
    b.m = n; b.apical = true; m.buds.push(b.i);
    if (first) { b.n = 0; b.az0 = (Math.cos(b.az) >= 0 ? 0 : Math.PI) + r.float(-0.45, 0.45); }
    if (spike) {
      addFlower(P, n, 'spike', (b.spike % 2 ? 1 : -1) * 0.9, day);
      if (--b.spike === 0) { b.state = 2; addFlower(P, n, 'tip', 0, day + 1); }
      return;
    }
    const flowering = day - P.born >= t.flowerAge && !P.dying;
    for (const az of leafAzimuths(t, b)) {
      m.leaves.push({ az, born: day, dark: 0, yellow: 0, alive: true });
      if (flowering && t.inflo === 'axillary' && r() < 0.55) { addFlower(P, n, 'axil', az, day); continue; }
      const nb = { i: P.buds.length, m: n, apical: false, az, az0: 0, n: 0, ord: b.ord + 1, state: 0, res: 0, Q: 0, v: 0, last: day };
      P.buds.push(nb); m.buds.push(nb.i);
    }
  }
  function openFlowers(P) {
    let n = 0;
    for (const f of P.flowers) if (f.stage < 3) n++;
    return n;
  }
  function addFlower(P, m, at, ang, day) {
    P.flowers.push({ m, at, ang, born: day, stage: 0, ped: at === 'umbel' ? P.r.float(1.6, 2.8) : at === 'axil' ? P.r.float(0.8, 1.6) : at === 'spike' ? 0.5 : 0.3, pollen: null });
  }
  // a growing tip may turn into flowers once the plant is old enough
  function maybeFlower(P, b, day) {
    const t = P.t;
    if (day - P.born < t.flowerAge || P.dying || b.spike > 0 || t.inflo === 'axillary') return false;
    if (b.ord === 0 && P.ms.length < 10) return false;
    if (P.r() > 0.14 + 0.06 * Math.min(b.ord, 3)) return false;
    if (openFlowers(P) > 30) return false;
    if (t.inflo === 'solitary') { b.state = 2; addFlower(P, b.m, 'tip', 0, day); return true; }
    if (t.inflo === 'umbel') {
      b.state = 2;
      const k = 5 + P.r.int(0, 6);
      for (let i = 0; i < k; i++) addFlower(P, b.m, 'umbel', (i / (k - 1) - 0.5) * 2.3 + P.r.float(-0.08, 0.08), day + P.r.float(0, 2.5));
      return true;
    }
    b.spike = 4 + P.r.int(0, 6);                   // a spike: the tip keeps growing, with flowers instead of leaves
    return false;
  }

  // every few days the plant shares out what its leaves made (Borchert–Honda), and each bud
  // grows as many metamers as its share allows
  function flush(P, W, day, made) {
    const t = P.t, ms = P.ms, buds = P.buds, age = day - P.born;
    for (const b of buds) { b.v = 0; b.Q = b.state < 2 ? lightAt(W, ms[b.m].x1, ms[b.m].y1) : 0; }
    // the light each branch gathers (children always come after their parents), and how far
    // each node is from the growing tip of its shoot: buds just below a tip stay asleep
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      let q = 0, tip = false;
      for (const bi of m.buds) { const b = buds[bi]; q += b.Q; if (b.apical && b.state < 2) tip = true; }
      if (m.main >= 0) q += ms[m.main].q;
      for (const c of m.lats) q += ms[c].q;
      m.q = q; m.v = 0;
      m.d = m.main >= 0 ? ms[m.main].d + 1 : tip ? 0 : 60;
    }
    const lam = t.lambda, lat = (1 - lam) * t.branchy, reach = 1 + 4 * (lam - 0.45) / 0.2;
    ms[0].v = Math.min(POT, Math.max(0, ALPHA * made - KEEP * ms.length) * t.vigor + P.pool) + (age < 14 ? 1.4 : 0);
    P.pool = 0;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], v = m.v;
      if (!(v > 0)) continue;
      const sleep = C.smoothstep(0.5, reach, m.d);
      let sum = 0;
      if (m.main >= 0) sum += lam * ms[m.main].q;
      for (const c of m.lats) sum += lat * ms[c].q;
      for (const bi of m.buds) { const b = buds[bi]; sum += (b.apical ? lam : lat * sleep) * b.Q; }
      if (sum <= 0) continue;
      const k = v / sum;
      if (m.main >= 0) ms[m.main].v = k * lam * ms[m.main].q;
      for (const c of m.lats) ms[c].v = k * lat * ms[c].q;
      for (const bi of m.buds) { const b = buds[bi]; b.v = k * (b.apical ? lam : lat * sleep) * b.Q; }
    }
    // tips bank what they can't use yet; a side bud's share is only worth keeping if it's
    // enough to grow on, otherwise it goes back to the plant for next time
    const nb = buds.length;
    let pool = 0, active = 0;
    const idle = [];                      // buds that could grow but got too little sugar or light
    const use = b => {
      active++;
      b.res += b.v;
      const n = Math.min(3, Math.floor(b.res));
      b.res -= n;
      if (b.res > 1.5) { pool += b.res - 1.5; b.res = 1.5; }
      for (let k = 0; k < n && ms.length < MAXM; k++) {
        if (!b.apical) b.state = 1;
        sprout(P, b, W, day + k * FLUSH / n);
        if (b.state > 1) break;
      }
    };
    for (let i = 0; i < nb; i++) {
      const b = buds[i];
      if (b.state > 1) { pool += b.v; continue; }
      if (b.apical && maybeFlower(P, b, day)) { pool += b.v; continue; }
      if (!b.apical && t.inflo === 'axillary' && age >= t.flowerAge && b.Q > 0.4 && P.r() < 0.03 && openFlowers(P) < 30) { b.state = 2; addFlower(P, b.m, 'axil', b.az, day); continue; }
      if (b.apical ? b.Q < 0.14 : b.Q < 0.25 || b.v < 0.3) { idle.push(b); continue; }   // too dark, or too little to grow on
      use(b);
    }
    // What the idle buds got goes back to the plant for next time. But if nothing at all could
    // grow (every tip has flowered, say, or the budget is spread thin), the best placed of them
    // takes the lot, so a plant with sugar to spare never stalls.
    let best = null;
    if (!active) for (const b of idle) if (b.Q >= 0.2 && (!best || b.Q * (0.5 + b.v) > best.Q * (0.5 + best.v))) best = b;
    for (const b of idle) {
      if (b === best) continue;
      if (best) best.v += b.v; else pool += b.v;
      if (!b.apical) b.res *= 0.6;
    }
    if (best) { best.v += pool; pool = 0; use(best); }
    P.pool = pool * 0.8;
  }

  function grow(P, W, day) {
    if (P.dead) return;
    const t = P.t, ms = P.ms, buds = P.buds, r = P.r, age = day - P.born;
    P.dying = age > t.life;
    if (age > t.life + 30) {                  // the end: the last leaves drop over a few days
      P.dead = true;
      leafSpots(P, (m, L, x, y) => { L.alive = false; L.fell = day; if (P.fallen.length < 90) P.fallen.push({ x, y, born: day + r() * 4, hue: t.leafHue }); });
      return;
    }
    // leaves first: what they make, and whether they're giving up
    let made = 0;
    const area = Math.sqrt(Math.pow(t.leafLen / 5, 0.8) * (0.6 + t.leafW) * (t.compound === 'simple' ? 1 : 0.85));
    leafSpots(P, (m, L, x, y) => {
      const q = lightAt(W, x, y);
      if (L.born <= day) made += q * C.clamp((day - L.born) / 7, 0.1, 1) * (L.cot ? 0.8 : area) * (1 - L.yellow);
      if (q < 0.16) L.dark++; else if (L.dark > 0) L.dark--;
      const old = day - L.born > (L.cot ? 26 : t.leafLife);
      if (L.yellow > 0 || L.dark > 16 || old || (P.dying && r() < 0.08)) L.yellow = Math.min(1, L.yellow + 1 / 6);
      if (L.yellow >= 1) { L.alive = false; L.fell = day; P.fallen.push({ x, y, born: day, hue: t.leafHue }); }
    });
    if (age % FLUSH === 0 && !P.dying) flush(P, W, day, made);
    // flowers open, fade and set fruit, and the fruit ripens
    for (let i = P.flowers.length - 1; i >= 0; i--) {
      const f = P.flowers[i], a = day - f.born;
      f.stage = a < 3 ? 0 : a < 11 ? 1 : a < 14 ? 2 : a < 30 ? 3 : 4;
      if (a > 56 || (P.dead && f.stage < 3)) P.flowers.splice(i, 1);
    }
    // stems thicken with everything they carry, and never get thinner
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      let a = 0;
      for (const L of m.leaves) if (L.alive) a += L.cot ? 0.0006 : 0.0016 * area;
      for (const bi of m.buds) if (buds[bi].state < 2) a += 0.0005;
      if (m.main >= 0) a += ms[m.main].a;
      for (const c of m.lats) a += ms[c].a;
      m.a = Math.max(m.a * (t.woody ? 1.0015 : 1), a);
      m.r = Math.sqrt(m.a);
    }
    if (P.fallen.length > 60) P.fallen.splice(0, P.fallen.length - 60);
  }

  // one day passes on the sill
  function step(G) {
    const W = G.W;
    W.shade.fill(0);
    for (const P of G.plants) if (P) { layout(P); castPlant(P, W, G.day); }
    for (const P of G.plants) if (P) grow(P, W, G.day);
    G.day++;
  }

  // cutting a stem takes everything above the cut with it
  function cut(P, mi) {
    if (mi <= 0) return null;
    const ms = P.ms, gone = new Set([mi]);
    for (let i = mi + 1; i < ms.length; i++) if (gone.has(ms[i].p)) gone.add(i);
    const piece = [...gone].map(i => ms[i]);
    const parent = ms[ms[mi].p];
    if (parent.main === mi) parent.main = -1; else parent.lats = parent.lats.filter(c => c !== mi);
    P.flowers = P.flowers.filter(f => !gone.has(f.m));
    // renumber what's left
    const map = new Int32Array(ms.length).fill(-1);
    const keep = [];
    for (let i = 0; i < ms.length; i++) if (!gone.has(i)) { map[i] = keep.length; keep.push(ms[i]); }
    const bmap = new Int32Array(P.buds.length).fill(-1), kb = [];
    for (const b of P.buds) if (!gone.has(b.m)) { bmap[b.i] = kb.length; b.i = kb.length; b.m = map[b.m]; kb.push(b); }
    for (const m of keep) {
      if (m.p >= 0) m.p = map[m.p];
      if (m.main >= 0) m.main = map[m.main];
      m.lats = m.lats.map(c => map[c]);
      m.buds = m.buds.map(bi => bmap[bi]).filter(bi => bi >= 0);
    }
    for (const f of P.flowers) f.m = map[f.m];
    P.ms = keep; P.buds = kb;
    return piece;
  }

  // ---------------------------------------------------------------- facts for the card
  function stats(P, day) {
    let leaves = 0, h = 0, bloom = 0, ripe = 0, fruit = 0, tips = 0;
    for (const m of P.ms) {
      for (const L of m.leaves) if (L.alive) leaves++;
      h = Math.max(h, m.y1);
    }
    for (const b of P.buds) if (b.apical && b.state < 2) tips++;
    for (const f of P.flowers) { if (f.stage === 1) bloom++; else if (f.stage === 4) ripe++; else if (f.stage === 3) fruit++; }
    return { age: day - P.born, leaves, height: h, bloom, ripe, fruit, tips, metamers: P.ms.length };
  }

  // ---------------------------------------------------------------- saving
  const r3 = v => Math.round(v * 1000) / 1000;
  function save(P) {
    return {
      genome: { g: Object.fromEntries(GENES.map(k => [k, r3(P.genome.g[k])])), lineage: P.genome.lineage, cultivar: P.genome.cultivar, gen: P.genome.gen, id: P.genome.id, parents: P.genome.parents },
      x: P.x, born: P.born, dead: P.dead, harvests: P.harvests,
      ms: P.ms.map(m => [m.p, r3(m.dir), r3(m.tl), m.ord, m.born, m.main, m.lats, m.buds, r3(m.a), m.kind, m.leaves.map(L => [r3(L.az), L.born, L.dark, r3(L.yellow), L.alive ? 1 : 0, L.cot ? 1 : 0])]),
      buds: P.buds.map(b => [b.m, b.apical ? 1 : 0, r3(b.az), r3(b.az0), b.n, b.ord, b.state, r3(b.res), b.last, b.spike || 0]),
      flowers: P.flowers.map(f => [f.m, f.at, r3(f.ang), r3(f.born), r3(f.ped)]),
    };
  }
  function load(o) {
    const genome = o.genome;
    for (const k of GENES) if (typeof genome.g[k] !== 'number') genome.g[k] = 0.5;
    const P = makePlant(genome, o.x, o.born, 'loaded');
    P.dead = !!o.dead; P.harvests = o.harvests || 0;
    P.ms = o.ms.map(a => ({ p: a[0], dir: a[1], tl: a[2], ord: a[3], born: a[4], main: a[5], lats: a[6], buds: a[7], a: a[8], r: Math.sqrt(a[8]), kind: a[9] || '', x0: 0, y0: 0, x1: 0, y1: 0,
      leaves: a[10].map(l => ({ az: l[0], born: l[1], dark: l[2], yellow: l[3], alive: !!l[4], cot: !!l[5] })) }));
    P.buds = o.buds.map((a, i) => ({ i, m: a[0], apical: !!a[1], az: a[2], az0: a[3], n: a[4], ord: a[5], state: a[6], res: a[7], last: a[8], spike: a[9], Q: 0, v: 0 }));
    P.flowers = o.flowers.map(a => ({ m: a[0], at: a[1], ang: a[2], born: a[3], ped: a[4], stage: 0 }));
    layout(P);
    return P;
  }

  window.Plants = { GENES, randomGenome, cross, selfed, traits, genus, epithet, fullName, describe, cultivarName, makeWorld, lightAt, makePlant, layout, leafVector, step, cut, stats, save, load, openFlowers, MAXM };
})();
