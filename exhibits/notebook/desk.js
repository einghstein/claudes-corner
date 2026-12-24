/* The desk the notebook lies on, seen from above: boards with grain and a few knots, under a
   lamp at night and a window by day. Exposes window.Desk = { draw(canvas) }. */
(function () {
  'use strict';
  const C = window.Corner;
  function draw(canvas) {
    const dark = C.theme() === 'dark', w = innerWidth, h = innerHeight, k = Math.min(1.5, devicePixelRatio || 1), r = C.rng('desk');
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    const c = window.Pencil.on(canvas); c.setTransform(k, 0, 0, k, 0, 0);
    const wood = dark ? ['#4a3222', '#432c1e', '#503625', '#472f20'] : ['#c39664', '#bb8d5b', '#cb9f6d', '#c09260'], line = dark ? '18,9,3' : '104,62,26', glint = dark ? '255,214,160' : '255,240,210';
    let y = -r.float(10, 70), n = 0;
    while (y < h) {
      const bh = r.float(116, 168), seed = r.float(0, 900), lean = r.float(-0.012, 0.012);
      c.save(); c.beginPath(); c.rect(0, y, w, bh); c.clip();
      c.fillStyle = wood[n % 4]; c.fillRect(0, y, w, bh);
      // knots push the grain apart around them
      const knots = Array.from({ length: r.chance(0.6) ? r.int(1, 1 + Math.round(w / 900)) : 0 }, () => ({ x: r.float(0, w), y: y + r.float(0.2, 0.8) * bh, s: r.float(9, 20) }));
      for (let gy = y - 20; gy < y + bh + 20; gy += r.float(1.7, 4.4)) {
        c.beginPath();
        for (let x = -10; x <= w + 14; x += 14) {
          let v = gy + Math.sin(x * 0.0021 + seed) * 11 + Math.sin(x * 0.0063 + seed * 2 + gy * 0.013) * 3.4 + x * lean;
          for (const q of knots) { const dx = (x - q.x) / (q.s * 3.4), d = v - q.y; v += (d >= 0 ? 1 : -1) * q.s * 1.15 * Math.exp(-dx * dx) * Math.exp(-Math.abs(d) / (q.s * 2.4)); }
          if (x < 0) c.moveTo(x, v); else c.lineTo(x, v);
        }
        c.strokeStyle = `rgba(${line},${r.float(0.04, dark ? 0.3 : 0.17)})`; c.lineWidth = r.float(0.5, 1.9); c.stroke();
      }
      for (const q of knots) { const g = c.createRadialGradient(q.x, q.y, 1, q.x, q.y, q.s); g.addColorStop(0, `rgba(${line},0.75)`); g.addColorStop(0.6, `rgba(${line},0.42)`); g.addColorStop(1, `rgba(${line},0)`); c.fillStyle = g; c.beginPath(); c.ellipse(q.x, q.y, q.s * 1.5, q.s * 0.8, 0, 0, 7); c.fill(); }
      c.fillStyle = `rgba(${line},${dark ? 0.8 : 0.5})`; c.fillRect(0, y + bh - 2, w, 2); c.fillStyle = `rgba(${glint},${dark ? 0.09 : 0.3})`; c.fillRect(0, y, w, 1.2);
      c.restore(); y += bh; n++;
    }
    if (dark) {
      // a lamp above and to the left
      const x = w * 0.42, y0 = h * 0.3, R = Math.max(w, h) * 0.78, g = c.createRadialGradient(x, y0, R * 0.06, x, y0, R);
      g.addColorStop(0, 'rgba(255,196,118,0.36)'); g.addColorStop(0.4, 'rgba(210,130,60,0.12)'); g.addColorStop(0.75, 'rgba(12,7,4,0.42)'); g.addColorStop(1, 'rgba(6,4,3,0.78)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    } else {
      // the window's light, with its bars
      c.save(); c.globalCompositeOperation = 'soft-light'; c.filter = 'blur(9px)'; c.fillStyle = 'rgba(255,252,236,0.85)';
      const s = Math.max(w, h * 1.4) / 10; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = w * 0.05 + i * s * 2.5 + j * s * 1.5, y0 = -h * 0.12 + j * h * 0.62; c.beginPath(); c.moveTo(x, y0); c.lineTo(x + s * 2.2, y0); c.lineTo(x + s * 3.5, y0 + h * 0.56); c.lineTo(x + s * 1.3, y0 + h * 0.56); c.fill(); }
      c.restore();
      const g = c.createRadialGradient(w * 0.4, h * 0.3, h * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.8); g.addColorStop(0, 'rgba(90,50,20,0)'); g.addColorStop(1, 'rgba(70,38,14,0.34)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
  }
  const MUG = `<svg viewBox="0 0 150 130" width="150" height="130" aria-hidden="true"><defs>
    <radialGradient id="mug-c" cx=".4" cy=".35"><stop offset="0" stop-color="#7a4a26"/><stop offset=".7" stop-color="#4a2a14"/><stop offset="1" stop-color="#2e180a"/></radialGradient>
    <linearGradient id="mug-w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f8f88"/><stop offset="1" stop-color="#17524d"/></linearGradient></defs>
    <ellipse cx="72" cy="72" rx="58" ry="55" fill="#000" opacity=".3"/>
    <path d="M100 52c22-9 40 1 41 16s-19 22-39 13l3-9c13 6 25 3 25-5s-13-11-27-6z" fill="#1c5f59"/>
    <circle cx="62" cy="62" r="52" fill="url(#mug-w)"/><circle cx="62" cy="62" r="45" fill="#123f3b"/><circle cx="62" cy="63" r="42" fill="url(#mug-c)"/>
    <path d="M32 45a38 38 0 0 1 32-20" fill="none" stroke="#d9a86a" stroke-width="3" stroke-linecap="round" opacity=".55"/><path d="M20 40a48 48 0 0 1 40-27" fill="none" stroke="#bfe6df" stroke-width="2.5" stroke-linecap="round" opacity=".6"/></svg>`;
  const PENCIL = `<svg viewBox="0 0 34 300" width="34" height="300" aria-hidden="true">
    <path d="M9 40h18v212l-9 34-9-34z" fill="#000" opacity=".28" transform="translate(5 5)"/>
    <path d="M7 22h20v14H7z" fill="#d98f86"/><path d="M7 22c0-9 3-13 10-13s10 4 10 13z" fill="#e2a097"/>
    <path d="M7 36h20v16H7z" fill="#c9b27a"/><path d="M7 40h20M7 44h20M7 48h20" stroke="#8d7a48" stroke-width="1.4"/>
    <path d="M7 52h6.6v196H7z" fill="#e0a92e"/><path d="M13.600 52h7v196h-7z" fill="#f2c14b"/><path d="M20.600 52H27v196h-6.400z" fill="#b98216"/>
    <path d="M7 248l3.300-5 3.300 5 3.500-5 3.500 5 3.200-5 3.200 5-10 36z" fill="#ecd0a2"/><path d="M14 273h6l-3 11z" fill="#3a383d"/></svg>`;
  window.Desk = { draw, MUG, PENCIL };
})();
