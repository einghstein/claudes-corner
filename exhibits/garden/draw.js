/* Garden — drawing plants on a canvas. World units are centimetres with y up; a view `V`
   maps them to the screen: sx = V.ox + x * V.k, sy = V.oy - y * V.k (V.dpr for the canvas). */
(function () {
  'use strict';
  const C = window.Corner, PL = window.Plants;

  // ---------------------------------------------------------------- shapes, in unit size
  // a blade runs along +x from its base (0, 0) to its tip (1, 0)
  function halfWidths(t, n) {
    const p = t.leafBase, q = t.leafTip, tm = p / (p + q), peak = Math.pow(tm, p) * Math.pow(1 - tm, q), wmax = t.leafW / 2, out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      let w = Math.pow(u, p) * Math.pow(1 - u, q) / peak * wmax;
      if (t.lobes) { const s = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t.lobes + 0.5) * u); w *= 1 - t.lobeDepth * s * s * C.smoothstep(0.04, 0.2, u); }
      if (t.teeth && u > 0.08 && u < 0.95) w *= 1 + 0.1 * (((u * t.teeth) % 1) - 0.5);
      out.push(w);
    }
    return out;
  }
  function bladePath(t) {
    const n = 40, hw = halfWidths(t, n), path = new Path2D();
    path.moveTo(0, 0);
    for (let i = 1; i <= n; i++) path.lineTo(i / n, -hw[i]);
    for (let i = n - 1; i >= 1; i--) path.lineTo(i / n, hw[i]);
    path.closePath();
    return path;
  }
  function veinPath(t) {
    const n = 40, hw = halfWidths(t, n), path = new Path2D();
    path.moveTo(0, 0); path.lineTo(0.94, 0);
    for (let k = 1; k <= 5; k++) {
      const u = 0.1 + k * 0.13, e = Math.min(n, Math.round((u + 0.12) * n));
      path.moveTo(u, 0); path.lineTo(u + 0.12, -hw[e] * 0.78);
      path.moveTo(u, 0); path.lineTo(u + 0.12, hw[e] * 0.78);
    }
    return path;
  }
  function leafShapes(t) {
    if (t.compound === 'simple') return { blade: bladePath(t), veins: veinPath(t) };
    const lt = Object.assign({}, t, { leafW: C.clamp(t.leafW, 0.26, 0.6), lobes: 0, leafBase: Math.max(0.6, t.leafBase) });
    const leaflet = bladePath(lt), lv = new Path2D();
    lv.moveTo(0, 0); lv.lineTo(0.92, 0);
    const blade = new Path2D(), veins = new Path2D();
    if (t.compound === 'pinnate') {
      const pairs = t.leaflets;
      for (let i = 0; i < pairs; i++) {
        const u = 0.18 + 0.58 * i / Math.max(1, pairs - 1), s = 0.42 * (1 - 0.22 * i / pairs);
        for (const side of [1, -1]) {
          const m = new DOMMatrix().translate(u, 0).rotate(side * 52).scale(s);
          blade.addPath(leaflet, m); veins.addPath(lv, m);
        }
      }
      const m = new DOMMatrix().translate(0.84, 0).scale(0.4);
      blade.addPath(leaflet, m); veins.addPath(lv, m);
      veins.moveTo(0, 0); veins.lineTo(0.86, 0);
    } else {
      const k = t.leaflets, spread = Math.min(150, 34 * (k - 1));
      for (let i = 0; i < k; i++) {
        const f = k > 1 ? i / (k - 1) - 0.5 : 0, m = new DOMMatrix().rotate(f * spread).scale(0.86 - 0.3 * Math.abs(f));
        blade.addPath(leaflet, m); veins.addPath(lv, m);
      }
    }
    return { blade, veins };
  }
  function cotPath() {
    const p = new Path2D();
    p.ellipse(0.5, 0, 0.5, 0.3, 0, 0, C.TAU);
    return p;
  }
  // a whorl of petals as one polar curve, radius 1
  function petal(shape, f) {
    const c = Math.cos(f * Math.PI / 2);
    switch (shape) {
      case 'pointed': return Math.pow(1 - Math.pow(Math.abs(f), 0.8), 0.75);
      case 'notched': return Math.pow(c, 0.45) * (1 - 0.26 * Math.exp(-(f / 0.15) * (f / 0.15)));
      case 'fringed': return Math.pow(c, 0.35) * (1 - 0.13 * Math.abs(Math.sin(f * 12)));
      default: return Math.pow(c, 0.45);
    }
  }
  function whorlPath(t, rot) {
    const N = t.petals, steps = N * 20, path = new Path2D(), inner = 0.14;
    for (let i = 0; i <= steps; i++) {
      const ph = (i / steps * N) % 1, f = ph * 2 - 1;
      const th = rot + i / steps * C.TAU, rho = inner + (1 - inner) * petal(t.petalShape, f);
      const x = Math.cos(th) * rho, y = Math.sin(th) * rho;
      if (i) path.lineTo(x, y); else path.moveTo(x, y);
    }
    path.closePath();
    return path;
  }
  function shapes(P) {
    if (P.shapes) return P.shapes;
    const t = P.t, s = leafShapes(t);
    s.cot = cotPath();
    s.whorl = whorlPath(t, 0);
    s.inner = t.double ? whorlPath(t, Math.PI / t.petals) : null;
    // colours that don't change from frame to frame
    const H = t.leafHue, Lt = t.leafLight;
    s.stem = t.marking === 'red' ? 'hsl(345, 36%, 33%)' : `hsl(${H - 10}, 38%, ${Lt + 2}%)`;
    s.bark = 'hsl(26, 26%, 31%)';
    s.vein = t.marking === 'red' ? 'rgba(150, 40, 60, 0.75)' : t.marking === 'veined' ? 'rgba(240, 250, 220, 0.7)' : `hsla(${H}, 40%, ${Lt + 22}%, 0.5)`;
    const F = t.flower;
    s.petal = `hsl(${F.h}, ${F.s}%, ${F.l}%)`;
    s.petalDeep = `hsl(${F.h}, ${Math.min(100, F.s + 8)}%, ${Math.max(15, F.l - 16)}%)`;
    s.petalFade = `hsl(${(F.h + 20) % 360}, ${F.s * 0.4}%, ${F.l * 0.72}%)`;
    s.eye = `hsl(${t.eye[0]}, ${t.eye[1]}%, ${t.eye[2]}%)`;
    s.berry = `hsl(${t.berry[0]}, ${t.berry[1]}%, ${t.berry[2]}%)`;
    P.shapes = s;
    return s;
  }
  function leafColour(t, L, age, back) {
    let h = t.leafHue, s = 42, l = t.leafLight;
    if (t.marking === 'red') { h = 18 + (h - 78) * 0.4; s = 34; }
    if (age < 8) { const y = 1 - age / 8; l += 9 * y; h -= 10 * y; }
    if (back) l -= 7;
    if (L.yellow > 0) { const y = L.yellow; h = C.lerp(h, y > 0.75 ? 30 : 48, y); s = C.lerp(s, 66, y); l = C.lerp(l, 50, y); }
    return `hsl(${h.toFixed(0)}, ${s.toFixed(0)}%, ${l.toFixed(0)}%)`;
  }

  // ---------------------------------------------------------------- one plant
  function where(P, f) {
    const m = P.ms[f.m];
    let dir;
    if (f.at === 'tip') dir = m.dir;
    else if (f.at === 'umbel' || f.at === 'spike') dir = m.dir + f.ang;
    else dir = m.dir + (Math.cos(f.ang) >= 0 ? -0.75 : 0.75);
    return [m.x1 + Math.cos(dir) * f.ped, m.y1 + Math.sin(dir) * f.ped, dir, m];
  }

  function drawPlant(ctx, P, now, V) {
    const t = P.t, sh = shapes(P), k = V.k, dpr = V.dpr;
    PL.layout(P, now);
    const X = x => V.ox + x * k, Y = y => V.oy - y * k;
    const back = [], front = [];
    for (const m of P.ms) {
      if (m.born > now) continue;
      for (const L of m.leaves) if (L.alive && L.born <= now) (Math.sin(L.az) < -0.35 ? back : front).push(m, L);
    }
    const veins = k > 3.2;
    function leaves(list, isBack) {
      for (let i = 0; i < list.length; i += 2) {
        const m = list[i], L = list[i + 1], age = now - L.born;
        const [dx, dy, fs] = PL.leafVector(t, m, L);
        const grow = C.smoothstep(0, 7, age), len = t.leafLen * (L.cot ? 0.32 : 1) * (0.22 + 0.78 * grow);
        const pet = L.cot ? 0.05 : t.petiole * len;
        const bx = m.x1 + dx * pet * fs, by = m.y1 + dy * pet * fs;
        if (pet > 0.2) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.strokeStyle = t.marking === 'red' ? 'hsl(345, 40%, 34%)' : sh.stem; ctx.lineWidth = Math.max(0.7, 0.1 * k);
          ctx.beginPath(); ctx.moveTo(X(m.x1), Y(m.y1)); ctx.lineTo(X(bx), Y(by)); ctx.stroke();
        }
        const a = Math.atan2(-dy, dx), ca = Math.cos(a), sa = Math.sin(a), Lp = len * k, Lx = Lp * fs;
        ctx.setTransform(dpr * Lx * ca, dpr * Lx * sa, -dpr * Lp * sa, dpr * Lp * ca, dpr * X(bx), dpr * Y(by));
        const path = L.cot ? sh.cot : sh.blade;
        if (t.marking === 'variegated' && !L.cot) {
          ctx.fillStyle = L.yellow > 0.3 ? leafColour(t, L, age, isBack) : isBack ? 'hsl(56, 40%, 72%)' : 'hsl(56, 55%, 86%)';
          ctx.fill(path);
          ctx.save(); ctx.transform(0.94, 0, 0, 0.6, 0.02, 0); ctx.fillStyle = leafColour(t, L, age, isBack); ctx.fill(path); ctx.restore();
        } else {
          ctx.fillStyle = leafColour(t, L, age, isBack);
          ctx.fill(path);
        }
        if (veins && !L.cot && Lp > 9 && L.yellow < 0.5) {
          ctx.strokeStyle = sh.vein; ctx.lineWidth = 0.9 / Lp;
          ctx.stroke(sh.veins);
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    leaves(back, true);
    // stems
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    for (const m of P.ms) {
      if (m.born > now) continue;
      ctx.strokeStyle = P.dead ? 'hsl(34, 18%, 44%)' : t.woody && m.r > 0.17 ? sh.bark : sh.stem;
      ctx.lineWidth = Math.max(0.9, 2 * m.r * k * 1.1);
      ctx.beginPath(); ctx.moveTo(X(m.x0), Y(m.y0)); ctx.lineTo(X(m.x1), Y(m.y1)); ctx.stroke();
    }
    leaves(front, false);
    // flowers and fruit
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const f of P.flowers) {
      const a = now - f.born;
      if (a < 0) continue;
      const [fx, fy, dir, m] = where(P, f);
      if (m.born > now) continue;
      const sx = X(fx), sy = Y(fy);
      if (f.ped > 0.4) {
        ctx.strokeStyle = sh.stem; ctx.lineWidth = Math.max(0.6, 0.08 * k);
        ctx.beginPath(); ctx.moveTo(X(m.x1), Y(m.y1)); ctx.lineTo(sx, sy); ctx.stroke();
      }
      drawBloom(ctx, P, sh, f, a, sx, sy, dir, k, dpr);
    }
  }

  // a flower from bud to ripe fruit; `a` is its age in days
  function drawBloom(ctx, P, sh, f, a, sx, sy, dir, k, dpr) {
    const t = P.t, R = t.flowerSize / 2 * k;
    const rot = (f.born * 2.39) % C.TAU, sq = 0.84;
    if (a < 3.2) {                                   // bud
      const s = R * C.lerp(0.28, 0.42, a / 3.2), ang = -dir;
      ctx.setTransform(dpr, 0, 0, dpr, dpr * sx, dpr * sy);
      ctx.rotate(ang);
      ctx.fillStyle = 'hsl(100, 35%, 34%)';
      ctx.beginPath(); ctx.ellipse(-s * 0.2, 0, s * 0.7, s * 0.55, 0, 0, C.TAU); ctx.fill();
      ctx.fillStyle = sh.petal;
      ctx.beginPath(); ctx.ellipse(s * 0.45, 0, s * 0.85, s * 0.45, 0, 0, C.TAU); ctx.fill();
    } else if (a < 14) {                             // open, then fading
      const open = C.smoothstep(3.2, 4.4, a), fade = C.smoothstep(11, 14, a);
      const r = R * (0.45 + 0.55 * open) * (1 - 0.35 * fade);
      ctx.setTransform(dpr * r, 0, 0, dpr * r * sq, dpr * sx, dpr * sy);
      ctx.rotate(rot);
      ctx.fillStyle = fade > 0.5 ? sh.petalFade : sh.petal;
      ctx.fill(sh.whorl);
      if (fade < 0.6) {
        const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
        g.addColorStop(0, sh.petalDeep); g.addColorStop(0.55, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.globalAlpha = 0.55; ctx.fill(sh.whorl); ctx.globalAlpha = 1;
      }
      if (sh.inner) { ctx.save(); ctx.scale(0.62, 0.62); ctx.fillStyle = sh.petalDeep; ctx.globalAlpha = 0.85; ctx.fill(sh.inner); ctx.restore(); ctx.globalAlpha = 1; }
      ctx.fillStyle = sh.eye;
      ctx.beginPath(); ctx.arc(0, 0, 0.2, 0, C.TAU); ctx.fill();
      if (r > 5) {
        ctx.fillStyle = 'hsl(50, 90%, 62%)';
        for (let i = 0; i < t.petals; i++) { const q = (i + 0.5) / t.petals * C.TAU; ctx.beginPath(); ctx.arc(Math.cos(q) * 0.27, Math.sin(q) * 0.27, 0.045, 0, C.TAU); ctx.fill(); }
      }
    } else {                                         // fruit, ripening
      const ripe = C.smoothstep(26, 32, a), grow = C.smoothstep(14, 24, a);
      ctx.setTransform(dpr, 0, 0, dpr, dpr * sx, dpr * sy);
      if (t.fruit === 'berry') {
        const r = Math.max(1.2, R * (0.18 + 0.16 * grow));
        ctx.fillStyle = ripe > 0.5 ? sh.berry : 'hsl(96, 40%, 42%)';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, C.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.28, 0, C.TAU); ctx.fill();
      } else {
        const len = Math.max(3, R * (0.5 + 0.5 * grow)), w = len * 0.28;
        ctx.rotate(-dir);
        ctx.fillStyle = ripe > 0.5 ? 'hsl(36, 42%, 56%)' : 'hsl(92, 36%, 40%)';
        ctx.beginPath(); ctx.ellipse(len * 0.5, 0, len * 0.55, w, 0, 0, C.TAU); ctx.fill();
        if (ripe > 0.5) { ctx.strokeStyle = 'hsl(30, 40%, 34%)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke(); }
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // leaves that have dropped drift down to the sill
  function drawFallen(ctx, P, now, V, sill) {
    const sh = shapes(P), k = V.k, dpr = V.dpr, t = P.t;
    for (const F of P.fallen) {
      const a = now - F.born;
      if (a < 0 || a > 7) continue;
      // a leaf over the pot lands on the soil, the rest on the sill, and lies flat once it's down
      const inPot = Math.abs(F.x - P.x) < 8.5, floor = inPot ? 0.9 : sill + 0.4;
      const fall = C.smoothstep(0, 2.2, a), y = C.lerp(F.y, floor, fall), x = F.x + Math.sin(a * 4 + F.x) * 2.5 * (1 - fall) + (inPot ? 0 : fall * ((F.x * 7) % 3));
      const flat = ((F.y * 7.3) % 1 + 1) % 1 < 0.5 ? -0.1 : Math.PI + 0.1;
      const alpha = 1 - C.smoothstep(4, 7, a), len = t.leafLen * 0.8 * k, ang = C.lerp(a * 3 + (F.y % 1) * 2, flat, fall);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      ctx.setTransform(dpr * len * ca, dpr * len * sa, -dpr * len * 0.6 * sa, dpr * len * 0.6 * ca, dpr * (V.ox + x * k), dpr * (V.oy - y * k));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = `hsl(${36 + (F.hue % 12)}, 60%, 52%)`;
      ctx.fill(sh.blade);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // what's under a point: the nearest stem, as [distance in cm, metamer index]
  function nearestStem(P, x, y) {
    let best = 1e9, bi = -1;
    for (let i = 0; i < P.ms.length; i++) {
      const m = P.ms[i], vx = m.x1 - m.x0, vy = m.y1 - m.y0, l2 = vx * vx + vy * vy;
      const u = l2 > 0 ? C.clamp(((x - m.x0) * vx + (y - m.y0) * vy) / l2, 0, 1) : 0;
      const d = Math.hypot(x - (m.x0 + vx * u), y - (m.y0 + vy * u)) - m.r;
      if (d < best) { best = d; bi = i; }
    }
    return [best, bi];
  }
  // how close a point is to any part of a plant, leaves and flowers included
  function nearPlant(P, x, y) {
    let [best] = nearestStem(P, x, y);
    const t = P.t;
    for (const m of P.ms) for (const L of m.leaves) {
      if (!L.alive) continue;
      const [dx, dy, fs] = PL.leafVector(t, m, L), r = t.leafLen * (L.cot ? 0.3 : 0.55) * fs;
      const cx = m.x1 + dx * r, cy = m.y1 + dy * r;
      best = Math.min(best, Math.hypot(x - cx, y - cy) - t.leafLen * 0.3);
    }
    for (const f of P.flowers) { const [fx, fy] = where(P, f); best = Math.min(best, Math.hypot(x - fx, y - fy) - t.flowerSize / 2); }
    return best;
  }
  function flowerSpots(P, now, stage) {
    const out = [];
    for (const f of P.flowers) {
      const a = now - f.born;
      if (stage === 'open' ? a >= 3.5 && a < 11 : a >= 30) { const [x, y] = where(P, f); out.push([x, y]); }
    }
    return out;
  }

  window.PlantDraw = { drawPlant, drawFallen, nearestStem, nearPlant, flowerSpots, shapes, where };
})();
