/* Tank — the aquarium itself: its biotope, sand, stones, wood and plants, the view through the front glass,
   and how light, water and the time of day look. Exposes window.Tank. */
(function () {
  'use strict';
  const C = window.Corner;
  const TAU = Math.PI * 2;

  // ------------------------------------------------------------------ biotopes
  // families: how likely each kind of fish is here. plants: how likely each kind of plant.
  const BIOTOPES = {
    planted: {
      name: 'Planted tank', blurb: 'soft, clear water under bright light, thick with plants',
      water: [38, 92, 84], wall: [[30, 74, 66], [10, 34, 32]], rays: [255, 252, 232],
      sand: { top: [96, 80, 60], front: [58, 46, 34], grain: [[178, 160, 128], [40, 32, 24], [138, 116, 90]] },
      families: { tetra: 3, rasbora: 2.4, livebearer: 2, gourami: 1.4, catfish: 2, angel: 1, hatchet: 0.6, danio: 0.8, barb: 0.6, loach: 0.6, cichlid: 0.6 },
      plants: { grass: 1.4, stem: 3, sword: 2, carpet: 2.4, fern: 0.8, float: 0.6 },
      nPlants: [10, 14], rocks: [2, 4], rock: 'jagged', wood: [0, 1], moss: 0.5,
    },
    blackwater: {
      name: 'Blackwater creek', blurb: 'tea-brown water, stained by roots and fallen leaves',
      water: [92, 62, 28], wall: [[74, 50, 24], [26, 16, 8]], rays: [255, 220, 160],
      sand: { top: [122, 98, 66], front: [80, 60, 40], grain: [[204, 178, 140], [52, 38, 24], [150, 120, 84]] },
      families: { tetra: 3.4, hatchet: 1.6, catfish: 2, angel: 1.6, cichlid: 1.2, gourami: 0.4, rasbora: 0.4 },
      plants: { float: 2.6, fern: 2.2, sword: 0.8, grass: 0.6 },
      nPlants: [5, 8], rocks: [0, 1], rock: 'round', wood: [2, 3], moss: 0.2, litter: 46,
    },
    stream: {
      name: 'Clear stream', blurb: 'cool, clear running water over stones',
      water: [40, 92, 112], wall: [[38, 84, 100], [12, 32, 42]], rays: [240, 250, 255],
      sand: { top: [126, 120, 106], front: [86, 80, 70], grain: [[208, 202, 188], [52, 48, 42], [158, 148, 130]] },
      families: { danio: 3, rasbora: 2.4, barb: 2.6, loach: 2.4, gourami: 0.5, catfish: 0.8, livebearer: 0.5 },
      plants: { grass: 3, fern: 1.4, stem: 0.6, carpet: 0.5 },
      nPlants: [5, 8], rocks: [6, 10], rock: 'round', wood: [0, 1], moss: 0.6, pebbles: 140,
    },
  };
  const BIOTOPE_LIST = Object.keys(BIOTOPES);

  // ------------------------------------------------------------------ layout, in a reference tank of 100 × 42 × 38 cm
  // x and z are kept as fractions of the width and depth (u, v); sizes are in cm.
  function layout(seed, biotope) {
    const B = BIOTOPES[biotope], r = C.rng('tank:' + seed + ':' + biotope);
    const Ly = { s0: r.float(3.2, 4.2), s1: r.float(7.5, 10), mounds: [], rocks: [], wood: [], plants: [], stone: null, seed: r.int(0, 1e9) };
    for (let i = 0, n = r.int(1, 3); i < n; i++) Ly.mounds.push({ u: r.float(0.12, 0.88), v: r.float(0.35, 0.95), r: r.float(14, 26), a: r.float(1.2, 3) });
    const focal = r.pick([0.3, 0.36, 0.64, 0.7]);
    const clear = (u, v, rad) => Ly.rocks.every(o => Math.hypot((o.u - u) * 100, (o.v - v) * 38) > o.w * 0.55 + rad);
    // stones: a main one on a third of the width, the rest grouped around it
    for (let i = 0, n = r.int(B.rocks[0], B.rocks[1]); i < n; i++) {
      const main = i === 0, w = main ? r.float(15, 23) : r.float(4, 13);
      let u = focal, v = r.float(0.5, 0.72);
      for (let t = 0; t < 30 && (!main || t === 0); t++) {
        if (!main) { u = C.clamp(focal + r.normal(0, 0.24), 0.05, 0.95); v = r.float(0.1, 0.9); }
        if (main || clear(u, v, w * 0.5)) break;
      }
      if (!main && !clear(u, v, w * 0.4)) continue;
      Ly.rocks.push({ u, v, w, h: w * r.float(0.42, B.rock === 'jagged' ? 1 : 0.7), d: w * r.float(0.55, 0.85), seed: r.int(0, 1e9), kind: B.rock, moss: r.chance(B.moss) });
    }
    // wood: a few roots leaning up from the sand toward the light
    for (let i = 0, n = r.int(B.wood[0], B.wood[1]); i < n; i++) {
      const dir = i % 2 ? -1 : 1, u = C.clamp((i === 0 ? 1 - focal : r.float(0.15, 0.85)) + r.float(-0.08, 0.08), 0.1, 0.9);
      Ly.wood.push(makeWood(r, u, r.float(0.4, 0.85), dir));
    }
    // plants: tall at the back and sides, middling in the middle, low at the front
    const kinds = Object.keys(B.plants), wts = kinds.map(k => B.plants[k]);
    const n = r.int(B.nPlants[0], B.nPlants[1]);
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const kind = r.weighted(kinds, wts);
      const p = { kind, seed: r.int(0, 1e9), hue: r.float(86, 132), sat: r.float(34, 58), lit: r.float(28, 42) };
      if (kind === 'grass') { p.u = r.chance(0.6) ? (r.chance(0.5) ? r.float(0.03, 0.28) : r.float(0.72, 0.97)) : r.float(0.05, 0.95); p.v = r.float(0.62, 0.96); p.h = r.float(0.65, 1); p.lit += 6; p.sat -= 4; }
      else if (kind === 'stem') { p.u = r.float(0.04, 0.96); p.v = r.float(0.55, 0.95); p.h = r.float(0.45, 0.92); p.red = r.chance(0.4); }
      else if (kind === 'sword') { p.u = r.float(0.1, 0.9); p.v = r.float(0.3, 0.7); p.h = r.float(0.3, 0.55); }
      else if (kind === 'carpet') { p.u = r.float(0.08, 0.92); p.v = r.float(0.05, 0.32); p.h = r.float(0.05, 0.1); p.lit += 8; }
      else if (kind === 'fern') { p.u = r.float(0.08, 0.92); p.v = r.float(0.3, 0.75); p.h = r.float(0.24, 0.42); p.lit -= 8; p.sat -= 10; }
      else if (kind === 'float') { p.u = r.float(0.05, 0.95); p.v = r.float(0.1, 0.9); p.h = 0; p.lit += 4; }
      p.u = C.clamp(p.u, 0.03, 0.97);
      if (kind !== 'float' && kind !== 'fern' && !clear(p.u, p.v, 3)) continue;
      Ly.plants.push(p);
      i++;
    }
    // ferns grow on wood or stone where there is some
    for (const p of Ly.plants) if (p.kind === 'fern') {
      const holds = Ly.wood.length ? Ly.wood : Ly.rocks;
      if (holds.length) { p.on = holds === Ly.wood ? 'wood' : 'rock'; p.host = r.int(0, holds.length - 1); p.at = r.float(0.25, 0.6); }
    }
    Ly.plants.sort((a, b) => b.v - a.v);
    Ly.stone = { u: r.pick([0.06, 0.94]), v: 0.86 };
    Ly.litter = B.litter || 0; Ly.pebbles = B.pebbles || 0;
    return Ly;
  }
  function makeWood(r, u, v, dir) {
    const limbs = [];
    function grow(x, y, ang, len, rad, depth) {
      const pts = [[x, y, rad]], n = 5;
      for (let k = 1; k <= n; k++) {
        ang += r.float(-0.22, 0.22);
        x += Math.cos(ang) * len / n; y += Math.sin(ang) * len / n;
        pts.push([x, y, rad * (1 - 0.7 * k / n)]);
      }
      limbs.push(pts);
      if (depth < 2) for (let b = 0, nb = depth ? r.int(0, 2) : r.int(2, 3); b < nb; b++) {
        const k = r.int(1, 3), p = pts[k], side = r.chance(0.5) ? 1 : -1;
        grow(p[0], p[1], ang + side * r.float(0.4, 0.9) - (side * dir < 0 ? 0 : 0), len * r.float(0.35, 0.55), p[2] * 0.62, depth + 1);
      }
    }
    const a0 = dir > 0 ? r.float(0.45, 1.05) : Math.PI - r.float(0.45, 1.05);
    grow(0, -1.5, a0, r.float(30, 44), r.float(1.8, 2.6), 0);
    return { u, v, limbs, seed: r.int(0, 1e9), hue: r.float(22, 34), lit: r.float(16, 24) };
  }

  // the height of the sand (cm above the tank floor) at x, z
  function floorY(T, x, z) {
    const Ly = T.layout, u = x / T.W, v = C.clamp(z / T.Dz, 0, 1);
    let h = Ly.s0 + (Ly.s1 - Ly.s0) * Math.pow(v, 0.85);
    for (const b of Ly.mounds) {
      const du = (u - b.u) * T.W / b.r, dv = (v - b.v) * T.Dz / b.r, q = du * du + dv * dv;
      if (q < 1) h += b.a * (1 - q) * (1 - q);
    }
    return h;
  }

  // solid things in the water, in tank cm, for fish to swim around (rebuilt when the tank changes size)
  function solids(T) {
    const out = { rocks: [], wood: [] }, Ly = T.layout, sc = sizeScale(T);
    for (const rk of Ly.rocks) {
      const w = rk.w * sc, h = rk.h * sc, d = rk.d * sc, x = rk.u * T.W, z = rk.v * T.Dz;
      out.rocks.push({ x, y: floorY(T, x, z) + h * 0.3, z, rx: w / 2, ry: h * 0.72, rz: d / 2 });
    }
    for (const wd of Ly.wood) {
      const P = woodPlace(T, wd), x0 = P.x, z = P.z, y0 = P.y, k = P.k;
      for (const limb of wd.limbs) for (let i = 1; i < limb.length; i++) {
        const a = limb[i - 1], b = limb[i];
        out.wood.push({ x0: x0 + a[0] * k, y0: y0 + a[1] * k, x1: x0 + b[0] * k, y1: y0 + b[1] * k, z, r: (a[2] + b[2]) / 2 * k });
      }
    }
    return out;
  }
  const sizeScale = T => C.clamp(Math.sqrt(T.W * T.H / (100 * 42)), 0.55, 1.3);
  // where a piece of wood stands and how big it is: small enough to fit under the surface and between the side panes
  function woodPlace(T, wd) {
    let top = 0, x0 = 1e9, x1 = -1e9;
    for (const l of wd.limbs) for (const p of l) { top = Math.max(top, p[1] + p[2]); x0 = Math.min(x0, p[0] - p[2]); x1 = Math.max(x1, p[0] + p[2]); }
    const z = wd.v * T.Dz;
    let x = wd.u * T.W;
    const k = Math.min(sizeScale(T), (T.H - floorY(T, x, z) - 6) / Math.max(1, top), (T.W - 4) / Math.max(1, x1 - x0));
    x = C.clamp(x, 2 - x0 * k, T.W - 2 - x1 * k);
    return { x, y: floorY(T, x, z), z, k, x0, x1, top };
  }
  // where plants stand, how big, and what cover they give
  function plantSpots(T) {
    const Ly = T.layout, S = solids(T), out = [];
    Ly.plants.forEach((p, i) => {
      const x = p.u * T.W, z = p.v * T.Dz;
      let y = floorY(T, x, z), bx = x, bz = z;
      if (p.on === 'wood' && Ly.wood[p.host]) {
        const wd = Ly.wood[p.host], P = woodPlace(T, wd), limb = wd.limbs[0], q = limb[Math.min(limb.length - 1, Math.round(p.at * (limb.length - 1)))];
        bx = P.x + q[0] * P.k; bz = P.z - 1; y = P.y + q[1] * P.k + q[2] * P.k * 0.6;
      } else if (p.on === 'rock' && S.rocks[p.host]) {
        const rk = S.rocks[p.host];
        bx = rk.x + rk.rx * (p.at - 0.45); bz = rk.z - rk.rz * 0.4; y = rk.y + rk.ry * 0.62;
      }
      const avail = T.H - y - 0.8;
      const h = p.kind === 'float' ? 0 : p.kind === 'fern' ? Math.min(avail * 0.8, 9 + p.h * 22) : p.kind === 'carpet' ? 2 + p.h * 30 : avail * p.h;
      const spread = { grass: 4.5, stem: 4.5, sword: 9, carpet: 7, fern: 7, float: 6 }[p.kind];
      out.push({ i, kind: p.kind, x: bx, y, z: bz, h, r: spread * sizeScale(T), top: p.kind === 'float' ? T.H : y + h });
    });
    return out;
  }

  // ------------------------------------------------------------------ the view through the front glass
  const AIR = 3.6, PERSP = 0.32;
  function fit(cw, ch) {
    let H = 42, px = ch / (H + AIR), W = cw / px;
    if (W < 42) { W = 42; px = cw / W; H = C.clamp(ch / px - AIR, 24, 84); }
    else if (W > 190) { W = 190; px = cw / W; H = C.clamp(ch / px - AIR, 24, 84); }
    px = Math.min(cw / W, ch / (H + AIR));
    return { W, H, Dz: C.clamp(W * 0.42, 26, 46), px };
  }
  function makeView(T, cw, ch) {
    const v = { cw, ch, W: T.W, H: T.H, Dz: T.Dz, top: T.H + AIR, k: PERSP, vpX: T.W / 2, vpY: T.H * 0.6 };
    v.px = Math.min(cw / T.W, ch / v.top);
    v.ox = (cw - T.W * v.px) / 2; v.oy = (ch - v.top * v.px) / 2;
    v.f = z => 1 / (1 + v.k * z / v.Dz);
    v.X = (x, z) => v.ox + (v.vpX + (x - v.vpX) * v.f(z)) * v.px;
    v.Y = (y, z) => v.oy + (v.top - (v.vpY + (y - v.vpY) * v.f(z))) * v.px;
    // from the screen back into the tank, at depth z
    v.unX = (sx, z) => v.vpX + ((sx - v.ox) / v.px - v.vpX) / v.f(z);
    v.unY = (sy, z) => v.vpY + ((v.top - (sy - v.oy) / v.px) - v.vpY) / v.f(z);
    // where a screen point falls on the underside of the water surface (null if it doesn't)
    v.onSurface = (sx, sy) => {
      const f = (v.top - (sy - v.oy) / v.px - v.vpY) / (T.H - v.vpY);
      if (!(f <= 1.0001 && f >= v.f(v.Dz) - 0.0001)) return null;
      const z = C.clamp((1 / f - 1) * v.Dz / v.k, 0, v.Dz);
      return { x: v.unX(sx, z), z };
    };
    return v;
  }

  // ------------------------------------------------------------------ light through the day
  // tod 0 is lights-on in the morning. The night is short, so there is more to watch.
  const DUSK = 0.7, NIGHT = 0.755, DAWN = 0.94;
  function lightAt(lt) {
    const t = lt - Math.floor(lt);
    if (t < DUSK) return 1;
    if (t < NIGHT) return 1 - C.smoothstep(DUSK, NIGHT, t);
    if (t < DAWN) return 0;
    return C.smoothstep(DAWN, 1, t);
  }
  function clockAt(lt) {                                               // what the clock on the wall would say
    const t = lt - Math.floor(lt);
    const seg = [[0, 8], [DUSK, 21], [NIGHT, 22], [DAWN, 31], [1, 32]];
    for (let i = 1; i < seg.length; i++) if (t <= seg[i][0]) {
      const h = C.lerp(seg[i - 1][1], seg[i][1], (t - seg[i - 1][0]) / (seg[i][0] - seg[i - 1][0])) % 24;
      return { h: Math.floor(h), m: Math.floor((h % 1) * 60) };
    }
    return { h: 8, m: 0 };
  }
  // the colour the whole scene is multiplied by: white by day, warm at dusk, moonlit blue at night
  function lightTint(l) {
    const night = [52, 70, 118], warm = [255, 196, 150];
    if (l > 0.55) return mix(warm, [255, 255, 255], (l - 0.55) / 0.45);
    return mix(night, warm, l / 0.55);
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = (c, a) => a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const hsl = (h, s, l, a) => a == null ? `hsl(${h.toFixed(1)},${s.toFixed(1)}%,${l.toFixed(1)}%)` : `hsla(${h.toFixed(1)},${s.toFixed(1)}%,${l.toFixed(1)}%,${a})`;

  // ------------------------------------------------------------------ plant shapes, in cm from the base, y up
  function plantGeom(p, spot, sc) {
    const r = C.rng('plant:' + p.seed), g = { kind: p.kind, parts: [] };
    const h = spot.h;
    if (p.kind === 'grass') {
      const n = r.int(7, 13), spread = r.float(2.5, 5) * sc;
      for (let i = 0; i < n; i++) g.parts.push({ dx: r.float(-spread / 2, spread / 2), len: h * r.float(0.55, 1), w: r.float(0.45, 0.85) * sc, lean: r.float(-0.22, 0.22), curl: r.float(-0.25, 0.25), ph: r.float(0, TAU), tw: r.float(1.5, 4), l: r.float(-7, 7) });
      g.parts.sort((a, b) => a.l - b.l);
    } else if (p.kind === 'stem') {
      const n = r.int(4, 8), spread = r.float(2, 5) * sc, inter = r.float(1.1, 2) * sc, leaf = r.float(1.1, 2.2) * sc, lw = r.float(0.2, 0.45), whorl = r.pick([2, 2, 3, 4]);
      g.leaf = leaf; g.lw = lw; g.whorl = whorl; g.red = p.red;
      for (let i = 0; i < n; i++) {
        const len = h * r.float(0.65, 1);
        g.parts.push({ dx: r.float(-spread / 2, spread / 2), len, nodes: Math.max(3, Math.round(len / inter)), lean: r.float(-0.12, 0.12), ph: r.float(0, TAU), rot: r.float(0, TAU) });
      }
    } else if (p.kind === 'sword' || p.kind === 'fern') {
      const fern = p.kind === 'fern', n = fern ? r.int(5, 9) : r.int(8, 14);
      for (let i = 0; i < n; i++) {
        const ang = r.float(-1, 1) * (fern ? 1.05 : 0.9);
        g.parts.push({ ang: ang * (fern ? 1 : 0.6 + 0.4 * Math.abs(ang)), len: h * r.float(0.55, 1) * (1 - 0.25 * Math.abs(ang)), w: (fern ? r.float(1.1, 2) : r.float(1.6, 3)) * sc, pet: fern ? 0.12 : r.float(0.3, 0.42), ph: r.float(0, TAU), l: r.float(-6, 6), droop: fern ? r.float(0.4, 0.9) : r.float(0.1, 0.45) });
      }
      g.parts.sort((a, b) => Math.abs(b.ang) - Math.abs(a.ang));
    } else if (p.kind === 'carpet') {
      const n = r.int(9, 16), spread = r.float(8, 16) * sc;
      for (let i = 0; i < n; i++) {
        const blades = [];
        for (let k = 0, m = r.int(4, 8); k < m; k++) blades.push([r.float(-0.5, 0.5), r.float(-0.35, 0.35), h * r.float(0.5, 1)]);
        g.parts.push({ dx: r.float(-spread / 2, spread / 2), blades, ph: r.float(0, TAU) });
      }
    } else if (p.kind === 'float') {
      const n = r.int(5, 10), spread = r.float(5, 10) * sc;
      for (let i = 0; i < n; i++) g.parts.push({ dx: r.float(-spread / 2, spread / 2), dz: r.float(-spread / 3, spread / 3), r: r.float(0.7, 1.5) * sc, root: r.float(3, 10) * sc, ph: r.float(0, TAU) });
    }
    return g;
  }

  // ------------------------------------------------------------------ caustics: a tiling network of bright lines
  function causticTile(n, seed) {
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d'), img = g.createImageData(n, n), r = C.rng('caustics:' + seed), cells = 7, pts = [];
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + r.float(0.08, 0.92)) / cells, (j + r.float(0.08, 0.92)) / cells]);
    const p1 = r.float(0, TAU), p2 = r.float(0, TAU), p3 = r.float(0, TAU), p4 = r.float(0, TAU);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      // bend the cells' straight edges into the curves real caustics have (whole periods, so it still tiles)
      const u0 = x / n, v0 = y / n;
      const u = ((u0 + 0.03 * Math.sin(TAU * 2 * v0 + p1) + 0.018 * Math.sin(TAU * (3 * v0 + u0) + p2)) % 1 + 1) % 1;
      const v = ((v0 + 0.03 * Math.sin(TAU * 2 * u0 + p3) + 0.018 * Math.sin(TAU * (3 * u0 - v0) + p4)) % 1 + 1) % 1;
      const ci = Math.floor(u * cells), cj = Math.floor(v * cells);
      let d1 = 9, d2 = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = ((ci + di) % cells + cells) % cells, jj = ((cj + dj) % cells + cells) % cells, p = pts[jj * cells + ii];
        const qx = (ci + di) / cells + (p[0] - ii / cells), qy = (cj + dj) / cells + (p[1] - jj / cells);
        const d = (u - qx) * (u - qx) + (v - qy) * (v - qy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const e = (Math.sqrt(d2) - Math.sqrt(d1)) * cells;
      const a = Math.pow(Math.max(0, 1 - e * 3), 2.6);
      const o = (y * n + x) * 4;
      img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 240; img.data[o + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  // ------------------------------------------------------------------ the scene
  function Scene() {
    this.bg = document.createElement('canvas');
    this.sprites = [];
    this.geom = new Map();
    this.bubbles = [];
    this.motes = [];
    this.pops = [];
    this.ripples = [];
    this.caustic = null;
  }
  Scene.prototype.resize = function (T, cw, ch, dpr) {
    this.T = T; this.dpr = dpr;
    const v = this.v = makeView(T, cw, ch), B = BIOTOPES[T.biotope];
    this.B = B;
    this.spots = plantSpots(T);
    this.geom.clear();
    const sc = sizeScale(T);
    T.layout.plants.forEach((p, i) => this.geom.set(i, plantGeom(p, this.spots[i], sc)));
    this.plantCols = T.layout.plants.map((p, i) => plantColours(p, this.spots[i], T, B));
    this.bg.width = Math.max(1, Math.round(cw * dpr)); this.bg.height = Math.max(1, Math.round(ch * dpr));
    const g = this.bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackground(g, T, v, B);
    this.sprites = makeSprites(T, v, B, dpr);
    if (!this.caustic) this.caustic = causticTile(160, T.layout.seed);
    this.cpat = null;
    // the bubbler's stream, and specks drifting in the water
    if (this.motes.length === 0) {
      const r = C.rng('motes');
      for (let i = 0; i < 70; i++) this.motes.push({ x: r(), y: r(), z: r(), s: r.float(0.5, 1.6), ph: r.float(0, TAU) });
    }
    this.floorPath = new Path2D();
    for (let i = 0; i <= 24; i++) { const x = T.W * i / 24; this.floorPath[i ? 'lineTo' : 'moveTo'](v.X(x, T.Dz), v.Y(floorY(T, x, T.Dz), T.Dz)); }
    for (let i = 24; i >= 0; i--) { const x = T.W * i / 24; this.floorPath.lineTo(v.X(x, 0), v.Y(floorY(T, x, 0), 0)); }
    this.floorPath.closePath();
    this.wallPath = new Path2D();
    this.wallPath.rect(v.X(0, T.Dz), v.Y(T.H, T.Dz), v.X(T.W, T.Dz) - v.X(0, T.Dz), v.Y(T.layout.s1 + 3, T.Dz) - v.Y(T.H, T.Dz));
    const s = this.shine = this.shine || { cv: document.createElement('canvas') };
    s.bottom = v.ch; for (let i = 0; i <= 24; i++) s.bottom = Math.max(i ? s.bottom : 0, v.Y(floorY(T, T.W * i / 24, 0), 0));
    s.cv.width = Math.max(1, Math.round(T.W * v.px * dpr / 2)); s.cv.height = Math.max(1, Math.round((s.bottom - v.Y(T.H, T.Dz)) * dpr / 2)); s.g = s.cv.getContext('2d'); s.t = -9; s.light = -1;
    // a faint reflection of the room on the glass
    this.glass = this.glass || document.createElement('canvas'); this.glass.width = this.bg.width; this.glass.height = this.bg.height;
    const gg = this.glass.getContext('2d'), gr = gg.createLinearGradient(v.ox, 0, v.ox + T.W * v.px, v.ch); gg.setTransform(dpr, 0, 0, dpr, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.035)'); gr.addColorStop(0.35, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.03)'); gr.addColorStop(0.78, 'rgba(255,255,255,0)');
    gg.fillStyle = gr; gg.fillRect(v.ox, v.Y(v.top, 0), T.W * v.px, v.Y(0, 0) - v.Y(v.top, 0));
  };

  function plantColours(p, spot, T, B) {
    const fog = 0.12 + 0.42 * spot.z / T.Dz, w = B.water;
    const c = (h, s, l, a) => {
      const q = Fishless.hslRgb(h, s, l);
      return rgb([q[0] + (w[0] - q[0]) * fog, q[1] + (w[1] - q[1]) * fog, q[2] + (w[2] - q[2]) * fog], a);
    };
    const out = { body: [], rib: c(p.hue - 6, p.sat * 0.8, p.lit + 14, 0.55), stem: c(p.hue - 10, p.sat * 0.7, p.lit - 4), red: c(8 + (p.seed % 14), 58, 42), redDark: c(4, 52, 32) };
    for (let k = -8; k <= 8; k++) out.body.push(c(p.hue + k * 0.6, p.sat, p.lit + k));
    out.at = l => out.body[C.clamp(Math.round(l) + 8, 0, 16)];
    if (p.kind === 'float') { out.pad = c(p.hue, p.sat * 0.8, p.lit - 14); out.root = c(30, 20, 40, 0.75); }
    return out;
  }
  // a tiny colour helper that doesn't need fish.js
  const Fishless = {
    hslRgb(h, s, l) {
      s /= 100; l /= 100;
      const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
      const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
      return [f(0) * 255, f(8) * 255, f(4) * 255];
    },
  };

  function drawBackground(g, T, v, B) {
    const { W, H, Dz } = T, w = B.water;
    g.fillStyle = '#05080a';
    g.fillRect(0, 0, v.cw, v.ch);
    // the lid, seen from below, with the lamp along its front edge
    const ySurf = v.Y(H, 0), yTop = v.Y(v.top, 0);
    let gr = g.createLinearGradient(0, yTop, 0, ySurf);
    gr.addColorStop(0, '#2b2f33'); gr.addColorStop(0.25, '#15181b'); gr.addColorStop(1, '#0b0d0f');
    g.fillStyle = gr; g.fillRect(v.ox, yTop, W * v.px, ySurf - yTop);
    gr = g.createLinearGradient(0, yTop, 0, yTop + AIR * v.px * 0.45);
    gr.addColorStop(0, 'rgba(255,250,236,0.95)'); gr.addColorStop(0.3, 'rgba(255,248,230,0.45)'); gr.addColorStop(1, 'rgba(255,248,230,0)');
    g.fillStyle = gr; g.fillRect(v.ox + W * v.px * 0.04, yTop, W * v.px * 0.92, AIR * v.px * 0.45);
    // the back wall, through the whole depth of water
    const xb0 = v.X(0, Dz), xb1 = v.X(W, Dz), yb0 = v.Y(H, Dz), yb1 = v.Y(0, Dz);
    gr = g.createLinearGradient(0, yb0, 0, yb1);
    gr.addColorStop(0, rgb(mix(B.wall[0], w, 0.35))); gr.addColorStop(1, rgb(mix(B.wall[1], w, 0.2)));
    g.fillStyle = gr; g.fillRect(xb0, yb0, xb1 - xb0, yb1 - yb0);
    // far plants, soft and lost in the water
    const r = C.rng('far:' + T.layout.seed);
    g.save();
    g.beginPath(); g.rect(xb0, yb0, xb1 - xb0, yb1 - yb0); g.clip();
    for (let layer = 0; layer < 2; layer++) {
      g.fillStyle = rgb(mix(B.wall[1], w, 0.45 + layer * 0.15), 0.5 + layer * 0.2);
      for (let i = 0; i < 26; i++) {
        const x = xb0 + r() * (xb1 - xb0), hh = (yb1 - yb0) * r.float(0.25, 0.8), ww = r.float(3, 9) * v.px * 0.7;
        g.beginPath(); g.moveTo(x - ww, yb1);
        g.quadraticCurveTo(x - ww * 0.6 + r.float(-1, 1) * ww, yb1 - hh * 0.6, x + r.float(-0.5, 0.5) * ww, yb1 - hh);
        g.quadraticCurveTo(x + ww * 0.6 + r.float(-1, 1) * ww, yb1 - hh * 0.6, x + ww, yb1);
        g.fill();
      }
    }
    // a glow under the lamp
    gr = g.createRadialGradient(v.cw / 2, yb0, 0, v.cw / 2, yb0, (xb1 - xb0) * 0.7);
    gr.addColorStop(0, 'rgba(255,255,240,0.16)'); gr.addColorStop(1, 'rgba(255,255,240,0)');
    g.fillStyle = gr; g.fillRect(xb0, yb0, xb1 - xb0, yb1 - yb0);
    g.restore();
    // the side panes
    for (const side of [0, 1]) {
      const x = side ? W : 0;
      g.beginPath();
      g.moveTo(v.X(x, 0), v.Y(H, 0)); g.lineTo(v.X(x, Dz), v.Y(H, Dz)); g.lineTo(v.X(x, Dz), v.Y(0, Dz)); g.lineTo(v.X(x, 0), v.Y(0, 0)); g.closePath();
      gr = g.createLinearGradient(v.X(x, 0), 0, v.X(x, Dz), 0);
      gr.addColorStop(0, rgb(mix(w, [0, 0, 0], 0.45))); gr.addColorStop(1, rgb(mix(B.wall[0], w, 0.5)));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(v.X(x, Dz), v.Y(H, Dz)); g.lineTo(v.X(x, Dz), v.Y(0, Dz)); g.stroke();
    }
    // light falls off with depth
    gr = g.createLinearGradient(0, ySurf, 0, v.Y(0, 0));
    gr.addColorStop(0, 'rgba(255,255,240,0.08)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(v.ox, ySurf, W * v.px, v.Y(0, 0) - ySurf);
    // the sand, as a lit mesh receding from the glass
    const NX = 28, NZ = 12, S = B.sand;
    for (let j = NZ - 1; j >= 0; j--) {
      const z0 = Dz * j / NZ, z1 = Dz * (j + 1) / NZ;
      for (let i = 0; i < NX; i++) {
        const x0 = W * i / NX, x1 = W * (i + 1) / NX;
        const h00 = floorY(T, x0, z0), h10 = floorY(T, x1, z0), h01 = floorY(T, x0, z1), h11 = floorY(T, x1, z1);
        const slope = ((h11 + h10) - (h01 + h00)) / 2 / (z1 - z0) * -0.6 + ((h10 + h11) - (h00 + h01)) / 2 / (x1 - x0) * -0.4;
        const lit = C.clamp(0.82 + slope * 0.9 - 0.3 * (j / NZ), 0.4, 1.2);
        const c = mix(S.top.map(q => q * lit), w, 0.12 + 0.4 * j / NZ);
        g.fillStyle = rgb(c);
        g.beginPath();
        g.moveTo(v.X(x0, z0), v.Y(h00, z0)); g.lineTo(v.X(x1, z0), v.Y(h10, z0)); g.lineTo(v.X(x1, z1), v.Y(h11, z1)); g.lineTo(v.X(x0, z1), v.Y(h01, z1)); g.closePath();
        g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.8; g.stroke();
      }
    }
    // grains, pebbles and fallen leaves on the sand
    const rg = C.rng('grains:' + T.layout.seed);
    for (let i = 0; i < 2600; i++) {
      const x = rg() * W, z = Math.pow(rg(), 0.8) * Dz, y = floorY(T, x, z), s = v.f(z) * v.px * rg.float(0.05, 0.14);
      const gc = rg.pick(S.grain);
      g.fillStyle = rgb(mix(gc, w, 0.1 + 0.4 * z / Dz), rg.float(0.35, 0.8));
      g.fillRect(v.X(x, z) - s / 2, v.Y(y, z) - s / 4, s, s * 0.5);
    }
    for (let i = 0; i < (T.layout.pebbles || 0); i++) {
      const x = rg() * W, z = Math.pow(rg(), 0.7) * Dz, y = floorY(T, x, z), s = v.f(z) * v.px * rg.float(0.4, 1.4);
      const c = mix(rg.pick(S.grain), w, 0.12 + 0.38 * z / Dz);
      const sx = v.X(x, z), sy = v.Y(y, z);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(sx + s * 0.1, sy + s * 0.12, s * 0.7, s * 0.28, 0, 0, TAU); g.fill();
      const pg = g.createLinearGradient(0, sy - s * 0.4, 0, sy + s * 0.2);
      pg.addColorStop(0, rgb(c.map(q => Math.min(255, q * 1.25)))); pg.addColorStop(1, rgb(c.map(q => q * 0.7)));
      g.fillStyle = pg; g.beginPath(); g.ellipse(sx, sy - s * 0.1, s * 0.62, s * 0.36, rg.float(-0.3, 0.3), 0, TAU); g.fill();
    }
    for (let i = 0; i < (T.layout.litter || 0); i++) {
      const x = rg() * W, z = rg.float(0.05, 1) * Dz, y = floorY(T, x, z), s = v.f(z) * v.px * rg.float(1.2, 3.2);
      const sx = v.X(x, z), sy = v.Y(y, z), a = rg.float(0, TAU);
      const br = rg.float(0.6, 1.15), lc = mix([118 * br, 78 * br, 40 * br], w, 0.12 + 0.4 * z / Dz);
      g.save(); g.translate(sx, sy); g.scale(1, rg.float(0.38, 0.6)); g.rotate(a);
      g.fillStyle = rgb(lc, 0.95);
      g.beginPath(); g.moveTo(-s, 0); g.bezierCurveTo(-s * 0.5, -s * 0.62, s * 0.5, -s * 0.5, s, 0); g.bezierCurveTo(s * 0.5, s * 0.5, -s * 0.5, s * 0.62, -s, 0); g.fill();
      g.strokeStyle = rgb(lc.map(q => q * 0.6), 0.8); g.lineWidth = Math.max(0.6, s * 0.06);
      g.beginPath(); g.moveTo(-s, 0); g.lineTo(s * 0.9, 0); g.stroke();
      g.restore();
    }
    // the sand against the front glass, in section
    const yS0 = v.Y(0, 0);
    g.beginPath(); g.moveTo(v.X(0, 0), yS0);
    for (let i = 0; i <= 40; i++) { const x = W * i / 40; g.lineTo(v.X(x, 0), v.Y(floorY(T, x, 0), 0)); }
    g.lineTo(v.X(W, 0), yS0); g.closePath();
    gr = g.createLinearGradient(0, v.Y(T.layout.s0 + 2, 0), 0, yS0);
    gr.addColorStop(0, rgb(S.front.map(q => q * 1.1))); gr.addColorStop(1, rgb(S.front.map(q => q * 0.55)));
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 900; i++) {
      const x = rg() * W, y = rg() * (T.layout.s0 + 3), s = v.px * rg.float(0.08, 0.32);
      g.fillStyle = rgb(rg.pick(S.grain), rg.float(0.3, 0.75));
      g.beginPath(); g.ellipse(v.X(x, 0), v.Y(y, 0), s, s * rg.float(0.6, 1), rg() * 3, 0, TAU); g.fill();
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 40; i++) { const x = W * i / 40; g[i ? 'lineTo' : 'moveTo'](v.X(x, 0), v.Y(floorY(T, x, 0), 0) + 0.5); }
    g.stroke();
    // the underside of the surface: a moving mirror
    g.beginPath();
    g.moveTo(v.X(0, 0), v.Y(H, 0)); g.lineTo(v.X(W, 0), v.Y(H, 0)); g.lineTo(v.X(W, Dz), v.Y(H, Dz)); g.lineTo(v.X(0, Dz), v.Y(H, Dz)); g.closePath();
    gr = g.createLinearGradient(0, v.Y(H, 0), 0, v.Y(H, Dz));
    gr.addColorStop(0, rgb(mix(w, [235, 245, 245], 0.55))); gr.addColorStop(1, rgb(mix(w, [200, 225, 225], 0.25)));
    g.fillStyle = gr; g.fill();
    // the frame: a black rim above and below, and the seams where the panes meet
    g.fillStyle = '#0a0c0d';
    g.fillRect(v.ox, v.Y(0, 0) - 0.9 * v.px, W * v.px, 0.9 * v.px + 1);
    g.fillRect(v.ox, yTop, W * v.px, 0.5 * v.px);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(v.ox, yTop, 2, v.Y(0, 0) - yTop); g.fillRect(v.ox + W * v.px - 2, yTop, 2, v.Y(0, 0) - yTop);
  }

  // stones and wood, drawn once into their own canvases
  function makeSprites(T, v, B, dpr) {
    const out = [], S = solids(T), w = B.water;
    T.layout.rocks.forEach((rk, i) => {
      const s = S.rocks[i], k = v.f(s.z - s.rz * 0.5) * v.px;
      const pw = s.rx * 2.4 * k, ph = s.ry * 2.2 * k;
      const cv = document.createElement('canvas'); cv.width = Math.ceil(pw * dpr) + 2; cv.height = Math.ceil(ph * dpr) + 2;
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.translate(pw / 2, ph * 0.78); g.scale(k, -k);
      drawRock(g, rk, s, mix(B.sand.grain[2], w, 0.1 + 0.35 * s.z / T.Dz), w, s.z / T.Dz);
      const baseY = floorY(T, s.x, s.z - s.rz * 0.5);
      out.push({ kind: 'rock', z: s.z - s.rz * 0.6, cv, x: v.X(s.x, s.z - s.rz * 0.5) - pw / 2, y: v.Y(baseY, s.z - s.rz * 0.5) - ph * 0.78, w: pw, h: ph });
    });
    T.layout.wood.forEach(wd => {
      const P = woodPlace(T, wd), kz = P.z, k = v.f(kz) * v.px, ks = P.k, x0 = P.x0, x1 = P.x1, y1 = P.top;
      const pw = (x1 - x0) * ks * k + 8, ph = (y1 + 3) * ks * k + 8;
      const cv = document.createElement('canvas'); cv.width = Math.ceil(pw * dpr); cv.height = Math.ceil(ph * dpr);
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.translate(4 - x0 * ks * k, ph - 4 - 2 * ks * k); g.scale(k * ks, -k * ks);
      drawWood(g, wd, mix([60, 40, 24], w, 0.1 + 0.35 * wd.v), B);
      const bx = P.x, by = P.y;
      out.push({ kind: 'wood', z: kz - 2, cv, x: v.X(bx, kz) - (4 - x0 * ks * k), y: v.Y(by, kz) - (ph - 4 - 2 * ks * k), w: pw, h: ph });
    });
    return out;
  }
  // the corners of a stone, anticlockwise from its right side, around the middle of its foot
  function rockPoints(rk, s, r) {
    const n = rk.kind === 'jagged' ? r.int(9, 13) : r.int(12, 16), pts = [], rx = s.rx, ry = s.ry, cy = s.ry * 0.38;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + r.float(-0.12, 0.12), q = rk.kind === 'jagged' ? r.float(0.72, 1.1) : r.float(0.9, 1.05);
      let y = Math.sin(a) * ry * q + cy;
      if (rk.kind === 'jagged' && Math.sin(a) > 0.3) y += r.float(0, ry * 0.25);
      pts.push([Math.cos(a) * rx * q, Math.max(-ry * 0.2, y)]);
    }
    return pts;
  }
  function drawRock(g, rk, s, base, w, depth) {
    const r = C.rng('rock:' + rk.seed), pts = rockPoints(rk, s, r), n = pts.length;
    const rx = s.rx, ry = s.ry, cy = s.ry * 0.38;
    const path = new Path2D();
    if (rk.kind === 'jagged') { pts.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](p[0], p[1])); }
    else {
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (i === 0) path.moveTo(m[0], m[1]); else path.quadraticCurveTo(a[0], a[1], m[0], m[1]);
      }
      const a = pts[0], b = pts[1];
      path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    path.closePath();
    // contact shadow on the sand
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath(); g.ellipse(rx * 0.15, -ry * 0.12, rx * 1.08, ry * 0.2, 0, 0, TAU); g.fill();
    g.save();
    g.beginPath(); g.rect(-rx * 1.3, -ry * 0.05, rx * 2.6, ry * 3); g.clip();
    const gr = g.createLinearGradient(-rx * 0.4, ry * 1.2, rx * 0.5, -ry * 0.1);
    const lite = base.map(q => Math.min(255, q * 1.35)), dark = base.map(q => q * 0.45);
    gr.addColorStop(0, rgb(lite)); gr.addColorStop(0.5, rgb(base)); gr.addColorStop(1, rgb(dark));
    g.fillStyle = gr; g.fill(path);
    g.clip(path);
    // veins and speckles
    g.strokeStyle = rk.kind === 'jagged' ? 'rgba(235,235,225,0.22)' : 'rgba(0,0,0,0.12)'; g.lineWidth = rk.kind === 'jagged' ? 0.25 : 0.15;
    for (let i = 0; i < (rk.kind === 'jagged' ? 5 : 3); i++) {
      g.beginPath(); let x = r.float(-rx, rx), y = r.float(0, ry * 1.2); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += r.float(1, 3); y += r.float(-1.2, 0.8); g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 160; i++) { g.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.14)'; g.fillRect(r.float(-rx, rx), r.float(-ry * 0.2, ry * 1.4), 0.25, 0.25); }
    // moss along the top
    if (rk.moss) {
      // moss in a few cushions on the upper face: many tiny tufts, dark beneath and bright on top
      const top = pts.filter(p => p[1] > cy + ry * 0.25);
      const clumps = [];
      for (let i = 0, n = r.int(2, 4); i < n && top.length; i++) clumps.push(r.pick(top));
      for (const [cx0, cy0] of clumps) {
        const rad = r.float(0.18, 0.34) * rx;
        for (let i = 0; i < 160; i++) {
          const a = r.float(0, TAU), q = Math.sqrt(r()) * rad;
          const x = cx0 * 0.92 + Math.cos(a) * q, y = cy0 * 0.94 + Math.sin(a) * q * 0.55 - rad * 0.1;
          const lit = (y - cy0 + rad) / (rad * 2);
          g.fillStyle = hsl(r.float(78, 104), r.float(38, 58), 12 + 22 * C.clamp(lit, 0, 1) + 8 * (1 - depth) + r.float(-3, 3));
          g.beginPath(); g.arc(x, y, r.float(0.12, 0.3), 0, TAU); g.fill();
        }
      }
    }
    // soft shade where it meets the sand
    const sh = g.createLinearGradient(0, -ry * 0.05, 0, ry * 0.35);
    sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.fillRect(-rx * 1.3, -ry * 0.05, rx * 2.6, ry * 0.4);
    g.restore();
  }
  function drawWood(g, wd, base, B) {
    const r = C.rng('wood:' + wd.seed);
    const lite = base.map(q => Math.min(255, q * 1.7)), dark = base.map(q => q * 0.5);
    for (const limb of wd.limbs) {
      const L = [], R = [];
      for (let i = 0; i < limb.length; i++) {
        const p = limb[i], q = limb[Math.min(limb.length - 1, i + 1)], o = limb[Math.max(0, i - 1)];
        let dx = q[0] - o[0], dy = q[1] - o[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        L.push([p[0] - dy * p[2], p[1] + dx * p[2]]); R.push([p[0] + dy * p[2], p[1] - dx * p[2]]);
      }
      const path = new Path2D();
      L.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
      const tip = limb[limb.length - 1];
      path.lineTo(tip[0], tip[1]);
      for (let i = R.length - 1; i >= 0; i--) path.lineTo(R[i][0], R[i][1]);
      path.closePath();
      g.fillStyle = rgb(base); g.fill(path);
      g.save(); g.clip(path);
      // lit from above: a lighter upper edge, grain along the limb
      g.strokeStyle = rgb(lite, 0.5); g.lineWidth = 0.5;
      g.beginPath(); L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1] - 0.25)); g.stroke();
      g.strokeStyle = rgb(dark, 0.6); g.lineWidth = 0.18;
      for (let k = 0; k < 4; k++) {
        const off = r.float(-0.7, 0.7);
        g.beginPath();
        limb.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + off * p[2] * 0.3, p[1] - off * p[2]));
        g.stroke();
      }
      g.restore();
    }
  }

  // ------------------------------------------------------------------ drawing a frame
  // items: anything else to draw in depth order, as { z, draw(ctx) }.
  Scene.prototype.draw = function (ctx, T, t, light, items) {
    const v = this.v, B = this.B, w = B.water;
    ctx.drawImage(this.bg, 0, 0, v.cw, v.ch);
    if (light > 0.02) this.drawCaustics(ctx, T, t, light);
    this.drawSurface(ctx, T, t, light);
    // far specks, then everything with a depth, back to front, then near specks
    this.drawMotes(ctx, T, t, true);
    const all = items.slice();
    T.layout.plants.forEach((p, i) => { const sp = this.spots[i]; if (p.kind !== 'float') all.push({ z: sp.z, draw: c => this.drawPlant(c, T, i, t) }); });
    for (const s of this.sprites) all.push({ z: s.z, draw: c => c.drawImage(s.cv, s.x, s.y, s.w, s.h) });
    all.push({ z: T.layout.stone.v * T.Dz, draw: c => this.drawBubbles(c, T) });
    all.sort((a, b) => b.z - a.z);
    for (const it of all) it.draw(ctx);
    this.drawMotes(ctx, T, t, false);
    // light from above
    if (light > 0.02) this.drawRays(ctx, T, t, light);
  };
  // Light dancing on the sand and the back wall: three big see-through layers, the slowest thing in the tank for a computer without a graphics
  // card. They are soft and slow, so they are made at half the size, some fifteen times a second, and laid over the picture in one go.
  Scene.prototype.drawCaustics = function (ctx, T, t, light) {
    const v = this.v, s = this.shine, g = s.g, x0 = v.X(0, 0), y0 = v.Y(T.H, T.Dz), w = v.X(T.W, 0) - x0, h = s.bottom - y0;
    if (Math.abs(t - s.t) > 0.06 || Math.abs(light - s.light) > 0.02) {
      s.t = t; s.light = light;
      const kx = s.cv.width / w, ky = s.cv.height / h, scale = v.px * 0.16, pat = this.cpat = this.cpat || g.createPattern(this.caustic, 'repeat');
      const lay = (path, alpha, m) => { g.save(); g.clip(path); pat.setTransform(m); g.globalAlpha = alpha; g.fillStyle = pat; g.fillRect(x0, y0, w, h); g.restore(); };
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, s.cv.width, s.cv.height);
      g.setTransform(kx, 0, 0, ky, -x0 * kx, -y0 * ky); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 2; k++) lay(this.floorPath, 0.11 * light, new DOMMatrix().translateSelf(v.cw * 0.5, v.Y(T.layout.s1, T.Dz)).scaleSelf(scale * (k ? 1.3 : 1), scale * 0.36 * (k ? 1.3 : 1)).translateSelf(t * (k ? -2.1 : 2.6), t * (k ? 1.4 : -0.9)));
      lay(this.wallPath, 0.035 * light, new DOMMatrix().translateSelf(0, y0).scaleSelf(scale * 1.6, scale * 1.6).translateSelf(t * 1.6, t * 0.5));
    }
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(s.cv, x0, y0, w, h); ctx.globalCompositeOperation = 'source-over';
  };
  // after the fish: night, and things on the glass
  Scene.prototype.drawOver = function (ctx, T, t, light) {
    const v = this.v;
    if (light < 0.999) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = rgb(lightTint(light));
      ctx.fillRect(0, 0, v.cw, v.ch);
      ctx.restore();
      if (light < 0.5) {                                                 // the little blue night light in the lid
        const a = (1 - light / 0.5) * 0.5, yTop = v.Y(v.top, 0);
        const gr = ctx.createLinearGradient(0, yTop, 0, yTop + AIR * v.px * 0.6);
        gr.addColorStop(0, `rgba(120,160,255,${a})`); gr.addColorStop(1, 'rgba(120,160,255,0)');
        ctx.fillStyle = gr; ctx.fillRect(v.ox + T.W * v.px * 0.3, yTop, T.W * v.px * 0.4, AIR * v.px * 0.6);
      }
    }
    // the waterline on the front glass
    const ys = v.Y(T.H, 0);
    ctx.fillStyle = `rgba(255,255,255,${0.1 + 0.25 * light})`;
    ctx.fillRect(v.ox, ys - 1, T.W * v.px, 1.5);
    // ripples on the glass where it was tapped
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i], age = t - rp.t;
      if (age > 1.2 || age < 0) { this.ripples.splice(i, 1); continue; }
      for (let k = 0; k < 3; k++) {
        const a = age - k * 0.12; if (a < 0) continue;
        ctx.strokeStyle = `rgba(230,245,255,${(0.35 * (1 - a / 1.1)).toFixed(3)})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(rp.x, rp.y, 6 + a * 120, 0, TAU); ctx.stroke();
      }
    }
    ctx.drawImage(this.glass, 0, 0, v.cw, v.ch);
  };

  Scene.prototype.drawSurface = function (ctx, T, t, light) {
    const v = this.v, { W, H, Dz } = T;
    const yF = v.Y(H, 0), yB = v.Y(H, Dz);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(v.X(0, 0), yF); ctx.lineTo(v.X(W, 0), yF); ctx.lineTo(v.X(W, Dz), yB); ctx.lineTo(v.X(0, Dz), yB); ctx.closePath();
    ctx.clip();
    // ripples: bright, slowly moving bands
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 9; k++) {
      const z = Dz * (k + 0.5) / 9, y = v.Y(H, z), a = (0.05 + 0.08 * (1 - k / 9)) * (0.3 + 0.7 * light);
      ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const x = W * i / 48, dy = Math.sin(x * 0.25 + t * 1.3 + k * 1.7) * 0.6 + Math.sin(x * 0.11 - t * 0.8 + k) * 0.8;
        ctx[i ? 'lineTo' : 'moveTo'](v.X(x, z), y + dy * v.f(z) * (yB - yF) / 30);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // bubbles bursting at the top
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i], age = t - p.t;
      if (age > 0.6 || age < 0) { this.pops.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,255,255,${(0.5 * (1 - age / 0.6)).toFixed(3)})`; ctx.lineWidth = 1;
      const s = v.f(p.z) * v.px;
      ctx.beginPath(); ctx.ellipse(v.X(p.x, p.z), v.Y(H, p.z), (0.3 + age * 3) * s, (0.08 + age * 0.6) * s, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    // floating plants, seen from below: leaves on the surface, roots trailing
    T.layout.plants.forEach((p, i) => { if (p.kind === 'float') this.drawFloat(ctx, T, i, t); });
  };

  Scene.prototype.drawFloat = function (ctx, T, i, t) {
    const v = this.v, g = this.geom.get(i), sp = this.spots[i], col = this.plantCols[i];
    const drift = Math.sin(t * 0.021 + i * 1.7) * 6 + Math.sin(t * 0.007 + i) * 10;
    const cx = C.clamp(sp.x + drift, 6, T.W - 6);
    // roots first, then pads
    ctx.strokeStyle = col.root; ctx.lineWidth = Math.max(0.6, v.f(sp.z) * v.px * 0.06);
    ctx.beginPath();
    for (const q of g.parts) {
      const z = C.clamp(sp.z + q.dz, 1, T.Dz - 1), x = cx + q.dx, s = v.f(z) * v.px;
      const x0 = v.X(x, z), y0 = v.Y(T.H, z);
      for (let k = -1; k <= 1; k++) {
        const sw = Math.sin(t * 0.9 + q.ph + k) * 0.8;
        ctx.moveTo(x0 + k * 0.3 * s, y0);
        ctx.quadraticCurveTo(x0 + (k * 0.5 + sw * 0.5) * s, y0 + q.root * 0.5 * s, x0 + (k * 0.8 + sw) * s, y0 + q.root * (0.8 + 0.1 * k) * s);
      }
    }
    ctx.stroke();
    ctx.fillStyle = col.pad;
    ctx.beginPath();
    for (const q of g.parts) {
      const z = C.clamp(sp.z + q.dz, 1, T.Dz - 1), x = cx + q.dx, s = v.f(z) * v.px;
      ctx.moveTo(v.X(x, z) + q.r * s, v.Y(T.H, z));
      ctx.ellipse(v.X(x, z), v.Y(T.H, z), q.r * s, q.r * s * 0.22, 0, 0, TAU);
    }
    ctx.fill();
  };

  // sway: the current, stronger near the top of the water and over the bubbler
  function sway(t, x, ph, T) {
    const near = Math.exp(-Math.abs(x - T.layout.stone.u * T.W) / 12);
    return (Math.sin(t * 0.8 + x * 0.07 + ph) * 0.6 + Math.sin(t * 1.9 + x * 0.13 + ph * 1.3) * 0.22) * (1 + 1.4 * near);
  }
  const ceiling = (T, spot) => T.H - spot.y - 0.6;                       // how far a plant can grow before it meets the surface
  // the middle line of a sword's or a fern's leaf just now, from the plant's foot: a stalk, then a blade that curves out and droops at the tip
  function leafLine(T, spot, lf, t) {
    const sw = sway(t, spot.x, lf.ph, T) * 0.12;
    const a0 = lf.ang + sw, pet = lf.len * lf.pet, bl = lf.len - pet;
    const px = Math.sin(a0) * pet, py = Math.cos(a0) * pet;
    const a1 = a0 + (lf.ang < 0 ? -1 : 1) * lf.droop * 0.6, tipx = px + Math.sin(a1) * bl, tipy = Math.min(ceiling(T, spot), py + Math.cos(a1) * bl);
    return { px, py, mx: (px + tipx) / 2 + Math.sin(a0) * bl * 0.08, my: (py + tipy) / 2 + Math.cos(a0) * bl * 0.12, tipx, tipy, a1, pet, bl };
  }
  // the nodes of a stem just now, each with the way it leans
  function stemLine(T, spot, st, t) {
    const sw = sway(t, spot.x + st.dx, st.ph, T) * 0.22, ceil = ceiling(T, spot), pts = [];
    let x = st.dx, y = 0;
    for (let k = 0; k <= st.nodes; k++) {
      const u = k / st.nodes, ang = st.lean + sw * u * u;
      pts.push([x, y, ang]);
      x += Math.sin(ang) * st.len / st.nodes; y = Math.min(ceil, y + Math.cos(ang) * st.len / st.nodes);
    }
    return pts;
  }

  // ------------------------------------------------------------------ places to walk, besides the sand
  // Lines in tank cm that something small can walk along: over a stone, up a limb of the wood, along a leaf or a stem.
  // z is how deep the thing stands, front the depth to draw at so that a walker shows in front of it.
  function paths(T) {
    const out = [], Ly = T.layout, S = solids(T), spots = plantSpots(T), sc = sizeScale(T);
    const inTank = x => x > 0.6 && x < T.W - 0.6, far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), q = {};
    // Which part of a line can be walked on, on each side of it (1 and −1): the longest that shows above the sand and between the side walls,
    // from a to b. sa and sb say whether it is the sand that ends it there, so that one can step on and off.
    const line = (o, pts) => {
      o.pts = pts; o.cum = [0];
      for (let i = 1; i < pts.length; i++) o.cum.push(o.cum[i - 1] + far(pts[i - 1], pts[i]));
      o.len = o.cum[pts.length - 1]; o.a = {}; o.b = {}; o.sa = {}; o.sb = {};
      for (const side of [1, -1]) {
        if (o.kind === 'rock' && side < 0) { for (const k of ['a', 'b', 'sa', 'sb']) o[k][side] = o[k][1]; continue; }
        const shows = u => { onPath(T, o, u, side, 0, 0, q); return inTank(q.x) && q.y > floorY(T, q.x, o.z); };
        const edge = (is, not) => { for (let k = 0; k < 12; k++) { const m = (is + not) / 2; if (shows(m)) is = m; else not = m; } return is; };
        const n = Math.max(4, Math.ceil(o.len / 0.4)), at = k => o.len * k / n; let best = [0, -1], from = -1;
        for (let k = 0; k <= n + 1; k++) { const is = k <= n && shows(at(k)); if (is && from < 0) from = k; if (!is && from >= 0) { if (k - 1 - from > best[1] - best[0]) best = [from, k - 1]; from = -1; } }
        const [i, j] = best, none = j < i, a = none ? 0 : i ? edge(at(i), at(i - 1)) : 0, b = none ? 0 : j < n ? edge(at(j), at(j + 1)) : o.len;
        const sand = u => { onPath(T, o, u, side, 0, 0, q); return inTank(q.x); };
        o.a[side] = a; o.b[side] = b; o.sa[side] = !none && i > 0 && sand(a - 0.05); o.sb[side] = !none && j < n && sand(b + 0.05);
      }
      out.push(o);
      return o;
    };
    Ly.rocks.forEach((rk, i) => {
      const s = S.rocks[i], z = s.z - s.rz * 0.5, y0 = floorY(T, s.x, z), raw = rockPoints(rk, s, C.rng('rock:' + rk.seed)), n = raw.length, ring = [];
      // the outline as it is drawn, starting from underneath
      for (let q = 0; q < n; q++) {
        const k = (q + Math.round(n * 0.75)) % n, b = raw[k];
        if (rk.kind === 'jagged') { ring.push(b); continue; }
        const a = raw[(k + n - 1) % n], c = raw[(k + 1) % n];
        for (const u of [0.125, 0.375, 0.625, 0.875]) { const v = 1 - u; ring.push([v * v * (a[0] + b[0]) / 2 + 2 * u * v * b[0] + u * u * (b[0] + c[0]) / 2, v * v * (a[1] + b[1]) / 2 + 2 * u * v * b[1] + u * u * (b[1] + c[1]) / 2]); }
      }
      ring.push(ring[0]);
      line({ kind: 'rock', i, z, front: s.z - s.rz * 0.6 - 0.05, cx: s.x, cy: y0 }, ring.map(p => [s.x + p[0], y0 + p[1]]));      // from where it comes out of the sand on the right to where it goes back in on the left
    });
    Ly.wood.forEach((wd, i) => {
      const P = woodPlace(T, wd), from = out.length;
      wd.limbs.forEach((limb, l) => {
        const o = line({ kind: 'wood', i, limb: l, z: P.z, front: P.z - 2.05, up: -1, at: 0 }, limb.map(p => [P.x + p[0] * P.k, P.y + p[1] * P.k, p[2] * P.k]));
        for (let q = l - 1; q >= 0 && o.up < 0; q--) { const k = wd.limbs[q].findIndex(p => p[0] === limb[0][0] && p[1] === limb[0][1]); if (k > 0) { o.up = from + q; o.at = out[o.up].cum[k]; } }    // the bigger limb it leaves, and where, in cm
      });
    });
    Ly.plants.forEach((p, i) => {
      if (p.kind !== 'sword' && p.kind !== 'fern' && p.kind !== 'stem') return;
      const spot = spots[i], g = plantGeom(p, spot, sc);
      for (const part of g.parts) {
        const o = { kind: p.kind === 'stem' ? 'stem' : 'leaf', i, part, spot, z: spot.z, front: spot.z - 0.05, len: part.len * 0.96 }; let b = o.len;
        while (b > 0 && !inTank(onPath(T, o, b, 1, 0, 0, q).x)) b = Math.max(0, b - 0.5);      // not out through the glass
        o.a = { 1: 0, '-1': 0 }; o.b = { 1: b, '-1': b }; o.sa = { 1: !p.on, '-1': !p.on }; o.sb = { 1: false, '-1': false };
        out.push(o);
      }
    });
    return out;
  }
  // a point on a path: u cm along it, on its left (side 1) or right (−1) going up; a stone's is always outside, or as far in from its edge as inset says.
  // Gives x, y, the way it runs (tx, ty) and the way out of it (nx, ny).
  function onPath(T, o, u, side, inset, t, q) {
    q = q || {};
    u = C.clamp(u, 0, o.len);
    let r = 0;
    if (o.pts) {
      let i = 1; while (i < o.cum.length - 1 && o.cum[i] < u) i++;
      const a = o.pts[i - 1], b = o.pts[i], w = o.cum[i] - o.cum[i - 1] || 1e-6, f = (u - o.cum[i - 1]) / w;
      q.x = a[0] + (b[0] - a[0]) * f; q.y = a[1] + (b[1] - a[1]) * f; q.tx = (b[0] - a[0]) / w; q.ty = (b[1] - a[1]) / w;
      if (o.kind === 'rock') { side = -1; q.x = o.cx + (q.x - o.cx) * (1 - inset); q.y = o.cy + (q.y - o.cy) * (1 - inset); } else r = a[2] + (b[2] - a[2]) * f;
    } else if (o.kind === 'stem') {
      const pts = stemLine(T, o.spot, o.part, t), f = u / o.part.len * o.part.nodes, i = Math.min(pts.length - 2, Math.floor(f)), a = pts[i], b = pts[i + 1], w = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      q.x = o.spot.x + a[0] + (b[0] - a[0]) * (f - i); q.y = o.spot.y + a[1] + (b[1] - a[1]) * (f - i); q.tx = (b[0] - a[0]) / w; q.ty = (b[1] - a[1]) / w; r = 0.12;
    } else {
      const l = leafLine(T, o.spot, o.part, t);
      if (u < l.pet) { const f = u / l.pet; q.x = l.px * f; q.y = l.py * f; q.tx = l.px / l.pet; q.ty = l.py / l.pet; }
      else {
        const f = Math.min(1, (u - l.pet) / l.bl), g = 1 - f, dx = g * (l.mx - l.px) + f * (l.tipx - l.mx), dy = g * (l.my - l.py) + f * (l.tipy - l.my), w = Math.hypot(dx, dy) || 1e-6;
        q.x = g * g * l.px + 2 * f * g * l.mx + f * f * l.tipx; q.y = g * g * l.py + 2 * f * g * l.my + f * f * l.tipy; q.tx = dx / w; q.ty = dy / w;
      }
      q.x += o.spot.x; q.y += o.spot.y;
    }
    q.nx = -q.ty * side; q.ny = q.tx * side; q.x += q.nx * r; q.y += q.ny * r;
    return q;
  }

  Scene.prototype.drawPlant = function (ctx, T, i, t) {
    const v = this.v, p = T.layout.plants[i], g = this.geom.get(i), sp = this.spots[i], col = this.plantCols[i];
    const s = v.f(sp.z) * v.px;
    ctx.save();
    ctx.translate(v.X(sp.x, sp.z), v.Y(sp.y, sp.z));
    ctx.scale(s, -s);
    const ceil = T.H - sp.y - 0.6;
    if (g.kind === 'grass') {
      for (const b of g.parts) {
        const n = 9, L = [], R = [];
        let x = b.dx, y = 0, ang = b.lean;
        const sw = sway(t, sp.x + b.dx, b.ph, T) * 0.35;
        const seg = b.len / n;
        for (let k = 0; k <= n; k++) {
          const u = k / n, wd = b.w * (1 - 0.55 * u) * (0.35 + 0.65 * Math.abs(Math.cos(b.ph + u * b.tw))) * (k === n ? 0.05 : 1);
          const nx = Math.cos(ang), ny = -Math.sin(ang);
          L.push([x - nx * wd / 2, y - ny * wd / 2]); R.push([x + nx * wd / 2, y + ny * wd / 2]);
          ang = b.lean + b.curl * u + sw * Math.pow(u, 1.4);
          if (y > ceil - 2) ang += (Math.sign(b.lean || 1) * 1.45 - ang) * 0.55;        // long leaves lie along the surface
          x += Math.sin(ang) * seg; y = Math.min(ceil, y + Math.cos(ang) * seg);
        }
        ctx.fillStyle = col.at(b.l);
        ctx.beginPath();
        L.forEach((q, k) => ctx[k ? 'lineTo' : 'moveTo'](q[0], q[1]));
        for (let k = R.length - 1; k >= 0; k--) ctx.lineTo(R[k][0], R[k][1]);
        ctx.closePath(); ctx.fill();
      }
    } else if (g.kind === 'stem') {
      for (const st of g.parts) {
        const pts = stemLine(T, sp, st, t);
        ctx.strokeStyle = col.stem; ctx.lineWidth = 0.2;
        ctx.beginPath(); pts.forEach((q, k) => ctx[k ? 'lineTo' : 'moveTo'](q[0], q[1])); ctx.stroke();
        const redFrom = g.red ? Math.floor(st.nodes * 0.62) : 99;
        for (const pass of [0, 1]) {
          if (pass && !g.red) break;
          ctx.fillStyle = pass ? col.red : col.at(2);
          ctx.beginPath();
          for (let k = 1; k <= st.nodes; k++) {
            if ((k >= redFrom) !== !!pass) continue;
            const [qx, qy, ang] = pts[k], young = 1 - 0.55 * Math.pow(k / st.nodes, 3);
            for (let j = 0; j < g.whorl; j++) {
              const phi = st.rot + k * 2.4 + j * TAU / g.whorl, side = Math.cos(phi);
              if (Math.abs(side) < 0.15) continue;
              const ll = g.leaf * young * Math.abs(side) * 0.9 + g.leaf * 0.1, a = ang + Math.sign(side) * (0.9 + 0.25 * young);
              const ux = Math.sin(a) * ll, uy = Math.cos(a) * ll, w = g.lw * 0.667;     // two curves from the stem to the tip: a leaf's shape, and quicker than an ellipse
              ctx.moveTo(qx, qy);
              ctx.bezierCurveTo(qx + ux * 0.2 - uy * w, qy + uy * 0.2 + ux * w, qx + ux * 0.75 - uy * w, qy + uy * 0.75 + ux * w, qx + ux, qy + uy);
              ctx.bezierCurveTo(qx + ux * 0.75 + uy * w, qy + uy * 0.75 - ux * w, qx + ux * 0.2 + uy * w, qy + uy * 0.2 - ux * w, qx, qy);
            }
          }
          ctx.fill();
        }
      }
    } else if (g.kind === 'sword' || g.kind === 'fern') {
      for (const lf of g.parts) {
        const { px, py, mx, my, tipx, tipy, a1, pet } = leafLine(T, sp, lf, t);
        const nx = Math.cos(a1), ny = -Math.sin(a1);
        if (pet > 0.2) { ctx.strokeStyle = col.stem; ctx.lineWidth = 0.22; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(px, py); ctx.stroke(); }
        ctx.fillStyle = col.at(lf.l);
        ctx.beginPath(); ctx.moveTo(px, py);
        ctx.quadraticCurveTo(mx + nx * lf.w, my + ny * lf.w, tipx, tipy);
        ctx.quadraticCurveTo(mx - nx * lf.w, my - ny * lf.w, px, py);
        ctx.fill();
        ctx.strokeStyle = col.rib; ctx.lineWidth = 0.12;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(mx, my, tipx, tipy); ctx.stroke();
      }
    } else if (g.kind === 'carpet') {
      ctx.fillStyle = col.at(3);
      ctx.beginPath();
      for (const tf of g.parts) {
        const sw = sway(t, sp.x + tf.dx, tf.ph, T) * 0.15;
        for (const [ox, lean, h] of tf.blades) {
          const x = tf.dx + ox, mx = x + lean * h * 0.3, tx = x + (lean + sw) * h * 0.6;
          ctx.moveTo(x - 0.08, 0); ctx.quadraticCurveTo(mx - 0.09, h * 0.6, tx, h); ctx.quadraticCurveTo(mx + 0.09, h * 0.6, x + 0.08, 0);
        }
      }
      ctx.fill();
    }
    ctx.restore();
  };

  Scene.prototype.drawBubbles = function (ctx, T) {
    const v = this.v;
    ctx.lineWidth = 1;
    for (const b of this.bubbles) {
      const s = v.f(b.z) * v.px, x = v.X(b.x, b.z), y = v.Y(b.y, b.z), r = Math.max(1, b.r * s);
      ctx.strokeStyle = 'rgba(230,248,255,0.55)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(x - r * 0.45, y - r * 0.5, Math.max(1, r * 0.35), Math.max(1, r * 0.35));
    }
    // the stone that makes them
    const st = T.layout.stone, x = st.u * T.W, z = st.v * T.Dz, y = floorY(T, x, z), s = v.f(z) * v.px;
    ctx.fillStyle = '#4c4f52';
    ctx.beginPath(); ctx.ellipse(v.X(x, z), v.Y(y, z) - s * 0.5, s * 1.6, s * 0.7, 0, 0, TAU); ctx.fill();
  };
  // the bubbler: called every frame with the real time step
  Scene.prototype.stepBubbles = function (T, dt, t) {
    const st = T.layout.stone, x0 = st.u * T.W, z0 = st.v * T.Dz;
    this._acc = (this._acc || 0) + dt * 16;
    while (this._acc > 1) {
      this._acc--;
      this.bubbles.push({ x: x0 + (Math.random() - 0.5) * 1.2, y: floorY(T, x0, z0) + 0.8, z: z0 + (Math.random() - 0.5) * 1.2, r: 0.12 + Math.random() * 0.3, vy: 16 + Math.random() * 10, ph: Math.random() * TAU });
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt; b.x += Math.sin(t * 7 + b.ph) * dt * 2.5; b.r = Math.min(0.55, b.r + dt * 0.04);
      if (b.y >= T.H - 0.2) { this.pops.push({ x: b.x, z: b.z, t }); this.bubbles.splice(i, 1); }
    }
    if (this.pops.length > 30) this.pops.splice(0, this.pops.length - 30);
  };

  Scene.prototype.drawMotes = function (ctx, T, t, far) {
    const v = this.v;
    ctx.fillStyle = 'rgba(230,240,230,0.28)';
    for (const m of this.motes) {
      if ((m.z > 0.45) !== far) continue;
      const z = m.z * T.Dz, x = ((m.x + t * 0.0025 * (1 + m.s)) % 1) * T.W, y = (m.y + Math.sin(t * 0.2 + m.ph) * 0.01) * (T.H - 8) + 6;
      const s = Math.max(0.8, m.s * v.f(z) * v.px * 0.05);
      ctx.fillRect(v.X(x, z), v.Y(y, z), s, s);
    }
  };

  Scene.prototype.drawRays = function (ctx, T, t, light) {
    const v = this.v, c = this.B.rays;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const z = T.Dz * (0.25 + 0.12 * i), x = ((i * 0.173 + t * 0.004 * (i % 2 ? 1 : -0.7)) % 1 + 1) % 1 * T.W;
      const wd = 3 + (i * 37 % 5) * 1.6, lean = 0.14 + 0.03 * (i % 3), a = light * 0.075 * (0.55 + 0.45 * Math.sin(t * (0.3 + i * 0.07) + i * 2));
      if (a < 0.004) continue;
      const fy = floorY(T, x, z), y0 = v.Y(T.H, z), y1 = v.Y(fy, z), dx = (T.H - fy) * lean;
      const gr = ctx.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, rgb(c, a.toFixed(3))); gr.addColorStop(0.75, rgb(c, (a * 0.25).toFixed(3))); gr.addColorStop(1, rgb(c, 0));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(v.X(x - wd / 2, z), y0); ctx.lineTo(v.X(x + wd / 2, z), y0);
      ctx.lineTo(v.X(x + wd * 0.9 + dx, z), y1); ctx.lineTo(v.X(x - wd * 0.9 + dx, z), y1);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };

  window.Tank = { BIOTOPES, BIOTOPE_LIST, layout, floorY, solids, plantSpots, paths, onPath, sizeScale, fit, makeView, lightAt, clockAt, lightTint, Scene, AIR };
})();
