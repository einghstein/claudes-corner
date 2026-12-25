/* Shrimp — small freshwater shrimp made from a seed word: shape, colours, pattern and a name, and a way to
   draw one standing, walking, swimming, curled up, or only its empty shell. Exposes window.Shrimp. */
(function () {
  'use strict';
  const C = window.Corner, FI = window.Fish, col = FI.col, shiftL = FI.shiftL;
  const TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = C.lerp;

  // the same kind of record the fish families have, so that a shrimp can be kept in the same lists
  const F = { crawls: true, bottom: true, dimorphic: true, load: 0.12, breed: 'carry', L: [2.7, 4.1], group: [9, 13], life: [110, 170],
    nouns: ['shrimp'], ends: ['caris', 'caridina', 'caris', 'atya', 'cardina'] };

  // [hue lo, hi, saturation lo, hi, lightness lo, hi]
  const HUES = {
    red: [354, 366, 78, 90, 42, 49], orange: [18, 27, 86, 96, 50, 56], yellow: [45, 53, 86, 96, 52, 59], blue: [206, 220, 68, 86, 44, 54], jade: [140, 164, 42, 60, 33, 42],
    ink: [218, 236, 18, 28, 13, 18], cocoa: [14, 24, 48, 62, 24, 31], snow: [36, 48, 26, 40, 88, 93], glass: [48, 74, 16, 26, 70, 78], sky: [192, 206, 52, 70, 62, 70],
  };
  const KINDS = {
    solid: { w: 3.4, base: ['red', 'red', 'orange', 'yellow', 'blue', 'blue', 'jade', 'cocoa', 'ink'] },
    window: { w: 1.6, base: ['red', 'blue', 'orange', 'ink', 'red'] },              // coloured at both ends, clear in the middle
    bee: { w: 1.8, base: ['red', 'ink', 'red', 'blue'], other: ['snow'] },           // broad bands
    tiger: { w: 1.6, base: ['glass', 'orange', 'sky', 'glass'], other: ['ink', 'cocoa'] },
    dots: { w: 0.7, base: ['glass'], other: ['cocoa', 'red', 'blue'] },
    star: { w: 1.3, base: ['red', 'ink', 'blue', 'cocoa'], other: ['snow'] },        // pale spots and little white forelegs
    line: { w: 1.2, base: ['cocoa', 'jade', 'blue', 'orange', 'red'], other: ['snow', 'yellow'] },
    glass: { w: 0.5, base: ['glass'], other: ['orange', 'blue', 'red'] },
  };
  const NAMES = Object.keys(KINDS);
  const COLOUR = { red: ['ruby', 'cherry', 'ember'], orange: ['tangerine', 'marigold', 'copper'], yellow: ['lemon', 'golden', 'honey'], blue: ['sapphire', 'blue', 'indigo'], jade: ['jade', 'moss'],
    ink: ['black', 'midnight'], cocoa: ['cocoa', 'chestnut'], snow: ['snow'], glass: ['glass'], sky: ['sky-blue'] };
  const LATIN = { red: 'rubens', orange: 'aurantiaca', yellow: 'citrina', blue: 'cyanea', jade: 'viridis', ink: 'nigra', cocoa: 'fusca', sky: 'caerulea' };

  function makeSpecies(seed) {
    const r = C.rng('shrimp:' + seed), hue = k => { const c = FI.pickRange(r, HUES[k]); c[0] = (c[0] + 360) % 360; return c; };
    const sp = { seed: String(seed), family: 'shrimp', F }, kind = r.weighted(NAMES, NAMES.map(k => KINDS[k].w)), K = KINDS[kind];
    sp.pattern = kind;
    sp.baseKey = r.pick(K.base); sp.base = hue(sp.baseKey);
    sp.otherKey = K.other ? r.pick(K.other.filter(k => k !== sp.baseKey)) : 'snow'; sp.other = hue(sp.otherKey);
    sp.clear = hue('glass');
    sp.L = r.float(F.L[0], F.L[1]) * (kind === 'dots' ? 1.25 : 1);
    sp.D = 0.3;                                                         // for the ring round a chosen one
    sp.deep = r.float(0.92, 1.1); sp.rostrum = r.float(0.085, 0.14); sp.up = r.float(-0.012, 0.03); sp.hump = r.float(0.7, 1.3); sp.feel = r.float(0.85, 1.15);
    sp.eggC = r.pick([[62, 70, 52], [48, 86, 54], [84, 46, 42], [26, 80, 50], [200, 36, 46]]);
    // what each part is painted with: the front and back of the shell, six rings, the tail fan. [colour, how solid]
    const b = [sp.base, 0.94], o = [sp.other, 0.95], c = [sp.clear, 0.4], thin = [sp.base, 0.72];
    if (kind === 'solid') sp.paint = [b, b, b, b, b, b, b, b, b];
    else if (kind === 'window') sp.paint = r.pick([[b, b, c, c, c, c, b, b, b], [b, b, b, c, c, c, c, b, b], [b, c, c, c, c, b, b, b, b]]);
    else if (kind === 'bee') sp.paint = r.pick([[b, o, b, o, o, b, o, o, b], [o, b, o, o, b, b, o, b, o], [b, o, o, b, b, o, o, b, o], [o, o, b, b, o, o, b, b, o]]);
    else if (kind === 'tiger') sp.paint = Array(9).fill(sp.baseKey === 'glass' ? [sp.clear, 0.52] : [sp.base, 0.8]);
    else if (kind === 'dots') sp.paint = Array(9).fill([sp.clear, 0.42]);
    else if (kind === 'star') sp.paint = [b, b, b, b, b, b, b, b, b];
    else if (kind === 'line') sp.paint = [thin, b, b, b, b, b, thin, thin, thin];
    else sp.paint = Array(9).fill([sp.clear, 0.34]);
    const clearish = kind === 'glass' || kind === 'dots' || kind === 'tiger' && sp.baseKey === 'glass';
    sp.clearish = clearish;
    sp.legC = clearish ? shiftL(sp.clear, 4) : shiftL(sp.base, 5, -6); sp.legA = clearish ? 0.62 : 0.85;
    sp.kneeC = kind === 'glass' ? sp.other : null;
    sp.handC = kind === 'star' ? sp.other : sp.legC;
    // marks, in shares of each part: along it, and down from the back to the belly
    const M = sp.marks = [];
    if (kind === 'star') { for (let i = 0, n = r.int(3, 5); i < n; i++) M.push([0, r.float(0.1, 0.9), r.float(0.25, 0.8), r.float(0.014, 0.024)]); for (let i = 1; i <= 6; i++) if (r.chance(0.85)) M.push([i, r.float(0.3, 0.7), r.float(0.28, 0.7), r.float(0.014, 0.024)]); }
    if (kind === 'dots') { for (let i = 0; i < 9; i++) M.push([0, r.float(0.05, 0.95), r.float(0.15, 0.9), r.float(0.007, 0.012)]); for (let i = 1; i <= 6; i++) for (const y of [0.3, 0.55, 0.8]) M.push([i, r.float(0.25, 0.75), y + r.float(-0.05, 0.05), r.float(0.008, 0.012)]); }
    sp.group = r.int(F.group[0], F.group[1]); sp.life = r.int(F.life[0], F.life[1]);
    // these keep the fish's own arithmetic happy: shrimp don't school, and stay low
    sp.school = 0; sp.zone = 0; sp.speed = 0.5; sp.eatsFry = 0; sp.nocturnal = false;
    sp.genus = FI.genusName(r, F);
    const shade = r.pick(COLOUR[sp.baseKey]);
    sp.common = { solid: shade, window: (sp.baseKey === 'ink' ? 'black' : shade) + ' window', bee: r.pick(['banded ' + shade, shade + ' bee']), tiger: sp.baseKey === 'glass' ? 'tiger' : shade + ' tiger',
      dots: r.pick(['dotted', 'freckled']), star: 'starry ' + shade, line: (sp.otherKey === 'yellow' ? 'gold' : 'white') + '-backed ' + shade, glass: r.pick(['glass', 'ghost']) }[kind] + ' shrimp';
    sp.common = sp.common.charAt(0).toUpperCase() + sp.common.slice(1);
    sp.epithet = { solid: LATIN[sp.baseKey], window: 'fenestrata', bee: 'fasciata', tiger: 'tigrina', dots: 'punctata', star: 'stellata', line: 'lineata', glass: 'vitrea' }[kind];
    return sp;
  }

  // ------------------------------------------------------------------ shape
  // In lengths of the whole animal, facing right, y down. The shell of the head and chest ends at the first joint
  // (0, 0); six rings and the tail fan follow behind it. Each ring is bent against the one before.
  const RING = [0.07, 0.078, 0.088, 0.08, 0.066, 0.092], DEPTH = [0.186, 0.198, 0.194, 0.168, 0.136, 0.106, 0.078];
  const REST = [-5, 3, 10, 12, 8, 1], REACH = [-3, 1, 3, 4, 2, 0], CURLED = [16, 28, 36, 38, 36, 28], SHELL = 0.3;
  const shapes = new WeakMap();
  // curl: −1 stretched out to swim, 0 standing, 1 rolled up under itself
  function shape(sp, curl, plump) {
    let mine = shapes.get(sp); if (!mine) shapes.set(sp, mine = new Map());
    const q = Math.round(C.clamp(curl, -1, 1) * 14), key = q * 2 + (plump ? 1 : 0);
    if (mine.has(key)) return mine.get(key);
    curl = q / 14;
    const k = sp.deep * (plump ? 1.08 : 0.98), J = [{ x: 0, y: 0, a: 0 }];
    let x = 0, y = 0, a = 0;
    for (let i = 0; i < 6; i++) {
      const rest = REST[i] * (i === 2 || i === 3 ? sp.hump : 1);
      a += (curl > 0 ? lerp(rest, CURLED[i], curl) : lerp(rest, REACH[i], -curl)) * RAD;
      x -= Math.cos(a) * RING[i]; y += Math.sin(a) * RING[i];
      J[i].out = i ? (J[i].a + a) / 2 : a / 2;
      J.push({ x, y, a, out: a });
    }
    J.forEach((j, i) => { const nx = -Math.sin(j.out), ny = -Math.cos(j.out), h = DEPTH[i] * k / 2; j.nx = nx; j.ny = ny; j.tx = j.x + nx * h; j.ty = j.y + ny * h; j.bx = j.x - nx * h; j.by = j.y - ny * h; });
    const S = { J, rings: [], h0: DEPTH[0] * k };
    for (let i = 0; i < 6; i++) {
      const p = J[i], n = J[i + 1], path = new Path2D(), lob = 0.05 * k * (1 - i * 0.12), mx = (p.nx + n.nx) / 2, my = (p.ny + n.ny) / 2;
      // a little under the ring in front, so no gap opens on the back when it curls
      path.moveTo(p.tx + 0.012, p.ty);
      path.quadraticCurveTo((p.tx + n.tx) / 2 + mx * 0.014, (p.ty + n.ty) / 2 + my * 0.014, n.tx, n.ty);
      path.lineTo(n.bx, n.by);
      path.quadraticCurveTo((p.bx + n.bx) / 2 - mx * lob, (p.by + n.by) / 2 - my * lob, p.bx + 0.012, p.by);
      path.closePath();
      S.rings.push(path);
    }
    // the shell over head and chest, with its spike above the eyes
    const h = S.h0, f = S.front = { top: -h * 0.36, y: h * 0.02 }, sh = S.shell = new Path2D(), tip = SHELL + sp.rostrum;
    sh.moveTo(-0.014, -h * 0.49);
    sh.quadraticCurveTo(0.14, -h * 0.64, SHELL - 0.03, f.top - 0.008);
    sh.quadraticCurveTo(SHELL + sp.rostrum * 0.5, f.top - 0.012, tip, f.top - 0.012 - sp.up);
    sh.quadraticCurveTo(SHELL + sp.rostrum * 0.45, f.top + 0.018, SHELL - 0.004, f.top + 0.026);
    sh.quadraticCurveTo(SHELL + 0.012, h * 0.1, SHELL - 0.035, h * 0.36);
    sh.quadraticCurveTo(0.14, h * 0.62, -0.006, h * 0.5);
    sh.quadraticCurveTo(-0.03, 0, -0.014, -h * 0.49);
    sh.closePath();
    // its front part, for two-coloured shells
    S.brow = new Path2D(); S.brow.moveTo(0.15, -0.3); S.brow.quadraticCurveTo(0.11, 0, 0.16, 0.3); S.brow.lineTo(0.6, 0.3); S.brow.lineTo(0.6, -0.3); S.brow.closePath();
    S.back = new Path2D(); S.back.moveTo(SHELL - 0.04, f.top + 0.012); S.back.quadraticCurveTo(0.14, -h * 0.6, -0.012, -h * 0.47); along(S.back, J, 0.004, 6);
    S.shine = new Path2D(); S.shine.moveTo(SHELL - 0.07, f.top + 0.026); S.shine.quadraticCurveTo(0.13, -h * 0.47, 0.01, -h * 0.35); along(S.shine, J, 0.03, 5);
    S.all = new Path2D(); S.all.addPath(sh); for (const q of S.rings) S.all.addPath(q);
    S.gut = new Path2D(); S.gut.moveTo(0.12, -h * 0.24); S.gut.lineTo(0, -h * 0.26); for (let i = 1; i < 7; i++) S.gut.lineTo(lerp(J[i].x, J[i].tx, 0.55), lerp(J[i].y, J[i].ty, 0.55));
    // where a mark sits: part 0 is the shell, 1 to 6 the rings
    S.mark = ([part, u, v]) => { if (!part) return [lerp(0.02, SHELL - 0.04, u), lerp(-h * 0.45, h * 0.42, v)]; const p = J[part - 1], n = J[part]; return [lerp(lerp(p.tx, n.tx, u), lerp(p.bx, n.bx, u), v), lerp(lerp(p.ty, n.ty, u), lerp(p.by, n.by, u), v)]; };
    mine.set(key, S);
    return S;
  }
  // a smooth line down the rings, a little below the back
  function along(path, J, deep, to) {
    const P = J.map(j => [j.tx - j.nx * deep, j.ty - j.ny * deep]);
    for (let i = 1; i < to; i++) path.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
    path.lineTo(P[to][0], P[to][1]);
  }
  // one leaf of the tail fan
  function lobe(ctx, x, y, a, len, w) {
    const ex = x - Math.cos(a) * len, ey = y + Math.sin(a) * len, nx = Math.sin(a) * w, ny = Math.cos(a) * w;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(lerp(x, ex, 0.55) - nx, lerp(y, ey, 0.55) - ny, ex - nx * 0.45, ey - ny * 0.45);
    ctx.quadraticCurveTo(ex - Math.cos(a) * len * 0.12, ey + Math.sin(a) * len * 0.12, ex + nx * 0.45, ey + ny * 0.45);
    ctx.quadraticCurveTo(lerp(x, ex, 0.55) + nx, lerp(y, ey, 0.55) + ny, x, y);
  }

  // ------------------------------------------------------------------ drawing one shrimp
  const STAND = 0.195, BEHIND = -0.1;                                   // how high the first joint is over the ground, and how far behind the feet's middle
  const HIPS = [0.04, 0.1, 0.155], FEET = [-0.15, 0.015, 0.19], KNEE = [-0.055, -0.012, 0.05], BEATS = [0, 0.36, 0.7];
  // o: { x, y (px: the ground under its feet, or its middle when it swims), len (px), yaw (0 facing right, π left), tilt (of the ground, radians, clockwise), flip (hanging upside down),
  //      curl (−1..1), lift (0 standing … 1 swimming), walk (phase of the steps), stride (0..1), pick (phase of the forelegs), picking (0..1), fan (phase of the swimmerets), fanning (0..1),
  //      high (how far its first joint is over x, y; from lift if it isn't given), feel (phase of the feelers), male, young (0..1), eggs (−1, or 0..1 how far along), saddle (0..1), soft (0..1 just out of its old shell), tint, alpha, glow, shell }
  function draw(ctx, sp, o) {
    const len = o.len, tint = o.tint, male = !!o.male, young = o.young || 0, soft = o.soft || 0, lift = o.lift || 0, lod = len < 44, empty = !!o.shell;
    const c = Math.cos(o.yaw || 0), sx = (c < 0 ? -1 : 1) * Math.max(0.3, Math.abs(c)), S = shape(sp, o.curl || 0, !male && !young);
    const px = 1 / len, thin = Math.max(0.011, 0.75 * px), hair = Math.max(0.0055, 0.55 * px);
    const solid = (empty ? 0.12 : 1) * (1 - 0.42 * young) * (1 - 0.3 * soft) * (male ? 0.88 : 1), pale = soft * 14 + young * 10 + (male ? 3 : 0), dull = (male ? -10 : 0) - soft * 16 - young * 16;
    const paint = ([c, a]) => empty ? col([48, 18, 90], tint, 0.16) : col(pale ? shiftL(c, pale, dull) : c, tint, a * solid);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.tilt || 0);
    ctx.scale(len * sx, len * (o.flip ? -1 : 1));
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const high = o.high == null ? STAND * (1 - lift) : o.high, jy = -high + Math.sin((o.walk || 0) * TAU * 2) * 0.004 * (o.stride || 0) * (1 - lift), jx = BEHIND;
    const ground = STAND, hipY = S.h0 * 0.4, legC = empty ? [48, 18, 90] : sp.legC, legA = empty ? 0.35 : sp.legA * (1 - 0.3 * young) * (1 - 0.25 * soft);
    ctx.translate(jx, jy);
    if (o.glow) { ctx.strokeStyle = 'rgba(170, 235, 255, 0.5)'; ctx.lineWidth = 0.05; for (const p of [S.shell, ...S.rings]) ctx.stroke(p); }

    // a leg from the hip, out to the knee, and down to the foot
    const leg = (hx, hy, fx, fy, out, down) => { const kx = lerp(hx, fx, 0.42) + out, ky = lerp(hy, fy, 0.5) - down; ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); return [kx, ky]; };
    const legs = far => {
      ctx.strokeStyle = col(far ? shiftL(legC, -8, 0) : legC, tint, legA * (far ? 0.6 : 1)); ctx.lineWidth = thin; ctx.beginPath();
      const knees = [];
      for (let i = 0; i < 3; i++) {
        const hx = HIPS[i] + (far ? 0.012 : 0), p = (((o.walk || 0) + BEATS[i] + (far ? 0.5 : 0)) % 1 + 1) % 1, st = (o.stride || 0) * 0.1;
        // on the ground for the first 70% of a step, then lifted forward
        const u = p < 0.7 ? 0.5 - p / 0.7 : -0.5 + (p - 0.7) / 0.3, up = p < 0.7 ? 0 : Math.sin((p - 0.7) / 0.3 * Math.PI) * 0.05 * (o.stride || 0);
        const gx = FEET[i] - jx + (far ? 0.03 : 0) + u * st, gy = ground - up - (far ? 0.012 : 0), tx = hx - 0.12 + i * 0.014, ty = hipY + 0.052 + 0.012 * Math.sin((o.fan || 0) * TAU + i);
        knees.push(leg(hx, hipY - 0.01, lerp(gx, tx, lift), lerp(gy, ty, lift), lerp(KNEE[i], 0.05, lift), lerp(0.036, 0, lift)));
      }
      ctx.stroke();
      if (sp.kneeC && !empty && !lod) { ctx.fillStyle = col(sp.kneeC, tint, 0.85 * solid); ctx.beginPath(); for (const [x, y] of knees) { ctx.moveTo(x + 0.009, y); ctx.arc(x, y, 0.009, 0, TAU); } ctx.fill(); }
      // two pairs of small forelegs that never stop picking things up
      ctx.strokeStyle = col(far && sp.handC === sp.legC ? shiftL(sp.handC, -8, 0) : empty ? legC : sp.handC, tint, (sp.handC === sp.legC || empty ? legA : 0.95) * (far ? 0.7 : 1)); ctx.lineWidth = thin * (sp.handC === sp.legC ? 0.9 : 1.15); ctx.beginPath();
      for (let i = 0; i < 2; i++) {
        const hx = 0.2 + i * 0.032, p = (o.pick || 0) * TAU + i * 2.2 + (far ? 3.6 : 0), k = 0.5 + 0.5 * Math.sin(p), busy = o.picking == null ? 1 : o.picking, e = k * busy;
        const gx = 0.27 + i * 0.03 + 0.02 * Math.cos(p * 0.31 + i), gy = lerp(ground - 0.004, hipY + 0.075, lift), mx = 0.262, my = S.h0 * 0.34;
        leg(hx, hipY - 0.012, lerp(gx, mx, e), lerp(gy, my, e), 0.016 + 0.03 * e, lerp(0.012, -0.05, e));
      }
      ctx.stroke();
    };
    const feelers = far => {
      ctx.strokeStyle = empty ? col([48, 18, 92], tint, 0.4) : col(sp.clearish ? shiftL(sp.clear, 8) : shiftL(sp.base, sp.baseKey === 'ink' ? 26 : 12, -12), tint, (far ? 0.5 : 0.8) * (1 - 0.3 * young)); ctx.lineWidth = hair; ctx.beginPath();
      const t = o.feel || 0, ax = SHELL - 0.012, ay = S.h0 * 0.06, back = lift;
      const a1 = (far ? 78 + 15 * Math.sin(t * 0.83 + 1) : 24 + 13 * Math.sin(t)) * RAD, bend = (far ? 62 : -38) * RAD, a = lerp(a1, (far ? 100 : -72) * RAD, back), e = lerp(a1 + bend, (far ? 160 : -156) * RAD, back), R = sp.feel;
      ctx.moveTo(ax, ay); ctx.bezierCurveTo(ax + Math.cos(a) * 0.2 * R, ay - Math.sin(a) * 0.2 * R, ax + Math.cos(lerp(a, e, 0.45)) * 0.46 * R, ay - Math.sin(lerp(a, e, 0.45)) * 0.46 * R, ax + Math.cos(e) * 0.8 * R, ay - Math.sin(e) * 0.8 * R);
      // the short pair, in a V
      const by = S.front.top + 0.03; for (const v of [0, 1]) { const q = (30 + v * 24 + (far ? 9 : 0) + 8 * Math.sin(t * 1.7 + v * 2 + (far ? 1 : 0))) * RAD, l = 0.2 - v * 0.05; ctx.moveTo(SHELL + 0.006, by); ctx.quadraticCurveTo(SHELL + 0.09, by - Math.sin(q) * 0.04, SHELL + 0.006 + Math.cos(q) * l, by - Math.sin(q) * l); }
      ctx.stroke();
    };
    const eye = (x, y, far) => {
      ctx.strokeStyle = col(legC, tint, legA); ctx.lineWidth = 0.02; ctx.beginPath(); ctx.moveTo(x - 0.03, y + 0.004); ctx.lineTo(x, y); ctx.stroke();
      const q = 0.026 * (1 + 0.45 * young); ctx.fillStyle = far ? '#1a1a1e' : '#07070a'; ctx.beginPath(); ctx.ellipse(x, y, q / Math.max(0.55, Math.abs(sx)), q, 0, 0, TAU); ctx.fill();
      if (!far) { ctx.fillStyle = `rgba(255,255,255,${(0.85 * (tint ? tint.l : 1)).toFixed(2)})`; ctx.beginPath(); ctx.arc(x + 0.006, y - 0.009, 0.0075, 0, TAU); ctx.fill(); }
    };

    const ex = SHELL + 0.012, ey = S.front.top + 0.047;
    feelers(true); if (!empty) eye(ex + 0.012, ey - 0.012, true); legs(true);
    // swimmerets under the tail, beating one after another
    const J = S.J;
    ctx.fillStyle = col(legC, tint, (empty ? 0.12 : 0.6) * (1 - 0.3 * young)); ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const p = J[i], n = J[i + 1], x = (p.bx + n.bx) / 2 + p.nx * 0.01, y = (p.by + n.by) / 2 + p.ny * 0.01, sw = Math.sin((o.fan || 0) * TAU - i * 0.85) * 0.62 * (o.fanning || 0), a = -(p.a + 0.42) + sw + Math.PI / 2, l = (0.088 - i * 0.006) * (1 + 0.15 * (o.fanning || 0)), w = 0.017;
      const qx = x + Math.cos(a) * l, qy = y + Math.sin(a) * l, vx = -Math.sin(a) * w, vy = Math.cos(a) * w;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x + (qx - x) * 0.5 + vx, y + (qy - y) * 0.5 + vy, qx, qy); ctx.quadraticCurveTo(x + (qx - x) * 0.5 - vx, y + (qy - y) * 0.5 - vy, x, y);
    }
    ctx.fill();
    if (o.eggs >= 0) {                                                  // a bunch of eggs held under the tail
      const late = C.smoothstep(0.45, 1, o.eggs), q = [sp.eggC[0], lerp(sp.eggC[1], 26, late), lerp(sp.eggC[2], 74, late)];
      ctx.fillStyle = col(q, tint, 0.95); ctx.beginPath(); const eyes = [];
      for (let i = 0; i < 17; i++) { const u = (i + 0.4) / 17 * 3.9, k = Math.floor(u), f = u - k, p = J[k], n = J[k + 1], down = 0.008 + 0.03 * ((i * 7) % 3), sway = Math.sin((o.fan || 0) * TAU - k) * 0.006 * (o.fanning || 0), x = lerp(p.bx, n.bx, f) - p.nx * down + sway, y = lerp(p.by, n.by, f) - p.ny * down; ctx.moveTo(x + 0.021, y); ctx.ellipse(x, y, 0.021, 0.018, 0, 0, TAU); eyes.push([x, y]); }
      ctx.fill();
      if (!lod) { ctx.strokeStyle = col(shiftL(q, -20), tint, 0.5); ctx.lineWidth = 0.004; ctx.stroke(); if (late > 0.4) { ctx.fillStyle = `rgba(20,16,20,${(0.8 * late).toFixed(2)})`; ctx.beginPath(); for (const [x, y] of eyes) { ctx.moveTo(x + 0.012, y + 0.004); ctx.arc(x + 0.007, y + 0.004, 0.0052, 0, TAU); } ctx.fill(); } }
    }
    // the tail fan
    const T = J[6], open = 0.5 + 0.5 * Math.max(0, o.curl || 0) + 0.2 * lift, ta = T.a - 6 * RAD;
    ctx.fillStyle = paint(sp.paint[8]); ctx.beginPath();
    lobe(ctx, T.x, T.y, ta + 0.42 * open, 0.128, 0.036); lobe(ctx, T.x, T.y, ta - 0.42 * open, 0.128, 0.036); ctx.fill();
    ctx.fillStyle = paint([shiftL(sp.paint[8][0], -5), sp.paint[8][1]]); ctx.beginPath(); lobe(ctx, T.x, T.y, ta, 0.118, 0.022); ctx.fill();
    if (!lod || empty) { ctx.strokeStyle = empty ? col([48, 18, 94], tint, 0.5) : col(shiftL(sp.paint[8][0], -22), tint, 0.45 * solid); ctx.lineWidth = 0.006; ctx.beginPath(); lobe(ctx, T.x, T.y, ta + 0.42 * open, 0.128, 0.036); lobe(ctx, T.x, T.y, ta - 0.42 * open, 0.128, 0.036); ctx.stroke(); }
    // six rings, the last first, each tucked under the one before it
    for (let i = 5; i >= 0; i--) {
      const p = sp.paint[i + 2]; ctx.fillStyle = paint(p); ctx.fill(S.rings[i]);
      if (!lod || empty) { ctx.strokeStyle = empty ? col([48, 18, 94], tint, 0.55) : col(shiftL(p[0], p[0][2] > 60 ? -34 : -16), tint, 0.5 * solid); ctx.lineWidth = 0.007; ctx.stroke(S.rings[i]); }
    }
    legs(false);
    ctx.fillStyle = paint(sp.paint[1]); ctx.fill(S.shell);
    if (!empty) {
      ctx.save(); ctx.clip(S.shell);
      if (sp.paint[0] !== sp.paint[1]) { ctx.fillStyle = paint(sp.paint[0]); ctx.fill(S.brow); }
      // what shows through: the stomach, and eggs ripening on a female's back
      const seen = sp.clearish || sp.paint[1][1] < 0.5 || sp.paint[0][1] < 0.5 ? 1 : young * 0.8;
      if (seen) { ctx.fillStyle = col([24, 42, 24], tint, 0.6 * seen); ctx.beginPath(); ctx.ellipse(0.185, -S.h0 * 0.12, 0.05, S.h0 * 0.22, -0.2, 0, TAU); ctx.fill(); }
      if (o.saddle > 0.05) { ctx.fillStyle = col(shiftL(sp.eggC, sp.base[2] < 40 ? 12 : 0), tint, 0.85 * Math.min(1, o.saddle)); ctx.beginPath(); ctx.ellipse(0.045, -S.h0 * 0.4, 0.075 * (0.4 + 0.6 * o.saddle), S.h0 * 0.2, 0.05, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    if (!empty && len > 30) {                                           // light from above
      const g = ctx.createLinearGradient(0, -S.h0 * 0.6, 0, S.h0 * 0.75), l = tint ? tint.l : 1;
      g.addColorStop(0, `rgba(255,255,255,${(0.16 * l).toFixed(3)})`); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(0,0,20,0)'); g.addColorStop(1, 'rgba(0,0,20,0.3)');
      ctx.fillStyle = g; ctx.fill(S.all);
    }
    // the pattern
    if (!empty) {
      if (sp.clearish || young > 0.4) { ctx.strokeStyle = col([26, 46, 22], tint, 0.42); ctx.lineWidth = 0.013; ctx.stroke(S.gut); }
      if (sp.pattern === 'tiger') {
        ctx.strokeStyle = col(sp.other, tint, 0.82 * solid); ctx.lineWidth = Math.max(0.013, 0.7 * px); ctx.beginPath();
        for (let i = 1; i <= 6; i++) { const a = S.mark([i, 0.62, 0.02]), b = S.mark([i, 0.42, 0.95]); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo((a[0] + b[0]) / 2 + 0.012, (a[1] + b[1]) / 2, b[0], b[1]); }
        for (const u of [0.12, 0.42, 0.72]) { const a = S.mark([0, u, 0.1]), b = S.mark([0, u + 0.14, 0.85]); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(a[0] - 0.012, (a[1] + b[1]) / 2, b[0], b[1]); }
        ctx.stroke();
      }
      if (sp.marks.length && !(lod && sp.pattern === 'dots' && len < 20)) {
        ctx.fillStyle = col(sp.other, tint, (sp.pattern === 'star' ? 0.95 : 0.8) * solid); ctx.beginPath();
        for (const m of sp.marks) { const [x, y] = S.mark(m), q = Math.max(m[3], (sp.pattern === 'star' ? 0.75 : 0.5) * px); ctx.moveTo(x + q, y); ctx.ellipse(x, y, q * (sp.pattern === 'dots' && m[0] ? 1.7 : 1), q, 0, 0, TAU); }
        ctx.fill();
      }
      if (sp.pattern === 'line') { ctx.strokeStyle = col(sp.other, tint, 0.85 * solid); ctx.lineWidth = Math.max(0.026, 1 * px); ctx.stroke(S.back); }
      else { ctx.strokeStyle = `rgba(255,255,255,${(0.32 * (tint ? tint.l : 1) * (sp.baseKey === 'ink' ? 0.7 : 1)).toFixed(2)})`; ctx.lineWidth = 0.016; ctx.stroke(S.shine); }
    }
    ctx.strokeStyle = empty ? col([48, 18, 94], tint, 0.6) : col(shiftL(sp.paint[1][0], sp.paint[1][0][2] > 60 ? -34 : -18), tint, 0.55 * solid); ctx.lineWidth = lod ? 0.6 * px : 0.008; ctx.stroke(S.shell);
    if (!empty) eye(ex, ey, false);
    feelers(false);
    ctx.restore();
  }

  // one alone, for the panel
  function portrait(cv, sp, opts) {
    opts = opts || {};
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d'), len = Math.min(w * 0.68, h * 1.75);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    draw(ctx, sp, { x: w / 2 + len * 0.08, y: h * 0.78, len, yaw: 0, pick: 0.32, feel: 0.4, fan: 0.2, fanning: 0.4, walk: 0.2, stride: 0.6, male: !!opts.male, young: opts.young || 0, eggs: opts.eggs == null ? -1 : opts.eggs, saddle: opts.saddle || 0, soft: opts.soft || 0, tint: opts.tint });
  }

  window.Shrimp = { F, STAND, makeSpecies, draw, portrait, shape };
})();
