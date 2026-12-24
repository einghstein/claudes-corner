/* Drawing on the pages. Marks are kept per page as lists of strokes, in units of a 400-wide
   page, so they stay where they were put at any size. Nothing leaves the browser.
   Exposes window.Marks = { sheet(host, key), pick(on), tray, undo, ... }. */
(function () {
  'use strict';
  const C = window.Corner, W = 400;
  const INKS = [['lead', 'Grey'], ['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['orange', 'Orange'], ['violet', 'Purple']];
  const RUBBER = -1, sheets = new Map(), past = [];
  let marks = C.store.get('notebook:marks', {}), ink = 0, picked = false;
  if (!marks || typeof marks !== 'object' || Array.isArray(marks)) marks = {};
  const list = key => (Array.isArray(marks[key]) ? marks[key] : []);
  const save = () => C.store.set('notebook:marks', marks);

  // one stroke: [ink, then x, y, x, y ... in tenths of a unit]
  function lay(P, s, i) {
    const pts = []; for (let k = 1; k + 1 < s.length; k += 2) pts.push([s[k] / 10, s[k + 1] / 10]);
    if (!pts.length) return;
    if (s[0] === RUBBER) {
      const c = P.ctx; c.save(); c.globalCompositeOperation = 'destination-out'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 17; c.strokeStyle = c.fillStyle = 'rgba(0,0,0,0.93)'; c.beginPath();
      if (pts.length < 2) { c.arc(pts[0][0], pts[0][1], 8.5, 0, 7); c.fill(); } else { pts.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
      c.restore(); return;
    }
    const color = (INKS[s[0]] || INKS[0])[0];
    if (pts.length < 2) P.dot(pts[0][0], pts[0][1], 1.5, color, 0.9);
    else P.stroke(pts.length > 2 ? P.through(pts, false, 3) : pts, { w: 2.1, p: 0.86, color, rough: 0, taper: 2.5, key: i + 1 });
  }

  function sheet(host, key) {
    if (sheets.has(key)) return sheets.get(key);
    const canvas = document.createElement('canvas'), ctx = window.Pencil.on(canvas), P = window.Pencil.create(ctx), below = document.createElement('canvas');
    canvas.className = 'marks'; canvas.setAttribute('aria-hidden', 'true'); host.appendChild(canvas);
    let unit = 0, live = null, id = null, raf = 0;
    const set = c => { c.setTransform(unit, 0, 0, unit, 0, 0); };
    function redraw() {
      if (!unit) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); set(ctx); P.begin(unit, 0);
      list(key).forEach((s, i) => lay(P, s, i));
    }
    function keep() { below.width = canvas.width; below.height = canvas.height; window.Pencil.on(below).drawImage(canvas, 0, 0); }
    function frame() { raf = 0; if (!live) return; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(below, 0, 0); set(ctx); P.begin(unit, 0); lay(P, live, list(key).length); }
    C.fitCanvas(canvas, { maxDpr: 2, onResize(w) { unit = w > 4 ? canvas.width / W : 0; redraw(); } });

    const add = e => {
      const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.width * W, n = live.length;
      if (n > 1 && Math.hypot(x - live[n - 2] / 10, y - live[n - 1] / 10) < 1.7) return;
      if (n < 6000) live.push(Math.round(x * 10), Math.round(y * 10));
    };
    canvas.addEventListener('pointerdown', e => {
      if (id != null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      id = e.pointerId; try { canvas.setPointerCapture(id); } catch (x) { /* ignore */ }
      keep(); live = [ink]; add(e); frame(); e.preventDefault(); e.stopPropagation();
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (all.length ? all : [e]).forEach(add);
      if (!raf) raf = requestAnimationFrame(frame);
    });
    const done = e => {
      if (e.pointerId !== id) return;
      id = null; cancelAnimationFrame(raf); raf = 0; const s = live; live = null;
      if (s.length > 2) { marks[key] = list(key).concat([s]); past.push({ key }); if (past.length > 200) past.shift(); save(); }
      redraw(); refresh();
    };
    canvas.addEventListener('pointerup', done); canvas.addEventListener('pointercancel', done);
    const me = { key, canvas, redraw };
    sheets.set(key, me);
    return me;
  }

  // ---- the tray: pencils, rubber, undo
  const tray = document.createElement('div'); tray.id = 'tray'; tray.setAttribute('role', 'group'); tray.setAttribute('aria-label', 'Pencils');
  const btn = (label, html, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; b.title = label; b.setAttribute('aria-label', label); if (cls) b.className = cls; b.addEventListener('click', fn); tray.appendChild(b); return b; };
  const inks = INKS.map(([name, label], i) => { const b = btn(label + ' pencil', '<i></i>', () => { ink = i; refresh(); }, 'ink'); b.style.setProperty('--ink', window.Pencil.COLORS[name]); return b; });
  const rubber = btn('Rubber', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 15.5 13.5 6a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12.3 19H8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m9.5 10 6 6M4 21h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', () => { ink = RUBBER; refresh(); }, 'tool');
  const undoB = btn('Undo', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5 4 9.5 8 14M4.5 9.5H14a5 5 0 0 1 0 10h-3" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>', () => undo(), 'tool');
  const wipeB = btn('Rub it all out', 'Clear', () => wipe(), 'wipe');
  let current = [];                                     // the pages that are open
  function refresh() {
    inks.forEach((b, i) => b.setAttribute('aria-pressed', ink === i)); rubber.setAttribute('aria-pressed', ink === RUBBER);
    undoB.disabled = !past.some(a => current.includes(a.key)); wipeB.disabled = !current.some(k => list(k).length);
  }
  function undo() {
    for (let i = past.length - 1; i >= 0; i--) {
      const a = past[i]; if (!current.includes(a.key)) continue;
      past.splice(i, 1);
      if (a.was) { for (const k in a.was) { marks[k] = a.was[k]; const s = sheets.get(k); if (s) s.redraw(); } } else { marks[a.key] = list(a.key).slice(0, -1); const s = sheets.get(a.key); if (s) s.redraw(); }
      save(); refresh(); return true;
    }
    return false;
  }
  function wipe() {
    const was = {}; for (const k of current) if (list(k).length) { was[k] = list(k); marks[k] = []; const s = sheets.get(k); if (s) s.redraw(); }
    const keys = Object.keys(was); if (!keys.length) return;
    past.push({ key: keys[0], was }); save(); refresh();
  }
  window.Marks = {
    tray, sheet, undo, wipe, refresh, has: key => list(key).length > 0,
    open(keys) { current = keys; refresh(); },
    pick(on) { picked = !!on; document.documentElement.classList.toggle('penning', picked); refresh(); },
    get picked() { return picked; }, set ink(i) { ink = i; refresh(); }, get ink() { return ink; }, get all() { return marks; },
  };
  refresh();
})();
