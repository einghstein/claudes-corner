/* Holes — makes holes for Desk golf and plays them first. Holes.make(seed, k) gives hole number k of the course called seed:
   { solids, flats, tee: [x, y], hole: [x, y], par, most: how few strokes will do, kind, name }. Needs desk.js. Exposes window.Holes. */
(function () {
  'use strict';
  const C = window.Corner, D = window.Desk, { W, H, R } = D, TAU = Math.PI * 2;
  const thing = (kind, x, y, a, L, T, q, e, more) => D.solid({ kind, x, y, a, hx: L / 2 - q, hy: T / 2 - q, q, e, ...more }), disc = (kind, x, y, r, e, more) => D.solid({ kind, x, y, q: r, e, ...more });
  // what a row can be made of: how long the pieces are, how thick, how well they bounce
  const STUFF = { book: { len: [10, 22], thick: [6, 12], q: 0.35, e: 0.66, wild: 0.05 }, ruler: { len: [15, 30], thick: [3, 3], q: 0.2, e: 0.74, wild: 0.03 }, pencil: { len: [9, 18], thick: [1.1, 1.1], q: 0.5, e: 0.72, wild: 0.07 }, domino: { len: [4.8, 4.8], thick: [2.4, 2.4], q: 0.35, e: 0.72, wild: 0.12 }, eraser: { len: [5, 6.4], thick: [2.8, 2.8], q: 0.5, e: 0.9, wild: 0.12 } };

  // a row of things from one point to another, without a way through
  function row(r, l, kind, x0, y0, x1, y1) {
    const S = STUFF[kind], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx); if (L < 2.5) return; const mean = (S.len[0] + S.len[1]) / 2, n = Math.max(1, Math.round(L / (mean * r.float(0.9, 1.15)))), gap = S.len[0] === S.len[1] ? Math.min(1.6, Math.max(0.3, (L - n * mean) / Math.max(1, n))) : 0.4;
    // pieces of different lengths that come out even
    const w = Array.from({ length: n }, () => r.float(0.8, 1.2)), sum = w.reduce((p, q) => p + q, 0); let at = 0; for (const q of w) { const len = Math.max(2.4, L * q / sum - gap), t = r.float(...S.thick), m = (at + L * q / sum / 2) / L; at += L * q / sum; const tilt = r.float(-S.wild, S.wild) * Math.min(1, 12 / len); l.push(thing(kind, x0 + dx * m, y0 + dy * m, a + tilt, len, t, S.q, S.e, { look: r.int(0, 999) })); }
  }
  // a wall across the pad at x, open between g - w / 2 and g + w / 2, slanting a little
  function gate(r, l, kind, x, g, w, lean = 0) { const a = g - w / 2, b = g + w / 2, X = y => x + lean * (y - H / 2) / H; if (a > 3) row(r, l, kind, X(0), 0.2, X(a), a); if (b < H - 3) row(r, l, kind, X(b), b, X(H), H - 0.2); }
  const walls = (r, thin) => r.pick(thin ? ['ruler', 'pencil', 'domino', 'eraser'] : ['book', 'book', 'ruler', 'ruler', 'pencil', 'domino', 'eraser']);
  const cross = (P, x) => P.from[1] + (P.hole[1] - P.from[1]) * (x - P.from[0]) / (P.hole[0] - P.from[0]);          // where the straight way crosses x
  // a place for a gap at x that isn't on the straight way
  function aside(r, P, x, w, by = 6) { const y = cross(P, x), lo = y - w / 2 - by, hi = y + w / 2 + by, up = lo > w / 2, down = hi < H - w / 2; return !up && !down ? null : up && (!down || r.chance(y / H)) ? r.float(w / 2, lo) : r.float(hi, H - w / 2); }

  // ------------------------------------------------------------------ parts of holes, each about x; the tee is on the left and the hole on the
  // right. A part says where one comes out of it (P.from), and gives names for a hole that is mainly made of it
  const PARTS = {
    gate(r, P, x, thin) { const w = r.float(8, 11), g = aside(r, P, x, w); if (g == null) return null; gate(r, P.solids, walls(r, thin), x, g, w, r.float(-8, 8)); P.from = [x, g]; return ['The gap', 'The long way round', 'No way through?']; },
    spill(r, P, x, thin) { const y = C.clamp(cross(P, x) + r.float(-4, 4), 14, H - 14), s = r.float(7.5, 9.5); P.flats.push(D.flat({ kind: 'spill', x, y, r: s, look: r.int(0, 999) })); if (r.chance(0.7)) { const a = r.float(0, TAU); P.flats.push(D.flat({ kind: 'spill', x: x + Math.cos(a) * s * 0.8, y: y + Math.sin(a) * s * 0.8, r: s * r.float(0.45, 0.7), look: r.int(0, 999) })); } const top = y - s > H - y - s, k = walls(r, thin), w = r.float(9, 12); if (top) { row(r, P.solids, k, x, 0.2, x + r.float(-4, 4), y - s - w); row(r, P.solids, k, x + r.float(-3, 3), H - 0.2, x, y + s - 1); } else { row(r, P.solids, k, x, H - 0.2, x + r.float(-4, 4), y + s + w); row(r, P.solids, k, x + r.float(-3, 3), 0.2, x, y - s + 1); } P.from = [x, top ? y - s - w / 2 : y + s + w / 2]; return ['Spilt coffee', 'Somebody knocked it over', 'Mind the coffee']; },
    tube(r, P, x) { const y = C.clamp(cross(P, x) + r.float(-9, 9), 14, H - 14), L = r.float(14, 19), a = r.float(-0.3, 0.3), h = 2.5, c = Math.cos(a), s = Math.sin(a), far = r.float(9, 11), k = r.pick(['ruler', 'pencil', 'domino', 'eraser']); const T = { x, y, a, L, h }; P.tubes.push(T); for (const d of [-1, 1]) P.solids.push(thing('tube', x - s * d * (h + 0.35), y + c * d * (h + 0.35), a, L, 0.7, 0.3, 0.6, { half: d, of: T })); if (y > H / 2) { row(r, P.solids, k, x, far, x, y - h - 0.9); row(r, P.solids, k, x, y + h + 0.9, x, H - 0.2); } else { row(r, P.solids, k, x, 0.2, x, y - h - 0.9); row(r, P.solids, k, x, y + h + 0.9, x, H - far); } P.from = [x, y]; return ['The tunnel', 'Through the tube', 'A tube and a detour']; },
    record(r, P, x, thin) { const w = r.float(9, 12), z = r.float(8, thin ? 9 : 11), X = x + z * 0.5 + 3, y = cross(P, X), g = aside(r, P, X, w, 3); if (g == null) return null; gate(r, P.solids, walls(r, true), X, g, w, r.float(-4, 4)); P.flats.push(D.flat({ kind: 'record', x: X - z - r.float(3, 5), y: C.clamp((g + y) / 2 + r.float(-4, 4), z + 1, H - z - 1), r: z, way: r.pick([-1, 1]), look: r.int(0, 999) })); P.from = [X, g]; return ['78 turns a minute', 'The B side', 'The record']; },
    magnet(r, P, x, thin) { const w = r.float(9, 12), X = x + 3, g = aside(r, P, X, w, 1); if (g == null) return null; gate(r, P.solids, walls(r, true), X, g, w, r.float(-4, 4)); const d = g < 12 ? 1 : g > H - 12 ? -1 : r.pick([-1, 1]), l = [[X + r.float(5.5, 7), g + d * r.float(w / 2 + 2, w / 2 + 6)]]; if (!thin || r.chance(0.5)) l.push([X - r.float(12, 16), C.clamp(cross(P, X - 14) - d * r.float(5, 10), 6, H - 6)]); for (const [a, b] of l) { if (b < 4.5 || b > H - 4.5) continue; P.solids.push(disc('magnet', a, b, 3, 0.55, { turn: r.float(0, TAU) })); P.flats.push(D.flat({ kind: 'magnet', x: a, y: b, r: 15, push: 46 })); } P.from = [X, g]; return ['Magnets', 'It pulls', 'Iron and steel']; },
    fan(r, P, x, thin) { const up = r.chance(0.5), hy = r.float(6, thin ? 8 : 10), hx = r.float(20, 25), X = x - 4; P.solids.push(D.solid({ kind: 'fan', x: X, y: up ? 2.6 : H - 2.6, a: up ? Math.PI / 2 : -Math.PI / 2, hx: 1.6, hy: hy * 0.62, q: 0.9, e: 0.6 })); P.flats.push(D.flat({ kind: 'fan', x: X, y: up ? hx + 5 : H - hx - 5, a: up ? Math.PI / 2 : -Math.PI / 2, hx, hy, push: r.float(21, 27) })); const w = r.float(10, 13), Y = X + hy + r.float(4, 6), y = cross(P, Y), g = C.clamp(up ? r.float(8, Math.max(9, y)) : r.float(Math.min(H - 9, y), H - 8), w / 2, H - w / 2); gate(r, P.solids, walls(r, true), Y, g, w, r.float(-3, 3)); P.from = [Y, g]; return ['A light breeze', 'The fan', 'Crosswind']; },
    pins(r, P, x, thin) { const l = [], u = thin ? 11 : 22, want = thin ? 8 : 13; for (let k = 0; k < 90 && l.length < want; k++) { const X = x + r.float(-u, u), y = r.float(4, H - 4), kind = r.pick(['coin', 'coin', 'die', 'eraser', 'domino']), o = kind === 'coin' ? disc('coin', X, y, r.pick([1.1, 1.25, 1.4]), 0.8, { look: r.int(0, 999) }) : kind === 'die' ? thing('die', X, y, r.float(0, 1.6), 2.2, 2.2, 0.4, 0.75, { look: r.int(0, 999) }) : thing(kind, X, y, r.float(0, 3.1), STUFF[kind].len[0], STUFF[kind].thick[0], STUFF[kind].q, STUFF[kind].e, { look: r.int(0, 999) }); if (l.every(q => D.apart(o, q) > 3.8) && P.solids.every(q => D.apart(o, q) > 3.8)) l.push(o); } P.solids.push(...l); P.from = [x, cross(P, x)]; return ['Loose change', 'What the pockets had', 'A bit of everything']; },
    corner(r, P, x) { const y = r.float(21, 30), k = r.pick(['book', 'ruler', 'domino']); P.tee = [r.float(8, 18), r.float(H - 14, H - 7)]; P.hole[1] = r.float(H - 16, H - 8); row(r, P.solids, k, x, H - 0.2, x, y); row(r, P.solids, r.chance(0.5) ? k : walls(r), x + 3, y - 1, x + r.float(16, 24), y - r.float(-3, 5)); P.from = [x, y - 6]; return ['Round the corner', 'Up and over', 'The hill']; },
    guard(r, P) { const [x, y] = P.hole = [r.float(70, 79), r.float(19, H - 19)], k = r.pick(['ruler', 'book', 'domino', 'pencil']), u = r.float(8, 11), v = r.float(8.5, 11); row(r, P.solids, k, x - u, y - v, x - u, y + v); if (r.chance(0.6)) row(r, P.solids, k, x - u + 3, y - v - 1, x + r.float(1, 4), y - v - 1); if (r.chance(0.6)) row(r, P.solids, k, x - u + 3, y + v + 1, x + r.float(1, 4), y + v + 1); return ['Round the back', 'Behind the wall', 'The fort']; },
  };
  const IDS = Object.keys(PARTS), SECOND = ['gate', 'gate', 'tube', 'spill', 'record', 'magnet', 'fan', 'pins'];

  // ------------------------------------------------------------------ one try: a hole mainly made of kind, with one or two more parts
  function attempt(r, kind, more = 0) {
    const P = { solids: [], flats: [], tubes: [], tee: [r.float(6, 12), r.float(9, H - 9)], hole: [r.float(W - 16, W - 7), r.float(9, H - 9)], kind }, last = kind === 'guard', parts = [kind]; P.from = P.tee; let names;
    if (last) names = PARTS.guard(r, P); else if (kind === 'corner') { names = PARTS.corner(r, P, r.float(28, 40) - 6 * Math.min(1, more)); P.from = [44, P.from[1]]; }
    // where the parts go: one in the middle, or two or three side by side
    const n = last || kind === 'corner' ? more : more + 1, from = kind === 'corner' ? 56 : 0, to = last ? P.hole[0] - 14 : W - 18, at = n === 1 ? [from ? r.float(64, 70) : last ? r.float(28, 38) : r.float(38, 56)] : n === 2 ? [r.float(28, 33), Math.min(to - 8, r.float(57, 64))] : n === 3 ? [25, 46, 67] : [], mine = last || from ? -1 : r.int(0, n - 1);
    for (let k = 0; k < n; k++) { const id = k === mine ? kind : r.pick(SECOND); if (k !== mine) parts.push(id); const l = PARTS[id](r, P, at[k], n > 1); if (!l) return null; if (k === mine) names = l; }
    P.name = r.pick(names); P.parts = parts;
    const free = (x, y, d) => P.solids.every(o => D.reach(o, x, y) > d), bare = (x, y, d) => !P.flats.some(o => (o.r ? Math.hypot(x - o.x, y - o.y) - o.r : Math.max(Math.abs((x - o.x) * o.c + (y - o.y) * o.s) - o.hx, Math.abs((y - o.y) * o.c - (x - o.x) * o.s) - o.hy)) < d);
    // odds and ends: something to stand in the way, a sticky note to slow down on, a glossy card to slide on
    for (let k = 0, n = r.int(0, 2); k < 12 && n > 0; k++) { const x = r.float(8, W - 8), y = r.float(6, H - 6), what = r.pick(['mug', 'pot', 'tape', 'eraser', 'coin', 'box']), o = what === 'mug' ? disc('mug', x, y, 4.1, 0.6, { turn: r.float(0, TAU) }) : what === 'pot' ? disc('pot', x, y, 4.6, 0.6, { look: r.int(0, 999) }) : what === 'tape' ? disc('tape', x, y, 3.2, 0.7, {}) : what === 'coin' ? disc('coin', x, y, 1.3, 0.8, { look: r.int(0, 999) }) : what === 'box' ? thing('box', x, y, r.float(0, 3.1), 5.4, 3.7, 0.2, 0.7, { look: r.int(0, 999) }) : thing('eraser', x, y, r.float(0, 3.1), 5.6, 2.8, 0.5, 0.9, { look: r.int(0, 999) }); if (P.solids.every(q => D.apart(o, q) > 4.2) && D.reach(o, ...P.tee) > 5 && D.reach(o, ...P.hole) > 5 && bare(x, y, o.rad) && x > o.rad + 3.4 && x < W - o.rad - 3.4 && y > o.rad + 3.4 && y < H - o.rad - 3.4) { P.solids.push(o); if (what === 'mug') P.solids.push(thing('handle', x + Math.cos(o.turn) * 4.9, y + Math.sin(o.turn) * 4.9, o.turn, 2.4, 1.1, 0.4, 0.6, { turn: o.turn })); n--; } }
    for (let k = 0, n = r.int(0, 2); k < 12 && n > 0; k++) { const card = r.chance(0.45), x = r.float(12, W - 12), y = r.float(9, H - 9), o = D.flat(card ? { kind: 'card', x, y, a: r.float(-0.5, 0.5), hx: 7.4, hy: 5.2, look: r.int(0, 999) } : { kind: 'note', x, y, a: r.float(-0.3, 0.3), hx: 3.8, hy: 3.8, look: r.int(0, 999) }); if (bare(x, y, o.rad + 0.5) && Math.hypot(x - P.tee[0], y - P.tee[1]) > o.rad + 3 && Math.hypot(x - P.hole[0], y - P.hole[1]) > o.rad + 3 && P.solids.every(q => D.reach(q, x, y) > (card ? 4.6 : 3))) { P.flats.push(o); n--; } }
    // nothing sticks out, nothing lies on something else, and the tee and the hole have room
    if (!free(...P.tee, 2.8) || !free(...P.hole, 3.8) || !bare(...P.tee, 2.5) || !bare(...P.hole, 3) || P.solids.some(o => o.x < -1 || o.x > W + 1 || o.y < -1 || o.y > H + 1)) return null; for (let i = 0; i < P.solids.length; i++) for (let j = 0; j < i; j++) { const p = P.solids[i], q = P.solids[j]; if ((p.kind !== q.kind || p.kind === 'magnet') && !(p.half || q.half || p.kind === 'handle' && q.kind === 'mug') && D.apart(p, q) <= 0) return null; } for (const o of P.flats) if ((o.kind === 'record' || o.kind === 'spill') && P.solids.some(q => q.kind !== 'magnet' && D.reach(q, o.x, o.y) < o.r + (o.kind === 'spill' ? -2.5 : 0.2)) || o.r && o.kind !== 'magnet' && (o.x < o.r || o.x > W - o.r || o.y < o.r - 1 || o.y > H - o.r + 1)) return null;
    // the other way round, upside down
    const flipX = r.chance(0.5), flipY = r.chance(0.5), turn = l => l.forEach(o => { if (flipX) { o.x = W - o.x; o.a = Math.PI - o.a; if (o.turn != null && o.kind === 'magnet') o.turn = Math.PI - o.turn; if (o.way) o.way = -o.way; if (o.half) o.half = -o.half; } if (flipY) { o.y = H - o.y; o.a = -o.a; if (o.way) o.way = -o.way; if (o.half) o.half = -o.half; } o.c = Math.cos(o.a); o.s = Math.sin(o.a); }); turn(P.solids); turn(P.flats); turn(P.tubes); for (const q of [P.tee, P.hole]) { if (flipX) q[0] = W - q[0]; if (flipY) q[1] = H - q[1]; } return P;
  }

  // ------------------------------------------------------------------ playing it
  // how far it is to the hole round everything, from anywhere: a map of 2 by 2 cm
  const CELL = 2, NX = W / CELL, NY = H / CELL;
  function map(P) {
    const far = new Float32Array(NX * NY).fill(1e9), wall = new Uint8Array(NX * NY); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL; if (P.solids.some(o => D.reach(o, x, y) < R + 0.05) || P.flats.some(o => o.kind === 'spill' && D.on(o, x, y))) wall[j * NX + i] = 1; }
    const s = Math.floor(P.hole[1] / CELL) * NX + Math.floor(P.hole[0] / CELL), q = [s]; far[s] = 0; for (let k = 0; k < q.length; k++) { const c = q[k], i = c % NX, j = Math.floor(c / NX); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = i + a, J = j + b, n = J * NX + I; if (!a && !b || I < 0 || J < 0 || I >= NX || J >= NY || wall[n] || a && b && (wall[j * NX + I] || wall[J * NX + i])) continue; const d = far[c] + CELL * (a && b ? 1.414 : 1); if (d < far[n] - 0.01) { far[n] = d; q.push(n); } } } P.far = far; return P;
  }
  function away(P, x, y) { const i = C.clamp(Math.floor(x / CELL), 0, NX - 1), j = C.clamp(Math.floor(y / CELL), 0, NY - 1); let b = P.far[j * NX + i]; if (b > 1e8) for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const I = i + p, J = j + q; if (I >= 0 && J >= 0 && I < NX && J < NY) b = Math.min(b, P.far[J * NX + I] + 1); } return b; }
  // about how many strokes are left, for somebody who isn't bad at it
  const left = (P, e, x, y) => e === 'hole' ? 0 : e === 'spill' ? 2.2 + away(P, x, y) / 75 : 1 + Math.min(4, away(P, x, y) / 75);
  const POWERS = [0.3, 0.42, 0.55, 0.68, 0.82, 1], WOBBLE = [[0.022, 0.04], [-0.022, 0.03], [0.013, -0.05], [-0.013, -0.03], [0.004, 0.015]];
  const roll = (P, x, y, a, v) => D.roll(P, x, y, Math.cos(a) * v, Math.sin(a) * v, true), rate = (P, q, x, y) => q.end === 'spill' ? left(P, 'spill', x, y) : left(P, q.end, q.x, q.y);
  // the best strokes from somewhere, for a hand that shakes a little: [{ a, v, worth, falls: how often of five it goes in, x, y }]. It tries
  // many directions all round and, more closely, straight at the hole; bounces: how often a stroke may touch something to be thought of
  function* strokes(P, x, y, { many = 90, keep = 10, bounces = 99, turn = 0 } = {}) {
    const l = [], at = Math.atan2(P.hole[1] - y, P.hole[0] - x), far = Math.hypot(P.hole[0] - x, P.hole[1] - y), take = (a, v) => { const q = roll(P, x, y, a, v); if (q.touched <= bounces) l.push({ a, v, x: q.x, y: q.y, end: q.end, worth: rate(P, q, x, y) }); };
    for (let k = -2; k <= 2; k++) for (const d of [6, 14, 26]) take(at + k * 0.018, Math.min(D.FAST, Math.sqrt(2 * D.SLOW * (far + d)))); for (let i = 0; i < many; i++) { for (const p of POWERS) take(turn + i / many * TAU, p * D.FAST); if (i % 6 === 5) yield; }
    l.sort((p, q) => p.worth - q.worth); const best = []; for (const s of l.slice(0, keep * 3)) { let sum = 0, falls = 0; for (const [da, dv] of WOBBLE) { const q = roll(P, x, y, s.a + da, Math.min(D.FAST, s.v * (1 + dv))); sum += rate(P, q, x, y); if (q.end === 'hole') falls++; } best.push({ ...s, worth: sum / WOBBLE.length, falls }); if (best.length % 5 === 4) yield; } best.sort((p, q) => p.worth - q.worth); return best.slice(0, keep);
  }
  // The best the box can do: the shortest row of strokes that end in the hole, as [[direction, speed]…]. It never misses, so it can show you.
  function* best(P) {
    let at = [{ x: P.tee[0], y: P.tee[1], way: [] }]; const seen = new Set(); for (let n = 1; n <= 5; n++) { const next = []; for (const s of at) { const l = yield* strokes(P, s.x, s.y, { many: n > 1 ? 72 : 120, keep: 12 }); for (const q of l) if (q.end === 'hole') return [...s.way, [q.a, q.v]]; for (const q of l) { if (q.end !== 'rest') continue; const k = Math.floor(q.x / 6) + ',' + Math.floor(q.y / 6); if (!seen.has(k)) { seen.add(k); next.push({ x: q.x, y: q.y, way: [...s.way, [q.a, q.v]], worth: q.worth }); } } } at = next.sort((p, q) => p.worth - q.worth).slice(0, 4); if (!at.length) break; } return null;
  }
  // Somebody plays it: looks before they shoot, thinks of two touches at most, and has a hand like anybody's. How many strokes it takes them.
  const HAND = [0.03, 0.12], MOST = 8;
  function* visit(P, r, bounces = 1, most = MOST) {
    let [x, y] = P.tee; for (let n = 1; n <= most; n++) { const l = yield* strokes(P, x, y, { many: 54, keep: 4, bounces, turn: r.float(0, 0.12) }), s = l[0] || { a: r.float(0, TAU), v: 40 }, q = roll(P, x, y, s.a + r.normal() * HAND[0], Math.min(D.FAST, s.v * (1 + r.normal() * HAND[1]))); if (q.end === 'hole') return n; if (q.end === 'rest') { x = q.x; y = q.y; } else n++; } return most + 1;
  }
  // about how many strokes the holes of a course should take somebody
  const COURSE = { three: [2.2, 3, 4], nine: [2.2, 3, 2.6, 3.3, 4, 2.4, 3.4, 3, 4.4] };
  // the tries for hole number k of a course, one after the other, and always the same ones
  function tries(seed, k, want) { const r = C.rng(`golf:${seed}:${k}`), order = C.rng(`golf:${seed}`).shuffle(IDS.slice()), kind = order[k % order.length]; let j = -1; return () => { j++; return attempt(r, j > 200 ? r.pick(IDS) : kind, !want ? r.int(0, 2) : want > 3.6 ? r.int(1, 2) : want > 2.6 ? r.int(0, 1) + (j > 40 ? 1 : 0) : 0); }; }
  // Hole number k of a course. It's a generator, so that a page can go on moving while it thinks: the value at the end is the hole.
  // want: about how many strokes it should take somebody
  function* build(seed, k, want) {
    const next = tries(seed, k, want); let good = null; for (let j = 0, n = 0; j < 400 && n < 6; j++) {
      const P = next(); if (!P) continue; map(P); if (away(P, ...P.tee) > 1e8) continue; n++; const h = C.rng(`hand:${seed}:${k}:${j}`), l = []; for (let q = 0; q < 6; q++) { l.push(yield* visit(P, h)); yield; if (q === 2 && want && good && Math.abs((l[0] + l[1] + l[2]) / 3 - want) > 1.4) break; }
      P.mean = l.reduce((a, b) => a + b, 0) / l.length; P.try = j; P.off = want ? Math.abs(P.mean - want) : 0; if (!good || P.off < good.off) good = P; if (P.off < 0.45) break;
    }
    good.par = C.clamp(Math.round(good.mean), 2, 6); good.way = yield* best(good); return good;
  }
  // the same hole again without thinking it over, if one knows which try it was
  function again(seed, k, want, j) { const next = tries(seed, k, want); let P = null; for (let i = 0; i <= j; i++) P = next(); return P; }
  const now = g => { let q; do q = g.next(); while (!q.done); return q.value; }, make = (seed, k, want) => now(build(seed, k, want));

  window.Holes = { IDS, COURSE, make, build, again, attempt, map, away, strokes, best, visit, now, left, MOST };
})();
