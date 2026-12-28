/* Clockwork — the game: a plate with pegs, a spring that always turns, painted figures that should, and a tray of gears.
   Needs train.js, figures.js and kit.js. */
(function () {
  'use strict';
  const C = window.Corner, G = window.Games, T = window.Train, F = window.Figures, TAU = Math.PI * 2, words = G.words, cap = s => s[0].toUpperCase() + s.slice(1);
  const ADD = 1.7, DED = 2.1, SPOKES = { 12: 3, 16: 4, 20: 5, 24: 6 }, EDGE = 3.4, V = 6.4;          // teeth stand out and go in by this much; the plate's border; how fast teeth pass
  // light, middle, dark: copper, steel, brass, blued steel, green bronze, and gold for the spring and the figures
  const METAL = { 8: ['#ffc3a0', '#d07a4c', '#74371b'], 12: ['#f1f7fa', '#a9b8c1', '#4b5962'], 16: ['#fff0b4', '#dfb246', '#855f14'], 20: ['#b9d4f5', '#5c86bb', '#233d60'], 24: ['#c9e9da', '#6fa88f', '#2b5746'], gold: ['#fff1bd', '#e6bb50', '#8a6116'] };
  const el = (g, x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); };

  // ------------------------------------------------------------------ gears; k pixels to a unit
  function teeth(g, t, k) {
    const q = TAU / t, a = (t + ADD) * k, b = (t - DED) * k, to = (c, f, r) => [Math.cos(c + f * q) * r, Math.sin(c + f * q) * r];
    for (let i = 0; i < t; i++) { const c = i * q; g[i ? 'lineTo' : 'moveTo'](...to(c, -0.35, b)); g.lineTo(...to(c, -0.25, t * k)); g.lineTo(...to(c, -0.15, a)); g.lineTo(...to(c, 0.15, a)); g.lineTo(...to(c, 0.25, t * k)); g.lineTo(...to(c, 0.35, b)); } g.closePath();
  }
  const rim = t => t - DED - 2.2, hub = t => Math.max(3.2, t * 0.24);
  function windows(g, t, k) {
    const n = SPOKES[t]; if (!n) { for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; g.moveTo((Math.cos(a) * 3.7 + 0.95) * k, Math.sin(a) * 3.7 * k); g.arc(Math.cos(a) * 3.7 * k, Math.sin(a) * 3.7 * k, 0.95 * k, 0, TAU); } return; }
    const r2 = rim(t) * k, r1 = hub(t) * k, d2 = 1.05 * k / r2, d1 = 0.85 * k / r1; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; g.moveTo(Math.cos(a + d2) * r2, Math.sin(a + d2) * r2); g.arc(0, 0, r2, a + d2, b - d2); g.arc(0, 0, r1, b - d1, a + d1, true); g.closePath(); }
  }
  // kind: a plain one by its teeth, 'spring', or a figure's name; dir: which way the figures look
  function wheel(g, t, k, kind, dir) {
    const m = METAL[kind ? 'gold' : t], full = kind && kind !== 'spring'; g.lineJoin = 'round'; g.beginPath(); teeth(g, t, k); if (!kind) windows(g, t, k); const c = g.createRadialGradient(0, 0, 0, 0, 0, (t + ADD) * k); c.addColorStop(0, m[0]); c.addColorStop(0.45, m[1]); c.addColorStop(1, m[1]); g.fillStyle = c; g.fill('evenodd'); g.strokeStyle = m[2]; g.lineWidth = Math.max(0.8, 0.26 * k); g.stroke();
    g.lineWidth = Math.max(0.6, 0.2 * k); g.strokeStyle = m[2]; g.globalAlpha = 0.45; el(g, 0, 0, (t - DED - 0.75) * k); g.stroke(); g.globalAlpha = 0.6; g.strokeStyle = m[0]; el(g, 0, 0, (t - DED - 1.05) * k); g.stroke(); g.globalAlpha = 1;
    if (kind === 'spring') {                                               // the drum with its spring, and the key
      el(g, 0, 0, 7.7 * k); g.fillStyle = '#3a2c18'; g.fill(); g.strokeStyle = m[2]; g.lineWidth = 0.4 * k; g.stroke(); g.strokeStyle = '#c7d3da'; g.lineWidth = Math.max(0.7, 0.34 * k); g.beginPath(); for (let i = 0; i <= 150; i++) { const a = i / 150 * TAU * 4.6, r = (2 + 5.2 * Math.pow(i / 150, 0.8)) * k; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.stroke();
      const key = w => { for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * 3.7 * k, 0, 2.5 * k, 1.9 * k, 0, 0, TAU); g.lineWidth = w; g.stroke(); } g.beginPath(); g.moveTo(-1.4 * k, 0); g.lineTo(1.4 * k, 0); g.lineWidth = w * 1.5; g.stroke(); }; g.strokeStyle = '#5a3d0c'; key(1.75 * k); g.strokeStyle = m[1]; key(1.15 * k); g.strokeStyle = m[0]; key(0.35 * k); el(g, 0, 0, 1.5 * k); g.fillStyle = m[1]; g.fill(); g.strokeStyle = '#5a3d0c'; g.lineWidth = 0.25 * k; g.stroke();
    } else if (full) {
      g.save(); g.scale(k * dir, k); F.disc(g, kind); g.restore(); el(g, 0, 0, F.R * k); g.strokeStyle = m[2]; g.lineWidth = 0.9 * k; g.stroke(); g.strokeStyle = m[0]; g.lineWidth = 0.4 * k; g.stroke();
    } else { el(g, 0, 0, 2.3 * k); g.fillStyle = m[0]; g.fill(); g.strokeStyle = m[2]; g.lineWidth = Math.max(0.6, 0.22 * k); g.stroke(); }
  }
  // light that stays where it is while the gear turns under it
  function shine(g, t, k, kind) {
    if (!g.createConicGradient) return; const c = g.createConicGradient(-0.6, 0, 0), a = kind ? 0.5 : 0.62; [[0, 0], [0.08, 0], [0.19, 0], [0.31, 0], [0.5, 0], [0.62, 0], [0.7, 0], [0.8, 0], [1, 0]].forEach(([q], i) => c.addColorStop(q, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.05)', `rgba(255,255,255,${a * 0.5})`, 'rgba(255,255,255,0.02)', 'rgba(0,0,0,0.16)', 'rgba(255,255,255,0.05)', `rgba(255,255,255,${a})`, 'rgba(255,255,255,0.05)', 'rgba(0,0,0,0.12)'][i]));
    g.fillStyle = c; g.beginPath(); g.arc(0, 0, (t - DED) * k, 0, TAU); g.arc(0, 0, (kind && kind !== 'spring' ? F.R + 0.3 : rim(t)) * k, 0, TAU, true); g.fill(); if (!kind) { el(g, 0, 0, 2.2 * k); g.fill(); }
  }
  // the wanted way round, in the middle of a figure's wheel: 1 it goes that way, -1 the other, 0 it stands
  function badge(g, x, y, r, dir, state) {
    el(g, x, y + r * 0.08, r * 1.06); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill(); el(g, x, y, r); g.fillStyle = '#fdf6e0'; g.fill(); g.lineWidth = r * 0.17; g.strokeStyle = state > 0 ? '#2f8f4e' : state < 0 ? '#d23f22' : '#a48f62'; g.stroke();
    const q = r * 0.5, a = -Math.PI / 2 - dir * TAU * 0.33, b = -Math.PI / 2 + dir * TAU * 0.27, ink = state > 0 ? '#1f6b38' : state < 0 ? '#a82d14' : '#4a3a20'; g.strokeStyle = ink; g.lineWidth = r * 0.17; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, q, a, b, dir < 0); g.stroke(); g.lineCap = 'butt'; const X = x + Math.cos(b) * q, Y = y + Math.sin(b) * q, tx = -Math.sin(b) * dir, ty = Math.cos(b) * dir, s = r * 0.36; g.fillStyle = ink; g.beginPath(); g.moveTo(X + tx * s * 1.25, Y + ty * s * 1.25); g.lineTo(X - ty * s, Y + tx * s); g.lineTo(X + ty * s, Y - tx * s); g.closePath(); g.fill();
  }
  function arrow(g, x, y, r, dir) { const a = -Math.PI / 2 - dir * TAU * 0.2, b = -Math.PI / 2 + dir * TAU * 0.2, X = x + Math.cos(b) * r, Y = y + Math.sin(b) * r, tx = -Math.sin(b) * dir, ty = Math.cos(b) * dir, s = r * 0.42; for (const [c, w] of [['rgba(20,12,0,0.75)', 0.34], ['#fff', 0.17]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = r * w; g.beginPath(); g.arc(x, y, r, a, b, dir < 0); g.stroke(); g.beginPath(); g.moveTo(X + tx * s * 1.3, Y + ty * s * 1.3); g.lineTo(X - ty * s, Y + tx * s); g.lineTo(X + ty * s, Y - tx * s); g.closePath(); if (w > 0.2) g.stroke(); g.fill(); } }

  // ------------------------------------------------------------------ the bench: wood, tools, the plate with its pegs, the tray
  function screwdriver(g, x, y, s) {
    g.save(); g.translate(x, y); g.rotate(0.13); g.fillStyle = 'rgba(20,8,0,0.35)'; g.beginPath(); g.roundRect(-s * 0.1, -s * 1.42, s * 0.34, s * 2.95, s * 0.1); g.fill(); let c = g.createLinearGradient(-s * 0.06, 0, s * 0.06, 0); c.addColorStop(0, '#8b979e'); c.addColorStop(0.4, '#f3f7f9'); c.addColorStop(1, '#6d7981'); g.fillStyle = c; g.beginPath(); g.moveTo(-s * 0.055, s * 0.3); g.lineTo(-s * 0.055, -s * 1.35); g.lineTo(-s * 0.085, -s * 1.45); g.lineTo(-s * 0.06, -s * 1.58); g.lineTo(s * 0.06, -s * 1.58); g.lineTo(s * 0.085, -s * 1.45); g.lineTo(s * 0.055, -s * 1.35); g.lineTo(s * 0.055, s * 0.3); g.fill();
    c = g.createLinearGradient(-s * 0.2, 0, s * 0.2, 0); c.addColorStop(0, '#8f2c1a'); c.addColorStop(0.35, '#e0654a'); c.addColorStop(1, '#7a2417'); g.fillStyle = c; g.beginPath(); g.roundRect(-s * 0.18, s * 0.28, s * 0.36, s * 1.15, s * 0.12); g.fill(); g.strokeStyle = 'rgba(60,10,0,0.4)'; g.lineWidth = Math.max(1, s * 0.02); for (const d of [-0.09, 0, 0.09]) { g.beginPath(); g.moveTo(s * d, s * 0.42); g.lineTo(s * d, s * 1.3); g.stroke(); } g.fillStyle = '#d9b04c'; g.beginPath(); g.roundRect(-s * 0.13, s * 0.18, s * 0.26, s * 0.13, s * 0.03); g.fill(); g.restore();
  }
  function tweezers(g, x, y, s) { g.save(); g.translate(x, y); g.rotate(-0.16); for (const [dx, dy, c] of [[s * 0.05, s * 0.05, 'rgba(20,8,0,0.35)'], [0, 0, '']]) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(dx, dy - s * 1.4); g.quadraticCurveTo(dx + d * s * 0.17, dy - s * 1.3, dx + d * s * 0.19, dy - s * 0.6); g.quadraticCurveTo(dx + d * s * 0.25, dy + s * 0.35, dx + d * s * 0.045, dy + s * 1.4); g.lineTo(dx + d * s * 0.015, dy + s * 1.38); g.quadraticCurveTo(dx + d * s * 0.13, dy + s * 0.3, dx + d * s * 0.085, dy - s * 0.55); g.quadraticCurveTo(dx + d * s * 0.07, dy - s * 1.05, dx, dy - s * 1.12); g.closePath(); if (c) g.fillStyle = c; else { const q = g.createLinearGradient(-s * 0.24, 0, s * 0.24, 0); q.addColorStop(0, '#7d8990'); q.addColorStop(0.35, '#eef3f6'); q.addColorStop(0.6, '#9aa7af'); q.addColorStop(1, '#dbe4e8'); g.fillStyle = q; } g.fill(); if (!c) { g.strokeStyle = 'rgba(40,52,60,0.7)'; g.lineWidth = 1; g.stroke(); } } g.restore(); }
  function bench(g, o, p, X, Y) {
    const { w, h, k, night } = o, P = o.plate, r = C.rng('bench'); g.beginPath(); g.rect(0, 0, w, h); G.wood(g, 0, 0, w, h, night ? [22, 32, 16] : [27, 40, 48], 'bench', 1.6); g.strokeStyle = night ? 'rgba(0,0,0,0.5)' : 'rgba(70,36,8,0.4)'; g.lineWidth = 1.6; for (let y = r.float(90, 150); y < h; y += r.float(140, 200)) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    let c = g.createRadialGradient(P.x + P.w * 0.45, P.y + P.h * 0.35, 0, P.x + P.w * 0.5, P.y + P.h * 0.5, Math.hypot(w, h) * 0.62); c.addColorStop(0, night ? 'rgba(255,196,110,0.26)' : 'rgba(255,246,214,0.35)'); c.addColorStop(1, night ? 'rgba(0,0,8,0.6)' : 'rgba(60,28,0,0.3)'); g.fillStyle = c; g.fillRect(0, 0, w, h); for (const [x, y, s, f] of o.tools) f(g, x, y, s);
    // the plate: soft stripes across it, as in good watches, and a gold edge with four screws
    g.save(); g.shadowColor = 'rgba(20,8,0,0.6)'; g.shadowBlur = 26; g.shadowOffsetY = 9 * o.dpr; g.beginPath(); g.roundRect(P.x, P.y, P.w, P.h, 7 * k); g.fillStyle = '#8a6116'; g.fill(); g.restore();
    g.save(); g.beginPath(); g.roundRect(P.x, P.y, P.w, P.h, 7 * k); g.clip(); c = g.createLinearGradient(P.x, P.y, P.x + P.w * 0.6, P.y + P.h); if (night) { c.addColorStop(0, '#34485a'); c.addColorStop(1, '#1a2733'); } else { c.addColorStop(0, '#fdf6e2'); c.addColorStop(1, '#dfd0ab'); } g.fillStyle = c; g.fillRect(P.x, P.y, P.w, P.h);
    g.translate(P.x + P.w / 2, P.y + P.h / 2); g.rotate(-0.62); const L = Math.hypot(P.w, P.h) / 2, b = 9.5 * k; for (let x = -L - b; x < L + b; x += b) { c = g.createLinearGradient(x, 0, x + b, 0); c.addColorStop(0, night ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.34)'); c.addColorStop(1, night ? 'rgba(0,0,0,0.08)' : 'rgba(150,115,60,0.09)'); g.fillStyle = c; g.fillRect(x, -L, b + 0.6, 2 * L); } g.restore();
    for (const [d, lw, q] of [[0.55, 1.1, '#8a6116'], [0.5, 0.7, '#e6bb50'], [0.35, 0.22, '#fff1bd'], [1.9, 0.18, night ? 'rgba(230,187,80,0.55)' : 'rgba(138,97,22,0.55)']]) { g.strokeStyle = q; g.lineWidth = Math.max(0.7, lw * k); g.beginPath(); g.roundRect(P.x + d * k, P.y + d * k, P.w - 2 * d * k, P.h - 2 * d * k, (7 - d) * k); g.stroke(); }
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, e], i) => { const x = a > 0 ? P.x + 4.6 * k : P.x + P.w - 4.6 * k, y = e > 0 ? P.y + 4.6 * k : P.y + P.h - 4.6 * k; el(g, x, y + 0.25 * k, 1.75 * k); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fill(); el(g, x, y, 1.6 * k); g.fillStyle = '#5c86bb'; g.fill(); g.strokeStyle = '#233d60'; g.lineWidth = Math.max(0.7, 0.2 * k); g.stroke(); const q = 0.5 + i * 1.3; g.lineWidth = Math.max(1, 0.42 * k); g.beginPath(); g.moveTo(x - Math.cos(q) * 1.2 * k, y - Math.sin(q) * 1.2 * k); g.lineTo(x + Math.cos(q) * 1.2 * k, y + Math.sin(q) * 1.2 * k); g.stroke(); });
    // where the spring and the figures sit, and the pegs
    X.forEach((x, i) => { const y = Y[i]; if (p.fixed[i]) { el(g, x, y, (p.fixed[i] + 2.6) * k); g.fillStyle = night ? 'rgba(0,0,0,0.2)' : 'rgba(110,78,24,0.13)'; g.fill(); g.strokeStyle = night ? 'rgba(230,187,80,0.35)' : 'rgba(138,97,22,0.35)'; g.lineWidth = Math.max(0.6, 0.2 * k); g.stroke(); return; } peg(g, x, y, k, night); });
    // the tray
    const Q = o.tray; g.save(); g.shadowColor = 'rgba(20,8,0,0.55)'; g.shadowBlur = 18; g.shadowOffsetY = 6 * o.dpr; g.beginPath(); g.roundRect(Q.x, Q.y, Q.w, Q.h, 12); g.fillStyle = '#5a3517'; g.fill(); g.restore(); g.beginPath(); g.roundRect(Q.x, Q.y, Q.w, Q.h, 12); G.wood(g, Q.x, Q.y, Q.w, Q.h, night ? [24, 38, 27] : [30, 48, 58], 'tray', 1.1); g.strokeStyle = night ? 'rgba(0,0,0,0.6)' : 'rgba(90,50,14,0.7)'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(Q.x, Q.y, Q.w, Q.h, 12); g.stroke();
    for (const e of o.cells) { g.save(); g.beginPath(); g.roundRect(e.x, e.y, e.w, e.h, 8); c = g.createLinearGradient(0, e.y, 0, e.y + e.h); c.addColorStop(0, night ? '#142420' : '#1f4a3c'); c.addColorStop(1, night ? '#1d3a30' : '#2f6a55'); g.fillStyle = c; g.fill(); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 7; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 9; g.beginPath(); g.roundRect(e.x - 3, e.y - 3, e.w + 6, e.h + 9, 10); g.stroke(); g.restore(); el(g, e.cx, e.cy, (e.t + 1) * o.ks); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fill(); }
  }
  function peg(g, x, y, k, night) { el(g, x, y, 2.5 * k); g.fillStyle = night ? 'rgba(0,0,0,0.34)' : 'rgba(96,64,16,0.24)'; g.fill(); el(g, x + 0.3 * k, y + 0.5 * k, 1.45 * k); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fill(); pin(g, x, y, k); }
  function pin(g, x, y, k) { el(g, x, y, 1.3 * k); g.fillStyle = '#e6bb50'; g.fill(); g.strokeStyle = '#6b4a0e'; g.lineWidth = Math.max(0.6, 0.2 * k); g.stroke(); el(g, x - 0.35 * k, y - 0.4 * k, 0.45 * k); g.fillStyle = '#fff6d2'; g.fill(); }

  // ------------------------------------------------------------------ one plate
  function open(host) {
    const S = host.sound; let p = null, on = [], figs = [], st = [], hints = 0, over = false, won = 0, begun = false, past = [], t = 0, timer = 0, dirty = true, o = null, bed = null, art = {}, X = [], Y = [];
    // what turns: the gears as they'd be with the one in hand, their angles, and the teeth that have gone by at the spring
    let now = [], r = null, ang = [], off = [], base = [], sg = [], live = [], psi = 0, speed = 0, shake = 0, stuck = false, song = [];
    let held = null, goal = -1, sel = null, hot = null, spot = -1, keys = false, press = null, hint = null, fly = [];
    const N = () => p.x.length, wonders = () => p.want.map((v, i) => v ? i : -1).filter(i => i > 0), left = q => T.left(p, q || on), rest = () => Object.values(left()).reduce((a, b) => a + b, 0), kinds = () => T.KINDS.filter(q => p.tray[q]);
    const without = from => { const q = on.slice(); if (from >= 0) q[from] = 0; return q; };
    // could a gear go there? bad: whose teeth it would clash with
    function trial(i, q, from = -1) { if (i < 0 || p.fixed[i]) return { ok: false, bad: [] }; const a = without(from), bad = []; a[i] = 0; a.forEach((b, j) => { if (b && T.meet(p.d[i][j], q, b) === T.CLASH) bad.push(j); }); return { ok: !bad.length && T.inside(p, i, q), bad }; }
    // 2: it would catch on something that turns, 1: on something that stands still, 0: it goes on, -1: it doesn't
    function chance(i, q, from = -1) { if (!trial(i, q, from).ok || i !== from && on[i]) return -1; const a = without(from), run = T.run(p, a); let v = 0; a.forEach((b, j) => { if (b && j !== i && T.meet(p.d[i][j], q, b) === T.MESH) v = Math.max(v, run.turn[j] ? 2 : 1); }); return v; }

    // ---------------------------------------------------------------- where everything is
    function sprite(half, draw) { const c = document.createElement('canvas'), s = Math.max(2, Math.ceil(half * 2 * host.dpr)); c.width = c.height = s; const g = c.getContext('2d'); g.scale(host.dpr, host.dpr); g.translate(s / 2 / host.dpr, s / 2 / host.dpr); draw(g); return { c, r: s / 2 / host.dpr }; }
    function make(q, kind, dir) {
      const k = o.k, half = (q + ADD + 1.4) * k; return { face: sprite(half, g => wheel(g, q, k, kind, dir)), shine: sprite(half, g => shine(g, q, k, kind)), shade: sprite(half + 2 * k, g => { const far = 4000; g.shadowColor = 'rgba(10,4,0,0.62)'; g.shadowBlur = 1.5 * k * host.dpr; g.shadowOffsetX = far * host.dpr; g.translate(-far, 0); g.beginPath(); teeth(g, q, k); if (!kind) windows(g, q, k); g.fillStyle = '#000'; g.fill('evenodd'); }) };
    }
    function lay() {
      const w = host.w, h = host.h; if (!p) return; const small = w < 560, top = small ? 42 : 50, side = w > h * 1.12, pad = small ? 8 : 14, n = kinds().length, A = p.W + 2 * EDGE, B = p.H + 2 * EDGE;
      const tray = side ? { w: C.clamp(w * 0.16, 120, 200) } : { h: C.clamp(h * 0.17, 78, 136) }, aw = side ? w - tray.w - 3 * pad : w - 2 * pad, ah = side ? h - top - pad : h - top - tray.h - 2 * pad, k1 = Math.min(aw / A, ah / B), k2 = Math.min(aw / B, ah / A), turned = k2 > k1 * 1.03, k = turned ? k2 : k1, pw = (turned ? B : A) * k, ph = (turned ? A : B) * k;
      o = { w, h, k, turned, small, side, dpr: host.dpr, night: C.theme() === 'dark', plate: { x: pad + (aw - pw) / 2, y: top + (ah - ph) / 2, w: pw, h: ph }, tools: [] };
      const P = o.plate, at = (x, y) => turned ? [P.x + (EDGE + p.H - y) * k, P.y + (EDGE + x) * k] : [P.x + (EDGE + x) * k, P.y + (EDGE + y) * k]; X = []; Y = []; p.x.forEach((x, i) => { const q = at(x, p.y[i]); X.push(q[0]); Y.push(q[1]); });
      if (side) { const th = Math.min(ah, n * 172 + 16); Object.assign(tray, { x: w - pad - tray.w, y: top + (ah - th) / 2, h: th }); } else { const tw = Math.min(aw, n * 190 + 16); Object.assign(tray, { x: (w - tw) / 2, y: h - pad - tray.h, w: tw }); } o.tray = tray;
      const e = 8, cw = side ? tray.w - 2 * e : (tray.w - e) / n - e, ch = side ? (tray.h - e) / n - e : tray.h - 2 * e, word = small ? 15 : 20; o.ks = Math.min((cw - 10) / 2, (ch - word - 8) / 2) / (24 + ADD); o.ks = Math.min(o.ks * 24 / Math.max(...kinds()), k); o.word = word;
      o.cells = kinds().map((q, i) => { const x = side ? tray.x + e : tray.x + e + i * (cw + e), y = side ? tray.y + e + i * (ch + e) : tray.y + e; return { t: q, x, y, w: cw, h: ch, cx: x + cw / 2, cy: y + (ch - word) / 2 + 1 }; });
      const gap = P.x - pad; if (gap > 74) { const s = Math.min(gap * 0.9, h * 0.17); o.tools.push([pad + gap * 0.42, top + ah * 0.55, s, screwdriver], [P.x + P.w + gap * 0.52, top + ah * 0.42, s, tweezers]); }
      art = { spring: make(T.SPRING, 'spring', 1) }; for (const q of kinds()) art[q] = make(q, '', 1); wonders().forEach((i, j) => { art['w' + i] = make(T.WONDER, figs[j], p.want[i]); });
      bed = document.createElement('canvas'); bed.width = Math.max(1, Math.round(w * host.dpr)); bed.height = Math.max(1, Math.round(h * host.dpr)); const g = bed.getContext('2d'); g.scale(host.dpr, host.dpr); bench(g, o, p, X, Y); ang = []; wire(); dirty = true;
    }

    // ---------------------------------------------------------------- the works: who turns whom, and how the teeth have to stand
    function wire() {
      const q = held ? without(held.from) : on.slice(); if (held && goal >= 0 && held.ok) q[goal] = held.t; const n = q.length, seen = new Array(n).fill(false), fresh = q.map((v, i) => v !== now[i]); r = T.run(p, q);
      // two gears i and j mesh where j lies in direction f from i: teeth there against gaps, so their phases add up to this
      const spread = (i0, drive) => { const l = [i0]; seen[i0] = true; live[i0] = drive; sg[i0] = 1; base[i0] = drive ? 0 : q[i0] * (ang[i0] || 0); while (l.length) { const i = l.shift(); for (let j = 0; j < n; j++) if (q[j] && !seen[j] && T.meet(p.d[i][j], q[i], q[j]) === T.MESH) { seen[j] = true; live[j] = drive; sg[j] = -sg[i]; base[j] = (q[i] + q[j]) * Math.atan2(Y[j] - Y[i], X[j] - X[i]) - Math.PI - base[i]; l.push(j); } } };
      spread(0, true); for (let i = 1; i < n; i++) if (q[i] && !seen[i]) spread(i, false);
      // the nearest tooth will do; what is left of the way there goes smoothly
      for (let i = 0; i < n; i++) { if (!q[i]) { ang[i] = null; off[i] = 0; continue; } const a = ((live[i] ? sg[i] * psi : 0) + base[i]) / q[i], pitch = TAU / q[i]; if (ang[i] == null || fresh[i]) { off[i] = 0; ang[i] = a; } else { const m = Math.round((ang[i] - a) / pitch); base[i] += m * TAU; off[i] = ang[i] - a - m * pitch; } }
      now = q; dirty = true;
    }
    const state = i => r.jam ? 0 : r.turn[i] * p.want[i];

    // ---------------------------------------------------------------- what happens
    function note() { past.push(on.slice()); if (past.length > 200) past.shift(); if (!begun) { begun = true; host.begun(); } }
    function away(i, x = X[i], y = Y[i], s = 1) { const e = o.cells.find(c => c.t === (held ? held.t : on[i])); if (e && !host.reduced) fly.push({ t: e.t, x, y, s, e, q: 0 }); }
    function put(i, q, from = -1) { if (over || i === from || !trial(i, q, from).ok || from < 0 && (on[i] === q || !(left()[q] > 0))) return false; note(); if (from >= 0) on[from] = 0; if (on[i]) { const h = held; held = null; away(i); held = h; } on[i] = q; S.clink(0.8); after(); return true; }
    function take(i, x, y, s) { if (over || i < 1 || !on[i] || p.fixed[i]) return false; note(); away(i, x, y, s); on[i] = 0; S.clink(0.35); after(); return true; }
    function undo() { const q = past.pop(); if (!q || over) return; on = q; S.clink(0.4); after(); }
    function clear() { const l = on.map((v, i) => v && !p.fixed[i] ? i : -1).filter(i => i > 0); if (over || !l.length) return; note(); for (const i of l) away(i); on = p.fixed.slice(); S.clink(0.5); after(); }
    function after(first) {
      hint = null; sel = null; held = null; goal = -1; if (T.done(p, on)) over = true; wire(); const was = st, w = wonders(); st = w.map(state); const jam = !!r.jam; say(); tell(); dirty = true;
      if (first) { stuck = jam; return; } if (jam && !stuck) { shake = 1; S.thud(0.9); S.bad(); } else if (!over && st.some((v, i) => v < 0 && was[i] >= 0)) S.bad(); else if (!over && st.some((v, i) => v > 0 && !(was[i] > 0))) { S.ring(4, 0.4); S.ring(7, 0.3); } stuck = jam; if (!over) { host.keep(); return; }
      won = 0.001; song = w.map(() => null); spot = -1; keys = false; S.chime(); const mine = p, time = host.book.game.time; host.keep(); clearTimeout(timer); const l = figs.map(f => F.of(f).go), all = l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0];
      timer = setTimeout(() => { if (p === mine) host.over({ title: 'It runs', text: `${cap(all)}. ${hints ? `That took ${words(hints)} hint${hints > 1 ? 's' : ''}` : `That took you ${G.clock(time)}`}.`, solved: true, clean: !hints, again: 'Another plate' }); }, host.reduced ? 0 : 1500);
    }
    function say() {
      const l = rest(), w = wonders(), f = i => F.of(figs[w.indexOf(i)]), idle = on.filter((v, i) => v && !p.fixed[i] && !r.turn[i]).length, bad = w.filter(i => state(i) < 0), still = w.filter(i => !state(i)), good = w.filter(i => state(i) > 0), more = `${cap(words(l))} gear${l > 1 ? 's' : ''} left`;
      host.count(over ? 'it runs' : r.jam ? 'stuck' : l ? `${l} gear${l > 1 ? 's' : ''} left` : 'no gears left'); if (hint) return; let s = '';
      if (over) s = ''; else if (r.jam) s = 'Stuck! The two marked gears push against each other.'; else if (bad.length) s = `${f(bad[0]).back}. <span class="muted">One gear more or less on the way there would turn ${f(bad[0]).many ? 'them' : 'it'} round.</span>`;
      else if (!l) s = still.length ? `That’s all the gears, but ${f(still[0]).name} ${f(still[0]).many ? 'don’t' : 'doesn’t'} move yet.` : `That’s all the gears, but ${idle === 1 ? 'one of them doesn’t' : words(idle) + ' of them don’t'} turn.`;
      else if (good.length) s = still.length ? `${cap(good.map(i => f(i).go).join(' and '))}. Now for ${f(still[0]).name}.` : `${cap(good.length > 1 ? 'everybody goes the right way' : f(good[0]).go)}. ${more}, and ${l > 1 ? 'they have' : 'it has'} to turn too.`;
      else if (l === Object.values(p.tray).reduce((a, b) => a + b, 0)) s = 'Drag a gear from the tray to a peg. The pegs where it would catch shine.'; host.say(s);
    }
    function help() {
      if (over) return; if (hint && hint.add && hint.stage === 1) { hint.stage = 2; host.say(`It goes on the marked peg.`); dirty = true; return; }
      const q = T.hint(p, on); if (!q) return; if (!begun) { begun = true; host.begun(); } hints++; sel = null; hint = { ...q, stage: q.add ? 1 : 2 }; S.tick(); dirty = true;
      host.say(q.away ? (q.away.length > 1 ? `It can’t be finished with the ${words(q.away.length)} marked gears where they are.` : 'It can’t be finished with the marked gear where it is.') : `Next comes a gear with ${q.add[1]} teeth. <span class="muted">Press Hint again to see where.</span>`);
    }
    function tell() { host.actions([{ id: 'hint', label: 'Hint', off: over, title: 'What could come next (H)', press: help }, { id: 'undo', label: 'Undo', off: over || !past.length, title: 'Take back the last move (U)', press: undo }, { id: 'clear', label: 'Clear', off: over || !on.some((v, i) => v && !p.fixed[i]), title: 'Put all the gears back into the tray', press: clear }]); }

    // ---------------------------------------------------------------- the picture
    function frame(g, dt) {
      if (!p || !o) return; t += dt; dt = Math.min(dt, 0.1); if (won) won += dt; const k = o.k, n = N(), full = r.jam || host.reduced ? 0 : over ? 1.8 : 1;
      speed += (full - speed) * Math.min(1, dt * (r.jam ? 16 : 5)); if (speed < 0.003) speed = 0; psi += dt * V * speed; shake = Math.max(0, shake - dt * 1.7);
      if (!speed && !dirty && !held && !shake && !fly.length && !sel && !hint) return; dirty = false; const A = C.clamp(dt * 13, 0, 1);
      for (let i = 0; i < n; i++) if (now[i]) { off[i] *= 1 - A; ang[i] = ((live[i] ? sg[i] * psi : 0) + base[i]) / now[i] + off[i]; }
      g.clearRect(0, 0, o.w, o.h); g.drawImage(bed, 0, 0, o.w, o.h);
      const im = i => i ? p.fixed[i] ? art['w' + i] : art[now[i]] : art.spring, turn = (s, x, y, a, z = 1) => { g.save(); g.translate(x, y); if (a) g.rotate(a); g.drawImage(s.c, -s.r * z, -s.r * z, s.r * 2 * z, s.r * 2 * z); g.restore(); }, wobble = i => shake && live[i] ? Math.sin(t * 70) * 0.3 * shake / now[i] : 0, ring = (x, y, q, c, w, dash) => { g.save(); if (dash) g.setLineDash(dash); g.strokeStyle = c; g.lineWidth = w; g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 4; el(g, x, y, q); g.stroke(); g.restore(); };
      // pegs that shine: where the gear in hand would catch
      const hand = held || sel || hint && hint.add && hint.stage === 1 && { t: hint.add[1], from: -1, faint: true }; if (hand && !hand.faint) { if (!hand.where) hand.where = X.map((_, i) => chance(i, hand.t, hand.from)); hand.where.forEach((v, i) => { if (v < 1 || held && i === goal) return; const q = v > 1 ? 1 : 0.5, b = 0.75 + 0.25 * Math.sin(t * 5 + i), c = g.createRadialGradient(X[i], Y[i], 0, X[i], Y[i], 6.4 * k); c.addColorStop(0, `rgba(255,206,70,${0.85 * q * b})`); c.addColorStop(1, 'rgba(255,190,40,0)'); g.fillStyle = c; el(g, X[i], Y[i], 6.4 * k); g.fill(); g.strokeStyle = o.night ? `rgba(255,232,150,${q})` : `rgba(196,112,0,${q})`; g.lineWidth = Math.max(1.2, 0.5 * k); el(g, X[i], Y[i], 3.1 * k); g.stroke(); pin(g, X[i], Y[i], k); }); }
      // shadows first, then the gears, the light on them and the pins they turn on
      for (let i = 0; i < n; i++) if (now[i]) turn(im(i).shade, X[i] + 0.7 * k, Y[i] + 1.5 * k, ang[i] + wobble(i)); for (let i = 0; i < n; i++) if (now[i]) { const s = im(i), a = held && i === goal ? 0.92 : 1; g.globalAlpha = a; turn(s.face, X[i], Y[i], ang[i] + wobble(i)); turn(s.shine, X[i], Y[i], 0); g.globalAlpha = 1; if (i && !p.fixed[i]) { pin(g, X[i], Y[i], k); if (host.reduced && r.turn[i] && !r.jam) arrow(g, X[i], Y[i], Math.max(4.4, now[i] * 0.42) * k, r.turn[i]); } }
      wonders().forEach((i, j) => { const y = over && !host.reduced ? Math.abs(Math.sin(won * 5 + j)) * 0.5 * k * Math.max(0, 1 - won / 4) : 0; badge(g, X[i], Y[i] - y, 4.5 * k, p.want[i], state(i)); }); if (host.reduced && !r.jam) arrow(g, X[0], Y[0], 9.3 * k, 1);
      // what is wrong, and what a hint means
      if (r.jam) { const [a, b] = r.jam, f = now[a] / (now[a] + now[b]), x = X[a] + (X[b] - X[a]) * f, y = Y[a] + (Y[b] - Y[a]) * f; for (const i of [a, b]) ring(X[i], Y[i], (now[i] + 0.4) * k, '#ff5a38', Math.max(2, 0.8 * k)); const c = g.createRadialGradient(x, y, 0, x, y, 5.5 * k); c.addColorStop(0, 'rgba(255,240,150,0.95)'); c.addColorStop(0.3, 'rgba(255,90,50,0.7)'); c.addColorStop(1, 'rgba(255,60,30,0)'); g.fillStyle = c; el(g, x, y, 5.5 * k); g.fill(); }
      if (hint && hint.away) for (const i of hint.away) if (now[i]) ring(X[i], Y[i], (now[i] + 0.6) * k, '#ff7a50', Math.max(2.5, k), [2.4 * k, 1.6 * k]); if (hint && hint.add && hint.stage === 2) { const [i, q] = hint.add, b = 0.35 + 0.2 * Math.sin(t * 4); g.globalAlpha = b; turn(art[q].face, X[i], Y[i], 0); g.globalAlpha = 1; ring(X[i], Y[i], (q + 0.4) * k, '#ffe27a', Math.max(2, 0.7 * k)); }
      if (held && goal >= 0 && !held.ok) for (const i of held.bad) ring(X[i], Y[i], (now[i] + 0.4) * k, '#ff5a38', Math.max(2, 0.8 * k)); if (sel && sel.from >= 0) ring(X[sel.from], Y[sel.from], (sel.t + 0.6) * k, '#ffe27a', Math.max(2, 0.8 * k)); if (keys && spot >= 0) ring(X[spot], Y[spot], (now[spot] ? now[spot] + 0.6 : 5) * k, o.night ? '#fff' : '#1f5a49', 2.5, [6, 5]);
      // the tray: what is left of every size
      const l = T.left(p, held ? without(held.from) : on); for (const e of o.cells) { const m = l[e.t] - (held ? 1 : 0) * (held && held.t === e.t ? 1 : 0), z = o.ks / k, lit = sel && sel.from < 0 && sel.t === e.t, h = !held && hot && hot.t === e.t && m > 0; if (lit) { g.beginPath(); g.roundRect(e.x + 1.5, e.y + 1.5, e.w - 3, e.h - 3, 7); g.strokeStyle = '#ffe27a'; g.lineWidth = 3; g.stroke(); } if (hint && hint.add && hint.add[1] === e.t) { g.beginPath(); g.roundRect(e.x + 1.5, e.y + 1.5, e.w - 3, e.h - 3, 7); g.strokeStyle = `rgba(255,226,122,${0.7 + 0.3 * Math.sin(t * 4)})`; g.lineWidth = 3; g.stroke(); }
        for (let i = Math.min(m, 4) - 1; i >= 0; i--) { const d = (i - (Math.min(m, 4) - 1) / 2) * Math.min(5, 9 * o.ks), up = h || lit ? 2 : 0; turn(art[e.t].shade, e.cx + d + 1, e.cy - d * 0.6 + 2, i * 0.3, z); turn(art[e.t].face, e.cx + d, e.cy - d * 0.6 - up, i * 0.3, z); turn(art[e.t].shine, e.cx + d, e.cy - d * 0.6 - up, 0, z); }
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `650 ${o.small ? 11.5 : 14}px Recursive, system-ui, sans-serif`; g.fillStyle = m > 0 ? '#e8f0e2' : 'rgba(232,240,226,0.45)'; g.fillText(o.cells.length > 4 && e.w < 76 ? `${e.t}` : `${e.t} teeth`, e.cx, e.y + e.h - o.word * 0.62); if (m > 1) { const s = o.small ? 9 : 12, x = e.x + e.w - s - 4, y = e.y + s + 4; el(g, x, y, s); g.fillStyle = '#fdf6e0'; g.fill(); g.fillStyle = '#2a1c0c'; g.font = `800 ${s * 1.3}px Recursive, system-ui, sans-serif`; g.fillText(m, x, y + s * 0.08); } }
      // gears on their way back to the tray, and the one in hand
      fly = fly.filter(f => (f.q += dt * 3.4) < 1); for (const f of fly) { const q = 1 - Math.pow(1 - f.q, 3), z = f.s + (o.ks / k - f.s) * q, x = f.x + (f.e.cx - f.x) * q, y = f.y + (f.e.cy - f.y) * q - Math.sin(q * Math.PI) * 30; turn(art[f.t].shade, x + 3, y + 8, q * 3, z); turn(art[f.t].face, x, y, q * 3, z); turn(art[f.t].shine, x, y, 0, z); }
      if (held) { const q = Math.min(1, dt * 22), on2 = goal >= 0 && held.ok; held.z += (1 - held.z) * Math.min(1, dt * 14); held.X += (held.x - held.X) * q; held.Y += (held.y - held.Y) * q; if (!on2) { const s = art[held.t]; turn(s.shade, held.X + 2.4 * k, held.Y + 4.6 * k, held.a, held.z * 1.04); turn(s.face, held.X, held.Y, held.a, held.z); turn(s.shine, held.X, held.Y, 0, held.z); pin(g, held.X, held.Y, k * 0.8 * held.z); if (goal >= 0) ring(held.X, held.Y, (held.t + 0.4) * k, '#ff5a38', Math.max(2, 0.8 * k)); } }
      // when it runs, the figures' wheels pick out a tune
      if (over && won < 16 && !host.reduced) wonders().forEach((i, j) => { const c = Math.floor(Math.abs(ang[i]) / (TAU / 16)); if (song[j] != null && c !== song[j]) S.ring([0, 4, 7, 9, 12, 9, 7, 4][(c + j * 3) % 8] + [0, -12, 12][j], 0.2 * Math.min(1, (16 - won) / 5)); song[j] = c; });
    }

    // ---------------------------------------------------------------- hands
    const onGear = (x, y) => { for (let i = 1; i < N(); i++) if (on[i] && !p.fixed[i] && Math.hypot(x - X[i], y - Y[i]) < Math.max(13, (on[i] + 1) * o.k)) return i; return -1; }, inTray = (x, y) => { const e = o.cells.find(c => x >= c.x - 3 && x <= c.x + c.w + 3 && y >= c.y - 3 && y <= c.y + c.h + 3); return e && left()[e.t] > 0 ? e : null; }, onPeg = (x, y, reach) => { let b = -1, bd = reach; for (let i = 1; i < N(); i++) { const d = Math.hypot(x - X[i], y - Y[i]); if (d < bd && !p.fixed[i]) { bd = d; b = i; } } return b; };
    const find = (x, y) => { const i = onGear(x, y); if (i > 0) return { i, t: on[i] }; const e = inTray(x, y); return e ? { i: -1, t: e.t, e } : null; }, reach = () => Math.max(17, 9.2 * o.k);
    const tooNear = bad => { S.bad(); host.say(!bad.length ? 'Too big for that peg: it would run into the edge of the plate.' : `Too near: its teeth would run into ${bad.some(i => p.fixed[i]) ? 'a wheel that can’t move' : 'the gear next to it'}.`); };
    const fresh = () => { figs = C.rng('figures:' + p.seed + p.size).shuffle(F.IDS.slice()).slice(0, wonders().length); over = false; won = 0; hint = sel = held = hot = press = null; goal = spot = -1; keys = false; past = []; fly = []; now = []; ang = []; st = []; stuck = false; speed = 0; clearTimeout(timer); lay(); after(true); };
    return {
      start(level, seed) { p = T.make(seed, level); on = p.fixed.slice(); hints = 0; begun = false; fresh(); },
      save: () => ({ seed: p.seed, size: p.size, on: on.slice(), hints }),
      load(q) { p = T.make(q.seed, q.size); if (!Array.isArray(q.on) || q.on.length !== p.fixed.length || q.on.some((v, i) => p.fixed[i] ? v !== p.fixed[i] : v && !T.KINDS.includes(v)) || Object.values(T.left(p, q.on)).some(v => !(v >= 0))) return false; on = q.on.slice(); hints = q.hints || 0; begun = true; fresh(); },
      resize: lay, theme: lay, frame,
      hover(q) { hot = q && !over ? find(q.x, q.y) : null; dirty = true; host.canvas.style.cursor = hot ? 'grab' : sel && q && onPeg(q.x, q.y, reach()) > 0 ? 'pointer' : 'default'; },
      down(q) { keys = false; dirty = true; if (over) return; press = { x: q.x, y: q.y, what: find(q.x, q.y), right: q.right, moved: false }; },
      move(q) {
        if (!press || press.right || !press.what || over) return; const w = press.what; if (!press.moved && Math.hypot(q.x - press.x, q.y - press.y) > 6) { press.moved = true; sel = hint = null; held = { t: w.t, from: w.i, x: q.x, y: q.y, X: w.i > 0 ? X[w.i] : w.e.cx, Y: w.i > 0 ? Y[w.i] : w.e.cy, z: w.i > 0 ? 1 : o.ks / o.k, a: w.i > 0 ? ang[w.i] : 0, ok: false, bad: [] }; S.clink(0.3); goal = -1; wire(); say(); }
        if (!press.moved) return; held.x = q.x; held.y = q.y - (q.touch ? Math.min(64, 30 + held.t * o.k * 0.5) : 0); const i = onPeg(held.x, held.y, reach()); if (i !== goal) { goal = i; Object.assign(held, i > 0 ? trial(i, held.t, held.from) : { ok: false, bad: [] }); if (held.ok) S.tick(); wire(); } host.canvas.style.cursor = 'grabbing'; dirty = true;
      },
      up(q) {
        const e = press; press = null; dirty = true; if (!e || over) return;
        if (e.moved) { const m = held, i = goal; host.canvas.style.cursor = 'default'; held = null; goal = -1; if (q.cancel) { wire(); return; } if (i > 0 && i === m.from) { wire(); say(); S.clink(0.4); return; } if (i > 0 && m.ok) { put(i, m.t, m.from); return; } const P = o.plate, out = m.x < P.x || m.x > P.x + P.w || m.y < P.y || m.y > P.y + P.h; if (m.from > 0 && i < 0 && (out || q.x < P.x || q.x > P.x + P.w || q.y > P.y + P.h)) { take(m.from, m.X, m.Y, 1); return; } if (m.from < 0 && !host.reduced) fly.push({ t: m.t, x: m.X, y: m.Y, s: 1, e: o.cells.find(c => c.t === m.t), q: 0 }); wire(); say(); if (i > 0) tooNear(m.bad); return; }
        if (q.cancel) return; const w = e.what; if (e.right || q.right) { if (w && w.i > 0) take(w.i); return; }
        if (w) { const same = sel && sel.t === w.t && sel.from === w.i; sel = same ? null : { t: w.t, from: w.i }; hint = null; S.clink(0.25); if (!sel) say(); return; }
        if (sel) { const i = onPeg(q.x, q.y, reach()), s = sel, a = i > 0 ? trial(i, s.t, s.from) : null; if (a && a.ok) { put(i, s.t, s.from); return; } if (a) { tooNear(a.bad); return; } if (s.from > 0 && o.cells.some(c => q.x >= c.x && q.x <= c.x + c.w && q.y >= c.y && q.y <= c.y + c.h)) { take(s.from); return; } sel = null; }
      },
      long(q) { const i = onGear(q.x, q.y); if (i < 0) return false; press = null; return take(i); },
      key(e) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], k = e.key.toLowerCase(); dirty = true; if (over) return false;
        if (d) { keys = true; const from = spot >= 0 ? spot : 0; let b = -1, bv = 1e9; for (let i = 1; i < N(); i++) { if (i === spot || p.fixed[i]) continue; const x = X[i] - X[from], y = Y[i] - Y[from], f = x * d[0] + y * d[1], s = Math.abs(x * d[1]) + Math.abs(y * d[0]); if (f < 3) continue; const v = f + s * 2; if (v < bv) { bv = v; b = i; } } if (b < 0 && spot < 0) b = onPeg(X[0], Y[0], 1e9); if (b >= 0) spot = b; return true; }
        if (k === 'h') { help(); return true; } if (k === 'u' || k === 'z') { undo(); return true; } if (e.key === 'Escape') { if (sel) { sel = null; return true; } if (keys && spot >= 0) { keys = false; spot = -1; return true; } return false; } if (spot < 0 || !keys) return false;
        if (e.key === 'Backspace' || e.key === 'Delete') { if (!take(spot)) S.tick(); return true; } const l = left(), can = T.KINDS.filter(q => (l[q] > 0) && trial(spot, q).ok);
        if (k >= '1' && k <= '5') { const q = T.KINDS[k - 1]; if (!(l[q] > 0)) S.bad(); else if (!put(spot, q)) tooNear(trial(spot, q).bad); return true; }
        if (e.key === 'Enter' || e.key === ' ') { const q = can.find(v => v > on[spot]); if (q) put(spot, q); else if (on[spot]) take(spot); else { S.bad(); host.say('None of the gears that are left fits there.'); } return true; } return false;
      },
      close() { clearTimeout(timer); },
      get p() { return p; }, get on() { return on; }, get r() { return r; }, get over() { return over; }, get hint() { return hint; }, get sel() { return sel; }, get held() { return held; }, get o() { return o; }, get figs() { return figs; }, get ang() { return ang; }, get speed() { return speed; }, get spot() { return spot; }, get goal() { return goal; }, where: i => [X[i], Y[i]], cell: q => { const e = o.cells.find(c => c.t === q); return [e.cx, e.cy]; }, state, put, take, undo, clear, help,
    };
  }

  // its picture in the box: a few gears, and the cat after its mice
  function icon(g, w, h, t) {
    const k = h / 62, night = C.theme() === 'dark'; g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 8); g.clip(); const c = g.createLinearGradient(0, 0, w, h); c.addColorStop(0, night ? '#34485a' : '#fdf6e2'); c.addColorStop(1, night ? '#1a2733' : '#dfd0ab'); g.fillStyle = c; g.fillRect(0, 0, w, h); g.save(); g.rotate(-0.62); for (let x = -w; x < w * 1.5; x += 9 * k) { const q = g.createLinearGradient(x, 0, x + 9 * k, 0); q.addColorStop(0, night ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.34)'); q.addColorStop(1, night ? 'rgba(0,0,0,0.08)' : 'rgba(150,115,60,0.09)'); g.fillStyle = q; g.fillRect(x, -h, 9 * k + 0.5, 4 * h); } g.restore();
    const l = [[12, 15, 42, 'spring'], [16, 39.2, 28, ''], [12, 39.2 + 24.25, 14, ''], [20, 39.2 + 24.25 + 16, 14 + 27.71, 'cat'], [8, 15 - 6, 42 - 26.5, '']], ph = [t * 1.6 * 4]; const at = l.map(q => [q[0], w / 2 + (q[1] - 50) * k, q[2] * k]); for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) ph[j] = (l[i][0] + l[j][0]) * Math.atan2(at[j][2] - at[i][2], at[j][1] - at[i][1]) - Math.PI - ph[i]; ph[4] = 0;
    at.forEach(([q, x, y], i) => { g.save(); g.translate(x + 0.7 * k, y + 1.4 * k); g.rotate(ph[i] / q); g.beginPath(); teeth(g, q, k); if (!l[i][3]) windows(g, q, k); g.fillStyle = 'rgba(10,4,0,0.35)'; g.fill('evenodd'); g.restore(); }); at.forEach(([q, x, y], i) => { g.save(); g.translate(x, y); g.save(); g.rotate(ph[i] / q); wheel(g, q, k, l[i][3], -1); g.restore(); shine(g, q, k, l[i][3]); g.restore(); if (!l[i][3]) pin(g, x, y, k); else if (i) badge(g, x, y, 4.5 * k, -1, t ? 1 : 0); }); g.restore();
  }

  G.add({
    id: 'clockwork', name: 'Clockwork', line: 'Put the gears back, so that everything turns the right way.', icon, open, word: true, daily: true, dailyLevel: 'mantel', newTitle: 'Another plate', newLabel: 'A new plate', label: 'A clock’s plate with pegs, and a tray of gears. Go from peg to peg with the arrow keys and try the gears that fit with Enter.',
    levels: [{ id: 'watch', name: 'Pocket watch', about: 'one figure' }, { id: 'mantel', name: 'Mantel clock', about: 'two figures' }, { id: 'tower', name: 'Tower clock', about: 'three figures' }],
    goal: '<p>Put all the gears on pegs, so that every one of them turns and the figures go the way their arrows say.</p>',
    rules: '<p>The gear with the key is the spring, and it always turns. Gears whose teeth meet turn each other, always in opposite directions. So it matters how many of them there are between the spring and a figure.</p><p>Drag a gear from the tray to a peg. While you hold it, the pegs where it would catch shine. Where it would be too near to another one, it doesn’t go on.</p><p>Three gears in a ring block each other, and then nothing moves. A gear you don’t need on the way can hang on anywhere, as long as it turns.</p><p>Press a gear with the right button, or hold it, and it goes back into the tray.</p><p class="muted small">Keys: arrows to go from peg to peg, <kbd>Enter</kbd> to try the next gear that fits, <kbd>1</kbd> to <kbd>5</kbd> for a certain size, <kbd>Backspace</kbd> to take one off, <kbd>U</kbd> to undo, <kbd>H</kbd> for a hint.</p>',
    notes: '<h2>How a plate is made</h2><p>First the box builds a clock that runs, gear by gear from the spring to every figure, so that nothing touches what it shouldn’t. Then it takes the gears off again and lays a false trail to each figure: pegs for another way there that would turn it round backwards. A few pegs that lead nowhere come on top.</p><p>To find out how hard that came out, it looks at everything that can happen when somebody keeps adding any gear that turns, without thinking. That gets a pocket watch running about once in nine tries, a mantel clock once in sixty, a tower clock once in more than a thousand. In a third of the tries with a pocket watch, and in more than half of the others, some figure goes backwards on the way. Of all the plates it tries out, the box keeps the one that comes nearest to that.</p><p>Often there’s more than one way to do it, and any clock that runs is right.</p><p>The pegs sit in a honeycomb, and in a honeycomb there are only a few distances. That’s why each size has its friends: 8 teeth catch on 8, 20 and 24, 12 on 16 and 20, 16 on 12 and 16, and 24 on 8 and 24. The spring has 12 teeth and the figures’ wheels have 20.</p>',
  });
})();
