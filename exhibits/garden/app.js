/* Garden — the windowsill: three pots, the seed tray, time, pruning, crossing and sowing. */
(function () {
  'use strict';
  const C = window.Corner, PL = window.Plants, PD = window.PlantDraw, $ = C.$, esc = C.esc;
  const reduced = C.reducedMotion();
  const POTS = [-44, 0, 44], SILL = -16, TRAY_MAX = 8;
  const VIEW = { x0: -90, x1: 90, y0: -30, y1: 128 };      // what the whole sill takes up, in cm
  const words = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);

  // ---------------------------------------------------------------- state
  const G = { W: PL.makeWorld(), plants: [null, null, null], day: 0 };
  let time = 0, speed = 4, paused = false;
  let tray = [];
  let sel = -1, hover = -1, mode = null, armed = -1, pullArmed = false;
  let bee = null;
  const debris = [];
  const cam = { x: 0, y: 49, k: 1, tx: 0, ty: 49, tk: 1, zoomed: false };
  let W = 1, H = 1, dark = C.theme() === 'dark';
  const cv = $('#sill');
  const fit = C.fitCanvas(cv, { onResize(w, h) { W = w; H = h; fitCam(true); } });
  const ctx = fit.ctx;
  C.onTheme(th => { dark = th === 'dark'; });

  const slim = g => ({ g: g.g, lineage: g.lineage, cultivar: g.cultivar, gen: g.gen, id: g.id, parents: g.parents });
  function fresh() {
    const r = C.rng();
    G.day = 0; G.plants = [null, null, null];
    for (let i = 0; i < 3; i++) G.plants[i] = PL.makePlant(PL.randomGenome(C.seedWord(r)), POTS[i], 0);
    for (let d = 0; d < 18; d++) PL.step(G);
    time = G.day - 0.6;
    tray = [PL.randomGenome(C.seedWord(r)), PL.randomGenome(C.seedWord(r))];
  }
  function save() {
    C.store.set('garden:state', { v: 1, day: G.day, time, speed, pots: G.plants.map(P => (P ? PL.save(P) : null)), tray: tray.map(slim) });
  }
  function restore() {
    const st = C.store.get('garden:state', null);
    if (!st || st.v !== 1) return false;
    try {
      G.day = st.day; time = Math.min(st.time, st.day - 0.01); speed = st.speed || 4;
      G.plants = st.pots.map(o => (o ? PL.load(o) : null));
      tray = (st.tray || []).slice(0, TRAY_MAX);
      return true;
    } catch (e) { console.warn('garden: could not restore', e); return false; }
  }
  if (!restore()) fresh();
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  // ---------------------------------------------------------------- the camera
  function fitCam(snap) {
    const k = Math.min(W / (VIEW.x1 - VIEW.x0), H / (VIEW.y1 - VIEW.y0));
    if (!cam.zoomed) { cam.tk = k; cam.tx = 0; cam.ty = (VIEW.y0 + VIEW.y1) / 2; }
    if (snap) { cam.k = cam.tk; cam.x = cam.tx; cam.y = cam.ty; }
  }
  function focus(i) {
    const P = G.plants[i];
    let x0 = POTS[i] - 14, x1 = POTS[i] + 14, y0 = SILL - 4, y1 = 30;
    if (P) for (const m of P.ms) { x0 = Math.min(x0, m.x1 - 6); x1 = Math.max(x1, m.x1 + 6); y1 = Math.max(y1, m.y1 + 8); }
    const base = Math.min(W / (VIEW.x1 - VIEW.x0), H / (VIEW.y1 - VIEW.y0));
    cam.tk = Math.min(base * 3, W / (x1 - x0), H / (y1 - y0));
    cam.tx = (x0 + x1) / 2; cam.ty = (y0 + y1) / 2;
    cam.zoomed = true;
    $('#whole').hidden = false;
  }
  function unfocus() { cam.zoomed = false; fitCam(false); $('#whole').hidden = true; }
  const view = () => ({ k: cam.k, ox: W / 2 - cam.x * cam.k, oy: H / 2 + cam.y * cam.k, dpr: fit.dpr });
  const toWorld = (px, py) => { const V = view(); return [(px - V.ox) / V.k, (V.oy - py) / V.k]; };

  // ---------------------------------------------------------------- the scene
  let clouds = null;
  function sky(V) {
    const X = x => V.ox + x * V.k, Y = y => V.oy - y * V.k;
    const gx0 = X(-74), gx1 = X(74), gy0 = Y(124), gy1 = Y(-14);
    ctx.save();
    ctx.beginPath(); ctx.rect(gx0, gy0, gx1 - gx0, gy1 - gy0); ctx.clip();
    const g = ctx.createLinearGradient(0, gy0, 0, gy1);
    if (dark) { g.addColorStop(0, '#0c1630'); g.addColorStop(0.7, '#1e3358'); g.addColorStop(1, '#2c4468'); }
    else { g.addColorStop(0, '#86bfe6'); g.addColorStop(0.65, '#c7e3f4'); g.addColorStop(1, '#e8f3f6'); }
    ctx.fillStyle = g; ctx.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    const now = performance.now() / 1000;
    if (dark) {
      const r = C.rng('stars');
      for (let i = 0; i < 70; i++) {
        const x = r.float(-74, 74), y = r.float(30, 124), tw = 0.55 + 0.45 * Math.sin(now * r.float(0.5, 2) + i);
        ctx.fillStyle = `rgba(230, 236, 255, ${(0.35 + 0.5 * r()) * tw})`;
        ctx.fillRect(X(x), Y(y), 1.4, 1.4);
      }
      ctx.fillStyle = '#f2efe2'; ctx.beginPath(); ctx.arc(X(46), Y(98), 5 * V.k, 0, C.TAU); ctx.fill();
      ctx.fillStyle = '#16264a'; ctx.beginPath(); ctx.arc(X(48.5), Y(99.5), 4.4 * V.k, 0, C.TAU); ctx.fill();
    } else {
      const sg = ctx.createRadialGradient(X(-52), Y(104), 0, X(-52), Y(104), 60 * V.k);
      sg.addColorStop(0, 'rgba(255, 250, 225, 0.95)'); sg.addColorStop(0.12, 'rgba(255, 244, 205, 0.6)'); sg.addColorStop(1, 'rgba(255, 244, 205, 0)');
      ctx.fillStyle = sg; ctx.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      if (!clouds) { const r = C.rng('clouds'); clouds = []; for (let i = 0; i < 6; i++) clouds.push([r.float(-120, 120), r.float(52, 112), r.float(9, 20), r.float(0.4, 1.1)]); }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (const c of clouds) {
        const x = ((c[0] + now * c[3] + 140) % 280) - 140;
        for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.ellipse(X(x + (j - 1.5) * c[2] * 0.6), Y(c[1] + (j % 2) * c[2] * 0.18), c[2] * 0.55 * V.k, c[2] * 0.32 * V.k, 0, 0, C.TAU); ctx.fill(); }
      }
    }
    // far hills and a line of trees
    ctx.fillStyle = dark ? '#18273d' : '#9fc0b4';
    ctx.beginPath(); ctx.moveTo(gx0, gy1);
    for (let x = -74; x <= 74; x += 4) ctx.lineTo(X(x), Y(10 + 7 * Math.sin(x * 0.045 + 1) + 3 * Math.sin(x * 0.13)));
    ctx.lineTo(gx1, gy1); ctx.fill();
    ctx.fillStyle = dark ? '#132033' : '#7fa597';
    ctx.beginPath(); ctx.moveTo(gx0, gy1);
    for (let x = -74; x <= 74; x += 2) ctx.lineTo(X(x), Y(2 + 3 * Math.sin(x * 0.09) + 2.5 * Math.abs(Math.sin(x * 0.53))));
    ctx.lineTo(gx1, gy1); ctx.fill();
    ctx.restore();
  }
  function windowFrame(V) {
    const X = x => V.ox + x * V.k, Y = y => V.oy - y * V.k;
    ctx.fillStyle = dark ? '#3b463d' : '#f4f6f1';
    const f = 5;
    ctx.fillRect(X(-74 - f), Y(124 + f), (148 + 2 * f) * V.k, f * V.k);
    ctx.fillRect(X(-74 - f), Y(124), f * V.k, 138 * V.k);
    ctx.fillRect(X(74), Y(124), f * V.k, 138 * V.k);
    ctx.fillRect(X(-1.6), Y(124), 3.2 * V.k, 138 * V.k);
    ctx.fillRect(X(-74), Y(62), 148 * V.k, 3 * V.k);
    // a little depth on the frame
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.25)' : 'rgba(60, 80, 60, 0.12)';
    ctx.fillRect(X(-74), Y(124), 148 * V.k, 1.4 * V.k);
    ctx.fillRect(X(-74), Y(124), 1.2 * V.k, 138 * V.k);
  }
  function sill(V) {
    const X = x => V.ox + x * V.k, Y = y => V.oy - y * V.k;
    ctx.fillStyle = dark ? '#4a3a2c' : '#b98d62';
    ctx.fillRect(X(-90), Y(SILL), 180 * V.k, 3 * V.k);
    ctx.fillStyle = dark ? '#3a2d22' : '#9c7249';
    ctx.fillRect(X(-92), Y(SILL - 3), 184 * V.k, 6 * V.k);
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.3)' : 'rgba(70, 45, 20, 0.18)';
    ctx.fillRect(X(-92), Y(SILL - 9), 184 * V.k, 40 * V.k);
  }
  function pot(V, i, front) {
    const X = x => V.ox + x * V.k, Y = y => V.oy - y * V.k, x = POTS[i], P = G.plants[i];
    if (!front) {
      // shadow on the sill and the body
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.35)' : 'rgba(60, 40, 20, 0.22)';
      ctx.beginPath(); ctx.ellipse(X(x + 2.5), Y(SILL + 0.3), 10.5 * V.k, 1.3 * V.k, 0, 0, C.TAU); ctx.fill();
      const g = ctx.createLinearGradient(X(x - 10), 0, X(x + 10), 0);
      if (dark) { g.addColorStop(0, '#9a5638'); g.addColorStop(1, '#5d3020'); } else { g.addColorStop(0, '#d47b52'); g.addColorStop(1, '#9d4a2b'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(X(x - 7.6), Y(SILL)); ctx.lineTo(X(x + 7.6), Y(SILL)); ctx.lineTo(X(x + 10.2), Y(-2.6)); ctx.lineTo(X(x - 10.2), Y(-2.6)); ctx.closePath(); ctx.fill();
      ctx.fillRect(X(x - 11.2), Y(0.6), 22.4 * V.k, 3.2 * V.k);
      ctx.fillStyle = dark ? '#a8603f' : '#e08a60';
      ctx.beginPath(); ctx.ellipse(X(x), Y(0.6), 11.2 * V.k, 1.7 * V.k, 0, 0, C.TAU); ctx.fill();
      ctx.fillStyle = dark ? '#2a1d14' : '#4a3222';
      ctx.beginPath(); ctx.ellipse(X(x), Y(0.6), 9.6 * V.k, 1.25 * V.k, 0, 0, C.TAU); ctx.fill();
      if (!P) {
        ctx.fillStyle = armed >= 0 ? (dark ? '#9ed38d' : '#3d7a37') : (dark ? 'rgba(230,240,225,0.5)' : 'rgba(40,50,40,0.45)');
        ctx.font = `600 ${Math.max(11, Math.min(15, 1.6 * V.k))}px Recursive, system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(armed >= 0 ? 'sow here' : 'empty pot', X(x), Y(-8.5));
      }
    } else if (i === sel || i === hover) {
      ctx.strokeStyle = i === sel ? (dark ? '#84c873' : '#3d7a37') : (dark ? 'rgba(230,240,225,0.5)' : 'rgba(40,60,40,0.4)');
      ctx.lineWidth = i === sel ? 2.5 : 1.5;
      ctx.beginPath(); ctx.ellipse(X(x), Y(SILL + 0.2), 12.5 * V.k, 1.8 * V.k, 0, 0, C.TAU); ctx.stroke();
    }
  }
  function drawBee(V, now) {
    if (!bee) return;
    const e = C.clamp((now - bee.t0) / bee.dur, 0, 1), k = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
    const [x0, y0] = bee.from, [x1, y1] = bee.to, mx = (x0 + x1) / 2, my = Math.max(y0, y1) + 22;
    const x = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * mx + k * k * x1, y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * my + k * k * y1;
    const sx = V.ox + x * V.k + Math.sin(now / 45) * 2, sy = V.oy - y * V.k + Math.cos(now / 60) * 2, s = Math.max(5, 0.9 * V.k), face = x1 >= x0 ? 1 : -1;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(face, 1);
    ctx.fillStyle = 'rgba(235, 245, 255, 0.75)';
    const flap = Math.sin(now / 18) * 0.5;
    ctx.beginPath(); ctx.ellipse(-s * 0.2, -s * 0.75, s * 0.55, s * 0.32, -0.6 + flap, 0, C.TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 0.25, -s * 0.7, s * 0.5, s * 0.28, 0.5 - flap, 0, C.TAU); ctx.fill();
    ctx.fillStyle = '#f2b630'; ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.62, 0, 0, C.TAU); ctx.fill();
    ctx.fillStyle = '#2b2118';
    for (const bx of [-0.3, 0.15]) ctx.fillRect(bx * s, -s * 0.6, s * 0.22, s * 1.2);
    ctx.beginPath(); ctx.arc(s * 0.85, 0, s * 0.38, 0, C.TAU); ctx.fill();
    ctx.restore();
    if (e >= 1) { const b = bee; bee = null; b.then(); }
  }
  function drawDebris(V, now) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i], e = (now - d.t0) / 900;
      if (e >= 1) { debris.splice(i, 1); continue; }
      const drop = 60 * e * e, ang = d.spin * e;
      ctx.save();
      ctx.globalAlpha = 1 - e * e;
      ctx.translate(V.ox + d.px * V.k, V.oy - d.py * V.k + drop * V.k * 0.5);
      ctx.rotate(ang);
      ctx.lineCap = 'round'; ctx.strokeStyle = d.col;
      for (const s of d.segs) { ctx.lineWidth = s[4]; ctx.beginPath(); ctx.moveTo((s[0] - d.px) * V.k, -(s[1] - d.py) * V.k); ctx.lineTo((s[2] - d.px) * V.k, -(s[3] - d.py) * V.k); ctx.stroke(); }
      ctx.fillStyle = d.leaf;
      for (const l of d.leaves) { ctx.beginPath(); ctx.ellipse((l[0] - d.px) * V.k, -(l[1] - d.py) * V.k, l[2] * V.k, l[2] * 0.45 * V.k, l[3], 0, C.TAU); ctx.fill(); }
      ctx.restore();
    }
  }
  function draw() {
    const V = view(), wall = dark ? '#1a211b' : '#d6ded2';
    ctx.setTransform(fit.dpr, 0, 0, fit.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = wall; ctx.fillRect(0, 0, W, H);
    sky(V); windowFrame(V); sill(V);
    for (let i = 0; i < 3; i++) pot(V, i, false);
    for (let i = 0; i < 3; i++) if (G.plants[i]) PD.drawPlant(ctx, G.plants[i], time, V);
    for (let i = 0; i < 3; i++) if (G.plants[i]) PD.drawFallen(ctx, G.plants[i], time, V, SILL);
    ctx.setTransform(fit.dpr, 0, 0, fit.dpr, 0, 0);
    for (let i = 0; i < 3; i++) pot(V, i, true);
    const now = performance.now();
    drawDebris(V, now);
    drawBee(V, now);
    if (dark) {
      const g = ctx.createRadialGradient(W * 0.85, H * 0.95, 0, W * 0.85, H * 0.95, Math.max(W, H) * 0.8);
      g.addColorStop(0, 'rgba(255, 196, 120, 0.13)'); g.addColorStop(1, 'rgba(255, 196, 120, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------------------------------------------------------------- the card
  const nth = n => (n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : n + 'th');
  function lineage(g) {
    if (!g.parents) return `grown from the seed word <span class="mono">${esc(g.lineage)}</span>`;
    if (g.parents.length === 2) return `a cross of <i>${esc(g.parents[0])}</i> and <i>${esc(g.parents[1])}</i>`;
    return `${nth(g.gen)} generation, from seed of <i>${esc(g.parents[0])}</i>`;
  }
  function nameHtml(g) {
    const n = PL.genus(g.lineage) + ' ' + PL.epithet(g.t || PL.traits(g.g));
    return `<span class="latin">${esc(n)}${g.cultivar ? ` <span class="cv">‘${esc(g.cultivar)}’</span>` : ''}</span>`;
  }
  let cardSig = '';
  // The card is rebuilt only when what it's about changes; the numbers and buttons update in place.
  function card(force) {
    const el = $('#card');
    let sig, html;
    if (sel < 0) {
      sig = 'none';
      html = `<h2>Three pots on a sill</h2><p>Click a plant to see what it is. Plants grow toward the light, shade each other, flower and set fruit. Prune them, collect their seeds, cross two in flower, and sow what you like in an empty pot.</p>`;
    } else if (!G.plants[sel]) {
      const pk = armed >= 0 ? tray[armed] : null;
      sig = 'empty' + sel + ':' + armed + ':' + tray.length;
      html = `<h2>An empty pot</h2>` + (pk ? `<p>Ready to sow ${nameHtml(pk)}.</p><div class="actions"><button class="primary" id="sow">Sow it here</button></div>`
        : tray.length ? `<p>Choose a seed packet below, then click this pot to sow it.</p>` : `<p>Ask for a packet of seeds by word below, or collect seeds from a plant with ripe fruit.</p>`);
    } else {
      const P = G.plants[sel];
      sig = ['plant', sel, P.genome.id, P.born].join(':');
      if (sig !== cardSig || force) {
        el.innerHTML = `${nameHtml(P.genome)}<div class="sub">${lineage(P.genome)}</div>
          <p>${esc(PL.describe(P.t).replace(/^./, c => c.toUpperCase()))}.</p>
          <p id="state" hidden></p>
          <div class="facts" id="facts"></div>
          <div class="actions">
            <button id="prune" aria-pressed="false">Prune</button>
            <button id="cross" aria-pressed="false">Cross…</button>
            <button id="harvest">Collect seeds</button>
            <button id="pull">Pull up</button>
          </div>
          <p class="hint" id="hint"></p>`;
        cardSig = sig;
        wire();
      }
      live(P);
      return;
    }
    if (sig === cardSig && !force) return;
    el.innerHTML = html; cardSig = sig;
    wire();
  }
  function live(P) {
    const s = PL.stats(P, time), t = P.t, age = time - P.born;
    const open = PD.flowerSpots(P, time, 'open').length, ripe = PD.flowerSpots(P, time, 'ripe').length;
    const set = (id, prop, v) => { const e = $('#' + id); if (e && e[prop] !== v) e[prop] = v; };
    const attr = (id, a, v) => { const e = $('#' + id); if (e && e.getAttribute(a) !== v) e.setAttribute(a, v); };
    facts(P, s, open, ripe);
    set('prune', 'disabled', P.dead);
    attr('prune', 'aria-pressed', String(mode === 'cut'));
    set('cross', 'disabled', !open || P.dead);
    attr('cross', 'aria-pressed', String(mode === 'cross'));
    set('harvest', 'disabled', !ripe);
    set('pull', 'textContent', pullArmed ? 'Sure? Pull it up' : 'Pull up');
    const state = P.dead ? 'It has finished. Pull it up to free the pot.' : P.dying ? 'It is growing old and won’t grow any more.' : '';
    set('state', 'textContent', state);
    set('state', 'hidden', !state);
    const hint = P.dead ? '' : mode === 'cut' ? 'Click a stem in the picture to cut it there. Cutting a tip wakes the buds below it.'
      : mode === 'cross' ? 'Now click another plant that’s in flower.'
      : age < t.flowerAge ? `Old enough to flower in about ${Math.max(1, Math.ceil(t.flowerAge - age))} days.`
      : !open && !ripe ? 'Crossing needs open flowers, and seeds come from ripe fruit.'
      : open && !ripe ? 'In flower: cross it with another plant in flower.'
      : !open ? 'The fruit is ripe: collect the seeds.' : 'In flower, with ripe fruit.';
    set('hint', 'textContent', hint);
  }
  function facts(P, s, open, ripe) {
    const f = $('#facts');
    if (!f) return;
    const h = `<div><b>${Math.max(0, Math.floor(s.age))}</b><span>days old</span></div><div><b>${Math.round(s.height)} cm</b><span>tall</span></div><div><b>${s.leaves}</b><span>leaves</span></div>
      <div><b>${open}</b><span>in flower</span></div><div><b>${ripe}</b><span>ripe fruit</span></div><div><b>${P.harvests}</b><span>harvests</span></div>`;
    if (f.innerHTML !== h) f.innerHTML = h;
  }
  function wire() {
    const on = (id, fn) => { const b = $('#' + id); if (b) b.addEventListener('click', fn); };
    on('prune', () => setMode(mode === 'cut' ? null : 'cut'));
    on('cross', () => setMode(mode === 'cross' ? null : 'cross'));
    on('harvest', harvest);
    on('pull', pull);
    on('sow', () => sow(sel));
  }
  function setMode(m) {
    mode = m;
    $('#scene').classList.toggle('cutting', m === 'cut');
    const el = $('#mode');
    el.hidden = !m;
    el.textContent = m === 'cut' ? 'Click a stem to cut it · Esc to stop' : m === 'cross' ? 'Click another plant in flower · Esc to cancel' : '';
    card(false);
  }

  // ---------------------------------------------------------------- the seed tray
  function renderTray() {
    const ul = $('#tray');
    ul.innerHTML = tray.map((g, i) => {
      const t = g.t || (g.t = PL.traits(g.g)), F = t.flower;
      const info = g.parents && g.parents.length === 2 ? 'cross' : g.parents ? `generation ${g.gen}` : `from ‘${esc(g.lineage)}’`;
      return `<li><button class="packet" data-i="${i}" aria-pressed="${i === armed}"><span class="sw" style="background:hsl(${F.h},${F.s}%,${F.l}%)"></span>
        <span class="nm"><i>${esc(PL.genus(g.lineage) + ' ' + PL.epithet(t))}</i><small>${g.cultivar ? '‘' + esc(g.cultivar) + '’ · ' : ''}${info}</small></span></button>
        <button class="bin" data-bin="${i}" aria-label="Throw these seeds away">×</button></li>`;
    }).join('');
    $('#tray-empty').hidden = tray.length > 0;
    $('#tray-full').hidden = !(armed >= 0 && G.plants.every(Boolean));
    C.$$('.packet', ul).forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.i;
      armed = armed === i ? -1 : i;
      if (armed >= 0 && (sel < 0 || G.plants[sel])) { const e = G.plants.indexOf(null); if (e >= 0) { sel = e; if (mode) setMode(null); } }
      renderTray(); card(false);
    }));
    C.$$('.bin', ul).forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.bin;
      tray.splice(i, 1);
      if (armed === i) armed = -1; else if (armed > i) armed--;
      renderTray(); card(false); save();
    }));
  }
  function addPacket(g) {
    if (tray.length >= TRAY_MAX) { tray.shift(); if (armed >= 0) armed--; }   // the oldest packet goes
    tray.push(g);
    renderTray(); card(false); save();
  }
  $('#seedform').addEventListener('submit', e => {
    e.preventDefault();
    const w = $('#seedword').value.trim();
    addPacket(PL.randomGenome(w || C.seedWord()));
    $('#seedword').value = '';
  });

  // ---------------------------------------------------------------- doing things
  function sow(i) {
    if (armed < 0 || G.plants[i]) return;
    const g = tray[armed];
    tray.splice(armed, 1); armed = -1;
    G.plants[i] = PL.makePlant(g, POTS[i], Math.min(G.day, Math.floor(time)), String(Date.now()));   // born on a whole day, and visible at once
    sel = i;
    renderTray(); card(false); save();
  }
  function harvest() {
    const P = G.plants[sel];
    if (!P) return;
    const before = P.flowers.length;
    P.flowers = P.flowers.filter(f => time - f.born < 30);
    if (P.flowers.length === before) return;
    P.harvests++;
    addPacket(PL.selfed(P.genome, C.rng()));
    card(false);
  }
  function pull() {
    if (!G.plants[sel]) return;
    if (!pullArmed) { pullArmed = true; card(false); clearTimeout(pull.t); pull.t = setTimeout(() => { pullArmed = false; card(false); }, 4000); return; }
    pullArmed = false;
    const P = G.plants[sel];
    shed(P, 0);
    G.plants[sel] = null;
    if (mode) setMode(null);
    renderTray(); card(false); save();
  }
  // a cut piece (or a whole plant) falls away
  function shed(P, mi) {
    const ms = P.ms, keep = new Set([mi]);
    for (let i = mi + 1; i < ms.length; i++) if (keep.has(ms[i].p)) keep.add(i);
    const segs = [], leaves = [];
    for (const i of keep) {
      const m = ms[i];
      if (m.born > time) continue;
      segs.push([m.x0, m.y0, m.x1, m.y1, Math.max(1, 2 * m.r * cam.k)]);
      for (const L of m.leaves) if (L.alive && leaves.length < 80) { const [dx, dy] = PL.leafVector(P.t, m, L); leaves.push([m.x1 + dx * P.t.leafLen * 0.5, m.y1 + dy * P.t.leafLen * 0.5, P.t.leafLen * 0.45, Math.atan2(-dy, dx)]); }
    }
    if (!reduced) debris.push({ segs, leaves, px: ms[mi].x0, py: ms[mi].y0, t0: performance.now(), spin: (Math.random() - 0.5) * 1.6, col: `hsl(${P.t.leafHue - 10}, 38%, ${P.t.leafLight}%)`, leaf: `hsl(${P.t.leafHue}, 42%, ${P.t.leafLight + 4}%)` });
  }
  function cutAt(x, y) {
    let best = null;
    for (let i = 0; i < 3; i++) {
      const P = G.plants[i];
      if (!P || P.dead) continue;
      PL.layout(P, time);
      const [d, mi] = PD.nearestStem(P, x, y);
      if (mi > 0 && (!best || d < best.d)) best = { d, mi, i, P };
    }
    if (!best || best.d > Math.max(1.4, 9 / cam.k)) return false;
    shed(best.P, best.mi);
    PL.cut(best.P, best.mi);
    card(false);
    return true;
  }
  function crossWith(j) {
    const A = G.plants[sel], B = G.plants[j];
    const fa = PD.flowerSpots(A, time, 'open'), fb = PD.flowerSpots(B, time, 'open');
    if (!fa.length || !fb.length) return;
    const from = fa[Math.floor(Math.random() * fa.length)], to = fb[Math.floor(Math.random() * fb.length)];
    setMode(null);
    const done = () => addPacket(PL.cross(A.genome, B.genome, C.rng()));
    if (reduced) { done(); return; }
    bee = { from, to, t0: performance.now(), dur: 1700, then: done };
  }

  // ---------------------------------------------------------------- pointer
  function plantAt(x, y) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < 3; i++) {
      const P = G.plants[i];
      if (!P) continue;
      PL.layout(P, time);
      const d = PD.nearPlant(P, x, y);
      if (d < bd) { bd = d; best = i; }
    }
    if (bd < Math.max(2.5, 10 / cam.k)) return best;
    for (let i = 0; i < 3; i++) if (Math.abs(x - POTS[i]) < 12 && y < 2 && y > SILL - 1) return i;
    return -1;
  }
  let down = null;
  cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(); down = [e.clientX - r.left, e.clientY - r.top]; });
  cv.addEventListener('pointerup', e => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (!down || Math.hypot(px - down[0], py - down[1]) > 8) { down = null; return; }
    down = null;
    const [x, y] = toWorld(px, py);
    if (mode === 'cut') { if (!cutAt(x, y)) { const i = plantAt(x, y); if (i < 0) setMode(null); } return; }
    const i = plantAt(x, y);
    if (mode === 'cross') {
      if (i >= 0 && i !== sel && G.plants[i] && PD.flowerSpots(G.plants[i], time, 'open').length) crossWith(i);
      else if (i === sel || i < 0) setMode(null);
      return;
    }
    if (i >= 0 && !G.plants[i] && armed >= 0) { sow(i); return; }
    sel = i; pullArmed = false;
    if (i >= 0 && W < 520) focus(i); else if (i < 0 && cam.zoomed) unfocus();
    card(false);
  });
  cv.addEventListener('dblclick', e => {
    const r = cv.getBoundingClientRect(), [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top), i = plantAt(x, y);
    if (i >= 0) { sel = i; focus(i); card(false); } else unfocus();
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = cv.getBoundingClientRect(), [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top);
    hover = mode === 'cut' ? -1 : plantAt(x, y);
    cv.style.cursor = mode === 'cut' ? '' : hover >= 0 ? 'pointer' : '';
  });
  cv.addEventListener('pointerleave', () => { hover = -1; });
  $('#whole').addEventListener('click', unfocus);
  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
    if (e.key === 'Escape' && (mode || cam.zoomed || sel >= 0)) {
      e.preventDefault();
      if (mode) setMode(null); else if (cam.zoomed) unfocus(); else { sel = -1; card(false); }
    } else if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); togglePlay(); }
  });

  // ---------------------------------------------------------------- time
  function togglePlay() { paused = !paused; showTime(); }
  function showTime() {
    $('#play').textContent = paused ? '▶' : '❚❚';
    $('#play').setAttribute('aria-label', paused ? 'Play' : 'Pause');
    C.$$('[data-speed]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.speed === speed)));
  }
  $('#play').addEventListener('click', togglePlay);
  C.$$('[data-speed]').forEach(b => b.addEventListener('click', () => { speed = +b.dataset.speed; paused = false; showTime(); }));

  let lastDay = -1, cardClock = 0;
  C.loop(dt => {
    if (!paused) {
      time += dt * speed;
      let n = 0;
      while (G.day <= time && n < 30) { PL.step(G); n++; }
      if (G.day <= time) time = G.day - 0.01;
    }
    const e = Math.min(1, dt * 6);
    cam.x += (cam.tx - cam.x) * e; cam.y += (cam.ty - cam.y) * e; cam.k += (cam.tk - cam.k) * e;
    draw();
    const d = Math.floor(time);
    if (d !== lastDay) { lastDay = d; $('#day').textContent = 'Day ' + d; }
    cardClock += dt;
    if (cardClock > 0.4) { cardClock = 0; card(false); }
  });

  showTime(); renderTray(); card(true);
  window.garden = { G, get time() { return time; }, set time(v) { time = v; }, get tray() { return tray; }, select(i) { sel = i; card(true); }, setMode, cutAt, crossWith, harvest, sow, fresh() { fresh(); renderTray(); card(true); }, focus, unfocus, save,
    advance(days) { const end = G.day + days; while (G.day < end) PL.step(G); time = G.day - 0.01; } };
})();
