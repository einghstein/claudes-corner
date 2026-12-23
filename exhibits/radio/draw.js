/* Radio: drawing. A walnut table radio on a table against the wall: a lit dial along the top,
   a cloth grille with the station's automaton glowing through it, a magic eye and two knobs.
   The radio is drawn in its own units (1000 by 660) and scaled to fit. */
(function () {
  'use strict';
  const C = window.Corner;
  const RW = 1000, RH = 660;
  const GLASS = { x: 90, y: 76, w: 820, h: 140, r: 14 };
  const GRILLE = { x: 90, y: 260, w: 510, h: 326, r: 12 };
  const EYE = { x: 775, y: 316, r: 40 };
  const VOL = { x: 702, y: 470, r: 54 };
  const TUNE = { x: 848, y: 470, r: 54 };
  const SCALE = { x0: 140, x1: 860 };
  const AMBER = '255,168,66', AMBER_CORE = '255,224,166', HOT = '255,238,206', HOT_CORE = '255,255,248';

  const PALETTE = {
    dark: { wall: '#1f1913', stripe: 'rgba(255,236,210,0.028)', table: ['#3b2818', '#22160c'], grain: 'rgba(0,0,0,0.18)', lip: 'rgba(255,220,180,0.07)', glow: 0.26 },
    light: { wall: '#eadfcc', stripe: 'rgba(122,82,42,0.055)', table: ['#9b6b44', '#6f4729'], grain: 'rgba(40,20,6,0.14)', lip: 'rgba(255,240,220,0.35)', glow: 0.12 },
  };

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function bodyPath(c) {
    c.beginPath();
    c.moveTo(0, 590);
    c.lineTo(0, 120);
    c.bezierCurveTo(0, 60, 30, 34, 90, 30);
    c.quadraticCurveTo(500, 4, 910, 30);
    c.bezierCurveTo(970, 34, 1000, 60, 1000, 120);
    c.lineTo(1000, 590);
    c.quadraticCurveTo(1000, 625, 965, 625);
    c.lineTo(35, 625);
    c.quadraticCurveTo(0, 625, 0, 590);
    c.closePath();
  }
  function brass(c, y0, y1) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#f0d48c'); g.addColorStop(0.3, '#b68a36'); g.addColorStop(0.55, '#e3be68'); g.addColorStop(1, '#7c5420');
    return g;
  }
  function layer(w, h) { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h)); return cv; }

  function sprite(rgb, core) {
    const cv = layer(64, 64), c = cv.getContext('2d');
    c.shadowColor = `rgba(${rgb},0.95)`; c.shadowBlur = 16;
    c.fillStyle = `rgba(${core},0.95)`;
    rr(c, 20, 20, 24, 24, 6); c.fill();
    c.shadowBlur = 0;
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, `rgba(${core},0.5)`); g.addColorStop(0.5, `rgba(${rgb},0.18)`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return cv;
  }
  let SPR = null;
  const sprites = () => SPR || (SPR = { amber: sprite(AMBER, AMBER_CORE), hot: sprite(HOT, HOT_CORE) });

  // ------------------------------------------------------------------ the view
  function view(canvas) {
    const V = { G: null, theme: C.theme(), stations: [], custom: null };
    let fit = null, bg = null, scaleL = null, cloth = null, glow = null, specks = [], speckAt = 0;

    function layout(W, H) {
      const narrow = W < 560;
      const tableTop = Math.round(H * (narrow ? 0.79 : 0.76));
      const feetY = tableTop + (H - tableTop) * 0.42;
      const k = Math.min((W - (narrow ? 14 : 70)) / RW, (feetY - (narrow ? 12 : 26)) / RH);
      const ox = (W - RW * k) / 2, oy = feetY - RH * k;
      return { W, H, k, ox, oy, tableTop, feetY, narrow };
    }

    // radio units -> css pixels, and back
    const px = (x, y) => [V.G.ox + x * V.G.k, V.G.oy + y * V.G.k];
    const ru = (x, y) => [(x - V.G.ox) / V.G.k, (y - V.G.oy) / V.G.k];
    const fx = f => SCALE.x0 + (f - 530) / 1080 * (SCALE.x1 - SCALE.x0);
    const xf = x => 530 + (x - SCALE.x0) / (SCALE.x1 - SCALE.x0) * 1080;

    function resize(W, H, dpr) {
      V.G = layout(W, H);
      V.dpr = dpr;
      buildBackground();
      buildScale();
      buildCloth();
      // the light behind the cloth is soft anyway, so it is drawn at a lower resolution
      glow = layer(GRILLE.w * V.G.k * 0.8, GRILLE.h * V.G.k * 0.8);
    }

    // ---------------------------------------------------------------- static layers
    function buildBackground() {
      const G = V.G, P = PALETTE[V.theme] || PALETTE.light, dpr = V.dpr;
      bg = layer(G.W * dpr, G.H * dpr);
      const c = bg.getContext('2d');
      c.scale(dpr, dpr);
      c.fillStyle = P.wall; c.fillRect(0, 0, G.W, G.tableTop);
      const sw = Math.max(14, 42 * G.k);
      c.fillStyle = P.stripe;
      for (let x = (G.W / 2) % (sw * 2) - sw * 2; x < G.W; x += sw * 2) c.fillRect(x, 0, sw, G.tableTop);
      const tg = c.createLinearGradient(0, G.tableTop, 0, G.H);
      tg.addColorStop(0, P.table[0]); tg.addColorStop(1, P.table[1]);
      c.fillStyle = tg; c.fillRect(0, G.tableTop, G.W, G.H - G.tableTop);
      const r = C.rng('radio:table');
      c.strokeStyle = P.grain;
      for (let i = 0; i < 26; i++) {
        const y0 = G.tableTop + r() * (G.H - G.tableTop), a = r.float(1, 4), f = r.float(0.004, 0.012), ph = r.float(0, 6);
        c.lineWidth = r.float(0.5, 1.6);
        c.beginPath();
        for (let x = 0; x <= G.W; x += 12) { const y = y0 + a * Math.sin(x * f + ph); x ? c.lineTo(x, y) : c.moveTo(x, y); }
        c.stroke();
      }
      c.fillStyle = P.lip; c.fillRect(0, G.tableTop, G.W, Math.max(1.5, 2 * G.k));
      // the radio's shadow on the table
      const [sx, sy] = px(500, 640);
      const sg = c.createRadialGradient(sx, sy, 0, sx, sy, 560 * G.k);
      sg.addColorStop(0, 'rgba(0,0,0,0.5)'); sg.addColorStop(0.6, 'rgba(0,0,0,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.translate(sx, sy); c.scale(1, 0.09); c.translate(-sx, -sy);
      c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, 560 * G.k, 0, Math.PI * 2); c.fill();
      c.restore();
      // the radio itself
      c.save(); c.translate(G.ox, G.oy); c.scale(G.k, G.k);
      drawCabinet(c);
      c.restore();
    }

    function drawCabinet(c) {
      // feet
      for (const x of [95, 795]) {
        rr(c, x, 606, 110, 44, 10); c.fillStyle = '#1c120b'; c.fill();
        rr(c, x + 6, 612, 98, 8, 4); c.fillStyle = 'rgba(255,220,180,0.08)'; c.fill();
      }
      // walnut body
      bodyPath(c);
      const g = c.createLinearGradient(0, 0, 0, 625);
      g.addColorStop(0, '#7b4b2a'); g.addColorStop(0.5, '#5d371f'); g.addColorStop(1, '#3d2313');
      c.fillStyle = g; c.fill();
      c.save(); bodyPath(c); c.clip();
      // bookmatched grain: every line drawn twice, mirrored about the middle
      const r = C.rng('radio:walnut');
      for (let i = 0; i < 64; i++) {
        const x0 = r.float(-20, 500), amp = r.float(4, 26), f = r.float(0.003, 0.011), ph = r.float(0, 6.28);
        const dark = r() < 0.62;
        c.strokeStyle = dark ? `rgba(28,12,4,${r.float(0.1, 0.3).toFixed(3)})` : `rgba(196,136,84,${r.float(0.05, 0.13).toFixed(3)})`;
        c.lineWidth = r.float(0.8, 3.4);
        for (const side of [0, 1]) {
          c.beginPath();
          for (let y = 0; y <= 640; y += 10) {
            const x = x0 + amp * Math.sin(y * f + ph) + 5 * Math.sin(y * f * 3.3 + ph * 2);
            const X = side ? 1000 - x : x;
            y ? c.lineTo(X, y) : c.moveTo(X, y);
          }
          c.stroke();
        }
      }
      // lacquer: light across the top and down the left edge, shade at the foot
      let s = c.createLinearGradient(0, 14, 0, 140);
      s.addColorStop(0, 'rgba(255,232,204,0.2)'); s.addColorStop(1, 'rgba(255,232,204,0)');
      c.fillStyle = s; c.fillRect(0, 0, 1000, 140);
      s = c.createLinearGradient(0, 0, 60, 0);
      s.addColorStop(0, 'rgba(255,232,204,0.12)'); s.addColorStop(1, 'rgba(255,232,204,0)');
      c.fillStyle = s; c.fillRect(0, 0, 60, 640);
      s = c.createLinearGradient(940, 0, 1000, 0);
      s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,0.22)');
      c.fillStyle = s; c.fillRect(940, 0, 60, 640);
      s = c.createLinearGradient(0, 520, 0, 625);
      s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,0.3)');
      c.fillStyle = s; c.fillRect(0, 520, 1000, 110);
      c.restore();
      bodyPath(c); c.strokeStyle = 'rgba(18,8,2,0.7)'; c.lineWidth = 2.5; c.stroke();
      // maple stringing, inset from the edge
      c.beginPath();
      c.moveTo(16, 582); c.lineTo(16, 122);
      c.bezierCurveTo(16, 72, 42, 48, 93, 45);
      c.quadraticCurveTo(500, 20, 907, 45);
      c.bezierCurveTo(958, 48, 984, 72, 984, 122);
      c.lineTo(984, 582); c.quadraticCurveTo(984, 609, 959, 609); c.lineTo(41, 609); c.quadraticCurveTo(16, 609, 16, 582);
      c.closePath();
      c.strokeStyle = 'rgba(30,14,6,0.6)'; c.lineWidth = 4; c.stroke();
      c.strokeStyle = 'rgba(238,204,152,0.6)'; c.lineWidth = 2; c.stroke();
      // a crest: the first rows of Rule 90, in brass
      const crest = ['...#...', '..#.#..', '.#...#.', '#.#.#.#'];
      c.fillStyle = brass(c, 30, 58);
      crest.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { rr(c, 476 + x * 7, 30 + y * 7, 6, 6, 1.2); c.fill(); } }));
      // dial bezel and grille bezel
      bezel(c, GLASS, 12, 24);
      bezel(c, GRILLE, 12, 20);
      // the magic eye's chrome ring
      c.beginPath(); c.arc(EYE.x, EYE.y + 3, EYE.r + 13, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
      c.beginPath(); c.arc(EYE.x, EYE.y, EYE.r + 11, 0, Math.PI * 2);
      const ch = c.createLinearGradient(0, EYE.y - 52, 0, EYE.y + 52);
      ch.addColorStop(0, '#f4f1ea'); ch.addColorStop(0.45, '#8d8a84'); ch.addColorStop(0.6, '#d9d6cf'); ch.addColorStop(1, '#55524c');
      c.fillStyle = ch; c.fill();
      // knob rings, and the volume scale
      for (const K of [VOL, TUNE]) {
        c.beginPath(); c.arc(K.x, K.y, K.r + 9, 0, Math.PI * 2); c.strokeStyle = 'rgba(20,10,4,0.5)'; c.lineWidth = 4; c.stroke();
        c.beginPath(); c.arc(K.x, K.y, K.r + 9, 0, Math.PI * 2); c.strokeStyle = 'rgba(226,190,120,0.35)'; c.lineWidth = 1.5; c.stroke();
      }
      c.fillStyle = 'rgba(236,206,150,0.75)';
      for (let i = 0; i <= 10; i++) {
        const a = (-135 + 27 * i) * Math.PI / 180, rad = VOL.r + 17, sz = i % 5 ? 1.8 : 3;
        c.beginPath(); c.arc(VOL.x + Math.sin(a) * rad, VOL.y - Math.cos(a) * rad, sz, 0, Math.PI * 2); c.fill();
      }
      c.font = 'italic 21px Georgia, "Times New Roman", serif';
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = 'rgba(0,0,0,0.4)';
      c.fillText('volume', VOL.x + 1, 572 + 1.5); c.fillText('tuning', TUNE.x + 1, 572 + 1.5);
      c.fillStyle = 'rgba(238,208,152,0.85)';
      c.fillText('volume', VOL.x, 572); c.fillText('tuning', TUNE.x, 572);
    }

    function bezel(c, R, ring, rad) {
      rr(c, R.x - ring, R.y - ring + 3, R.w + ring * 2, R.h + ring * 2, rad); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
      rr(c, R.x - ring, R.y - ring, R.w + ring * 2, R.h + ring * 2, rad);
      c.fillStyle = brass(c, R.y - ring, R.y + R.h + ring); c.fill();
      c.strokeStyle = 'rgba(60,36,10,0.8)'; c.lineWidth = 1.5; c.stroke();
      rr(c, R.x - 3, R.y - 3, R.w + 6, R.h + 6, R.r + 2); c.fillStyle = 'rgba(60,36,10,0.65)'; c.fill();
    }

    // the printed dial, on its own layer so the lamp can light it
    function buildScale() {
      const G = V.G, dpr = V.dpr, s = G.k * dpr;
      scaleL = layer(GLASS.w * s, GLASS.h * s);
      const c = scaleL.getContext('2d');
      c.scale(s, s); c.translate(-GLASS.x, -GLASS.y);
      const g = c.createLinearGradient(0, GLASS.y, 0, GLASS.y + GLASS.h);
      g.addColorStop(0, '#f6ead0'); g.addColorStop(1, '#ead8b0');
      c.fillStyle = g; c.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
      const ink = '#3a2817';
      c.strokeStyle = ink; c.fillStyle = ink;
      c.lineWidth = 2; c.beginPath(); c.moveTo(SCALE.x0, 150); c.lineTo(SCALE.x1, 150); c.stroke();
      for (let f = 530; f <= 1610; f += 10) {
        const x = fx(f), big = f % 100 === 0, mid = f % 50 === 0;
        c.lineWidth = big ? 2 : 1.2;
        c.beginPath(); c.moveTo(x, 150); c.lineTo(x, big ? 132 : mid ? 138 : 143); c.stroke();
      }
      c.font = '600 17px Georgia, "Times New Roman", serif';
      c.textAlign = 'center';
      for (let f = 600; f <= 1600; f += 100) c.fillText(String(f), fx(f), 176);
      c.font = 'italic 15px Georgia, "Times New Roman", serif';
      c.fillText('kHz', 112, 176);
      c.lineWidth = 1; c.beginPath(); c.moveTo(SCALE.x0, 190); c.lineTo(SCALE.x1, 190); c.stroke();
      c.font = '13px Georgia, "Times New Roman", serif';
      c.fillText('medium wave', 500, 206);
      // the stations, and yours in pencil
      const list = V.stations.concat(V.custom ? [V.custom] : []);
      for (const st of list) {
        const x = fx(st.freq);
        if (st.custom) {
          // yours is pencilled in above the printed names, with a stroke down to its mark
          c.fillStyle = c.strokeStyle = '#2d4f7c';
          c.font = 'italic 600 17px Georgia, "Times New Roman", serif';
          c.textAlign = 'right';
          c.fillText(st.label, x - 3, 96);
          c.textAlign = 'center';
          c.lineWidth = 1.4;
          c.beginPath(); c.moveTo(x - 1, 92); c.quadraticCurveTo(x + 2, 104, x, 118); c.stroke();
        } else {
          c.fillStyle = '#7d2a17';
          c.font = 'italic 700 19px Georgia, "Times New Roman", serif';
          c.fillText(st.label, x, 113);
        }
        c.beginPath(); c.moveTo(x, 120); c.lineTo(x + 4.5, 125.5); c.lineTo(x, 131); c.lineTo(x - 4.5, 125.5); c.closePath(); c.fill();
      }
    }

    // grille cloth: a loose weave with a gold thread now and then, open enough to let light through
    function buildCloth() {
      const G = V.G, dpr = V.dpr, s = G.k * dpr;
      const W = Math.round(GRILLE.w * s), H = Math.round(GRILLE.h * s);
      cloth = layer(W, H);
      const c = cloth.getContext('2d');
      const p = Math.max(2.4, 6.5 * s), tw = p * 0.58;
      const r = C.rng('radio:cloth');
      for (let i = 0, y = p / 2; y < H; y += p, i++) {
        const gold = i % 7 === 3;
        c.fillStyle = gold ? 'rgba(178,140,78,0.88)' : `rgba(${88 + r.int(-8, 8)},${64 + r.int(-6, 6)},${44 + r.int(-5, 5)},0.86)`;
        c.fillRect(0, y - tw / 2, W, tw);
      }
      for (let j = 0, x = p / 2; x < W; x += p, j++) {
        c.fillStyle = `rgba(${74 + r.int(-8, 8)},${54 + r.int(-6, 6)},${38 + r.int(-5, 5)},0.9)`;
        for (let i = 0, y = 0; y < H; y += p, i++) if ((i + j) % 2 === 0) c.fillRect(x - tw / 2, y, tw, p);
      }
      // a soft sheen from the room light above
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,230,200,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }

    // ---------------------------------------------------------------- each frame
    // st: { warm, freq, vol, on, sMax, eye (0..1 closeness), pulse, show: { kind, w, h, frames, now, level, stepDur, minority }, hover, hint }
    function render(st) {
      const c = fit.ctx, G = V.G;
      c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
      c.drawImage(bg, 0, 0, G.W, G.H);
      // the dial lamp lights the wall around the radio
      if (st.warm > 0.01) {
        const P = PALETTE[V.theme] || PALETTE.light;
        const [gx, gy] = px(500, 120);
        const gl = c.createRadialGradient(gx, gy, 40 * G.k, gx, gy, 900 * G.k);
        gl.addColorStop(0, `rgba(255,176,96,${(P.glow * st.warm).toFixed(3)})`); gl.addColorStop(1, 'rgba(255,176,96,0)');
        c.save();
        c.beginPath(); c.rect(0, 0, G.W, G.H);
        c.translate(G.ox, G.oy); c.scale(G.k, G.k);
        c.moveTo(0, 590); c.lineTo(0, 120); c.bezierCurveTo(0, 60, 30, 34, 90, 30); c.quadraticCurveTo(500, 4, 910, 30);
        c.bezierCurveTo(970, 34, 1000, 60, 1000, 120); c.lineTo(1000, 650); c.lineTo(0, 650); c.closePath();
        c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
        c.clip('evenodd');
        c.fillStyle = gl; c.fillRect(0, 0, G.W, G.H);
        c.restore();
      }
      c.save();
      c.translate(G.ox, G.oy); c.scale(G.k, G.k);
      drawDial(c, st);
      drawGrille(c, st);
      drawEye(c, st);
      knob(c, VOL, st.on ? (-135 + 270 * st.vol) : -150, st.hint && !st.on ? st.hintPulse : 0);
      knob(c, TUNE, (st.freq - 530) / 1080 * 360 * 3, 0);
      c.restore();
    }

    function drawDial(c, st) {
      const R = GLASS;
      c.save();
      rr(c, R.x, R.y, R.w, R.h, R.r); c.clip();
      c.drawImage(scaleL, R.x, R.y, R.w, R.h);
      // unlit, the dial is dim; lit, a warm lamp at each end and a wash across the middle
      c.fillStyle = `rgba(26,16,8,${(0.74 * (1 - st.warm) + 0.04).toFixed(3)})`;
      c.fillRect(R.x, R.y, R.w, R.h);
      if (st.warm > 0.01) {
        for (const lx of [R.x + 30, R.x + R.w - 30]) {
          const g = c.createRadialGradient(lx, R.y + R.h, 4, lx, R.y + R.h, 260);
          g.addColorStop(0, `rgba(255,190,100,${(0.4 * st.warm).toFixed(3)})`); g.addColorStop(1, 'rgba(255,190,100,0)');
          c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
        }
        const g = c.createLinearGradient(0, R.y, 0, R.y + R.h);
        g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(1, `rgba(255,200,120,${(0.16 * st.warm).toFixed(3)})`);
        c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
      }
      // the needle
      const x = fx(st.freq);
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x + 2, R.y + 8, 3.4, R.h - 14);
      c.fillStyle = '#c3331d'; c.fillRect(x - 1.7, R.y + 6, 3.4, R.h - 14);
      c.beginPath(); c.arc(x, R.y + 8, 4.5, 0, Math.PI * 2); c.fill();
      // glass: a shadow under the top of the bezel and a streak of reflection
      let g = c.createLinearGradient(0, R.y, 0, R.y + 18);
      g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(R.x, R.y, R.w, 18);
      g = c.createLinearGradient(R.x + 60, 0, R.x + 250, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(R.x + 120, R.y); c.lineTo(R.x + 250, R.y); c.lineTo(R.x + 170, R.y + R.h); c.lineTo(R.x + 40, R.y + R.h); c.closePath(); c.fill();
      c.restore();
    }

    function drawGrille(c, st) {
      const R = GRILLE, S = sprites();
      c.save();
      rr(c, R.x, R.y, R.w, R.h, R.r); c.clip();
      c.fillStyle = '#110a06'; c.fillRect(R.x, R.y, R.w, R.h);
      if (st.warm > 0.01) {
        const g = c.createRadialGradient(R.x + R.w / 2, R.y + R.h * 0.4, 10, R.x + R.w / 2, R.y + R.h / 2, R.w * 0.7);
        g.addColorStop(0, `rgba(255,150,70,${(0.1 * st.warm).toFixed(3)})`); g.addColorStop(1, 'rgba(255,150,70,0)');
        c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
      }
      const cells = [];
      if (st.show && st.warm > 0.02) collect(st, cells);
      if (st.warm > 0.02 && st.sMax < 0.995) collectStatic(st, cells);
      if (cells.length) {
        const gc = glow.getContext('2d'), sx = glow.width / R.w, sy = glow.height / R.h;
        gc.setTransform(1, 0, 0, 1, 0, 0);
        gc.clearRect(0, 0, glow.width, glow.height);
        gc.setTransform(sx, 0, 0, sy, -R.x * sx, -R.y * sy);
        gc.globalCompositeOperation = 'lighter';
        for (const q of cells) {
          if (q.a < 0.01) continue;
          gc.globalAlpha = Math.min(1, q.a);
          const sz = q.s * 64 / 24 * 0.86;
          gc.drawImage(q.hot ? S.hot : S.amber, q.x - sz / 2, q.y - sz / 2, sz, sz);
        }
        gc.globalAlpha = 1;
        c.globalCompositeOperation = 'lighter';
        c.drawImage(glow, R.x, R.y, R.w, R.h);
        c.globalCompositeOperation = 'source-over';
      }
      c.drawImage(cloth, R.x, R.y, R.w, R.h);
      if (cells.length) {
        // and the cloth itself glows where the light is behind it
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55;
        c.drawImage(glow, R.x, R.y, R.w, R.h);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      // a playhead for grids, drawn over the cloth like light through it
      if (st.show && st.show.playhead !== undefined && st.warm > 0.02) {
        const ph = st.show.playhead;
        const g = c.createLinearGradient(ph.x - ph.cs, 0, ph.x + ph.cs, 0);
        const a = (0.16 * st.warm * st.show.level).toFixed(3);
        g.addColorStop(0, 'rgba(255,200,130,0)'); g.addColorStop(0.5, `rgba(255,200,130,${a})`); g.addColorStop(1, 'rgba(255,200,130,0)');
        c.fillStyle = g; c.fillRect(ph.x - ph.cs, ph.y0, ph.cs * 2, ph.y1 - ph.y0);
      }
      // the cabinet's shadow inside the grille opening
      const v = c.createRadialGradient(R.x + R.w / 2, R.y + R.h / 2, R.h * 0.35, R.x + R.w / 2, R.y + R.h / 2, R.w * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)');
      c.fillStyle = v; c.fillRect(R.x, R.y, R.w, R.h);
      const t = c.createLinearGradient(0, R.y, 0, R.y + 16);
      t.addColorStop(0, 'rgba(0,0,0,0.45)'); t.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = t; c.fillRect(R.x, R.y, R.w, 16);
      c.restore();
    }

    // which cells are lit, and how brightly
    function collect(st, out) {
      const sh = st.show, R = GRILLE, now = sh.now, fr = sh.frames, lv = sh.level * st.warm;
      if (!fr.length || lv < 0.01) return;
      let i = fr.length - 1;
      while (i > 0 && fr[i].t > now) i--;
      if (fr[i].t > now) return;
      const reduced = st.reduced;
      if (sh.kind === 'eca') {
        const w = sh.w, cs = R.h / w;
        const slide = reduced ? 0 : cs * (1 - ease(Math.min(1, (now - fr[i].t) / 0.14)));
        const cols = Math.ceil(R.w / cs) + 1;
        for (let k = 0; k < cols && i - k >= 0; k++) {
          const f = fr[i - k], ev = f.ev, x = R.x + R.w - cs * (k + 0.5) + slide;
          if (x < R.x - cs) break;
          const age = k / cols, fade = 0.3 + 0.7 * (1 - age);
          const flash = Math.exp(-Math.max(0, now - f.t) / 0.32);
          for (let j = 0; j < w; j++) {
            if (!ev.row[j]) continue;
            const y = R.y + R.h - cs * (j + 0.5);
            const born = ev.born.includes(j), played = ev.played.includes(j);
            out.push({ x, y, s: cs, a: lv * fade * (born ? 0.85 : 0.55), hot: false });
            if (played && flash > 0.02) out.push({ x, y, s: cs * (1 + 0.25 * flash), a: lv * flash, hot: true });
          }
        }
        sh.playhead = undefined;
      } else {
        const w = sh.w, h = sh.h, cs = Math.min(R.w / w, R.h / h);
        const x0 = R.x + (R.w - cs * w) / 2, y0 = R.y + (R.h - cs * h) / 2;
        const f = fr[i], g = f.ev.grid;
        // fade between generations
        let prev = null, mix = 1;
        if (!reduced && f.ev.col === 0 && i > 0 && fr[i - 1].ev.grid !== g) { prev = fr[i - 1].ev.grid; mix = ease(Math.min(1, (now - f.t) / 0.16)); }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const v = g[y * w + x], pv = prev ? prev[y * w + x] : v;
          const val = cellLight(v) * mix + cellLight(pv) * (1 - mix);
          if (val > 0.01) out.push({ x: x0 + (x + 0.5) * cs, y: y0 + (y + 0.5) * cs, s: cs, a: lv * val * 0.62, hot: false });
        }
        // notes that sounded in the last sweep flash where they were
        for (let k = i; k >= 0 && k > i - w; k--) {
          const fk = fr[k], flash = Math.exp(-Math.max(0, now - fk.t) / 0.3);
          if (flash < 0.02) break;
          for (const y of fk.ev.played) out.push({ x: x0 + (fk.ev.col + 0.5) * cs, y: y0 + (y + 0.5) * cs, s: cs * (1 + 0.2 * flash), a: lv * flash, hot: true });
        }
        const prog = reduced ? 0 : Math.min(1, (now - f.t) / sh.stepDur);
        sh.playhead = { x: x0 + (f.ev.col + 0.5 + prog * 0.5) * cs, cs, y0, y1: y0 + cs * h };
      }
    }
    const cellLight = v => (v === 1 ? 1 : v === 2 ? 0.35 : 0);
    const ease = t => 1 - Math.pow(1 - t, 3);

    function collectStatic(st, out) {
      const R = GRILLE, amt = (1 - st.sMax) * st.warm;
      const now = performance.now();
      if (st.reduced ? now - speckAt > 260 : true) {
        speckAt = now;
        specks = [];
        const n = Math.round(46 * amt);
        for (let i = 0; i < n; i++) specks.push({ x: R.x + Math.random() * R.w, y: R.y + Math.random() * R.h, s: 8 + Math.random() * 18, a: 0.15 + Math.random() * 0.5 });
      }
      for (const p of specks) out.push({ x: p.x, y: p.y, s: p.s, a: p.a * amt, hot: Math.random() < 0.08 });
    }

    // the magic eye: a green fan that closes as the signal comes in
    function drawEye(c, st) {
      const { x, y, r } = EYE;
      c.save();
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip();
      c.fillStyle = '#07110b'; c.fillRect(x - r, y - r, r * 2, r * 2);
      if (st.warm > 0.01) {
        // the dark wedge at the top: wide open with no signal, a sliver when tuned
        const half = (6 + 74 * (1 - st.eye)) * Math.PI / 180 + st.pulse * 0.05;
        const a0 = -Math.PI / 2 + half, a1 = 1.5 * Math.PI - half;
        const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
        g.addColorStop(0, `rgba(60,200,120,${(0.55 * st.warm).toFixed(3)})`);
        g.addColorStop(0.75, `rgba(120,255,170,${(0.95 * st.warm).toFixed(3)})`);
        g.addColorStop(1, `rgba(60,190,110,${(0.6 * st.warm).toFixed(3)})`);
        c.fillStyle = g;
        c.beginPath(); c.moveTo(x, y); c.arc(x, y, r * 0.96, a0, a1); c.closePath(); c.fill();
        // the fan's edges are brightest
        c.strokeStyle = `rgba(190,255,210,${(0.7 * st.warm).toFixed(3)})`; c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y); c.lineTo(x + Math.cos(a0) * r * 0.96, y + Math.sin(a0) * r * 0.96);
        c.moveTo(x, y); c.lineTo(x + Math.cos(a1) * r * 0.96, y + Math.sin(a1) * r * 0.96);
        c.stroke();
      }
      // the cap over the cathode
      c.beginPath(); c.arc(x, y, r * 0.34, 0, Math.PI * 2);
      const cap = c.createRadialGradient(x - 4, y - 5, 1, x, y, r * 0.34);
      cap.addColorStop(0, '#3a3a36'); cap.addColorStop(1, '#0b0b0a');
      c.fillStyle = cap; c.fill();
      // glass
      const gl = c.createRadialGradient(x - r * 0.45, y - r * 0.5, 1, x - r * 0.3, y - r * 0.35, r * 0.7);
      gl.addColorStop(0, 'rgba(255,255,255,0.32)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gl; c.fillRect(x - r, y - r, r * 2, r * 2);
      c.restore();
    }

    // a bakelite knob on a knurled brass skirt
    function knob(c, K, deg, ring) {
      const { x, y, r } = K, a = deg * Math.PI / 180;
      c.beginPath(); c.arc(x + r * 0.08, y + r * 0.14, r * 1.02, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
      const sk = c.createLinearGradient(x - r, y - r, x + r, y + r);
      sk.addColorStop(0, '#f0d38a'); sk.addColorStop(0.45, '#b4893a'); sk.addColorStop(1, '#6c4a1c');
      c.fillStyle = sk; c.fill();
      c.strokeStyle = 'rgba(50,30,8,0.55)'; c.lineWidth = 1.6;
      c.beginPath();
      for (let i = 0; i < 48; i++) {
        const t = a + i * Math.PI * 2 / 48;
        c.moveTo(x + Math.sin(t) * r * 0.86, y - Math.cos(t) * r * 0.86);
        c.lineTo(x + Math.sin(t) * r * 0.99, y - Math.cos(t) * r * 0.99);
      }
      c.stroke();
      // cap
      c.beginPath(); c.arc(x, y, r * 0.74, 0, Math.PI * 2);
      const cp = c.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.05, x, y, r * 0.78);
      cp.addColorStop(0, '#7a4430'); cp.addColorStop(0.5, '#43211a'); cp.addColorStop(1, '#1d0d08');
      c.fillStyle = cp; c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.5; c.stroke();
      // pointer
      c.strokeStyle = '#efe2c4'; c.lineWidth = r * 0.075; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x + Math.sin(a) * r * 0.22, y - Math.cos(a) * r * 0.22);
      c.lineTo(x + Math.sin(a) * r * 0.64, y - Math.cos(a) * r * 0.64);
      c.stroke();
      c.lineCap = 'butt';
      // gloss
      c.beginPath(); c.ellipse(x - r * 0.26, y - r * 0.34, r * 0.3, r * 0.15, -0.6, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,240,220,0.16)'; c.fill();
      if (ring > 0) {
        c.beginPath(); c.arc(x, y, r + 14 + ring * 6, 0, Math.PI * 2);
        c.strokeStyle = `rgba(127,208,168,${(0.75 * (1 - ring)).toFixed(3)})`; c.lineWidth = 3; c.stroke();
      }
    }

    // ---------------------------------------------------------------- hit testing (css pixels in, parts out)
    function hit(cx, cy) {
      const [x, y] = ru(cx, cy);
      const d = (K) => Math.hypot(x - K.x, y - K.y);
      if (d(VOL) < VOL.r + 16) return { part: 'volume', angle: Math.atan2(x - VOL.x, -(y - VOL.y)) };
      if (d(TUNE) < TUNE.r + 16) return { part: 'tuning', angle: Math.atan2(x - TUNE.x, -(y - TUNE.y)) };
      if (x >= GLASS.x - 12 && x <= GLASS.x + GLASS.w + 12 && y >= GLASS.y - 12 && y <= GLASS.y + GLASS.h + 12) return { part: 'dial', freq: xf(x) };
      if (x >= GRILLE.x && x <= GRILLE.x + GRILLE.w && y >= GRILLE.y && y <= GRILLE.y + GRILLE.h) return { part: 'grille' };
      if (Math.hypot(x - EYE.x, y - EYE.y) < EYE.r + 12) return { part: 'eye' };
      if (x >= 0 && x <= RW && y >= 20 && y <= 650) return { part: 'cabinet' };
      return null;
    }

    function setTheme(t) { V.theme = t; if (V.G) buildBackground(); }
    function setStations(list, custom) { V.stations = list; V.custom = custom; if (V.G) buildScale(); }

    fit = C.fitCanvas(canvas, { maxDpr: 2, onResize: resize });
    return { render, hit, setTheme, setStations, get G() { return V.G; }, knobAngle: (part, cx, cy) => { const K = part === 'volume' ? VOL : TUNE; const [x, y] = ru(cx, cy); return Math.atan2(x - K.x, -(y - K.y)); }, knobFar: (part, cx, cy) => { const K = part === 'volume' ? VOL : TUNE; const [x, y] = ru(cx, cy); return Math.hypot(x - K.x, y - K.y) / K.r; } };
  }

  window.RadioDraw = { view };
})();
