/* Paintings: the views the painters work from. Each is drawn plainly onto a small canvas
   (shapes, gradients and noise; no brushwork) from a seed and a subject. Along with the
   picture go the things a painter would notice: what it is a picture of (`focus`), where the
   lamps are (`lights`), and which way things lie where it is flat (`flow`): water level,
   trunks upright. */
(function () {
  'use strict';
  const C = window.Corner;
  let W = 400, H = 300; // the size of the view being drawn; make() sets it
  let bare = null; // the sky as first drawn, kept to tell later what still is sky

  // ------------------------------------------------------------------ small tools
  function noise2(seed) {
    const r = C.rng(seed), P = new Uint8Array(512), V = new Float32Array(256);
    for (let i = 0; i < 256; i++) { P[i] = i; V[i] = r(); }
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; }
    for (let i = 0; i < 256; i++) P[i + 256] = P[i];
    function n(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
      const a = V[P[P[X] + Y]], b = V[P[P[X + 1] + Y]], c = V[P[P[X] + Y + 1]], d = V[P[P[X + 1] + Y + 1]];
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    return (x, y, oct = 4) => { let t = 0, amp = 0.5, f = 1, norm = 0; for (let o = 0; o < oct; o++) { t += amp * n(x * f + o * 17.3, y * f - o * 9.1); norm += amp; amp *= 0.5; f *= 2.03; } return t / norm; };
  }
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  const shade = (c, k) => k >= 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k);
  const smooth = (a, b, x) => { const t = C.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  function grad(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [t, col] of stops) g.addColorStop(t, typeof col === 'string' ? col : rgb(col)); return g; }
  function blob(c, x, y, rx, ry, col, a = 1, turn = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), turn, 0, Math.PI * 2); c.fillStyle = rgb(col, a); c.fill(); }
  function soft(c, x, y, rad, col, a) { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgb(col, a)); g.addColorStop(1, rgb(col, 0)); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  function poly(c, pts, fill) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = Array.isArray(fill) ? rgb(fill) : fill; c.fill(); }
  // go over a rectangle pixel by pixel; fn gives [r, g, b, alpha?], or nothing to leave it be
  function pixels(c, x0, y0, x1, y1, fn) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    const w = x1 - x0, h = y1 - y0;
    if (w < 1 || h < 1) return;
    const img = c.getImageData(x0, y0, w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = fn(x + x0, y + y0);
      if (!p) continue;
      const k = (y * w + x) * 4, a = p.length > 3 ? p[3] : 1;
      d[k] += (p[0] - d[k]) * a; d[k + 1] += (p[1] - d[k + 1]) * a; d[k + 2] += (p[2] - d[k + 2]) * a; d[k + 3] = 255;
    }
    c.putImageData(img, x0, y0);
  }

  // a skyline: y for every fourth x, from a sum of random waves
  function ridgeLine(r, base, amp, rough) {
    const ys = new Float32Array(Math.ceil(W / 4) + 1), waves = [];
    for (let k = 0; k < 5; k++) waves.push([r.float(0.004, 0.012) * Math.pow(2.1, k), r.float(0, 6.28), amp * Math.pow(rough, k)]);
    for (let i = 0; i < ys.length; i++) { const x = i * 4; let y = base; for (const [f, p, a] of waves) y -= a * Math.sin(x * f + p); ys[i] = y; }
    return ys;
  }
  // jagged mountains by midpoint displacement
  function peaks(r, base, height, n = 129) {
    const ys = new Float32Array(n);
    ys[0] = base - r.float(0, height * 0.5); ys[n - 1] = base - r.float(0, height * 0.5);
    let step = n - 1, amp = height;
    while (step > 1) {
      for (let i = step / 2; i < n; i += step) ys[i] = (ys[i - step / 2] + ys[i + step / 2]) / 2 - r.float(-0.35, 1) * amp;
      step /= 2; amp *= 0.52;
    }
    const out = new Float32Array(Math.ceil(W / 4) + 1);
    for (let i = 0; i < out.length; i++) { const t = (i / (out.length - 1)) * (n - 1), k = Math.min(n - 2, Math.floor(t)); out[i] = ys[k] + (ys[k + 1] - ys[k]) * (t - k); }
    return out;
  }
  const yAt = (ys, x) => { const t = C.clamp(x / 4, 0, ys.length - 1.001), k = Math.floor(t); return ys[k] + (ys[k + 1] - ys[k]) * (t - k); };
  function below(c, ys, bottom = H) { c.beginPath(); c.moveTo(0, bottom); for (let i = 0; i < ys.length; i++) c.lineTo(i * 4, ys[i]); c.lineTo(W, bottom); c.closePath(); }
  function fillBelow(c, ys, fill, bottom = H) { below(c, ys, bottom); c.fillStyle = fill; c.fill(); }

  // ------------------------------------------------------------------ light and weather
  const TIMES = {
    dawn: { sky: ['#6d86b6', '#d8a3a8', '#f6d2a2'], sun: '#fff0cf', light: '#ffd8b0', shadow: '#4f4d72', haze: '#e9c6b4', water: '#8088ae' },
    morning: { sky: ['#5f94cf', '#b0cfec', '#f0e6d2'], sun: '#fffbe9', light: '#fff4dc', shadow: '#475a78', haze: '#cfdce6', water: '#5f8ab2' },
    noon: { sky: ['#3474c2', '#86b5e6', '#d5e8f4'], sun: '#ffffff', light: '#fffdf2', shadow: '#3c5070', haze: '#c4dbea', water: '#35709f' },
    golden: { sky: ['#5580b4', '#dbb07c', '#f8d48e'], sun: '#ffe7a8', light: '#ffd98e', shadow: '#54435c', haze: '#ecd0a2', water: '#6f7f9c' },
    dusk: { sky: ['#24315e', '#97507a', '#f2925a'], sun: '#ffb06a', light: '#f8a466', shadow: '#2a2546', haze: '#c47a7a', water: '#524a72' },
    night: { sky: ['#0a1233', '#1a2c62', '#3a5488'], moon: '#f6ecd0', light: '#a9bae6', shadow: '#0b1024', haze: '#3a4c7c', water: '#172552' },
    overcast: { sky: ['#8793a1', '#aeb8c1', '#d3d7d8'], sun: null, light: '#eceeec', shadow: '#4f5863', haze: '#c2c8cb', water: '#718492' },
  };
  // the sky down to the horizon; returns where the sun or the moon is
  function sky(c, r, t, horizon, opts = {}) {
    c.fillStyle = grad(c, 0, 0, 0, horizon, [[0, t.sky[0]], [0.6, t.sky[1]], [1, t.sky[2]]]);
    c.fillRect(0, 0, W, horizon + 3);
    const sx = opts.sunX ?? r.float(0.18, 0.82) * W, sy = opts.sunY ?? horizon * r.float(0.35, 0.8);
    const nz = noise2('sky' + r.int(0, 1e9));
    if (t.moon) {
      for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * horizon * 0.8, s = r.float(0.7, 1.9); soft(c, x, y, s * 4, hex('#dfe6ff'), 0.35); blob(c, x, y, s, s, hex('#fff6dc'), r.float(0.6, 1)); }
    } else if (t.sun) {
      soft(c, sx, sy, W * 0.36, hex(t.sun), 0.5);
      soft(c, sx, sy, W * 0.13, hex(t.sun), 0.75);
      if (sy > horizon * 0.5) blob(c, sx, sy, 13, 13, hex(t.sun));
    }
    // clouds: noise, flatter and smaller towards the horizon, lit on the side facing the sun
    const cover = opts.cover ?? (t === TIMES.overcast ? 0.36 : r.float(0.47, 0.6));
    const lit = mix(hex(t.light), hex(t.sky[2]), t.moon ? 0.35 : 0.1), dark = mix(hex(t.shadow), hex(t.sky[1]), t.moon ? 0.3 : 0.55);
    const ox = r.float(0, 90), oy = r.float(0, 90), dir = sx < W / 2 ? -1 : 1;
    pixels(c, 0, 0, W, horizon + 1, (x, y) => {
      const q = Math.max(0, (horizon - y) / horizon), s = 0.35 + 0.65 * q;
      const nx = (x - W / 2) / (58 * s) + ox, ny = Math.log(0.12 + q) * 2.6 + oy;
      const n = nz(nx, ny * 1.5, 4), den = smooth(cover, cover + 0.12, n);
      if (den < 0.01) return null;
      const n2 = nz(nx + dir * 0.22, ny * 1.5 + 0.3, 3), l = smooth(-0.09, 0.09, n - n2);
      const p = mix(dark, lit, l);
      p.push(den * 0.93 * (0.55 + 0.45 * smooth(0, 0.12, q)));
      return p;
    });
    if (t.moon) {
      soft(c, sx, sy, 66, hex('#93a9e2'), 0.42);
      soft(c, sx, sy, 28, hex(t.moon), 0.45);
      blob(c, sx, sy, 13, 13, hex(t.moon));
      blob(c, sx - 3, sy + 3, 5, 4, mix(hex(t.moon), hex(t.sky[1]), 0.28), 0.6);
    }
    bare = c.getImageData(0, 0, W, horizon + 1);
    return { sx, sy };
  }
  // mist thickening downwards from y0 to y1
  function haze(c, t, y0, y1, a) { c.fillStyle = grad(c, 0, y0, 0, y1, [[0, rgb(hex(t.haze), 0)], [1, rgb(hex(t.haze), a)]]); c.fillRect(0, y0, W, y1 - y0); }

  // a small house: x is its left corner on the ground
  function house(c, x, y, s, t, roof = '#a2402b', wall = '#f1e8d8', lampOn = false) {
    const w = hex(wall), l = mix(w, hex(t.light), 0.3), d = mix(w, hex(t.shadow), 0.5), rf = hex(roof);
    poly(c, [[x, y], [x, y - 15 * s], [x + 25 * s, y - 15 * s], [x + 25 * s, y]], l);
    poly(c, [[x + 25 * s, y], [x + 25 * s, y - 15 * s], [x + 31 * s, y - 25 * s], [x + 37 * s, y - 15 * s], [x + 37 * s, y]], d);
    poly(c, [[x - 2 * s, y - 14 * s], [x + 5 * s, y - 26 * s], [x + 31 * s, y - 26 * s], [x + 26 * s, y - 14 * s]], mix(rf, hex(t.light), 0.16));
    poly(c, [[x + 31 * s, y - 26 * s], [x + 39 * s, y - 14 * s], [x + 36 * s, y - 14 * s], [x + 30 * s, y - 23 * s]], mix(rf, hex(t.shadow), 0.45));
    c.fillStyle = rgb(mix(rf, BLACK, 0.3)); c.fillRect(x + 9 * s, y - 32 * s, 4 * s, 9 * s);
    c.fillStyle = lampOn ? '#ffd98a' : rgb(mix(d, hex('#3f4a58'), 0.72));
    c.fillRect(x + 4 * s, y - 11.5 * s, 3 * s, 7 * s); c.fillRect(x + 18.5 * s, y - 11.5 * s, 3 * s, 7 * s);
    c.fillStyle = '#7c4a30'; c.fillRect(x + 11 * s, y - 10 * s, 4 * s, 10 * s);
  }
  // a round-headed tree, a poplar or a fir standing at (x, y)
  function tree(c, r, x, y, s, col, t, kind = 'round', dir = 1) {
    const d = mix(col, hex(t.shadow), 0.55), l = mix(col, hex(t.light), 0.42);
    blob(c, x + dir * s * 0.9, y + s * 0.05, s * 1.1, s * 0.2, hex(t.shadow), 0.5);
    if (kind === 'fir') { for (let k = 0; k < 3; k++) { const w = s * (0.75 - k * 0.2), b = y - s * 0.75 * k - s * 0.15; poly(c, [[x - w, b], [x, b - s * 1.25], [x + w, b]], k % 2 ? col : d); poly(c, [[x - dir * w, b], [x, b - s * 1.25], [x - dir * w * 0.2, b]], mix(col, l, 0.5)); } return; }
    c.fillStyle = rgb(mix(hex('#4a3626'), hex(t.shadow), 0.3)); c.fillRect(x - s * 0.09, y - s * 0.8, s * 0.18, s * 0.8);
    if (kind === 'poplar') {
      blob(c, x + dir * s * 0.1, y - s * 2.1, s * 0.42, s * 1.75, d); blob(c, x - dir * s * 0.05, y - s * 2.15, s * 0.3, s * 1.6, col); blob(c, x - dir * s * 0.16, y - s * 2.3, s * 0.13, s * 1.2, l);
      return;
    }
    blob(c, x + dir * s * 0.2, y - s * 1.15, s, s * 0.85, d);
    for (let i = 0; i < 6; i++) blob(c, x + r.float(-0.65, 0.5) * s * 1, y - s * r.float(0.95, 1.75), s * r.float(0.35, 0.6), s * r.float(0.3, 0.5), mix(col, d, r.float(0, 0.5)));
    for (let i = 0; i < 4; i++) blob(c, x - dir * s * r.float(0.1, 0.7), y - s * r.float(1.3, 1.85), s * r.float(0.2, 0.36), s * r.float(0.16, 0.28), mix(col, l, r.float(0.5, 1)));
  }

  const SEASONS = {
    spring: { grass: ['#7fae4e', '#9cc061', '#5f8f3c'], tree: ['#6f9e45', '#a3c66c', '#eccdd8'], field: ['#a7c35c', '#d6dc86', '#7ba445', '#e8d56a', '#91b856'] },
    summer: { grass: ['#5f8f35', '#86a944', '#47702a'], tree: ['#3f6b2a', '#5a8a35', '#2f5520'], field: ['#dcc061', '#93ab46', '#e6cf78', '#6f9238', '#c4a94e'] },
    autumn: { grass: ['#8d8f3e', '#a8964a', '#6d7232'], tree: ['#c46a2a', '#dba23a', '#93401f'], field: ['#c08a42', '#8d7d38', '#dcb15e', '#6b7034', '#a5673a'] },
    winter: { grass: ['#d3d9de', '#b9c4ce', '#eceff1'], tree: ['#5b5550', '#7a706a', '#4a4440'], field: ['#e6eaed', '#c8d1d9', '#f4f6f7', '#afbac6', '#d9dfe4'] },
  };

  // ------------------------------------------------------------------ the subjects
  function coast(c, r, t) {
    const horizon = Math.round(H * r.float(0.4, 0.5)), nz = noise2('sea' + r.int(0, 1e9));
    const { sx } = sky(c, r, t, horizon);
    const isNight = !!t.moon, glow = t.sun || t.moon ? hex(t.sun || t.moon) : null;
    const far = mix(hex(t.haze), hex(t.water), 0.6), deep = mix(hex(t.water), [14, 48, 72], 0.5), near = mix(hex(t.water), hex('#58a698'), isNight ? 0.12 : 0.42);
    const crest = mix(hex(t.light), hex(t.water), 0.3), trough = mix(deep, BLACK, 0.3);
    pixels(c, 0, horizon, W, H, (x, y) => {
      const v = (y - horizon) / (H - horizon), sc = 0.22 + v * 1.5, n = nz(x / (17 * sc), (y - horizon) / (2.1 * sc) + 40, 3);
      let p = v < 0.32 ? mix(far, deep, v / 0.32) : mix(deep, near, (v - 0.32) / 0.68);
      p = mix(p, crest, smooth(0.58, 0.76, n) * 0.6); p = mix(p, trough, smooth(0.45, 0.24, n) * 0.5);
      if (glow) { const w = 7 + (y - horizon) * 0.55, d = Math.abs(x - sx); if (d < w) p = mix(p, glow, (1 - d / w) * smooth(0.42, 0.56, n) * 0.95); }
      return p;
    });
    // a low, hazy headland far off on the other side
    const left = r.chance(0.5), X = d => left ? d : W - d;
    const fr = r.float(0.25, 0.45) * W, fh = r.float(7, 15);
    poly(c, [[X(W), horizon + 1], [X(W), horizon - fh], [X(W - fr * 0.5), horizon - fh * 0.7], [X(W - fr), horizon + 1]], mix(hex(t.shadow), hex(t.haze), 0.55));
    // the near headland: a cliff between its skyline and the waterline, broken into lit and shaded faces
    const hw = r.float(0.44, 0.66) * W, top = horizon - r.float(36, 74), sunSide = (sx < W / 2) === left;
    const crown = d => { const u = d / hw; return top + (horizon + 2 - top) * Math.pow(u, 2.4) + (nz(d / 21, 3.3, 3) - 0.5) * 22 * (1 - u); };
    const foot = d => horizon + 3 + (H * 0.84 - horizon) * Math.pow(1 - d / hw, 1.45);
    const rock = mix(hex(r.pick(['#8a7760', '#7c7872', '#a08a6a', '#8c6a55'])), hex(t.shadow), isNight ? 0.6 : 0.12);
    const rl = mix(rock, hex(t.light), sunSide ? 0.12 : 0.5), rd = mix(rock, hex(t.shadow), 0.68), turf = isNight ? hex('#2a3f3c') : mix(hex('#7a9a45'), hex(t.light), 0.12), turfD = mix(turf, hex(t.shadow), 0.5);
    pixels(c, left ? 0 : W - hw, top - 24, left ? hw : W, H, (x, y) => {
      const d = left ? x : W - x;
      if (d >= hw) return null;
      const cr = crown(d), ft = foot(d);
      if (y < cr || y > ft) { if (y > ft && y < ft + 16) return [...rd, 0.5 * (1 - (y - ft) / 16)]; return null; }
      const green = cr + 5 + 13 * nz(d / 12, 8.1, 2) * (1 - 0.5 * d / hw);
      if (y < green) return mix(turfD, turf, smooth(0.35, 0.6, nz(d / 8, y / 5, 2)));
      const f = nz(d / 15 + y / 70, y / 42, 3) + 0.05 * Math.sin(y * 0.55 + d * 0.06);
      const p = mix(rd, rl, smooth(0.4, 0.58, f));
      return mix(p, hex2(t.haze), 0.32 * d / hw);
    });
    for (let d = 0; d < hw; d += 2.5) { const n = nz(d / 11, 5.7, 3); if (n > 0.46) blob(c, X(d + r.float(-3, 3)), foot(d) + r.float(-2, 5), r.float(1.5, 5) * n * 1.5, r.float(0.7, 2.4) * n, WHITE, (isNight ? 0.35 : 0.8) * r.float(0.5, 1)); }
    const focus = [], lights = isNight || t === TIMES.dusk ? [] : null;
    if (r.chance(0.5)) {
      // a sea stack off the point
      const d = hw + r.float(12, 34), bx = X(d), by = horizon + r.float(7, 15), h = r.float(20, 38), w = r.float(7, 11);
      pixels(c, bx - w - 2, by - h - 2, bx + w + 3, by + 1, (x, y) => {
        const v = (by - y) / h, hwid = w * (1 - 0.45 * v) + (nz(y / 7, 1.2, 2) - 0.5) * 5;
        if (v < 0 || v > 1 || Math.abs(x - bx) > hwid) return null;
        return mix(rd, rl, smooth(0.38, 0.6, nz(x / 7, y / 16, 2) + ((x - bx) / w) * (sx > bx ? 0.18 : -0.18)));
      });
      for (let i = -3; i <= 3; i++) blob(c, bx + i * w * 0.4, by + 1, 4, 1.6, WHITE, isNight ? 0.4 : 0.8);
    }
    const lit = isNight || t === TIMES.dusk;
    const lamp = r.chance(0.62);
    if (lamp) {
      const d = hw * r.float(0.2, 0.42), lx = X(d), ly = crown(d) + 5, s = r.float(1.05, 1.35);
      house(c, lx + (left ? 7 : -44) * s * 0.7, crown(X(lx + (left ? 14 : -20))) + 7, s * 0.62, t, '#7d5140', '#f1e8d8', lit);
      poly(c, [[lx - 6 * s, ly], [lx - 4 * s, ly - 48 * s], [lx + 4 * s, ly - 48 * s], [lx + 6 * s, ly]], mix(hex('#f6f2ea'), hex(t.light), 0.25));
      for (const [a, b] of [[12, 21], [31, 39]]) poly(c, [[lx - (6 - a / 24) * s, ly - a * s], [lx - (6 - b / 24) * s, ly - b * s], [lx + (6 - b / 24) * s, ly - b * s], [lx + (6 - a / 24) * s, ly - a * s]], hex('#c23f2b'));
      const sd = sx > lx ? -1 : 1;
      poly(c, [[lx + sd * 6 * s, ly], [lx + sd * 4 * s, ly - 48 * s], [lx + sd * 1.2 * s, ly - 48 * s], [lx + sd * 2 * s, ly]].map(p => p), rgb(hex(t.shadow), 0.45));
      c.fillStyle = '#2b2b30'; c.fillRect(lx - 5.5 * s, ly - 51 * s, 11 * s, 3 * s); c.fillRect(lx - 3.4 * s, ly - 58 * s, 6.8 * s, 8 * s);
      c.fillStyle = lit ? '#fff0b0' : '#dfe8ea'; c.fillRect(lx - 2.2 * s, ly - 57 * s, 4.4 * s, 6 * s);
      poly(c, [[lx - 4.4 * s, ly - 58 * s], [lx, ly - 64 * s], [lx + 4.4 * s, ly - 58 * s]], hex('#8d2f22'));
      if (lit) { soft(c, lx, ly - 54 * s, 36, hex('#ffe9a0'), 0.9); lights.push([lx, ly - 54 * s, 10]); }
      focus.push([lx, ly - 28 * s, 34]);
    }
    if (!lamp || r.chance(0.55)) {
      const bx = left ? r.float(0.68, 0.88) * W : r.float(0.12, 0.32) * W, by = horizon + r.float(12, 38), s = 0.65 + (by - horizon) / 34;
      const sail = mix(hex(r.pick(['#f7f2e6', '#c9583a', '#f0e4c4'])), hex(t.shadow), isNight ? 0.4 : 0);
      blob(c, bx, by + 6 * s, 13 * s, 2 * s, hex(t.shadow), 0.5);
      poly(c, [[bx - 12 * s, by], [bx + 13 * s, by - 1 * s], [bx + 9 * s, by + 5 * s], [bx - 9 * s, by + 5 * s]], hex('#3a2b22'));
      poly(c, [[bx, by - 2 * s], [bx, by - 29 * s], [bx + 12 * s, by - 3 * s]], sail);
      poly(c, [[bx - 1.5 * s, by - 2 * s], [bx - 1.5 * s, by - 25 * s], [bx - 9 * s, by - 3 * s]], mix(sail, hex(t.shadow), 0.32));
      focus.push([bx, by - 9 * s, 20]);
    }
    // sand, and the last of the waves running up it
    const sandY = H - r.float(20, 38), sl = ridgeLine(r, sandY, 7, 0.45);
    for (let k = 3; k >= 1; k--) for (let x = 0; x < W; x += 3) { const n = nz(x / 30, k * 7.7, 3); if (n > 0.42) blob(c, x, yAt(sl, x) - 9 * k + n * 6, 4, 0.8 + (n - 0.4) * 4, WHITE, isNight ? 0.3 : 0.7); }
    fillBelow(c, sl, grad(c, 0, sandY - 10, 0, H, [[0, mix(hex('#e9d3a0'), hex(t.light), 0.3)], [1, mix(hex('#b08d5a'), hex(t.shadow), isNight ? 0.6 : 0.2)]]));
    if (isNight) { below(c, sl); c.fillStyle = 'rgba(20,28,62,0.5)'; c.fill(); }
    for (let i = 0; i < sl.length; i++) blob(c, i * 4, sl[i] - 0.5, 4, 1.7, WHITE, isNight ? 0.4 : 0.8);
    if (!isNight) for (let i = r.int(2, 6); i > 0; i--) { const gx = X(hw * r.float(0.5, 1.4)), gy = horizon * r.float(0.35, 0.85), s = r.float(2.5, 5); c.strokeStyle = rgb(mix(WHITE, hex(t.shadow), 0.1)); c.lineWidth = 1.2; c.beginPath(); c.moveTo(gx - s, gy - s * 0.4); c.quadraticCurveTo(gx - s * 0.4, gy - s * 0.5, gx, gy); c.quadraticCurveTo(gx + s * 0.4, gy - s * 0.5, gx + s, gy - s * 0.35); c.stroke(); }
    return { horizon, focus, lights: [...(lights || []), ...(glow ? [[sx, horizon * 0.5, 13]] : [])] };
  }
  const HEX = new Map(); // for use inside pixel loops
  const hex2 = h => { let v = HEX.get(h); if (!v) HEX.set(h, v = hex(h)); return v; };

  // farmland in perspective: every pixel below the horizon is a point on rolling ground,
  // looked up in a warped patchwork of fields with hedges, a lane or a stream, and cloud shadows
  function valley(c, r, t, season) {
    const S = SEASONS[season], horizon = Math.round(H * r.float(0.37, 0.46));
    const { sx } = sky(c, r, t, horizon + 4, { sunY: horizon * r.float(0.25, 0.7) });
    const nz = noise2('land' + r.int(0, 1e9)), dir = sx < W / 2 ? 1 : -1; // shadows fall away from the sun
    fillBelow(c, peaks(r, horizon + 2, r.float(18, 38)), rgb(mix(hex(t.shadow), hex(t.haze), 0.5)));
    haze(c, t, horizon - 26, horizon + 5, 0.4);
    const mid = ridgeLine(r, horizon - 1, 6, 0.55);
    fillBelow(c, mid, rgb(mix(mix(hex(S.tree[0]), hex(t.shadow), 0.4), hex(t.haze), 0.42)));
    const spread = 2.1, depth = y => 1 / (0.075 + 0.925 * Math.max(0, (y - horizon) / (H - horizon)));
    const ang = r.float(-0.7, 0.7), ca = Math.cos(ang), sa = Math.sin(ang), su = r.float(0.7, 1.05), sv = r.float(0.9, 1.5), salt = r.float(0, 50);
    const cols = S.field.concat(S.grass.slice(0, 2)).map(hex), hedge = mix(hex(S.tree[0]), hex(t.shadow), 0.45), hz = hex(t.haze), sh = hex(t.shadow), li = hex(t.light);
    const stream = r.chance(0.4), wA = r.float(0.35, 0.7), wF = r.float(0.55, 0.95), wP = r.float(0, 6.28), wX = r.float(-0.5, 0.5);
    const lane = Z => wX + wA * Math.sin(Z * wF + wP) * Math.min(1.6, 0.4 + Z * 0.25), laneCol = stream ? mix(hex(t.sky[1]), mix(hex(t.water), hex('#2f6a8a'), 0.5), 0.62) : mix(hex('#dcc69a'), li, 0.25);
    const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7 + salt) * 43758.5453; return s - Math.floor(s); };
    pixels(c, 0, horizon - 4, W, H, (x, y) => {
      const roll = (nz(x / 90 + 11, 2.2, 2) - 0.5) * 12, yy = y - roll * smooth(0, 60, y - horizon + 6) + 1;
      if (y < yAt(mid, x)) return null;
      const Z = depth(yy), X0 = (x / W - 0.5) * Z * spread, swell = nz(X0 * 0.55 + 7, Z * 0.7, 2);
      const wx = X0 + (nz(X0 * 0.8, Z * 0.8, 2) - 0.5) * 0.9, wz = Z + (nz(X0 * 0.8 + 30, Z * 0.8, 2) - 0.5) * 0.9;
      const u = (wx * ca - wz * sa) / su, iu = Math.floor(u), v = (wx * sa + wz * ca) / sv + hash(iu, 3) * 0.8, iv = Math.floor(v);
      const h = hash(iu, iv), fu = u - iu, fv = v - iv;
      let p = cols[Math.floor(h * cols.length) % cols.length];
      const rows = hash(iu + 9, iv); // some fields are ploughed or planted in rows
      if (rows > 0.45) p = shade(p, 0.13 * Math.sin((rows > 0.72 ? fu * su : fv * sv) * 58) * Math.min(1, 2.4 / Z));
      const edge = Math.min(Math.min(fu, 1 - fu) * su, Math.min(fv, 1 - fv) * sv);
      if (edge < 0.05) p = mix(hedge, p, smooth(0.028, 0.05, edge));
      p = mix(p, sh, smooth(0.52, 0.4, swell) * 0.4); p = mix(p, li, smooth(0.52, 0.66, swell) * 0.3);
      const dl = Math.abs(X0 - lane(Z)), wid = (stream ? 0.1 : 0.062) * (1 + 0.25 * Math.sin(Z * 5));
      if (dl < wid * 1.5) p = mix(dl < wid ? laneCol : hedge, p, dl < wid ? 0 : 0.35);
      p = mix(p, sh, smooth(0.56, 0.66, nz(X0 * 0.4 + 60, Z * 0.45, 2)) * 0.34); // cloud shadows
      return mix(p, hz, 0.72 * smooth(1, 13, Z));
    });
    // trees and a farm, set down on the same ground
    const at = (X0, Z) => { const v = (1 / Z - 0.075) / 0.925, y = horizon + v * (H - horizon), x = W * (0.5 + X0 / (Z * spread)); return [x, y + (nz(x / 90 + 11, 2.2, 2) - 0.5) * 12 * smooth(0, 60, y - horizon)]; };
    const things = [], poplars = r.chance(0.45);
    for (let i = r.int(26, 44); i > 0; i--) { const Z = 1.25 + Math.pow(r(), 0.7) * 9; things.push({ Z, X: r.float(-1, 1) * Z * spread * 0.55, k: r.chance(0.12) ? 'poplar' : 'round' }); }
    if (poplars) for (let Z = 1.7; Z < 6; Z *= 1.17) things.push({ Z, X: lane(Z) + 0.16, k: 'poplar', big: 1.15 });
    const hZ = r.float(1.9, 3), hX = C.clamp(lane(hZ) + r.pick([-1, 1]) * r.float(0.35, 0.7), -0.38 * hZ * spread, 0.3 * hZ * spread);
    const farm = r.chance(0.8);
    if (farm) { things.push({ Z: hZ, X: hX, k: 'house' }); for (let i = 0; i < 4; i++) things.push({ Z: hZ + r.float(-0.05, 0.4), X: hX + r.float(-0.3, 0.55), k: r.chance(0.3) ? 'poplar' : 'round' }); }
    things.sort((a, b) => b.Z - a.Z);
    let focus = null;
    for (const o of things) {
      const [x, y] = at(o.X, o.Z);
      if (o.k === 'house') { const s = 3.1 / o.Z; house(c, x, y + 2, s, t, season === 'winter' ? '#b9c3cb' : r.pick(['#a2402b', '#8a5236', '#5f5a5c'])); focus = [x + 18 * s, y - 13 * s, 30]; continue; }
      if (Math.abs(o.X - lane(o.Z)) < 0.1) continue;
      const s = (25 / o.Z) * r.float(0.65, 1.15) * (o.big || 1), col = mix(hex(r.pick(S.tree)), hz, 0.6 * smooth(1, 12, o.Z));
      tree(c, r, x, y, s * (o.k === 'poplar' ? 0.7 : 0.75), col, t, o.k, dir);
      if (!farm && (!focus || o.Z < 2.4)) focus = [x, y - s, 24];
    }
    return { horizon, focus: [focus], season, lights: t.sun ? [[sx, horizon * 0.45, 13]] : [] };
  }

  function lake(c, r, t, season) {
    const S = SEASONS[season], water = Math.round(H * r.float(0.55, 0.64));
    const { sx, sy } = sky(c, r, t, water, { sunY: water * r.float(0.2, 0.42) });
    const nz = noise2('rock' + r.int(0, 1e9)), sun = sx < W / 2 ? 1 : -1, hz = hex(t.haze);
    fillBelow(c, peaks(r, water - 26, r.float(40, 62)), rgb(mix(hex(t.shadow), hz, 0.6)), water);
    haze(c, t, water - 90, water, 0.5);
    const mt = peaks(r, water - 4, r.float(86, 118)), peak = Math.min(...mt), snowLine = peak + (season === 'winter' ? 90 : r.float(26, 52));
    const rock = mix(hex(r.pick(['#6b6f7a', '#786a62', '#5f6a74'])), hz, 0.12), lit = mix(rock, hex(t.light), 0.52), dark = mix(rock, hex(t.shadow), 0.66);
    const snowL = mix(hex('#fbfcff'), hex(t.light), 0.3), snowD = mix(hex('#a9b8d6'), hex(t.shadow), 0.18), fir = mix(hex(season === 'autumn' ? '#7c6a30' : season === 'winter' ? '#4a5a54' : '#3b5a30'), hex(t.shadow), 0.18);
    // each point of the mountain leans one way or the other; the side facing the sun is lit
    pixels(c, 0, peak - 2, W, water, (x, y) => {
      const ry = yAt(mt, x);
      if (y < ry) return null;
      const dy = y - ry, lean = (yAt(mt, x - 9) - yAt(mt, x + 9)) * sun / 18, f = nz(x / 21 + dy / 60, dy / 52 + x / 90, 3) - 0.5;
      const L = smooth(-0.22, 0.22, lean * 0.7 * Math.max(0.2, 1 - dy / 90) + f * 1.35);
      let p = mix(dark, lit, L);
      const s = (snowLine - y) / 42 + (nz(x / 11, y / 13, 3) - 0.5) * 1.7;
      if (s > 0) p = mix(p, mix(snowD, snowL, L), smooth(0, 0.14, s));
      p = mix(p, mix(fir, L > 0.5 ? lit : dark, 0.2), smooth(water - 58, water - 20, y + f * 40) * 0.8);
      return mix(p, hz, 0.42 * smooth(peak, water, y));
    });
    const shore = water - 1, focus = [];
    for (let k = 0; k < 2; k++) for (let x = -4; x < W + 4; x += r.float(3.4, 6)) {
      const h = r.float(9, 20) * (k ? 1 : 1.25) * (0.7 + 0.8 * nz(x / 50, 9.9, 2)), col = mix(shade(fir, r.float(-0.35, k ? 0.1 : -0.1)), hz, k ? 0.02 : 0.2);
      poly(c, [[x - h * 0.27, shore], [x, shore - h], [x + h * 0.27, shore]], col);
    }
    const cabin = r.chance(0.6), lights = [];
    if (cabin) {
      const cx = r.float(0.18, 0.7) * W, on = t === TIMES.dusk || t === TIMES.dawn;
      c.fillStyle = rgb(mix(hex(S.grass[1]), hex(t.light), 0.2)); c.fillRect(cx - 12, shore - 2, 58, 3);
      house(c, cx, shore, 0.95, t, season === 'winter' ? '#dfe5ea' : '#6d4334', '#a87a52', on);
      if (on) { soft(c, cx + 10, shore - 8, 18, hex('#ffd98a'), 0.7); lights.push([cx + 10, shore - 8, 5]); }
      focus.push([cx + 18, shore - 12, 26]);
    } else focus.push([W * 0.5, yAt(mt, W * 0.5) + 10, 30]);
    // the water holds the same picture upside down, darker and wavering
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = water;
    tmp.getContext('2d').drawImage(c.canvas, 0, 0, W, water, 0, 0, W, water);
    c.fillStyle = rgb(hex(t.water)); c.fillRect(0, water, W, H - water);
    for (let y = water; y < H; y++) {
      const from = water - (y - water) * 1.06 - 1, off = Math.sin(y * 0.9) * (0.6 + (y - water) * 0.035) + Math.sin(y * 0.37) * (y - water) * 0.02;
      if (from < 0) break;
      c.drawImage(tmp, 0, from, W, 1, off, y, W, 1); c.drawImage(tmp, 0, from, W, 1, off + (off > 0 ? -W : W), y, W, 1);
    }
    const wc = hex(t.water), wd = mix(wc, BLACK, 0.45), wl = mix(hex(t.sky[2]), WHITE, 0.25);
    pixels(c, 0, water, W, H, (x, y) => {
      const v = (y - water) / (H - water), n = nz(x / (30 + v * 40), (y - water) / (1.4 + v * 3.4), 3);
      const p = n > 0.5 ? wl : wd;
      return [...p, 0.14 + 0.2 * v + 0.42 * smooth(0.12, 0.24, Math.abs(n - 0.5))];
    });
    c.fillStyle = rgb(mix(wl, WHITE, 0.2), 0.55); c.fillRect(0, water, W, 1.4);
    if (t.sun) for (let i = 0; i < 46; i++) { const y = water + 4 + r() * (H - water) * 0.8; blob(c, sx + r.float(-1, 1) * (5 + (y - water) * 0.3), y, r.float(3, 9), 0.9, hex(t.sun), r.float(0.4, 0.85)); }
    if (r.chance(cabin ? 0.35 : 0.75)) {
      // someone out in a rowing boat
      const bx = r.float(0.3, 0.7) * W, by = water + r.float(0.25, 0.5) * (H - water), s = r.float(0.9, 1.3);
      blob(c, bx, by + 5 * s, 17 * s, 2.4 * s, wd, 0.7);
      c.beginPath(); c.moveTo(bx - 17 * s, by - 2 * s); c.quadraticCurveTo(bx, by + 9 * s, bx + 17 * s, by - 2 * s); c.quadraticCurveTo(bx, by + 2 * s, bx - 17 * s, by - 2 * s); c.fillStyle = r.pick(['#8c3b26', '#2f4a52', '#5a3a24']); c.fill();
      c.fillStyle = '#2c2a35'; c.fillRect(bx - 2.4 * s, by - 9 * s, 5 * s, 9 * s); blob(c, bx, by - 11.5 * s, 2.3 * s, 2.5 * s, hex('#d9a47c')); blob(c, bx, by - 13 * s, 3.4 * s, 1.1 * s, hex('#e7cf8d'));
      c.strokeStyle = '#d8c39a'; c.lineWidth = 1; c.beginPath(); c.moveTo(bx - 1 * s, by - 5 * s); c.lineTo(bx - 21 * s, by + 5 * s); c.moveTo(bx + 1 * s, by - 5 * s); c.lineTo(bx + 21 * s, by + 5 * s); c.stroke();
      focus.push([bx, by - 4, 24]);
    }
    const fg = ridgeLine(r, H - r.float(8, 20), 6, 0.6), bank = mix(hex(S.grass[2]), hex(t.shadow), 0.55);
    fillBelow(c, fg, rgb(bank));
    for (let i = 0; i < 90; i++) { const x = r() * W, y = yAt(fg, x); c.strokeStyle = rgb(mix(hex(r.pick(S.grass)), hex(t.shadow), r.float(0.1, 0.6)), 0.9); c.lineWidth = r.float(1, 2); c.beginPath(); c.moveTo(x, y + 8); c.quadraticCurveTo(x + 1, y, x + r.float(-5, 5), y - r.float(3, 15)); c.stroke(); }
    if (t.sun) lights.push([sx, sy, 13]);
    return { horizon: water, focus, lights };
  }

  function night(c, r) {
    const t = TIMES.night, river = Math.round(H * r.float(0.58, 0.66));
    const { sx, sy } = sky(c, r, t, river, { sunY: r.float(0.1, 0.24) * H, cover: r.float(0.52, 0.64) });
    c.fillStyle = grad(c, 0, river - 120, 0, river, [[0, 'rgba(230,160,96,0)'], [1, 'rgba(236,164,98,0.5)']]); c.fillRect(0, river - 120, W, 120);
    const lamps = [], lights = [[sx, sy, 14]];
    // the far roofs, blue with distance, then the near ones with their windows lit
    for (let x = -10; x < W + 10;) { const w = r.float(14, 30), h = r.float(34, 74); poly(c, [[x, river], [x, river - h], [x + w / 2, river - h - r.float(0, 11)], [x + w, river - h], [x + w, river]], mix(hex('#2c3a6a'), hex('#5a5578'), r() * 0.6)); x += w; }
    const spire = r.float(0.18, 0.82) * W;
    poly(c, [[spire - 9, river], [spire - 9, river - 78], [spire, river - 132], [spire + 9, river - 78], [spire + 9, river]], hex('#161c38')); blob(c, spire, river - 70, 4, 5, hex('#ffd98a'));
    const nights = ['#ffd27a', '#ffc35e', '#ffe7a8', '#f6a95a', '#ffdf94'];
    for (let x = -8; x < W + 8;) {
      const w = r.float(22, 42), h = r.float(24, 56), col = mix(hex('#12172e'), hex('#33283e'), r()), y0 = river - h;
      c.fillStyle = rgb(col); c.fillRect(x, y0, w + 0.5, h);
      const roof = mix(col, hex('#5a4f78'), 0.35);
      if (r.chance(0.65)) poly(c, [[x - 2, y0 + 1], [x + w * 0.3, y0 - w * 0.34], [x + w * 0.7, y0 - w * 0.34], [x + w + 2, y0 + 1]], roof); else { c.fillStyle = rgb(roof); c.fillRect(x - 1, y0 - 3, w + 2, 4); }
      if (r.chance(0.5)) { c.fillStyle = rgb(shade(col, -0.2)); c.fillRect(x + w * r.float(0.15, 0.7), y0 - w * 0.34 - 6, 4, 10); }
      const nx = Math.floor((w - 6) / 9), ny = Math.floor((h - 10) / 12);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const wx = x + 5 + i * 9, wy = y0 + 6 + j * 12;
        if (r.chance(0.5)) { const lc = hex(r.pick(nights)); soft(c, wx + 2.5, wy + 3, 10, lc, 0.35); c.fillStyle = rgb(lc); c.fillRect(wx, wy, 5, 6.5); if (r.chance(0.5)) lamps.push([wx + 2, lc, 0.5]); }
        else { c.fillStyle = rgb(shade(col, 0.1)); c.fillRect(wx, wy, 5, 6.5); }
      }
      x += w;
    }
    c.fillStyle = '#0d1122'; c.fillRect(0, river - 6, W, 9);
    const bridge = r.chance(0.5), bx0 = -W * r.float(0.02, 0.12), bx1 = W * r.float(1.02, 1.12), deck = river + 5;
    for (let lx = r.float(12, 34); lx < W; lx += r.float(38, 62)) {
      const ly = river - 27;
      c.fillStyle = '#0b0e1a'; c.fillRect(lx - 1, ly, 2.4, 24);
      soft(c, lx, ly, 24, hex('#ffd98a'), 0.9); blob(c, lx, ly, 3.2, 3.2, hex('#fff6d0'));
      lamps.push([lx, hex('#ffd98a'), 1]); lights.push([lx, ly, 5]);
    }
    const wT = hex('#26376e'), wB = hex('#0a1030'), nz = noise2('river' + r.int(0, 1e9));
    pixels(c, 0, river + 3, W, H, (x, y) => { const v = (y - river) / (H - river), n = nz(x / (18 + 30 * v), (y - river) / (1.6 + 3 * v), 3); let p = mix(wT, wB, v); p = mix(p, hex2('#6d86c8'), smooth(0.58, 0.74, n) * 0.45); return mix(p, hex2('#04071a'), smooth(0.42, 0.26, n) * 0.5); });
    const dashes = (x0, col, k) => { for (let y = river + 6; y < H; y += r.float(3, 5.5)) { const v = (y - river) / (H - river); blob(c, x0 + r.float(-1, 1) * (1.5 + v * 8), y, r.float(2.5, 6) * (0.7 + v), 1.1 + v * 0.8, col, k * r.float(0.35, 0.95) * (1 - v * 0.85)); } };
    for (const [lx, col, k] of lamps) dashes(lx, col, k);
    for (let y = river + 6; y < H; y += r.float(3, 5)) { const v = (y - river) / (H - river); blob(c, sx + r.float(-1, 1) * (4 + v * 12), y, r.float(3, 9), 1.2, hex(t.moon), r.float(0.2, 0.7)); }
    if (bridge) {
      // stone arches, with the water showing through and their reflections closing the circles
      const st = hex('#3d4168'), up = hex('#8d87a0'), n = r.int(3, 4), span = (bx1 - bx0) / n, rise = Math.min(34, span * 0.3), low = deck + rise + 9;
      c.beginPath(); c.rect(bx0, deck - 4, bx1 - bx0, low - deck + 4);
      for (let i = 0; i < n; i++) { const mx = bx0 + (i + 0.5) * span; c.moveTo(mx + span * 0.4, low); c.ellipse(mx, low, span * 0.4, rise, 0, 0, Math.PI, true); c.closePath(); }
      c.fillStyle = grad(c, 0, deck - 4, 0, low, [[0, up], [0.35, st], [1, shade(st, -0.35)]]); c.fill('evenodd');
      c.fillStyle = rgb(mix(up, hex('#ffd98a'), 0.5)); c.fillRect(bx0, deck - 7, bx1 - bx0, 3.4);
      for (const [lx] of lamps) soft(c, lx, deck + 2, 20, hex('#ffcf86'), 0.32);
      for (let i = 0; i < n; i++) { const mx = bx0 + (i + 0.5) * span; c.strokeStyle = rgb(up, 0.9); c.lineWidth = 2; c.beginPath(); c.ellipse(mx, low, span * 0.4, rise, 0, Math.PI, 0); c.stroke(); c.strokeStyle = rgb(st, 0.6); c.lineWidth = 5; c.beginPath(); c.ellipse(mx, low + 3, span * 0.42, rise * 0.7, 0, 0, Math.PI); c.stroke(); }
    }
    return { horizon: river, focus: bridge ? [[W / 2, deck + 14, 90], [spire, river - 90, 34]] : [[spire, river - 90, 40]], lights, bridge };
  }

  // ------------------------------------------------------------------ still life
  const FRUIT = {
    apple: { col: ['#b8322a', '#cc4a2a', '#8fa83a', '#c23a34'], rx: 1, ry: 0.92, many: 'Apples' },
    orange: { col: ['#ec8a26'], rx: 1, ry: 0.96, many: 'Oranges' },
    lemon: { col: ['#f0d23e'], rx: 1.28, ry: 0.84, many: 'Lemons' },
    pear: { col: ['#c2b640', '#d0a545', '#9aac46'], pear: true, rx: 0.95, ry: 1.1, many: 'Pears' },
    plum: { col: ['#5a2a5e', '#6e2f4e'], rx: 0.8, ry: 0.75, many: 'Plums' },
  };
  function stillLife(c, r) {
    const light = r.chance(0.5) ? -1 : 1; // the window is to the left (-1) or to the right (1)
    const wall = hex(r.pick(['#4a3f30', '#36433c', '#4f342f', '#5a5040', '#2e3c4c', '#6b5a3c'])), table = Math.round(H * r.float(0.58, 0.66));
    const lx = light < 0 ? 0 : W;
    pixels(c, 0, 0, W, table, (x, y) => { const d = Math.hypot((x - lx) / W, (y - H * 0.2) / H); return mix(shade(wall, 0.38), shade(wall, -0.62), smooth(0.05, 1.05, d)); });
    const cloth = hex(r.pick(['#ece6da', '#e6dcc4', '#5f7fa2', '#a8463a', '#e4d2a4', '#66774e'])), nz = noise2('cloth' + r.int(0, 1e9));
    const wood = r.chance(0.3), wc = hex(r.pick(['#7a4a2a', '#5c3a26', '#8d6238']));
    pixels(c, 0, table, W, H, (x, y) => {
      const v = (y - table) / (H - table), d = Math.abs(x - lx) / W;
      if (wood) { const n = nz(x / 70, y / 5, 3); return mix(shade(wc, 0.3 - d * 0.5 + (n - 0.5) * 0.35), BLACK, v * 0.35); }
      const f = nz(x / 46 + v * 1.1, v * 1.2, 2) - 0.5; // soft folds
      return shade(cloth, C.clamp(0.16 - d * 0.42 - v * 0.2 + f * 0.75, -0.72, 0.42));
    });
    c.fillStyle = rgb(shade(wood ? wc : cloth, -0.5)); c.fillRect(0, table - 1, W, 2.5);
    // one vessel, fruit gathered round it, now and then a glass
    const vessel = r.pick(['jug', 'vase', 'bottle', 'bowl', 'jug', 'vase']), k = Math.min(1.25, H / 300), cx = W * r.float(0.38, 0.62);
    const items = [{ kind: vessel, x: cx, y: table + r.float(12, 22), s: r.float(1.2, 1.42) * k }];
    if (vessel !== 'bowl' && r.chance(0.4)) items.push({ kind: 'glass', x: cx + r.pick([-1, 1]) * r.float(62, 82), y: table + r.float(16, 30), s: r.float(1, 1.15) * k });
    const kinds = r.shuffle(Object.keys(FRUIT)).slice(0, r.int(1, 3));
    for (let i = 0, tries = 0, n = r.int(3, 6); i < n && tries < 80; tries++) {
      const it = { kind: r.pick(kinds), x: C.clamp(cx + r.normal() * W * 0.21, 30, W - 30), y: table + r.float(24, (H - table) * 0.86), s: r.float(1.25, 1.6) * k };
      if (items.some(o => Math.abs(o.x - it.x) < 27 * it.s && Math.abs(o.y - it.y) < 17 * it.s) || (Math.abs(it.x - cx) < 34 && it.y < table + 38)) continue;
      items.push(it); i++;
    }
    items.sort((a, b) => a.y - b.y);
    const focus = [], names = [];
    for (const it of items) {
      const f = it.kind in FRUIT;
      for (let q = 0; q < 3; q++) blob(c, it.x - light * (f ? 13 : 24) * it.s * (0.6 + q * 0.35), it.y - 1 + q, (f ? 17 : 30) * it.s * (1 - q * 0.16), (f ? 5 : 7) * it.s * (1 - q * 0.2), [18, 12, 22], 0.24);
      if (f) fruit(c, r, it, FRUIT[it.kind], light); else if (it.kind === 'glass') glass(c, it, light, r.pick(['#7a1f2a', '#d9b24a', '#b8472e'])); else vesselDraw(c, r, it, light);
      names.push(it.kind);
      focus.push([it.x, it.y - (f ? 14 : 45) * it.s, f ? 24 * it.s : 50 * it.s]);
    }
    return { horizon: table, still: true, items: names, vessel, focus, lights: [] };
  }
  function fruit(c, r, it, F, light) {
    const base = hex(r.pick(F.col)), R = 14.5 * it.s, cx = it.x, cy = it.y - R * F.ry;
    c.beginPath();
    if (F.pear) {
      c.moveTo(cx - R * 0.98, cy + R * 0.42);
      c.bezierCurveTo(cx - R * 0.98, cy - R * 0.3, cx - R * 0.4, cy - R * 0.5, cx - R * 0.38, cy - R * 1.05); c.bezierCurveTo(cx - R * 0.3, cy - R * 1.5, cx + R * 0.35, cy - R * 1.5, cx + R * 0.42, cy - R * 1.0);
      c.bezierCurveTo(cx + R * 0.45, cy - R * 0.45, cx + R * 1.02, cy - R * 0.3, cx + R * 0.98, cy + R * 0.42); c.bezierCurveTo(cx + R * 0.9, cy + R * 1.35, cx - R * 0.9, cy + R * 1.35, cx - R * 0.98, cy + R * 0.42);
    } else c.ellipse(cx, cy, R * F.rx, R * F.ry, light * 0.12, 0, Math.PI * 2);
    c.save(); c.clip();
    const g = c.createRadialGradient(cx + light * R * 0.45, cy - R * 0.5, R * 0.08, cx + light * R * 0.1, cy - R * 0.1, R * 1.45);
    g.addColorStop(0, rgb(shade(base, 0.48))); g.addColorStop(0.35, rgb(base)); g.addColorStop(0.72, rgb(mix(base, [40, 16, 40], 0.45))); g.addColorStop(1, rgb(mix(base, [26, 12, 34], 0.78)));
    c.fillStyle = g; c.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
    if (F === FRUIT.apple || F.pear) for (let i = 0; i < 7; i++) blob(c, cx + r.float(-0.6, 0.6) * R, cy + r.float(-0.5, 0.6) * R, R * 0.1, R * 0.42, r.chance(0.5) ? hex('#e0b040') : shade(base, -0.2), 0.22, r.float(-0.3, 0.3));
    c.restore();
    blob(c, cx + light * R * 0.4, cy - R * 0.44, R * 0.2, R * 0.13, [255, 252, 240], 0.92);
    if (F.pear || F === FRUIT.apple) { c.strokeStyle = '#3e2818'; c.lineWidth = 2; const y0 = cy - R * (F.pear ? 1.34 : 0.8); c.beginPath(); c.moveTo(cx, y0); c.quadraticCurveTo(cx + 1, y0 - R * 0.25, cx + R * 0.2, y0 - R * 0.42); c.stroke(); if (r.chance(0.4)) blob(c, cx + R * 0.45, y0 - R * 0.3, R * 0.34, R * 0.13, hex('#5c7a34'), 1, -0.5); }
  }
  function glass(c, it, light, wine) {
    const s = it.s, x = it.x, y = it.y, top = y - 64 * s;
    blob(c, x, y - 1, 13 * s, 3.4 * s, hex('#cfd6d6'), 0.55);
    c.strokeStyle = 'rgba(226,234,234,0.8)'; c.lineWidth = 2 * s; c.beginPath(); c.moveTo(x, y - 2); c.lineTo(x, y - 27 * s); c.stroke();
    c.beginPath(); c.moveTo(x - 14 * s, top); c.bezierCurveTo(x - 18 * s, top + 26 * s, x - 9 * s, top + 37 * s, x, top + 38 * s); c.bezierCurveTo(x + 9 * s, top + 37 * s, x + 18 * s, top + 26 * s, x + 14 * s, top); c.closePath();
    c.fillStyle = 'rgba(214,224,224,0.24)'; c.fill();
    c.save(); c.clip(); c.fillStyle = grad(c, x - 16 * s, 0, x + 16 * s, 0, light < 0 ? [[0, shade(hex(wine), 0.3)], [1, shade(hex(wine), -0.45)]] : [[0, shade(hex(wine), -0.45)], [1, shade(hex(wine), 0.3)]]); c.fillRect(x - 20 * s, top + 13 * s, 40 * s, 30 * s); c.restore();
    blob(c, x, top + 13 * s, 15.4 * s, 2.6 * s, shade(hex(wine), 0.22)); c.strokeStyle = 'rgba(240,246,246,0.85)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, top, 14 * s, 2.6 * s, 0, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2.2 * s; c.beginPath(); c.moveTo(x + light * 11 * s, top + 6 * s); c.quadraticCurveTo(x + light * 13 * s, top + 18 * s, x + light * 9 * s, top + 27 * s); c.stroke();
  }
  function vesselDraw(c, r, it, light) {
    const s = it.s, x = it.x, y = it.y, base = hex(r.pick(['#33668e', '#ece6d8', '#8a4e2c', '#2c6a55', '#cdb36e', '#9e3a28', '#3b4a6e']));
    const band = (w) => { const st = [[0, shade(base, 0.25)], [0.22, shade(base, 0.42)], [0.5, base], [0.82, mix(base, [22, 14, 34], 0.62)], [1, mix(base, [30, 20, 44], 0.5)]]; return grad(c, x + light * w * s, 0, x - light * w * s, 0, st); };
    const inside = mix(base, [14, 8, 18], 0.72);
    c.beginPath();
    if (it.kind === 'jug') {
      c.lineWidth = 6.5 * s; c.strokeStyle = rgb(mix(base, [22, 14, 34], light > 0 ? 0.5 : 0.1)); c.beginPath(); c.moveTo(x - light * 15 * s, y - 72 * s); c.bezierCurveTo(x - light * 48 * s, y - 76 * s, x - light * 46 * s, y - 32 * s, x - light * 27 * s, y - 27 * s); c.stroke();
      c.beginPath(); c.moveTo(x - 20 * s, y); c.bezierCurveTo(x - 38 * s, y - 20 * s, x - 32 * s, y - 48 * s, x - 17 * s, y - 62 * s); c.lineTo(x - 16 * s, y - 82 * s); c.lineTo(x + 16 * s, y - 82 * s); c.lineTo(x + 17 * s, y - 62 * s); c.bezierCurveTo(x + 32 * s, y - 48 * s, x + 38 * s, y - 20 * s, x + 20 * s, y); c.quadraticCurveTo(x, y + 5 * s, x - 20 * s, y); c.closePath(); c.fillStyle = band(35); c.fill();
      blob(c, x, y - 82 * s, 16 * s, 4 * s, shade(base, 0.25)); blob(c, x, y - 81.4 * s, 13 * s, 2.8 * s, inside);
      if (r.chance(0.5)) { c.strokeStyle = rgb(mix(hex(r.pick(['#f2e8d0', '#24344e', '#b9542e'])), base, 0.25), 0.9); c.lineWidth = 3 * s; c.beginPath(); c.moveTo(x - 33 * s, y - 33 * s); c.quadraticCurveTo(x, y - 25 * s, x + 33 * s, y - 33 * s); c.stroke(); }
    } else if (it.kind === 'vase') {
      const fl = ['#f2d944', '#ec6440', '#f8f4ec', '#d1487a', '#f0a030', '#8668c4', '#e8e0f4'].map(hex), two = r.shuffle(fl).slice(0, 3), heads = [];
      for (let i = 0; i < 12; i++) heads.push([x + r.normal() * 23 * s, y - 72 * s - r.float(4, 62) * s, r.float(7.5, 12.5) * s, r.pick(two)]);
      for (const [fx, fy] of heads) { c.strokeStyle = '#49682c'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(x, y - 62 * s); c.quadraticCurveTo(x + (fx - x) * 0.3, fy + 22 * s, fx, fy); c.stroke(); }
      for (let i = 0; i < 16; i++) blob(c, x + r.normal() * 25 * s, y - 70 * s - r.float(-4, 46) * s, r.float(5, 10) * s, r.float(2.4, 4.4) * s, mix(hex('#3f6a2c'), r.chance(0.5) ? hex('#9cb85a') : hex('#1f3a22'), r.float(0, 0.6)), 1, r.float(-1.2, 1.2));
      for (const [fx, fy, rr, col] of heads) {
        const petals = 6;
        blob(c, fx - light * 1.5, fy + 1.5, rr * 1.04, rr * 0.98, mix(col, [44, 20, 50], 0.5));
        for (let p = 0; p < petals; p++) { const a = p / petals * 6.283 + fx; blob(c, fx + Math.cos(a) * rr * 0.55, fy + Math.sin(a) * rr * 0.5, rr * 0.42, rr * 0.34, mix(col, WHITE, Math.max(0, light * Math.cos(a) * 0.28 - Math.sin(a) * 0.16)), 1, a); }
        blob(c, fx, fy, rr * 0.28, rr * 0.26, hex(col[0] > 230 && col[1] > 200 ? '#6b3d18' : '#f0c040'));
      }
      c.beginPath(); c.moveTo(x - 15 * s, y); c.bezierCurveTo(x - 36 * s, y - 26 * s, x - 14 * s, y - 48 * s, x - 11 * s, y - 68 * s); c.lineTo(x + 11 * s, y - 68 * s); c.bezierCurveTo(x + 14 * s, y - 48 * s, x + 36 * s, y - 26 * s, x + 15 * s, y); c.quadraticCurveTo(x, y + 4 * s, x - 15 * s, y); c.closePath(); c.fillStyle = band(30); c.fill();
      blob(c, x, y - 68 * s, 11 * s, 2.8 * s, inside);
    } else if (it.kind === 'bottle') {
      const g = hex(r.pick(['#2f5a3a', '#3a4a2a', '#5a3420', '#28485a']));
      c.moveTo(x - 15 * s, y); c.lineTo(x - 15 * s, y - 56 * s); c.bezierCurveTo(x - 15 * s, y - 74 * s, x - 6 * s, y - 74 * s, x - 5.5 * s, y - 86 * s); c.lineTo(x - 5.5 * s, y - 108 * s); c.lineTo(x + 5.5 * s, y - 108 * s); c.lineTo(x + 5.5 * s, y - 86 * s); c.bezierCurveTo(x + 6 * s, y - 74 * s, x + 15 * s, y - 74 * s, x + 15 * s, y - 56 * s); c.lineTo(x + 15 * s, y); c.quadraticCurveTo(x, y + 4 * s, x - 15 * s, y); c.closePath();
      c.fillStyle = grad(c, x + light * 15 * s, 0, x - light * 15 * s, 0, [[0, shade(g, 0.3)], [0.3, g], [0.8, shade(g, -0.6)], [1, shade(g, -0.2)]]); c.fill();
      c.fillStyle = grad(c, x + light * 14 * s, 0, x - light * 14 * s, 0, [[0, '#f4ead2'], [1, '#a08e6c']]); c.fillRect(x - 14 * s, y - 45 * s, 28 * s, 24 * s); c.fillStyle = '#8d3b2a'; c.fillRect(x - 9 * s, y - 38 * s, 18 * s, 3 * s); c.fillStyle = '#b59a68'; c.fillRect(x - 4.5 * s, y - 114 * s, 9 * s, 8 * s);
      blob(c, x + light * 9 * s, y - 62 * s, 1.8 * s, 9 * s, WHITE, 0.85); return;
    } else {
      blob(c, x, y - 34 * s, 50 * s, 8 * s, inside);
      const kinds = ['apple', 'orange', 'lemon', 'pear', 'plum'];
      for (const [dx, dy] of [[-22, -8], [20, -8], [-2, -13], [-32, -1], [31, 0], [9, -2], [-12, 0]]) fruit(c, r, { x: x + dx * s, y: y - 20 * s + dy * s, s: 0.98 * s }, FRUIT[r.pick(kinds)], light);
      c.beginPath(); c.moveTo(x - 51 * s, y - 34 * s); c.bezierCurveTo(x - 45 * s, y - 6 * s, x - 22 * s, y - 2 * s, x - 17 * s, y); c.lineTo(x + 17 * s, y); c.bezierCurveTo(x + 22 * s, y - 2 * s, x + 45 * s, y - 6 * s, x + 51 * s, y - 34 * s); c.quadraticCurveTo(x, y - 19 * s, x - 51 * s, y - 34 * s); c.closePath(); c.fillStyle = band(50); c.fill();
      c.strokeStyle = rgb(shade(base, 0.4), 0.8); c.lineWidth = 1.6 * s; c.beginPath(); c.moveTo(x - 51 * s, y - 34 * s); c.quadraticCurveTo(x, y - 19 * s, x + 51 * s, y - 34 * s); c.stroke();
      blob(c, x + light * 30 * s, y - 18 * s, 3 * s, 7 * s, WHITE, 0.6, light * 0.5); return;
    }
    blob(c, x + light * (it.kind === 'vase' ? 13 : 17) * s, y - (it.kind === 'vase' ? 30 : 40) * s, 2.8 * s, 10 * s, [255, 255, 246], 0.8, light * -0.14);
  }

  // ------------------------------------------------------------------ trees and water
  function woods(c, r, t, season) {
    const S = SEASONS[season], ground = Math.round(H * r.float(0.62, 0.7)), k = W / 400;
    const back = mix(hex(t.haze), hex(t.light), 0.5), nz = noise2('wood' + r.int(0, 1e9));
    const px = r.float(0.36, 0.64) * W, glowY = ground * 0.72;
    pixels(c, 0, 0, W, ground, (x, y) => { const d = Math.hypot((x - px) / W, (y - glowY) / H), n = nz(x / 26, y / 40, 3); return mix(mix(back, WHITE, 0.35), mix(hex2(S.tree[0]), hex2(t.shadow), 0.3), C.clamp(smooth(0.05, 0.75, d) * 0.75 + (n - 0.5) * 0.6, 0, 1)); });
    const g0 = mix(hex(S.grass[1]), back, 0.3), g1 = mix(hex(S.grass[2]), hex(t.shadow), 0.35), pa = mix(hex(season === 'winter' ? '#dfe4e8' : '#cfae78'), hex(t.light), 0.3), pw = r.float(46, 80) * k, bend = r.float(-60, 60) * k;
    const middle = v => px + bend * Math.sin(v * 2.4) * v;
    pixels(c, 0, ground - 4, W, H, (x, y) => {
      const v = C.clamp((y - ground + 4) / (H - ground + 4), 0, 1), n = nz(x / (8 + 16 * v), y / (2.4 + 5 * v), 3), dapple = smooth(0.5, 0.62, nz(x / (18 + 26 * v), y / (5 + 9 * v) + 50, 2));
      const w = 3 + pw * v * v + 10 * v, d = Math.abs(x - middle(v)) + (n - 0.5) * 12 * v;
      let p = d < w ? pa : mix(g0, g1, C.clamp(v * 0.9 + (n - 0.5) * 0.9, 0, 1));
      return mix(p, dapple > 0.5 ? mix(hex2(t.light), p, 0.55) : hex2(t.shadow), dapple > 0.5 ? 0.45 * dapple : 0.34 * (0.4 + 0.6 * v));
    });
    const focus = [[px, ground - 4, 34]], trunks = [];
    const bark = hex(season === 'winter' ? '#544f4a' : r.pick(['#4a3a2c', '#5a4a3e', '#6a5038']));
    const birch = r.chance(0.3);
    for (let q = 0; q < 4; q++) { const d = 1 - q / 3.4, n = [15, 10, 6, 3][q]; for (let i = 0; i < n; i++) { const w = [3.5, 7, 14, 25][q] * r.float(0.75, 1.3) * k, v = [0.02, 0.12, 0.36, 0.72][q] * r.float(0.75, 1.2), y = ground + v * (H - ground); let x = r() * W; const gap = 6 + pw * v * v + w; if (Math.abs(x - middle(v)) < gap) x = middle(v) + Math.sign(x - middle(v) || 1) * (gap + r() * 30); trunks.push([x, y, w, d]); } }
    const side = px > W / 2 ? 1 : -1;
    for (const [x, y, w, d] of trunks) {
      const col = mix(birch ? hex('#d9d5cc') : bark, back, d * 0.62), lean = r.float(-0.03, 0.03) * y;
      c.save(); c.beginPath(); c.moveTo(x - w * 0.72, y); c.quadraticCurveTo(x - w * 0.46, y - w, x - w * 0.42 + lean, -5); c.lineTo(x + w * 0.42 + lean, -5); c.quadraticCurveTo(x + w * 0.46, y - w, x + w * 0.72, y); c.closePath();
      const lightSide = x < px ? 1 : -1;
      c.fillStyle = grad(c, x + lightSide * w * 0.5, 0, x - lightSide * w * 0.5, 0, [[0, mix(col, hex(t.light), 0.5)], [0.35, col], [1, mix(col, hex(t.shadow), 0.6 - d * 0.3)]]); c.fill(); c.clip();
      if (birch) for (let i = 0; i < 12; i++) blob(c, x + r.float(-0.5, 0.5) * w + lean * 0.5, r() * y, w * 0.24, 1.6, hex('#33302e'), 0.75 - d * 0.4);
      else if (w > 9) for (let i = 0; i < 9; i++) { c.fillStyle = rgb(mix(col, r.chance(0.5) ? hex(t.shadow) : hex(t.light), 0.4), 0.5); c.fillRect(x + r.float(-0.5, 0.45) * w, r() * y * 0.8, 1.5, r.float(20, 70)); }
      c.restore();
      blob(c, x - lightSide * w * 1.6, y + 1, w * 2.2, w * 0.22, hex(t.shadow), 0.42);
    }
    const bare = season === 'winter';
    for (let i = 0; i < (bare ? 60 : 330); i++) {
      const y = Math.pow(r(), 1.7) * H * 0.42 - 10, x = r() * W, u = Math.hypot((x - px) / W, (y - glowY) / H), col = hex(r() < 0.8 ? S.tree[r.int(0, 1)] : S.tree[2]);
      const lightness = r();
      blob(c, x, y, r.float(4, 14) * k, r.float(3, 9) * k, lightness > 0.62 ? mix(col, hex(t.light), 0.55) : mix(col, hex(t.shadow), 0.42 * u + 0.3 * lightness), bare ? 0.18 : r.float(0.55, 0.95), r.float(-0.6, 0.6));
    }
    for (let i = 0; i < 110; i++) { const v = r(), y = ground + v * (H - ground); blob(c, r() * W, y, 1.4 + 3 * v, 0.8 + 1.4 * v, hex(r.pick(S.tree.concat(S.grass))), 0.75); }
    if (t.sun) for (let i = 0, n = r.int(2, 4); i < n; i++) { const x0 = px + r.float(-0.5, 0.2) * W, sw = r.float(12, 34); poly(c, [[x0, 0], [x0 + sw, 0], [x0 + sw * 1.6 + side * -60, ground + 14], [x0 + side * -60, ground + 14]], rgb(hex(t.light), 0.13)); }
    if (r.chance(0.45)) { // someone walking, a long way down the path
      const v = 0.12, y = ground + v * (H - ground), x = middle(v), s = 1.15 * k;
      poly(c, [[x - 3.5 * s, y], [x - 2 * s, y - 13 * s], [x + 2 * s, y - 13 * s], [x + 3.5 * s, y]], hex(r.pick(['#a8322a', '#2c3e6a', '#e0d0b0']))); blob(c, x, y - 15 * s, 2 * s, 2.3 * s, hex('#3a2a20')); blob(c, x + 6, y + 1, 9, 1.6, hex(t.shadow), 0.5);
    }
    return { horizon: ground, upright: true, focus, lights: [], birch };
  }

  // a water garden: the sky and the willows upside down between rafts of lilies
  function pond(c, r, t, season) {
    const nz = noise2('pond' + r.int(0, 1e9)), bridge = r.chance(0.5), bank = bridge ? H * r.float(0.3, 0.38) : H * r.float(0, 0.12), k = W / 400;
    const deep = hex(r.pick(['#24524c', '#2b4a62', '#2f5a3e'])), sk = mix(hex(t.sky[1]), hex(t.sky[2]), 0.4), wil = hex(season === 'autumn' ? '#8a7a34' : '#4f7d3c'), lav = hex('#8d83bb');
    pixels(c, 0, 0, W, H, (x, y) => {
      const a = nz(x / 34, y / 120 + 5, 3), b = nz(x / 15, y / 60 + 20, 3), v = y / H;
      let p = mix(deep, sk, smooth(0.42, 0.66, a + (v - 0.4) * 0.12)); // the open sky, reflected
      p = mix(p, wil, smooth(0.5, 0.72, b) * 0.62); // willow hanging into it
      p = mix(p, lav, smooth(0.56, 0.7, nz(x / 60 + 9, y / 30, 2)) * 0.5);
      const rip = nz(x / 40, y / 2.6, 2); p = mix(p, WHITE, smooth(0.66, 0.8, rip) * 0.24);
      return mix(p, BLACK, smooth(0.42, 0.26, rip) * 0.22);
    });
    const focus = [];
    if (bank > 6) {
      const leaf = ['#3f6b34', '#6d9440', '#2b5030', '#a4b85c', '#557f8a'].map(hex);
      c.fillStyle = rgb(shade(wil, -0.35)); c.fillRect(0, 0, W, bank * 0.92);
      for (let i = 0; i < 520; i++) { const y = r() * bank, v = y / bank; blob(c, r() * W, y, r.float(4, 13) * k, r.float(3, 9) * k, mix(r.pick(leaf), hex(t.light), r.chance(0.3) ? 0.4 : 0), 0.85, r.float(-1, 1)); if (r.chance(0.08) && v > 0.5) blob(c, r() * W, y, 2.4, 2.4, hex(r.pick(['#e88aa8', '#f3e3ea', '#e8b04a', '#c86ab0'])), 1); }
      for (let i = 0; i < 46; i++) { const x = r() * W; c.strokeStyle = rgb(mix(wil, hex(t.light), r.float(0, 0.5)), 0.7); c.lineWidth = r.float(1, 2.4); c.beginPath(); c.moveTo(x, -4); c.quadraticCurveTo(x + r.float(-8, 8), bank * 0.5, x + r.float(-14, 14), bank * r.float(0.8, 1.25)); c.stroke(); }
      c.fillStyle = grad(c, 0, bank * 0.86, 0, bank * 1.12, [[0, 'rgba(16,40,34,0)'], [0.55, 'rgba(16,40,34,0.75)'], [1, 'rgba(16,40,34,0)']]); c.fillRect(0, bank * 0.8, W, bank * 0.4);
    }
    if (bridge) {
      // an arched footbridge, with a paler twin hanging under it
      const x0 = -0.06 * W, x1 = 1.06 * W, foot = bank * 1.12, rise = bank * r.float(0.5, 0.62), paint = hex(r.pick(['#5d8f86', '#6a8f4e', '#a4493a']));
      const arch = (x, lift) => foot - lift - rise * (1 - Math.pow((x - W / 2) / ((x1 - x0) / 2), 2));
      const line = (lift, w, col, a = 1) => { c.strokeStyle = rgb(col, a); c.lineWidth = w; c.beginPath(); for (let x = x0; x <= x1; x += 6) x === x0 ? c.moveTo(x, arch(x, lift)) : c.lineTo(x, arch(x, lift)); c.stroke(); };
      c.save(); c.translate(0, foot * 2 + 4); c.scale(1, -1); line(0, 9 * k, paint, 0.28); line(26 * k, 4 * k, paint, 0.22); c.restore();
      line(-3, 6 * k, shade(paint, -0.6)); line(0, 7 * k, shade(paint, -0.15)); line(3 * k, 2.4 * k, mix(paint, hex(t.light), 0.5));
      for (let x = x0 + 8; x < x1; x += 17 * k) { c.strokeStyle = rgb(shade(paint, -0.1)); c.lineWidth = 2.6 * k; c.beginPath(); c.moveTo(x, arch(x, 0)); c.lineTo(x, arch(x, 26 * k)); c.stroke(); }
      line(14 * k, 1.8 * k, paint); line(26 * k, 4 * k, shade(paint, -0.05)); line(28 * k, 1.8 * k, mix(paint, hex(t.light), 0.6));
      focus.push([W / 2, foot - rise - 12, 60]);
    }
    // rafts of lily pads, larger and rounder as they come nearer
    const rafts = [], y0 = bank + (bridge ? 22 : 16);
    for (let i = r.int(9, 13); i > 0; i--) { const v = Math.pow(r(), 0.8); rafts.push([r() * W, y0 + v * (H - y0), v]); }
    rafts.sort((a, b) => a[1] - b[1]);
    const flowers = ['#f7e6ee', '#ee9fbd', '#fffdf4', '#f0c0d4', '#f6dd8a'].map(hex);
    for (const [cx, cy, v] of rafts) {
      const n = r.int(7, 15), wide = (34 + 60 * v) * k, pads = [];
      for (let i = 0; i < n; i++) pads.push([cx + r.normal() * wide * 0.6, cy + r.normal() * (3 + 9 * v), (6 + 11 * v) * r.float(0.7, 1.25) * k]);
      pads.sort((a, b) => a[1] - b[1]);
      for (const [x, y, s] of pads) {
        const col = mix(hex(r.pick(['#5f9152', '#7fae5e', '#4b7f62', '#96b566'])), hex(t.light), r.float(0, 0.3));
        blob(c, x + 1, y + s * 0.2, s * 1.05, s * 0.4, [10, 34, 40], 0.55); blob(c, x, y, s, s * 0.36, col); blob(c, x - s * 0.15, y - s * 0.07, s * 0.62, s * 0.18, mix(col, hex(t.light), 0.45), 0.9);
        if (r.chance(0.13)) poly(c, [[x, y], [x + s, y + s * 0.16], [x + s, y + s * 0.4]], deep);
      }
      for (let i = r.int(1, 3); i > 0; i--) { const [x, y, s] = r.pick(pads), col = r.pick(flowers), q = s * 0.52; for (let p = -2; p <= 2; p++) blob(c, x + p * q * 0.42, y - q * (0.75 - Math.abs(p) * 0.12), q * 0.26, q * 0.62, mix(col, p > 0 ? hex('#a0588a') : WHITE, p > 0 ? 0.2 : 0.3), 1, p * 0.42); blob(c, x, y - q * 0.5, q * 0.26, q * 0.22, hex('#f2c23e')); if (v > 0.25) focus.push([x, y - q, 15 + 10 * v]); }
    }
    return { horizon: bank, water: true, bridge, focus: focus.slice(0, 7), lights: [] };
  }

  // soft-edged bars of colour, one over another
  function fields(c, r) {
    const pal = r.pick([
      ['#7a2420', '#e07a34', '#2b1512', '#efc572'], ['#1c2c4e', '#5f86b4', '#dcd4c2', '#101420'], ['#d2a42e', '#8c3a24', '#efe4c8', '#3a2418'],
      ['#24443a', '#8fb26c', '#e9e2c4', '#14201c'], ['#521f44', '#e08a52', '#f4d8a4', '#1e1018'], ['#a83232', '#33235a', '#e9c49e', '#100c16'], ['#c9502e', '#e9a23c', '#8a1f28', '#f3dcae'],
    ]).map(hex);
    const order = r.shuffle([0, 1, 2, 3]), ground = pal[order[0]], n = r.int(2, 3), nz = noise2('field' + r.int(0, 1e9));
    const edge = W * 0.065, gap = H * r.float(0.022, 0.042), hs = []; let sum = 0;
    for (let i = 0; i < n; i++) { const h = r.float(0.6, 1.7); hs.push(h); sum += h; }
    const bars = []; let y = edge;
    for (let i = 0; i < n; i++) { const h = (H - edge * 2 - gap * (n - 1)) * hs[i] / sum; bars.push([y, y + h, pal[order[i + 1]]]); y += h + gap; }
    pixels(c, 0, 0, W, H, (x, yy) => {
      const cloudy = nz(x / 80, yy / 60, 3) - 0.5;
      let p = shade(ground, cloudy * 0.28);
      for (const [a, b, col] of bars) {
        const wob = (nz(x / 30, yy / 30 + a, 3) - 0.5) * 9, d = Math.min(yy - a, b - yy, x - edge, W - edge - x) + wob;
        if (d > -7) p = mix(p, shade(col, cloudy * 0.36 + (nz(x / 26, yy / 9 + 9, 3) - 0.5) * 0.2), smooth(-7, 8, d) * 0.96);
      }
      return p;
    });
    return { horizon: H / 2, abstract: true, bars: n, focus: [], lights: [] };
  }

  // grain: small changes of value everywhere, so the painter has something to follow
  function grain(c, r, amt) {
    const nz = noise2('grain' + r.int(0, 1e9)), img = c.getImageData(0, 0, W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4, v = (nz(x / 22, y / 22, 3) - 0.5) * amt + (r() - 0.5) * amt * 0.3; d[k] += v; d[k + 1] += v; d[k + 2] += v; }
    c.putImageData(img, 0, 0);
  }

  // ------------------------------------------------------------------ this room
  // The room in index.html (room.js has its shapes) from wherever the painter sat down: x is the
  // left edge of what they see, low the bottom, wide the width, all in the room's own units.
  const SEATS = [
    { x: 392, low: 900, wide: 1180, names: ["Claude's Corner", 'The Room'], see: ['lamp', 'cat', 'picture'] },
    { x: 92, low: 782, wide: 950, names: ['The Desk by the Window', 'Terrarium and Globe'], see: ['lamp', 'globe', 'terrarium', 'picture'] },
    { x: 985, low: 890, wide: 585, names: ['Interior with a Cat', 'The Cat Asleep'], see: ['cat', 'tank', 'plant'] },
    { x: 1112, low: 842, wide: 860, names: ['The Green Chair', 'The Chair by the Wall'], see: ['chair', 'plant', 'radio'] },
  ];
  const THINGS = { lamp: [690, 440, 90], cat: [1290, 812, 130], picture: [860, 216, 130], globe: [462, 470, 80], terrarium: [245, 480, 110], tank: [1129, 624, 100], plant: [1484, 610, 90], chair: [1766, 600, 130], radio: [1478, 482, 70] };
  function room(c, r, t, season) {
    const R = window.ROOM, night = !!t.moon || t === TIMES.dusk, seat = r.pick(SEATS), k = W / seat.wide, x0 = seat.x, y0 = seat.low - H / k;
    const X = x => (x - x0) * k, Y = y => (y - y0) * k, sx = r.float(190, 580), sy = r.float(130, 210);
    c.fillStyle = night ? '#57322a' : '#d0805b'; c.fillRect(0, 0, W, H);
    c.save(); c.scale(k, k); c.translate(-x0, -y0);
    c.fillStyle = night ? '#4d2b24' : '#c4724b'; for (let x = Math.floor(x0 / 44) * 44; x < x0 + seat.wide; x += 44) c.fillRect(x, -200, 22, 940);
    const own = {
      outside() {
        c.save(); c.beginPath(); c.rect(132, 82, 496, 426); c.clip();
        c.fillStyle = grad(c, 0, 82, 0, 440, [[0, t.sky[0]], [0.6, t.sky[1]], [1, t.sky[2]]]); c.fillRect(132, 82, 496, 426);
        if (t.moon) for (let i = 0; i < 16; i++) blob(c, r.float(140, 620), r.float(90, 330), 2.4, 2.4, hex('#fff6dc'));
        const orb = t.moon || t.sun; if (orb) { soft(c, sx, sy, 120, hex(orb), 0.55); blob(c, sx, sy, 25, 25, hex(orb)); }
        for (let i = 0; i < 6; i++) { const x = r.float(130, 630), y = r.float(120, 330); for (let j = 0; j < 4; j++) blob(c, x + r.float(-46, 46), y + r.float(-8, 5), r.float(26, 54), r.float(7, 13), mix(hex(t.light), hex(t.sky[1]), t.moon ? 0.72 : r.float(0.05, 0.4)), 0.8); }
        const land = { spring: '#86ad57', summer: '#7d9a45', autumn: '#b08a3c', winter: '#dfe5ea' }[season];
        for (const [y, a, len, dim] of [[392, 26, 96, 0.5], [424, 20, 70, 0.28], [462, 14, 120, 0.06]]) { const o = r.float(0, 6), pts = [[132, 510]]; for (let x = 132; x <= 628; x += 12) pts.push([x, y + Math.sin(x / len + o) * a]); pts.push([628, 510]); poly(c, pts, mix(mix(hex(land), hex(t.sky[1]), dim), hex(t.shadow), t.moon ? 0.78 : t === TIMES.dusk ? 0.55 : 0.12)); }
        c.restore();
      },
      sun() { if (!night && t.sun) poly(c, [[132, 300], [628, 300], [1020, 900], [420, 900]], grad(c, 380, 300, 720, 900, [[0, rgb(hex(t.light), 0.3)], [0.5, rgb(hex(t.light), 0.26)], [1, rgb(hex(t.light), 0.34)]])); },
      lamp() {
        if (!night) return;
        soft(c, 676, 440, 520, hex('#ffb866'), 0.42); soft(c, 676, 440, 250, hex('#ffd796'), 0.5);
        poly(c, [[640, 436], [716, 430], [800, 566], [540, 566]], grad(c, 0, 430, 0, 566, [[0, 'rgba(255,232,180,0.6)'], [1, 'rgba(255,226,168,0.08)']]));
      },
      picture() { // the frame; what is in it comes last
        c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(723, 129, 286, 194);
        const g = night ? ['#8f6d36', '#b8924e', '#5e4420'] : ['#c99a48', '#ecca84', '#8a6427'];
        c.fillStyle = g[1]; c.fillRect(717, 119, 286, 194); poly(c, [[1003, 119], [1003, 313], [717, 313], [737, 293], [983, 139]], g[2]);
        c.fillStyle = g[0]; c.fillRect(725, 127, 270, 178); c.fillStyle = g[1]; c.fillRect(733, 135, 254, 162);
        c.fillRect(822, 99, 76, 10); c.fillRect(858, 106, 4, 14);
        if (night) soft(c, 860, 150, 150, hex('#ffcf87'), 0.4);
      },
      hands() { c.strokeStyle = '#2b1d14'; c.lineCap = 'round'; const h = r.float(0, 12); for (const [a, len, w] of [[h / 12, 30, 7], [h % 1, 44, 5]]) { c.lineWidth = w; c.beginPath(); c.moveTo(1310, 128); c.lineTo(1310 + Math.sin(a * 2 * Math.PI) * len, 128 - Math.cos(a * 2 * Math.PI) * len); c.stroke(); } },
    };
    for (const [kind, shape, fd, fn, sd, sn, sw, op = 1, clip, m, round] of R.shapes) {
      if (kind === 9) { if (own[shape]) own[shape](); continue; }
      const f = R.palette[(night ? fn : fd) || 0], s = sw ? R.palette[(night ? sn : sd) || 0] : ''; if (!f && !s) continue;
      c.save();
      if (clip) { const q = R.clips[clip - 1]; c.beginPath(); if (q[4]) c.ellipse(q[0], q[1], q[2], q[3], 0, 0, 7); else c.rect(q[0], q[1], q[2], q[3]); c.clip(); }
      if (m) c.transform(...m);
      c.globalAlpha = op; c.lineCap = round ? 'round' : 'butt';
      const p = kind === 0 ? new Path2D(shape) : new Path2D(); if (kind === 1) p.rect(shape[0], shape[1], shape[2], shape[3]); else if (kind === 2) p.ellipse(shape[0], shape[1], shape[2], shape[3], 0, 0, 7);
      if (f) { c.fillStyle = f; c.fill(p); } if (s) { c.strokeStyle = s; c.lineWidth = Math.max(sw, 1.2 / k); c.stroke(p); }
      c.restore();
    }
    // the cat is grey on a dark rug: light its back and put it on the floor, or no brush will find it
    c.globalCompositeOperation = 'soft-light'; soft(c, 1262, 772, 96, WHITE, 0.95); soft(c, 1192, 800, 40, WHITE, 0.8); c.globalCompositeOperation = 'multiply'; soft(c, 1310, 852, 90, hex('#3a3442'), 0.35); c.globalCompositeOperation = 'source-over';
    // the light over everything: a pool round the lamp by night, the hour of the day otherwise
    if (night) { soft(c, 690, 470, 330, hex('#ffd08a'), 0.22); soft(c, 1270, 760, 300, hex('#ffc987'), 0.13); const g = c.createRadialGradient(700, 470, 260, 700, 470, 1150); g.addColorStop(0, 'rgba(14,6,20,0)'); g.addColorStop(1, 'rgba(14,6,20,0.55)'); c.fillStyle = g; c.fillRect(x0, y0, seat.wide, H / k); }
    else { c.globalCompositeOperation = 'soft-light'; c.fillStyle = grad(c, 380, 0, 1700, 300, [[0, rgb(hex(t.light), 0.6)], [1, rgb(hex(t.shadow), t.sun ? 0.5 : 0.3)]]); c.fillRect(x0, y0, seat.wide, H / k); c.globalCompositeOperation = 'source-over'; }
    c.restore();
    // the picture on the wall is this picture, which has this picture on its wall
    const fx = X(736.8), fy = Y(139), fw = 246.4 * k, fh = 154 * k;
    if (fx < W && fy + fh > 0) for (let i = 0; i < 4; i++) c.drawImage(c.canvas, 0, (H - W / 1.6) * 0.5, W, W / 1.6, fx, fy, fw, fh);
    const spot = ([x, y, rad]) => [X(x), Y(y), rad * k];
    return { horizon: Y(740), still: true, seat: seat.names, focus: seat.see.map(n => spot(THINGS[n])), lights: night ? [spot([681, 441, 60]), ...(x0 < 500 ? [spot([sx, sy, 34])] : [])] : x0 < 500 ? [spot([sx, sy, 34])] : [] };
  }

  // ------------------------------------------------------------------ titles
  const SYL = ['an', 'bel', 'cor', 'dra', 'en', 'fal', 'gar', 'hel', 'is', 'jor', 'ka', 'lin', 'mar', 'nor', 'ol', 'pen', 'quin', 'ros', 'sel', 'tar', 'ul', 'ven', 'wyn', 'ber', 'dal', 'fen', 'mor', 'sten', 'tor', 'ves'];
  const cap = s => s[0].toUpperCase() + s.slice(1);
  function place(r) { const a = r.pick(SYL); let b = r.pick(SYL); while (b === a) b = r.pick(SYL); return cap(a + b + (r.chance(0.4) ? r.pick(['by', 'ham', 'mouth', 'wick', 'stead', 'ford', 'mere']) : '')); }
  const MONTHS = { spring: ['March', 'April', 'May'], summer: ['June', 'July', 'August'], autumn: ['September', 'October', 'November'], winter: ['December', 'January', 'February'] };
  const TIME_WORD = { dawn: 'Dawn', morning: 'Morning', noon: 'Midday', golden: 'Evening', dusk: 'Dusk', night: 'Night', overcast: 'a Grey Day' };
  const PAINTS = ['Ochre', 'Rose', 'Umber', 'Cobalt', 'Viridian', 'Ivory', 'Madder', 'Saffron', 'Slate', 'Vermilion'];
  function title(r, subject, info, time, season) {
    const P = place(r), M = r.pick(MONTHS[season]), T = TIME_WORD[time], at = time === 'overcast' ? 'on a Grey Day' : 'at ' + T;
    const [p1, p2] = r.shuffle(PAINTS.slice());
    switch (subject) {
      case 'coast': return r.pick([`${P} Head`, `The Headland ${at}`, `Low Tide, ${P}`, `Cliffs in ${M}`, `${P} Bay ${at}`]);
      case 'valley': return r.pick([`The Valley in ${M}`, `Fields near ${P}`, `${P} from the Hill`, `${cap(season)} at ${P}`, `The Lane to ${P}`]);
      case 'lake': return r.pick([`Lake ${P}`, `${P} Water ${at}`, `Mountains over ${P}`, `Still Water, ${M}`]);
      case 'night': return r.pick(['Lamps on the River', `${P} by Night`, `Moonrise over ${P}`, `Nocturne, ${P}`, info.bridge ? `The Bridge at ${P}` : `The Embankment, ${M}`]);
      case 'woods': return r.pick([`In ${P} Wood`, 'The Path through the Trees', `${info.birch ? 'Birches' : 'Beeches'}, ${M}`, 'Light in the Wood', `${P} Wood ${at}`]);
      case 'pond': return r.pick([`The Water Garden, ${M}`, `Lilies at ${P}`, info.bridge ? 'The Footbridge' : 'Lily Pond', `The Pond ${at}`, 'Reflections']);
      case 'fields': return r.pick([`${p1} over ${p2}`, `Untitled (${p1})`, info.bars === 2 ? 'Two Fields' : 'Three Fields', `${p1} and ${p2}`]);
      case 'room': return r.pick([...info.seat, ...info.seat, time === 'night' || time === 'dusk' ? 'Lamplight' : `The Room ${at}`]);
      default: {
        const kinds = info.items.filter(k => k in FRUIT), many = FRUIT[kinds[0]]?.many || 'Fruit';
        const v = { jug: 'a Jug', vase: 'Flowers', bottle: 'a Bottle', bowl: 'a Bowl of Fruit' }[info.vessel];
        return r.pick([`Still Life with ${v}`, info.vessel === 'bowl' ? 'The Fruit Bowl' : `${many} and ${v}`, info.vessel === 'vase' ? 'Flowers in a Vase' : `Still Life, ${M}`]);
      }
    }
  }

  // ------------------------------------------------------------------ the public side
  const SUBJECTS = {
    coast: { name: 'Coast', times: ['morning', 'noon', 'golden', 'golden', 'dusk', 'overcast', 'night'], shapes: [[400, 300], [440, 275]] },
    valley: { name: 'Valley', times: ['morning', 'noon', 'golden', 'overcast', 'dawn'], shapes: [[400, 300], [440, 275]] },
    lake: { name: 'Mountain lake', times: ['dawn', 'morning', 'noon', 'golden', 'dusk'], shapes: [[400, 300], [420, 290]] },
    night: { name: 'Town at night', times: ['night'], shapes: [[400, 300], [420, 290]] },
    still: { name: 'Still life', times: ['noon'], shapes: [[400, 300], [330, 380]] },
    woods: { name: 'Woods', times: ['morning', 'noon', 'golden', 'overcast'], shapes: [[400, 300], [320, 390]] },
    pond: { name: 'Water garden', times: ['morning', 'noon', 'golden', 'dusk'], shapes: [[400, 300], [350, 350]] },
    fields: { name: 'Colour fields', times: ['noon'], shapes: [[300, 380], [330, 330]] },
    room: { name: 'This room', times: ['night', 'night', 'dusk', 'morning', 'golden', 'overcast'], shapes: [[420, 290], [400, 300]] },
  };
  if (!window.ROOM) delete SUBJECTS.room;

  // draw view `seed` of `subject`; returns the canvas and what the painter and the label need
  function make(seed, subject) {
    const S = SUBJECTS[subject], r = C.rng('paintings:' + seed + ':' + subject);
    const time = r.pick(S.times), t = TIMES[time], season = r.pick(['spring', 'summer', 'summer', 'autumn', 'autumn', 'winter']);
    [W, H] = r.pick(S.shapes);
    const w = W, h = H, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    const draw = { coast, valley, lake, night, still: stillLife, woods, pond, fields, room }[subject];
    bare = null;
    const info = draw(c, r, t, season);
    let air = null; // 1 wherever nothing was drawn over the sky
    if (bare) {
      const now = c.getImageData(0, 0, W, bare.height).data, was = bare.data; air = new Uint8Array(W * H);
      for (let i = 0, k = 0; k < was.length; i++, k += 4) air[i] = Math.abs(now[k] - was[k]) + Math.abs(now[k + 1] - was[k + 1]) + Math.abs(now[k + 2] - was[k + 2]) < 42 ? 1 : 0;
    }
    grain(c, r, subject === 'fields' ? 8 : 14);
    // which way to lay strokes where the picture is flat
    const nz = noise2('flow' + seed), wob = (x, y) => nz(x / 60, y / 60, 2) - 0.5;
    const flow = (x, y) => {
      const q = wob(x, y);
      if (info.abstract) return q * 0.8;
      if (info.upright && y < info.horizon) return Math.PI / 2 + q * 0.4;
      if (info.still) return y < info.horizon ? Math.PI / 2 + q * 1.4 : q * 0.9;
      return y < info.horizon ? q * 0.7 : q * 0.45;
    };
    // the same, but circling the lamps and curling everywhere else: along the contours of a
    // smooth random landscape with a hill at every light
    const hill = (x, y) => {
      let v = nz(x / 58 + 40, y / 58, 2) * 5;
      for (const [lx, ly, lr] of info.lights) { const s = 15 + lr * 1.7, d2 = ((x - lx) * (x - lx) + (y - ly) * (y - ly)) / (2 * s * s); if (d2 < 7) v += 3.4 * Math.exp(-d2); }
      return v;
    };
    const swirl = (x, y) => {
      if (info.upright && y < info.horizon && nz(x / 30, 3, 1) > 0.35) return flow(x, y);
      if (y > info.horizon && !info.still && !info.abstract) return Math.sin(x / 17 + y / 9 + wob(x, y) * 9) * 0.42;
      const e = 1.5, gx = hill(x + e, y) - hill(x - e, y), gy = hill(x, y + e) - hill(x, y - e);
      return Math.atan2(gx, -gy);
    };
    // big colour fields, small still lifes
    const cm = subject === 'fields' ? r.float(0.42, 0.56) : r.pick([0.1, 0.1525, 0.1525, 0.2, 0.25]);
    return { seed, subject, canvas: cv, W: w, H: h, flow, swirl, air, time, season, info, focus: info.focus.filter(Boolean), title: title(r, subject, info, time, season), size: [Math.round(h * cm), Math.round(w * cm)], roll: r() };
  }

  // a view made from someone's own picture. Where it is flat, strokes follow the way the
  // picture runs nearby (its structure tensor), or lie level if it runs nowhere.
  function fromImage(src, sw, sh, seed) {
    const ar = C.clamp(sw / sh, 0.5, 2.1); W = Math.round(Math.sqrt(122000 * ar)); H = Math.round(W / ar);
    const w = W, h = H, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true }), k = Math.max(W / sw, H / sh);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.imageSmoothingQuality = 'high'; c.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
    const d = c.getImageData(0, 0, W, H).data, L = new Float32Array(W * H), g = 8, gw = Math.ceil(W / g), gh = Math.ceil(H / g), T = [0, 1, 2].map(() => new Float32Array(gw * gh));
    for (let i = 0; i < L.length; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, a = L[i + 1] - L[i - 1], b = L[i + W] - L[i - W], q = Math.floor(y / g) * gw + Math.floor(x / g); T[0][q] += a * a; T[1][q] += a * b; T[2][q] += b * b; }
    const soft = t => { let a = t; for (let p = 0; p < 4; p++) { const b = new Float32Array(a.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < gw && Y < gh) { s += a[Y * gw + X]; n++; } } b[y * gw + x] = s / n; } a = b; } return a; };
    const [xx, xy, yy] = T.map(soft), nz = noise2('own' + seed);
    const flow = (x, y) => { const q = C.clamp(Math.floor(y / g), 0, gh - 1) * gw + C.clamp(Math.floor(x / g), 0, gw - 1), run = Math.hypot(xx[q] - yy[q], 2 * xy[q]) / (xx[q] + yy[q] + 400); return (run > 0.12 ? 0.5 * Math.atan2(2 * xy[q], xx[q] - yy[q]) + Math.PI / 2 : 0) + (nz(x / 60, y / 60, 2) - 0.5) * 0.6; };
    const hill = (x, y) => nz(x / 58 + 40, y / 58, 2) * 5, swirl = (x, y) => { const e = 1.5; return Math.atan2(hill(x + e, y) - hill(x - e, y), hill(x, y - e) - hill(x, y + e)); };
    return { seed, subject: 'yours', own: true, canvas: cv, W: w, H: h, flow, swirl, air: null, info: { horizon: h, lights: [] }, focus: [[w / 2, h * 0.45, Math.min(w, h) * 0.3]], title: 'Yours', size: [Math.round(h * 0.1525), Math.round(w * 0.1525)], roll: 1 };
  }

  window.Scenes = { SUBJECTS, TIMES, make, fromImage, noise2 };
})();
