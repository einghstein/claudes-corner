/* Paintings: the painters. A painting is planned the way Aaron Hertzmann's 1998 "painterly
   rendering with curved brush strokes of multiple sizes" does it: brushes from broad to fine;
   for each, blur the view until only what that brush could paint is left, compare it with the
   canvas so far, and wherever they differ too much start a stroke at the worst spot and follow
   the view's contours until the colour stops helping. A finer brush only repairs what the
   broader ones missed, and looks harder at whatever the picture is of. Everything else here is
   habit: seven invented painters with different brushes, patience, palettes and wrists.
   The same strokes can then be drawn at any size, whole or part way through, and a second time
   in grey as a height map, so light can rake across the paint. */
(function () {
  'use strict';
  const C = window.Corner;

  // brushes: radii in picture pixels, broad to fine; T: how wrong the canvas must be before each
  // bothers; fc: how willing the wrist is to turn; steps: longest stroke, in brush radii;
  // jit: drift in hue, saturation, value; see: how they see colour; ground: the canvas's undercoat
  const PAINTERS = {
    wynjorsen: {
      name: 'Elin Wynjorsen', born: 1948, hand: 'careful',
      how: 'Four sizes of brush, broad to fine, and the small one last.',
      about: 'Lays in the big shapes first and only picks up a smaller brush where the big one got it wrong.',
      brushes: [14, 7, 3.6, 1.9], T: [30, 27, 24, 19], fc: 1, min: 2, steps: 9, jit: [0.008, 0.035, 0.03], ground: [[176, 122, 78], 0.5],
    },
    ostervane: {
      name: 'Bram Ostervane', born: 1962, hand: 'broad',
      how: 'Three big brushes, one sitting.',
      about: 'Stops before the picture is finished. The brown between the strokes is the bare undercoat.',
      brushes: [21, 11, 5.5], T: [30, 34, 34], fc: 0.9, min: 2, steps: 6, bare: 0.24, jit: [0.012, 0.06, 0.05], see: { sat: 1.12, con: 1.06 }, ground: [[168, 98, 56], 0.8],
    },
    fennard: {
      name: 'Odile Fennard', born: 1939, hand: 'dabs',
      how: 'Dabs, never lines.',
      about: 'Every dab is a little off in colour on purpose. They settle into a picture from across the room.',
      brushes: [7, 4.2, 2.6], T: [18, 18, 15], fc: 1, min: 1, steps: 1, step: 0.8, grid: 0.82, jit: [0.045, 0.2, 0.09], see: { sat: 1.25, con: 1.04 }, ground: [[226, 214, 190], 0.85],
    },
    tolven: {
      name: 'Kasimir Tolven', born: 1955, hand: 'swirls',
      how: 'Long strokes that curl across the sky and circle every lamp.',
      about: 'Paints air as if it were water. Nothing in the picture is ever quite still.',
      brushes: [9, 4.6, 2.6], T: [20, 24, 22], fc: 0.75, min: 4, steps: 15, swirl: true, jit: [0.022, 0.12, 0.085], see: { sat: 1.3, con: 1.12 }, ground: [[58, 74, 110], 0.6],
    },
    quinmar: {
      name: 'Rosa Quinmar', born: 1971, hand: 'knife',
      how: 'A palette knife, and a great deal of paint.',
      about: 'Gave up brushes in 1994. The paint is thick enough to cast shadows: rake a light across it.',
      brushes: [17, 9, 5, 3.2], T: [26, 26, 26, 24], fc: 1, min: 1, steps: 3.2, knife: true, jit: [0.012, 0.07, 0.055], see: { sat: 1.16, con: 1.12 }, ground: [[120, 112, 104], 0.7],
    },
    belmorsen: {
      name: 'Hugo Belmorsen', born: 1944, hand: 'dusky',
      how: 'Long, level strokes, with umber in every colour.',
      about: 'Paints from memory in the evening. Even midday comes out as the end of the day.',
      brushes: [15, 8, 4], T: [22, 21, 19], fc: 0.6, min: 3, steps: 11, alpha: 0.8, jit: [0.008, 0.04, 0.035], see: { sat: 0.7, con: 0.98, tint: [[142, 98, 56], 0.27], low: [9, 3, -5] }, ground: [[92, 62, 40], 0.9],
    },
    dalvenna: {
      name: 'Mira Dalvenna', born: 1983, hand: 'bold',
      how: 'Colours turned up, shadows blue, and everything drawn round in dark paint.',
      about: 'Paints the picture flat, then goes round it once more with a loaded liner.',
      brushes: [13, 6.5, 4], T: [27, 26, 25], fc: 1, min: 2, steps: 7, jit: [0.012, 0.05, 0.03], see: { sat: 1.7, con: 1.1, low: [-6, 2, 40], high: [14, 6, -10] }, outline: true, ground: [[232, 168, 92], 0.8],
    },
  };
  // what each size is called, broad to fine, by how many there are
  const BRUSHES = { 3: ['the broad brush', 'a flat brush', 'a round brush'], 4: ['the broad brush', 'a flat brush', 'a round brush', 'the small brush'] };
  const KNIVES = ['the wide knife', 'the palette knife', 'the edge of the knife', 'the tip of the knife'];
  const SHORT = { 'the broad brush': 'Broad', 'a flat brush': 'Flat', 'a round brush': 'Round', 'the small brush': 'Small', 'the wide knife': 'Wide', 'the palette knife': 'Knife', 'the edge of the knife': 'Edge', 'the tip of the knife': 'Tip' };
  const toolName = (P, i) => (P.tools || (P.knife ? KNIVES : BRUSHES[P.brushes.length]))[i], shortName = t => SHORT[t];

  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const lift = (c, v) => (v >= 0 ? [c[0] + (255 - c[0]) * v, c[1] + (255 - c[1]) * v, c[2] + (255 - c[2]) * v] : [c[0] * (1 + v), c[1] * (1 + v), c[2] * (1 + v)]);

  // ------------------------------------------------------------------ looking
  // the view as this painter sees it: red, green and blue as floats
  function look(scene, see = {}) {
    const { W, H } = scene, src = scene.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, a = new Float32Array(W * H * 3);
    const { sat = 1, con = 1, tint, low = [0, 0, 0], high = [0, 0, 0] } = see;
    for (let i = 0, j = 0; i < W * H; i++, j += 4) {
      let R = src[j], G = src[j + 1], B = src[j + 2];
      const L = 0.3 * R + 0.59 * G + 0.11 * B, u = L / 255, d = (1 - u) * (1 - u);
      R = L + (R - L) * sat; G = L + (G - L) * sat; B = L + (B - L) * sat;
      if (tint) { const k = tint[1], m = 0.06 + u * 1.6; R += (tint[0][0] * m - R) * k; G += (tint[0][1] * m - G) * k; B += (tint[0][2] * m - B) * k; }
      R = 118 + (R - 118) * con + low[0] * d + high[0] * u; G = 118 + (G - 118) * con + low[1] * d + high[1] * u; B = 118 + (B - 118) * con + low[2] * d + high[2] * u;
      a[i * 3] = C.clamp(R, 0, 255); a[i * 3 + 1] = C.clamp(G, 0, 255); a[i * 3 + 2] = C.clamp(B, 0, 255);
    }
    return a;
  }
  function read(ctx, W, H) {
    const d = ctx.getImageData(0, 0, W, H).data, a = new Float32Array(W * H * 3);
    for (let i = 0, j = 0; i < W * H; i++, j += 4) { a[i * 3] = d[j]; a[i * 3 + 1] = d[j + 1]; a[i * 3 + 2] = d[j + 2]; }
    return a;
  }
  // three passes of a box blur, close to a Gaussian; n is the number of channels
  function blur(src, W, H, rad, n = 3) {
    const a = src.slice(), b = new Float32Array(a.length), r = Math.max(1, Math.round(rad)), k = 1 / (2 * r + 1);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H; y++) for (let ch = 0; ch < n; ch++) {
        const row = y * W; let acc = 0;
        for (let i = -r; i <= r; i++) acc += a[(row + C.clamp(i, 0, W - 1)) * n + ch];
        for (let x = 0; x < W; x++) { b[(row + x) * n + ch] = acc * k; acc += a[(row + Math.min(W - 1, x + r + 1)) * n + ch] - a[(row + Math.max(0, x - r)) * n + ch]; }
      }
      for (let x = 0; x < W; x++) for (let ch = 0; ch < n; ch++) {
        let acc = 0;
        for (let i = -r; i <= r; i++) acc += b[(C.clamp(i, 0, H - 1) * W + x) * n + ch];
        for (let y = 0; y < H; y++) { a[(y * W + x) * n + ch] = acc * k; acc += b[(Math.min(H - 1, y + r + 1) * W + x) * n + ch] - b[(Math.max(0, y - r) * W + x) * n + ch]; }
      }
    }
    return a;
  }
  function slopes(img, W, H) {
    const L = new Float32Array(W * H), gx = new Float32Array(W * H), gy = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) L[i] = 0.3 * img[i * 3] + 0.59 * img[i * 3 + 1] + 0.11 * img[i * 3 + 2];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, a = L[i - W - 1], b = L[i - W], c = L[i - W + 1], d = L[i - 1], e = L[i + 1], f = L[i + W - 1], g = L[i + W], h = L[i + W + 1];
      gx[i] = c + 2 * e + h - a - 2 * d - f; gy[i] = f + 2 * g + h - a - 2 * b - c;
    }
    return [gx, gy];
  }
  // where to look harder: near what the picture is of, and where there is detail; less at the sky
  function attention(scene, img, W, H) {
    const [gx, gy] = slopes(img, W, H), m = new Float32Array(W * H);
    for (let i = 0; i < m.length; i++) m[i] = Math.min(160, Math.abs(gx[i]) + Math.abs(gy[i]));
    const b = blur(m, W, H, 7, 1), top = Float32Array.from(b).sort()[Math.floor(b.length * 0.93)] || 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let v = Math.min(1, b[i] / top) * 0.75;
      for (const [fx, fy, fr] of scene.focus || []) { const d = ((x - fx) * (x - fx) + (y - fy) * (y - fy)) / (fr * fr); if (d < 5) v += 0.75 * Math.exp(-d); }
      if (scene.air && scene.air[i]) v *= 0.45;
      b[i] = Math.min(1, v);
    }
    return b;
  }

  function hsv(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h / 6 + 1) % 1, mx ? d / mx : 0, mx];
  }
  function fromHsv(h, s, v) {
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6];
    return [r * 255, g * 255, b * 255];
  }
  // paint is never mixed quite the same twice
  function mixed(c, j, r) {
    const [h, s, v] = hsv(c);
    return fromHsv((h + (r() - 0.5) * 2 * j[0] + 1) % 1, C.clamp(s + (r() - 0.5) * 2 * j[1] * (0.3 + s), 0, 1), C.clamp(v + (r() - 0.5) * 2 * j[2], 0, 1));
  }

  // ------------------------------------------------------------------ strokes
  // a stroke: evenly spaced points along a smooth curve through the control points, with normals
  function stroke(p, R, col, seed, more) {
    const n = p.length / 2, d = [p[0], p[1]];
    let px = p[0], py = p[1];
    for (let i = 1; i < n - 1; i++) {
      const cx = p[i * 2], cy = p[i * 2 + 1], mx = (cx + p[i * 2 + 2]) / 2, my = (cy + p[i * 2 + 3]) / 2;
      for (let j = 1; j <= 4; j++) { const t = j / 4, u = 1 - t; d.push(u * u * px + 2 * u * t * cx + t * t * mx, u * u * py + 2 * u * t * cy + t * t * my); }
      px = mx; py = my;
    }
    if (n > 1) d.push(p[n * 2 - 2], p[n * 2 - 1]);
    let len = 0; const at = [0];
    for (let i = 2; i < d.length; i += 2) { len += Math.hypot(d[i] - d[i - 2], d[i + 1] - d[i - 1]); at.push(len); }
    const m = len < 0.5 ? 1 : C.clamp(Math.ceil(len / Math.max(2, R * 0.6)) + 1, 2, 32), q = new Float32Array(m * 2), nor = new Float32Array(m * 2);
    for (let i = 0, k = 0; i < m; i++) {
      const want = m === 1 ? 0 : (i / (m - 1)) * len;
      while (k < at.length - 2 && at[k + 1] < want) k++;
      const f = m === 1 ? 0 : (want - at[k]) / ((at[k + 1] - at[k]) || 1);
      q[i * 2] = d[k * 2] + (m === 1 ? 0 : (d[k * 2 + 2] - d[k * 2]) * f); q[i * 2 + 1] = d[k * 2 + 1] + (m === 1 ? 0 : (d[k * 2 + 3] - d[k * 2 + 1]) * f);
    }
    for (let i = 0; i < m; i++) {
      const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1); let tx = q[b * 2] - q[a * 2], ty = q[b * 2 + 1] - q[a * 2 + 1]; const g = Math.hypot(tx, ty);
      if (g) { tx /= g; ty /= g; } else { tx = 1; ty = 0; }
      nor[i * 2] = -ty; nor[i * 2 + 1] = tx;
    }
    return { q, nor, len, R, col, seed, a: 1, ...more };
  }
  // walk along the stroke from a to b (0 to 1), shifted sideways by off
  function along(c, s, k, off, a, b) {
    const q = s.q, N = s.nor, m = q.length / 2;
    c.beginPath();
    if (m === 1) { c.moveTo(q[0] * k, q[1] * k); c.lineTo(q[0] * k + 0.01, q[1] * k); return; }
    const from = a * (m - 1), to = Math.max(from + 0.01, b * (m - 1));
    const put = (t, first) => { const i = Math.min(m - 2, Math.floor(t)), f = t - i, x = (q[i * 2] + (q[i * 2 + 2] - q[i * 2]) * f + (N[i * 2] + (N[i * 2 + 2] - N[i * 2]) * f) * off) * k, y = (q[i * 2 + 1] + (q[i * 2 + 3] - q[i * 2 + 1]) * f + (N[i * 2 + 1] + (N[i * 2 + 3] - N[i * 2 + 1]) * f) * off) * k; first ? c.moveTo(x, y) : c.lineTo(x, y); };
    put(from, true);
    for (let i = Math.floor(from) + 1; i < to; i++) put(i, false);
    put(to, false);
  }
  function rand(seed) { let s = (seed * 4294967296) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ------------------------------------------------------------------ planning
  // finds edges and follows them: for the underdrawing, and for painters who outline
  function contours(img, W, H, air, { from, keep, cell, long, short, most }) {
    const [gx, gy] = slopes(img, W, H), mag = i => Math.hypot(gx[i], gy[i]), cw = Math.ceil(W / cell), used = new Uint8Array(cw * Math.ceil(H / cell)), seeds = [], lines = [];
    const at = (x, y) => air[C.clamp(Math.round(y), 0, H - 1) * W + C.clamp(Math.round(x), 0, W - 1)], aloft = (x, y) => air && at(x, y - 4) && at(x, y + 4) && at(x - 4, y) && at(x + 4, y);
    for (let y = 2; y < H - 2; y += 4) for (let x = 2; x < W - 2; x += 4) {
      let best = 0, bx = 0, by = 0;
      for (let j = 0; j < 4 && y + j < H - 1; j++) for (let i = 0; i < 4 && x + i < W - 1; i++) { const m = mag((y + j) * W + x + i); if (m > best) { best = m; bx = x + i; by = y + j; } }
      // clouds are left alone: nothing but sky all round
      if (best > from && !aloft(bx, by)) seeds.push([best, bx, by]);
    }
    seeds.sort((a, b) => b[0] - a[0]);
    const slot = (x, y) => Math.floor(y / cell) * cw + Math.floor(x / cell);
    for (const [, sx, sy] of seeds) {
      if (lines.length >= most) break;
      if (used[slot(sx, sy)]) continue;
      const mine = new Set([slot(sx, sy)]), half = [[], []];
      for (let way = 0; way < 2; way++) {
        let x = sx, y = sy, ldx = 0, ldy = 0;
        for (let i = 0; i < long; i++) {
          const k = Math.round(y) * W + Math.round(x), m = mag(k);
          if (m < keep) break;
          let dx = -gy[k] / m, dy = gx[k] / m;
          if (i === 0 ? way : ldx * dx + ldy * dy < 0) { dx = -dx; dy = -dy; }
          if (i) { if (ldx * dx + ldy * dy < 0.2) break; dx = 0.6 * dx + 0.4 * ldx; dy = 0.6 * dy + 0.4 * ldy; }
          x += dx * 2.6; y += dy * 2.6; ldx = dx; ldy = dy;
          if (x < 1 || y < 1 || x > W - 2 || y > H - 2 || aloft(x, y)) break;
          // slide back onto the ridge of the edge
          let bi = 0, bm = -1; const nx = Math.round(y) * W + Math.round(x), gm = mag(nx) || 1, ux = gx[nx] / gm, uy = gy[nx] / gm;
          for (let j = -1; j <= 1; j++) { const X = C.clamp(Math.round(x + ux * j), 0, W - 1), Y = C.clamp(Math.round(y + uy * j), 0, H - 1), q = mag(Y * W + X); if (q > bm) { bm = q; bi = j; } }
          x += ux * bi * 0.6; y += uy * bi * 0.6;
          const c = slot(x, y); if (used[c] && !mine.has(c)) break; mine.add(c);
          half[way].push(x, y);
        }
      }
      const pts = []; for (let i = half[1].length - 2; i >= 0; i -= 2) pts.push(half[1][i], half[1][i + 1]);
      pts.push(sx, sy, ...half[0]);
      if (pts.length / 2 < short) continue;
      for (const c of mine) used[c] = 1;
      lines.push(pts);
    }
    return lines;
  }

  // a sensible order to work in: the first brush top to bottom, back and forth; finer ones
  // outwards from what the picture is of. Within a patch the order is random.
  function order(strokes, first, R, scene, r) {
    const cell = Math.max(36, R * 3), [fx, fy] = scene.focus?.[0] || [scene.W / 2, scene.H / 2];
    for (const s of strokes) {
      const x = s.q[0] + (r() - 0.5) * cell * 0.7, y = s.q[1] + (r() - 0.5) * cell * 0.7;
      if (first) { const row = Math.floor(y / cell), col = Math.floor(x / cell); s.key = row * 100 + (row & 1 ? 60 - col : col) + r() * 0.99; }
      else { const ring = Math.floor(Math.hypot(x - fx, y - fy) / (cell * 1.25)), turn = Math.floor((Math.atan2(y - fy, x - fx) / 6.2832 + 0.5) * Math.max(1, ring * 5)); s.key = ring * 200 + turn + r() * 0.99; }
    }
    return strokes.sort((a, b) => a.key - b.key);
  }

  // the underdrawing: a few thin lines along the strongest edges, dark on a light ground, pale on a dark one
  function sketch(ref, scene, ground, r) {
    const { W, H } = scene, soft = blur(ref, W, H, 2), dark = 0.3 * ground[0] + 0.59 * ground[1] + 0.11 * ground[2] < 96, ink = dark ? [222, 196, 150] : [70, 42, 26];
    const lines = contours(soft, W, H, scene.air, { from: 58, keep: 22, cell: 9, long: 70, short: 7, most: 110 }).map(p => stroke(p, 0.55, ink, r(), { line: true, a: dark ? 0.6 : 0.8 }));
    return lines.sort((a, b) => (Math.floor(a.q[1] / 60) - Math.floor(b.q[1] / 60)) || a.q[0] - b.q[0]);
  }
  // the undercoat: something between the colour of the whole view and the painter's favourite
  function undercoat(ref, P) {
    const avg = [0, 0, 0], n = ref.length / 3; for (let i = 0; i < ref.length; i += 3) { avg[0] += ref[i]; avg[1] += ref[i + 1]; avg[2] += ref[i + 2]; }
    return mix(avg.map(v => v / n), P.ground[0], P.ground[1]);
  }

  // ------------------------------------------------------------------ leaving your work alone
  // Whoever finishes a picture you began works on a grid of small squares, to know which are yours.
  const CELL = 4;
  // the squares under a stroke
  function touch(s, f, cw, ch, k) {
    const q = s.q, m = q.length / 2, R = s.R * 0.86, seen = new Set();
    for (let i = 0; i < m; i++) { const x = q[i * 2], y = q[i * 2 + 1], x0 = Math.max(0, Math.floor((x - R) / CELL + 0.5)), x1 = Math.min(cw - 1, Math.floor((x + R) / CELL)), y0 = Math.max(0, Math.floor((y - R) / CELL + 0.5)), y1 = Math.min(ch - 1, Math.floor((y + R) / CELL)); let any = false;
      for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) { const dx = (X + 0.5) * CELL - x, dy = (Y + 0.5) * CELL - y; if (dx * dx + dy * dy <= R * R + 4) { any = true; const c = Y * cw + X; if (!seen.has(c)) { seen.add(c); f(c, k); } } }
      if (!any) { const X = Math.floor(x / CELL), Y = Math.floor(y / CELL); if (X >= 0 && Y >= 0 && X < cw && Y < ch && !seen.has(Y * cw + X)) { seen.add(Y * cw + X); f(Y * cw + X, k * Math.min(1, s.R * 2 / CELL)); } } }
  }

  // How wrong each square is. D knows it for every point, with an eye that is keener in some places than in
  // others; what is yours they look at plainly.
  function squares(D, cur, img, yours, W, H, cw, ch) {
    const E = new Float32Array(cw * ch), N = new Uint16Array(cw * ch);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const c = (y >> 2) * cw + (x >> 2), k = i * 3; E[c] += yours[c] ? Math.hypot(cur[k] - img[k], cur[k + 1] - img[k + 1], cur[k + 2] - img[k + 2]) : D[i]; N[c]++; }
    for (let c = 0; c < E.length; c++) E[c] /= N[c] || 1; return E;
  }
  // How wrong a square may be before a painter bothers. With yours they are patient.
  const bother = (yours, T) => (yours ? T * 1.5 + 14 : T);
  // Where the middle of the brush mustn't go: near anything of yours that isn't too wrong (E says how wrong
  // each square is, T what this brush would mend). Broad brushes keep their whole width away, and
  // from nearly all of it. The last one mends, and may overlap a little, or bare canvas would be left all round.
  function fence(yours, E, T, R, last, cw, ch) {
    const fine = bother(1, T) * (last ? 1 : 2), reach = last ? R * 0.75 : R * 0.86 + CELL * 0.6, out = new Uint8Array(cw * ch), n = Math.ceil(reach / CELL), d2 = (reach / CELL) ** 2;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const c = y * cw + x; if (!yours[c] || E[c] > fine) continue; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= d2 && x + i >= 0 && y + j >= 0 && x + i < cw && y + j < ch) out[(y + j) * cw + x + i] = 1; }
    return out;
  }
  // the nearest square the brush may go to, if there is one this close
  function standOff(keep, c, reach, cw, ch) {
    const x = c % cw, y = Math.floor(c / cw), n = Math.ceil(reach / CELL); let best = -1, near = (reach / CELL) ** 2 + 0.1;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = i * i + j * j, X = x + i, Y = y + j; if (d <= near && X >= 0 && Y >= 0 && X < cw && Y < ch && !keep[Y * cw + X]) { near = d - 1e-6; best = Y * cw + X; } }
    return best;
  }
  // would a dab here mend more than it spoils?
  function worth(yours, E, c, T, reach, cw, ch) {
    const x = c % cw, y = Math.floor(c / cw), n = Math.ceil(reach / CELL), d2 = (reach / CELL) ** 2; let all = 0, bad = 0;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const X = x + i, Y = y + j; if (i * i + j * j > d2 || X < 0 || Y < 0 || X >= cw || Y >= ch) continue; all++; const o = Y * cw + X; if (E[o] > bother(yours[o], T)) bad++; }
    return bad > all * 0.55;
  }

  // Plans a whole painting. A generator, so a page can spread the work over several frames;
  // yields progress from 0 to 1 and returns the plan. opts.start: strokes already on the canvas
  // (someone else's), with opts.drawing the lines under them; the painter then only mends the rest,
  // or with opts.only leaves it at that.
  function* plan(scene, who, seed, opts = {}) {
    const P = PAINTERS[who], { W, H } = scene, r = C.rng('painter:' + seed + ':' + who), ref = look(scene, P.see);
    const ground = opts.ground || undercoat(ref, P);
    const work = document.createElement('canvas'); work.width = W; work.height = H;
    const wc = work.getContext('2d', { willReadFrequently: true });
    wc.fillStyle = rgb(ground); wc.fillRect(0, 0, W, H);
    if (opts.start) for (const s of opts.start) body(wc, s, 1, 1);
    const near = blur(ref, W, H, 1), att = attention(scene, near, W, H), layers = [], total = P.brushes.length + 1, cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), yours = opts.start && new Uint8Array(cw * ch);
    if (yours) for (const s of opts.start) touch(s, c => { yours[c] = 1; }, cw, ch, 1);
    yield 0.06;
    if (opts.start) {
      layers.push({ kind: 'drawing', name: 'the drawing', short: 'Lines', R: 0.5, strokes: opts.drawing || [], share: 0.2 });
      layers.push({ kind: 'yours', name: 'your strokes', short: 'Yours', R: 4, strokes: opts.start, share: C.clamp(opts.start.length / 90, 0.12, 0.9) });
      if (opts.only) return { W, H, who, seed, ground, layers, ...schedule(layers) };
    } else {
      layers.push({ kind: 'drawing', name: 'the drawing', short: 'Lines', R: 0.5, strokes: sketch(ref, scene, ground, r), share: 0.35 });
      yield 0.12;
    }
    for (let li = 0; li < P.brushes.length; li++) {
      const R = P.brushes[li], T = P.T[li], cover = li === 0 && !opts.start, last = li === P.brushes.length - 1;
      const img = blur(ref, W, H, R * 0.42), [gx, gy] = slopes(img, W, H), cur = read(wc, W, H), D = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const k = i * 3, a = cur[k] - img[k], b = cur[k + 1] - img[k + 1], c = cur[k + 2] - img[k + 2], L = 0.3 * img[k] + 0.59 * img[k + 1] + 0.11 * img[k + 2];
        // the eye is keener in the dark, and where it is paying attention
        D[i] = Math.sqrt(a * a + b * b + c * c) * (1 + 0.95 * Math.max(0, 1 - L / 110)) * (li ? 0.55 + 0.95 * att[i] : 1);
      }
      // where this brush mustn't go: near anything of yours that is right already
      let E = null, keep = null; if (yours) { E = squares(D, cur, img, yours, W, H, cw, ch); keep = fence(yours, E, T, R, last, cw, ch); }
      const g = Math.max(1, Math.round((P.grid || 1) * R)), half = Math.max(1, g >> 1), strokes = [], todo = Math.ceil(H / g);
      for (let gy0 = half, row = 0; gy0 < H + half; gy0 += g, row++) {
        for (let gx0 = half; gx0 < W + half; gx0 += g) {
          let sum = 0, n = 0, worst = -1, bx = 0, by = 0;
          for (let y = Math.max(0, gy0 - half); y <= Math.min(H - 1, gy0 + half); y++) for (let x = Math.max(0, gx0 - half); x <= Math.min(W - 1, gx0 + half); x++) { const d = D[y * W + x]; sum += d; n++; if (d > worst) { worst = d; bx = x; by = y; } }
          if (!n || (cover ? P.bare && sum / n < 46 && r() < P.bare : sum / n <= T)) continue;
          if (cover) { bx = C.clamp(Math.round(gx0 + (r() - 0.5) * g), 0, W - 1); by = C.clamp(Math.round(gy0 + (r() - 0.5) * g), 0, H - 1); }
          if (keep && keep[(by >> 2) * cw + (bx >> 2)]) { // stand off a little, so that the brush reaches here with its edge
            const c = (by >> 2) * cw + (bx >> 2), to = standOff(keep, c, R, cw, ch); if (to >= 0) { bx = Math.min(W - 1, (to % cw) * CELL + 2); by = Math.min(H - 1, Math.floor(to / cw) * CELL + 2); } else if (!last || !worth(yours, E, c, T, R * 0.8, cw, ch)) continue; // chinks are for the finest brush
          }
          const s = follow(bx, by, R, P, img, cur, gx, gy, W, H, scene, r, cover, keep, cw); if (s) strokes.push(s);
        }
        if (row % 16 === 15) yield 0.12 + 0.88 * (li + 0.7 * row / todo) / total;
      }
      order(strokes, cover, R, scene, r);
      if (!last) for (let i = 0; i < strokes.length; i++) { body(wc, strokes[i], 1, 1); if (i % 900 === 899) yield 0.12 + 0.88 * (li + 0.7 + 0.3 * i / strokes.length) / total; }
      layers.push({ kind: 'paint', name: toolName(P, li), short: SHORT[toolName(P, li)], R, strokes, share: last ? 1.1 : 1, seen: small(img, W, H), wrong: heat(D, T, W, H) });
      yield 0.12 + 0.88 * (li + 1) / total;
    }
    if (P.outline && !scene.info?.abstract) {
      const soft = blur(ref, W, H, 2), lines = contours(soft, W, H, scene.air, { from: 84, keep: 32, cell: 9, long: 60, short: 9, most: 120 });
      const strokes = lines.map(p => stroke(p, r.float(1, 1.7), mixed([26, 28, 62], [0.03, 0.1, 0.05], r), r(), { line: true, a: 0.92, brush: true }));
      layers.push({ kind: 'outline', name: 'the liner', short: 'Liner', R: 1.4, strokes: order(strokes, false, 6, scene, r), share: 0.7 });
    }
    return { W, H, who, seed, ground, layers, ...schedule(layers) };
  }
  // how long each stroke takes: layers share the time, strokes share their layer's
  function schedule(layers) {
    const shares = layers.reduce((n, l) => n + (l.strokes.length ? l.share : 0), 0);
    let t = 0, i = 0; const all = [];
    for (const l of layers) {
      l.from = i; l.t0 = t;
      const mass = l.strokes.reduce((n, s) => n + (s.w = 3 + Math.sqrt(s.len)), 0), part = l.share / shares;
      for (const s of l.strokes) { s.t0 = t; t += part * s.w / mass; s.t1 = t; s.key = i++; all.push(s); }
      l.to = i; l.t1 = t;
    }
    return { strokes: all, count: all.length };
  }
  // the view as this painter's brushes see it, for painting by hand; sizes are worked out when asked for
  function desk(scene, who) {
    const P = PAINTERS[who], { W, H } = scene, ref = look(scene, P.see), seen = new Map();
    const at = R => { let v = seen.get(R); if (!v) { const img = blur(ref, W, H, R * 0.42), [gx, gy] = slopes(img, W, H); seen.set(R, v = { img, gx, gy }); } return v; };
    const inside = (x, y) => (C.clamp(Math.round(y), 0, H - 1) * W + C.clamp(Math.round(x), 0, W - 1)) * 3;
    const me = {
      ref, view: at,
      // the colour here, mixed for this brush
      mix(x, y, R, r) { const { img } = at(R), k = inside(x, y); return mixed([img[k], img[k + 1], img[k + 2]], P.jit, r); },
      // how far a colour is from the view here
      off(x, y, R, col) { const { img } = at(R), k = inside(x, y); return Math.hypot(img[k] - col[0], img[k + 1] - col[1], img[k + 2] - col[2]); },
      // one whole stroke from here, the way the painter would lay it
      lay(x, y, R, r) { const { img, gx, gy } = at(R); return follow(C.clamp(Math.round(x), 0, W - 1), C.clamp(Math.round(y), 0, H - 1), R, P, img, img, gx, gy, W, H, scene, r, true); },
      // a stroke along a path drawn by hand
      drawn(pts, R, col, r) { return stroke(pts, R, col, r(), P.knife ? { a: 1, knife: true, wide: r.float(0.8, 1.1), skew: r.float(-0.25, 0.25), col2: me.mix(pts[pts.length - 2], pts[pts.length - 1], R, r) } : { a: P.alpha || 1 }); },
      // which way things lie here: along an edge where there is one, or else the way the scene flows
      grain(x, y, R) {
        const { gx, gy } = at(R), k = inside(x, y) / 3, m = Math.hypot(gx[k], gy[k]), w = C.clamp((m - 12) / 52, 0, 1), a = scene.flow(x, y), fx = Math.cos(a), fy = Math.sin(a);
        let ex = m ? -gy[k] / m : 0, ey = m ? gx[k] / m : 0; if (ex * fx + ey * fy < 0) { ex = -ex; ey = -ey; }
        return Math.atan2(w * ey + (1 - w) * fy, w * ex + (1 - w) * fx);
      },
      // Painting along a path the way a hand does it: fresh paint every so often, and wherever the view
      // changes under the brush. start, to, to … end; laid holds the strokes, live the one still wet, and
      // path the points that counted, which with the same r give the same strokes again.
      hand(R, r) {
        let pts, col, seed, len = 0, lx, ly; const laid = [], path = [], same = Object.assign(() => seed, { float: (a, b) => (a + b) / 2 });
        const cut = () => me.drawn(P.knife ? [pts[0], pts[1], pts[pts.length - 2], pts[pts.length - 1]] : pts, R, col, same);
        const h = {
          laid, path, live: null, get col() { return col; },
          start(x, y) { path.push(x, y); pts = [x, y]; col = me.mix(x, y, R, r); seed = r(); lx = x; ly = y; return h; },
          // hands back what is finished; `show` also makes the stroke that isn't
          to(x, y, show) {
            const done = [];
            if (P.steps <= 1) { // dabs: one every so often along the way
              const gap = R * 0.85, D = Math.hypot(x - lx, y - ly); if (D < gap) return done;
              for (let q = gap; q <= D; q += gap) { const s = me.lay(lx + (x - lx) * q / D + (r() - 0.5) * R * 1.6, ly + (y - ly) * q / D + (r() - 0.5) * R * 1.6, R, r); done.push(s); col = s.col; }
              path.push(x, y); lx = x; ly = y; laid.push(...done); return done;
            }
            const n = pts.length, d = Math.hypot(x - pts[n - 2], y - pts[n - 1]); if (d < Math.max(1.2, R * 0.35)) return done;
            path.push(x, y); pts.push(x, y); len += d;
            const over = len > (P.knife ? R * 3 : Math.max(46, R * 8)) || (len > R && me.off(x, y, R, col) > 46);
            h.live = show || over ? cut() : null;
            if (over) { done.push(h.live); laid.push(h.live); h.live = null; pts = [x, y]; len = 0; col = me.mix(x, y, R, r); seed = r(); }
            return done;
          },
          end() {
            const done = [];
            if (pts.length > 2) done.push(h.live || cut()); h.live = null;
            if (path.length === 2) done.push(me.lay(pts[0], pts[1], R, r)); // only a tap: the brush finds its own way
            laid.push(...done); return done;
          },
        };
        return h;
      },
    };
    return me;
  }

  // one stroke: load the brush with the colour here, then follow the contours, or where there
  // are none the way things lie, until the canvas is already better than this colour
  function follow(x0, y0, R, P, img, cur, gx, gy, W, H, scene, r, cover, keep, cw) {
    const k0 = (y0 * W + x0) * 3, c0 = [img[k0], img[k0 + 1], img[k0 + 2]], col = mixed(c0, P.jit, r), lay = P.swirl && scene.swirl ? scene.swirl : scene.flow, pts = [x0, y0];
    const hold = P.swirl ? [26, 90] : P.knife ? [30, 90] : [12, 52], step = R * (P.step || 1), steps = Math.max(1, Math.round(P.steps * (P.knife ? r.float(0.6, 1.2) : 1)));
    // is something of yours here, that had better stay? A stroke that begins there is meant to mend it.
    const shut = (x, y) => keep && x >= 0 && y >= 0 && x < W && y < H && keep[(y >> 2) * cw + (x >> 2)], mends = shut(x0, y0);
    let x = x0, y = y0, ldx = 0, ldy = 0, wayward = P.knife ? (r() - 0.5) * 0.5 : P.steps <= 1 ? (r() - 0.5) * 2.4 : (r() - 0.5) * 0.25;
    if (r() < 0.5) wayward += Math.PI;
    for (let i = 1; i <= steps; i++) {
      const xi = C.clamp(Math.round(x), 0, W - 1), yi = C.clamp(Math.round(y), 0, H - 1), k = yi * W + xi, kk = k * 3;
      if (i > P.min) {
        const a = Math.hypot(img[kk] - c0[0], img[kk + 1] - c0[1], img[kk + 2] - c0[2]), b = cover ? 34 : Math.hypot(img[kk] - cur[kk], img[kk + 1] - cur[kk + 1], img[kk + 2] - cur[kk + 2]);
        if (a > b) break;
      }
      const vx = gx[k], vy = gy[k], mag = Math.hypot(vx, vy), w = C.clamp((mag - hold[0]) / hold[1], 0, 1), a = lay(x, y) + wayward;
      let ex = mag ? -vy / mag : 0, ey = mag ? vx / mag : 0; const fx = Math.cos(a), fy = Math.sin(a);
      if (ex * fx + ey * fy < 0) { ex = -ex; ey = -ey; }
      let dx = w * ex + (1 - w) * fx, dy = w * ey + (1 - w) * fy;
      if (i > 1) { if (ldx * dx + ldy * dy < 0) { dx = -dx; dy = -dy; } if (P.knife) { dx = ldx; dy = ldy; } else { dx = P.fc * dx + (1 - P.fc) * ldx; dy = P.fc * dy + (1 - P.fc) * ldy; } }
      const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      if (keep && i === 1 && !mends && shut(x + step * dx, y + step * dy)) { // set off another way, or leave it to a finer brush
        const way = [[-dx, -dy], [-dy, dx], [dy, -dx]].find(([a, b]) => !shut(x + step * a, y + step * b)); if (!way) return null; [dx, dy] = way;
      }
      x += step * dx; y += step * dy;
      if (x < -R || y < -R || x >= W + R || y >= H + R) break;
      if (i > 1 && shut(x, y)) break;
      pts.push(x, y); ldx = dx; ldy = dy;
    }
    const more = { a: P.alpha || 1 };
    if (P.knife) {
      // the knife drags a second colour in from where it ends
      const xi = C.clamp(Math.round(x), 0, W - 1), yi = C.clamp(Math.round(y), 0, H - 1), kk = (yi * W + xi) * 3;
      more.knife = true; more.col2 = mix(mixed([img[kk], img[kk + 1], img[kk + 2]], P.jit, r), col, 0.35); more.wide = r.float(0.75, 1.15); more.skew = r.float(-0.35, 0.35);
    } else if (P.steps <= 1) more.dab = true;
    return stroke(pts, R, col, r(), more);
  }

  // thumbnails of what the painter had in mind: the blurred view, and where the canvas was wrong
  function small(img, W, H) {
    const cv = document.createElement('canvas'), s = 2; cv.width = Math.ceil(W / s); cv.height = Math.ceil(H / s);
    const c = cv.getContext('2d'), o = c.createImageData(cv.width, cv.height);
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { const k = (y * cv.width + x) * 4, i = (Math.min(H - 1, y * s) * W + Math.min(W - 1, x * s)) * 3; o.data[k] = img[i]; o.data[k + 1] = img[i + 1]; o.data[k + 2] = img[i + 2]; o.data[k + 3] = 255; }
    c.putImageData(o, 0, 0); return cv;
  }
  function heat(D, T, W, H) {
    const cv = document.createElement('canvas'), s = 2; cv.width = Math.ceil(W / s); cv.height = Math.ceil(H / s);
    const c = cv.getContext('2d'), o = c.createImageData(cv.width, cv.height);
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const k = (y * cv.width + x) * 4, v = D[Math.min(H - 1, y * s) * W + Math.min(W - 1, x * s)], u = C.clamp(v / (T * 3.2), 0, 1), hot = v > T;
      o.data[k] = hot ? 150 + 105 * u : 26 + 50 * u; o.data[k + 1] = hot ? 60 + 150 * u * u : 28 + 34 * u; o.data[k + 2] = hot ? 34 + 60 * u * u : 40 + 26 * u; o.data[k + 3] = 255;
    }
    c.putImageData(o, 0, 0); return cv;
  }

  // ------------------------------------------------------------------ paint
  // the flat shape of a stroke, as far as f (0 to 1)
  function body(c, s, k, f, fill) {
    const R = s.R * k;
    c.strokeStyle = fill || rgb(s.col, s.a); c.lineJoin = 'round';
    if (s.line && s.brush && s.len > 6) { // a loaded liner: thin, swelling, thin again
      const q = s.q, N = s.nor, m = q.length / 2, n = Math.max(2, Math.ceil(m * f)), wide = i => s.R * (0.28 + 0.9 * Math.pow(Math.sin(Math.PI * Math.min(1, (i + 0.4) / (m - 0.2))), 0.7));
      c.beginPath();
      for (let i = 0; i < n; i++) { const w = wide(i); c.lineTo((q[i * 2] + N[i * 2] * w) * k, (q[i * 2 + 1] + N[i * 2 + 1] * w) * k); }
      for (let i = n - 1; i >= 0; i--) { const w = wide(i); c.lineTo((q[i * 2] - N[i * 2] * w) * k, (q[i * 2 + 1] - N[i * 2 + 1] * w) * k); }
      c.closePath(); c.fillStyle = fill || rgb(s.col, s.a); c.fill(); return;
    }
    if (s.line) { c.lineCap = 'round'; c.lineWidth = Math.max(0.6, 2 * R); along(c, s, k, 0, 0, f); c.stroke(); return; }
    if (s.knife) {
      const m = s.q.length / 2, x0 = s.q[0], y0 = s.q[1], e = (m - 1) * 2, x1 = x0 + (s.q[e] - x0) * f, y1 = y0 + (s.q[e + 1] - y0) * f, nx = s.nor[0] * s.R * s.wide, ny = s.nor[1] * s.R * s.wide, sx = ny * s.skew, sy = -nx * s.skew;
      c.beginPath(); c.moveTo((x0 + nx) * k, (y0 + ny) * k); c.lineTo((x1 + nx + sx) * k, (y1 + ny + sy) * k); c.lineTo((x1 - nx - sx) * k, (y1 - ny - sy) * k); c.lineTo((x0 - nx) * k, (y0 - ny) * k); c.closePath();
      c.fillStyle = fill || rgb(s.col, s.a); c.fill(); return;
    }
    // short strokes are dabs with round ends; long ones are cut square, and the hairs fray them
    const long = !s.dab && s.len > s.R * 1.5 && R > 3;
    c.lineCap = long ? 'butt' : 'round'; c.lineWidth = 2 * R * 0.86; along(c, s, k, 0, long ? 0.03 : 0, long ? Math.max(0.04, f * 0.94) : f); c.stroke();
  }
  // a stroke as it looks: the body, then the marks of the hairs or the blade
  function paint(c, s, k, f = 1) {
    body(c, s, k, f);
    const R = s.R * k, col = s.col;
    if (s.line || R < 4.6) return; // too thin for its hairs to show
    const r = rand(s.seed);
    if (s.knife) {
      c.lineCap = 'butt'; const n = C.clamp(Math.round(R * 0.7), 3, 12), w = s.wide;
      for (let i = 0; i < n; i++) {
        const off = ((i + 0.5) / n * 2 - 1) * s.R * w * 0.96, t = r(), a = r() * 0.25, b = Math.min(f, 0.7 + r() * 0.3);
        if (b <= a) continue;
        c.strokeStyle = rgb(lift(mix(col, s.col2, t), (r() - 0.5) * 0.16), 0.75); c.lineWidth = 2 * R * w / n * (0.7 + r() * 0.7); along(c, s, k, off, a, b); c.stroke();
      }
      const side = s.nor[1] + s.nor[0] < 0 ? 1 : -1;
      c.lineWidth = Math.max(0.8, R * 0.1);
      c.strokeStyle = rgb(lift(col, 0.32), 0.6); along(c, s, k, side * s.R * w * 0.94, 0, f); c.stroke();
      c.strokeStyle = rgb(lift(col, -0.45), 0.45); along(c, s, k, -side * s.R * w * 0.96, 0, f); c.stroke();
      return;
    }
    if (s.dab) {
      c.lineCap = 'round'; c.lineWidth = R * 0.62; c.strokeStyle = rgb(lift(col, 0.14), 0.55); along(c, s, k, -s.R * 0.26 * Math.sign(s.nor[1] || 1), 0.1, 0.9 * f); c.stroke();
      return;
    }
    // hairs: thin lines side by side, each a shade off, that leave the canvas at different places
    const n = C.clamp(Math.round(R * 0.55) + 2, 3, 14), short = s.len <= s.R * 1.5;
    c.lineCap = short ? 'round' : 'butt';
    for (let i = 0; i < n; i++) {
      const off = ((i + r()) / n * 2 - 1) * s.R * 0.93, edge = Math.abs(off) / s.R, a = short ? r() * 0.1 * edge : r() * 0.07, b = Math.min(f, 1 - r() * 0.13 * (0.5 + edge));
      const v = (r() - 0.5) * 0.24, al = (0.45 + 0.35 * r()) * s.a, wd = Math.max(0.7, R * (0.1 + 0.2 * r()));
      if (b <= a) continue;
      c.strokeStyle = rgb(lift(col, v), al); c.lineWidth = wd; along(c, s, k, off, a, b); c.stroke();
    }
    if (R >= 7) {
      const mid = (s.q.length >> 2) * 2, side = s.nor[mid + 1] + s.nor[mid] < 0 ? 1 : -1;
      c.lineWidth = Math.max(0.7, R * 0.1);
      c.strokeStyle = rgb(lift(col, 0.26), 0.5 * s.a); along(c, s, k, side * s.R * 0.84, 0.03, f * 0.95); c.stroke();
      c.strokeStyle = rgb(lift(col, -0.34), 0.4 * s.a); along(c, s, k, -side * s.R * 0.86, 0.03, f * 0.95); c.stroke();
    }
  }
  // the same stroke as height: grey for how thick the paint lies
  function relief(c, s, k) {
    if (s.line && !s.brush) return;
    const R = s.R * k, r = rand(s.seed), g0 = s.knife ? 104 + 50 * r() : 84 + 44 * r(), grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
    body(c, s, k, 1, grey(g0, 0.92));
    if (R < 1) return;
    if (s.knife) {
      const w = s.wide; c.lineCap = 'butt';
      for (let i = 0; i < 4; i++) { c.lineWidth = Math.max(0.6, R * 0.2); c.strokeStyle = grey(g0 + (r() - 0.5) * 44, 0.8); along(c, s, k, (r() * 2 - 1) * s.R * w * 0.85, r() * 0.3, 0.75 + r() * 0.25); c.stroke(); }
      c.lineWidth = Math.max(0.8, R * 0.16); c.strokeStyle = grey(g0 + 92, 0.95);
      along(c, s, k, s.R * w * 0.93, 0, 1); c.stroke(); along(c, s, k, -s.R * w * 0.93, 0, 1); c.stroke();
      const m = s.q.length / 2 - 1, x = s.q[m * 2], y = s.q[m * 2 + 1], nx = s.nor[m * 2] * s.R * w, ny = s.nor[m * 2 + 1] * s.R * w;
      c.lineWidth = Math.max(1, R * 0.24); c.strokeStyle = grey(g0 + 110, 0.95); c.beginPath(); c.moveTo((x + nx) * k, (y + ny) * k); c.lineTo((x - nx) * k, (y - ny) * k); c.stroke();
      return;
    }
    if (s.dab) { c.lineCap = 'round'; c.lineWidth = R * 0.8; c.strokeStyle = grey(g0 + 64, 0.8); along(c, s, k, 0, 0.1, 0.9); c.stroke(); return; }
    c.lineCap = 'round';
    const n = C.clamp(Math.round(R * 0.7), 2, 7);
    for (let i = 0; i < n; i++) { c.lineWidth = Math.max(0.5, R * 0.14); c.strokeStyle = grey(g0 + (r() - 0.5) * 76, 0.75); along(c, s, k, (r() * 2 - 1) * s.R * 0.78, r() * 0.08, 0.86 + r() * 0.12); c.stroke(); }
    c.lineWidth = Math.max(0.6, R * 0.17); c.strokeStyle = grey(g0 + 52, 0.85);
    along(c, s, k, s.R * 0.8, 0.02, 0.95); c.stroke(); along(c, s, k, -s.R * 0.8, 0.02, 0.95); c.stroke();
  }

  // a stroke that belongs to no picture, for showing
  const loose = (pts, R, col, r, P) => stroke(pts, R, col, r(), P.knife ? { a: 1, knife: true, wide: 0.95, skew: 0, col2: lift(col, 0.12) } : P.steps <= 1 ? { a: 1, dab: true } : { a: 1 });

  window.Painters = { PAINTERS, plan, desk, paint, relief, toolName, rgb, mix, loose, craft: { blur, read, attention, body, sketch, undercoat, schedule, small, heat, shortName, touch, squares, fence, standOff, worth, bother, CELL } };
})();
