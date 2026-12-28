/* Guests — twelve animals, head and shoulders, drawn at any size. draw(g, id, x, y, s, m): x, y is the middle of
   the face, s half its width; m = { mood: -1 cross to 1 pleased, look: [x, y] each -1 to 1, shut: 0 or 1, t }.
   Exposes window.Guests. */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const el = (g, x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry == null ? rx : ry, a, 0, TAU); };
  const both = f => { f(-1); f(1); };
  const paint = (g, fill, line, w) => { if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } };
  function path(g, p, close = true) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); if (close) g.closePath(); }
  // shoulders in a jacket of some colour, and something at the neck
  function body(g, s, w, color, line, extra, ec) {
    path(g, [-s * 1.02, s * 1.62, -s * 1, s * 0.86, -s * 0.34, s * 0.78, 0, s * 0.72, s * 0.34, s * 0.78, s * 1, s * 0.86, s * 1.02, s * 1.62]); paint(g, color, line, w);
    if (extra === 'bow') { both(d => { path(g, [0, s * 0.98, d * s * 0.2, s * 0.78, d * s * 0.36, s * 0.82, d * s * 0.4, s * 0.98, d * s * 0.36, s * 1.16, d * s * 0.2, s * 1.18, 0, s * 0.98]); paint(g, ec, line, w * 0.8); }); el(g, 0, s * 0.98, s * 0.08); paint(g, ec, line, w * 0.8); }
    else if (extra === 'scarf') { g.beginPath(); g.roundRect(-s * 0.62, s * 0.74, s * 1.24, s * 0.3, s * 0.15); paint(g, ec, line, w * 0.8); g.beginPath(); g.roundRect(s * 0.12, s * 0.9, s * 0.28, s * 0.62, s * 0.08); paint(g, ec, line, w * 0.8); }
    else if (extra === 'collar') { both(d => { path(g, [0, s * 0.84, d * s * 0.2, s * 0.76, d * s * 0.5, s * 0.8, d * s * 0.46, s * 1.02, d * s * 0.3, s * 1.2, d * s * 0.12, s * 1.06, 0, s * 0.84]); paint(g, ec, line, w * 0.8); }); }
    else if (extra === 'pearls') { for (let i = -4; i <= 4; i++) { el(g, i * s * 0.13, s * (1.12 - 0.013 * i * i), s * 0.075); paint(g, ec, line, w * 0.5); } }
  }
  const NIGHT = '#241c18';
  // eyes with something going on in them; brows only when cross
  function eyes(g, s, m, x, y, r, o = {}) {
    const lx = (m.look ? m.look[0] : 0) * r * 0.34, ly = (m.look ? m.look[1] : 0) * r * 0.3, c = o.c || NIGHT;
    both(d => {
      if (m.shut || m.mood > 0.8 && !o.round) { g.strokeStyle = c; g.lineWidth = Math.max(1, r * 0.42); g.lineCap = 'round'; g.beginPath(); if (m.shut && m.mood <= 0.8) { g.moveTo(d * x - r * 0.8, y); g.lineTo(d * x + r * 0.8, y); } else g.arc(d * x, y + r * 0.45, r * 0.85, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.lineCap = 'butt'; }
      else if (o.white) { el(g, d * x, y, r); paint(g, o.white, o.line, o.w || 1); el(g, d * x + lx, y + ly, r * (o.p || 0.52)); paint(g, c); el(g, d * x + lx - r * 0.16, y + ly - r * 0.2, r * 0.15); paint(g, '#fff'); }
      else { el(g, d * x + lx * 0.6, y + ly * 0.6, r * 0.72, r * 0.86); paint(g, c); el(g, d * x + lx * 0.6 - r * 0.2, y + ly * 0.6 - r * 0.32, r * 0.24); paint(g, '#fff'); }
      if (m.mood < -0.3) { g.strokeStyle = c; g.lineWidth = Math.max(1, r * 0.36); g.lineCap = 'round'; g.beginPath(); g.moveTo(d * (x - r * 0.95), y - r * (o.white ? 1.02 : 0.95)); g.lineTo(d * (x + r * 0.85), y - r * (o.white ? 1.62 : 1.5)); g.stroke(); g.lineCap = 'butt'; }
    });
  }
  function mouth(g, s, m, y, w, c = NIGHT, up = 1) { const k = (m.mood == null ? 0.25 : m.mood) * s * 0.17 * up; g.strokeStyle = c; g.lineWidth = Math.max(1, s * 0.055); g.lineCap = 'round'; g.beginPath(); g.moveTo(-w, y - k * 0.4); g.quadraticCurveTo(0, y + k * 1.4, w, y - k * 0.4); g.stroke(); g.lineCap = 'butt'; }
  // the two little curves under a nose
  function snout(g, s, m, y, c = NIGHT) { const k = m.mood == null ? 0.25 : m.mood; g.strokeStyle = c; g.lineWidth = Math.max(1, s * 0.05); g.lineCap = 'round'; both(d => { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(d * s * 0.06, y + s * (0.1 + 0.05 * k), d * s * 0.2, y + s * (0.07 - 0.09 * k)); g.stroke(); }); g.lineCap = 'butt'; }
  const cheeks = (g, s, x, y, c) => both(d => { el(g, d * x, y, s * 0.13, s * 0.1); paint(g, c); });

  const G = {
    cat: { name: 'cat', color: '#8e8780', draw(g, s, m, w) {
      body(g, s, w, '#c8452c', '#7d2817', 'bow', '#f2d06b'); both(d => { path(g, [d * s * 0.92, -s * 0.2, d * s * 0.96, -s * 0.8, d * s * 0.76, -s * 1.12, d * s * 0.4, -s * 0.9, d * s * 0.2, -s * 0.62]); paint(g, '#8e8780', '#4f4943', w); path(g, [d * s * 0.76, -s * 0.5, d * s * 0.82, -s * 0.8, d * s * 0.71, -s * 0.94, d * s * 0.52, -s * 0.82, d * s * 0.42, -s * 0.66]); paint(g, '#e0a3a0'); });
      el(g, 0, 0, s, s * 0.84); paint(g, '#8e8780', '#4f4943', w); g.strokeStyle = '#6c655e'; g.lineWidth = s * 0.09; g.lineCap = 'round'; for (const x of [-0.2, 0, 0.2]) { g.beginPath(); g.moveTo(x * s, -s * 0.76); g.lineTo(x * s * 0.8, -s * (x ? 0.5 : 0.42)); g.stroke(); } both(d => { for (const y of [-0.02, 0.2]) { g.beginPath(); g.moveTo(d * s * 0.95, y * s); g.lineTo(d * s * 0.76, y * s + s * 0.03); g.stroke(); } }); g.lineCap = 'butt';
      el(g, 0, s * 0.38, s * 0.4, s * 0.28); paint(g, '#c9c2ba'); eyes(g, s, m, s * 0.42, -s * 0.04, s * 0.2, { white: '#d9e58c', line: '#4f4943', w: w * 0.7, p: 0.5 }); path(g, [0, s * 0.33, -s * 0.12, s * 0.24, -s * 0.09, s * 0.21, 0, s * 0.18, s * 0.09, s * 0.21, s * 0.12, s * 0.24, 0, s * 0.33]); paint(g, '#d97f7c'); snout(g, s, m, s * 0.33);
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(0.6, s * 0.03); both(d => { for (const k of [-1, 1]) { g.beginPath(); g.moveTo(d * s * 0.42, s * (0.36 + 0.06 * k)); g.lineTo(d * s * 1.02, s * (0.34 + 0.14 * k)); g.stroke(); } });
    } },
    frog: { name: 'frog', color: '#86c04a', draw(g, s, m, w) {
      body(g, s, w, '#3e6fa8', '#1f3d63', 'collar', '#f3ead6'); both(d => { el(g, d * s * 0.52, -s * 0.52, s * 0.36); paint(g, '#8ccb4e', '#3f6d22', w); }); el(g, 0, s * 0.08, s, s * 0.72); paint(g, '#8ccb4e', '#3f6d22', w); g.fillStyle = '#8ccb4e'; el(g, 0, -s * 0.28, s * 0.62, s * 0.3); g.fill();
      el(g, 0, s * 0.48, s * 0.62, s * 0.26); paint(g, 'rgba(238,246,186,0.75)'); eyes(g, s, m, s * 0.52, -s * 0.54, s * 0.25, { white: '#fbf4c6', line: '#3f6d22', w: w * 0.6 }); both(d => { el(g, d * s * 0.09, -s * 0.02, s * 0.035); paint(g, '#3f6d22'); }); cheeks(g, s, s * 0.7, s * 0.22, 'rgba(240,130,110,0.5)'); mouth(g, s, m, s * 0.3, s * 0.52, '#33591b', 1.3);
    } },
    snail: { name: 'snail', color: '#d8b98a', draw(g, s, m, w) {
      const X = s * 0.36; el(g, X, s * 0.02, s * 0.86, s * 0.82); paint(g, '#c06a4e', '#6b2f1e', w); g.strokeStyle = '#6b2f1e'; g.lineWidth = w * 1.2; g.beginPath(); for (let i = 0; i <= 46; i++) { const a = i / 46 * TAU * 1.9 + 2.4, r = s * 0.78 * (1 - i / 50); g[i ? 'lineTo' : 'moveTo'](X + Math.cos(a) * r, s * 0.02 + Math.sin(a) * r * 0.95); } g.stroke(); el(g, X - s * 0.1, -s * 0.42, s * 0.3, s * 0.13, -0.3); paint(g, 'rgba(255,225,190,0.35)');
      path(g, [-s * 0.98, s * 1.62, -s * 1.04, s * 0.7, -s * 0.84, s * 0.1, -s * 0.72, -s * 0.22, -s * 0.4, -s * 0.2, -s * 0.04, -s * 0.16, 0, s * 0.2, s * 0.1, s * 0.7, s * 0.72, s * 0.86, s * 1.1, s * 1, s * 1.12, s * 1.62]); paint(g, '#e0c293', '#8a6a3c', w);
      const sway = m.t ? Math.sin(m.t * 1.3) * s * 0.03 : 0; both(d => { g.strokeStyle = '#8a6a3c'; g.lineWidth = s * 0.17 + w; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.44 + d * s * 0.17, -s * 0.12); g.lineTo(-s * 0.44 + d * s * 0.34 + sway, -s * 0.78); g.stroke(); g.strokeStyle = '#e0c293'; g.lineWidth = s * 0.17 - w; g.stroke(); g.lineCap = 'butt'; }); g.save(); g.translate(-s * 0.44 + sway, 0); eyes(g, s, m, s * 0.35, -s * 0.86, s * 0.2, { white: '#fffdf4', line: '#8a6a3c', w: w * 0.7 }); g.restore();
      g.save(); g.translate(-s * 0.46, 0); mouth(g, s, m, s * 0.26, s * 0.2, '#6d4f28'); cheeks(g, s, s * 0.27, s * 0.12, 'rgba(230,130,110,0.4)'); g.restore(); g.beginPath(); g.roundRect(-s * 0.98, s * 0.66, s * 1.12, s * 0.26, s * 0.13); paint(g, '#4f9a8f', '#235049', w * 0.8);
    } },
    fish: { name: 'fish', color: '#f08a3c', draw(g, s, m, w) {
      const R = s * 1.04, y0 = s * 0.42; g.save(); el(g, 0, y0, R, R * 0.98); g.clip(); g.fillStyle = 'rgba(214,238,246,0.55)'; g.fillRect(-R, y0 - R, 2 * R, 2 * R); const b = g.createLinearGradient(0, -s * 0.2, 0, s * 1.5); b.addColorStop(0, '#8fd0e6'); b.addColorStop(1, '#4b9dc0'); g.fillStyle = b; g.fillRect(-R, y0 - R * 0.62, 2 * R, 2 * R); g.fillStyle = 'rgba(255,255,255,0.5)'; el(g, 0, y0 - R * 0.62, R * 0.79, s * 0.08); g.fill(); g.fillStyle = '#d9b877'; el(g, 0, y0 + R * 1.02, R * 0.9, s * 0.28); g.fill();
      const f = m.t ? Math.sin(m.t * 3) : 0, y = s * 0.4 + (m.t ? Math.sin(m.t * 1.1) * s * 0.03 : 0); path(g, [s * 0.4, y, s * 0.7, y - s * 0.44, s * 0.88 + f * s * 0.03, y - s * 0.4, s * 0.78, y, s * 0.9 - f * s * 0.03, y + s * 0.42, s * 0.7, y + s * 0.42, s * 0.4, y]); paint(g, '#f6b04f', '#a8481a', w * 0.8); path(g, [-s * 0.2, y - s * 0.32, s * 0.02, y - s * 0.74, s * 0.34, y - s * 0.56, s * 0.34, y - s * 0.36, s * 0.36, y - s * 0.18]); paint(g, '#f6b04f', '#a8481a', w * 0.8);
      el(g, -s * 0.08, y, s * 0.6, s * 0.43); paint(g, '#f08a3c', '#a8481a', w); el(g, -s * 0.1, y + s * 0.2, s * 0.42, s * 0.18); paint(g, 'rgba(255,232,190,0.7)'); path(g, [s * 0.04, y + s * 0.06, s * 0.3, y + s * 0.04, s * 0.32, y + s * 0.26 + f * s * 0.03, s * 0.12, y + s * 0.24, s * 0.04, y + s * 0.06]); paint(g, '#f6b04f', '#a8481a', w * 0.7);
      g.save(); g.translate(-s * 0.34, y - s * 0.08); const lk = m.look || [0, 0]; if (m.shut) { g.strokeStyle = NIGHT; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(-s * 0.13, 0); g.lineTo(s * 0.13, 0); g.stroke(); } else { el(g, 0, 0, s * 0.17); paint(g, '#fff', '#a8481a', w * 0.6); el(g, lk[0] * s * 0.06, lk[1] * s * 0.05, s * 0.09); paint(g, NIGHT); } if (m.mood < -0.3) { g.strokeStyle = NIGHT; g.lineWidth = s * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.2, -s * 0.13); g.lineTo(s * 0.2, -s * 0.27); g.stroke(); g.lineCap = 'butt'; } g.restore();
      g.save(); g.translate(-s * 0.54, y + s * 0.16); g.rotate(-0.25); mouth(g, s * 0.8, m, 0, s * 0.13, '#8b3410'); g.restore(); if (m.t) for (let i = 0; i < 3; i++) { const q = (m.t * 0.3 + i / 3) % 1; el(g, -s * 0.66 + Math.sin(q * 9 + i) * s * 0.04, y + s * 0.05 - q * s * 0.62, s * (0.03 + 0.02 * i)); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(0.6, s * 0.025); g.stroke(); }
      g.restore(); el(g, 0, y0, R, R * 0.98); g.strokeStyle = 'rgba(60,110,130,0.75)'; g.lineWidth = w; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.45)'; el(g, -s * 0.62, s * 0.02, s * 0.1, s * 0.26, 0.6); g.fill(); g.beginPath(); g.roundRect(-s * 0.58, y0 - R * 1.02, s * 1.16, s * 0.13, s * 0.06); paint(g, 'rgba(214,238,246,0.95)', 'rgba(60,110,130,0.8)', w * 0.8);
    } },
    owl: { name: 'owl', color: '#8a5a35', draw(g, s, m, w) {
      body(g, s, w, '#5c7a3d', '#334621', 'scarf', '#e2b04a'); both(d => { path(g, [d * s * 0.3, -s * 0.74, d * s * 0.72, -s * 1.22, d * s * 0.98, -s * 1.12, d * s * 1.02, -s * 0.8, d * s * 0.84, -s * 0.42]); paint(g, '#7a4d2b', '#472a14', w); }); el(g, 0, 0, s * 0.98, s * 0.92); paint(g, '#96643c', '#472a14', w); path(g, [0, -s * 0.5, -s * 0.2, -s * 0.86, -s * 0.56, -s * 0.8, 0, -s * 0.84, s * 0.56, -s * 0.8, s * 0.2, -s * 0.86, 0, -s * 0.5]); paint(g, '#7a4d2b');
      both(d => { el(g, d * s * 0.42, s * 0.02, s * 0.46, s * 0.5); paint(g, '#ecd3a6'); }); eyes(g, s, m, s * 0.4, -s * 0.02, s * 0.31, { white: '#f7c948', line: '#6b3f12', w: w * 0.8, p: 0.56, round: true }); if (m.mood > 0.8) both(d => { g.strokeStyle = '#472a14'; g.lineWidth = s * 0.06; g.beginPath(); g.arc(d * s * 0.4, s * 0.02, s * 0.33, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }); path(g, [0, s * 0.52, -s * 0.16, s * 0.3, -s * 0.1, s * 0.2, 0, s * 0.14, s * 0.1, s * 0.2, s * 0.16, s * 0.3, 0, s * 0.52]); paint(g, '#e79a2e', '#8b5412', w * 0.7);
    } },
    fox: { name: 'fox', color: '#dd6b2a', draw(g, s, m, w) {
      body(g, s, w, '#2f5d57', '#16332f', 'collar', '#f3ead6'); both(d => { path(g, [d * s * 0.24, -s * 0.56, d * s * 0.5, -s * 1.06, d * s * 0.86, -s * 1.24, d * s * 1.06, -s * 0.84, d * s * 0.96, -s * 0.14]); paint(g, '#dd6b2a', '#7f3410', w); path(g, [d * s * 0.52, -s * 0.62, d * s * 0.62, -s * 0.92, d * s * 0.82, -s * 1.04, d * s * 0.94, -s * 0.78, d * s * 0.86, -s * 0.42]); paint(g, '#4a2412'); });
      path(g, [-s * 1.04, s * 0.02, -s * 0.94, -s * 0.76, 0, -s * 0.78, s * 0.94, -s * 0.76, s * 1.04, s * 0.02, s * 0.76, s * 0.6, 0, s * 0.82, -s * 0.76, s * 0.6, -s * 1.04, s * 0.02]); paint(g, '#dd6b2a', '#7f3410', w); both(d => { path(g, [d * s * 1, s * 0.04, d * s * 0.6, -s * 0.02, d * s * 0.3, s * 0.2, d * s * 0.16, s * 0.42, 0, s * 0.44, 0, s * 0.8, 0, s * 0.8, d * s * 0.74, s * 0.58, d * s * 1, s * 0.04]); paint(g, '#fbf0df'); });
      eyes(g, s, m, s * 0.4, -s * 0.1, s * 0.17, {}); el(g, 0, s * 0.42, s * 0.15, s * 0.11); paint(g, NIGHT); snout(g, s, m, s * 0.52);
    } },
    hedgehog: { name: 'hedgehog', color: '#6b4a34', draw(g, s, m, w) {
      body(g, s, w, '#8f5aa0', '#4c2c57', 'bow', '#f3ead6'); g.beginPath(); for (let i = 0; i <= 26; i++) { const a = Math.PI * (0.86 + i / 26 * 1.28), r = s * (i % 2 ? 1.2 : 0.96), x = Math.cos(a) * r, y = Math.sin(a) * r * 0.98 + s * 0.06; g[i ? 'lineTo' : 'moveTo'](x, y); } g.quadraticCurveTo(s * 0.6, s * 0.9, 0, s * 0.8); g.quadraticCurveTo(-s * 0.6, s * 0.9, -s * 1.08, s * 0.46); g.closePath(); g.lineJoin = 'round'; paint(g, '#6b4a34', '#38230f', w);
      g.strokeStyle = '#8d6a4e'; g.lineWidth = s * 0.05; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = Math.PI * (1.06 + i / 8 * 0.88); g.beginPath(); g.moveTo(Math.cos(a) * s * 0.78, Math.sin(a) * s * 0.78); g.lineTo(Math.cos(a) * s * 0.94, Math.sin(a) * s * 0.94); g.stroke(); } g.lineCap = 'butt'; both(d => { el(g, d * s * 0.62, -s * 0.36, s * 0.19); paint(g, '#c79a70', '#7a5230', w * 0.8); });
      path(g, [0, -s * 0.34, s * 0.3, -s * 0.62, s * 0.66, -s * 0.36, s * 0.96, s * 0.1, s * 0.66, s * 0.5, s * 0.36, s * 0.84, 0, s * 0.84, -s * 0.36, s * 0.84, -s * 0.66, s * 0.5, -s * 0.96, s * 0.1, -s * 0.66, -s * 0.36, -s * 0.3, -s * 0.62, 0, -s * 0.34]); paint(g, '#eccfa4', '#a5804f', w * 0.6); eyes(g, s, m, s * 0.34, s * 0.04, s * 0.16, {}); el(g, 0, s * 0.32, s * 0.15, s * 0.12); paint(g, NIGHT); el(g, -s * 0.05, s * 0.28, s * 0.04); paint(g, '#fff'); snout(g, s, m, s * 0.44); cheeks(g, s, s * 0.48, s * 0.34, 'rgba(230,130,110,0.45)');
    } },
    rabbit: { name: 'rabbit', color: '#f3ece2', draw(g, s, m, w) {
      body(g, s, w, '#d9869b', '#8a4256', 'collar', '#fffaf2'); const flop = m.t ? Math.sin(m.t * 0.9) * 0.05 : 0; both(d => { g.save(); g.translate(d * s * 0.36, -s * 0.5); g.rotate(d * (0.14 + (m.mood < -0.3 ? 0.5 : 0)) + flop * d); el(g, 0, -s * 0.62, s * 0.23, s * 0.72); paint(g, '#f3ece2', '#9c8f80', w); el(g, 0, -s * 0.56, s * 0.11, s * 0.52); paint(g, '#eeb4b4'); g.restore(); });
      el(g, 0, s * 0.06, s * 0.92, s * 0.8); paint(g, '#f3ece2', '#9c8f80', w); eyes(g, s, m, s * 0.42, -s * 0.06, s * 0.19, {}); both(d => { el(g, d * s * 0.17, s * 0.42, s * 0.23, s * 0.18); paint(g, '#fffdf8'); }); path(g, [0, s * 0.36, -s * 0.12, s * 0.26, -s * 0.08, s * 0.23, 0, s * 0.2, s * 0.08, s * 0.23, s * 0.12, s * 0.26, 0, s * 0.36]); paint(g, '#dc8088'); if (m.mood >= -0.3) { g.beginPath(); g.roundRect(-s * 0.1, s * 0.48, s * 0.2, s * 0.2, s * 0.04); paint(g, '#fff', '#9c8f80', w * 0.6); g.beginPath(); g.moveTo(0, s * 0.5); g.lineTo(0, s * 0.68); g.stroke(); } snout(g, s, m, s * 0.36, '#7a6a5c'); cheeks(g, s, s * 0.62, s * 0.26, 'rgba(235,140,140,0.4)');
    } },
    mouse: { name: 'mouse', color: '#b5abc4', draw(g, s, m, w) {
      body(g, s * 0.94, w, '#e0a63a', '#8a5f16', 'scarf', '#c8452c'); both(d => { el(g, d * s * 0.76, -s * 0.56, s * 0.5); paint(g, '#b5abc4', '#665c78', w); el(g, d * s * 0.76, -s * 0.54, s * 0.32); paint(g, '#ecb9c3'); }); path(g, [-s * 0.86, -s * 0.06, -s * 0.78, -s * 0.74, 0, -s * 0.74, s * 0.78, -s * 0.74, s * 0.86, -s * 0.06, s * 0.62, s * 0.66, 0, s * 0.78, -s * 0.62, s * 0.66, -s * 0.86, -s * 0.06]); paint(g, '#b5abc4', '#665c78', w);
      eyes(g, s, m, s * 0.36, -s * 0.06, s * 0.2, {}); el(g, 0, s * 0.42, s * 0.11, s * 0.09); paint(g, '#d9707f'); snout(g, s, m, s * 0.5, '#4a4258'); g.strokeStyle = 'rgba(80,70,95,0.75)'; g.lineWidth = Math.max(0.6, s * 0.028); both(d => { for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(d * s * 0.26, s * (0.42 + 0.05 * k)); g.lineTo(d * s * 0.84, s * (0.4 + 0.14 * k)); g.stroke(); } });
    } },
    bear: { name: 'bear', color: '#5d3a22', draw(g, s, m, w) {
      body(g, s * 1.04, w, '#a63c32', '#5c1b15', 'collar', '#e8d9c2'); both(d => { el(g, d * s * 0.72, -s * 0.66, s * 0.32); paint(g, '#6a4328', '#321c0d', w); el(g, d * s * 0.72, -s * 0.64, s * 0.17); paint(g, '#b98a62'); }); el(g, 0, 0, s * 1.02, s * 0.9); paint(g, '#6a4328', '#321c0d', w); el(g, 0, s * 0.36, s * 0.5, s * 0.4); paint(g, '#d3a97c'); eyes(g, s, m, s * 0.4, -s * 0.12, s * 0.16, { c: '#170d06' }); el(g, 0, s * 0.2, s * 0.2, s * 0.14); paint(g, '#170d06'); el(g, -s * 0.07, s * 0.15, s * 0.05, s * 0.035); paint(g, 'rgba(255,255,255,0.8)'); snout(g, s, m, s * 0.36, '#3a2010');
    } },
    duck: { name: 'duck', color: '#f4cf4e', draw(g, s, m, w) {
      body(g, s, w, '#4a86b8', '#224a6b', 'pearls', '#fffdf6'); path(g, [-s * 0.06, -s * 0.8, -s * 0.24, -s * 1.12, -s * 0.02, -s * 1.2, -s * 0.02, -s * 1.02, s * 0.2, -s * 1.18, s * 0.26, -s * 0.94, s * 0.12, -s * 0.78]); paint(g, '#f4cf4e', '#a57c14', w); el(g, 0, 0, s * 0.92, s * 0.86); paint(g, '#f4cf4e', '#a57c14', w); eyes(g, s, m, s * 0.44, -s * 0.16, s * 0.19, {}); cheeks(g, s, s * 0.68, s * 0.14, 'rgba(240,140,70,0.45)');
      const k = (m.mood == null ? 0.25 : m.mood) * s * 0.08; path(g, [-s * 0.5, s * 0.28 - k, -s * 0.34, s * 0.04, 0, s * 0.06, s * 0.34, s * 0.04, s * 0.5, s * 0.28 - k, s * 0.42, s * 0.56, 0, s * 0.56, -s * 0.42, s * 0.56, -s * 0.5, s * 0.28 - k]); paint(g, '#ef8a2b', '#9a4a0c', w * 0.8); g.beginPath(); g.moveTo(-s * 0.48, s * 0.29 - k); g.quadraticCurveTo(0, s * 0.32 + k * 1.6, s * 0.48, s * 0.29 - k); g.strokeStyle = '#9a4a0c'; g.lineWidth = w * 0.8; g.stroke(); both(d => { el(g, d * s * 0.09, s * 0.15, s * 0.03); paint(g, '#9a4a0c'); });
    } },
    mole: { name: 'mole', color: '#4b4658', draw(g, s, m, w) {
      body(g, s, w, '#d8c7a2', '#83704a', 'bow', '#3e6fa8'); el(g, 0, 0, s * 0.94, s * 0.9); paint(g, '#544e63', '#242030', w); el(g, 0, s * 0.42, s * 0.42, s * 0.34); paint(g, '#7b738c'); const lk = m.look || [0, 0]; both(d => { el(g, d * s * 0.4, -s * 0.12, s * 0.3); paint(g, 'rgba(224,240,246,0.92)', '#c99a48', w * 1.2); if (m.shut || m.mood > 0.8) { g.strokeStyle = NIGHT; g.lineWidth = s * 0.06; g.beginPath(); if (m.mood > 0.8) g.arc(d * s * 0.4, -s * 0.06, s * 0.13, Math.PI * 1.1, Math.PI * 1.9); else { g.moveTo(d * s * 0.4 - s * 0.12, -s * 0.12); g.lineTo(d * s * 0.4 + s * 0.12, -s * 0.12); } g.stroke(); } else { el(g, d * s * 0.4 + lk[0] * s * 0.1, -s * 0.12 + lk[1] * s * 0.08, s * 0.09); paint(g, NIGHT); } if (m.mood < -0.3) { g.strokeStyle = '#1a1622'; g.lineWidth = s * 0.08; g.lineCap = 'round'; g.beginPath(); g.moveTo(d * s * 0.16, -s * 0.44); g.lineTo(d * s * 0.62, -s * 0.6); g.stroke(); g.lineCap = 'butt'; } });
      g.beginPath(); g.moveTo(-s * 0.1, -s * 0.14); g.quadraticCurveTo(0, -s * 0.2, s * 0.1, -s * 0.14); g.strokeStyle = '#c99a48'; g.lineWidth = w * 1.2; g.stroke(); el(g, 0, s * 0.3, s * 0.18, s * 0.14); paint(g, '#eb8f9c', '#a34d5c', w * 0.6); snout(g, s, m, s * 0.46, '#1a1622');
    } },
  };

  window.Guests = {
    ids: Object.keys(G), of: G,
    draw(g, id, x, y, s, m) { g.save(); g.translate(x, y); g.lineJoin = 'round'; G[id].draw(g, s, m || {}, Math.max(0.9, s * 0.055)); g.restore(); },
  };
})();
