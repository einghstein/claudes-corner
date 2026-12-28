/* Life — the fish in the tank: how they swim and school, eat, sleep, flee, court, breed, grow old and die.
   Exposes window.Life. Tank distances are in cm, time in real seconds; a tank day lasts DAY seconds. */
(function () {
  'use strict';
  const C = window.Corner, FI = window.Fish, TK = window.Tank, SH = window.Shrimp, SN = window.Snail, CR = window.Crawl, GL = window.Glide, FM = window.Film;
  const makeSpecies = (seed, family) => family === 'shrimp' ? SH.makeSpecies(seed) : family === 'snail' ? SN.makeSpecies(seed) : FI.makeSpecies(seed, family);
  const way = f => (f.glides ? GL : CR);     // whatever crawls lives by the rules in crawl.js, snails by those in glide.js
  const TAU = Math.PI * 2;
  const DAY = 240;                         // real seconds in a tank day
  const HUNGER = 0.38;                     // how much hungrier a fish gets in a day
  const RATE = { scatter: 0.22, live: 0.2, glass: 0.25, site: 0.2, nest: 0.18 };   // spawnings per female per day, at best
  const HATCH = { plant: 1, glass: 1.4, rock: 1.5, leaf: 1.5, wood: 1.5, nest: 1.2 };  // days until eggs hatch
  const SURVIVE = { plant: 0.1, glass: 0.22, rock: 0.3, leaf: 0.3, wood: 0.3, nest: 0.3 };    // of the eggs left at hatching
  const PLANT_NAME = { grass: 'eelgrass', stem: 'stem plants', sword: 'sword plant', fern: 'fern', carpet: 'hairgrass', float: 'floating plants' };
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const words = n => WORDS[n] || String(n);
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
  const sq = x => x * x;

  // ------------------------------------------------------------------ sizes and ages
  const matureAge = sp => sp.life * 0.12;
  function lengthOf(f, sp) {
    const grown = 1 - 0.8 * Math.exp(-1.386 * f.age / matureAge(sp));
    return sp.L * f.size * grown * (sp.F.dimorphic && f.male ? 0.85 : 1);
  }
  // A tank's volume is its own; how wide it looks depends on the window, so it can't come from that.
  const litres = T => T.vol || 160;
  const capacity = T => litres(T) * 0.75;                 // cm of fish the tank can keep
  function bioload(T) { let s = 0; for (const f of T.fish) if (!f.dead) s += (f.len || lengthOf(f, T.sp[f.s])) * (T.sp[f.s].F.load || 1); return s; }
  function plural(sp, n) {
    const c = sp.common;
    if (n === 1 || /fish$|shrimp$/.test(c)) return c;
    return /(ch|sh|s|x)$/.test(c) ? c + 'es' : c + 's';
  }
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

  // ------------------------------------------------------------------ making a tank
  function create(seed, biotope) {
    const r = C.rng('stock:' + seed);
    biotope = biotope && TK.BIOTOPES[biotope] ? biotope : r.pick(TK.BIOTOPE_LIST);
    const T = blank(seed, biotope);
    T.vol = r.pick([120, 150, 160, 180, 200]);
    setSize(T, 100, 42, 38);
    const n = r.int(4, 6);
    for (let i = 0; i < n; i++) addSpecies(T, null, true);
    const fish = T.fish.length;
    if (C.rng('shrimp in:' + seed).chance(0.9)) addSpecies(T, 'shrimp', true);
    const shrimp = T.fish.length - fish;
    if (C.rng('snails in:' + seed).chance(0.85)) addSpecies(T, 'snail', true);
    const snails = T.fish.length - fish - shrimp, more = [shrimp && `${words(shrimp)} shrimp`, snails && `${words(snails)} snail${snails > 1 ? 's' : ''}`].filter(Boolean);
    note(T, `${TK.BIOTOPES[biotope].name} set up, with ${words(fish)} fish of ${words(n)} kinds${more.length > 1 ? `, ${more.join(' and ')}` : more.length ? ` and ${more[0]}` : ''}.`);
    return T;
  }
  function blank(seed, biotope) {
    return { v: 1, seed, biotope, layout: TK.layout(seed, biotope), day: 0.12, lt: 0.12, time: 0, light: 1, W: 100, H: 42, Dz: 38,
      species: [], sp: [], goals: [], fish: [], food: [], clutches: [], nests: [], shells: [], jelly: [], film: FM.create(seed, 0.7), wipe: null, log: [], nextId: 1, nextSpecies: 0, fedAt: -9, lastEaten: -9 };
  }
  function pickFamily(T, r) {
    const B = TK.BIOTOPES[T.biotope], fams = Object.keys(B.families), have = new Map();
    T.sp.forEach((s, i) => { if (!T.species[i].gone) have.set(s.family, (have.get(s.family) || 0) + 1); });
    return r.weighted(fams, fams.map(f => B.families[f] * Math.pow(0.25, have.get(f) || 0)));
  }
  function addSpecies(T, family, initial) {
    const r = C.rng('species:' + T.seed + ':' + T.nextSpecies);
    const fam = family || pickFamily(T, r);
    const seed = T.seed + '/' + T.nextSpecies++;
    const sp = makeSpecies(seed, fam);
    T.species.push({ seed, family: fam });
    T.sp.push(sp);
    const k = T.sp.length - 1;
    T.goals[k] = newGoal(T, sp, r);
    const room = capacity(T) * (initial ? 0.7 : 1) - bioload(T);
    let n = sp.group;
    if (sp.F.glides) n = Math.max(1, Math.min(n, GL.most(T) - GL.crowd(T)));
    else if (sp.F.crawls) n = Math.max(4, Math.min(n, CR.most(T) - CR.crowd(T)));      // shrimp hardly count, but there's only so much to graze on
    else while (n > 2 && n * sp.L > room) n--;
    const m = matureAge(sp);
    for (let i = 0; i < n; i++) {
      const age = initial ? (i >= 2 && r.chance(0.25) ? r.float(0.35, 0.8) : r.float(1, 3)) * m : r.float(1, 1.4) * m;
      const f = spawn(T, k, { male: n === 1 ? r.chance(0.5) : i % 2 === 0, age, hunger: r.float(0.1, 0.35), arriving: !initial, r });
      if (f.crawls && !f.glides && !f.male && age > m) { f.saddle = r(); if (i % 4 === 1) { f.gravid = r.float(0, 2.4); f.clutch = r.int(16, 30); f.saddle = 0; } }    // some come with eggs
    }
    if (!initial) note(T, `${cap1(words(n))} ${lower(plural(sp, n))} arrived (${sp.genus} ${sp.epithet}).`, k);
    return k;
  }
  function rehome(T, k) {
    const sp = T.sp[k];
    if (!sp || T.species[k].gone) return 0;
    let n = 0;
    for (const f of T.fish) if (f.s === k && !f.dead) { f.dead = true; n++; }
    T.fish = T.fish.filter(f => !f.dead);
    T.clutches = T.clutches.filter(c => c.s !== k);
    T.nests = T.nests.filter(c => c.s !== k);
    T.shells = T.shells.filter(c => c.s !== k);
    T.jelly = T.jelly.filter(c => c.s !== k);
    T.species[k].gone = true;
    note(T, `The ${lower(plural(sp, 2))} went to a new home.`);
    return n;
  }

  function spawn(T, k, o) {
    const sp = T.sp[k], r = o.r || C.rng(), F = sp.F;
    const f = {
      id: T.nextId++, s: k, male: !!o.male, age: o.age || 0, size: o.size || r.float(0.92, 1.08), hunger: o.hunger == null ? 0.3 : o.hunger,
      x: 0, y: 0, z: 0, hx: r.chance(0.5) ? 1 : -1, hy: 0, hz: 0, v: 0,
      fear: 0, fx: 0, fy: 0, fz: 0, mode: 'swim', mt: 0, tgt: null, phase: r.float(0, TAU), beat: 0.5,
      zoff: r.float(-0.12, 0.12), wseed: r.float(0, 1000), gx: 0, gy: 0, gz: 0, gt: 0, sleep: 0, gravid: -1, born: T.day - (o.age || 0),
      ft: 0, food: null, len: 0, mother: o.mother || 0, face: 1,
    };
    f.len = lengthOf(f, sp);
    if (o.at) { f.x = o.at.x; f.y = o.at.y; f.z = o.at.z; }
    else if (o.arriving) { f.x = T.W * r.float(0.35, 0.65); f.y = T.H - 1.5; f.z = r.float(3, 8); f.mode = 'arrive'; f.mt = r.float(2, 4); f.fear = 0.5; f.fy = -1; f.fx = 0; f.fz = 0.3; }
    else {
      f.x = r.float(0.1, 0.9) * T.W; f.z = r.float(0.15, 0.85) * T.Dz;
      const fl = TK.floorY(T, f.x, f.z);
      f.y = F.bottom ? fl + 0.5 : fl + (T.H - fl) * C.clamp(sp.zone + r.float(-0.1, 0.1), 0.08, 0.95);
    }
    f.hz = r.float(-0.3, 0.3); norm(f);
    if (F.crawls) { const W = F.glides ? GL : CR; W.init(T, f); if (o.arriving) W.dropIn(T, f); else if (o.at) W.resume(T, f); else W.place(T, f); }
    T.fish.push(f);
    return f;
  }
  function norm(f) { const n = Math.hypot(f.hx, f.hy, f.hz) || 1; f.hx /= n; f.hy /= n; f.hz /= n; }

  function newGoal(T, sp, r) {
    r = r || Math.random;
    const g = { x: T.W * 0.5, y: T.H * 0.5, z: T.Dz * 0.5, tx: 0, ty: 0, tz: 0, t: 0 };
    retarget(T, sp, g, r);
    g.x = g.tx; g.y = g.ty; g.z = g.tz;
    return g;
  }
  function retarget(T, sp, g, r) {
    r = r || Math.random;
    g.tx = T.W * (0.12 + 0.76 * r()); g.tz = T.Dz * (0.15 + 0.7 * r());
    const fl = TK.floorY(T, g.tx, g.tz);
    g.ty = sp.F.bottom ? fl + 0.5 : fl + (T.H - fl) * C.clamp(sp.zone + (r() - 0.5) * 0.2, 0.08, 0.95);
    g.t = 8 + 14 * r();
  }

  // the tank's size follows the window; keep everything inside it
  function setSize(T, W, H, Dz) {
    T.W = W; T.H = H; T.Dz = Dz;
    T.solid = TK.solids(T);
    T.solid.woodBox = boxes(T.solid.wood);
    T.cover = TK.plantSpots(T);
    CR.refit(T);
    for (const f of T.fish) if (!f.crawls) keepIn(T, f, T.sp[f.s]);
    for (const p of T.food) { p.x = C.clamp(p.x, 0.5, W - 0.5); p.z = C.clamp(p.z, 0.5, Dz - 0.5); p.y = Math.min(p.y, H); }
    for (const c of T.clutches) { c.x = C.clamp(c.x, 1, W - 1); c.z = C.clamp(c.z, 0.3, Dz - 1); c.y = C.clamp(c.y, TK.floorY(T, c.x, c.z) + 0.3, H - 0.3); }
    for (const n of T.nests) { n.x = C.clamp(n.x, 3, W - 3); n.z = C.clamp(n.z, 2, Dz - 2); }
    for (const j of T.jelly) { j.x = C.clamp(j.x, 1.5, W - 1.5); if (j.kind === 'air') j.y = H + 1.3; else j.y = Math.min(j.y, H - 1); }
    T.sp.forEach((sp, k) => { if (T.goals[k]) retarget(T, sp, T.goals[k]); });
  }
  function boxes(segs) {
    if (!segs.length) return null;
    const b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    for (const s of segs) {
      b.x0 = Math.min(b.x0, s.x0 - s.r, s.x1 - s.r); b.x1 = Math.max(b.x1, s.x0 + s.r, s.x1 + s.r);
      b.y0 = Math.min(b.y0, s.y0 - s.r, s.y1 - s.r); b.y1 = Math.max(b.y1, s.y0 + s.r, s.y1 + s.r);
      b.z0 = Math.min(b.z0, s.z - s.r); b.z1 = Math.max(b.z1, s.z + s.r);
    }
    return b;
  }
  function keepIn(T, f, sp) {
    const L = f.len || lengthOf(f, sp);
    f.x = C.clamp(f.x, L * 0.3 + 0.3, T.W - L * 0.3 - 0.3);
    f.z = C.clamp(f.z, 0.5 + L * 0.08, T.Dz - 0.6);
    const fl = TK.floorY(T, f.x, f.z) + (sp.F.bottom ? sp.D * L * 0.45 : L * 0.22);
    f.y = C.clamp(f.y, fl, T.H - 0.3 - L * 0.08);
  }

  // ------------------------------------------------------------------ one step of time
  function step(T, dt) {
    const dd = dt / DAY;
    T.day += dd; T.lt += dd; T.time += dt;
    const light = T.light = TK.lightAt(T.lt);
    for (const f of T.fish) f.len = lengthOf(f, T.sp[f.s]);
    stepFood(T, dt);
    T.goals.forEach((g, k) => {
      const sp = T.sp[k];
      if (!sp || T.species[k].gone) return;
      g.t -= dt;
      const ex = g.tx - g.x, ey = g.ty - g.y, ez = g.tz - g.z, d = Math.hypot(ex, ey, ez);
      if (g.t <= 0 || d < 2) retarget(T, sp, g);
      const v = sp.speed * sp.L * 0.55 * dt;
      if (d > 1e-3) { g.x += ex / d * Math.min(d, v); g.y += ey / d * Math.min(d, v); g.z += ez / d * Math.min(d, v); }
    });
    for (const f of T.fish) if (!f.dead) (f.crawls ? way(f).think : think)(T, f, dt, light);
    CR.stepShells(T, dt);
    if (T.wipe) stepWipe(T, dt);
    life(T, dd, light);
    if (T.fish.some(f => f.dead)) T.fish = T.fish.filter(f => !f.dead);
  }

  function stepFood(T, dt) {
    for (const p of T.food) {
      p.t += dt;
      if (p.held) { if (!byId(T, p.held)) p.held = 0; continue; }          // in some shrimp's claws
      const fl = TK.floorY(T, p.x, p.z);
      if (p.y <= fl + 0.15) { p.y = fl + 0.15; p.rest = true; }
      else if (p.float > 0) { p.float -= dt; p.x += p.vx * dt; p.z += p.vz * dt; }
      else {
        const sink = p.kind === 'pellet' ? 3.2 : p.kind === 'wafer' ? 5 : 0.75;
        p.y -= sink * dt;
        p.x += Math.sin(p.t * 2.2 + p.ph) * 0.6 * dt * (p.kind === 'flake' ? 1 : 0.2);
      }
      p.x = C.clamp(p.x, 0.5, T.W - 0.5); p.z = C.clamp(p.z, 0.5, T.Dz - 0.5);
      if (p.rest && p.t > (p.kind === 'wafer' ? 400 : 150)) p.gone = true;
    }
    if (T.food.some(p => p.gone)) T.food = T.food.filter(p => !p.gone);
  }

  // ------------------------------------------------------------------ what a fish wants, and where it goes
  function think(T, f, dt, light) {
    const sp = T.sp[f.s], F = sp.F, L = f.len, m = matureAge(sp);
    const fry = f.age < m * 0.3;
    const fl = TK.floorY(T, f.x, f.z);
    const cruise = sp.speed * L;
    const awake = sp.nocturnal ? 1 - light * 0.9 : light;
    const tired = awake < 0.3 && f.mode !== 'arrive';
    f.sleep += ((tired ? 1 : 0) - f.sleep) * Math.min(1, dt * 0.3);
    const sleep = f.sleep;
    const act = (F.pelvic === 'feelers' ? 0.55 : 0.75) + 0.28 * Math.sin(T.time * 0.11 + f.wseed) + 0.14 * Math.sin(T.time * 0.37 + f.wseed * 2.3);
    let want = cruise * act;
    let dx = f.hx * 1.1, dy = f.hy * 0.5, dz = f.hz * 1.1;
    const toward = (x, y, z, w) => {
      const ex = x - f.x, ey = y - f.y, ez = z - f.z, d = Math.hypot(ex, ey, ez);
      if (d > 1e-4) { dx += ex / d * w; dy += ey / d * w; dz += ez / d * w; }
      return d;
    };

    // a goal: the school's, or the fish's own
    f.gt -= dt;
    if (f.gt <= 0 || Math.hypot(f.gx - f.x, f.gy - f.y, f.gz - f.z) < L * 3) {
      f.gx = T.W * (0.08 + 0.84 * Math.random()); f.gz = T.Dz * (0.1 + 0.8 * Math.random());
      const gfl = TK.floorY(T, f.gx, f.gz);
      f.gy = F.bottom ? gfl + 0.5 : gfl + (T.H - gfl) * C.clamp(sp.zone + f.zoff, 0.06, 0.96);
      f.gt = 5 + Math.random() * 12;
    }
    const g = T.goals[f.s], wake = 1 - sleep;
    if (!fry) {
      toward(g.x, g.y, g.z, sp.school * 0.9 * wake);
      toward(f.gx, f.gy, f.gz, (1.1 - sp.school) * 0.7 * wake);
    }

    // neighbours: keep apart from everyone, keep with one's own kind
    let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, nn = 0, big = null, bigD = 1e9;
    const R = L * (3 + 5 * sp.school), R2 = R * R;
    for (const o of T.fish) {
      if (o === f || o.dead || o.crawls) continue;
      const ex = f.x - o.x, ey = f.y - o.y, ez = f.z - o.z, d2 = ex * ex + ey * ey + ez * ez;
      const sep = (L + o.len) * 0.55;
      if (d2 < sep * sep && d2 > 1e-8) { const d = Math.sqrt(d2), k = (sep - d) / sep / d; sx += ex * k; sy += ey * k; sz += ez * k; }
      if (o.s === f.s && d2 < R2 && o.age > m * 0.3 === !fry) { nn++; ax += o.hx; ay += o.hy; az += o.hz; cx += o.x; cy += o.y; cz += o.z; }
      if (fry && o.len > L * 2.4 && d2 < 64 && d2 < bigD && o.id !== f.mother) { big = o; bigD = d2; }
    }
    dx += sx * 2.6; dy += sy * 2.6; dz += sz * 2.6;
    if (nn && sp.school > 0.05) {
      const k = sp.school * wake;
      const an = Math.hypot(ax, ay, az) || 1;
      dx += ax / an * k; dy += ay / an * k * 0.6; dz += az / an * k;
      cx /= nn; cy /= nn; cz /= nn;
      const cd = Math.hypot(cx - f.x, cy - f.y, cz - f.z);
      if (cd > L) toward(cx, cy, cz, k * 0.9 * (1 + 2 * f.fear) * Math.min(1, cd / R));
    }
    if (big) frighten(f, big.x, big.y, big.z, 0.7);

    // keep to its own layer of water
    let zoneY = F.bottom ? fl + sp.D * L * 0.5 + 0.1 : fl + (T.H - fl) * C.clamp(sp.zone + f.zoff * (1 - sp.school * 0.5), 0.05, 0.97);
    if (sleep > 0.3 && !F.bottom) zoneY = C.lerp(zoneY, fl + (T.H - fl) * 0.28, sleep);
    dy += C.clamp((zoneY - f.y) / (T.H * 0.12), -1.2, 1.2) * (F.bottom ? 2.4 : 0.9);

    // the glass, the floor and the surface
    const reach = 2 + f.v * 1.1 + L;
    if (f.x < reach) dx += sq((reach - f.x) / reach) * 6;
    if (f.x > T.W - reach) dx -= sq((f.x - T.W + reach) / reach) * 6;
    const front = 1 + L * 0.7, back = 2 + L;
    if (f.z < front) dz += sq((front - f.z) / front) * 5;
    if (f.z > T.Dz - back) dz -= sq((f.z - T.Dz + back) / back) * 5;
    const top = F.keel ? 0.6 : 0.8 + L * 0.35;
    if (f.y > T.H - top) dy -= sq((f.y - T.H + top) / top) * 4;
    const low = F.bottom ? 0.1 : 1 + L * 0.5;
    if (f.y < fl + low) dy += sq((fl + low - f.y) / low) * 5;
    // stones and wood
    for (const rk of T.solid.rocks) {
      const ex = (f.x - rk.x) / (rk.rx + L), ey = (f.y - rk.y) / (rk.ry + L), ez = (f.z - rk.z) / (rk.rz + L), q = ex * ex + ey * ey + ez * ez;
      if (q < 1.7) { const k = (1.7 - q) * 2.5 / Math.sqrt(q + 1e-6); dx += ex * k; dy += ey * k * 1.2; dz += ez * k; }
    }
    const wb = T.solid.woodBox;
    if (wb && f.x > wb.x0 - 3 && f.x < wb.x1 + 3 && f.y > wb.y0 - 3 && f.y < wb.y1 + 3 && f.z > wb.z0 - 3 && f.z < wb.z1 + 3) {
      for (const s of T.solid.wood) {
        const qx = s.x1 - s.x0, qy = s.y1 - s.y0, ql = qx * qx + qy * qy || 1;
        const u = C.clamp(((f.x - s.x0) * qx + (f.y - s.y0) * qy) / ql, 0, 1);
        const ex = f.x - (s.x0 + qx * u), ey = f.y - (s.y0 + qy * u), ez = f.z - s.z, d = Math.hypot(ex, ey, ez), lim = s.r + L * 0.6 + 1;
        if (d < lim && d > 1e-4) { const k = (lim - d) / lim * 3 / d; dx += ex * k; dy += ey * k; dz += ez * k; }
      }
    }

    // fear
    if (f.fear > 0.02) {
      const k = f.fear * 7;
      dx += f.fx * k; dy += f.fy * k; dz += f.fz * k;
      want = Math.max(want, cruise * (1.4 + 4 * f.fear));
      f.fear = Math.max(0, f.fear - dt * 0.65);
    }

    // food, eggs, and begging at the front of the tank
    if (sleep < 0.5 && f.hunger > 0.1 && (f.mode === 'swim' || f.mode === 'rest' || f.mode === 'guard' && f.hunger > 0.7)) {
      f.ft -= dt;
      if (f.ft <= 0 || (f.food && f.food.gone)) { f.ft = 0.25 + Math.random() * 0.2; f.food = pickFood(T, f, sp, fl); }
      const p = f.food;
      if (p) {
        const hx = f.x + f.hx * L * 0.5, hy = f.y + f.hy * L * 0.5, hz = f.z + f.hz * L * 0.5;
        const d = Math.hypot(p.x - hx, p.y - hy, p.z - hz);
        toward(p.x, p.y, p.z, 3 + 4 * f.hunger);
        want = Math.max(want, cruise * C.clamp(d / (L * 2), 0.6, 2.2));
        if (f.mode === 'rest') f.mode = 'swim';
        if (d < 0.5 + L * 0.18) bite(T, f, sp, p);
      }
    } else f.food = null;
    if (!f.food && sleep < 0.3 && !F.bottom && !fry && f.hunger > 0.6 + f.zoff * 0.4 && light > 0.6 && f.mode === 'swim') {
      toward(T.W * (0.5 + 0.2 * Math.sin(f.wseed)), T.H - 3 - L, 2 + L, (f.hunger - 0.5) * 3.5);
      want = Math.max(want, cruise * 0.9);
    }

    // what it is busy with
    let maxPitch = F.bottom ? 0.35 : F.keel ? 0.3 : 0.55, rateK = 1;
    switch (f.mode) {
      case 'arrive':
        f.mt -= dt; want = Math.max(want, cruise * 1.4);
        if (f.mt <= 0) f.mode = 'swim';
        break;
      case 'rest':                                          // bottom fish sitting on the sand
        f.mt -= dt; want = 0; dx = f.hx; dy = -0.4; dz = f.hz; rateK = 0.2;
        if (f.mt <= 0 || f.fear > 0.2) { f.mode = 'swim'; f.mt = 0; }
        break;
      case 'gulp': {                                        // a catfish darting up for a breath of air
        maxPitch = 0.92;
        const d = toward(f.tgt.x, T.H - 0.2, f.tgt.z, 6);
        want = cruise * 2.4;
        if (d < 1 || f.y > T.H - 0.8) { f.mode = 'swim'; f.tgt = null; f.mt = 0; }
        break;
      }
      case 'court': {                                       // a male following a female
        const o = byId(T, f.tgt);
        f.mt -= dt;
        if (!o || f.mt <= 0) { f.mode = 'swim'; f.tgt = null; break; }
        toward(o.x - o.hx * L * 0.8, o.y, o.z, 4);
        want = Math.max(want, Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z) > L * 1.5 ? cruise * 2.2 : o.v * 1.05);
        f.phase += dt * 6;
        break;
      }
      case 'spawn': {                                       // a female (or pair) heading to lay eggs
        f.mt -= dt;
        const d = toward(f.tgt.x, f.tgt.y, f.tgt.z, 4);
        want = Math.max(want, cruise * C.clamp(d / 4, 0.4, 1.8));
        maxPitch = 0.75;
        if (d < 1.6 + L * 0.3 || f.mt <= 0) lay(T, f, sp);
        break;
      }
      case 'guard': {                                       // parents watching their eggs or young
        const c = T.clutches.find(q => q.id === f.tgt) || null;
        const site = c || f.brood;
        f.mt -= dt;
        if (!site || (!c && f.mt <= 0)) { f.mode = 'swim'; f.tgt = null; f.brood = null; break; }
        const d = toward(site.x, site.y + L * 0.6, site.z, d0(site, f) > 5 ? 3 : 0.6);
        want = d > 5 ? cruise * 1.2 : cruise * 0.35;
        if (f.chase) {
          const o = byId(T, f.chase);
          f.ct -= dt;
          if (!o || f.ct <= 0) f.chase = 0;
          else { toward(o.x, o.y, o.z, 6); want = cruise * 2.6; if (Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z) < L * 1.2) frighten(o, f.x, f.y, f.z, 0.9); }
        } else {
          for (const o of T.fish) {
            if (o === f || o.dead || o.s === f.s && (o.mode === 'guard' && o.tgt === f.tgt || o.age < m * 0.3)) continue;
            if (Math.hypot(o.x - site.x, o.y - site.y, o.z - site.z) < 9 + L) { f.chase = o.id; f.ct = 2.5; break; }
          }
        }
        break;
      }
      case 'nest': {                                        // a male gourami blowing a bubble nest
        const n = T.nests.find(q => q.id === f.tgt);
        if (!n) { f.mode = 'swim'; break; }
        const d = toward(n.x, T.H - L * 0.7, n.z, 3.5);
        want = d > 4 ? cruise : cruise * 0.3;
        maxPitch = 0.7;
        if (d < 3) n.size = Math.min(1, n.size + dt / 25);
        for (const o of T.fish) if (o !== f && !o.dead && o.s !== f.s && Math.hypot(o.x - n.x, o.z - n.z) < 7 && o.y > T.H - 10) frighten(o, f.x, f.y, f.z, 0.4);
        break;
      }
      case 'hunt': {
        const o = byId(T, f.tgt);
        f.mt -= dt;
        if (!o || f.mt <= 0 || hidden(T, o)) { f.mode = 'swim'; f.tgt = null; break; }
        const d = toward(o.x + o.hx * o.v * 0.4, o.y, o.z + o.hz * o.v * 0.4, 6);
        want = cruise * 2.4;
        if (d < 4) frighten(o, f.x, f.y, f.z, 0.8);
        if (d < 0.5 + L * 0.2) {
          o.dead = true; f.hunger = Math.max(0, f.hunger - 0.3); f.mode = 'swim'; f.tgt = null;
          if (T.day - T.lastEaten > 0.6) { T.lastEaten = T.day; note(T, `A ${lower(sp.common)} caught a young ${lower(T.sp[o.s].common)}.`, f.s); }
        }
        break;
      }
      default: {                                             // 'swim'
        if (fry) {
          // the young keep to cover, or close to their mother
          const mom = f.mother ? byId(T, f.mother) : null;
          if (mom && mom.mode === 'guard' && f.age < m * 0.25) toward(mom.x, mom.y - mom.len * 0.5, mom.z, 2.5);
          else {
            const c = nearestCover(T, f.x, f.z);
            if (c && c.d < 30) toward(c.p.x + Math.sin(f.wseed) * c.p.r * 0.4, Math.min(c.p.top - 1, fl + 2 + (f.wseed % 5)), c.p.z + Math.cos(f.wseed) * c.p.r * 0.3, 1.6);
          }
          want *= 0.7;
        } else if (F.bottom) {
          if (sleep > 0.5) {
            const c = f.den || (f.den = den(T, f));
            if (toward(c.x, c.y, c.z, 2) < 3) { f.mode = 'rest'; f.mt = 4 + Math.random() * 8; }
          } else if (!f.food && Math.random() < dt * 0.06) { f.mode = 'rest'; f.mt = 2 + Math.random() * 6; }
          else if (F.gulps && !f.food && Math.random() < dt / 70) { f.mode = 'gulp'; f.tgt = { x: f.x, z: f.z }; }
          if (sleep < 0.5) f.den = null;
          want *= 0.8;
        } else if (sp.eatsFry && f.hunger > 0.25 && sleep < 0.3 && Math.random() < dt * 0.8) {
          const prey = findPrey(T, f, sp);
          if (prey && Math.random() < sp.eatsFry) { f.mode = 'hunt'; f.tgt = prey.id; f.mt = 5; }
        }
      }
    }

    // sleepy fish drift slowly and stop schooling
    if (sleep > 0.05 && f.mode !== 'hunt') want *= 1 - 0.82 * sleep;
    if (f.fear > 0.3) want = Math.max(want, cruise * (1.4 + 4 * f.fear));

    // turn toward where it wants to go, no faster than it can
    let n = Math.hypot(dx, dy, dz);
    if (n < 1e-6) { dx = f.hx; dy = f.hy; dz = f.hz; n = 1; }
    dx /= n; dy /= n; dz /= n;
    const rate = (2 + 6 * Math.min(1, f.fear)) * C.clamp(4 / L, 0.55, 1.6) * rateK * (f.mode === 'hunt' || f.mode === 'gulp' ? 1.8 : 1);
    turn(f, dx, dy, dz, rate * dt, maxPitch);
    f.v += (want - f.v) * Math.min(1, dt * (f.fear > 0.2 ? 9 : 2.4));
    f.v = C.clamp(f.v, 0, cruise * 6);
    f.x += f.hx * f.v * dt; f.y += f.hy * f.v * dt; f.z += f.hz * f.v * dt;
    // never through stone or glass
    for (const rk of T.solid.rocks) {
      const ex = (f.x - rk.x) / rk.rx, ey = (f.y - rk.y) / rk.ry, ez = (f.z - rk.z) / rk.rz, q = ex * ex + ey * ey + ez * ez;
      if (q < 1) { const k = 1 / Math.sqrt(q + 1e-9); f.x = rk.x + ex * k * rk.rx; f.y = rk.y + ey * k * rk.ry; f.z = rk.z + ez * k * rk.rz; }
    }
    keepIn(T, f, sp);
    // the tail beats faster the faster it swims
    const hz = C.clamp(0.9 + 1.5 * f.v / Math.max(L, 0.5), 0.9, 9);
    f.phase += dt * TAU * hz * (sleep > 0.6 ? 0.5 : 1);
    f.beat = C.clamp(0.22 + 0.6 * f.v / Math.max(cruise, 0.1), 0.15, 1);
  }
  const d0 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  function byId(T, id) { if (!id) return null; for (const f of T.fish) if (f.id === id && !f.dead) return f; return null; }
  function frighten(f, x, y, z, amt) {
    if (f.crawls) { way(f).startle(f, x, y, z, amt); return; }
    if (amt <= f.fear) return;
    let ex = f.x - x, ey = f.y - y, ez = f.z - z;
    const d = Math.hypot(ex, ey, ez) || 1;
    ex /= d; ey /= d; ez /= d;
    const mix = f.fear / (amt || 1);
    f.fx = f.fx * mix + ex * (1 - mix); f.fy = f.fy * mix + ey * 0.5 * (1 - mix); f.fz = f.fz * mix + ez * (1 - mix);
    f.fear = amt;
    if (f.mode === 'rest') f.mode = 'swim';
    f.sleep *= 0.6;
  }
  // rotate the heading toward a direction by at most maxA radians; big turns swing round sideways, as fish do
  function turn(f, tx, ty, tz, maxA, maxPitch) {
    const dot = f.hx * tx + f.hy * ty + f.hz * tz;
    if (dot < 0.9999) {
      let px = tx - f.hx * dot, py = ty - f.hy * dot, pz = tz - f.hz * dot;
      if (dot < 0.35) {                                       // prefer a level turn to a loop
        let qx = -f.hz, qz = f.hx;
        const qn = Math.hypot(qx, qz) || 1; qx /= qn; qz /= qn;
        let side = px * qx + pz * qz;
        if (Math.abs(side) < 1e-3) side = f.id % 2 ? 1 : -1;
        const w = (0.35 - dot) / 1.35;
        const s = Math.sign(side);
        px = px * (1 - w) + qx * s * w * 2; py *= 1 - w; pz = pz * (1 - w) + qz * s * w * 2;
      }
      const pn = Math.hypot(px, py, pz);
      if (pn > 1e-6) {
        px /= pn; py /= pn; pz /= pn;
        const a = Math.min(Math.acos(C.clamp(dot, -1, 1)), maxA), c = Math.cos(a), s = Math.sin(a);
        f.hx = f.hx * c + px * s; f.hy = f.hy * c + py * s; f.hz = f.hz * c + pz * s;
      }
    }
    if (Math.abs(f.hy) > maxPitch) {
      const h = Math.hypot(f.hx, f.hz) || 1e-6, want = Math.sqrt(1 - maxPitch * maxPitch);
      f.hy = Math.sign(f.hy) * maxPitch;
      if (h < 1e-5) { f.hx = want; f.hz = 0; } else { f.hx *= want / h; f.hz *= want / h; }
    }
    norm(f);
  }

  // what a hungry fish goes for: flakes, sinking pellets, or an unguarded clutch of eggs
  function pickFood(T, f, sp, fl) {
    const F = sp.F, range = 16 + 22 * f.hunger;
    let best = null, bd = range;
    for (const p of T.food) {
      if (p.gone || p.held) continue;
      if (F.bottom ? p.y > fl + 7 + (f.hunger > 0.6 ? 6 : 0) : p.rest && !F.keel ? f.hunger < 0.75 : false) continue;
      if (F.keel && p.y < T.H - 6) continue;
      const d = Math.hypot(p.x - f.x, (p.y - f.y) * 1.3, p.z - f.z);
      if (d < bd) { bd = d; best = p; }
    }
    if (best && bd < 10 || f.hunger < 0.15) return best;
    for (const c of T.clutches) {
      if (c.n <= 0 || c.s === f.s && c.guards.includes(f.id)) continue;
      const guarded = c.guards.some(id => { const g = byId(T, id); return g && d0(g, c) < 6; });
      if (guarded) continue;
      const d = Math.hypot(c.x - f.x, c.y - f.y, c.z - f.z);
      if (d < bd * 0.8) { bd = d; best = c; }
    }
    return best;
  }
  function bite(T, f, sp, p) {
    if (p.eggs) {                                              // a clutch
      f.eggT = (f.eggT || 0) - 1;
      if (f.eggT > 0) return;
      f.eggT = 30;
      p.n = Math.max(0, p.n - 1); f.hunger = Math.max(0, f.hunger - 0.03);
      if (p.n <= 0) { f.food = null; }
      return;
    }
    if (p.kind === 'wafer') { p.left -= 0.09; p.gone = p.left <= 0.04; f.ft = 0.8 + Math.random(); } else p.gone = true;      // a mouthful of a wafer, all of anything smaller
    f.food = null;
    f.hunger = Math.max(0, f.hunger - (p.kind === 'flake' ? 0.13 : 0.25));
    f.snap = 0.18;
  }
  function hidden(T, o) {
    const c = nearestCover(T, o.x, o.z);
    return c && c.d < c.p.r * 0.8 && o.y < c.p.top && c.p.kind !== 'float' && c.p.kind !== 'carpet';
  }
  function nearestCover(T, x, z) {
    let best = null, bd = 1e9;
    for (const p of T.cover) {
      if (p.kind === 'float') continue;
      const d = Math.hypot(p.x - x, (p.z - z) * 0.8);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { p: best, d: bd } : null;
  }
  function findPrey(T, f, sp) {
    let best = null, bd = 14;
    for (const o of T.fish) {
      if (o.dead || o === f || o.len > f.len * (o.crawls ? 0.2 : 0.35) || o.mother === f.id) continue;
      if (o.s === f.s && sp.F.eatsFry < 1) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z);
      if (d < bd && !hidden(T, o)) { bd = d; best = o; }
    }
    return best;
  }
  function den(T, f) {                                         // a resting place for a bottom fish: under wood or by a stone
    const spots = [];
    for (const rk of T.solid.rocks) spots.push({ x: rk.x + rk.rx * (f.wseed % 2 ? 1.05 : -1.05), z: rk.z - rk.rz * 0.6 });
    for (const s of T.solid.wood) if (s.y0 < TK.floorY(T, s.x0, s.z) + 5) spots.push({ x: s.x0, z: s.z - s.r - 1 });
    for (const p of T.cover) if (p.kind !== 'float') spots.push({ x: p.x, z: p.z - 1 });
    if (!spots.length) spots.push({ x: f.x, z: f.z });
    let best = spots[0], bd = 1e9;
    for (const s of spots) { const d = Math.hypot(s.x - f.x, s.z - f.z) + ((f.wseed * 7.7 + s.x) % 9); if (d < bd) { bd = d; best = s; } }
    const x = C.clamp(best.x, 2, T.W - 2), z = C.clamp(best.z, 1, T.Dz - 1);
    return { x, y: TK.floorY(T, x, z) + 0.6, z };
  }

  // ------------------------------------------------------------------ the slow things: hunger, age, courtship, eggs, birth, death
  function life(T, dd, light, away) {
    const cap = capacity(T), ld = bioload(T), room = C.clamp(2 * (1 - ld / cap), 0, 1), born = [];
    T.tell = (text, k) => note(T, text, k);
    FM.grow(T, dd, light); if (away) GL.graze(T, dd);
    GL.stepJelly(T, (mom, n) => born.push([mom, n]));
    for (const f of T.fish) {
      if (f.dead) continue;
      if (f.crawls) { way(f).live(T, f, dd, away, (mom, n) => born.push([mom, n])); continue; }
      const sp = T.sp[f.s];
      f.age += dd;
      f.hunger = Math.min(1, f.hunger + dd * HUNGER * (f.sleep > 0.5 ? 0.6 : 1));
      if (f.snap) f.snap = Math.max(0, f.snap - dd * DAY);
      if (f.age > sp.life && Math.random() < dd * 0.5) {
        f.dead = true;
        note(T, `A ${lower(sp.common)} died of old age, ${Math.round(f.age)} days old.`, f.s);
        continue;
      }
      if (f.gravid >= 0) {
        f.gravid += dd;
        if (f.gravid > 5 && light > 0.5) { birth(T, f, sp, room); f.gravid = -1; }
        continue;
      }
      // a mature, well-fed female in a tank with room may spawn
      if (f.male || f.mode !== 'swim' || f.age < matureAge(sp) || f.hunger > 0.4 || room <= 0) continue;
      if (!sp.nocturnal && light < 0.8) continue;
      if (Math.random() > RATE[sp.F.breed] * dd * room) continue;
      const male = mate(T, f, sp);
      if (!male) continue;
      begin(T, f, male, sp);
    }
    for (const [mom, n] of born) for (let i = 0; i < n; i++) { const c = spawn(T, mom.s, { age: 0, male: Math.random() < 0.5, hunger: 0.2, at: { x: C.clamp(mom.x + (Math.random() - 0.5) * 5, 1, T.W - 1), y: mom.y, z: mom.z < 0.5 ? mom.z : C.clamp(mom.z + (Math.random() - 0.5) * 3, 1, T.Dz - 1.5) }, mother: mom.id }); c.hide = 0; }
    // eggs hatch
    for (const c of T.clutches) {
      if (c.done || c.n <= 0 || T.day < c.hatch) continue;
      c.done = true;
      const sp = T.sp[c.s];
      const n = Math.min(8, Math.round(c.n * SURVIVE[c.site] * room * (0.7 + Math.random() * 0.6)));
      if (n > 0) {
        const mom = c.guards.map(id => byId(T, id)).find(g => g && !g.male) || null;
        for (let i = 0; i < n; i++) {
          const fry = spawn(T, c.s, { age: 0, male: Math.random() < 0.5, hunger: 0.2, at: { x: c.x + (Math.random() - 0.5) * 3, y: c.y + Math.random() * 1.5, z: C.clamp(c.z + (Math.random() - 0.5) * 2, 0.6, T.Dz - 1) }, mother: mom ? mom.id : 0 });
          fry.hx = Math.random() - 0.5; fry.hz = Math.random() - 0.5; norm(fry);
        }
        note(T, `${cap1(words(n))} ${lower(sp.common)} fry hatched.`, c.s);
      } else if (c.n0 > 0) note(T, `None of the ${lower(sp.common)} eggs hatched.`, c.s);
      for (const id of c.guards) {
        const g = byId(T, id);
        if (g && g.mode === 'guard') { if (n > 0 && !g.male) { g.tgt = null; g.brood = { x: c.x, y: c.y, z: c.z }; g.mt = 3 * DAY / 8; } else { g.mode = 'swim'; g.tgt = null; } }
      }
    }
    let spent = false;
    for (const c of T.clutches) {
      if (!c.done && c.n <= 0) { c.done = true; note(T, `The ${lower(T.sp[c.s].common)} eggs were all eaten.`, c.s); }
      if (c.done) spent = true;
    }
    if (spent) {
      for (const c of T.clutches) if (c.done) for (const id of c.guards) { const g = byId(T, id); if (g && g.mode === 'guard' && g.tgt === c.id) { g.mode = 'swim'; g.tgt = null; } }
      T.clutches = T.clutches.filter(c => !c.done);
    }
    // bubble nests: once built, the female comes to lay; unattended ones fall apart
    for (const n of T.nests) {
      const owner = byId(T, n.owner);
      if (!owner || owner.mode !== 'nest' && owner.mode !== 'guard') { n.size -= dd * 2; if (n.size <= 0) n.done = true; continue; }
      if (n.size >= 1 && !n.laid) {
        const fem = byId(T, n.female);
        if (fem && fem.mode === 'swim') { fem.mode = 'spawn'; fem.tgt = { x: n.x, y: T.H - 1.2, z: n.z, nest: n.id }; fem.mt = 20; n.laid = true; }
        else if (!fem) { n.laid = true; owner.mode = 'swim'; n.done = true; }
      }
    }
    if (T.nests.some(n => n.done)) T.nests = T.nests.filter(n => !n.done);
  }
  function mate(T, f, sp) {
    let best = null, bd = 1e9;
    for (const o of T.fish) {
      if (o.dead || o.s !== f.s || !o.male || o.mode !== 'swim' || o.age < matureAge(sp)) continue;
      const d = d0(o, f);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function begin(T, f, male, sp) {
    const kind = sp.F.breed, r = Math.random;
    if (kind === 'live') {
      f.gravid = 0;
      male.mode = 'court'; male.tgt = f.id; male.mt = 8;
      return;
    }
    if (kind === 'nest') {
      const spot = T.cover.filter(p => p.kind === 'float' || p.kind === 'grass' || p.kind === 'stem');
      const at = spot.length ? spot[Math.floor(r() * spot.length)] : { x: male.x, z: male.z };
      const n = { id: T.nextId++, s: f.s, owner: male.id, female: f.id, x: C.clamp(at.x + (r() - 0.5) * 6, 4, T.W - 4), z: C.clamp(at.z, 3, T.Dz - 3), size: 0, laid: false };
      T.nests.push(n);
      male.mode = 'nest'; male.tgt = n.id;
      note(T, `A male ${lower(sp.common)} is blowing a bubble nest at the surface.`, f.s);
      return;
    }
    let tgt, site;
    if (kind === 'glass') { site = 'glass'; tgt = { x: C.clamp(f.x + (r() - 0.5) * 10, 3, T.W - 3), y: TK.floorY(T, f.x, 0.6) + 2 + r() * 10, z: 0.7 }; }
    else if (kind === 'site') {
      const opts = [];
      for (const rk of T.solid.rocks) if (rk.rx > 3) opts.push({ site: 'rock', x: rk.x + (r() - 0.5) * rk.rx, y: rk.y + rk.ry * 0.3, z: rk.z - rk.rz * 0.95 });
      for (const p of T.cover) if (p.kind === 'sword' || p.kind === 'fern') opts.push({ site: 'leaf', x: p.x + (r() - 0.5) * 3, y: p.y + p.h * 0.55, z: p.z - 1 });
      for (const s of T.solid.wood) if (s.r > 1) opts.push({ site: 'wood', x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2 + s.r, z: s.z - s.r });
      const o = opts.length ? opts[Math.floor(r() * opts.length)] : { site: 'rock', x: f.x, y: TK.floorY(T, f.x, f.z) + 1, z: f.z };
      site = o.site; tgt = { x: o.x, y: Math.min(o.y, T.H - 3), z: C.clamp(o.z, 0.8, T.Dz - 1) };
    } else {
      const plants = T.cover.filter(p => p.kind !== 'float');
      const p = plants.length ? plants[Math.floor(r() * plants.length)] : null;
      site = 'plant';
      tgt = p ? { x: p.x + (r() - 0.5) * p.r, y: Math.min(p.top - 1, p.y + 2 + r() * Math.max(1, p.h * 0.7)), z: p.z, plant: p.kind } : { x: f.x, y: f.y, z: f.z };
    }
    f.mode = 'spawn'; f.tgt = Object.assign(tgt, { site }); f.mt = 16; f.partner = male.id;
    male.mode = 'court'; male.tgt = f.id; male.mt = 16;
  }
  function lay(T, f, sp) {
    const t = f.tgt || { x: f.x, y: f.y, z: f.z, site: 'plant' }, male = byId(T, f.partner);
    const kind = sp.F.breed;
    let site = t.site, n;
    if (t.nest) { site = 'nest'; n = 20 + Math.floor(Math.random() * 20); }
    else if (kind === 'glass') n = 6 + Math.floor(Math.random() * 8);
    else if (kind === 'site') n = 24 + Math.floor(Math.random() * 30);
    else n = 12 + Math.floor(Math.random() * 20);
    const c = { id: T.nextId++, s: f.s, site, x: t.x, y: t.y, z: t.z, n, n0: n, laid: T.day, hatch: T.day + HATCH[site] * (0.85 + Math.random() * 0.3), guards: [], eggs: true, seed: Math.floor(Math.random() * 1e9) };
    T.clutches.push(c);
    f.mode = 'swim'; f.tgt = null; f.mt = 0;
    if (male && male.mode === 'court') { male.mode = 'swim'; male.tgt = null; }
    if (kind === 'site' || site === 'nest') {
      const gs = site === 'nest' ? [male] : [f, male];
      for (const g of gs) if (g) { g.mode = 'guard'; g.tgt = c.id; g.mt = 0; c.guards.push(g.id); }
      if (site === 'nest') { const nest = T.nests.find(q => q.id === t.nest); if (nest) c.nest = nest.id; }
    }
    const who = male ? `A pair of ${lower(plural(sp, 2))}` : `A ${lower(sp.common)}`;
    const text = site === 'plant' ? `${who} scattered eggs in the ${PLANT_NAME[t.plant] || 'plants'}.`
      : site === 'glass' ? `${who} stuck ${words(n)} eggs to the front glass.`
      : site === 'nest' ? `A female ${lower(sp.common)} laid her eggs in the bubble nest; the male guards it.`
      : `${who} laid eggs on the ${site === 'rock' ? 'stone' : site === 'wood' ? 'wood' : 'broad leaf'} and stand guard.`;
    note(T, text, f.s);
  }
  function birth(T, f, sp, room) {
    const n = Math.max(1, Math.round((2 + Math.random() * 4) * (0.4 + 0.6 * room)));
    for (let i = 0; i < n; i++) {
      const fry = spawn(T, f.s, { age: 0, male: Math.random() < 0.5, hunger: 0.2, at: { x: f.x + (Math.random() - 0.5) * 2, y: f.y - 0.5, z: f.z } });
      fry.hx = Math.random() - 0.5; fry.hz = Math.random() - 0.5; norm(fry);
    }
    note(T, `A ${lower(sp.common)} gave birth to ${words(n)} fry.`, f.s);
  }

  // ------------------------------------------------------------------ things the keeper does
  function feed(T, x, z) {
    const r = Math.random, live = T.fish.filter(f => !f.dead && !f.crawls), bottom = live.filter(f => T.sp[f.s].F.bottom).length, shrimp = CR.crowd(T), snails = GL.crowd(T);
    x = x == null ? T.W * (0.4 + 0.2 * r()) : x; z = z == null ? T.Dz * 0.25 : z;
    const n = Math.min(70, 6 + Math.round((live.length - bottom) * 1.1 + r() * 4));
    for (let i = 0; i < n; i++) T.food.push({ kind: 'flake', x: C.clamp(x + (r() - 0.5) * 5, 1, T.W - 1), y: T.H - 0.15, z: C.clamp(z + (r() - 0.5) * 5, 0.8, T.Dz - 0.8), vx: (r() - 0.5) * 0.8, vz: (r() - 0.5) * 0.4, float: 3 + r() * 14, t: 0, ph: r() * TAU, rot: r() * TAU, c: r() });
    if (bottom) for (let i = 0, m = Math.min(24, 2 + Math.round(bottom * 0.9)); i < m; i++) T.food.push({ kind: 'pellet', x: C.clamp(x + (r() - 0.5) * 4, 1, T.W - 1), y: T.H - 0.2, z: C.clamp(z + (r() - 0.5) * 4, 0.8, T.Dz - 0.8), vx: 0, vz: 0, float: 0.5, t: 0, ph: r() * TAU, rot: 0, c: r() });
    // a wafer of pressed algae for the shrimp and the snails, which lies there while they gather
    if (shrimp || snails) for (let i = 0, m = 1 + (shrimp > 16 ? 1 : 0); i < m; i++) if (T.food.filter(p => p.kind === 'wafer' && !p.gone).length < 3) T.food.push({ kind: 'wafer', left: 1, x: C.clamp(x + (r() - 0.5) * 14, 5, T.W - 5), y: T.H - 0.2, z: C.clamp(Math.min(z, T.Dz * 0.35) + (r() - 0.5) * 6, 3, T.Dz - 4), vx: 0, vz: 0, float: 0.4, t: 0, ph: r() * TAU, rot: 0, c: r() });
    if (T.food.length > 160) T.food.splice(0, T.food.length - 160);
    T.fedAt = T.day;
    // the hungry ones notice at once
    for (const f of T.fish) if (!f.dead && f.hunger > 0.15) f.ft = 0;
  }
  // The magnet that wipes the front glass: across and back from the top down to the sand. Nobody likes it to come near.
  const PAD = { w: 5.2, h: 7.4, speed: 62 };
  function wipe(T) { if (!T.wipe) T.wipe = { x: -PAD.w, y: T.H - PAD.h * 0.42, dir: 1, eaten: 0 }; return T.wipe; }
  function stepWipe(T, dt) {
    const w = T.wipe, x0 = w.x; w.x += w.dir * PAD.speed * dt; for (let x = Math.min(x0, w.x); x <= Math.max(x0, w.x); x += 1) for (const e of [-0.34, 0, 0.34]) w.eaten += FM.eat(T, x, w.y + e * PAD.h, PAD.h * 0.24, 1);
    T.jelly = T.jelly.filter(j => !(j.z === 0 && Math.abs(j.x - w.x) < PAD.w * 0.6 && Math.abs(j.y - w.y) < PAD.h * 0.55));
    for (const f of T.fish) if (!f.dead) { const d = Math.hypot(f.x - w.x, f.y - w.y); if (f.glides ? f.on === GL.GLASS && d < 9 : f.z < 14 && d < 15 && !f.crawls) frighten(f, w.x, w.y, -4, f.glides ? 0.95 : 0.4); }
    if (w.dir > 0 ? w.x > T.W + PAD.w : w.x < -PAD.w) { w.dir = -w.dir; w.y -= PAD.h * 0.86; if (w.y < TK.floorY(T, w.dir > 0 ? 0 : T.W, 0) - PAD.h * 0.3) { T.wipe = null; if (w.eaten > 60) note(T, 'The front glass was wiped clean.'); } }
  }
  // a tap on the front glass at x, y
  function tap(T, x, y) {
    for (const f of T.fish) {
      if (f.dead) continue;
      const d = Math.hypot(f.x - x, f.y - y, f.z * 1.3);
      if (d < 28) frighten(f, x, y, -6, C.clamp(1.1 - d / 28, 0.15, 1));
    }
  }
  function toggleLights(T) {
    const tod = T.lt - Math.floor(T.lt), on = TK.lightAt(T.lt) > 0.5;
    // jump the light clock (not the fish's clock) to dusk or to dawn
    if (on) T.lt = Math.floor(T.lt) + 0.72 + (tod > 0.72 ? 1 : 0);
    else T.lt = Math.floor(T.lt) + (tod >= 0.955 ? 1 : 0.955);
    return !on;
  }

  // ------------------------------------------------------------------ words about a fish
  function describe(T, f) {
    if (f.crawls) return way(f).describe(T, f);
    const sp = T.sp[f.s], F = sp.F, m = matureAge(sp);
    if (f.sleep > 0.6) return F.bottom || sp.nocturnal ? 'Resting through the day' : 'Asleep';
    if (f.fear > 0.35) return 'Startled';
    switch (f.mode) {
      case 'arrive': return 'Settling in';
      case 'rest': return 'Resting on the sand';
      case 'gulp': return 'Rising for a gulp of air';
      case 'court': return 'Courting';
      case 'spawn': return 'About to lay eggs';
      case 'guard': return f.brood ? 'Watching over its young' : 'Guarding eggs';
      case 'nest': return 'Blowing a bubble nest';
      case 'hunt': return 'Hunting';
    }
    if (f.food) return f.food.eggs ? 'Raiding a clutch of eggs' : 'Feeding';
    if (f.gravid >= 0) return 'Heavy with young';
    if (f.age < m * 0.3) return f.mother ? 'Keeping close to its mother' : 'Hiding among the plants';
    if (f.hunger > 0.6 && !F.bottom && T.light > 0.6) return 'Hungry, waiting at the front';
    if (F.bottom) return 'Sifting the sand';
    return sp.school > 0.5 ? 'Schooling' : sp.school > 0.2 ? 'Cruising with the group' : 'Patrolling';
  }
  function hungerWord(h) { return h < 0.2 ? 'Full' : h < 0.45 ? 'Content' : h < 0.7 ? 'Hungry' : 'Very hungry'; }
  function facts(T, k) {
    const sp = T.sp[k], F = sp.F, out = [];
    if (F.crawls) return (F.glides ? GL : CR).facts(sp);
    out.push(sp.school > 0.75 ? 'Schools tightly' : sp.school > 0.45 ? 'Keeps in a loose school' : sp.school > 0.15 ? 'Likes company' : 'Lives alone or in pairs');
    out.push(F.bottom ? 'Lives on the bottom' : sp.zone > 0.85 ? 'Lives just under the surface' : sp.zone > 0.6 ? 'Keeps to the upper water' : sp.zone > 0.35 ? 'Swims in the middle water' : 'Keeps low');
    if (sp.nocturnal) out.push('Comes out at night');
    if (F.gulps) out.push('Gulps air at the surface');
    out.push({ scatter: 'Scatters its eggs among plants', live: 'Gives birth to live young', glass: 'Sticks its eggs to the glass', site: 'Lays eggs on a stone or leaf and guards them', nest: 'Builds a bubble nest' }[F.breed]);
    if (sp.eatsFry >= 0.5) out.push('Eats other fishes’ fry');
    out.push(`Grows to about ${sp.L.toFixed(1)} cm and lives about ${Math.round(sp.life)} days`);
    return out;
  }
  function note(T, text, k) {
    T.log.push({ d: T.day, text, k: k == null ? -1 : k });
    if (T.log.length > 60) T.log.splice(0, T.log.length - 60);
    if (T.onNote) T.onNote(text);
    return true;
  }
  function counts(T) {
    const out = T.sp.map(() => ({ adults: 0, young: 0, males: 0, females: 0, eggs: 0 }));
    for (const f of T.fish) {
      if (f.dead) continue;
      const c = out[f.s], sp = T.sp[f.s];
      if (f.age < matureAge(sp)) c.young++; else { c.adults++; if (f.male) c.males++; else c.females++; }
      if (f.crawls && f.gravid >= 0) c.eggs += f.clutch;
    }
    for (const c of T.clutches) out[c.s].eggs += c.n;
    for (const j of T.jelly) if (out[j.s]) out[j.s].eggs += j.n;
    return out;
  }

  // ------------------------------------------------------------------ keeping it between visits
  const r3 = x => Math.round(x * 1000) / 1000, r1 = x => Math.round(x * 10) / 10;
  function save(T) {
    return {
      v: 1, seed: T.seed, biotope: T.biotope, vol: T.vol, day: r3(T.day), lt: r3(T.lt), nextId: T.nextId, nextSpecies: T.nextSpecies, fedAt: r3(T.fedAt), size: [r1(T.W), r1(T.H), r1(T.Dz)],
      species: T.species,
      fish: T.fish.filter(f => !f.dead).map(f => [f.id, f.s, f.male ? 1 : 0, r3(f.age), r1(f.x), r1(f.y), r1(f.z), r3(f.hunger), r3(f.size), r3(f.gravid), f.mother || 0].concat(f.crawls ? way(f).save(T, f) : [])),
      clutches: T.clutches.map(c => [c.id, c.s, c.site, r1(c.x), r1(c.y), r1(c.z), c.n, c.n0, r3(c.laid), r3(c.hatch), c.guards, c.seed]),
      nests: T.nests.map(n => [n.id, n.s, n.owner, n.female, r1(n.x), r1(n.z), r3(n.size), n.laid ? 1 : 0]),
      jelly: T.jelly.map(j => [j.s, j.kind, r1(j.x), r1(j.y), r1(j.z), r1(j.a), j.n, r3(j.laid), r3(j.hatch), j.seed]), film: FM.pack(T.film),
      husks: T.shells.filter(s => s.snail).map(s => [s.s, r1(s.x), r1(s.y), r1(s.z), r1(s.a), r3(s.len), r3(s.t)]),
      log: T.log.slice(-40).map(e => [r3(e.d), e.text, e.k]),
      savedAt: Date.now(),
    };
  }
  function load(o, W, H, Dz) {
    if (!o || o.v !== 1 || !TK.BIOTOPES[o.biotope]) return null;
    const T = blank(o.seed, o.biotope);
    T.vol = o.vol || 160;
    T.day = o.day; T.lt = o.lt; T.nextId = o.nextId; T.nextSpecies = o.nextSpecies; T.fedAt = o.fedAt == null ? -9 : o.fedAt;
    T.species = o.species;
    T.sp = o.species.map(s => makeSpecies(s.seed, s.family));
    const was = o.size || [100, 42, 38];                                // where everyone is only makes sense in a tank of that size
    T.W = W || was[0]; T.H = H || was[1]; T.Dz = Dz || was[2];
    T.solid = TK.solids(T); CR.refit(T);
    T.sp.forEach((sp, k) => { T.goals[k] = newGoal(T, sp); });
    for (const a of o.fish) {
      const k = a[1];
      if (!T.sp[k] || T.species[k].gone) continue;
      const f = spawn(T, k, { male: !!a[2], age: a[3], hunger: a[7], size: a[8], at: { x: a[4], y: a[5], z: a[6] }, mother: a[10] });
      f.id = a[0]; f.gravid = a[9]; if (f.crawls) way(f).restore(T, f, a.slice(11));
    }
    T.clutches = (o.clutches || []).map(a => ({ id: a[0], s: a[1], site: a[2], x: a[3], y: a[4], z: a[5], n: a[6], n0: a[7], laid: a[8], hatch: a[9], guards: a[10] || [], seed: a[11], eggs: true }));
    T.nests = (o.nests || []).map(a => ({ id: a[0], s: a[1], owner: a[2], female: a[3], x: a[4], z: a[5], size: a[6], laid: !!a[7] }));
    T.jelly = (o.jelly || []).filter(a => T.sp[a[0]] && !T.species[a[0]].gone).map(a => ({ id: T.nextId++, s: a[0], kind: a[1], x: a[2], y: a[3], z: a[4], a: a[5], n: a[6], laid: a[7], hatch: a[8], seed: a[9] }));
    T.shells = (o.husks || []).filter(a => T.sp[a[0]] && !T.species[a[0]].gone).map(a => ({ snail: true, s: a[0], x: a[1], y: a[2], z: a[3], front: a[3], a: a[4], len: a[5], t: a[6], on: CR.SAND }));
    if (o.film) FM.unpack(T.film, o.film);
    // guards that were guarding when the tank was saved carry on
    for (const c of T.clutches) for (const id of c.guards) { const g = T.fish.find(f => f.id === id); if (g) { g.mode = 'guard'; g.tgt = c.id; } }
    for (const n of T.nests) { const g = T.fish.find(f => f.id === n.owner); if (g && !n.laid) { g.mode = 'nest'; g.tgt = n.id; } }
    T.log = (o.log || []).map(a => ({ d: a[0], text: a[1], k: a[2] }));
    setSize(T, T.W, T.H, T.Dz);
    T.savedAt = o.savedAt;
    return T;
  }
  // time passed while nobody was watching: the fish age and get hungry, eggs hatch, young are born
  function catchUp(T, seconds) {
    const days = Math.min(3, Math.max(0, seconds / DAY));
    if (days < 0.01) return null;
    const before = T.fish.length;
    let left = days;
    const quiet = T.onNote; T.onNote = null;
    const logLen = T.log.length;
    while (left > 0) {
      const dd = Math.min(0.05, left);
      left -= dd; T.day += dd; T.lt += dd;
      for (const f of T.fish) f.len = lengthOf(f, T.sp[f.s]);
      life(T, dd, 1, true);
      T.fish = T.fish.filter(f => !f.dead);
    }
    T.food = [];
    for (const f of T.fish) if (f.glides) GL.calm(T, f); else if (f.crawls) CR.calm(f); else { f.mode = f.mode === 'guard' || f.mode === 'nest' ? f.mode : 'swim'; f.food = null; }
    T.onNote = quiet;
    return { days, born: Math.max(0, T.fish.length - before), notes: T.log.length - logLen };
  }

  window.Life = { DAY, PAD, create, step, feed, tap, wipe, toggleLights, addSpecies, rehome, setSize, save, load, catchUp, describe, hungerWord, facts, counts, capacity, bioload, litres, lengthOf, matureAge, plural, frighten };
})();
