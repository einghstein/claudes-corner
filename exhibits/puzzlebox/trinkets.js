/* Puzzle box: the small things found inside opened boxes. Each is made from a seed:
   a key, a coin, a ring, a button, a shell, a feather, a die or a stamp. */
(function () {
  'use strict';
  const C = window.Corner;
  const TAU = Math.PI * 2;

  const METALS = {
    brass: ['#f6dc94', '#c99c45', '#73531a'],
    copper: ['#f6bb96', '#c26a3c', '#6a2e12'],
    silver: ['#ffffff', '#c4c8cd', '#686f77'],
    gold: ['#fff2ae', '#e2b43c', '#86600c'],
    iron: ['#d2cdc4', '#80796f', '#38342f'],
  };
  const KINDS = ['key', 'coin', 'ring', 'button', 'shell', 'feather', 'die', 'stamp'];

  function placeName(r) {
    const on = ['V', 'T', 'K', 'M', 'S', 'Br', 'Ar', 'Or', 'Hal', 'Dun', 'El', 'Gr'];
    const mid = ['a', 'e', 'i', 'o', 'u', 'ae', 'ou'];
    const end = ['ssa', 'rn', 'del', 'mor', 'via', 'th', 'nesse', 'ra', 'lund', 'kar', 'vel'];
    return r.pick(on) + r.pick(mid) + r.pick(end);
  }

  const an = w => (/^[aeiou]/i.test(w) ? 'An ' : 'A ') + w;

  // kind may be forced (the shelves go through all eight in turn)
  function make(seed, kind) {
    const r = C.rng('trinket:' + seed);
    kind = kind || r.pick(KINDS);
    const t = { kind, seed: String(seed) };
    if (kind === 'key') {
      t.metal = r.pick(['brass', 'iron', 'silver', 'brass']);
      t.bow = r.pick(['ring', 'clover', 'heart', 'diamond']);
      t.teeth = Array.from({ length: r.int(3, 5) }, () => r.int(1, 3));
      t.name = `${an(t.metal)} key with a ${{ ring: 'round', clover: 'clover-leaf', heart: 'heart-shaped', diamond: 'diamond-shaped' }[t.bow]} bow`;
    } else if (kind === 'coin') {
      t.metal = r.pick(['copper', 'silver', 'gold', 'copper', 'silver']);
      t.motif = r.pick(['star', 'wheel', 'moon', 'tree', 'fish']);
      t.place = placeName(r);
      t.value = r.pick([1, 2, 5, 10, 20]);
      t.name = `${an(t.metal)} coin from ${t.place}, with a ${t.motif}`;
    } else if (kind === 'ring') {
      t.metal = r.pick(['silver', 'gold', 'copper']);
      const stones = [['red', '#c8323c'], ['green', '#2e9a5a'], ['blue', '#2f6fd0'], ['clear', '#e6f0ff'], ['black', '#26221f'], ['yellow', '#f0c330']];
      [t.stone, t.stoneCol] = r.pick(stones);
      t.name = `${an(t.metal)} ring with a ${t.stone} stone`;
    } else if (kind === 'button') {
      const mats = [['horn', '#5c3b25', '#2e1b0e'], ['bone', '#efe4cc', '#b5a483'], ['mother-of-pearl', '#f3f0ea', '#b9c4cc'], ['red enamel', '#bb3129', '#6c140f'], ['brass', '#d1a24a', '#7a5718'], ['blue glass', '#3f7bd0', '#173d78']];
      [t.mat, t.c1, t.c2] = r.pick(mats);
      t.holes = r.pick([2, 4, 4]);
      t.name = `${an(t.mat)} button with ${t.holes === 2 ? 'two' : 'four'} holes`;
    } else if (kind === 'shell') {
      t.shape = r.pick(['scallop', 'spiral']);
      t.look = r.pick(['banded', 'speckled', 'pale']);
      t.hue = r.pick([[236, 196, 160], [240, 180, 170], [226, 206, 170], [210, 160, 120]]);
      t.name = `${an(t.look)} ${t.shape} shell`;
    } else if (kind === 'feather') {
      const cols = [['brown', '#8a5a34', '#4a2c16'], ['grey', '#9a9a98', '#4c4c4a'], ['blue', '#3b78c2', '#173b70'], ['black and white', '#f0ede6', '#202020'], ['russet', '#b8582c', '#5c2410']];
      [t.colour, t.c1, t.c2] = r.pick(cols);
      t.barred = r.chance(0.55);
      t.bend = r.float(0.08, 0.22);
      t.name = `${an(t.barred ? 'barred ' + t.colour : t.colour)} feather`;
    } else if (kind === 'die') {
      const mats = [['bone', '#efe5d0', '#2a1a10'], ['wooden', '#c58d52', '#2a1606'], ['green glass', '#5fb98a', '#0c3a22'], ['red', '#c23a30', '#fff4e8']];
      [t.mat, t.face, t.pip] = r.pick(mats);
      t.top = r.int(1, 6);
      t.name = `${an(t.mat)} die, showing ${['one', 'two', 'three', 'four', 'five', 'six'][t.top - 1]}`;
    } else {
      t.kind = 'stamp';
      const cols = [['green', '#3d7a4a'], ['red', '#b8362c'], ['blue', '#2f5ea8'], ['brown', '#8a5530'], ['violet', '#6a4c8c']];
      [t.colour, t.ink] = r.pick(cols);
      t.picture = r.pick(['mountain', 'ship', 'sun', 'fish', 'tower']);
      t.value = r.pick([1, 2, 3, 5, 10]);
      t.place = placeName(r);
      t.name = `${an(t.colour)} ${t.value}-penny stamp from ${t.place}, with a ${t.picture}`;
    }
    return t;
  }

  function metalGrad(ctx, m, x0, y0, x1, y1) {
    const c = METALS[m], g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c[0]); g.addColorStop(0.45, c[1]); g.addColorStop(1, c[2]);
    return g;
  }

  function shadow(ctx, s) {
    ctx.shadowColor = 'rgba(20, 4, 4, 0.5)'; ctx.shadowBlur = s * 0.06; ctx.shadowOffsetX = s * 0.025; ctx.shadowOffsetY = s * 0.04;
  }

  function silhouette(ctx, what, x, y, s) {
    ctx.beginPath();
    if (what === 'mountain') {
      ctx.moveTo(x - s, y + s * 0.6); ctx.lineTo(x - s * 0.3, y - s * 0.5); ctx.lineTo(x, y - s * 0.05); ctx.lineTo(x + s * 0.35, y - s * 0.7); ctx.lineTo(x + s, y + s * 0.6); ctx.closePath();
    } else if (what === 'ship') {
      ctx.moveTo(x - s * 0.9, y + s * 0.25); ctx.lineTo(x + s * 0.9, y + s * 0.25); ctx.lineTo(x + s * 0.6, y + s * 0.6); ctx.lineTo(x - s * 0.6, y + s * 0.6); ctx.closePath();
      ctx.moveTo(x - s * 0.05, y + s * 0.2); ctx.lineTo(x - s * 0.05, y - s * 0.75); ctx.lineTo(x + s * 0.6, y + s * 0.15); ctx.closePath();
      ctx.moveTo(x - s * 0.15, y - s * 0.55); ctx.lineTo(x - s * 0.15, y + s * 0.15); ctx.lineTo(x - s * 0.6, y + s * 0.15); ctx.closePath();
    } else if (what === 'sun') {
      ctx.arc(x, y, s * 0.38, 0, TAU);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        ctx.moveTo(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5);
        ctx.lineTo(x + Math.cos(a + 0.12) * s * 0.85, y + Math.sin(a + 0.12) * s * 0.85);
        ctx.lineTo(x + Math.cos(a + 0.24) * s * 0.5, y + Math.sin(a + 0.24) * s * 0.5);
      }
    } else if (what === 'fish') {
      ctx.ellipse(x - s * 0.1, y, s * 0.62, s * 0.32, 0, 0, TAU);
      ctx.moveTo(x + s * 0.45, y); ctx.lineTo(x + s * 0.9, y - s * 0.35); ctx.lineTo(x + s * 0.9, y + s * 0.35); ctx.closePath();
    } else if (what === 'tower') {
      ctx.rect(x - s * 0.25, y - s * 0.3, s * 0.5, s * 0.9);
      ctx.moveTo(x - s * 0.38, y - s * 0.3); ctx.lineTo(x, y - s * 0.85); ctx.lineTo(x + s * 0.38, y - s * 0.3); ctx.closePath();
    } else if (what === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * TAU, rr = i % 2 ? s * 0.38 : s * 0.9;
        i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
    } else if (what === 'moon') {
      ctx.arc(x, y, s * 0.75, 0.35 * Math.PI, 1.65 * Math.PI);
      ctx.arc(x + s * 0.32, y - s * 0.08, s * 0.58, 1.55 * Math.PI, 0.45 * Math.PI, true);
      ctx.closePath();
    } else if (what === 'tree') {
      ctx.rect(x - s * 0.1, y + s * 0.1, s * 0.2, s * 0.7);
      ctx.moveTo(x, y - s * 0.9); ctx.lineTo(x + s * 0.6, y + s * 0.2); ctx.lineTo(x - s * 0.6, y + s * 0.2); ctx.closePath();
    } else if (what === 'wheel') {
      ctx.arc(x, y, s * 0.75, 0, TAU); ctx.moveTo(x + s * 0.5, y); ctx.arc(x, y, s * 0.5, 0, TAU, true);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55); }
    }
  }

  // draw a trinket centred at (x, y), filling about s×s
  function draw(ctx, t, x, y, s) {
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const k = t.kind;
    if (k === 'key') {
      ctx.translate(x, y); ctx.rotate(-0.6);
      shadow(ctx, s);
      const L = s * 0.92, bowR = s * 0.17, x0 = -L / 2 + bowR;
      ctx.strokeStyle = metalGrad(ctx, t.metal, -L / 2, -s * 0.2, L / 2, s * 0.2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      if (t.bow === 'ring') ctx.arc(x0, 0, bowR, 0, TAU);
      else if (t.bow === 'clover') { for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) { ctx.moveTo(x0 + Math.cos(a) * bowR * 0.55 + bowR * 0.5, Math.sin(a) * bowR * 0.55); ctx.arc(x0 + Math.cos(a) * bowR * 0.55, Math.sin(a) * bowR * 0.55, bowR * 0.5, 0, TAU); } }
      else if (t.bow === 'heart') {
        // the classic heart curve, its point turned towards the shaft
        for (let i = 0; i <= 48; i++) {
          const u = (i / 48) * TAU, hx = 16 * Math.sin(u) ** 3, hy = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u));
          const px = x0 + (hy / 17) * bowR * 1.05 - bowR * 0.1, py = (-hx / 17) * bowR * 1.05;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath();
      }
      else { ctx.moveTo(x0 + bowR, 0); ctx.lineTo(x0, -bowR); ctx.lineTo(x0 - bowR, 0); ctx.lineTo(x0, bowR); ctx.closePath(); }
      ctx.stroke();
      ctx.lineWidth = s * 0.07;
      ctx.beginPath(); ctx.moveTo(x0 + bowR, 0); ctx.lineTo(L / 2, 0); ctx.stroke();
      // collar and bit
      ctx.fillRect(x0 + bowR + s * 0.02, -s * 0.06, s * 0.05, s * 0.12);
      const bx = L / 2 - s * 0.26, tw = s * 0.26 / t.teeth.length;
      ctx.beginPath(); ctx.moveTo(bx, 0);
      t.teeth.forEach((d, i) => { ctx.lineTo(bx + i * tw, d * s * 0.05); ctx.lineTo(bx + (i + 1) * tw, d * s * 0.05); });
      ctx.lineTo(L / 2, 0); ctx.closePath(); ctx.fill();
    } else if (k === 'coin') {
      const R = s * 0.42;
      shadow(ctx, s);
      ctx.fillStyle = metalGrad(ctx, t.metal, x - R, y - R, x + R, y + R);
      ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = METALS[t.metal][2]; ctx.globalAlpha = 0.5; ctx.lineWidth = s * 0.02;
      ctx.beginPath(); ctx.arc(x, y, R * 0.86, 0, TAU); ctx.stroke();
      ctx.fillStyle = METALS[t.metal][2];
      for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; ctx.beginPath(); ctx.arc(x + Math.cos(a) * R * 0.76, y + Math.sin(a) * R * 0.76, s * 0.008, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
      // embossed motif: a shadow edge and a lit edge
      ctx.fillStyle = METALS[t.metal][2]; ctx.globalAlpha = 0.55;
      silhouette(ctx, t.motif, x + s * 0.01, y + s * 0.012, R * 0.52); t.motif === 'wheel' ? ctx.fill('evenodd') : ctx.fill();
      ctx.fillStyle = METALS[t.metal][0]; ctx.globalAlpha = 0.9;
      silhouette(ctx, t.motif, x - s * 0.006, y - s * 0.006, R * 0.52); t.motif === 'wheel' ? ctx.fill('evenodd') : ctx.fill();
    } else if (k === 'ring') {
      shadow(ctx, s);
      ctx.strokeStyle = metalGrad(ctx, t.metal, x - s * 0.4, y - s * 0.3, x + s * 0.4, y + s * 0.3);
      ctx.lineWidth = s * 0.08;
      ctx.beginPath(); ctx.ellipse(x, y + s * 0.08, s * 0.32, s * 0.22, 0, 0, TAU); ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = metalGrad(ctx, t.metal, x - s * 0.1, y - s * 0.3, x + s * 0.1, y - s * 0.1);
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.15, s * 0.13, s * 0.07, 0, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(x - s * 0.04, y - s * 0.25, s * 0.01, x, y - s * 0.2, s * 0.12);
      g.addColorStop(0, '#fff'); g.addColorStop(0.35, t.stoneCol); g.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y - s * 0.21, s * 0.1, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = s * 0.008;
      ctx.beginPath(); ctx.moveTo(x - s * 0.1, y - s * 0.21); ctx.lineTo(x + s * 0.1, y - s * 0.21); ctx.moveTo(x, y - s * 0.31); ctx.lineTo(x, y - s * 0.11); ctx.stroke();
    } else if (k === 'button') {
      const R = s * 0.36;
      shadow(ctx, s);
      const g = ctx.createRadialGradient(x - R * 0.4, y - R * 0.4, R * 0.1, x, y, R);
      g.addColorStop(0, '#fff'); g.addColorStop(0.25, t.c1); g.addColorStop(1, t.c2);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      ctx.shadowColor = 'transparent';
      if (t.mat === 'mother-of-pearl') {
        for (const [c, a] of [['rgba(255,170,200,0.25)', 0.3], ['rgba(150,220,255,0.25)', 2.2], ['rgba(200,255,200,0.2)', 4]]) {
          ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * R * 0.3, y + Math.sin(a) * R * 0.3, R * 0.5, R * 0.3, a, 0, TAU); ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = s * 0.025;
      ctx.beginPath(); ctx.arc(x, y, R * 0.72, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(25, 8, 6, 0.85)';
      const hs = t.holes === 2 ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (const [hx, hy] of hs) { ctx.beginPath(); ctx.arc(x + hx * R * 0.2, y + hy * R * (t.holes === 2 ? 0 : 0.2), R * 0.09, 0, TAU); ctx.fill(); }
    } else if (k === 'shell') {
      const hue = t.hue, base = `rgb(${hue})`, dark = `rgb(${hue.map(v => v * 0.6 | 0)})`;
      shadow(ctx, s);
      if (t.shape === 'scallop') {
        const hx = x, hy = y + s * 0.34, R = s * 0.62;
        ctx.fillStyle = base;
        ctx.beginPath(); ctx.moveTo(hx, hy);
        for (let i = 0; i <= 12; i++) {
          const a = -Math.PI * 0.86 + (i / 12) * Math.PI * 0.72, a2 = a + Math.PI * 0.72 / 24;
          ctx.quadraticCurveTo(hx + Math.cos(a2) * R * 1.06, hy + Math.sin(a2) * R * 1.06, hx + Math.cos(a + Math.PI * 0.72 / 12) * R, hy + Math.sin(a + Math.PI * 0.72 / 12) * R);
        }
        ctx.closePath(); ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.save(); ctx.clip();
        ctx.strokeStyle = dark; ctx.globalAlpha = 0.35; ctx.lineWidth = s * 0.018;
        for (let i = 0; i <= 12; i++) { const a = -Math.PI * 0.86 + ((i + 0.5) / 12) * Math.PI * 0.72; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(a) * R, hy + Math.sin(a) * R); ctx.stroke(); }
        if (t.look === 'banded') { ctx.globalAlpha = 0.22; ctx.lineWidth = s * 0.05; for (let k2 = 1; k2 < 4; k2++) { ctx.beginPath(); ctx.arc(hx, hy, R * k2 / 4, Math.PI, 0); ctx.stroke(); } }
        if (t.look === 'speckled') { const r = C.rng('sp' + t.seed); ctx.fillStyle = dark; ctx.globalAlpha = 0.45; for (let i = 0; i < 40; i++) { const a = -Math.PI * 0.86 + r() * Math.PI * 0.72, d = r() * R; ctx.beginPath(); ctx.arc(hx + Math.cos(a) * d, hy + Math.sin(a) * d, s * 0.012, 0, TAU); ctx.fill(); } }
        ctx.restore();
        ctx.fillStyle = base;
        ctx.beginPath(); ctx.moveTo(hx - s * 0.16, hy + s * 0.02); ctx.lineTo(hx + s * 0.16, hy + s * 0.02); ctx.lineTo(hx + s * 0.06, hy - s * 0.12); ctx.lineTo(hx - s * 0.06, hy - s * 0.12); ctx.closePath(); ctx.fill();
      } else {
        // a coiled shell: a logarithmic spiral of whorls
        ctx.translate(x + s * 0.06, y + s * 0.03); ctx.scale(1.35, 1.35); ctx.translate(-x, -y);
        ctx.fillStyle = base;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) { const a = (i / 80) * 3.2 * Math.PI, rr = s * 0.05 * Math.exp(a * 0.19); i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = dark; ctx.lineWidth = s * 0.022; ctx.globalAlpha = 0.7;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) { const a = (i / 80) * 2.6 * Math.PI, rr = s * 0.05 * Math.exp(a * 0.19); i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        ctx.stroke();
        if (t.look !== 'pale') {
          ctx.globalAlpha = 0.3; ctx.fillStyle = dark;
          const r = C.rng('sp' + t.seed);
          for (let i = 0; i < 26; i++) { const a = r() * 3.1 * Math.PI, rr = s * 0.05 * Math.exp(a * 0.19) * (0.4 + r() * 0.5); ctx.beginPath(); ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, s * (t.look === 'banded' ? 0.03 : 0.012), 0, TAU); ctx.fill(); }
        }
      }
    } else if (k === 'feather') {
      ctx.translate(x, y); ctx.rotate(-0.75);
      shadow(ctx, s);
      const L = s * 0.92, b = t.bend * s;
      // vanes on both sides of a curved shaft
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-L * 0.32, 0);
        ctx.quadraticCurveTo(0, b * 0.5 + side * s * 0.2, L * 0.5, b * 0.2);
        ctx.quadraticCurveTo(0, b * 0.5, -L * 0.32, 0);
        ctx.fillStyle = t.c1; ctx.fill();
      }
      ctx.shadowColor = 'transparent';
      ctx.save();
      ctx.beginPath();
      for (const side of [-1, 1]) { ctx.moveTo(-L * 0.32, 0); ctx.quadraticCurveTo(0, b * 0.5 + side * s * 0.2, L * 0.5, b * 0.2); ctx.quadraticCurveTo(0, b * 0.5, -L * 0.32, 0); }
      ctx.clip();
      ctx.strokeStyle = t.c2; ctx.lineWidth = s * 0.006; ctx.globalAlpha = 0.45;
      for (let i = 0; i < 36; i++) { const u = -L * 0.3 + (i / 36) * L * 0.8; ctx.beginPath(); ctx.moveTo(u, b * 0.4); ctx.lineTo(u + s * 0.12, -s * 0.25); ctx.moveTo(u, b * 0.4); ctx.lineTo(u + s * 0.12, s * 0.3); ctx.stroke(); }
      if (t.barred) { ctx.globalAlpha = 0.6; ctx.fillStyle = t.c2; for (let i = 0; i < 6; i++) { const u = -L * 0.24 + i * L * 0.13; ctx.beginPath(); ctx.moveTo(u, -s * 0.3); ctx.lineTo(u + s * 0.04, -s * 0.3); ctx.lineTo(u + s * 0.08, s * 0.3); ctx.lineTo(u + s * 0.04, s * 0.3); ctx.closePath(); ctx.fill(); } }
      ctx.restore();
      ctx.strokeStyle = '#efe6d6'; ctx.lineWidth = s * 0.022;
      ctx.beginPath(); ctx.moveTo(-L * 0.5, -b * 0.1); ctx.quadraticCurveTo(0, b * 0.5, L * 0.5, b * 0.2); ctx.stroke();
      // a little fluff near the quill
      ctx.strokeStyle = t.c1; ctx.lineWidth = s * 0.008; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 8; i++) { const u = -L * 0.34 + i * s * 0.01; ctx.beginPath(); ctx.moveTo(u, 0); ctx.lineTo(u - s * 0.05, (i % 2 ? -1 : 1) * s * 0.08); ctx.stroke(); }
    } else if (k === 'die') {
      const e = s * 0.32;
      shadow(ctx, s);
      const top = [[x, y - e * 1.05], [x + e, y - e * 0.5], [x, y + e * 0.05], [x - e, y - e * 0.5]];
      const left = [[x - e, y - e * 0.5], [x, y + e * 0.05], [x, y + e * 1.15], [x - e, y + e * 0.6]];
      const right = [[x + e, y - e * 0.5], [x, y + e * 0.05], [x, y + e * 1.15], [x + e, y + e * 0.6]];
      const face = (pts, shade) => {
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
        ctx.fillStyle = t.face; ctx.fill();
        ctx.shadowColor = 'transparent';
        if (shade) { ctx.fillStyle = `rgba(0,0,0,${shade})`; ctx.fill(); }
      };
      face(top, 0); face(left, 0.18); face(right, 0.32);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
      for (const f of [top, left, right]) { ctx.beginPath(); f.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.stroke(); }
      // pips on a face: (u, v) in [-1, 1] mapped onto the face's corners
      const PIPS = { 1: [[0, 0]], 2: [[-0.5, -0.5], [0.5, 0.5]], 3: [[-0.5, -0.5], [0, 0], [0.5, 0.5]], 4: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]], 5: [[-0.5, -0.5], [0.5, -0.5], [0, 0], [-0.5, 0.5], [0.5, 0.5]], 6: [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0], [0.5, 0], [-0.5, 0.6], [0.5, 0.6]] };
      const onFace = (f, u, v) => {
        const a = f[0], b = f[1], d = f[3];
        const cx = (f[0][0] + f[2][0]) / 2, cy = (f[0][1] + f[2][1]) / 2;
        return [cx + (b[0] - a[0]) * u / 2 + (d[0] - a[0]) * v / 2, cy + (b[1] - a[1]) * u / 2 + (d[1] - a[1]) * v / 2];
      };
      const sideA = t.top === 1 ? 2 : 1, sideB = 7 - t.top === 3 ? 2 : 3;
      ctx.fillStyle = t.pip;
      for (const [f, n, sc] of [[top, t.top, 1], [left, sideA, 0.85], [right, sideB, 0.75]]) {
        for (const [u, v] of PIPS[n]) { const p = onFace(f, u, v); ctx.beginPath(); ctx.ellipse(p[0], p[1], s * 0.035 * sc, s * 0.025 * sc, 0, 0, TAU); ctx.fill(); }
      }
    } else {
      // a stamp with a perforated edge
      const w = s * 0.62, h = s * 0.78, x0 = x - w / 2, y0 = y - h / 2, pr = s * 0.022;
      shadow(ctx, s);
      ctx.fillStyle = '#f7f1e3';
      ctx.fillRect(x0, y0, w, h);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#5a1418';
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i <= 9; i++) { for (const yy of [y0, y0 + h]) { ctx.beginPath(); ctx.arc(x0 + (i / 9) * w, yy, pr, 0, TAU); ctx.fill(); } }
      for (let i = 0; i <= 11; i++) { for (const xx of [x0, x0 + w]) { ctx.beginPath(); ctx.arc(xx, y0 + (i / 11) * h, pr, 0, TAU); ctx.fill(); } }
      ctx.globalCompositeOperation = 'source-over';
      const m = s * 0.06;
      ctx.fillStyle = t.ink; ctx.fillRect(x0 + m, y0 + m, w - 2 * m, h - 2 * m);
      ctx.fillStyle = '#f7f1e3'; ctx.fillRect(x0 + m * 1.6, y0 + m * 1.6, w - 3.2 * m, h * 0.62);
      ctx.fillStyle = t.ink;
      silhouette(ctx, t.picture, x, y0 + m * 1.6 + h * 0.34, w * 0.3); ctx.fill();
      ctx.fillStyle = '#f7f1e3';
      ctx.font = `700 ${Math.round(s * 0.11)}px Recursive, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t.value + 'd', x, y0 + h - m * 2.1);
    }
    ctx.restore();
  }

  window.Trinkets = { KINDS, make, draw };
})();
