/* Claude's Corner — shared helpers.
   Classic script (works from file://). Exposes window.Corner. */
(function () {
  'use strict';
  const C = {};

  // ---------------------------------------------------------------- math
  C.TAU = Math.PI * 2;
  C.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  C.lerp = (a, b, t) => a + (b - a) * t;
  C.invLerp = (a, b, x) => (x - a) / (b - a);
  C.smoothstep = (a, b, x) => {
    const t = C.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  C.wrap = (x, m) => ((x % m) + m) % m;
  C.dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

  // ---------------------------------------------------------------- hashing + RNG
  // 32-bit string hash (FNV-1a then avalanche)
  C.hashString = function (s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return h >>> 0;
  };

  function splitmix32(a) {
    return function () {
      a |= 0; a = (a + 0x9e3779b9) | 0;
      let t = a ^ (a >>> 16); t = Math.imul(t, 0x21f0aaad);
      t = t ^ (t >>> 15); t = Math.imul(t, 0x735a2d97);
      return (t ^ (t >>> 15)) >>> 0;
    };
  }

  // Seeded PRNG (sfc32). r() -> [0,1). Seed may be a number or a string.
  C.rng = function (seed) {
    if (typeof seed === 'string') seed = C.hashString(seed);
    if (seed == null) seed = (Math.random() * 4294967296) >>> 0;
    seed = seed >>> 0;
    const sm = splitmix32(seed);
    let a = sm(), b = sm(), c = sm(), d = sm();
    function next() {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    }
    for (let i = 0; i < 12; i++) next();
    const r = next;
    r.seed = seed;
    r.float = (lo = 0, hi = 1) => lo + (hi - lo) * next();
    r.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)); // inclusive
    r.pick = arr => arr[Math.floor(next() * arr.length)];
    r.chance = p => next() < p;
    r.sign = () => (next() < 0.5 ? -1 : 1);
    r.normal = (mu = 0, sigma = 1) => {
      let u = 0;
      while (u === 0) u = next();
      return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(C.TAU * next());
    };
    r.shuffle = arr => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    };
    r.weighted = (items, weights) => {
      let total = 0;
      for (const w of weights) total += w;
      let x = next() * total;
      for (let i = 0; i < items.length; i++) {
        x -= weights[i];
        if (x <= 0) return items[i];
      }
      return items[items.length - 1];
    };
    r.fork = salt => C.rng((Math.imul(seed ^ C.hashString(String(salt)), 0x9e3779b1)) >>> 0);
    return r;
  };

  // A short human-friendly seed word, e.g. "tavu-merin"
  C.seedWord = function (r) {
    r = r || C.rng();
    const cons = 'bdfghklmnprstvz', vow = 'aeiou';
    const syl = () => cons[Math.floor(r() * cons.length)] + vow[Math.floor(r() * vow.length)];
    const word = n => { let s = ''; for (let i = 0; i < n; i++) s += syl(); return s; };
    return word(2) + '-' + word(2) + cons[Math.floor(r() * cons.length)];
  };

  // ---------------------------------------------------------------- simplex noise
  C.makeNoise = function (seed) {
    const rnd = C.rng(seed == null ? undefined : seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    const perm = new Uint8Array(512), pm12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { perm[i] = p[i & 255]; pm12[i] = perm[i] % 12; }
    const g = new Float32Array([1,1,0, -1,1,0, 1,-1,0, -1,-1,0, 1,0,1, -1,0,1,
      1,0,-1, -1,0,-1, 0,1,1, 0,-1,1, 0,1,-1, 0,-1,-1]);
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    const F3 = 1 / 3, G3 = 1 / 6;

    function noise2(xin, yin) {
      let n0 = 0, n1 = 0, n2 = 0;
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s), j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t), y0 = yin - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
      const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 >= 0) { const gi = pm12[ii + perm[jj]] * 3; t0 *= t0; n0 = t0 * t0 * (g[gi] * x0 + g[gi + 1] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 >= 0) { const gi = pm12[ii + i1 + perm[jj + j1]] * 3; t1 *= t1; n1 = t1 * t1 * (g[gi] * x1 + g[gi + 1] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 >= 0) { const gi = pm12[ii + 1 + perm[jj + 1]] * 3; t2 *= t2; n2 = t2 * t2 * (g[gi] * x2 + g[gi + 1] * y2); }
      return 70 * (n0 + n1 + n2);
    }

    function noise3(xin, yin, zin) {
      let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
      const s = (xin + yin + zin) * F3;
      const i = Math.floor(xin + s), j = Math.floor(yin + s), k = Math.floor(zin + s);
      const t = (i + j + k) * G3;
      const x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t);
      let i1, j1, k1, i2, j2, k2;
      if (x0 >= y0) {
        if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
        else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
        else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
      } else {
        if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
        else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
        else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      }
      const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
      const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
      const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
      const ii = i & 255, jj = j & 255, kk = k & 255;
      let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
      if (t0 > 0) { const gi = pm12[ii + perm[jj + perm[kk]]] * 3; t0 *= t0; n0 = t0 * t0 * (g[gi] * x0 + g[gi + 1] * y0 + g[gi + 2] * z0); }
      let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
      if (t1 > 0) { const gi = pm12[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3; t1 *= t1; n1 = t1 * t1 * (g[gi] * x1 + g[gi + 1] * y1 + g[gi + 2] * z1); }
      let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
      if (t2 > 0) { const gi = pm12[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3; t2 *= t2; n2 = t2 * t2 * (g[gi] * x2 + g[gi + 1] * y2 + g[gi + 2] * z2); }
      let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
      if (t3 > 0) { const gi = pm12[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3; t3 *= t3; n3 = t3 * t3 * (g[gi] * x3 + g[gi + 1] * y3 + g[gi + 2] * z3); }
      return 32 * (n0 + n1 + n2 + n3);
    }

    function fbm2(x, y, oct = 5, lac = 2, gain = 0.5) {
      let sum = 0, amp = 1, norm = 0;
      for (let o = 0; o < oct; o++) {
        sum += amp * noise2(x, y); norm += amp;
        x *= lac; y *= lac; amp *= gain;
      }
      return sum / norm;
    }
    function fbm3(x, y, z, oct = 5, lac = 2, gain = 0.5) {
      let sum = 0, amp = 1, norm = 0;
      for (let o = 0; o < oct; o++) {
        sum += amp * noise3(x, y, z); norm += amp;
        x *= lac; y *= lac; z *= lac; amp *= gain;
      }
      return sum / norm;
    }
    // ridged multifractal (mountain ridges), returns ~[0,1]
    function ridged3(x, y, z, oct = 5, lac = 2, gain = 0.5) {
      let sum = 0, amp = 0.5, prev = 1, norm = 0;
      for (let o = 0; o < oct; o++) {
        let n = 1 - Math.abs(noise3(x, y, z));
        n *= n;
        sum += n * amp * prev; norm += amp;
        prev = n;
        x *= lac; y *= lac; z *= lac; amp *= gain;
      }
      return sum / norm;
    }
    return { noise2, noise3, fbm2, fbm3, ridged3 };
  };

  // ---------------------------------------------------------------- colour
  C.hsl = (h, s, l, a) =>
    a == null ? `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`
              : `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}% / ${a})`;
  C.hexToRgb = hex => {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  C.mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // piecewise-linear colour ramp: stops = [[t, '#hex'], ...] -> fn(t) -> [r,g,b]
  C.ramp = function (stops) {
    const s = stops.map(([t, c]) => [t, typeof c === 'string' ? C.hexToRgb(c) : c]);
    return function (t) {
      if (t <= s[0][0]) return s[0][1];
      for (let i = 1; i < s.length; i++) {
        if (t <= s[i][0]) {
          const k = (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0]);
          return C.mixRgb(s[i - 1][1], s[i][1], k);
        }
      }
      return s[s.length - 1][1];
    };
  };

  // ---------------------------------------------------------------- canvas
  // Keeps a canvas' backing store at CSS size × devicePixelRatio.
  C.fitCanvas = function (canvas, opts) {
    opts = opts || {};
    const ctx = canvas.getContext('2d', opts.ctxOptions);
    const state = { ctx, w: 1, h: 1, dpr: 1 };
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2);
      const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (w === state.w && h === state.h && dpr === state.dpr && canvas.width > 1) return;
      state.w = w; state.h = h; state.dpr = dpr;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (opts.onResize) opts.onResize(w, h, dpr);
    }
    const fitObserver = new ResizeObserver(resize);
    fitObserver.observe(canvas);
    resize();
    state.resize = resize;
    return state;
  };

  // requestAnimationFrame loop with dt (seconds, clamped) and pause support
  C.loop = function (fn) {
    let last = 0, running = true, id = 0;
    function frame(t) {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      if (running) fn(dt, t / 1000);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return {
      pause() { running = false; },
      resume() { running = true; last = 0; },
      get running() { return running; },
      stop() { cancelAnimationFrame(id); },
    };
  };

  C.reducedMotion = function () {
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  };

  // ---------------------------------------------------------------- storage (may be unavailable)
  C.store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem('corner:' + key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, val) {
      try { localStorage.setItem('corner:' + key, JSON.stringify(val)); } catch (e) { /* ignore */ }
    },
  };

  // ---------------------------------------------------------------- theme
  const root = document.documentElement;
  C.theme = function () {
    const t = root.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  };
  C.onTheme = function (cb) {
    let cur = C.theme();
    const check = () => { const t = C.theme(); if (t !== cur) { cur = t; cb(t); } };
    const themeObserver = new MutationObserver(check);
    themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', check); } catch (e) { /* old */ }
  };
  C.cssVar = function (name, el) {
    return getComputedStyle(el || root).getPropertyValue(name).trim();
  };

  // ---------------------------------------------------------------- hub embedding
  // The hub loads exhibits as <iframe src=".../index.html#embed">.
  C.embedded = /(^|[#&])embed(&|$)/.test(location.hash);
  if (C.embedded) root.classList.add('embedded');
  window.addEventListener('message', e => {
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'corner-theme') {
      if (d.theme === 'dark' || d.theme === 'light') root.setAttribute('data-theme', d.theme);
      else root.removeAttribute('data-theme');
    }
  });
  C.closeExhibit = function () {
    if (C.embedded) { try { window.parent.postMessage({ type: 'corner-close' }, '*'); } catch (e) { /* ignore */ } }
  };
  if (C.embedded) {
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.defaultPrevented && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) C.closeExhibit();
    });
  }

  // ---------------------------------------------------------------- small DOM helpers
  C.$ = (sel, el) => (el || document).querySelector(sel);
  C.$$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  C.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  C.fmt = (n, d = 0) => Number(n).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });

  window.Corner = C;
})();
