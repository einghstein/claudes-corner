/* Snails — freshwater snails made from a seed word. A shell is a tube that winds round an axis and widens by the
   same share with every turn, so four numbers and the shape of its mouth are nearly all there is to it. The pattern
   is written the way a real one is: only the lip of the shell grows, so each line of pigment is what the row of
   cells along it was doing at the time. Shells are drawn as solids, from whichever side one looks at them; the soft
   part is drawn over or under that with ordinary strokes. Exposes window.Snail. */
(function () {
  'use strict';
  const C = window.Corner, FI = window.Fish, TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = C.lerp;

  // ------------------------------------------------------------------ kinds
  // W: how many times wider after a full turn. T: how fast it slides down its axis (0: a flat coil). k: how fat the
  // tube is for its distance from the axis. mouth: [out from the axis, along it, tilt] of the opening. up: where the
  // tip points in the snail's own frame (x ahead, y up, z to its right). spin: how far round the axis the mouth sits.
  const F0 = { crawls: true, glides: true, bottom: true, load: 0.1, life: [90, 150] };
  const FAMS = {
    ramshorn: { w: 3, noun: 'ramshorn', L: [2.0, 2.7], group: [4, 6], breed: 'jelly', ends: ['orbis', 'orbella', 'orbula', 'helisoma', 'gyrus'],
      W: [2.05, 2.5], T: [0.02, 0.12], k: [0.41, 0.46], mouth: [1, 1.12, 0], turns: 4.4, up: [-0.06, 0.2, 1], spin: 38, at: [0.12, 0.2, 0], gloss: 0.5,
      foot: [0.52, 0.42, 0.15], head: 0.105, neck: 0.2, horns: 0.36 },
    nerite: { w: 3, noun: 'nerite', L: [2.0, 2.7], group: [2, 4], breed: 'sea', ends: ['neritina', 'neritella', 'nerita', 'theodoxa', 'clithonia'],
      W: [3.4, 4.6], T: [0.42, 0.62], k: [0.86, 0.95], mouth: [1.02, 0.94, 10], turns: 3.2, up: [-0.74, 0.3, 0.6], spin: 0, at: [0.06, 0.12, 0.02], gloss: 0.8,
      foot: [0.4, 0.42, 0.24], head: 0.1, neck: 0.12, horns: 0.3 },
    apple: { w: 2.2, noun: 'apple snail', L: [3.4, 4.6], group: [1, 2], breed: 'air', ends: ['pomacella', 'ampullaria', 'pomella', 'asolene', 'marisa'],
      W: [2.5, 3.0], T: [0.8, 1.05], k: [0.7, 0.78], mouth: [0.92, 1.16, -8], turns: 4.4, up: [-0.62, 0.5, 0.62], spin: 4, at: [0.1, 0.25, 0], gloss: 0.65,
      foot: [0.62, 0.52, 0.22], head: 0.13, neck: 0.22, horns: 0.62 },
    trumpet: { w: 1.8, noun: 'trumpet snail', L: [2.4, 3.4], group: [5, 8], breed: 'live', ends: ['melania', 'thiara', 'melanella', 'tarebia', 'cerithia'],
      W: [1.32, 1.46], T: [3.1, 4.2], k: [0.52, 0.58], mouth: [0.98, 1.2, 14], turns: 9.5, up: [-0.94, 0.3, 0.16], spin: 52, at: [0.04, 0.11, 0], gloss: 0.35,
      foot: [0.25, 0.22, 0.12], head: 0.07, neck: 0.1, horns: 0.22 },
  };
  const FAM_LIST = Object.keys(FAMS);

  // [hue lo, hi, saturation lo, hi, lightness lo, hi]
  const HUES = {
    ruby: [2, 12, 58, 74, 38, 46], rose: [346, 358, 42, 58, 62, 70], slate: [206, 222, 16, 28, 44, 54], umber: [24, 34, 36, 50, 26, 34], sand: [36, 44, 38, 52, 60, 70],
    gold: [42, 50, 74, 90, 54, 62], ivory: [40, 48, 34, 50, 84, 90], olive: [48, 62, 26, 40, 34, 43], amber: [28, 38, 70, 84, 48, 56], ink: [24, 40, 16, 30, 11, 16], rust: [12, 22, 54, 68, 30, 38], moss: [84, 110, 24, 36, 34, 42],
  };
  // [shell, pigment, pattern] by kind, as [colours…], [colours…], { pattern: weight }
  const LOOKS = {
    ramshorn: [[['ruby', 'rose', 'slate', 'umber', 'amber', 'ivory'], ['umber', 'ink', 'rust'], { plain: 3, spots: 1.6, bands: 0.7 }]],
    nerite: [[['gold', 'olive', 'sand', 'amber', 'ivory'], ['ink', 'ink', 'rust'], { stripes: 2.4, zigzag: 2.6, tents: 1.5, dashes: 1.2 }]],
    apple: [[['gold', 'ivory', 'slate', 'umber', 'olive', 'rose'], ['umber', 'rust', 'ink'], { plain: 2, bands: 3 }]],
    trumpet: [[['sand', 'olive', 'umber', 'ivory'], ['rust', 'umber'], { flecks: 3, bands: 1, plain: 0.8 }]],
  };
  const SKIN = { ramshorn: [[12, 44, 30], [18, 20, 20], [22, 34, 44]], nerite: [[44, 26, 34], [30, 10, 18], [60, 20, 46]], apple: [[40, 44, 66], [34, 18, 26], [30, 50, 50]], trumpet: [[34, 16, 36], [220, 8, 26]] };
  const WORD = { ruby: ['ruby', 'cherry'], rose: ['pink', 'rosy'], slate: ['blue', 'slate'], umber: ['chestnut', 'brown'], sand: ['sandy', 'honey'], gold: ['golden', 'lemon'], ivory: ['ivory', 'pearl'], olive: ['olive', 'mossy'], amber: ['amber', 'copper'] };
  const MARK = { stripes: ['zebra', 'striped'], zigzag: ['zigzag', 'lightning'], tents: ['tented', 'netted'], dashes: ['dashed', 'stitched'], spots: ['leopard', 'spotted'], bands: ['ringed', 'banded'], flecks: ['freckled', 'flecked'] };
  const LATIN = { stripes: 'zebrina', zigzag: 'fulgurans', tents: 'reticulata', dashes: 'interrupta', spots: 'pardalis', bands: 'cincta', flecks: 'conspersa' };
  const HUE_LATIN = { ruby: 'rubra', rose: 'rosea', slate: 'caesia', umber: 'fusca', sand: 'arenaria', gold: 'aurea', ivory: 'eburnea', olive: 'olivacea', amber: 'succinea' };

  const FAMILY = {};
  for (const k of FAM_LIST) FAMILY[k] = Object.assign({}, F0, { breed: FAMS[k].breed, L: FAMS[k].L, group: FAMS[k].group, ends: FAMS[k].ends });

  function makeSpecies(seed, family) {
    const r = C.rng('snail:' + seed), hue = k => { const c = FI.pickRange(r, HUES[k]); c[0] = (c[0] + 360) % 360; return c; };
    const kind = FAMS[family] ? family : r.weighted(FAM_LIST, FAM_LIST.map(k => FAMS[k].w)), K = FAMS[kind], F = FAMILY[kind], sp = { seed: String(seed), family: 'snail', kind, F };
    const f = (a, b) => r.float(a, b), of = a => f(a[0], a[1]);
    sp.L = of(K.L); sp.D = 0.6;
    sp.W = of(K.W); sp.T = of(K.T); sp.k = of(K.k); sp.mouth = K.mouth.slice(); sp.turns = K.turns; sp.up = K.up; sp.spin = K.spin + f(-5, 5); sp.at = K.at; sp.gloss = K.gloss * f(0.7, 1.2);
    sp.foot = K.foot; sp.head = K.head; sp.neck = K.neck; sp.horns = K.horns * f(0.85, 1.2);
    // raised lines across the tube, and knobs or thorns along its shoulder
    sp.ribs = kind === 'trumpet' ? r.pick([0, 0.05, 0.09]) : 0; sp.ribN = r.int(13, 19);
    sp.thorns = kind === 'nerite' && r.chance(0.28) ? f(0.32, 0.5) : 0; sp.thornN = r.int(5, 7);
    const [bases, inks, pats] = r.pick(LOOKS[kind]);
    sp.baseKey = r.pick(bases); sp.base = hue(sp.baseKey); sp.pattern = r.weighted(Object.keys(pats), Object.values(pats));
    sp.inkKey = r.pick(inks.filter(k => k !== sp.baseKey)); sp.ink = hue(sp.inkKey);
    if (sp.pattern !== 'plain' && sp.baseKey === 'umber') { sp.baseKey = 'sand'; sp.base = hue('sand'); }                  // dark on dark would be wasted
    sp.rule = rule(r, sp.pattern);
    sp.skin = r.pick(SKIN[kind]).slice(); sp.skin[0] += f(-5, 5); sp.skin[2] += f(-4, 4); sp.speck = r.chance(0.6) ? FI.shiftL(sp.skin, sp.skin[2] > 45 ? -18 : 24, 10) : null;
    sp.sole = FI.shiftL(sp.skin, (74 - sp.skin[2]) * 0.62, -8);
    sp.group = r.int(K.group[0], K.group[1]); sp.life = r.int(F.life[0], F.life[1]);
    sp.school = 0; sp.zone = 0; sp.speed = 0.2; sp.eatsFry = 0; sp.nocturnal = kind === 'trumpet';                        // for the fish's arithmetic
    sp.genus = FI.genusName(r, F);
    const thorny = sp.thorns ? 'thorny ' : '', c = r.pick(WORD[sp.baseKey]);
    sp.common = thorny + (sp.pattern === 'plain' ? c : sp.pattern === 'bands' || r.chance(0.4) ? `${r.pick(MARK[sp.pattern])} ${c}` : r.pick(MARK[sp.pattern])) + ' ' + K.noun;
    sp.common = sp.common.charAt(0).toUpperCase() + sp.common.slice(1);
    sp.epithet = sp.thorns ? 'spinosa' : sp.pattern === 'plain' ? HUE_LATIN[sp.baseKey] : LATIN[sp.pattern];
    return sp;
  }

  // ------------------------------------------------------------------ the pattern
  // One row of cells sits along the lip. A cell makes pigment, then has to rest; it fires by itself when its own clock
  // runs out, or as soon as a neighbour has fired. Every row of the picture is one step of that, kept in the shell.
  const CELLS = 56, ROWS = 96;                                            // cells round the tube; steps in a turn
  function rule(r, p) {
    const f = (a, b) => r.float(a, b), base = { seed: r.int(1, 1e9), clock: 1e9, jitter: 0, reach: 0, on: 3, rest: 4, spark: 0, bands: null, keep: 0 };
    if (p === 'stripes') return Object.assign(base, { clock: r.int(9, 15), jitter: 0.35, reach: 3, on: r.int(4, 6), rest: 3 });
    if (p === 'zigzag') return Object.assign(base, { clock: r.int(14, 20), jitter: 2.4, reach: 1, on: r.int(4, 6), rest: 4 });
    if (p === 'tents') return Object.assign(base, { clock: 60, jitter: 9, reach: 1, on: 2, rest: 5, spark: 0.006, keep: 1 });
    if (p === 'dashes') return Object.assign(base, { clock: r.int(8, 11), jitter: 0.3, reach: 2, on: 4, rest: 3, bands: comb(r, r.int(5, 8), 0.62) });
    if (p === 'spots') return Object.assign(base, { clock: r.int(13, 18), jitter: 0, reach: 0, on: 7, rest: 3, blocks: r.int(4, 6) });
    if (p === 'flecks') return Object.assign(base, { spark: 0.012, on: r.int(5, 9), rest: 8, reach: 0, wide: 1 });
    if (p === 'bands') return Object.assign(base, { solid: comb(r, r.int(2, 5), f(0.18, 0.4)) });
    return base;
  }
  // n strips round the tube, each taking `share` of its place
  function comb(r, n, share) { const off = r(), m = []; for (let j = 0; j < CELLS; j++) { const u = ((j / CELLS) * n + off) % 1; m.push(u < share ? 1 : 0); } return m; }
  function soften(A, n) {
    const B = new Float32Array(A.length), at = (i, j) => A[Math.min(n - 1, Math.max(0, i)) * CELLS + (j + CELLS) % CELLS];
    for (let i = 0; i < n; i++) for (let j = 0; j < CELLS; j++) { const v = (at(i, j) * 4 + (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) * 2 + at(i - 1, j - 1) + at(i - 1, j + 1) + at(i + 1, j - 1) + at(i + 1, j + 1)) / 16; B[i * CELLS + j] = C.smoothstep(0.22, 0.78, v); }
    return B;
  }
  function writePattern(sp) {
    const n = Math.ceil(sp.turns * ROWS) + 2, A = new Float32Array(n * CELLS), q = sp.rule, r = C.rng('lip:' + q.seed);
    const since = new Float32Array(CELLS), next = new Float32Array(CELLS), lead = new Float32Array(CELLS), wide = Array.from({ length: 8 }, () => 0.7 + 0.5 * r());
    for (let j = 0; j < CELLS; j++) { lead[j] = q.jitter * (r() - 0.5) * 2; since[j] = q.blocks ? (Math.floor(j / CELLS * q.blocks) % 2) * q.clock / 2 + Math.floor(j / CELLS * q.blocks) * 0.7 : 0; }
    for (let k = 0; k < 2; k++) { const s = Float32Array.from(lead); for (let j = 0; j < CELLS; j++) lead[j] = (s[(j + CELLS - 1) % CELLS] + s[j] * 2 + s[(j + 1) % CELLS]) / 4; }
    let kept = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < CELLS; j++) {
        let fire = since[j] >= q.clock + lead[j] || (q.spark && since[j] > q.on + q.rest && r() < q.spark);
        if (!fire && q.reach && since[j] > q.on + q.rest) for (let d = 1; d <= q.reach && !fire; d++) fire = since[(j + d) % CELLS] < 1 || since[(j + CELLS - d) % CELLS] < 1;
        next[j] = fire ? 0 : since[j] + 1;
      }
      if (q.wide) for (let j = 0; j < CELLS; j++) if (next[j] === 0 && since[j] > 0) { next[(j + 1) % CELLS] = Math.min(next[(j + 1) % CELLS], 0.5); }
      since.set(next);
      for (let j = 0; j < CELLS; j++) {
        let v = since[j] < q.on ? 1 : 0;
        if (q.keep) v = since[j] < q.on || (since[j] > 16 && since[j] < 34 + 10 * Math.sin(j)) ? 1 : 0;
        if (q.blocks) { const b = j / CELLS * q.blocks, w = wide[Math.floor(b)], u = (b % 1 - 0.5) / (0.42 * w), t = (since[j] - q.on * 0.5 * w) / (q.on * 0.55 * w); v = u * u + t * t < 1 ? 1 : 0; if (since[j] < 1 && u * u < 1) wide[Math.floor(b)] = 0.7 + 0.5 * r(); }      // a patch of cells each, and never twice the same
        if (q.bands && !q.bands[j]) v = 0;
        if (q.solid) v = q.solid[j];
        A[i * CELLS + j] = v;
      }
      kept++;
    }
    return { A: soften(A, n), n };
  }

  // ------------------------------------------------------------------ the shell as a solid
  const norm = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const solids = new WeakMap();
  function solid(sp, small) {
    let both = solids.get(sp); if (!both) solids.set(sp, both = {}); let S = both[small ? 1 : 0]; if (S) return S;
    const turn = small ? 26 : 44;                                          // steps in a turn
    // Three directions at the lip: A along the axis to the tip, E from the axis to the middle of the mouth, D the way it grows.
    const A = norm(sp.up), down = [0, -1, 0], d = dot(down, A), D0 = norm([down[0] - A[0] * d, down[1] - A[1] * d, down[2] - A[2] * d]), E0 = cross(A, D0), s = sp.spin * RAD;
    const E = E0.map((v, i) => v * Math.cos(s) + D0[i] * Math.sin(s)), D = D0.map((v, i) => v * Math.cos(s) - E0[i] * Math.sin(s));
    const M = small ? 16 : 28, step = TAU / turn, last = Math.min(sp.turns, Math.log(small ? 0.035 : 0.018) / -Math.log(sp.W)), rows = Math.round(last * turn) + 1, V = new Float32Array(rows * M * 3), [ma, mb, tilt] = sp.mouth, ct = Math.cos(tilt * RAD), st = Math.sin(tilt * RAD);
    for (let i = 0; i < rows; i++) {
      const psi = i * step, R = Math.pow(sp.W, -psi / TAU), flare = 1 + 0.05 * Math.exp(-psi * 5), c = Math.cos(psi), z = Math.sin(psi);
      for (let j = 0; j < M; j++) {
        const phi = j / M * TAU; let k = sp.k * R * flare;
        if (sp.ribs) k *= 1 + sp.ribs * Math.pow(0.5 + 0.5 * Math.cos(psi * sp.ribN), 2);
        if (sp.thorns) k *= 1 + sp.thorns * Math.pow(Math.max(0, Math.cos(phi - 0.75)), 10) * Math.pow(0.5 + 0.5 * Math.cos(psi * sp.thornN + 0.5), 7);
        const x = ma * Math.cos(phi), y = mb * Math.sin(phi), u = R + k * (x * ct - y * st), v = k * (x * st + y * ct) + sp.T * (1 - R);
        for (let a = 0; a < 3; a++) V[(i * M + j) * 3 + a] = u * (c * E[a] - z * D[a]) + v * A[a];
      }
    }
    // as long as 1, with the mouth over the foot and nothing under the ground
    let far = 0; const box = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]];
    for (let i = 0; i < V.length; i++) { const b = box[i % 3]; if (V[i] < b[0]) b[0] = V[i]; if (V[i] > b[1]) b[1] = V[i]; }
    const mid = box.map(b => (b[0] + b[1]) / 2);
    for (let i = 0; i < V.length; i += 3) far = Math.max(far, Math.hypot(V[i] - mid[0], V[i + 1] - mid[1], V[i + 2] - mid[2]));
    const g = 0.5 / far; let low = 1e9;
    for (let i = 0; i < V.length; i++) { const a = i % 3; V[i] = (V[i] - E[a]) * g + sp.at[a]; if (a === 1) low = Math.min(low, V[i]); }
    const lift = Math.max(0, 0.03 - low); for (let i = 1; i < V.length; i += 3) V[i] += lift;
    const N = new Float32Array(V.length);
    for (let i = 0; i < rows; i++) for (let j = 0; j < M; j++) {
      const a = Math.max(0, i - 1) * M + j, b = Math.min(rows - 1, i + 1) * M + j, p = i * M + (j + M - 1) % M, q = i * M + (j + 1) % M, at = (i * M + j) * 3, e = [], f = [];
      for (let k = 0; k < 3; k++) { e.push(V[b * 3 + k] - V[a * 3 + k]); f.push(V[q * 3 + k] - V[p * 3 + k]); }
      const n = norm(cross(e, f)); for (let k = 0; k < 3; k++) N[at + k] = n[k];
    }
    // the middle of the mouth, and which way it faces
    const lip = [0, 1, 2].map(a => { let t = 0; for (let j = 0; j < M; j++) t += V[j * 3 + a]; return t / M; });
    const c = [mid[0], mid[1], mid[2]].map((m, a) => (m - E[a]) * g + sp.at[a] + (a === 1 ? lift : 0));
    const other = both[small ? 0 : 1];
    return both[small ? 1 : 0] = { V, N, rows, M, turn, lip, face: D, mid: c, r: 0.52, pat: other ? other.pat : writePattern(sp), suture: Math.atan2(sp.T * (1 - 1 / sp.W), -(1 - 1 / sp.W)) };
  }

  // ------------------------------------------------------------------ drawing a shell from any side
  // `view` holds three rows: the snail's own axes seen from outside, as (right, up, towards us). Gives a small picture with
  // the middle of the shell in its middle; tint mixes in the water between.
  const LIGHT = norm([-0.34, 0.8, 0.5]);
  let zbuf = new Float32Array(0), cbuf = new Float32Array(0);
  function paintShell(sp, view, size, o) {
    o = o || {}; const S = solid(sp, size < 90), { V, N, rows, M, pat, turn } = S, spun = o.spun || 0, cs = Math.cos(spun), sn = Math.sin(spun), light = [LIGHT[0] * cs + LIGHT[1] * sn, LIGHT[1] * cs - LIGHT[0] * sn, LIGHT[2]], half2 = norm([light[0], light[1], light[2] + 1]);
    const big = size * 2, half = big / 2, sc = big / (2 * S.r * 1.03), nv = rows * M;
    if (zbuf.length < big * big) { zbuf = new Float32Array(big * big); cbuf = new Float32Array(big * big * 4); }
    zbuf.fill(-1e9, 0, big * big); cbuf.fill(0, 0, big * big * 4);
    const P = new Float32Array(nv * 3), Q = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const x = V[i * 3] - S.mid[0], y = V[i * 3 + 1] - S.mid[1], z = V[i * 3 + 2] - S.mid[2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2];
      P[i * 3] = half + (view[0] * x + view[1] * y + view[2] * z) * sc; P[i * 3 + 1] = half - (view[3] * x + view[4] * y + view[5] * z) * sc; P[i * 3 + 2] = view[6] * x + view[7] * y + view[8] * z;
      Q[i * 3] = view[0] * a + view[1] * b + view[2] * c; Q[i * 3 + 1] = view[3] * a + view[4] * b + view[5] * c; Q[i * 3 + 2] = view[6] * a + view[7] * b + view[8] * c;
    }
    const base = FI.hslRgb(sp.base[0], sp.base[1], sp.base[2]), ink = FI.hslRgb(sp.ink[0], sp.ink[1], sp.ink[2]), pearl = [214, 206, 196], horn = [116, 78, 46], w = o.tint ? o.tint.w : [0, 0, 0], fog = o.tint ? o.tint.f : 0, lum = o.tint ? o.tint.l : 1, old = Math.max(6, rows * 0.7), deep = turn * 0.3;
    // one corner of a triangle: x, y, depth, normal, how far along the tube, how far round it
    const tri = (a, b, c, ua, ub, uc, va, vb, vc, cap) => {
      const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6 || ua > deep && !cap && Q[a * 3 + 2] < 0 && Q[b * 3 + 2] < 0 && Q[c * 3 + 2] < 0) return;      // turned away, and too far in to be seen through the mouth
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(big - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(big - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, wb = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area, wc = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area, wa = 1 - wb - wc;
        if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
        const z = wa * P[a * 3 + 2] + wb * P[b * 3 + 2] + wc * P[c * 3 + 2], at = y * big + x; if (z <= zbuf[at]) continue; zbuf[at] = z;
        let nx = wa * Q[a * 3] + wb * Q[b * 3] + wc * Q[c * 3], ny = wa * Q[a * 3 + 1] + wb * Q[b * 3 + 1] + wc * Q[c * 3 + 1], nz = wa * Q[a * 3 + 2] + wb * Q[b * 3 + 2] + wc * Q[c * 3 + 2]; const nn = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nn; ny /= nn; nz /= nn;
        const u = wa * ua + wb * ub + wc * uc, v = wa * va + wb * vb + wc * vc; let r, g, bl, shine = 0, shade;
        if (cap) { const e = Math.min(1, u); r = horn[0]; g = horn[1]; bl = horn[2]; shade = (0.75 + 0.25 * Math.abs(nz)) * (0.86 + 0.14 * Math.cos(e * 30)); }
        else if (nz < 0) { r = pearl[0]; g = pearl[1]; bl = pearl[2]; shade = 0.2 + 0.62 * Math.exp(-u * 8.8 / turn); }                 // looking into the tube
        else {
          // pigment, softened a little; faint lines where growth paused; older turns paler and worn at the tip
          const row = Math.min(pat.n - 2, Math.max(0, pat.n - 2 - u * ROWS / turn)), i0 = Math.floor(row), fr = row - i0, col = ((v % 1) + 1) % 1 * CELLS, j0 = Math.floor(col) % CELLS, j1 = (j0 + 1) % CELLS, fc = col - Math.floor(col), A = pat.A;
          const p = (A[i0 * CELLS + j0] * (1 - fc) + A[i0 * CELLS + j1] * fc) * (1 - fr) + (A[(i0 + 1) * CELLS + j0] * (1 - fc) + A[(i0 + 1) * CELLS + j1] * fc) * fr, line = 1 - 0.07 * Math.pow(0.5 + 0.5 * Math.sin(u * 84 / turn + Math.sin(u * 28 / turn) * 2), 3), worn = Math.min(1, Math.max(0, (u - old) / (rows - old))) * 0.35, k = p * (1 - worn);
          r = base[0] + (ink[0] - base[0]) * k; g = base[1] + (ink[1] - base[1]) * k; bl = base[2] + (ink[2] - base[2]) * k; r += (205 - r) * worn; g += (196 - g) * worn; bl += (180 - bl) * worn;
          const dl = nx * light[0] + ny * light[1] + nz * light[2], crease = Math.max(0, Math.cos(v * TAU - S.suture));
          shade = (0.42 + 0.72 * Math.max(0, dl * 0.8 + 0.2)) * line * (1 - 0.38 * crease * crease * crease);
          const h = Math.max(0, nx * half2[0] + ny * half2[1] + nz * half2[2]); shine = sp.gloss * 105 * Math.pow(h, 38);
        }
        r = r * shade + shine; g = g * shade + shine; bl = bl * shade + shine; const q = at * 4;
        cbuf[q] = (r + (w[0] - r) * fog) * lum; cbuf[q + 1] = (g + (w[1] - g) * fog) * lum; cbuf[q + 2] = (bl + (w[2] - bl) * fog) * lum; cbuf[q + 3] = 1;
      }
    };
    for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < M; j++) { const k = (j + 1) % M, a = i * M + j, b = i * M + k, c = (i + 1) * M + j, d = (i + 1) * M + k, v0 = j / M, v1 = (j + 1) / M; tri(a, b, c, i, i, i + 1, v0, v1, v0); tri(b, d, c, i, i + 1, i + 1, v1, v1, v0); }
    if (o.shut) {                                                     // the lid it closes behind itself, a little way in
      const at = 1, c = nv - 1; let x = 0, y = 0, z = 0; for (let j = 0; j < M; j++) { x += P[(at * M + j) * 3]; y += P[(at * M + j) * 3 + 1]; z += P[(at * M + j) * 3 + 2]; } const keep = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]]; P[c * 3] = x / M; P[c * 3 + 1] = y / M; P[c * 3 + 2] = z / M;
      for (let j = 0; j < M; j++) tri(c, at * M + j, at * M + (j + 1) % M, 0, 1, 1, 0, 0, 0, true); P.set(keep, c * 3);
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), im = g.createImageData(size, size), O = im.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let r = 0, gg = 0, b = 0, a = 0; for (let k = 0; k < 4; k++) { const q = ((y * 2 + (k >> 1)) * big + x * 2 + (k & 1)) * 4; r += cbuf[q]; gg += cbuf[q + 1]; b += cbuf[q + 2]; a += cbuf[q + 3]; } if (!a) continue; const q = (y * size + x) * 4; O[q] = r / a; O[q + 1] = gg / a; O[q + 2] = b / a; O[q + 3] = a * 63.75; }
    g.putImageData(im, 0, 0);
    return cv;
  }

  // Pictures of shells are kept: one for every seven degrees or so that a snail turns. Turning it in the plane of the picture
  // only needs a new one now and then, because the light should keep coming from above.
  const STEP = 7.5 * RAD, SPIN = 22.5 * RAD, kept = new WeakMap(), last = new WeakMap(); let painted = 0, paintedAt = 0;
  function picture(sp, view, px, o) {
    const lon = Math.round(Math.atan2(view[6], view[8]) / STEP), lat = Math.round(Math.asin(C.clamp(view[7], -1, 1)) / STEP), a = lon * STEP, b = lat * STEP, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const v = [ca, 0, -sa, -sa * sb, cb, -ca * sb, sa * cb, sb, ca * cb], dotR = (i, j) => view[i * 3] * v[j * 3] + view[i * 3 + 1] * v[j * 3 + 1] + view[i * 3 + 2] * v[j * 3 + 2], turn = Math.atan2(dotR(1, 0), dotR(0, 0)), q = Math.round(turn / SPIN);
    const size = Math.max(12, Math.ceil(px / 12) * 12), fog = o.tint ? Math.round(o.tint.f * 12) : 0, lum = o.tint ? Math.round(o.tint.l * 12) : 12, key = [lon, lat, q, size, fog, lum, o.shut ? 1 : 0].join();
    let m = kept.get(sp); if (!m) kept.set(sp, m = new Map()); let cv = m.get(key);
    if (!cv && o.who && last.has(o.who) && performance.now() - paintedAt < 14) return { cv: last.get(o.who), turn };      // one at a time: the last one will do for another moment
    if (!cv) { cv = paintShell(sp, v, size, { shut: o.shut, spun: q * SPIN, tint: o.tint && { w: o.tint.w, f: fog / 12, l: lum / 12 } }); painted++; paintedAt = performance.now(); if (m.size > 180) m.delete(m.keys().next().value); } else m.delete(key);
    m.set(key, cv); if (o.who) last.set(o.who, cv);
    return { cv, turn };
  }

  // ------------------------------------------------------------------ the whole animal
  // o: x, y on the screen of the ground under the middle of its foot; len, the length of its shell; view, as above; out: 0 all inside,
  // 1 crawling; walk: how far it has come, in its own lengths; feel: what the feelers are at; bend: which way it is turning;
  // bite: 0 to 1, the mouth; pipe: the breathing pipe of an apple snail, 0 to 1; empty: only the shell, with nobody in it; who: whose picture it is.
  function draw(ctx, sp, o) {
    const S = solid(sp, true), len = o.len, view = o.view, tint = o.tint, out = o.out == null ? 1 : o.out, bend = o.bend || 0, feel = o.feel || 0, walk = o.walk || 0, [fore, aft, wide] = sp.foot;
    const X = (x, y, z) => o.x + (view[0] * x + view[1] * y + view[2] * (z + bend * x * x)) * len, Y = (x, y, z) => o.y - (view[3] * x + view[4] * y + view[5] * (z + bend * x * x)) * len, near = (x, y, z) => view[6] * x + view[7] * y + view[8] * z;
    const col = (c, a) => FI.col(c, tint, a), under = view[7] < -0.2, alpha = o.alpha == null ? 1 : o.alpha;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const shell = () => {
      const k = ctx.getTransform(), px = 2 * S.r * 1.03 * len, P = picture(sp, view, px * Math.hypot(k.a, k.b), { tint, who: o.who, shut: out < 0.06 && !o.empty }), cx = X0(S.mid), cy = Y0(S.mid);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-P.turn); ctx.drawImage(P.cv, -px / 2, -px / 2, px, px); ctx.restore();
    };
    const X0 = p => o.x + (view[0] * p[0] + view[1] * p[1] + view[2] * p[2]) * len, Y0 = p => o.y - (view[3] * p[0] + view[4] * p[1] + view[5] * p[2]) * len;
    // pulled in, everything goes towards the mouth of the shell
    const lx = S.lip[0], ly = S.lip[1], lz = S.lip[2], inX = x => lerp(lx, x, out), inY = y => lerp(ly, y, Math.sqrt(out)), inZ = z => lerp(lz, z, out);
    const body = () => {
      if (out < 0.06) return;
      const at = t => { const w = Math.pow(t, 0.5) * Math.pow(Math.max(0, 1 - t), 0.24) * 1.2 * wide * (0.45 + 0.55 * out); return [lerp(-aft, fore, t), w]; }, N = 9, rim = [];
      for (let i = 0; i <= N; i++) { const [x, w] = at(i / N); rim.push([x, w], [x, -w]); }
      // the foot, as thick as a slice: the outline of its upper and lower edge together
      const pts = []; for (const [x, w] of rim) { pts.push([X(inX(x), 0, inZ(w)), Y(inX(x), 0, inZ(w))]); const h = 0.05 + 0.5 * wide * (0.35 + 0.65 * Math.max(0, 1 - Math.abs(x - 0.12) * 1.7)); pts.push([X(inX(x * 0.94), inY(h), inZ(w * 0.62)), Y(inX(x * 0.94), inY(h), inZ(w * 0.62))]); }
      const H = hull(pts), hx = inX(fore + sp.head * 0.55), hy = inY(sp.head * 0.95), hz = inZ(0), r = sp.head * len * (0.5 + 0.5 * out), nx = inX(fore * 0.45), ny = inY(sp.head * 0.9);
      const ends = [];
      for (const side of [1, -1]) {                                        // feelers, and an eye at the foot of each
        const sway = Math.sin(feel * 1.1 + side * 1.3) * 0.22, rise = 0.34 + 0.16 * Math.sin(feel * 0.7 + side), l = sp.horns * out * (0.93 + 0.07 * Math.sin(feel * 1.7 + side * 2)), bx = hx + sp.head * 0.25, by = hy + sp.head * 0.42, bz = hz + side * sp.head * 0.6, dx = 0.86, dz = side * (0.42 + sway);
        ends.push({ side, d: near(bx, by, bz), b: [bx, by, bz], m: [bx + dx * l * 0.5, by + rise * l * 0.75, bz + dz * l * 0.5], e: [bx + dx * l, by + rise * l * (0.8 + 0.3 * Math.sin(feel * 1.3 + side)), bz + dz * l * 1.15] });
      }
      ends.sort((a, b) => a.d - b.d);
      const horn = q => {
        const p = [q.b, q.m, q.e].map(v => [X(v[0], v[1], v[2]), Y(v[0], v[1], v[2])]), w = Math.max(0.5, sp.head * 0.3 * len); ctx.strokeStyle = col(FI.shiftL(sp.skin, 6), 0.95);
        for (let k = 0; k < 3; k++) { const a = k / 3, b = (k + 1) / 3, B = t => [0, 1].map(i => (1 - t) * (1 - t) * p[0][i] + 2 * t * (1 - t) * p[1][i] + t * t * p[2][i]), u = B(a), v = B(b); ctx.lineWidth = Math.max(0.6, w * (1 - 0.28 * k)); ctx.beginPath(); ctx.moveTo(u[0], u[1]); ctx.lineTo(v[0], v[1]); ctx.stroke(); }
        if (!under) { ctx.fillStyle = col([30, 20, 7], 0.95); ctx.beginPath(); ctx.arc(p[0][0], p[0][1], Math.max(0.6, sp.head * 0.2 * len), 0, TAU); ctx.fill(); }
      };
      horn(ends[0]); if (under) horn(ends[1]);
      const g = ctx.createLinearGradient(0, Math.min(...H.map(p => p[1])), 0, Math.max(...H.map(p => p[1])) + 1); g.addColorStop(0, col(FI.shiftL(sp.skin, 9), 1)); g.addColorStop(1, col(FI.shiftL(sp.skin, -8), 1));
      ctx.fillStyle = under ? col(sp.skin, 1) : g; poly(ctx, H); ctx.fill();
      ctx.strokeStyle = col(sp.skin, 1); ctx.lineWidth = r * 1.75; ctx.beginPath(); ctx.moveTo(X(nx, ny, 0), Y(nx, ny, 0)); ctx.lineTo(X(hx, hy, hz), Y(hx, hy, hz)); ctx.stroke();      // neck and head
      if (sp.speck && len > 26 && !under) { ctx.fillStyle = col(sp.speck, 0.75); ctx.beginPath(); for (let i = 0; i < 16; i++) { const t = (i * 0.618 + 0.13) % 1, [x, w] = at(0.06 + 0.9 * t), z = (view[8] < 0 ? -1 : 1) * w * 0.8, y = 0.02 + 0.07 * ((i * 0.377) % 1), px = X(inX(x), inY(y), inZ(z)), py = Y(inX(x), inY(y), inZ(z)), q = len * (0.008 + 0.007 * (i % 3)); ctx.moveTo(px + q, py); ctx.arc(px, py, q, 0, TAU); } ctx.fill(); }
      if (under) {
        // from below: the sole, with the waves that carry it along, and the mouth
        const sole = [], n = 14; for (let i = 0; i <= n; i++) { const [x, w] = at(0.02 + 0.96 * i / n); sole.push([X(inX(x), 0, inZ(w * 0.86)), Y(inX(x), 0, inZ(w * 0.86))]); } for (let i = n; i >= 0; i--) { const [x, w] = at(0.02 + 0.96 * i / n); sole.push([X(inX(x), 0, inZ(-w * 0.86)), Y(inX(x), 0, inZ(-w * 0.86))]); }
        ctx.fillStyle = col(sp.sole, 1); poly(ctx, sole); ctx.fill();
        if (len > 14) { ctx.save(); poly(ctx, sole); ctx.clip(); ctx.strokeStyle = col(FI.shiftL(sp.sole, -13), 0.5); ctx.lineWidth = Math.max(0.7, len * 0.035); ctx.beginPath(); for (let k = 0; k < 6; k++) { const t = ((k + walk * 5) / 6 % 1 + 1) % 1, [x, w] = at(0.04 + 0.92 * t), q = inX(x), bow = q + 0.05; ctx.moveTo(X(q, 0, inZ(w)), Y(q, 0, inZ(w))); ctx.quadraticCurveTo(X(bow, 0, 0), Y(bow, 0, 0), X(q, 0, inZ(-w)), Y(q, 0, inZ(-w))); } ctx.stroke(); ctx.restore(); }
        const mx = X(hx + sp.head * 0.1, 0, hz), my = Y(hx + sp.head * 0.1, 0, hz), open = o.bite || 0, a = Math.atan2(Y(hx + 0.1, 0, hz) - Y(hx, 0, hz), X(hx + 0.1, 0, hz) - X(hx, 0, hz));
        ctx.fillStyle = col(FI.shiftL(sp.sole, -6), 1); ctx.beginPath(); ctx.arc(mx, my, r * 0.78, 0, TAU); ctx.fill();
        ctx.fillStyle = col([8, 40, 24], 0.9); ctx.beginPath(); ctx.ellipse(mx, my, Math.max(0.5, r * (0.1 + 0.3 * open)), r * 0.42, a, 0, TAU); ctx.fill();
      }
      if (o.pipe > 0.02) { const l = 0.95 * o.pipe * out, w = sp.head * 0.62 * len; ctx.strokeStyle = col(FI.shiftL(sp.skin, 5), 1); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(X(nx, ny + 0.06, -0.12), Y(nx, ny + 0.06, -0.12)); ctx.quadraticCurveTo(X(nx + 0.25 * l, ny + 0.2 * l, -0.2), Y(nx + 0.25 * l, ny + 0.2 * l, -0.2), X(nx + 0.5 * l, ny + l, -0.18), Y(nx + 0.5 * l, ny + l, -0.18)); ctx.stroke(); }
      if (!under) horn(ends[1]);
    };
    if (under) { shell(); body(); } else { body(); shell(); }
    ctx.restore();
  }
  // the outline round a handful of points
  function hull(p) {
    p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = q => { const h = []; for (const c of q) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) h.pop(); else break; } h.push(c); } h.pop(); return h; };
    return half(p).concat(half(p.reverse()));
  }
  // a closed line through points, rounded
  function poly(ctx, p) { const n = p.length; ctx.beginPath(); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (!i) ctx.moveTo(x, y); const c = p[(i + 2) % n]; ctx.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2); } ctx.closePath(); }

  // What an outsider sees of a snail that heads along `f` with `u` away from the ground, both as (right, up, towards us).
  function viewOf(f, u) { const r = cross(f, u); return [f[0], u[0], r[0], f[1], u[1], r[1], f[2], u[2], r[2]]; }

  // alone, in the panel: seen from its right and a little from the front and above
  function portrait(cv, sp, opts) {
    opts = opts || {};
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d'), out = opts.out == null ? 1 : opts.out; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const a = 24 * RAD, b = 10 * RAD, f = [Math.cos(a), -Math.sin(a) * Math.sin(b), Math.sin(a) * Math.cos(b)], u = [0, Math.cos(b), Math.sin(b)], view = viewOf(f, u);
    // as large as it goes, however the shell is built: the corners of all of it, feelers out, in lengths of the shell
    const box = [1e9, 1e9, -1e9, -1e9], add = (x, y, z) => { const X = view[0] * x + view[1] * y + view[2] * z, Y = view[3] * x + view[4] * y + view[5] * z; box[0] = Math.min(box[0], X); box[1] = Math.min(box[1], Y); box[2] = Math.max(box[2], X); box[3] = Math.max(box[3], Y); };
    const V = solid(sp, true).V; for (let i = 0; i < V.length; i += 3) add(V[i], V[i + 1], V[i + 2]);
    const [fore, aft] = sp.foot, hx = fore + sp.head * 0.8, hy = sp.head * 1.4, l = sp.horns; for (const s of [1, -1]) { add(hx + 0.8 * l, hy + 0.45 * l, s * (sp.head * 0.6 + 0.62 * l)); add(-aft, 0, s * 0.05); add(fore, 0, 0); }
    const len = Math.min(w * 0.92 / (box[2] - box[0]), h * 0.9 / (box[3] - box[1]));
    draw(ctx, sp, { x: w / 2 - (box[0] + box[2]) / 2 * len, y: h / 2 + (box[1] + box[3]) / 2 * len, len, view, out, feel: opts.feel || 0.6, walk: 0 });
  }

  window.Snail = { FAMS, FAMILY, FAM_LIST, makeSpecies, draw, portrait, viewOf, solid, paintShell, get painted() { return painted; } };
})();
