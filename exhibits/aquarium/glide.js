/* Glide — how snails live: grazing the film off the front glass, over sand, stones, wood and leaves, upside down
   under the surface; shutting themselves in or letting go when startled; breathing, digging, laying eggs.
   life.js hands over every animal whose family glides. Exposes window.Glide. */
(function () {
  'use strict';
  const C = window.Corner, TK = window.Tank, CR = window.Crawl, SN = window.Snail, FM = window.Film, TAU = Math.PI * 2, R = Math.random;
  const SAND = CR.SAND, WATER = CR.WATER, GLASS = -3, TOP = -4;           // where one is, when it isn't on path 0, 1, 2 …
  // pace: shell lengths a second. likes: how gladly it goes there. bold: how near a tap has to be before it lets go.
  const WAYS = {
    ramshorn: { pace: 0.2, bold: 0.6, likes: { glass: 3, rock: 1, wood: 1.2, leaf: 0.8, stem: 0.4, sand: 1 }, floats: 0.5 },
    nerite: { pace: 0.17, bold: 9, likes: { glass: 4, rock: 1.6, wood: 1.4, leaf: 0.1, stem: 0, sand: 0.5 } },
    apple: { pace: 0.13, bold: 0.5, likes: { glass: 2.5, rock: 0.8, wood: 0.8, leaf: 0, stem: 0, sand: 2 }, pipe: true },
    trumpet: { pace: 0.16, bold: 0.7, likes: { glass: 0.35, rock: 0.4, wood: 0.4, leaf: 0, stem: 0, sand: 5 }, digs: true },
  };
  const HATCH = { jelly: 3.2, air: 4, sea: 7 }, LAY = { jelly: 9, air: 14 };      // days until eggs hatch (those of nerites never do); seconds it takes to lay them
  const Q = {}, Q1 = {}, Q2 = {}, WALL = 0.03;
  const angle = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; }, ease = (a, b, k) => a + (b - a) * Math.min(1, k), low = s => s.charAt(0).toLowerCase() + s.slice(1);
  const unit = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= n; v[1] /= n; v[2] /= n; return v; };
  const adult = sp => sp.life * 0.12, span = CR.span, floor = (T, x, z) => TK.floorY(T, x, z);
  const reach = (sp, f) => (sp.foot[0] + sp.head) * f.len;                 // from the middle of its foot to its mouth

  // ------------------------------------------------------------------ a new one
  function init(T, f) {
    Object.assign(f, { crawls: true, glides: true, on: SAND, a: R() * TAU, u: 0, side: 1, inset: 0, dir: 1, to: 0, fw: [1, 0, 0], up: [0, 1, 0], out: 1, shy: 0, down: 0, bend: 0, bite: 0, pipe: 0, walk: R(), feel: R() * 9,
      mode: 'glide', nt: 4 + R() * 20, goal: null, bare: 0, air: 60 + R() * 260, ready: R() * 0.7, vx: 0, vy: 0, vz: 0, spin: 0, front: f.z, v: 0, meal: null, dots: 0, kind: T.sp[f.s].kind });
  }
  function place(T, f) {
    const K = WAYS[T.sp[f.s].kind], p = R() * (K.likes.glass * 1.4 + K.likes.sand + 2);
    if (p < K.likes.glass * 1.4) { f.on = GLASS; f.x = C.lerp(4, T.W - 4, R()); f.y = C.lerp(floor(T, f.x, 0) + 2, T.H - 3, R()); f.a = R() * TAU; }
    else { const s = p > K.likes.glass * 1.4 + K.likes.sand ? climbable(T, f, 1e3) : null; if (s) { f.on = s.j; f.side = s.foot.side; f.u = s.foot.u + s.foot.end * span(T.paths[s.j], f.side) * (0.15 + 0.7 * R()); f.dir = s.foot.end; f.to = f.u; } else { const q = CR.onSand(T, C.lerp(3, T.W - 3, R()), C.lerp(1.5, T.Dz * 0.6, R()), 0, 5); f.on = SAND; f.x = q.x; f.z = q.z; } }
    if (K.digs && T.light > 0.5 && f.on === SAND) f.down = 1;
    settle(T, f, 1);
  }
  // near where it was
  function resume(T, f) {
    if (f.z < 0.6 && f.y > floor(T, f.x, 0) + 0.2) f.on = GLASS;
    else { const s = f.y > floor(T, f.x, f.z) + 0.8 ? CR.nearest(T, f) : null; if (s) { f.on = s.on; f.u = s.u; f.side = s.side; f.inset = 0; f.to = s.u; } else { f.on = SAND; if (CR.buried(T, f.x, f.z)) { const q = CR.onSand(T, f.x, f.z, 3, 12); f.x = q.x; f.z = q.z; } } }
    settle(T, f, 1);
  }
  function dropIn(T, f) { f.on = WATER; f.mode = 'fall'; f.out = 0; f.shy = 2; f.vx = (R() - 0.5) * 6; f.vy = -2; f.vz = R() * 5; f.spin = (R() - 0.5) * 2.4; }
  // the tank has another size
  function refit(T, f, old, same) {
    f.goal = null; f.x = C.clamp(f.x, 0.7, T.W - 0.7); f.z = C.clamp(f.z, WALL, T.Dz - 1.2); if (f.mode === 'eat' || f.mode === 'lay' || f.mode === 'breathe') f.mode = 'glide';
    if (f.on >= 0) { const o = T.paths[f.on]; if (same && span(o, f.side) > 1) { f.u = C.clamp(f.u * o.len / old[f.on].len, o.a[f.side], o.b[f.side]); f.to = f.u; } else { f.on = SAND; const q = CR.onSand(T, f.x, 3, 0, 5); f.x = q.x; f.z = q.z; } }
    if (f.on === GLASS) f.y = C.clamp(f.y, floor(T, f.x, 0) + 0.2, T.H - 0.3);
    settle(T, f, 1);
  }

  // ------------------------------------------------------------------ holding on, and which way up
  // fw and up are seen from outside: right, up, towards us.
  function swing(f, a, b, k) {
    const F = f.fw, U = f.up;
    if (k >= 1) { for (let i = 0; i < 3; i++) { F[i] = a[i]; U[i] = b[i]; } }
    else {
      if (U[0] * b[0] + U[1] * b[1] + U[2] * b[2] < -0.95) { U[0] += 0.2 * F[0] + 0.05; U[2] += 0.12; }      // from upside down it has to roll over one way or the other
      if (F[0] * a[0] + F[1] * a[1] + F[2] * a[2] < -0.95) { F[2] += 0.15; F[0] += 0.05; F[1] += 0.05; }
      for (let i = 0; i < 3; i++) { F[i] += (a[i] - F[i]) * k; U[i] += (b[i] - U[i]) * k; }
    }
    unit(F); const d = U[0] * F[0] + U[1] * F[1] + U[2] * F[2]; for (let i = 0; i < 3; i++) U[i] -= F[i] * d; if (Math.hypot(U[0], U[1], U[2]) < 1e-3) { U[0] = -F[1]; U[1] = F[0]; U[2] = 0; } unit(U);
  }
  function settle(T, f, k) {
    const L = f.len || 1; let a, b;
    if (f.on === GLASS) { f.z = ease(f.z, WALL, k * 2); a = [Math.cos(f.a), Math.sin(f.a), 0]; b = [0, 0, -1]; f.front = -1 - (f.id % 60) * 0.002; }
    else if (f.on === TOP) { f.y = ease(f.y, T.H, k * 2); a = [Math.cos(f.a), 0, -Math.sin(f.a)]; b = [0, -1, 0]; f.front = f.z; }
    else if (f.on === SAND) {
      const c = Math.cos(f.a), s = Math.sin(f.a), d = L * 0.35, m = (floor(T, f.x + c * d, f.z + s * d) - floor(T, f.x - c * d, f.z - s * d)) / (2 * d), h = Math.hypot(1, m);
      f.y = ease(f.y, floor(T, f.x, f.z), k * 1.3); a = [c / h, m / h, -s / h]; b = unit([-c * m, 1, s * m]); f.front = f.z;
    } else if (f.on >= 0) {
      const o = T.paths[f.on], q = TK.onPath(T, o, f.u, f.side, f.inset, T.time, Q); let tx = q.tx, ty = q.ty, nx = q.nx, ny = q.ny;
      if (o.pts) {                                                        // the way the ground runs under all of it
        TK.onPath(T, o, f.u - L * 0.3, f.side, f.inset, T.time, Q1); TK.onPath(T, o, f.u + L * 0.3, f.side, f.inset, T.time, Q2); const ex = Q2.x - Q1.x, ey = Q2.y - Q1.y, d = Math.hypot(ex, ey);
        if (d > 0.05) { const out = q.nx * -q.ty + q.ny * q.tx > 0 ? 1 : -1; tx = ex / d; ty = ey / d; nx = -ty * out; ny = tx * out; }
      }
      const s = o.kind === 'rock' ? C.clamp(f.inset * 1.7, 0, 0.92) : 0, c = Math.sqrt(1 - s * s);
      f.x = ease(f.x, q.x, k * 2); f.y = ease(f.y, q.y, k * 2); f.z = k >= 1 ? o.z : f.z + C.clamp((o.z - f.z) * k, -k, k); a = [tx * f.dir, ty * f.dir, 0]; b = [nx * c, ny * c, s]; f.front = o.front - 0.02 - (f.id % 40) * 0.001;
    } else { f.front = f.z; return; }
    swing(f, a, b, k);
  }
  function letGo(f) {
    if (f.on === WATER) return;
    const L = f.len; if (f.on === GLASS) f.vz = 3.2; else if (f.on === TOP) f.vz = 0; else { f.vx = f.up[0] * 2; f.vz = -1.5; }
    f.y += f.on === TOP ? -L * 0.2 : 0; f.on = WATER; f.mode = 'fall'; f.goal = f.meal = null; f.vy = 0; f.spin = (R() - 0.5) * 2.4; f.shy = 9;
  }
  // something frightens it: into its shell, and off whatever it sits on if that was near
  function startle(f, x, y, z, amt) {
    if (amt < 0.3 || f.on === WATER) return;
    const K = WAYS[f.kind]; f.shy = Math.max(f.shy, 1.5 + amt * (1.5 + 3 * R())); if (f.mode === 'lay' || f.mode === 'breathe') f.mode = 'glide';
    if (amt > K.bold && f.on !== SAND && !(f.on >= 0 && f.up[1] > 0.7) && R() < 0.7) letGo(f);
  }

  // ------------------------------------------------------------------ where to
  function climbable(T, f, far) {
    const K = WAYS[T.sp[f.s].kind]; let best = null, bw = 0;
    for (let i = 0; i < 14 && T.paths.length; i++) {
      const j = Math.floor(R() * T.paths.length), o = T.paths[j], like = K.likes[o.kind]; if (!like || span(o) < f.len * 2.5) continue; const a = CR.foot(T, o, f.x); if (!a) continue;
      const w = like * (0.4 + R()) / (1 + Math.hypot(a.x - f.x, a.z - f.z) / 14); if (Math.hypot(a.x - f.x, a.z - f.z) < far && w > bw) { bw = w; best = { j, foot: a }; }
    }
    return best;
  }
  function next(T, f, K) {
    f.mode = 'glide'; f.goal = null; f.nt = 90;
    if (f.on === SAND) {
      const l = K.likes, glass = l.glass * (0.3 + 2.4 * FM.cover(T)), up = l.rock + l.wood + l.leaf, p = R() * (glass + up * 0.7 + l.sand);
      if (p < glass || K.pipe && f.air < 25) { f.goal = { x: C.clamp(f.x + (R() - 0.5) * 24, 2, T.W - 2), z: 0.2, glass: true }; return; }
      if (p < glass + up * 0.7) { const s = climbable(T, f, 34); if (s) { f.goal = { x: s.foot.x, z: s.foot.z, then: s.j }; return; } }
      if (R() < 0.3) { f.mode = 'rest'; f.nt = 3 + R() * 9; return; }
      f.goal = CR.onSand(T, f.x, f.z, 3, 13);
    } else if (f.on >= 0) {
      const o = T.paths[f.on], s = f.side, p = R(); if (o.kind === 'rock' && R() < 0.6) f.shift = C.clamp(f.inset + (R() - 0.5) * 0.4, 0, 0.5);
      if (p < 0.2) { f.mode = 'rest'; f.nt = 4 + R() * 12; }
      else if (p < 0.72) f.to = C.clamp(f.u + (R() < 0.8 ? f.dir : -f.dir) * f.len * (2 + R() * 5), o.a[s] - 1, o.b[s] + 1);
      else if (p < 0.92 || o.kind === 'rock') f.to = (o.sa[s] || !o.sb[s]) ? o.a[s] - 1 : o.b[s] + 1;                        // back to the sand
      else letGo(f);                                                      // the quick way down
    }
  }
  // a wafer lying about, or a crumb close by
  function sniff(T, f) {
    let best = null, bd = 1e9; if (f.on !== SAND || f.hunger < 0.15) return null;
    for (const p of T.food) if (!p.gone && !p.held && p.rest) { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < (p.kind === 'wafer' ? 34 : 7) && d < bd) { bd = d; best = p; } }
    return best;
  }

  // ------------------------------------------------------------------ one step of time for one snail
  function think(T, f, dt) {
    const sp = T.sp[f.s], K = WAYS[sp.kind], L = f.len, far = reach(sp, f), wander = 0.2 * Math.sin(T.time * 0.13 + f.wseed) + 0.12 * Math.sin(T.time * 0.37 + f.wseed * 2.1);
    f.shy -= dt; f.nt -= dt; if (K.pipe) f.air -= dt;
    let out = 1, pace = 0, turn = 0, bite = 0, pipe = 0, down = 0, k = dt * 2.4;
    if (f.on === WATER) {                                                 // sinking, shut
      const c = Math.exp(-1.6 * dt); f.vx *= c; f.vz *= c; f.vy = ease(f.vy, K.pipe ? -4.2 : -6, dt * 2); f.x = C.clamp(f.x + f.vx * dt, 0.8, T.W - 0.8); f.z = C.clamp(f.z + f.vz * dt, WALL, T.Dz - 1.4); f.y += f.vy * dt; f.v = Math.abs(f.vy);
      const s = f.spin * dt, U = f.up, x = U[0], y = U[1]; U[0] = x * Math.cos(s) - y * Math.sin(s); U[1] = y * Math.cos(s) + x * Math.sin(s); const F = f.fw, x2 = F[0], y2 = F[1]; F[0] = x2 * Math.cos(s) - y2 * Math.sin(s); F[1] = y2 * Math.cos(s) + x2 * Math.sin(s);
      for (const r of T.solid.rocks) { const a = (f.x - r.x) / r.rx, b = (f.y - r.y) / r.ry, e = (f.z - r.z) / r.rz - 0.15, q = a * a + b * b + e * e; if (q < 1) { const m = Math.min(0.12, dt * 10 / Math.sqrt(q + 1e-4)); f.x += a * m; f.z += e * m; } }
      const land = f.vy < -1 ? CR.below(T, { x: f.x, y: f.y, z: f.z, len: 0 }, L > 3 ? 0 : dt) : null;
      if (land) { f.on = land.on; if (land.on >= 0) { f.u = f.to = land.u; f.side = land.side; f.inset = 0; f.dir = f.fw[0] * (land.side > 0 ? 1 : -1) >= 0 ? 1 : -1; } else { f.a = Math.atan2(-f.fw[2], f.fw[0]); } f.mode = 'rest'; f.nt = 2 + R() * 3; f.shy = 1.2 + R() * 2.2; }
      f.front = f.z; out = 0;
    } else if (f.shy > 0) { out = 0; }
    else switch (f.mode) {
      case 'rest': out = 0.92; if (f.nt < 0) next(T, f, K); if (K.digs) down = dig(); break;
      case 'eat': {
        const p = f.meal; if (!p || p.gone || p.held || f.nt < 0 || f.hunger < 0.03) { f.meal = null; next(T, f, K); break; }
        const d = Math.hypot(p.x - f.x, p.z - f.z), want = Math.atan2(p.z - f.z, p.x - f.x); turn = C.clamp(angle(want - f.a) * 2, -1, 1) * 0.6; if (d > far * 0.9 + (p.kind === 'wafer' ? CR.WAFER * 0.6 : 0)) { pace = K.pace * L * Math.max(0, Math.cos(angle(want - f.a))); break; }
        bite = 0.5 + 0.5 * Math.sin(T.time * 5 + f.wseed); f.hunger = Math.max(0, f.hunger - dt * 0.012); if (p.kind === 'wafer') { p.left -= dt * 0.004; if (p.left < 0.04) p.gone = true; } else { p.nibbled = (p.nibbled || 0) + dt; if (p.nibbled > 5) p.gone = true; }
        break;
      }
      case 'breathe': pipe = f.nt > 1 ? 1 : 0; turn = 0; f.bend = ease(f.bend, 0.16 * Math.sin(T.time * 2.2), dt * 3); if (f.nt < 0) { f.air = 220 + R() * 240; f.goal = { x: C.clamp(f.x + (R() - 0.5) * 30, 4, T.W - 4), y: T.H * (0.3 + 0.4 * R()) }; f.mode = 'glide'; } break;
      case 'lay': out = 0.85; if (f.nt < 0) { laid(T, f, sp); f.mode = 'glide'; f.goal = { x: C.clamp(f.x + (R() - 0.5) * 20, 4, T.W - 4), y: T.H * (0.35 + 0.3 * R()) }; f.nt = 60; } break;
      default: pace = K.pace * Math.max(L, 1.1); if (f.on === GLASS) glass(); else if (f.on === TOP) under(); else if (f.on === SAND) sand(); else path();
    }
    if (f.on !== WATER) {
      if (K.digs && f.shy <= 0 && f.on === SAND) down = dig();
      const v = pace * f.out * f.out * (1 - 0.72 * f.down); f.v = ease(f.v, v, dt * 3);
      f.a = angle(f.a + turn * dt);
      if (f.on >= 0) f.u = C.clamp(f.u + f.dir * f.v * dt, T.paths[f.on].a[f.side], T.paths[f.on].b[f.side]); else { const c = Math.cos(f.a) * f.v * dt, s = Math.sin(f.a) * f.v * dt; f.x = C.clamp(f.x + c, 0.7, T.W - 0.7); if (f.on === GLASS) f.y += s; else f.z = C.clamp(f.z + s, WALL, T.Dz - 1.4); }
      if (f.on === GLASS) f.y = Math.max(f.y, floor(T, f.x, 0) + 0.12);
      if (f.mode !== 'breathe') f.bend = ease(f.bend, C.clamp(turn * 0.5, -0.32, 0.32) * (f.v > 0.02 ? 1 : 0.3), dt * 2);
      settle(T, f, k);
      f.walk = (f.walk + f.v * dt / L) % 1e3;
    }
    f.out = ease(f.out, out, dt * (out < f.out ? 7 : 1.1)); f.bite = ease(f.bite, bite, dt * 12); f.pipe = ease(f.pipe, pipe, dt * 1.6); f.down = ease(f.down, down, dt * 0.5); f.feel += dt * (0.7 + 0.8 * f.out);
    f.hx = f.fw[0]; f.hy = f.fw[1]; f.hz = -f.fw[2];
    return;

    function dig() { return T.light > 0.5 && f.age > adult(sp) * 0.2 ? 1 : 0; }     // trumpet snails spend the day in the sand
    // On the glass: along the green, eating as it goes. When there is nothing left it looks for more, or leaves.
    function glass() {
      const c = Math.cos(f.a), s = Math.sin(f.a), mx = f.x + c * far, my = f.y + s * far, here = FM.at(T, mx, my), bottom = floor(T, C.clamp(mx, 0, T.W), 0), at = (da, d) => FM.at(T, f.x + Math.cos(f.a + da) * d, f.y + Math.sin(f.a + da) * d);
      let want = null, g = f.goal; if (g && g.y == null) g = f.goal = null;
      if (g) { want = Math.atan2(g.y - f.y, g.x - f.x); if (Math.hypot(g.x - f.x, g.y - f.y) < far * 1.1 || !g.far && here > 0.22 && R() < dt) f.goal = null; if (f.nt < 0) { f.goal = null; f.nt = 60; } }
      else turn = C.clamp((at(0.8, far * 1.5) - at(-0.8, far * 1.5)) * 5 + (at(0.35, far * 2.1) - at(-0.35, far * 2.1)) * 3, -1, 1) * 0.42 + wander;
      if (K.pipe && f.air < 0 && !(g && g.pipe)) f.goal = { x: f.x + (R() - 0.5) * 8, y: T.H + 3, far: true, pipe: true };
      if (f.ready >= 1 && !(g && g.lay) && (sp.F.breed === 'jelly' ? here < 0.3 && R() < dt * 0.2 : sp.F.breed === 'air' && !f.male && T.light < 0.4)) { if (sp.F.breed === 'jelly') { f.mode = 'lay'; f.nt = LAY.jelly; pace = 0; return; } f.goal = { x: f.x, y: T.H + 5, far: true, lay: true }; }
      if (sp.F.breed === 'sea' && f.dots > 0 && !f.male && R() < dt * 0.3) { f.dots--; egg(T, f, sp, 1); }
      if (here > 0.05 && !(g && g.far)) { pace *= 0.6; const got = FM.eat(T, mx, my, L * 0.19 + 0.16, dt * 0.85); f.hunger = Math.max(0, f.hunger - got * 0.004); f.bare = Math.max(0, f.bare - dt * 3); bite = 0.5 + 0.5 * Math.sin(T.time * 5.5 + f.wseed); }
      else f.bare += dt;
      if (f.bare > 13 && !f.goal) {
        f.bare = 0; const q = FM.lure(T, f.x, f.y, 14); f.nt = 80;
        f.goal = q && R() < 0.85 ? q : K.floats && R() < K.floats && f.y > T.H * 0.4 ? { x: f.x, y: T.H + 3, far: true, top: true } : { x: C.clamp(f.x + (R() - 0.5) * 16, 3, T.W - 3), y: -4, far: true, down: true };
      }
      // the edges of the glass
      if (mx < 0.6 && c < 0) want = s >= 0 ? 1.1 : -1.1; else if (mx > T.W - 0.6 && c > 0) want = s >= 0 ? Math.PI - 1.1 : Math.PI + 1.1;
      const lid = g && g.lay ? T.H + 3.3 : T.H - 0.15;                    // to lay, an apple snail comes half out of the water
      if (my > lid && s > 0) {
        if (g && g.pipe) { f.mode = 'breathe'; f.nt = 9 + R() * 5; f.goal = null; pace = 0; return; }
        if (g && g.lay) { f.mode = 'lay'; f.nt = LAY.air; f.goal = null; pace = 0; return; }
        if (g && g.top) { f.on = TOP; f.a = Math.PI / 2 + (R() - 0.5); f.goal = null; f.nt = 30 + R() * 50; return; }
        want = c >= 0 ? -0.55 : Math.PI + 0.55; pace *= 0.5;
      }
      if (my < bottom + 0.25 && s < 0) { if (g && g.down || R() < dt * 0.4) { f.on = SAND; f.a = Math.PI / 2 - c * 0.7; f.goal = null; f.nt = 0.5; return; } want = c >= 0 ? 0.5 : Math.PI - 0.5; }
      if (want != null) turn = C.clamp(angle(want - f.a) * 1.8, -1, 1) * 0.7;
      // not over one another
      for (const o of T.fish) if (o !== f && o.glides && o.on === GLASS) { const ex = f.x - o.x, ey = f.y - o.y, d = Math.hypot(ex, ey), lim = (L + o.len) * 0.55; if (d < lim && d > 1e-3) { const q = (lim - d) * dt * 0.5 / d; f.x += ex * q; f.y += ey * q; } }
    }
    function under() {                                                     // upside down, on the underside of the surface
      const s = Math.sin(f.a), c = Math.cos(f.a), mx = f.x + c * far, mz = f.z + s * far; turn = wander * 1.4; pace *= 1.1; bite = 0.3;
      if (f.z < 0.45 && s < 0) { f.on = GLASS; f.y = T.H - 0.2; f.a = -Math.PI / 2 + c * 0.6; f.nt = 60; return; }
      let want = null; if (mx < 1 && c < 0) want = 0; else if (mx > T.W - 1 && c > 0) want = Math.PI; if (mz > T.Dz * 0.55 && s > 0) want = -Math.PI / 2;
      if (f.nt < 0) { if (R() < 0.5) { letGo(f); return; } want = -Math.PI / 2; } if (want != null) turn = C.clamp(angle(want - f.a) * 1.8, -1, 1) * 0.7;
    }
    function sand() {
      const g = f.goal; turn = wander; if (!g || f.nt < 0) { next(T, f, K); return; }
      if ((f.ft -= dt) < 0) { f.ft = 1 + R(); const p = f.down < 0.3 && !g.glass && sniff(T, f); if (p) { f.meal = p; f.mode = 'eat'; f.nt = 70 + R() * 40; return; } }
      const ex = g.x - f.x, ez = g.z - f.z, d = Math.hypot(ex, ez), want = Math.atan2(ez, ex); turn = C.clamp(angle(want - f.a) * 1.8, -1, 1) * 0.7; pace *= Math.max(0.15, Math.cos(angle(want - f.a)));
      for (const r of T.solid.rocks) { const a = (f.x - r.x) / (r.rx + 0.3), b = (f.z - r.z) / (r.rz * 0.6 + 0.3), q = a * a + b * b; if (q < 1) { const m = dt * 6, e = 1 / Math.sqrt(q + 1e-6); f.x += C.clamp(r.x + a * e * (r.rx + 0.3) - f.x, -m, m); f.z += C.clamp(r.z + b * e * (r.rz * 0.6 + 0.3) - f.z, -m, m); if (g.then == null) turn += 0.4; } }
      if (g.glass && f.z < 0.45) { f.on = GLASS; f.y = Math.max(f.y, floor(T, f.x, 0) + 0.12); f.a = Math.PI / 2 + Math.cos(f.a) * -0.6; f.goal = null; f.bare = 0; f.nt = 60; }
      else if (g.then != null && d < 0.5) { const o = T.paths[g.then], a = CR.foot(T, o, f.x); f.goal = null; if (!a) return; f.on = g.then; f.u = a.u; f.side = a.side; f.inset = 0; f.dir = a.end; f.to = a.u + a.end * span(o, a.side) * (0.25 + 0.7 * R()); f.nt = 90; }
      else if (d < 0.4) { f.goal = null; }
    }
    function path() {
      const o = T.paths[f.on], a = o.a[f.side], b = o.b[f.side], d = f.to - f.u; f.dir = d < 0 ? -1 : 1; pace *= 0.75; bite = 0.5 + 0.5 * Math.sin(T.time * 5 + f.wseed); f.hunger = Math.max(0, f.hunger - dt * 0.0016);
      if (sp.F.breed === 'sea' && f.dots > 0 && !f.male && R() < dt * 0.2) { f.dots--; egg(T, f, sp, 1); }
      if (f.shift != null) { f.inset = ease(f.inset, f.shift, dt * 0.3); if (Math.abs(f.inset - f.shift) < 0.01) f.shift = null; }
      const atA = f.u <= a + 0.02 && d < 0, atB = f.u >= b - 0.02 && d > 0;
      if (atA || atB) {
        if ((atA ? o.sa : o.sb)[f.side]) { const way = f.fw[0] < 0 ? -1 : 1; f.on = SAND; f.a = way < 0 ? Math.PI : 0; f.goal = { x: C.clamp(f.x + way * L * (1 + R()), 1.6, T.W - 1.6), z: C.clamp(o.front - 0.4 - R() * 2, 0.5, T.Dz - 2) }; f.inset = 0; f.nt = 60; return; }
        if (o.kind !== 'rock' && atB && span(o, -f.side) > 1 && o.b[-f.side] >= o.len - 0.01 && b >= o.len - 0.01) { f.side = -f.side; f.u = o.b[f.side]; f.to = Math.max(o.a[f.side], f.u - L * (2 + 6 * R())); return; }      // round the tip, to the other side
        f.to = f.u - f.dir * L * (1.5 + R() * 4); return;
      }
      if (Math.abs(d) < 0.1 || f.nt < 0) next(T, f, K);
    }
  }

  // ------------------------------------------------------------------ eggs
  // Ramshorns leave a patch of clear jelly on the glass, apple snails climb out of the water for it, nerites leave single white grains.
  function egg(T, f, sp, n) {
    const kind = sp.F.breed, a = f.a; T.jelly.push({ id: T.nextId++, s: f.s, kind, x: f.x - (f.on === GLASS ? Math.cos(a) * f.len * 0.3 : 0), y: kind === 'air' ? T.H + 1.3 : f.y - (f.on === GLASS ? Math.sin(a) * f.len * 0.3 : 0), z: f.on === GLASS ? 0 : f.front, a, n, laid: T.day, hatch: T.day + HATCH[kind] * (0.85 + 0.3 * R()), seed: Math.floor(R() * 1e6) });
    if (T.jelly.length > 60) T.jelly.shift();
  }
  function laid(T, f, sp) {
    f.ready = 0; const n = sp.F.breed === 'air' ? 30 + Math.floor(R() * 40) : 8 + Math.floor(R() * 10); egg(T, f, sp, n);
    say(T, 'laid', 1, sp.F.breed === 'air' ? `A ${low(sp.common)} climbed out of the water at night and left ${n} eggs on the glass.` : `A ${low(sp.common)} left ${n} eggs in a patch of jelly on the glass.`, f.s);
  }
  function stepJelly(T, hatch) {
    for (const j of T.jelly) if (T.day >= j.hatch) {
      j.done = true; const sp = T.sp[j.s]; if (j.kind === 'sea' || !sp || T.species[j.s].gone) continue;
      const n = Math.min(Math.max(0, most(T) - crowd(T)), 1 + Math.floor(R() * 3));
      if (n) hatch({ s: j.s, id: 0, x: j.x, y: Math.min(j.y, T.H - 1), z: 0.2 }, n); say(T, 'hatch', 0.4, n ? `${n === 1 ? 'One' : ['', '', 'Two', 'Three', 'Four', 'Five', 'Six'][n]} tiny ${low(sp.common)}${n === 1 ? '' : 's'} crawled out of the eggs on the glass.` : `The ${low(sp.common)} eggs came to nothing. The glass feeds only so many snails.`, j.s);
    }
    if (T.jelly.some(j => j.done)) T.jelly = T.jelly.filter(j => !j.done);
  }
  function say(T, what, days, text, k) { T.said = T.said || {}; const key = 'snail ' + what + k; if (T.said[key] != null && T.day - T.said[key] < days) return; T.said[key] = T.day; T.tell(text, k); }

  // ------------------------------------------------------------------ by the day
  const crowd = T => { let n = 0; for (const f of T.fish) if (f.glides && !f.dead) n++; return n; };
  const most = T => 6 + Math.round((T.vol || 160) / 10);
  function live(T, f, dd, away, hatch) {
    const sp = T.sp[f.s]; f.age += dd; f.hunger = C.clamp(f.hunger + dd * 0.3, 0, 1);
    if (away) f.hunger = Math.max(0, f.hunger - dd * 0.35 * Math.min(1, FM.cover(T) * 5));
    if (f.age > sp.life && R() < dd * 0.3) {                              // its shell stays behind
      f.dead = true; T.shells.push({ snail: true, s: f.s, x: f.x, y: f.y, z: Math.max(f.z, 0.8), front: Math.max(f.z, 0.8), a: R() * TAU, len: f.len, t: T.day, on: SAND }); say(T, 'old', 1, `A ${low(sp.common)} died of old age, ${Math.round(f.age)} days old. Its shell is still there.`, f.s); return;
    }
    if (f.age < adult(sp) || crowd(T) >= most(T)) return;
    f.ready += dd * 0.22 * (1 - f.hunger); if (f.ready < 1) return;
    if (sp.F.breed === 'sea') { if (!f.male) f.dots = 3 + Math.floor(R() * 5); f.ready = 0; if (!f.male) say(T, 'sea', 4, `A ${low(sp.common)} is leaving white eggs about. They would need the sea to hatch.`, f.s); }
    else if (sp.F.breed === 'live') { f.ready = 0; const n = Math.min(1 + Math.floor(R() * 2), most(T) - crowd(T)); hatch(f, n); say(T, 'born', 1, `${n === 1 ? 'A young one' : 'Some young ones'} came out of the sand behind a ${low(sp.common)}.`, f.s); }
    else if (away) { if (sp.F.breed === 'air' && f.male) { f.ready = 0; return; } f.ready = 0; f.x = C.clamp(f.x, 3, T.W - 3); T.jelly.push({ id: T.nextId++, s: f.s, kind: sp.F.breed, x: C.lerp(4, T.W - 4, R()), y: sp.F.breed === 'air' ? T.H + 1.3 : C.lerp(floor(T, T.W / 2, 0) + 4, T.H - 4, R()), z: 0, a: R() * TAU, n: sp.F.breed === 'air' ? 40 : 12, laid: T.day, hatch: T.day + HATCH[sp.F.breed], seed: Math.floor(R() * 1e6) }); }
    else if (sp.F.breed === 'air' && f.male) f.ready = 0;
  }
  // while nobody watched, the glass was grazed too
  function graze(T, dd) { const n = crowd(T); if (!n) return; for (let i = 0, m = Math.min(40, Math.floor(n * dd * 8 + R())); i < m; i++) { let x = R() * T.W, y = R() * T.H, a = R() * TAU; for (let k = 0; k < 14; k++) { FM.eat(T, x, y, 0.6, 0.8); a += (R() - 0.5) * 0.9; x += Math.cos(a) * 0.9; y += Math.sin(a) * 0.9; } } }

  // ------------------------------------------------------------------ in words
  function describe(T, f) {
    const at = f.on >= 0 ? T.paths[f.on].kind : '';
    if (f.on === WATER) return 'Sinking, shut tight'; if (f.out < 0.4) return 'Drawn into its shell'; if (f.down > 0.6) return 'Digging through the sand';
    switch (f.mode) { case 'eat': return 'At a meal'; case 'breathe': return 'Breathing through its pipe'; case 'lay': return 'Laying eggs'; }
    if (f.on === GLASS) return f.y > T.H ? 'Out of the water' : f.goal && f.goal.far ? (f.goal.down ? 'On its way down' : 'On its way up') : f.bare > 2 || f.goal ? 'Looking for more green' : 'Grazing on the glass';
    if (f.on === TOP) return 'Hanging from the surface'; if (f.mode === 'rest') return 'Having a rest';
    return at === 'rock' ? 'Grazing on a stone' : at === 'wood' ? 'Grazing on the wood' : at === 'leaf' ? 'Cleaning a leaf' : at === 'stem' ? 'Climbing a plant' : 'Out for a slow walk';
  }
  const sexOf = (sp, f) => (sp.kind === 'ramshorn' ? 'Male and female in one' : sp.kind === 'trumpet' ? 'Female, like nearly all' : f.male ? 'Male' : 'Female');
  function facts(sp) {
    const K = { ramshorn: ['Goes everywhere, and hangs upside down from the surface', 'Lets go and drops when startled', 'Leaves its eggs in clear jelly on the glass'], nerite: ['The best at keeping glass clean', 'Clamps down when startled', 'Its eggs need the sea, so they never hatch here'],
      apple: ['Comes up to breathe through a pipe', 'Lets go and sinks when startled', 'Climbs out of the water at night to lay its eggs'], trumpet: ['Spends the day in the sand and comes out at night', 'Shuts itself in when startled', 'Gives birth to tiny snails'] }[sp.kind];
    return K.concat(`Grows to about ${sp.L.toFixed(1)} cm and lives about ${Math.round(sp.life)} days`);
  }

  // ------------------------------------------------------------------ for the page
  // how it looks just now, for Snail.draw. Lower things are seen a little from above.
  function pose(T, f) {
    const p = Math.asin(C.clamp((T.H * 0.6 - f.y) * 0.32 / T.Dz, -0.4, 0.4)) * (1 - Math.abs(f.up[2])), c = Math.cos(p), s = Math.sin(p), t = v => [v[0], v[1] * c - v[2] * s, v[2] * c + v[1] * s];
    return { view: SN.viewOf(t(f.fw), t(f.up)), out: f.out, walk: f.walk, feel: f.feel, bend: f.bend, bite: f.bite, pipe: f.pipe };
  }
  function middle(T, f) { const m = SN.solid(T.sp[f.s], true).mid, F = f.fw, U = f.up, r = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]], p = i => (F[i] * m[0] + U[i] * m[1] + r[i] * m[2]) * f.len; return { x: f.x + p(0), y: f.y + p(1) - f.down * f.len * 0.55, z: f.z }; }
  const r2 = x => Math.round(x * 100) / 100, save = (T, f) => [f.on === WATER ? SAND : f.on, r2(f.a), r2(f.ready), Math.round(f.air), f.dots].concat(f.on >= 0 ? [Math.round(f.u / T.paths[f.on].len * 1000) / 1000, f.side, r2(f.inset), f.dir] : []);
  function restore(T, f, a) {
    f.a = a[1] || 0; f.ready = a[2] || 0; f.air = a[3] == null ? 90 : a[3]; f.dots = a[4] || 0;
    const o = a[0] >= 0 ? T.paths[a[0]] : null, side = a[6] < 0 ? -1 : 1;
    if (o && span(o, side) > 1) { f.on = a[0]; f.side = side; f.u = f.to = C.clamp((a[5] || 0) * o.len, o.a[side], o.b[side]); f.inset = a[7] || 0; f.dir = a[8] < 0 ? -1 : 1; }
    else if (a[0] === GLASS || a[0] === TOP || a[0] === SAND) f.on = a[0];
    if (WAYS[T.sp[f.s].kind].digs && f.on === SAND && T.light > 0.5) f.down = 1;
    settle(T, f, 1);
  }
  function calm(T, f) { f.meal = f.goal = null; if (f.on === WATER) { f.on = SAND; const q = CR.onSand(T, f.x, Math.max(2, f.z), 0, 4); f.x = q.x; f.z = q.z; } if (f.y > T.H && f.on === GLASS) f.y = T.H - 1; f.mode = 'glide'; f.shy = 0; f.out = 1; settle(T, f, 1); }

  window.Glide = { GLASS, TOP, WAYS, init, place, resume, dropIn, refit, think, startle, live, graze, stepJelly, describe, facts, sexOf, pose, middle, crowd, most, save, restore, calm };
})();
