/* Desk — the physics of Desk golf: a steel marble on a felt desk pad, W by H centimetres, with a rim round it and things lying
   on it. It doesn't go step by step: between two events (a wall, the edge of something, the hole, standing still) the marble
   rolls straight on and slows down evenly, so where and when the next one comes can be worked out. Only where something pulls or
   turns it (a fan, a magnet, a record) does it go in small steps.
   Solid things: { kind, x, y, a: turned by, hx, hy: half its size, q: how round the corners are, e: how well it bounces }.
   Things on the pad: { kind, x, y, r } or { kind, x, y, a, hx, hy }: note (slow), card (fast), spill, record, magnet, fan.
   Exposes window.Desk. */
(function () {
  'use strict';
  const W = 96, H = 60, R = 1.1, HOLE = 2, SLOW = 30, FAST = 108, G = 981;
  const DRAG = { note: 105, card: 11 }, SPIN = 78 / 60 * Math.PI * 2 * 2 / 7;             // a ball rolling on a turning disc goes round at 2/7 of its speed
  const NEVER = 1e9; let nx = 0, ny = 0;                                 // the way out of whatever cast() found

  // makes things ready: their sine and cosine, and how far they reach
  function solid(o) { o.a = o.a || 0; o.hx = o.hx || 0; o.hy = o.hy || 0; o.q = o.q || 0; if (o.e == null) o.e = 0.7; o.c = Math.cos(o.a); o.s = Math.sin(o.a); o.rad = Math.hypot(o.hx, o.hy) + o.q; return o; }
  function flat(o) { o.a = o.a || 0; o.c = Math.cos(o.a); o.s = Math.sin(o.a); o.rad = o.r || Math.hypot(o.hx, o.hy); return o; }

  // how far a ball at x, y can go in direction u, v (of length 1) before it touches o; at most max
  function cast(o, x, y, u, v, max) {
    const dx = x - o.x, dy = y - o.y, B = o.rad + R, b = dx * u + dy * v, cc = dx * dx + dy * dy - B * B; if (cc > 0 && (b > 0 || b * b < cc || -b - Math.sqrt(b * b - cc) > max)) return NEVER;
    const { c, s, hx, hy } = o, q = o.q + R, X = dx * c + dy * s, Y = dy * c - dx * s, U = u * c + v * s, V = v * c - u * s; let best = max, mx = 0, my = 0;
    if (hx || hy) {
      if (U) { const g = U < 0 ? 1 : -1, t = (g * (hx + q) - X) / U; if (t > -1e-7 && t < best && Math.abs(Y + V * t) <= hy) { best = t; mx = g; my = 0; } } if (V) { const g = V < 0 ? 1 : -1, t = (g * (hy + q) - Y) / V; if (t > -1e-7 && t < best && Math.abs(X + U * t) <= hx) { best = t; mx = 0; my = g; } }
    }
    for (let i = 0; i < 4; i++) { if (i && !hx && !hy) break; const ex = X - (i & 1 ? hx : -hx), ey = Y - (i & 2 ? hy : -hy), w = ex * U + ey * V; if (w >= 0) continue; const d = w * w - (ex * ex + ey * ey - q * q); if (d < 0) continue; const t = -w - Math.sqrt(d); if (t > -1e-7 && t < best) { best = t; mx = (ex + U * t) / q; my = (ey + V * t) / q; } }
    if (best >= max) return NEVER; nx = mx * c - my * s; ny = mx * s + my * c; return Math.max(0, best);
  }
  // is the point on a flat thing, and how far is it to its edge that way
  const on = (o, x, y) => { const dx = x - o.x, dy = y - o.y; if (o.r) return dx * dx + dy * dy < o.r * o.r; return Math.abs(dx * o.c + dy * o.s) < o.hx && Math.abs(dy * o.c - dx * o.s) < o.hy; };
  function edge(o, x, y, u, v) {
    const dx = x - o.x, dy = y - o.y; if (o.r) { const b = dx * u + dy * v, d = b * b - (dx * dx + dy * dy - o.r * o.r); if (d <= 0) return NEVER; const s = Math.sqrt(d); return -b - s > 1e-6 ? -b - s : -b + s > 1e-6 ? -b + s : NEVER; }
    const X = dx * o.c + dy * o.s, Y = dy * o.c - dx * o.s, U = u * o.c + v * o.s, V = v * o.c - u * o.s; let a = -NEVER, b = NEVER; for (const [p, d, h] of [[X, U, o.hx], [Y, V, o.hy]]) { if (Math.abs(d) < 1e-12) { if (Math.abs(p) > h) return NEVER; continue; } const t1 = (-h - p) / d, t2 = (h - p) / d; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2)); } if (a >= b) return NEVER; return a > 1e-6 ? a : b > 1e-6 ? b : NEVER;
  }
  // how fast it may be to fall into the hole, passing its middle at a distance of b: it has to drop by its own radius on the way over
  const catches = b => b >= HOLE ? 0 : Math.sqrt(G / (2 * R)) * Math.max(0, 2 * Math.sqrt(HOLE * HOLE - b * b) - R);

  // Rolls a marble on desk C from x, y with speed u, v. Gives { end: 'rest', 'hole' or 'spill', x, y, t, hits: [[t, thing or null, how
  // hard]], path: [[t, x, y, direction u, v, speed, how much it slows down]] }; without a path if quick.
  function roll(C, x, y, u, v, quick) {
    const path = quick ? null : [], hits = quick ? null : [], solids = C.solids, flats = C.flats, hx = C.hole[0], hy = C.hole[1]; let t = 0, sp = Math.hypot(u, v), over = false, touched = 0, bent = false, t0 = 0, x0 = x, y0 = y, leans = false, cx = 0, cy = 0, stuck = 0, near1 = solids, nx1 = NEVER, ny1 = 0; if (sp > 0) { u /= sp; v /= sp; }
    const out = end => { if (path) path.push([t, x, y, u, v, 0, 0]); return { end, x, y, t, hits, path, touched, bent }; };
    for (let guard = 0; guard < 6000; guard++) {
      let slow = SLOW, ax = 0, ay = 0, turn = 0, field = false; for (const o of flats) { if (o.kind === 'magnet' || o.kind === 'fan' || o.kind === 'record') { if (!on(o, x, y)) continue; field = true; if (o.kind === 'fan') { ax += o.c * o.push; ay += o.s * o.push; } else if (o.kind === 'record') turn += SPIN * o.way; else { const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1, k = o.push * (1 - d / o.r) * (1 - d / o.r); ax += dx / d * k; ay += dy / d * k; } } else if (DRAG[o.kind] && on(o, x, y)) slow = DRAG[o.kind]; }
      // pressed against something: only what pushes along it counts
      const into = leans ? Math.min(0, ax * cx + ay * cy) : 0; if (sp < 0.8 && Math.hypot(ax - into * cx, ay - into * cy) <= slow || stuck > 14) { const d = Math.hypot(x - hx, y - hy); return out(d < HOLE * 0.8 ? 'hole' : 'rest'); } if (t > 40) return out('rest');
      // held against something by a magnet or the wind, it trembles on the spot: that's as good as still
      if (field && t - t0 > 0.2) { if (Math.hypot(x - x0, y - y0) < 0.12) return out('rest'); t0 = t; x0 = x; y0 = y; }
      let far, dt = 0, s1 = sp; if (field) { bent = true; dt = Math.min(0.01, 0.4 / Math.max(sp, 1)); let p = u * sp + ax * dt, q = v * sp + ay * dt; if (turn) { const c = Math.cos(turn * dt), s = Math.sin(turn * dt), k = p * c - q * s; q = p * s + q * c; p = k; } if (leans) { const m = p * cx + q * cy; if (m < 0) { p -= m * cx; q -= m * cy; } leans = false; } const w = Math.hypot(p, q); s1 = Math.max(0, w - slow * dt); if (w > 1e-9) { u = p / w; v = q / w; } far = (sp + s1) / 2 * dt; } else far = sp * sp / (2 * slow);
      // what comes first: a wall, a thing, an edge, the hole, or nothing at all
      let s = far, what = 0, thing = null, ex = 0, ey = 0; if (u > 0) { const d = (W - R - x) / u; if (d < s) { s = Math.max(0, d); what = 1; ex = -1; ey = 0; } } else if (u < 0) { const d = (R - x) / u; if (d < s) { s = Math.max(0, d); what = 1; ex = 1; ey = 0; } } if (v > 0) { const d = (H - R - y) / v; if (d < s) { s = Math.max(0, d); what = 1; ex = 0; ey = -1; } } else if (v < 0) { const d = (R - y) / v; if (d < s) { s = Math.max(0, d); what = 1; ex = 0; ey = 1; } }
      // in small steps, only what is near can be touched
      if (field && Math.hypot(x - nx1, y - ny1) > 3) { nx1 = x; ny1 = y; near1 = solids.filter(o => Math.hypot(o.x - x, o.y - y) < o.rad + R + 5); }
      for (const o of field ? near1 : solids) { const d = cast(o, x, y, u, v, s); if (d < s) { s = d; what = 1; thing = o; ex = nx; ey = ny; } }
      const m = (hx - x) * u + (hy - y) * v, b = (hy - y) * u - (hx - x) * v, near = Math.abs(b) < HOLE; if (over && Math.hypot(x - hx, y - hy) > HOLE) over = false; if (near && !over && m > 0 && m <= s) { s = m; what = 3; thing = null; }
      for (const o of flats) { if (o.kind === 'spill') { if (on(o, x, y)) return out('spill'); const d = edge(o, x, y, u, v) + 0.25; if (d < s) { s = d; what = 4; thing = null; } } else if (!field) { const d = edge(o, x, y, u, v); if (d + 1e-5 < s) { s = d + 1e-5; what = 2; thing = null; } } }
      // there
      if (path) path.push([t, x, y, u, v, sp, field ? (sp - s1) / dt : slow]); const was = sp; if (field) { const k = far > 0 ? s / far : 1; t += dt * k; sp += (s1 - sp) * k; } else { sp = Math.sqrt(Math.max(0, sp * sp - 2 * slow * s)); t += (was - sp) / slow; } x += u * s; y += v * s; if (s > 1e-6) stuck = 0;
      if (what === 1) { const n = u * ex + v * ey, k = sp * -n, soft = field && k < 4, e = soft ? 0 : thing ? thing.e : 0.72, a = u - n * ex, c = v - n * ey, f = soft ? 1 : 0.97, p = sp * a * f + ex * k * e, q = sp * c * f + ey * k * e; if (soft) { leans = true; cx = ex; cy = ey; } stuck++; if (hits && k > (field ? 4 : 0.5)) hits.push([t, thing, k]); touched++; sp = Math.min(FAST * 1.15, Math.hypot(p, q)); if (sp > 1e-9) { u = p / sp; v = q / sp; } }
      else if (what === 3) { const w = catches(Math.abs(b)); if (sp < w) { x = hx; y = hy; return out('hole'); } over = true; const k = Math.min(0.5, 0.3 * Math.abs(b) / HOLE * Math.pow(catches(0) / Math.max(1, sp), 2)) * Math.sign(b), c = Math.cos(k), q = Math.sin(k), p = u * c - v * q; v = u * q + v * c; u = p; sp *= 0.88; if (hits) hits.push([t, 'hole', sp]); }
      else if (what === 4) return out('spill');
    }
    return out('rest');
  }
  // where a marble on this path is after t seconds, and how fast
  function along(path, t, from = 0) { let i = from; while (i < path.length - 1 && path[i + 1][0] <= t) i++; const [t0, x, y, u, v, sp, a] = path[i], q = Math.max(0, Math.min(t - t0, i < path.length - 1 ? path[i + 1][0] - t0 : 0)), d = sp * q - a * q * q / 2; return { x: x + u * d, y: y + v * d, u, v, sp: Math.max(0, sp - a * q), i }; }

  // ------------------------------------------------------------------ how things lie to each other
  const corners = o => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => { const X = a * o.hx, Y = b * o.hy; return [o.x + X * o.c - Y * o.s, o.y + X * o.s + Y * o.c]; });
  // from a point to a solid thing; below 0 inside it
  function reach(o, x, y) { const dx = x - o.x, dy = y - o.y, X = Math.abs(dx * o.c + dy * o.s) - o.hx, Y = Math.abs(dy * o.c - dx * o.s) - o.hy; return Math.hypot(Math.max(0, X), Math.max(0, Y)) + Math.min(0, Math.max(X, Y)) - o.q; }
  // between two solid things; 0 if they overlap
  function apart(p, q) {
    if (Math.hypot(p.x - q.x, p.y - q.y) > p.rad + q.rad + 30) return 30; const A = corners(p), B = corners(q); let cut = true; for (const [c, s] of [[p.c, p.s], [-p.s, p.c], [q.c, q.s], [-q.s, q.c]]) { const f = l => { let a = NEVER, b = -NEVER; for (const [x, y] of l) { const d = x * c + y * s; if (d < a) a = d; if (d > b) b = d; } return [a, b]; }, [a, b] = f(A), [d, e] = f(B); if (b < d || e < a) { cut = false; break; } } if (cut) return 0; const bare = (o, l) => { let m = NEVER; for (const [x, y] of l) m = Math.min(m, reach(o, x, y) + o.q); return m; }; return Math.max(0, Math.min(bare(p, B), bare(q, A)) - p.q - q.q);
  }

  window.Desk = { W, H, R, HOLE, SLOW, FAST, SPIN, solid, flat, cast, on, edge, roll, along, reach, apart, corners, catches };
})();
