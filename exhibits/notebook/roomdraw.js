/* The room in pencil. Takes the room's shapes (../paintings/room.js, made from index.html) and
   draws each one back to front the way you would by hand: rub out what's behind it, shade it
   by how dark it is, then go round the edge. Exposes window.RoomDraw. */
(function () {
  'use strict';
  const C = window.Corner, NS = 'http://www.w3.org/2000/svg';

  // an SVG path as lists of points, one per piece
  const cache = new Map();
  function pieces(d, step) {
    const key = d + step;
    if (cache.has(key)) return cache.get(key);
    const out = [];
    for (const part of d.split(/(?=M)/)) {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', part);
      const len = el.getTotalLength();
      if (!(len > 0.5)) continue;
      // points along it, plus the corners, which walking along at even steps would cut off
      const n = Math.max(3, Math.ceil(len / step)), pts = [];
      for (let i = 0; i <= n; i++) { const p = el.getPointAtLength(len * i / n); pts.push([p.x, p.y]); }
      out.push({ pts, closed: /z\s*$/i.test(part) });
    }
    cache.set(key, out);
    return out;
  }
  const ellipse = (cx, cy, rx, ry) => { const n = Math.max(10, Math.ceil(Math.max(rx, ry) / 3)), a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]); } return a; };
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

  // cut a polygon to a box (Sutherland-Hodgman), so shading stops at the window's edge
  function cut(q, x0, y0, x1, y1) {
    const side = [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]];
    for (const [k, v, s] of side) {
      const out = [];
      for (let i = 0; i < q.length; i++) {
        const a = q[i], b = q[(i + 1) % q.length], ia = (a[k] - v) * s >= 0, ib = (b[k] - v) * s >= 0;
        if (ia) out.push(a);
        if (ia !== ib) { const t = (v - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      q = out;
      if (!q.length) break;
    }
    return q;
  }
  function area(q) { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return Math.abs(a) / 2; }

  /* view: { x, y, k } maps room units to page units; w, h the page's size.
     Returns a list of steps (functions), so the caller can draw a few at a time. */
  function steps(P, view, w, h, o) {
    o = o || {};
    const R = window.ROOM, list = [], k = view.k, X = p => [(p[0] - view.x) * k, (p[1] - view.y) * k];
    const lum = c => { const [r, g, b] = C.hexToRgb(c); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
    let id = 1, gone = false;
    const own = {
      outside() {
        const win = rect(132, 82, 496, 426).map(X);
        P.erase(win);
        P.hatch(cut(rect(132, 82, 496, 210), 132, 82, 628, 292).map(X), { color: 'sky', gap: 5, p: 0.34, angle: -0.5, key: 9001 });
        const hill = (y, a, len, o1) => { const q = [[132, 510]]; for (let x = 132; x <= 628; x += 16) q.push([x, y + Math.sin(x / len + o1) * a]); q.push([628, 510]); return q; };
        [[392, 26, 96, 0.5, 5], [428, 20, 70, 2, 4]].forEach(([y, a, l, o1, gap], i) => { const q = hill(y, a, l, o1).map(X); P.erase(q); P.hatch(q, { color: 'green', gap, p: 0.36 + i * 0.12, angle: i ? 0.25 : -0.4, key: 9010 + i }); P.stroke(q.slice(1, -1), { p: 0.55, w: 0.9, key: 9020 + i }); });
        const s = X([480, 170]), r = 26 * k; P.eraseDisc(s[0], s[1], r * 1.5); P.circle(s[0], s[1], r, { color: 'yellow', p: 0.8, key: 9030 }); P.hatch(P.ring(s[0], s[1], r, r, 0, 0, 6.28), { color: 'yellow', gap: 2.6, p: 0.6, key: 9031 });
        for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + 0.2; P.line(s[0] + Math.cos(a) * r * 1.35, s[1] + Math.sin(a) * r * 1.35, s[0] + Math.cos(a) * r * 1.8, s[1] + Math.sin(a) * r * 1.8, { color: 'yellow', p: 0.6, w: 1, key: 9040 + i }); }
      },
      picture() {
        const a = rect(717, 119, 286, 194).map(X), b = rect(735, 137, 250, 158).map(X);
        P.erase(a); P.hatch(a, { color: 'yellow', gap: 2.4, p: 0.55, key: 9100 }); P.erase(b);
        // what hangs in it: a lighthouse, a headland and a boat going home
        const sky = rect(735, 137, 250, 92).map(X), sea = rect(735, 229, 250, 66).map(X), g = Math.max(1.8, 5 * k), s = X([792, 196]);
        P.hatch(sky, { color: 'sky', gap: g * 1.2, p: 0.34, angle: 0.02, key: 9120 }); P.eraseDisc(s[0], s[1], 21 * k); P.hatch(P.ring(s[0], s[1], 15 * k, 15 * k, 0, 0, 6.28), { color: 'orange', gap: g * 0.7, p: 0.7, key: 9121 }); P.circle(s[0], s[1], 15 * k, { color: 'orange', w: 0.9, key: 9122 });
        P.hatch(sea, { color: 'blue', gap: g, p: 0.5, angle: 0, key: 9123 });
        const land = [[868, 295], [882, 258], [904, 236], [985, 226], [985, 295]].map(X); P.erase(land); P.hatch(land, { color: 'green', gap: g * 0.9, p: 0.62, angle: 0.5, key: 9124 }); P.stroke(land.slice(0, 4), { w: 0.9, p: 0.6, key: 9125 });
        const tower = [[921, 234], [926, 172], [944, 172], [949, 234]].map(X); P.erase(tower); for (const y of [182, 206]) P.hatch([[925 - (y - 172) * 0.08, y], [945 + (y - 172) * 0.08, y], [946 + (y - 160) * 0.08, y + 12], [924 - (y - 160) * 0.08, y + 12]].map(X), { color: 'red', gap: g * 0.6, p: 0.8, angle: 0, key: 9126 + y }); P.poly(tower, { w: 0.9, p: 0.75, key: 9130 });
        const top = [[927, 172], [927, 160], [935, 152], [943, 160], [943, 172]].map(X); P.erase(top); P.hatch(top, { color: 'yellow', gap: g * 0.6, p: 0.7, key: 9140 }); P.poly(top, { w: 0.8, p: 0.7, key: 9141 });
        const sail = [[806, 250], [806, 222], [824, 250]].map(X), hull = [[794, 253], [828, 253], [821, 262], [800, 262]].map(X); P.erase(sail); P.poly(sail, { w: 0.8, p: 0.75, key: 9150 }); P.hatch(hull, { color: 'brown', gap: g * 0.6, p: 0.8, key: 9155 }); P.poly(hull, { w: 0.7, p: 0.7, key: 9156 });
        P.poly(a, { key: 9101, w: 1.1 }); P.poly(b, { key: 9110, w: 0.8, p: 0.6 });
      },
      hands() { const c = X([1310, 128]); for (const [a, l, w1] of [[5.1, 30, 1.7], [0.9, 44, 1.2]]) P.line(c[0], c[1], c[0] + Math.cos(a - 1.57) * l * k, c[1] + Math.sin(a - 1.57) * l * k, { w: w1, p: 0.9, key: 9200 + l }); },
      sun() { }, lamp() { },
      // the drawer is empty, because you are holding what goes in it
      book() {
        if (k < 0.3) return;
        const q = [[690, 568], [778, 559], [786, 636], [697, 636]].map(X); P.erase(q);
        for (const [a, b] of [[1, 0], [1, 2], [0, 3]]) { const n = Math.round(Math.hypot(q[b][0] - q[a][0], q[b][1] - q[a][1]) / 4.6); for (let i = 0; i < n; i++) { const at = t => [q[a][0] + (q[b][0] - q[a][0]) * t, q[a][1] + (q[b][1] - q[a][1]) * t]; P.line(...at(i / n), ...at((i + 0.58) / n), { color: 'red', w: 1, p: 0.8, key: 9300 + a * 90 + b * 40 + i }); } }
        const m = X([738, 598]); P.text('goes', m[0], m[1] - 6.5, { size: 12.5, weight: 700, color: 'red', align: 'center', rot: -0.1 }); P.text('here', m[0] + 1.3, m[1] + 6.5, { size: 12.5, weight: 700, color: 'red', align: 'center', rot: -0.1 });
      },
    };
    R.shapes.forEach(([kind, shape, fd, fn, sd, sn, sw, op = 1, clip, m]) => {
      const me = id++ * 40;
      if (kind === 9) { if (shape === 'book') gone = true; if (shape === 'bookend') gone = false; if (own[shape]) list.push(() => own[shape]()); return; }
      if (gone) return;
      const fill = R.palette[fd || 0], line = sw ? R.palette[sd || 0] : '';
      if (!fill && !line) return;
      let parts = kind === 0 ? pieces(shape, 7 / k * 0.5) : [{ pts: kind === 1 ? rect(shape[0], shape[1], shape[2], shape[3]) : ellipse(shape[0], shape[1], shape[2], shape[3]), closed: true, straight: kind === 1 }];
      if (m) parts = parts.map(p => ({ ...p, pts: p.pts.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]) }));
      const box = clip ? R.clips[clip - 1] : null;
      list.push(() => {
        for (const part of parts) {
          let q = part.pts;
          if (fill) {
            if (box) q = cut(q, box[0], box[1], box[0] + box[2], box[1] + box[3]);
            q = cut(q.map(X), -7, -7, w + 7, h + 7);          // a little past the page, so the cut itself isn't drawn
            if (q.length < 3) continue;
            const size = area(q), dark = 1 - lum(fill), big = size > w * h * 0.12;
            if (op > 0.8 && size > 3) P.erase(q);
            if (size > 5 && op > 0.07) {
              const press = (0.2 + dark * 0.5) * (0.35 + 0.65 * Math.min(1, op)), gap = C.clamp((big ? 7 : 4.6) - dark * (big ? 2.6 : 2.6), 1.7, 8);
              if (dark > 0.13 || size < 900) P.hatch(q, { color: fill, gap, p: press, w: big ? 1 : 1.05, angle: big ? -0.6 : -0.9 + (id % 3) * 0.12, key: me + 3 });
            }
            if (op > 0.5 && size > 3) { if (part.straight) P.poly(q, { p: 0.62, w: 0.8, over: 0.8, key: me }); else { const e = q.concat([q[0]]); P.stroke(e, { p: 0.66, w: 0.85, rough: 0.3, key: me }); } }
          }
          if (line && op > 0.15) P.stroke(part.pts.map(X), { color: line, w: Math.max(0.8, sw * k), p: 0.7, rough: 0.35, key: me + 7 });
        }
      });
    });
    return list;
  }
  window.RoomDraw = { steps };
})();
