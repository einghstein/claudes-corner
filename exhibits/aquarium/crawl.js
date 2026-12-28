/* Crawl — how shrimp live: walking over sand, stones, wood and leaves and picking at everything, swimming from one
   to the next, shooting off backwards when startled, crowding round food, shedding their shells, carrying eggs.
   life.js hands over every animal whose family crawls, but for the snails: those are in glide.js. Exposes window.Crawl. */
(function () {
  'use strict';
  const C = window.Corner, TK = window.Tank, TAU = Math.PI * 2, R = Math.random, STAND = window.Shrimp.STAND;
  const SAND = -1, WATER = -2;                                          // where one is, when it isn't on path 0, 1, 2 …
  const CARRY = 3, SOFT = 0.3, WAFER = 0.62;                            // days with eggs; days until a new shell is hard; a wafer's radius in cm
  const LIKES = { rock: 1, wood: 1.3, leaf: 0.5, stem: 0.32 };
  const Q = {}, Q1 = {}, Q2 = {};
  const ease = (a, b, k) => a + (b - a) * Math.min(1, k), angle = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  const toward = (a, b, most) => a + C.clamp(angle(b - a), -most, most);
  const inside = (T, f) => { f.x = C.clamp(f.x, 0.8, T.W - 0.8); f.z = C.clamp(f.z, 0.7, T.Dz - 1.2); };

  // ------------------------------------------------------------------ places
  // A place is { on: SAND, x, z } or { on: a path, u, side, inset }; a shrimp holding on somewhere is one too.
  function where(T, s, q) {
    if (s.on < 0) { q.x = s.x; q.z = s.z; q.y = TK.floorY(T, s.x, s.z); q.nx = 0; q.ny = 1; q.tx = 1; q.ty = 0; }
    else { const o = T.paths[s.on]; TK.onPath(T, o, s.u, s.side, s.inset, T.time, q); q.z = o.z; }
    return q;
  }
  const buried = (T, x, z) => T.solid.rocks.some(r => { const a = (x - r.x) / (r.rx + 0.5), b = (z - r.z) / (r.rz * 0.6 + 0.5); return a * a + b * b < 1; });
  function onSand(T, x, z, near, far) {
    for (let i = 0; i < 12; i++) {
      const d = C.lerp(near, far, R()), a = (R() - 0.5) * 1.7 + (R() < 0.5 ? Math.PI : 0), nx = C.clamp(x + Math.cos(a) * d, 1.6, T.W - 1.6), nz = C.clamp(z + Math.sin(a) * d * 0.8, 0.9, T.Dz * 0.86);
      if (!buried(T, nx, nz)) return { on: SAND, x: nx, z: nz };
    }
    return { on: SAND, x: C.clamp(x, 1.6, T.W - 1.6), z: 1 + R() * 3 };
  }
  const span = (o, side) => o.b[side || 1] - o.a[side || 1], on = (o, side, u) => span(o, side) > 1 && u >= o.a[side] && u <= o.b[side];
  const upper = (o, q) => o.kind === 'stem' ? (R() < 0.5 ? 1 : -1) : (q.tx > 0) === (o.kind !== 'wood' || R() > 0.13) ? 1 : -1;    // now and then underneath a limb
  function aloft(T, from, reach) {
    if (!T.paths.length) return null;
    for (let i = 0; i < 16; i++) {
      let w = R() * T.likes[T.likes.length - 1], j = 0; while (T.likes[j] < w) j++;
      const o = T.paths[j], s = { on: j, u: o.a[1] + span(o) * (0.08 + 0.84 * R()), side: 1, inset: o.kind === 'rock' && R() < 0.6 ? 0.12 + R() * 0.42 : 0 };
      where(T, s, Q1);
      if (Q1.y > T.H - 4 || Q1.x < 1.5 || Q1.x > T.W - 1.5 || reach < 1e3 && Math.hypot(Q1.x - from.x, Q1.y - from.y, Q1.z - from.z) > reach) continue;
      s.side = upper(o, Q1); if (!on(o, s.side, s.u)) s.side = -s.side;
      if (on(o, s.side, s.u)) return s;
    }
    return null;
  }
  // where a path comes out of the sand nearest to x, if it does anywhere; for wood only on top of it, not underneath
  function foot(T, o, x) {
    let best = null;
    for (const side of o.kind === 'stem' && R() < 0.5 ? [-1, 1] : [1, -1]) for (const end of [1, -1]) {
      if (span(o, side) < 2 || !(end > 0 ? o.sa : o.sb)[side]) continue;
      const u = end > 0 ? o.a[side] : o.b[side]; TK.onPath(T, o, u, side, 0, T.time, Q);
      if (o.kind === 'wood' && Q.ny < 0) continue;
      const d = Math.abs(Q.x - x); if (!best || d < best.d - 1e-6) best = { d, u, side, end, x: Q.x, z: o.front - (o.kind === 'rock' ? 0.25 : 0.1) };
    }
    return best;
  }

  // the tank's lines change with its size; everyone keeps their place on them
  function refit(T) {
    const old = T.paths; T.paths = TK.paths(T);
    let sum = 0; T.likes = T.paths.map(o => sum += span(o) > 4 ? span(o) * LIKES[o.kind] : 0);      // the small ones are left alone
    const same = old && old.length === T.paths.length && old.every((o, i) => o.kind === T.paths[i].kind);
    for (const f of T.fish) if (f.glides) window.Glide.refit(T, f, old, same); else if (f.crawls) {
      f.goal = null; f.going = false; if (f.mode !== 'graze' && f.mode !== 'fall') f.mode = f.on === WATER ? 'fall' : 'graze';
      if (f.on >= 0) { const now = T.paths[f.on]; if (same && span(now, f.side) > 1) f.u = C.clamp(f.u * now.len / old[f.on].len, now.a[f.side], now.b[f.side]); else { place(T, f); continue; } }
      inside(T, f); hold(T, f, 1);
    }
    for (const s of T.shells) { s.x = C.clamp(s.x, 1, T.W - 1); s.z = C.clamp(s.z, 1, T.Dz - 1); s.y = Math.max(s.y, TK.floorY(T, s.x, s.z)); }
  }

  // ------------------------------------------------------------------ a new one
  function init(T, f) {
    Object.assign(f, { crawls: true, on: WATER, u: 0, side: 1, inset: 0, dir: 1, yaw: R() < 0.5 ? 0 : Math.PI, tilt: 0, high: 0, lift: 0, curl: 0, walk: R(), stride: 0, pick: R(), picking: 1, fan: R(), fanning: 0.1, feel: R() * 9,
      mode: 'graze', nt: R() * 3, going: false, goal: null, vx: 0, vy: 0, vz: 0, calm: 0, hide: 0, soft: 0, saddle: 0, moult: 0, clutch: 0, front: 0, q: { x: f.x, y: f.y, nx: 0, ny: 1, tx: 1, ty: 0 } });
    f.moult = shellAge(T, f) * R();
  }
  function place(T, f) {
    const s = R() < 0.58 ? aloft(T, f, 1e9) : null, x = C.lerp(2, T.W - 2, R()), z = C.lerp(1.2, T.Dz * 0.7, R());
    take(T, f, s || onSand(T, x, z, 0, 6)); hold(T, f, 1);
    f.mode = 'graze'; f.going = false; f.nt = R() * 4;
  }
  // the place to hold on to that is nearest to f, if one is near
  function nearest(T, f) {
    let best = null, bd = 2.2;
    T.paths.forEach((o, j) => { for (const side of o.kind === 'rock' ? [1] : [1, -1]) if (span(o, side) > 1) for (let u = o.a[side]; u <= o.b[side]; u += 1) { TK.onPath(T, o, u, side, 0, T.time, Q); const d = Math.hypot(Q.x - f.x, Q.y - f.y, (o.z - f.z) * 0.7); if (d < bd) { bd = d; best = { on: j, u, side, inset: 0 }; } } });
    return best;
  }
  // near where it was when the page was closed
  function resume(T, f) {
    const best = nearest(T, f);
    if (best && f.y > TK.floorY(T, f.x, f.z) + 0.8) take(T, f, best); else take(T, f, buried(T, f.x, f.z) ? onSand(T, f.x, f.z, 3, 12) : { on: SAND, x: f.x, z: f.z });
    hold(T, f, 1);
  }
  const adult = sp => sp.life * 0.12;
  const shellAge = (T, f) => { const sp = T.sp[f.s], k = C.clamp(f.age / adult(sp), 0, 1); return (1.4 + 3.6 * k) * (0.8 + 0.4 * R()); };

  // ------------------------------------------------------------------ holding on and letting go
  function take(T, f, s) {
    f.on = s.on; if (s.on >= 0) { f.u = s.u; f.side = s.side; f.inset = s.inset || 0; } else { f.x = s.x; f.z = s.z; }
    f.high = STAND; f.vx = f.vy = f.vz = 0; f.v = 0;
    if (s.on >= 0) { where(T, f, Q); f.dir = Math.cos(f.yaw) * Q.tx + 0.3 * Q.ty >= 0 ? 1 : -1; }
  }
  // k: how fast it slides into place (1: at once)
  function hold(T, f, k) {
    if (f.on === WATER) return;
    const q = where(T, f, f.q), L = f.len || 1; let yaw = f.yaw, tilt;
    if (f.on >= 0) {
      const o = T.paths[f.on]; let tx = q.tx, ty = q.ty, nx = q.nx, ny = q.ny;
      if (o.pts) {                                                      // the way the ground runs under the whole animal, not just under its middle
        TK.onPath(T, o, f.u - L * 0.26, f.side, f.inset, T.time, Q1); TK.onPath(T, o, f.u + L * 0.26, f.side, f.inset, T.time, Q2);
        const ex = Q2.x - Q1.x, ey = Q2.y - Q1.y, d = Math.hypot(ex, ey);
        if (d > 0.05) { const out = q.nx * -q.ty + q.ny * q.tx > 0 ? 1 : -1; tx = ex / d; ty = ey / d; nx = -ty * out; ny = tx * out; }
      }
      const hx = tx * f.dir, hy = ty * f.dir, right = hx * ny - hy * nx > 0;
      yaw = right ? 0 : Math.PI; tilt = right ? -Math.atan2(hy, hx) : Math.atan2(hy, -hx);
      q.nx = nx; q.ny = ny; f.front = o.front - (f.id % 40) * 0.001;
      f.yaw = toward(f.yaw, yaw, k >= 1 ? 9 : k * 0.55);
    } else {
      const c = Math.cos(f.yaw), d = L * 0.3, m = (TK.floorY(T, f.x + c * d, f.z + Math.sin(f.yaw) * d) - TK.floorY(T, f.x - c * d, f.z - Math.sin(f.yaw) * d)) / (2 * d);
      tilt = (c < 0 ? 1 : -1) * Math.atan(m); f.front = f.z;
    }
    f.tilt = k >= 1 ? tilt : f.tilt + angle(tilt - f.tilt) * Math.min(1, k * 0.8);
    f.x = ease(f.x, q.x, k); f.y = ease(f.y, q.y, k);
    f.z = k >= 1 ? q.z : f.z + C.clamp((q.z - f.z) * k, -k, k);             // coming down on a stone it may have some way to go in depth
  }
  function letGo(f) {
    if (f.on === WATER) return;
    const L = f.len; f.x += f.q.nx * STAND * L; f.y += f.q.ny * STAND * L; f.on = WATER; f.high = 0; f.going = false;
    f.vx = f.q.nx * 2.5; f.vy = f.q.ny * 2.5 + 1.2; f.vz = 0;
  }
  function swimTo(T, f, s, hurry) { letGo(f); f.mode = 'swim'; f.goal = s; f.hurry = hurry || 1; f.nt = 14; }
  function drop(f) { if (f.food) { if (f.food.held === f.id) f.food.held = 0; f.food = null; } }

  // something frightens it at x, y, z
  function startle(f, x, y, z, amt) {
    if (amt < 0.3 || f.calm > 0 || f.mode === 'dart' || f.mode === 'arrive') return;
    letGo(f); drop(f);
    const ex = f.x - x, ey = f.y - y, ez = f.z - z, d = Math.hypot(ex, ey, ez) || 1, bx = -Math.cos(f.yaw), bz = -Math.sin(f.yaw);
    dart(f, ex / d * 0.8 + bx, Math.max(0.2, ey / d * 0.4) + 0.25 + R() * 0.35, ez / d * 0.8 + bz * 0.8, 24 + 22 * amt, 1 + (amt > 0.45 ? 1 : 0) + (R() < amt * 0.7 ? 1 : 0));
    f.calm = 1.4;
  }
  function dart(f, dx, dy, dz, push, flicks) { const n = Math.hypot(dx, dy, dz) || 1; f.ex = dx / n; f.ey = dy / n; f.ez = dz / n; f.push = push * Math.sqrt((f.len || 1) / 3); f.flicks = flicks; f.beat = 0; f.mode = 'dart'; f.goal = null; f.going = false; }

  // ------------------------------------------------------------------ what one does next
  function next(T, f, sp) {
    const L = f.len, p = R(), young = f.age < adult(sp) * 0.5;
    f.going = false; f.goal = null;
    if (f.hide > 0) {                                                   // a soft one waits behind the plants
      if (!f.hidden) { f.hidden = true; const c = T.cover.filter(c => c.kind !== 'float' && c.z < T.Dz - 4); if (c.length) { const s = c[Math.floor(R() * c.length)]; swimTo(T, f, { on: SAND, x: C.clamp(s.x + (R() - 0.5) * s.r, 1.6, T.W - 1.6), z: Math.min(T.Dz - 2, s.z + 1 + R()) }, 1.2); return; } }
      f.nt = 3 + R() * 5; return;
    }
    const far = f.gravid >= 0 ? 0.35 : young ? 0.45 : 1;                // mothers and the young keep still
    if (f.on === SAND) {
      if (p < 0.6 - 0.2 * T.light) { go(f, onSand(T, f.x, f.z, L * 0.8, L * 3.4)); return; }
      if (p < 0.8) {                                                    // on foot to something it can climb
        let best = null, bd = 13;
        for (let i = 0; i < 9 && T.paths.length; i++) { const j = Math.floor(R() * T.paths.length), o = T.paths[j], a = span(o) > 4 && foot(T, o, f.x); if (!a) continue; const d = Math.hypot(a.x - f.x, a.z - f.z); if (d < bd) { bd = d; best = { on: SAND, x: a.x, z: a.z, then: j }; } }
        if (best) { go(f, best); f.nt = 14; return; }
      }
      if (R() < far * 0.6) { swimTo(T, f, aloft(T, f, 50) || onSand(T, f.x, f.z, 8, 30)); return; }
      f.nt = 2 + R() * 5; return;
    }
    const o = T.paths[f.on];
    if (p < 0.85 || R() > far) {                                        // on along the same thing, a little way
      if (o.kind === 'rock' && R() < 0.5) f.shift = C.clamp(f.inset + (R() - 0.5) * 0.3, 0, 0.55);
      let to = f.u + (R() < 0.72 ? f.dir : -f.dir) * L * (0.5 + R() * 2.2);
      if ((to < o.a[f.side] || to > o.b[f.side]) && R() < 0.5) to = f.u + (to < o.a[f.side] ? 1 : -1) * L * (0.6 + R());
      f.to = to; f.going = true; f.nt = 12; return;
    }
    swimTo(T, f, R() < 0.55 ? aloft(T, f, 45) || onSand(T, f.x, f.z, 4, 24) : onSand(T, f.x, Math.min(f.z, T.Dz * 0.5), 4, 24));
  }
  const go = (f, s) => { f.goal = s; f.going = true; f.nt = 9; };
  const rest = (f, a, b) => { f.going = false; f.nt = a + R() * (b - a); };

  // food it can smell: a wafer from across the tank, a little later the further away it is
  function sniff(T, f) {
    let best = null, bd = 1e9;
    for (const p of T.food) {
      if (p.gone || !p.rest || p.held && p.held !== f.id) continue;
      const d = Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z), wafer = p.kind === 'wafer';
      if (d > (wafer ? Math.min(120, p.t * 7) : 13 + 8 * f.hunger) || wafer && (p.guests || 0) > 13) continue;
      if (d + (wafer ? 0 : 5) < bd) { bd = d + (wafer ? 0 : 5); best = p; }
    }
    return best;
  }

  // ------------------------------------------------------------------ one step of time for one shrimp
  function think(T, f, dt) {
    const sp = T.sp[f.s], L = f.len, stroll = L * 0.46;
    f.calm -= dt; f.hide -= dt; if (f.hide <= 0) f.hidden = false;
    // what the body is doing: these are eased into below
    let curl = 0, lift = 0, fanning = f.gravid >= 0 ? 0.75 : 0.12 + 0.12 * Math.sin(T.time * 0.23 + f.wseed), fanRate = f.gravid >= 0 ? 2.6 : 1.3, picking = 1, pickRate = 1.9, stride = 0, feel = 1.4, quick = 6;
    const grounded = f.on !== WATER;

    if (grounded && (f.ft -= dt) < 0) {
      f.ft = 0.5 + R() * 0.5;
      if (f.mode === 'graze' && f.hide <= 0 && f.hunger > 0.08) { const p = sniff(T, f); if (p) meal(T, f, p); }
      // the big ones that eat small things are watched
      for (const o of T.fish) if (!o.crawls && !o.dead && T.sp[o.s].eatsFry >= 0.5 && o.len > L * 2 && o.v > 2 && Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z) < 3 + o.len * 0.45) { startle(f, o.x, o.y, o.z, 0.35 + 0.3 * R()); break; }
    }
    switch (f.mode) {
      case 'graze': {
        f.nt -= dt;
        if (!f.going) { f.v = ease(f.v, 0, dt * 8); if (f.nt < 0) next(T, f, sp); break; }
        picking = 0.45;
        if (f.on === SAND) {
          const s = f.goal, ex = s.x - f.x, ez = s.z - f.z, d = Math.hypot(ex, ez), want = Math.atan2(ez, ex);
          f.yaw = toward(f.yaw, want, dt * 3.4);
          f.v = ease(f.v, stroll * Math.max(0, Math.cos(angle(want - f.yaw))), dt * 6);
          f.x += Math.cos(f.yaw) * f.v * dt; f.z += Math.sin(f.yaw) * f.v * dt;
          for (const r of T.solid.rocks) { const a = (f.x - r.x) / (r.rx + 0.2), b = (f.z - r.z) / (r.rz * 0.6 + 0.2), q = a * a + b * b; if (q < 1) { const k = 1 / Math.sqrt(q + 1e-6), m = dt * 9; f.x += C.clamp(r.x + a * k * (r.rx + 0.2) - f.x, -m, m); f.z += C.clamp(r.z + b * k * (r.rz * 0.6 + 0.2) - f.z, -m, m); } }
          if (d < Math.max(0.25, L * 0.12)) {
            if (s.then != null) { const o = T.paths[s.then], a = foot(T, o, f.x); f.on = s.then; f.u = a.u; f.side = a.side; f.inset = 0; f.dir = a.end; f.to = a.u + a.end * span(o, a.side) * (0.1 + 0.5 * R()); f.goal = null; f.nt = 16; }
            else rest(f, 1.5, 7);
          } else if (f.nt < 0) rest(f, 1, 4);
        } else {
          const o = T.paths[f.on], d = f.to - f.u, was = f.u, a = o.a[f.side], b = o.b[f.side];
          f.dir = d < 0 ? -1 : 1;
          const facing = Math.abs(Math.cos(f.yaw)) > 0.8 ? 1 : 0;       // turned round first
          f.v = ease(f.v, stroll * 0.85 * facing, dt * 6); f.u = C.clamp(f.u + f.dir * Math.min(Math.abs(d), f.v * dt), a, b);
          if (f.shift != null) { f.inset = ease(f.inset, f.shift, dt * 0.8); if (Math.abs(f.inset - f.shift) < 0.01) f.shift = null; }
          // a side branch on the way
          if (o.kind === 'wood') for (let j = f.on + 1; j < T.paths.length && T.paths[j].kind === 'wood' && T.paths[j].i === o.i; j++) { const c = T.paths[j]; if (c.up === f.on && (was - c.at) * (f.u - c.at) <= 0 && was !== f.u && R() < 0.4 && climb(T, f, j, 0, c.len * (0.3 + 0.6 * R()))) return finish(); }
          if ((f.u <= a || f.u >= b) && Math.abs(d) > 0.01) {             // as far as it goes, and it would like to go on
            const low = f.u <= a;
            if (low && !a && o.kind === 'wood' && o.up >= 0 && climb(T, f, o.up, o.at, o.at + (R() < 0.5 ? -1 : 1) * L * (1 + R() * 2))) return finish();
            if ((low ? o.sa : o.sb)[f.side]) {                            // down on the sand, and straight on
              const way = Math.cos(f.yaw) < 0 ? -1 : 1; f.on = SAND; f.yaw = way < 0 ? Math.PI : 0;
              go(f, { on: SAND, x: C.clamp(f.x + way * L * (0.7 + R()), 1.6, T.W - 1.6), z: C.clamp(o.front - 0.2 - R() * 2, 0.9, T.Dz - 2) }); return finish();
            }
            if (!low && o.kind !== 'rock' && b === o.len && o.b[-f.side] === o.len && R() < 0.3) f.side = -f.side;    // round the tip and back underneath
            rest(f, 1, 6); break;
          }
          if (Math.abs(d) < 0.12 || f.nt < 0) rest(f, 1.5, 8);
        }
        break;
      }
      case 'eat': {
        const p = f.food;
        f.nt -= dt; f.hunger = Math.max(0, f.hunger - dt * 0.012); pickRate = 3.1; feel = 2.4;
        if (!p || p.gone || f.nt < 0 || f.hunger < 0.02 || Math.hypot(p.x - f.x, p.z - f.z) > 6) { drop(f); f.mode = 'graze'; rest(f, 0.5, 3); break; }
        if (p.held === f.id) { if (f.nt < 0.4) { p.gone = true; f.hunger = Math.max(0, f.hunger - 0.06); } f.v = 0; break; }
        // a place at the rim, facing the middle; those already there shuffle along
        const r = WAFER * Math.sqrt(p.left), out = f.perch ? r * 0.45 : r + L * 0.17;
        for (const o of T.fish) if (o !== f && o.crawls && o.food === p && o.mode === 'eat' && !o.perch === !f.perch) { const a = angle(f.slot - o.slot), lim = f.perch ? 1.6 : Math.min(0.9, L * 0.3 / Math.max(0.5, out)); if (Math.abs(a) < lim) f.slot += (a < 0 ? -1 : 1) * dt * 0.9; }
        const wx = p.x + Math.cos(f.slot) * out, wz = p.z + Math.sin(f.slot) * out * 0.75, ex = wx - f.x, ez = wz - f.z, d = Math.hypot(ex, ez), step = Math.min(d, L * 0.8 * dt);
        if (d > 1e-3) { f.x += ex / d * step; f.z += ez / d * step; } stride = d > 0.08 ? 0.8 : 0; f.v = stride * L * 0.5;
        f.yaw = toward(f.yaw, d > 0.8 ? Math.atan2(ez, ex) : Math.atan2(p.z - f.z, p.x - f.x), dt * 4);
        if (d < 0.5) p.left -= dt * 0.0042 * Math.min(1, L / 2.6);
        if (p.left <= 0.04) p.gone = true;
        break;
      }
      case 'swim': case 'seek': {
        const seek = f.mode === 'seek', s = f.goal; let gx, gy, gz, vmax = (seek ? 9 : 5.2) * Math.sqrt(L / 3) * (f.hurry || 1);
        f.nt -= dt;
        if (seek) {
          const her = T.scent && T.scent.s === f.s ? T.fish.find(o => o.id === T.scent.id && !o.dead) : null;
          if (!her || f.nt < 0) { f.mode = 'fall'; break; }
          if ((f.turnAt -= dt) < 0) { f.turnAt = 0.5 + R() * 0.9; const k = C.clamp(1 - (T.time - T.scent.t) / 26, 0, 1); f.sx = C.clamp(her.x + (R() - 0.5) * 60 * k, 3, T.W - 3); f.sz = C.clamp(her.z + (R() - 0.5) * 26 * k, 2, T.Dz - 3); f.sy = C.clamp(her.y + 1 + R() * 16 * k, TK.floorY(T, f.sx, f.sz) + 2, T.H * 0.75); }
          gx = f.sx; gy = f.sy; gz = f.sz;
          if (T.time - T.scent.t > 14 && Math.hypot(her.x - f.x, her.y - f.y, her.z - f.z) < 3.4) { meet(T, her, f); f.mode = 'fall'; break; }
        } else { where(T, s, Q); gx = Q.x + Q.nx * STAND * L; gy = Q.y + Q.ny * STAND * L; gz = Q.z; }
        let ex = gx - f.x, ey = gy - f.y, ez = gz - f.z; const d = Math.hypot(ex, ey, ez);
        if (!seek && d < 0.4) { take(T, f, s); f.mode = 'graze'; rest(f, 0.4, 3); if (s.meal) sit(f, s.meal); break; }
        if (!seek && f.nt < 0) { f.mode = 'fall'; break; }
        const v = seek ? vmax : Math.min(vmax, 1.3 + d * 1.9);
        ey += seek ? 0 : Math.min(6, Math.max(0, d - 3) * 0.4);         // over things, not through them
        const n = Math.hypot(ex, ey, ez) || 1; let wx = ex / n * v, wy = ey / n * v, wz = ez / n * v;
        const own = !seek && s.on >= 0 && T.paths[s.on].kind === 'rock' ? T.paths[s.on].i : -1;
        T.solid.rocks.forEach((r, i) => { if (i === own) return; const a = (f.x - r.x) / (r.rx + 0.8), b = (f.y - r.y) / (r.ry + 0.8), c = (f.z - r.z) / (r.rz + 0.8), q = a * a + b * b + c * c; if (q < 1.3) { const k = (1.3 - q) * 9 / Math.sqrt(q + 1e-6); wx += a * k; wy += (b + 0.6) * k; wz += c * k; } });
        const k = dt * (d < 2 ? 8 : 3.4); f.vx = ease(f.vx, wx, k); f.vy = ease(f.vy, wy, k); f.vz = ease(f.vz, wz, k);
        lift = 1; curl = -0.9; fanning = 1; fanRate = 6.5; picking = 0; feel = 2.6;
        swimPose(f, dt, 5);
        break;
      }
      case 'dart': {
        if ((f.beat -= dt) <= 0) {
          if (f.flicks-- <= 0) { f.mode = 'fall'; break; }
          f.beat = 0.23; f.vx = f.ex * f.push; f.vy = f.ey * f.push; f.vz = f.ez * f.push; f.push *= 0.86; f.ey += (R() - 0.4) * 0.35;
        }
        const drag = Math.exp(-6.5 * dt); f.vx *= drag; f.vy *= drag; f.vz *= drag;
        curl = f.beat > 0.14 ? 1 : 0.1; lift = 1; quick = 30; fanning = 0; picking = 0; feel = 0.5;
        f.tilt += angle((Math.cos(f.yaw) < 0 ? -1 : 1) * -0.25 - f.tilt) * Math.min(1, dt * 10);
        break;
      }
      case 'arrive': case 'fall': {
        const slow = Math.exp(-1.7 * dt); f.vx *= slow; f.vz *= slow; f.vy = ease(f.vy, -3 - 0.5 * Math.sin(T.time * 3 + f.wseed), dt * 2.6);
        lift = 0.35; curl = -0.15; fanning = 0.5; fanRate = 3; picking = 0; feel = 2;
        f.tilt += angle(-f.tilt) * Math.min(1, dt * 3); f.yaw = toward(f.yaw, Math.cos(f.yaw) < 0 ? Math.PI : 0, dt * 2);
        const s = below(T, f, dt); if (s) { take(T, f, s); f.mode = 'graze'; rest(f, 1, 4); }
        break;
      }
      case 'shed': {
        f.nt -= dt; curl = 0.3 + 0.4 * Math.sin(T.time * 8 + f.wseed); quick = 14; picking = 0; fanning = 0.9; fanRate = 5; f.v = 0;
        if (f.nt < 0) slip(T, f, sp);
        break;
      }
      default: f.mode = 'graze';
    }
    return finish();

    function finish() {
      if (f.on === WATER) {
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.v = Math.hypot(f.vx, f.vy, f.vz); f.high = 0;
        if (!f.goal && f.mode !== 'seek') for (const r of T.solid.rocks) {      // thrown against a stone it slides off, sooner to the front than to the back
          const a = (f.x - r.x) / r.rx, b = (f.y - r.y) / r.ry, c = (f.z - r.z) / r.rz - 0.15, q = a * a + b * b + c * c; if (q >= 1) continue;
          const k = dt * 16 / Math.sqrt(q + 1e-4); f.x += a * k; f.y += Math.max(0, b) * k; f.z += c * k;
        }
        inside(T, f);
        f.y = C.clamp(f.y, TK.floorY(T, f.x, f.z) + STAND * L * 0.9, T.H - 1); f.front = f.z;
      } else {
        if (f.mode !== 'eat') for (const o of T.fish) if (o !== f && o.crawls && o.on === f.on && o.mode !== 'shed') {    // elbow room
          const lim = (L + o.len) * 0.27;
          if (f.on === SAND) { const ex = f.x - o.x, ez = (f.z - o.z) * 1.6, d = Math.hypot(ex, ez); if (d < lim && d > 1e-4) { f.x += ex / d * (lim - d) * dt * 1.6; f.z += ez / d * (lim - d) * dt; } }
          else if (o.side === f.side && Math.abs(o.inset - f.inset) < 0.14 && !f.going) { const e = f.u - o.u; if (Math.abs(e) < lim) f.u = C.clamp(f.u + (e < 0 || !e && f.id < o.id ? -1 : 1) * (lim - Math.abs(e)) * dt * 0.9, T.paths[f.on].a[f.side], T.paths[f.on].b[f.side]); }
        }
        if (f.on === SAND) inside(T, f);
        hold(T, f, dt * 13);
        if (f.mode === 'eat' && f.perch && f.food) { f.y += WAFER * 0.36 * Math.min(1, dt * 13); f.front = f.food.z - 0.02; }
        stride = Math.max(stride, C.clamp(f.v / (L * 0.3), 0, 1));
        f.walk = (f.walk + f.v * dt * 7 / L) % 1;
      }
      const p = f.food; if (p && p.held === f.id) { const c = Math.cos(f.yaw), reach = L * 0.3; p.x = f.x + c * Math.cos(f.tilt) * reach; p.y = f.y + L * 0.05 + (c < 0 ? 1 : -1) * -Math.sin(f.tilt) * reach * Math.abs(c); p.z = f.z + Math.sin(f.yaw) * reach - 0.05; }
      f.curl = ease(f.curl, curl, dt * quick); f.lift = ease(f.lift, lift, dt * 8); f.fanning = ease(f.fanning, fanning, dt * 4); f.picking = ease(f.picking, picking, dt * 6); f.stride = ease(f.stride, stride, dt * 9);
      f.fan = (f.fan + dt * fanRate) % 1; f.pick += dt * pickRate * (0.75 + 0.5 * C.clamp(Math.sin(T.time * 0.9 + f.wseed * 3) + 0.6, 0, 1)); f.feel += dt * feel;
      f.hx = Math.cos(f.yaw); f.hz = Math.sin(f.yaw); f.hy = 0;
    }
  }
  function swimPose(f, dt, rate) {
    const flat = Math.hypot(f.vx, f.vz);
    if (flat > 0.6) f.yaw = toward(f.yaw, Math.atan2(f.vz, f.vx), dt * rate);
    const pitch = C.clamp(Math.atan2(f.vy, flat + 1), -0.8, 0.8) * 0.8;
    f.tilt += angle((Math.cos(f.yaw) < 0 ? 1 : -1) * pitch - f.tilt) * Math.min(1, dt * 5);
  }
  // onto another limb, taking hold of the side that is nearer
  function climb(T, f, j, u, to) {
    const o = T.paths[j]; TK.onPath(T, o, u + 0.5, 1, 0, T.time, Q1); TK.onPath(T, o, u + 0.5, -1, 0, T.time, Q2);
    let side = Math.hypot(Q1.x - f.x, Q1.y - f.y) < Math.hypot(Q2.x - f.x, Q2.y - f.y) ? 1 : -1; if (!on(o, side, u)) side = -side;
    if (!on(o, side, u)) return false;
    f.side = side; f.on = j; f.u = u; f.to = C.clamp(to, o.a[side], o.b[side]); f.going = true; f.nt = 12;
    return true;
  }

  // what a sinking shrimp comes down on: a stone, a limb or a leaf that it brushes past, or the sand
  function below(T, f, dt) {
    const L = f.len, y = f.y - STAND * L;
    for (let j = 0; j < T.paths.length; j++) {
      const o = T.paths[j]; if (o.kind !== 'rock') continue;
      const r = T.solid.rocks[o.i]; if (Math.abs(f.x - r.x) > r.rx || Math.abs(f.z - r.z) > r.rz + 0.6) continue;
      for (let i = 1; i < o.pts.length; i++) { const a = o.pts[i - 1], b = o.pts[i]; if ((a[0] - f.x) * (b[0] - f.x) > 0 || a[0] <= b[0]) continue; const k = (a[0] - f.x) / (a[0] - b[0] || 1), h = a[1] + (b[1] - a[1]) * k, u = o.cum[i - 1] + (o.cum[i] - o.cum[i - 1]) * k; if (y <= h && y > h - 1.6 && on(o, 1, u)) return { on: j, u, side: 1, inset: 0 }; }
    }
    if (R() < dt * 5 && T.paths.length) for (let i = 0; i < 6; i++) { const j = Math.floor(R() * T.paths.length), o = T.paths[j]; if (o.kind === 'rock' || Math.abs(o.z - f.z) > 4) continue; for (let u = o.a[1] + 0.3; u < o.b[1]; u += 0.8) { TK.onPath(T, o, u, 1, 0, T.time, Q); if (Math.hypot(Q.x - f.x, Q.y - y) < 0.7) { const side = upper(o, Q); if (on(o, side, u)) return { on: j, u, side, inset: 0 }; } } }
    return y <= TK.floorY(T, f.x, f.z) + 0.02 ? { on: SAND, x: f.x, z: f.z } : null;
  }

  // ------------------------------------------------------------------ meals
  function meal(T, f, p) {
    const d = Math.hypot(p.x - f.x, p.z - f.z), a = Math.atan2((f.z - p.z) * 1.3, f.x - p.x) + (R() - 0.5) * 0.8, out = (p.kind === 'wafer' ? WAFER : 0.1) + f.len * (p.kind === 'wafer' ? 0.5 : 0.24), s = { on: SAND, x: C.clamp(p.x + Math.cos(a) * out, 1, T.W - 1), z: C.clamp(p.z + Math.sin(a) * out, 0.8, T.Dz - 1.4), meal: p };
    if (d < out + 1 && f.on === SAND) { sit(f, p); return; }
    if (f.on === SAND && d < 5) { f.food = p; f.mode = 'eat'; f.nt = 30; f.slot = a; f.perch = false; return; }
    swimTo(T, f, s, 1.25);
  }
  function sit(f, p) {
    if (p.gone || p.held) return;
    f.food = p; f.mode = 'eat'; f.slot = Math.atan2(f.z - p.z, f.x - p.x);
    if (p.kind === 'wafer') { f.nt = 20 + R() * 25; f.perch = R() < 0.2; }
    else { p.held = f.id; f.nt = 4 + R() * 4; }                         // crumbs are picked up and kept
  }

  // ------------------------------------------------------------------ shells, eggs, birth and death, by the day
  const crowd = T => { let n = 0; for (const f of T.fish) if (f.crawls && !f.glides && !f.dead) n++; return n; };
  const most = T => 10 + Math.round((T.vol || 160) / 7);
  const ready = (T, f) => !f.male && f.gravid < 0 && f.saddle >= 1 && T.fish.some(o => o.crawls && !o.dead && o.male && o.s === f.s && o.age > adult(T.sp[o.s]));
  // the empty shell stays behind; the shrimp shoots out of it
  function slip(T, f, sp) {
    const her = ready(T, f);
    T.shells.push({ s: f.s, x: f.x, y: f.y, z: f.z, front: f.front + 0.01, yaw: f.yaw, tilt: f.tilt, len: f.len, t: T.day, on: f.on, male: f.male, curl: f.curl });
    if (T.shells.length > 20) T.shells.shift();
    f.moult = shellAge(T, f); f.soft = 1; f.hide = 34 + R() * 20;
    letGo(f); dart(f, -Math.cos(f.yaw), 0.6, -Math.sin(f.yaw) * 0.6, 20, 1); f.calm = 2;
    if (!her) { say(T, 'shed', 2.5, `A ${low(sp.common)} shed its shell. The empty one is still standing there.`, f.s); return; }
    T.scent = { s: f.s, id: f.id, t: T.time };
    for (const o of T.fish) if (o.crawls && !o.dead && o.male && o.s === f.s && o.age > adult(sp) && (o.mode === 'graze' || o.mode === 'eat' || o.mode === 'swim')) { drop(o); letGo(o); o.mode = 'seek'; o.nt = 34 + R() * 8; o.turnAt = 0; o.goal = null; }
    say(T, 'scent', 1.2, `A female ${low(sp.common)} shed her shell, and every male is out looking for her.`, f.s);
  }
  function meet(T, her) { if (her.gravid >= 0) return; berried(T, her); T.scent = null; for (const o of T.fish) if (o.mode === 'seek') { o.nt = Math.min(o.nt, 0.5 + R() * 3); } }
  function berried(T, f) { const sp = T.sp[f.s]; f.gravid = 0; f.saddle = 0; f.clutch = 16 + Math.round(R() * 14); say(T, 'eggs', 0.8, `A ${low(sp.common)} is carrying ${f.clutch} eggs under her tail.`, f.s); }
  const low = s => s.charAt(0).toLowerCase() + s.slice(1);
  // the diary would fill up with shells and eggs, so each kind of news waits a while before it's told again
  function say(T, what, days, text, k) { T.said = T.said || {}; const key = what + k; if (T.said[key] != null && T.day - T.said[key] < days) return; T.said[key] = T.day; T.tell(text, k); }

  // dd: days gone by. away: nobody is watching, so nothing is acted out
  function live(T, f, dd, away, hatch) {
    const sp = T.sp[f.s], m = adult(sp);
    f.age += dd; f.hunger = C.clamp(f.hunger + dd * (f.hunger > 0.35 ? 0.05 : 0.3), 0, 1);      // grazing keeps them from ever being very hungry
    f.soft = Math.max(0, f.soft - dd / SOFT);
    if (f.age > sp.life && R() < dd * 0.4) { f.dead = true; drop(f); say(T, 'old', 1.5, `A ${low(sp.common)} died of old age, ${Math.round(f.age)} days old.`, f.s); return; }
    if (!f.male && f.age > m && f.gravid < 0) f.saddle = Math.min(1, f.saddle + dd / 2.4);
    if (f.gravid >= 0) {
      f.gravid += dd;
      if (f.gravid < CARRY) return;                                     // no new shell while she has eggs on the old one
      const room = C.clamp(1.7 * (1 - crowd(T) / most(T)), 0, 1), n = Math.round((3 + R() * 5) * room);
      f.gravid = -1; f.clutch = 0; f.moult = Math.max(f.moult, 1);
      if (n) hatch(f, n);
      say(T, 'born', 0.3, n ? `${n === 1 ? 'One' : words(n)} baby ${low(sp.common)} let go of ${n === 1 ? 'its' : 'their'} mother.` : `The young of a ${low(sp.common)} found no room of their own. The tank is full of shrimp.`, f.s);
      return;
    }
    f.moult -= dd;
    if (f.moult > 0) return;
    if (away) { f.moult = shellAge(T, f); if (ready(T, f)) berried(T, f); }
    else if (f.on !== WATER && f.mode === 'graze' && f.hide <= 0) { f.mode = 'shed'; f.nt = 2.4; f.going = false; }
  }
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], words = n => WORDS[n] || String(n);
  function stepShells(T, dt) {
    for (const s of T.shells) if (s.on >= 0 && T.paths[s.on] && T.paths[s.on].kind !== 'rock') { const fl = TK.floorY(T, s.x, s.z); s.y = Math.max(fl, s.y - dt * 1.6); s.front = s.z; s.tilt *= Math.exp(-dt); if (s.y <= fl) s.on = SAND; }    // off the leaves, down to the sand
    if (T.shells.some(s => T.day - s.t > (s.snail ? 4 : 0.7))) T.shells = T.shells.filter(s => T.day - s.t <= (s.snail ? 4 : 0.7));      // that of a snail lies about for days
  }

  // ------------------------------------------------------------------ in words
  function describe(T, f) {
    const at = f.on >= 0 ? T.paths[f.on].kind : 'sand';
    switch (f.mode) {
      case 'dart': return 'Darting off backwards';
      case 'arrive': return 'Settling in';
      case 'fall': return 'Drifting down';
      case 'seek': return 'Looking for a female';
      case 'shed': return 'Climbing out of its shell';
      case 'eat': return f.food && f.food.held ? 'Nibbling a crumb' : 'Eating with the others';
      case 'swim': return f.goal && f.goal.meal ? 'Off to eat' : 'Swimming across';
    }
    if (f.soft > 0.35) return 'Hiding, still soft';
    if (f.gravid >= 0 && !f.going) return 'Fanning her eggs';
    if (at === 'sand') return f.going ? 'Out for a walk' : 'Combing the sand';
    if (at === 'rock') return 'Picking over a stone';
    return at === 'wood' ? 'Cleaning the wood' : at === 'leaf' ? 'Cleaning a leaf' : 'Climbing a plant';
  }
  const facts = sp => ['Walks on sand, stones, wood and leaves', 'Shoots off backwards when startled', 'Sheds its shell every few days', 'The females carry their eggs for three days', `Grows to about ${sp.L.toFixed(1)} cm and lives about ${Math.round(sp.life)} days`];

  // how it looks just now, for Shrimp.draw
  const pose = (T, f) => ({ yaw: f.yaw, tilt: f.tilt, high: f.high, curl: f.curl, lift: f.lift, walk: f.walk, stride: f.stride, pick: f.pick, picking: f.picking, fan: f.fan, fanning: f.fanning, feel: f.feel, male: f.male, young: C.clamp(1 - f.age / (adult(T.sp[f.s]) * 0.8), 0, 1), eggs: f.gravid >= 0 ? Math.min(1, f.gravid / CARRY) : -1, saddle: f.saddle, soft: f.soft });
  // the middle of its body in the tank, which is not where its feet are
  function middle(f) { const c = Math.cos(f.yaw), L = f.len, back = -0.17 * L * c, up = f.high * L * 1.05, s = Math.sin(f.tilt), k = Math.cos(f.tilt); return { x: f.x + back * k + up * s, y: f.y - back * s + up * k, z: f.z }; }
  // what the diary of a tank keeps about one, besides what it keeps about a fish: also what it holds on to, and how far along
  const r2 = x => Math.round(x * 100) / 100, save = (T, f) => [r2(f.saddle), Math.round(f.moult * 1000) / 1000, f.clutch, r2(f.soft)].concat(f.on >= 0 ? [f.on, Math.round(f.u / T.paths[f.on].len * 1000) / 1000, f.side, r2(f.inset)] : []);
  function restore(T, f, a) {
    f.saddle = a[0] || 0; f.moult = a[1] || 0; f.clutch = a[2] || 0; f.soft = a[3] || 0;
    if (a[4] >= 0 && a[4] < T.paths.length) { const o = T.paths[a[4]], side = a[6] < 0 ? -1 : 1; if (span(o, side) > 1) { take(T, f, { on: a[4], u: C.clamp(a[5] * o.len, o.a[side], o.b[side]), side, inset: a[7] || 0 }); hold(T, f, 1); } }
  }

  window.Crawl = { SAND, WATER, WAFER, CARRY, onSand, buried, span, foot, below, nearest, refit, init, place, resume, think, startle, live, stepShells, describe, facts, pose, middle, crowd, most, save, restore, dropIn(T, f) { f.mode = 'arrive'; f.on = WATER; f.high = 0; f.vy = -2; f.vx = (R() - 0.5) * 8; f.vz = R() * 6; }, calm(f) { drop(f); if (f.on === WATER || f.mode === 'eat' || f.mode === 'shed') f.mode = f.on === WATER ? 'fall' : 'graze'; } };
})();
