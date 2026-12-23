/* Galaxy — a pocket universe from a seed word: one spiral galaxy, seen face on.
   The shape is a density field (bulge, bar, disc, logarithmic spiral arms, dust lanes).
   Stars live in a quadtree of tiles: level 0 tiles are 4 kpc across and hold the brightest
   stars; each level down is half the size and holds fainter ones, so zooming in reveals more
   stars while the ones you saw stay put. Every star has a seed, and from it a planetary
   system with Kepler orbits. Exposes window.Galaxy. */
(function () {
  'use strict';
  const C = window.Corner;
  const T0 = 4, LEVELS = 11;              // tile size at level 0 (kpc) and number of levels

  // ---------------------------------------------------------------- shape
  function make(seed) {
    const r = C.rng('galaxy:' + seed);
    const g = {
      seed,
      arms: r.weighted([2, 3, 4], [5, 3, 1.2]),
      pitch: r.float(0.24, 0.45),          // spiral pitch angle (radians)
      bulge: r.float(1.0, 2.1),            // bulge radius (kpc)
      disc: r.float(3.4, 4.8),             // disc scale length (kpc)
      armWidth: r.float(3.5, 7),           // higher: narrower arms
      armContrast: r.float(2.4, 4.2),
      bar: r() < 0.45 ? r.float(1.6, 3.4) : 0,
      barAngle: r.float(0, Math.PI),
      twist: r.float(0, C.TAU),
      R: 16,
      tint: r.float(-1, 1),
    };
    g.noise = C.makeNoise(r.int(0, 2147483646));
    g.name = window.Lang.makeLanguage('galaxy:' + seed).name('world');
    // the brightest a point can be, for normalizing star placement
    g.dmax = 1;
    let m = 0;
    for (let i = 0; i < 400; i++) {
      const a = r.float(0, C.TAU), rr = Math.sqrt(r()) * 6;
      const d = density(g, Math.cos(a) * rr, Math.sin(a) * rr);
      m = Math.max(m, d.total);
    }
    g.dmax = m * 1.05;
    return g;
  }

  function density(g, x, y) {
    const rr = Math.hypot(x, y) + 1e-6, th = Math.atan2(y, x);
    const n = g.noise;
    const bulge = 6 * Math.exp(-Math.pow(rr / g.bulge, 1.4));
    let bar = 0;
    if (g.bar) {
      const c = Math.cos(g.barAngle), s = Math.sin(g.barAngle), u = x * c + y * s, v = -x * s + y * c;
      bar = 1.5 * Math.exp(-Math.pow(Math.abs(u) / g.bar, 3) - (v * v) / 0.9);
    }
    const edge = rr < g.R ? 1 : Math.exp(-(rr - g.R) * 1.4);
    const discL = Math.exp(-rr / g.disc) * edge;
    const warp = n.noise2(x * 0.16 + 3.1, y * 0.16) * 0.28;
    const ph = g.arms * (th - Math.log(rr) / Math.tan(g.pitch) - g.twist + warp);
    const start = g.bar ? g.bar * 0.9 : g.bulge * 1.1;
    const armOn = C.smoothstep(start * 0.7, start * 1.6, rr);
    const arm = Math.pow(0.5 + 0.5 * Math.cos(ph), g.armWidth) * armOn;
    const clump = 0.78 + 0.45 * n.fbm2(x * 0.85, y * 0.85, 3);
    const disc = discL * (0.42 + g.armContrast * arm) * Math.max(0.15, clump);
    // dust trails the arms on their inner side
    const dust = Math.pow(0.5 + 0.5 * Math.cos(ph + 0.85), 9) * armOn * C.smoothstep(0.3 * g.R, 0.05 * g.R, Math.abs(rr - 0.45 * g.R) * 0.6) * (0.6 + 0.4 * n.noise2(x * 1.7, y * 1.7));
    return { bulge: bulge + bar, disc, arm, dust, total: bulge + bar + disc, r: rr };
  }

  // the galaxy's diffuse light as an image covering [-E, E]^2 kpc, painted in slices
  async function paint(g, size, onProgress) {
    const E = g.R * 1.22, cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
    const n = g.noise, warm = 0.5 + 0.5 * g.tint;
    for (let j = 0; j < size; j++) {
      const y = (j + 0.5) / size * 2 * E - E;
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / size * 2 * E - E;
        const q = density(g, x, y);
        const young = q.disc * q.arm, old = q.disc * (1 - q.arm);
        // colour: golden bulge, creamy old disc, blue-white young arms
        let rr = q.bulge * 255 + old * 250 + young * 175;
        let gg = q.bulge * (200 + 20 * warm) + old * 232 + young * 200;
        let bb = q.bulge * (140 + 20 * warm) + old * 205 + young * 255;
        const tot = q.bulge + q.disc + 1e-9;
        rr /= tot; gg /= tot; bb /= tot;
        let b = 1 - Math.exp(-tot * 0.55);
        b *= 1 - 0.75 * Math.min(1, q.dust * 1.6);
        // glowing gas in the arms: pink knots
        // (fading with the disc, or they'd speckle the empty sky out to the picture's square edge)
        const knot = q.arm > 0.25 ? Math.max(0, n.noise2(x * 3.1 + 9, y * 3.1) - 0.45) * 2.2 * q.arm * C.smoothstep(0.01, 0.16, q.disc) : 0;
        rr += knot * 120; gg -= knot * 40; bb += knot * 20;
        b = Math.min(1, b + knot * 0.25);
        const k = (j * size + i) * 4;
        d[k] = Math.min(255, rr * b); d[k + 1] = Math.min(255, Math.max(0, gg * b)); d[k + 2] = Math.min(255, bb * b); d[k + 3] = 255;
      }
      if (j % 32 === 31) { if (onProgress) onProgress(j / size); await new Promise(res => setTimeout(res, 0)); }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: cv, E };
  }

  // ---------------------------------------------------------------- stars
  const CLASS = {
    O: { T: [30000, 42000], M: [16, 40], L: [30000, 300000], col: [157, 180, 255], word: 'a blue supergiant' },
    B: { T: [10000, 30000], M: [2.1, 16], L: [25, 30000], col: [172, 194, 255], word: 'a hot blue star' },
    A: { T: [7500, 10000], M: [1.4, 2.1], L: [5, 25], col: [206, 218, 255], word: 'a white star' },
    F: { T: [6000, 7500], M: [1.04, 1.4], L: [1.5, 5], col: [246, 244, 255], word: 'a yellow-white star' },
    G: { T: [5200, 6000], M: [0.8, 1.04], L: [0.6, 1.5], col: [255, 238, 214], word: 'a yellow star, much like the Sun' },
    K: { T: [3700, 5200], M: [0.45, 0.8], L: [0.08, 0.6], col: [255, 205, 150], word: 'an orange dwarf' },
    M: { T: [2400, 3700], M: [0.08, 0.45], L: [0.0015, 0.08], col: [255, 172, 112], word: 'a red dwarf' },
    k: { T: [3900, 5000], M: [1, 3], L: [60, 900], col: [255, 196, 130], word: 'an orange giant' },
    m: { T: [3100, 3800], M: [1, 4], L: [300, 4000], col: [255, 160, 100], word: 'a red giant' },
  };
  // which kinds of star appear at each level: bright levels hold the luminous ones
  const KINDS = ['O', 'B', 'A', 'F', 'G', 'K', 'M', 'k', 'm'];
  function kindWeights(L, young) {
    const y = 0.25 + 1.75 * young;
    if (L <= 1) return [0.05 * y, 0.32 * y, 0.18 * y, 0.08, 0.05, 0.02, 0, 0.17, 0.13];
    if (L <= 3) return [0.004 * y, 0.12 * y, 0.2 * y, 0.2, 0.15, 0.08, 0.01, 0.08, 0.05];
    if (L <= 5) return [0, 0.01 * y, 0.07 * y, 0.18, 0.3, 0.27, 0.14, 0.02, 0.01];
    return [0, 0, 0.01 * y, 0.05, 0.16, 0.3, 0.48, 0.003, 0.002];
  }

  const cache = new Map();
  function tile(g, L, tx, ty) {
    const key = L + ':' + tx + ':' + ty;
    let t = cache.get(key);
    if (t) { cache.delete(key); cache.set(key, t); return t; }
    t = [];
    const T = T0 / (1 << L), x0 = tx * T, y0 = ty * T;
    if (Math.hypot(x0 + T / 2, y0 + T / 2) - T < g.R * 1.3) {
      const r = C.rng(g.seed + ':' + key);
      const n = 3 + r.int(0, 3);
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * T, y = y0 + r() * T;
        const q = density(g, x, y);
        const keep = Math.pow(Math.min(1, q.total / g.dmax), 0.5) * (L < 2 ? 0.6 : 1);
        const roll = r();
        if (roll > keep) continue;
        const kind = r.weighted(KINDS, kindWeights(L, Math.min(1, q.arm * 1.4)));
        t.push({ x, y, L, kind, key: key + ':' + t.length, j: r() });
      }
    }
    cache.set(key, t);
    if (cache.size > 9000) cache.delete(cache.keys().next().value);
    return t;
  }
  function starByKey(g, key) {
    const [L, tx, ty, i] = key.split(':').map(Number);
    if (!(L >= 0 && L < LEVELS)) return null;
    return tile(g, L, tx, ty)[i] || null;
  }

  // a star's own details, made when you look closely
  function details(g, s) {
    if (s.info) return s.info;
    const c = CLASS[s.kind], r = C.rng('star:' + g.seed + ':' + s.key);
    const t = r();
    const lerpLog = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);
    const T = c.T[0] + (c.T[1] - c.T[0]) * t, M = lerpLog(c.M[0], c.M[1]), Lum = lerpLog(c.L[0], c.L[1]);
    const R = Math.sqrt(Lum) * Math.pow(5778 / T, 2);
    const seed = C.seedWord(r);
    const name = window.Lang.makeLanguage('star:' + seed).name('world');
    s.info = { T: Math.round(T), M, L: Lum, R, seed, name, kind: s.kind, col: c.col, word: c.word, giant: s.kind === 'k' || s.kind === 'm' };
    return s.info;
  }

  // ---------------------------------------------------------------- planets
  const LETTERS = 'bcdefghijk';
  function system(g, s) {
    const st = details(g, s);
    if (st.sys) return st.sys;
    const r = C.rng('system:' + st.seed);
    const L = st.L, M = st.M;
    const hzIn = Math.sqrt(L / 1.1), hzOut = Math.sqrt(L / 0.53), snow = 2.7 * Math.sqrt(L);
    let n = r.weighted([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [2, 3, 5, 8, 9, 9, 8, 6, 4, 2]);
    if (s.kind === 'O' || s.kind === 'B') n = Math.min(n, r.int(0, 3));
    if (st.giant) n = Math.min(n, r.int(1, 5));
    const inner = Math.max(st.R * 0.0047 * 4, 0.025);          // keep clear of the star's surface
    let a = Math.max(inner, r.float(0.05, 0.45) * Math.sqrt(Math.max(L, 0.02)));
    const planets = [];
    for (let i = 0; i < n; i++) {
      if (i > 0) a *= r.float(1.45, 2.3);
      const beyond = a > snow;
      const type = beyond ? r.weighted(['gas', 'icegiant', 'dwarf'], [5, 3, 1.4])
        : r.weighted(['rocky', 'super', 'hot'], [6, 3, a < 0.12 * Math.sqrt(L) ? 1.2 : 0.1]);
      const big = type === 'gas' || type === 'hot';
      const mass = type === 'rocky' ? r.float(0.06, 1.8) : type === 'super' ? r.float(1.8, 9) : type === 'dwarf' ? r.float(0.002, 0.05)
        : type === 'icegiant' ? r.float(9, 28) : r.float(40, 1200);
      const radius = type === 'gas' || type === 'hot' ? r.float(9, 13) : type === 'icegiant' ? r.float(3.3, 4.6) : Math.pow(mass, 0.28);
      const e = r() < 0.12 ? r.float(0.12, 0.35) : r.float(0, 0.1);
      const period = Math.sqrt(a * a * a / M);                  // years (Kepler's third law)
      const teq = 255 * Math.pow(L, 0.25) / Math.sqrt(a);        // kelvin, with an Earth-like albedo
      const rockyish = type === 'rocky' || type === 'super' || type === 'dwarf';
      // small worlds can't hold much air: they end up barren, like Mercury or Mars
      const air = type === 'rocky' ? C.clamp((mass - 0.2) / 0.8, 0, 1.3) * r.float(0.5, 1.2) : type === 'super' ? r.float(0.7, 2) : 0;
      const tsurf = teq + air * r.float(10, 38);
      const bornWet = r() < 0.55;                                  // not every world gets its water
      let water = 0, look = type;
      if (rockyish) {
        if (tsurf > 900) look = 'lava';
        else if (type === 'dwarf') { look = teq < 160 ? 'ice' : 'barren'; water = look === 'ice' ? r.float(0.5, 0.9) : 0; }
        else if (air < 0.3) look = 'barren';
        else if (!bornWet) { look = tsurf > 248 ? 'desert' : 'barren'; water = r.float(0, 0.12); }
        else if (tsurf > 335) { look = 'desert'; water = r.float(0, 0.3); }
        else if (tsurf < 248) { look = 'ice'; water = r.float(0.35, 0.9); }
        else { look = 'ocean'; water = r.float(0.32, 0.88); }
      }
      const moons = type === 'gas' ? r.int(2, 7) : type === 'icegiant' ? r.int(1, 5) : type === 'super' ? r.weighted([0, 1, 2], [4, 3, 1]) : type === 'rocky' ? r.weighted([0, 1, 2], [5, 3, 1]) : 0;
      const seed = st.seed + '-' + LETTERS[i];
      planets.push({
        i, letter: LETTERS[i], seed, type, look, mass, radius, a, e, w: r.float(0, C.TAU), M0: r.float(0, C.TAU),
        period, teq, tsurf, water, air, moons, rings: big ? r() < 0.35 : type === 'icegiant' ? r() < 0.25 : false,
        hue: r.float(0, 1), bands: r.int(3, 7), habitable: look === 'ocean',
        visitable: rockyish,
      });
    }
    // an asteroid belt where a rocky world gives way to a giant, or beyond the last planet
    let belt = null;
    for (let i = 0; i + 1 < planets.length; i++) {
      if (planets[i].a < snow && planets[i + 1].a > snow && planets[i + 1].type === 'gas' && r() < 0.65) {
        belt = { a: Math.sqrt(planets[i].a * planets[i + 1].a), w: 0.12 };
        break;
      }
    }
    if (!belt && r() < 0.35) belt = { a: (planets.length ? planets[planets.length - 1].a : snow) * r.float(1.5, 2.1), w: 0.18 };
    if (belt) {
      const br = C.rng('belt:' + st.seed);
      belt.rocks = [];
      for (let k = 0; k < 420; k++) belt.rocks.push([belt.a * (1 + br.normal() * belt.w * 0.5), br.float(0, C.TAU), br.float(0.4, 1)]);
      belt.period = Math.sqrt(belt.a ** 3 / M);
    }
    st.sys = { star: st, planets, hzIn, hzOut, snow, belt };
    return st.sys;
  }
  function planetName(p) {
    if (!p.name) p.name = window.Lang.makeLanguage(p.seed).name('world');   // exactly what the Globe will call it
    return p.name;
  }
  // where a planet is at time t (years): solve Kepler's equation
  function position(p, t) {
    let Mm = (p.M0 + C.TAU * t / p.period) % C.TAU;
    let E = Mm;
    for (let k = 0; k < 6; k++) E -= (E - p.e * Math.sin(E) - Mm) / (1 - p.e * Math.cos(E));
    const x = p.a * (Math.cos(E) - p.e), y = p.a * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
    const c = Math.cos(p.w), s = Math.sin(p.w);
    return [x * c - y * s, x * s + y * c];
  }
  // what the Globe should make of a planet: its climate sliders
  function globeSettings(p) {
    return {
      ocean: C.clamp(p.look === 'desert' ? 0.3 : p.water, 0.3, 0.9),
      plates: Math.round(C.clamp(7 + p.mass * 2.5 + p.hue * 6, 5, 30)),
      temp: Math.round(C.clamp(p.tsurf - 288, -14, 10)),
      rough: +C.clamp(1.3 - 0.1 * p.mass, 0.5, 1.6).toFixed(2),
      wet: +C.clamp(p.look === 'desert' ? 0.35 : 0.55 + p.water * 0.9, 0.3, 2).toFixed(2),
    };
  }

  window.Galaxy = { make, density, paint, tile, starByKey, details, system, planetName, position, globeSettings, CLASS, T0, LEVELS };
})();
