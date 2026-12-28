/* Discs — the crokinole board: how discs slide, knock and fall, what the rules make of it, and an opponent
   that tries shots in its head. Lengths are inches, as on a real board, times seconds. Exposes window.Discs. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, MOST = 26;
  const B = { r: 0.625, hole: 0.6875, catch: 0.42, time: 0.022, peg: 0.21, fifteen: 4, ten: 8, line: 12, edge: 13, wall: 15.25, slow: 42, bounce: 0.86, rubber: 0.72, fast: 150 };
  const PEG = Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU; return [Math.cos(a) * B.fifteen, Math.sin(a) * B.fifteen]; });
  // where a disc is: gone (0), on the board (1), in the hole (2), kept as a twenty (3)
  const GONE = 0, ON = 1, HOLE = 2, KEPT = 3;

  function board() { const f = () => new Float64Array(MOST); return { n: 0, x: f(), y: f(), vx: f(), vy: f(), over: f(), who: new Uint8Array(MOST), at: new Uint8Array(MOST), moved: new Uint8Array(MOST), hit: false, full: false, shot: -1, had: false, twenties: [0, 0] }; }
  function copy(a, b) { b = b || board(); b.n = a.n; for (const k of ['x', 'y', 'vx', 'vy', 'over', 'who', 'at', 'moved']) b[k].set(a[k]); b.hit = a.hit; b.full = a.full; b.shot = a.shot; b.had = a.had; b.twenties[0] = a.twenties[0]; b.twenties[1] = a.twenties[1]; return b; }
  // side 0 sits at the bottom, side 1 at the top; turn runs from -1 to 1 along their part of the line
  const QUARTER = Math.PI / 4 - 0.055, spot = (side, turn) => { const a = (side ? -1 : 1) * Math.PI / 2 + turn * QUARTER * (side ? 1 : -1); return [Math.cos(a) * B.line, Math.sin(a) * B.line]; };
  const free = (s, x, y) => { for (let i = 0; i < s.n; i++) if (s.at[i] === ON && Math.hypot(s.x[i] - x, s.y[i] - y) < 2 * B.r + 0.01) return false; return true; };

  // ------------------------------------------------------------------ sliding
  function shoot(s, side, x, y, angle, speed) {
    s.had = false; for (let i = 0; i < s.n; i++) { s.moved[i] = 0; s.vx[i] = s.vy[i] = s.over[i] = 0; if (s.at[i] === ON && s.who[i] !== side) s.had = true; }
    const i = s.n++; s.x[i] = x; s.y[i] = y; s.vx[i] = Math.cos(angle) * speed; s.vy[i] = Math.sin(angle) * speed; s.who[i] = side; s.at[i] = ON; s.moved[i] = 1; s.over[i] = 0; s.hit = false; s.full = false; s.shot = i; return i;
  }
  // One small step, no longer than the fastest disc needs for a tenth of an inch; gives its length, or 0 when all is still.
  function step(s, heard) {
    let top = 0; const { n, x, y, vx, vy, at } = s; for (let i = 0; i < n; i++) if (at[i] === ON) { const v = vx[i] * vx[i] + vy[i] * vy[i]; if (v > top) top = v; } if (top === 0) return 0;
    const h = Math.min(1 / 240, 0.1 / Math.sqrt(top));
    for (let i = 0; i < n; i++) if (at[i] === ON && (vx[i] || vy[i])) {
      const v = Math.hypot(vx[i], vy[i]), w = Math.max(0, v - B.slow * h), k = (v + w) / (2 * v) * h, was = x[i] * x[i] + y[i] * y[i]; x[i] += vx[i] * k; y[i] += vy[i] * k; vx[i] *= w / v; vy[i] *= w / v; const d = Math.hypot(x[i], y[i]);
      if (d > B.edge) { at[i] = GONE; if (heard) heard('ditch', i, v); continue; }
      if (d < B.hole && !s.full) { if (d < B.catch) s.over[i] += h; if (s.over[i] >= B.time || w === 0 && d < 0.62) { at[i] = HOLE; s.full = true; vx[i] = vy[i] = 0; if (heard) heard('hole', i, v); continue; } }
      else if (s.over[i]) { s.over[i] = 0; vx[i] *= 0.92; vy[i] *= 0.92; if (heard && was < 1) heard('lip', i, v); }
    }
    for (let i = 0; i < n; i++) if (at[i] === ON && (vx[i] || vy[i])) {
      const near = x[i] * x[i] + y[i] * y[i]; if (near > 8 && near < 30) for (const q of PEG) { const dx = x[i] - q[0], dy = y[i] - q[1], R = B.r + B.peg, d2 = dx * dx + dy * dy; if (d2 >= R * R) continue; const t = back(dx, dy, vx[i], vy[i], R), nx = (dx - vx[i] * t) / R, ny = (dy - vy[i] * t) / R, v = vx[i] * nx + vy[i] * ny; if (v < 0) { vx[i] -= (1 + B.rubber) * v * nx; vy[i] -= (1 + B.rubber) * v * ny; if (heard) heard('peg', i, -v); } x[i] = q[0] + nx * R; y[i] = q[1] + ny * R; }
      for (let j = 0; j < n; j++) {
        if (j === i || at[j] !== ON) continue; const dx = x[i] - x[j], dy = y[i] - y[j], R = 2 * B.r, d2 = dx * dx + dy * dy; if (d2 >= R * R) continue;
        const ux = vx[i] - vx[j], uy = vy[i] - vy[j]; if (ux * dx + uy * dy >= 0 && d2 > R * R * 0.999) continue; const t = back(dx, dy, ux, uy, R); let nx = dx - ux * t, ny = dy - uy * t; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const v = ux * nx + uy * ny;
        if (v < 0) { const p = -(1 + B.bounce) / 2 * v; vx[i] += p * nx; vy[i] += p * ny; vx[j] -= p * nx; vy[j] -= p * ny; s.moved[i] = s.moved[j] = 1; if (s.who[i] !== s.who[s.shot] || s.who[j] !== s.who[s.shot]) s.hit = true; if (heard) heard('knock', i, -v, j); }
        const m = (R - Math.sqrt(d2)) / 2 + 1e-7, ex = dx / Math.sqrt(d2) || nx, ey = dy / Math.sqrt(d2) || ny; x[i] += ex * m; y[i] += ey * m; x[j] -= ex * m; y[j] -= ey * m;
      }
    }
    return h;
  }
  // how long ago two things now overlapping were just touching
  function back(dx, dy, ux, uy, R) { const a = ux * ux + uy * uy; if (a < 1e-9) return 0; const b = dx * ux + dy * uy, c = dx * dx + dy * dy - R * R, q = b * b - a * c; return q > 0 ? Math.min(0.02, Math.max(0, (b + Math.sqrt(q)) / a)) : 0; }
  function settle(s) { let k = 0; while (k++ < 20000 && step(s)); return s; }

  // ------------------------------------------------------------------ the rules
  // What is a disc on the board worth? One that touches a line gets the smaller number.
  const worth = d => d + B.r < B.fifteen ? 15 : d + B.r < B.ten ? 10 : d + B.r < B.line ? 5 : 0;
  // After a shot: which discs go, and why. With one of theirs on the board you must touch one; otherwise your
  // disc (or one of yours it moved) has to reach the inner circle. Gives { fair, out: [discs], twenties: [discs] }.
  function judge(s) {
    const side = s.who[s.shot], out = [], twenties = []; let fair = s.had ? s.hit : false;
    if (!s.had) for (let i = 0; i < s.n; i++) if (s.moved[i] && (s.at[i] === HOLE || s.at[i] === ON && Math.hypot(s.x[i], s.y[i]) - B.r <= B.fifteen)) fair = true;
    for (let i = 0; i < s.n; i++) {
      if (s.at[i] !== ON && s.at[i] !== HOLE) continue;
      if (!fair && s.moved[i] && s.who[i] === side) { s.at[i] = GONE; out.push(i); } else if (s.at[i] === HOLE) { s.at[i] = KEPT; s.twenties[s.who[i]]++; twenties.push(i); } else if (Math.hypot(s.x[i], s.y[i]) + B.r >= B.line) { s.at[i] = GONE; out.push(i); }
    }
    return { fair, out, twenties };
  }
  function count(s) { const p = [20 * s.twenties[0], 20 * s.twenties[1]]; for (let i = 0; i < s.n; i++) if (s.at[i] === ON) p[s.who[i]] += worth(Math.hypot(s.x[i], s.y[i])); return p; }

  // ------------------------------------------------------------------ the opponent
  // aim and push: how far its hand strays (radians; part of the speed). tries: how often it plays a shot through
  // before believing in it; wide: how many places along the line it looks from
  const HANDS = { gentle: { aim: 0.055, push: 0.12, tries: 2, wide: 5, keep: 6 }, steady: { aim: 0.034, push: 0.08, tries: 6, wide: 9, keep: 12 }, sharp: { aim: 0.021, push: 0.05, tries: 10, wide: 13, keep: 20 } };
  const HIDE = 0.55, OPEN = 8;
  // from how much of the other side's line can a disc be reached without a peg in the way?
  function seen(x, y, side) { let c = 0; for (let k = 0; k < 9; k++) { const [a, b] = spot(side, k / 4 - 1), dx = x - a, dy = y - b, l2 = dx * dx + dy * dy; let clear = true; for (const q of PEG) { const t = ((q[0] - a) * dx + (q[1] - b) * dy) / l2; if (t <= 0 || t >= 1) continue; if (Math.hypot(a + dx * t - q[0], b + dy * t - q[1]) < B.r * 0.9 + B.peg) { clear = false; break; } } if (clear) c++; } return c / 9; }
  // how good is this for side, if they still have `mine` shots and the others `theirs`?
  function value(s, side, mine, theirs, hide = HIDE, open = OPEN) {
    let v = 20 * (s.twenties[side] - s.twenties[1 - side]); const n = [0, 0], left = [mine, theirs], sum = [0, 0];
    for (let i = 0; i < s.n; i++) if (s.at[i] === ON) n[s.who[i] === side ? 0 : 1]++;
    for (let i = 0; i < s.n; i++) if (s.at[i] === ON) { const k = s.who[i] === side ? 0 : 1, w = worth(Math.hypot(s.x[i], s.y[i])), after = left[1 - k]; sum[k] += w * (after ? 1 - hide * Math.min(1, after / n[k]) * (0.45 + 0.55 * seen(s.x[i], s.y[i], k ? side : 1 - side)) : 1); }
    v += sum[0] - sum[1]; if (theirs && !n[0]) v -= open; if (mine > theirs && !n[1]) v += open * 0.6; return v;
  }
  // Thinks a little at each next(); in the end gives { x, y, angle, speed }, what it means to do. hand() then does it, more or less.
  function* think(s, side, name, mine, theirs, r, tune = {}) {
    const H = { ...HANDS[name], ...tune }, t = board(), list = [], foes = [], own = []; for (let i = 0; i < s.n; i++) if (s.at[i] === ON) (s.who[i] === side ? own : foes).push(i);
    const play = (c, aim, push) => { copy(s, t); shoot(t, side, c.x, c.y, c.angle + aim, c.speed * (1 + push)); settle(t); judge(t); return value(t, side, mine, theirs, H.hide, H.open); };
    const from = []; for (let k = 0; k < H.wide; k++) { const [x, y] = spot(side, H.wide > 1 ? k / (H.wide - 1) * 2 - 1 : 0); if (free(s, x, y)) from.push([x, y]); }
    const at = (x, y, tx, ty, speeds) => { const angle = Math.atan2(ty - y, tx - x); for (const speed of speeds) list.push({ x, y, angle, speed, v: 0 }); };
    for (const [x, y] of from) {
      if (!foes.length || r() < 0.3) { at(x, y, 0, 0, [35, 40, 46]); for (const o of [-0.3, 0.3]) at(x, y, -y / B.line * o, x / B.line * o, [38]); }
      for (const i of foes.concat(foes.length ? [] : own)) { const dx = s.x[i] - x, dy = s.y[i] - y, l = Math.hypot(dx, dy) || 1; for (const c of [-0.95, -0.55, -0.2, 0.2, 0.55, 0.95]) at(x, y, s.x[i] - dy / l * c * B.r, s.y[i] + dx / l * c * B.r, [Math.sqrt(2 * B.slow * l) + 12, 78, 118]); }
    }
    let k = 0; for (const c of list) { c.v = play(c, 0, 0); if (++k % 12 === 0) yield; }
    list.sort((a, b) => b.v - a.v); let best = list.slice(0, H.keep);
    const believe = function* (c, n) { let v = 0; for (let j = 0; j < n; j++) { v += play(c, H.aim * r.normal(), H.push * r.normal()); if (++k % 12 === 0) yield; } c.sum = (c.sum || 0) + v; c.n = (c.n || 0) + n; c.v = c.sum / c.n; };
    for (const c of best) yield* believe(c, H.tries); best.sort((a, b) => b.v - a.v);
    if (H.tries > 3) { const more = []; for (const c of best.slice(0, 4)) for (let j = 0; j < 4; j++) { const m = { x: c.x, y: c.y, angle: c.angle + 0.012 * r.normal(), speed: c.speed * (1 + 0.09 * r.normal()), v: 0 }; yield* believe(m, H.tries); more.push(m); } best = best.concat(more).sort((a, b) => b.v - a.v); for (const c of best.slice(0, 5)) yield* believe(c, H.tries * 2); best = best.slice(0, 5).sort((a, b) => b.v - a.v); }
    return best[0] || { x: spot(side, 0)[0], y: spot(side, 0)[1], angle: side ? Math.PI / 2 : -Math.PI / 2, speed: 40, v: 0 };
  }
  const hand = (c, name, r) => ({ ...c, angle: c.angle + HANDS[name].aim * r.normal(), speed: c.speed * (1 + HANDS[name].push * r.normal()) });

  window.Discs = { B, PEG, GONE, ON, HOLE, KEPT, board, copy, spot, free, shoot, step, settle, worth, judge, count, value, think, hand, HANDS, QUARTER };
})();
