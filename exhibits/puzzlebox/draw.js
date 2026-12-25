/* Puzzle box: drawing the box, its walls, holes, felt, pins, blocks and glass marbles.
   The box is seen from straight above with the light from the top left. */
(function () {
  'use strict';
  const C = window.Corner;
  const TAU = Math.PI * 2;

  // the four kinds of marble; each hole's ring carries a mark as well as a colour
  const GLASS = [
    { name: 'ruby', base: [196, 44, 36], light: [255, 150, 132], dark: [92, 10, 8], glass: true },
    { name: 'sapphire', base: [36, 92, 196], light: [146, 186, 255], dark: [10, 30, 92], glass: true },
    { name: 'amber', base: [226, 156, 30], light: [255, 226, 134], dark: [132, 74, 4], glass: true },
    { name: 'pearl', base: [230, 226, 216], light: [255, 255, 255], dark: [150, 142, 130], glass: false },
  ];
  const rgb = (c, a) => (a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  const WALNUT = [86, 54, 32], WALNUT_D = [52, 31, 18], WALNUT_L = [122, 82, 50];
  const MAPLE_A = [229, 203, 160], MAPLE_B = [214, 182, 136];

  // ------------------------------------------------------------------ geometry
  // Fit a w×h box into a W×H canvas, leaving room for the bars (ins: {top, bottom, side}).
  function layout(L, W, H, ins) {
    const fk = 0.62; // frame thickness in cells
    const aw = W - 2 * (ins.side || 12), ah = H - ins.top - ins.bottom;
    const cs = Math.max(14, Math.min(92, Math.floor(Math.min(aw / (L.w + 2 * fk), ah / (L.h + 2 * fk)))));
    const bw = cs * L.w, bh = cs * L.h, fr = Math.round(cs * fk);
    const bx = Math.round((W - bw) / 2), by = Math.round(ins.top + (ah - bh) / 2);
    return { cs, bw, bh, fr, bx, by, w: L.w, h: L.h, W, H, cx: bx + bw / 2, cy: by + bh / 2 };
  }
  const cellX = (G, c) => G.bx + ((c % G.w) + 0.5) * G.cs;
  const cellY = (G, c) => G.by + (((c / G.w) | 0) + 0.5) * G.cs;

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // wavy grain lines across a rectangle, running along x (horizontal) or y
  function grain(ctx, r, x, y, w, h, horizontal, n, colour, alpha) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = colour;
    const len = horizontal ? w : h, across = horizontal ? h : w;
    for (let i = 0; i < n; i++) {
      const o = r() * across, amp = across * (0.01 + r() * 0.04), ph = r() * TAU, k = (1 + r() * 2.5) * TAU / len;
      ctx.globalAlpha = alpha * (0.4 + r() * 0.8);
      ctx.lineWidth = 0.5 + r() * 1.1;
      ctx.beginPath();
      for (let s = 0; s <= 24; s++) {
        const u = (s / 24) * len, v = o + Math.sin(u * k + ph) * amp;
        if (horizontal) (s ? ctx.lineTo(x + u, y + v) : ctx.moveTo(x + u, y + v));
        else (s ? ctx.lineTo(x + v, y + u) : ctx.moveTo(x + v, y + u));
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ the still parts
  // Frame, floor, felt, holes, walls and pillars, drawn once per box and size. The empty box is kept, because
  // on the workbench everything else in it changes all the time.
  let empty = null, emptyKey = '';
  function staticLayer(L, G, dpr, seed) {
    const key = [L.w, L.h, G.W, G.H, G.cs, G.by, dpr, seed].join();
    if (key !== emptyKey) { empty = emptyBox(L, G, dpr, seed); emptyKey = key; }
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    cv.width = empty.width; cv.height = empty.height;
    ctx.drawImage(empty, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fittings(ctx, L, G, seed);
    return cv;
  }
  function emptyBox(L, G, dpr, seed) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(G.W * dpr)); cv.height = Math.max(1, Math.round(G.H * dpr));
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = C.rng('pbox:' + seed);
    const { cs, bx, by, bw, bh, fr } = G;
    const ox = bx - fr, oy = by - fr, ow = bw + 2 * fr, oh = bh + 2 * fr, rad = cs * 0.14;

    // the box's shadow on the table, then the frame
    ctx.save();
    ctx.shadowColor = 'rgba(16, 8, 2, 0.5)'; ctx.shadowBlur = cs * 0.7; ctx.shadowOffsetX = cs * 0.1; ctx.shadowOffsetY = cs * 0.3;
    rrect(ctx, ox, oy, ow, oh, rad);
    ctx.fillStyle = rgb(WALNUT_D); ctx.fill();
    ctx.restore();
    // four mitred sides, grain running along each
    const sides = [
      [[ox, oy], [ox + ow, oy], [bx + bw, by], [bx, by], true],
      [[ox + ow, oy], [ox + ow, oy + oh], [bx + bw, by + bh], [bx + bw, by], false],
      [[ox + ow, oy + oh], [ox, oy + oh], [bx, by + bh], [bx + bw, by + bh], true],
      [[ox, oy + oh], [ox, oy], [bx, by], [bx, by + bh], false],
    ];
    ctx.save();
    rrect(ctx, ox, oy, ow, oh, rad); ctx.clip();
    sides.forEach(([a, b, c, d, horiz], i) => {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
      ctx.clip();
      const tone = mix(WALNUT, WALNUT_L, i === 0 || i === 3 ? 0.22 : 0);
      ctx.fillStyle = rgb(tone);
      ctx.fillRect(ox, oy, ow, oh);
      grain(ctx, r, ox, oy, ow, oh, horiz, horiz ? Math.round(oh * 0.9) : Math.round(ow * 0.9), 'rgb(40,22,10)', 0.22);
      grain(ctx, r, ox, oy, ow, oh, horiz, 6, 'rgb(150,104,64)', 0.25);
      ctx.restore();
    });
    // mitre lines and a bevel along the outside
    ctx.strokeStyle = 'rgba(30, 16, 6, 0.55)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox, oy); ctx.lineTo(bx, by); ctx.moveTo(ox + ow, oy); ctx.lineTo(bx + bw, by);
    ctx.moveTo(ox + ow, oy + oh); ctx.lineTo(bx + bw, by + bh); ctx.moveTo(ox, oy + oh); ctx.lineTo(bx, by + bh);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    rrect(ctx, ox + 1, oy + 1, ow - 2, oh - 2, rad);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255, 220, 170, 0.16)'; ctx.stroke();
    ctx.restore();
    // brass corner plates
    for (const [x, y, sx, sy] of [[ox, oy, 1, 1], [ox + ow, oy, -1, 1], [ox + ow, oy + oh, -1, -1], [ox, oy + oh, 1, -1]]) {
      const s = fr * 0.72;
      ctx.save();
      ctx.translate(x, y); ctx.scale(sx, sy);
      ctx.beginPath(); ctx.moveTo(rad * 0.4, 0); ctx.lineTo(s, 0); ctx.lineTo(s, s * 0.32); ctx.lineTo(s * 0.32, s); ctx.lineTo(0, s); ctx.lineTo(0, rad * 0.4); ctx.closePath();
      const g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#f0cf7e'); g.addColorStop(0.5, '#c39a45'); g.addColorStop(1, '#8a6626');
      ctx.fillStyle = g; ctx.fill();
      ctx.fillStyle = '#5d421a';
      ctx.beginPath(); ctx.arc(s * 0.3, s * 0.3, Math.max(1.2, s * 0.07), 0, TAU); ctx.fill();
      ctx.restore();
    }

    // the floor: a parquetry of maple squares with the grain turning cell to cell
    for (let c = 0; c < L.n; c++) {
      const x = bx + (c % L.w) * cs, y = by + ((c / L.w) | 0) * cs;
      const odd = ((c % L.w) + ((c / L.w) | 0)) & 1;
      const base = mix(odd ? MAPLE_B : MAPLE_A, [236, 214, 176], r() * 0.25);
      ctx.fillStyle = rgb(base);
      ctx.fillRect(x, y, cs, cs);
      grain(ctx, r, x, y, cs, cs, !odd, 9, 'rgb(150,108,60)', 0.28);
    }
    ctx.strokeStyle = 'rgba(110, 72, 34, 0.28)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < L.w; x++) { ctx.moveTo(bx + x * cs + 0.5, by); ctx.lineTo(bx + x * cs + 0.5, by + bh); }
    for (let y = 1; y < L.h; y++) { ctx.moveTo(bx, by + y * cs + 0.5); ctx.lineTo(bx + bw, by + y * cs + 0.5); }
    ctx.stroke();
    return cv;
  }

  // what is fixed to the floor; every piece has its own grain, so changing one leaves the others as they are
  function fittings(ctx, L, G, seed) {
    const { cs, bx, by, bw, bh } = G;
    // felt
    for (let c = 0; c < L.n; c++) {
      if (!L.felt[c]) continue;
      const x = bx + (c % L.w) * cs, y = by + ((c / L.w) | 0) * cs, i = cs * 0.05, r = C.rng('felt:' + seed + c);
      ctx.save();
      rrect(ctx, x + i, y + i, cs - 2 * i, cs - 2 * i, cs * 0.1);
      ctx.fillStyle = '#2f6a46'; ctx.fill();
      ctx.clip();
      for (let k = 0; k < cs * cs * 0.18; k++) {
        ctx.fillStyle = r() < 0.5 ? 'rgba(120, 190, 140, 0.16)' : 'rgba(8, 30, 16, 0.2)';
        ctx.fillRect(x + r() * cs, y + r() * cs, 1, 1);
      }
      ctx.lineWidth = cs * 0.06; ctx.strokeStyle = 'rgba(10, 36, 20, 0.35)';
      rrect(ctx, x + i, y + i, cs - 2 * i, cs - 2 * i, cs * 0.1); ctx.stroke();
      ctx.restore();
    }

    // holes
    for (let h = 0; h < L.holeCell.length; h++) holeHollow(ctx, cellX(G, L.holeCell[h]), cellY(G, L.holeCell[h]), cs, L.holeCol[h]);

    // the shadow the frame casts onto the floor
    ctx.save();
    ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
    let g = ctx.createLinearGradient(0, by, 0, by + cs * 0.4);
    g.addColorStop(0, 'rgba(40, 20, 6, 0.42)'); g.addColorStop(1, 'rgba(40, 20, 6, 0)');
    ctx.fillStyle = g; ctx.fillRect(bx, by, bw, cs * 0.4);
    g = ctx.createLinearGradient(bx, 0, bx + cs * 0.3, 0);
    g.addColorStop(0, 'rgba(40, 20, 6, 0.32)'); g.addColorStop(1, 'rgba(40, 20, 6, 0)');
    ctx.fillStyle = g; ctx.fillRect(bx, by, cs * 0.3, bh);
    ctx.restore();

    // walls and pillars: walnut strips standing on the floor
    const tw = Math.max(3, cs * 0.15);
    const strips = [];
    for (let c = 0; c < L.n; c++) {
      const x = bx + (c % L.w) * cs, y = by + ((c / L.w) | 0) * cs;
      if (L.wallE[c]) strips.push([x + cs - tw / 2, y - tw / 2, tw, cs + tw]);
      if (L.wallS[c]) strips.push([x - tw / 2, y + cs - tw / 2, cs + tw, tw]);
    }
    const posts = [];
    for (let c = 0; c < L.n; c++) if (L.solid[c]) {
      const x = bx + (c % L.w) * cs, y = by + ((c / L.w) | 0) * cs, i = cs * 0.07;
      posts.push([x + i, y + i, cs - 2 * i, cs - 2 * i, c]);
    }
    ctx.save();
    ctx.shadowColor = 'rgba(40, 18, 4, 0.5)'; ctx.shadowBlur = cs * 0.12; ctx.shadowOffsetX = cs * 0.06; ctx.shadowOffsetY = cs * 0.1;
    ctx.fillStyle = rgb(WALNUT_D);
    for (const s of strips) { rrect(ctx, s[0], s[1], s[2], s[3], tw * 0.35); ctx.fill(); }
    for (const s of posts) { rrect(ctx, s[0], s[1], s[2], s[3], cs * 0.08); ctx.fill(); }
    ctx.restore();
    for (const s of strips) {
      const horiz = s[2] > s[3];
      rrect(ctx, s[0], s[1], s[2], s[3], tw * 0.35);
      const g2 = horiz ? ctx.createLinearGradient(0, s[1], 0, s[1] + s[3]) : ctx.createLinearGradient(s[0], 0, s[0] + s[2], 0);
      g2.addColorStop(0, rgb(WALNUT_L)); g2.addColorStop(0.45, rgb(WALNUT)); g2.addColorStop(1, rgb(WALNUT_D));
      ctx.fillStyle = g2; ctx.fill();
    }
    for (const s of posts) {
      const r = C.rng('post:' + seed + s[4]);
      ctx.save();
      rrect(ctx, s[0], s[1], s[2], s[3], cs * 0.08);
      ctx.fillStyle = 'rgb(62, 38, 22)'; ctx.fill();
      ctx.clip();
      // end grain: rings round a heart near one corner
      const hx = s[0] + s[2] * (0.2 + r() * 0.6), hy = s[1] + s[3] * (0.2 + r() * 0.6);
      ctx.strokeStyle = 'rgba(36, 20, 8, 0.3)'; ctx.lineWidth = 1;
      for (let k = 1; k < 9; k++) { ctx.beginPath(); ctx.arc(hx, hy, k * cs * 0.07 * (0.85 + r() * 0.3), 0, TAU); ctx.stroke(); }
      const g3 = ctx.createLinearGradient(s[0], s[1], s[0] + s[2], s[1] + s[3]);
      g3.addColorStop(0, 'rgba(255, 220, 170, 0.22)'); g3.addColorStop(0.5, 'rgba(255, 220, 170, 0)'); g3.addColorStop(1, 'rgba(20, 8, 0, 0.25)');
      ctx.fillStyle = g3; ctx.fillRect(s[0], s[1], s[2], s[3]);
      ctx.restore();
    }
  }

  // a wall that isn't there yet, or one that is about to go: axis E is the right side of square c, S its lower side
  function wallMark(ctx, G, axis, c, fill, stroke) {
    const tw = Math.max(3, G.cs * 0.15), x = G.bx + (c % G.w) * G.cs, y = G.by + ((c / G.w) | 0) * G.cs;
    if (axis === 'E') rrect(ctx, x + G.cs - tw / 2, y - tw / 2, tw, G.cs + tw, tw * 0.35); else rrect(ctx, x - tw / 2, y + G.cs - tw / 2, G.cs + tw, tw, tw * 0.35);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, G.cs * 0.045); ctx.stroke(); }
  }
  // one square of a box with one thing in it, to put on a button or under a finger; s is the size of the square
  function thing(ctx, kind, k, x, y, s, M) {
    if (kind === 'marble') marble(ctx, x, y, s * 0.36, k, M || STILL, {});
    else if (kind === 'hole') holeHollow(ctx, x, y, s * 0.92, k);
    else if (kind === 'pin') pin(ctx, x, y + s * 0.05, s, k, 1);
    else if (kind === 'block') block(ctx, x, y, s, 'tool');
    else {
      const G = { cs: s, bx: x - s / 2, by: y - s / 2, bw: s, bh: 0, w: 1, h: 1 }, off = [0];
      fittings(ctx, { w: 1, h: 1, n: 1, felt: kind === 'felt' ? [1] : off, solid: kind === 'pillar' ? [1] : off, wallE: off, wallS: off, holeCell: [], holeCol: [] }, G, 'tool');
    }
  }

  // a hollow in the floor with an enamel ring; each colour has its own mark on the ring
  function holeHollow(ctx, x, y, cs, k) {
    const R = cs * 0.39, col = GLASS[k];
    const g = ctx.createRadialGradient(x + R * 0.25, y + R * 0.3, R * 0.1, x, y, R);
    g.addColorStop(0, '#3d2614'); g.addColorStop(0.7, '#1c0f06'); g.addColorStop(1, '#0d0603');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
    // a lip of light on the far side of the hollow
    ctx.strokeStyle = 'rgba(255, 210, 150, 0.22)'; ctx.lineWidth = Math.max(1, cs * 0.025);
    ctx.beginPath(); ctx.arc(x, y, R * 0.92, 0.1 * Math.PI, 0.6 * Math.PI); ctx.stroke();
    // enamel ring
    const rr = R + cs * 0.05, lw = Math.max(2, cs * 0.075);
    ctx.lineWidth = lw;
    ctx.strokeStyle = rgb(col.base);
    if (k === 1) {
      ctx.setLineDash([TAU * rr / 16, TAU * rr / 16]);
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    } else if (k === 3) {
      ctx.lineWidth = lw * 0.5;
      ctx.beginPath(); ctx.arc(x, y, rr - lw * 0.32, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, rr + lw * 0.42, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(90, 80, 70, 0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, rr + lw * 0.75, 0, TAU); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke();
      if (k === 2) {
        ctx.fillStyle = rgb(col.dark);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.3;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, lw * 0.28, 0, TAU); ctx.fill();
        }
      }
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = Math.max(1, cs * 0.018);
    ctx.beginPath(); ctx.arc(x, y, rr + lw * 0.2, 1.05 * Math.PI, 1.55 * Math.PI); ctx.stroke();
  }

  // ------------------------------------------------------------------ marbles
  // Each marble carries a rotation matrix so its core turns as it rolls.
  function newMatrix(r) {
    const M = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    roll(M, r() * 2 - 1, r() * 2 - 1, r() * TAU);
    roll(M, r() * 2 - 1, r() * 2 - 1, r() * TAU);
    return M;
  }
  // rolling a distance s in direction (dx, dy): turn by s/r about the axis (-dy, dx, 0)
  function roll(M, dx, dy, angle) {
    let ax = -dy, ay = dx;
    const l = Math.hypot(ax, ay);
    if (l < 1e-9 || !angle) return M;
    ax /= l; ay /= l;
    const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
    // Rodrigues' formula for an axis in the floor plane (az = 0)
    const R = [
      t * ax * ax + c, t * ax * ay, s * ay,
      t * ax * ay, t * ay * ay + c, -s * ax,
      -s * ay, s * ax, c,
    ];
    const N = new Float64Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) N[i * 3 + j] = R[i * 3] * M[j] + R[i * 3 + 1] * M[3 + j] + R[i * 3 + 2] * M[6 + j];
    M.set(N);
    return M;
  }
  const STILL = newMatrix(C.rng('still'));
  const tx = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]];

  // what is inside each kind of marble, in its own coordinates
  const CORES = (function () {
    const r = C.rng('marble-cores');
    const bubbles = [];
    for (let i = 0; i < 9; i++) {
      let p;
      do { p = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]; } while (Math.hypot(p[0], p[1], p[2]) > 0.78);
      bubbles.push([p, 0.04 + r() * 0.07]);
    }
    const swirl = [], swirl2 = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * TAU;
      swirl.push([0.6 * Math.cos(t), 0.6 * Math.sin(t), 0.34 * Math.sin(2 * t)]);
      swirl2.push([0.42 * Math.cos(t + 0.6), 0.25 * Math.sin(3 * t), 0.42 * Math.sin(t + 0.6)]);
    }
    const vane = [];
    for (let i = 0; i <= 32; i++) {
      const u = -0.84 + (i / 32) * 1.68;
      vane.push([u, 0, 0.24 * (1 - (u / 0.84) ** 2)]);
    }
    for (let i = 32; i >= 0; i--) {
      const u = -0.84 + (i / 32) * 1.68;
      vane.push([u, 0, -0.24 * (1 - (u / 0.84) ** 2)]);
    }
    const band = [];
    for (let i = 0; i <= 48; i++) { const t = (i / 48) * TAU; band.push([0.97 * Math.cos(t), 0.12 * Math.sin(2 * t), 0.97 * Math.sin(t)]); }
    return { bubbles, swirl, swirl2, vane, band };
  })();

  function marbleShadow(ctx, x, y, R, k) {
    const sx = x + R * 0.34, sy = y + R * 0.48;
    const g = ctx.createRadialGradient(sx, sy, R * 0.1, sx, sy, R * 1.12);
    g.addColorStop(0, 'rgba(36, 18, 4, 0.42)'); g.addColorStop(0.6, 'rgba(36, 18, 4, 0.2)'); g.addColorStop(1, 'rgba(36, 18, 4, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(sx, sy, R * 1.12, R * 0.95, 0.5, 0, TAU); ctx.fill();
    if (GLASS[k].glass) {
      // light focused through the glass into a bright spot inside the shadow
      const cx = x + R * 0.55, cy = y + R * 0.72;
      const c = GLASS[k].light;
      const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.45);
      g2.addColorStop(0, rgb(c, 0.55)); g2.addColorStop(1, rgb(c, 0));
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.45, 0, TAU); ctx.fill();
    }
  }

  // o: { seated (0..1, sinking into a hole), dim }
  function marble(ctx, x, y, R, k, M, o) {
    o = o || {};
    const col = GLASS[k], seat = o.seated || 0;
    if (seat < 1) {
      ctx.save(); ctx.globalAlpha = 1 - seat; marbleShadow(ctx, x, y, R, k); ctx.restore();
    }
    R *= 1 - 0.16 * seat;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.clip();
    // body
    const g = ctx.createRadialGradient(x - R * 0.4, y - R * 0.45, R * 0.05, x, y, R * 1.05);
    g.addColorStop(0, rgb(col.light)); g.addColorStop(0.45, rgb(col.base)); g.addColorStop(1, rgb(col.dark));
    ctx.globalAlpha = col.glass ? 0.9 : 1;
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
    ctx.globalAlpha = 1;
    // the core, turned with the marble
    if (k === 0) {
      for (const [p, s] of CORES.bubbles) {
        const q = tx(M, p);
        ctx.fillStyle = `rgba(255, 220, 210, ${0.25 + 0.35 * (q[2] + 1) / 2})`;
        ctx.beginPath(); ctx.arc(x + q[0] * R, y + q[1] * R, s * R, 0, TAU); ctx.fill();
      }
    } else if (k === 1) {
      for (const [pts, w, c] of [[CORES.swirl, 0.2, 'rgba(225, 238, 255, 0.75)'], [CORES.swirl2, 0.13, 'rgba(120, 200, 255, 0.65)']]) {
        ctx.lineWidth = w * R; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let i = 1; i < pts.length; i++) {
          const a = tx(M, pts[i - 1]), b = tx(M, pts[i]);
          ctx.strokeStyle = c;
          ctx.globalAlpha = 0.35 + 0.65 * ((a[2] + b[2]) / 2 + 1) / 2;
          ctx.beginPath(); ctx.moveTo(x + a[0] * R, y + a[1] * R); ctx.lineTo(x + b[0] * R, y + b[1] * R); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    } else if (k === 2) {
      ctx.beginPath();
      CORES.vane.forEach((p, i) => { const q = tx(M, p); i ? ctx.lineTo(x + q[0] * R, y + q[1] * R) : ctx.moveTo(x + q[0] * R, y + q[1] * R); });
      ctx.closePath();
      ctx.fillStyle = 'rgba(160, 44, 10, 0.85)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255, 200, 120, 0.5)'; ctx.lineWidth = Math.max(1, R * 0.05); ctx.stroke();
    } else {
      ctx.lineWidth = R * 0.16; ctx.lineCap = 'round';
      for (let i = 1; i < CORES.band.length; i++) {
        const a = tx(M, CORES.band[i - 1]), b = tx(M, CORES.band[i]);
        if (a[2] < 0 && b[2] < 0) continue;
        ctx.strokeStyle = i % 16 < 8 ? 'rgba(255, 190, 200, 0.4)' : 'rgba(170, 210, 255, 0.4)';
        ctx.beginPath(); ctx.moveTo(x + a[0] * R, y + a[1] * R); ctx.lineTo(x + b[0] * R, y + b[1] * R); ctx.stroke();
      }
    }
    // the rim darkens, the glass catches the light
    const rim = ctx.createRadialGradient(x, y, R * 0.55, x, y, R);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, rgb(col.dark, col.glass ? 0.55 : 0.35));
    ctx.fillStyle = rim; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
    if (seat > 0) { ctx.fillStyle = `rgba(20, 10, 2, ${0.3 * seat})`; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); }
    ctx.restore();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 - 0.3 * seat})`;
    ctx.beginPath(); ctx.ellipse(x - R * 0.38, y - R * 0.42, R * 0.22, R * 0.14, -0.7, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.3 - 0.15 * seat})`;
    ctx.beginPath(); ctx.ellipse(x + R * 0.36, y + R * 0.42, R * 0.16, R * 0.08, -0.7, 0, TAU); ctx.fill();
  }

  // ------------------------------------------------------------------ blocks and pins
  function block(ctx, x, y, cs, seed) {
    const s = cs * 0.82, h = s / 2, rad = cs * 0.1;
    ctx.save();
    ctx.shadowColor = 'rgba(36, 16, 2, 0.5)'; ctx.shadowBlur = cs * 0.14; ctx.shadowOffsetX = cs * 0.08; ctx.shadowOffsetY = cs * 0.13;
    rrect(ctx, x - h, y - h, s, s, rad); ctx.fillStyle = '#7c3a20'; ctx.fill();
    ctx.restore();
    ctx.save();
    rrect(ctx, x - h, y - h, s, s, rad); ctx.clip();
    const g = ctx.createLinearGradient(x - h, y - h, x + h, y + h);
    g.addColorStop(0, '#c4744a'); g.addColorStop(0.5, '#a5532f'); g.addColorStop(1, '#7a3519');
    ctx.fillStyle = g; ctx.fillRect(x - h, y - h, s, s);
    // end grain round a heart outside one corner
    const r = C.rng('block:' + seed);
    const hx = x - h - s * (0.2 + r() * 0.5), hy = y + h + s * (0.1 + r() * 0.5);
    ctx.strokeStyle = 'rgba(60, 20, 6, 0.28)'; ctx.lineWidth = 1;
    for (let k = 1; k < 16; k++) { ctx.beginPath(); ctx.arc(hx, hy, k * s * 0.11 * (0.9 + r() * 0.2), 0, TAU); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 214, 176, 0.5)'; ctx.lineWidth = Math.max(1.5, cs * 0.035);
    ctx.beginPath(); ctx.moveTo(x - h + rad, y - h + 1.5); ctx.lineTo(x + h - rad, y - h + 1.5); ctx.moveTo(x - h + 1.5, y - h + rad); ctx.lineTo(x - h + 1.5, y + h - rad); ctx.stroke();
    ctx.strokeStyle = 'rgba(40, 10, 0, 0.45)';
    ctx.beginPath(); ctx.moveTo(x + h - 1.5, y - h + rad); ctx.lineTo(x + h - 1.5, y + h - rad); ctx.moveTo(x - h + rad, y + h - 1.5); ctx.lineTo(x + h - rad, y + h - 1.5); ctx.stroke();
    // a brass inlay: blocks are the pieces that move
    const ir = cs * 0.13;
    const g2 = ctx.createRadialGradient(x - ir * 0.4, y - ir * 0.4, ir * 0.1, x, y, ir);
    g2.addColorStop(0, '#fbe3a0'); g2.addColorStop(0.6, '#c99c45'); g2.addColorStop(1, '#7c5a1e');
    ctx.fillStyle = 'rgba(40, 12, 0, 0.45)';
    ctx.beginPath(); ctx.arc(x + 1, y + 1.5, ir * 1.08, 0, TAU); ctx.fill();
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.arc(x, y, ir, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90, 60, 20, 0.8)'; ctx.lineWidth = Math.max(1, cs * 0.02);
    ctx.beginPath(); ctx.arc(x, y, ir * 0.55, 0, TAU); ctx.stroke();
  }

  // a brass pin; up runs from 1 (standing) to 0 (sunk flush with the floor)
  function pin(ctx, x, y, cs, k, up) {
    const R = cs * 0.22, col = GLASS[k];
    // the socket it stands in
    ctx.fillStyle = 'rgba(24, 12, 2, 0.75)';
    ctx.beginPath(); ctx.arc(x, y, R * 1.1, 0, TAU); ctx.fill();
    const lift = up * cs * 0.16, tx = x - lift * 0.55, ty = y - lift;
    if (up > 0.02) {
      // shadow from the foot towards the bottom right
      ctx.save();
      ctx.fillStyle = 'rgba(36, 18, 4, 0.38)';
      ctx.translate(x, y); ctx.rotate(0.95);
      const len = cs * 0.5 * up;
      ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(len, -R * 0.85); ctx.arc(len, 0, R * 0.85, -Math.PI / 2, Math.PI / 2); ctx.lineTo(0, R); ctx.closePath(); ctx.fill();
      ctx.restore();
      // the side of the post
      ctx.save();
      const ang = Math.atan2(ty - y, tx - x), nx = Math.cos(ang + Math.PI / 2) * R, ny = Math.sin(ang + Math.PI / 2) * R;
      const gs = ctx.createLinearGradient(x - nx, y - ny, x + nx, y + ny);
      gs.addColorStop(0, '#f0cf7e'); gs.addColorStop(0.5, '#a67c2e'); gs.addColorStop(1, '#5d421a');
      ctx.fillStyle = gs;
      ctx.beginPath(); ctx.moveTo(x - nx, y - ny); ctx.lineTo(tx - nx, ty - ny); ctx.lineTo(tx + nx, ty + ny); ctx.lineTo(x + nx, y + ny); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(tx - R * 0.4, ty - R * 0.4, R * 0.1, tx, ty, R);
    g.addColorStop(0, '#fbe3a0'); g.addColorStop(0.55, '#c99c45'); g.addColorStop(1, '#7c5a1e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(tx, ty, R, 0, TAU); ctx.fill();
    ctx.fillStyle = rgb(mix(col.base, [20, 10, 0], 0.35 * (1 - up)));
    ctx.beginPath(); ctx.arc(tx, ty, R * 0.58, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(70, 48, 14, 0.7)'; ctx.lineWidth = Math.max(1, cs * 0.015);
    ctx.beginPath(); ctx.arc(tx, ty, R * 0.58, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath(); ctx.arc(tx - R * 0.2, ty - R * 0.22, R * 0.15, 0, TAU); ctx.fill();
  }

  // an arrow on the frame showing which way the box would tilt
  function chevron(ctx, G, d, alpha, colour) {
    const { bx, by, bw, bh, fr } = G;
    const x = d === 1 ? bx + bw + fr / 2 : d === 3 ? bx - fr / 2 : bx + bw / 2;
    const y = d === 0 ? by - fr / 2 : d === 2 ? by + bh + fr / 2 : by + bh / 2;
    const s = fr * 0.34;
    ctx.save();
    ctx.translate(x, y); ctx.rotate((d - 0) * Math.PI / 2);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour || '#fff3dc'; ctx.lineWidth = Math.max(2, fr * 0.13); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-s, s * 0.45); ctx.lineTo(0, -s * 0.45); ctx.lineTo(s, s * 0.45); ctx.stroke();
    ctx.restore();
  }

  window.BoxDraw = { GLASS, layout, cellX, cellY, staticLayer, wallMark, thing, marble, block, pin, chevron, newMatrix, roll, rrect };
})();
