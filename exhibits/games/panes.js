/* Rose window: the picture. A round window in a thick wall, discs of glass behind its bars, the coloured light on
   the floor, the glazier's drawing, the shelf with the discs, and a cat in the sun.
   Every opening is a shape in a circle of radius 1, pointing up; number i is turned by i steps clockwise.
     mix(bits)                         the colour of light through yellow 1, pink 2, blue 4
     tracery(p)                        [ring] { path, half, mid, size }, the openings of this window
     layout(w, h, k)                   where things are on the table
     bed(p, L, night, dpr)             everything that stands still, as a picture
     glass(p, d, R, dpr)               the glass of one disc;  bars(p, R, dpr, night)  what is in front of it
     disc(g, p, d, x, y, r, angle, o)  a disc on the shelf: o = { lit, active, signs }
     rose(g, p, x, y, r, want, o)      a whole window, small: for the case, the drawing, the collection
     cat(g, x, y, k, o)                o = { awake, breath, tail };  catShape: its outline
   Exposes window.Panes. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, TAU = Math.PI * 2;
  const BASE = { 1: [252, 205, 62], 2: [238, 74, 152], 4: [92, 166, 244] };
  const mix = v => { const c = [255, 253, 246]; for (const b of [1, 2, 4]) if (v & b) for (let i = 0; i < 3; i++) c[i] = Math.min(c[i], BASE[b][i]); return c; };
  const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`, to = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const sheet = (w, h, dpr) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr)); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, g]; };

  // ------------------------------------------------------------------ the openings
  const at = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
  // a leaf from r0 to r1, w wide on either side at rm; blunt: how round its outer end is
  function leaf(r0, r1, rm, w, blunt = 0.25) { const q = new Path2D(); q.moveTo(0, -r0); q.bezierCurveTo(w * 0.75, -(r0 + (rm - r0) * 0.55), w, -(rm - (rm - r0) * 0.2), w, -rm); q.bezierCurveTo(w, -(rm + (r1 - rm) * 0.6), w * blunt * 2, -r1, 0, -r1); q.bezierCurveTo(-w * blunt * 2, -r1, -w, -(rm + (r1 - rm) * 0.6), -w, -rm); q.bezierCurveTo(-w, -(rm - (rm - r0) * 0.2), -w * 0.75, -(r0 + (rm - r0) * 0.55), 0, -r0); q.closePath(); return q; }
  const SHAPES = [
    // half rounds at the rim, kites between them, petals
    (s, a) => { const big = s < 10, h = a / 2 * 0.87, k = new Path2D(), [x, y] = at(0.935, h), d = big ? 0.215 : 0.17; k.moveTo(-x, y); k.arc(0, 0, 0.935, -Math.PI / 2 - h, -Math.PI / 2 + h); k.ellipse(0, y, x, d, 0, 0, Math.PI); k.closePath();
      return [{ path: k, half: 0, mid: 0.845, size: d * 0.62 }, { path: leaf(big ? 0.46 : 0.52, big ? 0.785 : 0.82, big ? 0.64 : 0.67, big ? 0.112 : 0.076, 0.06), half: 0.5, mid: big ? 0.64 : 0.67, size: big ? 0.11 : 0.076 }, { path: leaf(0.15, big ? 0.6 : 0.645, big ? 0.43 : 0.465, big ? 0.13 : 0.088, 0.3), half: 0, mid: big ? 0.44 : 0.465, size: big ? 0.125 : 0.086 }]; },
    // large rounds, corners between them at the rim, pointed petals
    (s, a) => { const c = s > 9 ? 0.752 : 0.715, r = c * Math.sin(a / 2) * (s > 9 ? 0.92 : 0.8), k = new Path2D(), t = new Path2D(), h = a / 2 * 0.62; k.arc(0, -c, r, 0, TAU); k.closePath(); const [x, y] = at(0.94, h), tip = -(c + r * 0.14); t.moveTo(-x, y); t.arc(0, 0, 0.94, -Math.PI / 2 - h, -Math.PI / 2 + h); t.quadraticCurveTo(x * 0.3, y + 0.035, 0.008, tip); t.lineTo(-0.008, tip); t.quadraticCurveTo(-x * 0.3, y + 0.035, -x, y); t.closePath();
      return [{ path: k, half: 0, mid: c, size: r * 0.7 }, { path: t, half: 0.5, mid: 0.885, size: s > 9 ? 0.05 : 0.07 }, { path: leaf(0.15, c - r - 0.035, (c - r) * 0.72, s > 9 ? 0.092 : 0.118, 0.16), half: 0, mid: (c - r) * 0.72, size: s > 9 ? 0.085 : 0.12 }]; },
    // tall pointed lights, drops between their heads, round petals
    (s, a) => { const k = new Path2D(), h = a / 2 * 0.8, r0 = 0.47, r1 = s > 9 ? 0.76 : 0.7, [x0, y0] = at(r0, h * 0.94), [x1, y1] = at(r1, h); k.moveTo(-x0, y0); k.lineTo(-x1, y1); k.quadraticCurveTo(-x1 * 0.9, y1 - 0.13, 0, -0.935); k.quadraticCurveTo(x1 * 0.9, y1 - 0.13, x1, y1); k.lineTo(x0, y0); k.quadraticCurveTo(0, y0 - 0.03, -x0, y0); k.closePath();
      const w = s > 9 ? 0.074 : 0.12; return [{ path: k, half: 0, mid: 0.66, size: s > 9 ? 0.12 : 0.17 }, { path: leaf(s > 9 ? 0.765 : 0.71, 0.945, 0.885, w, 0.5), half: 0.5, mid: 0.88, size: w * 0.8 }, { path: leaf(0.14, 0.435, 0.335, s > 9 ? 0.078 : 0.115, 0.45), half: 0, mid: 0.33, size: s > 9 ? 0.072 : 0.11 }]; },
  ];
  const made = {};
  function tracery(p) {
    const key = p.trace + ':' + p.s; if (made[key]) return made[key]; const a = TAU / p.s, l = SHAPES[p.trace % SHAPES.length](p.s, a);
    for (const o of l) { o.each = Array.from({ length: p.s }, (_, i) => { const q = new Path2D(); q.addPath(o.path, new DOMMatrix().rotateSelf((i + o.half) * 360 / p.s)); return q; }); o.at = i => at(o.mid, (i + o.half) * a); }
    return made[key] = l;
  }
  // signs in the glass, for eyes that don't tell the colours apart: a dot, a triangle, a wave
  function sign(g, x, y, v, r) {
    const l = [1, 2, 4].filter(b => v & b); if (!l.length) return; const k = r / (l.length > 1 ? 1.9 : 1.25), step = k * 1.5; g.save(); g.translate(x - (l.length - 1) * step / 2, y); g.fillStyle = g.strokeStyle = 'rgba(20,14,20,.82)'; g.lineWidth = k * 0.34; g.lineCap = 'round';
    for (const b of l) { g.beginPath(); if (b === 1) { g.arc(0, 0, k * 0.42, 0, TAU); g.fill(); } else if (b === 2) { g.moveTo(0, -k * 0.6); g.lineTo(k * 0.58, k * 0.45); g.lineTo(-k * 0.58, k * 0.45); g.closePath(); g.fill(); } else { g.moveTo(-k * 0.6, k * 0.1); g.quadraticCurveTo(-k * 0.3, -k * 0.6, 0, 0); g.quadraticCurveTo(k * 0.3, k * 0.6, k * 0.6, -k * 0.1); g.stroke(); } g.translate(step, 0); }
    g.restore();
  }

  // ------------------------------------------------------------------ glass and bars
  function glass(p, d, R, dpr) {
    const [c, g] = sheet(R * 2, R * 2, dpr), r = C.rng(`glass:${p.word}:${d}`); g.translate(R, R); g.scale(R, R); g.lineJoin = 'round'; g.lineWidth = 0.034;
    tracery(p).forEach((o, l) => p.discs[d][l].forEach((v, i) => { if (!v) return; const t = r.float(-0.055, 0.075), c1 = to(mix(v), t > 0 ? [255, 255, 255] : [40, 20, 40], Math.abs(t) * 1.6), c2 = to(mix(v), [40, 20, 40], 0.06), [x, y] = o.at(i), m = g.createLinearGradient(x - o.size, y - o.size, x + o.size, y + o.size); m.addColorStop(0, css(c1)); m.addColorStop(1, css(c2)); g.fillStyle = m; g.strokeStyle = m; g.fill(o.each[i]); g.stroke(o.each[i]); }));
    return c;
  }
  function bars(p, R, dpr, night) {
    const [c, g] = sheet(R * 2, R * 2, dpr); g.translate(R, R); g.scale(R, R); const T = tracery(p), cut = () => { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (const o of T) for (const q of o.each) g.fill(q); g.beginPath(); g.arc(0, 0, 0.098, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; };
    const m = g.createLinearGradient(-0.7, -0.8, 0.7, 0.8); m.addColorStop(0, night ? '#39404e' : '#5f564a'); m.addColorStop(1, night ? '#1d212b' : '#3b342d'); g.fillStyle = m; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill();
    // a groove along the middle of the bars, and edges that catch the light of the glass
    g.lineWidth = 0.03; g.strokeStyle = night ? 'rgba(150,165,200,.28)' : 'rgba(255,240,210,.3)'; for (const o of T) for (const q of o.each) g.stroke(q); g.lineWidth = 0.012; g.strokeStyle = 'rgba(10,8,8,.55)'; for (const o of T) for (const q of o.each) g.stroke(q); g.beginPath(); g.arc(0, 0, 0.104, 0, TAU); g.stroke();
    cut(); return c;
  }
  // streaks and little bubbles, laid over the whole window
  function streaks(R, dpr) {
    const [c, g] = sheet(R * 2, R * 2, dpr), r = C.rng('streaks'); g.beginPath(); g.arc(R, R, R, 0, TAU); g.clip();
    for (let i = 0; i < 90; i++) { const x = r.float(0, 2) * R, y = r.float(0, 2) * R, l = r.float(0.1, 0.5) * R, a = r.float(-0.5, 0.2); g.strokeStyle = r.chance(0.55) ? `rgba(255,255,255,${r.float(0.05, 0.2)})` : `rgba(60,20,60,${r.float(0.02, 0.07)})`; g.lineWidth = r.float(0.006, 0.03) * R; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + l * a, x + l, y + l * a * 0.4); g.stroke(); }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${r.float(0.25, 0.6)})`; g.beginPath(); g.arc(r.float(0, 2) * R, r.float(0, 2) * R, r.float(0.003, 0.008) * R, 0, TAU); g.fill(); } return c;
  }

  // ------------------------------------------------------------------ where things are
  function layout(w, h, k) {
    const L = { w, h, k, phone: w / h < 1.12 };
    if (!L.phone) {
      const F = L.floor = Math.round(h * 0.775), R = Math.min((F - 26) / 2.5, w * 0.215), rim = L.rim = 1.235, col = Math.min(w - 2 * R * rim - 84, R * 2.75), left = (w - 2 * R * rim - 40 - col) / 2;
      L.win = { x: left + R * rim, y: F / 2 + 2, R }; const x0 = left + 2 * R * rim + 40, rr = Math.min(col / k / 2 - 5, h * 0.094), sy = F - 16; L.shelves = [{ x: x0 - 6, y: sy, w: col + 12 }]; const step = Math.min(col / k, rr * 2 + 26);
      L.discs = Array.from({ length: k }, (_, d) => ({ x: x0 + col / 2 + (d - (k - 1) / 2) * step, y: sy - rr - 1, r: rr })); const top = 50, room = sy - 2 * rr - 20 - top, r = Math.min(room / 2 - 17, col / 2 - 20); L.plan = { x: x0 + col / 2, y: top + room / 2, r, w: 2 * r + 34, h: 2 * r + 34 };
      L.light = { x: L.win.x + R * 0.42, y: F + (h - F) * 0.52, rx: R * 1.22, ry: (h - F) * 0.38, skew: R * 0.24 }; L.cat = { x: L.light.x + L.light.rx + 58 * h / 690, y: F + (h - F) * 0.7, k: h / 690 };
    } else {
      const F = L.floor = Math.round(h * 0.835), rim = L.rim = 1.13, R = Math.min(w * 0.385, h * 0.218); L.win = { x: w / 2, y: 46 + R * rim, R }; const y0 = L.win.y + R * rim + 12, r = Math.min((F - y0 - 28) / 2, w * 0.18), side = 2 * r + 22; L.plan = { x: 10 + side / 2, y: y0 + (F - 8 - y0) / 2, r, w: side, h: side };
      const x0 = 10 + side + 10, W = w - 10 - x0, cols = k > 4 ? 3 : 2, rows = Math.ceil(k / cols), rh = (F - 6 - y0) / rows, rr = Math.min(W / cols / 2 - 3, (rh - 13) / 2); L.discs = []; L.shelves = [];
      for (let y = 0, d = 0; y < rows; y++) { const n = Math.min(cols, k - d), sy = y0 + (y + 1) * rh - 7; L.shelves.push({ x: x0, y: sy, w: W }); for (let i = 0; i < n; i++, d++) L.discs.push({ x: x0 + W / 2 + (i - (n - 1) / 2) * Math.min(W / cols, rr * 2 + 36), y: sy - rr - 1, r: rr }); }
      L.light = { x: w * 0.46, y: F + (h - F) * 0.5, rx: R * 1.1, ry: (h - F) * 0.4, skew: R * 0.18 }; L.cat = { x: w - 62, y: F + (h - F) * 0.66, k: 0.56 };
    }
    L.reach = Math.min(L.discs[0].r + 8, (L.discs[1].x - L.discs[0].x) / 2);      // as far as a disc may paint without touching the next one
    return L;
  }

  // ------------------------------------------------------------------ what stands still
  function bed(p, L, night, dpr) {
    const [c, g] = sheet(L.w, L.h, dpr), { w, h, floor: F } = L, r = C.rng('wall'), { x, y, R } = L.win;
    // plaster, lighter around the window
    g.fillStyle = night ? '#2a3040' : '#d7c7ab'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const a = r.float(0.012, 0.05), q = r.float(8, 60); g.fillStyle = r.chance(0.5) ? `rgba(255,250,235,${night ? a * 0.5 : a})` : `rgba(60,40,20,${a})`; g.beginPath(); g.ellipse(r() * w, r() * F, q * 1.8, q * 0.7, r.float(-0.5, 0.5), 0, TAU); g.fill(); }
    let m = g.createRadialGradient(x, y, R, x, y, R * 3.4); m.addColorStop(0, night ? 'rgba(150,175,230,.20)' : 'rgba(255,248,225,.5)'); m.addColorStop(1, night ? 'rgba(8,10,20,.42)' : 'rgba(110,76,40,.30)'); g.fillStyle = m; g.fillRect(0, 0, w, F);
    // floor boards running towards us
    m = g.createLinearGradient(0, F, 0, h); m.addColorStop(0, night ? '#2b211c' : '#7d5938'); m.addColorStop(1, night ? '#3a2c24' : '#a07449'); g.fillStyle = m; g.fillRect(0, F, w, h - F); const vx = w * 0.5, vy = F - (h - F) * 2.2, n = Math.ceil(w / (L.phone ? 46 : 74));
    for (let i = -n; i <= n * 2; i++) { const b = (i / n) * w, ta = (F - vy) / (h - vy), xa = vx + (b - vx) * ta, b2 = ((i + 1) / n) * w, xb = vx + (b2 - vx) * ta; g.fillStyle = r.chance(0.5) ? `rgba(255,220,170,${r.float(0, 0.08)})` : `rgba(30,10,0,${r.float(0, 0.13)})`; g.beginPath(); g.moveTo(xa, F); g.lineTo(xb, F); g.lineTo(b2, h); g.lineTo(b, h); g.fill(); g.strokeStyle = 'rgba(20,8,2,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(xa, F); g.lineTo(b, h); g.stroke(); const t = r.float(0.15, 0.9), yy = F + t * (h - F), s0 = (yy - vy) / (h - vy); g.lineWidth = 1; g.beginPath(); g.moveTo(vx + (b - vx) * s0, yy); g.lineTo(vx + (b2 - vx) * s0, yy); g.stroke(); }
    // skirting
    const sk = L.phone ? 7 : 12; g.fillStyle = night ? '#3b4254' : '#b9a684'; g.fillRect(0, F - sk, w, sk); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, F - sk, w, 1.5); m = g.createLinearGradient(0, F, 0, F + 16); m.addColorStop(0, 'rgba(0,0,0,.45)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, F, w, 16);
    // the stones around the window, and the depth of the wall
    const nS = L.phone ? 20 : 24, r1 = R * L.rim, r0 = R * 1.055; g.save(); g.translate(x, y); g.fillStyle = 'rgba(30,18,8,.28)'; g.beginPath(); g.arc(2, 4, r1 + 3, 0, TAU); g.fill();
    for (let i = 0; i < nS; i++) { const a0 = i / nS * TAU + 0.05, a1 = a0 + TAU / nS, am = (a0 + a1) / 2, li = (night ? 30 : 66) + r.float(-4, 5) - Math.sin(am) * (night ? 5 : 7), ou = r1 - (i % 2 ? R * 0.03 : 0); g.fillStyle = `hsl(${night ? 222 : 36} ${night ? 14 : 20 + r.float(-4, 4)}% ${li}%)`; g.beginPath(); g.arc(0, 0, ou, a0, a1); g.arc(0, 0, r0, a1, a0, true); g.closePath(); g.fill(); g.strokeStyle = night ? 'rgba(8,10,18,.6)' : 'rgba(70,50,28,.5)'; g.lineWidth = Math.max(1, R * 0.009); g.stroke(); g.strokeStyle = `rgba(255,255,255,${night ? 0.08 : 0.28})`; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, ou - 2, a0 + 0.02, a1 - 0.02); g.stroke(); for (let j = 0; j < 4; j++) { const a = r.float(a0, a1), q = r.float(r0, ou); g.fillStyle = 'rgba(40,26,10,.13)'; g.beginPath(); g.arc(q * Math.cos(a), q * Math.sin(a), r.float(0.5, 1.8), 0, TAU); g.fill(); } }
    m = g.createLinearGradient(0, -R, 0, R); m.addColorStop(0, night ? '#0e1119' : '#4c4032'); m.addColorStop(1, night ? '#3a4152' : '#a8977b'); g.fillStyle = m; g.beginPath(); g.arc(0, 0, r0, 0, TAU); g.fill(); g.restore();
    shelf(g, L, night); plan(g, p, L, night); return c;
  }
  function shelf(g, L, night) {
    L.shelves.forEach((q, i) => { const t = L.phone ? 6 : 10; g.fillStyle = 'rgba(30,14,2,.24)'; g.fillRect(q.x + 4, q.y + t, q.w - 2, L.phone ? 5 : 9); if (!L.phone) for (const bx of [q.x + q.w * 0.12, q.x + q.w * 0.88]) { g.fillStyle = night ? '#2c1a10' : '#6b4526'; g.beginPath(); g.moveTo(bx - 5, q.y + t); g.lineTo(bx + 5, q.y + t); g.lineTo(bx + 5, q.y + t + 6); g.quadraticCurveTo(bx + 2, q.y + t + 10, bx - 5, q.y + t + 5); g.fill(); } g.save(); g.beginPath(); g.rect(q.x, q.y, q.w, t); G.wood(g, q.x, q.y, q.w, t, night ? [24, 38, 21] : [28, 44, 42], 'shelf' + i, 0.6); g.restore(); g.fillStyle = `rgba(255,235,200,${night ? 0.14 : 0.35})`; g.fillRect(q.x, q.y, q.w, 1.2); });
  }
  // the drawing: pencil and water colours on paper, or only the pencil if nobody knows
  function plan(g, p, L, night) {
    const q = L.plan, x0 = q.x - q.w / 2, y0 = q.y - q.h / 2, r = C.rng('paper' + p.word); g.save(); g.fillStyle = 'rgba(30,16,4,.26)'; g.fillRect(x0 + 3, y0 + 5, q.w, q.h); const paper = night ? [206, 199, 186] : [250, 245, 231]; g.fillStyle = css(paper); g.fillRect(x0, y0, q.w, q.h);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(120,90,40,${r.float(0.02, 0.07)})`; g.fillRect(x0 + r() * q.w, y0 + r() * q.h, r.float(1, 9), 0.8); } g.strokeStyle = 'rgba(80,70,80,.34)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(q.x, y0 + 3); g.lineTo(q.x, y0 + q.h - 3); g.moveTo(x0 + 3, q.y); g.lineTo(x0 + q.w - 3, q.y); g.stroke();
    rose(g, p, q.x, q.y, q.r, p.lost ? null : p.want, { paper });
    for (const [a, b] of [[x0 + 7, y0 + 7], [x0 + q.w - 7, y0 + 7]]) { g.fillStyle = 'rgba(40,20,0,.3)'; g.beginPath(); g.arc(a + 1, b + 2, 4, 0, TAU); g.fill(); g.fillStyle = night ? '#8a7434' : '#c9a23a'; g.beginPath(); g.arc(a, b, 3.8, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(a - 1, b - 1.2, 1.2, 0, TAU); g.fill(); }
    g.restore();
  }
  function rose(g, p, x, y, r, want, o = {}) {
    const T = tracery(p), pr = C.rng('wash' + p.word); g.save(); g.translate(x, y); g.scale(r, r); g.lineJoin = 'round';
    if (o.dark) { g.fillStyle = o.dark; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); }
    T.forEach((q, l) => q.each.forEach((path, i) => { const v = want ? want[l][i] : 0; if (want && (v || o.dark)) { const c1 = o.paper ? to(mix(v), o.paper, 0.1 + pr() * 0.07) : mix(v); g.fillStyle = css(c1); g.fill(path); if (o.paper) { g.save(); g.clip(path); g.strokeStyle = css(to(mix(v), [60, 20, 50], 0.2), 0.5); g.lineWidth = 0.022; g.stroke(path); g.restore(); } } if (o.paper) { g.strokeStyle = 'rgba(48,42,52,.85)'; g.lineWidth = Math.max(0.0075, 0.95 / r); g.stroke(path); } }));
    if (o.paper) { g.strokeStyle = 'rgba(48,42,52,.85)'; for (const q of [1, 0.965, 0.098]) { g.lineWidth = 0.9 / r; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.stroke(); } } else if (o.dark) { g.fillStyle = '#fff3c9'; g.beginPath(); g.arc(0, 0, 0.098, 0, TAU); g.fill(); }
    g.restore();
  }

  // ------------------------------------------------------------------ a disc on the shelf
  function disc(g, p, d, x, y, r, pic, angle, o = {}) {
    g.save(); g.translate(x, y); g.fillStyle = 'rgba(20,10,0,.28)'; g.beginPath(); g.arc(3, 3, r, 0, TAU); g.fill();
    if (o.active) { g.strokeStyle = o.night ? 'rgba(255,214,120,.95)' : 'rgba(255,250,225,.98)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r + 1, 0, TAU); g.stroke(); }
    const q = r * 0.955, m = g.createRadialGradient(-q * 0.3, -q * 0.4, q * 0.1, 0, 0, q); if (o.lit) { m.addColorStop(0, o.night ? '#f2f4ff' : '#ffffff'); m.addColorStop(1, o.night ? '#c9d2ea' : '#fdf6e0'); } else { m.addColorStop(0, o.night ? '#5d6577' : '#c6bca6'); m.addColorStop(1, o.night ? '#454c5d' : '#ada189'); } g.fillStyle = m; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill();
    g.save(); g.rotate(angle); if (!o.lit) g.globalAlpha = o.night ? 0.72 : 0.86; g.drawImage(pic, -q, -q, 2 * q, 2 * q); g.globalAlpha = 1; if (o.signs) tracery(p).forEach((t, l) => p.discs[d][l].forEach((v, i) => { if (v) { const [a, b] = t.at(i); sign(g, a * q, b * q, v, Math.max(3.2, t.size * q)); } }));
    g.restore();
    // brass rim with a little handle
    g.strokeStyle = o.night ? '#8d7136' : '#b98d3c'; g.lineWidth = Math.max(2, r * 0.05); g.beginPath(); g.arc(0, 0, q, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,240,190,.65)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, q + 0.6, Math.PI * 1.05, Math.PI * 1.6); g.stroke(); g.save(); g.rotate(angle); g.fillStyle = o.night ? '#a98940' : '#d9ad52'; g.strokeStyle = 'rgba(60,36,0,.6)'; g.lineWidth = 1; G.rounded(g, [[-r * 0.075, -r * 1.06], [r * 0.075, -r * 1.06], [r * 0.075, -r * 0.93], [-r * 0.075, -r * 0.93]], 1.5); g.fill(); g.stroke(); g.restore();
    const n = Math.max(6.5, r * 0.17); g.fillStyle = o.night ? '#a98940' : '#d9ad52'; g.beginPath(); g.arc(0, 0, n, 0, TAU); g.fill(); g.fillStyle = '#2c1d06'; g.font = `800 ${Math.round(n * 1.45)}px Recursive, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d + 1, 0, n * 0.1);
    g.strokeStyle = `rgba(255,255,255,${o.lit ? 0.5 : 0.22})`; g.lineWidth = r * 0.045; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, q * 0.86, Math.PI * 1.12, Math.PI * 1.42); g.stroke(); g.restore();
  }

  // ------------------------------------------------------------------ the cat from the room, here in the sun
  const P = s => new Path2D(s), FUR = { day: ['#8e8780', '#6c655e', '#b5aea6'], night: ['#5f5b57', '#45413d', '#7b746d'] };
  const CAT = { body: P('M-80 -6 C -100 -40, -60 -70, 0 -68 C 60 -68, 96 -40, 80 -6 Z'), bands: P('M-50 -54 q 10 22 0 44 M-20 -63 q 12 26 0 56 M12 -64 q 12 26 0 58 M42 -56 q 10 24 0 48'), tail: P('M80 -6 C 102 -10, 106 -30, 92 -40 C 110 -32, 118 -4, 86 6 C 40 16, -50 16, -78 0 Z'), ears: P('M-22 -18 l -4 -30 l 22 18 z M8 -28 l 12 -28 l 8 30 z'), inner: P('M-20 -22 l -2 -16 l 12 10 z M12 -30 l 7 -15 l 4 17 z'), shut: P('M-14 4 q 6 5 12 0 M6 4 q 6 5 12 0') };
  function cat(g, x, y, k, o = {}) {
    const [f, dk, lt] = FUR[o.night ? 'night' : 'day'], b = o.breath || 0; g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 4, 100, 13, 0, 0, TAU); g.fill();
    g.save(); g.scale(1, 1 + b * 0.022); g.fillStyle = f; g.fill(CAT.body); g.save(); g.clip(CAT.body); g.strokeStyle = dk; g.lineWidth = 7; g.lineCap = 'round'; g.stroke(CAT.bands); g.restore(); g.restore(); g.save(); g.translate(80, -6); g.rotate((o.tail || 0) * 0.13); g.translate(-80, 6); g.fillStyle = dk; g.fill(CAT.tail); g.restore();
    const up = o.awake || 0; g.save(); g.translate(-70 - up * 2, -28 - up * 17 - b * 0.8); g.rotate(up * -0.06); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); g.fill(CAT.ears); g.fillStyle = '#d98f8f'; g.fill(CAT.inner); g.fillStyle = lt; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(-4, -8, 12, 7, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    if (up > 0.4) { for (const ex of [-8, 12]) { g.fillStyle = '#d6e07a'; g.beginPath(); g.ellipse(ex, 3, 5.6, 6.4 * up, 0, 0, TAU); g.fill(); g.fillStyle = '#17140f'; g.beginPath(); g.ellipse(ex + 2, 3.4, 2, 5.2 * up, 0, 0, TAU); g.fill(); } } else { g.strokeStyle = dk; g.lineWidth = 3; g.lineCap = 'round'; g.stroke(CAT.shut); } g.fillStyle = '#d98f8f'; g.beginPath(); g.ellipse(2, 14, 4, 3, 0, 0, TAU); g.fill(); g.restore(); g.restore();
  }

  // its outline, for the light that falls on it
  function catShape(x, y, k, o = {}) { const up = o.awake || 0, q = new Path2D(), m = new DOMMatrix().translateSelf(x, y).scaleSelf(k, k), head = new Path2D(); head.arc(0, 0, 30, 0, TAU); head.addPath(CAT.ears); q.addPath(CAT.body, m); q.addPath(head, m.translate(-70 - up * 2, -28 - up * 17)); return q; }

  window.Panes = { mix, css, sheet, tracery, sign, glass, bars, streaks, layout, bed, disc, rose, cat, catShape };
})();
