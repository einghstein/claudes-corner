/* Songbird: how the box looks, from above and a little from the front. A walnut box with an oval lid, and under the lid
   an enamel bird; in front of it a drum that gets a pin for every note played, and a steel comb to play on.
   layout() says where everything is, bed() paints what never moves, the others paint the rest. No rules in here.
   Exposes window.Birdbox. */
(function () {
  'use strict';
  const C = window.Corner, TAU = Math.PI * 2, G = window.Games;
  // the enamel on the teeth, from low to high: [hue, saturation, lightness, colour of the number]
  const DOTS = [[296, 36, 44], [214, 62, 46], [182, 66, 34], [122, 42, 37], [46, 90, 50, '#3a2a04'], [25, 86, 50], [2, 66, 47], [334, 60, 57]];
  const WHICH = { 5: [0, 1, 3, 4, 6], 6: [0, 1, 3, 4, 5, 6], 8: [0, 1, 2, 3, 4, 5, 6, 7] };
  const dot = (n, i) => DOTS[(WHICH[n] || WHICH[8])[i]], hsl = (c, l = 0, a = 1) => `hsla(${c[0]}, ${c[1]}%, ${C.clamp(c[2] + l, 0, 100)}%, ${a})`;
  const COATS = [
    { body: '#2f78b7', belly: '#f3dcae', wing: '#1f548d', tail: '#173f6c', cheek: '#e88d3e' },
    { body: '#8d6c4b', belly: '#e46d3f', wing: '#6d4f36', tail: '#563c28', cheek: '#e46d3f' },
    { body: '#5f9b46', belly: '#ead873', wing: '#3f7436', tail: '#2f5a2b', cheek: '#f0c04a' },
    { body: '#64707b', belly: '#e27f80', wing: '#333a42', tail: '#22272c', cheek: '#e27f80' },
    { body: '#ebbd42', belly: '#f9ebb4', wing: '#cb9327', tail: '#a8741a', cheek: '#ea8c3d' },
    { body: '#1f9c9c', belly: '#f09e50', wing: '#11727a', tail: '#0c5a66', cheek: '#f7ead6' },
  ];
  const SKIES = [['#f6b98a', '#f7e2b5', '#ffefc0', '#7a9a74', '#4f7a63'], ['#1e3262', '#56719f', '#fbf3cf', '#33527a', '#1f3557'], ['#7cc0e0', '#dff0ea', '#fff6c9', '#8bb36a', '#5c8f5a'], ['#c7656b', '#f3b48f', '#ffe7ad', '#8a5f75', '#5d4664']];

  // ------------------------------------------------------------------ where everything is, for a comb of n teeth
  function layout(w, h, n) {
    const small = w < 560, m = small ? 8 : 24, top = small ? 48 : 52, key = small ? 32 : 40, H = h - top - key, W = Math.min(w - 2 * m, H * 1.52), x = (w - W) / 2, y = top;
    const front = Math.max(12, H * 0.052), face = H - front, edge = Math.max(9, W * 0.024), back = face * 0.35;
    const rec = { x: x + edge * 1.35, y: y + back, w: W - edge * 2.7, h: face - back - edge * 1.35 }, cw = Math.min(rec.w / (n + (small ? 0.36 : 3.5)), small ? 62 : 92), cx = x + W / 2 - cw * n / 2;
    const R = rec.h * 0.2, cy = rec.y + rec.h * 0.045 + R, tip = cy + R * 0.95, low = rec.y + rec.h - Math.max(5, rec.h * 0.02), long = low - tip;
    const ry = back * 0.15, rx = Math.min(ry * 2.6, W * 0.19), oy = y + back * 0.735, side = (rec.w - cw * n) / 2;
    return { w, h, n, small, x, y, W, H, face, front, edge, back, rec, cw, cx, R, cy, tip, low, side, root: i => tip + long * (0.73 - 0.2 * i / Math.max(1, n - 1)), r: Math.min(cw * 0.3, long * 0.1, 19), dotY: low - Math.min(cw * 0.3, long * 0.1, 19) - long * 0.045,
      bird: { x: x + W / 2, y: oy, rx, ry, s: back * 0.57 / 88 }, plate: { x: x + edge * 1.8, y: y + back * 0.24, w: Math.min(W / 2 - rx - edge * 3, 210), h: back * 0.6 }, dish: { x: x + W - edge * 1.8 - Math.min(W / 2 - rx - edge * 3, 210) / 2, y: y + back * 0.6, r: Math.min(back * 0.25, (W / 2 - rx - edge * 3) * 0.46) }, other: { x: x + edge * 1.8 + Math.min(W / 2 - rx - edge * 3, 210) / 2, y: y + back * 0.6 }, key: { x: x + W / 2, y: y + H + key * 0.46, s: key / 32 } };
  }
  const toothAt = (L, x, y) => { const i = Math.floor((x - L.cx) / L.cw); return y > L.tip - L.R * 0.35 && y < L.low + 12 && i >= 0 && i < L.n ? i : -1; };

  // how far you have got, as holes along the foot of the plate: done of all
  function rounds(g, L, done, all) { const p = L.plate, d = Math.min(11, (p.w - 24) / all), y = p.y + p.h - Math.max(9, p.h * 0.13), x = p.x + p.w / 2 - d * (all - 1) / 2, r = Math.min(3.2, d * 0.33); for (let i = 0; i < all; i++) { g.fillStyle = 'rgba(255,240,200,.55)'; g.beginPath(); g.arc(x + i * d, y + 0.9, r, 0, TAU); g.fill(); g.fillStyle = i < done ? '#1d6a4e' : 'rgba(74,44,6,.42)'; g.beginPath(); g.arc(x + i * d, y, r, 0, TAU); g.fill(); } }
  // ------------------------------------------------------------------ small things
  const round = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  function screw(g, x, y, r, a) { const k = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r); k.addColorStop(0, '#fff6d8'); k.addColorStop(0.5, '#c9b27a'); k.addColorStop(1, '#7d6436'); g.fillStyle = 'rgba(40,24,6,.4)'; g.beginPath(); g.arc(x + r * 0.15, y + r * 0.22, r * 1.08, 0, TAU); g.fill(); g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(50,30,8,.75)'; g.lineWidth = r * 0.28; g.beginPath(); g.moveTo(x - Math.cos(a) * r * 0.72, y - Math.sin(a) * r * 0.72); g.lineTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72); g.stroke(); }
  const brass = (g, y0, y1, dark = 0) => { const k = g.createLinearGradient(0, y0, 0, y1), s = [[0, 26], [0.12, 40], [0.3, 72], [0.42, 62], [0.7, 42], [0.92, 26], [1, 17]]; for (const [t, l] of s) k.addColorStop(t, `hsl(41 ${48 - dark}% ${l * (1 - dark / 70)}%)`); return k; };
  // a toothed wheel seen edge on, turned by a
  function rim(g, x, y, w, R, n, a) { g.fillStyle = brass(g, y - R, y + R, 8); g.fillRect(x, y - R, w, 2 * R); g.strokeStyle = 'rgba(52,30,6,.6)'; g.lineWidth = Math.max(1, R * 0.035); g.beginPath(); for (let k = 0; k < n; k++) { const f = ((k / n + a) % 1 + 1) % 1 * Math.PI - Math.PI / 2, yy = y - R * Math.sin(f); g.moveTo(x, yy); g.lineTo(x + w, yy); } g.stroke(); g.fillStyle = 'rgba(40,22,4,.35)'; g.fillRect(x + w, y - R + 2, 2, 2 * R - 2); }

  // ------------------------------------------------------------------ what never moves
  function bed(L, o, dpr) {
    const c = document.createElement('canvas'); c.width = Math.round(L.w * dpr); c.height = Math.round(L.h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); const { x, y, W, H, face, rec, edge, R } = L, r = Math.max(10, W * 0.022), rnd = C.rng('birdbox');
    // the table: painted boards
    g.beginPath(); g.rect(0, 0, L.w, L.h); G.wood(g, 0, 0, L.w, L.h, [166, 17, 62], 'table', 1.5); const bh = Math.max(90, L.h / 5); for (let i = 1; i * bh < L.h; i++) { g.fillStyle = 'rgba(20,50,44,.34)'; g.fillRect(0, i * bh, L.w, 1.6); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, i * bh + 1.6, L.w, 1); }
    // the box: its shadow, its front wall, its top
    g.save(); g.shadowColor = 'rgba(18,34,28,.55)'; g.shadowBlur = 26 * dpr; g.shadowOffsetX = 9 * dpr; g.shadowOffsetY = 15 * dpr; g.fillStyle = '#2a170c'; round(g, x + 2, y + 6, W - 4, H - 6, r); g.fill(); g.restore();
    round(g, x, y + r, W, H - r, r); G.wood(g, x, y, W, H, [20, 46, 15], 'front', 1); g.fillStyle = 'rgba(0,0,0,.28)'; round(g, x, y + face, W, L.front, r); g.fill();
    round(g, x, y, W, face, r); G.wood(g, x, y, W, face, [21, 47, 25], 'top', 1.1);
    { const k = g.createLinearGradient(x, y, x + W * 0.5, y + face); k.addColorStop(0, 'rgba(255,226,180,.2)'); k.addColorStop(0.5, 'rgba(255,226,180,.03)'); k.addColorStop(1, 'rgba(20,6,0,.24)'); g.fillStyle = k; round(g, x, y, W, face, r); g.fill(); g.strokeStyle = 'rgba(255,224,178,.34)'; g.lineWidth = 1.3; round(g, x + 0.8, y + 0.8, W - 1.6, face - 1.6, r); g.stroke(); }
    // a line of maple let into the walnut, with a little diamond at each corner
    { const e = edge * 0.56; g.strokeStyle = '#dcb983'; g.lineWidth = Math.max(1.4, edge * 0.15); round(g, x + e, y + e, W - 2 * e, face - 2 * e, r * 0.6); g.stroke(); g.strokeStyle = 'rgba(20,8,0,.45)'; g.lineWidth = 0.8; round(g, x + e + 1.6, y + e + 1.6, W - 2 * e - 3.2, face - 2 * e - 3.2, r * 0.6); g.stroke();
      for (const [a, b] of [[0, 0], [1, 0]]) { const X = x + edge * 1.75 + a * (W - edge * 3.5), Y = y + edge * 1.75, d = edge * 0.42; g.fillStyle = '#dcb983'; g.beginPath(); g.moveTo(X, Y - d); g.lineTo(X + d, Y); g.lineTo(X, Y + d); g.lineTo(X - d, Y); g.closePath(); g.fill(); } }
    // the well with the movement in it, on a brass plate
    g.save(); round(g, rec.x, rec.y, rec.w, rec.h, 7); g.clip(); { const k = g.createLinearGradient(rec.x, rec.y, rec.x + rec.w, rec.y + rec.h); k.addColorStop(0, '#a97c30'); k.addColorStop(0.35, '#dcb662'); k.addColorStop(0.6, '#c39643'); k.addColorStop(1, '#8a6121'); g.fillStyle = k; g.fillRect(rec.x, rec.y, rec.w, rec.h); }
    for (let i = 0; i < rec.w / 1.7; i++) { g.fillStyle = `rgba(${rnd.chance(0.5) ? '255,240,190' : '70,40,5'},${rnd.float(0.02, 0.08)})`; g.fillRect(rec.x + rnd.float(0, rec.w), rec.y, rnd.float(0.5, 1.5), rec.h); }
    // what turns the drum, where there is room for it
    if (L.side > 60) {
      const a = rec.x + 12, b = L.cx - 34, hh = R * 0.82; g.fillStyle = 'rgba(40,20,0,.35)'; g.fillRect(a + 3, L.cy - hh + 7, b - a, 2 * hh); g.fillStyle = brass(g, L.cy - hh, L.cy + hh, 12); g.fillRect(a, L.cy - hh, b - a, 2 * hh); for (let k = 1; k < 4; k++) { g.fillStyle = 'rgba(40,20,0,.4)'; g.fillRect(a + (b - a) * k / 4, L.cy - hh, 1.4, 2 * hh); g.fillStyle = 'rgba(255,240,200,.25)'; g.fillRect(a + (b - a) * k / 4 + 1.4, L.cy - hh, 1, 2 * hh); }
      const fx = L.cx + L.cw * L.n + L.side * 0.61, fy = L.cy + R * 0.3, fr = Math.min(L.side * 0.29, R * 0.84); g.fillStyle = 'rgba(40,20,0,.3)'; g.beginPath(); g.arc(fx + 3, fy + 4, fr * 1.08, 0, TAU); g.fill(); const k = g.createRadialGradient(fx - fr * 0.4, fy - fr * 0.5, 2, fx, fy, fr * 1.1); k.addColorStop(0, '#8d6a30'); k.addColorStop(1, '#4b330f'); g.fillStyle = k; g.beginPath(); g.arc(fx, fy, fr * 1.08, 0, TAU); g.fill(); g.strokeStyle = '#e9cf8d'; g.lineWidth = 1.6; g.stroke();
      for (const [sx, sy] of [[rec.x + 16, rec.y + rec.h - 16], [rec.x + rec.w - 16, rec.y + rec.h - 16], [rec.x + rec.w - 16, rec.y + 16]]) screw(g, sx, sy, 6, rnd.float(0, 3));
      // a maker's plate, and a few lines engraved round it
      const mx = L.cx + L.cw * L.n + L.side * 0.54, my = rec.y + rec.h * 0.76; g.strokeStyle = 'rgba(60,34,4,.5)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(mx, my, L.side * 0.34 - i * 4, L.side * 0.2 - i * 3, 0, 0, TAU); g.stroke(); } g.fillStyle = 'rgba(60,34,4,.8)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `650 ${Math.max(9, L.side * 0.1)}px Recursive, sans-serif`; g.fillText('CORNER', mx, my - L.side * 0.045); g.font = `500 ${Math.max(8, L.side * 0.078)}px Recursive, sans-serif`; g.fillText('no. 7', mx, my + L.side * 0.065);
    }
    // the drum with a lane for every tooth
    { const a = L.cx - 12, b = L.cx + L.cw * L.n + 12; g.fillStyle = 'rgba(40,20,0,.45)'; g.fillRect(a + 3, L.cy - R + 8, b - a, 2 * R); g.fillStyle = brass(g, L.cy - R, L.cy + R); g.fillRect(a, L.cy - R, b - a, 2 * R); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,246,214,${rnd.float(0.02, 0.07)})`; g.fillRect(a + rnd.float(0, b - a), L.cy - R, rnd.float(0.6, 2), 2 * R); }
      for (let i = 0; i < L.n; i++) { const X = L.cx + (i + 0.5) * L.cw; g.fillStyle = 'rgba(60,34,4,.3)'; g.fillRect(X - 0.7, L.cy - R, 1.4, 2 * R); g.fillStyle = 'rgba(255,246,214,.3)'; g.fillRect(X + 0.7, L.cy - R, 0.9, 2 * R); } for (const X of [a, b - 5]) { g.fillStyle = brass(g, L.cy - R * 1.05, L.cy + R * 1.05, 14); g.fillRect(X, L.cy - R * 1.05, 5, R * 2.1); } }
    // the comb's plate: steel, with its enamel dots
    { const a = L.cx - 5, b = L.cx + L.cw * L.n + 5; g.beginPath(); g.moveTo(a, L.root(0) - 2); g.lineTo(b, L.root(L.n - 1) - 2); g.lineTo(b, L.low); g.lineTo(a, L.low); g.closePath(); g.save(); g.shadowColor = 'rgba(40,20,0,.6)'; g.shadowBlur = 7 * dpr; g.shadowOffsetY = 4 * dpr; g.shadowOffsetX = 2 * dpr; g.fillStyle = '#7e8b95'; g.fill(); g.restore();
      // the dark under the teeth
      g.fillStyle = '#2a1e10'; g.beginPath(); g.moveTo(a + 4, L.tip + 2); g.lineTo(b - 4, L.tip + 2); g.lineTo(b - 4, L.root(L.n - 1)); g.lineTo(a + 4, L.root(0)); g.closePath(); g.fill();
      const k = g.createLinearGradient(0, L.root(L.n - 1), 0, L.low); k.addColorStop(0, '#a3afb8'); k.addColorStop(0.3, '#c4ced5'); k.addColorStop(1, '#818e98'); g.fillStyle = k; g.beginPath(); g.moveTo(a, L.root(0) - 2); g.lineTo(b, L.root(L.n - 1) - 2); g.lineTo(b, L.low); g.lineTo(a, L.low); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(a, L.root(0) - 1.5); g.lineTo(b, L.root(L.n - 1) - 1.5); g.stroke(); g.fillStyle = 'rgba(20,30,40,.35)'; g.fillRect(a, L.low - 1.6, b - a, 1.6); }
    g.restore();
    // the edge of the well throws its shadow on what lies in it
    g.save(); round(g, rec.x, rec.y, rec.w, rec.h, 7); g.clip(); g.shadowColor = 'rgba(20,8,0,.85)'; g.shadowBlur = 12 * dpr; g.shadowOffsetX = 4 * dpr; g.shadowOffsetY = 7 * dpr; g.strokeStyle = '#1b0d05'; g.lineWidth = 6; round(g, rec.x - 3, rec.y - 3, rec.w + 6, rec.h + 6, 9); g.stroke(); g.restore(); g.strokeStyle = 'rgba(255,220,170,.28)'; g.lineWidth = 1.2; round(g, rec.x - 0.6, rec.y - 0.6, rec.w + 1.2, rec.h + 1.2, 7.6); g.stroke();
    // the plate with the name of the tune
    if (o.title) { const p = L.plate; g.save(); g.shadowColor = 'rgba(10,4,0,.6)'; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2 * dpr; g.fillStyle = '#c8a04c'; round(g, p.x, p.y, p.w, p.h, 6); g.fill(); g.restore(); const k = g.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h); k.addColorStop(0, '#e9cd84'); k.addColorStop(0.45, '#c99f4a'); k.addColorStop(1, '#a87c2d'); g.fillStyle = k; round(g, p.x, p.y, p.w, p.h, 6); g.fill(); g.strokeStyle = 'rgba(70,40,4,.5)'; g.lineWidth = 1; round(g, p.x + 4, p.y + 4, p.w - 8, p.h - 8, 3); g.stroke();
      const size = Math.min(17, p.w * 0.115, p.h * 0.17), lines = []; g.textAlign = 'center'; g.textBaseline = 'middle'; const font = (s, v) => { g.font = `${v} ${s}px Recursive, sans-serif`; }; font(size, 720); for (const word of o.title.split(' ')) { const last = lines[lines.length - 1]; if (last && g.measureText(last + ' ' + word).width < p.w - 20) lines[lines.length - 1] = last + ' ' + word; else lines.push(word); }
      const all = lines.concat(o.key ? [o.key] : []), lh = size * 1.28, y0 = p.y + p.h * 0.44 - (all.length - 1) * lh / 2; all.forEach((t, i) => { const q = o.key && i === all.length - 1; font(q ? size * 0.8 : size, q ? 520 : 720); g.fillStyle = 'rgba(255,240,200,.6)'; g.fillText(t, p.x + p.w / 2, y0 + i * lh + 0.9, p.w - 14); g.fillStyle = '#4a2c06'; g.fillText(t, p.x + p.w / 2, y0 + i * lh, p.w - 14); }); }
    return c;
  }

  // ------------------------------------------------------------------ the drum: a pin for every note that has been played, going up and over
  const ARC = 2.75, START = 1.3;                            // radians the whole tune takes, and where the teeth touch
  // pins: [{ t, lane (0 to n - 1, or between), c, small }], at: how far the drum has turned, in steps of all
  function pins(g, L, list, at, all) {
    const r = Math.max(4.1, Math.min(L.cw * 0.1, 7)), x0 = L.cx, turn = at / all * ARC;
    g.fillStyle = 'rgba(60,34,4,.13)'; for (let k = 0; k < 9; k++) { const f = ((k / 9 * TAU + turn) % TAU) - Math.PI; if (Math.abs(f) < 1.45) g.fillRect(x0 - 7, L.cy - L.R * Math.sin(f), L.cw * L.n + 14, 1.1); }
    for (const p of list) { const f = START - (at - p.t) / all * ARC; if (f > START + 0.02 || f < -1.45) continue; const X = x0 + (p.lane + 0.5) * L.cw, Y = L.cy + L.R * Math.sin(f), q = Math.max(0.35, Math.cos(f)), R = p.small ? r * 0.55 : r; g.fillStyle = 'rgba(40,20,0,.5)'; g.beginPath(); g.ellipse(X + R * 0.35, Y + R * 0.55, R, R * q, 0, 0, TAU); g.fill(); g.fillStyle = p.small ? '#f7e3a4' : hsl(p.c, 4); g.beginPath(); g.ellipse(X, Y, R, R * Math.max(0.6, q), 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(30,14,0,.55)'; g.lineWidth = 0.9; g.stroke(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(X - R * 0.3, Y - R * 0.35 * q, R * 0.3, 0, TAU); g.fill(); }
  }
  // the wheels beside it, and the fan that keeps it from running away
  function wheels(g, L, at, all, speed) {
    if (L.side <= 60) return; const a = at / all * ARC / Math.PI, x1 = L.cx + L.cw * L.n; rim(g, L.cx - 32, L.cy, 9, L.R * 1.02, 15, a); rim(g, x1 + 16, L.cy, 9, L.R * 1.02, 15, a); rim(g, L.cx - 21, L.cy, 7, L.R * 0.6, 9, -a * 1.7);
    const fx = x1 + L.side * 0.61, fy = L.cy + L.R * 0.3, fr = Math.min(L.side * 0.29, L.R * 0.84), q = at * 0.9; if (speed) { g.fillStyle = 'rgba(244,214,140,.16)'; g.beginPath(); g.arc(fx, fy, fr * 0.96, 0, TAU); g.fill(); }
    for (const s of [0, Math.PI]) { g.save(); g.translate(fx, fy); g.rotate(q + s); g.fillStyle = 'rgba(30,14,0,.35)'; g.fillRect(fr * 0.18, -fr * 0.13, fr * 0.76, fr * 0.36); const k = g.createLinearGradient(0, -fr * 0.18, 0, fr * 0.18); k.addColorStop(0, '#f8e2a2'); k.addColorStop(1, '#b58a3a'); g.fillStyle = k; g.fillRect(fr * 0.16, -fr * 0.18, fr * 0.76, fr * 0.36); g.restore(); } screw(g, fx, fy, fr * 0.17, q);
  }
  // a cover over the drum: the bird sings, and nobody sees how
  function hood(g, L, k) {
    if (k <= 0.01) return; const a = L.cx - 16, b = L.cx + L.cw * L.n + 16, y = L.cy - L.R * 1.12, hh = L.R * 2.06 * k; g.save(); g.shadowColor = 'rgba(20,8,0,.6)'; g.shadowBlur = 10; g.shadowOffsetY = 5; g.fillStyle = '#4a2812'; round(g, a, y, b - a, hh, 5); g.fill(); g.restore();
    const n = 7, s = L.R * 2.06 / n; g.save(); round(g, a, y, b - a, hh, 5); g.clip(); for (let i = 0; i < n; i++) { const Y = y + hh - (i + 1) * s, q = g.createLinearGradient(0, Y, 0, Y + s); q.addColorStop(0, '#8b5228'); q.addColorStop(0.45, '#6d3d1b'); q.addColorStop(1, '#3b1e0c'); g.fillStyle = q; g.fillRect(a, Y, b - a, s - 0.6); } g.fillStyle = '#dcb983'; g.fillRect(a, y + hh - s * 0.62, b - a, 1.6); g.restore();
    const kx = L.cx + L.cw * L.n / 2, kr = L.R * 0.12; g.fillStyle = brass(g, y + hh - s - kr, y + hh - s + kr); g.beginPath(); g.arc(kx, y + hh - s * 1.1, kr, 0, TAU); g.fill();
  }

  // the outline of a tooth whose tip is at t, made narrower by m
  function outline(g, L, i, t, m = 0) { const gap = Math.max(2, L.cw * 0.1), x0 = L.cx + i * L.cw + gap / 2, w = L.cw - gap, y1 = L.root(i), y = t + (y1 - t) * 0.35; g.beginPath(); g.moveTo(x0 + w * 0.09 + m, t); g.lineTo(x0 + w * 0.91 - m, t); g.lineTo(x0 + w - m, y); g.lineTo(x0 + w - m, y1); g.lineTo(x0 + m, y1); g.lineTo(x0 + m, y); g.closePath(); }
  const foot = (L, x) => L.root(0) + (L.root(L.n - 1) - L.root(0)) * (x - L.cx + 5) / (L.cw * L.n + 10) - 2;       // the upper edge of the plate

  // ------------------------------------------------------------------ the comb. ring[i]: { a: how far it swings, 0 to 1; t: seconds since }, glow[i], over: the one under the hand
  // (rest: a picture of the whole comb at rest; then only the teeth that lively(i) names are drawn anew)
  function comb(g, L, ring, glow, over, lit, awake, lively, rest) {
    if (rest) g.drawImage(rest.c, rest.x, rest.y, rest.w, rest.h);
    for (let i = 0; i < L.n; i++) {
      if (rest) { if (!lively(i)) continue; const a = L.cx + i * L.cw, e = a + L.cw; g.fillStyle = '#2a1e10'; g.beginPath(); g.moveTo(a, L.tip + 2); g.lineTo(e, L.tip + 2); g.lineTo(e, foot(L, e)); g.lineTo(a, foot(L, a)); g.closePath(); g.fill(); }
      const c = dot(L.n, i), gap = Math.max(2, L.cw * 0.1), x0 = L.cx + i * L.cw + gap / 2, tw = L.cw - gap, y1 = L.root(i), q = ring[i], a = q ? q.a * Math.exp(-q.t * 3.4) : 0, d = a * Math.sin(q ? q.t * 105 : 0) * 5, tip = L.tip + d, shape = t => outline(g, L, i, t);
      if (a > 0.05) { g.fillStyle = `rgba(226,236,242,${0.3 * a})`; shape(L.tip - 5 * a); g.fill(); }
      const k = g.createLinearGradient(0, tip, 0, y1); k.addColorStop(0, '#f4f8fa'); k.addColorStop(0.1, '#cfd8de'); k.addColorStop(0.55, '#b3bec6'); k.addColorStop(1, '#a3afb8'); g.fillStyle = k; shape(tip); g.fill();
      if (!awake) { g.fillStyle = 'rgba(30,38,48,.2)'; shape(tip); g.fill(); }
      const e = Math.max(glow[i] || 0, lit === i ? 0.75 : 0); if (e > 0.01) { const z = g.createLinearGradient(0, tip, 0, y1); z.addColorStop(0, hsl(c, 14, 0.95 * e)); z.addColorStop(0.75, hsl(c, 8, 0.55 * e)); z.addColorStop(1, hsl(c, 4, 0.15 * e)); g.fillStyle = z; shape(tip); g.fill(); }
      if (over === i && e < 0.3) { g.fillStyle = 'rgba(255,255,255,.3)'; shape(tip); g.fill(); }
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x0 + tw * 0.09, tip + 0.6); g.lineTo(x0 + 0.6, tip + (y1 - tip) * 0.35); g.lineTo(x0 + 0.6, y1); g.stroke(); g.strokeStyle = 'rgba(40,52,62,.5)'; g.beginPath(); g.moveTo(x0 + tw * 0.91, tip + 0.6); g.lineTo(x0 + tw - 0.6, tip + (y1 - tip) * 0.35); g.lineTo(x0 + tw - 0.6, y1); g.stroke();
      // its dot of enamel
      const X = L.cx + (i + 0.5) * L.cw, Y = L.dotY, r = L.r; if (e > 0.05) { const z = g.createRadialGradient(X, Y, r * 0.8, X, Y, r * 2.1); z.addColorStop(0, hsl(c, 18, 0.65 * e)); z.addColorStop(1, hsl(c, 18, 0)); g.fillStyle = z; g.fillRect(X - r * 2.1, Y - r * 2.1, r * 4.2, r * 4.2); }
      g.fillStyle = 'rgba(20,28,36,.4)'; g.beginPath(); g.arc(X + 0.8, Y + 1.8, r + 1.6, 0, TAU); g.fill(); g.fillStyle = '#d9b25c'; g.beginPath(); g.arc(X, Y, r + 1.6, 0, TAU); g.fill(); const z = g.createRadialGradient(X - r * 0.35, Y - r * 0.45, r * 0.1, X, Y, r); z.addColorStop(0, hsl(c, 20 + 14 * e)); z.addColorStop(0.45, hsl(c, 2 + 14 * e)); z.addColorStop(1, hsl(c, -9 + 12 * e)); g.fillStyle = z; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill();
      g.fillStyle = c[3] || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `750 ${r * 1.12}px Recursive, sans-serif`; g.fillText(i + 1, X, Y + r * 0.06);
    }
  }

  // the same lights once more on top of the evening, so that they shine
  function lights(g, L, glow, lit) {
    g.save(); g.globalCompositeOperation = 'screen';
    for (let i = 0; i < L.n; i++) { const e = Math.max(glow[i] || 0, lit === i ? 0.75 : 0); if (e < 0.02) continue; const c = dot(L.n, i), X = L.cx + (i + 0.5) * L.cw, y1 = L.root(i), k = g.createLinearGradient(0, L.tip, 0, y1); k.addColorStop(0, hsl(c, 8, 0.8 * e)); k.addColorStop(1, hsl(c, 0, 0.12 * e)); g.fillStyle = k; outline(g, L, i, L.tip); g.fill(); const z = g.createRadialGradient(X, L.dotY, 0, X, L.dotY, L.r * 2.4); z.addColorStop(0, hsl(c, 8, 0.8 * e)); z.addColorStop(1, hsl(c, 0, 0)); g.fillStyle = z; g.fillRect(X - L.r * 2.4, L.dotY - L.r * 2.4, L.r * 4.8, L.r * 4.8); }
    g.restore();
  }

  function resting(L, awake, dpr) { const x = Math.floor(L.cx - 4), y = Math.floor(L.tip - 8), w = Math.ceil(L.cw * L.n + 8), h = Math.ceil(L.low - y + 6), c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); g.translate(-x, -y); comb(g, L, [], [], -1, -1, awake); return { c, x, y, w, h }; }

  // ------------------------------------------------------------------ the lid, with a painting on both sides. k: 0 closed, 1 open
  function picture(g, x, y, rx, ry, sky, seed) {
    if (ry < 0.6) return; g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.clip(); const k = g.createLinearGradient(0, y - ry, 0, y + ry); k.addColorStop(0, sky[0]); k.addColorStop(0.75, sky[1]); g.fillStyle = k; g.fillRect(x - rx, y - ry, 2 * rx, 2 * ry); const q = ry / rx;
    g.translate(x, y); g.scale(1, q); g.fillStyle = sky[2]; g.beginPath(); g.arc(-rx * 0.42, -rx * 0.28, rx * 0.17, 0, TAU); g.fill(); g.fillStyle = sky[3]; g.beginPath(); g.moveTo(-rx, rx); g.lineTo(-rx, rx * 0.3); g.quadraticCurveTo(-rx * 0.45, -rx * 0.06, rx * 0.05, rx * 0.36); g.quadraticCurveTo(rx * 0.5, rx * 0.02, rx, rx * 0.34); g.lineTo(rx, rx); g.fill(); g.fillStyle = sky[4]; g.beginPath(); g.moveTo(-rx, rx); g.lineTo(-rx, rx * 0.56); g.quadraticCurveTo(-rx * 0.2, rx * 0.34, rx, rx * 0.66); g.lineTo(rx, rx); g.fill();
    // a twig with leaves reaching in from the right
    const r = C.rng('twig:' + seed); g.strokeStyle = '#4b2f1c'; g.lineWidth = rx * 0.035; g.lineCap = 'round'; g.beginPath(); g.moveTo(rx * 1.05, -rx * 0.62); g.quadraticCurveTo(rx * 0.6, -rx * 0.5, rx * 0.16, -rx * 0.62); g.stroke(); for (let i = 0; i < 9; i++) { const t = i / 9, X = rx * (1 - 0.84 * t), Y = -rx * (0.6 - 0.08 * Math.sin(t * 3)), a = (i % 2 ? 1 : -1) * r.float(0.7, 1.3) + Math.PI; g.save(); g.translate(X, Y); g.rotate(a); g.fillStyle = i % 4 === 2 ? '#f4d3d6' : i % 2 ? '#4f8a52' : '#6ea45c'; g.beginPath(); g.ellipse(rx * 0.1, 0, rx * 0.1, rx * 0.042, 0, 0, TAU); g.fill(); g.restore(); } g.restore();
    g.strokeStyle = '#f0d48c'; g.lineWidth = Math.max(1.6, rx * 0.045); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(70,40,0,.5)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(x, y, rx + Math.max(1, rx * 0.024), ry + Math.max(1, rx * 0.024), 0, 0, TAU); g.stroke();
  }
  function opening(g, L, k, seed) {
    const { x, y, rx, ry } = L.bird, sky = SKIES[C.rng('sky:' + seed).int(0, SKIES.length - 1)], th = k * 1.95, len = 2 * ry / 0.82, edge = len * (0.82 * Math.cos(th) - 0.57 * Math.sin(th)), hinge = y - ry;
    g.fillStyle = 'rgba(12,4,0,.5)'; g.beginPath(); g.ellipse(x + 2, y + 3, rx * 1.1, ry * 1.16, 0, 0, TAU); g.fill(); g.fillStyle = brass(g, y - ry * 1.14, y + ry * 1.14); g.beginPath(); g.ellipse(x, y, rx * 1.09, ry * 1.15, 0, 0, TAU); g.fill();
    const q = g.createRadialGradient(x, y + ry * 0.4, ry * 0.2, x, y, rx); q.addColorStop(0, '#5c1a1c'); q.addColorStop(1, '#1f0808'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
    if (edge < 0) picture(g, x, hinge + edge / 2, rx * 0.98, -edge / 2, sky, seed); return () => { if (edge > 0) picture(g, x, hinge + edge / 2, rx, edge / 2, sky, seed); };
  }

  // ------------------------------------------------------------------ the bird. o: { face: -1 to 1, open: the beak, flap, head: turned by, up: how far out of the box, blink, coat }
  function bird(g, x, y, s, o) {
    const c = COATS[o.coat % COATS.length], gold = '#f0cf7e', f = Math.abs(o.face) < 0.18 ? 0.18 * (o.face < 0 ? -1 : 1) : o.face, line = (w = 1.5) => { g.strokeStyle = gold; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); };
    g.save(); g.translate(x, y + (1 - (o.up == null ? 1 : o.up)) * 92 * s); g.scale(s * f, s);
    // what it stands on
    g.fillStyle = '#b98d3c'; g.beginPath(); g.ellipse(2, 0, 17, 5, 0, 0, TAU); g.fill(); line(1.2); g.strokeStyle = '#d99a35'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -18); g.lineTo(-2, -1); g.moveTo(9, -18); g.lineTo(9, -1); g.stroke();
    // tail
    for (const a of [0.3, 0.12, -0.06]) { g.save(); g.translate(-18, -31); g.rotate(a - 0.1 * o.flap); g.fillStyle = c.tail; g.beginPath(); g.moveTo(4, -5); g.quadraticCurveTo(-20, -8, -43, -4); g.quadraticCurveTo(-46, 0, -43, 3.5); g.quadraticCurveTo(-20, 6, 4, 5); g.closePath(); g.fill(); line(1.2); g.restore(); }
    // body, with a lighter front
    g.beginPath(); g.moveTo(4, -64); g.bezierCurveTo(30, -64, 41, -42, 27, -25); g.bezierCurveTo(16, -12, -8, -13, -27, -27); g.bezierCurveTo(-21, -46, -9, -58, 4, -64); g.closePath(); g.fillStyle = c.body; g.fill(); g.save(); g.clip(); g.fillStyle = c.belly; g.beginPath(); g.ellipse(25, -30, 17, 29, 0.55, 0, TAU); g.fill(); g.strokeStyle = gold; g.lineWidth = 1; g.stroke(); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(4, -56, 16, 6, -0.5, 0, TAU); g.fill(); g.restore(); g.beginPath(); g.moveTo(4, -64); g.bezierCurveTo(30, -64, 41, -42, 27, -25); g.bezierCurveTo(16, -12, -8, -13, -27, -27); g.bezierCurveTo(-21, -46, -9, -58, 4, -64); g.closePath(); line();
    // head
    g.save(); g.translate(13, -60); g.rotate(o.head || 0); g.translate(-13, 60); const beak = (a, lower) => { g.save(); g.translate(28, -69); g.rotate(a); g.beginPath(); if (lower) { g.moveTo(-1, 0); g.lineTo(14, 2.6); g.lineTo(-1, 6); } else { g.moveTo(-1, -5); g.quadraticCurveTo(10, -4, 18, 1.2); g.lineTo(-1, 1.6); } g.closePath(); g.fillStyle = lower ? '#d98a2b' : '#f2ae45'; g.fill(); g.strokeStyle = '#7a4a10'; g.lineWidth = 0.9; g.stroke(); g.restore(); }; beak(0.5 * o.open, true); beak(-0.3 * o.open);
    g.beginPath(); g.arc(15, -70, 15.5, 0, TAU); g.fillStyle = c.body; g.fill(); g.save(); g.clip(); g.fillStyle = c.cheek; g.beginPath(); g.ellipse(22, -61, 11, 8, -0.2, 0, TAU); g.fill(); g.strokeStyle = gold; g.lineWidth = 1; g.stroke(); g.fillStyle = c.wing; g.beginPath(); g.ellipse(10, -84, 17, 7.5, 0.12, 0, TAU); g.fill(); g.stroke(); g.restore(); g.beginPath(); g.arc(15, -70, 15.5, 0, TAU); line();
    if (o.blink > 0.5) { g.strokeStyle = '#1b1410'; g.lineWidth = 1.8; g.beginPath(); g.arc(21, -73, 3.6, 0.3, Math.PI - 0.3); g.stroke(); } else { g.fillStyle = '#fff'; g.beginPath(); g.arc(21, -72.5, 4.5, 0, TAU); g.fill(); g.fillStyle = '#1b1410'; g.beginPath(); g.arc(21.6, -72.3, 3.2, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(22.7, -73.5, 1.1, 0, TAU); g.fill(); } g.restore();
    // wing
    g.save(); g.translate(9, -50); g.rotate(1.25 * o.flap); g.beginPath(); g.moveTo(3, -4); g.bezierCurveTo(-8, -12, -30, -2, -48, 23); g.bezierCurveTo(-30, 27, -4, 26, 5, 10); g.closePath(); g.fillStyle = c.wing; g.fill(); g.save(); g.clip(); g.strokeStyle = gold; g.lineWidth = 1; for (const [a, b] of [[-10, 6], [-20, 11], [-31, 17]]) { g.beginPath(); g.moveTo(a + 8, b - 16); g.quadraticCurveTo(a + 1, b + 6, a + 14, b + 18); g.stroke(); } g.restore(); g.beginPath(); g.moveTo(3, -4); g.bezierCurveTo(-8, -12, -30, -2, -48, 23); g.bezierCurveTo(-30, 27, -4, 26, 5, 10); g.closePath(); line(1.4); g.restore();
    g.restore();
  }
  // the bird in its box: the lid behind it, the front rim before it
  function birdIn(g, L, k, o) {
    const close = opening(g, L, k, o.seed), b = L.bird; if (k > 0.55) { g.save(); g.beginPath(); g.rect(b.x - b.rx * 2, b.y - L.back, b.rx * 4, L.back); g.ellipse(b.x, b.y, b.rx * 0.98, b.ry * 0.95, 0, 0, Math.PI); g.clip(); bird(g, b.x, b.y + b.ry * 0.25, b.s, o); g.restore(); } close();
  }

  // ------------------------------------------------------------------ cherries for the bird
  function cherry(g, x, y, r, stem = true) { if (stem) { g.strokeStyle = '#5e7a34'; g.lineWidth = Math.max(1.2, r * 0.17); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y - r * 0.7); g.quadraticCurveTo(x + r * 0.15, y - r * 1.8, x + r * 0.95, y - r * 2.3); g.stroke(); } const k = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); k.addColorStop(0, '#ff8d78'); k.addColorStop(0.35, '#d92f2c'); k.addColorStop(1, '#8a1018'); g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x - r * 0.36, y - r * 0.42, r * 0.2, r * 0.13, -0.6, 0, TAU); g.fill(); }
  const SPOTS = { 2: [[-0.34, 0.02], [0.36, 0.06]], 3: [[-0.46, -0.04], [0.47, -0.02], [0.02, 0.22]] };
  function dish(g, L, d, left, of, mark) {
    const { x, y } = d, r = L.dish.r, q = 0.7; g.fillStyle = 'rgba(10,3,0,.45)'; g.beginPath(); g.ellipse(x + 3, y + 5, r * 1.02, r * q * 1.02, 0, 0, TAU); g.fill(); const k = g.createLinearGradient(x - r, y - r * q, x + r, y + r * q); k.addColorStop(0, '#fffdf6'); k.addColorStop(1, '#d9d4c6'); g.fillStyle = k; g.beginPath(); g.ellipse(x, y, r, r * q, 0, 0, TAU); g.fill(); g.strokeStyle = mark || '#3c6ca8'; g.lineWidth = Math.max(1.6, r * 0.06); g.beginPath(); g.ellipse(x, y, r * 0.9, r * q * 0.9, 0, 0, TAU); g.stroke(); g.fillStyle = 'rgba(90,80,60,.16)'; g.beginPath(); g.ellipse(x - r * 0.04, y - r * 0.04, r * 0.7, r * q * 0.68, 0, 0, TAU); g.fill();
    SPOTS[of].forEach(([a, b], i) => { const X = x + a * r, Y = y + b * r; if (i >= left) { g.fillStyle = '#c9a77c'; g.beginPath(); g.ellipse(X, Y + r * 0.06, r * 0.1, r * 0.075, 0.4, 0, TAU); g.fill(); g.strokeStyle = 'rgba(90,50,10,.6)'; g.lineWidth = 0.8; g.stroke(); } else { g.fillStyle = 'rgba(60,50,40,.3)'; g.beginPath(); g.ellipse(X + r * 0.06, Y + r * 0.14, r * 0.24, r * 0.15, 0, 0, TAU); g.fill(); cherry(g, X, Y, r * 0.24); } });
  }
  const berryAt = (L, d, i, of) => [d.x + SPOTS[of][i][0] * L.dish.r, d.y + SPOTS[of][i][1] * L.dish.r, L.dish.r * 0.24];

  // the key in the front wall, turned by a
  function key(g, L, a) { const { x, y, s } = L.key, c = Math.cos(a), w = 15 * s * Math.max(0.16, Math.abs(c)), t = L.y + L.H - 3; g.fillStyle = 'rgba(16,30,24,.3)'; g.beginPath(); g.ellipse(x + 4, y + 5 * s, w + 3, 8 * s, 0, 0, TAU); g.fill(); g.fillStyle = brass(g, t, y); g.fillRect(x - 2.6 * s, t, 5.2 * s, y - t); g.fillStyle = '#7d5a20'; g.fillRect(x - 5 * s, t - 2, 10 * s, 4); for (const e of [-1, 1]) { g.fillStyle = e * c > 0 ? '#e4c274' : '#c79d48'; g.beginPath(); g.ellipse(x + e * w * 0.62, y + 1 * s, w * 0.62, 8.4 * s, 0, 0, TAU); g.fill(); g.strokeStyle = '#7a561a'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = 'rgba(70,40,4,.75)'; g.beginPath(); g.ellipse(x + e * w * 0.66, y + 1 * s, w * 0.24, 3.4 * s, 0, 0, TAU); g.fill(); } g.fillStyle = '#f3dc9c'; g.beginPath(); g.arc(x, y + 1 * s, 2.8 * s, 0, TAU); g.fill(); }

  // evening: a lamp stands close by, and its light falls on the comb. A picture to lay over everything, mostly see-through
  function shade(L, dpr) { const c = document.createElement('canvas'); c.width = Math.round(L.w * dpr); c.height = Math.round(L.h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); const k = g.createRadialGradient(L.w * 0.46, L.h * 0.55, L.h * 0.12, L.w * 0.48, L.h * 0.52, Math.max(L.w * 0.72, L.h * 0.8)); for (const [t, q] of [[0, '150,70,0,.1'], [0.4, '44,18,0,.3'], [0.72, '14,8,10,.56'], [1, '3,4,18,.76']]) k.addColorStop(t, `rgba(${q})`); g.fillStyle = k; g.fillRect(0, 0, L.w, L.h); return c; }

  // its picture in the case: the open lid, the bird before it, and the ends of a few teeth. t: seconds under the hand
  function icon(g, w, h, t) {
    const s = h / 155, cx = w * 0.47, oy = h * 0.66, rx = 70 * s, ry = 20 * s, n = 7, cw = w / n, q = t * 2.6, order = [1, 3, 2, 4, 5, 4, 3, 1], i = Math.floor(q) % order.length, f = q % 1, on = t > 0 ? order[i] : -1;
    g.save(); round(g, 0, 0, w, h, 8); g.clip(); g.beginPath(); g.rect(0, 0, w, h); G.wood(g, 0, 0, w, h, [21, 47, 25], 'icon', 1); g.strokeStyle = '#dcb983'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 7 * s); g.lineTo(w, 7 * s); g.stroke();
    picture(g, cx, oy - ry - 30 * s, rx * 0.98, 33 * s, SKIES[2], 'icon'); g.fillStyle = 'rgba(12,4,0,.5)'; g.beginPath(); g.ellipse(cx + 2, oy + 3, rx * 1.08, ry * 1.18, 0, 0, TAU); g.fill(); g.fillStyle = brass(g, oy - ry * 1.14, oy + ry * 1.14); g.beginPath(); g.ellipse(cx, oy, rx * 1.07, ry * 1.17, 0, 0, TAU); g.fill(); g.fillStyle = '#37100f'; g.beginPath(); g.ellipse(cx, oy, rx, ry, 0, 0, TAU); g.fill();
    for (let k = 0; k < n; k++) { const c = DOTS[k], e = on === k ? 1 - f : 0, x = k * cw + 2, y = h * 0.855 - e * 2; g.fillStyle = '#1d1008'; g.fillRect(k * cw, h * 0.85, cw, h); const z = g.createLinearGradient(0, y, 0, h); z.addColorStop(0, '#eef3f6'); z.addColorStop(1, '#9eabb4'); g.fillStyle = z; g.fillRect(x, y, cw - 4, h); if (e) { g.fillStyle = hsl(c, 8, 0.85 * e); g.fillRect(x, y, cw - 4, h); } g.fillStyle = '#d9b25c'; g.beginPath(); g.arc(x + cw / 2 - 2, h * 0.94, 6.4 * s, 0, TAU); g.fill(); g.fillStyle = hsl(c, 4 + 14 * e); g.beginPath(); g.arc(x + cw / 2 - 2, h * 0.94, 5.2 * s, 0, TAU); g.fill(); }
    bird(g, cx - 4 * s, oy + ry * 0.2, 1.02 * s, { face: on >= 0 && on < 3 ? -1 : 1, open: t > 0 ? 1 - f : 0.85, flap: 0, head: t > 0 ? -0.08 - on * 0.04 : -0.14, up: 1, blink: 0, coat: 0 }); g.restore();
  }

  window.Birdbox = { icon, layout, toothAt, bed, rounds, pins, wheels, hood, comb, lights, birdIn, bird, dish, berryAt, cherry, key, shade, resting, dot, hsl, COATS, round };
})();
