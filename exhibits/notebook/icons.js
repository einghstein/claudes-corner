/* Small pencil drawings, 40 units square: one for each chapter's tab and line in the contents,
   and scattered over the endpaper. Exposes window.Icons = { draw(name, ctx, px), names }. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, ring = (P, x, y, rx, ry) => P.ring(x, y, rx, ry == null ? rx : ry, 0, 0, TAU);
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const S = { w: 2.3, p: 0.95 };                       // how these are drawn: thick and firm, they are tiny
  const I = {
    inside(P, c) { for (let i = 0; i < 4; i++) { P.dot(9, 9 + i * 7.4, 1.6, c, 0.95); P.line(15, 9 + i * 7.4, 33 - (i % 2) * 5, 9 + i * 7.4, { ...S, color: c, key: i }); } },
    room(P, c) { const q = box(6, 7, 28, 26); P.poly(q, { ...S, color: c, key: 1 }); P.line(20, 7, 20, 33, { ...S, color: c, key: 6 }); P.line(6, 20, 34, 20, { ...S, color: c, key: 7 }); },
    terrarium(P, c) { const q = P.through([[6, 33], [9, 17], [21, 8], [35, 6], [32, 20], [22, 31]], true, 3); P.hatch(q, { color: c, gap: 3.6, p: 0.55, key: 1, w: 1.4 }); P.stroke(q, { ...S, color: c, key: 2, rough: 0.3 }); P.line(6, 34, 26, 15, { ...S, w: 1.7, color: c, key: 3 }); },
    globe(P, c) { P.circle(20, 17, 11.5, { ...S, color: c, key: 1 }); P.ellipse(20, 17, 4.6, 11.5, 0, { ...S, w: 1.7, color: c, key: 2 }); P.line(8.6, 17, 31.4, 17, { ...S, w: 1.7, color: c, key: 3 }); P.line(12, 35, 28, 35, { ...S, color: c, key: 4 }); P.line(20, 29, 20, 35, { ...S, color: c, key: 5 }); },
    musicbox(P, c) { P.dot(11, 30, 4.4, c, 0.95); P.dot(28, 27, 4.4, c, 0.95); P.line(14.6, 30, 14.6, 9, { ...S, color: c, key: 1 }); P.line(31.6, 27, 31.6, 6, { ...S, color: c, key: 2 }); P.line(14, 10, 32, 6.4, { ...S, w: 4, color: c, key: 3 }); },
    lanterns(P, c) { const q = ring(P, 20, 21, 10, 11); P.hatch(q, { color: c, gap: 3, p: 0.6, key: 1, w: 1.4 }); P.stroke(q, { ...S, color: c, key: 2, rough: 0.3 }); P.line(15, 9, 25, 9, { ...S, color: c, key: 3 }); P.line(15, 33, 25, 33, { ...S, color: c, key: 4 }); P.line(20, 3, 20, 9, { ...S, color: c, key: 5 }); },
    telescope(P, c) { for (const s of [0, Math.PI]) { const q = []; for (let i = 0; i <= 14; i++) { const a = s + i * 0.24, r = 3.6 + i * 0.95; q.push([20 + Math.cos(a) * r * 1.05, 20 + Math.sin(a) * r * 0.86]); } P.stroke(q, { ...S, w: 2.8, color: c, key: 1 + s, rough: 0.2 }); } P.dot(20, 20, 4, c, 0.95); },
    garden(P, c) { P.line(20, 24, 20, 10, { ...S, color: c, key: 1 }); for (const d of [-1, 1]) { const q = P.through([[20, 17], [20 + d * 6, 8], [20 + d * 14, 7], [20 + d * 10, 15]], true, 3); P.hatch(q, { color: c, gap: 2.8, p: 0.6, key: 2 + d, w: 1.3 }); P.stroke(q, { ...S, w: 1.8, color: c, key: 5 + d, rough: 0.2 }); } P.poly([[11, 25], [29, 25], [26, 35], [14, 35]], { ...S, color: c, key: 9 }); },
    aquarium(P, c) { const q = P.through([[35, 20], [25, 11], [13, 14], [10, 20], [13, 26], [25, 29]], true, 3); P.hatch(q, { color: c, gap: 3.4, p: 0.55, key: 1, w: 1.4 }); P.stroke(q, { ...S, color: c, key: 2, rough: 0.3 }); P.poly([[11, 20], [3, 12], [4, 28]], { ...S, color: c, key: 3, over: 0.4 }); P.eraseDisc(28.5, 17.5, 2.6); P.dot(28.5, 17.5, 1.5, 'lead', 0.95); },
    puzzlebox(P, c) { P.poly(box(6, 6, 28, 28), { ...S, color: c, key: 1 }); P.line(20, 6, 20, 18, { ...S, w: 3, color: c, key: 6 }); P.dot(26, 26, 4.6, c, 0.95); P.circle(13, 26, 3.6, { ...S, w: 1.7, color: c, key: 7 }); },
    radio(P, c) { P.poly(box(5, 11, 30, 22), { ...S, color: c, key: 1 }); P.circle(14, 22, 5.4, { ...S, color: c, key: 5 }); for (let i = 0; i < 3; i++) P.line(23, 17 + i * 4.6, 31, 17 + i * 4.6, { ...S, w: 1.7, color: c, key: 6 + i }); P.line(25, 11, 32, 3, { ...S, color: c, key: 9 }); },
    paintings(P, c) { P.poly(box(5, 7, 30, 26), { ...S, w: 3, color: c, key: 1 }); P.stroke([[8, 28], [16, 17], [22, 24], [27, 19], [33, 28]], { ...S, w: 1.8, color: c, key: 5 }); P.dot(27, 13.5, 2.2, c, 0.95); },
    names(P, c) { const q = P.through([[6, 17], [12, 7], [28, 7], [34, 17], [28, 26], [18, 27], [10, 34], [11, 25]], true, 3); P.stroke(q, { ...S, color: c, key: 1, rough: 0.3 }); P.text('a', 20, 22, { size: 15, weight: 800, color: c, align: 'center' }); },
    voice(P, c) { const q = P.through([[4, 20], [13, 11], [20, 14], [27, 11], [36, 20], [27, 29], [13, 29]], true, 3); P.stroke(q, { ...S, color: c, key: 1, rough: 0.2 }); P.hatch([[8, 20], [20, 16.5], [32, 20], [20, 24.5]], { color: c, gap: 2, p: 0.95, key: 2, w: 2 }); },
    games(P, c) { const q = ring(P, 20, 25, 14, 9); P.hatch(q, { color: c, gap: 3, p: 0.6, key: 1, w: 1.4 }); P.stroke(q, { ...S, color: c, key: 2, rough: 0.3 }); for (const d of [-1, 1]) { P.eraseDisc(20 + d * 8, 13, 5.4); P.circle(20 + d * 8, 13, 5, { ...S, color: c, key: 4 + d }); P.dot(20 + d * 8, 13, 1.8, 'lead', 0.95); } },
    mistakes(P, c) { P.line(8, 9, 32, 32, { ...S, w: 3.2, color: c, key: 1 }); P.line(32, 8, 8, 32, { ...S, w: 3.2, color: c, key: 2 }); },
    yours(P, c) { const q = [[8, 32], [10, 25], [28, 7], [33, 12], [15, 30]]; P.erase(q); P.poly(q, { ...S, w: 1.9, color: c, key: 1, over: 0.4 }); P.hatch([[13, 26], [28, 10], [31, 13], [16, 28]], { color: c, gap: 2.8, p: 0.7, key: 7, w: 1.4, angle: 0.8 }); P.line(25, 10, 30, 15, { ...S, w: 1.7, color: c, key: 8 }); },
  };
  window.Icons = {
    names: Object.keys(I),
    draw(name, canvas, px, color) {
      const k = Math.min(2, window.devicePixelRatio || 1); canvas.width = canvas.height = Math.round(px * k); canvas.style.width = canvas.style.height = px + 'px';
      const ctx = window.Pencil.on(canvas), P = window.Pencil.create(ctx), u = canvas.width / 40; ctx.setTransform(u, 0, 0, u, 0, 0); P.begin(u, 0); I[name](P, color || 'lead');
      return canvas;
    },
    on(P, name, color) { I[name](P, color || 'lead'); },
  };
})();
