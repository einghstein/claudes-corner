/* Film — the green film of algae that grows on the inside of the front glass: thicker where the light and the noise
   of the seed say so, eaten in tracks by snails, wiped off by the keeper's magnet. Exposes window.Film. */
(function () {
  'use strict';
  const C = window.Corner, TK = window.Tank;
  const GX = 192, GY = 80, TILE = 8, SUB = 3, TX = GX / TILE, TY = GY / TILE;   // squares across and up the glass; tiles are redrawn one at a time
  const MOST = 0.4;                                                       // how solid the thickest film looks

  function noise(r, nx, ny) {
    const g = new Float32Array((nx + 2) * (ny + 2)); for (let i = 0; i < g.length; i++) g[i] = r();
    return (u, v) => { const x = u * nx, y = v * ny, i = Math.min(nx, Math.floor(x)), j = Math.min(ny, Math.floor(y)), s = C.smoothstep(0, 1, x - i), t = C.smoothstep(0, 1, y - j), at = (a, b) => g[b * (nx + 2) + a]; return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t; };
  }
  // how thick the film can get in each square: patches, more of it low down and along the edges
  function create(seed, start) {
    const r = C.rng('film:' + seed), a = noise(r, 9, 5), b = noise(r, 26, 13), A = new Float32Array(GX * GY), cap = new Float32Array(GX * GY);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const u = (i + 0.5) / GX, v = (j + 0.5) / GY, edge = Math.max(0, 1 - Math.min(u, 1 - u) * 9) * 0.35 + Math.max(0, 0.45 - v) * 0.7, c = C.clamp(0.1 + 0.75 * a(u, v) + 0.35 * (b(u, v) - 0.4) + edge, 0.12, 1);
      cap[j * GX + i] = c; A[j * GX + i] = start ? C.clamp((c - 0.38) * 0.8 * start, 0, 1) : 0;
    }
    return { A, cap, stale: new Uint8Array(TX * TY).fill(1), at: 0, wait: 0, cv: null, big: null };
  }
  const cell = (T, x, y) => { const i = Math.floor(x / T.W * GX), j = Math.floor(y / T.H * GY); return i < 0 || j < 0 || i >= GX || j >= GY ? -1 : j * GX + i; };
  const at = (T, x, y) => { const k = cell(T, x, y); return k < 0 || y < TK.floorY(T, x, 0) ? 0 : T.film.A[k]; };

  // dd: days gone by, light: how bright they were. While somebody is watching, a little time is saved up first.
  function grow(T, dd, light) {
    const F = T.film, all = dd >= 0.02; F.wait += dd * (0.15 + 0.85 * light);
    if (!all && F.wait < 0.02) return;                                   // about every five seconds
    const k = F.wait * 0.62; for (let q = 0; q < GY * GX; q++) { const a = F.A[q], c = F.cap[q]; F.A[q] = a < c ? a + k * (0.1 + a) * (c - a) * 1.6 : a; }
    F.wait = 0; F.stale.fill(1);
  }
  // takes up to `amount` off everything within r of x, y; gives back how much that was, in full squares
  function eat(T, x, y, r, amount) {
    const F = T.film, sx = T.W / GX, sy = T.H / GY, i0 = Math.max(0, Math.floor((x - r) / sx)), i1 = Math.min(GX - 1, Math.floor((x + r) / sx)), j0 = Math.max(0, Math.floor((y - r) / sy)), j1 = Math.min(GY - 1, Math.floor((y + r) / sy)); let got = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * sx - x, dy = (j + 0.5) * sy - y, d = Math.hypot(dx, dy) / r; if (d > 1.15) continue;
      const k = j * GX + i, t = Math.min(F.A[k], amount * Math.min(1, (1.15 - d) * 2.5)); if (t > 0) { F.A[k] -= t; got += t; F.stale[Math.floor(j / TILE) * TX + Math.floor(i / TILE)] = 2; }
    }
    return got;
  }
  // where a snail with nothing to eat might go: the best of a few places picked at random, near ones first
  function lure(T, x, y, tries) {
    let best = null, bv = 0.1;
    for (let k = 0; k < tries; k++) { const u = 2 + Math.random() * (T.W - 4), v = 2 + Math.random() * (T.H - 3), a = at(T, u, v), w = a / (1 + Math.hypot(u - x, v - y) / 30); if (w > bv) { bv = w; best = { x: u, y: v }; } }
    return best;
  }
  // how green the glass is, 0 to 1
  function cover(T) { let s = 0; const A = T.film.A; for (let i = 0; i < A.length; i += 7) s += A[i]; return s / Math.ceil(A.length / 7); }

  // ------------------------------------------------------------------ on screen
  let grain = null;
  function paintTile(T, F, k) {
    const g = F.g, im = F.im, tx = k % TX, ty = Math.floor(k / TX), n = TILE * SUB, D = im.data, get = (i, j) => F.A[Math.min(GY - 1, Math.max(0, j)) * GX + Math.min(GX - 1, Math.max(0, i))];
    for (let px = 0; px < n; px++) for (let py = 0, gx = tx * TILE + (px + 0.5) / SUB - 0.5, sand = TK.floorY(T, (gx + 0.5) / GX * T.W, 0) / T.H * GY; py < n; py++) {
      const gy = ty * TILE + (py + 0.5) / SUB - 0.5, i = Math.floor(gx), j = Math.floor(gy), s = gx - i, t = gy - j;
      const a = (get(i, j) * (1 - s) + get(i + 1, j) * s) * (1 - t) + (get(i, j + 1) * (1 - s) + get(i + 1, j + 1) * s) * t, w = grain[((ty * n + py) % 256) * 256 + (tx * n + px) % 256], q = ((n - 1 - py) * n + px) * 4;
      D[q] = 104 + 34 * w; D[q + 1] = 142 + 26 * w; D[q + 2] = 58; D[q + 3] = 255 * C.clamp(MOST * (a * (0.72 + 0.56 * w) + (w > 0.86 ? 0.25 * a : 0)), 0, 0.62) * C.clamp(gy - sand + 0.8, 0, 1);
    }
    g.putImageData(im, tx * n, (TY - 1 - ty) * n); F.stale[k] = 0; enlarge(F, k);
  }
  // the same square in the full-size picture, which can then be laid over the tank as it is. It takes the edges of its
  // neighbours along, or a line would show between them.
  function enlarge(F, k) {
    const n = TILE * SUB, x = (k % TX) * n, y = (TY - 1 - Math.floor(k / TX)) * n, sx = F.big.width / F.cv.width, sy = F.big.height / F.cv.height, x0 = Math.floor((x - 1) * sx), y0 = Math.floor((y - 1) * sy), w = Math.ceil((x + n + 1) * sx) - x0, h = Math.ceil((y + n + 1) * sy) - y0, G = F.G;
    G.save(); G.beginPath(); G.rect(x0, y0, w, h); G.clip(); G.clearRect(x0, y0, w, h); G.drawImage(F.cv, x - 4, y - 4, n + 8, n + 8, (x - 4) * sx, (y - 4) * sy, (n + 8) * sx, (n + 8) * sy); G.restore();
  }
  function draw(ctx, T, v) {
    const F = T.film, n = TILE * SUB;
    if (!grain) { const r = C.rng('grain'); grain = new Float32Array(65536); for (let i = 0; i < 65536; i++) grain[i] = r(); }
    if (!F.cv) { F.cv = document.createElement('canvas'); F.cv.width = GX * SUB; F.cv.height = GY * SUB; F.g = F.cv.getContext('2d'); F.im = F.g.createImageData(n, n); }
    const m = ctx.getTransform(), d = m.a, x0 = Math.round(v.X(0, 0) * d), y0 = Math.round(v.Y(T.H, 0) * d), w = Math.max(1, Math.round((v.X(0, 0) + T.W * v.px) * d) - x0), h = Math.max(1, Math.round((v.Y(T.H, 0) + T.H * v.px) * d) - y0);
    if (!F.big || F.big.width !== w || F.big.height !== h) { F.big = document.createElement('canvas'); F.big.width = w; F.big.height = h; F.G = F.big.getContext('2d'); F.stale.fill(2); }
    let left = 3; for (let k = 0; k < F.stale.length; k++) if (F.stale[k] === 2) { paintTile(T, F, k); left--; }      // what was just eaten first, what has only grown when there is time
    for (let c = 0; c < F.stale.length && left > 0; c++) { const k = F.at = (F.at + 1) % F.stale.length; if (F.stale[k]) { paintTile(T, F, k); left--; } }
    ctx.drawImage(F.big, x0 / d, y0 / d, w / d, h / d);
  }

  // ------------------------------------------------------------------ between visits: a letter for every two by two squares
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function pack(F) { let s = ''; for (let j = 0; j < GY; j += 2) for (let i = 0; i < GX; i += 2) { const k = j * GX + i; s += ABC[Math.min(63, Math.round((F.A[k] + F.A[k + 1] + F.A[k + GX] + F.A[k + GX + 1]) / 4 * 63))]; } return s.replace(/A{4,}/g, m => `(${m.length})`); }
  function unpack(F, s) {
    s = String(s).replace(/\((\d+)\)/g, (m, n) => 'A'.repeat(Math.min(GX * GY, +n))); if (s.length !== GX * GY / 4) return false;
    for (let q = 0; q < s.length; q++) { const v = Math.max(0, ABC.indexOf(s[q])) / 63, i = (q % (GX / 2)) * 2, j = Math.floor(q / (GX / 2)) * 2, k = j * GX + i; F.A[k] = F.A[k + 1] = F.A[k + GX] = F.A[k + GX + 1] = v; }
    F.stale.fill(1); return true;
  }

  window.Film = { create, at, grow, eat, lure, cover, draw, pack, unpack };
})();
