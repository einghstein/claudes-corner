/* Paintings: the gallery. Frames are carved as height maps (a moulding profile across the
   frame, ornament along it, scrollwork at the corners) and lit pixel by pixel; the paint is
   lit the same way from the painters' own height map, so a lamp can rake across it. */
(function () {
  'use strict';
  const C = window.Corner, P = window.Painters, clamp = C.clamp, PI = Math.PI;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const round = (u, c, w) => { const d = (u - c) / w; return d > -1 && d < 1 ? Math.sqrt(1 - d * d) : 0; }; // a half-round moulding
  const dome = (a, b) => { const d = 1 - a * a - b * b; return d > 0 ? Math.sqrt(d) : 0; };

  // ------------------------------------------------------------------ frames
  // height(u, v, c, i): u runs across the frame from its outer edge (0) to the picture (1); v is
  // the distance along that side from its middle and c from its nearer corner, in frame widths;
  // i is the ornament's repeat, fitted to the side
  const FRAMES = {
    gilt: {
      name: 'carved and gilded', width: 0.112, metal: 1,
      height(u, v, c, rep) {
        let h = 0.1 + 0.16 * round(u, 0.06, 0.06) + 0.46 * smooth(0.1, 0.46, u) * (1 - 0.5 * smooth(0.64, 0.84, u)) + 0.24 * round(u, 0.55, 0.13) + 0.12 * round(u, 0.93, 0.055);
        const s = v / rep.a - Math.floor(v / rep.a) - 0.5, side = (u - 0.55) / 0.12;
        const plain = smooth(1.75, 2.0, c) * smooth(0.95, 1.15, Math.abs(v)); // away from corners and centres
        h += plain * (0.13 * dome(s / 0.36, side) + 0.09 * dome((Math.abs(s) - 0.5) / 0.07, side * 0.8)); // egg and dart
        const b = v / rep.b - Math.floor(v / rep.b) - 0.5; h += 0.07 * dome(b / 0.42, (u - 0.93) / 0.05); // a string of beads
        const w = v / rep.c - Math.floor(v / rep.c) - 0.5; h += 0.075 * plain * dome(w / 0.46, (u - 0.27 - 0.05 * Math.cos(w * 6.28)) / 0.085); // a leaf wave in the hollow
        // acanthus scrolls: fans of leaves at the corners and in the middle of each side
        const fan = (x, y, size, n) => { const r = Math.hypot(x, y) / size; if (r > 1) return 0; const t = Math.atan2(y, x); return (1 - r * r) * (0.42 + 0.3 * Math.pow(Math.abs(Math.cos(t * n)), 0.7) * smooth(0.1, 0.4, r) + 0.2 * dome(r / 0.26, 0)); };
        const cx = c - 0.52, cy = u - 0.52;
        h += 0.46 * fan(cx, cy, 0.62, 4) + 0.3 * fan(c - 1.28, u - 0.5, 0.42, 3.5) + 0.2 * fan(c - 1.72, u - 0.56, 0.26, 3);
        h += 0.34 * fan(v, u - 0.5, 0.5, 4) + 0.2 * fan(Math.abs(v) - 0.62, u - 0.54, 0.32, 3);
        return h;
      },
    },
    reeded: {
      name: 'reeded and gilded', width: 0.092, metal: 1, pale: true,
      height(u, v, c, rep) {
        const k = u * 13, r = Math.abs(Math.sin(k * PI));
        let h = 0.2 + 0.4 * Math.pow(Math.sin(PI * clamp(u * 1.04, 0, 1)), 0.55) + (u > 0.06 && u < 0.94 ? 0.055 * Math.pow(r, 0.7) : 0.05);
        const a = Math.abs(v) - rep.d; if (Math.abs(a) < 0.05) h += 0.05 * round(a, 0, 0.05); // ties round the bundle
        return h;
      },
    },
    ebony: {
      name: 'ebonised, with ripple mouldings', width: 0.105, wood: [34, 24, 20], sheen: 0.5,
      height(u, v) {
        const ripple = (a, b, f) => (u > a && u < b ? 0.036 * (1 + Math.sin(v * f + 0.6 * Math.sin((u - a) / (b - a) * PI))) * Math.sin((u - a) / (b - a) * PI) : 0);
        return 0.2 + 0.2 * smooth(0, 0.05, u) + ripple(0.08, 0.26, 62) + 0.28 * round(u, 0.4, 0.13) + 0.1 * smooth(0.52, 0.55, u) + ripple(0.56, 0.72, 90) - 0.26 * smooth(0.72, 0.9, u) + 0.09 * round(u, 0.95, 0.045);
      },
      sight: 0.9,
    },
    oak: {
      name: 'plain oak', width: 0.076, wood: [150, 104, 60], grain: 1, sheen: 0.16,
      height(u, v, c) { return 0.3 * smooth(0, 0.07, u) + 0.04 * round(u, 0.5, 0.5) - 0.24 * smooth(0.88, 1, u) - (Math.abs(c - u) < 0.012 ? 0.05 : 0) - (Math.hypot(c - 0.5, u - 0.32) < 0.055 || Math.hypot(c - 0.32, u - 0.5) < 0.055 ? 0.02 : 0); },
    },
    float: {
      name: 'a thin limed-ash tray', width: 0.03, wood: [206, 190, 166], grain: 0.6, sheen: 0.06,
      height(u) { return u < 0.52 ? 0.6 * smooth(0, 0.08, u) - 0.5 * smooth(0.44, 0.52, u) : 0.02; }, gap: 0.5,
    },
  };
  // which frame suits: by subject and painter, settled by the picture's own seed
  function choose(scene, who) {
    const r = C.rng('frame:' + scene.seed + scene.subject);
    if (scene.subject === 'fields') return 'float';
    if (who === 'belmorsen' || who === 'dalvenna') return r.pick(who === 'belmorsen' ? ['ebony', 'gilt'] : ['oak', 'float']);
    return r.pick({ still: ['ebony', 'ebony', 'gilt', 'oak'], night: ['reeded', 'ebony', 'gilt'], pond: ['reeded', 'gilt', 'oak'], woods: ['oak', 'gilt', 'reeded'] }[scene.subject] || ['gilt', 'gilt', 'reeded', 'oak']);
  }

  // a frame of width t round a picture w by h (device pixels), as a canvas (w + 2t) by (h + 2t)
  function carve(style, w, h, t, seed) {
    const F = FRAMES[style], fw = Math.round(w + 2 * t), fh = Math.round(h + 2 * t), cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
    const c = cv.getContext('2d', { willReadFrequently: true }), img = c.createImageData(fw, fh), px = new Uint32Array(img.data.buffer), H = new Float32Array(fw * fh), nz = window.Scenes.noise2('grain' + seed);
    // repeats are stretched so that every side ends as it began
    const fit = (len, want) => { const l = len / t; return l / Math.max(1, Math.round(l / want)); };
    const rep = [fh, fw].map(len => ({ a: fit(len, 0.4), b: fit(len, 0.115), c: fit(len, 0.62), d: len / t / 2 - 2.1 }));
    const inside = (x, y) => x >= t + 2 && x < fw - t - 2 && y >= t + 2 && y < fh - t - 2;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      if (inside(x, y)) { x = fw - Math.floor(t) - 3; continue; } // skip the hole
      const dl = x + 0.5, dr = fw - dl, dt = y + 0.5, db = fh - dt, d = Math.min(dl, dr, dt, db), flat = d === dt || d === db;
      const v = (flat ? dl - fw / 2 : dt - fh / 2) / t, corner = (flat ? Math.min(dl, dr) : Math.min(dt, db)) / t;
      H[y * fw + x] = F.height(Math.min(1, d / t), v, corner, rep[flat ? 1 : 0]);
    }
    const bump = t * 0.42, wood = F.wood || [0, 0, 0], L = [-0.46, -0.66, 0.6], hx = -0.265, hy = -0.38, hz = 0.886;
    const hi = F.pale ? [236, 206, 142] : [232, 184, 92], lo = F.pale ? [120, 88, 46] : [104, 58, 22];
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      if (inside(x, y)) { x = fw - Math.floor(t) - 3; continue; } // skip the hole
      const i = y * fw + x, h0 = H[i];
      const gx = ((x < fw - 1 ? H[i + 1] : h0) - (x ? H[i - 1] : 0)) * bump * 0.5, gy = ((y < fh - 1 ? H[i + fw] : h0) - (y ? H[i - fw] : 0)) * bump * 0.5, m = 1 / Math.sqrt(gx * gx + gy * gy + 1);
      const diff = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) * m), nh = Math.max(0, (-gx * hx - gy * hy + hz) * m), d = Math.min(x + 0.5, fw - x - 0.5, y + 0.5, fh - y - 0.5) / t;
      let r, g, b;
      if (F.metal || (F.sight && d > F.sight)) {
        const wear = nz(x / (t * 0.32), y / (t * 0.32), 3), q = clamp(diff * 1.12 - 0.08 + (wear - 0.5) * 0.22, 0, 1) * (0.66 + 0.4 * clamp(h0 * 1.3, 0, 1)), sp = Math.pow(nh, 26) * 0.75;
        r = lo[0] + (hi[0] - lo[0]) * q + 255 * sp * 0.62; g = lo[1] + (hi[1] - lo[1]) * q + 228 * sp * 0.6; b = lo[2] + (hi[2] - lo[2]) * q + 160 * sp * 0.6;
        if (!F.pale && wear > 0.64 && h0 > 0.45) { const k = (wear - 0.64) * 1.5; r += (150 - r) * k; g += (62 - g) * k; b += (36 - b) * k; } // red bole showing through worn gold
      } else {
        const flat = Math.min(y, fh - y) < Math.min(x, fw - x), a = flat ? x : y, e = flat ? y : x, gr = F.grain ? (nz(a / (t * 1.6), e / (t * 0.045), 3) - 0.5) * F.grain : 0, sp = Math.pow(nh, 22) * F.sheen, q = 0.32 + 0.78 * diff + gr * 0.55;
        r = wood[0] * q + 255 * sp * 0.6; g = wood[1] * q + 246 * sp * 0.6; b = wood[2] * q + 232 * sp * 0.6;
        if (F.gap && d > F.gap) { r *= 0.28; g *= 0.28; b *= 0.3; }
      }
      px[i] = 0xff000000 | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255);
    }
    c.putImageData(img, 0, 0);
    return cv;
  }

  // ------------------------------------------------------------------ the wall
  const WALLS = {
    light: { wall: [176, 186, 172], deep: [140, 152, 140], glow: 'rgba(255, 250, 236, 0.5)', shade: 'rgba(40, 48, 44, 0.34)', shadow: 0.42 },
    dark: { wall: [44, 62, 55], deep: [16, 24, 22], glow: 'rgba(255, 222, 160, 0.36)', shade: 'rgba(0, 0, 0, 0.55)', shadow: 0.7 },
  };
  let plasterTile = null;
  function plaster() {
    if (plasterTile) return plasterTile;
    const n = 192, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const c = cv.getContext('2d'), img = c.createImageData(n, n), r = C.rng('plaster');
    // a tiny woven wall cloth: random threads, warp and weft
    const warp = Array.from({ length: n }, () => r()), weft = Array.from({ length: n }, () => r());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4, v = ((x + y) & 1 ? warp[x] : weft[y]) * 0.7 + r() * 0.3; img.data[k] = img.data[k + 1] = img.data[k + 2] = v > 0.5 ? 255 : 0; img.data[k + 3] = Math.abs(v - 0.5) * 34; }
    c.putImageData(img, 0, 0);
    return (plasterTile = cv);
  }
  // where everything goes on a stage w by h (CSS pixels)
  function layout(w, h, aspect, style) {
    const small = w < 520, mx = small ? 12 : Math.max(24, w * 0.045), top = small ? 34 : 50, bot = small ? 16 : 28, f = FRAMES[style].width * (small ? 0.82 : 1);
    // the frame's width goes with the square root of the picture's area
    const g = Math.sqrt(1 / aspect) * f * 2, pw = Math.min((w - 2 * mx) / (1 + g), (h - top - bot) / (1 / aspect + g)), ph = pw / aspect, t = Math.sqrt(pw * ph) * f;
    return { x: (w - pw) / 2, y: top + t + Math.max(0, (h - top - bot - ph - 2 * t) / 2), w: pw, h: ph, t, small };
  }
  // the wall with the framed (still empty) picture on it
  function backdrop(w, h, dpr, box, style, theme, seed) {
    const cv = document.createElement('canvas'); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d'), Z = WALLS[theme]; c.scale(dpr, dpr);
    const cx = w / 2, cy = box.y + box.h * 0.42;
    c.fillStyle = P.rgb(Z.wall); c.fillRect(0, 0, w, h);
    c.save(); c.scale(1 / dpr, 1 / dpr); c.fillStyle = c.createPattern(plaster(), 'repeat'); c.fillRect(0, 0, cv.width, cv.height); c.restore();
    let g = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.2, cx, cy, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, P.rgb(Z.deep, 0)); g.addColorStop(1, P.rgb(Z.deep, theme === 'dark' ? 0.95 : 0.75)); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // the picture light: a brass tube on an arm, and its pool on the wall
    const ox = box.x - box.t, oy = box.y - box.t, ow = box.w + 2 * box.t, oh = box.h + 2 * box.t, lw = clamp(ow * 0.3, 70, 190), ly = oy - (box.small ? 13 : 19);
    c.save(); c.translate(cx, ly + 4); c.scale(1, 0.72); g = c.createRadialGradient(0, 0, 4, 0, 0, ow * 0.62); g.addColorStop(0, Z.glow); g.addColorStop(1, 'rgba(255, 222, 160, 0)'); c.fillStyle = g; c.fillRect(-w, -h, 2 * w, 3 * h); c.restore();
    // the frame's shadow, then the frame
    c.save(); c.shadowColor = `rgba(0,0,0,${Z.shadow})`; c.shadowBlur = 26 * dpr; c.shadowOffsetY = 12 * dpr; c.shadowOffsetX = 5 * dpr; c.fillStyle = '#000'; c.fillRect(ox + 1, oy + 1, ow - 2, oh - 2); c.shadowBlur = 5 * dpr; c.shadowOffsetY = 3 * dpr; c.shadowOffsetX = 1.5 * dpr; c.fillRect(ox + 1, oy + 1, ow - 2, oh - 2); c.restore();
    const fr = carve(style, Math.round(box.w * dpr), Math.round(box.h * dpr), box.t * dpr, seed);
    c.drawImage(fr, ox, oy, ow, oh);
    c.save(); c.beginPath(); c.rect(ox, oy, ow, oh); c.clip(); // light falls off down the frame
    g = c.createLinearGradient(0, oy, 0, oy + oh); g.addColorStop(0, 'rgba(255,240,205,0.16)'); g.addColorStop(0.3, 'rgba(255,240,205,0)'); g.addColorStop(1, Z.shade); c.globalAlpha = theme === 'dark' ? 0.8 : 0.5; c.fillStyle = g; c.fillRect(ox, oy, ow, oh); c.restore();
    const brass = c.createLinearGradient(0, ly - 6, 0, ly + 6); for (const [a, b] of [[0, '#7d5c2a'], [0.3, '#f0d28a'], [0.55, '#b98d43'], [1, '#5c4119']]) brass.addColorStop(a, b);
    c.strokeStyle = '#8d6a30'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, oy + 3); c.quadraticCurveTo(cx, ly - 9, cx, ly); c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.roundRect(cx - lw / 2 + 3, ly + 1, lw, 9, 4.5); c.fill();
    c.fillStyle = brass; c.beginPath(); c.roundRect(cx - lw / 2, ly - 5, lw, 10, 5); c.fill();
    c.fillStyle = '#fff3cf'; c.globalAlpha = theme === 'dark' ? 0.95 : 0.6; c.beginPath(); c.roundRect(cx - lw / 2 + 7, ly + 3.4, lw - 14, 2.2, 1.1); c.fill();
    return cv;
  }
  // the weave of the canvas, as a tile to lay over the paint
  function weave(dpr) {
    const n = Math.max(2, Math.round(1.6 * dpr)), cv = document.createElement('canvas'); cv.width = cv.height = n * 8;
    const c = cv.getContext('2d'), r = C.rng('weave');
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const over = (i + j) & 1, a = 0.018 + r() * 0.035; c.fillStyle = over ? `rgba(255,250,238,${a})` : `rgba(28,18,8,${a * 1.2})`; c.fillRect(i * n, j * n, n, n); c.fillStyle = `rgba(20,12,6,${a * 0.8})`; c.fillRect(i * n, j * n + n - 1, n, 1); }
    return cv;
  }

  // ------------------------------------------------------------------ light on the paint
  // Height of the paint, drawn stroke by stroke in grey; its slopes; and an overlay of light and
  // shade for a lamp at any place. compute() is a generator so it can be spread over frames.
  class Relief {
    constructor() { this.ready = false; this.cv = document.createElement('canvas'); }
    * compute(strokes, n, W, H, wide) {
      this.ready = false;
      const k = Math.min(2.4, wide / W), w = Math.round(W * k), h = Math.round(H * k), hv = document.createElement('canvas'); hv.width = w; hv.height = h;
      const c = hv.getContext('2d', { willReadFrequently: true }); c.fillStyle = 'rgb(84,84,84)'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) { P.relief(c, strokes[i], k); if (i % 260 === 259) yield; }
      const d = c.getImageData(0, 0, w, h).data, z = new Float32Array(w * h), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) z[i] = d[i * 4] + 3 * (((x >> 1) + (y >> 1)) & 1);
      yield;
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gx[i] = (z[i + 1] - z[i - 1]) * 0.5 + (z[i + 1 - w] - z[i - 1 - w] + z[i + 1 + w] - z[i - 1 + w]) * 0.25; gy[i] = (z[i + w] - z[i - w]) * 0.5 + (z[i + w - 1] - z[i - w - 1] + z[i + w + 1] - z[i - w + 1]) * 0.25; }
      Object.assign(this, { w, h, gx, gy, k });
      this.cv.width = w; this.cv.height = h; this.ctx = this.cv.getContext('2d'); this.img = this.ctx.createImageData(w, h); this.px = new Uint32Array(this.img.data.buffer);
      this.ready = true;
    }
    // the gallery's own light, from above and a little to the left
    still(amount = 0.5) {
      const { gx, gy, px } = this;
      for (let i = 0; i < px.length; i++) { const s = -(gx[i] * 0.42 + gy[i] * 0.9) * amount, a = Math.min(120, Math.abs(s) * 1.5) | 0; px[i] = s > 0 ? (a << 24) | 0xdcf2ff : ((a * 1.1) << 24) | 0x0a1220; }
      this.ctx.putImageData(this.img, 0, 0);
    }
    // a lamp held near the surface at (lx, ly), both 0 to 1 across the picture (and beyond)
    lamp(lx, ly, reach = 0.2) {
      const { w, h, gx, gy, px } = this, X = lx * w, Y = ly * h, z = reach * w, b = 0.03, far = 1 / (w * w * 0.3);
      for (let y = 0, i = 0; y < h; y++) {
        const dy = Y - y, dy2 = dy * dy + z * z;
        for (let x = 0; x < w; x++, i++) {
          const dx = X - x, d2 = dx * dx + dy2, inv = 1 / Math.sqrt(d2), nx = -gx[i] * b, ny = -gy[i] * b, nm = 1 / Math.sqrt(nx * nx + ny * ny + 1);
          const dot = (nx * dx + ny * dy + z) * inv * nm, pool = 1 / (1 + d2 * far);
          let v = 0.15 + 1.28 * pool * (dot > 0 ? Math.sqrt(dot) : 0) * (0.55 + 0.45 * dot);
          const gl = (nx * dx * inv + ny * dy * inv + z * inv + 1) * nm; // towards the half-way vector, unnormalised
          if (gl > 1.36) v += (gl - 1.36) * 1.5 * pool;
          px[i] = v < 1 ? (((1 - v) * 255) << 24) | 0x040608 : (Math.min(150, (v - 1) * 190) << 24) | 0xc8ebff;
        }
      }
      this.ctx.putImageData(this.img, 0, 0);
    }
  }

  // ------------------------------------------------------------------ the tool in hand
  // a brush or a knife whose tip is at (x, y); size in CSS pixels, col is the paint on it
  function tool(c, x, y, size, col, knife, tilt = 0, lift = 0) {
    const s = clamp(size, 2.4, 26), len = 150 + s * 5, a = -0.92 + tilt;
    c.save(); c.translate(x, y - lift);
    c.save(); c.translate(3 + lift * 1.6, 5 + lift * 1.6); c.rotate(a + PI / 2 + 0.12); c.globalAlpha = 0.2; c.fillStyle = '#000'; c.beginPath(); c.ellipse(0, -len * 0.42, s * 0.5 + 2, len * 0.42, 0, 0, PI * 2); c.fill(); c.restore();
    c.rotate(a + PI / 2);
    const metal = (w) => { const g = c.createLinearGradient(-w, 0, w, 0); for (const [t, v] of [[0, '#6d7074'], [0.3, '#f2f4f5'], [0.55, '#a5a9ad'], [1, '#4d5054']]) g.addColorStop(t, v); return g; };
    const wood = (w, l, d) => { const g = c.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, d); g.addColorStop(0.35, l); g.addColorStop(1, d); return g; };
    if (knife) {
      const bl = 26 + s * 2.1, bw = 5 + s * 0.42;
      c.fillStyle = metal(bw); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-bw, -bl * 0.22, -bw * 0.86, -bl * 0.85); c.lineTo(-2, -bl); c.lineTo(2, -bl); c.lineTo(bw * 0.86, -bl * 0.85); c.quadraticCurveTo(bw, -bl * 0.22, 0, 0); c.fill();
      c.fillStyle = P.rgb(col); c.beginPath(); c.moveTo(0, 1); c.quadraticCurveTo(-bw * 1.05, -bl * 0.2, -bw * 0.8, -bl * 0.42); c.quadraticCurveTo(0, -bl * 0.55, bw * 0.8, -bl * 0.36); c.quadraticCurveTo(bw, -bl * 0.2, 0, 1); c.fill();
      c.strokeStyle = metal(2.4); c.lineWidth = 3; c.beginPath(); c.moveTo(0, -bl + 1); c.quadraticCurveTo(1, -bl - 12, 0, -bl - 24); c.stroke();
      c.fillStyle = wood(6, '#b06a3c', '#5f3218'); c.beginPath(); c.roundRect(-5.5, -bl - 96, 11, 74, 5); c.fill();
    } else {
      const bl = 9 + s * 1.5, bw = Math.max(1.4, s * 0.62), fl = 13 + s * 1.1;
      c.fillStyle = '#c9a878'; c.beginPath(); c.moveTo(-bw * 0.9, -bl); c.quadraticCurveTo(-bw * 1.2, -bl * 0.45, -bw * 0.35, 0); c.lineTo(bw * 0.35, 0); c.quadraticCurveTo(bw * 1.2, -bl * 0.45, bw * 0.9, -bl); c.fill();
      c.fillStyle = P.rgb(col); c.beginPath(); c.moveTo(-bw * 1.02, -bl * 0.62); c.quadraticCurveTo(-bw * 1.15, -bl * 0.35, -bw * 0.4, 0.6); c.lineTo(bw * 0.4, 0.6); c.quadraticCurveTo(bw * 1.15, -bl * 0.35, bw * 1.02, -bl * 0.68); c.quadraticCurveTo(0, -bl * 0.5, -bw * 1.02, -bl * 0.62); c.fill();
      c.fillStyle = metal(bw); c.beginPath(); c.moveTo(-bw * 0.95, -bl + 0.5); c.lineTo(bw * 0.95, -bl + 0.5); c.lineTo(Math.max(1.6, bw * 0.62), -bl - fl); c.lineTo(-Math.max(1.6, bw * 0.62), -bl - fl); c.fill();
      c.fillStyle = 'rgba(40,40,44,0.4)'; c.fillRect(-bw * 0.8, -bl - fl * 0.42, bw * 1.6, 1.2); c.fillRect(-bw * 0.76, -bl - fl * 0.58, bw * 1.52, 1.2);
      const h0 = -bl - fl, w0 = Math.max(1.6, bw * 0.62), w1 = Math.max(2.6, bw * 0.78);
      c.fillStyle = wood(w1, '#c4452c', '#6d1e14'); c.beginPath(); c.moveTo(-w0, h0 + 0.5); c.bezierCurveTo(-w1 * 1.35, h0 - 26, -w1, h0 - 54, -1.2, h0 - len * 0.78); c.quadraticCurveTo(0, h0 - len * 0.82, 1.2, h0 - len * 0.78); c.bezierCurveTo(w1, h0 - 54, w1 * 1.35, h0 - 26, w0, h0 + 0.5); c.fill();
      c.fillStyle = '#f0e6d2'; c.globalAlpha *= 0.9; c.beginPath(); c.ellipse(0, h0 - len * 0.755, 1.5, len * 0.05, 0, 0, PI * 2); c.fill();
    }
    c.restore();
  }

  window.Gallery = { FRAMES, WALLS, choose, carve, layout, backdrop, weave, Relief, tool };
})();
