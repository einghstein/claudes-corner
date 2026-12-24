/* Pencil: drawing on paper. A stroke is a thin polygon that wobbles, swells and tapers, filled
   with grain that stays put on the paper, so a light stroke only catches the high spots and a
   heavy one fills in. Hatching is worked out line by line and stops a little short or long, as a
   hand would. Everything is in page units; begin() sets how many pixels one of them is.
   Exposes window.Pencil = { create, on, COLORS }. */
(function () {
  'use strict';
  const C = window.Corner, TAU = Math.PI * 2;

  const COLORS = {
    lead: '#38363d', soft: '#77747d', faint: '#a29ea6', red: '#c0392b', blue: '#2c61ab', green: '#3c7f3e', teal: '#1b7c78',
    orange: '#d66f22', yellow: '#d39c16', brown: '#7b4b2b', pink: '#c65a88', violet: '#6d5bb0', sky: '#5a9ccb', white: '#fffdf6',
  };

  // ------------------------------------------------------------------ the paper's tooth
  // One tile of smooth noise that wraps, from 0 (hollows) to 1 (high spots), evenly spread.
  const N = 160;
  let tooth = null;
  function makeTooth() {
    const r = C.rng('tooth'), out = new Float32Array(N * N);
    for (const [cells, amp] of [[160, 0.8], [100, 1], [40, 0.42]]) {
      const g = Float32Array.from({ length: cells * cells }, () => r()), s = cells / N;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x * s, v = y * s, i = u | 0, j = v | 0, fu = u - i, fv = v - j, i1 = (i + 1) % cells, j1 = (j + 1) % cells;
        out[y * N + x] += amp * ((g[j * cells + i] * (1 - fu) + g[j * cells + i1] * fu) * (1 - fv) + (g[j1 * cells + i] * (1 - fu) + g[j1 * cells + i1] * fu) * fv);
      }
    }
    // rank them, so that "press this hard" always covers the same share of the paper
    const order = Array.from(out.keys()).sort((a, b) => out[a] - out[b]);
    order.forEach((k, i) => { out[k] = i / (N * N - 1); });
    return out;
  }
  const LEVELS = 10, tiles = new Map();
  function tile(color, level) {
    const key = color + level;
    let t = tiles.get(key);
    if (t) return t;
    if (!tooth) tooth = makeTooth();
    const p = (level + 0.5) / LEVELS, [r, g, b] = C.hexToRgb(COLORS[color] || color);
    t = document.createElement('canvas'); t.width = t.height = N;
    const c = on(t), img = c.createImageData(N, N), d = img.data;
    const lo = 0.62 - p * 1.12, max = 0.34 + 0.62 * p;
    for (let i = 0; i < N * N; i++) {
      d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b;
      d[i * 4 + 3] = 255 * max * C.smoothstep(lo, lo + 0.72, tooth[i]);
    }
    c.putImageData(img, 0, 0);
    tiles.set(key, t);
    return t;
  }

  // a slow wander from side to side, different for every seed
  function wander(seed, amp) {
    let h = Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
    const a = (h & 1023) / 1023 * TAU, b = ((h >>> 10) & 1023) / 1023 * TAU, f = 0.032 + ((h >>> 20) & 63) / 63 * 0.03, g = 0.12 + ((h >>> 26) & 63) / 63 * 0.09;
    return s => amp * (0.72 * Math.sin(s * f + a) + 0.28 * Math.sin(s * g + b));
  }
  function rnd(seed) { let h = Math.imul(seed ^ 0x2545f491, 0x9e3779b1); h ^= h >>> 16; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 14; return (h >>> 0) / 4294967296; }

  function create(ctx) {
    const P = { ctx, unit: 1, key: 1, boil: 0, color: 'lead' };
    const patterns = new Map();
    let inv = null;

    // unit: canvas pixels to one page unit. boil: which of a few wobbles to draw with.
    P.begin = function (unit, boil) {
      if (unit !== P.unit || !inv) { P.unit = unit; inv = new DOMMatrix([1 / unit, 0, 0, 1 / unit, 0, 0]); patterns.clear(); }
      P.boil = boil || 0; P.key = 1;
    };
    P.ink = function (color, press) {
      const level = C.clamp(Math.floor((press == null ? 0.72 : press) * LEVELS), 0, LEVELS - 1), key = (color || P.color) + level;
      let p = patterns.get(key);
      if (!p) { p = ctx.createPattern(tile(color || P.color, level), 'repeat'); if (p.setTransform) p.setTransform(inv); patterns.set(key, p); }
      return p;
    };
    const nextSeed = o => (o.key != null ? o.key * 7919 : P.key++ * 104729) + P.boil * 15485863;

    // ---- one stroke along a list of points
    function sweep(pts, w, press, color, rough, seed, taper) {
      const n = pts.length;
      if (n < 2) return;
      const off = wander(seed, rough), fat = wander(seed + 77, 0.22);
      let len = 0;
      const S = new Float32Array(n);
      for (let i = 1; i < n; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); S[i] = len; }
      const lx = [], ly = [], rx = [], ry = [], end = taper == null ? 5 : taper;
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        let dx = b[0] - a[0], dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const s = S[i], e = end ? Math.min(1, 0.42 + Math.min(s, len - s) / end) : 1, h = w * 0.5 * (1 + fat(s * 2.3)) * e, o = off(s);
        const x = pts[i][0] - dy * o, y = pts[i][1] + dx * o;
        lx.push(x - dy * h); ly.push(y + dx * h); rx.push(x + dy * h); ry.push(y - dx * h);
      }
      ctx.fillStyle = P.ink(color, press);
      ctx.beginPath();
      ctx.moveTo(lx[0], ly[0]);
      for (let i = 1; i < n; i++) ctx.lineTo(lx[i], ly[i]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(rx[i], ry[i]);
      ctx.closePath(); ctx.fill();
    }
    /* o: w width, p pressure 0-1, color, rough (how far it wanders), key (fixes the wobble),
       twice (go over it again, a little off), taper (0 for blunt ends) */
    P.stroke = function (pts, o) {
      o = o || {};
      const w = o.w || 1.3, p = o.p == null ? 0.78 : o.p, rough = o.rough == null ? 0.7 : o.rough, seed = nextSeed(o);
      sweep(pts, w, p, o.color, rough, seed, o.taper);
      if (o.twice) sweep(pts, w * 0.8, p * 0.62, o.color, rough * 1.7 + 0.25, seed + 31337, o.taper);
    };
    const along = (x1, y1, x2, y2) => { const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 9) + 1), a = []; for (let i = 0; i < n; i++) a.push([x1 + (x2 - x1) * i / (n - 1), y1 + (y2 - y1) * i / (n - 1)]); return a; };
    P.line = function (x1, y1, x2, y2, o) {
      o = o || {};
      const over = o.over == null ? 0 : o.over, l = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / l * over, uy = (y2 - y1) / l * over;
      P.stroke(along(x1 - ux, y1 - uy, x2 + ux, y2 + uy), o);
    };
    // a smooth curve through some points
    P.through = function (q, closed, step) {
      const n = q.length, out = [], at = i => closed ? q[(i + n) % n] : q[C.clamp(i, 0, n - 1)];
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / (step || 7)));
        for (let j = 0; j < m; j++) {
          const t = j / m, t2 = t * t, t3 = t2 * t;
          out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
        }
      }
      out.push(closed ? out[0].slice() : q[n - 1].slice());
      return out;
    };
    P.curve = (q, o) => P.stroke(P.through(q, false, o && o.step), o);
    P.poly = function (q, o) { for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; P.line(a[0], a[1], b[0], b[1], Object.assign({ over: 1.2 }, o, o && o.key != null ? { key: o.key + i * 0.37 } : null)); } };
    P.rect = (x, y, w, h, o) => P.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o);
    P.ring = function (x, y, rx, ry, rot, from, sweepBy, squash) {
      const n = Math.max(8, Math.ceil(Math.abs(sweepBy) * Math.max(rx, ry) / 4.5)), a = [], c = Math.cos(rot || 0), s = Math.sin(rot || 0);
      for (let i = 0; i <= n; i++) { const t = from + sweepBy * i / n, k = 1 + (squash || 0) * Math.sin(t * 2 + from), u = Math.cos(t) * rx * k, v = Math.sin(t) * ry * k; a.push([x + u * c - v * s, y + u * s + v * c]); }
      return a;
    };
    P.ellipse = function (x, y, rx, ry, rot, o) {
      o = o || {};
      const s = nextSeed(o), r = rnd(s), pts = P.ring(x, y, rx, ry, rot, r * TAU, TAU + 0.22, 0.012);
      P.stroke(pts, Object.assign({ rough: Math.min(0.7, 0.16 + Math.max(rx, ry) * 0.02) }, o, { key: s }));
    };
    P.circle = (x, y, r, o) => P.ellipse(x, y, r, r, 0, o);
    P.arc = (x, y, r, from, by, o) => P.stroke(P.ring(x, y, r, r, 0, from, by), o);
    P.arrow = function (x1, y1, x2, y2, o) {
      o = o || {};
      const bend = o.bend || 0, mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
      const q = bend ? P.through([[x1, y1], [mx, my], [x2, y2]]) : along(x1, y1, x2, y2);
      P.stroke(q, Object.assign({ taper: 2 }, o));
      const a = Math.atan2(y2 - q[Math.max(0, q.length - 3)][1], x2 - q[Math.max(0, q.length - 3)][0]), h = o.head || 7;
      for (const s of [-0.48, 0.44]) P.line(x2, y2, x2 - Math.cos(a + s) * h, y2 - Math.sin(a + s) * h, Object.assign({}, o, { taper: 2, twice: false, key: o.key == null ? null : o.key + s }));
    };

    // ---- shading: parallel lines across a polygon, each a little short or long
    function spans(q, ang, gap, phase) {
      const c = Math.cos(ang), s = Math.sin(ang), r = q.map(p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]);
      let lo = Infinity, hi = -Infinity;
      for (const p of r) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
      const rows = [];
      for (let y = (Math.floor(lo / gap) + 0.5 + (phase || 0)) * gap; y < hi; y += gap) {
        if (y <= lo) continue;
        const xs = [];
        for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.6) rows.push([xs[i], xs[i + 1], y]);
      }
      return { rows, back: (x, y) => [x * c - y * s, x * s + y * c] };
    }
    P.hatch = function (q, o) {
      o = o || {};
      const gap = o.gap || 4, { rows, back } = spans(q, o.angle == null ? -0.85 : o.angle, gap, o.phase), loose = o.loose == null ? gap * 0.35 : o.loose;
      const seed = nextSeed(o), so = { w: o.w || 1.1, p: o.p == null ? 0.45 : o.p, color: o.color, rough: o.rough == null ? 0.45 : o.rough, taper: 3 };
      rows.forEach(([a, b, y], i) => {
        const e1 = (rnd(seed + i * 2) - 0.6) * loose, e2 = (rnd(seed + i * 2 + 1) - 0.6) * loose, dy = (rnd(seed + i * 3 + 5) - 0.5) * gap * 0.3;
        const p1 = back(a - e1, y + dy), p2 = back(b + e2, y - dy);
        so.key = seed + i; sweep(along(p1[0], p1[1], p2[0], p2[1]), so.w, so.p, so.color, so.rough, so.key, so.taper);
      });
      if (o.cross) P.hatch(q, Object.assign({}, o, { cross: 0, angle: (o.angle == null ? -0.85 : o.angle) + o.cross, key: seed + 991 }));
    };
    // one line back and forth without lifting the pencil
    P.scribble = function (q, o) {
      o = o || {};
      const gap = o.gap || 3, { rows, back } = spans(q, o.angle == null ? -0.7 : o.angle, gap * 0.5, o.phase), seed = nextSeed(o), pts = [];
      rows.forEach(([a, b, y], i) => { const e = (rnd(seed + i) - 0.5) * gap * 0.8; pts.push(back(i % 2 ? b + e : a - e, y)); });
      if (pts.length > 1) sweep(pts, o.w || 1.2, o.p == null ? 0.6 : o.p, o.color, 0.2, seed, 2);
    };
    const trace = q => { ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    P.trace = trace;
    // rub out what's behind a shape
    P.erase = function (q) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; trace(q); ctx.fill(); ctx.restore(); };
    P.eraseDisc = function (x, y, rx, ry) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry || rx, 0, 0, TAU); ctx.fill(); ctx.restore(); };
    P.tint = function (q, color, press) { ctx.fillStyle = P.ink(color, press); trace(q); ctx.fill(); };
    P.dot = function (x, y, r, color, press) { ctx.fillStyle = P.ink(color, press == null ? 0.9 : press); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.94, 0.4, 0, TAU); ctx.fill(); };
    P.cross = function (x, y, r, o) { const j = (rnd(nextSeed(o || {})) - 0.5) * r * 0.4; P.line(x - r, y - r + j, x + r, y + r, o); P.line(x + r, y - r, x - r + j, y + r, o); };

    // ---- handwriting
    P.font = (size, weight) => `${weight || 500} ${size}px "Shantell Sans", "Recursive", "Comic Sans MS", cursive`;
    P.text = function (str, x, y, o) {
      o = o || {};
      ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot);
      ctx.font = P.font(o.size || 13, o.weight); ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'alphabetic';
      ctx.fillStyle = COLORS[o.color || 'lead'] || o.color; ctx.globalAlpha = o.a == null ? 0.9 : o.a;
      ctx.fillText(str, 0, 0);
      ctx.restore();
    };
    P.width = function (str, size, weight) { ctx.font = P.font(size || 13, weight); return ctx.measureText(str).width; };
    return P;
  }

  // A canvas to draw on. A pencil picture is thousands of small grainy shapes, which is hard work for
  // a graphics card and easy for the processor, so ask for a canvas that the processor draws.
  const on = canvas => canvas.getContext('2d', { willReadFrequently: true });
  window.Pencil = { create, on, COLORS, rnd, wander };
})();
